import { useMemo, useState } from "react";
import { ClassTag, NamesWithClass } from "@/components/strengths/easter-eggs";
import { Link } from "react-router-dom";
import { Bot, CalendarDays, CheckCheck, Handshake, History, RotateCcw, Unlink } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Calendar } from "@/components/ui/calendar";
import { useScope, useTerms } from "@/hooks/use-guilds";
import { STICKY_TITLE } from "@/lib/layout";
import { allianceNextMove } from "@/lib/playbook";
import { PRINCIPLES, bringsPrinciple } from "@/lib/leadership";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "sonner";
import { useRosterChanges } from "@/hooks/use-team-data";
import { formatDate, todayIso } from "@/lib/development";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/lib/store";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/states";
import { Avatar, DomainDot } from "@/components/strengths/primitives";
import { WithRoster } from "@/components/strengths/with-roster";
import { EmailButton } from "@/components/strengths/share-actions";
import { useDirectoryPerson, useSignOff } from "@/hooks/use-directory";
import { pairEmailHtml } from "@/lib/email";
import { pairInsights, type PairInsight } from "@/lib/partners";
import { DOMAIN_CONTRIBUTION } from "@/lib/theme-guide";
import { DOMAIN_HEX, firstName, initials, personHref, type Domain, type Pairing, type Person, type Roster } from "@/lib/roster";

const EVERYONE = "__all";

/* ---------- Domain compass (who sits where on the two axes) ---------- */

const ANCHOR: Record<Domain, { x: number; y: number; dx: number; dy: number }> = {
  "Strategic Thinking": { x: 78, y: 140, dx: 0, dy: 30 },
  Executing: { x: 402, y: 140, dx: 0, dy: 30 },
  Influencing: { x: 240, y: 52, dx: 34, dy: 0 },
  "Relationship Building": { x: 240, y: 228, dx: 34, dy: 0 },
};
const FONT = "Segoe UI, ui-sans-serif, system-ui, sans-serif";

