import { mutateJson, readJson } from "@/lib/drive";
import { namesMatch } from "@/lib/names";
import { STARTER_ROOMS } from "@/lib/boss-content";
import type { RawResponse, Room, RoleId, Session, TotalsRow } from "@/lib/boss-types";
import { DEFAULT_THRESHOLDS, type Thresholds } from "@/lib/boss-engine";
import { deleteWhyIn, safeCopy } from "@/lib/boss-why";
import { treesOnLoad, type RaidTree, type StoredRaids } from "@/lib/raid-tree";

// Boss Rooms files in the data folder. Why text is saved only in the sessions
// file, through boss-why's safeCopy("store") and deleteWhyIn (ADR 0010).

export const ROOMS_PATH = "/Team Strengths Tracker/boss-rooms.json";
export const SESSIONS_PATH = "/Team Strengths Tracker/boss-sessions.json";
export const TOTALS_PATH = "/Team Strengths Tracker/boss-rooms-totals.json";

/** Changes to a starter room that don't touch its scenario (so comparisons stay fair). */
export type StarterOverlay = Partial<Pick<Room, "archived" | "reference" | "referenceType" | "type" | "review" | "anonymized">>;

/** The Boss Room library file. Raids live only in `raidTrees`; a v1.5.0 `raid` plan converts on load. */
export interface RoomsFile extends StoredRaids<StarterOverlay> {
  version: 1;
}

export interface SessionsFile {
  version: 1;
  sessions: Session[];
}

export interface TotalsFile {
  version: 1;
  /** Totals only: no names, addresses or why text. */
  rows: TotalsRow[];
}

const EMPTY_ROOMS: RoomsFile = { version: 1, rooms: [], starter: {}, raidTrees: {} };
const EMPTY_SESSIONS: SessionsFile = { version: 1, sessions: [] };
const EMPTY_TOTALS: TotalsFile = { version: 1, rows: [] };

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** The library file as read: any other top-level keys kept, v1.5.0 plans already trees. Every write goes through this, so no write stores a plan. */
export function readRoomsFile(cur: unknown): RoomsFile {
  const raw = obj(cur);
  const raidTrees = Object.fromEntries(Object.entries(obj(raw.raidTrees)).filter(([, v]) => Array.isArray(v))) as Record<string, RaidTree[]>;
  const file = { ...raw, version: 1 as const, rooms: arr(raw.rooms).filter((r) => typeof obj(r).key === "string") as Room[], starter: obj(raw.starter) as Record<string, StarterOverlay>, raidTrees };
  return treesOnLoad(file, (key) => STARTER_ROOMS.find((r) => r.key === key));
}

export async function fetchRoomsFile(): Promise<RoomsFile> {
  return readRoomsFile(await readJson<unknown>(ROOMS_PATH, EMPTY_ROOMS));
}

/**
 * The rooms in the chosen starter pack: that pack's starter rooms and every room the Manager owns (every room when no
 * pack is chosen). The Room library, the Sessions picker and the Raids tab all list from it, so they agree.
 */
export function inPack<R extends Pick<Room, "role" | "source">>(rooms: R[], role: RoleId | ""): R[] {
  return role ? rooms.filter((r) => r.role === role || r.source !== "starter") : rooms;
}

/** What the Raids tab lists: the Raids in the chosen pack (`inPack`) that aren't archived. */
export function raidsInPack<R extends Pick<Room, "role" | "source" | "type" | "archived">>(rooms: R[], role: RoleId | ""): R[] {
  return inPack(rooms, role).filter((r) => r.type === "raid" && !r.archived);
}

/** The library: starter rooms (with the manager's overlays) plus their own rooms. */
export function library(file: RoomsFile): Room[] {
  const starters = STARTER_ROOMS.map((r) => ({ ...r, ...(file.starter[r.key] ?? {}) }));
  return [...file.rooms, ...starters];
}

export function saveRoom(room: Room): Promise<void> {
  return mutateJson<RoomsFile>(ROOMS_PATH, EMPTY_ROOMS, (cur) => {
    const f = readRoomsFile(cur);
    if (room.source === "starter") {
      const { archived, reference, referenceType, type, review, anonymized } = room;
      return { ...f, starter: { ...f.starter, [room.key]: { archived, reference, referenceType, type, review, anonymized } } };
    }
    const i = f.rooms.findIndex((r) => r.key === room.key);
    return readRoomsFile({ ...f, rooms: i >= 0 ? f.rooms.map((r, k) => (k === i ? room : r)) : [room, ...f.rooms] });
  });
}

export function deleteRoomFile(key: string): Promise<void> {
  return mutateJson<RoomsFile>(ROOMS_PATH, EMPTY_ROOMS, (cur) => {
    const f = readRoomsFile(cur);
    const starter = { ...f.starter };
    delete starter[key];
    return { ...f, rooms: f.rooms.filter((r) => r.key !== key), starter };
  });
}

