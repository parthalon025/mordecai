// The On this computer shim for the data SDK's getClient (docs/specs/local-route.md, section 3). The local build
// (vite.config.local.ts) aliases the SDK's data module here, so the generated client's executeAsync posts each
// connector operation to the program on 127.0.0.1 with the window's session secret. It imports no SDK package:
// its types come from the program's wire contract. It never navigates or reloads, and it writes no sentence of
// its own: a failure it makes carries routeFailureMessage's sentence (src/lib/connector-error.ts).
import { routeFailure, routeFailureMessage } from "@/lib/connector-error";
import {
  OP_PATH,
  SESSION_HEADER,
  SESSION_PATH,
  SESSION_STORAGE_KEY,
  SIGN_IN_PATH,
  SIGN_IN_POLL_MS,
  SIGN_IN_WINDOW_MS,
  type ConnectorClient,
  type OpResponse,
  type OpResult,
  type SessionState,
  type WireCode,
} from "../../../local/src/wire.ts";

export type IOperationResult<T> = OpResult<T>;

export interface ClientDeps {
  fetch: typeof fetch;
  /** The window's session secret (sessionStorage[SESSION_STORAGE_KEY]), or null. */
  secret: () => string | null;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
}

function failed<T>(status: number, code: WireCode): OpResult<T> {
  return { success: false, data: undefined as T, error: { status, code, message: routeFailureMessage(routeFailure({ code }) ?? "notHere") } };
}

function bytesOf(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function createClient(deps: ClientDeps): ConnectorClient {
  let episode: Promise<boolean> | null = null;
  const headers = (secret: string) => ({ "Content-Type": "application/json", [SESSION_HEADER]: secret });

  async function post<R>(op: { tableName: string; operationName: string; parameters?: unknown }): Promise<OpResult<R>> {
    const secret = deps.secret();
    if (!secret) return failed(401, "sessionEnded");
    let res: Response;
    try {
      res = await deps.fetch(OP_PATH, { method: "POST", headers: headers(secret), credentials: "same-origin", body: JSON.stringify(op) });
    } catch {
      return failed(503, "programStopped");
    }
    if (res.status === 401) return failed(401, "sessionEnded");
    if (!res.ok) return failed(res.status, "badParameter");
    let body: OpResponse;
    try {
      body = (await res.json()) as OpResponse;
    } catch {
      return failed(503, "programStopped");
    }
    const data = typeof body.bytes === "string" ? bytesOf(body.bytes) : body.data;
    return { success: body.success === true, data: data as R, ...(body.error ? { error: body.error } : {}), ...(body.fileName ? { fileName: body.fileName } : {}) };
  }

  /** One sign-in for every call that needs it: start it once, then wait for the program to say it finished. */
  async function signIn(): Promise<boolean> {
    const secret = deps.secret();
    if (!secret) return false;
    try {
      const started = await deps.fetch(SIGN_IN_PATH, { method: "POST", headers: headers(secret), credentials: "same-origin", body: "{}" });
      if (!started.ok) return false;
      const since = deps.now();
      while (deps.now() - since < SIGN_IN_WINDOW_MS) {
        await deps.sleep(SIGN_IN_POLL_MS);
        const res = await deps.fetch(SESSION_PATH, { headers: { [SESSION_HEADER]: secret }, credentials: "same-origin" });
        if (!res.ok) return false;
        const state = (await res.json()) as SessionState;
        if (state.signedIn) return true;
        if (state.failed) return false;
      }
    } catch {
      return false;
    }
    return false;
  }

  return {
    async executeAsync<P, R>(op: { connectorOperation?: { tableName: string; operationName: string; parameters?: P } }): Promise<OpResult<R>> {
      const c = op.connectorOperation;
      if (!c) return failed(400, "badParameter");
      const first = await post<R>(c);
      if (first.success || first.error?.code !== "signInRequired") return first;
      episode ??= signIn().finally(() => {
        episode = null;
      });
      return (await episode) ? post<R>(c) : first;
    },
  };
}

const shared = createClient({
  fetch: (input, init) => globalThis.fetch(input, init),
  secret: () => {
    try {
      return globalThis.sessionStorage?.getItem(SESSION_STORAGE_KEY) ?? null;
    } catch {
      return null;
    }
  },
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
});

/** The generated client's getClient(dataSources): one client for every connector, reading the page's globals at each call. */
export function getClient(dataSources: unknown): ConnectorClient {
  void dataSources; // every connector goes to the same program, which knows each by its table name
  return shared;
}
