import { Office365OutlookService } from "../../generated";
import { primaryCalendarId } from "@/lib/calendar";
import { firstName } from "@/lib/roster";
import { momentDays, shiftMoment } from "@/lib/day";

// Duels (1:1s) from your own Outlook calendar: a meeting with exactly one other
// person who's in your party. Read live for your view only; nothing is stored.

export interface CalEvent {
  start: string; // ISO, UTC
  subject: string;
  /** Everyone invited, lowercased, without rooms. */
  people: string[];
  allDay: boolean;
  cancelled: boolean;
  webLink: string;
}

export interface DuelInfo {
  /** Most recent past duel (ISO), if any in the window. */
  last?: string;
  /** Next upcoming duel (ISO), if any in the window. */
  next?: string;
  nextLink?: string;
  /** Duels in the last 60 days. */
  count60: number;
  /** Typical days between duels, when there are at least two. */
  cadenceDays?: number;
}

export const PAST_DAYS = 60;
export const AHEAD_DAYS = 14;

const emails = (s: string | undefined) =>
  (s ?? "")
    .split(/[;,]/)
    .map((x) => x.trim().toLowerCase())
    .filter((x) => x.includes("@"));

const CANCELLED = /^\s*(canceled|cancelled)\s*:/i;
const ONE_ON_ONE = /\b1\s*[:\-/]?\s*1\b|\bone[\s-]on[\s-]one\b|\b1on1\b|\bcheck[\s-]?in\b|\bsync\b|\bcatch[\s-]?up\b/i;

export async function fetchCalendarWindow(now: Date): Promise<CalEvent[]> {
  const calendarId = await primaryCalendarId();
  const from = shiftMoment(now, -PAST_DAYS).toISOString();
  const to = shiftMoment(now, AHEAD_DAYS).toISOString();
  const result = await Office365OutlookService.GetEventsCalendarViewV3(calendarId, from, to, undefined, undefined, 500);
  if (!result.success) {
    console.error("calendar read failed", result.error);
    throw result.error;
  }
  return (result.data?.value ?? []).map((e) => ({
    start: e.start ? (e.start.endsWith("Z") ? e.start : `${e.start}Z`) : "",
    subject: e.subject ?? "",
    people: [...new Set([...emails(e.organizer), ...emails(e.requiredAttendees), ...emails(e.optionalAttendees)])],
    allDay: !!e.isAllDay,
    cancelled: CANCELLED.test(e.subject ?? ""),
    webLink: e.webLink ?? "",
  }));
}

/**
 * Which events are duels with which crawler. A duel is a timed, not cancelled
 * meeting with exactly one other person who's in the party, matched by email;
 * when an event lists no one, a 1:1-style subject with their name also counts.
 */
export function matchDuels(events: CalEvent[], myMail: string, people: { name: string; mail: string }[], now: Date): Record<string, DuelInfo> {
  const me = myMail.toLowerCase();
  const byMail = new Map(people.filter((p) => p.mail).map((p) => [p.mail.toLowerCase(), p.name]));
  const hits: Record<string, string[]> = {};
  const links: Record<string, Record<string, string>> = {};
  for (const e of events) {
    if (e.allDay || e.cancelled || !e.start || Number.isNaN(Date.parse(e.start))) continue;
    const others = e.people.filter((x) => x !== me);
    let who: string | undefined;
    if (others.length === 1) who = byMail.get(others[0]!);
    else if (others.length === 0 && ONE_ON_ONE.test(e.subject)) {
      const named = people.filter((p) => new RegExp(`(?<![\\p{L}])${firstName(p.name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}])`, "iu").test(e.subject));
      if (named.length === 1) who = named[0]!.name;
    }
    if (!who) continue;
    (hits[who] ??= []).push(e.start);
    (links[who] ??= {})[e.start] = e.webLink;
  }
  const t = now.getTime();
  const out: Record<string, DuelInfo> = {};
  for (const [name, starts] of Object.entries(hits)) {
    const sorted = [...new Set(starts)].sort();
    const past = sorted.filter((s) => Date.parse(s) <= t);
    const future = sorted.filter((s) => Date.parse(s) > t);
    const recent = past.filter((s) => momentDays(Date.parse(s), t) <= PAST_DAYS);
    let cadenceDays: number | undefined;
    if (recent.length >= 2) {
      const span = momentDays(Date.parse(recent[0]!), Date.parse(recent[recent.length - 1]!));
      cadenceDays = Math.max(1, Math.round(span / (recent.length - 1)));
    }
    out[name] = {
      last: past[past.length - 1],
      next: future[0],
      nextLink: future[0] ? links[name]?.[future[0]] : undefined,
      count60: recent.length,
      cadenceDays,
    };
  }
  return out;
}

/** "about every 2 weeks", "about weekly", "about every 10 days". */
export function cadencePhrase(days: number | undefined): string {
  if (!days) return "";
  if (days <= 8) return "about weekly";
  if (days <= 16) return "about every 2 weeks";
  if (days <= 24) return "about every 3 weeks";
  if (days <= 35) return "about monthly";
  return `about every ${days} days`;
}
