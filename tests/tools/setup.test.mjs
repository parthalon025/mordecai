// node tests/tools/setup.test.mjs
// The setup Module (scripts/install/setup/setup.mjs, ADR 0016), driven only through its Interface: a request, the scripted dialogs
// Adapter answering by dialog id (tests/installer/scripted-dialogs.mjs) and the routing exec (tests/installer/routing-exec.mjs). Each
// run gets a sandbox of temp folders (a copy of the app's files, a user's home with its AppData, Desktop and Start menu) that the
// request's environment names. A case asserts on what the Manager and the computer observe: the words shown (the dialogs and the
// window's text), the buttons, the exit code, the programs run with their arguments, the files written with their exact bytes, and
// the manifest. It never sets MORDECAI_CLI_PACKAGE and never starts the real npm or Microsoft's setup tool.
// The cases run in a child process, so what the programs print stays out of the gate's output; this process prints each failure
// and one summary line naming the platform. It runs on Linux CI and on Windows.
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { main, nodeTooOld } from "../../scripts/install/setup/entry.mjs";
import { setup } from "../../scripts/install/setup/setup.mjs";
import { routingExec, within } from "../installer/routing-exec.mjs";
import { scriptedDialogs } from "../installer/scripted-dialogs.mjs";

const SELF = fileURLToPath(import.meta.url);
const REPO = path.resolve(path.dirname(SELF), "..", "..");
const RESULTS = process.env.MORDECAI_SETUP_SUITE_RESULTS;

// ---- This process: run the cases in a child, then report ----

if (!RESULTS) {
  const results = path.join(os.tmpdir(), `mordecai-setup-suite-${process.pid}.jsonl`);
  fs.rmSync(results, { force: true });
  const child = spawnSync(process.execPath, [SELF], {
    env: { ...process.env, MORDECAI_SETUP_SUITE_RESULTS: results },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 256 * 1024 * 1024,
  });
  const lines = fs.existsSync(results) ? fs.readFileSync(results, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)) : [];
  fs.rmSync(results, { force: true });
  let passed = 0;
  let bad = 0;
  for (const { name, ok, detail } of lines.filter((line) => line.name)) {
    if (ok) passed++;
    else {
      bad++;
      console.log(`FAIL ${name}${detail ? `\n${detail}` : ""}`);
    }
  }
  const finished = lines.some((line) => line.finished);
  if (!finished) {
    bad++;
    const output = `${child.stdout ?? ""}${child.stderr ?? ""}`.split("\n").slice(-60).join("\n");
    console.log(`FAIL the cases didn't finish (exit ${child.status}${child.error ? `, ${child.error.message}` : ""}). The last lines they printed:\n${output}`);
  }
  console.log(`setup Module (${process.platform}): ${passed} checks passed, ${bad} failed`);
  process.exit(bad ? 1 : 0);
}

// ---- The child: the cases ----

const check = (name, ok, detail = "") => fs.appendFileSync(RESULTS, `${JSON.stringify({ name, ok: Boolean(ok), detail: ok ? "" : String(detail) })}\n`);
const show = (value) => JSON.stringify(value, null, 1);
const readLines = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)) : []);
const bytesOf = (file) => (fs.existsSync(file) ? fs.readFileSync(file) : null);
const BOM = Buffer.from([0xef, 0xbb, 0xbf]);

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-setup-"));
// Removed however the run ends, a case that throws included.
process.on("exit", () => fs.rmSync(scratch, { recursive: true, force: true }));

// The app's version in the sandbox's copy: a known literal, so the settings file's bytes come from here and not from the Module.
const VERSION = "9.8.7";
// Invented Crawlers, as the e2e fixtures name them, in a Party file on the sandbox's OneDrive.
const CRAWLERS = ["Okafor Sam", "Park Jordan", "Reyes Ana"];
// The Party's file names (DATA_FILES in src/lib/features.ts).
const PARTY_FILES = ["mordecai-rulebook.md", "roster.json", "boss-rooms.json", "boss-sessions.json", "guilds.json", "development-plans.json", "report-insights.json", "loot-claims.json"];

/**
 * A sandbox: the routing exec's temp folder (root), holding the app folder (a copy of the files setup reads, its path with a space
 * and accented letters) and a Windows user's home: AppData\Local (where the setup folder goes), AppData\Roaming with its Start menu,
 * the Desktop, Temp, and a OneDrive folder with Party data in it. The routing exec's own state stays in root, outside every folder
 * the request names.
 */
