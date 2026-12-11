// Mordecai setup for Windows computers where PowerShell is blocked or won't run Mordecai's scripts (an
// execution policy Group Policy sets, such as AllSigned). install-windows.cmd runs this once
// Git and Node.js are ready. It does what install-windows.ps1 does from there, asking its questions in
// the black window instead of pop-ups. Safe to run again: steps that are already done are skipped.
// Keep it in step with install-windows.ps1: the two must leave the same copy of the app behind.
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import {
  actionsAgain,
  actionsAgainFailed,
  actionsCheck,
  actionsConnectors,
  accountState,
  accountTail,
  accountWords,
  activeAccount,
  adopt,
  blockedToolStop,
  downloadStop,
  downloadWords,
  earlierPublish,
  earlierPublishAct,
  putBack,
  errorLine,
  folderStopWords,
  gcmReading,
  gcmStateAnswer,
  gcmStop,
  gestaltNamed,
  gitFloorStop,
  gitNetworkCause,
  keepNpmLog,
  msStop,
  msStopText,
  NPM_ERRORS,
  NPM_RERUN_LINE,
  npmStop,
  npmStopText,
  numberedQuestion,
  prepareSdk,
  prepareTool,
  regExe,
  REGISTER_FALLBACK,
  RETRY_NAMES,
  rerunWords,
  retryEnv,
  setupFolderShown,
  SHARE_LATER,
  SHARE_OFFER_QUESTION,
  shareClosing,
  shareLink,
  shareState,
  shareStop,
  SIGN_IN_FALLBACK,
  signedOut,
  toolCause,
  toolStop,
  uploadRetry,
  uploadStop,
  updatesWords,
  uploadWords,
  withoutColour,
} from "./setup-check.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(here, "..", "..");
process.chdir(appDir);

const env = process.env;
const tools = env.MORDECAI_SETUP_DIR || path.join(env.LOCALAPPDATA || appDir, "MordecaiSetup");
// How to run setup again, in the way the Manager came in (MORDECAI_ENTRY, which Get-Mordecai.cmd sets; setup-check.mjs rerunWords holds
// the words, with the Mordecai folder's path in double quotes). Install-Mordecai sets no entry: its words are "double-click
// Install-Mordecai again", as before. Every stop's last sentence takes it.
const again = rerunWords("windows", env.MORDECAI_ENTRY, appDir);
// Microsoft's setup tool, pinned: the one whose code generator writes for the SDK in package.json
// (tests/lint/installer.mjs checks all three installers name the same one, and that it is the version
// package.json lists, so the tool's own package.json edit during registering changes nothing).
const cliPackage = env.MORDECAI_CLI_PACKAGE || "@microsoft/cmr-cli@1.1.0";
const msPath = path.join(tools, "node_modules", ".bin", "ms.cmd");
// Setup's commits are never signed: a computer whose Git signs every commit, with no signer that works here, would stop setup
// at "Couldn't save your copy", and the setup tool's own commit (ms app init) with it. Every Git run from here inherits this.
const gitSettings = /^\d+$/.test(env.GIT_CONFIG_COUNT ?? "") ? Number(env.GIT_CONFIG_COUNT) : 0;
env[`GIT_CONFIG_KEY_${gitSettings}`] = "commit.gpgsign";
env[`GIT_CONFIG_VALUE_${gitSettings}`] = "false";
env.GIT_CONFIG_COUNT = String(gitSettings + 1);
// The original author's app: a copy still carrying this id hasn't been registered as the user's own yet.
const originalAppId = "ae965b09-e8d9-4df7-838a-94b9628c18d7";
// The six connectors every copy needs. Microsoft Copilot Studio is optional: only an organization with its own Gestalt adds it
// (docs/adr/0002), because it is the one connector Microsoft's default allowed list leaves out, so on most organizations adding
// it fails and would stop a default install at its last connector.
const connectors = ["onedriveforbusiness", "excelonlinebusiness", "microsoftforms", "office365", "sharepointonline", "office365users"];
const gestaltConnector = "microsoftcopilotstudio";
const repo = env.MORDECAI_REPO || "parthalon025/mordecai";
const branch = env.MORDECAI_BRANCH || "main";
const versionMatch = fs.existsSync("src/lib/versions.ts")
  ? /version: "(\d+\.\d+\.\d+)"/.exec(fs.readFileSync("src/lib/versions.ts", "utf8"))
  : null;
const appVersion = versionMatch ? versionMatch[1] : "";
const readConfig = () => (fs.existsSync("ms.config.json") ? fs.readFileSync("ms.config.json", "utf8") : "");
// Already registered as this person's own app and published once (installed-version is written after the
// first publish): this run is an update. A first install that stopped after registering runs again as a
// first install: registering is still skipped, and the sharing question still comes.
// Read again after put-back (#348). A first install that adopts an app this account already publishes (the new computer, #349) is
// made an update there.
const updateRule = () =>
  fs.existsSync("ms.config.json") && !readConfig().includes(originalAppId) && fs.existsSync(path.join(tools, "installed-version"));
let isUpdate = updateRule();

// Does this organization have its own Gestalt, so Copilot Studio gets connected? An explicit answer: MORDECAI_GESTALT (1, yes, true
// or on asks for it; anything else, such as 0 or no, doesn't), else the answer remembered in the setup folder ('gestalt': yes or
// no). Nothing is asked: a default install never connects it. install-windows.ps1 and install-mac.sh decide it the same way.
function gestaltAsked() {
  let answer = (env.MORDECAI_GESTALT ?? "").trim().toLowerCase();
  const remembered = path.join(tools, "gestalt");
  if (!answer && fs.existsSync(remembered)) answer = fs.readFileSync(remembered, "utf8").trim().toLowerCase();
  return ["1", "yes", "true", "on"].includes(answer);
}
const wantGestalt = gestaltAsked();

// Is sharing still open? The setup folder's 'share-later' setting, read the way 'gestalt' is: first line, trimmed, any letter case;
// 'yes' only (the 'yes' and line break that INSTALL.md's echo writes work). An update asks the sharing question only then; a first
// install always asks. install-windows.ps1 and install-mac.sh read it the same way.
const shareLaterFile = path.join(tools, SHARE_LATER);
function shareLaterAsked() {
  if (!fs.existsSync(shareLaterFile)) return false;
  return fs.readFileSync(shareLaterFile, "utf8").split(/\r?\n/)[0].trim().toLowerCase() === "yes";
}

// ---- Running programs ----

