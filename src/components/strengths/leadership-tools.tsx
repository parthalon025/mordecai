import { useMemo, useState } from "react";
import { Private } from "@/components/strengths/private";
import { Link } from "react-router-dom";
import { HeartHandshake, LifeBuoy, UserRound } from "lucide-react";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { DomainBadge } from "@/components/strengths/primitives";
import { Block, EmailMe, PersonChip, PersonPicker } from "@/components/strengths/tactic-parts";
import { useMyProfile } from "@/hooks/use-directory";
import { useNotes, usePlans, useRoster } from "@/hooks/use-team-data";
import { todayIso } from "@/lib/development";
import { BURNOUT_SIGNS, CARE_STEPS, COACHING_PURPOSES, ENERGY_PRACTICES, GROWTH_LANGUAGE, PLAYER_COACH, TRANSFER_JUDGMENT, type CoachingPurpose } from "@/lib/leadership";
import { careCheck, coachingPlan, decisionPlan, selfCheck, tickSelfCheck, yourLeadership } from "@/lib/leadership-tools";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { useDuels } from "@/hooks/use-duels";
import { useSaveTeamSettings, useTeamSettings } from "@/hooks/use-team-data";
import { cn } from "@/lib/utils";
import { useKnowledge } from "@/hooks/use-knowledge";
import type { Person } from "@/lib/roster";
import { Disclosure } from "@/components/strengths/disclosure";

/* ---------- Coaching conversation ---------- */

export function CoachingTab({ people, initial }: { people: Person[]; initial: string }) {
  const [name, setName] = useState(initial);
  const [purpose, setPurpose] = useState<CoachingPurpose>("develop");
  const { of, me } = useKnowledge();
  const plan = coachingPlan(people, name, purpose, of, me);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        A question-led conversation: they do most of the talking, you listen, reflect and help them commit to a next step.
      </p>
      <div className="flex flex-wrap gap-4">
        <PersonPicker id="co-person" label="Who" people={people} value={name} onChange={setName} />
        <fieldset className="space-y-1.5">
          <legend className="text-sm font-medium">Conversation</legend>
          <RadioGroup value={purpose} onValueChange={(v) => setPurpose(v as CoachingPurpose)} className="flex flex-wrap gap-x-4 gap-y-2">
            {COACHING_PURPOSES.map((x) => (
              <div key={x.id} className="flex items-center gap-2">
                <RadioGroupItem id={`co-${x.id}`} value={x.id} />
                <Label htmlFor={`co-${x.id}`} className="font-normal">
                  {x.label}
                </Label>
              </div>
            ))}
          </RadioGroup>
        </fieldset>
      </div>
      {plan && (
        <div className="space-y-4 rounded-xl border p-4">
          <p className="text-sm">
            <span className="font-semibold">Before you start: </span>
            {plan.setup}
          </p>
          <Block title="What you know going in">
            <ul className="space-y-1 text-sm">
              {plan.known.map((l) => (
                <li key={l.label}>
                  <span className="font-semibold">{l.label}: </span>
                  {l.text}
                </li>
              ))}
            </ul>
          </Block>
          <div className="grid gap-4 md:grid-cols-2">
            <Block title="Your answer or their learning?">
              <p className="text-sm">
                <span className="font-semibold">{plan.stance.label}: </span>
                {plan.stance.text}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{TRANSFER_JUDGMENT}</p>
            </Block>
            {plan.careerLines.length > 0 && (
              <Block title="Paths to explore">
                <ul className="space-y-1 text-sm">
                  {plan.careerLines.map((l) => (
                    <li key={l.text}>
                      {l.label && <span className="font-semibold">{l.label}: </span>}
                      {l.text}
                    </li>
                  ))}
                </ul>
              </Block>
            )}
          </div>
          <ol className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            {plan.steps.map((s, i) => (
              <li key={s.title}>
                <Block title={`${i + 1}. ${s.title}`}>
                  <ul className="space-y-1.5 text-sm">
                    {s.lines.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                </Block>
              </li>
            ))}
          </ol>
          {plan.ideas.length > 0 && (
            <Block title="Ideas from their report (offer, don't prescribe)">
              <ul className="space-y-1 text-sm">
                {plan.ideas.map((i) => (
                  <li key={i.text}>
                    <span className="font-semibold">{i.theme}: </span>
                    {i.text}
                  </li>
                ))}
              </ul>
            </Block>
          )}
          <EmailMe label="Email this to me" heading={plan.emailHeading} subtitle={plan.subtitle} sections={plan.sections} />
        </div>
      )}
    </div>
  );
}

