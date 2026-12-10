// Runs on the local route.
// The SDK stand-in (src/lib/local-route/data-client.ts, docs/specs/local-route.md section 3), until the areas move:
// the generated client's connector operations go to the program through the window's page transport
// (src/lib/local-route/transport.ts, proven in local-transport.ts), so they share its sign-in episode and its account
// fence; the stand-in only reshapes the answer for the generated client (bytes become a Uint8Array). Then getClient
// against a real program, reading the page's globals at each call.
// Ask Gestalt is answered in the page: the stand-in answers the one Copilot Studio operation itself with the
// Microsoft-365-only failure, so the program receives no call, through the real generated Copilot Studio client too.
// With the build-time Gestalt flag off (this bundle's globs find nothing, as the shipped empty gestalt.config.json
// makes the local build), Ask Gestalt says Gestalt isn't set up, and nothing is sent either.
import fs from "node:fs";
import path from "node:path";
import { agentErrorMessage, askAgent } from "@/lib/agent";
import { createClient, getClient } from "@/lib/local-route/data-client";
import { pageTransport, type Transport } from "@/lib/local-route/transport";
import { MicrosoftCopilotStudioService } from "../../generated/services/MicrosoftCopilotStudioService";
import type { Call, OpResponse, OpResult } from "../../local/src/wire.ts";
import { bySkin } from "./lib/skin";
import { ELENA } from "../local/fake-graph.ts";
import { createFakeTokens } from "../local/fake-tokens.ts";
import { asPage, openWindow } from "../local/session.ts";
import { sampleDist, startTestServer } from "../local/start-test-server.ts";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const REPO = path.resolve(process.cwd(), "../..");
process.env.MORDECAI_LOCAL_TEST = "1";

// Any navigation would land here.
const moves: string[] = [];
Object.assign(globalThis, { location: { replace: (u: string) => moves.push(`replace ${u}`), assign: (u: string) => moves.push(`assign ${u}`), reload: () => moves.push("reload") } });

const OP = { connectorOperation: { tableName: "office365users", operationName: "MyProfile_V2", parameters: { $select: "id" } } };

/** A stand-in over a transport that answers from a script and keeps every call it was given. */
function scripted(answer: OpResponse) {
  const sent: Call[] = [];
  const transport: Transport = { send: async (call) => { sent.push(call); return answer; } };
  return { client: createClient(transport), sent };
}

/* ---------- A connector operation is a call the transport carries; the answer is reshaped ---------- */
{
  const { client, sent } = scripted({ success: true, data: { id: "x" } });
  const r = await client.executeAsync(OP);
  ok(r.success && (r.data as { id: string }).id === "x", "a result passes through");
  ok(sent.length === 1 && JSON.stringify(sent[0]) === JSON.stringify(OP.connectorOperation), "the connector operation is the call the transport carries");
}
{
  const { client } = scripted({ success: true, bytes: Buffer.from("héllo").toString("base64"), fileName: "a.json" });
  const r = (await client.executeAsync(OP)) as OpResult<unknown>;
  ok(r.data instanceof Uint8Array && new TextDecoder().decode(r.data as Uint8Array) === "héllo" && r.fileName === "a.json", "bytes become a Uint8Array, with the file name");
}
{
  const failure = { status: 404, code: "graphError" as const, message: "The item was not found in Microsoft 365." };
  const { client } = scripted({ success: false, error: failure });
  const r = await client.executeAsync(OP);
  ok(!r.success && JSON.stringify(r.error) === JSON.stringify(failure), "a failed result keeps its status and message");
  const empty = scripted({ success: true });
  const none = await empty.client.executeAsync({});
  ok(!none.success && none.error?.code === "badParameter" && empty.sent.length === 0, "no connector operation: bad parameter, and nothing is sent");
}

