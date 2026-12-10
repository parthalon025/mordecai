// The Skin module at its interface: words for glossary terms (singular, plural,
// mid-sentence, with the plain word in parentheses), the label pairs, the look
// and the flourishes the Dungeon extras switch reads. Expected words are
// literals as the app writes them today, or come from GLOSSARY.md and
// src/index.css, never rebuilt the way the module builds them.
import fs from "node:fs";
import path from "node:path";
import { SKIN_ICONS } from "@/lib/skin-icons";
import { BADGE_KEYS, BADGE_NAMES, DIE_FACES, FIXED_BADGE_LABELS, ICON_SLOTS, activeSkin, builtInSkin, fill, flourishesOf, glossed, hasGameWords, onSkin, productName, runOnSkin, subscribeSkin, unknownPlaceholders, word, type Skin, type TermId } from "@/lib/skin";
import { readSkin } from "@/lib/skin-check";
import { PLAIN, SKINS, START_SKIN } from "@/lib/skins";
import { PLAIN_WORDS } from "@/lib/skins/plain-words";
import { ACHIEVEMENTS, DICE_LINES, QUIPS, extraLines, useFun } from "@/lib/fun";
import { thisWeek } from "@/lib/this-week";
import { ALL_LINES } from "@/lib/loot-announcer";
import { BOSS_LINES } from "@/lib/boss-voice";
import { PATHS, campaignName, isCampaignQuest, pathName } from "@/lib/paths";
import { RAPPORT_LABEL } from "@/lib/flex";
import { STAGES, TEAMING, phaseName } from "@/lib/coaching";
import { ruleStack } from "@/lib/handbook-content";
import { DOMAIN_CLASS } from "@/lib/fun";
import { KIND, LOOT_KINDS, RARITIES } from "@/lib/loot";
import { BAND_LABEL, DOMAINS } from "@/lib/roster";
import { naturalLabel } from "@/lib/ranks";
import { RELEASES } from "@/lib/versions";
import { leakFinder, skinById } from "./lib/skin";
import { done, ok } from "./lib/shapes";

const eq = (got: string, want: string, what: string) => ok(got === want, `${what}: got "${got}", want "${want}"`);
// The Dungeon Skin, for the literal checks of its words below.
const DUNGEON = skinById("dungeon");

/* ---------- The registry: every Skin the app has, and the roles two of them play ---------- */

// Read first, before anything switches: the app runs on the registry's start Skin until the company file says otherwise.
ok(activeSkin() === START_SKIN, `before the company file loads, the app is on the registry's start Skin (got ${activeSkin().id})`);
ok(SKINS.includes(START_SKIN), "the start Skin is a registered Skin");
ok(SKINS.includes(PLAIN), "the plain Skin (always allowed, and what text that leaves the app is read on) is registered");
ok(!hasGameWords(PLAIN), "the plain Skin's words are the plain words");
const ids = SKINS.map((s) => s.id);
ok(new Set(ids).size === ids.length, `every Skin has its own id (${ids.join(", ")})`);
ok(new Set(SKINS.map((s) => s.name)).size === SKINS.length, "and its own name");
for (const s of SKINS) ok(builtInSkin(s.id) === s, `builtInSkin finds ${s.id}`);
ok(builtInSkin("castle") === undefined, "builtInSkin finds no Skin the registry doesn't list");
// The built-in Skins this suite's literals are about: Dungeon, before Plain, and the app starts on Dungeon. A Skin
// added to the registry changes none of this: it is checked by conformance below, with no line here.
eq(ids.filter((id) => id === "dungeon" || id === "plain").join(", "), "dungeon, plain", "Dungeon and Plain are registered, in that order");
eq(`${START_SKIN.id} ${PLAIN.id}`, "dungeon plain", "the start Skin and the plain Skin");

/* ---------- Conformance: every registered Skin gives everything the app asks of a Skin ---------- */

// The one check every Skin goes through, built in or a company's own (src/lib/skin-check.ts, which readCompanyFile
// runs on a company file's Skins): what a Skin lacks or holds that it mustn't, in the sentences a Company admin reads.
const conformance = (skin: unknown) => {
  const read = readSkin(skin);
  return read.ok ? [] : read.problems;
};

for (const skin of SKINS) eq(conformance(skin).join("; "), "", `the ${skin.name} Skin conforms`);

