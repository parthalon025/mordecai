// Gestalt's settings and the chat's failure words (src/lib/gestalt.ts, agent.ts, connector-error.ts): a copy ships with no
// agent named, so "Gestalt isn't set up in your organization" is the default; an organization's own agent is read from
// gestalt.config.json and checked; each failed call says what is wrong in plain words and never blames the wrong thing.
import fs from "node:fs";
import path from "node:path";
import shipped from "../../gestalt.config.json";
import { AgentUnreachableError, GestaltNotSetUpError, agentErrorMessage, askAgent, isAgentUnreachable } from "@/lib/agent";
import { connectorErrorMessage, connectorForbiddenMessage, isConnectorPolicyBlock } from "@/lib/connector-error";
import { NO_GESTALT, gestaltSetUp, readGestaltSettings } from "@/lib/gestalt";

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

const SET = { schema: "Default_Gestalt_4f2a9c", environmentId: "73915e77-eba0-e913-a930-3c1f278a910c", copilotUrl: "https://m365.cloud.microsoft/chat/?titleId=T_x" };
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
ok(isAgentUnreachable(status(404)) && isAgentUnreachable(status(400)) && isAgentUnreachable(status(422)) && isAgentUnreachable(new AgentUnreachableError()), "those are the states that hand off");
ok(!isAgentUnreachable(status(500)) && !isAgentUnreachable(status(403)) && !isAgentUnreachable(new Error("x")), "a passing failure or a 403 does not");
ok(says(status(500)) === "Couldn't reach Gestalt. Try again in a moment.", "anything else stays generic");
ok(!/1234|tenant|upstream/.test([401, 403, 404, 500].map((s) => says(status(s))).join(" ")), "the upstream message is never shown");

// ---- Connector errors ----

ok(isConnectorPolicyBlock({ status: 442 }) && isConnectorPolicyBlock({ message: "Blocked by Data Loss Prevention (DLP) or advanced connector policies" }), "a 442 or the policy text is a policy block");
ok(!isConnectorPolicyBlock({ status: 403 }), "a bare 403 can't be told from a missing permission, so it isn't called a block");
ok(/blocked by your organization's data policy/.test(connectorErrorMessage({ status: 442 }, "Copilot Studio")), "a policy block says so");
ok(connectorErrorMessage({ status: 403 }, "SharePoint") === "Couldn't load data from SharePoint. Try again.", "other connectors' 403 wording is unchanged");

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
