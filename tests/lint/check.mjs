// Lint for what eslint cannot say. Run by the gate:
//   node tests/lint/check.mjs
// 1. Test lint: no unexplained sleeps or wall-clock reads in the e2e.
//    Marker on the same or previous line: `// elapsed-time: <reason>` (waitForTimeout), `// clock-ok: <reason>` (Date in specs).
// 2. Single owners in src: only src/lib/copy-text.ts touches the clipboard (navigator.clipboard, execCommand), and only
//    src/lib/save-file.ts builds a download (`a.download`, `<a download>`). Elsewhere they fail in the host iframe (a Copy button
//    that says "copied" and copies nothing, a save that goes nowhere). Use <CopyButton> / copyText / saveBlob / saveTextFile.
//    No markup from strings (docs/specs/local-route.md, threat 6): dangerouslySetInnerHTML only in the LOCKED chart.tsx
//    (its own fixed style rules); innerHTML, outerHTML, insertAdjacentHTML and document.write nowhere in src or local/pages.
// 3. src/index.css leaves the On this computer route's files out of Tailwind's scan, so the CMR stylesheet never changes.
// The checks in 2 and 3 are proven on sample sources every run (SELF_TESTS, CSS_SELF_TESTS); a rule that stops matching fails the gate.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(HERE, "..", "..");
const E2E = path.join(HERE, "..", "e2e");
const ts = createRequire(path.join(APP, "package.json"))("typescript");
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const marked = (lines, i, tag) => [lines[i], lines[i - 1] || ""].some((l) => new RegExp(`//\\s*${tag}:\\s*\\S`).test(l));

/* ---------- 2. Single owners in src ---------- */
const OWNERS = {
  clipboard: ["src/lib/copy-text.ts"],
  // pdf-export-button.tsx is a LOCKED template file with its own PDF download.
  download: ["src/lib/save-file.ts", "src/components/pdf-export-button.tsx"],
  // chart.tsx is a LOCKED template file whose <style> holds the chart's own colour rules.
  html: ["src/components/ui/chart.tsx"],
  markup: [],
};
const USE = {
  clipboard: "copy through <CopyButton> (@/components/copy-button) or copyText (@/lib/copy-text), never the clipboard or execCommand directly",
  download: "save through saveBlob / saveTextFile (@/lib/save-file), never a hand-built download link",
  html: "render text through React or textContent; connector data is untrusted (threat 6)",
  markup: "build elements with createElement and textContent; connector data is untrusted (threat 6)",
};

/** The calls in one source file that belong to another module. `rel` is the path from the app root, with forward slashes. */
function bypasses(rel, text) {
  const S = ts.SyntaxKind;
  const kind = rel.endsWith("x") ? ts.ScriptKind.TSX : /\.m?js$/.test(rel) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, kind);
  const found = [];
  const hit = (n, kind, what) => {
    if (!OWNERS[kind].includes(rel)) found.push(`${rel}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}: ${what}: ${USE[kind]}`);
  };
  const nameOf = (n) => (ts.isPropertyAccessExpression(n) ? n.name.text : ts.isElementAccessExpression(n) && ts.isStringLiteralLike(n.argumentExpression) ? n.argumentExpression.text : "");
  const isNavigator = (e) => (ts.isIdentifier(e) && e.text === "navigator") || (ts.isPropertyAccessExpression(e) && e.name.text === "navigator"); // navigator, window.navigator, globalThis.navigator
  const visit = (n) => {
    if (nameOf(n) === "clipboard" && isNavigator(n.expression)) hit(n, "clipboard", "navigator.clipboard");
    else if (ts.isVariableDeclaration(n) && ts.isObjectBindingPattern(n.name) && n.initializer && isNavigator(n.initializer) && n.name.elements.some((e) => (e.propertyName ?? e.name).getText() === "clipboard")) hit(n, "clipboard", "navigator.clipboard");
    else if (ts.isCallExpression(n) && nameOf(n.expression) === "execCommand") hit(n, "clipboard", "execCommand");
    else if (ts.isBinaryExpression(n) && n.operatorToken.kind === S.EqualsToken && nameOf(n.left) === "download") hit(n, "download", "a.download");
    else if (ts.isCallExpression(n) && nameOf(n.expression) === "setAttribute" && ts.isStringLiteralLike(n.arguments[0] ?? n) && n.arguments[0]?.text === "download") hit(n, "download", 'setAttribute("download")');
    else if (ts.isJsxAttribute(n) && n.name.getText() === "download" && n.parent.parent.tagName?.getText() === "a") hit(n, "download", "<a download>");
    else if (ts.isJsxAttribute(n) && n.name.getText() === "dangerouslySetInnerHTML") hit(n, "html", "dangerouslySetInnerHTML");
    else if (["innerHTML", "outerHTML", "insertAdjacentHTML"].includes(nameOf(n))) hit(n, "markup", nameOf(n));
    else if (ts.isCallExpression(n) && ["write", "writeln"].includes(nameOf(n.expression)) && /(^|\.)document$/.test(n.expression.expression.getText())) hit(n, "markup", "document.write");
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return found;
}

