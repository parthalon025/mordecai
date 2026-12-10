// node tests/e2e/term-selection.test.mjs
// Pins what `run.mjs "<term|term>" --list` picks (prints the picks, starts no browser or dev server):
// a spec's name runs that spec whole, any other term matches step names and also runs the earlier steps of its spec.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadSkins } from "../wording/skin-registry.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SPECS = path.join(HERE, "specs");
const { SKINS, START_SKIN } = await loadSkins();
let bad = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) bad++; };

// What the runner picks for a term: run name -> { whole, steps: [{ name, setup }] }, read from the lines after "<term>" picks.
// A Chromium that doesn't exist proves no browser starts.
const picks = (term, { changed } = {}) => {
  const env = { ...process.env, E2E_CHROME: path.join(HERE, "no-such-chrome") };
  if (changed) env.E2E_CHANGED_FILES = changed.join(",");
  const args = [path.join(HERE, "run.mjs"), term, ...(changed ? ["--changed"] : []), "--list"];
  const r = spawnSync("node", args, { encoding: "utf8", env, timeout: 60_000 });
  const runs = new Map();
  let run = null, inPicks = false;
  for (const line of r.stdout.split("\n")) {
    if (/^".*" picks \d+ run/.test(line)) { inPicks = true; continue; }
    if (!inPicks) continue;
    const head = /^ {2}(\S+): (whole spec|(\d+) of (\d+) steps)$/.exec(line);
    if (head) { run = { whole: head[2] === "whole spec", steps: [] }; runs.set(head[1], run); continue; }
    const stepLine = /^ {4}(\(setup\) )?(.+)$/.exec(line);
    if (stepLine && run) { run.steps.push({ name: stepLine[2], setup: !!stepLine[1] }); continue; }
    inPicks = false;
  }
  return { runs, status: r.status, out: `${r.stdout}${r.stderr}` };
};

// A spec's steps in source order, from the literal names in its file: the party spec names every step with a literal.
const literalSteps = (spec) => [...fs.readFileSync(path.join(SPECS, `${spec}.mjs`), "utf8").matchAll(/\bstep\("((?:[^"\\]|\\.)*)"/g)].map((m) => JSON.parse(`"${m[1]}"`));
const party = literalSteps("party");
const builtIn = party.findIndex((n) => n.startsWith("Built-in agent"));
// The party steps through the first "Built-in agent" step, the last one picked and the others as its setup.
const throughBuiltIn = party.slice(0, builtIn + 1).map((name, i) => ({ name, setup: i < builtIn }));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

