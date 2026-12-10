// The program's HTTP Interface (docs/specs/local-route.md, section 4): every check of 4.2 with a request that passes
// and one that fails, in the order the program applies them; launch codes and sessions; the shell never carrying a
// secret; the server's limits; the launcher's control requests and their proofs (threat 5); the operation endpoint,
// where typed calls and connector names share the one name check and dispatch; and the idle exit, which only
// authenticated activity holds off (threat 14).
import crypto from "node:crypto";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { answerIsProven, controlRequestHeaders } from "../../local/src/control.ts";
import { createHttpServer, decide, SERVER_LIMITS, type NormalizedRequest } from "../../local/src/http.ts";
import { PENDING } from "../../local/src/ops/index.ts";
import { createSessions, LAUNCH_CODE_MS } from "../../local/src/session.ts";
import { CSP } from "../../local/src/shell.ts";
import { HEARTBEAT_MS, IDLE_EXIT_MS, MAX_OP_BODY_BYTES, OP_PATH, SECRET_BYTES, SESSION_HEADER, SESSION_PATH, SIGN_IN_PATH } from "../../local/src/wire.ts";
import { createFakeGraph, ELENA } from "../local/fake-graph.ts";
import { createFakeTokens } from "../local/fake-tokens.ts";
import { PROBE_CALLS } from "../local/probe-calls.ts";
import { sampleDist, SAMPLE_ENTRY, startTestServer } from "../local/start-test-server.ts";
import { op, openSession, openWindow, pageHeaders, raw } from "../local/session.ts";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const REPO = path.resolve(process.cwd(), "../..");
process.env.MORDECAI_LOCAL_TEST = "1";
const dist = sampleDist();