const SELF_TESTS = [
  // [name, rel, source, number of hits]
  ["navigator.clipboard", "src/x.ts", 'navigator.clipboard.writeText("x");', 1],
  ["window.navigator.clipboard", "src/x.ts", "void window.navigator.clipboard.readText();", 1],
  ["navigator['clipboard']", "src/x.ts", 'navigator["clipboard"].writeText("x");', 1],
  ["const { clipboard } = navigator", "src/x.ts", "const { clipboard } = navigator;", 1],
  ['document.execCommand("copy")', "src/x.tsx", 'document.execCommand("copy");', 1],
  ["a.download = file", "src/x.ts", 'const a = document.createElement("a"); a.download = "f.txt";', 1],
  ['a.setAttribute("download")', "src/x.ts", 'a.setAttribute("download", "f.txt");', 1],
  ["<a download>", "src/x.tsx", 'export const L = () => <a href="/f" download="f.txt">f</a>;', 1],
  ["the clipboard module may use the clipboard", "src/lib/copy-text.ts", 'navigator.clipboard.writeText("x"); document.execCommand("copy");', 0],
  ["the clipboard module may not build a download", "src/lib/copy-text.ts", 'a.download = "f.txt";', 1],
  ["the save module may build a download", "src/lib/save-file.ts", 'a.download = "f.txt";', 0],
  ["the save module may not use the clipboard", "src/lib/save-file.ts", 'navigator.clipboard.writeText("x");', 1],
  ["comments and strings are not code", "src/x.ts", '// navigator.clipboard.writeText(x); a.download = f\nconst s = "document.execCommand(\'copy\')";', 0],
  ["clipboardData and a download attribute on a button are not it", "src/x.tsx", "const f = (e: ClipboardEvent) => e.clipboardData?.setData('text/plain', 'x'); export const B = () => <button download=\"x\">x</button>;", 0],
  ["dangerouslySetInnerHTML", "src/x.tsx", "export const D = (p: { h: string }) => <div dangerouslySetInnerHTML={{ __html: p.h }} />;", 1],
  ["the chart may set its style rules", "src/components/ui/chart.tsx", "export const S = () => <style dangerouslySetInnerHTML={{ __html: css }} />;", 0],
  ["the chart may not use innerHTML", "src/components/ui/chart.tsx", "el.innerHTML = css;", 1],
  ["el.innerHTML = x", "src/x.ts", "el.innerHTML = name;", 1],
  ["reading outerHTML", "src/x.ts", "const h = el.outerHTML;", 1],
  ['el["innerHTML"]', "src/x.ts", 'el["innerHTML"] = name;', 1],
  ["insertAdjacentHTML", "src/x.ts", 'el.insertAdjacentHTML("beforeend", name);', 1],
  ["document.write", "src/x.ts", "document.write(name);", 1],
  ["window.document.writeln", "src/x.ts", "window.document.writeln(name);", 1],
  ["innerHTML in the page boot", "local/pages/boot.js", "box.innerHTML = text;", 1],
  ["textContent, a stream write and markup words in strings are fine", "local/pages/boot.js", 'box.textContent = "innerHTML"; stream.write(x); // document.write(x)', 0],
];
for (const [name, rel, source, want] of SELF_TESTS) {
  const got = bypasses(rel, source).length;
  if (got !== want) { console.error(`lint self-test failed: "${name}" gave ${got} hit(s), wanted ${want}`); process.exit(1); }
}

