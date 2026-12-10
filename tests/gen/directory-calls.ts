// What the Microsoft 365 route asks the Office 365 Users connector for, recorded from main before the Directory move (#107, spec #94).
// Each exported directory function is driven with its default connector Adapter over the scriptable generated-client stand-in
// (./lib/connectors). The rows are literal data in ./lib/fixtures/directory-calls.ts: the scripted answers, the connector calls expected in
// order (connector, operation, arguments), the outcome and, for the org walk, how many lookups were in flight together. This suite only
// runs them (runCallRows, ./lib/connectors). The Directory move drives the same functions and must pass the same fixture, unedited.
import * as directory from "@/lib/directory";
import { fetchMe, fetchPerson, fetchManager, fetchDirectReports, fetchOrgTree, fetchPhoto, searchPeople, resolvePerson } from "@/lib/directory";
import { isDeepStrictEqual } from "node:util";
import { runCallRows } from "./lib/connectors";
import { DIRECTORY_CALLS, DIRECTORY_FUNCTIONS, PURE_EXPORTS, type DirectoryCallRow } from "./lib/fixtures/directory-calls";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

function drive(row: DirectoryCallRow): Promise<unknown> {
  const [a, b] = row.input as [string, number | undefined];
  switch (row.drives) {
    case "fetchMe": return fetchMe();
    case "fetchPerson": return fetchPerson(a);
    case "fetchManager": return fetchManager(a);
    case "fetchDirectReports": return fetchDirectReports(a);
    case "fetchOrgTree": return fetchOrgTree(a);
    case "fetchPhoto": return fetchPhoto(a);
    case "searchPeople": return b === undefined ? searchPeople(a) : searchPeople(a, b);
    case "resolvePerson": return resolvePerson(a);
  }
}

// Every lookup answers after one turn of the event loop, so lookups the app starts together are in flight together:
// a row's `waves` lists how many were started before any of them had answered, wave by wave.
let inFlight = 0, startedInWave = 0;
const waves: number[] = [];
const turn = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

await runCallRows(DIRECTORY_CALLS, drive, ok, {
  before: () => { inFlight = 0; startedInWave = 0; waves.length = 0; },
  pace: async (answer) => {
    inFlight++; startedInWave++;
    await turn();
    if (--inFlight === 0) { waves.push(startedInWave); startedInWave = 0; }
    return answer();
  },
  after: (row) => { if (row.waves) ok(isDeepStrictEqual(waves, row.waves), `${row.scenario}: lookups started together, wave by wave: want ${JSON.stringify(row.waves)}, got ${JSON.stringify(waves)}`); },
});

// A deleted row would shrink what the Directory move must keep: every function keeps at least one row,
// and a function added to the Module without a row (or a name here) fails.
for (const fn of DIRECTORY_FUNCTIONS) ok(DIRECTORY_CALLS.some((r) => r.drives === fn), `${fn} has a row`);
for (const [name, value] of Object.entries(directory)) {
  if (typeof value !== "function") continue;
  ok((DIRECTORY_FUNCTIONS as readonly string[]).includes(name) || (PURE_EXPORTS as readonly string[]).includes(name), `${name} is exported by the directory Module: give it a row or name it a pure export`);
}

console.log(`directory-calls: ${DIRECTORY_CALLS.length} rows; checks: ${checks}; failures: ${fails}`);
process.exit(fails ? 1 : 0);