// A new Skin is one folder and one registry line: one made here, registered nowhere, conforms, and every
// lookup answers in its words with nothing else changed.
const CASTLE: Skin = {
  id: "castle",
  name: "Castle",
  product: "Keepwright",
  words: { ...PLAIN.words, party: { one: "Keep", many: "Keeps" }, crawler: { one: "Squire", many: "Squires" } },
  labels: { ...PLAIN.labels, rarities: { legendary: "Crown", gold: "Banner", silver: "Shield", bronze: "Pennant" }, rarityCount: "{n} {name}." },
  look: { ...PLAIN.look, scheme: "dark", logo: "Castle", icons: { ...PLAIN.look.icons, party: "Castle" } },
};
eq(conformance(CASTLE).join("; "), "", "a new Skin conforms");
onSkin(CASTLE, () => {
  eq(fill("{Product} keeps every {crawler} in the {party}."), "Keepwright keeps every squire in the keep.", "a new Skin's words and product name fill prose");
  eq(word("party", { many: true, plain: true }), "Keeps (orgs)", "and its words carry their plain meaning");
  eq(productName(), "Keepwright", "and the product is called by its name");
  eq(RARITIES.map((r) => r.label).join(", "), "Crown, Banner, Shield, Pennant", "and its labels reach the lists taken from the Skin");
});
ok(flourishesOf(CASTLE, true) === null, "a new Skin without flourishes offers no extras");
// A Skin the registry doesn't list (a company's own) knows the quests its campaigns start while it's the Skin in use.
onSkin({ ...CASTLE, words: { ...CASTLE.words, campaign: { one: "Siege", many: "Sieges" } } }, () =>
  ok(isCampaignQuest("90-day siege: People manager"), "a quest from a campaign in a Skin the registry doesn't list is known"),
);
// Top 5 has one label, the Skin's word: the ranks module's natural label and the Top 5 band label follow a Skin that renames it.
onSkin({ ...CASTLE, words: { ...CASTLE.words, top5: { one: "Crown Five", many: "Crown Fives", proper: true } } }, () => {
  eq(naturalLabel(), "Crown Five", "the natural label says a Skin's own Top 5 word");
  eq(BAND_LABEL.top5, "Crown Five", "and so does the Top 5 band label");
});
eq(`${naturalLabel()} / ${BAND_LABEL.top5}`, "Top 5 / Top 5", "and they say Top 5 again once the read returns");
// Conformance catches what a Skin lacks.
const broken = {
  ...CASTLE,
  id: "Castle two",
  product: "",
  words: { ...CASTLE.words, party: undefined },
  look: { ...CASTLE.look, logo: "Dragon", icons: { ...CASTLE.look.icons, party: "Dragon" } },
  flourishes: { ...skinById("dungeon").flourishes!, quips: ["The {dragon} roars."] },
} as unknown as Skin;
eq(
  conformance(broken).join("\n"),
  [
    '"id" of the Skin "Castle" should be a lower-case id: letters, digits and hyphens, starting with a letter.',
    'The Skin "Castle" is missing "product".',
    'The Skin "Castle" is missing "words.party".',
    '"look.logo" of the Skin "Castle" isn\'t one of the icons a Skin may use: Castle, Flag, Shield, Swords, Crosshair, Dices, House, Users, User, Handshake, Target, Puzzle and Briefcase.',
    '"look.icons.party" of the Skin "Castle" isn\'t one of the icons a Skin may use: Castle, Flag, Shield, Swords, Crosshair, Dices, House, Users, User, Handshake, Target, Puzzle and Briefcase.',
    '"flourishes.quips[0]" of the Skin "Castle" has {dragon}, which isn\'t a placeholder a Skin fills in. A placeholder names a glossary term, such as {crawler} or {party}.',
  ].join("\n"),
  "a Skin that lacks a product name or a word, or names an icon off the allow-list or an unknown placeholder, doesn't conform: each problem in plain words",
);
eq(
  conformance({ ...CASTLE, look: { ...CASTLE.look, icons: { ...CASTLE.look.icons, party: "constructor" } } }).join("\n"),
  '"look.icons.party" of the Skin "Castle" isn\'t one of the icons a Skin may use: Castle, Flag, Shield, Swords, Crosshair, Dices, House, Users, User, Handshake, Target, Puzzle and Briefcase.',
  "an icon name the allow-list only inherits doesn't conform",
);
// Every part a screen reads: a label set, the look's scheme and type style, the flourishes' lists and the d20's faces.
{
  const flourishes = structuredClone(skinById("dungeon").flourishes!);
  flourishes.dice = flourishes.dice.slice(0, 3);
  flourishes.boss.vote = [];
  const { paths: _paths, ...labels } = CASTLE.labels;
  eq(
    conformance({ ...CASTLE, labels: { ...labels, rarityCount: "{name} boxes." }, look: { ...CASTLE.look, scheme: "dusk", announcer: { font: "serif", caps: "yes" } }, flourishes }).join("\n"),
    [
      'The Skin "Castle" is missing "labels.paths".',
      '"labels.rarityCount" of the Skin "Castle" doesn\'t say {n}, where the count goes.',
      '"look.scheme" of the Skin "Castle" should be "light" or "dark".',
      '"look.announcer.font" of the Skin "Castle" should be "mono" or "sans".',
      '"look.announcer.caps" of the Skin "Castle" should be true or false.',
      `"flourishes.dice" of the Skin "Castle" has 3 lines. It needs ${DIE_FACES}, one for each face of the die.`,
      '"flourishes.boss.vote" of the Skin "Castle" has no lines. Give it at least one.',
    ].join("\n"),
    "a Skin missing a label set, with a scheme or type style of its own, or with too few lines doesn't conform",
  );
}
// A count fills in only its own three: any other brace would show as written.
eq(
  conformance({ ...CASTLE, labels: { ...CASTLE.labels, rarityCount: "{n} {crawler} {name}." } }).join("\n"),
  '"labels.rarityCount" of the Skin "Castle" has {crawler}, which a count doesn\'t fill in. It can say {n}, {name} and {lower}.',
  "a count with a placeholder it doesn't fill in doesn't conform",
);
ok(!readSkin("castle").ok && (readSkin("castle") as { problems: string[] }).problems.join() === "The Skin should be a JSON object.", "a Skin that isn't an object doesn't conform");
eq(conformance({ ...CASTLE, name: "" }).join("\n"), 'The Skin is missing "name".', "a Skin with no name is named as the Skin");

/* ---------- Words: singular, plural, with the plain word ---------- */

