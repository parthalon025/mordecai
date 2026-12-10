// The routing exec Adapter (ADR 0016): the programs Seam's stand-in for tests of the setup Module. It never starts the real npm
// or Microsoft's real setup tool. Git runs for real in a temp folder; the setup tool's install is answered from the lock in the
// setup folder with the stand-in setup tool (fake-ms) laid in its place, and its calls run that stand-in; the app's npm install
// and build get the stand-in npm's rules (fake-npm.mjs, the installer harness's own); every other call gets canned output. Every
// call is recorded, and the k-th can fail, for the fault sweep. It applies the real Adapter's own rules first (unstartable,
// modeOf), so a command the real Adapter refuses or throws on is refused or throws here too, on every route. The contract suite
// (tests/tools/exec.test.mjs) proves it.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { modeOf, realExec, unstartable } from "../../scripts/install/setup/exec.mjs";
import { npmAnswer } from "./fake-npm.mjs";
import { layFakeMs } from "./mac-harness.mjs";

// The stand-in setup tool's program, which every setup tool call the Adapter runs must be, byte for byte.
const FAKE_MS = fileURLToPath(new URL("./fake-ms/bin/ms.mjs", import.meta.url));
// The setup tool's command in a setup folder, as the installers start it (ms.cmd on Windows, ms on a Mac).
const TOOL_COMMAND = /[\\/]node_modules[\\/]\.bin[\\/]ms(\.cmd)?$/i;
const WINDOWS = process.platform === "win32";
/**
 * A word of a setup tool call as this computer starts it: on a computer that isn't Windows, a Windows setup folder's ms.cmd is the
 * ms laid beside it (layLockedTool lays both), so a test of the Windows flow runs on Linux CI too. The call is recorded as made.
 */
const onThisComputer = (word) => (WINDOWS || !TOOL_COMMAND.test(String(word)) ? word : String(word).replace(/\.cmd$/i, ""));

/**
 * The environment changes that keep a program the routing Adapter starts to its temp folder, ahead of the command's own: no
 * Git variable of the caller's reaches it (a gate run inside a Git hook has GIT_DIR and GIT_INDEX_FILE set), Git reads no
 * settings from the computer (no system or global settings; a global write lands in the temp folder) and never finds a
 * repository above the temp folder.
 */
function keptTo(root) {
  const changes = {};
  for (const name of Object.keys(process.env)) if (/^GIT_/i.test(name)) changes[name] = null;
  return {
    changes,
    forced: {
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: path.join(root, ".gitconfig-routing"),
      GIT_CEILING_DIRECTORIES: path.dirname(root),
    },
  };
}

/** A program's name without its folder or a Windows ending, in lower case: "C:\\Program Files\\Git\\cmd\\git.exe" is "git". */
const nameOf = (program) =>
  path
    .basename(String(program))
    .replace(/\.(exe|cmd|bat)$/i, "")
    .toLowerCase();

/** Whether a folder is the temp folder or inside it. */
export const within = (root, folder) => {
  const rel = path.relative(root, folder);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
};

/** The folders a Git command names before its subcommand (-C, --git-dir, --work-tree), from its working folder. */
function gitFolders(args, cwd) {
  const folders = [];
  let here = cwd;
  for (let i = 0; i < args.length; i++) {
    const arg = String(args[i]);
    if (arg === "-C" && i + 1 < args.length) {
      here = path.resolve(here, String(args[++i]));
      folders.push(here);
    } else if (/^--(git-dir|work-tree)=/.test(arg)) folders.push(path.resolve(here, arg.slice(arg.indexOf("=") + 1)));
    else if (/^--(git-dir|work-tree)$/.test(arg) && i + 1 < args.length) folders.push(path.resolve(here, String(args[++i])));
    else if (arg === "-c" || arg === "--exec-path" || arg === "--namespace") i++;
    else if (!arg.startsWith("-")) break;
  }
  return folders;
}

