// Which Skin a suite runs on, and the dungeon words Plain must never show. A suite that calls
// `onCompanySkin()` runs on its company file's default Skin, as a new Manager's app does: Dungeon
// under Microsoft's file, Plain under the test company's. The dungeon words come from GLOSSARY.md
// (an independent source): each term whose "Plain:" word is a different word, plus the game layer's
// own words ("dungeon", "loot", "Legendary"). Text that leaves the app (emails, downloads, Copilot
// briefs) is checked in every Skin: it stays in plain words, as it always has.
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

// Dungeon words that are also ordinary English, used in their ordinary sense in plain prose
// ("a leader", "a stretch", "the next level", "a guide"). Plain text keeps them.
const ORDINARY = new Set(["level", "class", "leader", "guide", "path", "stretch", "normal", "merge", "lead", "support", "reference"]);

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
// Only with their capital: "the system" and "can flex" are ordinary English.
const CAPITAL_ONLY = ["The System", "Flex"];
// The game layer's own words, besides the glossary terms.
const GAME = ["dungeon", "loot", "Legendary"];
const DUNGEON = new RegExp(`\\b(${[...dungeon.filter((w) => !CAPITAL_ONLY.includes(w)).flatMap(forms).map(escape), ...GAME].join("|")})\\b`, "i");
const DUNGEON_CAPITAL = /\b([Tt]he System|Flex(es)?)\b/;

/**
 * Under Plain (or, for text that leaves the app, in any Skin), the first dungeon word in this text,
 * or "" when there is none.
 */
export function dungeonWords(s: string, leavesTheApp = false): string {
  if (!leavesTheApp && !UNDER_PLAIN()) return "";
  return DUNGEON.exec(s)?.[0] ?? DUNGEON_CAPITAL.exec(s)?.[0] ?? "";
}
