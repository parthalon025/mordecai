// Lint for what eslint cannot say, and the self-test of Mordecai's one ESLint rule (7). Run by the gate:
//   node tests/lint/check.mjs
// 1. Test lint: no unexplained sleeps or wall-clock reads in the e2e.
//    Marker on the same or previous line: `// elapsed-time: <reason>` (waitForTimeout), `// clock-ok: <reason>` (Date in specs).
// 2. Single owners in src: only src/lib/copy-text.ts touches the clipboard (navigator.clipboard, execCommand), and only
//    src/lib/save-file.ts builds a download (`a.download`, `<a download>`). Elsewhere they fail in the host iframe (a Copy button
//    that says "copied" and copies nothing, a save that goes nowhere). Use <CopyButton> / copyText / saveBlob / saveTextFile.
//    The generated Copilot Studio client (Microsoft's connector for Gestalt) is optional: a copy whose organization has no Gestalt
//    doesn't register the connector, so its generated/ may not hold the client, and a static import of it in src stops the whole app
//    from building. src/lib/agent.ts reaches it through import.meta.glob, which finds the file or gives nothing; nothing else imports it,
//    by name or as a namespace (`import * as G`, `G.MicrosoftCopilotStudioService`). Because that glob hides the client from tsc, a type
//    check here (tests/lint/copilot-client.types.ts) proves the generated call still fits the shape agent.ts calls it with.
// 3. Day maths in src: only src/lib/day.ts works out today, a local day, days between, added days, weekdays or ISO
//    weeks. Elsewhere it flags a date's year, month, day or weekday parts (local or UTC, read or set), a timestamp cut
//    to its date (`.slice(0, 10)` on a date, `.split("T")`), a "yyyy-MM-dd" format passed to a call, a day in
//    milliseconds (86400000 in any spelling, 24 × 60 × 60 × 1000 in any order) and a day text with a time appended
//    handed to Date or Date.parse ("T00:00:00"). Comments and copy don't count. A line that is not calendar-day maths
//    carries `// day-ok: <reason>` on it or the line above. The template's unused dashboard helpers are exempt.
// 4. No cut-off text in src: a `truncate`, `line-clamp-*` or `text-ellipsis` class, or `text-overflow: ellipsis` in a style sheet,
//    cuts a name or sentence off with "…", unreadable on a shared screen or a touch screen. Let it wrap; a cut that is right
//    (a fixed-size box) carries `// cut-ok: <reason>` or `{/* cut-ok: <reason> */}` on its line or the line above.
// 5. No hand-typed "Top 5" in a src string: the term is the Skin's Top 5 word, and Gallup's report names are GALLUP_REPORTS
//    (src/lib/report-import.ts). Elsewhere a literal one carries `// top5-ok: <reason>`.
// 6. Only listed Modules reach the generated clients (the connectors' generated/ folder): MAY_REACH_GENERATED lists each Module with the
//    clients it may name. An import, an export-from or a dynamic import of generated/ (by client name, by file path, or the whole folder as
//    a namespace, `export *` or a bare import) from any other Module fails, naming the Module and the client; so does a client the Module
//    is not listed for. A glob string that names generated/ counts as an import everywhere except the agent Module, whose glob may name
//    only the Copilot Studio client (MAY_GLOB_GENERATED). An entry that no longer holds fails too, so the list shrinks as each area moves
//    onto its CMR Adapter Module. The check is here rather than in the ESLint config, a template-owned file where Mordecai keeps its edits to the one rule in 7 (issue #197).
// 7. No spreadsheet reading with SheetJS in src: the ESLint rule `aether-app/no-sheetjs-read` (eslint.config.js) fails app code that names SheetJS's
//    `read`, `readFile` or `readFileSync` (on the namespace or default import, imported by name, taken out of the namespace or re-exported), imports
//    `xlsx` dynamically, or uses the namespace or default import in any way it cannot follow (copied, passed, spread, exported, a computed member):
//    only direct member access (`XLSX.write`, `XLSX.utils...`), a destructuring with static keys and types pass. Mordecai only writes workbooks, which
//    is why the two xlsx Dependabot alerts are dismissed as "vulnerable code not used" (issue #197: the prototype-pollution alert needs SheetJS to
//    read a crafted file; the regular-expression alert names no code path). Unlike 2 to 6 this is an ESLint rule, so the check here runs the project's
//    own ESLint config on sample sources: a config that loses the rule fails.
// 8. The wire Module and the CMR Adapter Modules (spec #94). src/lib/wire-shapes.ts, the shapes that cross the wire, holds types only
//    (interfaces and type aliases) and imports nothing: the program takes it with a type-only import, and staging copies only the
//    program's folder. A CMR Adapter Module (src/lib/*-cmr.ts) imports only the generated clients, the connector-error Module and the
//    wire Module, never the area Module above it, so the route's Adapter swaps whole.
// 9. The list of the actions Mordecai calls (src/lib/connector-actions.json, spec #317), which setup reads to tell a Manager when a data policy left an action out
//    of the connector code. The `<Client>.<method>` calls on generated clients in src equal the list's entries per client (the Copilot Studio client's
//    methods are those of the CopilotStudioService interface in src/lib/agent.ts, its Module reaching it by glob); any other use of a client's name
//    (an alias, an argument, a copy, a spread, a destructuring, a computed member) fails closed, as the SheetJS rule does; each entry's method is a static
//    method of the committed client file, the action name is the first line of its comment, the connector id is the file's data source name and the display
//    name is the one in ms.config.json; an entry no call uses fails, so the list shrinks as areas move. Each failure names the file, the line (for a call) and the method.
// 10. No undefined names in the installers and their harnesses (scripts/install, tests/installer): ESLint's no-undef with Node.js's globals. Much of that
//    code runs only on a CI machine (the macOS job, the Windows runners), so a name nothing declares or imports (a helper another Module keeps to itself)
//    is otherwise found a CI run later, as the harness's own error. The project's ESLint config can't say it: eslint.config.js (template-owned) lists
//    typescript-eslint's recommended set under `files` for every file it lints, so that set's TypeScript-only `no-undef: off` reaches the .mjs files too.
// The checks in 2 to 10 are proven on sample sources every run (SELF_TESTS, TEXT_SELF_TESTS, REACH_SELF_TESTS, REACH_ALL_TESTS, SHEETJS_PROBES, WIRE_SELF_TESTS, ACTION_SELF_TESTS, UNDEFINED_SELF_TESTS); a rule that stops matching fails the gate.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import globals from "globals";
import { actionList, serviceMethods } from "../../scripts/install/setup-check.mjs";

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
  // The dashboard helpers are template scaffold the app doesn't use.
  day: ["src/lib/day.ts", "src/lib/dashboard-data.ts", "src/lib/dashboard-charts.ts"],
  copilot: [],
  // The one place that may name the client's export, on the object the glob found.
  copilotName: ["src/lib/agent.ts"],
};
const USE = {
  clipboard: "copy through <CopyButton> (@/components/copy-button) or copyText (@/lib/copy-text), never the clipboard or execCommand directly",
  download: "save through saveBlob / saveTextFile (@/lib/save-file), never a hand-built download link",
  day: 'work days out with @/lib/day (localToday, localDay, dayOf, daysBetween, addDays, addMonths, weekdayOf, isoWeek, DAY_MS, shiftMoment, momentDays), or mark a line that is not calendar-day maths "// day-ok: <reason>"',
  copilot: "the generated Copilot Studio client is optional (a copy without Gestalt doesn't have it): reach it only through import.meta.glob in src/lib/agent.ts, never an import",
  copilotName: "the generated Copilot Studio client is optional (a copy without Gestalt doesn't have it): only src/lib/agent.ts, which finds it with import.meta.glob, may use MicrosoftCopilotStudioService",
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
    else if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteralLike(n.moduleSpecifier) && /generated/.test(n.moduleSpecifier.text) && (/CopilotStudio/.test(n.getText()) || (ts.isImportDeclaration(n) && n.importClause?.namedBindings && ts.isNamespaceImport(n.importClause.namedBindings)) || (ts.isExportDeclaration(n) && !n.exportClause))) hit(n, "copilot", "import of the generated Copilot Studio client (a namespace import or export * of generated reaches it too)");
    else if (nameOf(n) === "MicrosoftCopilotStudioService") hit(n, "copilotName", "MicrosoftCopilotStudioService");
    else if (ts.isBindingElement(n) && (n.propertyName ?? n.name).getText() === "MicrosoftCopilotStudioService") hit(n, "copilotName", "MicrosoftCopilotStudioService");
    else if (ts.isCallExpression(n) && n.expression.kind === S.ImportKeyword && ts.isStringLiteralLike(n.arguments[0] ?? n) && /generated.*CopilotStudio/.test(n.arguments[0]?.text ?? "")) hit(n, "copilot", "import() of the generated Copilot Studio client");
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
  ["Copilot Studio client by name", "src/lib/x.ts", 'import { MicrosoftCopilotStudioService } from "../../generated";', 1],
  ["Copilot Studio client by path", "src/lib/x.ts", 'import { S } from "../../generated/services/MicrosoftCopilotStudioService";', 1],
  ["Copilot Studio client, re-exported", "src/lib/x.ts", 'export { MicrosoftCopilotStudioService } from "../../generated";', 1],
  ["Copilot Studio client, dynamic import", "src/lib/x.ts", 'const m = await import("../../generated/services/MicrosoftCopilotStudioService");', 1],
  ["Copilot Studio client, namespace import", "src/lib/x.ts", 'import * as G from "../../generated"; export const call = G.MicrosoftCopilotStudioService.ExecuteCopilotAsyncV2;', 2],
  ["Copilot Studio client, namespace import alone", "src/lib/x.ts", 'import * as G from "../../generated"; export const all = G;', 1],
  ["Copilot Studio client, export *", "src/lib/x.ts", 'export * from "../../generated";', 1],
  ["Copilot Studio client, destructured", "src/lib/x.ts", "const { MicrosoftCopilotStudioService: S } = generated;", 1],
  ["Copilot Studio client, element access", "src/lib/x.ts", 'const S = generated["MicrosoftCopilotStudioService"];', 1],
  ["agent.ts may name the client on what the glob found", "src/lib/agent.ts", "const s = (await load()).MicrosoftCopilotStudioService;", 0],
  ["agent.ts may not import it", "src/lib/agent.ts", 'import { MicrosoftCopilotStudioService } from "../../generated";', 1],
  ["the other connectors' clients are always there", "src/lib/x.ts", 'import { OneDriveforBusinessService } from "../../generated";', 0],
  ["import.meta.glob finds the client or gives nothing", "src/lib/x.ts", 'const f = import.meta.glob("../../generated/services/MicrosoftCopilotStudioService.ts");', 0],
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

