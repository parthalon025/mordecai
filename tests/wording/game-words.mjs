// The words that belong to one fiction or one company, read from independent sources: each Skin's own words
// from the Skin registry (src/lib/skins/index.ts), Microsoft's Principle and Proficiency names from Microsoft's
// company file. One reading for every check that looks for them: the wording check (literal strings in src/),
// the logic suites (view models and prose, tests/gen/lib/skin.ts and company.ts) and the e2e smoke (every
// page's visible text). Callers read the registry and the files their own way and pass them in
// (skin-registry.mjs reads the registry under plain node), so this module touches no file system.

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const byLength = (a, b) => b.length - a.length;
const alternatives = (list) => [...new Set(list)].sort(byLength).map(escape).join("|");
/** Every string in a list or record, at any depth. */
const strings = (o) => (typeof o === "string" ? [o] : o && typeof o === "object" ? Object.values(o).flatMap(strings) : []);
/** True when `word` stands whole, in any case, in one of `texts`. */
const inside = (word, texts) => {
  const re = new RegExp(`(?<![\\w])${escape(word)}(?![\\w])`, "i");
  return texts.some((t) => re.test(t));
};
/** A word and the ways its plural is written: "boss", "bosses"; "Rarity", "Rarities". */
const forms = (w) => [w, `${w}s`, `${w}es`, w.replace(/y$/, "ies")];

/**
 * The Skins' own words, from the registry (its exports, passed in: `{ SKINS, PLAIN }`). Everyday wording is
 * what the plain Skin says: its words (the plain words) and its labels. A Skin's own words are what it says
 * besides: its word for each term whose plain word differs (unless everyday wording says it whole, as
 * "Informal leader" says "leader"), its labels and classes, the fiction it lists (`Skin.wording`) and its
 * product name. A name (the product's, or a fiction word with a capital: "The System") counts only as written
 * or in capitals; a word the Skin lists as capital-only only as written ("Path": "a path forward" is ordinary
 * English, and "MERGE" is an id); every other word in any case. Gives:
 * - `foreignTo(skin)`: a finder for text written for that Skin (a literal in its folder): every other Skin's own
 *   words, except any the Skin says itself; with none, every Skin's own words (for text that is no Skin's,
 *   such as a literal elsewhere in src/);
 * - `shownIn(skin)`: a finder for text the app shows in that Skin: `foreignTo(skin)`, except another Skin's name
 *   for the app where the sentence names that Skin first, quoting it (a release note: "Plain calls the app …");
 * - `own(skin)`: a finder for that Skin's own words;
 * - `ids`: the registered Skins' ids.
 * A Skin is named by its id, or given whole (a Skin a test makes, registered nowhere). A finder gives the first
 * such word in a text, or "" when there is none.
 */
export function skinWordFinder({ SKINS, PLAIN }) {
  const everyday = [...strings(PLAIN.words), ...strings(PLAIN.labels)];
  const classes = (skin) => Object.values(skin.flourishes?.classes ?? {}).map((c) => c.cls);
  const says = (skin) => [...strings(skin.words), ...strings(skin.labels), ...classes(skin), skin.product, ...(skin.wording?.fiction ?? [])];
  /** A Skin's own words, each `{ word, how }`: "any" case, "capital" (only as written) or "name" (as written or in capitals). */
  const ownWords = (skin) => {
    const lower = (list) => new Set((list ?? []).map((w) => w.toLowerCase()));
    const names = lower([skin.product, ...(skin.wording?.fiction ?? []).filter((f) => /^[A-Z]/.test(f))]);
    const capitalOnly = lower(skin.wording?.capitalOnly);
    const how = (word) => (names.has(word.toLowerCase()) ? "name" : capitalOnly.has(word.toLowerCase()) ? "capital" : "any");
    const out = [];
    const add = (word, as = how(word)) => {
      if (!inside(word, everyday)) out.push({ word, how: as });
    };
    for (const [term, w] of Object.entries(skin.words)) {
      const p = PLAIN.words[term];
      if (p && w.one.toLowerCase() === p.one.toLowerCase() && w.many.toLowerCase() === p.many.toLowerCase()) continue;
      if (inside(w.one, everyday) || inside(w.many, everyday)) continue;
      out.push({ word: w.one, how: how(w.one) }, { word: w.many, how: how(w.one) });
    }
    // rarityCount is how a count is written ("{n} {name}."), not a label.
    for (const [set, l] of Object.entries(skin.labels)) if (set !== "rarityCount") for (const s of strings(l)) add(s);
    for (const c of classes(skin)) add(c);
    for (const f of skin.wording?.fiction ?? []) add(f);
    add(skin.product);
    return out;
  };
  const finder = (words) => {
    const anyCase = words.filter((w) => w.how === "any").flatMap((w) => forms(w.word));
    const named = words.filter((w) => w.how !== "any").flatMap(({ word, how }) => {
      const f = forms(word);
      // "the System" mid-sentence is the name too, where "the system" is ordinary English.
      const mid = /^\S+ .*[A-Z]/.test(word) ? forms(word.charAt(0).toLowerCase() + word.slice(1)) : [];
      return [...f, ...(how === "name" ? f.map((x) => x.toUpperCase()) : []), ...mid];
    });
    const re = (list, flags) => (list.length ? new RegExp(`(?<![\\w])(${alternatives(list)})(?![\\w])`, flags) : null);
    const any = re(anyCase, "i");
    const asName = re(named, "");
    return (s) => any?.exec(s)?.[0] ?? asName?.exec(s)?.[0] ?? "";
  };
  const byId = new Map(SKINS.map((s) => [s.id, s]));
  /** A Skin, by its id or given whole. */
  const skinOf = (which) => {
    if (typeof which !== "string") return which;
    const skin = byId.get(which);
    if (!skin) throw new Error(`No registered Skin "${which}".`);
    return skin;
  };
  const foreign = new Map();
  const foreignTo = (which = null) => {
    const self = which === null ? null : skinOf(which);
    if (!foreign.has(self)) {
      const said = self ? says(self) : [];
      foreign.set(self, finder(SKINS.filter((s) => s !== self).flatMap(ownWords).filter((w) => !inside(w.word, said))));
    }
    return foreign.get(self);
  };
  // A Skin's name for the app, after its Skin's name in the same sentence ("Plain calls the app Leader's
  // Playbook."), quotes that Skin: the one own word another Skin's text may show.
  const quotes = SKINS.map((s) => ({
    re: new RegExp(`(?<![\\w])${escape(s.name)}(?![\\w])[^.!?\\n]*?(?<![\\w])${escape(s.product)}(?![\\w])`, "g"),
    product: s.product,
  }));
  const unquoted = (t) => quotes.reduce((x, { re, product }) => x.replace(re, (m) => m.slice(0, -product.length)), t);
  const shownIn = (which) => {
    const find = foreignTo(which);
    return (t) => find(unquoted(t));
  };
  return { foreignTo, shownIn, own: (which) => finder(ownWords(skinOf(which))), ids: SKINS.map((s) => s.id) };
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
