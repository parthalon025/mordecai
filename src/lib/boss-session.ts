import { APPROACH_IDS, type ApproachId, type ApproachOption, type RaidMove, type Room, type Session, type SessionStatus, type VoteWindow } from "@/lib/boss-types";
import { points, reactionFor, referenceLabel, reveal, roomLoadouts, rotatedDomains, shuffled, total } from "@/lib/boss-engine";
import { newId } from "@/lib/boss-store";
import { derive } from "@/lib/boss-capture";
import { MERGE, validate, type RaidTree, type TreeCounteraction } from "@/lib/raid-tree";
import { fromSkin, labelWord, mapStrings, midWord } from "@/lib/skin";
import { mailKey, nameKey, removeNames } from "@/lib/names";
import { whyAfterLeaving } from "@/lib/boss-why";

// The session state machine: pure steps from one status to the next.

/** The steps of a Session, named in the Skin's words (a switch of Skin reaches them). */
export const STEPS: { id: SessionStatus; label: string; hint: string }[] = fromSkin(() => [
  { id: "read", label: "Read", hint: "Everyone reads the room in silence." },
  { id: "vote1", label: labelWord("vote1"), hint: `Each ${midWord("crawler")} locks in a private ${midWord("loadout")}.` },
  { id: "roundrobin", label: "Round robin", hint: `Each ${midWord("crawler")} speaks once, from their own why line.` },
  { id: "discussion", label: "Discussion", hint: "Talk it through. You speak last." },
  { id: "vote2", label: labelWord("vote2"), hint: "Everyone votes again, privately." },
  { id: "revealed", label: labelWord("reveal"), hint: `The ${midWord("party")}'s ${midWord("loadout")}: #3, #2, #1.` },
]);

export const SINGLE_CLOCK: Partial<Record<SessionStatus, number>> = { read: 120, vote1: 60, roundrobin: 300, discussion: 300, vote2: 60 };
export const RAID_CLOCK: Partial<Record<SessionStatus, number>> = { read: 120, vote1: 60, roundrobin: 180, discussion: 120, vote2: 60, revealed: 60 };

export function clockFor(s: Session, status: SessionStatus): number {
  return (s.room.type === "raid" ? RAID_CLOCK : SINGLE_CLOCK)[status] ?? 0;
}

/** A Session's settings unless the Manager changes them on the Sessions form: ask "Want to lead this?", play the Approach round, the Manager doesn't vote and is left out of the numbers. */
export const DEFAULT_SESSION_SETTINGS: Readonly<Session["settings"]> = { wantToLead: true, approachRound: true, managerVotes: false, excludeManager: true };

/** Who plays a Session set up now: the Guild in view, else the whole Party (every Crawler in the roster). */
export function whoPlays(guild: Session["group"] | undefined, party: string[]): Session["group"] {
  return guild ? { key: guild.key, name: guild.name, members: guild.members } : { key: "", name: labelWord("party"), members: party };
}

export interface NewSessionInput {
  room: Room;
  group: Session["group"];
  settings: Session["settings"];
  cursor: number;
  sessionCount: number;
  source: Session["source"];
  today: string;
  /** The locked tree a Raid plays (from raidStartCheck). */
  tree?: RaidTree | null;
}

export function newSession(i: NewSessionInput): Session {
  const id = newId("bs");
  return {
    id,
    roomKey: i.room.key,
    room: i.room,
    group: i.group,
    date: i.today,
    settings: i.settings,
    windows: [],
    status: "draft",
    approachOrder: shuffled(APPROACH_IDS, id),
    domainOrder: rotatedDomains(i.sessionCount),
    chosen: null,
    tieBreak: false,
    moves: i.room.type === "raid" ? [{ id: "action", turn: 1, type: "action", chosen: null, tieBreak: false, injects: [] }] : [],
    endedEarly: false,
    revealedAt: "",
    review: { planned: "", happened: "", why: "", sustain: "", improve: "" },
    loadouts: [],
    held: [],
    decisions: [],
    outcomes: [],
    cursor: i.cursor,
    startRef: i.cursor,
    overrides: { assign: {}, ignore: [] },
    currentMove: i.room.type === "raid" ? "action" : "main",
    stepAt: "",
    stepSeconds: 0,
    source: i.source,
    totalsKey: newId("t"),
    ...(i.room.type === "raid" && i.tree ? { tree: i.tree, treeVersion: i.tree.version } : {}),
  };
}

