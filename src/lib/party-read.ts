import { approachCounts, domainSplit, points, raidMetrics, ranked, roomLoadouts, shift, themeFrom } from "@/lib/boss-engine";
import { agreementBand, BLIND_SPOT_MIN_VOTERS, blindSpots, certaintyMedian, DEFAULT_THRESHOLDS, medianHalfUp, type Agreement, type Thresholds } from "@/lib/party-stats";
export { agreementBand, BLIND_SPOT_MIN_VOTERS, medianHalfUp };
import { safeCopy } from "@/lib/boss-why";
import { APPROACH_IDS, type ApproachId, type CountedLoadout, type Pressure, type RaidMove, type Room, type RoomCategory, type Session } from "@/lib/boss-types";
import { nameKey, removeNames } from "@/lib/names";
import { DOMAINS, THEME_DOMAIN, type Domain } from "@/lib/roster";
import { legacyPlan, pressedBy, treePresses, type RaidTree } from "@/lib/raid-tree";
import { knownSkins, lowerWord, word } from "@/lib/skin";
import { daysBetween, localDay } from "@/lib/day";

// The Party read (ADR 0008): a totals-only packet for one played Session, the
// anchor and pressure-variety history, and the local Duel prep pick. Pure.
// The packet is built from an allow-list of numbers and IDs: no names, Crawler
// IDs, individual answers, why text or debrief free text can reach it.

export const PARTYREAD_FORMAT = "mordecai.partyread/1";
/** The anchor room is due again after a quarter. */
export const ANCHOR_DAYS = 91;
/** The next vignette never presses the same domain more than this many vignettes in a row. */
export const MAX_SAME_PRESS = 2;
export const REASON_TAGS = ["customer", "people", "process", "risk", "speed", "longTerm", "evidence"] as const;
export type ReasonTag = (typeof REASON_TAGS)[number];

type DomainKey = "executing" | "influencing" | "relationshipBuilding" | "strategicThinking";
const KEY: Record<Domain, DomainKey> = { Executing: "executing", Influencing: "influencing", "Relationship Building": "relationshipBuilding", "Strategic Thinking": "strategicThinking" };
const KEY_ORDER: Domain[] = ["Executing", "Influencing", "Relationship Building", "Strategic Thinking"];
type DomainCounts = Record<DomainKey, number>;

export interface PartyReadVote { domainSplit: DomainCounts; topThemes: { theme: string; points: number }[]; agreement: Agreement }
export interface PartyReadMove {
  moveId: string;
  kind: "action" | "counteraction";
  turn: 1 | 2;
  optionTaken: string;
  reactionPressed: Domain | "None";
  questionsAsked: { expectedNext: boolean; certainty: boolean; prediction: boolean };
  vote1: PartyReadVote;
  vote2: PartyReadVote;
  shiftPercent: number;
  optionVotes: { optionId: string; count: number }[];
  predictedMostPicked: { optionId: string; count: number }[];
  expectedNext: DomainCounts;
  certaintyMedian: number;
  reasonTags: Record<ReasonTag | "untagged", number>;
  blindSpots: Domain[];
  whereMoved: Domain | "None";
}
export interface PartyRead {
  format: typeof PARTYREAD_FORMAT;
  raid: { title: string; treeVersion: string };
  problemSet: { category: RoomCategory; pressures: Pressure[] };
  session: { date: string; voterCount: number; runType: "Normal" | "Heroic" };
  moves: PartyReadMove[];
  debrief: { mostUsefulStrength: { theme: string; count: number }[] };
  history: PartyHistory;
}
export interface PartyHistory { sessionsInProblemSet: number; anchorDue: boolean; lastPressedDomains: Domain[] }

export interface PartyReadInput {
  /** Every Session (the Party's are picked by group key) for the history. */
  sessions: Session[];
  /** The Party's anchor room key, or "" when none is marked. */
  anchorRoom: string;
  today: string;
  /** Names to remove from the Raid title (scrubNames). */
  names: string[];
  /** Guild names to remove from it, whole (scrubNames). */
  groups?: string[];
  th?: Thresholds;
  /** Reason tags on a vote 2 why line, or null when it has none. Default reads the Session's saved tags (`Session.reasons`, by response ref; kept after the text is deleted). */
  tagsOf?: (l: CountedLoadout) => string[] | null;
}

/** What a Party read keeps out of its packet and its briefs: people's names, and Guild names, which go whole. */
export interface ScrubList {
  names: string[];
  groups: string[];
}

