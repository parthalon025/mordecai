import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useBossSessions } from "@/hooks/use-boss";
import { bossLogItems } from "@/lib/boss-record";
import { toast } from "sonner";
import { CalendarClock, History, Lock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Link } from "react-router-dom";
import { useNotes, usePlans, useRoster, useSaveTeamSettings, useTeamSettings } from "@/hooks/use-team-data";
import { campaignLog, connectReadiness, connectSeason, inPeriod, logSummary, type LogKind } from "@/lib/campaign-log";
import { formatDate } from "@/lib/development";
import { addDays, localToday } from "@/lib/day";
import { notesFor } from "@/lib/manager-notes";
import { circlesOfImpact, performanceConversation } from "@/lib/company-model";
import { countWord, capitalize } from "@/lib/text";
import { firstName, personHref, type Pairing, type Person } from "@/lib/roster";
import { cn } from "@/lib/utils";
import { Disclosure } from "@/components/strengths/disclosure";
import { revealSection } from "@/lib/deep-link";
import { fromSkin, fill } from "@/lib/skin";

/* ---------- The crawler page as a character sheet ---------- */

/** Worded when read, so the hints follow the Skin. */
export const SHEET_GROUPS = fromSkin(() => [
  { id: "sheet", label: "Sheet", hint: fill("Strengths, report and {synergy:many}") },
  { id: "lead", label: "Lead", hint: "How to lead and flex" },
  { id: "grow", label: "Grow", hint: fill("{Path}, {campaign} and {quest}") },
  { id: "duel", label: fill("{Duel}"), hint: "Prep, notes and recognition" },
  // Named for the company's Performance conversation and circles of impact by sheetGroups.
  { id: "connect", label: "", hint: "" },
] as const);

/** The sheet's groups, the last named for the company's Performance conversation and circles of impact (at Microsoft, Connect). */
function sheetGroups(): { id: (typeof SHEET_GROUPS)[number]["id"]; label: string; hint: string }[] {
  const perf = performanceConversation();
  const n = circlesOfImpact().length;
  const hint = n ? fill`${capitalize(countWord(n))} circles and the {adventureLog}` : perf ? fill("Prep and the {adventureLog}") : "Everything with them, newest first";
  return SHEET_GROUPS.map((g) => (g.id === "connect" ? { ...g, label: perf?.name ?? fill("{AdventureLog}"), hint } : g));
}

/**
 * Sticky chips that jump between the sheet's sections (each moves focus to its region, lib/deep-link). The bar
 * publishes its measured height (`--jump-h`), so a region lands below it even when it wraps onto two lines.
 */
export function SheetJumpBar({ first }: { first: string }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const set = () => root.style.setProperty("--jump-h", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--jump-h");
    };
  }, []);
  return (
    <nav
      ref={ref}
      aria-label={`${first}'s sheet`}
      className="sticky top-[var(--chrome-h,0px)] z-20 -mx-4 flex flex-wrap gap-1.5 border-b bg-background/95 px-4 py-2 backdrop-blur lg:-mx-6 lg:px-6"
      data-pdf-exclude
    >
      {sheetGroups().map((g) => (
        <a
          key={g.id}
          href={`#crawler-${g.id}`}
          title={g.hint}
          onClick={(e) => {
            e.preventDefault();
            revealSection(`crawler-${g.id}`);
          }}
          className="rounded-full border px-3 py-1 text-xs font-semibold tracking-wide uppercase hover:border-primary/60 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          {g.label}
        </a>
      ))}
    </nav>
  );
}

/**
 * One named region of the sheet. Manager-only regions (`pdf={false}`) stay out
 * of the summary PDF, which can be sent to the crawler.
 */