const now = () => new Date().toISOString();

function closeOpen(windows: VoteWindow[], at: string): VoteWindow[] {
  return windows.map((w) => (w.close ? w : { ...w, close: at }));
}

/**
 * Move to a step: closes any open window (at `closeAt`, see closeTime in boss-vote-reader), opens a vote window for
 * vote steps, and restarts the clock.
 */
export function goTo(s: Session, status: SessionStatus, at = now(), closeAt = at): Session {
  let windows = closeOpen(s.windows, closeAt);
  if (status === "vote1" || status === "vote2" || status === "panel") {
    windows = [...windows, { id: newId("w"), kind: status, move: status === "panel" ? "panel" : s.currentMove, open: at, close: "" }];
  }
  return { ...s, windows, status, stepAt: at, stepSeconds: clockFor(s, status) };
}

export function extend(s: Session, seconds = 60): Session {
  return { ...s, stepSeconds: s.stepSeconds + seconds };
}

export function nextStep(status: SessionStatus): SessionStatus | null {
  const i = STEPS.findIndex((x) => x.id === status);
  if (status === "draft" || status === "panel") return "read";
  return i >= 0 && i < STEPS.length - 1 ? STEPS[i + 1].id : null;
}

export function windowFor(s: Session, kind: "vote1" | "vote2", move = s.currentMove): VoteWindow | undefined {
  return [...s.windows].reverse().find((w) => w.kind === kind && w.move === move);
}

/** Reveal: the vote is closed (at `closeAt`) and nothing sent after that moment counts. */
export function revealNow(s: Session, at = now(), closeAt = at): Session {
  const done = goTo(s, "revealed", at, closeAt);
  return { ...done, revealedAt: s.revealedAt || closeAt };
}

/* ---------- Raids ---------- */

/**
 * Records the Party's choice; when the Manager decides (a tie, or no "Most like me" answers), also the Vote 2 split
 * behind it (all zero with no answers).
 */
export function chooseApproach(s: Session, id: ApproachId, tie: boolean, split?: RaidMove["split"]): Session {
  if (s.room.type !== "raid") return { ...s, chosen: id, tieBreak: tie };
  const moves = s.moves.map((m) => (m.id === s.currentMove ? { ...m, chosen: id, tieBreak: tie, ...(tie && split ? { split } : {}) } : m));
  return derive({ ...s, moves, chosen: s.currentMove === "action" ? id : s.chosen, tieBreak: s.currentMove === "action" ? tie : s.tieBreak });
}

/** After the Merge: open the short debrief vote ("Most useful strength today", "One thing to change"). Moving on closes it. */
export function openDebrief(s: Session, at = now()): Session {
  if (s.status !== "merge" || s.windows.some((w) => w.kind === "debrief")) return s;
  return { ...s, windows: [...closeOpen(s.windows, at), { id: newId("w"), kind: "debrief", move: "merge", open: at, close: "" }] };
}

/** The debrief vote's window, if it was opened. */
export function debriefWindow(s: Session): VoteWindow | undefined {
  return s.windows.find((w) => w.kind === "debrief");
}

/** Release the reaction for the chosen approach and open the counteraction move. */
export function startCounter(s: Session, rerun: boolean, at = now()): Session {
  if (s.tree) return startTreeCounter(s, s.tree, rerun, at);
  const cur = s.moves.find((m) => m.id === s.currentMove);
  const chosen = cur?.chosen;
  if (!chosen) return s;
  const re = reactionFor(s.room, chosen, rerun);
  const turn = s.moves.filter((m) => m.type === "counter").length + 1;
  const id = `counter-${turn}`;
  const moves = [...s.moves.map((m) => (m.id === s.currentMove ? { ...m, reaction: re?.id, version: re?.version } : m)), { id, turn, type: "counter" as const, chosen: null, tieBreak: false, reaction: re?.id, version: re?.version, injects: [] }];
  return goTo({ ...s, moves, currentMove: id, revealedAt: "" }, "read", at);
}

