// Which Skin a suite runs on, and the dungeon words Plain must never show. Two ways a suite meets Plain:
// - one that calls `onCompanySkin()` runs on its company file's default Skin, as a new Manager's app does:
//   Dungeon under Microsoft's file, Plain under the test company's (prose, leadership-tools, tactics-plan, loot, party-overview,
//   crawler-sheet, manager-notes-view);
// - one with the line "// Runs under every Skin." also runs as "<suite>@plain", on Microsoft's file with
//   Plain in use from the start (run.sh, stub/skin.ts): the Boss Rooms suites.
// Either way the Skin in use is read when asked (`UNDER_PLAIN()`), never fixed when this module loads.
// The dungeon words come from GLOSSARY.md (an independent source), read by tests/wording/game-words.mjs as
// the wording check and the e2e smoke read them. Text that leaves the app (emails, downloads, Copilot briefs)
// is checked in every Skin: it stays in plain words, as it always has.
import fs from "node:fs";
import path from "node:path";
import { activeSkin, builtInSkin, runOnSkin } from "@/lib/skin";
import IN_EFFECT from "company-file-in-effect";
import { dungeonWordFinder } from "../../wording/game-words.mjs";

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

const dungeonWord: (s: string) => string = dungeonWordFinder(fs.readFileSync(path.resolve(process.cwd(), "../../GLOSSARY.md"), "utf8"));

/** An id ("raid", "counter-1") is no word on screen. */
const isId = (s: string) => /^[a-z0-9:_-]+$/.test(s);

/**
 * Under Plain (or, for text that leaves the app, in any Skin), the first dungeon word in this text, or ""
 * when there is none. Ids hold none.
 */
export function dungeonWords(s: string, leavesTheApp = false): string {
  if ((!leavesTheApp && !UNDER_PLAIN()) || isId(s)) return "";
  return dungeonWord(s);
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