eq(word("duel", {}, DUNGEON), "Duel", "duel");
eq(word("duel", { many: true }, DUNGEON), "Duels", "duels");
eq(word("duel", { plain: true }, DUNGEON), "Duel (1:1)", "duel with plain");
eq(word("duel", { many: true, plain: true, lower: true }, DUNGEON), "duels (1:1s)", "duels with plain, mid-sentence");
eq(word("battle", { plain: true }, DUNGEON), "Battle (meeting)", "battle with plain");
eq(word("battle", { many: true, plain: true, lower: true }, DUNGEON), "battles (meetings)", "battles with plain, mid-sentence");
eq(word("lootBox", { many: true, plain: true }, DUNGEON), "Loot boxes (Gestalt's suggestions)", "loot boxes with plain");
eq(word("merge", { plain: true }, DUNGEON), "Merge (shared sequel)", "merge with plain");
eq(word("crawler", { many: true, lower: true }, DUNGEON), "crawlers", "crawlers mid-sentence: the Dungeon's own word, not the book's");
eq(word("party", { many: true }, DUNGEON), "Parties", "parties");
eq(word("synergy", { many: true }, DUNGEON), "Synergies", "synergies");
eq(word("bossRoom", { many: true, lower: true }, DUNGEON), "Boss Rooms", "Boss Rooms keep their capitals mid-sentence");
eq(word("theSystem", { lower: true }, DUNGEON), "the System", "the announcer mid-sentence: the Dungeon's own name, not the book's");
eq(word("manager", { plain: true }, DUNGEON), "Manager", "no parentheses when the plain word is the same word");
eq(word("principle", { many: true, plain: true, lower: true }, DUNGEON), "principles", "company-neutral terms stay as they are");
// The extras switch's name: a term like any other, named by no Skin in its id.
eq(word("extras", {}, DUNGEON), "Dungeon extras", "the extras switch in Dungeon");
eq(word("extras", {}, PLAIN), "Fun extras", "the extras switch in Plain");
eq(onSkin(DUNGEON, () => fill("Turn off {Extras} for plain wording.")), "Turn off Dungeon extras for plain wording.", "the {Extras} placeholder");
// A company file written before the rename still reads: {DungeonExtras} is the old id of {Extras}.
eq(onSkin(DUNGEON, () => fill("Turn off {DungeonExtras} for plain wording.")), "Turn off Dungeon extras for plain wording.", "the renamed {DungeonExtras} placeholder still fills");
eq(unknownPlaceholders("Turn off {DungeonExtras}.").length, 0, "a company file using the renamed {DungeonExtras} is not rejected");
ok(!Object.keys(PLAIN_WORDS).some((id) => SKINS.some((s) => id.toLowerCase().includes(s.id))), "no term id names a Skin");
// Plain words the owner approved (GLOSSARY.md "Plain:" lines).
eq(word("party", { plain: true }, DUNGEON), "Party (org)", "party with plain: org, never team");
eq(word("crawler", { many: true, plain: true, lower: true }, DUNGEON), "crawlers (people)", "crawlers with plain, mid-sentence");
eq(word("quest", { plain: true }, DUNGEON), "Quest (growth goal)", "quest with plain");
eq(word("campaign", { many: true, plain: true }, DUNGEON), "Campaigns (90-day plans)", "campaigns with plain");
eq(word("bossRoom", { plain: true, lower: true }, DUNGEON), "Boss Room (work scenario)", "Boss Room with plain, mid-sentence");
eq(word("gestalt", { plain: true }, DUNGEON), "Gestalt", "Gestalt keeps its name in every Skin");

/* ---------- The product's name and the Dungeon's own names come from the Skin ---------- */

// The product's name is one Skin field. The Dungeon Skin keeps the book's names (the product's name, Crawler,
// the System, the Bronze to Legendary grades); the Plain Skin, the business-terms Skin, has its own name and none of them.
eq(DUNGEON.product, "Mordecai", "the product's name in the Dungeon Skin");
eq(PLAIN.product, "Leader's Playbook", "the product's name in Plain");
eq(fill("Open {product} once, so {product:own} rulebook updates.", DUNGEON), "Open Mordecai once, so Mordecai's rulebook updates.", "{product} fills in the product's name");
eq(fill("Open {product} once, so {product:own} rulebook updates.", PLAIN), "Open Leader's Playbook once, so Leader's Playbook's rulebook updates.", "{product} in Plain");
eq(fill("{Product} keeps it in {crawler:many,own} folder.", PLAIN), "Leader's Playbook keeps it in people's folder.", "{Product} starts a sentence");
eq(DUNGEON.voice ?? "", "a Dungeon Crawler Carl / D&D voice", "the Dungeon's voice, as Gestalt's rulebook names it");
eq(PLAIN.voice ?? "", "", "Plain has no voice to name");
eq(DUNGEON.labels.rarities.legendary + "|" + DUNGEON.labels.rarities.gold + "|" + DUNGEON.labels.rarities.silver + "|" + DUNGEON.labels.rarities.bronze, "Legendary|Gold|Silver|Bronze", "the Dungeon's grades");
// What a Skin's text never shows: another Skin's own words (tests/gen/lib/skin.ts reads them from the registry).
// In Plain, the Dungeon's words, labels and classes and the book's names, as written, in capitals or mid-sentence;
// never ordinary English that shares a word with them.
const inPlain = leakFinder(PLAIN);
const inDungeon = leakFinder(DUNGEON);
for (const [text, want] of [
  ["Every Crawler levels up.", "Crawler"],
  ["Ask your party.", "party"],
  ["Mordecai keeps it.", "Mordecai"],
  ["THE SYSTEM speaks.", "THE SYSTEM"],
  ["Ask the System.", "the System"],
  ["A Legendary box.", "Legendary"],
  ["Natural allies", "Natural allies"],
  ["Run session zero first.", "session zero"],
  ["Wizard (Strategic Thinking)", "Wizard"],
  ["Pick a Path.", "Path"],
  ["the system works", ""],
  ["a path forward", ""],
  ["at the next level", ""],
  ["Informal leader", ""],
  ["a gold medal", ""],
]) eq(inPlain(text), want, `Plain never shows "${want || "nothing here"}": ${text}`);
// The company file's circle short names are its game words: a Skin without game words never shows them.
eq(inPlain("Solo impact"), "Solo", "Plain never shows a circle's short name");
eq(inDungeon("Solo impact"), "", "a Skin with game words shows the company's too");
// A Skin's own words are its to show; another Skin's name for the app only where its text quotes that Skin.
eq(inDungeon("Every Crawler levels up."), "", "Dungeon shows its own words");
eq(inDungeon("Open Leader's Playbook."), "Leader's Playbook", "Dungeon never shows Plain's name for the app");
eq(inDungeon("Plain calls the app Leader's Playbook."), "", "unless it quotes Plain");
// A new Skin with game words is read the same way: the company file's circle short names are the company's to
// show, even one another Skin also says ("Combo"), and every registered Skin's own words are not its to show.
const inCastle = leakFinder(CASTLE);
eq(inCastle("Recognize Solo, Assist and Combo impact: solo (yours), combo (building on others' work)."), "", "a new Skin with game words shows the company's circle short names");
eq(inCastle("Every Crawler levels up in Mordecai."), "Crawler", "and never another Skin's own word");
eq(inCastle("Every Squire in the Keep."), "", "its own words are its to show");
// Flourishes name the Skin's words the way prose does: {theSystem} and {crawler} are filled in when they're read.
eq(flourishesOf(DUNGEON, true)?.achievements.konami.text ?? "", "The System noticed. It's… impressed?", "a flourish names the announcer in the Skin's word");
eq(flourishesOf(DUNGEON, true)?.achievements["first-crawler"].text ?? "", "You recruited your first crawler.", "a flourish names a crawler in the Skin's word");
eq(flourishesOf(DUNGEON, true)?.achievements["annoy-guide"].text ?? "", "Mordecai would like a word.", "a flourish names the product in the Skin's word");
eq(flourishesOf(DUNGEON, true)?.achievements["full-combo"].reward ?? "", "Platinum Combo Box", "the Dungeon's rewards keep their grades");
eq(flourishesOf(DUNGEON, true)?.achievements["night-shift"].reward ?? "", "Celestial Pillow Box", "and the top one is Celestial");
eq(flourishesOf(DUNGEON, true)?.lines.lateNight ?? "", "The safe room is open. Log off soon, crawler.", "the footer at night");
ok((flourishesOf(DUNGEON, true)?.lines.story ?? "").includes("Dungeon Crawler Carl and tabletop RPGs"), "the footer's story nods to the book and tabletop RPGs");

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

