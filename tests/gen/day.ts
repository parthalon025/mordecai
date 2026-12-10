// Calendar days (src/lib/day.ts), at its interface: what day it is for the Manager, the local day of a value from a
// file or the calendar, days between, added days and months, weekdays and ISO weeks, and the spans of time the
// calendar read and the new-version check use. Each block runs in a zone behind UTC with daylight saving
// (America/Chicago), one ahead of UTC with daylight saving (Europe/Berlin) and UTC itself: the process time zone is
// switched between blocks, as the browser's zone is the Manager's. Then the shared day limits from the callers' side:
// one Crawler at limit − 1, limit and limit + 1 days gives the same answer in This week, the Care check and Lead this
// week, in every zone.
// Runs under every company file.
import {
  ALLIANCE_QUIET_DAYS,
  DAY_MS,
  DUEL_GAP_DAYS,
  FOLLOW_UP_WINDOW_DAYS,
  RECOGNITION_GAP_DAYS,
  WEEK_AHEAD_DAYS,
  addDays,
  addMonths,
  dayOf,
  daysBetween,
  isoWeek,
  localDay,
  localToday,
  momentDays,
  shiftMoment,
  weekdayOf,
} from "@/lib/day";
import { leadCounts, thisWeek } from "@/lib/this-week";
import { careCheck } from "@/lib/leadership-tools";
import { teamMcc } from "@/lib/leadership";
import type { PersonNotes } from "@/lib/manager-notes";
import { knowledge, mk } from "./lib/shapes";

const TODAY = "2026-10-15";
// All 34 on file, so a Crawler at a limit has at most two rows in This week and none fold into one
const crawler = mk(0, 34);
const notes = (extra: Partial<PersonNotes> = {}): PersonNotes => ({ notes: [], recognitions: [], readiness: null, path: null, log: [], ...extra });
const note = (date: string) => ({ id: date, date, talked: "Caught up", quest: "", followUps: [] });
const rec = (date: string) => ({ id: date, date, how: "Thanks in the review" });

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const eq = <T,>(got: T, want: T, what: string) => ok(Object.is(got, want), `${what}: got ${String(got)}, want ${String(want)}`);

const ZONES = ["America/Chicago", "Europe/Berlin", "UTC"] as const;
type Zone = (typeof ZONES)[number];
/** Literal expectations per zone. */
const by = <T,>(zone: Zone, v: Record<Zone, T>): T => v[zone];

/* ---------- The shared limits ---------- */
eq(DUEL_GAP_DAYS, 21, "Duel (1:1) gap");
eq(RECOGNITION_GAP_DAYS, 30, "recognition gap");
eq(ALLIANCE_QUIET_DAYS, 30, "Alliance quiet limit");
eq(FOLLOW_UP_WINDOW_DAYS, 14, "follow-up and notes-due window");
eq(WEEK_AHEAD_DAYS, 7, "the week ahead");

