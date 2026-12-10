// Gestalt's settings and the chat's failure words (src/lib/gestalt.ts, agent.ts, connector-error.ts): a copy ships with no
// agent named, so "Gestalt isn't set up in your organization" is the default; an organization's own agent is read from
// gestalt.config.json and checked; each failed call says what is wrong in plain words and never blames the wrong thing.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import shipped from "../../gestalt.config.json";
import { AgentUnreachableError, GestaltNotSetUpError, agentErrorMessage, askAgent, isAgentUnreachable, readReply, unreachableReason } from "@/lib/agent";
import { connectorErrorMessage, connectorForbiddenMessage, isConnectorPolicyBlock } from "@/lib/connector-error";
import { NO_GESTALT, copilotStudioConnected, gestaltSetUp, readGestaltSettings } from "@/lib/gestalt";
import msConfig from "../../ms.config.json";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

// ---- What a copy ships with ----

ok(!gestaltSetUp(readGestaltSettings(shipped)), "the shipped gestalt.config.json names no agent: a new copy has no Gestalt");
ok(JSON.stringify(readGestaltSettings(shipped)) === JSON.stringify(NO_GESTALT), "and reads as exactly no settings");
// Nothing in the app names the original author's agent: a copy in another organization could never reach it.
const here = process.cwd();
const root = [here, path.join(here, "..", ".."), path.join(here, "..")].find((d) => fs.existsSync(path.join(d, "src", "lib", "gestalt.ts")));
ok(!!root, "the app folder is found");
if (root) {
  const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const AUTHORS_AGENT = /T_04ea268a|Gestalt_for_Mordecail|Default_Team_Strengths_Tracker/;
  const named = walk(path.join(root, "src")).filter((f) => /\.(ts|tsx)$/.test(f) && AUTHORS_AGENT.test(fs.readFileSync(f, "utf8"))).map((f) => path.relative(root, f));
  ok(named.length === 0, `no source file names the original author's agent (${named.join(", ")})`);
}

// ---- Reading the file ----

const SET = { schema: "Default_Gestalt_4f2a9c", environmentId: "11111111-2222-4333-8444-555555555555", copilotUrl: "https://m365.cloud.microsoft/chat/?titleId=T_x" };
ok(gestaltSetUp(readGestaltSettings(SET)), "a named agent is set up");
ok(JSON.stringify(readGestaltSettings(SET)) === JSON.stringify(SET), "and every setting is kept");
ok(gestaltSetUp(readGestaltSettings({ schema: "  Default_Gestalt_4f2a9c \n" })), "spaces around the name are trimmed");
ok(readGestaltSettings({ schema: "Default_Gestalt_4f2a9c" }).environmentId === "" && readGestaltSettings({ schema: "Default_Gestalt_4f2a9c" }).copilotUrl === "", "the environment and the link are optional");
for (const [what, raw] of [
  ["nothing", undefined], ["null", null], ["a string", "Default_Gestalt_1"], ["a list", ["Default_Gestalt_1"]], ["a number", 7],
  ["an empty object", {}], ["an empty name", { schema: "" }], ["a blank name", { schema: "   " }], ["a name that isn't text", { schema: 5 }],
  ["a name with a slash", { schema: "../etc/passwd" }], ["a name with spaces inside", { schema: "Default Gestalt" }], ["a name with a quote", { schema: 'x"y' }],
  ["a name 200 long", { schema: "a".repeat(200) }],
] as const) {
  ok(!gestaltSetUp(readGestaltSettings(raw)), `${what} is not set up`);
}
// One table for what counts as a named agent. The app's reader (readGestaltSettings) and the installers' check (the command
// "setup-check.mjs gestalt <app folder>", which says what is still missing when setup ends) run on every row and must give the
// same answer, with the want written out: the rule is a literal in each, so a change to one alone fails here. The edges are
// the 128 character limit, the characters either side of a letter, digit or underscore, and inner whitespace.
const NAMED_ROWS: ReadonlyArray<readonly [string, boolean]> = [
  ['{"schema":"","environmentId":"","copilotUrl":""}', false], ['{"schema":"Default_Gestalt_1a2b3c"}', true], ['{"schema":"  Default_Gestalt_1a2b3c "}', true],
  ['{"schema":"has space"}', false], ['{"schema":42}', false], ["[]", false],
  [JSON.stringify({ schema: "a".repeat(128) }), true], [JSON.stringify({ schema: "a".repeat(129) }), false],
  ['{"schema":"Gestalt-1"}', false], ['{"schema":"Gestalt.1"}', false], ['{"schema":"_9Z"}', true], [JSON.stringify({ schema: "a\tb" }), false], [JSON.stringify({ schema: "a\nb" }), false],
  ['{"schema":"é"}', false],
];
const probe = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-gestalt-"));
try {
  for (const [text, want] of NAMED_ROWS) {
    const app = readGestaltSettings(JSON.parse(text));
    fs.writeFileSync(path.join(probe, "gestalt.config.json"), text);
    const installer = spawnSync(process.execPath, [path.join(root ?? ".", "scripts", "install", "setup-check.mjs"), "gestalt", probe], { encoding: "utf8" });
    const shown = text.length > 60 ? `${text.slice(0, 30)}... (${text.length} characters)` : text;
    ok(gestaltSetUp(app) === want, `the app reads gestalt.config.json ${shown} as ${want ? "" : "not "}set up`);
    ok((installer.status === 0) === want, `and so do the installers (setup-check.mjs gestalt exited ${installer.status})`);
  }
} finally { fs.rmSync(probe, { recursive: true, force: true }); }
ok(readGestaltSettings({ ...SET, environmentId: "not an id!" }).environmentId === "", "an environment that isn't an id is left out, not guessed");
for (const bad of ["javascript:alert(1)", "http://example.com/chat", "//example.com/chat", "/chat", "data:text/html,x", "not a link", "mailto:a@b.c"]) {
  ok(readGestaltSettings({ ...SET, copilotUrl: bad }).copilotUrl === "", `a link that is not https is dropped: ${bad}`);
}
ok(gestaltSetUp(readGestaltSettings({ ...SET, copilotUrl: "javascript:alert(1)" })), "a bad link leaves the agent itself set up");
ok(!("extra" in readGestaltSettings({ ...SET, extra: 1 })), "unknown keys are ignored");

