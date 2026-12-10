// The setup Module's entry (ADR 0016; a frozen name: the getter runs the launcher only when the downloaded release has it).
//   node scripts/install/setup/entry.mjs <task> [<dialogs Adapter>]
// It checks Node.js first, before it loads anything of Mordecai's: a Node.js older than 24 stops with plain words that name the
// version to install, and exit code 1. Then it builds the real host, the dialogs Adapter the launcher named (console; an Adapter
// this release doesn't have runs the console Adapter) and the real exec, runs the setup Module (setup.mjs) with the task, this
// computer's platform, the app folder this file is in and the environment, and exits with the code the Module returns.
// Nothing starts it yet: the installers still run their own flows.
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

/** The oldest Node.js major version setup runs on: the LTS line the launchers install. */
export const NODE_NEEDED = 24;

/** The plain-words stop for a Node.js version older than NODE_NEEDED ("v22.11.0"), or null when it is new enough. */
export function nodeTooOld(version) {
  const major = Number(/^v?(\d+)\./.exec(String(version))?.[1] ?? 0);
  if (major >= NODE_NEEDED) return null;
  return (
    `Setup stopped: Mordecai needs Node.js ${NODE_NEEDED} or newer, and this computer has Node.js ${String(version).replace(/^v/, "")}.\n` +
    `Install Node.js ${NODE_NEEDED} LTS from https://nodejs.org, then double-click Install-Mordecai again.`
  );
}

// The dialogs Adapters this release has, by the name a launcher passes.
const ADAPTERS = {
  console: (dialogs) => dialogs.consoleDialogs(),
};

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * Runs the entry: argv is [task, dialogs Adapter]. Returns the exit code. The rest stands in for this process in tests: the Node.js
 * version, where the stop is written, how a file of this folder is loaded ("./setup.mjs"), the environment and the platform.
 */
export async function main(
  argv,
  {
    version = process.version,
    write = (text) => process.stdout.write(text),
    load = (file) => import(new URL(file, import.meta.url).href),
    env = process.env,
    platform = process.platform,
  } = {},
) {
  const tooOld = nodeTooOld(version);
  if (tooOld) {
    write(`${tooOld}\n`);
    return 1;
  }
  const [task = "setup", adapter = "console"] = argv;
  const [{ setup }, dialogs, { realExec }] = await Promise.all([load("./setup.mjs"), load("./dialogs.mjs"), load("./exec.mjs")]);
  const host = { dialogs: (Object.hasOwn(ADAPTERS, adapter) ? ADAPTERS[adapter] : ADAPTERS.console)(dialogs), exec: realExec };
  const request = { task, platform: platform === "win32" ? "windows" : platform === "darwin" ? "mac" : platform, appDir: path.resolve(here, "..", "..", ".."), env };
  return setup(request, host);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
