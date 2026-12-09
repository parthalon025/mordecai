// The one way a person's name is compared to a roster name (#57), and the one way a name is found in text. Every screen that finds, matches or
// keys a person by name goes through here, so one screen never finds a Crawler another misses. Case and spacing never matter; accents are kept
// as written ("Zoe" is not "Zoë"). Pure. A new private comparer outside this file fails the lint (tests/lint/names.mjs).

/** The name with spaces trimmed and collapsed (any whitespace, line breaks and non-breaking spaces included) and case folded. */
export const nameKey = (name: string): string => name.replace(/\s+/gu, " ").trim().toLowerCase();

/** True when both are text, name someone, and have the same key. Blank or non-text names match nothing. */
export function namesMatch(a: unknown, b: unknown): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const key = nameKey(a);
  return key !== "" && key === nameKey(b);
}

/** A sign-in address as Boss Room votes carry it: trimmed, any case. */
export const mailKey = (mail: string): string => mail.trim().toLowerCase();

/* ---------- Names in text ---------- */

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// A name is a whole word, not inside a longer word ("Averyville"). A hyphen joins words, so "Avery-led" names Avery (privacy first); a word
// such as "third-party" stays because no Party word is ever on a list (party-read's scrubNames keeps them off).
const WORD = "\\p{L}\\p{N}";
const BEFORE = `(?<![${WORD}])`;
const AFTER = `(?![${WORD}])`;

/**
 * Replaces each name with "[person]": a full name in any case and spacing, and the first name of a name of two words or more, as written
 * or in capitals, so "Avery asked twice" goes when "Avery Brooks" is on the list while the ordinary word "will" stays for a "Will". `groups`
 * (Guild names, "Avery's Guild") go whole, in any case and spacing; their first word is not a first name. Whole words only.
 */
export function removeNames(text: string, names: readonly string[], groups: readonly string[] = []): string {
  const full = new Set<string>();
  const firsts = new Set<string>();
  const words = (n: string) => n.trim().split(/\s+/).filter(Boolean);
  for (const g of groups) if (words(g).length) full.add(words(g).map(escape).join("\\s+"));
  for (const n of names) {
    const tokens = words(n);
    if (!tokens.length) continue;
    full.add(tokens.map(escape).join("\\s+"));
    if (tokens.length > 1 && [...tokens[0]!].length >= 2) for (const f of new Set([tokens[0]!, tokens[0]!.toLocaleUpperCase()])) firsts.add(escape(f));
  }
  const replace = (t: string, set: Set<string>, flags: string) => {
    if (!set.size) return t;
    const list = [...set].sort((a, b) => b.length - a.length);
    return t.replace(new RegExp(`${BEFORE}(?:${list.join("|")})${AFTER}`, `${flags}gu`), "[person]");
  };
  return replace(replace(text, full, "i"), firsts, "");
}