/**
 * What a Party read keeps out of its packet and its briefs: everyone on the roster now, the Session's own members (who stay named after they
 * leave the roster) and each org Guild's lead; and the Guild names, the Session's own and every Guild's ("Avery's Guild" names its lead). A
 * Skin's own word for the Party or a Guild is never on the list, whatever the group was called: it would turn "third-party" into a name.
 */
export function scrubNames(o: { roster: readonly string[]; members: readonly string[]; group?: { key: string; name: string }; guilds?: readonly { name: string; lead?: string }[] }): ScrubList {
  const words = new Set(knownSkins().flatMap((skin) => (["party", "guild"] as const).flatMap((t) => [word(t, {}, skin), word(t, { many: true }, skin)])).map(nameKey));
  const once = (xs: (string | undefined)[]) => {
    const seen = new Set<string>();
    return xs.map((x) => (x ?? "").trim()).filter((x) => x && !words.has(nameKey(x)) && !seen.has(nameKey(x)) && !!seen.add(nameKey(x)));
  };
  return {
    names: once([...o.members, ...o.roster, ...(o.guilds ?? []).map((g) => g.lead)]),
    groups: once([o.group?.key ? o.group.name : undefined, ...(o.guilds ?? []).map((g) => g.name)]),
  };
}

const zero = (): DomainCounts => ({ executing: 0, influencing: 0, relationshipBuilding: 0, strategicThinking: 0 });
const played = (s: Session) => !!s.revealedAt;
/** Whole local days from one session date or timestamp to another. */
const dayDiff = (a: string, b: string) => daysBetween(localDay(a), localDay(b));
/** boss-why tag names → packet keys ("long term" → longTerm). */
const tagKey = (t: string): ReasonTag | "untagged" | null => (t === "long term" ? "longTerm" : t === "untagged" || (REASON_TAGS as readonly string[]).includes(t) ? (t as ReasonTag | "untagged") : null);

function vote(ls: CountedLoadout[], th: Thresholds): PartyReadVote {
  const pts = points(ls);
  const split = domainSplit(pts);
  const ds = zero();
  for (const d of DOMAINS) ds[KEY[d]] = split[d];
  return { domainSplit: ds, topThemes: ranked(pts).slice(0, 5).map((r) => ({ theme: r.theme, points: r.points })), agreement: agreementBand(ls, th) };
}

/** The options a move's vote offered, by letter → option ID. */
function optionIds(s: Session, m: RaidMove | null): Partial<Record<ApproachId, string>> {
  const out: Partial<Record<ApproachId, string>> = {};
  if (s.tree && m?.type === "counter") s.tree.counteractions.filter((c) => c.afterReaction === m.reaction).slice(0, 4).forEach((c, i) => (out[APPROACH_IDS[i]!] = c.id));
  else for (const id of APPROACH_IDS) out[id] = id;
  return out;
}

/** The Party's played Sessions, newest first. */
function partySessions(sessions: Session[], groupKey: string): Session[] {
  return sessions.filter((x) => played(x) && x.group.key === groupKey).sort((a, b) => b.date.localeCompare(a.date) || b.revealedAt.localeCompare(a.revealedAt));
}

/** The domain a Session's first reaction pressed (what the vignette pressed), or null. */
export function sessionPressed(s: Session): Domain | null {
  const i = s.moves.findIndex((m) => m.type === "action");
  return i >= 0 ? pressedBy(s, s.moves.find((m, k) => k > i && m.type === "counter")) : null;
}

/** Anchor due and the domains the last vignettes pressed, for one Party. */
export function partyHistory(sessions: Session[], groupKey: string, anchorRoom: string, today: string, category?: RoomCategory): PartyHistory {
  const mine = partySessions(sessions, groupKey);
  const anchorLast = mine.find((x) => x.roomKey === anchorRoom);
  return {
    sessionsInProblemSet: Math.max(1, mine.filter((x) => category === undefined || x.room.category === category).length),
    anchorDue: !!anchorRoom && (!anchorLast || dayDiff(anchorLast.date, today) >= ANCHOR_DAYS),
    lastPressedDomains: mine.map(sessionPressed).filter((d): d is Domain => !!d).slice(0, 3),
  };
}

