#!/usr/bin/env node
// Makes the contract snapshot of Microsoft's setup tool (ms): scripts/install/cli/contract.json, beside the lock it is made
// from. It records what the installers rely on: the pinned tool's version; for each command path the installers call (the
// installer lint's extraction, tests/lint/installer.mjs) and for the `app add` group, whose help lists the types it adds,
// the help exactly as the tool printed it, the options parsed from it (long name, alias, whether it takes a value) and
// whether the command takes positional arguments; a path whose help exits non-zero as missing, with its exit code and text;
// and the tool's refusal of one unknown command. The installer lint holds the installers to it, and the harness's fake ms
// (tests/installer/fake-ms) refuses any call it doesn't allow.
//
//   node scripts/ms-contract.mjs [--out <file>]     (default: scripts/install/cli/contract.json)
//
// It installs the tool exactly as locked (npm ci, no install scripts) into an empty temporary folder and runs only the
// version, each path's help and one unknown command: never a sign-in, nothing that reaches a tenant. Each call gets no
// console input, a short time limit, NO_COLOR=1 and MS_CLI_REMOTE_TELEMETRY=0 (the tool's own switch for its remote
// reporting), runs in an empty folder, and has its home, user profile, app data and local app data folders in the
// temporary folder, so nothing lands in ~/.ms-cli or the real profile. Standard output is a pipe, so help wraps at 80 columns.
// CI's contract job (.github/workflows/ci.yml) runs it twice on windows-latest, requires identical results and then the
// committed file; when they differ, its uploaded artifact is the new snapshot to review and commit.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONTRACT_REL, contractPaths, installerMsCalls } from "../tests/lint/installer.mjs";
import { withoutColour } from "./install/setup-check.mjs";

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOCK_DIR = path.join(APP, "scripts", "install", "cli");
const SNAPSHOT = path.join(APP, CONTRACT_REL);
// The one group recorded beside the installers' paths: its help lists the types `ms app add` takes, so the fake can refuse
// an unknown one the way the tool does.
const GROUPS = ["app add"];
// A command the tool doesn't have. Its refusal (text and exit code) is what the fake prints for any unknown command.
const PROBE = "mordecai-contract-probe";
const SECONDS = 30;

// Colour codes out, line endings LF, and the per-call session and operation IDs (a new one every run) as a placeholder.
const normalize = (text) =>
  withoutColour(text)
    .replace(/\r\n?/g, "\n")
    .replace(/\b(Session ID|Operation ID): \S+/g, "$1: <id>");

// The options in a help text's "Options:" section: { flags, long, alias, value } where value is true (takes a value),
// "optional" (may take one) or false.
export function parseOptions(help) {
  const options = [];
  for (const line of section(help, "Options")) {
    const m = /^ {2}(-[^\s,]+(?:, -[^\s,]+)?(?: (?:<[^>]+>|\[[^\]]+\]))?)(?: {2,}|$)/.exec(line);
    if (!m) continue;
    const flags = m[1];
    const names = flags.replace(/ [<[].*$/, "").split(", ");
    options.push({
      flags,
      long: (names.find((n) => n.startsWith("--")) ?? "").slice(2),
      alias: (names.find((n) => /^-[^-]/.test(n)) ?? "").slice(1),
      value: / </.test(flags) ? true : / \[/.test(flags) ? "optional" : false,
    });
  }
  return options;
}
// The names in a help text's "Types:" section ("data-source", "link create").
export const parseTypes = (help) => section(help, "Types").map((line) => /^ {2}(\S+(?: \S+)*?)(?: {2,}|$)/.exec(line)?.[1]).filter(Boolean);
// The lines of one section, from its heading to the next blank line.
function section(help, heading) {
  const lines = help.split("\n");
  const start = lines.indexOf(`${heading}:`);
  if (start < 0) return [];
  const end = lines.findIndex((l, i) => i > start && !l.trim());
  return lines.slice(start + 1, end < 0 ? undefined : end);
}
// Whether the usage line takes positional arguments after the command path (`ms app share <principal...>`, `ms app clone [directory]`). The tool itself
// takes a command there ([command]), a group a type (<type>), and neither counts.
export function takesPositional(help, commandPath) {
  const usage = /^Usage: ms(.*)$/m.exec(help)?.[1] ?? "";
  const rest = usage.replace(` ${commandPath}`, "");
  if (/\[command\]/.test(rest) || /<type>/.test(rest)) return false;
  // A required argument (<principal...>), or an optional one ([directory], #349); [options] and [flags] are the options.
  return /<[^>]+>/.test(rest) || /\[(?!options\]|option\]|flags\])[^\]<]+\]/.test(rest);
}

