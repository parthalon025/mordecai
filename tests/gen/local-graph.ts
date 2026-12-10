// The real Graph Adapter (local/src/graph.ts) over a fake fetch: the pinned host per cloud, the bearer only on that
// host, nextLink and redirect rules, throttling, the 401 refresh, timeouts, error reduction and network failures; then
// the op layer's status rule and the program log, which never holds a token, a launch code or a parameter value
// (docs/specs/local-route.md, sections 3 and 12).
import fs from "node:fs";
import path from "node:path";
import { createGraph, GraphRefused, GRAPH_HOSTS, MAX_RETRY_AFTER_S, reducedError, relativeUrl, seg, type GraphPort } from "../../local/src/graph.ts";
import { dispatch } from "../../local/src/ops/index.ts";
import { failureMessage, type OpContext } from "../../local/src/ops/handler.ts";
import { NetworkUnreachable, SignInRequired } from "../../local/src/tokens.ts";
import type { OpResponse } from "../../local/src/wire.ts";
import { createFakeGraph, DOWNLOAD_HOST, ELENA, FAKE_HOST, PRIYA } from "../local/fake-graph.ts";
import { createFakeTokens } from "../local/fake-tokens.ts";
import { appFiles, sampleDist, startTestServer } from "../local/start-test-server.ts";
import { op, openWindow } from "../local/session.ts";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const rejects = async (p: Promise<unknown>, test: (e: unknown) => boolean, what: string) => {
  try { await p; ok(false, `${what} (no error)`); } catch (e) { ok(test(e), `${what} (${e instanceof Error ? e.name : String(e)})`); }
};
const REPO = path.resolve(process.cwd(), "../..");
const quietLog = { write() {} };
const ctxOf = (graph: GraphPort): OpContext => ({ graph, meId: async () => ELENA.id, fullProfiles: false, log: quietLog });

/* ---------- Host per cloud, path rules ---------- */
{
  for (const cloud of ["global", "usgov", "usgov-dod"] as const) {
    const seen: string[] = [];
    const graph = createGraph({ cloud, tokens: { token: async () => "test-token" }, sleep: async () => {}, fetch: (async (u: string) => { seen.push(String(u)); return new Response("{}", { status: 200 }); }) as typeof fetch });
    await graph.request({ method: "GET", path: "/me", query: { $select: "id" }, expect: "json" });
    ok(seen[0] === `${GRAPH_HOSTS[cloud]}/v1.0/me?$select=id`, `${cloud} pins its host (${seen[0]})`);
  }
  ok(GRAPH_HOSTS.global === FAKE_HOST, "the fake Graph answers the global host");
  for (const bad of ["", ".", ".."]) {
    let thrown = false;
    try { seg(bad); } catch (e) { thrown = e instanceof GraphRefused; }
    ok(thrown, `seg refuses "${bad}"`);
  }
  ok(seg("a b/c") === "a%20b%2Fc", "seg encodes one segment");
  for (const bad of ["me", "/me/../users", "/me//x", "/me?x=1", "/me#x", "/me\\x", "/me x", "/me\nx"]) {
    let thrown = false;
    try { relativeUrl(bad); } catch (e) { thrown = e instanceof GraphRefused; }
    ok(thrown, `path ${JSON.stringify(bad)} refused`);
  }
  let badKey = false;
  try { relativeUrl("/me", { "a&b": "1" }); } catch (e) { badKey = e instanceof GraphRefused; }
  ok(badKey, "a query key outside the allowed characters is refused");
  ok(relativeUrl("/users", { $filter: "startswith(displayName,'a&b')" }) === "/users?$filter=startswith(displayName%2C'a%26b')", "query values are encoded");
}

