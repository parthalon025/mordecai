// The real Graph Adapter (local/src/graph.ts) over a fake fetch: the pinned host per cloud, the bearer only on that
// host, nextLink and redirect rules, the one retry rule (throttling, the server's wait, a write not safe to repeat,
// a conditional write among them; that every call states whether repeating it is safe is tests/local/graph-types.ts),
// the batch call and throttling inside it, the 401 refresh, timeouts, error reduction and network failures; then the
// op layer's status rule and the program log, which never holds a token, a launch code or a parameter value
// (docs/specs/local-route.md, sections 3, 12 and 17).
import fs from "node:fs";
import path from "node:path";
import { createGraph, GraphRefused, GRAPH_HOSTS, MAX_RETRY_AFTER_S, reducedError, relativeUrl, seg, type GraphPort } from "../../local/src/graph.ts";
import { dispatch } from "../../local/src/ops/index.ts";
import { failureMessage, type OpContext } from "../../local/src/ops/handler.ts";
import { NetworkUnreachable, SignInRequired } from "../../local/src/tokens.ts";
import type { OpResponse } from "../../local/src/wire.ts";
import { AVERY, createFakeGraph, DOWNLOAD_HOST, ELENA, FAKE_HOST, MARCUS, PRIYA } from "../local/fake-graph.ts";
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
/** A fetch for the retry cases: logs each request (method, path, JSON body) and answers it with `answer`. */
function scriptedFetch(answer: (req: { method: string; path: string; body: unknown }) => Response) {
  const log: { method: string; path: string; body: unknown }[] = [];
  const scripted = (async (u: string, init: RequestInit = {}) => {
    const req = { method: init.method ?? "GET", path: new URL(String(u)).pathname, body: typeof init.body === "string" ? JSON.parse(init.body) : undefined };
    log.push(req);
    return answer(req);
  }) as typeof fetch;
  return { fetch: scripted, log };
}
/** A sleep that only records how long it was asked to wait. */
const newTimer = () => {
  const waits: number[] = [];
  return { waits, sleep: async (ms: number) => { waits.push(ms); } };
};
const testTokens = { token: async () => "test-token" };
interface SubRequest { id: string; method: string; url: string; body?: unknown }
/**
 * A $batch answer: each sub-request gets `sub(it, round)` (round 1 is the first POST), and the answers come back in
 * reverse order, as Graph may send them.
 */
function batchAnswer(sub: (it: SubRequest, round: number) => { status: number; headers?: Record<string, string>; body?: unknown }) {
  let round = 0;
  return scriptedFetch((req) => {
    round++;
    const asked = (req.body as { requests: SubRequest[] }).requests;
    return Response.json({ responses: asked.map((it) => ({ id: it.id, ...sub(it, round) })).reverse() });
  });
}
const batchOf = (log: { body: unknown }[], n: number) => (log[n]?.body as { requests?: SubRequest[] } | undefined)?.requests ?? [];
const personId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
/** Which invented people (by number) a $batch POST asked about. */
const who = (log: { body: unknown }[], n: number) => batchOf(log, n).map((it) => Number(/(\d{12})\/directReports/.exec(it.url)?.[1])).join();
const reportsOf = (n: number) => ({ method: "GET", path: `/users/${seg(personId(n))}/directReports`, query: { $select: "id,displayName" }, safeToRepeat: true }) as const;

