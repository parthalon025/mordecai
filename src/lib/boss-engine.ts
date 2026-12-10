import { DOMAINS, DOMAIN_THEMES, THEME_DOMAIN, type Domain, type Person } from "@/lib/roster";
import type {
  ApproachId,
  CountedLoadout,
  Decision,
  Outcome,
  RawResponse,
  ReferenceSummary,
  Room,
  RoomCategory,
  Session,
  TotalsRow,
  VoteWindow,
} from "@/lib/boss-types";
import { APPROACH_IDS } from "@/lib/boss-types";
import { safeCopy } from "@/lib/boss-why";
import { legacyPlan } from "@/lib/raid-tree";
import { PATH_REFRESH_DAYS, type PathId } from "@/lib/paths";
import { daysBetween, localDay } from "@/lib/day";
import { agreementLabel, confidence, DEFAULT_THRESHOLDS, fewVoters, kendallW, matchupReady, type AgreementLabel, type Confidence, type Thresholds } from "@/lib/party-stats";
import { GROWTH_RANGE, isGrowth, isNatural, naturalLabel } from "@/lib/ranks";
import { activeSkin, labelWord, lowerWord, midWord } from "@/lib/skin";

// The Boss Rooms engine: pure functions over plain data. No connector or UI
// code lives here, so every number the app shows can be checked by hand.

export const ALL_THEMES: string[] = DOMAINS.flatMap((d) => DOMAIN_THEMES[d]);
const THEME_SET = new Set(ALL_THEMES);
export const POINTS = [3, 2, 1] as const;

export { DEFAULT_THRESHOLDS, type Thresholds };

/* ---------- Themes and picks ---------- */

/** "Achiever (Executing)", "achiever" or "Achiever" → "Achiever"; anything else → "". */
export function themeFrom(value: unknown): string {
  if (typeof value !== "string") return "";
  const base = value.replace(/\(.*\)\s*$/, "").trim().toLowerCase();
  return ALL_THEMES.find((t) => t.toLowerCase() === base) ?? "";
}

export function themeLabel(theme: string): string {
  return `${theme} (${THEME_DOMAIN[theme]})`;
}

/** Three different, real themes. */
export function validPicks(picks: string[]): picks is [string, string, string] {
  return picks.length === 3 && picks.every((p) => THEME_SET.has(p)) && new Set(picks).size === 3;
}

/* ---------- Window assignment ---------- */

const ms = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : NaN;
};

export function windowAt(windows: VoteWindow[], at: string): VoteWindow | null {
  const t = ms(at);
  if (!Number.isFinite(t)) return null;
  // The latest-opened window that contains the time wins.
  const hits = windows.filter((w) => ms(w.open) <= t && (!w.close || t < ms(w.close)));
  hits.sort((a, b) => ms(b.open) - ms(a.open));
  return hits[0] ?? null;
}

export interface AssignInput {
  windows: VoteWindow[];
  /** Group members' sign-in addresses (lowercased). */
  members: string[];
  manager: string;
  /** ISO time of the reveal, or "". */
  revealedAt: string;
  /** The manager's choices for held responses: ref → window id, and refs to ignore. */
  assign?: Record<string, string>;
  ignore?: string[];
}

export interface Flagged {
  response: RawResponse;
  window: string;
  reason: "duplicate" | "late" | "changed";
}

export interface Assignment {
  counted: CountedLoadout[];
  flagged: Flagged[];
  held: RawResponse[];
}

/**
 * Each response belongs to the window open when it arrived; the latest per
 * voter per window counts. A latest response that repeats a theme is flagged
 * and not counted (the voter is prompted to send it again). Anything sent or
 * changed after the reveal is excluded and flagged.
 */
export function assignResponses(input: AssignInput, responses: RawResponse[]): Assignment {
  const members = new Set(input.members.map((m) => m.toLowerCase()));
  const manager = input.manager.toLowerCase();
  const reveal = input.revealedAt ? ms(input.revealedAt) : Infinity;
  const flagged: Flagged[] = [];
  const held: RawResponse[] = [];
  const latest = new Map<string, { r: RawResponse; w: VoteWindow }>();
  const ignore = new Set(input.ignore ?? []);
  for (const r of responses) {
    if (ignore.has(r.ref)) continue;
    const voter = r.voter.toLowerCase();
    if (!voter) {
      held.push(r);
      continue;
    }
    const forced = input.assign?.[r.ref];
    const w = forced ? (input.windows.find((x) => x.id === forced) ?? null) : windowAt(input.windows, r.submitted);
    if (ms(r.submitted) >= reveal) {
      flagged.push({ response: r, window: w?.id ?? "", reason: "late" });
      continue;
    }
    if (r.modified && ms(r.modified) >= reveal) {
      flagged.push({ response: r, window: w?.id ?? "", reason: "changed" });
      continue;
    }
    if (!w) {
      held.push(r);
      continue;
    }
    const key = `${w.id}|${voter}`;
    const prev = latest.get(key);
    const order = (x: RawResponse) => [ms(x.submitted), Number(x.ref) || 0] as const;
    if (!prev || order(r)[0] > order(prev.r)[0] || (order(r)[0] === order(prev.r)[0] && order(r)[1] > order(prev.r)[1])) latest.set(key, { r, w });
  }
  const counted: CountedLoadout[] = [];
  for (const { r, w } of latest.values()) {
    if (!validPicks(r.picks)) {
      flagged.push({ response: r, window: w.id, reason: "duplicate" });
      continue;
    }
    const voter = r.voter.toLowerCase();
    counted.push({
      window: w.id,
      voter,
      picks: [r.picks[0], r.picks[1], r.picks[2]],
      want: r.want,
      most: r.most,
      least: r.least,
      ref: r.ref,
      submitted: r.submitted,
      flags: {
        guest: w.kind !== "panel" && !members.has(voter) && voter !== manager,
        manager: voter === manager,
        panel: w.kind === "panel",
        duplicate: false,
        late: false,
        changed: false,
      },
      ...(r.next !== undefined ? { next: r.next } : {}),
      ...(r.sure !== undefined ? { sure: r.sure } : {}),
    });
  }
  counted.sort((a, b) => a.submitted.localeCompare(b.submitted));
  return { counted, flagged, held };
}

