// The op table is complete (docs/specs/local-route.md, section 16): its keys plus PENDING equal every connector
// operation the app calls, scanned from src/ and named by the generated services' dataSourceName. A new call in the
// app fails here until the program answers it or lists it as pending. PENDING shrinks each slice and is empty after S6.
import fs from "node:fs";
import path from "node:path";
import { dispatch, OPS, PENDING } from "../../local/src/ops/index.ts";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const REPO = path.resolve(process.cwd(), "../..");

const files = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []));
const tableOf = new Map<string, string>();
for (const f of files(path.join(REPO, "generated/services"))) {
  const text = fs.readFileSync(f, "utf8");
  const cls = /export class (\w+)/.exec(text)?.[1];
  const table = /dataSourceName = '([a-z0-9]+)'/.exec(text)?.[1];
  if (cls && table) tableOf.set(cls, table);
}
const called = new Set<string>();
for (const f of files(path.join(REPO, "src"))) {
  for (const [, cls, op] of fs.readFileSync(f, "utf8").matchAll(/([A-Za-z0-9_]+Service)\.([A-Za-z0-9_]+)\(/g)) {
    const table = tableOf.get(cls!);
    ok(!!table, `${cls} is a generated service (${path.relative(REPO, f)})`);
    if (table) called.add(`${table}.${op}`);
  }
}
const answered = new Set([...Object.keys(OPS), ...PENDING]);
ok(called.size === 27, `the app calls 27 connector operations (${called.size})`);
for (const key of called) ok(answered.has(key), `${key} is answered or pending`);
for (const key of answered) ok(called.has(key), `${key} is an operation the app calls`);
ok(Object.keys(OPS).length + PENDING.length === answered.size, "no operation is both answered and pending");
ok(Object.keys(OPS).sort().join() === [
  "office365users.DirectReports_V2", "office365users.Manager_V2", "office365users.MyProfile_V2", "office365users.SearchUserV2", "office365users.UserPhoto_V2",
  "onedriveforbusiness.GetFileContentByPath", "onedriveforbusiness.GetFileMetadataByPath",
].join(), "S2 answers the five Office 365 Users calls and the two OneDrive reads by path");

// What the app hears for each kind of name.
const ctx = { graph: { request: async () => { throw new Error("no request expected"); } }, meId: async () => "", fullProfiles: false, log: { write() {} } };
for (const key of PENDING) {
  const [tableName, operationName] = key.split(".");
  const r = await dispatch({ tableName, operationName, parameters: {} }, ctx);
  ok(r.success === false && r.error?.status === 501 && r.error.code === "notOnThisComputerYet", `${key}: 501 notOnThisComputerYet`);
}
const unknown = await dispatch({ tableName: "office365users", operationName: "UpdateMyProfile", parameters: {} }, ctx);
ok(unknown.error?.status === 400 && unknown.error.code === "unknownOperation", "an operation the app never calls: 400 unknownOperation");
for (const body of [{}, null, [], { tableName: "office365users" }, { tableName: "../x", operationName: "MyProfile_V2" }, { tableName: "a".repeat(65), operationName: "b" }, { tableName: "constructor", operationName: "prototype" }]) {
  const r = await dispatch(body, ctx);
  ok(r.error?.status === 400 && r.error.code === "unknownOperation", `a malformed request ${JSON.stringify(body)?.slice(0, 30)}: 400`);
}
const odd = await dispatch({ tableName: "office365users", operationName: "MyProfile_V2", parameters: [1] }, ctx);
ok(odd.error?.status === 400 && odd.error.code === "badParameter", "parameters that are not an object: 400 badParameter");

console.log(`local-ops-complete: ${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
