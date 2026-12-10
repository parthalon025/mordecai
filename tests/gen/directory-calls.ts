// The CMR pass for the Directory (spec #94): what the Microsoft 365 route asks the Office 365 Users connector for.
// 1. Each exported directory function, driven with its default Directory Adapter over the scriptable generated-client stand-in
//    (./lib/connectors), against the rows recorded from main before the Directory move (#107): ./lib/fixtures/directory-calls.ts,
//    which the move (#108) passes unedited but for one row recorded from main just before it (a photo call that rejects).
// 2. Each method of the Directory Interface on the CMR Directory Adapter over the same stand-in, against ./lib/fixtures/directory-methods.ts.
// Each row holds the scripted answers, the connector calls expected in order (connector, operation, arguments), the outcome and, for a
// level's reports, how many lookups were in flight together. This suite only runs them (runCallRows, ./lib/connectors).
import * as directory from "@/lib/directory";
import { fetchMe, fetchPerson, fetchManager, fetchDirectReports, fetchOrgTree, fetchPhoto, searchPeople, resolvePerson } from "@/lib/directory";
import { createDirectory } from "@/lib/directory-cmr";
import { isDeepStrictEqual } from "node:util";
import { connectors, runCallRows } from "./lib/connectors";
import { DIRECTORY_CALLS, DIRECTORY_FUNCTIONS, PURE_EXPORTS, type DirectoryCallRow } from "./lib/fixtures/directory-calls";
import { DIRECTORY_METHOD_CALLS, DIRECTORY_METHODS, type DirectoryMethodRow } from "./lib/fixtures/directory-methods";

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

/** One method of the Directory Interface, on a fresh CMR Directory Adapter over the generated client (its default record). */
function call(row: DirectoryMethodRow): Promise<unknown> {
  const adapter = createDirectory();
  const [a, b] = row.input as [unknown, unknown];
  switch (row.method) {
    case "me": return adapter.me();
    case "person": return adapter.person(a as string);
    case "reports": return adapter.reports(a as string[]);
    case "manager": return adapter.manager(a as string);
    case "search": return adapter.search(a as string, b as number);
    case "photo": return adapter.photo(a as string);
  }
}

// Every lookup answers after one turn of the event loop, so lookups the app starts together are in flight together:
// a row's `waves` lists how many were started before any of them had answered, wave by wave.
let inFlight = 0, startedInWave = 0;
const waves: number[] = [];
const turn = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** The pacing and wave counting every row runs with. */
const pacing = {
  before: () => { inFlight = 0; startedInWave = 0; waves.length = 0; },
  pace: async (answer: () => unknown) => {
    inFlight++; startedInWave++;
    await turn();
    if (--inFlight === 0) { waves.push(startedInWave); startedInWave = 0; }
    return answer();
  },
  after: (row: { scenario: string; waves?: readonly number[] }) => { if (row.waves) ok(isDeepStrictEqual(waves, row.waves), `${row.scenario}: lookups started together, wave by wave: want ${JSON.stringify(row.waves)}, got ${JSON.stringify(waves)}`); },
};

/* ---------- 1. The exported directory functions, against the rows recorded from main ---------- */
await runCallRows(DIRECTORY_CALLS, drive, ok, pacing);

// A deleted row would shrink what the Directory move must keep: every function keeps at least one row,
// and a function added to the Module without a row (or a name here) fails.
for (const fn of DIRECTORY_FUNCTIONS) ok(DIRECTORY_CALLS.some((r) => r.drives === fn), `${fn} has a row`);
// The Adapter seam the Directory move added (#108): it swaps the Directory Adapter and calls no connector, which is shown here.
const SEAM_EXPORTS = ["setDirectoryAdapter"] as const;
const named: readonly string[] = [...DIRECTORY_FUNCTIONS, ...PURE_EXPORTS, ...SEAM_EXPORTS];
for (const [name, value] of Object.entries(directory)) {
  if (typeof value !== "function") continue;
  ok(named.includes(name), `${name} is exported by the directory Module: give it a row or name it a pure export`);
}
{
  connectors.reset();
  const mine = createDirectory();
  const previous = directory.setDirectoryAdapter(mine);
  const swappedBack = directory.setDirectoryAdapter(previous);
  ok(swappedBack === mine && previous !== mine && connectors.calls().length === 0, `setDirectoryAdapter swaps the Adapter, answers the one it replaced, and calls no connector (${JSON.stringify(connectors.calls())})`);
}

/* ---------- 2. The Directory Interface's methods on the CMR Directory Adapter ---------- */
await runCallRows(DIRECTORY_METHOD_CALLS, call, ok, pacing);
// Every method keeps a row, so a method added to the Interface without one fails.
for (const method of DIRECTORY_METHODS) ok(DIRECTORY_METHOD_CALLS.some((r) => r.method === method), `the Directory method ${method} has a row`);

console.log(`directory-calls: ${DIRECTORY_CALLS.length} function rows, ${DIRECTORY_METHOD_CALLS.length} Directory rows; checks: ${checks}; failures: ${fails}`);
process.exit(fails ? 1 : 0);