/** The loadouts that count toward the room's numbers for one window. */
export function roomLoadouts(loadouts: CountedLoadout[], windowId: string, excludeManager: boolean): CountedLoadout[] {
  return loadouts.filter((l) => l.window === windowId && !l.flags.panel && !(excludeManager && l.flags.manager));
}

/* ---------- Points and shares ---------- */

export function points(loadouts: { picks: string[] }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const l of loadouts) l.picks.forEach((t, i) => (out[t] = (out[t] ?? 0) + (POINTS[i] ?? 0)));
  return out;
}

export function total(pts: Record<string, number>): number {
  return Object.values(pts).reduce((a, b) => a + b, 0);
}

export function shares(pts: Record<string, number>): Record<string, number> {
  const t = total(pts);
  const out: Record<string, number> = {};
  for (const th of ALL_THEMES) out[th] = t ? (pts[th] ?? 0) / t : 0;
  return out;
}

export interface Ranked {
  theme: string;
  points: number;
  /** 1-based place; tied themes share a place. */
  place: number;
}

/** Themes with points, highest first; ties share a place and sort by name. */
export function ranked(pts: Record<string, number>): Ranked[] {
  const rows = Object.entries(pts)
    .filter(([, p]) => p > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  let place = 0;
  let prev = -1;
  return rows.map(([theme, p], i) => {
    if (p !== prev) place = i + 1;
    prev = p;
    return { theme, points: p, place };
  });
}

/** The top three places (more than three themes when there are ties). */
export function topThree(pts: Record<string, number>): Ranked[] {
  return ranked(pts).filter((r) => r.place <= 3);
}

/** Domain percentages that always add up to 100 (largest remainder; ties in the app's domain order). */
export function domainSplit(pts: Record<string, number>): Record<Domain, number> {
  const t = total(pts);
  const out = Object.fromEntries(DOMAINS.map((d) => [d, 0])) as Record<Domain, number>;
  if (!t) return out;
  const raw = DOMAINS.map((d, i) => {
    const p = DOMAIN_THEMES[d].reduce((a, th) => a + (pts[th] ?? 0), 0);
    const exact = (p * 100) / t;
    return { d, i, floor: Math.floor(exact + 1e-9), rem: exact - Math.floor(exact + 1e-9) };
  });
  let left = 100 - raw.reduce((a, r) => a + r.floor, 0);
  for (const r of [...raw].sort((a, b) => b.rem - a.rem || a.i - b.i)) {
    if (left <= 0) break;
    if (r.rem > 1e-9) {
      r.floor += 1;
      left -= 1;
    }
  }
  for (const r of raw) out[r.d] = r.floor;
  return out;
}

/** Exact domain shares (0–1), for metrics that shouldn't be rounded first. */
export function domainShares(pts: Record<string, number>): Record<Domain, number> {
  const t = total(pts);
  return Object.fromEntries(DOMAINS.map((d) => [d, t ? DOMAIN_THEMES[d].reduce((a, th) => a + (pts[th] ?? 0), 0) / t : 0])) as Record<Domain, number>;
}

/** Half the sum of absolute differences between two share maps (0–1). */
export function variation(a: Record<string, number>, b: Record<string, number>): number {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  let s = 0;
  for (const k of keys) s += Math.abs((a[k] ?? 0) - (b[k] ?? 0));
  return s / 2;
}

/** How much the room's vote moved between vote 1 and vote 2 (0–1). */
export function shift(vote1: Record<string, number>, vote2: Record<string, number>): number | null {
  if (!total(vote1) || !total(vote2)) return null;
  return variation(shares(vote1), shares(vote2));
}

export interface ThemeMove {
  theme: string;
  change: number;
}

export function movers(vote1: Record<string, number>, vote2: Record<string, number>): { gained: ThemeMove[]; lost: ThemeMove[] } {
  const all = new Set([...Object.keys(vote1), ...Object.keys(vote2)]);
  const rows = [...all].map((theme) => ({ theme, change: (vote2[theme] ?? 0) - (vote1[theme] ?? 0) })).filter((r) => r.change !== 0);
  return {
    gained: rows.filter((r) => r.change > 0).sort((a, b) => b.change - a.change || a.theme.localeCompare(b.theme)),
    lost: rows.filter((r) => r.change < 0).sort((a, b) => a.change - b.change || a.theme.localeCompare(b.theme)),
  };
}

/* ---------- Agreement ---------- */

export { agreementLabel, kendallW, type AgreementLabel };

/* ---------- Contested and approaches ---------- */

export function contestedThemes(pts: Record<string, number>, th: Thresholds = DEFAULT_THRESHOLDS): [string, string] | null {
  const r = ranked(pts);
  if (r.length < 2) return null;
  const t = total(pts);
  return r[0].points - r[1].points <= th.contestedShare * t + 1e-9 ? [r[0].theme, r[1].theme] : null;
}

export function approachCounts(loadouts: CountedLoadout[]): Record<ApproachId, { most: number; least: number }> {
  const out = Object.fromEntries(APPROACH_IDS.map((a) => [a, { most: 0, least: 0 }])) as Record<ApproachId, { most: number; least: number }>;
  for (const l of loadouts) {
    if (l.most) out[l.most].most++;
    if (l.least) out[l.least].least++;
  }
  return out;
}

export interface ApproachResult {
  /** The approach(es) with the most "most like me" picks. More than one is a tie. */
  leaders: ApproachId[];
  counts: Record<ApproachId, { most: number; least: number }>;
  contested: boolean;
  votes: number;
}

export function approachResult(loadouts: CountedLoadout[]): ApproachResult {
  const counts = approachCounts(loadouts);
  const votes = APPROACH_IDS.reduce((a, id) => a + counts[id].most, 0);
  const sorted = [...APPROACH_IDS].sort((a, b) => counts[b].most - counts[a].most || a.localeCompare(b));
  const top = counts[sorted[0]].most;
  const leaders = votes ? sorted.filter((a) => counts[a].most === top) : [];
  const second = counts[sorted[1]].most;
  return { leaders, counts, contested: votes > 0 && top - second <= 1, votes };
}

/** The manager breaks ties; without a choice there's no winner yet. */
export function chosenApproach(result: ApproachResult, tieBreak: ApproachId | null): { id: ApproachId | null; tie: boolean } {
  if (result.leaders.length === 1) return { id: result.leaders[0], tie: false };
  if (result.leaders.length > 1) return { id: tieBreak && result.leaders.includes(tieBreak) ? tieBreak : null, tie: true };
  return { id: null, tie: false };
}

/* ---------- Self-bias ---------- */

export function top5(p: Person): string[] {
  return p.themes.filter((t) => isNatural(t.rank)).map((t) => t.theme);
}

/** Share of #1 picks that are in the voter's own Top 5 (voters with a profile only). */
export function selfBias(loadouts: CountedLoadout[], profileOf: (voter: string) => Person | undefined): number | null {
  let n = 0;
  let own = 0;
  for (const l of loadouts) {
    const p = profileOf(l.voter);
    if (!p) continue;
    n++;
    if (top5(p).includes(l.picks[0])) own++;
  }
  return n ? own / n : null;
}

/** Points where a pick in the voter's own Top 5 counts at half weight. */
export function biasAdjustedPoints(loadouts: CountedLoadout[], profileOf: (voter: string) => Person | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const l of loadouts) {
    const own = new Set(profileOf(l.voter) ? top5(profileOf(l.voter)!) : []);
    l.picks.forEach((t, i) => (out[t] = (out[t] ?? 0) + POINTS[i] * (own.has(t) ? 0.5 : 1)));
  }
  return out;
}

