import { useState } from "react";
import { ArrowLeft, ArrowRight, Footprints, MessagesSquare, Route, Telescope } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Private } from "@/components/strengths/private";
import { pathColumns, pathMap, walkPreview, type NotTakenStep, type Vote1Spread } from "@/lib/boss-session-view";
import { APPROACH_IDS, type ApproachId, type Session } from "@/lib/boss-types";
import type { RaidTree } from "@/lib/raid-tree";
import { cn } from "@/lib/utils";
import { withDecisions } from "@/lib/raid-canvas";
import { RaidCanvas } from "@/components/boss/raid-canvas";
import { labelWord, lowerWord, midWord } from "@/lib/skin";

/** The shared-screen line at a decision point the Manager decides (a tie, or no "Most like me" answers), and the pick among the options offered. Neither shows names or counts. */
export function ManagerPick({ line, options, order, value, onPick }: { line: string; options: ApproachId[]; order: ApproachId[]; value: ApproachId | null; onPick: (id: ApproachId) => void }) {
  if (!line) return null;
  // Voters saw shuffled letters; the pick uses the same letters.
  const label = (id: ApproachId) => APPROACH_IDS[order.indexOf(id)] ?? id;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p className="text-sm font-semibold text-primary" role="status" aria-live="polite">
        {line}
      </p>
      <Label htmlFor="manager-pick" className="text-xs text-muted-foreground">
        Leader's pick
      </Label>
      <NativeSelect id="manager-pick" size="sm" value={value ?? ""} onChange={(e) => e.target.value && onPick(e.target.value as ApproachId)}>
        <NativeSelectOption value="">Choose…</NativeSelectOption>
        {[...options].sort((a, b) => label(a).localeCompare(label(b))).map((id) => (
          <NativeSelectOption key={id} value={id}>
            Option {label(id)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

const LETTERS = ["", ...APPROACH_IDS] as const;

/** Walk a path: the manager previews where choices lead. Private screen only; off in Presenting mode. */
export function WalkPath({ tree, rerun }: { tree: RaidTree; rerun: boolean }) {
  return (
    <Private label="Walk a path">
      <WalkPathBody tree={tree} rerun={rerun} />
    </Private>
  );
}

function WalkPathBody({ tree, rerun }: { tree: RaidTree; rerun: boolean }) {
  const [approach, setApproach] = useState<ApproachId>("A");
  const [c1, setC1] = useState("");
  const [c2, setC2] = useState("");
  const steps = walkPreview(tree, { approach, counter1: c1, counter2: c2 }, rerun);
  const pick = (id: string, label: string, value: string, set: (v: string) => void, blank: boolean) => (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect id={id} value={value} onChange={(e) => set(e.target.value)} className="w-full">
        {(blank ? LETTERS : APPROACH_IDS).map((l) => (
          <NativeSelectOption key={l} value={l}>
            {l ? `Option ${l}` : "Not yet"}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
  return (
    <section aria-labelledby="walk-title" className="space-y-3 rounded-xl border bg-card p-4 text-sm" data-pdf-exclude>
      <h2 id="walk-title" className="flex items-center gap-2 font-semibold">
        <Footprints aria-hidden="true" className="size-4" /> Walk a path (private)
      </h2>
      <p className="text-xs text-muted-foreground">Preview where choices lead in version {tree.version}. Nothing here changes the Session.</p>
      <div className="grid gap-2 sm:grid-cols-3">
        {pick("walk-approach", "Approach", approach, (v) => { setApproach(v as ApproachId); setC1(""); setC2(""); }, false)}
        {pick("walk-c1", "Turn 1 option", c1, (v) => { setC1(v); setC2(""); }, true)}
        {pick("walk-c2", "Turn 2 option", c2, setC2, true)}
      </div>
      <ol aria-label="The path walked" aria-live="polite" className="space-y-2">
        {steps.map((x) => (
          <li key={x.id} className="rounded-lg border p-2">
            <p className="text-xs font-medium text-muted-foreground">{x.label}</p>
            <p>{x.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The played tree: the path taken lit, untaken branches faint. */
export function PlayedPath({ s }: { s: Session }) {
  const map = pathMap(s);
  if (!map) return null;
  return (
    <section aria-labelledby="played-path" className="space-y-2 rounded-xl border bg-card p-4 text-sm">
      <h2 id="played-path" className="flex items-center gap-2 font-semibold">
        <Route aria-hidden="true" className="size-4" /> {map.label}
      </h2>
      <p className="text-xs text-muted-foreground">Lit cards are the path played; faint cards are {midWord("pathsNotTaken")}.</p>
      <div className="grid gap-3 lg:grid-cols-6">
        {pathColumns().map((col, i) => (
          <div key={col} className="min-w-0 space-y-1.5">
            <h3 className="text-xs font-semibold text-muted-foreground">{col}</h3>
            <ul className="space-y-1.5">
              {map.nodes
                .filter((n) => n.column === i)
                .map((n) => (
                  <li
                    key={n.id}
                    data-lit={n.lit ? "true" : "false"}
                    className={cn("rounded-md border p-2 text-xs break-words", n.lit ? "border-primary bg-primary/15 font-medium" : "opacity-45")}
                  >
                    <span className="font-mono">{n.id === "MERGE" ? labelWord("merge") : n.id}</span>
                    <span className="sr-only">{n.lit ? " (played)" : " (not taken)"}</span>
                    <span className="block">{n.text}</span>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
      <RaidCanvas tree={s.tree!} lit={withDecisions(s.tree!, map.nodes.filter((n) => n.lit).map((n) => n.id))} idPrefix="played-canvas" />
    </section>
  );
}

/** Vote 1 spread (C1): every first read at once, before the round robin. Counts only, no names. */
export function SpreadView({ spread }: { spread: Vote1Spread }) {
  return (
    <section aria-labelledby="spread" className="space-y-2 rounded-xl border bg-card p-4">
      <h2 id="spread" className="font-semibold">
        {labelWord("vote1Spread")}: every {midWord("firstRead")}, no names
      </h2>
      {spread.votes ? (
        <>
          <ul aria-label="Domains" className="space-y-1.5">
            {spread.domains.map((d) => (
              <li key={d.domain} className="text-sm">
                <span className="font-medium">{d.label}</span>
                <span aria-hidden="true" className="mt-0.5 block h-2 rounded-full bg-primary/70" style={{ width: `${Math.max(4, Math.round(d.share * 100))}%` }} />
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">Most picked: {spread.themes.map((t) => t.label).join(", ")}</p>
        </>
      ) : (
        <p className="text-sm">No {lowerWord("vote1")} {midWord("loadout", true)} to show yet.</p>
      )}
    </section>
  );
}

/** After each Raid move: the short debrief, then "What will this test next?" before the next reaction. */
export function MoveMoments({ debrief, next }: { debrief: { heading: string; prompts: string[] } | null; next: { heading: string; prompt: string; domains: string[] } | null }) {
  if (!debrief && !next) return null;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {debrief && (
        <section aria-labelledby="move-debrief" className="space-y-1 rounded-xl border bg-card p-4 text-sm">
          <h2 id="move-debrief" className="flex items-center gap-2 font-semibold">
            <MessagesSquare aria-hidden="true" className="size-4" /> {debrief.heading}
          </h2>
          <ul className="list-disc space-y-1 pl-5">
            {debrief.prompts.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </section>
      )}
      {next && (
        <section aria-labelledby="next-test" className="space-y-1 rounded-xl border border-primary/50 bg-card p-4 text-sm">
          <h2 id="next-test" className="flex items-center gap-2 font-semibold">
            <Telescope aria-hidden="true" className="size-4" /> {next.heading}
          </h2>
          <p>{next.prompt}</p>
          <ul aria-label="Domains to name" className="flex flex-wrap gap-1.5">
            {next.domains.map((d) => (
              <li key={d} className="rounded-full border px-2.5 py-0.5 text-xs">
                {d}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** "Paths not taken", walked one branch at a time. */
export function NotTakenWalk({ steps }: { steps: NotTakenStep[] }) {
  const [i, setI] = useState(0);
  const x = steps[Math.min(i, steps.length - 1)];
  if (!x) return null;
  return (
    <section aria-labelledby="not-taken" className="space-y-2 rounded-xl border bg-card p-4 text-sm">
      <h3 id="not-taken" className="font-semibold">
        {labelWord("pathsNotTaken")}
      </h3>
      <div aria-live="polite" className="space-y-1">
        <p className="text-xs text-muted-foreground">
          {x.position} · {x.heading}
        </p>
        <p className="text-base">{x.text}</p>
        {x.options.length > 0 && (
          <ol aria-label={`The options the ${midWord("party")} would have had`} className="list-[upper-alpha] space-y-0.5 pl-5">
            {x.options.map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ol>
        )}
        <p className="font-medium">{x.prompt}</p>
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" disabled={i === 0} onClick={() => setI(i - 1)}>
          <ArrowLeft aria-hidden="true" className="size-4" /> Previous path
        </Button>
        <Button size="sm" variant="outline" disabled={i >= steps.length - 1} onClick={() => setI(i + 1)}>
          Next path <ArrowRight aria-hidden="true" className="size-4" />
        </Button>
      </div>
    </section>
  );
}
