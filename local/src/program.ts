// startProgram: the one Interface the release entry and the test entry share. It serves the built app at
// http://127.0.0.1:<port>/mordecai/, opens sessions from launch codes, reports sign-in state, answers the app's
// typed calls and connector operations through the op tables, and answers the launcher's proven control requests
// (docs/specs/local-route.md, sections 3, 4 and 7). Only a request that passed the session check counts as activity
// for the idle exit (threat 14).
import type { IncomingMessage, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { approvalLink, type Config } from "./config.ts";
import { createControlGate, type ControlRequest, type ControlRoute } from "./control.ts";
import type { GraphPort } from "./graph.ts";
import { BASE_HEADERS, createHttpServer, decide, normalize, readBody, type PageRoute } from "./http.ts";
import type { Log } from "./log.ts";
import { accountChanged, dispatch } from "./ops/index.ts";
import { ok, type AnyCallTable, type OpContext } from "./ops/handler.ts";
import { createSessions } from "./session.ts";
import { CSP, launchDocument, loadShell, noSessionDocument, readStatic, ShellError, type Shell } from "./shell.ts";
import type { TokenProvider } from "./tokens.ts";
import { HEARTBEAT_MS } from "./wire.ts";

export interface ProgramDeps {
  config: Config;
  tokens: TokenProvider;
  graph: GraphPort;
  log: Log;
  /**
   * The test entry only, and only until the Files area binds CALLS (ops/index.ts) to the wire Module's list: a typed
   * call table in its place, so the HTTP and page-transport suites can drive typed calls through the endpoint while
   * CALLS is empty. The release entry leaves it out; it goes once CALLS holds real calls.
   */
  calls?: AnyCallTable;
  /** The local build (local/dist): index.html and assets/. */
  distDir: string;
  /** boot.js and status.css (local/pages). */
  pagesDir: string;
  now(): number;
  randomBytes(n: number): Uint8Array;
  idle?: { ms: number; onIdle(): void };
  /**
   * The launcher's control (control.ts): the key its requests are proven with, the pid every proven answer names, and
   * `onStopped`, called once a proven stop has been answered and the program no longer listens.
   */
  control: { key: Uint8Array; pid: number; onStopped(): void };
}

export interface Program {
  port: number;
  issueLaunchCode(): string;
  stop(): Promise<void>;
}

const send = (res: ServerResponse, status: number, headers: Record<string, string>, body?: string | Buffer, close = false) => {
  res.writeHead(status, { ...BASE_HEADERS, ...headers, ...(close ? { Connection: "close" } : {}) });
  res.end(body, close ? () => res.socket?.destroy() : undefined);
};
const document = (res: ServerResponse, status: number, html: string) =>
  send(res, status, { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": CSP, "Cache-Control": "no-store" }, html);
const json = (res: ServerResponse, status: number, value: unknown) => send(res, status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, JSON.stringify(value));
const plain = (res: ServerResponse, status: number, close = false) => send(res, status, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }, String(status), close);

export async function startProgram(deps: ProgramDeps): Promise<Program> {
  let shell: Shell;
  try {
    shell = loadShell(deps.distDir);
  } catch (e) {
    if (e instanceof ShellError) deps.log.write({ event: "builtAppNotRecognised" });
    throw e;
  }
  const sessions = createSessions({ now: deps.now, randomBytes: deps.randomBytes });
  let port = 0;
  const gate = createControlGate({ key: deps.control.key, pid: deps.control.pid, port: () => port, now: deps.now });

  let me: Promise<string> | null = null;
  // The account fence (docs/specs/local-route.md, section 18): wherever the cached Manager id is cleared, the counter
  // goes up. A window carries the counter it saw when boot started the app, and a call with an older one is refused.
  let account = 0;
  deps.tokens.onAccountChange(() => {
    me = null;
    account++;
  });
  const meId = () => {
    me ??= deps.graph.request({ method: "GET", path: "/me", query: { $select: "id" }, expect: "json", safeToRepeat: true }).then((r) => {
      const id = (ok(r).json as { id?: unknown } | undefined)?.id;
      if (typeof id !== "string" || !id) throw new Error("no id");
      return id;
    });
    const pending = me;
    pending.catch(() => {
      if (me === pending) me = null;
    });
    return pending;
  };
  const ctx: OpContext = { graph: deps.graph, meId, fullProfiles: deps.config.fullProfiles, log: deps.log };

  let lastActivity = deps.now();
  let idleFired = false;
  const checkIdle = () => {
    if (deps.idle && !idleFired && deps.now() - lastActivity >= deps.idle.ms) {
      idleFired = true;
      deps.idle.onIdle();
    }
  };
  const idleTimer = deps.idle ? setInterval(checkIdle, Math.min(deps.idle.ms, 60_000)) : null;
  idleTimer?.unref();

  const assetsDir = path.join(deps.distDir, "assets");
  let stopping: Promise<void> | null = null;
  const stop = () =>
    (stopping ??= new Promise<void>((resolve) => {
      if (idleTimer) clearInterval(idleTimer);
      server.close(() => resolve());
      server.closeAllConnections();
    }));
  const server = createHttpServer((req, res) => {
    const n = normalize(req);
    const d = decide(n, { port, isLive: sessions.isLive, admitControl: gate.admit });
    if ("reject" in d) {
      checkIdle();
      req.resume();
      return plain(res, d.reject, d.reject === 413);
    }
    if (d.authenticated) lastActivity = deps.now();
    else checkIdle();
    const handled = d.route === "control" ? control(d.name, d.request, d.bodyCap, req, res) : handle(d.route, d.bodyCap, req, res, n.path);
    void handled.catch(() => {
      deps.log.write({ event: "requestFailed" });
      if (!res.headersSent) plain(res, 500);
      else res.destroy();
    });
  });

  /** A proven control request (control.ts): its answer carries the program's pid and the answer proof. */
  async function control(name: ControlRoute, request: ControlRequest, cap: number, req: IncomingMessage, res: ServerResponse) {
    if ((await readBody(req, cap)) === null) return plain(res, 413, true);
    const proven = (value: unknown) => {
      deps.log.write({ event: "control", code: name, status: 200 });
      send(res, 200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...gate.answerHeaders(request) }, JSON.stringify(value));
    };
    switch (name) {
      case "health":
        return proven({});
      case "launch":
        return proven({ code: sessions.issueLaunchCode() });
      case "signOut":
        // The windows first: should the token port fail, no window keeps a session to the signed-in account.
        sessions.endAll();
        await deps.tokens.signOut();
        return proven({});
      case "stop":
        // The answer goes out first; then the program stops listening, and an open window finds it gone.
        res.once("finish", () => void stop().then(() => deps.control.onStopped()));
        return proven({});
    }
  }

  async function handle(route: PageRoute, cap: number, req: IncomingMessage, res: ServerResponse, urlPath: string) {
    if (route === "op" || route === "signIn" || route === "console") {
      const body = await readBody(req, cap);
      if (body === null) return plain(res, 413, true);
      if (route === "console") return send(res, 204, {});
      let parsed: unknown;
      try {
        parsed = JSON.parse(body.toString("utf8"));
      } catch {
        parsed = undefined;
      }
      if (route === "signIn") {
        try {
          await deps.tokens.beginSignIn();
        } catch (e) {
          deps.log.write({ event: "signInFailed", code: e instanceof Error ? e.name : "unknown" });
        }
        deps.log.write({ event: "signIn", status: 200 });
        return json(res, 200, {});
      }
      if (parsed === undefined) return json(res, 200, { success: false, error: { status: 400, code: "badParameter", message: "The request had a value this computer can't use." } });
      // The fence, before dispatch: a call from a window opened for an earlier sign-in reaches no handler and no Graph.
      if ((parsed as { account?: unknown } | null)?.account !== account) {
        deps.log.write({ event: "op", status: 401, code: "accountChanged" });
        return json(res, 200, accountChanged());
      }
      return json(res, 200, await dispatch(parsed, ctx, deps.calls));
    }
    req.resume();
    switch (route) {
      case "session": {
        const state = await deps.tokens.state();
        // The approval link rides only with "not approved": it carries the client id, which nothing else on the page needs.
        const link = state.notApproved ? approvalLink(deps.config) : null;
        return json(res, 200, { ...state, ...(link ? { approvalLink: link } : {}), heartbeatMs: HEARTBEAT_MS, account });
      }
      case "launch": {
        const code = new URL(req.url ?? "", "http://127.0.0.1").searchParams.get("code") ?? "";
        const secret = sessions.redeem(code);
        deps.log.write({ event: "launch", status: secret ? 200 : 401 });
        return secret ? document(res, 200, launchDocument(secret, shell.styles)) : document(res, 401, noSessionDocument(shell.styles));
      }
      case "boot":
      case "status": {
        const file = readStatic(deps.pagesDir, route === "boot" ? "boot.js" : "status.css");
        return file ? send(res, 200, { "Content-Type": file.type, "Cache-Control": "no-store" }, file.body) : plain(res, 404);
      }
      case "asset": {
        const file = readStatic(assetsDir, urlPath.slice("/mordecai/assets/".length));
        return file ? send(res, 200, { "Content-Type": file.type }, file.body) : plain(res, 404);
      }
      case "shell":
        deps.log.write({ event: "shell", status: 200 });
        return document(res, 200, shell.html);
    }
  }

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(deps.config.port, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  port = (server.address() as AddressInfo).port;
  return {
    port,
    issueLaunchCode: () => sessions.issueLaunchCode(),
    stop,
  };
}