/* ---------- Prose written once: {term} placeholders the Skin fills in ---------- */

eq(fill("Learn one new skill and teach it back to the {party}.", DUNGEON), "Learn one new skill and teach it back to the party.", "a placeholder mid-sentence");
eq(fill("Learn one new skill and teach it back to the {party}.", PLAIN), "Learn one new skill and teach it back to the org.", "the same sentence in Plain");
eq(fill("{Crawler:many} with partial reports may carry more.", DUNGEON), "Crawlers with partial reports may carry more.", "a plural starting a sentence");
eq(fill("{Crawler:many} with partial reports may carry more.", PLAIN), "People with partial reports may carry more.", "a plural starting a sentence in Plain");
eq(fill("Protect time for {duel:many,plain} and {party} rituals.", DUNGEON), "Protect time for duels (1:1s) and party rituals.", "the plain word in parentheses");
eq(fill("Protect time for {duel:many,plain} and {party} rituals.", PLAIN), "Protect time for 1:1s and org rituals.", "Plain says its word once");
eq(fill("Form {alliance:a} with {crawler:a}.", DUNGEON), "Form an alliance with a crawler.", "an article that fits the Dungeon word");
eq(fill("Form {alliance:a} with {crawler:a}.", PLAIN), "Form a partnership with a person.", "an article that fits the Plain word");
eq(fill("Room for {flex:a}.", PLAIN), "Room for an adjustment.", "an before a vowel in Plain");
eq(fill("{Alliance:a} ends; {Party:a} goes on.", DUNGEON), "An alliance ends; A party goes on.", "a capitalised article starts a sentence");
eq(fill("{Alliance:a} ends; {Party:a} goes on.", PLAIN), "A partnership ends; An org goes on.", "a capitalised article in Plain");
eq(fill("Where {crawler:many,own} strengths combine; {party:own} rituals.", DUNGEON), "Where crawlers' strengths combine; party's rituals.", "own: the possessive of the Dungeon word");
eq(fill("Where {crawler:many,own} strengths combine; {party:own} rituals.", PLAIN), "Where people's strengths combine; org's rituals.", "own: the possessive of the Plain word");
eq(glossed("buff", word("buff", {}, DUNGEON), "at their best", DUNGEON), "Buff (at their best)", "a game word carries its gloss");
eq(glossed("buff", word("buff", {}, PLAIN), "at their best", PLAIN), "At its best", "a plain word needs no gloss");
eq(glossed("battle", fill("{Battle} kit", PLAIN), "meetings", PLAIN), "Meeting kit", "a plain label needs no gloss");
eq(fill("{BossRoom:many} and {lootBox:many}", DUNGEON), "Boss Rooms and loot boxes", "a capitalised id names the same term");
eq(fill("{Duel prep:plain} and {duel notes:plain}", DUNGEON), "Duel prep (1:1) and duel notes (1:1)", "words after the term come before the plain word");
eq(fill("{Duel prep:plain} and {duel notes:plain}", PLAIN), "1:1 prep and 1:1 notes", "words after the term in Plain");
eq(fill("{AdventureLog:a}, {raid:a} and {battle:many,plain}", DUNGEON), "An adventure log, a Raid and battles (meetings)", "an article, a proper word, a plural with its plain word");
eq(fill("{AdventureLog:a}, {raid:a} and {battle:many,plain}", PLAIN), "An activity log, a wargame and meetings", "the same in Plain");
eq(fill("No placeholders here.", PLAIN), "No placeholders here.", "text without placeholders is unchanged");
const who = "Ana {party}";
eq(fill`Ask each {crawler} about ${who}.`, "Ask each crawler about Ana {party}.", "as a tag, a value put in is never filled");
let unknown = "";
try {
  fill("{dragon}", DUNGEON);
} catch (e) {
  unknown = String(e);
}
ok(/dragon/.test(unknown), `an unknown term is an error, never shown (${unknown})`);

