#!/usr/bin/env node
// A stand-in for Microsoft's ms CLI (@microsoft/cmr-cli 1.1.0) for the installer harness (tests/installer/run.ps1),
// which installs it through MORDECAI_CLI_PACKAGE. It never reaches Microsoft: it logs every call and does just enough
// of what the installers read back (ms.config.json, a git remote, exit codes, a URL), and the two edits the real CLI
// makes to the app's files: "app init" writes the CLI into package.json's devDependencies, and "app add data-source"
// regenerates generated/ for its SDK (imports of "@microsoft/cmr-apps/data").
// The harness packs it under the name and version the installers pin (New-FakeMsPackage), so the installers' check of
// the setup folder sees the tool they ask for; --version, the devDependency and the SDK follow that name.
//
// Environment (the harness sets these):
//   FAKE_MS_LOG         JSON lines, one per call: { at, argv, cwd, exit, ...what it did }
//   FAKE_MS_STATE       folder for the sign-in flag (default: the log's folder)
//   FAKE_MS_REMOTES     folder for the bare git repositories "app init" links (default: <state>\remotes)
//   FAKE_MS_SIGNED_IN   1: already signed in before the first call
//   FAKE_MS_AUTH_STYLE  cmr-1.1.0 (default): "auth status" exits 0 whether or not anyone is signed in, as the real 1.1.0
//                       does (AuthStatus-*.js prints a warning and returns; with --json it prints
//                       {"success":true,"signedIn":...,"activeAccount":...,"accounts":[...]}). A command that needs a
//                       token then signs in on its own when interactive.
//                       exit-code: exits 1 when signed out, as an earlier tool did; the installers still sign in then.
//   FAKE_MS_INTERACTIVE 1 (default) or 0: whether the real CLI would count this as interactive (stdin a console).
//   FAKE_MS_FAIL        comma list of calls that fail: version, auth-status, login, init, data-source,
//                       data-source:<connector>, deploy, play, share, link. A failure is printed the way the real tool prints
//                       one (fail() below): the message in red on the error stream, for deploy a "Details:" line after it, then
//                       a "Session ID" line.
//   FAKE_MS_WINDOW      a folder the harness answers in (Invoke-Installer -WindowChecks). "auth login", "app init" and
//                       "app add data-source" print a window check line on standard output and wait for the harness to
//                       answer that it saw the line in the black window while the call was running. They record stdout:
//                       "window" (answered), "console" (a real console) or "redirected" (no answer: the installer took
//                       standard output away from the window, where the real tool's prompts and sign-in would never reach
//                       the person).
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { styleText } from "node:util";

const env = process.env;
const argv = process.argv.slice(2);
const logFile = env.FAKE_MS_LOG || path.join(os.tmpdir(), "mordecai-fake-ms.log");
const stateDir = env.FAKE_MS_STATE || path.dirname(logFile);
const remotesDir = env.FAKE_MS_REMOTES || path.join(stateDir, "remotes");
const signedInFile = path.join(stateDir, "fake-ms-signed-in");
const fails = new Set((env.FAKE_MS_FAIL || "").split(",").map((s) => s.trim()).filter(Boolean));
const authStyle = env.FAKE_MS_AUTH_STYLE || "cmr-1.1.0";
const interactive = env.FAKE_MS_INTERACTIVE !== "0" && !argv.includes("--non-interactive");
const CONFIG = "ms.config.json";
const URL_BASE = "https://apps.fake-ms.invalid";
const BOOLEAN_FLAGS = new Set(["no-browser", "json", "non-interactive", "open-browser", "force-reauth", "help", "version"]);
// This package's own name and version, as the harness packed it.
const self = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
// The SDK this CLI's code generator writes for: managed-apps-cli wrote @microsoft/managed-apps, cmr-cli writes
// @microsoft/cmr-apps (scripts/install/setup-check.mjs, CODEGEN_PARTNER).
const SDK = self.name === "@microsoft/managed-apps-cli" ? "@microsoft/managed-apps" : "@microsoft/cmr-apps";

