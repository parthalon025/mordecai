import { DOMAINS, DOMAIN_THEMES } from "@/lib/roster";

// Party statistics: every voter floor, agreement band, blind-spot, pace, median and
// confidence rule lives here as a named threshold. Callers get display-ready answers.

export interface Thresholds {
  strong: number;
  mixed: number;
  minVoters: number;
  contestedShare: number;
  matchupMin: number;
  highDemandTop: number;
  highDemandPickRate: number;
  highSupplyShare: number;
  highSupplyMin: number;
  loadRiskCategories: number;
  recencyDays: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = {
  strong: 0.5,
  mixed: 0.3,
  minVoters: 6,
  contestedShare: 0.05,
  matchupMin: 6,
  highDemandTop: 9,
  highDemandPickRate: 0.5,
  highSupplyShare: 0.25,
  highSupplyMin: 2,
  loadRiskCategories: 3,
  recencyDays: 182,
};

/** Blind spots need this many voters (K12); separate from the 6-vote few-voters floor. */
export const BLIND_SPOT_MIN_VOTERS = 5;
/** Pace: at or under this share of the Party's median is quick, at or over SLOW_RATIO is slow. */
export const QUICK_RATIO = 0.75;
export const SLOW_RATIO = 1.3;
/** Fewer Sessions than this is an early read. */
export const EARLY_READ_SESSIONS = 3;
/** The "how sure" scale runs 1 to SURE_MAX. */
export const SURE_MAX = 5;
/** Bestiary confidence: Good needs both, Fair needs either. */
export const CONFIDENCE = { good: { sessions: 4, votes: 30 }, fair: { sessions: 2, votes: 15 } } as const;

export type AgreementLabel = "Strong" | "Mixed" | "Scattered";
export type Agreement = AgreementLabel | "Too few";
export type Pace = "quick" | "steady" | "slow";
export type Confidence = "Good" | "Fair" | "Too few to call";

const THEMES: string[] = DOMAINS.flatMap((d) => DOMAIN_THEMES[d]);

/**
 * Kendall's W over all 34 themes. Each voter ranks their picks 1, 2, 3; the
 * other 31 themes share the mean of the remaining ranks (19), with the
 * standard tie correction.
 */
export function kendallW(loadouts: { picks: string[] }[]): number | null {
  const m = loadouts.length;
  const n = THEMES.length;
  if (m < 2) return null;
  const rest = (4 + n) / 2;
  const sums = new Map<string, number>(THEMES.map((t) => [t, 0]));
  for (const l of loadouts) {
    for (const t of THEMES) {
      const i = l.picks.indexOf(t);
      sums.set(t, sums.get(t)! + (i >= 0 && i < 3 ? i + 1 : rest));
    }
  }
  const mean = (m * (n + 1)) / 2;
  let s = 0;
  for (const v of sums.values()) s += (v - mean) ** 2;
  const tied = n - 3;
  const T = m * (tied ** 3 - tied);
  const denom = m * m * (n ** 3 - n) - m * T;
  if (denom <= 0) return null;
  return Math.max(0, Math.min(1, (12 * s) / denom));
}

export function agreementLabel(w: number | null, th: Thresholds = DEFAULT_THRESHOLDS): AgreementLabel | null {
  if (w === null) return null;
  if (w >= th.strong) return "Strong";
  if (w >= th.mixed) return "Mixed";
  return "Scattered";
}

export const fewVoters = (voters: number, th: Thresholds = DEFAULT_THRESHOLDS) => voters < th.minVoters;
export const matchupReady = (votes: number, th: Thresholds = DEFAULT_THRESHOLDS) => votes >= th.matchupMin;
export const earlyRead = (sessions: number) => sessions < EARLY_READ_SESSIONS;

/** Agreement band (A4) for a W and voter count: "Too few" when W can't be computed or under minVoters. */
export function bandFor(w: number | null, voters: number, th: Thresholds = DEFAULT_THRESHOLDS): Agreement {
  const label = agreementLabel(w, th);
  return label === null || fewVoters(voters, th) ? "Too few" : label;
}

/** The bands of rooms with enough votes to read ("Too few" left out). */
export function readableBands(rooms: { picks: string[] }[][], th: Thresholds = DEFAULT_THRESHOLDS): AgreementLabel[] {
  return rooms.map((r) => agreementBand(r, th)).filter((x): x is AgreementLabel => x !== "Too few");
}

export function agreementBand(loadouts: { picks: string[] }[], th: Thresholds = DEFAULT_THRESHOLDS): Agreement {
  return bandFor(kendallW(loadouts), loadouts.length, th);
}

/** The items no one reached, in the given order; empty under BLIND_SPOT_MIN_VOTERS voters. */
export function blindSpots<T>(order: readonly T[], seen: ReadonlySet<T>, voters: number): T[] {
  return voters >= BLIND_SPOT_MIN_VOTERS ? order.filter((d) => !seen.has(d)) : [];
}

/** Rounds half up; 0 for an empty list. */
export function medianHalfUp(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
  return Math.floor(m + 0.5);
}

export const validSure = (xs: unknown[]): number[] => xs.filter((x): x is number => typeof x === "number" && x >= 1 && x <= SURE_MAX);
export const certaintyMedian = (xs: unknown[]) => medianHalfUp(validSure(xs));

/** One voter's pace against everyone's seconds; null without two usable times. */
export function paceBand(mine: number, all: number[]): Pace | null {
  const xs = all.filter((x) => Number.isFinite(x) && x >= 0);
  if (!Number.isFinite(mine) || mine < 0 || xs.length < 2) return null;
  const m = medianHalfUp(xs);
  if (m <= 0) return mine <= 0 ? "steady" : "slow";
  const r = mine / m;
  return r <= QUICK_RATIO ? "quick" : r >= SLOW_RATIO ? "slow" : "steady";
}

export function confidence(sessions: number, votes: number): Confidence {
  if (sessions >= CONFIDENCE.good.sessions && votes >= CONFIDENCE.good.votes) return "Good";
  if (sessions >= CONFIDENCE.fair.sessions || votes >= CONFIDENCE.fair.votes) return "Fair";
  return "Too few to call";
}
