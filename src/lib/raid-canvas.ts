import { MERGE, walk, type RaidTree } from "@/lib/raid-tree";
import type { ApproachId } from "@/lib/boss-types";
import { glossed, labelWord } from "@/lib/skin";

// The Raid canvas: where every card, decision point (diamond) and line sits,
// left to right (Room → Approach vote → Approaches → Turn 1 reactions →
// Counteraction vote → options → Turn 2 → … → Merge), plus the stacked
// layout for narrow screens and which lines a drag may draw. Pure: the
// lines are the tree's own "Goes to" values, the same data the pickers set.

export type CanvasKind = "room" | "vote" | "approach" | "reaction" | "counteraction" | "merge";
export type NodeState = "plain" | "lit" | "faint";

export interface CanvasNode {
  id: string;
  kind: CanvasKind;
  column: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Short name shown on the card ("A", "R1", "Merge"). */
  label: string;
  text: string;
  state: NodeState;
}

export interface CanvasEdge {
  id: string;
  from: string;
  to: string;
  /** "line" is a "Goes to" value (drawn or picked); "step" joins a card to its decision point. */
  kind: "line" | "step";
  lit: boolean;
  path: string;
}

export interface CanvasLayout { nodes: CanvasNode[]; edges: CanvasEdge[]; width: number; height: number }

/** The picture's columns, left to right; the last in the Skin's word. */
export const canvasColumns = () => ["Room", "Approach vote", "Approaches", "Turn 1 reactions", "Counteraction vote", "Turn 1 options", "Turn 2 reactions", "Counteraction vote", "Turn 2 options", labelWord("merge")];
/** Below this width the tree stacks vertically (spec: about 900 px). */
export const STACK_BELOW_PX = 900;
export const CARD_W = 168;
export const CARD_H = 56;
export const DIAMOND = 28;
const GAP_X = 44;
const GAP_Y = 10;
const PAD = 12;

export const voteId = (after: string) => `vote:${after}`;
const APPROACH_VOTE = voteId("approach");

/** The ids a played path lights: its cards plus the room and each decision point it passed. */
export function withDecisions(tree: RaidTree, ids: Iterable<string>): Set<string> {
  const lit = new Set(ids);
  if (lit.size === 0) return lit;
  lit.add("room");
  lit.add(APPROACH_VOTE);
  for (const r of tree.reactions) if (lit.has(r.id)) lit.add(voteId(r.id));
  return lit;
}

/** The played path from a Session's choices; the Merge lights only once it was played. */
export function playedIds(tree: RaidTree, choices: { approach: ApproachId; counter1?: string; counter2?: string }, merged: boolean): Set<string> {
  const ids = walk(tree, choices).map((s) => ("id" in s ? s.id : MERGE)).filter((id) => merged || id !== MERGE);
  return withDecisions(tree, ids);
}

/** The cards a line from `from` may be drawn to, in picker order. None when locked or `from` has no dot. */
export function lineTargets(tree: RaidTree, from: string): string[] {
  if (tree.locked) return [];
  const ids = (turn: 1 | 2) => tree.reactions.filter((r) => r.turn === turn).map((r) => r.id);
  if (tree.approaches.some((a) => a.id === from)) return ids(1);
  const c = tree.counteractions.find((x) => x.id === from);
  if (!c) return [];
  return c.turn === 1 ? [...ids(2), MERGE] : [MERGE];
}

