// node tests/tools/release-notes.test.mjs
// Pins scripts/release-notes.mjs, which writes each GitHub release's notes (.github/workflows/release.yml). When
// the script fails, the workflow still cuts the release with a one-line note, so a break ships unnoticed unless
// this check catches it (v1.9.0 went out that way).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const script = path.join(APP, "scripts/release-notes.mjs");
let bad = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) bad++; };
const notes = (version) => {
  try {
    return { ok: true, out: execFileSync(process.execPath, [script, version], { cwd: APP, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }) };
  } catch (e) {
    return { ok: false, out: String(e.stderr || e.message) };
  }
};

// The version the workflow releases, read the way it reads it: the first version in versions.ts.
const newest = /version: "(\d+\.\d+\.\d+)"/.exec(fs.readFileSync(path.join(APP, "src/lib/versions.ts"), "utf8"))?.[1] ?? "";
const r = notes(newest);
check(`writes the notes for the newest version, ${newest}${r.ok ? "" : `: ${r.out.split("\n")[0]}`}`, r.ok);
check("a bold name and summary, then one bold-titled line per item", /^\*\*[^*]+\*\* \S.*\n\n(- \*\*[^*]+\*\* \S.*\n)+$/.test(r.out));
check("every placeholder filled", r.ok && !/[{}]/.test(r.out));
check("an unknown version fails", !notes("0.0.0").ok);
process.exit(bad ? 1 : 0);