/* ---------- 6. Only listed Modules reach the generated clients ---------- */
// The Modules that reach a generated client today, each with the clients it may name. An area move swaps its Modules for the
// area's CMR Adapter Module, so every entry here goes away or shrinks; a new Module is never added to get past the gate.
const MAY_REACH_GENERATED = {
  "src/lib/boss-forms.ts": ["MicrosoftFormsService"],
  "src/lib/boss-sources.ts": ["ExcelOnline_Business_Service", "SharePointService"],
  "src/lib/calendar.ts": ["Office365OutlookService"],
  "src/lib/directory-cmr.ts": ["Office365UsersService"],
  "src/lib/duels.ts": ["Office365OutlookService"],
  "src/lib/email.ts": ["Office365OutlookService"],
  "src/lib/files-cmr.ts": ["OneDriveforBusinessService", "SharePointService"],
};
// The one Module that may glob the generated folder, and the only client its glob may name: Ask Gestalt's optional Copilot Studio client.
// Anywhere else a glob string that names the generated folder counts as an import.
const MAY_GLOB_GENERATED = { "src/lib/agent.ts": ["MicrosoftCopilotStudioService"] };
const GENERATED_USE = "only the Modules listed in MAY_REACH_GENERATED (tests/lint/check.mjs) reach the generated clients; go through the Module that owns that connector";

/** The path inside generated/ that `spec`, written in the source file `rel`, names ("" for the folder itself), or null when it names something else. */
function generatedPath(rel, spec) {
  let p = spec.replace(/^!/, "");
  if (p.startsWith("@/")) p = "src/" + p.slice(2);
  else if (p.startsWith("/")) p = p.slice(1);
  else if (p.startsWith(".")) p = path.posix.join(path.posix.dirname(rel), p);
  else return null;
  p = path.posix.normalize(p);
  return p === "generated" || p.startsWith("generated/") ? p.slice("generated".length + 1) : null;
}

/** The client a path inside generated/ names: the file's name (services/X, models/X), or "*" for the folder itself, which holds every client. */
const clientOf = (inner) => (/^(?:services|models)\/[^/]+$/.test(inner) ? inner.split("/")[1].replace(/\.tsx?$/, "") : "*");

/** The strings in a glob call's first argument (one string, an array of them, or a template with its holes read as "*"). */
function globStrings(arg) {
  const out = [];
  const visit = (n) => {
    if (ts.isStringLiteralLike(n)) out.push(n.text);
    else if (ts.isTemplateExpression(n)) out.push(n.head.text + n.templateSpans.map((t) => "*" + t.literal.text).join(""));
    else ts.forEachChild(n, visit);
  };
  if (arg) visit(arg);
  return out;
}

