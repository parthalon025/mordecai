// The page transport (src/lib/local-route/transport.ts, docs/specs/local-route.md section 18): the one page-side
// Module that carries every call to the program. On a scripted fetch and a fake clock: the request and its envelope,
// the failures it makes itself (each message the connector-error Module's sentence), one sign-in episode shared by
// concurrent calls, the account fence, and no navigation ever.
import path from "node:path";
import { connectorErrorMessage, routeFailure, routeFailureMessage } from "@/lib/connector-error";
import { createTransport, pageTransport } from "@/lib/local-route/transport";
import { productName } from "@/lib/skin";
import { OP_PATH, SESSION_HEADER, SESSION_PATH, SIGN_IN_PATH, SIGN_IN_POLL_MS, SIGN_IN_WINDOW_MS, type OpResponse } from "../../local/src/wire.ts";
import { createFakeGraph, type FakeGraph } from "../local/fake-graph.ts";
import { createFakeTokens } from "../local/fake-tokens.ts";
import { PROBE_CALLS } from "../local/probe-calls.ts";
import { asPage, openWindow } from "../local/session.ts";
import { sampleDist, startTestServer } from "../local/start-test-server.ts";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

// Any navigation would land here.
const moves: string[] = [];
Object.assign(globalThis, { location: { replace: (u: string) => moves.push(`replace ${u}`), assign: (u: string) => moves.push(`assign ${u}`), reload: () => moves.push("reload") } });

const SECRET = "S".repeat(43);
const CALL = { tableName: "probe", operationName: "read", parameters: { path: "/a/b.json" } };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const said = (code: string) => routeFailureMessage(routeFailure({ code })!);

/** A transport over a scripted fetch, on a clock that moves only when it sleeps. */
function scripted(answer: (url: string, init: RequestInit) => Response | Promise<Response>, window: { secret?: string | null; account?: number | null } = {}) {
  const sent: { url: string; init: RequestInit; at: number }[] = [];
  let clock = 0;
  const transport = createTransport({
    fetch: (async (u: string, init: RequestInit = {}) => { sent.push({ url: String(u), init, at: clock }); return answer(String(u), init); }) as typeof fetch,
    secret: () => (window.secret === undefined ? SECRET : window.secret),
    account: () => (window.account === undefined ? 0 : window.account),
    sleep: async (ms) => { clock += ms; },
    now: () => clock,
  });
  return { transport, sent, clock: () => clock };
}

/* ---------- The request and its envelope ---------- */
{
  const { transport, sent } = scripted(() => json({ success: true, data: { text: "x" } }), { account: 3 });
  const r: OpResponse = await transport.send(CALL);
  ok(r.success && (r.data as { text: string }).text === "x", "the program's result passes through");
  const { url, init } = sent[0]!;
  const headers = new Headers(init.headers);
  ok(sent.length === 1 && url === OP_PATH && init.method === "POST" && init.credentials === "same-origin", "one POST to the operation endpoint, same-origin");
  ok(headers.get("content-type") === "application/json" && headers.get(SESSION_HEADER) === SECRET, "JSON, with the session secret as a header");
  ok(init.body === JSON.stringify({ tableName: "probe", operationName: "read", parameters: { path: "/a/b.json" }, account: 3 }), `the envelope is the call and the account counter the window last saw (${String(init.body)})`);
}

