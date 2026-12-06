// The Skin module at its interface: words for glossary terms (singular, plural,
// mid-sentence, with the plain word in parentheses), the label pairs, the look
// and the flourishes the Dungeon extras switch reads. Expected words are
// literals as the app writes them today, or come from GLOSSARY.md and
// src/index.css, never rebuilt the way the module builds them.
import fs from "node:fs";
import path from "node:path";
import { DUNGEON, ICONS, flourishesOf, word, type TermId } from "@/lib/skin";
import { ACHIEVEMENTS, DICE_LINES, QUIPS, useFun } from "@/lib/fun";
import { ALL_LINES } from "@/lib/loot-announcer";
import { BOSS_LINES } from "@/lib/boss-voice";
import { PATHS, pathName } from "@/lib/paths";
import { RAPPORT_LABEL } from "@/lib/flex";
import { STAGES, TEAMING, phaseName } from "@/lib/coaching";
import { ruleStack } from "@/lib/handbook-content";
import { DOMAIN_CLASS } from "@/lib/fun";
import { LOOT_KINDS, RARITIES } from "@/lib/loot";
import { DOMAINS } from "@/lib/roster";
import { done, ok } from "./lib/shapes";

const eq = (got: string, want: string, what: string) => ok(got === want, `${what}: got "${got}", want "${want}"`);

/* ---------- Words: singular, plural, with the plain word ---------- */

eq(word("duel", {}, DUNGEON), "Duel", "duel");
eq(word("duel", { many: true }, DUNGEON), "Duels", "duels");
eq(word("duel", { plain: true }, DUNGEON), "Duel (1:1)", "duel with plain");
eq(word("duel", { many: true, plain: true, lower: true }, DUNGEON), "duels (1:1s)", "duels with plain, mid-sentence");
eq(word("battle", { plain: true }, DUNGEON), "Battle (meeting)", "battle with plain");
eq(word("battle", { many: true, plain: true, lower: true }, DUNGEON), "battles (meetings)", "battles with plain, mid-sentence");
eq(word("lootBox", { many: true, plain: true }, DUNGEON), "Loot boxes (Gestalt's suggestions)", "loot boxes with plain");
eq(word("merge", { plain: true }, DUNGEON), "Merge (shared sequel)", "merge with plain");
eq(word("crawler", { many: true, lower: true }, DUNGEON), "crawlers", "crawlers mid-sentence");
eq(word("party", { many: true }, DUNGEON), "Parties", "parties");
eq(word("synergy", { many: true }, DUNGEON), "Synergies", "synergies");
eq(word("bossRoom", { many: true, lower: true }, DUNGEON), "Boss Rooms", "Boss Rooms keep their capitals mid-sentence");
eq(word("theSystem", { lower: true }, DUNGEON), "the System", "the System mid-sentence");
eq(word("manager", { plain: true }, DUNGEON), "Manager", "no parentheses when the plain word is the same word");
eq(word("principle", { many: true, plain: true, lower: true }, DUNGEON), "principles", "company-neutral terms stay as they are");
// Plain words the owner approved (GLOSSARY.md "Plain:" lines).
eq(word("party", { plain: true }, DUNGEON), "Party (org)", "party with plain: org, never team");
eq(word("crawler", { many: true, plain: true, lower: true }, DUNGEON), "crawlers (people)", "crawlers with plain, mid-sentence");
eq(word("quest", { plain: true }, DUNGEON), "Quest (growth goal)", "quest with plain");
eq(word("campaign", { many: true, plain: true }, DUNGEON), "Campaigns (90-day plans)", "campaigns with plain");
eq(word("bossRoom", { plain: true, lower: true }, DUNGEON), "Boss Room (work scenario)", "Boss Room with plain, mid-sentence");
eq(word("gestalt", { plain: true }, DUNGEON), "Gestalt", "Gestalt keeps its name in every Skin");

/* ---------- Every glossary term has a Dungeon word ---------- */