/** The packet for one played Session, or why it can't be made. */
export function partyRead(session: Session, input: PartyReadInput): { packet: PartyRead | null; problem: string } {
  const s = safeCopy("shared", session);
  input = { ...input, sessions: input.sessions.map((x) => safeCopy("shared", x)) };
  const th = input.th ?? DEFAULT_THRESHOLDS;
  const tagsOf = input.tagsOf ?? ((l: CountedLoadout) => s.reasons?.[l.ref]?.tags ?? null);
  if (!played(s)) return { packet: null, problem: "The Session hasn't been revealed yet." };
  const pressures = s.room.pressures.slice(0, 3);
  if (!pressures.length) return { packet: null, problem: "Add at least one pressure to the Room first." };
  const exclude = s.settings.excludeManager;
  const win = (kind: "vote1" | "vote2", move: string) => s.windows.filter((w) => w.kind === kind && w.move === move).map((w) => w.id);
  const votesOf = (kind: "vote1" | "vote2", move: string) => win(kind, move).flatMap((id) => roomLoadouts(s.loadouts, id, exclude));
  const raid = s.room.type === "raid";
  const list: { m: RaidMove | null; id: string }[] = raid ? s.moves.filter((m) => m.type !== "merge").map((m) => ({ m, id: m.id })) : [{ m: null, id: "main" }];
  const voters = new Set<string>();
  const moves: PartyReadMove[] = [];
  let actionV2: Record<string, number> | null = null;
  for (const { m, id } of list.slice(0, 3)) {
    const v1 = votesOf("vote1", id);
    const v2 = votesOf("vote2", id);
    if (!v1.length && !v2.length) continue;
    for (const l of [...v1, ...v2]) voters.add(l.voter);
    const ids = optionIds(s, m);
    const counts = approachCounts(v2);
    const letter = m ? m.chosen : s.chosen;
    const idx = m ? s.moves.indexOf(m) : -1;
    const following = idx >= 0 ? s.moves[idx + 1] : undefined;
    const pressed = following?.type === "counter" ? pressedBy(s, following) : null;
    const next = zero();
    let asksNext = false;
    for (const l of v1) if (l.next !== undefined) { asksNext = true; if (l.next) next[KEY[l.next]]++; }
    const sure = [...v2].map((l) => l.sure);
    const tags = Object.fromEntries([...REASON_TAGS, "untagged"].map((t) => [t, 0])) as PartyReadMove["reasonTags"];
    for (const l of v2) {
      const t = tagsOf(l);
      if (t === null) continue;
      const known = [...new Set(t.map(tagKey))].filter((x): x is ReasonTag => !!x && x !== "untagged");
      if (!known.length) tags.untagged++;
      for (const k of known) tags[k]++;
    }
    const firsts = new Set(v1.map((l) => THEME_DOMAIN[l.picks[0] ?? ""]).filter(Boolean));
    const p1 = points(v1);
    const p2 = points(v2);
    const counter = m?.type === "counter";
    const thisPressed = counter ? pressedBy(s, m!) : null;
    const moved = counter && actionV2 && thisPressed ? raidMetrics(actionV2, p2, thisPressed)?.movedToward ?? null : null;
    if (!counter) actionV2 = p2;
    const sh = shift(p1, p2);
    moves.push({
      moveId: id,
      kind: counter ? "counteraction" : "action",
      turn: (m?.turn === 2 ? 2 : 1),
      optionTaken: (letter && (counter ? m!.counteraction ?? ids[letter] : ids[letter])) || "None",
      reactionPressed: pressed ?? "None",
      questionsAsked: { expectedNext: asksNext, certainty: [...v1, ...v2].some((l) => l.sure !== undefined), prediction: false },
      vote1: vote(v1, th),
      vote2: vote(v2, th),
      shiftPercent: sh === null ? 0 : Math.round(sh * 100),
      optionVotes: APPROACH_IDS.filter((a) => ids[a]).map((a) => ({ optionId: ids[a]!, count: counts[a].most })),
      predictedMostPicked: [],
      expectedNext: next,
      certaintyMedian: certaintyMedian(sure),
      reasonTags: tags,
      blindSpots: blindSpots(KEY_ORDER, firsts, v1.length),
      whereMoved: moved ?? "None",
    });
  }
  if (!moves.length) return { packet: null, problem: "No counted votes in this Session." };
  const useful = new Map<string, number>();
  for (const d of s.debrief ?? []) {
    const t = themeFrom(d.useful);
    if (t) useful.set(t, (useful.get(t) ?? 0) + 1);
  }
  const title = removeNames(s.room.title, input.names, { groups: input.groups }).replace(/\s+/g, " ").trim();
  const turn1 = s.moves.find((m) => m.type === "counter");
  const history = partyHistory(input.sessions.some((x) => x.id === s.id) ? input.sessions : [...input.sessions, s], s.group.key, input.anchorRoom, input.today, s.room.category);
  return {
    problem: "",
    packet: {
      format: PARTYREAD_FORMAT,
      // wording-ok: a value in the Party read format, which leaves the app for Copilot and Gestalt
      raid: { title: (title.length >= 3 ? title : "Untitled Raid").slice(0, 80), treeVersion: String(s.tree?.version ?? s.treeVersion ?? legacyPlan(s.room)?.treeVersion ?? 1).slice(0, 20) },
      problemSet: { category: s.room.category, pressures },
      // wording-ok: runType values are fixed by the Party read format
      session: { date: localDay(s.date), voterCount: Math.min(500, voters.size), runType: turn1?.version === "heroic" || turn1?.set === "dangerous" ? "Heroic" : "Normal" },
      moves,
      debrief: { mostUsefulStrength: [...useful].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5).map(([theme, count]) => ({ theme, count })) },
      history,
    },
  };
}