{
  const { runs, status } = picks("agent");
  check("a spec's name picks that spec whole", status === 0 && runs.get("agent")?.whole === true);
  check("a spec's name picks no step of any other spec", [...runs.keys()].join() === "agent");
}
{
  const { runs, status } = picks("Built-in agent");
  check("the party spec has steps before and after its Built-in agent step", builtIn > 0 && builtIn < party.length - 1);
  check("a step's name picks only the spec that has it", status === 0 && [...runs.keys()].join() === "party");
  check("it runs every step before the match as setup, the match itself, and none after", runs.get("party")?.whole === false && same(runs.get("party").steps, throughBuiltIn));
  const cased = picks("built-in AGENT");
  check("step names are matched in any case", cased.status === 0 && same(cased.runs.get("party")?.steps, throughBuiltIn));
}
{
  // A term that matches several steps of one spec runs through the last of them: the first match is not where it stops.
  const term = "agent:";
  const hit = (n) => n.toLowerCase().includes(term);
  const last = party.findLastIndex(hit);
  const { runs, status } = picks(term);
  check(`the party spec has two or more "${term}" steps, and a step after the last`, party.filter(hit).length >= 2 && party.findIndex(hit) < last && last < party.length - 1);
  check("a term matching several steps runs through the last match, with only the matches unmarked, and none after", status === 0 && same(runs.get("party")?.steps, party.slice(0, last + 1).map((name) => ({ name, setup: !hit(name) }))));
}
{
  // On any but the start Skin a step's name ends with the Skin's name in brackets, so a term can pick a Skin's runs by it.
  const other = SKINS.find((s) => s.id !== START_SKIN.id);
  const { runs, status } = picks(`(${other.name})`);
  const steps = [...runs.values()].flatMap((r) => r.steps);
  check(`"(${other.name})" picks only runs on that Skin, every step of each`, status === 0 && runs.size > 0 && [...runs.keys()].every((n) => n.endsWith(`@${other.id}`)) && steps.every((st) => !st.setup && st.name.endsWith(` (${other.name})`)));
}
{
  // "party" is also part of step names in other specs (party-read, boss-raid, guilds, onboarding…).
  const others = fs.readdirSync(SPECS).filter((f) => f.endsWith(".mjs") && !f.startsWith("_") && f !== "party.mjs").map((f) => f.replace(/\.mjs$/, ""));
  const { runs, status } = picks("party");
  check("other specs have steps named with the word party", others.some((s) => literalSteps(s).some((n) => /party/i.test(n))));
  check("a spec's name that other specs' steps share picks only that spec, whole", status === 0 && [...runs.keys()].join() === "party" && runs.get("party").whole);
}
{
  // A Boss Rooms spec runs once per registered Skin: "<spec>" on the start Skin, "<spec>@<id>" on each other.
  const want = SKINS.map((s) => (s.id === START_SKIN.id ? "boss-raid" : `boss-raid@${s.id}`));
  const bare = picks("boss-raid");
  check("a spec that runs on several Skins has more than one run", want.length > 1);
  check("its bare name picks every one of its Skin runs, whole", bare.status === 0 && same([...bare.runs.keys()].sort(), [...want].sort()) && [...bare.runs.values()].every((r) => r.whole));
  const other = want.find((n) => n.includes("@"));
  const one = picks(other);
  check("<spec>@<skin id> picks only that run, whole", one.status === 0 && [...one.runs.keys()].join() === other && one.runs.get(other).whole);
  check("spec names are matched in any case, spaces trimmed", same([...picks(" Boss-Raid ").runs.keys()].sort(), [...want].sort()));
  // The start Skin's run is named by the spec alone, as --changed prints it, so "<spec>@<start Skin id>" names no run.
  const startAt = `boss-raid@${START_SKIN.id}`;
  const none = picks(startAt);
  check(`"${startAt}" names no run: it fails before anything runs and names itself`, none.status !== 0 && none.runs.size === 0 && none.out.includes(`"${startAt}"`));
}
{
  const mixed = picks("agent|Built-in agent");
  check("a mixed term picks the named spec whole and the step's spec through that step", mixed.status === 0 && same([...mixed.runs.keys()].sort(), ["agent", "party"]) && mixed.runs.get("agent").whole && same(mixed.runs.get("party").steps, throughBuiltIn));
  const both = picks("party|Built-in agent");
  check("a run picked both by name and by a step runs whole", both.status === 0 && [...both.runs.keys()].join() === "party" && both.runs.get("party").whole);
}
{
  const { runs, status } = picks("Built-in agent", { changed: ["tests/e2e/specs/party.mjs"] });
  check("with --changed, a term narrows its picks: party through that step, smoke left out", status === 0 && [...runs.keys()].join() === "party" && same(runs.get("party").steps, throughBuiltIn));
  const none = picks("agent", { changed: ["tests/e2e/specs/alliances.mjs"] });
  check("with --changed, a term that matches none of its picks fails and says so", none.status !== 0 && none.runs.size === 0 && none.out.includes('"agent" leaves no run'));
}
for (const term of ["no-such-term", "agent|no-such-term"]) {
  const { runs, status, out } = picks(term);
  check(`"${term}" fails before anything runs and names the part that matched nothing`, status !== 0 && runs.size === 0 && out.includes("no-such-term") && !out.includes('"agent"'));
}
// A blank part (a stray "|") is part of every step's name, so it would pick every run: it fails and says why.
for (const term of ["|agent", "agent|", "agent| |party"]) {
  const { runs, status, out } = picks(term);
  check(`"${term}" fails before anything runs and says it has a blank part`, status !== 0 && runs.size === 0 && out.includes("blank part"));
}

