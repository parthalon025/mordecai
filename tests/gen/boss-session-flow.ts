// Session flow at the view seam: what happens now at every step, for Single rooms, tree Raids and v1.5.0 plan Raids,
// with Presenting on and off. Expected values are literals from the spec, not recomputed.
// Runs under every Skin.
import OWNER from "./lib/fixtures/example-raid-escalation-x1.0.json";
import { sessionFlow, openSessionCount, sessionLinkLabel, anyRevealed, type FlowInput } from "@/lib/boss-session-view";
import { STARTER_ROOMS } from "@/lib/boss-content";
import { chooseApproach, goTo, newSession, openDebrief, startCounter, startMerge } from "@/lib/boss-session";
import { importRaid, lockTree, MERGE, type RaidTree } from "@/lib/raid-tree";
import { blankRoom } from "@/lib/boss-room";
import type { ApproachResult } from "@/lib/boss-engine";
import type { ApproachId, Room, Session, SessionStatus } from "@/lib/boss-types";
import { done, ok } from "./lib/shapes";
import { skinLiteral, dungeonTexts } from "./lib/skins";

const locked: RaidTree = lockTree(importRaid(JSON.stringify(OWNER)).tree!, []).tree!;
const settings = { wantToLead: true, approachRound: true, managerVotes: false, excludeManager: true };
const mk = (room: Room, tree?: RaidTree) => newSession({ room, tree, group: { key: "g", name: "The Q-Squad", members: ["a@x.com", "b@x.com"] }, settings, cursor: 0, sessionCount: 0, source: "forms", today: "2026-10-29" });
const single = mk(STARTER_ROOMS.find((r) => r.type === "single")!);
const legacyRoom = {
  ...blankRoom(), key: "room-old", type: "raid", title: "Old plan",
  raid: {
    map: { A: "r1", B: "r1", C: "r2", D: "r2" },
    reactions: [
      { id: "r1", likely: { inject: "Likely one.", source: "Client", presses: "Executing" }, dangerous: { inject: "Dangerous one.", source: "Client", presses: "Influencing" } },
      { id: "r2", likely: { inject: "Likely two.", source: "Boss", presses: "Relationship Building" }, dangerous: { inject: "Dangerous two.", source: "Boss", presses: "Strategic Thinking" } },
    ],
    counterOptions: ["A", "B", "C", "D"].map((id) => ({ id, text: `Counter ${id}.`, domain: "Executing" })),
    contingency: [{ id: "k1", kind: "speed-up", text: "Faster now." }],
    merge: "Everyone meets.",
    locked: true,
  },
} as unknown as Room;
const legacy = mk(legacyRoom);
const tree = mk({ ...blankRoom(), key: "room-x", type: "raid", title: "Escalation" }, locked);

const res = (leaders: ApproachId[]): ApproachResult => ({
  leaders,
  counts: { A: { most: leaders.includes("A") ? 2 : 0, least: 0 }, B: { most: leaders.includes("B") ? 2 : 0, least: 0 }, C: { most: leaders.includes("C") ? 2 : 0, least: 0 }, D: { most: 0, least: 0 } },
  contested: leaders.length > 1,
  votes: leaders.length * 2,
});
const input = (o: Partial<FlowInput> = {}): FlowInput => ({ sessions: [], approaches: res(["A"]), presenting: false, counted: true, link: "https://forms.office.com/x", members: 2, ...o });
const at = (s: Session, st: SessionStatus) => goTo(s, st, "2026-10-29T09:00:00Z");
const LIVE: SessionStatus[] = ["read", "vote1", "roundrobin", "discussion", "vote2", "revealed"];
const ALL: SessionStatus[] = ["draft", "panel", ...LIVE, "merge", "review", "closed"];


/** The words these checks expect, per Skin: literal, from the Skin word lists. */
const T = skinLiteral({
  dungeon: { vote1: "Vote 1", vote2: "Vote 2", room: "Boss Room", raid: "Raid", earlyEnd: "End the Raid early: go to the Merge", toMerge: "Go to the merge phase" },
  plain: { vote1: "First vote", vote2: "Second vote", room: "Work scenario", raid: "Wargame", earlyEnd: "End the wargame early: go to the shared sequel", toMerge: "Go to the shared sequel phase" },
});

