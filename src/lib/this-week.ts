import { formatDate, type DevelopmentPlan } from "@/lib/development";
import { lastDate, notesFor, openFollowUps, type PersonNotes } from "@/lib/manager-notes";
import { PATH_REFRESH_DAYS } from "@/lib/paths";
import {
  ALLIANCE_QUIET_DAYS,
  DUEL_GAP_DAYS,
  FOLLOW_UP_WINDOW_DAYS,
  RECOGNITION_GAP_DAYS,
  WEEK_AHEAD_DAYS,
  addDays,
  daysBetween,
  localDay,
  weekdayOf,
} from "@/lib/day";
import { performanceConversation } from "@/lib/company-model";
import { dueIn } from "@/lib/text";
import { namesMatch } from "@/lib/names";
import { firstName, isPartialProfile, personHref, type Pairing, type Person } from "@/lib/roster";
import { activeSkin, fill } from "@/lib/skin";

export type WeekKind =
  | "quest-overdue"
  | "quest-due"
  | "followups"
  | "alliance"
  | "one-on-one"
  | "recognize"
  | "no-quest"
  | "all34"
  | "duel-soon"
  | "notes-due"
  | "connect"
  | "loot"
  | "boss-reveal"
  | "boss-matchup"
  | "boss-rerun"
  | "boss-gap"
  | "boss-readiness"
  /** One Crawler's rows, folded into one when there are FOLD_AT or more. */
  | "folded";

export interface WeekItem {
  id: string;
  kind: WeekKind;
  /** 0 = do now, 1 = this week, 2 = keep growing */
  priority: 0 | 1 | 2;
  title: string;
  detail: string;
  person?: string;
  names?: string[];
  /** Where it links, when not a crawler's page (an in-page anchor starts with #). */
  to?: string;
  /** A folded row: how many rows it gathers. */
  count?: number;
}

export interface WeekExtras {
  /** Duels from your calendar (ISO date-times), when it can be read. */
  duels?: Record<string, { last?: string; next?: string }>;
  /** Performance season (at Microsoft, Connect season): days left, and who still has gaps. */
  connect?: { daysLeft: number; needPrep: string[] };
  /** Unopened loot boxes from Gestalt for the people on screen, and how many are the top grade. */
  loot?: { fresh: number; legendary: number };
  /** Boss Rooms rows (bossWeekItems, built with this scope's `covers`), merged, sorted and folded with the rest. */
  boss?: WeekItem[];
  /** The Manager's own Profile, when the directory knows it: their own rows are left out. */
  me?: Person;
}

/** A Crawler's last Duel (1:1): the later of their last Duel note and the calendar's last Duel, as a local day ("" for neither). */
export function lastDuelDay(pn: PersonNotes, calendarLast?: string): string {
  const noted = lastDate(pn.notes);
  const met = calendarLast ? localDay(calendarLast) : "";
  return met > noted ? met : noted;
}

/* ---------- Who the weekly lists cover ---------- */

export interface WeeklyScope {
  /** The people on screen, minus the Manager's own Profile. */
  people: Person[];
  /** True for a name the weekly lists are about: on screen, and not the Manager. */
  covers: (name: string) => boolean;
  /** True for the Manager's own name (any case or spacing); never true when no Profile is known. */
  isManager: (name: string) => boolean;
}

/**
 * Who This week and Lead this week are about: the people on screen, minus the Manager's own Profile when the
 * directory found one (useMyProfile). With none known, nobody is left out: hiding a Crawler by a wrong guess is
 * worse than showing the Manager.
 */
export function weeklyScope(people: Person[], me: Person | undefined): WeeklyScope {
  const isManager = (name: string) => !!me && namesMatch(name, me.name);
  const covered = people.filter((p) => !isManager(p.name));
  const names = new Set(covered.map((p) => p.name));
  return { people: covered, covers: (name) => names.has(name), isManager };
}

/* ---------- Folding ---------- */

