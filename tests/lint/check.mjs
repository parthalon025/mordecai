// Lint for what eslint cannot say. Run by the gate:
//   node tests/lint/check.mjs
// 1. Test lint: no unexplained sleeps or wall-clock reads in the e2e.
//    Marker on the same or previous line: `// elapsed-time: <reason>` (waitForTimeout), `// clock-ok: <reason>` (Date in specs).
// 2. Single owners in src: only src/lib/copy-text.ts touches the clipboard (navigator.clipboard, execCommand), and only
//    src/lib/save-file.ts builds a download (`a.download`, `<a download>`). Elsewhere they fail in the host iframe (a Copy button
//    that says "copied" and copies nothing, a save that goes nowhere). Use <CopyButton> / copyText / saveBlob / saveTextFile.
// 3. Day maths in src: only src/lib/day.ts works out today, a local day, days between, added days, weekdays or ISO
//    weeks. Elsewhere it flags a date's year, month, day or weekday parts (local or UTC, read or set), a timestamp cut
//    to its date (`.slice(0, 10)` on a date, `.split("T")`), a "yyyy-MM-dd" format passed to a call, a day in
//    milliseconds (86400000 in any spelling, 24 × 60 × 60 × 1000 in any order) and a day text with a time appended
//    handed to Date or Date.parse ("T00:00:00"). Comments and copy don't count. A line that is not calendar-day maths
//    carries `// day-ok: <reason>` on it or the line above. The template's unused dashboard helpers are exempt.
// The checks in 2 and 3 are proven on sample sources every run (SELF_TESTS); a rule that stops matching fails the gate.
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
  // The dashboard helpers are template scaffold the app doesn't use.
  day: ["src/lib/day.ts", "src/lib/dashboard-data.ts", "src/lib/dashboard-charts.ts"],
};
const USE = {
  clipboard: "copy through <CopyButton> (@/components/copy-button) or copyText (@/lib/copy-text), never the clipboard or execCommand directly",
  download: "save through saveBlob / saveTextFile (@/lib/save-file), never a hand-built download link",
  day: 'work days out with @/lib/day (localToday, localDay, dayOf, daysBetween, addDays, addMonths, weekdayOf, isoWeek, DAY_MS, shiftMoment, momentDays), or mark a line that is not calendar-day maths "// day-ok: <reason>"',
};
/** Kinds a marker on the line, or the line above, lets through. */
const MARKER = { day: "day-ok" };

// 3. Day maths: only src/lib/day.ts works out today, a local day, days between, added days, weekdays or ISO weeks.
const DATE_PARTS = new Set(["getFullYear", "getMonth", "getDate", "getDay", "getYear", "getUTCFullYear", "getUTCMonth", "getUTCDate", "getUTCDay",
  "setFullYear", "setMonth", "setDate", "setYear", "setUTCFullYear", "setUTCMonth", "setUTCDate"]);
const DAY_MS = 86_400_000;
/** A name that holds a date or timestamp text (cutting a list to ten items is not day maths). */
const DATE_NAME = /(date|day|iso|time|stamp|when|start|end|updated|created|^at$|At$|On$)/i;
/** A format pattern for a day, made only of format letters and separators. */
const DAY_FORMAT = /^[yMdHhmsSaxXT':.\-/ ]*yyyy[-/.]?MM[-/.]?dd[yMdHhmsSaxXT':.\-/ ]*$/;
/** A time of day appended to a day text ("T00:00:00", "T12:00:00Z"). */
const TIME_SUFFIX = /^T\d{2}:\d{2}/;

