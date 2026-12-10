import { useMemo, useRef, useState } from "react";
import { BestiarySummary } from "@/components/boss/summary";
import { ClassTag } from "@/components/strengths/easter-eggs";
import { Link } from "react-router-dom";
import { AlertTriangle, Bot, CalendarCheck, CheckCircle2, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Skeleton } from "@/components/ui/skeleton";
import { ConnectorErrorState, EmptyState } from "@/components/states";
import { ThemeMap } from "@/components/strengths/theme-map";
import { TeamInsights } from "@/components/strengths/team-insights";
import { ConnectSeasonCard } from "@/components/strengths/crawler-depth";
import { ThisWeek } from "@/components/strengths/this-week";
import { GuildsStrip } from "@/components/strengths/guilds-strip";
import { Deferred } from "@/components/strengths/deferred";
import { LeadThisWeek } from "@/components/strengths/leadership";
import { GuildBadge } from "@/components/strengths/guild-badge";
import { TeamWheel, WheelLegend } from "@/components/strengths/strength-wheel";
import { EmailButton, ShareActions } from "@/components/strengths/share-actions";
import { AddProfileButton } from "@/components/strengths/profile-dialog";
import { ClearLeftoversButton } from "@/components/strengths/clear-leftovers-dialog";
import { Avatar, DomainDot, OverdueBadge, StatusBadge } from "@/components/strengths/primitives";
import { WithRoster } from "@/components/strengths/with-roster";
import { useCrawlerResolutions, useDirectoryTeam, useSignOff } from "@/hooks/use-directory";
import { usePlans } from "@/hooks/use-team-data";
import type { DirectoryPerson, OrgMember } from "@/lib/directory";
import { useScope, useSharedGuilds, useTerms } from "@/hooks/use-guilds";
import type { Guild } from "@/lib/guilds";
import { STICKY_TITLE } from "@/lib/layout";
import { formatDate, isOverdue, type DevelopmentPlan } from "@/lib/development";
import {
  COMMON_SHOWN,
  askAll34Email,
  commonStrengths,
  domainBalance,
  guildGroups,
  memberGuilds,
  orgMissing,
  partialProfiles,
  partyCoverage,
  partyMail,
  overviewEmail,
  questLine,
  questLog,
  questStats,
  recruitEmail,
} from "@/lib/party-overview";
import { all34EmailHtml, inviteEmailHtml, teamEmailHtml } from "@/lib/email";
import { useAppStore } from "@/lib/store";
import { DOMAIN_CONTRIBUTION } from "@/lib/theme-guide";
import {
  DOMAIN_HEX,
  personHref,
  type Pairing,
  type Person,
  type Roster,
} from "@/lib/roster";
import { cn } from "@/lib/utils";
import { labelWord, midWord, word, fill } from "@/lib/skin";
import { fittedPdfOptions } from "@/lib/pdf-fit";
import { PartyCombosCard } from "@/components/strengths/synergy-cards";
import { PartyLoot } from "@/components/strengths/loot-card";
import { GESTALT_SET_UP } from "@/lib/gestalt-settings";
import { DisclosureControls } from "@/components/strengths/disclosure";

/* ---------- Hero (dark stage) ---------- */

function Stat({ label, value, tone }: { label: string; value: string; tone?: "alert" }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-zinc-400">{label}</dt>
      <dd className={cn("text-3xl font-extrabold tabular-nums tracking-tight", tone === "alert" ? "text-red-400" : "text-white")}>
        {value}
      </dd>
    </div>
  );
}