// ---- The chat without an agent: never reaches the connector ----

let threw: unknown;
await askAgent("Show the party roster", null).catch((e: unknown) => { threw = e; });
ok(threw instanceof GestaltNotSetUpError, "asking when no agent is named stops at once with the not-set-up error");
ok(!isAgentUnreachable(threw), "which is not the \"can't be called\" state: that one means an agent that exists");
ok(agentErrorMessage(threw) === "Gestalt isn't set up in your organization. Everything else here works without it.", `its words (got ${agentErrorMessage(threw)})`);

// ---- Failed calls say what is wrong ----

const status = (n: number) => ({ status: n, message: "upstream detail with tenant 1234" });
const says = (e: unknown) => agentErrorMessage(e);
ok(/sign-in to Copilot Studio has expired/.test(says(status(401))), "401: the sign-in expired");
const m403 = says(status(403));
ok(/data policy/.test(m403) && /don't have access/.test(m403) && /administrator/.test(m403) && /owner/.test(m403), `403: either the policy blocks the connector or there is no access, and who to ask for each (got ${m403})`);
ok(m403 === connectorForbiddenMessage("Copilot Studio", "Gestalt"), "403 is the connector error's own wording");
for (const s of [400, 404, 422]) {
  const m = says(status(s));
  ok(/can't be called from this app/.test(m), `${s}: says Gestalt can't be called from here`);
  ok(!/GitHub Copilot harness, and/.test(m) && !/this agent runs on the GitHub Copilot harness/.test(m), `${s}: doesn't claim the agent runs on the GitHub Copilot harness`);
  ok(/another environment/.test(m), `${s}: names the other reason too, an agent in another environment`);
}
ok(says(new AgentUnreachableError()) === says(status(422)), "an agent that answers \"not supported\" reads the same as a refusal");
// The connector names the limit in Microsoft's current words, and no text says apps in general can't call Gestalt.
const cantCall = agentErrorMessage(new AgentUnreachableError(), true);
ok(/The Copilot Studio connector can't call agents built on the Microsoft Copilot harness, or agents kept in another environment\./.test(cantCall), `the connector is named as the cause (got ${cantCall})`);
ok(!/GitHub|apps can't/i.test(cantCall + agentErrorMessage(notConnected0(), true)), "neither message uses the old harness name or says apps can't call it");
ok(/Chat with it in Microsoft 365 Copilot instead/.test(cantCall) && !/Microsoft 365 Copilot/.test(agentErrorMessage(new AgentUnreachableError(), false)), "the Microsoft 365 Copilot pointer is there only when the organization gave a link");
ok(unreachableReason(new AgentUnreachableError()) === "cant-be-called" && unreachableReason(status(404)) === "cant-be-called" && unreachableReason(notConnected0()) === "not-connected" && unreachableReason(status(500)) === null, "each failure has its own reason");

// ---- Microsoft's refusal, in every form it has taken: read as "can't be called", never as a reply still being written ----
const refusal = (text: string, shape: "responses" | "last" | "both") => ({
  ...(shape !== "last" ? { responses: [text] } : {}), ...(shape !== "responses" ? { lastResponse: text } : {}), conversationId: "c", completed: false,
});
for (const [what, text] of [
  ["the old harness name", "This action doesn't support agents built with the GitHub Copilot harness. [Learn more](https://learn.microsoft.com/x)"],
  ["the Microsoft Copilot harness", "This action doesn't support agents built with the Microsoft Copilot harness."],
  ["a refusal without the apostrophe", "This action doesnt support agents built with the microsoft copilot harness"],
  ["the preview-ended answer", "Enhanced task completion preview has ended."],
] as const) {
  for (const shape of ["responses", "last", "both"] as const) {
    let got: unknown;
    try { got = readReply(refusal(text, shape)); } catch (e) { got = e; }
    ok(got instanceof AgentUnreachableError, `${what}, as ${shape}, is the can't-be-called state`);
  }
}
const normal = readReply({ responses: ["Here is your roster"], lastResponse: "Here is your roster", conversationId: "c", completed: false });
ok(normal.text === "Here is your roster" && !normal.completed, "an ordinary unfinished reply is still just unfinished");
ok(readReply({ responses: ["It doesn't support agents built with other tools."], conversationId: "c", completed: true }).completed, "and a reply that merely says \"support\" is not a refusal");
ok(isAgentUnreachable(status(404)) && isAgentUnreachable(status(400)) && isAgentUnreachable(status(422)) && isAgentUnreachable(new AgentUnreachableError()), "those are the states that hand off");
ok(!isAgentUnreachable(status(500)) && !isAgentUnreachable(status(403)) && !isAgentUnreachable(new Error("x")), "a passing failure or a 403 does not");
ok(says(status(500)) === "Couldn't reach Gestalt. Try again in a moment.", "anything else stays generic");
ok(!/1234|tenant|upstream/.test([401, 403, 404, 500].map((s) => says(status(s))).join(" ")), "the upstream message is never shown");

// A copy without the connection: Microsoft's SDK answers with a plain Error that has no status. Trying again can never work, so the
// panel hands off to Microsoft 365 Copilot and says why, instead of "Couldn't reach Gestalt. Try again in a moment."
function notConnected0() { return new Error("Execute failed: Connection reference not found: microsoftcopilotstudio"); }
const notConnected = new Error("Execute failed: Connection reference not found: microsoftcopilotstudio");
ok(isAgentUnreachable(notConnected), "a missing Copilot Studio connection is the \"can't be called\" state, which hands off");
ok(/Copilot Studio isn't connected to this copy/.test(says(notConnected)) && !/Try again/.test(says(notConnected)), `and says so, without telling the manager to try again (got ${says(notConnected)})`);
ok(!isAgentUnreachable(new Error("Execute failed: something else")), "other plain errors stay passing failures");

// ---- Whether this copy has the Copilot Studio connection (ms.config.json, read at build time) ----

const ref = (source: string) => ({ dataSets: {}, dataSources: [source], displayName: source, id: `/providers/Microsoft.PowerApps/apis/shared_${source}` });
ok(copilotStudioConnected({ a: ref("office365"), b: ref("microsoftcopilotstudio") }), "a connection to the data source counts");
ok(copilotStudioConnected({ a: { id: "/providers/Microsoft.PowerApps/apis/shared_microsoftcopilotstudio" } }), "or one whose id is the connector's");
ok(!copilotStudioConnected({ a: ref("office365"), b: ref("sharepointonline") }), "the six every copy has are not it");
for (const [what, raw] of [["nothing", undefined], ["null", null], ["a list", [ref("microsoftcopilotstudio")]], ["a string", "microsoftcopilotstudio"], ["no connections", {}], ["a connection that isn't an object", { a: 5, b: null }]] as const) {
  ok(!copilotStudioConnected(raw), `${what} is not connected`);
}
ok(Object.keys(msConfig.connectionReferences).length >= 6, "the repository's own ms.config.json lists the connections the reader looks at");

// ---- Connector errors ----

ok(isConnectorPolicyBlock({ status: 442 }) && isConnectorPolicyBlock({ message: "Blocked by Data Loss Prevention (DLP) or advanced connector policies" }), "a 442 or the policy text is a policy block");
ok(!isConnectorPolicyBlock({ status: 403 }), "a bare 403 can't be told from a missing permission, so it isn't called a block");
ok(/blocked by your organization's data policy/.test(connectorErrorMessage({ status: 442 }, "Copilot Studio")), "a policy block says so");
ok(connectorErrorMessage({ status: 403 }, "SharePoint") === "Couldn't load data from SharePoint. Try again.", "other connectors' 403 wording is unchanged");

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