function sandbox(name) {
  const root = path.join(scratch, name);
  const app = path.join(root, "Mordecai ü");
  const home = path.join(root, "home é");
  const local = path.join(home, "AppData", "Local");
  const roaming = path.join(home, "AppData", "Roaming");
  const temp = path.join(local, "Temp");
  const desktop = path.join(home, "Desktop");
  const startMenu = path.join(roaming, "Microsoft", "Windows", "Start Menu", "Programs");
  const oneDrive = path.join(home, "OneDrive - Contoso", "Mordecai");
  for (const folder of [path.join(app, "src", "lib"), temp, desktop, startMenu, oneDrive]) fs.mkdirSync(folder, { recursive: true });
  for (const file of ["package.json", ".gitignore", "ms.config.json", "gestalt.config.json", "Uninstall-Mordecai.cmd", "Get-Mordecai.cmd"]) {
    fs.copyFileSync(path.join(REPO, file), path.join(app, file));
  }
  fs.writeFileSync(path.join(app, "src", "lib", "versions.ts"), `export const RELEASES = [{ version: "${VERSION}", date: "2026-12-10" }];\n`);
  fs.writeFileSync(path.join(oneDrive, "roster.json"), JSON.stringify(CRAWLERS.map((crawler) => ({ name: crawler, themes: ["Achiever"] }))));
  const env = { SystemRoot: "C:\\Windows", USERPROFILE: home, HOME: home, LOCALAPPDATA: local, APPDATA: roaming, TEMP: temp, TMP: temp };
  return { root, app, home, local, roaming, desktop, startMenu, tools: path.join(local, "MordecaiSetup"), env };
}

// What reg.exe prints for the Desktop's folder on a stock Windows computer.
const REGISTRY_DESKTOP =
  "\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders\r\n    Desktop    REG_EXPAND_SZ    %USERPROFILE%\\Desktop\r\n\r\n";
const isRegistry = (command) => /[\\/]reg\.exe$/i.test(String(command.program));

/** Every path under the folders a request's environment names, with what it holds: "folder", or the file's hash. */
function snapshot(env) {
  const roots = [...new Set(["USERPROFILE", "HOME", "LOCALAPPDATA", "APPDATA", "TEMP", "TMP", "MORDECAI_SETUP_DIR", "MORDECAI_SHORTCUT_DIR"].map((name) => env[name]).filter(Boolean))];
  const seen = new Map();
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        seen.set(full, "folder");
        walk(full);
      } else seen.set(full, crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex"));
    }
  };
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    seen.set(root, "folder");
    walk(root);
  }
  return seen;
}
/** The paths added or changed between two snapshots. */
const changedBetween = (before, after) => [...after].filter(([file, held]) => before.get(file) !== held).map(([file]) => file);

/**
 * One run of the Module: its exit code, what it printed in the window, and the paths it added or changed in the folders the request
 * names. Only through the Interface: the request, the dialogs and the exec.
 */
function runSetup(request, dialogs, exec) {
  const before = snapshot(request.env);
  const printed = [];
  const write = process.stdout.write;
  process.stdout.write = function (chunk, ...rest) {
    printed.push(String(chunk));
    return write.call(this, chunk, ...rest);
  };
  // A throw (a dialog the script doesn't answer, say) is the run's result, so the checks name it and the cases after it still run.
  let code;
  try {
    code = setup(request, { dialogs, exec });
  } catch (error) {
    code = `a throw: ${error instanceof Error ? error.message : String(error)}`;
  } finally {
    process.stdout.write = write;
  }
  return { code, text: printed.join(""), changed: changedBetween(before, snapshot(request.env)) };
}

// ---- The checkers every run is held to ----

/** The manifest's entries: { kind, value } per line. */
const manifestEntries = (text) =>
  text
    .split("\n")
    .filter(Boolean)
    .map((line) => ({ kind: line.slice(0, line.indexOf(" ")), value: line.slice(line.indexOf(" ") + 1) }));

/**
 * The paths a run added or changed outside the app folder that its manifest doesn't list. In the setup folder, a setup entry lists
 * a path and everything inside it, and the setup folder itself is listed when the manifest lists itself. Elsewhere an icon entry
 * lists its own path and a tree entry a folder and everything in it.
 */
function unlisted(changed, { app, tools }) {
  const entries = manifestEntries(fs.existsSync(path.join(tools, "manifest")) ? fs.readFileSync(path.join(tools, "manifest"), "utf8") : "");
  const listed = (file) => {
    if (within(app, file)) return true;
    if (file === tools) return entries.some((e) => e.kind === "setup" && e.value === "manifest");
    if (within(tools, file)) return entries.some((e) => e.kind === "setup" && within(path.join(tools, e.value), file));
    return entries.some((e) => (e.kind === "icon" && e.value === file) || (e.kind === "tree" && within(e.value, file)));
  };
  return changed.filter((file) => !listed(file));
}

/** The calls that start PowerShell, or name it in an argument: powershell or pwsh, with or without .exe, in any letters. */
const POWERSHELL = /powershell|pwsh/i;
const powershellCalls = (calls) => calls.filter((call) => [call.program, ...call.args].some((word) => POWERSHELL.test(String(word))));

