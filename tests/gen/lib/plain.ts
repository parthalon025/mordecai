// The test company's Skin is Plain (spec #6: Microsoft with Dungeon, the test company with Plain).
// A suite whose area speaks through the Skin calls plainUnderTestCompany() before it builds anything;
// from then on scan() fails any dungeon word in its output. Text that leaves the app (emails,
// downloads, Copilot briefs) is checked in every Skin: it stays in plain words, as it always has.
import { DUNGEON, PLAIN, activeSkin, runOnSkin } from "@/lib/skin";
import { UNDER_TEST_COMPANY } from "./company";

/** Runs the rest of the suite on Plain when it runs under the test company. */
export function plainUnderTestCompany(): void {
  if (UNDER_TEST_COMPANY) runOnSkin(PLAIN);
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Dungeon words are the Dungeon Skin's words that differ from Plain's, read from both word lists.
// Left out: words Plain itself uses ("Leader" in "Informal leader") and everyday English words a
// plain sentence uses in their ordinary sense.
const EVERYDAY = new Set(["level", "levels", "class", "classes", "path", "paths", "guide", "guides", "stage", "stages", "stretch", "stretches", "normal", "lead", "leads", "support", "supports", "merge", "merges", "reveal", "flex"]);
const plainText = Object.values(PLAIN.words).flatMap((w) => [w.one, w.many]).join(" | ").toLowerCase();
const words = Object.entries(DUNGEON.words)
  .filter(([id, w]) => w.one.toLowerCase() !== PLAIN.words[id as keyof typeof PLAIN.words].one.toLowerCase())
  .flatMap(([, w]) => [w.one, w.many])
  .filter((w) => !EVERYDAY.has(w.toLowerCase()) && !new RegExp(`\\b${escape(w.toLowerCase())}\\b`).test(plainText) && w !== "The System");
// The game layer's own words, besides the glossary terms.
const DUNGEON_WORD = new RegExp(`\\b(${[...new Set(words)].map(escape).sort((a, b) => b.length - a.length).join("|")}|dungeon|loot|Legendary)\\b|\\bthe System\\b`, "i");
const SYSTEM = /\b[Tt]he System\b/;

/** The first dungeon word in this text, or "" when it has none. */
export function dungeonWord(s: string): string {
  const m = DUNGEON_WORD.exec(s)?.[0] ?? "";
  if (/^the system$/i.test(m)) return SYSTEM.exec(s)?.[0] ?? "";
  return m;
}

/** On Plain (or for text that leaves the app, in any Skin): the first dungeon word in this text, else "". */
export function dungeonWords(s: string, leavesTheApp = false): string {
  return leavesTheApp || activeSkin().id === PLAIN.id ? dungeonWord(s) : "";
}

/** A literal per Skin: the expected value in Dungeon's words and in Plain's. */
export const inSkin = <T,>(bySkin: { dungeon: T; plain: T }): T => (activeSkin().id === PLAIN.id ? bySkin.plain : bySkin.dungeon);
