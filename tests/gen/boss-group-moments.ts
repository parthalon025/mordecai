// Group moments on the shared screen (ticket 09): vote 1 spread, "What will this test next?", the move debrief and the
// "Paths not taken" walk. Nothing here carries a name.
// Runs under every Skin.
import OWNER from "./lib/fixtures/example-raid-escalation-x1.0.json";
import { importRaid, lockTree, type RaidTree } from "@/lib/raid-tree";
import { chooseApproach, goTo, newSession, raidNext, startCounter, startMerge } from "@/lib/boss-session";
import { moveDebrief, nextTestMoment, notTakenWalk, vote1Spread } from "@/lib/boss-session-view";
import { blankRoom } from "@/lib/boss-room";
import type { CountedLoadout, Room, Session } from "@/lib/boss-types";
import { done, ok, scan } from "./lib/shapes";
import { skinLiteral } from "./lib/skins";

const locked: RaidTree = lockTree(importRaid(JSON.stringify(OWNER)).tree!, []).tree!;
const room = (): Room => ({ ...blankRoom(), key: "room-x", type: "raid", title: locked.room.title });
const flags = (o: Partial<CountedLoadout["flags"]> = {}) => ({ guest: false, manager: false, panel: false, duplicate: false, late: false, changed: false, ...o });
const start = () => newSession({ room: room(), tree: locked, group: { key: "", name: "Party", members: [] }, settings: { wantToLead: true, approachRound: true, managerVotes: false, excludeManager: true }, cursor: 0, sessionCount: 0, source: "forms", today: "2026-10-29" });
const vote = (s: Session, picks: [string, string, string][], panel = 0): Session => {
  const w = s.windows.at(-1)!;
  return { ...s, loadouts: [...s.loadouts, ...picks.map((p, i) => ({ window: w.id, voter: `v${i}@x.com`, picks: p, want: null, most: null, least: null, ref: String(i), submitted: "2026-10-29T09:10:00Z", flags: flags({ panel: i < panel }) }))] };
};

/* ---------- Vote 1 spread (C1): every first read at once, no names ---------- */
{
  let s = goTo(start(), "vote1", "2026-10-29T09:00:00Z");
  ok(vote1Spread(s).votes === 0 && vote1Spread(s).domains.length === 0, "spread: empty before any vote");
  s = vote(s, [["Strategic", "Ideation", "Input"], ["Achiever", "Focus", "Empathy"], ["Achiever", "Focus", "Empathy"]], 1);
  s = goTo(s, "roundrobin", "2026-10-29T09:05:00Z");
  const sp = vote1Spread(s);
  scan(sp, "spread");
  ok(sp.votes === 2, `spread: panel votes stay out (${sp.votes})`);
  ok(sp.domains.map((d) => d.label).join("|") === "Executing 83%|Relationship Building 17%", `spread: domain shares, largest first: ${sp.domains.map((d) => d.label)}`);
  ok(sp.themes.map((t) => t.label).join("|") === "Achiever (2 picks)|Focus (2 picks)|Empathy (2 picks)", `spread: themes with pick counts: ${sp.themes.map((t) => t.label)}`);
  ok(!JSON.stringify(sp).includes("@"), "spread: no names");
}

/* ---------- "What will this test next?" before each reaction; debrief after each move ---------- */
{
  let s = goTo(start(), "vote1", "2026-10-29T09:00:00Z");
  ok(nextTestMoment(s, raidNext(s)) === null && moveDebrief(s) === null, "no moment while voting");
  s = { ...goTo(s, "revealed", "2026-10-29T09:20:00Z") };
  const a = chooseApproach(s, "B", false);
  const m = nextTestMoment(a, raidNext(a));
  ok(m?.heading === "What will this test next?" && m.domains.length === 4, "next-test moment before the Turn 1 reaction");
  scan(m, "next test");
  ok(moveDebrief(a)?.heading === "Debrief: the approach" && moveDebrief(a)!.prompts.length === 3, "debrief after the approach move");
  const c1 = startCounter(a, false, "2026-10-29T10:00:00Z");
  const r1 = chooseApproach(goTo(c1, "revealed", "2026-10-29T10:20:00Z"), "B", false);
  ok(moveDebrief(r1)?.heading === "Debrief: Turn 1", "debrief after Turn 1");
  ok((nextTestMoment(r1, raidNext(r1)) !== null) === (raidNext(r1) === "turn2"), "next-test moment only when a Turn 2 reaction can follow");
  const merged = startMerge(r1, false);
  ok(nextTestMoment(merged, raidNext(merged)) === null, "no next-test moment at the Merge");
  const single = { ...goTo(start(), "revealed"), room: { ...room(), type: "single" as const }, tree: undefined };
  ok(nextTestMoment(single, null) === null && moveDebrief(single) === null, "Single rooms have no moves");
  scan(moveDebrief(a), "debrief");
}

/* ---------- Paths not taken: a walk, one branch at a time ---------- */
{
  const a = chooseApproach(goTo(start(), "revealed"), "B", false);
  const c1 = startCounter(a, false, "2026-10-29T10:00:00Z");
  const walk = notTakenWalk(c1);
  scan(walk, "walk");
  ok(walk.length === locked.reactions.length - 1 && !walk.some((x) => x.id === "R2"), `walk: every reaction but the played R2 (${walk.length})`);
  const r1 = walk.find((x) => x.id === "R1")!;
  ok(r1.heading.startsWith("Turn 1 · ") && r1.text === locked.reactions.find((x) => x.id === "R1")!.normal, "walk: turn, source and the reaction text");
  ok(r1.options.join("|") === locked.counteractions.filter((c) => c.afterReaction === "R1").map((c) => c.text).join("|"), "walk: the four options the Party would have had");
  ok(walk.every((x, i) => x.position === `${skinLiteral({ dungeon: "Path", plain: "Branch" })} ${i + 1} of ${walk.length}`), "walk: position text");
  ok(notTakenWalk({ ...c1, tree: undefined }).length === 0, "walk: nothing without a tree");
}
done("boss-group-moments");
