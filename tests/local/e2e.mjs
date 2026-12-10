// The On this computer journey in a real browser, by hand (CI runs no browser; the result goes in the commit message):
//   npm --prefix local run build && node tests/local/e2e.mjs
// Starts tests/local/start-test-server.ts (the real program over the fake Graph and fake tokens, a temp data folder),
// then: /mordecai/ with no session shows "Open Mordecai from its icon"; the launch URL leads to the sign-in screen;
// "Sign in" leads to the Party overview, whose Coverage lists the three seeded reports; a deep link renders and still
// renders after a reload; "About Gestalt" says Gestalt isn't set up (the build-time flag is off); a proven stop, made as the launcher makes it from the record in the data folder, ends the
// program, and the open window then says Mordecai stopped, with the app set aside and no navigation. Asserts the Graph log holds GET /v1.0/me and a directReports request, the program logged no Copilot Studio call, every page request
// stayed on the program's origin (or api.github.com, blocked here), and no CSP violation or "Refused to" line.
// Playwright and Chromium come from tests/e2e/browser.mjs; the page clock is pinned like the harness's. Output (a
// screenshot on failure) goes to E2E_OUT, default tests/tools/default-out.mjs "e2e-local". No fixed sleeps.
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { answerIsProven, CONTROL_ROUTES, controlRequestHeaders, NONCE_BYTES, NONCE_HEADER, readRecord, RECORD_FILE } from "../../local/src/control.ts";
import { chromePath, loadCapture, pinClock, resolvePlaywright, TEST_NOW, TEST_TZ } from "../e2e/browser.mjs";
import { defaultOut } from "../tools/default-out.mjs";
import { loadSkins } from "../wording/skin-registry.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, "../..");
const OUT = process.env.E2E_OUT || defaultOut("e2e-local");
const WAIT_MS = 60_000;
fs.mkdirSync(OUT, { recursive: true });
if (!fs.existsSync(path.join(APP, "local/dist/index.html"))) {
  console.error("e2e: no local/dist/index.html. Build it first: npm --prefix local run build");
  process.exit(1);
}
const { START_SKIN } = await loadSkins();
const PARTY = START_SKIN.words.party.one;
const GUILDS = START_SKIN.words.guild.many;

let fails = 0;
const ok = (c, what) => {
  console.log(`${c ? "ok  " : "FAIL"} ${what}`);
  if (!c) fails++;
};

// 1. The test server, on a free port with a temp data folder.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-local-e2e-"));
const child = spawn(process.execPath, [path.join(HERE, "start-test-server.ts"), "--dir", dir], {
  cwd: APP,
  env: { ...process.env, MORDECAI_LOCAL_TEST: "1" },
  stdio: ["pipe", "pipe", "inherit"],
});
const first = await new Promise((resolve, reject) => {
  createInterface({ input: child.stdout }).once("line", resolve);
  child.once("exit", (code) => reject(new Error(`test server exited (${code})`)));
});
const { port, launchUrl } = JSON.parse(first);
const origin = `http://127.0.0.1:${port}`;
const exited = new Promise((resolve) => child.once("exit", resolve));
child.stdin.on("error", () => {}); // the program may have ended on its own (the stop step) before stdin closes

/** A control request as the launcher sends it: no Origin, no Sec-Fetch-Site; the answer's status and headers. */
const sendControl = (route, headers) =>
  new Promise((resolve, reject) => {
    const req = http.request(`${origin}${route.path}`, { method: route.method, headers }, (res) => {
      res.resume();
      res.on("end", () => resolve(res));
    });
    req.on("error", reject);
    req.end();
  });

