import { capitalize } from "@/lib/text";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, CircleAlert, Lock, Pencil, Plus, Save, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { DOMAINS, type Domain } from "@/lib/roster";
import type { Room } from "@/lib/boss-types";
import { glossed, labelWord, midWord } from "@/lib/skin";
import { focusCard, useFocusProps } from "@/lib/focus-mode";
import { fetchRaidTrees, saveLockedRaid, saveRaidTree } from "@/lib/raid-store";
import {
  blankTree,
  INJECT_PURPOSES,
  issueTarget,
  lockTree,
  MAX_INJECTS,
  MAX_REACTIONS_PER_MOVE,
  MERGE,
  newVersion,
  SOURCES,
  STAGES,
  treeWithRoom,
  validate,
  type InjectPurpose,
  type Issue,
  type RaidSource,
  type RaidTree,
  type StageId,
  type TreeCounteraction,
  type TreeReaction,
} from "@/lib/raid-tree";
import { cn } from "@/lib/utils";
import { RaidCanvas } from "@/components/boss/raid-canvas";
import { CopilotRoundTrip } from "@/components/boss/copilot-round-trip";

// The Raid tree builder: guided stages, a "Goes to" picker on every card and
// a validation panel. Lines are data; the pickers set them.

const NEW = "__new__";
/** Option order inside each counteraction vote. */
const OPTION_ORDER: Domain[] = ["Executing", "Influencing", "Relationship Building", "Strategic Thinking"];
const DOMAIN_LETTER: Record<Domain, string> = { Executing: "E", Influencing: "I", "Relationship Building": "R", "Strategic Thinking": "S" };

const treesKey = (roomKey: string) => ["raid-trees", roomKey];

/** Loads the room's tree versions, then the builder. */
export function RaidBuilder({ room, names, onImport }: { room: Room; names: string[]; onImport?: (tree: RaidTree) => void }) {
  const q = useQuery({ queryKey: treesKey(room.key), queryFn: () => fetchRaidTrees(room.key) });
  if (q.isPending) return <p className="text-sm text-muted-foreground">Loading the {midWord("raid")} tree…</p>;
  if (q.isError) return <p className="text-sm text-amber-300">The {midWord("raid")} tree could not be read. Try again in a moment.</p>;
  const history = q.data;
  const initial = history.at(-1) ?? blankTree(room);
  return <Builder room={room} names={names} onImport={onImport} history={history} initial={initial} />;
}