/* ---------- The order of checks, as a pure function ---------- */
{
  const port = 47821;
  const live = "L".repeat(43);
  // A stand-in for the control gate (control.ts, proven over the wire below): it admits a request whose proof header
  // says "good", and counts how often it was asked.
  let asked = 0;
  const admitControl = (r: NormalizedRequest) => {
    asked++;
    return r.headers["x-mordecai-proof"] === "good" ? { method: r.method, path: r.path, port, nonce: "n", time: 0 } : null;
  };
  const ctx = { port, isLive: (s: string | undefined) => s === live, admitControl };
  const base = (over: Partial<NormalizedRequest> & { h?: Record<string, string | undefined> } = {}): NormalizedRequest => ({
    method: over.method ?? "POST",
    path: over.path ?? OP_PATH,
    headers: { host: `127.0.0.1:${port}`, origin: `http://127.0.0.1:${port}`, "sec-fetch-site": "same-origin", "content-type": "application/json", "content-length": "20", [SESSION_HEADER.toLowerCase()]: live, ...over.h },
  });
  const reject = (r: NormalizedRequest) => { const d = decide(r, ctx); return "reject" in d ? d.reject : 0; };
  const route = (r: NormalizedRequest) => { const d = decide(r, ctx); return "route" in d ? d.route : ""; };
  ok(route(base()) === "op", "a page's op request passes");
  ok(reject(base({ h: { host: "127.0.0.1:1" } })) === 403, "wrong port in Host: 403");
  ok(reject(base({ h: { host: `localhost:${port}` } })) === 403, "localhost Host: 403");
  ok(reject(base({ h: { host: `[::1]:${port}` } })) === 403, "[::1] Host: 403");
  ok(reject(base({ h: { host: undefined } })) === 403, "no Host: 403");
  ok(reject(base({ path: "/other" })) === 404, "a path outside /mordecai/: 404");
  ok(reject(base({ path: "/mordecai/api/nothing" })) === 404, "an unknown /api route: 404");
  ok(reject(base({ method: "GET" })) === 404, "GET on the op route: 404");
  ok(reject(base({ h: { "sec-fetch-site": "cross-site" } })) === 403, "Sec-Fetch-Site cross-site: 403");
  ok(reject(base({ h: { "sec-fetch-site": "same-site" } })) === 403, "Sec-Fetch-Site same-site: 403");
  ok(route(base({ h: { "sec-fetch-site": undefined } })) === "op", "no Sec-Fetch-Site (an older browser) passes");
  ok(reject(base({ h: { origin: undefined } })) === 403, "POST without Origin: 403");
  ok(reject(base({ h: { origin: "http://localhost:47821" } })) === 403, "POST with another Origin: 403");
  ok(reject(base({ h: { origin: "null" } })) === 403, "POST with Origin null: 403");
  ok(reject(base({ method: "GET", path: SESSION_PATH, h: { origin: "http://evil.example" } })) === 403, "GET with a wrong Origin: 403");
  ok(route(base({ method: "GET", path: SESSION_PATH, h: { origin: undefined, "content-type": undefined } })) === "session", "GET session without Origin passes");
  ok(reject(base({ h: { [SESSION_HEADER.toLowerCase()]: undefined } })) === 401, "no session header: 401");
  ok(reject(base({ h: { [SESSION_HEADER.toLowerCase()]: "M".repeat(43) } })) === 401, "an unknown session: 401");
  ok(reject(base({ h: { "content-type": "text/plain" } })) === 415, "text/plain: 415");
  ok(reject(base({ h: { "content-type": undefined } })) === 415, "no content type: 415");
  ok(reject(base({ h: { "content-type": "application/jsonx" } })) === 415, "application/jsonx: 415");
  ok(route(base({ h: { "content-type": "application/json; charset=utf-8" } })) === "op", "JSON with a charset passes");
  ok(reject(base({ h: { "content-length": String(MAX_OP_BODY_BYTES + 1) } })) === 413, "over 8 MB declared: 413");
  ok(reject(base({ h: { "content-length": "abc" } })) === 413, "an unreadable Content-Length: 413");
  ok(reject(base({ path: SIGN_IN_PATH, h: { "content-length": "5000" } })) === 413, "sign-in over 4 KB: 413");
  ok(reject(base({ h: { host: "evil.example", origin: undefined, [SESSION_HEADER.toLowerCase()]: undefined } })) === 403, "Host is checked before anything else");
  ok(reject(base({ path: "/x", h: { origin: undefined } })) === 404, "the path is checked before the guards");
  ok(reject(base({ h: { [SESSION_HEADER.toLowerCase()]: undefined, "content-type": "text/plain" } })) === 401, "the session is checked before the content type");
  ok(reject(base({ h: { "content-type": "text/plain", "content-length": String(MAX_OP_BODY_BYTES + 1) } })) === 415, "the content type is checked before the length");
  ok(route(base({ method: "GET", path: "/mordecai/party/42", h: {} })) === "shell", "a deep link is the shell");
  ok(route(base({ method: "GET", path: "/mordecai/assets/x.js" })) === "asset", "an asset path is an asset");
  ok(route(base({ method: "POST", path: "/mordecai/__dev/console", h: { origin: undefined, [SESSION_HEADER.toLowerCase()]: undefined } })) === "console", "the console capture needs no session");
  ok(route(base({ method: "POST", path: "/mordecai/party/__dev/console" })) === "console", "the console capture under a deep link");
  ok(reject(base({ method: "POST", path: "/mordecai/__dev/console", h: { "content-length": String(64 * 1024 + 1) } })) === 413, "console over 64 KB: 413");
  ok(reject(base({ method: "POST", path: "/mordecai/party" })) === 404, "POST to a page: 404");

  // The control endpoints: the same first three checks, then no Origin and no Sec-Fetch-Site, then the proof, then the length.
  const launcher = (over: Partial<NormalizedRequest> & { h?: Record<string, string | undefined> } = {}): NormalizedRequest => ({
    method: over.method ?? "POST",
    path: over.path ?? "/mordecai/control/stop",
    headers: { host: `127.0.0.1:${port}`, "x-mordecai-proof": "good", ...over.h },
  });
  const decided = (r: NormalizedRequest) => decide(r, ctx);
  const stop = decided(launcher());
  ok("route" in stop && stop.route === "control" && stop.name === "stop" && stop.authenticated, "a proven stop reaches the control route, as activity");
  const health = decided(launcher({ method: "GET", path: "/mordecai/control/health" }));
  ok("route" in health && health.route === "control" && health.name === "health", "a proven health check by GET");
  asked = 0;
  ok(reject(launcher({ h: { host: `localhost:${port}` } })) === 403, "control: the Host first (403)");
  ok(reject(launcher({ method: "GET" })) === 404 && reject(launcher({ method: "POST", path: "/mordecai/control/health" })) === 404, "control: each endpoint has one method (404)");
  ok(reject(launcher({ path: "/mordecai/control/" })) === 404 && reject(launcher({ path: "/mordecai/control/stop/" })) === 404, "control: only the four paths (404)");
  ok(reject(launcher({ h: { origin: `http://127.0.0.1:${port}` } })) === 403 && reject(launcher({ h: { "sec-fetch-site": "same-origin" } })) === 403, "control: an Origin or a Sec-Fetch-Site, 403");
  ok(asked === 0, `none of those reached the proof check (${asked})`);
  ok(reject(launcher({ h: { "x-mordecai-proof": "bad" } })) === 401 && asked === 1, "control: then the proof (401)");
  ok(reject(launcher({ h: { "content-length": String(4 * 1024 + 1) } })) === 413, "control: then a body over 4 KB (413)");
  ok(reject(launcher({ h: { "content-length": "abc", "x-mordecai-proof": "bad" } })) === 401, "control: the proof before the length");
}

/* ---------- Launch codes and sessions ---------- */
{
  let now = 1_000_000;
  let n = 0;
  const sessions = createSessions({ now: () => now, randomBytes: (k) => new Uint8Array(k).fill(++n) });
  const code = sessions.issueLaunchCode();
  ok(Buffer.from(code, "base64url").length === SECRET_BYTES, "a launch code is SECRET_BYTES bytes");
  const secret = sessions.redeem(code);
  ok(!!secret && Buffer.from(secret, "base64url").length === SECRET_BYTES, "a session secret is SECRET_BYTES bytes");
  ok(sessions.isLive(secret!), "the redeemed session is live");
  ok(sessions.redeem(code) === null, "a launch code is single use");
  const late = sessions.issueLaunchCode();
  now += LAUNCH_CODE_MS;
  ok(sessions.redeem(late) === null, "a code is dead after 60 s");
  const inTime = sessions.issueLaunchCode();
  now += LAUNCH_CODE_MS - 1;
  ok(sessions.redeem(inTime) !== null, "a code redeems just inside 60 s");
  const kept = sessions.issueLaunchCode();
  ok(sessions.redeem(kept.slice(0, -1) + (kept.endsWith("A") ? "B" : "A")) === null && sessions.redeem(kept) !== null, "a failed redemption leaves the real code alone");
  ok(!sessions.isLive(undefined) && !sessions.isLive("") && !sessions.isLive(code), "nothing else is a live session");
}