/** The generated clients one source file reaches, each as { n, client, glob }: the client's name as written, or "*" for all of them; `glob` is the glob string when it came from one. */
function reachedClients(rel, text) {
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, rel.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found = [];
  const visit = (n) => {
    const from = (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteralLike(n.moduleSpecifier) ? generatedPath(rel, n.moduleSpecifier.text) : null;
    if (from !== null) {
      const named = ts.isImportDeclaration(n) ? n.importClause?.namedBindings : n.exportClause;
      const names = named && (ts.isNamedImports(named) || ts.isNamedExports(named)) ? named.elements.map((e) => (e.propertyName ?? e.name).text) : [];
      // A file's own path names its client whatever is taken from it; the folder's index names each client taken by name, or all of them.
      if (clientOf(from) !== "*") found.push({ n, client: clientOf(from) });
      else if (names.length) for (const client of names) found.push({ n, client });
      else found.push({ n, client: "*" });
    } else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isStringLiteralLike(n.arguments[0] ?? n)) {
      const inner = generatedPath(rel, n.arguments[0].text);
      if (inner !== null) found.push({ n, client: clientOf(inner) });
    }
    else if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && ts.isMetaProperty(n.expression.expression) && /^glob(?:Eager)?$/.test(n.expression.name.text)) {
      for (const glob of globStrings(n.arguments[0])) {
        const inner = generatedPath(rel, glob);
        if (inner !== null) found.push({ n, client: clientOf(inner), glob });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return { sf, found };
}

const clientLabel = (client) => (client === "*" ? "every generated client" : `the generated client ${client}`);

/** One source file's reach: `hits` for what is not on its list ("<rel>:<line>: <rel> reaches <client>: <use>"), and `clients` it names that are. */
function reachOf(rel, text, list) {
  const { sf, found } = reachedClients(rel, text);
  const hits = [];
  const clients = new Set();
  for (const { n, client, glob } of found) {
    if (((glob === undefined ? list : MAY_GLOB_GENERATED)[rel] ?? []).includes(client)) { clients.add(client); continue; }
    hits.push(`${rel}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}: ${rel} reaches ${glob === undefined ? clientLabel(client) : `the generated clients with the glob "${glob}"`}: ${GENERATED_USE}`);
  }
  return { hits, clients };
}
const reaches = (rel, text, list = MAY_REACH_GENERATED) => reachOf(rel, text, list).hits;

/** Every hit across the source files ({ rel: text }), and each entry of `list` that no longer holds (a Module that is gone, or a client it no longer reaches), so the list shrinks as the code does. */
function reachesAll(files, list = MAY_REACH_GENERATED) {
  const out = [];
  const reached = {};
  for (const [rel, text] of Object.entries(files)) {
    const { hits, clients } = reachOf(rel, text, list);
    out.push(...hits);
    reached[rel] = clients;
  }
  for (const [rel, clients] of Object.entries(list)) {
    for (const client of clients) if (!reached[rel]?.has(client)) out.push(`${rel}: MAY_REACH_GENERATED (tests/lint/check.mjs) lists ${clientLabel(client)} for ${rel}, which no longer reaches it: remove it from the list`);
  }
  return out;
}

const REACH_SELF_TESTS = [
  // [name, rel, source, number of hits, words every hit must hold (the Module and the client)]
  ["a Module off the list imports a client by name", "src/lib/x.ts", 'import { OneDriveforBusinessService } from "../../generated";', 1, ["src/lib/x.ts", "OneDriveforBusinessService"]],
  ["a hit for each client a Module off the list names", "src/lib/x.ts", 'import { Office365UsersService, MicrosoftFormsService } from "../../generated";', 2, ["src/lib/x.ts"]],
  ["a client renamed on import is named by its own name", "src/lib/x.ts", 'import { Office365UsersService as U } from "../../generated";', 1, ["src/lib/x.ts", "Office365UsersService"]],
  ["a listed Module may name its own clients", "src/lib/files-cmr.ts", 'import { OneDriveforBusinessService, SharePointService } from "../../generated";', 0, []],
  ["a listed Module may not name another Module's client", "src/lib/files-cmr.ts", 'import { OneDriveforBusinessService, Office365UsersService } from "../../generated";', 1, ["src/lib/files-cmr.ts", "Office365UsersService"]],
  ["a client's own file by path", "src/lib/x.ts", 'import { S } from "../../generated/services/Office365OutlookService";', 1, ["src/lib/x.ts", "Office365OutlookService"]],
  ["a client's model by path", "src/lib/x.ts", 'import type { M } from "../../generated/models/SharePointModel";', 1, ["src/lib/x.ts", "SharePointModel"]],
  ["a client, re-exported by name", "src/lib/x.ts", 'export { SharePointService } from "../../generated";', 1, ["src/lib/x.ts", "SharePointService"]],
  ["a client, dynamic import by path", "src/lib/x.ts", 'const m = await import("../../generated/services/SharePointService");', 1, ["src/lib/x.ts", "SharePointService"]],
  ["every client, as a namespace", "src/lib/x.ts", 'import * as G from "../../generated"; export const all = G;', 1, ["src/lib/x.ts", "every generated client"]],
  ["every client, as export *", "src/lib/x.ts", 'export * from "../../generated";', 1, ["src/lib/x.ts", "every generated client"]],
  ["every client, as export * as", "src/lib/x.ts", 'export * as G from "../../generated";', 1, ["src/lib/x.ts", "every generated client"]],
  ["every client, as a bare import", "src/lib/x.ts", 'import "../../generated";', 1, ["src/lib/x.ts", "every generated client"]],
  ["every client, as a dynamic import of the folder", "src/lib/x.ts", 'const g = await import("../../generated");', 1, ["src/lib/x.ts", "every generated client"]],
  ["a listed Module may not take every client", "src/lib/files-cmr.ts", 'import * as G from "../../generated"; export const all = G;', 1, ["src/lib/files-cmr.ts", "every generated client"]],
  ["the path counts from the file, and the folder is generated/ at the app root", "src/lib/deep/x.ts", 'import { A } from "../../../generated/services/SharePointService"; import { B } from "../../generated/services/SharePointService"; import { C } from "../generated";', 1, ["src/lib/deep/x.ts", "SharePointService"]],
  ["an alias into src is not the generated folder", "src/lib/x.ts", 'import { A } from "@/lib/generated-names"; import { B } from "generated-things";', 0, []],
  ["a glob naming the generated folder, outside the agent Module", "src/lib/x.ts", 'const all = import.meta.glob("../../generated/services/*.ts");', 1, ["src/lib/x.ts", "../../generated/services/*.ts"]],
  ["a glob for a single client's file, outside the agent Module", "src/lib/x.ts", 'const f = import.meta.glob("../../generated/services/MicrosoftCopilotStudioService.ts");', 1, ["src/lib/x.ts", "MicrosoftCopilotStudioService.ts"]],
  ["a glob naming the folder, eager", "src/lib/x.ts", 'const all = import.meta.glob("../../generated/**", { eager: true });', 1, ["src/lib/x.ts"]],
  ["a glob among several, one of them the generated folder", "src/lib/x.ts", 'const all = import.meta.glob(["./*.ts", "../../generated/services/*.ts"]);', 1, ["src/lib/x.ts", "../../generated/services/*.ts"]],
  ["a glob with an exclusion naming the folder", "src/lib/x.ts", 'const all = import.meta.glob(["./*.ts", "!../../generated/models/*.ts"]);', 1, ["src/lib/x.ts"]],
  ["a glob from the app root", "src/lib/x.ts", 'const all = import.meta.glob("/generated/services/*.ts");', 1, ["src/lib/x.ts"]],
  ["a glob built in a template", "src/lib/x.ts", 'const all = import.meta.glob(`../../generated/services/${"*"}.ts`);', 1, ["src/lib/x.ts"]],
  ["a glob that does not name the folder", "src/lib/x.ts", 'const a = import.meta.glob("./skins/*.ts"); const b = import.meta.glob("../../src/assets/generated-*.png");', 0, []],
  ["the agent Module's glob for the Copilot Studio client passes", "src/lib/agent.ts", 'const found = import.meta.glob("../../generated/services/MicrosoftCopilotStudioService.ts");', 0, []],
  ["the agent Module's glob for any other client fails", "src/lib/agent.ts", 'const found = import.meta.glob("../../generated/services/*.ts");', 1, ["src/lib/agent.ts", "../../generated/services/*.ts"]],
  ["the agent Module may not import the client", "src/lib/agent.ts", 'import { MicrosoftCopilotStudioService } from "../../generated";', 1, ["src/lib/agent.ts", "MicrosoftCopilotStudioService"]],
  ["a listed Module may not glob the folder", "src/lib/files-cmr.ts", 'const all = import.meta.glob("../../generated/services/OneDriveforBusinessService.ts");', 1, ["src/lib/files-cmr.ts", "OneDriveforBusinessService.ts"]],
  ["comments and strings are not imports", "src/lib/x.ts", '// import { SharePointService } from "../../generated";\nconst s = \'import { SharePointService } from "../../generated"\';', 0, []],
];
for (const [name, rel, source, want, words] of REACH_SELF_TESTS) {
  const found = reaches(rel, source);
  const missing = found.flatMap((h) => words.filter((w) => !h.includes(w)));
  if (found.length !== want || missing.length) { console.error(`lint self-test failed: "${name}" gave ${found.length} hit(s), wanted ${want}${missing.length ? `; a hit does not name ${missing.join(", ")}` : ""}`); process.exit(1); }
}

const SAMPLE_LIST = { "src/lib/drive.ts": ["OneDriveforBusinessService", "SharePointService"], "src/lib/email.ts": ["Office365OutlookService"] };
const REACH_ALL_TESTS = [
  // [name, files ({ rel: source }), list, number of hits, words every hit must hold]
  ["every file is read: the one off the list fails, the listed ones pass", {
    "src/lib/drive.ts": 'import { OneDriveforBusinessService, SharePointService } from "../../generated";',
    "src/lib/email.ts": 'import { Office365OutlookService } from "../../generated";',
    "src/lib/new-thing.ts": 'import { Office365UsersService } from "../../generated";',
  }, SAMPLE_LIST, 1, ["src/lib/new-thing.ts", "Office365UsersService"]],
  ["a listed client its Module no longer reaches is a stale entry", {
    "src/lib/drive.ts": 'import { OneDriveforBusinessService } from "../../generated";',
    "src/lib/email.ts": 'import { Office365OutlookService } from "../../generated";',
  }, SAMPLE_LIST, 1, ["src/lib/drive.ts", "SharePointService", "MAY_REACH_GENERATED"]],
  ["a listed Module that no longer exists is a stale entry", {
    "src/lib/drive.ts": 'import { OneDriveforBusinessService, SharePointService } from "../../generated";',
  }, SAMPLE_LIST, 1, ["src/lib/email.ts", "Office365OutlookService", "MAY_REACH_GENERATED"]],
  ["a listed client reached by its file's path is not stale", {
    "src/lib/drive.ts": 'import { O } from "../../generated/services/OneDriveforBusinessService"; import { S } from "../../generated/services/SharePointService";',
    "src/lib/email.ts": 'import { Office365OutlookService } from "../../generated";',
  }, SAMPLE_LIST, 0, []],
];
for (const [name, files, list, want, words] of REACH_ALL_TESTS) {
  const found = reachesAll(files, list);
  const missing = found.flatMap((h) => words.filter((w) => !h.includes(w)));
  if (found.length !== want || missing.length) { console.error(`lint self-test failed: "${name}" gave ${found.length} hit(s), wanted ${want}${missing.length ? `; a hit does not name ${missing.join(", ")}` : ""}`); process.exit(1); }
}

/* ---------- 8. The wire Module holds types only; a CMR Adapter Module imports only its clients and two Modules ---------- */
const WIRE_MODULE = "src/lib/wire-shapes.ts";
const isCmrAdapter = (rel) => /^src\/lib\/[^/]+-cmr\.tsx?$/.test(rel);
/** What a CMR Adapter Module may import besides the generated clients (rule 6 says which of those). */
const CMR_MAY_IMPORT = ["src/lib/connector-error", "src/lib/wire-shapes"];

/** The Module a specifier written in `rel` names: an app path without its extension, or the package name as written. */
function modulePath(rel, spec) {
  let p = spec;
  if (p.startsWith("@/")) p = "src/" + p.slice(2);
  else if (p.startsWith(".")) p = path.posix.join(path.posix.dirname(rel), p);
  else return p;
  return path.posix.normalize(p).replace(/\.(?:tsx?|m?js)$/, "");
}

/** Every import in one source file, type-only ones too: import and export-from declarations, dynamic imports and import types. */
function importsOf(sf) {
  const out = [];
  const visit = (n) => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteralLike(n.moduleSpecifier)) out.push({ n, spec: n.moduleSpecifier.text });
    else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])) out.push({ n, spec: n.arguments[0].text });
    else if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument) && ts.isStringLiteral(n.argument.literal)) out.push({ n, spec: n.argument.literal.text });
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

