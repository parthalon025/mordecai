// The CMR pass for the Directory (spec #94): what the Microsoft 365 route asks the Office 365 Users connector for.
// 1. Each exported directory function, driven with its default Directory Adapter over the scriptable generated-client stand-in
//    (./lib/connectors), against the rows recorded from main before the Directory move (#107): ./lib/fixtures/directory-calls.ts,
//    which the move (#108) passes unedited but for one row recorded from main just before it (a photo call that rejects).
// 2. Each method of the Directory Interface on the CMR Directory Adapter over the same stand-in, against ./lib/fixtures/directory-methods.ts.
// Each row holds the scripted answers, the connector calls expected in order (connector, operation, arguments), the outcome and, for a
// level's reports, how many lookups were in flight together. This suite only runs them.
import * as directory from "@/lib/directory";
import { fetchMe, fetchPerson, fetchManager, fetchDirectReports, fetchOrgTree, fetchPhoto, searchPeople, resolvePerson } from "@/lib/directory";
import { createDirectory } from "@/lib/directory-cmr";
import { isDeepStrictEqual } from "node:util";
import { connectors } from "./lib/connectors";
import { DIRECTORY_CALLS, DIRECTORY_FUNCTIONS, PURE_EXPORTS, type DirectoryCallRow } from "./lib/fixtures/directory-calls";
import { DIRECTORY_METHOD_CALLS, DIRECTORY_METHODS, type DirectoryMethodRow } from "./lib/fixtures/directory-methods";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const quiet = () => { const e = console.error, w = console.warn; console.error = () => {}; console.warn = () => {}; return () => { console.error = e; console.warn = w; }; };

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

type Row = Pick<DirectoryCallRow, "scenario" | "answers" | "calls" | "ends" | "waves">;

/** Scripts the row's answers, runs it with `go`, and checks its calls in order, its outcome and its waves. */
async function run(row: Row, names: Set<string>, go: () => Promise<unknown>): Promise<void> {
  ok(!names.has(row.scenario), `the scenario is named once: ${row.scenario}`);
  names.add(row.scenario);

  connectors.reset();
  inFlight = 0; startedInWave = 0; waves.length = 0;
  for (const [key, sequence] of Object.entries(row.answers)) {
    const [connector, operation] = key.split(".") as [string, string];
    let n = 0; // each call takes the next answer in the row's list; the last one repeats
    connectors.answer(connector, operation, async () => {
      const answer = sequence[Math.min(n++, sequence.length - 1)];
      inFlight++; startedInWave++;
      await turn();
      if (--inFlight === 0) { waves.push(startedInWave); startedInWave = 0; }
      // { rejects: value }: the call itself rejects with that value, as a generated client that throws would.
      if (answer && typeof answer === "object" && "rejects" in answer) throw (answer as { rejects: unknown }).rejects;
      return answer;
    });
  }
  let returned: unknown, thrown: unknown, threw = false;
  const restore = quiet();
  try { returned = await go(); } catch (e) { threw = true; thrown = e instanceof Error ? e.message : e; }
  restore();

  const calls = connectors.calls().map((c) => [c.connector, c.operation, c.args]);
  ok(isDeepStrictEqual(calls, row.calls), `${row.scenario}: connector calls in order\n  want ${JSON.stringify(row.calls)}\n  got  ${JSON.stringify(calls)}`);
  if ("throws" in row.ends || "throwsError" in row.ends) {
    const want = "throwsError" in row.ends ? row.ends.throwsError : row.ends.throws;
    ok(threw && isDeepStrictEqual(thrown, want), `${row.scenario}: throws ${JSON.stringify(want)} (got ${threw ? JSON.stringify(thrown) : "no error"})`);
  } else {
    ok(!threw && isDeepStrictEqual(returned, row.ends.returns), `${row.scenario}: returns ${JSON.stringify(row.ends.returns)} (got ${threw ? `error ${JSON.stringify(thrown)}` : JSON.stringify(returned)})`);
  }
  if (row.waves) ok(isDeepStrictEqual(waves, row.waves), `${row.scenario}: lookups started together, wave by wave: want ${JSON.stringify(row.waves)}, got ${JSON.stringify(waves)}`);
}

/* ---------- 1. The exported directory functions, against the rows recorded from main ---------- */
const functionNames = new Set<string>();
for (const row of DIRECTORY_CALLS) await run(row, functionNames, () => drive(row));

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
const methodNames = new Set<string>();
for (const row of DIRECTORY_METHOD_CALLS) await run(row, methodNames, () => call(row));
// Every method keeps a row, so a method added to the Interface without one fails.
for (const method of DIRECTORY_METHODS) ok(DIRECTORY_METHOD_CALLS.some((r) => r.method === method), `the Directory method ${method} has a row`);

console.log(`directory-calls: ${DIRECTORY_CALLS.length} function rows, ${DIRECTORY_METHOD_CALLS.length} Directory rows; checks: ${checks}; failures: ${fails}`);
process.exit(fails ? 1 : 0);