/* ---------- Failures the transport makes, each with the connector-error Module's sentence ---------- */
{
  const noSecret = scripted(() => json({ success: true }), { secret: null });
  const r = await noSecret.transport.send(CALL);
  ok(!r.success && r.error?.status === 401 && r.error.code === "sessionEnded" && r.error.message === said("sessionEnded") && noSecret.sent.length === 0, "no secret: session ended, with no request");
  const noCounter = scripted(() => json({ success: true }), { account: null });
  const c = await noCounter.transport.send(CALL);
  ok(c.error?.code === "sessionEnded" && noCounter.sent.length === 0, "no account counter (boot never started the app): session ended, with no request");
  const ended = await scripted(() => new Response("401", { status: 401 })).transport.send(CALL);
  ok(ended.error?.status === 401 && ended.error.code === "sessionEnded" && ended.error.message === said("sessionEnded"), "a session the program doesn't know (HTTP 401): session ended");
  const down = await scripted(() => { throw new TypeError("Failed to fetch"); }).transport.send(CALL);
  ok(down.error?.status === 503 && down.error.code === "programStopped" && down.error.message === said("programStopped"), "a failed connection: program stopped");
  const garbled = await scripted(() => new Response("<html>", { status: 200 })).transport.send(CALL);
  ok(garbled.error?.code === "programStopped", "an answer that is not the program's JSON: program stopped");
  const guarded = await scripted(() => new Response("415", { status: 415 })).transport.send(CALL);
  ok(!guarded.success && guarded.error?.status === 415 && guarded.error.message === said("badParameter"), "a request a guard refuses fails with its status, without throwing");
  const failure = { status: 404, code: "graphError", message: "The item was not found in Microsoft 365." };
  const passed = await scripted(() => json({ success: false, error: failure })).transport.send(CALL);
  ok(!passed.success && JSON.stringify(passed.error) === JSON.stringify(failure), "a failure the program answers passes through as it came");
  ok(moves.length === 0, "no failure navigates or reloads");
}

/* ---------- One sign-in episode for concurrent calls, on the fake clock ---------- */
const NEEDS_SIGN_IN = { success: false, error: { status: 401, code: "signInRequired", message: "Your Microsoft 365 sign-in has ended." } };
const state = (over: { signedIn?: boolean; failed?: boolean } = {}) => json({ configured: true, signedIn: over.signedIn ?? false, pending: !over.signedIn && !over.failed, failed: over.failed ?? false, network: false, heartbeatMs: 60_000, account: 0 });
{
  let signedIn = false;
  let checksMade = 0;
  const { transport, sent } = scripted((url) => {
    if (url === OP_PATH) return json(signedIn ? { success: true, data: { done: 1 } } : NEEDS_SIGN_IN);
    if (url === SIGN_IN_PATH) return json({});
    checksMade++;
    if (checksMade === 3) signedIn = true;
    return state({ signedIn });
  });
  const results = await Promise.all([transport.send(CALL), transport.send(CALL), transport.send({ ...CALL, operationName: "other" })]);
  const signIns = sent.filter((s) => s.url === SIGN_IN_PATH);
  const sessionChecks = sent.filter((s) => s.url === SESSION_PATH);
  ok(results.every((r) => r.success), "every call finishes once the sign-in does");
  ok(signIns.length === 1 && signIns[0]!.init.method === "POST" && new Headers(signIns[0]!.init.headers).get(SESSION_HEADER) === SECRET, `one sign-in post for three concurrent calls (${signIns.length})`);
  ok(sessionChecks.map((s) => s.at).join() === "1000,2000,3000", `the session is checked every second until it is signed in (${sessionChecks.map((s) => s.at)})`);
  ok(sessionChecks.every((s) => new Headers(s.init.headers).get(SESSION_HEADER) === SECRET), "each check carries the session secret");
  ok(sent.filter((s) => s.url === OP_PATH).length === 6, "each call is retried once");
}
{
  const never = scripted((url) => (url === OP_PATH ? json(NEEDS_SIGN_IN) : url === SIGN_IN_PATH ? json({}) : state()));
  const r = await never.transport.send(CALL);
  const at = never.sent.filter((s) => s.url === SESSION_PATH).map((s) => s.at);
  ok(!r.success && JSON.stringify(r.error) === JSON.stringify(NEEDS_SIGN_IN.error), "when the window runs out, the original failure comes back");
  ok(at.length === SIGN_IN_WINDOW_MS / SIGN_IN_POLL_MS && at[0] === SIGN_IN_POLL_MS && at.every((t, i) => i === 0 || t - at[i - 1]! === SIGN_IN_POLL_MS), `checked every ${SIGN_IN_POLL_MS} ms (${at.length} checks)`);
  ok(at[at.length - 1] === SIGN_IN_WINDOW_MS && never.clock() === SIGN_IN_WINDOW_MS, `for exactly the 5-minute window (last check at ${at[at.length - 1]} ms)`);
  ok(never.sent.filter((s) => s.url === OP_PATH).length === 1, "and no retry, since the sign-in never finished");
  const failed = scripted((url) => (url === OP_PATH ? json(NEEDS_SIGN_IN) : url === SIGN_IN_PATH ? json({}) : state({ failed: true })));
  const f = await failed.transport.send(CALL);
  ok(JSON.stringify(f.error) === JSON.stringify(NEEDS_SIGN_IN.error) && failed.sent.filter((s) => s.url === SESSION_PATH).length === 1, "a sign-in that failed returns the original failure at once");
  const twice = scripted((url) => (url === OP_PATH ? json(NEEDS_SIGN_IN) : url === SIGN_IN_PATH ? json({}) : state({ signedIn: true })));
  const t = await twice.transport.send(CALL);
  ok(t.error?.code === "signInRequired" && twice.sent.filter((s) => s.url === OP_PATH).length === 2 && twice.sent.filter((s) => s.url === SIGN_IN_PATH).length === 1, "a retry that still needs a sign-in is not retried again");
  ok(moves.length === 0, "a sign-in episode never navigates");
}