/** A Crawler with this many one-person rows or more gets one folded row in their place. */
export const FOLD_AT = 3;

/** A short label for each kind of one-person row, for a folded row's brief list (never the row's own detail, which can hold private note text). */
const SHORT: Partial<Record<WeekKind, string>> = {
  "quest-overdue": "{Quest} check-in overdue",
  "quest-due": "{Quest} check-in",
  followups: "Close follow-ups",
  "one-on-one": "Log {duel:a,plain}",
  recognize: "Recognize",
  "no-quest": "Set {quest:a}",
  all34: "Ask for their All 34",
  "duel-soon": "{Duel} coming up",
  "notes-due": "Add {duel:plain} notes",
  "boss-readiness": "Check readiness",
  "boss-gap": "Start their {stretch}",
};

const byUrgency = (a: WeekItem, b: WeekItem) => a.priority - b.priority || a.title.localeCompare(b.title);
/** A row about one Crawler alone (a row naming two people, or none, never folds). */
const soloOf = (r: WeekItem) => (r.person && (r.names?.length ?? 0) <= 1 ? r.person : "");

/** Sorted rows, with every Crawler's FOLD_AT or more one-person rows folded into one, sorted again. */
function fold(sorted: WeekItem[]): WeekItem[] {
  const byPerson = new Map<string, WeekItem[]>();
  for (const r of sorted) {
    const who = soloOf(r);
    if (who) byPerson.set(who, [...(byPerson.get(who) ?? []), r]);
  }
  const out = sorted.filter((r) => !soloOf(r) || byPerson.get(soloOf(r))!.length < FOLD_AT);
  for (const [who, rows] of byPerson) {
    if (rows.length < FOLD_AT) continue;
    out.push({
      id: `fold-${who}`,
      kind: "folded",
      priority: rows[0]!.priority,
      person: who,
      title: `${rows.length} things for ${firstName(who)}`,
      detail: rows.map((r) => (SHORT[r.kind] ? fill(SHORT[r.kind]!) : r.title)).join(" · "),
      count: rows.length,
    });
  }
  return out.sort(byUrgency);
}

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const weekday = (day: string) => WEEKDAY[weekdayOf(day)] ?? "";

/** "2 Legendary." or "2 for several people.", as the Skin writes a count of its top rarity (its rarityCount). */
function legendaryCount(n: number): string {
  const { rarities, rarityCount } = activeSkin().labels;
  return rarityCount.replace("{n}", String(n)).replace("{name}", rarities.legendary).replace("{lower}", rarities.legendary.toLowerCase());
}

