// What the Microsoft 365 route asks the Office 365 Users connector for, recorded from main before the Directory move (#107, spec #94).
// Each exported directory function is driven with its default connector Adapter over the scriptable generated-client stand-in
// (./lib/connectors). The rows are literal data in ./lib/fixtures/directory-calls.ts: the scripted answers, the connector calls expected in
// order (connector, operation, arguments), the outcome and, for the org walk, how many lookups were in flight together. This suite only
// runs them. The Directory move drives the same functions and must pass the same fixture, unedited.
import * as directory from "@/lib/directory";
import { fetchMe, fetchPerson, fetchManager, fetchDirectReports, fetchOrgTree, fetchPhoto, searchPeople, resolvePerson } from "@/lib/directory";
import { isDeepStrictEqual } from "node:util";
import { connectors } from "./lib/connectors";
import { DIRECTORY_CALLS, DIRECTORY_FUNCTIONS, PURE_EXPORTS, type DirectoryCallRow } from "./lib/fixtures/directory-calls";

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

// Every lookup answers after one turn of the event loop, so lookups the app starts together are in flight together:
// a row's `waves` lists how many were started before any of them had answered, wave by wave.
let inFlight = 0, startedInWave = 0;
const waves: number[] = [];
const turn = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const names = new Set<string>();
for (const row of DIRECTORY_CALLS) {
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
  if (row.waves) ok(isDeepStrictEqual(waves, row.waves), `${row.scenario}: lookups started together, wave by wave: want ${JSON.stringify(row.waves)}, got ${JSON.stringify(waves)}`);
}

// A deleted row would shrink what the Directory move must keep: every function keeps at least one row,
// and a function added to the Module without a row (or a name here) fails.
for (const fn of DIRECTORY_FUNCTIONS) ok(DIRECTORY_CALLS.some((r) => r.drives === fn), `${fn} has a row`);
for (const [name, value] of Object.entries(directory)) {
  if (typeof value !== "function") continue;
  ok((DIRECTORY_FUNCTIONS as readonly string[]).includes(name) || (PURE_EXPORTS as readonly string[]).includes(name), `${name} is exported by the directory Module: give it a row or name it a pure export`);
}

console.log(`directory-calls: ${DIRECTORY_CALLS.length} rows; checks: ${checks}; failures: ${fails}`);
process.exit(fails ? 1 : 0);
