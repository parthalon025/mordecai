import { useState } from "react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Crown, Scale, Sparkles, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DomainDot } from "@/components/strengths/primitives";
import { ThemeChip, pct } from "@/components/boss/parts";
import { DOMAINS, THEME_DOMAIN, type Domain } from "@/lib/roster";
import { APPROACH_IDS, type ApproachId, type ApproachOption } from "@/lib/boss-types";
import type { Reveal } from "@/lib/boss-engine";
import { cn } from "@/lib/utils";
import { labelWord, lowerWord, midWord } from "@/lib/skin";

/** C8: a reference comparison is a second view, never the answer. */
export function differentlyLabel(type: "judgment" | "consensus"): string {
  return type === "consensus" ? `Where the ${midWord("party")} and other ${midWord("party", true)} read it differently` : `Where the ${midWord("party")} and the panel read it differently`;
}

/** Plain discussion prompts that follow from this reveal. */
export function discussionPrompts(rv: Reveal): string[] {
  const out: string[] = [];
  const first = rv.top[0]?.theme;
  if (first) out.push(`What would ${first} look like in the first hour of this situation?`);
  if (rv.contested) out.push(`${rv.contested[0]} and ${rv.contested[1]} were close. What's the tradeoff between them here?`);
  if (rv.shift !== null && rv.shift >= 0.1) out.push(`${labelWord("vote2")} moved. What changed your mind during the discussion?`);
  const least = [...DOMAINS].sort((a, b) => rv.split[a] - rv.split[b])[0];
  if (least && rv.total) out.push(`${least} got the least weight. What would we miss if nobody brought it?`);
  if (rv.alsoPicked.length) out.push(`Who picked ${rv.alsoPicked[0].theme}? What did you see that the rest of us didn't?`);
  if (rv.reference?.gaps[0]) out.push(`${rv.reference.type === "consensus" ? `Other ${midWord("party", true)}` : "The panel"} weighed ${rv.reference.gaps[0].theme} differently. What might each view see?`);
  out.push(`Who in the ${midWord("party")} could narrate how they'd handle this, so others can learn it?`);
  return out.slice(0, 5);
}