/**
 * The files a run wrote outside the app folder, but for the setup tool's install in the setup folder (its package.json,
 * package-lock.json and node_modules: Microsoft's tool and its parts, laid from the release's lock).
 */
const filesWritten = (changed, { tools }) =>
  changed.filter((file) => fs.statSync(file).isFile() && !["package.json", "package-lock.json", "node_modules"].some((part) => within(path.join(tools, part), file)));

/**
 * The files a run wrote that name PowerShell. A byte-for-byte copy of the app's own Uninstall-Mordecai.cmd (the Uninstall icon)
 * is exempt: its route check asks PowerShell whether scripts run, the one start the installer lint allows a native shell. The
 * setup tool's install is Microsoft's (its lock names a part powershell-utils).
 */
function powershellFiles(changed, sb) {
  const uninstaller = fs.readFileSync(path.join(sb.app, "Uninstall-Mordecai.cmd"));
  return filesWritten(changed, sb).filter((file) => !fs.readFileSync(file).equals(uninstaller) && POWERSHELL.test(fs.readFileSync(file, "utf8")));
}

/** The files a run wrote that hold a Crawler's name or name a Party file. */
const partyFiles = (changed, sb) => filesWritten(changed, sb).filter((file) => [...CRAWLERS, ...PARTY_FILES].some((word) => fs.readFileSync(file, "utf8").includes(word)));

/** Every run is held to the invariants: the manifest lists all it added, no PowerShell, and no Party data in what it wrote. */
function heldToInvariants(name, sb, run, calls) {
  check(`${name}: every program runs in the sandbox's app folder`, calls.every((call) => call.cwd === sb.app), show(calls.filter((call) => call.cwd !== sb.app)));
  check(`${name}: every path it added or changed outside the app folder is in the manifest`, unlisted(run.changed, sb).length === 0, show(unlisted(run.changed, sb)));
  check(`${name}: no call starts PowerShell or names it`, powershellCalls(calls).length === 0, show(powershellCalls(calls)));
  check(`${name}: no file it wrote names PowerShell`, powershellFiles(run.changed, sb).length === 0, show(powershellFiles(run.changed, sb)));
  check(`${name}: nothing it wrote holds a Crawler's name or Party data`, partyFiles(run.changed, sb).length === 0 && !CRAWLERS.some((crawler) => run.text.includes(crawler)), show(partyFiles(run.changed, sb)));
}

/** Every case ends with dialogs.done(): the script answered every dialog shown, and each answer fit its dialog. */
function checkDone(name, dialogs) {
  let problem = "";
  try {
    dialogs.done();
  } catch (error) {
    problem = error.message;
  }
  check(`${name}: every dialog was answered`, !problem, problem);
}

/** The request for a sandbox: setup on Windows, its app folder, and its environment with any extra variables. */
const request = (sb, extra = {}) => ({ task: "setup", platform: "windows", appDir: sb.app, env: { ...sb.env, ...extra } });

// ---- The words and bytes setup gives today (scripts/install/install-windows.mjs on main) ----

const REQUIRED = ["onedriveforbusiness", "excelonlinebusiness", "microsoftforms", "office365", "sharepointonline", "office365users"];
const UPDATER = [
  "@echo off",
  "rem Downloads the newest Mordecai and publishes it. Made by the Mordecai installer.",
  "rem It runs a copy of Get-Mordecai.cmd, so the update never changes a file while it runs.",
  "setlocal",
  "rem app-dir is UTF-8: without this, a folder name with accents is read wrongly and the copy fails.",
  "chcp 65001 >nul",
  'if defined MORDECAI_SETUP_DIR (set "TOOLS=%MORDECAI_SETUP_DIR%") else (set "TOOLS=%LOCALAPPDATA%\\MordecaiSetup")',
  'set /p APPDIR=<"%TOOLS%\\app-dir"',
  'set "RUN=%TEMP%\\mordecai-update-%RANDOM%.cmd"',
  'copy /y "%APPDIR%\\Get-Mordecai.cmd" "%RUN%" >nul',
  "if errorlevel 1 goto missing",
  'call "%RUN%"',
  'del "%RUN%" 2>nul',
  "exit /b",
  ":missing",
  'echo Mordecai isn\'t in "%APPDIR%" any more. Download Get-Mordecai.cmd again: see INSTALL.md.',
  "pause",
  "",
].join("\r\n");
const SIGN_IN = { id: "sign-in", text: "Next, a browser opens. Sign in with your Microsoft 365 work or school account, then come back here.", buttons: ["OK"] };
const APP_NAME = { id: "app-name", text: "What should the app be called? People see this name when they open it", buttons: ["OK", "Cancel"], field: { default: "Mordecai" } };
const ENVIRONMENT_ID = {
  id: "environment-id",
  text: "Did your IT admin give you an environment ID for Mordecai? Paste it here.\nIf not, just press Enter: Mordecai goes in your own developer environment",
  buttons: ["OK", "Cancel"],
  field: {},
};
const CONNECTORS = {
  id: "connectors",
  text:
    "Next, Mordecai connects to 6 Microsoft services, one at a time.\nFor each one, this window asks which connection to use. Use the arrow keys and Enter to choose a new connection " +
    "(or your existing one, if it lists one). If a browser opens, sign in there.",
  buttons: ["OK"],
};
const SHARE = {
  id: "share",
  text: "Mordecai is published. Who else should be able to open it?\nEach person who opens it gets their own private Mordecai: their data stays in their own OneDrive.",
  buttons: ["OK", "Cancel"],
  options: ["Just me for now", "Specific people (you type their work emails)", "Anyone in my organization who has the link"],
};
const CLOSING_TIPS =
  "\n\nThe first time you open it, Mordecai asks where your company file is. Ask your Company admin, or see step 7 in INSTALL.md." +
  "\nTip: in Microsoft Edge, choose ... > Apps > Install this site as an app, to give Mordecai its own icon.";