/* ---------- Not approved: the program's wire code passes through as its own kind ---------- */
const NOT_APPROVED = { success: false, error: { status: 403, code: "notApproved", message: "Your organization hasn't approved this app yet." } };
{
  const { transport, sent } = scripted((url) => (url === OP_PATH ? json(NOT_APPROVED) : json({})));
  const r = await transport.send(CALL);
  ok(!r.success && JSON.stringify(r.error) === JSON.stringify(NOT_APPROVED.error), "the program's notApproved answer passes through as it came");
  ok(routeFailure(r.error) === "notApproved", `the app reads it as its own kind (${routeFailure(r.error)})`);
  ok(connectorErrorMessage(r.error, "OneDrive") === routeFailureMessage("notApproved") && /approv/i.test(said("notApproved")), `the page shows the not-approved sentence (${said("notApproved")})`);
  ok(sent.length === 1 && sent[0]!.url === OP_PATH, "with no sign-in started: asking again will not help");
}
{
  // Consent required appears while a sign-in is under way: the episode stops at its first check, instead of waiting out five minutes.
  let notApproved = false;
  const { transport, sent, clock } = scripted((url) => {
    if (url === SIGN_IN_PATH) return json({});
    if (url === SESSION_PATH) {
      notApproved = true;
      return json({ configured: true, signedIn: false, pending: false, failed: false, network: false, notApproved: true, approvalLink: "https://login.example/x", heartbeatMs: 60_000, account: 0 });
    }
    return json(notApproved ? NOT_APPROVED : NEEDS_SIGN_IN);
  });
  const r = await transport.send(CALL);
  ok(r.error?.code === "notApproved" && routeFailure(r.error) === "notApproved", `a sign-in that finds the organization has not approved ends with the notApproved kind (${r.error?.code})`);
  ok(sent.filter((s) => s.url === SESSION_PATH).length === 1 && clock() === SIGN_IN_POLL_MS, `after one check, not the 5-minute window (${clock()} ms)`);
  ok(sent.filter((s) => s.url === OP_PATH).length === 2 && moves.length === 0, "the call is asked once more, and nothing navigates");
}