function ago(days: number): string {
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

export function thisWeek(
  people: Person[],
  pairings: Pairing[],
  plans: DevelopmentPlan[],
  notes: Record<string, PersonNotes> | undefined,
  today: string,
  extras: WeekExtras = {},
): WeekItem[] {
  const items: WeekItem[] = [];
  const scope = weeklyScope(people, extras.me);
  const weekEnd = addDays(today, WEEK_AHEAD_DAYS);
  const perf = performanceConversation();
  const needPrep = (extras.connect?.needPrep ?? []).filter((n) => !scope.isManager(n));
  if (perf && extras.connect && needPrep.length) {
    const { daysLeft } = extras.connect;
    const n = needPrep.length;
    const who = needPrep.slice(0, 3).map(firstName).join(", ") + (n > 3 ? ` and ${n - 3} more` : "");
    items.push({
      id: "connect",
      kind: "connect",
      priority: daysLeft <= 7 ? 0 : 1,
      title: `${perf.name} in ${daysLeft === 0 ? "less than a day" : daysLeft === 1 ? "1 day" : `${daysLeft} days`}: prep ${fill(n === 1 ? "1 {crawler}" : `${n} {crawler:many}`)}`,
      detail: `Gaps for ${who}.`,
      names: needPrep,
      to: "#connect-season",
    });
  }

  if (extras.loot && extras.loot.fresh > 0) {
    const { fresh, legendary } = extras.loot;
    items.push({
      id: "loot",
      kind: "loot",
      priority: 1,
      title: `Open ${fill(fresh === 1 ? "1 {lootBox}" : `${fresh} {lootBox:many}`)} from Gestalt`,
      detail: legendary ? `${legendaryCount(legendary)} Claim what helps and toss the rest.` : "Claim what helps and toss the rest.",
      to: "#loot",
    });
  }

  for (const p of scope.people) {
    const first = firstName(p.name);
    const plan = plans.find((x) => x.person === p.name);
    const active = plan && plan.goal.trim() && plan.status !== "done";
    if (active && plan.checkIn && plan.checkIn < today) {
      items.push({ id: `qo-${p.name}`, kind: "quest-overdue", priority: 0, person: p.name, title: fill`Check in on ${first}'s {quest}`, detail: `Check-in was due ${ago(daysBetween(plan.checkIn, today))}.` });
    } else if (active && plan.checkIn && plan.checkIn <= weekEnd) {
      items.push({ id: `qd-${p.name}`, kind: "quest-due", priority: 1, person: p.name, title: fill`{Quest} check-in with ${first}`, detail: `Due ${dueIn(daysBetween(today, plan.checkIn))}.` });
    }

    if (notes) {
      const pn = notesFor(notes, p.name);
      const open = openFollowUps(pn);
      if (open.length) {
        items.push({ id: `fu-${p.name}`, kind: "followups", priority: open.some((o) => daysBetween(o.date, today) > FOLLOW_UP_WINDOW_DAYS) ? 0 : 1, person: p.name, title: `${open.length} open follow-up${open.length === 1 ? "" : "s"} with ${first}`, detail: open[0]!.item.text });
      }
      const last1 = lastDate(pn.notes);
      const cal = extras.duels?.[p.name];
      const calLast = cal?.last ? localDay(cal.last) : "";
      const calNext = cal?.next ? localDay(cal.next) : "";
      if (calNext && calNext >= today && calNext <= addDays(today, WEEK_AHEAD_DAYS - 1)) {
        const d = daysBetween(today, calNext);
        items.push({ id: `ds-${p.name}`, kind: "duel-soon", priority: d <= 1 ? 0 : 1, person: p.name, title: fill`{Duel} with ${first} ${d === 0 ? "today" : d === 1 ? "tomorrow" : `on ${weekday(calNext)}`}`, detail: fill("Open their {duel prep:plain}."), to: `${personHref(p.name)}#crawler-duel` });
      }
      const effective = lastDuelDay(pn, cal?.last);
      if (calLast && calLast > last1 && daysBetween(calLast, today) <= FOLLOW_UP_WINDOW_DAYS) {
        items.push({ id: `nd-${p.name}`, kind: "notes-due", priority: 2, person: p.name, title: fill`Add notes from your {duel} with ${first}`, detail: fill`{Duel} on ${formatDate(calLast, "EEE, MMM d")}; no notes yet.` });
      } else if (!effective || daysBetween(effective, today) >= DUEL_GAP_DAYS) {
        items.push({ id: `oo-${p.name}`, kind: "one-on-one", priority: 1, person: p.name, title: fill`Log {duel:a,plain} with ${first}`, detail: last1 ? fill`Last {duel:plain} note ${ago(daysBetween(last1, today))}.` : fill("No {duel:plain} notes yet.") });
      }
      const lastR = lastDate(pn.recognitions);
      if (!lastR || daysBetween(lastR, today) >= RECOGNITION_GAP_DAYS) {
        items.push({ id: `rc-${p.name}`, kind: "recognize", priority: 1, person: p.name, title: `Recognize ${first}`, detail: lastR ? `Last recognized ${ago(daysBetween(lastR, today))}.` : "No recognition logged yet." });
      }
    }

    if (!active) {
      items.push({ id: `nq-${p.name}`, kind: "no-quest", priority: 2, person: p.name, title: fill`Set {quest:a} for ${first}`, detail: plan?.status === "done" ? fill("Last {quest} is done. Time for the next one.") : "No development goal yet." });
    }
    if (isPartialProfile(p)) {
      items.push({ id: `a34-${p.name}`, kind: "all34", priority: 2, person: p.name, title: `Ask ${first} for their All 34`, detail: `Only ${p.themes.length} of 34 themes on file.` });
    }
  }

  for (const h of pairings) {
    if (h.status !== "active" || h.names.length < 2 || h.names.some(scope.isManager)) continue;
    const label = h.names.map(firstName).join(" + ");
    if (h.checkIn && h.checkIn < today) {
      items.push({ id: `al-${h.key}`, kind: "alliance", priority: 0, names: h.names, title: `Check in on ${label}`, detail: fill`{Alliance} check-in was due ${ago(daysBetween(h.checkIn, today))}.` });
    } else if (h.checkIn && h.checkIn <= weekEnd) {
      items.push({ id: `al-${h.key}`, kind: "alliance", priority: 1, names: h.names, title: fill`{Alliance} check-in: ${label}`, detail: `Due ${dueIn(daysBetween(today, h.checkIn))}.` });
    } else if (!h.checkIn && h.date && daysBetween(h.date, today) >= ALLIANCE_QUIET_DAYS) {
      items.push({ id: `al-${h.key}`, kind: "alliance", priority: 1, names: h.names, title: `Set a check-in for ${label}`, detail: `Formed ${ago(daysBetween(h.date, today))} with no check-in set.` });
    }
  }

  const boss = (extras.boss ?? []).filter((r) => !(r.person && scope.isManager(r.person)) && !(r.names ?? []).some(scope.isManager));
  return fold([...items, ...boss].sort(byUrgency));
}

/** What Lead this week's moves are worded from: the same notes, Quests, Duels (1:1) and day limits as This week. */
export interface LeadCounts {
  overdueQuests: number;
  noQuest: number;
  needOneOnOne: number;
  needRecognition: number;
  openFollowUps: number;
  /** Crawlers with no Path on file, or one due a refresh (only once the notes are read). */
  needPath: number;
  /** Their first names, to say who. */
  needPathNames: string[];
}

/**
 * Lead this week's counts for the people on screen, leaving out the Manager's own Profile (`me`) as This week does.
 * A Duel (1:1) counts from its notes or the calendar's last one, whichever is later.
 */
export function leadCounts(
  people: Person[],
  plans: DevelopmentPlan[],
  notes: Record<string, PersonNotes> | undefined,
  duels: Record<string, { last?: string }>,
  today: string,
  me?: Person,
): LeadCounts {
  const out: LeadCounts = { overdueQuests: 0, noQuest: 0, needOneOnOne: 0, needRecognition: 0, openFollowUps: 0, needPath: 0, needPathNames: [] };
  for (const p of weeklyScope(people, me).people) {
    const plan = plans.find((x) => x.person === p.name && x.goal.trim() && x.status !== "done");
    if (!plan) out.noQuest++;
    else if (plan.checkIn && plan.checkIn < today) out.overdueQuests++;
    const pn = notesFor(notes, p.name);
    const l1 = lastDuelDay(pn, duels[p.name]?.last);
    if (!l1 || daysBetween(l1, today) >= DUEL_GAP_DAYS) out.needOneOnOne++;
    const lr = lastDate(pn.recognitions);
    if (!lr || daysBetween(lr, today) >= RECOGNITION_GAP_DAYS) out.needRecognition++;
    out.openFollowUps += openFollowUps(pn).length;
    if (notes && (!pn.path || daysBetween(pn.path.date, today) >= PATH_REFRESH_DAYS)) {
      out.needPath++;
      out.needPathNames.push(firstName(p.name));
    }
  }
  return out;
}