/* ---------- Bearer only on the pinned host; redirects ---------- */
{
  const fake = createFakeGraph({ files: { "/F/a.json": '{"n":1}' } });
  const tokens = createFakeTokens();
  const graph = createGraph({ cloud: "global", tokens, fetch: fake.fetch, sleep: async () => {} });
  const res = await graph.request({ method: "GET", path: "/me/drive/root:/F/a.json:/content", expect: "bytes" });
  ok(res.status === 200 && new TextDecoder().decode(res.bytes) === '{"n":1}', "the download redirect is followed");
  const [first, second] = fake.log;
  ok(first?.host === FAKE_HOST && first.auth, "the Graph request carries the bearer");
  ok(second?.host === DOWNLOAD_HOST && !second.auth, "the redirect follow-up has no Authorization");
  ok(fake.log.every((e) => e.auth === (e.host === FAKE_HOST)), "a bearer only ever goes to the pinned host");

  const sent: { url: string; auth: string | null }[] = [];
  const redirecting = (status: number, location: string) => createGraph({
    cloud: "global", tokens, sleep: async () => {},
    fetch: (async (u: string, init: RequestInit = {}) => {
      sent.push({ url: String(u), auth: new Headers(init.headers).get("authorization") });
      return String(u).startsWith(FAKE_HOST) ? new Response(null, { status, headers: { location } }) : new Response("ok", { status: 200 });
    }) as typeof fetch,
  });
  await rejects(redirecting(302, "http://download.files.example.invalid/x").request({ method: "GET", path: "/me", expect: "bytes" }), (e) => e instanceof GraphRefused, "a redirect to http: is refused");
  await rejects(redirecting(301, "https://download.files.example.invalid/x").request({ method: "GET", path: "/me", expect: "bytes" }), (e) => e instanceof GraphRefused, "a 301 is not followed");
  await rejects(redirecting(302, "not a url").request({ method: "GET", path: "/me", expect: "bytes" }), (e) => e instanceof GraphRefused, "a redirect with no address is refused");
  ok(sent.every((s) => s.url.startsWith(FAKE_HOST)), "a refused redirect is never requested");
  sent.length = 0;
  const followed = await redirecting(307, "https://download.files.example.invalid/x").request({ method: "GET", path: "/me", expect: "bytes" });
  ok(followed.status === 200 && sent.length === 2 && sent[1]!.auth === null, "a 307 to https: is followed once without Authorization");

  await rejects(graph.request({ method: "GET", nextLink: "https://evil.example/v1.0/me", expect: "json" }), (e) => e instanceof GraphRefused, "a nextLink on another host is refused");
  await rejects(graph.request({ method: "GET", nextLink: `${FAKE_HOST}.evil.example/v1.0/me`, expect: "json" }), (e) => e instanceof GraphRefused, "a nextLink that only starts like the host is refused");
  await rejects(graph.request({ method: "GET", nextLink: `${FAKE_HOST}/beta/me`, expect: "json" }), (e) => e instanceof GraphRefused, "a nextLink outside /v1.0/ is refused");
  const before = fake.log.length;
  const next = await graph.request({ method: "GET", nextLink: `${FAKE_HOST}/v1.0/me`, expect: "json" });
  ok(next.status === 200 && fake.log.length === before + 1, "a nextLink on the pinned host is followed");

  const headersSeen: (string | null)[] = [];
  const spy = createGraph({ cloud: "global", tokens, sleep: async () => {}, fetch: (async (_u: string, init: RequestInit = {}) => { headersSeen.push(new Headers(init.headers).get("authorization")); return new Response("{}", { status: 200 }); }) as typeof fetch });
  await spy.request({ method: "GET", path: "/me", headers: { Authorization: "Bearer someone-else", Host: "evil.example" }, expect: "json" });
  ok(headersSeen[0] === "Bearer test-token", "a handler cannot set Authorization");
}

