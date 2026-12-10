// Runs the e2e specs in tests/e2e/specs on one browser with N parallel workers.
//   node tests/e2e/run.mjs ["step a|step b"] [--changed] [--list] [--save-counts] [--compare-counts]
// --list prints the picked specs and stops before any browser starts.
// --save-counts saves each journey's count of connector operations as a baseline (E2E_COUNTS, default <E2E_OUT>/connector-counts.json);
// --compare-counts fails the run when a later run's counts differ from it, naming the journey and the operation. Order is not compared.
// Capture from a clean checkout of main before an area move and compare after it: tests/README.md, "Connector-operation counts".
// E2E_WORKERS (default: CPU count, max 4), E2E_OUT (default <tmpdir>/mordecai-e2e-<8 hex of this checkout's path>; keep it outside the app folder).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { HERE, APP, OUT, EXPECTED_ERRORS, START_SKIN, startHarness, createRun } from "./harness.mjs";
import { compareCounts, describeDifference, loadBaseline, newCounts, saveBaseline, widenBaseline } from "./connector-counts.mjs";

const args = process.argv.slice(2);
const CHANGED = args.includes("--changed");
const LIST = args.includes("--list");
const SAVE_COUNTS = args.includes("--save-counts");
const COMPARE_COUNTS = args.includes("--compare-counts");
const ONLY = args.find((a) => !a.startsWith("--")) || "";
const COUNTS = process.env.E2E_COUNTS || path.join(OUT, "connector-counts.json");
const WORKERS = Math.max(1, Number(process.env.E2E_WORKERS || Math.min(4, os.cpus().length)));
const SPECS = path.join(HERE, "specs");
const TIMINGS = path.join(OUT, "timings.json");
// Changing any of these can break every page, so they select every spec.
const GLOBAL = ["src/components/app-shell.tsx", "src/routes.tsx", "src/lib/features.ts", "tests/e2e/harness.mjs", "tests/e2e/run.mjs"];

const all = [];
for (const f of fs.readdirSync(SPECS).filter((f) => f.endsWith(".mjs") && !f.startsWith("_")).sort()) {
  const mod = await import(pathToFileURL(path.join(SPECS, f)).href);
  // A spec that exports `skins` (Skin ids) runs once per Skin: "<spec>" on the registry's start Skin, "<spec>@<id>" on another.
  for (const skin of mod.skins || [START_SKIN.id]) all.push({ name: f.replace(/\.mjs$/, "") + (skin === START_SKIN.id ? "" : `@${skin}`), spec: f.replace(/\.mjs$/, ""), skin, covers: mod.covers || [], steps: mod.steps });
}

function changedFiles() {
  // E2E_CHANGED_FILES="a,b" stands in for git (dry-runs of the selection).
  if (process.env.E2E_CHANGED_FILES) return process.env.E2E_CHANGED_FILES.split(",").map((f) => f.trim()).filter(Boolean);
  const git = (...a) => execFileSync("git", a, { cwd: APP, encoding: "utf8" }).split("\n").filter(Boolean);
  return [...new Set([...git("diff", "--name-only", "HEAD"), ...git("ls-files", "--others", "--exclude-standard")])];
}

// Whether specs/<spec>.mjs imports the shared helper `helper` ("./<helper>").
const importsHelper = (spec, helper) => fs.readFileSync(path.join(SPECS, `${spec}.mjs`), "utf8").includes(`"./${helper}"`);

// The counts options fail before any browser starts when they cannot work: a missing baseline, or one from another main.
const git = (...a) => execFileSync("git", a, { cwd: APP, encoding: "utf8" }).trim();
let baseline;
if (SAVE_COUNTS && COMPARE_COUNTS) { console.error("Pick one: --save-counts or --compare-counts."); process.exit(2); }
if (SAVE_COUNTS) {
  const dirty = git("status", "--porcelain", "--untracked-files=no");
  if (dirty) { console.error(`A baseline is captured from a clean checkout of main, and this one has uncommitted changes:\n${dirty}`); process.exit(2); }
}
if (COMPARE_COUNTS) {
  try { baseline = loadBaseline(COUNTS); } catch (e) { console.error(e.message); process.exit(2); }
  // A baseline holds only for the main it was captured from: this checkout must be built on that commit.
  try { git("merge-base", "--is-ancestor", baseline.commit, "HEAD"); } catch {
    console.error(`The baseline at ${COUNTS} was captured from ${baseline.commit}, and this checkout is not built on it. Capture a new baseline from the main this branch started from.`);
    process.exit(2);
  }
}

