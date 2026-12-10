// The Graph Seam (GraphPort) and its real Adapter. This is the only file that names a Graph host or attaches the
// Manager's token (docs/specs/local-route.md, section 3 and threat 7):
// - the host comes from the cloud setting (a fixed enum), never from the environment or a parameter;
// - a path is built by handlers from validated parts (seg() encodes one segment) and checked again here;
// - a nextLink is followed only when it starts with "<host>/v1.0/";
// - the bearer goes only to the pinned host; a 302/303/307 to an https: address is followed once with GET and
//   no Authorization (OneDrive's download redirect), anything else is refused;
// - one retry rule for every call, a batch's sub-requests included (retryWait): each call states whether repeating
//   it is safe; 429 is retried for any call, 503 only for a call that is safe to repeat, each after a Retry-After of
//   at most 30 s and at most twice; a 401 once after a forced token refresh;
// - a batch carries up to 20 sub-requests in one POST /$batch;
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
  /**
   * Whether sending this call twice does no harm, stated by every call. A read, an unconditional PUT or a DELETE is
   * safe. A write that adds something each time (send mail, create an event, add a list item) is not, and neither is
   * a conditional write (If-Match, or @microsoft.graph.conflictBehavior=fail): after a 503 it may have gone through,
   * and its repeat answers 412 or 409, which the Drive loop would read as someone else's change.
   */
  safeToRepeat: boolean;
}
export interface GraphResponse {
  status: number;
  /** Lower-case names. */
  headers: Record<string, string>;
  /** The parsed body; for a status of 400 and up, the reduced error `{ error: { code, message } }`. */
  json?: unknown;
  bytes?: Uint8Array;
}
/** One call inside a batch, relative to /v1.0. Its answer carries the sub-response's body as `json`. */
export interface GraphBatchRequest {
  method: GraphRequest["method"];
  /** Begins with "/"; checked like a direct request's path. */
  path: string;
  query?: Record<string, string>;
  /** Sent as JSON. */
  body?: unknown;
  /** As on a direct call (GraphRequest.safeToRepeat): a conditional write is not safe to repeat. */
  safeToRepeat: boolean;
}
export interface GraphPort {
  request(req: GraphRequest): Promise<GraphResponse>;
  /** Several calls in one POST /$batch; the answers come back in the order asked. */
  batch(reqs: readonly GraphBatchRequest[]): Promise<GraphResponse[]>;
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
/** The most sub-requests one $batch carries (Graph's own limit). */
export const MAX_BATCH_REQUESTS = 20;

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

  /** OneDrive's download redirect: a 302/303/307 to an https: address, followed once with GET and no Authorization. */
  async function follow(res: Response, expect: GraphRequest["expect"]): Promise<GraphResponse> {
    let next: URL | null = null;
    try {
      next = new URL(res.headers.get("location") ?? "");
    } catch {
      next = null;
    }
    if (![302, 303, 307].includes(res.status) || !next || next.protocol !== "https:") throw new GraphRefused("redirect");
    const followed = await send(next.href, { method: "GET" });
    if (!followed) return { status: 504, headers: {} };
    if (followed.status >= 300 && followed.status < 400) throw new GraphRefused("second redirect");
    return read(followed, expect);
  }

  /**
   * One exchange with Graph: the bearer on the pinned host, a redirect followed without it, and a 401 sent again
   * after a forced token refresh. `call.refreshed` spans one call and its retries: a second 401 means sign-in is required.
   */
  async function exchange(url: string, init: { method: string; headers: Record<string, string>; body?: RequestInit["body"] }, expect: GraphRequest["expect"], call: { refreshed: boolean }): Promise<GraphResponse> {
    let forceRefresh = false;
    for (;;) {
      const token = await deps.tokens.token(forceRefresh ? { forceRefresh: true } : undefined);
      const res = await send(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
      if (!res) return { status: 504, headers: {} };
      if (res.status >= 300 && res.status < 400) return follow(res, expect);
      if (res.status !== 401) return read(res, expect);
      await res.body?.cancel();
      if (call.refreshed) throw new SignInRequired();
      call.refreshed = forceRefresh = true;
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
      const call = { refreshed: false };
      for (let retried = 0; ; retried++) {
        const res = await exchange(url, { method: req.method, headers, body }, req.expect, call);
        const wait = retryWait(res, req.safeToRepeat, retried);
        if (wait === null) return res;
        await deps.sleep(wait);
      }
    },

    async batch(reqs) {
      if (reqs.length > MAX_BATCH_REQUESTS) throw new GraphRefused("batch size");
      const subs = reqs.map((r, i) => ({
        id: String(i + 1),
        method: r.method,
        url: relativeUrl(r.path, r.query),
        ...(r.body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: r.body }),
      }));
      // Each round sends what is still owed; an answer the rule says to send again waits for the next round.
      const answers: GraphResponse[] = new Array(reqs.length);
      const call = { refreshed: false };
      let owed = reqs.map((_, i) => i);
      for (let retried = 0; owed.length; retried++) {
        const body = JSON.stringify({ requests: owed.map((i) => subs[i]) });
        const res = await exchange(`${root}/$batch`, { method: "POST", headers: { "Content-Type": "application/json" }, body }, "json", call);
        const byId = res.status < 400 ? subResponses(res) : null;
        const again: number[] = [];
        let wait = 0;
        for (const i of owed) {
          const answer = byId ? subAnswer(byId.get(subs[i]!.id)) : res;
          const w = retryWait(answer, reqs[i]!.safeToRepeat, retried);
          if (w === null) answers[i] = answer;
          else {
            again.push(i);
            wait = Math.max(wait, w);
          }
        }
        if (again.length) await deps.sleep(wait);
        owed = again;
      }
      return answers;
    },
  };
}

/**
 * The one retry rule, for every call and every sub-request of a batch: how long to wait before sending it again,
 * or null to answer what came back. A 429 means Graph did nothing, so any call is sent again; after a 503 it may
 * have gone through, so only a call that is safe to repeat is. The wait is the server's Retry-After when it is at
 * most MAX_RETRY_AFTER_S, and a call is sent again at most MAX_THROTTLE_RETRIES times.
 */
function retryWait(res: GraphResponse, safeToRepeat: boolean, retried: number): number | null {
  if (retried >= MAX_THROTTLE_RETRIES) return null;
  if (res.status !== 429 && !(res.status === 503 && safeToRepeat)) return null;
  const wait = retryAfterSeconds(res.headers["retry-after"]);
  return wait !== null && wait <= MAX_RETRY_AFTER_S ? wait * 1000 : null;
}

/** A $batch answer's sub-responses by id. */
function subResponses(res: GraphResponse): Map<unknown, unknown> {
  const subs = (res.json as { responses?: unknown } | undefined)?.responses;
  return new Map((Array.isArray(subs) ? subs : []).map((s: { id?: unknown } | null) => [s?.id, s]));
}

/** One sub-response of a $batch as a GraphResponse; a missing or malformed one answers 502. */
function subAnswer(sub: unknown): GraphResponse {
  const s = sub as { status?: unknown; headers?: unknown; body?: unknown } | undefined;
  if (typeof s?.status !== "number") return { status: 502, headers: {} };
  const headers: Record<string, string> = {};
  if (s.headers && typeof s.headers === "object") for (const [k, v] of Object.entries(s.headers)) headers[k.toLowerCase()] = String(v);
  if (s.status >= 400) return { status: s.status, headers, json: reducedError(JSON.stringify(s.body ?? {})) };
  return s.body === undefined ? { status: s.status, headers } : { status: s.status, headers, json: s.body };
}
