// The generated-client stand-in: what a suite scripts, and the ordered log of connector calls it reads back.
// The app reaches Microsoft 365 through the generated clients (generated/services); a logic suite gets the stand-in
// (tests/gen/stub/generated.mjs) instead, through tests/gen/lib/connectors.ts.
import { Office365UsersService, OneDriveforBusinessService, Office365OutlookService } from "../../generated";
import { fetchDirectReports } from "@/lib/directory";
import { connectors, DEFAULT_ANSWER } from "./lib/connectors";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const quiet = () => { const e = console.error, w = console.warn; console.error = () => {}; console.warn = () => {}; return () => { console.error = e; console.warn = w; }; };
// The stand-in's operations are open (any name), as the real clients' static methods are by name.
const O365 = Office365UsersService as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
const Drive = OneDriveforBusinessService as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
const Outlook = Office365OutlookService as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;

/* ---------- A suite that sets nothing gets today's answer ---------- */
{
  connectors.reset();
  const r = await O365.MyProfile_V2!("id,displayName");
  ok(same(r, { success: false, error: { status: 404, message: "stub" } }), `default answer is the fixed 404: ${JSON.stringify(r)}`);
  ok(same(r, DEFAULT_ANSWER), "the exported default answer is that same one");
  ok(r !== (await O365.MyProfile_V2!()), "each call gets its own answer object (a suite can't change the next call's)");
  ok(await Drive.GetFileMetadataByPath!("/x") !== undefined, "every connector's every operation answers, scripted or not");
}

/* ---------- The log: connector, operation, arguments, in call order ---------- */
{
  connectors.reset();
  ok(connectors.calls().length === 0, "a fresh log is empty");
  await O365.DirectReports_V2!("abc", "id,displayName", 200);
  await Drive.GetFileContentByPath!("/F/a.json", true);
  await Outlook.CalendarGetItems_V3!();
  const log = connectors.calls();
  ok(log.length === 3, `three calls logged: ${log.length}`);
  ok(same(log.map((c) => [c.connector, c.operation]), [["Office365UsersService", "DirectReports_V2"], ["OneDriveforBusinessService", "GetFileContentByPath"], ["Office365OutlookService", "CalendarGetItems_V3"]]), `connector and operation, in order: ${JSON.stringify(log.map((c) => [c.connector, c.operation]))}`);
  ok(same(log[0]!.args, ["abc", "id,displayName", 200]), `arguments, in position: ${JSON.stringify(log[0]!.args)}`);
  ok(same(log[1]!.args, ["/F/a.json", true]), "a second connector keeps its own arguments");
  ok(same(log[2]!.args, []), "a call with no arguments logs an empty list");
  ok(connectors.calls() !== connectors.calls(), "calls() hands back a copy: editing it never changes the log");
  connectors.calls().length = 0;
  ok(connectors.calls().length === 3, "…and the log is still three calls");
  await O365.UserPhoto_V2!("z");
  ok(connectors.calls().length === 4 && connectors.calls()[3]!.operation === "UserPhoto_V2", "a later call is appended last");
}

/* ---------- Scripting one operation's answer ---------- */
{
  connectors.reset();
  connectors.answer("Office365UsersService", "MyProfile_V2", { success: true, data: { id: "me" } });
  ok(same(await O365.MyProfile_V2!(), { success: true, data: { id: "me" } }), "a set answer is what that operation returns");
  ok(same(await O365.MyProfile_V2!(), { success: true, data: { id: "me" } }), "…every time it is called");
  ok(same(await O365.Manager_V2!("me"), DEFAULT_ANSWER), "another operation of the same connector keeps the default");
  ok(same(await Drive.MyProfile_V2!(), DEFAULT_ANSWER), "the same operation name on another connector keeps the default");
  ok(connectors.calls().length === 4, "scripted and default calls are all logged");

  connectors.answer("Office365UsersService", "MyProfile_V2", { success: true, data: { id: "me2" } });
  ok(same(await O365.MyProfile_V2!(), { success: true, data: { id: "me2" } }), "setting an answer again replaces the earlier one");

  connectors.answer("Office365UsersService", "UserProfile_V2", (id: unknown, fields: unknown) => ({ success: true, data: { id, fields } }));
  ok(same(await O365.UserProfile_V2!("u1", "f"), { success: true, data: { id: "u1", fields: "f" } }), "an answer can be a function of the call's arguments");
  connectors.answer("OneDriveforBusinessService", "GetFileMetadataByPath", async () => ({ success: true, data: { Id: "7" } }));
  ok(same(await Drive.GetFileMetadataByPath!("/p"), { success: true, data: { Id: "7" } }), "…and may return a promise");

  connectors.answer("Office365UsersService", "Manager_V2", () => { throw new Error("boom"); });
  let threw = "";
  try { await O365.Manager_V2!("me"); } catch (e) { threw = (e as Error).message; }
  ok(threw === "boom", "an answer that throws rejects the call, as a client that throws would");
  ok(connectors.calls().some((c) => c.operation === "Manager_V2"), "…and the call is still in the log");

  connectors.reset();
  ok(same(await O365.MyProfile_V2!(), DEFAULT_ANSWER), "reset puts every operation back on the default");
  ok(connectors.calls().length === 1, "reset empties the log (only the call just made is in it)");
}

/* ---------- On a sample call the app makes ---------- */
{
  connectors.reset();
  connectors.answer("Office365UsersService", "DirectReports_V2", { success: true, data: { value: [{ id: "a", displayName: "Ada" }, { id: "b", displayName: "Bo" }] } });
  const people = await fetchDirectReports("boss-id");
  ok(same(people.map((p) => p.displayName), ["Ada", "Bo"]), `the app takes the scripted answer apart: ${JSON.stringify(people.map((p) => p.displayName))}`);
  const log = connectors.calls();
  ok(log.length === 1 && log[0]!.connector === "Office365UsersService" && log[0]!.operation === "DirectReports_V2", `the log says what the app asked: ${JSON.stringify(log)}`);
  ok(log[0]!.args[0] === "boss-id" && log[0]!.args[2] === 200, `…with its arguments (the person, the page of 200): ${JSON.stringify(log[0]!.args)}`);

  connectors.reset();
  const restore = quiet();
  const none = await fetchDirectReports("boss-id");
  restore();
  ok(none.length === 0 && connectors.calls().length === 1, "with nothing scripted the app sees today's 404, which reads as no direct reports");
}

console.log(`connectors: checks: ${checks}; failures: ${fails}`);
process.exit(fails ? 1 : 0);
