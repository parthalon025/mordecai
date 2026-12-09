// Self-test for the wording check: a Skin's own word (its game words, labels, fiction and product name, read from
// the Skin registry) in a UI string is flagged anywhere in src/ but that Skin's folder, the Skin's word (word(),
// fill()) is not, and a Skin added to the registry brings its own words with no other change.
//   node tests/wording/check.test.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const CHECK = path.join(path.dirname(fileURLToPath(import.meta.url)), "check.mjs");
let fails = 0;
const ok = (c, what) => { if (!c) { fails++; console.log("✗", what); } };

function run(files) {
  const root = fs.mkdtempSync(path.join(process.env.WORDING_TMP || os.tmpdir(), "wording-"));
  try {
    for (const [rel, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.writeFileSync(path.join(root, rel), text);
    }
    const r = spawnSync(process.execPath, [CHECK], { env: { ...process.env, WORDING_ROOT: root }, encoding: "utf8" });
    return { code: r.status, out: r.stdout + r.stderr };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

// A literal game word in a Boss Rooms screen or view model.
let r = run({ "src/components/boss/x.tsx": 'export const X = () => <p>Start the Raid with your party</p>;\n' });
ok(r.code === 1 && /src\/components\/boss\/x\.tsx:1 {2}"Raid"/.test(r.out), `a literal "Raid" in a Boss Rooms screen is flagged (${r.out.trim()})`);
r = run({ "src/lib/boss-session-view.ts": 'export const line = (n: number) => `${n} loadouts locked in`;\n' });
ok(r.code === 1 && /"loadouts"/.test(r.out), `a literal "loadouts" in a Boss Rooms view model is flagged (${r.out.trim()})`);
r = run({ "src/lib/raid-tree.ts": 'export const m = "Turn 2 counteractions go to the Merge only.";\n' });
ok(r.code === 1 && /"Merge"/.test(r.out), `a capitalised "Merge" is flagged (${r.out.trim()})`);
r = run({ "src/pages/boss-matchup.tsx": 'export const M = () => <h1>Matchup · private to you</h1>;\n' });
ok(r.code === 1 && /"Matchup"/.test(r.out), `a literal "Matchup" is flagged (${r.out.trim()})`);
r = run({ "src/components/boss/hub.tsx": 'export const LABEL = { raid: "Raid" };\n' });
ok(r.code === 1 && /"Raid"/.test(r.out), `a one-word label "Raid" is flagged (${r.out.trim()})`);

// The Skin's word, an id, a file name and plain English pass.
r = run({
  "src/components/boss/y.tsx": [
    'import { word } from "@/lib/skin";',
    'export const Y = () => <p>Start the {word("raid")} with your {word("party", { lower: true })}</p>;',
    'export const kind = "raid";',
    'export const merge = "the two lists merge into one";',
    "",
  ].join("\n"),
});
ok(r.code === 0, `the Skin's words, ids and ordinary words pass (${r.out.trim()})`);

// Every file in src: a literal game word is flagged wherever it is, any Skin's word whose plain word
// differs and the fiction's own words, capital-only words only with their capital; fill()'s placeholders pass.
for (const [rel, text, word] of [
  ["src/lib/elsewhere.ts", 'export const s = "Start the Raid";\n', "Raid"],
  ["src/pages/guilds.tsx", 'export const t = "Form a guild";\n', "guild"],
  ["src/components/strengths/loot-card.tsx", "export const X = () => <p>No loot yet</p>;\n", "loot"],
  ["src/lib/versions.ts", "export const t = (n: string) => `Duel prep for ${n}`;\n", "Duel"],
  ["src/lib/ingest/index.ts", 'export const t = "Add a crawler";\n', "crawler"],
  ["src/pages/tactics.tsx", 'export const t = "Plan a duel";\n', "duel"],
  ["src/pages/person.tsx", "export const X = () => <h3>Path (what they want next)</h3>;\n", "Path"],
  ["src/components/strengths/person-insights.tsx", "export const X = () => <dt>Flex:</dt>;\n", "Flex"],
  ["src/hooks/use-anything.ts", 'export const t = "a synergy between two themes";\n', "synergy"],
  ["src/lib/anything.ts", 'export const label = "Heroic";\n', "Heroic"],
  ["src/pages/handbook.tsx", "export const X = () => <h1>Player's handbook</h1>;\n", "Player's handbook"],
]) {
  r = run({ [rel]: text });
  ok(r.code === 1 && r.out.includes(`"${word}"`), `a literal "${word}" in ${rel} is flagged (${r.out.trim()})`);
}
r = run({
  "src/pages/guilds.tsx": 'import { fill } from "@/lib/skin";\nexport const t = fill("Form {guild:a}");\n',
  "src/lib/party-overview.ts": 'import { fill } from "@/lib/skin";\nexport const t = fill("{Duel prep:plain} for {Party:many} and {crawler:many,own} notes");\n',
});
ok(r.code === 0, `fill()'s placeholders pass (${r.out.trim()})`);
r = run({ "src/lib/anything.ts": 'export const s = ["the next level of detail", "a path forward", "can flex", "the two lists merge"];\n' });
ok(r.code === 0, `capital-only names in their ordinary sense pass (${r.out.trim()})`);

// A one-word lower-case string is an id, unless it's put on screen: in JSX, in a template's text, in a
// label attribute, or as the noun of a count.
for (const [text, word] of [
  ['export const X = ({ n }: { n: number }) => <p>{n} {n === 1 ? "crawler" : "crawlers"}</p>;', "crawler"],
  ['export const X = ({ n }: { n: number }) => <a aria-label={`Open, ${n} ${n === 1 ? "crawler" : "crawlers"}`}>x</a>;', "crawler"],
  ['import { plural as p } from "@/lib/text";\nexport const t = (n: number) => p(n, "raid");', "raid"],
]) {
  r = run({ "src/components/strengths/anything.tsx": `${text}\n` });
  ok(r.code === 1 && r.out.includes(`"${word}"`), `"${word}" put on screen is flagged (${r.out.trim()})`);
}
r = run({
  "src/lib/anything.ts": [
    'import { termCount } from "@/lib/skin";',
    'export const kind = (x: boolean) => (x ? "raid" : "room");',
    'export const ids = ["quest", "duel"];',
    "export const W = (t: string) => t;",
    'export const l = W("crawler");',
    "export const t = (n: number) => `${termCount(n, \"raid\")} left`;",
    "",
  ].join("\n"),
});
ok(r.code === 0, `ids pass (${r.out.trim()})`);

// A Skin's own folder is where its words live.
r = run({ "src/lib/skins/dungeon/index.ts": 'export const W = { raid: { one: "Raid", many: "Raids" }, loot: "Loot box", voice: "a dungeon voice" };\n' });
ok(r.code === 0, `the Dungeon Skin's folder holds its game words (${r.out.trim()})`);

// Microsoft's names and counts are flagged in every file: its Principle and Proficiency names (from Microsoft's
// company file), its optional parts and its counts.
for (const [text, word] of [
  ["Create clarity", "Create clarity"],
  ["Ask them to synthesize the complex", "synthesize the complex"],
  ["Point them to Microsoft CARES", "Microsoft CARES"],
  ["Model · Coach · Care this week", "Model · Coach · Care"],
  ["Prep for Connect season", "Connect season"],
  ["Sorted into Solo and Assist", "Solo"],
  ["Our nine practices", "nine practices"],
  ["Across three Principles", "three Principles"],
  ["Live One Microsoft", "One Microsoft"],
]) {
  r = run({ "src/components/strengths/anything.tsx": `export const X = () => <p>${text}</p>;\n` });
  ok(r.code === 1 && r.out.includes(`"${word}"`), `"${word}" is flagged (${r.out.trim()})`);
}
// The book's names (the product's name in the Dungeon Skin, Crawler, the System, the Bronze to Legendary grades, a
// safe room, the book itself) are the Dungeon Skin's own words like any other: its folder (src/lib/skins/dungeon/)
// may say them, every other file in src/ is flagged, the plain Skin's folder among them. So are its labels and classes.
for (const [rel, text] of [
  ["src/lib/skins/dungeon/index.ts", 'export const A = { product: "Mordecai" };\nexport const W = { crawler: { one: "Crawler", many: "Crawlers" }, theSystem: { one: "The System" } };\n'],
  ["src/lib/skins/dungeon/index.ts", 'export const r = { legendary: "Legendary", gold: "Gold", silver: "Silver", bronze: "Bronze" };\n'],
  ["src/lib/skins/dungeon/index.ts", 'export const t = { align: { game: "Session zero" } };\nexport const c = { cls: "Wizard" };\n'],
  ["src/lib/skins/dungeon/flourishes.ts", 'export const l = ["The System is TREMBLING!", "A GOLD BOX! {item}.", "Platinum Combo Box", "Celestial Pillow Box", "Mordecai here.", "The safe room is open."];\n'],
  ["src/lib/skins/dungeon/flourishes.ts", 'export const story = "A nod to Dungeon Crawler Carl and tabletop RPGs.";\n'],
]) {
  r = run({ [rel]: text });
  ok(r.code === 0, `the book's names in ${rel} pass (${r.out.trim()})`);
}
for (const [rel, text, word] of [
  ["src/components/app-shell.tsx", "export const X = () => <span>Mordecai</span>;\n", "Mordecai"],
  ["src/lib/anything.ts", 'export const t = "Mordecai couldn\'t reach SharePoint.";\n', "Mordecai"],
  ["src/lib/anything.ts", 'export const t = "Add a Crawler";\n', "Crawler"],
  ["src/lib/anything.ts", 'export const t = "The System is TREMBLING!";\n', "The System"],
  ["src/lib/anything.ts", 'export const t = "Ask the System";\n', "the System"],
  ["src/lib/anything.ts", 'export const r = { legendary: "Legendary" };\n', "Legendary"],
  ["src/lib/anything.ts", 'export const l = ["A GOLD BOX! {item}."];\n', "GOLD"],
  ["src/lib/anything.ts", 'export const l = ["A Bronze box"];\n', "Bronze"],
  ["src/lib/anything.ts", 'export const l = "A Platinum prize";\n', "Platinum"],
  ["src/lib/anything.ts", 'export const l = "Celestial Pillow Box";\n', "Celestial"],
  ["src/lib/anything.ts", 'export const l = "Head back to the safe room.";\n', "safe room"],
  ["src/components/strengths/site-footer.tsx", "export const X = () => <p>A nod to Dungeon Crawler Carl</p>;\n", "Dungeon"],
  ["src/lib/skins/plain/index.ts", 'export const P = { product: "Mordecai" };\n', "Mordecai"],
  ["src/lib/skins/plain-words.ts", 'export const W = { crawler: { one: "Crawler", many: "Crawlers" } };\n', "Crawler"],
  ["src/lib/skins/dungeon-old.ts", 'export const W = { crawler: { one: "Crawler", many: "Crawlers" } };\n', "Crawler"],
  ["src/lib/coaching.ts", 'export const t = { align: { game: "Session zero" } };\n', "Session zero"],
  ["src/lib/anything.ts", 'export const c = { cls: "Wizard" };\n', "Wizard"],
]) {
  r = run({ [rel]: text });
  ok(r.code === 1 && r.out.includes(`"${word}"`), `the Dungeon Skin's "${word}" in ${rel} is flagged (${r.out.trim()})`);
}
// The plain Skin's own name for the app is its own word too: only its folder says it.
r = run({ "src/lib/skins/plain/index.ts": 'export const P = { product: "Leader\'s Playbook" };\n' });
ok(r.code === 0, `the plain Skin's folder names its product (${r.out.trim()})`);
for (const rel of ["src/lib/versions.ts", "src/lib/skins/dungeon/index.ts"]) {
  r = run({ [rel]: 'export const t = "Plain calls the app Leader\'s Playbook.";\n' });
  ok(r.code === 1 && r.out.includes(`"Leader's Playbook"`), `the plain Skin's product name in ${rel} is flagged (${r.out.trim()})`);
}
// Its words and labels are everyday wording, never flagged.
r = run({ "src/lib/anything.ts": 'export const t = ["This week", "Growth", "Values", "Informal leader", "People manager", "Still deciding"];\n' });
ok(r.code === 0, `the plain Skin's words and labels pass anywhere (${r.out.trim()})`);

// A new Skin is one folder and one registry line, and the check needs nothing else: registered here (the scanned
// app's own registry, src/lib/skins/index.ts), its own words are flagged outside its folder and pass inside it,
// where another Skin's own words are flagged. "Keep" is its word only with its capital: "keep" is ordinary English.
const FORTRESS = {
  "src/lib/skins/index.ts": [
    'import { PLAIN, SKINS as BUILT_IN, START_SKIN } from "@/lib/skins";',
    'import { skin as fortress } from "./fortress";',
    "export const SKINS = [...BUILT_IN, fortress];",
    "export { PLAIN, START_SKIN };",
    "",
  ].join("\n"),
  "src/lib/skins/fortress/index.ts": [
    'import { PLAIN } from "@/lib/skins";',
    'export const skin = { ...PLAIN, id: "fortress", name: "Fortress", product: "Keepwright", words: { ...PLAIN.words, party: { one: "Keep", many: "Keeps" } }, wording: { fiction: ["moat"], capitalOnly: ["Keep"] } };',
    "",
  ].join("\n"),
};
r = run(FORTRESS);
ok(r.code === 0, `a new Skin's folder holds its own words (${r.out.trim()})`);
for (const [text, word] of [
  ['export const t = "Welcome to Keepwright";', "Keepwright"],
  ["export const X = () => <h1>Your Keep</h1>;", "Keep"],
  ['export const t = "Cross the moat";', "moat"],
]) {
  r = run({ ...FORTRESS, "src/lib/anything.tsx": `${text}\n` });
  ok(r.code === 1 && r.out.includes(`"${word}"`), `the new Skin's "${word}" outside its folder is flagged (${r.out.trim()})`);
}
r = run({ ...FORTRESS, "src/lib/anything.ts": 'export const t = "We keep every note.";\n' });
ok(r.code === 0, `its capital-only word in its ordinary sense passes (${r.out.trim()})`);
r = run({ ...FORTRESS, "src/lib/skins/fortress/lines.ts": 'export const l = "The Raid starts at the moat.";\n' });
ok(r.code === 1 && r.out.includes('"Raid"') && !r.out.includes('"moat"'), `another Skin's word in the new Skin's folder is flagged, its own isn't (${r.out.trim()})`);
r = run({ ...FORTRESS, "src/lib/anything.ts": 'export const start = builtInSkin("fortress");\n' });
ok(r.code === 1 && r.out.includes('"fortress"'), `the new Skin's id used as a Skin id outside its folder is flagged (${r.out.trim()})`);

// Code outside src/lib/skins/ names no Skin: it reaches the Skins through the registry and the plain words, never
// a Skin's folder, and uses no Skin's id as one. A Skin's folder holds its own id, and reaches no other Skin's folder.
for (const [text, what] of [
  ['import { skin } from "@/lib/skins/dungeon";', "@/lib/skins/dungeon"],
  ['import { DUNGEON_FLOURISHES } from "./skins/dungeon/flourishes";', "./skins/dungeon/flourishes"],
  ['export { skin } from "@/lib/skins/plain";', "@/lib/skins/plain"],
  // A Skin's id where one is used: passed to, compared with, given to or listed for a Skin.
  ['export const s = builtInSkin("plain");', '"plain"'],
  ['export const on = (skin: { id: string }) => skin.id === "dungeon";', '"dungeon"'],
  ['export const on = () => activeSkin().id !== "plain";', '"plain"'],
  ['export const saved = (settings: { skin?: string }) => settings.skin == "dungeon";', '"dungeon"'],
  ['export const pick = () => SKINS.find((s) => s.id === "dungeon");', '"dungeon"'],
  ['export const offers = (file: { allowedSkins: string[] }) => file.allowedSkins.includes("plain");', '"plain"'],
  ['export const file = { allowedSkins: ["dungeon"], defaultSkin: "plain" };', '"dungeon"'],
  ['export const file = { allowedSkins: [], defaultSkin: "plain" };', '"plain"'],
  ['export const settings = { skin: "dungeon" };', '"dungeon"'],
  ["export const start = (skinId = \"plain\") => skinId;", '"plain"'],
  ['export function set(s: { skin: string }) { s.skin = "dungeon"; }', '"dungeon"'],
  ['export const name = (skin: { id: string }) => { switch (skin.id) { case "plain": return 1; default: return 0; } };', '"plain"'],
  ['export const X = () => <SkinFrame skin="dungeon" />;', '"dungeon"'],
]) {
  r = run({ [text.includes("<") ? "src/lib/anything.tsx" : "src/lib/anything.ts"]: `${text}\n` });
  ok(r.code === 1 && r.out.includes(what), `${what} in \`${text}\` is flagged (${r.out.trim()})`);
}
r = run({ "src/lib/skins/dungeon/more.ts": 'import { skin } from "../plain";\nexport const s = skin;\n' });
ok(r.code === 1 && r.out.includes("../plain"), `a Skin's folder reaching another Skin's folder is flagged (${r.out.trim()})`);
// The registry is the one way in: no module outside it passes its members on, so every caller imports them from it.
for (const [rel, text, what] of [
  ["src/lib/skin.ts", 'import { PLAIN, SKINS } from "@/lib/skins";\nexport { PLAIN, SKINS };\n', "PLAIN"],
  ["src/lib/skin.ts", 'import { START_SKIN as START } from "./skins";\nexport { START as START_SKIN };\n', "START_SKIN"],
  ["src/lib/anything.ts", 'export { PLAIN } from "@/lib/skins";\n', "PLAIN"],
  ["src/lib/anything.ts", 'export * from "./skins/index";\n', "./skins/index"],
]) {
  r = run({ [rel]: text });
  ok(r.code === 1 && r.out.includes(what) && r.out.includes("re-export"), `a re-export of the registry's ${what} from ${rel} is flagged (${r.out.trim()})`);
}
r = run({
  "src/lib/anything.ts": [
    'import { PLAIN, SKINS } from "@/lib/skins";',
    'import { PLAIN_WORDS } from "@/lib/skins/plain-words";',
    'export type State = "plain" | "lit";',
    // The same strings where they aren't a Skin's id, with no waiver: a fill option, a node's state, a kind.
    'export const glossed = (opts: string[]) => opts.includes("plain");',
    'export const state = (lit: boolean): State => (lit ? "lit" : "plain");',
    'export const node = { state: "plain" as State, kind: "dungeon" };',
    'export const isPlain = (kind: string) => kind === "plain";',
    'export const word = (opts: { plain?: boolean }) => (opts.plain ? "plain" : "game");',
    "export const all = [PLAIN, SKINS, PLAIN_WORDS];",
    "",
  ].join("\n"),
  "src/lib/skins/dungeon/more.ts": 'import { PLAIN_WORDS } from "../plain-words";\nexport const id = "dungeon";\nexport const w = PLAIN_WORDS;\n',
});
ok(r.code === 0, `the registry, the plain words, a type, a marked string and a Skin's own id in its folder pass (${r.out.trim()})`);
// A wording-ok comment waives a book name like any other dungeon word (it's a reasoned exception, in the line above).
r = run({ "src/lib/anything.ts": '// wording-ok: contract text for Copilot\nexport const t = "Mordecai fills every placeholder.";\n' });
ok(r.code === 0, `wording-ok waives a book name like any dungeon word (${r.out.trim()})`);
// Saved ids, file names and format ids keep the book's names and pass.
r = run({
  "src/lib/anything.ts": [
    'export const ids = ["crawler", "legendary", "gold", "first-crawler"];',
    'export const file = "/Team Strengths Tracker/mordecai-rulebook.md";',
    'export const format = "mordecai.raid/1";',
    'export const key = "mordecai.fun";',
    'export const site = "https://contoso.sharepoint.com/sites/mordecai";',
    'export const agent = "Default_Gestalt_for_Mordecail_62f4d9";',
    'export const t = "the customer\'s billing system";',
    "",
  ].join("\n"),
});
ok(r.code === 0, `the book's names as saved ids, file names and format ids pass (${r.out.trim()})`);

// The Microsoft 365 platform every company runs on is not Microsoft's Company model.
r = run({
  "src/components/boss/forms.tsx": [
    "export const X = () => <p>Open in Microsoft 365 Copilot. Microsoft Forms didn't respond. Pick a Microsoft Form.</p>;",
    'export const Y = () => <p>From your organization chart in Microsoft Entra ID, or a Microsoft sensitivity label.</p>;',
    'export const url = "https://m365.cloud.microsoft/chat/";',
    "",
  ].join("\n"),
});
ok(r.code === 0, `Microsoft 365 product names and addresses pass (${r.out.trim()})`);

console.log(fails ? `wording self-test: ${fails} failure(s)` : "wording self-test ok");
process.exit(fails ? 1 : 0);