/** The tree with `from`'s "Goes to" set to `to`, or null when that line is not allowed. */
export function connect(tree: RaidTree, from: string, to: string): RaidTree | null {
  if (!lineTargets(tree, from).includes(to)) return null;
  return {
    ...tree,
    approaches: tree.approaches.map((a) => (a.id === from ? { ...a, goesTo: to } : a)),
    counteractions: tree.counteractions.map((c) => (c.id === from ? { ...c, goesTo: to } : c)),
  };
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

/** Places every node and edge. `lit` (from the played path) lights those nodes and fades the rest. */
export function canvasLayout(tree: RaidTree, lit?: Set<string>): CanvasLayout {
  const t1 = tree.reactions.filter((r) => r.turn === 1);
  const t2 = tree.reactions.filter((r) => r.turn === 2);
  const optionsOf = (id: string) => tree.counteractions.filter((c) => c.afterReaction === id);
  const known = new Set<string>([...tree.reactions.map((r) => r.id), MERGE]);

  type Draft = Omit<CanvasNode, "x" | "y" | "state"> & { want: number };
  const nodes = new Map<string, Draft & { y: number }>();
  const centre = (id: string) => { const n = nodes.get(id); return n ? n.y + n.h / 2 : NaN; };
  /** Places a column top-down at each node's wanted centre, pushing down to avoid overlaps. */
  const place = (drafts: Draft[]) => {
    let next = -Infinity;
    const sorted = drafts.map((d, i) => ({ d, i, want: Number.isNaN(d.want) ? Infinity : d.want }));
    let fallback = 0;
    sorted.sort((a, b) => a.want - b.want || a.i - b.i);
    for (const { d, want } of sorted) {
      const top = Math.max(Number.isFinite(want) ? want - d.h / 2 : fallback, next);
      nodes.set(d.id, { ...d, y: top });
      next = top + d.h + GAP_Y;
      fallback = next;
    }
  };
  const card = (id: string, kind: CanvasKind, column: number, label: string, text: string, want: number): Draft => ({ id, kind, column, w: CARD_W, h: CARD_H, label, text, want });
  const vote = (after: string, column: number, want: number): Draft => ({ id: voteId(after), kind: "vote", column, w: DIAMOND, h: DIAMOND, label: "Decision point", text: "", want });

  // Turn 1 options anchor the layout; everything else centres on what it joins.
  place(t1.flatMap((r) => optionsOf(r.id)).map((c, i) => card(c.id, "counteraction", 5, c.id, c.text, i * (CARD_H + GAP_Y) + CARD_H / 2)));
  place(t1.map((r) => vote(r.id, 4, mean(optionsOf(r.id).map((c) => centre(c.id))))));
  place(t1.map((r) => card(r.id, "reaction", 3, r.id, r.normal, centre(voteId(r.id)))));
  place(t2.map((r) => card(r.id, "reaction", 6, r.id, r.normal, mean(tree.counteractions.filter((c) => c.goesTo === r.id).map((c) => centre(c.id))))));
  place(t2.map((r) => vote(r.id, 7, centre(r.id))));
  place(t2.flatMap((r) => { const os = optionsOf(r.id); const mid = centre(voteId(r.id)); return os.map((c, i) => card(c.id, "counteraction", 8, c.id, c.text, mid + (i - (os.length - 1) / 2) * (CARD_H + GAP_Y))); }));
  place(tree.approaches.map((a) => card(a.id, "approach", 2, a.id, a.text, centre(a.goesTo))));
  const mid = mean(tree.approaches.map((a) => centre(a.id)));
  place([vote("approach", 1, mid)]);
  place([card("room", "room", 0, "Room", tree.room.title, mid)]);
  const all = [...nodes.values()].map((n) => n.y + n.h / 2);
  place([card(MERGE, "merge", 9, labelWord("merge"), tree.merge.text, (Math.min(...all) + Math.max(...all)) / 2)]);

  const colW = canvasColumns().map((_, i) => ([1, 4, 7].includes(i) ? DIAMOND : CARD_W));
  const colX = colW.map((_, i) => PAD + colW.slice(0, i).reduce((a, b) => a + b + GAP_X, 0));
  const top = Math.min(...[...nodes.values()].map((n) => n.y));
  const out: CanvasNode[] = [...nodes.values()].map((n) => ({
    id: n.id, kind: n.kind, column: n.column, w: n.w, h: n.h, label: n.label, text: n.text,
    x: colX[n.column]!,
    y: n.y - top + PAD,
    // wording-ok: a node's state ("plain": neither lit nor faint), not a Skin
    state: !lit || lit.size === 0 ? "plain" : lit.has(n.id) ? "lit" : "faint",
  }));
  const byId = new Map(out.map((n) => [n.id, n]));

  const edges: CanvasEdge[] = [];
  const edge = (from: string, to: string, kind: CanvasEdge["kind"]) => {
    const a = byId.get(from);
    const b = byId.get(to);
    if (!a || !b) return;
    const x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2, dx = (x2 - x1) / 2;
    edges.push({ id: `${from}->${to}`, from, to, kind, lit: !!lit?.has(from) && lit.has(to), path: `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}` });
  };
  edge("room", APPROACH_VOTE, "step");
  for (const a of tree.approaches) {
    edge(APPROACH_VOTE, a.id, "step");
    if (known.has(a.goesTo)) edge(a.id, a.goesTo, "line");
  }
  for (const r of tree.reactions) edge(r.id, voteId(r.id), "step");
  for (const c of tree.counteractions) {
    edge(voteId(c.afterReaction), c.id, "step");
    if (known.has(c.goesTo)) edge(c.id, c.goesTo, "line");
  }
  // A line that points backwards (a broken tree) is left to the validator, never drawn right to left.
  const drawn = edges.filter((e) => byId.get(e.from)!.x < byId.get(e.to)!.x);

  return {
    nodes: out,
    edges: drawn,
    width: colX.at(-1)! + CARD_W + PAD,
    height: Math.max(...out.map((n) => n.y + n.h)) + PAD,
  };
}

/* ---------- Stacked layout (narrow screens) ---------- */

export interface StackNode {
  id: string;
  kind: CanvasKind;
  label: string;
  text: string;
  children: StackNode[];
  /** Set when this card is shown in full elsewhere: a shared reaction or the shared sequel (the Merge). */
  sharedWith?: string;
}

/** The tree as nested branches: Room → Approach vote → each approach → its reaction → decision point → options → … Each card is expanded once; repeats are shared references. */
export function stackTree(tree: RaidTree): StackNode[] {
  const shown = new Set<string>();
  const reaction = (id: string): StackNode | null => {
    const r = tree.reactions.find((x) => x.id === id);
    if (!r) return null;
    if (shown.has(id)) return { id, kind: "reaction", label: id, text: r.normal, children: [], sharedWith: id };
    shown.add(id);
    const options = tree.counteractions.filter((c) => c.afterReaction === id).map((c): StackNode => {
      shown.add(c.id);
      return { id: c.id, kind: "counteraction", label: c.id, text: c.text, children: target(c.goesTo) };
    });
    return { id, kind: "reaction", label: id, text: r.normal, children: [{ id: voteId(id), kind: "vote", label: "Decision point: Counteraction vote", text: "", children: options }] };
  };
  const target = (to: string): StackNode[] => {
    if (to === MERGE) return [{ id: MERGE, kind: "merge", label: labelWord("merge"), text: tree.merge.text, children: [], sharedWith: MERGE }];
    const n = reaction(to);
    return n ? [n] : [];
  };
  const approaches = tree.approaches.map((a): StackNode => ({ id: a.id, kind: "approach", label: `Approach ${a.id}`, text: a.text, children: target(a.goesTo) }));
  const roots: StackNode[] = [{ id: "room", kind: "room", label: "Room", text: tree.room.title, children: [{ id: APPROACH_VOTE, kind: "vote", label: "Decision point: Approach vote", text: "", children: approaches }] }];
  for (const r of tree.reactions) if (!shown.has(r.id)) roots.push({ ...reaction(r.id)!, label: `${r.id} (not reached)` });
  roots.push({ id: MERGE, kind: "merge", label: glossed("merge", labelWord("merge"), "shared sequel"), text: tree.merge.text, children: [] });
  return roots;
}