/* ---------- Reference ---------- */

export interface ReferenceGap {
  theme: string;
  room: number;
  reference: number;
  squared: number;
}

export function referenceCompare(room: Record<string, number>, ref: Record<string, number>): { r: number; gaps: ReferenceGap[] } | null {
  if (!total(room) || !total(ref)) return null;
  const a = shares(room);
  const b = shares(ref);
  const gaps = ALL_THEMES.map((theme) => ({ theme, room: a[theme], reference: b[theme], squared: (a[theme] - b[theme]) ** 2 }))
    .filter((g) => g.squared > 0)
    .sort((x, y) => y.squared - x.squared || x.theme.localeCompare(y.theme));
  return { r: gaps.reduce((s, g) => s + g.squared, 0), gaps };
}

/* ---------- The reveal ---------- */

export interface Reveal {
  votes: number;
  guests: number;
  points: Record<string, number>;
  vote1Points: Record<string, number>;
  total: number;
  top: Ranked[];
  alsoPicked: Ranked[];
  split: Record<Domain, number>;
  shift: number | null;
  movers: { gained: ThemeMove[]; lost: ThemeMove[] };
  w: number | null;
  agreement: AgreementLabel | null;
  fewVoters: boolean;
  contested: [string, string] | null;
  approaches: ApproachResult;
  selfBias: number | null;
  reference: ({ type: "judgment" | "consensus"; label: string } & NonNullable<ReturnType<typeof referenceCompare>> & { split: Record<Domain, number> }) | null;
}

export function reveal(
  vote1: CountedLoadout[],
  vote2: CountedLoadout[],
  opts: {
    profileOf?: (voter: string) => Person | undefined;
    reference?: { type: "judgment" | "consensus"; label: string; points: Record<string, number> } | null;
    th?: Thresholds;
  } = {},
): Reveal {
  const th = opts.th ?? DEFAULT_THRESHOLDS;
  const p2 = points(vote2);
  const p1 = points(vote1);
  const r = ranked(p2);
  const w = kendallW(vote2);
  const ref = opts.reference && total(opts.reference.points) ? opts.reference : null;
  const cmp = ref ? referenceCompare(p2, ref.points) : null;
  return {
    votes: vote2.length,
    guests: vote2.filter((l) => l.flags.guest).length,
    points: p2,
    vote1Points: p1,
    total: total(p2),
    top: r.filter((x) => x.place <= 3),
    alsoPicked: r.filter((x) => x.place > 3),
    split: domainSplit(p2),
    shift: shift(p1, p2),
    movers: movers(p1, p2),
    w,
    agreement: agreementLabel(w, th),
    fewVoters: fewVoters(vote2.length, th),
    contested: contestedThemes(p2, th),
    approaches: approachResult(vote2),
    selfBias: opts.profileOf ? selfBias(vote2, opts.profileOf) : null,
    reference: ref && cmp ? { type: ref.type, label: ref.label, ...cmp, split: domainSplit(ref.points) } : null,
  };
}

/* ---------- Raids ---------- */

export interface RaidMetrics {
  adaptation: number;
  /** Percentage points the pressed domain rose (can be negative). */
  gapCover: number;
  /** The domain whose share rose most from action to counteraction, or null when none rose. */
  movedToward: Domain | null;
}

/** How the Party moved under pressure. Mordecai never suggests ending a Raid: that's the manager's call. */
export function raidMetrics(action: Record<string, number>, counter: Record<string, number>, pressed: Domain): RaidMetrics | null {
  if (!total(action) || !total(counter)) return null;
  const a = domainShares(action);
  const c = domainShares(counter);
  const gapCover = (c[pressed] - a[pressed]) * 100;
  let movedToward: Domain | null = null;
  for (const d of DOMAINS) if (c[d] - a[d] > 1e-9 && (!movedToward || c[d] - a[d] > c[movedToward] - a[movedToward])) movedToward = d;
  return { adaptation: variation(a, c), gapCover, movedToward };
}

