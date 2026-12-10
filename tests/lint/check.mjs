// Lint for what eslint cannot say. Run by the gate:
//   node tests/lint/check.mjs
// 1. Test lint: no unexplained sleeps or wall-clock reads in the e2e.
//    Marker on the same or previous line: `// elapsed-time: <reason>` (waitForTimeout), `// clock-ok: <reason>` (Date in specs).
// 2. Single owners in src: only src/lib/copy-text.ts touches the clipboard (navigator.clipboard, execCommand), and only
//    src/lib/save-file.ts builds a download (`a.download`, `<a download>`). Elsewhere they fail in the host iframe (a Copy button
//    that says "copied" and copies nothing, a save that goes nowhere). Use <CopyButton> / copyText / saveBlob / saveTextFile.
// 3. No cut-off text in src: a `truncate`, `line-clamp-*` or `text-ellipsis` class, or `text-overflow: ellipsis` in a style sheet,
//    cuts a name or sentence off with "…", unreadable on a shared screen or a touch screen. Let it wrap; a cut that is right
//    (a fixed-size box) carries `// cut-ok: <reason>` or `{/* cut-ok: <reason> */}` on its line or the line above.
// 4. No hand-typed "Top 5" in a src string: the term is the Skin's Top 5 word, and Gallup's report names are GALLUP_REPORTS
//    (src/lib/report-import.ts). Elsewhere a literal one carries `// top5-ok: <reason>`.
// The checks in 2 to 4 are proven on sample sources every run (SELF_TESTS, TEXT_SELF_TESTS); a rule that stops matching fails the gate.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(HERE, "..", "..");
const E2E = path.join(HERE, "..", "e2e");
const ts = createRequire(path.join(APP, "package.json"))("typescript");
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
// A marker with a reason, as a line comment or a block comment (so it can sit inside JSX: {/* tag: reason */}).
const marked = (lines, i, tag) => [lines[i], lines[i - 1] || ""].some((l) => new RegExp(`(?://|/\\*)\\s*${tag}:\\s*(?!\\*/)\\S`).test(l));

/* ---------- 2. Single owners in src ---------- */
const OWNERS = {
  clipboard: ["src/lib/copy-text.ts"],
  // pdf-export-button.tsx is a LOCKED template file with its own PDF download.
  download: ["src/lib/save-file.ts", "src/components/pdf-export-button.tsx"],
};
const USE = {
  clipboard: "copy through <CopyButton> (@/components/copy-button) or copyText (@/lib/copy-text), never the clipboard or execCommand directly",
  download: "save through saveBlob / saveTextFile (@/lib/save-file), never a hand-built download link",
};

/** The calls in one source file that belong to another module. `rel` is the path from the app root, with forward slashes. */
function bypasses(rel, text) {
  const S = ts.SyntaxKind;
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, rel.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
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
];
for (const [name, rel, source, want] of SELF_TESTS) {
  const got = bypasses(rel, source).length;
  if (got !== want) { console.error(`lint self-test failed: "${name}" gave ${got} hit(s), wanted ${want}`); process.exit(1); }
}

/* ---------- 3. No cut-off text, 4. No hand-typed Top 5 ---------- */
// Files that may cut or say "Top 5", each with its reason, as the single owners above list the LOCKED PDF button.
const MAY_CUT = [
  // The shadcn primitives are template files; the caller's text decides what they hold.
  "src/components/ui/",
  // LOCKED template file: a fixed one-line title, not a name.
  "src/components/connector-policy-banner.tsx",
];
const MAY_SAY_TOP5 = [
  // A Skin's own words, Top 5 among them.
  "src/lib/skins/",
  // Reads and names Gallup's reports ("Top 5 or All 34"), which are Gallup's words, not the term.
  "src/lib/report-import.ts",
];
const owns = (list, rel) => list.some((p) => (p.endsWith("/") ? rel.startsWith(p) : rel === p));
const CUT = /(?<![\w-])(truncate|text-ellipsis|line-clamp-(?:\d+|\[[^\]\s]*\]))(?![\w-])/g;
const TOP5 = /\btop(?: |\u00a0|\\u00a0|\\xa0|&nbsp;|&#160;)5(?!\d)/gi;
const CUT_USE = 'let it wrap instead (min-w-0 wrap-anywhere), or mark "// cut-ok: <reason>" ({/* cut-ok: <reason> */} in JSX)';
const TOP5_USE =
  'say the Skin\'s Top 5 word ({top5} in fill, labelWord("top5") / midWord("top5")), or GALLUP_REPORTS (@/lib/report-import) for Gallup\'s report names, or mark "// top5-ok: <reason>"';

/** A class list, not a sentence: no capital letter and no sentence punctuation outside arbitrary values ("[...]"). */
const classLike = (s) => {
  const bare = s.replace(/\[[^\]]*\]/g, "");
  return !/[A-Z]/.test(bare) && !/[.!?,;:](?:\s|$)/.test(bare);
};

