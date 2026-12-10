import { useMemo, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, BookOpen, Clock, Handshake, ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tabs, TabsContent, TabsTrigger } from "@/components/ui/tabs";
import { WrappingTabsList } from "@/components/strengths/wrapping-tabs";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DomainBadge } from "@/components/strengths/primitives";
import { EmailButton } from "@/components/strengths/share-actions";
import { Block, EmailMe, PersonChip, PersonPicker } from "@/components/strengths/tactic-parts";
import { CareTab, CoachingTab, DecisionTab, YourLeadershipTab } from "@/components/strengths/leadership-tools";
import { useKnowledge } from "@/hooks/use-knowledge";
import { WithRoster } from "@/components/strengths/with-roster";
import { useDirectoryPerson, useSignOff } from "@/hooks/use-directory";
import { useRosterChanges } from "@/hooks/use-team-data";
import { useScope, useScopeStage, useTerms } from "@/hooks/use-guilds";
import { STICKY_TITLE } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { TEAMING, phaseName } from "@/lib/coaching";
import { todayIso } from "@/lib/development";
import { noteEmailHtml } from "@/lib/email";
import { FEEDBACK_TOPICS, FRICTION_STEPS, KICKOFF, SAY_IT_STRAIGHT, STEP_IN, WORK_NEEDS, type Exercise, type FeedbackTopic, type Fit } from "@/lib/playbook";
import type { Person, Roster } from "@/lib/roster";
import { pairsText, type ExerciseRoles } from "@/lib/roles";
import { TACTICS_TABS } from "@/lib/features";
import { battleKitName } from "@/lib/boss-words";
import {
  MAX_NEEDS,
  changePlan,
  feedbackPlan,
  frictionPlan,
  meetingKit,
  newcomerView,
  offerEmail,
  staffingPlan,
  themeList,
  type FitView,
} from "@/lib/tactics-plan";
import { fill } from "@/lib/skin";

const TABS = TACTICS_TABS;
type TabId = (typeof TABS)[number]["id"];

/* ---------- Who should take this? ---------- */

function OfferButton({ fit, work, needs }: { fit: Fit; work: string; needs: string }) {
  const dir = useDirectoryPerson(fit.person.name);
  const signOff = useSignOff();
  const offer = offerEmail(fit, work, needs, signOff);
  return (
    <EmailButton
      size="sm"
      variant="ghost"
      label={offer.label}
      draft={{
        title: offer.title,
        description: offer.description,
        defaultTo: dir?.mail ?? "",
        defaultSubject: offer.subject,
        defaultNote: offer.note,
        buildHtml: (note) => noteEmailHtml(note),
      }}
    />
  );
}

function FitCard({ v, work, needs }: { v: FitView; work: string; needs: string }) {
  const { fit, kind, lead, fromReport, pathLabel, capacity } = v;
  return (
    <li className="space-y-1 rounded-lg border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PersonChip person={fit.person} />
        <OfferButton fit={fit} work={work} needs={needs} />
      </div>
      {kind === "natural" ? (
        <p className="text-sm">
          <span className="font-semibold">Natural fit: </span>
          {themeList(fit.natural)}
          {fit.growth.length > 0 && <span className="text-muted-foreground"> · also {themeList(fit.growth)}</span>}
        </p>
      ) : (
        <p className="text-sm">
          <span className="font-semibold">Growth zone: </span>
          {themeList(fit.growth)}. A good stretch with support; pair them with the natural fit.
        </p>
      )}
      {fromReport && (
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">Their report on {lead}: </span>
          {fromReport}
        </p>
      )}
      {pathLabel && (
        <p className="text-sm">
          <span className="font-semibold">Fits their path: </span>
          {pathLabel}. Work like this moves it forward.
        </p>
      )}
      {capacity && <p className="text-sm text-amber-700 dark:text-amber-300">{capacity}</p>}
    </li>
  );
}