function Builder({ room, names, onImport, history, initial }: { room: Room; names: string[]; onImport?: (tree: RaidTree) => void; history: RaidTree[]; initial: RaidTree }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<RaidTree>(initial);
  const [guided, setGuided] = useState(true);
  const [stage, setStage] = useState<StageId>("approaches");
  const [acks, setAcks] = useState<string[]>([]);
  const focusRef = useRef<string | null>(null);

  // The room's own fields and approach texts stay in the room editor; the tree reads them.
  const tree: RaidTree = useMemo(() => treeWithRoom(draft, room), [draft, room]);
  const report = useMemo(() => validate(tree, { names }), [tree, names]);
  const errors = report.issues.filter((i) => i.severity === "error");
  const warnings = report.issues.filter((i) => i.severity === "warning");
  const open = warnings.filter((w) => !acks.includes(w.path));
  const byCard = useMemo(() => {
    const m = new Map<string, Issue[]>();
    for (const i of report.issues) {
      const { card } = issueTarget(tree, i.path);
      m.set(card, [...(m.get(card) ?? []), i]);
    }
    return m;
  }, [report, tree]);
  const locked = draft.locked;
  const saved = history.find((h) => h.version === draft.version);

  useEffect(() => {
    const id = focusRef.current;
    if (!id) return;
    focusRef.current = null;
    focusEl(id);
  });

  const goTo = (path: string) => {
    const t = issueTarget(tree, path);
    if (t.stage === "room" || !guided) return focusEl(t.card);
    focusRef.current = t.card;
    setStage(t.stage);
  };

  const nextReactionId = (turn: 1 | 2, d: RaidTree) => {
    const used = new Set(d.reactions.map((r) => r.id));
    for (let n = 1; ; n++) {
      const id = turn === 1 ? `R${n}` : `T2${n <= 26 ? String.fromCharCode(64 + n) : n}`;
      if (!used.has(id)) return id;
    }
  };
  const addReaction = (turn: 1 | 2, d: RaidTree): [RaidTree, string] => {
    const id = nextReactionId(turn, d);
    const r: TreeReaction = { id, turn, presses: DOMAINS[d.reactions.length % 4]!, source: "Email", normal: "", heroic: "" };
    const options: TreeCounteraction[] = OPTION_ORDER.map((domain) => ({ id: `${id}${DOMAIN_LETTER[domain]}`, turn, afterReaction: id, domain, text: "", goesTo: turn === 2 ? MERGE : "" }));
    return [{ ...d, reactions: [...d.reactions, r], counteractions: [...d.counteractions, ...options] }, id];
  };
  const removeReaction = (id: string) => {
    const gone = new Set([id]);
    setDraft({
      ...draft,
      reactions: draft.reactions.filter((r) => !gone.has(r.id)),
      counteractions: draft.counteractions.filter((c) => !gone.has(c.afterReaction)).map((c) => (c.goesTo === id ? { ...c, goesTo: "" } : c)),
      approaches: draft.approaches.map((a) => (a.goesTo === id ? { ...a, goesTo: "" } : a)),
    });
  };
  const setReaction = (id: string, p: Partial<TreeReaction>) => setDraft({ ...draft, reactions: draft.reactions.map((r) => (r.id === id ? { ...r, ...p } : r)) });
  const setCounter = (id: string, p: Partial<TreeCounteraction>) => setDraft({ ...draft, counteractions: draft.counteractions.map((c) => (c.id === id ? { ...c, ...p } : c)) });
  const setApproachLine = (id: string, value: string) => {
    let d = { ...draft, approaches: tree.approaches };
    let target = value;
    if (value === NEW) [d, target] = addReaction(1, d);
    setDraft({ ...d, approaches: d.approaches.map((a) => (a.id === id ? { ...a, goesTo: target } : a)) });
  };
  const setCounterLine = (id: string, value: string) => {
    let d = draft;
    let target = value;
    if (value === NEW) [d, target] = addReaction(2, d);
    setDraft({ ...d, counteractions: d.counteractions.map((c) => (c.id === id ? { ...c, goesTo: target } : c)) });
  };

  const save = useMutation({
    mutationFn: async (lock: boolean) => {
      let h = await saveRaidTree(room.key, tree);
      if (lock) {
        const res = lockTree(h.at(-1)!, acks, { names });
        if (!res.tree) throw new Error("This version can't lock yet.");
        h = await saveLockedRaid(room.key, res.tree);
      }
      return h;
    },
    onSuccess: (h, lock) => {
      qc.setQueryData(treesKey(room.key), h);
      const latest = h.at(-1)!;
      setDraft(latest);
      toast.success(lock ? `Version ${latest.version} locked. Save the room to play it.` : `${labelWord("raid")} tree saved as version ${latest.version}.`);
    },
    onError: (e) => toast.error((e as Error).message || `The ${midWord("raid")} tree could not be saved.`),
  });

  const t1 = tree.reactions.filter((r) => r.turn === 1);
  const t2 = tree.reactions.filter((r) => r.turn === 2);
  const leadsTo = (id: string) => [
    ...tree.approaches.filter((a) => a.goesTo === id).map((a) => `Approach ${a.id}`),
    ...tree.counteractions.filter((c) => c.goesTo === id).map((c) => `option ${c.id}`),
  ];
  const cardIssues = (card: string) => byCard.get(card) ?? [];

  const stageBody: Record<StageId, ReactNode> = {
    approaches: (
      <>
        <Guide>Each approach goes to one Turn 1 reaction. Two approaches may share a reaction; use at most {MAX_REACTIONS_PER_MOVE}. An approach never goes straight to the {midWord("merge")}. Edit the approach text above; its domain stays hidden from voters.</Guide>
        <div className="grid gap-2 md:grid-cols-2">
          {tree.approaches.map((a) => (
            <Card key={a.id} id={`raid-card-approach-${a.id}`} title={`Approach ${a.id}`} meta={a.domain} issues={cardIssues(`raid-card-approach-${a.id}`)} onIssue={goTo}>
              <p className="text-sm text-muted-foreground">{a.text || "Write this approach above."}</p>
              <Picker label={`Approach ${a.id} goes to`} value={a.goesTo} onChange={(v) => setApproachLine(a.id, v)} disabled={locked}>
                {t1.map((r) => (
                  <NativeSelectOption key={r.id} value={r.id}>
                    {r.id} · presses {r.presses}
                  </NativeSelectOption>
                ))}
                <NativeSelectOption value={NEW}>New Turn 1 reaction</NativeSelectOption>
              </Picker>
            </Card>
          ))}
        </div>
      </>
    ),
    turn1: (
      <>
        <Guide>{labelWord("normal")} is a plausible response from the other people in the situation. {labelWord("heroic")} hurts the chosen approach most and plays on reruns. Each reaction presses a domain the approach behind it does not use.</Guide>
        {t1.map((r) => (
          <ReactionCard key={r.id} r={r} from={leadsTo(r.id)} issues={cardIssues(`raid-card-reaction-${r.id}`)} onIssue={goTo} onChange={(p) => setReaction(r.id, p)} onRemove={() => removeReaction(r.id)} disabled={locked} />
        ))}
        {!locked && (
          <Button type="button" size="sm" variant="outline" onClick={() => setDraft(addReaction(1, draft)[0])}>
            <Plus aria-hidden="true" className="size-4" /> Add a Turn 1 reaction
          </Button>
        )}
      </>
    ),
    counter1: (
      <>
        <Guide>After each Turn 1 reaction the {midWord("party")} votes on four counteraction options, one per domain. Each option goes to a Turn 2 reaction, or to the {midWord("merge")} to end early.</Guide>
        {t1.map((r) => (
          <CounterGroup key={r.id} r={r} tree={tree} issues={cardIssues} onIssue={goTo} onChange={setCounter} onLine={setCounterLine} disabled={locked} />
        ))}
      </>
    ),
    turn2: (
      <>
        <Guide>Turn 2 reactions have one version. A Turn 1 option that goes to the {midWord("merge")} ends the {midWord("raid")} early, so it needs no Turn 2 reaction. Add a Turn 2 reaction from an option's "Goes to" picker, or here.</Guide>
        {t2.map((r) => (
          <ReactionCard key={r.id} r={r} from={leadsTo(r.id)} issues={cardIssues(`raid-card-reaction-${r.id}`)} onIssue={goTo} onChange={(p) => setReaction(r.id, p)} onRemove={() => removeReaction(r.id)} disabled={locked} />
        ))}
        {t2.length === 0 && <p className="text-sm text-muted-foreground">No Turn 2 reactions: every Turn 1 option ends early.</p>}
        {!locked && (
          <Button type="button" size="sm" variant="outline" onClick={() => setDraft(addReaction(2, draft)[0])}>
            <Plus aria-hidden="true" className="size-4" /> Add a Turn 2 reaction
          </Button>
        )}
      </>
    ),
    counter2: (
      <>
        <Guide>After each Turn 2 reaction the {midWord("party")} votes on four more options, one per domain. Every Turn 2 option goes to the {midWord("merge")}.</Guide>
        {t2.map((r) => (
          <CounterGroup key={r.id} r={r} tree={tree} issues={cardIssues} onIssue={goTo} onChange={setCounter} onLine={setCounterLine} disabled={locked} />
        ))}
        {t2.length === 0 && <p className="text-sm text-muted-foreground">No Turn 2 reactions, so no Turn 2 options.</p>}
      </>
    ),
    merge: (
      <Card id="raid-card-merge" title={glossed("merge", labelWord("merge"), "the shared sequel")} meta="Every path meets here" issues={cardIssues("raid-card-merge")} onIssue={goTo}>
        <SourcePicker label={`${labelWord("merge")} arrives as`} value={tree.merge.source} onChange={(source) => setDraft({ ...draft, merge: { ...draft.merge, source } })} disabled={locked} />
        <Field label={`${labelWord("merge")} text`} value={tree.merge.text} rows={3} onChange={(text) => setDraft({ ...draft, merge: { ...draft.merge, text } })} disabled={locked} />
      </Card>
    ),
    injects: (
      <>
        <Guide>Up to {MAX_INJECTS} injects to steer a live Session: speed up, slow down or redirect. They never change the reactions.</Guide>
        {tree.injects.map((x, i) => (
          <Card key={i} id={`raid-card-inject-${i}`} title={`Inject ${x.id}`} issues={cardIssues(`raid-card-inject-${i}`)} onIssue={goTo}>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor={`raid-inject-${i}-purpose`}>Purpose</Label>
                <NativeSelect id={`raid-inject-${i}-purpose`} value={x.purpose} disabled={locked} onChange={(e) => setDraft({ ...draft, injects: draft.injects.map((y, k) => (k === i ? { ...y, purpose: e.target.value as InjectPurpose } : y)) })}>
                  {INJECT_PURPOSES.map((p) => (
                    <NativeSelectOption key={p} value={p}>
                      {capitalize(p)}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
              <SourcePicker label={`Inject ${x.id} arrives as`} value={x.source} onChange={(source) => setDraft({ ...draft, injects: draft.injects.map((y, k) => (k === i ? { ...y, source } : y)) })} disabled={locked} />
            </div>
            <Field label={`Inject ${x.id} text`} value={x.text} rows={2} onChange={(text) => setDraft({ ...draft, injects: draft.injects.map((y, k) => (k === i ? { ...y, text } : y)) })} disabled={locked} />
            {!locked && (
              <Button type="button" size="sm" variant="ghost" onClick={() => setDraft({ ...draft, injects: draft.injects.filter((_, k) => k !== i) })}>
                <Trash2 aria-hidden="true" className="size-4" /> Remove inject {x.id}
              </Button>
            )}
          </Card>
        ))}
        {!locked && tree.injects.length < MAX_INJECTS && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              const used = new Set(draft.injects.map((x) => x.id));
              let n = 1;
              while (used.has(`X${n}`)) n++;
              setDraft({ ...draft, injects: [...draft.injects, { id: `X${n}`, purpose: "speed up", source: "Message", text: "" }] });
            }}
          >
            <Plus aria-hidden="true" className="size-4" /> Add an inject
          </Button>
        )}
      </>
    ),
    lock: (
      <div id="raid-stage-lock-body" className="space-y-2 text-sm">
        <p>
          {t1.length} Turn 1 reaction{t1.length === 1 ? "" : "s"}, {t2.length} Turn 2 reaction{t2.length === 1 ? "" : "s"}, {tree.counteractions.length} counteraction options, {tree.injects.length} inject{tree.injects.length === 1 ? "" : "s"}.
        </p>
        <p id="raid-lock-why" className="text-muted-foreground">
          {locked
            ? "This version is locked: its lines and cards are frozen. Editing makes a new version; this one stays."
            : errors.length
              ? `Fix ${errors.length} error${errors.length === 1 ? "" : "s"} before locking.`
              : open.length
                ? `Acknowledge ${open.length} warning${open.length === 1 ? "" : "s"} in the validation panel before locking.`
                : "Ready to lock. Locking freezes this version for Sessions."}
        </p>
      </div>
    ),
  };

  const stageIndex = STAGES.findIndex((s) => s.id === stage);
  const shown = guided ? STAGES.filter((s) => s.id === stage) : STAGES;

  return (
    <section aria-labelledby="raid-builder-title" className="min-w-0 space-y-3 rounded-lg border p-2 sm:p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h4 id="raid-builder-title" className="text-sm font-semibold">
          {labelWord("raid")} tree
        </h4>
        <span className={cn("rounded px-1.5 py-0.5 text-xs", locked ? "bg-emerald-500/20" : "bg-muted")}>
          Version {draft.version} · {locked ? "Locked" : saved ? "Draft" : "Draft, not saved"}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <Switch id="raid-guided" checked={guided} onCheckedChange={setGuided} />
          <Label htmlFor="raid-guided">Guided mode</Label>
        </div>
      </div>
      <CopilotRoundTrip
        room={room}
        names={names}
        onImported={(h) => {
          qc.setQueryData(treesKey(room.key), h);
          const latest = h.at(-1)!;
          setDraft(latest);
          onImport?.(latest);
        }}
      />
      {history.length > 0 && (
        <div className="flex flex-wrap items-end gap-2 text-sm">
          <div className="space-y-1">
            <Label htmlFor="raid-version">Tree versions</Label>
            <NativeSelect
              id="raid-version"
              value={String(draft.version)}
              onChange={(e) => {
                const v = history.find((h) => String(h.version) === e.target.value);
                if (v) setDraft(v);
              }}
            >
              {history.map((h) => (
                <NativeSelectOption key={h.version} value={String(h.version)}>
                  Version {h.version} · {h.locked ? "Locked" : "Draft"}
                </NativeSelectOption>
              ))}
              {!saved && <NativeSelectOption value={String(draft.version)}>Version {draft.version} · Draft, not saved</NativeSelectOption>}
            </NativeSelect>
          </div>
          <p className="pb-2 text-xs text-muted-foreground">Sessions keep the version they played. Older versions stay.</p>
        </div>
      )}

      <nav aria-label={`${labelWord("raid")} tree stages`}>
        <ol className="flex flex-wrap gap-1">
          {STAGES.map((s, i) => (
            <li key={s.id}>
              <Button type="button" size="sm" variant={s.id === stage && guided ? "secondary" : "ghost"} aria-current={s.id === stage && guided ? "step" : undefined} onClick={() => (guided ? setStage(s.id) : focusEl(`raid-stage-${s.id}`))} className="h-auto px-2 py-1 text-xs">
                {i + 1}. {s.label}
              </Button>
            </li>
          ))}
        </ol>
      </nav>

      <details className="min-w-0 rounded-md border p-2" open>
        <summary className="cursor-pointer text-sm font-semibold">{labelWord("treePicture")}: decision points, branches and the {midWord("merge")}</summary>
        <RaidCanvas tree={tree} onLine={(from, to) => (tree.approaches.some((a) => a.id === from) ? setApproachLine(from, to) : setCounterLine(from, to))} />
      </details>

      <fieldset disabled={locked} className="min-w-0 space-y-4">
        <legend className="sr-only">{labelWord("raid")} tree cards</legend>
        {shown.map((s) => (
          <div key={s.id} id={`raid-stage-${s.id}`} tabIndex={-1} className="min-w-0 space-y-2 outline-none">
            <h5 className="text-sm font-semibold">
              Stage {STAGES.findIndex((x) => x.id === s.id) + 1} of {STAGES.length}: {s.label}
            </h5>
            {stageBody[s.id]}
          </div>
        ))}
      </fieldset>

      {guided && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" disabled={stageIndex === 0} onClick={() => setStage(STAGES[stageIndex - 1]!.id)}>
            <ChevronLeft aria-hidden="true" className="size-4" /> Back
          </Button>
          <Button type="button" size="sm" variant="outline" className="h-auto min-h-8 max-w-full whitespace-normal text-left" disabled={stageIndex === STAGES.length - 1} onClick={() => setStage(STAGES[stageIndex + 1]!.id)}>
            Next: {STAGES[stageIndex + 1]?.label ?? "done"} <ChevronRight aria-hidden="true" className="size-4" />
          </Button>
        </div>
      )}

      <ValidationPanel errors={errors} warnings={warnings} acks={acks} setAcks={setAcks} onIssue={goTo} locked={locked} />

      <div className="flex flex-wrap gap-2">
        {locked ? (
          <Button type="button" size="sm" variant="outline" onClick={() => setDraft(newVersion(draft, history.at(-1)?.version ?? draft.version))}>
            <Pencil aria-hidden="true" className="size-4" /> Edit as a new version
          </Button>
        ) : (
          <>
            <Button type="button" size="sm" variant="outline" onClick={() => save.mutate(false)} disabled={save.isPending}>
              <Save aria-hidden="true" className="size-4" /> Save {midWord("raid")} tree
            </Button>
            <Button type="button" size="sm" onClick={() => save.mutate(true)} disabled={save.isPending || errors.length > 0 || open.length > 0} aria-describedby="raid-lock-state">
              <Lock aria-hidden="true" className="size-4" /> Lock this version
            </Button>
          </>
        )}
        <p id="raid-lock-state" className="basis-full text-xs text-muted-foreground">
          {locked ? `Version ${draft.version} is locked.` : errors.length ? "Lock needs zero errors." : open.length ? "Lock needs each warning acknowledged." : "Ready to lock."}
        </p>
      </div>
    </section>
  );
}

