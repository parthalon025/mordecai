import { canonicalTheme } from "@/lib/ingest/normalize";
import { DOMAINS, THEME_DOMAIN, type Domain, type RankedTheme } from "@/lib/roster";

// Mirrors the agent's "Extract CliftonStrengths Profile" skill: find the
// themes in rank order, map each to its domain, and tally the dominant domain.

const THEMES = Object.keys(THEME_DOMAIN);
const pattern = (t: string) => t.replace("-", "[-\\s]?");
const ALT = THEMES.map(pattern).join("|");
// "Strategic Thinking" is a domain, not the Strategic theme.
const ANY_THEME = new RegExp(`\\b(${ALT})\\b(?!\\s+Thinking)`, "gi");
// In report prose, ordinary words ("focus", "input", "context") are lowercase;
// theme names are capitalized.
const ANY_THEME_CASED = new RegExp(`\\b(${THEMES.map(pattern).join("|")})\\b(?!\\s+Thinking)`, "g");
// Short input is a typed list; longer input is report text.
const TYPED_LIST_MAX = 400;
const UNNUMBERED_REPORT_MAX = 5;
const NUMBERED = new RegExp(`(?:^|\\n|\\s)(\\d{1,2})\\s*[.):-]?\\s*(${THEMES.map(pattern).join("|")})\\b`, "gi");

function canonical(found: string): string | undefined {
  const key = found.toLowerCase().replace(/[-\s]/g, "");
  return THEMES.find((t) => t.toLowerCase().replace(/[-\s]/g, "") === key) ?? canonicalTheme(found);
}

/**
 * Accepts pasted report text or a typed list. When the text numbers its
 * themes ("1. Achiever"), those ranks win; otherwise themes are ranked in the
 * order they first appear.
 */
export function parseThemes(text: string): RankedTheme[] {
  const numbered = new Map<number, string>();
  for (const m of text.matchAll(NUMBERED)) {
    const rank = Number(m[1]);
    const theme = canonical(m[2]!);
    if (theme && rank >= 1 && rank <= 34 && !numbered.has(rank) && ![...numbered.values()].includes(theme)) {
      numbered.set(rank, theme);
    }
  }
  let ordered: string[];
  if (numbered.size >= 3) {
    ordered = [...numbered.entries()].sort((a, b) => a[0] - b[0]).map(([, t]) => t);
  } else {
    // Typed lists keep every theme in order. Un-numbered report text (the
    // Top 5 report lists its five themes first) keeps the first five
    // capitalized theme names, so prose that mentions other themes is ignored.
    const typed = text.trim().length <= TYPED_LIST_MAX;
    ordered = [];
    for (const m of text.matchAll(typed ? ANY_THEME : ANY_THEME_CASED)) {
      const t = canonical(m[1]!);
      if (t && !ordered.includes(t)) ordered.push(t);
      if (!typed && ordered.length === UNNUMBERED_REPORT_MAX) break;
    }
  }
  return ordered.map((theme, i) => ({ rank: i + 1, theme, domain: THEME_DOMAIN[theme]! }));
}

/** Domain with the most of the top 5 (or of all given, if fewer); ties keep every tied domain. */
export function dominantDomains(themes: RankedTheme[]): Domain[] {
  const top = themes.slice(0, 5);
  const counts = DOMAINS.map((d) => ({ d, n: top.filter((t) => t.domain === d).length }));
  const max = Math.max(0, ...counts.map((c) => c.n));
  // On a tie, the domain of their highest-ranked theme leads (their signature theme decides).
  const best = (d: Domain) => top.find((t) => t.domain === d)?.rank ?? 99;
  return max === 0 ? [] : counts.filter((c) => c.n === max).map((c) => c.d).sort((a, b) => best(a) - best(b));
}

/* ---------- Typed-list check: unrecognized words, likely themes, duplicates ---------- */

