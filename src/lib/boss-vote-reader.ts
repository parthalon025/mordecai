import { assignResponses } from "@/lib/boss-engine";
import { derive, splitDebrief } from "@/lib/boss-capture";
import { APPROACH_IDS, type RawResponse, type Session } from "@/lib/boss-types";
import { FormsError, normalizeForms, readResponse } from "@/lib/boss-forms";
import { readSourceRows, type SourceRead } from "@/lib/boss-sources";
import type { VoteSource } from "@/lib/boss-store";
import { pollDelay, useLive } from "@/lib/boss-live";
import { captureWhy } from "@/lib/boss-why";
import { revealNow } from "@/lib/boss-session";

// Reading votes while a window is open: when to poll, what one read does
// (read back after a reload, new responses, gaps), how memory is recounted,
// what is worth saving, when a closing window closes and what the reveal counts,
// and the polling loop with its back-off. The vote
// source is a port (Forms responses or Excel/list rows: the connectors in the
// app, a fake in tests); the clock is injected so tests drive the loop. The
// useVoteReader hook only supplies the session cache and hands saves on.

/** How many new response numbers one read looks at. */
export const BATCH = 25;
/** How far past a missing number a read looks for a later response. */
export const LOOK_AHEAD = 4;

/** Reading waits until a session, a source and every crawler's address are there. */
function canRead(session: Session | undefined, hasSource: boolean, directoryReady: boolean): session is Session {
  return !!session && hasSource && directoryReady;
}

/**
 * Numbers already counted (startRef < n <= cursor) that are neither in memory
 * nor known missing: read these back before recounting (after a reload).
 */
function rereadRefs(s: Pick<Session, "startRef" | "cursor">, have: Record<string, unknown>, absent: Set<string>): number[] {
  const out: number[] = [];
  for (let n = s.startRef + 1; n <= s.cursor; n++) if (!have[String(n)] && !absent.has(String(n))) out.push(n);
  return out;
}

interface ScanResult<T> {
  found: { n: number; rec: T }[];
  cursor: number;
  gaps: string[];
}

/**
 * Reads new responses after `cursor`. A missing number is a gap only when a
 * later one (up to LOOK_AHEAD ahead, skipping known-missing numbers) exists,
 * and only after reading it again: a response can land between two reads.
 */
async function scanNew<T>(cursor: number, absent: Set<string>, readAt: (n: number) => Promise<T | null>): Promise<ScanResult<T>> {
  const found: { n: number; rec: T }[] = [];
  const gaps: string[] = [];
  for (let i = 0; i < BATCH; i++) {
    const n = cursor + 1;
    const rec = await readAt(n);
    if (!rec) {
      let jumped = false;
      for (let k = 2; k <= LOOK_AHEAD; k++) {
        if (absent.has(String(cursor + k))) continue;
        const ahead = await readAt(cursor + k);
        if (ahead) {
          for (let g = 1; g < k; g++) {
            const again = await readAt(cursor + g);
            if (again) found.push({ n: cursor + g, rec: again });
            else gaps.push(String(cursor + g));
          }
          found.push({ n: cursor + k, rec: ahead });
          cursor += k;
          jumped = true;
          break;
        }
      }
      if (!jumped) break;
      continue;
    }
    found.push({ n, rec });
    cursor = n;
  }
  return { found, cursor, gaps };
}

/** Recompute counted loadouts and held responses from what's in memory. */
export function recount(s: Session, responses: RawResponse[], members: string[], manager: string): Session {
  // Voters saw shuffled letters: map each displayed letter back to its approach.
  const relabel = (a: RawResponse["most"]) => (a ? (s.approachOrder[APPROACH_IDS.indexOf(a)] ?? a) : null);
  const inRange = responses
    .filter((r) => r.source !== "forms" || (Number(r.ref) > s.startRef && Number(r.ref) <= s.cursor))
    .map((r) => ({ ...r, most: relabel(r.most), least: relabel(r.least) }));
  const { votes, debrief } = splitDebrief(s, inRange, members);
  const a = assignResponses({ windows: s.windows, members, manager, revealedAt: s.revealedAt, assign: s.overrides.assign, ignore: s.overrides.ignore }, votes);
  return derive({ ...s, loadouts: a.counted, held: a.held, ...(debrief.length || s.debrief ? { debrief } : {}) });
}

