import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { GitBranch } from "lucide-react";
import { cn } from "@/lib/utils";
import { glossed, labelWord, midWord } from "@/lib/skin";
import { MERGE, type RaidTree } from "@/lib/raid-tree";
import { canvasLayout, lineTargets, stackTree, STACK_BELOW_PX, type CanvasNode, type NodeState, type StackNode } from "@/lib/raid-canvas";

// The Raid tree drawn as a picture: left to right on wide screens (drag a
// line from a card's dot), nested collapsible branches below about 900 px.
// Lines are the tree's "Goes to" values; the pickers stay the keyboard way.

const nameOf = (id: string) => (id === MERGE ? `the ${midWord("merge")}` : id === "room" ? "the room" : id);

function useWide() {
  const q = `(min-width: ${STACK_BELOW_PX}px)`;
  const [wide, setWide] = useState(() => typeof window === "undefined" || window.matchMedia(q).matches);
  useEffect(() => {
    const mql = window.matchMedia(q);
    const on = () => setWide(mql.matches);
    mql.addEventListener("change", on);
    on();
    return () => mql.removeEventListener("change", on);
  }, [q]);
  return wide;
}

const look: Record<NodeState, string> = { plain: "", lit: "border-primary bg-primary/15 font-medium", faint: "opacity-45" };
const sr: Record<NodeState, string> = { plain: "", lit: " (played)", faint: " (not taken)" };

export function RaidCanvas({ tree, lit, onLine, idPrefix = "raid-canvas" }: { tree: RaidTree; lit?: Set<string>; onLine?: (from: string, to: string) => void; idPrefix?: string }) {
  const wide = useWide();
  const [said, setSaid] = useState("");
  const draw = onLine && !tree.locked ? (from: string, to: string) => { onLine(from, to); setSaid(`Line drawn: ${nameOf(from)} goes to ${nameOf(to)}.`); } : undefined;
  return (
    <div className="min-w-0 space-y-2" data-testid={idPrefix} data-layout={wide ? "canvas" : "stacked"}>
      <p id={`${idPrefix}-help`} className="text-xs text-muted-foreground">
        {wide
          ? draw
            ? "Drag from a card's dot to the card it goes to. With a keyboard or screen reader, use the Goes to pickers: they set the same lines."
            : `Each diamond is a decision point; lines show where each choice goes. Every branch ends at the ${glossed("merge", midWord("merge"), "shared sequel")}.`
          : `Open a branch to see where it goes. Diamonds are decision points; the ${midWord("merge")} is the shared sequel every branch reaches. Set lines with the Goes to pickers.`}
      </p>
      {wide ? <Wide tree={tree} lit={lit} draw={draw} idPrefix={idPrefix} /> : <Stacked tree={tree} lit={lit} idPrefix={idPrefix} />}
      <p className="sr-only" role="status" aria-live="polite">
        {said}
      </p>
    </div>
  );
}