function StaffingTab({ people }: { people: Person[] }) {
  const [work, setWork] = useState("");
  const [picked, setPicked] = useState<string[] | null>(null);
  const { of } = useKnowledge();
  const plan = useMemo(() => staffingPlan(people, work, picked, of), [people, work, picked, of]);
  const { needs, result, handOff, needLabel } = plan;
  const setNeeds = (v: string[]) => setPicked(v);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Describe the work, and check the up to three things it needs. You'll get natural fits, a partner who covers the gaps, and someone it would stretch.
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="work-title">The work (optional)</Label>
        <Input
          id="work-title"
          value={work}
          onChange={(e) => setWork(e.target.value)}
          placeholder="Lead the Q3 customer onboarding revamp"
          className="max-w-xl"
          aria-describedby="work-hint"
        />
        <p id="work-hint" className="text-xs text-muted-foreground" aria-live="polite">
          {plan.hint}
          {picked && (
            <button type="button" className="text-primary underline-offset-4 hover:underline" onClick={() => setPicked(null)}>
              Pick from my description again
            </button>
          )}
        </p>
      </div>
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium">What it needs · {needs.length}/{MAX_NEEDS}</legend>
        <ToggleGroup
          type="multiple"
          value={needs}
          onValueChange={(v) => setNeeds(v.slice(0, MAX_NEEDS))}
          className="flex flex-wrap justify-start gap-2"
          aria-label="What the work needs"
        >
          {WORK_NEEDS.map((n) => (
            <ToggleGroupItem
              key={n.id}
              value={n.id}
              variant="outline"
              size="sm"
              disabled={needs.length >= MAX_NEEDS && !needs.includes(n.id)}
              className="rounded-full! border px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            >
              {n.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </fieldset>

      {result && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Block title="Natural fit">
            {plan.natural.length === 0 ? (
              <p className="text-sm text-muted-foreground">{plan.naturalEmpty}</p>
            ) : (
              <ul className="space-y-2">
                {plan.natural.map((v) => (
                  <FitCard key={v.fit.person.name} v={v} work={work} needs={needLabel} />
                ))}
              </ul>
            )}
            {plan.unknownFitNote && <p className="mt-2 text-xs text-muted-foreground">{plan.unknownFitNote}</p>}
          </Block>
          <div className="space-y-4">
            <Block title="Pair with">
              {result.partner ? (
                <div className="space-y-1 rounded-lg border p-3">
                  <PersonChip person={result.partner.fit.person} />
                  <p className="text-sm">{plan.partnerText}</p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{plan.noPartnerText}</p>
              )}
            </Block>
            <Block title="Stretch">
              {plan.stretch.length === 0 ? (
                <p className="text-sm text-muted-foreground">{plan.stretchEmpty}</p>
              ) : (
                <ul className="space-y-2">
                  {plan.stretch.map((v) => (
                    <FitCard key={v.fit.person.name} v={v} work={work} needs={needLabel} />
                  ))}
                </ul>
              )}
            </Block>
            {plan.draining.length > 0 && (
              <Block title="Likely draining">
                <ul className="space-y-2">
                  {plan.draining.map((d) => (
                    <li key={d.person.name} className="space-y-1 rounded-lg border border-dashed p-3">
                      <PersonChip person={d.person} />
                      <p className="text-sm">{d.text}</p>
                    </li>
                  ))}
                </ul>
              </Block>
            )}
            <EmailMe label="Email this to me" heading={plan.emailHeading} subtitle="" sections={plan.sections} />
          </div>
          <div className="rounded-xl border border-primary/40 bg-primary/5 p-4 lg:col-span-2">
            <Block title="Kickoff brief">
              <p className="mb-2 text-sm text-muted-foreground">Agree these before the work starts. Delegate the method, not the clarity.</p>
              <dl className="grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[7rem_1fr]">
                {KICKOFF.map((x) => (
                  <div key={x.label} className="contents">
                    <dt className="font-semibold">{x.label}</dt>
                    <dd>{x.text}</dd>
                  </div>
                ))}
              </dl>
              {handOff.length > 0 && (
                <ul className="mt-2 space-y-1 border-t pt-2 text-sm">
                  {handOff.map((t) => (
                    <li key={t}>
                      <span className="font-semibold">Hand-off: </span>
                      {t}
                    </li>
                  ))}
                </ul>
              )}
            </Block>
          </div>
        </div>
      )}
      <p className="text-xs text-muted-foreground">Check workload and interest too. Strengths show where work comes naturally, not who's free.</p>
    </div>
  );
}

/* ---------- Feedback ---------- */

function FeedbackTab({ people, initial }: { people: Person[]; initial: string }) {
  const [name, setName] = useState(initial);
  const [topic, setTopic] = useState<FeedbackTopic>("commitment");
  const { of, me } = useKnowledge();
  const plan = feedbackPlan(people, name, topic, of, me);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Plan how to frame feedback so it lands with this person. These are conversation prompts, not a script.</p>
      <div className="flex flex-wrap gap-4">
        <PersonPicker id="fb-person" label="Who" people={people} value={name} onChange={setName} />
        <fieldset className="space-y-1.5">
          <legend className="text-sm font-medium">About</legend>
          <RadioGroup value={topic} onValueChange={(v) => setTopic(v as FeedbackTopic)} className="flex flex-wrap gap-x-4 gap-y-2">
            {FEEDBACK_TOPICS.map((x) => (
              <div key={x.id} className="flex items-center gap-2">
                <RadioGroupItem id={`fb-${x.id}`} value={x.id} />
                <Label htmlFor={`fb-${x.id}`} className="font-normal">
                  {x.label}
                </Label>
              </div>
            ))}
          </RadioGroup>
        </fieldset>
      </div>
      {plan && (
        <div className="grid gap-x-8 gap-y-5 rounded-xl border p-4 md:grid-cols-2">
          {plan.sections.map((s) => (
            <Block key={s.title} title={s.title}>
              <ul className="space-y-1 text-sm">
                {s.lines.map((l, i) => (
                  <li key={i}>
                    {l.label && <span className="font-semibold">{l.label}: </span>}
                    {l.text}
                  </li>
                ))}
              </ul>
            </Block>
          ))}
          <div className="md:col-span-2">
            <EmailMe label="Email this to me" heading={plan.emailHeading} subtitle={plan.topicLabel} sections={plan.sections} />
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Friction ---------- */

function FrictionTab({ people, initialA }: { people: Person[]; initialA: string }) {
  const [a, setA] = useState(initialA);
  const [b, setB] = useState("");
  const { of } = useKnowledge();
  const plan = frictionPlan(people, a, b, of);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Pick two people who clash. See where their strengths pull in opposite directions and how to bring them together.</p>
      <div className="flex flex-wrap gap-4">
        <PersonPicker id="fr-a" label={fill("First {crawler}")} people={people} value={a} onChange={setA} />
        <PersonPicker id="fr-b" label={fill("Second {crawler}")} people={people} value={b} onChange={setB} exclude={a} />
      </div>
      {plan && (
        <div className="space-y-4 rounded-xl border p-4">
          {plan.nothingText ? (
            <p className="text-sm">{plan.nothingText}</p>
          ) : !plan.showPullApart ? null : (
            <Block title="Where they pull apart">
              <ul className="space-y-2 text-sm">
                {plan.tensions.map((x) => (
                  <li key={x.key}>
                    <p className="font-semibold">{x.title}</p>
                    <p>{x.where}</p>
                    <p className="text-muted-foreground">
                      <span className="font-medium text-foreground">Bridge: </span>
                      {x.bridge}
                    </p>
                  </li>
                ))}
                {plan.read.axis && (
                  <li>
                    <p className="font-semibold">{plan.read.axis.label}</p>
                    <p>{plan.read.axis.friction}</p>
                  </li>
                )}
              </ul>
            </Block>
          )}
          {plan.mirrorLines.length > 0 && (
            <Block title="Opposite ends">
              <ul className="space-y-1.5 text-sm">
                {plan.mirrorLines.map((m) => (
                  <li key={m.label}>
                    <span className="font-semibold">{m.label}: </span>
                    {m.text}
                  </li>
                ))}
              </ul>
            </Block>
          )}
          {plan.allianceText && (
            <Block title={fill("Their {alliance}")}>
              <p className="text-sm">{plan.allianceText}</p>
            </Block>
          )}
          {plan.partialNote && <p className="text-xs text-muted-foreground">{plan.partialNote}</p>}
          {plan.commonText && (
            <Block title="Common ground">
              <p className="text-sm">{plan.commonText}</p>
            </Block>
          )}
          <Block title="Talking points">
            <ol className="list-decimal space-y-1 pl-5 text-sm">
              {FRICTION_STEPS.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </Block>
          <Block title="When to step in">
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {STEP_IN.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </Block>
          <EmailMe label="Email this to me" heading={plan.emailHeading} subtitle="" sections={plan.sections} />
        </div>
      )}
    </div>
  );
}

/* ---------- Change planner ---------- */

function ChangeTab({ people }: { people: Person[] }) {
  const [what, setWhat] = useState("");
  const plan = useMemo(() => changePlan(people, what), [people, what]);
  const { plans, askFirst } = plan;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Plan how to roll out a change: who will likely welcome it, who needs the reasons, and who needs time.</p>
      <div className="max-w-xl space-y-1.5">
        <Label htmlFor="change-what">What's changing?</Label>
        <Textarea
          id="change-what"
          value={what}
          onChange={(e) => setWhat(e.target.value)}
          rows={2}
          placeholder="Moving to a new ticketing tool in March"
          aria-describedby="change-read"
        />
        <p id="change-read" className="text-xs text-muted-foreground" aria-live="polite">
          {plan.readHint}
        </p>
      </div>
      <ol className="grid gap-3 md:grid-cols-2">
        {plans.map((g, i) => (
          <li key={g.group.id} className="space-y-2 rounded-xl border p-4">
            <p className="font-mono text-xs tracking-[0.2em] text-primary uppercase">Wave {i + 1}</p>
            <h3 className="text-base font-semibold">{g.group.label}</h3>
            <div className="flex flex-wrap gap-1.5">
              {g.people.map((p) => (
                <PersonChip key={p.name} person={p} />
              ))}
            </div>
            <dl className="grid grid-cols-[6.5rem_1fr] gap-x-2 gap-y-1 text-sm">
              <dt className="font-semibold">They need</dt>
              <dd>{g.group.need}</dd>
              {g.tip && (
                <>
                  <dt className="font-semibold">For this change</dt>
                  <dd>{g.tip}</dd>
                </>
              )}
              <dt className="font-semibold">Say</dt>
              <dd>"{g.say}"</dd>
              <dt className="font-semibold">When</dt>
              <dd>{g.timing}</dd>
              <dt className="font-semibold">Their role</dt>
              <dd>{g.group.role}</dd>
            </dl>
          </li>
        ))}
      </ol>
      {askFirst.length > 0 && (
        <div className="space-y-2 rounded-xl border border-dashed p-4">
          <h3 className="text-base font-semibold">Ask first</h3>
          <div className="flex flex-wrap gap-1.5">
            {askFirst.map((p) => (
              <PersonChip key={p.name} person={p} />
            ))}
          </div>
          <p className="text-sm">{plan.askFirstText}</p>
        </div>
      )}
      <div className="rounded-xl border border-primary/40 bg-primary/5 p-4">
        <Block title="Say it straight">
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {SAY_IT_STRAIGHT.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </Block>
      </div>
      <EmailMe label="Email the plan to me" heading={plan.emailHeading} subtitle={plan.emailSubtitle} sections={plan.sections} />
      <p className="text-xs text-muted-foreground">Groups are a starting point from each person's strengths. Adjust for what you know about them.</p>
    </div>
  );
}

/* ---------- New crawler ---------- */

function NewcomerTab({ roster, initial }: { roster: Roster; initial: string }) {
  const { party } = useTerms();
  const people = roster.people;
  const [name, setName] = useState(initial || people[people.length - 1]?.name || "");
  const view = newcomerView(roster, name, party);
  const { pair } = useRosterChanges();
  const { of } = useKnowledge();

  function makeBuddies(b: string) {
    pair.mutate(
      { a: name, b, date: todayIso() },
      {
        onSuccess: () => toast.success(fill("Onboarding {alliance} formed"), { description: `${name} + ${b}` }),
        onError: () => toast.error("Couldn't update the roster in OneDrive. Try again."),
      },
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{fill`See what someone new adds to the ${party}, who should be their buddy, and what to ask in your first {duel:plain}.`}</p>
      <PersonPicker id="nc-person" label={fill("New {crawler}")} people={people} value={name} onChange={setName} />
      {view && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-4 rounded-xl border p-4">
            <Block title="What they add">
              {view.depthTop && <p className="mb-2 text-xs text-muted-foreground">{view.depthNote}</p>}
              {view.addsEmpty ? (
                <p className="text-sm">{view.addsEmpty}</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {view.adds.map((x) => (
                    <li key={x.domain} className="flex flex-wrap items-center gap-2">
                      <DomainBadge domain={x.domain} />
                      {x.text}
                    </li>
                  ))}
                  {view.uniqueText && (
                    <li>
                      <span className="font-semibold">Only one in the {party} with: </span>
                      {view.uniqueText}
                    </li>
                  )}
                </ul>
              )}
            </Block>
            {view.commonText && (
              <Block title={`Shared with the ${party}`}>
                <p className="text-sm">{view.commonText}</p>
              </Block>
            )}
            <Block title={fill("First {duel:plain} questions")}>
              <ol className="list-decimal space-y-1 pl-5 text-sm">
                {view.questions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ol>
            </Block>
          </div>
          <div className="space-y-2 rounded-xl border p-4">
            <Block title="Onboarding buddy">
              {view.buddies.length === 0 ? (
                <p className="text-sm text-muted-foreground">{fill("No clear buddy match yet. Add more {crawler:many}, or pick someone they'll work with closely.")}</p>
              ) : (
                <ul className="space-y-2">
                  {view.buddies.map((b) => (
                    <li key={b.person.name} className="space-y-1 rounded-lg border p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <PersonChip person={b.person} />
                        {view.allied.has(b.person.name) ? (
                          <span className="text-xs text-muted-foreground">{fill("Already an active {alliance}")}</span>
                        ) : (
                          <Button size="sm" variant="outline" disabled={pair.isPending} onClick={() => makeBuddies(b.person.name)}>
                            <Handshake aria-hidden="true" className="size-4" />
                            {fill("Form {alliance}")}
                          </Button>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground">{b.why}</p>
                      {of(b.person).path === "guide" && (
                        <p className="text-sm">
                          <span className="font-semibold">{fill("On the {Guide} path: ")}</span>
                          {fill("onboarding a new {crawler} is one of their next moves.")}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Block>
            <Block title={`First 90 days · ${TEAMING.map((t) => t.game).join(", ")}`}>
              <ol className="space-y-2">
                {view.plan90.map((ph) => (
                  <li key={ph.phase} className="rounded-lg border p-3">
                    <p className="text-sm font-semibold">
                      {phaseName(ph.phase)} <span className="font-normal text-muted-foreground">· {ph.when}</span>
                    </p>
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
                      {ph.steps.map((st) => (
                        <li key={st}>{st}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
              {view.depthPlan && <p className="mt-1 text-xs text-muted-foreground">{view.depthNote}</p>}
            </Block>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Party meeting kit ---------- */

function ExerciseCard({ e, recommended, roles }: { e: Exercise; recommended?: boolean; roles?: ExerciseRoles }) {
  const { party } = useTerms();
  return (
    <li className="space-y-2 rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">{e.title}</h3>
        <span className="flex flex-wrap items-center gap-2">
          <span
            className="rounded-full border border-primary/40 px-2 py-0.5 text-xs font-medium text-primary"
            title={`${phaseName(e.phase)}: ${TEAMING.find((t) => t.id === e.phase)!.what}`}
          >
            {TEAMING.find((t) => t.id === e.phase)!.game}
            <span className="sr-only"> ({TEAMING.find((t) => t.id === e.phase)!.label})</span>
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Clock aria-hidden="true" className="size-3.5" />
            {e.minutes} min
          </span>
        </span>
      </div>
      <p className="text-sm text-muted-foreground">{e.why}</p>
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        {e.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      {roles && (roles.facilitator || roles.pairs.length > 0) && (
        <dl className="space-y-1 border-t pt-2 text-sm">
          {roles.facilitator && (
            <div>
              <dt className="inline font-semibold">Facilitator: </dt>
              <dd className="inline">
                {roles.facilitator.person.name} ({roles.facilitator.practice.charAt(0).toLowerCase() + roles.facilitator.practice.slice(1)}
                {roles.facilitator.themes.length ? `: ${roles.facilitator.themes.join(", ")}` : ""})
              </dd>
            </div>
          )}
          {roles.pairs.length > 0 && (
            <div>
              <dt className="inline font-semibold">{roles.pairKind === "opposites" ? "Pairs with opposite styles: " : "Pairs that complement: "}</dt>
              <dd className="inline">{pairsText(roles.pairs)}</dd>
            </div>
          )}
        </dl>
      )}
      {recommended && <p className="text-xs text-primary">Recommended for your {party}</p>}
    </li>
  );
}

/** "session zero (Align), spotlight (Act), and stars and wishes (Adapt)", in the Skin's words. */
const phaseList = () => {
  const names = TEAMING.map((t) => phaseName(t.id)).map((s) => s.charAt(0).toLowerCase() + s.slice(1));
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
};

export function MeetingTab({ people }: { people: Person[] }) {
  const { party } = useTerms();
  const { stage } = useScopeStage();
  const { picks, roleFor, rest, stageLabel, coverageNote, sections, emailSubtitle } = useMemo(() => meetingKit(people, stage), [people, stage]);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {fill("Short exercises for {battle:many,plain}, picked for your ")}{party}'s strengths mix
        {stageLabel ? ` and its ${stageLabel.toLowerCase()} stage` : ""}, with a mix of {phaseList()}.
        {!stageLabel && fill(" Set the stage under {Party} insights on the overview page for better picks.")} {coverageNote}
      </p>
      <ul className="grid gap-3 lg:grid-cols-3">
        {picks.map((e) => (
          <ExerciseCard key={e.id} e={e} recommended roles={roleFor.get(e.id)} />
        ))}
      </ul>
      <EmailMe label="Email these to me" heading={battleKitName()} subtitle={emailSubtitle} sections={sections} />
      <details className="rounded-xl border p-4">
        <summary className="cursor-pointer text-sm font-semibold">More exercises · {rest.length}</summary>
        <ul className="mt-3 grid gap-3 lg:grid-cols-2">
          {rest.map((e) => (
            <ExerciseCard key={e.id} e={e} />
          ))}
        </ul>
      </details>
    </div>
  );
}

/* ---------- Page ---------- */

function TacticsView({ roster }: { roster: Roster }) {
  const { guild } = useScope();
  const [params, setParams] = useSearchParams();
  const tabParam = params.get("tab");
  const tab: TabId = TABS.some((t) => t.id === tabParam) ? (tabParam as TabId) : "staffing";
  const known = (n: string | null) => (n && roster.people.some((p) => p.name === n) ? n : "");
  const person = known(params.get("person"));
  const a = known(params.get("a"));
  // Boss Rooms and the Battle kit moved to Encounters; old links still land there.
  // wording-ok: a route path, never shown
  if (tabParam === "boss" || tabParam === "meeting") return <Navigate to={`/encounters?tab=${tabParam}`} replace />;

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <div className={cn("flex flex-wrap items-center justify-between gap-3", STICKY_TITLE)}>
        <div>
          <h1 className="text-xl font-black tracking-[0.12em] uppercase">Tactics</h1>
          <p className="text-sm text-muted-foreground">
            {guild ? fill`Grow ${guild.name}: its people, its {alliance:many} and the {guild}.` : fill("Grow your people, your {alliance:many} and the {party}.")}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/handoff">
            <ScrollText aria-hidden="true" className="size-4" />
            Handoff guide
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </Button>
      </div>
      <Tabs
        value={tab}
        onValueChange={(v) => setParams((p) => {
          const next = new URLSearchParams(p);
          next.set("tab", v);
          return next;
        }, { replace: true })}
      >
        <WrappingTabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t.id} value={t.id}>
              {t.label}
            </TabsTrigger>
          ))}
        </WrappingTabsList>
        <div className="mt-3 rounded-xl border bg-card p-4">
          <TabsContent value="staffing">
            <StaffingTab people={roster.people} />
          </TabsContent>
          <TabsContent value="coaching">
            <CoachingTab people={roster.people} initial={person || roster.people[0]?.name || ""} />
          </TabsContent>
          <TabsContent value="decision">
            <DecisionTab people={roster.people} />
          </TabsContent>
          <TabsContent value="care">
            <CareTab people={roster.people} />
          </TabsContent>
          <TabsContent value="you">
            <YourLeadershipTab />
          </TabsContent>
          <TabsContent value="feedback">
            <FeedbackTab people={roster.people} initial={person || roster.people[0]?.name || ""} />
          </TabsContent>
          <TabsContent value="friction">
            <FrictionTab people={roster.people} initialA={a} />
          </TabsContent>
          <TabsContent value="change">
            <ChangeTab people={roster.people} />
          </TabsContent>
          <TabsContent value="newcomer">
            <NewcomerTab roster={roster} initial={person} />
          </TabsContent>
        </div>
      </Tabs>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <BookOpen aria-hidden="true" className="size-3.5" />
        Suggestions describe how people tend to work, not performance. Use them alongside what you know.
      </p>
    </div>
  );
}

export function TacticsPage() {
  return <WithRoster>{(roster) => <TacticsView roster={roster} />}</WithRoster>;
}