/** The folder `npm ci --prefix <folder>` installs into (the setup folder), or null for any other npm call. */
function lockedInstall(args, cwd) {
  if (args[0] !== "ci") return null;
  for (let i = 1; i < args.length; i++) {
    if (args[i] === "--prefix" && i + 1 < args.length) return path.resolve(cwd, args[i + 1]);
    if (args[i].startsWith("--prefix=")) return path.resolve(cwd, args[i].slice("--prefix=".length));
  }
  return null;
}

// What npm 11 says when npm ci finds no lock.
const NO_LOCK =
  "npm error code EUSAGE\nnpm error\nnpm error The `npm ci` command can only install with an existing package-lock.json or\n" +
  "npm error npm-shrinkwrap.json with lockfileVersion >= 1. Run an install with npm@5 or\nnpm error later to generate a package-lock.json file, then try again.\n";

/**
 * Lays the setup tool the lock in `tools` pins, as npm ci would install it, with the stand-in in its place: the stand-in package
 * under the pinned name and version, its commands in node_modules/.bin (ms.cmd for Windows, ms for a Mac), and npm's record of the
 * tree (node_modules/.package-lock.json) as the lock names it, so setup-check.mjs finds the locked tool in the setup folder. The
 * parts the real tool uses are in the record but not laid: the stand-in uses none. Returns the stand-in's folder, or { problem }.
 */
function layLockedTool(tools) {
  const lockFile = path.join(tools, "package-lock.json");
  if (!fs.existsSync(lockFile)) return { problem: NO_LOCK };
  const lock = JSON.parse(fs.readFileSync(lockFile, "utf8"));
  const pins = Object.entries(lock.packages?.[""]?.dependencies ?? {});
  if (pins.length !== 1) return { problem: `routing exec: the lock in ${tools} pins ${pins.length} packages, not the setup tool alone\n` };
  const [[name, version]] = pins;
  const modules = path.join(tools, "node_modules");
  fs.rmSync(modules, { recursive: true, force: true });
  const laid = layFakeMs(path.join(modules, ...name.split("/")), { name, version });
  const bins = path.join(modules, ".bin");
  fs.mkdirSync(bins, { recursive: true });
  for (const [command, file] of Object.entries(JSON.parse(fs.readFileSync(path.join(laid, "package.json"), "utf8")).bin)) {
    const windows = `%~dp0\\${path.win32.join("..", ...name.split("/"), file)}`;
    const mac = `$(dirname "$0")/${path.posix.join("..", name, file)}`;
    fs.writeFileSync(path.join(bins, `${command}.cmd`), `@ECHO off\r\n"${process.execPath}" "${windows}" %*\r\n`);
    fs.writeFileSync(path.join(bins, command), `#!/bin/sh\nexec "${process.execPath}" "${mac}" "$@"\n`, { mode: 0o755 });
  }
  const packages = Object.fromEntries(Object.entries(lock.packages).filter(([key]) => key !== ""));
  fs.writeFileSync(path.join(modules, ".package-lock.json"), `${JSON.stringify({ name: lock.name, lockfileVersion: lock.lockfileVersion, requires: true, packages }, null, 2)}\n`);
  return { laid, name, version };
}

/** What the routing Adapter answers a call it does not run: ok, with no output, unless the test's own answer covers it. */
const CANNED = { ok: true, out: "" };

// Programs that are never passed through: npm and npx would start the real npm, ms the setup tool whatever is first on PATH.
const NEVER_PASSED = new Set(["npm", "npx", "ms"]);
// npm's and npx's own scripts, by name, wherever they live (npmCliPath in mac-harness.mjs finds npm's beside Node): no program the
// Adapter starts is handed one, so a passed-through Node never runs the real npm.
const NPM_SCRIPT = /(^|[\\/])np[mx]-cli\.js$/i;

