import { formatDate, type DevelopmentPlan } from "@/lib/development";
import { lastDate, notesFor, openFollowUps, type PersonNotes } from "@/lib/manager-notes";
import { daysSince } from "@/lib/playbook";
import { performanceConversation } from "@/lib/company-model";
import { dueIn } from "@/lib/text";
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
  | "boss-readiness";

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
}

export interface WeekExtras {
  /** Duels from your calendar (ISO date-times), when it can be read. */
  duels?: Record<string, { last?: string; next?: string }>;
  /** Performance season (at Microsoft, Connect season): days left, and who still has gaps. */
  connect?: { daysLeft: number; needPrep: string[] };
  /** Unopened loot boxes from Gestalt for the people on screen, and how many are the top grade. */
  loot?: { fresh: number; legendary: number };
}

const pad = (n: number) => String(n).padStart(2, "0");
/** An ISO date-time as a local yyyy-MM-dd. */
export function localDay(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const weekday = (day: string) => WEEKDAY[new Date(`${day}T12:00:00`).getDay()] ?? "";

/** "2 Legendary." or "2 for several people.", as the Skin writes a count of its top rarity (its rarityCount). */
function legendaryCount(n: number): string {
  const { rarities, rarityCount } = activeSkin().labels;
  return rarityCount.replace("{n}", String(n)).replace("{name}", rarities.legendary).replace("{lower}", rarities.legendary.toLowerCase());
}

const ONE_ON_ONE_DAYS = 21;
const RECOGNIZE_DAYS = 30;
const ALLIANCE_QUIET_DAYS = 30;

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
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
  const weekEnd = addDays(today, 7);
  const perf = performanceConversation();
  if (perf && extras.connect && extras.connect.needPrep.length) {
    const { daysLeft, needPrep } = extras.connect;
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

  for (const p of people) {
    const first = firstName(p.name);
    const plan = plans.find((x) => x.person === p.name);
    const active = plan && plan.goal.trim() && plan.status !== "done";
    if (active && plan.checkIn && plan.checkIn < today) {
      items.push({ id: `qo-${p.name}`, kind: "quest-overdue", priority: 0, person: p.name, title: fill`Check in on ${first}'s {quest}`, detail: `Check-in was due ${ago(daysSince(plan.checkIn, today))}.` });
    } else if (active && plan.checkIn && plan.checkIn <= weekEnd) {
      items.push({ id: `qd-${p.name}`, kind: "quest-due", priority: 1, person: p.name, title: fill`{Quest} check-in with ${first}`, detail: `Due ${dueIn(daysSince(today, plan.checkIn))}.` });
    }

    if (notes) {
      const pn = notesFor(notes, p.name);
      const open = openFollowUps(pn);
      if (open.length) {
        items.push({ id: `fu-${p.name}`, kind: "followups", priority: open.some((o) => daysSince(o.date, today) > 14) ? 0 : 1, person: p.name, title: `${open.length} open follow-up${open.length === 1 ? "" : "s"} with ${first}`, detail: open[0]!.item.text });
      }
      const last1 = lastDate(pn.notes);
      const cal = extras.duels?.[p.name];
      const calLast = cal?.last ? localDay(cal.last) : "";
      const calNext = cal?.next ? localDay(cal.next) : "";
      if (calNext && calNext >= today && calNext <= addDays(today, 6)) {
        const d = daysSince(today, calNext);
        items.push({ id: `ds-${p.name}`, kind: "duel-soon", priority: d <= 1 ? 0 : 1, person: p.name, title: fill`{Duel} with ${first} ${d === 0 ? "today" : d === 1 ? "tomorrow" : `on ${weekday(calNext)}`}`, detail: fill("Open their {duel prep:plain}."), to: `${personHref(p.name)}#crawler-duel` });
      }
      const effective = calLast > last1 ? calLast : last1;
      if (calLast && calLast > last1 && daysSince(calLast, today) <= 14) {
        items.push({ id: `nd-${p.name}`, kind: "notes-due", priority: 2, person: p.name, title: fill`Add notes from your {duel} with ${first}`, detail: fill`{Duel} on ${formatDate(calLast, "EEE, MMM d")}; no notes yet.` });
      } else if (!effective || daysSince(effective, today) >= ONE_ON_ONE_DAYS) {
        items.push({ id: `oo-${p.name}`, kind: "one-on-one", priority: 1, person: p.name, title: fill`Log {duel:a,plain} with ${first}`, detail: last1 ? fill`Last {duel:plain} note ${ago(daysSince(last1, today))}.` : fill("No {duel:plain} notes yet.") });
      }
      const lastR = lastDate(pn.recognitions);
      if (!lastR || daysSince(lastR, today) >= RECOGNIZE_DAYS) {
        items.push({ id: `rc-${p.name}`, kind: "recognize", priority: 1, person: p.name, title: `Recognize ${first}`, detail: lastR ? `Last recognized ${ago(daysSince(lastR, today))}.` : "No recognition logged yet." });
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
    if (h.status !== "active" || h.names.length < 2) continue;
    const label = h.names.map(firstName).join(" + ");
    if (h.checkIn && h.checkIn < today) {
      items.push({ id: `al-${h.key}`, kind: "alliance", priority: 0, names: h.names, title: `Check in on ${label}`, detail: fill`{Alliance} check-in was due ${ago(daysSince(h.checkIn, today))}.` });
    } else if (h.checkIn && h.checkIn <= weekEnd) {
      items.push({ id: `al-${h.key}`, kind: "alliance", priority: 1, names: h.names, title: fill`{Alliance} check-in: ${label}`, detail: `Due ${dueIn(daysSince(today, h.checkIn))}.` });
    } else if (!h.checkIn && h.date && daysSince(h.date, today) >= ALLIANCE_QUIET_DAYS) {
      items.push({ id: `al-${h.key}`, kind: "alliance", priority: 1, names: h.names, title: `Set a check-in for ${label}`, detail: `Formed ${ago(daysSince(h.date, today))} with no check-in set.` });
    }
  }

  return items.sort((a, b) => a.priority - b.priority || a.title.localeCompare(b.title));
}
