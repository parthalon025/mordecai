// The browserless smoke check of the On this computer program over the built app (CI and by hand):
//   npm --prefix local run build && node tests/local/smoke.ts
// Starts the test entry in process over local/dist, the fake Graph and fake tokens, then: a launch code redeems; the
// shell comes with the exact CSP and no secret; MyProfile_V2 returns the seeded Manager; a forged Origin gets 403 and
// a request without a session 401 (docs/specs/local-route.md, section 12).
import fs from "node:fs";
import path from "node:path";
import { CSP } from "../../local/src/shell.ts";
import { OP_PATH } from "../../local/src/wire.ts";
import { ELENA } from "./fake-graph.ts";
import { op, openWindow, pageHeaders, raw } from "./session.ts";
import { REPO, startTestServer, TEST_FLAG } from "./start-test-server.ts";

const dist = path.join(REPO, "local", "dist");
if (!fs.existsSync(path.join(dist, "index.html"))) {
  console.error("smoke: no local/dist/index.html. Build it first: npm --prefix local run build");
  process.exit(1);
}
process.env[TEST_FLAG] = "1";

let fails = 0;
const ok = (c: boolean, what: string) => {
  console.log(`${c ? "ok  " : "FAIL"} ${what}`);
  if (!c) fails++;
};

const server = await startTestServer({ distDir: dist });
const port = server.program.port;
try {
  const window = await openWindow(port, server.program.issueLaunchCode());
  const secret = window.secret;
  ok(/^[A-Za-z0-9_-]{43}$/.test(secret), "a launch code redeems for a session secret");
  const shell = await raw(port, { path: "/mordecai/" });
  ok(shell.status === 200 && shell.headers["content-security-policy"] === CSP, "the shell is served with the exact CSP");
  ok(!shell.body.includes(secret) && !shell.body.includes("mordecai-session"), "the shell carries no secret");
  const entry = /<meta name="mordecai-entry" content="(\/mordecai\/assets\/index-[\w-]+\.js)">/.exec(shell.body)?.[1];
  ok(!!entry && (await raw(port, { path: entry })).status === 200, `the built entry is served (${entry})`);
  const me = await op(port, window, "office365users", "MyProfile_V2", { $select: "id,displayName" });
  ok(me.success && (me.data as { id?: string; displayName?: string }).displayName === ELENA.displayName, "MyProfile_V2 returns the seeded Manager");
  const body = JSON.stringify({ tableName: "office365users", operationName: "MyProfile_V2" });
  const forged = await raw(port, { method: "POST", path: OP_PATH, headers: { ...pageHeaders(port, secret), Origin: "http://evil.example", "Content-Type": "application/json" }, body });
  ok(forged.status === 403, "a forged Origin gets 403");
  const anonymous = await raw(port, { method: "POST", path: OP_PATH, headers: { ...pageHeaders(port, null), "Content-Type": "application/json" }, body });
  ok(anonymous.status === 401, "no session secret gets 401");
} finally {
  await server.program.stop();
}
if (fails) process.exit(1);
console.log("smoke ok");
