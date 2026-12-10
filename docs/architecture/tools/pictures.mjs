// Turns the map previews (docs/architecture/mordecai_architecture_0.1_previews/*.svg) into the PNG pictures that
// README.md shows (docs/architecture/images/*.png). render.py runs this after it draws the maps, so the README
// pictures never fall behind the maps. Run it on its own with: node docs/architecture/tools/pictures.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const ARCH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ARCH, "mordecai_architecture_0.1_previews");
const OUT = path.join(ARCH, "images");

/** Playwright from this repository, else the global npm one (the same search as tests/e2e/harness.mjs). */
function playwright() {
  const dirs = [path.resolve(ARCH, "../..")];
  try { dirs.push(execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", ["root", "-g"], { encoding: "utf8", shell: process.platform === "win32" }).trim()); } catch { /* no npm */ }
  for (const dir of dirs) {
    for (const name of ["playwright", "playwright-core"]) {
      try { return createRequire(path.join(dir, "x.js"))(name); } catch { /* try the next */ }
    }
  }
  throw new Error("Playwright not found: install it (npm i -g playwright)");
}

const { chromium } = playwright();
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1800, height: 1300 }, deviceScaleFactor: 1 });
const svgs = fs.readdirSync(SRC).filter((f) => f.endsWith(".svg")).sort();
for (const f of svgs) {
  await page.goto(pathToFileURL(path.join(SRC, f)).href);
  await page.screenshot({ path: path.join(OUT, f.replace(/\.svg$/, ".png")) });
}
await browser.close();
console.log(`${svgs.length} pictures written to docs/architecture/images`);
