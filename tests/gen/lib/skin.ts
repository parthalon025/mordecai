// Which Skin a suite runs on, and the words a Skin's text must never show. Two ways a suite meets the plain Skin:
// - one that calls `onCompanySkin()` runs on its company file's default Skin, as a new Manager's app does
//   (prose, leadership-tools, tactics-plan, loot, party-overview, crawler-sheet, manager-notes-view): the test
//   company's default is the plain Skin;
// - one with the line "// Runs under every Skin." also runs as "<suite>@plain", on Microsoft's file with
//   the plain Skin in use from the start (run.sh, stub/skin.ts): the Boss Rooms suites, and prose and leadership-tools
//   (onCompanySkin then keeps the plain Skin), so Microsoft's own text is checked in plain words too.
// Either way the Skin in use is read when asked (`activeSkin()`, `UNDER_PLAIN()`), never fixed when this module loads.
// A Skin's text never shows another registered Skin's own words (its game words, labels, fiction and product
// name), read from the Skin registry by tests/wording/game-words.mjs as the wording check and the e2e smoke read
// them; a Skin without game words also never shows the company file's circle short names. Text that leaves the
// app (emails, downloads, Copilot briefs) is read on the plain Skin, whatever Skin is in use.
import { activeSkin, builtInSkin, hasGameWords, runOnSkin, type Skin } from "@/lib/skin";
import { PLAIN, SKINS } from "@/lib/skins";
import IN_EFFECT from "company-file-in-effect";
import { skinWordFinder } from "../../wording/game-words.mjs";
import { eachString } from "./walk";

/** Puts the app on the default Skin of the company file in effect; for "<suite>@plain", on the plain Skin whatever the file's default. */
export function onCompanySkin(): void {
  if (process.env.GEN_SKIN === "plain") return runOnSkin(PLAIN);
  const id = (IN_EFFECT as unknown as { defaultSkin: string }).defaultSkin;
  const skin = builtInSkin(id);
  if (!skin) throw new Error(`The company file's default Skin "${id}" isn't built in.`);
  runOnSkin(skin);
}

/** True while the plain Skin (everyday words, no game layer) is in use. */
export const UNDER_PLAIN = (): boolean => activeSkin() === PLAIN;

/** The registered Skin with this id, for a suite's literal checks of one Skin's words; throws when there's none. */
export function skinById(id: string): Skin {
  const skin = builtInSkin(id);
  if (!skin) throw new Error(`No registered Skin "${id}".`);
  return skin;
}

/** A literal per Skin, by Skin id: the expected value in the Skin in use. Throws when the suite gives none for it. */
export function bySkin<T>(byId: Record<string, T>): T {
  const { id } = activeSkin();
  if (!(id in byId)) throw new Error(`No literal for the ${id} Skin (only ${Object.keys(byId).join(", ")}).`);
  return byId[id]!;
}

const SKIN_WORDS = skinWordFinder({ SKINS, PLAIN }) as {
  shownIn: (skin: Skin) => (s: string) => string;
  own: (skin: Skin) => (s: string) => string;
};

// The company file's own game words: its circles' short names ("Solo", "Assist"), where they differ from what the circle means.
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const circles = (IN_EFFECT as unknown as { model: { circlesOfImpact?: { circles: { game: string; label: string }[] } } }).model.circlesOfImpact?.circles ?? [];
const shortNames = circles.filter((c) => c.game.toLowerCase() !== c.label.toLowerCase()).map((c) => c.game);
const circleWord = shortNames.length ? new RegExp(`\\b(${shortNames.sort((x, y) => y.length - x.length).map(escape).join("|")})(?![\\w])`) : null;
// Stripped in any case: the rulebook lists them mid-sentence ("solo (individual impact); combo (…)").
const circleWords = circleWord ? new RegExp(circleWord.source, "gi") : null;

const leaks = new Map<Skin, (s: string) => string>();
/**
 * A finder for text shown in this Skin: the first word in a text that is another Skin's own (another Skin's
 * name for the app only where the sentence quotes that Skin), or, in a Skin without game words, a circle's
 * short name; "" when there is none. In a Skin with game words, the circles' short names are the company's
 * words, never another Skin's, even where one says the same word ("Combo").
 */
export function leakFinder(skin: Skin): (s: string) => string {
  if (!leaks.has(skin)) {
    const other = SKIN_WORDS.shownIn(skin);
    const finder = hasGameWords(skin)
      ? (s: string) => other(circleWords ? s.replace(circleWords, " ") : s)
      : (s: string) => other(s) || (circleWord?.exec(s)?.[0] ?? "");
    leaks.set(skin, finder);
  }
  return leaks.get(skin)!;
}

/** A finder for one Skin's own words (its game words, labels, fiction and product name): the first in a text, or "". */
export const ownWordsOf = (skin: Skin): ((s: string) => string) => SKIN_WORDS.own(skin);

/** An id ("raid", "counter-1") is no word on screen. */
const isId = (s: string) => /^[a-z0-9:_-]+$/.test(s);

/**
 * The first word in this text that the Skin in use must not show (`leakFinder`), or "" when there is none.
 * Text that leaves the app is read on the plain Skin, whatever Skin is in use. Ids hold none.
 */
export function leakedWord(s: string, leavesTheApp = false): string {
  if (isId(s)) return "";
  return leakFinder(leavesTheApp ? PLAIN : activeSkin())(s);
}

/** Every text in this output that holds a word the Skin in use must not show, as `where: "text"`. For outputs that scan()'s other rules don't fit. */
export function leakedTexts(o: unknown, where = ""): string[] {
  const found: string[] = [];
  eachString(o, (s, at) => { if (leakedWord(s)) found.push(`${at}: "${s}"`); }, where);
  return found;
}