for (const zone of ZONES) {
  process.env.TZ = zone;
  const z = (what: string) => `${what} (${zone})`;

  /* ---------- Today ---------- */
  // Late evening on the 15th in each zone, and ten minutes after its midnight.
  const lateEvening = by(zone, { "America/Chicago": "2026-10-15T22:30:00-05:00", "Europe/Berlin": "2026-10-15T23:30:00+02:00", UTC: "2026-10-15T23:30:00Z" });
  const afterMidnight = by(zone, { "America/Chicago": "2026-10-16T00:10:00-05:00", "Europe/Berlin": "2026-10-16T00:10:00+02:00", UTC: "2026-10-16T00:10:00Z" });
  eq(localToday(new Date(lateEvening)), "2026-10-15", z("late evening is still today, though UTC may be tomorrow"));
  eq(localToday(Date.parse(afterMidnight)), "2026-10-16", z("just after midnight is the new day"));
  // The same moment, 03:30 UTC on the 16th: still the 15th in Chicago's evening.
  eq(localToday(Date.parse("2026-10-16T03:30:00Z")), by(zone, { "America/Chicago": "2026-10-15", "Europe/Berlin": "2026-10-16", UTC: "2026-10-16" }), z("one moment, each zone's day"));
  if (!process.env.GEN_NOW && !process.env.E2E_NOW) eq(localToday(), "2026-10-15", z("today reads the pinned clock (15:00 in Chicago on the 15th)"));
  eq(dayOf(new Date(2026, 9, 15, 23, 59)), "2026-10-15", z("a picked date is the day picked"));
  eq(dayOf(new Date(2026, 0, 1, 0, 0)), "2026-01-01", z("a picked date at midnight"));
  eq(dayOf(new Date(Number.NaN)), "", z("an invalid picked date is no day"));

  /* ---------- Local day of a value ---------- */
  for (const day of ["2026-10-15", "2026-01-01", "2028-02-29", "2026-12-31"]) eq(localDay(day), day, z(`a day written as ${day} is kept as written`));
  eq(localDay(" 2026-10-15 "), "2026-10-15", z("spaces around a day"));
  eq(localDay("2026-10-16T03:30:00Z"), by(zone, { "America/Chicago": "2026-10-15", "Europe/Berlin": "2026-10-16", UTC: "2026-10-16" }), z("a Duel at 22:30 Chicago time counts on the 15th there"));
  eq(localDay("2026-10-15T22:30:00Z"), by(zone, { "America/Chicago": "2026-10-15", "Europe/Berlin": "2026-10-16", UTC: "2026-10-15" }), z("a moment just before UTC midnight"));
  eq(localDay("2026-10-15T21:00:00-05:00"), by(zone, { "America/Chicago": "2026-10-15", "Europe/Berlin": "2026-10-16", UTC: "2026-10-16" }), z("a moment with an offset"));
  eq(localDay("2026-10-16T03:30:00"), by(zone, { "America/Chicago": "2026-10-15", "Europe/Berlin": "2026-10-16", UTC: "2026-10-16" }), z("a calendar start with no offset is read as UTC"));
  eq(localDay("2026-10-16T03:30:00.0000000"), by(zone, { "America/Chicago": "2026-10-15", "Europe/Berlin": "2026-10-16", UTC: "2026-10-16" }), z("a calendar start with fractions and no offset"));
  eq(localDay("2026-10-16T11:00:00.000Z"), "2026-10-16", z("late morning UTC is the same day everywhere here"));
  for (const bad of ["", "soon", "2026-02-30", "2026-13-01", "2026-10-32", "15/10/2026", "2026-10-15T", "2026-02-30T10:00:00Z", "2026-10-15T25:00:00Z", "1970"])
    eq(localDay(bad), "", z(`"${bad}" is no day`));
  eq(localDay(42 as unknown as string), "", z("a number from a hand-edited file is no day"));
  eq(localDay(undefined as unknown as string), "", z("a missing value is no day"));

  /* ---------- Days between ---------- */
  const between: [string, string, number, string][] = [
    ["2026-10-15", "2026-10-15", 0, "same day"],
    ["2026-10-15", "2026-10-16", 1, "one day"],
    ["2026-10-16", "2026-10-15", -1, "one day back"],
    ["2026-03-07", "2026-03-09", 2, "across Chicago's daylight-saving start (a 23-hour day)"],
    ["2026-10-31", "2026-11-02", 2, "across Chicago's daylight-saving end (a 25-hour day)"],
    ["2026-03-28", "2026-03-30", 2, "across Berlin's daylight-saving start"],
    ["2026-10-24", "2026-10-26", 2, "across Berlin's daylight-saving end"],
    ["2026-01-31", "2026-02-01", 1, "across a month end"],
    ["2026-12-31", "2027-01-01", 1, "across a year end"],
    ["2028-02-28", "2028-03-01", 2, "across a leap day"],
    ["2027-02-28", "2027-03-01", 1, "no leap day in 2027"],
    ["2026-01-01", "2027-01-01", 365, "a year"],
    ["2028-01-01", "2029-01-01", 366, "a leap year"],
  ];
  for (const [a, b, want, what] of between) eq(daysBetween(a, b), want, z(`days between: ${what}`));
  for (const [a, b] of [["", "2026-10-15"], ["2026-10-15", "x"], ["2026-02-30", "2026-03-01"], ["2026-10-15T10:00:00Z", "2026-10-16"]])
    ok(Number.isNaN(daysBetween(a!, b!)), z(`days between "${a}" and "${b}" is not a number`));
  // A check-in set for the day after the change, seen late on the day before: due tomorrow.
  eq(daysBetween(localToday(Date.parse("2026-03-07T23:30:00-06:00")), "2026-03-08"), by(zone, { "America/Chicago": 1, "Europe/Berlin": 0, UTC: 0 }), z("late evening before Chicago's change"));
  eq(daysBetween(localToday(Date.parse("2026-03-28T23:30:00+01:00")), "2026-03-29"), by(zone, { "America/Chicago": 1, "Europe/Berlin": 1, UTC: 1 }), z("late evening before Berlin's change"));

  /* ---------- Adding days and months ---------- */
  const plus: [string, number, string, string][] = [
    ["2026-10-23", 20, "2026-11-12", "into the next month"],
    ["2026-03-07", 2, "2026-03-09", "across a daylight-saving start"],
    ["2026-10-31", 2, "2026-11-02", "across a daylight-saving end"],
    ["2026-10-24", 1, "2026-10-25", "onto Berlin's 25-hour day"],
    ["2026-12-31", 1, "2027-01-01", "across a year end"],
    ["2028-02-28", 1, "2028-02-29", "onto a leap day"],
    ["2028-02-29", 1, "2028-03-01", "off a leap day"],
    ["2026-03-01", -1, "2026-02-28", "back across a month end"],
    ["2026-01-01", -1, "2025-12-31", "back across a year end"],
    ["2026-10-15", 0, "2026-10-15", "no days"],
    ["2026-10-15", -90, "2026-07-17", "ninety days back"],
  ];
  for (const [d, n, want, what] of plus) eq(addDays(d, n), want, z(`add days: ${what}`));
  eq(addDays("2026-02-30", 1), "", z("add days to no day"));
  const months: [string, number, string, string][] = [
    ["2026-01-31", 1, "2026-02-28", "31 January plus a month"],
    ["2028-01-31", 1, "2028-02-29", "into a leap February"],
    ["2026-10-31", -6, "2026-04-30", "a Performance conversation on the 31st, six months back"],
    ["2026-03-31", -1, "2026-02-28", "back into February"],
    ["2026-12-15", 1, "2027-01-15", "across a year end"],
    ["2026-01-15", -1, "2025-12-15", "back across a year end"],
    ["2026-11-01", -12, "2025-11-01", "a year back"],
  ];
  for (const [d, n, want, what] of months) eq(addMonths(d, n), want, z(`add months: ${what}`));
  eq(addMonths("soon", 1), "", z("add months to no day"));

  /* ---------- Weekdays and ISO weeks ---------- */
  eq(weekdayOf("2026-10-15"), 4, z("15 October 2026 is a Thursday"));
  eq(weekdayOf("2021-01-03"), 0, z("3 January 2021 is a Sunday"));
  eq(weekdayOf("2026-03-08"), 0, z("the day daylight saving starts in Chicago"));
  eq(weekdayOf("2027-01-02"), 6, z("a Saturday"));
  ok(Number.isNaN(weekdayOf("")), z("no weekday for no day"));
  const weeks: [string, string, string][] = [
    ["2021-01-03", "2020-W53", "a Sunday in the old year's week 53"],
    ["2024-12-30", "2025-W01", "week 1 starting in the old year"],
    ["2026-01-01", "2026-W01", "a Thursday new year"],
    ["2027-01-01", "2026-W53", "a Friday new year belongs to the old year"],
    ["2026-10-15", "2026-W42", "mid-October"],
    ["2026-10-18", "2026-W42", "Sunday closes the week"],
    ["2026-10-19", "2026-W43", "Monday opens the next"],
  ];
  for (const [d, want, what] of weeks) eq(isoWeek(d), want, z(`ISO week: ${what}`));
  eq(isoWeek("2026-10-18T23:00:00Z"), "", z("an ISO week needs a day"));
  // A tick on Sunday evening counts for this week, not next.
  eq(isoWeek(localToday(Date.parse("2026-10-18T22:00:00-05:00"))), by(zone, { "America/Chicago": "2026-W42", "Europe/Berlin": "2026-W43", UTC: "2026-W43" }), z("Sunday evening's week"));

  /* ---------- Spans of time ---------- */
  eq(DAY_MS, 86_400_000, z("one day as a span"));
  eq(+shiftMoment(Date.UTC(2026, 9, 15, 15), -60), Date.UTC(2026, 7, 16, 15), z("sixty days of time back"));
  eq(+shiftMoment(new Date(Date.UTC(2026, 9, 15, 15)), 14), Date.UTC(2026, 9, 29, 15), z("fourteen days of time ahead"));
  eq(momentDays(Date.parse("2026-10-01T09:00:00Z"), Date.parse("2026-10-15T21:00:00Z")), 14.5, z("days of time between two moments"));
  eq(momentDays(Date.parse("2026-10-15T09:00:00Z"), Date.parse("2026-10-14T09:00:00Z")), -1, z("a day of time back"));

  /* ---------- The shared limits, from the callers' side ---------- */
  // One Crawler, a Duel (1:1) or a recognition n days before today, at limit − 1, limit and limit + 1: This week,
  // the Care check and Lead this week all agree. The calendar's Duel is at 21:00 local time, which is already the
  // next day in UTC behind it; it still counts on the Manager's day.
  const offset = by(zone, { "America/Chicago": "-05:00", "Europe/Berlin": "+02:00", UTC: "Z" });
  const ago = (n: number) => addDays(TODAY, -n);
  const key = crawler.name.toLowerCase(); // name-ok: the notes file's key for a fixture Crawler
  const views = (notes: PersonNotes, duels: Record<string, { last?: string }> = {}) => {
    const all = { [key]: notes };
    const rows = thisWeek([crawler], [], [], all, TODAY, { duels });
    const cues = careCheck([crawler], { notes: all, plans: [], duels, today: TODAY, of: (p) => knowledge(p, 0, []), me: undefined }).checkIns[0]?.cues ?? [];
    const counts = leadCounts([crawler], [], all, duels, TODAY);
    return { rows: rows.map((r) => r.kind), cues, counts, care: teamMcc({ people: [crawler], stage: "", ...counts }).care };
  };
  for (const n of [DUEL_GAP_DAYS - 1, DUEL_GAP_DAYS, DUEL_GAP_DAYS + 1]) {
    const due = n >= DUEL_GAP_DAYS;
    const fresh = { recognitions: [rec(TODAY)] };
    for (const [how, v] of [
      ["notes", views(notes({ notes: [note(ago(n))], ...fresh }))],
      ["calendar", views(notes(fresh), { [crawler.name]: { last: `${ago(n)}T21:00:00${offset}` } })],
    ] as const) {
      const what = z(`a Duel (1:1) ${n} days ago, from the ${how}`);
      eq(v.rows.includes("one-on-one"), due, `${what}: This week asks for one`);
      eq(v.cues.some((c) => /^last (duel|1:1)/i.test(c)), due, `${what}: the Care check flags it`);
      eq(v.counts.needOneOnOne, due ? 1 : 0, `${what}: Lead this week counts it`);
      eq(v.care.some((l) => /in 3\+ weeks\.$/.test(l)), due, `${what}: Lead this week says "in 3+ weeks"`);
    }
  }
  for (const n of [RECOGNITION_GAP_DAYS - 1, RECOGNITION_GAP_DAYS, RECOGNITION_GAP_DAYS + 1]) {
    const due = n >= RECOGNITION_GAP_DAYS;
    const v = views(notes({ notes: [note(TODAY)], recognitions: [rec(ago(n))] }));
    const what = z(`recognized ${n} days ago`);
    eq(v.rows.includes("recognize"), due, `${what}: This week asks for it`);
    eq(v.cues.some((c) => c.startsWith("last recognized")), due, `${what}: the Care check flags it`);
    eq(v.counts.needRecognition, due ? 1 : 0, `${what}: Lead this week counts it`);
    eq(v.care.some((l) => /been recognized in 30\+ days\.$/.test(l)), due, `${what}: Lead this week says "in 30+ days"`);
  }
  // A Duel (1:1) on the calendar tomorrow morning, stored as tonight in UTC ahead of it, reads as tomorrow.
  const soon = thisWeek([crawler], [], [], { [key]: notes({ notes: [note(TODAY)], recognitions: [rec(TODAY)] }) }, TODAY, { duels: { [crawler.name]: { next: by(zone, { "America/Chicago": "2026-10-16T08:00:00-05:00", "Europe/Berlin": "2026-10-16T08:00:00+02:00", UTC: "2026-10-16T08:00:00Z" }) } } });
  ok(soon.some((r) => r.kind === "duel-soon" && / tomorrow$/.test(r.title)), z("a Duel tomorrow morning is tomorrow"));
}
process.env.TZ = "UTC";

console.log(`day: checks ${checks}, failures ${fails}`);
process.exit(fails ? 1 : 0);