/* ---------- Ask Gestalt is answered in the page ---------- */
const ASK = { connectorOperation: { tableName: "microsoftcopilotstudio", operationName: "ExecuteCopilotAsyncV2", parameters: { Copilot: "Default_Gestalt", body: { message: "Who should lead the retro?" } } } };
/** What Ask Gestalt says on this computer, with the Skin's product name. */
const M365_ONLY = `This works only in ${bySkin({ dungeon: "Mordecai", plain: "Leader's Playbook" })} for Microsoft 365, not on this computer.`;
const NOT_SET_UP = "Gestalt isn't set up in your organization. Everything else here works without it.";
{
  const { client, sent } = scripted({ success: true, data: { responses: ["An answer from the program"] } });
  const r = await client.executeAsync(ASK);
  ok(!r.success && r.error?.code === "microsoft365Only", `the stand-in answers Copilot Studio itself, as Microsoft 365 only (${JSON.stringify(r.error)})`);
  ok(sent.length === 0, `and the transport carries nothing (${sent.length} sent)`);
  ok(agentErrorMessage(r.error) === M365_ONLY, `Ask Gestalt reads it as "${M365_ONLY}" (${agentErrorMessage(r.error)})`);
}

/** The operations the program has logged so far (its log in the data folder): what it received. */
const programOps = (dir: string): string[] => {
  const file = path.join(dir, "program.log");
  const lines = fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean) : [];
  return lines.map((l) => JSON.parse(l) as { event: string; op?: string }).filter((e) => e.event === "op").map((e) => e.op ?? "");
};
{
  const server = await startTestServer({ repo: REPO, distDir: sampleDist() });
  const port = server.program.port;
  asPage(port, await openWindow(port, server.program.issueLaunchCode()));
  const before = programOps(server.dir).length;
  const requests = server.graph.log.length;

  const r = await MicrosoftCopilotStudioService.ExecuteCopilotAsyncV2("Default_Gestalt", { message: "Who should lead the retro?" });
  ok(!r.success && agentErrorMessage(r.error) === M365_ONLY, `through the generated Copilot Studio client, Ask Gestalt says "${M365_ONLY}" (${agentErrorMessage(r.error)})`);
  ok(programOps(server.dir).length === before && server.graph.log.length === requests, `and the program receives no call (${programOps(server.dir).slice(before).join(", ")})`);

  let thrown: unknown = null;
  await askAgent("Who should lead the retro?", null).catch((e: unknown) => { thrown = e; });
  ok(agentErrorMessage(thrown) === NOT_SET_UP, `with the Gestalt flag off, Ask Gestalt says it isn't set up (${agentErrorMessage(thrown)})`);
  ok(programOps(server.dir).length === before && server.graph.log.length === requests, "and the program receives no call");

  await getClient(null).executeAsync(OP);
  ok(programOps(server.dir).slice(before).join() === "office365users.MyProfile_V2", `a connector operation the stand-in sends is one the program logs (${programOps(server.dir).slice(before).join(", ")})`);
  await server.program.stop();
}

/* ---------- getClient: the window's one transport, against a real program ---------- */
{
  const tokens = createFakeTokens({ completeAfterMs: 300 });
  const server = await startTestServer({ repo: REPO, distDir: sampleDist(), tokens });
  const port = server.program.port;
  const client = getClient({ any: "data sources" });
  ok(getClient(null) === client, "one client for every connector");
  asPage(port, null);
  ok((await client.executeAsync(OP)).error?.code === "sessionEnded", "with no window stored: session ended");
  const window = await openWindow(port, server.program.issueLaunchCode());
  asPage(port, window);
  const me = await client.executeAsync(OP);
  ok(me.success && (me.data as { id?: string }).id === ELENA.id, "the window's session reaches the program, which returns the Manager");

  tokens.signedIn = false;
  const both = await Promise.all([client.executeAsync(OP), pageTransport.send(OP.connectorOperation)]);
  ok(both.every((r) => r.success), "after the sign-in ends, both calls finish once it is done again");
  ok(tokens.signIns === 1, `the stand-in and the page transport share one sign-in episode (${tokens.signIns} sign-ins began)`);

  asPage(port, { ...window, secret: "Z".repeat(43) });
  ok((await client.executeAsync(OP)).error?.code === "sessionEnded", "a session the program doesn't know: session ended");
  await server.program.stop();
  asPage(port, window);
  ok((await client.executeAsync(OP)).error?.code === "programStopped", "a stopped program: program stopped");
  ok(moves.length === 0, "nothing navigated");
}

console.log(`local-shim: ${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
