// Test lint: no unexplained sleeps or wall-clock reads in the e2e.
//   node tests/lint/check.mjs
// Marker on the same or previous line: `// elapsed-time: <reason>` (waitForTimeout), `// clock-ok: <reason>` (Date in specs).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const E2E = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "e2e");
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const marked = (lines, i, tag) => [lines[i], lines[i - 1] || ""].some((l) => new RegExp(`//\\s*${tag}:\\s*\\S`).test(l));

const bad = [];
for (const f of walk(E2E).filter((f) => f.endsWith(".mjs"))) {
  const rel = path.relative(path.join(E2E, ".."), f);
  const inSpecs = path.dirname(f) === path.join(E2E, "specs");
  const lines = fs.readFileSync(f, "utf8").split("\n");
  lines.forEach((line, i) => {
    if (line.includes("waitForTimeout(") && !marked(lines, i, "elapsed-time")) bad.push(`${rel}:${i + 1}: waitForTimeout needs "// elapsed-time: <reason>"`);
    if (inSpecs && /new Date\(|Date\.now\(/.test(line) && !marked(lines, i, "clock-ok")) bad.push(`${rel}:${i + 1}: use TEST_NOW/testDay() or mark "// clock-ok: <reason>"`);
  });
}
if (bad.length) { console.error(bad.join("\n")); process.exit(1); }
console.log("test lint ok");
