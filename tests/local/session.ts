// Talking to a running program the way the window does: redeem a launch code for the session secret, then call the
// API with the page's headers (same-origin Origin and Sec-Fetch-Site, the session header). `raw` sends exactly the
// request a test describes (any Host, any header), for the guard checks.
import http from "node:http";
import { OP_PATH, SESSION_HEADER, SESSION_STORAGE_KEY, type OpResponse } from "../../local/src/wire.ts";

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

/** The session secret a launch code unlocks, read from the redemption document's mordecai-session meta. */
export async function openSession(port: number, code: string): Promise<string> {
  const res = await raw(port, { path: `/mordecai/launch?code=${encodeURIComponent(code)}` });
  const secret = /<meta name="mordecai-session" content="([^"]+)">/.exec(res.body)?.[1];
  if (res.status !== 200 || !secret) throw new Error(`launch code not redeemed (${res.status})`);
  return secret;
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
 * Makes this process look like the window to the shim (src/lib/local-route/data-client.ts), which reads its
 * globals at each call: a sessionStorage holding `secret` (null: none) and the page's fetch.
 */
export function asPage(port: number, secret: string | null): void {
  const store = new Map<string, string>(secret ? [[SESSION_STORAGE_KEY, secret]] : []);
  Object.assign(globalThis, {
    sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
    fetch: pageFetch(port),
  });
}

/** POST /api/op from the page. */
export async function op(port: number, secret: string, tableName: string, operationName: string, parameters?: Record<string, unknown>): Promise<OpResponse> {
  const res = await raw(port, {
    method: "POST",
    path: OP_PATH,
    headers: { ...pageHeaders(port, secret), "Content-Type": "application/json" },
    body: JSON.stringify({ tableName, operationName, parameters }),
  });
  if (res.status !== 200) throw new Error(`op answered HTTP ${res.status}`);
  return JSON.parse(res.body) as OpResponse;
}
