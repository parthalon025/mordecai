// Proves each rule of tests/lint/local-route.mjs on sample files: a clean program passes, and every banned pattern of
// threat 10 (docs/specs/local-route.md) is caught by its own rule. Run by the gate:
//   node tests/lint/local-route.test.mjs
import { localRouteProblems } from "./local-route.mjs";

const CLEAN = {
  "local/package.json": JSON.stringify({ name: "x", private: true, type: "module" }),
  "local/main.ts": 'import { PublicClientApplication } from "@azure/msal-node";\nimport { startProgram } from "./src/program.ts";\n',
  "local/src/graph.ts": 'export const HOST = "https://graph.microsoft.com";\n',
  "local/src/config.ts": 'const LOGIN = "login.microsoftonline.com";\n',
  "local/src/msal-tokens.ts": 'import type { PublicClientApplication } from "@azure/msal-node";\nconst at = "https://login.microsoftonline.us";\n',
  "local/src/data-dir.ts": 'spawn(path.join(process.env.SystemRoot ?? "C:\\\\Windows", "System32", "icacls.exe"), args);\n',
  "local/pages/status.css": ":root {\n  --status-space-1: 0.5rem;\n  --status-measure: 36rem;\n}\n.x { margin: var(--status-space-1); color: var(--foreground); line-height: 1.5; }\n",
  "local/pages/boot.js": 'const SESSION_STORAGE_KEY = "mordecai.localSession";\n',
  "local/dist/assets/index-Abc.js": "console.log(1);\n",
};