/* ---------- Host per cloud, path rules ---------- */
{
  for (const cloud of ["global", "usgov", "usgov-dod"] as const) {
    const seen: string[] = [];
    const graph = createGraph({ cloud, tokens: { token: async () => "test-token" }, sleep: async () => {}, fetch: (async (u: string) => { seen.push(String(u)); return new Response("{}", { status: 200 }); }) as typeof fetch });
    await graph.request({ method: "GET", path: "/me", query: { $select: "id" }, expect: "json", safeToRepeat: true });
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
  const res = await graph.request({ method: "GET", path: "/me/drive/root:/F/a.json:/content", expect: "bytes", safeToRepeat: true });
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
  await rejects(redirecting(302, "http://download.files.example.invalid/x").request({ method: "GET", path: "/me", expect: "bytes", safeToRepeat: true }), (e) => e instanceof GraphRefused, "a redirect to http: is refused");
  await rejects(redirecting(301, "https://download.files.example.invalid/x").request({ method: "GET", path: "/me", expect: "bytes", safeToRepeat: true }), (e) => e instanceof GraphRefused, "a 301 is not followed");
  await rejects(redirecting(302, "not a url").request({ method: "GET", path: "/me", expect: "bytes", safeToRepeat: true }), (e) => e instanceof GraphRefused, "a redirect with no address is refused");
  ok(sent.every((s) => s.url.startsWith(FAKE_HOST)), "a refused redirect is never requested");
  sent.length = 0;
  const followed = await redirecting(307, "https://download.files.example.invalid/x").request({ method: "GET", path: "/me", expect: "bytes", safeToRepeat: true });
  ok(followed.status === 200 && sent.length === 2 && sent[1]!.auth === null, "a 307 to https: is followed once without Authorization");

  await rejects(graph.request({ method: "GET", nextLink: "https://evil.example/v1.0/me", expect: "json", safeToRepeat: true }), (e) => e instanceof GraphRefused, "a nextLink on another host is refused");
  await rejects(graph.request({ method: "GET", nextLink: `${FAKE_HOST}.evil.example/v1.0/me`, expect: "json", safeToRepeat: true }), (e) => e instanceof GraphRefused, "a nextLink that only starts like the host is refused");
  await rejects(graph.request({ method: "GET", nextLink: `${FAKE_HOST}/beta/me`, expect: "json", safeToRepeat: true }), (e) => e instanceof GraphRefused, "a nextLink outside /v1.0/ is refused");
  const before = fake.log.length;
  const next = await graph.request({ method: "GET", nextLink: `${FAKE_HOST}/v1.0/me`, expect: "json", safeToRepeat: true });
  ok(next.status === 200 && fake.log.length === before + 1, "a nextLink on the pinned host is followed");

  const headersSeen: (string | null)[] = [];
  const spy = createGraph({ cloud: "global", tokens, sleep: async () => {}, fetch: (async (_u: string, init: RequestInit = {}) => { headersSeen.push(new Headers(init.headers).get("authorization")); return new Response("{}", { status: 200 }); }) as typeof fetch });
  await spy.request({ method: "GET", path: "/me", headers: { Authorization: "Bearer someone-else", Host: "evil.example" }, expect: "json", safeToRepeat: true });
  ok(headersSeen[0] === "Bearer test-token", "a handler cannot set Authorization");
}

/* ---------- Throttling, 401 refresh, status kept ---------- */
{
  const fake = createFakeGraph();
  const tokens = createFakeTokens();
  const timer = { waits: [] as number[], sleep(ms: number) { this.waits.push(ms); return Promise.resolve(); } };
  const graph = createGraph({ cloud: "global", tokens, fetch: fake.fetch, sleep: timer.sleep.bind(timer) });

  fake.failures.push({ match: /^GET \/v1\.0\/me/, status: 429, times: 1, headers: { "retry-after": "2" } });
  const once = await graph.request({ method: "GET", path: "/me", expect: "json", safeToRepeat: true });
  ok(once.status === 200 && timer.waits.join() === "2000", `429 with Retry-After 2 waits 2 s and retries (${timer.waits})`);

  fake.failures.length = 0; timer.waits.length = 0; fake.log.length = 0;
  fake.failures.push({ match: /^GET \/v1\.0\/me/, status: 503, headers: { "retry-after": "1" } });
  const stuck = await graph.request({ method: "GET", path: "/me", expect: "json", safeToRepeat: true });
  ok(stuck.status === 503 && fake.log.length === 3 && timer.waits.length === 2, `a final 503 after two retries answers 503 (${fake.log.length} requests)`);

  fake.failures.length = 0; timer.waits.length = 0; fake.log.length = 0;
  fake.failures.push({ match: /^GET \/v1\.0\/me/, status: 429, headers: { "retry-after": String(MAX_RETRY_AFTER_S + 1) } });
  const long = await graph.request({ method: "GET", path: "/me", expect: "json", safeToRepeat: true });
  ok(long.status === 429 && fake.log.length === 1 && timer.waits.length === 0, "a Retry-After over 30 s is not waited out");
  fake.failures.length = 0; timer.waits.length = 0; fake.log.length = 0;
  fake.failures.push({ match: /^GET \/v1\.0\/me/, status: 429, times: 1, headers: { "retry-after": String(MAX_RETRY_AFTER_S) } });
  const longest = await graph.request({ method: "GET", path: "/me", expect: "json", safeToRepeat: true });
  ok(longest.status === 200 && timer.waits.join() === String(MAX_RETRY_AFTER_S * 1000), `a Retry-After of exactly 30 s is waited out (${timer.waits})`);
  fake.failures.length = 0; timer.waits.length = 0; fake.log.length = 0;
  fake.failures.push({ match: /^GET \/v1\.0\/me/, status: 429, headers: { "retry-after": "1" } });
  const stillBusy = await graph.request({ method: "GET", path: "/me", expect: "json", safeToRepeat: true });
  ok(stillBusy.status === 429 && fake.log.length === 3 && timer.waits.length === 2, `a final 429 after two retries answers 429 (${fake.log.length} requests)`);
  fake.failures.length = 0; timer.waits.length = 0; fake.log.length = 0;
  fake.failures.push({ match: /^GET \/v1\.0\/me/, status: 429 });
  const noWait = await graph.request({ method: "GET", path: "/me", expect: "json", safeToRepeat: true });
  ok(noWait.status === 429 && fake.log.length === 1 && timer.waits.length === 0, "a 429 that names no wait is answered as it is");
  fake.failures.length = 0;
  fake.failures.push({ match: /^GET \/v1\.0\/me/, status: 429, headers: { "retry-after": String(MAX_RETRY_AFTER_S + 1) } });
  const via = await dispatch({ tableName: "office365users", operationName: "MyProfile_V2", parameters: {} }, ctxOf(graph));
  ok(via.error?.status === 429 && via.error.code === "graphError", "the op answers a final 429 with status 429");

  // A write that is not safe to repeat: 429 means Graph did nothing, so it is sent again; after a 503 it may have
  // gone through, so it never is (a Crawler never gets the same email twice).
  const answering = (statuses: number[]) => scriptedFetch(() => new Response(null, { status: statuses.shift() ?? 202, headers: { "retry-after": "1" } }));
  const sendMail = { method: "POST", path: "/me/sendMail", body: { message: { subject: "Check-in" } }, expect: "none", safeToRepeat: false } as const;
  const writeTimer = newTimer();
  const unavailable = answering([503]);
  const r503 = await createGraph({ cloud: "global", tokens: testTokens, fetch: unavailable.fetch, sleep: writeTimer.sleep }).request(sendMail);
  ok(r503.status === 503 && unavailable.log.length === 1 && writeTimer.waits.length === 0, `a write not safe to repeat answered 503 is never sent again (${unavailable.log.length} requests)`);
  const busy = answering([429]);
  const r429 = await createGraph({ cloud: "global", tokens: testTokens, fetch: busy.fetch, sleep: writeTimer.sleep }).request(sendMail);
  ok(r429.status === 202 && busy.log.length === 2 && writeTimer.waits.join() === "1000", `a write not safe to repeat answered 429 is sent again after the server's wait (${busy.log.length} requests, waits ${writeTimer.waits})`);
  // A conditional write (a version check): after a 503 it may have gone through, and sent again it would answer 412,
  // which the Drive loop reads as someone else's newer copy and applies the change a second time. So it states that
  // repeating it is not safe, and is sent once.
  const versioned = { method: "PUT", path: "/me/drive/items/abc/content", headers: { "If-Match": '"{v1},1"' }, body: { note: "added" }, expect: "json", safeToRepeat: false } as const;
  const conditional = answering([503]);
  const putTimer = newTimer();
  const sentOnce = await createGraph({ cloud: "global", tokens: testTokens, fetch: conditional.fetch, sleep: putTimer.sleep }).request(versioned);
  ok(sentOnce.status === 503 && conditional.log.length === 1 && putTimer.waits.length === 0, `a write with If-Match answered 503 is never sent again (${conditional.log.length} requests)`);

  fake.failures.length = 0; fake.log.length = 0;
  fake.failures.push({ match: /^GET \/v1\.0\/me/, status: 401, times: 1 });
  const refreshed = await graph.request({ method: "GET", path: "/me", expect: "json", safeToRepeat: true });
  ok(refreshed.status === 200 && tokens.forced === 1, "one 401 is retried with a forced refresh");
  fake.failures.length = 0;
  fake.failures.push({ match: /^GET \/v1\.0\/me/, status: 401 });
  await rejects(graph.request({ method: "GET", path: "/me", expect: "json", safeToRepeat: true }), (e) => e instanceof SignInRequired, "a second 401 is SignInRequired");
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

/* ---------- The batch call: up to 20 sub-requests in one POST /$batch ---------- */
{
  const echo = batchAnswer((it) => ({ status: 200, headers: { "Content-Type": "application/json" }, body: { asked: it.url } }));
  const graph = createGraph({ cloud: "global", tokens: testTokens, fetch: echo.fetch, sleep: async () => {} });
  const twenty = Array.from({ length: 20 }, (_, i) => reportsOf(i + 1)); // the spec's limit
  const answers = await graph.batch(twenty);
  ok(echo.log.length === 1 && echo.log[0]!.method === "POST" && echo.log[0]!.path === "/v1.0/$batch", `20 sub-requests leave as one POST /v1.0/$batch (${echo.log.map((r) => `${r.method} ${r.path}`)})`);
  const sent = batchOf(echo.log, 0);
  ok(sent.length === 20 && sent.every((it, i) => it.method === "GET" && it.url === `/users/${personId(i + 1)}/directReports?$select=id%2CdisplayName`), "each sub-request's url is built like a direct request's");
  ok(new Set(sent.map((it) => it.id)).size === 20, "each sub-request has its own id");
  ok(answers.length === 20 && answers.every((a, i) => a.status === 200 && (a.json as { asked?: string }).asked === sent[i]!.url), "each answer comes back in the order asked, though Graph answered out of order");

  const counted = batchAnswer(() => ({ status: 200 }));
  const limited = createGraph({ cloud: "global", tokens: testTokens, fetch: counted.fetch, sleep: async () => {} });
  await rejects(limited.batch(Array.from({ length: 21 }, (_, i) => reportsOf(i + 1))), (e) => e instanceof GraphRefused, "21 sub-requests are refused");
  await rejects(limited.batch([reportsOf(1), { method: "GET", path: "/users/../me", safeToRepeat: true }]), (e) => e instanceof GraphRefused, "a sub-request whose path fails the checks is refused");
  ok((await limited.batch([])).length === 0, "an empty batch answers nothing");
  ok(counted.log.length === 0, `none of these sends a request (${counted.log.length})`);
}

/* ---------- Throttling inside a batch, under the same rule ---------- */
{
  // Person 2 is throttled once, person 3 every time, person 4 asks for a wait over 30 s; person 1 answers at once.
  const script = batchAnswer((it, round) => {
    if (it.url.includes(personId(2)) && round === 1) return { status: 429, headers: { "Retry-After": "2" }, body: { error: { code: "TooManyRequests", message: "SECRET-GRAPH-MESSAGE" } } };
    if (it.url.includes(personId(3))) return { status: 429, headers: { "Retry-After": "1" } };
    if (it.url.includes(personId(4))) return { status: 429, headers: { "Retry-After": String(MAX_RETRY_AFTER_S + 1) } };
    return { status: 200, body: { value: [], round } };
  });
  const timer = newTimer();
  const answers = await createGraph({ cloud: "global", tokens: testTokens, fetch: script.fetch, sleep: timer.sleep }).batch([1, 2, 3, 4].map(reportsOf));
  ok(answers.map((a) => a.status).join() === "200,200,429,429", `each sub-request answers its own final status (${answers.map((a) => a.status)})`);
  ok(script.log.length === 3 && who(script.log, 1) === "2,3" && who(script.log, 2) === "3", `only the throttled sub-requests whose wait is within 30 s are sent again, at most twice (${script.log.map((_, n) => `[${who(script.log, n)}]`).join(" ")})`);
  ok(timer.waits.join() === "2000,1000", `each retry waits the longest Retry-After asked for it (${timer.waits})`);
  ok((answers[0]!.json as { round?: number }).round === 1 && (answers[1]!.json as { round?: number }).round === 2, "an answered sub-request keeps its answer; a retried one gets its retry's");
  ok(JSON.stringify(answers[2]!.json) === '{"error":{"code":"","message":""}}' && answers[2]!.headers["retry-after"] === "1", "a final throttled answer keeps its status and Retry-After, its error reduced");

  // The whole batch throttled: the same rule, for every sub-request in it.
  let posts = 0;
  const whole = scriptedFetch((req) => ++posts === 1
    ? new Response(null, { status: 429, headers: { "retry-after": "3" } })
    : Response.json({ responses: (req.body as { requests: SubRequest[] }).requests.map((it) => ({ id: it.id, status: 200, body: {} })) }));
  const wholeTimer = newTimer();
  const again = await createGraph({ cloud: "global", tokens: testTokens, fetch: whole.fetch, sleep: wholeTimer.sleep }).batch([1, 2].map(reportsOf));
  ok(again.every((a) => a.status === 200) && whole.log.length === 2 && wholeTimer.waits.join() === "3000", `a throttled batch waits the server's time and is sent again (${whole.log.length} requests)`);

  // A write that is not safe to repeat, inside a batch: after a 503 it is never sent again, a read beside it is.
  const addItem = { method: "POST", path: "/sites/s/lists/l/items", body: { fields: { Title: "vote" } }, safeToRepeat: false } as const;
  const unavailable = batchAnswer((it, round) => (round === 1 ? { status: 503, headers: { "Retry-After": "1" } } : { status: it.method === "POST" ? 201 : 200, body: {} }));
  const mixed = await createGraph({ cloud: "global", tokens: testTokens, fetch: unavailable.fetch, sleep: async () => {} }).batch([reportsOf(1), addItem]);
  ok(mixed.map((a) => a.status).join() === "200,503" && unavailable.log.length === 2 && batchOf(unavailable.log, 1).every((it) => it.method === "GET"), `a sub-request not safe to repeat answered 503 is never sent again; the read beside it is (${mixed.map((a) => a.status)}; ${unavailable.log.length} requests)`);
  let wholePosts = 0;
  const down = scriptedFetch((req) => ++wholePosts === 1
    ? new Response(null, { status: 503, headers: { "retry-after": "1" } })
    : Response.json({ responses: (req.body as { requests: SubRequest[] }).requests.map((it) => ({ id: it.id, status: 200, body: {} })) }));
  const wholeDown = await createGraph({ cloud: "global", tokens: testTokens, fetch: down.fetch, sleep: async () => {} }).batch([reportsOf(1), addItem]);
  ok(wholeDown.map((a) => a.status).join() === "200,503" && batchOf(down.log, 1).length === 1 && batchOf(down.log, 1)[0]!.method === "GET", `a whole batch answered 503 sends again only what is safe to repeat (${wholeDown.map((a) => a.status)})`);
  const busyWrite = batchAnswer((_it, round) => (round === 1 ? { status: 429, headers: { "Retry-After": "1" } } : { status: 201, body: {} }));
  const written = await createGraph({ cloud: "global", tokens: testTokens, fetch: busyWrite.fetch, sleep: async () => {} }).batch([addItem]);
  ok(written[0]!.status === 201 && busyWrite.log.length === 2, "a sub-request not safe to repeat answered 429 is sent again");
  ok(batchOf(unavailable.log, 0).find((it) => it.method === "POST")?.body !== undefined, "a sub-request's body goes with it");

  // The program's own batch (report lookups that arrive together) goes through the same rule: no second one.
  const lookups = batchAnswer((it, round) => (it.url.includes(personId(3)) && round === 1
    ? { status: 429, headers: { "Retry-After": "1" } }
    : { status: 200, body: { value: [{ id: personId(9), displayName: "Invented Person" }] } }));
  const lookupTimer = newTimer();
  const program = ctxOf(createGraph({ cloud: "global", tokens: testTokens, fetch: lookups.fetch, sleep: lookupTimer.sleep }));
  const reports = await Promise.all([2, 3, 4].map((n) => dispatch({ tableName: "office365users", operationName: "DirectReports_V2", parameters: { id: personId(n) } }, program)));
  ok(reports.every((r) => r.success), `every report lookup answers (${reports.map((r) => r.error?.code ?? "ok")})`);
  ok(lookups.log.map((r) => `${r.method} ${r.path}`).join(" | ") === "POST /v1.0/$batch | POST /v1.0/$batch" && who(lookups.log, 1) === "3" && lookupTimer.waits.join() === "1000", `a throttled report lookup is sent again in a batch, after the Adapter's wait (${lookups.log.map((r) => `${r.method} ${r.path}`).join(" | ")}; waits ${lookupTimer.waits})`);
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
  const timedOut = await hanging.request({ method: "GET", path: "/me", expect: "json", safeToRepeat: true });
  clearInterval(awake);
  ok(timedOut.status === 504, `a request past the timeout answers 504 (${timedOut.status})`);

  const down = createGraph({ cloud: "global", tokens: { token: async () => "test-token" }, sleep: async () => {}, fetch: (async () => { throw new TypeError("fetch failed"); }) as typeof fetch });
  await rejects(down.request({ method: "GET", path: "/me", expect: "json", safeToRepeat: true }), (e) => e instanceof NetworkUnreachable, "a fetch rejection is NetworkUnreachable");
  const r = await dispatch({ tableName: "office365users", operationName: "MyProfile_V2" }, ctxOf(down));
  ok(r.error?.status === 503 && r.error.code === "networkUnreachable", "the op answers 503 networkUnreachable");

  const refused = await dispatch({ tableName: "office365users", operationName: "MyProfile_V2" }, ctxOf({ request: async () => { throw new GraphRefused("path"); }, batch: async () => { throw new GraphRefused("path"); } }));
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
  // Report lookups that arrive together leave as one batch: its sub-requests' ids stay out of the log too.
  const together = [AVERY.id, MARCUS.id];
  values.push(...together);
  server.graph.log.length = 0;
  const batched = await Promise.all(together.map((id) => op(port, window, "office365users", "DirectReports_V2", { id })));
  ok(batched.every((r) => r.success) && server.graph.log.filter((e) => e.path === "/v1.0/$batch").length === 1, "two report lookups at once left as one batch");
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