function Wide({ tree, lit, draw, idPrefix }: { tree: RaidTree; lit?: Set<string>; draw?: (from: string, to: string) => void; idPrefix: string }) {
  const L = useMemo(() => canvasLayout(tree, lit), [tree, lit]);
  const box = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ from: string; x1: number; y1: number; x2: number; y2: number; targets: string[]; over: string | null } | null>(null);
  const at = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const overNode = (e: { clientX: number; clientY: number }) => (document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-node]") as HTMLElement | null)?.dataset.node ?? null;
  const start = (n: CanvasNode, e: ReactPointerEvent) => {
    if (!draw) return;
    e.preventDefault();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const p = at(e);
    setDrag({ from: n.id, x1: n.x + n.w, y1: n.y + n.h / 2, x2: p.x, y2: p.y, targets: lineTargets(tree, n.id), over: null });
  };
  const move = (e: ReactPointerEvent) => {
    if (!drag) return;
    const p = at(e);
    setDrag({ ...drag, x2: p.x, y2: p.y, over: overNode(e) });
  };
  const end = (e: ReactPointerEvent) => {
    if (!drag) return;
    const to = overNode(e);
    setDrag(null);
    if (to && drag.targets.includes(to)) draw!(drag.from, to);
  };
  return (
    <div className="max-w-full overflow-x-auto rounded-md border bg-muted/20" role="group" aria-label={`${labelWord("raid")} ${midWord("treePicture")}`} aria-describedby={`${idPrefix}-help`}>
      <div ref={box} className="relative" style={{ width: L.width, height: L.height + 20 }} onPointerMove={move} onPointerUp={end} onPointerCancel={() => setDrag(null)}>
        <svg width={L.width} height={L.height + 20} className="absolute inset-0" aria-hidden="true">
          {L.edges.map((e) => (
            <path key={e.id} d={e.path} data-edge={e.id} data-state={e.lit ? "lit" : undefined} fill="none" className={cn(e.lit ? "stroke-primary" : "stroke-muted-foreground/50", lit && lit.size > 0 && !e.lit && "opacity-40")} strokeWidth={e.lit ? 2.5 : 1.25} strokeDasharray={e.kind === "step" ? "3 3" : undefined} />
          ))}
          {drag && <path d={`M${drag.x1},${drag.y1} L${drag.x2},${drag.y2}`} className="stroke-primary" strokeWidth={2} strokeDasharray="5 4" fill="none" />}
        </svg>
        <ol className="contents">
          {L.nodes.map((n) => {
            const target = drag?.targets.includes(n.id);
            const dot = !!draw && lineTargets(tree, n.id).length > 0;
            if (n.kind === "vote")
              return (
                <li key={n.id} data-node={n.id} data-state={n.state} className={cn("absolute rotate-45 border-2 bg-background", n.state === "lit" ? "border-primary bg-primary/30" : "border-muted-foreground/60", n.state === "faint" && "opacity-45")} style={{ left: n.x + 4, top: n.y + 4, width: n.w - 8, height: n.h - 8 }}>
                  <span className="sr-only">Decision point after {n.id === "vote:approach" ? "the room: Approach vote" : `${n.id.slice(5)}: Counteraction vote`}{sr[n.state]}</span>
                </li>
              );
            return (
              <li
                key={n.id}
                data-node={n.id}
                data-state={n.state}
                className={cn("absolute overflow-hidden rounded-md border bg-card px-2 py-1 text-xs", look[n.state], target && "ring-2 ring-primary", drag?.over === n.id && target && "bg-primary/20")}
                style={{ left: n.x, top: n.y, width: n.w, height: n.h }}
                title={n.text || undefined}
              >
                <span className="font-mono font-semibold">{n.kind === "approach" ? `Approach ${n.label}` : n.kind === "merge" ? glossed("merge", labelWord("merge"), "shared sequel") : n.label}</span>
                <span className="sr-only">{sr[n.state]}</span>
                {/* cut-ok: a fixed-size node the Raid layout places; the full text is its hover title and screen readers read it all */}
                <span className="line-clamp-2 block text-muted-foreground">{n.text || "Not written yet"}</span>
                {dot && (
                  <span
                    aria-hidden="true"
                    data-dot={n.id}
                    title={`Drag to draw ${n.id}'s line`}
                    onPointerDown={(e) => start(n, e)}
                    className="absolute top-1/2 right-0.5 size-3.5 -translate-y-1/2 cursor-crosshair touch-none rounded-full border-2 border-primary bg-background hover:bg-primary"
                  />
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

function Stacked({ tree, lit, idPrefix }: { tree: RaidTree; lit?: Set<string>; idPrefix: string }) {
  const roots = useMemo(() => stackTree(tree), [tree]);
  const state = (id: string): NodeState => (!lit || lit.size === 0 ? "plain" : lit.has(id) ? "lit" : "faint");
  return (
    <ul className="space-y-1.5 text-xs" aria-label={`${labelWord("raid")} tree branches`} aria-describedby={`${idPrefix}-help`}>
      {roots.map((n) => (
        <Branch key={n.id} n={n} state={state} depth={0} />
      ))}
    </ul>
  );
}

function Branch({ n, state, depth }: { n: StackNode; state: (id: string) => NodeState; depth: number }) {
  const s = state(n.id);
  const head = (
    <>
      {n.kind === "vote" && <span aria-hidden="true" className="mr-1.5 inline-block size-2.5 rotate-45 border border-current align-middle" />}
      <span className="font-mono font-semibold">{n.sharedWith ? `→ ${n.sharedWith === MERGE ? glossed("merge", labelWord("merge"), "shared sequel") : `${n.label} (shared, shown above)`}` : n.label}</span>
      <span className="sr-only">{sr[s]}</span>
      {n.text && !n.sharedWith && <span className="block font-normal text-muted-foreground">{n.text}</span>}
    </>
  );
  const box = cn("min-w-0 rounded-md border bg-card px-2 py-1 break-words", look[s]);
  if (!n.children.length)
    return (
      <li data-node={n.id} data-state={s} className={box}>
        {head}
      </li>
    );
  return (
    <li data-node={n.id} data-state={s} className="min-w-0">
      <details open={depth < 2} className="group">
        <summary className={cn(box, "cursor-pointer list-inside")}>{head}</summary>
        <ul className="mt-1.5 ml-2 space-y-1.5 border-l pl-2" aria-label={`Branches after ${n.label}`}>
          {n.children.map((c) => (
            <Branch key={c.id + (c.sharedWith ? ":ref" : "")} n={c} state={state} depth={depth + 1} />
          ))}
        </ul>
      </details>
    </li>
  );
}

/** Small heading row used where the canvas is mounted. */
export function CanvasHeading({ id, children }: { id: string; children: string }) {
  return (
    <h5 id={id} className="flex items-center gap-2 text-sm font-semibold">
      <GitBranch aria-hidden="true" className="size-4" /> {children}
    </h5>
  );
}
