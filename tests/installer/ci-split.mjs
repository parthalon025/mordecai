#!/usr/bin/env node
// The CI split of the Windows installer harness (spec #394): which GitHub-hosted Windows machine runs which scenario, and
// whether a scenario passed. The harness itself (run.ps1, harness.psm1, scenarios.ps1) is not touched: this module uses only
// its entry, `run.ps1 -List` and `run.ps1 -Scenario <name>`, and its exit codes.
//
//   node tests/installer/ci-split.mjs machines             the machine numbers, as JSON, for the CI matrix ([1,2,...,MACHINES])
//   node tests/installer/ci-split.mjs not-on-hosted        the not-on-hosted list, one line per entry with its reason
//   node tests/installer/ci-split.mjs run --machine <k>    reads run.ps1 -List, prints machine k's share and runs it
//
// The share: the first word of each -List line is a scenario's name; the names, sorted, less the not-on-hosted list, go round
// the machines in turn (the i-th name, counting from 0, to machine (i mod MACHINES) + 1), so every listed scenario runs on
// exactly one machine and a new one needs no edit here. The pass rule is the harness's own: exit 0 (green as expected), or
// exit 1 with an output line that starts with "EXPECTED:" (red as expected). Only the start of a line counts: the harness
// prints "UNEXPECTED: ..." for a mismatch, and the dialogs it answers can hold any words. Everything else fails.
// Node's built-in modules only, so the gate's installer lint can call it and the Windows machines need nothing installed.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/** How many GitHub-hosted Windows machines share the scenarios. The one place the count lives (spec #394, "The machine count is 6"). */
export const MACHINES = 6;

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RUN_PS1 = path.join(HERE, "run.ps1");
/** The scenarios that cannot run on a hosted machine, each with its reason. The landing runs them locally. */
export const NOT_ON_HOSTED_FILE = path.join(HERE, "not-on-hosted.json");

/** run.ps1's exit codes at a glance, for the failure line; exitMeaning below says each one in the same words. Keep the two together. */
const EXIT_LEGEND = "0 green, 1 red, 2 the harness failed, 3 not what the scenario expects";

/** What each of the harness's exit codes means, in the words the failure line uses. */
export function exitMeaning(code) {
  switch (code) {
    case 0: return "green";
    case 1: return "red, with no line that starts with EXPECTED:";
    case 2: return "the harness failed";
    case 3: return "not what the scenario expects";
    default: return code === null ? "the run was stopped before it ended" : "an exit code the harness never gives";
  }
}

/** The scenario names in `run.ps1 -List` text: the first word of each line that isn't blank. Refuses an empty list and a name listed twice. */
export function scenarioNames(listText) {
  const names = String(listText).split(/\r?\n/).map((l) => l.trim().split(/\s+/)[0]).filter(Boolean);
  if (names.length === 0) throw new Error("run.ps1 -List printed no scenario.");
  const twice = names.filter((n, i) => names.indexOf(n) !== i);
  if (twice.length) throw new Error(`run.ps1 -List names ${[...new Set(twice)].join(", ")} more than once.`);
  return names;
}

/**
 * The not-on-hosted list, checked against the listed scenarios: an array of { scenario, reason }. Refuses an entry with no
 * reason, one listed twice, and, when `names` is given, one that names no listed scenario (a renamed or deleted scenario
 * would leave a stale entry that hides nothing).
 */
export function checkNotOnHosted(entries, names) {
  if (!Array.isArray(entries)) throw new Error("The not-on-hosted list must be an array of { scenario, reason }.");
  const seen = new Set();
  for (const e of entries) {
    const scenario = typeof e?.scenario === "string" ? e.scenario.trim() : "";
    if (!scenario) throw new Error("A not-on-hosted entry names no scenario.");
    if (typeof e.reason !== "string" || !e.reason.trim()) throw new Error(`The not-on-hosted entry ${scenario} gives no reason.`);
    if (seen.has(scenario)) throw new Error(`The not-on-hosted list names ${scenario} twice.`);
    seen.add(scenario);
    if (names && !names.includes(scenario)) throw new Error(`The not-on-hosted entry ${scenario} names no listed scenario.`);
  }
  return entries.map((e) => ({ scenario: e.scenario.trim(), reason: e.reason.trim() }));
}

/** The not-on-hosted list in this repository (not-on-hosted.json). */
export function readNotOnHosted(file = NOT_ON_HOSTED_FILE) {
  return checkNotOnHosted(JSON.parse(fs.readFileSync(file, "utf8")));
}