/** True when pressing this domain again would make it more than MAX_SAME_PRESS in a row. */
export function pressedTooOften(d: Domain, lastPressed: Domain[]): boolean {
  const run = lastPressed.slice(0, MAX_SAME_PRESS);
  return run.length === MAX_SAME_PRESS && run.every((x) => x === d);
}

/** The domain the next vignette presses (the brief's rule, run locally): a blind spot first, else the lowest vote 1 share; never a third time in a row. */
export function nextTarget(p: Pick<PartyRead, "moves" | "history">): Domain {
  const share = Object.fromEntries(KEY_ORDER.map((d) => [d, p.moves.reduce((a, m) => a + m.vote1.domainSplit[KEY[d]], 0)])) as Record<Domain, number>;
  const blind = new Set(p.moves.flatMap((m) => m.blindSpots));
  const order = [...KEY_ORDER].sort((a, b) => Number(blind.has(b)) - Number(blind.has(a)) || share[a] - share[b]);
  return order.find((d) => !pressedTooOften(d, p.history.lastPressedDomains)) ?? order[0]!;
}

export interface DuelVignette { roomKey: string; title: string; domain: Domain; reason: string }

/**
 * Duel prep (story 69): the next vignette for one Crawler, picked locally by a
 * fixed rule. No AI and nothing leaves the app. Rooms that press the domain the
 * Crawler's vote 1 picks use least come first, then rooms they haven't played;
 * a domain both of their last two vignettes pressed goes last.
 */
export function duelNextVignette(voter: string, sessions: Session[], rooms: Room[], trees: Record<string, RaidTree[]>): DuelVignette | null {
  const v = voter.toLowerCase();
  const mine = sessions.filter((s) => played(s) && s.loadouts.some((l) => l.voter === v)).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const picks = mine.flatMap((s) => s.loadouts.filter((l) => l.voter === v && s.windows.some((w) => w.id === l.window && w.kind === "vote1")));
  if (!picks.length) return null;
  const pts = points(picks);
  const share = Object.fromEntries(KEY_ORDER.map((d) => [d, 0])) as Record<Domain, number>;
  for (const [t, p] of Object.entries(pts)) if (THEME_DOMAIN[t]) share[THEME_DOMAIN[t]!] += p;
  const last = mine.map(sessionPressed).filter((d): d is Domain => !!d);
  const done = new Set(mine.map((s) => s.roomKey));
  const options = rooms
    .filter((r) => !r.archived)
    .flatMap((r) => treePresses(trees[r.key]).map((d) => ({ r, d })))
    .sort((a, b) => Number(pressedTooOften(a.d, last)) - Number(pressedTooOften(b.d, last)) || share[a.d] - share[b.d] || Number(done.has(a.r.key)) - Number(done.has(b.r.key)) || KEY_ORDER.indexOf(a.d) - KEY_ORDER.indexOf(b.d) || a.r.title.localeCompare(b.r.title) || a.r.key.localeCompare(b.r.key));
  const best = options[0];
  if (!best) return null;
  const fresh = done.has(best.r.key) ? "They have played it before." : "They haven't played it yet.";
  return { roomKey: best.r.key, title: best.r.title, domain: best.d, reason: `It presses ${best.d}, the domain their ${lowerWord("vote1")} picks use least across ${mine.length} Session${mine.length === 1 ? "" : "s"}. ${fresh}` };
}
