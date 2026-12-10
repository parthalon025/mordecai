// The browser a test drives, found without side effects: the test clock, the App Builder skill's capture helpers
// when present, Playwright, Chromium, and the clock pinned in each page. Shared by the e2e harness
// (tests/e2e/harness.mjs) and the On this computer journey (tests/local/e2e.mjs); importing it starts and writes nothing.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

/** The one test clock: every browser context starts at this instant (America/Chicago) and time runs on from it.
 *  Fixtures and checks derive dates from it. E2E_NOW (any Date-parsable string) moves it. */
export const TEST_TZ = "America/Chicago";
export const TEST_NOW = new Date(process.env.E2E_NOW || "2026-10-15T15:00:00-05:00");
if (Number.isNaN(TEST_NOW.getTime())) throw new Error(`E2E_NOW is not a date: ${process.env.E2E_NOW}`);

// Playwright helpers ship with the App Builder skill, whose folder moves between sessions:
// CAPTURE_MJS wins, else search /opt/workspace-config/.github for app-generation/references/visual-qa/capture.mjs.
// Without it (a plain clone, Windows) the caller starts the app and Playwright is found below.
export const findCapture = () => {
  if (process.env.CAPTURE_MJS) return process.env.CAPTURE_MJS;
  const root = "/opt/workspace-config/.github", tail = "app-generation/references/visual-qa/capture.mjs";
  const q = [root];
  for (let depth = 0; q.length && depth < 4; depth++) for (const d of q.splice(0)) {
    if (fs.existsSync(path.join(d, tail))) return pathToFileURL(path.join(d, tail)).href;
    try { for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) q.push(path.join(d, e.name)); } catch { /* unreadable */ }
  }
  return null;
};

/** The capture helpers module, or null when there is none. A CAPTURE_MJS given as a plain path (not a file: URL) must still import on Windows. */
export async function loadCapture() {
  const capturePath = findCapture();
  return capturePath ? import(/^[a-z]:[\\/]/i.test(capturePath) || capturePath.startsWith("/") ? pathToFileURL(capturePath).href : capturePath) : null;
}

/** Playwright: the App Builder skill's copy (`capture`), else one installed in `app`, else the global npm one. */
export function resolvePlaywright(capture, app) {
  if (capture) return capture.resolvePlaywright();
  const tries = [app];
  try { tries.push(path.join(execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", ["root", "-g"], { encoding: "utf8", shell: process.platform === "win32" }).trim(), "/")); } catch { /* no npm */ }
  for (const dir of tries) {
    for (const name of ["playwright", "playwright-core"]) {
      try { return createRequire(path.join(dir, "x.js"))(name); } catch { /* try the next */ }
    }
  }
  throw new Error("Playwright not found: install it (npm i -g playwright) or set CAPTURE_MJS");
}

/**
 * Chromium: E2E_CHROME wins, then the App Builder image's copy, else Playwright's own download
 * (npx playwright install chromium), which is where Windows and macOS runs find it.
 */
export function chromePath() {
  if (process.env.E2E_CHROME) return process.env.E2E_CHROME;
  const baked = `${process.env.AETHER_DOCGEN_BROWSERS_PATH || "/opt/docgen-browsers"}/chromium-1208/chrome-linux64/chrome`;
  return fs.existsSync(baked) ? baked : undefined;
}

/**
 * Pinned clock: Date starts at `now` (ms) and keeps running. Only Date moves; timers, requestAnimationFrame
 * and performance.now stay real (Playwright's clock.install fakes those too and stalls the app's animations).
 */
export function pinClock(ctx, now) {
  return ctx.addInitScript((pin) => {
    const Real = Date, offset = pin - Real.now();
    class Pinned extends Real {
      constructor(...a) { if (a.length) super(...a); else super(Real.now() + offset); }
      static now() { return Real.now() + offset; }
    }
    Object.defineProperty(Pinned, "name", { value: "Date" });
    globalThis.Date = Pinned;
  }, now);
}