/** In a Session started before Raid trees, which reaction a chosen approach triggers, and which version: Normal on the first run, Heroic on reruns. */
export function reactionFor(room: Room, approach: ApproachId, rerun: boolean): { id: string; version: "normal" | "heroic"; inject: string; source: string; presses: Domain } | null {
  const plan = legacyPlan(room);
  if (!plan) return null;
  const id = plan.map[approach];
  const re = plan.reactions.find((r) => r.id === id);
  if (!re) return null;
  const version = rerun ? "heroic" : "normal";
  // v1.5.0 plans store Normal as "likely" and Heroic as "dangerous".
  const s = rerun ? re.dangerous : re.likely;
  return { id, version, inject: s.inject, source: s.source, presses: s.presses };
}

/* ---------- Bestiary ---------- */

export interface BestiaryInput {
  sessions: Session[];
  today: string;
  profileOf: (voter: string) => Person | undefined;
  biasAdjusted?: boolean;
  filter?: { category?: RoomCategory | ""; role?: string; group?: string };
  th?: Thresholds;
}

export interface BestiaryRow {
  theme: string;
  domain: Domain;
  points: number;
  pickRate: number;
  rooms: number;
}

export { confidence, type Confidence };

export interface Bestiary {
  rows: BestiaryRow[];
  sessions: number;
  votes: number;
  confidence: Confidence;
  selfBias: number | null;
  split: Record<Domain, number>;
  underPressure: BestiaryRow[];
  trends: { roomKey: string; title: string; runs: { date: string; top: string[] }[] }[];
}

/** Whole local days from one session date or timestamp to another. */
const days = (a: string, b: string) => daysBetween(localDay(a), localDay(b));
/** A room played this many days ago or more is due a rerun (a quarter). */
export const RERUN_DAYS = 91;

/** The window whose vote 2 is the room's demand: a Single room's vote 2, or a Raid's action vote 2. */
export function demandWindow(s: Session): string | null {
  const w = s.windows.filter((x) => x.kind === "vote2" && (x.move === "main" || x.move === "action"));
  return w[0]?.id ?? null;
}

export function vote1Window(s: Session, move = s.room.type === "raid" ? "action" : "main"): string | null {
  return s.windows.find((x) => x.kind === "vote1" && x.move === move)?.id ?? null;
}

export function counterWindows(s: Session): string[] {
  return s.windows.filter((x) => x.kind === "vote2" && x.move.startsWith("counter")).map((x) => x.id);
}

export function bestiary(raw: BestiaryInput): Bestiary {
  const input = { ...raw, sessions: raw.sessions.map((s) => safeCopy("shared", s)) };
  const th = input.th ?? DEFAULT_THRESHOLDS;
  const f = input.filter ?? {};
  const list = input.sessions.filter(
    (s) =>
      s.revealedAt &&
      (!f.category || s.room.category === f.category) &&
      (!f.role || s.room.role === f.role) &&
      (!f.group || s.group.key === f.group),
  );
  const pts: Record<string, number> = {};
  const picked: Record<string, number> = {};
  const pressure: Record<string, number> = {};
  const pressurePicked: Record<string, number> = {};
  let votes = 0;
  let rooms = 0;
  let counterRooms = 0;
  const all: CountedLoadout[] = [];
  for (const s of list) {
    const wid = demandWindow(s);
    if (!wid) continue;
    const ls = roomLoadouts(s.loadouts, wid, s.settings.excludeManager);
    if (!ls.length) continue;
    rooms++;
    votes += ls.length;
    all.push(...ls);
    const weight = days(s.date, input.today) > th.recencyDays ? 0.5 : 1;
    const p = input.biasAdjusted ? biasAdjustedPoints(ls, input.profileOf) : points(ls);
    for (const [t, v] of Object.entries(p)) pts[t] = (pts[t] ?? 0) + v * weight;
    for (const t of new Set(ls.flatMap((l) => l.picks))) picked[t] = (picked[t] ?? 0) + 1;
    const counters = counterWindows(s).map((w) => roomLoadouts(s.loadouts, w, s.settings.excludeManager)).filter((x) => x.length);
    if (counters.length) {
      counterRooms++;
      for (const c of counters) for (const [t, v] of Object.entries(points(c))) pressure[t] = (pressure[t] ?? 0) + v * weight;
      for (const t of new Set(counters.flat().flatMap((l) => l.picks))) pressurePicked[t] = (pressurePicked[t] ?? 0) + 1;
    }
  }
  const toRows = (p: Record<string, number>, pk: Record<string, number>, n: number) =>
    ALL_THEMES.map((theme) => ({ theme, domain: THEME_DOMAIN[theme], points: p[theme] ?? 0, rooms: pk[theme] ?? 0, pickRate: n ? (pk[theme] ?? 0) / n : 0 }))
      .filter((r) => r.points > 0)
      .sort((a, b) => b.points - a.points || b.pickRate - a.pickRate || a.theme.localeCompare(b.theme));
  const byRoom = new Map<string, { title: string; runs: { date: string; top: string[] }[] }>();
  for (const s of [...list].sort((a, b) => a.date.localeCompare(b.date))) {
    const wid = demandWindow(s);
    if (!wid) continue;
    const ls = roomLoadouts(s.loadouts, wid, s.settings.excludeManager);
    if (!ls.length) continue;
    const e = byRoom.get(s.roomKey) ?? { title: s.room.title, runs: [] };
    e.runs.push({ date: s.date, top: topThree(points(ls)).map((r) => r.theme) });
    byRoom.set(s.roomKey, e);
  }
  return {
    rows: toRows(pts, picked, rooms),
    sessions: rooms,
    votes,
    confidence: confidence(rooms, votes),
    selfBias: selfBias(all, input.profileOf),
    split: domainSplit(pts),
    underPressure: toRows(pressure, pressurePicked, counterRooms),
    trends: [...byRoom.entries()].filter(([, v]) => v.runs.length > 1).map(([roomKey, v]) => ({ roomKey, ...v })),
  };
}