const PLAY = /^https:\/\/apps\.fake-ms\.invalid\/play\/[0-9a-f-]+$/;

// ---- A first install with the default answers ----

const first = sandbox("first install");
const firstExec = routingExec({ root: first.root, answer: (command) => (isRegistry(command) ? { ok: true, out: REGISTRY_DESKTOP } : undefined) });
{
  const dialogs = scriptedDialogs({
    "sign-in": { button: "OK" },
    "app-name": { button: "OK" },
    "environment-id": { button: "OK" },
    connectors: { button: "OK" },
    share: { button: "OK" },
    "open-now": { button: "Cancel" },
  });
  const run = runSetup(request(first), dialogs, firstExec);
  check("first install: it finishes, exit 0", run.code === 0, `exit ${run.code}\n${run.text}`);
  const shown = dialogs.shown();
  check("first install: the Manager is asked, in order: sign-in, the app's name, the environment, the connectors, sharing, opening it", show(shown.map((d) => d.id)) === show(["sign-in", "app-name", "environment-id", "connectors", "share", "open-now"]), show(shown));
  for (const want of [SIGN_IN, APP_NAME, ENVIRONMENT_ID, CONNECTORS, SHARE]) {
    const got = shown.find((d) => d.id === want.id);
    check(`first install: the ${want.id} dialog's words and buttons are today's`, show(got) === show(want), show(got));
  }
  const log = readLines(firstExec.toolLog);
  const inits = log.filter((e) => e.argv[0] === "app" && e.argv[1] === "init");
  check("first install: one registration, named Mordecai, in the Manager's own environment", inits.length === 1 && show(inits[0].argv) === show(["app", "init", "--display-name", "Mordecai", "--repo", "native"]), show(inits));
  const connected = log.filter((e) => e.argv[2] === "data-source").map((e) => e.connector);
  check("first install: the six required connectors, in order", show(connected) === show(REQUIRED), show(connected));
  check("first install: no Copilot Studio call", !log.some((e) => e.argv.some((a) => /microsoftcopilotstudio/i.test(a))), show(log.map((e) => e.argv)));
  const deploys = log.filter((e) => e.argv[0] === "app" && e.argv[1] === "deploy");
  check("first install: it publishes the pushed, built commit", deploys.length === 1 && deploys[0].exit === 0 && deploys[0].pushed === true && deploys[0].built === true, show(deploys));

  const settings = { "app-dir": first.app, "installed-version": VERSION, repo: "parthalon025/mordecai", branch: "main", gestalt: "no" };
  for (const [name, value] of Object.entries(settings)) {
    const bytes = bytesOf(path.join(first.tools, name));
    check(`first install: the setting ${name} holds today's bytes (UTF-8, no byte-order mark, no newline)`, bytes?.equals(Buffer.from(value, "utf8")), show(bytes?.toString("utf8")));
  }
  const uninstaller = fs.readFileSync(path.join(first.app, "Uninstall-Mordecai.cmd"));
  for (const folder of [first.tools, first.desktop, first.startMenu]) {
    check(`first install: the Update icon in ${path.basename(folder)} is today's updater`, bytesOf(path.join(folder, "Update Mordecai.cmd"))?.equals(Buffer.from(UPDATER, "utf8")), show(bytesOf(path.join(folder, "Update Mordecai.cmd"))?.toString("utf8")));
    check(`first install: the Uninstall icon in ${path.basename(folder)} is a copy of the app's Uninstall-Mordecai.cmd`, bytesOf(path.join(folder, "Uninstall Mordecai.cmd"))?.equals(uninstaller), path.join(folder, "Uninstall Mordecai.cmd"));
  }

  const manifest = bytesOf(path.join(first.tools, "manifest"));
  const lines = manifest ? manifest.toString("utf8").split("\n") : [];
  check("first install: the manifest is UTF-8 without a byte-order mark, one entry per line, each ending in a line feed", manifest && !manifest.subarray(0, 3).equals(BOM) && lines.at(-1) === "" && lines.slice(0, -1).every((line) => /^(setup|icon|tree|check) \S/.test(line)) && !manifest.includes("\r"), show(manifest?.toString("utf8")));
  check("first install: the manifest lists itself first", lines[0] === "setup manifest", show(lines));
  check("first install: no entry is listed twice", new Set(lines).size === lines.length, show(lines));
  const wantListed = [
    ...Object.keys(settings).map((name) => `setup ${name}`),
    "setup Update Mordecai.cmd",
    "setup Uninstall Mordecai.cmd",
    ...[first.desktop, first.startMenu].flatMap((folder) => [`icon ${path.join(folder, "Update Mordecai.cmd")}`, `icon ${path.join(folder, "Uninstall Mordecai.cmd")}`]),
  ];
  check("first install: the manifest lists every setting and icon", wantListed.every((entry) => lines.includes(entry)), show({ missing: wantListed.filter((entry) => !lines.includes(entry)), lines }));

  const openNow = shown.find((d) => d.id === "open-now");
  const [published, copied, url] = (openNow?.text ?? "").split("\n");
  check("first install: the closing words say it is published, with its link copied", published === "Mordecai is published." && copied === "Its link is copied, so you can paste it into an email or chat:" && PLAY.test(url ?? ""), show(openNow));
  check("first install: then where the company file is, the Edge tip, and the question to open it", openNow?.text.endsWith(`${CLOSING_TIPS}\n\nOpen Mordecai now?`) && show(openNow?.buttons) === show(["Open Mordecai", "Cancel"]), show(openNow));
  const calls = firstExec.calls();
  const clip = calls.filter((call) => /clip\.exe$/i.test(call.program));
  check("first install: the link goes to the clipboard", clip.length === 1 && clip[0].input === url && clip[0].mode === "quiet", show(clip));
  const registry = calls.filter(isRegistry);
  check(
    "first install: the Desktop is looked up in the registry",
    registry.length === 1 && show(registry[0].args) === show(["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders", "/v", "Desktop"]) && registry[0].mode === "capture",
    show(registry),
  );
  check("first install: Cancel at the last question opens nothing", !calls.some((call) => /explorer\.exe$/i.test(call.program)) && !log.some((e) => e.argv[1] === "play" && !e.argv.includes("--no-browser")), show(calls.map((c) => c.program)));
  checkDone("first install", dialogs);
  heldToInvariants("first install", first, run, firstExec.calls());
}

