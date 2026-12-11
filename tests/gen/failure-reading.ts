// Failure reading (src/lib/connector-error.ts, and its two other readers: src/lib/agent.ts and src/lib/boss-forms.ts), spec #94.
// A failure thrown by a connector call reads, in each reader, as one of the On this computer route's kinds when it carries one of
// the route's codes, and as today's sentence otherwise. Under CMR (Microsoft 365) no route code ever occurs, so every case here
// with no code proves the reading did not change there: the "as before" groups are literal sentences from main before this change.
// Runs under every Skin.
import fs from "node:fs";
import path from "node:path";
import { agentErrorMessage, GestaltNotSetUpError, AgentUnreachableError } from "@/lib/agent";
import { connectorErrorMessage, connectorForbiddenMessage, isConnectorPolicyBlock, routeFailure } from "@/lib/connector-error";
import { formDetails, readResponse } from "@/lib/boss-forms";
import { addShared, checkList, checkWorkbook, deleteListItems, excelRows, findWorkbook, firstTable, listItemsSince, readShared } from "@/lib/boss-sources";
import type { TotalsRow } from "@/lib/boss-types";
import { connectors } from "./lib/connectors";
import { bySkin, leakedWord } from "./lib/skin";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const eq = (got: string, want: string, what: string) => ok(got === want, `${what}: got "${got}", want "${want}"`);

/** The product's name in the Skin in use, as a literal. */
const P = bySkin({ dungeon: "Mordecai", plain: "Leader's Playbook" });

/* ---------- The route's eight kinds and their sentences ---------- */

// Each route code (the program's wire codes) and the kind it reads as, with the sentence for the kind.
const M365_ONLY = `This works only in ${P} for Microsoft 365, not on this computer.`;
const STOPPED = `${P} stopped on this computer. Start it again with the Mordecai icon.`;
const SIGN_IN = "Your Microsoft 365 sign-in has ended. Sign in again in the window that opened.";
const NETWORK = "Can't reach Microsoft 365 from this computer. Check your connection or proxy.";
const TOO_LARGE = "The PDF is too big to email from this computer. Download it and send it yourself.";
const NOT_HERE = `This doesn't work on this computer yet. It works in ${P} for Microsoft 365.`;
const NOT_APPROVED = `Your organization hasn't approved ${P} to read your Microsoft 365 data. Ask an administrator for the approval, then sign in again.`;
// The account fence's kind (the route branch, #118): sign-out, or another work account, since the window opened.
const ACCOUNT_CHANGED = `${P} was signed out, or another work account signed in, since this window opened. Open it again from the Mordecai icon.`;
/** What a data policy that left an action out of a connector reads as (#337, spec #317). */
const BLOCK = (action: string, connector: string, feature: string) => `Your organization's data policy blocks ${action} on ${connector}, so ${feature} won't work. Ask your IT admin to allow it, then use the Update Mordecai icon.`;
const KINDS: [code: string, sentence: string][] = [
  ["microsoft365Only", M365_ONLY],
  ["programStopped", STOPPED],
  ["sessionEnded", STOPPED],
  ["signInRequired", SIGN_IN],
  ["networkUnreachable", NETWORK],
  ["attachmentTooLarge", TOO_LARGE],
  ["notOnThisComputerYet", NOT_HERE],
  ["unknownOperation", NOT_HERE],
  ["unsupportedQuery", NOT_HERE],
  ["notApproved", NOT_APPROVED],
  ["accountChanged", ACCOUNT_CHANGED],
];

