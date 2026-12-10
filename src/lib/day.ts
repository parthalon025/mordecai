// Calendar days: the one module that knows what day it is for the Manager, what local day a moment fell on, and
// how many days lie between two days. Every saved day is a "yyyy-MM-dd" text in the Manager's own calendar (the
// browser's time zone), never a UTC day; every ISO week is "yyyy-Www". The day limits the weekly views share
// (This week, the Care check, Lead this week) are named here, so the three always compare against one number.
// The test lint (tests/lint/check.mjs, owner "day") fails day maths written anywhere else in src/.

/* ---------- Shared day limits ---------- */

/** A Crawler with no Duel (1:1) for this many days or more is due one. */
export const DUEL_GAP_DAYS = 21;
/** A Crawler not recognized for this many days or more is due recognition. */
export const RECOGNITION_GAP_DAYS = 30;
/** An active Alliance formed this many days ago or more with no check-in set needs one. */
export const ALLIANCE_QUIET_DAYS = 30;
/** An open follow-up older than this many days is overdue, and a Duel (1:1) on the calendar still wants its notes for this long. */
export const FOLLOW_UP_WINDOW_DAYS = 14;
/** The week ahead: check-ins due within it are listed this week. */
export const WEEK_AHEAD_DAYS = 7;

/* ---------- Spans of time ---------- */

/** One day as a span of time, in milliseconds: for windows and intervals that are spans, not calendar days. */
export const DAY_MS = 24 * 60 * 60 * 1000;

/** The moment n days (of 24 hours) after a moment, or before for negative n. */
export function shiftMoment(at: Date | number, days: number): Date {
  return new Date(+at + days * DAY_MS);
}

/** Days of time (24 hours each, not rounded) from one moment to another; negative when the second is earlier. */
export function momentDays(from: Date | number, to: Date | number): number {
  return (+to - +from) / DAY_MS;
}

/* ---------- Calendar days ---------- */

const pad = (n: number, w = 2) => String(n).padStart(w, "0");
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
/** A date-time: its day, then the time, then an offset or "Z" when it has one. */
const DATE_TIME = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/i;

/** The day's calendar parts, or null when it is not a day on the calendar (a 30th of February, "", anything else). */
function parts(day: string): [number, number, number] | null {
  const m = DAY.exec(day);
  if (!m) return null;
  const [y, mo, d] = [+m[1]!, +m[2]!, +m[3]!];
  const at = new Date(Date.UTC(y, mo - 1, d));
  return at.getUTCFullYear() === y && at.getUTCMonth() === mo - 1 && at.getUTCDate() === d ? [y, mo, d] : null;
}

/** A calendar day as a count of days since 1970-01-01, worked out on the calendar (no time zone, no daylight saving). */
function dayNumber(day: string): number {
  const p = parts(day);
  return p ? Date.UTC(p[0], p[1] - 1, p[2]) / DAY_MS : NaN;
}

function fromDayNumber(n: number): string {
  const d = new Date(n * DAY_MS);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** The local calendar day a date falls on, as yyyy-MM-dd ("" for an invalid date). For the date pickers. */
export function dayOf(date: Date): string {
  return Number.isNaN(date.getTime()) ? "" : `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Today: the Manager's local calendar day, from the clock, or at a moment the caller gives. */
export function localToday(at: Date | number = new Date()): string {
  return dayOf(new Date(+at));
}

/**
 * The local calendar day of a value from a file or a connector. A day ("2026-10-15") is kept as written; a moment
 * with an offset or "Z" gives the local day it fell on; a date-time with no offset is read as UTC, the moment the
 * calendar meant. A day that isn't on the calendar, and anything else, gives "".
 */
export function localDay(value: string): string {
  const v = typeof value === "string" ? value.trim() : "";
  if (DAY.test(v)) return parts(v) ? v : "";
  const m = DATE_TIME.exec(v);
  if (!m || !parts(m[1]!)) return "";
  return dayOf(new Date(m[2] ? v : `${v}Z`));
}

/** Whole calendar days from one day to another: negative when the second is earlier, NaN when either is not a day. */
export function daysBetween(from: string, to: string): number {
  return dayNumber(to) - dayNumber(from);
}

/** The day n calendar days after a day (before it for negative n); "" when it is not a day. */
export function addDays(day: string, n: number): string {
  const d = dayNumber(day);
  return Number.isNaN(d) ? "" : fromDayNumber(d + Math.trunc(n));
}

/** The day n calendar months after a day (before it for negative n), kept within the target month's last day; "" when it is not a day. */
export function addMonths(day: string, n: number): string {
  const p = parts(day);
  if (!p) return "";
  const month = p[0] * 12 + (p[1] - 1) + Math.trunc(n);
  const y = Math.floor(month / 12);
  const mo = month - y * 12;
  const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  return fromDayNumber(Date.UTC(y, mo, Math.min(p[2], last)) / DAY_MS);
}

/** The weekday of a day on the calendar: 0 for Sunday to 6 for Saturday; NaN when it is not a day. */
export function weekdayOf(day: string): number {
  const d = dayNumber(day);
  return Number.isNaN(d) ? NaN : (((d + 4) % 7) + 7) % 7; // 1970-01-01 was a Thursday
}

/** The ISO week a day is in, like "2026-W43" (the Thursday of its week decides the year); "" when it is not a day. */
export function isoWeek(day: string): string {
  const d = dayNumber(day);
  if (Number.isNaN(d)) return "";
  const thursday = d + 4 - (weekdayOf(day) || 7);
  const year = new Date(thursday * DAY_MS).getUTCFullYear();
  const week = Math.floor((thursday - Date.UTC(year, 0, 1) / DAY_MS) / 7) + 1;
  return `${year}-W${pad(week)}`;
}
