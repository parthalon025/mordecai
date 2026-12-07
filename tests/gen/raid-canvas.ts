// Raid canvas: the pure layout (nodes, decision diamonds, edges from the tree), drag targets, the stacked layout and the played path.
// Runs under every Skin.
import OWNER from "./lib/fixtures/example-raid-escalation-x1.0.json";
import { importRaid, validate, walk, MERGE, type RaidTree } from "@/lib/raid-tree";
import { canvasColumns, canvasLayout, lineTargets, connect, stackTree, playedIds, type StackNode } from "@/lib/raid-canvas";
import { dungeonTexts } from "./lib/skins";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

const base = (): RaidTree => importRaid(JSON.stringify(OWNER)).tree!;
let seed = 7;
const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
const pickOf = <T,>(xs: T[]): T => xs[rnd(xs.length)]!;

/** Random rewiring and pruning of the owner's Raid: broken, empty and valid lines all occur. */
function variant(): RaidTree {
  const t = base();
  const reactions = t.reactions.filter(() => rnd(5) > 0);
  const ids = (turn: 1 | 2) => reactions.filter((r) => r.turn === turn).map((r) => r.id);
  return {
    ...t,
    reactions,
    approaches: t.approaches.map((a) => ({ ...a, goesTo: rnd(6) === 0 ? "" : rnd(8) === 0 ? "ZZ" : pickOf([...ids(1), a.goesTo]) })),
    counteractions: t.counteractions.filter((c) => reactions.some((r) => r.id === c.afterReaction)).map((c) => ({ ...c, goesTo: rnd(6) === 0 ? "" : c.turn === 1 ? pickOf([...ids(2), MERGE, c.goesTo]) : MERGE })),
  };
}

/* ---------- Tracer: the owner's Raid ---------- */
{
  const t = base();
  const L = canvasLayout(t);
  const labels = (n: StackNode): string[] => [n.label, ...n.children.flatMap(labels)];
  ok(dungeonTexts([L.nodes.map((n) => n.label), stackTree(t).flatMap(labels), canvasColumns()], "canvas labels").length === 0, `no dungeon word in Plain: ${dungeonTexts([L.nodes.map((n) => n.label), stackTree(t).flatMap(labels), canvasColumns()], "canvas labels").slice(0, 2)}`);
  const kinds = (k: string) => L.nodes.filter((n) => n.kind === k).length;
  ok(kinds("room") === 1 && kinds("approach") === 4 && kinds("reaction") === 6 && kinds("counteraction") === 24 && kinds("merge") === 1, "one node per card plus the room and the Merge");
  ok(kinds("vote") === 7, `a decision diamond after the approach vote and after each reaction: ${kinds("vote")}`);
  const col = (id: string) => L.nodes.find((n) => n.id === id)!.column;
  ok(col("room") < col("vote:approach") && col("vote:approach") < col("A") && col("A") < col("R1") && col("R1") < col("vote:R1") && col("vote:R1") < col("C1E") && col("C1E") < col("T2A") && col("T2A") < col("T2AE") && col("T2AE") < col(MERGE), "left to right: Room → Approach → Reactions → Counteraction → Turn 2 → Merge");
  const lines = L.edges.filter((e) => e.kind === "line");
  ok(lines.length === 4 + 24, `one drawn line per "Goes to": ${lines.length}`);
  ok(lines.some((e) => e.from === "C" && e.to === "R3") && lines.some((e) => e.from === "D" && e.to === "R3"), "a shared reaction gets a line from each approach");
  ok(lines.filter((e) => e.to === MERGE).length === 3 + 12, "every line into the shared sequel (the Merge) is drawn");
  ok(L.width > 0 && L.height > 0 && L.nodes.every((n) => n.x >= 0 && n.y >= 0 && n.x + n.w <= L.width && n.y + n.h <= L.height), "every node fits inside the canvas");
}