/**
 * The routing exec Adapter: the exec Interface (scripts/install/setup/exec.mjs) for tests, routing each call by its program.
 *
 * - root: the temp folder. Git runs for real only inside it, and the stand-in npm's rules only work there (a command with no working
 *   folder works in this process's, which must then be inside it); everything the Adapter lays or writes goes there.
 * - passThrough: programs (as the command names them) run for real, with Git's settings kept to the temp folder as for Git. The
 *   contract suite passes Node through, so one suite proves the real Adapter and this one's pass-through alike. Naming npm, npx
 *   or ms here throws; the setup tool's, npm's and Git's own rules come first, so Git passed through still runs only in the temp
 *   folder; and a program handed npm's own script (npm-cli.js, npx-cli.js) is refused.
 * - answer(command): the test's answer, { ok, out }, for a call no rule runs; undefined leaves the canned answer (ok, no output).
 * - toolEnv: settings for the stand-in setup tool (FAKE_MS_SIGNED_IN, FAKE_MS_FAIL and the rest; see fake-ms/bin/ms.mjs).
 * - failCall: k, for the fault sweep: the k-th call (counting from 1) is not run and answers not ok; the calls after it answer
 *   normally.
 *
 * The returned exec function also has toolLog, the stand-in setup tool's log (JSON lines, one per call), and calls(): a copy of
 * every call made, in order, as { program, args, cwd, mode, env, input, answer, ok }, where answer says how it was answered
 * ("git", "pass through", "setup tool install", "setup tool", "npm rules", "canned", "refused", "fault"); the setup tool's
 * install also has lockFolder, the setup folder whose lock it was answered from. A command with a mode the Interface does not
 * name throws, as the real Adapter does, and is not recorded.
 */
