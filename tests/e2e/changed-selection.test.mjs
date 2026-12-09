// node tests/e2e/changed-selection.test.mjs
// Pins `run.mjs --changed` selection with E2E_CHANGED_FILES and `--list` (prints the picks, starts no browser):
// a changed shared helper (specs/_*.mjs) picks every spec that imports it, with the reason, and only those.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SPECS = path.join(HERE, "specs");
let bad = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) bad++; };

// What --changed picks for a list of changed files: spec name -> the reason printed after it.
const picks = (files) => {
  const out = execFileSync("node", [path.join(HERE, "run.mjs"), "--changed", "--list"], { encoding: "utf8", env: { ...process.env, E2E_CHANGED_FILES: files.join(",") } });
  return new Map(out.split("\n").map((l) => /^ {2}([\w@-]+): (.+)$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2]]));
};
const specOf = (name) => name.replace(/@.*$/, "");
const importers = (helper) => fs.readdirSync(SPECS).filter((f) => f.endsWith(".mjs") && !f.startsWith("_") && new RegExp(`from "\\./${helper}"`).test(fs.readFileSync(path.join(SPECS, f), "utf8"))).map((f) => f.replace(/\.mjs$/, ""));

const helper = "_boss.mjs", file = `tests/e2e/specs/${helper}`;
const got = picks([file]);
const gotSpecs = new Set([...got.keys()].map(specOf));
const want = importers(helper);
check("a changed helper picks every spec that imports it", want.length > 0 && want.every((s) => gotSpecs.has(s)));
check("the importers include the ones the covers globs missed (layout, party-read, raid-builder, raid-canvas)", ["layout", "party-read", "raid-builder", "raid-canvas"].every((s) => gotSpecs.has(s)));
check("a changed helper picks nothing but its importers and smoke", [...gotSpecs].every((s) => s === "smoke" || want.includes(s)));
check("the reason names the helper", want.every((s) => [...got].some(([n, r]) => specOf(n) === s && r.includes(file))));
check("a spec that does not import it is left out", !gotSpecs.has("alliances") && !want.includes("alliances"));

const alone = picks(["tests/e2e/specs/alliances.mjs"]);
check("a changed spec still picks itself (and smoke), no more", [...alone.keys()].sort().join() === ["alliances", "smoke"].join());
check("a changed spec says why", /spec changed/.test(alone.get("alliances") || ""));

process.exit(bad ? 1 : 0);