// ---- An update: the same copy, set up again ----

{
  const callsBefore = firstExec.calls().length;
  const logBefore = readLines(firstExec.toolLog).length;
  const dialogs = scriptedDialogs({ "open-now": { button: "Cancel" } });
  const run = runSetup(request(first), dialogs, firstExec);
  check("update: it finishes, exit 0", run.code === 0, `exit ${run.code}\n${run.text}`);
  const log = readLines(firstExec.toolLog).slice(logBefore);
  check("update: it registers nothing", !log.some((e) => e.argv[0] === "app" && e.argv[1] === "init"), show(log.map((e) => e.argv)));
  check("update: it publishes", log.some((e) => e.argv[1] === "deploy" && e.exit === 0 && e.pushed && e.built), show(log));
  check("update: it asks no sharing question, only whether to open it", show(dialogs.shown().map((d) => d.id)) === show(["open-now"]), show(dialogs.shown()));
  const openNow = dialogs.shown().find((d) => d.id === "open-now");
  const [published, copied, url] = (openNow?.text ?? "").split("\n");
  check(
    "update: the update's closing words",
    published === `Mordecai ${VERSION} is published. Everyone who uses it gets this version the next time they open it.` && copied === "Its link is copied, so you can paste it into an email or chat:" && PLAY.test(url ?? ""),
    show(openNow),
  );
  checkDone("update", dialogs);
  heldToInvariants("update", first, run, firstExec.calls().slice(callsBefore));
}

// ---- Cancel, and no window to ask in ----

