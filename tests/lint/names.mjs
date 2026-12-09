// Test lint: a person's name is compared to a roster name in one place only, src/lib/names.ts (#57).
// Flags, outside that file: a private comparer or key function for names, and a name lower-cased on the same line as a comparison or a lookup.
// Marker on the same or previous line: `// name-ok: <reason>` for a text that only looks like a name comparison.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "src");
const OWNER = path.join(SRC, "lib", "names.ts");
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const marked = (lines, i) => [lines[i], lines[i - 1] || ""].some((l) => /\/\/\s*name-ok:\s*\S/.test(l));

const COMPARER = /\b(?:const|let|function)\s+(?:sameNames?\w*|\w*[nN]ames?(?:Key|Match|Equal)\w*)\b/;
// A name (not an element's tagName) lower-cased in place: the start of a private comparer or key.
const LOWERED_NAME = /(?<!attribute\.)\b(?!tagName)\w*[nN]ame(?:\.trim\(\))?\.to(?:Locale)?LowerCase\(\)/;

export function violations(file, text) {
  const lines = text.split("\n");
  const out = [];
  lines.forEach((line, i) => {
    if (marked(lines, i)) return;
    const code = line.replace(/\/\/.*$/, "");
    if (COMPARER.test(code) || LOWERED_NAME.test(code)) out.push(`${file}:${i + 1}: compare names with namesMatch/nameKey from "@/lib/names" (or mark "// name-ok: <reason>"): ${line.trim().slice(0, 140)}`);
  });
  return out;
}

const bad = [];
for (const f of walk(SRC).filter((f) => /\.tsx?$/.test(f) && f !== OWNER)) bad.push(...violations(path.relative(path.join(SRC, ".."), f), fs.readFileSync(f, "utf8")));
if (bad.length) { console.error(bad.join("\n")); process.exit(1); }
console.log("names lint ok");
