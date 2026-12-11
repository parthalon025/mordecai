// The Mac installer harness's moving parts: the sandbox, the release zip, the stand-in setup tool package, the environment the
// installer runs in, the stand-in programs first on its PATH, the pseudo-terminal it runs in, the guard on the real computer,
// and the checks. mac-run.mjs strings them together per scenario (mac-scenarios.mjs). See tests/README.md, "Installer harness (macOS)".
// It does what tests/installer/harness.psm1 does for Windows, in Node: that module loads UI Automation and user32.dll. The stand-in setup tool (fake-ms) and the setup-check logic are Node already and are reused as they are.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { FAKE_GIT, GIT_TRACE2_ENV_VARS, PATH_GIT_MODES, otherHelpers, pushRoute, tracedPushes } from "./fake-git.mjs";
import { CHIPS, CURL_MODES, CURL_NETWORKS, XCODE_SELECT_MODES } from "./mac-standin.mjs";
import { HARNESS_MAC_PROXY_SETTINGS } from "./proxy-samples.mjs";
import { trustsComputerCertificates } from "../../scripts/install/setup-check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, "..", "..");
export const STANDIN = path.join(HERE, "mac-standin.mjs");
export const FAKE_NPM = path.join(HERE, "fake-npm.mjs");
export const ORIGINAL_APP_ID = "ae965b09-e8d9-4df7-838a-94b9628c18d7";
// The six connectors every install needs. Microsoft Copilot Studio is the seventh and optional (MORDECAI_GESTALT=1, docs/adr/0002).
export const CONNECTORS = ["onedriveforbusiness", "excelonlinebusiness", "microsoftforms", "office365", "sharepointonline", "office365users"];
export const GESTALT_CONNECTOR = "microsoftcopilotstudio";
export const TOOL_LOCK_PATH = "scripts/install/cli/package-lock.json";
export const CONTRACT_PATH = "scripts/install/cli/contract.json";
export const FAKE_LINK = /^https:\/\/apps\.fake-ms\.invalid\//;
// The one address the Update Mordecai icon asks for, and the file of the working tree that answers it.
export const GETTER_FILE = "scripts/install/get-mordecai.sh";
const LAUNCH_AGENT = "Library/LaunchAgents/com.mordecai.update-check.plist";

// ---- Where it may run ----

/** Why the runner refuses to start here, or null on macOS. A Linux or Windows run must never pass for a Mac one. */
export function platformProblem(platform = process.platform) {
  return platform === "darwin" ? null : `this runner starts only on macOS, and this computer is ${platform}: a run here would not be a Mac run`;
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const readJsonLines = (file, skip = 0) =>
  fs.existsSync(file)
    ? fs.readFileSync(file, "utf8").split("\n").filter((l) => l.trim()).slice(skip).map((l) => JSON.parse(l))
    : [];
export const countLines = (file) => readJsonLines(file).length;
/** The stand-in Git host's log lines for phase `run` (1, 2, ...): the host writes the run as it read it from its words file, a string. */
export const hostCallsFor = (file, run) => readJsonLines(file).filter((c) => String(c.run) === String(run));
export { readJsonLines };
// Built from the escape character (no control characters in a regex literal: eslint's no-control-regex).
const ESC = String.fromCharCode(27);
const ANSI = new RegExp(`${ESC}\\[[0-9;?]*[ -/]*[@-~]`, "g");
export const stripAnsi = (text) => text.replace(ANSI, "");
const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null);
export const setting = (sandbox, name) => read(path.join(sandbox.setup, name))?.trim() ?? null;
const real = (p) => {
  try {
    return fs.realpathSync(p);
  } catch {
    return p;
  }
};

// ---- Sandbox ----

export function harnessRoot() {
  return process.env.MORDECAI_MAC_HARNESS_DIR || path.join(os.tmpdir(), "mordecai-mac-harness");
}

/** Logs and kept evidence of runs older than $days days, so the root doesn't grow for ever (the npm cache stays). */
export function removeOldHarnessFiles(root = harnessRoot(), days = 14) {
  if (!fs.existsSync(root)) return;
  const cutoff = Date.now() - days * 86400000;
  for (const name of fs.readdirSync(root)) {
    if (name === "npm-cache") continue;
    const full = path.join(root, name);
    if (fs.statSync(full).mtimeMs < cutoff) {
      giveBackWrite(path.join(full, "home", "Desktop"));
      fs.rmSync(full, { recursive: true, force: true });
    }
  }
}

export function appVersion(repo = REPO_ROOT) {
  const m = fs.readFileSync(path.join(repo, "src/lib/versions.ts"), "utf8").match(/version: "(\d+\.\d+\.\d+)"/);
  if (!m) throw new Error("No version in src/lib/versions.ts.");
  return m[1];
}

/** The setup tool the Mac installer installs by default (install-mac.sh's CLI_PACKAGE fallback), as the installer lint reads it. */
export function pinnedCli(repo = REPO_ROOT) {
  const text = fs.readFileSync(path.join(repo, "scripts/install/install-mac.sh"), "utf8");
  const m = text.match(/CLI_PACKAGE="\$\{MORDECAI_CLI_PACKAGE:-(@?[^@"}]+)@(\d+\.\d+\.\d+)\}"/);
  if (!m) throw new Error("No pinned default setup tool (name@1.2.3) in scripts/install/install-mac.sh.");
  return { name: m[1], version: m[2] };
}

/** A new, numbered sandbox: <root>/<scenario>-<n>, with a fresh Mac user's home inside it (Desktop, Documents, Downloads). */
export function newSandbox(scenario, root = harnessRoot()) {
  fs.mkdirSync(root, { recursive: true });
  let dir;
  for (let n = 1; ; n++) {
    dir = path.join(root, `${scenario}-${n}`);
    if (fs.existsSync(`${dir}.log`)) continue;
    try {
      fs.mkdirSync(dir);
      break;
    } catch {
      continue;
    }
  }
  dir = real(dir);
  const home = path.join(dir, "home");
  const harness = path.join(dir, "harness");
  const sb = {
    dir,
    root,
    log: `${path.join(root, path.basename(dir))}.log`,
    home,
    desktop: path.join(home, "Desktop"),
    tmp: path.join(dir, "tmp"),
    setup: path.join(home, ".mordecai-setup"),
    launchAgent: path.join(home, LAUNCH_AGENT),
    harness,
    bin: path.join(harness, "bin"),
    msLog: path.join(harness, "fake-ms.jsonl"),
    npmLog: path.join(harness, "fake-npm.jsonl"),
    npmCache: path.join(root, "npm-cache"),
    // The stand-in Git Credential Manager's and Git host's logs (fake-git.mjs), Git's trace, and the host's address once it runs.
    gcmLog: path.join(harness, "fake-gcm.jsonl"),
    gitHostLog: path.join(harness, "fake-git-host.jsonl"),
    gitTrace: path.join(harness, "git-trace.txt"),
    // Git's event trace (GIT_TRACE2_EVENT): which proxy variables each push ran with (#382, pushProxyProblems).
    gitTrace2: path.join(harness, "git-trace2.jsonl"),
    gitHost: null,
    // The download stand-in (prepareDownloads): the folder MORDECAI_DOWNLOAD_DIR names, and the list MORDECAI_DOWNLOADS names.
    downloads: path.join(dir, "downloads"),
    downloadsList: path.join(harness, "downloads.txt"),
  };
  for (const d of [sb.desktop, path.join(home, "Documents"), path.join(home, "Downloads"), sb.tmp, sb.harness, sb.bin, sb.npmCache]) fs.mkdirSync(d, { recursive: true });
  // What an uninstall must leave alone: a file on the Desktop and one in the home folder that are not Mordecai's.
  fs.writeFileSync(path.join(sb.desktop, "Shopping list.txt"), "milk\n");
  fs.writeFileSync(path.join(home, "Notes.txt"), "not Mordecai's\n");
  return sb;
}

export function removeSandbox(sandbox) {
  // The desktop-unwritable set-up step took the Desktop's write permission away: give it back (its recorded mode) before deleting.
  if (sandbox.desktopMode !== undefined) giveBackWrite(sandbox.desktop, sandbox.desktopMode);
  for (let i = 0; i < 5; i++) {
    fs.rmSync(sandbox.dir, { recursive: true, force: true });
    if (!fs.existsSync(sandbox.dir)) return true;
  }
  return false;
}

/**
 * Gives a folder its owner's write permission back (`mode` is the mode it had, else 0o755), so it can be deleted. Does nothing for a
 * folder that isn't there. A run that was killed before its removal leaves a read-only Desktop; the next run's clean-up calls this too.
 */
export function giveBackWrite(dir, mode = 0o755) {
  try {
    if (fs.statSync(dir).isDirectory()) fs.chmodSync(dir, mode | 0o200);
  } catch {
    /* not there */
  }
}

/** What a red run keeps for a person without a Mac: the stand-ins' records, beside the log (the sandbox itself is large). */
export function keepEvidence(sandbox) {
  const to = path.join(sandbox.root, `${path.basename(sandbox.dir)}.evidence`);
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(sandbox.harness)) {
    if (/\.(jsonl|json|txt)$/.test(name)) fs.copyFileSync(path.join(sandbox.harness, name), path.join(to, name));
  }
  return to;
}

// ---- What the Manager downloads ----

const git = (args, options = {}) => execFileSync("git", ["-C", REPO_ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...options }).trim();

/**
 * The working tree (tracked and untracked files, minus .gitignore) as a zip, the way release.yml makes Mordecai.zip with git
 * archive. A throwaway index keeps the repository's own index untouched. `replace`: repository paths whose content in the zip comes
 * from another file (the setup tool's lock that resolves the tool to the stand-in's package file).
 */
export function makeReleaseZip({ destination, prefix, scratch, replace = {} }) {
  const index = path.join(scratch, "archive-index");
  const env = { ...process.env, GIT_INDEX_FILE: index };
  try {
    git(["read-tree", "HEAD"], { env });
    git(["add", "-A", "--", ".", ":(exclude).claude"], { env });
    for (const [rel, file] of Object.entries(replace)) {
      const blob = git(["hash-object", "-w", "--path", rel, "--", file], { env });
      git(["update-index", "--add", "--cacheinfo", `100644,${blob},${rel}`], { env });
    }
    const tree = git(["write-tree"], { env });
    git(["archive", "--format=zip", `--prefix=${prefix}/`, "-o", destination, tree], { env });
  } finally {
    fs.rmSync(index, { force: true });
  }
  return destination;
}

/**
 * The npm that comes with the Node.js running this: next to node on Windows (node_modules/npm), one folder up on a Mac or Linux
 * (lib/node_modules/npm), or wherever the npm command next to node really lives.
 */
export function npmCliPath(nodeExecPath = process.execPath) {
  const nodeDir = path.dirname(nodeExecPath);
  const candidates = [path.join(nodeDir, "node_modules", "npm", "bin", "npm-cli.js"), path.join(nodeDir, "..", "lib", "node_modules", "npm", "bin", "npm-cli.js")];
  const link = path.join(nodeDir, "npm");
  if (fs.existsSync(link)) candidates.push(fs.realpathSync(link));
  const found = candidates.find((c) => fs.existsSync(c));
  if (!found) throw new Error(`No npm next to ${nodeExecPath} (looked in ${candidates.join(", ")}).`);
  return found;
}

/**
 * The stand-in setup tool laid out in `folder` as the package of the tool it stands in for: tests/installer/fake-ms with its
 * package.json renamed to `name` and `version`, and the contract snapshot added (contract.json, which FAKE_MS_CONTRACT names). The
 * harness packs it (makeFakeMsPackage); the routing exec Adapter (routing-exec.mjs) lays it in a setup folder as npm ci would.
 */
export function layFakeMs(folder, { name, version }) {
  fs.rmSync(folder, { recursive: true, force: true });
  fs.cpSync(path.join(HERE, "fake-ms"), folder, { recursive: true });
  const contract = path.join(REPO_ROOT, CONTRACT_PATH);
  if (!fs.existsSync(contract)) throw new Error(`${CONTRACT_PATH} is missing: make it with node scripts/ms-contract.mjs.`);
  fs.copyFileSync(contract, path.join(folder, "contract.json"));
  const manifestPath = path.join(folder, "package.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  manifest.name = name;
  manifest.version = version;
  manifest.files = [...manifest.files, "contract.json"];
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  return folder;
}

/**
 * The stand-in setup tool as a package file, so the installer's `npm ci --prefix` copies it like a registry download. It is packed
 * under the name and version the installer pins, so setup-check.mjs sees the tool it asks for; the contract snapshot goes into the
 * package, and FAKE_MS_CONTRACT names the copy npm installs in the setup folder.
 */
export function makeFakeMsPackage(destination, npmCache) {
  const source = layFakeMs(path.join(destination, "fake-ms"), pinnedCli());
  const out = spawnSync(process.execPath, [npmCliPath(), "pack", source, "--pack-destination", destination, "--silent"], { encoding: "utf8", env: { ...process.env, npm_config_cache: npmCache } });
  const name = (out.stdout || "").trim().split("\n").pop()?.trim();
  const file = name ? path.join(destination, name) : "";
  if (out.status !== 0 || !file || !fs.existsSync(file)) throw new Error(`npm pack of tests/installer/fake-ms failed: ${out.stderr}`);
  fs.rmSync(source, { recursive: true, force: true });
  return file;
}

/**
 * The setup tool's lock as the release zip carries it in the sandbox: scripts/install/cli/package-lock.json with the tool itself
 * resolved to the stand-in's package file (its checksum, its `ms` command), every other part as locked. So npm ci installs the real
 * parts the lock names and the stand-in in place of the tool.
 */
export function makeToolLock(sandbox, fakePackage) {
  const pin = pinnedCli();
  const lock = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, TOOL_LOCK_PATH), "utf8"));
  const entry = lock.packages[`node_modules/${pin.name}`];
  if (!entry || entry.version !== pin.version) throw new Error(`${TOOL_LOCK_PATH} doesn't lock ${pin.name} ${pin.version}.`);
  const fake = JSON.parse(fs.readFileSync(path.join(HERE, "fake-ms", "package.json"), "utf8"));
  entry.resolved = `file:${real(fakePackage)}`;
  entry.integrity = `sha512-${crypto.createHash("sha512").update(fs.readFileSync(fakePackage)).digest("base64")}`;
  entry.bin = fake.bin;
  entry.engines = fake.engines;
  const dir = path.join(sandbox.harness, "tool-lock");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "package-lock.json");
  fs.writeFileSync(file, `${JSON.stringify(lock, null, 2)}\n`);
  return file;
}

/**
 * The parts of the setup folder's tree (npm's record, node_modules/.package-lock.json) that differ from a lock: another version, a
 * locked part that isn't there (optional ones, built for other computers, aside) or a part it doesn't name. The same rule as treeDrift
 * in scripts/install/setup-check.mjs. null when npm left no record.
 */
export function toolTreeDrift(setup, lockFile) {
  const record = path.join(setup, "node_modules", ".package-lock.json");
  if (!fs.existsSync(record)) return null;
  const installed = JSON.parse(fs.readFileSync(record, "utf8")).packages ?? {};
  const locked = JSON.parse(fs.readFileSync(lockFile, "utf8")).packages ?? {};
  const drift = [];
  for (const [k, v] of Object.entries(locked)) {
    if (!k || v.link) continue;
    if (!(k in installed)) {
      if (!v.optional) drift.push(`${k} missing`);
    } else if (installed[k].version !== v.version) drift.push(`${k} ${installed[k].version}, not ${v.version}`);
  }
  for (const k of Object.keys(installed)) if (k && !(k in locked)) drift.push(`${k} not in the lock`);
  return drift;
}

// ---- The environment the installer sees ----

const SYSTEM_PATH = ["/usr/bin", "/bin", "/usr/sbin", "/sbin"];

/** The first folder on the runner's PATH that holds git, or null. */
function findGitDir(base = process.env) {
  for (const d of (base.PATH ?? "").split(path.delimiter)) {
    if (d && (fs.existsSync(path.join(d, "git")) || fs.existsSync(path.join(d, "git.exe")))) return d;
  }
  return null;
}

/**
 * What a Manager's Terminal gives an installer, built, not inherited: HOME and TMPDIR in the sandbox, PATH = the stand-ins, then
 * Node's folder, then the system folders (so `bash` is the system's 3.2), then Git's, the npm cache, the stand-in setup tool's
 * settings and the scenario's own variables. Nothing else comes from the runner: no CI, GITHUB_*, RUNNER_*, MORDECAI_*, npm_config_*,
 * GIT_*, GCM_*. Git runs cut off from this Mac's own Git settings, as on Windows (harness.psm1 New-ChildEnvironment): no system
 * settings (Apple's Git keeps its keychain helper there; the user's are the sandbox's, through HOME), Git Credential Manager's prompts
 * off as a backstop, and every program Git starts traced, so a run that reached any credential helper but the stand-in is red
 * (credentialHelperProblems); Git's event trace records every Git run's proxy variables (GIT_TRACE2_EVENT, GIT_TRACE2_ENV_VARS: #382,
 * pushProxyProblems). The stand-in setup tool links the copy to the stand-in Git host and writes the stand-in helper into the
 * copy's own settings (fake-git.mjs). A null value in `extra` removes the variable. `noNode` (a Mac with no Node.js, spec #361): neither
 * the runner's Node.js folder nor the folder of the runner's Git (which may sit beside a Node.js) is on PATH; the phase's Git comes
 * from the stand-in Git wrapper in `pathFirst`, which runs the runner's own by its full path.
 */
