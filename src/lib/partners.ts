import type { Domain, Pairing, Person } from "@/lib/roster";

// Mirrors Gestalt (the agent)'s pairing rules so the app and the
// agent reason the same way: dominant domains on opposite ends of an axis come
// first, then specific theme combinations known to balance each other, and
// pairs already suggested are flagged so new combinations are preferred.

export interface Axis {
  id: "think-do" | "connect-influence";
  label: string;
  ends: [Domain, Domain];
  brings: [string, string];
  friction: string;
}

export const AXES: Axis[] = [
  {
    id: "think-do",
    label: "Thinkers and doers",
    ends: ["Strategic Thinking", "Executing"],
    brings: ["ideas, analysis and options", "follow-through and delivery"],
    friction: "Pace: time to think it through versus the urge to get it done.",
  },
  {
    id: "connect-influence",
    label: "Connectors and persuaders",
    ends: ["Relationship Building", "Influencing"],
    brings: ["trust and cohesion", "reach, voice and momentum"],
    friction: "How hard to push versus how much to bring people along.",
  },
];

// Theme combinations the agent's pairing skill names as balancing each other.
const THEME_FITS: [string[], string[]][] = [
  [["Achiever"], ["Developer"]],
  [["Analytical"], ["Woo"]],
  [["Strategic", "Futuristic"], ["Discipline", "Arranger"]],
  [["Intellection", "Input"], ["Activator", "Communication"]],
];

const TOP_N = 10;

export interface ThemeFit {
  a: { theme: string; rank: number };
  b: { theme: string; rank: number };
}

export interface PairInsight {
  key: string;
  a: Person;
  b: Person;
  axis: Axis | null;
  /** Which end of the axis each person sits on, when an axis applies. */
  axisSides: [Domain, Domain] | null;
  fits: ThemeFit[];
  lastPaired: string | null;
  timesPaired: number;
}

function topThemes(p: Person): Map<string, number> {
  return new Map(p.themes.filter((t) => t.rank <= TOP_N).map((t) => [t.theme, t.rank]));
}

function findAxis(a: Person, b: Person): { axis: Axis; sides: [Domain, Domain] } | null {
  for (const axis of AXES) {
    const [x, y] = axis.ends;
    if (a.dominantDomains.includes(x) && b.dominantDomains.includes(y)) return { axis, sides: [x, y] };
    if (a.dominantDomains.includes(y) && b.dominantDomains.includes(x)) return { axis, sides: [y, x] };
  }
  return null;
}

function findFits(a: Person, b: Person): ThemeFit[] {
  const ta = topThemes(a);
  const tb = topThemes(b);
  const fits: ThemeFit[] = [];
  for (const [left, right] of THEME_FITS) {
    for (const [one, two] of [
      [left, right],
      [right, left],
    ] as const) {
      const ah = one.find((t) => ta.has(t));
      const bh = two.find((t) => tb.has(t));
      if (ah && bh) fits.push({ a: { theme: ah, rank: ta.get(ah)! }, b: { theme: bh, rank: tb.get(bh)! } });
    }
  }
  return fits;
}

function history(a: string, b: string, pairings: Pairing[]) {
  const hits = pairings.filter((p) => p.names.includes(a) && p.names.includes(b));
  const dates = hits.map((h) => h.date).filter((d): d is string => !!d).sort();
  return { times: hits.length, last: dates[dates.length - 1] ?? (hits.length ? "" : null) };
}

export function pairInsights(people: Person[], pairings: Pairing[]): PairInsight[] {
  const out: PairInsight[] = [];
  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) {
      const a = people[i]!;
      const b = people[j]!;
      const ax = findAxis(a, b);
      const fits = findFits(a, b);
      if (!ax && fits.length === 0) continue;
      const h = history(a.name, b.name, pairings);
      out.push({
        key: `${i}-${j}`,
        a,
        b,
        axis: ax?.axis ?? null,
        axisSides: ax?.sides ?? null,
        fits,
        lastPaired: h.last,
        timesPaired: h.times,
      });
    }
  }
  // Agent order: opposite-axis pairs first, then more theme fits, then pairs
  // never suggested before.
  return out.sort(
    (x, y) =>
      Number(!!y.axis) - Number(!!x.axis) ||
      y.fits.length - x.fits.length ||
      x.timesPaired - y.timesPaired ||
      x.a.name.localeCompare(y.a.name),
  );
}
