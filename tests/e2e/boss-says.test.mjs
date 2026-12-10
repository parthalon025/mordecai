// node tests/e2e/boss-says.test.mjs
// Pins the Boss Rooms table (specs/_boss.mjs): the Boss Rooms specs run on every registered Skin, and the table
// derived from a Skin's words says what the literal rows say for the Skins that have one, so a newly registered
// Skin's runs expect its own words with no row added.
import { loadSkins } from "../wording/skin-registry.mjs";
import { SAYS, derivedSays, says, skins } from "./specs/_boss.mjs";

const { SKINS, PLAIN } = await loadSkins();
let bad = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) bad++; };
// Two expectations agree when they look for the same text: equal strings, equal patterns, and functions that say the same for the same arguments.
const same = (a, b) =>
  typeof a === "function" ? typeof b === "function" && a(3, 8) === b(3, 8)
  : a instanceof RegExp ? b instanceof RegExp && a.source === b.source && a.flags === b.flags
  : a === b;

check("the Boss Rooms specs run on every registered Skin, in the registry's order", JSON.stringify(skins) === JSON.stringify(SKINS.map((s) => s.id)));
for (const [id, row] of Object.entries(SAYS)) {
  const skin = SKINS.find((s) => s.id === id);
  check(`the row for "${id}" is a registered Skin's`, !!skin);
  if (!skin) continue;
  const got = derivedSays(skin);
  const off = [...new Set([...Object.keys(row), ...Object.keys(got)])].filter((k) => !same(row[k], got[k]));
  check(`${skin.name}: the table derived from its words says what its row says${off.length ? ` (differs: ${off.join(", ")})` : ""}`, off.length === 0);
  check(`${skin.name}: says() gives its row`, says(id) === row);
}
const keys = Object.keys(derivedSays(PLAIN));
for (const s of SKINS) check(`${s.name}: says() gives every key`, keys.every((k) => says(s.id)?.[k] !== undefined));

// A Skin no row names: the table speaks its words, so registering it is all its runs need.
const quiet = {
  ...PLAIN,
  id: "quiet",
  name: "Quiet",
  words: { ...PLAIN.words, bossRoom: { one: "Drill", many: "Drills" }, loadout: { one: "Pick", many: "Picks" }, raid: { one: "Exercise", many: "Exercises" }, merge: { one: "Debrief", many: "Debriefs", proper: true } },
  labels: { ...PLAIN.labels, branch: "Route" },
};
const q = derivedSays(quiet);
check("a Skin no row names: its own words, glossed where they aren't the plain ones", [
  q.bossRooms === "Drills",
  q.bossRoomsTab === "Drills (scenario voting)",
  q.raidsTab === "Exercises (wargames)",
  q.battleKitTab === "Meeting kit",
  q.raid === "Exercise",
  q.noRaids === "No exercises in this pack yet.",
  q.addExample === "Add the example exercise",
  q.wholeParty(8) === "the whole org (8)",
  q.locked(2, 8) === "2 of 8 picks locked in",
  q.closeRaid === "Close the exercise",
  q.toMerge === "Go to the debrief phase",
  q.endOrMerge.test("End the exercise early: go to the Debrief"),
  q.mergeShared === "Debrief (shared sequel)",
  q.position === "Route",
  q.presentingRoom.test("Presenting mode is on for this drill"),
  q.duelPrep.test("1:1 prep"),
].every(Boolean));
process.exit(bad ? 1 : 0);
