// Live Raid at the session/tree seam: start check, the locked tree picks each reaction, ties, end early, Walk a path and the played path.
// Runs under every Skin.
import OWNER from "./lib/fixtures/example-raid-escalation-x1.0.json";
import { importRaid, lockTree, type RaidTree } from "@/lib/raid-tree";
import { chooseApproach, newSession, raidNext, raidStartCheck, startCounter, startMerge } from "@/lib/boss-session";
import { branchesNotTaken, pathMap, raidState, tieLine, walkPreview } from "@/lib/boss-session-view";
import { blankRoom } from "@/lib/boss-room";
import type { Room } from "@/lib/boss-types";
import { bySkin, leakedTexts } from "./lib/skin";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

const draft = importRaid(JSON.stringify(OWNER)).tree!;
const locked: RaidTree = lockTree(draft, []).tree!;
const room = (): Room => ({ ...blankRoom(), key: "room-x", type: "raid", title: draft.room.title });

/* ---------- Starting a Session checks the tree ---------- */
{
  const good = raidStartCheck([locked]);
  ok(good.problems.length === 0 && good.tree?.version === 1 && good.tree.locked, `a locked, valid tree starts: ${good.problems}`);
  const unlocked = raidStartCheck([locked, { ...locked, version: 2, locked: false }]);
  ok(unlocked.tree === null && /Lock/.test(unlocked.problems.join()), "the latest version must be locked");
  const none = raidStartCheck([]);
  ok(none.tree === null && none.problems.length === 1, "no tree yet: one problem");
}

/* ---------- The locked tree selects each reaction ---------- */
const start = (rerun = false) => {
  const r = room();
  const s = newSession({ room: r, tree: locked, group: { key: "", name: "Party", members: [] }, settings: { wantToLead: true, approachRound: true, managerVotes: false, excludeManager: true }, cursor: 0, sessionCount: 0, source: "forms", today: "2026-10-29" });
  const past = rerun ? [{ ...s, id: "older", date: "2026-07-01" }] : [];
  return { s, past };
};
{
  const { s, past } = start();
  ok(s.treeVersion === 1 && s.tree?.version === 1, "the Session records the tree version it plays");
  ok(raidNext(chooseApproach(s, "B", false)) === "reaction", "after the approach vote comes the reaction, never the Merge");
  const c1 = startCounter(chooseApproach(s, "B", false), false, "2026-10-29T10:00:00Z");
  const v1 = raidState(c1, past);
  ok(c1.currentMove === "counter-1" && v1.reaction?.inject === OWNER.reactions[1]!.normal, `approach B plays R2 Normal on the first run: ${v1.reaction?.inject.slice(0, 30)}`);
  ok(v1.options.map((o) => o.text).join("|") === OWNER.counteractions.filter((c) => c.afterReaction === "R2").map((c) => c.text).join("|"), "the counteraction vote offers R2's own four options");
  ok(c1.moves[0]!.reaction === "R2" && c1.moves[1]!.version === "normal", "the move records reaction and version");
  // Option B after R2 is C2I, which goes to T2B.
  const pick = chooseApproach(c1, "B", false);
  ok(raidNext(pick) === "turn2", "a Turn 1 option that goes to a Turn 2 reaction offers Turn 2");
  const c2 = startCounter(pick, false, "2026-10-29T10:20:00Z");
  ok(c2.currentMove === "counter-2" && raidState(c2, past).reaction?.inject === OWNER.reactions.find((r) => r.id === "T2B")!.normal, "Turn 2 plays T2B");
  ok(c2.moves[1]!.counteraction === "C2I", "the chosen counteraction is recorded");
  ok(raidNext(chooseApproach(c2, "A", false)) === "merge", "after Turn 2 only the Merge");
  // Option A after R2 is C2E, which goes to the Merge (ends early by design).
  ok(raidNext(chooseApproach(c1, "A", false)) === "merge", "a Turn 1 option that goes to the Merge ends there");
  ok(startCounter(chooseApproach(c1, "A", false), false) === chooseApproach(c1, "A", false) || startCounter(chooseApproach(c1, "A", false), false).currentMove === "counter-1", "no Turn 2 from an option that goes to the Merge");
}
{
  const { s, past } = start(true);
  const c1 = startCounter(chooseApproach(s, "A", false), true);
  ok(raidState(c1, past).rerun && raidState(c1, past).reaction?.inject === OWNER.reactions[0]!.heroic && c1.moves[1]!.version === "heroic", "reruns play Turn 1 Heroic");
  const c2 = startCounter(chooseApproach(c1, "A", false), true);
  ok(raidState(c2, past).reaction?.inject === OWNER.reactions.find((r) => r.id === "T2A")!.normal && c2.moves[2]!.version === "normal", "Turn 2 has one version, even on reruns");
}

/* ---------- End early only from a Turn 1 counteraction ---------- */
{
  const { s } = start();
  const a = chooseApproach(s, "C", false);
  ok(startMerge(a, true) === a, "no Merge straight from the approach vote");
  const c1 = startCounter(a, false);
  const pick = chooseApproach(c1, "B", false);
  const m = startMerge(pick, true);
  ok(m.currentMove === "merge" && m.endedEarly, "the manager may end after a Turn 1 counteraction");
  ok(m.moves.find((x) => x.id === "counter-1")?.counteraction === "C3I", "ending early still records the option chosen");
}