interface ReaderState {
  /** The copy the read started from. */
  read: Session;
  /** The freshest copy now (the manager may have moved on while reading). */
  latest: Session | undefined;
  /** Every response in memory for this session. */
  memory: RawResponse[];
  members: string[];
  manager: string;
}

interface Decision {
  /** The recounted session, or null when there's nothing to count. */
  counts: Session | null;
  /** Save only when the cursor, counted loadouts, held refs or debrief answers changed. */
  save: Session | null;
}

/** After a read reached `cursor`: recount from memory against the freshest copy. */
function next(state: ReaderState, fetched: { cursor: number }): Decision {
  if (!state.memory.length && fetched.cursor === state.read.cursor) return { counts: null, save: null };
  const cur = state.latest ?? state.read;
  const counts = recount({ ...cur, cursor: Math.max(cur.cursor, fetched.cursor) }, state.memory, state.members, state.manager);
  const same =
    counts.cursor === cur.cursor &&
    JSON.stringify(counts.loadouts) === JSON.stringify(cur.loadouts) &&
    JSON.stringify(counts.held.map((h) => h.ref)) === JSON.stringify(cur.held.map((h) => h.ref)) &&
    JSON.stringify(counts.debrief ?? []) === JSON.stringify(cur.debrief ?? []);
  return { counts, save: same ? null : counts };
}

/* ---------- One read ---------- */

/** The vote source port: Forms responses by number, or Excel/list rows since the session started. */
export interface VoteReads {
  response(formId: string, n: number): Promise<Record<string, unknown> | null>;
  rows(source: Exclude<VoteSource, { kind: "forms" }>, session: Session): Promise<SourceRead>;
}

export const connectorReads: VoteReads = { response: readResponse, rows: readSourceRows };

/** When to read: poll while a window is open, read back once for a closed session (why lines), never without one. */
export function pollMode(session: Session | undefined): "none" | "once" | "live" {
  if (!session) return "none";
  return session.windows.some((w) => !w.close) ? "live" : "once";
}

export interface ReadInput {
  /** The session in view. */
  session: Session | undefined;
  /** The freshest saved copy (the manager may have moved on while reading). */
  fresh: (id: string) => Session | undefined;
  source: VoteSource | null;
  group: { ready: boolean; members: string[]; manager: string };
  reads?: VoteReads;
}

/**
 * One read of the vote source into this tab's memory, then a recount from
 * memory. `changed` is the session to hand on (new counts or new why lines),
 * `saved` whether the counts changed. Throws when the source can't be read.
 */
export async function readVotes(input: ReadInput): Promise<{ changed: Session | null; saved: boolean }> {
  const { source, group } = input;
  const reads = input.reads ?? connectorReads;
  const s = (input.session && input.fresh(input.session.id)) ?? input.session;
  if (!canRead(s, !!source, group.ready) || !source) return { changed: null, saved: false };
  const live = useLive.getState();
  const absent = live.absent[s.id] ?? new Set<string>();
  let read: SourceRead;
  if (source.kind === "forms") {
    const map = source.map;
    if (!map) throw new FormsError("Finish setup: send the test vote so Mordecai can read your form.", "other");
    // Never recount from partial memory (after a reload): read back what's missing first.
    const now = new Date().toISOString();
    for (const n of rereadRefs(s, live.responses[s.id] ?? {}, absent)) {
      const rec = await reads.response(source.formId, n);
      if (rec) live.add(s.id, [normalizeForms(rec, map, n, now)]);
      else live.markAbsent(s.id, [String(n)]);
    }
    const scanAt = new Date().toISOString();
    const scan = await scanNew(s.cursor, useLive.getState().absent[s.id] ?? absent, (n) => reads.response(source.formId, n));
    read = { found: scan.found.map((f) => normalizeForms(f.rec, map, f.n, scanAt)), cursor: scan.cursor, gaps: scan.gaps };
  } else {
    read = await reads.rows(source, s);
  }
  if (read.gaps.length) live.markAbsent(s.id, read.gaps);
  if (read.found.length) live.add(s.id, read.found);
  // Recount every time from memory, so a stale save heals itself on the next read.
  const memory = Object.values(useLive.getState().responses[s.id] ?? {});
  const stored = input.fresh(s.id);
  const { save } = next({ read: s, latest: stored, memory, members: group.members, manager: group.manager }, read);
  // Why lines are saved privately with their reason tags until the manager deletes them (ADR 0010).
  const base = save ?? stored ?? s;
  const withWhy = captureWhy(base, memory);
  return { changed: save || withWhy !== base ? withWhy : null, saved: !!save };
}