function SplitBars({ split, label }: { split: Record<Domain, number>; label: string }) {
  return (
    <div>
      <p className="mb-1 text-xs font-medium text-muted-foreground">{label}</p>
      <div className="flex h-3 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        {DOMAINS.map((d) =>
          split[d] ? <div key={d} style={{ width: `${split[d]}%` }} className={cn("h-full", DOMAIN_BAR[d])} /> : null,
        )}
      </div>
      <ul className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
        {DOMAINS.map((d) => (
          <li key={d} className="flex items-center gap-1.5">
            <DomainDot domain={d} />
            <span>{d}</span>
            <span className="ml-auto font-mono font-semibold tabular-nums">{split[d]}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const DOMAIN_BAR: Record<Domain, string> = {
  "Strategic Thinking": "bg-emerald-500",
  Executing: "bg-purple-500",
  "Relationship Building": "bg-sky-500",
  Influencing: "bg-orange-500",
};

/** #3, #2, #1, one at a time, then everything. */
export function Countdown({ rv, onDone, shown, setShown }: { rv: Reveal; onDone: () => void; shown: number; setShown: (fn: (n: number) => number) => void }) {
  const ordered = [...rv.top].sort((a, b) => b.place - a.place || a.theme.localeCompare(b.theme));
  const places = [...new Set(ordered.map((r) => r.place))].sort((a, b) => b - a);
  const visible = places.slice(0, shown);
  const next = places[shown];
  return (
    <div className="space-y-4 text-center">
      <ol className="mx-auto flex max-w-3xl flex-col-reverse gap-3" aria-live="polite">
        {visible.map((pl) => (
          <li key={pl} className={cn("rounded-xl border p-4", pl === 1 && "border-primary bg-primary/10")}>
            <p className="font-mono text-sm tracking-widest text-muted-foreground uppercase">#{pl}{ordered.filter((r) => r.place === pl).length > 1 ? " (tie)" : ""}</p>
            {ordered
              .filter((r) => r.place === pl)
              .map((r) => (
                <p key={r.theme} className="text-2xl font-black">
                  <ThemeChip theme={r.theme} /> <span className="font-mono text-base font-semibold text-muted-foreground">{r.points} pts</span>
                </p>
              ))}
          </li>
        ))}
      </ol>
      {next !== undefined ? (
        <Button size="lg" onClick={() => setShown((n) => n + 1)}>
          Reveal #{next}
        </Button>
      ) : (
        <Button size="lg" onClick={onDone}>
          Show the full result
        </Button>
      )}
      {rv.top.length === 0 && <p className="text-sm text-muted-foreground">No counted {midWord("loadout", true)} in {lowerWord("vote2")}.</p>}
    </div>
  );
}

export function RevealView({
  rv,
  options,
  order,
  chosen,
  onChoose,
  presenting,
  approachRound,
}: {
  rv: Reveal;
  options: ApproachOption[];
  order: ApproachId[];
  chosen: ApproachId | null;
  onChoose?: (id: ApproachId, tie: boolean) => void;
  presenting: boolean;
  approachRound: boolean;
}) {
  const label = (id: ApproachId) => APPROACH_IDS[order.indexOf(id)] ?? id;
  const [showRef, setShowRef] = useState(false);
  const ref = showRef ? rv.reference : null;
  return (
    <div className="space-y-4">
      <section aria-labelledby="rv-top" className="rounded-xl border p-4">
        <h3 id="rv-top" className="mb-2 flex items-center gap-2 font-semibold">
          <Crown aria-hidden="true" className="size-4 text-primary" /> The {midWord("party")}'s {midWord("loadout")}
        </h3>
        <ol className="space-y-1.5">
          {rv.top.map((r) => (
            <li key={r.theme} className="flex items-center gap-3 text-lg">
              <span className="w-10 font-mono text-sm text-muted-foreground">#{r.place}</span>
              <ThemeChip theme={r.theme} className="font-bold" />
              <span className="ml-auto font-mono tabular-nums">{r.points} pts</span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-xs text-muted-foreground">
          {rv.votes} counted {midWord("loadout", rv.votes !== 1)} in {lowerWord("vote2")} ({rv.total} points; #1 = 3, #2 = 2, #3 = 1)
          {rv.guests ? `, including ${rv.guests} from outside the group (they count toward demand only)` : ""}.
        </p>
        {rv.contested && (
          <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-amber-300">
            <Scale aria-hidden="true" className="size-4" /> Contested: {rv.contested[0]} and {rv.contested[1]} are within 5% of the room's points. Talk through the tradeoff.
          </p>
        )}
        {rv.alsoPicked.length > 0 && (
          <p className="mt-2 text-sm">
            <span className="font-medium">Also picked: </span>
            {rv.alsoPicked.map((r) => `${r.theme} (${r.points})`).join(", ")}
          </p>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="rv-split" className="space-y-3 rounded-xl border p-4">
          <h3 id="rv-split" className="font-semibold">Domain split</h3>
          <SplitBars split={rv.split} label={`Share of ${lowerWord("vote2")} points by domain (adds to 100)`} />
          {ref && <SplitBars split={ref.split} label={`${ref.type === "consensus" ? `Other ${midWord("party", true)}` : "Panel"}: ${ref.label}`} />}
        </section>
        <section aria-labelledby="rv-agree" className="space-y-2 rounded-xl border p-4 text-sm">
          <h3 id="rv-agree" className="font-semibold">Agreement and shift</h3>
          <p>
            <span className="font-medium">Agreement: </span>
            {rv.agreement ? (
              <>
                {rv.agreement} <span className="text-muted-foreground">(W = {rv.w!.toFixed(2)})</span>
              </>
            ) : (
              "needs at least 2 voters"
            )}
          </p>
          {rv.fewVoters && (
            <p className="flex items-center gap-1.5 text-amber-300">
              <TriangleAlert aria-hidden="true" className="size-4" /> Fewer than 6 voters: read the result lightly.
            </p>
          )}
          {rv.agreement === "Scattered" && <p className="text-amber-300">Scattered: this room looks ambiguous. Rerun or rewrite it before acting on it.</p>}
          <p>
            <span className="font-medium">Shift from {lowerWord("vote1")}: </span>
            {rv.shift === null ? `no ${lowerWord("vote1")} to compare` : pct(rv.shift)}
          </p>
          {rv.shift !== null && (rv.movers.gained.length > 0 || rv.movers.lost.length > 0) && (
            <ul className="space-y-0.5">
              {rv.movers.gained.slice(0, 3).map((m) => (
                <li key={m.theme}>
                  ▲ {m.theme} +{m.change}
                </li>
              ))}
              {rv.movers.lost.slice(0, 3).map((m) => (
                <li key={m.theme}>
                  ▼ {m.theme} {m.change}
                </li>
              ))}
            </ul>
          )}
          {!presenting && rv.selfBias !== null && (
            <p>
              <span className="font-medium">Self-bias: </span>
              {pct(rv.selfBias)} of #1 picks were in the voter's own {midWord("top5")}.
            </p>
          )}
        </section>
      </div>

      {rv.reference && (
        <div className="flex items-center gap-2 text-sm">
          <Switch id="rv-ref-toggle" checked={showRef} onCheckedChange={setShowRef} />
          <Label htmlFor="rv-ref-toggle">Show {differentlyLabel(rv.reference.type).charAt(0).toLowerCase() + differentlyLabel(rv.reference.type).slice(1)}</Label>
        </div>
      )}
      {ref && (
        <section aria-labelledby="rv-ref" className="rounded-xl border p-4 text-sm" data-testid="reveal-differently">
          <h3 id="rv-ref" className="font-semibold">
            {differentlyLabel(ref.type)} <span className="font-normal text-muted-foreground">· {ref.label}</span>
          </h3>
          <p className="text-xs text-muted-foreground">A second view to discuss, not the answer. R = {ref.r.toFixed(3)} (0 means the same split).</p>
          <table className="mt-2 w-full text-left text-sm">
            <caption className="sr-only">Largest differences between the {midWord("party")} and the second view, largest first</caption>
            <thead>
              <tr className="text-xs text-muted-foreground">
                <th scope="col" className="py-1 font-medium">Strength</th>
                <th scope="col" className="py-1 font-medium">{labelWord("party")}</th>
                <th scope="col" className="py-1 font-medium">{ref.type === "consensus" ? `Other ${midWord("party", true)}` : "Panel"}</th>
              </tr>
            </thead>
            <tbody>
              {ref.gaps.slice(0, 6).map((g) => (
                <tr key={g.theme} className="border-t">
                  <th scope="row" className="py-1 font-medium">
                    <ThemeChip theme={g.theme} />
                  </th>
                  <td className="py-1 font-mono">{pct(g.room)}</td>
                  <td className="py-1 font-mono">{pct(g.reference)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {approachRound && rv.approaches.votes > 0 && (
        <section aria-labelledby="rv-appr" className="rounded-xl border p-4 text-sm">
          <h3 id="rv-appr" className="font-semibold">{labelWord("approachRound")} · most like me</h3>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {order.map((id) => {
              const o = options.find((x) => x.id === id);
              const c = rv.approaches.counts[id];
              const lead = rv.approaches.leaders.includes(id);
              return (
                <li key={id} className={cn("rounded-lg border p-2", chosen === id && "border-primary bg-primary/10")}>
                  <p className="font-medium">
                    {label(id)}. {o?.text}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Most like me {c.most} · least like me {c.least}
                    {lead && rv.approaches.leaders.length > 1 ? " · tied" : ""}
                  </p>
                  {onChoose && lead && rv.approaches.leaders.length > 1 && chosen !== id && (
                    <Button size="sm" variant="outline" className="mt-1" onClick={() => onChoose(id, true)}>
                      Break the tie: go with {label(id)}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
          {rv.approaches.contested && <p className="mt-2 text-amber-300">Contested: the top two approaches are within one vote.</p>}
        </section>
      )}

      <section aria-labelledby="rv-talk" className="rounded-xl border p-4 text-sm">
        <h3 id="rv-talk" className="flex items-center gap-2 font-semibold">
          <Sparkles aria-hidden="true" className="size-4 text-primary" /> Talk it through
        </h3>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {discussionPrompts(rv).map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function domainOfTheme(t: string): Domain | undefined {
  return THEME_DOMAIN[t];
}