export function SheetGroup({ id, pdf = true, children }: { id: (typeof SHEET_GROUPS)[number]["id"]; pdf?: boolean; children: ReactNode }) {
  const g = sheetGroups().find((x) => x.id === id)!;
  return (
    <div
      role="region"
      id={`crawler-${id}`}
      aria-label={g.label}
      className="scroll-mt-[calc(var(--chrome-h,0px)+var(--jump-h,3rem)+0.5rem)] space-y-4"
      {...(pdf ? {} : { "data-pdf-exclude": true })}
    >
      <p className="flex items-baseline gap-2 border-b pb-1 font-mono text-xs tracking-[0.25em] text-primary uppercase" aria-hidden="true" data-pdf-exclude>
        {g.label} <span className="tracking-normal text-muted-foreground normal-case">· {g.hint}</span>
      </p>
      {children}
    </div>
  );
}

/* ---------- Adventure log ---------- */

type Period = "connect" | "30" | "90" | "all";

const KIND_LABEL: Record<LogKind, string> = fromSkin(() => ({
  duel: fill("{Duel}"),
  recognition: "Recognition",
  path: fill("{Path}"),
  readiness: "Readiness",
  quest: fill("{Quest}"),
  alliance: fill("{Alliance}"),
  boss: fill("{BossRoom:many}"),
}));