/* ---------- The server: limits, documents, every guard on the wire ---------- */
{
  const s = createHttpServer(() => {});
  ok(s.headersTimeout === 10_000 && s.requestTimeout === 30_000 && s.keepAliveTimeout === 5_000 && s.maxConnections === 64, "server limits as section 4.1");
  ok(SERVER_LIMITS.headersTimeout === 10_000 && SERVER_LIMITS.maxConnections === 64, "the limits are named once");
  ok(HEARTBEAT_MS < IDLE_EXIT_MS, "the heartbeat comes well before the idle exit");

  const server = await startTestServer({ repo: REPO, distDir: dist });
  const port = server.program.port;
  const code = server.program.issueLaunchCode();
  const launch = await raw(port, { path: `/mordecai/launch?code=${code}` });
  const secret = /<meta name="mordecai-session" content="([^"]+)">/.exec(launch.body)?.[1] ?? "";
  ok(launch.status === 200 && secret.length === 43, "the launch document carries one session secret");
  ok(launch.headers["content-security-policy"] === CSP && launch.headers["cache-control"] === "no-store", "the launch document has the CSP and no-store");
  const again = await raw(port, { path: `/mordecai/launch?code=${code}` });
  ok(again.status === 401 && !again.body.includes("mordecai-session") && again.body.includes('content="noSession"'), "a used code gets the no-session document");
  ok(again.headers["content-security-policy"] === CSP, "the no-session document has the CSP");

  const shell = await raw(port, { path: "/mordecai/" });
  ok(shell.status === 200 && shell.headers["content-security-policy"] === CSP, "the shell is served with the exact CSP");
  ok(!shell.body.includes(secret) && !shell.body.includes("mordecai-session"), "the shell never contains a session secret");
  ok(shell.body.includes(`<meta name="mordecai-entry" content="${SAMPLE_ENTRY}">`), "the shell names the entry for boot.js");
  const deep = await raw(port, { path: "/mordecai/party/someone?tab=x" });
  ok(deep.status === 200 && deep.body === shell.body, "a deep link gets the same shell");
  for (const h of ["x-content-type-options", "referrer-policy", "cross-origin-opener-policy", "cross-origin-resource-policy", "x-frame-options"]) ok(!!shell.headers[h], `every response has ${h}`);
  ok(Object.keys(shell.headers).every((h) => !h.startsWith("access-control-")), "no CORS header");

  const asset = await raw(port, { path: SAMPLE_ENTRY });
  ok(asset.status === 200 && asset.headers["content-type"]?.startsWith("text/javascript") === true, "an asset is served");
  const missing = await raw(port, { path: "/mordecai/assets/index-Missing.js" });
  ok(missing.status === 404 && !missing.body.includes("<html"), "a missing asset is 404, not the shell");
  const sneaky = await raw(port, { path: "/mordecai/assets/..%2Findex.html" });
  ok(sneaky.status === 404, "an asset path cannot leave the assets folder");
  ok((await raw(port, { path: "/mordecai/boot.js" })).status === 200 && (await raw(port, { path: "/mordecai/status.css" })).status === 200, "boot.js and status.css are served");

  const post = (headers: Record<string, string>, body = '{"tableName":"office365users","operationName":"MyProfile_V2"}', p = OP_PATH) =>
    raw(port, { method: "POST", path: p, headers: { "Content-Type": "application/json", ...headers }, body });
  const good = pageHeaders(port, secret);
  ok((await post(good)).status === 200, "a page's op request: 200");
  ok((await post({ ...good, Host: "127.0.0.1:1" })).status === 403, "wire: wrong Host 403");
  ok((await post({ ...good, Host: `localhost:${port}` })).status === 403, "wire: localhost Host 403");
  ok((await post({ ...good, Origin: "http://evil.example" })).status === 403, "wire: wrong Origin 403");
  const noOrigin: Record<string, string> = { ...good };
  delete noOrigin.Origin;
  ok((await post(noOrigin)).status === 403, "wire: POST without Origin 403");
  ok((await post({ ...good, "Sec-Fetch-Site": "cross-site" })).status === 403, "wire: cross-site 403");
  ok((await post(pageHeaders(port, null))).status === 401, "wire: no session 401");
  ok((await post(pageHeaders(port, "x".repeat(43)))).status === 401, "wire: unknown session 401");
  ok((await post({ ...good, "Content-Type": "text/plain" })).status === 415, "wire: text/plain 415");
  ok((await raw(port, { path: "/elsewhere" })).status === 404, "wire: outside /mordecai/ 404");
  const session = await raw(port, { path: SESSION_PATH, headers: { [SESSION_HEADER]: secret } });
  ok(session.status === 200 && (JSON.parse(session.body) as { heartbeatMs: number }).heartbeatMs === HEARTBEAT_MS, "GET session answers the state and the heartbeat");
  ok(session.headers["cache-control"] === "no-store", "/api answers are no-store");
  ok((await post({ ...good }, "{}", SIGN_IN_PATH)).status === 200, "sign-in: 200");

  // Over a cap: 413 and the connection closes. Written on a bare socket, since the program closes it mid-request.
  const wire = (text: string) => new Promise<string>((resolve) => {
    let got = "";
    const sock = net.connect(port, "127.0.0.1", () => sock.write(text));
    sock.on("data", (d) => (got += d.toString("latin1")));
    sock.on("close", () => resolve(got));
    sock.on("error", () => resolve(got));
    setTimeout(() => { sock.destroy(); resolve(got); }, 3000);
  });
  const head = (p: string, more: string) => `POST ${p} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nOrigin: http://127.0.0.1:${port}\r\n${SESSION_HEADER}: ${secret}\r\nContent-Type: application/json\r\n${more}\r\n`;
  const early = await wire(head(OP_PATH, `Content-Length: ${MAX_OP_BODY_BYTES + 1}\r\n`));
  ok(early.startsWith("HTTP/1.1 413") && /connection: close/i.test(early), `oversize is refused from the headers, before any body is sent (${early.slice(0, 12)})`);
  const chunk = "x".repeat(5000);
  const chunked = await wire(head(SIGN_IN_PATH, "Transfer-Encoding: chunked\r\n") + `${chunk.length.toString(16)}\r\n${chunk}\r\n0\r\n\r\n`);
  ok(chunked.startsWith("HTTP/1.1 413"), `a body that grows past the route's cap: 413 (${chunked.slice(0, 12)})`);

  const consoleOk = await raw(port, { method: "POST", path: "/mordecai/__dev/console", headers: { "Content-Type": "application/json" }, body: '{"level":"log"}' });
  ok(consoleOk.status === 204, "console capture: 204");
  const consoleBig = await wire(`POST /mordecai/__dev/console HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nContent-Type: application/json\r\nContent-Length: ${64 * 1024 + 1}\r\n\r\n`);
  ok(consoleBig.startsWith("HTTP/1.1 413"), "console capture over 64 KB: 413");
  ok((await raw(port, { path: "/mordecai/" })).status === 200, "the program still answers after closing those");

  // 1,000 wrong codes, then a real one still redeems.
  const real = server.program.issueLaunchCode();
  let refused = 0;
  for (let i = 0; i < 1000; i += 50) {
    const batch = await Promise.all(Array.from({ length: 50 }, (_, j) => raw(port, { path: `/mordecai/launch?code=${Buffer.alloc(32, i + j).toString("base64url")}` })));
    refused += batch.filter((r) => r.status === 401).length;
  }
  ok(refused === 1000, `1,000 wrong codes all get 401 (${refused})`);
  ok((await openSession(port, real)).length === 43, "a valid code still redeems after them");
  await server.program.stop();
}

