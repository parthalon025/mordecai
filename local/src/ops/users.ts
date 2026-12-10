// Office 365 Users operations: the Party calls (docs/specs/local-route.md, section 6). Results keep the shapes
// src/lib/directory.ts reads under CMR: Graph's camelCase user for profile, reports and manager; the connector's
// PascalCase list for search; base64 text for a photo. Other people's job title, department and office are asked
// for only with config fullProfiles (User.Read.All); a 403 on that wider $select retries once with the basic set.
import { relativeUrl, retryAfterSeconds, seg, reducedError, type GraphPort, type GraphResponse } from "../graph.ts";
import { BadParameter, GraphFailure, base64, ok, withoutAnnotations, type Handler, type OpContext } from "./handler.ts";

export const BASIC_FIELDS = ["id", "displayName", "givenName", "surname", "mail", "userPrincipalName"] as const;
export const EXTENDED_FIELDS = ["jobTitle", "department", "officeLocation"] as const;
/** The eight fields the app's profile asks for; all readable for oneself under User.Read. */
export const PROFILE_FIELDS = ["id", "displayName", "givenName", "mail", "userPrincipalName", "jobTitle", "department", "officeLocation"] as const;
/** The fields the connector's user search matches a term against (Office 365 Users, "Search for users (V2)"). */
export const SEARCH_FIELDS = ["displayName", "givenName", "surname", "mail", "mailNickname", "userPrincipalName"] as const;
export const MAX_SEARCH_TERM = 100;
export const MAX_SEARCH_TOP = 999;
/** Concurrent report lookups that arrive within this window go out as one $batch. */
export const BATCH_WINDOW_MS = 10;
export const MAX_BATCH = 20;

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UPN = /^[^\s/\\?@]{1,113}@[A-Za-z0-9.-]{1,253}$/;

/** A directory id (GUID) or a user principal name; anything else is refused before a request. */
export function userId(raw: unknown, param = "id"): string {
  if (typeof raw !== "string" || !(GUID.test(raw) || UPN.test(raw))) throw new BadParameter(param);
  return raw;
}

function requested(raw: unknown, param = "$select"): string[] | null {
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw !== "string" || raw.length > 1000) throw new BadParameter(param);
  return raw.split(",").map((f) => f.trim());
}

/** The $select sent for other people: what the app asked for, limited to the allowed set, always with id and displayName. */
function selectFor(raw: unknown, extended: boolean): string {
  const allowed: string[] = [...BASIC_FIELDS, ...(extended ? EXTENDED_FIELDS : [])];
  const asked = requested(raw);
  const fields = asked ? allowed.filter((f) => asked.includes(f)) : allowed;
  for (const must of ["displayName", "id"]) if (!fields.includes(must)) fields.unshift(must);
  return fields.join(",");
}
const wantsExtended = (select: string) => EXTENDED_FIELDS.some((f) => select.split(",").includes(f));

/* ---------- $batch coalescing of concurrent GETs ---------- */

interface Pending {
  path: string;
  query: Record<string, string>;
  settle(r: Promise<GraphResponse>): void;
}
const batchers = new WeakMap<GraphPort, (path: string, query: Record<string, string>) => Promise<GraphResponse>>();
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * GETs that arrive within BATCH_WINDOW_MS of each other leave as one POST /$batch (up to MAX_BATCH); one alone
 * leaves as itself. A sub-request answered 429 is retried alone after its Retry-After.
 */
function batched(graph: GraphPort): (path: string, query: Record<string, string>) => Promise<GraphResponse> {
  let found = batchers.get(graph);
  if (found) return found;
  let queue: Pending[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  const single = (p: { path: string; query: Record<string, string> }) => graph.request({ method: "GET", path: p.path, query: p.query, expect: "json" });
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    const items = queue;
    queue = [];
    if (items.length === 1) return items[0]!.settle(single(items[0]!));
    const sent = graph.request({
      method: "POST",
      path: "/$batch",
      body: { requests: items.map((it, i) => ({ id: String(i + 1), method: "GET", url: relativeUrl(it.path, it.query) })) },
      expect: "json",
    });
    items.forEach((it, i) =>
      it.settle(
        sent.then(async (res) => {
          if (res.status >= 400) return res;
          const subs = ((res.json as { responses?: unknown[] } | undefined)?.responses ?? []) as { id?: string; status?: number; headers?: Record<string, string>; body?: unknown }[];
          const sub = subs.find((s) => s.id === String(i + 1));
          if (!sub || typeof sub.status !== "number") return { status: 502, headers: {} };
          const headers: Record<string, string> = {};
          for (const [k, v] of Object.entries(sub.headers ?? {})) headers[k.toLowerCase()] = String(v);
          if (sub.status === 429) {
            await sleep(Math.min(retryAfterSeconds(headers["retry-after"]) ?? 1, 30) * 1000);
            return single(it);
          }
          if (sub.status >= 400) return { status: sub.status, headers, json: reducedError(JSON.stringify(sub.body ?? {})) };
          return { status: sub.status, headers, json: sub.body };
        }),
      ),
    );
  };
  found = (path, query) =>
    new Promise<GraphResponse>((resolve, reject) => {
      queue.push({ path, query, settle: (r) => r.then(resolve, reject) });
      if (queue.length >= MAX_BATCH) flush();
      else if (!timer) timer = setTimeout(flush, BATCH_WINDOW_MS);
    });
  batchers.set(graph, found);
  return found;
}