export function startMerge(s: Session, endedEarly: boolean, at = now()): Session {
  if (s.tree) {
    // End early only from a Turn 1 counteraction; an approach never goes straight to the Merge.
    if (s.currentMove === "action" || s.currentMove === "merge") return s;
    const cur = s.moves.find((m) => m.id === s.currentMove);
    const c = cur && chosenOption(s.tree, cur);
    const moves = [...s.moves.map((m) => (m === cur ? { ...m, ...(c ? { counteraction: c.id } : {}) } : m)), { id: "merge", turn: s.moves.length, type: "merge" as const, chosen: null, tieBreak: false, injects: [] }];
    const early = s.currentMove === "counter-1";
    return { ...goTo({ ...s, moves, currentMove: "merge" }, "merge", at), endedEarly: early };
  }
  const moves = [...s.moves, { id: "merge", turn: s.moves.length, type: "merge" as const, chosen: null, tieBreak: false, injects: [] }];
  return { ...goTo({ ...s, moves, currentMove: "merge" }, "merge", at), endedEarly };
}

export function addInject(s: Session, text: string): Session {
  return { ...s, moves: s.moves.map((m) => (m.id === s.currentMove ? { ...m, injects: [...m.injects, text] } : m)) };
}

/** The reveal time for a given move: the end of its vote 2 window once revealed. */
export function moveRevealedAt(s: Session, move: string): string {
  if (move === s.currentMove) return s.revealedAt;
  const w2 = windowFor(s, "vote2", move);
  return w2?.close ?? "";
}

/** The reveal for one move of a session (vote 1 vs vote 2), with its reference when the room has one. */
export function revealFor(
  s: Session,
  move: string,
  opts: { profileOf?: (v: string) => import("@/lib/roster").Person | undefined; consensus?: Record<string, number> | null; th?: import("@/lib/boss-engine").Thresholds } = {},
): import("@/lib/boss-engine").Reveal {
  const w1 = windowFor(s, "vote1", move);
  const w2 = windowFor(s, "vote2", move);
  const v1 = w1 ? roomLoadouts(s.loadouts, w1.id, s.settings.excludeManager) : [];
  const v2 = w2 ? roomLoadouts(s.loadouts, w2.id, s.settings.excludeManager) : [];
  let reference: { type: "judgment" | "consensus"; label: string; points: Record<string, number> } | null = null;
  if (move === "main" || move === "action") {
    const panelWins = s.windows.filter((w) => w.kind === "panel").map((w) => w.id);
    const panelPts = points(s.loadouts.filter((l) => panelWins.includes(l.window)));
    if (s.room.referenceType === "judgment" && total(panelPts) > 0) reference = { type: "judgment", label: "Judgment (panel)", points: panelPts };
    else if (s.room.referenceType === "judgment" && s.room.reference && total(s.room.reference.points) > 0)
      reference = { type: "judgment", label: referenceLabel(s.room.reference, "judgment"), points: s.room.reference.points };
    else if (s.room.referenceType === "consensus" && opts.consensus) reference = { type: "consensus", label: referenceLabel(undefined, "consensus"), points: opts.consensus };
  }
  return reveal(v1, v2, { profileOf: opts.profileOf, reference, th: opts.th });
}

/* ---------- Raid tree (live) ---------- */

/** The tree a Raid Session plays, or the problems that stop it starting: the latest version must be locked and valid. A v1.5.0 plan is already its first version (converted on load). */
export function raidStartCheck(history: RaidTree[]): { tree: RaidTree | null; problems: string[] } {
  const latest = history.at(-1);
  if (!latest) return { tree: null, problems: [`Build this ${midWord("raid")}'s tree in the room editor before you run it.`] };
  const errors = validate(latest).issues.filter((i) => i.severity === "error");
  if (errors.length) return { tree: null, problems: [...new Set(errors.map((i) => i.message))].slice(0, 5) };
  if (!latest.locked) return { tree: null, problems: [`Lock version ${latest.version} of this ${midWord("raid")}'s tree in the room editor before you run it.`] };
  return { tree: latest, problems: [] };
}