/* ---------- Throttling, 401 refresh, status kept ---------- */
{
  const fake = createFakeGraph();
  const tokens = createFakeTokens();
  const timer = { waits: [] as number[], sleep(ms: number) { this.waits.push(ms); return Promise.resolve(); } };
  const graph = createGraph({ cloud: "global", tokens, fetch: fake.fetch, sleep: timer.sleep.bind(timer) });

  fake.failures.push({ match: /^GET \/v1\.0\/me/, status: 429, times: 1, headers: { "retry-after": "2" } });
  const once = await graph.request({ method: "GET", path: "/me", expect: "json" });
  ok(once.status === 200 && timer.waits.join() === "2000", `429 with Retry-After 2 waits 2 s and retries (${timer.waits})`);

  fake.failures.length = 0; timer.waits.length = 0; fake.log.length = 0;
  fake.failures.push({ match: /^GET \/v1\.0\/me/, status: 503, headers: { "retry-after": "1" } });
  const stuck = await graph.request({ method: "GET", path: "/me", expect: "json" });
  ok(stuck.status === 503 && fake.log.length === 3 && timer.waits.length === 2, `a final 503 after two retries answers 503 (${fake.log.length} requests)`);

  fake.failures.length = 0; timer.waits.length = 0; fake.log.length = 0;
  fake.failures.push({ match: /^GET \/v1\.0\/me/, status: 429, headers: { "retry-after": String(MAX_RETRY_AFTER_S + 1) } });
  const long = await graph.request({ method: "GET", path: "/me", expect: "json" });
  ok(long.status === 429 && fake.log.length === 1 && timer.waits.length === 0, "a Retry-After over 30 s is not waited out");
  const via = await dispatch({ tableName: "office365users", operationName: "MyProfile_V2", parameters: {} }, ctxOf(graph));
  ok(via.error?.status === 429 && via.error.code === "graphError", "the op answers a final 429 with status 429");

  fake.failures.length = 0; fake.log.length = 0;
  fake.failures.push({ match: /^GET \/v1\.0\/me/, status: 401, times: 1 });
  const refreshed = await graph.request({ method: "GET", path: "/me", expect: "json" });
  ok(refreshed.status === 200 && tokens.forced === 1, "one 401 is retried with a forced refresh");
  fake.failures.length = 0;
  fake.failures.push({ match: /^GET \/v1\.0\/me/, status: 401 });
  await rejects(graph.request({ method: "GET", path: "/me", expect: "json" }), (e) => e instanceof SignInRequired, "a second 401 is SignInRequired");
  ok(tokens.forced === 2, "only one forced refresh per request");
  const signIn = await dispatch({ tableName: "office365users", operationName: "MyProfile_V2" }, ctxOf(graph));
  ok(signIn.error?.status === 401 && signIn.error.code === "signInRequired", "the op answers 401 signInRequired");

  for (const status of [404, 500, 403, 409]) {
    fake.failures.length = 0;
    fake.failures.push({ match: /^GET \/v1\.0\/me/, status });
    const r = await dispatch({ tableName: "office365users", operationName: "MyProfile_V2" }, ctxOf(graph));
    ok(r.success === false && r.error?.status === status && r.error.code === "graphError" && r.error.message === failureMessage(status), `an unmapped ${status} keeps its status with a fixed sentence`);
    ok(!JSON.stringify(r).includes("SECRET-GRAPH-MESSAGE"), `Graph's own ${status} message never reaches the page`);
  }
  ok(!/not found/i.test([400, 401, 403, 409, 429, 500, 503].map(failureMessage).join(" ")), "only 404's sentence says not found");
  ok(/not found/i.test(failureMessage(404)), "404's sentence says not found (src/lib/drive.ts isNotFound)");
}