// GLOSSARY.md is the source: each "**Term**:" heading names one or more terms
// ("Vote 1, Vote 2"); a parenthesis is a plain word or a disambiguation.
const glossary = fs.readFileSync(path.resolve(process.cwd(), "../../GLOSSARY.md"), "utf8");
const headings = [...glossary.matchAll(/^\*\*(.+)\*\*:$/gm)].map((m) => m[1]!);
ok(headings.length > 90, `glossary headings read: ${headings.length}`);
const named = headings.flatMap((h) => h.replace(/\s*\([^)]*\)/g, "").split(/,\s*/));
const dungeonOnes = new Set(Object.values(DUNGEON.words).map((w) => w.one.toLowerCase()));
for (const t of named) ok(dungeonOnes.has(t.toLowerCase()), `glossary term "${t}" has a Dungeon word`);
const glossaryNames = new Set(named.map((t) => t.toLowerCase()));
for (const w of Object.values(DUNGEON.words)) ok(glossaryNames.has(w.one.toLowerCase()), `Dungeon word "${w.one}" is a glossary term`);

/* ---------- Every glossary entry has a Plain word, and the Skin gives it ---------- */

// Each entry carries "Plain: <word>" (one per term in a "Vote 1, Vote 2"
// heading, in the same order); a parenthesis there is the plural.
const termOf = new Map(Object.entries(DUNGEON.words).map(([id, w]) => [w.one.toLowerCase(), id as TermId]));
const entries = glossary.split(/^(?=\*\*.+\*\*:$)/m).slice(1);
eq(String(entries.length), String(headings.length), "glossary entries read");
for (const entry of entries) {
  const heading = entry.match(/^\*\*(.+)\*\*:$/m)![1]!;
  const plainLine = entry.match(/^Plain: (.+)$/m)?.[1];
  ok(plainLine !== undefined, `glossary entry "${heading}" has a Plain: line`);
  if (plainLine === undefined) continue;
  const terms = heading.replace(/\s*\([^)]*\)/g, "").split(/,\s*/);
  const plains = plainLine.replace(/\s*\([^)]*\)/g, "").split(/,\s*/);
  eq(String(plains.length), String(terms.length), `"${heading}" has one Plain word per term`);
  terms.forEach((t, i) => {
    const id = termOf.get(t.toLowerCase());
    if (!id || !plains[i]) return;
    const got = word(id, { plain: true }, DUNGEON).toLowerCase();
    const want = plains[i]!.toLowerCase() === t.toLowerCase() ? t.toLowerCase() : `${t} (${plains[i]})`.toLowerCase();
    eq(got, want, `the Skin's plain word for ${t}`);
  });
}

/* ---------- Label pairs: game word and plain word, read from the Skin ---------- */

// With no Skin named, words come from the Skin in use: Dungeon.
eq(word("duel", { plain: true }), "Duel (1:1)", "the Skin in use gives Dungeon's words");
// Circles of impact are the Company model's (tests/gen/company-model.ts), not the Skin's.
// Paths
eq(pathName(PATHS.find((p) => p.id === "guide")!), "Guide (explore people management)", "path name");
eq(PATHS.map((p) => p.game).join(", "), "Specialist, Leader, Guide, Crossroads", "path game words");
eq(PATHS.map((p) => p.label).join(", "), "Deepen senior-IC leadership, Expand informal leadership, Explore people management, Still deciding", "path plain words");
// Rapport
eq(`${RAPPORT_LABEL.complement.game} (${RAPPORT_LABEL.complement.label})`, "Complements (they bring what you don't)", "rapport pair");
eq(RAPPORT_LABEL.natural.game, "Natural allies", "rapport game word");
// Stages and Co-op phases
eq(STAGES.map((s) => s.label).join(", "), "Forming, Storming, Norming, Performing", "Party stages");
eq(phaseName("adapt"), "Stars and wishes (Adapt)", "Co-op phase name");
eq(TEAMING.map((t) => t.game).join(", "), "Session zero, Spotlight, Stars and wishes", "Co-op game words");
// Rule stack
eq(ruleStack().map((r) => `${r.game} (${r.original})`).join(", "), "The setting (Culture), Table rules (Values)", "rule stack pairs");
// Classes
eq(DOMAINS.map((d) => `${DOMAIN_CLASS[d]!.cls} (${d})`).join(", "), "Wizard (Strategic Thinking), Fighter (Executing), Cleric (Relationship Building), Bard (Influencing)", "class names");
// Loot labels
eq(LOOT_KINDS.map((k) => k.label).join(" | "), "Insight | Synergy | Tactic | Quest idea | Alliance idea | Duel (1:1) question | Recognition idea", "Loot kind labels");
eq(RARITIES.map((r) => r.label).join(", "), "Legendary, Gold, Silver, Bronze", "rarity labels");