{
  const sb = sandbox("cancel");
  const exec = routingExec({ root: sb.root });
  const dialogs = scriptedDialogs({ "sign-in": { button: "OK" }, "app-name": { button: "Cancel" } });
  const run = runSetup(request(sb), dialogs, exec);
  check("cancel: Cancel at a question ends setup, exit 0", run.code === 0, `exit ${run.code}\n${run.text}`);
  check("cancel: in today's words", run.text.endsWith("\nSetup cancelled. Nothing more was changed.\n"), run.text);
  check("cancel: nothing after the question happens", !readLines(exec.toolLog).some((e) => e.argv[1] === "init") && !dialogs.shown().some((d) => d.id !== "sign-in" && d.id !== "app-name"), show(dialogs.shown()));
  checkDone("cancel", dialogs);
  heldToInvariants("cancel", sb, run, exec.calls());
}
{
  const sb = sandbox("no window");
  const exec = routingExec({ root: sb.root });
  const dialogs = scriptedDialogs({ "sign-in": { noWindow: true } });
  const run = runSetup(request(sb), dialogs, exec);
  check("no window: setup stops, exit 1", run.code === 1, `exit ${run.code}\n${run.text}`);
  check("no window: it says no window could open, never that setup was cancelled", run.text.includes("No window could open") && !/cancel/i.test(run.text), run.text);
  check("no window: nothing after the question happens", !readLines(exec.toolLog).some((e) => e.argv[0] === "auth" && e.argv[1] === "login"), show(readLines(exec.toolLog)));
  check("no window: no other dialog is tried", show(dialogs.shown().map((d) => d.id)) === show(["sign-in"]), show(dialogs.shown()));
  checkDone("no window", dialogs);
  heldToInvariants("no window", sb, run, exec.calls());
}

// ---- A stop: a caution message in plain words, with what Microsoft said ----

{
  const sb = sandbox("stop");
  const exec = routingExec({ root: sb.root, toolEnv: { FAKE_MS_FAIL: "deploy" }, answer: (command) => (isRegistry(command) ? { ok: true, out: REGISTRY_DESKTOP } : undefined) });
  const dialogs = scriptedDialogs({
    "sign-in": { button: "OK" },
    "app-name": { button: "OK" },
    "environment-id": { button: "OK" },
    connectors: { button: "OK" },
    "setup-stopped": { button: "OK" },
  });
  const run = runSetup(request(sb), dialogs, exec);
  check("stop: a failed publish stops setup, exit 1", run.code === 1, `exit ${run.code}\n${run.text}`);
  const stopped = dialogs.shown().at(-1);
  check(
    "stop: a caution message in today's words, with what Microsoft said and its details on one line, and what to do",
    show(stopped) ===
      show({
        id: "setup-stopped",
        text: "Setup stopped: Publishing didn't finish.\n\nMicrosoft said: Deployment failed: the service returned 500 Internal Server Error (fake, FAKE_MS_FAIL=deploy). Details: The app package was refused by the service (fake).\nFix the problem and double-click Install-Mordecai again: it picks up where it stopped.",
        buttons: ["OK"],
        caution: true,
      }),
    show(stopped),
  );
  check("stop: nothing after the publish happens", !fs.existsSync(path.join(sb.tools, "installed-version")) && !dialogs.shown().some((d) => d.id === "share"), show(dialogs.shown().map((d) => d.id)));
  checkDone("stop", dialogs);
  heldToInvariants("stop", sb, run, exec.calls());
}

// ---- Gestalt asked for, its connector refused: setup goes on, and the closing words say what Ask Gestalt still needs ----

{
  const sb = sandbox("gestalt");
  const exec = routingExec({ root: sb.root, toolEnv: { FAKE_MS_FAIL: "data-source:microsoftcopilotstudio" }, answer: (command) => (isRegistry(command) ? { ok: true, out: REGISTRY_DESKTOP } : undefined) });
  const dialogs = scriptedDialogs({
    "sign-in": { button: "OK" },
    "app-name": { button: "OK" },
    "environment-id": { button: "OK" },
    connectors: { button: "OK" },
    share: { button: "OK" },
    "open-now": { button: "Cancel" },
  });
  const run = runSetup(request(sb, { MORDECAI_GESTALT: "Yes" }), dialogs, exec);
  check("Gestalt: setup finishes, exit 0", run.code === 0, `exit ${run.code}\n${run.text}`);
  const tried = readLines(exec.toolLog).filter((e) => e.argv[2] === "data-source").map((e) => e.connector);
  check("Gestalt: Copilot Studio is tried last, after the six", show(tried) === show([...REQUIRED, "microsoftcopilotstudio"]), show(tried));
  check("Gestalt: seven connectors are announced", dialogs.shown().find((d) => d.id === "connectors")?.text.startsWith("Next, Mordecai connects to 7 Microsoft services, one at a time.\n"), show(dialogs.shown()));
  check("Gestalt: the answer is remembered", bytesOf(path.join(sb.tools, "gestalt"))?.equals(Buffer.from("yes")), show(bytesOf(path.join(sb.tools, "gestalt"))?.toString()));
  const openNow = dialogs.shown().find((d) => d.id === "open-now");
  check(
    "Gestalt: the closing words say Ask Gestalt is off and what it still needs, with what Microsoft said",
    openNow?.text.includes(
      `\n\nAsk Gestalt is off: Microsoft didn't connect Microsoft Copilot Studio. Everything else in Mordecai works. Ask your IT admin to allow that connector, and put your agent in gestalt.config.json in ${sb.app}, then update Mordecai to turn Ask Gestalt on.\n\nMicrosoft said: The API 'shared_microsoftcopilotstudio' is blocked by your organization's data loss prevention (DLP) policy (fake, FAKE_MS_FAIL=data-source).${CLOSING_TIPS}`,
    ),
    show(openNow),
  );
  checkDone("Gestalt", dialogs);
  heldToInvariants("Gestalt", sb, run, exec.calls());
}

