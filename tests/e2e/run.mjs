// Runs the e2e specs in tests/e2e/specs on one browser with N parallel workers.
//   node tests/e2e/run.mjs ["term|term"] [--changed] [--list]
// A term that is a spec's name (its file name without .mjs) or a run's name ("<spec>@<skin id>") runs that spec whole.
// Any other term is part of a step's name, and a spec with a matching step also runs every step before its last match,
// so the step gets its setup. A term that tests nothing fails. --changed picks the specs your changes touch, and a term
// narrows those. With a term, the picks are printed first; --list prints them and stops before any browser or dev server starts.
// E2E_WORKERS (default: CPU count, max 4), E2E_OUT (default <tmpdir>/mordecai-e2e-<8 hex of this checkout's path>; keep it outside the app folder).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { HERE, APP, OUT, EXPECTED_ERRORS, START_SKIN, startHarness, createRun, learnStepNames } from "./harness.mjs";

const args = process.argv.slice(2);
const CHANGED = args.includes("--changed");
const LIST = args.includes("--list");
const TERM = args.find((a) => !a.startsWith("--")) || "";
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

/**
 * What `term` picks among `runs` (every run, or the ones --changed picked): run name -> the steps it runs, each marked
 * `setup` when it runs only because a later step matched, or null for a run that runs whole. A part equal to a spec's
 * or a run's name (any case, spaces trimmed) picks those runs whole and matches no step. Any other part is part of a
 * step's name (any case), and a run with a matching step runs every step up to its last match. `unmatchedParts` lists
 * the parts that match no spec, run or step name in any spec. A blank part (a stray "|") would match every step, so it throws.
 */
async function termPicks(term, runs) {
  const parts = term.split("|");
  if (parts.some((p) => !p.trim())) throw new Error(`"${term}" has a blank part, which would match every step: drop the stray "|"`);
  const named = (part, s) => [s.spec, s.name].some((n) => n.toLowerCase() === part.trim().toLowerCase());
  const runParts = parts.filter((p) => all.some((s) => named(p, s)));
  const stepParts = parts.filter((p) => !runParts.includes(p));
  const inStep = (part, step) => step.toLowerCase().includes(part.toLowerCase());
  const matches = (step) => stepParts.some((p) => inStep(p, step));
  const names = new Map();
  if (stepParts.length) {
    for (const s of all) {
      try { names.set(s.name, await learnStepNames(s.steps, s.skin)); } catch (e) { throw new Error(`can't learn the step names of ${s.name}: ${e.message}`); }
    }
  }
  const everyStep = [...names.values()].flat();
  const unmatchedParts = stepParts.filter((p) => !everyStep.some((n) => inStep(p, n)));
  const picks = new Map();
  for (const s of runs) {
    if (runParts.some((p) => named(p, s))) { picks.set(s.name, null); continue; }
    const steps = names.get(s.name) ?? [];
    const last = steps.findLastIndex(matches);
    if (last >= 0) picks.set(s.name, steps.slice(0, last + 1).map((name) => ({ name, setup: !matches(name) })));
  }
  return { picks, unmatchedParts, names };
}

// With a term: run name -> the names of the steps it runs, or null to run it whole. Runs it leaves out don't start.
const plan = new Map();
if (TERM) {
  const { picks, unmatchedParts, names } = await termPicks(TERM, picked).catch((e) => { console.error(`e2e: ${e.message}`); process.exit(1); });
  if (unmatchedParts.length) {
    console.error(`e2e: no spec, run or step name matches ${unmatchedParts.map((p) => `"${p}"`).join(", ")}, so nothing would be tested.`);
    process.exit(1);
  }
  if (!picks.size) {
    console.error(`e2e: "${TERM}" leaves no run to start: it matches none of the runs --changed picked.`);
    process.exit(1);
  }
  console.log(`"${TERM}" picks ${picks.size} run${picks.size === 1 ? "" : "s"}:`);
  for (const [name, steps] of picks) {
    plan.set(name, steps && steps.map((st) => st.name));
    if (!steps) { console.log(`  ${name}: whole spec`); continue; }
    console.log(`  ${name}: ${steps.length} of ${names.get(name).length} steps`);
    for (const st of steps) console.log(`    ${st.setup ? "(setup) " : ""}${st.name}`);
  }
  picked = picked.filter((s) => plan.has(s.name));
}

if (LIST) process.exit(0);

const timings = (() => { try { return JSON.parse(fs.readFileSync(TIMINGS, "utf8")); } catch { return {}; } })();
// Longest first; specs with no timing yet go first too.
const queue = [...picked].sort((a, b) => (timings[b.name] ?? Infinity) - (timings[a.name] ?? Infinity) || a.name.localeCompare(b.name));
console.log(`Running ${queue.length} spec(s) on ${Math.min(WORKERS, queue.length)} worker(s): ${queue.map((s) => s.name).join(", ")}\n`);

const h = await startHarness();
const results = [], consoleErrors = [], took = {};
const t0 = Date.now();
async function worker() {
  for (let s = queue.shift(); s; s = queue.shift()) {
    const run = createRun(h, s.name, plan.get(s.name) ?? null, s.skin);
    const t = Date.now();
    try { await s.steps(run.api); } catch (e) { run.results.push({ test: s.name, ok: false, what: `spec threw: ${String(e.message || e).split("\n")[0]}` }); }
    // A picked step the run never came to fails: nothing tested is not a pass.
    for (const name of run.unreached()) run.results.push({ test: name, ok: false, what: "picked, but the run never reached it" });
    await run.closeAll();
    took[s.name] = Date.now() - t;
    results.push(...run.results.map((r) => ({ spec: s.name, ...r })));
    consoleErrors.push(...run.consoleErrors.map((e) => `[${s.name}] ${e}`));
  }
}
await Promise.all(Array.from({ length: WORKERS }, worker));
await h.close();

// Only full-spec timings are worth keeping for ordering.
if (!TERM) fs.writeFileSync(TIMINGS, JSON.stringify({ ...timings, ...took }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\nspec times: ${Object.entries(took).sort((a, b) => b[1] - a[1]).map(([n, ms]) => `${n} ${(ms / 1000).toFixed(0)}s`).join(", ")}; wall ${((Date.now() - t0) / 1000).toFixed(0)}s`);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) console.log(failed.map((f) => ` - [${f.test}] ${f.what}`).join("\n"));
const realErrors = consoleErrors.filter((e) => !EXPECTED_ERRORS.test(e));
console.log(`console errors (unexpected): ${realErrors.length}`);
realErrors.slice(0, 15).forEach((e) => console.log("  " + e));
fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify({ results, consoleErrors }, null, 2));
process.exit(failed.length ? 1 : 0);