/* ---------- Every step × Presenting × room kind ---------- */
for (const [kind, base] of [["single", single], ["legacy", legacy], ["tree", tree]] as const)
  for (const status of ALL)
    for (const presenting of [false, true]) {
      const s = at(base, status);
      const f = sessionFlow(s, input({ presenting }));
      const tag = `[${kind} ${status} presenting:${presenting}]`;
      ok(dungeonTexts({ kicker: f.kicker, steps: f.steps, stepLabel: f.stepLabel, actions: f.actions }, "flow").length === 0, `no dungeon word in Plain: ${dungeonTexts({ kicker: f.kicker, steps: f.steps, stepLabel: f.stepLabel, actions: f.actions }, "flow").slice(0, 2)}`);
      ok(f.step === status, `step${tag}`);
      ok(f.steps.filter((x) => x.current).length === (LIVE.includes(status) ? 1 : 0), `one current step on the bar${tag}`);
      ok(f.presentingOn === !["draft", "panel", "closed"].includes(status), `Presenting turns on during a live step${tag}`);
      ok(!!f.panels.draft === (status === "draft"), `draft panel${tag}`);
      ok(f.panels.panelVote === (status === "panel"), `panel vote panel${tag}`);
      ok(!!f.panels.merge === (status === "merge"), `merge panel${tag}`);
      ok(f.panels.review === (status === "review"), `review panel${tag}`);
      ok(f.panels.vote === (status === "vote1" || status === "vote2"), `vote panel${tag}`);
      ok((f.panels.scenario?.big ?? null) === (status === "read" ? true : ["roundrobin", "discussion"].includes(status) ? false : null), `scenario before the step${tag}`);
      ok(f.panels.roundRobin === (status === "roundrobin") && f.panels.discussion === (status === "discussion"), `round robin and discussion${tag}`);
      ok((f.panels.reveal !== null) === (status === "revealed"), `reveal${tag}`);
      ok(f.panels.controls === !["review", "closed"].includes(status), `controls${tag}`);
      ok(f.actions.delete === !["review", "closed"].includes(status), `Delete is offered until the review${tag}`);
      ok(f.panels.closed === (status === "closed") && f.panels.partyRead === (status === "closed"), `closed record${tag}`);
      ok(f.panels.walkPath === (kind === "tree" && !["closed", "review", "draft"].includes(status)), `Walk a path, Raid trees only${tag}`);
      ok(f.panels.contingency === (kind !== "single" && !["draft", "review", "closed"].includes(status)), `contingency${tag}`);
      ok(f.actions.checkNow === (status === "vote1" || status === "vote2"), `Check now${tag}`);
      ok(f.actions.reveal === (status === "vote2"), `Close voting and reveal${tag}`);
      ok(f.actions.matchup === (status === "revealed"), `matchup${tag}`);
      ok(f.clock === (status !== "closed" && s.stepSeconds > 0), `step clock${tag}`);
      ok(JSON.stringify(f.private) === JSON.stringify(f.panels.walkPath ? ["Walk a path", "Who voted and held responses", "Why text and reason tags"] : ["Who voted and held responses", "Why text and reason tags"]), `private sections${tag}`);
      ok(f.hidden.length === (presenting ? f.private.length + (status === "revealed" ? 1 : 0) : 0), `Presenting hides the private sections${tag}`);
    }

/* ---------- Advance labels, in order ---------- */
{
  const want: [SessionStatus, string, SessionStatus][] = [
    ["read", `Open ${T.vote1.toLowerCase()}`, "vote1"],
    ["vote1", `Close ${T.vote1.toLowerCase()}: round robin`, "roundrobin"],
    ["roundrobin", "Discussion", "discussion"],
    ["discussion", `Open ${T.vote2.toLowerCase()}`, "vote2"],
  ];
  for (const [from, label, to] of want) {
    const a = sessionFlow(at(single, from), input()).actions.advance;
    ok(a?.label === label && a.to === to, `advance from ${from}: ${a?.label}`);
  }
  for (const st of ["draft", "panel", "vote2", "revealed", "merge", "review", "closed"] as SessionStatus[]) ok(sessionFlow(at(single, st), input()).actions.advance === null, `no advance at ${st}`);
  ok(sessionFlow(at(single, "vote2"), input()).nextStep === "revealed" && sessionFlow(at(single, "revealed"), input()).nextStep === null, "the clock's skip goes to the reveal, then nowhere");
  ok(sessionFlow(single, input()).nextStep === "read", "draft skips to the read");
}

/* ---------- Labels ---------- */
{
  ok(sessionFlow(single, input()).kicker.startsWith(`${T.room} · `) && !sessionFlow(single, input()).kicker.includes(T.raid) && sessionFlow(single, input()).kicker.endsWith(" · The Q-Squad"), "Single kicker");
  ok(sessionFlow(tree, input()).kicker.startsWith(`${T.room} · ${T.raid} · `), "Raid kicker");
  const bar = sessionFlow(at(single, "discussion"), input()).steps;
  ok(bar.map((x) => x.label).join("|") === `Read|${T.vote1}|Round robin|Discussion|${T.vote2}|Reveal`, "step bar labels");
  ok(bar.map((x) => (x.current ? "c" : x.done ? "d" : "t")).join("") === "dddctt", "step bar state");
  ok(sessionFlow(at(single, "vote1"), input()).stepLabel === T.vote1 && sessionFlow(single, input()).stepLabel === "Step", "clock label");
}

