// The Graph Seam (GraphPort) and its real Adapter. This is the only file that names a Graph host or attaches the
// Manager's token (docs/specs/local-route.md, section 3 and threat 7):
// - the host comes from the cloud setting (a fixed enum), never from the environment or a parameter;
// - a path is built by handlers from validated parts (seg() encodes one segment) and checked again here;
// - a nextLink is followed only when it starts with "<host>/v1.0/";
// - the bearer goes only to the pinned host; a 302/303/307 to an https: address is followed once with GET and
//   no Authorization (OneDrive's download redirect), anything else is refused;
// - 429/503 with Retry-After <= 30 s is retried at most twice; a 401 once after a forced token refresh;
// - a fetch rejection is NetworkUnreachable; a request over 30 s answers 504;
// - an error body is reduced to { code, message }, and that message is never logged or shown.
import type { Cloud } from "./config.ts";
import { NetworkUnreachable, SignInRequired, type TokenProvider } from "./tokens.ts";

export interface GraphRequest {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Begins with "/", relative to /v1.0; built only from validated parts through seg(). */
  path?: string;
  /** Absolute; must start with "<pinned host>/v1.0/". */
  nextLink?: string;
  query?: Record<string, string>;
  headers?: Record<string, string>;
  body?: unknown;
  expect: "json" | "bytes" | "none";
}
export interface GraphResponse {
  status: number;
  /** Lower-case names. */
  headers: Record<string, string>;
  /** The parsed body; for a status of 400 and up, the reduced error `{ error: { code, message } }`. */
  json?: unknown;
  bytes?: Uint8Array;
}
export interface GraphPort {
  request(req: GraphRequest): Promise<GraphResponse>;
}

export const GRAPH_HOSTS: Record<Cloud, string> = {
  global: "https://graph.microsoft.com",
  usgov: "https://graph.microsoft.us",
  "usgov-dod": "https://dod-graph.microsoft.us",
};
export const GRAPH_TIMEOUT_MS = 30_000;
/** The longest Retry-After the Adapter waits out, in seconds. */
export const MAX_RETRY_AFTER_S = 30;
export const MAX_THROTTLE_RETRIES = 2;

/** A path, nextLink or redirect the Adapter refuses to follow: a program bug, never sent. */
export class GraphRefused extends Error {
  constructor(what: string) {
    super(`Graph request refused: ${what}`);
    this.name = "GraphRefused";
  }
}

/** One path segment, percent-encoded. An empty segment, "." and ".." are refused. */
export function seg(s: string): string {
  if (typeof s !== "string" || s === "" || s === "." || s === "..") throw new GraphRefused("segment");
  return encodeURIComponent(s);
}