/* ---------- Closing a vote ---------- */

const allRead = (id: string) => Object.values(useLive.getState().responses[id] ?? {});

/**
 * When the open vote windows close: now, or just after the newest vote this tab has already read if that is later.
 * Forms stamps votes with its own clock and this PC's clock can run behind it, so a vote read (and shown as locked
 * in) before the close can carry a later time; it must still count. Pass it as goTo's or revealNow's `closeAt`.
 */
export function closeTime(session: string, at = new Date().toISOString()): string {
  const now = Date.parse(at);
  let close = now;
  for (const r of allRead(session)) {
    const t = Date.parse(r.submitted);
    if (Number.isFinite(t) && t >= close) close = t + 1;
  }
  return close === now ? at : new Date(close).toISOString();
}

/**
 * Close voting and reveal: one last read (a failing source reveals what's already read), then the revealed session
 * counted from everything in memory after that read, against the read's own result (its save may not have reached
 * `fresh` yet). The caller saves it and writes totals from it. Null without a session.
 */
export async function revealVotes(input: ReadInput, at = new Date().toISOString()): Promise<Session | null> {
  if (!input.session) return null;
  const id = input.session.id;
  const read = await readVotes(input).then((r) => r.changed, () => null);
  const latest = read ?? input.fresh(id) ?? input.session;
  return recount(revealNow(latest, at, closeTime(id, at)), allRead(id), input.group.members, input.group.manager);
}

/* ---------- Polling ---------- */

/**
 * One polling step: shows "reading", runs the read, shows idle or the error,
 * and returns the delay before the next step (pollDelay of the error count),
 * or null when polling stopped during the read. Errors are counted in a row
 * across reads and reset by a good read, so a failing source is read after
 * 8, 16, then every 30 seconds.
 */
export async function pollStep(s: { id: string; read: () => Promise<unknown>; stopped: () => boolean }): Promise<number | null> {
  const { setStatus } = useLive.getState();
  setStatus(s.id, "reading");
  try {
    await s.read();
    if (s.stopped()) return null;
    setStatus(s.id, "idle");
  } catch (e) {
    if (s.stopped()) return null;
    console.warn("vote read failed");
    setStatus(s.id, "error", e instanceof Error ? e.message : "The vote source didn't respond.");
  }
  return pollDelay(useLive.getState().status[s.id]?.errors ?? 0);
}

export interface Clock {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export const realClock: Clock = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};

/** Reads now and after each step's delay until the returned stop is called. */
export function startPolling(s: { id: string; read: () => Promise<unknown>; clock?: Clock }): () => void {
  const clock = s.clock ?? realClock;
  let timer: unknown;
  let stopped = false;
  const loop = async () => {
    const delay = await pollStep({ id: s.id, read: s.read, stopped: () => stopped });
    if (delay !== null && !stopped) timer = clock.set(loop, delay);
  };
  void loop();
  return () => {
    stopped = true;
    if (timer !== undefined) clock.clear(timer);
  };
}