/* ---------- The account fence: once the program refuses the window's counter, the window refuses every call ---------- */
const FENCED = { success: false, error: { status: 401, code: "accountChanged", message: "The work account signed in on this computer changed." } };
{
  const sentence = said("accountChanged");
  ok(/^.+ since this window opened\. Open it again from the Mordecai icon\.$/.test(sentence) && sentence.includes(productName()), `the fence's sentence says to open the app again from its icon (${sentence})`);
  ok(sentence !== said("programStopped") && sentence !== said("signInRequired"), "and is its own, not the stopped or sign-in sentence");

  let opened = { secret: SECRET, account: 4 };
  const window = { get secret() { return opened.secret; }, get account() { return opened.account; } };
  const { transport, sent } = scripted((url) => (url === OP_PATH ? json(FENCED) : json({})), window);
  const first = await transport.send(CALL);
  ok(!first.success && first.error?.status === 401 && first.error.code === "accountChanged" && first.error.message === sentence, `the program's refusal reaches the caller with the fence's sentence (${first.error?.message})`);
  const later = await Promise.all([transport.send(CALL), transport.send({ ...CALL, operationName: "other" })]);
  ok(later.every((r) => JSON.stringify(r) === JSON.stringify(first)), "every later call gets the same refusal");
  ok(sent.length === 1, `and makes no request: the window refuses it itself (${sent.length} sent)`);
  ok(moves.length === 0, "the fence never navigates or reloads");
  opened = { secret: "T".repeat(43), account: 5 };
  await transport.send(CALL);
  ok(sent.length === 2, "the fence holds the window as boot opened it: another session and counter (a window opened again) sends");
}
{
  // A different account finishes the sign-in an episode started: the retry is refused, and so is every call after it.
  const { transport, sent } = scripted((url) => {
    if (url === OP_PATH) return json(sent.some((s) => s.url === SESSION_PATH) ? FENCED : NEEDS_SIGN_IN);
    return url === SIGN_IN_PATH ? json({}) : state({ signedIn: true });
  });
  const r = await transport.send(CALL);
  ok(r.error?.code === "accountChanged" && sent.filter((s) => s.url === OP_PATH).length === 2, "a retry after another account signed in is refused by the fence");
  await transport.send(CALL);
  ok(sent.filter((s) => s.url === OP_PATH).length === 2, "and the window sends nothing more");
}

/* ---------- Over the program, the fake Graph and fake tokens: the window's own transport ---------- */
process.env.MORDECAI_LOCAL_TEST = "1";
const REPO = path.resolve(process.cwd(), "../..");
// Typed calls that read and write a OneDrive file: the test-only ones of tests/local/probe-calls.ts, which the test
// entry hands the program while its own table is empty.
const READ = { tableName: "probe", operationName: "read", parameters: { path: "/Party/notes.json" } };
const save = (text: string) => ({ tableName: "probe", operationName: "save", parameters: { path: "/Party/notes.json", text } });
const fileText = (g: FakeGraph) => new TextDecoder().decode(g.files.get("/Party/notes.json")!.content);
const serve = (tokens = createFakeTokens()) => startTestServer({ repo: REPO, distDir: sampleDist(), calls: PROBE_CALLS, tokens, graph: createFakeGraph({ files: { "/Party/notes.json": "Elena's notes" } }) });

{
  // After a second fake account signs in, a call from the first account's window is refused before any request reaches the fake Graph.
  const server = await serve();
  const port = server.program.port;
  const first = await openWindow(port, server.program.issueLaunchCode());
  asPage(port, first);
  const read = await pageTransport.send(READ);
  ok(read.success && (read.data as { text: string }).text === "Elena's notes", "the first account's window reads through the page transport");
  server.tokens.signInAs("avery");
  const requests = server.graph.log.length;
  const refused = await pageTransport.send(save("written into Avery's OneDrive"));
  ok(!refused.success && refused.error?.code === "accountChanged", `after a second account signs in, the first window's call is refused (${refused.error?.code})`);
  ok(server.graph.log.length === requests && fileText(server.graph) === "Elena's notes", `before any request reaches the fake Graph (${server.graph.log.length - requests} reached it)`);
  ok(refused.error?.message === said("accountChanged") && /Open it again from the Mordecai icon\.$/.test(refused.error.message), "the window says to open the app again from its icon");
  const after = await pageTransport.send(READ);
  ok(after.error?.code === "accountChanged" && server.graph.log.length === requests, "and every later call from that window is refused too");

  const second = await openWindow(port, server.program.issueLaunchCode());
  ok(second.account !== first.account, `a window opened again from the icon carries the new account counter (${first.account} then ${second.account})`);
  asPage(port, second);
  const fresh = await pageTransport.send(READ);
  ok(fresh.success && server.graph.log.length > requests, "and its calls reach Microsoft 365 for the account now signed in");

  await server.tokens.signOut();
  const out = server.graph.log.length;
  const signedOut = await pageTransport.send(READ);
  ok(signedOut.error?.code === "accountChanged" && server.graph.log.length === out, "a sign-out fences every window open at the time, with no request");
  await server.program.stop();
}

