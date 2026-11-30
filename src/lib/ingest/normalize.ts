import { THEME_DOMAIN } from "@/lib/roster";

// Stage 2: make PDF and pasted text comparable. Nothing here decides a rank.

export const THEMES = Object.keys(THEME_DOMAIN);

const ZERO_WIDTH = /[\u00AD\u200B-\u200D\u2060\uFEFF]/g;
const SPACES = /[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000\t]/g;
const DASHES = /[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g;

/**
 * Unicode (NFKC, which also undoes ﬁ/ﬂ ligatures and full-width letters),
 * invisible characters, odd spaces and dashes, curly quotes, hyphenated line
 * breaks and letter-spaced words ("A C H I E V E R").
 */
export function normalizeText(raw: string): string {
  return (
    raw
      // NFKC turns ™ into "TM", which would glue onto a theme name.
      .replace(/[™℠]/g, "®")
      .normalize("NFKC")
      .replace(ZERO_WIDTH, "")
      .replace(SPACES, " ")
      .replace(DASHES, "-")
      .replace(/[‘’‚‛′]/g, "'")
      .replace(/[“”„‟″]/g, '"')
      .replace(/\r\n?/g, "\n")
      // "Individual-\nization": a word broken across lines.
      .replace(/(\p{L})-[ ]*\n[ ]*(\p{Ll})/gu, "$1$2")
      // Kerned headings: four or more single letters separated by single spaces.
      .replace(/(?<![\p{L}\p{N}])\p{L}(?: \p{L}){3,}(?![\p{L}\p{N}])/gu, (m) => m.replace(/ /g, ""))
      .replace(/[ ]{2,}/g, " ")
  );
}

// Spellings people and older reports use, mapped to today's theme names.
const VARIANTS: Record<string, string[]> = {
  "Self-Assurance": ["Self Assurance", "Selfassurance"],
  Woo: ["W.O.O.", "Winning Others Over"],
  Maximizer: ["Maximiser"],
  Individualization: ["Individualisation"],
};

// Any case; each letter may be followed by one stray space (PDF kerning, "STR ATEGIC").
const loose = (s: string) =>
  s
    .split("")
    .map((ch) => (ch === "-" || ch === " " ? "[-\\s]?\\s?" : ch === "." ? "\\.?" : `[${ch.toLowerCase()}${ch.toUpperCase()}] ?`))
    .join("")
    .replace(/ \?$/, "");

const ALTERNATIVES = THEMES.flatMap((t) => [t, ...(VARIANTS[t] ?? [])])
  .sort((a, b) => b.length - a.length)
  .map(loose)
  .join("|");

/** One theme name; "Strategic Thinking" (a domain) is not the Strategic theme. */
export const THEME_SOURCE = `(?<![\\p{L}])(?:${ALTERNATIVES})(?![\\p{L}])(?!\\s+Thinking)`;

const KEYS = new Map<string, string>();
for (const t of THEMES) {
  KEYS.set(key(t), t);
  for (const v of VARIANTS[t] ?? []) KEYS.set(key(v), t);
}
function key(s: string): string {
  return s.toLowerCase().replace(/[^a-z]/g, "");
}

/** Today's name for a matched theme spelling, or undefined. */
export function canonicalTheme(found: string): string | undefined {
  return KEYS.get(key(found));
}

/** Theme names in report prose are capitalized ("Focus"); everyday words are not ("focus"). */
export function looksLikeName(found: string): boolean {
  return /^\p{Lu}/u.test(found.trim());
}
