// Installer lint. Run by the gate:
//   node tests/lint/installer.mjs
// No installer file may start PowerShell with a command line that downloads a script and runs it
// (powershell.exe -Command "iex ((New-Object Net.WebClient).DownloadString(...))", or irm/iwr piped to iex).
// Microsoft Defender blocks that command line as Trojan:PowerShell/Sacepos on every stock Windows
// computer, and all the person sees is "Access is denied". Download with curl.exe or into a file, then
// run the file with -File (Get-Mordecai.cmd does this).
// The rule is proven on sample lines every run (SELF_TESTS); a rule that stops matching fails the gate.
//
// Second rule: the Mac scripts (scripts/install/*.sh, *.command) run under the bash 3.2 macOS ships.
// CI parses them with bash 3.2 (bash -n), but bash -n cannot see a bash 4+ feature that only fails when
// the line runs: lower/upper-casing expansions, associative arrays, namerefs, mapfile and the like.
// This rule flags those lines (each pattern was checked against bash:3.2 in Docker). A line that
// is meant to stay carries "# bash4-ok: <reason>" and only after bash 3.2 ran it fine. Comment lines are exempt.
//
// Third rule: the three installers install one and the same default ms CLI, pinned to an exact version; it is the
// code-generating partner of the SDK package.json depends on (CODEGEN_PARTNER in scripts/install/setup-check.mjs),
// and its version is the one package.json's devDependencies list for it. Microsoft renamed the SDK and its CLI in
// November 2026 (@microsoft/managed-apps -> @microsoft/cmr-apps, managed-apps-cli -> cmr-cli). A CLI whose partner
// isn't the app's SDK writes imports package.json doesn't list, so every first install's npm run build fails
// (1.13.2). An unpinned name installs whatever npm finds newest on the day, and the installers' check of the setup
// folder can only compare an exact version. Registering (ms app init) writes the CLI into package.json's
// devDependencies; with the same version already there, that edit changes nothing (docs/adr/0014).
// Fourth rule: no file in generated/ imports a Microsoft package package.json doesn't list. The installers run the
// same check (setup-check.mjs sdk) before building, after converting imports of the SDK's earlier name (SDK_RENAMES)
// that a copy connected by an earlier Mordecai still has.
// Both are proven on fixtures every run, and so are that conversion and the setup folder check the installers run
// (setup-check.mjs tool).
// Fifth rule: whether anyone is signed in is read from `ms auth status --json` (and setup-check.mjs auth), never from
// the exit code alone: cmr-cli 1.1.0 exits 0 signed in or out, so a check of the exit code skips the sign-in step and
// the browser sign-in comes unannounced inside `ms app init`.
// Sixth rule: Microsoft Copilot Studio is optional (docs/adr/0002). It is the one of the seven connectors that Microsoft's
// default allowed list of 19 leaves out, so a default install that required it stopped at its last step. The three installers
// require the same six connectors, never list Copilot Studio among them, and add it only when MORDECAI_GESTALT (or the
// remembered answer in the setup folder) says the organization has its own Gestalt, with the same words for yes.
// Eighth rule: Microsoft's setup tool installs from its lock, scripts/install/cli (package.json and package-lock.json).
// `npm install --prefix <setup folder> <tool>` picked the newest of the tool's parts each time, and a company package feed
// serves a version only once it is 7 days old, so a part published that week stopped every install on a company computer
// at "Getting Microsoft's setup tool" with E404, and no test saw it. The lock pins the installers' tool and nothing else,
// every part is a download from the public npm registry (npm swaps its address for the company feed's) with a checksum, and
// the three installers hand the lock folder to setup-check.mjs and run npm ci. CI's company-feed job fetches every part
// of it from the feed (scripts/check-npm-feed.mjs) and runs that npm ci there.
// The line a stop adds after "Microsoft said:" (setup-check.mjs error-line, errorLine) is proven on fixtures of what the
// setup tool prints on its error stream, and so are the command's exit codes.
// The Uninstall icon asks Task Scheduler about the weekly check by the task's name; the installer harness sets
// MORDECAI_TASK_NAME to a throwaway name so no test ever asks about (or deletes) the real task.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import {
  CODEGEN_PARTNER,
  clearTool,
  errorLine,
  foreignSdkImports,
  gestaltNamed,
  microsoftImports,
  parseSpec,
  prepareSdk,
  prepareTool,
  readToolLock,
  renameImports,
  SDK_RENAMES,
  signedOut,
  toolState,
  treeDrift,
  wantedTool,
  writeFileWhole,
} from "../../scripts/install/setup-check.mjs";

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const RUNS = /\b(iex|invoke-expression)\b/i;
const FETCHES = /\b(downloadstring|irm|invoke-restmethod|iwr|invoke-webrequest)\b/i;
const STARTS_POWERSHELL = /\b(powershell|pwsh)(\.exe)?\b/i;
// A line that hands PowerShell a download-and-run command. Comments that explain the rule name no command.
const isCradle = (line) => STARTS_POWERSHELL.test(line) && RUNS.test(line) && FETCHES.test(line);

const SELF_TESTS = [
  [`powershell.exe -NoProfile -Command "iex ((New-Object Net.WebClient).DownloadString('https://x/y.ps1'))"`, true],
  [`("powershell.exe -NoProfile -ExecutionPolicy Bypass -Command ""iex ((New-Object Net.WebClient).DownloadString('$u'))"""),`, true],
  [`pwsh -c "irm https://x/y.ps1 | iex"`, true],
  [`powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%DEST%\\scripts\\install\\install-windows.ps1"`, false],
  [`curl.exe -fsSL -o "%WORK%\\mordecai.zip" "%URL%"`, false],
];
const failures = [];
for (const [line, want] of SELF_TESTS) {
  if (isCradle(line) !== want) failures.push(`self-test: expected ${want ? "a match" : "no match"} for: ${line}`);
}

