// Which Skin a suite runs on, and the dungeon words Plain must never show. Two ways a suite meets Plain:
// - one that calls `onCompanySkin()` runs on its company file's default Skin, as a new Manager's app does:
//   Dungeon under Microsoft's file, Plain under the test company's (prose, leadership-tools, tactics-plan, loot, party-overview,
//   crawler-sheet, manager-notes-view);
// - one with the line "// Runs under every Skin." also runs as "<suite>@plain", on Microsoft's file with
//   Plain in use from the start (run.sh, stub/skin.ts): the Boss Rooms suites.
// Either way the Skin in use is read when asked (`UNDER_PLAIN()`), never fixed when this module loads.
// The dungeon words come from GLOSSARY.md (an independent source): each term whose "Plain:" word is a
// different word, plus the fiction's own words that no glossary term names. Text that leaves the app (emails,
// downloads, Copilot briefs) is checked in every Skin: it stays in plain words, as it always has.
import fs from "node:fs";
import path from "node:path";
import { activeSkin, builtInSkin, runOnSkin } from "@/lib/skin";
import IN_EFFECT from "company-file-in-effect";

/** Puts the app on the default Skin of the company file in effect. */
export function onCompanySkin(): void {
  const id = (IN_EFFECT as unknown as { defaultSkin: string }).defaultSkin;
  const skin = builtInSkin(id);
  if (!skin) throw new Error(`The company file's default Skin "${id}" isn't built in.`);
  runOnSkin(skin);
}

export const UNDER_PLAIN = (): boolean => activeSkin().id === "plain";

/** A literal per Skin: the expected value in Dungeon's words and in Plain's. */
export const bySkin = <T,>(bySkinId: { dungeon: T; plain: T }): T => (UNDER_PLAIN() ? bySkinId.plain : bySkinId.dungeon);

// Dungeon words that are also ordinary English, used in their ordinary sense in plain prose ("a leader",
// "lead the way", "support", "reference"), or whole inside a Plain word ("Stretch assignment"). Plain keeps them.
const ORDINARY = new Set(["leader", "lead", "support", "reference", "stretch"]);
// Ordinary English that is a dungeon word only with its capital, as a name: "the Merge", "Normal",
// "The System", "the Guide path". "a merge", "the next level", "can flex" are plain English.
const CAPITAL_ONLY = new Set(["the system", "flex", "normal", "merge", "level", "class", "path", "guide"]);
/** The fiction's own words, which no glossary term names: the boss a Boss Room is named for, loot, the dungeon, a Legendary box. */
const FICTION = ["boss", "dungeon", "loot", "vignette", "Legendary"];

const glossary = fs.readFileSync(path.resolve(process.cwd(), "../../GLOSSARY.md"), "utf8");
const entries = [...glossary.matchAll(/^\*\*(.+)\*\*:\n[^\n]*\nPlain: ([^\n]+)$/gm)].map((m) => ({ terms: m[1]!, plain: m[2]! }));
if (entries.length < 90) throw new Error(`GLOSSARY.md entries read: ${entries.length}`);
const dungeon: string[] = [];
for (const { terms, plain } of entries) {
  const names = terms.replace(/\s*\([^)]*\)/g, "").split(/,\s*/);
  const plains = plain.replace(/\s*\([^)]*\)/g, "").split(/,\s*/);
  names.forEach((n, i) => {
    const p = (plains[i] ?? plains[0]!).toLowerCase();
    if (n.toLowerCase() !== p && !ORDINARY.has(n.toLowerCase())) dungeon.push(n);
  });
}
const forms = (w: string) => [w, `${w}s`, `${w}es`, w.replace(/y$/, "ies")];
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const capital = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
const byLength = (a: string, b: string) => b.length - a.length;
const anyCase = [...dungeon.filter((w) => !CAPITAL_ONLY.has(w.toLowerCase())), ...FICTION].flatMap(forms);
const named = dungeon.filter((w) => CAPITAL_ONLY.has(w.toLowerCase())).flatMap((w) => forms(capital(w)));
const DUNGEON = new RegExp(`\\b(${[...new Set(anyCase)].sort(byLength).map(escape).join("|")})\\b`, "i");
// "the System" mid-sentence is the name too; "the system" is ordinary English.
const DUNGEON_NAMED = new RegExp(`\\b(${[...new Set(named)].sort(byLength).map(escape).join("|")}|the System)\\b`);

/** An id ("raid", "counter-1") is no word on screen. */
const isId = (s: string) => /^[a-z0-9:_-]+$/.test(s);

/**
 * Under Plain (or, for text that leaves the app, in any Skin), the first dungeon word in this text, or ""
 * when there is none. Ids hold none.
 */
export function dungeonWords(s: string, leavesTheApp = false): string {
  if ((!leavesTheApp && !UNDER_PLAIN()) || isId(s)) return "";
  return DUNGEON.exec(s)?.[0] ?? DUNGEON_NAMED.exec(s)?.[0] ?? "";
}

/**
 * Under Plain, every text in this output that holds a dungeon word, as `where: "text"` (none under
 * Dungeon). For outputs that scan()'s other rules don't fit.
 */
export function dungeonTexts(o: unknown, where = ""): string[] {
  if (typeof o === "string") return dungeonWords(o) ? [`${where}: "${o}"`] : [];
  if (Array.isArray(o)) return o.flatMap((x, i) => dungeonTexts(x, `${where}[${i}]`));
  if (o && typeof o === "object" && !(o instanceof Map) && !(o instanceof Set)) return Object.entries(o).flatMap(([k, v]) => dungeonTexts(v, `${where}.${k}`));
  return [];
}