// ---- CI=true, the icons' folder named, typed answers cleaned, sharing with people, and the app opened ----

const ci = sandbox("ci");
const ciExec = routingExec({ root: ci.root });
{
  const shortcuts = path.join(ci.root, "shortcuts");
  for (const folder of ["Desktop", "Programs"]) fs.mkdirSync(path.join(shortcuts, folder), { recursive: true });
  const dialogs = scriptedDialogs({
    "sign-in": { button: "OK" },
    "app-name": { button: "OK", text: '  "North %Star% Mordecai"  ' },
    "environment-id": { button: "OK", text: " env-123_ABC!\n" },
    connectors: { button: "OK" },
    share: { button: "OK", option: "Specific people (you type their work emails)" },
    "share-emails": { button: "OK", text: ' a@contoso.example , "b@contoso.example"% ' },
    "open-now": { button: "Open Mordecai" },
  });
  const ciBefore = process.env.CI;
  process.env.CI = "true";
  let run;
  try {
    run = runSetup(request(ci, { CI: "true", MORDECAI_SHORTCUT_DIR: shortcuts }), dialogs, ciExec);
  } finally {
    if (ciBefore === undefined) delete process.env.CI;
    else process.env.CI = ciBefore;
  }
  const log = readLines(ciExec.toolLog);
  check("CI=true: a first install publishes", run.code === 0 && log.some((e) => e.argv[1] === "deploy" && e.exit === 0 && e.pushed && e.built), `exit ${run.code}\n${run.text}\n${show(log)}`);
  const calls = ciExec.calls();
  const ciIn = (call) => Object.entries(call.env).filter(([name]) => /^ci$/i.test(name));
  const toolCalls = calls.filter((call) => call.answer === "setup tool");
  check("CI=true: no setup tool call carries CI, and each keeps the tool's errors red", toolCalls.length > 0 && toolCalls.every((call) => show(ciIn(call)) === show([["CI", null]]) && call.env.FORCE_COLOR === "1"), show(toolCalls.map((c) => c.env)));
  const others = calls.filter((call) => ["git", "npm"].includes(call.program));
  check("CI=true: the Git and npm calls keep it", others.length > 0 && others.every((call) => ciIn(call).length === 0), show(others.map((c) => [c.program, c.env])));
  check("CI=true: every Git and setup tool call is unsigned", [...toolCalls, ...calls.filter((c) => c.program === "git")].every((c) => c.env.GIT_CONFIG_KEY_0 === "commit.gpgsign" && c.env.GIT_CONFIG_VALUE_0 === "false" && c.env.GIT_CONFIG_COUNT === "1"), show(calls.map((c) => c.env)));

  const icons = run.changed.filter((file) => /Mordecai\.cmd$/.test(file));
  check("MORDECAI_SHORTCUT_DIR set: no icon lands outside it (or the setup folder)", icons.length === 6 && icons.every((file) => within(shortcuts, file) || within(ci.tools, file)), show(icons));
  check("MORDECAI_SHORTCUT_DIR set: the Desktop isn't looked up", !calls.some(isRegistry), show(calls.map((c) => c.program)));
  const manifestIcons = manifestEntries(fs.readFileSync(path.join(ci.tools, "manifest"), "utf8")).filter((e) => e.kind === "icon");
  check("MORDECAI_SHORTCUT_DIR set: the manifest lists the icons there", manifestIcons.length === 4 && manifestIcons.every((e) => within(shortcuts, e.value)), show(manifestIcons));

  const init = log.find((e) => e.argv[1] === "init");
  check("typed answers: the app's name loses its quotes and percent signs and is trimmed; the environment ID keeps letters, digits and hyphens", show(init?.argv) === show(["app", "init", "--display-name", "North Star Mordecai", "--repo", "native", "--environment-id", "env-123ABC"]), show(init));
  const shared = log.find((e) => e.argv[1] === "share");
  check("typed answers: the emails lose spaces, quotes and percent signs", show(shared?.argv) === show(["app", "share", "a@contoso.example,b@contoso.example"]), show(shared));
  const openNow = dialogs.shown().find((d) => d.id === "open-now");
  const url = (openNow?.text ?? "").split("\n")[2];
  const opened = calls.filter((call) => /explorer\.exe$/i.test(call.program));
  check("Open Mordecai: the link opens in the browser", PLAY.test(url ?? "") && opened.length === 1 && show(opened[0].args) === show([url]), show(opened));
  checkDone("CI", dialogs);
  heldToInvariants("CI", ci, run, calls);
}

// ---- Windows' own programs by their full path ----

