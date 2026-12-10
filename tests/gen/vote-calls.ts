// What the Microsoft 365 route asks the Forms, Excel and SharePoint connectors for in Boss Rooms, recorded from main before the Votes move (#110, spec #94).
// Each exported function of the vote source (src/lib/vote-source.ts) and of the Boss Rooms sources (src/lib/boss-sources.ts, src/lib/boss-forms.ts) is
// driven with its default connector Adapters (voteSource without a port) over the scriptable generated-client stand-in (./lib/connectors). The rows
// are literal data in ./lib/fixtures/vote-calls.ts: the scripted answers, the connector calls expected in order (connector, operation, arguments)
// and the outcome. This suite only runs them (runCallRows, ./lib/connectors). The Votes move drives the same functions and must pass the
// same fixture, unedited.
import * as bossForms from "@/lib/boss-forms";
import * as bossSources from "@/lib/boss-sources";
import * as voteSourceModule from "@/lib/vote-source";
import { formDetails, readResponse } from "@/lib/boss-forms";
import { findWorkbook, firstTable, checkWorkbook, excelRows, checkList, listItemsSince, addShared, deleteListItems, readShared } from "@/lib/boss-sources";
import type { TotalsRow } from "@/lib/boss-types";
import { voteSource } from "@/lib/vote-source";
import type { VoteSource } from "@/lib/boss-store";
import type { Session } from "@/lib/boss-types";
import { runCallRows } from "./lib/connectors";
import { PURE_EXPORTS, VOTE_CALLS, VOTE_FUNCTIONS, type VoteCallRow } from "./lib/fixtures/vote-calls";

// The app runs in a browser: the vote source checks a link against the page's origin.
(globalThis as { window?: unknown }).window ??= { location: { origin: "https://app.test" } };

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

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

await runCallRows(VOTE_CALLS, drive, ok);

// A deleted row would shrink what the Votes move must keep: every function keeps at least one row, and a function added to one of
// the three Modules without a row (or a name in PURE_EXPORTS) fails, so a new connector-reaching export can't escape the record.
for (const fn of VOTE_FUNCTIONS) ok(VOTE_CALLS.some((r) => r.drives === fn), `${fn} has a row`);
for (const [module, exported] of [["boss-forms", bossForms], ["boss-sources", bossSources], ["vote-source", voteSourceModule]] as const) {
  for (const [name, value] of Object.entries(exported)) {
    if (typeof value !== "function") continue;
    ok((VOTE_FUNCTIONS as readonly string[]).includes(name) || (PURE_EXPORTS as readonly string[]).includes(name), `${name} is exported by the ${module} Module: give it a row or name it a pure export`);
  }
}

console.log(`vote-calls: ${VOTE_CALLS.length} rows; checks: ${checks}; failures: ${fails}`);
process.exit(fails ? 1 : 0);
