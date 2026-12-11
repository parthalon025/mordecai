// Installer lint. Run by the gate:
//   node tests/lint/installer.mjs
// No installer file may start PowerShell with a command line that downloads a script and runs it
// (powershell.exe -Command "iex ((New-Object Net.WebClient).DownloadString(...))", or irm/iwr piped to iex).
// Microsoft Defender blocks that command line as Trojan:PowerShell/Sacepos on every stock Windows
// computer, and all the person sees is "Access is denied". Download with curl.exe or into a file, then
// run the file with -File (Get-Mordecai.cmd does this).
// The rule is proven on sample lines every run (SELF_TESTS); a rule that stops matching fails the gate.
//
// The first two rules read every file of the installers: the .cmd and .command files at the top and every file in
// scripts/install and its sub-folders (the setup Module's folder among them), except scripts/install/cli, the setup tool's
// lock (the eighth rule). installerFiles below walks it, and a fixture tree proves a file in a sub-folder is held to both.
//
// Second rule: the Mac scripts (*.sh in scripts/install and its folders, *.command) run under the bash 3.2 macOS ships.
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
// Seventh rule: a failed save stops the install. Each installer runs its one git add in its save helper, which tests the exit
// codes of git add and git commit, stops with "Couldn't save your copy" and quotes Git's error: or fatal: line; setup's own
// commits are unsigned; and the release zip leaves the agent tooling (.claude) out.
// Eighth rule: Microsoft's setup tool installs from its lock, scripts/install/cli (package.json and package-lock.json).
// `npm install --prefix <setup folder> <tool>` picked the newest of the tool's parts each time, and a company package feed
// serves a version only once it is 7 days old, so a part published that week stopped every install on a company computer
// at "Getting Microsoft's setup tool" with E404, and no test saw it. The lock pins the installers' tool and nothing else,
// every part is a download from the public npm registry (npm swaps its address for the company feed's) with a checksum, and
// the three installers hand the lock folder to setup-check.mjs and run npm ci. CI's company-feed job fetches every part
// of it from the feed (scripts/check-npm-feed.mjs) and runs that npm ci there.
// The line a stop adds after "Microsoft said:" (setup-check.mjs error-line, errorLine) is proven on fixtures of what the
// setup tool prints on its error stream (one of them the refusal the contract snapshot recorded from the real tool), and so
// are the command's exit codes.
// Ninth rule: the installers' contract with Microsoft's setup tool. Each installer calls the tool only through its helper
// (Invoke-Ms, ms(...), ms.read(...) and ms.list(...), and on the Mac ms_with_retry and ms_read, around ms_call, which no other line calls),
// every argument written out at the call: a literal word, or a value in one piece (a variable in double quotes in PowerShell and
// bash, a string variable or a template in JavaScript), never a splat, spread, array or unquoted expansion. The literal words
// before the first flag or value are the call's command path. scripts/install/cli/contract.json, made from the pinned tool by
// scripts/ms-contract.mjs (which takes the paths from msCallsIn below) and remade by CI's contract job on every change, must
// record exactly those paths, none missing from the tool, at the installers' pinned version; and the harness's fake ms, the only code that decides whether a call fits it,
// must accept every installer call (its variables as sample values) and refuse a stray flag, a missing value, an unknown
// command and an unknown type. A dropped command or a renamed flag in Microsoft's tool then turns CI red, not a real install.
// Tenth rule: the frozen file names (FROZEN_FILES). An installed copy, a getter or an uninstaller calls each by name, so each
// exists under exactly that name (docs/adr/0016). Eleventh rule: the frozen environment-variable names (FROZEN_ENV), each
// present in every file that reads it: a rename breaks an installed copy at its first update. Twelfth rule: a native shell
// starts PowerShell only as the bare program name powershell.exe, never by path and never as pwsh. Thirteenth rule: the
// route-check command line, the one that asks whether PowerShell may run scripts, is identical byte for byte in every Windows
// shell (ROUTE_SHELLS). Each rule is proven on fixtures every run: a renamed entry file, a dropped variable name, PowerShell
// started by path, PowerShell started as pwsh, and a route check that differs by one character.
// Fourteenth rule: the Windows scripts (.ps1) and batch files (.cmd) are plain ASCII, with no byte order mark. Windows PowerShell
// 5.1 reads a script without a byte order mark in the ANSI code page and cmd.exe reads a batch file in the console's, so
// anything else is misread: a UTF-8 dash in a .ps1 can end a string early, and a byte order mark breaks a .cmd's first line.
// Fifteenth rule: older getters land in the colons. cmd keeps its place in a running batch file as a byte count. Releases 1.8.0
// to 1.15.2 ran Get-Mordecai.cmd where it was double-clicked, so one double-clicked in the app folder puts the new release's
// Get-Mordecai.cmd over itself at its copy step and reads on in the new text from the byte its own copy step ended at
// (RELEASED_GETTER_RESUMES). Each such byte must fall in Get-Mordecai.cmd's one block of lines made only of colons (labels, which
// do nothing wherever cmd lands in them), which only such a getter reaches (a plain goto comes before it) and which sends it on
// to just after this file's own update copy. Landing anywhere else runs half a line as a command: 1.15.2 landing in 1.15.3's
// first draft stopped with a false "couldn't copy the new version", and 1.13.1 landing in 1.15.2 runs the first-install copy,
// which overwrites ms.config.json. Get-Mordecai.cmd itself runs from a copy in the temporary folder, as Uninstall-Mordecai.cmd does,
// so no later release joins the table. Proven on fixtures every run; where the release tags are present, the table is checked
// against each tag's getter.
// The Update icon a release wrote: updateIconText rebuilds the setup folder's Update Mordecai.cmd from a Windows installer's text
// (the default repository and branch), and `node tests/lint/installer.mjs --update-icon <tag> <ps|node> <file>` writes one
// release's to a file, CRLF, and runs no lint, so the installer harness plants an older icon without a copy of its text here. It
// refuses a text that starts PowerShell (1.8.0 to 1.13.0's pop-up icon). Proven on fixtures every run; v1.13.1's where tags are present.
// Twenty-eighth rule: CI runs every listed Windows harness scenario on exactly one GitHub-hosted Windows machine (spec #394). This
// lint can't run run.ps1 -List (the harness module loads Windows UI Automation, and the gate's CI job runs on Ubuntu), so it
// proves the rule and the wiring, and the Windows machines read the live list with that same rule (tests/installer/ci-split.mjs).
// The split: each name of a list lands on exactly one of the MACHINES machines and every not-on-hosted name on none, a name
// added to the list needs no other edit, and the split refuses an empty list, a name listed twice, and a not-on-hosted entry
// that names no listed scenario or gives no reason. The pass rule: exit 0, or exit 1 with a line that starts with EXPECTED:
// (never UNEXPECTED:, never the word in the middle of a line). The workflow (.github/workflows/ci.yml): the Windows job takes
// its machines from the plan job's output, which the split makes from MACHINES; it runs the split for its own machine and
// names no scenario itself; it checks out full history and tags, sets fail-fast: false, points its share step's TEMP and TMP
// at the runner's temp folder, and uploads the harness's logs from there when a machine fails or is cancelled. Each is shown
// on fixtures every run, and every run prints the not-on-hosted list.
// The Uninstall icon asks Task Scheduler about the weekly check by the task's name; the installer harness sets
// MORDECAI_TASK_NAME to a throwaway name so no test ever asks about (or deletes) the real task.
// The route check: the one PowerShell start a run on the blocked route may make is the three .cmd files' check of whether
// PowerShell answers. The installer harness's recording PowerShell (tests/installer/recording-powershell.cs) fails a run for
// any other start, comparing against RouteCheckArguments in tests/installer/harness.psm1; each .cmd's line must be that text.
// Sixteenth rule: INSTALL.md does not recommend Documents, Desktop or OneDrive as the place to unzip (spec #304). On a Microsoft 365
// computer Documents is usually inside "OneDrive - <organization>", where OneDrive syncs a build's tens of thousands of files and an
// `&`, `^` or `;` in the path stops the build. A plain name match can't be the rule (the guide names those folders as the reasons),
// so it fails on recommendation patterns over the whole file (GUIDE_RECOMMENDS). The rule is the first reader of INSTALL.md, and the
// guide reader (readGuide) and its one row helper (findGuideRow) are written once here for every later check of the guide.
// Seventeenth rule: the downloads list (scripts/install/downloads.txt, docs/adr/0021), the programs setup may download into the
// setup folder when the computer's own installer can't, pinned with their SHA-256. Its format is one cmd, PowerShell and the
// Mac's bash 3.2 can all read before Node.js exists: five fields separated by single spaces, a known program and chip, a
// three-number version, 64 lowercase hex characters, the publisher's file name, one Node.js line per chip (the Windows zips and
// the Mac's per-user tar.gz archives, all at one version), and one Git Credential Manager line per Mac chip (darwin-arm64, darwin-x64; gcm-osx-<chip>-<version>.tar.gz) and none for Windows. Each Windows
// shell names the Node.js floor once (NODE_FLOOR, $NodeFloor), both the same; the pinned Node.js is at or above it, and every
// "Node.js <n> or newer" and "needs <n> or newer" in the Windows shells and the setup Module equals it. Proven on fixtures every run.
// Eighteenth rule: the places Update Mordecai is are the Module's words (spec #280). No installer (ICON_PLACE_INSTALLERS) holds a fixed
// "on your desktop" or "in the Start menu" outside comments; setup-check.mjs updatesWords and iconWhere decide them from what each part
// made. Proven on fixtures every run.
// Nineteenth rule: the Mac installer writes the Update icon only by moving a new file into place. bash also keeps its place in a running
// script as a byte count, and setup rewrites the Update icon (the setup folder's and the Desktop's) during that icon's own run, so an
// icon written in place reads on in the middle of the new text once the update returns, as soon as a release changes the icon's text.
// A move within one folder gives the name a new file, and the running bash keeps reading the file it opened. No Mac script may write
// an Update Mordecai.command with an output redirect into it, a copy onto it or tee; install-mac.sh moves a file over the setup
// folder's icon and over the Desktop's. Proven on fixtures every run: the in-place write fails, the move passes.
// Twentieth rule: winget's result (#321). Both Windows routes read winget's code: install-windows.ps1's Install-Program reads
// $LASTEXITCODE on the line right after winget and rebuilds PATH from the saved PATH (Update-Path) only in the branch for a code
// that went in; the two shells list the same went-in codes; and each winget-step sentence (WINGET_STEP_SENTENCES) is the same on
// both routes, compared as printed words (cmd's echo lines joined with one space, carets removed; PowerShell's `r`n as one space)
// with the re-run phrase and the shown values each one placeholder. Proven on fixtures every run, today's Install-Program among them.
// The Node.js fallback's sentences (NODE_FALLBACK_SENTENCES, #326) are held the same way: once each in every fallback shell
// (FALLBACK_SHELLS: install-windows.cmd and, since #327, install-windows.ps1), and the same words in both.
// The Mac installer's Node.js step joins that rule (#368, spec #361 decision 9; macSentenceProblems): its cause lines, step lines, "Using
// Node.js" line, ready line, question body and stop sentences say what their Windows twins say after one substitution table kept here
// ("Windows" to "this Mac", "user folder" to "home folder"), the re-run phrase (any phrase in #311's table, the double-click phrase, or a
// shell's phrase variable) one placeholder and the floor the number each shell's constant holds. The Mac-only sentences are listed; no
// Node.js step sentence names the home folder, the setup folder's path or the app folder's path. Proven on fixtures every run.
// Twenty-first rule: the setup's check of the connector code (spec #317). A data policy can make Microsoft's setup tool leave single actions out
// of the generated code, and it exits 0. setup-check.mjs `actions`, `actions-connectors`, `actions-again` and `actions-again-failed` read the list of
// the actions Mordecai calls (src/lib/connector-actions.json; tests/lint/check.mjs holds that list to the source) and build every sentence a
// Manager reads about it. Proven on fixture folders made from the committed generated folder: it passes silently, names one, two, six and
// seven missing actions (five lines, then a count), skips an absent Copilot Studio client, and says "can't check" (exit 2, never 1) for a
// missing or garbled list, a client file that is a folder, a client file with no static method and an unexpected throw.
// Twenty-second rule: older Windows Update icons land in the colons. Setup writes the setup folder's Update Mordecai.cmd (and, on the
// route without PowerShell, the Desktop's and the Start menu's) at its "Setting up updates" step, while the icon that started the
// update is still running, and cmd reads on in a running batch file at its old byte count, by name, so no move helps on Windows. Each
// released icon reads on just past its hand-off line (RELEASED_ICON_RESUMES: 404, 486 and 603), and each such byte must fall in the
// icon text's one block of lines made only of colons, which a plain goto keeps today's icon out of and which is followed by the
// landing lines (ICON_LANDING) that end an older icon the way its own text ended. Every line that runs another batch file (call,
// cmd /c, start /wait) is one parenthesised line ending in "exit /b)", which cmd reads whole before it runs, so today's icon never
// reads its file again and no later release joins the table. The icon names no PowerShell, and both Windows installers write the
// same text, byte for byte. Each failure names the release, the byte, and how many colons to add or bytes to cut. Proven on
// fixtures every run; where the release tags are present, the table is checked against each tag's icons (updateIconText).
// Twenty-third to twenty-seventh rules (no weakening, no global change, retry only; spec #339; the pinned download and its one more
// try, #326 and #343; the Mac's fetch, #366) live in tests/lint/installer-network.mjs
// with their fixtures and the setup Module's npm fixtures; lint() runs them on every installer and harness file.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import {
  actionsCheck,
  BLOCKED_ACTIONS_SHOWN,
  ACCOUNT_TAILS,
  accountState,
  accountWords,
  activeAccount,
  blockedToolStop,
  CODEGEN_PARTNER,
  clearTool,
  errorLine,
  foreignSdkImports,
  gcmAsk,
  FOLDER_REFUSED,
  FOLDER_STOP_OPENERS,
  folderKind,
  folderStop,
  folderStopWords,
  gcmHelper,
  gcmReading,
  gcmSaid,
  gcmState,
  gcmStateAnswer,
  gcmStop,
  gcmMacosStop,
  GCM_MACOS_FLOOR,
  GIT_FLOOR,
  gestaltNamed,
  gitFloorStop,
  gitSaid,
  GETTER_PROXY_WORDS,
  UPDATE_ICON_WORDS,
  iconWhere,
  iconStates,
  earlierPublish,
  EARLIER_PUBLISH_ANSWERS,
  EARLIER_PUBLISH_GO_ON,
  earlierPublishAct,
  putBack,
  numberedQuestion,
  IT_ADMIN_HEAD,
  joinSentences,
  MAC_LINE_KINDS,
  macLine,
  microsoftImports,
  msStop,
  msStopText,
  parseSpec,
  prepareSdk,
  prepareTool,
  proxySentence,
  readToolLock,
  renameImports,
  samePath,
  scriptSentence,
  SDK_RENAMES,
  setupFolderShown,
  signedOut,
  TOOL_CERTIFICATE_LEAD,
  toolState,
  treeDrift,
  updatesWords,
  updateWhere,
  UPLOAD_RETRY_WAIT_SECONDS,
  uploadRetry,
  uploadStop,
  uploadWords,
  wantedTool,
  writeFileWhole,
  NPM_MAC_PHRASES,
  NPM_PHRASES,
  REGISTER_NOTHING,
  REGISTER_TABLE,
  SIGN_IN_NOTHING,
  SIGN_IN_TABLE,
} from "../../scripts/install/setup-check.mjs";
// Git Credential Manager 3's 80-column wrap, as the harness's stand-in helper plays it (gcm-blocked-wrapped): one copy, so the
// fixtures below and the harness scenarios read the same wrap.
import { wrap80 } from "../installer/fake-git.mjs";
import { proxyOf } from "../installer/fake-npm.mjs";
import { FALLBACK_SHELLS, GCM_SETUP_NAMES, bashFunctionRanges, harnessFiles, MAC_INSTALLER, NODE_SETUP_NAMES, networkFailures, WINDOWS_SHELLS } from "./installer-network.mjs";
import { npmFailures } from "./installer-npm.mjs";
import { rerunFailures, rerunMacFailures, rerunShellFailures } from "./installer-rerun.mjs";
import { accountTailFailures, signInFailures } from "./installer-signin.mjs";
import { newComputerFailures } from "./installer-new-computer.mjs";
import { sharingFailures } from "./installer-sharing.mjs";
// The CI split of the Windows harness (the twenty-eighth rule): the rule the Windows machines use, called here on fixtures.
import { MACHINES, notOnHostedLines, passed, readNotOnHosted, share } from "../installer/ci-split.mjs";

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const RUNS = /\b(iex|invoke-expression)\b/i;
const FETCHES = /\b(downloadstring|irm|invoke-restmethod|iwr|invoke-webrequest)\b/i;
const STARTS_POWERSHELL = /\b(powershell|pwsh)(\.exe)?\b/i;
// A line that hands PowerShell a download-and-run command. Comments that explain the rule name no command.
const isCradle = (line) => STARTS_POWERSHELL.test(line) && RUNS.test(line) && FETCHES.test(line);
// The Windows installer files a code page reads (the fourteenth rule), with how each misreads anything outside plain ASCII.
const CODE_PAGE_READERS = [
  [/\.ps1$/i, "Windows PowerShell 5.1 reads a script without a byte order mark in the computer's ANSI code page, so a UTF-8 dash or curly quote turns into other characters and can end a string early"],
  [/\.cmd$/i, "cmd.exe reads a batch file in the console's code page, so the black window shows anything else garbled and a byte order mark breaks the first line"],
];
// Where a file's text first leaves plain ASCII, as "line n, column c (U+XXXX)", or "" when it never does.
const nonAscii = (text) => {
  const at = text.search(/[\u0080-\uffff]/);
  if (at < 0) return "";
  const lines = text.slice(0, at).split(/\r?\n/);
  return `line ${lines.length}, column ${lines[lines.length - 1].length + 1} (U+${text.codePointAt(at).toString(16).toUpperCase().padStart(4, "0")})`;
};
// The fourteenth rule on one file: a .ps1 or .cmd that leaves plain ASCII, named with where and why; nothing for other files.
const asciiProblems = (rel, text) => {
  const reader = CODE_PAGE_READERS.find(([re]) => re.test(rel))?.[1];
  const hit = reader ? nonAscii(text) : "";
  return hit ? [`${rel}: not plain ASCII at ${hit}: ${reader}. Write it in plain ASCII (- for a dash, ' and " for quotes, no byte order mark).`] : [];
};

// ---- The ninth rule's extraction: every call the installers make to Microsoft's setup tool ----
// Exported for the contract snapshot's maker (scripts/ms-contract.mjs), which runs the help of exactly these command paths.

// Each installer's ms-calling helper: the calls (call), the helper's own functions (whose bodies are the one place the tool
// runs), the variable that holds the tool's path, and how a line calls the tool some other way.
export const MS_INSTALLERS = [
  {
    rel: "scripts/install/install-windows.ps1",
    lang: "ps",
    call: /(?<![\w-])Invoke-Ms(?![\w-])/g,
    bodies: [/^function Invoke-Ms \{$/],
    tool: /\$Ms\b/,
    toolDefined: /^\$Ms = /,
    direct: /(^|[;{(|&]|\bthen\b)\s*(&\s*)?["']?ms(\.cmd)?["']?(\s|$)/,
  },
  {
    rel: "scripts/install/install-windows.mjs",
    lang: "js",
    call: /(?<![\w$.])ms(?:\.read|\.list)?\(/g,
    bodies: [/^function msCall\(/, /^function msRun\(/],
    tool: /\bmsPath\b|\bmsCall\(/,
    toolDefined: /^const msPath = |^const ms = \(\.\.\.args\) => msCall\(false, args\);$|^ms\.read = \(\.\.\.args\) => msCall\(true, args\);$|^ms\.list = \(\.\.\.args\) => msCall\("list", args\);$/,
    direct: /\b(spawnSync|spawn|execSync|exec|execFileSync|execFile|run)\(\s*["'`]ms(\.cmd)?\b/,
  },
  {
    rel: "scripts/install/install-mac.sh",
    lang: "sh",
    // Every call goes through ms_with_retry (which tries a certificate failure once more) or ms_read; ms_call outside them bypasses it.
    call: /(?<![\w-])ms_(?:with_retry|read)(?=\s|$)/g,
    bodies: [/^ms_call\(\) \{$/, /^ms_with_retry\(\) \{$/, /^ms_read\(\) \{$/],
    tool: /\$\{?MS\}?(?!\w)|(?<![\w-])ms_call(?=\s|$)/,
    toolDefined: /^MS="/,
    direct: /(^|[;&|({]|\$\(|\b(then|do|else|if)\s|!\s)\s*ms(\s|$)/,
  },
];
const COMMENT = { ps: /^\s*#/, js: /^\s*(\/\/|\/?\*)/, sh: /^\s*#/ };
// The contract snapshot, beside the lock it is made from (scripts/ms-contract.mjs), and the fake that checks calls against it.
export const CONTRACT_REL = "scripts/install/cli/contract.json";
const FAKE_MS = path.join(APP, "tests", "installer", "fake-ms", "bin", "ms.mjs");
/** Each object in `value` (at any depth) holding two keys that differ only in letter case, as "path: KEY beside key". */
export function caseClashKeys(value, at = "") {
  if (!value || typeof value !== "object") return [];
  const seen = new Map();
  const clashes = [];
  for (const [key, inner] of Object.entries(value)) {
    const folded = key.toLowerCase();
    if (seen.has(folded)) clashes.push(`${at || "the record"}: ${seen.get(folded)} beside ${key}`);
    else seen.set(folded, key);
    clashes.push(...caseClashKeys(inner, at ? `${at}.${key}` : key));
  }
  return clashes;
}
// A value's stand-in when the fake checks a call (a variable's real value is only known when the installer runs).
const SAMPLE = "sample";

// One argument of a helper call: a literal word, or a value (a quoted variable, a template, a plain JavaScript variable that
// holds one string), with its sample text. A problem when it isn't written out as one argument.
function psArgs(rest) {
  const args = [];
  let i = 0;
  for (;;) {
    while (rest[i] === " " || rest[i] === "\t") i++;
    if (i >= rest.length || ")};|".includes(rest[i])) return { args };
    if (rest[i] === '"' || rest[i] === "'") {
      const end = rest.indexOf(rest[i], i + 1);
      if (end < 0) return { args, problem: "an unclosed quote" };
      const inner = rest.slice(i + 1, end);
      const variable = rest[i] === '"' && /\$/.test(inner);
      args.push({ kind: variable ? "value" : "word", text: rest.slice(i, end + 1), sample: variable ? inner.replace(/\$\{[^}]*\}|\$\(?[\w:]+\)?/g, SAMPLE) : inner });
      i = end + 1;
      continue;
    }
    const m = /^[^\s)};|]+/.exec(rest.slice(i));
    const word = m[0];
    if (/^@/.test(word)) return { args, problem: `${word} is a splat or an array: write each argument out` };
    if (/\$/.test(word)) return { args, problem: `${word} isn't quoted: a variable that holds an array would pass every item as one argument; write "${word}"` };
    args.push({ kind: "word", text: word, sample: word });
    i += word.length;
  }
}
function jsArgs(rest, text) {
  // The text between the call's parentheses, split at its own commas.
  let depth = 0;
  let quote = "";
  let current = "";
  const parts = [];
  for (let i = 0; i < rest.length; i++) {
    const c = rest[i];
    if (quote) {
      current += c;
      if (c === "\\") current += rest[++i] ?? "";
      else if (c === quote) quote = "";
      continue;
    }
    if (c === '"' || c === "'" || c === "`") quote = c;
    else if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) {
      if (depth === 0) {
        if (current.trim()) parts.push(current.trim());
        return jsParts(parts, text);
      }
      depth--;
    } else if (c === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
      continue;
    }
    current += c;
  }
  return { args: [], problem: "the call doesn't end on its line" };
}
function jsParts(parts, text) {
  const args = [];
  for (const part of parts) {
    if (/^(["'])(?:\\.|(?!\1).)*\1$/.test(part)) args.push({ kind: "word", text: part, sample: part.slice(1, -1) });
    else if (/^`[^`]*`$/.test(part)) {
      const variable = /\$\{/.test(part);
      args.push({ kind: variable ? "value" : "word", text: part, sample: part.slice(1, -1).replace(/\$\{[^}]*\}/g, SAMPLE) });
    } else if (/^\.\.\./.test(part)) return { args, problem: `${part} spreads a list: write each argument out` };
    else if (/^[A-Za-z_$][\w$]*$/.test(part)) {
      const declared = new RegExp(String.raw`(?:const|let|var)\s+${part.replace(/\$/g, "\\$")}\s*=\s*([^;\n]*)`).exec(text);
      if (!declared) return { args, problem: `${part} isn't declared in this file with one value, so it may be a list: write each argument out` };
      if (/^\[|\.split\(|\bArray\b|\.map\(|\.filter\(|\.concat\(/.test(declared[1])) return { args, problem: `${part} is an array: write each argument out` };
      args.push({ kind: "value", text: part, sample: SAMPLE });
    } else return { args, problem: `${part} isn't one argument written out (a string, a template or a variable holding one string)` };
  }
  return { args };
}
function shArgs(rest) {
  const args = [];
  let i = 0;
  for (;;) {
    while (rest[i] === " " || rest[i] === "\t") i++;
    if (i >= rest.length || ";|&)#".includes(rest[i])) return { args };
    if (rest[i] === '"' || rest[i] === "'") {
      const end = rest.indexOf(rest[i], i + 1);
      if (end < 0) return { args, problem: "an unclosed quote" };
      const inner = rest.slice(i + 1, end);
      if (rest[i] === '"' && /\$[@*]|\$\{[^}]*\[[@*]\]\}/.test(inner)) return { args, problem: `${rest.slice(i, end + 1)} expands an array: write each argument out` };
      const variable = rest[i] === '"' && /\$/.test(inner);
      args.push({ kind: variable ? "value" : "word", text: rest.slice(i, end + 1), sample: variable ? inner.replace(/\$\{[^}]*\}|\$\w+/g, SAMPLE) : inner });
      i = end + 1;
      continue;
    }
    const word = /^[^\s;|&)#]+/.exec(rest.slice(i))[0];
    if (/[$`]/.test(word) || /^\(/.test(word)) return { args, problem: `${word} is an array or an unquoted expansion: write "${word}"` };
    args.push({ kind: "word", text: word, sample: word });
    i += word.length;
  }
}

/**
 * Every helper call in one installer's text, and the problems: a call to the tool that bypasses the helper, or a helper call
 * whose arguments aren't written out one by one. A call: { line, read, args: [{ kind: "word"|"value", text, sample }],
 * path } where path is the literal words before the first flag or value ("" for the tool itself, as in --version).
 */
export function msCallsIn(installer, text) {
  const { lang, call, bodies, tool, toolDefined, direct } = installer;
  const calls = [];
  const problems = [];
  let inBody = false;
  text.split(/\r?\n/).forEach((line, index) => {
    const at = `line ${index + 1}`;
    if (inBody) {
      if (/^\}/.test(line)) inBody = false;
      return;
    }
    if (bodies.some((re) => re.test(line))) {
      inBody = true;
      return;
    }
    if (COMMENT[lang].test(line) || toolDefined.test(line)) return;
    if (tool.test(line) || direct.test(line)) problems.push(`${at}: runs Microsoft's setup tool without its helper: ${line.trim()}`);
    for (const m of line.matchAll(call)) {
      let rest = line.slice(m.index + m[0].length);
      // A read: its standard output is taken (ms.read, -Read, ms_read), or handed to setup-check.mjs app-list (ms.list, -List: the
      // list read, spec #344, ticket #349).
      let read = /\.(?:read|list)\($/.test(m[0]);
      if (lang === "ps" && /^\s+-(?:Read|List)\b/.test(rest)) {
        read = true;
        rest = rest.replace(/^\s+-(?:Read|List)\b/, "");
      }
      if (lang === "sh") read = m[0] === "ms_read";
      const { args, problem } = lang === "ps" ? psArgs(rest) : lang === "js" ? jsArgs(rest, text) : shArgs(rest);
      if (problem) {
        problems.push(`${at}: ${problem}`);
        continue;
      }
      const words = [];
      for (const a of args) {
        if (a.kind !== "word" || a.sample.startsWith("-")) break;
        words.push(a.sample);
      }
      calls.push({ line: index + 1, read, args, path: words.join(" ") });
    }
  });
  if (!calls.length) problems.push(`no call to Microsoft's setup tool through its helper found`);
  return { calls, problems };
}

/** The three installers' helper calls ({ rel, ...call }) and problems ("<file>: line n: ..."), read from the repository. */
export function installerMsCalls(app = APP) {
  const calls = [];
  const problems = [];
  for (const installer of MS_INSTALLERS) {
    const found = msCallsIn(installer, fs.readFileSync(path.join(app, installer.rel), "utf8"));
    calls.push(...found.calls.map((c) => ({ rel: installer.rel, ...c })));
    problems.push(...found.problems.map((p) => `${installer.rel}: ${p}`));
  }
  return { calls, problems };
}

/** The command paths the installers call, sorted ("" is the tool itself). */
export const contractPaths = (calls) => [...new Set(calls.map((c) => c.path))].sort();

// ---- The scan and the frozen names (the tenth to thirteenth rules) ----

// scripts/install/cli is the setup tool's lock, not an installer (the eighth rule).
const LOCK_FOLDER = "scripts/install/cli";

/**
 * Every file the first two rules read, as paths relative to `app`: the .cmd and .command files at the top, and every file
 * in scripts/install and its sub-folders, except the setup tool's lock folder. Paths use "/" on every system, as the frozen names do.
 */
export function installerFiles(app = APP) {
  const walk = (rel) =>
    fs.readdirSync(path.join(app, rel), { withFileTypes: true }).flatMap((e) => {
      const child = path.posix.join(rel, e.name);
      if (e.isDirectory()) return child === LOCK_FOLDER ? [] : walk(child);
      return e.isFile() ? [child] : [];
    });
  return [...fs.readdirSync(app).filter((f) => /\.(cmd|command)$/i.test(f)), ...walk("scripts/install")];
}

// The frozen names: the one place each is listed. A later ticket adds a name here with one edit (a file, or a variable with the
// files that read it). docs/adr/0016 lists them.
export const FROZEN_FILES = [
  "Install-Mordecai.cmd",
  "Install-Mordecai.command",
  "Get-Mordecai.cmd",
  "Uninstall-Mordecai.cmd",
  "package.json",
  "scripts/install/install-windows.cmd",
  "scripts/install/install-windows.ps1",
  "scripts/install/install-mac.sh",
  "scripts/install/get-mordecai.sh",
  "scripts/install/get-mordecai.ps1",
  "scripts/install/uninstall-mac.sh",
];
export const FROZEN_ENV = {
  MORDECAI_ARCHIVE: ["Get-Mordecai.cmd", "scripts/install/get-mordecai.sh"],
  MORDECAI_BRANCH: [
    "Get-Mordecai.cmd",
    "scripts/install/check-update-mac.sh",
    "scripts/install/check-update-windows.ps1",
    "scripts/install/get-mordecai.ps1",
    "scripts/install/get-mordecai.sh",
    "scripts/install/install-mac.sh",
    "scripts/install/install-windows.mjs",
    "scripts/install/install-windows.ps1",
  ],
  MORDECAI_CLI_PACKAGE: ["scripts/install/install-mac.sh", "scripts/install/install-windows.mjs", "scripts/install/install-windows.ps1"],
  // The pinned downloads' levers (#326, docs/adr/0021): another downloads list, and a local folder standing in for the publisher. The
  // Mac installer reads both since its own Git Credential Manager (#375).
  MORDECAI_DOWNLOADS: ["scripts/install/install-mac.sh", "scripts/install/install-windows.cmd", "scripts/install/install-windows.ps1"],
  MORDECAI_DOWNLOAD_DIR: ["scripts/install/install-mac.sh", "scripts/install/install-windows.cmd", "scripts/install/install-windows.ps1"],
  // The proxy reader's lever (#377): a file holding what reg.exe (Windows) or scutil --proxy (a Mac) prints, read instead of the
  // computer's settings (the harness's only). The setup Module's reader, the getter's own reader (#380) and the shared reader the
  // Node.js download calls on both Windows routes (#384) read it.
  MORDECAI_PROXY_SETTINGS: ["Get-Mordecai.cmd", "scripts/install/proxy-reader.cmd", "scripts/install/setup-check.mjs"],
  // The sign-in's time limit (#355, docs/adr/0016): a whole number from 1 to 600 shortens it (the harness's 20 seconds); the setup Module
  // reads it, for its runner and for the time-limit stop's words.
  MORDECAI_SIGN_IN_SECONDS: ["scripts/install/setup-check.mjs"],
  MORDECAI_DIR: [
    "Get-Mordecai.cmd",
    "Uninstall-Mordecai.cmd",
    "scripts/install/get-mordecai.ps1",
    "scripts/install/get-mordecai.sh",
    "scripts/install/install-mac.sh",
    "scripts/install/uninstall-mac.sh",
  ],
  // How this run of setup started (spec #305; #312, #313, #314): Get-Mordecai.cmd sets it for the black-window route's batch file and Node.js
  // script and for the PowerShell route's script, and the Mac getter sets it from the Terminal line or the Update icon's exports for the Mac
  // installer's stops and pauses.
  MORDECAI_ENTRY: [
    "Get-Mordecai.cmd",
    "scripts/install/get-mordecai.sh",
    "scripts/install/install-mac.sh",
    "scripts/install/install-windows.cmd",
    "scripts/install/install-windows.mjs",
    "scripts/install/install-windows.ps1",
  ],
  MORDECAI_GESTALT: [
    "scripts/install/install-mac.sh",
    "scripts/install/install-windows.cmd",
    "scripts/install/install-windows.mjs",
    "scripts/install/install-windows.ps1",
  ],
  MORDECAI_REPO: [
    "Get-Mordecai.cmd",
    "scripts/install/get-mordecai.ps1",
    "scripts/install/get-mordecai.sh",
    "scripts/install/install-mac.sh",
    "scripts/install/install-windows.mjs",
    "scripts/install/install-windows.ps1",
  ],
  MORDECAI_SETUP_DIR: [
    "Get-Mordecai.cmd",
    "Uninstall-Mordecai.cmd",
    "scripts/install/check-update-mac.sh",
    "scripts/install/check-update-windows.ps1",
    "scripts/install/get-mordecai.ps1",
    "scripts/install/get-mordecai.sh",
    "scripts/install/install-mac.sh",
    "scripts/install/install-windows.cmd",
    "scripts/install/install-windows.mjs",
    "scripts/install/install-windows.ps1",
    "scripts/install/uninstall-mac.sh",
  ],
  MORDECAI_SHORTCUT_DIR: ["Uninstall-Mordecai.cmd", "scripts/install/install-windows.mjs", "scripts/install/install-windows.ps1"],
  MORDECAI_TASK_NAME: ["Uninstall-Mordecai.cmd", "scripts/install/install-windows.ps1"],
};
// The Windows shells that ask whether PowerShell may run scripts before they pick a route.
export const ROUTE_SHELLS = ["Get-Mordecai.cmd", "Install-Mordecai.cmd", "Uninstall-Mordecai.cmd"];

// Whether a line is only a comment, by the file's own comment syntax.
const isCommentLine = (rel, line) =>
  (/\.cmd$/i.test(rel) ? /^\s*(rem\b|::)/i : /\.(mjs|js)$/i.test(rel) ? /^\s*(\/\/|\/?\*)/ : /^\s*#/).test(line);

/**
 * The lines of a file's text that are code, as { line, n } (n counts from 1): not a comment by the file's own syntax, and in a
 * .ps1 file not inside a <# ... #> block.
 */
export function codeLines(rel, text) {
  const block = /\.ps1$/i.test(rel);
  let inBlock = false;
  const code = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (block && !inBlock && /^\s*<#/.test(line)) inBlock = true;
    const skip = inBlock || isCommentLine(rel, line);
    if (inBlock && line.includes("#>")) inBlock = false;
    if (!skip) code.push({ line, n: i + 1 });
  });
  return code;
}

// The twenty-first rule's second part (spec #317, ticket #334): an update connects a connector once more when the connector code still lacks an
// action Mordecai calls. Each shell makes that call in one place, inside the test for an update that holds connectors (the update flag and
// the held list read before the add loop), once, in no loop that could repeat it, and holds none of the sentences about it (the Module's
// words, setup-check.mjs actionsAgain and actionsAgainFailed). Its call is also one the ninth rule reads against the contract snapshot.
export const SECOND_CONNECTION = {
  "scripts/install/install-windows.ps1": { open: /^\s*if \(\$Update -and \$held\.Count -gt 0\) \{\s*$/, call: /\bInvoke-Ms app add data-source\b/, braces: true },
  "scripts/install/install-windows.mjs": { open: /^\s*if \(isUpdate && held\.length > 0\) \{\s*$/, call: /\bms\("app", "add", "data-source"/, braces: true },
  "scripts/install/install-mac.sh": { open: /^\s*if \[ "\$UPDATE" = yes \] && \[ "\$\{#HELD\[@\]\}" -gt 0 \]; then\s*$/, call: /\bms_with_retry app add data-source\b/, braces: false },
};
const SECOND_CONNECTION_WORDS = /in case your IT admin has allowed|so that part stays as it was/;
const STDIN_LOOP = /^\s*done\s*<{1,3}/;
const RETRY_LOOP = /\bwhile \(\$?true\)|\bfor \(;;\)|\buntil\b|\bwhile (:|true)\b|\bdo \{|\bgoto\b/;
/** The problems of one shell's second connection (none for a file that makes none). */
export function secondConnectionProblems(rel, text) {
  const spec = SECOND_CONNECTION[rel];
  if (!spec) return [];
  const code = codeLines(rel, text);
  const problems = code.filter(({ line }) => SECOND_CONNECTION_WORDS.test(line)).map(({ n }) => `${rel}:${n}: holds a sentence of the second connection; they are setup-check.mjs's words.`);
  const opens = code.filter(({ line }) => spec.open.test(line));
  if (opens.length !== 1) return [...problems, `${rel}: has ${opens.length} tests for an update that holds connectors; the second connection needs exactly one.`];
  // The block: from the opener to its close (braces; for the Mac script, if to fi), by the code lines.
  let depth = 0;
  const inBlock = [];
  for (const { line, n } of code.filter((l) => l.n >= opens[0].n)) {
    inBlock.push({ line, n });
    depth += spec.braces ? (line.match(/\{/g) ?? []).length - (line.match(/\}/g) ?? []).length : /^\s*if\b/.test(line) ? 1 : /^\s*fi\b/.test(line) ? -1 : 0;
    if (depth <= 0) break;
  }
  const inside = inBlock.filter(({ line }) => spec.call.test(line));
  const all = code.filter(({ line }) => spec.call.test(line));
  if (inside.length !== 1) problems.push(`${rel}: the update-and-held test holds the connector call ${inside.length} times; it needs exactly one.`);
  if (all.length !== 2) problems.push(`${rel}: calls the connector add ${all.length} times in code; it needs the loop's one and the second connection's one, so the second sits only inside the update-and-held test.`);
  // The setup tool asks its questions on the Terminal window: a loop over the ids must not take the tool's standard input (done <<< ids).
  for (const { n } of inBlock.filter(({ line }) => STDIN_LOOP.test(line))) problems.push(`${rel}:${n}: a loop that takes standard input from its list of ids; the setup tool's questions need the Terminal window, so read the ids on another file descriptor (done 4<<< ...).`);
  for (const { line, n } of inBlock.filter(({ line }) => RETRY_LOOP.test(line))) problems.push(`${rel}:${n}: a loop that could repeat the second connection (${line.trim()}); it is tried once per connector per run.`);
  return problems;
}

// The eighteenth rule: the places Update Mordecai is are the Module's words, not the installers' (spec #280). A fixed "on your desktop" or
// "in the Start menu" in an installer says an icon exists whether or not it was made, which is what the last step's words
// (setup-check.mjs updatesWords) now decide from what each part made. Comments are exempt, and so is the Module itself.
export const ICON_PLACE_INSTALLERS = ["scripts/install/install-windows.ps1", "scripts/install/install-windows.mjs", "scripts/install/install-mac.sh"];
const FIXED_ICON_PLACE = /on your desktop|in the Start menu/;
/** The code lines of an installer's text that hold a fixed icon place, as one problem each. */
export function fixedIconPlaceProblems(rel, text) {
  if (!ICON_PLACE_INSTALLERS.includes(rel)) return [];
  return codeLines(rel, text)
    .filter(({ line }) => FIXED_ICON_PLACE.test(line))
    .map(({ n }) => `${rel}:${n}: holds a fixed icon place ("on your desktop" / "in the Start menu"). Take where Update Mordecai is from the Module (setup-check.mjs updatesWords or iconWhere), so the words name only what was made.`);
}

// The twenty-first rule's third part (spec #317, ticket #336): every run says which action Mordecai calls the connector code lacks. Each shell
// runs the check (setup-check.mjs actions; the Node.js route calls actionsCheck, the same function) once, after the connector step and the
// second connection and before the "Building the app" step line, and holds none of the words: they are the Module's. Exit 1 with nothing
// printed (a crash of Node.js) is nothing to say, so the printing is guarded by what was printed.
export const ACTIONS_RUN = {
  "scripts/install/install-windows.ps1": { run: /&\s*node\s+\$SetupCheck\s+actions\s+\$AppDir\b/, build: /Write-Step\s+'Building the app/, secondConnection: SECOND_CONNECTION["scripts/install/install-windows.ps1"].call, guard: /\$saidLines\.Count -gt 0/ },
  "scripts/install/install-windows.mjs": { run: /\bactionsCheck\(/, build: /\bstep\("Building the app/, secondConnection: SECOND_CONNECTION["scripts/install/install-windows.mjs"].call, guard: /actionsStatus === 1/ },
  "scripts/install/install-mac.sh": { run: /\bnode\s+"\$SETUP_CHECK"\s+actions\s+"\$APP_DIR"/, build: /\bstep\s+"Building the app/, secondConnection: SECOND_CONNECTION["scripts/install/install-mac.sh"].call, guard: /\[ -n "\$ACTIONS_OUT" \]/ },
};
const ACTIONS_WORDS = /data policy blocks|to allow (?:it|them), then update Mordecai|more actions? (?:is|are) blocked/;
/** The problems of one shell's run of the connector-code check (none for a file that makes none). */
export function actionsRunProblems(rel, text) {
  const spec = ACTIONS_RUN[rel];
  if (!spec) return [];
  const code = codeLines(rel, text);
  const problems = code.filter(({ line }) => ACTIONS_WORDS.test(line)).map(({ n }) => `${rel}:${n}: holds a word of the data policy warning; they are setup-check.mjs's words.`);
  const runs = code.filter(({ line }) => spec.run.test(line));
  const builds = code.filter(({ line }) => spec.build.test(line));
  const adds = code.filter(({ line }) => spec.secondConnection.test(line));
  if (runs.length !== 1) return [...problems, `${rel}: runs the connector-code check ${runs.length} times; it needs exactly one.`];
  if (builds.length !== 1) return [...problems, `${rel}: has ${builds.length} "Building the app" step lines; the check's place needs exactly one.`];
  const at = runs[0].n;
  if (at > builds[0].n) problems.push(`${rel}:${at}: runs the connector-code check after the "Building the app" step line; it runs before it.`);
  if (adds.length && at < Math.max(...adds.map((a) => a.n))) problems.push(`${rel}:${at}: runs the connector-code check before the connector step's last call (line ${Math.max(...adds.map((a) => a.n))}); it runs after the connector step and the second connection.`);
  if (!code.some(({ line }) => spec.guard.test(line))) problems.push(`${rel}:${at}: does not guard what the check printed (exit 1 with nothing printed is nothing to say).`);
  return problems;
}

// The Git Credential Manager words rule (spec #369): its stop sentences are the Module's (setup-check.mjs gcmStop, the commands gcm-stop
// and gcm-said), so every route says the same words and one edit changes them. The pieces only those sentences hold: the lead every one
// shares, and each one's own words. Comments are exempt, and so is the Module itself.
const GCM_WORDS = [
  /the program Git signs in to Microsoft with/,
  /the Git on this computer doesn't use it/,
  /wouldn't start the one (?:on this computer|it has)/,
  /this Mac doesn't have it/,
  /Git on this Mac isn't set to use it/,
  /download the \.pkg file for your Mac/,
  /the copy in the setup folder is out of date or won't start/,
  // Setup's own download's stops (#376).
  /Couldn't download Git Credential Manager from GitHub/,
  /Git Credential Manager download didn't match/,
  /couldn't check the Git Credential Manager download/,
  /Couldn't unpack Git Credential Manager/,
  /wouldn't run it from the setup folder/,
  /needs macOS \S+ or newer/,
];
/** The code lines of an installer file (not the Module) that hold a Git Credential Manager stop's words, as one problem each. */
export function gcmLiteralProblems(rel, text) {
  if (rel === "scripts/install/setup-check.mjs") return [];
  return codeLines(rel, text)
    .filter(({ line }) => GCM_WORDS.some((re) => re.test(line)))
    .map(({ n }) => `${rel}:${n}: holds a Git Credential Manager stop's words. Take them from the Module (setup-check.mjs gcm-stop or gcm-said; install-windows.mjs imports gcmStop and gcmSaid), so every route says the same.`);
}

// The registration and sign-in stops' words rule (spec #281, tickets #291, #293 and #294): the stop sentences of the register step (both
// paths) and of the sign-in step are the Module's (setup-check.mjs msStop, the command ms-stop), so every route says the same words and a
// new Microsoft wording is one change. A shell holds only the fallback clauses ("Microsoft didn't register the app.", "Sign-in didn't
// finish.") for when the Module cannot run. The words are the guide key of every stop in the Module's tables (MS_STOP_KEYS, so a row added
// later is held to the rule with no edit here), and these pieces the stops hold: the old ID-path advice ("turned on for that environment"
// sent IT the wrong way) and the creation-refused setting's name. Comments are exempt, and so is the Module itself.
const MS_STOP_EXTRA_WORDS = [
  /Ask your IT admin whether Copilot Managed Runtime is turned on for you/,
  /ask them for an environment ID for Mordecai/,
  /couldn't give you a developer environment/,
  /more than one account is signed in/,
  /Microsoft refused the request/,
  /took too long to set up your developer environment/,
  /If your account was refused/,
  /Sign-in didn't finish: Microsoft refused it/,
  /show them this message/,
  /turned on for that environment/,
  /Check the environment ID, or ask your IT admin/,
  /Allow app creation with the Copilot Managed Runtime command line interface/,
  /Check that you signed in with your Microsoft 365 work or school account/,
  // The account sentences (#359): their keys are in MS_STOP_KEYS; the sign-in one has no guide row, so its words are here.
  /the browser asks which account to use/,
  /Setup used the account Microsoft's setup tool is signed in to/,
];
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const msStopWords = () => [...MS_STOP_KEYS().map(([key]) => new RegExp(escapeRegExp(key))), ...MS_STOP_EXTRA_WORDS];
/** The code lines of an installer file (not the Module) that hold a registration or sign-in stop's words, as one problem each. */
export function msStopLiteralProblems(rel, text) {
  if (rel === "scripts/install/setup-check.mjs") return [];
  const words = msStopWords();
  return codeLines(rel, text)
    .filter(({ line }) => words.some((re) => re.test(line)))
    .map(({ n }) => `${rel}:${n}: holds a registration or sign-in stop's words. Take them from the Module (setup-check.mjs ms-stop; install-windows.mjs imports msStop), so every route says the same; the shell keeps only the fallback clause.`);
}

// The Git Credential Manager check's place (spec #369 decision 10, #374): on every route it comes after the Node.js check, at its place
// in one order (the folder check, Windows only, #308; this check; the earlier-publish question, #347, whose own rule,
// EARLIER_PUBLISH_ORDER, holds it after this check), and before the setup-tool step and the sign-in. Each route's markers, as regexes on
// code lines: where the Node.js check is (the route without PowerShell has it in install-windows.cmd, which starts install-windows.mjs
// only after it, so its file starts there), the check's calls, the neighbours, the setup-tool step and the sign-in step.
export const GCM_ORDER = {
  "scripts/install/install-windows.ps1": {
    node: /^\s*Write-Step 'Checking for Node\.js'/,
    check: /^\s*\$\w+\s*=\s*Read-GcmState\b/,
    before: [["the folder check (#308)", /\bfolder-stop\b/]],
    after: [],
    tool: /^\s*Write-Step "Getting Microsoft's setup tool"/,
    signIn: /^\s*Write-Step 'Signing in to Microsoft 365'/,
  },
  "scripts/install/install-windows.mjs": {
    node: null,
    check: /\bgcmStateAnswer\(/,
    before: [],
    after: [],
    tool: /^\s*step\("Getting Microsoft's setup tool"\)/,
    signIn: /^\s*step\("Signing in to Microsoft 365"\)/,
  },
  "scripts/install/install-mac.sh": {
    node: /^\s*step "Checking for Node\.js"/,
    check: /^\s*gcm_state\s*$/,
    before: [],
    after: [],
    tool: /^\s*step "Getting Microsoft's setup tool"/,
    signIn: /^\s*step "Signing in to Microsoft 365"/,
  },
};
/** Where each route's Git Credential Manager check stands (`texts`: an installer's path to its text), as one problem each. */
export function gcmOrderProblems(texts, order = GCM_ORDER) {
  const problems = [];
  for (const [rel, m] of Object.entries(order)) {
    const code = codeLines(rel, texts[rel] ?? "");
    const first = (re) => code.find(({ line }) => re.test(line))?.n ?? 0;
    const checks = code.filter(({ line }) => m.check.test(line)).map(({ n }) => n);
    if (!checks.length) {
      problems.push(`${rel}: runs no Git Credential Manager check (setup-check.mjs gcm-state) before the setup-tool step.`);
      continue;
    }
    const [early, late] = [Math.min(...checks), Math.max(...checks)];
    const node = m.node ? first(m.node) : 0;
    if (m.node && (!node || node > early)) problems.push(`${rel}:${early}: the Git Credential Manager check comes before the Node.js check${node ? ` (line ${node})` : ""}; it comes after it.`);
    for (const [what, re] of [["the setup-tool step", m.tool], ["the sign-in", m.signIn]]) {
      const at = first(re);
      if (!at || at < late) problems.push(`${rel}:${late}: the Git Credential Manager check comes after ${what}${at ? ` (line ${at})` : " (not found)"}; it comes before it.`);
    }
    for (const [what, re] of m.before) {
      const at = first(re);
      if (at && at > early) problems.push(`${rel}:${at}: ${what} comes after the Git Credential Manager check (line ${early}); it comes before it.`);
    }
    for (const [what, re] of m.after) {
      const at = first(re);
      if (at && at < late) problems.push(`${rel}:${at}: ${what} comes before the Git Credential Manager check (line ${late}); it comes after it.`);
    }
  }
  return problems;
}

// The earlier-publish question's place (spec #344, ticket #347; the one rule that holds the order after the Node.js check): on every route
// it comes after the Node.js check, the folder check (#308, Windows only) and the Git Credential Manager check (#374), and before Microsoft's
// setup tool is fetched, so a Manager who stops there has nothing installed, signed in or registered. Each route's markers, as regexes on
// code lines: the Node.js check (the route without PowerShell has it in install-windows.cmd, which starts install-windows.mjs only after
// it), the checks that come first, the question's call and the setup-tool step.
export const EARLIER_PUBLISH_ORDER = {
  "scripts/install/install-windows.ps1": {
    node: /^\s*Write-Step 'Checking for Node\.js'/,
    before: [["the folder check (#308)", /\bfolder-stop\b/], ["the Git Credential Manager check (#374)", /^\s*\$\w+\s*=\s*Read-GcmState\b/]],
    question: /\bRead-SetupCheck earlier-publish\b/,
    tool: /^\s*Write-Step "Getting Microsoft's setup tool"/,
  },
  "scripts/install/install-windows.mjs": {
    node: null,
    before: [["the folder check (#308)", /\bfolderStopWords\(/], ["the Git Credential Manager check (#374)", /\bgcmStateAnswer\(/]],
    question: /\bearlierPublish\(/,
    tool: /^\s*step\("Getting Microsoft's setup tool"\)/,
  },
  "scripts/install/install-mac.sh": {
    node: /^\s*step "Checking for Node\.js"/,
    before: [["the Git Credential Manager check (#374)", /^\s*gcm_state\s*$/]],
    question: /\bearlier-publish\b/,
    tool: /^\s*step "Getting Microsoft's setup tool"/,
  },
};
/** Where each route asks the earlier-publish question (`texts`: an installer's path to its text), as one problem each. */
export function earlierPublishOrderProblems(texts, order = EARLIER_PUBLISH_ORDER) {
  const problems = [];
  for (const [rel, m] of Object.entries(order)) {
    const code = codeLines(rel, texts[rel] ?? "");
    const first = (re) => code.find(({ line }) => re.test(line))?.n ?? 0;
    const asks = code.filter(({ line }) => m.question.test(line)).map(({ n }) => n);
    if (!asks.length) {
      problems.push(`${rel}: asks no earlier-publish question (setup-check.mjs earlier-publish) before Microsoft's setup tool is fetched.`);
      continue;
    }
    const [early, late] = [Math.min(...asks), Math.max(...asks)];
    const node = m.node ? first(m.node) : 0;
    if (m.node && (!node || node > early)) problems.push(`${rel}:${early}: the earlier-publish question comes before the Node.js check${node ? ` (line ${node})` : ""}; it comes after it.`);
    for (const [what, re] of m.before) {
      const at = code.filter(({ line }) => re.test(line)).map(({ n }) => n).pop() ?? 0;
      if (!at || at > early) problems.push(`${rel}:${early}: the earlier-publish question comes before ${what}${at ? ` (line ${at})` : " (not found)"}; it comes after it.`);
    }
    const tool = first(m.tool);
    if (!tool || tool < late) problems.push(`${rel}:${late}: the earlier-publish question comes after the setup-tool step${tool ? ` (line ${tool})` : " (not found)"}; it comes before it.`);
  }
  return problems;
}

// The Mac's downloads-list reader (#375, spec #369 decision 3): one reader, read_pin, prints the line that says MORDECAI_DOWNLOADS
// named the list, once per run (the first time it reads such a list), behind a flag it sets; no other line of the Mac installer holds it.
export const DOWNLOADS_ANNOUNCED = "Setup is using the downloads list named by MORDECAI_DOWNLOADS, not its own.";
/** The Mac installer's announcement of a list MORDECAI_DOWNLOADS names: one code line holds it, inside read_pin, guarded by a flag read_pin sets. */
export function macAnnouncementProblems(rel, text) {
  const lines = String(text).split(/\r?\n/);
  const holders = codeLines(rel, text).filter(({ line }) => line.includes(DOWNLOADS_ANNOUNCED));
  if (holders.length !== 1) return [`${rel}: holds the line "${DOWNLOADS_ANNOUNCED}" ${holders.length} times; the downloads-list reader (read_pin) holds it once.`];
  const start = lines.findIndex((l) => /^read_pin\(\)\s*\{\s*$/.test(l));
  const end = start < 0 ? -1 : lines.findIndex((l, i) => i > start && l === "}");
  const { line, n } = holders[0];
  if (start < 0 || n - 1 <= start || n - 1 >= end) return [`${rel}:${n}: the line "${DOWNLOADS_ANNOUNCED}" is printed outside read_pin, the one downloads-list reader.`];
  const flag = /\$\{?(\w*ANNOUNCED\w*)/.exec(line)?.[1];
  const body = lines.slice(start + 1, end).join("\n");
  if (!flag || !new RegExp(String.raw`(?<![\w$])${flag}=`).test(body) || !/\$\{?MORDECAI_DOWNLOADS\b/.test(line)) {
    return [`${rel}:${n}: the line "${DOWNLOADS_ANNOUNCED}" isn't printed once per run: guard it with MORDECAI_DOWNLOADS and a flag read_pin sets (as [ -n "\${MORDECAI_DOWNLOADS:-}" ] && [ -z "$DOWNLOADS_ANNOUNCED" ] && ... DOWNLOADS_ANNOUNCED=yes).`];
  }
  return [];
}

// The Mac uninstaller's lists (#375, docs/adr/0016's amendment): what it removes from the setup folder (SETUP_FILES) and what makes it
// count the folder as Mordecai's (SETUP_MARKS) include setup's own Git Credential Manager: the four names, and the mark and the program; and
// setup's own Node.js (#367): the four names, and the mark alone (a folder named node is not a mark: the Manager's own folder of that
// name must not make a folder count as Mordecai's, and the mark is written before any node folder exists). SETUP_FILES is the
// twenty-seventh rule's GCM_SETUP_NAMES and NODE_SETUP_NAMES, the names the fetch calls use, so the lists can't drift apart.
export const MAC_UNINSTALL_NAMES = {
  SETUP_FILES: [...GCM_SETUP_NAMES, ...NODE_SETUP_NAMES],
  SETUP_MARKS: ["gcm-version", "gcm/git-credential-manager", "node-version"],
};
// What the Mac uninstaller never counts as a mark: the Node.js program or its folder.
export const MAC_NOT_MARKS = ["node", "node/bin/node"];
/** The names a Mac uninstaller's SETUP_FILES and SETUP_MARKS lists lack (or, for MAC_NOT_MARKS, hold wrongly), as one problem each. */
export function macUninstallNameProblems(rel, text, want = MAC_UNINSTALL_NAMES) {
  const problems = [];
  const marks = new RegExp(String.raw`^SETUP_MARKS=\(([^)]*)\)`, "m").exec(String(text));
  for (const name of marks ? (marks[1].match(/"[^"]*"|\S+/g) ?? []).map((w) => w.replace(/^"(.*)"$/, "$1")).filter((w) => MAC_NOT_MARKS.includes(w)) : []) {
    problems.push(`${rel}: SETUP_MARKS holds ${name}; the Node.js program is never a mark, only node-version is (a folder of the Manager's own named node must not make a folder Mordecai's).`);
  }
  for (const [list, names] of Object.entries(want)) {
    const m = new RegExp(String.raw`^${list}=\(([^)]*)\)`, "m").exec(String(text));
    const items = m ? (m[1].match(/"[^"]*"|\S+/g) ?? []).map((w) => w.replace(/^"(.*)"$/, "$1")) : [];
    if (!m) problems.push(`${rel}: has no ${list}=(...) list.`);
    else for (const name of names.filter((x) => !items.includes(x))) problems.push(`${rel}: ${list} lacks ${name}; the uninstaller ${list === "SETUP_MARKS" ? "counts it as a mark" : "removes it from the setup folder"} (docs/adr/0016).`);
  }
  return problems;
}

// The folder rules (the thirty-second rule, spec #304, ticket #308): setup reads the app folder's path before it installs anything// for the app and stops, in plain words, where the build can't work (an &, a ^ or a ; in it, or a network share). The Module decides
// and says it (setup-check.mjs folderKind, folderStop, the command folder-stop), so no shell holds the characters or the sentences.
// Each route's markers, as regexes on code lines: where the Node.js check is (the route without PowerShell has it in
// install-windows.cmd, which starts install-windows.mjs only after it, so its file starts there), the folder check's call, the
// Git Credential Manager check (#374) it comes before, the setup-tool step, and the calls of the setup tool and npm.
export const FOLDER_ORDER = {
  "scripts/install/install-windows.ps1": {
    node: /^\s*Write-Step 'Checking for Node\.js'/,
    check: /\bfolder-stop\b/,
    gcm: /^\s*\$\w+\s*=\s*Read-GcmState\b/,
    tool: /^\s*Write-Step "Getting Microsoft's setup tool"/,
    calls: /^\s*(?:\$\w+\s*=\s*)?(?:Invoke-Ms|Invoke-Npm)\b/,
  },
  "scripts/install/install-windows.mjs": {
    node: null,
    check: /\bfolderStopWords\(/,
    gcm: /\bgcmStateAnswer\(/,
    tool: /^\s*step\("Getting Microsoft's setup tool"\)/,
    calls: /^\s*(?:(?:const|let)\s+\w+\s*=\s*)?(?:ms|ms\.read|ms\.list|npmCall)\(/,
  },
};
/** Where each Windows route's folder check stands (`texts`: an installer's path to its text), as one problem each. */
export function folderOrderProblems(texts, order = FOLDER_ORDER) {
  const problems = [];
  for (const [rel, m] of Object.entries(order)) {
    const code = codeLines(rel, texts[rel] ?? "");
    const first = (re) => code.find(({ line }) => re.test(line))?.n ?? 0;
    const checks = code.filter(({ line }) => m.check.test(line)).map(({ n }) => n);
    if (!checks.length) {
      problems.push(`${rel}: runs no folder check (setup-check.mjs folder-stop) before the setup-tool step.`);
      continue;
    }
    const [early, late] = [Math.min(...checks), Math.max(...checks)];
    const node = m.node ? first(m.node) : 0;
    if (m.node && (!node || node > early)) problems.push(`${rel}:${early}: the folder check comes before the Node.js check${node ? ` (line ${node})` : ""}; it comes after it.`);
    for (const [what, re] of [["the setup-tool step", m.tool], ["the first call of the setup tool or npm", m.calls]]) {
      const at = first(re);
      if (at && at < late) problems.push(`${rel}:${late}: the folder check comes after ${what} (line ${at}); it comes before it.`);
      if (!at && re === m.tool) problems.push(`${rel}: has no setup-tool step line; the folder check's place needs it.`);
    }
    const gcm = first(m.gcm);
    if (gcm && gcm < late) problems.push(`${rel}:${late}: the folder check comes after the Git Credential Manager check (line ${gcm}); it comes before it.`);
  }
  return problems;
}

// The hand-over without PowerShell (the thirtieth rule, spec #304, ticket #310): Install-Mordecai.cmd and Get-Mordecai.cmd start
// install-windows.cmd with call "<full path>", and call reads its argument a second time, so a ^ or a % in the folder's path ends in
// "The system cannot find the path specified." Only for those two characters, the shell enters the folder and calls the launcher
// by a relative name. Every other path keeps today's full-path call, at a label of its own. The rule holds the shape:
//   set "<copy>=<the folder>"                                  (before delayed expansion is on)
//   setlocal enabledelayedexpansion, then the test of the copy for each ^ and % (!<copy>:^=!, !<copy>:%%=!)
//   endlocal, then cd /d "%<copy>%" 2>nul || goto <full-path label>, the copy cleared, call scripts\install\install-windows.cmd,
//   then straight to the end; and the label: the copy cleared, then today's full-path call.
// No || (or &&) follows a launcher call: the launcher ends with a bare exit /b that passes a non-zero code on after "Setup stopped",
// and a || would start the installer a second time.
export const HANDOVER_SHELLS = {
  "Install-Mordecai.cmd": { folder: "%~dp0", full: 'call "%~dp0scripts\\install\\install-windows.cmd"' },
  "Get-Mordecai.cmd": { folder: "%DEST%", full: 'call "%DEST%\\scripts\\install\\install-windows.cmd"' },
};
const RELATIVE_CALL = /^call\s+scripts\\install\\install-windows\.cmd\b/i;
/** The problems of the hand-over in each shell (`texts`: a shell's path to its text), one for each part of the shape that is wrong. */
export function handoverProblems(texts, shells = HANDOVER_SHELLS) {
  const problems = [];
  for (const [rel, m] of Object.entries(shells)) {
    const code = codeLines(rel, texts[rel] ?? "").map(({ line, n }) => ({ line: line.trim(), n }));
    const at = (re, from = 0) => code.findIndex(({ line }, i) => i >= from && re.test(line));
    const bad = (n, words) => problems.push(`${rel}:${n}: ${words}`);
    const launcherCalls = code.filter(({ line }) => /^\(?\s*call\b.*install-windows\.cmd/i.test(line));
    for (const { line, n } of launcherCalls) {
      if (/\|\||&&/.test(line)) bad(n, "a || or && follows the launcher call. The launcher ends with a bare exit /b that passes a non-zero code on after \"Setup stopped\", so the installer would start a second time. Put || on the cd line only.");
    }
    // The full-path call, once, as it is today, at a label of its own that nothing falls into.
    const fulls = code.map((c, i) => [c, i]).filter(([{ line }]) => line.toLowerCase() === m.full.toLowerCase());
    if (fulls.length !== 1) {
      bad(fulls[1]?.[0].n ?? 1, `has ${fulls.length} copies of today's full-path call (${m.full}); it keeps exactly one, unchanged, at a label of its own.`);
      continue;
    }
    const [[fullLine, fullAt]] = fulls;
    let labelAt = fullAt - 1;
    while (labelAt >= 0 && /^set\s+"\w+="$/i.test(code[labelAt].line)) labelAt--;
    const label = labelAt >= 0 ? /^:(\w+)$/.exec(code[labelAt].line)?.[1] : undefined;
    if (!label) {
      bad(fullLine.n, "today's full-path call isn't at a label of its own, so the ^/% test can't send an ordinary path to it.");
      continue;
    }
    if (labelAt > 0 && !/^(goto|exit)\b/i.test(code[labelAt - 1].line)) bad(code[labelAt].n, `the label of the full-path call (:${label}) is reached by falling into it from the line above; only a goto from the test or from the failed cd reaches it.`);
    // What reaches the label: plain gotos (the test found nothing) and the one cd that failed, and nothing else.
    const jumps = code.filter(({ line }) => new RegExp(`\\bgoto\\s+${label}\\b`, "i").test(line));
    const plain = jumps.filter(({ line }) => /^goto\s+\w+$/i.test(line));
    const cd = code.find(({ line }) => /^cd\s+\/d\s+"%\w+%"/i.test(line));
    const cdAt = cd ? code.indexOf(cd) : -1;
    const copy = cd ? /"%(\w+)%"/.exec(cd.line)[1] : "";
    const cdFalls = !!cd && new RegExp(`^cd\\s+/d\\s+"%${copy}%"\\s+2>nul\\s+\\|\\|\\s+goto\\s+${label}$`, "i").test(cd.line);
    if (!cdFalls) bad(cd?.n ?? fullLine.n, `no \`cd /d "%<copy>%" 2>nul || goto ${label}\` line: the shell enters the folder there, and goes to the full-path call when it can't.`);
    if (!plain.length) bad(fullLine.n, `nothing goes to :${label} when the ^/% test finds nothing; an ordinary path must reach today's full-path call.`);
    if (jumps.length - plain.length - (cdFalls ? 1 : 0) > 0) bad(jumps[0].n, `:${label} is reached some other way than a plain goto or the failed cd; it is reached only when the ^/% test finds nothing or cd /d failed.`);
    // The copy, made before delayed expansion is on, and the test of it for each ^ and %.
    const escaped = copy.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const copyAt = copy ? at(new RegExp(`^set\\s+"${escaped}=${m.folder.replace(/[%~.$]/g, "\\$&")}"$`, "i")) : -1;
    const delayedAt = at(/^setlocal\s+enabledelayedexpansion$/i);
    const caretAt = copy ? at(new RegExp(`!${escaped}:\\^=!`)) : -1;
    const percentAt = copy ? at(new RegExp(`!${escaped}:%%=!`)) : -1;
    if (copyAt < 0 || delayedAt < copyAt || caretAt < delayedAt || percentAt < delayedAt) {
      bad(code[Math.max(copyAt, 0)]?.n ?? fullLine.n, `the ^ and % test is missing or out of order: copy the folder (${m.folder}) into a variable, then setlocal enabledelayedexpansion, then test the copy for a ^ (!VAR:^=!) and a % (!VAR:%=!, written %% in the file), in that order.`);
    }
    const endAt = at(/^endlocal$/i, Math.max(caretAt, percentAt));
    if (cdAt >= 0 && (endAt < 0 || endAt > cdAt)) bad(cd.n, "the delayed expansion isn't ended (endlocal) between the test and the cd.");
    // The relative call: once, only after the test and the cd, cleared copy before it, straight to the end after it.
    const relatives = code.map((c, i) => [c, i]).filter(([{ line }]) => RELATIVE_CALL.test(line));
    if (relatives.length !== 1) {
      bad(relatives[1]?.[0].n ?? fullLine.n, `has ${relatives.length} relative calls of the launcher; it has exactly one, after the ^/% test and the cd.`);
      continue;
    }
    const [[relLine, relAt]] = relatives;
    if (cdAt < 0 || relAt < cdAt || relAt < Math.max(caretAt, percentAt)) bad(relLine.n, "the relative call comes before the ^/% test or the cd /d that enters the folder; it comes only after them.");
    const afterRel = /^goto\s+(\w+)$/i.exec(code[relAt + 1]?.line ?? "")?.[1];
    if (!afterRel || afterRel.toLowerCase() === label.toLowerCase()) bad(relLine.n, "the relative call isn't followed straight by a goto to the end; the full-path call would run after it.");
    const clearedBefore = copy ? code.slice(Math.max(cdAt, 0), relAt).some(({ line }) => new RegExp(`^set\\s+"${escaped}="$`, "i").test(line)) : false;
    const clearedAtLabel = copy ? code.slice(labelAt, fullAt).some(({ line }) => new RegExp(`^set\\s+"${escaped}="$`, "i").test(line)) : false;
    if (!clearedBefore || !clearedAtLabel) bad(relLine.n, `the copy of the folder (${copy || "VAR"}) isn't cleared with set "${copy || "VAR"}=" before the relative call and at the label of the full-path call.`);
  }
  return problems;
}

// No shell holds the stop's sentences or the characters that stop setup: the Module says them. A run holding all three characters between
// quotes or brackets is the list; the sentences are held by the pieces only they hold.
const FOLDER_WORDS = [/can't be set up in this folder/, /on a network share/, /the setup folder \(/, /can't start from a path like that/];
const FOLDER_LIST = new RegExp(`["'\`[]${[...FOLDER_REFUSED].map((c) => `(?=[^"'\`\\]\\n]*\\${c})`).join("")}[^"'\`\\]\\n]{${FOLDER_REFUSED.length},}["'\`\\]]`);
/** The code lines of a shell (not the Module) that hold a folder stop's words or the character list, as one problem each. */
export function folderLiteralProblems(rel, text) {
  if (rel === "scripts/install/setup-check.mjs") return [];
  return codeLines(rel, text)
    .filter(({ line }) => FOLDER_WORDS.some((re) => re.test(line)) || FOLDER_LIST.test(line))
    .map(({ n }) => `${rel}:${n}: holds a folder stop's words or the list of characters that stop setup. Take them from the Module (setup-check.mjs folder-stop; install-windows.mjs imports folderStopWords), so every route says the same.`);
}

// The twenty-ninth rule (spec #304, ticket #309): the PowerShell route reads and enters the app folder by literal path. Resolve-Path
// and Set-Location read their path as a wildcard pattern, so a folder named a[b]c left Resolve-Path with nothing and Set-Location
// failing (the working folder stayed the Windows PowerShell folder, where setup then ran Git), and a[b stopped with "The specified
// wildcard character pattern is not valid". Every code line of the route that calls Resolve-Path, Set-Location or Push-Location, or
// that gives a path under the app folder ($AppDir, $PSScriptRoot) to Copy-Item, Move-Item, Remove-Item, Get-Item, Get-ChildItem,
// Get-Content or Test-Path, names -LiteralPath (Copy-Item -Path (Join-Path $PSScriptRoot ...) copied nothing and raised no error from a
// folder named a [b]), and the route's first two lines (the folder read, the folder entered) are there at all.
const LITERAL_PATH_CALLS = /\b(?:Resolve-Path|Set-Location|Push-Location)\b|\b(?:Copy-Item|Move-Item|Remove-Item|Get-Item|Get-ChildItem|Get-Content|Test-Path)\b[^\n]*\$(?:PSScriptRoot|AppDir)\b/i;
/** The PowerShell route's calls that read, enter or copy a path as a pattern, and the first lines it lacks, as one problem each. */
export function literalPathProblems(rel, text) {
  const calls = codeLines(rel, text).filter(({ line }) => LITERAL_PATH_CALLS.test(line));
  const problems = calls
    .filter(({ line }) => !/-LiteralPath\b/i.test(line))
    .map(({ line, n }) => `${rel}:${n}: reads a path as a wildcard pattern, so a [ or ] in the app folder's name breaks it: ${line.trim()} Give it -LiteralPath.`);
  for (const call of ["Resolve-Path", "Set-Location"]) {
    if (!calls.some(({ line }) => new RegExp(`\\b${call}\\b`, "i").test(line))) problems.push(`${rel}: has no ${call} line; the route's first lines read and enter the app folder, by literal path.`);
  }
  return problems;
}

/** The PowerShell route's dialogs: every label sets UseMnemonic to false, so an & in a stop shows (it reads as a shortcut mark otherwise). */
export function dialogMnemonicProblems(rel, text) {
  const code = codeLines(rel, text);
  const labels = code.filter(({ line }) => /New-Object\s+System\.Windows\.Forms\.Label\b/.test(line));
  const off = code.filter(({ line }) => /\.UseMnemonic\s*=\s*\$false\b/.test(line));
  if (!labels.length) return [`${rel}: makes no dialog label; the folder rule's dialog check needs the shared one.`];
  return labels.length > off.length ? [`${rel}:${labels[0].n}: a dialog label doesn't set UseMnemonic to $false, so an & in a stop shows as a shortcut mark and is dropped.`] : [];
}

/** INSTALL.md's "If something goes wrong" table holds a row opening with each folder stop's first words (the Module's FOLDER_STOP_OPENERS). */
export function folderGuideProblems(guide, openers = FOLDER_STOP_OPENERS) {
  return openers
    .filter((words) => !findGuideRow(guide, { opens: words }).length)
    .map((words) => `${GUIDE_REL}: no row of "${GUIDE_TROUBLE}" opens with "${words}", a stop of setup's folder check.`);
}

/** The frozen files that `listing(folder)` (the names in a folder, "." for the top) doesn't list, by exact name: a case-only rename counts. */
export function frozenFileProblems(files, listing) {
  return files
    .filter((rel) => !listing(path.posix.dirname(rel)).includes(path.posix.basename(rel)))
    .map((rel) => `${rel}: a frozen file name is missing (docs/adr/0016). Installed copies, getters and uninstallers call it by this name: keep it.`);
}

/** The frozen variables a reader's text no longer reads (`read(rel)` is a file's text, or null when it doesn't exist). */
export function frozenEnvProblems(table, read) {
  const problems = [];
  for (const [name, readers] of Object.entries(table)) {
    const word = new RegExp(String.raw`(?<![A-Za-z0-9_])${name}(?![A-Za-z0-9_])`);
    for (const rel of readers) {
      const text = read(rel);
      if (text === null) problems.push(`${rel}: the file that reads ${name} is missing`);
      else if (!codeLines(rel, text).some(({ line }) => word.test(line))) {
        problems.push(`${rel}: no longer names ${name}, a frozen environment-variable name (docs/adr/0016). A getter or an installed copy sets it: keep the name.`);
      }
    }
  }
  return problems;
}

// A start of PowerShell by path or as pwsh: a folder before the program (\ or /), the WindowsPowerShell folder, $PSHOME, a path
// built at run time (path.join, path.resolve or Join-Path with the program's name as a string), or pwsh.
const POWERSHELL_BY_PATH = /[\\/]powershell(\.exe)?(?![\w-])|\bWindowsPowerShell\b|\$(env:)?PSHOME\b|%PSHOME%|\b(path\.(join|resolve)|Join-Path)\b[^\n]*["']powershell(\.exe)?["']/i;
const PWSH = /(?<![\w-])pwsh(\.exe)?(?![\w-])/i;
/** The lines of one shell's text that start PowerShell other than as the bare program name powershell.exe. */
export function powershellStartProblems(rel, text) {
  const problems = [];
  for (const { line, n } of codeLines(rel, text)) {
    if (PWSH.test(line)) problems.push(`${rel}:${n}: starts PowerShell as pwsh. Start the bare powershell.exe: the installer harness's recording PowerShell sees only starts that find it through PATH, and pwsh is not on every computer.`);
    else if (POWERSHELL_BY_PATH.test(line)) problems.push(`${rel}:${n}: starts PowerShell by path. Start the bare program name powershell.exe: the installer harness's recording PowerShell sees only starts that find it through PATH.`);
  }
  return problems;
}

/** The route-check line of each Windows shell (`texts`: file -> text): each has exactly one, and they are the same, byte for byte. */
export function routeChecksDiffer(texts) {
  const problems = [];
  const lines = {};
  for (const [rel, text] of Object.entries(texts)) {
    if (text === null) {
      problems.push(`${rel}: is missing`);
      continue;
    }
    const found = codeLines(rel, text).map(({ line }) => line).filter((line) => /\bLanguageMode\b/.test(line));
    if (found.length !== 1) problems.push(`${rel}: has ${found.length} route-check lines (the line that reads $ExecutionContext.SessionState.LanguageMode); it needs exactly one.`);
    else lines[rel] = found[0];
  }
  const [first, ...rest] = Object.entries(lines);
  for (const [rel, line] of rest) {
    if (line !== first[1]) problems.push(`${rel}: the route-check line differs from ${first[0]}'s, byte for byte. Every Windows shell makes the same check, so a fix lands in each: ${JSON.stringify(line)} against ${JSON.stringify(first[1])}.`);
  }
  return problems;
}

// ---- The twentieth rule: winget's result (#321) ----

// The two Windows shells that ask winget for Git and Node.js before Node.js exists (docs/adr/0016).
export const WINGET_SHELLS = WINDOWS_SHELLS;
// The start of each message the winget step can show, the same sentences on both routes. Later steps add theirs here: the 32-bit
// stop before the Git step (#325). Node.js's winget failure is a cause line of the Node.js fallback now (NODE_FALLBACK_SENTENCES).
export const WINGET_STEP_SENTENCES = ["Windows couldn't install Git", "Mordecai can't be set up on this computer"];
// The Node.js fallback's messages (#326): the question's added sentence, the cause lines, the question, the step lines, the ready line
// and the seven stops. Each is in every fallback shell (FALLBACK_SHELLS) exactly once, and the same words in each once there are two.
export const NODE_FALLBACK_SENTENCES = [
  "If Windows asks for an administrator's name and password",
  "Using Node.js",
  "Setup is using the downloads list named by MORDECAI_DOWNLOADS",
  "This computer has Node.js",
  "Windows couldn't install Node.js",
  "Windows can't install Node.js here",
  "Setup can download Node.js",
  "Downloading Node.js",
  "Checking the download against the checksum",
  "Unpacking Node.js into the setup folder",
  "is ready in the setup folder",
  "Couldn't download Node.js from nodejs.org. Check your internet connection",
  // The download's one more try and its certificate stop (#343).
  "Windows didn't accept the certificate for this download",
  "Couldn't download Node.js from nodejs.org. Windows didn't accept the certificate",
  "The Node.js download didn't match the checksum",
  "Setup couldn't check the Node.js download",
  "Couldn't unpack Node.js into the setup folder",
  "This version of Windows has no built-in curl and tar",
  "Node.js was downloaded, but Windows wouldn't run it",
];
// The re-run phrase a sentence ends with ("double-click Install-Mordecai again", "double-click Get-Mordecai (or ...) again", with
// #311's table's longer forms: ", or Install-Mordecai in your Mordecai folder (\"<path>\")" after it, and the Mac's "paste the Terminal
// line again, or double-click Install-Mordecai in your Mordecai folder (...)"; the ban pattern #311's table is held to), and a shell's
// phrase variable or function (cmd %AGAIN%, PowerShell $(Get-...Again) or $Again, bash $AGAIN, ${RERUN} or $(rerun_words ...)): one
// placeholder before sentences are compared.
const IN_FOLDER = String.raw`(?:, or (?:double-click )?Install-Mordecai in your Mordecai folder \("[^"]*"\))?`;
const RERUN_PHRASE = new RegExp(String.raw`(?:double-click(?:ing)?\b[^.\n]{0,80}\bagain|paste the Terminal line again)${IN_FOLDER}`, "gi");
const RERUN_VARIABLE = /%[A-Za-z_]*(AGAIN|RERUN|PHRASE)[A-Za-z_]*%|\$\((Get-[A-Za-z]*(Again|Rerun|Phrase)[A-Za-z]*)[^)]*\)|\$\([A-Za-z_-]*(again|rerun|phrase)[A-Za-z_-]*[^()]*\)|\$\{[A-Za-z_]*(again|rerun|phrase)[A-Za-z_]*\}|\$(script:)?[A-Za-z_]*(Again|Rerun|Phrase)[A-Za-z_]*/gi;
// A value a sentence shows (winget's code): a cmd variable or a PowerShell or bash variable or subexpression.
const SHELL_VALUE = /%~?[A-Za-z_]\w*%|%~?\d|\$\([^()]*\)|\$\{[^{}]*\}|\$(script:|env:)?[A-Za-z_]\w*/g;
const sentenceShape = (text) =>
  text.replace(/^==== /, "").replace(RERUN_VARIABLE, "{again}").replace(RERUN_PHRASE, "{again}").replace(SHELL_VALUE, "{value}").replace(/\s+/g, " ").trim();

/** Each message install-windows.cmd prints, as printed words: a run of consecutive echo lines joined with one space, cmd's
 * escape carets removed and the "Setup stopped: " it prints before every stop left out. An echo after an if on one line
 * (if defined X echo ...) is a message of its own. */
export function cmdMessages(text) {
  const messages = [];
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*echo (.*)$/i.exec(line);
    if (m) current = current === null ? m[1] : `${current} ${m[1]}`;
    else {
      if (current !== null) messages.push(current);
      current = null;
      const one = /^\s*if\b[^()]*?\becho (.*)$/i.exec(line);
      if (one) messages.push(one[1]);
    }
  }
  if (current !== null) messages.push(current);
  return messages.map((m) => m.replace(/\^(.)/g, "$1").replace(/^Setup stopped: /, "").replace(/\s+/g, " ").trim());
}

/** Each double-quoted string install-windows.ps1 holds, line by line, as printed words: its `r`n line breaks as one space. */
export function psMessages(text) {
  return text
    .split(/\r?\n/)
    .filter((line) => !/^\s*#/.test(line))
    .flatMap((line) => [...line.matchAll(/"((?:[^"`]|`.|"")*)"/g)].map((m) => m[1].replace(/(`r|`n)+/g, " ").replace(/""/g, '"').replace(/\s+/g, " ").trim()));
}

// The one sentence-parity rule (spec #320 decision 8): the winget step's sentences and the Node.js fallback's, in both Windows shells.
export const WINDOWS_SENTENCES = [...WINGET_STEP_SENTENCES, ...NODE_FALLBACK_SENTENCES];

/** The messages that start with `anchors` in each Windows shell (`texts`: shell -> text, for the shells in `shells`): each exactly
 * once, and the same printed words in every shell, the re-run phrase and the shown values each one placeholder. The one parity rule
 * for the winget step's sentences and the Node.js fallback's (a Mac shell joins it as a third reader). */
export function fallbackSentenceProblems(texts, shells = Object.keys(WINDOWS_SHELLS), anchors = WINDOWS_SENTENCES) {
  const problems = [];
  const read = { cmd: cmdMessages, ps: psMessages };
  for (const anchor of anchors) {
    const each = {};
    for (const shell of shells) {
      const hits = read[shell](texts[shell] ?? "").filter((m) => m.includes(anchor));
      if (hits.length !== 1) problems.push(`${WINDOWS_SHELLS[shell]}: has ${hits.length} messages with "${anchor}"; it needs exactly one, the same sentence as the other Windows route.`);
      else each[shell] = sentenceShape(hits[0]);
    }
    const shapes = [...new Set(Object.values(each))];
    if (Object.keys(each).length > 1 && shapes.length > 1) {
      problems.push(`The message with "${anchor}" differs between the Windows routes, as printed words: ${Object.entries(each).map(([shell, shape]) => `${JSON.stringify(shape)} (${WINDOWS_SHELLS[shell]})`).join(" against ")}. A Manager on either route reads the same sentence.`);
    }
  }
  return problems;
}

// ---- The Mac joins the sentence-parity rule (#368, spec #361 decision 9) ----

// What the Windows words become on the Mac, the one table this rule keeps ("Windows" -> "this Mac", "user folder" -> "home folder").
export const MAC_SUBSTITUTIONS = [["Windows", "this Mac"], ["user folder", "home folder"]];
// The Windows sentences (WINDOWS_SENTENCES) with a twin in the Mac installer's Node.js step: the same words after the table above, the
// re-run phrase and the shown values each one placeholder, and the floor as the number each shell's constant holds.
export const MAC_TWIN_SENTENCES = [
  "Setup is using the downloads list named by MORDECAI_DOWNLOADS",
  "Using Node.js",
  "This computer has Node.js",
  "Setup can download Node.js",
  "Downloading Node.js",
  "Checking the download against the checksum",
  "Unpacking Node.js into the setup folder",
  "is ready in the setup folder",
  "Couldn't download Node.js from nodejs.org. Check your internet connection",
  "The Node.js download didn't match the checksum",
  "Setup couldn't check the Node.js download",
  "Couldn't unpack Node.js into the setup folder",
  "Node.js was downloaded, but Windows wouldn't run it",
];
// The Windows sentences with no Mac twin, each for a reason the Mac doesn't have: winget, the certificate retry (the Mac's download
// has none: the stop names IT), a Windows without curl and tar. Every Windows sentence is in one list or the other, so a sentence added
// for Windows makes the next builder choose.
export const MAC_NO_TWIN_SENTENCES = [
  "If Windows asks for an administrator's name and password",
  "Windows couldn't install Git",
  "Mordecai can't be set up on this computer",
  "Windows couldn't install Node.js",
  "Windows can't install Node.js here",
  "Windows didn't accept the certificate for this download",
  "Couldn't download Node.js from nodejs.org. Windows didn't accept the certificate",
  "This version of Windows has no built-in curl and tar",
];
// The Mac-only sentences: each is in the Mac installer (at least once) and has no Windows twin to compare with. The Terminal lines for
// an unknown chip and for a bad pin, the line they share, the Git stops, and the question's lead and page paragraph.
export const MAC_ONLY_SENTENCES = [
  "Setup couldn't tell which Node.js build fits this computer",
  "Setup couldn't check which Node.js build to download",
  "If the download page's installer asks for an administrator's name and password",
  "Git won't run because Xcode's licence on this computer hasn't been accepted",
  "Git doesn't run on this computer, and Apple's tool for installing its command line tools said it couldn't",
  "Your Mac needs Apple's command line tools, which include Git",
  "Mordecai needs Node.js, version",
  "Or choose the download page, download the LTS version for Mac",
];
// The Mac installer's Node.js step: the functions whose sentences are compared, and the variables that hold a path (the home folder,
// the setup folder, the app folder), which no sentence of the step may print.
const MAC_NODE_FUNCTIONS = ["node_stop", "node_own", "fetch_pinned", "read_pin"];
const MAC_PATH_VARIABLES = /\$\{?(?:HOME|TOOLS|APP_DIR|MORDECAI_SETUP_DIR|MORDECAI_DOWNLOAD_DIR)\b|(?:^|[\s"'(])~\/|\/Users\//;
const FLOOR_VARIABLE = { cmd: /%NODE_FLOOR%/g, ps: /\$NodeFloor\b/g, mac: /\$\{NODE_FLOOR\}|\$NODE_FLOOR\b/g };
const FLOOR_CONSTANT = { cmd: /^\s*set\s+"?NODE_FLOOR=(\d+)"?\s*$/im, ps: /^\s*\$NodeFloor\s*=\s*(\d+)\s*$/m, mac: /^\s*(?:readonly\s+)?NODE_FLOOR=["']?(\d+)["']?\s*(?:#.*)?$/m };

/** The strings of bash code (double-quoted, as printed: `\"` and `\$` unescaped, a command substitution kept as written) with the
 * comments and single-quoted text left out. A string inside a command substitution is not one of them. */
export function bashStrings(code) {
  const strings = [];
  let i = 0;
  const single = () => {
    i++;
    while (i < code.length && code[i] !== "'") i++;
    i++;
  };
  const comment = () => {
    while (i < code.length && code[i] !== "\n") i++;
  };
  const string = () => {
    i++;
    let text = "";
    while (i < code.length && code[i] !== '"') {
      if (code[i] === "\\") {
        const next = code[i + 1];
        if (next === "\n") text += "";
        else text += /["$`\\]/.test(next ?? "") ? next : `\\${next ?? ""}`;
        i += 2;
      } else if (code[i] === "$" && code[i + 1] === "(") {
        const from = i;
        i += 2;
        let depth = 1;
        while (i < code.length && depth > 0) {
          if (code[i] === '"') string();
          else if (code[i] === "'") single();
          else if (code[i] === "#" && /\s/.test(code[i - 1] ?? " ")) comment();
          else {
            if (code[i] === "(") depth++;
            else if (code[i] === ")") depth--;
            i++;
          }
        }
        text += code.slice(from, i);
      } else text += code[i++];
    }
    i++;
    return text;
  };
  while (i < code.length) {
    const c = code[i];
    if (c === '"') strings.push(string());
    else if (c === "'") single();
    else if (c === "#" && /\s/.test(code[i - 1] ?? " ")) comment();
    else if (c === "\\") i += 2;
    else i++;
  }
  return strings;
}

/** The text of each bash function in `names` (found by installer-network.mjs's bashFunctionRanges, the one reader), joined; "" for one that isn't there. */
function bashFunctionBodies(text, names) {
  const lines = String(text).split(/\r?\n/);
  const found = [];
  for (const name of names) {
    const [range] = bashFunctionRanges(lines, name);
    if (range && range.end < lines.length) found.push(lines.slice(range.start + 1, range.end).join("\n"));
  }
  return found.join("\n");
}

/** The Mac installer's Node.js step sentences, as printed words: each string of the step's functions split at its blank lines, a line
 * break one space, and the three words fetch_pinned fills from the Node.js case ($what, $source, $checksum) written in. */
export function macNodeMessages(text) {
  const body = bashFunctionBodies(text, MAC_NODE_FUNCTIONS);
  const fetch = /\bnode\)[^\n]*?\bsource=(\S+)\s+checksum="([^"]*)"/.exec(body);
  const call = /\bfetch_pinned\s+node\s+\S+\s+\S+\s+"([^"]*)"/.exec(body);
  const filled = { what: call?.[1], source: fetch?.[1], checksum: fetch?.[2] };
  const messages = bashStrings(body.split("\n").filter((l) => !/^\s*#/.test(l)).join("\n"))
    .flatMap((s) => s.split(/\n[ \t]*\n/))
    .map((m) => m.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  return { messages: messages.map((m) => m.replace(/\$\{?(what|source|checksum)\}?/g, (all, name) => filled[name] ?? all)), unread: Object.entries(filled).filter(([, v]) => v === undefined).map(([k]) => k) };
}

/**
 * The Mac installer's Node.js step against its Windows twins (`texts`: cmd, ps and mac, each the file's text). Each twin sentence
 * (MAC_TWIN_SENTENCES) is in the Mac step exactly once and says the same printed words as each Windows shell after MAC_SUBSTITUTIONS,
 * with the re-run phrase and the shown values each one placeholder and the floor as each shell's constant. Every Windows sentence is in
 * the twin list or the no-twin list; each Mac-only sentence is still in the installer; and no sentence of the step names the home
 * folder, the setup folder's path or the app folder's path (the phrase "the setup folder" is allowed).
 */
export function macSentenceProblems(texts, lists = {}) {
  const twins = lists.twins ?? MAC_TWIN_SENTENCES;
  const noTwin = lists.noTwin ?? MAC_NO_TWIN_SENTENCES;
  const macOnly = lists.macOnly ?? MAC_ONLY_SENTENCES;
  const windows = lists.windows ?? WINDOWS_SENTENCES;
  const mac = MAC_INSTALLER;
  const problems = [];
  for (const anchor of windows) {
    const where = [twins, noTwin].filter((list) => list.includes(anchor)).length;
    if (where !== 1) problems.push(`The Windows sentence "${anchor}" is in ${where} of the Mac twin list and the no-twin list (tests/lint/installer.mjs); it is in exactly one, so each sentence added for Windows is a choice.`);
  }
  const floors = {};
  for (const shell of ["cmd", "ps", "mac"]) {
    const found = FLOOR_CONSTANT[shell].exec(texts[shell] ?? "");
    floors[shell] = found ? found[1] : "{floor}";
    if (!found) problems.push(`${shell === "mac" ? mac : WINDOWS_SHELLS[shell]}: names no Node.js floor constant, so its sentences' floor can't be compared.`);
  }
  const { messages, unread } = macNodeMessages(texts.mac ?? "");
  if (unread.length) problems.push(`${mac}: the Node.js fetch doesn't fill ${unread.map((n) => `$${n}`).join(", ")} where the sentence rule reads it (the node case of fetch_pinned and its call in node_own).`);
  const shape = (shell, message) => {
    let said = message.replace(FLOOR_VARIABLE[shell], floors[shell]);
    if (shell !== "mac") for (const [from, to] of MAC_SUBSTITUTIONS) said = said.replaceAll(from, to);
    return sentenceShape(said);
  };
  const windowsMessages = { cmd: cmdMessages(texts.cmd ?? ""), ps: psMessages(texts.ps ?? "") };
  const substituted = (anchor) => MAC_SUBSTITUTIONS.reduce((s, [from, to]) => s.replaceAll(from, to), anchor);
  for (const anchor of twins) {
    const macHits = messages.filter((m) => m.includes(substituted(anchor)));
    if (macHits.length !== 1) {
      problems.push(`${mac}: has ${macHits.length} Node.js step messages with "${substituted(anchor)}"; it needs exactly one, the Windows sentence "${anchor}" in the Mac's words.`);
      continue;
    }
    const ours = shape("mac", macHits[0]);
    const readings = new Map();
    for (const shell of ["cmd", "ps"]) {
      const hits = windowsMessages[shell].filter((m) => m.includes(anchor));
      if (hits.length !== 1) continue; // the Windows rule says so
      const theirs = shape(shell, hits[0]);
      if (theirs !== ours) readings.set(theirs, [...(readings.get(theirs) ?? []), WINDOWS_SHELLS[shell]]);
    }
    for (const [theirs, shells] of readings) {
      problems.push(`The Mac installer's message with "${substituted(anchor)}" differs from ${shells.join(" and ")}'s, as printed words after "Windows" becomes "this Mac" and "user folder" becomes "home folder": ${JSON.stringify(ours)} against ${JSON.stringify(theirs)}. A Manager on the Mac reads the Windows sentence.`);
    }
  }
  const code = codeLines(mac, texts.mac ?? "").map(({ line }) => line);
  for (const anchor of macOnly) {
    if (!code.some((line) => line.includes(anchor))) problems.push(`${mac}: no longer holds the Mac-only sentence "${anchor}" (the lint's list of them); take it off the list if it was removed on purpose.`);
  }
  for (const message of messages) {
    // The re-run phrase is the one wording that may show the Mordecai folder (#311's table); it is the placeholder here, as in the comparison.
    const said = message.replace(RERUN_VARIABLE, "{again}").replace(RERUN_PHRASE, "{again}");
    if (!said.startsWith("$(") && /\S+\s+\S+\s+\S+/.test(said) && MAC_PATH_VARIABLES.test(said)) problems.push(`${mac}: a Node.js step sentence names a folder's path (${JSON.stringify(message)}); no sentence shows the home folder, the setup folder's path or the app folder's path. "the setup folder" is the words for it.`);
  }
  return problems;
}

/** winget's went-in codes as each shell lists them (cmd: set "WINGET_WENT_IN=..."; PowerShell: $WingetWentIn = @(...)): one
 * definition each, the same codes in the same order. */
export function wentInListProblems(texts) {
  const read = {
    cmd: [...texts.cmd.matchAll(/^set "WINGET_WENT_IN=([^"]*)"\s*$/gm)].map((m) => m[1].trim().split(/\s+/)),
    ps: [...texts.ps.matchAll(/^\$WingetWentIn = @\(([^)]*)\)\s*$/gm)].map((m) => m[1].split(",").map((c) => c.trim())),
  };
  const problems = [];
  for (const shell of ["cmd", "ps"]) {
    if (read[shell].length !== 1) problems.push(`${WINGET_SHELLS[shell]}: defines winget's went-in codes ${read[shell].length} times; it needs exactly one list.`);
  }
  if (problems.length) return problems;
  const norm = (codes) => codes.map((c) => (/^0x[0-9a-f]{8}$/i.test(c) ? `0x${c.slice(2).toUpperCase()}` : `bad:${c}`)).join(" ");
  const [cmd, ps] = [norm(read.cmd[0]), norm(read.ps[0])];
  if (cmd.includes("bad:") || ps.includes("bad:")) problems.push(`winget's went-in codes must each be 0x and 8 hex digits: ${cmd} (install-windows.cmd), ${ps} (install-windows.ps1).`);
  else if (cmd !== ps) problems.push(`winget's went-in codes differ between the Windows routes: ${cmd} (install-windows.cmd) against ${ps} (install-windows.ps1).`);
  return problems;
}

/** install-windows.ps1's Install-Program rebuilds PATH from the computer's saved PATH (Update-Path) only after it read winget's
 * code ($LASTEXITCODE on the line right after winget) and only in the branch for a code that went in ($WingetWentIn); no other
 * code calls Update-Path. */
export function wingetCodeProblems(text) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => /^function Install-Program\b/.test(l));
  if (start < 0) return [`${WINGET_SHELLS.ps}: has no Install-Program, which asks winget for Git and Node.js.`];
  let end = lines.findIndex((l, i) => i > start && /^\}/.test(l));
  if (end < 0) end = lines.length;
  const problems = [];
  const at = (i) => `${WINGET_SHELLS.ps}:${i + 1}`;
  const winget = lines.findIndex((l, i) => i > start && i < end && /^\s*&\s*winget\b/.test(l));
  const read = winget >= 0 && winget + 1 < end && /\$LASTEXITCODE\b/.test(lines[winget + 1]) ? winget + 1 : -1;
  if (winget < 0) problems.push(`${WINGET_SHELLS.ps}: Install-Program runs no winget.`);
  else if (read < 0) problems.push(`${at(winget + 1)}: the line after winget doesn't read $LASTEXITCODE. Read winget's code there, before anything else runs.`);
  lines.forEach((line, i) => {
    if (!/\bUpdate-Path\b/.test(line) || /^function Update-Path\b/.test(line) || /^\s*#/.test(line)) return;
    if (i <= start || i >= end) problems.push(`${at(i)}: calls Update-Path outside Install-Program. PATH is rebuilt from the saved PATH only after winget's code went in.`);
    else if (read < 0 || i <= read) problems.push(`${at(i)}: calls Update-Path before winget's code is read. A code that didn't go in must not load the saved PATH.`);
    else if (!/^\s*if \([^{]*\$WingetWentIn\b[^{]*\)\s*\{[^}]*\bUpdate-Path\b/.test(line)) problems.push(`${at(i)}: calls Update-Path outside the branch for a code that went in (an if on $WingetWentIn, on the same line).`);
  });
  return problems;
}

// The 32-bit stop (#325): Node.js comes only for 64-bit Windows, so on 32-bit Windows setup stops before any winget request.
export const STOP_32BIT = WINGET_STEP_SENTENCES.find((s) => s.startsWith("Mordecai can't be set up"));
const GIT_STEP = { cmd: /^\s*echo ==== Checking for Git\s*$/i, ps: /^\s*Write-Step 'Checking for Git'/ };
const SHELL_COMMENT = { cmd: /^\s*(rem\b|::)/i, ps: /^\s*#/ };

/** The 32-bit check comes before the Git step in each Windows shell (`texts`: { cmd, ps }), and each reads the chip once
 * (PROCESSOR_ARCHITEW6432 when it is set, else PROCESSOR_ARCHITECTURE) before it. The check is the line that stops: on the
 * PowerShell route the line holding the stop sentence, in cmd every goto to the label that prints it. */
export function chipCheckProblems(texts) {
  const problems = [];
  for (const shell of ["cmd", "ps"]) {
    const rel = WINGET_SHELLS[shell];
    const lines = texts[shell].split(/\r?\n/);
    const code = (i) => !SHELL_COMMENT[shell].test(lines[i]);
    const git = lines.findIndex((l) => GIT_STEP[shell].test(l));
    if (git < 0) {
      problems.push(`${rel}: has no "Checking for Git" step.`);
      continue;
    }
    let checks = [];
    if (shell === "ps") checks = lines.flatMap((l, i) => (code(i) && l.includes(STOP_32BIT) ? [i] : []));
    else {
      const label = lines.findIndex((l) => /^\s*echo /i.test(l) && l.includes(STOP_32BIT));
      let at = label;
      while (at > 0 && !/^:\w/.test(lines[at])) at--;
      const name = at >= 0 && /^:(\w+)/.exec(lines[at])?.[1];
      if (name) checks = lines.flatMap((l, i) => (code(i) && new RegExp(`\\bgoto\\s+:?${name}\\b`, "i").test(l) ? [i] : []));
    }
    if (!checks.length) {
      problems.push(`${rel}: has no 32-bit check before the Git step. On 32-bit Windows setup stops with "${STOP_32BIT}: ..." before any winget request.`);
      continue;
    }
    for (const i of checks.filter((i) => i > git)) problems.push(`${rel}:${i + 1}: the 32-bit check comes after the Git step (line ${git + 1}); it comes before it, so 32-bit Windows asks winget for nothing.`);
    const reads = lines.flatMap((l, i) => (code(i) && /PROCESSOR_ARCHITEW6432/.test(l) ? [i] : []));
    if (reads.length !== 1 || reads[0] > Math.min(...checks)) problems.push(`${rel}: reads PROCESSOR_ARCHITEW6432 ${reads.length} time(s)${reads.length === 1 ? ", after the 32-bit check" : ""}; it reads the chip once, before the check (PROCESSOR_ARCHITEW6432 when it is set, else PROCESSOR_ARCHITECTURE).`);
  }
  return problems;
}

// ---- The fifteenth rule: where an older getter reads on in this one ----

// The release zip's Get-Mordecai.cmd has CRLF line ends (.gitattributes: *.cmd text eol=crlf, which git archive applies), so every
// byte below counts that text.
const crlf = (text) => text.replace(/\r?\n/g, "\r\n");

// Where each released getter that runs where it was double-clicked reads on in this release's Get-Mordecai.cmd: the byte just past
// its own update copy (its robocopy line with /XD). The old texts stay out of the repository (1.8.0's starts PowerShell with a
// download-and-run line that Microsoft Defender flags); the lint checks the table against the release tags where they are present.
export const RELEASED_GETTER_RESUMES = [
  { releases: "1.8.0 to 1.13.0", at: 4149 },
  { releases: "1.13.1", at: 4179 },
  { releases: "1.13.2", at: 4508 },
  { releases: "1.13.3 to 1.15.2", at: 4582 },
];

// A getter that starts a copy of itself in the temporary folder before anything else, as Uninstall-Mordecai.cmd does.
const RELAUNCH = /^copy \/y "%~f0" "%(\w+)%" >nul 2>&1 && "%\1%" \/from-temp$/i;

/** The byte just past a getter's update copy (its robocopy line with /XD) in its CRLF text, where cmd reads on after it; -1 if none. */
export function updateCopyEnd(text) {
  let at = 0;
  for (const line of crlf(text).split("\n")) {
    at += line.length + 1;
    if (/^robocopy .*\/XD /i.test(line)) return at;
  }
  return -1;
}

/**
 * What keeps a Get-Mordecai.cmd text (`text`) from carrying on the released getters that land in it (`resumes`, as
 * RELEASED_GETTER_RESUMES): it must start its temporary copy before its first copy step, and each byte must fall in its one block of
 * colon-only lines, which a plain goto keeps the getter itself out of and which ends in "goto copied_by_older_getter", the label on
 * the line after its update copy.
 */
export function olderGetterProblems(text, resumes, rel = "Get-Mordecai.cmd") {
  const lines = crlf(text).split("\r\n");
  const problems = [];
  const relaunch = lines.findIndex((line) => RELAUNCH.test(line));
  const firstCopy = lines.findIndex((line) => /^robocopy\b/i.test(line));
  if (relaunch < 0 || (firstCopy >= 0 && firstCopy < relaunch)) {
    problems.push(`${rel}: it must start a copy of itself in the temporary folder (copy /y "%~f0" ... /from-temp, as Uninstall-Mordecai.cmd does) before its first copy step, so its own update never rewrites the file it runs.`);
  }
  const copy = lines.findIndex((line) => /^robocopy .*\/XD /i.test(line));
  if (copy < 0 || lines[copy + 1] !== ":copied_by_older_getter") {
    problems.push(`${rel}: the label :copied_by_older_getter must be the line right after the update copy (the robocopy line with /XD), where an older getter's own copy step ended.`);
  }
  const landing = colonLandingProblems(lines, resumes, rel, {
    lands: "released getters",
    table: "RELEASED_GETTER_RESUMES",
    older: "an older getter",
    reads: (releases, byte) => `release ${releases}'s getter, double-clicked in the app folder, reads on at byte ${byte} of this file once its copy step has put this file over it`,
  });
  problems.push(...landing.problems);
  if (landing.after && landing.after[0] !== "goto copied_by_older_getter") {
    problems.push(`${rel}: the first command after the colons must be "goto copied_by_older_getter", which carries an older getter on from its own copy step.`);
  }
  return problems;
}

/**
 * What the fifteenth and twenty-second rules both ask of a batch text that released copies of itself read on in once it is written
 * over them (`lines`, its CRLF lines; `resumes`, as RELEASED_GETTER_RESUMES): exactly one block of colon-only lines, a plain goto on
 * the line before it, and every resume byte inside it. `lands` and `table` name who lands there and the table that lists them,
 * `older` the one a goto keeps out, and `reads(releases, byte)` says how one reads on. Returns the problems and the commands after
 * the block (the lines that are not blank or a batch comment), or after: null when there is not exactly one block.
 */
function colonLandingProblems(lines, resumes, rel, { lands, table, older, reads }) {
  const starts = [];
  let at = 0;
  for (const line of lines) {
    starts.push(at);
    at += line.length + 2;
  }
  const blocks = [];
  lines.forEach((line, i) => {
    if (!/^:+$/.test(line)) return;
    if (blocks.length && blocks.at(-1)[1] === i - 1) blocks.at(-1)[1] = i;
    else blocks.push([i, i]);
  });
  if (blocks.length !== 1) {
    return { problems: [`${rel}: has ${blocks.length} blocks of lines made only of colons; it needs exactly one, where the ${lands} land (${table} in tests/lint/installer.mjs).`], after: null };
  }
  const problems = [];
  const [first, last] = blocks[0];
  const from = starts[first];
  const to = starts[last + 1];
  if (!/^goto \w+$/i.test(lines[first - 1] ?? "")) {
    problems.push(`${rel}:${first}: the line before the colons must be a plain goto, so that only ${older} that lands in them runs what follows them.`);
  }
  for (const { releases, at: byte } of resumes) {
    if (byte >= from && byte < to) continue;
    const n = starts.findLastIndex((start) => start <= byte) + 1;
    const fix = byte < from ? `The lines above the colons grew: shorten them by at least ${from - byte} byte(s).` : `Add at least ${byte - to + 1} colon(s) to them.`;
    problems.push(`${rel}:${n}: ${reads(releases, byte)}, which is not in the lines of colons (bytes ${from} to ${to - 1}). ${fix}`);
  }
  const after = lines.slice(last + 1).filter((line) => line.trim() !== "" && !isCommentLine(".cmd", line));
  return { problems, after };
}

/** A repository file (`rel`) as each release tag (v*) has it, as { tag, text } (latin1, so every byte stays one character); none without tags. */
function filesAtTags(rel) {
  const tags = spawnSync("git", ["-C", APP, "tag", "--list", "v*"], { encoding: "utf8" });
  const names = tags.status === 0 ? tags.stdout.split(/\r?\n/).filter(Boolean) : [];
  if (!names.length) return [];
  const read = spawnSync("git", ["-C", APP, "cat-file", "--batch"], { input: names.map((tag) => `${tag}:${rel}\n`).join(""), maxBuffer: 1 << 26 });
  if (read.status !== 0) return [];
  const out = read.stdout;
  const found = [];
  let i = 0;
  for (const tag of names) {
    const end = out.indexOf(10, i);
    const size = /^\S+ blob (\d+)$/.exec(out.subarray(i, end).toString())?.[1];
    i = end + 1;
    if (size === undefined) continue;
    found.push({ tag, text: out.subarray(i, i + Number(size)).toString("latin1") });
    i += Number(size) + 1;
  }
  return found;
}

/** The update-copy byte of each release tag's Get-Mordecai.cmd that runs where it was double-clicked, as { tag, at }; none without tags. */
function releasedGetterResumesFromTags() {
  const found = [];
  for (const { tag, text } of filesAtTags("Get-Mordecai.cmd")) {
    const at = updateCopyEnd(text);
    if (at >= 0 && !crlf(text).split("\r\n").some((line) => RELAUNCH.test(line))) found.push({ tag, at });
  }
  return found;
}

// ---- The Update icon a release wrote ----

// The two Windows installers that write the setup folder's Update Mordecai.cmd, each at its "Setting up updates" step.
export const UPDATE_ICON_WRITERS = { ps: "scripts/install/install-windows.ps1", node: "scripts/install/install-windows.mjs" };

/** A file as a git revision has it (latin1, so every byte stays one character); null if the revision or file isn't there. */
function gitShow(rev, rel) {
  // None of the run's GIT_ variables: a gate run from the Git hook (or the #400 guard's decoy) sets GIT_DIR, and this reads this repository's own history.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
  const read = spawnSync("git", ["-C", APP, "show", `${rev}:${rel}`], { maxBuffer: 1 << 26, env });
  return read.status === 0 ? read.stdout.toString("latin1") : null;
}

/**
 * Reads the string literals of a list from `source` at `at` up to the bracket `close`: PowerShell's 'single' ('' for ') and
 * ("double") with "" for " and $Repo/$Branch put in from `vars`; JavaScript's "..." and '...' with backslash escapes. Null for
 * anything else, so a writer the extractor can't read gives no icon rather than a wrong one.
 */
function listStrings(source, at, close, vars) {
  const items = [];
  const js = { n: "\n", r: "\r", t: "\t" };
  let i = at;
  while (i < source.length) {
    const c = source[i];
    if (/[\s,]/.test(c)) i++;
    else if (c === close) return items;
    else if (vars && c === "'") {
      const end = /'(?:[^']|'')*'/y;
      end.lastIndex = i;
      const m = end.exec(source);
      if (!m) return null;
      items.push(m[0].slice(1, -1).replaceAll("''", "'"));
      i = end.lastIndex;
    } else if (vars && c === "(" && source[i + 1] === '"') {
      const end = /\("((?:[^"]|"")*)"\)/y;
      end.lastIndex = i;
      const m = end.exec(source);
      if (!m) return null;
      items.push(m[1].replaceAll('""', '"').replace(/\$(\w+)/g, (whole, name) => vars[name] ?? whole));
      i = end.lastIndex;
    } else if (!vars && (c === '"' || c === "'")) {
      let text = "";
      for (i++; i < source.length && source[i] !== c; i++) text += source[i] === "\\" ? (js[source[++i]] ?? source[i]) : source[i];
      if (i >= source.length) return null;
      items.push(text);
      i++;
    } else return null;
  }
  return null;
}

/**
 * The Update Mordecai.cmd text (CRLF) a Windows installer's source (`route` ps: install-windows.ps1, node: install-windows.mjs)
 * writes into the setup folder, with its default repository and branch (only a tester sets others); null if it writes none.
 */
export function updateIconText(source, route) {
  if (route === "ps") {
    const at = source.indexOf("$updater = Join-Path $Tools 'Update Mordecai.cmd'");
    const list = at < 0 ? -1 : source.indexOf("$lines = @(", at);
    if (list < 0) return null;
    const fallback = (name) => new RegExp(`^\\$${name} = if .*\\belse \\{ '([^']*)' \\}`, "m").exec(source)?.[1];
    const lines = listStrings(source, list + "$lines = @(".length, ")", { Repo: fallback("Repo"), Branch: fallback("Branch") });
    return lines ? `${lines.join("\r\n")}\r\n` : null;
  }
  if (route === "node") {
    const at = source.indexOf("const updater = [");
    if (at < 0) return null;
    const lines = listStrings(source, at + "const updater = [".length, "]", null);
    return lines ? lines.join("\r\n") : null;
  }
  throw new Error(`Unknown route '${route}' (ps or node).`);
}

/**
 * Writes the icon text `source` (a Windows installer's text) writes for `route` to `out`, CRLF, byte for byte. Refuses a text
 * that starts PowerShell (1.8.0 to 1.13.0's pop-up icon downloads a script and runs it, which Microsoft Defender flags), and a
 * source with no icon: returns why, and writes nothing.
 */
export function writeUpdateIcon(source, route, out) {
  const text = source === null ? null : updateIconText(source, route);
  if (text === null) return `no Update icon in the ${route} installer`;
  if (text.split("\r\n").some((line) => STARTS_POWERSHELL.test(line))) return "the icon text starts PowerShell, so it is never written to disk";
  fs.writeFileSync(out, text, "latin1");
  return null;
}

// ---- The twenty-second rule: older Update icons land in the colons ----

// Where each released Windows Update icon reads on in this release's icon once the update it started has written this text over it:
// the byte just past its hand-off line (the PowerShell line or the call of its getter copy), the default repository and branch, CRLF.
// The old texts stay out of the repository; the lint checks the table against the release tags where they are present. An icon whose
// hand-off is one parenthesised line (from the release with this rule on) never reads its file again, so no later release joins it.
export const RELEASED_ICON_RESUMES = [
  { releases: "1.8.0 to 1.13.0 (the pop-up route)", at: 404 },
  { releases: "1.13.1 (the pop-up route), 1.8.0 to 1.13.1 (the route without PowerShell)", at: 486 },
  { releases: "1.13.2 and later (both routes)", at: 603 },
];

// The lines an older icon reads after the colons: one that set no getter copy (1.8.0 to 1.13.0's pop-up icon) ends with a blank line
// and "Press any key", as its own text did; one that did deletes the copy (only a file whose name holds mordecai-update-) and stops.
// The first must end the run before the second is read: cmd turns %RUN:...% on an unset RUN into a syntax error.
export const ICON_LANDING = ["if not defined RUN (echo. & pause & exit /b)", 'if not "%RUN:mordecai-update-=%"=="%RUN%" del "%RUN%" 2>nul', "exit /b"];

// A line of a batch file that runs another one (call, cmd /c, start /wait); call :label stays in the file.
const RUNS_BATCH = /(?:^|[\s(&|])(?:call\s+(?!:)|cmd(?:\.exe)?\s+\/c\b|start\b[^&|]*\s\/wait\b)/i;
// The hand-off a rewrite can't touch: one parenthesised line that ends the run, which cmd reads whole before it runs any of it.
const HANDS_OFF_WHOLE = /^\(.*\bexit \/b\)$/i;

/** The byte just past an Update icon's hand-off line (the first line that starts PowerShell or runs a batch file) in its CRLF text, and that line; null if none. */
export function iconHandOff(text) {
  let at = 0;
  for (const line of crlf(text).split("\r\n")) {
    at += line.length + 2;
    if (/^\s*rem\b/i.test(line) || /^\s*::/.test(line)) continue;
    if (STARTS_POWERSHELL.test(line) || RUNS_BATCH.test(line)) return { at, line };
  }
  return null;
}

/**
 * What keeps a Windows Update icon text (`text`) from ending the released icons that read on in it (`resumes`, as
 * RELEASED_ICON_RESUMES) or from surviving a later rewrite of itself: it names no PowerShell; it has exactly one block of colon-only
 * lines, a plain goto just before it, and after it the landing lines (ICON_LANDING); every byte falls in that block; and every line that
 * runs another batch file is one parenthesised line ending in "exit /b)".
 */
export function updateIconProblems(text, resumes, rel = "the Update icon") {
  const lines = crlf(text).split("\r\n");
  const problems = [];
  lines.forEach((line, i) => {
    if (STARTS_POWERSHELL.test(line)) problems.push(`${rel}:${i + 1}: names PowerShell; the Update icon runs the getter copy, which picks the route itself, so the icon works where PowerShell is blocked.`);
    if (isCommentLine(".cmd", line) || !RUNS_BATCH.test(line) || HANDS_OFF_WHOLE.test(line.trim())) return;
    problems.push(`${rel}:${i + 1}: runs another batch file on a line of its own (${line.trim()}). The update writes this icon again while it runs, and cmd reads on in it at its old byte count: write it as one parenthesised line that ends the run, such as (call "%RUN%" & del "%RUN%" 2>nul & exit /b).`);
  });
  const landing = colonLandingProblems(lines, resumes, rel, {
    lands: "released Update icons",
    table: "RELEASED_ICON_RESUMES",
    older: "an older icon",
    reads: (releases, byte) => `the Update icon from release ${releases} reads on at byte ${byte} of this text once its update has written this text over it`,
  });
  problems.push(...landing.problems);
  if (landing.after && landing.after.slice(0, ICON_LANDING.length).join("\n") !== ICON_LANDING.join("\n")) {
    problems.push(`${rel}: the lines after the colons must be ${ICON_LANDING.map((l) => JSON.stringify(l)).join(", ")}, which end an older icon the way its own text ended.`);
  }
  return problems;
}

/** Where the two Windows installers' Update icon texts differ (`texts`: { ps, node }), as a problem; none when they are the same. */
export function iconParityProblems(texts) {
  const [a, b] = [texts.ps, texts.node];
  if (a === null || b === null) return [`The Update icon: ${a === null ? UPDATE_ICON_WRITERS.ps : UPDATE_ICON_WRITERS.node} writes none the lint can read (updateIconText).`];
  if (a === b) return [];
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return [`The Update icon: ${UPDATE_ICON_WRITERS.ps} and ${UPDATE_ICON_WRITERS.node} write different texts, first at byte ${i} (${JSON.stringify(a.slice(i, i + 20))} and ${JSON.stringify(b.slice(i, i + 20))}); both routes must write the same icon, byte for byte.`];
}

// ---- The getter stop rule: the recorded app folder is gone (#345, spec #344) ----

// Get-Mordecai.cmd, the Mac getter and the Update icon both Windows installers write each stop with the same three lines when the folder
// setup recorded is gone, before downloading anything (the rule and the words stay in the shells: Node.js may not exist yet). The icon
// texts are read with updateIconText, as UPDATE_ICON_WRITERS names them.
export const GETTER_STOP_FILES = { cmd: "Get-Mordecai.cmd", mac: "scripts/install/get-mordecai.sh" };
const GETTER_STOP_START = "Setup stopped: Mordecai isn't in ";
// The Update icon's own stop when the folder is there but its Get-Mordecai.cmd can't be copied: one line, never the folder-gone words.
const ICON_START_STOP = "Setup stopped: couldn't start the update from ";

/**
 * The stop lines a shell's text writes, from the line that starts with `start` (after echo), `count` lines long: each without its
 * echo, its quotes (bash) and the folder token (%NAME%, $NAME, ${NAME}) written as <folder>. Null when the text has no such line, or
 * holds it more than once.
 */
export function stopLines(text, start, count) {
  const said = (line) => {
    let s = line.trim().replace(/^echo\s+/, "");
    if (/^".*"$/.test(s)) s = s.slice(1, -1).replace(/\\(["$\\`])/g, "$1");
    return s.replace(/%\w+%|\$\{\w+\}|\$\w+/g, "<folder>");
  };
  const lines = text.split(/\r?\n/);
  const at = lines.map((line, i) => (said(line).startsWith(start) ? i : -1)).filter((i) => i >= 0);
  if (at.length !== 1) return null;
  return lines.slice(at[0], at[0] + count).map(said);
}

/**
 * Where the getter stop's three lines differ between the shells that write them (`texts`: { <shell>: text }, the first the one the others
 * are held to): a shell that writes none, or writes it twice, or one whose lines differ from the first's, word for word.
 */
export function getterStopProblems(texts) {
  const problems = [];
  const read = Object.fromEntries(Object.entries(texts).map(([shell, text]) => [shell, text === null ? null : stopLines(text, GETTER_STOP_START, 3)]));
  const [first, ...rest] = Object.keys(read);
  for (const [shell, lines] of Object.entries(read)) {
    if (lines === null) problems.push(`The getter stop: ${shell} writes no line that starts "${GETTER_STOP_START}" (or writes it more than once); every getter and both Update icons stop with the same three lines when the recorded app folder is gone (#345).`);
  }
  if (read[first] === null) return problems;
  for (const shell of rest) {
    const lines = read[shell];
    if (lines === null) continue;
    const n = lines.findIndex((line, i) => line !== read[first][i]);
    if (n >= 0) problems.push(`The getter stop: line ${n + 1} of ${shell}'s three lines differs from ${first}'s (${JSON.stringify(lines[n])}, not ${JSON.stringify(read[first][n])}); they are the same words, byte for byte, the folder aside.`);
  }
  return problems;
}

/** Where the Update icon's one-line stop (the folder there, the update can't start) differs between the two Windows installers' icons. */
export function iconStartStopProblems(texts) {
  const read = Object.fromEntries(Object.entries(texts).map(([route, text]) => [route, text === null ? null : stopLines(text, ICON_START_STOP, 1)]));
  const missing = Object.keys(read).filter((route) => read[route] === null);
  if (missing.length) return missing.map((route) => `The Update icon (${route}) writes no line that starts "${ICON_START_STOP}" (or writes it more than once): when its copy of Get-Mordecai.cmd fails it says so in that one line (#345).`);
  const [a, b] = Object.keys(read);
  return read[a][0] === read[b][0] ? [] : [`The Update icon's one-line stop differs between ${a} and ${b} (${JSON.stringify(read[a][0])} and ${JSON.stringify(read[b][0])}).`];
}

// ---- The uninstallers' "What stays" sentence (#349, #351, spec #344): the same words in Uninstall-Mordecai.cmd and the Mac uninstaller ----

export const STAYS_FILES = { cmd: "Uninstall-Mordecai.cmd", mac: "scripts/install/uninstall-mac.sh" };
const STAYS_START = "Mordecai also stays published in Microsoft 365";

/** The "What stays" sentence a shell's text says: from STAYS_START to the end of its quoted text, once; null when it says none or more than one. */
export function staysSentence(text) {
  const found = String(text ?? "").split(/\r?\n/).flatMap((line) => {
    const at = line.indexOf(STAYS_START);
    if (at < 0 || /^\s*(rem\b|#|::)/i.test(line)) return [];
    const end = line.indexOf('"', at);
    return [end < 0 ? line.slice(at).trimEnd() : line.slice(at, end)];
  });
  return found.length === 1 ? found[0] : null;
}

/** Where the uninstallers' "What stays" sentences differ (`texts`: { <file>: text }, the first the one the others are held to). */
export function staysSentenceProblems(texts) {
  const read = Object.fromEntries(Object.entries(texts).map(([file, text]) => [file, staysSentence(text)]));
  const problems = Object.keys(read).filter((file) => read[file] === null).map((file) => `${file}: says no sentence that starts "${STAYS_START}" (or says it more than once); both uninstallers say the same "What stays" sentence (#351).`);
  const [first, ...rest] = Object.keys(read);
  if (read[first] === null) return problems;
  for (const file of rest) {
    if (read[file] !== null && read[file] !== read[first]) problems.push(`${file}: its "What stays" sentence (${JSON.stringify(read[file])}) isn't ${first}'s (${JSON.stringify(read[first])}); both uninstallers say the same words, byte for byte (#351).`);
  }
  return problems;
}

/** The hand-off byte of each release tag's Update icon, per route, whose hand-off is not yet one parenthesised line, as { tag, route, at }; none without tags. */
function releasedIconResumesFromTags() {
  const found = [];
  for (const route of ["ps", "node"]) {
    for (const { tag, text: source } of filesAtTags(UPDATE_ICON_WRITERS[route])) {
      const hand = iconHandOff(updateIconText(source, route) ?? "");
      if (hand && !HANDS_OFF_WHOLE.test(hand.line.trim())) found.push({ tag, route, at: hand.at });
    }
  }
  return found;
}

// ---- The guide reader and the sixteenth rule: INSTALL.md ----
const GUIDE_REL = "INSTALL.md";
const GUIDE_TROUBLE = "If something goes wrong";

// Splits a table line into its cells: the pipe inside backticks or written \| is text, not a cell edge.
function tableCells(line) {
  const cells = [];
  let cell = "";
  let code = false;
  const body = line.trim().replace(/^\|/, "").replace(/\|$/, (m, at, all) => (all[at - 1] === "\\" ? m : ""));
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === "\\" && body[i + 1] === "|") { cell += "|"; i++; continue; }
    if (ch === "`") code = !code;
    if (ch === "|" && !code) { cells.push(cell.trim()); cell = ""; continue; }
    cell += ch;
  }
  cells.push(cell.trim());
  return cells;
}

// The one reader of INSTALL.md. Returns { text, blocks, items, rows }: the file's text; its blocks (the chunks between blank lines, with
// the line each starts on); its items (the blocks split at each list item and table row: a list item with its continuation lines, a table row, or a paragraph; each { text, line }
// with the item's own line); and the rows of the "If something goes wrong" table, each { first, whole, line } (the first cell and
// the whole row's text). Every check of the guide reads through this: write no second reader.
export function readGuide(text = fs.readFileSync(path.join(APP, GUIDE_REL), "utf8")) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks = [];
  let start = -1;
  const flush = (end) => {
    if (start >= 0) blocks.push({ text: lines.slice(start, end).join("\n").trim(), line: start + 1 });
    start = -1;
  };
  lines.forEach((line, at) => {
    if (line.trim() === "") flush(at);
    else if (start < 0) start = at;
  });
  flush(lines.length);
  const items = [];
  for (const block of blocks) {
    let at = 0;
    for (const piece of block.text.split(/\n(?=\s*(?:[-*]\s|\d+\.\s|\|))/)) {
      items.push({ text: piece, line: block.line + block.text.slice(0, at).split("\n").length - 1 });
      at += piece.length + 1;
    }
  }
  const rows = [];
  let inSection = false;
  let header = 0;
  lines.forEach((line, at) => {
    if (/^##\s/.test(line)) { inSection = line.replace(/^##\s+/, "").trim() === GUIDE_TROUBLE; header = 0; return; }
    if (!inSection || !line.trim().startsWith("|")) return;
    if (header++ < 2) return; // the column names and the |---| line
    const cells = tableCells(line);
    rows.push({ first: cells[0], whole: cells.join(" | "), line: at + 1 });
  });
  return { text, blocks, items, rows };
}

// The words a row or paragraph opens with, without the quotes, backticks and bold marks that dress them.
const plainStart = (s) => s.replace(/^[\s"'`*_>(]+/, "").toLowerCase();

// The one row helper for the guide's checks. The predicate is one of:
//   { opens: words }       the rows whose first cell opens with the words
//   { contains: phrase }   the rows whose whole text holds the phrase
//   { paragraphStart: heading } the blocks that start with the heading constant (a bold lead counts), for "does the heading start a paragraph"
// Each returns the matches (rows, or blocks).
export function findGuideRow(guide, predicate) {
  if ("opens" in predicate) return guide.rows.filter((row) => plainStart(row.first).startsWith(plainStart(predicate.opens)));
  if ("contains" in predicate) return guide.rows.filter((row) => row.whole.includes(predicate.contains));
  if ("paragraphStart" in predicate) return guide.blocks.filter((block) => plainStart(block.text).startsWith(plainStart(predicate.paragraphStart)));
  throw new Error("findGuideRow: the predicate must have opens, contains or paragraphStart");
}

// ---- The proxy guide check (#377, #378): a row for each of the stops' proxy and script sentences, and the IT paragraph ----
// The rows open with the sentence's first sentence, as the stops say it (setup-check.mjs proxySentence and scriptSentence), and say
// whose move it is; the paragraph under "Before you start" holds every clause the spec lists. Later tickets check only their clause.
export const PROXY_GUIDE_HEAD = "For your IT admin: networks that need a proxy.";
const leadOf = (sentence) => sentence.slice(0, sentence.indexOf(". "));
export const PROXY_GUIDE_ROWS = [leadOf(proxySentence("", "")), leadOf(scriptSentence(""))];
// The getter's rows (#380): its stop line, then the first sentence of its proxy, script or connection words (GETTER_PROXY_WORDS), as
// the row for its certificate stop opens. They share the script sentence's lead, so the rows above leave them out.
export const GETTER_GUIDE_STOP = `"${GETTER_PROXY_WORDS.stopped}" then "`;
export const GETTER_GUIDE_ROWS = [GETTER_PROXY_WORDS.proxy, GETTER_PROXY_WORDS.script, GETTER_PROXY_WORDS.connection].map((s) => `${GETTER_GUIDE_STOP}${s.slice(0, s.indexOf("."))}"`);
// The Mac Update icon's rows (#383): "On a Mac:", its stop's first sentence, then the first sentence of its proxy or script paragraph
// (UPDATE_ICON_WORDS). Its connection stop is today's words and keeps no row of its own.
export const MAC_ICON_GUIDE_STOP = `On a Mac: "${UPDATE_ICON_WORDS.first}" then "`;
export const MAC_ICON_GUIDE_ROWS = [UPDATE_ICON_WORDS.proxy, UPDATE_ICON_WORDS.script].map((s) => `${MAC_ICON_GUIDE_STOP}${s.slice(0, s.indexOf("."))}"`);
export const PROXY_GUIDE_CLAUSES = [
  "connects the way it always has first",
  "after a connection fails",
  "per-user proxy in Windows' internet settings",
  "on a Mac, the network settings",
  "try once more through it",
  "For the rest of that run",
  "curl's `-x` option",
  "`HTTPS_PROXY`, `HTTP_PROXY`, `NO_PROXY` and `NODE_USE_ENV_PROXY`",
  "loopback",
  "list of addresses to leave out of the proxy",
  "Nothing is saved and no setting changes",
  "can't read a proxy script or automatic detection",
  "can't sign in to a proxy",
  "a proxy that policy sets for the whole computer or the WinHTTP proxy",
  "set `HTTPS_PROXY` for the Manager's account",
  "without a sign-in",
  "Put only the proxy's address in HTTPS_PROXY, never a user name or password.",
];
// ---- The Mac's Terminal line on a network it can't download through (#379): one row, two halves ----
// The row's first cell opens with TERMINAL_LINE_ROW. Its first-install half sends the Manager to Mordecai.zip in the browser and
// Install-Mordecai.command; its update half is a link to "Without the icon" under Updating, never a copy of its steps (a freshly
// unzipped folder run on its own becomes a second copy). #315 reuses this row and adds none.
export const TERMINAL_LINE_ROW = 'On a Mac: the Terminal line stops with "Setup stopped: couldn\'t download Mordecai\'s setup program"';
// #316: the row names the hosts a Mac needs (the first address is the raw host alone; the second, a release download on github.com, redirects
// to the release-asset host) and says what a Mac that installed through the second address does to update. It never says the host count
// went down: the second address swaps one host for another.
export const MAC_HOSTS_SENTENCE = "The line asks `raw.githubusercontent.com` first and, only when that gives no script, a release download on `github.com`; this Mac needs `github.com`, `release-assets.githubusercontent.com` and `codeload.github.com` for the downloads, and `raw.githubusercontent.com` for the first address only.";
export const MAC_SECOND_UPDATE_SENTENCE = "A Mac that installed through the second address updates by pasting the Terminal line again, until the **Update Mordecai** icon tries the second address too.";
export const TERMINAL_LINE_HALVES = [
  "[Mordecai.zip](https://github.com/parthalon025/mordecai/releases/latest/download/Mordecai.zip)",
  "`Install-Mordecai.command`",
  "**Without the icon** in [Updating to a newer version](#updating-to-a-newer-version)",
];
export function terminalLineGuideProblems(guide) {
  const rows = guide.rows.filter((row) => row.first.includes(TERMINAL_LINE_ROW));
  if (rows.length !== 1) return [`${GUIDE_REL}: "${GUIDE_TROUBLE}" has ${rows.length} rows whose first cell holds "${TERMINAL_LINE_ROW}", expected one (#379).`];
  const [row] = rows;
  const problems = TERMINAL_LINE_HALVES.filter((half) => !row.whole.includes(half)).map((half) => `${GUIDE_REL}:${row.line}: the Terminal line's row doesn't say ${half}.`);
  // #315: the row holds the stop's own words (its first cell opens with them), the proxy clause, and whose move it is (the Manager's first, else IT's).
  if (!row.first.includes(MAC_STOP_LEADS.install)) problems.push(`${GUIDE_REL}:${row.line}: the Terminal line's row doesn't open with the stop's words "${MAC_STOP_LEADS.install}".`);
  for (const clause of MAC_STOP_CLAUSES) if (!row.whole.includes(clause)) problems.push(`${GUIDE_REL}:${row.line}: the Terminal line's row doesn't say "${clause}".`);
  if (!row.whole.includes("Yours first") || !/\bIT admin/.test(row.whole)) problems.push(`${GUIDE_REL}:${row.line}: the Terminal line's row doesn't say whose move it is ("Yours first", then your IT admin's).`);
  if (/copy everything into your app folder/i.test(row.whole)) problems.push(`${GUIDE_REL}:${row.line}: the Terminal line's row copies the steps of "Without the icon": link to them instead.`);
  if (/\bteam\b/i.test(row.whole)) problems.push(`${GUIDE_REL}:${row.line}: the Terminal line's row says "team": the guide says "Manager".`);
  for (const [name, sentence] of [["the hosts", MAC_HOSTS_SENTENCE], ["a Mac that installed through the second address", MAC_SECOND_UPDATE_SENTENCE]]) {
    if (!squash(row.whole).includes(squash(sentence))) problems.push(`${GUIDE_REL}:${row.line}: the Terminal line's row doesn't say ${name}: "${sentence}"`);
  }
  if (/\b(?:fewer|less|one fewer)\b[^.|]{0,40}\bhosts?\b|\bhosts?\b[^.|]{0,40}\b(?:fewer|reduced|went down)\b/i.test(row.whole)) problems.push(`${GUIDE_REL}:${row.line}: the Terminal line's row says the host count went down: the second address swaps one host for another.`);
  return problems;
}

// ---- The Mac's pasted lines (#315): every published copy is the setup Module's generator's text ----
// scripts/install/setup-check.mjs macLine({ repo, kind }) writes the three lines (install, gestalt, uninstall); the guide (all three, the
// install line first, each after a sentence that says what its stop looks like), the README, and the header comments of the Mac getter and
// uninstaller hold copies, and the release notes get theirs from the release workflow's call to `mac-line`, printed as a `%s` argument.
export const MAC_LINE_REPO = "parthalon025/mordecai";
export const MAC_LINE_PLACES = {
  guide: { rel: GUIDE_REL, kinds: ["install", "gestalt", "uninstall"] },
  readme: { rel: "README.md", kinds: ["install"] },
  getter: { rel: "scripts/install/get-mordecai.sh", kinds: ["install"] },
  uninstaller: { rel: "scripts/install/uninstall-mac.sh", kinds: ["uninstall"] },
};
export const MAC_LINE_WORKFLOW = ".github/workflows/release.yml";
export const MAC_LINE_NOTES_CALL = 'node scripts/install/setup-check.mjs mac-line "$GITHUB_REPOSITORY" install';
// The Terminal line's stop, as the generator writes it: its first sentence, and the clauses its row in the guide must repeat.
const macStopOf = (kind) => /echo "([^"]*)"/.exec(macLine({ repo: MAC_LINE_REPO, kind }))[1];
export const MAC_STOP_LEADS = { install: macStopOf("install").split(/[.,] /)[0], uninstall: macStopOf("uninstall").split(/[.,] /)[0] };
export const MAC_STOP_CLAUSES = ["may be blocking GitHub", "may need a proxy"];

/** The index of the first `!` that is not inside single quotes (double quotes do not protect it from history expansion), or -1. */
export function bangOutsideSingleQuotes(line) {
  let quote = "";
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote === "'") quote = ch === "'" ? "" : quote;
    else if (quote === '"') {
      if (ch === "\\") i++;
      else if (ch === '"') quote = "";
      else if (ch === "!") return i;
    } else if (ch === "'" || ch === '"') quote = ch;
    else if (ch === "!") return i;
  }
  return -1;
}

// The lines of a text that ask curl for a script from the raw host, as { text, line }: a header comment's "#" and a README's backticks taken off.
function macFetchingLines(text) {
  return text.replace(/\r\n/g, "\n").split("\n").map((raw, at) => ({ raw, line: at + 1 }))
    .filter(({ raw }) => /(?:curl -fsSL|for u in) https:\/\/raw\.githubusercontent\.com\//.test(raw))
    .map(({ raw, line }) => ({ line, text: raw.trim().replace(/^#\s*/, "").replace(/^`(.*)`$/, "$1").trim() }));
}

/** One published place's problems: each Mac line in `text` equals the generator's line of one of the place's kinds, each kind exactly once. */
export function macLinePlaceProblems({ rel, text, kinds, repo = MAC_LINE_REPO }) {
  const want = Object.fromEntries(kinds.map((k) => [k, macLine({ repo, kind: k })]));
  const found = macFetchingLines(text);
  const problems = [];
  for (const f of found) {
    if (Object.values(want).includes(f.text)) continue;
    const old = /^(?:MORDECAI_GESTALT=1 )?\/bin\/bash -c "\$\(curl /.test(f.text);
    const oneAddress = /^s="\$\(curl -fsSL https:/.test(f.text);
    problems.push(`${rel}:${f.line}: the Mac line ${old ? 'is today\'s /bin/bash -c "$(curl ...)" form, which prints one curl line and ends with status 0 when the download fails' : oneAddress ? "asks one address only: the release download on github.com is tried when the raw address gives no script" : "isn't the setup Module's"}: it must equal \`node scripts/install/setup-check.mjs mac-line ${repo} <${kinds.join("|")}>\`.`);
  }
  for (const [kind, line] of Object.entries(want)) {
    const n = found.filter((f) => f.text === line).length;
    if (n !== 1) problems.push(`${rel}: holds the ${kind} line ${n} times, expected once (node scripts/install/setup-check.mjs mac-line ${repo} ${kind}).`);
  }
  return problems;
}

/** The guide's three lines: the install line comes first, and each follows words that say what its stop looks like. */
export function macLineGuideProblems(guide, repo = MAC_LINE_REPO) {
  const problems = macLinePlaceProblems({ rel: GUIDE_REL, text: guide.text, kinds: MAC_LINE_PLACES.guide.kinds, repo });
  const found = macFetchingLines(guide.text);
  if (found.length && found[0].text !== macLine({ repo, kind: "install" })) problems.push(`${GUIDE_REL}:${found[0].line}: the first Mac line of the guide (under "The quickest way") isn't the install line.`);
  const lines = guide.text.replace(/\r\n/g, "\n").split("\n");
  for (const [kind, lead] of [["install", MAC_STOP_LEADS.install], ["gestalt", MAC_STOP_LEADS.install], ["uninstall", MAC_STOP_LEADS.uninstall]]) {
    const at = found.find((f) => f.text === macLine({ repo, kind }));
    if (!at) continue;
    // The words just above the line: up to eight lines, stopping at a heading or the end of an earlier code block.
    const above = [];
    for (let i = at.line - 2; i >= 0 && above.length < 8; i--) {
      if (/^\s*#{1,6}\s/.test(lines[i]) || (above.length && /^\s*```\s*$/.test(lines[i]))) break;
      above.unshift(lines[i]);
    }
    if (!squash(above.join(" ")).includes(lead)) problems.push(`${GUIDE_REL}:${at.line}: the words before the ${kind} line don't say what its stop looks like ("${lead}").`);
  }
  return problems;
}

/**
 * The generator's own rules on its output: no `!` outside single quotes, no `exit` of its own (it would close the Terminal window), the `|| s=""`
 * guard, and (#316) the two addresses in order: the raw address first, then the same file as a download of the "installer" release, the second
 * asked only when the first gave no script (the loop breaks on the first answer that starts with `#!`). `lineOf` is the generator (a fixture's own).
 */
export function macLineShapeProblems(repo = MAC_LINE_REPO, lineOf = macLine) {
  const problems = [];
  for (const kind of MAC_LINE_KINDS) {
    const line = lineOf({ repo, kind });
    const file = kind === "uninstall" ? "uninstall-mac.sh" : "get-mordecai.sh";
    const addresses = `for u in https://raw.githubusercontent.com/${repo}/main/scripts/install/${file} https://github.com/${repo}/releases/download/installer/${file}; do `;
    if (!line.startsWith(addresses)) problems.push(`macLine(${kind}) doesn't start with \`${addresses}\`: the raw address first, then the release download (#316).`);
    if (!line.includes(`case "$s" in '#!'*) break;; esac; done; `)) problems.push(`macLine(${kind}) doesn't stop at the first answer that starts with #! (the second address is asked only when the first gives no script).`);
    const bang = bangOutsideSingleQuotes(line);
    if (bang >= 0) problems.push(`macLine(${kind}) holds a "!" outside single quotes at ${bang}: the shell a paste reaches expands history.`);
    if (/(^|[^(])\bexit\b(?! 1\))/.test(line)) problems.push(`macLine(${kind}) calls exit: it would close the Terminal window; use (exit 1).`);
    if (!line.includes('|| s=""')) problems.push(`macLine(${kind}) doesn't take curl's own exit status (|| s="") into account.`);
    if (!line.includes("'#!'*)")) problems.push(`macLine(${kind}) doesn't test that the download starts with #!.`);
    if (line.includes("\n")) problems.push(`macLine(${kind}) is more than one line.`);
  }
  return problems;
}

// ---- The installer release keeps the Mac scripts too (#316): they are the second address of the lines ----
export const INSTALLER_WORKFLOW = ".github/workflows/installer.yml";
export const MAC_RELEASE_SCRIPTS = ["scripts/install/get-mordecai.sh", "scripts/install/uninstall-mac.sh"];

/**
 * installer.yml publishes the files the lines' second address names, from the generator's own addresses: both Mac scripts are in its path
 * filter (a change to either republishes), its upload line names both, and its release notes say what they are for.
 */
export function installerWorkflowProblems(text, repo = MAC_LINE_REPO, lineOf = macLine) {
  const problems = [];
  const paths = /^\s*paths:\s*\[([^\]]*)\]/m.exec(text)?.[1].split(",").map((p) => p.trim()) ?? [];
  const upload = text.split("\n").filter((l) => /\bgh release upload installer\b/.test(l)).join(" ");
  const notes = /NOTES="([^"]*)"/.exec(text)?.[1] ?? "";
  for (const kind of ["install", "uninstall"]) {
    const second = /https:\/\/github\.com\/[^\s;]+\/releases\/download\/installer\/([^\s;]+)/.exec(lineOf({ repo, kind }))?.[1];
    const rel = MAC_RELEASE_SCRIPTS.find((r) => r.endsWith(`/${second}`));
    if (!rel) { problems.push(`${INSTALLER_WORKFLOW}: the ${kind} line's second address names ${second ?? "no file"}, which isn't one of ${MAC_RELEASE_SCRIPTS.join(", ")}.`); continue; }
    if (!paths.includes(rel)) problems.push(`${INSTALLER_WORKFLOW}: the path filter doesn't name ${rel}, so a change to it wouldn't republish the second address of the ${kind} line.`);
    if (!upload.split(/\s+/).includes(rel)) problems.push(`${INSTALLER_WORKFLOW}: the \`gh release upload installer\` line doesn't name ${rel}, the file the ${kind} line's second address downloads.`);
    if (!notes.includes(second ?? "?")) problems.push(`${INSTALLER_WORKFLOW}: the release notes don't say what ${second} is for (the second address of the Mac ${kind} line).`);
  }
  return problems;
}

/**
 * The release workflow's side: it calls `mac-line` for the install line and prints it as a `%s` argument (the line holds single quotes, so it
 * is never part of a printf format), holds no copy of the line, and the notes it renders for a made-up repository carry the generator's line.
 * `render(text, repo)` runs the notes block and returns what it prints (bash).
 */
export function macLineWorkflowProblems(text, render = renderReleaseNotes) {
  const problems = [];
  const call = /MAC_LINE="\$\(node scripts\/install\/setup-check\.mjs mac-line "\$GITHUB_REPOSITORY" install\)" \|\| \{[^}\n]*exit 1;? \}\s*\n\s*printf\s+(?:--\s+)?'([^']*)'\s*"\$MAC_LINE"/.exec(text);
  if (!call) problems.push(`${MAC_LINE_WORKFLOW}: doesn't make the line first (MAC_LINE="$(${MAC_LINE_NOTES_CALL})" || { ...; exit 1; }, so a failure stops the release) and print "$MAC_LINE" as a %s argument of printf (the line holds single quotes: never inside a printf format).`);
  else if (!call[1].includes("%s")) problems.push(`${MAC_LINE_WORKFLOW}: the printf that prints the Mac line has no %s in its format.`);
  if (/curl -fsSL/.test(text)) problems.push(`${MAC_LINE_WORKFLOW}: holds a copy of the Mac line (a curl -fsSL): print the generator's instead.`);
  if (call) {
    const repo = "example-owner/example-repo";
    let notes;
    try {
      notes = render(text, repo);
    } catch (error) {
      problems.push(`${MAC_LINE_WORKFLOW}: the notes block didn't render: ${error.message}`);
    }
    if (notes !== undefined) {
      const printed = /\*\*Mac:\*\*[^\n]*\n\s*`([^`\n]*)`/.exec(notes)?.[1];
      const want = macLine({ repo, kind: "install" });
      if (printed !== want) problems.push(`${MAC_LINE_WORKFLOW}: the release notes' Mac line for ${repo} is ${printed === undefined ? "missing" : JSON.stringify(printed)}, not the generator's.`);
    }
  }
  return problems;
}

/** The workflow's notes block (the `{ ... } >> "$NOTES"` of its "Cut the release" step), run in bash for `repo`: what it prints. */
export function renderReleaseNotes(text, repo) {
  const block = /^( *)\{\n([\s\S]*?)\n\1\} >> "\$NOTES"$/m.exec(text);
  if (!block) throw new Error('no { ... } >> "$NOTES" block');
  const script = `{\n${block[2].split("\n").map((l) => l.slice(block[1].length)).join("\n")}\n}`;
  const run = spawnSync("bash", ["-c", script], { cwd: APP, encoding: "utf8", env: { ...process.env, GITHUB_REPOSITORY: repo, VERSION: "9.9.9" } });
  if (run.error) throw run.error;
  if (run.status !== 0) throw new Error(`bash ended with ${run.status}: ${run.stderr.trim().split("\n").pop()}`);
  return run.stdout;
}

/** Every place at once, read from the repository (`files` replaces one or more by path, for a fixture). */
export function macLineProblems(files = {}) {
  const read = (rel) => files[rel] ?? fs.readFileSync(path.join(APP, rel), "utf8");
  const problems = [...macLineShapeProblems(), ...macLineGuideProblems(readGuide(read(GUIDE_REL)))];
  for (const [name, place] of Object.entries(MAC_LINE_PLACES)) if (name !== "guide") problems.push(...macLinePlaceProblems({ rel: place.rel, text: read(place.rel), kinds: place.kinds }));
  problems.push(...macLineWorkflowProblems(read(MAC_LINE_WORKFLOW)), ...installerWorkflowProblems(read(INSTALLER_WORKFLOW)));
  return problems;
}

/**
 * The guide's rows for npm's stops (#331): one row in "If something goes wrong" for each cause a stop names (the certificate and proxy
 * rows are the proxy guide check's), keyed on the stop's own phrase (NPM_PHRASES), and the rows that are IT's move say so.
 */
export const NPM_GUIDE_CAUSES = ["held-back", "network", "sign-in", "refused", "public-refused", "files", "blocked", "disk", "source-error", "integrity", "unknown"];
/** The eighth rule, for one installer file: it hands the tool's lock folder to setup-check.mjs tool and installs the tool from it with npm ci --prefix ... --ignore-scripts (the route's helper call form `ci`). */
export function toolInstallProblems(file, text, lockDir, ci, rel) {
  return lockDir.test(text) && ci.test(text) ? [] : [`${file}: must hand ${rel} to setup-check.mjs tool and install the setup tool from it with npm ci --prefix ... --ignore-scripts, as the company-feed job and the contract maker do (the eighth rule).`];
}
export const NPM_GUIDE_IT = ["sign-in", "refused", "public-refused", "blocked", "cache-owner"];
// The two stops only the Mac makes (#333, NPM_MAC_PHRASES): a row each, keyed on the stop's own phrase like the causes above.
export const NPM_GUIDE_MAC_CAUSES = ["files", "cache-owner"];
export function npmGuideProblems(guide) {
  const problems = [];
  const stops = [...NPM_GUIDE_CAUSES.map((cause) => [cause, NPM_PHRASES[cause], `the ${cause} stop`]), ...NPM_GUIDE_MAC_CAUSES.map((cause) => [cause, NPM_MAC_PHRASES[cause], `the Mac's ${cause} stop`])];
  for (const [cause, phrase, name] of stops) {
    const rows = findGuideRow(guide, { contains: phrase }).filter((row) => row.first.includes(phrase));
    if (rows.length !== 1) problems.push(`${GUIDE_REL}: "${GUIDE_TROUBLE}" has ${rows.length} rows whose first cell holds "${phrase}" (${name}), expected one (#331, #333).`);
    for (const row of rows) {
      if (NPM_GUIDE_IT.includes(cause) && !row.whole.includes("Your IT admin's")) problems.push(`${GUIDE_REL}:${row.line}: the row for ${name} doesn't say whose move it is ("Your IT admin's").`);
      if (/\bteam\b/i.test(row.whole)) problems.push(`${GUIDE_REL}:${row.line}: the row for ${name} says "team": the guide says "Manager".`);
    }
  }
  return problems;
}

/**
 * The guide's rows for the registration and sign-in stops (spec #281, ticket #296): one row in "If something goes wrong" for each
 * stop of the Module's tables (REGISTER_TABLE, REGISTER_NOTHING, SIGN_IN_TABLE, SIGN_IN_NOTHING), written `... <key>` with the stop's own
 * key in its first cell, found through findGuideRow; no row holds the keys of two stops, and each row says whose move it is.
 * `stops` is the list [key, name] (the real tables by default), so a later ticket's row in a table is a row here with no edit. The two
 * account sentences (ACCOUNT_TAILS, spec #354, ticket #359: the register stops' and the connector stop's) have a row each the same way.
 */
export const MS_STOP_KEYS = () => [
  ...REGISTER_TABLE.map((row) => [row.key, `the register stop for ${row.cause}`]),
  ...Object.entries(REGISTER_NOTHING).map(([path, row]) => [row.key, `the register stop for nothing placed (${path})`]),
  ...SIGN_IN_TABLE.map((row) => [row.key, `the sign-in stop for ${row.cause}`]),
  [SIGN_IN_NOTHING.key, "the sign-in stop for nothing placed"],
  ...Object.entries(ACCOUNT_TAILS).map(([step, tail]) => [tail.key, `the ${step} stop's account sentence`]),
];
export function msStopGuideProblems(guide, stops = MS_STOP_KEYS()) {
  const problems = [];
  for (const [key, name] of stops) {
    const rows = findGuideRow(guide, { contains: key }).filter((row) => row.first.includes(key));
    if (rows.length !== 1) problems.push(`${GUIDE_REL}: "${GUIDE_TROUBLE}" has ${rows.length} rows whose first cell holds "${key}" (${name}), expected one (#296).`);
    for (const row of rows) {
      const others = stops.filter(([other]) => other !== key && row.first.includes(other)).map(([, otherName]) => otherName);
      if (others.length) problems.push(`${GUIDE_REL}:${row.line}: the row for ${name} also holds the key of ${others.join(" and ")}: one row per cause.`);
      if (!/\b(Your IT admin's|Yours)\b/.test(row.whole)) problems.push(`${GUIDE_REL}:${row.line}: the row for ${name} doesn't say whose move it is ("Yours" or "Your IT admin's").`);
      if (/\bteam\b/i.test(row.whole)) problems.push(`${GUIDE_REL}:${row.line}: the row for ${name} says "team": the guide says "Manager".`);
    }
  }
  return problems;
}

/**
 * "Before you start" item 1 and item 3 agree with the stops (spec #281, ticket #296): item 1 leads with Copilot Managed Runtime being
 * available (on already in an eligible commercial tenant, nothing for IT to turn on) and names what IT checks; item 3 says an empty ID needs
 * routing to match the Manager and that IT may give an ID instead. No sentence of the guide tells IT to turn on Copilot Managed Runtime
 * outside the troubleshooting table (whose "nothing placed" rows ask the question for a tenant that is not eligible).
 */
export const MS_ITEM_ONE_CLAUSES = ["is available to your organization", "nothing to turn on", "environment routing", "Allow app creation with the Copilot Managed Runtime command line interface (CLI)", "Copilot > Settings > Managed apps"];
export const MS_ITEM_THREE_CLAUSES = ["routing", "give you an environment ID"];
export function msGuideItemProblems(guide) {
  const problems = [];
  const item = (lead) => guide.items.find((it) => it.text.replace(/\s+/g, " ").startsWith(lead));
  const one = item("1. **Copilot Managed Runtime is available to your organization");
  if (!one) problems.push(`${GUIDE_REL}: item 1 of "Before you start" doesn't lead with "Copilot Managed Runtime is available to your organization" (#296).`);
  else for (const clause of MS_ITEM_ONE_CLAUSES) if (!one.text.replace(/\s+/g, " ").includes(clause)) problems.push(`${GUIDE_REL}:${one.line}: item 1 doesn't say "${clause}" (#296).`);
  const three = item("3. **Which environment to use");
  if (!three) problems.push(`${GUIDE_REL}: item 3 of "Before you start" is missing (#296).`);
  else for (const clause of MS_ITEM_THREE_CLAUSES) if (!three.text.replace(/\s+/g, " ").includes(clause)) problems.push(`${GUIDE_REL}:${three.line}: item 3 doesn't say "${clause}" (#296).`);
  const table = guide.text.indexOf(`## ${GUIDE_TROUBLE}`);
  guide.text.slice(0, table < 0 ? undefined : table).split(/(?<=[.!?]\*{0,2})\s+/).forEach((sentence) => {
    if (/\b(turned on|turn on|enable[ds]?)\b[^.]{0,40}Copilot Managed Runtime|Copilot Managed Runtime (is|be) (turned on|enabled)/i.test(sentence) && !/nothing to turn on|no action/i.test(sentence))
      problems.push(`${GUIDE_REL}: a sentence tells IT to turn on Copilot Managed Runtime, which an eligible commercial tenant has already: "${sentence.replace(/\s+/g, " ").slice(0, 80)}" (#296).`);
  });
  return problems;
}

export function proxyGuideProblems(guide) {
  const problems = [];
  for (const lead of PROXY_GUIDE_ROWS) {
    const rows = guide.rows.filter((row) => row.first.includes(lead) && !row.first.startsWith(GETTER_GUIDE_STOP));
    if (rows.length !== 1) problems.push(`${GUIDE_REL}: "${GUIDE_TROUBLE}" has ${rows.length} rows whose first cell holds "${lead}", expected one.`);
    for (const row of rows) {
      if (!row.whole.includes("Your IT admin's")) problems.push(`${GUIDE_REL}:${row.line}: the row for "${lead}" doesn't say whose move it is ("Your IT admin's").`);
      if (/\bteam\b/i.test(row.whole)) problems.push(`${GUIDE_REL}:${row.line}: the row for "${lead}" says "team": the guide says "Manager".`);
    }
  }
  for (const lead of GETTER_GUIDE_ROWS) {
    const rows = guide.rows.filter((row) => row.first.startsWith(lead));
    if (rows.length !== 1) problems.push(`${GUIDE_REL}: "${GUIDE_TROUBLE}" has ${rows.length} rows whose first cell opens ${lead}, expected one (the getter's stops, #380).`);
    for (const row of rows) {
      if (!/\b(Your IT admin's|Yours first)\b/.test(row.whole)) problems.push(`${GUIDE_REL}:${row.line}: the row for ${lead} doesn't say whose move it is ("Your IT admin's" or "Yours first").`);
      if (/\bteam\b/i.test(row.whole)) problems.push(`${GUIDE_REL}:${row.line}: the row for ${lead} says "team": the guide says "Manager".`);
    }
  }
  for (const lead of MAC_ICON_GUIDE_ROWS) {
    const rows = guide.rows.filter((row) => row.first.startsWith(lead));
    if (rows.length !== 1) problems.push(`${GUIDE_REL}: "${GUIDE_TROUBLE}" has ${rows.length} rows whose first cell opens ${lead}, expected one (the Mac Update icon's stops, #383).`);
    for (const row of rows) {
      if (!row.whole.includes("Your IT admin's")) problems.push(`${GUIDE_REL}:${row.line}: the row for ${lead} doesn't say whose move it is ("Your IT admin's").`);
      if (/\bteam\b/i.test(row.whole)) problems.push(`${GUIDE_REL}:${row.line}: the row for ${lead} says "team": the guide says "Manager".`);
    }
  }
  const paragraphs = findGuideRow(guide, { paragraphStart: PROXY_GUIDE_HEAD });
  if (paragraphs.length !== 1) return [...problems, `${GUIDE_REL}: ${paragraphs.length} paragraphs start with "${PROXY_GUIDE_HEAD}", expected one, under "Before you start".`];
  const paragraph = squash(paragraphs[0].text);
  for (const clause of PROXY_GUIDE_CLAUSES) {
    if (!paragraph.includes(clause)) problems.push(`${GUIDE_REL}:${paragraphs[0].line}: the paragraph "${PROXY_GUIDE_HEAD}" doesn't say "${clause}".`);
  }
  if (/\bteam\b/i.test(paragraph)) problems.push(`${GUIDE_REL}:${paragraphs[0].line}: the paragraph "${PROXY_GUIDE_HEAD}" says "team": the guide says "Manager".`);
  return problems;
}

// ---- The sign-in's other guide words (spec #354, ticket #360) ----
// The three routes say the same words before the browser opens (SIGN_IN_NEXT_WORDS; each shell keeps its own copy, as the spec says),
// and Step 2 of the manual way holds their tab clause. The IT paragraph "setup signs in twice" says that a Conditional Access policy
// needing a compliant or joined device covers the first sign-in, and which browsers pass it. The uninstall section's "What stays" says
// the setup tool's own sign-in stays, and that installing again shows that account and offers "Use a different account".
export const SIGN_IN_TAB_CLAUSE = 'leave the browser tab open until it says "You can close this window now"';
export const SIGN_IN_NEXT_WORDS = `Next, a browser opens. Sign in with your Microsoft 365 work or school account, and ${SIGN_IN_TAB_CLAUSE}. Then come back here.`;
export const SIGN_IN_GUIDE_HEAD = "For your IT admin: setup signs in twice.";
export const SIGN_IN_GUIDE_CLAUSES = ["compliant or joined device", "first sign-in", "default browser", "Microsoft Edge signed in to the work profile", "Chrome with the Microsoft Single Sign On extension"];
export const SIGN_IN_STAYS_CLAUSES = ["setup tool's own sign-in", "shows that account", '"Use a different account"'];
const SIGN_IN_ROUTES = ["scripts/install/install-windows.ps1", "scripts/install/install-windows.mjs", "scripts/install/install-mac.sh"];
const readSignInRoutes = () => Object.fromEntries(SIGN_IN_ROUTES.map((rel) => [rel, fs.readFileSync(path.join(APP, rel), "utf8")]));
export function signInGuideProblems(guide, routes = readSignInRoutes()) {
  const problems = [];
  for (const [rel, text] of Object.entries(routes)) {
    // The Mac's words sit in a double-quoted bash string, its quotes written \".
    const said = rel.endsWith(".sh") ? text.replace(/\\"/g, '"') : text;
    if (!said.includes(SIGN_IN_NEXT_WORDS)) problems.push(`${rel}: the words before the browser opens aren't the three routes' shared words: ${JSON.stringify(SIGN_IN_NEXT_WORDS)} (#360).`);
  }
  const lines = guide.text.replace(/\r\n/g, "\n").split("\n");
  // The [first, end) line numbers (1-based) of the "## <heading>" section, or null.
  const section = (heading) => {
    const at = lines.findIndex((line) => line.trim() === `## ${heading}`);
    if (at < 0) return null;
    const next = lines.findIndex((line, i) => i > at && /^##\s/.test(line));
    return [at + 1, next < 0 ? lines.length + 1 : next + 1];
  };
  const within = ([first, end], item) => item.line > first && item.line < end;
  const step2 = section("Step 2: Sign in");
  if (!step2) problems.push(`${GUIDE_REL}: no "## Step 2: Sign in" section (#360).`);
  else if (!guide.items.some((item) => within(step2, item) && squash(item.text).includes(SIGN_IN_TAB_CLAUSE))) problems.push(`${GUIDE_REL}:${step2[0]}: Step 2 doesn't say to ${SIGN_IN_TAB_CLAUSE} (#360).`);
  const paragraphs = findGuideRow(guide, { paragraphStart: SIGN_IN_GUIDE_HEAD });
  if (paragraphs.length !== 1) problems.push(`${GUIDE_REL}: ${paragraphs.length} paragraphs start with "${SIGN_IN_GUIDE_HEAD}", expected one, under "Before you start".`);
  else for (const clause of SIGN_IN_GUIDE_CLAUSES) if (!squash(paragraphs[0].text).includes(clause)) problems.push(`${GUIDE_REL}:${paragraphs[0].line}: the paragraph "${SIGN_IN_GUIDE_HEAD}" doesn't say "${clause}" (#360).`);
  const uninstall = section("Uninstalling Mordecai");
  const staysAt = uninstall ? guide.items.find((item) => within(uninstall, item) && item.text.trim() === "What stays:") : null;
  if (!staysAt) problems.push(`${GUIDE_REL}: no "What stays:" list under "## Uninstalling Mordecai" (#360).`);
  else {
    const stays = guide.items.filter((item) => within(uninstall, item) && item.line > staysAt.line && /^\s*-\s/.test(item.text));
    if (!stays.some((item) => SIGN_IN_STAYS_CLAUSES.every((clause) => squash(item.text).includes(clause))))
      problems.push(`${GUIDE_REL}:${staysAt.line}: "What stays" has no item that says ${SIGN_IN_STAYS_CLAUSES.map((c) => JSON.stringify(c)).join(", ")} (#360).`);
  }
  return problems;
}

// The sixteenth rule's patterns: a sentence that recommends one of these folders as the place to unzip.
export const GUIDE_RECOMMENDS = [
  [/such as (your )?(Documents|Desktop|OneDrive)/i, "recommends Documents, Desktop or OneDrive with \"such as\""],
  [/cd (~|%USERPROFILE%|\$HOME)[/\\](Documents|Desktop|OneDrive)/i, "sends the reader into a folder under Documents, Desktop or OneDrive with cd"],
];
export function guideFolderProblems(guide) {
  const problems = [];
  guide.text.replace(/\r\n/g, "\n").split("\n").forEach((line, at) => {
    for (const [re, why] of GUIDE_RECOMMENDS) {
      if (re.test(line)) problems.push(`${GUIDE_REL}:${at + 1}: ${why}; unzip into the user folder (C:\\Users\\<you>, or the folder with your name under Users on a Mac): Documents is usually inside OneDrive, which syncs the build.`);
    }
  });
  return problems;
}

// The Smart App Control wording rule: Windows 11 with Smart App Control on blocks a downloaded .cmd file with a dialog that has no
// "Run anyway" button, before any Mordecai line runs, so the guide is the only help (spec #275). It reads the guide through readGuide
// and findGuideRow, and checks each of its items (a list item with its continuation lines, or one table row).
const SAC = "Smart App Control";
const SAC_TITLE = `${SAC} blocked a file that may be unsafe`;
const SAC_ROW_NAMES = ["Get-Mordecai.cmd", "Install-Mordecai.cmd", "Uninstall-Mordecai.cmd", "Mordecai.zip", "Unblock"];
const SAC_OFF = /\b(turn(s|ed|ing)?|switch(es|ed|ing)?|tak(e|es|ing)|set(s|ting)?|shut(s|ting)?)\b[^.!?]*\boff\b|\bdisabl(e|es|ed|ing)\b/i;
export function guideSmartAppControlProblems(guide) {
  const problems = [];
  const lacks = (text) => [SAC, "Unblock"].filter((word) => !text.includes(word));
  for (const item of guide.items) {
    if (item.text.includes("Run anyway") && lacks(item.text).length) {
      problems.push(`${GUIDE_REL}:${item.line}: a "Run anyway" sentence has no ${lacks(item.text).map((w) => `"${w}"`).join(" or ")} beside it, in the same list item or table row; a PC with ${SAC} on shows no Run anyway button, so say how to unblock the file.`);
    }
    if (/\]\([^)]*Uninstall-Mordecai\.cmd\)/.test(item.text) && lacks(item.text).length) {
      problems.push(`${GUIDE_REL}:${item.line}: the Uninstall-Mordecai.cmd download link has no ${lacks(item.text).map((w) => `"${w}"`).join(" or ")} beside it, in the same list item; a downloaded .cmd file is blocked the same way.`);
    }
  }
  if (!guide.items.some((item) => /\]\([^)]*Uninstall-Mordecai\.cmd\)/.test(item.text))) {
    problems.push(`${GUIDE_REL}: no list item holds the Uninstall-Mordecai.cmd download link, so the ${SAC} sentence has nothing to sit beside.`);
  }
  const rows = findGuideRow(guide, { opens: SAC_TITLE });
  if (rows.length === 0) problems.push(`${GUIDE_REL}: "${GUIDE_TROUBLE}" has no row that starts with the dialog title "${SAC_TITLE}".`);
  for (const row of rows) {
    const missing = SAC_ROW_NAMES.filter((name) => !row.whole.includes(name));
    if (missing.length) problems.push(`${GUIDE_REL}:${row.line}: the ${SAC} row doesn't name ${missing.map((w) => `"${w}"`).join(", ")}.`);
  }
  for (const block of guide.blocks) {
    for (const sentence of block.text.replace(/\s*\n\s*/g, " ").split(/(?<=[.!?])\s+/)) {
      if (sentence.includes(SAC) && SAC_OFF.test(sentence)) problems.push(`${GUIDE_REL}:${block.line}: a sentence about ${SAC} advises turning it off or disabling it; the guide says "Leave ${SAC} as it is".`);
    }
  }
  return problems;
}

// The AppLocker start-places rule (spec #275): on a PC that enforces AppLocker script and executable rules, a standard user's double-click on
// a .cmd file in a user folder stops before any Mordecai line runs, so the guide is the only help, and IT needs the exact places to allow in
// the form AppLocker reads. The rule keeps that list true. START_PLACES is the table of the user-writable places the Windows installers
// use, each a root plus the subfolder as the installers write it, marked a start place (a script or program is written there or started from
// there: the guide's IT paragraph must hold its words, and an installer must still use it) or data only (files read or written, never
// started: no guide words, exempt from the stale check). It reads the Windows installer files (.cmd, .bat, .ps1, .psm1, .mjs, .cjs and .js in the installers' folders;
// the Mac's files name no AppLocker place) and the guide, and fails when: the guide has no paragraph that starts with the heading, or the
// paragraph lacks a start place's words; an installer line names a user-writable root (TEMP, TMP, LOCALAPPDATA, APPDATA, USERPROFILE,
// PROGRAMDATA, OneDrive, the Desktop and Programs folder lookups, in their cmd, PowerShell and Node spellings) in a form no entry covers
// (matching is on the root with its subfolder, so a new subfolder under a listed root also fails); a start-place entry is used by no installer;
// the troubleshooting table has no row that opens with the symptom and names the heading; or the paragraph or the row says "team".
// The heading is the Module's one constant (setup-check.mjs IT_ADMIN_HEAD), which the stop for a blocked setup tool names (ticket #278): the guide is held to it.
export const APPLOCKER_HEAD = IT_ADMIN_HEAD;
export const APPLOCKER_ROW = 'The black window flashes and closes the moment you double-click, or says "This program is blocked by group policy"';
// The ways a variable is read besides $env:X, %X% and env.X: a Node bracket (env['X']) and the .NET calls (GetEnvironmentVariable('X')).
const readsVariable = (names) => String.raw`\benv\[\s*['"](?:${names})['"]\s*\]|GetEnvironmentVariable\(\s*['"](?:${names})['"]\s*\)?`;
// A .NET folder lookup, by the name as a string or by the enum ([Environment+SpecialFolder]::Name).
const readsFolder = (names) => String.raw`GetFolderPath\(\s*['"](?:${names})['"]|SpecialFolder\]::(?:${names})\b(?:\s*\))?`;
const ROOT_SPELLINGS = {
  TEMP: String.raw`%TEMP%|%TMP%|\$env:TEMP\b|\$env:TMP\b|\benv\.(?:TEMP|TMP)\b|\bos\.tmpdir\(|\bGetTempPath\b|` + readsVariable("TEMP|TMP"),
  LOCALAPPDATA: String.raw`%LOCALAPPDATA%|\$env:LOCALAPPDATA\b|\benv\.LOCALAPPDATA\b|` + readsFolder("LocalApplicationData") + "|" + readsVariable("LOCALAPPDATA"),
  APPDATA: String.raw`%APPDATA%|\$env:APPDATA\b|\benv\.APPDATA\b|` + readsFolder("ApplicationData") + "|" + readsVariable("APPDATA"),
  USERPROFILE: String.raw`%USERPROFILE%|%HOMEDRIVE%|%HOMEPATH%|\$env:(?:USERPROFILE|HOMEDRIVE|HOMEPATH)\b|\benv\.(?:USERPROFILE|HOMEDRIVE|HOMEPATH)\b|\bos\.homedir\(|\$HOME\b|` + readsFolder("UserProfile") + "|" + readsVariable("USERPROFILE|HOMEDRIVE|HOMEPATH"),
  PROGRAMDATA: String.raw`%PROGRAMDATA%|\$env:ProgramData\b|\benv\.PROGRAMDATA\b|` + readsFolder("CommonApplicationData") + "|" + readsVariable("PROGRAMDATA"),
  ONEDRIVE: String.raw`%OneDrive\w*%|\$env:OneDrive\w*|\benv\.OneDrive\w*|` + readsVariable(String.raw`OneDrive\w*`),
  DESKTOP: String.raw`User Shell Folders|"/v",\s*"Desktop"|` + readsFolder("Desktop|DesktopDirectory"),
  PROGRAMS: readsFolder("Programs|StartMenu"),
};
export const ROOT_MENTION = new RegExp(Object.values(ROOT_SPELLINGS).map((s) => `(?:${s})`).join("|"), "gi");
// What can sit between a root and the next folder name: a backslash (doubled inside a JavaScript string), a slash, a comma between two
// quoted names (path.join, Join-Path), or a space and a quote (Join-Path $env:X 'Name'); after the root, a fallback such as `|| ""`.
const PLACE_SEP = String.raw`(?:\\\\|\\|/|["']?\s*,\s*["']?|\s+["'])`;
const PLACE_FALLBACK = String.raw`(?:\s*\|\|\s*(?:""|''|[\w.$]+))?`;
const under = (root, ...folders) => new RegExp(`^(?:${ROOT_SPELLINGS[root]})${PLACE_FALLBACK}${folders.map((f) => PLACE_SEP + f).join("")}`, "i");
// The end of a folder name: a separator, a quote, a space, a semicolon, a closing bracket or the end of the line (not a hyphen or a letter).
const FOLDER_END = String.raw`(?=$|[\\/"'\s;)])`;
const lookup = (root) => new RegExp(`^(?:${ROOT_SPELLINGS[root]})`, "i");
const appLockerPath = (place) => `${String.raw`%OSDRIVE%\Users\*`}\\${place}`;
// forms: tests of what follows a root mention. lines: [file, line test] pairs that cover every mention on the matching line. uses: [file, test]
// pairs that show an installer uses a place named by no root. guide: the words the IT paragraph holds for a start place.
export const START_PLACES = [
  {
    id: "downloaded-getter", kind: "start", what: "the folder the one-file way's getter was saved to (Downloads), which it starts from",
    uses: [["Get-Mordecai.cmd", /%~f0/]], guide: [appLockerPath("Downloads\\Get-Mordecai*.cmd")],
  },
  {
    id: "app-folder", kind: "start", what: "the app folder, %USERPROFILE%\\Mordecai (or the folder the ZIP was unzipped into)",
    forms: [under("USERPROFILE", "Mordecai\\b")], guide: [appLockerPath("Mordecai\\*")],
  },
  {
    id: "setup-folder", kind: "start", what: "the setup folder, %LOCALAPPDATA%\\MordecaiSetup",
    forms: [under("LOCALAPPDATA", "MordecaiSetup" + FOLDER_END)], guide: [appLockerPath("AppData\\Local\\MordecaiSetup\\*")],
  },
  {
    id: "temporary-copies", kind: "start", what: "the temporary folder's mordecai-get-, mordecai-update- and mordecai-uninstall- copies",
    forms: [under("TEMP", "mordecai-(?:get|update|uninstall)-[^\\s\"'\\\\]*\\.cmd\\b")], guide: [appLockerPath("AppData\\Local\\Temp\\mordecai-*.cmd")],
  },
  {
    id: "desktop-icons", kind: "start", what: "the Desktop (also under OneDrive), where the route without PowerShell writes the icon files",
    forms: [under("USERPROFILE", "Desktop\\b"), under("ONEDRIVE", "Desktop\\b"), lookup("DESKTOP")],
    guide: [appLockerPath("Desktop\\* Mordecai.cmd"), appLockerPath("OneDrive*\\Desktop\\* Mordecai.cmd")],
  },
  {
    id: "start-menu-icons", kind: "start", what: "the Start menu's Programs folder, where the icon files are written",
    forms: [under("APPDATA", "Microsoft", "Windows", "Start Menu", "Programs\\b"), lookup("PROGRAMS")],
    guide: [appLockerPath("AppData\\Roaming\\Microsoft\\Windows\\Start Menu\\Programs\\* Mordecai.cmd")],
  },
  {
    id: "per-user-git", kind: "start", what: "the per-user Git folder, %LOCALAPPDATA%\\Programs\\Git\\cmd",
    forms: [under("LOCALAPPDATA", "Programs", "Git", "cmd\\b")], guide: [appLockerPath("AppData\\Local\\Programs\\Git\\cmd\\*")],
  },
  {
    id: "temporary-work-folder", kind: "data", what: "the getter's work folder in the temporary folder (the download and its unpack; nothing is started from it)",
    // cmd: %TEMP%\mordecai-%RANDOM%...; PowerShell: Join-Path ([IO.Path]::GetTempPath()) ('mordecai-' + a GUID).
    forms: [under("TEMP", "mordecai-%RANDOM%"), /^GetTempPath\(\)\)\s*\(\s*'mordecai-'/i],
  },
  {
    id: "new-computer-download", kind: "data", what: "the new computer's download folder in the temporary folder (app clone writes the app's code there and adopt copies it into the app folder; nothing is started from it; #349)",
    // PowerShell: Join-Path ([IO.Path]::GetTempPath()) ('mordecai-download-' + a GUID); Node: fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-download-")).
    forms: [/^GetTempPath\(\)\)\s*\(\s*'mordecai-download-'/i, /^os\.tmpdir\(\),\s*"mordecai-download-"/i],
  },
  {
    id: "temporary-folder-cd", kind: "data", what: "the uninstaller's cd into the temporary folder",
    lines: [["Uninstall-Mordecai.cmd", /^\s*cd \/d "%TEMP%"/i]],
  },
  {
    id: "folders-never-removed", kind: "data", what: "the uninstaller's list of folders it refuses to remove",
    lines: [["Uninstall-Mordecai.cmd", /^\s*for %%h in \(/i]],
  },
  {
    id: "folder-check-paths", kind: "data", what: "the folder check's arguments (setup-check.mjs folder-stop, folderStopWords): the user folder and the system drive, which it only reads",
    lines: [
      ["scripts/install/install-windows.ps1", /\bfolder-stop\b.*\$env:USERPROFILE/],
      ["scripts/install/install-windows.mjs", /\bfolderStopWords\(.*\benv\.USERPROFILE\b/],
    ],
  },
];
export const WINDOWS_INSTALLER_FILE = /\.(cmd|bat|ps1|psm1|mjs|cjs|js)$/i;
export const NOT_CODE_LINE = /^\s*(rem\b|::|#|\/\/|\/?\*)/i;
const squash = (s) => s.replace(/\s+/g, " ");
// The rule on `files` ({ path: text }, the installers) and `guide` (readGuide), against `places` (START_PLACES unless a fixture brings its own).
export function appLockerPlaceProblems({ files, guide, places = START_PLACES }) {
  const problems = [];
  const used = new Set();
  for (const [rel, text] of Object.entries(files)) {
    if (!WINDOWS_INSTALLER_FILE.test(rel)) continue;
    text.split(/\r?\n/).forEach((line, at) => {
      if (NOT_CODE_LINE.test(line)) return;
      for (const place of places) {
        if ((place.uses ?? []).some(([file, re]) => file === rel && re.test(line))) used.add(place.id);
      }
      const whole = places.filter((place) => (place.lines ?? []).some(([file, re]) => file === rel && re.test(line)));
      for (const place of whole) used.add(place.id);
      for (const mention of line.matchAll(ROOT_MENTION)) {
        const tail = line.slice(mention.index);
        const covering = places.filter((place) => (place.forms ?? []).some((re) => re.test(tail)));
        for (const place of covering) used.add(place.id);
        if (covering.length === 0 && whole.length === 0) {
          problems.push(`${rel}:${at + 1}: names ${mention[0]} in a form the table of user-writable places (START_PLACES in tests/lint/installer.mjs) doesn't cover: ${tail.slice(0, 60).trim()}. Add an entry for the place (a start place needs words in the guide's "${APPLOCKER_HEAD}" paragraph; a place nothing is started from is data only), or use a place the table lists.`);
        }
      }
    });
  }
  for (const place of places) {
    if (place.kind === "start" && !used.has(place.id)) {
      problems.push(`START_PLACES: the start place "${place.id}" (${place.what}) is used by no installer any more. Remove its entry and its words from the guide's "${APPLOCKER_HEAD}" paragraph, or restore the use.`);
    }
  }
  const paragraphs = findGuideRow(guide, { paragraphStart: APPLOCKER_HEAD });
  if (paragraphs.length !== 1) {
    problems.push(`${GUIDE_REL}: ${paragraphs.length} paragraphs start with "${APPLOCKER_HEAD}", expected one: the IT admin's list of the places AppLocker must allow is kept in one place, in "The easy way".`);
  } else {
    const paragraph = squash(paragraphs[0].text);
    for (const place of places.filter((p) => p.kind === "start")) {
      for (const word of place.guide ?? []) {
        if (!paragraph.includes(word)) problems.push(`${GUIDE_REL}:${paragraphs[0].line}: the paragraph "${APPLOCKER_HEAD}" doesn't hold ${word}, the words for ${place.what}.`);
      }
    }
    if (/\bteam\b/i.test(paragraph)) problems.push(`${GUIDE_REL}:${paragraphs[0].line}: the paragraph "${APPLOCKER_HEAD}" says "team": the guide says "Manager".`);
  }
  const rows = findGuideRow(guide, { opens: APPLOCKER_ROW });
  if (rows.length !== 1) {
    problems.push(`${GUIDE_REL}: "${GUIDE_TROUBLE}" has ${rows.length} rows that start with ${JSON.stringify(APPLOCKER_ROW)}, expected one.`);
  } else {
    if (!findGuideRow(guide, { contains: APPLOCKER_HEAD }).some((row) => row.line === rows[0].line)) problems.push(`${GUIDE_REL}:${rows[0].line}: the AppLocker row doesn't name the paragraph "${APPLOCKER_HEAD}".`);
    if (/\bteam\b/i.test(rows[0].whole)) problems.push(`${GUIDE_REL}:${rows[0].line}: the AppLocker row says "team": the guide says "Manager".`);
  }
  return problems;
}

// ---- The seventeenth rule: the downloads list and the Node.js floor (docs/adr/0021) ----

// The pinned downloads setup may fetch into the setup folder when the computer's own installer can't: one entry per line,
// "program version platform-chip sha256 file-name", single spaces, # starts a comment. A later package adds its program or chip here.
export const DOWNLOADS_REL = "scripts/install/downloads.txt";
export const DOWNLOAD_PROGRAMS = ["node", "git-credential-manager"];
// The Mac's chip names (darwin-arm64, darwin-x64) are set by package 2's Git Credential Manager lines (#371); package 11 reuses them.
export const DOWNLOAD_CHIPS = ["win-x64", "win-arm64", "darwin-arm64", "darwin-x64"];
// The lines a shell reads, exactly one per program and chip, and who reads them.
const ONE_LINE_EACH = [
  { program: "node", chips: ["win-x64", "win-arm64"], reader: "the Windows shells read" },
  { program: "node", chips: ["darwin-arm64", "darwin-x64"], reader: "the Mac installer reads" },
  { program: "git-credential-manager", chips: ["darwin-arm64", "darwin-x64"], reader: "the Mac installer reads" },
];

/** The downloads list's problems: each line's format, one Node.js line per Windows and per Mac chip, one Node.js version across them, one Git Credential Manager line per Mac chip, and each Node.js major at or above `floor` (when known). */
export function downloadsProblems(text, floor, rel = DOWNLOADS_REL) {
  const problems = [];
  const seen = {};
  const nodeVersions = new Set();
  text.split(/\r?\n/).forEach((line, i) => {
    if (line === "" || line.startsWith("#")) return;
    const at = `${rel}:${i + 1}`;
    const fields = line.split(" ");
    const [program, version, chip, hash, file] = fields;
    // Counted by program and chip even when another field or a space is wrong, so one bad field is one problem.
    const [p, , c] = line.trim().split(/\s+/);
    if (p && c) seen[`${p} ${c}`] = (seen[`${p} ${c}`] ?? 0) + 1;
    if (fields.length !== 5 || fields.some((f) => f === "")) {
      problems.push(`${at}: needs five fields separated by single spaces (program version platform-chip sha256 file-name); cmd, PowerShell and the Mac's bash 3.2 all read it that way.`);
      return;
    }
    if (!DOWNLOAD_PROGRAMS.includes(program)) problems.push(`${at}: unknown program "${program}" (known: ${DOWNLOAD_PROGRAMS.join(", ")}).`);
    if (!DOWNLOAD_CHIPS.includes(chip)) problems.push(`${at}: unknown platform-chip "${chip}" (known: ${DOWNLOAD_CHIPS.join(", ")}).`);
    if (!/^\d+\.\d+\.\d+$/.test(version)) problems.push(`${at}: the version "${version}" isn't three dot-separated numbers.`);
    if (/^[0-9a-fA-F]{64}$/.test(hash) && hash !== hash.toLowerCase()) problems.push(`${at}: the SHA-256 is in uppercase; write its 64 hex characters in lowercase.`);
    else if (!/^[0-9a-f]{64}$/.test(hash)) problems.push(`${at}: the SHA-256 isn't 64 lowercase hex characters (it has ${hash.length}).`);
    if (program === "node") {
      // nodejs.org names each build after its version and chip: a zip for Windows, a tar.gz for the Mac (the per-user archive).
      const windows = chip.startsWith("win-");
      if (windows || chip.startsWith("darwin-")) {
        const want = `node-v${version}-${chip}.${windows ? "zip" : "tar.gz"}`;
        if (file !== want) problems.push(`${at}: a ${windows ? "Windows" : "Mac"} Node.js file is named ${want} on nodejs.org, not ${file}.`);
      }
      if (/^\d+\.\d+\.\d+$/.test(version)) {
        nodeVersions.add(version);
        const major = Number(version.split(".")[0]);
        if (floor !== null && major < floor) problems.push(`${at}: Node.js ${version} is below the floor the Windows shells name (${floor}).`);
      }
    }
    // Git Credential Manager is a Mac fallback only (Windows has it with Git for Windows); the publisher's archive names its chip.
    if (program === "git-credential-manager") {
      if (!chip.startsWith("darwin-")) problems.push(`${at}: Git Credential Manager is pinned for the Mac only (darwin-arm64, darwin-x64); Windows gets it with Git for Windows.`);
      else {
        const want = `gcm-osx-${chip.slice("darwin-".length)}-${version}.tar.gz`;
        if (file !== want) problems.push(`${at}: a Mac Git Credential Manager file is named ${want} on its GitHub release, not ${file}.`);
      }
    }
  });
  // One Node.js version across every chip, so a version bump is one edit and the Mac and Windows builds agree.
  if (nodeVersions.size > 1) problems.push(`${rel}: the Node.js lines name ${nodeVersions.size} versions (${[...nodeVersions].join(", ")}); every Node.js line is at one version.`);
  const counted = new Set();
  for (const { program, chips, reader } of ONE_LINE_EACH) {
    for (const chip of chips) {
      const key = `${program} ${chip}`;
      counted.add(key);
      const count = seen[key] ?? 0;
      if (count !== 1) problems.push(`${rel}: has ${count} ${program} lines for ${chip}; it needs exactly one, which ${reader}.`);
    }
  }
  for (const [key, count] of Object.entries(seen)) {
    if (count > 1 && !counted.has(key)) problems.push(`${rel}: has ${count} lines for ${key}; one program has one line per chip.`);
  }
  return problems;
}

// The Windows shells that check for Node.js before it exists, and how each names the Node.js floor (one constant definition).
export const NODE_FLOOR_SHELLS = {
  [WINDOWS_SHELLS.cmd]: /^\s*set\s+"?NODE_FLOOR=([^"]*)"?\s*$/i,
  [WINDOWS_SHELLS.ps]: /^\s*\$NodeFloor\s*=\s*(.*?)\s*$/,
};
// The setup Module: its sentences name the floor too.
const SETUP_MODULE = "scripts/install/setup-check.mjs";

/** The floor the Windows shells name (`texts`: file -> text), as { floor, problems }: floor is null unless each names it exactly once, as a whole number, and all the same. */
export function nodeFloorProblems(texts) {
  const problems = [];
  const floors = {};
  for (const [rel, text] of Object.entries(texts)) {
    if (text === null) {
      problems.push(`${rel}: is missing`);
      continue;
    }
    const defs = codeLines(rel, text).flatMap(({ line }) => {
      const m = NODE_FLOOR_SHELLS[rel].exec(line);
      return m ? [m[1]] : [];
    });
    if (defs.length !== 1) problems.push(`${rel}: names the Node.js floor ${defs.length} times; it names it exactly once, and every comparison and sentence uses that name.`);
    else if (!/^\d+$/.test(defs[0])) problems.push(`${rel}: the Node.js floor is ${defs[0]}; it is a whole number, written plainly.`);
    else floors[rel] = Number(defs[0]);
  }
  const values = [...new Set(Object.values(floors))];
  if (values.length > 1) problems.push(`The Windows shells name different Node.js floors: ${Object.entries(floors).map(([rel, n]) => `${rel} ${n}`).join(", ")}. They name the same one.`);
  const floor = !problems.length && values.length === 1 ? values[0] : null;
  return { floor, problems };
}

// A Node.js version the words name: "Node.js 24 or newer", "Node.js (version 24 or newer)", "Node.js, version 24 or newer" (the Mac's question), "needs 24 or newer".
const FLOOR_LITERAL = /\bNode\.js,?\s+\(?(?:version\s+)?(\d+)\s+or\s+newer|\bneeds\s+(\d+)\s+or\s+newer/gi;
/** The lines of one file whose "Node.js <n> or newer" or "needs <n> or newer" names a number other than `floor`. */
export function floorLiteralProblems(rel, text, floor) {
  return codeLines(rel, text).flatMap(({ line, n }) =>
    [...line.matchAll(FLOOR_LITERAL)]
      .map((m) => Number(m[1] ?? m[2]))
      .filter((v) => v !== floor)
      .map((v) => `${rel}:${n}: names Node.js ${v} or newer, but the floor (the Windows shells' constant, the Mac installer's too) is ${floor}. Build the number from the floor's name, or write the floor.`),
  );
}

// ---- The harness's slot rule (#390): how many installer runs go at once ----

/**
 * What keeps tests/installer/run.ps1's slot count from drifting from the guide (tests/README.md, the installer harness): the script
 * reads MORDECAI_HARNESS_SLOTS once, with a default of 2; it checks the value is a whole number from 1 to 8 and stops with the
 * harness-error code (2) before any scenario runs, so a typo never means "no limit"; the semaphore's count is that number; the
 * waiting line names it. Reads the script's text without its comments, so the help block's words count for nothing.
 */
export function harnessSlotsProblems(rel, text) {
  const code = text
    .replace(/<#[\s\S]*?#>/g, "")
    .split(/\r?\n/)
    .filter((line) => !/^\s*#/.test(line))
    .join("\n");
  const problems = [];
  const read = code.search(/\$env:MORDECAI_HARNESS_SLOTS\b/);
  const make = code.search(/\[(?:System\.)?Threading\.Semaphore\]::new\(/);
  if (read < 0) problems.push(`${rel}: never reads $env:MORDECAI_HARNESS_SLOTS, so a computer with more cores can't run more than the default at once.`);
  if (!/\$slots\s*=\s*2\b/.test(code)) problems.push(`${rel}: has no default of 2 runs at once ($slots = 2), which a computer busy with other work needs when the variable isn't set.`);
  const between = read >= 0 && make > read ? code.slice(read, make) : "";
  if (!/-lt\s+1\b/.test(between) || !/-gt\s+8\b/.test(between)) {
    problems.push(`${rel}: doesn't check the number is from 1 to 8 (-lt 1, -gt 8), so a typo could mean no limit.`);
  }
  if (read >= 0 && make > read && !/\bexit 2\b/.test(between)) {
    problems.push(`${rel}: a value outside 1 to 8 must stop with exit 2 (the harness-error code) before the semaphore is made, naming what is allowed.`);
  }
  if (make < 0 || !/Semaphore\]::new\(\$slots,\s*\$slots,/.test(code)) problems.push(`${rel}: the semaphore's count must be $slots (Semaphore]::new($slots, $slots, $name)), not a number written out.`);
  else if (read > make) problems.push(`${rel}: reads MORDECAI_HARNESS_SLOTS after it makes the semaphore; the number must be read first.`);
  if (!/Waiting for a free slot[^\n]*\$slots/.test(code)) problems.push(`${rel}: the waiting line must name the number of runs at once ($slots), so a waiter knows why it waits.`);
  return problems;
}

// ---- The nineteenth rule: the Mac Update icon is written by a move ----

// A bash command line's words, with their quotes kept (a word in quotes stays one word).
const shWords = (text) => text.match(/"(?:[^"\\]|\\.)*"|'[^']*'|[^\s"']+(?:"(?:[^"\\]|\\.)*"|'[^']*'|[^\s"']*)*/g) ?? [];

/**
 * Where a Mac script (`rel`, `text`) writes an Update Mordecai.command other than by moving a file over it: an output redirect into it,
 * a copy onto it (cp, ditto, install, rsync) or tee. An icon is a word whose last path part is exactly "Update Mordecai.command", or a
 * variable the script sets to one. With `moves` true (install-mac.sh) it must also move a file over the setup folder's icon and over
 * the Desktop's (mv, last word).
 */
export function macIconWriteProblems(rel, text, { moves = false } = {}) {
  const code = codeLines(rel, text);
  const unquote = (word) => word.replace(/^(["'])(.*)\1$/, "$2");
  const ICON = /(^|\/)Update Mordecai\.command$/;
  const vars = new Map();
  for (const { line } of code) {
    for (const m of line.matchAll(/\b(\w+)=("[^"]*"|'[^']*'|\S+)/g)) if (ICON.test(unquote(m[2]))) vars.set(m[1], unquote(m[2]));
  }
  // The icon a word names, as its path, or null.
  const icon = (word) => {
    const w = unquote(word);
    const v = /^\$\{?(\w+)\}?$/.exec(w)?.[1];
    if (v !== undefined) return vars.get(v) ?? null;
    return ICON.test(w) ? w : null;
  };
  const problems = [];
  const moved = { setup: false, desktop: false };
  const why = "bash reads on in a running script at its old byte count, and setup writes this icon during its own run; write a hidden file beside it, make it runnable, and move it over the icon (the nineteenth rule)";
  for (const { line, n } of code) {
    for (const m of line.matchAll(/(?:^|[^0-9&<>])>>?\|?[ \t]*("[^"]*"|'[^']*'|[^\s;&|)<>]+)/g)) {
      if (icon(m[1])) problems.push(`${rel}:${n}: writes ${unquote(m[1])} with an output redirect into it; ${why}.`);
    }
    for (const part of line.split(/&&|\|\||;|\|/)) {
      const words = shWords(part.trim()).filter((w) => !/^[0-9]?>/.test(w));
      const at = words.findIndex((w) => /^(cp|ditto|install|rsync|tee|mv)$/.test(w));
      if (at < 0) continue;
      const tool = words[at];
      const args = words.slice(at + 1).filter((w) => !w.startsWith("-"));
      const targets = tool === "tee" ? args : args.slice(-1);
      for (const t of targets) {
        const named = icon(t);
        if (!named) continue;
        if (tool === "mv") moved[/(^|\/)Desktop\//.test(named) ? "desktop" : "setup"] = true;
        else problems.push(`${rel}:${n}: writes ${unquote(t)} with ${tool} onto it; ${why}.`);
      }
    }
  }
  if (moves && !moved.setup) problems.push(`${rel}: never moves a file over the setup folder's Update Mordecai.command; ${why}.`);
  if (moves && !moved.desktop) problems.push(`${rel}: never moves a file over the Desktop's Update Mordecai.command; ${why}.`);
  return problems;
}

// ---- The twenty-eighth rule: every listed Windows scenario runs on exactly one CI machine ----

// Problems with a split of `run.ps1 -List` text across the MACHINES machines: a listed name that runs on no machine or on more
// than one, a not-on-hosted name that runs at all, or a name no line lists. The names are read here on their own (the first
// word of each line), so the check never agrees with the split just because it shares its reading. `shareOf` is the split
// (ci-split.mjs's share); the self-tests hand it broken ones.
function splitProblems(listText, notOnHosted, shareOf = share, machines = MACHINES) {
  const names = listText.split(/\r?\n/).map((line) => line.trim().split(/\s+/)[0]).filter(Boolean);
  const left = new Set(notOnHosted.map((e) => e.scenario));
  const runsOn = new Map(names.map((n) => [n, []]));
  const problems = [];
  for (let k = 1; k <= machines; k++) {
    for (const n of shareOf(listText, notOnHosted, k, machines)) {
      if (runsOn.has(n)) runsOn.get(n).push(k);
      else problems.push(`machine ${k} of ${machines} runs ${n}, which the list doesn't name`);
    }
  }
  for (const [n, ks] of runsOn) {
    if (left.has(n)) { if (ks.length) problems.push(`${n} is on the not-on-hosted list, yet machine ${ks.join(" and ")} runs it`); }
    else if (ks.length !== 1) problems.push(`${n} runs on ${ks.length ? `machines ${ks.join(", ")}` : "no machine"}, not on exactly one`);
  }
  return problems;
}

// The CI workflow's Windows installer jobs: the plan job, whose output holds the machine numbers, and the Windows job.
const CI_WORKFLOW = ".github/workflows/ci.yml";
const WINDOWS_PLAN_JOB = "windows-plan";
const WINDOWS_JOB = "windows-installer";
// ci.yml's own layout, read by indentation (two spaces a level), with comment and blank lines dropped. Not a YAML parser: the
// rule holds the workflow to the layout it has, and a fixture of that layout proves each check.
const indentOf = (line) => line.length - line.trimStart().length;
const yamlLines = (text) => text.split(/\r?\n/).filter((line) => line.trim() && !/^\s*#/.test(line));
// The lines of `key:` at exactly `indent` spaces, the key's own line first, up to the next line at that indent or less; or null.
function yamlBlock(lines, key, indent) {
  const at = lines.findIndex((line) => line.startsWith(`${" ".repeat(indent)}${key}:`));
  if (at < 0) return null;
  const end = lines.findIndex((line, i) => i > at && indentOf(line) <= indent);
  return lines.slice(at, end < 0 ? lines.length : end);
}
// A job's steps, each a list of lines (its "- " line first).
function stepsOf(job) {
  const steps = [];
  for (const line of (yamlBlock(job, "steps", 4) ?? []).slice(1)) {
    if (/^ {6}- /.test(line)) steps.push([line]);
    else steps.at(-1)?.push(line);
  }
  return steps;
}

// The twenty-eighth rule's workflow half: the Windows job takes its machines from the plan job's output, which the CI split makes
// from its one constant; it runs the CI split for its own machine over the live run.ps1 -List and names no scenario itself;
// it checks out full history and tags; a red machine never cancels another; its share step's temporary folder is the runner's;
// and a machine that fails or is cancelled uploads the harness's logs from there.
function windowsJobProblems(text) {
  const jobs = yamlBlock(yamlLines(text), "jobs", 0) ?? [];
  const plan = yamlBlock(jobs, WINDOWS_PLAN_JOB, 2);
  const job = yamlBlock(jobs, WINDOWS_JOB, 2);
  if (!plan || !job) return [`${CI_WORKFLOW}: no job ${plan ? WINDOWS_JOB : WINDOWS_PLAN_JOB}; CI runs the Windows installer harness through the plan job and the Windows job (spec #394).`];
  const at = `${CI_WORKFLOW}, job ${WINDOWS_JOB}:`;
  const problems = [];
  const joined = (lines) => (lines ?? []).join("\n");

  const output = /^ {6}machines:\s*\$\{\{\s*steps\.([\w-]+)\.outputs\.machines\s*\}\}\s*$/m.exec(joined(yamlBlock(plan, "outputs", 4)));
  const planStep = output && stepsOf(plan).map(joined).find((step) => new RegExp(`^ {6}(- | {2})id:\\s*${output[1]}\\s*$`, "m").test(step));
  if (!planStep || !/node tests\/installer\/ci-split\.mjs machines\b/.test(planStep) || !/GITHUB_OUTPUT/.test(planStep)) {
    problems.push(`${CI_WORKFLOW}, job ${WINDOWS_PLAN_JOB}: its output machines must come from a step that writes node tests/installer/ci-split.mjs machines to $GITHUB_OUTPUT, so the count is MACHINES, the one constant.`);
  }
  if (!new RegExp(`^ {4}needs:.*\\b${WINDOWS_PLAN_JOB}\\b`, "m").test(joined(job))) problems.push(`${at} it must need ${WINDOWS_PLAN_JOB}, whose output holds the machine numbers.`);

  const strategy = yamlBlock(job, "strategy", 4) ?? [];
  const matrix = (yamlBlock(strategy, "matrix", 6) ?? []).slice(1);
  if (matrix.length !== 1 || !/^ {8}machine:\s*\$\{\{\s*fromJSON\(needs\.windows-plan\.outputs\.machines\)\s*\}\}\s*$/.test(matrix[0])) {
    problems.push(`${at} its matrix must be only machine: \${{ fromJSON(needs.${WINDOWS_PLAN_JOB}.outputs.machines) }}: the machines come from the plan job, never a fixed list, and the matrix names no scenario.`);
  }
  if (!strategy.some((line) => /^ {6}fail-fast:\s*false\s*$/.test(line))) problems.push(`${at} its strategy must set fail-fast: false, or GitHub cancels the other machines when one fails and their scenarios never run.`);

  const steps = stepsOf(job).map(joined);
  const checkouts = steps.filter((step) => /uses:\s*actions\/checkout@/.test(step));
  if (checkouts.length !== 1 || !/^\s+fetch-depth:\s*0\s*$/m.test(checkouts[0]) || !/^\s+fetch-tags:\s*true\s*$/m.test(checkouts[0])) {
    problems.push(`${at} its checkout must fetch full history and tags (fetch-depth: 0, fetch-tags: true): the scenarios that install an older release read its tag.`);
  }
  const byHand = job.filter((line) => /\brun\.ps1\b|-Scenario\b|--scenario\b/i.test(line));
  const shares = steps.filter((step) => /ci-split\.mjs\s+run\b/.test(step));
  if (byHand.length) problems.push(`${at} it names a scenario by hand (${byHand[0].trim()}); it runs only the CI split's share, which reads run.ps1 -List.`);
  else if (shares.length !== 1 || !/^\s+(- )?run:\s*node tests\/installer\/ci-split\.mjs run --machine \$\{\{\s*matrix\.machine\s*\}\}\s*$/m.test(shares[0])) {
    problems.push(`${at} one step must run node tests/installer/ci-split.mjs run --machine \${{ matrix.machine }}, this machine's share of the live run.ps1 -List.`);
  } else if (!["TEMP", "TMP"].every((name) => new RegExp(`^ {10}${name}:\\s*\\$\\{\\{\\s*runner\\.temp\\s*\\}\\}\\s*$`, "m").test(yamlBlock(shares[0].split("\n"), "env", 8)?.join("\n") ?? ""))) {
    // The harness writes its logs under the temporary folder (mordecai-harness), and the upload reads them from the runner's;
    // without both, the upload finds nothing and if-no-files-found: ignore would hide it.
    problems.push(`${at} the share step must set env TEMP: \${{ runner.temp }} and TMP: \${{ runner.temp }}, so the harness's logs land where the upload step reads them.`);
  }
  const ifLine = (step) => /^ {6}(- | {2})if:(.*)$/m.exec(step)?.[2] ?? "";
  if (!steps.some((step) => /uses:\s*actions\/upload-artifact@/.test(step) && /\bfailure\(\)/.test(ifLine(step)) && /\bcancelled\(\)/.test(ifLine(step)) && /\/mordecai-harness\//.test(step))) {
    problems.push(`${at} a step must upload the harness's logs (mordecai-harness) with actions/upload-artifact if: \${{ failure() || cancelled() }}, so a failed or stopped machine keeps its evidence.`);
  }
  return problems;
}

// The rules. Run only when the lint itself runs (the snapshot maker imports the extraction above).
function lint() {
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

  // The fourteenth rule's reading: where a Windows installer file first leaves plain ASCII, proven on samples every run.
  const ASCII_TESTS = [
    ["rem Keep this file plain ASCII.\r\nWrite-Host 'Setup stopped: no network.'\r\n", ""],
    ["rem one\r\nrem caf\u00e9", "line 2, column 8 (U+00E9)"],
    ["Write-Host 'a \u2013 b'", "line 1, column 15 (U+2013)"],
    ["\uFEFF@echo off", "line 1, column 1 (U+FEFF)"],
  ];
  for (const [text, want] of ASCII_TESTS) {
    if (nonAscii(text) !== want) failures.push(`self-test: expected ${want ? want : "plain ASCII"} for: ${JSON.stringify(text)} (got ${nonAscii(text) || "plain ASCII"})`);
  }
  if (asciiProblems("fixture.ps1", "a \u2013 b").length !== 1 || asciiProblems("fixture.mjs", "a \u2013 b").length !== 0) failures.push("self-test: the plain ASCII rule must hold a .ps1 to it and leave a .mjs alone");
  // The first two rules on one installer file's text: a download-and-run command line in any file, and for a Mac script (every
  // .sh file in scripts/install and its folders, and the .command file at the top) a bash 4+ feature.
  const fileProblems = (rel, text) => {
    const mac = /\.(sh|command)$/i.test(rel);
    return text.split(/\r?\n/).flatMap((line, i) => {
      const problems = [];
      if (isCradle(line)) problems.push(`${rel}:${i + 1}: PowerShell is given a download-and-run command line, which Defender blocks. Download to a file, then run it with -File.`);
      const hit = mac ? bash4Hit(line) : "";
      if (hit) problems.push(`${rel}:${i + 1}: bash 4+ feature (${hit}); macOS ships bash 3.2. Rewrite it, or if bash:3.2 runs the line fine, end it with "# bash4-ok: <reason>".`);
      return problems;
    });
  };

  // The scan, proven on a fixture tree every run: a file in a sub-folder of scripts/install, and one in a folder below that, is
  // held to both rules; the setup tool's lock folder, and a folder outside scripts/install, are left out.
  const fixtureApp = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-installer-scan-"));
  try {
    const cradleLine = SELF_TESTS[0][0];
    const bash4Line = BASH4_TESTS[0][0];
    const fixtureFiles = {
      "Install-Mordecai.cmd": "@echo off\n",
      "scripts/install/setup/module.sh": `${bash4Line}\n`,
      "scripts/install/setup/dialogs/ask.cmd": `${cradleLine}\n`,
      "scripts/install/cli/lock.sh": `${bash4Line}\n${cradleLine}\n`,
      "scripts/other/stray.sh": `${bash4Line}\n`,
    };
    // The files on disk are empty: the walk is what the disk proves, and the rules run on the text kept in memory, so no
    // download-and-run line is ever written to a file (Defender scans for one).
    for (const rel of Object.keys(fixtureFiles)) {
      fs.mkdirSync(path.dirname(path.join(fixtureApp, rel)), { recursive: true });
      fs.writeFileSync(path.join(fixtureApp, rel), "");
    }
    const scanned = installerFiles(fixtureApp);
    const want = ["Install-Mordecai.cmd", "scripts/install/setup/dialogs/ask.cmd", "scripts/install/setup/module.sh"];
    if (scanned.slice().sort().join() !== want.join()) failures.push(`self-test: the installer scan found ${scanned.join(", ")}, expected ${want.join(", ")}`);
    const found = scanned.flatMap((rel) => fileProblems(rel, fixtureFiles[rel]));
    if (found.length !== 2 || !found.some((p) => p.startsWith("scripts/install/setup/module.sh:1: bash 4+")) || !found.some((p) => p.startsWith("scripts/install/setup/dialogs/ask.cmd:1: PowerShell is given"))) {
      failures.push(`self-test: a file in a sub-folder must be held to the download-and-run rule and the bash 4 rule, got: ${JSON.stringify(found)}`);
    }
  } finally {
    fs.rmSync(fixtureApp, { recursive: true, force: true });
  }

  const files = installerFiles(APP);

  // Tenth rule on the real files, first: the later rules read frozen files by name, so a renamed one would stop them with a
  // stack trace before this message. Stop here with every failure so far.
  const frozenMissing = frozenFileProblems(FROZEN_FILES, (dir) => (fs.existsSync(path.join(APP, dir)) ? fs.readdirSync(path.join(APP, dir)) : []));
  if (frozenMissing.length) {
    console.error([...failures, ...frozenMissing].join("\n"));
    process.exit(1);
  }
  for (const rel of files) {
    const text = fs.readFileSync(path.join(APP, rel), "utf8");
    failures.push(...fileProblems(rel, text), ...asciiProblems(rel, text));
  }
  const macFiles = files.filter((f) => /\.(sh|command)$/i.test(f));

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
  // The contract snapshot (the ninth rule), made from Microsoft's pinned setup tool.
  let contract = null;
  try {
    contract = JSON.parse(fs.readFileSync(path.join(APP, CONTRACT_REL), "utf8"));
  } catch (error) {
    failures.push(`${CONTRACT_REL}: ${error.code === "ENOENT" ? "missing" : `not readable (${error.message})`}. Make it with node scripts/ms-contract.mjs, or commit the CI contract job's artifact.`);
  }
  // What Microsoft's setup tool prints on its error stream when a call fails (the installers run it with FORCE_COLOR=1): each
  // part of an error a red print of its own (util.styleText), a warning yellow. All of it made up but the snapshot's refusal.
  const red = (text) => `\x1b[31m${text}\x1b[39m\n`;
  const yellow = (text) => `\x1b[33m${text}\x1b[39m\n`;
  const SESSION = red("Session ID: 0f8e3c2a-1b4d-4e5f-8a9b-0c1d2e3f4a5b");
  // The "Microsoft said:" line keeps the reason of a multi-line print and hides private details (#284): the print's non-blank lines joined
  // in order with single spaces, stack frames dropped, hidePrivate's and the Git cleaner's rules applied, then cut at 300 (an AADSTS code the
  // cut would drop or split kept whole). The first is the tool's real two-print shape for "no developer environment" (made-up words).
  const NO_ENVIRONMENT =
    red("Failed to resolve a developer environment.\n  Could not provision a Developer environment for your tenant (status 403): Routing is off (fake).\nTo retry, run the same command again. Alternatively, pass --environment-id <id> to use a known environment.") +
    red("Command failed: app init.") + SESSION;
  const NO_ENVIRONMENT_SAID =
    "Failed to resolve a developer environment. Could not provision a Developer environment for your tenant (status 403): Routing is off (fake). To retry, run the same command again. Alternatively, pass --environment-id <id> to use a known environment.";
  const LONG_SERVICE_MESSAGE = "The service said no, and it said so at some length so that the line is long (fake). ".repeat(2).slice(0, 150);
  const LONG_PRINT = red(`Failed to resolve a developer environment.\n  Could not provision a Developer environment for your tenant (status 403): ${LONG_SERVICE_MESSAGE}\nTo retry, run the same command again. Alternatively, pass --environment-id <id> to use a known environment.`) + SESSION;
  const AADSTS_LATE = `${"A long first part of Microsoft's sentence. ".repeat(7).trim()} Details follow here: AADSTS50076 asks for more. ${"More words follow it. ".repeat(4).trim()}`;
  const MULTI_LINE_TESTS = [
    // the tool's real shape: the whole first print, the second print and the session line left out
    [NO_ENVIRONMENT, NO_ENVIRONMENT_SAID],
    // the same with a 150-character service message: at most 300, the first words first
    [LONG_PRINT, `${`Failed to resolve a developer environment. Could not provision a Developer environment for your tenant (status 403): ${LONG_SERVICE_MESSAGE} To retry, run the same command again. Alternatively, pass --environment-id <id> to use a known environment.`.slice(0, 297)}...`],
    // a stack frame in a print is dropped, a sentence that begins "at least" is kept
    [red("Couldn't run the step (fake).\n    at Object.run (C:\\fake\\cli.js:10:5)\n    at C:\\fake\\cli.js:11:7\nat least one connector was refused (fake).") + SESSION, "Couldn't run the step (fake). at least one connector was refused (fake)."],
    // one line holding an email and a web address
    [red("Couldn't sign megan@contoso.example in at https://login.fake-ms.invalid/authorize (fake).") + SESSION, "Couldn't sign <email> in at <address> (fake)."],
    // one AADSTS sentence with a made-up address and quoted account, provider and organization names: the names hidden, the code kept
    [red("AADSTS50020: User account 'megan@contoso.example' from identity provider 'https://sts.fake-ms.invalid/abc' does not exist in tenant 'Contoso' and cannot access the application 'Mordecai' (fake).") + SESSION,
      "AADSTS50020: User account '<name>' from identity provider '<name>' does not exist in tenant '<name>' and cannot access the application '<name>' (fake)."],
    // an apostrophe inside a word is no quote: only the quoted name is hidden
    [red("AADSTS700016: Microsoft's sign-in can't find the application 'Mordecai' in the directory (fake).") + SESSION, "AADSTS700016: Microsoft's sign-in can't find the application '<name>' in the directory (fake)."],
    // an AADSTS code after character 300 of a 400-character print is kept whole
    [red(AADSTS_LATE) + SESSION, `${AADSTS_LATE.slice(0, 300 - "... AADSTS50076".length).trimEnd()}... AADSTS50076`],
    // a made-up two-line Copilot Studio refusal (the closing message Ask Gestalt off shows)
    [red("The API 'shared_microsoftcopilotstudio' is blocked by your organization's data loss prevention (DLP) policy (fake).\n  Ask your admin to allow it (fake).") + SESSION,
      "The API 'shared_microsoftcopilotstudio' is blocked by your organization's data loss prevention (DLP) policy (fake). Ask your admin to allow it (fake)."],
    // no red print: the one line setup picks, cleaned
    ["Error: Cannot reach https://api.fake-ms.invalid/apps as megan@contoso.example (fake).\n", "Error: Cannot reach <address> as <email> (fake)."],
  ];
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
    // a flag the command doesn't take: commander's plain "error:" line (the fake prints the same)
    ["error: unknown option '--mordecai-stray'\n", "error: unknown option '--mordecai-stray'"],
    // the refusal of a command the tool doesn't know, as the contract snapshot recorded it from the pinned tool (NO_COLOR),
    // and as the installers get it (FORCE_COLOR: each line a red print): its first line, never the session line
    ...(contract ? [contract.probe.stderr, contract.probe.stderr.trimEnd().split("\n").map(red).join("")].map((text) => [text, contract.probe.stderr.split("\n")[0]]) : []),
    // cmd.exe couldn't find the tool to start: Windows' words, never "Microsoft said"
    ["'C:\\Users\\x\\.mordecai-setup\\node_modules\\.bin\\ms.cmd' is not recognized as an internal or external command,\r\noperable program or batch file.\r\n", ""],
    ["The system cannot find the path specified.\r\n", ""],
    // no colour and no error named: the last line that isn't a session line
    ["Something went wrong (fake).\nSession ID: 0f8e3c2a\n", "Something went wrong (fake)."],
    // colour codes, control characters and a spinner's carriage returns out; at most 300 characters on one line
    [red("\x1b[1mBold\x1b[22m and \x07plain (fake)."), "Bold and plain (fake)."],
    [red("x".repeat(400)), `${"x".repeat(297)}...`],
    ...MULTI_LINE_TESTS,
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
  // What Git said when setup's upload failed (setup-check.mjs gitSaid, git-retry, upload-stop): the cause, the one line a stop
  // quotes after "Git said:" with private details hidden, and whether setup uploads once more. The lines are Git's and Git
  // Credential Manager's own wording (Git 2.51; Credential Manager 2.9 and 3, which wraps at 80 columns when its error stream is
  // captured, as wrap80 in the harness's stand-in helper plays it); the addresses, ids, accounts and names in them are made up.
  const HOST = "https://contoso-dev.crm.dynamics.com";
  const REPO_URL = `${HOST}/api/git/5a1c7e6b-2f3d-4c8a-9b1e-0d2c3b4a5f6e/mordecai.git`;
  const NO_PROMPT = `fatal: could not read Username for '${HOST}': terminal prompts disabled\n`;
  const AADSTS_53003 =
    "fatal: invalid_grant: AADSTS53003: Access has been blocked by Conditional Access policies. The access policy does not allow token issuance. Trace ID: 0f8e3c2a-1b4d-4e5f-8a9b-0c1d2e3f4a5b Correlation ID: 9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d Timestamp: 2026-12-10 09:41:07Z [https://login.microsoftonline.com/error?code=53003]";
  const AADSTS_53003_SAID =
    "fatal: invalid_grant: AADSTS53003: Access has been blocked by Conditional Access policies. The access policy does not allow token issuance. Timestamp: 2026-12-10 09:41:07Z [<address>]";
  // A grant that expired from inactivity, next to the host's refusal of the token Git sent: tried once more, as any refused sign-in.
  const AADSTS_700082 =
    "fatal: invalid_grant: AADSTS700082: The refresh token has expired due to inactivity. The token was issued on 2026-09-01T10:00:00.0000000Z and was inactive for 90.00:00:00. Trace ID: 0f8e3c2a-1b4d-4e5f-8a9b-0c1d2e3f4a5b Correlation ID: 9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d Timestamp: 2026-12-10 09:41:07Z";
  const QUIT_UNDER_USER_FOLDER = "fatal: credential helper 'C:/Users/ana.lopez/AppData/Local/Programs/Git/mingw64/bin/git-credential-manager.exe' told us to quit\n";
  const GIT_SAID_TESTS = [
    // The sign-in window closed: Credential Manager 3 says so on an info: line, then Git quits naming the helper by its path.
    ["window closed (Credential Manager 3)", `info: opening browser to complete authentication...\ninfo: user cancelled the credential request.\n${QUIT_UNDER_USER_FOLDER}`,
      { cause: "window-closed", line: "info: user cancelled the credential request.", retry: "" }],
    // Credential Manager 2.9 has Git fall back to its console prompt, whose last line reads like a refused sign-in.
    ["window closed (Credential Manager 2.9), console prompt on", `fatal: User cancelled dialog.\nfatal: Authentication failed for '${REPO_URL}/'\n`,
      { cause: "window-closed", line: "fatal: User cancelled dialog.", retry: "" }],
    ["window closed (Credential Manager 2.9), console prompt off", `fatal: User cancelled dialog.\n${NO_PROMPT}`, { cause: "window-closed", line: "fatal: User cancelled dialog.", retry: "" }],
    ["code window closed", `fatal: User canceled device code authentication\n${NO_PROMPT}`,
      { cause: "window-closed", line: "fatal: User canceled device code authentication", retry: "" }],
    // Only the quit line: it names the helper by its configured path, under a user folder, so it is never the line.
    ["only the helper's quit line", QUIT_UNDER_USER_FOLDER, { cause: "window-closed", line: "", retry: "" }],
    // The organization blocked the sign-in: the Microsoft error code and its wording stay, the trace and correlation ids go.
    ["sign-in blocked", `${AADSTS_53003}\n${NO_PROMPT}`, { cause: "blocked", line: AADSTS_53003_SAID, retry: "" }],
    ["sign-in blocked, wrapped at 80 columns", `${wrap80(AADSTS_53003)}\n${NO_PROMPT}`, { cause: "blocked", line: AADSTS_53003_SAID, retry: "" }],
    // The retry rule reads Git's refusal, whatever the code: "Authentication failed for" with no window closed is tried once more.
    ["sign-in blocked, then the host refused", `${AADSTS_53003}\nfatal: Authentication failed for '${REPO_URL}/'\n`, { cause: "blocked", line: AADSTS_53003_SAID, retry: "sign-in" }],
    // A Microsoft error sentence naming the account, the identity provider, the organization and the application in quotes. The
    // account belongs to another organization: the Manager signed in as a different account, so it is theirs to fix, not IT's.
    ["an organization's name in a Microsoft error",
      `${wrap80("fatal: invalid_grant: AADSTS50020: User account 'ana.lopez@fabrikam.example' from identity provider 'https://sts.windows.net/3c1d2e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f/' does not exist in tenant 'Contoso Pharmaceuticals' and cannot access the application '7e2a9c41-0b3d-4f58-a6e1-2c9d8b7f3a10'(Power Platform CLI - pac) in that tenant. Trace ID: 0f8e3c2a-1b4d-4e5f-8a9b-0c1d2e3f4a5b Correlation ID: 9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d Timestamp: 2026-12-10 09:41:07Z")}\n${NO_PROMPT}`,
      { cause: "refused", line: "fatal: invalid_grant: AADSTS50020: User account '<name>' from identity provider '<name>' does not exist in tenant '<name>' and cannot access the application '<name>'(Power Platform CLI - pac) in that tenant. Timestamp: 2026-12-10 09:41:07Z", retry: "" }],
    // A grant that expired or was revoked (inactivity, a password change) is a refused sign-in, not the organization's block;
    // next to the host's refusal of the token Git sent, setup tries once more, as for any refused sign-in.
    ["an expired grant, then the host refused", `${wrap80(AADSTS_700082)}\nfatal: Authentication failed for '${REPO_URL}/'\n`,
      { cause: "refused", line: "fatal: invalid_grant: AADSTS700082: The refresh token has expired due to inactivity. The token was issued on 2026-09-01T10:00:00.0000000Z and was inactive for 90.00:00:00. Timestamp: 2026-12-10 09:41:07Z", retry: "sign-in" }],
    // The browser came back without a sign-in code: the browser page says why.
    ["browser sign-in refused", `fatal: Missing 'code' in response.\n${NO_PROMPT}`, { cause: "browser-refused", line: "fatal: Missing 'code' in response.", retry: "" }],
    // Signed in, and the Git host refused the token: tried once more (a stored token that expired, a fresh one refused once).
    ["refused after sign-in", `fatal: Authentication failed for '${REPO_URL}/'\n`, { cause: "refused", line: "fatal: Authentication failed for '<address>'", retry: "sign-in" }],
    ["forbidden after sign-in, with an account in the address", `fatal: unable to access 'https://ana.lopez@contoso-dev.crm.dynamics.com/api/git/5a1c7e6b-2f3d-4c8a-9b1e-0d2c3b4a5f6e/mordecai.git/': The requested URL returned error: 403\n`,
      { cause: "refused", line: "fatal: unable to access '<address>': The requested URL returned error: 403", retry: "" }],
    // A 401 line before Git's own "Authentication failed for": the host refused the sign-in, so setup tries once more, and the
    // line quoted is Git's.
    ["a 401 line, then the host refused", `error: The requested URL returned error: 401\nfatal: Authentication failed for '${REPO_URL}/'\n`,
      { cause: "refused", line: "fatal: Authentication failed for '<address>'", retry: "sign-in" }],
    // Microsoft's checks turned the upload down: their reason, kept; a check that timed out is tried once more.
    ["rejected by a check", `remote: Checking the upload (fake)...\nTo ${REPO_URL}\n ! [remote rejected] HEAD -> main (VS403654: The push was rejected: the app package is larger than 50 MB.)\nerror: failed to push some refs to '${REPO_URL}'\n`,
      { cause: "rejected", line: "! [remote rejected] HEAD -> main (VS403654: The push was rejected: the app package is larger than 50 MB.)", retry: "", timedOut: false }],
    ["rejected by a check that timed out", `To ${REPO_URL}\n ! [remote rejected] HEAD -> main (VS403700: The validation check timed out. Try the push again.)\nerror: failed to push some refs to '${REPO_URL}'\n`,
      { cause: "rejected", line: "! [remote rejected] HEAD -> main (VS403700: The validation check timed out. Try the push again.)", retry: "check-timeout", timedOut: true }],
    // Microsoft's copy already has a commit this computer doesn't: Git's own hints follow, and never the closing line.
    ["Microsoft's copy has changes", `To ${REPO_URL}\n ! [rejected]        HEAD -> main (fetch first)\nerror: failed to push some refs to '${REPO_URL}'\nhint: Updates were rejected because the remote contains work that you do not\nhint: have locally. This is usually caused by another repository pushing to\nhint: the same ref. If you want to integrate the remote changes, use\nhint: 'git pull' before pushing again.\nhint: See the 'Note about fast-forwards' in 'git push --help' for details.\n`,
      { cause: "behind", line: "! [rejected] HEAD -> main (fetch first)", retry: "" }],
    ["Microsoft's copy has other changes", `To ${REPO_URL}\n ! [rejected]        HEAD -> main (non-fast-forward)\nerror: failed to push some refs to '${REPO_URL}'\n`,
      { cause: "behind", line: "! [rejected] HEAD -> main (non-fast-forward)", retry: "" }],
    // The upload was cut off on the way.
    ["cut off", "error: RPC failed; curl 56 Recv failure: Connection was reset\nsend-pack: unexpected disconnect while reading sideband packet\nfatal: the remote end hung up unexpectedly\nEverything up-to-date\n",
      { cause: "cut-off", line: "error: RPC failed; curl 56 Recv failure: Connection was reset", retry: "" }],
    ["cut off, an empty reply", "error: RPC failed; curl 52 Empty reply from server\nsend-pack: unexpected disconnect while reading sideband packet\nfatal: the remote end hung up unexpectedly\n",
      { cause: "cut-off", line: "error: RPC failed; curl 52 Empty reply from server", retry: "" }],
    // Microsoft couldn't be reached: the host's name is hidden where Git names it bare.
    ["couldn't reach Microsoft", `fatal: unable to access '${REPO_URL}/': Could not resolve host: contoso-dev.crm.dynamics.com\n`,
      { cause: "unreachable", line: "fatal: unable to access '<address>': Could not resolve host: <address>", retry: "" }],
    ["couldn't connect", `fatal: unable to access '${REPO_URL}/': Failed to connect to contoso-dev.crm.dynamics.com port 443 after 21045 ms: Could not connect to server\n`,
      { cause: "unreachable", line: "fatal: unable to access '<address>': Failed to connect to <address> port 443 after 21045 ms: Could not connect to server", retry: "" }],
    // The run's proxy is a closed port (Git 2.51 against the harness's held port): still couldn't reach Microsoft.
    ["couldn't connect to the run's proxy", "fatal: unable to access 'https://git.fake-ms.invalid/abc.git/': Failed to connect to 127.0.0.1 port 1 after 2012 ms: Could not connect to server\n",
      { cause: "unreachable", line: "fatal: unable to access '<address>': Failed to connect to <address> port 1 after 2012 ms: Could not connect to server", retry: "" }],
    // A proxy answered and refused, or asked for a sign-in (#377, #382): Git 2.51's lines against the stand-in Git host's proxy in
    // sign-in (407) and refuse (403), and the older curl's and the aborted tunnel's wording.
    ["a proxy asked for a sign-in", "fatal: unable to access 'https://git.fake-ms.invalid/abc.git/': CONNECT tunnel failed, response 407\n",
      { cause: "proxy-refused", line: "fatal: unable to access '<address>': CONNECT tunnel failed, response 407", retry: "" }],
    ["a proxy refused", "fatal: unable to access 'https://git.fake-ms.invalid/abc.git/': CONNECT tunnel failed, response 403\n",
      { cause: "proxy-refused", line: "fatal: unable to access '<address>': CONNECT tunnel failed, response 403", retry: "" }],
    ["a proxy asked for a sign-in (an older curl)", `fatal: unable to access '${REPO_URL}/': Received HTTP code 407 from proxy after CONNECT\n`,
      { cause: "proxy-refused", line: "fatal: unable to access '<address>': Received HTTP code 407 from proxy after CONNECT", retry: "" }],
    ["a proxy aborted the tunnel", `fatal: unable to access '${REPO_URL}/': Proxy CONNECT aborted\n`,
      { cause: "proxy-refused", line: "fatal: unable to access '<address>': Proxy CONNECT aborted", retry: "" }],
    // Anything else: the line Git named the cause on, never the closing "failed to push" line; paths under a user folder and
    // email addresses hidden.
    ["unknown", `error: src refspec main does not match any\nerror: failed to push some refs to '${REPO_URL}'\n`, { cause: "unknown", line: "error: src refspec main does not match any", retry: "" }],
    // A refusal Git names a reason for that no cause above reads: that line, with its reason, never the closing line.
    ["unknown, a rejection for another reason", `To ${REPO_URL}\n ! [rejected]        HEAD -> main (stale info)\nerror: failed to push some refs to '${REPO_URL}'\n`,
      { cause: "unknown", line: "! [rejected] HEAD -> main (stale info)", retry: "" }],
    ["unknown, the remote failed to report", `To ${REPO_URL}\n ! [remote failure]    HEAD -> main (remote failed to report status)\nerror: failed to push some refs to '${REPO_URL}'\n`,
      { cause: "unknown", line: "! [remote failure] HEAD -> main (remote failed to report status)", retry: "" }],
    // Only the lines that name the address: nothing to quote.
    ["unknown, only the closing lines", `To ${REPO_URL}\nerror: failed to push some refs to '${REPO_URL}'\n`, { cause: "unknown", line: "", retry: "" }],
    ["unknown, a path under a user folder", "fatal: could not open 'C:/Users/Zoë Núñez/Documents/Mordecai-1.15.4/.git/packed-refs' for writing: Permission denied\n",
      { cause: "unknown", line: "fatal: could not open '<user folder>' for writing: Permission denied", retry: "" }],
    ["unknown, a Mac path and an email address", "error: remote: user ana.lopez@contoso.example may not write to /Users/ana/Mordecai/.git (fake)\n",
      { cause: "unknown", line: "error: remote: user <email> may not write to <user folder> (fake)", retry: "" }],
    ["colour codes and a long line", `\x1b[31mfatal: ${"x".repeat(400)}\x1b[0m\n`, { cause: "unknown", line: `fatal: ${"x".repeat(290)}...`, retry: "" }],
    ["nothing", "", { cause: "unknown", line: "", retry: "" }],
  ];
  for (const [what, text, want] of GIT_SAID_TESTS) {
    const got = gitSaid(text);
    const fields = Object.keys(want);
    if (fields.some((k) => got?.[k] !== want[k])) {
      failures.push(`self-test: gitSaid (${what}) gave ${JSON.stringify(Object.fromEntries(fields.map((k) => [k, got?.[k]])))}, expected ${JSON.stringify(want)}`);
    }
  }
  // The stop a failed upload ends in: whose move it is in plain words, then "Git said:" and the line. The refused stop names the
  // account setup signed in with, or says which account to use when setup doesn't know it; Microsoft's copy never says to force.
  // No proxy setting: the default reading reads the real computer's proxy.
  const stopFor = (n, account = "") => uploadStop(GIT_SAID_TESTS.find(([what]) => what === n)[1], account, { reading: { kind: "none", address: "", leaveOut: [] } });
  const STOP_TESTS = [
    ["window closed (Credential Manager 3)", "", /^Couldn't upload your copy to Microsoft\. The Git Credential Manager sign-in window was closed[\s\S]*asks you to sign in once more[\s\S]*Git said: info: user cancelled the credential request\.$/],
    // A Conditional Access block is the IT admin's move; an account of another organization (AADSTS50020) is the Manager's.
    ["sign-in blocked", "ana@contoso.example", /Your organization blocked this sign-in[\s\S]*IT admin[\s\S]*Git said: fatal: invalid_grant: AADSTS53003: /, /different account|ana@contoso/],
    ["an organization's name in a Microsoft error", "ana@contoso.example", /different account than ana@contoso\.example[\s\S]*sign in as ana@contoso\.example[\s\S]*Git said: fatal: invalid_grant: AADSTS50020: /, /organization blocked|IT admin/],
    ["browser sign-in refused", "", /browser sign-in didn't finish[\s\S]*browser page[\s\S]*Git said: fatal: Missing 'code' in response\.$/],
    ["refused after sign-in", "ana@contoso.example", /different account[\s\S]*ana@contoso\.example[\s\S]*Git said: fatal: Authentication failed for '<address>'$/],
    ["refused after sign-in", "", /the same work or school account you used at the start/],
    ["rejected by a check", "", /Microsoft's checks rejected the upload[\s\S]*Git said: ! \[remote rejected\] HEAD -> main \(VS403654: /],
    ["Microsoft's copy has changes", "", /Microsoft's copy of this app already has changes this computer doesn't have[\s\S]*Git said: ! \[rejected\] HEAD -> main \(fetch first\)$/],
    ["cut off", "", /couldn't finish sending[\s\S]*IT admin[\s\S]*Git said: error: RPC failed/],
    ["couldn't reach Microsoft", "", /couldn't reach Microsoft[\s\S]*IT admin/],
    // A proxy that refused or asked for a sign-in: the proxy sentence (IT's move), whatever the run's proxy variables (#382).
    ["a proxy asked for a sign-in", "", /^Couldn't upload your copy to Microsoft\. This computer is set to use a proxy, and the connection through it failed\.[\s\S]*block Git's upload to Microsoft\. Show them the line below\. Running setup again[\s\S]*Git said: fatal: unable to access '<address>': CONNECT tunnel failed, response 407$/],
    ["a proxy refused", "", /^Couldn't upload your copy to Microsoft\. This computer is set to use a proxy[\s\S]*Git said: fatal: unable to access '<address>': CONNECT tunnel failed, response 403$/],
    ["unknown", "", /^Couldn't upload your copy to Microsoft\.[\s\S]*Git said: error: src refspec main does not match any$/],
    ["unknown, the remote failed to report", "", /Git said: ! \[remote failure\] HEAD -> main \(remote failed to report status\)$/, /failed to push/],
    ["only the helper's quit line", "", /sign-in window was closed(?![\s\S]*Git said)/],
  ];
  for (const [n, account, want, notWant] of STOP_TESTS) {
    const got = stopFor(n, account);
    if (!want.test(got)) failures.push(`self-test: uploadStop (${n}${account ? `, ${account}` : ""}) gave ${JSON.stringify(got)}, expected ${want}`);
    if (notWant?.test(got)) failures.push(`self-test: uploadStop (${n}${account ? `, ${account}` : ""}) gave ${JSON.stringify(got)}, which must not match ${notWant}`);
    // Every upload stop says running setup again rebuilds before it uploads, and none says to force anything.
    if (!/builds the app again[\s\S]*then uploads/.test(got)) failures.push(`self-test: uploadStop (${n}) never says running again builds the app before it uploads: ${JSON.stringify(got)}`);
    if (/\bforce\b/i.test(got)) failures.push(`self-test: uploadStop (${n}) says to force: ${JSON.stringify(got)}`);
  }
  // Whether setup uploads once more after a failed upload, and what the window shows first (setup-check.mjs uploadRetry): each
  // kind once a run, a refused sign-in at once, a check that timed out after UPLOAD_RETRY_WAIT_SECONDS; never after a closed window.
  const SIGN_IN_AGAIN = { kind: "sign-in", wait: 0, says: "Microsoft refused the sign-in Git used (a saved sign-in may have expired), so setup tries the upload once more." };
  const CHECK_AGAIN = { kind: "check-timeout", wait: UPLOAD_RETRY_WAIT_SECONDS, says: "A check on Microsoft's side timed out, so setup tries the upload once more in a few seconds." };
  if (!(UPLOAD_RETRY_WAIT_SECONDS > 0 && UPLOAD_RETRY_WAIT_SECONDS <= 30)) failures.push(`self-test: UPLOAD_RETRY_WAIT_SECONDS is ${UPLOAD_RETRY_WAIT_SECONDS}, not a brief wait (1 to 30 seconds)`);
  const gitText = (n) => GIT_SAID_TESTS.find(([what]) => what === n)[1];
  const RETRY_TESTS = [
    ["refused after sign-in", [], SIGN_IN_AGAIN],
    ["refused after sign-in", ["sign-in"], null],
    ["rejected by a check that timed out", [], CHECK_AGAIN],
    ["rejected by a check that timed out", ["sign-in"], CHECK_AGAIN],
    ["rejected by a check that timed out", ["check-timeout"], null],
    ["window closed (Credential Manager 2.9), console prompt on", [], null],
    ["rejected by a check", [], null],
  ];
  for (const [n, tried, want] of RETRY_TESTS) {
    const got = uploadRetry(gitText(n), tried);
    if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`self-test: uploadRetry (${n}, tried ${JSON.stringify(tried)}) gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
  }
  // The words before the upload (setup-check.mjs uploadWords), for the window setup runs in and the account it signed in with: on a
  // first install the lead line and the advice (one line in the window, two paragraphs in a dialog), on an update one line.
  const UPLOAD_LEAD = "Next, setup uploads your copy to Microsoft.";
  const advice = (signInAs, window) =>
    `Git may ask you to sign in once more, in a small window named Git Credential Manager. If it does, choose "Sign in with your browser" and ${signInAs}. Don't close the small window: come back to ${window} when the browser says the sign-in worked.`;
  const updateLine = (signInAs) =>
    `Git may ask you to sign in again, in a small window named Git Credential Manager: choose "Sign in with your browser", ${signInAs}, and leave the small window open until the browser says the sign-in worked.`;
  const SAME_ACCOUNT = "sign in with the same work or school account you used at the start";
  const WORDS_TESTS = [
    [["first", "the black window", "ana@contoso.example"], [UPLOAD_LEAD, advice("sign in as ana@contoso.example", "the black window")]],
    [["first", "the Terminal window", ""], [UPLOAD_LEAD, advice(SAME_ACCOUNT, "the Terminal window")]],
    [["first", "this window", 'x" & del %TEMP%'], [UPLOAD_LEAD, advice(SAME_ACCOUNT, "this window")]], // never a name a shell would read
    [["update", "the black window", "ana@contoso.example"], [updateLine("sign in as ana@contoso.example")]],
    [["update", "the Terminal window", ""], [updateLine(SAME_ACCOUNT)]],
  ];
  for (const [args, want] of WORDS_TESTS) {
    const got = uploadWords(...args);
    if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`self-test: uploadWords(${args.map((a) => JSON.stringify(a)).join(", ")}) gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
  }
  // The commands the PowerShell and Mac installers run: git-retry [<kinds already tried>] prints "<kind> <seconds to wait> <line to
  // show>" (exit 0) or nothing (exit 1); upload-stop [<account>] prints the stop's text; upload-words <first|update> <window>
  // [<account>] prints the words, one paragraph a line.
  {
    const check = (args, input = "") => spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), ...args], { input, encoding: "utf8" });
    const line = (r) => `${r.kind} ${r.wait} ${r.says}\n`;
    for (const [n, tried, want] of [
      ["refused after sign-in", [], line(SIGN_IN_AGAIN)],
      ["refused after sign-in", ["sign-in"], ""],
      ["rejected by a check that timed out", [], line(CHECK_AGAIN)],
      ["rejected by a check that timed out", ["sign-in", "check-timeout"], ""],
      ["rejected by a check that timed out", ["sign-in check-timeout"], ""], // the Mac hands the kinds tried as one word list
      ["window closed (Credential Manager 3)", [], ""],
    ]) {
      const run = check(["git-retry", ...tried], gitText(n));
      const ok = want ? run.status === 0 && run.stdout === want : run.status === 1 && run.stdout === "";
      if (!ok) failures.push(`self-test: setup-check.mjs git-retry ${tried.join(" ")} (${n}) gave exit ${run.status} and ${JSON.stringify(run.stdout)}`);
    }
    const run = check(["upload-stop", "ana@contoso.example"], gitText("refused after sign-in"));
    if (run.status !== 0 || run.stdout !== `${uploadStop(gitText("refused after sign-in"), "ana@contoso.example")}\n`) {
      failures.push(`self-test: setup-check.mjs upload-stop gave exit ${run.status} and ${JSON.stringify(run.stdout)}`);
    }
    for (const [args, want] of WORDS_TESTS.slice(0, 2).concat(WORDS_TESTS.slice(3))) {
      const words = check(["upload-words", ...args]);
      if (words.status !== 0 || words.stdout !== `${want.join("\n")}\n`) failures.push(`self-test: setup-check.mjs upload-words ${args.join(" ")} gave exit ${words.status} and ${JSON.stringify(words.stdout)}`);
    }
    const unknown = check(["upload-words", "later", "the black window"]);
    if (unknown.status !== 2) failures.push(`self-test: setup-check.mjs upload-words later gave exit ${unknown.status}, not 2 (usage)`);
  }
  // The earlier-publish question (setup-check.mjs earlierPublish, earlier-publish; spec #344, ticket #347): on a run about to register,
  // when the setup folder records an earlier publish. Made-up folders under a scratch folder; the icon place from the icon files that
  // exist (the harness's MORDECAI_SHORTCUT_DIR on Windows, HOME's Desktop on the Mac); folders compared by real path, without case.
  {
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-earlier-publish-"));
    const ORIGINAL = "00000000-0000-4000-8000-0000000000aa";
    try {
      const made = (...parts) => {
        const dir = path.join(scratch, ...parts);
        fs.mkdirSync(dir, { recursive: true });
        return dir;
      };
      const write = (file, text) => {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, text);
      };
      let n = 0;
      // A case of its own: a setup folder, the folder published from (recorded in app-dir unless `record` says otherwise), this app folder
      // (with the release's ms.config.json, carrying the original app id, unless `config` says otherwise) and the icon stand-ins.
      const setUp = ({ record = "published", installed = true, config = "original", winIcons = [], macIcons = false } = {}) => {
        n += 1;
        const base = made(`case ${n}`);
        const setup = made(`case ${n}`, "Setup");
        const published = made(`case ${n}`, "Zo\u00eb (published)", "Mordecai");
        const app = made(`case ${n}`, "Downloads", "Mordecai second copy");
        if (installed) write(path.join(setup, "installed-version"), "1.15.4");
        const recorded = record === "published" ? published : record === "gone" ? path.join(base, "moved away", "Mordecai") : record === "this" ? app : typeof record === "string" ? record : "";
        if (recorded) write(path.join(setup, "app-dir"), recorded);
        if (config === "original") write(path.join(app, "ms.config.json"), `{ "appId": "${ORIGINAL}" }\n`);
        if (config === "own") write(path.join(app, "ms.config.json"), '{ "appId": "11111111-2222-4333-8444-555555555555" }\n');
        const shortcuts = made(`case ${n}`, "shortcuts");
        for (const place of winIcons) write(path.join(shortcuts, place === "desktop" ? "Desktop" : "Programs", "Update Mordecai.lnk"), "");
        const home = made(`case ${n}`, "home");
        if (macIcons) write(path.join(home, "Desktop", "Update Mordecai.command"), "");
        return { setup, published, app, recorded, env: { MORDECAI_SHORTCUT_DIR: shortcuts, HOME: home } };
      };
      const ask = (c, route) => earlierPublish({ setupFolder: c.setup, appFolder: c.app, originalAppId: ORIGINAL, route, env: c.env });
      const eqText = (what, got, want) => {
        if (got !== want) failures.push(`self-test: earlierPublish, ${what}: got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
      };
      const SECOND = "Going on makes a second app, with a new link, and the people who use the first one won't get this version.";
      const stillThere = (c, update) =>
        `This computer already published Mordecai, from the folder ${c.recorded}. ${SECOND}\n\n` +
        `To update the Mordecai you already published, choose Stop here, then double-click ${update}` +
        `${update.includes("\n") ? "\n" : ". "}Or copy everything in this folder into ${c.recorded} except ms.config.json, the generated folder and gestalt.config.json, then double-click Install-Mordecai there.`;
      const folderGone = (c) =>
        `This computer already published Mordecai, from the folder ${c.recorded}, which isn't there any more. ${SECOND}\n\n` +
        "If you moved that folder, choose Stop here, then double-click Install-Mordecai in the folder you moved it to: it updates the app you already published.\n\n" +
        "If you deleted it, choose Stop here, double-click Uninstall Mordecai, then install Mordecai the way you did the first time. If setup then lists an app you published before, choose it to keep its link.";
      const noFolder =
        `This computer already published Mordecai. ${SECOND}\n\n` +
        "To update the Mordecai you already published, choose Stop here, then copy everything in this folder into the folder you published from, except ms.config.json, the generated folder and gestalt.config.json, and double-click Install-Mordecai there.";
      const thisFolder =
        `This computer already published Mordecai from this folder, but its ms.config.json, the file that says which app it is, was replaced or removed. ${SECOND}\n\n` +
        "If you have a copy of that file, choose Stop here, put it back in this folder, then double-click Install-Mordecai again.";

      // No record, or a run that isn't about to register: no question.
      for (const route of ["ps", "node", "mac"]) {
        if (ask(setUp({ record: "", installed: false }), route) !== null) failures.push(`self-test: earlierPublish (${route}) asked though the setup folder records no earlier publish`);
        if (ask(setUp({ config: "own" }), route) !== null) failures.push(`self-test: earlierPublish (${route}) asked though this folder has its own ms.config.json (an update, or a run that already registered)`);
      }
      // Variant 1, the folder still there: where Update Mordecai is, from the icon files that exist (four Windows states, two Mac states).
      const WIN_PLACES = [
        [[], null],
        [["desktop"], "the Update Mordecai icon on your desktop"],
        [["programs"], "the Update Mordecai icon in the Start menu"],
        [["desktop", "programs"], "the Update Mordecai icon on your desktop or in the Start menu"],
      ];
      for (const [winIcons, update] of WIN_PLACES) {
        for (const route of ["ps", "node"]) {
          const c = setUp({ winIcons });
          const want = stillThere(c, update ?? `Update Mordecai in this folder:\n${c.setup}`);
          const got = ask(c, route);
          eqText(`the folder still there, ${route}, Windows icons [${winIcons.join(", ")}]`, got?.text, want);
          if (JSON.stringify(got?.answers) !== JSON.stringify(["Stop here", "Make a second app, with a new link"])) failures.push(`self-test: earlierPublish's answers are ${JSON.stringify(got?.answers)}`);
        }
      }
      for (const macIcons of [true, false]) {
        const c = setUp({ macIcons, winIcons: ["desktop", "programs"] });
        eqText(`the folder still there, mac, desktop icon ${macIcons}`, ask(c, "mac")?.text, stillThere(c, macIcons ? "the Update Mordecai icon on your desktop" : `Update Mordecai in this folder:\n${c.setup}`));
      }
      // Variants 2 to 4, with Windows and Mac words (the same sentences: no icon place in them, Install-Mordecai on both).
      for (const route of ["ps", "node", "mac"]) {
        const gone = setUp({ record: "gone" });
        eqText(`the folder gone, ${route}`, ask(gone, route)?.text, folderGone(gone));
        eqText(`no folder recorded, ${route}`, ask(setUp({ record: "" }), route)?.text, noFolder);
        eqText(`the recorded folder is this one, its ms.config.json absent, ${route}`, ask(setUp({ record: "this", config: "none" }), route)?.text, thisFolder);
        eqText(`the recorded folder is this one, its ms.config.json the original author's, ${route}`, ask(setUp({ record: "this" }), route)?.text, thisFolder);
      }
      // Variant 4's way to run setup again is rerunWords', for the way the Manager came in (MORDECAI_ENTRY): the Mac's Terminal line here.
      const lineCase = setUp({ record: "this" });
      eqText(
        "the recorded folder is this one, from the Mac's Terminal line",
        earlierPublish({ setupFolder: lineCase.setup, appFolder: lineCase.app, originalAppId: ORIGINAL, route: "mac", env: { ...lineCase.env, MORDECAI_ENTRY: "terminal-line" } })?.text,
        thisFolder.replace("then double-click Install-Mordecai again.", `then paste the Terminal line again, or double-click Install-Mordecai in your Mordecai folder ("${lineCase.app}").`),
      );
      // app-dir alone records a publish too, and installed-version alone gives the no-folder variant.
      const appDirOnly = setUp({ installed: false, record: "gone" });
      eqText("app-dir with no installed-version", ask(appDirOnly, "ps")?.text, folderGone(appDirOnly));
      // Folders that differ only in case, or through a link, count as this folder (where the file system ignores case, as NTFS and APFS do by default).
      const caseCase = setUp({ record: "this" });
      const flipped = caseCase.app.replace(/[A-Za-z]/g, (ch) => (ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase()));
      if (fs.existsSync(flipped)) {
        fs.writeFileSync(path.join(caseCase.setup, "app-dir"), flipped);
        for (const route of ["ps", "mac"]) eqText(`the recorded folder this one in other letter case, ${route}`, ask(caseCase, route)?.text, thisFolder);
      }
      const linked = setUp({ record: "" });
      const link = path.join(scratch, `case ${n}`, "link to this folder");
      fs.symlinkSync(linked.app, link, process.platform === "win32" ? "junction" : "dir");
      fs.writeFileSync(path.join(linked.setup, "app-dir"), link);
      for (const route of ["ps", "mac"]) eqText(`the recorded folder this one through a link, ${route}`, ask(linked, route)?.text, thisFolder);
      // A route the Module doesn't know is an error, never a question in another route's words.
      let refused = false;
      try {
        ask(setUp(), "windows");
      } catch {
        refused = true;
      }
      if (!refused) failures.push("self-test: earlierPublish took a route that is none of ps, node and mac");
      // The answers and the one that goes on, and the black window's numbered form.
      if (EARLIER_PUBLISH_ANSWERS[EARLIER_PUBLISH_GO_ON] !== "Make a second app, with a new link" || EARLIER_PUBLISH_ANSWERS[0] !== "Stop here") failures.push("self-test: the first answer stops and the second goes on");
      eqText("numberedQuestion, two answers", numberedQuestion({ text: "Q?", answers: ["A", "B"] }), "Q?\n\n  1  A\n  2  B\nType 1 or 2");
      eqText("numberedQuestion, three answers", numberedQuestion({ text: "Q?", answers: ["A", "B", "C"] }), "Q?\n\n  1  A\n  2  B\n  3  C\nType 1, 2 or 3");
      // iconStates reads the files the installers write: a shortcut or a copy on Windows, the .command on the Mac.
      const icons = setUp();
      write(path.join(icons.env.MORDECAI_SHORTCUT_DIR, "Programs", "Update Mordecai.cmd"), "");
      if (JSON.stringify(iconStates("windows", icons.env)) !== JSON.stringify({ desktop: "missing", programs: "made" })) failures.push(`self-test: iconStates on Windows read ${JSON.stringify(iconStates("windows", icons.env))}`);
      // The command the PowerShell route and the Mac call: answers, a blank line, the text; exit 1 with nothing when there is no question; usage 2.
      const cli = (...args) => spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "earlier-publish", ...args], { encoding: "utf8", env: { ...process.env, ...icons.env } });
      const asked = cli(icons.setup, icons.app, ORIGINAL, "ps");
      const wantCli = `Stop here\nMake a second app, with a new link\n\n${stillThere(icons, "the Update Mordecai icon in the Start menu")}\n`;
      if (asked.status !== 0 || asked.stdout.replace(/\r\n/g, "\n") !== wantCli) failures.push(`self-test: setup-check.mjs earlier-publish gave exit ${asked.status} and ${JSON.stringify(asked.stdout)}`);
      const none = setUp({ config: "own" });
      const quiet = cli(none.setup, none.app, ORIGINAL, "mac");
      if (quiet.status !== 1 || quiet.stdout !== "") failures.push(`self-test: setup-check.mjs earlier-publish with no question gave exit ${quiet.status} and ${JSON.stringify(quiet.stdout)}`);
      if (cli(icons.setup, icons.app, ORIGINAL, "windows").status !== 2 || cli(icons.setup).status !== 2) failures.push("self-test: setup-check.mjs earlier-publish with a wrong route or too few arguments isn't usage (exit 2)");

      // Put-back (spec #344, ticket #348): variant 4, with this folder's own ms.config.json in its Git history (a temporary fixture
      // history: the newest committed file that doesn't carry the original app id), offers to put it back; with none, variant 4 stands.
      const git = (dir, ...args) => {
        // None of the gate's GIT_ variables, so a run from the Git hook never touches the repository GIT_DIR names (#400).
        const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
        const run = spawnSync("git", ["-c", "user.name=Fixture", "-c", "user.email=fixture@contoso.example", "-C", dir, ...args], { encoding: "utf8", env });
        if (run.status !== 0) throw new Error(`git ${args.join(" ")}: ${run.stderr}`);
      };
      const commitConfig = (dir, text, message) => {
        if (text === null) fs.rmSync(path.join(dir, "ms.config.json"), { force: true });
        else write(path.join(dir, "ms.config.json"), text);
        git(dir, "add", "-A");
        git(dir, "commit", "-q", "--allow-empty", "-m", message);
      };
      const OWN_OLD = '{ "appId": "22222222-2222-4222-8222-222222222222" }\n';
      const OWN = '{ "appId": "33333333-3333-4333-8333-333333333333" }\n';
      const ORIGINAL_TEXT = `{ "appId": "${ORIGINAL}" }\n`;
      // `history` is the ms.config.json of each commit, oldest first (null: a commit that deleted it); `now` what the folder holds now.
      const withHistory = (history, now = ORIGINAL_TEXT) => {
        const c = setUp({ record: "this", config: "none" });
        git(c.app, "init", "-q");
        git(c.app, "config", "core.autocrlf", "false");
        write(path.join(c.app, "package.json"), "{}\n");
        commitConfig(c.app, null, "as downloaded");
        for (const text of history) commitConfig(c.app, text, text === null ? "deleted" : "next");
        if (now === null) fs.rmSync(path.join(c.app, "ms.config.json"), { force: true });
        else write(path.join(c.app, "ms.config.json"), now);
        return c;
      };
      const putBackText =
        "This computer already published Mordecai from this folder, but its ms.config.json, the file that says which app it is, was replaced or removed. Setup can put back this folder's own copy of that file and update the app you already published.\n\n" +
        `Going on without it makes a second app, with a new link, and the people who use the first one won't get this version.`;
      const PUT_BACK_ANSWERS = ["Put back the file and update", "Stop here", "Make a second app, with a new link"];
      const PUT_BACK_LINE = "Setup put back this folder's own ms.config.json.";
      const readConfig = (c) => fs.readFileSync(path.join(c.app, "ms.config.json"), "utf8");
      const putBackCases = [
        ["an own file in the last commit", [ORIGINAL_TEXT, OWN], ORIGINAL_TEXT, OWN],
        ["an own file only in an earlier commit, after a commit that deleted it", [OWN_OLD, OWN, null, ORIGINAL_TEXT], null, OWN],
        ["no own file", [ORIGINAL_TEXT], ORIGINAL_TEXT, null],
        ["no own file, only a commit that deleted the original", [ORIGINAL_TEXT, null], null, null],
      ];
      for (const [what, history, now, own] of putBackCases) {
        for (const route of ["ps", "node", "mac"]) {
          const c = withHistory(history, now);
          const got = ask(c, route);
          eqText(`put-back, ${what}, ${route}`, got?.text, own ? putBackText : thisFolder);
          const wantAnswers = own ? PUT_BACK_ANSWERS : ["Stop here", "Make a second app, with a new link"];
          if (JSON.stringify(got?.answers) !== JSON.stringify(wantAnswers)) failures.push(`self-test: earlierPublish, put-back, ${what}, ${route}: answers ${JSON.stringify(got?.answers)}`);
          // Each answer's act, by its position: put back (only when offered), stop, or go on and register a second app.
          const acts = wantAnswers.map((_, i) => earlierPublishAct(got?.answers ?? [], i));
          const wantActs = own ? ["put-back", "stop", "go-on"] : ["stop", "go-on"];
          if (JSON.stringify(acts) !== JSON.stringify(wantActs)) failures.push(`self-test: earlierPublishAct, ${what}, ${route}: ${JSON.stringify(acts)}`);
        }
        const c = withHistory(history, now);
        const done = putBack({ appFolder: c.app, originalAppId: ORIGINAL });
        if (own) {
          if (done.line !== PUT_BACK_LINE || done.stop) failures.push(`self-test: putBack, ${what}: ${JSON.stringify(done)}`);
          else eqText(`putBack wrote, ${what}`, readConfig(c), own);
          if (ask(c, "ps") !== null) failures.push(`self-test: earlierPublish still asks after putBack, ${what}: the run is an update now`);
        } else if (!done.stop || done.line) failures.push(`self-test: putBack with no own file in the history, ${what}: ${JSON.stringify(done)}`);
      }
      // A folder with no Git history of its own (inside another one's, even) offers no put-back.
      const outer = setUp({ record: "this", config: "original" });
      git(outer.app, "init", "-q");
      const inner = path.join(outer.app, "inner");
      write(path.join(inner, "ms.config.json"), ORIGINAL_TEXT);
      commitConfig(outer.app, OWN, "outer's own");
      fs.writeFileSync(path.join(outer.setup, "app-dir"), inner);
      eqText("put-back, a folder with no Git history of its own", ask({ ...outer, app: inner }, "ps")?.text, thisFolder);
      // A write that fails is reported: the stop's words, and the file left as it was.
      const stuck = withHistory([ORIGINAL_TEXT, OWN], null);
      fs.mkdirSync(path.join(stuck.app, "ms.config.json"));
      const failed = putBack({ appFolder: stuck.app, originalAppId: ORIGINAL });
      eqText(
        "putBack, a write that fails",
        failed.stop,
        "Setup couldn't put back this folder's own ms.config.json: the file couldn't be changed. Close any program that has it open.",
      );
      if (failed.line) failures.push(`self-test: putBack reported a write that failed as done: ${JSON.stringify(failed)}`);
      // The command the PowerShell route and the Mac call: the three answers, then the text; put-back prints its line (exit 0) or its stop (exit 1).
      const cliBack = withHistory([ORIGINAL_TEXT, OWN]);
      const offered = cli(cliBack.setup, cliBack.app, ORIGINAL, "mac");
      if (offered.status !== 0 || offered.stdout.replace(/\r\n/g, "\n") !== `${PUT_BACK_ANSWERS.join("\n")}\n\n${putBackText}\n`) failures.push(`self-test: setup-check.mjs earlier-publish with put-back gave exit ${offered.status} and ${JSON.stringify(offered.stdout)}`);
      const putCli = (...args) => spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "put-back", ...args], { encoding: "utf8" });
      const wrote = putCli(cliBack.app, ORIGINAL);
      if (wrote.status !== 0 || wrote.stdout.replace(/\r\n/g, "\n") !== `${PUT_BACK_LINE}\n` || readConfig(cliBack) !== OWN) failures.push(`self-test: setup-check.mjs put-back gave exit ${wrote.status} and ${JSON.stringify(wrote.stdout)}`);
      const notWrote = putCli(stuck.app, ORIGINAL);
      if (notWrote.status !== 1 || !notWrote.stdout.startsWith("Setup couldn't put back this folder's own ms.config.json")) failures.push(`self-test: setup-check.mjs put-back on a write that fails gave exit ${notWrote.status} and ${JSON.stringify(notWrote.stdout)}`);
      if (putCli(cliBack.app).status !== 2) failures.push("self-test: setup-check.mjs put-back with too few arguments isn't usage (exit 2)");
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  }
  // The last step's words (setup-check.mjs updatesWords, iconWhere): what a Manager reads after the icons, the weekly question and the
  // weekly task, built from what each part made (#280). Every state combination on both platforms is run; the literals are today's text.
  {
    const FOLDER = "C:\\Users\\Zo\u00eb N\u00fa\u00f1ez\\AppData\\Local\\MordecaiSetup";
    const MAC_FOLDER = "/Users/zo\u00eb/.mordecai-setup";
    const UNINSTALL = "Uninstall Mordecai, next to it, removes Mordecai from this computer.";
    // Today's text, copied from the installers: the Windows route's and the Mac's closing words are one paragraph; the no-PowerShell route prints two lines.
    const TODAY = {
      winQuestion: "You can also update any time with the Update Mordecai icon on your desktop or in the Start menu.",
      macQuestion: "You can also update any time with the Update Mordecai icon on your desktop.",
      winParagraph: "To update later, double-click Update Mordecai on your desktop or in the Start menu. Uninstall Mordecai, next to it, removes Mordecai from this computer.",
      macParagraph: "To update later, double-click Update Mordecai on your desktop. Uninstall Mordecai, next to it, removes Mordecai from this computer.",
      nodeLines: ["To update later, double-click Update Mordecai on your desktop or in the Start menu.", UNINSTALL],
    };
    const MOVE = /IT admin|run setup again|Connect it|You can update any time/;
    const parts = (over = {}, said = {}) => ({ files: "made", programs: "made", desktop: "made", weekly: "made", ...over, said });
    const win = (kind, over, said, program = "powershell.exe") => updatesWords(kind, "windows", FOLDER, program, parts(over, said));
    const mac = (kind, over, said) => updatesWords(kind, "mac", MAC_FOLDER, "Terminal", parts({ programs: undefined, ...over }, said));
    const eq = (what, got, want) => {
      if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`self-test: updatesWords ${what} gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
    };
    const has = (what, got, re, want = true) => {
      if (re.test(got) !== want) failures.push(`self-test: updatesWords ${what} gave ${JSON.stringify(got)}, ${want ? "expected" : "which must not match"} ${re}`);
    };

    // Every icon made: today's bytes.
    eq("windows question, every part made", win("question"), TODAY.winQuestion);
    eq("windows closing as a paragraph, every part made", joinSentences(win("closing")), TODAY.winParagraph);
    eq("windows closing as two lines, every part made", win("closing", {}, {}, "node.exe"), TODAY.nodeLines);
    eq("mac question, every part made", mac("question"), TODAY.macQuestion);
    eq("mac closing as a paragraph, every part made", joinSentences(mac("closing")), TODAY.macParagraph);
    eq("windows warning, every part made", win("warning"), "");
    eq("mac warning, every part made", mac("warning"), "");
    for (const weekly of ["declined", "not-offered"]) eq(`windows warning, weekly ${weekly}`, win("warning", { weekly }), "");

    // Windows, Desktop denied, Start menu made: the Start menu is where to update, once for each program.
    for (const program of ["powershell.exe", "node.exe"]) {
      const warning = win("warning", { desktop: "denied" }, {}, program);
      has(`windows desktop denied (${program}): Controlled folder access`, warning, /Controlled folder access/);
      has(`windows desktop denied (${program}): the program`, warning, new RegExp(`allow ${program.replace(".", "\\.")} to change it`));
      has(`windows desktop denied (${program}): the other program`, warning, new RegExp(program === "node.exe" ? "powershell" : "node\\.exe"), false);
      has(`windows desktop denied (${program}): IT admin`, warning, /IT admin/);
      has(`windows desktop denied (${program}): the Start menu to update`, warning, /You can update any time with the Update Mordecai icon in the Start menu\.$/);
      has(`windows desktop denied (${program}): never the desktop to update`, warning.replace(/^[^.]*\./, ""), /on your desktop/, false);
    }
    eq("windows desktop denied: question", win("question", { desktop: "denied" }), "You can also update any time with the Update Mordecai icon in the Start menu.");
    eq("windows desktop denied: closing", win("closing", { desktop: "denied" }), ["To update later, double-click Update Mordecai in the Start menu.", UNINSTALL]);
    eq("windows start menu denied: closing", win("closing", { programs: "denied" }), ["To update later, double-click Update Mordecai on your desktop.", UNINSTALL]);
    has("windows start menu denied: warning", win("warning", { programs: "denied" }), /^Mordecai is published, but setup couldn't put the Update Mordecai and Uninstall Mordecai icons in the Start menu\. Windows refused to change your Start menu folder\. Ask your IT admin to allow powershell\.exe to change it, then run setup again\. You can update any time with the Update Mordecai icon on your desktop\.$/);

    // Windows, both folders failed (one denied, one missing): both reasons, and the setup folder to update from.
    {
      const warning = win("warning", { desktop: "denied", programs: "missing" });
      has("windows both folders failed: lead", warning, /^Mordecai is published, but setup couldn't put the Update Mordecai and Uninstall Mordecai icons on your desktop or in the Start menu\. /);
      has("windows both folders failed: the desktop reason first", warning, /Controlled folder access[\s\S]*Start menu folder isn't available\. Run setup again once it is\./);
      eq("windows both folders failed: the update line", warning.split(". ").pop(), `You can update any time with Update Mordecai in this folder:\n${FOLDER}`);
      eq("windows both folders failed: closing", win("closing", { desktop: "denied", programs: "missing" }), [`To update later, double-click Update Mordecai in this folder:\n${FOLDER}`, UNINSTALL]);
      eq("windows both folders failed: question", win("question", { desktop: "denied", programs: "missing" }), `You can also update any time with Update Mordecai in this folder:\n${FOLDER}`);
      eq("the closing words as a paragraph keep the path on its own line", joinSentences(win("closing", { desktop: "denied", programs: "missing" })), `To update later, double-click Update Mordecai in this folder:\n${FOLDER}\n${UNINSTALL}`);
    }
    has("windows desktop missing", win("warning", { desktop: "missing" }), /Your desktop folder isn't available right now \(it may be kept on a network drive that isn't connected\)\. Connect it and run setup again\./);
    has("windows desktop failed: what Windows said", win("warning", { desktop: "failed" }, { desktop: "The network path was not found." }), /Windows said: The network path was not found\./);

    // Mac.
    {
      const warning = mac("warning", { desktop: "denied" });
      for (const word of ["Terminal", "Files & Folders", "IT admin", "Setup opened that folder for you."]) has(`mac desktop denied: ${word}`, warning, new RegExp(word.replace(/[.&]/g, "\\$&")));
      eq("mac desktop denied: the update line is the setup folder, then the folder was opened", warning.slice(warning.indexOf("You can update")), `You can update any time with Update Mordecai in this folder:\n${MAC_FOLDER}\nSetup opened that folder for you.`);
      eq("mac desktop denied: closing", mac("closing", { desktop: "denied" }), [`To update later, double-click Update Mordecai in this folder:\n${MAC_FOLDER}`, UNINSTALL]);
      has("mac desktop missing", mac("warning", { desktop: "missing" }), /There is no Desktop folder in your home folder, so the icons are only in the folder below\./);
      has("mac desktop failed", mac("warning", { desktop: "failed" }, { desktop: "cp: no space" }), /macOS said: cp: no space\. /);
    }

    // The weekly check on its own.
    {
      const weekly = win("warning", { weekly: "failed" }, { weekly: "The task XML is not valid." });
      has("weekly failed, every icon made: the weekly-only lead", weekly, /^Mordecai is published, but the weekly check for new versions couldn't be set up\. Windows said: The task XML is not valid\. You can update any time with the Update Mordecai icon on your desktop or in the Start menu\.$/);
      has("weekly failed, every icon made: no icon sentence", weekly, /couldn't put|either/, false);
      has("weekly failed after an icon failure", win("warning", { desktop: "denied", weekly: "failed" }, { weekly: "x" }), /The weekly check for new versions couldn't be set up either\. Windows said: x/);
      has("weekly denied", win("warning", { weekly: "denied" }), /Windows didn't let your account add it to Task Scheduler\. Ask your IT admin to allow it, or update by hand when you want a new version\./);
      has("weekly denied after an icon failure", win("warning", { programs: "missing", weekly: "denied" }), /either\. Windows didn't let your account add it to Task Scheduler\. Ask your IT admin/);
      has("mac weekly failed", mac("warning", { weekly: "failed" }, { weekly: "launchctl: bootstrap failed" }), /^Mordecai is published, but the weekly check for new versions couldn't be set up\. macOS said: launchctl: bootstrap failed\. You can update any time with the Update Mordecai icon on your desktop\.$/);
    }

    // The setup folder's own files failed: the files lead and what was said, and nothing else.
    for (const [platform, ask] of [["windows", win], ["mac", mac]]) {
      const said = ask("warning", { files: "failed", desktop: "denied", weekly: "failed" }, { files: "Access to the path is denied." });
      const os = platform === "windows" ? "Windows" : "macOS";
      eq(`${platform} files failed: the warning`, said, `Mordecai is published, but setup couldn't write its update files in ${platform === "windows" ? FOLDER : MAC_FOLDER}. ${os} said: Access to the path is denied. You can update any time the way you installed.`);
      eq(`${platform} files failed: the closing words`, ask("closing", { files: "failed" }), ["To update later, update the way you installed."]);
      eq(`${platform} files failed: no weekly question`, ask("question", { files: "failed" }), "");
      has(`${platform} files failed: no icon, folder or Uninstall sentence in the closing words`, ask("closing", { files: "failed" }).join(" "), /icon|folder|Uninstall|Update Mordecai/i, false);
    }

    // iconWhere: the place of Update Mordecai from the Desktop and Start menu states (made or missing), one rule for every caller.
    eq("iconWhere, both made", iconWhere({ desktop: "made", programs: "made" }), "on your desktop or in the Start menu");
    eq("iconWhere, Start menu only", iconWhere({ desktop: "missing", programs: "made" }), "in the Start menu");
    eq("iconWhere, Desktop only", iconWhere({ desktop: "made", programs: "missing" }), "on your desktop");
    eq("iconWhere, the Mac's Desktop alone", iconWhere({ desktop: "made" }), "on your desktop");
    eq("iconWhere, neither, with the setup folder", iconWhere({ desktop: "missing", programs: "missing" }, FOLDER), `in this folder:\n${FOLDER}`);
    eq("iconWhere, neither, no folder given", iconWhere({ desktop: "missing", programs: "missing" }), "in this folder:");
    // updateWhere: Update Mordecai as the thing to use, one rule for the question, the warning's update line and every later caller.
    eq("updateWhere, both made", updateWhere({ desktop: "made", programs: "made" }), "the Update Mordecai icon on your desktop or in the Start menu");
    eq("updateWhere, the Mac's Desktop alone", updateWhere({ desktop: "made" }), "the Update Mordecai icon on your desktop");
    eq("updateWhere, neither, with the setup folder", updateWhere({ desktop: "missing", programs: "missing" }, FOLDER), `Update Mordecai in this folder:\n${FOLDER}`);

    // Every state combination on both platforms: the invariants of the words.
    {
      const ICON = ["made", "denied", "missing", "failed"];
      const WEEKLY = ["made", "declined", "denied", "failed", "not-offered"];
      let runs = 0;
      for (const platform of ["windows", "mac"]) {
        for (const files of ["made", "failed"]) for (const desktop of ICON) for (const programs of platform === "mac" ? [undefined] : ICON) for (const weekly of WEEKLY) {
          runs += 1;
          const folder = platform === "mac" ? MAC_FOLDER : FOLDER;
          const states = { files, desktop, programs, weekly };
          const at = `${platform} ${JSON.stringify(states)}`;
          const said = { files: "x said", desktop: "y said", programs: "z said", weekly: "w said" };
          const words = (kind) => updatesWords(kind, platform, folder, "powershell.exe", { ...states, said });
          const warning = words("warning");
          const closing = words("closing");
          const question = words("question");
          const failedAny = files !== "made" || [desktop, programs].some((s) => s !== undefined && s !== "made") || ["denied", "failed"].includes(weekly);
          if (!warning === failedAny) failures.push(`self-test: updatesWords ${at}: the warning is ${JSON.stringify(warning)} and something ${failedAny ? "failed" : "did not fail"}`);
          for (const [what, text] of [["warning", warning], ["closing", closing.join("\n")], ["question", question]]) {
            const plain = text.split(folder).join("").replace(/ said: [^ ]+ said/g, "");
            if (/[^\x20-\x7e\n]/.test(plain) || /[\u2018\u2019]/.test(plain)) failures.push(`self-test: updatesWords ${at}: the ${what} is not plain ASCII with straight apostrophes: ${JSON.stringify(plain)}`);
            if (platform === "mac" && /Start menu/.test(text)) failures.push(`self-test: updatesWords ${at}: the Mac ${what} says "Start menu"`);
          }
          // The warning's last sentence (leaving out the setup folder's path and, on the Mac, "Setup opened that folder for you.") is a move.
          const lastSentence = warning.split(folder).join("").replace(/\s*Setup opened that folder for you\.$/, "").trim().split(/(?<=[.!?])\s+/).pop();
          if (warning && !MOVE.test(lastSentence)) failures.push(`self-test: updatesWords ${at}: the warning does not end in a move: ${JSON.stringify(warning)}`);
          // Where to update is a place that was made.
          const made = { desktop: desktop === "made", programs: programs === "made" };
          const place = (text) => ({ desktop: /on your desktop/.test(text), programs: /in the Start menu/.test(text), folder: /in this folder:/.test(text) });
          const asked = files === "made" ? question : "";
          const updating = files === "made" ? closing[0] : "";
          const warnUpdate = files === "made" && warning ? warning.slice(warning.lastIndexOf("You can update any time with")) : "";
          for (const [what, text] of [["question", asked], ["closing", updating], ["warning's update line", warnUpdate]]) {
            if (!text) continue;
            const p = place(text);
            if (p.desktop && !made.desktop) failures.push(`self-test: updatesWords ${at}: the ${what} says the desktop, which was not made: ${JSON.stringify(text)}`);
            if (p.programs && !made.programs) failures.push(`self-test: updatesWords ${at}: the ${what} says the Start menu, which was not made: ${JSON.stringify(text)}`);
            if (p.folder !== (!made.desktop && !made.programs)) failures.push(`self-test: updatesWords ${at}: the ${what} ${p.folder ? "names" : "leaves out"} the setup folder wrongly: ${JSON.stringify(text)}`);
          }
          if (files === "made") {
            if (!question) failures.push(`self-test: updatesWords ${at}: no weekly question although the files were made`);
            if (closing.length !== 2 || closing[1] !== UNINSTALL) failures.push(`self-test: updatesWords ${at}: the closing words are ${JSON.stringify(closing)}`);
          } else if (question || closing.length !== 1 || /icon|folder|Uninstall/.test(closing[0])) {
            failures.push(`self-test: updatesWords ${at}: with the files failed, the question is ${JSON.stringify(question)} and the closing words ${JSON.stringify(closing)}`);
          }
        }
      }
      if (runs !== 2 * (4 * 4 * 5 + 4 * 5)) failures.push(`self-test: updatesWords ran ${runs} state combinations, not every one`);
    }

    // The command line (updates-words <question|warning|closing> <windows|mac> <setup folder> <program>, the part states on standard input):
    // exit 0 and the text the function gives, exit 1 and nothing when there is none (no failure to warn about, no question to ask).
    {
      const run = (kind, platform, folder, program, states) =>
        spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "updates-words", kind, platform, folder, program], { input: states, encoding: "utf8" });
      const lines = (over = {}, said = {}) =>
        Object.entries({ ...parts(over), ...Object.fromEntries(Object.entries(said).map(([k, v]) => [`${k}.said`, v])) }).filter(([, v]) => v !== undefined && typeof v === "string").map(([k, v]) => `${k}=${v}`).join("\r\n") + "\r\n";
      const say = { desktop: "Zugriff verweigert: C\u00f3mo" };
      const CASES = [
        ["question", {}, {}, 0, win("question")],
        ["closing", {}, {}, 0, joinSentences(win("closing"))],
        ["warning", {}, {}, 1, ""],
        ["warning", { desktop: "denied" }, {}, 0, win("warning", { desktop: "denied" })],
        ["warning", { desktop: "denied", programs: "missing" }, {}, 0, win("warning", { desktop: "denied", programs: "missing" })],
        ["warning", { desktop: "failed", weekly: "denied" }, say, 0, win("warning", { desktop: "failed", weekly: "denied" }, say)],
        ["closing", { desktop: "denied", programs: "missing" }, {}, 0, joinSentences(win("closing", { desktop: "denied", programs: "missing" }))],
        ["question", { files: "failed" }, {}, 1, ""],
        ["closing", { files: "failed" }, {}, 0, "To update later, update the way you installed."],
      ];
      for (const [kind, over, said, status, want] of CASES) {
        const got = run(kind, "windows", FOLDER, "powershell.exe", lines(over, said));
        if (got.status !== status || got.stdout !== (want ? `${want}\n` : "")) failures.push(`self-test: setup-check.mjs updates-words ${kind} ${JSON.stringify(over)} gave exit ${got.status} and ${JSON.stringify(got.stdout)}, expected exit ${status} and ${JSON.stringify(want)}`);
      }
      const macRun = run("warning", "mac", MAC_FOLDER, "Terminal", "files=made\ndesktop=denied\nweekly=made\n");
      if (macRun.status !== 0 || macRun.stdout !== `${updatesWords("warning", "mac", MAC_FOLDER, "Terminal", { files: "made", desktop: "denied", weekly: "made", said: {} })}\n`) {
        failures.push(`self-test: setup-check.mjs updates-words warning mac gave exit ${macRun.status} and ${JSON.stringify(macRun.stdout)}`);
      }
      for (const [what, args, input] of [
        ["an unknown kind", ["later", "windows", FOLDER, "powershell.exe"], "files=made\n"],
        ["an unknown platform", ["warning", "linux", FOLDER, "powershell.exe"], "files=made\n"],
        ["no setup folder", ["warning", "windows"], "files=made\n"],
        ["an unknown state", ["warning", "windows", FOLDER, "powershell.exe"], "desktop=broken\n"],
        ["an unknown part", ["warning", "windows", FOLDER, "powershell.exe"], "taskbar=made\n"],
      ]) {
        const got = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "updates-words", ...args], { input, encoding: "utf8" });
        if (got.status !== 2) failures.push(`self-test: setup-check.mjs updates-words with ${what} gave exit ${got.status}, not 2 (usage)`);
      }
    }
  }
  // The rule that keeps the fixed icon places out of the installers (the sentences "on your desktop or in the Start menu" and "on your
  // desktop" are the Module's, so they change with what was made): red on a fixture every run.
  {
    const fixed = (rel, text) => fixedIconPlaceProblems(rel, text);
    const expectProblemsLater = (what, got, count) => {
      if (got.length !== count) failures.push(`self-test: ${what}: expected ${count} problem(s), got ${got.length}: ${JSON.stringify(got)}`);
    };
    const WIN = "scripts/install/install-windows.ps1";
    expectProblemsLater("an installer holding the fixed two-place sentence", fixed(WIN, '  "To update later, double-click Update Mordecai on your desktop or in the Start menu."\n'), 1);
    expectProblemsLater("an installer holding the fixed desktop sentence", fixed("scripts/install/install-mac.sh", "To update later, double-click Update Mordecai on your desktop.\n"), 1);
    expectProblemsLater("the fallback text of the Node route", fixed("scripts/install/install-windows.mjs", '  console.log("To update later, double-click Update Mordecai on your desktop or in the Start menu.");\n'), 1);
    expectProblemsLater("an installer holding the fixed Start menu sentence", fixed(WIN, '$a = "double-click Update Mordecai in the Start menu."\n'), 1);
    expectProblemsLater("two lines, two problems", fixed(WIN, '$a = "on your desktop"\n$b = "on your desktop or in the Start menu"\n'), 2);
    expectProblemsLater("an installer that takes its places from the Module", fixed(WIN, '$where = Invoke-UpdatesWords closing\n'), 0);
    expectProblemsLater("a comment that names the sentence", fixed(WIN, '# the words say "on your desktop" only when it was made\n'), 0);
    expectProblemsLater("the Module itself", fixed("scripts/install/setup-check.mjs", 'const WHERE = "on your desktop";\n'), 0);
    expectProblemsLater("the Mac uninstaller's list of what it removes", fixed("scripts/install/uninstall-mac.sh", 'say "  - the Mordecai icons on your desktop (Update Mordecai, Uninstall Mordecai)"\n'), 0);
    // On the repository: every installer on the list holds none.
    for (const rel of ICON_PLACE_INSTALLERS) failures.push(...fixed(rel, fs.readFileSync(path.join(APP, rel), "utf8")));
  }
  // The account setup signed in with, read from `ms auth status --json` (the active account), for the words before the upload.
  const ACCOUNT_TESTS = [
    ['{"success":true,"signedIn":true,"activeAccount":{"username":"ana@contoso.example","homeAccountId":"x"},"accounts":[{"username":"ana@contoso.example","isActive":true}]}', "ana@contoso.example"],
    ['Warning: something\r\n{"success":true,"signedIn":true,"activeAccount":null,"accounts":[{"username":"b@contoso.example","isActive":false},{"username":"c@contoso.example","isActive":true}]}\r\n', "c@contoso.example"],
    ['{"success":true,"signedIn":false,"activeAccount":null,"accounts":[]}', ""],
    ['{"success":true,"signedIn":true,"activeAccount":{"username":"x\\" & del %TEMP%"}}', ""], // never a name a shell would read
    ["Signed in as ana@contoso.example (account ID: x)", ""], // text, not JSON
    ["", ""],
  ];
  for (const [text, want] of ACCOUNT_TESTS) {
    if (activeAccount(text) !== want) failures.push(`self-test: expected activeAccount ${JSON.stringify(want)}, got ${JSON.stringify(activeAccount(text))}, for: ${JSON.stringify(text)}`);
  }
  {
    const run = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "account"], { input: ACCOUNT_TESTS[0][0], encoding: "utf8" });
    if (run.status !== 0 || run.stdout !== "ana@contoso.example\n") failures.push(`self-test: setup-check.mjs account gave exit ${run.status} and ${JSON.stringify(run.stdout)}`);
    const none = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "account"], { input: ACCOUNT_TESTS[2][0], encoding: "utf8" });
    if (none.status !== 1 || none.stdout !== "") failures.push(`self-test: setup-check.mjs account (signed out) gave exit ${none.status} and ${JSON.stringify(none.stdout)}`);
  }
  // The account state before registering (spec #354, ticket #356): accountState reads `ms auth status --json` as signed out, named (the
  // active account's plain name), unnamed (signed in, no name setup can use) or several (more than one account, none active). The
  // account command wraps it: exit 0 prints the name, 1 names none (signed out or unnamed), 3 is several with none chosen.
  const statusOf = (accounts, active) =>
    JSON.stringify({ success: true, signedIn: accounts.length > 0, activeAccount: active ? { username: active, homeAccountId: "x" } : null, accounts: accounts.map((u) => ({ username: u, homeAccountId: "x", isActive: u === active })) });
  const STATE_TESTS = [
    ["one active account", statusOf(["ana@contoso.example"], "ana@contoso.example"), { state: "named", account: "ana@contoso.example" }, 0, "ana@contoso.example\n"],
    ["several, one active", statusOf(["ana@contoso.example", "ben@fabrikam.example"], "ben@fabrikam.example"), { state: "named", account: "ben@fabrikam.example" }, 0, "ben@fabrikam.example\n"],
    ["several, none active", statusOf(["ana@contoso.example", "ben@fabrikam.example"], null), { state: "several", account: "" }, 3, ""],
    ["signed out", statusOf([], null), { state: "signed-out", account: "" }, 1, ""],
    ["a name that isn't a plain account name", statusOf(['x" & del %TEMP%'], 'x" & del %TEMP%'), { state: "unnamed", account: "" }, 1, ""],
    ["signed in, no account listed", '{"success":true,"signedIn":true,"activeAccount":null,"accounts":[]}', { state: "unnamed", account: "" }, 1, ""],
    ["nothing", "", { state: "signed-out", account: "" }, 1, ""],
  ];
  for (const [what, text, want, exit, stdout] of STATE_TESTS) {
    const got = accountState(text);
    if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`self-test: accountState (${what}) gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
    const run = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "account"], { input: text, encoding: "utf8" });
    if (run.status !== exit || run.stdout !== stdout) failures.push(`self-test: setup-check.mjs account (${what}) gave exit ${run.status} and ${JSON.stringify(run.stdout)}, expected ${exit} and ${JSON.stringify(stdout)}`);
  }
  // The question's words (accountWords, account-words): the paragraphs, then the options; the command prints the paragraphs one a line,
  // an empty line, then the options one a line. A named question with no plain name gives the unnamed words; an unknown kind exits 2.
  const USE_OTHER = '"Use a different account" signs Microsoft\'s setup tool on this computer out of every account it holds, then opens a browser for you to sign in.';
  const WORDS_OF = {
    named: {
      question: ["Microsoft's setup tool on this computer is signed in as ana@contoso.example. Setup registers Mordecai with this account. Is this your Microsoft 365 work or school account?", USE_OTHER],
      options: ["Continue as ana@contoso.example", "Use a different account"],
    },
    unnamed: {
      question: ["Microsoft's setup tool on this computer is already signed in. Setup registers Mordecai with that account. Is it your Microsoft 365 work or school account?", USE_OTHER],
      options: ["Continue with that account", "Use a different account"],
    },
    several: {
      question: [
        "More than one account is signed in to Microsoft's setup tool on this computer, and none is chosen. Setup signs Microsoft's setup tool out of every account it holds. Then a browser opens for you to sign in with your Microsoft 365 work or school account. Sign them out and sign in again?",
      ],
      options: [],
    },
    "logout-failed": { question: ["Microsoft's setup tool couldn't sign out. The account you sign in with next is the one setup uses."], options: [] },
  };
  const ACCOUNT_WORDS_TESTS = [
    [["named", "ana@contoso.example"], WORDS_OF.named],
    [["named", 'x" & del %TEMP%'], WORDS_OF.unnamed],
    [["named"], WORDS_OF.unnamed],
    [["unnamed"], WORDS_OF.unnamed],
    [["unnamed", "ana@contoso.example"], WORDS_OF.unnamed],
    [["several"], WORDS_OF.several],
    [["logout-failed"], WORDS_OF["logout-failed"]],
  ];
  for (const [args, want] of ACCOUNT_WORDS_TESTS) {
    let got;
    try {
      got = accountWords(...args);
    } catch (error) {
      got = `threw ${error.message}`;
    }
    if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`self-test: accountWords(${args.map((a) => JSON.stringify(a)).join(", ")}) gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
    const run = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "account-words", ...args], { encoding: "utf8" });
    const printed = `${[...want.question, "", ...want.options].join("\n")}\n`;
    if (run.status !== 0 || run.stdout !== printed) failures.push(`self-test: setup-check.mjs account-words ${args.join(" ")} gave exit ${run.status} and ${JSON.stringify(run.stdout)}, expected ${JSON.stringify(printed)}`);
  }
  for (const args of [["later"], []]) {
    const run = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "account-words", ...args], { encoding: "utf8" });
    if (run.status !== 2) failures.push(`self-test: setup-check.mjs account-words ${args.join(" ")} gave exit ${run.status}, not 2 (usage)`);
  }
  // The Git floor (setup-check.mjs gitFloorStop, git-floor): after `git init -b main` failed, what `git --version` said gives the stop
  // that names the version found and the one needed, or nothing (the stop keeps its own words) when Git meets the floor or the text
  // names no version. The "2.28" in the sentence is the constant's.
  {
    const tooOld = (found) =>
      `Couldn't prepare this folder with Git. Mordecai needs Git ${GIT_FLOOR} or newer, and this computer has Git ${found}. Update Git (git-scm.com has the newest), or ask your IT admin to update it, then run setup again.`;
    if (GIT_FLOOR !== "2.28") failures.push(`self-test: GIT_FLOOR is ${JSON.stringify(GIT_FLOOR)}, not "2.28" (git init -b, which every installer runs, came in Git 2.28)`);
    const FLOOR_TESTS = [
      ["git version 2.20.1.windows.1\n", tooOld("2.20.1")],
      ["git version 2.20.1\n", tooOld("2.20.1")],
      ["2.27.9", tooOld("2.27.9")],
      ["git version 1.9.5.msysgit.0\r\n", tooOld("1.9.5")],
      ["git version 2.28.0", ""],
      ["git version 2.28.0.windows.1\r\n", ""],
      ["git version 2.39.5 (Apple Git-154)\n", ""],
      ["git version 3.0.0", ""],
      ["", ""],
      ["'git' is not recognized as an internal or external command,\r\noperable program or batch file.\r\n", ""],
      ["xcrun: error: invalid active developer path (/Library/Developer/CommandLineTools), missing xcrun at: /Library/Developer/CommandLineTools/usr/bin/xcrun\n", ""],
    ];
    for (const [text, want] of FLOOR_TESTS) {
      const got = gitFloorStop(text);
      if (got !== want) failures.push(`self-test: gitFloorStop(${JSON.stringify(text)}) gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
    }
    // With the way the Manager came in (gitFloorStop's options, the command's <platform> <entry> <folder>): the sentence ends with the
    // entry's row of the re-run table, and with the default words for no entry, an unknown one or the other platform's.
    const WIN_FOLDER = "C:\\Users\\example\\Mordecai";
    const MAC_FOLDER = "~/Mordecai";
    const withEntry = (found, again) => tooOld(found).replace(/run setup again\.$/, () => `${again}.`);
    for (const [platform, entry, folder, again] of [
      ["windows", "get-mordecai", WIN_FOLDER, `double-click Get-Mordecai again, or Install-Mordecai in your Mordecai folder ("${WIN_FOLDER}")`],
      ["windows", "get-mordecai-update", WIN_FOLDER, `double-click Get-Mordecai (or Update Mordecai) again, or Install-Mordecai in your Mordecai folder ("${WIN_FOLDER}")`],
      ["windows", " GET-MORDECAI ", WIN_FOLDER, `double-click Get-Mordecai again, or Install-Mordecai in your Mordecai folder ("${WIN_FOLDER}")`],
      ["mac", "terminal-line", MAC_FOLDER, `paste the Terminal line again, or double-click Install-Mordecai in your Mordecai folder ("${MAC_FOLDER}")`],
      ["mac", "update-icon", MAC_FOLDER, `double-click Update Mordecai again, or Install-Mordecai in your Mordecai folder ("${MAC_FOLDER}")`],
      ["windows", "", WIN_FOLDER, "run setup again"],
      ["windows", undefined, WIN_FOLDER, "run setup again"],
      ["windows", "bogus", WIN_FOLDER, "run setup again"],
      ["windows", "terminal-line", WIN_FOLDER, "run setup again"],
      ["mac", "get-mordecai", MAC_FOLDER, "run setup again"],
      ["mac", "", MAC_FOLDER, "run setup again"],
    ]) {
      const got = gitFloorStop("git version 2.20.1.windows.1\n", { platform, entry, folder });
      const want = withEntry("2.20.1", again);
      if (got !== want) failures.push(`self-test: gitFloorStop for ${platform} ${JSON.stringify(entry)} gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
    }
    for (const [text, want] of [["git version 2.39.5 (Apple Git-154)\n", ""], ["", ""]]) {
      const got = gitFloorStop(text, { platform: "mac", entry: "terminal-line", folder: MAC_FOLDER });
      if (got !== want) failures.push(`self-test: gitFloorStop(${JSON.stringify(text)}) with an entry gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
    }
    const floor = (input, ...args) => spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "git-floor", ...args], { input, encoding: "utf8" });
    {
      const run = floor("git version 2.20.1\n", "mac", "terminal-line", MAC_FOLDER);
      const want = `${withEntry("2.20.1", `paste the Terminal line again, or double-click Install-Mordecai in your Mordecai folder ("${MAC_FOLDER}")`)}\n`;
      if (run.status !== 0 || run.stdout !== want) failures.push(`self-test: setup-check.mjs git-floor mac terminal-line gave exit ${run.status} and ${JSON.stringify(run.stdout)}`);
      const none = floor("git version 2.20.1\n", "mac", "", MAC_FOLDER);
      if (none.status !== 0 || none.stdout !== `${tooOld("2.20.1")}\n`) failures.push(`self-test: setup-check.mjs git-floor mac with an empty entry gave exit ${none.status} and ${JSON.stringify(none.stdout)}`);
    }
    for (const [text, want] of [FLOOR_TESTS[0], FLOOR_TESTS[4], FLOOR_TESTS[9]]) {
      const run = floor(text);
      const ok = want ? run.status === 0 && run.stdout === `${want}\n` : run.status === 1 && run.stdout === "";
      if (!ok) failures.push(`self-test: setup-check.mjs git-floor (${JSON.stringify(text)}) gave exit ${run.status} and ${JSON.stringify(run.stdout)}`);
    }
  }
  // The registration stop names Git Credential Manager (setup-check.mjs gcmSaid, gcm-said; spec #369, #372): what the setup tool printed
  // on its error stream after a failed `app init` gives the platform's stop when its red message is one of the tool's five Git Credential
  // Manager sentences, and "" (exit 1) for anything else, so the installer keeps today's sentence. The stops (gcmStop, gcm-stop) are
  // written out here in full, as the spec has them: a change to the words is a change to these fixtures too.
  {
    const NEEDS = "Microsoft's setup tool needs Git Credential Manager, the program Git signs in to Microsoft with, and";
    const YOURSELF =
      "install Git Credential Manager yourself: open github.com/git-ecosystem/git-credential-manager/releases/latest, download the .pkg file for your Mac (the one starting gcm-osx-arm64 on a Mac with Apple silicon, gcm-osx-x64 on an Intel Mac) and open it. Installing it asks for an administrator's name and password: if you don't have them, ask your IT admin to install it.";
    const STOPS = {
      windows: {
        missing: `${NEEDS} the Git on this computer doesn't use it. Install Git for Windows from git-scm.com and keep its default choices, which include Git Credential Manager, or ask your IT admin to.`,
        "wont-start": `${NEEDS} Windows wouldn't start the one on this computer. Ask your IT admin whether security software blocks it.`,
      },
      mac: {
        missing: `${NEEDS} this Mac doesn't have it. To go on, ${YOURSELF}`,
        "not-set-up": `${NEEDS} Git on this Mac isn't set to use it. To go on, open Terminal, type git-credential-manager configure and press Return, or ask your IT admin to set it up.`,
        "wont-start": `${NEEDS} this Mac wouldn't start the one it has. Ask your IT admin whether security software blocks it or whether it was built for another kind of Mac.`,
        // Setup's own download (#376): what failed first, then the Manager's move and IT's.
        download: `Couldn't download Git Credential Manager from GitHub. Check your internet connection. If it stops here again, ask your IT admin whether downloads from GitHub are blocked, or ${YOURSELF}`,
        mismatch: "The Git Credential Manager download didn't match the checksum GitHub lists for it, so setup deleted it without running it. If it stops here again, something on your network changes downloads: ask your IT admin to install Git Credential Manager on this Mac.",
        unchecked: `Setup couldn't check the Git Credential Manager download against the checksum GitHub lists for it, so it kept nothing and ran nothing. To go on, ${YOURSELF}`,
        unpack: `Couldn't unpack Git Credential Manager into the setup folder. Close any other window that uses Mordecai setup. If it stops here again, ${YOURSELF}`,
        "wont-run": `Git Credential Manager was downloaded, but this Mac wouldn't run it from the setup folder. To go on, ${YOURSELF}`,
      },
    };
    // gcm-stop: each platform's kinds, Windows' not set up the same as its missing; anything else is nothing.
    const STOP_TESTS = [
      [["windows", "missing"], STOPS.windows.missing],
      [["windows", "not-set-up"], STOPS.windows.missing],
      [["windows", "wont-start"], STOPS.windows["wont-start"]],
      [["mac", "missing"], STOPS.mac.missing],
      [["mac", "not-set-up"], STOPS.mac["not-set-up"]],
      [["mac", "wont-start"], STOPS.mac["wont-start"]],
      [["mac", "download"], STOPS.mac.download],
      [["mac", "mismatch"], STOPS.mac.mismatch],
      [["mac", "unchecked"], STOPS.mac.unchecked],
      [["mac", "unpack"], STOPS.mac.unpack],
      [["mac", "wont-run"], STOPS.mac["wont-run"]],
      [["windows", "download"], ""],
      [["windows", "wont-run"], ""],
      [["mac", "ready"], ""],
      [["linux", "missing"], ""],
      [["windows", "constructor"], ""],
      [["toString", "missing"], ""],
    ];
    for (const [args, want] of STOP_TESTS) {
      const got = gcmStop(...args);
      if (got !== want) failures.push(`self-test: gcmStop(${args.map((a) => JSON.stringify(a)).join(", ")}) gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
      // None ends with a way to run setup again: the shell's tail carries it.
      if (/double-click|run setup again/i.test(got)) failures.push(`self-test: gcmStop(${args.join(", ")}) names a way in; the shell's tail carries it`);
    }
    // The tool's five sentences, as the pinned tool (cmr-cli 1.1.0) prints them: red, then a Session ID line.
    const SAID = {
      missing: "Git Credential Manager is required for the native app flow but was not found. Install Git Credential Manager, then run `git-credential-manager configure` and retry.",
      notConfigured: "Git Credential Manager is installed but not configured as a Git credential helper. Run `git-credential-manager configure` and retry.",
      notPermitted: "Git Credential Manager is installed but is not permitted to run. Check its executable permissions and your endpoint security policy, then retry.",
      badArch: "Git Credential Manager is installed but is incompatible with this Mac. Install a build for this Mac's architecture, then retry.",
      noStart: "Git Credential Manager was found but could not be started. Check its installation and your endpoint security policy, then retry.",
    };
    const SAID_TESTS = [
      ["not found", red(SAID.missing) + SESSION, { windows: STOPS.windows.missing, mac: STOPS.mac.missing }],
      ["not configured", red(SAID.notConfigured) + SESSION, { windows: STOPS.windows.missing, mac: STOPS.mac["not-set-up"] }],
      ["not permitted to run", red(SAID.notPermitted) + SESSION, { windows: STOPS.windows["wont-start"], mac: STOPS.mac["wont-start"] }],
      ["incompatible with this Mac", red(SAID.badArch) + SESSION, { windows: STOPS.windows["wont-start"], mac: STOPS.mac["wont-start"] }],
      ["could not be started", red(SAID.noStart) + SESSION, { windows: STOPS.windows["wont-start"], mac: STOPS.mac["wont-start"] }],
      ["the CRLF a Windows file keeps", (red(SAID.missing) + SESSION).replace(/\n/g, "\r\n"), { windows: STOPS.windows.missing, mac: STOPS.mac.missing }],
      // The tool's other refusals keep today's sentence.
      ["Copilot Managed Runtime off", red("Copilot Managed Runtime is not enabled for this tenant (fake).") + SESSION, { windows: "", mac: "" }],
      ["an AADSTS code", red("AADSTS53003: Access has been blocked by Conditional Access policies (fake).") + SESSION, { windows: "", mac: "" }],
      // Text with no red: not the tool's message, even with the sentence's words.
      ["the sentence with no red", `${SAID.missing}\nSession ID: 0f8e3c2a-1b4d-4e5f-8a9b-0c1d2e3f4a5b\n`, { windows: "", mac: "" }],
      ["only a Session ID", SESSION, { windows: "", mac: "" }],
      ["nothing", "", { windows: "", mac: "" }],
    ];
    for (const [what, text, wants] of SAID_TESTS) {
      for (const [platform, want] of Object.entries(wants)) {
        const got = gcmSaid(text, platform);
        if (got !== want) failures.push(`self-test: gcmSaid (${what}, ${platform}) gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
        const run = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "gcm-said", platform], { input: text, encoding: "utf8" });
        const ok = want ? run.status === 0 && run.stdout === `${want}\n` : run.status === 1 && run.stdout === "";
        if (!ok) failures.push(`self-test: setup-check.mjs gcm-said ${platform} (${what}) gave exit ${run.status} and ${JSON.stringify(run.stdout)}`);
      }
    }
    if (gcmSaid(red(SAID.missing) + SESSION, "linux") !== "") failures.push("self-test: gcmSaid for a platform it doesn't know gave a sentence");
    for (const [args, want] of [[["windows", "wont-start"], STOPS.windows["wont-start"]], [["mac", "not-set-up"], STOPS.mac["not-set-up"]], ...["download", "mismatch", "unchecked", "unpack", "wont-run"].map((kind) => [["mac", kind], STOPS.mac[kind]]), [["mac", "ready"], ""]]) {
      const run = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "gcm-stop", ...args], { encoding: "utf8" });
      const ok = want ? run.status === 0 && run.stdout === `${want}\n` : run.status === 1 && run.stdout === "";
      if (!ok) failures.push(`self-test: setup-check.mjs gcm-stop ${args.join(" ")} gave exit ${run.status} and ${JSON.stringify(run.stdout)}`);
    }
    // gcm-ask (#375): the first paragraph of the Mac's download question, missing or replace; anything else is nothing. The missing line
    // is the first sentence of the Mac missing stop, word for word.
    const ASKS = {
      missing: `${NEEDS} this Mac doesn't have it.`,
      replace: `${NEEDS} the copy in the setup folder is out of date or won't start.`,
    };
    for (const [args, want] of [[["mac", "missing"], ASKS.missing], [["mac", "replace"], ASKS.replace], [["windows", "missing"], ""], [["mac", "wont-start"], ""], [["mac", "constructor"], ""], [["toString", "missing"], ""]]) {
      const got = gcmAsk(...args);
      if (got !== want) failures.push(`self-test: gcmAsk(${args.map((a) => JSON.stringify(a)).join(", ")}) gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
      const run = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "gcm-ask", ...args], { encoding: "utf8" });
      const ok = want ? run.status === 0 && run.stdout === `${want}\n` : run.status === 1 && run.stdout === "";
      if (!ok) failures.push(`self-test: setup-check.mjs gcm-ask ${args.join(" ")} gave exit ${run.status} and ${JSON.stringify(run.stdout)}`);
    }
    const firstSentence = (text) => /^.*?\.(?=\s|$)/.exec(text)?.[0] ?? "";
    if (gcmAsk("mac", "missing") !== firstSentence(gcmStop("mac", "missing"))) {
      failures.push(`self-test: the gcm-ask missing line (${JSON.stringify(gcmAsk("mac", "missing"))}) isn't the first sentence of the Mac missing stop (${JSON.stringify(firstSentence(gcmStop("mac", "missing")))})`);
    }
    // gcm-macos (#376): the macOS floor of the Git Credential Manager setup can download (GCM_MACOS_FLOOR, 14). Below it, the too-old
    // stop, naming the version as sw_vers printed it, and exit 0; at or above it, or text that names no version, nothing and exit 1.
    const tooOld = (version) => `${NEEDS} the one setup can download needs macOS 14 or newer. This Mac has macOS ${version}. Update macOS, or ask your IT admin to install Git Credential Manager.`;
    if (GCM_MACOS_FLOOR !== 14) failures.push(`self-test: GCM_MACOS_FLOOR is ${GCM_MACOS_FLOOR}, not 14 (Git Credential Manager 3's oldest macOS)`);
    const MACOS_TESTS = [
      ["13.6.1", tooOld("13.6.1")],
      ["13.6.1\n", tooOld("13.6.1")],
      ["12", tooOld("12")],
      ["10.15.7", tooOld("10.15.7")],
      ["14", ""],
      ["14.0", ""],
      ["15.2", ""],
      ["26.1", ""],
      ["", ""],
      ["garbage", ""],
      ["13.x", ""],
      ["ProductVersion: 13.6.1", ""],
    ];
    for (const [text, want] of MACOS_TESTS) {
      const got = gcmMacosStop(text);
      if (got !== want) failures.push(`self-test: gcmMacosStop(${JSON.stringify(text)}) gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
      const run = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "gcm-macos", text], { encoding: "utf8" });
      const ok = want ? run.status === 0 && run.stdout === `${want}\n` : run.status === 1 && run.stdout === "";
      if (!ok) failures.push(`self-test: setup-check.mjs gcm-macos ${JSON.stringify(text)} gave exit ${run.status} and ${JSON.stringify(run.stdout)}`);
    }
    {
      const run = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "gcm-macos"], { encoding: "utf8" });
      if (run.status !== 1 || run.stdout !== "") failures.push(`self-test: setup-check.mjs gcm-macos with no text gave exit ${run.status} and ${JSON.stringify(run.stdout)}`);
    }
    // The Git Credential Manager words rule: red on a fixture of each kind, then the installers on the repository.
    const literal = (what, rel, text, count) => {
      const got = gcmLiteralProblems(rel, text);
      if (got.length !== count) failures.push(`self-test: Git Credential Manager words rule, ${what}: expected ${count} problem(s), got ${got.length}: ${JSON.stringify(got)}`);
    };
    literal("a PowerShell stop that holds the Windows sentence", "scripts/install/install-windows.ps1", `Stop-Setup "${STOPS.windows.missing}"\n`, 1);
    literal("a Mac stop that holds the won't-start sentence", "scripts/install/install-mac.sh", `stop "${STOPS.mac["wont-start"]}"\n`, 1);
    literal("a Node.js stop that holds the tail alone", "scripts/install/install-windows.mjs", 'stopSetup("To go on, download the .pkg file for your Mac and open it.");\n', 1);
    literal("a Mac question that holds the replace cause line", "scripts/install/install-mac.sh", `confirm "${ASKS.replace}" "Download"\n`, 1);
    literal("a Mac stop that holds the mismatch sentence", "scripts/install/install-mac.sh", `stop "${STOPS.mac.mismatch}"\n`, 1);
    literal("a Mac stop that holds the download failure's first sentence", "scripts/install/install-mac.sh", 'stop "Couldn\'t download Git Credential Manager from GitHub."\n', 1);
    literal("a Mac stop that holds the couldn't-check sentence's start", "scripts/install/install-mac.sh", 'stop "Setup couldn\'t check the Git Credential Manager download."\n', 1);
    literal("a Mac stop that holds the unpack sentence", "scripts/install/install-mac.sh", 'stop "Couldn\'t unpack Git Credential Manager into the setup folder."\n', 1);
    literal("a Mac stop that holds the won't-run sentence", "scripts/install/install-mac.sh", 'stop "Git Credential Manager was downloaded, but this Mac wouldn\'t run it from the setup folder."\n', 1);
    literal("a Mac stop that holds the too-old sentence", "scripts/install/install-mac.sh", 'stop "This needs macOS 14 or newer. This Mac has macOS $v."\n', 1);
    literal("the step line the check prints is not a stop", "scripts/install/install-mac.sh", 'step "Checking the download against $checksum"\n', 0);
    literal("a Mac question that holds the replace cause alone", "scripts/install/install-mac.sh", 'ask="Your copy: the copy in the setup folder is out of date or won\'t start."\n', 1);
    literal("a stop that takes the sentence from the Module", "scripts/install/install-mac.sh", 'gcm="$(node "$SETUP_CHECK" gcm-said mac < "$MS_ERRORS")"\n', 0);
    literal("a comment that names the sentence", "scripts/install/install-mac.sh", `# the stop says "${STOPS.mac.missing}"\n`, 0);
    literal("the Module itself", "scripts/install/setup-check.mjs", `const S = "${STOPS.windows.missing}";\n`, 0);
    for (const rel of files) failures.push(...gcmLiteralProblems(rel, fs.readFileSync(path.join(APP, rel), "utf8")));
  }
  // The registration stop (setup-check.mjs msStop, msStopText, the command ms-stop; spec #281, ticket #291): one table reads what the
  // setup tool printed on its error stream after a failed `app init` and picks the stop; the first row that matches the reason wins. The
  // sentences are written out here in full, as the spec has them: a change to the words is a change to these fixtures too. All the text is made up.
  {
    const FALLBACK = "Microsoft didn't register the app.";
    // The computer's proxy settings as no proxy: every fixture says so itself, so none reads this computer's own settings.
    const NO_READING = { kind: "none", address: "", leaveOut: [] };
    const SCRIPT_READING = { kind: "script", address: "", leaveOut: [] };
    const SETTING = '"Allow app creation with the Copilot Managed Runtime command line interface (CLI)"';
    const WHERE = "(in the admin center, under Copilot > Settings > Managed apps)";
    const SENTENCE = {
      accounts:
        "Microsoft didn't register the app: more than one account is signed in to Microsoft's setup tool on this computer, and none is chosen. It is your move: run setup again. It offers to sign those accounts out, and then you sign in with your Microsoft 365 work or school account.",
      aadsts:
        "Microsoft didn't register the app: Microsoft refused the request. This is for your IT admin: give them the line below, because its AADSTS code is what they look up in the sign-in logs.",
      timeout:
        "Microsoft didn't register the app: it took too long to set up your developer environment. It is your move: wait a few minutes, then run setup again. If it stops here again, this is for your IT admin: ask them for an environment ID for Mordecai, then run setup again and paste it when it asks.",
      noEnvironment:
        "Microsoft didn't register the app: it couldn't give you a developer environment. This is for your IT admin: ask them for an environment ID for Mordecai, then run setup again and paste it when it asks. If your organization uses environment routing, they can also add you to a group that a routing rule covers, so that you get an environment of your own.",
      creation: `Microsoft didn't register the app: that environment doesn't let people create apps with the setup tool. This is for your IT admin: ask them to turn on ${SETTING} for that environment ${WHERE}, or to make you an admin of that environment.`,
      nothingId: `Microsoft didn't register the app. Check the environment ID first. If it is right, this is for your IT admin: ask them to check that ${SETTING} is on for that environment ${WHERE}, and that Copilot Managed Runtime is available to your organization.`,
      nothingNoId:
        "Microsoft didn't register the app. Ask your IT admin whether Copilot Managed Runtime is turned on for you. If it is, ask them for an environment ID for Mordecai, then run setup again and paste it when it asks. This is for your IT admin: show them this message.",
    };
    const ACCOUNTS = red("Multiple accounts are cached and no active account is selected.\n  ana@contoso.example\n  ben@fabrikam.example\nRun `ms auth switch` to choose the account to use.") + SESSION;
    const ACCOUNTS_SAID = "Multiple accounts are cached and no active account is selected. <email> <email> Run `ms auth switch` to choose the account to use.";
    const AADSTS_53003 =
      "AADSTS53003: Access has been blocked by Conditional Access policies. The access policy does not allow token issuance. Trace ID: 0f8e3c2a-1b4d-4e5f-8a9b-0c1d2e3f4a5b Correlation ID: 9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d Timestamp: 2026-12-10 09:41:07Z";
    const AADSTS_53003_SAID = "AADSTS53003: Access has been blocked by Conditional Access policies. The access policy does not allow token issuance. Timestamp: 2026-12-10 09:41:07Z";
    const TIMEOUT =
      red("Failed to resolve a developer environment.\n  Timed out waiting for a Developer environment to provision. Try again.\nTo retry, run the same command again. Alternatively, pass --environment-id <id> to use a known environment.") +
      red("Command failed: app init.") + SESSION;
    const NOT_PLACED = red("The environment is not enabled for Copilot Managed Runtime (fake).") + SESSION;
    const CREATION = red("App creation with the Copilot Managed Runtime command line interface (CLI) is disabled for this environment (assumed wording).") + SESSION;
    const stopWith = (sentence, line) => (line ? `${sentence}\n\nMicrosoft said: ${line}` : sentence);
    const REGISTER_TESTS = [
      // one per row, on text of that wording
      ["several cached accounts, no ID", ACCOUNTS, false, "accounts", SENTENCE.accounts, ACCOUNTS_SAID],
      ["several cached accounts, with an ID", ACCOUNTS, true, "accounts", SENTENCE.accounts, ACCOUNTS_SAID],
      ["an AADSTS code, no ID", red(AADSTS_53003) + SESSION, false, "aadsts", SENTENCE.aadsts, AADSTS_53003_SAID],
      ["an AADSTS code, with an ID", red(AADSTS_53003) + SESSION, true, "aadsts", SENTENCE.aadsts, AADSTS_53003_SAID],
      ["too slow, no ID", TIMEOUT, false, "timeout", SENTENCE.timeout, "Failed to resolve a developer environment. Timed out waiting for a Developer environment to provision. Try again. To retry, run the same command again. Alternatively, pass --environment-id <id> to use a known environment."],
      ["no developer environment, no ID", NO_ENVIRONMENT, false, "no-environment", SENTENCE.noEnvironment, NO_ENVIRONMENT_SAID],
      ["app creation refused (assumed wording), with an ID", CREATION, true, "creation-refused", SENTENCE.creation, "App creation with the Copilot Managed Runtime command line interface (CLI) is disabled for this environment (assumed wording)."],
      ["nothing placed, no ID", NOT_PLACED, false, "nothing", SENTENCE.nothingNoId, "The environment is not enabled for Copilot Managed Runtime (fake)."],
      ["nothing placed, with an ID", NOT_PLACED, true, "nothing", SENTENCE.nothingId, "The environment is not enabled for Copilot Managed Runtime (fake)."],
      // the order: accounts, then AADSTS, then too slow, then no environment
      ["accounts text that also says developer environment", red("Multiple accounts are cached and no active account is selected. Could not provision a Developer environment (status 400).") + SESSION, false, "accounts", SENTENCE.accounts,
        "Multiple accounts are cached and no active account is selected. Could not provision a Developer environment (status 400)."],
      ["AADSTS text that also says developer environment", red("AADSTS50076: Could not provision a developer environment (fake).") + SESSION, false, "aadsts", SENTENCE.aadsts, "AADSTS50076: Could not provision a developer environment (fake)."],
      // the capital D alone is the no-environment row (matched ignoring case)
      ["only a capital D developer environment", red("Could not provision a Developer environment for your tenant (status 400).") + SESSION, false, "no-environment", SENTENCE.noEnvironment, "Could not provision a Developer environment for your tenant (status 400)."],
      // the path limits: with an ID the tool skips the lookup, so these words cannot be the cause there
      ["too slow text, with an ID", TIMEOUT, true, "nothing", SENTENCE.nothingId, "Failed to resolve a developer environment. Timed out waiting for a Developer environment to provision. Try again. To retry, run the same command again. Alternatively, pass --environment-id <id> to use a known environment."],
      ["no developer environment text, with an ID", NO_ENVIRONMENT, true, "nothing", SENTENCE.nothingId, NO_ENVIRONMENT_SAID],
      ["the creation-refused text, no ID", CREATION, false, "nothing", SENTENCE.nothingNoId, "App creation with the Copilot Managed Runtime command line interface (CLI) is disabled for this environment (assumed wording)."],
      // a code in an earlier print or a warning is not the reason
      ["an AADSTS code only in an earlier print", red("AADSTS50020: an earlier problem (fake).") + "Retrying\n" + red("The environment is not enabled for Copilot Managed Runtime (fake).") + SESSION, false, "nothing", SENTENCE.nothingNoId, "The environment is not enabled for Copilot Managed Runtime (fake)."],
      ["an AADSTS code only in a yellow warning", yellow("AADSTS50076 asks for more (fake).") + red("The environment is not enabled for Copilot Managed Runtime (fake).") + SESSION, false, "nothing", SENTENCE.nothingNoId, "The environment is not enabled for Copilot Managed Runtime (fake)."],
      // a 400-character print with the code after character 300: the AADSTS stop, the code whole in the line
      ["an AADSTS code after character 300", red(AADSTS_LATE) + SESSION, false, "aadsts", SENTENCE.aadsts, `${AADSTS_LATE.slice(0, 300 - "... AADSTS50076".length).trimEnd()}... AADSTS50076`],
      // nothing the tool said: the sentence for the path, no "Microsoft said" part
      ["no text, no ID", "", false, "nothing", SENTENCE.nothingNoId, ""],
      ["no text, with an ID", "", true, "nothing", SENTENCE.nothingId, ""],
      ["only a session line", SESSION, false, "nothing", SENTENCE.nothingNoId, ""],
    ];
    // Every row but several accounts ends with the account sentence (#359); with no account given, its unnamed form.
    const REGISTER_ACCOUNT_UNNAMED =
      'Setup used the account Microsoft\'s setup tool is signed in to. If that isn\'t your Microsoft 365 work or school account, it is your move: run setup again and choose "Use a different account".';
    for (const [what, text, withId, cause, rowSentence, line] of REGISTER_TESTS) {
      const sentence = cause === "accounts" ? rowSentence : `${rowSentence} ${REGISTER_ACCOUNT_UNNAMED}`;
      const got = msStop("register", text, { withId, platform: "windows", reading: NO_READING });
      const want = { cause, sentence, line };
      if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`self-test: msStop register (${what}) gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
      // the command prints the sentence, then a blank line and "Microsoft said: <line>" when there is a line
      const run = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "ms-stop", "register", withId ? "with-id" : "no-id", "windows", FALLBACK], { input: text, encoding: "utf8" });
      if (run.status !== 0 || run.stdout !== `${stopWith(sentence, line)}\n`) failures.push(`self-test: setup-check.mjs ms-stop register (${what}) gave exit ${run.status} and ${JSON.stringify(run.stdout)}`);
      if (msStopText(got) !== stopWith(sentence, line)) failures.push(`self-test: msStopText (${what}) gave ${JSON.stringify(msStopText(got))}`);
    }
    // a 150-character service message: the cut drops "--environment-id" from the line, and the stop's own sentence still says what to ask for
    {
      const got = msStop("register", LONG_PRINT, { withId: false, platform: "windows", reading: NO_READING });
      if (got.line.includes("--environment-id")) failures.push("self-test: msStop register (a 150-character service message) kept --environment-id in the line");
      if (got.cause !== "no-environment" || !msStopText(got).includes("environment ID for Mordecai")) failures.push(`self-test: msStop register (a 150-character service message) gave ${JSON.stringify(got)}`);
    }
    // the first row's readings come first and stay theirs: Git Credential Manager (each platform's stop alone, as gcm-said gives it), and a certificate
    {
      const gcmText = red("Git Credential Manager is required for the native app flow but was not found. Install Git Credential Manager, then run `git-credential-manager configure` and retry.") + SESSION;
      for (const platform of ["windows", "mac"]) {
        const got = msStop("register", gcmText, { withId: false, platform, reading: NO_READING });
        if (got.cause !== "gcm" || got.sentence !== gcmSaid(gcmText, platform)) failures.push(`self-test: msStop register (Git Credential Manager, ${platform}) gave ${JSON.stringify(got)}`);
      }
      const certificate = red("TLS certificate trust failed. Configure your operating system and Node.js to trust your organization's certificate authority, then try again.") + SESSION;
      const got = msStop("register", certificate, { withId: false, platform: "windows", fallback: FALLBACK, reading: NO_READING });
      if (got.cause !== "tool" || got.sentence !== `${FALLBACK} ${TOOL_CERTIFICATE_LEAD}`) failures.push(`self-test: msStop register (a certificate the network showed) gave ${JSON.stringify(got)}`);
      // an unreachable service with a run that carries a proxy: the proxy sentence (package 4), in the Module's order
      const offline = red("Network request failed for POST https://api.fake-ms.invalid/apps. DNS lookup failed - unable to resolve hostname.") + SESSION;
      const viaProxy = msStop("register", offline, { withId: false, platform: "windows", fallback: FALLBACK, env: { HTTPS_PROXY: "http://proxy.fake-ms.invalid:8080" }, reading: NO_READING });
      if (viaProxy.cause !== "tool" || viaProxy.sentence !== `${FALLBACK} ${proxySentence("Microsoft's setup service", "the line below")}`) failures.push(`self-test: msStop register (unreachable through a proxy) gave ${JSON.stringify(viaProxy)}`);
      // a computer that finds its proxy through a script: the script sentence, with the run's own variables empty (#281 review)
      const viaScript = msStop("register", offline, { withId: false, platform: "windows", fallback: FALLBACK, env: {}, reading: SCRIPT_READING });
      if (viaScript.cause !== "tool" || viaScript.sentence !== `${FALLBACK} ${scriptSentence("the line below")}`) failures.push(`self-test: msStop register (unreachable through a proxy script) gave ${JSON.stringify(viaScript)}`);
      // the default reading is the computer's own, read once for the stop (as toolLead's), and it is the one the route without PowerShell passes
      for (const [platform, settings] of [["win32", "    AutoConfigURL    REG_SZ    http://wpad.fake-ms.invalid/wpad.dat\n"], ["darwin", "<dictionary> {\n  ProxyAutoConfigEnable : 1\n}\n"]]) {
        if (process.platform !== platform) continue;
        const settingsFile = path.join(os.tmpdir(), `mordecai-ms-stop-proxy-${process.pid}.txt`);
        fs.writeFileSync(settingsFile, settings);
        try {
          for (const [step, stopFallback] of [["register", FALLBACK], ["sign-in", "Sign-in didn't finish."]]) {
            const got = msStop(step, offline, { fallback: stopFallback, env: { MORDECAI_PROXY_SETTINGS: settingsFile } });
            if (got.cause !== "tool" || got.sentence !== `${stopFallback} ${scriptSentence("the line below")}`) failures.push(`self-test: msStop ${step} with no reading, on a computer whose proxy is a script, gave ${JSON.stringify(got)}`);
          }
        } finally {
          fs.rmSync(settingsFile, { force: true });
        }
      }
    }
    // The sign-in stop (spec #281, ticket #294): the same Module, the step "sign-in". The readings of the packages before come first, then
    // an AADSTS code, then nothing placed, which is today's sentence byte for byte. The several-accounts text never comes from `auth login`.
    {
      const SIGN_IN_FALLBACK = "Sign-in didn't finish.";
      const SIGN_IN = {
        aadsts:
          "Sign-in didn't finish: Microsoft refused it. Check that you signed in with your Microsoft 365 work or school account. If you did, this is for your IT admin: give them the line below, because its AADSTS code is what they look up in the sign-in logs.",
        nothing: "Sign-in didn't finish. If your account was refused, ask your IT admin whether Copilot Managed Runtime is turned on for you.",
      };
      const AADSTS_50020 = "AADSTS50020: User account from identity provider does not exist in tenant (fake, FAKE_MS_FAIL=login).";
      const AADSTS_QUOTED = "AADSTS50020: User account 'ana@contoso.example' from identity provider 'https://sts.fake-ms.invalid/' does not exist in tenant 'Contoso Ltd'.";
      const AADSTS_QUOTED_SAID = "AADSTS50020: User account '<name>' from identity provider '<name>' does not exist in tenant '<name>'.";
      const PLAIN = "Sign-in failed (fake, FAKE_MS_FAIL=login-plain).";
      const SIGN_IN_TESTS = [
        ["an AADSTS code", red(AADSTS_50020) + SESSION, "aadsts", SIGN_IN.aadsts, AADSTS_50020],
        ["an AADSTS code with quoted names", red(AADSTS_QUOTED) + SESSION, "aadsts", SIGN_IN.aadsts, AADSTS_QUOTED_SAID],
        ["a plain failure", red(PLAIN) + SESSION, "nothing", SIGN_IN.nothing, PLAIN],
        ["a plain failure in the tool's own words about the environment", red("The environment is not enabled for Copilot Managed Runtime (fake).") + SESSION, "nothing", SIGN_IN.nothing, "The environment is not enabled for Copilot Managed Runtime (fake)."],
        ["an AADSTS code only in an earlier print", red("AADSTS50020: an earlier problem (fake).") + "Retrying\n" + red(PLAIN) + SESSION, "nothing", SIGN_IN.nothing, PLAIN],
        ["an AADSTS code only in a yellow warning", yellow("AADSTS50076 asks for more (fake).") + red(PLAIN) + SESSION, "nothing", SIGN_IN.nothing, PLAIN],
        ["an empty text", "", "nothing", SIGN_IN.nothing, ""],
        ["only a session line", SESSION, "nothing", SIGN_IN.nothing, ""],
        // the register-only rows never read a sign-in
        ["several cached accounts text", ACCOUNTS, "nothing", SIGN_IN.nothing, ACCOUNTS_SAID],
        ["no developer environment text", NO_ENVIRONMENT, "nothing", SIGN_IN.nothing, NO_ENVIRONMENT_SAID],
      ];
      // Each row ends with the sign-in account sentence (#359).
      const SIGN_IN_ACCOUNT = "When you run setup again, the browser asks which account to use: choose your Microsoft 365 work or school account.";
      for (const [what, text, cause, rowSentence, line] of SIGN_IN_TESTS) {
        const sentence = `${rowSentence} ${SIGN_IN_ACCOUNT}`;
        const got = msStop("sign-in", text, { platform: "windows", reading: NO_READING });
        if (JSON.stringify(got) !== JSON.stringify({ cause, sentence, line })) failures.push(`self-test: msStop sign-in (${what}) gave ${JSON.stringify(got)}, expected ${JSON.stringify({ cause, sentence, line })}`);
        const run = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "ms-stop", "sign-in", "windows", SIGN_IN_FALLBACK], { input: text, encoding: "utf8" });
        if (run.status !== 0 || run.stdout !== `${stopWith(sentence, line)}\n`) failures.push(`self-test: setup-check.mjs ms-stop sign-in (${what}) gave exit ${run.status} and ${JSON.stringify(run.stdout)}`);
      }
      // the readings of packages 2, 3 and 4 stay ahead of the rows, with the sign-in clause in front
      const certificate = red("TLS certificate trust failed. Configure your operating system and Node.js to trust your organization's certificate authority, then try again.") + SESSION;
      const cert = msStop("sign-in", certificate, { platform: "windows", fallback: SIGN_IN_FALLBACK, reading: NO_READING });
      if (cert.cause !== "tool" || cert.sentence !== `${SIGN_IN_FALLBACK} ${TOOL_CERTIFICATE_LEAD}`) failures.push(`self-test: msStop sign-in (a certificate the network showed) gave ${JSON.stringify(cert)}`);
      const offline = red("Network request failed for POST https://api.fake-ms.invalid/apps. DNS lookup failed - unable to resolve hostname.") + SESSION;
      const viaProxy = msStop("sign-in", offline, { platform: "windows", fallback: SIGN_IN_FALLBACK, env: { HTTPS_PROXY: "http://proxy.fake-ms.invalid:8080" }, reading: NO_READING });
      if (viaProxy.cause !== "tool" || viaProxy.sentence !== `${SIGN_IN_FALLBACK} ${proxySentence("Microsoft's setup service", "the line below")}`) failures.push(`self-test: msStop sign-in (unreachable through a proxy) gave ${JSON.stringify(viaProxy)}`);
      const viaScript = msStop("sign-in", offline, { platform: "windows", fallback: SIGN_IN_FALLBACK, env: {}, reading: SCRIPT_READING });
      if (viaScript.cause !== "tool" || viaScript.sentence !== `${SIGN_IN_FALLBACK} ${scriptSentence("the line below")}`) failures.push(`self-test: msStop sign-in (unreachable through a proxy script) gave ${JSON.stringify(viaScript)}`);
      // the fallback clause is the shell's: with none given, the Module's own clause is used
      if (msStop("sign-in", certificate, { platform: "windows", reading: NO_READING }).sentence !== `${SIGN_IN_FALLBACK} ${TOOL_CERTIFICATE_LEAD}`) failures.push("self-test: msStop sign-in with no fallback clause did not use \"Sign-in didn't finish.\"");
      // the command: no path word, and a platform that is neither windows nor mac is usage
      for (const args of [["sign-in", "no-id", "windows"], ["sign-in", "linux"]]) {
        const run = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "ms-stop", ...args], { input: "", encoding: "utf8" });
        if (run.status !== 2) failures.push(`self-test: setup-check.mjs ms-stop ${args.join(" ")} gave exit ${run.status}, expected 2 (usage)`);
      }
      const bare = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "ms-stop", "sign-in"], { input: "", encoding: "utf8" });
      if (bare.status !== 0 || bare.stdout !== `${SIGN_IN.nothing} ${SIGN_IN_ACCOUNT}\n`) failures.push(`self-test: setup-check.mjs ms-stop sign-in gave exit ${bare.status} and ${JSON.stringify(bare.stdout)}`);
    }
    // an unknown step, or a path that is neither with-id nor no-id: null, and exit 2 from the command
    if (msStop("frobnicate", "", { withId: false }) !== null) failures.push("self-test: msStop for an unknown step gave something");
    for (const args of [["frobnicate", "no-id", "windows"], ["register", "maybe-id", "windows"], ["register"]]) {
      const run = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "ms-stop", ...args], { input: "", encoding: "utf8" });
      if (run.status !== 2) failures.push(`self-test: setup-check.mjs ms-stop ${args.join(" ")} gave exit ${run.status}, expected 2 (usage)`);
    }
    // The registration words rule: red on a fixture that puts a no-ID stop sentence back in a shell, then the installers on the repository.
    const registerLiteral = (what, rel, text, count) => {
      const got = msStopLiteralProblems(rel, text);
      if (got.length !== count) failures.push(`self-test: registration words rule, ${what}: expected ${count} problem(s), got ${got.length}: ${JSON.stringify(got)}`);
    };
    registerLiteral("a PowerShell stop that holds the no-ID sentence", "scripts/install/install-windows.ps1", `Stop-Setup "${SENTENCE.nothingNoId}"\n`, 1);
    registerLiteral("a Mac stop that holds the no-ID advice", "scripts/install/install-mac.sh", `register_stop "Microsoft didn't register the app." "Ask your IT admin whether Copilot Managed Runtime is turned on for you."\n`, 1);
    registerLiteral("a Node.js stop that holds the no-developer-environment words", "scripts/install/install-windows.mjs", 'stopSetup("Microsoft couldn\'t give you a developer environment.");\n', 1);
    registerLiteral("a Node.js stop that holds the too-slow words", "scripts/install/install-windows.mjs", 'stopSetup("Microsoft didn\'t register the app: it took too long to set up your developer environment.");\n', 1);
    registerLiteral("a stop that is the fallback clause alone", "scripts/install/install-windows.ps1", `Stop-Setup "${FALLBACK}" -Said $MsSaid\n`, 0);
    registerLiteral("the ID path's old advice (#293)", "scripts/install/install-mac.sh", `register_stop "${FALLBACK}" "Check the environment ID, or ask your IT admin whether Copilot Managed Runtime is turned on for that environment."\n`, 1);
    registerLiteral("the ID path's old advice, as a Node.js stop's words", "scripts/install/install-windows.mjs", `stopSetup("Check the environment ID, or ask your IT admin whether Copilot Managed Runtime is turned on for that environment.");\n`, 1);
    registerLiteral("the old ID advice inside the Module itself is exempt", "scripts/install/setup-check.mjs", `const S = "Check the environment ID, or ask your IT admin whether Copilot Managed Runtime is turned on for that environment.";\n`, 0);
    // The sign-in stop (ticket #294): its sentences are the Module's too; a shell holds only "Sign-in didn't finish."
    registerLiteral("a Mac sign-in stop that holds today's sentence", "scripts/install/install-mac.sh", `ms_stop "Sign-in didn't finish." "If your account was refused, ask your IT admin whether Copilot Managed Runtime is turned on for you."\n`, 1);
    registerLiteral("a PowerShell sign-in stop that holds today's sentence", "scripts/install/install-windows.ps1", `Stop-Setup (Get-MsStop "Sign-in didn't finish." 'If your account was refused, ask your IT admin whether Copilot Managed Runtime is turned on for you.') -Said $MsSaid\n`, 1);
    registerLiteral("a Node.js sign-in stop that holds the AADSTS sentence", "scripts/install/install-windows.mjs", 'stopSetup("Sign-in didn\'t finish: Microsoft refused it.");\n', 1);
    registerLiteral("a sign-in stop that holds the account advice", "scripts/install/install-mac.sh", 'stop "Check that you signed in with your Microsoft 365 work or school account."\n', 1);
    registerLiteral("a sign-in stop that is the fallback clause alone", "scripts/install/install-windows.mjs", 'stopSetup("Sign-in didn\'t finish.", { said: login.said });\n', 0);
    registerLiteral("a Mac stop that holds the ID path's nothing-placed key", "scripts/install/install-mac.sh", 'stop "Microsoft didn\'t register the app. Check the environment ID first."\n', 1);
    registerLiteral("a Node.js stop that holds the creation-refused sentence", "scripts/install/install-windows.mjs", 'stopSetup("Microsoft didn\'t register the app: that environment doesn\'t let people create apps with the setup tool.");\n', 1);
    registerLiteral("a PowerShell stop that holds the creation-refused setting", "scripts/install/install-windows.ps1", `Stop-Setup 'Turn on "Allow app creation with the Copilot Managed Runtime command line interface (CLI)"'\n`, 1);
    registerLiteral("a comment that names the sentence", "scripts/install/install-windows.ps1", `# the stop says "${SENTENCE.accounts}"\n`, 0);
    registerLiteral("the Module itself", "scripts/install/setup-check.mjs", `const S = "${SENTENCE.accounts}";\n`, 0);
    for (const rel of files) failures.push(...msStopLiteralProblems(rel, fs.readFileSync(path.join(APP, rel), "utf8")));
  }
  // The stop for a blocked setup tool (setup-check.mjs blockedToolStop, setupFolderShown, the command blocked-tool; spec #275, ticket #278):
  // Windows' refusal "This program is blocked by group policy" on the tool's error stream gives the stop that says Windows blocked it and
  // that it is for the IT admin, and nothing for any other text, so every other stop keeps its words. The stop is written out here in full,
  // as the spec has it: a change to the words is a change to these fixtures too.
  {
    const REFUSAL = "This program is blocked by group policy. For more information, contact your system administrator.";
    const DEFAULT_FOLDER = "%LOCALAPPDATA%\\MordecaiSetup";
    const stop = (folder, line = REFUSAL) =>
      `Microsoft's setup tool didn't start: Windows blocked it. Your organization's rules don't let programs run from the setup folder (${folder}). This is for your IT admin: ask them to allow the places listed in INSTALL.md under "For your IT admin: where AppLocker blocks scripts and programs".\n\nWindows said: ${line}`;
    const BLOCKED_TESTS = [
      ["the refusal alone", `${REFUSAL}\n`, stop(DEFAULT_FOLDER)],
      ["the refusal alone with Windows' line breaks", `${REFUSAL}\r\n`, stop(DEFAULT_FOLDER)],
      ["the refusal after other lines (errorLine reads the last line)", `The system is starting.\n${REFUSAL}\nPress any key to continue . . .\n`, stop(DEFAULT_FOLDER)],
      ["the refusal with leading spaces", `  ${REFUSAL}\n`, stop(DEFAULT_FOLDER)],
      ["a red error print from the tool wins", red("Deployment failed: the service returned 500.") + `${REFUSAL}\n` + SESSION, ""],
      ["a red print that is only a session line still wins", `${REFUSAL}\n` + SESSION, ""],
      ["the data loss prevention block", red("The API 'shared_office365' is blocked by your organization's data loss prevention (DLP) policy."), ""],
      ["the same line with no red", "The API 'shared_office365' is blocked by your organization's data loss prevention (DLP) policy.\n", ""],
      ["a sign-in refusal", red("AADSTS50020: User account from identity provider does not exist in tenant.") + SESSION, ""],
      ["cmd's 'is not recognized' line", "'ms' is not recognized as an internal or external command,\r\noperable program or batch file.\r\n", ""],
      ["the refusal's words in the middle of a line", `Error: ${REFUSAL}\n`, ""],
      ["nothing", "", ""],
    ];
    for (const [what, text, want] of BLOCKED_TESTS) {
      const got = blockedToolStop(text, DEFAULT_FOLDER);
      if (got !== want) failures.push(`self-test: blockedToolStop (${what}) gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
      const run = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "blocked-tool", DEFAULT_FOLDER], { input: text, encoding: "utf8" });
      const ok = want ? run.status === 0 && run.stdout === `${want}\n` : run.status === 1 && run.stdout === "";
      if (!ok) failures.push(`self-test: setup-check.mjs blocked-tool (${what}) gave exit ${run.status} and ${JSON.stringify(run.stdout)}`);
    }
    // The setup folder as the stop shows it: the default by its variable (no user-folder name), one set by the environment as it was set.
    const shown = (env) => setupFolderShown(env);
    if (shown({ LOCALAPPDATA: "C:\\Users\\someone\\AppData\\Local" }) !== DEFAULT_FOLDER) failures.push(`self-test: setupFolderShown with the default folder gave ${JSON.stringify(shown({ LOCALAPPDATA: "C:\\Users\\someone\\AppData\\Local" }))}, expected ${JSON.stringify(DEFAULT_FOLDER)}`);
    if (shown({}) !== DEFAULT_FOLDER) failures.push(`self-test: setupFolderShown with nothing set gave ${JSON.stringify(shown({}))}`);
    if (shown({ MORDECAI_SETUP_DIR: "D:\\Tools\\Setup" }) !== "D:\\Tools\\Setup") failures.push(`self-test: setupFolderShown with MORDECAI_SETUP_DIR set gave ${JSON.stringify(shown({ MORDECAI_SETUP_DIR: "D:\\Tools\\Setup" }))}`);
    if (shown({ MORDECAI_SETUP_DIR: "" }) !== DEFAULT_FOLDER) failures.push("self-test: setupFolderShown with MORDECAI_SETUP_DIR empty didn't give the default");
    if (blockedToolStop(`${REFUSAL}\n`, "D:\\Tools\\Setup") !== stop("D:\\Tools\\Setup")) failures.push("self-test: blockedToolStop with a folder set by the environment didn't show it as set");
    // The heading the stop and the guide share is the Module's one constant.
    if (IT_ADMIN_HEAD !== "For your IT admin: where AppLocker blocks scripts and programs") failures.push(`self-test: IT_ADMIN_HEAD is ${JSON.stringify(IT_ADMIN_HEAD)}`);
  }
  // The check before the sign-in (setup-check.mjs gcmState, gcm-state; spec #369 decision 1, #374): it mirrors the pinned tool's own
  // check, rule for rule, with an injected program runner. A computer here is what each start answers (by name, or a full path),
  // what `git --exec-path` and `git config --get-all credential.helper` answer, and which PATH folders hold an executable.
  {
    const startError = (outcome) => {
      if (outcome === "exit") return Object.assign(new Error("Command failed: --version"), { status: 1 });
      return Object.assign(new Error(`spawn ${outcome}`), { code: outcome, ...(outcome === "EBADARCH" ? { errno: -86 } : {}) });
    };
    // computer: { platform, byName: { name: outcome }, files: { full path: outcome }, execPath (string, or null when it fails),
    // helpers (the lines, or null when git config fails), PATH (folders), executables (full paths) }. An outcome is "ok", "ENOENT",
    // "EACCES", "EBADARCH" or "exit" (a non-zero --version). Every start is recorded, so a fixture can say what was never tried.
    const runnerFor = (computer) => {
      const started = [];
      const platform = computer.platform ?? "darwin";
      const sep = platform === "win32" ? ";" : ":";
      return {
        started,
        options: {
          platform,
          env: { PATH: (computer.PATH ?? []).join(sep) },
          start: (file) => {
            started.push(file);
            const outcome = /[\\/]/.test(file) ? (computer.files?.[file] ?? "ENOENT") : (computer.byName?.[file] ?? "ENOENT");
            return outcome === "ok" ? { success: true } : { success: false, error: startError(outcome) };
          },
          git: (args) => {
            if (args[0] === "--exec-path") return computer.execPath ? { success: true, stdout: `${computer.execPath}\n` } : { success: false, stdout: "" };
            if (computer.helpers === null) return { success: false, stdout: "" };
            const lines = computer.helpers ?? [];
            return lines.length ? { success: true, stdout: `${lines.join("\n")}\n` } : { success: false, stdout: "" };
          },
          isExecutable: (file) => (computer.executables ?? []).includes(file),
        },
      };
    };
    const GCM = "git-credential-manager";
    const MAC_DIR = "/usr/local/share/gcm-core";
    const MAC_GCM = `${MAC_DIR}/${GCM}`;
    const MAC_EXEC = "/Library/Developer/CommandLineTools/usr/libexec/git-core";
    const WIN_EXEC = "C:\\Program Files\\Git\\mingw64\\libexec\\git-core";
    const WIN_BIN_GCM = "C:\\Program Files\\Git\\mingw64\\bin\\git-credential-manager.exe";
    const onPath = { byName: { [GCM]: "ok" }, PATH: ["/usr/bin", MAC_DIR], executables: [MAC_GCM], execPath: MAC_EXEC };
    const SECRET = "!f() { echo password=fixture-not-a-secret; }; f";
    const STATE_TESTS = [
      // Lookup and order.
      ["found on PATH, set up", { ...onPath, helpers: ["manager"] }, "ready"],
      ["found on PATH, not set up: the first PATH folder that holds an executable of that name", { ...onPath, PATH: ["/usr/bin", "/opt/empty", MAC_DIR, "/opt/later"], executables: [MAC_GCM, `/opt/later/${GCM}`], helpers: [] }, `not-set-up !'${MAC_GCM}'`],
      ["found on PATH, a folder ahead holds one that isn't executable", { ...onPath, PATH: ["/opt/plain", MAC_DIR], executables: [MAC_GCM], helpers: [] }, `not-set-up !'${MAC_GCM}'`],
      ["only in the exec-path", { execPath: MAC_EXEC, files: { [`${MAC_EXEC}/${GCM}`]: "ok" }, helpers: [] }, `not-set-up !'${MAC_EXEC}/${GCM}'`],
      ["only in the Windows bin folder", { platform: "win32", execPath: WIN_EXEC, files: { [WIN_BIN_GCM]: "ok" }, helpers: [] }, `not-set-up !'${WIN_BIN_GCM}'`],
      ["only in the Windows bin folder, set up", { platform: "win32", execPath: WIN_EXEC, files: { [WIN_BIN_GCM]: "ok" }, helpers: ["manager"] }, "ready"],
      ["only the -core name", { byName: { [`${GCM}-core`]: "ok" }, PATH: [MAC_DIR], executables: [`${MAC_GCM}-core`], execPath: MAC_EXEC, helpers: [] }, `not-set-up !'${MAC_GCM}-core'`],
      ["the first name won't start and -core starts", { byName: { [GCM]: "EACCES", [`${GCM}-core`]: "ok" }, PATH: [MAC_DIR], executables: [`${MAC_GCM}-core`], execPath: MAC_EXEC, helpers: ["manager-core"] }, "ready"],
      ["both names not found", { execPath: MAC_EXEC, helpers: ["manager"] }, "missing"],
      ["both names not found, on Windows", { platform: "win32", execPath: WIN_EXEC, helpers: ["manager"] }, "missing"],
      ["the first name missing and -core won't start", { byName: { [`${GCM}-core`]: "exit" }, execPath: MAC_EXEC, helpers: ["manager"] }, "wont-start"],
      ["a permission refusal", { byName: { [GCM]: "EACCES" }, execPath: MAC_EXEC, helpers: ["manager"] }, "wont-start"],
      ["a wrong-chip refusal", { byName: { [GCM]: "EBADARCH" }, execPath: MAC_EXEC, helpers: ["manager"] }, "wont-start"],
      ["a non-zero --version", { byName: { [GCM]: "exit" }, execPath: MAC_EXEC, helpers: ["manager"] }, "wont-start"],
      ["one in the exec-path that won't start", { files: { [`${MAC_EXEC}/${GCM}`]: "EACCES" }, execPath: MAC_EXEC, helpers: ["manager"] }, "wont-start"],
      ["git --exec-path failing: a PATH-only lookup", { files: { [`${MAC_EXEC}/${GCM}`]: "ok" }, execPath: null, helpers: ["manager"] }, "missing"],
      // The helper values.
      ["manager", { ...onPath, helpers: ["manager"] }, "ready"],
      ["manager-core", { ...onPath, helpers: ["  manager-core  "] }, "ready"],
      ["a Mac path", { ...onPath, helpers: [MAC_GCM] }, "ready"],
      ["a quoted Windows path with .exe", { platform: "win32", execPath: WIN_EXEC, files: { [WIN_BIN_GCM]: "ok" }, helpers: ['"C:/Program Files/Git/mingw64/bin/git-credential-manager.exe"'] }, "ready"],
      ["the !'<path>' form, after an empty entry", { ...onPath, helpers: ["", "!'/Users/someone/gcm launcher/git-credential-manager'"] }, "ready"],
      ["osxkeychain", { ...onPath, helpers: ["osxkeychain"] }, `not-set-up !'${MAC_GCM}'`],
      ["a name that only starts the same", { ...onPath, helpers: ["/opt/git-credential-manager-helper"] }, `not-set-up !'${MAC_GCM}'`],
      ["an empty value", { ...onPath, helpers: [""] }, `not-set-up !'${MAC_GCM}'`],
      ["none at all", { ...onPath, helpers: [] }, `not-set-up !'${MAC_GCM}'`],
      ["git config failing", { ...onPath, helpers: null }, `not-set-up !'${MAC_GCM}'`],
      ["a made-up inline secret helper", { ...onPath, helpers: [SECRET] }, `not-set-up !'${MAC_GCM}'`],
    ];
    for (const [what, computer, want] of STATE_TESTS) {
      const { options } = runnerFor(computer);
      let got;
      try {
        got = gcmState(options);
      } catch (error) {
        got = `threw ${error instanceof Error ? error.message : String(error)}`;
      }
      if (got !== want) failures.push(`self-test: gcmState (${what}) gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
    }
    // -core is tried only when the first name fails, and git --exec-path failing means no exec-path file is ever started.
    {
      const { started, options } = runnerFor({ ...onPath, helpers: ["manager"] });
      gcmState(options);
      if (started.some((f) => f.includes("-core"))) failures.push(`self-test: gcmState tried the -core name though the first name started (${started.join(", ")})`);
      const noExec = runnerFor({ files: { [`${MAC_EXEC}/${GCM}`]: "ok" }, execPath: null, helpers: [] });
      gcmState(noExec.options);
      if (noExec.started.some((f) => /[\\/]/.test(f))) failures.push(`self-test: gcmState started a file by path though git --exec-path failed (${noExec.started.join(", ")})`);
    }
    // The answer never holds a helper value it read: the secret helper's text is in no answer and no stop.
    {
      const { options } = runnerFor({ ...onPath, helpers: [SECRET] });
      const answer = gcmStateAnswer(options);
      const said = [answer.text, ...["windows", "mac"].flatMap((p) => ["missing", "not-set-up", "wont-start"].map((k) => gcmStop(p, k)))].join("\n");
      if (said.includes("fixture-not-a-secret") || said.includes("echo password")) failures.push("self-test: a gcm-state answer or a Git Credential Manager stop holds the helper value it read");
      if (answer.status !== 0) failures.push(`self-test: gcmStateAnswer on a found, unset program gave exit ${answer.status}`);
    }
    // Any error is no word and a non-zero exit: a runner that throws, and a program found by name that no PATH folder holds.
    for (const [what, options] of [
      ["a runner that throws", { ...runnerFor(onPath).options, start: () => { throw new Error("the runner broke"); } }],
      ["a Git runner that throws", { ...runnerFor(onPath).options, git: () => { throw new Error("the runner broke"); } }],
      ["found by name, but no PATH folder holds it", runnerFor({ ...onPath, PATH: ["/usr/bin"], helpers: [] }).options],
    ]) {
      const answer = gcmStateAnswer(options);
      if (answer.status === 0 || answer.text !== "") failures.push(`self-test: gcmStateAnswer (${what}) gave exit ${answer.status} and ${JSON.stringify(answer.text)}, expected no word and a non-zero exit`);
    }
    // The reader every route uses: only exit 0 with a known word is acted on; anything else is "go on" (null).
    const READ_TESTS = [
      [0, "ready", { kind: "ready", helper: "" }],
      [0, "missing\n", { kind: "missing", helper: "" }],
      [0, "wont-start", { kind: "wont-start", helper: "" }],
      [0, `not-set-up !'${MAC_GCM}'`, { kind: "not-set-up", helper: `!'${MAC_GCM}'` }],
      [1, "ready", null],
      [2, "", null],
      [0, "", null],
      [0, "maybe", null],
      [0, "not-set-up", null],
      [0, "not-set-up osxkeychain", null],
      [0, "Usage: node setup-check.mjs", null],
    ];
    for (const [status, text, want] of READ_TESTS) {
      const got = gcmReading(status, text);
      if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`self-test: gcmReading(${status}, ${JSON.stringify(text)}) gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
    }
    // The command on this computer answers with a known word and exit 0, or nothing and a non-zero exit: never anything else.
    const run = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "gcm-state"], { encoding: "utf8" });
    if (!(run.status === 0 && gcmReading(0, run.stdout)) && !(run.status !== 0 && run.stdout === "")) failures.push(`self-test: setup-check.mjs gcm-state gave exit ${run.status} and ${JSON.stringify(run.stdout)}`);
    // gcm-helper: "!", the path in single quotes, each ' written as '\''; each matches the tool's helper pattern.
    const TOOL_HELPER = /(?:^|[\\/])git-credential-manager(?:-core)?(?:\.exe)?(?:["']|\s|$)/i;
    for (const [file, want] of [
      ["/Users/someone/.mordecai-setup/gcm/git-credential-manager", "!'/Users/someone/.mordecai-setup/gcm/git-credential-manager'"],
      ["/Users/some one/gcm launcher/git-credential-manager", "!'/Users/some one/gcm launcher/git-credential-manager'"],
      ["/Users/o'brien/.mordecai-setup/gcm/git-credential-manager", "!'/Users/o'\\''brien/.mordecai-setup/gcm/git-credential-manager'"],
    ]) {
      const got = gcmHelper(file);
      if (got !== want || !got.startsWith("!") || !TOOL_HELPER.test(got)) failures.push(`self-test: gcmHelper(${JSON.stringify(file)}) gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
      const cli = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "gcm-helper", file], { encoding: "utf8" });
      if (cli.status !== 0 || cli.stdout !== `${want}\n`) failures.push(`self-test: setup-check.mjs gcm-helper (${JSON.stringify(file)}) gave exit ${cli.status} and ${JSON.stringify(cli.stdout)}`);
    }
    const none = spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "gcm-helper"], { encoding: "utf8" });
    if (none.status === 0) failures.push("self-test: setup-check.mjs gcm-helper with no path gave exit 0");
    // The check's place: red on each route out of order, green on the real files.
    const real = Object.fromEntries(Object.keys(GCM_ORDER).map((rel) => [rel, fs.readFileSync(path.join(APP, rel), "utf8")]));
    const orderCase = (what, texts, count, order) => {
      const got = gcmOrderProblems(texts, order);
      if (got.length !== count) failures.push(`self-test: the Git Credential Manager check's place, ${what}: expected ${count} problem(s), got ${got.length}: ${JSON.stringify(got)}`);
    };
    const PS = "scripts/install/install-windows.ps1";
    const MJS = "scripts/install/install-windows.mjs";
    const MAC = "scripts/install/install-mac.sh";
    const psFixture = (...steps) => ({ ...real, [PS]: steps.join("\r\n") });
    const NODE_PS = "Write-Step 'Checking for Node.js'";
    const CHECK_PS = "$gcmKind = Read-GcmState";
    const TOOL_PS = "Write-Step \"Getting Microsoft's setup tool\"";
    const SIGN_PS = "Write-Step 'Signing in to Microsoft 365'";
    const FOLDER_PS = "$folder = & node $SetupCheck folder-stop $wordsFile $AppDir $Tools $HOME $env:SystemDrive";
    orderCase("the real installers", real, 0);
    orderCase("the PowerShell route in order", psFixture(NODE_PS, CHECK_PS, TOOL_PS, SIGN_PS), 0);
    orderCase("the PowerShell route with no check", psFixture(NODE_PS, TOOL_PS, SIGN_PS), 1);
    orderCase("the PowerShell route's check before the Node.js check", psFixture(CHECK_PS, NODE_PS, TOOL_PS, SIGN_PS), 1);
    orderCase("the PowerShell route's check after the setup-tool step", psFixture(NODE_PS, TOOL_PS, CHECK_PS, SIGN_PS), 1);
    orderCase("the PowerShell route's check after the sign-in", psFixture(NODE_PS, TOOL_PS, SIGN_PS, CHECK_PS), 2);
    orderCase("a comment that names the check doesn't count", psFixture(NODE_PS, `# ${CHECK_PS}`, TOOL_PS, SIGN_PS), 1);
    orderCase("the folder check before this check", psFixture(NODE_PS, FOLDER_PS, CHECK_PS, TOOL_PS, SIGN_PS), 0);
    orderCase("the folder check after this check", psFixture(NODE_PS, CHECK_PS, FOLDER_PS, TOOL_PS, SIGN_PS), 1);
    const later = { ...GCM_ORDER, [PS]: { ...GCM_ORDER[PS], after: [["the earlier-publish question (#347)", /\bearlier-publish\b/]] } };
    orderCase("a neighbour that comes after this check, in order", psFixture(NODE_PS, CHECK_PS, "$x = Read-SetupCheck earlier-publish", TOOL_PS, SIGN_PS), 0, later);
    orderCase("a neighbour that comes after this check, before it", psFixture(NODE_PS, "$x = Read-SetupCheck earlier-publish", CHECK_PS, TOOL_PS, SIGN_PS), 1, later);
    orderCase("the route without PowerShell's check after the setup-tool step", { ...real, [MJS]: 'step("Getting Microsoft\'s setup tool");\nconst x = gcmStateAnswer();\nstep("Signing in to Microsoft 365");\n' }, 1);
    orderCase("the Mac's second check after the setup-tool step", { ...real, [MAC]: 'step "Checking for Node.js"\ngcm_state\nstep "Getting Microsoft\'s setup tool"\ngcm_state\nstep "Signing in to Microsoft 365"\n' }, 1);
    orderCase("the Mac's check before the Node.js check", { ...real, [MAC]: 'gcm_state\nstep "Checking for Node.js"\nstep "Getting Microsoft\'s setup tool"\nstep "Signing in to Microsoft 365"\n' }, 1);
    // The earlier-publish question's place (#347): green on the real installers, red on each route in another order.
    {
      const realAll = Object.fromEntries(Object.keys(EARLIER_PUBLISH_ORDER).map((rel) => [rel, fs.readFileSync(path.join(APP, rel), "utf8")]));
      const askCase = (what, texts, count) => {
        const got = earlierPublishOrderProblems(texts);
        if (got.length !== count) failures.push(`self-test: the earlier-publish question's place, ${what}: expected ${count} problem(s), got ${got.length}: ${JSON.stringify(got)}`);
      };
      const ASK_PS = "$earlier = Read-SetupCheck earlier-publish $Tools $AppDir $OriginalAppId ps";
      const ps = (...steps) => ({ ...realAll, [PS]: steps.join("\r\n") });
      askCase("the real installers", realAll, 0);
      askCase("the PowerShell route in order", ps(NODE_PS, FOLDER_PS, CHECK_PS, ASK_PS, TOOL_PS), 0);
      askCase("the PowerShell route with no question", ps(NODE_PS, FOLDER_PS, CHECK_PS, TOOL_PS), 1);
      askCase("the PowerShell route's question before the Node.js check", ps(ASK_PS, NODE_PS, FOLDER_PS, CHECK_PS, TOOL_PS), 3);
      askCase("the PowerShell route's question before the folder check", ps(NODE_PS, ASK_PS, FOLDER_PS, CHECK_PS, TOOL_PS), 2);
      askCase("the PowerShell route's question before the Git Credential Manager check", ps(NODE_PS, FOLDER_PS, ASK_PS, CHECK_PS, TOOL_PS), 1);
      askCase("the PowerShell route's question after the setup-tool step", ps(NODE_PS, FOLDER_PS, CHECK_PS, TOOL_PS, ASK_PS), 1);
      askCase("a comment that names the question doesn't count", ps(NODE_PS, FOLDER_PS, CHECK_PS, `# ${ASK_PS}`, TOOL_PS), 1);
      const mjs = (...steps) => ({ ...realAll, [MJS]: steps.join("\n") });
      const FOLDER_MJS = "words = folderStopWords({ app: appDir, setup: tools });";
      const GCM_MJS = "const { status, text } = gcmStateAnswer();";
      const ASK_MJS = 'question = earlierPublish({ setupFolder: tools, appFolder: appDir, originalAppId, route: "node" });';
      const TOOL_MJS = 'step("Getting Microsoft\'s setup tool");';
      askCase("the route without PowerShell in order", mjs(FOLDER_MJS, GCM_MJS, ASK_MJS, TOOL_MJS), 0);
      askCase("the route without PowerShell's question before the Git Credential Manager check", mjs(FOLDER_MJS, ASK_MJS, GCM_MJS, TOOL_MJS), 1);
      askCase("the route without PowerShell's question after the setup-tool step", mjs(FOLDER_MJS, GCM_MJS, TOOL_MJS, ASK_MJS), 1);
      const mac = (...steps) => ({ ...realAll, [MAC]: steps.join("\n") });
      const ASK_MAC = 'if EARLIER="$(node "$SETUP_CHECK" earlier-publish "$TOOLS" "$APP_DIR" "$ORIGINAL_APP_ID" mac)"; then';
      askCase("the Mac in order", mac('step "Checking for Node.js"', "gcm_state", ASK_MAC, 'step "Getting Microsoft\'s setup tool"'), 0);
      askCase("the Mac's question before the Git Credential Manager check", mac('step "Checking for Node.js"', ASK_MAC, "gcm_state", 'step "Getting Microsoft\'s setup tool"'), 1);
      askCase("the Mac's question before the Node.js check", mac(ASK_MAC, 'step "Checking for Node.js"', "gcm_state", 'step "Getting Microsoft\'s setup tool"'), 2);
      askCase("the Mac's question after the setup-tool step", mac('step "Checking for Node.js"', "gcm_state", 'step "Getting Microsoft\'s setup tool"', ASK_MAC), 1);
    }
    // The PowerShell route's reader of gcm-state (Read-GcmState), run in Windows PowerShell with Read-SetupCheck standing in for the
    // command: only exit 0 with a known word is acted on. (The route without PowerShell reads with gcmReading itself; the Mac's reader
    // is proven by tests/installer/mac-selftest.mjs.)
    if (process.platform === "win32") {
      const psText = fs.readFileSync(path.join(APP, PS), "utf8");
      const fn = psText.match(/^function Read-GcmState \{[\s\S]*?^\}/m)?.[0] ?? "function Read-GcmState { return 'broken' }";
      const cases = [
        ["ready", 0, "ready"],
        ["wont-start", 0, "wont-start"],
        ["missing", 0, "missing"],
        ["not-set-up !'C:\\Program Files\\Git\\mingw64\\bin\\git-credential-manager.exe'", 0, "not-set-up"],
        ["ready", 1, ""],
        ["", 2, ""],
        ["", 0, ""],
        ["maybe", 0, ""],
        ["not-set-up", 0, ""],
        ["not-set-up manager", 0, ""],
        ["READY", 0, ""],
      ];
      const script = [
        "function Read-SetupCheck { $global:LASTEXITCODE = [int]$env:STUB_CODE; return [string]$env:STUB_ANSWER }",
        fn,
        "$k = Read-GcmState",
        "[Console]::Out.Write('[' + $k + ']')",
      ].join("\r\n");
      const file = path.join(os.tmpdir(), `mordecai-gcm-reader-${process.pid}.ps1`);
      fs.writeFileSync(file, script);
      try {
        for (const [answer, code, want] of cases) {
          const r = spawnSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", file], { encoding: "utf8", env: { ...process.env, STUB_ANSWER: answer, STUB_CODE: String(code) } });
          if (r.stdout !== `[${want}]`) failures.push(`self-test: install-windows.ps1's Read-GcmState read exit ${code} with ${JSON.stringify(answer)} as ${JSON.stringify(r.stdout)}, expected [${want}]`);
        }
      } finally {
        fs.rmSync(file, { force: true });
      }
    }
  }
  // The relay the Windows installers run every setup tool call through: the program's error stream on this window as it comes
  // and whole in the file, its exit code ours; a program that can't start gives exit 1 and the file its error.
  if (process.platform === "win32") {
    const errors = path.join(os.tmpdir(), `mordecai-tee-errors-${process.pid}.txt`);
    const tee = (...program) => spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "tee-errors", errors, ...program], { encoding: "utf8" });
    try {
      const run = tee(process.execPath, "-e", "console.log('out');console.error('\\x1b[31mred line\\x1b[39m');process.exit(3)");
      if (run.status !== 3 || !/out/.test(run.stdout) || !/^red line\r?\n$/.test(run.stderr) || !fs.readFileSync(errors, "utf8").includes("red line")) {
        failures.push(`self-test: setup-check.mjs tee-errors gave exit ${run.status}, standard output ${JSON.stringify(run.stdout)}, error stream ${JSON.stringify(run.stderr)}, file ${JSON.stringify(fs.readFileSync(errors, "utf8"))}`);
      }
      const missing = tee(path.join(os.tmpdir(), "mordecai-no-such-tool", "ms.cmd"), "--version");
      if (missing.status !== 1 || !fs.readFileSync(errors, "utf8").trim()) failures.push(`self-test: setup-check.mjs tee-errors on a tool that isn't there gave exit ${missing.status}`);
    } finally {
      fs.rmSync(errors, { force: true });
    }
  }
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-installer-lint-"));
  try {
    // Whether gestalt.config.json names an agent (the installers say what is still missing from it): the cases that depend on
    // reading the file. What a schema name may look like is one table in tests/gen/gestalt.ts, which runs this same command
    // (setup-check.mjs gestalt) and the app's own reader on every row and requires them to agree, edge lengths and characters
    // included.
    const gestaltApp = path.join(fixture, "gestalt-app");
    fs.mkdirSync(gestaltApp, { recursive: true });
    {
      const GESTALT_FILE_TESTS = [
        [undefined, false], // no file: a copy set up with 1.13.2 or earlier
        ['{"schema":"","environmentId":"","copilotUrl":""}', false], // the file a copy ships with
        ['{"schema":"Default_Gestalt_1a2b3c"}', true],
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
  const authStatusHit = (rel, line) => !isCommentLine(rel, line) && AUTH_STATUS.test(line) && !line.includes("--json");
  const AUTH_TESTS = [
    ["x.ps1", "& $Ms auth status *> $null", true],
    ["x.sh", 'if ! "$MS" auth status >/dev/null 2>&1; then', true],
    ["x.mjs", 'if (!ms(["auth", "status"], "quiet").ok) {', true],
    ["x.ps1", "$authText = (& $Ms auth status --json 2>$null | Out-String)", false],
    ["x.mjs", 'const authStatus = ms(["auth", "status", "--json"], "capture");', false],
    ["x.sh", "# says what `ms auth status` exits with", false],
    ["x.mjs", "// Microsoft's cmr-cli answers auth status with 0", false],
  ];
  for (const [rel, line, want] of AUTH_TESTS) {
    if (authStatusHit(rel, line) !== want) failures.push(`self-test: expected ${want ? "a hit" : "no hit"} for: ${line}`);
  }
  for (const rel of ["scripts/install/install-windows.ps1", "scripts/install/install-windows.mjs", "scripts/install/install-mac.sh"]) {
    const lines = fs.readFileSync(path.join(APP, rel), "utf8").split(/\r?\n/);
    lines.forEach((line, i) => {
      if (authStatusHit(rel, line)) failures.push(`${rel}:${i + 1}: asks "ms auth status" without --json; cmr-cli 1.1.0 exits 0 when signed out, so the exit code can't tell. Read --json through setup-check.mjs (auth / signedOut).`);
    });
    if (!lines.some((line) => AUTH_STATUS.test(line) && line.includes("--json") && !isCommentLine(rel, line))) failures.push(`${rel}: never asks "ms auth status --json".`);
  }

  // ---- The Mac Git step keeps what Git and Apple said (spec #361, ticket #363) ----
  // A Git that won't run, and Apple's request to install the command line tools, say why in their own words (Xcode's licence not
  // accepted; the tools already installed): the stop quotes the first line, so neither the Git check (git --version) nor the request
  // (xcode-select --install) may send its output to /dev/null. A call whose output is piped on to a reader (the version floor's) is
  // not the check. Red on a fixture of each, a comment and a piped call passing; then the Mac installer.
  const MAC_TOOLS_CALL = /\bgit\s+--version\b|\bxcode-select\s+--install\b/;
  const macToolsHit = (rel, line) => !isCommentLine(rel, line) && MAC_TOOLS_CALL.test(line) && /\/dev\/null/.test(line) && !/(git --version|xcode-select --install)[^|]*\|/.test(line);
  const MAC_TOOLS_TESTS = [
    ["x.sh", 'if ! git --version >/dev/null 2>&1; then', true],
    ["x.sh", "  xcode-select --install >/dev/null 2>&1", true],
    ["x.sh", 'if ! GIT_SAID="$(git --version 2>/dev/null)"; then', true],
    ["x.sh", 'if ! GIT_SAID="$(git --version 2>&1)"; then', false],
    ["x.sh", 'if ! APPLE_SAID="$(xcode-select --install 2>&1)"; then', false],
    ["x.sh", "# never sent to /dev/null: git --version and xcode-select --install say why", false],
    ["x.sh", 'NODE_MAJOR="$(node --version 2>/dev/null)"', false],
    ["x.sh", 'TOO_OLD="$(git --version 2>/dev/null | node "$SETUP_CHECK" git-floor 2>/dev/null)"', false],
  ];
  for (const [rel, line, want] of MAC_TOOLS_TESTS) {
    if (macToolsHit(rel, line) !== want) failures.push(`self-test: expected ${want ? "a hit" : "no hit"} for: ${line}`);
  }
  {
    const rel = "scripts/install/install-mac.sh";
    const lines = fs.readFileSync(path.join(APP, rel), "utf8").split(/\r?\n/);
    lines.forEach((line, i) => {
      if (macToolsHit(rel, line)) failures.push(`${rel}:${i + 1}: sends the output of the Git check or of Apple's install request to /dev/null. Keep it ($(...) with 2>&1): the stop quotes the tool's first line.`);
    });
    for (const call of ["git --version", "xcode-select --install"]) {
      if (!lines.some((line) => !isCommentLine(rel, line) && line.includes(call))) failures.push(`${rel}: never runs ${call}.`);
    }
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

  // Each installer saves to Git in one place (Save-ToGit, commitAll, save_to_git): the one git add, in any spelling, with the
  // exit code of git add and git commit tested there, a stop that says "Couldn't save your copy" and names the line Git
  // started with error: or fatal: (a warning can come before it). A second, unchecked git add anywhere else would let a lock
  // file or a full disk fall through to the upload, which then blames Microsoft (tests/installer: git-add-fails). The three
  // installers also turn Git's commit signing off for their own process, so a computer that signs every commit with no signer
  // that works here doesn't stop setup, or the setup tool's own commit, at a save.
  const SAVE_HELPERS = {
    ps: { body: /^function Save-ToGit\b/, add: /(^|[\s;&(|])git(\.exe)?\s+add\b/, exit: /\$LASTEXITCODE/, said: /\^\(error\|fatal\):/, unsigned: /GIT_CONFIG_KEY_[\s\S]*commit\.gpgsign[\s\S]*GIT_CONFIG_VALUE_/ },
    js: { body: /^function commitAll\(/, add: /\bgit\b[^\n]*["']add["']/, exit: /\.ok\b/, said: /\^\(error\|fatal\):/, unsigned: /GIT_CONFIG_KEY_[\s\S]*commit\.gpgsign[\s\S]*GIT_CONFIG_VALUE_/ },
    sh: { body: /^save_to_git\(\) \{$/, add: /\bgit\s+add\b/, exit: /\bif\b/, said: /\^\(error\|fatal\):/, unsigned: /GIT_CONFIG_KEY_[\s\S]*commit\.gpgsign[\s\S]*GIT_CONFIG_VALUE_|GIT_CONFIG_KEY_\$[\s\S]*commit\.gpgsign/ },
  };
  /** The problems with how one installer's text saves to Git (rel names it in the messages). */
  function saveProblems(rel, lang, text) {
    const { body, add, exit, said, unsigned } = SAVE_HELPERS[lang];
    const problems = [];
    let inside = false;
    let helper = "";
    let outside = 0;
    let within = 0;
    text.split(/\r?\n/).forEach((line, index) => {
      if (inside) {
        helper += `${line}\n`;
        if (/^\}/.test(line)) inside = false;
        else if (!COMMENT[lang].test(line) && add.test(line)) within++;
        return;
      }
      if (body.test(line)) {
        inside = true;
        helper = `${line}\n`;
        return;
      }
      if (!COMMENT[lang].test(line) && add.test(line)) {
        outside++;
        problems.push(`${rel}: line ${index + 1} runs git add outside the save helper: ${line.trim()}`);
      }
    });
    if (!helper) problems.push(`${rel}: the save helper (${body.source}) is missing.`);
    else {
      if (within !== 1) problems.push(`${rel}: the save helper must run git add once, not ${within} times.`);
      if (!exit.test(helper) || !/Couldn't save your copy/.test(helper)) problems.push(`${rel}: the save helper must test the exit code of git add and git commit and stop with "Couldn't save your copy".`);
      if (!said.test(helper)) problems.push(`${rel}: the save helper must quote the first line Git starts with error: or fatal:, not a warning that comes before it.`);
    }
    if (outside === 0 && !unsigned.test(text)) problems.push(`${rel}: setup's own Git commits must be unsigned (GIT_CONFIG_KEY_n=commit.gpgsign, GIT_CONFIG_VALUE_n=false), so a computer that signs every commit doesn't stop setup at a save.`);
    return problems;
  }
  {
    const HELPER_OK = {
      ps: "$env:GIT_CONFIG_KEY_0 = 'commit.gpgsign'\n$env:GIT_CONFIG_VALUE_0 = 'false'\nfunction Save-ToGit([string]$Message) {\n  $out = (& git add -A 2>&1)\n  if ($LASTEXITCODE -ne 0) {\n    $said = @($lines | Where-Object { $_ -match '^(error|fatal):' })[0]\n    Stop-Setup \"Couldn't save your copy.\"\n  }\n}\nSave-ToGit 'x'\n",
      js: 'env.GIT_CONFIG_KEY_0 = "commit.gpgsign";\nenv.GIT_CONFIG_VALUE_0 = "false";\nfunction commitAll(message) {\n  const result = git(["add", "-A"], "capture");\n  if (!result.ok) {\n    const said = lines.find((line) => /^(error|fatal):/.test(line));\n    stopSetup("Couldn\'t save your copy.");\n  }\n}\ncommitAll("x");\n',
      sh: 'export "GIT_CONFIG_KEY_$N=commit.gpgsign" "GIT_CONFIG_VALUE_$N=false"\nsave_to_git() {\n  if out="$(git add -A 2>&1)"; then :; fi\n  said="$(printf x | awk \'/^(error|fatal):/ { print; exit }\')"\n  stop "Couldn\'t save your copy."\n}\nsave_to_git "x"\n',
    };
    const BYPASSES = {
      ps: ["git add -A", "& git add -A", "& git.exe add -A", "Start-Process git -ArgumentList 'x'; git  add ."],
      js: ['git(["add", "-A"]);', 'run("git", ["add", "-A"]);', 'spawnSync("git", ["add", "."]);'],
      sh: ["git add -A", "cd x && git add -A", "if git add .; then :; fi"],
    };
    for (const lang of ["ps", "js", "sh"]) {
      const ok = saveProblems("fixture", lang, HELPER_OK[lang]);
      if (ok.length) failures.push(`self-test: a checked save helper (${lang}) gave problems: ${ok.join(" | ")}`);
      for (const bypass of BYPASSES[lang]) {
        if (!saveProblems("fixture", lang, `${HELPER_OK[lang]}${bypass}\n`).length) failures.push(`self-test: an unchecked ${bypass} (${lang}) went unnoticed`);
      }
      if (!saveProblems("fixture", lang, HELPER_OK[lang].replace(/error\|fatal/, "x")).length) failures.push(`self-test: a save helper that quotes the first line, not the error line (${lang}), went unnoticed`);
      if (!saveProblems("fixture", lang, HELPER_OK[lang].replace("Couldn't save your copy", "Done")).length) failures.push(`self-test: a save helper that never stops (${lang}) went unnoticed`);
      if (!saveProblems("fixture", lang, HELPER_OK[lang].replace(/commit\.gpgsign/, "x")).length) failures.push(`self-test: installer commits that may be signed (${lang}) went unnoticed`);
    }
  }
  for (const [rel, lang] of [["scripts/install/install-windows.ps1", "ps"], ["scripts/install/install-windows.mjs", "js"], ["scripts/install/install-mac.sh", "sh"]]) {
    failures.push(...saveProblems(rel, lang, fs.readFileSync(path.join(APP, rel), "utf8")));
  }
  // With the lock handed over, a tool check that exits 1 (the unlocked install) is a check that failed to run, not a reason to
  // install the tool's newest parts without the lock.
  for (const [rel, re] of [["scripts/install/install-windows.ps1", /\$toolCheck -eq 1 -and \$CliLock\.Count/], ["scripts/install/install-mac.sh", /\[ "\$TOOL_CHECK" -ne 1 \] \|\| \[ -n "\$\{MORDECAI_CLI_PACKAGE:-\}" \]/]]) {
    if (!re.test(fs.readFileSync(path.join(APP, rel), "utf8"))) failures.push(`${rel}: with the setup tool's lock handed over, a tool check that asks for the unlocked install must stop setup (the eighth rule).`);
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
    // The Windows installers run it through their npm helper (Invoke-Npm, npmCall: the twenty-fifth rule), the Mac's through npm_call.
    const psHands = /Join-Path \$PSScriptRoot 'cli'/;
    const psCi = /Invoke-Npm tool ci --prefix \$Tools\b[^\n]*--ignore-scripts/;
    const nodeHands = /path\.join\(here, "cli"\)/;
    const nodeCi = /npmCall\("tool", \["ci", "--prefix", tools\b[^\]]*"--ignore-scripts"/;
    const macHands = /"\$APP_DIR\/scripts\/install\/cli"/;
    const macCi = /npm_call tool ci --prefix "\$TOOLS"[^\n]*--ignore-scripts/;
    for (const [file, lockDir, ci] of [
      ["scripts/install/install-windows.ps1", psHands, psCi],
      ["scripts/install/install-windows.mjs", nodeHands, nodeCi],
      ["scripts/install/install-mac.sh", macHands, macCi],
    ]) {
      failures.push(...toolInstallProblems(file, fs.readFileSync(path.join(APP, file), "utf8"), lockDir, ci, rel));
    }
    // The rule shown red on made-up installer text (#331, #333): each route's relay form holds --ignore-scripts, and none without it passes.
    const eighth = (what, got, want) => {
      if (got.length !== want) failures.push(`self-test: ${what}: expected ${want} problem(s), got ${got.length}`);
    };
    const handsOver = macHands;
    const macText = '  SETUP_LOCK="$APP_DIR/scripts/install/cli"\n  3) npm_call tool ci --prefix "$TOOLS" --no-fund --no-audit --ignore-scripts || stop "$NPM_STOP" ;;\n';
    eighth("the eighth rule: the Mac's relay form with --ignore-scripts", toolInstallProblems("x.sh", macText, handsOver, macCi, rel), 0);
    eighth("the eighth rule: the Mac's relay form without --ignore-scripts", toolInstallProblems("x.sh", macText.replace(" --ignore-scripts", ""), handsOver, macCi, rel), 1);
    eighth("the eighth rule: a bare npm ci on the Mac is not the relay form", toolInstallProblems("x.sh", macText.replace("npm_call tool ci", "npm ci"), handsOver, macCi, rel), 1);
    const psText = "$SetupLock = Join-Path $PSScriptRoot 'cli'\nInvoke-Npm tool ci --prefix $Tools --no-fund --no-audit --ignore-scripts\n";
    eighth("the eighth rule: the PowerShell route's relay form with --ignore-scripts", toolInstallProblems("x.ps1", psText, psHands, psCi, rel), 0);
    eighth("the eighth rule: the PowerShell route's relay form without --ignore-scripts", toolInstallProblems("x.ps1", psText.replace(" --ignore-scripts", ""), psHands, psCi, rel), 1);
    eighth("the eighth rule: a bare npm ci on the PowerShell route is not the relay form", toolInstallProblems("x.ps1", psText.replace("Invoke-Npm tool ci", "npm ci"), psHands, psCi, rel), 1);
    const nodeText = 'const lock = path.join(here, "cli");\n  npmCall("tool", ["ci", "--prefix", tools, "--no-fund", "--no-audit", "--ignore-scripts"]);\n';
    eighth("the eighth rule: the Node.js route's relay form with --ignore-scripts", toolInstallProblems("x.mjs", nodeText, nodeHands, nodeCi, rel), 0);
    eighth("the eighth rule: the Node.js route's relay form without --ignore-scripts", toolInstallProblems("x.mjs", nodeText.replace(', "--ignore-scripts"', ""), nodeHands, nodeCi, rel), 1);
    eighth("the eighth rule: a bare npm ci on the Node.js route is not the relay form", toolInstallProblems("x.mjs", nodeText.replace('npmCall("tool", ["ci"', 'spawnSync("npm", ["ci"'), nodeHands, nodeCi, rel), 1);
    eighth("the eighth rule: the lock not handed over", toolInstallProblems("x.sh", macText.replace("$APP_DIR/scripts/install/cli", "$APP_DIR"), handsOver, macCi, rel), 1);
  }

  // ---- Ninth rule: every call to Microsoft's setup tool goes through its helper, written out, and fits the contract ----

  // The extraction (msCallsIn, above), proven on made-up installer text: the command paths it reads, and how many problems.
  const [PS, JS, SH] = MS_INSTALLERS;
  const PS_HELPER = "$Ms = Join-Path $Tools 'node_modules\\.bin\\ms.cmd'\nfunction Invoke-Ms {\n  & cmd.exe /d /c $Ms\n}\n";
  const JS_HELPER = 'const msPath = path.join(tools, "ms.cmd");\nfunction msCall(read, args) {\n  return spawnSync(quote(msPath), args);\n}\nconst ms = (...args) => msCall(false, args);\nms.read = (...args) => msCall(true, args);\nconst name = ask("Name");\n';
  const SH_HELPER = 'MS="$TOOLS/node_modules/.bin/ms"\nms_call() {\n  "$MS" "$@"\n}\nms_with_retry() {\n  ms_call "$@" || ms_call "$@"\n}\nms_read() {\n  ms_call "$@" | sed x\n}\n';
  const EXTRACT_TESTS = [
    [PS, `${PS_HELPER}Invoke-Ms --version\n$a = Invoke-Ms -Read auth status --json\nInvoke-Ms app init --display-name "$name" --repo native\n# Invoke-Ms app deploy (a comment)\nif ($u) { Start-Process $u } else { Invoke-Ms app add data-source --connector "shared_$c" --as action }\nShow-Info "later: ms app share their@email"`, ["", "app add data-source", "app init", "auth status"], 0],
    [PS, `${PS_HELPER}Invoke-Ms --version\n& $Ms app deploy`, [""], 1], // the tool run without the helper
    [PS, `${PS_HELPER}Invoke-Ms auth logout\nif ($LASTEXITCODE -ne 0) { Write-Host 'x' }\nInvoke-Ms auth login`, ["auth login", "auth logout"], 0], // the sign-out before a new sign-in (#356)
    [PS, `${PS_HELPER}Invoke-Ms --version\n& ms.cmd app deploy`, [""], 1],
    // The list read (#349): -List hands the call to setup-check.mjs app-list, and its words are still the call's.
    [PS, `${PS_HELPER}$l = Invoke-Ms -List app list --json --permission edit --environment-id "$envId"\nInvoke-Ms app clone --app "$appId" "$folder"`, ["app clone", "app list"], 0],
    [PS, `${PS_HELPER}Invoke-Ms app share @people`, [], 2], // a splat (and so no call found)
    [PS, `${PS_HELPER}Invoke-Ms app share $emails`, [], 2], // an unquoted variable, which may hold an array
    [JS, `${JS_HELPER}ms("--version");\nconst a = ms.read("auth", "status", "--json");\nms("app", "init", "--display-name", name, "--repo", "native");\n// ms("app", "deploy") in a comment\nms("app", "add", "data-source", "--connector", \`shared_\${c}\`, "--as", "action");`, ["", "app add data-source", "app init", "auth status"], 0],
    [JS, `${JS_HELPER}ms.list = (...args) => msCall("list", args);\nconst l = ms.list("app", "list", "--json", "--permission", "edit");\nms("app", "clone", "--app", name, name);`, ["app clone", "app list"], 0], // the list read (#349)
    [JS, `${JS_HELPER}ms("--version");\nms("app", ...rest);`, [""], 1], // a spread
    [JS, `${JS_HELPER}if (!ms("auth", "logout").ok) console.log("x");\nms("auth", "login");`, ["auth login", "auth logout"], 0], // the sign-out before a new sign-in (#356)
    [JS, `${JS_HELPER}ms("--version");\nconst people = ["a@example.com", "b@example.com"];\nms("app", "share", people);`, [""], 1], // an array variable
    [JS, `${JS_HELPER}ms("--version");\nms("app", "share", who);`, [""], 1], // a variable not declared here: it may be a list
    [JS, `${JS_HELPER}ms("--version");\nms("app", "share", list.join(","));`, [""], 1], // an expression
    [JS, `${JS_HELPER}ms("--version");\nmsCall(false, ["app", "deploy"]);`, [""], 1], // the helper's inside, with a list
    [JS, `${JS_HELPER}ms("--version");\nspawnSync("ms", ["app", "deploy"]);`, [""], 1],
    [SH, `${SH_HELPER}ms_with_retry --version || stop "x"\nA="$(ms_read auth status --json)" || B=yes\nms_with_retry app init --display-name "$NAME" --repo native || stop "y"\nif ! ms_with_retry app add data-source --connector "shared_$c" --as action; then\n  info "later: ms app share their@email"\nfi`, ["", "app add data-source", "app init", "auth status"], 0],
    [SH, `${SH_HELPER}if ! ms_with_retry auth logout; then\n  printf 'x\\n'\nfi\nms_with_retry auth login || stop "y"`, ["auth login", "auth logout"], 0], // the sign-out before a new sign-in (#358)
    [SH, `${SH_HELPER}ms_with_retry --version\nms_with_retry "$@"`, [""], 1], // every argument of the caller, unseen
    [SH, `${SH_HELPER}ms_with_retry --version\nms_with_retry app share $EMAILS`, [""], 1], // unquoted
    [SH, `${SH_HELPER}ms_with_retry --version\nms_with_retry app share "\${PEOPLE[@]}"`, [""], 1], // an array
    [SH, `${SH_HELPER}ms_with_retry --version\n"$MS" app deploy || stop "z"`, [""], 1],
    [SH, `${SH_HELPER}ms_with_retry --version\nms app deploy || stop "z"`, [""], 1],
    [SH, `${SH_HELPER}ms_with_retry --version\nms_call app deploy || stop "z"`, [""], 1], // around the retrying helper: no retry after a certificate failure
  ];
  for (const [installer, text, wantPaths, wantProblems] of EXTRACT_TESTS) {
    const { calls, problems } = msCallsIn(installer, text);
    const paths = contractPaths(calls);
    if (paths.join("|") !== wantPaths.join("|") || problems.length !== wantProblems) {
      failures.push(`self-test: ${installer.lang} helper calls gave paths ${JSON.stringify(paths)} and problems ${JSON.stringify(problems)}, expected ${JSON.stringify(wantPaths)} and ${wantProblems}, for: ${text.split("\n").slice(-2).join(" | ")}`);
    }
  }

  // The snapshot against the installers: the same command paths, none missing from the tool, the installers' pinned version.
  function contractProblems(paths, snapshot, pinVersion) {
    const problems = [];
    const recorded = Object.keys(snapshot?.commands ?? {}).filter((p) => !snapshot.commands[p].group);
    for (const p of paths) if (!recorded.includes(p)) problems.push(`${CONTRACT_REL}: no help recorded for 'ms ${p}', which an installer calls.`);
    for (const p of recorded) if (!paths.includes(p)) problems.push(`${CONTRACT_REL}: records 'ms ${p}', which no installer calls.`);
    for (const [p, c] of Object.entries(snapshot?.commands ?? {})) {
      if (c.missing) problems.push(`${CONTRACT_REL}: 'ms ${p}' is missing from the pinned tool (its help exited ${c.exit}): ${String(c.text).trim().split("\n")[0]}`);
    }
    if (snapshot?.version !== pinVersion) problems.push(`${CONTRACT_REL}: made from version ${snapshot?.version} of the setup tool, but the installers pin ${pinVersion}. Make it again (node scripts/ms-contract.mjs, or the CI contract job's artifact).`);
    return problems;
  }
  const SNAP = (paths, extra = {}) => ({ version: "1.1.0", commands: Object.fromEntries([...paths.map((p) => [p, { help: "", options: [], positional: false }]), ["app add", { group: true, types: [] }]]), ...extra });
  const CONTRACT_TESTS = [
    [["", "app deploy"], SNAP(["", "app deploy"]), 0],
    [["", "app deploy", "app publish"], SNAP(["", "app deploy"]), 1], // an installer calls a path the snapshot doesn't record
    [["", "app deploy"], SNAP(["", "app deploy", "app play"]), 1], // the snapshot records one no installer calls
    [["", "app deploy"], SNAP([""], { commands: { "": {}, "app deploy": { missing: true, exit: 2, text: "Unknown command 'deploy' under 'ms app'." } } }), 1], // dropped
    [["", "app deploy"], SNAP(["", "app deploy"], { version: "1.2.0" }), 1], // made from another version than the pin
  ];
  for (const [paths, snapshot, want] of CONTRACT_TESTS) {
    const got = contractProblems(paths, snapshot, "1.1.0").length;
    if (got !== want) failures.push(`self-test: expected ${want} contract problem(s), got ${got}, for paths ${JSON.stringify(paths)} and ${JSON.stringify(snapshot)}`);
  }

  // The fake (tests/installer/fake-ms) is the only code that decides whether a call fits the snapshot; here it runs in its
  // check-only mode in an empty folder. The problems for a list of calls (each an array of arguments) it refuses.
  const checkFolder = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-installer-lint-ms-"));
  const fakeRefusal = (args, contractFile) => {
    const run = spawnSync(process.execPath, [FAKE_MS, ...args], {
      cwd: checkFolder,
      encoding: "utf8",
      env: { ...process.env, FAKE_MS_CONTRACT: contractFile, FAKE_MS_CHECK_ONLY: "1", FAKE_MS_LOG: path.join(checkFolder, "fake-ms.jsonl"), FAKE_MS_STATE: checkFolder, FORCE_COLOR: "0" },
    });
    return run.status === 0 ? "" : (run.stderr || `exit ${run.status}`).trim();
  };
  const callProblems = (calls, contractFile) => calls.flatMap(({ where, args }) => {
    const refusal = fakeRefusal(args, contractFile);
    return refusal ? [`${where}: ms ${args.join(" ")} doesn't fit ${CONTRACT_REL}: ${refusal.split("\n")[0]}`] : [];
  });
  try {
    if (contract) {
      const repoContract = path.join(APP, CONTRACT_REL);
      // What it must refuse: a stray flag, a missing value, an unknown command, an unknown type for `ms app add`, the version
      // flag below the tool itself, and a word after a command that takes none.
      const MUST_REFUSE = [
        ["app", "deploy", "--mordecai-stray"],
        ["app", "init", "--repo", "native", "--display-name"],
        ["mordecai-unknown-command"],
        ["app", "add", "mordecai-unknown-type", "--connector", "shared_office365", "--as", "action"],
        ["app", "deploy", "--version"],
        ["app", "deploy", "now"],
      ];
      for (const args of MUST_REFUSE) {
        if (!fakeRefusal(args, repoContract)) failures.push(`self-test: the fake ms accepted ms ${args.join(" ")}, which ${CONTRACT_REL} doesn't allow.`);
      }
      // The rule finds a call the fake refuses (and only that one).
      const ruleTest = callProblems([{ where: "fixture", args: ["app", "deploy"] }, { where: "fixture", args: ["app", "deploy", "--mordecai-stray"] }], repoContract);
      if (ruleTest.length !== 1) failures.push(`self-test: expected one call that doesn't fit the contract, got ${JSON.stringify(ruleTest)}`);

      // The stand-ins' logs (FAKE_MS_LOG, FAKE_NPM_LOG) are read by the Windows harness with ConvertFrom-Json, which refuses an
      // object holding two keys that differ only in letter case: a record with every proxy spelling set must have none (#379).
      if (caseClashKeys({ a: { HTTPS_PROXY: "x", https_proxy: "x" } }).length !== 1 || caseClashKeys({ upper: { https: "x" }, lower: { https: "x" } }).length) {
        failures.push("self-test: caseClashKeys doesn't find HTTPS_PROXY beside https_proxy, or finds a clash between two objects");
      }
      const spellings = Object.fromEntries(["HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY", "NODE_USE_ENV_PROXY"].flatMap((n) => [[n, "http://127.0.0.1:9"], [n.toLowerCase(), "http://127.0.0.1:9"]]));
      const msLog = path.join(checkFolder, "fake-ms-proxy.jsonl");
      spawnSync(process.execPath, [FAKE_MS, "--version"], { cwd: checkFolder, encoding: "utf8", env: { ...process.env, ...spellings, FAKE_MS_CONTRACT: repoContract, FAKE_MS_LOG: msLog, FAKE_MS_STATE: checkFolder, FORCE_COLOR: "0" } });
      const msRecords = fs.existsSync(msLog) ? fs.readFileSync(msLog, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)) : [];
      if (!msRecords.length) failures.push("self-test: the fake ms logged nothing for --version with FAKE_MS_LOG set");
      for (const [who, record] of [...msRecords.map((r) => ["FAKE_MS_LOG", r]), ["FAKE_NPM_LOG's proxy", { proxy: proxyOf(spellings) }]]) {
        for (const clash of caseClashKeys(record)) failures.push(`${who}: ${clash} (the Windows harness's ConvertFrom-Json refuses keys that differ only in letter case)`);
      }

      // The installers: every call through its helper and written out, the snapshot's paths and version theirs, and every
      // call, with its variables as sample values, one the fake accepts.
      const { calls, problems } = installerMsCalls(APP);
      failures.push(...problems.map((p) => `${p} (every call to Microsoft's setup tool goes through the installer's helper, each argument written out)`));
      failures.push(...contractProblems(contractPaths(calls), contract, parseSpec(cliSpecs[CLI_DEFAULTS[0][0]] ?? "")?.version));
      const unique = new Map();
      for (const c of calls) {
        const args = c.args.map((a) => a.sample);
        if (!unique.has(args.join("\0"))) unique.set(args.join("\0"), { where: `${c.rel}:${c.line}`, args });
      }
      failures.push(...callProblems([...unique.values()], repoContract));
    }
  } finally {
    fs.rmSync(checkFolder, { recursive: true, force: true });
  }
  // The snapshot is for the repository's checks: the release zip (git archive) leaves it out.
  if (!/^scripts\/install\/cli\/contract\.json\s+export-ignore\s*$/m.test(fs.readFileSync(path.join(APP, ".gitattributes"), "utf8"))) {
    failures.push(`.gitattributes: '${CONTRACT_REL} export-ignore' is missing, so the release zip would carry the contract snapshot.`);
  }

  // ---- Tenth to thirteenth rules: the names shells call by, and how they start PowerShell ----

  // Each rule is red on its fixture every run. A fixture is a rule's problems for a made-up file set, and the count it must give.
  const expectProblems = (what, got, count) => {
    if (got.length !== count) failures.push(`self-test: ${what}: expected ${count} problem(s), got ${got.length}: ${JSON.stringify(got)}`);
  };
  let macParityFixtures = 0;

  // Tenth: frozen file names. A listing of folders, as readdir would give them.
  const listingOf = (files) => (dir) => files.filter((rel) => path.posix.dirname(rel) === dir).map((rel) => path.posix.basename(rel));
  const renamed = (from, to) => FROZEN_FILES.map((rel) => (rel === from ? to : rel));
  expectProblems("every frozen file present", frozenFileProblems(FROZEN_FILES, listingOf(FROZEN_FILES)), 0);
  expectProblems("a renamed entry file", frozenFileProblems(FROZEN_FILES, listingOf(renamed("scripts/install/install-mac.sh", "scripts/install/install-macos.sh"))), 1);
  expectProblems("a renamed getter", frozenFileProblems(FROZEN_FILES, listingOf(renamed("Get-Mordecai.cmd", "Get-Mordecai-latest.cmd"))), 1);
  expectProblems("a case-only rename", frozenFileProblems(FROZEN_FILES, listingOf(renamed("scripts/install/get-mordecai.sh", "scripts/install/Get-Mordecai.sh"))), 1);
  const underInstall = FROZEN_FILES.filter((rel) => rel.startsWith("scripts/install/"));
  expectProblems("a missing folder", frozenFileProblems(FROZEN_FILES, listingOf(FROZEN_FILES.filter((rel) => !underInstall.includes(rel)))), underInstall.length);

  // Eleventh: frozen environment-variable names, each in the files that read it.
  const envTable = { MORDECAI_REPO: ["a.cmd", "b.ps1"], MORDECAI_DIR: ["c.sh"] };
  const envTexts = { "a.cmd": "set \"R=%MORDECAI_REPO%\"\n", "b.ps1": "$r = $env:MORDECAI_REPO\n", "c.sh": 'dir="${MORDECAI_DIR:-x}"\n' };
  const envRead = (texts) => (rel) => texts[rel] ?? null;
  expectProblems("every frozen variable read", frozenEnvProblems(envTable, envRead(envTexts)), 0);
  expectProblems("a dropped variable name", frozenEnvProblems(envTable, envRead({ ...envTexts, "b.ps1": "$r = $env:MORDECAI_REPOSITORY\n" })), 1);
  expectProblems("a renamed variable", frozenEnvProblems(envTable, envRead({ ...envTexts, "c.sh": 'dir="${MORDECAI_HOME:-x}"\n' })), 1);
  expectProblems("a variable named only in a comment", frozenEnvProblems(envTable, envRead({ ...envTexts, "a.cmd": "rem MORDECAI_REPO\n" })), 1);
  expectProblems("a reader that is gone", frozenEnvProblems(envTable, envRead({ ...envTexts, "c.sh": undefined })), 1);
  const readApp = (rel) => (fs.existsSync(path.join(APP, rel)) ? fs.readFileSync(path.join(APP, rel), "utf8") : null);
  // The Mac installer is a reader of the two download levers (#375): red where it no longer names one.
  const macReads = { MORDECAI_DOWNLOADS: ["scripts/install/install-mac.sh"], MORDECAI_DOWNLOAD_DIR: ["scripts/install/install-mac.sh"] };
  expectProblems("the Mac installer reads both download levers", frozenEnvProblems(macReads, envRead({ "scripts/install/install-mac.sh": 'LIST="${MORDECAI_DOWNLOADS:-$APP_DIR/scripts/install/downloads.txt}"\n[ -z "${MORDECAI_DOWNLOAD_DIR:-}" ] || cp x y\n' })), 0);
  expectProblems("a Mac installer that no longer reads MORDECAI_DOWNLOAD_DIR", frozenEnvProblems(macReads, envRead({ "scripts/install/install-mac.sh": 'LIST="${MORDECAI_DOWNLOADS:-$APP_DIR/scripts/install/downloads.txt}"\n' })), 1);
  expectProblems("the levers list the Mac installer as a reader", ["MORDECAI_DOWNLOADS", "MORDECAI_DOWNLOAD_DIR"].filter((name) => !FROZEN_ENV[name].includes("scripts/install/install-mac.sh")), 0);
  // The announcement: once, in read_pin, behind a flag read_pin sets.
  const MAC = "scripts/install/install-mac.sh";
  const announce = `  [ -z "\${MORDECAI_DOWNLOADS:-}" ] || [ -n "$DOWNLOADS_ANNOUNCED" ] || { printf '\\n%s\\n' "${DOWNLOADS_ANNOUNCED}"; DOWNLOADS_ANNOUNCED=yes; }`;
  const reader = (line = announce) => `DOWNLOADS_ANNOUNCED=""\nread_pin() {\n  local list="\${MORDECAI_DOWNLOADS:-x}"\n${line}\n}\n`;
  expectProblems("the announcement once, in read_pin, behind its flag", macAnnouncementProblems(MAC, reader()), 0);
  expectProblems("no announcement", macAnnouncementProblems(MAC, reader("  :")), 1);
  expectProblems("the announcement twice", macAnnouncementProblems(MAC, `${reader()}printf '%s\\n' "${DOWNLOADS_ANNOUNCED}"\n`), 1);
  expectProblems("the announcement outside read_pin", macAnnouncementProblems(MAC, `${reader("  :")}printf '%s\\n' "${DOWNLOADS_ANNOUNCED}"\n`), 1);
  expectProblems("the announcement on every read (no flag)", macAnnouncementProblems(MAC, reader(`  [ -z "\${MORDECAI_DOWNLOADS:-}" ] || printf '%s\\n' "${DOWNLOADS_ANNOUNCED}"`)), 1);
  expectProblems("the announcement with no lever (printed for its own list too)", macAnnouncementProblems(MAC, reader(`  [ -n "$DOWNLOADS_ANNOUNCED" ] || { printf '%s\\n' "${DOWNLOADS_ANNOUNCED}"; DOWNLOADS_ANNOUNCED=yes; }`)), 1);
  failures.push(...macAnnouncementProblems(MAC, readApp(MAC) ?? ""));
  // The Mac uninstaller's lists name setup's own Git Credential Manager.
  const UNINSTALL = "scripts/install/uninstall-mac.sh";
  const lists = (files, marks) => `SETUP_FILES=(app-dir ${files.join(" ")} node_modules)\nSETUP_MARKS=(app-dir "Update Mordecai.command" ${marks.join(" ")})\n`;
  const allFiles = MAC_UNINSTALL_NAMES.SETUP_FILES;
  const allMarks = MAC_UNINSTALL_NAMES.SETUP_MARKS;
  expectProblems("the Mac uninstaller lists the eight names and three marks", macUninstallNameProblems(UNINSTALL, lists(allFiles, allMarks)), 0);
  expectProblems("the Mac uninstaller without node-unpack", macUninstallNameProblems(UNINSTALL, lists(allFiles.filter((n) => n !== "node-unpack"), allMarks)), 1);
  expectProblems("the Mac uninstaller without node-download.tar.gz", macUninstallNameProblems(UNINSTALL, lists(allFiles.filter((n) => n !== "node-download.tar.gz"), allMarks)), 1);
  expectProblems("the Mac uninstaller without node-version as a mark", macUninstallNameProblems(UNINSTALL, lists(allFiles, allMarks.filter((n) => n !== "node-version"))), 1);
  expectProblems("the Mac uninstaller with node/bin/node as a mark", macUninstallNameProblems(UNINSTALL, lists(allFiles, [...allMarks, "node/bin/node"])), 1);
  expectProblems("the Mac uninstaller with the node folder as a mark", macUninstallNameProblems(UNINSTALL, lists(allFiles, [...allMarks, "node"])), 1);
  expectProblems("the Mac uninstaller without gcm-unpack", macUninstallNameProblems(UNINSTALL, lists(allFiles.filter((n) => n !== "gcm-unpack"), allMarks)), 1);
  expectProblems("the Mac uninstaller without the program as a mark", macUninstallNameProblems(UNINSTALL, lists(allFiles, ["gcm-version", "node-version"])), 1);
  expectProblems("the Mac uninstaller with no lists", macUninstallNameProblems(UNINSTALL, "echo hello\n"), 2);
  failures.push(...macUninstallNameProblems(UNINSTALL, readApp(UNINSTALL) ?? ""));
  failures.push(...frozenEnvProblems(FROZEN_ENV, readApp));

  // Twelfth: PowerShell started as the bare program name only.
  const startsAt = (rel, line) => powershellStartProblems(rel, `${line}\n`);
  for (const [rel, line, count] of [
    ["x.cmd", 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0x.ps1"', 0],
    ["x.cmd", "for /f %%r in ('powershell.exe -NoProfile -Command \"'ok'\"') do set \"R=%%r\"", 0],
    ["x.ps1", "& powershell.exe -NoProfile -File x.ps1", 0],
    ["x.ps1", "New-ScheduledTaskAction -Execute 'powershell.exe' -Argument 'x'", 0],
    ["x.mjs", 'spawnSync("powershell.exe", ["-NoProfile", "-File", file]);', 0],
    ["x.cmd", "echo PowerShell is blocked on this computer.", 0],
    ["x.mjs", "// C:\\Windows\\powershell.exe is not used", 0],
    ["x.mjs", 'spawnSync("C:/Windows/powershell.exe", args);', 1],
    ["x.cmd", "rem the script starts pwsh.exe, never by C:\\Windows\\System32\\powershell.exe", 0],
    ["x.cmd", '%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe -NoProfile -File "%~dp0x.ps1"', 1],
    ["x.cmd", '"C:\\Windows\\System32\\powershell.exe" -NoProfile -File "%~dp0x.ps1"', 1],
    ["x.ps1", '& "$PSHOME\\powershell.exe" -File x.ps1', 1],
    ["x.mjs", 'spawnSync("C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe", args);', 1],
    ["x.cmd", "pwsh -NoProfile -File x.ps1", 1],
    ["x.cmd", '"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -File x.ps1', 1],
    ["x.sh", "pwsh -File x.ps1", 1],
    ["x.mjs", 'spawnSync("pwsh.exe", args);', 1],
    ["x.mjs", 'spawnSync(path.join(dir, "powershell.exe"), args);', 1],
    ["x.ps1", "& (Join-Path $dir 'powershell.exe') -File x.ps1", 1],
    ["x.ps1", "<#\n  C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe\n#>", 0],
    ["x.ps1", "<#\n  help\n#>\n& C:\\Windows\\System32\\powershell.exe -File x.ps1", 1],
  ]) {
    expectProblems(`PowerShell start ${line}`, startsAt(rel, line), count);
  }
  for (const rel of files) failures.push(...powershellStartProblems(rel, fs.readFileSync(path.join(APP, rel), "utf8")));

  // Thirteenth: the route-check line is one and the same in every Windows shell.
  const routeLine = "for /f %%r in ('powershell.exe -NoProfile -NonInteractive -Command \"if ($ExecutionContext.SessionState.LanguageMode -eq 'FullLanguage') { 'ok' }\" 2^>nul') do set \"PS_OK=%%r\"";
  const shellText = (line) => `@echo off\nrem the route check\n${line}\n`;
  const routeTexts = Object.fromEntries(ROUTE_SHELLS.map((rel) => [rel, shellText(routeLine)]));
  expectProblems("the same route check in every shell", routeChecksDiffer(routeTexts), 0);
  expectProblems("a route check that differs by one character", routeChecksDiffer({ ...routeTexts, [ROUTE_SHELLS[1]]: shellText(routeLine.replace("-NonInteractive", "-Noninteractive")) }), 1);
  expectProblems("a route check that differs by a space", routeChecksDiffer({ ...routeTexts, [ROUTE_SHELLS[2]]: shellText(`${routeLine} `) }), 1);
  expectProblems("a shell without the route check", routeChecksDiffer({ ...routeTexts, [ROUTE_SHELLS[0]]: "@echo off\n" }), 1);
  expectProblems("a shell with two route checks", routeChecksDiffer({ ...routeTexts, [ROUTE_SHELLS[0]]: shellText(routeLine + "\n" + routeLine) }), 1);
  failures.push(...routeChecksDiffer(Object.fromEntries(ROUTE_SHELLS.map((rel) => [rel, readApp(rel)]))));

  // ---- The task name seam: nothing the harness runs may touch the real weekly task ----

  // The index of the first line matching `re` in a file's non-comment lines, or -1.
  const firstLine = (rel, re) => fs.readFileSync(path.join(APP, rel), "utf8").split(/\r?\n/).findIndex((line) => !isCommentLine(rel, line) && re.test(line));
  const seamAt = firstLine("Uninstall-Mordecai.cmd", /MORDECAI_TASK_NAME/);
  const queryAt = firstLine("Uninstall-Mordecai.cmd", /\bschtasks\b/i);
  if (seamAt < 0 || (queryAt >= 0 && queryAt < seamAt)) {
    failures.push("Uninstall-Mordecai.cmd: MORDECAI_TASK_NAME must set the task's name before the first schtasks call, so the installer harness (tests/installer) never queries or deletes the real 'Mordecai update check' task.");
  }
  if (!/Register-ScheduledTask -TaskName \$\(if \(\$env:MORDECAI_TASK_NAME\)/.test(fs.readFileSync(path.join(APP, "scripts/install/install-windows.ps1"), "utf8"))) {
    failures.push("scripts/install/install-windows.ps1: Register-ScheduledTask must take its name from MORDECAI_TASK_NAME when it is set (the installer harness).");
  }

  // ---- The route check: the .cmd files' one PowerShell start, as the harness's recording PowerShell expects it ----

  // The arguments of the route check in a .cmd file: the `for /f` line that sets PS_OK, which a file has exactly one of. Another
  // PowerShell `for /f` (the popup helper's) is not it. { got: the arguments or null, count: how many such lines }.
  const ROUTE_CHECK_LINE = /\('powershell\.exe (.+?) 2\^>nul'\) do set "PS_OK=%%r"/g;
  const routeCheckIn = (text) => {
    const found = [...text.matchAll(ROUTE_CHECK_LINE)];
    return { got: found[0]?.[1] ?? null, count: found.length };
  };
  // The arguments the harness expects (a PowerShell single-quoted string, where '' is one quote), or null.
  const harnessRouteCheck = (text) => /^\$script:RouteCheckArguments = '(.*)'\s*$/m.exec(text)?.[1]?.replaceAll("''", "'") ?? null;
  const routeCheckProblems = (rel, cmdText, harnessText) => {
    const want = harnessRouteCheck(harnessText);
    if (want === null) return [`tests/installer/harness.psm1: RouteCheckArguments is missing, so the recording PowerShell has no route check to allow.`];
    const { got, count } = routeCheckIn(cmdText);
    if (count > 1) return [`${rel}: it has ${count} PowerShell route checks (the lines that set PS_OK); it must have exactly one, the only PowerShell start a blocked-route run may make.`];
    return got === want ? [] : [`${rel}: its PowerShell route check (${got ?? "none"}) isn't the harness's RouteCheckArguments (${want}); the recording PowerShell would fail every blocked-route run on it.`];
  };
  {
    const harnessText = fs.readFileSync(path.join(APP, "tests/installer/harness.psm1"), "utf8");
    const line = `for /f %%r in ('powershell.exe -NoProfile -NonInteractive -Command "if (1) { 'ok' }" 2^>nul') do set "PS_OK=%%r"`;
    const popup = `for /f %%r in ('powershell.exe -Command "x" 2^>nul') do set "ANSWER=%%r"`;
    const harnessLine = `$script:RouteCheckArguments = '-NoProfile -NonInteractive -Command "if (1) { ''ok'' }"'`;
    const proof = (what, got, want) => { if (got !== want) failures.push(`self-test: ${what}: expected ${want} route check problem(s), got ${got}`); };
    proof("a .cmd line that is the harness's", routeCheckProblems("fixture.cmd", line, harnessLine).length, 0);
    proof("a .cmd line with another command", routeCheckProblems("fixture.cmd", line.replace("(1)", "(2)"), harnessLine).length, 1);
    proof("a .cmd with no route check", routeCheckProblems("fixture.cmd", "echo hi", harnessLine).length, 1);
    proof("a harness with no RouteCheckArguments", routeCheckProblems("fixture.cmd", line, "").length, 1);
    proof("another PowerShell for /f line before the route check", routeCheckProblems("fixture.cmd", `${popup}\n${line}`, harnessLine).length, 0);
    proof("another PowerShell for /f line that is not the route check, alone", routeCheckProblems("fixture.cmd", popup, harnessLine).length, 1);
    proof("two route check lines", routeCheckProblems("fixture.cmd", `${line}\n${line}`, harnessLine).length, 1);
    for (const rel of ROUTE_SHELLS) {
      failures.push(...routeCheckProblems(rel, fs.readFileSync(path.join(APP, rel), "utf8"), harnessText));
    }
  }

  // ---- Twentieth rule: winget's result, read the same way on both Windows routes ----
  {
    const gitCmd = [
      ":git_failed",
      "echo.",
      "echo Setup stopped: Windows couldn't install Git (winget ended with code 0x%WINGET_HEX%). Install Git for",
      "echo Windows yourself from git-scm.com, or ask your IT admin to install it, then double-click Install-Mordecai again.",
      "goto finished",
    ];
    const nodeCmd = [
      ":node_failed",
      "echo Setup stopped: Windows couldn't install Node.js (winget ended with code 0x%WINGET_HEX%). Ask your IT admin to install Node.js 24 or newer (an LTS version) on this computer, then double-click Install-Mordecai again.",
      "goto finished",
    ];
    // The 32-bit check (#325): the chip read once, the check before the Git step, its stop at a label of its own.
    const chipCmd = ['set "CHIP=%PROCESSOR_ARCHITECTURE%"', 'if defined PROCESSOR_ARCHITEW6432 set "CHIP=%PROCESSOR_ARCHITEW6432%"'];
    const checkCmd = 'if %NODE_MAJOR% LSS %NODE_FLOOR% if /i "%CHIP%"=="x86" goto windows_32bit';
    const gitStepCmd = ["echo ==== Checking for Git", "where git >nul 2>&1"];
    const stop32Cmd = [
      ":windows_32bit",
      "echo Setup stopped: Mordecai can't be set up on this computer: it runs 32-bit Windows, and Node.js %NODE_FLOOR%, which",
      "echo Mordecai needs, comes only for 64-bit Windows. Set Mordecai up on a 64-bit Windows computer or a Mac.",
      "goto finished",
    ];
    const cmdList = 'set "WINGET_WENT_IN=0x8A15002B 0x8A150061 0x8A150109 0x8A15010D"';
    const cmd = [cmdList, ...chipCmd, checkCmd, ...gitStepCmd, ...gitCmd, ...nodeCmd, ...stop32Cmd, ""].join("\r\n");
    const todayInstall = [
      "function Install-Program([string]$name, [string]$wingetId, [string]$page) {",
      "  if (Test-Command 'winget') {",
      "    & winget install --id $wingetId -e --silent --accept-package-agreements --accept-source-agreements",
      "    Update-Path",
      "  }",
      "}",
    ];
    const fixedInstall = [
      ...todayInstall.slice(0, 3),
      "    $code = $LASTEXITCODE",
      "    if ($code -eq 0 -or $WingetWentIn -contains $code) { Update-Path } else { $script:WingetHex = '{0:X8}' -f $code }",
      ...todayInstall.slice(4),
    ];
    const psList = "$WingetWentIn = @(0x8A15002B, 0x8A150061, 0x8A150109, 0x8A15010D)";
    const gitPs = `  if ($WingetHex) { Stop-Setup -FreshStart "Windows couldn't install Git (winget ended with code 0x$WingetHex). Install Git for Windows yourself from git-scm.com, or ask your IT admin to install it, then double-click Install-Mordecai again." }`;
    const nodePs = `  if ($WingetHex) { Stop-Setup -FreshStart "Windows couldn't install Node.js (winget ended with code 0x$WingetHex). Ask your IT admin to install Node.js 24 or newer (an LTS version) on this computer, then double-click Install-Mordecai again." }`;
    const chipPs = "$Chip = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }";
    const checkPs = `if ($Chip -eq 'x86' -and (Get-NodeMajor) -lt $NodeFloor) { Stop-Setup -FreshStart "Mordecai can't be set up on this computer: it runs 32-bit Windows, and Node.js $NodeFloor, which Mordecai needs, comes only for 64-bit Windows. Set Mordecai up on a 64-bit Windows computer or a Mac." }`;
    const gitStepPs = "Write-Step 'Checking for Git'";
    const ps = (install, more = [], step = [chipPs, checkPs, gitStepPs]) =>
      ["function Update-Path {", "}", psList, ...install, ...step, gitPs, nodePs, ...more, ""].join("\r\n");
    expectProblems("Install-Program that reads winget's code, then rebuilds PATH only for a code that went in", wingetCodeProblems(ps(fixedInstall)), 0);
    // Today's shape: winget's code never read (one problem), and Update-Path before it is (another).
    expectProblems("today's Install-Program: Update-Path with winget's code never read", wingetCodeProblems(ps(todayInstall)), 2);
    expectProblems("Update-Path before the code is read", wingetCodeProblems(ps([...fixedInstall.slice(0, 2), "    Update-Path", ...fixedInstall.slice(2)])), 1);
    expectProblems("Update-Path after the code, outside the went-in branch", wingetCodeProblems(ps([...fixedInstall.slice(0, 4), "    Update-Path", ...fixedInstall.slice(4)])), 1);
    expectProblems("Update-Path outside Install-Program", wingetCodeProblems(ps(fixedInstall, ["Update-Path"])), 1);
    expectProblems("an installer with no Install-Program", wingetCodeProblems("Write-Host hi"), 1);
    const texts = { cmd, ps: ps(fixedInstall) };
    expectProblems("the same went-in lists", wentInListProblems(texts), 0);
    expectProblems("went-in lists that differ", wentInListProblems({ ...texts, ps: texts.ps.replace("0x8A150109, ", "") }), 1);
    expectProblems("went-in lists in another order", wentInListProblems({ ...texts, cmd: cmd.replace("0x8A15002B 0x8A150061", "0x8A150061 0x8A15002B") }), 1);
    expectProblems("a shell with no went-in list", wentInListProblems({ ...texts, cmd: cmd.replace(cmdList, "") }), 1);
    // The winget step's sentences through the one parity rule (fallbackSentenceProblems), with only those anchors.
    const wingetSentences = (t) => fallbackSentenceProblems(t, ["cmd", "ps"], WINGET_STEP_SENTENCES);
    expectProblems("the same winget-step sentences, the cmd one wrapped over two echo lines", wingetSentences(texts), 0);
    expectProblems("a Git stop sentence differing by one character between the shells", wingetSentences({ ...texts, cmd: cmd.replace("ask your IT admin to install it", "ask your IT admin to install it.") }), 1);
    expectProblems("a cmd sentence with an escape caret reads as printed", wingetSentences({ ...texts, cmd: cmd.replace("(an LTS version)", "^(an LTS version^)") }), 0);
    expectProblems("a re-run phrase from a phrase variable reads as the phrase", wingetSentences({ ...texts, ps: texts.ps.replace("then double-click Install-Mordecai again.\" }\r\n  if", "then $(Get-RerunPhrase).\" }\r\n  if") }), 0);
    expectProblems("a sentence missing from a shell", wingetSentences({ ...texts, ps: texts.ps.replace(gitPs, "") }), 1);
    expectProblems("the 32-bit stop differing by one word between the shells", wingetSentences({ ...texts, cmd: cmd.replace("or a Mac.", "or a Mac computer.") }), 1);
    expectProblems("the 32-bit stop with the floor written out as 24 in one shell, not built from it", wingetSentences({ ...texts, cmd: cmd.replace("Node.js %NODE_FLOOR%, which", "Node.js 24, which") }), 1);
    // The 32-bit check before the Git step: today's installers have none (the PowerShell route's red, #325).
    expectProblems("the 32-bit check before the Git step in both shells, the chip read once", chipCheckProblems(texts), 0);
    expectProblems("install-windows.ps1 with no 32-bit check, as today", chipCheckProblems({ ...texts, ps: ps(fixedInstall, [], [gitStepPs]) }), 1);
    expectProblems("install-windows.cmd with no 32-bit check, as today", chipCheckProblems({ ...texts, cmd: cmd.replace(`${checkCmd}\r\n`, "") }), 1);
    expectProblems("install-windows.ps1's 32-bit check after the Git step", chipCheckProblems({ ...texts, ps: ps(fixedInstall, [], [chipPs, gitStepPs, checkPs]) }), 1);
    expectProblems("install-windows.cmd's 32-bit check after the Git step", chipCheckProblems({ ...texts, cmd: cmd.replace(`${checkCmd}\r\n${gitStepCmd[0]}`, `${gitStepCmd[0]}\r\n${checkCmd}`) }), 1);
    expectProblems("a check that reads the chip without PROCESSOR_ARCHITEW6432", chipCheckProblems({ ...texts, ps: ps(fixedInstall, [], [checkPs, gitStepPs]) }), 1);
    expectProblems("a shell with no Git step", chipCheckProblems({ ...texts, cmd: cmd.replace(`${gitStepCmd[0]}\r\n`, "") }), 1);
    const real = { cmd: readApp(WINGET_SHELLS.cmd), ps: readApp(WINGET_SHELLS.ps) };
    failures.push(...wingetCodeProblems(real.ps), ...wentInListProblems(real), ...chipCheckProblems(real));

    // The Node.js fallback's sentences (#326, #327): once each in every fallback shell, and the same words in both. The fixtures
    // build the second shell's text from the cmd fixture's own messages; the last ones change one sentence in one real shell.
    const fallbackCmd = [
      "if defined NO_WINGET echo Windows can't install Node.js here: this computer has no winget.",
      "echo Node.js %PIN_VERSION% is ready in the setup folder. Setup uses it for Mordecai only.",
      ":node_wont_run",
      "echo Setup stopped: Node.js was downloaded, but Windows wouldn't run it from your user folder. Installing Node.js for",
      "echo everyone on this computer needs an administrator: ask your IT admin to install Node.js %NODE_FLOOR% or newer (an LTS",
      "echo version), then double-click Install-Mordecai again.",
      "goto finished",
      "",
    ].join("\r\n");
    const fallbackAnchors = ["Windows can't install Node.js here", "is ready in the setup folder", "Node.js was downloaded, but Windows wouldn't run it"];
    const asPs = (text) => cmdMessages(text).map((m) => `Write-Host "${m.replace(/"/g, '""')}"`).join("\r\n");
    const both = ["cmd", "ps"];
    const fallbackCase = (what, texts, shells, count) => expectProblems(what, fallbackSentenceProblems(texts, shells, fallbackAnchors), count);
    fallbackCase("the fallback sentences, once each in one shell", { cmd: fallbackCmd }, ["cmd"], 0);
    fallbackCase("the fallback sentences the same in a second shell", { cmd: fallbackCmd, ps: asPs(fallbackCmd) }, both, 0);
    fallbackCase("a fallback sentence one word different in the second shell", { cmd: fallbackCmd, ps: asPs(fallbackCmd).replace("Setup uses it", "Setup runs it") }, both, 1);
    fallbackCase("a fallback stop with the floor written out as 24 in the second shell, not built from it", { cmd: fallbackCmd, ps: asPs(fallbackCmd).replace("%NODE_FLOOR%", "24") }, both, 1);
    fallbackCase("a fallback sentence missing from the second shell", { cmd: fallbackCmd, ps: asPs(fallbackCmd).replace(/^.*is ready in the setup folder.*$/m, "") }, both, 1);
    fallbackCase("a fallback sentence twice in a shell", { cmd: `${fallbackCmd}echo Node.js is ready in the setup folder.\r\n\r\n` }, ["cmd"], 1);
    fallbackCase("a fallback sentence missing from the only shell", { cmd: fallbackCmd.replace(/^if defined NO_WINGET.*\r\n/m, "") }, ["cmd"], 1);
    const realFallback = Object.fromEntries(Object.entries(FALLBACK_SHELLS).map(([shell, rel]) => [shell, readApp(rel)]));
    fallbackCase("the real shells with one sentence changed in the PowerShell route", { ...realFallback, ps: realFallback.ps.replace("Setup uses it for Mordecai only.", "Setup runs it for Mordecai only.") }, both, 1);
    fallbackCase("the real shells with one stop's floor written out in the PowerShell route", { ...realFallback, ps: realFallback.ps.replace("install Node.js $NodeFloor or newer (an LTS version), then", "install Node.js 24 or newer (an LTS version), then") }, both, 1);
    // The real shells: the winget step's sentences and the fallback's, through the one rule.
    failures.push(...fallbackSentenceProblems(realFallback));

    // The Mac joins the rule (#368): the Mac installer's Node.js step sentences against their Windows twins. Each fixture edits the
    // real Mac installer in one place (made-up values), and the real files give no problem.
    const realMac = { cmd: realFallback.cmd, ps: realFallback.ps, mac: readApp(MAC_INSTALLER) };
    const macCase = (what, mac, count, lists) => {
      macParityFixtures++;
      expectProblems(what, macSentenceProblems({ ...realMac, mac }, lists), count);
    };
    const macEdit = (from, to) => {
      if (!realMac.mac.includes(from)) failures.push(`self-test: ${MAC_INSTALLER} no longer holds ${JSON.stringify(from)}, which a sentence-parity fixture edits`);
      return realMac.mac.replace(from, to);
    };
    macCase("the real files, every Mac Node.js sentence the Windows twin's after the substitution table", realMac.mac, 0);
    const unpackStop = "Mordecai setup, then $(rerun_copy). If it stops here again, ask your IT admin to install Node.js $NODE_FLOOR or newer";
    const downloadStop = "Check your internet connection and $(rerun_copy).";
    const inFolder = ', or Install-Mordecai in your Mordecai folder (\\"/Users/example/Mordecai\\")';
    macCase("a Mac sentence one word different from its twin", macEdit("Setup uses it for Mordecai only.", "Setup runs it for Mordecai only."), 1);
    macCase("a Mac sentence with Windows left in it", macEdit("but this Mac wouldn't run it from your home folder", "but Windows wouldn't run it from your home folder"), 1);
    macCase("a Mac sentence that says user folder", macEdit("wouldn't run it from your home folder", "wouldn't run it from your user folder"), 1);
    macCase("a Mac sentence with the floor written out as a different number", macEdit(unpackStop, unpackStop.replace("$NODE_FLOOR", "23")), 1);
    macCase("a Mac floor constant that is not the Windows one", macEdit("NODE_FLOOR=24", "NODE_FLOOR=22"), 6);
    macCase("a Mac sentence with the update icon's re-run phrase", macEdit(downloadStop, `Check your internet connection and double-click Update Mordecai again${inFolder}.`), 0);
    macCase("a Mac sentence with the Terminal line's re-run phrase", macEdit(downloadStop, `Check your internet connection and paste the Terminal line again, or double-click Install-Mordecai in your Mordecai folder (\\"/Users/example/Mordecai\\").`), 0);
    macCase("a Mac sentence with a phrase variable", macEdit(downloadStop, "Check your internet connection and ${RERUN}."), 0);
    macCase("a Mac sentence with a phrase from a function", macEdit(downloadStop, "Check your internet connection and $(rerun_words mac $ENTRY)."), 0);
    macCase("a Mac sentence with another sentence where the phrase was", macEdit(downloadStop, "Check your internet connection and try later."), 1);
    macCase("a Mac twin sentence missing", macEdit("Node.js $version is ready in the setup folder. Setup uses it for Mordecai only.", "Node.js is done."), 1);
    macCase("a Mac twin sentence twice", macEdit("  printf '\\n%s\\n' \"Node.js $version is ready in the setup folder. Setup uses it for Mordecai only.\"", "  printf '\\n%s\\n' \"Node.js $version is ready in the setup folder. Setup uses it for Mordecai only.\"\n  printf '%s\\n' \"Node.js $version is ready in the setup folder.\""), 1);
    const pageEnd = "choose Download Node.js for Mordecai only instead.";
    macCase("a Node.js step sentence that names $HOME", macEdit(pageEnd, `${pageEnd} Setup keeps it in $HOME.`), 1);
    macCase("a Node.js step sentence that names the setup folder's path", macEdit(pageEnd, `${pageEnd} Setup keeps it in $TOOLS.`), 1);
    macCase("a Node.js step sentence that names the app folder's path", macEdit(pageEnd, `${pageEnd} Setup keeps it in \${APP_DIR}.`), 1);
    macCase("a Node.js step sentence that says the setup folder (allowed)", macEdit(pageEnd, `${pageEnd} Setup keeps it in the setup folder.`), 0);
    macCase("a Mac-only sentence gone from the installer", macEdit("Setup couldn't tell which Node.js build fits this computer", "Setup couldn't tell which chip this is"), 1);
    macCase("a Windows sentence in neither list", realMac.mac, 1, { windows: [...WINDOWS_SENTENCES, "Windows has a new sentence"] });
    macCase("a Windows sentence in both lists", realMac.mac, 1, { noTwin: [...MAC_NO_TWIN_SENTENCES, MAC_TWIN_SENTENCES[0]] });
    macCase("a Mac installer that fills nothing in the fetch's words", macEdit("source=nodejs.org checksum=", "source=nodejs.org sum="), 3);
    failures.push(...macSentenceProblems(realMac));
  }

  // ---- Fifteenth rule: the released getters that ran where they were double-clicked land in Get-Mordecai.cmd's colons ----
  {
    const colons = ":".repeat(20);
    const getter = [
      "@echo off",
      'if "%~1"=="/from-temp" goto start',
      'set "COPY=%TEMP%\\get.cmd"',
      'copy /y "%~f0" "%COPY%" >nul 2>&1 && "%COPY%" /from-temp',
      ":start",
      "goto downloaded",
      colons,
      colons,
      colons,
      "rem Older getters land in the colons.",
      "goto copied_by_older_getter",
      ":downloaded",
      'robocopy "%SRC%" "%DEST%" /E /XD .git >nul',
      ":copied_by_older_getter",
      "if errorlevel 8 goto copy_failed",
      "",
    ].join("\n");
    const from = crlf(getter).indexOf(colons);
    const lands = [{ releases: "first", at: from }, { releases: "last", at: from + 3 * (colons.length + 2) - 1 }];
    expectProblems("older getters that land in the colons", olderGetterProblems(getter, lands), 0);
    expectProblems("a line added above the colons", olderGetterProblems(getter.replace(":start\n", ":start\nrem one more line\n"), lands), 1);
    expectProblems("colons cut short", olderGetterProblems(getter.replace(`${colons}\n`, ""), lands), 1);
    expectProblems("a getter with no colons", olderGetterProblems(getter.replaceAll(`${colons}\n`, ""), lands), 1);
    expectProblems("colons split in two", olderGetterProblems(getter.replace(`${colons}\n${colons}\n`, `${colons}\nrem\n${colons}\n`), lands), 1);
    expectProblems("colons the getter itself runs into", olderGetterProblems(getter.replace("goto downloaded\n", "echo downloaded\n"), lands), 1);
    expectProblems("colons that lead elsewhere", olderGetterProblems(getter.replace("goto copied_by_older_getter\n", "goto downloaded\n"), lands), 1);
    expectProblems("the label away from the update copy", olderGetterProblems(getter.replace(":copied_by_older_getter\nif", "if"), lands), 1);
    expectProblems("a getter that runs where it was double-clicked", olderGetterProblems(getter.replace(/^copy .*$/m, (line) => `rem ${"x".repeat(line.length - 4)}`), lands), 1);
    if (updateCopyEnd("@echo off\nrobocopy a b /XD x >nul\nrem\n") !== 36) failures.push("self-test: updateCopyEnd must count the CRLF bytes through the update copy's line end (36)");
    failures.push(...olderGetterProblems(fs.readFileSync(path.join(APP, "Get-Mordecai.cmd"), "utf8"), RELEASED_GETTER_RESUMES));
    const listed = new Set(RELEASED_GETTER_RESUMES.map(({ at }) => at));
    for (const { tag, at } of releasedGetterResumesFromTags()) {
      if (!listed.has(at)) failures.push(`Get-Mordecai.cmd: release ${tag}'s getter runs where it was double-clicked and reads on at byte ${at} after its copy step; RELEASED_GETTER_RESUMES in tests/lint/installer.mjs doesn't list that byte: add it.`);
    }
  }

  // ---- The Update icon a release wrote: rebuilt from its two Windows installers, for the harness to plant over the setup folder's ----
  {
    const psSource = [
      "$Repo = if ($env:MORDECAI_REPO) { $env:MORDECAI_REPO } else { 'someone/mordecai' }   # where updates come from",
      "$Branch = if ($env:MORDECAI_BRANCH) { $env:MORDECAI_BRANCH } else { 'main' }",
      "    $updater = Join-Path $Tools 'Update Mordecai.cmd'",
      "    $lines = @(",
      "      '@echo off',",
      "      'echo Mordecai isn''t here',",
      '      ("echo ""$Repo/$Branch"""),',
      "      'pause')",
      '    [IO.File]::WriteAllText($updater, (($lines -join "`r`n") + "`r`n"), (New-Object Text.ASCIIEncoding))',
    ].join("\n");
    const nodeSource = ["const updater = [", '  "@echo off",', "  'echo Mordecai isn\\'t here',", '  "echo \\"someone/mordecai/main\\"",', '  "pause",', '  "",', '].join("\\r\\n");'].join("\n");
    const want = '@echo off\r\necho Mordecai isn\'t here\r\necho "someone/mordecai/main"\r\npause\r\n';
    if (updateIconText(psSource, "ps") !== want) failures.push(`self-test: updateIconText must rebuild the PowerShell route's icon with the default repository and branch (got ${JSON.stringify(updateIconText(psSource, "ps"))})`);
    if (updateIconText(nodeSource, "node") !== want) failures.push(`self-test: updateIconText must rebuild the Node.js route's icon (got ${JSON.stringify(updateIconText(nodeSource, "node"))})`);
    if (updateIconText("no icon here", "ps") !== null) failures.push("self-test: updateIconText must give null for an installer that writes no Update icon");
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-update-icon-"));
    try {
      // The command-line mode writes the icon a revision's installer wrote, byte for byte as the extractor rebuilds it.
      for (const route of ["ps", "node"]) {
        const out = path.join(scratch, `${route}.cmd`);
        const run = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--update-icon", "HEAD", route, out], { encoding: "utf8" });
        const expected = updateIconText(gitShow("HEAD", UPDATE_ICON_WRITERS[route]) ?? "", route);
        const written = fs.existsSync(out) ? fs.readFileSync(out, "latin1") : null;
        if (run.status !== 0 || expected === null || written !== expected) failures.push(`self-test: --update-icon HEAD ${route} must write the icon the extractor rebuilds (exit ${run.status}: ${run.stderr.trim()})`);
      }
      // A text that starts PowerShell (the 1.8.0 to 1.13.0 pop-up icon's download-and-run line) is never written to disk.
      const out = path.join(scratch, "powershell.cmd");
      const refused = writeUpdateIcon(psSource.replace(`'pause')`, `'powershell.exe -NoProfile -File x.ps1', 'pause')`), "ps", out);
      if (!refused || fs.existsSync(out)) failures.push("self-test: writeUpdateIcon must refuse an icon text that starts PowerShell, and write nothing");
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
    // Where the release tags are present: 1.13.1's icon, the same from both installers, 625 bytes.
    if (gitShow("v1.13.1", UPDATE_ICON_WRITERS.ps) !== null) {
      const texts = ["ps", "node"].map((route) => updateIconText(gitShow("v1.13.1", UPDATE_ICON_WRITERS[route]) ?? "", route));
      if (texts.some((t) => t?.length !== 625) || texts[0] !== texts[1]) failures.push(`self-test: release v1.13.1's Update icon must be 625 bytes and the same from both installers (got ${texts.map((t) => t?.length).join(" and ")})`);
    }
  }

  // ---- Twenty-first rule: the setup's check of the connector code (setup-check.mjs actions, actions-connectors, actions-again; spec #317) ----
  // A Power Platform data policy can make Microsoft's setup tool leave single actions out of the generated code. The setup Module reads
  // src/lib/connector-actions.json (the actions Mordecai calls, linted against the source by tests/lint/check.mjs) and says which are
  // missing. These fixtures are folders made from the committed generated folder with methods taken out of the client files.
  {
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-actions-lint-"));
    try {
      const copyApp = (name) => {
        const dir = path.join(scratch, name);
        fs.cpSync(path.join(APP, "generated"), path.join(dir, "generated"), { recursive: true });
        fs.mkdirSync(path.join(dir, "src", "lib"), { recursive: true });
        fs.copyFileSync(path.join(APP, "src", "lib", "connector-actions.json"), path.join(dir, "src", "lib", "connector-actions.json"));
        return dir;
      };
      const service = (dir, client) => path.join(dir, "generated", "services", `${client}.ts`);
      // The method's comment block and body, as the setup tool writes them (two-space indent, closing brace at two spaces).
      const dropMethod = (dir, client, method) => {
        const file = service(dir, client);
        const text = fs.readFileSync(file, "utf8");
        const cut = text.replace(new RegExp(`\\n  /\\*\\*(?:(?!\\*/)[\\s\\S])*\\*/\\n  public static async ${method}\\b[\\s\\S]*?\\n  }\\n`), "\n");
        if (cut === text) failures.push(`self-test: the fixture could not take ${method} out of ${client}`);
        fs.writeFileSync(file, cut);
      };
      const run = (args) => spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), ...args], { encoding: "utf8" });
      const ask = (what, args, status, lines) => {
        const got = run(args);
        const want = lines.length ? `${lines.join("\n")}\n` : "";
        if (got.status !== status || got.stdout !== want) failures.push(`self-test: setup-check.mjs ${args[0]} ${what} gave exit ${got.status} and ${JSON.stringify(got.stdout)}, expected exit ${status} and ${JSON.stringify(want)}`);
      };
      const CANT_CHECK = "Setup couldn't check which actions your organization's data policy allows, so it goes on.";
      const blocked = (action, connector, feature) => `Your organization's data policy blocks ${action} on ${connector}, so ${feature} won't work.`;
      const AFTER = (n) => `Ask your IT admin to allow ${n === 1 ? "it" : "them"}, then update Mordecai.`;
      if (BLOCKED_ACTIONS_SHOWN !== 5) failures.push("self-test: the spec shows five blocked actions");
      const SEVEN = [
        ["Office365OutlookService", "SendEmailV2", blocked("Send an email (V2)", "Office 365 Outlook", "sending email")],
        ["Office365OutlookService", "V4CalendarPostItem", blocked("Create event (V4)", "Office 365 Outlook", "adding check-ins to your calendar")],
        ["Office365OutlookService", "GetEventsCalendarViewV3", blocked("Get calendar view of events (V3)", "Office 365 Outlook", "reading your 1:1s from your calendar")],
        ["Office365OutlookService", "CalendarGetTables", blocked("Get calendars", "Office 365 Outlook", "calendar check-ins and 1:1s")],
        ["Office365UsersService", "MyProfile_V2", blocked("Get my profile (V2)", "Office 365 Users", "finding you in your company directory")],
        ["Office365UsersService", "UserProfile_V2", blocked("Get user profile (V2)", "Office 365 Users", "looking people up in your company directory")],
        ["Office365UsersService", "Manager_V2", blocked("Get manager (V2)", "Office 365 Users", "finding a person's manager")],
      ];
      const holes = (name, n) => {
        const dir = copyApp(name);
        for (const [client, method] of SEVEN.slice(0, n)) dropMethod(dir, client, method);
        return dir;
      };
      ask("on the committed generated folder", ["actions", APP], 0, []);
      ask("on a copy of it", ["actions", copyApp("whole")], 0, []);
      ask("with one action out", ["actions", holes("one", 1)], 1, [SEVEN[0][2], AFTER(1)]);
      ask("with two actions out", ["actions", holes("two", 2)], 1, [SEVEN[0][2], SEVEN[1][2], AFTER(2)]);
      ask("with five actions out (all shown)", ["actions", holes("five", 5)], 1, [...SEVEN.slice(0, BLOCKED_ACTIONS_SHOWN).map((s) => s[2]), AFTER(5)]);
      const sixDir = holes("six", 6);
      ask("with six actions out (five shown, one counted)", ["actions", sixDir], 1, [...SEVEN.slice(0, BLOCKED_ACTIONS_SHOWN).map((s) => s[2]), "And 1 more action is blocked.", AFTER(6)]);
      ask("with seven actions out (five shown, two counted)", ["actions", holes("seven", 7)], 1, [...SEVEN.slice(0, BLOCKED_ACTIONS_SHOWN).map((s) => s[2]), "And 2 more actions are blocked.", AFTER(7)]);
      // Copilot Studio: optional. Absent is skipped; present is held to ExecuteCopilotAsyncV2.
      const noCopilot = copyApp("no-copilot");
      fs.rmSync(service(noCopilot, "MicrosoftCopilotStudioService"));
      ask("with no Copilot Studio client", ["actions", noCopilot], 0, []);
      const copilotHole = copyApp("copilot-hole");
      dropMethod(copilotHole, "MicrosoftCopilotStudioService", "ExecuteCopilotAsyncV2");
      ask("with the Copilot Studio client missing its call", ["actions", copilotHole], 1, [blocked("Execute Agent and wait", "Microsoft Copilot Studio", "Ask Gestalt"), AFTER(1)]);
      // Can't check: exit 2 and one line, never "every action blocked" and never node's own 1.
      const noList = copyApp("no-list");
      fs.rmSync(path.join(noList, "src", "lib", "connector-actions.json"));
      ask("with no list", ["actions", noList], 2, [CANT_CHECK]);
      for (const [what, text] of [["a garbled list", "{not json"], ["a list that is not a list of clients", '{"a":1}'], ["a client with no actions", '[{"client":"SharePointService","connector":"sharepointonline","name":"SharePoint"}]']]) {
        const dir = copyApp("list");
        fs.writeFileSync(path.join(dir, "src", "lib", "connector-actions.json"), text);
        ask(`with ${what}`, ["actions", dir], 2, [CANT_CHECK]);
        fs.rmSync(dir, { recursive: true, force: true });
      }
      const folderService = copyApp("folder-service");
      fs.rmSync(service(folderService, "SharePointService"));
      fs.mkdirSync(service(folderService, "SharePointService"));
      ask("with a client file that is a folder", ["actions", folderService], 2, [CANT_CHECK]);
      const literal = copyApp("literal");
      fs.writeFileSync(service(literal, "Office365OutlookService"), "export const Office365OutlookService = {\n  async SendEmailV2() {},\n  async CalendarGetTables() {},\n};\n");
      ask("with a client file whose methods are an object literal", ["actions", literal], 2, [CANT_CHECK]);
      ask("with no such folder", ["actions", path.join(scratch, "nowhere")], 2, [CANT_CHECK]);
      // An unexpected throw inside the check is 2, never node's own 1.
      const thrown = actionsCheck(copyApp("thrown"), () => {}, () => { throw "not even an Error"; });
      if (thrown !== 2) failures.push(`self-test: an unexpected throw inside actionsCheck gave ${thrown}, not 2`);
      // A client file the injected reader reports absent (ENOENT) is skipped, as an absent one is; any other read error is "can't check".
      const readWith = (code) => (file, enc) => {
        if (file.endsWith("MicrosoftCopilotStudioService.ts")) throw Object.assign(new Error("read failed"), { code });
        return fs.readFileSync(file, enc);
      };
      const absentRead = actionsCheck(copyApp("absent-read"), () => {}, readWith("ENOENT"));
      if (absentRead !== 0) failures.push(`self-test: a client file the reader reports absent gave ${absentRead} from actionsCheck, not 0 (skipped)`);
      const deniedRead = actionsCheck(copyApp("denied-read"), () => {}, readWith("EACCES"));
      if (deniedRead !== 2) failures.push(`self-test: a client file the reader can't read gave ${deniedRead} from actionsCheck, not 2 (can't check)`);
      // actions-connectors: the connectors with a hole.
      ask("(actions-connectors) on the committed folder", ["actions-connectors", APP], 0, []);
      ask("(actions-connectors) on six actions out", ["actions-connectors", sixDir], 1, ["office365", "office365users"]);
      ask("(actions-connectors) with the ids asked about", ["actions-connectors", sixDir, "office365users", "sharepointonline"], 1, ["office365users"]);
      ask("(actions-connectors) with an id that has no hole", ["actions-connectors", sixDir, "sharepointonline"], 0, []);
      ask("(actions-connectors) with no list", ["actions-connectors", noList], 2, []);
      ask("(actions-connectors) with a client file that is a folder", ["actions-connectors", folderService], 2, []);
      // The two sentences of the second connection.
      ask("(actions-again)", ["actions-again", "office365"], 0, ["Setup connects office365 again, in case your IT admin has allowed the blocked action since. If it asks which connection to use, choose the one you chose before."]);
      ask("(actions-again-failed)", ["actions-again-failed", "office365"], 0, ["Setup couldn't connect office365 again, so that part stays as it was."]);
      const noConnector = run(["actions-again"]);
      if (noConnector.status !== 2) failures.push(`self-test: setup-check.mjs actions-again with no connector gave exit ${noConnector.status}, not 2 (usage)`);
      // Each shell is proven on made-up changes to the real shell, then on the shell itself. `needles(r)` lists what the fixtures edit
      // ([name, text, fewest, most] in the shell's text); `makeCases(r, real, eol)` lists [what, text, wanted problems].
      const proveOnShells = (table, problemsOf, needles, makeCases, what) => {
        for (const [rel, r] of Object.entries(table)) {
          const real = fs.readFileSync(path.join(APP, rel), "utf8");
          const eol = /\r\n/.test(real) ? "\r\n" : "\n";
          const counts = needles(r).map(([name, text, fewest, most]) => [name, real.split(text).length - 1, fewest, most]);
          if (counts.some(([, n, fewest, most]) => n < fewest || n > most)) {
            failures.push(`self-test: ${rel} no longer holds what the ${what} fixtures edit as they expect (${counts.map(([name, n]) => `${n} ${name}`).join(", ")})`);
            continue;
          }
          for (const [which, text, want] of makeCases(r, real, eol)) {
            const got = problemsOf(rel, text).length;
            if (got !== want) failures.push(`self-test: expected ${want} ${what} problem(s) in ${rel} with ${which}, got ${got}: ${problemsOf(rel, text).join(" | ")}`);
          }
          failures.push(...problemsOf(rel, real));
        }
      };
      // The shells' second connection (ticket #334).
      const REPEATS = {
        "scripts/install/install-windows.ps1": { call: 'Invoke-Ms app add data-source --connector "shared_$again" --as action', test: "if ($Update -and $held.Count -gt 0) {", sentence: 'Write-Host "Setup connects x again, in case your IT admin has allowed the blocked action since."', loop: "  while ($true) { break }" },
        "scripts/install/install-windows.mjs": { call: 'ms("app", "add", "data-source", "--connector", `shared_${again}`, "--as", "action")', test: "if (isUpdate && held.length > 0) {", sentence: 'console.log("Setup could not connect x again, so that part stays as it was.");', loop: "  for (;;) { break; }" },
        "scripts/install/install-mac.sh": { call: 'ms_with_retry app add data-source --connector "shared_$again" --as action', test: 'if [ "$UPDATE" = yes ] && [ "${#HELD[@]}" -gt 0 ]; then', sentence: 'printf "in case your IT admin has allowed it\\n"', loop: "  until true; do break; done", stdin: ['done 4<<< "$HOLES"', 'done <<< "$HOLES"'] },
      };
      proveOnShells(
        REPEATS,
        secondConnectionProblems,
        (r) => [["connector calls", r.call, 1, 1], ["tests", r.test, 1, 1]],
        (r, real, eol) => [
          ["the shell as it is", real, 0],
          ["one of the sentences added", `${real}${eol}${r.sentence}${eol}`, 1],
          ["a second call inside the test", real.replace(r.call, `${r.call}${eol}      ${r.call}`), 2],
          ["a call outside the test", `${real}${eol}${r.call}${eol}`, 1],
          ["a loop that could repeat it", real.replace(r.test, `${r.test}${eol}${r.loop}`), 1],
          ["a test that is not for held connectors", real.replace(r.test, r.test.replace(/held/i, "other")), 1],
          ...(r.stdin ? [["the ids read from the setup tool's own standard input", real.replace(...r.stdin), 1]] : []),
        ],
        "second connection",
      );
      // The shells' run of the connector-code check (ticket #336).
      const RUNS = {
        "scripts/install/install-windows.ps1": { run: "$said = @(& node $SetupCheck actions $AppDir)", build: "Write-Step 'Building the app (a few minutes)'", test: "if ($Update -and $held.Count -gt 0) {", sentence: "Write-Host \"Your organization's data policy blocks x\"", guard: "$saidLines.Count -gt 0" },
        "scripts/install/install-windows.mjs": { run: "const actionsStatus = actionsCheck(appDir, (line) => {", build: 'step("Building the app (a few minutes)");', test: "if (isUpdate && held.length > 0) {", sentence: 'console.log("Ask your IT admin to allow it, then update Mordecai.");', guard: "actionsStatus === 1" },
        "scripts/install/install-mac.sh": { run: 'ACTIONS_OUT="$(node "$SETUP_CHECK" actions "$APP_DIR")"', build: 'step "Building the app (a few minutes)"', test: 'if [ "$UPDATE" = yes ] && [ "${#HELD[@]}" -gt 0 ]; then', sentence: 'printf "blocks x: the data policy blocks it\\n"', guard: '[ -n "$ACTIONS_OUT" ]' },
      };
      proveOnShells(
        RUNS,
        actionsRunProblems,
        (r) => [["runs", r.run, 1, 1], ["build lines", r.build, 1, 1], ["tests", r.test, 1, 1], ["guards", r.guard, 1, Infinity]],
        (r, real, eol) => [
          ["the shell as it is", real, 0],
          ["a second run", real.replace(r.run, `${r.run}${eol}${r.run}`), 1],
          ["no run", real.replace(r.run, "// no run"), 1],
          ["the run after the build step line", real.replace(`${r.run}`, "// moved").replace(r.build, `${r.build}${eol}${r.run}`), 1],
          ["the run before the second connection", real.replace(r.run, "// moved").replace(r.test, `${r.run}${eol}${r.test}`), 1],
          ["a sentence of the warning added", `${real}${eol}${r.sentence}${eol}`, 1],
          ["no guard on what it printed", real.split(r.guard).join("false"), 1],
        ],
        "connector-code check",
      );
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  }

  // ---- Twenty-second rule: older Update icons land in the colons, and today's hands off in one line ----
  {
    const colons = ":".repeat(78);
    const icon = [
      "@echo off",
      "rem Downloads the newest Mordecai and publishes it.",
      "goto run",
      ...Array(7).fill(colons),
      ...ICON_LANDING,
      ":run",
      "setlocal",
      'set "RUN=%TEMP%\\mordecai-update-%RANDOM%.cmd"',
      'copy /y "%APPDIR%\\Get-Mordecai.cmd" "%RUN%" >nul',
      "if errorlevel 1 goto missing",
      '(call "%RUN%" & del "%RUN%" 2>nul & exit /b)',
      ":missing",
      "pause",
      "",
    ].join("\r\n");
    const named = (problems, ...words) => problems.length > 0 && words.every((w) => problems.some((p) => p.includes(w)));
    expectProblems("an Update icon whose colons hold every released icon's byte", updateIconProblems(icon, RELEASED_ICON_RESUMES), 0);
    const short = updateIconProblems(icon.replace(`${colons}\r\n`, ""), RELEASED_ICON_RESUMES);
    if (!named(short, "1.13.2 and later", "byte 603", "Add at least")) failures.push(`self-test: an Update icon with one colon line less must fail naming release 1.13.2 and later, byte 603 and the colons to add (got ${JSON.stringify(short)})`);
    const grown = updateIconProblems(icon.replace("goto run", `rem ${"x".repeat(340)}\r\ngoto run`), RELEASED_ICON_RESUMES);
    if (!named(grown, "1.8.0 to 1.13.0", "byte 404", "shorten them by at least")) failures.push(`self-test: an Update icon whose lines above the colons grew past byte 404 must fail naming release 1.8.0 to 1.13.0 and the bytes to cut (got ${JSON.stringify(grown)})`);
    // A batch comment of either kind (rem, ::) after the colons is not a command, as the fifteenth rule reads them.
    expectProblems("an icon with a :: comment after the colons", updateIconProblems(icon.replace(`${ICON_LANDING[0]}\r\n`, `:: an older icon lands here\r\n${ICON_LANDING[0]}\r\n`), RELEASED_ICON_RESUMES), 0);
    expectProblems("a hand-off outside a block (call on a line of its own)", updateIconProblems(icon.replace('(call "%RUN%" & del "%RUN%" 2>nul & exit /b)', 'call "%RUN%"\r\ndel "%RUN%" 2>nul\r\nexit /b'), RELEASED_ICON_RESUMES), 1);
    expectProblems("a hand-off in a block that doesn't end the run", updateIconProblems(icon.replace(" & exit /b)", ")\r\nexit /b"), RELEASED_ICON_RESUMES), 1);
    expectProblems("a cmd /c hand-off on a line of its own", updateIconProblems(icon.replace("if errorlevel 1 goto missing", 'cmd /c "%RUN%"'), RELEASED_ICON_RESUMES), 1);
    expectProblems("an icon that names PowerShell", updateIconProblems(icon.replace(":missing", ":missing\r\npowershell.exe -File x.ps1"), RELEASED_ICON_RESUMES), 1);
    expectProblems("an icon whose colons the icon itself runs into", updateIconProblems(icon.replace("goto run", "echo run"), RELEASED_ICON_RESUMES), 1);
    expectProblems("an icon with no landing after the colons", updateIconProblems(icon.replace(`${ICON_LANDING[0]}\r\n`, ""), RELEASED_ICON_RESUMES), 1);
    expectProblems("colons split in two", updateIconProblems(icon.replace(`${colons}\r\n${colons}\r\n`, `${colons}\r\nrem\r\n${colons}\r\n`), RELEASED_ICON_RESUMES), 1);
    expectProblems("two icon texts the same", iconParityProblems({ ps: icon, node: icon }), 0);
    expectProblems("two icon texts one byte apart", iconParityProblems({ ps: icon, node: icon.replace("pause", "pausE") }), 1);
    const hand = iconHandOff("@echo off\nrem call nothing\ncall \"%RUN%\"\nexit /b\n");
    if (hand?.at !== 43) failures.push(`self-test: iconHandOff must count the CRLF bytes through the call line's end (43, got ${hand?.at})`);

    // Today's icon, as both installers write it.
    const texts = Object.fromEntries(Object.entries(UPDATE_ICON_WRITERS).map(([route, rel]) => [route, updateIconText(readApp(rel) ?? "", route)]));
    failures.push(...iconParityProblems(texts));
    if (texts.ps !== null) failures.push(...updateIconProblems(texts.ps, RELEASED_ICON_RESUMES, `the Update icon ${UPDATE_ICON_WRITERS.ps} writes`));
    const listed = new Set(RELEASED_ICON_RESUMES.map(({ at }) => at));
    for (const { tag, route, at } of releasedIconResumesFromTags()) {
      if (!listed.has(at)) failures.push(`The Update icon: release ${tag}'s (${UPDATE_ICON_WRITERS[route]}) reads on at byte ${at} once its update returns; RELEASED_ICON_RESUMES in tests/lint/installer.mjs doesn't list that byte: add it.`);
    }

    // ---- The getter stop rule (#345): the three lines when the recorded app folder is gone, the same in every getter and both icons ----
    const stop = [
      "Setup stopped: Mordecai isn't in \"%DEST%\" any more.",
      "If you moved that folder, double-click Install-Mordecai in the folder you moved it to.",
      "If you deleted it, double-click Uninstall Mordecai.",
    ];
    const cmdStop = `@echo off\r\n:folder_gone\r\n${stop.map((l) => `echo ${l}`).join("\r\n")}\r\ngoto done\r\n`;
    const macStop = `if [ ! -d "$DEST" ]; then\n${stop.map((l) => `  echo "${l.replace('"%DEST%"', '\\"$DEST\\"')}"`).join("\n")}\n  exit 1\nfi\n`;
    const iconStop = (start) => `:gone\r\n${stop.map((l) => `echo ${l.replace("%DEST%", "%APPDIR%")}`).join("\r\n")}\r\n:missing\r\necho ${start}\r\n`;
    const startStop = 'Setup stopped: couldn\'t start the update from "%APPDIR%". Download Get-Mordecai.cmd again: see INSTALL.md.';
    const stops = { cmd: cmdStop, mac: macStop, ps: iconStop(startStop), node: iconStop(startStop) };
    expectProblems("the getter stop the same in both getters and both icons", getterStopProblems(stops), 0);
    expectProblems("the getter stop one word different in the Mac getter", getterStopProblems({ ...stops, mac: macStop.replace("you moved it to", "you put it in") }), 1);
    expectProblems("the getter stop one word different in one icon", getterStopProblems({ ...stops, node: stops.node.replace("Uninstall Mordecai.", "Uninstall-Mordecai.") }), 1);
    expectProblems("the getter stop missing from the Windows getter", getterStopProblems({ ...stops, cmd: "@echo off\r\n" }), 1);
    expectProblems("the getter stop written twice in one icon", getterStopProblems({ ...stops, ps: `${stops.ps}${stops.ps}` }), 1);
    expectProblems("the icon's one-line stop the same in both icons", iconStartStopProblems({ ps: stops.ps, node: stops.node }), 0);
    expectProblems("the icon's one-line stop one word different", iconStartStopProblems({ ps: stops.ps, node: stops.node.replace("couldn't start the update", "couldn't begin the update") }), 1);
    expectProblems("the icon's one-line stop missing from one icon", iconStartStopProblems({ ps: stops.ps, node: stops.node.replace(/^echo Setup stopped: couldn't.*$/m, "") }), 1);
    // Today's getters and icons.
    failures.push(...getterStopProblems({ [GETTER_STOP_FILES.cmd]: readApp(GETTER_STOP_FILES.cmd), [GETTER_STOP_FILES.mac]: readApp(GETTER_STOP_FILES.mac), [`the Update icon in ${UPDATE_ICON_WRITERS.ps}`]: texts.ps, [`the Update icon in ${UPDATE_ICON_WRITERS.node}`]: texts.node }));
    failures.push(...iconStartStopProblems({ [UPDATE_ICON_WRITERS.ps]: texts.ps, [UPDATE_ICON_WRITERS.node]: texts.node }));

    // ---- The uninstallers' "What stays" sentence (#351): the same words in both uninstallers ----
    const stays = "Mordecai also stays published in Microsoft 365, so the people you shared it with can still open it. If you install Mordecai again later, setup offers to update it, or publishes a new copy instead.";
    const cmdStays = `rem Mordecai also stays published in Microsoft 365 (a remark, not said)\r\nset "L=${stays}" & call :say\r\n`;
    const macStays = `# Mordecai also stays published in Microsoft 365 (a remark)\nsay "${stays}"\n`;
    expectProblems("the What stays sentence the same in both uninstallers", staysSentenceProblems({ cmd: cmdStays, mac: macStays }), 0);
    expectProblems("the What stays sentence of the Mac uninstaller still the old one", staysSentenceProblems({ cmd: cmdStays, mac: macStays.replace("If you install Mordecai again later, setup offers to update it, or publishes a new copy instead.", "But this computer can't update it any more: installing Mordecai again later publishes a new copy instead.") }), 1);
    expectProblems("the What stays sentence missing from the Mac uninstaller", staysSentenceProblems({ cmd: cmdStays, mac: "say \"Mordecai is uninstalled.\"\n" }), 1);
    expectProblems("the What stays sentence said twice in the Windows uninstaller", staysSentenceProblems({ cmd: `${cmdStays}${cmdStays}`, mac: macStays }), 1);
    failures.push(...staysSentenceProblems(Object.fromEntries(Object.values(STAYS_FILES).map((rel) => [rel, readApp(rel)]))));
  }

  // ---- Sixteenth rule: the guide does not send people to Documents, Desktop or OneDrive to unzip ----
  {
    const guideText = readGuide().text;
    const wording = (what, text, count) => expectProblems(what, guideFolderProblems(readGuide(text)), count);
    const stepTwo = "2. Unzip it where you want Mordecai to live, such as your Documents folder. That makes a folder named for the version.";
    wording("the easy way's step 2 saying such as your Documents folder", `${guideText}\n${stepTwo}\n`, 1);
    wording("the manual example going into ~/Documents", `${guideText}\n   cd ~/Documents/Mordecai-1.13.0\n`, 1);
    wording("the manual example going into $HOME\\Desktop", `${guideText}\n   cd $HOME\\Desktop\\Mordecai-1.13.0\n`, 1);
    wording("such as OneDrive", `${guideText}\nUnzip it somewhere such as OneDrive.\n`, 1);
    wording("a line that names Documents only as the reason", `${guideText}\nNot Documents: it is often kept in OneDrive.\n`, 0);
    wording("a cd into the user folder", `${guideText}\n   cd ~/Mordecai-1.13.0\n`, 0);
    failures.push(...guideFolderProblems(readGuide(guideText)));
    // The reader and its row helper, proven on a small guide (every later check of INSTALL.md reads through them).
    const sample = readGuide([
      "# Guide", "", "**Where it lives.** It stays on the disk.", "", "## If something goes wrong", "",
      "| What you see | What to do |", "|---|---|",
      '| "Mordecai isn\'t unzipped yet" on Windows | Extract it. |',
      "| `ms` isn't found | Open a new terminal; a pipe \\| or `a|b` in a cell stays in it. |",
      "| Two causes | Holds alpha and beta. |", "| Only alpha | alpha again. |",
      "", "## Next", "", "| Not | a troubleshooting row |",
    ].join("\n"));
    expectProblems("the reader's rows (a table in another section is not read)", sample.rows.length === 4 ? [] : [sample.rows.length], 0);
    // Items: each list item with its continuation lines, and each table row, with its own line (not its block's first line).
    const itemsGuide = readGuide(["# Guide", "", "- first item", "  continued", "- second item", "", "| a | b |", "|---|---|", "| c | d |"].join("\n"));
    expectProblems("the reader's items, each with its own line", itemsGuide.items.map((i) => `${i.line}:${i.text.replace(/\n/g, "/")}`).join(" ") === "1:# Guide 3:- first item/  continued 5:- second item 7:| a | b | 8:|---|---| 9:| c | d |" ? [] : [JSON.stringify(itemsGuide.items)], 0);
    expectProblems("the reader's first cell and whole row", sample.rows[1].first === "`ms` isn't found" && sample.rows[1].whole.includes("a|b") ? [] : [sample.rows[1]], 0);
    expectProblems("the reader's blocks", sample.blocks.some((b) => b.text === "**Where it lives.** It stays on the disk." && b.line === 3) ? [] : ["no block"], 0);
    expectProblems("a row that opens with the words, past its quote", findGuideRow(sample, { opens: "Mordecai isn't unzipped yet" }), 1);
    expectProblems("a row that opens with other words", findGuideRow(sample, { opens: "isn't unzipped" }), 0);
    expectProblems("a row that contains the phrase", findGuideRow(sample, { contains: "Extract it" }), 1);
    expectProblems("a heading constant that starts a paragraph (bold lead)", findGuideRow(sample, { paragraphStart: "Where it lives." }), 1);
    expectProblems("a heading constant that is only inside a paragraph", findGuideRow(sample, { paragraphStart: "It stays" }), 0);
  }

  // ---- The Smart App Control wording rule: every "Run anyway" sentence has the way on beside it ----
  {
    const one = '**Windows:** download [Get-Mordecai.cmd](https://example.test/Get-Mordecai.cmd) and double-click it. If Windows says "Windows protected your PC", click **More info**, then **Run anyway**.';
    const sacOne = 'If Windows instead says "Smart App Control blocked a file that may be unsafe" and shows no **Run anyway** button, right-click the file, choose **Properties**, tick **Unblock**, click **OK**, and double-click it again. Leave Smart App Control as it is.';
    const zipItem = '   - **Windows:** `Install-Mordecai.cmd`. If Windows says "Windows protected your PC", click **More info**, then **Run anyway**.';
    const sacZip = ' If Windows instead says "Smart App Control blocked a file that may be unsafe" and shows no **Run anyway** button: right-click **Mordecai.zip**, choose **Properties**, tick **Unblock**, click **OK**, then **Extract All** again.';
    const macItem = "   - **Mac:** `Install-Mordecai.command`. Open **Terminal**.";
    const uninstall = '- **Windows:** double-click **Uninstall Mordecai**. No icon? Download [Uninstall-Mordecai.cmd](https://example.test/Uninstall-Mordecai.cmd) and double-click it.';
    const sacUninstall = ' If Windows says "Smart App Control blocked a file that may be unsafe", unblock the file first: right-click it, choose **Properties**, tick **Unblock**, click **OK**.';
    const row = '| "Smart App Control blocked a file that may be unsafe", with no **Run anyway** button | Yours. A downloaded .cmd file (Get-Mordecai.cmd, Install-Mordecai.cmd or Uninstall-Mordecai.cmd) is blocked. Tick **Unblock** in **Properties**; for the ZIP way unblock **Mordecai.zip** before you unzip it. |';
    const guideOf = (parts) => parts.join("\n");
    const sample = (over = {}) => readGuide(guideOf([
      "# Guide", "", "## The quickest way", "", over.one ?? one + " " + sacOne, "",
      "## The easy way", "", "3. In that folder, double-click the installer:", over.zip ?? zipItem + sacZip, macItem, "",
      "## Uninstalling", "", over.uninstall ?? uninstall + sacUninstall, "- **Mac:** double-click **Uninstall Mordecai**.", "",
      "What stays:", "", "- **Your data.** The *Team Strengths Tracker* folder in your OneDrive isn't touched.", "",
      "## If something goes wrong", "", "| What you see | What to do |", "|---|---|", "| `ms` isn't found | Open a new terminal. |",
      over.row ?? row, "",
    ]));
    expectProblems("a guide with the way on at every Run anyway sentence, the uninstall link and the row", guideSmartAppControlProblems(sample()), 0);
    expectProblems("the one-file way's Run anyway with no Smart App Control sentence", guideSmartAppControlProblems(sample({ one })), 1);
    expectProblems("the ZIP way's Run anyway with no Smart App Control sentence", guideSmartAppControlProblems(sample({ zip: zipItem })), 1);
    expectProblems("a Smart App Control sentence with no Unblock in it", guideSmartAppControlProblems(sample({ one: one + " " + sacOne.replace("tick **Unblock**, ", "") })), 1);
    expectProblems("the Smart App Control sentence in the next block, not beside the Run anyway one", guideSmartAppControlProblems(sample({ one: one + "\n\n" + sacOne })), 1);
    expectProblems("the ZIP way's Smart App Control sentence in the Mac item, not the Windows one", guideSmartAppControlProblems(sample({ zip: zipItem + "\n" + macItem + sacZip })), 1);
    expectProblems("the uninstall link with no Smart App Control sentence", guideSmartAppControlProblems(sample({ uninstall })), 1);
    expectProblems("no list item holds the uninstall link", guideSmartAppControlProblems(sample({ uninstall: "- **Windows:** double-click **Uninstall Mordecai**." })), 1);
    expectProblems("no row starting with the dialog title", guideSmartAppControlProblems(sample({ row: "| Something else | Yours. |" })), 1);
    expectProblems("a row that doesn't name Mordecai.zip", guideSmartAppControlProblems(sample({ row: row.replaceAll("Mordecai.zip", "the zip") })), 1);
    expectProblems("a row that doesn't name Unblock (it holds Run anyway too, so it fails both checks)", guideSmartAppControlProblems(sample({ row: row.replaceAll("Unblock", "the box") })), 2);
    expectProblems("a sentence advising to turn Smart App Control off", guideSmartAppControlProblems(sample({ one: one + " " + sacOne + " Or turn Smart App Control off." })), 1);
    expectProblems("a sentence advising to disable Smart App Control, wrapped over two lines", guideSmartAppControlProblems(sample({ one: one + " " + sacOne + " You can disable\nSmart App Control." })), 1);
    expectProblems("a sentence that says to leave Smart App Control as it is", guideSmartAppControlProblems(sample({ one: one + " " + sacOne + " Leave Smart App Control as it is." })), 0);
    failures.push(...guideSmartAppControlProblems(readGuide()));
  }

  // ---- The registration and sign-in stops' guide rows, and items 1 and 3 (#296) ----
  {
    const real = readGuide().text;
    const keys = MS_STOP_KEYS();
    const [firstKey] = keys[0];
    const [secondKey] = keys[1];
    expectProblems("the guide's registration and sign-in rows as they are", msStopGuideProblems(readGuide(real)), 0);
    expectProblems("there is a key for each of the ten stops (the time limit's, #355, among them) and the two account sentences (#359)", keys.length === 12 ? [] : ["not twelve"], 0);
    for (const [key, name] of keys) expectProblems(`a guide that drops ${name}'s row while the other rows stay`, msStopGuideProblems(readGuide(real.replace(key, "something else"))), 1);
    expectProblems("two stops' keys in one row", msStopGuideProblems(readGuide(real.replace(firstKey, "unrelated").replace(`"... ${secondKey}`, `"... ${firstKey}" or "... ${secondKey}`))), 2);
    expectProblems("a row that says no one's move", msStopGuideProblems(readGuide(real.replace(/\| ("\.\.\. )?(Yours|Your IT admin's)/, "| Ask someone"))), 1);
    expectProblems("a row that says team", msStopGuideProblems(readGuide(real.replace("Your IT admin's. Microsoft refused the registration and gave", "Your IT admin's. The team's Microsoft refused the registration and gave"))), 1);
    failures.push(...msStopGuideProblems(readGuide()));
    expectProblems("the guide's items 1 and 3 as they are", msGuideItemProblems(readGuide(real)), 0);
    expectProblems("item 1 that leads with turning it on", msGuideItemProblems(readGuide(real.replace("1. **Copilot Managed Runtime is available to your organization", "1. **Copilot Managed Runtime is turned on for your organization"))), 2);
    expectProblems("item 1 without the setting's name", msGuideItemProblems(readGuide(real.replace(/Allow app creation\s+with the Copilot Managed Runtime command line interface \(CLI\)/, "the creation setting"))), 1);
    expectProblems("item 3 without routing", msGuideItemProblems(readGuide(real.replace("environment routing to match you", "something to match you"))), 1);
    expectProblems("a sentence that tells IT to turn it on", msGuideItemProblems(readGuide(real.replace("Mordecai runs on Microsoft's", "Ask IT to turn on Copilot Managed Runtime. Mordecai runs on Microsoft's"))), 1);
    failures.push(...msGuideItemProblems(readGuide()));
  }

  // ---- The npm stops' guide rows (#331) ----
  {
    const real = readGuide().text;
    expectProblems("the guide's npm rows as they are", npmGuideProblems(readGuide(real)), 0);
    expectProblems("no row for the sign-in stop", npmGuideProblems(readGuide(real.replace(NPM_PHRASES["sign-in"], "refused the login"))), 1);
    expectProblems("no row for the files stop", npmGuideProblems(readGuide(real.replace(NPM_PHRASES.files, "holding a thing"))), 1);
    expectProblems("no row for the Mac's files stop", npmGuideProblems(readGuide(real.replace(NPM_MAC_PHRASES.files, "wouldn't let a thing change"))), 1);
    expectProblems("no row for the Mac's root-owned cache stop", npmGuideProblems(readGuide(real.replace(NPM_MAC_PHRASES["cache-owner"], "belongs to someone"))), 1);
    expectProblems("the cache row that says no one's move", npmGuideProblems(readGuide(real.replace("Your IT admin's. An earlier `sudo npm`", "An earlier `sudo npm`"))), 1);
    expectProblems("the Windows files row, which no longer holds the Mac's phrase, is not the Mac's row", npmGuideProblems(readGuide(real.replace(`"... ${NPM_MAC_PHRASES.files}" (on a Mac)`, `"... a program on this computer is ${NPM_PHRASES.files}"`))), 2);
    expectProblems("no row for the public package source's refusal", npmGuideProblems(readGuide(real.replace(NPM_PHRASES["public-refused"], "turned this computer away"))), 1);
    expectProblems("a sign-in row that says no one's move", npmGuideProblems(readGuide(real.replace("Your IT admin's. The package source wants a sign-in", "The package source wants a sign-in"))), 1);
    expectProblems("two rows for the disk stop", npmGuideProblems(readGuide(real.replace(`| "... this computer's ${NPM_PHRASES.disk}"`, `| "... this computer's ${NPM_PHRASES.disk}" | x |\n| "... this computer's ${NPM_PHRASES.disk}"`))), 1);
    failures.push(...npmGuideProblems(readGuide()));
  }

  // ---- The proxy guide check (#377, #378) ----
  {
    const real = readGuide().text;
    expectProblems("the guide as it is", proxyGuideProblems(readGuide(real)), 0);
    expectProblems("a paragraph without one clause", proxyGuideProblems(readGuide(real.replace(PROXY_GUIDE_CLAUSES[0], "connects"))), 1);
    expectProblems("a paragraph wrapped over lines still holds its clauses", proxyGuideProblems(readGuide(real.replace("Nothing is saved and no setting changes", "Nothing is saved\nand no setting changes"))), 0);
    expectProblems("no proxy paragraph", proxyGuideProblems(readGuide(real.replace(`**${PROXY_GUIDE_HEAD}**`, "**For IT.**"))), 1);
    expectProblems("a paragraph that says team", proxyGuideProblems(readGuide(real.replace("the Manager's account", "the team's account"))), 2);
    expectProblems("no row for the script sentence", proxyGuideProblems(readGuide(real.replace(`"... ${PROXY_GUIDE_ROWS[1]}`, `"... A proxy script`))), 1);
    expectProblems("two rows for the proxy sentence", proxyGuideProblems(readGuide(real.replace(`| "... ${PROXY_GUIDE_ROWS[0]}`, `| "... ${PROXY_GUIDE_ROWS[0]}" | Your IT admin's. |\n| "... ${PROXY_GUIDE_ROWS[0]}`))), 1);
    expectProblems("no row for the getter's connection stop", proxyGuideProblems(readGuide(real.replace(GETTER_GUIDE_ROWS[2], `${GETTER_GUIDE_STOP}Check your network"`))), 1);
    expectProblems("two rows for the getter's proxy stop", proxyGuideProblems(readGuide(real.replace(`| ${GETTER_GUIDE_ROWS[0]}`, `| ${GETTER_GUIDE_ROWS[0]} | Your IT admin's. |\n| ${GETTER_GUIDE_ROWS[0]}`))), 1);
    expectProblems("a getter row that says no one's move", proxyGuideProblems(readGuide(real.replace("Your IT admin's. Get-Mordecai.cmd (or the **Update Mordecai** icon) couldn't connect to GitHub directly, and", "Get-Mordecai.cmd (or the **Update Mordecai** icon) couldn't connect to GitHub directly, and"))), 1);
    expectProblems("no row for the Mac Update icon's script stop", proxyGuideProblems(readGuide(real.replace(MAC_ICON_GUIDE_ROWS[1], `${MAC_ICON_GUIDE_STOP}A proxy script"`))), 1);
    expectProblems("a Mac Update icon row that says no one's move", proxyGuideProblems(readGuide(real.replace(`${MAC_ICON_GUIDE_ROWS[0]} | Your IT admin's.`, `${MAC_ICON_GUIDE_ROWS[0]} | Ask someone.`))), 1);
    failures.push(...proxyGuideProblems(readGuide()));
    // The Mac's Terminal-line row (#379).
    const row = real.split("\n").find((line) => line.includes(TERMINAL_LINE_ROW)) ?? "";
    expectProblems("the Terminal line's row as it is", terminalLineGuideProblems(readGuide(real)), 0);
    expectProblems("no Terminal line row", terminalLineGuideProblems(readGuide(real.replace(TERMINAL_LINE_ROW, "On a Mac: something else"))), 1);
    expectProblems("two Terminal line rows", terminalLineGuideProblems(readGuide(real.replace(row, `${row}\n${row}`))), 1);
    expectProblems("an update half that copies the steps", terminalLineGuideProblems(readGuide(real.replace(row, row.replace(TERMINAL_LINE_HALVES[2], "download the newest Mordecai.zip, unzip it, copy everything into your app folder except ms.config.json")))), 2);
    expectProblems("a row without Install-Mordecai.command", terminalLineGuideProblems(readGuide(real.replace(row, row.replaceAll(TERMINAL_LINE_HALVES[1], "the installer")))), 1);
    expectProblems("a row without the proxy clause", terminalLineGuideProblems(readGuide(real.replace(row, row.replace(MAC_STOP_CLAUSES[1], "may need something")))), 1);
    expectProblems("a row without the stop's blocking clause", terminalLineGuideProblems(readGuide(real.replace(row, row.replace(MAC_STOP_CLAUSES[0], "may be in the way")))), 1);
    expectProblems("a row that doesn't say whose move it is", terminalLineGuideProblems(readGuide(real.replace(row, row.replace("Yours first", "Check")))), 1);
    expectProblems("a row that opens with today's words only (a curl: line)", terminalLineGuideProblems(readGuide(real.replace(TERMINAL_LINE_ROW, "On a Mac: the Terminal line stops with a `curl:` line"))), 1);
    expectProblems("the row's words are the generator's stop", [TERMINAL_LINE_ROW].filter((w) => !w.includes(MAC_STOP_LEADS.install)), 0);
    expectProblems("a row without the hosts sentence", terminalLineGuideProblems(readGuide(real.replace(row, row.replace(MAC_HOSTS_SENTENCE, "")))), 1);
    expectProblems("a row without the second-address update sentence", terminalLineGuideProblems(readGuide(real.replace(row, row.replace(MAC_SECOND_UPDATE_SENTENCE, "")))), 1);
    expectProblems("a row that says the host count went down", terminalLineGuideProblems(readGuide(real.replace(row, row.replace(MAC_HOSTS_SENTENCE, `${MAC_HOSTS_SENTENCE} That is one fewer host.`)))), 1);
    expectProblems("a row that says team", terminalLineGuideProblems(readGuide(real.replace(row, row.replace("|", "| team")))), 1);
    failures.push(...terminalLineGuideProblems(readGuide()));
    // The Mac's pasted lines (#315): each published copy equals the generator, and each rule is red on a fixture of today's text.
    {
      const guideReal = readGuide().text;
      const install = macLine({ repo: MAC_LINE_REPO, kind: "install" });
      const gestalt = macLine({ repo: MAC_LINE_REPO, kind: "gestalt" });
      const uninstall = macLine({ repo: MAC_LINE_REPO, kind: "uninstall" });
      const addr = (file) => `https://raw.githubusercontent.com/${MAC_LINE_REPO}/main/scripts/install/${file}`;
      const todays = (file, gest = "") => `${gest}/bin/bash -c "$(curl -fsSL ${addr(file)})"`;
      const sameLine = (rel) => fs.readFileSync(path.join(APP, rel), "utf8");
      // The line the ticket quotes as the product's published text, exactly.
      expectProblems("the generator's install line is the line the ticket quotes", [install].filter((l) => l !== `for u in ${addr("get-mordecai.sh")} https://github.com/${MAC_LINE_REPO}/releases/download/installer/get-mordecai.sh; do s="$(curl -fsSL "$u")" || s=""; case "$s" in '#!'*) break;; esac; done; case "$s" in '#!'*) /bin/bash -c "$s";; *) echo "Setup stopped: couldn't download Mordecai's setup program. Check that this Mac is online and try again. If it is, your company network may be blocking GitHub, or this Mac may need a proxy: ask your IT admin (the curl line above, if there is one, names the address). Or download Mordecai.zip in your browser from https://github.com/${MAC_LINE_REPO}/releases/latest/download/Mordecai.zip and do what INSTALL.md says for this message (under If something goes wrong)."; (exit 1);; esac`), 0);
      expectProblems("the generator's Gestalt line writes MORDECAI_GESTALT=1 before bash", [gestalt].filter((l) => l !== install.replace('/bin/bash -c "$s";;', 'MORDECAI_GESTALT=1 /bin/bash -c "$s";;')), 0);
      expectProblems("the generator's uninstall line has its own stop", [uninstall].filter((l) => !l.includes("Uninstall stopped: couldn't download Mordecai's uninstaller, so nothing was removed. Check that this Mac is online and try again. If it is, your company network may be blocking GitHub, or this Mac may need a proxy: ask your IT admin (the curl line above, if there is one, names the address).\"; (exit 1);;")), 0);
      expectProblems("the generator's lines pass their own shape rules", macLineShapeProblems(), 0);
      expectProblems("the generator refuses a repository or a kind it doesn't know", [["x", "install"], ["a/b", "sideways"]].filter(([repo, kind]) => { try { macLine({ repo, kind }); return true; } catch { return false; } }), 0);
      // The "!" rule.
      expectProblems("a ! inside single quotes ('#!')", ["echo '#!'"].filter((l) => bangOutsideSingleQuotes(l) >= 0), 0);
      expectProblems("a ! in double quotes", ['echo "Setup stopped!"'].filter((l) => bangOutsideSingleQuotes(l) < 0), 0);
      expectProblems("a ! bare", ["echo hi!"].filter((l) => bangOutsideSingleQuotes(l) < 0), 0);
      expectProblems("a ' inside double quotes doesn't start a quote", ['echo "couldn\'t" !'].filter((l) => bangOutsideSingleQuotes(l) < 0), 0);
      // Each place, as it is, and then today's form in each.
      expectProblems("the guide's three lines, as they are", macLineGuideProblems(readGuide()), 0);
      expectProblems("the README's line, as it is", macLinePlaceProblems({ rel: "README.md", text: sameLine("README.md"), kinds: ["install"] }), 0);
      expectProblems("the getter's header, as it is", macLinePlaceProblems({ rel: "get-mordecai.sh", text: sameLine("scripts/install/get-mordecai.sh"), kinds: ["install"] }), 0);
      expectProblems("the uninstaller's header, as it is", macLinePlaceProblems({ rel: "uninstall-mac.sh", text: sameLine("scripts/install/uninstall-mac.sh"), kinds: ["uninstall"] }), 0);
      expectProblems("the workflow, as it is", macLineWorkflowProblems(sameLine(MAC_LINE_WORKFLOW)), 0);
      expectProblems("the guide's install line in today's form", macLineGuideProblems(readGuide(guideReal.replace(install, todays("get-mordecai.sh")))), 3);
      expectProblems("the guide's Gestalt line in today's form", macLineGuideProblems(readGuide(guideReal.replace(gestalt, todays("get-mordecai.sh", "MORDECAI_GESTALT=1 ")))), 2);
      expectProblems("the guide's uninstall line in today's form", macLineGuideProblems(readGuide(guideReal.replace(uninstall, todays("uninstall-mac.sh")))), 2);
      expectProblems("the guide's install line changed by one word", macLineGuideProblems(readGuide(guideReal.replace("Check that this Mac is online", "Check that this computer is online"))), 3);
      expectProblems("the README's line in today's form", macLinePlaceProblems({ rel: "README.md", text: sameLine("README.md").replace(install, todays("get-mordecai.sh")), kinds: ["install"] }), 2);
      expectProblems("the README with no line", macLinePlaceProblems({ rel: "README.md", text: "Nothing.", kinds: ["install"] }), 1);
      expectProblems("the getter's header in today's form", macLinePlaceProblems({ rel: "get-mordecai.sh", text: sameLine("scripts/install/get-mordecai.sh").replace(install, todays("get-mordecai.sh")), kinds: ["install"] }), 2);
      expectProblems("the uninstaller's header in today's form", macLinePlaceProblems({ rel: "uninstall-mac.sh", text: sameLine("scripts/install/uninstall-mac.sh").replace(uninstall, todays("uninstall-mac.sh")), kinds: ["uninstall"] }), 2);
      expectProblems("the guide's install line twice", macLineGuideProblems(readGuide(guideReal.replace(install, `${install}\n${install}`))), 1);
      expectProblems("the guide's install line without words before it that name its stop", macLineGuideProblems(readGuide(guideReal.replace(/it stops with "Setup stopped: couldn't download\s+Mordecai's setup program" and/, "it stops and"))), 1);
      expectProblems("the guide's uninstall line without words before it that name its stop", macLineGuideProblems(readGuide(guideReal.replace(/it stops with "Uninstall\s+stopped: couldn't download Mordecai's uninstaller" and/, "it stops and"))), 1);
      expectProblems("the guide's Gestalt line without words before it that name its stop", macLineGuideProblems(readGuide(guideReal.replace(/it stops with the same "Setup stopped: couldn't\s+download Mordecai's setup program" words/, "it stops"))), 1);
      // The release workflow.
      const workflow = sameLine(MAC_LINE_WORKFLOW);
      const oldNotes = `printf -- '- **Mac:** paste this into Terminal and press Return:\\n  \`/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/%s/main/scripts/install/get-mordecai.sh)"\`\\n' \\\n              "$GITHUB_REPOSITORY"`;
      const callPrinted = /MAC_LINE="\$\(node scripts\/install\/setup-check\.mjs mac-line "\$GITHUB_REPOSITORY" install\)" \|\| \{[^}\n]*\}\n\s*printf -- '- \*\*Mac:\*\*[^\n]*"\$MAC_LINE"/.exec(workflow)?.[0];
      expectProblems("the workflow's notes line in today's form (a curl copy and no call)", macLineWorkflowProblems(callPrinted ? workflow.replace(callPrinted, oldNotes) : workflow), 2);
      expectProblems("the workflow's line printed inside the printf format", macLineWorkflowProblems(callPrinted ? workflow.replace(callPrinted, "printf \"- **Mac:** paste this into Terminal and press Return:\\n  `$(node scripts/install/setup-check.mjs mac-line \"$GITHUB_REPOSITORY\" install)`\\n\"") : workflow), 1);
      expectProblems("the workflow's line made with no stop on failure", macLineWorkflowProblems(workflow.replace(/ \|\| \{ echo "::error::mac-line failed"; exit 1; \}/, "")), 1);
      expectProblems("the workflow's call for another kind", macLineWorkflowProblems(workflow.replace('mac-line "$GITHUB_REPOSITORY" install', 'mac-line "$GITHUB_REPOSITORY" gestalt')), 1);
      expectProblems("the workflow's notes with another repository than the one the line is made for", macLineWorkflowProblems(workflow, () => `- **Mac:** paste this into Terminal and press Return:\n  \`${macLine({ repo: "other/repo", kind: "install" })}\`\n`), 1);
      expectProblems("the workflow's notes that print no Mac line", macLineWorkflowProblems(workflow, () => "- **Windows:** nothing\n"), 1);
      expectProblems("the workflow's notes line rendered (bash) for a made-up repository", macLineWorkflowProblems(workflow, renderReleaseNotes), 0);
      // The second address (#316): the shape, the guide, and the installer release's workflow, each red on #315's one-address text.
      const oneAddressOf = ({ repo, kind }) => {
        return macLine({ repo, kind }).replace(/^for u in (\S+) \S+; do s="\$\(curl -fsSL "\$u"\)" \|\| s=""; case "\$s" in '#!'\*\) break;; esac; done; /, `s="$(curl -fsSL $1)" || s=""; `);
      };
      expectProblems("the one-address line fixture is #315's text (the fixture holds)", [oneAddressOf({ repo: MAC_LINE_REPO, kind: "install" })].filter((l) => !l.startsWith(`s="$(curl -fsSL ${addr("get-mordecai.sh")})" || s=""; case "$s" in`)), 0);
      expectProblems("the one-address form of each line against the shape rules", macLineShapeProblems(MAC_LINE_REPO, oneAddressOf), 6);
      expectProblems("the guide's install line with one address only", macLineGuideProblems(readGuide(guideReal.replace(install, oneAddressOf({ repo: MAC_LINE_REPO, kind: "install" })))), 3);
      expectProblems("the README's line with one address only", macLinePlaceProblems({ rel: "README.md", text: sameLine("README.md").replace(install, oneAddressOf({ repo: MAC_LINE_REPO, kind: "install" })), kinds: ["install"] }), 2);
      expectProblems("the second address is the release download of the same file", [install, uninstall].filter((l, n) => !l.includes(` https://github.com/${MAC_LINE_REPO}/releases/download/installer/${["get-mordecai.sh", "uninstall-mac.sh"][n]}; do `)), 0);
      const installerYml = sameLine(INSTALLER_WORKFLOW);
      const notesOf = /NOTES="[^"]*"/.exec(installerYml)?.[0] ?? "";
      expectProblems("the installer workflow, as it is", installerWorkflowProblems(installerYml), 0);
      expectProblems("the installer workflow in today's form (Windows files only)", installerWorkflowProblems(installerYml
        .replace(/paths: \[[^\]]*\]/, "paths: [Get-Mordecai.cmd, Uninstall-Mordecai.cmd, .github/workflows/installer.yml]")
        .replace(/gh release upload installer [^\n]*/, "gh release upload installer Get-Mordecai.cmd Uninstall-Mordecai.cmd --clobber")
        .replace(notesOf, 'NOTES="Windows: download Get-Mordecai.cmd and double-click it to install or update Mordecai. Mac and the full guide: see INSTALL.md."')), 6);
      expectProblems("the path filter without the getter", installerWorkflowProblems(installerYml.replace(/(paths: \[[^\]]*?)scripts\/install\/get-mordecai\.sh,?\s*/, "$1")), 1);
      expectProblems("the path filter without the uninstaller", installerWorkflowProblems(installerYml.replace(/(paths: \[[^\]]*?),?\s*scripts\/install\/uninstall-mac\.sh/, "$1")), 1);
      expectProblems("the upload line without the uninstaller", installerWorkflowProblems(installerYml.replace(/(gh release upload installer [^\n]*?)\s*scripts\/install\/uninstall-mac\.sh/, "$1")), 1);
      expectProblems("the upload line without the getter", installerWorkflowProblems(installerYml.replace(/(gh release upload installer [^\n]*?) scripts\/install\/get-mordecai\.sh/, "$1")), 1);
      expectProblems("the release notes without the getter's name", installerWorkflowProblems(installerYml.replace(notesOf, notesOf.replaceAll("get-mordecai.sh", "the getter"))), 1);
      expectProblems("a workflow with no path filter or upload line", installerWorkflowProblems("name: x\n"), 6);
      failures.push(...macLineProblems());
    }
  }

  // ---- The sign-in's other guide words (#360): the routes' shared words, Step 2's tab clause, the IT note, what stays ----
  {
    const real = readGuide().text;
    const routes = readSignInRoutes();
    const step2 = real.slice(real.indexOf("## Step 2: Sign in"), real.indexOf("## Step 3"));
    const stays = real.slice(real.indexOf("What stays:"), real.indexOf(`## ${GUIDE_TROUBLE}`));
    // A clause as the guide may wrap it: any run of spaces, line breaks and indentation between its words.
    const loose = (clause) => new RegExp(clause.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+"), "g");
    expectProblems("the guide and the three routes as they are", signInGuideProblems(readGuide(real), routes), 0);
    expectProblems("Step 2 without the tab clause", signInGuideProblems(readGuide(real.replace(step2, step2.replace(loose(SIGN_IN_TAB_CLAUSE), "come back here"))), routes), 1);
    expectProblems("the tab clause wrapped over two lines in Step 2 still counts", signInGuideProblems(readGuide(real.replace(step2, step2.replace(loose(SIGN_IN_TAB_CLAUSE), SIGN_IN_TAB_CLAUSE.replace("browser tab", "browser\n  tab")))), routes), 0);
    expectProblems("the tab clause only outside Step 2", signInGuideProblems(readGuide(real.replace(step2, step2.replace(loose(SIGN_IN_TAB_CLAUSE), "come back here")).replace("## Step 2: Sign in", `Also ${SIGN_IN_TAB_CLAUSE}.\n\n## Step 2: Sign in`)), routes), 1);
    expectProblems("an IT paragraph without the Edge clause", signInGuideProblems(readGuide(real.replace(loose(SIGN_IN_GUIDE_CLAUSES[3]), "a browser")), routes), 1);
    expectProblems("no IT sign-in paragraph", signInGuideProblems(readGuide(real.replace(`**${SIGN_IN_GUIDE_HEAD}**`, "**For IT.**")), routes), 1);
    expectProblems("What stays without the sign-in item", signInGuideProblems(readGuide(real.replace(stays, stays.replace(loose('"Use a different account"'), "another way"))), routes), 1);
    expectProblems("a route whose words before the browser lose the tab clause", signInGuideProblems(readGuide(real), { ...routes, "scripts/install/install-windows.mjs": routes["scripts/install/install-windows.mjs"].replace(SIGN_IN_TAB_CLAUSE, "wait") }), 1);
    expectProblems("the Mac's words, quotes written \\\", match", signInGuideProblems(readGuide(real), { "scripts/install/install-mac.sh": `info "${SIGN_IN_NEXT_WORDS.replaceAll('"', '\\"')}"` }), 0);
    failures.push(...signInGuideProblems(readGuide()));
  }

  // ---- The AppLocker start-places rule: the guide's IT paragraph names every place the installers start something from ----
  {
    const get = '@echo off\nset "COPY=%TEMP%\\mordecai-get-%RANDOM%.cmd"\ncopy /y "%~f0" "%COPY%"\nset "TOOLS=%LOCALAPPDATA%\\MordecaiSetup"\nset "DEST=%USERPROFILE%\\Mordecai"\nset "WORK=%TEMP%\\mordecai-%RANDOM%%RANDOM%"\n';
    const win = 'set "PATH=%PATH%;%LOCALAPPDATA%\\Programs\\Git\\cmd"\nrem %PROGRAMDATA% in a comment names nothing\n';
    const icons = 'const desktop = path.join(env.USERPROFILE || "", "Desktop");\nconst oneDrive = "%OneDrive%\\\\Desktop";\nconst programs = path.join(env.APPDATA || "", "Microsoft", "Windows", "Start Menu", "Programs");\n';
    const uninstall = '@echo off\ncd /d "%TEMP%"\nfor %%h in ("%USERPROFILE%" "%LOCALAPPDATA%" "%APPDATA%" "%TEMP%") do echo %%h\n';
    const installers = (over = {}) => ({
      "Get-Mordecai.cmd": get, "scripts/install/install-windows.cmd": win, "scripts/install/install-windows.mjs": icons, "Uninstall-Mordecai.cmd": uninstall, ...over,
    });
    const paragraph = (without = []) => {
      const words = START_PLACES.filter((p) => p.kind === "start").flatMap((p) => p.guide).filter((w) => !without.includes(w));
      return `**${APPLOCKER_HEAD}.** With AppLocker script rules enforced, a Manager's double-click stops.\n1. ${words.join("\n2. ")}`;
    };
    const row = `| ${APPLOCKER_ROW} | Your IT admin's. Give them the list under "${APPLOCKER_HEAD}" in The easy way. |`;
    const guideOf = (over = {}) => readGuide(["# Guide", "", "## The easy way", "", over.paragraph ?? paragraph(), "", "## If something goes wrong", "", "| What you see | What to do |", "|---|---|", over.row ?? row, ""].join("\n"));
    const problemsOf = ({ files = installers(), guide = guideOf(), places } = {}) => appLockerPlaceProblems({ files, guide, places });
    const wordsOf = (id) => START_PLACES.find((p) => p.id === id).guide;
    expectProblems("a guide with the paragraph and the row, and installers that use the table's places", problemsOf(), 0);
    expectProblems("a guide with no paragraph under the heading", problemsOf({ guide: guideOf({ paragraph: "Nothing about AppLocker." }) }), 1);
    expectProblems("an IT paragraph missing the temporary-folder pattern", problemsOf({ guide: guideOf({ paragraph: paragraph(wordsOf("temporary-copies")) }) }), 1);
    expectProblems("an IT paragraph missing the setup folder", problemsOf({ guide: guideOf({ paragraph: paragraph(wordsOf("setup-folder")) }) }), 1);
    expectProblems("an IT paragraph missing the Desktop icon places", problemsOf({ guide: guideOf({ paragraph: paragraph(wordsOf("desktop-icons")) }) }), 2);
    expectProblems("an IT paragraph missing the Start menu icon place", problemsOf({ guide: guideOf({ paragraph: paragraph(wordsOf("start-menu-icons")) }) }), 1);
    expectProblems("an IT paragraph missing the per-user Git folder", problemsOf({ guide: guideOf({ paragraph: paragraph(wordsOf("per-user-git")) }) }), 1);
    expectProblems("an IT paragraph missing the app folder", problemsOf({ guide: guideOf({ paragraph: paragraph(wordsOf("app-folder")) }) }), 1);
    expectProblems("an IT paragraph missing the downloaded getter", problemsOf({ guide: guideOf({ paragraph: paragraph(wordsOf("downloaded-getter")) }) }), 1);
    expectProblems("an IT paragraph that wraps a place over two lines", problemsOf({ guide: guideOf({ paragraph: paragraph().replace("* Mordecai.cmd", "*\n   Mordecai.cmd") }) }), 0);
    expectProblems("an IT paragraph that says team", problemsOf({ guide: guideOf({ paragraph: paragraph() + "\nYour team can allow them." }) }), 1);
    // The stop for a blocked setup tool names the Module's heading (ticket #278): a guide whose paragraph starts with other words fails.
    expectProblems("a paragraph whose heading is not the Module's constant", problemsOf({ guide: guideOf({ paragraph: paragraph().replace(APPLOCKER_HEAD, "For IT: where AppLocker blocks things") }) }), 1);
    expectProblems("the heading in two paragraphs", problemsOf({ guide: guideOf({ paragraph: paragraph() + "\n\n" + paragraph() }) }), 1);
    expectProblems("a guide with no AppLocker row", problemsOf({ guide: guideOf({ row: "| Something else | Yours. |" }) }), 1);
    expectProblems("a row that opens with other words", problemsOf({ guide: guideOf({ row: row.replace("The black window flashes", "The window flashes") }) }), 1);
    expectProblems("a row that doesn't name the paragraph", problemsOf({ guide: guideOf({ row: row.replace(APPLOCKER_HEAD, "the IT list") }) }), 1);
    expectProblems("a row that says team", problemsOf({ guide: guideOf({ row: row.replace("Your IT admin's.", "Your team's IT admin's.") }) }), 1);
    const named = (problems, ...words) => problems.length === 1 && words.every((w) => problems[0].includes(w));
    const fromProgramData = problemsOf({ files: installers({ "scripts/install/install-windows.cmd": win + 'call "%PROGRAMDATA%\\Mordecai\\run.cmd"\n' }) });
    if (!named(fromProgramData, "scripts/install/install-windows.cmd:3", "%PROGRAMDATA%")) failures.push(`self-test: an installer starting a script from %PROGRAMDATA% must fail naming the file and the root (got ${JSON.stringify(fromProgramData)})`);
    const newIcon = problemsOf({ files: installers({ "scripts/install/install-windows.mjs": icons + 'fs.writeFileSync(path.join(env.USERPROFILE, "Documents", "Update Mordecai.cmd"), text);\n' }) });
    if (!named(newIcon, "scripts/install/install-windows.mjs:4", "env.USERPROFILE")) failures.push(`self-test: an installer writing an icon .cmd to a folder no entry covers must fail naming the file and the root (got ${JSON.stringify(newIcon)})`);
    expectProblems("a new subfolder under a listed root", problemsOf({ files: installers({ "scripts/install/install-windows.cmd": win + 'set "X=%LOCALAPPDATA%\\Programs\\Other"\n' }) }), 1);
    expectProblems("a PowerShell spelling of the temporary folder in a new place", problemsOf({ files: installers({ "scripts/install/x.ps1": "Copy-Item $a (Join-Path $env:TEMP 'run.ps1')\n" }) }), 1);
    expectProblems("a Node spelling of the user profile in a new place", problemsOf({ files: installers({ "scripts/install/x.mjs": "const r = path.join(os.homedir(), 'run');\n" }) }), 1);
    expectProblems("a Node bracket spelling of the temporary folder in a new place", problemsOf({ files: installers({ "scripts/install/x.mjs": "const r = path.join(process.env['TEMP'], 'run.cmd');\n" }) }), 1);
    expectProblems("a PowerShell GetEnvironmentVariable spelling in a new place", problemsOf({ files: installers({ "scripts/install/x.ps1": "$a = [Environment]::GetEnvironmentVariable('LOCALAPPDATA')\n" }) }), 1);
    expectProblems("the Desktop lookup by its enum name", problemsOf({ files: installers({ "scripts/install/x.ps1": "$d = [Environment]::GetFolderPath([Environment+SpecialFolder]::Desktop)\n" }) }), 0);
    expectProblems("the Start menu lookup by its enum name", problemsOf({ files: installers({ "scripts/install/x.ps1": "$d = [Environment]::GetFolderPath([Environment+SpecialFolder]::Programs)\n" }) }), 0);
    expectProblems("the local data folder by its enum name in a new place", problemsOf({ files: installers({ "scripts/install/x.ps1": "$d = [Environment]::GetFolderPath([Environment+SpecialFolder]::LocalApplicationData)\n" }) }), 1);
    expectProblems("the application data folder by its enum name in a new place", problemsOf({ files: installers({ "scripts/install/x.ps1": "$d = [Environment]::GetFolderPath([Environment+SpecialFolder]::ApplicationData)\n" }) }), 1);
    expectProblems("the user profile by its enum name in a new place", problemsOf({ files: installers({ "scripts/install/x.ps1": "$d = [Environment]::GetFolderPath([Environment+SpecialFolder]::UserProfile)\n" }) }), 1);
    expectProblems("the common data folder by its enum name in a new place", problemsOf({ files: installers({ "scripts/install/x.ps1": "$d = [Environment]::GetFolderPath([Environment+SpecialFolder]::CommonApplicationData)\n" }) }), 1);
    for (const [ext, line] of [["psm1", "Copy-Item $a (Join-Path $env:TEMP 'run.ps1')\n"], ["bat", "copy a %PROGRAMDATA%\\x.cmd\n"], ["cjs", "const r = path.join(os.homedir(), 'run');\n"], ["js", "const r = path.join(os.homedir(), 'run');\n"]]) {
      expectProblems(`a .${ext} installer file is read too`, problemsOf({ files: installers({ [`scripts/install/x.${ext}`]: line }) }), 1);
    }
    expectProblems("a temporary copy written as a .ps1", problemsOf({ files: installers({ "scripts/install/x.cmd": 'set "RUN=%TEMP%\\mordecai-get-%RANDOM%.ps1"\n' }) }), 1);
    expectProblems("a sibling of the setup folder", problemsOf({ files: installers({ "scripts/install/x.cmd": 'call "%LOCALAPPDATA%\\MordecaiSetup-x\\run.cmd"\n' }) }), 1);
    expectProblems("the setup folder's own file", problemsOf({ files: installers({ "scripts/install/x.cmd": 'call "%LOCALAPPDATA%\\MordecaiSetup\\run.cmd"\n' }) }), 0);
    expectProblems("the temporary folder's mordecai-update copy in PowerShell", problemsOf({ files: installers({ "scripts/install/x.ps1": "'set \"RUN=%TEMP%\\mordecai-update-%RANDOM%.cmd\"'\n" }) }), 0);
    expectProblems("APPDATA used only for the listed Start menu folder", problemsOf({ files: installers({ "scripts/install/x.cmd": 'copy a "%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Update Mordecai.cmd"\n' }) }), 0);
    expectProblems("APPDATA used for a folder that isn't the Start menu's", problemsOf({ files: installers({ "scripts/install/x.cmd": 'copy a "%APPDATA%\\Mordecai\\Update Mordecai.cmd"\n' }) }), 1);
    expectProblems("a root named only in a comment or a file the rule doesn't read", problemsOf({ files: installers({ "scripts/install/x.cmd": "rem %PROGRAMDATA%\\x\n", "scripts/install/y.sh": 'run "$HOME/x"\n' }) }), 0);
    const dataOnly = [...START_PLACES, { id: "clone-folder", kind: "data", what: "a data folder no installer names", forms: [under("PROGRAMDATA", "MordecaiClone")] }];
    expectProblems("a data-only entry no installer names", problemsOf({ places: dataOnly }), 0);
    const startOnly = [...START_PLACES, { id: "old-place", kind: "start", what: "a place no installer uses", forms: [under("PROGRAMDATA", "Old")], guide: ["the old place"] }];
    const stale = problemsOf({ places: startOnly, guide: guideOf({ paragraph: paragraph() + "\nthe old place" }) });
    if (!named(stale, "old-place", "used by no installer")) failures.push(`self-test: a start-place entry no installer uses must fail naming it (got ${JSON.stringify(stale)})`);
    expectProblems("the table holds each entry once", [...new Set(START_PLACES.map((p) => p.id))].length === START_PLACES.length ? [] : ["duplicate id"], 0);
    // The real installers and the real guide.
    const real = Object.fromEntries(files.filter((rel) => WINDOWS_INSTALLER_FILE.test(rel)).map((rel) => [rel, fs.readFileSync(path.join(APP, rel), "utf8")]));
    failures.push(...appLockerPlaceProblems({ files: real, guide: readGuide() }));
  }

  // ---- Seventeenth rule: the downloads list, and the Node.js floor each Windows shell names once ----
  {
    const hex = (c) => c.repeat(64);
    const nodeLine = (version, chip, hash = hex("0"), file = `node-v${version}-${chip}.zip`) => `node ${version} ${chip} ${hash} ${file}`;
    const x64 = nodeLine("24.24.0", "win-x64", hex("a"));
    const arm = nodeLine("24.24.0", "win-arm64", hex("9"));
    const macNodeLine = (version, chip, hash = hex("0"), file = `node-v${version}-${chip}.tar.gz`) => nodeLine(version, chip, hash, file);
    const macArm = macNodeLine("24.24.0", "darwin-arm64", hex("8"));
    const macX64 = macNodeLine("24.24.0", "darwin-x64", hex("7"));
    const gcmLine = (version, chip, hash = hex("0"), file = `gcm-osx-${chip.replace("darwin-", "")}-${version}.tar.gz`) =>
      `git-credential-manager ${version} ${chip} ${hash} ${file}`;
    const gcmArm = gcmLine("3.0.2", "darwin-arm64", hex("b"));
    const gcmX64 = gcmLine("3.0.2", "darwin-x64", hex("c"));
    const lines = (...ls) => ["# program version platform-chip sha256 file-name", "", ...ls, ""].join("\n");
    // Windows fixtures keep the Mac's Node.js and Git Credential Manager lines as pinned; Mac fixtures keep the Windows Node.js lines as pinned.
    const list = (...nodeLines) => lines(...nodeLines, macArm, macX64, gcmArm, gcmX64);
    const macList = (...gcmLines) => lines(x64, arm, macArm, macX64, ...gcmLines);
    const macNode = (...macNodeLines) => lines(x64, arm, ...macNodeLines, gcmArm, gcmX64);
    const listed = (what, text, count, floor = 24) => expectProblems(`downloads list: ${what}`, downloadsProblems(text, floor, "fixture.txt"), count);
    listed("one Node.js line per Mac chip", macNode(macArm, macX64), 0);
    listed("a Mac Node.js file name for the other chip", macNode(macNodeLine("24.24.0", "darwin-arm64", hex("8"), "node-v24.24.0-darwin-x64.tar.gz"), macX64), 1);
    listed("a Mac Node.js file name whose version differs", macNode(macNodeLine("24.24.0", "darwin-arm64", hex("8"), "node-v24.23.0-darwin-arm64.tar.gz"), macX64), 1);
    listed("a Windows file name on a Mac Node.js line", macNode(macNodeLine("24.24.0", "darwin-arm64", hex("8"), "node-v24.24.0-win-arm64.zip"), macX64), 1);
    listed("no darwin-x64 Node.js line", macNode(macArm), 1);
    listed("two darwin-arm64 Node.js lines", macNode(macArm, macX64, macNodeLine("24.24.0", "darwin-arm64", hex("6"))), 1);
    listed("a Mac Node.js line at another version than the Windows lines", macNode(macArm, macNodeLine("24.23.0", "darwin-x64", hex("7"))), 1);
    listed("a Windows Node.js line at another version than the Mac lines", lines(nodeLine("24.23.0", "win-x64", hex("a")), arm, macArm, macX64, gcmArm, gcmX64), 1);
    listed("a 63-character Mac Node.js hash", macNode(macNodeLine("24.24.0", "darwin-arm64", "8".repeat(63)), macX64), 1);
    listed("one Git Credential Manager line per Mac chip", macList(gcmArm, gcmX64), 0);
    listed("a Git Credential Manager file name for the other chip", macList(gcmLine("3.0.2", "darwin-arm64", hex("b"), "gcm-osx-x64-3.0.2.tar.gz"), gcmX64), 1);
    listed("a Git Credential Manager file name whose version differs", macList(gcmLine("3.0.2", "darwin-arm64", hex("b"), "gcm-osx-arm64-3.0.1.tar.gz"), gcmX64), 1);
    listed("a Windows Git Credential Manager line", macList(gcmArm, gcmX64, gcmLine("3.0.2", "win-x64", hex("d"), "gcm-win-x86-3.0.2.zip")), 1);
    listed("two darwin-arm64 Git Credential Manager lines", macList(gcmArm, gcmX64, gcmLine("3.0.1", "darwin-arm64")), 1);
    listed("no darwin-x64 Git Credential Manager line", macList(gcmArm), 1);
    listed("an uppercase Git Credential Manager hash", macList(gcmArm.replace(hex("b"), hex("B")), gcmX64), 1);
    listed("a 63-character Git Credential Manager hash", macList(gcmArm.replace(hex("b"), "b".repeat(63)), gcmX64), 1);
    listed("one Node.js line per Windows chip", list(x64, arm), 0);
    listed("CRLF line ends", list(x64, arm).replaceAll("\n", "\r\n"), 0);
    listed("a short hash", list(x64.replace(hex("a"), "a".repeat(63)), arm), 1);
    listed("uppercase hex", list(x64.replace(hex("a"), hex("A")), arm), 1);
    listed("a missing field", list(x64.replace(/ node-v\S+$/, ""), arm), 1);
    listed("two spaces between fields", list(x64.replace(" win-x64", "  win-x64"), arm), 1);
    listed("an unknown chip", list(x64, arm, nodeLine("24.24.0", "win-x86")), 1);
    listed("an unknown program", list(x64, arm, "python 3.13.1 win-x64 " + hex("1") + " python-3.13.1-amd64.zip"), 1);
    listed("a version that isn't three numbers", list(nodeLine("24.24", "win-x64"), arm), 1);
    listed("a file name that doesn't match the version", list(nodeLine("24.24.0", "win-x64", hex("0"), "node-v24.23.0-win-x64.zip"), arm), 1);
    listed("a file name that doesn't match the chip", list(nodeLine("24.24.0", "win-x64", hex("0"), "node-v24.24.0-win-arm64.zip"), arm), 1);
    listed("two lines for one chip", list(x64, arm, nodeLine("24.24.0", "win-x64", hex("1"))), 1);
    listed("no line for win-arm64", list(x64), 1);
    // Every Node.js line (all four chips) is held to the floor, so a list at Node.js 22, or a floor raised above the pins, is one problem per line.
    const at22 = lines(nodeLine("22.21.1", "win-x64"), nodeLine("22.21.1", "win-arm64"), macNodeLine("22.21.1", "darwin-arm64"), macNodeLine("22.21.1", "darwin-x64"), gcmArm, gcmX64);
    listed("Node.js 22", at22, 4);
    listed("a floor raised above the pins", list(x64, arm), 4, 26);

    const cmdShell = (def = 'set "NODE_FLOOR=24"') => `@echo off\n${def}\nif %NODE_MAJOR% GEQ %NODE_FLOOR% goto have_node\n`;
    const psShell = (def = "$NodeFloor = 24") => `${def}\nif ((Get-NodeMajor) -lt $NodeFloor) { }\n`;
    const [cmdRel, psRel] = Object.keys(NODE_FLOOR_SHELLS);
    const floorOf = (texts, count, want) => {
      const { floor, problems } = nodeFloorProblems(texts);
      expectProblems(`Node.js floor: ${JSON.stringify(texts)}`, problems, count);
      if (floor !== want) failures.push(`self-test: Node.js floor: expected ${want}, got ${floor} for ${JSON.stringify(texts)}`);
    };
    floorOf({ [cmdRel]: cmdShell(), [psRel]: psShell() }, 0, 24);
    floorOf({ [cmdRel]: cmdShell('set "NODE_FLOOR=24"\nset "NODE_FLOOR=24"'), [psRel]: psShell() }, 1, null);
    floorOf({ [cmdRel]: cmdShell(), [psRel]: psShell("$NodeFloor = 24\n$NodeFloor = 24") }, 1, null);
    floorOf({ [cmdRel]: cmdShell('set "NODE_FLOOR=24"'), [psRel]: psShell("$NodeFloor = 26") }, 1, null);
    floorOf({ [cmdRel]: cmdShell("rem no floor"), [psRel]: psShell() }, 1, null);
    floorOf({ [cmdRel]: cmdShell(), [psRel]: psShell("$NodeFloor = '24'") }, 1, null);
    floorOf({ [cmdRel]: cmdShell(), [psRel]: null }, 1, null);

    const literals = (what, rel, text, count) => expectProblems(`Node.js floor literal: ${what}`, floorLiteralProblems(rel, text, 24), count);
    literals("the floor itself", "x.ps1", "Stop-Setup 'Node.js 24 or newer was not found.'\n", 0);
    literals("the floor's name", "x.cmd", 'call :install_program "Node.js (version %NODE_FLOOR% or newer)"\n', 0);
    literals("a sentence with another version", "x.ps1", "Stop-Setup 'Node.js 22 or newer was not found.'\n", 1);
    literals("a question with another version", "x.cmd", 'call :install_program "Node.js (version 22 or newer)"\n', 1);
    literals("a cause line with another version", "x.mjs", "say(`This computer has Node.js ${major}, and Mordecai needs 26 or newer.`);\n", 1);
    literals("the Mac question's floor", "x.sh", 'confirm "Mordecai needs Node.js, version 24 or newer.\n"\n', 0);
    literals("the Mac question with another version", "x.sh", 'confirm "Mordecai needs Node.js, version 22 or newer.\n"\n', 1);
    literals("a Mac cause line with another version", "x.sh", 'say "This computer has Node.js $major, and Mordecai needs 20 or newer."\n', 1);
    literals("a Mac sentence built from the floor's name", "x.sh", 'say "Node.js $NODE_FLOOR or newer (an LTS version)"\n', 0);
    literals("another version in a comment", "x.cmd", "rem Releases before 1.10 asked for Node.js 20 or newer.\n", 0);

    const shellTexts = Object.fromEntries(Object.keys(NODE_FLOOR_SHELLS).map((rel) => [rel, readApp(rel)]));
    const { floor, problems } = nodeFloorProblems(shellTexts);
    failures.push(...problems);
    const downloads = readApp(DOWNLOADS_REL);
    if (downloads === null) failures.push(`${DOWNLOADS_REL}: is missing (docs/adr/0021).`);
    else failures.push(...downloadsProblems(downloads, floor));
    if (floor !== null) {
      // The Mac installer's literals too (#366): every "Node.js <n> or newer" and "needs <n> or newer" equals the floor.
      for (const rel of [...Object.keys(NODE_FLOOR_SHELLS), SETUP_MODULE, MAC_INSTALLER]) failures.push(...floorLiteralProblems(rel, readApp(rel) ?? "", floor));
    }
  }

  // ---- Nineteenth rule: the Mac installer writes the Update icon only by moving a file into place ----
  {
    const inPlace = [
      'local updater="$TOOLS/Update Mordecai.command"',
      "{",
      "  printf '#!/bin/bash\\n'",
      '} > "$updater" && chmod +x "$updater"',
      'cp "$updater" "$HOME/Desktop/Update Mordecai.command"',
      "",
    ].join("\n");
    const moved = [
      'local updater="$TOOLS/Update Mordecai.command"',
      'local next="$TOOLS/.Update Mordecai.next"',
      "{",
      "  printf '#!/bin/bash\\n'",
      '} > "$next" && chmod +x "$next" && mv -f "$next" "$updater"',
      'cp "$updater" "$HOME/Desktop/.Update Mordecai.next" && mv -f "$HOME/Desktop/.Update Mordecai.next" "$HOME/Desktop/Update Mordecai.command"',
      "# Never: printf x > \"$updater\"",
      "",
    ].join("\n");
    expectProblems("the Update icon written in place (a redirect into it, a copy onto the Desktop's)", macIconWriteProblems("x.sh", inPlace, { moves: true }), 4);
    expectProblems("the Update icon moved into place", macIconWriteProblems("x.sh", moved, { moves: true }), 0);
    expectProblems("an append to the icon by its name", macIconWriteProblems("x.sh", 'echo x >> "$TOOLS/Update Mordecai.command"\n'), 1);
    expectProblems("tee into the icon", macIconWriteProblems("x.sh", 'printf x | tee "$updater" >/dev/null\nupdater="$T/Update Mordecai.command"\n'), 1);
    expectProblems("a copy onto the Desktop's icon by a variable", macIconWriteProblems("x.sh", 'D="$HOME/Desktop/Update Mordecai.command"\ncp -f a "${D}"\n'), 1);
    expectProblems("a copy of the icon somewhere else", macIconWriteProblems("x.sh", 'cp "$TOOLS/Update Mordecai.command" "$HOME/backup"\n'), 0);
    for (const rel of macFiles) failures.push(...macIconWriteProblems(rel, fs.readFileSync(path.join(APP, rel), "utf8"), { moves: rel === "scripts/install/install-mac.sh" }));
  }

  // ---- The harness's slot rule (#390): MORDECAI_HARNESS_SLOTS, default 2, 1 to 8, the semaphore's count ----
  {
    const slotsOk = [
      "<# Help: at most MORDECAI_HARNESS_SLOTS runs (2 by default) $env:MORDECAI_HARNESS_SLOTS #>",
      "$slots = 2",
      "$want = $env:MORDECAI_HARNESS_SLOTS",
      "if ($want) {",
      "  if ($want -notmatch '^\\d{1,3}$' -or [int]$want -lt 1 -or [int]$want -gt 8) { Write-Host 'VERDICT: error: MORDECAI_HARNESS_SLOTS must be a whole number from 1 to 8'; exit 2 }",
      "  $slots = [int]$want",
      "}",
      "$slot = [Threading.Semaphore]::new($slots, $slots, $name)",
      "Write-Host \"Waiting for a free slot ($slots installer runs at a time)...\"",
      "",
    ].join("\n");
    const without = (re, to = "") => slotsOk.replace(re, to);
    expectProblems("a run.ps1 with the whole slot rule", harnessSlotsProblems("x.ps1", slotsOk), 0);
    expectProblems("a run.ps1 that never reads the variable", harnessSlotsProblems("x.ps1", without(/\$env:MORDECAI_HARNESS_SLOTS\n/, "$env:SLOTS\n")), 2);
    expectProblems("a run.ps1 that only names the variable in its help", harnessSlotsProblems("x.ps1", slotsOk.replace(/\n\$want = [^\n]*/, "\n$want = $null")), 2);
    expectProblems("a run.ps1 with another default", harnessSlotsProblems("x.ps1", without(/\$slots = 2\b/, "$slots = 3")), 1);
    expectProblems("a run.ps1 without the range check", harnessSlotsProblems("x.ps1", without(/ -or \[int\]\$want -lt 1 -or \[int\]\$want -gt 8/)), 1);
    expectProblems("a run.ps1 that checks only the top of the range", harnessSlotsProblems("x.ps1", without(/ -or \[int\]\$want -lt 1/)), 1);
    expectProblems("a run.ps1 whose bad value doesn't stop with 2", harnessSlotsProblems("x.ps1", without(/; exit 2/, "; exit 1")), 1);
    expectProblems("a run.ps1 whose semaphore count is a number written out", harnessSlotsProblems("x.ps1", without(/new\(\$slots, \$slots,/, "new(2, 2,")), 1);
    expectProblems("a run.ps1 that makes the semaphore before it reads the variable", harnessSlotsProblems("x.ps1", slotsOk.split("\n").filter((l) => /Semaphore/.test(l)).concat(slotsOk.split("\n").filter((l) => !/Semaphore/.test(l))).join("\n")), 2);
    expectProblems("a run.ps1 whose waiting line names no number", harnessSlotsProblems("x.ps1", without(/\(\$slots installer runs at a time\)/, "(two installer runs at a time)")), 1);
    failures.push(...harnessSlotsProblems("tests/installer/run.ps1", readApp("tests/installer/run.ps1") ?? ""));
    if (!/MORDECAI_HARNESS_SLOTS/.test(readApp("tests/README.md") ?? "")) failures.push("tests/README.md: the installer harness section must name MORDECAI_HARNESS_SLOTS, its default and the rule about the first run.");
  }
  // ---- The folder rules (the thirty-second rule, spec #304, ticket #308): the Module's answer and words, the shells' place for the call, no sentence in a shell, the dialog, the guide ----
  {
    const SETUP = "C:\\Users\\Ana\\AppData\\Local\\MordecaiSetup";
    const USER = "C:\\Users\\Ana";
    const kindOf = (app, over = {}) => folderKind(app, over.setup ?? SETUP);
    const wordsOf = (app, over = {}) => folderStopWords({ app, setup: over.setup ?? SETUP, user: over.user ?? USER, drive: over.drive ?? "C:" });
    const kindCase = (what, app, want, over) => {
      const got = kindOf(app, over);
      if (got !== want) failures.push(`self-test: folderKind (${what}) gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
    };
    if (FOLDER_REFUSED !== "&^;") failures.push(`self-test: FOLDER_REFUSED is ${JSON.stringify(FOLDER_REFUSED)}, the characters npm's launcher for the build tool can't take: &, ^ and ;`);
    // A path that builds is never turned away: a clean one, accents and a space, each of !%(),=[]$ and ', a drive root, a mapped drive, a long-path drive form.
    kindCase("a clean path", "C:\\Users\\Ana\\Mordecai-1.15.5", "fine");
    kindCase("an accent and a space", "C:\\Users\\Ana\\Zo\u00eb N\u00fa\u00f1ez\\Mordecai", "fine");
    for (const c of "!%(),=[]$'") kindCase(`a ${c} in the leaf`, `C:\\Users\\Ana\\a${c}b\\Mordecai`, "fine");
    kindCase("a drive root", "C:\\", "fine");
    kindCase("a mapped drive letter", "Z:\\Mordecai", "fine");
    kindCase("a long-path drive form", "\\\\?\\C:\\x", "fine");
    kindCase("the provider-qualified drive form", "Microsoft.PowerShell.Core\\FileSystem::C:\\Users\\Ana\\x", "fine");
    // The characters, in the leaf and in an ancestor.
    for (const [c, name] of [["&", "&"], ["^", "^"], [";", ";"]]) {
      kindCase(`a ${name} in the leaf`, `C:\\Users\\Ana\\Smith ${c} Jones`, "characters");
      kindCase(`a ${name} in an ancestor`, `C:\\Users\\Ana\\OneDrive - Smith ${c} Jones\\Documents\\Mordecai-1.15.5`, "characters");
    }
    kindCase("an & in the long-path drive form", "\\\\?\\C:\\Users\\Ana\\a&b", "characters");
    // A network share, in each form PowerShell and Windows give it.
    kindCase("a share", "\\\\server\\share\\x", "network share");
    kindCase("a share in the long-path form", "\\\\?\\UNC\\server\\share\\x", "network share");
    kindCase("a share in the provider-qualified form", "Microsoft.PowerShell.Core\\FileSystem::\\\\server\\share\\x", "network share");
    kindCase("a share in the provider-qualified long-path form", "Microsoft.PowerShell.Core\\FileSystem::\\\\?\\UNC\\server\\share\\x", "network share");
    kindCase("a share whose path also holds an &: the share is named first", "\\\\fileserver\\home\\ana\\a&b", "network share");
    // The setup folder first, then the share, then the characters.
    const AMP_USER = "C:\\Users\\Smith & Jones";
    kindCase("a user folder with an &: the setup folder under it", "C:\\Users\\Smith & Jones\\Mordecai", "setup folder", { user: AMP_USER, setup: `${AMP_USER}\\AppData\\Local\\MordecaiSetup` });
    kindCase("a user folder and an app folder that both hold an &", "C:\\Users\\Smith & Jones\\OneDrive - A & B\\Mordecai", "setup folder", { user: AMP_USER, setup: `${AMP_USER}\\AppData\\Local\\MordecaiSetup` });
    kindCase("a setup folder with a ; and a share", "\\\\server\\share\\x", "setup folder", { setup: "C:\\a;b\\MordecaiSetup" });
    kindCase("a user folder with an & and a clean setup folder (set elsewhere)", "C:\\Users\\Smith & Jones\\Mordecai", "characters", { user: AMP_USER });
    kindCase("no setup folder given", "C:\\Users\\Ana\\a&b", "characters", { setup: "" });

    // The words, as the spec has them (made-up paths), and where they send the Manager.
    const AMP_APP = "C:\\Users\\Ana\\OneDrive - Smith & Jones\\Documents\\Mordecai-1.15.5";
    const wordCase = (what, got, want) => {
      if (got !== want) failures.push(`self-test: the folder stop (${what}) gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
    };
    wordCase("characters", wordsOf(AMP_APP), "Mordecai can't be set up in this folder: its path has an &, a ^ or a ; in it (C:\\Users\\Ana\\OneDrive - Smith & Jones\\Documents\\Mordecai-1.15.5), and the app can't be built from a path like that. It is your move: move the Mordecai folder to a folder whose path has none of them, such as your user folder (C:\\Users\\Ana), then double-click Install-Mordecai in the moved folder. If the folder's own name has one of them, rename it first.");
    wordCase("a network share", wordsOf("\\\\fileserver\\home\\ana\\Documents\\Mordecai-1.15.5"), "Mordecai can't be set up in this folder: it is on a network share (\\\\fileserver\\home\\ana\\Documents\\Mordecai-1.15.5), and Windows can't run setup's programs from there. It is your move: move the Mordecai folder to your own computer, such as your user folder (C:\\Users\\Ana), then double-click Install-Mordecai in the moved folder.");
    wordCase("the setup folder", wordsOf("C:\\Users\\Smith & Jones\\OneDrive - A & B\\Mordecai", { user: AMP_USER, setup: `${AMP_USER}\\AppData\\Local\\MordecaiSetup` }), "Mordecai can't be set up on this computer yet: the setup folder (C:\\Users\\Smith & Jones\\AppData\\Local\\MordecaiSetup) has an &, a ^ or a ; in its path, and the tool can't start from a path like that. This is for your IT admin: ask them to set up Mordecai from a Windows account whose user folder name has none of them.");
    // An unfit user folder sends the Manager to the system drive's own Mordecai folder, whichever drive it is, on both sentences.
    wordCase("characters, a user folder with a ;", wordsOf(AMP_APP, { user: "C:\\Users\\a;b" }), `Mordecai can't be set up in this folder: its path has an &, a ^ or a ; in it (${AMP_APP}), and the app can't be built from a path like that. It is your move: move the Mordecai folder to a folder whose path has none of them, such as the Mordecai folder on your system drive (C:\\Mordecai), then double-click Install-Mordecai in the moved folder. If the folder's own name has one of them, rename it first.`);
    if (!wordsOf("\\\\fileserver\\home\\ana\\x", { user: "\\\\fileserver\\home\\ana" }).includes(" such as the Mordecai folder on your system drive (C:\\Mordecai), then double-click Install-Mordecai in the moved folder.")) failures.push("self-test: the network stop with a user folder on a share doesn't send the Manager to the system drive");
    if (!wordsOf(AMP_APP, { user: "C:\\Users\\a&b", drive: "D:" }).includes("(D:\\Mordecai)")) failures.push("self-test: the system-drive destination doesn't use the system drive's own letter (D:)");
    if (!wordsOf(AMP_APP, { user: "", drive: "" }).includes("(C:\\Mordecai)")) failures.push("self-test: a user folder and a system drive that can't be read don't fall back to C:\\Mordecai");
    if (!wordsOf("Microsoft.PowerShell.Core\\FileSystem::\\\\?\\UNC\\server\\share\\x").includes("(\\\\server\\share\\x)")) failures.push("self-test: a share's words show the provider's prefix or the long-path prefix; they show the path as a person reads it");
    if (wordsOf("C:\\Users\\Ana\\Mordecai-1.15.5") !== "") failures.push("self-test: a path that builds has stop words");
    if (/picks up where it stopped|double-click Install-Mordecai again/.test(`${wordsOf(AMP_APP)}${wordsOf("\\\\s\\h\\x")}`)) failures.push("self-test: a folder stop tells the Manager to run setup again in the same folder");
    if (folderStop("fine", AMP_APP, SETUP, USER, "C:") !== "") failures.push("self-test: folderStop for a path that is fine gave words");
    // A run from a network share is a run, not an import: node's URL for such a file has the computer's name in lower case.
    if (!samePath("\\\\DESKTOP-X\\E$\\a\\setup-check.mjs", "\\\\desktop-x\\E$\\a\\setup-check.mjs", "win32")) failures.push("self-test: samePath doesn't match a Windows path whose computer name differs in case (setup-check.mjs would do nothing when run from a network share)");
    if (samePath("/a/setup-check.mjs", "/a/Setup-Check.mjs", "linux")) failures.push("self-test: samePath ignores case on a platform whose paths are case-sensitive");
    // The command: the words go to a file as UTF-8 and the exit code is 3; a path that is fine is exit 0 and an empty file; anything else is not 3.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-folder-"));
    try {
      const run = (words, ...rest) => spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "folder-stop", words, ...rest], { encoding: "utf8" });
      const wordsFile = path.join(dir, "words.txt");
      const accent = "C:\\Users\\Ana\\Zo\u00eb & Jones\\Mordecai";
      const stopRun = run(wordsFile, accent, SETUP, USER, "C:");
      const bytes = fs.existsSync(wordsFile) ? fs.readFileSync(wordsFile) : Buffer.alloc(0);
      if (stopRun.status !== 3 || bytes.toString("utf8") !== wordsOf(accent) || bytes[0] === 0xef) failures.push(`self-test: setup-check.mjs folder-stop on a path with an & gave exit ${stopRun.status} and ${JSON.stringify(bytes.toString("utf8"))}, expected exit 3 and the stop's words in UTF-8 without a byte-order mark`);
      if (stopRun.stdout !== "") failures.push("self-test: setup-check.mjs folder-stop prints on its own output; the words go to the file");
      const fineRun = run(wordsFile, "C:\\Users\\Ana\\Mordecai", SETUP, USER, "C:");
      if (fineRun.status !== 0 || fs.readFileSync(wordsFile).length !== 0) failures.push(`self-test: setup-check.mjs folder-stop on a path that builds gave exit ${fineRun.status} and ${fs.readFileSync(wordsFile).length} bytes, expected exit 0 and an empty file`);
      // A check that fails to run gives no stop: a missing argument, a file that can't be written. Neither is exit 3.
      const missing = run(wordsFile, "C:\\Users\\Ana\\a&b", SETUP);
      if (missing.status === 3 || missing.status === null) failures.push(`self-test: setup-check.mjs folder-stop with a missing argument gave exit ${missing.status}; only a stop is exit 3`);
      const unwritable = run(path.join(dir, "no-such-folder", "words.txt"), AMP_APP, SETUP, USER, "C:");
      if (unwritable.status === 3) failures.push("self-test: setup-check.mjs folder-stop gave exit 3 though it could not write the words file; a stop with no words is no stop");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // The shells' place for the call: after the Node.js check, before the Git Credential Manager check, the setup-tool step and the first call of the tool or npm.
    const PS = "scripts/install/install-windows.ps1";
    const MJS = "scripts/install/install-windows.mjs";
    const real = Object.fromEntries(Object.keys(FOLDER_ORDER).map((rel) => [rel, fs.readFileSync(path.join(APP, rel), "utf8")]));
    const orderCase = (what, texts, count) => expectProblems(`the folder check's place, ${what}`, folderOrderProblems(texts), count);
    const NODE_PS = "Write-Step 'Checking for Node.js'";
    const FOLDER_PS = "& node $SetupCheck folder-stop $FolderWords $AppDir $Tools $env:USERPROFILE $env:SystemDrive";
    const GCM_PS = "$gcmKind = Read-GcmState";
    const TOOL_PS = "Write-Step \"Getting Microsoft's setup tool\"";
    const NPM_PS = "Invoke-Npm -Kind tool install --prefix $Tools $CliPackage";
    const psFixture = (...steps) => ({ ...real, [PS]: steps.join("\r\n") });
    orderCase("the real installers", real, 0);
    orderCase("the PowerShell route in order", psFixture(NODE_PS, FOLDER_PS, GCM_PS, TOOL_PS, NPM_PS), 0);
    orderCase("the PowerShell route with no check", psFixture(NODE_PS, GCM_PS, TOOL_PS, NPM_PS), 1);
    orderCase("the PowerShell route's check before the Node.js check", psFixture(FOLDER_PS, NODE_PS, GCM_PS, TOOL_PS, NPM_PS), 1);
    orderCase("the PowerShell route's check after the Git Credential Manager check", psFixture(NODE_PS, GCM_PS, FOLDER_PS, TOOL_PS, NPM_PS), 1);
    orderCase("the PowerShell route's check after the setup-tool step", psFixture(NODE_PS, GCM_PS, TOOL_PS, FOLDER_PS, NPM_PS), 2);
    orderCase("the PowerShell route's check after npm", psFixture(NODE_PS, NPM_PS, FOLDER_PS, GCM_PS, TOOL_PS), 1);
    orderCase("a comment that names the check doesn't count", psFixture(NODE_PS, `# ${FOLDER_PS}`, GCM_PS, TOOL_PS, NPM_PS), 1);
    const mjsFixture = (...steps) => ({ ...real, [MJS]: steps.join("\n") });
    const FOLDER_MJS = "words = folderStopWords({ app: appDir, setup: tools, user: env.USERPROFILE, drive: env.SystemDrive });";
    const GCM_MJS = "const { status, text } = gcmStateAnswer();";
    const TOOL_MJS = 'step("Getting Microsoft\'s setup tool");';
    const NPM_MJS = 'const failed = npmCall("tool", ["ci"]);';
    orderCase("the route without PowerShell in order", mjsFixture(FOLDER_MJS, GCM_MJS, TOOL_MJS, NPM_MJS), 0);
    orderCase("the route without PowerShell with no check", mjsFixture(GCM_MJS, TOOL_MJS, NPM_MJS), 1);
    orderCase("the route without PowerShell's check after the Git Credential Manager check", mjsFixture(GCM_MJS, FOLDER_MJS, TOOL_MJS, NPM_MJS), 1);
    orderCase("the route without PowerShell's check after the setup-tool step", mjsFixture(GCM_MJS, TOOL_MJS, FOLDER_MJS, NPM_MJS), 2);
    orderCase("the route without PowerShell's check after a call of npm", mjsFixture(NPM_MJS, FOLDER_MJS, GCM_MJS, TOOL_MJS), 1);
    failures.push(...folderOrderProblems(real));

    // No shell holds the stop's sentences or the character list.
    const literal = (what, rel, text, count) => expectProblems(`the folder words rule, ${what}`, folderLiteralProblems(rel, text), count);
    literal("a PowerShell stop that holds a sentence", PS, `Stop-Setup "Mordecai can't be set up in this folder: its path has an &."\r\n`, 1);
    literal("a Node.js stop that holds the network sentence", MJS, 'stopSetup("it is on a network share (x)");\n', 1);
    literal("a Node.js stop that holds the setup folder sentence", MJS, 'stopSetup(`the setup folder (${tools}) has an &`);\n', 1);
    literal("a PowerShell check of the characters", PS, "if ($AppDir -match '[&^;]') { exit 1 }\r\n", 1);
    literal("a Node.js check of the characters", MJS, 'if (/[;&^]/.test(appDir)) process.exit(1);\n', 1);
    literal("a Node.js list of the characters", MJS, 'const REFUSED = "&^;";\n', 1);
    literal("a comment that names the sentence", PS, "# the stop says it can't be set up in this folder\r\n", 0);
    literal("the Module itself", "scripts/install/setup-check.mjs", 'const S = "can\'t be set up in this folder";\n', 0);
    literal("a call of the Module's command", PS, FOLDER_PS + "\r\n", 0);
    for (const rel of files) failures.push(...folderLiteralProblems(rel, fs.readFileSync(path.join(APP, rel), "utf8")));

    // The dialog's label doesn't read an & as a shortcut mark.
    const label = "  $label = New-Object System.Windows.Forms.Label\r\n  $label.Text = $prompt\r\n  $label.AutoSize = $true\r\n";
    expectProblems("the dialog rule, a label that turns the mark off", dialogMnemonicProblems(PS, `${label}  $label.UseMnemonic = $false\r\n`), 0);
    expectProblems("the dialog rule, a label that leaves it on", dialogMnemonicProblems(PS, label), 1);
    expectProblems("the dialog rule, a label that turns it on", dialogMnemonicProblems(PS, `${label}  $label.UseMnemonic = $true\r\n`), 1);
    expectProblems("the dialog rule, the setting only in a comment", dialogMnemonicProblems(PS, `${label}  # $label.UseMnemonic = $false\r\n`), 1);
    expectProblems("the dialog rule, a second label without it", dialogMnemonicProblems(PS, `${label}  $label.UseMnemonic = $false\r\n${label}`), 1);
    expectProblems("the dialog rule, no label at all", dialogMnemonicProblems(PS, "$x = 1\r\n"), 1);
    failures.push(...dialogMnemonicProblems(PS, real[PS]));

    // The PowerShell route's first lines read and enter the app folder by literal path (the twenty-ninth rule, ticket #309).
    const OLD_FIRST_LINES = "$AppDir = (Resolve-Path (Join-Path $PSScriptRoot '..\\..')).Path\r\nSet-Location $AppDir\r\n";
    const NEW_FIRST_LINES = "$AppDir = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\\..')).Path\r\nSet-Location -LiteralPath $AppDir\r\n";
    expectProblems("the literal path rule, the old two lines", literalPathProblems(PS, OLD_FIRST_LINES), 2);
    expectProblems("the literal path rule, the two lines by literal path", literalPathProblems(PS, NEW_FIRST_LINES), 0);
    expectProblems("the literal path rule, the folder read by pattern only", literalPathProblems(PS, NEW_FIRST_LINES.replace("Resolve-Path -LiteralPath", "Resolve-Path")), 1);
    expectProblems("the literal path rule, the folder entered by pattern only", literalPathProblems(PS, NEW_FIRST_LINES.replace("Set-Location -LiteralPath", "Set-Location")), 1);
    expectProblems("the literal path rule, a later Push-Location by pattern", literalPathProblems(PS, `${NEW_FIRST_LINES}Push-Location $Tools\r\n`), 1);
    expectProblems("the literal path rule, a Copy-Item from the app folder by pattern", literalPathProblems(PS, `${NEW_FIRST_LINES}Copy-Item -Path (Join-Path $PSScriptRoot 'x.ps1') -Destination $y\r\n`), 1);
    expectProblems("the literal path rule, a Copy-Item from the app folder by literal path", literalPathProblems(PS, `${NEW_FIRST_LINES}Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'x.ps1') -Destination $y\r\n`), 0);
    expectProblems("the literal path rule, a later Push-Location by literal path", literalPathProblems(PS, `${NEW_FIRST_LINES}Push-Location -LiteralPath $Tools\r\n`), 0);
    expectProblems("the literal path rule, the lines only in comments", literalPathProblems(PS, "# $AppDir = Resolve-Path -LiteralPath x\r\n# Set-Location -LiteralPath $AppDir\r\n"), 2);
    expectProblems("the literal path rule, no first lines", literalPathProblems(PS, "$x = 1\r\n"), 2);
    failures.push(...literalPathProblems(PS, real[PS]));

    // The guide: a row opens with each stop's first words, held to the Module's list.
    const guideOf = (rows) => readGuide(["# Guide", "", "## If something goes wrong", "", "| What you see | What to do |", "|---|---|", ...rows, ""].join("\n"));
    const rowsFor = (openers) => openers.map((words) => `| "${words} ..." | Yours. |`);
    expectProblems("the guide rule, a row for every stop", folderGuideProblems(guideOf(rowsFor(FOLDER_STOP_OPENERS))), 0);
    expectProblems("the guide rule, one row missing", folderGuideProblems(guideOf(rowsFor(FOLDER_STOP_OPENERS.slice(1)))), 1);
    expectProblems("the guide rule, no rows", folderGuideProblems(guideOf([])), FOLDER_STOP_OPENERS.length);
    expectProblems("the guide rule, a row that only holds the words", folderGuideProblems(guideOf(FOLDER_STOP_OPENERS.map((words) => `| Something else | Says ${words}. |`))), FOLDER_STOP_OPENERS.length);
    if (FOLDER_STOP_OPENERS.length !== 3 || !FOLDER_STOP_OPENERS.every((words) => wordsOf(AMP_APP).startsWith(words) || wordsOf("\\\\s\\h\\x").startsWith(words) || folderStop("setup folder", AMP_APP, SETUP, USER, "C:").startsWith(words))) failures.push("self-test: FOLDER_STOP_OPENERS isn't the first words of the three stops (characters, network share, setup folder)");
    failures.push(...folderGuideProblems(readGuide()));
  }
  // ---- Thirtieth rule: the hand-over without PowerShell reads a ^ or a % (spec #304, ticket #310) ----
  {
    const SHELLS = Object.entries(HANDOVER_SHELLS);
    // A shell's hand-over, as the rule holds it: `over` changes a part. The old form is today's: the full-path call alone.
    const handover = (m, over = {}) => {
      const parts = {
        copy: `set "HANDOVER_DIR=${m.folder}"`,
        delayed: "setlocal enabledelayedexpansion",
        caret: 'if not "!HANDOVER_DIR:^=!"=="!HANDOVER_DIR!" goto handover_relative',
        percent: 'if not "!HANDOVER_DIR:%%=!"=="!HANDOVER_DIR!" goto handover_relative',
        none: "endlocal\ngoto handover_full_path",
        entered: "endlocal\ncd /d \"%HANDOVER_DIR%\" 2>nul || goto handover_full_path\nset \"HANDOVER_DIR=\"",
        relative: "call scripts\\install\\install-windows.cmd\ngoto finished",
        label: `:handover_full_path\nset "HANDOVER_DIR="\n${m.full}`,
        ...over,
      };
      return ["@echo off", ":install_without_powershell", parts.copy, parts.delayed, parts.caret, parts.percent, parts.none, ":handover_relative", parts.entered, parts.relative, parts.label, ":finished", "pause", ""].filter((line) => line !== null).join("\n");
    };
    const oldForm = (m) => `@echo off\ngoto finished\n:install_without_powershell\n${m.full}\n:finished\npause\n`;
    const caseOf = (what, build, count) => {
      for (const [rel, m] of SHELLS) expectProblems(`the hand-over rule, ${what} (${rel})`, handoverProblems({ [rel]: build(m) }, { [rel]: m }), count);
    };
    caseOf("the new form", (m) => handover(m), 0);
    caseOf("the old call alone", oldForm, 4);
    // Relative with no test: the cd and the call, and nothing that finds a ^ or a %.
    caseOf("a relative call with no test", (m) => handover(m, { delayed: null, caret: null, percent: null, none: null }).replace(/endlocal\n(cd \/d)/, "$1"), 3);
    caseOf("a || after the launcher call", (m) => handover(m, { relative: `call scripts\\install\\install-windows.cmd || ${m.full}\ngoto finished` }), 1);
    caseOf("a && after the launcher call", (m) => handover(m, { relative: `call scripts\\install\\install-windows.cmd && goto finished\ngoto finished` }), 1);
    caseOf("only the ^ tested", (m) => handover(m, { percent: null }), 1);
    caseOf("only the % tested", (m) => handover(m, { caret: null }), 1);
    caseOf("the folder copied after delayed expansion is on", (m) => handover(m, { copy: null, delayed: `setlocal enabledelayedexpansion\nset "HANDOVER_DIR=${m.folder}"` }), 1);
    caseOf("the delayed expansion never ended before the cd", (m) => handover(m, { entered: 'cd /d "%HANDOVER_DIR%" 2>nul || goto handover_full_path\nset "HANDOVER_DIR="', none: "endlocal\ngoto handover_full_path" }).replace("endlocal\ngoto handover_full_path\n", "goto handover_full_path\n"), 1);
    caseOf("no goto to the full-path label when the test finds nothing", (m) => handover(m, { none: "endlocal" }), 1);
    caseOf("a cd that doesn't fall back to the full-path call", (m) => handover(m, { entered: 'endlocal\ncd /d "%HANDOVER_DIR%" 2>nul\nset "HANDOVER_DIR="' }), 1);
    caseOf("the relative call without a goto to the end after it", (m) => handover(m, { relative: "call scripts\\install\\install-windows.cmd" }), 2);
    caseOf("the relative call that goes on into the full-path call", (m) => handover(m, { relative: "call scripts\\install\\install-windows.cmd\ngoto handover_full_path" }), 1);
    caseOf("the full-path call changed", (m) => handover(m, { label: `:handover_full_path\nset "HANDOVER_DIR="\n${m.full.replace("install-windows.cmd", "install-windows.cmd\" 2>nul")}` }), 1);
    caseOf("the copy never cleared", (m) => handover(m, { entered: 'endlocal\ncd /d "%HANDOVER_DIR%" 2>nul || goto handover_full_path' }), 1);
    caseOf("the full-path label fallen into from above", (m) => handover(m).replace("pause", "pause").replace("goto finished\n:handover_full_path", ":handover_full_path"), 2);
    failures.push(...handoverProblems(Object.fromEntries(SHELLS.map(([rel]) => [rel, fs.readFileSync(path.join(APP, rel), "utf8")]))));
  }
  failures.push(...networkFailures(APP, files, harnessFiles(APP)));
  // The sharing words and the link test (spec #295): the Module's fixtures, in tests/lint/installer-sharing.mjs.
  failures.push(...sharingFailures({ codeLines, readGuide, files, read: (rel) => fs.readFileSync(path.join(APP, rel), "utf8") }));
  // What npm reported and what each stop says about it (spec #329, ticket #331): the Module's fixtures, in tests/lint/installer-npm.mjs.
  failures.push(...npmFailures());
  // The re-run words and the Module half of the re-run rule (spec #305, ticket #311): the table's fixtures, in tests/lint/installer-rerun.mjs.
  failures.push(...rerunFailures());
  // The Mac shells' half of the rule (ticket #314): the installer's copy of the phrases, its stops, the getter's entry and the ban.
  failures.push(...rerunMacFailures());
  // The sign-in's time limit (spec #354, ticket #355): the Module's runner, its words and the full-path rule, in tests/lint/installer-signin.mjs.
  failures.push(...signInFailures());
  // A new computer (spec #344, ticket #346): the list reader, its time-limited read, the copy check, adopt and their words, and the keep-list
  // and app-folder-marks rules, in tests/lint/installer-new-computer.mjs.
  failures.push(...newComputerFailures());
  // The account sentences of the register, sign-in and connector stops (spec #354, ticket #359): in tests/lint/installer-signin.mjs too.
  failures.push(...accountTailFailures());
  // The shells' half of the re-run rule on the black-window route (spec #305, ticket #312): Get-Mordecai's marker, the batch file's copy of the phrases, the Node.js script's reading.
  failures.push(...rerunShellFailures({ codeLines, read: (rel) => fs.readFileSync(path.join(APP, rel), "utf8") }));
  // ---- Twenty-eighth rule: the CI split of the Windows installer harness (spec #394) ----
  let notOnHostedList = [];
  {
    // run.ps1 -List's own shape: the name padded to 20, the description, then [expect ...].
    const listOf = (names) => names.map((n) => `${n.padEnd(20)} ${n} as a fixture  [expect green]`).join("\r\n") + "\r\n";
    const SAMPLE = ["fresh-ps", "fresh-node", "bare-computer", "fault-build", "update-ps", "update-node", "ci-true", "company-feed", "uninstall-ps", "gestalt-added-ps", "fault-tool-unlocked", "app-getter-from-1.15.2", "cli-mismatch"];
    // A split is shown on a list: every name it holds runs on exactly one machine, every not-on-hosted name on none, and the
    // runs add up to the count given here (worked out by hand from the list, not by the split).
    const expectSplit = (what, listText, notOnHosted, runs) => {
      const problems = splitProblems(listText, notOnHosted);
      if (problems.length) failures.push(`self-test: the CI split of ${what}: ${problems.join("; ")}`);
      const total = Array.from({ length: MACHINES }, (_, i) => share(listText, notOnHosted, i + 1).length).reduce((a, b) => a + b, 0);
      if (total !== runs) failures.push(`self-test: the CI split of ${what} runs ${total} scenarios across the ${MACHINES} machines, not ${runs}`);
    };
    expectSplit("a sample list", listOf(SAMPLE), [], 13);
    expectSplit("the same list with one name added", listOf([...SAMPLE, "fresh-ps-accents"]), [], 14);
    expectSplit("a list with a not-on-hosted entry", listOf(SAMPLE), [{ scenario: "bare-computer", reason: "the hosted image's Git can't be taken off its PATH" }], 12);
    // The checker itself is red on a split that drops a name, runs one twice, or runs a not-on-hosted one.
    const broken = {
      "a split that drops the last name": (text, noh, k) => share(text, noh, k).filter((n) => n !== "update-ps"),
      "a split that runs a name on every machine": (text, noh, k) => [...new Set([...share(text, noh, k), "fresh-ps"])],
      "a split that ignores the not-on-hosted list": (text, _noh, k) => share(text, [], k),
    };
    const noh = [{ scenario: "bare-computer", reason: "a fixture reason" }];
    for (const [what, shareOf] of Object.entries(broken)) {
      if (splitProblems(listOf(SAMPLE), noh, shareOf).length === 0) failures.push(`self-test: the CI split check missed ${what}`);
    }
    // What the split refuses.
    const refuses = (what, run, want) => {
      try { run(); failures.push(`self-test: the CI split accepted ${what}`); }
      catch (error) { if (!want.test(error.message)) failures.push(`self-test: the CI split refused ${what} for another reason: ${error.message}`); }
    };
    refuses("a not-on-hosted entry that names no listed scenario", () => share(listOf(SAMPLE), [{ scenario: "fresh-ps-renamed", reason: "a fixture reason" }], 1), /names no listed scenario/);
    refuses("a not-on-hosted entry with no reason", () => share(listOf(SAMPLE), [{ scenario: "fresh-ps", reason: " " }], 1), /gives no reason/);
    refuses("a list with a name twice", () => share(listOf([...SAMPLE, "fresh-ps"]), [], 1), /fresh-ps more than once/);
    refuses("an empty list", () => share("\r\n", [], 1), /printed no scenario/);

    // The pass rule, on what run.ps1 prints at the end of a run: exit 0, or exit 1 with a line that starts with EXPECTED:.
    const tail = (...lines) => ["Installing Mordecai...", "Mordecai needs one more step.", "", "TIME: 31 s", "LOG: C:\\t\\mordecai-harness\\x-1.log", ...lines].join("\r\n") + "\r\n";
    for (const [what, code, output, want] of [
      ["exit 0, green as expected", 0, tail("VERDICT: green", "EXPECTED: green, as the scenario says"), true],
      ["exit 1 with a line that starts with EXPECTED:", 1, tail("VERDICT: red: Couldn't build the app", "EXPECTED: red, as the scenario says"), true],
      ["exit 1 with an UNEXPECTED: line", 1, tail("VERDICT: red: Couldn't build the app", "UNEXPECTED: red, but the scenario expects green"), false],
      ["exit 1 with EXPECTED: in the middle of a line", 1, tail("The dialog said: EXPECTED: red", "VERDICT: red: Couldn't build the app"), false],
      ["exit 1 with no expectation line", 1, tail("VERDICT: red: Couldn't build the app"), false],
      ["exit 2, the harness failed", 2, tail("VERDICT: error: harness: no sandbox"), false],
      ["exit 3, not what the scenario expects", 3, tail("VERDICT: green", "UNEXPECTED: green, but the scenario expects red"), false],
      // Only exit 1 reads the EXPECTED: line: a 2 or a 3 fails whatever the output holds.
      ["exit 2 beside a line that starts with EXPECTED:", 2, tail("VERDICT: red: x", "EXPECTED: red, as the scenario says"), false],
      ["exit 3 beside a line that starts with EXPECTED:", 3, tail("VERDICT: red: x", "EXPECTED: red, as the scenario says"), false],
    ]) {
      if (passed(code, output) !== want) failures.push(`self-test: the CI pass rule gave ${want ? "a fail" : "a pass"} for ${what}`);
    }

    // The workflow's wiring, on a fixture workflow laid out as ci.yml is; each fault below is red on its own.
    const workflow = [
      "name: CI",
      "on: [push, pull_request]",
      "jobs:",
      "  gate:",
      "    runs-on: ubuntu-latest",
      "    steps:",
      "      - uses: actions/checkout@v7",
      "  windows-plan:",
      "    runs-on: ubuntu-latest",
      "    outputs:",
      "      machines: ${{ steps.plan.outputs.machines }}",
      "    steps:",
      "      - uses: actions/checkout@v7",
      "      - name: The machine numbers",
      "        id: plan",
      "        run: |",
      '          echo "machines=$(node tests/installer/ci-split.mjs machines)" >> "$GITHUB_OUTPUT"',
      "  windows-installer:",
      "    needs: windows-plan",
      "    runs-on: windows-latest",
      "    strategy:",
      "      # A red machine never cancels the others.",
      "      fail-fast: false",
      "      matrix:",
      "        machine: ${{ fromJSON(needs.windows-plan.outputs.machines) }}",
      "    steps:",
      "      - uses: actions/checkout@v7",
      "        with:",
      "          fetch-depth: 0",
      "          fetch-tags: true",
      "      - name: The harness's own guards hold",
      "        run: pwsh -NoProfile -File tests/installer/selftest.ps1",
      "      - name: This machine's share of the scenarios",
      "        shell: pwsh",
      "        env:",
      "          TEMP: ${{ runner.temp }}",
      "          TMP: ${{ runner.temp }}",
      "        run: node tests/installer/ci-split.mjs run --machine ${{ matrix.machine }}",
      "      - name: Upload the logs",
      "        if: ${{ failure() || cancelled() }}",
      "        uses: actions/upload-artifact@v7",
      "        with:",
      "          name: windows-installer-logs-${{ matrix.machine }}",
      "          path: ${{ runner.temp }}/mordecai-harness/*.log",
      "",
    ].join("\n");
    const MATRIX_LINE = "        machine: ${{ fromJSON(needs.windows-plan.outputs.machines) }}";
    const SHARE_LINE = "        run: node tests/installer/ci-split.mjs run --machine ${{ matrix.machine }}";
    expectProblems("the Windows job wired to the CI split", windowsJobProblems(workflow), 0);
    for (const [what, text] of [
      ["a fixed matrix", workflow.replace(MATRIX_LINE, "        machine: [1, 2, 3, 4, 5, 6]")],
      ["a fixed matrix written as a list", workflow.replace(MATRIX_LINE, "        machine:\n          - 1\n          - 2")],
      ["machine numbers the plan job doesn't take from the constant", workflow.replace("$(node tests/installer/ci-split.mjs machines)", "[1,2,3,4,5,6]")],
      ["a Windows job that doesn't wait for the plan job", workflow.replace("    needs: windows-plan\n", "")],
      ["a scenario named by hand in a step", workflow.replace("      - name: Upload the logs", "      - run: pwsh -NoProfile -File tests/installer/run.ps1 -Scenario fresh-ps\n      - name: Upload the logs")],
      ["a scenario named by hand in the matrix", workflow.replace(MATRIX_LINE, `${MATRIX_LINE}\n        include:\n          - scenario: fresh-ps`)],
      ["a share for a fixed machine", workflow.replace(SHARE_LINE, "        run: node tests/installer/ci-split.mjs run --machine 1")],
      ["no share step", workflow.replace(`${SHARE_LINE}\n`, "        run: echo no share\n")],
      ["a checkout without full history", workflow.replace("          fetch-depth: 0\n", "")],
      ["a checkout without the tags", workflow.replace("          fetch-tags: true\n", "")],
      ["no upload on failure", workflow.replace("        if: ${{ failure() || cancelled() }}\n", "")],
      ["an upload on failure but not on cancel", workflow.replace("${{ failure() || cancelled() }}", "${{ failure() }}")],
      ["an upload of another folder than the harness's logs", workflow.replace("/mordecai-harness/*.log", "/other/*.log")],
      ["a share step without TEMP at the runner's temp folder", workflow.replace("          TEMP: ${{ runner.temp }}\n", "")],
      ["a share step without TMP at the runner's temp folder", workflow.replace("          TMP: ${{ runner.temp }}\n", "")],
      ["a share step with no env", workflow.replace("        env:\n          TEMP: ${{ runner.temp }}\n          TMP: ${{ runner.temp }}\n", "")],
      ["TEMP at the runner's temp folder on another step", workflow.replace("        env:\n          TEMP: ${{ runner.temp }}\n          TMP: ${{ runner.temp }}\n", "").replace("        run: pwsh -NoProfile -File tests/installer/selftest.ps1\n", "        env:\n          TEMP: ${{ runner.temp }}\n          TMP: ${{ runner.temp }}\n        run: pwsh -NoProfile -File tests/installer/selftest.ps1\n")],
      ["a matrix without fail-fast: false", workflow.replace("      fail-fast: false\n", "")],
      ["a matrix with fail-fast: true", workflow.replace("fail-fast: false", "fail-fast: true")],
      ["fail-fast: false only in a comment", workflow.replace("      fail-fast: false\n", "      # fail-fast: false\n")],
      ["no Windows job", workflow.replace("  windows-installer:", "  windows-other:")],
    ]) {
      expectProblems(`the Windows job: ${what}`, windowsJobProblems(text), 1);
    }
    failures.push(...windowsJobProblems(fs.readFileSync(path.join(APP, CI_WORKFLOW), "utf8")));

    // The not-on-hosted list: the scenarios CI leaves out and the landing runs locally. Every gate run prints it (below, pass or
    // fail), one line per entry with its reason, or a line saying it is empty.
    const printed = (entries) => notOnHostedLines(entries).join("\n");
    if (!/empty/.test(printed([]))) failures.push(`self-test: the not-on-hosted list printed empty as ${JSON.stringify(printed([]))}, not as a line saying it is empty`);
    const two = [{ scenario: "bare-computer", reason: "the image's Git can't leave its PATH" }, { scenario: "fresh-ps", reason: "a fixture reason" }];
    if (!/^ +bare-computer: the image's Git can't leave its PATH$/m.test(printed(two)) || !/^ +fresh-ps: a fixture reason$/m.test(printed(two))) {
      failures.push(`self-test: the not-on-hosted list of two printed as ${JSON.stringify(printed(two))}, not one line per entry with its reason`);
    }
    try {
      notOnHostedList = readNotOnHosted();
    } catch (error) {
      failures.push(`tests/installer/not-on-hosted.json: ${error.message}`);
    }
  }

  for (const h of foreignSdkImports(APP)) {
    failures.push(`${h.file} imports ${h.pkg}, which package.json doesn't list: it was generated by a setup tool for another SDK (the third rule names the right one).`);
  }

  // The not-on-hosted list, pass or fail: what CI leaves out is in front of every builder.
  for (const line of notOnHostedLines(notOnHostedList)) console.log(line);
  if (failures.length) {
    console.error(failures.join("\n"));
    process.exit(1);
  }
  console.log(`Installer lint: ok (${files.length} files, ${macFiles.length} Mac scripts, ${networkFailures.fixtures} network-rule fixtures, ${sharingFailures.fixtures} sharing fixtures, ${npmFailures.fixtures} npm-reader fixtures, ${rerunFailures.fixtures + rerunMacFailures.fixtures + rerunShellFailures.fixtures} re-run words fixtures, ${macParityFixtures} Mac sentence-parity fixtures, default ms CLI ${cliSpecs[CLI_DEFAULTS[0][0]]})`);
}

// node tests/lint/installer.mjs --update-icon <tag> <ps|node> <file>: writes the Update icon that release's installer for that route
// wrote to <file> (the installer harness plants it over the setup folder's) and runs no lint.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === "--update-icon") {
    const [rev, route, out] = process.argv.slice(3);
    const why = route in UPDATE_ICON_WRITERS && out ? writeUpdateIcon(gitShow(rev, UPDATE_ICON_WRITERS[route]), route, out) : "usage: --update-icon <tag> <ps|node> <file>";
    if (why) {
      console.error(`installer.mjs --update-icon ${rev} ${route}: ${why}`);
      process.exit(1);
    }
  } else lint();
}