/**
 * The tool's environment: a Manager's computer, with the profile folders moved into `profile`. CI is left out because the
 * tool reads CI=true (which GitHub Actions and deployment pipelines set) as "sign in as a service principal", and then
 * refuses every call but --version with a service-principal error. Help included: `ms app add --help` would answer with that
 * error instead of the help a Manager sees. The installers' helpers leave CI out for the same reason.
 */
export function toolEnv(base, profile) {
  const env = { ...base };
  for (const k of Object.keys(env)) if (/^(MS_CLI_|CI$|FORCE_COLOR$|NODE_OPTIONS$)/i.test(k)) delete env[k];
  return Object.assign(env, {
    NO_COLOR: "1",
    MS_CLI_REMOTE_TELEMETRY: "0",
    HOME: profile,
    USERPROFILE: profile,
    APPDATA: path.join(profile, "AppData", "Roaming"),
    LOCALAPPDATA: path.join(profile, "AppData", "Local"),
  });
}

function run(tool, args, cwd, profile) {
  const env = toolEnv(process.env, profile);
  // node on the file the tool's ms command starts, so the time limit stops the tool itself (a shell in between would be
  // stopped and leave the tool running).
  const result = spawnSync(process.execPath, [tool, ...args], { cwd, env, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", timeout: SECONDS * 1000, windowsHide: true });
  if (result.error) throw new Error(`ms ${args.join(" ")}: ${result.error.code === "ETIMEDOUT" ? `no answer within ${SECONDS} s` : result.error.message}`);
  return { exit: result.status, stdout: normalize(result.stdout), stderr: normalize(result.stderr) };
}

/** Installs the tool as locked into a temporary folder, runs it, and returns the snapshot (an object). */
export function makeSnapshot() {
  const { calls, problems } = installerMsCalls(APP);
  if (problems.length) throw new Error(`The installers' setup tool calls can't be read:\n${problems.join("\n")}`);
  const paths = contractPaths(calls);
  const lock = JSON.parse(fs.readFileSync(path.join(LOCK_DIR, "package-lock.json"), "utf8"));
  const [name] = Object.entries(lock.packages[""].dependencies ?? {})[0] ?? [];
  if (!name) throw new Error("scripts/install/cli/package-lock.json locks no setup tool.");
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-ms-contract-"));
  try {
    const tools = path.join(temp, "tool");
    const profile = path.join(temp, "profile");
    const work = path.join(temp, "work");
    for (const dir of [tools, work, path.join(profile, "AppData", "Roaming"), path.join(profile, "AppData", "Local")]) fs.mkdirSync(dir, { recursive: true });
    for (const f of ["package.json", "package-lock.json"]) fs.copyFileSync(path.join(LOCK_DIR, f), path.join(tools, f));
    const npm = spawnSync(`npm ci --prefix "${tools}" --ignore-scripts --no-fund --no-audit`, { shell: true, stdio: ["ignore", "inherit", "inherit"], timeout: 300_000 });
    if (npm.status !== 0) throw new Error("npm ci of scripts/install/cli failed.");
    const root = path.join(tools, "node_modules", ...name.split("/"));
    const manifest = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
    const bin = typeof manifest.bin === "string" ? manifest.bin : manifest.bin?.ms;
    if (!bin) throw new Error(`${name} has no ms command.`);
    const tool = path.join(root, bin);
    const ms = (...args) => run(tool, args, work, profile);

    const said = ms("--version");
    if (said.exit !== 0) throw new Error(`ms --version exited ${said.exit}: ${said.stderr}`);
    const commands = {};
    for (const p of [...paths, ...GROUPS].sort()) {
      const words = p ? p.split(" ") : [];
      const help = ms(...words, "--help");
      if (help.exit !== 0) commands[p] = { missing: true, exit: help.exit, text: help.stdout + help.stderr };
      else if (GROUPS.includes(p)) commands[p] = { group: true, help: help.stdout, types: parseTypes(help.stdout) };
      else commands[p] = { help: help.stdout, options: parseOptions(help.stdout), positional: takesPositional(help.stdout, p) };
    }
    const probe = ms(PROBE);
    return {
      about: "Made by scripts/ms-contract.mjs from the setup tool locked beside it. Don't edit it: run the maker, or take the CI contract job's artifact.",
      tool: name,
      version: said.stdout.trim(),
      commands,
      probe: { args: [PROBE], exit: probe.exit, stdout: probe.stdout, stderr: probe.stderr },
    };
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf("--out");
  const out = at > 0 ? path.resolve(process.argv[at + 1]) : SNAPSHOT;
  try {
    const snapshot = makeSnapshot();
    fs.writeFileSync(out, `${JSON.stringify(snapshot, null, 2)}\n`);
    console.log(`Wrote ${path.relative(process.cwd(), out) || out}: ${snapshot.tool} ${snapshot.version}, ${Object.keys(snapshot.commands).length} command paths.`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
