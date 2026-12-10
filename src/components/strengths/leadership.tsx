import { useMemo, useState } from "react";
import { useBossSignals } from "@/hooks/use-boss-insights";
import { bossMoves, guidingImpact } from "@/lib/boss-integrations";
import { ClassTag } from "@/components/strengths/easter-eggs";
import { toast } from "sonner";
import { Compass, HeartHandshake, Lock, Mountain, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar } from "@/components/strengths/primitives";
import { EmailButton } from "@/components/strengths/share-actions";
import { useMe } from "@/hooks/use-directory";
import { useScopeStage, useTerms } from "@/hooks/use-guilds";
import { fill } from "@/lib/skin";
import { useKnowledge } from "@/hooks/use-knowledge";
import { useDuels } from "@/hooks/use-duels";
import { localDay } from "@/lib/this-week";
import { thriveLines } from "@/lib/knowledge";
import { ConnectDates } from "@/components/strengths/crawler-depth";
import { useNotes, useNotesChanges, usePlans, useRoster } from "@/hooks/use-team-data";
import { formatDate, isOverdue, todayIso } from "@/lib/development";
import { sheetEmailHtml, type PrepSection } from "@/lib/email";
import { lastDate, notesFor, openFollowUps } from "@/lib/manager-notes";
import {
  PRINCIPLES,
  READINESS,
  bringsPrinciple,
  connectPrep,
  expectationsFrame,
  keepRethink,
  leadColumns,
  mccForPerson,
  prepWords,
  teamMcc,
  principleShares,
  type LeadColumn,
  type Readiness,
} from "@/lib/leadership";
import { daysSince, recognitionStyle } from "@/lib/playbook";
import { PATH_REFRESH_DAYS, circleGap, circleTally, type CircleId } from "@/lib/paths";
import { PRINCIPLE_DOT, partyPractices } from "@/lib/practices";
import { partyPrinciples, type PrincipleColumn } from "@/lib/party-overview";
import { leadershipView, type PrincipleRow } from "@/lib/crawler-sheet";
import { LG_COLS, SM_COLS, gridCols } from "@/lib/layout";
import { firstName, type Pairing, type Person } from "@/lib/roster";
import { cn } from "@/lib/utils";
import { Disclosure } from "@/components/strengths/disclosure";