function focusEl(id: string) {
  const el = document.getElementById(id);
  el?.scrollIntoView({ block: "center" });
  el?.focus();
}

function Guide({ children }: { children: ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

function Card({ id, title, meta, issues, onIssue, children }: { id: string; title: string; meta?: string; issues: Issue[]; onIssue: (path: string) => void; children: ReactNode }) {
  const err = issues.some((i) => i.severity === "error");
  const warn = !err && issues.length > 0;
  const focusProps = useFocusProps(id);
  return (
    <section {...focusProps} onFocusCapture={() => focusCard(id)} id={id} tabIndex={-1} aria-labelledby={`${id}-title`} className={cn("min-w-0 space-y-2 rounded-md border p-2 outline-none focus-visible:ring-2 focus-visible:ring-ring", err && "border-red-400/60", warn && "border-amber-400/60")}>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h6 id={`${id}-title`} className="text-sm font-medium">
          {title}
        </h6>
        {meta && <span className="text-xs text-muted-foreground">{meta}</span>}
      </div>
      {children}
      {issues.length > 0 && (
        <ul className="space-y-0.5 text-xs" aria-label={`Issues on ${title}`}>
          {issues.map((i, k) => (
            <li key={k} className={i.severity === "error" ? "text-red-300" : "text-amber-300"}>
              <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => onIssue(i.path)}>
                {i.severity === "error" ? "Error" : "Warning"} ({i.rule}): {i.message}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Picker({ label, value, onChange, disabled, children }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">Goes to</Label>
      <NativeSelect aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        <NativeSelectOption value="" disabled>
          Choose a card…
        </NativeSelectOption>
        {children}
      </NativeSelect>
    </div>
  );
}

function SourcePicker({ label, value, onChange, disabled }: { label: string; value: RaidSource; onChange: (v: RaidSource) => void; disabled?: boolean }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">Arrives as</Label>
      <NativeSelect aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as RaidSource)}>
        {SOURCES.map((s) => (
          <NativeSelectOption key={s} value={s}>
            {s}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

function Field({ label, value, onChange, rows, disabled }: { label: string; value: string; onChange: (v: string) => void; rows: number; disabled?: boolean }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      <Textarea aria-label={label} rows={rows} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function ReactionCard({ r, from, issues, onIssue, onChange, onRemove, disabled }: { r: TreeReaction; from: string[]; issues: Issue[]; onIssue: (p: string) => void; onChange: (p: Partial<TreeReaction>) => void; onRemove: () => void; disabled: boolean }) {
  return (
    <Card id={`raid-card-reaction-${r.id}`} title={`Reaction ${r.id} · Turn ${r.turn}`} meta={from.length ? `From ${from.join(", ")}` : "No line leads here yet"} issues={issues} onIssue={onIssue}>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-xs">Presses</Label>
          <NativeSelect aria-label={`${r.id} presses`} value={r.presses} disabled={disabled} onChange={(e) => onChange({ presses: e.target.value as Domain })}>
            {DOMAINS.map((d) => (
              <NativeSelectOption key={d} value={d}>
                {d}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <SourcePicker label={`${r.id} arrives as`} value={r.source} onChange={(source) => onChange({ source })} disabled={disabled} />
      </div>
      <Field label={r.turn === 1 ? `${r.id} ${labelWord("normal")} (first run)` : `${r.id} reaction`} value={r.normal} rows={2} onChange={(normal) => onChange({ normal })} disabled={disabled} />
      {r.turn === 1 && <Field label={`${r.id} ${labelWord("heroic")} (reruns)`} value={r.heroic} rows={2} onChange={(heroic) => onChange({ heroic })} disabled={disabled} />}
      {!disabled && (
        <Button type="button" size="sm" variant="ghost" onClick={onRemove}>
          <Trash2 aria-hidden="true" className="size-4" /> Remove {r.id}
        </Button>
      )}
    </Card>
  );
}

function CounterGroup({ r, tree, issues, onIssue, onChange, onLine, disabled }: { r: TreeReaction; tree: RaidTree; issues: (card: string) => Issue[]; onIssue: (p: string) => void; onChange: (id: string, p: Partial<TreeCounteraction>) => void; onLine: (id: string, v: string) => void; disabled: boolean }) {
  const options = tree.counteractions.filter((c) => c.afterReaction === r.id);
  const t2 = tree.reactions.filter((x) => x.turn === 2);
  const groupIssues = issues(`raid-card-reaction-${r.id}`).filter((i) => i.rule === "counteraction-set" || i.rule === "max-3-reactions");
  return (
    <div role="group" aria-label={`Options after ${r.id}`} className="min-w-0 space-y-2 rounded-md bg-muted/30 p-2">
      <p className="text-sm font-medium">
        After {r.id} <span className="text-xs font-normal text-muted-foreground">(presses {r.presses})</span>
      </p>
      {groupIssues.map((i, k) => (
        <p key={k} className="text-xs text-red-300">
          Error ({i.rule}): {i.message}
        </p>
      ))}
      <div className="grid gap-2 md:grid-cols-2">
        {options.map((c) => (
          <Card key={c.id} id={`raid-card-counter-${c.id}`} title={`Option ${c.id}`} meta={c.domain} issues={issues(`raid-card-counter-${c.id}`)} onIssue={onIssue}>
            <div className="space-y-1">
              <Label className="text-xs">Domain (hidden from voters)</Label>
              <NativeSelect aria-label={`${c.id} domain`} value={c.domain} disabled={disabled} onChange={(e) => onChange(c.id, { domain: e.target.value as Domain })}>
                {DOMAINS.map((d) => (
                  <NativeSelectOption key={d} value={d}>
                    {d}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            <Field label={`${c.id} text`} value={c.text} rows={2} onChange={(text) => onChange(c.id, { text })} disabled={disabled} />
            <Picker label={`${c.id} goes to`} value={c.goesTo} onChange={(v) => onLine(c.id, v)} disabled={disabled}>
              {r.turn === 1 &&
                t2.map((x) => (
                  <NativeSelectOption key={x.id} value={x.id}>
                    {x.id} · presses {x.presses}
                  </NativeSelectOption>
                ))}
              {r.turn === 1 && <NativeSelectOption value={NEW}>New Turn 2 reaction</NativeSelectOption>}
              <NativeSelectOption value={MERGE}>{r.turn === 1 ? `${labelWord("merge")} (end early)` : labelWord("merge")}</NativeSelectOption>
            </Picker>
          </Card>
        ))}
      </div>
    </div>
  );
}

function ValidationPanel({ errors, warnings, acks, setAcks, onIssue, locked }: { errors: Issue[]; warnings: Issue[]; acks: string[]; setAcks: (a: string[]) => void; onIssue: (p: string) => void; locked: boolean }) {
  const summary = errors.length + warnings.length === 0 ? "No issues. The tree is sound." : `${errors.length} error${errors.length === 1 ? "" : "s"}, ${warnings.length} warning${warnings.length === 1 ? "" : "s"}.`;
  return (
    <section aria-labelledby="raid-validation-title" className="min-w-0 space-y-2 rounded-md border p-2">
      <h5 id="raid-validation-title" className="text-sm font-semibold">
        Validation
      </h5>
      <p role="status" aria-live="polite" className="text-sm">
        {summary}
      </p>
      {errors.length + warnings.length > 0 && (
        <ul className="max-h-72 space-y-1 overflow-y-auto text-sm">
          {[...errors, ...warnings].map((i, k) => (
            <li key={`${i.path}-${i.rule}-${k}`} className="flex flex-wrap items-start gap-x-2 gap-y-1 break-words">
              {i.severity === "error" ? <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-red-300" /> : <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-300" />}
              <span className="min-w-0 flex-1">
                <span className="sr-only">{i.severity === "error" ? "Error" : "Warning"}: </span>
                <code className="text-xs">{i.rule}</code> {i.message}
              </span>
              <Button type="button" size="sm" variant="link" className="h-auto p-0" onClick={() => onIssue(i.path)} aria-label={`Go to the card for ${i.path}`}>
                Go to card
              </Button>
              {i.severity === "warning" && !locked && (
                <label className="flex basis-full items-center gap-1.5 pl-6 text-xs">
                  <Checkbox checked={acks.includes(i.path)} onCheckedChange={(v) => setAcks(v === true ? [...acks, i.path] : acks.filter((p) => p !== i.path))} aria-label={`Keep this knowingly: ${i.path}`} />
                  Keep this knowingly
                </label>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