export function routingExec({ root, passThrough = [], answer = () => undefined, failCall = 0, toolEnv = {} }) {
  const never = passThrough.find((program) => NEVER_PASSED.has(nameOf(program)));
  if (never !== undefined) throw new Error(`routingExec: ${never} is never passed through: the routing Adapter never starts the real npm or the setup tool`);
  root = path.resolve(root);
  const kept = keptTo(root);
  const calls = [];
  const laid = new Map(); // setup folder -> the stand-in's folder in it
  const toolState = path.join(root, "fake-ms");
  const toolLog = path.join(toolState, "calls.jsonl");
  const passOn = (command) => realExec({ ...command, env: { ...kept.changes, ...command.env, ...kept.forced } });
  // What a call's out holds: the text in capture mode, nothing in the others.
  const captured = (command, out) => (command.mode === "capture" ? out : "");
  const refused = (command, why) => ({ answer: "refused", result: { ok: false, out: captured(command, `routing exec refused ${command.program}: ${why}\n`) } });

  const canned = (command) => {
    const given = answer(command) ?? CANNED;
    return { answer: "canned", result: { ok: given.ok === true, out: captured(command, given.out ?? "") } };
  };
  // The folder a program works in: the command's working folder, or this process's when it names none.
  const folderOf = (command) => path.resolve(command.cwd ?? process.cwd());

  /** Real Git, only in the temp folder: its working folder inside it, and no folder named outside it. */
  function git(command) {
    const cwd = folderOf(command);
    const outside = [cwd, ...gitFolders(command.args ?? [], cwd)].find((folder) => !within(root, folder));
    if (outside) return refused(command, `${outside} is outside the temp folder`);
    return { answer: "git", result: passOn(command) };
  }

  /** The setup tool's install from the lock in a setup folder inside the temp folder: the stand-in laid as the locked tool. */
  function toolInstall(command, tools) {
    if (!within(root, tools)) return refused(command, `the setup folder ${tools} is outside the temp folder`);
    laid.delete(tools);
    const done = layLockedTool(tools);
    if (done.problem) return { answer: "setup tool install", lockFolder: tools, result: { ok: false, out: captured(command, done.problem) } };
    laid.set(tools, done.laid);
    const out = `added 1 package (routing exec: the stand-in setup tool, as ${done.name} ${done.version} from the lock)\n`;
    return { answer: "setup tool install", lockFolder: tools, result: { ok: true, out: captured(command, out) } };
  }

  /** npm, never started: the setup tool's install from its lock, or the stand-in npm's rules (fake-npm.mjs), else canned. */
  function npm(command) {
    const args = (command.args ?? []).map(String);
    const cwd = folderOf(command);
    const tools = lockedInstall(args, cwd);
    if (tools) return toolInstall(command, tools);
    if (!within(root, cwd)) return refused(command, `${cwd} is outside the temp folder`);
    const ruled = npmAnswer(args, { cwd });
    if (!ruled) return canned(command);
    const result = { ok: ruled.exit === 0, out: captured(command, `${ruled.stdout}${ruled.stderr}`) };
    return { answer: ruled.refused ? "refused" : "npm rules", result };
  }

  /**
   * A setup tool call (the program or an argument is a setup folder's ms command): run when the stand-in this Adapter laid in that
   * setup folder is still there, with its contract, log and sign-in state in the temp folder and the test's settings (toolEnv).
   * Off Windows, a Windows setup folder's ms.cmd runs as the ms beside it (onThisComputer).
   */
  function setupTool(command, toolPath) {
    if (!toolPath) return refused(command, "the setup tool runs only as the stand-in laid in a setup folder");
    const tools = path.resolve(folderOf(command), toolPath, "..", "..", "..");
    const standIn = laid.get(tools);
    if (!standIn) return refused(command, `no stand-in setup tool was laid in ${tools}`);
    const program = path.join(standIn, "bin", "ms.mjs");
    if (!fs.existsSync(program) || !fs.readFileSync(program).equals(fs.readFileSync(FAKE_MS))) return refused(command, `the setup tool in ${tools} is not the stand-in`);
    fs.mkdirSync(toolState, { recursive: true });
    const settings = { FAKE_MS_CONTRACT: path.join(standIn, "contract.json"), FAKE_MS_LOG: toolLog, FAKE_MS_STATE: toolState, FAKE_MS_REMOTES: path.join(toolState, "remotes"), ...toolEnv };
    const started = { ...command, program: onThisComputer(command.program), args: (command.args ?? []).map(onThisComputer) };
    return { answer: "setup tool", result: passOn({ ...started, env: { ...command.env, ...settings } }) };
  }

  // The real Adapter's refusal first (its exact answer: not ok, no output), then npm's own scripts, then each program's own rule,
  // and only then pass-through, so passing a program through never skips a rule.
  function route(command) {
    if (calls.length + 1 === failCall) return { answer: "fault", result: { ok: false, out: captured(command, `routing exec: call ${failCall} fails (fault sweep)\n`) } };
    if (unstartable(command)) return { answer: "refused", result: { ok: false, out: "" } };
    const words = [command.program, ...(command.args ?? [])].map(String);
    if (words.some((word) => NPM_SCRIPT.test(word))) return refused(command, "npm's own script never runs");
    const toolPath = words.find((word) => TOOL_COMMAND.test(word));
    if (toolPath || nameOf(command.program) === "ms") return setupTool(command, toolPath);
    if (nameOf(command.program) === "npm") return npm(command);
    if (nameOf(command.program) === "git") return git(command);
    if (passThrough.includes(command.program)) return { answer: "pass through", result: passOn(command) };
    return canned(command);
  }

  const exec = (command) => {
    const mode = modeOf(command);
    const { answer: how, result, ...more } = route(command);
    calls.push({
      program: command.program,
      args: [...(command.args ?? [])],
      cwd: command.cwd ?? null,
      mode,
      env: { ...command.env },
      input: command.input ?? null,
      answer: how,
      ok: result.ok,
      ...more,
    });
    return result;
  };
  exec.calls = () => calls.map((call) => ({ ...call, args: [...call.args], env: { ...call.env } }));
  exec.toolLog = toolLog;
  return exec;
}
