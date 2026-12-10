// The program's HTTP Interface (docs/specs/local-route.md, section 4): every check of 4.2 with a request that passes
// and one that fails, in the order the program applies them; launch codes and sessions; the shell never carrying a
// secret; the server's limits; and the idle exit, which only authenticated activity holds off (threat 14).
import net from "node:net";
import path from "node:path";
import { createHttpServer, decide, SERVER_LIMITS, type NormalizedRequest } from "../../local/src/http.ts";
import { createSessions, LAUNCH_CODE_MS } from "../../local/src/session.ts";
import { CSP } from "../../local/src/shell.ts";
import { HEARTBEAT_MS, IDLE_EXIT_MS, MAX_OP_BODY_BYTES, OP_PATH, SECRET_BYTES, SESSION_HEADER, SESSION_PATH, SIGN_IN_PATH } from "../../local/src/wire.ts";
import { createFakeTokens } from "../local/fake-tokens.ts";
import { sampleDist, SAMPLE_ENTRY, startTestServer } from "../local/start-test-server.ts";
import { openSession, pageHeaders, raw } from "../local/session.ts";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const REPO = path.resolve(process.cwd(), "../..");
process.env.MORDECAI_LOCAL_TEST = "1";
const dist = sampleDist();

/* ---------- The order of checks, as a pure function ---------- */
{
  const port = 47821;
  const live = "L".repeat(43);
  const ctx = { port, isLive: (s: string | undefined) => s === live };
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

console.log(`local-http: ${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
