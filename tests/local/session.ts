// Talking to a running program the way the window does: redeem a launch code for the session secret, then call the
// API with the page's headers (same-origin Origin and Sec-Fetch-Site, the session header). `raw` sends exactly the
// request a test describes (any Host, any header), for the guard checks. `controlAsLauncher` talks to it the way the
// launcher does (local/src/control.ts); local-http builds its proofs from the design's literal text instead, on purpose.
import crypto from "node:crypto";
import http from "node:http";
import { answerIsProven, controlRequestHeaders, NONCE_BYTES } from "../../local/src/control.ts";
import { ACCOUNT_STORAGE_KEY, OP_PATH, SESSION_HEADER, SESSION_PATH, SESSION_STORAGE_KEY, type OpResponse } from "../../local/src/wire.ts";

/** Node's own fetch, kept before a suite puts the page's fetch in its place (asPage). */
const nativeFetch = globalThis.fetch;

export interface RawAnswer {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: string;
}

/** One request over a fresh connection, headers exactly as given (Host included). */
export function raw(port: number, req: { method?: string; path: string; headers?: Record<string, string>; body?: string | Buffer }): Promise<RawAnswer> {
  return new Promise((resolve, reject) => {
    const r = http.request({ host: "127.0.0.1", port, method: req.method ?? "GET", path: req.path, headers: { Host: `127.0.0.1:${port}`, ...req.headers }, agent: false }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }));
      res.on("error", reject);
    });
    r.on("error", reject);
    r.end(req.body);
  });
}

/**
 * One control request as the launcher sends it (no Origin, no Sec-Fetch-Site, a fresh nonce, a proof under `key` for
 * this port), and whether the answer is proven for `pid`. `time` is the request's clock, for a suite on a fake one.
 */
export async function controlAsLauncher(port: number, key: Uint8Array, route: { method: string; path: string }, pid: number, time = Date.now()): Promise<{ status: number; proven: boolean }> {
  const nonce = crypto.randomBytes(NONCE_BYTES);
  const headers = controlRequestHeaders(key, { ...route, port, time, nonce });
  const res = await raw(port, { method: route.method, path: route.path, headers });
  return { status: res.status, proven: answerIsProven(key, { ...route, port, time, nonce: nonce.toString("base64url") }, res.headers, pid) };
}

/** The session secret a launch code unlocks, read from the redemption document's mordecai-session meta. */
export async function openSession(port: number, code: string): Promise<string> {
  const res = await raw(port, { path: `/mordecai/launch?code=${encodeURIComponent(code)}` });
  const secret = /<meta name="mordecai-session" content="([^"]+)">/.exec(res.body)?.[1];
  if (res.status !== 200 || !secret) throw new Error(`launch code not redeemed (${res.status})`);
  return secret;
}

/** A window as boot.js leaves it when it starts the app: the session secret, and the account counter the program reported then. */
export interface PageWindow {
  secret: string;
  account: number;
}

/** What boot.js does for a window once the program is signed in: redeem the launch code, then keep the account counter from GET SESSION_PATH. */
export async function openWindow(port: number, code: string): Promise<PageWindow> {
  const secret = await openSession(port, code);
  const res = await raw(port, { path: SESSION_PATH, headers: { [SESSION_HEADER]: secret } });
  const account = (JSON.parse(res.body) as { account?: unknown }).account;
  if (res.status !== 200 || typeof account !== "number" || !Number.isInteger(account)) throw new Error(`the program reported no account counter (${res.status})`);
  return { secret, account };
}

/** The headers a same-origin fetch from the page sends. */
export const pageHeaders = (port: number, secret: string | null): Record<string, string> => ({
  Origin: `http://127.0.0.1:${port}`,
  "Sec-Fetch-Site": "same-origin",
  ...(secret ? { [SESSION_HEADER]: secret } : {}),
});

/**
 * A `fetch` for code written for the page (the shim): relative URLs resolve against the program, and the browser's
 * same-origin headers are added, as a browser adds them.
 */
export function pageFetch(port: number): typeof fetch {
  return ((input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, `http://127.0.0.1:${port}/mordecai/`);
    const headers = new Headers(init.headers);
    for (const [k, v] of Object.entries(pageHeaders(port, null))) headers.set(k, v);
    return nativeFetch(url, { ...init, headers });
  }) as typeof fetch;
}

/**
 * Makes this process look like the window to the page transport (src/lib/local-route/transport.ts), which reads its
 * globals at each call: a sessionStorage holding the window's secret and account counter (null: neither) and the
 * page's fetch.
 */
export function asPage(port: number, window: PageWindow | null): void {
  const store = new Map<string, string>(window ? [[SESSION_STORAGE_KEY, window.secret], [ACCOUNT_STORAGE_KEY, String(window.account)]] : []);
  Object.assign(globalThis, {
    sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
    fetch: pageFetch(port),
  });
}

/** POST /api/op from a window, with its account counter in the envelope. */
export async function op(port: number, window: PageWindow, tableName: string, operationName: string, parameters?: Record<string, unknown>): Promise<OpResponse> {
  const res = await raw(port, {
    method: "POST",
    path: OP_PATH,
    headers: { ...pageHeaders(port, window.secret), "Content-Type": "application/json" },
    body: JSON.stringify({ tableName, operationName, parameters, account: window.account }),
  });
  if (res.status !== 200) throw new Error(`op answered HTTP ${res.status}`);
  return JSON.parse(res.body) as OpResponse;
}