/* ---------- Plain: the plain word for every term, never in parentheses ---------- */

eq(PLAIN.name, "Plain", "Plain's name");
eq(word("party", {}, PLAIN), "Org", "Plain's Party");
eq(word("crawler", { many: true }, PLAIN), "People", "Plain's Crawlers");
eq(word("crawler", { many: true, plain: true, lower: true }, PLAIN), "people", "Plain never adds its own word in parentheses");
eq(word("duel", { plain: true }, PLAIN), "1:1", "Plain's Duel");
eq(word("quest", { many: true, lower: true }, PLAIN), "growth goals", "Plain's Quests mid-sentence");
eq(word("alliance", { many: true }, PLAIN), "Partnerships", "Plain's Alliances");
eq(word("encounters", {}, PLAIN), "Group exercises", "Plain's Encounters");
eq(word("lootBox", { many: true }, PLAIN), "Gestalt's suggestions", "Plain's Loot boxes");
eq(word("gestalt", {}, PLAIN), "Gestalt", "Gestalt keeps its name in Plain");
// Plain has no game layer: no flourishes, so Dungeon extras has nothing to switch.
ok(PLAIN.flourishes === undefined, "Plain has no flourishes");
ok(flourishesOf(PLAIN, true) === null, "Dungeon extras give nothing in Plain, switch or not");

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
eq(RARITIES.map((r) => r.label).join(", "), "Legendary, Gold, Silver, Bronze", "rarity labels: the Dungeon's own grades, not the book's");

/** This week's line about fresh Loot boxes, two of them the most important. */
const lootWeekLine = () => thisWeek([], [], [], {}, "2026-10-23", { loot: { fresh: 3, legendary: 2 } }).find((i) => i.kind === "loot")?.detail ?? "";

/* ---------- Flourishes and the Dungeon extras switch ---------- */

const F = flourishesOf(DUNGEON, true);
ok(F !== null, "Dungeon has flourishes while Dungeon extras are on");
ok(flourishesOf(DUNGEON, false) === null, "no flourishes while Dungeon extras are off");
ok(flourishesOf({ ...DUNGEON, flourishes: undefined }, true) === null, "no flourishes in a Skin without them, switch or not");
eq(F?.achievements["first-crawler"].title ?? "", "Party Starter", "an achievement");
eq(F?.quips[1] ?? "", "Pro tip from your game guide: recognition is a free buff. Use it often.", "a quip");
eq(F?.dice[DIE_FACES - 1] ?? "", "Natural 20! Critical success. Your next duel (1:1) goes perfectly.", "the d20's top face");
eq(F?.announcer.hook.bronze[0] ?? "", "HOLD YOUR CALLS!", "an announcer line");
eq(F?.boss.contested[2] ?? "", "A photo finish! This is a real tradeoff, not a typo. Debate responsibly.", "a Boss Room line");
// The one-off lines screens show only with Dungeon extras on, filled in with the Skin's words and the product's name.
eq(F?.lines.start ?? "", "Enter the dungeon", "the intake's last button");
eq(F?.lines.back ?? "", "Back to the dungeon", "What's new's close button");
eq(F?.lines.world ?? "", "the dungeon", "what the handbook calls the game layer");
eq(F?.lines.logoTitle ?? "", "Mordecai, your game guide", "the logo's title names the product");
eq(F?.lines.lootDrops ?? "", "Loot drops here and on each character sheet.", "where Loot boxes drop, in the Skin's words");
eq(F?.lines.announcer ?? "", "The dungeon's smug announcer. It introduces each loot box and comments on what you claim or toss. Turn off Dungeon extras for plain wording.", "the handbook's announcer entry");
// The extras switch and the System read them from the Skin.
eq(ACHIEVEMENTS["first-crawler"].title, "Party Starter", "the extras switch's achievement");
eq(QUIPS[1] ?? "", "Pro tip from your game guide: recognition is a free buff. Use it often.", "the extras switch's quip");
eq(DICE_LINES[DIE_FACES - 1] ?? "", "Natural 20! Critical success. Your next duel (1:1) goes perfectly.", "the extras switch's d20");
eq(ALL_LINES.HOOK.bronze[0] ?? "", "HOLD YOUR CALLS!", "the System's Loot line");
eq(BOSS_LINES.contested[2] ?? "", "A photo finish! This is a real tradeoff, not a typo. Debate responsibly.", "the System's Boss Room line");
ok(useFun.getState().enabled, "Dungeon extras are on by default for a Skin with flourishes");
useFun.getState().achieve("first-crawler");
eq(useFun.getState().banners.map((b) => b.title).join(", "), "Party Starter", "an achievement shows its banner");
eq(extraLines()?.quietWeek ?? "", "The dungeon is quiet… too quiet.", "the extras switch's one-off line");
useFun.getState().setEnabled(false);
ok(extraLines() === null, "no one-off lines while Dungeon extras are off");
useFun.getState().setEnabled(true);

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
eq(look.logo, "Swords", "the Dungeon's top bar logo: crossed swords");
eq(Object.entries(look.icons).map(([k, v]) => `${k}=${v}`).join(" "), "party=Castle guilds=Flag crawlers=Shield alliances=Swords tactics=Crosshair encounters=Dices", "navigation icons");
// Plain is light: the app's light colour tokens, as src/index.css sets them under :root.
const plain = PLAIN.look;
eq(plain.scheme, "light", "Plain is light");
const rootBlock = css.match(/\n:root \{([^}]*)\}/)?.[1] ?? "";
const lightTokens = Object.fromEntries([...rootBlock.matchAll(/--([\w-]+):\s*([^;]+);/g)].filter((m) => m[1] !== "radius").map((m) => [m[1]!, m[2]!.trim()]));
eq(Object.keys(plain.tokens).sort().join(" "), Object.keys(lightTokens).sort().join(" "), "the Plain look sets every colour token");
for (const [k, v] of Object.entries(lightTokens)) eq(plain.tokens[k as keyof typeof plain.tokens] ?? "", v, `Plain token --${k}`);
eq(`${plain.announcer.font} ${plain.announcer.caps}`, "sans false", "Plain's type style: ordinary type");
eq(plain.logo, "Briefcase", "Plain's top bar logo: a neutral business icon");
eq(Object.entries(plain.icons).map(([k, v]) => `${k}=${v}`).join(" "), "party=House guilds=Users crawlers=User alliances=Handshake tactics=Target encounters=Puzzle", "Plain's navigation icons");
const lucide = fs.readFileSync(path.resolve(process.cwd(), "../../node_modules/lucide-react/dist/lucide-react.d.ts"), "utf8");
// One allow-list: the names a Skin may give are the icons the navigation draws, each a lucide-react icon of that name.
eq(Object.keys(SKIN_ICONS).join(" "), "Castle Flag Shield Swords Crosshair Dices House Users User Handshake Target Puzzle Briefcase", "the icon allow-list");
for (const [name, icon] of Object.entries(SKIN_ICONS)) ok(lucide.includes(`declare const ${name}:`) && (typeof icon === "function" || typeof icon === "object"), `allow-listed icon ${name} is a lucide-react icon`);
for (const skin of SKINS) for (const slot of ICON_SLOTS) ok(!!SKIN_ICONS[skin.look.icons[slot]], `the ${skin.name} Skin's ${slot} icon draws`);
// The top bar logo is the Skin's too, from the same allow-list; a Skin that gives none doesn't conform.
for (const skin of SKINS) ok(!!SKIN_ICONS[skin.look.logo], `the ${skin.name} Skin's logo icon draws`);
{
  const { logo: _logo, ...noLogo } = CASTLE.look;
  eq(conformance({ ...CASTLE, look: noLogo }).join("\n"), 'The Skin "Castle" is missing "look.logo".', "a Skin with no logo icon doesn't conform");
}

