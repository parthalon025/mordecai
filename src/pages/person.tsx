import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { BossRecordCard } from "@/components/boss/record";
import { CalledUponCard } from "@/components/boss/summary";
import { Private } from "@/components/strengths/private";
import { ClassTag } from "@/components/strengths/easter-eggs";
import { Link, useNavigate, useParams } from "react-router-dom";
import { parseISO } from "date-fns";
import { toast } from "sonner";
import { Bot, CalendarDays, ChevronDown, ClipboardList, Pencil, Save, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ConnectorErrorState } from "@/components/states";
import { Avatar, DomainBadge, DomainDot, OverdueBadge, RankChip, StatusBadge } from "@/components/strengths/primitives";
import { WithRoster } from "@/components/strengths/with-roster";
import { PersonWheel, WheelLegend } from "@/components/strengths/strength-wheel";
import { EmailButton, ShareActions } from "@/components/strengths/share-actions";
import { CheckInCalendar } from "@/components/strengths/checkin-calendar";
import { ManagerLens, OneOnOnePrep, ReportInsights } from "@/components/strengths/person-insights";
import { OneOnOneNotes, RecognitionCard } from "@/components/strengths/person-notes";
import { PersonGuilds } from "@/components/strengths/person-guilds";
import { Deferred } from "@/components/strengths/deferred";
import { ClassChip } from "@/components/strengths/easter-eggs";
import { ConnectPrepCard, PersonLeadership } from "@/components/strengths/leadership";
import { performanceConversation } from "@/lib/company-model";
import { expectationsFrame } from "@/lib/leadership";
import { PathCard } from "@/components/strengths/path-card";
import { CampaignLogCard, SheetGroup, SheetJumpBar } from "@/components/strengths/crawler-depth";
import { SynergiesCard } from "@/components/strengths/synergy-cards";
import { campaignName, isCampaignQuest, pathById } from "@/lib/paths";
import { notesFor } from "@/lib/manager-notes";
import { insightsFor, type PersonInsights } from "@/lib/insights-store";
import { THEME_COACHING } from "@/lib/coaching";
import { useCrawlerResolution, useSignOff } from "@/hooks/use-directory";
import { useInsights, useNotes, useNotesChanges, usePlans, useSavePlan } from "@/hooks/use-team-data";
import { RemoveCrawlerDialog } from "@/components/strengths/remove-crawler-dialog";
import { PickInEntraDialog } from "@/components/strengths/pick-in-entra-dialog";
import { PLAN_STATUSES, STATUS_LABEL, emptyPlan, formatDate, isOverdue, type DevelopmentPlan, type PlanStatus, checkInPhrase } from "@/lib/development";
import { dayOf, localToday } from "@/lib/day";
import { all34EmailHtml, personEmailHtml } from "@/lib/email";
import { THEME_GUIDE } from "@/lib/theme-guide";
import { useAppStore } from "@/lib/store";
import { DOMAINS, DOMAIN_HEX, DOMAIN_STYLE, firstName, personHref, type Person, type Roster } from "@/lib/roster";
import {
  allySuggestions,
  askAll34Email,
  claimRows,
  cleanQuest,
  fullRanking,
  questForm,
  questLogLine,
  questStart,
  sheetExtras,
  sheetHeader,
  signatureThemes,
  summaryEmail,
  tacticsLinks,
} from "@/lib/crawler-sheet";
import { cn } from "@/lib/utils";
import { fittedPdfOptions } from "@/lib/pdf-fit";
import { CrawlerLoot } from "@/components/strengths/loot-card";
import { useLootActions } from "@/hooks/use-loot";
import type { QuestDraft } from "@/lib/store";
import { DisclosureControls } from "@/components/strengths/disclosure";
import { fill, glossed } from "@/lib/skin";
import { GESTALT_SET_UP } from "@/lib/gestalt-settings";

const NO_PARTNER = "__none";

/* ---------- Hero: fingerprint + signature themes (Name it) ---------- */

