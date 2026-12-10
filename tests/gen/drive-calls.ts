// The CMR pass for Files (spec #94): what the Microsoft 365 route asks the OneDrive and SharePoint connectors for.
// 1. Each exported Drive function, driven with its default connector Adapters (no setDriveAdapter, no setSharePointAdapter) over the
//    scriptable generated-client stand-in (./lib/connectors), against the rows recorded from main before the Files move (#105):
//    ./lib/fixtures/drive-calls.ts, which the move passes unedited.
// 2. Each method of the Files Interface on the CMR Files Adapter over the same stand-in, against ./lib/fixtures/files-calls.ts.
// Each row holds the scripted answers, the connector calls expected in order (connector, operation, arguments) and the outcome;
// this suite only runs them.
import { readJson, readFile, mutateFile, mutateJson, writeText, deleteFile, lookupFile, readSharePointFile, writeSharePointFile, isStatus404 } from "@/lib/drive";
import { createFiles } from "@/lib/files-cmr";
import type { FileReadOptions, WriteExpectation } from "@/lib/wire-shapes";
import { isDeepStrictEqual } from "node:util";
import { connectors } from "./lib/connectors";
import { DRIVE_CALLS, DRIVE_FUNCTIONS, type DriveCallRow } from "./lib/fixtures/drive-calls";
import { FILES_CALLS, FILES_METHODS, type FilesCallRow } from "./lib/fixtures/files-calls";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const quiet = () => { const e = console.error, w = console.warn; console.error = () => {}; console.warn = () => {}; return () => { console.error = e; console.warn = w; }; };

// The change a mutate row hands in: it records what it was given and returns the row's literal text (or object).
async function drive(row: DriveCallRow, saw: unknown[]): Promise<unknown> {
  const [a, b, c] = row.input as unknown[];
  switch (row.drives) {
    case "readJson": return readJson(a as string, b);
    case "readFile": return readFile(a as string);
    case "lookupFile": return lookupFile(a as string);
    case "writeText": return writeText(a as string, b as string);
    case "deleteFile": return deleteFile(a as string);
    case "readSharePointFile": return readSharePointFile(a as string, b as string);
    case "writeSharePointFile": return writeSharePointFile(a as string, b as string, c as string);
    case "mutateFile": return mutateFile(a as string, (raw) => { saw.push(raw); return row.writes as string; }, row.rosterRule ? { label: "roster ", notFound: isStatus404 } : {});
    case "mutateJson": return mutateJson<unknown>(a as string, b, (current) => { saw.push(current); return row.writes; });
  }
}

// One method of the Files Interface, on a fresh CMR Files Adapter over the generated clients (its default record).
async function call(row: FilesCallRow): Promise<unknown> {
  const files = createFiles();
  const [a, b, c] = row.input as unknown[];
  switch (row.method) {
    case "read": return files.read(a as string, b as FileReadOptions | undefined);
    case "open": return files.open(a as string, b as FileReadOptions | undefined);
    case "write": return files.write(a as string, b as string, c as WriteExpectation);
    case "remove": return files.remove(a as string);
    case "locate": return files.locate(a as string);
    case "readSharePoint": return files.readSharePoint(a as string, b as string);
    case "writeSharePoint": return files.writeSharePoint(a as string, b as string, c as string);
  }
}

type Row = { scenario: string; answers: DriveCallRow["answers"]; calls: DriveCallRow["calls"]; ends: DriveCallRow["ends"] };

/** Scripts the row's answers, runs it, and checks its calls in order and its outcome. */
async function run(row: Row, names: Set<string>, go: () => Promise<unknown>): Promise<void> {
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
}

/* ---------- 1. The exported Drive functions, against the rows recorded from main ---------- */
const driveNames = new Set<string>();
for (const row of DRIVE_CALLS) {
  const saw: unknown[] = [];
  await run(row, driveNames, () => drive(row, saw));
  if (row.saw) ok(isDeepStrictEqual(saw, row.saw), `${row.scenario}: the change was handed ${JSON.stringify(row.saw)} (got ${JSON.stringify(saw)})`);
}
// A deleted row would shrink what the Files move must keep: every function of the Interface keeps at least one row.
for (const fn of DRIVE_FUNCTIONS) ok(DRIVE_CALLS.some((r) => r.drives === fn), `${fn} has a row`);

/* ---------- 2. The Files Interface's methods on the CMR Files Adapter ---------- */
const filesNames = new Set<string>();
for (const row of FILES_CALLS) await run(row, filesNames, () => call(row));
for (const method of FILES_METHODS) ok(FILES_CALLS.some((r) => r.method === method), `the Files method ${method} has a row`);

console.log(`drive-calls: ${DRIVE_CALLS.length} Drive rows, ${FILES_CALLS.length} Files rows; checks: ${checks}; failures: ${fails}`);
process.exit(fails ? 1 : 0);