/** The calls in one source file that belong to another module. `rel` is the path from the app root, with forward slashes. */
function bypasses(rel, text) {
  const S = ts.SyntaxKind;
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, rel.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found = [];
  const lines = text.split("\n");
  const hit = (n, kind, what) => {
    const line = sf.getLineAndCharacterOfPosition(n.getStart()).line;
    if (OWNERS[kind].includes(rel) || (MARKER[kind] && marked(lines, line, MARKER[kind]))) return;
    found.push(`${rel}:${line + 1}: ${what}: ${USE[kind]}`);
  };
  const nameOf = (n) => (ts.isPropertyAccessExpression(n) ? n.name.text : ts.isElementAccessExpression(n) && ts.isStringLiteralLike(n.argumentExpression) ? n.argumentExpression.text : "");
  const isNavigator = (e) => (ts.isIdentifier(e) && e.text === "navigator") || (ts.isPropertyAccessExpression(e) && e.name.text === "navigator"); // navigator, window.navigator, globalThis.navigator
  const unwrap = (e) => (ts.isParenthesizedExpression(e) ? unwrap(e.expression) : e);
  const isNumber = (e) => ts.isNumericLiteral(unwrap(e));
  const numberOf = (e) => Number(unwrap(e).text.replaceAll("_", ""));
  const isTimes = (e) => ts.isBinaryExpression(unwrap(e)) && unwrap(e).operatorToken.kind === S.AsteriskToken;
  /** The factors of a chain of multiplications, parentheses removed. */
  const factors = (e) => (isTimes(e) ? [...factors(unwrap(e).left), ...factors(unwrap(e).right)] : [unwrap(e)]);
  /** The name a value is read from: an identifier, a property, or the receiver of toISOString(). */
  const holder = (e) => {
    e = unwrap(e);
    if (ts.isCallExpression(e) && nameOf(e.expression) === "toISOString") return "iso";
    return ts.isIdentifier(e) ? e.text : nameOf(e);
  };
  /** The literal texts of a template or a string concatenation. */
  const literalParts = (e) => {
    e = unwrap(e);
    if (ts.isTemplateExpression(e)) return [e.head.text, ...e.templateSpans.map((s) => s.literal.text)];
    if (ts.isBinaryExpression(e) && e.operatorToken.kind === S.PlusToken) return [...literalParts(e.left), ...literalParts(e.right)];
    return ts.isStringLiteralLike(e) ? [e.text] : [];
  };
  const isDate = (e) => ts.isIdentifier(e) && e.text === "Date";
  const dayMaths = (n) => {
    if (ts.isCallExpression(n)) {
      const name = nameOf(n.expression);
      const [a, b] = n.arguments;
      if (DATE_PARTS.has(name)) return `${name}()`;
      if (["slice", "substring", "substr"].includes(name) && a && b && isNumber(a) && isNumber(b) && numberOf(a) === 0 && numberOf(b) === 10 && DATE_NAME.test(holder(n.expression.expression)))
        return `${name}(0, 10) on a date`;
      if (name === "split" && a && ts.isStringLiteralLike(a) && a.text === "T") return 'split("T")';
      if (n.arguments.some((x) => ts.isStringLiteralLike(x) && DAY_FORMAT.test(x.text))) return 'a "yyyy-MM-dd" format';
      if ((nameOf(n.expression) === "parse" && isDate(n.expression.expression)) || isDate(n.expression))
        if (a && literalParts(a).some((t) => TIME_SUFFIX.test(t))) return "a day with a time appended, handed to Date";
    }
    if (ts.isNewExpression(n) && isDate(n.expression) && n.arguments?.[0] && literalParts(n.arguments[0]).some((t) => TIME_SUFFIX.test(t))) return "a day with a time appended, handed to Date";
    if (ts.isNumericLiteral(n) && numberOf(n) === DAY_MS) return "a day in milliseconds";
    if (isTimes(n) && !isTimes(n.parent)) {
      const lits = factors(n).filter(isNumber).map(numberOf);
      const all = lits.length === factors(n).length;
      const need = [24, 60, 60, 1000];
      const left = [...lits];
      const has = need.every((x) => { const i = left.indexOf(x); return i >= 0 && left.splice(i, 1); });
      if (has || (all && lits.reduce((p, x) => p * x, 1) === DAY_MS)) return "a day in milliseconds";
    }
    return "";
  };
  const visit = (n) => {
    const day = dayMaths(n);
    if (day) hit(n, "day", day);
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
  // Day maths
  ["a date's local parts", "src/x.ts", "const d = new Date(); const t = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;", 3],
  ["a date's UTC parts and weekday", "src/x.ts", "const w = d.getUTCDay() || d.getDay(); const y = d.getUTCFullYear(); const m = d['getUTCMonth']();", 4],
  ["setting a date's parts", "src/x.ts", "d.setDate(d.getDate() + 1); d.setUTCDate(1); d.setMonth(2); d.setFullYear(2027);", 5],
  ["a timestamp cut to its date", "src/x.ts", "const a = new Date().toISOString().slice(0, 10); const b = s.date.slice(0, 10); const c = updatedAt.substring(0, 10);", 3],
  ["a timestamp split at its T", "src/x.ts", 'const day = iso.split("T")[0];', 1],
  ['a "yyyy-MM-dd" format', "src/x.ts", 'set(format(d, "yyyy-MM-dd")); formatDate(v, "yyyy-MM-dd\'T\'HH:mm");', 2],
  ["a day in milliseconds, any spelling", "src/x.ts", "const a = 86400000, b = 86_400_000, c = 864e5, d = 8.64e7;", 4],
  ["a day in milliseconds as a product, any order", "src/x.ts", "const a = 24 * 60 * 60 * 1000; const b = 1000 * 60 * 60 * 24; const c = (60 * 60) * 24 * 1000 * 7; const d = 86400 * 1000; const e = n * 24 * 60 * 60 * 1000;", 5],
  ["a day text with a time appended, handed to Date", "src/x.ts", "const a = new Date(`${day}T00:00:00Z`); const b = Date.parse(`${day}T12:00:00`); const c = new Date(day + \"T00:00:00\");", 3],
  ["the day module may do day maths", "src/lib/day.ts", "const t = `${d.getFullYear()}`; const n = 24 * 60 * 60 * 1000; const s = x.toISOString().slice(0, 10);", 0],
  ["the dashboard helpers are exempt", "src/lib/dashboard-data.ts", 'const k = format(d, "yyyy-MM-dd"); d.setDate(d.getDate() - 1);', 0],
  ["a day-ok marker passes, on the line or the line above", "src/x.ts", "const a = d.getDate(); // day-ok: a test of the marker\n// day-ok: an Excel serial date is days of time\nconst b = (v - 25569) * 86_400_000;", 0],
  ["a day-ok marker needs a reason", "src/x.ts", "const a = d.getDate(); // day-ok:", 1],
  ["a day-ok marker lets only day maths through", "src/x.ts", 'navigator.clipboard.writeText("x"); // day-ok: not a clipboard marker', 1],
  ["comments and copy that mention dates are not day maths", "src/x.ts", '// d.getDate(); 24 * 60 * 60 * 1000; "yyyy-MM-dd"\nconst help = fill("Dates are written yyyy-MM-dd, like 2026-10-15T00:00:00."); const s = "86400000";', 0],
  ["a timestamp cut to its time, a span in seconds and a top ten are not day maths", "src/x.ts", "const utc = (d: Date) => d.toISOString().slice(0, 19); const MAX_AGE = 60 * 60 * 24 * 7; const top = themes.slice(0, 10); const h = new Date().getHours(); const t = Date.UTC(2026, 0, 1);", 0],
];
for (const [name, rel, source, want] of SELF_TESTS) {
  const got = bypasses(rel, source).length;
  if (got !== want) { console.error(`lint self-test failed: "${name}" gave ${got} hit(s), wanted ${want}`); process.exit(1); }
}

const bad = [];
const srcFiles = walk(path.join(APP, "src")).filter((f) => /\.(ts|tsx)$/.test(f));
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
if (bad.length) { console.error(bad.join("\n")); process.exit(1); }
console.log(`test lint ok (${srcFiles.length} src files, ${SELF_TESTS.length} self-tests)`);
