// Request guards and routing as a pure function over a normalized request, plus the node:http glue and the
// server's limits (docs/specs/local-route.md, sections 4.1-4.3). The order of checks on every request, before
// any body is read: exact Host; a path under /mordecai/; a route; the route's guards; then the body under the
// route's cap. No response ever carries a CORS header.
import http from "node:http";
import { CONTROL_ROUTES, type ControlRequest, type ControlRoute } from "./control.ts";
import { MAX_OP_BODY_BYTES, SESSION_HEADER } from "./wire.ts";

export type RouteName = "launch" | "boot" | "status" | "asset" | "shell" | "session" | "signIn" | "op" | "console" | "control";
/** The routes a page reaches: every route but the launcher's control. */
export type PageRoute = Exclude<RouteName, "control">;
export interface NormalizedRequest {
  method: string;
  /** The URL's path, as sent (percent-encoding kept). */
  path: string;
  /** Header names in lower case. */
  headers: Record<string, string | undefined>;
}
export type Decision =
  | { reject: 401 | 403 | 404 | 413 | 415 }
  | { route: PageRoute; bodyCap: number; authenticated: boolean }
  /** A control request whose proof the program admitted (control.ts). */
  | { route: "control"; name: ControlRoute; request: ControlRequest; bodyCap: number; authenticated: boolean };

export const SERVER_LIMITS = { headersTimeout: 10_000, requestTimeout: 30_000, keepAliveTimeout: 5_000, maxConnections: 64 } as const;
export const CONSOLE_BODY_BYTES = 64 * 1024;
export const SMALL_BODY_BYTES = 4 * 1024;

const API: Record<string, { method: string; route: PageRoute; cap: number }> = {
  "/mordecai/api/session": { method: "GET", route: "session", cap: 0 },
  "/mordecai/api/sign-in": { method: "POST", route: "signIn", cap: SMALL_BODY_BYTES },
  "/mordecai/api/op": { method: "POST", route: "op", cap: MAX_OP_BODY_BYTES },
};
const CONSOLE_PATH = /^\/mordecai\/(?:[^?#]*\/)?__dev\/console$/;
const CONTROL_PREFIX = "/mordecai/control/";
const CONTROL = new Map(Object.entries(CONTROL_ROUTES).map(([name, r]) => [r.path as string, { method: r.method as string, name: name as ControlRoute }]));

/**
 * Which route a request reaches, or the status it is refused with. `isLive` checks a session header value;
 * `admitControl` checks a control request's proof (control.ts ControlGate.admit).
 */
export function decide(req: NormalizedRequest, ctx: { port: number; isLive(secret: string | undefined): boolean; admitControl(req: NormalizedRequest): ControlRequest | null }): Decision {
  const origin = `http://127.0.0.1:${ctx.port}`;
  // 1. DNS rebinding: only the exact loopback address and port (never "localhost").
  if (req.headers.host !== `127.0.0.1:${ctx.port}`) return { reject: 403 };
  // 2. Only the app's own path.
  if (!req.path.startsWith("/mordecai/")) return { reject: 404 };
  const length = Number(req.headers["content-length"] ?? 0);
  // 3. Route match.
  if (req.path.startsWith("/mordecai/api/")) {
    const api = Object.hasOwn(API, req.path) ? API[req.path] : undefined;
    if (!api || api.method !== req.method) return { reject: 404 };
    // 4. Guards: same-origin fetch from the page, holding a live session.
    const site = req.headers["sec-fetch-site"];
    if (site !== undefined && site !== "same-origin") return { reject: 403 };
    if (req.headers.origin !== undefined ? req.headers.origin !== origin : req.method === "POST") return { reject: 403 };
    if (!ctx.isLive(req.headers[SESSION_HEADER.toLowerCase()])) return { reject: 401 };
    if (req.method === "POST") {
      if (!/^application\/json\s*(;|$)/i.test(req.headers["content-type"] ?? "")) return { reject: 415 };
      if (!(length <= MAX_OP_BODY_BYTES) || length > api.cap) return { reject: 413 };
    }
    return { route: api.route, bodyCap: api.cap, authenticated: true };
  }
  if (req.path.startsWith(CONTROL_PREFIX)) {
    const control = CONTROL.get(req.path);
    if (!control || control.method !== req.method) return { reject: 404 };
    // 4. Guards: the launcher only. A browser sends an Origin or a Sec-Fetch-Site with every request it makes on its
    // own, the launcher neither; then a proof made with the control key for this method, path and port.
    if (req.headers.origin !== undefined || req.headers["sec-fetch-site"] !== undefined) return { reject: 403 };
    const request = ctx.admitControl(req);
    if (!request) return { reject: 401 };
    if (!(length <= SMALL_BODY_BYTES)) return { reject: 413 };
    // A proven control request is the launcher at work: it counts as activity for the idle exit (threat 14).
    return { route: "control", name: control.name, request, bodyCap: SMALL_BODY_BYTES, authenticated: true };
  }
  if (req.method === "POST" && CONSOLE_PATH.test(req.path)) {
    if (!(length <= CONSOLE_BODY_BYTES)) return { reject: 413 };
    return { route: "console", bodyCap: CONSOLE_BODY_BYTES, authenticated: false };
  }
  if (req.method !== "GET") return { reject: 404 };
  if (req.path === "/mordecai/launch") return { route: "launch", bodyCap: 0, authenticated: false };
  if (req.path === "/mordecai/boot.js") return { route: "boot", bodyCap: 0, authenticated: false };
  if (req.path === "/mordecai/status.css") return { route: "status", bodyCap: 0, authenticated: false };
  if (req.path.startsWith("/mordecai/assets/")) return { route: "asset", bodyCap: 0, authenticated: false };
  return { route: "shell", bodyCap: 0, authenticated: false };
}

/** Headers on every response. */
export const BASE_HEADERS: Readonly<Record<string, string>> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Frame-Options": "DENY",
};

/** An HTTP server bound to nothing yet, with the program's timeouts and connection cap. */
export function createHttpServer(handler: http.RequestListener): http.Server {
  const server = http.createServer(handler);
  server.headersTimeout = SERVER_LIMITS.headersTimeout;
  server.requestTimeout = SERVER_LIMITS.requestTimeout;
  server.keepAliveTimeout = SERVER_LIMITS.keepAliveTimeout;
  server.maxConnections = SERVER_LIMITS.maxConnections;
  return server;
}

export function normalize(req: http.IncomingMessage): NormalizedRequest {
  const headers: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(req.headers)) headers[k.toLowerCase()] = Array.isArray(v) ? v.join(", ") : v;
  const raw = req.url ?? "";
  const q = raw.search(/[?#]/);
  return { method: req.method ?? "", path: q === -1 ? raw : raw.slice(0, q), headers };
}

/** The body, or null once it passes `cap` (the caller answers 413 and closes the connection). */
export function readBody(req: http.IncomingMessage, cap: number): Promise<Buffer | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let over = false;
    req.on("data", (c: Buffer) => {
      if (over) return;
      size += c.length;
      if (size > cap) {
        over = true;
        resolve(null);
      } else chunks.push(c);
    });
    req.on("end", () => {
      if (!over) resolve(Buffer.concat(chunks));
    });
    req.on("error", reject);
  });
}