/** [name, files changed from CLEAN, natives, how many problems, a word every problem names] */
const CASES = [
  ["a clean program", {}, [], 0, ""],
  ["MORDECAI_LOCAL_TEST in the program", { "local/src/program.ts": 'if (process.env.MORDECAI_LOCAL_TEST) {}' }, [], 1, "MORDECAI_LOCAL_TEST"],
  ["MORDECAI_LOCAL_DATA_DIR in the program", { "local/src/data-dir.ts": 'const d = process.env.MORDECAI_LOCAL_DATA_DIR;' }, [], 1, "data-folder"],
  ["an import from tests/", { "local/src/program.ts": 'import { createFakeGraph } from "../../tests/local/fake-graph.ts";' }, [], 1, "tests/"],
  ["a dynamic import from tests/", { "local/main.ts": 'const f = await import("../tests/local/fake-tokens.ts");' }, [], 1, "tests/"],
  ["an export from tests/", { "local/src/ops/index.ts": 'export { x } from "../../../tests/local/fake.ts";' }, [], 1, "tests/"],
  ["a Graph host outside graph.ts", { "local/src/ops/users.ts": 'const u = "https://graph.microsoft.com/v1.0/me";' }, [], 1, "Graph host"],
  ["a national-cloud Graph host outside graph.ts", { "local/src/ops/users.ts": 'const u = "https://dod-graph.microsoft.us";' }, [], 1, "Graph host"],
  ["a login host outside msal-tokens.ts and config.ts", { "local/launch.ts": 'open("https://login.microsoftonline.com/x");' }, [], 1, "login host"],
  ["a runtime import of msal-node outside main.ts", { "local/src/msal-tokens.ts": 'import { PublicClientApplication } from "@azure/msal-node";' }, [], 1, "msal-node"],
  ["a require of msal-node outside main.ts", { "local/src/launcher.ts": 'const m = require("@azure/msal-node");' }, [], 1, "msal-node"],
  ["a type import of msal-node is fine", { "local/src/token-cache.ts": 'import type { ICachePlugin } from "@azure/msal-node";' }, [], 0, ""],
  ["any import of msal-node-extensions", { "local/src/protect-dpapi.ts": 'import type { DataProtectionScope } from "@azure/msal-node-extensions";' }, [], 1, "msal-node-extensions"],
  ["a Windows tool by bare name", { "local/src/data-dir.ts": 'execFileSync("whoami", ["/user"]);' }, [], 1, "System32"],
  ["a Windows tool by bare name with .exe", { "local/src/launcher.ts": "spawn('rundll32.exe', [url]);" }, [], 1, "System32"],
  ["a caret version", { "local/package.json": JSON.stringify({ dependencies: { "@azure/msal-node": "^7.2.4" } }), "local/package-lock.json": "{}" }, [], 1, "exact"],
  ["a tilde dev version", { "local/package.json": JSON.stringify({ devDependencies: { x: "~1.0.0" } }), "local/package-lock.json": "{}" }, [], 1, "exact"],
  ["an override that is not exact", { "local/package.json": JSON.stringify({ overrides: { keytar: "latest" } }) }, [], 1, "override"],
  ["a file: stub override is fine", { "local/package.json": JSON.stringify({ dependencies: { a: "1.2.3" }, overrides: { keytar: "file:./stubs/empty" } }), "local/package-lock.json": "{}" }, [], 0, ""],
  ["dependencies without a lockfile", { "local/package.json": JSON.stringify({ dependencies: { "@azure/msal-node": "7.2.4" } }) }, [], 1, "package-lock"],
  ["a locked package with an install script", { "local/package.json": JSON.stringify({ dependencies: { a: "1.0.0" } }), "local/package-lock.json": JSON.stringify({ packages: { "": {}, "node_modules/keytar": { version: "7.9.0", hasInstallScript: true } } }) }, [], 1, "install script"],
  ["MORDECAI_LOCAL_TEST in the built app", { "local/dist/assets/index-Abc.js": 'var t="MORDECAI_LOCAL_TEST";' }, [], 1, "built app"],
  ["a native file other than dpapi.node", {}, ["local/node_modules/keytar/build/Release/keytar.node"], 1, "native"],
  ["a dll in node_modules", {}, ["local/node_modules/@azure/msal-node-runtime/dist/msalruntime.dll"], 1, "native"],
  ["dpapi.node is allowed", {}, ["local/node_modules/@azure/msal-node-extensions/bin/x64/dpapi.node"], 0, ""],
  ["a hex colour outside :root", { "local/pages/status.css": ":root { --status-space-1: 0.5rem; }\n.x { color: #fff; }" }, [], 1, "colour"],
  ["an rgb() colour outside :root", { "local/pages/status.css": ":root { --status-space-1: 0.5rem; }\n.x { background: rgb(0 0 0); }" }, [], 1, "colour"],
  ["an oklch() colour outside :root", { "local/pages/status.css": ":root {}\n.x { border-color: oklch(0.5 0.1 200); }" }, [], 1, "colour"],
  ["a px length outside :root", { "local/pages/status.css": ":root { --status-space-1: 0.5rem; }\n.x { margin: 8px; }" }, [], 1, "length"],
  ["a rem length outside :root", { "local/pages/status.css": ":root {}\n.x { padding: 1rem var(--status-space-1); }" }, [], 1, "length"],
  ["an em length outside :root", { "local/pages/status.css": ":root {}\n.x { gap: 0.5em; }" }, [], 1, "length"],
  ["a colour in a comment is not a colour", { "local/pages/status.css": ":root {}\n/* color: #fff; margin: 8px; */\n.x { color: var(--foreground); }" }, [], 0, ""],
];

let failed = 0;
for (const [name, change, natives, want, word] of CASES) {
  const problems = localRouteProblems({ files: { ...CLEAN, ...change }, natives });
  const named = problems.every((p) => p.includes(word));
  if (problems.length !== want || !named) {
    failed++;
    console.error(`local-route lint self-test failed: "${name}" gave ${problems.length} problem(s), wanted ${want}${word ? ` naming "${word}"` : ""}\n  ${problems.join("\n  ")}`);
  }
}
if (failed) process.exit(1);
console.log(`local-route lint self-tests ok (${CASES.length})`);