export function buildEnvironment({ sandbox, extra = {}, pathFirst, toolContract, base = process.env, nodeExecPath = process.execPath, noNode = false }) {
  const gitDir = noNode ? null : findGitDir(base);
  const dirs = [...pathFirst, ...(noNode ? [] : [path.dirname(nodeExecPath)]), ...SYSTEM_PATH, ...(gitDir ? [gitDir] : [])];
  const env = {
    HOME: sandbox.home,
    TMPDIR: `${sandbox.tmp}/`,
    USER: base.USER || "runner",
    LOGNAME: base.USER || "runner",
    SHELL: "/bin/zsh",
    TERM: "xterm-256color",
    LANG: "en_US.UTF-8",
    PATH: [...new Set(dirs)].join(":"),
    npm_config_cache: sandbox.npmCache,
    npm_config_update_notifier: "false",
    FAKE_MS_LOG: sandbox.msLog,
    FAKE_MS_STATE: sandbox.harness,
    FAKE_MS_REMOTES: path.join(sandbox.harness, "remotes"),
    FAKE_MS_CONTRACT: toolContract,
    FAKE_NPM_LOG: sandbox.npmLog,
    MAC_HARNESS_DIR: sandbox.harness,
    GIT_CONFIG_NOSYSTEM: "1",
    GCM_INTERACTIVE: "never",
    FAKE_GIT,
  };
  if (sandbox.gitTrace) env.GIT_TRACE = sandbox.gitTrace;
  if (sandbox.gitTrace2) env.GIT_TRACE2_EVENT = sandbox.gitTrace2;
  env.GIT_TRACE2_ENV_VARS = GIT_TRACE2_ENV_VARS;
  if (sandbox.gitHost) env.FAKE_GIT_HOST = sandbox.gitHost;
  for (const [k, v] of Object.entries(extra)) {
    if (v === null || v === undefined) delete env[k];
    else env[k] = String(v);
  }
  return env;
}

// ---- The platform's Git host and Git Credential Manager (fake-git.mjs) ----

/**
 * Starts the stand-in Git host for one scenario run, on a port of its own that every phase keeps (a copy's remote names it), and sets
 * sandbox.gitHost to its address. Returns the host's process: stop it with stopFakeGitHost.
 */
export async function startFakeGitHost(sandbox) {
  const urlFile = path.join(sandbox.harness, "fake-git-host.url");
  const err = fs.openSync(path.join(sandbox.harness, "fake-git-host.err.txt"), "w");
  const child = spawn(process.execPath, [FAKE_GIT, "host", sandbox.harness], { stdio: ["ignore", "ignore", err], env: { PATH: process.env.PATH ?? "" } });
  fs.closeSync(err);
  for (let i = 0; i < 150 && !fs.existsSync(urlFile); i++) await sleep(100);
  if (!fs.existsSync(urlFile)) {
    child.kill();
    throw new Error(`The stand-in Git host didn't start (fake-git.mjs host; see ${path.join(sandbox.harness, "fake-git-host.err.txt")}).`);
  }
  sandbox.gitHost = fs.readFileSync(urlFile, "utf8").trim();
  return child;
}

export function stopFakeGitHost(child) {
  if (child && child.exitCode === null && !child.killed) child.kill();
}

/**
 * What the stand-in Git host does in this run of the scenario: the run's number, its FAKE_MS_FAIL words (upload-401, upload-check, ...),
 * and how its inspecting proxy answers each CONNECT (the phase's proxyAnswer: refuse or sign-in; "" refuses, as it always did).
 */
export function setFakeGitHostRun(sandbox, run, fail = "", proxy = "") {
  fs.writeFileSync(path.join(sandbox.harness, "fake-git-host.txt"), `${run}\n${fail}\n${proxy}\n`);
}

/**
 * The credential helpers Git ran that aren't the stand-in, from Git's trace: a run that reached one would have opened a real sign-in
 * window or used the Mac's own keychain. A launcher the harness wrote in the sandbox (writeGcmLauncher) is the stand-in. Returns the
 * failures.
 */
export function credentialHelperProblems(sandbox) {
  const trace = read(sandbox.gitTrace);
  return trace === null ? [] : otherHelpers(trace, [sandbox.dir]).map((h) => `Git ran a credential helper other than the stand-in: ${h}`);
}

// ---- Git Credential Manager on the sandbox's Mac (the phase key gcm) ----

/** What the stand-in launcher answers to --version: the real program's form, three numbers, "+", a build id. */
export const GCM_STANDIN_VERSION = "2.6.1+3fe4d8c5b2e1a0f9c8d7e6b5a4f3e2d1c0b9a8f7";
/**
 * The phase key gcm: set-up (default) the launcher on PATH and Git set to use it; not-set-up the launcher on PATH, in a folder whose
 * name has a space, and no helper setting; wont-run a launcher on PATH without execute permission, Git set to use it; none no launcher
 * and no setting, a Mac with Apple's Git only (the runner refuses the phase where a Git Credential Manager is reachable).
 */
export const GCM_MODES = ["set-up", "not-set-up", "wont-run", "none"];

/** The helper value that runs a program through the shell: "!", then its full path in single quotes, each ' written as '\''. */
export const shellHelper = (file) => `!'${file.replaceAll("'", "'\\''")}'`;

/**
 * The stand-in Git Credential Manager's launcher, named as the real program, in `dir`: a bash script that answers --version in the real
 * form and hands get, store and erase to the stand-in helper (fake-git.mjs credential). `executable` false leaves it without execute
 * permission (gcm wont-run). Returns its path.
 */
export function writeGcmLauncher(dir, { executable = true, version = GCM_STANDIN_VERSION, nodeExecPath = process.execPath } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "git-credential-manager");
  fs.writeFileSync(file, gcmLauncherText({ version, nodeExecPath }));
  fs.chmodSync(file, executable ? 0o755 : 0o644);
  return file;
}

/** The launcher's text (writeGcmLauncher, and the download stand-in's archive, gcmArchive). */
export function gcmLauncherText({ version = GCM_STANDIN_VERSION, nodeExecPath = process.execPath } = {}) {
  const q = (s) => `'${s.replaceAll("'", "'\\''")}'`;
  return [
    "#!/bin/bash",
    "# The stand-in Git Credential Manager's launcher (tests/installer, mac-harness.mjs writeGcmLauncher). It never signs in anywhere.",
    'case "$1" in',
    `  --version) echo ${q(version)} ;;`,
    `  get|store|erase) exec ${q(nodeExecPath)} ${q(FAKE_GIT)} credential "$1" ;;`,
    '  *) echo "The stand-in Git Credential Manager (tests/installer) answers --version, get, store and erase only." >&2; exit 2 ;;',
    "esac",
    "",
  ].join("\n");
}

/**
 * Puts the sandbox's Mac in the phase's Git Credential Manager state (GCM_MODES): writes the launcher and the sandbox's own Git settings
 * file (its home's .gitconfig, which only the harness writes: an empty credential.helper entry, then the launcher's shell helper), or
 * removes that file. Returns the folders the phase puts first on PATH.
 */
export function prepareGcm(sandbox, mode = "set-up") {
  if (!GCM_MODES.includes(mode)) throw new Error(`Unknown gcm mode '${mode}' (${GCM_MODES.join(", ")}).`);
  const settings = path.join(sandbox.home, ".gitconfig");
  fs.rmSync(settings, { force: true });
  if (mode === "none") return [];
  const dir = path.join(sandbox.harness, { "set-up": "gcm", "not-set-up": "gcm launcher", "wont-run": "gcm-wont-run" }[mode]);
  const launcher = writeGcmLauncher(dir, { executable: mode !== "wont-run" });
  if (mode !== "not-set-up") {
    const value = shellHelper(launcher).replaceAll("\\", "\\\\").replaceAll('"', '\\"');
    fs.writeFileSync(settings, `[credential]\n\thelper =\n\thelper = "${value}"\n`);
  }
  return [dir];
}

/**
 * The phase keys gcmLauncher and gcmOwn: Git's trace in the sandbox (none counts as no sign-in) must show Git ran the launcher in
 * `launcherDir` (the stand-in's folder in the harness folder, or setup's own copy in the setup folder) for a sign-in (get), the way a
 * helper value in the "!" form runs it: a run_command line that holds the launcher's full path and ends with get (Git's trace quotes the
 * command again, so the path's own quotes come back as '\''). Reads the trace here, as credentialHelperProblems does, so the runner names
 * only the sandbox and the folder. Returns the failure, or none.
 */
export function launcherRanProblems(sandbox, launcherDir) {
  const launcher = `${launcherDir}/git-credential-manager`; // the Mac's path, also where the self-test runs on Windows
  // A path with a ' comes back quoted twice: the helper value's '\'' and the trace's own quoting of that.
  const requoted = `'${launcher.replaceAll("'", "'\\''")}'`.replaceAll("'", "'\\''");
  const ran = (read(sandbox.gitTrace) ?? "").split(/\r?\n/).some((line) => /\brun_command:/.test(line) && (line.includes(launcher) || line.includes(requoted)) && /\sget'?\s*$/.test(line));
  return ran ? [] : [`Git's trace shows no sign-in through the launcher in the folder "${path.basename(launcherDir)}"`];
}

/**
 * Before a gcm none phase: any git-credential-manager (or -core) the setup tool could reach, looked for its way, on the phase's PATH or
 * in its Git's exec-path (`execPath`, from `git --exec-path` in the phase's environment). The refusal names each, or null when none.
 */
export function gcmNoneRefusal(env, execPath, exists = fs.existsSync) {
  const found = [];
  for (const name of ["git-credential-manager", "git-credential-manager-core"]) {
    for (const dir of (env.PATH ?? "").split(path.delimiter).filter(Boolean)) if (exists(path.join(dir, name))) found.push(path.join(dir, name));
    if (execPath && exists(path.join(execPath, name))) found.push(path.join(execPath, name));
  }
  return found.length
    ? `this gcm none phase could reach a Git Credential Manager (${[...new Set(found)].join(", ")}), so the setup tool would run a real one: run it on a Mac without one`
    : null;
}

/** Git's exec-path in an environment, or null when `git --exec-path` fails or prints nothing. */
export function gitExecPath(env) {
  const r = spawnSync("git", ["--exec-path"], { encoding: "utf8", env });
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : null;
}

// ---- The download stand-in (spec #369 seam 2): a local folder feeds setup's download, through the two levers (docs/adr/0021) ----

/** The repository's downloads list: what setup may download, one line per program and chip (docs/adr/0021). */
export const DOWNLOADS_LIST = "scripts/install/downloads.txt";
/**
 * The phase key gcmDownload: good (default) the pinned file name in the sandbox's download folder, a .tar.gz holding the stand-in
 * launcher reporting the listed version, listed with its real hash. Each other variant changes only what it names, for this chip's line:
 * file-missing the archive isn't in the folder; wrong-hash the list's hash is another one; no-chip-line the list has no line for this
 * chip; short-hash the list's hash is 63 characters; bad-archive the file isn't a .tar.gz (listed with its real hash); not-a-program
 * the archive's program isn't a program; other-version its program reports another version.
 */
export const DOWNLOAD_VARIANTS = ["good", "file-missing", "wrong-hash", "no-chip-line", "short-hash", "bad-archive", "not-a-program", "other-version"];

export const sha256 = (data) => crypto.createHash("sha256").update(data).digest("hex");

/** The lines the repository's downloads list pins for one program: { program, version, chip, hash, file }. */
export function pinnedDownloads(program, repo = REPO_ROOT) {
  return fs
    .readFileSync(path.join(repo, DOWNLOADS_LIST), "utf8")
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.startsWith("#"))
    .map((l) => {
      const [p, version, chip, hash, file] = l.trim().split(" ");
      return { program: p, version, chip, hash, file };
    })
    .filter((l) => l.program === program);
}

/**
 * This Mac's chip, read the installer's way: `sysctl -n hw.optional.arm64` first (1 on Apple silicon, under Rosetta too), then
 * `uname -m`. `answers` holds the two programs' output; without it they are asked (another system answers from Node's own arch).
 */
export function runnerChip(answers = null) {
  const a = answers ?? (process.platform === "darwin"
    ? { sysctl: spawnSync("sysctl", ["-n", "hw.optional.arm64"], { encoding: "utf8" }).stdout ?? "", uname: spawnSync("uname", ["-m"], { encoding: "utf8" }).stdout ?? "" }
    : { sysctl: "", uname: process.arch === "arm64" ? "arm64" : "x86_64" });
  if (a.sysctl.trim() === "1") return "darwin-arm64";
  return a.uname.trim() === "arm64" ? "darwin-arm64" : "darwin-x64";
}