/* ---------- Control requests: the launcher's proven requests (threat 5) ---------- */
// Each proof is built here from the design's own text (section 7, threat 5), not from the program's code:
// HMAC-SHA256 over "mordecai-control-v1", "request" or "response", the method, the path, the port number, the nonce,
// the time and (for an answer) the pid, one per line; base64url.
const CONTROL_KEY = new Uint8Array(32).map((_, i) => (i * 11 + 5) % 256);
const proofOf = (key: Uint8Array, kind: "request" | "response", parts: (string | number)[]) =>
  crypto.createHmac("sha256", key).update(["mordecai-control-v1", kind, ...parts].join("\n")).digest("base64url");
let nonceSeed = 0;
const freshNonce = () => Buffer.alloc(16, ++nonceSeed).toString("base64url");
interface ControlAsk {
  method: string;
  path: string;
  /** The port number the proof names: the one the launcher dialled (default: the program's). */
  dialled?: number;
  nonce?: string;
  time: number;
  key?: Uint8Array;
  /** Headers added to (or, as undefined, taken from) the proven ones. */
  headers?: Record<string, string | undefined>;
}
/** The proven headers of one control request, as the launcher sends them. */
const controlHeaders = (port: number, ask: ControlAsk) => {
  const nonce = ask.nonce ?? freshNonce();
  const proof = proofOf(ask.key ?? CONTROL_KEY, "request", [ask.method, ask.path, ask.dialled ?? port, nonce, ask.time]);
  const headers: Record<string, string> = { "X-Mordecai-Nonce": nonce, "X-Mordecai-Time": String(ask.time), "X-Mordecai-Proof": proof };
  for (const [k, v] of Object.entries(ask.headers ?? {})) if (v === undefined) delete headers[k]; else headers[k] = v;
  return { nonce, headers };
};
const sendControl = async (port: number, ask: ControlAsk) => {
  const { nonce, headers } = controlHeaders(port, ask);
  const res = await raw(port, { method: ask.method, path: ask.path, headers });
  return { ...res, nonce };
};
/** True when the answer names `pid` and carries the answer proof for this request on `port`. */
const provenAnswer = (res: { headers: http.IncomingHttpHeaders; nonce: string }, ask: ControlAsk, port: number, pid: number) =>
  res.headers["x-mordecai-pid"] === String(pid) && res.headers["x-mordecai-proof"] === proofOf(ask.key ?? CONTROL_KEY, "response", [ask.method, ask.path, port, res.nonce, ask.time, pid]);