for (const [code, sentence] of KINDS) {
  eq(connectorErrorMessage({ code, status: 400, message: "from the program" }, "Outlook"), sentence, `the connector reading: ${code}`);
  eq(connectorErrorMessage({ message: "wrapped", cause: { code } }, "Outlook"), sentence, `the connector reading finds ${code} in a cause`);
  eq(connectorErrorMessage({ code }, "SharePoint"), sentence, `the sentence names no connector: ${code} on SharePoint`);
}
{
  const sentences = new Set(KINDS.map(([, s]) => s));
  eq(String(sentences.size), "8", "eight kinds, eight sentences");
  for (const s of sentences) {
    ok(!/\bteams?\b/i.test(s), `never says "team": ${s}`);
    // The icon is always called Mordecai, in every Skin: it is the one name another Skin's text may show.
    const shown = s.replace("the Mordecai icon", "the icon");
    ok(!leakedWord(shown), `shows no word of another Skin: ${s} (${leakedWord(shown)})`);
  }
  ok(!/try again|retry|again later/i.test(TOO_LARGE), "too large gives no retry advice");
  ok(!/try again|retry|again later/i.test(NOT_HERE), "not here gives no retry advice");
  ok(/administrator/.test(NOT_APPROVED) && /approv/.test(NOT_APPROVED), "not approved names the approval an administrator gives");
  // Every sentence shows the Skin's product name where the Dungeon Skin shows Mordecai; the icon is always called Mordecai.
  ok(M365_ONLY.includes(`in ${P} for Microsoft 365`) && NOT_HERE.includes(`in ${P} for Microsoft 365`) && STOPPED.startsWith(P) && NOT_APPROVED.includes(P), "the Skin's product name sits where the sentences name the product");
  ok(STOPPED.endsWith("with the Mordecai icon."), "and the icon is Mordecai in every Skin");
}

/* ---------- A bad parameter: an argument the route turned down, read as a request Microsoft 365 didn't accept ---------- */

{
  // Spec #94: a search term that is too long is a bad parameter. The search works on this computer, so "doesn't work here yet"
  // would tell the Manager the wrong thing; the sentence of the 400 class says the request itself was not accepted.
  const NOT_ACCEPTED = "Microsoft 365 didn't accept this request. Trying again won't change that.";
  eq(connectorErrorMessage({ code: "badParameter", status: 400, message: "from the program" }, "Office 365 Users"), NOT_ACCEPTED, "a bad parameter reads as a request Microsoft 365 didn't accept");
  eq(connectorErrorMessage({ code: "badParameter" }, "Office 365 Users"), NOT_ACCEPTED, "a bad parameter with no status reads the same");
  eq(connectorErrorMessage({ code: "badParameter", status: 422 }, "Outlook"), NOT_ACCEPTED, "whatever status it carries");
  eq(connectorErrorMessage({ message: "wrapped", cause: { code: "badParameter" } }, "Office 365 Users"), NOT_ACCEPTED, "a bad parameter is found in a cause");
  ok(routeFailure({ code: "badParameter" }) === null, "a bad parameter is none of the route's kinds: nothing says the feature doesn't work here");
  ok(connectorErrorMessage({ code: "badParameter" }, "Office 365 Users") !== NOT_HERE, "and never reads as not here");
}

/* ---------- Thrown connector failures read as before (no route code) ---------- */

{
  const BLOCK_DLP = (c: string) => `${c} is blocked by your organization's data policy for this environment. Ask an administrator to allow the ${c} connector, then reload the app.`;
  const GENERIC = (c: string) => `Couldn't load data from ${c}. Try again.`;
  eq(connectorErrorMessage({ status: 442 }, "SharePoint"), BLOCK_DLP("SharePoint"), "a policy block (442)");
  eq(connectorErrorMessage({ message: "Blocked by Data Loss Prevention (DLP) or advanced connector policies" }, "Outlook"), BLOCK_DLP("Outlook"), "a policy block by its text");
  eq(connectorErrorMessage({ message: "x", cause: { cause: { status: 442 } } }, "Office 365 Users"), BLOCK_DLP("Office 365 Users"), "a policy block three causes down");
  eq(connectorErrorMessage({ status: 403 }, "SharePoint"), GENERIC("SharePoint"), "a bare 403 on a connector reads generic");
  for (const status of [400, 401, 404, 409, 429, 500, 502, 503]) eq(connectorErrorMessage({ status }, "Outlook"), GENERIC("Outlook"), `a bare ${status} reads generic`);
  for (const e of [new Error("boom"), "boom", null, undefined, 42, {}, { code: "ErrorItemNotFound", status: 404 }, { code: "Conflict", status: 409 }, { code: "graphError" }, { code: "graphError", status: "404" }])
    eq(connectorErrorMessage(e, "OneDrive for Business"), GENERIC("OneDrive for Business"), `no route code, generic: ${JSON.stringify(e) ?? String(e)}`);
  // The forbidden sentence from release 1.13.3 is the agent's, and stays with its own words.
  eq(connectorForbiddenMessage("Copilot Studio", "Gestalt"), "Copilot Studio refused the request. Either your organization's data policy blocks the Copilot Studio connector for apps (ask an administrator to allow it), or you don't have access to Gestalt (ask its owner to share it with you).", "the 403 forbidden sentence");
}