const PATH_BAD = /\.\.|[?#\\]|\/\/|[\s\p{Cc}]/u;
const QUERY_KEY = /^[$@A-Za-z0-9_.-]{1,64}$/;
const FORBIDDEN_HEADERS = new Set(["authorization", "host", "cookie", "proxy-authorization"]);

/** "<path>?<query>" relative to /v1.0, after the same checks as a direct request: also the url of a $batch sub-request. */
export function relativeUrl(path: string | undefined, query: Record<string, string> = {}): string {
  if (typeof path !== "string" || !path.startsWith("/") || PATH_BAD.test(path)) throw new GraphRefused("path");
  const q = Object.entries(query).map(([k, v]) => {
    if (!QUERY_KEY.test(k) || typeof v !== "string") throw new GraphRefused("query");
    return `${k}=${encodeURIComponent(v)}`;
  });
  return `${path}${q.length ? `?${q.join("&")}` : ""}`;
}

/** Seconds from a Retry-After header (seconds or an HTTP date), or null when there is none. */
export function retryAfterSeconds(value: string | undefined): number | null {
  if (!value) return null;
  if (/^\d+$/.test(value.trim())) return Number(value.trim());
  const at = Date.parse(value);
  return Number.isNaN(at) ? null : Math.max(0, Math.ceil((at - Date.now()) / 1000));
}

/** A Graph error body reduced to its code and message; the message is never logged and never reaches the page. */
export function reducedError(text: string): { error: { code: string; message: string } } {
  let code = "";
  let message = "";
  try {
    const e = (JSON.parse(text) as { error?: { code?: unknown; message?: unknown } }).error;
    if (typeof e?.code === "string" && /^[A-Za-z0-9_.-]{1,64}$/.test(e.code)) code = e.code;
    if (typeof e?.message === "string") message = e.message.slice(0, 500);
  } catch {
    // Not JSON: nothing to keep.
  }
  return { error: { code, message } };
}

export function createGraph(deps: {
  cloud: Cloud;
  tokens: Pick<TokenProvider, "token">;
  fetch: typeof fetch;
  sleep(ms: number): Promise<void>;
  timeoutMs?: number;
}): GraphPort {
  const host = GRAPH_HOSTS[deps.cloud];
  if (!host) throw new GraphRefused("cloud");
  const root = `${host}/v1.0`;
  const timeoutMs = deps.timeoutMs ?? GRAPH_TIMEOUT_MS;

  function urlOf(req: GraphRequest): string {
    if (req.nextLink !== undefined) {
      if (typeof req.nextLink !== "string" || !req.nextLink.startsWith(`${root}/`)) throw new GraphRefused("nextLink");
      return req.nextLink;
    }
    return `${root}${relativeUrl(req.path, req.query)}`;
  }

  /** fetch with the timeout; null when the request timed out, NetworkUnreachable when it failed to go out. */
  async function send(url: string, init: RequestInit): Promise<Response | null> {
    try {
      return await deps.fetch(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
    } catch (e) {
      if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) return null;
      throw new NetworkUnreachable();
    }
  }

  async function read(res: Response, expect: GraphRequest["expect"]): Promise<GraphResponse> {
    const headers: Record<string, string> = {};
    res.headers.forEach((v, k) => {
      headers[k.toLowerCase()] = v;
    });
    if (res.status >= 400) return { status: res.status, headers, json: reducedError(await res.text().catch(() => "")) };
    if (expect === "bytes") return { status: res.status, headers, bytes: new Uint8Array(await res.arrayBuffer()) };
    const text = await res.text();
    if (expect === "none" || text === "") return { status: res.status, headers };
    try {
      return { status: res.status, headers, json: JSON.parse(text) };
    } catch {
      return { status: 502, headers, json: { error: { code: "", message: "" } } };
    }
  }

  return {
    async request(req) {
      const url = urlOf(req);
      const headers: Record<string, string> = {};
      for (const [k, v] of Object.entries(req.headers ?? {})) if (!FORBIDDEN_HEADERS.has(k.toLowerCase())) headers[k] = v;
      let body: RequestInit["body"];
      if (req.body instanceof Uint8Array) {
        body = req.body;
        if (!Object.keys(headers).some((k) => k.toLowerCase() === "content-type")) headers["Content-Type"] = "application/octet-stream";
      } else if (req.body !== undefined) {
        body = JSON.stringify(req.body);
        headers["Content-Type"] = "application/json";
      }
      let refreshed = false;
      let throttled = 0;
      for (;;) {
        const token = await deps.tokens.token(refreshed ? { forceRefresh: true } : undefined);
        const res = await send(url, { method: req.method, headers: { ...headers, Authorization: `Bearer ${token}` }, body });
        if (!res) return { status: 504, headers: {} };
        if (res.status >= 300 && res.status < 400) {
          const location = res.headers.get("location") ?? "";
          let next: URL | null = null;
          try {
            next = new URL(location);
          } catch {
            next = null;
          }
          if (![302, 303, 307].includes(res.status) || !next || next.protocol !== "https:") throw new GraphRefused("redirect");
          const follow = await send(next.href, { method: "GET" });
          if (!follow) return { status: 504, headers: {} };
          if (follow.status >= 300 && follow.status < 400) throw new GraphRefused("second redirect");
          return read(follow, req.expect);
        }
        if (res.status === 401) {
          await res.body?.cancel();
          if (refreshed) throw new SignInRequired();
          refreshed = true;
          continue;
        }
        if ((res.status === 429 || res.status === 503) && throttled < MAX_THROTTLE_RETRIES) {
          const wait = retryAfterSeconds(res.headers.get("retry-after") ?? undefined);
          if (wait !== null && wait <= MAX_RETRY_AFTER_S) {
            await res.body?.cancel();
            throttled++;
            await deps.sleep(wait * 1000);
            continue;
          }
        }
        return read(res, req.expect);
      }
    },
  };
}