/** The four counteraction options after a reaction, lettered A–D in tree order. */
export function counterOptionsFor(tree: RaidTree, reactionId: string | undefined): ApproachOption[] {
  return tree.counteractions.filter((c) => c.afterReaction === reactionId).slice(0, 4).map((c, i) => ({ id: APPROACH_IDS[i]!, text: c.text, domain: c.domain }));
}

function chosenOption(tree: RaidTree, m: RaidMove): TreeCounteraction | undefined {
  if (m.type !== "counter" || !m.chosen) return undefined;
  return tree.counteractions.filter((c) => c.afterReaction === m.reaction)[APPROACH_IDS.indexOf(m.chosen)];
}

/** What the locked tree allows after the current move's choice: the reaction, Turn 2, or the Merge. Null until a choice is made. */
export function raidNext(s: Session): "reaction" | "turn2" | "merge" | null {
  const cur = s.moves.find((m) => m.id === s.currentMove);
  if (!s.tree || !cur?.chosen) return null;
  if (cur.type === "action") return "reaction";
  const c = chosenOption(s.tree, cur);
  return s.currentMove === "counter-1" && c && c.goesTo !== MERGE ? "turn2" : "merge";
}

function startTreeCounter(s: Session, tree: RaidTree, rerun: boolean, at: string): Session {
  const cur = s.moves.find((m) => m.id === s.currentMove);
  if (!cur?.chosen || raidNext(s) === "merge") return s;
  const c = chosenOption(tree, cur);
  const target = cur.type === "action" ? tree.approaches.find((a) => a.id === cur.chosen)?.goesTo : c?.goesTo;
  const r = tree.reactions.find((x) => x.id === target);
  if (!r) return s;
  const version = r.turn === 1 && rerun ? ("heroic" as const) : ("normal" as const);
  const turn = s.moves.filter((m) => m.type === "counter").length + 1;
  const id = `counter-${turn}`;
  const moves = [
    ...s.moves.map((m) => (m === cur ? { ...m, ...(cur.type === "action" ? { reaction: r.id, version } : { counteraction: c!.id }) } : m)),
    { id, turn, type: "counter" as const, chosen: null, tieBreak: false, reaction: r.id, version, injects: [] },
  ];
  return goTo({ ...s, moves, currentMove: id, revealedAt: "" }, "read", at);
}

/* ---------- A Crawler who leaves (ADR 0013) ---------- */

/** Who Remove takes out of the Boss Rooms file: roster names, and the sign-in addresses their votes carry (any case). */
export interface Leavers {
  names: readonly string[];
  mails?: readonly string[];
}

function isLeaver(who: Leavers) {
  const names = new Set(who.names.map(nameKey).filter(Boolean));
  const mails = new Set((who.mails ?? []).map(mailKey).filter(Boolean));
  return { name: (n: unknown) => typeof n === "string" && names.has(nameKey(n)), mail: (m: unknown) => typeof m === "string" && mails.has(mailKey(m)) };
}

// The text the Manager wrote into a Session, by where it sits: the room copy (and a v1.5.0 plan in it), the Raid tree it played, injects, the
// review and a result's note. Ids, links and set values (domains, sources, categories) are never text.
const WRITTEN = /\.(?:title|happening|involved|stakes|success|constraints|text|normal|heroic|inject|reason|phaseNote|note|merge|planned|happened|why|sustain|improve|injects\[\d+\])$|^\.room\.raid\.reactions\[\d+\]\.(?:likely|dangerous)\.source$/;

/** The Session with these names replaced by "[person]" in the text the Manager wrote and in its group's name, and whether any was there. A name in `stay` is never rewritten (removeNames' `keep`). */
function withoutNamesIn(s: Session, names: readonly string[], stay: readonly string[]): { session: Session; named: boolean } {
  let named = false;
  const text = (t: string) => {
    const out = removeNames(t, names, { keep: stay });
    named ||= out !== t;
    return out;
  };
  const scrub = <T>(o: T, at: string): T => mapStrings(o, (t, where) => (WRITTEN.test(where) ? text(t) : t), at);
  const session = {
    ...s,
    ...(s.room ? { room: scrub(s.room, ".room") } : {}),
    ...(s.tree ? { tree: scrub(s.tree, ".tree") } : {}),
    ...(s.moves ? { moves: scrub(s.moves, ".moves") } : {}),
    ...(s.review ? { review: scrub(s.review, ".review") } : {}),
    ...(s.outcomes ? { outcomes: scrub(s.outcomes, ".outcomes") } : {}),
    ...(s.group ? { group: { ...s.group, name: text(s.group.name) } } : {}),
  };
  return { session, named };
}

