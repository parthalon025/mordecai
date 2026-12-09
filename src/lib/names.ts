// The one way a person's name is compared to a roster name (#57). Every screen that finds, matches or keys a person by name goes through here,
// so one screen never finds a Crawler another misses. Case and spacing never matter; accents are kept as written ("Zoe" is not "Zoë").
// Pure. A new private comparer outside this file fails the lint (tests/lint/check.mjs).

/** The name with spaces trimmed and collapsed (any whitespace, line breaks and non-breaking spaces included) and case folded. */
export const nameKey = (name: string): string => name.replace(/\s+/gu, " ").trim().toLowerCase();

/** True when both are text, name someone, and have the same key. Blank or non-text names match nothing. */
export function namesMatch(a: unknown, b: unknown): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const key = nameKey(a);
  return key !== "" && key === nameKey(b);
}