/* ---------- Handlers ---------- */

/** Every page of a user list, following each @odata.nextLink. */
async function allPages(ctx: OpContext, first: GraphResponse): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = [];
  let page = ok(first);
  for (;;) {
    const body = (page.json ?? {}) as { value?: unknown; "@odata.nextLink"?: unknown };
    if (Array.isArray(body.value)) out.push(...(body.value as Record<string, unknown>[]));
    const next = body["@odata.nextLink"];
    if (typeof next !== "string") return out;
    page = ok(await ctx.graph.request({ method: "GET", nextLink: next, expect: "json" }));
  }
}

/** A person the app can show: no organizational contact, and a display name. */
const isPerson = (u: Record<string, unknown>) => u["@odata.type"] !== "#microsoft.graph.orgContact" && typeof u.displayName === "string" && u.displayName.trim() !== "";

/** GET through `get`, retried once with the basic fields when the extended $select is refused (403). */
async function withBasicFallback(ctx: OpContext, select: string, get: (select: string) => Promise<GraphResponse>): Promise<GraphResponse> {
  const res = await get(select);
  if (res.status !== 403 || !wantsExtended(select)) return res;
  ctx.log.write({ event: "fullProfilesRefused" });
  return get(select.split(",").filter((f) => !(EXTENDED_FIELDS as readonly string[]).includes(f)).join(","));
}

export const myProfile: Handler = async (params, ctx) => {
  const asked = requested(params.$select);
  const fields = asked ? PROFILE_FIELDS.filter((f) => asked.includes(f)) : [...PROFILE_FIELDS];
  const res = ok(await ctx.graph.request({ method: "GET", path: "/me", query: { $select: (fields.length ? fields : PROFILE_FIELDS).join(",") }, expect: "json" }));
  return { success: true, data: withoutAnnotations(res.json) };
};

export const directReports: Handler = async (params, ctx) => {
  const id = userId(params.id);
  const own = id.toLowerCase() === (await ctx.meId()).toLowerCase();
  const path = own ? "/me/directReports" : `/users/${seg(id)}/directReports`;
  const get = batched(ctx.graph);
  const first = await withBasicFallback(ctx, selectFor(params.$select, ctx.fullProfiles), (select) => get(path, { $select: select }));
  const people = (await allPages(ctx, first)).filter(isPerson).map(withoutAnnotations);
  return { success: true, data: { value: people } };
};

export const manager: Handler = async (params, ctx) => {
  const id = userId(params.id);
  const own = id.toLowerCase() === (await ctx.meId()).toLowerCase();
  const path = own ? "/me/manager" : `/users/${seg(id)}/manager`;
  const res = await withBasicFallback(ctx, selectFor(params.$select, ctx.fullProfiles), (select) =>
    ctx.graph.request({ method: "GET", path, query: { $select: select }, expect: "json" }),
  );
  // The app reads 404 as "no manager"; a manager it may not read is the same to it.
  if (res.status === 403 || res.status === 404) throw new GraphFailure(404);
  return { success: true, data: withoutAnnotations(ok(res).json) };
};

const pascal = (u: Record<string, unknown>, extended: boolean) => ({
  Id: u.id,
  DisplayName: u.displayName,
  GivenName: u.givenName,
  Surname: u.surname,
  Mail: u.mail,
  UserPrincipalName: u.userPrincipalName,
  ...(extended ? { JobTitle: u.jobTitle, Department: u.department, OfficeLocation: u.officeLocation } : {}),
});

export const searchUser: Handler = async (params, ctx) => {
  const raw = params.searchTerm ?? "";
  if (typeof raw !== "string" || raw.length > MAX_SEARCH_TERM) throw new BadParameter("searchTerm");
  const term = raw.trim();
  if (params.top !== undefined && (typeof params.top !== "number" || !Number.isInteger(params.top) || params.top < 1)) throw new BadParameter("top");
  if (!term && params.isSearchTermRequired === true) return { success: true, data: { value: [] } };
  const top = Math.min((params.top as number | undefined) ?? 100, MAX_SEARCH_TOP);
  const quoted = term.replaceAll("'", "''");
  const query: Record<string, string> = { $select: selectFor(undefined, ctx.fullProfiles), $top: String(top) };
  if (term) query.$filter = SEARCH_FIELDS.map((f) => `startswith(${f},'${quoted}')`).join(" or ");
  const res = await withBasicFallback(ctx, query.$select!, (select) => ctx.graph.request({ method: "GET", path: "/users", query: { ...query, $select: select }, expect: "json" }));
  const extended = ctx.fullProfiles;
  const people = ((ok(res).json as { value?: unknown } | undefined)?.value ?? []) as Record<string, unknown>[];
  return { success: true, data: { value: people.filter(isPerson).slice(0, top).map((u) => pascal(u, extended)) } };
};

export const userPhoto: Handler = async (params, ctx) => {
  const id = userId(params.id);
  const res = ok(await ctx.graph.request({ method: "GET", path: `/users/${seg(id)}/photo/$value`, expect: "bytes" }));
  return { success: true, data: base64(res.bytes ?? new Uint8Array()) };
};
