import { assignResponses } from "@/lib/boss-engine";
import { derive, splitDebrief } from "@/lib/boss-capture";
import { APPROACH_IDS, type RawResponse, type Session } from "@/lib/boss-types";
import type { VoteSourceReader } from "@/lib/vote-source";
import { pollDelay, useLive } from "@/lib/boss-live";
import { captureWhy } from "@/lib/boss-why";
import { revealNow } from "@/lib/boss-session";

// Reading votes while a window is open: when to poll, what one read does
// (read back after a reload, new responses, gaps), how memory is recounted,
// what is worth saving, when a closing window closes and what the reveal counts,
// and the polling loop with its back-off. The vote source (vote-source.ts) does
// the reading, whichever kind it is; tests build it on a fake of the connectors.
// The clock is injected so tests drive the loop. The useVoteReader hook only
// supplies the session cache and hands saves on.

/** Reading waits until a session, a source and every crawler's address are there. */
function canRead(session: Session | undefined, hasSource: boolean, directoryReady: boolean): session is Session {
  return !!session && hasSource && directoryReady;
}

/**
 * Recompute counted loadouts and held responses from what's in memory. Once the vote is revealed, a counted loadout
 * or debrief answer whose response has left the source stays counted (a closed vote does not shrink when Forms is
 * cleared); only Leave out removes one. While the Session is open, memory alone decides, except for the votes of
 * someone who has left: memory never reads those again, so they stay counted, revealed or not, until Left out.
 */
export function recount(s: Session, responses: RawResponse[], members: string[], manager: string): Session {
  // Voters saw shuffled letters: map each displayed letter back to its approach.
  const relabel = (a: RawResponse["most"]) => (a ? (s.approachOrder[APPROACH_IDS.indexOf(a)] ?? a) : null);
  // A response of someone who has left is never read by name again (Remove kept its vote as an anonymous total, ADR 0013).
  const anonymous = new Set(s.anonymousRefs ?? []);
  const inRange = responses
    .filter((r) => !anonymous.has(r.ref) && (r.source !== "forms" || (Number(r.ref) > s.startRef && Number(r.ref) <= s.cursor)))
    .map((r) => ({ ...r, most: relabel(r.most), least: relabel(r.least) }));
  const { votes, debrief } = splitDebrief(s, inRange, members);
  const a = assignResponses({ windows: s.windows, members, manager, revealedAt: s.revealedAt, assign: s.overrides.assign, ignore: s.overrides.ignore }, votes);
  // A Raid clears revealedAt for each move, so a leaver's votes on an earlier move must survive an unrevealed recount too.
  const leavers = s.loadouts.filter((l) => l.flags?.left && !s.overrides.ignore.includes(l.ref));
  if (!s.revealedAt) return derive({ ...s, loadouts: [...a.counted, ...leavers].sort((x, y) => x.submitted.localeCompare(y.submitted)), held: a.held, ...(debrief.length || s.debrief ? { debrief } : {}) });
  const present = new Set(inRange.map((r) => r.ref));
  const gone = (ref: string) => !present.has(ref) && !s.overrides.ignore.includes(ref);
  const loadouts = latestOf([...a.counted, ...s.loadouts.filter((l) => gone(l.ref))], (l) => `${l.window}|${l.voter}`);
  const answers = latestOf([...debrief, ...(s.debrief ?? []).filter((d) => gone(d.ref))], (d) => d.voter);
  return derive({ ...s, loadouts, held: a.held, ...(answers.length || s.debrief ? { debrief: answers } : {}) });
}

/** One entry per key: the later `submitted`, the higher response number on a tie, ordered by `submitted` as `assignResponses` orders them. */
function latestOf<T extends { ref: string; submitted: string }>(list: T[], key: (x: T) => string): T[] {
  const latest = new Map<string, T>();
  for (const x of list) {
    const prev = latest.get(key(x));
    if (!prev || x.submitted > prev.submitted || (x.submitted === prev.submitted && Number(x.ref) > Number(prev.ref))) latest.set(key(x), x);
  }
  return [...latest.values()].sort((a, b) => a.submitted.localeCompare(b.submitted));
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
  source: VoteSourceReader | null;
  group: { ready: boolean; members: string[]; manager: string };
}

/**
 * One read of the vote source into this tab's memory, then a recount from
 * memory. `changed` is the session to hand on (new counts or new why lines),
 * `saved` whether the counts changed. Throws when the source can't be read.
 */
export async function readVotes(input: ReadInput): Promise<{ changed: Session | null; saved: boolean }> {
  const { source, group } = input;
  const s = (input.session && input.fresh(input.session.id)) ?? input.session;
  if (!canRead(s, !!source, group.ready) || !source) return { changed: null, saved: false };
  const live = useLive.getState();
  const read = await source.read(s, { have: new Set(Object.keys(live.responses[s.id] ?? {})), absent: live.absent[s.id] ?? new Set<string>() });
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
