// Test lint: a person's name is compared to a roster name in one place only, src/lib/names.ts (#57).
// Flags, outside that file: a private comparer or key function for names, a name lower-cased on the same line as a comparison or a lookup,
// and text both case-folded and space-collapsed on one line (the shape of a name key, whatever its variables are called).
// Marker on the same or previous line: `// name-ok: <reason>` for a text that only looks like a name comparison.
// The rules are proven on sample sources every run (SELF_TESTS); a rule that stops matching fails the gate.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "src");
const OWNER = path.join(SRC, "lib", "names.ts");
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const marked = (lines, i) => [lines[i], lines[i - 1] || ""].some((l) => /\/\/\s*name-ok:\s*\S/.test(l));

const COMPARER = /\b(?:const|let|function)\s+(?:sameNames?\w*|\w*[nN]ames?(?:Key|Match|Equal)\w*|norm(?:ali[sz]e)?[nN]ames?)\b/;
// A name (not an element's tagName) lower-cased in place: the start of a private comparer or key.
const LOWERED_NAME = /(?<!attribute\.)\b(?!tagName)\w*[nN]ame(?:\.trim\(\))?\.to(?:Locale)?LowerCase\(\)/;
// Case folded and runs of spaces collapsed on one line, in either order: nameKey's shape under any other name ("const norm = (n) => …").
const FOLDS = /\.to(?:Locale)?LowerCase\(\)/;
const COLLAPSES = /\.replace\(\/\\s\+\/[a-z]*,/;

export function violations(file, text) {
  const lines = text.split("\n");
  const out = [];
  lines.forEach((line, i) => {
    if (marked(lines, i)) return;
    const code = line.replace(/\/\/.*$/, "");
    if (COMPARER.test(code) || LOWERED_NAME.test(code) || (FOLDS.test(code) && COLLAPSES.test(code))) out.push(`${file}:${i + 1}: compare names with namesMatch/nameKey from "@/lib/names" (or mark "// name-ok: <reason>"): ${line.trim().slice(0, 140)}`);
  });
  return out;
}

const SELF_TESTS = [
  // [name, source, number of hits]
  ["a sameName comparer", "const sameName = (a: string, b: string) => a === b;", 1],
  ["a name key function", "function nameKeyOf(p: Person) { return p.name; }", 1],
  ["a normName key", "const normName = (n: string) => n;", 1],
  ["a file name is not a person's", "export function normalizePdfFileName(fileName: string): string {", 0],
  ["a name lower-cased for a lookup", "if (byName.has(p.name.toLowerCase())) return;", 1],
  ["a private key under another name: fold then collapse", 'const norm = (n: string) => n.toLowerCase().replace(/\\s+/g, " ").trim();', 1],
  ["collapse then fold, locale-aware", 'const k = (x: string) => x.replace(/\\s+/gu, " ").trim().toLocaleLowerCase();', 1],
  ["inline in a comparison", 'if (a.toLowerCase().replace(/\\s+/g, " ") === b) return;', 1],
  ["marked on the line above", '// name-ok: a cue phrase, not a person\nconst cue = m.toLowerCase().replace(/\\s+/g, " ");', 0],
  ["an element's tagName", "if (el.tagName.toLowerCase() === \"canvas\") return;", 0],
  ["folded without collapsing", "const raw = binding.toLowerCase().trim();", 0],
  ["collapsed without folding", 'const t = v.replace(/\\s+/g, " ").trim();', 0],
  ["a comment is not code", '// n.toLowerCase().replace(/\\s+/g, " ")', 0],
];
for (const [name, source, want] of SELF_TESTS) {
  const got = violations("src/x.ts", source).length;
  if (got !== want) { console.error(`names lint self-test failed: "${name}" gave ${got} hit(s), wanted ${want}`); process.exit(1); }
}

const bad = [];
const files = walk(SRC).filter((f) => /\.tsx?$/.test(f) && f !== OWNER);
for (const f of files) bad.push(...violations(path.relative(path.join(SRC, ".."), f), fs.readFileSync(f, "utf8")));
if (bad.length) { console.error(bad.join("\n")); process.exit(1); }
console.log(`names lint ok (${files.length} src files, ${SELF_TESTS.length} self-tests)`);