/* ---------- Guild badge labels: the Skin names the badge icons it words, the saved ids stay ---------- */

// The picker's saved ids ("icon:flag") are the keys: they name the icon, never the Skin's word for it.
eq(BADGE_NAMES.join(" "), "flag shield crown castle", "the badge icons a Skin names, by their saved ids");
const badgeNames = (skin: Skin) => BADGE_NAMES.map((k) => `${k}=${skin.labels.badges[k]}`).join(" ");
eq(badgeNames(DUNGEON), "flag=Banner shield=Shield crown=Crown castle=Castle", "the Dungeon's badge names");
eq(badgeNames(PLAIN), "flag=Flag shield=Security crown=Award castle=Headquarters", "Plain's badge names: business ones");
// The picker's whole list is one list: every icon a Skin words and every icon with a fixed name, once each.
const fixedKeys = Object.keys(FIXED_BADGE_LABELS);
eq([...BADGE_KEYS].sort().join(" "), [...BADGE_NAMES, ...fixedKeys].sort().join(" "), "the picker lists every badge icon a Skin words and every one with a fixed name, once");
ok(new Set(BADGE_KEYS).size === BADGE_KEYS.length, "and no icon twice");
const pickerNames = (skin: Skin) => BADGE_KEYS.map((k) => (k in FIXED_BADGE_LABELS ? FIXED_BADGE_LABELS[k as keyof typeof FIXED_BADGE_LABELS] : skin.labels.badges[k as keyof Skin["labels"]["badges"]]));
for (const skin of SKINS) {
  const names = pickerNames(skin).map((n) => n.toLowerCase());
  ok(new Set(names).size === names.length, `the ${skin.name} Skin's picker names every icon differently, the ones it words and the fixed ones (accessible names of its radios)`);
}
{
  // A Skin gives all of them: the set, and each one, each named in words only and told apart.
  const { badges: _badges, ...labels } = CASTLE.labels;
  eq(conformance({ ...CASTLE, labels }).join("\n"), 'The Skin "Castle" is missing "labels.badges".', "a Skin with no badge names doesn't conform");
  const { crown: _crown, ...some } = CASTLE.labels.badges;
  eq(conformance({ ...CASTLE, labels: { ...CASTLE.labels, badges: some } }).join("\n"), 'The Skin "Castle" is missing "labels.badges.crown".', "nor one that leaves a badge unnamed");
  eq(
    conformance({ ...CASTLE, labels: { ...CASTLE.labels, badges: { ...CASTLE.labels.badges, castle: "{party}", crown: "a <b>" } } }).join("\n"),
    [
      `"labels.badges.crown" of the Skin "Castle" has markup in it. A Skin's text is words only: no links, markup or code.`,
      `"labels.badges.castle" of the Skin "Castle" has a placeholder. A Skin's words and labels are shown as they are, so they hold none.`,
    ].join("\n"),
    "nor one that names a badge with markup or a placeholder",
  );
  eq(
    conformance({ ...CASTLE, labels: { ...CASTLE.labels, badges: { ...CASTLE.labels.badges, shield: "Flag", castle: "flag" } } }).join("\n"),
    '"labels.badges" of the Skin "Castle" gives more than one badge the name "Flag". Give each badge its own name.',
    "nor one that gives two badges the same name, in any case",
  );
  // A badge named like one of the picker's fixed icons shows one choice twice in the picker (two radios, one accessible name).
  const clash = (badges: Record<string, string>) => conformance({ ...CASTLE, labels: { ...CASTLE.labels, badges: { ...CASTLE.labels.badges, ...badges } } }).join("\n");
  const clashes = (key: string, name: string) => `"labels.badges.${key}" of the Skin "Castle" is "${name}", which the picker already gives another icon. Give each badge its own name.`;
  eq(clash({ crown: "Trophy" }), clashes("crown", "Trophy"), "nor one that names a badge like a fixed icon (Trophy)");
  eq(clash({ flag: "star" }), clashes("flag", "star"), "in any case (star)");
  eq(clash({ shield: " Key " }), clashes("shield", "Key"), "and around a space (Key)");
  eq(clash({ castle: "Building", flag: "Org chart" }), [clashes("flag", "Org chart"), clashes("castle", "Building")].join("\n"), "and each one that does");
  eq(clash({ castle: "Stronghold" }), "", "a name no icon has is fine");
}