/* ---------- Gap map ---------- */

export type Zone = "Covered" | "Critical gap" | "Untapped" | "Low priority";
export const ZONES: Zone[] = ["Critical gap", "Covered", "Untapped", "Low priority"];

export interface GapRow {
  theme: string;
  domain: Domain;
  zone: Zone;
  highDemand: boolean;
  highSupply: boolean;
  points: number;
  pickRate: number;
  /** Crawlers in the group with the theme in their Top 5. */
  supply: string[];
  /** Crawlers who completed a Quest leading with the theme (shown beside supply; never changes the zone). */
  developed: string[];
}

export interface DomainGap {
  domain: Domain;
  zone: Zone;
  share: number;
  supply: string[];
}

export function zoneOf(highDemand: boolean, highSupply: boolean): Zone {
  if (highDemand) return highSupply ? "Covered" : "Critical gap";
  return highSupply ? "Untapped" : "Low priority";
}

export function supplyThreshold(groupSize: number, th: Thresholds = DEFAULT_THRESHOLDS): number {
  return Math.max(th.highSupplyMin, Math.ceil(th.highSupplyShare * groupSize - 1e-9));
}

export function gapMap(b: Bestiary, group: Person[], developedBy: Record<string, string[]>, th: Thresholds = DEFAULT_THRESHOLDS): { rows: GapRow[]; domains: DomainGap[] } {
  const need = supplyThreshold(group.length, th);
  const byTheme = new Map(b.rows.map((r) => [r.theme, r]));
  const sorted = b.rows.filter((r) => r.points > 0);
  const cut = sorted[Math.min(th.highDemandTop, sorted.length) - 1]?.points ?? Infinity;
  const rows = ALL_THEMES.map((theme) => {
    const r = byTheme.get(theme);
    const pts = r?.points ?? 0;
    const highDemand = pts > 0 && (pts >= cut || (r?.pickRate ?? 0) >= th.highDemandPickRate);
    const supply = group.filter((p) => top5(p).includes(theme)).map((p) => p.name);
    const highSupply = supply.length >= need;
    return { theme, domain: THEME_DOMAIN[theme], zone: zoneOf(highDemand, highSupply), highDemand, highSupply, points: pts, pickRate: r?.pickRate ?? 0, supply, developed: developedBy[theme] ?? [] };
  });
  const maxShare = Math.max(...DOMAINS.map((d) => b.split[d]));
  const domains = DOMAINS.map((domain) => {
    const share = b.split[domain];
    const anyPicked = b.rows.some((r) => r.domain === domain && r.pickRate >= th.highDemandPickRate);
    const highDemand = b.sessions > 0 && share > 0 && (share === maxShare || anyPicked);
    const supply = group.filter((p) => p.dominantDomains.includes(domain)).map((p) => p.name);
    return { domain, share, supply, zone: zoneOf(highDemand, supply.length >= need) };
  });
  return { rows, domains };
}

/* ---------- Matchup ---------- */

export type EvidenceKind = "self-nominated" | "natural" | "growth" | "approach" | "outcomes" | "path";

export interface Evidence {
  kind: EvidenceKind;
  text: string;
}

export interface Candidate {
  name: string;
  partial: boolean;
  evidence: Evidence[];
}

export interface StretchPick {
  name: string;
  theme: string;
  rank: number;
  guide: string;
  partial: boolean;
  /** How it fits the Path they want, if any. */
  pathNote?: string;
  /** How mentoring fits the Mentor's Path, if any. */
  mentorPathNote?: string;
  /** A caution when their last outcome was poor or they're finding their goal hard. */
  readinessNote?: string;
}

export interface Matchup {
  allowed: boolean;
  blockedBecause: string;
  topThemes: string[];
  topDomains: Domain[];
  lead: Candidate[];
  support: Candidate[];
  stretch: StretchPick[];
  watchOut: Domain | null;
  checklist: string[];
}

export const MATCHUP_CHECKLIST = [
  "Skills and experience the work needs",
  "Current workload",
  "Customer and stakeholder relationships",
  "Their development goals",
  "What they told you they want next",
];

export interface MatchupInput {
  session: Session;
  reveal: Reveal;
  /** Group members with profiles, by name. */
  people: Person[];
  /** Sign-in address → roster name. */
  nameOf: (voter: string) => string | undefined;
  outcomes: Outcome[];
  categoryOf: (sessionId: string) => RoomCategory | undefined;
  /** The chosen Lead, for Support suggestions. */
  lead?: string;
  pressed?: Domain | null;
  th?: Thresholds;
  /** Each Crawler's Path (id and the day it was set), if they've told you. */
  pathOf?: (name: string) => { id: PathId; date: string } | null;
  /** Each Crawler's Readiness level, if set. */
  readinessOf?: (name: string) => string;
  /** Path notes older than this many days are marked "may be out of date". */
  pathRefreshDays?: number;
  today?: string;
}