/* ---------- Error reduction, timeout, network failure ---------- */
{
  ok(JSON.stringify(reducedError('{"error":{"code":"itemNotFound","message":"m"}}')) === '{"error":{"code":"itemNotFound","message":"m"}}', "an error body keeps code and message");
  ok(reducedError('{"error":{"code":"bad code!","message":5}}').error.code === "" && reducedError('{"error":{"code":"x","message":5}}').error.message === "", "an odd code or message is dropped");
  ok(reducedError("<html>").error.code === "" && reducedError("x".repeat(10)).error.message === "", "a body that is not JSON keeps nothing");
  ok(reducedError(JSON.stringify({ error: { code: "c", message: "m".repeat(900) } })).error.message.length === 500, "a long message is cut to 500 characters");

  const hanging = createGraph({
    cloud: "global", tokens: { token: async () => "test-token" }, sleep: async () => {}, timeoutMs: 30,
    fetch: ((_u: string, init: RequestInit = {}) => new Promise((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(init.signal!.reason)))) as typeof fetch,
  });
  const awake = setInterval(() => {}, 1000); // AbortSignal.timeout's timer does not hold the process open; the program's server does
  const timedOut = await hanging.request({ method: "GET", path: "/me", expect: "json" });
  clearInterval(awake);
  ok(timedOut.status === 504, `a request past the timeout answers 504 (${timedOut.status})`);

  const down = createGraph({ cloud: "global", tokens: { token: async () => "test-token" }, sleep: async () => {}, fetch: (async () => { throw new TypeError("fetch failed"); }) as typeof fetch });
  await rejects(down.request({ method: "GET", path: "/me", expect: "json" }), (e) => e instanceof NetworkUnreachable, "a fetch rejection is NetworkUnreachable");
  const r = await dispatch({ tableName: "office365users", operationName: "MyProfile_V2" }, ctxOf(down));
  ok(r.error?.status === 503 && r.error.code === "networkUnreachable", "the op answers 503 networkUnreachable");

  const refused = await dispatch({ tableName: "office365users", operationName: "MyProfile_V2" }, ctxOf({ request: async () => { throw new GraphRefused("path"); } }));
  ok(refused.error?.status === 500 && refused.error.code === "graphError", "a refused request (a program bug) answers 500 graphError");
}

/* ---------- The program log holds no token, launch code or parameter value ---------- */
{
  process.env.MORDECAI_LOCAL_TEST = "1";
  const server = await startTestServer({ repo: REPO, distDir: sampleDist(), graph: createFakeGraph({ files: appFiles(REPO) }) });
  const port = server.program.port;
  const code = server.program.issueLaunchCode();
  const window = await openWindow(port, code);
  const secret = window.secret;
  const values = ["/Team Strengths Tracker/roster.json", "Priya", PRIYA.id, "secret-term-o'brien"];
  const answers: OpResponse[] = [
    await op(port, window, "office365users", "MyProfile_V2", { $select: "id,displayName" }),
    await op(port, window, "onedriveforbusiness", "GetFileContentByPath", { path: values[0] }),
    await op(port, window, "office365users", "SearchUserV2", { searchTerm: values[1], top: 5, isSearchTermRequired: true }),
    await op(port, window, "office365users", "Manager_V2", { id: values[2] }),
    await op(port, window, "office365users", "SearchUserV2", { searchTerm: values[3], top: 5 }),
    await op(port, window, "onedriveforbusiness", "GetFileContentByPath", { path: "/Missing/nothing.json" }),
    await op(port, window, "office365users", "UserPhoto_V2", { id: "../../me" }),
  ];
  ok(answers[0]!.success && answers[1]!.success && answers[2]!.success && answers[3]!.success, "the ops answered");
  server.graph.failures.push({ match: /./, status: 500 });
  await op(port, window, "office365users", "MyProfile_V2", {});
  await server.program.stop();
  const log = fs.readFileSync(path.join(server.dir, "program.log"), "utf8");
  ok(log.includes('"event":"op"') && log.includes("office365users.SearchUserV2"), "the log records operations by name");
  for (const [what, value] of [["test-token", "test-token"], ["the launch code", code], ["the session secret", secret], ["Graph's message", "SECRET-GRAPH-MESSAGE"], ["the download address", "SECRET-DOWNLOAD-TOKEN"], ["a person's name", "Elena"], ["a mail address", "contoso.example"], ...values.map((v) => ["a parameter value", v])] as const) {
    ok(!log.includes(value), `program.log never holds ${what} (${value.slice(0, 12)}…)`);
  }
  for (const line of log.trim().split("\n")) {
    const keys = Object.keys(JSON.parse(line) as object);
    ok(keys.every((k) => ["time", "event", "op", "status", "code", "ms"].includes(k)), `log line has only allowlisted fields (${keys})`);
  }
}

console.log(`local-graph: ${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