function DomainBalance({ people }: { people: Person[] }) {
  const rows = domainBalance(people);
  const { party } = useTerms();

  return (
    <section aria-labelledby="balance-heading">
      <h2 id="balance-heading" className="mb-3 text-sm font-semibold text-white">
        Top-5 themes by domain
      </h2>
      <ul className="space-y-3.5">
        {rows.map((r) => (
          <li key={r.d}>
            <div className="flex items-baseline gap-3">
              <span className="w-8 text-2xl font-extrabold tabular-nums" style={{ color: DOMAIN_HEX[r.d].bright }}>
                {r.total}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-white">{r.d}</span>
                <span className="block text-xs text-zinc-400">{DOMAIN_CONTRIBUTION[r.d]}</span>
              </span>
            </div>
            <div className="mt-1.5 ml-11 h-1.5 overflow-hidden rounded-full bg-zinc-800" aria-hidden="true">
              <div className="h-full rounded-full" style={{ width: `${r.pct}%`, background: DOMAIN_HEX[r.d].bright }} />
            </div>
            <p className="mt-1 ml-11 text-xs">
              {r.leaders.length > 0 ? (
                <span className="text-zinc-300">Most: {r.leaders.join(", ")}</span>
              ) : (
                <span className="inline-flex items-center gap-1 font-medium text-amber-300">
                  <AlertTriangle aria-hidden="true" className="size-3.5" />
                  No top-5 themes in the {party}
                </span>
              )}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function MemberChip({ person, guilds }: { person: Person; guilds: Guild[] }) {
  return (
    <li className="max-w-full min-w-0">
      <Link
        to={personHref(person.name)}
        className="inline-flex max-w-full items-center gap-2 rounded-full bg-zinc-900 py-1 pr-3 pl-1 text-sm text-white ring-1 ring-zinc-800 hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-zinc-100"
      >
        <Avatar name={person.name} size="sm" domain={person.dominantDomains[0]} className="ring-2" />
        <span className="min-w-0 wrap-anywhere">{person.name}</span>
        <ClassTag domain={person.dominantDomains[0]} />
        <MemberGuilds guilds={guilds} />
      </Link>
    </li>
  );
}

/** Small guild badges after a party member's name (up to three, then "+N"). */
function MemberGuilds({ guilds }: { guilds: Guild[] }) {
  if (guilds.length === 0) return null;
  const v = memberGuilds(guilds);
  return (
    <span className="ml-0.5 inline-flex items-center gap-0.5" title={v.title}>
      {v.shown.map((g) => (
        <GuildBadge key={g.key} badge={g.badge} />
      ))}
      {v.more > 0 && <span className="text-xs text-zinc-400">+{v.more}</span>}
      <span className="sr-only">{v.srText}</span>
    </span>
  );
}

function Hero({ people, plans, plansLoaded }: { people: Person[]; plans: DevelopmentPlan[]; plansLoaded: boolean }) {
  const openAgent = useAppStore((s) => s.openAgent);
  const { Party } = useTerms();
  const { guilds } = useSharedGuilds();
  const { guild: openGuild } = useScope();
  // Inside a guild, list the other guilds people belong to.
  const otherGuilds = guilds.filter((g) => g.key !== openGuild?.key);
  const guildsOf = (name: string) => otherGuilds.filter((g) => g.members.includes(name));
  const [byGuild, setByGuild] = useState(false);
  const { active, overdue } = questStats(plans);

  return (
    <section aria-labelledby="hero-heading" className="overflow-hidden rounded-xl bg-zinc-950 text-zinc-50 ring-1 ring-zinc-800">
      <div className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:p-7">
        <figure className="flex flex-col items-center gap-3">
          <figcaption className="sr-only">{Party} strengths wheel</figcaption>
          <div className="w-full max-w-[560px]">
            <TeamWheel people={people} />
          </div>
          <WheelLegend mode="team" />
        </figure>

        <div className="flex min-w-0 flex-col gap-6">
          <div>
            <p className="text-xs text-amber-300 announce:font-mono announce:tracking-[0.25em] announce:uppercase">{Party} status</p>
            <h2 id="hero-heading" className="text-2xl font-black text-white announce:tracking-[0.08em] announce:uppercase sm:text-3xl">
              {Party} strengths
            </h2>
            <dl className="mt-4 grid grid-cols-3 gap-4 border-y border-zinc-800 py-4">
              <Stat label={word("crawler", { many: true })} value={String(people.length)} />
              <Stat label={`Active ${word("quest", { many: true, lower: true })}`} value={plansLoaded ? String(active) : "–"} />
              <Stat label={`Overdue ${word("quest", { many: true, lower: true })}`} value={plansLoaded ? String(overdue) : "–"} tone={overdue > 0 ? "alert" : undefined} />
            </dl>
          </div>

          <DomainBalance people={people} />

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">{Party} members</h2>
              {otherGuilds.length > 0 && (
                <ToggleGroup
                  type="single"
                  size="sm"
                  value={byGuild ? "guild" : "all"}
                  onValueChange={(v) => v && setByGuild(v === "guild")}
                  aria-label="Show members"
                  className="rounded-md ring-1 ring-zinc-800"
                  data-pdf-exclude
                >
                  <ToggleGroupItem value="all" className="px-2.5 text-xs text-zinc-300 data-[state=on]:bg-zinc-800 data-[state=on]:text-white">
                    All
                  </ToggleGroupItem>
                  <ToggleGroupItem value="guild" className="px-2.5 text-xs text-zinc-300 data-[state=on]:bg-zinc-800 data-[state=on]:text-white">
                    By {word("guild", { lower: true })}
                  </ToggleGroupItem>
                </ToggleGroup>
              )}
            </div>
            {byGuild && otherGuilds.length > 0 ? (
              <div className="space-y-3">
                {guildGroups(people, otherGuilds).map((grp) => (
                    <section key={grp.key} aria-label={grp.label}>
                      <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
                        {grp.guild && <GuildBadge badge={grp.guild.badge} />}
                        {grp.label} <span className="font-normal text-zinc-500">· {grp.members.length}</span>
                      </h3>
                      <ul className="flex flex-wrap gap-2">
                        {grp.members.map((p) => (
                          <MemberChip key={p.name} person={p} guilds={[]} />
                        ))}
                      </ul>
                    </section>
                  ))}
              </div>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {people.map((p) => (
                  <MemberChip key={p.name} person={p} guilds={guildsOf(p.name)} />
                ))}
              </ul>
            )}
          </div>

          {GESTALT_SET_UP && (
            <div data-pdf-exclude>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => openAgent(fill("Suggest strength pairings for the {party}"))}
              >
                <Bot aria-hidden="true" className="size-4" />
                Ask Gestalt for {word("alliance", { many: true, lower: true })}
              </Button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/* ---------- Common strengths (the wheel's data as a list) ---------- */

function CommonStrengths({ people }: { people: Person[] }) {
  const { party } = useTerms();
  const [open, setOpen] = useState(false);
  const rows = useMemo(() => commonStrengths(people), [people]);
  const n = Math.max(1, people.length);
  const shown = open ? rows : rows.slice(0, COMMON_SHOWN);

  return (
    <section aria-labelledby="common-heading" className="rounded-xl border bg-card p-4">
      <h2 id="common-heading" className="text-base font-semibold">
        Most common strengths <span className="font-normal text-muted-foreground">· top 10</span>
      </h2>
      <table className="mt-3 w-full text-sm">
        <caption className="sr-only">Number of people with each theme in their {midWord("top5")} and in ranks 6 to 10</caption>
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            <th scope="col" className="pb-1 font-medium">Theme</th>
            <th scope="col" className="w-2/5 pb-1 font-medium"><span className="sr-only">Share of {party}</span></th>
            <th scope="col" className="pb-1 text-right font-medium">{labelWord("top5")}</th>
            <th scope="col" className="pb-1 text-right font-medium">6–10</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => {
            const d = r.domain;
            return (
              <tr key={r.theme} className="border-t">
                <th scope="row" className="py-1.5 pr-2 text-left font-medium">
                  <span className="flex items-center gap-2">
                    <DomainDot domain={d} />
                    {r.theme}
                  </span>
                </th>
                <td className="py-1.5 pr-3">
                  <div className="flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                    <span style={{ width: `${(r.top5 / n) * 100}%`, background: DOMAIN_HEX[d].strong }} />
                    <span style={{ width: `${(r.top10 / n) * 100}%`, background: DOMAIN_HEX[d].strong, opacity: 0.4 }} />
                  </div>
                </td>
                <td className="py-1.5 text-right tabular-nums font-semibold">{r.top5}</td>
                <td className="py-1.5 text-right tabular-nums">{r.top10}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length > COMMON_SHOWN && (
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={open}
          className="-ml-2 mt-1"
          data-pdf-exclude
          onClick={() => setOpen((o) => !o)}
        >
          <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform", open && "rotate-180")} />
          {open ? "Show fewer" : `Show all ${rows.length}`}
        </Button>
      )}
    </section>
  );
}

/* ---------- Check-ins ---------- */

function CheckIns({ people }: { people: Person[] }) {
  const query = usePlans();
  const groups = useMemo(() => questLog(query.data ?? [], people), [query.data, people]);

  return (
    <section aria-labelledby="checkins-heading" className="rounded-xl border bg-card p-4">
      <h2 id="checkins-heading" className="mb-3 text-base font-semibold">
        {word("quest")} log
      </h2>
      {query.isPending ? (
        <div role="status" aria-label={`Loading ${word("quest", { many: true, lower: true })}`} className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : query.isError ? (
        <ConnectorErrorState
          error={query.error}
          connector="OneDrive for Business"
          className="py-6"
          action={
            <Button variant="outline" size="sm" onClick={() => query.refetch()}>
              Try again
            </Button>
          }
        />
      ) : groups.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title={`No ${word("quest", { many: true, lower: true })} yet`}
          action={
            <Button asChild size="sm" data-pdf-exclude>
              <Link to="/people">Start a {word("quest", { lower: true })}</Link>
            </Button>
          }
          className="py-8"
        />
      ) : (
        <div className="space-y-4">
          {groups.map((g) => (
            <div key={g.keyResult || "__none"}>
              <div className="mb-1 flex items-center gap-3">
                <h3 className="min-w-0 flex-1 wrap-anywhere text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  {g.keyResult || "No key result"}
                </h3>
                <span className="text-xs tabular-nums" aria-label={g.doneLabel}>
                  {g.done}/{g.plans.length} done
                </span>
                <span aria-hidden="true" className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                  <span className="block h-full rounded-full bg-green-600" style={{ width: `${(g.done / g.plans.length) * 100}%` }} />
                </span>
              </div>
        <ul className="divide-y text-sm">
          {g.plans.map((p) => (
            <li key={p.person} className="py-2">
              <Link
                to={personHref(p.person)}
                className="-mx-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-2 py-1 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Avatar name={p.person} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="block wrap-anywhere font-medium">{p.person}</span>
                  <span className="block wrap-anywhere text-xs text-muted-foreground">
                    {questLine(p)}
                  </span>
                </span>
                <span className="text-xs tabular-nums">{formatDate(p.checkIn, "MMM d") || "No check-in"}</span>
                {isOverdue(p) && <OverdueBadge />}
                <StatusBadge status={p.status} />
              </Link>
            </li>
          ))}
        </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ---------- Coverage: Entra ID party vs. roster ---------- */

function MissingRow({ m }: { m: DirectoryPerson }) {
  return (
    <li className="flex items-center gap-3 py-2">
      <Avatar name={m.displayName} entraId={m.id} size="md" />
      <span className="min-w-0 flex-1">
        <span className="block wrap-anywhere font-medium">{m.displayName}</span>
        {m.jobTitle && <span className="block wrap-anywhere text-xs text-muted-foreground">{m.jobTitle}</span>}
      </span>
      <span data-pdf-exclude>
        <AddProfileButton startPick={m} label="Add" size="sm" variant="ghost" ariaLabel={`Add a profile for ${m.displayName}`} />
      </span>
    </li>
  );
}

/** Missing profiles across a whole organization, grouped by which of your direct reports they sit under. */
function OrgMissing({ missing, org, leads }: { missing: DirectoryPerson[]; org: OrgMember[]; leads: DirectoryPerson[] }) {
  const groups = orgMissing(missing, org, leads);
  return (
    <div className="mt-1 space-y-2">
      {groups.map((g) => (
        <details key={g.key || "direct"} className="rounded-lg border px-3 py-1" open={groups.length <= 2}>
          <summary className="cursor-pointer py-1 text-sm font-semibold">
            {g.label} · {g.people.length}
          </summary>
          <ul className="divide-y text-sm">
            {g.people.map((m) => (
              <MissingRow key={m.id} m={m} />
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}

function Coverage({ people }: { people: Person[] }) {
  const { team, isPending, error, noTeam } = useDirectoryTeam();
  const { guild } = useScope();
  const { party } = useTerms();
  const resolved = useCrawlerResolutions(people);
  const signOff = useSignOff();

  const { guildLead, scope, members, covered, missing, pct, missingMail } = partyCoverage(people, team, guild, resolved.values());
  const recruit = recruitEmail(missing.length, signOff);

  return (
    <section aria-labelledby="coverage-heading" className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 id="coverage-heading" className="text-base font-semibold">
          {word("level")}
          {team && (
            <span className="font-normal text-muted-foreground">
              {" "}
              ·{" "}
              {scope}
            </span>
          )}
        </h2>
        {missing.length > 0 && missingMail.length > 0 && (
          <div data-pdf-exclude>
            <EmailButton
              size="sm"
              label={recruit.label}
              draft={{
                title: recruit.title,
                description: recruit.description,
                defaultTo: missingMail.join("; "),
                defaultSubject: recruit.subject,
                defaultNote: recruit.note,
                buildHtml: (note) => inviteEmailHtml(note),
              }}
            />
          </div>
        )}
      </div>

      {isPending ? (
        <div role="status" aria-label={`Loading your ${party} from Entra ID`} className="mt-3 space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-8 w-2/3" />
        </div>
      ) : error ? (
        <ConnectorErrorState error={error} connector="Office 365 Users" className="py-6" />
      ) : noTeam || !team || members.length === 0 ? (
        <p className="mt-3 text-sm">No manager or direct reports found for you in Entra ID.</p>
      ) : (
        <>
          <div className="mt-3 flex items-end gap-3">
            <p className="text-3xl font-extrabold tabular-nums tracking-tight">
              {covered.length}
              <span className="text-lg font-semibold text-muted-foreground"> of {members.length}</span>
            </p>
            <p className="pb-1 text-sm">{word("crawler", { many: true, lower: true })} have a profile</p>
          </div>
          <div
            className="mt-2 h-2 overflow-hidden rounded-full bg-muted"
            role="img"
            aria-label={`${pct}% of the ${party} has a strengths profile`}
          >
            <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
          {missing.length === 0 ? (
            <p className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-green-800 dark:text-green-300">
              <CheckCircle2 aria-hidden="true" className="size-4" />
              Everyone in the {party} has a profile
            </p>
          ) : (
            <>
              <h3 className="mt-4 text-xs font-semibold text-muted-foreground">No profile yet</h3>
              {team.org && !guildLead ? (
                <OrgMissing missing={missing} org={team.org} leads={team.leads ?? []} />
              ) : (
              <ul className="mt-1 divide-y text-sm">
                {missing.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 py-2">
                    <Avatar name={m.displayName} entraId={m.id} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="block wrap-anywhere font-medium">{m.displayName}</span>
                      {m.jobTitle && <span className="block wrap-anywhere text-xs text-muted-foreground">{m.jobTitle}</span>}
                    </span>
                    <span data-pdf-exclude>
                      <AddProfileButton
                        startPick={m}
                        label="Add"
                        size="sm"
                        variant="ghost"
                        ariaLabel={`Add a profile for ${m.displayName}`}
                      />
                    </span>
                  </li>
                ))}
              </ul>
              )}
            </>
          )}
          {team.truncated && !guildLead && (
            <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">Your organization is very large, so only part of it is shown.</p>
          )}
        </>
      )}
      <PartialProfiles people={people} />
    </section>
  );
}

function PartialProfiles({ people }: { people: Person[] }) {
  const partial = partialProfiles(people);
  const resolved = useCrawlerResolutions(partial);
  const signOff = useSignOff();
  if (partial.length === 0) return null;
  const mail = partial
    .map((p) => {
      const r = resolved.get(p.name);
      return r?.status === "found" ? r.person.mail : "";
    })
    .filter(Boolean);
  const ask = askAll34Email(partial.length, mail.length, signOff);
  return (
    <div className="mt-4 border-t pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-muted-foreground">{labelWord("top5")} only · {partial.length}</h3>
        {mail.length > 0 && (
          <span data-pdf-exclude>
            <EmailButton
              size="sm"
              variant="ghost"
              label={ask.label}
              draft={{
                title: ask.title,
                description: ask.description,
                defaultTo: mail.join("; "),
                defaultSubject: ask.subject,
                defaultNote: ask.note,
                buildHtml: (note) => all34EmailHtml(note),
              }}
            />
          </span>
        )}
      </div>
      <ul className="mt-1 flex flex-wrap gap-2">
        {partial.map((p) => (
          <li key={p.name} className="max-w-full min-w-0">
            <Link
              to={personHref(p.name)}
              className="inline-flex max-w-full items-center gap-2 rounded-full border py-0.5 pr-2.5 pl-0.5 text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Avatar name={p.name} size="sm" domain={p.dominantDomains[0]} />
              <span className="min-w-0 wrap-anywhere">{p.name}</span>
              <ClassTag domain={p.dominantDomains[0]} />
              <span className="text-xs text-muted-foreground">{p.themes.length}/34</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- Page ---------- */

function TeamOverview({ people, pairings, roster }: { people: Person[]; pairings: Pairing[]; roster: Roster }) {
  const reportRef = useRef<HTMLDivElement>(null);
  const { guild } = useScope();
  const plansQuery = usePlans();
  const plans = (plansQuery.data ?? []).filter((p) => people.some((x) => x.name === p.person));
  const resolved = useCrawlerResolutions(people);
  const signOff = useSignOff();
  const teamMail = partyMail(people, (n) => resolved.get(n), plans);
  const share = overviewEmail(people, guild, signOff);

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <div className={cn("flex flex-wrap items-center justify-between gap-3", STICKY_TITLE)}>
        {guild ? (
          <div className="flex items-center gap-3">
            <GuildBadge badge={guild.badge} size="lg" />
            <div>
            <p className="text-xs text-primary announce:font-mono announce:tracking-[0.25em] announce:uppercase">{word("guild")} overview</p>
            <h1 className="text-xl font-black announce:tracking-[0.12em] announce:uppercase">{guild.name}</h1>
            </div>
          </div>
        ) : (
          <h1 className="text-xl font-black announce:tracking-[0.12em] announce:uppercase">{word("party")} overview</h1>
        )}
        <div className="flex flex-wrap items-start gap-2" data-pdf-exclude>
        <AddProfileButton />
        <ClearLeftoversButton />
        <ShareActions
          emailLabel={share.label}
          draft={{
            title: share.title,
            description: share.description,
            defaultTo: teamMail.join("; "),
            defaultSubject: share.subject,
            defaultNote: share.note,
            buildHtml: (note, attached) => teamEmailHtml(people, note, attached),
            pdf: { targetRef: reportRef, fileName: share.fileName, options: fittedPdfOptions(reportRef, { orientation: "landscape" }) },
          }}
        />
        </div>
      </div>

      {!guild && <GuildsStrip roster={roster} />}

      <DisclosureControls className="-mb-2 justify-end" />
      <ThisWeek people={people} pairings={pairings} />
      <ConnectSeasonCard people={people} pairings={pairings} />
      <PartyLoot people={people} />

      <Deferred minHeight={320} order={1}>
        <LeadThisWeek people={people} />
      </Deferred>
      <BestiarySummary />

      <div ref={reportRef} className="space-y-4 bg-background">
        <Hero people={people} plans={plans} plansLoaded={plansQuery.isSuccess} />
        <Deferred minHeight={240} order={2}>
          <TeamInsights people={people} />
        </Deferred>
        <PartyCombosCard people={people} />
        <Deferred minHeight={420} order={3}>
          <div className="grid gap-4 xl:grid-cols-2">
            <CommonStrengths people={people} />
            <div className="space-y-4">
              {guild?.kind !== "tag" && <Coverage people={people} />}
              <CheckIns people={people} />
            </div>
          </div>
        </Deferred>
        <Deferred minHeight={480} order={4}>
          <ThemeMap people={people} />
        </Deferred>
      </div>
    </div>
  );
}

export function HomePage() {
  return <WithRoster>{(roster) => <TeamOverview people={roster.people} pairings={roster.pairingHistory} roster={roster} />}</WithRoster>;
}