{
  let now = 7_000_000;
  const server = await startTestServer({ repo: REPO, distDir: dist, now: () => now, control: { key: CONTROL_KEY } });
  const port = server.program.port;
  const pid = server.control.pid;
  const health: ControlAsk = { method: "GET", path: "/mordecai/control/health", time: now };
  const good = await sendControl(port, health);
  ok(good.status === 200 && good.headers["content-type"]?.startsWith("application/json") === true && !good.body.includes("<html"), `a good proof passes: health answers 200 with JSON, not the shell (${good.status})`);
  ok(provenAnswer(good, health, port, pid), "the answer names the program's pid and proves it with the key, the port number and the request's nonce and time");
  ok(Object.keys(good.headers).every((h) => !h.startsWith("access-control-")) && good.headers["x-content-type-options"] === "nosniff", "a control answer carries the usual headers and no CORS header");

  // The launcher's half of control.ts makes the same proofs as the design's text, and checks answers the same way.
  const nonceBytes = new Uint8Array(16).fill(77);
  const made = controlRequestHeaders(CONTROL_KEY, { method: "POST", path: "/mordecai/control/stop", port: 47821, time: 1_765_000_000_000, nonce: nonceBytes });
  const nonce77 = Buffer.from(nonceBytes).toString("base64url");
  ok(
    JSON.stringify(made) === JSON.stringify({ "X-Mordecai-Nonce": nonce77, "X-Mordecai-Time": "1765000000000", "X-Mordecai-Proof": proofOf(CONTROL_KEY, "request", ["POST", "/mordecai/control/stop", 47821, nonce77, 1_765_000_000_000]) }),
    "the launcher's request headers: the nonce as base64url, the time in ms and the design's proof",
  );
  const facts = { method: health.method, path: health.path, port, nonce: good.nonce, time: health.time };
  ok(answerIsProven(CONTROL_KEY, facts, good.headers, pid), "the launcher's check accepts the program's proven answer");
  ok(!answerIsProven(CONTROL_KEY, { ...facts, port: port + 1 }, good.headers, pid), "but not for another port number dialled");
  ok(!answerIsProven(CONTROL_KEY, facts, good.headers, pid + 1), "nor from another pid than the one it expects");
  ok(!answerIsProven(new Uint8Array(32), facts, good.headers, pid), "nor under another key");
  ok(!answerIsProven(CONTROL_KEY, { ...facts, nonce: freshNonce() }, good.headers, pid), "nor for another request");
  ok(!answerIsProven(CONTROL_KEY, facts, { ...good.headers, "x-mordecai-proof": undefined }, pid) && !answerIsProven(CONTROL_KEY, facts, { ...good.headers, "x-mordecai-pid": `${pid} ` }, pid), "and an answer with no proof, or a pid written any other way, is not proven");

  // A browser always sends one of these; the launcher sends neither. Each is refused even with a good proof.
  for (const [what, extra] of [
    ["an Origin of the program's own", { Origin: `http://127.0.0.1:${port}` }],
    ["another Origin", { Origin: "http://evil.example" }],
    ["Origin null", { Origin: "null" }],
    ["Sec-Fetch-Site same-origin", { "Sec-Fetch-Site": "same-origin" }],
    ["Sec-Fetch-Site cross-site", { "Sec-Fetch-Site": "cross-site" }],
    ["Sec-Fetch-Site none", { "Sec-Fetch-Site": "none" }],
  ] as const) {
    const refused = await sendControl(port, { ...health, headers: extra });
    ok(refused.status === 403 && !refused.headers["x-mordecai-proof"], `a control request with ${what}: 403, unproven (${refused.status})`);
  }

  // The time: at most 30 s from the program's clock, either way.
  for (const [what, time, want] of [
    ["30 s old", now - 30_000, 200],
    ["30 s ahead", now + 30_000, 200],
    ["a stale time, 30.001 s old", now - 30_001, 401],
    ["a time 30.001 s ahead", now + 30_001, 401],
    ["an hour old", now - 3_600_000, 401],
  ] as const) {
    const asked = await sendControl(port, { ...health, time });
    ok(asked.status === want, `a proof made ${what}: ${want} (${asked.status})`);
  }

  // The one-time number: a request sent again, byte for byte, is refused; one the program refused used nothing up.
  const once = controlHeaders(port, { ...health, time: now });
  ok((await raw(port, { path: health.path, headers: once.headers })).status === 200, "a fresh nonce: 200");
  const replay = await raw(port, { path: health.path, headers: once.headers });
  ok(replay.status === 401 && !replay.headers["x-mordecai-proof"], `the same request again, a reused nonce: 401, unproven (${replay.status})`);
  now += 29_000;
  ok((await raw(port, { path: health.path, headers: once.headers })).status === 401, "still refused 29 s later, inside its time window");
  const spare = freshNonce();
  ok((await sendControl(port, { ...health, time: now, nonce: spare, key: new Uint8Array(32).fill(9) })).status === 401, "a proof made with another key: 401");
  ok((await sendControl(port, { ...health, time: now, nonce: spare })).status === 200, "that refused request did not use up its nonce");

  // Launch: a proven launch code, which the window redeems for a session.
  const launch: ControlAsk = { method: "POST", path: "/mordecai/control/launch", time: now };
  const launched = await sendControl(port, launch);
  const code = launched.status === 200 ? (JSON.parse(launched.body) as { code?: unknown }).code : undefined;
  ok(launched.status === 200 && typeof code === "string" && provenAnswer(launched, launch, port, pid), `a proven launch answers a code, proven (${launched.status})`);
  ok(typeof code === "string" && (await openSession(port, code)).length === 43, "the code redeems for a session");

  // A replay across endpoints: a proof made for one endpoint, never sent there, is refused at another.
  const forHealth = controlHeaders(port, { ...health, time: now });
  const asLaunch = await raw(port, { method: "POST", path: launch.path, headers: forHealth.headers });
  ok(asLaunch.status === 401 && !asLaunch.body.includes("code"), `a health proof replayed as a launch: 401, no code (${asLaunch.status})`);
  const forLaunch = controlHeaders(port, { ...launch, time: now });
  ok((await raw(port, { path: health.path, headers: forLaunch.headers })).status === 401, "a launch proof replayed as a health check: 401");
  ok((await raw(port, { path: "/mordecai/control/launch", headers: forLaunch.headers })).status === 404, "the launch endpoint by GET: 404");
  ok((await raw(port, { path: "/mordecai/control/other", headers: forLaunch.headers })).status === 404, "an unknown control path: 404, not the shell");

  // The port number: a proof names the port the launcher dialled, and the program checks it with its own.
  const elsewhere = await sendControl(port, { ...health, time: now, dialled: port + 1 });
  ok(elsewhere.status === 401 && !elsewhere.headers["x-mordecai-proof"], `a proof made for another port number: 401, unproven (${elsewhere.status})`);
  const current = { ...health, time: now };
  const answered = await sendControl(port, current);
  ok(provenAnswer(answered, current, port, pid) && !provenAnswer(answered, current, port + 1, pid) && !provenAnswer(answered, current, port, pid + 1), "an answer's proof holds only for the port number dialled and the pid it names");

  // A squatter on another port number that relays the launcher's requests to the real program (the two-server model
  // of threat 5): with the Host rewritten to the program's, the proof names the squatter's port number and is refused;
  // with the Host left alone, the Host check refuses it first. Either way no code and no proven answer come back.
  for (const rewriteHost of [true, false]) {
    const relay = http.createServer((req, res) => {
      const headers = { ...req.headers, host: rewriteHost ? `127.0.0.1:${port}` : req.headers.host };
      const forward = http.request({ host: "127.0.0.1", port, method: req.method, path: req.url, headers, agent: false }, (up) => {
        res.writeHead(up.statusCode ?? 502, up.headers);
        up.pipe(res);
      });
      forward.on("error", () => res.writeHead(502).end());
      req.pipe(forward);
    });
    await new Promise<void>((r) => relay.listen(0, "127.0.0.1", r));
    const squat = (relay.address() as net.AddressInfo).port;
    for (const ask of [{ ...health, time: now }, { ...launch, time: now }]) {
      const { nonce, headers } = controlHeaders(squat, { ...ask, dialled: squat });
      const through = await raw(squat, { method: ask.method, path: ask.path, headers });
      const want = rewriteHost ? 401 : 403;
      ok(through.status === want && !through.body.includes("code") && !provenAnswer({ ...through, nonce }, ask, squat, pid), `a squatter relaying ${ask.path.split("/").pop()} with the Host ${rewriteHost ? "rewritten" : "as sent"}: ${want}, no code, nothing proven (${through.status})`);
    }
    await new Promise((r) => relay.close(r));
  }
  await server.program.stop();
}