let picked = all;
if (CHANGED) {
  const files = changedFiles();
  const why = new Map();
  const add = (name, reason) => { if (!why.has(name)) why.set(name, []); why.get(name).push(reason); };
  const global = files.filter((f) => GLOBAL.includes(f));
  if (global.length) for (const s of all) add(s.name, `global: ${global.join(", ")}`);
  for (const s of all) {
    if (s.name === "smoke") { add(s.name, "always"); continue; }
    if (files.includes(`tests/e2e/specs/${s.spec}.mjs`)) add(s.name, "spec changed");
    for (const f of files) { const g = s.covers.find((c) => path.matchesGlob(f, c)); if (g) add(s.name, `${f} ~ ${g}`); }
  }
  // A changed shared helper (specs/_*.mjs) picks every spec that imports it, whatever its covers say.
  for (const f of files.filter((f) => path.dirname(f) === "tests/e2e/specs" && /^_.*\.mjs$/.test(path.basename(f)))) {
    for (const s of all) if (importsHelper(s.spec, path.basename(f))) add(s.name, `imports ${f}`);
  }
  console.log(`--changed: ${files.length} changed file(s)`);
  picked = all.filter((s) => why.has(s.name));
  for (const s of picked) console.log(`  ${s.name}: ${[...new Set(why.get(s.name))].slice(0, 4).join("; ")}${why.get(s.name).length > 4 ? "; …" : ""}`);
  const unmatched = files.filter((f) => f.startsWith("src/") && !GLOBAL.includes(f) && !all.some((s) => s.covers.some((c) => path.matchesGlob(f, c))));
  if (unmatched.length) console.log(`  (no spec covers: ${unmatched.join(", ")})`);
}

if (LIST) process.exit(0);

const timings = (() => { try { return JSON.parse(fs.readFileSync(TIMINGS, "utf8")); } catch { return {}; } })();
// Longest first; specs with no timing yet go first too.
const queue = [...picked].sort((a, b) => (timings[b.name] ?? Infinity) - (timings[a.name] ?? Infinity) || a.name.localeCompare(b.name));
console.log(`Running ${queue.length} spec(s) on ${Math.min(WORKERS, queue.length)} worker(s): ${queue.map((s) => s.name).join(", ")}\n`);

const h = await startHarness();
const results = [], consoleErrors = [], took = {}, counts = newCounts();
const t0 = Date.now();
async function worker() {
  for (let s = queue.shift(); s; s = queue.shift()) {
    const run = createRun(h, s.name, ONLY, s.skin);
    const t = Date.now();
    try { await s.steps(run.api); } catch (e) { run.results.push({ test: s.name, ok: false, what: `spec threw: ${String(e.message || e).split("\n")[0]}` }); }
    await run.closeAll();
    took[s.name] = Date.now() - t;
    results.push(...run.results.map((r) => ({ spec: s.name, ...r })));
    consoleErrors.push(...run.consoleErrors.map((e) => `[${s.name}] ${e}`));
    Object.assign(counts, run.counts);
  }
}
await Promise.all(Array.from({ length: WORKERS }, worker));
await h.close();

// Only full-spec timings are worth keeping for ordering.
if (!ONLY) fs.writeFileSync(TIMINGS, JSON.stringify({ ...timings, ...took }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\nspec times: ${Object.entries(took).sort((a, b) => b[1] - a[1]).map(([n, ms]) => `${n} ${(ms / 1000).toFixed(0)}s`).join(", ")}; wall ${((Date.now() - t0) / 1000).toFixed(0)}s`);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) console.log(failed.map((f) => ` - [${f.test}] ${f.what}`).join("\n"));
const realErrors = consoleErrors.filter((e) => !EXPECTED_ERRORS.test(e));
console.log(`console errors (unexpected): ${realErrors.length}`);
realErrors.slice(0, 15).forEach((e) => console.log("  " + e));
fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify({ results, consoleErrors }, null, 2));

// Connector-operation counts. A step that failed stopped partway, so its counts are not a baseline.
let countsFailed = false;
if (SAVE_COUNTS) {
  if (failed.length) { console.log("\nNot saving connector-operation counts: a run with failed checks is not a baseline."); countsFailed = true; }
  else {
    // A second capture from the same main widens any count that varied between runs; one from another main starts over.
    const commit = git("rev-parse", "HEAD");
    let prior = null;
    try { prior = loadBaseline(COUNTS); } catch { /* none yet */ }
    const same = prior?.commit === commit;
    const captures = same ? prior.captures + 1 : 1;
    saveBaseline(COUNTS, { commit, captures, counts: widenBaseline(same ? prior.counts : null, counts) });
    console.log(`\nSaved ${Object.keys(counts).length} journeys' connector-operation counts to ${COUNTS} (capture ${captures} from ${commit.slice(0, 7)}${prior && !same ? `, replacing one from ${prior.commit.slice(0, 7)}` : ""})`);
  }
}
if (COMPARE_COUNTS) {
  const differences = compareCounts(baseline.counts, counts, { full: !ONLY && !CHANGED });
  console.log(`\nconnector-operation counts against ${baseline.commit.slice(0, 7)} (${baseline.captures} capture${baseline.captures === 1 ? "" : "s"}): ${differences.length} difference(s)`);
  differences.forEach((d) => console.log(" - " + describeDifference(d)));
  countsFailed = differences.length > 0;
}
process.exit(failed.length || countsFailed ? 1 : 0);