/* ---------- Properties over rewired trees ---------- */
for (let i = 0; i < 300; i++) {
  const t = variant();
  const L = canvasLayout(t);
  const byId = new Map(L.nodes.map((n) => [n.id, n]));
  ok(byId.size === L.nodes.length, `#${i}: node ids are unique`);
  const goes = [...t.approaches.map((a) => [a.id, a.goesTo]), ...t.counteractions.map((c) => [c.id, c.goesTo])].filter(([, to]) => to !== "" && byId.has(to!));
  const lines = L.edges.filter((e) => e.kind === "line");
  ok(lines.length === goes.length && goes.every(([f, to]) => lines.some((e) => e.from === f && e.to === to)), `#${i}: lines come from the same data as the pickers`);
  ok(L.edges.every((e) => byId.has(e.from) && byId.has(e.to) && byId.get(e.from)!.x < byId.get(e.to)!.x), `#${i}: every edge runs left to right between real nodes`);
  ok(L.edges.every((e) => e.path.startsWith("M")), `#${i}: every edge has an SVG path`);
  let overlap = "";
  for (const a of L.nodes) for (const b of L.nodes) if (a !== b && a.column === b.column && a.y < b.y + b.h && b.y < a.y + a.h) overlap = `${a.id}/${b.id}`;
  ok(!overlap, `#${i}: no two cards in a column overlap ${overlap}`);
  for (const r of t.reactions) ok(L.edges.some((e) => e.from === r.id && e.to === `vote:${r.id}`), `#${i}: ${r.id} leads into its decision diamond`);
  const full: string[] = [];
  const shared: string[] = [];
  const walkStack = (n: StackNode) => { (n.sharedWith ? shared : full).push(n.id); n.children.forEach(walkStack); };
  stackTree(t).forEach(walkStack);
  const shown = new Set(full);
  ok(shown.size === full.length, `#${i}: no card is expanded twice in the stacked layout`);
  ok(shared.every((id) => shown.has(id)), `#${i}: every shared reference points at a card shown in full`);
  ok(t.approaches.every((a) => shown.has(a.id)) && shown.has(MERGE) && shown.has("room"), `#${i}: the room, every approach and the Merge are in the stack`);
}

/* ---------- Drag targets and connect ---------- */
for (let i = 0; i < 200; i++) {
  const t = variant();
  const from = pickOf([...t.approaches.map((a) => a.id), ...t.counteractions.map((c) => c.id)]);
  const targets = lineTargets(t, from);
  for (const to of targets) {
    const next = connect(t, from, to);
    ok(next !== null, `#${i}: ${from} → ${to} is offered, so it connects`);
    if (!next) continue;
    ok(canvasLayout(next).edges.find((e) => e.kind === "line" && e.from === from)?.to === to, `#${i}: the drawn line ${from} → ${to} sets the picker value`);
    ok(!validate(next).issues.some((x) => x.rule === "forward-only" && readsFrom(next, x.path) === from), `#${i}: a drawn line never breaks forward-only`);
  }
  const all = ["room", "vote:approach", ...t.approaches.map((a) => a.id), ...t.reactions.map((r) => r.id), ...t.counteractions.map((c) => c.id), MERGE];
  for (const to of all.filter((x) => !targets.includes(x))) ok(connect(t, from, to) === null, `#${i}: ${from} → ${to} is not a drop target`);
}
function readsFrom(t: RaidTree, path: string) {
  const m = path.match(/^(approaches|counteractions)\[(\d+)\]/);
  return m ? (m[1] === "approaches" ? t.approaches : t.counteractions)[Number(m[2])]?.id : undefined;
}
{
  const t = base();
  ok(lineTargets(t, "A").join() === "R1,R2,R3", "an approach draws to a Turn 1 reaction");
  ok(lineTargets(t, "C1E").join() === "T2A,T2B,T2C,MERGE", "a Turn 1 option draws to Turn 2 or ends early at the Merge");
  ok(lineTargets(t, "T2AE").join() === MERGE, "a Turn 2 option draws to the Merge");
  ok(lineTargets(t, "R1").length === 0 && lineTargets(t, MERGE).length === 0, "reactions and the Merge have no dot to draw from");
  ok(lineTargets({ ...t, locked: true }, "A").length === 0, "a locked version draws no lines");
}

/* ---------- Played path: lit and faint ---------- */
{
  const t = base();
  const choices = { approach: "B" as const, counter1: "C2I", counter2: "T2BE" };
  const lit = playedIds(t, choices, true);
  const expect = new Set(walk(t, choices).map((s) => ("id" in s ? s.id : MERGE)));
  ok([...expect].every((id) => lit.has(id)) && lit.has("room") && lit.has("vote:approach") && lit.has("vote:R2") && lit.has("vote:T2B"), "the played path lights its cards, the room and its decision diamonds");
  const L = canvasLayout(t, lit);
  ok(L.nodes.filter((n) => n.state === "lit").map((n) => n.id).sort().join() === [...lit].sort().join(), "lit nodes are exactly the played ones");
  ok(L.nodes.filter((n) => n.state === "faint").length === L.nodes.length - lit.size, "every untaken card is faint");
  const litEdges = L.edges.filter((e) => e.lit);
  ok(litEdges.length === 9 && litEdges.every((e) => lit.has(e.from) && lit.has(e.to)), `the lit edges join the played path end to end: ${litEdges.map((e) => e.id)}`);
  ok(canvasLayout(t).nodes.every((n) => n.state === "plain"), "without a played path nothing is lit or faint");
  const early = playedIds(t, { approach: "A", counter1: "C1R" }, true);
  ok(early.has(MERGE) && !early.has("T2A"), "an early end lights the Merge and skips Turn 2");
  ok(!playedIds(t, { approach: "A", counter1: "C1E" }, false).has(MERGE), "a Session still in play does not light the Merge");
}

console.log(`${checks - fails}/${checks} raid-canvas checks passed`);
if (fails) process.exit(1);