/* ---------- Decision check ---------- */

export function DecisionTab({ people }: { people: Person[] }) {
  const [fast, setFast] = useState(false);
  const check = useMemo(() => decisionPlan(people, fast), [people, fast]);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Before a party decision: the blind spots your party's strengths make likely, who to give which role, and the questions to answer first.{" "}
        {check.coverageNote}
      </p>
      <RadioGroup value={fast ? "fast" : "full"} onValueChange={(v) => setFast(v === "fast")} className="flex flex-wrap gap-x-4 gap-y-2" aria-label="Decision type">
        <div className="flex items-center gap-2">
          <RadioGroupItem id="dc-full" value="full" />
          <Label htmlFor="dc-full" className="font-normal">
            We have time to think
          </Label>
        </div>
        <div className="flex items-center gap-2">
          <RadioGroupItem id="dc-fast" value="fast" />
          <Label htmlFor="dc-fast" className="font-normal">
            We need to decide fast
          </Label>
        </div>
      </RadioGroup>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border p-4">
          <Block title="Watch for">
            <p className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              This party leads with {check.heavy.map((d) => <DomainBadge key={d} domain={d} />)}
            </p>
            <ul className="space-y-2 text-sm">
              {check.risks.map((r) => (
                <li key={r.bias}>
                  <p className="font-medium">{r.bias}</p>
                  <p className="text-muted-foreground">
                    <span className="font-medium text-foreground">Counter: </span>
                    {r.counter}
                  </p>
                </li>
              ))}
            </ul>
          </Block>
        </div>
        <div className="rounded-xl border p-4">
          <Block title="Give these roles">
            <ul className="space-y-2 text-sm">
              {check.roles.map((r) => (
                <li key={r.role} className="flex flex-wrap items-center gap-2">
                  <span className="w-32 shrink-0 font-medium">{r.role}</span>
                  {r.person ? <PersonChip person={r.person} /> : <span className="text-muted-foreground">No natural fit; take it yourself</span>}
                  <span className="basis-full text-xs text-muted-foreground">{r.why}</span>
                </li>
              ))}
            </ul>
          </Block>
        </div>
        <div className="rounded-xl border p-4">
          <Block title={check.stepsTitle}>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm">
              {check.steps.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ol>
          </Block>
        </div>
      </div>
      <div className="rounded-xl border p-4">
        <Block title="Check it against">
          <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-5">
            {check.lenses.map((l) => (
              <div key={l.label}>
                <dt className="font-semibold">{l.label}</dt>
                <dd className="text-muted-foreground">{l.text}</dd>
              </div>
            ))}
          </dl>
        </Block>
      </div>
      <EmailMe label="Email this to me" heading="Decision check" subtitle={check.subtitle} sections={check.sections} />
    </div>
  );
}

/* ---------- Care check ---------- */

