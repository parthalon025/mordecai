// The real exec Adapter: the host's exec Interface (ADR 0016), as the setup Module's entry gives it. It starts programs.
//
// The Interface is one function, command -> result, synchronous, so the setup Module can call it anywhere:
//   command  { program, args?, cwd?, mode?, input?, env? }
//     program  a path, or a name found on PATH (the command's own PATH when env changes it); on Windows with PATHEXT's endings,
//              so "npm" starts npm.cmd and "git" starts git.exe. The current folder is not searched unless PATH names it.
//     args     strings, each handed to the program as one argument exactly as written: spaces, quotes, percent signs, carets
//              and accented letters included, through a batch file (npm.cmd, the setup tool's ms.cmd) too. No shell reads them.
//              None may hold a line break (cmd.exe ends a command there) or a NUL, on any computer: such a command is not ok and
//              nothing starts.
//     cwd      the folder it runs in; the caller's current folder when absent.
//     mode     "show" (default): it shares this window (standard input, output and error stream).
//              "quiet": it shows nothing and reads nothing.
//              "capture": its output and error stream come back in out; it reads this window's standard input.
//     input    text given as its standard input, in any mode, instead of this window's.
//     env      changes for this one command, on top of this process's environment: a string sets a variable, null removes it
//              (on Windows in any letter case: removing "ci" removes "CI"). This process's environment never changes.
//   result   { ok, out }
//     ok       true exactly when the program started and exited with code 0. A program that can't be found is not ok and
//              nothing starts.
//     out      in capture mode, everything it printed: its standard output, then its error stream. "" in the other modes.
// tests/installer/routing-exec.mjs is the other Adapter, the tests' stand-in; tests/tools/exec.test.mjs runs one contract on both.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const WINDOWS = process.platform === "win32";

// ---- Windows: which file a program name starts, and how cmd.exe is given a batch file ----

const BATCH = /\.(cmd|bat)$/i;
const valueOf = (env, name) => Object.entries(env).find(([k]) => k.toUpperCase() === name)?.[1] ?? "";
const isFile = (file) => {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
};

/** The file a program name starts on Windows: a path as written or with one of PATHEXT's endings, or the first such file on PATH. */
function resolveWindows(program, env) {
  const endings = (valueOf(env, "PATHEXT") || ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean);
  const forms = (base) => [...(endings.some((e) => base.toUpperCase().endsWith(e.toUpperCase())) ? [base] : []), ...endings.map((e) => base + e), base];
  const named = /[\\/]/.test(program);
  const folders = named ? [""] : valueOf(env, "PATH").split(";").filter(Boolean);
  for (const folder of folders) {
    for (const file of forms(folder ? path.join(folder, program) : program)) if (isFile(file)) return file;
  }
  return null;
}

// cmd.exe's special characters. Each is escaped with a caret so cmd takes it as text, and the quotes are escaped too, so cmd is
// never inside a quoted stretch where a caret would stay in the text.
const CMD_SPECIAL = /([()\][%!^"`<>&|;, *?])/g;
const caret = (text) => text.replace(CMD_SPECIAL, "^$1");

/**
 * One argument as a batch file hands it to the program it starts: quoted the way a program's C runtime reads a command line
 * (a quote escaped with a backslash, backslashes before a quote doubled), then caret-escaped twice: cmd.exe reads the line once
 * when it starts the batch file, and again when the batch file's own line expands %* (npm's .cmd files, the setup tool's).
 */
function batchArgument(arg) {
  const quoted = `"${String(arg)
    .replace(/(\\*)"/g, '$1$1\\"')
    .replace(/(\\+)$/, "$1$1")}"`;
  return caret(caret(quoted));
}

/** The program as cmd.exe is given it, and the command line, for a batch file. */
function batchCommand(file, args, env) {
  const cmd = path.join(valueOf(env, "SYSTEMROOT") || "C:\\Windows", "System32", "cmd.exe");
  const line = [caret(file), ...args.map(batchArgument)].join(" ");
  return { file: cmd, args: ["/d", "/v:off", "/s", "/c", `"${line}"`], verbatim: true };
}

// What a captured program may print before it is stopped: far past npm's or the setup tool's longest output (Node's own limit,
// 1 MiB, is not).
const CAPTURE_MAX = 64 * 1024 * 1024;

// Where the program's standard input, output and error stream go in each mode.
const STDIO = {
  show: ["inherit", "inherit", "inherit"],
  quiet: ["ignore", "ignore", "ignore"],
  capture: ["inherit", "pipe", "pipe"],
};

/**
 * This process's environment with the command's changes: a string sets the variable, null removes it. On Windows a name matches
 * in any letter case, as Windows reads it (removing "ci" removes "CI"); this process's own environment never changes.
 */
function environment(changes = {}) {
  const env = { ...process.env };
  const same = (a, b) => (WINDOWS ? a.toUpperCase() === b.toUpperCase() : a === b);
  for (const [name, value] of Object.entries(changes)) {
    for (const key of Object.keys(env)) if (same(key, name)) delete env[key];
    if (value !== null && value !== undefined) env[name] = String(value);
  }
  return env;
}

/** Runs one command: see the Interface above. */
export function realExec(command) {
  const args = (command.args ?? []).map(String);
  if ([command.program, ...args].some((word) => /[\r\n\0]/.test(String(word)))) return { ok: false, out: "" };
  const mode = command.mode ?? "show";
  const env = environment(command.env);
  let start = { file: command.program, args, verbatim: false };
  if (WINDOWS) {
    const file = resolveWindows(command.program, env);
    if (!file) return { ok: false, out: "" };
    start = BATCH.test(file) ? batchCommand(file, args, env) : { file, args, verbatim: false };
  }
  const input = command.input ?? null;
  const [stdin, stdout, stderr] = STDIO[mode];
  const result = spawnSync(start.file, start.args, {
    stdio: [input === null ? stdin : "pipe", stdout, stderr],
    ...(input === null ? {} : { input }),
    ...(command.cwd ? { cwd: command.cwd } : {}),
    env,
    encoding: "utf8",
    maxBuffer: CAPTURE_MAX,
    windowsVerbatimArguments: start.verbatim,
  });
  return { ok: result.status === 0, out: mode === "capture" ? `${result.stdout ?? ""}${result.stderr ?? ""}` : "" };
}