export function matchup(input: MatchupInput): Matchup {
  const th = input.th ?? DEFAULT_THRESHOLDS;
  const s = input.session;
  const rv = input.reveal;
  const checklist = MATCHUP_CHECKLIST;
  const topThemes = rv.top.map((r) => r.theme).slice(0, 3);
  const doms = DOMAINS.filter((d) => rv.split[d] > 0).sort((a, b) => rv.split[b] - rv.split[a] || DOMAINS.indexOf(a) - DOMAINS.indexOf(b));
  const topDomains = [...new Set(topThemes.map((t) => THEME_DOMAIN[t]))];
  const watchOut = input.pressed ?? (DOMAINS.slice().sort((a, b) => rv.split[a] - rv.split[b] || DOMAINS.indexOf(a) - DOMAINS.indexOf(b))[0] ?? null);
  let blockedBecause = "";
  if (!matchupReady(rv.votes, th)) blockedBecause = `${labelWord("matchup")} needs at least ${th.matchupMin} votes; this room has ${rv.votes}.`;
  else if (rv.agreement === "Scattered") blockedBecause = "Agreement was Scattered. Rerun or rewrite the room before acting on it.";
  const base = { allowed: !blockedBecause, blockedBecause, topThemes, topDomains: topDomains.length ? topDomains : doms.slice(0, 2), watchOut, checklist };
  if (blockedBecause) return { ...base, lead: [], support: [], stretch: [] };
  const wid = demandWindow(s);
  const mine = new Map<string, CountedLoadout>();
  for (const l of s.loadouts) {
    if (l.window !== wid || l.flags.panel || l.flags.manager) continue;
    const n = input.nameOf(l.voter);
    if (n) mine.set(n, l);
  }
  const chosen = s.chosen;
  const category = s.room.category;
  const lead: Candidate[] = [];
  for (const p of input.people) {
    const ev: Evidence[] = [];
    const l = mine.get(p.name);
    if (s.settings.wantToLead && l?.want != null && l.want >= 4) ev.push({ kind: "self-nominated", text: `Said they want to lead this (${l.want} of 5).` });
    const natural = topThemes.filter((t) => p.themes.some((x) => x.theme === t && isNatural(x.rank)));
    if (natural.length) ev.push({ kind: "natural", text: `${natural.join(", ")} in their ${naturalLabel()}.` });
    const growth = topThemes.filter((t) => p.themes.some((x) => x.theme === t && isGrowth(x.rank)));
    if (growth.length) ev.push({ kind: "growth", text: `${growth.join(", ")} in their growth zone (ranks ${GROWTH_RANGE}).` });
    if (chosen && l?.most === chosen) ev.push({ kind: "approach", text: `Picked the approach the room chose (${chosen}).` });
    const went = input.outcomes.filter((o) => o.name === p.name && o.role === "lead" && input.categoryOf(o.id.split(":")[0]) === category);
    if (went.length) ev.push({ kind: "outcomes", text: `${went.filter((o) => o.result === "well").length} of ${went.length} logged Leads in this category went well.` });
    if (ev.some((e) => e.kind === "natural") || (ev.some((e) => e.kind === "self-nominated") && ev.some((e) => e.kind === "growth"))) {
      // Path fit is evidence only: it never decides who is listed.
      const note = pathNote(input, p.name, "lead", natural.length > 0);
      if (note) ev.push({ kind: "path", text: note });
      lead.push({ name: p.name, partial: p.themes.length < 34, evidence: ev });
    }
  }
  lead.sort((a, b) => a.name.localeCompare(b.name));
  const leadP = input.lead ? input.people.find((p) => p.name === input.lead) : undefined;
  const support: Candidate[] = [];
  if (leadP) {
    const covered = new Set(leadP.themes.filter((t) => isNatural(t.rank)).map((t) => t.domain));
    const need = base.topDomains.filter((d) => !covered.has(d));
    for (const p of input.people) {
      if (p.name === leadP.name) continue;
      const fills = p.themes.filter((t) => isNatural(t.rank) && need.includes(t.domain));
      if (fills.length) {
        const evidence: Evidence[] = [{ kind: "natural", text: `${fills.map((t) => t.theme).join(", ")} (${[...new Set(fills.map((t) => t.domain))].join(", ")}), which ${input.lead}'s ${naturalLabel()} doesn't cover.` }];
        const note = pathNote(input, p.name, "support", true);
        if (note) evidence.push({ kind: "path", text: note });
        support.push({ name: p.name, partial: p.themes.length < 34, evidence });
      }
    }
    support.sort((a, b) => a.name.localeCompare(b.name));
  }
  const stretch: StretchPick[] = [];
  if (s.settings.wantToLead) {
    for (const p of input.people) {
      const l = mine.get(p.name);
      if (!l || l.want == null || l.want < 4) continue;
      for (const t of topThemes) {
        const r = p.themes.find((x) => x.theme === t);
        if (!r || !isGrowth(r.rank)) continue;
        const guide = input.people.find((g) => g.name !== p.name && g.themes.some((x) => x.theme === t && isNatural(x.rank)));
        if (guide) {
          const pn = pathNote(input, p.name, "stretch", false);
          const lastPoor = [...input.outcomes].filter((o) => o.name === p.name).sort((a, b) => b.date.localeCompare(a.date))[0]?.result === "poor";
          const hard = input.readinessOf?.(p.name) === "struggling";
          stretch.push({
            name: p.name,
            theme: t,
            rank: r.rank,
            guide: guide.name,
            partial: p.themes.length < 34,
            ...(pn ? { pathNote: pn } : {}),
            ...(pathNote(input, guide.name, "mentor", true) ? { mentorPathNote: pathNote(input, guide.name, "mentor", true) } : {}),
            ...(lastPoor || hard ? { readinessNote: lastPoor ? `Their last logged outcome was poor. Check their readiness before adding a ${lowerWord("stretch")}.` : "They're finding their current goal hard. Check their readiness first." } : {}),
          });
        }
      }
    }
  }
  stretch.sort((a, b) => a.name.localeCompare(b.name) || a.rank - b.rank);
  return { ...base, lead, support, stretch };
}

export function pathFit(path: PathId | null | undefined, role: "lead" | "support" | "stretch" | "mentor", natural: boolean): string {
  if (!path) return "";
  const named = (id: PathId) => `Fits their ${lowerWord("path")} (${activeSkin().labels.paths[id].game})`;
  if (path === "lead") return role === "lead" || role === "stretch" ? `${named("lead")}: they want to lead without managing people.` : "";
  if (path === "guide") return role === "support" || role === "mentor" ? `${named("guide")}: helping others grow is what they want next.` : "";
  if (path === "specialist") return natural ? `${named("specialist")}: it deepens expertise they already have.` : "";
  return role === "mentor" ? "" : "At a crossroads: a chance to try leading and see how it feels.";
}