function DomainCompass({ people, pairs }: { people: Person[]; pairs: PairInsight[] }) {
  const groups = new Map<Domain, Person[]>();
  people.forEach((p) => {
    const d = p.dominantDomains[0];
    if (d) groups.set(d, [...(groups.get(d) ?? []), p]);
  });
  const pos = new Map<string, { x: number; y: number; d: Domain }>();
  (Object.keys(ANCHOR) as Domain[]).forEach((d) => {
    const a = ANCHOR[d];
    const members = groups.get(d) ?? [];
    members.forEach((p, i) => {
      const offset = i - (members.length - 1) / 2;
      pos.set(p.name, { x: a.x + offset * a.dx, y: a.y + offset * a.dy, d });
    });
  });
  const desc = (Object.keys(ANCHOR) as Domain[])
    .map((d) => `${d}: ${(groups.get(d) ?? []).map((p) => p.name).join(", ") || "no one"}`)
    .join("; ");

  return (
    <figure className="overflow-hidden rounded-xl bg-zinc-950 p-4 text-zinc-50 ring-1 ring-zinc-800">
      <figcaption className="mb-2 text-base font-semibold text-white">Dominant domains</figcaption>
      <svg viewBox="0 0 480 280" role="img" aria-labelledby="compass-svg-title compass-svg-desc" className="h-auto w-full" fontFamily={FONT}>
        <title id="compass-svg-title">Crawlers placed by dominant domain, with complementary pairs linked</title>
        <desc id="compass-svg-desc">{desc}</desc>
        <line x1="130" y1="140" x2="350" y2="140" stroke="#3f3f46" strokeWidth="1.5" strokeDasharray="4 5" />
        <line x1="240" y1="84" x2="240" y2="196" stroke="#3f3f46" strokeWidth="1.5" strokeDasharray="4 5" />
        <text x="185" y="132" textAnchor="middle" fill="#a1a1aa" fontSize="11">thinkers ↔ doers</text>
        <text x="248" y="166" fill="#a1a1aa" fontSize="11">connectors ↕ persuaders</text>
        {pairs.map((p) => {
          const a = pos.get(p.a.name);
          const b = pos.get(p.b.name);
          if (!a || !b) return null;
          return (
            <line
              key={p.key}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={p.timesPaired > 0 ? "#71717a" : "#fafafa"}
              strokeOpacity={p.timesPaired > 0 ? 0.7 : 0.85}
              strokeWidth={p.axis ? 2.5 : 1.5}
              strokeDasharray={p.timesPaired > 0 ? "5 5" : undefined}
            />
          );
        })}
        {(Object.keys(ANCHOR) as Domain[]).map((d) => {
          const a = ANCHOR[d];
          const members = groups.get(d) ?? [];
          const labelY =
            d === "Influencing" ? 20 : d === "Relationship Building" ? 270 : a.y - 24 - ((members.length - 1) * a.dy) / 2;
          return (
            <text key={d} x={a.x} y={labelY} textAnchor="middle" fill={DOMAIN_HEX[d].bright} fontSize="12.5" fontWeight="700">
              {d}
            </text>
          );
        })}
        {[...pos.entries()].map(([name, p]) => (
          <g key={name}>
            <circle cx={p.x} cy={p.y} r="14" fill={DOMAIN_HEX[p.d].strong} stroke={DOMAIN_HEX[p.d].bright} strokeWidth="2" />
            <text x={p.x} y={p.y + 4} textAnchor="middle" fill="#ffffff" fontSize="10.5" fontWeight="700">
              {initials(name)}
            </text>
          </g>
        ))}
      </svg>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-300">
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-0.5 w-5 bg-zinc-50" />
          New alliance
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block w-5 border-t-2 border-dashed border-zinc-500" />
          Suggested before
        </li>
      </ul>
      <ul className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
        {(Object.keys(ANCHOR) as Domain[]).map((d) => (
          <li key={d} className="flex items-start gap-2">
            <span aria-hidden="true" className="mt-1 inline-block size-2.5 shrink-0 rounded-full" style={{ background: DOMAIN_HEX[d].bright }} />
            <span>
              <span className="font-medium text-white">{d}</span>
              <span className="text-zinc-400"> · {DOMAIN_CONTRIBUTION[d]}</span>
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/* ---------- Pair card ---------- */

const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/** Which leadership principle each of them brings, from their strengths. */
function pairPrinciples(a: Person, b: Person): string {
  const pa = PRINCIPLES.find((x) => x.id === bringsPrinciple(a));
  const pb = PRINCIPLES.find((x) => x.id === bringsPrinciple(b));
  if (pa && pb && pa.id === pb.id) return `Both have the same strongest principle, ${lowerFirst(pa.label)}. Bring in someone who covers the other two.`;
  if (pa && pb)
    return `${firstName(a.name)}'s strongest principle is ${lowerFirst(pa.label)}; ${firstName(b.name)}'s is ${lowerFirst(pb.label)}. Two of the three in one alliance.`;
  const one = pa ? { p: a, pr: pa } : pb ? { p: b, pr: pb } : null;
  return one ? `${firstName(one.p.name)}'s strongest principle is ${lowerFirst(one.pr.label)}.` : "";
}

function PairCard({ pair }: { pair: PairInsight }) {
  const { a, b, axis, axisSides, fits } = pair;
  const { guilds } = useScope();
  // Be boundary-less: an alliance that spans two guilds connects them.
  const inA = guilds.filter((g) => g.members.includes(a.name));
  const inB = guilds.filter((g) => g.members.includes(b.name));
  const crosses = inA.length > 0 && inB.length > 0 && !inA.some((g) => inB.includes(g));
  const principles = pairPrinciples(a, b);
  const aDir = useDirectoryPerson(a.name);
  const bDir = useDirectoryPerson(b.name);
  const signOff = useSignOff();
  const { pair: record } = useRosterChanges();
  const to = [aDir?.mail, bDir?.mail].filter(Boolean).join("; ");
  const brings: [string, string] | undefined =
    axis && axisSides ? [axis.brings[axis.ends.indexOf(axisSides[0])]!, axis.brings[axis.ends.indexOf(axisSides[1])]!] : undefined;
  return (
    <li className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <span className="flex -space-x-2">
            <Avatar name={a.name} size="md" domain={a.dominantDomains[0]} className="ring-2 ring-card" />
            <Avatar name={b.name} size="md" domain={b.dominantDomains[0]} className="ring-2 ring-card" />
          </span>
          <p className="font-semibold">
            <Link to={personHref(a.name)} className="hover:underline">{a.name}</Link> <ClassTag domain={a.dominantDomains[0]} />
            <span className="px-1.5 text-muted-foreground" aria-hidden="true">+</span>
            <span className="sr-only"> and </span>
            <Link to={personHref(b.name)} className="hover:underline">{b.name}</Link> <ClassTag domain={b.dominantDomains[0]} />
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {crosses && (
            <span
              className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-100"
              title={`Be boundary-less: connects ${inA[0]!.name} and ${inB[0]!.name}`}
            >
              Crosses guilds
            </span>
          )}
          {pair.timesPaired > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100">
              <History aria-hidden="true" className="size-3" />
              Suggested before{pair.lastPaired ? ` · ${pair.lastPaired}` : ""}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-900 dark:bg-blue-950 dark:text-blue-100">
              New alliance
            </span>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={record.isPending}
            onClick={() =>
              record.mutate(
                { a: a.name, b: b.name, date: todayIso() },
                {
                  onSuccess: () => toast.success("Alliance formed", { description: `${firstName(a.name)} + ${firstName(b.name)} is in the pairing history.` }),
                  onError: (err) => {
                    console.error("record pairing failed", err);
                    toast.error("Couldn't update the roster in OneDrive. Try again.");
                  },
                },
              )
            }
          >
            <CheckCheck aria-hidden="true" className="size-4" />
            Form alliance
          </Button>
          <EmailButton
            size="sm"
            label="Introduce"
            draft={{
              title: `Introduce ${firstName(a.name)} and ${firstName(b.name)}`,
              description: "A strengths partnership · sent from your Outlook",
              defaultTo: to,
              defaultSubject: `Strengths partners: ${firstName(a.name)} + ${firstName(b.name)}`,
              defaultNote: `Hi ${firstName(a.name)} and ${firstName(b.name)},\n\nYour strengths complement each other well, so I'd like you to partner up. Could you find 30 minutes this week to compare notes on how you each work best?\n\n${signOff}`,
              buildHtml: (note) =>
                pairEmailHtml(
                  {
                    a: a.name,
                    b: b.name,
                    axisLabel: axis?.label,
                    brings,
                    friction: axis?.friction,
                    fits: fits.map((f) => ({ a: `${f.a.theme} (${firstName(a.name)})`, b: `${f.b.theme} (${firstName(b.name)})` })),
                  },
                  note,
                ),
            }}
          />
        </div>
      </div>

      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        {axis && axisSides && (
          <>
            <div>
              <dt className="text-xs text-muted-foreground">{axis.label}</dt>
              <dd className="mt-0.5 space-y-1">
                {[a, b].map((p, i) => (
                  <p key={p.name} className="flex items-start gap-2">
                    <DomainDot domain={axisSides[i]!} className="mt-1.5" />
                    <span>
                      <span className="font-medium">{firstName(p.name)}</span> brings {axis.brings[axis.ends.indexOf(axisSides[i]!)]}
                    </span>
                  </p>
                ))}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Possible friction</dt>
              <dd className="mt-0.5">{axis.friction}</dd>
            </div>
          </>
        )}
        {principles && (
          <div className="sm:col-span-2">
            <dt className="text-xs text-muted-foreground">Leadership principles</dt>
            <dd className="mt-0.5">{principles}</dd>
          </div>
        )}
        {fits.length > 0 && (
          <div className="sm:col-span-2">
            <dt className="text-xs text-muted-foreground">Balancing themes</dt>
            <dd className="mt-1 flex flex-wrap gap-1.5">
              {fits.map((f) => (
                <span key={`${f.a.theme}-${f.b.theme}`} className="rounded-md bg-muted px-2 py-0.5 text-xs">
                  {f.a.theme} <span className="text-muted-foreground">#{f.a.rank}</span> ↔ {f.b.theme}{" "}
                  <span className="text-muted-foreground">#{f.b.rank}</span>
                </span>
              ))}
            </dd>
          </div>
        )}
      </dl>
    </li>
  );
}

/* ---------- Alliance log ---------- */

function AllianceRow({ h }: { h: Pairing }) {
  const { alliance } = useRosterChanges();
  const [dateOpen, setDateOpen] = useState(false);
  const overdue = h.status === "active" && !!h.checkIn && h.checkIn < todayIso();
  const next = allianceNextMove(h, todayIso());
  const ref = { names: h.names, date: h.date };
  const change = (patch: { status?: "active" | "ended"; checkIn?: string; endedOn?: string }, done: string) =>
    alliance.mutate(
      { ref, patch },
      {
        onSuccess: () => toast.success(done, { description: h.names.join(" + ") }),
        onError: (err) => {
          console.error("alliance update failed", err);
          toast.error("Couldn't update the roster in OneDrive. Try again.");
        },
      },
    );
  return (
    <li className="space-y-1.5 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">
          <NamesWithClass names={h.names} />
        </span>
        <span className="flex items-center gap-1.5">
          {overdue && (
            <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-900 dark:bg-red-950 dark:text-red-100">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-red-600" />
              Overdue
            </span>
          )}
          <span
            className={
              h.status === "active"
                ? "inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-900 dark:bg-blue-950 dark:text-blue-100"
                : "inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100"
            }
          >
            <span aria-hidden="true" className={h.status === "active" ? "size-1.5 rounded-full bg-blue-600" : "size-1.5 rounded-full bg-zinc-500"} />
            {h.status === "active" ? "Active" : "Ended"}
          </span>
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        {h.date ? `Formed ${formatDate(h.date, "MMM d, yyyy") || h.date}` : "Formed date not recorded"}
        {h.status === "ended" && h.endedOn ? ` · ended ${formatDate(h.endedOn, "MMM d, yyyy")}` : ""}
        {h.status === "active" && h.checkIn ? ` · check-in ${formatDate(h.checkIn, "MMM d, yyyy")}` : ""}
      </p>
      {h.note && <p className="text-muted-foreground">{h.note}</p>}
      {next && (
        <p className="text-sm">
          <span className="font-semibold text-primary">{next.stage} · next move: </span>
          {next.move}
        </p>
      )}
      <div className="flex flex-wrap gap-1.5" data-pdf-exclude>
        {h.status === "active" ? (
          <>
            <Popover open={dateOpen} onOpenChange={setDateOpen}>
              <PopoverTrigger asChild>
                <Button size="sm" variant="ghost" disabled={alliance.isPending} aria-label={`Set check-in for ${h.names.join(" and ")}`}>
                  <CalendarDays aria-hidden="true" className="size-4" />
                  {h.checkIn ? "Change check-in" : "Set check-in"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={h.checkIn ? parseISO(h.checkIn) : undefined}
                  onSelect={(d) => {
                    setDateOpen(false);
                    if (d) change({ checkIn: format(d, "yyyy-MM-dd") }, "Check-in set");
                  }}
                />
              </PopoverContent>
            </Popover>
            <Button
              size="sm"
              variant="ghost"
              disabled={alliance.isPending}
              aria-label={`End the alliance between ${h.names.join(" and ")}`}
              onClick={() => change({ status: "ended", endedOn: todayIso() }, "Alliance ended")}
            >
              <Unlink aria-hidden="true" className="size-4" />
              End
            </Button>
          </>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            disabled={alliance.isPending}
            aria-label={`Reactivate the alliance between ${h.names.join(" and ")}`}
            onClick={() => change({ status: "active" }, "Alliance reactivated")}
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            Reactivate
          </Button>
        )}
      </div>
    </li>
  );
}

const LOG_VISIBLE = 5;

function AllianceLog({ history }: { history: Pairing[] }) {
  const active = history.filter((h) => h.status === "active").length;
  const [all, setAll] = useState(false);
  const shown = all ? history : history.slice(0, LOG_VISIBLE);
  return (
    <section aria-labelledby="history-heading" className="rounded-lg border bg-card p-4">
      <h2 id="history-heading" className="mb-1 text-base font-semibold">
        Alliance log
      </h2>
      {history.length > 0 && (
        <p className="mb-2 text-xs text-muted-foreground">
          {active} active · {history.length - active} ended
        </p>
      )}
      {history.length === 0 ? (
        <p className="text-sm">No alliances formed yet.</p>
      ) : (
        <>
          <ol className="divide-y text-sm">
            {shown.map((h) => (
              <AllianceRow key={h.key} h={h} />
            ))}
          </ol>
          {history.length > LOG_VISIBLE && (
            <Button size="sm" variant="ghost" className="mt-1" aria-expanded={all} onClick={() => setAll((v) => !v)}>
              {all ? "Show the latest 5" : `Show all ${history.length}`}
            </Button>
          )}
        </>
      )}
    </section>
  );
}

/* ---------- Page ---------- */

// The strongest suggestions first; the rest are one click away.
const PAIRS_VISIBLE = 3;

function PartnershipsView({ roster }: { roster: Roster }) {
  const [focus, setFocus] = useState(EVERYONE);
  const [allPairs, setAllPairs] = useState(false);
  const pairs = useMemo(() => pairInsights(roster.people, roster.pairingHistory), [roster]);
  const visible = focus === EVERYONE ? pairs : pairs.filter((p) => p.a.name === focus || p.b.name === focus);
  const history = [...roster.pairingHistory].reverse();
  const openAgent = useAppStore((s) => s.openAgent);
  const { guild } = useScope();
  const { party } = useTerms();

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <div className={STICKY_TITLE}>
        <h1 className="text-xl font-black tracking-[0.12em] uppercase">Alliances</h1>
        {guild && <p className="text-sm text-muted-foreground">Within {guild.name}</p>}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="pairs-heading" className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="pairs-heading" className="text-base font-semibold">
              Suggested alliances <span className="font-normal text-muted-foreground">· {visible.length}</span>
            </h2>
            <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => openAgent("Suggest new strength pairings for the party")}>
              <Bot aria-hidden="true" className="size-4" />
              Ask Gestalt to pair crawlers
            </Button>
            {roster.people.length > 1 && (
              <Select
                value={focus}
                onValueChange={(v) => {
                  setFocus(v);
                  setAllPairs(false);
                }}
              >
                <SelectTrigger aria-label="Show pairs for" className="w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={EVERYONE}>Everyone</SelectItem>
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
            </div>
          </div>
          {roster.people.length < 2 ? (
            <div className="rounded-lg border bg-card">
              <EmptyState
                icon={Handshake}
                title="Not enough profiles yet"
                description={`Alliances need at least two crawlers; the ${party} has ${roster.people.length}.`}
              />
            </div>
          ) : visible.length === 0 ? (
            <div className="rounded-lg border bg-card">
              <EmptyState icon={Handshake} title={`No suggested alliances in the current ${party}`} />
            </div>
          ) : (
            <>
              <ul className="space-y-3">
                {(allPairs ? visible : visible.slice(0, PAIRS_VISIBLE)).map((p) => (
                  <PairCard key={p.key} pair={p} />
                ))}
              </ul>
              {visible.length > PAIRS_VISIBLE && (
                <Button variant="outline" size="sm" aria-expanded={allPairs} onClick={() => setAllPairs((v) => !v)}>
                  {allPairs ? "Show the top 3" : `Show all ${visible.length} suggestions`}
                </Button>
              )}
            </>
          )}
        </section>

        <div className="space-y-4">
          <DomainCompass people={roster.people} pairs={pairs} />
          <AllianceLog history={history} />
        </div>
      </div>
    </div>
  );
}

export function PartnershipsPage() {
  return <WithRoster>{(roster) => <PartnershipsView roster={roster} />}</WithRoster>;
}