/** Machine k's share (k from 1 to machines) of the scenarios that `run.ps1 -List` printed, less the not-on-hosted list. */
export function share(listText, notOnHosted, k, machines = MACHINES) {
  if (!Number.isInteger(machines) || machines < 1) throw new Error(`The machine count must be a whole number from 1 up, not ${machines}.`);
  if (!Number.isInteger(k) || k < 1 || k > machines) throw new Error(`There is no machine ${k} of ${machines}.`);
  const names = scenarioNames(listText);
  const left = new Set(checkNotOnHosted(notOnHosted, names).map((e) => e.scenario));
  const sorted = names.filter((n) => !left.has(n)).sort();
  return sorted.filter((_, i) => i % machines === k - 1);
}

/** The pass rule: exit 0, or exit 1 with an output line that starts with "EXPECTED:". */
export function passed(code, output) {
  if (code === 0) return true;
  return code === 1 && /^EXPECTED:/m.test(String(output).replace(/\r/g, ""));
}

/** The machine numbers, 1 to `machines`, for the CI matrix. */
export function machineNumbers(machines = MACHINES) {
  return Array.from({ length: machines }, (_, i) => i + 1);
}

/** The not-on-hosted list as printed: one line per entry with its reason, or a line saying it is empty. */
export function notOnHostedLines(entries) {
  if (entries.length === 0) return ["The not-on-hosted list is empty: CI runs every listed Windows scenario."];
  return [
    `Not on hosted machines (${entries.length}; the landing runs these locally):`,
    ...entries.map((e) => `  ${e.scenario}: ${e.reason}`),
  ];
}

// One scenario through the harness's entry: its output shown as it comes and kept for the pass rule.
function runScenario(name) {
  return new Promise((resolve) => {
    const child = spawn("pwsh", ["-NoProfile", "-File", RUN_PS1, "-Scenario", name], { stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    const keep = (chunk) => { output += chunk; process.stdout.write(chunk); };
    child.stdout.setEncoding("utf8").on("data", keep);
    child.stderr.setEncoding("utf8").on("data", keep);
    child.on("error", (err) => { output += `\n${err.message}`; });
    child.on("close", (code) => resolve({ code, output }));
  });
}

async function runShare(k) {
  const list = spawnSync("pwsh", ["-NoProfile", "-File", RUN_PS1, "-List"], { encoding: "utf8" });
  if (list.status !== 0) {
    process.stdout.write(`${list.stdout ?? ""}${list.stderr ?? ""}`);
    console.log(`::error::run.ps1 -List exited ${list.status}${list.error ? ` (${list.error.message})` : ""}, so this machine has no list to share.`);
    return 2;
  }
  const names = scenarioNames(list.stdout);
  const notOnHosted = checkNotOnHosted(readNotOnHosted(), names);
  const mine = share(list.stdout, notOnHosted, k);
  console.log(`run.ps1 -List names ${names.length} scenarios; ${notOnHosted.length} not on hosted machines; machine ${k} of ${MACHINES} runs ${mine.length}:`);
  for (const n of mine) console.log(`  ${n}`);
  for (const l of notOnHostedLines(notOnHosted)) console.log(l);

  const failed = [];
  for (const name of mine) {
    console.log(`::group::${name}`);
    const { code, output } = await runScenario(name);
    console.log("::endgroup::");
    if (passed(code, output)) console.log(`Windows scenario ${name} passed (exit ${code}).`);
    else {
      failed.push(`${name} (exit ${code})`);
      console.log(`::error::Windows scenario ${name} exited ${code} (${exitMeaning(code)}; ${EXIT_LEGEND}). Its log is in this machine's artifact.`);
    }
  }
  console.log(`Machine ${k} of ${MACHINES}: ${mine.length} scenarios, ${mine.length - failed.length} passed, ${failed.length} failed${failed.length ? `: ${failed.join(", ")}` : ""}.`);
  return failed.length ? 1 : 0;
}

async function main(argv) {
  const [command, ...rest] = argv;
  if (command === "machines") { console.log(JSON.stringify(machineNumbers())); return 0; }
  if (command === "not-on-hosted") { for (const l of notOnHostedLines(readNotOnHosted())) console.log(l); return 0; }
  if (command === "run") {
    const at = rest.indexOf("--machine");
    const k = at >= 0 ? Number(rest[at + 1]) : NaN;
    if (!Number.isInteger(k) || k < 1 || k > MACHINES) { console.log(`::error::run needs --machine <1 to ${MACHINES}>, not ${rest.join(" ") || "nothing"}.`); return 2; }
    return runShare(k);
  }
  console.log("Usage: node tests/installer/ci-split.mjs machines | not-on-hosted | run --machine <k>");
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (err) => { console.log(`::error::${err.message}`); process.exitCode = 2; });
}