/* ---------- Draft: start and the panel vote ---------- */
{
  const d = sessionFlow(single, input({ link: "" })).panels.draft!;
  ok(d.canStart === false, "no vote link, no start");
  ok(sessionFlow(single, input()).panels.draft!.canStart, "a vote link starts");
}

/* ---------- Single reveal: countdown, then the result; the manager picks; close the session ---------- */
{
  const s = at(single, "revealed");
  ok(sessionFlow(s, input({ counted: false })).panels.reveal === "countdown", "countdown first");
  const f = sessionFlow(s, input());
  ok(f.panels.reveal === "result" && f.chooseInReveal, "result; the manager picks on the reveal");
  ok(f.actions.closeSession && f.actions.tie === null && f.actions.releaseReaction === null && f.actions.merge === null && f.actions.playTurn2 === null, "Single: close, no Raid controls");
  ok(f.panels.moveMoments === null && !f.panels.underPressure && f.panels.inject === null, "Single: no Raid moments");
}

/* ---------- Raid tree: release, ties, Turn 2 once, end early after Turn 1 only ---------- */
{
  const s = at(tree, "revealed");
  const f = sessionFlow(s, input());
  ok(!f.chooseInReveal && !f.actions.closeSession, "Raid: the leader picks in the controls; no close mid-Raid");
  ok(f.actions.releaseReaction?.disabled === false && f.actions.merge === null && f.actions.playTurn2 === null, "approach revealed: release the reaction");
  ok(f.panels.moveMoments?.debrief?.heading === "Debrief: the approach" && f.panels.moveMoments.next?.heading === "What will this test next?", "approach debrief and next-test moment");
  ok(sessionFlow(s, input({ counted: false })).panels.moveMoments === null, "moments wait for the countdown");
  ok(f.actions.tie?.line === "", "no tie, no tie line");

  const tied = sessionFlow(s, input({ approaches: res(["A", "B"]) }));
  ok(tied.actions.tie?.line === "Tie: the leader decides" && tied.chosen === null, "a tie: the leader decides");
  ok(tied.actions.releaseReaction?.disabled === true && tied.panels.moveMoments?.next === null, "a tie blocks the reaction until the leader picks");
  const picked = { ...s, moves: s.moves.map((m) => (m.id === "action" ? { ...m, chosen: "B" as ApproachId } : m)) };
  const pf = sessionFlow(picked, input({ approaches: res(["A", "B"]) }));
  ok(pf.chosen === "B" && pf.actions.releaseReaction?.disabled === false, "the leader's pick unblocks the reaction");
  const pickedSplit = pf.actions.tie!.pick("A");
  ok(pickedSplit.moves.find((m) => m.id === "action")?.chosen === "A" && pickedSplit.moves.find((m) => m.id === "action")?.tieBreak === true, "the tie pick records the leader's choice as a tie");

  // B → R2 → option B goes to Turn 2: Play turn 2, or end early.
  const c1 = at(startCounter(chooseApproach(tree, "B", false), false, "2026-10-29T10:00:00Z"), "revealed");
  const t1 = sessionFlow(c1, input({ approaches: res(["B"]) }));
  ok(t1.actions.releaseReaction === null, "counter move: no release");
  ok(t1.actions.playTurn2?.disabled === false && t1.actions.merge?.label === T.earlyEnd && t1.actions.merge.disabled === false, "Turn 1 → Turn 2 offered, early end labelled");
  const t2 = t1.actions.playTurn2!.next();
  ok(t2.currentMove === "counter-2", "Play turn 2 opens Turn 2");
  const early = t1.actions.merge!.next();
  ok(early.currentMove === "merge" && early.status === "merge" && early.moves.some((m) => m.type === "merge"), "end early goes to the Merge");
  ok(t1.panels.moveMoments?.debrief?.heading === "Debrief: Turn 1", "Turn 1 debrief");
  ok(t1.panels.inject === null, "the boss's reaction leaves the shared screen once revealed");
  ok(sessionFlow(at(c1, "vote1"), input()).panels.inject?.source !== undefined, "the boss reacts during the counter vote");

  // Turn 1 option A goes straight to the Merge: no Turn 2, not "early".
  const toMerge = sessionFlow(c1, input({ approaches: res(["A"]) }));
  ok(toMerge.actions.playTurn2 === null && toMerge.actions.merge?.label === T.toMerge, "a Turn 1 option to the Merge: no Turn 2");
  // Turn 2: one version, no further Turn, no "early".
  const c2 = at(startCounter(chooseApproach(c1, "B", false), false, "2026-10-29T10:20:00Z"), "revealed");
  const f2 = sessionFlow(c2, input({ approaches: res(["A"]) }));
  ok(f2.actions.playTurn2 === null && f2.actions.merge?.label === T.toMerge && f2.actions.merge.disabled === false, "Turn 2: only the Merge");
  ok(f2.actions.merge!.next().moves.find((m) => m.type === "merge") !== undefined, "Turn 2 → Merge");
  ok(sessionFlow(c2, input({ approaches: res(["A", "B"]) })).actions.merge?.disabled === true, "Turn 2 tie: Merge waits for the leader");
  ok(f2.panels.moveMoments?.next === null && f2.panels.moveMoments.debrief?.heading === "Debrief: Turn 2", "Turn 2: debrief, no next-test moment");

  // Heroic on a rerun.
  const hc1 = startCounter(chooseApproach(tree, "B", false), true, "2026-10-29T10:00:00Z");
  const hv = sessionFlow(at(hc1, "vote1"), input({ sessions: [{ ...tree, id: "older", date: "2026-07-01" }] }));
  ok(hv.raid.rerun && hv.panels.inject?.inject === OWNER.reactions[1]!.heroic, "a rerun plays the Heroic version");
  ok(sessionFlow(at(c1, "vote1"), input()).panels.inject?.inject === OWNER.reactions[1]!.normal, "a first run plays Normal");

  // Under pressure only on a revealed counter move with a reaction.
  ok(t1.panels.underPressure && !f.panels.underPressure, "under-pressure metrics after a counter move only");

  // Merge: debrief vote, then the review.
  const m = at(early, "merge");
  const mf = sessionFlow(m, input());
  ok(mf.panels.merge?.text === locked.merge.text, "the Merge text");
  ok(mf.panels.merge?.debrief === null, "the debrief vote isn't open yet");
  const opened = sessionFlow(openDebrief(m, "2026-10-29T11:00:00Z"), input({ members: 5 }));
  ok(opened.panels.merge?.debrief?.heading === "Debrief vote" && opened.panels.merge.debrief.status === "0 of 5 debrief answers in" && opened.panels.merge.debrief.showLink, "debrief vote open");
  const closedVote = sessionFlow({ ...openDebrief(m, "2026-10-29T11:00:00Z"), windows: openDebrief(m, "2026-10-29T11:00:00Z").windows.map((w) => ({ ...w, close: "2026-10-29T11:05:00Z" })) }, input({ link: "" }));
  ok(closedVote.panels.merge?.debrief?.heading === "Debrief vote (closed)" && !closedVote.panels.merge.debrief.showLink, "debrief vote closed");

  // Review and closed: no controls, no Delete; closed shows the record.
  ok(!sessionFlow(at(m, "review"), input()).actions.delete, "no Delete in the review");
  // The Raid's revealed Merge move closes like a Single session.
  ok(sessionFlow({ ...at(early, "revealed"), currentMove: "merge" }, input()).actions.closeSession, "a revealed Merge closes");
  ok(early.currentMove === "merge" && MERGE !== undefined, "merge id");
}

