import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlarmClock,
  Award,
  CalendarClock,
  ChevronRight,
  ClipboardList,
  Swords,
  Notebook,
  CalendarHeart,
  FileText,
  Gift,
  Handshake,
  ListTodo,
  NotebookPen,
  PartyPopper,
  DoorOpen,
  Users,
  RotateCcw,
  Sprout,
  HeartPulse,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { FunLine } from "@/components/strengths/easter-eggs";
import { Skeleton } from "@/components/ui/skeleton";
import { useNotes, usePlans, useTeamSettings } from "@/hooks/use-team-data";
import { useDuels } from "@/hooks/use-duels";
import { connectReadiness, connectSeason } from "@/lib/campaign-log";
import { notesFor } from "@/lib/manager-notes";
import { todayIso } from "@/lib/development";
import { personHref, type Pairing, type Person } from "@/lib/roster";
import { thisWeek, type WeekItem, type WeekKind } from "@/lib/this-week";
import { cn } from "@/lib/utils";
import { useClaims, useLoot } from "@/hooks/use-loot";
import { lootView } from "@/lib/loot";
import { Disclosure } from "@/components/strengths/disclosure";
import { revealSection } from "@/lib/disclosure";
import { useBossSignals } from "@/hooks/use-boss-insights";
import { bossWeekItems } from "@/lib/boss-integrations";
import { fill } from "@/lib/skin";

const KIND_ICON: Record<WeekKind, LucideIcon> = {
  "quest-overdue": AlarmClock,
  "quest-due": CalendarClock,
  followups: ListTodo,
  alliance: Handshake,
  "one-on-one": NotebookPen,
  recognize: Award,
  "no-quest": ClipboardList,
  all34: FileText,
  "duel-soon": Swords,
  "notes-due": Notebook,
  connect: CalendarHeart,
  loot: Gift,
  "boss-reveal": DoorOpen,
  "boss-matchup": Users,
  "boss-rerun": RotateCcw,
  "boss-gap": Sprout,
  "boss-readiness": HeartPulse,
};

const GROUPS: { priority: 0 | 1 | 2; label: string; tone: string }[] = [
  { priority: 0, label: "Do now", tone: "bg-red-600" },
  { priority: 1, label: "This week", tone: "bg-primary" },
  { priority: 2, label: "Keep growing", tone: "bg-emerald-600" },
];

const VISIBLE = 8;

function ItemRow({ item }: { item: WeekItem }) {
  const Icon = KIND_ICON[item.kind];
  const href = item.to ?? (item.person ? personHref(item.person) : "/partnerships");
  const body = (
    <>
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{item.title}</span>
        <span className="block truncate text-xs text-muted-foreground">{item.detail}</span>
      </span>
      <ChevronRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
    </>
  );
  const cls = "flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring";
  return (
    <li>
      {href.startsWith("#") ? (
        <a
          href={href}
          className={cls}
          onClick={(e) => {
            e.preventDefault();
            revealSection(href.slice(1));
          }}
        >
          {body}
        </a>
      ) : (
        <Link to={href} className={cls}>
          {body}
        </Link>
      )}
    </li>
  );
}

export function ThisWeek({ people, pairings }: { people: Person[]; pairings: Pairing[] }) {
  const plans = usePlans();
  const notes = useNotes();
  const settings = useTeamSettings();
  const duels = useDuels();
  const { loot } = useLoot();
  const claims = useClaims();
  const [showAll, setShowAll] = useState(false);
  const boss = useBossSignals();
  const today = todayIso();
  const items = useMemo(() => {
    const season = connectSeason(settings.data?.connectDate ?? "", settings.data?.lastConnectDate ?? "", today);
    const needPrep =
      season.inSeason && notes.data
        ? people
            .filter((p) => connectReadiness(p, notesFor(notes.data, p.name), (plans.data ?? []).find((x) => x.person === p.name), season.periodStart, pairings).gaps.length > 0)
            .map((p) => p.name)
        : [];
    const names = new Set(people.map((p) => p.name));
    const fresh =
      loot && claims.data
        ? lootView(loot.boxes, claims.data, { lastDuel: () => "", lastRecognition: () => "" }, { inScope: (n) => names.has(n) }).fresh
        : [];
    const names2 = new Set(people.map((p) => p.name));
    const bossItems = bossWeekItems(boss.sessions, boss.rooms, boss.plan, plans.data ?? [], today, (n) => names2.has(n), (n) => notesFor(notes.data, n).readiness?.date ?? "");
    return [...bossItems, ...thisWeek(people, pairings, plans.data ?? [], notes.data, today, {
      duels: duels.available ? duels.byName : undefined,
      connect: season.inSeason ? { daysLeft: season.daysLeft ?? 0, needPrep } : undefined,
      loot: { fresh: fresh.length, legendary: fresh.filter((b) => b.rarity === "legendary").length },
    })].sort((a, b) => a.priority - b.priority || a.title.localeCompare(b.title));
  }, [people, pairings, plans.data, notes.data, today, settings.data, duels.available, duels.byName, loot, claims.data, boss.sessions, boss.rooms, boss.plan]);

  const loading = plans.isPending || notes.isPending;
  const shown = showAll ? items : items.slice(0, VISIBLE);
  const counts = GROUPS.map((g) => items.filter((i) => i.priority === g.priority).length);

  return (
    <Disclosure
      id="this-week"
      title="This week"
      actions={
        !loading && items.length > 0 && (
          <p className="flex flex-wrap gap-3 text-xs text-muted-foreground">
            {GROUPS.map((g, i) => (
              <span key={g.label} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className={cn("size-2 rounded-full", g.tone)} />
                {g.label} {counts[i]}
              </span>
            ))}
          </p>
        )
      }
      summary={loading ? "Checking what needs you…" : items.length === 0 ? "All clear. Nothing needs you this week." : `Next: ${items[0]!.title}`}
    >
      <p className="mt-0.5 text-sm text-muted-foreground">{fill("What needs you, from your {quest:many}, {alliance:many}, {duel:plain} notes and recognition.")}</p>
      {loading ? (
        <div className="mt-3 space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-2/3" />
        </div>
      ) : items.length === 0 ? (
        <p className="mt-3 flex items-center gap-2 text-sm">
          <PartyPopper aria-hidden="true" className="size-4 text-primary" />
          All clear. Nothing needs you this week.
          {/* wording-ok: a FunLine shows only with Dungeon extras on */}
          <FunLine inline className="font-mono text-xs text-muted-foreground">The dungeon is quiet… too quiet.</FunLine>
        </p>
      ) : (
        <div className="mt-2 grid gap-x-6 md:grid-cols-3">
          {GROUPS.map((g) => {
            const list = shown.filter((i) => i.priority === g.priority);
            if (list.length === 0) return null;
            return (
              <div key={g.label} className="min-w-0">
                <h3 className="mt-2 flex items-center gap-1.5 px-2 font-mono text-xs font-semibold tracking-[0.2em] text-muted-foreground uppercase">
                  <span aria-hidden="true" className={cn("size-2 rounded-full", g.tone)} />
                  {g.label}
                </h3>
                <ul>
                  {list.map((i) => (
                    <ItemRow key={i.id} item={i} />
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
      {!loading && items.length > VISIBLE && (
        <Button variant="ghost" size="sm" className="mt-1" onClick={() => setShowAll((v) => !v)}>
          {showAll ? "Show fewer" : `Show all ${items.length}`}
        </Button>
      )}
    </Disclosure>
  );
}