/** The string literals, template text and (with `jsxText`) JSX text of a source file, each with its raw text and where it starts. Comments, regular expressions and module paths are not among them. */
function strings(rel, text, jsxText) {
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, rel.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out = [];
  const visit = (n) => {
    const isModulePath = n.parent && (ts.isImportDeclaration(n.parent) || ts.isExportDeclaration(n.parent)) && n.parent.moduleSpecifier === n;
    if (!isModulePath && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n) || (jsxText && ts.isJsxText(n)))) {
      out.push({ raw: n.getText(sf), start: n.getStart(sf), cooked: ts.isJsxText(n) ? n.text : n.text ?? "" });
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return { sf, out };
}

/** Each match of `re` in the strings `pick` keeps, unless marked with `tag`: "<rel>:<line>: <what>: <use>". */
function hits(rel, text, re, tag, pick, what, use, jsxText) {
  const lines = text.split("\n");
  const { sf, out } = strings(rel, text, jsxText);
  const found = [];
  for (const s of out) {
    if (!pick(s)) continue;
    for (const m of s.raw.matchAll(re)) {
      const line = sf.getLineAndCharacterOfPosition(s.start + m.index).line;
      if (!marked(lines, line, tag)) found.push(`${rel}:${line + 1}: ${what(m[0])}: ${use}`);
    }
  }
  return found;
}

/** Text cut off with an ellipsis: a class in a TS/TSX file, or text-overflow: ellipsis in a style sheet. */
function cuts(rel, text) {
  if (owns(MAY_CUT, rel)) return [];
  if (rel.endsWith(".css")) {
    const lines = text.split("\n");
    return lines.flatMap((l, i) => (/text-overflow\s*:\s*ellipsis/.test(l) && !marked(lines, i, "cut-ok") ? [`${rel}:${i + 1}: text-overflow: ellipsis cuts text off: ${CUT_USE}`] : []));
  }
  return hits(rel, text, CUT, "cut-ok", (s) => classLike(s.cooked), (c) => `"${c}" cuts text off`, CUT_USE, false);
}

/** "Top 5" typed by hand in a string or JSX text. */
function top5s(rel, text) {
  if (owns(MAY_SAY_TOP5, rel)) return [];
  return hits(rel, text, TOP5, "top5-ok", () => true, () => '"Top 5" typed by hand', TOP5_USE, true);
}