{
  // The sign-in ends in the middle of a change (it expired, or a policy changed); the Manager signs in again in place.
  const server = await serve(createFakeTokens({ completeAfterMs: 0 }));
  const port = server.program.port;
  const window = await openWindow(port, server.program.issueLaunchCode());
  asPage(port, window);
  server.tokens.signedIn = false;
  const saved = await pageTransport.send(save("Elena's notes, edited"));
  ok(saved.success && (saved.data as { saved: boolean }).saved === true, `signing in again in place finishes the call that was in flight (${saved.error?.code ?? "done"})`);
  ok(server.tokens.signIns === 1 && server.tokens.signedIn, "one sign-in began, in place");
  ok(fileText(server.graph) === "Elena's notes, edited" && server.graph.log.filter((e) => e.method === "PUT").length === 1, "the change is saved, once");
  ok(moves.length === 0, "and the page stayed: nothing navigated or reloaded");
  const next = await pageTransport.send(READ);
  ok(next.success && (await openWindow(port, server.program.issueLaunchCode())).account === window.account, "the same account signing in again leaves the counter and the window as they were");
  await server.program.stop();
}

{
  // The organization has not approved Mordecai: the fake token port answers consent required, and no request reaches the fake Graph.
  const server = await serve();
  const port = server.program.port;
  const window = await openWindow(port, server.program.issueLaunchCode());
  asPage(port, window);
  ok((await pageTransport.send(READ)).success, "approved: a call reads through the page transport");
  server.tokens.consentRequired = true;
  const requests = server.graph.log.length;
  const refused = await pageTransport.send(READ);
  ok(!refused.success && refused.error?.status === 403 && refused.error.code === "notApproved" && routeFailure(refused.error) === "notApproved", `over the program, a call answers the notApproved kind (${refused.error?.code})`);
  ok(connectorErrorMessage(refused.error, "OneDrive") === said("notApproved") && server.graph.log.length === requests, "with the not-approved sentence, and no request reaches the fake Graph");
  ok(server.tokens.signIns === 0, "and no sign-in began");
  await server.program.stop();
}

{
  // A Graph status no handler maps keeps its status and reaches the page as the route code graphError, which reads as its class's fixed sentence, never Graph's own text.
  const server = await serve();
  const port = server.program.port;
  const window = await openWindow(port, server.program.issueLaunchCode());
  asPage(port, window);
  const sentences = new Set<string>();
  for (const status of [403, 404, 409, 412, 410, 500, 503]) {
    server.graph.failures.length = 0;
    server.graph.failures.push({ match: /./, status, times: 1 });
    const r = await pageTransport.send(READ);
    const sentence = connectorErrorMessage(r.error, "OneDrive");
    sentences.add(sentence);
    ok(!r.success && r.error?.status === status && r.error.code === "graphError" && routeFailure(r.error) === null, `a ${status} keeps its status and reaches the page as graphError (${r.error?.status} ${r.error?.code})`);
    ok(!sentence.includes("SECRET-GRAPH-MESSAGE") && /not found/i.test(sentence) === (status === 404), `its sentence never carries Graph's text, and says "not found" only for 404 (${sentence})`);
  }
  ok(sentences.size > 3, `each class of status has its own fixed sentence (${sentences.size} kinds)`);
  await server.program.stop();
}

ok(moves.length === 0, `nothing navigated or reloaded (${moves.join(", ")})`);
console.log(`local-transport: ${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