{
  const all = [...firstExec.calls(), ...ciExec.calls()];
  const SYSTEM = /^C:\\Windows\\(System32\\)?[a-z]+\.exe$/i;
  const how = (call) => {
    if (call.program === "git" || call.program === "npm") return "found as today";
    if (call.program === process.execPath) return "Node";
    if (call.answer === "setup tool" || call.answer === "setup tool install") return path.isAbsolute(call.program) ? "the setup tool by its path" : "the setup tool by name";
    return SYSTEM.test(call.program) ? "Windows, by its full path" : "Windows, not by its full path";
  };
  const notFull = all.filter((call) => !["found as today", "Node", "the setup tool by its path", "Windows, by its full path"].includes(how(call)));
  check("full paths: every Windows program started is named by its full path; Git and npm are found as today, Node is this one", notFull.length === 0, show(notFull));
  const windowsPrograms = [...new Set(all.filter((call) => how(call) === "Windows, by its full path").map((call) => call.program))].sort();
  check("full paths: the registry query, the clipboard and opening a link are among them", show(windowsPrograms) === show(["C:\\Windows\\System32\\clip.exe", "C:\\Windows\\System32\\reg.exe", "C:\\Windows\\explorer.exe"]), show(windowsPrograms));
}

// ---- Each invariant's checker, shown red on a planted violation ----

{
  const stray = path.join(first.desktop, "stray.txt");
  const before = snapshot(first.env);
  fs.writeFileSync(stray, "not setup's");
  const found = unlisted(changedBetween(before, snapshot(first.env)), first);
  fs.rmSync(stray);
  check("the manifest checker finds a file added with no manifest entry", show(found) === show([stray]), show(found));
  const planted = { program: "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe", args: ["-NoProfile", "-File", "x.ps1"] };
  check("the no-PowerShell checker finds a recorded call to powershell.exe", powershellCalls([...firstExec.calls(), planted]).length === 1, "it found none");
  const plantedFile = path.join(first.tools, "planted.cmd");
  fs.writeFileSync(plantedFile, "pwsh -File x.ps1\r\n");
  const named = powershellFiles([plantedFile], first);
  fs.rmSync(plantedFile);
  check("the no-PowerShell checker finds a file that starts pwsh", show(named) === show([plantedFile]), show(named));
}

// ---- The entry: Node's version first, then the Module with the real host ----

{
  const LTS = /Node\.js 24 LTS/;
  for (const version of ["v22.11.0", "v23.9.9", "v9.11.2", "v0.12.18"]) {
    const said = nodeTooOld(version);
    check(`entry: Node ${version} is too old, in plain words naming the LTS version`, typeof said === "string" && LTS.test(said) && said.includes(version.slice(1)), show(said));
  }
  for (const version of ["v24.0.0", "v24.11.1", "v26.13.0", "v100.0.0"]) check(`entry: Node ${version} is new enough`, nodeTooOld(version) === null, show(nodeTooOld(version)));

  const loaded = [];
  const written = [];
  const tooOld = await main(["setup", "console"], { version: "v22.11.0", write: (text) => written.push(text), load: (file) => loaded.push(file) });
  check("entry: below 24 it stops with exit 1, says why, and loads nothing else", tooOld === 1 && written.join("") === `${nodeTooOld("v22.11.0")}\n` && loaded.length === 0, show({ tooOld, written, loaded }));

  // The Module, the dialogs and the exec as the entry loads them, each a stand-in that says what it was given.
  const given = [];
  const consoleAdapter = () => "the console's answer";
  const realExecStandIn = () => ({ ok: true, out: "" });
  const modules = {
    "./setup.mjs": { setup: (req, host) => (given.push({ req, host }), 1) },
    "./dialogs.mjs": { consoleDialogs: () => consoleAdapter },
    "./exec.mjs": { realExec: realExecStandIn },
  };
  const load = async (file) => modules[file];
  const env = { LOCALAPPDATA: "C:\\Users\\x\\AppData\\Local" };
  for (const adapter of ["console", "winforms-from-a-later-release", undefined]) {
    given.length = 0;
    const code = await main(adapter === undefined ? ["setup"] : ["setup", adapter], { version: "v24.11.1", write: () => {}, load, env, platform: "win32" });
    const [{ req, host } = {}] = given;
    check(`entry: the Adapter ${adapter ?? "(none named)"} runs the console Adapter, with the real exec`, host?.dialogs === consoleAdapter && host?.exec === realExecStandIn, show(given));
    check(`entry: it hands the Module the task, Windows, the app folder and the environment, and exits with the code returned (${adapter ?? "(none named)"})`, code === 1 && req?.task === "setup" && req?.platform === "windows" && req?.appDir === REPO && req?.env === env, show({ code, req }));
  }
}

fs.appendFileSync(RESULTS, `${JSON.stringify({ finished: true })}\n`);
