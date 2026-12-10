// What the Microsoft 365 route asks the Outlook connector for, recorded from main before the Calendar and mail move (#112, spec #94).
// Each exported function that reaches the connector (the calendar-id lookup, creating a check-in, Duel prep's calendar read and
// sending an email) is driven with its default connector Adapter over the scriptable generated-client stand-in (./lib/connectors).
// The rows are literal data in ./lib/fixtures/calendar-mail-calls.ts: the scripted answers, the connector calls expected in order
// (connector, operation, arguments) and the outcome. This suite only runs them, in the order they are written: the calendar-id
// cache lives in the Module for the whole run (and each suite is its own process), so the rows before the first successful lookup
// see it empty and every row after it sees the id kept. The Calendar and mail move drives the same functions and must pass the
// same fixture, unedited.
import * as calendar from "@/lib/calendar";
import * as duels from "@/lib/duels";
import * as email from "@/lib/email";
import { primaryCalendarId, createCheckIn } from "@/lib/calendar";
import { fetchCalendarWindow } from "@/lib/duels";
import { sendEmail } from "@/lib/email";
import { isDeepStrictEqual } from "node:util";
import { connectors } from "./lib/connectors";
import { CALENDAR_MAIL_CALLS, CALENDAR_MAIL_FUNCTIONS, PURE_EXPORTS, type CalendarMailCallRow } from "./lib/fixtures/calendar-mail-calls";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const quiet = () => { const e = console.error, w = console.warn; console.error = () => {}; console.warn = () => {}; return () => { console.error = e; console.warn = w; }; };

// A row's dates are ISO text (a literal table holds no Date); the functions take Dates.
function drive(row: CalendarMailCallRow): Promise<unknown> {
  const [a] = row.input as [any]; // eslint-disable-line @typescript-eslint/no-explicit-any
  switch (row.drives) {
    case "primaryCalendarId": return primaryCalendarId();
    case "createCheckIn": return createCheckIn({ ...a, start: new Date(a.start) });
    case "fetchCalendarWindow": return fetchCalendarWindow(new Date(a));
    case "sendEmail": return sendEmail(a);
  }
}

const names = new Set<string>();
for (const row of CALENDAR_MAIL_CALLS) {
  ok(!names.has(row.scenario), `the scenario is named once: ${row.scenario}`);
  names.add(row.scenario);

  connectors.reset();
  for (const [key, sequence] of Object.entries(row.answers)) {
    const [connector, operation] = key.split(".") as [string, string];
    let n = 0; // each call takes the next answer in the row's list; the last one repeats
    connectors.answer(connector, operation, () => sequence[Math.min(n++, sequence.length - 1)]);
  }
  let returned: unknown, thrown: unknown, threw = false;
  const restore = quiet();
  try { returned = await drive(row); } catch (e) { threw = true; thrown = e instanceof Error ? e.message : e; }
  restore();

  const calls = connectors.calls().map((c) => [c.connector, c.operation, c.args]);
  ok(isDeepStrictEqual(calls, row.calls), `${row.scenario}: connector calls in order\n  want ${JSON.stringify(row.calls)}\n  got  ${JSON.stringify(calls)}`);
  if ("throws" in row.ends || "throwsError" in row.ends) {
    const want = "throwsError" in row.ends ? row.ends.throwsError : row.ends.throws;
    ok(threw && isDeepStrictEqual(thrown, want), `${row.scenario}: throws ${JSON.stringify(want)} (got ${threw ? JSON.stringify(thrown) : "no error"})`);
  } else {
    ok(!threw && isDeepStrictEqual(returned, row.ends.returns), `${row.scenario}: returns ${JSON.stringify(row.ends.returns)} (got ${threw ? `error ${JSON.stringify(thrown)}` : JSON.stringify(returned)})`);
  }
}

// A deleted row would shrink what the Calendar and mail move must keep: every function keeps at least one row, and a function
// added to one of the three Modules without a row (or a name in PURE_EXPORTS) fails.
for (const fn of CALENDAR_MAIL_FUNCTIONS) ok(CALENDAR_MAIL_CALLS.some((r) => r.drives === fn), `${fn} has a row`);
for (const [module, exported] of [["calendar", calendar], ["duels", duels], ["email", email]] as const) {
  for (const [name, value] of Object.entries(exported)) {
    if (typeof value !== "function") continue;
    ok((CALENDAR_MAIL_FUNCTIONS as readonly string[]).includes(name) || (PURE_EXPORTS as readonly string[]).includes(name), `${name} is exported by the ${module} Module: give it a row or name it a pure export`);
  }
}

console.log(`calendar-mail-calls: ${CALENDAR_MAIL_CALLS.length} rows; checks: ${checks}; failures: ${fails}`);
process.exit(fails ? 1 : 0);