/* ---------- Flourishes and the Dungeon extras switch ---------- */

const F = flourishesOf(DUNGEON, true);
ok(F !== null, "Dungeon has flourishes while Dungeon extras are on");
ok(flourishesOf(DUNGEON, false) === null, "no flourishes while Dungeon extras are off");
ok(flourishesOf({ ...DUNGEON, flourishes: undefined }, true) === null, "no flourishes in a Skin without them, switch or not");
eq(F?.achievements["first-crawler"].title ?? "", "Party Starter", "an achievement");
eq(F?.quips[1] ?? "", "Pro tip from your game guide: recognition is a free buff. Use it often.", "a quip");
eq(F?.dice[19] ?? "", "Natural 20! Critical success. Your next duel (1:1) goes perfectly.", "the d20's top face");
eq(F?.announcer.hook.bronze[0] ?? "", "HOLD YOUR CALLS!", "an announcer line");
eq(F?.boss.contested[2] ?? "", "A photo finish! This is a real tradeoff, not a typo. Debate responsibly.", "a Boss Room line");
// The extras switch and the System read them from the Skin.
eq(ACHIEVEMENTS["first-crawler"].title, "Party Starter", "the extras switch's achievement");
eq(QUIPS[1] ?? "", "Pro tip from your game guide: recognition is a free buff. Use it often.", "the extras switch's quip");
eq(DICE_LINES[19] ?? "", "Natural 20! Critical success. Your next duel (1:1) goes perfectly.", "the extras switch's d20");
eq(ALL_LINES.HOOK.bronze[0] ?? "", "HOLD YOUR CALLS!", "the System's Loot line");
eq(BOSS_LINES.contested[2] ?? "", "A photo finish! This is a real tradeoff, not a typo. Debate responsibly.", "the System's Boss Room line");
ok(useFun.getState().enabled, "Dungeon extras are on by default for a Skin with flourishes");
useFun.getState().achieve("first-crawler");
eq(useFun.getState().banners.map((b) => b.title).join(", "), "Party Starter", "an achievement shows its banner");

/* ---------- Look: colours, dark, the announcer's type style, icons ---------- */

const look = DUNGEON.look;
eq(look.scheme, "dark", "Dungeon is dark");
// The app's dark colour tokens, as src/index.css sets them under .dark.
const css = fs.readFileSync(path.resolve(process.cwd(), "../../src/index.css"), "utf8");
const darkBlock = css.match(/\n\.dark \{([^}]*)\}/)?.[1] ?? "";
const cssTokens = Object.fromEntries([...darkBlock.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
ok(Object.keys(cssTokens).length >= 30, `dark tokens read from index.css: ${Object.keys(cssTokens).length}`);
eq(Object.keys(look.tokens).sort().join(" "), Object.keys(cssTokens).sort().join(" "), "the Dungeon look sets every colour token");
for (const [k, v] of Object.entries(cssTokens)) eq(look.tokens[k as keyof typeof look.tokens] ?? "", v, `token --${k}`);
eq(look.tokens.primary, "oklch(.76 .15 70)", "the Dungeon's amber primary");
eq(`${look.announcer.font} ${look.announcer.caps}`, "mono true", "the System's type style: monospace capitals");
eq(Object.entries(look.icons).map(([k, v]) => `${k}=${v}`).join(" "), "party=Castle guilds=Flag crawlers=Shield alliances=Swords tactics=Crosshair encounters=Dices", "navigation icons");
ok(Object.values(look.icons).every((i) => (ICONS as readonly string[]).includes(i)), "every icon is from the allow-list");
const lucide = fs.readFileSync(path.resolve(process.cwd(), "../../node_modules/lucide-react/dist/lucide-react.d.ts"), "utf8");
for (const i of ICONS) ok(lucide.includes(`declare const ${i}:`), `allow-listed icon ${i} is a lucide-react icon`);

done("skin");
