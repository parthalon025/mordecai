// Which Skin a suite runs in, and what in a text belongs to the Dungeon Skin. Every suite runs on Dungeon;
// one with the line "// Runs under every Skin." also runs as "<suite>@plain" (run.sh, stub/skin.ts).
// The dungeon words come from the Skin word lists (an independent source for what Plain must never say):
// every Dungeon word that isn't also Plain's, plus the fiction's own words that no glossary term names.
import { DUNGEON_WORDS } from "@/lib/skins/dungeon";
import { PLAIN_WORDS } from "@/lib/skins/plain-words";

/** "dungeon" or "plain". */
export const SKIN: string = process.env.GEN_SKIN ?? "dungeon";
export const UNDER_PLAIN = SKIN === "plain";

/** A literal per Skin: the expected value in Dungeon and in Plain. */
export const skinLiteral = <T,>(bySkin: { dungeon: T; plain: T }): T => (UNDER_PLAIN ? bySkin.plain : bySkin.dungeon);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const plainWords = Object.values(PLAIN_WORDS).flatMap((w) => [w.one, w.many]);
/** A Dungeon word Plain also uses, whole ("Stretch" in "Stretch assignment"), says nothing about the Skin. */
const inPlain = (w: string) => plainWords.some((p) => new RegExp(`\\b${escape(w)}\\b`, "i").test(p));
/** Ordinary English that is a dungeon word only with its capitals, as a name ("the Merge", "Normal", "The System"). */
const ORDINARY = ["Normal", "Merge", "Merges", "Level", "Levels", "Class", "Classes", "Path", "Paths", "Guide", "Guides", "Flex", "Flexes", "The System"];
/** The fiction's own words, which no glossary term names: the boss a Boss Room is named for, loot, the dungeon. */
const FICTION = ["boss", "bosses", "dungeon", "dungeons", "loot", "vignette", "vignettes"];

const dungeon = [...new Set(Object.entries(DUNGEON_WORDS).flatMap(([id, w]) => [w.one, w.many].filter((d, i) => d.toLowerCase() !== [PLAIN_WORDS[id as keyof typeof PLAIN_WORDS].one, PLAIN_WORDS[id as keyof typeof PLAIN_WORDS].many][i]!.toLowerCase())))].filter((w) => !inPlain(w));
const anyCase = [...dungeon.filter((w) => !ORDINARY.includes(w)), ...FICTION].sort((a, b) => b.length - a.length);
const named = dungeon.filter((w) => ORDINARY.includes(w));
const ANY = new RegExp(`\\b(${anyCase.map(escape).join("|")})\\b`, "i");
const NAMED = new RegExp(`\\b(${named.map(escape).join("|")})\\b`);

/** In a Plain run, the first dungeon word in this text, or "" when there is none (always "" in a Dungeon run). */
export function dungeonWord(s: string): string {
  if (!UNDER_PLAIN) return "";
  return ANY.exec(s)?.[0] ?? NAMED.exec(s)?.[0] ?? "";
}

/**
 * In a Plain run, every text in this output that holds a dungeon word, as `where: "text"` (none in a Dungeon
 * run). Ids such as "raid" are no word on screen. For outputs that scan()'s other rules don't fit.
 */
export function dungeonTexts(o: unknown, where = ""): string[] {
  if (typeof o === "string") return !/^[a-z0-9:_-]+$/.test(o) && dungeonWord(o) ? [`${where}: "${o}"`] : [];
  if (Array.isArray(o)) return o.flatMap((x, i) => dungeonTexts(x, `${where}[${i}]`));
  if (o && typeof o === "object" && !(o instanceof Map) && !(o instanceof Set)) return Object.entries(o).flatMap(([k, v]) => dungeonTexts(v, `${where}.${k}`));
  return [];
}
