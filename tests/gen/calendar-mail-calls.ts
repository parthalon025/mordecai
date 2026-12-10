// What the Microsoft 365 route asks the Outlook connector for, recorded from main before the Calendar and mail move (#112, spec #94).
// Each exported function that reaches the connector (the calendar-id lookup, creating a check-in, Duel prep's calendar read and
// sending an email) is driven with its default connector Adapter over the scriptable generated-client stand-in (./lib/connectors).
// The rows are literal data in ./lib/fixtures/calendar-mail-calls.ts: the scripted answers, the connector calls expected in order
// (connector, operation, arguments) and the outcome. This suite only runs them (runCallRows, ./lib/connectors), in the order they are written: the calendar-id
// cache lives in the Module for the whole run (and each suite is its own process), so the rows before the first successful lookup
// see it empty and every row after it sees the id kept. The rows marked freshProcess need it empty again, so this suite runs a second
// time in a new process (CALENDAR_MAIL_FRESH) for only those rows, and their failures count here. The Calendar and mail move drives
// the same functions and must pass the same fixture, unedited.
import { spawnSync } from "node:child_process";
import * as calendar from "@/lib/calendar";
import * as duels from "@/lib/duels";
import * as email from "@/lib/email";
import { primaryCalendarId, createCheckIn } from "@/lib/calendar";
import { fetchCalendarWindow } from "@/lib/duels";
import { sendEmail } from "@/lib/email";
import { runCallRows } from "./lib/connectors";
import { CALENDAR_MAIL_CALLS, CALENDAR_MAIL_FUNCTIONS, PURE_EXPORTS, type CalendarMailCallRow } from "./lib/fixtures/calendar-mail-calls";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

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

const FRESH = process.env.CALENDAR_MAIL_FRESH === "1";
await runCallRows(CALENDAR_MAIL_CALLS.filter((row) => !!row.freshProcess === FRESH), drive, ok);
if (FRESH) {
  console.log(`calendar-mail-calls, in a fresh process: ${CALENDAR_MAIL_CALLS.filter((row) => row.freshProcess).length} rows; checks: ${checks}; failures: ${fails}`);
  process.exit(fails ? 1 : 0);
}
{
  const fresh = spawnSync(process.execPath, [process.argv[1]!], { env: { ...process.env, CALENDAR_MAIL_FRESH: "1" }, encoding: "utf8" });
  process.stdout.write(fresh.stdout ?? "");
  process.stderr.write(fresh.stderr ?? "");
  ok(fresh.status === 0, `the rows marked freshProcess pass in a process of their own (exit ${fresh.status})`);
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