// A run knows its steps before it starts (createRun's pick, by the names learnStepNames learns), and closing it adds a failed check
// to its results for each picked step it never came to. No step here needs a browser.
{
  const { createRun, learnStepNames } = await import("./harness.mjs");
  const ran = [];
  const spec = async ({ step }) => { for (const n of ["one", "two", "three"]) await step(n, async () => { ran.push(n); }); };
  // A run's results once it is closed, as the runner closes every run: "ok" or "failed", and the step.
  const closed = async (run) => { await run.closeAll(); return run.results.map((r) => `${r.ok ? "ok" : "failed"}: ${r.test}`); };
  const names = await learnStepNames(spec);
  check("step names are learned without running a step", same(names, ["one", "two", "three"]) && ran.length === 0);
  const picked = createRun(null, "walk", ["one", "two"]);
  await spec(picked.api);
  check("a run with a pick runs those steps, in order, and no other", same(ran, ["one", "two"]) && same(await closed(picked), []));
  ran.length = 0;
  const whole = createRun(null, "walk");
  await spec(whole.api);
  check("a run with no pick runs every step, as the README pictures script's run does", same(ran, ["one", "two", "three"]) && same(await closed(whole), []));
  // A step whose name comes from what an earlier step did is named one way while learning and another while running.
  let calls = 0;
  const drifting = async ({ step }) => { await step(`call ${++calls}`, async () => {}); };
  const drifted = createRun(null, "walk", await learnStepNames(drifting));
  await drifting(drifted.api);
  check("a picked step the run never reaches is a failed check in the run's results once it closes", same(await closed(drifted), ["failed: call 1"]));
  // A run on any but the start Skin names each step "<step> (<Skin name>)", while learning and while running alike.
  const other = SKINS.find((s) => s.id !== START_SKIN.id);
  const onOther = await learnStepNames(spec, other.id);
  check("on another Skin a step's name ends with that Skin's name in brackets", same(onOther, ["one", "two", "three"].map((n) => `${n} (${other.name})`)));
  ran.length = 0;
  const skinRun = createRun(null, "walk", onOther.slice(0, 2), other.id);
  await spec(skinRun.api);
  check("a run on another Skin runs the steps picked by those names", same(ran, ["one", "two"]) && same(await closed(skinRun), []));
  // A run picks its steps by name, so a spec that names two steps alike can't be picked from: a step after the match would run.
  const twice = async ({ step }) => { for (const n of ["Open the page", "Save", "Open the page", "Delete"]) await step(n, async () => {}); };
  const refused = await learnStepNames(twice).then(() => "", (e) => e.message);
  check("a spec with two steps of one name can't be learned, and the error names the step", refused.includes('"Open the page"'));
}

// Every step term learns the step names of every spec, so one spec whose names can't be learned (two steps named alike,
// a browser helper outside a step) would stop every step term. The gate keeps each spec learnable on each of its Skins.
{
  const { learnStepNames } = await import("./harness.mjs");
  for (const f of fs.readdirSync(SPECS).filter((f) => f.endsWith(".mjs") && !f.startsWith("_")).sort()) {
    const mod = await import(new URL(`./specs/${f}`, import.meta.url).href);
    for (const skin of mod.skins || [START_SKIN.id]) {
      const why = await learnStepNames(mod.steps, skin).then((names) => (names.length ? "" : "no steps"), (e) => e.message);
      check(`${f.replace(/\.mjs$/, "")}${skin === START_SKIN.id ? "" : `@${skin}`}: step names are learned${why ? ` (${why})` : ""}`, !why);
    }
  }
}

process.exit(bad ? 1 : 0);
