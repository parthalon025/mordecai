// Capture (ticket 04): the new optional questions learned from one test vote,
// old forms still read, derived values, and the two-minute vote budget.
// Runs under every Skin.
import { learnMap, normalizeForms } from "@/lib/boss-forms";
import { derive, overBudget, questionsFor, voteBudget, VOTE_BUDGET_SECONDS } from "@/lib/boss-capture";
import { chooseApproach, goTo, openDebrief } from "@/lib/boss-session";
import type { Session } from "@/lib/boss-types";
import { parseBossSettings } from "@/lib/boss-store";
import { normalizeExcelRow, normalizeListItem, missingExcelColumns, checkListColumns } from "@/lib/boss-sources";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

const OLD_VOTE = { responder: "m@x.com", submitDate: "2026-10-28T10:00:00Z", r1: "Achiever (Executing)", r2: "Activator (Influencing)", r3: "Adaptability (Relationship Building)", r4: "setup check", r5: "1", r6: "A", r7: "B" };
const NEW_VOTE = { ...OLD_VOTE, r8: "Strategic Thinking", r9: "3", r10: "Analytical (Strategic Thinking)", r11: "change check" };

/* ---------- Learning the form ---------- */
{
  const { map } = learnMap(NEW_VOTE);
  ok(map?.next === "r8" && map.sure === "r9" && map.useful === "r10" && map.change === "r11", `new questions learned: ${JSON.stringify(map)}`);
  ok(map?.most === "r6" && map.least === "r7" && map.want === "r5", "existing questions still learned");
}
{
  const { map } = learnMap(OLD_VOTE);
  ok(!!map && map.next === "" && map.sure === "" && map.useful === "" && map.change === "", `a form without the new questions works, they read as not asked: ${JSON.stringify(map)}`);
}

/* ---------- Saved settings keep the learned map ---------- */
{
  const src = (map: unknown) => parseBossSettings({ source: { kind: "forms", formId: "F", map } }).source as { map: Record<string, string> | null };
  const kept = src(learnMap(NEW_VOTE).map).map;
  ok(kept?.next === "r8" && kept.sure === "r9" && kept.useful === "r10" && kept.change === "r11", `settings keep the new questions: ${JSON.stringify(kept)}`);
  const old = src({ first: "r1", second: "r2", third: "r3", why: "r4", want: "r5", most: "r6", least: "r7" }).map;
  ok(!!old && old.sure === undefined, "a map from before v1.6.0 stays without them");
}

/* ---------- Reading a vote ---------- */
{
  const map = learnMap(NEW_VOTE).map!;
  const r = normalizeForms({ ...NEW_VOTE, responder: "a@x.com", r8: "Influencing", r9: "5", r10: "Empathy (Relationship Building)", r11: "Shorter read time" }, map, 12, "");
  ok(r.next === "Influencing" && r.sure === 5 && r.useful === "Empathy" && r.change === "Shorter read time", `new answers read: ${JSON.stringify(r)}`);
  const skipped = normalizeForms({ ...NEW_VOTE, r8: "", r9: "", r10: "", r11: "" }, map, 13, "");
  ok(skipped.next === null && skipped.sure === null && skipped.useful === "" && skipped.change === "", "skipped answers are empty, not missing");
  const old = normalizeForms(OLD_VOTE, learnMap(OLD_VOTE).map!, 14, "");
  ok(old.next === undefined && old.sure === undefined && old.useful === undefined, "not asked: fields absent");
}

/* ---------- Workbook and list sources ---------- */
{
  const base = { ID: 3, "Completion time": "2026-10-28T10:00:00Z", Email: "a@x.com", "Strength #1": "Achiever", "Strength #2": "Activator", "Strength #3": "Adaptability", "Why? (one line)": "x" };
  const oldRow = normalizeExcelRow({ ...base, "Most likely to do (optional)": "C", "Least likely to do (optional)": "D" });
  ok(oldRow.most === "C" && oldRow.least === "D" && oldRow.sure === undefined, `an old workbook's approach columns still read: ${JSON.stringify(oldRow)}`);
  const newRow = normalizeExcelRow({ ...base, "Most like me (optional)": "B", "Least like me (optional)": "A", "How sure are you? (optional)": 4, "What will this situation test next? (optional)": "Executing" });
  ok(newRow.most === "B" && newRow.least === "A" && newRow.sure === 4 && newRow.next === "Executing", `retitled workbook columns read: ${JSON.stringify(newRow)}`);
  ok(missingExcelColumns(base).length === 0, "new questions never required in a workbook");
  const li = normalizeListItem({ ID: 4, Author: { Email: "a@x.com" }, Created: "2026-10-28T10:00:00Z", Strength1: "Achiever", Strength2: "Activator", Strength3: "Adaptability", Why: "x", Sure: 2, MostUseful: "Focus" });
  ok(li.sure === 2 && li.useful === "Focus" && li.next === undefined, `list optional columns read when present: ${JSON.stringify(li)}`);
  ok(checkListColumns({ Strength1: 1, Strength2: 1, Strength3: 1, Why: 1, WantToLead: 1, MostLikely: 1, LeastLikely: 1 }).length === 0, "a list without the new columns still passes");
}