/* ---------- Sign out: the window's session ends and the token port signs out ---------- */
{
  const now = 8_000_000;
  const tokens = createFakeTokens();
  const server = await startTestServer({ repo: REPO, distDir: dist, now: () => now, tokens, control: { key: CONTROL_KEY } });
  const port = server.program.port;
  const secret = await openSession(port, server.program.issueLaunchCode());
  const pending = server.program.issueLaunchCode();
  const stateOf = async (s: string) => raw(port, { path: SESSION_PATH, headers: { [SESSION_HEADER]: s } });
  ok((await stateOf(secret)).status === 200 && tokens.signedIn, "before: the window's session is live and the Manager is signed in");

  const signOut: ControlAsk = { method: "POST", path: "/mordecai/control/sign-out", time: now };
  const forged = await sendControl(port, { ...signOut, key: new Uint8Array(32).fill(3) });
  ok(forged.status === 401 && tokens.signedIn && (await stateOf(secret)).status === 200, "a sign-out without a good proof: 401, and nothing changes");

  const done = await sendControl(port, signOut);
  ok(done.status === 200 && provenAnswer(done, signOut, port, server.control.pid), `a proven sign-out answers 200, proven (${done.status})`);
  ok(!tokens.signedIn, "the token port signed out");
  ok((await stateOf(secret)).status === 401, "the window's session ended: its next call gets 401");
  ok((await raw(port, { path: `/mordecai/launch?code=${pending}` })).status === 401, "a launch code given out before the sign-out no longer opens a window");
  const after = await openSession(port, server.program.issueLaunchCode());
  const state = JSON.parse((await stateOf(after)).body) as { signedIn: boolean };
  ok(state.signedIn === false, "a window opened afterwards is asked to sign in");
  await server.program.stop();
}