/** A .tar.gz of `entries` ({ name, body, mode }), flat, every file at the top as the publisher packs it; the same entries make the same bytes. */
export function tarGz(entries) {
  const blocks = [];
  for (const { name, body, mode } of entries) {
    const data = Buffer.from(body);
    const h = Buffer.alloc(512);
    const put = (text, at, size) => h.write(text, at, size, "utf8");
    const octal = (n, size) => `${n.toString(8).padStart(size - 1, "0")}\0`;
    put(name, 0, 100);
    put(octal(mode, 8), 100, 8);
    put(octal(0, 8), 108, 8);
    put(octal(0, 8), 116, 8);
    put(octal(data.length, 12), 124, 12);
    put(octal(0, 12), 136, 12);
    put("        ", 148, 8);
    put("0", 156, 1);
    put("ustar\0", 257, 6);
    put("00", 263, 2);
    let sum = 0;
    for (const b of h) sum += b;
    put(`${sum.toString(8).padStart(6, "0")}\0 `, 148, 8);
    blocks.push(h, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return zlib.gzipSync(Buffer.concat(blocks));
}

/** What a .tar.gz holds: [{ name, mode, body }]. Throws on a file that isn't one. */
export function readTarGz(archive) {
  const tar = zlib.gunzipSync(archive);
  const entries = [];
  for (let at = 0; at + 512 <= tar.length; ) {
    const h = tar.subarray(at, at + 512);
    if (h.every((b) => b === 0)) break;
    const field = (from, size) => h.subarray(from, from + size).toString("utf8").replace(/\0.*$/s, "").trim();
    const size = parseInt(field(124, 12), 8);
    entries.push({ name: field(0, 100), mode: parseInt(field(100, 8), 8), body: tar.subarray(at + 512, at + 512 + size) });
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return entries;
}

/**
 * The download stand-in's archive for Git Credential Manager, flat like the publisher's: the stand-in launcher named as the real
 * program, reporting `version` in the real form (three numbers, "+", a build id). `runs` false: a file of that name that isn't a program.
 */
export function gcmArchive({ runs = true, version }) {
  const name = "git-credential-manager";
  if (!runs) return tarGz([{ name, mode: 0o644, body: "This is not a program (the Mac installer harness's not-a-program variant).\n" }]);
  return tarGz([{ name, mode: 0o755, body: gcmLauncherText({ version: `${version}+${GCM_STANDIN_VERSION.split("+")[1]}` }) }]);
}

/** The files an unpacked Node.js stand-in holds, as nodejs.org lays them out: a top folder named for the file, with bin/node and bin/npm. */
export const NODE_TOP = (file) => file.replace(/\.tar\.gz$/, "");

/**
 * The download stand-in's archive for Node.js, in Node.js's own layout (a top folder holding bin/node and bin/npm). Its node prints
 * `v<version>` for the version switch and otherwise runs `realNode` (this runner's Node.js), noting each such call in the harness
 * folder's own-node.jsonl (so a run shows setup used its own Node.js); its npm runs `npm`, the stand-in npm (so no run reaches the
 * registry through setup's own Node.js). `runs` false: a node with no execute right. `file` is the publisher's file name.
 */
export function nodeArchive({ runs = true, version, file, npm, realNode = process.execPath }) {
  const top = NODE_TOP(file);
  const q = (t) => `'${t.replaceAll("'", "'\\''")}'`;
  const node = `#!/bin/bash\n# The stand-in Node.js (tests/installer, mac-harness.mjs nodeArchive).\n${nodeStandinLines(`v${version}`, realNode, { note: true })}\n`;
  const npmText = ["#!/bin/bash", "# The stand-in npm of the stand-in Node.js (tests/installer, mac-harness.mjs nodeArchive).", `exec ${q(npm)} "$@"`, ""].join("\n");
  return tarGz([
    { name: `${top}/bin/node`, mode: runs ? 0o755 : 0o644, body: runs ? node : "This is not a program (the Mac installer harness's not-a-program variant).\n" },
    { name: `${top}/bin/npm`, mode: 0o755, body: npmText },
  ]);
}

/**
 * The items of one program's download stand-in, one per pinned chip, with the variant (DOWNLOAD_VARIANTS) applied to `chip`'s item only.
 * `build({ runs, version, file, chip })` makes the program's archive. `only` (a chip): the folder holds that chip's file alone, the list
 * still names both. An item: { program, version, chip, file, hash, archive (null: not in the folder), listed (false: no line in the
 * list), present (false: the archive is not put in the folder) }.
 */
export function downloadItems({ pins, chip, variant = "good", build, only = null }) {
  if (!DOWNLOAD_VARIANTS.includes(variant)) throw new Error(`Unknown download variant '${variant}' (${DOWNLOAD_VARIANTS.join(", ")}).`);
  if (!pins.some((p) => p.chip === chip)) throw new Error(`The downloads list pins no ${pins[0]?.program ?? "program"} for ${chip}.`);
  const withArchive = (item, archive) => ({ ...item, archive, hash: sha256(archive) });
  const another = (version) => version.replace(/\d+$/, (n) => String(Number(n) + 1));
  return pins.map(({ program, version, chip: c, file }) => {
    const make = (options) => build({ ...options, file, chip: c });
    const good = withArchive({ program, version, chip: c, file, listed: true, present: only === null || only === c }, make({ runs: true, version }));
    if (c !== chip) return good;
    switch (variant) {
      case "file-missing":
        return { ...good, archive: null };
      case "wrong-hash":
        return { ...good, hash: sha256(Buffer.concat([good.archive, Buffer.from("wrong-hash")])) };
      case "no-chip-line":
        return { ...good, listed: false };
      case "short-hash":
        return { ...good, hash: good.hash.slice(0, 63) };
      case "bad-archive":
        return withArchive(good, Buffer.from("This is not a .tar.gz (the Mac installer harness's bad-archive variant).\n"));
      case "not-a-program":
        return withArchive(good, make({ runs: false, version }));
      case "other-version":
        return withArchive(good, make({ runs: true, version: another(version) }));
      default:
        return good;
    }
  });
}

/**
 * The one downloads-list writer: each item's archive into `dir` under its file name, and `list` in the downloads list's format
 * (program version platform-chip sha256 file-name), one line per listed item. Returns { list, dir, lines, files } (files: every
 * item's file name, listed or not).
 */
export function writeDownloads({ list, dir }, items) {
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(path.dirname(list), { recursive: true });
  const lines = [];
  for (const item of items) {
    if (item.archive && item.present !== false) fs.writeFileSync(path.join(dir, item.file), item.archive);
    if (item.listed === false) continue;
    lines.push({ program: item.program, version: item.version, chip: item.chip, hash: item.hash ?? sha256(item.archive), file: item.file });
  }
  const text = lines.map((l) => `${l.program} ${l.version} ${l.chip} ${l.hash} ${l.file}`);
  fs.writeFileSync(list, ["# The Mac installer harness's downloads list (tests/installer/mac-harness.mjs writeDownloads), named by MORDECAI_DOWNLOADS.", ...text, ""].join("\n"));
  return { list, dir, lines, files: items.map((i) => i.file) };
}

/**
 * Lays the phase's download stand-in in the sandbox (its download folder emptied first): Git Credential Manager in `variant` and Node.js
 * in `node`'s variant (the stand-in npm at `npm` is what the Node.js archive's npm runs), for this Mac's chip; the folder holds the
 * Node.js file of that chip alone, the list names both chips.
 */
export function prepareDownloads(sandbox, variant = "good", { chip = runnerChip(), node = "good", npm = path.join(sandbox.bin, "npm") } = {}) {
  fs.rmSync(sandbox.downloads, { recursive: true, force: true });
  return writeDownloads({ list: sandbox.downloadsList, dir: sandbox.downloads }, [
    ...downloadItems({ pins: pinnedDownloads("git-credential-manager"), chip, variant, build: gcmArchive }),
    ...downloadItems({ pins: pinnedDownloads("node").filter((p) => p.chip.startsWith("darwin-")), chip, variant: node, build: (o) => nodeArchive({ ...o, npm }), only: chip }),
  ]);
}

/** The chip a phase's `chip` names, as the downloads list names it; a phase with none (or an unknown chip) has the runner's own. */
export const phaseChip = (chip) => ({ arm64: "darwin-arm64", x64: "darwin-x64" })[chip] ?? runnerChip();

/**
 * A phase's own environment: the two levers on every phase (MORDECAI_DOWNLOADS the sandbox's list, MORDECAI_DOWNLOAD_DIR its download
 * folder), MORDECAI_ARCHIVE (the release zip) for the entries that fetch the getter, the runner's `more`, then the phase's env, where
 * null unsets a variable: a phase may unset both levers.
 */
export function phaseExtra({ sandbox, phase, zip = null, more = {} }) {
  const extra = { MORDECAI_DOWNLOADS: sandbox.downloadsList, MORDECAI_DOWNLOAD_DIR: sandbox.downloads };
  if (["get-mordecai", "update-icon", "line"].includes(phase.entry)) extra.MORDECAI_ARCHIVE = zip;
  return Object.assign(extra, more, phase.env ?? {});
}

/** The curl stand-in's calls for one of `files` (writeDownloads): a download that left the runner, where MORDECAI_DOWNLOAD_DIR must feed it. */
export function downloadLeftProblems(curlCalls, fileNames) {
  const files = new Set(fileNames);
  return curlCalls
    .filter((c) => files.has(decodeURIComponent((c.url ?? "").split(/[?#]/)[0].split("/").pop() ?? "")))
    .map((c) => `curl was asked to download ${c.url.split("/").pop()} (${c.url}): a download left the runner, where MORDECAI_DOWNLOAD_DIR must feed it`);
}

/**
 * What the last message must never show: the stand-in host's address, an id shaped like a GUID (the repository's, the app's) or the
 * sandbox's home folder. A run that finishes ends on the closing message, whose link to the published app (".../play/<id>", copied for
 * the Manager to share) carries the app's id by design: that one id is not private; any other is.
 */
export function privateTextProblems(last, sandbox) {
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const guid = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
  const shown = (last ?? "").replace(new RegExp(`(https://\\S+/play/)${guid}`, "g"), "$1<app id>");
  return ["127\\.0\\.0\\.1", guid, escape(sandbox.home)]
    .map((p) => new RegExp(p).exec(shown)?.[0])
    .filter(Boolean)
    .map((m) => `the last message shows private text: ${m}`);
}

/**
 * What the Manager reads last: the "Setup stopped." dialog, whole (its newlines as spaces), else the Terminal from its last
 * "Setup stopped:" line, else the last dialog (the closing message), else the Terminal's last line.
 */
export function lastMessage(result, records) {
  const flat = (text) => text.replace(/\s+/g, " ").trim();
  const stopDialog = records.dialogs.filter((d) => /^Setup stopped\./.test(d.text)).at(-1);
  if (stopDialog) return flat(stopDialog.text);
  const at = result.transcript.lastIndexOf("Setup stopped:");
  if (at >= 0) return flat(result.transcript.slice(at));
  if (records.dialogs.length) return flat(records.dialogs.at(-1).text);
  return result.transcript.split("\n").map((l) => l.trim()).filter(Boolean).pop() ?? "";
}

/**
 * The branch the copy is on and the remote it tracks (branch.<that branch>.remote, as the installers' own upload rule reads it):
 * { branch, remote }, each "" when there is none.
 */
export function trackedRemote(appDir) {
  const git = (...args) => (spawnSync("git", ["-C", appDir, ...args], { encoding: "utf8", env: { PATH: process.env.PATH ?? "", HOME: appDir, GIT_CONFIG_NOSYSTEM: "1" } }).stdout ?? "").trim();
  const branch = git("symbolic-ref", "--quiet", "--short", "HEAD");
  return { branch, remote: branch ? git("config", "--get", `branch.${branch}.remote`) : "" };
}

// ---- Apple's download mark on the Uninstall Mordecai icon (spec #280): macOS only, the Docker bash 3.2 job has no extended attributes ----
// The Mac uninstaller in the unzipped release, and the icon setup copies from it to the setup folder and the Desktop.
export const MAC_UNINSTALLER_SOURCE = "scripts/install/uninstall-mac.sh";
export const MAC_UNINSTALL_ICON = "Uninstall Mordecai.command";
export const DOWNLOAD_MARK_ATTRIBUTE = "com.apple.quarantine";
// A well-formed mark, in Apple's semicolon form: flags, a hex time, the agent that downloaded it, a made-up UUID.
export const DOWNLOAD_MARK = "0083;5f3e1a2b;Safari;1B2C3D4E-5F60-4718-9A2B-3C4D5E6F7A8B";
export const DOWNLOAD_MARK_FORM = /^[0-9a-f]{4};[0-9a-f]{1,8};[^;]+;[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/i;
// The two copies a phase's `noDownloadMark` may name: the Desktop's and the setup folder's.
export const DOWNLOAD_MARK_COPIES = ["Desktop", "setup folder"];
const macXattr = (args) => spawnSync("/usr/bin/xattr", args, { encoding: "utf8" });

/** A file's download mark: its text, or null when it has none. Any other failure of xattr (no such file, no xattr) is thrown, not read as "no mark". */
export function readDownloadMark(file, xattr = macXattr) {
  const r = xattr(["-p", DOWNLOAD_MARK_ATTRIBUTE, file]);
  if (r.status === 0) return String(r.stdout).replace(/\r?\n$/, "");
  if (/No such xattr/.test(String(r.stderr))) return null;
  throw new Error(`xattr -p ${DOWNLOAD_MARK_ATTRIBUTE} ${file} failed: ${String(r.stderr || r.error?.message || `exit ${r.status}`).trim()}`);
}

/**
 * Writes the download mark on a file, then reads it back: a file that does not give back exactly the mark written (a mark macOS
 * refused or rewrote) is an error, so a badly formed mark cannot make a false green.
 */
export function markDownload(file, xattr = macXattr) {
  if (!DOWNLOAD_MARK_FORM.test(DOWNLOAD_MARK)) throw new Error(`quarantined: the download mark ${DOWNLOAD_MARK} isn't in Apple's form (flags;hex time;agent;UUID)`);
  const w = xattr(["-w", DOWNLOAD_MARK_ATTRIBUTE, DOWNLOAD_MARK, file]);
  if (w.status !== 0) throw new Error(`quarantined: xattr couldn't write the download mark on ${file}: ${String(w.stderr || w.error?.message || `exit ${w.status}`).trim()}`);
  const back = readDownloadMark(file, xattr);
  if (back !== DOWNLOAD_MARK) throw new Error(`quarantined: ${file} doesn't read the download mark back (wrote ${DOWNLOAD_MARK}, read ${back ?? "none"}), so a run could not tell a clean copy from a marked one`);
}

/**
 * What a phase with `noDownloadMark` must show: each named copy of Uninstall Mordecai.command ("Desktop", "setup folder") is there and
 * carries no download mark. The first words are the symptom a Manager meets: Gatekeeper refuses a marked icon. Returns the failures.
 */
export function downloadMarkProblems({ sandbox, copies }, xattr = macXattr) {
  const folders = { Desktop: sandbox.desktop, "setup folder": sandbox.setup };
  const failures = [];
  for (const name of copies) {
    if (!(name in folders)) {
      failures.push(`noDownloadMark names '${name}', not one of ${DOWNLOAD_MARK_COPIES.join(", ")}`);
      continue;
    }
    const file = path.join(folders[name], MAC_UNINSTALL_ICON);
    if (!fs.existsSync(file)) {
      failures.push(`the Uninstall Mordecai icon isn't in the ${name} (${file}), so its download mark can't be read`);
      continue;
    }
    const mark = readDownloadMark(file, xattr);
    if (mark !== null) failures.push(`the Uninstall Mordecai icon carries Apple's download mark (${name}: ${DOWNLOAD_MARK_ATTRIBUTE} ${mark})`);
  }
  return failures;
}

// The made-up accounts the account set-up steps seed (#358), the Windows scenarios' $OtherAccount and $SeedNoneActive.
export const FAKE_MS_OTHER_ACCOUNT = "other.person@fabrikam.example";
export const FAKE_MS_SEVERAL_ACCOUNTS = ["ana@contoso.example", "ben@fabrikam.example"];

/**
 * The accounts the stand-in setup tool holds before a phase (#358): fake-ms-accounts.json in its state folder (FAKE_MS_STATE, the sandbox's
 * harness folder), in the shape tests/installer/fake-ms/bin/ms.mjs reads. `active` is one of `accounts`, or null for none active.
 */
export function holdFakeMsAccounts(sandbox, accounts, active) {
  if (active !== null && !accounts.includes(active)) throw new Error(`The active account ${active} is not one of the accounts held.`);
  fs.mkdirSync(sandbox.harness, { recursive: true });
  fs.writeFileSync(path.join(sandbox.harness, "fake-ms-accounts.json"), `${JSON.stringify({ accounts, active })}\n`);
}

/**
 * The set-up steps a phase may name (`before`), done just before its entry runs. The stand-in Git Credential Manager's state
 * (fake-gcm.json) holds a stored sign-in that expired since the last run, which it can renew silently as Credential Manager keeps a
 * way to, or none at all, so the next sign-in opens its window. A changed file gives an update something to upload. A second remote
 * the Manager added, whose name sorts before origin, sits on the same host. An older Update icon: the setup folder's Update
 * Mordecai.command without its second line (the remark), so the text an older release wrote is shorter than the one setup writes over
 * it while it runs, and bash, which reads on in a running script at its old byte count, lands mid-line unless setup moves a new file
 * into place. desktop-unwritable: the sandbox Desktop is made read-only (its mode is recorded in `sandbox.desktopMode`, and the sandbox's
 * removal gives the write permission back before it deletes), so both Desktop copies fail as they do when a Manager answers Don't Allow
 * to macOS's "would like to access files in your Desktop folder". quarantined: Apple's download mark (the quarantine attribute, as Safari
 * writes it) goes on the sandbox copy of the Mac uninstaller inside the unzipped release (entry package), and on an Uninstall Mordecai
 * icon already on the Desktop; each is read back first, and a mark the file will not give back is an error, so a badly formed one cannot
 * make a green. move-folder: the recorded app folder is renamed to MOVED_FOLDER, as a Manager who moved it (#345). overwrite-config (#348):
 * the app folder's own ms.config.json is kept in the harness folder (OWN_CONFIG_COPY, for appFilesAs) and the release's is copied over
 * it, as a ZIP-route update by hand that missed "except ms.config.json" does. `tools.xattr` stands in for macOS's xattr in the runner's
 * self-test. other-account and accounts-none-active (#358)
 * seed the accounts the stand-in setup tool holds (holdFakeMsAccounts).
 */
// The app folder a moved-folder scenario renames the recorded one to (#345), relative to the sandbox, as a phase's `folder` names it: a
// space, parentheses and an accent, as the Windows twin's.
export const MOVED_FOLDER = path.join("home", "Documents", "Mordecai (moved by Zoë)");

/** A phase's `folder` (package): the app folder, relative to the sandbox (not to the home folder); a rooted path or one that climbs out is refused. */
export function resolveAppFolder(sandbox, folder) {
  if (path.isAbsolute(folder) || folder.split(/[\\/]/).includes("..")) throw new Error(`folder '${folder}' must be a path inside the sandbox, relative to it.`);
  return path.join(sandbox.dir, folder);
}

// Where overwrite-config keeps the app folder's own ms.config.json, in the sandbox's harness folder (#348).
export const OWN_CONFIG_COPY = "own-ms.config.json";

export function prepareBefore(before, sandbox, appDir, tools = {}) {
  const expired = () => fs.writeFileSync(path.join(sandbox.harness, "fake-gcm.json"), '{"token":"expired-1","renewable":true,"next":1}');
  const changed = () => fs.appendFileSync(path.join(appDir, "README.md"), "\nChanged since the last upload (tests/installer).\n");
  const git = (args) => {
    const r = spawnSync("git", args, { encoding: "utf8", env: { PATH: process.env.PATH ?? "", HOME: sandbox.home, GIT_CONFIG_NOSYSTEM: "1" } });
    if (r.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
  };
  switch (before) {
    case "weekly-check":
      return putWeeklyCheck(sandbox);
    case "expired-sign-in":
      return expired();
    case "no-stored-sign-in":
      return fs.rmSync(path.join(sandbox.harness, "fake-gcm.json"), { force: true });
    case "changed":
      return changed();
    case "expired-and-changed":
      expired();
      return changed();
    case "older-update-icon": {
      const icon = path.join(sandbox.setup, "Update Mordecai.command");
      const lines = fs.readFileSync(icon, "utf8").split("\n");
      if (!/^#(?!!)/.test(lines[1] ?? "")) throw new Error(`older-update-icon: the second line of ${icon} isn't a remark: ${JSON.stringify(lines[1])}`);
      lines.splice(1, 1);
      return fs.writeFileSync(icon, lines.join("\n"));
    }
    case "desktop-unwritable":
      sandbox.desktopMode = fs.statSync(sandbox.desktop).mode & 0o777;
      return fs.chmodSync(sandbox.desktop, 0o555);
    case "quarantined": {
      const source = path.join(appDir, MAC_UNINSTALLER_SOURCE);
      if (!fs.existsSync(source)) throw new Error(`quarantined: the Mac uninstaller isn't in the unzipped release (${source}): this set-up step needs entry package`);
      markDownload(source, tools.xattr);
      const onDesktop = path.join(sandbox.desktop, MAC_UNINSTALL_ICON);
      if (fs.existsSync(onDesktop)) markDownload(onDesktop, tools.xattr);
      return;
    }
    case "share-later":
      // What INSTALL.md's Mac line writes (echo yes > ~/.mordecai-setup/share-later): the word and a line break, made before the phase.
      fs.mkdirSync(sandbox.setup, { recursive: true });
      return fs.writeFileSync(path.join(sandbox.setup, "share-later"), "yes\n");
    case "stale-own-node": {
      // An earlier setup left a Node.js in the setup folder that reports v22: older than the floor, so setup must not use it.
      const bin = path.join(sandbox.setup, "node", "bin");
      fs.mkdirSync(bin, { recursive: true });
      fs.writeFileSync(path.join(bin, "node"), "#!/bin/bash\necho v22.9.0\n", { mode: 0o755 });
      return;
    }
    case "move-folder": {
      // The Manager moved or renamed the app folder (#345): the recorded one goes to MOVED_FOLDER, which no setting names.
      const to = resolveAppFolder(sandbox, MOVED_FOLDER);
      if (!fs.existsSync(appDir)) throw new Error(`move-folder: the app folder ${appDir} isn't there to move`);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      return fs.renameSync(appDir, to);
    }
    case "new-computer": {
      // A new computer (#351, spec #344; the Windows harness's $NewComputer): everything that says "this is my app" goes, as a new Mac
      // has none of it: the setup folder, every app folder (the unzipped release and the Terminal line's), the setup tool's sign-in and
      // Git Credential Manager's, and the icons on the Desktop. The stand-in tool's own log stays: it is Microsoft's side, which still
      // knows the app the first phase registered and published.
      fs.rmSync(sandbox.setup, { recursive: true, force: true });
      const documents = path.join(sandbox.home, "Documents");
      for (const name of fs.readdirSync(documents).filter((n) => n.startsWith("Mordecai-"))) fs.rmSync(path.join(documents, name), { recursive: true, force: true });
      fs.rmSync(path.join(sandbox.home, "Mordecai"), { recursive: true, force: true });
      for (const name of ["fake-ms-accounts.json", "fake-ms-signed-in", "fake-gcm.json"]) fs.rmSync(path.join(sandbox.harness, name), { force: true });
      for (const name of fs.readdirSync(sandbox.desktop).filter((n) => n.endsWith(".command"))) fs.rmSync(path.join(sandbox.desktop, name), { force: true });
      return;
    }
    case "overwrite-config": {
      // A ZIP-route update by hand copied the release's ms.config.json over the Manager's own (#348); the own one is kept for appFilesAs.
      const config = path.join(appDir, "ms.config.json");
      if (!fs.existsSync(config)) throw new Error(`overwrite-config: the app folder ${appDir} has no ms.config.json of its own to overwrite`);
      fs.copyFileSync(config, path.join(sandbox.harness, OWN_CONFIG_COPY));
      return fs.copyFileSync(path.join(REPO_ROOT, "ms.config.json"), config);
    }
    case "own-gcm-broken":
    case "own-gcm-outdated": {
      // An earlier setup left its own Git Credential Manager in the setup folder (gcm), and the mark: one that won't start (no execute
      // permission), or one that reports another version than the downloads list pins. Either way setup asks to replace it.
      writeGcmLauncher(path.join(sandbox.setup, "gcm"), before === "own-gcm-broken" ? { executable: false } : {});
      fs.writeFileSync(path.join(sandbox.setup, "gcm-version"), `${GCM_STANDIN_VERSION.split("+")[0]}\n`);
      return;
    }
    case "old-module":
      // An app folder from before the Update icon's calls (#383): its setup-check.mjs knows retry-env (#379) but not curl-stop, so the
      // Update icon asks it nothing. Were it asked anyway, its answer would show in the window ("OLD MODULE ANSWERED") and set a proxy.
      return fs.writeFileSync(path.join(appDir, OLD_MODULE_FILE), OLD_MODULE_TEXT);
    case "other-account":
      // The stand-in setup tool holds one made-up account of another organization, active (#358; the Windows harness's Set-FakeMsAccounts).
      return holdFakeMsAccounts(sandbox, [FAKE_MS_OTHER_ACCOUNT], FAKE_MS_OTHER_ACCOUNT);
    case "accounts-none-active":
      // It holds two made-up accounts and none is active (#358): every call that needs a token fails then.
      return holdFakeMsAccounts(sandbox, FAKE_MS_SEVERAL_ACCOUNTS, null);
    case "second-remote":
      expired();
      changed();
      git(["init", "-q", "--bare", path.join(sandbox.harness, "remotes", "aaa-backup.git")]);
      return git(["-C", appDir, "remote", "add", "aaa-backup", `${sandbox.gitHost}/aaa-backup.git`]);
    default:
      throw new Error(`Unknown set-up step '${before}'.`);
  }
}

/** The app folder's setup Module, and what old-module puts in its place: an older Module that knows retry-env but has no "curl-stop". */
export const OLD_MODULE_FILE = "scripts/install/setup-check.mjs";
export const OLD_MODULE_TEXT = '// An older setup Module: it knows retry-env (#379), not the Update icon stop call (tests/installer, old-module).\nconsole.log("HTTPS_PROXY=http://127.0.0.1:9\\nOLD MODULE ANSWERED");\n';

/** The stand-in node's modes (a phase's `node`): the version it reports. */
export const NODE_MODES = { v22: "v22.14.0" };

/**
 * A `node` wrapper's text after its first line: `--version` answers `version`, every other call runs `realNode`. With `note`, each
 * such call is first noted in the harness folder's own-node.jsonl (so a run shows setup used its own Node.js).
 */
export const nodeStandinLines = (version, realNode, { note = false } = {}) => {
  const q = (t) => `'${t.replaceAll("'", "'\\''")}'`;
  const noteLine = '[ -z "${MAC_HARNESS_DIR:-}" ] || printf \'{"argv0":"%s"}\\n\' "$(printf \'%s\' "${1:-}" | tr -d \'"\\\\\' | cut -c1-80)" >> "$MAC_HARNESS_DIR/own-node.jsonl"';
  return [`case "\${1:-}" in --version | -v) echo ${q(version)}; exit 0 ;; esac`, ...(note ? [noteLine] : []), `exec ${q(realNode)} "$@"`].join("\n");
};

/**
 * The programs first on the installer's PATH: osascript, pbcopy, open, launchctl, curl and xcode-select (mac-standin.mjs), and npm
 * (fake-npm.mjs, which fakes the app's install and build unless `realBuild`, and always refuses the setup tool by its registry name).
 * With `git` (a mode of fake-git.mjs path-git, the phase's git), also git: it answers as that mode's Git and runs the runner's Git for
 * every other call. Also sudo (records and fails, in every folder), and by option: `node` (a mode of NODE_MODES: a node that reports
 * that version and runs this Node.js for everything else) and `chip` (uname and sysctl answering that chip). Wrappers are bash 3.2
 * scripts that run the stand-in with this Node.js. Returns the folder (one per build, Git mode, node and chip).
 */
export function writeStandins(sandbox, { realBuild, git = undefined, node = undefined, chip = undefined }) {
  const dir = path.join(sandbox.bin, `${realBuild ? "real-build" : "fake-build"}${git ? `-git-${git}` : ""}${node ? `-node-${node}` : ""}${chip ? `-chip-${chip}` : ""}`);
  fs.mkdirSync(dir, { recursive: true });
  const wrap = (name, line) => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, `#!/bin/bash\n${line}\n`, { mode: 0o755 });
    fs.chmodSync(file, 0o755);
  };
  for (const tool of ["osascript", "pbcopy", "open", "launchctl", "curl", "xcode-select", "sudo", ...(chip ? ["uname", "sysctl"] : [])]) wrap(tool, `exec '${process.execPath}' '${STANDIN}' ${tool} "$@"`);
  if (node) {
    if (!(node in NODE_MODES)) throw new Error(`Unknown stand-in node '${node}' (${Object.keys(NODE_MODES).join(", ")}).`);
    wrap("node", nodeStandinLines(NODE_MODES[node], process.execPath));
  }
  wrap("npm", `exec '${process.execPath}' '${FAKE_NPM}' ${realBuild ? "--real-build " : ""}"$@"`);
  if (git) {
    const gitDir = findGitDir();
    if (!gitDir) throw new Error("No git on this Mac's PATH for the stand-in Git to hand its other calls to.");
    wrap("git", `exec '${process.execPath}' '${FAKE_GIT}' path-git ${git} '${path.join(gitDir, "git")}' "$@"`);
  }
  return dir;
}

// ---- The real computer: nothing of a run may land there ----

/** What Mordecai leaves on a Mac, read from a home folder (the runner user's real one, or a fixture's). */
export function readFootprint(home = os.homedir()) {
  const files = {};
  const desktop = path.join(home, "Desktop");
  if (fs.existsSync(desktop)) {
    for (const name of fs.readdirSync(desktop)) if (/Mordecai/i.test(name)) files[path.join(desktop, name)] = fs.statSync(path.join(desktop, name)).mtimeMs;
  }
  const agent = path.join(home, LAUNCH_AGENT);
  if (fs.existsSync(agent)) files[agent] = fs.statSync(agent).mtimeMs;
  const setup = path.join(home, ".mordecai-setup");
  const setupState = fs.existsSync(setup) ? fs.readdirSync(setup).sort().map((n) => `${n}|${fs.statSync(path.join(setup, n)).mtimeMs}`).join(";") : "";
  return { home, files, setup: setupState, appDir: fs.existsSync(path.join(home, "Mordecai")) };
}

/**
 * What a run changed on the real computer: the problems, empty when none. Files a run added are removed again (`remove`); what a run
 * removed can't be put back.
 */
export function compareFootprint(before, after = readFootprint(before.home), { remove = false } = {}) {
  const problems = [];
  for (const f of Object.keys(before.files)) if (!(f in after.files)) problems.push(`removed ${f} from the real computer`);
  for (const [f, mtime] of Object.entries(after.files)) {
    if (!(f in before.files)) {
      if (remove) fs.rmSync(f, { force: true });
      problems.push(`wrote ${f} on the real computer${remove ? " (removed)" : ""}`);
    } else if (before.files[f] !== mtime) problems.push(`changed ${f} on the real computer`);
  }
  if (after.setup !== before.setup) problems.push(`changed the real setup folder ${path.join(before.home, ".mordecai-setup")}`);
  if (after.appDir && !before.appDir) problems.push(`made ${path.join(before.home, "Mordecai")} on the real computer`);
  return problems;
}

// ---- One run of an entry file, in a pseudo-terminal ----

/** The command that runs `argv` with a terminal as its standard input and output, as a Manager's Terminal window is. */
export const macPty = (argv) => ["/usr/bin/script", ["-q", "/dev/null", ...argv]];

function descendantsOf(pid) {
  const out = spawnSync("ps", ["-Ao", "pid=,ppid="], { encoding: "utf8" }).stdout || "";
  const kids = new Map();
  for (const line of out.split("\n")) {
    const m = line.trim().match(/^(\d+)\s+(\d+)$/);
    if (m) kids.set(Number(m[2]), [...(kids.get(Number(m[2])) ?? []), Number(m[1])]);
  }
  const found = [];
  const walk = (p) => {
    for (const k of kids.get(p) ?? []) {
      found.push(k);
      walk(k);
    }
  };
  walk(pid);
  return found;
}

function killTree(pid) {
  for (const id of [...descendantsOf(pid), pid]) {
    try {
      process.kill(id, "SIGKILL");
    } catch {
      /* already gone */
    }
  }
}

/**
 * What the entry reads as its standard input. macOS's `script` refuses a standard input that is a socket or a named pipe ("tcgetattr/ioctl:
 * Operation not supported on socket", checked on a macOS 15 runner); it accepts /dev/null, and then puts the terminal's end-of-input mark in front of
 * the entry, so the first read of the Terminal (the closing "Press Return to close this window") returns at once, as the Windows harness
 * answers its closing "Press any key" by closing the input. "ignore" is that; "pipe" lets the harness type into a plain pipe, for the
 * self-test, which runs no `script`.
 */
function openInput(mode) {
  if (mode === "pipe") return { stdio: "pipe", write: (child, text) => child.stdin.write(text), typed: true };
  return { stdio: "ignore", write: () => {}, typed: false };
}

/**
 * Starts an entry the way a double-click or the pasted Terminal line does, answers its console questions, and returns what the Manager
 * would have seen. Dialogs are answered by the osascript stand-in (mac-standin.mjs) while it runs; they come back through
 * the harness folder. Console rules: { prompt: <regex source>, send, done?, symptom? }, matched against the end of what the window
 * printed since the last answer. A run with no output and no dialog for `idleSeconds`, or running past `timeoutSeconds`, is killed
 * and ends red, naming where it stood.
 */
export async function invokeEntry({ argv, cwd, env, console: rules = [], idleSeconds = 120, timeoutSeconds = 600, pty = macPty, stdin = "ignore", harnessDir, say = () => {}, quietMs = 400, unansweredSeconds = 15, beforeCleanUp = null }) {
  const [cmd, args] = pty(argv);
  const start = Date.now();
  const input = openInput(stdin);
  const child = spawn(cmd, args, { cwd, env, stdio: [input.stdio, "pipe", "pipe"], detached: true });
  const result = { done: false, symptom: null, events: [], transcript: "", exitCode: null, seconds: 0, killed: false, beforeCleanUp: null };
  // beforeCleanUp (childrenEnded, #355): read once, right after the run ended or before the harness kills what is left of it.
  let read = false;
  const readBeforeCleanUp = () => {
    if (beforeCleanUp && !read) result.beforeCleanUp = beforeCleanUp();
    read = true;
  };
  const stamp = () => {
    const s = Math.floor((Date.now() - start) / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  };
  const note = (line) => {
    result.events.push(`[${stamp()}] ${line}`);
    say(`[${stamp()}] ${line}`);
  };
  let out = "";
  let consumed = 0;
  let lastOutput = Date.now();
  let lastActivity = Date.now();
  let stepsShown = 0;
  let dialogsShown = 0;
  let exited = false;
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (d) => {
    out += d;
    lastOutput = lastActivity = Date.now();
  });
  child.stderr.on("data", (d) => {
    out += d;
    lastOutput = lastActivity = Date.now();
  });
  child.stdin?.on("error", () => {});
  const closed = new Promise((resolve) => child.on("close", (code) => resolve(code)));
  closed.then(() => {
    exited = true;
  });
  const dialogLog = harnessDir ? path.join(harnessDir, "dialogs.jsonl") : null;
  const dialogsBefore = dialogLog ? countLines(dialogLog) : 0;
  const clean = () => stripAnsi(out).replace(/\r\n/g, "\n").replace(/\r/g, "");

  const flush = () => {
    const text = clean();
    const steps = [...text.matchAll(/^==== (.+?)$/gm)];
    for (; stepsShown < steps.length; stepsShown++) note(`step: ${steps[stepsShown][1]}`);
    if (dialogLog) {
      const dialogs = readJsonLines(dialogLog, dialogsBefore);
      for (; dialogsShown < dialogs.length; dialogsShown++) {
        const d = dialogs[dialogsShown];
        lastActivity = Date.now();
        note(`dialog: ${d.text.replace(/\s*\n\s*/g, " | ").trim()}`);
        note(`  -> ${d.fill !== undefined ? `fill '${d.fill}', ` : ""}${d.choose ? `choose '${d.choose}', ` : ""}click ${d.click}${d.rule === null ? " (no rule)" : ""}`);
      }
    }
    return { text, steps };
  };

  const poll = async () => {
    while (!exited) {
      const { text, steps } = flush();
      const quiet = Date.now() - lastOutput;
      if (quiet >= quietMs && text.length > consumed) {
        const pending = text.slice(consumed);
        const rule = rules.find((r) => new RegExp(`${r.prompt}\\s*$`).test(pending));
        const lastLine = pending.split("\n").map((l) => l.trim()).filter(Boolean).pop() ?? "";
        if (rule) {
          consumed = text.length;
          if (rule.symptom && !result.symptom) result.symptom = lastLine;
          if (rule.done) result.done = true;
          note(`console: ${lastLine} -> ${input.typed ? JSON.stringify(rule.send) : "(not typed: the end of input script sent at the start is what it reads)"}`);
          try {
            input.write(child, rule.send);
          } catch {
            /* the entry has already gone */
          }
          lastActivity = Date.now();
        } else if (quiet >= unansweredSeconds * 1000 && /(\?|:)\s*$/.test(pending)) {
          if (!result.symptom) result.symptom = `unanswered question in the Terminal: ${lastLine}`;
          note(`console (no rule): ${lastLine}`);
          result.killed = true;
          readBeforeCleanUp();
          killTree(child.pid);
          return;
        }
      }
      const idle = (Date.now() - lastActivity) / 1000;
      if (idle >= idleSeconds || (Date.now() - start) / 1000 >= timeoutSeconds) {
        const last = steps.length ? steps[steps.length - 1][1] : "the start";
        const lastLine = text.split("\n").map((l) => l.trim()).filter(Boolean).pop() ?? "";
        if (!result.symptom) result.symptom = `stuck: nothing happened for ${Math.round(idle)} s after '${last}'${lastLine ? `; the Terminal's last line: ${lastLine}` : ""}`;
        note("timeout; killing the run");
        result.killed = true;
        readBeforeCleanUp();
        killTree(child.pid);
        return;
      }
      await sleep(200);
    }
  };
  await poll();
  result.exitCode = await closed;
  readBeforeCleanUp();
  flush();
  result.transcript = clean();
  result.seconds = Math.round((Date.now() - start) / 1000);
  return result;
}

/**
 * childrenEnded (#355): the processes the stand-in setup tool recorded in this phase (its login-hang mode: itself and the child it started,
 * a line of fake-ms-hang.jsonl in the harness folder each; `skip` lines were there before the phase) that still run. The problems: none
 * recorded at all, or each one still running. Read before the harness kills anything of the run (invokeEntry's beforeCleanUp).
 */
export function childrenEndedProblems(harnessDir, skip = 0, alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}) {
  const hangs = readJsonLines(path.join(harnessDir, "fake-ms-hang.jsonl"), skip);
  if (!hangs.length) return ["the stand-in setup tool recorded no process in this run (childrenEnded needs its login-hang mode)"];
  return hangs.flatMap((h) => h.pids).filter((pid) => alive(pid)).map((pid) => `a program the setup tool started for the sign-in still runs after the stop: process ${pid}`);
}

// ---- What a phase recorded ----

// What each stand-in records, by the file it writes in the harness folder: dialogs, problems, clipboard, opens, launchctl, curl
// and xcode-select (mac-standin.mjs), and Git Credential Manager's calls and the Git host's requests (fake-git.mjs).
const RECORDS = { dialogs: "dialogs", problems: "problems", clipboard: "clipboard", opens: "opens", launchctl: "launchctl", curl: "curl", xcodeSelect: "xcode-select", sudo: "sudo", ownNode: "own-node", gcm: "fake-gcm", gitHost: "fake-git-host" };

/** What the stand-ins recorded since offsets (RECORDS). */
export function readRecords(sandbox, from = {}) {
  return Object.fromEntries(Object.entries(RECORDS).map(([k, file]) => [k, readJsonLines(path.join(sandbox.harness, `${file}.jsonl`), from[k] ?? 0)]));
}
export const recordOffsets = (sandbox) => Object.fromEntries(Object.entries(RECORDS).map(([k, file]) => [k, countLines(path.join(sandbox.harness, `${file}.jsonl`))]));

/**
 * What a phase shows a Manager as the reason it is red, in order of when it happened: a dialog a rule marks as a symptom, a dialog no rule
 * answers, a request nothing serves, then what the Terminal says (the last "Setup stopped:" line, else its last line).
 */
export function stopSymptom(result, records) {
  const candidates = [];
  for (const d of records.dialogs) {
    if (d.symptom || d.rule === null) {
      const paras = d.text.split(/\n\s*\n/).map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean);
      const flatText = d.text.replace(/\s*\n\s*/g, " | ").trim();
      candidates.push({ at: d.at, text: d.rule === null ? `unexpected dialog: ${flatText}` : paras[0] === "Setup stopped." && paras.length > 1 ? `Setup stopped: ${paras[1]}` : flatText });
    }
  }
  // A dialog no rule answers is already above (rule null); the other dialog problems (no such choice, no such button) say why here.
  for (const p of records.problems) if (p.kind !== "dialog" || !p.text.startsWith("unexpected dialog")) candidates.push({ at: p.at, text: p.text });
  candidates.sort((a, b) => a.at.localeCompare(b.at));
  if (result.symptom) return result.symptom;
  if (candidates.length) return candidates[0].text;
  // The installer's own last word: a stop, or a cancel (#347: Stop here on the earlier-publish question ends as a cancel does).
  const at = Math.max(result.transcript.lastIndexOf("Setup stopped:"), result.transcript.lastIndexOf("Setup cancelled."));
  if (at >= 0) return result.transcript.slice(at).split("\n")[0].trim();
  const last = result.transcript.split("\n").map((l) => l.trim()).filter(Boolean).pop() ?? "";
  return `the installer ended without finishing; its last line: ${last}`;
}

// ---- Setup's Node.js step on a Mac with no Node.js (spec #361): the guards, each a pure function the self-test proves ----

/** The first folder of a PATH that holds a program called `name`, or null. `exists` stands in for the file system. */
export function pathResolves(pathText, name, exists = fs.existsSync) {
  for (const dir of (pathText ?? "").split(":").filter(Boolean)) if (exists(`${dir}/${name}`)) return `${dir}/${name}`;
  return null;
}

/** A phase with no Node.js on PATH (noNode) whose PATH still resolves `node` is refused: the problem as a sentence, or null. */
export function noNodeProblem(env, exists = fs.existsSync) {
  const found = pathResolves(env.PATH, "node", exists);
  return found ? `this noNode phase's PATH still resolves node (${found}), so it is not a Mac with no Node.js` : null;
}

/** Setup never uses an administrator: each call the sudo stand-in recorded is a failure. */
export function sudoProblems(calls) {
  return (calls ?? []).map((c) => `sudo was called (sudo ${(c.argv ?? []).join(" ")}): setup never uses an administrator`);
}

/**
 * Decision 7 of spec #361: no sentence of the Node.js step shows the home folder. The Terminal text from "==== Checking for Node.js" to the
 * step that follows it ("==== Getting Microsoft's setup tool", else the end), and every dialog that names Node.js, hold no `home`.
 */
export function nodeStepHomeProblems({ transcript, dialogs, home }) {
  const at = transcript.indexOf("==== Checking for Node.js");
  const end = at < 0 ? -1 : transcript.indexOf("==== Getting Microsoft's setup tool", at);
  const step = at < 0 ? "" : transcript.slice(at, end < 0 ? undefined : end);
  return [
    ...(step.includes(home) ? [`the Terminal's Node.js step shows the home folder (${home})`] : []),
    ...dialogs.filter((d) => /Node\.js/.test(d.text) && d.text.includes(home)).map((d) => `a Node.js dialog shows the home folder (${home}): ${d.text.split("\n")[0]}`),
  ];
}

/**
 * The phase key gcmStep: the Terminal's Git Credential Manager part ("==== Checking for Node.js", where the check follows, up to "==== Getting
 * Microsoft's setup tool") and every dialog that names Git Credential Manager show neither the home folder nor a helper value (a "!'" form).
 */
export function gcmStepProblems({ transcript, dialogs, home }) {
  const at = transcript.indexOf("==== Checking for Node.js");
  const end = at < 0 ? -1 : transcript.indexOf("==== Getting Microsoft's setup tool", at);
  const step = at < 0 ? "" : transcript.slice(at, end < 0 ? undefined : end);
  const shows = (text) => [home && text.includes(home) ? `the home folder (${home})` : null, /!'/.test(text) ? "a helper value (!'...)" : null].filter(Boolean);
  return [
    ...shows(step).map((what) => `the Terminal's Git Credential Manager part shows ${what}`),
    ...dialogs.filter((d) => /Git Credential Manager/.test(d.text)).flatMap((d) => shows(d.text).map((what) => `a Git Credential Manager dialog shows ${what}: ${d.text.split("\n")[0]}`)),
  ];
}

/** A phase's `setupGcm` listed: the setup folder's gcm/git-credential-manager reports the version the downloads list pins (up to any "+"). */
export function setupGcmProblems(want, setup, version = pinnedDownloads("git-credential-manager")[0]?.version) {
  if (want !== "listed") return [];
  const r = spawnSync(path.join(setup, "gcm", "git-credential-manager"), ["--version"], { encoding: "utf8" });
  const said = (r.stdout ?? "").split(/\r?\n/)[0].split("+")[0].trim();
  return said === version ? [] : [`the setup folder's Git Credential Manager reports '${said || r.error?.message || `exit ${r.status}`}', not ${version}`];
}

/** Names that must (`has`) and must not (`lacks`) be in the setup folder afterwards, as the Windows harness's SetupHas and SetupLacks. */
export function setupFolderProblems({ setup, has = [], lacks = [] }) {
  return [
    ...has.filter((n) => !fs.existsSync(path.join(setup, n))).map((n) => `the setup folder lacks '${n}'`),
    ...lacks.filter((n) => fs.existsSync(path.join(setup, n))).map((n) => `the setup folder holds '${n}'`),
  ];
}

/**
 * A phase's `shareLater` (`yes` or `absent`): the setup folder's 'share-later' setting after the phase, read as setup reads it (first line,
 * trimmed, any letter case; yes asks the sharing question at the next update). Returns the problems.
 */
export function shareLaterProblems(setup, want) {
  if (want === undefined) return [];
  if (!["yes", "absent"].includes(want)) return [`shareLater is 'yes' or 'absent', not '${want}'`];
  const file = path.join(setup, "share-later");
  const first = fs.existsSync(file) ? (fs.readFileSync(file, "utf8").split(/\r?\n/)[0] ?? "").trim() : null;
  const got = first === null ? "absent" : first.toLowerCase() === "yes" ? "yes" : `'${first}'`;
  return got === want ? [] : [`the setup folder's 'share-later' reads ${got}, not ${want}`];
}

/**
 * A phase's `clipboard`: a regex (its source) the last text copied must match, so a share link (/share/) can be told from the app's own
 * link (/play/), which the install check's pattern for both cannot. Returns the problems.
 */
export function clipboardProblems(pattern, records) {
  if (pattern === undefined) return [];
  const copied = records.clipboard.at(-1)?.text ?? null;
  if (copied === null) return [`nothing reached the clipboard, which must match ${pattern}`];
  return new RegExp(pattern).test(copied) ? [] : [`the clipboard got '${copied}', which doesn't match ${pattern}`];
}

/** A phase's `opened`: exactly the addresses the open stand-in was asked for, in order (a page choice records one, nothing else any). */
export function openedProblems(want, calls) {
  if (want === undefined) return [];
  const got = calls.map((c) => c.argv.join(" "));
  return got.join("\n") === want.join("\n") ? [] : [`open was asked for [${got.join(", ")}], not [${want.join(", ")}]`];
}

/** A phase's `ownNode`: setup ran a program of its own Node.js (the stand-in node in the setup folder records each call but its version switch). */
export function ownNodeProblems(want, calls) {
  return want === true && calls.length === 0 ? ["setup never ran its own Node.js (the setup folder's node was never called)"] : [];
}

/** A phase's `setupNode` listed: the setup folder's node reports the version the downloads list names (not the stale one that was there). */
export function setupNodeProblems(want, setup, version = pinnedDownloads("node")[0]?.version) {
  if (want !== "listed") return [];
  const r = spawnSync(path.join(setup, "node", "bin", "node"), ["--version"], { encoding: "utf8" });
  const said = (r.stdout ?? "").trim();
  return said === `v${version}` ? [] : [`the setup folder's node reports '${said || r.error?.message || `exit ${r.status}`}', not v${version}`];
}

// ---- The Mac's pasted lines, read from the guide (#315) ----
// The `line` entry runs the documented line of a kind as text, in an interactive shell (bash or zsh), with the curl stand-in answering its one
// address as the phase's mode says. Every address the line asks curl for must be one the stand-in routes; every other address in its text
// (the stop's Mordecai.zip) must be one it knows.

/**
 * The addresses each kind's line asks curl for, in order, and the file of the working tree the stand-in serves for both (#316): `address` is the
 * raw host's, `second` the release download on github.com, asked only when the first gave no script.
 */
export const LINE_ROUTES = {
  install: { address: "https://raw.githubusercontent.com/parthalon025/mordecai/main/scripts/install/get-mordecai.sh", second: "https://github.com/parthalon025/mordecai/releases/download/installer/get-mordecai.sh", file: "scripts/install/get-mordecai.sh" },
  gestalt: { address: "https://raw.githubusercontent.com/parthalon025/mordecai/main/scripts/install/get-mordecai.sh", second: "https://github.com/parthalon025/mordecai/releases/download/installer/get-mordecai.sh", file: "scripts/install/get-mordecai.sh" },
  uninstall: { address: "https://raw.githubusercontent.com/parthalon025/mordecai/main/scripts/install/uninstall-mac.sh", second: "https://github.com/parthalon025/mordecai/releases/download/installer/uninstall-mac.sh", file: "scripts/install/uninstall-mac.sh" },
};
export const LINE_KINDS = Object.keys(LINE_ROUTES);
/** Addresses a line's text may hold that curl is never asked for: Mordecai.zip in the install stops (the Manager's browser opens it). */
export const LINE_KNOWN_ADDRESSES = ["https://github.com/parthalon025/mordecai/releases/latest/download/Mordecai.zip"];
/** The first address the Mac's no-icon uninstall line fetches (the second is LINE_ROUTES.uninstall.second), and the file of the working tree the curl stand-in serves for it. */
export const UNINSTALL_LINE_ADDRESS = LINE_ROUTES.uninstall.address;
export const UNINSTALL_LINE_FILE = LINE_ROUTES.uninstall.file;
/** The shells a line may run under, with the flags of an interactive shell that runs one command and reads no start-up file. */
export const LINE_SHELLS = { bash: ["/bin/bash", "--norc", "-i", "-c"], zsh: ["/bin/zsh", "-f", "-i", "-c"] };
/** What an interactive shell says when it has no terminal of its own to control: noise the checks ignore. */
export const JOB_CONTROL_NOISE = /^(?:\S+: )?(?:no job control in this shell|cannot set terminal process group \(-?\d+\): Inappropriate ioctl for device|can't set tty process group.*)$/;
/** A transcript without the job-control noise lines. */
export const withoutJobControlNoise = (text) => text.split("\n").filter((l) => !JOB_CONTROL_NOISE.test(l.trim())).join("\n");

/** The addresses in a text. */
export const addressesIn = (text) => [...text.matchAll(/https?:\/\/[^\s"');]+/g)].map((m) => m[0]);

/**
 * The guide's Mac line of a kind, from the guide as the guide's one reader (readGuide, tests/lint/installer.mjs) returns it (the caller passes it:
 * the lint imports this harness's stand-ins, so this file never imports the lint): the code lines that fetch from
 * raw.githubusercontent.com. install is the first one under "The quickest way" that is not the Gestalt line; gestalt holds MORDECAI_GESTALT=1;
 * uninstall fetches uninstall-mac.sh. null when the guide holds none, or not exactly one of a kind other than install.
 */
export function macGuideLine(kind, guide) {
  if (!LINE_KINDS.includes(kind)) throw new Error(`No Mac line of kind '${kind}' (${LINE_KINDS.join(", ")}).`);
  const lines = guide.text.replace(/\r\n/g, "\n").split("\n");
  const quickest = lines.findIndex((l) => /^##\s+The quickest way\s*$/.test(l));
  const fetching = lines.map((text, at) => ({ text: text.trim(), at })).filter((l) => /(?:curl -fsSL|for u in) https:\/\/raw\.githubusercontent\.com\//.test(l.text));
  const isGestalt = (l) => l.text.includes("MORDECAI_GESTALT=1");
  if (kind === "install") return fetching.find((l) => l.at > quickest && !isGestalt(l) && l.text.includes("get-mordecai.sh"))?.text ?? null;
  const of = fetching.filter((l) => (kind === "gestalt" ? isGestalt(l) : l.text.includes("uninstall-mac.sh")));
  return of.length === 1 ? of[0].text : null;
}

/**
 * Every address a line asks curl for (the list after `for u in`, or an address after a bare `curl`) must be one the stand-in routes (`routes`' keys:
 * both of the kind's addresses, #316), and every other address in its text one it knows (`known`): the problems.
 */
export function lineAddressProblems(line, kind, routes = { [LINE_ROUTES[kind]?.address]: LINE_ROUTES[kind]?.file, [LINE_ROUTES[kind]?.second]: LINE_ROUTES[kind]?.file }, known = LINE_KNOWN_ADDRESSES) {
  if (!line) return [`INSTALL.md has no single Mac ${kind} line`];
  const listed = /\bfor u in ([^;]*);/.exec(line)?.[1].split(/\s+/).filter((u) => /^https?:\/\//.test(u)) ?? [];
  const asked = [...listed, ...[...line.matchAll(/curl\s+(?:-\S+\s+)*(https?:\/\/[^\s"')]+)/g)].map((m) => m[1])];
  return [
    ...(asked.length ? [] : [`the Mac ${kind} line asks curl for no address`]),
    ...asked.filter((u) => !(u in routes)).map((u) => `the Mac ${kind} line fetches ${u}, which the curl stand-in neither routes nor knows`),
    ...addressesIn(line).filter((u) => !asked.includes(u) && !known.includes(u)).map((u) => `the Mac ${kind} line holds ${u}, which the curl stand-in neither routes nor knows`),
  ];
}

/**
 * The route value for a phase's `curl` answer (CURL_MODES; serve by default; `curlSecond` answers the second address the same way): the file alone to serve it, else { mode, file }.
 */
export function lineRoute(mode = "serve", file) {
  if (!CURL_MODES.includes(mode)) throw new Error(`Unknown curl mode '${mode}' (${CURL_MODES.join(", ")}).`);
  return mode === "serve" ? file : { mode, file };
}

/** exitStatus: zero | nonzero. The problems when the line's own exit status (read from the file the runner's wrapper wrote) is not that. */
export function exitStatusProblems(want, got) {
  if (want === undefined) return [];
  if (!["zero", "nonzero"].includes(want)) return [`Unknown exitStatus '${want}' (zero, nonzero).`];
  if (got === null || got === undefined || !Number.isInteger(got)) return ["the line's exit status was never recorded"];
  return want === "zero" ? (got === 0 ? [] : [`the line ended with status ${got}, not 0`]) : got !== 0 ? [] : ["the line ended with status 0, not a failure"];
}

/** noAppFolder: no Mordecai folder was made (the problems). */
export function noAppFolderProblems(want, appDir) {
  return want === true && fs.existsSync(appDir) ? [`a Mordecai folder was made (${appDir})`] : [];
}

/** curlAsked: the addresses the line must have asked, in order (the problems); the curl stand-in's calls are what it recorded. */
export function curlAskedProblems(want, calls) {
  if (want === undefined) return [];
  const got = calls.map((c) => c.url);
  return got.length === want.length && got.every((u, n) => u === want[n]) ? [] : [`curl was asked for ${got.length ? got.join(", ") : "nothing"}, not ${want.length ? want.join(", ") : "nothing"}`];
}

// ---- The checks ----

/**
 * msCallCounts: a map from a call pattern (a regex, matched against each call's arguments joined by spaces, as the Windows harness's
 * MsCalls) to the exact number of calls this run must have made that match it, beside the presence-only msCalls. A different count
 * fails, naming it: one `^app deploy$` catches an update that ran twice.
 */
export function msCallCountProblems(counts, calls) {
  return Object.entries(counts ?? {}).flatMap(([re, want]) => {
    const got = calls.filter((c) => new RegExp(re).test(c.argv.join(" "))).length;
    return got === want ? [] : [`ms was asked ${got} time(s) for /${re}/, not ${want}`];
  });
}

// The app's own install (npm install, i or ci in the app folder, never the setup tool's with --prefix) and its build.
const isAppInstall = (call) => ["install", "i", "ci"].includes(call.argv?.[0]) && !call.argv.includes("--prefix");
const isBuild = (call) => call.argv?.[0] === "run" && call.argv?.[1] === "build";

/**
 * The guard by a phase's last app install (#386; the Windows harness's Test-AppBuild), which the stand-in setup tool's local-build refusal
 * was until a Git-backed deploy stopped needing a build folder: if that install exited 0, exactly one `npm run build` followed it; if
 * it failed and a stop ended the phase (`stopped`), no git push (`pushes`, this phase's count from Git's event trace) and no
 * `ms app deploy` ran after it. A phase with no app install has nothing to hold. The skip's half (a failed install, the skip words, no
 * build) arrives with the installer tickets.
 */
export function appBuildProblems({ npmCalls = [], msCalls = [], pushes = 0, stopped = false }) {
  const at = npmCalls.findLastIndex(isAppInstall);
  if (at < 0) return [];
  const last = npmCalls[at];
  if (last.exit === 0) {
    const builds = npmCalls.slice(at + 1).filter(isBuild).length;
    return builds === 1 ? [] : [`the app's install worked, but ${builds} npm run build followed it, not one`];
  }
  if (!stopped) return [];
  const since = Date.parse(last.at);
  const deploys = msCalls.filter((c) => msVerb(c) === "app deploy" && !(Date.parse(c.at) < since));
  return [
    ...(pushes ? [`the app's install failed and setup stopped, but it uploaded the copy anyway (${pushes} git push)`] : []),
    ...(deploys.length ? ["the app's install failed and setup stopped, but 'ms app deploy' ran after it"] : []),
  ];
}

/**
 * lockKept (#386; the Windows harness's LockKept): the uploaded commit (the last `ms app deploy` that found its commit pushed) carries the
 * release's package-lock.json (`release`, its text), line endings aside. Read from the app folder's Git, which holds the same commit.
 */
export function lockKeptProblems({ appDir, msCalls = [], release }) {
  const uploaded = msCalls.filter((c) => msVerb(c) === "app deploy" && c.pushed && c.head).at(-1);
  if (!uploaded) return ["lockKept: no commit was uploaded and deployed, so there is no uploaded package-lock.json to compare"];
  // None of the run's GIT_ variables: GIT_DIR would point Git at another repository than the app folder's (#400).
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
  const shown = spawnSync("git", ["-C", appDir, "show", `${uploaded.head}:package-lock.json`], { encoding: "utf8", env });
  if (shown.status !== 0) return [`the uploaded commit ${uploaded.head.slice(0, 7)} holds no package-lock.json`];
  const lf = (text) => String(text).replace(/\r\n/g, "\n");
  return lf(shown.stdout) === lf(release) ? [] : [`the uploaded commit's package-lock.json is not the release's (commit ${uploaded.head.slice(0, 7)})`];
}

/**
 * appFilesAs (#348; the Windows harness's AppFilesAs): a map from a file in the app folder to a copy a set-up step kept in the sandbox's
 * harness folder; after the phase each must equal its copy, byte for byte.
 */
export function appFilesAsProblems(map, { appDir, harness }) {
  return Object.entries(map ?? {}).flatMap(([file, copy]) => {
    const saved = path.join(harness, copy);
    if (!fs.existsSync(saved)) throw new Error(`appFilesAs: no saved copy ${copy} in the harness folder.`);
    const now = path.join(appDir, file);
    if (!fs.existsSync(now)) return [`the app folder has no '${file}'`];
    return fs.readFileSync(now).equals(fs.readFileSync(saved)) ? [] : [`the app folder's '${file}' isn't the one saved before the run (${copy})`];
  });
}

/**
 * appLacks (#351; the Windows harness's AppLacks): names the app folder must not hold after the phase. tempLacks: names (a * stands
 * for any run of characters) the sandbox's temporary folder must not hold after the phase ("mordecai-download-*": the download).
 */
export function appLacksProblems(names, appDir) {
  return (names ?? []).filter((n) => fs.existsSync(path.join(appDir, n))).map((n) => `the app folder has '${n}'`);
}
export function tempLacksProblems(patterns, tmp) {
  const held = fs.existsSync(tmp) ? fs.readdirSync(tmp) : [];
  const like = (p) => new RegExp(`^${p.split("*").map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);
  return (patterns ?? []).filter((p) => held.some((n) => like(p).test(n))).map((p) => `the temporary folder still holds '${p}'`);
}

/**
 * firstApp (#351; the Windows harness's FirstApp): a new computer's run updates the app the scenario's first registration made.
 * `earlier`: the setup-tool calls of the phases before this one; `calls` and `hostCalls`: this phase's, and the stand-in Git host's log
 * for it. Every deploy of this phase that worked is of that app's id, the app folder's ms.config.json carries it, the last deploy's
 * commit has the commit that app first published in its history (the bare repository the stand-in host serves), and an upload of
 * this phase reached the host for that app. Returns the failures.
 */
export function firstAppProblems({ sandbox, appDir, earlier, calls, hostCalls }) {
  const init = earlier.find((c) => msVerb(c) === "app init" && c.exit === 0);
  if (!init) return ["firstApp: no earlier phase registered an app"];
  const published = earlier.find((c) => msVerb(c) === "app deploy" && c.exit === 0 && c.appId === init.appId);
  if (!published) return [`firstApp: the first app (${init.appId}) was never published`];
  const deploys = calls.filter((c) => msVerb(c) === "app deploy" && c.exit === 0);
  if (!deploys.length) return ["firstApp: this run published nothing"];
  const failures = deploys.filter((d) => d.appId !== init.appId).map((d) => `this run published the app ${d.appId}, not the first app ${init.appId}`);
  const config = path.join(appDir, "ms.config.json");
  if (!fs.existsSync(config) || !fs.readFileSync(config, "utf8").includes(init.appId)) failures.push(`the app folder's ms.config.json doesn't carry the first app's id (${init.appId})`);
  const bare = path.join(sandbox.harness, "remotes", `${init.appId}.git`);
  const ancestor = spawnSync("git", ["--git-dir", bare, "merge-base", "--is-ancestor", published.head, deploys.at(-1).head], { encoding: "utf8" });
  if (ancestor.status !== 0) failures.push(`the commit published (${deploys.at(-1).head}) isn't on top of the first app's history (its first publish, ${published.head})`);
  // The upload reached the host: it signed in and the host answered for the first app's repository.
  if (!hostCalls.some((h) => h.service === "git-receive-pack" && h.status === 200 && String(h.path ?? "").startsWith(`/${init.appId}.git/`))) failures.push(`this run's upload never reached the stand-in Git host for the first app (${init.appId})`);
  return failures;
}

/**
 * msCalls (#293): regexes, each matched against the arguments of the setup-tool calls the run recorded, joined by spaces (the Windows
 * harness's MsCalls). Each must match at least one call; a pattern no call matched is reported, naming it. Presence only: how many is
 * msCallCounts' question, which of the tool's verbs must never be reached is noMsCalls'.
 */
export function msCallProblems(patterns, calls) {
  return (patterns ?? []).flatMap((re) => (calls.some((c) => new RegExp(re).test(c.argv.join(" "))) ? [] : [`ms was never asked for /${re}/`]));
}

/**
 * msOrder (#358; the Windows harness's MsOrder): regexes, matched as msCalls, whose first matching calls this run made in this order
 * (["^auth logout$", "^auth login$"]: the sign-out comes before the new sign-in). Each must have been made. The first problem only.
 */
export function msOrderProblems(order, calls) {
  if (!order?.length) return [];
  const asked = calls.map((c) => c.argv.join(" "));
  const at = order.map((re) => asked.findIndex((a) => new RegExp(re).test(a)));
  for (let i = 0; i < order.length; i++) {
    if (at[i] < 0) return [`ms was never asked for /${order[i]}/ (it was asked: ${asked.join(" | ")})`];
    if (i > 0 && at[i] < at[i - 1]) return [`ms was asked /${order[i]}/ before /${order[i - 1]}/ (it was asked: ${asked.join(" | ")})`];
  }
  return [];
}

/**
 * What is wrong with a phase's stand-in modes: the problem as a sentence, or null. A phase's `git` must be a mode of fake-git.mjs path-git,
 * its `xcodeSelect` one of mac-standin.mjs XCODE_SELECT_MODES, its `gcmDownload` one of DOWNLOAD_VARIANTS; any other word is a typo the
 * runner refuses instead of ignoring.
 */
export function phaseModeProblem(phase) {
  if (phase.git !== undefined && !(phase.git in PATH_GIT_MODES)) return `Unknown stand-in Git '${phase.git}' (${Object.keys(PATH_GIT_MODES).join(", ")}).`;
  if (phase.xcodeSelect !== undefined && !XCODE_SELECT_MODES.includes(phase.xcodeSelect)) return `Unknown stand-in xcode-select '${phase.xcodeSelect}' (${XCODE_SELECT_MODES.join(", ")}).`;
  if (phase.gcmDownload !== undefined && !DOWNLOAD_VARIANTS.includes(phase.gcmDownload)) return `Unknown gcmDownload variant '${phase.gcmDownload}' (${DOWNLOAD_VARIANTS.join(", ")}).`;
  if (phase.nodeDownload !== undefined && !DOWNLOAD_VARIANTS.includes(phase.nodeDownload)) return `Unknown nodeDownload variant '${phase.nodeDownload}' (${DOWNLOAD_VARIANTS.join(", ")}).`;
  if (phase.node !== undefined && !(phase.node in NODE_MODES)) return `Unknown stand-in node '${phase.node}' (${Object.keys(NODE_MODES).join(", ")}).`;
  if (phase.chip !== undefined && !CHIPS.includes(phase.chip)) return `Unknown chip '${phase.chip}' (${CHIPS.join(", ")}).`;
  if (phase.curlMode !== undefined && !CURL_NETWORKS.includes(phase.curlMode)) return `Unknown stand-in curl network '${phase.curlMode}' (${CURL_NETWORKS.join(", ")}).`;
  if (phase.curlProxied !== undefined && phase.entry !== "update-icon") return "curlProxied reads the Update icon's fetches: it needs entry update-icon.";
  if (phase.noNode && phase.node !== undefined) return "A phase with no Node.js on PATH (noNode) can't also name a stand-in node.";
  return null;
}

/**
 * A phase's xcodeInstallCalls: the exact number of `xcode-select --install` calls this run must have made (the xcode-select stand-in's
 * records), as the licence stops must make none and the working path exactly one. Empty when the phase names none.
 */
export function xcodeInstallCallProblems(want, calls) {
  if (want === undefined) return [];
  const got = calls.filter((c) => c.argv.includes("--install")).length;
  return got === want ? [] : [`xcode-select was asked to --install ${got} time(s), not ${want}`];
}

// ---- The certificate retry (#339) ----

/** Whether one logged npm or ms call ran with Node.js trusting the computer's certificates (the trust option in its NODE_OPTIONS). */
const callTrusts = (call) => trustsComputerCertificates(call.nodeOptions);

/**
 * The certificate retry as the stand-in npm's and ms's logs show it, against a phase's keys (the Windows harness's Test-TrustRetry).
 *   npmInstalls      "plain"/"trust" for each npm install and npm ci of the run, in order (the setup tool's and the app's)
 *   trustStays       every npm and ms call from the first trusting one on trusts too (the rest of the run)
 *   nodeOptionsKept  text every trusting call's NODE_OPTIONS still holds (the Manager's own options)
 *   noTrust          no call trusts (a failure that isn't a certificate one never retries)
 *   msTrust          { <regex>: "plain"/"trust" for each ms call of that kind, in order }: { "^auth login$": ["plain", "trust"] } is a
 *                    sign-in that failed on a certificate and was tried once more with the trust option
 * Returns the problems.
 */
export function trustRetryProblems({ npmCalls = [], msCalls = [], phase = {} }) {
  const problems = [];
  const installs = npmCalls.filter((c) => ["install", "i", "ci"].includes(c.argv?.[0]));
  if (phase.npmInstalls !== undefined) {
    const got = installs.map((c) => (callTrusts(c) ? "trust" : "plain")).join(",");
    const want = phase.npmInstalls.join(",");
    if (got !== want) problems.push(`npm installs ran as [${got}], not [${want}] ('trust': with the computer's certificates; npm ${installs.map((c) => c.argv.join(" ")).join(" | ")})`);
  }
  const all = [
    ...npmCalls.map((c) => ({ at: Date.parse(c.at), what: `npm ${c.argv.join(" ")}`, call: c })),
    ...msCalls.map((c) => ({ at: Date.parse(c.at), what: `ms ${c.argv.join(" ")}`, call: c })),
  ].sort((a, b) => a.at - b.at);
  if (phase.trustStays) {
    const first = all.findIndex((c) => callTrusts(c.call));
    if (first < 0) problems.push("no npm or ms call ever ran with the computer's certificates");
    else {
      const lost = all.slice(first).filter((c) => !callTrusts(c.call));
      if (lost.length) problems.push(`after the retry these calls ran without the computer's certificates: ${lost.map((c) => c.what).join(" | ")}`);
    }
  }
  if (phase.nodeOptionsKept) {
    const dropped = all.filter((c) => callTrusts(c.call) && !String(c.call.nodeOptions).includes(phase.nodeOptionsKept));
    if (dropped.length) problems.push(`the retry dropped NODE_OPTIONS' '${phase.nodeOptionsKept}' from: ${dropped.map((c) => `${c.what} (NODE_OPTIONS=${c.call.nodeOptions})`).join(" | ")}`);
  }
  for (const [re, want] of Object.entries(phase.msTrust ?? {})) {
    const got = msCalls.filter((c) => new RegExp(re).test(c.argv.join(" "))).map((c) => (callTrusts(c) ? "trust" : "plain")).join(",");
    if (got !== want.join(",")) problems.push(`ms calls matching ${re} ran as [${got}], not [${want.join(",")}] ('trust': with the computer's certificates)`);
  }
  if (phase.noTrust) {
    const trusted = all.filter((c) => callTrusts(c.call));
    if (trusted.length) problems.push(`a call ran with the computer's certificates, though nothing failed on a certificate: ${trusted.map((c) => c.what).join(" | ")}`);
  }
  return problems;
}

// ---- A network that needs a proxy (#377, #379): every phase reads the computer's proxy from a settings fixture ----

/** The settings fixtures a phase may name (proxySettings): none (every phase's default), manual, script (proxy-samples.mjs). */
export const PROXY_SETTINGS = Object.keys(HARNESS_MAC_PROXY_SETTINGS);
/**
 * The run proxies a phase may name (runProxy), each the run's own HTTPS_PROXY, HTTP_PROXY and their lower-case spellings: fixture,
 * the settings fixture's own proxy; own (#381), the stand-in Git host's port whatever the fixture (its inspecting proxy, which
 * proxyAnswer says how to answer, #382); credential (#381), the same behind a made-up user name and password, which setup must never
 * send, show or write; held (#382), HELD_PROXY, a port nothing listens on, so Git fails at once with "Failed to connect".
 */
export const RUN_PROXIES = ["fixture", "own", "credential", "held"];
/** The closed port a phase's held proxy names: port 1 on loopback, where nothing listens on a Mac or in the Docker job. */
export const HELD_PROXY = "http://127.0.0.1:1";
/** Git's own proxy setting a phase may name (gitProxy): held, http.proxy = HELD_PROXY for this run's Git only (GIT_CONFIG_COUNT). */
export const GIT_PROXIES = ["held"];
/** How the stand-in Git host's inspecting proxy answers each CONNECT (proxyAnswer, #382): refuse (403) or sign-in (407). */
export const PROXY_ANSWERS = ["refuse", "sign-in"];
/** The variables no phase sets through env, in any letter case: a phase proxy is a named option, and the lever is the harness's. */
export const PROXY_ENV_NAMES = ["HTTPS_PROXY", "HTTP_PROXY", "ALL_PROXY", "NO_PROXY", "NODE_USE_ENV_PROXY", "MORDECAI_PROXY_SETTINGS"];
// The variables that name a proxy, in any letter case.
const PROXY_ADDRESS_NAMES = ["HTTPS_PROXY", "HTTP_PROXY", "ALL_PROXY"];
// A proxy variable's host ("" when it names none).
const hostOf = (value) => /^(?:[a-z][a-z0-9+.-]*:\/\/)?(?:[^@/]*@)?(\[[^\]]*\]|[^:/@]+)/i.exec(String(value ?? "").trim())?.[1] ?? "";

/** The hosts a settings fixture names: every "<...>Proxy : <host>" value, and the host of every address in it. */
export function settingsHosts(text) {
  const hosts = [];
  for (const m of String(text).matchAll(/^\s*\w*Proxy : (.*?)\s*$/gm)) hosts.push(m[1]);
  for (const m of String(text).matchAll(/\b[a-z][a-z0-9+.-]*:\/\/(?:[^@/\s]*@)?(\[[^\]]*\]|[^:/\s]+)/gi)) hosts.push(m[1]);
  return hosts;
}

/** What is wrong with a phase's proxy options, or null: a proxy variable, NODE_USE_ENV_PROXY or the lever in its env, or an unknown option. */
export function proxyPhaseProblem(phase) {
  const named = Object.keys(phase.env ?? {}).filter((k) => PROXY_ENV_NAMES.includes(k.toUpperCase()));
  if (named.length) return `A phase sets ${named.join(", ")} in env: a phase proxy is a named option (proxySettings, runProxy), never env.`;
  if (phase.proxySettings !== undefined && !PROXY_SETTINGS.includes(phase.proxySettings)) return `Unknown proxySettings '${phase.proxySettings}' (${PROXY_SETTINGS.join(", ")}).`;
  if (phase.runProxy !== undefined && !RUN_PROXIES.includes(phase.runProxy)) return `Unknown runProxy '${phase.runProxy}' (${RUN_PROXIES.join(", ")}).`;
  if (phase.runProxy === "fixture" && phase.proxySettings !== "manual") return "runProxy fixture names the settings fixture's proxy: it needs proxySettings manual.";
  if (phase.gitProxy !== undefined && !GIT_PROXIES.includes(phase.gitProxy)) return `Unknown gitProxy '${phase.gitProxy}' (${GIT_PROXIES.join(", ")}).`;
  if (phase.proxyAnswer !== undefined && !PROXY_ANSWERS.includes(phase.proxyAnswer)) return `Unknown proxyAnswer '${phase.proxyAnswer}' (${PROXY_ANSWERS.join(", ")}).`;
  return null;
}

/**
 * A phase's proxy environment (#379 owns the Mac harness's): { extra, proxy } or { problem }. Every phase gets MORDECAI_PROXY_SETTINGS,
 * the settings fixture it names (proxySettings, none by default) written to the harness folder with `port` (the stand-in Git host's, so
 * nothing that goes through the proxy reaches the network), and FAKE_NPM_PROXY, the fixture's proxy ("" for none and script), which the
 * stand-in npm's offline modes wait for. runProxy sets the run's HTTPS_PROXY, HTTP_PROXY and their lower-case spellings: fixture to it,
 * own to the stand-in Git host's proxy (the manual fixture's, as the port is the host's), credential to that behind a made-up user name,
 * held to HELD_PROXY. gitProxy held sets Git's own http.proxy to HELD_PROXY for this run (GIT_CONFIG_COUNT, which setup adds to, never
 * reads). `standIn` is the stand-in host's proxy.
 * Refused: proxyPhaseProblem's, and a fixture that names any host but 127.0.0.1 (`settings` is the fixtures, for the self-test).
 */
export function proxyPhase({ dir, phase, index = 0, port, settings = HARNESS_MAC_PROXY_SETTINGS }) {
  const problem = proxyPhaseProblem(phase);
  if (problem) return { problem };
  const kind = phase.proxySettings ?? "none";
  const text = settings[kind].replaceAll("{port}", String(port));
  const off = settingsHosts(text).filter((host) => host !== "127.0.0.1");
  if (off.length) return { problem: `The settings fixture '${kind}' names ${off.join(", ")}: a settings fixture names 127.0.0.1 only.` };
  const file = path.join(dir, `proxy-settings-${index + 1}.txt`);
  fs.writeFileSync(file, text);
  const fixture = kind === "manual" ? `http://127.0.0.1:${port}` : "";
  const standIn = `http://127.0.0.1:${port}`;
  const extra = { MORDECAI_PROXY_SETTINGS: file, FAKE_NPM_PROXY: fixture };
  // The run's own proxy: the fixture's, the stand-in host's (own; credential with a made-up user name), or the held port.
  const own = { fixture, own: standIn, credential: `http://user:secret@127.0.0.1:${port}`, held: HELD_PROXY }[phase.runProxy] ?? "";
  for (const name of ["HTTPS_PROXY", "HTTP_PROXY", "https_proxy", "http_proxy"]) if (own) extra[name] = own;
  if (phase.gitProxy === "held") Object.assign(extra, { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "http.proxy", GIT_CONFIG_VALUE_0: HELD_PROXY });
  // The proxy a call through it names (npmProxied, msProxied): the stand-in host's for own and credential (without the user name).
  return { extra, proxy: ["own", "credential"].includes(phase.runProxy) ? standIn : fixture, standIn };
}

/** The installer environment's proxy variables that name a host other than 127.0.0.1, in any letter case: the harness refuses the phase. */
export function envProxyProblems(env) {
  return Object.entries(env)
    .filter(([name, value]) => PROXY_ADDRESS_NAMES.includes(name.toUpperCase()) && value && hostOf(value) !== "127.0.0.1")
    .map(([name, value]) => `the phase's ${name} names ${hostOf(value) || value}: a phase proxy names 127.0.0.1 only`);
}

const LOOPBACK_ENTRIES = ["localhost", "127.0.0.1", "::1"];
const holdsLoopback = (list) => LOOPBACK_ENTRIES.every((entry) => String(list ?? "").split(",").map((e) => e.trim().toLowerCase()).includes(entry));
/**
 * How one logged npm or ms call reached the network: "proxy" through `proxy` as a Mac retry sets it (HTTPS_PROXY, https_proxy,
 * HTTP_PROXY and http_proxy all `proxy`, NO_PROXY and no_proxy holding loopback, NODE_USE_ENV_PROXY=1); "direct" with no proxy
 * variable at all; "other" for anything between.
 */
export function callRoute(call, proxy) {
  const p = call.proxy ?? {};
  const upper = p.exact?.upper ?? {};
  const lower = p.exact?.lower ?? {};
  const named = [upper.https, lower.https, upper.http, lower.http];
  if (!p.https && !p.http && named.every((v) => !v)) return "direct";
  if (proxy && named.every((v) => v === proxy) && holdsLoopback(upper.noProxy) && holdsLoopback(lower.noProxy) && p.useEnvProxy === "1") return "proxy";
  return "other";
}

/**
 * The proxy retry as the stand-in npm's and ms's logs show it, against a phase's keys (the Windows harness's NpmProxied, ProxyStays):
 *   npmProxied  "direct"/"proxy" for each npm install and npm ci of the run, in order (callRoute, through the fixture's `proxy`)
 *   proxyStays  every npm and ms call from the first one through the proxy on goes through it too (the rest of the run)
 *   msProxied   { <regex>: "direct"/"proxy" for each ms call of that kind, in order } (#381): direct is any call not through the proxy
 * Returns the problems.
 */
export function npmProxyProblems({ npmCalls = [], msCalls = [], phase = {}, proxy = "" }) {
  const problems = [];
  for (const [re, want] of Object.entries(phase.msProxied ?? {})) {
    const got = msCalls.filter((c) => new RegExp(re).test(c.argv.join(" "))).map((c) => (callRoute(c, proxy) === "proxy" ? "proxy" : "direct")).join(",");
    if (got !== want.join(",")) problems.push(`ms calls matching ${re} went [${got}], not [${want.join(",")}] ('proxy': through ${proxy || "the fixture's proxy"} with every spelling, loopback left out and NODE_USE_ENV_PROXY=1)`);
  }
  if (phase.npmProxied !== undefined) {
    const installs = npmCalls.filter((c) => ["install", "i", "ci"].includes(c.argv?.[0]));
    const got = installs.map((c) => callRoute(c, proxy)).join(",");
    if (got !== phase.npmProxied.join(",")) problems.push(`npm installs went [${got}], not [${phase.npmProxied.join(",")}] ('proxy': through ${proxy || "the fixture's proxy"} with every spelling, loopback left out and NODE_USE_ENV_PROXY=1)`);
  }
  if (phase.proxyStays) {
    const all = [
      ...npmCalls.map((c) => ({ at: Date.parse(c.at), what: `npm ${c.argv.join(" ")}`, call: c })),
      ...msCalls.map((c) => ({ at: Date.parse(c.at), what: `ms ${c.argv.join(" ")}`, call: c })),
    ].sort((a, b) => a.at - b.at);
    const first = all.findIndex((c) => callRoute(c.call, proxy) === "proxy");
    if (first < 0) problems.push("no npm or ms call ever went through the computer's proxy");
    else {
      const lost = all.slice(first).filter((c) => callRoute(c.call, proxy) !== "proxy");
      if (lost.length) problems.push(`after the retry these calls didn't go through the computer's proxy: ${lost.map((c) => c.what).join(" | ")}`);
    }
  }
  return problems;
}

/**
 * msSameEnv { <regex>: <regex> } (#357): the last ms call matching each key reached the stand-in with the same proxy record (every spelling
 * of HTTPS_PROXY and HTTP_PROXY, NO_PROXY and no_proxy, NODE_USE_ENV_PROXY) and the same NODE_OPTIONS (the trust option) as the last one
 * matching its value: { "^auth login$": "^app init" } holds that the sign-in, which the Mac runs through the setup Module's runner, gets
 * exactly what registering gets. A pattern no call matched is a problem too. Returns the problems.
 */
export function msSameEnvProblems(msCalls = [], phase = {}) {
  const problems = [];
  const last = (re) => msCalls.filter((c) => new RegExp(re).test(c.argv.join(" "))).at(-1);
  const settings = (c) => JSON.stringify({ proxy: c.proxy ?? null, nodeOptions: c.nodeOptions ?? "" });
  for (const [re, as] of Object.entries(phase.msSameEnv ?? {})) {
    const [a, b] = [last(re), last(as)];
    if (!a || !b) problems.push(`msSameEnv: no ms call matched ${!a ? re : as}`);
    else if (settings(a) !== settings(b)) problems.push(`the ms call matching ${re} had ${settings(a)}, not what the one matching ${as} had: ${settings(b)}`);
  }
  return problems;
}

/**
 * How each git push of a run went, in order, from Git's event trace (fake-git.mjs tracedPushes, pushRoute): "direct" (no HTTPS_PROXY),
 * "held" (HELD_PROXY), "stand-in" (the stand-in Git host's proxy, `standIn`) or "stand-in+loopback" (that, with loopback in NO_PROXY).
 * `skip`: the pushes of earlier phases.
 */
export function pushRoutes(sandbox, standIn, skip = 0) {
  const trace = read(sandbox.gitTrace2);
  return trace === null ? [] : tracedPushes(trace).slice(skip).map((p) => pushRoute(p, { held: HELD_PROXY, standIn }));
}

/**
 * The upload through a proxy (#382) against a phase's keys (the Windows harness's PushProxied, Connects, ConnectTo):
 *   pushProxied  how each git push of the run went, in order (pushRoutes)
 *   connects     how many CONNECT requests the stand-in host's inspecting proxy answered in this run (`hostCalls`, its log's lines)
 *   connectTo    the host:port every CONNECT request of this run asked for
 */
export function pushProxyProblems({ pushes = [], hostCalls = [], phase = {} }) {
  const problems = [];
  if (phase.pushProxied && pushes.join(",") !== phase.pushProxied.join(",")) problems.push(`the pushes went [${pushes.join(", ")}], not [${phase.pushProxied.join(", ")}]`);
  const connects = hostCalls.filter((c) => c.method === "CONNECT");
  if (phase.connects !== undefined && connects.length !== phase.connects) problems.push(`the stand-in proxy answered ${connects.length} CONNECT request(s) in this run, not ${phase.connects}`);
  if (phase.connectTo) for (const c of connects.filter((c) => c.path !== phase.connectTo)) problems.push(`a CONNECT request asked for ${c.path}, not ${phase.connectTo}`);
  return problems;
}

/**
 * How each of the curl stand-in's calls reached the network (#383), against a phase's curlProxied ("direct"/"proxy" for each call, in
 * order): "proxy" through `proxy` (the settings fixture's) with -x, and https_proxy that proxy too; "direct" with no -x and no
 * https_proxy; "other" for anything between. Returns the problems; none when the phase names no curlProxied.
 */
export function curlProxiedProblems(want, curlCalls = [], proxy = "") {
  if (want === undefined) return [];
  const route = (c) => (!c.proxy && !c.httpsProxy ? "direct" : proxy && c.proxy === proxy && c.httpsProxy === proxy ? "proxy" : "other");
  const got = curlCalls.map(route).join(",");
  return got === want.join(",") ? [] : [`the Update icon's curl calls went [${got}], not [${want.join(",")}] ('proxy': -x ${proxy || "the fixture's proxy"} and https_proxy the same)`];
}

/**
 * notLogged (#381): each text no harness log of the run holds, in any letter case: every file under the sandbox's harness folder (the
 * stand-ins' logs, Git's trace) and the run's own log so far. A hit names the text and the file, never the line around it.
 */
export function notLoggedProblems({ harness, log, texts = [] }) {
  const files = [];
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory() && !entry.isSymbolicLink()) walk(full);
      else if (entry.isFile()) files.push(full);
    }
  };
  if (harness && fs.existsSync(harness)) walk(harness);
  if (log && fs.existsSync(log)) files.push(log);
  return files.flatMap((file) => {
    const text = fs.readFileSync(file, "latin1").toLowerCase();
    return texts.filter((t) => text.includes(t.toLowerCase())).map((t) => `the harness log ${file} holds '${t}'`);
  });
}

/** A proxy address with any user name and password written <credentials>, as the stand-ins and the run's log write it (#381). */
export const withoutCredentials = (value) => String(value ?? "").replace(/^([a-z][a-z0-9+.-]*:\/\/)?[^@/]*@/i, "$1<credentials>@");

/** noCanary: the files named CANARY anywhere under `dir` (a value the retry handed on that a shell ran as a command would leave one). */
export function canaryProblems(dir) {
  const found = [];
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.name === "CANARY") found.push(full);
      if (entry.isDirectory() && !entry.isSymbolicLink()) walk(full);
    }
  };
  if (fs.existsSync(dir)) walk(dir);
  return found.map((file) => `a CANARY file exists (${file}): a value setup handed on ran as a command`);
}

/**
 * stopDialog: regexes the last "Setup stopped." dialog's own text must match, line breaks and all (lastSaw reads the last message with
 * every run of white space made one space, so it can't see a blank line). Returns the problems.
 */
export function stopDialogProblems(patterns, records) {
  if (!patterns?.length) return [];
  const stop = records.dialogs.filter((d) => /^Setup stopped\./.test(d.text)).at(-1);
  if (!stop) return [`there was no "Setup stopped." dialog to hold to: ${patterns.join(", ")}`];
  return patterns.filter((re) => !new RegExp(re).test(stop.text)).map((re) => `the stop dialog never showed: ${re} (it said: ${JSON.stringify(stop.text)})`);
}

/** The sandbox home's files a run must never change (globalUnchanged): npm's and Git's own settings, and the shell profiles. */
export const GLOBAL_SETTING_FILES = [".npmrc", ".gitconfig", ".bashrc", ".bash_profile", ".bash_login", ".profile", ".zshrc", ".zprofile", ".zshenv", ".zlogin"];

/** What each of GLOBAL_SETTING_FILES in the sandbox home holds now (null: no such file). */
export function globalSettings(sandbox) {
  return Object.fromEntries(GLOBAL_SETTING_FILES.map((name) => {
    const file = path.join(sandbox.home, name);
    return [name, fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null];
  }));
}

/** The settings files the run changed, between two globalSettings readings. */
export function globalSettingProblems(before, after) {
  return Object.keys(before).filter((name) => before[name] !== after[name]).map((name) => `the run changed the home's ${name} (a setting outside the run)`);
}

/** The setup tool's verb for a logged call: "app add data-source", "auth login", "app share link create", "--version". */
export function msVerb(call) {
  const words = call.argv.filter((a) => !a.startsWith("--"));
  if (words.length >= 3 && words[0] === "app" && words[1] === "add") return "app add data-source";
  if (words.length >= 4 && words[1] === "share" && words[2] === "link") return "app share link create";
  if (words.length >= 2 && ["app", "auth"].includes(words[0])) return `${words[0]} ${words[1]}`;
  if (call.argv.includes("--version")) return "--version";
  return call.argv.join(" ");
}

/**
 * Registering, adding a connector and signing in must run with standard output on the Terminal (a pseudo-terminal here): the real tool
 * draws its prompts there, and its spinners and sign-in check look at it. The stand-in records where it was; a call whose standard
 * output an installer took away is a prompt the Manager would never see. Returns the failures.
 */
export function testMsConsole(calls) {
  const failures = [];
  for (const c of calls.filter((x) => ["auth login", "app init", "app add data-source", "app clone"].includes(msVerb(x)))) {
    if (c.stdout === "redirected") failures.push(`'ms ${c.argv.join(" ")}' ran with its standard output taken away from the Terminal, so its prompts would never show`);
    else if (c.stdout !== "console") failures.push(`'ms ${msVerb(c)}' ran with its standard output not on a terminal (the stand-in recorded: ${c.stdout ?? "nothing"})`);
  }
  return failures;
}

const executable = (file) => fs.existsSync(file) && (fs.statSync(file).mode & 0o111) !== 0;

/**
 * Registering writes the setup tool into package.json's devDependencies; the release already lists it there, so the app's package.json
 * stays the release's, byte for byte (an edit would be committed into the Manager's copy and differ on every update). A run is macOS
 * only, so line endings never differ. Returns the failures.
 */
export function testManifest(appDir) {
  const manifest = path.join(appDir, "package.json");
  if (!fs.existsSync(manifest)) return [`no package.json in ${appDir}`];
  if (!fs.readFileSync(manifest).equals(fs.readFileSync(path.join(REPO_ROOT, "package.json")))) return ["the app's package.json differs from the release's (the setup tool's devDependency edit changed it)"];
  return [];
}

/**
 * What a phase with `desktopRefused` must show (the Desktop could not be written): no Desktop icons, and the open stand-in asked
 * exactly once, to open the setup folder, which holds the icons. Returns the failures.
 */
export function desktopRefusedProblems({ sandbox, records }) {
  const failures = [];
  for (const n of ["Update Mordecai.command", "Uninstall Mordecai.command"]) {
    if (fs.existsSync(path.join(sandbox.desktop, n))) failures.push(`'${n}' is on the Desktop, though its write was refused`);
  }
  const opened = records.opens.map((o) => o.argv.filter((a) => !a.startsWith("-")));
  if (!opened.length) failures.push(`setup opened nothing, not the setup folder ${sandbox.setup}`);
  else if (opened.length !== 1 || opened[0].length !== 1 || real(opened[0][0]) !== real(sandbox.setup)) failures.push(`setup was asked to open ${records.opens.map((o) => o.argv.join(" ")).join("; ")}, not just the setup folder ${sandbox.setup}`);
  return failures;
}

/**
 * The checks every finished install must pass, the Windows harness's (harness.psm1 Test-Install) where the step exists on a Mac, and
 * the Mac-only ones. `calls` are the setup tool's calls of this run only, `npmCalls` its npm calls, `records` what the stand-ins
 * recorded. Returns the failures.
 */
export function testInstall({ sandbox, appDir, calls, npmCalls = [], records, version, update = false, addsAllowed = false, expectName = "Mordecai", gestalt = "none", lock = null, desktopRefused = false, toolReplaced = false }) {
  const failures = [];
  const pin = pinnedCli();
  const verbs = calls.map(msVerb);
  const status = calls.filter((c) => msVerb(c) === "auth status");
  if (status.length && status[0].signedIn === false && !verbs.includes("auth login")) failures.push(`signed out, but the sign-in step never ran ('ms auth status' exited ${status[0].exit} when signed out)`);
  const inits = calls.filter((c) => msVerb(c) === "app init");
  const addCalls = calls.filter((c) => msVerb(c) === "app add data-source");
  const gestaltCalls = addCalls.filter((c) => c.connector === GESTALT_CONNECTOR);
  const adds = addCalls.filter((c) => c.exit === 0 && c.connector !== GESTALT_CONNECTOR).map((c) => c.connector);
  const deploys = calls.filter((c) => msVerb(c) === "app deploy");
  if (update) {
    // The setup folder already holds the right tool: an update that installs it again misreads the folder. toolReplaced (#351): a setup
    // folder that isn't the lock's (a new computer has none) gets the tool once, with npm ci from the lock.
    const toolInstalls = npmCalls.filter((c) => c.argv.includes("--prefix") && (c.argv.includes("install") || c.argv.includes("ci")));
    if (toolReplaced) {
      if (toolInstalls.length !== 1 || !toolInstalls[0].argv.includes("ci")) failures.push(`the setup tool was installed ${toolInstalls.length} time(s) (${toolInstalls.map((c) => c.argv.join(" ")).join("; ") || "none"}), not once with npm ci from the lock`);
    } else if (toolInstalls.length) failures.push("an update installed Microsoft's setup tool again");
    if (inits.length) failures.push(`an update ran 'ms app init' ${inits.length} time(s); it must keep the app it registered`);
    if (adds.length && !addsAllowed) failures.push(`an update added data sources again: ${adds.join(", ")}`);
  } else {
    // Registered once: a registration that failed and was tried once more (#381's retry through a proxy) counts once.
    const registered = inits.filter((c) => c.exit === 0);
    if (registered.length !== 1) failures.push(`'ms app init' registered ${registered.length} times, not once (${inits.length} call(s))`);
    else if (!registered[0].argv.includes(expectName)) failures.push(`'ms app init' got the name '${registered[0].argv[registered[0].argv.indexOf("--display-name") + 1]}', not '${expectName}'`);
    const missing = CONNECTORS.filter((c) => !adds.includes(c));
    if (missing.length) failures.push(`data sources not added: ${missing.join(", ")}`);
  }
  if (verbs.includes("app remove")) failures.push("'ms app remove' ran: an install or update never removes a connection");
  if (gestalt === "none" && gestaltCalls.length) failures.push("Microsoft Copilot Studio was added without being asked for (MORDECAI_GESTALT, or the 'gestalt' setting)");
  if (gestalt === "added" && !gestaltCalls.some((c) => c.exit === 0)) failures.push("Microsoft Copilot Studio was asked for, but never connected");
  if (gestalt === "failed" && !gestaltCalls.some((c) => c.exit !== 0)) failures.push("Microsoft Copilot Studio was asked for, but the add never failed");
  if (["kept", "remembered"].includes(gestalt) && gestaltCalls.length) failures.push("a Copilot Studio connection the copy already had was added again");
  if (!deploys.some((c) => c.exit === 0)) failures.push("'ms app deploy' never succeeded");
  else if (!deploys.some((c) => c.exit === 0 && c.pushed)) failures.push("the commit deployed was never pushed to the app's git remote");
  if (calls.some((c) => c.wouldOpenBrowser)) failures.push("'ms app play' ran without --no-browser (it would open a browser)");
  if (!verbs.includes("app play")) failures.push("'ms app play --no-browser' never ran, so there is no link to copy");

  failures.push(...testManifest(appDir));

  const config = path.join(appDir, "ms.config.json");
  if (!fs.existsSync(config)) failures.push(`no ms.config.json in ${appDir}`);
  else {
    const text = fs.readFileSync(config, "utf8");
    if (text.includes(ORIGINAL_APP_ID)) failures.push("ms.config.json still carries the original author's app id");
    const notIn = CONNECTORS.filter((c) => !new RegExp(`"(shared_)?${c}"`).test(text));
    if (notIn.length) failures.push(`ms.config.json lacks connectors: ${notIn.join(", ")}`);
    const hasGestalt = new RegExp(`"(shared_)?${GESTALT_CONNECTOR}"`).test(text);
    if (["added", "kept", "remembered"].includes(gestalt) && !hasGestalt) failures.push("ms.config.json lacks Microsoft Copilot Studio");
    if (["none", "failed"].includes(gestalt) && hasGestalt) failures.push("ms.config.json holds Microsoft Copilot Studio, which this run did not connect");
  }

  // The remembered answers: yes only when this run asked for Gestalt (the next update asks again), else no.
  const want = { "app-dir": appDir, repo: "parthalon025/mordecai", branch: "main", "installed-version": version, gestalt: ["added", "failed", "remembered"].includes(gestalt) ? "yes" : "no" };
  for (const [k, v] of Object.entries(want)) {
    const got = setting(sandbox, k);
    if (got === null) failures.push(`setup folder has no '${k}'`);
    else if (k === "app-dir" ? real(got) !== real(v) : got !== v) failures.push(`setup folder '${k}' is '${got}', not '${v}'`);
  }
  for (const n of ["Update Mordecai.command", "Uninstall Mordecai.command"]) {
    if (!executable(path.join(sandbox.setup, n))) failures.push(`setup folder has no runnable '${n}'`);
    if (!desktopRefused && !executable(path.join(sandbox.desktop, n))) failures.push(`no runnable '${n}' icon on the Desktop`);
  }
  if (desktopRefused) failures.push(...desktopRefusedProblems({ sandbox, records }));
  // The setup folder holds the tool the installer pins, and only it (the stand-in is packed under that name).
  let deps = [];
  try {
    deps = Object.keys(JSON.parse(fs.readFileSync(path.join(sandbox.setup, "package.json"), "utf8")).dependencies ?? {});
  } catch {
    /* no package.json */
  }
  const toolManifest = path.join(sandbox.setup, "node_modules", ...pin.name.split("/"), "package.json");
  const toolVersion = fs.existsSync(toolManifest) ? JSON.parse(fs.readFileSync(toolManifest, "utf8")).version : null;
  if (deps.length !== 1 || deps[0] !== pin.name || toolVersion !== pin.version) failures.push(`the setup folder holds ${deps.length ? deps.join(", ") : "no tool"}${toolVersion ? ` (${pin.name} ${toolVersion})` : ""}, not the pinned ${pin.name} ${pin.version}`);
  // Installed from the release's lock: every part at its locked version, nothing else.
  if (lock) {
    const drift = toolTreeDrift(sandbox.setup, lock);
    if (drift === null) failures.push("the setup folder has no record of what npm installed (node_modules/.package-lock.json), so the tool wasn't installed from the release's lock");
    else if (drift.length) failures.push(`the setup folder's tool isn't the release's lock: ${drift.slice(0, 3).join("; ")}${drift.length > 3 ? ` (and ${drift.length - 3} more)` : ""}`);
  }
  if (!update && setting(sandbox, "check-updates") !== "no") failures.push(`setup folder 'check-updates' is '${setting(sandbox, "check-updates")}', not 'no'`);

  // Mac only: what reached the clipboard, and nothing opened or scheduled.
  const copied = records.clipboard.at(-1)?.text ?? null;
  if (copied === null) failures.push("nothing reached the clipboard (the app's link is copied when setup ends)");
  else if (!FAKE_LINK.test(copied)) failures.push(`the clipboard got '${copied}', not the app's link`);
  if (records.opens.length && !desktopRefused) failures.push(`something was asked to open: ${records.opens.map((o) => o.argv.join(" ")).join("; ")} (a run must open nothing)`);
  const scheduled = records.launchctl.filter((c) => !["print", "bootout"].includes(c.argv[0]));
  if (scheduled.length) failures.push(`launchctl was asked to register a job: ${scheduled.map((c) => c.argv.join(" ")).join("; ")}`);
  if (fs.existsSync(sandbox.launchAgent)) failures.push("the weekly check's launch agent file was written, though the run declined the weekly check");
  return failures;
}

/**
 * The weekly check as an install that said yes leaves it: the launch agent file and the script it runs (the real one, from the working
 * tree). The harness never clicks "Check weekly", so an uninstall phase puts it in place before the entry runs.
 */
export function putWeeklyCheck(sandbox) {
  fs.mkdirSync(path.dirname(sandbox.launchAgent), { recursive: true });
  fs.mkdirSync(sandbox.setup, { recursive: true });
  fs.copyFileSync(path.join(REPO_ROOT, "scripts/install/check-update-mac.sh"), path.join(sandbox.setup, "check-update.sh"));
  fs.writeFileSync(
    sandbox.launchAgent,
    `<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0">\n<dict>\n  <key>Label</key><string>com.mordecai.update-check</string>\n  <key>ProgramArguments</key>\n  <array><string>/bin/bash</string><string>${path.join(sandbox.setup, "check-update.sh")}</string></array>\n</dict>\n</plist>\n`,
  );
}

/**
 * What the uninstaller must have removed, and left alone. With `weeklyCheck` (the phase put one in place, see putWeeklyCheck) it must
 * also have asked launchctl to boot the check's job out, as `records` (what the stand-ins recorded) shows. Returns the failures.
 */
export function testUninstalled({ sandbox, appDir, records = null, weeklyCheck = false }) {
  const failures = [];
  if (appDir && fs.existsSync(appDir)) failures.push(`the app folder is still there: ${appDir}`);
  if (fs.existsSync(sandbox.setup)) failures.push(`the setup folder is still there, holding: ${fs.readdirSync(sandbox.setup).join(", ")}`);
  for (const n of ["Update Mordecai.command", "Uninstall Mordecai.command"]) if (fs.existsSync(path.join(sandbox.desktop, n))) failures.push(`icon left behind: ${path.join(sandbox.desktop, n)}`);
  if (fs.existsSync(sandbox.launchAgent)) failures.push(`the launch agent file is still there: ${sandbox.launchAgent}`);
  if (weeklyCheck && !(records?.launchctl ?? []).some((c) => c.argv[0] === "bootout" && /^gui\/\d+\/com\.mordecai\.update-check$/.test(c.argv[1] ?? ""))) {
    failures.push("the weekly check was in place, but the uninstaller never asked launchctl to boot out com.mordecai.update-check");
  }
  for (const bystander of [path.join(sandbox.desktop, "Shopping list.txt"), path.join(sandbox.home, "Notes.txt")]) {
    if (!fs.existsSync(bystander)) failures.push(`the uninstaller removed a file that is not Mordecai's: ${bystander}`);
  }
  return failures;
}

/** A tree's files and their content hashes, to tell whether an update kept it (the app's generated/ folder). */
export function treeHash(dir) {
  if (!fs.existsSync(dir)) return null;
  const lines = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else lines.push(`${path.relative(dir, full)} ${crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex")}`);
    }
  };
  walk(dir);
  return lines.join("\n");
}

/** The commits of a folder's Git history, oldest last; [] when it has none. */
export function gitHistory(appDir) {
  const out = spawnSync("git", ["-C", appDir, "rev-list", "HEAD"], { encoding: "utf8" });
  return out.status === 0 ? out.stdout.split("\n").filter(Boolean) : [];
}