/* ---------- The agent's error reading, as before ---------- */

{
  const UNREACHABLE_PREFIX = "Gestalt can't be called from this app. ";
  const TAIL = " Adding profiles, recording pairings and removing people also work right here in the app.";
  const CANT = "The Copilot Studio connector can't call agents built on the Microsoft Copilot harness, or agents kept in another environment.";
  const NOT_CONNECTED = "Copilot Studio isn't connected to this copy. Whoever set it up can turn it on once IT allows the Copilot Studio connector (see the install guide).";
  eq(agentErrorMessage(new GestaltNotSetUpError(), false), "Gestalt isn't set up in your organization. Everything else here works without it.", "no agent set up");
  eq(agentErrorMessage({ status: 401 }, false), "Your sign-in to Copilot Studio has expired. Reconnect the Copilot Studio connection with your work account, then try again.", "401");
  eq(agentErrorMessage({ status: 403 }, false), connectorForbiddenMessage("Copilot Studio", "Gestalt"), "403");
  for (const status of [400, 404, 422]) eq(agentErrorMessage({ status }, false), `${UNREACHABLE_PREFIX}${CANT}${TAIL}`, `${status}: can't be called`);
  eq(agentErrorMessage({ status: 404 }, true), `${UNREACHABLE_PREFIX}${CANT} Chat with it in Microsoft 365 Copilot instead.${TAIL}`, "can't be called, with a link to chat");
  eq(agentErrorMessage(new AgentUnreachableError(), false), `${UNREACHABLE_PREFIX}${CANT}${TAIL}`, "an agent the connector can't call");
  eq(agentErrorMessage(new Error("Connection reference not found"), false), `${UNREACHABLE_PREFIX}${NOT_CONNECTED}${TAIL}`, "no connection for the connector");
  for (const e of [new Error("boom"), { status: 500 }, { status: 429 }, null, { code: "ErrorItemNotFound" }, { code: "graphError", status: 502 }])
    eq(agentErrorMessage(e, false), "Couldn't reach Gestalt. Try again in a moment.", `anything else is passing: ${JSON.stringify(e) ?? String(e)}`);
}

/* ---------- The agent and Forms paths read the route's kinds before their generic reading ---------- */

{
  for (const [code, sentence] of KINDS) {
    // Status 404 and 422 are ones the agent reads as "can't be called", and 401/403 ones it words itself: the route's kind comes first.
    for (const status of [401, 403, 404, 422, 500]) eq(agentErrorMessage({ code, status }, false), sentence, `the agent reads ${code} (${status}) as its kind`);
    eq(agentErrorMessage({ code }, true), sentence, `the agent's kind needs no link: ${code}`);
    eq(agentErrorMessage({ message: "wrapped", cause: { code } }, false), sentence, `the agent finds ${code} in a cause`);
  }
  eq(agentErrorMessage(new GestaltNotSetUpError(), false), "Gestalt isn't set up in your organization. Everything else here works without it.", "no agent set up still comes first");
}