// Every command goes through cmd.exe (Node runs .cmd files, such as npm and ms, no other way), so each
// argument is quoted. Text a person types loses its quotes and percent signs first (typed()).
const quote = (arg) => `"${String(arg).replace(/"/g, "")}"`;
const typed = (text) => text.replace(/["%]/g, "").trim();

/** Runs a program. mode: "show" (default) shares this window, "quiet" hides its output, "capture" returns it. */
function run(program, args, mode = "show") {
  const stdio = mode === "show" ? "inherit" : mode === "quiet" ? "ignore" : ["inherit", "pipe", "pipe"];
  const result = spawnSync([program, ...args.map(quote)].join(" "), { shell: true, stdio, encoding: "utf8" });
  return { ok: result.status === 0, out: `${result.stdout ?? ""}${result.stderr ?? ""}` };
}
/**
 * Every call to Microsoft's setup tool, each argument written out at the call site: ms("app", "deploy"). Standard input and
 * output stay on this window, where the tool asks its questions and signs in. Its error stream is kept in ms-error.txt in the
 * setup folder: setup-check.mjs tee-errors runs the tool and shows that stream on this window as it comes, so a sign-in link
 * printed while the call waits is seen (ms.read, whose standard output is piped, shows its error stream after the call). When
 * the call failed, said is the line a stop adds after "Microsoft said:" (errorLine in setup-check.mjs), or "" when the tool
 * said nothing a person can use. FORCE_COLOR=1 keeps the tool's errors red in the file, which is how that line is found.
 * ms.read(...) also returns what the tool printed, without colour codes (whether anyone is signed in, the app's link, a
 * share link), and code, the tool's exit code (null when it was stopped by a signal; shareLink reads it). errors is what a failed call printed on its error stream, colour codes and all (registerStop and blockedStop read it).
 * A call (not ms.read) that failed on a certificate Node.js doesn't trust, or couldn't reach the service (toolCause of said: certificate,
 * or unreachable asked as the cause network), gets one more try, as npmCall's does: retryEnv says what to set for the rest of this run
 * (NODE_OPTIONS with the trust option; the proxy this computer is set to use, or the run's own HTTPS_PROXY for the tool, with NO_PROXY and
 * NODE_USE_ENV_PROXY) and the lines to show, the sign-in line too before a repeated auth login. Registering is tried again only while
 * this copy has no ms.config.json. No retry applies to any other line, or when retryEnv finds nothing the run doesn't have yet.
 * ms.list(...) is the new computer's list read (spec #344, #349): the call goes to setup-check.mjs app-list, which runs it under the list's
 * time limit (LIST_WAIT_SECONDS) with its error stream kept in ms-error.txt; out is what app-list printed (the question, or the list-failed
 * line with "Microsoft said:") and code its exit code (0 a question, 1 no app, 3 the read failed). It is never tried again.
 */
function msCall(read, args) {
  for (let tried = false; ; tried = true) {
    const call = msRun(read, args);
    const cause = { certificate: "certificate", unreachable: "network" }[toolCause(call.said)];
    if (call.ok || read || tried || !cause) return call;
    if (args[0] === "app" && args[1] === "init" && fs.existsSync("ms.config.json")) return call;
    const retry = retryEnv("tool", env, { signIn: args[0] === "auth" && args[1] === "login", cause });
    if (!retry) return call;
    applyRetry(retry);
  }
}
// Shows a retry's lines and sets its variables (only names in RETRY_NAMES) in this process for the rest of the run: npm, the setup
// tool, Git and Node.js after it inherit them. Nothing is saved.
function applyRetry(retry) {
  for (const line of retry.says) console.log(line);
  for (const name of RETRY_NAMES) if (name in retry.vars) env[name] = retry.vars[name];
}
// One run of the tool, as msCall describes it.
function msRun(read, args) {
  const errorsFile = path.join(tools, "ms-error.txt");
  // The tool's environment, built from a copy, so the rest of setup (Git, npm, Node.js) keeps CI. CI is left out because the
  // tool reads CI=true (which GitHub Actions and deployment pipelines set) as "sign in as a service principal", and then
  // refuses every call but --version with a service-principal error. In any letter case: the copy is a plain object, where
  // "ci" and "CI" are two keys, and Windows would hand either to the tool as CI.
  const toolEnv = { ...env, FORCE_COLOR: "1" };
  for (const name of Object.keys(toolEnv)) if (name.toUpperCase() === "CI") delete toolEnv[name];
  if (read === "list") {
    const listed = spawnSync(process.execPath, [path.join(here, "setup-check.mjs"), "app-list", "node", errorsFile, msPath, ...args], {
      stdio: ["ignore", "pipe", "inherit"],
      encoding: "utf8",
      env: toolEnv,
    });
    fs.rmSync(errorsFile, { force: true });
    return { ok: listed.status === 0, code: listed.status, out: (listed.stdout ?? "").trimEnd(), said: "", errors: "" };
  }
  const result = read
    ? spawnSync([quote(msPath), ...args.map(quote)].join(" "), {
        shell: true,
        stdio: ["inherit", "pipe", "pipe"],
        encoding: "utf8",
        env: toolEnv,
      })
    : spawnSync(process.execPath, [path.join(here, "setup-check.mjs"), "tee-errors", errorsFile, msPath, ...args], {
        stdio: "inherit",
        env: toolEnv,
      });
  let errors = result.stderr ?? "";
  if (errors) fs.writeSync(2, errors);
  if (!read) {
    errors = fs.existsSync(errorsFile) ? fs.readFileSync(errorsFile, "utf8") : "";
    fs.rmSync(errorsFile, { force: true });
  }
  const ok = result.status === 0;
  return { ok, code: result.status, out: withoutColour(result.stdout ?? ""), said: ok ? "" : errorLine(errors), errors: ok ? "" : errors };
}
// The stop for a setup tool Windows refused to start (blockedToolStop), from what a failed call printed on its error stream: "" when it
// wasn't that refusal, and when the check throws (the stop keeps its own words then).
function blockedStop(errors) {
  try {
    return blockedToolStop(errors, setupFolderShown(env));
  } catch {
    return "";
  }
}
// What a setup tool stop's lead reads (toolStop): the run's variables after any retry (the setup Module reads this computer's proxy
// with them, only when the stop choice needs it).
const toolRun = () => ({ env });
const ms = (...args) => msCall(false, args);
ms.read = (...args) => msCall(true, args);
ms.list = (...args) => msCall("list", args);

// The stop after a failed register or sign-in call (spec #281): msStop reads what the failed call printed on its error stream and gives the
// whole stop, the sentence and its "Microsoft said:" paragraph (the Git Credential Manager stop and the certificate and connection leads
// are its first readings). The shell holds only the fallback clause, used when the check throws.
function moduleStop(step, failed, options) {
  try {
    return msStopText(msStop(step, failed.errors, { platform: "windows", ...options, ...toolRun() }));
  } catch {
    return "";
  }
}

// The registration stop after a failed app init, with an environment ID or without one; its account sentence names the account accountState
// read (#359; usedAccount, below).
const registerStop = (init, withId) => moduleStop("register", init, { withId, account: usedAccount });

// The sign-in stop (spec #281, ticket #294): the step has no path.
const signInStop = (login) => moduleStop("sign-in", login);

const git = (args, mode) => run("git", args, mode);
const npm = (args, mode) => run("npm", args, mode);

/**
 * Setup's upload, one visible git push that sets the upstream: { ok, said }, where said is what Git printed on its error stream.
 * That stream (Git Credential Manager's lines too) shows on this window as it comes and is kept in git-error.txt in the setup
 * folder (setup-check.mjs tee-errors, as for the setup tool), so a stop can say why it failed. Git's own console question for a
 * user name is off (GIT_TERMINAL_PROMPT=0): no one can answer it for Microsoft's host, so a sign-in that didn't finish ends in a
 * stop instead of a wait. Credential Manager's sign-in window is not affected.
 */
function upload(remote) {
  const errorsFile = path.join(tools, "git-error.txt");
  const result = spawnSync(process.execPath, [path.join(here, "setup-check.mjs"), "tee-errors", errorsFile, "git", "push", "-u", remote, "HEAD"], {
    stdio: "inherit",
    env: { ...env, GIT_TERMINAL_PROMPT: "0" },
  });
  const said = fs.existsSync(errorsFile) ? fs.readFileSync(errorsFile, "utf8") : "";
  fs.rmSync(errorsFile, { force: true });
  return { ok: result.status === 0, said };
}

/**
 * The upload's network step (#377, #382): when what Git said (`said`) is a connection that failed or a proxy that refused
 * (gitNetworkCause), retryEnv says whether the upload can go a different way (the proxy this computer is set to use, the addresses it
 * leaves out, with the trust option); applyRetry shows its lines and sets its variables for the rest of the run. true when it did.
 */
function uploadThroughProxy(said) {
  const cause = gitNetworkCause(said);
  const retry = cause ? retryEnv("git", env, { cause }) : null;
  if (!retry) return false;
  applyRetry(retry);
  return true;
}

// The remote setup uploads to: the one this copy's branch tracks, else origin (the name Microsoft's setup tool gives the remote it
// links), else none. Never the first in Git's list, which Git sorts by name: a remote the person added could come first.
function uploadRemote() {
  const lines = (result) => (result.ok ? result.out.split(/\r?\n/).map((line) => line.trim()).filter(Boolean) : []);
  const remotes = lines(git(["remote"], "capture"));
  const [branchName] = lines(git(["symbolic-ref", "--quiet", "--short", "HEAD"], "capture"));
  const [tracked] = branchName ? lines(git(["config", "--get", `branch.${branchName}.remote`], "capture")) : [];
  if (tracked && remotes.includes(tracked)) return tracked;
  return remotes.includes("origin") ? "origin" : "";
}

// ---- Questions, in this window ----

// Reads one typed line straight from the console, so nothing is left reading while a program that
// asks its own questions (the connector picker) has the window.
function readLine() {
  let fd = 0;
  let opened = false;
  if (process.platform === "win32" && process.stdin.isTTY) {
    fd = fs.openSync("\\\\.\\CONIN$", "rs");
    opened = true;
  }
  const bytes = [];
  const one = Buffer.alloc(1);
  try {
    for (;;) {
      let n = 0;
      try {
        n = fs.readSync(fd, one, 0, 1, null);
      } catch (error) {
        if (error.code === "EAGAIN") continue;
        if (error.code === "EOF") break;
        throw error;
      }
      if (n === 0 || one[0] === 0x0a) break;
      if (one[0] !== 0x0d) bytes.push(one[0]);
    }
  } finally {
    if (opened) fs.closeSync(fd);
  }
  return Buffer.from(bytes).toString("utf8").trim();
}

function ask(prompt, fallback = "") {
  process.stdout.write(`\n${prompt}${fallback ? ` [${fallback}]` : ""}: `);
  return readLine() || fallback;
}

function confirm(prompt) {
  process.stdout.write(`\n${prompt} Press Y and Enter for yes, or just Enter for no: `);
  return /^y(es)?$/i.test(readLine());
}

function pressEnter(text) {
  console.log(`\n${text}`);
  process.stdout.write("Press Enter to go on. ");
  readLine();
}

function step(text) {
  console.log(`\n==== ${text}`);
}

// freshStart: running again would stop at the same place (the text says to start over). said: what Microsoft's setup tool
// said when the call before the stop failed (ms(...).said), added after the plain words; nothing when it said nothing.
function stopSetup(text, { freshStart = false, said = "" } = {}) {
  fs.rmSync(path.join(tools, NPM_ERRORS), { force: true }); // npm's error text an npm call kept for its stop (npmCall): the stop's words are made
  console.log(`\nSetup stopped: ${text}${said ? `\n\nMicrosoft said: ${said}` : ""}`);
  if (!freshStart) console.log(`Fix the problem and ${again}: it picks up where it stopped.`);
  process.exit(1);
}

// A question answered with a cancel: setup ends with nothing more changed, in the words the other routes' Cancel uses.
function cancelSetup() {
  console.log("\nSetup cancelled. Nothing more was changed.");
  process.exit(0);
}

const firstUrl = (text) => /https:\/\/[^\s"'<>]+/.exec(text)?.[0] ?? null;

/**
 * Every npm install and npm ci, through one helper (tests/lint/installer.mjs holds the installer to it): `kind` "tool" (Microsoft's
 * setup tool, cliPackage) or "app" (the parts the app is built from), `args` npm's arguments. npm's output stays on this window.
 * Each call runs first exactly as it always did. Returns "" when npm finished, else the stop's whole words (npmStop and npmStopText
 * in setup-check.mjs: what npm reported). When npm fails, its debug log of the call gives the cause (keepNpmLog). A certificate
 * Node.js doesn't trust (a company network that checks secure connections), a connection that failed, or a proxy that refused gets
 * one more try when retryEnv says one applies: it says what to set for the rest of this run (the proxy this computer is set to
 * use, the addresses to leave out of it, NODE_USE_ENV_PROXY, NODE_OPTIONS with the trust option) and the lines to show
 * (applyRetry), and the call runs again through the relay, which keeps npm's error text in npm-error.txt. When no such retry ran
 * for the failure, setup says so (npmRerunLine) and runs the same call once more through the relay, to read what npm says (#331).
 * Never a third run. Nothing is set outside this run. npm-error.txt stays until the stop's exit (stopSetup) removes it: neither
 * this helper nor the relay deletes it on a failure.
 */
function npmCall(kind, args) {
  const errorsFile = path.join(tools, NPM_ERRORS);
  const ask = (key) => npm(["config", "get", key], "capture").out.trim();
  const relay = () =>
    spawnSync(process.execPath, [path.join(here, "setup-check.mjs"), "tee-errors", errorsFile, "npm", ...args], { stdio: "inherit" }).status === 0;
  const since = Date.now();
  let ok = npm(args).ok;
  if (!ok) {
    const cause = keepNpmLog(ask, since, args[0], errorsFile);
    const retry = ["certificate", "network", "proxy-refused"].includes(cause) ? retryEnv("npm", env, { cause }) : null;
    if (retry) applyRetry(retry);
    else console.log(NPM_RERUN_LINE);
    ok = relay();
  }
  if (ok) {
    fs.rmSync(errorsFile, { force: true });
    return "";
  }
  try {
    const errors = fs.existsSync(errorsFile) ? fs.readFileSync(errorsFile, "utf8") : "";
    const folder = kind === "tool" ? tools : appDir;
    return npmStopText("node", npmStop("node", kind, { spec: cliPackage, folder, errors, entry: env.MORDECAI_ENTRY, ask, env }));
  } catch (error) {
    // The stop's words are all the person needs; the fault in making them shows in the window, so it isn't lost.
    console.log(`(setup couldn't read npm's error: ${error.message})`);
    const what = kind === "tool" ? `Microsoft's setup tool (${cliPackage})` : "the parts the app is built from";
    return `Couldn't install ${what}. The lines starting with "npm error" in this window say what went wrong.`;
  }
}

// ---- 2. Microsoft's setup tool (Git and Node.js are ready: install-windows.cmd checked) ----

// The app folder's path (setup-check.mjs folderStopWords, the Module's; spec #304): where the build can't work (an &, a ^ or a ; in
// the path, or a network share) or the setup tool can't start (those characters in the setup folder's path), setup stops here, before it
// installs anything for the app and before every npm call, saying whose move it is and where to move the Mordecai folder. Nothing is shown
// when the path is fine, and a check that throws goes on as today.
{
  let words = "";
  try {
    words = folderStopWords({ app: appDir, setup: tools, user: env.USERPROFILE, drive: env.SystemDrive });
  } catch {
    words = "";
  }
  if (words) stopSetup(words, { freshStart: true });
}

// Git Credential Manager, checked the setup tool's way (gcmStateAnswer, read as every route reads it, gcmReading; spec #369): the tool
// won't register the app without it, so a computer whose Git doesn't use it, or where Windows won't start it, stops here, before the
// setup tool and the sign-in. Windows never downloads it and never sets a helper. Nothing is shown when it is ready, and a check that
// couldn't run (or throws) goes on as today: the tool's own check still stands behind it.
{
  let reading = null;
  try {
    const { status, text } = gcmStateAnswer();
    reading = gcmReading(status, text);
  } catch {
    reading = null;
  }
  if (reading && reading.kind !== "ready") {
    let words = "";
    try {
      words = gcmStop("windows", reading.kind);
    } catch {
      words = "";
    }
    stopSetup(words || "Setup couldn't finish getting ready to sign in. Please open an issue on Mordecai's GitHub page with the text in this window.");
  }
}

// This computer already published Mordecai (setup-check.mjs earlierPublish; spec #344, #347): a run about to register, where the setup
// folder records an earlier publish, asks first, before the setup tool is fetched, so stopping changes nothing here or in Microsoft 365.
// The answers are numbered and Enter takes 1; earlierPublishAct says what the chosen position does: go on (the last answer), put back
// this folder's own ms.config.json from its Git history (the first, when offered; #348: then the update rule is read again and the run
// goes on as an update), or stop as a cancel does. A check that throws goes on as today. secondApp: the Manager chose to make a second
// app, so the new computer's list below is never read (#349).
let secondApp = false;
{
  let question = null;
  try {
    question = earlierPublish({ setupFolder: tools, appFolder: appDir, originalAppId, route: "node" });
  } catch {
    question = null;
  }
  const act = question ? earlierPublishAct(question.answers, Number(ask(numberedQuestion(question), "1")) - 1) : "go-on";
  if (act === "put-back") {
    const done = putBack({ appFolder: appDir, originalAppId });
    if (done.stop) stopSetup(done.stop);
    console.log(done.line);
    isUpdate = updateRule();
  } else if (act !== "go-on") {
    console.log("\nSetup cancelled. Nothing more was changed.");
    process.exit(0);
  }
  secondApp = Boolean(question) && act === "go-on";
}

step("Getting Microsoft's setup tool");
// The tool already in the setup folder must be the one this version needs, with every part it uses at the versions in
// scripts/install/cli/package-lock.json (all old enough for a company package feed): a different one (an earlier Mordecai
// installed the tool under Microsoft's earlier name, or other versions of its parts) is removed, the lock is copied in and
// npm ci installs exactly that. MORDECAI_CLI_PACKAGE names another tool, installed as it is without the lock.
let toolReady;
try {
  toolReady = prepareTool(tools, cliPackage, console.log, env.MORDECAI_CLI_PACKAGE ? null : path.join(here, "cli"));
} catch (error) {
  console.log(error instanceof Error ? error.message : String(error));
  toolReady = "broken";
}
if (toolReady === "stuck") {
  stopSetup(`Couldn't replace Microsoft's setup tool in ${tools}. Close any other window that uses it, then ${again}.`);
}
if (toolReady === "broken") {
  stopSetup(
    "This copy of Mordecai can't install Microsoft's setup tool: the list of the tool's parts in scripts\\install\\cli is missing or was changed. " +
      "The lines above say what is wrong.\nDownload the newest Get-Mordecai.cmd and double-click it.",
    { freshStart: true },
  );
}
if (toolReady === "install") {
  fs.mkdirSync(tools, { recursive: true });
  const stop = npmCall("tool", ["install", "--prefix", tools, cliPackage, "--no-fund", "--no-audit"]);
  if (stop) stopSetup(stop);
} else if (toolReady === "install-locked") {
  const stop = npmCall("tool", ["ci", "--prefix", tools, "--no-fund", "--no-audit", "--ignore-scripts"]);
  if (stop) stopSetup(stop);
}
const toolStarts = ms("--version");
// Windows refusing to start the tool (an AppLocker rule on the setup folder) is Windows' words, for the IT admin: blockedToolStop's stop, no "Microsoft said:".
if (!toolStarts.ok) {
  const blocked = blockedStop(toolStarts.errors);
  if (blocked) stopSetup(blocked);
  stopSetup(toolStop("Microsoft's setup tool didn't start.", "", toolStarts.said, toolRun()), { said: toolStarts.said });
}
// An explicit answer is remembered as soon as it is decided, so a run that stops later (sign-in, a blocked required connector,
// a cancel) and is run again still tries Copilot Studio. The default answer is written once the connectors are done.
if ((env.MORDECAI_GESTALT ?? "").trim()) {
  fs.mkdirSync(tools, { recursive: true });
  fs.writeFileSync(path.join(tools, "gestalt"), wantGestalt ? "yes" : "no");
}

// ---- 3. Sign in ----

step("Signing in to Microsoft 365");
// Microsoft's cmr-cli 1.1.0 answers "auth status" with exit code 0 whether or not anyone is signed in, and says which
// in its --json text (signedOut reads it). A tool that exits 1 when signed out still counts as signed out.
// The sign-in: the words before the browser opens, then the tool's own sign-in. A failed one stops with the sign-in stop.
function signIn() {
  pressEnter('Next, a browser opens. Sign in with your Microsoft 365 work or school account, and leave the browser tab open until it says "You can close this window now". Then come back here.');
  const login = ms("auth", "login");
  if (!login.ok) {
    const stop = signInStop(login);
    if (stop) stopSetup(stop);
    stopSetup(SIGN_IN_FALLBACK, { said: login.said });
  }
}
let authStatus = ms.read("auth", "status", "--json");
if (!authStatus.ok || signedOut(authStatus.out)) {
  signIn();
  authStatus = ms.read("auth", "status", "--json");
} else if (!fs.existsSync("ms.config.json") || readConfig().includes(originalAppId)) {
  // The tool already holds an account this run didn't sign in, and this copy isn't registered as the Manager's own yet (the test
  // registering uses below): setup shows the account before registering with it (spec #354, ticket #356), in the Module's words
  // (accountState, accountWords). An update and a rerun after registering never ask. Only the answer 2 signs out: an empty answer, the
  // end of input or anything else goes on with the account. Several accounts with none chosen: only Y or yes signs them out, and
  // anything else cancels, as Cancel does on the other routes.
  const held = accountState(authStatus.out);
  const kind = ["named", "several"].includes(held.state) ? held.state : "unnamed";
  const { question, options } = accountWords(kind, held.account);
  let useOther;
  if (kind === "several") {
    useOther = confirm(question.join("\n"));
    if (!useOther) cancelSetup();
  } else {
    useOther = ask([...question, ...options.map((option, i) => `  ${i + 1}  ${option}`), "Type 1 or 2"].join("\n"), "1") === "2";
  }
  if (useOther) {
    // The tool signs out every account it holds (it takes no account): then the new sign-in is the one it uses. A sign-out that failed
    // says so in this window and goes on, because the tool makes a new sign-in the active account.
    step("Signing every account out of Microsoft's setup tool");
    if (!ms("auth", "logout").ok) console.log(accountWords("logout-failed").question.join("\n"));
    signIn();
    authStatus = ms.read("auth", "status", "--json");
  }
}
// The account the words before the upload name, so Git's own sign-in uses the same one: the account the tool reports as active
// (read once more after a sign-in). Empty when it names none, and the words say which account to use.
const account = activeAccount(authStatus.out);
// The account the register and connector stops name (spec #354, ticket #359): the one accountState reads, "" when it names none.
const usedAccount = accountState(authStatus.out).account;

// ---- 4. Register the app as yours ----

if (readConfig().includes(originalAppId)) fs.rmSync("ms.config.json"); // registering below writes this copy's own

if (!fs.existsSync(".git")) {
  step("Preparing this folder");
  if (!git(["init", "-q", "-b", "main"]).ok) {
    // A Git before 2.28 refuses -b: then the stop names the version found and the one Mordecai needs (gitFloorStop). It already
    // ends with how to run setup again (the entry's phrase, or "run setup again"), so it takes no second re-run line (freshStart).
    const tooOld = gitFloorStop(git(["--version"], "capture").out, { platform: "windows", entry: env.MORDECAI_ENTRY, folder: appDir });
    if (tooOld) stopSetup(tooOld, { freshStart: true });
    stopSetup("Couldn't prepare this folder with Git.");
  }
}
if (!git(["config", "user.email"], "capture").out.trim()) {
  git(["config", "user.name", "Mordecai setup"]);
  git(["config", "user.email", "mordecai-setup@users.noreply.localhost"]);
}
// Saves everything in the folder to Git. A failed add or commit stops here, in plain words with the first line git said
// (which names the file it couldn't write, as with a leftover .git/index.lock): nothing goes on to the upload or the publish.
function commitAll(message) {
  let result = git(["add", "-A"], "capture");
  if (result.ok) {
    if (result.out.trim()) console.log(result.out.trimEnd()); // git's warnings
    if (!git(["diff", "--cached", "--quiet"], "quiet").ok) result = git(["commit", "-q", "--no-verify", "-m", message], "capture");
  }
  if (!result.ok) {
    console.log(result.out.trimEnd());
    // The line Git names the cause on starts with error: or fatal:; a warning (CRLF, say) can come before it.
    const lines = result.out.split(/\r?\n/);
    const said = lines.find((line) => /^(error|fatal):/.test(line)) ?? lines.find((line) => line.trim());
    stopSetup(
      `Couldn't save your copy. Close any other program that has the Mordecai folder open.${said ? ` Git said: ${said.trim()}` : ""}`,
    );
  }
}
commitAll("Mordecai as downloaded");

if (!fs.existsSync("ms.config.json")) {
  const name = typed(ask("What should the app be called? People see this name when they open it", "Mordecai")) || "Mordecai";
  const envId = ask(
    "Did your IT admin give you an environment ID for Mordecai? Paste it here.\n" +
      "If not, just press Enter: Mordecai goes in your own developer environment",
  ).replace(/[^A-Za-z0-9-]/g, "");

  // A new computer, or a second publisher (spec #344, #349): with no earlier publish recorded (and not after Make a second app), setup
  // asks Microsoft which apps this account can update in that environment, before it registers. The Module reads the list and words
  // everything (app-list, downloadWords, downloadStop, adopt); this shell prints it and acts on the chosen answer's number. A failed or
  // slow list is one line and registering goes on; no app asks nothing; 1 (Enter) registers as today, and an answer that is no number
  // listed cancels. On a pick: the words before the download, the download into an empty folder in the temporary folder, then adopt,
  // which lays this release over the download and writes its ms.config.json last. The rest of the run is then an update of that app.
  if (!secondApp) {
    const listed = envId
      ? ms.list("app", "list", "--json", "--permission", "edit", "--environment-id", envId)
      : ms.list("app", "list", "--json", "--permission", "edit");
    const [answersText = "", appsText = "", ...textParts] = listed.out.split(/\r?\n\r?\n/);
    const answers = answersText.split(/\r?\n/);
    const apps = appsText.split(/\r?\n/);
    if (listed.code === 3 && listed.out.trim()) console.log(`\n${listed.out.trim()}`);
    else if (listed.code === 0 && textParts.length && answers.length === apps.length + 1) {
      const picked = Number(ask(numberedQuestion({ text: textParts.join("\n\n"), answers }), "1"));
      if (!Number.isInteger(picked) || picked < 1 || picked > answers.length) cancelSetup();
      if (picked > 1) {
        const line = apps[picked - 2];
        const space = line.indexOf(" ");
        const pickedId = line.slice(0, space);
        const pickedName = line.slice(space + 1);
        console.log(`\n${downloadWords(pickedName, "node", account)}`);
        step(`Downloading ${pickedName} from Microsoft`);
        const download = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-download-"));
        const clone = envId
          ? ms("app", "clone", "--app", pickedId, "--environment-id", envId, download)
          : ms("app", "clone", "--app", pickedId, download);
        if (!clone.ok) {
          let stop = "";
          try {
            stop = downloadStop(pickedName, "node", clone.said);
          } catch {
            stop = "";
          }
          fs.rmSync(download, { recursive: true, force: true });
          if (stop) stopSetup(stop, { freshStart: true });
          stopSetup(`Couldn't download ${pickedName} from Microsoft.`, { said: clone.said });
        }
        // adopt removes the download folder on every outcome; a stop is the not-a-copy stop or the couldn't-write stop.
        const adopted = adopt({ download, appFolder: appDir, name: pickedName, route: "node" });
        if (adopted.stop) stopSetup(adopted.stop, { freshStart: true });
        // The download's Git history came with it, without this folder's own Git settings: setup's commits still need a name.
        if (!git(["config", "user.email"], "capture").out.trim()) {
          git(["config", "user.name", "Mordecai setup"]);
          git(["config", "user.email", "mordecai-setup@users.noreply.localhost"]);
        }
        isUpdate = true;
      }
    }
  }

  if (!isUpdate) {
    step(`Registering ${name} in your Microsoft 365`);
    if (envId) {
      const init = ms("app", "init", "--display-name", name, "--repo", "native", "--environment-id", envId);
      if (!init.ok) {
        const stop = registerStop(init, true);
        if (stop) stopSetup(stop);
        stopSetup(REGISTER_FALLBACK, { said: init.said });
      }
    } else {
      const init = ms("app", "init", "--display-name", name, "--repo", "native");
      if (!init.ok) {
        const stop = registerStop(init, false);
        if (stop) stopSetup(stop);
        stopSetup(REGISTER_FALLBACK, { said: init.said });
      }
    }
  }
}

// ---- 5. Connectors ----

/** Copies ms.config.json and generated into the setup folder: returns what puts them back as they are now, or null when the copy failed. */
function copyConnections() {
  const copy = path.join(tools, "before-again");
  try {
    fs.rmSync(copy, { recursive: true, force: true });
    fs.mkdirSync(copy, { recursive: true });
    fs.cpSync("ms.config.json", path.join(copy, "ms.config.json"));
    fs.cpSync("generated", path.join(copy, "generated"), { recursive: true });
  } catch {
    return null;
  }
  return () => {
    fs.rmSync("generated", { recursive: true, force: true });
    fs.cpSync(path.join(copy, "generated"), "generated", { recursive: true });
    fs.cpSync(path.join(copy, "ms.config.json"), "ms.config.json");
  };
}

const config = readConfig();
// The connectors this copy already holds when the run begins, by the loop's own test and read before it adds any: an update connects one
// of them once more when an action Mordecai calls is still left out of it (below).
const held = [...connectors, gestaltConnector].filter((c) => new RegExp(`"(shared_)?${c}"`).test(config));
const toConnect = connectors.filter((c) => !held.includes(c));
// Last, so a refusal never holds back a required connector. A connection a copy already has is never removed.
if (wantGestalt && !held.includes(gestaltConnector)) toConnect.push(gestaltConnector);
let gestaltOff = false;
let gestaltSaid = "";
if (toConnect.length > 0) {
  const connecting =
    toConnect.length > 1 ? `${toConnect.length} Microsoft services, one at a time` : toConnect[0] === gestaltConnector ? "Microsoft Copilot Studio" : "1 Microsoft service";
  pressEnter(
    `Next, Mordecai connects to ${connecting}.\n` +
      "For each one, this window asks which connection to use. Use the arrow keys and Enter to choose a new connection " +
      "(or your existing one, if it lists one). If a browser opens, sign in there.",
  );
  for (const c of toConnect) {
    step(`Connecting ${c}`);
    const added = ms("app", "add", "data-source", "--connector", `shared_${c}`, "--as", "action");
    if (added.ok) continue;
    if (c === gestaltConnector) {
      // Optional: Microsoft's default allowed list leaves Copilot Studio out. Everything else works without it.
      gestaltOff = true;
      gestaltSaid = added.said;
      console.log(
        "Ask Gestalt is off: Microsoft didn't connect Microsoft Copilot Studio (your organization may not allow it). Mordecai works fully without it, so setup goes on.",
      );
      continue;
    }
    // The connector sentence, then the account sentence that names the account the app was registered with (accountTail, #359).
    const connectorStop = toolStop(`Couldn't connect ${c}.`, "If the message says it's blocked by policy, ask your IT admin to allow that connector.", added.said, toolRun());
    stopSetup(`${connectorStop} ${accountTail("connect", usedAccount)}`, { said: added.said });
  }
}
// Remembered, so an update asks for the same: yes tries Copilot Studio again (once Microsoft allows it, it connects).
fs.mkdirSync(tools, { recursive: true });
fs.writeFileSync(path.join(tools, "gestalt"), wantGestalt ? "yes" : "no");
// An update connects a held connector once more when the connector code still lacks an action Mordecai calls (a data policy left it out),
// in case IT has allowed it since (setup-check.mjs actionsConnectors names the connectors, actionsAgain and actionsAgainFailed say the
// words). Once per connector per run, with the call the loop above uses; a first install, and one run again after it stopped, never get
// here (isUpdate is false: the policy has not changed). Before each call the registration and the connector code are copied into the setup
// folder, so a failed call puts them back as they were before that call (not as downloaded: a connector this run just added stays) and
// goes on.
if (isUpdate && held.length > 0) {
  const { ids, status } = actionsConnectors(appDir, held);
  if (status === 1) {
    for (const again of ids) {
      step(`Connecting ${again} again`);
      console.log(actionsAgain(again));
      const putBack = copyConnections();
      if (!ms("app", "add", "data-source", "--connector", `shared_${again}`, "--as", "action").ok) {
        putBack?.();
        console.log(actionsAgainFailed(again));
      }
      fs.rmSync(path.join(tools, "before-again"), { recursive: true, force: true });
    }
  }
}

// Does the connector code still hold every action Mordecai calls? A data policy can leave single actions out of it while the tool exits 0
// (setup-check.mjs actionsCheck says the words; this shell holds none of them). They show here and again in the closing message. Exit 2
// is one line for this window only; a missing action never stops setup.
const shown = [];
const actionsStatus = actionsCheck(appDir, (line) => {
  console.log(line);
  shown.push(line);
});
const actionsSaid = actionsStatus === 1 ? shown : [];

// ---- 6. Build and publish ----

step("Building the app (a few minutes)");
// The connector code in generated must be written for the SDK in package.json. Code an earlier Mordecai
// connected imports the SDK under Microsoft's earlier name: prepareSdk converts it and says so here.
// Code for any other package can't be built, and running the installer again keeps that code, so the
// only way on is a fresh start.
const sdkReady = prepareSdk(appDir);
if (sdkReady === "stuck") {
  stopSetup(
    `Couldn't change the connector code in ${appDir}. Close any program that has files in the Mordecai folder open, then ${again}.`,
  );
}
if (sdkReady !== "fits") {
  stopSetup(
    "This folder was set up by a different version of Microsoft's setup tool, so the app can't be built from it.\n" +
      `Delete this folder:\n${appDir}\nand the setup folder:\n${tools}\nThen download Get-Mordecai.cmd again and double-click it.`,
    { freshStart: true },
  );
}
const appStop = npmCall("app", ["install", "--no-fund", "--no-audit"]);
if (appStop) stopSetup(appStop);
if (!npm(["run", "build"]).ok) {
  stopSetup("The app didn't build. Please open an issue on Mordecai's GitHub page with the text in this window.");
}

step("Saving your copy");
commitAll("Set up Mordecai");
const remote = uploadRemote();
if (!remote) {
  stopSetup("Microsoft didn't link a place to keep this app's code. Please open an issue on Mordecai's GitHub page with the text in this window.");
}
// Git may ask for a sign-in of its own here, in Git Credential Manager's small window, which nothing before has mentioned. Said
// first: on a first install before the upload starts (Enter goes on), one line on an update (a sign-in Git saved may have expired).
// The words are setup-check.mjs's uploadWords, the same on every route.
if (isUpdate) console.log(uploadWords("update", "this window", account).join(" "));
else pressEnter(uploadWords("first", "this window", account).join("\n"));
// One more upload when what Git said calls for it: first the network step (uploadThroughProxy: Git couldn't connect or a proxy refused,
// and the computer's proxy is a way the push didn't go; once it applied, never again), else setup-check.mjs uploadRetry, given the kinds
// already made (each once a run, never after the sign-in window was closed), after the wait it names. The stop reads the run's proxy
// variables.
const retried = [];
let throughProxy = false;
for (;;) {
  const pushed = upload(remote);
  if (pushed.ok) break;
  if (!throughProxy && uploadThroughProxy(pushed.said)) {
    throughProxy = true;
    continue;
  }
  const retry = uploadRetry(pushed.said, retried);
  if (!retry) stopSetup(uploadStop(pushed.said, account, { env }));
  retried.push(retry.kind);
  console.log(retry.says);
  if (retry.wait) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, retry.wait * 1000);
}

step("Publishing");
const deploy = ms("app", "deploy");
if (!deploy.ok) stopSetup(toolStop("Publishing didn't finish.", "", deploy.said, toolRun()), { said: deploy.said });

let url = firstUrl(ms.read("app", "play", "--no-browser").out);

// ---- 7. Updates ----

// The Update Mordecai icon runs a copy of the app's own Get-Mordecai.cmd, which finds PowerShell
// blocked, or unwilling to run the setup script, and updates without it. It is the text
// install-windows.ps1 writes, byte for byte. The update it starts writes this file again while it
// runs, and cmd reads on in a running batch file at its old byte count: older icons land in the
// colons and end the way their own text ended, and this one hands off in one parenthesised line,
// which cmd reads whole before it runs (the installer lint's twenty-second rule). When the recorded folder is gone it stops with
// Get-Mordecai.cmd's three lines; when only the copy fails, with its own one line (#345; the lint holds both).
const updater = [
  "@echo off",
  "rem Downloads the newest Mordecai and publishes it. Made by the Mordecai installer.",
  "rem The update writes this file again while it runs: older icons land in the colons below.",
  "goto run",
  "::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::",
  "::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::",
  "::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::",
  "::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::",
  "::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::",
  "::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::",
  "if not defined RUN (echo. & pause & exit /b)",
  'if not "%RUN:mordecai-update-=%"=="%RUN%" del "%RUN%" 2>nul',
  "exit /b",
  ":run",
  "setlocal",
  "rem app-dir is UTF-8: without this, a folder name with accents is read wrongly and the copy fails.",
  "chcp 65001 >nul",
  'if defined MORDECAI_SETUP_DIR (set "TOOLS=%MORDECAI_SETUP_DIR%") else (set "TOOLS=%LOCALAPPDATA%\\MordecaiSetup")',
  'set /p APPDIR=<"%TOOLS%\\app-dir"',
  'if not exist "%APPDIR%\\" goto gone',
  'set "RUN=%TEMP%\\mordecai-update-%RANDOM%.cmd"',
  'copy /y "%APPDIR%\\Get-Mordecai.cmd" "%RUN%" >nul',
  "if errorlevel 1 goto missing",
  '(call "%RUN%" & del "%RUN%" 2>nul & exit /b)',
  ":gone",
  'echo Setup stopped: Mordecai isn\'t in "%APPDIR%" any more.',
  "echo If you moved that folder, double-click Install-Mordecai in the folder you moved it to: it updates the app you already published and remembers the new place, so Update Mordecai works again.",
  "echo If you deleted it, double-click Uninstall Mordecai, then install Mordecai the way you did the first time. If setup then lists an app you published before, choose it to keep its link; otherwise it makes a new app, with a new link.",
  "pause",
  "exit /b",
  ":missing",
  'echo Setup stopped: couldn\'t start the update from "%APPDIR%". Download Get-Mordecai.cmd again: see INSTALL.md.',
  "pause",
  "",
].join("\r\n");

function writeIfChanged(file, text) {
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === text) return;
  fs.writeFileSync(file, text);
}

// The Desktop folder, wherever Windows keeps it (often inside OneDrive). reg.exe runs by its full path in the system folder: a bare
// name would find a reg.exe in the current folder or earlier on PATH first (#377).
function desktopFolder() {
  const key = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders";
  const result = spawnSync(regExe(env), ["query", key, "/v", "Desktop"], { encoding: "utf8" });
  const value = /Desktop\s+REG_(?:EXPAND_)?SZ\s+(.+)/.exec(result.stdout ?? "")?.[1]?.trim();
  if (!value) return path.join(env.USERPROFILE || "", "Desktop");
  return value.replace(/%([^%]+)%/g, (whole, name) => env[name] ?? whole);
}

step("Setting up updates");
// Each part runs on its own, so a refusal in one never skips another: the setup folder's own files, then the Desktop copies, then the
// Start menu copies. `updates` holds what each made (made, denied, missing or failed) and the one line Windows said; every word about it
// comes from setup-check.mjs updatesWords, from what was made. This route sets up no weekly check (it needs PowerShell scripts).
const updates = { files: "made", programs: "made", desktop: "made", weekly: "not-offered", said: {} };
// The part's state for a write that threw: a refusal (EPERM, EACCES) is denied, a folder that is gone missing, anything else failed.
const stateOf = (error) => (["EPERM", "EACCES"].includes(error?.code) ? "denied" : error?.code === "ENOENT" ? "missing" : "failed");
const firstLine = (error) => String(error instanceof Error ? error.message : error).split(/\r?\n/).find((line) => line.trim())?.trim() ?? "";
function failPart(part, error) {
  updates[part] = stateOf(error);
  if (updates[part] === "failed" || part === "files") updates.said[part] = firstLine(error);
}
let icons = {};
try {
  fs.mkdirSync(tools, { recursive: true });
  // installed-version is this folder's versions.ts: exactly what was downloaded (a release's tag names
  // the same version). branch is where updates come from before the first release exists.
  const settings = { "installed-version": appVersion, "app-dir": appDir, repo, branch };
  for (const [name, value] of Object.entries(settings)) fs.writeFileSync(path.join(tools, name), value);
  // The Uninstall Mordecai icon is a copy of the app's own Uninstall-Mordecai.cmd. It works without
  // PowerShell, and runs from a temporary copy of itself, so it can remove the folder it's in.
  const uninstaller = fs.readFileSync(path.join(appDir, "Uninstall-Mordecai.cmd"), "utf8");
  icons = { "Update Mordecai.cmd": updater, "Uninstall Mordecai.cmd": uninstaller };
  for (const [name, text] of Object.entries(icons)) writeIfChanged(path.join(tools, name), text);
} catch (error) {
  failPart("files", error);
}
if (updates.files === "made") {
  // The desktop and the Start menu. MORDECAI_SHORTCUT_DIR stands in for both (the installer harness, tests/installer).
  const shortcuts = env.MORDECAI_SHORTCUT_DIR;
  const folders = {
    desktop: shortcuts ? path.join(shortcuts, "Desktop") : desktopFolder(),
    programs: shortcuts ? path.join(shortcuts, "Programs") : path.join(env.APPDATA || "", "Microsoft", "Windows", "Start Menu", "Programs"),
  };
  for (const [part, folder] of Object.entries(folders)) {
    if (!folder || !fs.existsSync(folder)) {
      updates[part] = "missing";
      continue;
    }
    try {
      for (const [name, text] of Object.entries(icons)) writeIfChanged(path.join(folder, name), text);
    } catch (error) {
      failPart(part, error);
    }
  }
}
const warning = updatesWords("warning", "windows", tools, "node.exe", updates);
if (warning) console.log(warning);
for (const line of updatesWords("closing", "windows", tools, "node.exe", updates)) console.log(line);
if (updates.files === "made") console.log("The weekly check for new versions needs PowerShell scripts, so it isn't set up on this computer.");

// ---- 8. Sharing ----

// A first install always asks. An update asks only when sharing is still open: the 'share-later' setting reads yes.
const askedShare = !isUpdate || shareLaterAsked();
let sharedWith = "";
let linkMade = false;
let shareFailed = false;
// A refused share leaves sharing open: the setting reads yes (the bare word, no line break), so the next update asks again.
const markShareLater = () => fs.writeFileSync(shareLaterFile, "yes");
if (askedShare) {
  // Asks for the addresses and shares with them. A refused share writes the setting first, so a window closed on the stop loses nothing:
  // the next update asks about sharing again. Sets sharedWith when it worked, shareFailed when it was refused; an empty list does neither.
  const shareWithPeople = () => {
    const emails = typed(ask("Type their work emails, separated by commas")).replace(/\s/g, "");
    if (!emails) return;
    step(`Sharing with ${emails}`);
    const shared = ms("app", "share", emails);
    if (!shared.ok) {
      shareFailed = true;
      markShareLater();
      console.log(`\n${shareStop("people", shared.said, emails, "node")}\n`);
    } else {
      shareFailed = false;
      sharedWith = emails;
    }
  };
  const who = ask(
    "Mordecai is published. Who else should be able to open it?\n" +
      "Each person who opens it gets their own private Mordecai: their data stays in their own OneDrive.\n" +
      "  1  Just me for now\n" +
      "  2  Specific people (you type their work emails)\n" +
      "  3  Anyone in my organization who has the link\n" +
      "Type 1, 2 or 3",
    "1",
  );
  if (who === "2") {
    shareWithPeople();
  } else if (who === "3") {
    step("Creating a link for your organization");
    const call = ms.read("app", "share", "link", "create");
    console.log(call.out);
    // The exit code is read right after the call. A link counts as made only when the call exited 0 and printed an address that is
    // not the app's own link (the Module's shareLink): the app's own link is never presented as one to share.
    const made = shareLink(call.out, call.code, url ?? "");
    if (made) {
      url = made;
      linkMade = true;
    } else {
      // Nobody is added yet: the setting first, then the stop and the offer, as the other routes do.
      shareFailed = true;
      markShareLater();
      console.log(`\n${shareStop("link", call.said, "", "node")}`);
      if (confirm(SHARE_OFFER_QUESTION)) shareWithPeople();
    }
  }
  // The question is answered (Just me, a cancel and an empty list count): setup stops asking. A share that failed leaves it for the next update.
  if (!shareFailed) fs.rmSync(shareLaterFile, { force: true });
}
// Who can open the link, in the Module's words: the state is what this run did.
const closingState = shareState({ linkMade, sharedWith, failed: shareFailed, update: isUpdate });

// ---- 9. Done ----

if (url) spawnSync("clip", { input: url, shell: true });
step("Done");
const version = appVersion ? ` ${appVersion}` : "";
console.log(
  isUpdate
    ? `Mordecai${version} is published. Everyone who uses it gets this version the next time they open it.`
    : "Mordecai is published.",
);
// The sentence before the link and the paragraph after it come from the Module.
const shareWords = shareClosing(closingState, sharedWith, Boolean(url));
if (url) console.log(`${shareWords.before}\n${url}`);
if (shareWords.after) console.log(`\n${shareWords.after}`);
// Ask Gestalt needs the connector and an agent named in gestalt.config.json (read when the app is built): say which is still missing.
const agentNamed = wantGestalt && gestaltNamed(appDir);
if (gestaltOff) {
  const missing = agentNamed ? "allow that connector" : `allow that connector, and put your agent in gestalt.config.json in ${appDir}`;
  console.log(
    `\nAsk Gestalt is off: Microsoft didn't connect Microsoft Copilot Studio. Everything else in Mordecai works. Ask your IT admin to ${missing}, then update Mordecai to turn Ask Gestalt on.${gestaltSaid ? `\n\nMicrosoft said: ${gestaltSaid}` : ""}`,
  );
} else if (wantGestalt && !agentNamed) {
  console.log(`\nMicrosoft Copilot Studio is connected. To turn on Ask Gestalt, put your agent in gestalt.config.json in ${appDir}, then update Mordecai.`);
}
if (actionsSaid.length > 0) console.log(`\n${actionsSaid.join("\n")}`);
console.log(
  "\nThe first time you open it, Mordecai asks where your company file is. Ask your Company admin, or see step 7 in INSTALL.md." +
    "\nTip: in Microsoft Edge, choose ... > Apps > Install this site as an app, to give Mordecai its own icon.",
);
if (confirm("Open Mordecai now?")) {
  if (url) run("start", ["", url]);
  else ms("app", "play");
}
process.exit(0);