// "app add data-source --connector shared_x --as action" -> words [app, add, data-source], flags { connector, as }
const words = [];
const flags = {};
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith("--")) {
    const [name, inline] = a.slice(2).split(/=(.*)/s);
    if (inline !== undefined) flags[name] = inline;
    else if (!BOOLEAN_FLAGS.has(name) && i + 1 < argv.length && !argv[i + 1].startsWith("--")) flags[name] = argv[++i];
    else flags[name] = true;
  } else {
    words.push(a);
  }
}

const extra = {};
function finish(code, ...lines) {
  for (const line of lines) (code === 0 ? process.stdout : process.stderr).write(`${line}\n`);
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  fs.appendFileSync(logFile, `${JSON.stringify({ at: new Date().toISOString(), argv, cwd: process.cwd(), exit: code, ...extra })}\n`);
  process.exit(code);
}

// A failed command, printed as cmr-cli 1.1.0 prints one (its Cli-*.js catch): the message in red on the error stream, a
// "Details: <server message>" line when the service gave one, then "Session ID: <id>", each a print of its own through
// Node's colour helper, which drops the colour on a stream that isn't a console unless FORCE_COLOR is set. Exit code 1.
function fail(message, details = "") {
  const red = (text) => process.stderr.write(`${styleText("red", text, { stream: process.stderr })}\n`);
  red(message);
  if (details) red(`Details: ${details}`);
  red(`Session ID: ${crypto.randomUUID()}`);
  finish(1);
}

// Where this call's standard output goes: a real "console"; the harness's black window ("window": the harness answered
// the window check line printed here, FAKE_MS_WINDOW); "redirected" (no answer within 10 s: what was printed never reached
// the window while the call ran); or "unknown" (no harness). The identity of a pipe can't be told on Windows (Node.js gives
// a handle's number, which differs in a child that inherits the same pipe), so the harness is asked whether it saw the line.
const WINDOW_CHECK_SECONDS = 10;
function stdoutIs() {
  if (process.stdout.isTTY) return "console";
  if (!env.FAKE_MS_WINDOW) return "unknown";
  const id = crypto.randomUUID().replace(/-/g, "");
  fs.writeSync(1, `(fake ms: window check ${id})\n`);
  const answer = path.join(env.FAKE_MS_WINDOW, id);
  const pause = new Int32Array(new SharedArrayBuffer(4));
  for (let waited = 0; waited < WINDOW_CHECK_SECONDS * 1000; waited += 100) {
    if (fs.existsSync(answer)) return "window";
    Atomics.wait(pause, 0, 0, 100);
  }
  return "redirected";
}

const readConfig = () => (fs.existsSync(CONFIG) ? JSON.parse(fs.readFileSync(CONFIG, "utf8")) : null);
const writeConfig = (config) => fs.writeFileSync(CONFIG, `${JSON.stringify(config, null, 2)}\n`);
const isSignedIn = () => env.FAKE_MS_SIGNED_IN === "1" || fs.existsSync(signedInFile);
const signIn = () => {
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(signedInFile, "harness@contoso.example\n");
};
const git = (args, cwd = process.cwd()) => spawnSync("git", args, { cwd, encoding: "utf8" });

// A command that needs a token. The real CLI signs in on its own (a browser opens) when interactive, and refuses when not.
function needToken() {
  if (isSignedIn()) return;
  if (!interactive) {
    fail("You are not signed in. Interactive sign-in is required, but the CLI is running in non-interactive mode. Run `ms auth login` to sign in, then retry.");
  }
  extra.implicitSignIn = true;
  signIn();
  process.stdout.write("Opening your browser to sign in - complete the sign-in there to continue... (fake: signed in)\n");
}

function needConfig() {
  const config = readConfig();
  if (!config) fail(`${CONFIG} is required. Run this command from a directory created by \`ms app create\`.`);
  return config;
}