export function CareTab({ people }: { people: Person[] }) {
  const { of, me } = useKnowledge();
  const plans = usePlans();
  const notes = useNotes();
  const duels = useDuels();
  const today = todayIso();
  const care = useMemo(
    () => careCheck(people, { notes: notes.data, plans: plans.data, duels: duels.byName, today, of, me }),
    [people, notes.data, plans.data, today, duels.byName, of, me],
  );
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        A regular check on how people are doing, not just what they're doing. Look for changes from someone's normal, and start with a conversation.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border p-4">
          <Block title="Who to check in with">
            <Private label="Who to check in with (from your private notes)" compact>
            {notes.isPending || plans.isPending ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : care.checkIns.length === 0 ? (
              <p className="text-sm">Everyone has had a recent duel (1:1) and recognition. Keep it up.</p>
            ) : (
              <ul className="space-y-2">
                {care.checkIns.map(({ person, cues, strain }) => (
                  <li key={person.name} className="space-y-1">
                    <PersonChip person={person} />
                    <p className="text-xs text-muted-foreground">{cues.join(" · ")}</p>
                    <ul className="space-y-0.5 text-xs">
                      {strain.map((x) => (
                        <li key={x.label}>
                          <span className="font-semibold">{x.label}: </span>
                          {x.text}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
            </Private>
          </Block>
        </div>
        <div className="space-y-4">
          <div className="rounded-xl border p-4">
            <Block title="Early signs to notice">
              <ul className="space-y-1.5 text-sm">
                {BURNOUT_SIGNS.map((b) => (
                  <li key={b.sign}>
                    <span className="font-semibold">{b.sign}: </span>
                    {b.look}
                  </li>
                ))}
              </ul>
            </Block>
          </div>
          <div className="rounded-xl border p-4">
            <Block title="Party habits that restore energy">
              <ul className="space-y-1.5 text-sm">
                {ENERGY_PRACTICES.map((e) => (
                  <li key={e.area}>
                    <span className="font-semibold">{e.area}: </span>
                    {e.practice}
                  </li>
                ))}
              </ul>
            </Block>
          </div>
        </div>
      </div>
      <div className="rounded-xl border border-primary/40 bg-primary/5 p-4">
        <Block title="If someone is struggling">
          <ol className="list-decimal space-y-1.5 pl-5 text-sm">
            {CARE_STEPS.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
            <LifeBuoy aria-hidden="true" className="size-3.5" />
            You're a manager, not a counselor: notice, ask, listen and connect people to support.
          </p>
        </Block>
      </div>
      <div className="rounded-xl border p-4">
        <Block title="Your own load">
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {care.ownLoad.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </Block>
      </div>
    </div>
  );
}

/* ---------- Weekly self-check, tracked ---------- */

function SelfCheck() {
  const settings = useTeamSettings();
  const save = useSaveTeamSettings();
  const today = todayIso();
  const all = settings.data?.selfChecks ?? {};
  const view = selfCheck(all, today);
  function toggle(label: string, on: boolean) {
    save.mutate({ selfChecks: tickSelfCheck(all, today, label, on) }, { onError: () => toast.error("Couldn't save to OneDrive. Try again.") });
  }
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">{view.summary}</p>
      <ul className="space-y-1.5 text-sm">
        {view.items.map((c) => (
          <li key={c.label} className="flex items-start gap-2">
            <Checkbox
              id={`self-${c.label}`}
              checked={c.checked}
              disabled={!settings.isSuccess}
              onCheckedChange={(v) => toggle(c.label, v === true)}
              className="mt-0.5"
            />
            <Label htmlFor={`self-${c.label}`} className="block min-w-0 flex-1 font-normal leading-snug">
              <span className="font-semibold">{c.label}: </span>
              {c.text}
            </Label>
            <span role="img" className="mt-1 flex shrink-0 gap-0.5" aria-label={c.historyLabel}>
              {c.dots.map((on, i) => (
                <span key={i} aria-hidden="true" className={cn("size-1.5 rounded-full", on ? "bg-primary" : "bg-muted-foreground/30")} />
              ))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- Your leadership ---------- */

export function YourLeadershipTab() {
  const roster = useRoster();
  const me = useMyProfile(roster.data ?? { people: [], pairingHistory: [] });
  if (!me) {
    return (
      <div className="space-y-2 rounded-xl border border-dashed p-6 text-center">
        <UserRound aria-hidden="true" className="mx-auto size-6 text-primary" />
        <p className="font-semibold">Add your own strengths to see this</p>
        <p className="text-sm text-muted-foreground">
          Use <span className="font-medium">How it works</span> in the top bar, or add yourself as a crawler with your Gallup report.
        </p>
      </div>
    );
  }
  const view = yourLeadership(me, roster.data?.people ?? []);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        How your own strengths show up in Model · Coach · Care, and where to plan deliberately. Leading well starts with knowing yourself.
        {view.depthLine}
      </p>
      <div className="grid gap-3 md:grid-cols-3">
        {view.pillars.map((pl) => {
          return (
            <div key={pl.id} className="rounded-xl border p-4">
              <Block title={pl.label}>
                {pl.natural ? (
                  <p className="text-sm">
                    <span className="font-semibold">Comes naturally: </span>
                    {pl.natural}
                  </p>
                ) : (
                  <p className="text-sm">
                    <span className="font-semibold">Plan deliberately: </span>
                    {pl.plan}
                  </p>
                )}
                <p className="mt-1 text-xs text-muted-foreground">{pl.ask}</p>
              </Block>
            </div>
          );
        })}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border p-4">
          <Block title="Your leadership edge">
            <p className="text-sm">
              {view.edge ? (
                <>
                  Your strongest principle is <span className="font-semibold">{view.edge.principle}</span>
                  {view.edge.practices && <>, especially {view.edge.practices}</>}. Lean on it
                  {view.edge.others && <>, and partner with crawlers strong in {view.edge.others}</>}.
                </>
              ) : (
                "Add your full All 34 to see your strongest leadership principle."
              )}
            </p>
          </Block>
          <Block title="Watch in yourself">
            <ul className="space-y-1.5 text-sm">
              <li>
                <span className="font-semibold">Under pressure: </span>
                {view.pressure}
              </li>
              {view.overuse.map((o) => (
                <li key={o.theme}>
                  <span className="font-semibold">{o.theme} overused: </span>
                  {o.text}
                </li>
              ))}
              <li>
                <span className="font-semibold">Growth mindset trigger: </span>
                {view.growthTrigger}
              </li>
            </ul>
          </Block>
        </div>
        <div className="space-y-3 rounded-xl border p-4">
          <Block title="Weekly self-check">
            <SelfCheck />
          </Block>
          <Block title="Player-coach check">
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {PLAYER_COACH.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </Block>
          <Block title="Growth language">
            <ul className="space-y-1 text-sm">
              {GROWTH_LANGUAGE.map((g) => (
                <li key={g.from}>
                  <span className="text-muted-foreground line-through">{g.from}</span> → {g.to}
                </li>
              ))}
            </ul>
          </Block>
        </div>
      </div>
      {view.flex && (
        <Disclosure id="party-flex-map" headingLevel={3} title="Your party, through your eyes" summary={view.flex.summary}>
          <div className="mt-2">
            <p className="mb-2 text-sm text-muted-foreground">How much you'll need to flex for each crawler, from both of your strengths.</p>
            <div className="grid gap-3 md:grid-cols-3">
              {view.flex.groups.map((g) => (
                <div key={g.rapport} className="min-w-0 rounded-lg border p-3">
                  <p className="text-sm font-semibold">
                    {g.title} <span className="font-normal text-muted-foreground">({g.label})</span>
                  </p>
                  <p className="text-xs text-muted-foreground">{g.hint}</p>
                  {g.people.length === 0 ? (
                    <p className="mt-1.5 text-sm text-muted-foreground">No one here.</p>
                  ) : (
                    <ul className="mt-1.5 space-y-1 text-sm">
                      {g.people.map((x) => (
                        <li key={x.name}>
                          <Link to={x.href} className="font-medium text-primary hover:underline">
                            {x.name}
                          </Link>
                          <span className="block text-xs text-muted-foreground">{x.why}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </div>
        </Disclosure>
      )}
      {view.synergies && (
        <Disclosure id="my-synergies" headingLevel={3} title="Your synergies" summary={view.synergies.summary}>
            <ul className="mt-2 grid gap-3 text-sm md:grid-cols-3">
              {view.synergies.items.map((s) => (
                <li key={s.pair}>
                  <p className="font-semibold">{s.pair}</p>
                  <p>{s.best}</p>
                  <p className="text-muted-foreground">Watch: {s.watch}</p>
                </li>
              ))}
            </ul>
        </Disclosure>
      )}
      <Disclosure
        id="my-tensions"
        headingLevel={3}
        title="Tensions to manage"
        summary={view.tensions.summary}
      >
          <ul className="mt-2 grid gap-3 text-sm md:grid-cols-3">
            {view.tensions.items.map((t) => (
              <li key={t.label}>
                <p className="font-semibold">{t.label}</p>
                <p className="text-muted-foreground">{t.text}</p>
                <p className="mt-0.5">{t.move}</p>
              </li>
            ))}
          </ul>
      </Disclosure>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <HeartHandshake aria-hidden="true" className="size-3.5" />
        Look after yourself too. Microsoft CARES is there for managers as well.{" "}
        <Link to="/tactics?tab=care" className="text-primary underline-offset-4 hover:underline">
          Care check
        </Link>
        <span aria-hidden="true">·</span>
        <Link to="/handbook" className="text-primary underline-offset-4 hover:underline">
          How it all fits together
        </Link>
      </p>
    </div>
  );
}