export function CampaignLogCard({ person }: { person: Person }) {
  const first = firstName(person.name);
  const notes = useNotes();
  const roster = useRoster();
  const settings = useTeamSettings();
  const today = localToday();
  const season = connectSeason(settings.data?.connectDate ?? "", settings.data?.lastConnectDate ?? "", today);
  const perf = performanceConversation();
  const [period, setPeriod] = useState<Period>(perf ? "connect" : "90");
  const boss = useBossSessions();
  const all = useMemo(
    () => campaignLog(person, notesFor(notes.data, person.name), roster.data?.pairingHistory ?? [], bossLogItems(person.name, boss.data ?? [])),
    [person, notes.data, roster.data, boss.data],
  );
  const from = period === "connect" ? season.periodStart : period === "all" ? "0000-01-01" : addDays(today, -Number(period));
  const items = inPeriod(all, from);
  const sum = logSummary(items);
  // With no Performance conversation there's no period to count since, so the summary counts the last 90 days.
  const recent = inPeriod(all, perf ? season.periodStart : addDays(today, -90));
  const rs = logSummary(recent);
  return (
    <Disclosure
      id="log"
      private
      icon={<History aria-hidden="true" className="size-4 text-primary" />}
      title={
        <>
          {fill("{AdventureLog}")}{" "}<span className="font-normal text-muted-foreground">· {first}'s history</span>
        </>
      }
      summary={
        all.length === 0
          ? "Nothing logged yet."
          : `${perf ? `This ${perf.name} period` : "Last 90 days"}: ${fill(rs.duels === 1 ? "1 {duel}" : `${rs.duels} {duel:many}`)}, ${rs.recognitions === 1 ? "1 recognition" : `${rs.recognitions} recognitions`}. ${all.length === 1 ? "1 entry" : `${all.length} entries`} in all.`
      }
    >
      <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
        <span className="flex items-center gap-2">
          <Label htmlFor="log-period" className="text-xs font-normal text-muted-foreground">
            Showing
          </Label>
          <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
            <SelectTrigger id="log-period" size="sm" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {perf && <SelectItem value="connect">This {perf.name} period</SelectItem>}
              <SelectItem value="30">Last 30 days</SelectItem>
              <SelectItem value="90">Last 90 days</SelectItem>
              <SelectItem value="all">Everything</SelectItem>
            </SelectContent>
          </Select>
        </span>
      </div>
      {perf && period === "connect" && (
        <p className="mt-1 text-xs text-muted-foreground">
          Since {formatDate(season.periodStart, "MMM d, yyyy")}
          {settings.data?.lastConnectDate ? `, your last ${perf.name}` : `. Set your ${perf.name} dates in ${perf.name} prep to change this`}.
        </p>
      )}
      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4" aria-label="In this period">
        <div className="rounded-lg border p-2">
          <dt className="text-xs text-muted-foreground">{fill("{Duel:many,plain} logged")}</dt>
          <dd className="text-lg font-bold tabular-nums">{sum.duels}</dd>
        </div>
        {circlesOfImpact().map((c) => (
          <div key={c.id} className="rounded-lg border p-2">
            <dt className="text-xs text-muted-foreground">
              {c.name}
              {c.name !== c.label && <span className="sr-only"> ({c.label.toLowerCase()})</span>}
            </dt>
            <dd className="text-lg font-bold tabular-nums">{sum.circles[c.id]}</dd>
          </div>
        ))}
      </dl>
      {items.length === 0 ? (
        <p className="mt-3 text-sm">Nothing logged for {first} {fill("in this period yet. {Duel} notes, recognition, and path, readiness and {quest} changes show up here.")}</p>
      ) : (
        <ol className="mt-3 space-y-1.5 text-sm" aria-label={fill("{AdventureLog} entries")}>
          {items.slice(0, 40).map((i, n) => (
            <li key={`${i.date}-${i.kind}-${n}`} className="grid grid-cols-[6rem_9rem_1fr] gap-2">
              <span className="text-muted-foreground tabular-nums">{formatDate(i.date, "MMM d, yyyy")}</span>
              <span className={cn("font-medium", i.kind === "recognition" && "text-primary")} title={KIND_LABEL[i.kind]}>
                {i.title}
              </span>
              <span className="min-w-0">{i.detail}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-3 flex items-center gap-1 border-t pt-2 text-xs text-muted-foreground">
        <Lock aria-hidden="true" className="size-3" />
        {perf ? `Private to you. Use it as evidence for ${perf.name}; it stays` : "Private to you. It stays"} out of downloads, emails and the handoff guide.
      </p>
    </Disclosure>
  );
}

/* ---------- Connect dates ---------- */

const plausibleDate = (v: string, max?: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(v) && Number(v.slice(0, 4)) >= 2000 && Number(v.slice(0, 4)) <= 2100 && (!max || v <= max);

/**
 * A date that saves once it's a real date, not at every keystroke: typing a
 * year passes through 0002, 0020 and 0202 on the way to 2026. Clearing the
 * field saves when you leave it, since a half-typed date also reads as empty.
 */
function DateField({ id, label, value, max, disabled, onCommit }: { id: string; label: string; value: string; max?: string; disabled: boolean; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const bad = draft !== null && draft !== "" && !plausibleDate(draft, max);
  const commit = (v: string) => {
    if (v !== value && (v === "" || plausibleDate(v, max))) onCommit(v);
  };
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Input
        id={id}
        type="date"
        className="h-8 w-40"
        disabled={disabled}
        value={draft ?? value}
        max={max}
        aria-invalid={bad || undefined}
        aria-describedby={bad ? `${id}-hint` : undefined}
        onChange={(e) => {
          const v = e.target.value;
          setDraft(v);
          window.clearTimeout(timer.current);
          if (plausibleDate(v, max)) timer.current = window.setTimeout(() => commit(v), 700);
        }}
        onBlur={() => {
          window.clearTimeout(timer.current);
          if (draft !== null) commit(draft);
          setDraft(null);
        }}
      />
      {bad && (
        <p id={`${id}-hint`} className="text-xs text-destructive">
          {max ? "Use a date from 2000 up to today." : "Use a date from 2000 to 2100."}
        </p>
      )}
    </div>
  );
}

export function ConnectDates() {
  const settings = useTeamSettings();
  const save = useSaveTeamSettings();
  const today = localToday();
  const season = connectSeason(settings.data?.connectDate ?? "", settings.data?.lastConnectDate ?? "", today);
  const set = (patch: { connectDate?: string; lastConnectDate?: string }) =>
    save.mutate(patch, { onError: () => toast.error("Couldn't save to OneDrive. Try again.") });
  const perf = performanceConversation();
  if (!perf) return null;
  return (
    <div className="flex flex-wrap items-end gap-3 text-sm" data-pdf-exclude>
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <CalendarClock aria-hidden="true" className="size-3.5" />
        {season.daysLeft !== null && season.daysLeft >= 0
          ? `${perf.name} in ${season.daysLeft === 0 ? "less than a day" : season.daysLeft === 1 ? "1 day" : `${season.daysLeft} days`}`
          : `Set your ${perf.name} dates to count down and prep in season`}
      </span>
      <DateField
        id="connect-next"
        label={`Next ${perf.name}`}
        disabled={!settings.isSuccess}
        value={settings.data?.connectDate ?? ""}
        onCommit={(v) => set({ connectDate: v })}
      />
      <DateField
        id="connect-last"
        label={`Last ${perf.name}`}
        disabled={!settings.isSuccess}
        value={settings.data?.lastConnectDate ?? ""}
        max={today}
        onCommit={(v) => set({ lastConnectDate: v })}
      />
    </div>
  );
}

/* ---------- Connect season (Party page) ---------- */

export function ConnectSeasonCard({ people, pairings }: { people: Person[]; pairings: Pairing[] }) {
  const settings = useTeamSettings();
  const notes = useNotes();
  const plans = usePlans();
  const today = localToday();
  const season = connectSeason(settings.data?.connectDate ?? "", settings.data?.lastConnectDate ?? "", today);
  const rows = useMemo(
    () =>
      notes.data
        ? people
            .map((p) => connectReadiness(p, notesFor(notes.data, p.name), (plans.data ?? []).find((x) => x.person === p.name && x.status !== "done"), season.periodStart, pairings))
            .sort((a, b) => b.gaps.length - a.gaps.length || a.person.name.localeCompare(b.person.name))
        : [],
    [people, notes.data, plans.data, season.periodStart, pairings],
  );
  const perf = performanceConversation();
  if (!season.inSeason || !perf) return null;
  const ready = rows.filter((r) => r.gaps.length === 0).length;
  const behind = rows.filter((r) => r.gaps.length > 0).map((r) => firstName(r.person.name));
  return (
    <Disclosure
      id="connect-season"
      private
      className="border-primary/40 bg-primary/5"
      icon={<CalendarClock aria-hidden="true" className="size-4 text-primary" />}
      title={
        <>
          {perf.season}{" "}
          <span className="font-normal text-muted-foreground">
            · {season.daysLeft === 0 ? "today" : season.daysLeft === 1 ? "1 day left" : `${season.daysLeft} days left`} · {ready} of {rows.length} ready
          </span>
        </>
      }
      summary={
        behind.length
          ? `Still to prep: ${behind.slice(0, 4).join(", ")}${behind.length > 4 ? ` and ${behind.length - 4} more` : ""}.`
          : `Everyone's ready for ${perf.name}.`
      }
    >
      <div className="mt-2">
        <ConnectDates />
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">{perf.name} {fill("prep for each {crawler} this period")}</caption>
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th scope="col" className="py-1.5 pr-3 font-medium">{fill("{Crawler}")}</th>
              <th scope="col" className="py-1.5 pr-3 font-medium">{fill("{Duel:many}")}</th>
              {circlesOfImpact().map((c) => (
                <th key={c.id} scope="col" className="py-1.5 pr-3 font-medium" title={c.label}>
                  {c.name}
                </th>
              ))}
              <th scope="col" className="py-1.5 font-medium">Still to do</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.person.name} className="border-b align-top last:border-0">
                <th scope="row" className="py-2 pr-3 text-left font-medium">
                  <Link to={personHref(r.person.name)} className="hover:underline">
                    {r.person.name}
                  </Link>
                </th>
                <td className="py-2 pr-3 tabular-nums">{r.duels}</td>
                {circlesOfImpact().map((c) => (
                  <td key={c.id} className="py-2 pr-3 tabular-nums">
                    {r.circles[c.id]}
                  </td>
                ))}
                <td className="py-2">{r.gaps.length ? r.gaps.join(" · ") : <span className="text-emerald-700 dark:text-emerald-400">Ready</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">From your private notes since {formatDate(season.periodStart, "MMM d, yyyy")}. Only you see this.</p>
    </Disclosure>
  );
}