// bash 4+ features that bash 3.2 rejects only when the line runs. Each regex was run against bash:3.2.
// Command words (mapfile, readarray, coproc) count only where a command can start, so prose in a string is not a hit.
const CMD = String.raw`(?:^|[;&|({]|\b(?:then|do|else)\b)\s*`;
const BASH4 = [
  ["lower/upper-casing expansion ${x,,} ${x^^} ${x,} ${x^}", /\$\{!?[A-Za-z_]\w*(\[[^\]]*\])?(,,?|\^\^?)/],
  ["associative array or nameref (declare/local/typeset -A, -n)", /\b(declare|local|typeset)\s+(-\S+\s+)*-[a-zA-Z]*[An][a-zA-Z]*(\s|$)/],
  ["mapfile / readarray", new RegExp(CMD + String.raw`(mapfile|readarray)\b`)],
  ["[[ -v name ]] / [ -v name ]", /(\[\[?|&&|\|\|)\s+(!\s+)?-v\s/],
  ["|& (pipe stderr)", /(^|[^|])\|&/],
  ["&>> (append stdout and stderr)", /&>>/],
  ["coproc", new RegExp(CMD + String.raw`coproc\b`)],
  ["negative length ${x:off:-n} (the offset form ${x: -1} is fine in 3.2)", /\$\{(@|\*|[A-Za-z_]\w*)(\[[^\]]*\])?:(?:[0-9$(][^:}]*|\s+-?\s*[0-9$(][^:}]*):\s*-/],
];
const OK_MARK = /#\s*bash4-ok:\s*\S/;
// The first bash 4+ feature a line of a Mac script uses, or "". Comment lines and lines marked "# bash4-ok: <reason>" are exempt.
const bash4Hit = (line) => {
  if (/^\s*#/.test(line) || OK_MARK.test(line)) return "";
  return BASH4.find(([, re]) => re.test(line))?.[0] ?? "";
};
const BASH4_TESTS = [
  ['s="${x,,}"', true], ['echo ${name^^}', true], ['echo ${x,}', true], ['echo ${x^}', true], ['echo "${arr[0],,}"', true],
  ['declare -A seen', true], ['local -A seen', true], ['typeset -A seen', true], ['declare -rA seen', true], ['declare -r -A seen', true],
  ['local -n ref=other', true], ['declare -n ref=other', true],
  ['mapfile -t lines < file', true], ['readarray -t lines < file', true], ['x=$(mapfile -t a < f)', true], ['if true; then readarray a < f; fi', true],
  ['[[ -v name ]]', true], ['if [[ ! -v name ]]; then', true], ['[ -v name ]', true], ['[[ -n $a && -v b ]]', true], ['[[ -z $a || ! -v b ]]', true],
  ['cmd |& tee log', true], ['cmd &>> log', true], ['coproc cat', true], ['x=${s:0:-1}', true], ['x=${s: 2: -1}', true], ['x=${@:1:-1}', true],
  // near misses: bash 3.2 runs all of these
  ['x=${y:-,,}', false], ['x=${y:-a,b}', false], ['x=${y//,/ }', false], ['x=${y%,}', false], ['x=${y#^}', false],
  ['declare -a list', false], ['local -r name=value', false], ['local -i n=1', false], ['declare -x NAME', false], ['local name=-n', false],
  ['echo "no mapfile or readarray here"', false], ['printf "coproc"', false],
  ['[[ -f file ]]', false], ['[ "$a" = -v ]', false], ['[[ $a == -v* ]]', false], ['[[ -n $a && -f b ]]', false], ['cmd && other -v x', false],
  ['a || b', false], ['a | b', false], ['a && b', false], ['cmd &> log', false], ['cmd >> log 2>&1', false],
  ['x=${s: -1}', false], ['x=${s:1:2}', false], ['x=${y:-1:-2}', false],
  ['  # mapfile -t lines < file is bash 4', false],
  ['mapfile -t lines < file # bash4-ok: runs under bash 3.2, checked in Docker', false],
];
for (const [line, want] of BASH4_TESTS) {
  if (!!bash4Hit(line) !== want) failures.push(`self-test: expected ${want ? "a bash 4 hit" : "no hit"} for: ${line}`);
}

const files = [
  ...fs.readdirSync(APP).filter((f) => /\.(cmd|command)$/i.test(f)),
  // Files only: scripts/install/cli is the setup tool's lock (the eighth rule).
  ...fs.readdirSync(path.join(APP, "scripts", "install"), { withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join("scripts", "install", e.name)),
];
for (const rel of files) {
  fs.readFileSync(path.join(APP, rel), "utf8")
    .split(/\r?\n/)
    .forEach((line, i) => {
      if (isCradle(line)) failures.push(`${rel}:${i + 1}: PowerShell is given a download-and-run command line, which Defender blocks. Download to a file, then run it with -File.`);
    });
}

// The Mac scripts: every scripts/install/*.sh and the .command file at the top.
const macFiles = files.filter((f) => /\.(sh|command)$/i.test(f));
for (const rel of macFiles) {
  fs.readFileSync(path.join(APP, rel), "utf8")
    .split(/\r?\n/)
    .forEach((line, i) => {
      const hit = bash4Hit(line);
      if (hit) failures.push(`${rel}:${i + 1}: bash 4+ feature (${hit}); macOS ships bash 3.2. Rewrite it, or if bash:3.2 runs the line fine, end it with "# bash4-ok: <reason>".`);
    });
}

// ---- Third rule: one pinned default ms CLI, the partner of the app's SDK ----

// Where each installer names its default CLI (MORDECAI_CLI_PACKAGE overrides it).
const CLI_DEFAULTS = [
  ["scripts/install/install-windows.ps1", /\$CliPackage = if \(\$env:MORDECAI_CLI_PACKAGE\) \{ \$env:MORDECAI_CLI_PACKAGE \} else \{ '([^']+)' \}/],
  ["scripts/install/install-windows.mjs", /const cliPackage = env\.MORDECAI_CLI_PACKAGE \|\| "([^"]+)";/],
  ["scripts/install/install-mac.sh", /CLI_PACKAGE="\$\{MORDECAI_CLI_PACKAGE:-([^}"]+)\}"/],
];
// The problems with the installers' default CLI specs (installer -> spec, undefined when not found) given the app's
// package.json. Empty when they agree.
function cliPinProblems(specs, manifest) {
  const problems = [];
  for (const [file, spec] of Object.entries(specs)) if (!spec) problems.push(`${file}: no default ms CLI found (MORDECAI_CLI_PACKAGE's fallback).`);
  const found = [...new Set(Object.values(specs).filter(Boolean))];
  if (found.length > 1) problems.push(`The installers' default ms CLIs differ: ${found.join(", ")}. All three must install the same one.`);
  const sdks = Object.keys(manifest?.dependencies ?? {}).filter((d) => d in CODEGEN_PARTNER);
  if (sdks.length !== 1) problems.push(`package.json must depend on exactly one of ${Object.keys(CODEGEN_PARTNER).join(", ")} (it depends on ${sdks.join(", ") || "neither"}).`);
  for (const spec of found) {
    const p = parseSpec(spec);
    if (!p?.name || !p.version) problems.push(`The default ms CLI "${spec}" isn't pinned to an exact version (name@1.2.3).`);
    if (p?.name && sdks.length === 1 && p.name !== CODEGEN_PARTNER[sdks[0]]) {
      problems.push(`The default ms CLI ${p.name} writes code for a different SDK than package.json's ${sdks[0]}: use ${CODEGEN_PARTNER[sdks[0]]}.`);
    }
    // Only for the one exact pin the three agree on: the other problems above already cover the rest.
    const dev = manifest?.devDependencies?.[p?.name];
    if (found.length === 1 && p?.name && p.version && dev !== p.version) {
      problems.push(`package.json's devDependencies must list ${p.name} at the installers' version, "${p.version}" (it lists ${dev ? `"${dev}"` : "none"}): registering writes it there.`);
    }
  }
  return problems;
}
const CMR = { "@microsoft/cmr-apps": "1.1.0" };
const PIN = "@microsoft/cmr-cli@1.1.0";
const DEV = { "@microsoft/cmr-cli": "1.1.0" };
const MA = { "@microsoft/managed-apps": "0.5.11" };
const MA_PIN = "@microsoft/managed-apps-cli@0.32.2";
const all = (spec) => ({ a: spec, b: spec, c: spec });
const CLI_PIN_TESTS = [
  [all(PIN), { dependencies: CMR, devDependencies: DEV }, 0],
  [all(MA_PIN), { dependencies: MA, devDependencies: { "@microsoft/managed-apps-cli": "0.32.2" } }, 0], // the pair before the rename
  [all("@microsoft/cmr-cli"), { dependencies: MA }, 2], // main before 1.13.2: unpinned, wrong partner
  [all(PIN), { dependencies: MA, devDependencies: DEV }, 1], // a mismatched pair: cmr-cli writes for cmr-apps
  [all(MA_PIN), { dependencies: CMR, devDependencies: { "@microsoft/managed-apps-cli": "0.32.2" } }, 1], // and the other way round
  [{ a: PIN, b: PIN, c: "@microsoft/cmr-cli@1.0.0" }, { dependencies: CMR, devDependencies: DEV }, 1],
  [all("@microsoft/cmr-cli@^1.1.0"), { dependencies: CMR, devDependencies: DEV }, 1],
  [all("@microsoft/cmr-cli@latest"), { dependencies: CMR, devDependencies: DEV }, 1],
  [{ a: PIN, b: PIN, c: undefined }, { dependencies: CMR, devDependencies: DEV }, 1],
  [all(PIN), { dependencies: { ...CMR, ...MA }, devDependencies: DEV }, 1],
  [all(PIN), { dependencies: { react: "19.0.0" }, devDependencies: DEV }, 1],
  [all(PIN), { dependencies: CMR }, 1], // the CLI missing from devDependencies
  [all(PIN), { dependencies: CMR, devDependencies: { "@microsoft/cmr-cli": "1.0.0" } }, 1], // another version there
  [all(PIN), { dependencies: CMR, devDependencies: { "@microsoft/cmr-cli": "^1.1.0" } }, 1], // a range there
];
for (const [specs, manifest, want] of CLI_PIN_TESTS) {
  const got = cliPinProblems(specs, manifest).length;
  if (got !== want) failures.push(`self-test: expected ${want} CLI pin problem(s), got ${got}, for ${JSON.stringify(specs)} with ${JSON.stringify(manifest)}`);
}
const appManifest = JSON.parse(fs.readFileSync(path.join(APP, "package.json"), "utf8"));
const cliSpecs = Object.fromEntries(CLI_DEFAULTS.map(([rel, re]) => [rel, re.exec(fs.readFileSync(path.join(APP, rel), "utf8"))?.[1]]));
failures.push(...cliPinProblems(cliSpecs, appManifest));

// ---- Fourth rule, and the setup folder check: proven on fixtures, then generated/ checked ----

const IMPORT_TESTS = [
  ["import { getClient } from '@microsoft/managed-apps/data';", ["@microsoft/managed-apps"]],
  ['import type { IOperationResult } from "@microsoft/cmr-apps/data";', ["@microsoft/cmr-apps"]],
  ["const m = await import('@microsoft/cmr-apps');", ["@microsoft/cmr-apps"]],
  ["export * from '@microsoft/cmr-apps/data';", ["@microsoft/cmr-apps"]],
  ["const r = require('@microsoft/cmr-apps')", ["@microsoft/cmr-apps"]],
  ["import { x } from './models/Model';", []],
  ["// generated with @microsoft/cmr-cli", []],
];
for (const [text, want] of IMPORT_TESTS) {
  if (microsoftImports(text).join() !== want.join()) failures.push(`self-test: expected Microsoft imports [${want}] in: ${text}`);
}
// A file in an npm package file (a gzipped tar): 512-byte header, then the content in 512-byte blocks.
const tarball = (files) => {
  const parts = [];
  for (const [name, text] of Object.entries(files)) {
    const body = Buffer.from(text);
    const header = Buffer.alloc(512);
    header.write(name, 0);
    header.write(`${body.length.toString(8).padStart(11, "0")}\0`, 124);
    parts.push(header, body, Buffer.alloc((512 - (body.length % 512)) % 512));
  }
  return gzipSync(Buffer.concat([...parts, Buffer.alloc(1024)]));
};
// Whether "ms auth status --json" says nobody is signed in. cmr-cli 1.1.0 exits 0 either way: only this JSON tells.
const SIGNED_OUT_TESTS = [
  ['{"success":true,"signedIn":false,"activeAccount":null,"accounts":[]}', true],
  ['{"success":true,"signedIn":false}\r\n', true],
  ['Warning: something\n{"success":true,"signedIn":false}\n', true],
  ['{"success":true,"signedIn":true,"activeAccount":{"username":"a@b.c"}}', false],
  ["Not signed in. Run `ms auth login` to authenticate.", false], // text, not JSON: the tool's exit code decides
  ["", false],
  ["{not json", false],
  ['{"success":true}', false],
];
for (const [text, want] of SIGNED_OUT_TESTS) {
  if (signedOut(text) !== want) failures.push(`self-test: expected signedOut ${want} for: ${JSON.stringify(text)}`);
}
// What Microsoft's setup tool prints on its error stream when a call fails (the installers run it with FORCE_COLOR=1): each
// part of an error a red print of its own (util.styleText), a warning yellow. All of it made up.
const red = (text) => `\x1b[31m${text}\x1b[39m\n`;
const yellow = (text) => `\x1b[33m${text}\x1b[39m\n`;
const SESSION = red("Session ID: 0f8e3c2a-1b4d-4e5f-8a9b-0c1d2e3f4a5b");
const ERROR_LINE_TESTS = [
  // a warning before the message
  [yellow("A newer version of the CLI is available (fake).") + red("Couldn't reach the environment (fake).") + SESSION, "Couldn't reach the environment (fake)."],
  // the message, then the service's details
  [red("Deployment failed: the service returned 500 (fake).") + red("Details: The app package was refused (fake).") + SESSION + red("Operation ID: op-0001"),
    "Deployment failed: the service returned 500 (fake). Details: The app package was refused (fake)."],
  // the message, then the tails of what a program it ran printed, over several lines each
  [red("The build didn't finish (fake).") + red("npm error code 1\nnpm error path C:\\x\nnpm error command failed") + red("vite v7 building\nerror during build") + SESSION,
    "The build didn't finish (fake)."],
  // a run of only session lines: nothing a person can use
  [SESSION + red("Operation ID: op-0001"), ""],
  // a red message earlier, then plain lines, then only session lines: the last run decides
  [red("An earlier problem (fake).") + "Retrying\n" + SESSION, ""],
  // a Node.js stack trace, no colour
  ["node:internal/modules/cjs/loader:1228\n  throw err;\n  ^\n\nError: Cannot find module 'x' (fake)\nRequire stack:\n- C:\\fake\\index.js\n    at Module._resolveFilename (node:internal/modules/cjs/loader:1225:15)\n{\n  code: 'MODULE_NOT_FOUND'\n}\n\nNode.js v24.0.0\n",
    "Error: Cannot find module 'x' (fake)"],
  ["", ""],
  // the refusal of a command the tool doesn't know: commander's plain "error:" line (from the tool's code; G6b's snapshot
  // records what the pinned tool really prints)
  ["error: unknown command 'mordecai-contract-probe'\n", "error: unknown command 'mordecai-contract-probe'"],
  // no colour and no error named: the last line that isn't a session line
  ["Something went wrong (fake).\nSession ID: 0f8e3c2a\n", "Something went wrong (fake)."],
  // colour codes, control characters and a spinner's carriage returns out; at most 300 characters on one line
  [red("\x1b[1mBold\x1b[22m and \x07plain (fake)."), "Bold and plain (fake)."],
  [red("x".repeat(400)), `${"x".repeat(297)}...`],
];
for (const [text, want] of ERROR_LINE_TESTS) {
  const got = errorLine(text);
  if (got !== want) failures.push(`self-test: expected errorLine ${JSON.stringify(want)}, got ${JSON.stringify(got)}, for: ${JSON.stringify(text)}`);
}
// The command the installers run: the line and exit 0, or nothing and exit 1.
for (const [text, want] of [[ERROR_LINE_TESTS[1][0], ERROR_LINE_TESTS[1][1]], [SESSION, ""]]) {
  const run = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "error-line"], { input: text, encoding: "utf8" });
  const ok = want ? run.status === 0 && run.stdout === `${want}\n` : run.status === 1 && run.stdout === "";
  if (!ok) failures.push(`self-test: setup-check.mjs error-line gave exit ${run.status} and ${JSON.stringify(run.stdout)} for: ${JSON.stringify(text)}`);
}
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-installer-lint-"));
try {
  // Whether gestalt.config.json names an agent (the installers say what is still missing from it). The same cases are
  // run through the app's own reader in tests/gen/gestalt.ts, so the two can't drift apart.
  const gestaltApp = path.join(fixture, "gestalt-app");
  fs.mkdirSync(gestaltApp, { recursive: true });
  {
    const GESTALT_FILE_TESTS = [
      [undefined, false], // no file: a copy set up before 1.13.2
      ['{"schema":"","environmentId":"","copilotUrl":""}', false], // the file a copy ships with
      ['{"schema":"Default_Gestalt_1a2b3c"}', true],
      ['{"schema":"  Default_Gestalt_1a2b3c "}', true],
      ['{"schema":"has space"}', false],
      ['{"schema":42}', false],
      ["[]", false],
      ["{not json", false],
    ];
    for (const [text, want] of GESTALT_FILE_TESTS) {
      const file = path.join(gestaltApp, "gestalt.config.json");
      if (text === undefined) fs.rmSync(file, { force: true });
      else fs.writeFileSync(file, text);
      if (gestaltNamed(gestaltApp) !== want) failures.push(`self-test: expected gestaltNamed ${want} for: ${JSON.stringify(text)}`);
    }
  }
  const put = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(fixture, rel)), { recursive: true });
    fs.writeFileSync(path.join(fixture, rel), text);
  };
  const expect = (what, ok) => { if (!ok) failures.push(`self-test: ${what}`); };
  // generated/ against package.json
  const app = path.join(fixture, "app");
  const read = (rel) => fs.readFileSync(path.join(fixture, rel), "utf8");
  put("app/package.json", JSON.stringify({ dependencies: CMR, devDependencies: DEV }));
  put("app/generated/services/A.ts", "import { getClient } from '@microsoft/cmr-apps/data';\n");
  expect("generated/ that imports the SDK package.json lists passes", foreignSdkImports(app).length === 0);
  // A copy an earlier Mordecai connected: generated/ imports the SDK under its earlier name.
  const earlier = "import type { IOperationResult } from '@microsoft/managed-apps/data';\nimport { getClient } from \"@microsoft/managed-apps/data\";\n// written by @microsoft/managed-apps-cli\n";
  put("app/generated/services/B.ts", earlier);
  const hits = foreignSdkImports(app);
  expect(`generated/ that imports @microsoft/managed-apps is named once (got ${JSON.stringify(hits)})`, hits.length === 1 && hits[0].file === "generated/services/B.ts" && hits[0].pkg === "@microsoft/managed-apps");
  expect("no generated/ folder passes", foreignSdkImports(fixture).length === 0);
  // The conversion: only the renamed SDK's import specifiers, only when package.json lists the new name and not the old.
  expect("the rename table holds only Microsoft's SDK rename", JSON.stringify(SDK_RENAMES) === JSON.stringify({ "@microsoft/managed-apps": "@microsoft/cmr-apps" }));
  const RENAME_TESTS = [
    ["import { a } from '@microsoft/managed-apps/data';", "import { a } from '@microsoft/cmr-apps/data';"],
    ['export * from "@microsoft/managed-apps";', 'export * from "@microsoft/cmr-apps";'],
    ["const m = await import('@microsoft/managed-apps/app');", "const m = await import('@microsoft/cmr-apps/app');"],
    ["const r = require('@microsoft/managed-apps/data')", "const r = require('@microsoft/cmr-apps/data')"],
    ["import { a } from '@microsoft/managed-apps-cli/x';", null], // another package whose name starts the same
    ['const s = "@microsoft/managed-apps/data";', null], // a string, not an import
    ["// from @microsoft/managed-apps/data", null],
  ];
  for (const [text, want] of RENAME_TESTS) {
    const got = renameImports(text, "@microsoft/managed-apps", "@microsoft/cmr-apps");
    expect(`rename gives ${want ?? "the text unchanged"} for: ${text} (got ${got})`, got === (want ?? text));
  }
  let said = [];
  expect("generated/ in the earlier name is converted and then fits", prepareSdk(app, (m) => said.push(m)) === "fits");
  expect(`the conversion is said in plain words (got ${JSON.stringify(said)})`, said.length === 1 && /written for @microsoft\/managed-apps, which Microsoft renamed @microsoft\/cmr-apps\. Converted 1 file/.test(said[0]));
  expect("the converted file imports the new name, and nothing else in it changed", read("app/generated/services/B.ts") === earlier.replace(/'@microsoft\/managed-apps\/data'/, "'@microsoft/cmr-apps/data'").replace(/"@microsoft\/managed-apps\/data"/, '"@microsoft/cmr-apps/data"'));
  expect("the file already in the new name is untouched", read("app/generated/services/A.ts") === "import { getClient } from '@microsoft/cmr-apps/data';\n");
  said = [];
  expect("a second run converts nothing and fits", prepareSdk(app, (m) => said.push(m)) === "fits" && said.length === 0);
  put("app/generated/services/C.ts", "import { x } from '@microsoft/other-sdk/data';\n");
  said = [];
  expect("an import of a package still unlisted after the conversion doesn't fit", prepareSdk(app, (m) => said.push(m)) === "foreign");
  expect(`and it is named (got ${JSON.stringify(said)})`, said.length === 1 && said[0] === "generated/services/C.ts imports @microsoft/other-sdk, which package.json doesn't list.");
  expect("an unknown package is never converted", read("app/generated/services/C.ts") === "import { x } from '@microsoft/other-sdk/data';\n");
  fs.rmSync(path.join(app, "generated", "services", "C.ts"));
  // package.json still on the earlier name (an app this release didn't build): nothing is converted.
  put("app/package.json", JSON.stringify({ dependencies: MA }));
  put("app/generated/services/B.ts", earlier);
  said = [];
  expect("with the earlier name in package.json, nothing is converted", prepareSdk(app, (m) => said.push(m)) === "foreign" && read("app/generated/services/B.ts") === earlier);
  put("app/package.json", JSON.stringify({ dependencies: { ...CMR, ...MA } }));
  said = [];
  expect("with both names in package.json, nothing is converted", prepareSdk(app, (m) => said.push(m)) === "fits" && said.length === 0 && read("app/generated/services/B.ts") === earlier);
  // A file that can't be written (open in another program, read-only): the installers stop with their own words, not a
  // stack trace, and not the "delete everything" ones. Running again finishes the rest.
  put("app/package.json", JSON.stringify({ dependencies: CMR }));
  put("app/generated/services/B.ts", earlier);
  put("app/generated/services/D.ts", earlier);
  put("app/generated/services/E.ts", earlier);
  let writes = 0;
  const failsOnSecond = (file, text) => {
    if (++writes === 2) throw new Error(`EPERM: operation not permitted, open '${file}'`);
    writeFileWhole(file, text);
  };
  said = [];
  expect("a write that fails is \"stuck\", not a foreign import", prepareSdk(app, (m) => said.push(m), failsOnSecond) === "stuck");
  expect(`and the reason is said (got ${JSON.stringify(said)})`, said.length === 1 && /^EPERM/.test(said[0]));
  const converted = ["B", "D", "E"].filter((n) => !read(`app/generated/services/${n}.ts`).includes("@microsoft/managed-apps/data"));
  expect(`the file written before the failure is converted whole, the others untouched (converted: ${converted})`, converted.length === 1 && ["B", "D", "E"].every((n) => /^import/.test(read(`app/generated/services/${n}.ts`))));
  expect("no staged file is left beside them", fs.readdirSync(path.join(app, "generated", "services")).every((f) => !f.endsWith(".mordecai-new")));
  said = [];
  expect("running again converts the rest and fits", prepareSdk(app, (m) => said.push(m)) === "fits" && /Converted 2 files/.test(said[0] ?? ""));
  expect("then nothing mentions the earlier name", ["B", "D", "E"].every((n) => !read(`app/generated/services/${n}.ts`).includes("@microsoft/managed-apps/data")));
  for (const n of ["B", "D", "E"]) fs.rmSync(path.join(app, "generated", "services", `${n}.ts`));
  put("app/package.json", JSON.stringify({ dependencies: CMR, devDependencies: DEV }));
  // The setup folder: which tool it holds, and what is cleared when it is the wrong one
  const tools = path.join(fixture, "MordecaiSetup");
  const want = wantedTool(PIN);
  expect("an empty setup folder needs the tool", toolState(tools, want).state === "absent");
  const install = (name, version) => {
    put(`MordecaiSetup/package.json`, JSON.stringify({ dependencies: { [name]: `^${version}` } }));
    put(`MordecaiSetup/node_modules/${name}/package.json`, JSON.stringify({ name, version }));
  };
  install("@microsoft/cmr-cli", "1.1.0");
  expect("the pinned tool passes, also when its package.json asks for a range (as npm writes it)", toolState(tools, want).state === "ok");
  expect("a bare name passes any version", toolState(tools, wantedTool("@microsoft/cmr-cli")).state === "ok");
  expect("another version is different", toolState(tools, wantedTool("@microsoft/cmr-cli@1.2.0")).state === "different");
  for (const f of ["app-dir", "installed-version", "Update Mordecai.cmd", "logs/setup.log"]) put(`MordecaiSetup/${f}`, "kept");
  clearTool(tools);
  install("@microsoft/managed-apps-cli", "0.32.2");
  const now = toolState(tools, want);
  expect(`managed-apps-cli 0.32.2 is different and named (got ${JSON.stringify(now)})`, now.state === "different" && now.found === "@microsoft/managed-apps-cli 0.32.2");
  clearTool(tools);
  expect("clearing removes the tool's node_modules, package.json and package-lock.json", ["node_modules", "package.json", "package-lock.json"].every((f) => !fs.existsSync(path.join(tools, f))));
  expect("clearing keeps the installer's own files", ["app-dir", "installed-version", "Update Mordecai.cmd", "logs/setup.log"].every((f) => fs.existsSync(path.join(tools, f))));
  // A package file on this computer (the installer harness's stand-in) is read for its name and version.
  fs.writeFileSync(path.join(fixture, "fake.tgz"), tarball({ "package/README.md": "x".repeat(700), "package/package.json": JSON.stringify({ name: "mordecai-fake-ms", version: "1.1.0-fake" }) }));
  const fromFile = wantedTool(path.join(fixture, "fake.tgz"));
  expect(`a package file gives its name and version (got ${JSON.stringify(fromFile)})`, fromFile?.name === "mordecai-fake-ms" && fromFile.version === "1.1.0-fake");
  install("mordecai-fake-ms", "1.1.0-fake");
  expect("the stand-in from a package file passes", toolState(tools, fromFile).state === "ok");

  // The eighth rule's checks, as the installers run them: the lock folder, the tree npm installed against it, and the
  // setup folder made ready from it (setup-check.mjs tool <setup folder> <spec> <lock folder>).
  const entry = (name, version, extra = {}) => ({ version, resolved: `https://registry.npmjs.org/${name}/-/${name.split("/").pop()}-${version}.tgz`, integrity: `sha512-${name}${version}`, ...extra });
  const LOCKED = {
    name: "mordecai-setup-tool",
    lockfileVersion: 3,
    requires: true,
    packages: {
      "": { name: "mordecai-setup-tool", dependencies: DEV },
      "node_modules/@microsoft/cmr-cli": entry("@microsoft/cmr-cli", "1.1.0", { dependencies: { open: "11.0.0", "@esbuild/aix-ppc64": "0.28.1" }, bin: { ms: "dist/Bin.js" } }),
      "node_modules/open": entry("open", "11.0.0"),
      "node_modules/@esbuild/aix-ppc64": entry("@esbuild/aix-ppc64", "0.28.1", { optional: true }), // built for another computer
    },
  };
  const lockDir = path.join(fixture, "cli");
  // lock: the package-lock.json to write (an object, raw text, or "missing" for none).
  const writeLock = (lock = LOCKED, manifest = { name: "mordecai-setup-tool", private: true, dependencies: DEV }) => {
    put("cli/package.json", JSON.stringify(manifest, null, 2));
    if (lock === "missing") fs.rmSync(path.join(lockDir, "package-lock.json"), { force: true });
    else put("cli/package-lock.json", typeof lock === "string" ? lock : JSON.stringify(lock, null, 2));
  };
  const edited = (fn) => {
    const copy = JSON.parse(JSON.stringify(LOCKED));
    fn(copy.packages);
    return copy;
  };
  writeLock();
  expect("a lock that pins the installers' tool, every part with a download and a checksum, reads", !readToolLock(lockDir, want).problem);
  const LOCK_PROBLEMS = [
    ["the lock is missing", "missing", undefined, /package-lock\.json is missing\./],
    ["the lock isn't JSON", "{ not json", undefined, /package-lock\.json isn't readable\./],
    ["the lock pins another version of the tool", edited((p) => { p["node_modules/@microsoft/cmr-cli"].version = "1.0.1"; }), undefined, /locks @microsoft\/cmr-cli 1\.0\.1, not @microsoft\/cmr-cli 1\.1\.0\./],
    ["a part has no checksum", edited((p) => { delete p["node_modules/open"].integrity; }), undefined, /open has no exact version, download address or checksum\./],
    ["the lock's root asks for something else", edited((p) => { p[""].dependencies = { ...DEV, open: "11.0.0" }; }), undefined, /doesn't lock what .*package\.json asks for/],
    ["package.json asks for more than the tool", LOCKED, { dependencies: { ...DEV, open: "11.0.0" } }, /package\.json doesn't ask for @microsoft\/cmr-cli 1\.1\.0 alone\./],
  ];
  for (const [what, lock, manifest, re] of LOCK_PROBLEMS) {
    writeLock(lock, manifest);
    const got = readToolLock(lockDir, want).problem ?? "";
    expect(`${what}: a problem saying so (got ${JSON.stringify(got)})`, re.test(got));
  }
  writeLock();
  expect("a bare tool name can't be installed from a lock", /exact version/.test(readToolLock(lockDir, wantedTool("@microsoft/cmr-cli")).problem ?? ""));

  // A setup folder as npm ci leaves it: the tool, its command, and npm's record of what it installed.
  const setup = path.join(fixture, "LockedSetup");
  const installLocked = ({ record = LOCKED.packages, link = true, platform = "win32" } = {}) => {
    fs.rmSync(setup, { recursive: true, force: true });
    put("LockedSetup/package.json", JSON.stringify({ dependencies: DEV }));
    put("LockedSetup/node_modules/@microsoft/cmr-cli/package.json", JSON.stringify({ name: "@microsoft/cmr-cli", version: "1.1.0", bin: { ms: "dist/Bin.js" } }));
    if (link) put(`LockedSetup/node_modules/.bin/${platform === "win32" ? "ms.cmd" : "ms"}`, "");
    if (record) put("LockedSetup/node_modules/.package-lock.json", JSON.stringify({ lockfileVersion: 3, packages: { "": {}, ...record } }));
  };
  const installedHere = Object.fromEntries(Object.entries(LOCKED.packages).filter(([k]) => k !== "node_modules/@esbuild/aix-ppc64"));
  const lock = LOCKED;
  // How npm names the ms command on this computer (setup-check.mjs reads it the same way): ms.cmd on Windows, ms elsewhere.
  const here = process.platform === "win32" ? "win32" : "darwin";
  installLocked({ record: installedHere });
  expect("the locked tree, without the part built for another computer, is the tool as tested", toolState(setup, want, lock, "win32").state === "ok" && treeDrift(setup, lock)?.length === 0);
  expect("without a lock, the same folder passes too", toolState(setup, want, null, "win32").state === "ok");
  installLocked({ record: { ...installedHere, "node_modules/open": { version: "11.0.1" } } });
  let state = toolState(setup, want, lock, "win32");
  expect(`a part at another version is different, counted (got ${JSON.stringify(state)})`, state.state === "different" && state.drift === 1 && state.found === "@microsoft/cmr-cli 1.1.0");
  installLocked({ record: { ...installedHere, "node_modules/is-wsl": { version: "3.1.1" } } });
  expect("a part the lock doesn't name is different", toolState(setup, want, lock, "win32").drift === 1);
  installLocked({ record: { "node_modules/@microsoft/cmr-cli": installedHere["node_modules/@microsoft/cmr-cli"] } });
  expect("a locked part that isn't there is different", toolState(setup, want, lock, "win32").drift === 1);
  installLocked({ record: null });
  state = toolState(setup, want, lock, "win32");
  expect(`no record of what npm installed is different (got ${JSON.stringify(state)})`, state.state === "different" && state.drift === null);
  installLocked({ record: installedHere, link: false });
  state = toolState(setup, want, lock, "win32");
  expect(`the tool without its ms command is an unfinished install (got ${JSON.stringify(state)})`, state.state === "different" && state.found === "an unfinished install");
  installLocked({ record: installedHere, platform: "darwin" });
  expect("on a Mac the command is ms", toolState(setup, want, lock, "darwin").state === "ok" && toolState(setup, want, lock, "win32").state === "different");

  // Made ready from the lock: an empty folder gets the lock's two files to run npm ci on; a matching tree stays; a
  // drifted one is cleared (the installer's own files stay) and gets them; a broken lock changes nothing.
  writeLock();
  const lockBytes = () => ["package.json", "package-lock.json"].map((f) => fs.readFileSync(path.join(lockDir, f), "utf8")).join("\n");
  const setupBytes = () => ["package.json", "package-lock.json"].map((f) => (fs.existsSync(path.join(setup, f)) ? fs.readFileSync(path.join(setup, f), "utf8") : "")).join("\n");
  fs.rmSync(setup, { recursive: true, force: true });
  said = [];
  expect("an empty setup folder: install from the lock", prepareTool(setup, PIN, (m) => said.push(m), lockDir) === "install-locked" && said.length === 0);
  expect("and the lock's package.json and package-lock.json are in it, as shipped", setupBytes() === lockBytes());
  installLocked({ record: installedHere, platform: here });
  put("LockedSetup/app-dir", "kept");
  expect("the locked tree is ready and left as it is", prepareTool(setup, PIN, () => {}, lockDir) === "ready" && fs.existsSync(path.join(setup, "node_modules")));
  put("LockedSetup/node_modules/.package-lock.json", JSON.stringify({ packages: { ...installedHere, "node_modules/open": { version: "10.0.0" } } }));
  said = [];
  expect("a drifted tree: install from the lock again", prepareTool(setup, PIN, (m) => said.push(m), lockDir) === "install-locked");
  expect(`and it is said in plain words (got ${JSON.stringify(said)})`, said.length === 1 && /holds @microsoft\/cmr-cli 1\.1\.0 with 1 of the parts it uses at versions this version of Mordecai wasn't tested with\. Installing it again with the tested parts\./.test(said[0]));
  expect("the drifted tree is gone, the lock's files are in, the installer's own files stay", !fs.existsSync(path.join(setup, "node_modules")) && setupBytes() === lockBytes() && fs.existsSync(path.join(setup, "app-dir")));
  installLocked({ record: installedHere, platform: here });
  const before = setupBytes();
  writeLock("missing");
  said = [];
  expect("a missing lock is broken: nothing installs without it", prepareTool(setup, PIN, (m) => said.push(m), lockDir) === "broken" && /is missing/.test(said[0] ?? ""));
  expect("and the setup folder is untouched", setupBytes() === before && fs.existsSync(path.join(setup, "node_modules")));
  writeLock();
} finally {
  fs.rmSync(fixture, { recursive: true, force: true });
}
// ---- Fifth rule: the sign-in state is read from --json ----

const AUTH_STATUS = /\bauth\b["',\s]+status\b/;
const authStatusHit = (line) => !/^\s*(#|\/\/|rem\b)/i.test(line) && AUTH_STATUS.test(line) && !line.includes("--json");
const AUTH_TESTS = [
  ["& $Ms auth status *> $null", true],
  ['if ! "$MS" auth status >/dev/null 2>&1; then', true],
  ['if (!ms(["auth", "status"], "quiet").ok) {', true],
  ["$authText = (& $Ms auth status --json 2>$null | Out-String)", false],
  ['const authStatus = ms(["auth", "status", "--json"], "capture");', false],
  ["# says what `ms auth status` exits with", false],
  ["// Microsoft's cmr-cli answers auth status with 0", false],
];
for (const [line, want] of AUTH_TESTS) {
  if (authStatusHit(line) !== want) failures.push(`self-test: expected ${want ? "a hit" : "no hit"} for: ${line}`);
}
for (const rel of ["scripts/install/install-windows.ps1", "scripts/install/install-windows.mjs", "scripts/install/install-mac.sh"]) {
  const lines = fs.readFileSync(path.join(APP, rel), "utf8").split(/\r?\n/);
  lines.forEach((line, i) => {
    if (authStatusHit(line)) failures.push(`${rel}:${i + 1}: asks "ms auth status" without --json; cmr-cli 1.1.0 exits 0 when signed out, so the exit code can't tell. Read --json through setup-check.mjs (auth / signedOut).`);
  });
  if (!lines.some((line) => AUTH_STATUS.test(line) && line.includes("--json") && !/^\s*(#|\/\/)/.test(line))) failures.push(`${rel}: never asks "ms auth status --json".`);
}

// ---- Sixth rule: Copilot Studio is optional, and the three installers decide it the same way ----

const REQUIRED_CONNECTORS = ["onedriveforbusiness", "excelonlinebusiness", "microsoftforms", "office365", "sharepointonline", "office365users"];
const GESTALT_YES = ["1", "yes", "true", "on"];
const GESTALT_LISTS = [
  ["scripts/install/install-windows.ps1", /^\$Connectors = @\((.*)\)\s*$/m, /-in @\(([^)]*)\)/],
  ["scripts/install/install-windows.mjs", /^const connectors = \[(.*)\];\s*$/m, /\[("1"[^\]]*)\]\.includes/],
  ["scripts/install/install-mac.sh", /^CONNECTORS=\((.*)\)\s*$/m, /case "\$GESTALT_ANSWER" in ([^)]*)\)/],
  // The batch file only words the welcome (it adds no connector), but it makes its own yes-or-no, so its words must agree.
  ["scripts/install/install-windows.cmd", null, /for %%v in \(([^)]*)\) do if \/i "%GESTALT_ANSWER%"/],
];
const words = (text) => (text.match(/[A-Za-z0-9]+/g) ?? []).map((w) => w.toLowerCase());
// The problems in one installer's text: its connector list, its yes-words, and the setting it reads.
function gestaltProblems(rel, text, listRe, yesRe) {
  const problems = [];
  const list = listRe ? listRe.exec(text) : null;
  const required = list ? words(list[1]) : null;
  if (!listRe) {
    // No connector list in this file (the batch file): only the yes-words and the setting are checked.
  } else if (!required) problems.push(`${rel}: no list of required connectors found.`);
  else if (required.join() !== REQUIRED_CONNECTORS.join()) {
    problems.push(`${rel}: the required connectors are ${required.join(", ")}, not the six every copy needs (${REQUIRED_CONNECTORS.join(", ")}). Microsoft Copilot Studio is optional: Microsoft's default allowed list leaves it out.`);
  }
  const yes = yesRe.exec(text);
  if (!yes || words(yes[1]).join() !== GESTALT_YES.join()) problems.push(`${rel}: Gestalt's yes-words must be ${GESTALT_YES.join(", ")} (the same in all three installers).`);
  if (!/MORDECAI_GESTALT/.test(text)) problems.push(`${rel}: doesn't read MORDECAI_GESTALT.`);
  if (listRe && !/microsoftcopilotstudio/.test(text)) problems.push(`${rel}: never names the Copilot Studio connector, so an organization with its own Gestalt can't add it.`);
  return problems;
}
const GESTALT_TESTS = [
  ["$Connectors = @('onedriveforbusiness', 'excelonlinebusiness', 'microsoftforms', 'office365', 'sharepointonline', 'office365users')\n$GestaltConnector = 'microsoftcopilotstudio'\n$env:MORDECAI_GESTALT -in @('1', 'yes', 'true', 'on')", 0],
  ["$Connectors = @('onedriveforbusiness', 'excelonlinebusiness', 'microsoftforms', 'office365', 'sharepointonline', 'office365users', 'microsoftcopilotstudio')\n$GestaltConnector = 'microsoftcopilotstudio'\n$env:MORDECAI_GESTALT -in @('1', 'yes', 'true', 'on')", 1],
  ["$Connectors = @('onedriveforbusiness', 'excelonlinebusiness', 'microsoftforms', 'office365', 'sharepointonline')\n$GestaltConnector = 'microsoftcopilotstudio'\n$env:MORDECAI_GESTALT -in @('1', 'yes', 'true', 'on')", 1],
  ["$Connectors = @('onedriveforbusiness', 'excelonlinebusiness', 'microsoftforms', 'office365', 'sharepointonline', 'office365users')\n$GestaltConnector = 'microsoftcopilotstudio'\n$env:MORDECAI_GESTALT -in @('1', 'yes')", 1],
  ["$Connectors = @('onedriveforbusiness', 'excelonlinebusiness', 'microsoftforms', 'office365', 'sharepointonline', 'office365users')\n$GestaltConnector = 'microsoftcopilotstudio'\n$x -in @('1', 'yes', 'true', 'on')", 1],
];
// The batch file's own yes-words (no connector list there): right, too short, and not reading the setting.
const CMD_TESTS = [
  ['set "GESTALT_ANSWER=%MORDECAI_GESTALT%"\nfor %%v in (1 yes true on) do if /i "%GESTALT_ANSWER%"=="%%v" set "GESTALT=1"', 0],
  ['set "GESTALT_ANSWER=%MORDECAI_GESTALT%"\nfor %%v in (1 yes) do if /i "%GESTALT_ANSWER%"=="%%v" set "GESTALT=1"', 1],
  ['set "GESTALT_ANSWER=%X%"\nfor %%v in (1 yes true on) do if /i "%GESTALT_ANSWER%"=="%%v" set "GESTALT=1"', 1],
];
for (const [text, want] of CMD_TESTS) {
  const got = gestaltProblems("fixture.cmd", text, GESTALT_LISTS[3][1], GESTALT_LISTS[3][2]).length;
  if (got !== want) failures.push(`self-test: expected ${want} Gestalt problem(s) in a batch file, got ${got}, for: ${text.replace(/\n/g, " | ")}`);
}
for (const [text, want] of GESTALT_TESTS) {
  const got = gestaltProblems("fixture.ps1", text, GESTALT_LISTS[0][1], GESTALT_LISTS[0][2]).length;
  if (got !== want) failures.push(`self-test: expected ${want} Gestalt problem(s), got ${got}, for: ${text.replace(/\n/g, " | ")}`);
}
for (const [rel, listRe, yesRe] of GESTALT_LISTS) {
  failures.push(...gestaltProblems(rel, fs.readFileSync(path.join(APP, rel), "utf8"), listRe, yesRe));
}
// The welcome words (and the batch file's) never promise a default install the Copilot Studio connector.
for (const rel of ["scripts/install/install-windows.ps1", "scripts/install/install-windows.cmd", "scripts/install/install-mac.sh"]) {
  const text = fs.readFileSync(path.join(APP, rel), "utf8");
  if (/Office 365 Users and Microsoft Copilot Studio/.test(text)) failures.push(`${rel}: the welcome lists Microsoft Copilot Studio among the connectors every copy needs; it is optional.`);
}

// ---- Seventh rule: a failed save stops the install, and the agent tooling stays out of the release ----

// Each installer saves to Git in one place (Save-ToGit, commitAll, save_to_git), which tests the exit code of git add and
// git commit and stops with "Couldn't save your copy". A second, unchecked git add would let a lock file or a full disk
// fall through to the upload, which then blames Microsoft (tests/installer: git-add-fails).
for (const [rel, add, saved] of [
  ["scripts/install/install-windows.ps1", /&\s+git add\b/g, /Couldn't save your copy/],
  ["scripts/install/install-windows.mjs", /git\(\["add"/g, /Couldn't save your copy/],
  ["scripts/install/install-mac.sh", /^\s*(?!#).*\bgit add\b/gm, /Couldn't save your copy/],
]) {
  const text = fs.readFileSync(path.join(APP, rel), "utf8");
  if ((text.match(add) ?? []).length !== 1 || !saved.test(text)) {
    failures.push(`${rel}: git add must run once, inside the save helper that stops with "Couldn't save your copy" when it or git commit fails.`);
  }
}
// .claude holds the agent skills for working on this repository; the release zip (git archive) must not carry it.
if (!/^\.claude\s+export-ignore\s*$/m.test(fs.readFileSync(path.join(APP, ".gitattributes"), "utf8"))) {
  failures.push(".gitattributes: '.claude export-ignore' is missing, so the release zip (git archive) would carry the agent tooling.");
}

// ---- Eighth rule: the setup tool installs from its lock ----

const NPMJS = "https://registry.npmjs.org/";
// Parts of a lock that don't download from the public npm registry by its own address (the form package-lock.json uses,
// which npm swaps for a company feed's), or that aren't lockfile version 3.
function lockAddressProblems(rel, lock) {
  const problems = [];
  if (lock?.lockfileVersion !== 3) problems.push(`${rel}: lockfileVersion must be 3 (npm 7 or newer), as package-lock.json's is.`);
  for (const [key, entry] of Object.entries(lock?.packages ?? {})) {
    if (key && !entry?.link && !entry?.inBundle && !String(entry?.resolved ?? "").startsWith(NPMJS)) {
      problems.push(`${rel}: ${key} downloads from ${entry?.resolved ?? "nowhere"}, not ${NPMJS} (generate the lock with --registry=${NPMJS}).`);
    }
  }
  return problems;
}
const ADDRESS_TESTS = [
  [{ lockfileVersion: 3, packages: { "": {}, "node_modules/open": { resolved: `${NPMJS}open/-/open-11.0.0.tgz` } } }, 0],
  [{ lockfileVersion: 3, packages: { "": {}, "node_modules/open": { resolved: "https://packagefeedproxy.microsoft.io/npm/open/-/open-11.0.0.tgz" } } }, 1],
  [{ lockfileVersion: 3, packages: { "": {}, "node_modules/open": { resolved: "file:../open-11.0.0.tgz" } } }, 1],
  [{ lockfileVersion: 3, packages: { "": {}, "node_modules/open": {} } }, 1],
  [{ lockfileVersion: 2, packages: { "": {} } }, 1],
];
for (const [lock, want] of ADDRESS_TESTS) {
  const got = lockAddressProblems("fixture", lock).length;
  if (got !== want) failures.push(`self-test: expected ${want} lock address problem(s), got ${got}, for ${JSON.stringify(lock)}`);
}
{
  const rel = "scripts/install/cli";
  const pin = cliSpecs[CLI_DEFAULTS[0][0]];
  const read = readToolLock(path.join(APP, rel), wantedTool(pin));
  if (read.problem) failures.push(`${rel}: ${read.problem} The installers install the tool from this lock (${pin}): regenerate it, as its package.json says.`);
  else failures.push(...lockAddressProblems(`${rel}/package-lock.json`, read.lock));
  for (const [file, lockDir, ci] of [
    ["scripts/install/install-windows.ps1", /Join-Path \$PSScriptRoot 'cli'/, /& npm ci --prefix \$Tools\b/],
    ["scripts/install/install-windows.mjs", /path\.join\(here, "cli"\)/, /npm\(\["ci", "--prefix", tools\b/],
    ["scripts/install/install-mac.sh", /"\$APP_DIR\/scripts\/install\/cli"/, /npm ci --prefix "\$TOOLS"/],
  ]) {
    const text = fs.readFileSync(path.join(APP, file), "utf8");
    if (!lockDir.test(text) || !ci.test(text)) failures.push(`${file}: must hand ${rel} to setup-check.mjs tool and install the setup tool from it with npm ci --prefix (the eighth rule).`);
  }
}

// ---- The task name seam: nothing the harness runs may touch the real weekly task ----

// The index of the first line matching `re` in a file's non-comment lines, or -1.
const firstLine = (rel, re) => fs.readFileSync(path.join(APP, rel), "utf8").split(/\r?\n/).findIndex((line) => !/^\s*(#|rem\b)/i.test(line) && re.test(line));
const seamAt = firstLine("Uninstall-Mordecai.cmd", /MORDECAI_TASK_NAME/);
const queryAt = firstLine("Uninstall-Mordecai.cmd", /\bschtasks\b/i);
if (seamAt < 0 || (queryAt >= 0 && queryAt < seamAt)) {
  failures.push("Uninstall-Mordecai.cmd: MORDECAI_TASK_NAME must set the task's name before the first schtasks call, so the installer harness (tests/installer) never queries or deletes the real 'Mordecai update check' task.");
}
if (!/Register-ScheduledTask -TaskName \$\(if \(\$env:MORDECAI_TASK_NAME\)/.test(fs.readFileSync(path.join(APP, "scripts/install/install-windows.ps1"), "utf8"))) {
  failures.push("scripts/install/install-windows.ps1: Register-ScheduledTask must take its name from MORDECAI_TASK_NAME when it is set (the installer harness).");
}

for (const h of foreignSdkImports(APP)) {
  failures.push(`${h.file} imports ${h.pkg}, which package.json doesn't list: it was generated by a setup tool for another SDK (the third rule names the right one).`);
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`Installer lint: ok (${files.length} files, ${macFiles.length} Mac scripts, default ms CLI ${cliSpecs[CLI_DEFAULTS[0][0]]})`);