function pathNote(input: MatchupInput, name: string, role: "lead" | "support" | "stretch" | "mentor", natural: boolean): string {
  const path = input.pathOf?.(name);
  if (!path) return "";
  const note = pathFit(path.id, role, natural);
  if (!note) return "";
  const stale = input.today && path.date && days(path.date, input.today) > (input.pathRefreshDays ?? PATH_REFRESH_DAYS);
  return stale ? `${note} (Set a while ago; it may be out of date.)` : note;
}

/** Crawlers who are Lead or Support in this many room categories or more. */
export function loadRisk(sessions: Session[], th: Thresholds = DEFAULT_THRESHOLDS): { name: string; categories: RoomCategory[] }[] {
  const by = new Map<string, Set<RoomCategory>>();
  for (const s of sessions)
    for (const d of s.decisions)
      if (d.role === "lead" || d.role === "support") {
        const set = by.get(d.name) ?? new Set();
        set.add(s.room.category);
        by.set(d.name, set);
      }
  return [...by.entries()]
    .filter(([, c]) => c.size >= th.loadRiskCategories)
    .map(([name, c]) => ({ name, categories: [...c].sort() }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/* ---------- Growth plan ---------- */

export interface GapPlan {
  theme: string;
  domain: Domain;
  mentors: string[];
  learners: { name: string; rank: number; want: number | null }[];
  needFullReport: string[];
  battle: string;
}

const BATTLE_FOR: Record<Domain, (t: string) => string> = {
  "Strategic Thinking": (t) => `Run a 20-minute "what could happen next" round on a live account, with a mentor who leads with ${t} narrating how they think it through.`,
  Executing: (t) => `Walk a recent delivery from plan to done in 15 minutes, with a mentor who leads with ${t} showing where they'd tighten the plan.`,
  "Relationship Building": (t) => `Pair up for a 15-minute listening round on a real customer moment, with a mentor who leads with ${t} modeling the conversation.`,
  Influencing: (t) => `Rehearse a two-minute pitch or update in pairs, with a mentor who leads with ${t} giving one piece of feedback each.`,
};

export function developmentPlan(rows: GapRow[], group: Person[], wantFor: (name: string, theme: string) => number | null): GapPlan[] {
  return rows
    .filter((r) => r.zone === "Critical gap")
    .sort((a, b) => b.points - a.points || a.theme.localeCompare(b.theme))
    .map((r) => {
      const mentors = group.filter((p) => top5(p).includes(r.theme)).map((p) => p.name).sort((a, b) => a.localeCompare(b));
      const learners = group
        .map((p) => ({ p, t: p.themes.find((x) => x.theme === r.theme) }))
        .filter((x) => x.t && isGrowth(x.t.rank))
        .map((x) => ({ name: x.p.name, rank: x.t!.rank, want: wantFor(x.p.name, r.theme) }))
        .sort((a, b) => a.rank - b.rank || (b.want ?? 0) - (a.want ?? 0) || a.name.localeCompare(b.name));
      const needFullReport = group.filter((p) => p.themes.length < 34 && !p.themes.some((x) => x.theme === r.theme)).map((p) => p.name);
      return { theme: r.theme, domain: r.domain, mentors, learners, needFullReport, battle: BATTLE_FOR[r.domain](r.theme) };
    });
}

/* ---------- Room authoring checks ---------- */

export interface Finding {
  level: "must fix" | "check";
  text: string;
}

/** Themes that are also everyday words: flagged to confirm, never rejected. */
export const COMMON_WORD_THEMES = ["Focus", "Command", "Input", "Belief", "Context", "Harmony", "Learner", "Positivity", "Responsibility", "Discipline", "Communication", "Competition", "Consistency", "Strategic", "Achiever", "Adaptability", "Analytical", "Empathy", "Significance", "Includer", "Developer", "Arranger", "Activator"];

export const DOMAIN_CUES: { domain: Domain; re: RegExp }[] = [
  { domain: "Strategic Thinking", re: /\bstrateg\w*/i },
  { domain: "Relationship Building", re: /\brelationship\w*/i },
  { domain: "Influencing", re: /\binfluenc(e|es|ed|ing|er|ers)\b/i },
  { domain: "Executing", re: /\bexecut(e|es|ed|ing|ion|ions)\b/i },
];

export const PRESSURES = ["time", "ambiguity", "conflict", "resources", "failure", "opportunity", "ethics", "change"] as const;

export function wordCount(s: string): number {
  return s.trim() ? s.trim().split(/\s+/).length : 0;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function checkRoom(room: Pick<Room, "happening" | "approaches" | "title" | "involved" | "stakes" | "success" | "constraints">, namesToAvoid: string[]): Finding[] {
  const out: Finding[] = [];
  const wc = wordCount(room.happening);
  if (wc < 60 || wc > 120) out.push({ level: "must fix", text: `"What's happening" is ${wc} words; aim for 60–120.` });
  if (!/\bwould\b[^.?!]*\?\s*$/i.test(room.happening.trim())) out.push({ level: "must fix", text: `End "What's happening" on a "would" question, like "What would you do in the next hour?"` });
  const texts = [room.title, room.happening, room.involved, room.stakes, room.success, room.constraints, ...room.approaches.map((a) => a.text)].join("\n");
  for (const t of ALL_THEMES) {
    const re = new RegExp(`(^|[^\\p{L}])${esc(t)}([^\\p{L}]|$)`, "iu");
    if (!re.test(texts)) continue;
    if (COMMON_WORD_THEMES.includes(t)) out.push({ level: "check", text: `"${t}" is a theme name and an everyday word. Keep it only if it doesn't point to the theme.` });
    else out.push({ level: "must fix", text: `"${t}" is a theme name. Describe the situation instead.` });
  }
  for (const n of namesToAvoid) {
    const parts = n.split(/\s+/).filter((x) => x.length >= 3);
    for (const part of [n, ...parts]) {
      const re = new RegExp(`(^|[^\\p{L}])${esc(part)}([^\\p{L}]|$)`, "iu");
      if (re.test(texts)) {
        out.push({ level: "must fix", text: `The room mentions a real name ("${part}"). Use a role instead.` });
        break;
      }
    }
  }
  const counts = room.approaches.map((a) => wordCount(a.text));
  if (counts.length === 4 && counts.some((c) => c === 0)) out.push({ level: "must fix", text: "Write all four approach options." });
  else if (counts.length && Math.max(...counts) - Math.min(...counts) > 15) out.push({ level: "must fix", text: "Keep approach options within 15 words of each other so length doesn't give one away." });
  for (const cue of DOMAIN_CUES) {
    const using = room.approaches.filter((a) => cue.re.test(a.text)).length;
    if (using > 0 && using < room.approaches.length) out.push({ level: "must fix", text: `A cue word for ${cue.domain} appears in only some options. Use it in all four or none.` });
  }
  return out;
}

export function packPressures(rooms: Pick<Room, "pressures" | "archived">[]): { covered: string[]; missing: string[] } {
  const have = new Set(rooms.filter((r) => !r.archived).flatMap((r) => r.pressures));
  return { covered: PRESSURES.filter((p) => have.has(p)), missing: PRESSURES.filter((p) => !have.has(p)) };
}

/* ---------- Totals (no names) ---------- */

export function totalsRow(session: Session, key: string, rv: Reveal, move: "action" | "counter" = "action", p?: Record<string, number>): TotalsRow {
  const s = safeCopy("shared", session);
  const pts = p ?? rv.points;
  const all: Record<string, number> = {};
  for (const t of ALL_THEMES) all[t] = pts[t] ?? 0;
  return {
    key,
    roomKey: s.roomKey,
    title: s.room.title,
    category: s.room.category,
    role: s.room.role,
    date: s.date,
    voters: rv.votes,
    move,
    points: all,
    split: domainSplit(pts),
    agreement: rv.w === null ? null : Math.round(rv.w * 1000) / 1000,
    shift: rv.shift === null ? null : Math.round(rv.shift * 1000) / 1000,
    contested: !!rv.contested,
    referenceType: s.room.referenceType,
  };
}

/** Consensus reference: pooled vote 2 for the same room from 3 or more other Parties. */
export function consensusReference(rows: (TotalsRow & { party?: string })[], roomKey: string, myParty: string): Record<string, number> | null {
  const others = rows.filter((r) => r.roomKey === roomKey && r.move === "action" && r.party !== myParty);
  const parties = new Set(others.map((r) => r.party ?? r.key));
  if (parties.size < 3) return null;
  const out: Record<string, number> = {};
  for (const r of others) for (const [t, v] of Object.entries(r.points)) out[t] = (out[t] ?? 0) + v;
  return out;
}

/* ---------- Due for a rerun ---------- */

export function rerunDue(sessions: Session[], today: string, rooms: Room[]): Room[] {
  const last = new Map<string, string>();
  for (const s of sessions) if (s.revealedAt && (last.get(s.roomKey) ?? "") < s.date) last.set(s.roomKey, s.date);
  return rooms.filter((r) => !r.archived && last.has(r.key) && days(last.get(r.key)!, today) >= RERUN_DAYS);
}

/* ---------- Session helpers ---------- */

export function shuffled<T>(items: T[], seed: string): T[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The theme board's domain order rotates with each session the manager runs. */
export function rotatedDomains(sessionCount: number): Domain[] {
  const k = ((sessionCount % 4) + 4) % 4;
  return [...DOMAINS.slice(k), ...DOMAINS.slice(0, k)];
}

export function reachLabel(votes: number, expected: number): string {
  return `${votes} of ${expected} ${midWord("loadout", true)} locked in`;
}

/** m in "n of m": the group plus anyone else who voted. */
export function expectedVoters(members: string[], counted: CountedLoadout[], windowId: string): number {
  const set = new Set(members.map((m) => m.toLowerCase()));
  for (const l of counted) if (l.window === windowId && !l.flags.panel) set.add(l.voter);
  return set.size;
}

export function decisionsFor(sessions: Session[], name: string): (Decision & { category: RoomCategory; title: string })[] {
  return sessions.flatMap((s) => s.decisions.filter((d) => d.name === name).map((d) => ({ ...d, category: s.room.category, title: s.room.title })));
}

export function referenceLabel(ref: ReferenceSummary | undefined, type: Room["referenceType"]): string {
  if (type === "consensus") return `Consensus (other ${midWord("party", true)}' ${lowerWord("vote2")})`;
  if (!ref) return "";
  return ref.label === "gestalt" ? "Judgment (Gestalt draft, approved by you)" : "Judgment (panel)";
}

/* ---------- Combined Bestiary (shared list, totals only) ---------- */

export function combineShared(rows: (TotalsRow & { party: string })[], category: RoomCategory | "", role: string): { rows: BestiaryRow[]; parties: number; sessions: number } {
  const list = rows.filter((r) => r.move === "action" && (!category || r.category === category) && (!role || r.role === role));
  const pts: Record<string, number> = {};
  const picked: Record<string, number> = {};
  for (const r of list)
    for (const [t, v] of Object.entries(r.points)) {
      if (!v) continue;
      pts[t] = (pts[t] ?? 0) + v;
      picked[t] = (picked[t] ?? 0) + 1;
    }
  const n = list.length;
  return {
    rows: ALL_THEMES.filter((t) => pts[t])
      .map((theme) => ({ theme, domain: THEME_DOMAIN[theme], points: pts[theme], rooms: picked[theme] ?? 0, pickRate: n ? (picked[theme] ?? 0) / n : 0 }))
      .sort((a, b) => b.points - a.points || a.theme.localeCompare(b.theme)),
    parties: new Set(list.map((r) => r.party)).size,
    sessions: n,
  };
}