export async function fetchSessions(): Promise<Session[]> {
  const raw = obj(await readJson<unknown>(SESSIONS_PATH, EMPTY_SESSIONS));
  return (arr(raw.sessions) as Session[]).filter((s) => s && typeof s.id === "string" && s.room).map((s) => ({ ...s, held: arr(s.held) as RawResponse[], loadouts: arr(s.loadouts) as Session["loadouts"], decisions: arr(s.decisions) as Session["decisions"], outcomes: arr(s.outcomes) as Session["outcomes"], moves: arr(s.moves) as Session["moves"] }));
}

export function saveSession(s: Session): Promise<void> {
  return mutateJson<SessionsFile>(SESSIONS_PATH, EMPTY_SESSIONS, (cur) => {
    const list = arr(obj(cur).sessions) as Session[];
    const i = list.findIndex((x) => x.id === s.id);
    return { version: 1, sessions: i >= 0 ? list.map((x, k) => (k === i ? safeCopy("store", s, { stored: x }) : x)) : [safeCopy("store", s), ...list] };
  });
}

/** Merge a few fields into a saved session without replacing the rest. */
export function patchSession(id: string, patch: Partial<Omit<Session, "whyText" | "reasons">>): Promise<void> {
  return mutateJson<SessionsFile>(SESSIONS_PATH, EMPTY_SESSIONS, (cur) => ({ version: 1, sessions: (arr(obj(cur).sessions) as Session[]).map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
}

export function deleteSessions(ids: string[]): Promise<void> {
  const set = new Set(ids);
  return mutateJson<SessionsFile>(SESSIONS_PATH, EMPTY_SESSIONS, (cur) => ({ version: 1, sessions: (arr(obj(cur).sessions) as Session[]).filter((s) => !set.has(s.id)) }));
}

/** The people a Matchup decision or Outcome log result names, in any role: the one placed, and a decision's guide (the mentor of a stretch). */
const peopleIn = (x: unknown): unknown[] => [obj(x).name, obj(x).guide];
const namingAny = (names: readonly string[]) => (x: unknown) => peopleIn(x).some((n) => names.some((y) => namesMatch(y, n)));

/** Every name the Sessions' Matchup decisions and Outcome log results hold, in any role. */
export function matchupNames(sessions: Session[]): string[] {
  return sessions.flatMap((s) => [...arr(s.decisions), ...arr(s.outcomes)].flatMap(peopleIn)).filter((n): n is string => typeof n === "string");
}

/** Remove (ADR 0013): how many Matchup decisions and Outcome log results name these people, in any role: what removeMatchupsOf takes. */
export function matchupsNaming(sessions: Session[], names: readonly string[]): { matchups: number; results: number } {
  const is = namingAny(names);
  return { matchups: sessions.reduce((n, s) => n + arr(s.decisions).filter(is).length, 0), results: sessions.reduce((n, s) => n + arr(s.outcomes).filter(is).length, 0) };
}

/** Remove (ADR 0013): every Matchup decision and Outcome log result that names these people, in any role, leaves its Session; the rest of each Session is kept as saved. */
export function removeMatchupsOf(names: readonly string[]): Promise<void> {
  const leaving = namingAny(names);
  const keep = (xs: unknown) => arr(xs).filter((x) => !leaving(x));
  return mutateJson<SessionsFile>(SESSIONS_PATH, EMPTY_SESSIONS, (cur) => ({
    ...obj(cur),
    version: 1,
    sessions: (arr(obj(cur).sessions) as Session[]).map((s) => (s && typeof s === "object" ? { ...s, decisions: keep(s.decisions) as Session["decisions"], outcomes: keep(s.outcomes) as Session["outcomes"] } : s)),
  }));
}

/** Change every saved Session in one write (Remove makes a leaver's votes anonymous this way). Each Session goes through `change`; one it returns as it was is written as it was. */
export function rewriteSessions(change: (s: Session) => Session): Promise<void> {
  return mutateJson<SessionsFile>(SESSIONS_PATH, EMPTY_SESSIONS, (cur) => ({ ...obj(cur), version: 1, sessions: (arr(obj(cur).sessions) as Session[]).map((s) => (s && typeof s === "object" ? change(s) : s)) }));
}

/** Delete saved why text for some Sessions, or all; reason tags stay. */
export function deleteWhyText(ids: string[] | "all"): Promise<void> {
  return mutateJson<SessionsFile>(SESSIONS_PATH, EMPTY_SESSIONS, (cur) => ({ version: 1, sessions: deleteWhyIn(arr(obj(cur).sessions) as Session[], ids) }));
}

export async function fetchTotals(): Promise<TotalsRow[]> {
  const raw = obj(await readJson<unknown>(TOTALS_PATH, EMPTY_TOTALS));
  return arr(raw.rows) as TotalsRow[];
}

/** Replace a session's totals rows (one for the action, one per counteraction). */
export function writeTotals(key: string, rows: TotalsRow[]): Promise<void> {
  return mutateJson<TotalsFile>(TOTALS_PATH, EMPTY_TOTALS, (cur) => ({ version: 1, rows: [...(arr(obj(cur).rows) as TotalsRow[]).filter((r) => r.key !== key && !r.key.startsWith(`${key}:`)), ...rows] }));
}

export function deleteTotals(keys: string[]): Promise<void> {
  return mutateJson<TotalsFile>(TOTALS_PATH, EMPTY_TOTALS, (cur) => ({ version: 1, rows: (arr(obj(cur).rows) as TotalsRow[]).filter((r) => !keys.some((k) => r.key === k || r.key.startsWith(`${k}:`))) }));
}

/* ---------- Settings (inside team-settings.json) ---------- */

export interface FormMap {
  first: string;
  second: string;
  third: string;
  why: string;
  want: string;
  most: string;
  least: string;
  /** v1.6.0 optional questions: "" when the form doesn't ask them; absent on maps learned before v1.6.0 (they need a new test vote). */
  next?: string;
  sure?: string;
  useful?: string;
  change?: string;
}

export type VoteSource =
  | { kind: "forms"; formId: string; link: string; title: string; map: FormMap | null; calibratedRef: number; sequential: "yes" | "no" | "" }
  | { kind: "excel"; formId: string; link: string; title: string; drive: string; file: string; table: string }
  | { kind: "list"; site: string; list: string; confirmed: string[] };

export interface BossSettings {
  source: VoteSource | null;
  /** The Boss Rooms template form's duplicate link, set by an admin or the manager. */
  templateLink: string;
  role: RoleId | "";
  /** The manager answered the role question (a role, or every pack). */
  rolePicked: boolean;
  shared: { site: string; list: string; party: string } | null;
  thresholds: Partial<Thresholds>;
  /** Each Party's anchor room (group key → room key), rerun each quarter (ADR 0008). */
  anchors?: Record<string, string>;
}

export const EMPTY_BOSS: BossSettings = { source: null, templateLink: "", role: "", rolePicked: false, shared: null, thresholds: {}, anchors: {} };

export function parseBossSettings(raw: unknown): BossSettings {
  const b = obj(raw);
  const s = obj(b.source);
  let source: VoteSource | null = null;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  if (s.kind === "forms" && str(s.formId)) {
    const m = obj(s.map);
    const keys: (keyof FormMap)[] = ["first", "second", "third", "why", "want", "most", "least"];
    const map = keys.every((k) => typeof m[k] === "string") ? (Object.fromEntries(keys.map((k) => [k, m[k] as string])) as unknown as FormMap) : null;
    // v1.6.0 optional questions: kept when learned; absent means the map predates them.
    if (map) for (const k of ["next", "sure", "useful", "change"] as const) if (typeof m[k] === "string") map[k] = m[k] as string;
    source = { kind: "forms", formId: str(s.formId), link: str(s.link), title: str(s.title), map: map && map.first && map.second && map.third ? map : null, calibratedRef: Number(s.calibratedRef) || 0, sequential: s.sequential === "yes" || s.sequential === "no" ? s.sequential : "" };
  } else if (s.kind === "excel" && str(s.file)) {
    source = { kind: "excel", formId: str(s.formId), link: str(s.link), title: str(s.title), drive: str(s.drive), file: str(s.file), table: str(s.table) };
  } else if (s.kind === "list" && str(s.site) && str(s.list)) {
    source = { kind: "list", site: str(s.site), list: str(s.list), confirmed: arr(s.confirmed).filter((x): x is string => typeof x === "string") };
  }
  const sh = obj(b.shared);
  const th = obj(b.thresholds);
  const thresholds: Partial<Thresholds> = {};
  for (const k of Object.keys(DEFAULT_THRESHOLDS) as (keyof Thresholds)[]) if (typeof th[k] === "number" && Number.isFinite(th[k])) thresholds[k] = th[k] as number;
  return {
    source,
    templateLink: str(b.templateLink),
    role: (["customer-success", "sales", "engineering", "operations", "program", "people", "general"] as const).includes(b.role as RoleId) ? (b.role as RoleId) : "",
    rolePicked: b.rolePicked === true || (typeof b.role === "string" && b.role !== ""),
    shared: str(sh.site) && str(sh.list) ? { site: str(sh.site), list: str(sh.list), party: str(sh.party) } : null,
    thresholds,
    anchors: Object.fromEntries(Object.entries(obj(b.anchors)).filter((e): e is [string, string] => typeof e[1] === "string" && e[1] !== "")),
  };
}

export function thresholdsOf(b: BossSettings): Thresholds {
  return { ...DEFAULT_THRESHOLDS, ...b.thresholds };
}

export function newId(prefix: string): string {
  const r = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().replace(/-/g, "").slice(0, 12) : Math.random().toString(36).slice(2, 14);
  return `${prefix}-${r}`;
}
