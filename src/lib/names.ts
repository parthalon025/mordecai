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

const wordsOf = (n: string) => n.trim().split(/\s+/).filter(Boolean);
const patternOf = (words: string[]) => words.map(escape).join("\\s+");

/**
 * Replaces each name with "[person]": a full name in any case and spacing, and the first name of a name of two words or more, as written
 * or in capitals, so "Avery asked twice" goes when "Avery Brooks" is on the list while the ordinary word "will" stays for a "Will". `groups`
 * (Guild names, "Avery's Guild") go whole, in any case and spacing; their first word is not a first name. Whole words only.
 * `keep` (people who stay, at Remove) is never rewritten: their full name stays whole, also where it holds a name on the list ("Mika
 * Jordan" when "Jordan Lee" goes), and a first name one of them has ("Avery", while Avery Chen stays) is not scrubbed alone.
 */
export function removeNames(text: string, names: readonly string[], o: { groups?: readonly string[]; keep?: readonly string[] } = {}): string {
  const keep = (o.keep ?? []).filter((n) => wordsOf(n).length);
  const kept = new Set(keep.map(nameKey));
  const keptFirsts = new Set(keep.map((n) => nameKey(wordsOf(n)[0]!)));
  const gone = new Set<string>();
  const firsts = new Set<string>();
  const patterns = new Set<string>();
  for (const g of o.groups ?? []) {
    if (!wordsOf(g).length) continue;
    gone.add(nameKey(g));
    patterns.add(patternOf(wordsOf(g)));
  }
  for (const n of names) {
    const tokens = wordsOf(n);
    if (!tokens.length) continue;
    gone.add(nameKey(n));
    patterns.add(patternOf(tokens));
    const first = tokens[0]!;
    if (tokens.length < 2 || [...first].length < 2 || keptFirsts.has(nameKey(first))) continue;
    for (const f of [first, first.toLocaleUpperCase()]) {
      firsts.add(f);
      patterns.add(escape(f));
    }
  }
  if (!patterns.size) return text;
  // A name that stays is matched too, so the longest name at each place wins and a name inside it is never taken out of it.
  for (const n of keep) patterns.add(patternOf(wordsOf(n)));
  const list = [...patterns].sort((a, b) => b.length - a.length);
  return text.replace(new RegExp(`${BEFORE}(?:${list.join("|")})${AFTER}`, "giu"), (m) => {
    const key = nameKey(m);
    if (gone.has(key)) return "[person]";
    if (kept.has(key)) return m;
    // A first name goes only as written or in capitals.
    return firsts.has(m) ? "[person]" : m;
  });
}

/**
 * Whether the text names any of these people by Remove's text rule: exactly when `removeNames` with the same names and options would
 * change the text, so the count Remove shows and the removal can never disagree with the scrub. A full name in any case, a first name as
 * written or in capitals; `groups` and `keep` as there (a Crawler who stays is never found alone).
 */
export const namedIn = (text: string, names: readonly string[], o: { groups?: readonly string[]; keep?: readonly string[] } = {}): boolean => removeNames(text, names, o) !== text;
