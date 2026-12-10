// The CMR pass for Files (spec #94): what the Microsoft 365 route asks the OneDrive and SharePoint connectors for.
// 1. Each exported Drive function, driven with its default connector Adapters (no setDriveAdapter, no setSharePointAdapter) over the
//    scriptable generated-client stand-in (./lib/connectors), against the rows recorded from main before the Files move (#105):
//    ./lib/fixtures/drive-calls.ts, which the move passes unedited.
// 2. Each method of the Files Interface on the CMR Files Adapter over the same stand-in, against ./lib/fixtures/files-calls.ts.
// Each row holds the scripted answers, the connector calls expected in order (connector, operation, arguments) and the outcome;
// this suite only runs them (runCallRows, ./lib/connectors).
import * as drive from "@/lib/drive";
import { readJson, readFile, mutateFile, mutateJson, writeText, deleteFile, lookupFile, readSharePointFile, writeSharePointFile } from "@/lib/drive";
import { createFiles } from "@/lib/files-cmr";
import type { FileReadOptions, WriteExpectation } from "@/lib/wire-shapes";
import { isDeepStrictEqual } from "node:util";
import { runCallRows } from "./lib/connectors";
import { DRIVE_CALLS, DRIVE_FUNCTIONS, PURE_EXPORTS, type DriveCallRow } from "./lib/fixtures/drive-calls";
import { FILES_CALLS, FILES_METHODS, type FilesCallRow } from "./lib/fixtures/files-calls";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

// The change a mutate row hands in: it records what it was given and returns the row's literal text (or object).
async function driveFunction(row: DriveCallRow, saw: unknown[]): Promise<unknown> {
  const [a, b, c] = row.input as unknown[];
  switch (row.drives) {
    case "readJson": return readJson(a as string, b);
    case "readFile": return readFile(a as string);
    case "lookupFile": return lookupFile(a as string);
    case "writeText": return writeText(a as string, b as string);
    case "deleteFile": return deleteFile(a as string);
    case "readSharePointFile": return readSharePointFile(a as string, b as string);
    case "writeSharePointFile": return writeSharePointFile(a as string, b as string, c as string);
    case "mutateFile": return mutateFile(a as string, (raw) => { saw.push(raw); return row.writes as string; }, row.rosterRule ? { label: "roster ", roster: true } : {});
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

/* ---------- 1. The exported Drive functions, against the rows recorded from main ---------- */
let saw: unknown[] = [];
await runCallRows(DRIVE_CALLS, (row) => driveFunction(row, saw), ok, {
  before: () => { saw = []; },
  after: (row) => { if (row.saw) ok(isDeepStrictEqual(saw, row.saw), `${row.scenario}: the change was handed ${JSON.stringify(row.saw)} (got ${JSON.stringify(saw)})`); },
});
// A deleted row would shrink what the Files move must keep: every function keeps at least one row, and a function added to the
// Drive Module without a row (or a name in PURE_EXPORTS) fails, so a new connector-reaching export can't escape the record.
for (const fn of DRIVE_FUNCTIONS) ok(DRIVE_CALLS.some((r) => r.drives === fn), `${fn} has a row`);
for (const [name, value] of Object.entries(drive)) {
  if (typeof value !== "function") continue;
  ok((DRIVE_FUNCTIONS as readonly string[]).includes(name) || (PURE_EXPORTS as readonly string[]).includes(name), `${name} is exported by the drive Module: give it a row or name it a pure export`);
}

/* ---------- 2. The Files Interface's methods on the CMR Files Adapter ---------- */
await runCallRows(FILES_CALLS, call, ok);
for (const method of FILES_METHODS) ok(FILES_CALLS.some((r) => r.method === method), `the Files method ${method} has a row`);

console.log(`drive-calls: ${DRIVE_CALLS.length} Drive rows, ${FILES_CALLS.length} Files rows; checks: ${checks}; failures: ${fails}`);
process.exit(fails ? 1 : 0);