/** One icon per Manager expectation, in the company's order. */
const PILLAR_ICONS = [Mountain, Compass, HeartHandshake];
/** Columns at width, by how many the company's Manager expectations make; one neutral column spans the row. */
const COLUMNS: Record<number, string> = { 1: "", 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-2 xl:grid-cols-4" };

function PillarColumn({ column, at }: { column: LeadColumn<{ label?: string; text: string }>; at: number }) {
  const Icon = PILLAR_ICONS[at % PILLAR_ICONS.length]!;
  return (
    <div className="min-w-0 rounded-lg border bg-background/40 p-3">
      <h3 className="flex items-center gap-2 font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">
        <Icon aria-hidden="true" className="size-4" />
        {column.label}
      </h3>
      {column.ask && <p className="mt-0.5 text-xs text-muted-foreground">{column.ask}</p>}
      <ul className="mt-2 space-y-1.5 text-sm">
        {column.lines.map((l, i) => (
          <li key={i}>
            {l.label && <span className="font-semibold">{l.label}: </span>}
            {l.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One Principle on the Party: its share, whose strongest it is, and who carries each Proficiency (or the Principle itself when it is flat). */
function PrincipleItem({ column: c }: { column: PrincipleColumn }) {
  const names = (list: string[]) =>
    list.length ? list.slice(0, 3).join(", ") : <span className="text-muted-foreground italic">no natural carrier yet</span>;
  return (
    <li className="min-w-0">
      <span className="flex items-center gap-1.5 font-medium">
        <span aria-hidden="true" className={cn("size-2 rounded-full", c.dot)} />
        {c.label} · {c.pct}%
      </span>
      <span className="block wrap-anywhere text-xs text-muted-foreground">
        {c.strongestFor.length ? `Strongest principle for ${c.strongestFor.join(", ")}` : "No one's strongest principle yet"}
      </span>
      <ul className="mt-1.5 space-y-1 text-xs" aria-label={`${c.label} practices`}>
        {c.flat ? (
          <li>
            <span className="font-medium">Carried by: </span>
            {names(c.carriers)}
          </li>
        ) : (
          c.proficiencies.map((pr) => (
            <li key={pr.id} title={pr.how}>
              <span className="font-medium">{pr.label}: </span>
              {names(pr.carriers)}
            </li>
          ))
        )}
      </ul>
    </li>
  );
}

/* ---------- Party: lead this week ---------- */

export function LeadThisWeek({ people }: { people: Person[] }) {
  const plans = usePlans();
  const notes = useNotes();
  const duels = useDuels();
  const { stage } = useScopeStage();
  const today = todayIso();
  const boss = useBossSignals();

  const mcc = useMemo(() => {
    const ps = plans.data ?? [];
    let overdueQuests = 0;
    let noQuest = 0;
    let needOneOnOne = 0;
    let needRecognition = 0;
    let follow = 0;
    let needPath = 0;
    const needPathNames: string[] = [];
    for (const p of people) {
      const plan = ps.find((x) => x.person === p.name && x.goal.trim() && x.status !== "done");
      if (!plan) noQuest++;
      else if (isOverdue(plan)) overdueQuests++;
      const pn = notesFor(notes.data, p.name);
      const noted = lastDate(pn.notes);
      const met = duels.byName[p.name]?.last ? localDay(duels.byName[p.name]!.last!) : "";
      const l1 = met > noted ? met : noted;
      if (!l1 || daysSince(l1, today) >= 21) needOneOnOne++;
      const lr = lastDate(pn.recognitions);
      if (!lr || daysSince(lr, today) >= 30) needRecognition++;
      follow += openFollowUps(pn).length;
      if (notes.data && (!pn.path || daysSince(pn.path.date, today) >= PATH_REFRESH_DAYS)) {
        needPath++;
        needPathNames.push(firstName(p.name));
      }
    }
    const base = teamMcc({ people, stage, overdueQuests, noQuest, needOneOnOne, needRecognition, openFollowUps: follow, needPath, needPathNames });
    const names = new Set(people.map((p) => p.name));
    const extra = bossMoves(boss.sessions, boss.plan, (n) => names.has(n));
    return { model: [...base.model, ...extra.model], coach: [...base.coach, ...extra.coach], care: [...base.care, ...extra.care] };
  }, [people, plans.data, notes.data, stage, today, duels.byName, boss.sessions, boss.plan]);

  const principles = useMemo(() => partyPrinciples(people), [people]);
  const light = principles.lightest;
  const [allPrinciples, setAllPrinciples] = useState(false);
  const shown = allPrinciples ? [...principles.first, ...principles.rest] : principles.first;
  const { share } = useMemo(() => principleShares(people), [people]);
  const practices = useMemo(() => partyPractices(people), [people]);
  const uncovered = practices.filter((x) => x.carriers.length === 0);
  const partial = people.some((p) => p.themes.length < 10);
  const { party, Party } = useTerms();

  const moves = mcc.model.length + mcc.coach.length + mcc.care.length;
  const frame = expectationsFrame();
  const columns = leadColumns<string>(mcc);
  return (
    <Disclosure
      id="lead-this-week"
      title={<>Lead this week{frame && <span className="font-normal text-muted-foreground"> · {frame}</span>}</>}
      summary={`${moves} moves for the week. Lightest principle: ${light.label.toLowerCase()}.${
        uncovered.length ? ` ${uncovered.length === 1 ? "1 practice has" : `${uncovered.length} practices have`} no natural carrier yet.` : ""
      }`}
    >
      <div className={cn("mt-3 grid gap-3", COLUMNS[columns.length] ?? "md:grid-cols-3")}>
        {columns.map((c, i) => (
          <PillarColumn key={c.id} at={i} column={{ ...c, lines: c.lines.map((text) => ({ text })) }} />
        ))}
      </div>

      <div className="mt-4 border-t pt-3">
        <h3 className="text-sm font-semibold">Leadership principles in this {party}</h3>
        <p className="text-xs text-muted-foreground">{Party} composition: each practice, and the {fill("{crawler:many}")} whose strengths tend to carry it.</p>
        <div
          className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-muted"
          role="img"
          aria-label={PRINCIPLES.map((p) => `${p.label} ${Math.round(share[p.id]! * 100)}%`).join(", ")}
        >
          {PRINCIPLES.map((p) => (
            <div key={p.id} className={PRINCIPLE_DOT[p.id]} style={{ width: `${share[p.id]! * 100}%` }} />
          ))}
        </div>
        <ul className={cn("mt-2 grid gap-2 text-sm", SM_COLS[principles.columns])} aria-label="Leadership principles">
          {shown.map((c) => (
            <PrincipleItem key={c.id} column={c} />
          ))}
        </ul>
        {principles.rest.length > 0 && (
          <Button size="sm" variant="ghost" className="mt-1" aria-expanded={allPrinciples} onClick={() => setAllPrinciples((v) => !v)}>
            {allPrinciples ? `Show the top ${principles.first.length}` : `Show ${principles.rest.length} more principles`}
          </Button>
        )}
        <p className="mt-2 text-sm">
          <span className="font-semibold">Lightest: {light.label}. </span>
          {light.light}
        </p>
        {uncovered.length > 0 && (
          <ul className="mt-1 space-y-0.5 text-sm">
            {uncovered.slice(0, 2).map((x) => (
              <li key={x.practice.id}>
                <span className="font-semibold">Make it a habit, {x.practice.label.charAt(0).toLowerCase() + x.practice.label.slice(1)}: </span>
                {x.practice.habit}
              </li>
            ))}
          </ul>
        )}
        {partial && <p className="mt-1 text-xs text-muted-foreground">{fill("Based on the top themes on file; {crawler:many} with partial reports may carry more of these.")}</p>}
      </div>
    </Disclosure>
  );
}

/* ---------- Person: Model · Coach · Care ---------- */

export function PersonLeadership({ person }: { person: Person }) {
  const notes = useNotes();
  const { readiness } = useNotesChanges();
  const pn = notesFor(notes.data, person.name);
  const level: Readiness | "" = pn.readiness?.level ?? "";
  const style = recognitionStyle(person);
  const base = mccForPerson(person, level, `${style.label}. ${style.how}`, pn.path?.id ?? null);
  const { of } = useKnowledge();
  const thrive = thriveLines(of(person), 1)[0];
  // Their own report's words on what helps them thrive, where it's been imported.
  const mcc = thrive ? { ...base, care: [...base.care.slice(0, 3), { label: "Thrives when", text: `"${thrive.text}" (${thrive.theme})` }, ...base.care.slice(3)] } : base;
  const brings = bringsPrinciple(person);
  const first = firstName(person.name);
  const view = leadershipView(person);
  const frame = expectationsFrame();
  const columns = leadColumns<{ label?: string; text: string }>(mcc);

  return (
    <section aria-labelledby="mcc-heading" className="rounded-xl border bg-card p-4" data-pdf-exclude>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="mcc-heading" className="text-base font-semibold">
          Lead {first}
          {frame && <span className="font-normal text-muted-foreground"> · {frame}</span>}
        </h2>
        {brings && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 px-2.5 py-0.5 text-xs">
            <Sparkles aria-hidden="true" className="size-3.5 text-primary" />
            Strongest principle: {PRINCIPLES.find((p) => p.id === brings)!.label.toLowerCase()}
          </span>
        )}
      </div>
      <div className="mt-2">
        <h3 className="text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">{view.principles ? "Leadership principles" : "Leadership proficiencies"}</span> · How {first} leads, no title needed
        </h3>
        {view.principles ? (
          <PrincipleRows first={first} rows={view.principles} />
        ) : view.natural.length ? (
          <ul className="mt-1 flex flex-wrap gap-1.5" aria-label={`How ${first} leads`}>
            {view.natural.map((f) => (
              <li key={f.id} className="inline-flex items-center gap-1.5 rounded-full border bg-background/40 px-2.5 py-0.5 text-xs" title={f.title}>
                <span aria-hidden="true" className={cn("size-2 rounded-full", f.dot)} />
                {f.text}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm">Not visible in the themes on file yet. Ask {first} which of their strengths they lead with.</p>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label htmlFor="readiness" className="text-sm font-medium">
          Ready for their current goal?
        </label>
        <Select
          value={level || "unset"}
          disabled={notes.isPending || readiness.isPending}
          onValueChange={(v) =>
            readiness.mutate(
              { name: person.name, level: v === "unset" ? "" : (v as Readiness), date: todayIso() },
              { onError: () => toast.error("Couldn't save to OneDrive. Try again.") },
            )
          }
        >
          <SelectTrigger id="readiness" size="sm" className="w-64">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="unset">Not set</SelectItem>
            {READINESS.map((r) => (
              <SelectItem key={r.id} value={r.id}>
                {r.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {pn.readiness && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Lock aria-hidden="true" className="size-3" />
            Private · set {formatDate(pn.readiness.date, "MMM d")}
          </span>
        )}
      </div>
      <div className={cn("mt-3 grid gap-3", gridCols(LG_COLS, columns.length))}>
        {columns.map((c, i) => (
          <PillarColumn key={c.id} at={i} column={c} />
        ))}
      </div>
    </section>
  );
}

/** With more than three Principles: a Crawler's three strongest, each with what carries it, then the rest on expand. */
function PrincipleRows({ first, rows }: { first: string; rows: { first: PrincipleRow[]; rest: PrincipleRow[] } }) {
  const [all, setAll] = useState(false);
  const shown = all ? [...rows.first, ...rows.rest] : rows.first;
  return (
    <>
      <ul className={cn("mt-1 grid gap-2 text-sm", SM_COLS[rows.first.length])} aria-label={`${first}'s principles`}>
        {shown.map((r) => (
          <li key={r.id} className="min-w-0 rounded-lg border bg-background/40 px-2.5 py-1.5">
            <span className="flex items-center gap-1.5 font-medium">
              <span aria-hidden="true" className={cn("size-2 rounded-full", r.dot)} />
              {r.label}
            </span>
            <span className="block text-xs text-muted-foreground">
              {r.carries.length ? (r.flat ? `Carried by ${r.carries.join(", ")}` : r.carries.join("; ")) : "Not in the themes on file yet"}
            </span>
          </li>
        ))}
      </ul>
      {rows.rest.length > 0 && (
        <Button size="sm" variant="ghost" className="mt-1" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? `Show the top ${rows.first.length}` : `Show ${rows.rest.length} more principles`}
        </Button>
      )}
    </>
  );
}

/* ---------- Person: Connect prep ---------- */

export function ConnectPrepCard({ person, pairings }: { person: Person; pairings: Pairing[] }) {
  const me = useMe();
  const notes = useNotes();
  const pn = notesFor(notes.data, person.name);
  const tally = circleTally(pn.recognitions);
  const gap = circleGap(tally);
  // Alliances across the whole party count, even when a guild is open.
  const all = useRoster().data?.pairingHistory ?? pairings;
  const prep = connectPrep(person, all, pn.path?.id ?? null);
  const kr = keepRethink(person);
  const signals = useBossSignals();
  const plansAll = usePlans();
  const guiding = guidingImpact(person.name, plansAll.data ?? [], (signals.data?.rows ?? []).filter((r) => r.zone === "Critical gap").map((r) => r.theme));
  const words = prepWords(person);
  if (!words) return null;
  const sections: PrepSection[] = [
    ...prep.circles.map((c) => ({ title: c.title, lines: c.prompts.map((text) => ({ text })) })),
    { title: "Keep doing", lines: kr.keep.map((k) => ({ label: k.theme, text: k.text })) },
    { title: "Rethink", lines: kr.rethink.map((k) => ({ label: k.theme, text: k.text })) },
    { title: "Questions", lines: prep.questions.map((text) => ({ text })) },
  ];
  return (
    <section aria-labelledby="connect-heading" className="rounded-xl border bg-card" data-pdf-exclude>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <h2 id="connect-heading" className="text-base font-semibold">
          {words.title}
          {words.circles && <span className="font-normal text-muted-foreground"> · {words.circles}</span>}
        </h2>
        {me.data?.mail && (
          <EmailButton
            size="sm"
            label="Email to me"
            draft={{
              title: words.emailTitle,
              description: "Goes to your own inbox",
              defaultTo: me.data.mail,
              defaultSubject: words.emailSubject,
              defaultNote: "",
              buildHtml: (note) => sheetEmailHtml(words.emailHeading, words.emailSubtitle, sections, note),
            }}
          />
        )}
      </div>
      <div className="border-b px-4 py-2">
        <ConnectDates />
      </div>
      <div className="grid gap-x-8 gap-y-5 p-4 md:grid-cols-3">
        {prep.circles.map((c) => (
          <div key={c.title}>
            <h3 className="mb-1.5 font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">{c.title}</h3>
            <ul className="space-y-1.5 text-sm">
              {c.prompts.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <CircleLog id={c.id} count={tally[c.id]} gap={gap === c.id} />
            {guiding && guiding.circle === c.id && <p className="mt-1 text-xs text-emerald-300">Impact: {guiding.text}</p>}
          </div>
        ))}
        <div>
          <h3 className="mb-1.5 font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">Keep doing</h3>
          <ul className="space-y-1.5 text-sm">
            {kr.keep.map((k) => (
              <li key={k.theme}>
                <span className="font-semibold">{k.theme}: </span>
                {k.text}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-1.5 font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">Rethink</h3>
          <ul className="space-y-1.5 text-sm">
            {kr.rethink.map((k) => (
              <li key={k.theme}>
                <span className="font-semibold">{k.theme}: </span>
                {k.text}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-1.5 font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">Ask</h3>
          <ul className="space-y-1.5 text-sm">
            {prep.questions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
        </div>
      </div>
      <p className="border-t px-4 py-2 text-xs text-muted-foreground">
        {words.footer}
      </p>
    </section>
  );
}

/** What the private recognition log already holds for one circle of impact. */
function CircleLog({ id, count, gap }: { id: CircleId; count: number; gap: boolean }) {
  if (!count && !gap) return null;
  return (
    <p className={cn("mt-1.5 flex items-center gap-1 text-xs", gap ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground")} data-circle={id}>
      <Lock aria-hidden="true" className="size-3" />
      {gap ? "None in your recognition log yet; look for one." : `${count} in your recognition log`}
    </p>
  );
}

/** A person chip used inside leadership tools. */
export function LeaderChip({ person, note }: { person: Person; note?: string }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border py-0.5 pr-2.5 pl-0.5 text-sm">
      <Avatar name={person.name} size="sm" domain={person.dominantDomains[0]} />
      <span>{person.name}</span>
      <ClassTag domain={person.dominantDomains[0]} />
      {note && <span className="text-xs text-muted-foreground">{note}</span>}
    </span>
  );
}