const { chromium } = resolvePlaywright(await loadCapture(), APP);
const browser = await chromium.launch({ executablePath: chromePath(), args: ["--no-sandbox"] });
const violations = [];
const refused = [];
const outside = [];
let page;
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: TEST_TZ });
  await pinClock(ctx, TEST_NOW.getTime());
  await ctx.exposeBinding("__mordecaiCsp", (_source, line) => violations.push(line));
  await ctx.addInitScript(() => document.addEventListener("securitypolicyviolation", (e) => window.__mordecaiCsp(`${e.violatedDirective} ${e.blockedURI}`)));
  // Only the program's origin is reachable; the update check's api.github.com is blocked, anything else is recorded.
  await ctx.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(`${origin}/`)) return route.continue();
    if (!url.startsWith("https://api.github.com/")) outside.push(url);
    return route.abort();
  });
  page = await ctx.newPage();
  page.on("console", (m) => /Refused to/.test(m.text()) && refused.push(m.text()));

  // 2. The journey.
  await page.goto(`${origin}/mordecai/`);
  await page.getByRole("heading", { name: "Open Mordecai from its icon" }).waitFor({ timeout: WAIT_MS });
  ok(true, 'no session: "Open Mordecai from its icon"');

  await page.goto(launchUrl);
  await page.getByRole("heading", { name: "Sign in with your work account" }).waitFor({ timeout: WAIT_MS });
  ok(new URL(page.url()).pathname === "/mordecai/" && !page.url().includes("code="), "the launch URL lands on /mordecai/ without the code, at the sign-in screen");
  ok(!(await page.content()).includes("mordecai-session"), "no secret left in the page");

  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("heading", { name: `${PARTY} overview` }).waitFor({ timeout: WAIT_MS });
  ok(true, `"Sign in" leads to "${PARTY} overview"`);

  const missing = page.locator("h3", { hasText: "No profile yet" }).locator("xpath=..");
  await missing.getByText("Marcus Lee").waitFor({ timeout: WAIT_MS });
  const coverage = await missing.innerText();
  ok(["Avery Brooks", "Priya Shah", "Marcus Lee"].every((n) => coverage.includes(n)), "Coverage names the three seeded reports");

  await page.goto(`${origin}/mordecai/guilds`);
  await page.getByRole("heading", { level: 1, name: GUILDS }).waitFor({ timeout: WAIT_MS });
  ok(true, `a deep link (/mordecai/guilds) renders "${GUILDS}"`);
  await page.reload();
  await page.getByRole("heading", { level: 1, name: GUILDS }).waitFor({ timeout: WAIT_MS });
  ok(true, "the deep link renders again after a reload");

  // Gestalt, with the build-time flag off (the shipped gestalt.config.json names no agent): the existing "isn't set up" words.
  await page.getByRole("button", { name: "About Gestalt" }).click();
  await page.getByRole("heading", { name: "Gestalt isn't set up in your organization" }).waitFor({ timeout: WAIT_MS });
  ok(true, `"About Gestalt" says Gestalt isn't set up in your organization`);
  await page.keyboard.press("Escape");
  await page.getByRole("heading", { name: "Gestalt isn't set up in your organization" }).waitFor({ state: "hidden", timeout: WAIT_MS });

  // Stop, as the launcher does it: the key from the record, a proof for this port, then the window is looked at again.
  const record = readRecord(fs.readFileSync(path.join(dir, RECORD_FILE), "utf8"));
  ok(record?.port === port, "the record names the program's port number");
  const shown = page.url();
  const moves = [];
  page.on("framenavigated", (frame) => frame === page.mainFrame() && moves.push(frame.url()));
  const stop = CONTROL_ROUTES.stop;
  const asked = { method: stop.method, path: stop.path, port, time: Date.now(), nonce: crypto.randomBytes(NONCE_BYTES) };
  const headers = controlRequestHeaders(record.key, asked);
  const answer = await sendControl(stop, headers);
  ok(answer.statusCode === 200 && answerIsProven(record.key, { ...asked, nonce: headers[NONCE_HEADER] }, answer.headers, record.pid), "a proven stop is answered, and the answer is proven");
  await exited;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.getByRole("heading", { name: "Mordecai stopped on this computer" }).waitFor({ timeout: WAIT_MS });
  ok(await page.locator("#root").isHidden(), 'the window says "Mordecai stopped on this computer" and sets the app aside');
  ok(moves.length === 0 && page.url() === shown, `the window did not navigate (${moves.join(", ")})`);
  ok((await page.evaluate(() => sessionStorage.length)) === 0, "the window dropped its session secret and its account counter");
} catch (e) {
  ok(false, `journey: ${e instanceof Error ? e.message.split("\n")[0] : e}`);
  if (page) await page.screenshot({ path: path.join(OUT, "failure.png"), fullPage: true }).catch(() => {});
} finally {
  await browser.close();
  if (child.exitCode === null) child.stdin.end();
  await exited;
}

// 3. What went over the wire and what the browser refused.
const graphLog = fs.readFileSync(path.join(dir, "graph-log.jsonl"), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
ok(graphLog.some((e) => e.method === "GET" && e.path === "/v1.0/me"), "the Graph log has GET /v1.0/me");
ok(graphLog.some((e) => e.method === "GET" && /\/directReports$/.test(e.path)), "the Graph log has a directReports request");
const programOps = fs.readFileSync(path.join(dir, "program.log"), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.event === "op");
ok(programOps.length > 0 && !programOps.some((e) => e.op?.startsWith("microsoftcopilotstudio.")), `the program logged the app's operations and no Copilot Studio call (${programOps.length} operations)`);
ok(outside.length === 0, `every page request went to ${origin} or api.github.com (${outside.slice(0, 3).join(", ")})`);
ok(violations.length === 0, `zero securitypolicyviolation events (${violations.slice(0, 3).join("; ")})`);
ok(refused.length === 0, `zero "Refused to" console lines (${refused.slice(0, 2).join("; ")})`);
if (fails) {
  console.log(`e2e: ${fails} failed (output in ${OUT})`);
  process.exit(1);
}
console.log("e2e ok");
