// Self-test for the wording check's area rules: a literal game word in a migrated area's UI string is flagged,
// the Skin's word (word(), fill()) is not, and the same literal outside the area is left to that area's own rules.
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

// Outside the area the area rules don't apply.
r = run({ "src/lib/elsewhere.ts": 'export const s = "Start the Raid";\n' });
ok(r.code === 0, `the Boss Rooms rules stay in their area (${r.out.trim()})`);

// The Party, Crawlers, Guilds, Loot boxes, handbook, features and release notes, and the leadership and
// Tactics files: a literal game word is flagged; fill()'s placeholders pass.
for (const [rel, text, word] of [
  ["src/pages/guilds.tsx", 'export const t = "Form a guild";\n', "guild"],
  ["src/components/strengths/loot-card.tsx", "export const X = () => <p>No loot yet</p>;\n", "loot"],
  ["src/lib/versions.ts", "export const t = (n: string) => `Duel prep for ${n}`;\n", "Duel"],
  ["src/lib/ingest/index.ts", 'export const t = "Add a crawler";\n', "crawler"],
  ["src/pages/tactics.tsx", 'export const t = "Plan a duel";\n', "duel"],
]) {
  r = run({ [rel]: text });
  ok(r.code === 1 && r.out.includes(`"${word}"`), `a literal "${word}" in ${rel} is flagged (${r.out.trim()})`);
}
r = run({
  "src/pages/guilds.tsx": 'import { fill } from "@/lib/skin";\nexport const t = fill("Form {guild:a}");\n',
  "src/lib/party-overview.ts": 'import { fill } from "@/lib/skin";\nexport const t = fill("{Duel prep:plain} for {Party:many} and {crawler:many,own} notes");\n',
});
ok(r.code === 0, `fill()'s placeholders pass (${r.out.trim()})`);

console.log(fails ? `wording self-test: ${fails} failure(s)` : "wording self-test ok");
process.exit(fails ? 1 : 0);