/* ---------- v1.5.0 plan Raids keep their own rules ---------- */
{
  const s = at(legacy, "revealed");
  const f = sessionFlow(s, input());
  ok(f.actions.releaseReaction !== null && f.actions.releaseReaction.disabled === !(true), "release needs a locked plan");
  const c1 = at(startCounter(chooseApproach(legacy, "A", false), false, "2026-10-29T10:00:00Z"), "revealed");
  ok(c1.currentMove === "counter-1", "plan Raid opens Turn 1");
  {
    const t1 = sessionFlow(c1, input({ approaches: res(["A", "B"]) }));
    ok(t1.actions.playTurn2?.disabled === true && t1.actions.merge?.label === T.toMerge && t1.actions.merge.disabled === false, "plan Turn 1: Turn 2 waits for a pick, the Merge doesn't");
    const t1b = sessionFlow(c1, input());
    ok(t1b.actions.playTurn2?.disabled === false, "plan Turn 1: Play turn 2");
    ok(t1b.actions.merge!.next().moves.some((m) => m.type === "merge"), "plan Turn 1: Merge");
  }
}

/* ---------- Approach round: a clear winner is recorded once revealed ---------- */
{
  const f = sessionFlow(at(single, "vote2"), input());
  ok(f.autoChoice === null, "no auto choice before the reveal");
}

/* ---------- Session lists ---------- */
{
  const list = ALL.map((st) => at(single, st));
  ok(openSessionCount(list) === 9, `open sessions: ${openSessionCount(list)}`);
  ok(sessionLinkLabel(at(single, "closed")) === "Open" && sessionLinkLabel(at(single, "vote1")) === "Continue" && sessionLinkLabel(single) === "Continue", "list link label");
  ok(!anyRevealed([single]) && anyRevealed([{ ...single, revealedAt: "2026-10-29T10:00:00Z" }]), "any revealed session");
}

done("boss-session-flow");