/* ---------- The Skin in use is read when it's needed, so a switch reaches every screen ---------- */

// The app starts on Dungeon; the Manager's choice is made the Skin in use with runOnSkin
// (company-store, from the settings file). Names other modules took from the Skin when they first
// loaded follow it, the same way names taken from the Company model follow the loaded company file.
let heard = 0;
const stop = subscribeSkin(() => heard++);

// Text that leaves the app (emails, Character sheet downloads, Copilot briefs) is read on Plain
// while the Manager stays on their Skin: nothing switches and nobody hears a switch.
eq(onSkin(PLAIN, () => `${fill("{Party}")}: ${PATHS.find((p) => p.id === "guide")!.game}`), "Org: People manager", "read on Plain, names that follow the Skin are Plain's");
eq(activeSkin().name, "Dungeon", "after reading on Plain, the Skin in use is still Dungeon");
eq(fill("{Party}"), "Party", "and Dungeon's words are back");
ok(heard === 0, `reading on another Skin isn't a switch (heard ${heard})`);
eq(campaignName({ many: true }), "90-day campaigns", "Dungeon's campaigns say how long they run");
runOnSkin(PLAIN);
eq(activeSkin().name, "Plain", "the Skin in use is now Plain");
eq(campaignName(), "90-day plan", "Plain's word already says how long, so it is said once");
ok(isCampaignQuest("90-day campaign: People manager") && isCampaignQuest("90-day plan: People manager") && !isCampaignQuest("Lead the review"), "a quest from a campaign is known whichever Skin saved it");
ok(heard === 1, `whoever shows the Skin hears the switch (heard ${heard})`);
eq(word("duel", { plain: true }), "1:1", "words with no Skin named are Plain's");
eq(word("party", { many: true, lower: true }), "orgs", "Plain's Parties mid-sentence");
eq(RARITIES.map((r) => r.label).join(", "), "Several people, Growth, This week, Good to know", "rarity labels follow the Skin");
eq(lootWeekLine(), "2 for several people. Claim what helps and toss the rest.", "This week counts the most important boxes in Plain's words");
eq(LOOT_KINDS.map((k) => k.label).join(" | "), "Insight | Theme pairing | Tactic | Growth goal idea | Partnership idea | 1:1 question | Recognition idea", "Loot kind labels follow the Skin");
eq(KIND.duel.label, "1:1 question", "one Loot kind's label follows the Skin");
eq(phaseName("adapt"), "Adapt", "a Co-op phase in Plain is one word, no parentheses");
eq(pathName(PATHS.find((p) => p.id === "guide")!), "People manager (explore people management)", "a Path's name follows the Skin");
eq(pathName(PATHS.find((p) => p.id === "crossroads")!), "Still deciding", "a Path whose two words are the same says it once");
eq(RAPPORT_LABEL.natural.game, "Natural fit", "rapport follows the Skin");
eq(ruleStack().map((r) => r.game).join(", "), "Culture, Values", "the rule stack follows the Skin");
eq(String(Object.keys(ACHIEVEMENTS).length + QUIPS.length + DICE_LINES.length + Object.keys(DOMAIN_CLASS).length), "0", "Plain has no achievements, quips, dice lines or classes");
ok(!useFun.getState().enabled, "Dungeon extras are off in a Skin without flourishes");
ok(extraLines() === null, "no one-off lines in a Skin without flourishes");
// Gestalt's rulebook in Plain is checked in tests/gen/rulebook.ts.
useFun.getState().achieve("first-guild");
useFun.getState().quip();
eq(useFun.getState().banners.map((b) => b.title).join(", "), "", "no banners in Plain, the old one included");

runOnSkin(DUNGEON);
ok(heard === 2, "switching back is heard too");
eq(word("duel", { plain: true }), "Duel (1:1)", "back on Dungeon, the words are Dungeon's");
eq(RARITIES.map((r) => r.label).join(", "), "Legendary, Gold, Silver, Bronze", "and so are the labels");
eq(lootWeekLine(), "2 Legendary. Claim what helps and toss the rest.", "This week counts the most important boxes in Dungeon's words");
ok(useFun.getState().enabled, "Dungeon extras come back on, as the switch was left");
eq(ACHIEVEMENTS["first-guild"]?.title ?? "", "Guild Master", "and the flourishes are Dungeon's");
stop();
runOnSkin(PLAIN);
ok(heard === 2, "once unsubscribed, a switch isn't heard");
runOnSkin(DUNGEON);

/* ---------- What's new: each Skin's own name for the app, and the Skin's own words ---------- */