// What the real "app init" does to package.json: the CLI goes into devDependencies at its own version, and the CLI
// under its earlier name comes out. Written only when that changes something, in npm's shape (2 spaces, sorted keys).
// Returns "unchanged", "changed" or "none" (no package.json).
function recordSelf() {
  if (!fs.existsSync("package.json")) return "none";
  const text = fs.readFileSync("package.json", "utf8");
  const manifest = JSON.parse(text);
  const dev = { ...manifest.devDependencies, [self.name]: self.version };
  if (self.name !== "@microsoft/managed-apps-cli") delete dev["@microsoft/managed-apps-cli"];
  manifest.devDependencies = Object.fromEntries(Object.keys(dev).sort((a, b) => a.localeCompare(b, "en")).map((k) => [k, dev[k]]));
  const next = `${JSON.stringify(manifest, null, 2)}\n`;
  if (next === text) return "unchanged";
  fs.writeFileSync("package.json", next);
  return "changed";
}

// What the real code generator leaves in generated/: every service imports this CLI's SDK. Returns the files changed.
function regenerate() {
  const changed = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (/\.ts$/.test(e.name)) {
        const text = fs.readFileSync(full, "utf8");
        const next = text.replace(/(['"])@microsoft\/[^'"/]+\/data\1/g, (_, q) => `${q}${SDK}/data${q}`);
        if (next !== text) {
          fs.writeFileSync(full, next);
          changed.push(path.relative(process.cwd(), full).split(path.sep).join("/"));
        }
      }
    }
  };
  if (fs.existsSync("generated")) walk("generated");
  return changed;
}

const verb = words.join(" ");

if (flags.version === true || verb === "version") {
  if (fails.has("version")) fail("The fake ms CLI was told to fail (FAKE_MS_FAIL=version).");
  finish(0, `${self.version} (mordecai-fake-ms)`);
}

if (flags.help === true || words.length === 0) {
  finish(0, "ms (mordecai-fake-ms): a stand-in for Microsoft's CLI, used by tests/installer. Commands: auth status|login, app init|add data-source|deploy|play|share.");
}

if (verb === "auth status") {
  if (fails.has("auth-status")) fail("The fake ms CLI was told to fail (FAKE_MS_FAIL=auth-status).");
  const account = { username: "harness@contoso.example", homeAccountId: "fake-home-account" };
  extra.signedIn = isSignedIn();
  if (authStyle === "cmr-1.1.0" && flags.json === true) {
    finish(0, JSON.stringify({ success: true, signedIn: extra.signedIn, activeAccount: extra.signedIn ? account : null, accounts: extra.signedIn ? [{ ...account, isActive: true }] : [] }));
  }
  if (extra.signedIn) finish(0, `Signed in as ${account.username} (account ID: ${account.homeAccountId})`);
  finish(authStyle === "cmr-1.1.0" ? 0 : 1, "Not signed in. Run `ms auth login` to authenticate.");
}

if (verb === "auth login") {
  extra.stdout = stdoutIs();
  if (fails.has("login")) fail("AADSTS50020: User account from identity provider does not exist in tenant (fake, FAKE_MS_FAIL=login).");
  signIn();
  finish(0, "Signed in as harness@contoso.example");
}

if (verb === "app init") {
  extra.stdout = stdoutIs();
  needToken();
  if (fails.has("init")) fail("The environment is not enabled for Copilot Managed Runtime (fake, FAKE_MS_FAIL=init).");
  if (readConfig()) fail(`${CONFIG} already exists in this directory. Use a new directory or delete the existing config.`);
  const appId = crypto.randomUUID();
  const environmentId = typeof flags["environment-id"] === "string" ? flags["environment-id"] : "00000000-0000-0000-0000-00000fa4e0e1";
  writeConfig({
    appDisplayName: typeof flags["display-name"] === "string" ? flags["display-name"] : "Untitled",
    appId,
    buildEntryPoint: "index.html",
    buildPath: "dist",
    connectionReferences: {},
    environmentId,
    repositoryId: crypto.randomUUID(),
    version: "0.0",
  });
  // The real CLI provisions a platform-managed git repository and points "origin" at it; a local bare one stands in.
  fs.mkdirSync(remotesDir, { recursive: true });
  const bare = path.join(remotesDir, `${appId}.git`);
  git(["init", "--bare", "-q", bare], remotesDir);
  if (!fs.existsSync(".git")) git(["init", "-q"]);
  if (git(["remote", "get-url", "origin"]).status === 0) git(["remote", "set-url", "origin", bare]);
  else git(["remote", "add", "origin", bare]);
  Object.assign(extra, { appId, remote: bare, environmentId, packageJson: recordSelf() });
  finish(0, "A new platform-managed git repo will be provisioned and linked to the app.", "Configured the platform-managed git remote and credentials.", `Created ${CONFIG} for ${flags["display-name"]}.`);
}

if (verb === "app add data-source") {
  extra.stdout = stdoutIs();
  needToken();
  const config = needConfig();
  const api = typeof flags.connector === "string" ? flags.connector : "";
  const name = api.replace(/^shared_/, "");
  extra.connector = name;
  if (!name) fail("--connector is required.");
  if (fails.has("data-source") || fails.has(`data-source:${name}`)) {
    fail(`The API '${api}' is blocked by your organization's data loss prevention (DLP) policy (fake, FAKE_MS_FAIL=data-source).`);
  }
  // The shape the repository's own ms.config.json has, which the installers' "already connected" check reads.
  config.connectionReferences ??= {};
  config.connectionReferences[crypto.randomUUID()] = {
    dataSets: {},
    dataSources: [name],
    displayName: name,
    id: `/providers/Microsoft.PowerApps/apis/${api}`,
  };
  writeConfig(config);
  extra.regenerated = regenerate();
  finish(0, `Added data source '${name}' (${flags.as || "action"}).`);
}

if (verb === "app deploy") {
  needToken();
  const config = needConfig();
  const head = git(["rev-parse", "HEAD"]).stdout.trim();
  const remote = git(["remote", "get-url", "origin"]).stdout.trim();
  const pushed = remote ? git(["--git-dir", remote, "cat-file", "-e", `${head}^{commit}`]).status === 0 : false;
  const built = fs.existsSync(path.join(config.buildPath || "dist", config.buildEntryPoint || "index.html"));
  Object.assign(extra, { head, pushed, built, appId: config.appId });
  if (fails.has("deploy")) {
    fail("Deployment failed: the service returned 500 Internal Server Error (fake, FAKE_MS_FAIL=deploy).", "The app package was refused by the service (fake).");
  }
  if (!built) fail(`Build output '${config.buildPath || "dist"}' not found. Run your build first.`);
  finish(0, `Deployed ${config.appDisplayName}.`, `Play URL: ${URL_BASE}/play/${config.appId}`);
}

if (verb === "app play") {
  const config = needConfig();
  if (fails.has("play")) fail("The fake ms CLI was told to fail (FAKE_MS_FAIL=play).");
  // Never opens a browser; a call without --no-browser is logged so a check can flag it.
  extra.wouldOpenBrowser = flags["no-browser"] !== true;
  finish(0, `Play URL: ${URL_BASE}/play/${config.appId}`);
}

if (verb === "app share link create") {
  needToken();
  const config = needConfig();
  if (fails.has("link")) fail("The fake ms CLI was told to fail (FAKE_MS_FAIL=link).");
  finish(0, `Share link created for '${config.appDisplayName}'. Share URL:`, `${URL_BASE}/share/${config.appId}`);
}

if (words[0] === "app" && words[1] === "share") {
  needToken();
  needConfig();
  extra.shareWith = words.slice(2).join(" ");
  if (fails.has("share")) fail("The fake ms CLI was told to fail (FAKE_MS_FAIL=share).");
  finish(0, `Shared with ${extra.shareWith}.`);
}

finish(2, `Unknown command for mordecai-fake-ms: ${argv.join(" ")}`);