// Common near-misses people type for theme names.
const ALIASES: Record<string, string> = {
  strategy: "Strategic", strategist: "Strategic", strategizing: "Strategic",
  achieve: "Achiever", achievement: "Achiever", achieving: "Achiever",
  activate: "Activator", activation: "Activator",
  adapt: "Adaptability", adaptable: "Adaptability", flexibility: "Adaptability",
  analysis: "Analytical", analytic: "Analytical", analyst: "Analytical", analyze: "Analytical",
  arrange: "Arranger", arranging: "Arranger",
  beliefs: "Belief", believer: "Belief",
  commander: "Command", commanding: "Command",
  communicate: "Communication", communicator: "Communication",
  competitive: "Competition", competitor: "Competition", compete: "Competition",
  connected: "Connectedness", connection: "Connectedness", connector: "Connectedness",
  consistent: "Consistency", fairness: "Consistency",
  contextual: "Context", history: "Context",
  deliberate: "Deliberative", deliberation: "Deliberative", careful: "Deliberative",
  develop: "Developer", development: "Developer", developing: "Developer",
  disciplined: "Discipline", empathetic: "Empathy", empath: "Empathy",
  focused: "Focus", futurist: "Futuristic", future: "Futuristic",
  harmonious: "Harmony", ideas: "Ideation", ideator: "Ideation", idea: "Ideation",
  include: "Includer", inclusion: "Includer", inclusive: "Includer",
  individualize: "Individualization", individualise: "Individualization", individualisation: "Individualization", individual: "Individualization",
  inputs: "Input", intellectual: "Intellection", intellect: "Intellection",
  learn: "Learner", learning: "Learner", maximize: "Maximizer", maximise: "Maximizer", maximiser: "Maximizer", maximizing: "Maximizer",
  positive: "Positivity", relate: "Relator", relationship: "Relator", relating: "Relator",
  responsible: "Responsibility", restore: "Restorative", restoration: "Restorative", restorer: "Restorative",
  selfassured: "Self-Assurance", assurance: "Self-Assurance", confidence: "Self-Assurance",
  significant: "Significance", winning: "Woo", "winningothersover": "Woo",
};

function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[]);
  for (let j = 1; j <= b.length; j++) dp[0]![j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length]![b.length]!;
}

/** The theme someone most likely meant by a word that isn't a theme name, if any. */
export function suggestTheme(word: string): string | undefined {
  const key = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!key) return undefined;
  if (ALIASES[key]) return ALIASES[key];
  let best: string | undefined;
  let bestD = Infinity;
  for (const t of THEMES) {
    const d = editDistance(key, t.toLowerCase().replace(/[^a-z]/g, ""));
    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }
  // Allow roughly one typo per four letters.
  return best && bestD <= Math.max(1, Math.floor(key.length / 4)) ? best : undefined;
}

export interface TypedCheck {
  /** Words that aren't a theme, with the likely theme when there is one. */
  unknown: { token: string; suggestion?: string }[];
  /** Themes typed more than once (only the first counts). */
  duplicates: string[];
}

/**
 * Checks a typed list ("Achiever, Woo, Strategy…") item by item so nothing
 * the manager typed is silently dropped. Long pasted report text is skipped:
 * its other words are expected.
 */
export function checkTypedThemes(text: string): TypedCheck {
  const out: TypedCheck = { unknown: [], duplicates: [] };
  if (!text.trim() || text.trim().length > 400) return out;
  const seen = new Set<string>();
  const tokens = text
    .split(/[\n,;|•·\t]+|\s{2,}/)
    .map((t) => t.replace(/^\s*(?:#?\d{1,2}\s*[.):-]?\s*)/, "").replace(/[®™]/g, "").trim())
    .filter(Boolean);
  for (const tok of tokens) {
    const exact = canonical(tok);
    if (exact) {
      if (seen.has(exact)) out.duplicates.push(exact);
      seen.add(exact);
      continue;
    }
    // A token may hold several themes separated by spaces ("Achiever Woo Focus").
    const words = tok.split(/\s+/);
    const found = words.map((w) => canonical(w)).filter(Boolean) as string[];
    if (found.length && found.length === words.length) {
      for (const f of found) {
        if (seen.has(f)) out.duplicates.push(f);
        seen.add(f);
      }
      continue;
    }
    if (canonical(tok.replace(/\s+/g, "-"))) continue; // "Self Assurance"
    out.unknown.push({ token: tok, suggestion: suggestTheme(tok) });
  }
  return out;
}

/** Swaps one typed word for the theme it was meant to be, leaving the rest as typed. */
export function replaceToken(text: string, token: string, theme: string): string {
  const esc = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(`(^|[\\n,;|•·\\t]\\s*|\\d{1,2}\\s*[.):-]?\\s*)${esc}(?=\\s*([\\n,;|•·\\t]|$))`), `$1${theme}`);
}