const quiet = () => { const e = console.error, w = console.warn; console.error = () => {}; console.warn = () => {}; return () => { console.error = e; console.warn = w; }; };
const FORM = "f".repeat(24);
/** What a call to the Forms connector gives back when it fails: the generated client's result with the thrown error in it. */
const failing = (error: unknown) => ({ success: false, error });
async function thrown(run: () => Promise<unknown>): Promise<{ message: string; kind: string; name: string; connection?: string } | null> {
  const restore = quiet();
  try {
    await run();
    return null;
  } catch (e) {
    const err = e as { message: string; kind?: string; name: string; connection?: string };
    return { message: err.message, kind: String(err.kind), name: err.name, connection: err.connection };
  } finally {
    restore();
  }
}

/* ---------- The Forms path ---------- */

{
  const answer = (op: "GetFormDetailsById" | "GetFormResponseById", result: unknown) => connectors.answer("MicrosoftFormsService", op, result);
  for (const [code, sentence] of KINDS) {
    for (const status of [401, 403, 404, 500]) {
      answer("GetFormDetailsById", failing({ code, status, message: "Forbidden: no access" }));
      const got = await thrown(() => formDetails(FORM));
      eq(got?.message ?? "(nothing thrown)", sentence, `form details: ${code} (${status}) reads as its kind`);
      const access = sentence === SIGN_IN || sentence === NOT_APPROVED;
      eq(got?.kind ?? "", access ? "access" : "other", `form details: ${code} is ${access ? "an access problem" : "no access problem, and no missing form"}`);
      answer("GetFormResponseById", failing({ code, status, message: "not found" }));
      eq((await thrown(() => readResponse(FORM, 5)))?.message ?? "(nothing thrown, or null)", sentence, `a response: ${code} (${status}) reads as its kind, not as a missing response`);
    }
  }
}

/* ---------- The Forms path, as before (no route code) ---------- */

{
  const answer = (op: "GetFormDetailsById" | "GetFormResponseById", result: unknown) => connectors.answer("MicrosoftFormsService", op, result);
  const NOT_FOUND = "Microsoft Forms couldn't find that form. Check the link, and that you own the form.";
  const ACCESS = "Microsoft Forms didn't allow access. Reconnect Microsoft Forms, then try again.";
  const OTHER = "Microsoft Forms didn't respond. Try again in a moment.";
  const details: [unknown, string, string][] = [
    [{ status: 404 }, NOT_FOUND, "not-found"],
    [{ statusCode: 404 }, NOT_FOUND, "not-found"],
    [{ message: "The form does not exist" }, NOT_FOUND, "not-found"],
    [{ status: 401 }, ACCESS, "access"],
    [{ status: 403 }, ACCESS, "access"],
    [{ message: "Forbidden" }, ACCESS, "access"],
    [{ status: 500 }, OTHER, "other"],
    [{ status: 429, message: "slow down" }, OTHER, "other"],
    [new Error("boom"), OTHER, "other"],
    [null, OTHER, "other"],
    [{ code: "ErrorItemNotFound", status: 404 }, NOT_FOUND, "not-found"],
    [{ code: "graphError", status: 404 }, NOT_FOUND, "not-found"],
    [{ code: "graphError", status: 500 }, OTHER, "other"],
  ];
  for (const [error, message, kind] of details) {
    answer("GetFormDetailsById", failing(error));
    const got = await thrown(() => formDetails(FORM));
    ok(got?.message === message && got.kind === kind, `form details, as before: ${JSON.stringify(error)} -> ${got?.kind}`);
  }
  const responses: [unknown, string | null, string][] = [
    [{ status: 404 }, null, ""],
    [{ message: "ResponseNotFound" }, null, ""],
    [{ code: "graphError", status: 404 }, null, ""],
    [{ status: 401 }, "Microsoft Forms didn't allow access to responses. Reconnect Microsoft Forms.", "access"],
    [{ status: 403 }, "Microsoft Forms didn't allow access to responses. Reconnect Microsoft Forms.", "access"],
    [{ status: 500 }, "Microsoft Forms didn't respond.", "other"],
    [new Error("boom"), "Microsoft Forms didn't respond.", "other"],
  ];
  for (const [error, message, kind] of responses) {
    answer("GetFormResponseById", failing(error));
    const got = await thrown(() => readResponse(FORM, 5));
    ok(message === null ? got === null : got?.message === message && got.kind === kind, `a response, as before: ${JSON.stringify(error)} -> ${got ? got.kind : "missing (null)"}`);
  }
}