function Hero({ person }: { person: Person }) {
  const { top5, top10 } = signatureThemes(person);
  return (
    <section aria-labelledby="name-heading" className="overflow-hidden rounded-xl bg-zinc-950 text-zinc-50 ring-1 ring-zinc-800">
      <div className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:p-7">
        <figure className="flex flex-col items-center gap-3">
          <figcaption className="sr-only">Strengths fingerprint</figcaption>
          <div className="w-full max-w-[520px]">
            <PersonWheel person={person} />
          </div>
          <WheelLegend mode="person" />
        </figure>

        <div className="flex min-w-0 flex-col gap-5">
          <h2 id="name-heading" className="font-mono text-sm font-semibold tracking-[0.2em] text-amber-300 uppercase">
            {fill("{Crawler} stats · signature themes")}
          </h2>
          <ol className="space-y-4">
            {top5.map((t) => (
              <li key={t.theme} className="flex gap-4">
                <span
                  className="w-9 shrink-0 text-right text-4xl leading-none font-black tabular-nums"
                  style={{ color: DOMAIN_HEX[t.domain].bright }}
                >
                  {t.rank}
                </span>
                <span className="min-w-0 border-l border-zinc-800 pl-4">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-xl font-bold text-white">{t.theme}</span>
                    <span className="text-xs font-medium" style={{ color: DOMAIN_HEX[t.domain].bright }}>
                      {t.domain}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-sm text-zinc-300">{THEME_GUIDE[t.theme]?.summary}</span>
                </span>
              </li>
            ))}
          </ol>
          <dl className="grid grid-cols-2 gap-3 border-t border-zinc-800 pt-4 sm:grid-cols-4">
            {DOMAINS.map((d) => (
              <div key={d}>
                <dt className="text-xs text-zinc-400">{d}</dt>
                <dd className="text-2xl font-extrabold tabular-nums" style={{ color: DOMAIN_HEX[d].bright }}>
                  {top10[d]}
                  <span className="ml-1 text-xs font-medium text-zinc-400">of top 10</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

/* ---------- Claim it ---------- */

function ClaimIt({ person, insights }: { person: Person; insights: PersonInsights | undefined }) {
  const rows = claimRows(person, insights);
  return (
    <section aria-labelledby="claim-heading" className="rounded-xl border bg-card">
      <h2 id="claim-heading" className="border-b px-4 py-3 text-base font-semibold">
        Claim it
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th scope="col" className="w-40 px-4 py-2 font-medium">Theme</th>
              <th scope="col" className="px-4 py-2 font-medium">At its best</th>
              <th scope="col" className="px-4 py-2 font-medium">Watch for</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.theme} className="border-t align-top">
                <th scope="row" className="px-4 py-3 text-left font-semibold">
                  <span className="flex items-center gap-2">
                    <DomainDot domain={t.domain} />
                    {t.theme}
                  </span>
                </th>
                <td className="px-4 py-3">{t.best}</td>
                <td className="px-4 py-3">{t.watch}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function FullRanking({ person }: { person: Person }) {
  const [open, setOpen] = useState(false);
  const { count, rest, range } = fullRanking(person);
  return (
    <section aria-labelledby="ranking-heading" className="rounded-xl border bg-card p-4 lg:self-start">
      <h2 id="ranking-heading" className="text-base font-semibold">
        All themes <span className="font-normal text-muted-foreground">· {count} ranked</span>
      </h2>
      {rest.length > 0 && (
        <Collapsible open={open} onOpenChange={setOpen}>
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" aria-expanded={open} className="-ml-2 mt-1" data-pdf-exclude>
              <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform", open && "rotate-180")} />
              {open ? "Hide" : "Show"} {range}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ol className="mt-1 divide-y text-sm">
              {rest.map((t) => (
                <li key={t.theme} className="flex items-center gap-3 py-1.5">
                  <RankChip rank={t.rank} domain={t.domain} />
                  <span className="flex-1 font-medium">{t.theme}</span>
                  <span className={cn("text-xs", DOMAIN_STYLE[t.domain].text)}>{DOMAIN_STYLE[t.domain].short}</span>
                </li>
              ))}
            </ol>
          </CollapsibleContent>
        </Collapsible>
      )}
    </section>
  );
}

/* ---------- Aim it: plan form (in a dialog) ---------- */

function PlanForm({
  person,
  roster,
  initial,
  onDone,
  onSaved,
  saved,
}: {
  person: Person;
  roster: Roster;
  initial: DevelopmentPlan;
  onDone: () => void;
  /** Runs after a successful save, before the form closes. */
  onSaved?: () => void;
  /** What's on file, when the form opens with suggested changes already filled in. */
  saved?: DevelopmentPlan;
}) {
  const save = useSavePlan();
  const { logQuest: log } = useNotesChanges();
  const [draft, setDraft] = useState<DevelopmentPlan>(initial);
  const [dateOpen, setDateOpen] = useState(false);
  const set = <K extends keyof DevelopmentPlan>(k: K, v: DevelopmentPlan[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const before = saved ?? initial;
  const { leadOptions: top10, partners: teammates, emailError, canSave } = questForm(person, roster, draft, before, save.isPending);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSave) return;
    const plan = cleanQuest(draft, new Date().toISOString());
    const logLine = questLogLine(before, plan);
    save.mutate(plan, {
      onSuccess: () => {
        // A private line in their campaign log; a failed log write doesn't undo the quest.
        if (logLine) log.mutate({ name: person.name, date: localToday(), text: logLine });
        toast.success(fill("{Quest} log updated"), { description: fill`${person.name}'s {quest} is saved.` });
        onSaved?.();
        onDone();
      },
      onError: (err) => {
        console.error("save plan failed", err);
        toast.error(fill("Couldn't save the {quest} to OneDrive. Try again."));
      },
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="goal">Goal</Label>
        <Input id="goal" required value={draft.goal} onChange={(e) => set("goal", e.target.value)} placeholder="Outcome they are working toward" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="key-result">Key result (OKR)</Label>
        <Input
          id="key-result"
          value={draft.keyResult}
          onChange={(e) => set("keyResult", e.target.value)}
          placeholder="e.g. KR2: Raise customer adoption to 80%"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="lead-theme">Lead with</Label>
          <Select value={draft.leadTheme} onValueChange={(v) => set("leadTheme", v)}>
            <SelectTrigger id="lead-theme" className="w-full">
              <SelectValue placeholder="Choose a top-10 theme" />
            </SelectTrigger>
            <SelectContent>
              {top10.map((t) => (
                <SelectItem key={t.theme} value={t.theme}>
                  {t.rank}. {t.theme}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="partner">Partner</Label>
          <Select
            value={draft.partner || NO_PARTNER}
            onValueChange={(v) => set("partner", v === NO_PARTNER ? "" : v)}
            disabled={teammates.length === 0}
          >
            <SelectTrigger id="partner" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_PARTNER}>No partner</SelectItem>
              {teammates.map((p) => (
                <SelectItem key={p.name} value={p.name}>
                  <span className="flex items-center gap-2">
                    {p.name}
                    <ClassTag domain={p.dominantDomains[0]} />
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {draft.leadTheme && THEME_COACHING[draft.leadTheme] && (
        <div className="flex flex-wrap items-start gap-2 rounded-md border border-dashed px-3 py-2 text-sm">
          <span className="min-w-0 flex-1">
            <span className="font-medium">Idea for {draft.leadTheme}: </span>
            {THEME_COACHING[draft.leadTheme]!.quest}
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => set("approach", THEME_COACHING[draft.leadTheme]!.quest)}
          >
            Use idea
          </Button>
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="approach">How they'll use it</Label>
        <Textarea id="approach" rows={3} value={draft.approach} onChange={(e) => set("approach", e.target.value)} placeholder="Specific actions, projects or habits" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label id="check-in-label">Next check-in</Label>
          <div className="flex items-center gap-2">
            <Popover open={dateOpen} onOpenChange={setDateOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  aria-labelledby="check-in-label check-in-value"
                  className="flex-1 justify-start font-normal"
                >
                  <CalendarDays aria-hidden="true" className="size-4" />
                  <span id="check-in-value">{formatDate(draft.checkIn, "EEE, MMM d, yyyy") || "Pick a date"}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={draft.checkIn ? parseISO(draft.checkIn) : undefined}
                  onSelect={(d) => {
                    set("checkIn", d ? dayOf(d) : "");
                    setDateOpen(false);
                  }}
                />
              </PopoverContent>
            </Popover>
            {draft.checkIn && (
              <Button type="button" variant="ghost" size="icon" aria-label="Clear check-in date" onClick={() => set("checkIn", "")}>
                <X aria-hidden="true" className="size-4" />
              </Button>
            )}
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="plan-email">Their email</Label>
          <Input
            id="plan-email"
            type="email"
            value={draft.email}
            onChange={(e) => set("email", e.target.value)}
            placeholder="name@contoso.com"
            aria-invalid={!!emailError}
            aria-describedby={emailError ? "plan-email-error" : undefined}
          />
          {emailError && (
            <p id="plan-email-error" className="text-xs font-medium text-destructive">
              {emailError}
            </p>
          )}
        </div>
      </div>
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium">Status</legend>
        <RadioGroup value={draft.status} onValueChange={(v) => set("status", v as PlanStatus)} className="flex flex-wrap gap-x-4 gap-y-2 pt-2">
          {PLAN_STATUSES.map((s) => (
            <div key={s} className="flex items-center gap-2">
              <RadioGroupItem id={`status-${s}`} value={s} />
              <Label htmlFor={`status-${s}`} className="font-normal">
                {STATUS_LABEL[s]}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </fieldset>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={save.isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={!canSave}>
          <Save aria-hidden="true" className="size-4" />
          {save.isPending ? "Saving…" : fill("Save {quest}")}
        </Button>
      </DialogFooter>
    </form>
  );
}

/* ---------- Aim it: read view ---------- */

function AimIt({
  person,
  roster,
  plan,
  state,
  directoryMail,
}: {
  person: Person;
  roster: Roster;
  plan?: DevelopmentPlan;
  state: ReturnType<typeof usePlans>;
  directoryMail: string;
}) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);
  const [prefill, setPrefill] = useState<QuestDraft | null>(null);
  const draft = useAppStore((s) => s.questDraft);
  const setDraft = useAppStore((s) => s.setQuestDraft);
  const sectionRef = useRef<HTMLElement>(null);
  const edit = () => {
    setPrefill(null);
    setSession((s) => s + 1);
    setOpen(true);
  };
  // A quest idea claimed from a loot box opens here, filled in, once the plans have loaded.
  useEffect(() => {
    if (!draft || draft.person !== person.name || !state.isSuccess) return;
    setDraft(null);
    setPrefill(draft);
    setSession((s) => s + 1);
    setOpen(true);
    sectionRef.current?.scrollIntoView({ block: "center" });
  }, [draft, person.name, state.isSuccess, setDraft]);
  const lootActions = useLootActions();
  const { base, initial, lead } = questStart(person, plan, emptyPlan(person.name), directoryMail, prefill);

  return (
    <section ref={sectionRef} aria-labelledby="aim-heading" className="rounded-xl border bg-card lg:self-start">
      <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <h2 id="aim-heading" className="text-base font-semibold">
          Aim it <span className="font-normal text-muted-foreground">{fill("· {quest}")}</span>
        </h2>
        {state.isSuccess && plan && (
          <Button variant="outline" size="sm" onClick={edit} data-pdf-exclude>
            <Pencil aria-hidden="true" className="size-4" />
            {fill("Edit {quest}")}
          </Button>
        )}
      </div>
      <div className="p-4">
        {state.isPending ? (
          <div role="status" aria-label={fill("Loading {quest}")} className="space-y-3">
            <Skeleton className="h-7 w-2/3" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : state.isError ? (
          <ConnectorErrorState
            error={state.error}
            connector="OneDrive for Business"
            className="py-6"
            action={
              <Button variant="outline" size="sm" onClick={() => state.refetch()}>
                Try again
              </Button>
            }
          />
        ) : !plan ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <ClipboardList aria-hidden="true" className="size-10 text-muted-foreground" />
            <p className="font-medium">{fill("No {quest} yet")}</p>
            <Button onClick={edit} data-pdf-exclude>
              {fill("Start {quest}")}
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={plan.status} />
              {isOverdue(plan) && <OverdueBadge />}
              {plan.checkIn && (
                <span className="inline-flex items-center gap-1.5 text-sm">
                  <CalendarDays aria-hidden="true" className="size-4 text-muted-foreground" />
                  {checkInPhrase(plan)} {formatDate(plan.checkIn, "EEE, MMM d, yyyy")}
                </span>
              )}
              <CheckInCalendar plan={plan} email={plan.email || directoryMail} />
            </div>
            {plan.keyResult && (
              <p className="text-sm">
                <span className="text-muted-foreground">Key result · </span>
                <span className="font-medium">{plan.keyResult}</span>
              </p>
            )}
            <p className="text-xl font-bold tracking-tight">{plan.goal}</p>
            {isCampaignQuest(plan.goal, plan.approach) && (
              <button
                type="button"
                data-pdf-exclude
                className="text-sm text-primary underline-offset-4 hover:underline"
                onClick={() => document.getElementById("path-heading")?.scrollIntoView({ behavior: "smooth", block: "start" })}
              >
                From {firstName(person.name)}'s path
              </button>
            )}
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              {plan.leadTheme && (
                <div>
                  <dt className="text-xs text-muted-foreground">Lead with</dt>
                  <dd className="mt-1">
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold text-white"
                      style={{ background: lead ? DOMAIN_HEX[lead.domain].strong : "#3f3f46" }}
                    >
                      {lead ? `${lead.rank} · ` : ""}
                      {plan.leadTheme}
                    </span>
                  </dd>
                </div>
              )}
              {plan.partner && (
                <div>
                  <dt className="text-xs text-muted-foreground">Partner</dt>
                  <dd className="mt-1 font-medium">
                    <Link to={personHref(plan.partner)} className="hover:underline">
                      {plan.partner}
                    </Link>
                  </dd>
                </div>
              )}
              {plan.approach && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">How they'll use it</dt>
                  <dd className="mt-1 whitespace-pre-wrap">{plan.approach}</dd>
                </div>
              )}
            </dl>
            {formatDate(plan.updatedAt, "MMM d, yyyy") && (
              <p className="text-xs text-muted-foreground">Last saved {formatDate(plan.updatedAt, "MMM d, yyyy")}</p>
            )}
          </div>
        )}
      </div>

      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setPrefill(null);
        }}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{plan ? fill("Edit {quest}") : fill("Start {quest:a}")}</DialogTitle>
            <DialogDescription>{person.name} · saved to your OneDrive</DialogDescription>
          </DialogHeader>
          {prefill && (
            <p className="rounded-md border border-primary/40 bg-primary/5 p-2 text-xs">
              {fill("From {lootBox:a}: Gestalt's {quest} idea is filled in. Adjust it, then save to claim the box.")}
            </p>
          )}
          <PlanForm
            key={session}
            person={person}
            roster={roster}
            initial={initial}
            saved={prefill ? base : undefined}
            onSaved={prefill?.box ? () => lootActions.claimQuest(prefill.box!) : undefined}
            onDone={() => {
              setOpen(false);
              setPrefill(null);
            }}
          />
        </DialogContent>
      </Dialog>
    </section>
  );
}

/* ---------- Coaching side panel ---------- */

function PartnerSuggestions({ person, roster }: { person: Person; roster: Roster }) {
  const allies = useMemo(() => allySuggestions(person, roster), [roster, person]);
  return (
    <section aria-labelledby="partners-heading" className="rounded-xl border bg-card p-4" data-pdf-exclude>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="partners-heading" className="text-base font-semibold">Possible allies</h2>
        <Link to="/partnerships" className="text-sm text-primary underline-offset-4 hover:underline" data-pdf-exclude>
          {fill("All {alliance:many}")}
        </Link>
      </div>
      {allies.empty ? (
        <p className="text-sm">{allies.empty}</p>
      ) : (
        <ul className="divide-y text-sm">
          {allies.items.map(({ key, other, detail }) => (
            <li key={key} className="flex items-start gap-3 py-2">
              <Avatar name={other.name} size="md" domain={other.dominantDomains[0]} />
              <div className="min-w-0">
                <Link to={personHref(other.name)} className="font-medium hover:underline">
                  {other.name}
                </Link>
                <p className="text-xs text-muted-foreground">{detail}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ---------- Page ---------- */

function TacticsFor({ person, roster }: { person: Person; roster: Roster }) {
  const first = firstName(person.name);
  const links = tacticsLinks(person, roster);
  return (
    <nav aria-labelledby="tactics-for-heading" className="rounded-xl border bg-card p-4" data-pdf-exclude>
      <h2 id="tactics-for-heading" className="text-base font-semibold">
        Tactics for {first}
      </h2>
      <ul className="mt-2 space-y-1">
        {links.map((l) => (
          <li key={l.to}>
            <Link to={l.to} className="text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
              {l.label}
            </Link>
          </li>
        ))}
        <li>
          <a
            href="#path-heading"
            onClick={(e) => {
              e.preventDefault();
              document.getElementById("path-heading")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
            className="text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            {first}{`'s path and ${campaignName()}`}
          </a>
        </li>
      </ul>
    </nav>
  );
}

function PersonView({ roster }: { roster: Roster }) {
  const { name } = useParams();
  const navigate = useNavigate();
  const openAgent = useAppStore((s) => s.openAgent);
  const reportRef = useRef<HTMLDivElement>(null);
  const plans = usePlans();
  const person = roster.people.find((p) => p.name === name) ?? roster.people[0]!;
  const plan = plans.data?.find((p) => p.person === person.name);
  const insightsQuery = useInsights();
  const personInsights = insightsFor(insightsQuery.data, person.name);
  const first = firstName(person.name);
  const resolution = useCrawlerResolution(person);
  const dirPerson = resolution.data?.status === "found" ? resolution.data.person : undefined;
  const signOff = useSignOff();
  const recipient = plan?.email || dirPerson?.mail || "";
  const [removing, setRemoving] = useState(false);
  const [picking, setPicking] = useState(false);
  const notesQ = useNotes();
  const myPath = pathById(notesFor(notesQ.data, person.name).path?.id);
  const [includePath, setIncludePath] = useState(false);
  const header = sheetHeader(person, roster, resolution.data, resolution.unreachable);
  const ask34 = askAll34Email(person, signOff);
  const summary = summaryEmail(person, signOff);
  return (
    <div className="p-4 lg:p-6">
      <div ref={reportRef} className="space-y-4 bg-background">
        <header className="flex flex-wrap items-center gap-4">
          <Avatar name={person.name} size="lg" domain={person.dominantDomains[0]} className="ring-4 ring-background shadow-md" />
          <div className="min-w-0 flex-1">
            <p className="font-mono text-xs tracking-[0.25em] text-primary uppercase">{fill("{Crawler}")}</p>
            <h1 className="wrap-anywhere text-2xl font-black tracking-wide">{person.name}</h1>
            {header.directoryLine && <p className="wrap-anywhere text-sm text-muted-foreground">{header.directoryLine}</p>}
            {header.pickOffer && (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground" data-pdf-exclude data-testid="pick-offer">
                <p className="min-w-0 flex-1 basis-60">{header.pickOffer.text}</p>
                {header.pickOffer.action && (
                  <Button type="button" size="sm" variant="outline" onClick={() => setPicking(true)}>
                    {header.pickOffer.action}
                  </Button>
                )}
              </div>
            )}
            <PickInEntraDialog person={person} open={picking} onOpenChange={setPicking} />
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {person.dominantDomains.map((d) => (
                <DomainBadge key={d} domain={d} />
              ))}
              <ClassChip domain={person.dominantDomains[0]} />
              {header.partialBadge && (
                <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-950 dark:bg-amber-950 dark:text-amber-100">
                  {header.partialBadge}
                </span>
              )}
              <span className="text-xs text-muted-foreground">{header.consent}</span>
            </div>
            <PersonGuilds person={person} />
          </div>
          <div className="flex flex-wrap items-start gap-2" data-pdf-exclude>
            {header.canSwitch && (
              <Select value={person.name} onValueChange={(v) => navigate(personHref(v))}>
                <SelectTrigger aria-label={fill("{Crawler}")} className="w-52">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {roster.people.map((p) => (
                    <SelectItem key={p.name} value={p.name}>
                      <span className="flex items-center gap-2">
                        {p.name}
                        <ClassTag domain={p.dominantDomains[0]} />
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {header.partialBadge && (
              <EmailButton
                label="Ask for All 34"
                draft={{
                  title: ask34.title,
                  description: ask34.description,
                  defaultTo: recipient,
                  defaultSubject: ask34.subject,
                  defaultNote: ask34.note,
                  buildHtml: (note) => all34EmailHtml(note),
                }}
              />
            )}
            <Button variant="ghost" onClick={() => setRemoving(true)}>
              <Trash2 aria-hidden="true" className="size-4" />
              Remove
            </Button>
            <RemoveCrawlerDialog person={person} open={removing} onOpenChange={setRemoving} onRemoved={() => { setRemoving(false); navigate("/"); }} />
            {GESTALT_SET_UP && (
              <Button variant="outline" onClick={() => openAgent(`How should I coach ${person.name} based on their strengths?`)}>
                <Bot aria-hidden="true" className="size-4" />
                Ask about {first}
              </Button>
            )}
            <ShareActions
              emailLabel={summary.label}
              draft={{
                title: summary.title,
                description: summary.description,
                defaultTo: recipient,
                defaultSubject: summary.subject,
                defaultNote: summary.note,
                buildHtml: (note, attached) => personEmailHtml(person, plan, note, attached, sheetExtras(person, roster, includePath ? (myPath ?? null) : null)),
                extra: myPath ? (
                  <div className="flex items-start gap-2">
                    <Checkbox id="share-path" checked={includePath} onCheckedChange={(v) => setIncludePath(v === true)} className="mt-0.5" />
                    <Label htmlFor="share-path" className="font-normal">
                      Include what they told you they want next ({myPath.label.toLowerCase()}). Off by default: it's from your private notes.
                    </Label>
                  </div>
                ) : undefined,
                pdf: { targetRef: reportRef, fileName: `${person.name} strengths summary`, options: fittedPdfOptions(reportRef) },
              }}
            />
          </div>
        </header>

        <SheetJumpBar first={first} />
        <DisclosureControls className="-mb-2 justify-end" />

        <SheetGroup id="sheet">
          <Hero person={person} />
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <ClaimIt person={person} insights={personInsights} />
            <FullRanking person={person} />
          </div>
          <ReportInsights person={person} insights={personInsights} />
          <SynergiesCard person={person} party={roster.people} />
        </SheetGroup>

        <SheetGroup id="lead" pdf={false}>
          <CrawlerLoot person={person} place="lead" />
          <CalledUponCard person={person} />
          <Deferred minHeight={360} order={1}>
            <Private label={fill`Readiness and ${expectationsFrame() || "how to lead them"} for this {crawler}`}>
              <PersonLeadership person={person} />
            </Private>
          </Deferred>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <ManagerLens person={person} roster={roster} />
            <TacticsFor person={person} roster={roster} />
          </div>
        </SheetGroup>

        <SheetGroup id="grow">
          <CrawlerLoot person={person} place="grow" />
          <Deferred minHeight={360} order={2}>
            <Private label={glossed("path", fill("{Path}"), "what they want next")}>
              <PathCard person={person} />
            </Private>
          </Deferred>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <AimIt person={person} roster={roster} plan={plan} state={plans} directoryMail={dirPerson?.mail ?? ""} />
            <PartnerSuggestions person={person} roster={roster} />
          </div>
        </SheetGroup>

        <SheetGroup id="duel" pdf={false}>
          <CrawlerLoot person={person} place="duel" />
          <Deferred minHeight={420} order={3}>
            <OneOnOnePrep person={person} plan={plan} roster={roster} insights={personInsights} />
          </Deferred>
          <Deferred minHeight={360} order={4}>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
              <OneOnOneNotes person={person} />
              <RecognitionCard person={person} />
            </div>
          </Deferred>
          <BossRecordCard person={person} />
        </SheetGroup>

        <SheetGroup id="connect" pdf={false}>
          <Deferred minHeight={320} order={5}>
            <div className="space-y-4">
              {performanceConversation() && (
                <Private label={`${performanceConversation()!.name} prep`}>
                  <ConnectPrepCard person={person} pairings={roster.pairingHistory} />
                </Private>
              )}
              <CampaignLogCard person={person} />
            </div>
          </Deferred>
        </SheetGroup>
      </div>
    </div>
  );
}

export function PersonPage() {
  const { name } = useParams();
  return <WithRoster keepName={name}>{(roster) => <PersonView roster={roster} />}</WithRoster>;
}