/* ---------- Derived values ---------- */
{
  const tree = {
    approaches: [{ id: "A", domain: "Executing" }, { id: "B", domain: "Influencing" }, { id: "C", domain: "Relationship Building" }, { id: "D", domain: "Strategic Thinking" }],
    reactions: [{ id: "R1", turn: 1, presses: "Relationship Building" }],
    counteractions: [
      { id: "C1", afterReaction: "R1", domain: "Executing" }, { id: "C2", afterReaction: "R1", domain: "Relationship Building" },
      { id: "C3", afterReaction: "R1", domain: "Influencing" }, { id: "C4", afterReaction: "R1", domain: "Strategic Thinking" },
    ],
  };
  const flags = { guest: false, manager: false, panel: false, duplicate: false, late: false, changed: false };
  const lo = (window: string, voter: string, most: string, submitted: string) => ({ window, voter, picks: ["Focus", "Empathy", "Command"], want: null, most, least: null, ref: "1", submitted, flags });
  const s = {
    room: { type: "raid", approaches: [] }, tree, approachOrder: ["A", "B", "C", "D"],
    windows: [
      { id: "a2", kind: "vote2", move: "action", open: "2026-10-28T10:00:00Z", close: "2026-10-28T10:05:00Z" },
      { id: "c2", kind: "vote2", move: "counter-1", open: "2026-10-28T10:20:00Z", close: "2026-10-28T10:25:00Z" },
    ],
    moves: [
      { id: "action", turn: 1, type: "action", chosen: "A", tieBreak: false, reaction: "R1", injects: [] },
      { id: "counter-1", turn: 1, type: "counter", chosen: "C", tieBreak: false, reaction: "R1", injects: [] },
    ],
    loadouts: [lo("a2", "a@x.com", "A", "2026-10-28T10:00:45Z"), lo("a2", "b@x.com", "D", "2026-10-28T10:03:00Z"), lo("c2", "a@x.com", "B", "2026-10-28T10:21:00Z"), lo("c2", "b@x.com", "A", "2026-10-28T10:21:00Z")],
  } as unknown as Session;
  const d = derive(s);
  const [aA, aB, cA, cB] = d.loadouts;
  ok(aA.won === true && aB.won === false, "approach won or lost per Crawler");
  ok(aA.seconds === 45 && aB.seconds === 180, "time to vote in seconds");
  ok(cA.toward === true && cB.toward === false, `moved toward the pressed domain (option B uses Relationship Building): ${JSON.stringify(d.loadouts.map((l) => l.toward))}`);
  ok(aA.toward === undefined, "an approach vote has no pressed domain");
  ok(JSON.stringify(derive(d).loadouts) === JSON.stringify(d.loadouts), "deriving twice changes nothing");
  const undecided = derive({ ...s, moves: s.moves.map((m) => ({ ...m, chosen: null })) } as Session);
  ok(undecided.loadouts.every((l) => l.won === undefined), "no choice yet: nothing won or lost");
  const chosen = chooseApproach({ ...s, moves: s.moves.map((m) => (m.id === "action" ? { ...m, chosen: null } : m)), currentMove: "action" } as Session, "D", false);
  ok(chosen.loadouts[1].won === true && chosen.loadouts[0].won === false, "the Party's choice stores who won or lost");
  ok(overBudget(d).over === 1 && overBudget(d).votes === 4, "votes over the two-minute budget are counted");
}

/* ---------- Debrief vote after the Merge ---------- */
{
  const s = { status: "merge", currentMove: "merge", windows: [{ id: "w", kind: "vote2", move: "counter-1", open: "2026-10-28T10:00:00Z", close: "" }], room: { type: "raid" } } as unknown as Session;
  const o = openDebrief(s, "2026-10-28T11:00:00Z");
  const dw = o.windows.at(-1)!;
  ok(dw.kind === "debrief" && dw.move === "merge" && !dw.close && o.windows[0].close === "2026-10-28T11:00:00Z", "the debrief opens its own window and closes others");
  ok(openDebrief(o, "2026-10-28T11:05:00Z") === o, "opening it twice does nothing");
  ok(openDebrief({ ...s, status: "vote1" } as Session).windows.length === 1, "only after the Merge");
  const after = goTo(o, "review", "2026-10-28T11:10:00Z");
  ok(after.windows.at(-1)!.close === "2026-10-28T11:10:00Z", "moving on closes the debrief");
}

/* ---------- Two minutes per vote ---------- */
{
  for (const [kind, move] of [["vote1", "action"], ["vote2", "action"], ["vote1", "counter-1"], ["vote2", "counter-2"], ["vote1", "main"], ["debrief", "merge"]] as const) {
    const b = voteBudget(questionsFor(kind, move));
    ok(b.seconds < VOTE_BUDGET_SECONDS && !b.dropped.length, `${kind} ${move}: every question fits under two minutes (${b.seconds} s)`);
  }
  ok(questionsFor("vote1", "action").includes("next") && !questionsFor("vote2", "action").includes("next") && !questionsFor("vote1", "counter-1").includes("next"), "C4 asked at the action's vote 1 only");
  ok(questionsFor("vote2", "counter-1").includes("sure"), "how sure on every vote");
  const tight = voteBudget(questionsFor("vote1", "action"), 90);
  ok(tight.seconds <= 90 && tight.dropped[0] === "sure" && tight.keep.filter((q) => q === "pick").length === 3 && tight.keep.includes("why"), `fallback drops optional questions first: ${JSON.stringify(tight)}`);
}

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