/* ---------- A Graph error no handler maps: its own code, its status, a fixed sentence per status class ---------- */

{
  const graph = (status: number, message = "The upstream said something with tenant 11111111-2222 in it") => ({ code: "graphError", status, message });
  const sentenceOf = (status: number) => connectorErrorMessage(graph(status), "OneDrive for Business");
  const GENERIC = "Couldn't load data from OneDrive for Business. Try again.";
  // Retryable failures keep the generic connector sentence.
  for (const status of [408, 429, 500, 502, 503, 504, 599]) eq(sentenceOf(status), GENERIC, `${status} is retryable: the generic sentence`);
  // A status with no meaning as an HTTP failure reads generic too.
  for (const status of [0, 200, 302, 600, 99]) eq(sentenceOf(status), GENERIC, `${status} is no failure class: the generic sentence`);
  // The other statuses each get a sentence of their class.
  const CLASSES: Record<string, number[]> = { signIn: [401], refused: [403], missing: [404], changed: [409, 412], rejected: [400, 405, 410, 413, 415, 422, 423, 428] };
  const byClass = new Map<string, string>();
  for (const [name, statuses] of Object.entries(CLASSES)) {
    const first = sentenceOf(statuses[0]!);
    byClass.set(name, first);
    for (const status of statuses) eq(sentenceOf(status), first, `${status} reads as its class (${name})`);
    ok(first !== GENERIC && first.length > 20, `${name} has a sentence of its own: ${first}`);
  }
  eq(String(new Set(byClass.values()).size), "5", "five classes, five sentences");
  // Only 404 says "not found". No sentence shows Graph's own text or an id.
  for (const [name, sentence] of byClass) {
    ok(/not found/i.test(sentence) === (name === "missing"), `only 404 says "not found": ${name} (${sentence})`);
    ok(!/tenant|1111|upstream/i.test(sentence), `Graph's own text is never shown: ${sentence}`);
    ok(!/\bteams?\b/i.test(sentence) && !leakedWord(sentence), `no "team", no word of another Skin: ${sentence}`);
  }
  for (let status = 400; status < 600; status++) ok(status === 404 || !/not found/i.test(sentenceOf(status)), `${status} never says "not found"`);
  // The status is read from the code's own error, not from a bare one: a bare status, or another code, reads as before.
  eq(connectorErrorMessage({ status: 404 }, "OneDrive for Business"), GENERIC, "a bare 404 is still generic");
  eq(connectorErrorMessage({ status: 403 }, "OneDrive for Business"), GENERIC, "a bare 403 is still generic");
  eq(connectorErrorMessage({ code: "NotFound", status: 404 }, "OneDrive for Business"), GENERIC, "another code with a 404 is still generic");
  eq(connectorErrorMessage({ message: "x", cause: graph(404) }, "OneDrive for Business"), byClass.get("missing")!, "a Graph error's class is read from a cause too");
  // A policy block keeps its own sentence, ahead of any class.
  ok(/blocked by your organization's data policy/.test(connectorErrorMessage(graph(442), "SharePoint")), "a 442 is still a policy block");
}

/* ---------- A method the data policy left out of the connector code (#337, spec #317) ---------- */

{
  const ANACTION = (c: string) => `Your organization's data policy blocks an action on ${c}, so this won't work. Ask your IT admin to allow it, then use the Update Mordecai icon.`;
  const SEND = BLOCK("Send an email (V2)", "Office 365 Outlook", "sending email");
  const GENERIC = (c: string) => `Couldn't load data from ${c}. Try again.`;
  const BLOCKED_442 = (c: string) => `${c} is blocked by your organization's data policy for this environment. Ask an administrator to allow the ${c} connector, then reload the app.`;
  const V8 = new TypeError("e.SendEmailV2 is not a function");
  const SAFARI = new TypeError("e.SendEmailV2 is not a function. (In 'e.SendEmailV2(...)', 'e.SendEmailV2' is undefined)");

  eq(connectorErrorMessage(V8, "Outlook"), SEND, "a left-out method (V8, Firefox) names the action, the connector and the feature");
  eq(connectorErrorMessage(SAFARI, "Outlook"), SEND, "the same in Safari's words");
  eq(connectorErrorMessage(new TypeError("t.default.SendEmailV2 is not a function"), "Outlook"), SEND, "whatever the minified owner is called");
  eq(connectorErrorMessage(new Error("Couldn't send", { cause: V8 }), "Outlook"), SEND, "also when it is the cause of another error");
  eq(connectorErrorMessage({ message: "wrapped", cause: { cause: SAFARI } }, "Outlook"), SEND, "two causes down, in a plain object");
  eq(connectorErrorMessage(V8, "Something else"), SEND, "a method only one connector has needs no matching name");
  ok(isConnectorPolicyBlock(V8) && isConnectorPolicyBlock(SAFARI) && isConnectorPolicyBlock(new Error("x", { cause: V8 })), "it is a policy block, so the retry button is hidden");
  ok(!isConnectorPolicyBlock(new TypeError("x is not a function")), "a TypeError naming no method is no block");
  eq(connectorErrorMessage(new TypeError("x is not a function"), "Outlook"), GENERIC("Outlook"), "and reads as before");
  eq(connectorErrorMessage(new TypeError("e.NoSuchThing is not a function"), "Outlook"), GENERIC("Outlook"), "a method that is not listed reads as before");
  eq(connectorErrorMessage(new Error("e.SendEmailV2 is not a function"), "Outlook"), GENERIC("Outlook"), "only a TypeError counts");
  eq(connectorErrorMessage(new TypeError("Cannot read properties of undefined (reading 'SendEmailV2')"), "Outlook"), GENERIC("Outlook"), "reading a property of nothing is no left-out method");
  eq(connectorErrorMessage({ status: 442 }, "SharePoint"), BLOCKED_442("SharePoint"), "the status 442 block reads as before");
  eq(connectorErrorMessage({ message: "Blocked by Data Loss Prevention (DLP) or advanced connector policies" }, "Outlook"), BLOCKED_442("Outlook"), "the marker text reads as before");

  // The same words in every Skin, no retry advice, no word of another Skin (the icon's name is the one name every Skin shows).
  const shown = SEND.replace("the Update Mordecai icon", "the Update icon");
  ok(!/\bteams?\b/i.test(SEND) && !leakedWord(shown), `the sentence shows no word of another Skin: ${leakedWord(shown)}`);
  ok(!/try again|retry|reload/i.test(SEND), "it gives no retry advice");

  // A method two connectors share is settled by the caller's connector name.
  const UPDATE = new TypeError("e.UpdateFile is not a function");
  const ONEDRIVE = BLOCK("Update file", "OneDrive for Business", "saving changes to your files in OneDrive");
  eq(connectorErrorMessage(UPDATE, "OneDrive for Business"), ONEDRIVE, "a shared method: the full display name");
  eq(connectorErrorMessage(UPDATE, "OneDrive"), ONEDRIVE, "a shared method: OneDrive is a word of OneDrive for Business");
  eq(connectorErrorMessage(UPDATE, "onedrive"), ONEDRIVE, "a shared method: case is ignored");
  eq(connectorErrorMessage(UPDATE, "SharePoint"), BLOCK("Update file", "SharePoint", "saving your company file in SharePoint"), "a shared method: SharePoint");
  eq(connectorErrorMessage(UPDATE, "Outlook"), ANACTION("Outlook"), "a shared method with no matching connector names an action on the caller's connector");
  eq(connectorErrorMessage(UPDATE, "Drive"), ANACTION("Drive"), "a part of a word does not match");
  ok(isConnectorPolicyBlock(UPDATE), "a shared method is a block whatever the connector");
  const ITEMS = new TypeError("e.GetItems is not a function");
  eq(connectorErrorMessage(ITEMS, "SharePoint"), BLOCK("Get items", "SharePoint", "reading votes and shared totals in SharePoint"), "Get items on SharePoint");
  const EXCEL_ITEMS = BLOCK("List rows present in a table", "Excel Online (Business)", "reading votes from an Excel workbook");
  eq(connectorErrorMessage(ITEMS, "Excel"), EXCEL_ITEMS, "a shared method: Excel is a word of Excel Online (Business)");
  eq(connectorErrorMessage(ITEMS, "Excel Online (Business)"), EXCEL_ITEMS, "Get items on Excel Online (Business)");
  eq(connectorErrorMessage(new TypeError("e.ExecuteCopilotAsyncV2 is not a function"), "Copilot Studio"), BLOCK("Execute Agent and wait", "Microsoft Copilot Studio", "Ask Gestalt"), "an action of the agent's connector");
}

/* ---------- The vote Modules say it too (#337) ---------- */

{
  const missing = (op: string) => () => { throw new TypeError(`e.${op} is not a function`); };
  const FORMS = "MicrosoftFormsService", EXCEL = "ExcelOnline_Business_Service", SP = "SharePointService", ONEDRIVE = "OneDriveforBusinessService";
  const BOOK = { drive: "b!" + "d".repeat(24), file: "file-1", table: "Table1" };
  const SITE = "https://example.sharepoint.com/sites/night-shift";
  const TOTALS: TotalsRow = {
    key: "tk-1", roomKey: "escalation-1", title: "Escalation: the night shift", category: "customer-escalation", role: "customer-success", date: "2026-03-02", voters: 4, move: "action",
    points: { Empathy: 3 }, split: { "Strategic Thinking": 0, Executing: 0, "Relationship Building": 3, Influencing: 0 }, agreement: null, shift: null, contested: false, referenceType: "none",
  };
  const FORMS_READ = BLOCK("Get form details", "Microsoft Forms", "reading votes from Microsoft Forms");
  const EXCEL_ROWS = BLOCK("List rows present in a table", "Excel Online (Business)", "reading votes from an Excel workbook");
  const SP_ITEMS = BLOCK("Get items", "SharePoint", "reading votes and shared totals in SharePoint");
  const cases: [connector: string, op: string, run: () => Promise<unknown>, want: string, own: string][] = [
    [FORMS, "GetFormDetailsById", () => formDetails(FORM), FORMS_READ, "FormsError"],
    [FORMS, "GetFormResponseById", () => readResponse(FORM, 3), BLOCK("Get response details", "Microsoft Forms", "reading votes from Microsoft Forms"), "FormsError"],
    [EXCEL, "GetTables", () => firstTable(BOOK.drive, BOOK.file), BLOCK("Get tables", "Excel Online (Business)", "reading votes from an Excel workbook"), "Excel Online (Business)"],
    [EXCEL, "GetItems", () => checkWorkbook(BOOK), EXCEL_ROWS, "Excel Online (Business)"],
    [EXCEL, "GetItems", () => excelRows(BOOK, 0), EXCEL_ROWS, "Excel Online (Business)"],
    [ONEDRIVE, "GetFileMetadataByPath", () => findWorkbook("/Boss Rooms votes.xlsx"), BLOCK("Get file metadata using path", "OneDrive for Business", "finding your files in OneDrive"), "OneDrive for Business"],
    [SP, "GetItems", () => checkList(SITE, "Loadouts"), SP_ITEMS, "SharePoint"],
    [SP, "GetItems", () => listItemsSince(SITE, "Loadouts", "2026-10-01"), SP_ITEMS, "SharePoint"],
    [SP, "GetItems", () => readShared(SITE, "Shared totals"), SP_ITEMS, "SharePoint"],
    [SP, "DeleteItem", () => deleteListItems(SITE, "Loadouts", ["4"]), BLOCK("Delete item", "SharePoint", "clearing votes from a SharePoint list"), "SharePoint"],
    [SP, "PostItem", () => addShared(SITE, "Shared totals", [TOTALS], "Night Shift"), BLOCK("Create item", "SharePoint", "sharing totals in a SharePoint list"), "SharePoint"],
  ];
  for (const [connector, op, run, want, own] of cases) {
    connectors.reset();
    connectors.answer(connector, op, missing(op));
    const got = await thrown(run);
    eq(got?.message ?? "(nothing thrown)", want, `${connector}.${op} left out: the Module's own error says so`);
    ok(got !== null && got.name !== "TypeError" && (own === "FormsError" ? got.kind === "other" : got.connection === own), `${connector}.${op} left out: thrown as the Module's own error for ${own} (${JSON.stringify(got)})`);
    // Another TypeError of the same call passes through unchanged.
    connectors.answer(connector, op, () => { throw new TypeError("Failed to fetch"); });
    const other = await thrown(run);
    // findWorkbook reads any other failure of its lookup as "couldn't find that workbook", as it always did.
    if (connector === ONEDRIVE) ok(other?.message === "OneDrive couldn't find that workbook. Check the path, like /Boss Rooms votes.xlsx.", `${connector}.${op}: another failure reads as before (${JSON.stringify(other)})`);
    else ok(other?.message === "Failed to fetch" && other.name === "TypeError", `${connector}.${op}: another TypeError passes through unchanged (${JSON.stringify(other)})`);
  }
  // A 404 result through the same functions reads as before.
  connectors.reset();
  eq((await thrown(() => formDetails(FORM)))?.message ?? "", "Microsoft Forms couldn't find that form. Check the link, and that you own the form.", "a 404 through formDetails reads as before");
  eq((await thrown(() => firstTable(BOOK.drive, BOOK.file)))?.message ?? "", "Excel couldn't open the workbook. Check that you can edit it, then reconnect Excel Online (Business).", "a 404 through firstTable reads as before");
  eq((await thrown(() => checkList(SITE, "Loadouts")))?.message ?? "", "SharePoint couldn't open that list. Check the site link and the list name, and that you own the list.", "a 404 through checkList reads as before");
}

/* ---------- The glossary names the Microsoft 365 route ---------- */

{
  const glossary = fs.readFileSync(path.resolve(process.cwd(), "../../GLOSSARY.md"), "utf8");
  const entry = glossary.split("\n").find((l) => l.startsWith("**Microsoft 365 route**:"));
  ok(!!entry, "the glossary has an entry for the Microsoft 365 route");
  ok(!!entry && entry.includes("Mordecai for Microsoft 365"), "and it gives the Manager-facing name, Mordecai for Microsoft 365");
  ok(!!entry && !/\bteams?\b/i.test(entry), 'and it never says "team"');
  ok(!!entry && /Copilot Managed Runtime/.test(entry), "and it names the runtime the route is");
  // The route whose failures this Module reads has its own entry (CODING_STANDARDS.md: a new concept gets a glossary entry).
  const here = glossary.split("\n").find((l) => l.startsWith("**On this computer**:"));
  ok(!!here, "the glossary has an entry for On this computer");
  ok(!!here && here.includes("src/lib/connector-error.ts") && !/\bteams?\b/i.test(here), "and it points at this reader, and never says \"team\"");
}

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
