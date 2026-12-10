// Runs on the local route.
// The shim (src/lib/local-route/data-client.ts, docs/specs/local-route.md section 3): the request it sends, bytes
// decoding, the failures it makes itself (each message routeFailureMessage's sentence), one sign-in episode shared by
// concurrent calls, and no navigation ever; then getClient against a real program, reading the page's globals at
// each call.
import path from "node:path";
import { routeFailure, routeFailureMessage } from "@/lib/connector-error";
import { createClient, getClient } from "@/lib/local-route/data-client";
import { OP_PATH, SESSION_HEADER, SESSION_PATH, SIGN_IN_PATH, SIGN_IN_POLL_MS, SIGN_IN_WINDOW_MS, type OpResult } from "../../local/src/wire.ts";
import { ELENA } from "../local/fake-graph.ts";
import { createFakeTokens } from "../local/fake-tokens.ts";
import { asPage, openSession } from "../local/session.ts";
import { sampleDist, startTestServer } from "../local/start-test-server.ts";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const REPO = path.resolve(process.cwd(), "../..");
process.env.MORDECAI_LOCAL_TEST = "1";

// Any navigation would land here.
const moves: string[] = [];
Object.assign(globalThis, { location: { replace: (u: string) => moves.push(`replace ${u}`), assign: (u: string) => moves.push(`assign ${u}`), reload: () => moves.push("reload") } });

const OP = { connectorOperation: { tableName: "office365users", operationName: "MyProfile_V2", parameters: { $select: "id" } } };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const said = (code: string) => routeFailureMessage(routeFailure({ code })!);

/** A shim over a scripted fetch, on a clock that moves only when it sleeps. */
function scripted(answer: (url: string, init: RequestInit) => Response | Promise<Response>, secret: string | null = "S".repeat(43)) {
  const sent: { url: string; init: RequestInit }[] = [];
  let clock = 0;
  const client = createClient({
    fetch: (async (u: string, init: RequestInit = {}) => { sent.push({ url: String(u), init }); return answer(String(u), init); }) as typeof fetch,
    secret: () => secret,
    sleep: async (ms) => { clock += ms; },
    now: () => clock,
  });
  return { client, sent, clock: () => clock };
}

/* ---------- The request ---------- */
{
  const { client, sent } = scripted(() => json({ success: true, data: { id: "x" } }));
  const r = await client.executeAsync(OP);
  ok(r.success && (r.data as { id: string }).id === "x", "a result passes through");
  const { url, init } = sent[0]!;
  const headers = new Headers(init.headers);
  ok(url === OP_PATH && init.method === "POST" && init.credentials === "same-origin", "POST to the op path, same-origin");
  ok(headers.get("content-type") === "application/json" && headers.get(SESSION_HEADER) === "S".repeat(43), "JSON with the session header");
  ok(init.body === JSON.stringify(OP.connectorOperation), "the body is the connector operation");
}
{
  const { client } = scripted(() => json({ success: true, bytes: Buffer.from("héllo").toString("base64"), fileName: "a.json" }));
  const r = (await client.executeAsync(OP)) as OpResult<unknown>;
  ok(r.data instanceof Uint8Array && new TextDecoder().decode(r.data as Uint8Array) === "héllo" && r.fileName === "a.json", "bytes become a Uint8Array");
}
{
  const failure = { status: 404, code: "graphError", message: "The item was not found in Microsoft 365." };
  const { client } = scripted(() => json({ success: false, error: failure }));
  const r = await client.executeAsync(OP);
  ok(!r.success && JSON.stringify(r.error) === JSON.stringify(failure), "a failed result keeps the program's status and message");
}

/* ---------- Failures the shim makes ---------- */
{
  const none = scripted(() => json({ success: true }), null);
  const r = await none.client.executeAsync(OP);
  ok(!r.success && r.error?.status === 401 && r.error.code === "sessionEnded" && r.error.message === said("sessionEnded") && none.sent.length === 0, "no secret: sessionEnded with no request");
  const ended = await scripted(() => new Response("401", { status: 401 })).client.executeAsync(OP);
  ok(ended.error?.status === 401 && ended.error.code === "sessionEnded" && ended.error.message === said("sessionEnded"), "HTTP 401: sessionEnded");
  const down = await scripted(() => { throw new TypeError("Failed to fetch"); }).client.executeAsync(OP);
  ok(down.error?.status === 503 && down.error.code === "programStopped" && down.error.message === said("programStopped"), "a network failure: programStopped");
  const garbled = await scripted(() => new Response("<html>", { status: 200 })).client.executeAsync(OP);
  ok(garbled.error?.code === "programStopped", "an answer that is not JSON: programStopped");
  const guarded = await scripted(() => new Response("415", { status: 415 })).client.executeAsync(OP);
  ok(!guarded.success && guarded.error?.status === 415 && guarded.error.message === said("badParameter"), "a refused request fails without throwing");
  const empty = await scripted(() => json({ success: true })).client.executeAsync({});
  ok(!empty.success && empty.error?.code === "badParameter", "no connector operation: badParameter");
  ok(said("sessionEnded") === said("programStopped") && /stopped on this computer/.test(said("programStopped")), "an ended session and a stopped program say the same sentence");
  ok(moves.length === 0, "no failure navigates or reloads");
}

