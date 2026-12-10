// Lint for what eslint cannot say. Run by the gate:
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
// The checks in 2 are proven on sample sources every run (SELF_TESTS); a rule that stops matching fails the gate.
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
  copilot: [],
  // The one place that may name the client's export, on the object the glob found.
  copilotName: ["src/lib/agent.ts"],
};
const USE = {
  clipboard: "copy through <CopyButton> (@/components/copy-button) or copyText (@/lib/copy-text), never the clipboard or execCommand directly",
  download: "save through saveBlob / saveTextFile (@/lib/save-file), never a hand-built download link",
  copilot: "the generated Copilot Studio client is optional (a copy without Gestalt doesn't have it): reach it only through import.meta.glob in src/lib/agent.ts, never an import",
  copilotName: "the generated Copilot Studio client is optional (a copy without Gestalt doesn't have it): only src/lib/agent.ts, which finds it with import.meta.glob, may use MicrosoftCopilotStudioService",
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
];
for (const [name, rel, source, want] of SELF_TESTS) {
  const got = bypasses(rel, source).length;
  if (got !== want) { console.error(`lint self-test failed: "${name}" gave ${got} hit(s), wanted ${want}`); process.exit(1); }
}

const bad = [];
const srcFiles = walk(path.join(APP, "src")).filter((f) => /\.(ts|tsx)$/.test(f));
for (const f of srcFiles) bad.push(...bypasses(path.relative(APP, f).replaceAll("\\", "/"), fs.readFileSync(f, "utf8")));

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
console.log(`test lint ok (${srcFiles.length} src files, ${SELF_TESTS.length} self-tests, Copilot Studio client type check ${fs.existsSync(GENERATED_CLIENT) ? "run" : "skipped"})`);