// Read inside onSkin: RELEASES follows the Skin in use, so an entry taken from it is in that Skin's words.
const v190 = () => RELEASES.find((r) => r.version === "1.9.0")!;
const nameNote = (skin: typeof DUNGEON) => onSkin(skin, () => v190().items.find((i) => i.title === "A name for each Skin")?.text ?? "");
eq(
  nameNote(DUNGEON),
  "The app is called Mordecai in this Skin, which keeps its own names for the people you lead (crawlers), the announcer (the System) and the grades of your loot boxes (Bronze, Silver, Gold and Legendary). Plain calls the app Leader's Playbook. Your saved files, settings and ids are unchanged.",
  "What's new names the Dungeon's own words",
);
eq(
  nameNote(PLAIN),
  "The app is called Leader's Playbook in this Skin: in the top bar, the page title, What's new, your PDFs and Gestalt's rulebook. Your saved files, settings and ids are unchanged.",
  "What's new in Plain names no Dungeon word and no book name",
);
// A Skin in plain words that isn't Plain reads it about itself, never about Plain.
eq(
  nameNote({ ...PLAIN, id: "quiet", name: "Quiet", product: "Quietbook" }),
  "The app is called Quietbook in this Skin: in the top bar, the page title, What's new, your PDFs and Gestalt's rulebook. Your saved files, settings and ids are unchanged.",
  "What's new in another Skin in plain words names that Skin's product",
);
eq(onSkin(DUNGEON, () => `${v190().name}. ${v190().summary}`), "Plain's own name. Plain gives the app its own name: Leader's Playbook.", "1.9.0's name and summary");
ok(!inPlain(nameNote(PLAIN)) && !inPlain(onSkin(PLAIN, () => v190().summary + v190().name)), "the release's own words hold no other Skin's word in Plain");
ok(!inDungeon(nameNote(DUNGEON)) && !inDungeon(onSkin(DUNGEON, () => v190().summary + v190().name)), "and in Dungeon, Plain's name for the app only where it quotes Plain");
// 1.10.0, 1.11.0 and 1.12.0 name the app by the Skin's own product, and hold no other Skin's word in either Skin.
const releaseText = (skin: typeof DUNGEON, version: string) =>
  onSkin(skin, () => { const r = RELEASES.find((x) => x.version === version)!; return [r.name, r.summary, ...r.items.map((i) => `${i.title} ${i.text}`)].join(" "); });
for (const version of ["1.10.0", "1.11.0", "1.12.0"]) {
  ok(releaseText(PLAIN, version).includes("Leader's Playbook") && releaseText(DUNGEON, version).includes("Mordecai"), `${version} names the app by the Skin's own product`);
  ok(!inPlain(releaseText(PLAIN, version)) && !inDungeon(releaseText(DUNGEON, version)), `${version} holds no other Skin's word in either Skin`);
}
// Each of these follows the one before it in RELEASES, wherever the list now starts; a new release adds no line here.
const after = (version: string) => RELEASES[RELEASES.findIndex((r) => r.version === version) + 1]?.version;
ok(after("1.13.1") === "1.13.0" && after("1.13.0") === "1.12.0", "1.13.1 follows 1.13.0, which follows 1.12.0");
ok(!inPlain(releaseText(PLAIN, "1.13.0")) && !inDungeon(releaseText(DUNGEON, "1.13.0")), "1.13.0 holds no other Skin's word in either Skin");
ok(!inPlain(releaseText(PLAIN, "1.13.1")) && !inDungeon(releaseText(DUNGEON, "1.13.1")), "1.13.1 holds no other Skin's word in either Skin");
// Whatever the newest release is, it holds no other Skin's word in either Skin.
const newest = RELEASES[0]!.version;
ok(!inPlain(releaseText(PLAIN, newest)) && !inDungeon(releaseText(DUNGEON, newest)), `the newest release (${newest}) holds no other Skin's word in either Skin`);
eq(
  releaseText(PLAIN, "1.11.0"),
  "Your company's own Skins Your company can give Leader's Playbook Skins of its own, which you pick like any other. Company Skins A company file can carry its own Skins, in the same shape as the ones built into Leader's Playbook: a word for every term, the labels (with a name for each of the four icons the group badge picker leaves to a Skin), a look from the allowed colours and icons (the top bar's logo is one), and optional extras. Leader's Playbook checks each one whenever it reads the file and lists every problem in plain words: a file with a problem never replaces the last good copy, and a Skin with a problem is left out of the picker, so it never keeps your company's model from you. Once the company file allows one, it's in the Skin picker, and your choice of it is kept in your settings. A logo and badge names for each Skin Each Skin now chooses the icon beside the app's name in the top bar, and words four of the icons in the group badge picker in its own terms. Plain's top bar shows a briefcase and its four icons take business names. A company's own Skin needs both, or Leader's Playbook leaves it out of the Skin picker as out of date; the badge a group already has is unchanged.",
  "1.11.0 in Plain",
);
// Released history doesn't change: 1.8.0's note on the app's name, as it shipped.
const shipped = (skin: typeof DUNGEON) => onSkin(skin, () => RELEASES.find((r) => r.version === "1.8.0")!.items.find((i) => i.title === "A name of its own")?.text ?? "");
eq(
  shipped(DUNGEON),
  "The app has a name of its own: Mordecai. In this Skin, the people you lead are crawlers, the System announces your loot boxes, and each box is a Bronze, Silver, Gold or Legendary. Your saved files, settings and ids are unchanged.",
  "1.8.0's name note in Dungeon, as shipped",
);
eq(shipped(PLAIN), "The app has a name of its own: Leader's Playbook. Your saved files, settings and ids are unchanged.", "1.8.0's name note in Plain, as shipped");

done("skin");
