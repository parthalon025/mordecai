import { THEME_SOURCE, canonicalTheme, looksLikeName } from "@/lib/ingest/normalize";

// Stage 3: several independent ways to read ranks out of one text. Each
// returns only ranks it is confident about; conflicting evidence leaves a gap.

export type Ranks = Map<number, string>;

export interface Candidate {
  strategy: string;
  variant: string;
  ranks: Ranks;
  /** Ranks where the text disagreed with itself. */
  conflicts: number;
}

const MAX_RANK = 34;
const NEAR = 3;
const T = `(${THEME_SOURCE})`;

interface Pair {
  rank: number;
  theme: string;
  strong: boolean;
}

// Pairs that sit in a run of consecutive ranks (1, 2, 3 … in reading order)
// are list entries; a lone "3 Focus" in prose is not.
function resolve(pairs: Pair[]): { ranks: Ranks; conflicts: number } {
  const n = pairs.length;
  const f = new Array<number>(n).fill(1);
  const g = new Array<number>(n).fill(1);
  // Neighbours only: the previous entry of a list is at most a few pairs back
  // (two interleaved columns put it two back).
  for (let i = 0; i < n; i++)
    for (let j = Math.max(0, i - NEAR); j < i; j++) if (pairs[j]!.rank === pairs[i]!.rank - 1) f[i] = Math.max(f[i]!, f[j]! + 1);
  for (let i = n - 1; i >= 0; i--)
    for (let j = i + 1; j <= Math.min(n - 1, i + NEAR); j++) if (pairs[j]!.rank === pairs[i]!.rank + 1) g[i] = Math.max(g[i]!, g[j]! + 1);
  const weight = new Map<string, number>(); // "rank|theme"
  pairs.forEach((p, i) => {
    const run = f[i]! + g[i]! - 1;
    if (!p.strong && run < 3) return;
    const k = `${p.rank}|${p.theme}`;
    weight.set(k, (weight.get(k) ?? 0) + run + (p.strong ? 1 : 0));
  });
  const bestFor = (pick: (r: number, t: string) => string) => {
    const best = new Map<string, { other: string; w: number; tie: boolean }>();
    for (const [k, w] of weight) {
      const [r, t] = k.split("|") as [string, string];
      const id = pick(Number(r), t);
      const other = id === r ? t : r;
      const cur = best.get(id);
      if (!cur || w > cur.w) best.set(id, { other, w, tie: false });
      else if (w === cur.w && cur.other !== other) cur.tie = true;
    }
    return best;
  };
  const byRank = bestFor((r) => String(r));
  const byTheme = bestFor((_r, t) => t);
  const ranks: Ranks = new Map();
  let conflicts = 0;
  for (const [r, b] of byRank) {
    const back = byTheme.get(b.other);
    if (!b.tie && back && !back.tie && back.other === r) ranks.set(Number(r), b.other);
    else conflicts++;
  }
  return { ranks, conflicts };
}

function collect(re: RegExp, text: string, read: (m: RegExpMatchArray) => Pair | null): Pair[] {
  const out: Pair[] = [];
  for (const m of text.matchAll(re)) {
    const p = read(m);
    if (p && p.rank >= 1 && p.rank <= MAX_RANK) out.push(p);
  }
  return out;
}

// "1. Achiever", "1) Achiever", "#1 Achiever", "1 ACHIEVER", "1.\nAchiever"
const NUMBER_FIRST = new RegExp(`(^|\\n)?([ ]*)(?<![\\d.,:/(\\[-])(#\\s*)?(\\d{1,2})(\\s*[.):]\\s*|\\s+)${T}`, "giu");
function numberFirst(text: string): Pair[] {
  const pairs = collect(NUMBER_FIRST, text, (m) => {
    const theme = canonicalTheme(m[6]!);
    const punct = Boolean(m[3]) || /[.):]/.test(m[5]!);
    if (!theme || (!looksLikeName(m[6]!) && !punct)) return null;
    const strong = punct || m[1] !== undefined;
    return { rank: Number(m[4]), theme, strong };
  });
  // Once the text numbers entries clearly, a bare "3 Focus" mid-sentence is prose.
  return pairs.some((p) => p.strong) ? pairs.filter((p) => p.strong) : pairs;
}