/* ---------- Stop: the program answers, then stops listening ---------- */
{
  const now = 9_000_000;
  let stopped = 0;
  const server = await startTestServer({ repo: REPO, distDir: dist, now: () => now, control: { key: CONTROL_KEY, onStopped: () => stopped++ } });
  const port = server.program.port;
  const secret = await openSession(port, server.program.issueLaunchCode());
  const stop: ControlAsk = { method: "POST", path: "/mordecai/control/stop", time: now };
  const forged = await sendControl(port, { ...stop, dialled: port + 1 });
  ok(forged.status === 401 && stopped === 0 && (await raw(port, { path: "/mordecai/" })).status === 200, "a stop without a good proof: 401, and the program keeps serving");
  const done = await sendControl(port, stop);
  ok(done.status === 200 && provenAnswer(done, stop, port, server.control.pid), `a proven stop answers 200, proven, before it stops (${done.status})`);
  const gone = await new Promise<boolean>((resolve) => {
    const deadline = Date.now() + 3000;
    const attempt = () => raw(port, { path: SESSION_PATH, headers: { [SESSION_HEADER]: secret } }).then(() => (Date.now() > deadline ? resolve(false) : setTimeout(attempt, 20)), () => resolve(true));
    attempt();
  });
  ok(gone, "then the program no longer listens: an open window's next call cannot reach it");
  ok(stopped === 1, `and it says so once to whoever started it (${stopped})`);
}

/* ---------- The account fence at the operation endpoint ---------- */
{
  const tokens = createFakeTokens();
  const server = await startTestServer({ repo: REPO, distDir: dist, tokens });
  const port = server.program.port;
  const secret = await openSession(port, server.program.issueLaunchCode());
  const counter = async () => (JSON.parse((await raw(port, { path: SESSION_PATH, headers: { [SESSION_HEADER]: secret } })).body) as { account: number }).account;
  const call = async (envelope: Record<string, unknown>) => {
    const res = await raw(port, { method: "POST", path: OP_PATH, headers: { ...pageHeaders(port, secret), "Content-Type": "application/json" }, body: JSON.stringify({ tableName: "office365users", operationName: "MyProfile_V2", parameters: {}, ...envelope }) });
    return { status: res.status, answer: JSON.parse(res.body) as { success: boolean; error?: { status: number; code: string } } };
  };
  const first = await counter();
  ok(Number.isInteger(first), `GET session reports the account counter (${first})`);
  ok((await call({ account: first })).answer.success, "a call carrying the current counter is answered");
  const requests = server.graph.log.length;
  tokens.signInAs("avery");
  const now = await counter();
  ok(now > first, `a different account signing in moves the counter on (${first} to ${now})`);
  const stale = await call({ account: first });
  ok(stale.status === 200 && !stale.answer.success && stale.answer.error?.status === 401 && stale.answer.error.code === "accountChanged", "a stale counter: refused as accountChanged, inside a 200 like every operation result");
  const missing = await call({});
  ok(missing.answer.error?.code === "accountChanged", "an envelope with no counter is refused the same way");
  ok((await call({ account: String(now) })).answer.error?.code === "accountChanged", "and one whose counter is not a number");
  ok(server.graph.log.length === requests, `none of them reached Graph (${server.graph.log.length - requests})`);
  tokens.signInAs("avery");
  ok((await counter()) === now, "the same account signing in again leaves the counter as it was");
  await tokens.signOut();
  ok((await counter()) > now, "a sign-out moves it on");
  await server.program.stop();
}

/* ---------- Not approved: the token port says an admin's consent is required (spec section 11) ---------- */
{
  // A fixed dummy client id: no real one is ever in the repo.
  const CLIENT = "11111111-2222-4333-8444-555555555555";
  const tokens = createFakeTokens();
  const server = await startTestServer({ repo: REPO, distDir: dist, tokens, config: { clientId: CLIENT } });
  const port = server.program.port;
  const secret = await openSession(port, server.program.issueLaunchCode());
  const state = async () => JSON.parse((await raw(port, { path: SESSION_PATH, headers: { [SESSION_HEADER]: secret } })).body) as { notApproved: boolean; approvalLink?: string; account: number };
  const profile = async () => {
    const res = await raw(port, { method: "POST", path: OP_PATH, headers: { ...pageHeaders(port, secret), "Content-Type": "application/json" }, body: JSON.stringify({ tableName: "office365users", operationName: "MyProfile_V2", parameters: {}, account: (await state()).account }) });
    return JSON.parse(res.body) as { success: boolean; error?: { status: number; code: string; message: string } };
  };
  const before = await state();
  ok(before.notApproved === false && before.approvalLink === undefined, "approved: the session state says so and carries no approval link");
  ok((await profile()).success, "and a call is answered");
  tokens.consentRequired = true;
  const requests = server.graph.log.length;
  const refused = await state();
  ok(refused.notApproved === true, "the token port answers consent required: the session state carries notApproved");
  ok(refused.approvalLink === `https://login.microsoftonline.com/common/adminconsent?client_id=${CLIENT}`, `with the approval link built from the settings (${refused.approvalLink})`);
  const call = await profile();
  ok(!call.success && call.error?.status === 403 && call.error.code === "notApproved", `an app call answers the wire code notApproved (${call.error?.status} ${call.error?.code})`);
  ok(server.graph.log.length === requests, "without reaching Graph");
  ok(!/Mordecai|team/i.test(call.error?.message ?? "") && !call.error?.message.includes(CLIENT), `its message carries no client id and no product word (${call.error?.message})`);
  tokens.consentRequired = false;
  const approved = await state();
  ok(approved.notApproved === false && approved.approvalLink === undefined, "once the organization approves, the state clears and so does the link");
  await server.program.stop();
}