function wireRule(rel, text) {
  if (rel !== WIRE_MODULE && !isCmrAdapter(rel)) return [];
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, rel.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const at = (n) => `${rel}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
  const hits = [];
  if (rel === WIRE_MODULE) {
    for (const { n, spec } of importsOf(sf)) hits.push(`${at(n)}: ${rel} imports "${spec}": the wire Module imports nothing (the program takes it with a type-only import, and staging copies only the program's folder)`);
    for (const st of sf.statements) {
      if (ts.isInterfaceDeclaration(st) || ts.isTypeAliasDeclaration(st)) continue;
      if (ts.isExportDeclaration(st) && (st.moduleSpecifier || st.isTypeOnly)) continue; // an export-from is an import, counted above; `export type { X }` is a type
      if (ts.isImportDeclaration(st)) continue; // counted above
      hits.push(`${at(st)}: ${rel} holds \`${st.getText(sf).split("\n")[0].slice(0, 60)}\`: the wire Module holds types only (interfaces and type aliases)`);
    }
  } else {
    for (const { n, spec } of importsOf(sf)) {
      const p = modulePath(rel, spec);
      if (p === "generated" || p.startsWith("generated/") || CMR_MAY_IMPORT.includes(p)) continue;
      hits.push(`${at(n)}: ${rel} imports "${spec}": a CMR Adapter Module imports only the generated clients, the connector-error Module (src/lib/connector-error.ts) and the wire Module (src/lib/wire-shapes.ts), never the area Module above it`);
    }
  }
  return hits;
}

const WIRE_SELF_TESTS = [
  // [name, rel, source, number of hits, words every hit must hold]
  ["the wire Module: interfaces and type aliases pass", "src/lib/wire-shapes.ts", 'export interface A { a: string }\nexport type B = "x" | { v: A };\ntype C = A;\nexport type { C };', 0, []],
  ["the wire Module: an import fails", "src/lib/wire-shapes.ts", 'import { x } from "@/lib/payload";\nexport type A = string;', 1, ["src/lib/wire-shapes.ts", "@/lib/payload", "imports nothing"]],
  ["the wire Module: a type-only import fails too", "src/lib/wire-shapes.ts", 'import type { Files } from "./files-cmr";', 1, ["src/lib/wire-shapes.ts", "./files-cmr"]],
  ["the wire Module: an import type fails", "src/lib/wire-shapes.ts", 'export type A = import("./drive").DriveResult<string>;', 1, ["src/lib/wire-shapes.ts", "./drive"]],
  ["the wire Module: an export-from fails", "src/lib/wire-shapes.ts", 'export type { A } from "./other";', 1, ["src/lib/wire-shapes.ts", "./other"]],
  ["the wire Module: a value fails", "src/lib/wire-shapes.ts", 'export const METHODS = ["read"] as const;', 1, ["src/lib/wire-shapes.ts", "types only", "METHODS"]],
  ["the wire Module: a function, a class and an enum fail", "src/lib/wire-shapes.ts", "export function f() {}\nexport class K {}\nexport enum E { A }", 3, ["src/lib/wire-shapes.ts", "types only"]],
  ["a CMR Adapter: its clients, the connector-error and wire Modules pass", "src/lib/files-cmr.ts", 'import { SharePointService } from "../../generated";\nimport type { Files } from "@/lib/wire-shapes";\nimport { connectorErrorMessage } from "./connector-error";\nimport { A } from "../../generated/services/SharePointService";', 0, []],
  ["a CMR Adapter: the area Module above it fails", "src/lib/files-cmr.ts", 'import { isNotFound } from "@/lib/drive";', 1, ["src/lib/files-cmr.ts", "@/lib/drive", "never the area Module"]],
  ["a CMR Adapter: a type-only import of another Module fails", "src/lib/mail-cmr.ts", 'import type { Mail } from "./email";', 1, ["src/lib/mail-cmr.ts", "./email"]],
  ["a CMR Adapter: a dynamic import and an export-from fail", "src/lib/files-cmr.ts", 'const p = await import("@/lib/payload");\nexport { readJson } from "./drive";', 2, ["src/lib/files-cmr.ts"]],
  ["a CMR Adapter: a package fails", "src/lib/files-cmr.ts", 'import { z } from "zod";', 1, ["src/lib/files-cmr.ts", "zod"]],
  ["any other Module may import the Drive Module", "src/lib/roster.ts", 'import { readFile } from "@/lib/drive";', 0, []],
];
for (const [name, rel, source, want, words] of WIRE_SELF_TESTS) {
  const found = wireRule(rel, source);
  const missing = found.flatMap((h) => words.filter((w) => !h.includes(w)));
  if (found.length !== want || missing.length) { console.error(`lint self-test failed: "${name}" gave ${found.length} hit(s), wanted ${want}${missing.length ? `; a hit does not name ${missing.join(", ")}` : ""}`); process.exit(1); }
}