const TEXT_SELF_TESTS = [
  // [name, rule, rel, source, number of hits]
  ["truncate on a name", cuts, "src/x.tsx", 'export const N = ({ n }: { n: string }) => <span className="block truncate font-medium">{n}</span>;', 1],
  ["line-clamp-2 in a class-joining call", cuts, "src/x.tsx", 'export const N = ({ on }: { on: boolean }) => <p className={cn("text-sm", on && "line-clamp-2")}>x</p>;', 1],
  ["an arbitrary line-clamp", cuts, "src/x.ts", "const c = `text-sm line-clamp-[3] ${x}`;", 1],
  ["a class list with capitals and commas inside an arbitrary value", cuts, "src/x.ts", 'const c = "grid-cols-[1fr,Auto] truncate";', 1],
  ["text-ellipsis in a class string", cuts, "src/x.ts", 'const CELL = "max-w-xs overflow-hidden text-ellipsis";', 1],
  ["text-overflow: ellipsis in a style sheet", cuts, "src/x.css", ".name {\n  text-overflow: ellipsis;\n}", 1],
  ["a style sheet marked with a block comment", cuts, "src/x.css", ".name {\n  /* cut-ok: a fixed-size tile */\n  text-overflow: ellipsis;\n}", 0],
  ["marked with a line comment on the line above", cuts, "src/x.ts", '// cut-ok: a fixed-size canvas node\nconst c = "line-clamp-2 block";', 0],
  ["marked with a JSX block comment", cuts, "src/x.tsx", 'export const N = () => (\n  <div>\n    {/* cut-ok: a fixed-size canvas node */}\n    <span className="line-clamp-2">x</span>\n  </div>\n);', 0],
  ["marked on the same line", cuts, "src/x.ts", 'const c = "truncate"; // cut-ok: the full value is the hover title', 0],
  ["a block-comment marker with no reason", cuts, "src/x.tsx", 'export const N = () => (\n  <div>\n    {/* cut-ok: */}\n    <span className="truncate">x</span>\n  </div>\n);', 1],
  ["a line-comment marker with no reason", cuts, "src/x.ts", '// cut-ok:\nconst c = "truncate";', 1],
  ["truncated-row and the word in a sentence", cuts, "src/x.tsx", 'const c = "truncated-row flex"; export const N = () => <p title="Long names truncate.">Names never truncate here.</p>;', 0],
  ["comments and identifiers are not classes", cuts, "src/x.ts", '// className="truncate"\nconst truncate = (s: string) => s; /* line-clamp-2 */', 0],
  ["the shadcn primitives own their cuts", cuts, "src/components/ui/select.tsx", 'const c = "flex truncate";', 0],
  ["the LOCKED connector policy banner", cuts, "src/components/connector-policy-banner.tsx", 'const c = "min-w-0 flex-1 truncate";', 0],
  ["Top 5 in JSX text", top5s, "src/x.tsx", "export const H = () => <th>Top 5</th>;", 1],
  ["top 5 mid-sentence in a template", top5s, "src/x.ts", "const s = `${n} in top 5, ${m} in 6–10`;", 1],
  ["Top, a no-break space and 5", top5s, "src/x.ts", 'const s = "Top\\u00a05 only"; const t = "Top\u00a05";', 2],
  ["Top and a no-break space entity in JSX", top5s, "src/x.tsx", "export const H = () => <th>Top&nbsp;5</th>;", 1],
  ["Top 5 in a JSX attribute", top5s, "src/x.tsx", 'export const H = () => <th title="Top 5 only">x</th>;', 1],
  ["other counts and a count built from a number", top5s, "src/x.ts", 'const a = "Top 10"; const b = "Top 3 only"; const c = `Top ${NATURAL_TOP}`; const d = "Top 50";', 0],
  ["the band id top5", top5s, "src/x.ts", 'const b = "top5"; const r = { top5: 1 };', 0],
  ["a comment and a regular expression", top5s, "src/x.ts", "// Top 5 report\n/** the Top 5 */\nconst re = /Top 5 for (.+)/;", 0],
  ["a Skin's folder says its own Top 5 word", top5s, "src/lib/skins/plain-words.ts", 'const w = { top5: { one: "Top 5", many: "Top 5s" } };', 0],
  ["the report import module names Gallup's reports", top5s, "src/lib/report-import.ts", 'export const GALLUP_REPORTS = "Top 5 or All 34";', 0],
  ["marked top5-ok with a reason", top5s, "src/x.ts", "// top5-ok: the name of Gallup's download\nconst s = \"Top 5\";", 0],
  ["marked top5-ok in JSX", top5s, "src/x.tsx", "export const H = () => (\n  <p>\n    {/* top5-ok: Gallup's report */}\n    Top 5\n  </p>\n);", 0],
  ["marked top5-ok with no reason", top5s, "src/x.ts", '// top5-ok:\nconst s = "Top 5";', 1],
];
for (const [name, rule, rel, source, want] of TEXT_SELF_TESTS) {
  const got = rule(rel, source).length;
  if (got !== want) { console.error(`lint self-test failed: "${name}" gave ${got} hit(s), wanted ${want}`); process.exit(1); }
}

const bad = [];
const srcFiles = walk(path.join(APP, "src")).filter((f) => /\.(ts|tsx)$/.test(f));
for (const f of srcFiles) {
  const rel = path.relative(APP, f).replaceAll("\\", "/");
  const text = fs.readFileSync(f, "utf8");
  bad.push(...bypasses(rel, text), ...cuts(rel, text), ...top5s(rel, text));
}
const styleSheets = walk(path.join(APP, "src")).filter((f) => f.endsWith(".css"));
for (const f of styleSheets) bad.push(...cuts(path.relative(APP, f).replaceAll("\\", "/"), fs.readFileSync(f, "utf8")));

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
if (bad.length) { console.error(bad.join("\n")); process.exit(1); }
console.log(`test lint ok (${srcFiles.length} src files, ${styleSheets.length} style sheets, ${SELF_TESTS.length + TEXT_SELF_TESTS.length} self-tests)`);