/* ---------- Ties at decision points ---------- */
{
  const { s } = start();
  const t = chooseApproach(s, "C", true, { A: 1, B: 1, C: 3, D: 3 });
  ok(t.moves[0]!.tieBreak && JSON.stringify(t.moves[0]!.split) === JSON.stringify({ A: 1, B: 1, C: 3, D: 3 }), "the tie split is recorded with the leader's pick");
  ok(tieLine({ leaders: ["C", "D"] }) === "Tie: the leader decides" && tieLine({ leaders: ["C"] }) === "", "the shared screen says only \"Tie: the leader decides\"");
  ok(!/@|Avery|[0-9]/.test(tieLine({ leaders: ["A", "B", "C"] })), "the tie line carries no names or counts");
  // No leading option means Vote 2 had no "Most like me" answer: the Manager decides, in the Skin's word for the Manager.
  const none = tieLine({ leaders: [] });
  ok(none === bySkin({ dungeon: "No \"Most like me\" answers: the manager decides", plain: "No \"Most like me\" answers: the manager decides" }), `no "Most like me" answers: the Manager decides (${none})`);
  ok(!/@|Avery|[0-9]/.test(none) && leakedTexts([none], "no-answers line").length === 0, "the no-answers line carries no names, no counts and no other Skin's word");
}

/* ---------- Played path lit, untaken branches faint ---------- */
{
  const { s } = start();
  let x = startCounter(chooseApproach(s, "B", false), false);
  x = startCounter(chooseApproach(x, "B", false), false);
  x = startMerge(chooseApproach(x, "D", false), false);
  const map = pathMap(x)!;
  ok(leakedTexts({ label: map.label, nodes: map.nodes.map((n) => n.label) }, "path map").length === 0, `no other Skin's word: ${leakedTexts({ label: map.label, nodes: map.nodes.map((n) => n.label) }, "path map").slice(0, 2)}`);
  const lit = map.nodes.filter((n) => n.lit).sort((a, b) => a.column - b.column).map((n) => n.id).join(",");
  ok(lit === "B,R2,C2I,T2B,T2BS,MERGE", `the played path lights B → R2 → C2I → T2B → T2BS → Merge: ${lit}`);
  ok(map.nodes.length === 4 + OWNER.reactions.length + OWNER.counteractions.length + 1, "every card is on the map; the rest are faint");
  ok(map.label === bySkin({ dungeon: "The path the party took", plain: "The path the org took" }) && map.nodes.every((n) => n.text.length > 0), "map nodes carry text");
  const nt = branchesNotTaken(x).map((b) => b.id).join(",");
  ok(nt === "R1,R3,T2A,T2C", `paths not taken list the reactions never played: ${nt}`);
  ok(pathMap({ ...x, tree: undefined }) === null, "no map without a tree");
}

/* ---------- Walk a path (private preview) ---------- */
{
  const steps = walkPreview(locked, { approach: "A", counter1: "C", counter2: "" }, false);
  ok(leakedTexts(steps.map((x) => x.label), "walk").length === 0, `no other Skin's word: ${leakedTexts(steps.map((x) => x.label), "walk").slice(0, 2)}`);
  ok(steps.map((x) => x.id).join(",") === "A,R1,C1R,MERGE", `walk A then option C ends early at the Merge: ${steps.map((x) => x.id)}`);
  ok(steps[1]!.label === bySkin({ dungeon: "Turn 1 reaction (Normal) · Email", plain: "Turn 1 reaction (Standard) · Email" }), `reaction steps name turn, version and source: ${steps[1]!.label}`);
  const heroic = walkPreview(locked, { approach: "D", counter1: "B", counter2: "A" }, true);
  ok(heroic.map((x) => x.id).join(",") === "D,R3,C3I,T2C,T2CE,MERGE" && new RegExp(bySkin({ dungeon: "Heroic", plain: "Harder" })).test(heroic[1]!.label) && new RegExp(bySkin({ dungeon: "Normal", plain: "Standard" })).test(heroic[3]!.label), "walk on a rerun shows Heroic on Turn 1 only");
  ok(walkPreview(locked, { approach: "B" }, false).length === 2, "walking stops where a choice is missing");
}

/* ---------- Every path through the owner's tree, played by the engine ---------- */
{
  let paths = 0;
  for (const rerun of [false, true])
    for (const a of ["A", "B", "C", "D"] as const)
      for (const o1 of ["A", "B", "C", "D"] as const)
        for (const o2 of ["A", "B", "C", "D"] as const) {
          const { s } = start(rerun);
          let x = startCounter(chooseApproach(s, a, false), rerun);
          x = chooseApproach(x, o1, false);
          const next = raidNext(x);
          if (next === "turn2") x = startMerge(chooseApproach(startCounter(x, rerun), o2, false), false);
          else x = startMerge(x, false);
          const walked = walkPreview(locked, { approach: a, counter1: o1, counter2: next === "turn2" ? o2 : "" }, rerun).map((w) => w.id);
          const lit = pathMap(x)!.nodes.filter((n) => n.lit).map((n) => n.id);
          ok(walked.at(-1) === "MERGE" && walked.length === lit.length && walked.every((id) => lit.includes(id)), `${a}/${o1}/${o2}: the played path matches the walk (${walked} vs ${lit})`);
          ok(x.moves.every((m) => m.type !== "counter" || (m.version === (rerun && m.id === "counter-1" ? "heroic" : "normal") && !!m.counteraction)), `${a}/${o1}/${o2}: versions and options recorded`);
          ok(x.endedEarly === (next !== "turn2"), `${a}/${o1}/${o2}: ended early only when the Merge followed Turn 1`);
          paths++;
        }
  ok(paths === 128, "every path played");
}

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