// "Achiever (1)", "Achiever #1". A bare "Achiever 7" is not read: in real
// reports that 7 usually belongs to the next entry ("Achiever 7 Woo").
const THEME_FIRST = new RegExp(`${T}[ ]*®?[ ]*(?:[(\\[][ ]*#?[ ]*(\\d{1,2})[ ]*[)\\]]|[-:|]?[ ]*#[ ]*(\\d{1,2}))(?![\\d.%])`, "gu");
function themeFirst(text: string): Pair[] {
  return collect(THEME_FIRST, text, (m) => {
    const theme = canonicalTheme(m[1]!);
    if (!theme || !looksLikeName(m[1]!)) return null;
    return { rank: Number(m[2] ?? m[3]), theme, strong: true };
  });
}

// Unnumbered: the order of themes that start a line (a pasted list, or the
// All 34 section headings "Achiever® HOW YOU CAN THRIVE"). Order alone can't
// show a missing entry, so this only counts when it is complete.
const LINE_START = new RegExp(`^[ ]*(?:[-•*·▪●◦]\\s*)?${T}[ ]*®?(?=[ ]*(?:$|[-:,;]|\\p{Lu}{3,}|\\p{Lu}\\p{Ll}))`, "gmu");
function lineOrder(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(LINE_START)) {
    const t = canonicalTheme(m[1]!);
    if (t && looksLikeName(m[1]!) && !out.includes(t)) out.push(t);
  }
  return out;
}

const HEADING = new RegExp(`${T}[ ]*®?[ ]*(?:H ?O ?W ?\\s+Y ?O ?U\\s+C ?A ?N\\s+T ?H ?R ?I ?V ?E)`, "gu");
function headingOrder(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(HEADING)) {
    const t = canonicalTheme(m[1]!);
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

// A short typed list: "Achiever, Woo, Self Assurance". Unknown words are
// skipped (the Add crawler dialog flags each one).
function typedList(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/[\n,;|•·\t]+/)) {
    const tok = raw.replace(/^\s*(?:#?\d{1,2}\s*[.):-]?\s*)/, "").replace(/®/g, "").trim();
    if (!tok) continue;
    const whole = canonicalTheme(tok);
    const parts = whole ? [whole] : tok.split(/\s+/).map(canonicalTheme);
    if (parts.every(Boolean)) for (const t of parts as string[]) if (!out.includes(t)) out.push(t);
  }
  return out;
}

/** Typed-list reading of short pasted text. */
export function typedCandidate(text: string): Candidate {
  return { strategy: "typed-list", variant: "pasted", ranks: asRanks(typedList(text)), conflicts: 0 };
}

const asRanks = (order: string[]): Ranks => new Map(order.map((t, i) => [i + 1, t]));

/** The numbered or the order strategies on one text variant. An unnumbered order counts only at a length in `fullCounts`. */
export function runStrategies(variant: string, text: string, kind: "numbered" | "order", fullCounts: number[]): Candidate[] {
  const out: Candidate[] = [];
  if (kind === "numbered") for (const [strategy, pairs] of [
    ["number-first", numberFirst(text)],
    ["theme-first", themeFirst(text)],
  ] as const) {
    const { ranks, conflicts } = resolve(pairs);
    out.push({ strategy, variant, ranks, conflicts });
  }
  if (kind === "order") for (const [strategy, order] of [
    ["line-order", lineOrder(text)],
    ["heading-order", headingOrder(text)],
  ] as const) {
    out.push({ strategy, variant, ranks: fullCounts.includes(order.length) ? asRanks(order) : new Map(), conflicts: 0 });
  }
  return out;
}