/** The leavers' own answers, found by sign-in address: counted votes not yet anonymous, held responses and debrief answers. */
function answersOf(s: Session, is: ReturnType<typeof isLeaver>) {
  return {
    counted: (s.loadouts ?? []).filter((l) => !l.flags?.left && is.mail(l.voter)),
    held: (s.held ?? []).filter((h) => is.mail(h.voter)),
    debrief: (s.debrief ?? []).filter((d) => is.mail(d.voter)),
  };
}

const refsOf = (a: ReturnType<typeof answersOf>) => [...a.counted, ...a.held, ...a.debrief].map((x) => x.ref);

/**
 * What one Session holds of the leavers: votes (counted, held and debrief answers, found by sign-in address), their place in the frozen
 * group, which holds display names and so is read by name or by address, and whether the text the Manager wrote into it or a why line
 * another Crawler wrote names them (one per Session, however many places do).
 */
export function sessionFootprint(s: Session, who: Leavers, stay: readonly string[]): { votes: number; listed: number; text: number } {
  const is = isLeaver(who);
  const mine = answersOf(s, is);
  const named = withoutNamesIn(s, who.names, stay).named || whyAfterLeaving(s, { own: refsOf(mine), names: who.names, keep: stay }).named;
  return {
    listed: (s.group?.members ?? []).filter((m) => is.name(m) || is.mail(m)).length,
    votes: mine.counted.length + mine.held.length + mine.debrief.length,
    text: named ? 1 : 0,
  };
}

/**
 * The Session after the leavers are gone from it: their counted votes stay as anonymous totals (flagged `left`, voter a label that means
 * one leaver in this Session only, so their Vote 1 and Vote 2 still pair and two leavers still count as two); their held responses,
 * debrief answers and why text are deleted (the reason tags stay); they leave the frozen group; their name in the text the Manager wrote
 * (a Raid title, injects, the review, a Guild name) becomes "[person]", because once they leave the group nothing tells the Party read to
 * scrub it, and so does their name in why lines other Crawlers wrote (ADR 0018). `stay` is everyone still on the roster: a name of theirs is
 * never rewritten, so the leaver's first name alone stays when one of them has it. Response numbers are remembered as numbers only, so a
 * recount never reads them by name again. The same Session comes back when it held nothing of theirs.
 */
export function forgetPeople(s: Session, who: Leavers, stay: readonly string[]): Session {
  const f = sessionFootprint(s, who, stay);
  if (!f.votes && !f.listed && !f.text) return s;
  const is = isLeaver(who);
  const labels = new Map<string, string>();
  let top = (s.loadouts ?? []).reduce((n, l) => (l.flags?.left ? Math.max(n, Number(/^left:(\d+)$/.exec(l.voter)?.[1] ?? 0)) : n), 0);
  const label = (voter: string) => {
    const v = mailKey(voter);
    if (!labels.has(v)) labels.set(v, `left:${++top}`);
    return labels.get(v)!;
  };
  const mine = answersOf(s, is);
  const loadouts = (s.loadouts ?? []).map((l) => (mine.counted.includes(l) ? { ...l, voter: label(l.voter), flags: { ...l.flags, left: true } } : l));
  const gone = refsOf(mine);
  const scrubbed = withoutNamesIn(s, who.names, stay).session;
  return whyAfterLeaving(
    {
      ...scrubbed,
      loadouts,
      held: (s.held ?? []).filter((h) => !is.mail(h.voter)),
      ...(s.debrief ? { debrief: s.debrief.filter((d) => !is.mail(d.voter)) } : {}),
      anonymousRefs: [...new Set([...(s.anonymousRefs ?? []), ...gone])],
      ...(scrubbed.group ? { group: { ...scrubbed.group, members: scrubbed.group.members.filter((m) => !is.name(m) && !is.mail(m)) } } : {}),
    },
    { own: gone, names: who.names, keep: stay },
  ).session;
}
