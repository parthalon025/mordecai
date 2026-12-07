// Which Skin a suite runs on, and the dungeon words Plain must never show. Two ways a suite meets Plain:
// - one that calls `onCompanySkin()` runs on its company file's default Skin, as a new Manager's app does:
//   Dungeon under Microsoft's file, Plain under the test company's (prose, leadership-tools, tactics-plan, loot, party-overview,
//   crawler-sheet, manager-notes-view);
// - one with the line "// Runs under every Skin." also runs as "<suite>@plain", on Microsoft's file with
//   Plain in use from the start (run.sh, stub/skin.ts): the Boss Rooms suites, and prose and leadership-tools
//   (onCompanySkin then keeps Plain), so Microsoft's own text is checked in Plain's words too.
// Either way the Skin in use is read when asked (`UNDER_PLAIN()`), never fixed when this module loads.
// The dungeon words come from GLOSSARY.md (an independent source), read by tests/wording/game-words.mjs as
// the wording check and the e2e smoke read them, plus the Dungeon Skin's own labels and the company file's circle short names. Text that leaves the app (emails, downloads, Copilot briefs)
// is checked in every Skin: it stays in plain words, as it always has.
import fs from "node:fs";
import path from "node:path";
import { activeSkin, builtInSkin, runOnSkin } from "@/lib/skin";
import { DUNGEON_LABELS } from "@/lib/skins/dungeon";
import { DUNGEON_FLOURISHES } from "@/lib/skins/dungeon-flourishes";
import { PLAIN_LABELS } from "@/lib/skins/plain";
import { PLAIN_WORDS } from "@/lib/skins/plain-words";
import IN_EFFECT from "company-file-in-effect";
import { bookNameFinder, dungeonWordFinder } from "../../wording/game-words.mjs";

/** Puts the app on the default Skin of the company file in effect; for "<suite>@plain", on Plain whatever the file's default. */
export function onCompanySkin(): void {
  const id = process.env.GEN_SKIN === "plain" ? "plain" : (IN_EFFECT as unknown as { defaultSkin: string }).defaultSkin;
  const skin = builtInSkin(id);
  if (!skin) throw new Error(`The company file's default Skin "${id}" isn't built in.`);
  runOnSkin(skin);
}

export const UNDER_PLAIN = (): boolean => activeSkin().id === "plain";

/** A literal per Skin: the expected value in Dungeon's words and in Plain's. */
export const bySkin = <T,>(bySkinId: { dungeon: T; plain: T }): T => (UNDER_PLAIN() ? bySkinId.plain : bySkinId.dungeon);

const glossaryWord: (s: string) => string = dungeonWordFinder(fs.readFileSync(path.resolve(process.cwd(), "../../GLOSSARY.md"), "utf8"));

// The Dungeon Skin's labels and classes that no glossary term names ("Session zero", "Natural allies",
// "Wizard"), unless Plain says the same word somewhere; ordinary English among them only with its capital.
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const plainSays = [
  ...Object.values(PLAIN_WORDS).flatMap((x) => [x.one, x.many]),
  ...[PLAIN_LABELS.paths, PLAIN_LABELS.rapport, PLAIN_LABELS.teaming, PLAIN_LABELS.ruleStack].flatMap((r) => Object.values(r).flatMap((p) => [p.game, p.plain])),
  ...Object.values(PLAIN_LABELS.lootKinds),
  ...Object.values(PLAIN_LABELS.rarities),
];
const alsoPlain = (d: string) => plainSays.some((p) => new RegExp(`\\b${escape(d)}\\b`, "i").test(p));
const labels = [
  ...[DUNGEON_LABELS.paths, DUNGEON_LABELS.rapport, DUNGEON_LABELS.teaming, DUNGEON_LABELS.ruleStack].flatMap((r) => Object.values(r).map((p) => p.game)),
  ...Object.values(DUNGEON_LABELS.lootKinds),
  ...Object.values(DUNGEON_LABELS.rarities),
  ...Object.values(DUNGEON_FLOURISHES.classes).map((c) => c.cls),
].filter((d) => !alsoPlain(d));
const ORDINARY = /^(Guide|Leader|Treasure|Spotlight|The setting)$/;
const pattern = (list: string[], flags: string) => new RegExp(`\\b(${list.sort((x, y) => y.length - x.length).map(escape).join("|")})(?![\\w])`, flags);
const labelAnyCase = pattern(labels.filter((d) => !ORDINARY.test(d)), "i");
const labelNamed = pattern(labels.filter((d) => ORDINARY.test(d)), "");
const labelWord = (s: string) => labelAnyCase.exec(s)?.[0] ?? labelNamed.exec(s)?.[0] ?? "";

// The company file's own game words: its circles' short names ("Solo", "Assist"), where they differ from what the circle means.
const circles = (IN_EFFECT as unknown as { model: { circlesOfImpact?: { circles: { game: string; label: string }[] } } }).model.circlesOfImpact?.circles ?? [];
const shortNames = circles.filter((c) => c.game.toLowerCase() !== c.label.toLowerCase()).map((c) => c.game);
const circleWord = shortNames.length ? pattern(shortNames, "") : null;

/** The first dungeon word in a text: a glossary term's game word, the fiction's own words, a Dungeon label, or a circle's short name. */
const dungeonWord = (s: string): string => glossaryWord(s) || labelWord(s) || (circleWord?.exec(s)?.[0] ?? "");

/** The first dungeon word in this text whatever Skin is in use, or "" when there is none. */
export const anyDungeonWord = (s: string): string => dungeonWord(s);

/** The first name from the book the dungeon theme once nodded to, which no Skin may show, or "" when there is none. */
export const bookName: (s: string) => string = bookNameFinder();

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