/* ---------- 9. The list of actions Mordecai calls (src/lib/connector-actions.json) is the source's calls, and the committed connector code's ---------- */
const ACTIONS_LIST_FILE = "src/lib/connector-actions.json";
// The Copilot Studio client is reached through a glob and described by this interface, so its methods are the interface's, not `Client.method(` calls.
const COPILOT_CLIENT = { client: "MicrosoftCopilotStudioService", file: "src/lib/agent.ts", interface: "CopilotStudioService" };

/** The generated clients one source file uses, as { calls: [{ client, method, line }], hits }: a hit for each use that is not a call of a method (the list cannot follow it). */
function clientUses(rel, text, clients) {
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, rel.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const at = (n) => sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
  const calls = [];
  const hits = [];
  const hit = (n, client, why) => hits.push(`${rel}:${at(n)}: ${rel} uses the generated client ${client} ${why}: the list of actions (${ACTIONS_LIST_FILE}) cannot follow that, so call a method on it directly (\`${client}.Method(...)\`)`);
  const visit = (n) => {
    if (ts.isImportDeclaration(n) || (ts.isExportDeclaration(n) && n.moduleSpecifier)) {
      // Rule 6 holds what these name; a rename here is an alias, and every call on the new name would go unseen.
      const named = ts.isImportDeclaration(n) ? n.importClause?.namedBindings : n.exportClause;
      if (named && (ts.isNamedImports(named) || ts.isNamedExports(named))) for (const e of named.elements) if (e.propertyName && clients.has(e.propertyName.text)) hit(e, e.propertyName.text, `under another name (${e.name.text})`);
      return;
    }
    if (ts.isIdentifier(n) && clients.has(n.text)) {
      const p = n.parent;
      const own = rel === COPILOT_CLIENT.file && n.text === COPILOT_CLIENT.client; // the agent Module's glob names the Copilot Studio client as a key of what it loads
      if (ts.isPropertyAccessExpression(p) && p.expression === n) {
        if (ts.isCallExpression(p.parent) && p.parent.expression === p) calls.push({ client: n.text, method: p.name.text, line: at(p) });
        else hit(p, n.text, `as \`${n.text}.${p.name.text}\` without calling it (an alias, an argument or a return)`);
      } else if (ts.isElementAccessExpression(p) && p.expression === n) hit(p, n.text, "with a computed member");
      else if (own && ((ts.isPropertyAccessExpression(p) && p.name === n) || (ts.isPropertySignature(p) && p.name === n) || (ts.isPropertyAssignment(p) && p.name === n))) { /* a key of the glob's result */ }
      else hit(n, n.text, ts.isBindingElement(p) ? "in a destructuring" : ts.isShorthandPropertyAssignment(p) || ts.isSpreadAssignment(p) || ts.isSpreadElement(p) ? "in an object or a spread" : ts.isVariableDeclaration(p) ? "as a value copied to another name" : ts.isCallExpression(p) || ts.isNewExpression(p) ? "as an argument" : "other than by calling a method on it");
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  if (rel === COPILOT_CLIENT.file) {
    sf.forEachChild(function find(n) {
      if (ts.isInterfaceDeclaration(n) && n.name.text === COPILOT_CLIENT.interface) for (const m of n.members) if (m.name && ts.isIdentifier(m.name)) calls.push({ client: COPILOT_CLIENT.client, method: m.name.text, line: at(m) });
    });
  }
  return { calls, hits };
}

/** The failures of the list of actions against the source ({ rel: text }), the committed client files ({ client: text }) and the registration file (ms.config.json, parsed). */
function actionHits(files, list, services, registration) {
  const clients = new Set([...list.map((c) => c.client), ...Object.keys(services)]);
  const out = [];
  const called = new Set();
  const listed = new Set(list.flatMap((c) => c.actions.map((a) => `${c.client}.${a.method}`)));
  for (const [rel, text] of Object.entries(files)) {
    const { calls, hits } = clientUses(rel, text, clients);
    out.push(...hits);
    for (const { client, method, line } of calls) {
      called.add(`${client}.${method}`);
      if (!listed.has(`${client}.${method}`)) out.push(`${rel}:${line}: ${rel} calls ${client}.${method}, which the list of actions (${ACTIONS_LIST_FILE}) does not hold: add it, with Microsoft's name for the action and a feature phrase, so setup can tell a Manager when a data policy blocks it`);
    }
  }
  const references = Object.values(registration?.connectionReferences ?? {});
  for (const c of list) {
    const file = `generated/services/${c.client}.ts`;
    const service = services[c.client];
    const where = `${ACTIONS_LIST_FILE}: ${c.client}`;
    if (service === undefined) { out.push(`${where}: the committed connector code holds no ${file}: the list names a client that is not there`); continue; }
    const source = /static\s+readonly\s+dataSourceName\s*=\s*['"]([^'"]+)['"]/.exec(service)?.[1];
    if (source !== c.connector) out.push(`${where}: the list says the connector id is "${c.connector}", ${file} says "${source}"`);
    const registered = references.find((r) => r?.dataSources?.includes(c.connector));
    if (!registered) out.push(`${where}: ms.config.json registers no connector "${c.connector}"`);
    else if (registered.displayName !== c.name) out.push(`${where}: the list says the connector is "${c.name}", ms.config.json says "${registered.displayName}"`);
    const methods = serviceMethods(service);
    for (const a of c.actions) {
      const id = `${c.client}.${a.method}`;
      const found = methods.find((m) => m.method === a.method);
      if (!found) out.push(`${ACTIONS_LIST_FILE}: ${id} is not a static method of ${file}: the list names an action the committed connector code does not hold`);
      else if (found.action !== a.action) out.push(`${ACTIONS_LIST_FILE}: ${id} is "${a.action}" in the list, but the first line of its comment in ${file} is "${found.action}"`);
      if (!called.has(id)) out.push(`${ACTIONS_LIST_FILE}: lists ${id}, which no source calls: remove it, so the list shrinks as areas move to the Adapter Modules`);
    }
  }
  return out;
}

// A client file as the setup tool writes it, with the methods { name: first line of its comment }.
const sampleService = (client, source, methods) =>
  `export class ${client} {\n  private static readonly dataSourceName = '${source}';\n${Object.entries(methods)
    .map(([m, action]) => `\n  /**\n   * ${action}\n   * What it does.\n   */\n  public static async ${m}(a: string): Promise<void> {\n    return;\n  }\n`)
    .join("")}}\n`;
const sampleEntry = (client, connector, name, method, action) => ({ client, connector, name, actions: [{ method, action, feature: "sending email" }] });
const SAMPLE_ACTIONS = [
  sampleEntry("Office365OutlookService", "office365", "Office 365 Outlook", "SendEmailV2", "Send an email (V2)"),
  sampleEntry("SharePointService", "sharepointonline", "SharePoint", "GetItems", "Get items"),
  sampleEntry("MicrosoftCopilotStudioService", "microsoftcopilotstudio", "Microsoft Copilot Studio", "ExecuteCopilotAsyncV2", "Execute Agent and wait"),
];
const SAMPLE_SERVICES = {
  Office365OutlookService: sampleService("Office365OutlookService", "office365", { SendEmailV2: "Send an email (V2)", GetEmailsV2: "Get emails (V2)" }),
  SharePointService: sampleService("SharePointService", "sharepointonline", { GetItems: "Get items" }),
  MicrosoftCopilotStudioService: sampleService("MicrosoftCopilotStudioService", "microsoftcopilotstudio", { ExecuteCopilotAsyncV2: "Execute Agent and wait" }),
  Office365UsersService: sampleService("Office365UsersService", "office365users", { MyProfile_V2: "Get my profile (V2)" }), // a generated client the list holds nothing of
};
const SAMPLE_REGISTRATION = {
  connectionReferences: {
    a: { dataSources: ["office365"], displayName: "Office 365 Outlook" },
    b: { dataSources: ["sharepointonline"], displayName: "SharePoint" },
    c: { dataSources: ["microsoftcopilotstudio"], displayName: "Microsoft Copilot Studio" },
  },
};
const SAMPLE_AGENT = 'export interface CopilotStudioService {\n  ExecuteCopilotAsyncV2(copilot: string): Promise<void>;\n}\nconst found = import.meta.glob<{ MicrosoftCopilotStudioService?: CopilotStudioService }>("../../generated/services/MicrosoftCopilotStudioService.ts");\nconst s = (await Object.values(found)[0]()).MicrosoftCopilotStudioService;';
const SAMPLE_SOURCE = {
  "src/lib/email.ts": 'import { Office365OutlookService } from "../../generated";\nexport const send = () => Office365OutlookService.SendEmailV2({});',
  "src/lib/votes.ts": 'import { SharePointService } from "../../generated";\nexport const read = async () => (await SharePointService.GetItems("a")).data;',
  "src/lib/agent.ts": SAMPLE_AGENT,
};
const withFile = (rel, text) => ({ ...SAMPLE_SOURCE, [rel]: text });
const withService = (client, text) => ({ ...SAMPLE_SERVICES, [client]: text });
const withEntry = (client, action) => SAMPLE_ACTIONS.map((c) => (c.client === client ? { ...c, actions: [...c.actions, action] } : c));
const changed = (client, field, value) => SAMPLE_ACTIONS.map((c) => (c.client === client ? (field === "action" ? { ...c, actions: [{ ...c.actions[0], action: value }] } : { ...c, [field]: value }) : c));
const ACTION_SELF_TESTS = [
  // [name, source files, list, committed client files, registration, number of hits, words every hit must hold]
  ["the sample passes: every call is listed, every entry is called and true to the committed code", SAMPLE_SOURCE, SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 0, []],
  ["a call added with no entry fails, naming the file, the line and the method", withFile("src/lib/mail.ts", 'import { Office365OutlookService } from "../../generated";\n\nexport const a = () => Office365OutlookService.GetEmailsV2();'), SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 1, ["src/lib/mail.ts:3", "Office365OutlookService.GetEmailsV2"]],
  ["a call on a client the list does not hold fails", withFile("src/lib/mail.ts", "export const a = () => Office365UsersService.MyProfile_V2();"), SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 1, ["src/lib/mail.ts:1", "Office365UsersService.MyProfile_V2"]],
  ["the calls are read in a tsx file too", withFile("src/components/x.tsx", "export const X = () => <p>{String(SharePointService.PostItem())}</p>;"), SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 1, ["src/components/x.tsx:1", "SharePointService.PostItem"]],
  ["an entry no call uses fails, naming the list and the method", { ...SAMPLE_SOURCE, "src/lib/votes.ts": "export const none = 1;" }, SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 1, ["src/lib/connector-actions.json", "SharePointService.GetItems", "no source calls"]],
  ["an entry for the Copilot Studio client the agent Module's interface no longer holds fails", { ...SAMPLE_SOURCE, "src/lib/agent.ts": SAMPLE_AGENT.replace("ExecuteCopilotAsyncV2", "Other") }, SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 2, ["MicrosoftCopilotStudioService."]],
  ["a method of the interface with no entry fails, naming the agent Module and its line", withFile("src/lib/agent.ts", SAMPLE_AGENT.replace("ExecuteCopilotAsyncV2(copilot: string): Promise<void>;", "ExecuteCopilotAsyncV2(copilot: string): Promise<void>;\n  ExecuteCopilot(copilot: string): Promise<void>;")), SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 1, ["src/lib/agent.ts:3", "MicrosoftCopilotStudioService.ExecuteCopilot"]],
  ["a method that is not in the committed client file fails", SAMPLE_SOURCE, withEntry("SharePointService", { method: "Gone", action: "Gone", feature: "x" }), SAMPLE_SERVICES, SAMPLE_REGISTRATION, 2, ["SharePointService.Gone"]],
  ["a wrong action name fails", SAMPLE_SOURCE, changed("Office365OutlookService", "action", "Send mail"), SAMPLE_SERVICES, SAMPLE_REGISTRATION, 1, ["Office365OutlookService.SendEmailV2", "Send mail", "Send an email (V2)"]],
  ["a wrong connector id fails", SAMPLE_SOURCE, changed("Office365OutlookService", "connector", "outlook"), SAMPLE_SERVICES, SAMPLE_REGISTRATION, 2, ["Office365OutlookService", "outlook"]],
  ["a wrong display name fails", SAMPLE_SOURCE, changed("SharePointService", "name", "SharePoint Online"), SAMPLE_SERVICES, SAMPLE_REGISTRATION, 1, ["SharePointService", "SharePoint Online", "SharePoint"]],
  ["a client with no committed client file fails", SAMPLE_SOURCE, SAMPLE_ACTIONS, { ...SAMPLE_SERVICES, SharePointService: undefined }, SAMPLE_REGISTRATION, 1, ["SharePointService", "generated/services/SharePointService.ts"]],
  ["a client file whose methods are not static methods fails", SAMPLE_SOURCE, SAMPLE_ACTIONS, withService("SharePointService", "export class SharePointService {\n  private static readonly dataSourceName = 'sharepointonline';\n  static methods = { async GetItems() {} };\n}"), SAMPLE_REGISTRATION, 1, ["SharePointService.GetItems"]],
  ["a client the registration does not hold fails", SAMPLE_SOURCE, SAMPLE_ACTIONS, SAMPLE_SERVICES, { connectionReferences: { a: SAMPLE_REGISTRATION.connectionReferences.a, c: SAMPLE_REGISTRATION.connectionReferences.c } }, 1, ["SharePointService", "sharepointonline", "ms.config.json"]],
  ["const f = Service.Method fails closed", withFile("src/lib/x.ts", "const f = SharePointService.GetItems;\nf();"), SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 1, ["src/lib/x.ts:1", "SharePointService.GetItems"]],
  ['Service["Method"] fails closed', withFile("src/lib/x.ts", 'SharePointService["GetItems"]("a");'), SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 1, ["src/lib/x.ts:1", "SharePointService", "computed"]],
  ["Service[name] fails closed", withFile("src/lib/x.ts", 'const k = "GetItems";\nSharePointService[k]("a");'), SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 1, ["src/lib/x.ts:2", "computed"]],
  ["the client passed as an argument fails closed", withFile("src/lib/x.ts", "run(SharePointService);"), SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 1, ["src/lib/x.ts:1", "SharePointService", "argument"]],
  ["the client copied to another name fails closed", withFile("src/lib/x.ts", "const S = SharePointService;\nS.GetItems('a');"), SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 1, ["src/lib/x.ts:1", "copied"]],
  ["the client renamed on import fails closed", withFile("src/lib/x.ts", 'import { SharePointService as S } from "../../generated";\nS.GetItems("a");'), SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 1, ["src/lib/x.ts:1", "SharePointService", "another name"]],
  ["a method taken out by destructuring fails closed", withFile("src/lib/x.ts", "const { GetItems } = SharePointService;\nGetItems('a');"), SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 1, ["src/lib/x.ts:1", "SharePointService"]],
  ["the client spread into an object fails closed", withFile("src/lib/x.ts", "export const all = { ...SharePointService };"), SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 1, ["src/lib/x.ts:1", "SharePointService"]],
  ["the client as a shorthand property fails closed", withFile("src/lib/x.ts", "export const all = { SharePointService };"), SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 1, ["src/lib/x.ts:1", "SharePointService"]],
  ["the client exported fails closed", withFile("src/lib/x.ts", "export { SharePointService };"), SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 1, ["src/lib/x.ts:1", "SharePointService"]],
  ["the Copilot Studio client's name as a key outside the agent Module fails closed", withFile("src/lib/x.ts", "const f = (m: { MicrosoftCopilotStudioService?: unknown }) => m.MicrosoftCopilotStudioService;"), SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 2, ["src/lib/x.ts:1", "MicrosoftCopilotStudioService"]],
  ["a method name that merely matches, a string and a comment are not uses", withFile("src/lib/x.ts", '// SharePointService.Gone()\nconst a = "SharePointService.Gone()"; const other = { GetItems() {} }; other.GetItems();'), SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 0, []],
  ["another object's method of the same name is not a call on the client", withFile("src/lib/x.ts", "const svc = { SendEmailV2() {} }; svc.SendEmailV2();"), SAMPLE_ACTIONS, SAMPLE_SERVICES, SAMPLE_REGISTRATION, 0, []],
];
for (const [name, files, list, services, registration, want, words] of ACTION_SELF_TESTS) {
  const found = actionHits(files, list, services, registration);
  const missing = found.flatMap((h) => words.filter((w) => !h.includes(w)));
  if (found.length !== want || missing.length) { console.error(`lint self-test failed: "${name}" gave ${found.length} hit(s), wanted ${want}${missing.length ? `; a hit does not name ${missing.join(", ")}` : ""}\n${found.join("\n")}`); process.exit(1); }
}

const bad = [];
const srcFiles = walk(path.join(APP, "src")).filter((f) => /\.(ts|tsx)$/.test(f));
const srcTexts = {};
for (const f of srcFiles) {
  const rel = path.relative(APP, f).replaceAll("\\", "/");
  const text = fs.readFileSync(f, "utf8");
  bad.push(...bypasses(rel, text), ...cuts(rel, text), ...top5s(rel, text), ...wireRule(rel, text));
  srcTexts[rel] = text;
}
bad.push(...reachesAll(srcTexts));
try {
  const services = {};
  for (const f of fs.readdirSync(path.join(APP, "generated", "services"))) if (f.endsWith(".ts")) services[f.slice(0, -3)] = fs.readFileSync(path.join(APP, "generated", "services", f), "utf8");
  bad.push(...actionHits(srcTexts, actionList(APP), services, JSON.parse(fs.readFileSync(path.join(APP, "ms.config.json"), "utf8"))));
} catch (e) {
  bad.push(`${ACTIONS_LIST_FILE}: the list of actions could not be checked: ${e instanceof Error ? e.message : e}`);
}
const styleSheets = walk(path.join(APP, "src")).filter((f) => f.endsWith(".css"));
for (const f of styleSheets) bad.push(...cuts(path.relative(APP, f).replaceAll("\\", "/"), fs.readFileSync(f, "utf8")));

/* ---------- 7. The ESLint rule that keeps SheetJS from reading spreadsheets (issue #197) ---------- */
// The two Dependabot alerts on xlsx 0.18.5 are dismissed as "vulnerable code not used" because Mordecai only writes workbooks.
// `aether-app/no-sheetjs-read` in eslint.config.js keeps that true. This proves, with the project's own ESLint config, that the rule
// goes red on a read and stays green on a write, so a config that loses the rule (a template refresh, a re-listed rule block) fails the gate.
const SHEETJS_RULE = "aether-app/no-sheetjs-read";
const SHEETJS_PROBES = [
  // [name, file the source is linted as, source, number of reports from the rule]
  ["XLSX.read on the namespace import", "src/lib/x.ts", 'import * as XLSX from "xlsx"; export const b = (d: ArrayBuffer) => XLSX.read(d);', 1],
  ["readFile on the namespace import", "src/lib/x.ts", 'import * as XLSX from "xlsx"; XLSX.readFile("a.xlsx");', 1],
  ["readFileSync on the namespace import", "src/lib/x.ts", 'import * as XLSX from "xlsx"; XLSX.readFileSync("a.xlsx");', 1],
  ["the namespace under another name", "src/lib/x.ts", 'import * as Sheets from "xlsx"; Sheets.read(new Uint8Array());', 1],
  ["the default import", "src/lib/x.ts", 'import XLSX from "xlsx"; XLSX.read(new Uint8Array());', 1],
  ["read imported by name", "src/lib/x.ts", 'import { read } from "xlsx"; read(new Uint8Array());', 1],
  ["read imported by name and renamed", "src/lib/x.ts", 'import { read as parse } from "xlsx"; parse(new Uint8Array());', 1],
  ["readFile imported by name next to writers", "src/lib/x.ts", 'import { readFile, write, utils } from "xlsx"; readFile("a.xlsx");', 1],
  ["read named by a string key", "src/lib/x.ts", 'import * as XLSX from "xlsx"; XLSX["read"](new Uint8Array());', 1],
  ["read taken out of the namespace", "src/lib/x.ts", 'import * as XLSX from "xlsx"; const { read } = XLSX; read(new Uint8Array());', 1],
  ["read kept in a variable", "src/lib/x.ts", 'import * as XLSX from "xlsx"; const r = XLSX.read; r(new Uint8Array());', 1],
  ["the namespace copied to a variable", "src/lib/x.ts", 'import * as XLSX from "xlsx"; const X = XLSX; X.read(new Uint8Array());', 1],
  ["read through .default on the namespace", "src/lib/x.ts", 'import * as XLSX from "xlsx"; XLSX.default.read(new Uint8Array());', 1],
  ["read assigned out of the namespace", "src/lib/x.ts", 'import * as XLSX from "xlsx"; let r: unknown; ({ read: r } = XLSX); void r;', 1],
  ["read left in the rest of a destructuring", "src/lib/x.ts", 'import * as XLSX from "xlsx"; const { utils, ...rest } = XLSX; void utils; rest.read(new Uint8Array());', 1],
  ["read taken out by a template key", "src/lib/x.ts", 'import * as XLSX from "xlsx"; const { [`read`]: r } = XLSX; r(new Uint8Array());', 1],
  ["the namespace handed to a function that reads", "src/lib/x.ts", 'import * as XLSX from "xlsx"; const f = (m: typeof XLSX) => m.read(new Uint8Array()); f(XLSX);', 1],
  ["the namespace exported for another Module to read", "src/lib/x.ts", 'import * as XLSX from "xlsx"; export { XLSX };', 1],
  ["a member named by a variable", "src/lib/x.ts", 'import * as XLSX from "xlsx"; const k = "read"; (XLSX as unknown as Record<string, (d: Uint8Array) => unknown>)[k](new Uint8Array());', 1],
  ["the namespace spread into an object", "src/lib/x.ts", 'import * as XLSX from "xlsx"; export const all = { ...XLSX };', 1],
  ["the default taken by name", "src/lib/x.ts", 'import { default as Sheets } from "xlsx"; const S = Sheets; S.read(new Uint8Array());', 1],
  ["only writers named on the namespace and its default", "src/lib/x.ts", 'import * as XLSX from "xlsx"; XLSX.default.utils.book_new(); const { utils, write } = XLSX; void utils; void write;', 0],
  ["a type of the namespace and a type taken from it", "src/lib/x.ts", 'import * as XLSX from "xlsx"; export type W = XLSX.WorkBook; export type T = typeof XLSX; export type U = typeof XLSX.utils;', 0],
  ["read through a type assertion", "src/lib/x.ts", 'import * as XLSX from "xlsx"; (XLSX as unknown as { read: (d: Uint8Array) => unknown }).read(new Uint8Array());', 1],
  ["read re-exported by name", "src/lib/x.ts", 'export { read } from "xlsx";', 1],
  ["everything re-exported", "src/lib/x.ts", 'export * from "xlsx";', 1],
  ["the default re-exported for another Module to read", "src/lib/x.ts", 'export { default } from "xlsx";', 1],
  ["the default re-exported under another name", "src/lib/x.ts", 'export { default as Sheets } from "xlsx";', 1],
  ["an import-equals require, which the rule cannot follow", "src/lib/x.ts", 'import XLSX = require("xlsx"); XLSX.read(new Uint8Array());', 1],
  ["writers re-exported by name", "src/lib/x.ts", 'export { write, utils } from "xlsx";', 0],
  ["a file in a tsx Module", "src/components/x.tsx", 'import * as XLSX from "xlsx"; export const X = () => <p>{String(XLSX.read(new Uint8Array()))}</p>;', 1],
  ["a subpath of the package", "src/lib/x.ts", 'import * as XLSX from "xlsx/xlsx.mjs"; XLSX.read(new Uint8Array());', 1],
  ["a dynamic import, which the rule cannot follow", "src/lib/x.ts", 'export const load = () => import("xlsx");', 1],
  ["a require, which the rule cannot follow", "src/lib/x.ts", 'const XLSX = require("xlsx"); XLSX.read(new Uint8Array());', 1],
  ["a Module that locks its own rule block still has the rule", "src/lib/barcode-scan.ts", 'import * as XLSX from "xlsx"; XLSX.read(new Uint8Array());', 1],
  ["the export's own calls: build, append, write and read back what it built", "src/lib/boss-export.ts", 'import * as XLSX from "xlsx"; const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[1]]), "a"); XLSX.utils.sheet_to_json(wb.Sheets.a, { header: 1 }); XLSX.write(wb, { bookType: "xlsx", type: "array" }); XLSX.writeFile(wb, "a.xlsx");', 0],
  ["writers imported by name", "src/lib/x.ts", 'import { write, writeFile, utils } from "xlsx"; write(utils.book_new(), { bookType: "xlsx", type: "array" }); writeFile(utils.book_new(), "a.xlsx");', 0],
  ["a type from the package", "src/lib/x.ts", 'import type { WorkBook } from "xlsx"; export type W = WorkBook;', 0],
  ["a read that is not SheetJS's", "src/lib/x.ts", 'import { read } from "./other"; import * as Other from "./other2"; const reader = { read() { return 1; } }; read(); Other.read(); reader.read();', 0],
  ["a local object that happens to be called XLSX", "src/lib/x.ts", 'const XLSX = { read() { return 1; } }; XLSX.read();', 0],
  ["a stream reader", "src/lib/x.ts", 'export const next = (r: ReadableStreamDefaultReader<string>) => r.read();', 0],
  ["outside src the rule does not apply", "scripts/x.mjs", 'import * as XLSX from "xlsx"; XLSX.read(new Uint8Array());', 0],
];
const sheetjsEslint = new ESLint({ cwd: APP, overrideConfigFile: path.join(APP, "eslint.config.js") });
for (const [name, rel, source, want] of SHEETJS_PROBES) {
  const [result] = await sheetjsEslint.lintText(source, { filePath: path.join(APP, rel) });
  const hits = result.messages.filter((m) => m.ruleId === SHEETJS_RULE);
  const words = hits.filter((m) => !m.message.includes("#197") || !/read/i.test(m.message));
  if (hits.length !== want || words.length) { console.error(`lint self-test failed: "${name}" gave ${hits.length} ${SHEETJS_RULE} report(s), wanted ${want}${words.length ? "; a report does not name issue #197 and say why reading is banned" : ""}${result.messages.length && !hits.length ? ` (ESLint said: ${result.messages.map((m) => m.message).join("; ")})` : ""}`); process.exit(1); }
}

/* ---------- 10. No undefined names in the installers and their harnesses ---------- */
const UNDEFINED_DIRS = ["scripts/install", "tests/installer"];
const undefinedEslint = new ESLint({ cwd: APP, overrideConfigFile: true, overrideConfig: { languageOptions: { globals: globals.node }, rules: { "no-undef": "error" } } });
const undefinedNames = (results) =>
  results.flatMap((r) => r.messages.map((m) => `${path.relative(APP, r.filePath).replaceAll("\\", "/")}:${m.line}: ${m.message} Nothing declares or imports it, so the line fails only when it runs (on the Mac or Windows CI machine).`));
const UNDEFINED_SELF_TESTS = [
  // [name, file the source is linted as, source, number of reports]
  ["a helper another Module keeps to itself", "tests/installer/x.mjs", 'import fs from "node:fs"; export const t = (f) => read(f) ?? fs.existsSync(f);', 1],
  ["a name imported, declared or global to Node.js", "scripts/install/x.mjs", 'import fs from "node:fs"; const read = (f) => fs.readFileSync(f, "utf8"); export const t = (f) => [read(f), process.platform, Buffer.alloc(0), console, URL, structuredClone];', 0],
  ["a CommonJS script's require, module and __dirname", "tests/installer/x.cjs", 'const fs = require("node:fs"); module.exports = () => fs.existsSync(__dirname);', 0],
];
for (const [name, rel, source, want] of UNDEFINED_SELF_TESTS) {
  const got = undefinedNames(await undefinedEslint.lintText(source, { filePath: path.join(APP, rel) }));
  if (got.length !== want) { console.error(`lint self-test failed: "${name}" gave ${got.length} report(s), wanted ${want}${got.length ? `\n${got.join("\n")}` : ""}`); process.exit(1); }
}
const undefinedResults = await undefinedEslint.lintFiles(UNDEFINED_DIRS);
bad.push(...undefinedNames(undefinedResults));

/* ---------- The generated Copilot Studio client still fits the call agent.ts makes ---------- */
// agent.ts finds the client with a glob, so tsc can't check the call. This compiles tests/lint/copilot-client.types.ts, which
// assigns the generated class to agent.ts's own description of it. Skipped when the client isn't in generated/ (a copy without Gestalt).
const GENERATED_CLIENT = path.join(APP, "generated", "services", "MicrosoftCopilotStudioService.ts");
if (fs.existsSync(GENERATED_CLIENT)) {
  const typesFile = path.join(HERE, "copilot-client.types.ts");
  const config = ts.readConfigFile(path.join(APP, "tsconfig.app.json"), ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, APP);
  const program = ts.createProgram({ rootNames: [typesFile], options: { ...parsed.options, noEmit: true, incremental: false, tsBuildInfoFile: undefined } });
  const own = ts.getPreEmitDiagnostics(program, program.getSourceFile(typesFile));
  for (const d of own) bad.push(`tests/lint/copilot-client.types.ts: ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}\n  The generated Copilot Studio client no longer fits what src/lib/agent.ts calls (CopilotStudioService): change one to match the other.`);
}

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
console.log(`test lint ok (${srcFiles.length} src files, ${styleSheets.length} style sheets, ${undefinedResults.length} installer and harness scripts, ${SELF_TESTS.length + TEXT_SELF_TESTS.length + REACH_SELF_TESTS.length + REACH_ALL_TESTS.length + SHEETJS_PROBES.length + WIRE_SELF_TESTS.length + ACTION_SELF_TESTS.length + UNDEFINED_SELF_TESTS.length} self-tests, Copilot Studio client type check ${fs.existsSync(GENERATED_CLIENT) ? "run" : "skipped"})`);
