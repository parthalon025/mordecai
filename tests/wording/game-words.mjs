// The words that belong to one fiction or one company, read from independent sources: the dungeon words
// from GLOSSARY.md, Microsoft's Principle and Proficiency names from Microsoft's company file. One reading
// for every check that looks for them: the wording check (literal strings in src/), the logic suites (view
// models and prose, tests/gen/lib/skin.ts and company.ts) and the e2e smoke (every page's visible text).
// Callers read the files their own way and pass the text in, so this module touches no file system.

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const byLength = (a, b) => b.length - a.length;
const alternatives = (list) => [...new Set(list)].sort(byLength).map(escape).join("|");

// Dungeon words that are also ordinary English, used in their ordinary sense in plain prose ("a leader",
// "lead the way", "support", "reference"), or whole inside a Plain word ("Stretch assignment"). Plain keeps them.
const ORDINARY = new Set(["leader", "lead", "support", "reference", "stretch"]);
// Ordinary English that is a dungeon word only with its capital, as a name: "the Merge", "Normal",
// "The System", "the Guide path". "a merge", "the next level", "can flex" are plain English.
const CAPITAL_ONLY = new Set(["the system", "flex", "normal", "merge", "level", "class", "path", "guide"]);
/** The fiction's own words, which no glossary term names: the boss a Boss Room is named for, loot, the dungeon, a safe room, a Legendary box. */
const FICTION = ["boss", "dungeon", "loot", "vignette", "safe room", "Legendary"];
/**
 * The book's names that no glossary term carries: the product's name in the Dungeon Skin and the grades below
 * Legendary (the book itself, "Dungeon Crawler Carl", holds the dungeon word). Dungeon words like any other: only
 * the Dungeon Skin's data may say them. As names (with their capitals): "gold" and "silver" are ordinary English,
 * and saved ids ("mordecai.fun", "gold") are lower case.
 */
const BOOK_NAMES = ["Mordecai", "MORDECAI", "Gold", "GOLD", "Silver", "SILVER", "Bronze", "BRONZE", "Platinum", "PLATINUM", "Celestial", "CELESTIAL", "THE SYSTEM"];

/**
 * The dungeon words in GLOSSARY.md (its text, passed in): each term whose "Plain:" word is a different
 * word, plus the fiction's own words. Gives a finder: the first dungeon word in a text, or "" when there is none.
 */
export function dungeonWordFinder(glossary) {
  const entries = [...glossary.matchAll(/^\*\*(.+)\*\*:\n[^\n]*\nPlain: ([^\n]+)$/gm)].map((m) => ({ terms: m[1], plain: m[2] }));
  if (entries.length < 90) throw new Error(`GLOSSARY.md entries read: ${entries.length}`);
  const dungeon = [];
  for (const { terms, plain } of entries) {
    const names = terms.replace(/\s*\([^)]*\)/g, "").split(/,\s*/);
    const plains = plain.replace(/\s*\([^)]*\)/g, "").split(/,\s*/);
    names.forEach((n, i) => {
      const p = (plains[i] ?? plains[0]).toLowerCase();
      if (n.toLowerCase() !== p && !ORDINARY.has(n.toLowerCase())) dungeon.push(n);
    });
  }
  const forms = (w) => [w, `${w}s`, `${w}es`, w.replace(/y$/, "ies")];
  const capital = (w) => w.charAt(0).toUpperCase() + w.slice(1);
  const anyCase = [...dungeon.filter((w) => !CAPITAL_ONLY.has(w.toLowerCase())), ...FICTION].flatMap(forms);
  const named = [...dungeon.filter((w) => CAPITAL_ONLY.has(w.toLowerCase())).flatMap((w) => forms(capital(w))), ...BOOK_NAMES];
  const any = new RegExp(`\\b(${alternatives(anyCase)})\\b`, "i");
  // "the System" mid-sentence is the name too; "the system" is ordinary English.
  const asName = new RegExp(`\\b(${alternatives(named)}|the System)\\b`);
  return (s) => any.exec(s)?.[0] ?? asName.exec(s)?.[0] ?? "";
}

/** A company file's Principle and Proficiency names (its text, passed in), as regex alternatives, longest first. */
export function principleNames(companyFile) {
  const { model } = JSON.parse(companyFile);
  return alternatives([...model.principles.map((p) => p.label), ...model.principles.flatMap((p) => (p.proficiencies ?? []).map((x) => x.label))]);
}

/** A name from Microsoft's optional parts that the test company leaves out or names its own way ("Combo move" is a Synergy's, not a circle). */
// Microsoft itself, as the company: the Microsoft 365 platform every company runs on (Forms, Entra, Teams) is not its model.
const MICROSOFT_PARTS = /One Microsoft|\bMicrosoft\b(?! (365|Forms?|Entra|Teams|sensitivity label)\b)|CARES|Model · Coach|\b(Connect (prep|season|period|dates)|(their|your|next|last|for|to|before) Connect)\b|\b(Solo|Assist|Combo(?! moves?\b))\b|circles of impact/;

/**
 * Microsoft's names and counts. Gives two finders, each the first match in a text or "" when there is none:
 * - `model`: a Principle or Proficiency name from Microsoft's company file (its text, passed in), or
 *   Microsoft's counts ("nine", "three Principles");
 * - `parts`: Microsoft as the company, or a name from Microsoft's optional parts (Model · Coach · Care,
 *   Connect and its season, Solo, Assist and Combo, Microsoft CARES, One Microsoft).
 */
export function microsoftNameFinder(companyFile) {
  const inModel = new RegExp(`\\b(${principleNames(companyFile)}|nine|three principles)\\b`, "i");
  return {
    model: (s) => inModel.exec(s)?.[0] ?? "",
    parts: (s) => MICROSOFT_PARTS.exec(s)?.[0] ?? "",
  };
}