/* ---------- One sign-in episode for concurrent calls ---------- */
{
  let signedIn = false;
  let polls = 0;
  const { client, sent } = scripted((url) => {
    if (url === OP_PATH) return json(signedIn ? { success: true, data: { ok: 1 } } : { success: false, error: { status: 401, code: "signInRequired", message: "x" } });
    if (url === SIGN_IN_PATH) return json({});
    polls++;
    if (polls === 3) signedIn = true;
    return json({ configured: true, signedIn, pending: !signedIn, failed: false, network: false, heartbeatMs: 60000 });
  });
  const results = await Promise.all([client.executeAsync(OP), client.executeAsync(OP), client.executeAsync(OP)]);
  ok(results.every((r) => r.success), "every call succeeds after the sign-in");
  ok(sent.filter((s) => s.url === SIGN_IN_PATH).length === 1, `one POST sign-in for three calls (${sent.filter((s) => s.url === SIGN_IN_PATH).length})`);
  ok(sent.filter((s) => s.url === OP_PATH).length === 6, "each call retried once");
  ok(sent.filter((s) => s.url === SESSION_PATH).every((s) => new Headers(s.init.headers).get(SESSION_HEADER) === "S".repeat(43)), "the poll carries the session header");
}
{
  const original = { status: 401, code: "signInRequired", message: "x" };
  const never = scripted((url) => (url === OP_PATH ? json({ success: false, error: original }) : url === SIGN_IN_PATH ? json({}) : json({ configured: true, signedIn: false, pending: true, failed: false, network: false, heartbeatMs: 60000 })));
  const r = await never.client.executeAsync(OP);
  const polls = never.sent.filter((s) => s.url === SESSION_PATH).length;
  ok(!r.success && JSON.stringify(r.error) === JSON.stringify(original), "after the window, the original failure comes back");
  ok(polls === SIGN_IN_WINDOW_MS / SIGN_IN_POLL_MS && never.clock() === SIGN_IN_WINDOW_MS, `polled every ${SIGN_IN_POLL_MS} ms for the window (${polls} polls)`);
  ok(never.sent.filter((s) => s.url === OP_PATH).length === 1, "no retry when the sign-in never finished");
  const failed = scripted((url) => (url === OP_PATH ? json({ success: false, error: original }) : url === SIGN_IN_PATH ? json({}) : json({ configured: true, signedIn: false, pending: false, failed: true, network: false, heartbeatMs: 60000 })));
  const f = await failed.client.executeAsync(OP);
  ok(JSON.stringify(f.error) === JSON.stringify(original) && failed.sent.filter((s) => s.url === SESSION_PATH).length === 1, "a failed sign-in returns the original failure at once");
  ok(moves.length === 0, "a sign-in episode never navigates");
}

/* ---------- getClient against the program, globals read at each call ---------- */
{
  const tokens = createFakeTokens({ signedIn: false, completeAfterMs: 0 });
  const server = await startTestServer({ repo: REPO, distDir: sampleDist(), tokens });
  const port = server.program.port;
  const client = getClient({ any: "data sources" });
  ok(getClient(null) === client, "one client for every connector");
  asPage(port, null);
  const before = await client.executeAsync(OP);
  ok(before.error?.code === "sessionEnded", "with no session stored: sessionEnded");
  asPage(port, await openSession(port, server.program.issueLaunchCode()));
  const after = await client.executeAsync(OP);
  ok(after.success && (after.data as { id?: string }).id === ELENA.id, "the window's session reaches the program; the sign-in episode ran and the call returned the Manager");
  ok(tokens.signIns === 1, "one sign-in began");
  asPage(port, "Z".repeat(43));
  ok((await client.executeAsync(OP)).error?.code === "sessionEnded", "a session the program doesn't know: sessionEnded");
  await server.program.stop();
  asPage(port, "Z".repeat(43));
  ok((await client.executeAsync(OP)).error?.code === "programStopped", "a stopped program: programStopped");
  ok(moves.length === 0, "nothing navigated");
}

console.log(`local-shim: ${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
