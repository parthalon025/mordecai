// What the Microsoft 365 route asks the Forms, Excel and SharePoint connectors for in Boss Rooms, recorded from main before the Votes move (#110, spec #94).
// Each exported function of the vote source (src/lib/vote-source.ts) and of the Boss Rooms sources (src/lib/boss-sources.ts, src/lib/boss-forms.ts) is
// driven with its default connector Adapters (voteSource without a port) over the scriptable generated-client stand-in (./lib/connectors). The rows
// are literal data in ./lib/fixtures/vote-calls.ts: the scripted answers, the connector calls expected in order (connector, operation, arguments)
// and the outcome. This suite only runs them. The Votes move drives the same functions and must pass the same fixture, unedited.
import { formDetails, readResponse } from "@/lib/boss-forms";
import { findWorkbook, firstTable, checkWorkbook, excelRows, checkList, listItemsSince, addShared, deleteListItems, readShared } from "@/lib/boss-sources";
import type { TotalsRow } from "@/lib/boss-types";
import { voteSource } from "@/lib/vote-source";
import type { VoteSource } from "@/lib/boss-store";
import type { Session } from "@/lib/boss-types";
import { isDeepStrictEqual } from "node:util";
import { connectors } from "./lib/connectors";
import { VOTE_CALLS, VOTE_FUNCTIONS, type VoteCallRow } from "./lib/fixtures/vote-calls";

// The app runs in a browser: the vote source checks a link against the page's origin.
(globalThis as { window?: unknown }).window ??= { location: { origin: "https://app.test" } };

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const quiet = () => { const e = console.error, w = console.warn; console.error = () => {}; console.warn = () => {}; return () => { console.error = e; console.warn = w; }; };

// The vote source on its default port: one reader method, and for a read only what it found (the votes themselves are the normalizers' to check, in boss-capture).
async function driveVoteSource(source: VoteSource, method: string, arg: unknown): Promise<unknown> {
  const reader = voteSource(source)!;
  if (method === "startCursor") return reader.startCursor(arg as Session[]);
  if (method === "deleteVotes") return reader.deleteVotes(arg as Session[]);
  const found = await reader.read(arg as Session, { have: new Set(), absent: new Set() });
  return { refs: found.found.map((f) => f.ref), cursor: found.cursor, gaps: found.gaps };
}

async function drive(row: VoteCallRow): Promise<unknown> {
  const [a, b, c, d] = row.input as unknown[];
  switch (row.drives) {
    case "formDetails": return formDetails(a as string);
    case "readResponse": return readResponse(a as string, b as number);
    case "findWorkbook": return findWorkbook(a as string, b as string | undefined);
    case "firstTable": return firstTable(a as string, b as string);
    case "checkWorkbook": return checkWorkbook(a as { drive: string; file: string; table: string });
    case "excelRows": return excelRows(a as { drive: string; file: string; table: string }, b as number);
    case "checkList": return checkList(a as string, b as string);
    case "listItemsSince": return listItemsSince(a as string, b as string, c as string);
    case "addShared": return addShared(a as string, b as string, c as TotalsRow[], d as string);
    case "deleteListItems": return deleteListItems(a as string, b as string, c as string[]);
    case "readShared": return readShared(a as string, b as string);
    case "voteSource": return driveVoteSource(a as VoteSource, b as string, c);
    default: throw new Error(`no driver for ${row.drives}`);
  }
}

const names = new Set<string>();
for (const row of VOTE_CALLS) {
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
  if ("throwsError" in row.ends) {
    ok(threw && isDeepStrictEqual(thrown, row.ends.throwsError), `${row.scenario}: throws ${JSON.stringify(row.ends.throwsError)} (got ${threw ? JSON.stringify(thrown) : "no error"})`);
  } else {
    ok(!threw && isDeepStrictEqual(returned, row.ends.returns), `${row.scenario}: returns ${JSON.stringify(row.ends.returns)} (got ${threw ? `error ${JSON.stringify(thrown)}` : JSON.stringify(returned)})`);
  }
}

// A deleted row would shrink what the Votes move must keep: every function the fixture names keeps at least one row.
for (const fn of VOTE_FUNCTIONS) ok(VOTE_CALLS.some((r) => r.drives === fn), `${fn} has a row`);

console.log(`vote-calls: ${VOTE_CALLS.length} rows; checks: ${checks}; failures: ${fails}`);
process.exit(fails ? 1 : 0);