const bad = [];
const srcFiles = [...walk(path.join(APP, "src")).filter((f) => /\.(ts|tsx)$/.test(f)), ...walk(path.join(APP, "local", "pages")).filter((f) => f.endsWith(".js"))];
for (const f of srcFiles) bad.push(...bypasses(path.relative(APP, f).replaceAll("\\", "/"), fs.readFileSync(f, "utf8")));

/* ---------- 1. Test lint ---------- */
for (const f of walk(E2E).filter((f) => f.endsWith(".mjs"))) {
  const rel = path.relative(path.join(E2E, ".."), f);
  const inSpecs = path.dirname(f) === path.join(E2E, "specs");
  const lines = fs.readFileSync(f, "utf8").split("\n");
  lines.forEach((line, i) => {
    if (line.includes("waitForTimeout(") && !marked(lines, i, "elapsed-time")) bad.push(`${rel}:${i + 1}: waitForTimeout needs "// elapsed-time: <reason>"`);
    if (inSpecs && /new Date\(|Date\.now\(/.test(line) && !marked(lines, i, "clock-ok")) bad.push(`${rel}:${i + 1}: use TEST_NOW/testDay() or mark "// clock-ok: <reason>"`);
  });
}

/* ---------- 3. The Copilot Managed Runtime stylesheet ignores the On this computer route ---------- */
// Tailwind scans the repo for utility names, so a file the local route adds could change the stylesheet CMR ships
// (docs/adr/0017-on-this-computer-route.md). src/index.css keeps the automatic scan, because a source("../src") narrowing
// dropped 12 utilities that only docs named, and excludes each of these paths (relative to src/index.css).
const LOCAL_ROUTE_PATHS = [
  "./lib/local-route", "../local", "../tests/local", "../vite.config.local.ts", "../docs/specs/local-route.md", "../docs/adr/0017-on-this-computer-route.md",
  // The local route's logic suites, lint and tools tests (tests/gen/local-*.ts, tests/lint/local-route.mjs and its self-test, tests/tools/local-*.test.mjs).
  "../tests/gen/local-*.ts", "../tests/lint/local-route*.mjs", "../tests/tools/local-*.mjs",
];
function stylesheetProblems(css) {
  const code = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const found = [];
  const tw = code.match(/@import\s+["']tailwindcss["']([^;]*);/);
  if (!tw) found.push('src/index.css: no @import "tailwindcss"');
  else if (/\bsource\s*\(/.test(tw[1])) found.push('src/index.css: @import "tailwindcss" must not narrow the scan with source(); exclude paths with @source not');
  const excluded = new Set([...code.matchAll(/@source\s+not\s+["']([^"']+)["']\s*;/g)].map((m) => m[1]));
  for (const p of LOCAL_ROUTE_PATHS) if (!excluded.has(p)) found.push(`src/index.css: add @source not "${p}"; so the local route never changes the CMR stylesheet`);
  return found;
}
const allExcluded = LOCAL_ROUTE_PATHS.map((p) => `@source not "${p}";`).join("\n");
const CSS_SELF_TESTS = [
  ["every path excluded", `@import "tailwindcss";\n${allExcluded}`, 0],
  ["source() narrowing", `@import "tailwindcss" source("../src");\n${allExcluded}`, 1],
  ["one path missing", `@import "tailwindcss";\n${allExcluded.replace('@source not "../local";', "")}`, 1],
  ["an exclusion in a comment does not count", `@import "tailwindcss";\n/* ${allExcluded} */`, LOCAL_ROUTE_PATHS.length],
];
for (const [name, css, want] of CSS_SELF_TESTS) {
  const got = stylesheetProblems(css).length;
  if (got !== want) { console.error(`lint self-test failed: "${name}" gave ${got} problem(s), wanted ${want}`); process.exit(1); }
}
bad.push(...stylesheetProblems(fs.readFileSync(path.join(APP, "src", "index.css"), "utf8")));

if (bad.length) { console.error(bad.join("\n")); process.exit(1); }
console.log(`test lint ok (${srcFiles.length} src and page files, ${SELF_TESTS.length + CSS_SELF_TESTS.length} self-tests)`);