/* ---------- The operation endpoint: typed calls and connector names share the one name check and dispatch ---------- */
{
  // The typed calls are the test-only ones of tests/local/probe-calls.ts, handed to the program while its own table is empty.
  const graph = createFakeGraph({ files: { "/a/b.json": '{"hello":"world"}' } });
  const server = await startTestServer({ repo: REPO, distDir: dist, graph, calls: PROBE_CALLS });
  const port = server.program.port;
  const window = await openWindow(port, server.program.issueLaunchCode());
  const typed = await op(port, window, "probe", "read", { path: "/a/b.json" });
  ok(typed.success && (typed.data as { text: string }).text === '{"hello":"world"}', "the endpoint answers a typed call");
  const connector = await op(port, window, "office365users", "MyProfile_V2", {});
  ok(connector.success && (connector.data as { id: string }).id === ELENA.id, "and a connector name");
  const requests = graph.log.length;
  const unknown = await op(port, window, "probe", "nothing", {});
  ok(unknown.error?.status === 400 && unknown.error.code === "unknownOperation", `an unknown name: 400 unknownOperation (${unknown.error?.status})`);
  const renamed = await op(port, window, "probe", "read", { file: "/a/b.json" });
  ok(renamed.error?.status === 400 && renamed.error.code === "badParameter", `a renamed parameter: 400 badParameter (${renamed.error?.status})`);
  const [table, operation] = PENDING[0]!.split(".") as [string, string];
  const pending = await op(port, window, table, operation, {});
  ok(pending.error?.status === 501 && pending.error.code === "notOnThisComputerYet", `a pending connector name: 501 notOnThisComputerYet (${pending.error?.status})`);
  const notJson = await raw(port, { method: "POST", path: OP_PATH, headers: { ...pageHeaders(port, window.secret), "Content-Type": "application/json" }, body: "{not json" });
  const notJsonAnswer = JSON.parse(notJson.body) as { error?: { status: number; code: string } };
  ok(notJson.status === 200 && notJsonAnswer.error?.status === 400 && notJsonAnswer.error.code === "badParameter", `a body that is not JSON: 400 badParameter inside a 200 (${notJsonAnswer.error?.status})`);
  ok(graph.log.length === requests, `none of those four reached Graph (${graph.log.length - requests})`);
  graph.failures.push({ match: /./, status: 409 });
  const conflict = await op(port, window, "probe", "read", { path: "/a/b.json" });
  ok(conflict.error?.status === 409 && conflict.error.code === "graphError", `a typed call keeps a Graph failure's status (${conflict.error?.status})`);
  await server.program.stop();
}

/* ---------- Idle exit on a fake clock: only authenticated activity counts ---------- */
for (const heartbeats of [false, true]) {
  let now = 5_000_000;
  let fired = 0;
  const server = await startTestServer({ repo: REPO, distDir: dist, now: () => now, tokens: createFakeTokens(), idle: { ms: IDLE_EXIT_MS, onIdle: () => fired++ } });
  const port = server.program.port;
  const secret = await openSession(port, server.program.issueLaunchCode());
  for (let t = 0; t <= IDLE_EXIT_MS + HEARTBEAT_MS; t += HEARTBEAT_MS) {
    now += HEARTBEAT_MS;
    if (heartbeats) await raw(port, { path: SESSION_PATH, headers: { [SESSION_HEADER]: secret } });
    await raw(port, { path: "/mordecai/" });
    await raw(port, { method: "POST", path: "/mordecai/__dev/console", headers: { "Content-Type": "application/json" }, body: "{}" });
    await raw(port, { path: SESSION_PATH });
  }
  ok(heartbeats ? fired === 0 : fired === 1, heartbeats ? "authenticated heartbeats keep the program from idling out" : `shell GETs, console posts and sessionless calls do not: onIdle fired ${fired}`);
  await server.program.stop();
}
// The launcher's control requests: a proven one counts as activity, a refused one (each way it can be refused) does not.
for (const proven of [false, true]) {
  let now = 6_000_000;
  let fired = 0;
  const server = await startTestServer({ repo: REPO, distDir: dist, now: () => now, idle: { ms: IDLE_EXIT_MS, onIdle: () => fired++ }, control: { key: CONTROL_KEY } });
  const port = server.program.port;
  const health: ControlAsk = { method: "GET", path: "/mordecai/control/health", time: now };
  for (let t = 0; t <= IDLE_EXIT_MS + HEARTBEAT_MS; t += HEARTBEAT_MS) {
    now += HEARTBEAT_MS;
    if (proven) {
      const asked = await sendControl(port, { ...health, time: now });
      if (asked.status !== 200) fired = -100;
    } else {
      await sendControl(port, { ...health, time: now, key: new Uint8Array(32).fill(1) });
      await sendControl(port, { ...health, time: now - 60_000 });
      await sendControl(port, { ...health, time: now, dialled: port + 1 });
      await sendControl(port, { ...health, time: now, headers: { Origin: `http://127.0.0.1:${port}` } });
    }
  }
  ok(proven ? fired === 0 : fired === 1, proven ? `a proven control request every minute keeps the program from idling out (${fired})` : `refused control requests do not: onIdle fired ${fired}`);
  await server.program.stop();
}

console.log(`local-http: ${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
