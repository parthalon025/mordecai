// node tests/tools/exec.test.mjs
// The programs Seam (ADR 0016): the host's exec Interface, one function that takes a command and returns a result. One contract
// runs against the real Adapter (scripts/install/setup/exec.mjs) and against the routing Adapter's pass-through for Git
// (tests/installer/routing-exec.mjs): it starts Node, directly and through a script that starts it, with arguments holding
// spaces, quotes, percent signs and accented letters, in each mode, with input, a working folder and environment changes, and
// checks the ok rule, the captured output, an unknown mode (it throws) and, on Windows, PATH as cmd.exe reads it. Then the
// routing cases: Git commits land in the temp folder and nowhere else; the setup tool's install is answered from the lock (the
// stand-in laid under the pinned name and version, npm never started) and its calls run that stand-in; the app's install and build
// get the stand-in npm's rules, the build failing on an unlisted import, and the stand-in npm's own command runs when reached
// through a link; every other call is canned and recorded; a failed k-th call leaves the calls after it answering normally; a
// command with a line break, a carriage return or a NUL is refused on every route; and nothing passed through starts npm.
// It runs on Linux CI and on Windows, and ends with one summary line naming the platform.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { prepareTool } from "../../scripts/install/setup-check.mjs";
import { realExec } from "../../scripts/install/setup/exec.mjs";
import { pinnedCli } from "../installer/mac-harness.mjs";
import { routingExec, within } from "../installer/routing-exec.mjs";

const WINDOWS = process.platform === "win32";
let bad = 0;
let passed = 0;
const check = (name, ok, detail = "") => {
  if (ok) passed++;
  else {
    bad++;
    console.log(`FAIL ${name}${detail ? `\n${detail}` : ""}`);
  }
};
const show = (value) => JSON.stringify(value, null, 1);
const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
};

// Every folder the programs run from or in has spaces and accented letters in its path, as a setup folder under a user name
// with accents does.
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-exec-"));
// Removed however the run ends, a case that throws included.
process.on("exit", () => fs.rmSync(scratch, { recursive: true, force: true }));
const programs = path.join(scratch, "programs (é ñ)");
fs.mkdirSync(programs, { recursive: true });
const WORK = path.join(scratch, "work folder ü 100%");
fs.mkdirSync(WORK, { recursive: true });

// The program every case starts: it reports what it got as one JSON line on standard output, says one line on its error stream,
// and exits with the code it is told. Its first two arguments are its own: "read" (read standard input to the end) or "skip",
// and the exit code. Every argument after them is the case's.
const ECHO = path.join(programs, "echo.mjs");
fs.writeFileSync(
  ECHO,
  [
    'import fs from "node:fs";',
    'import process from "node:process";',
    "const [read, code, ...args] = process.argv.slice(2);",
    'const input = read === "read" ? fs.readFileSync(0, "utf8") : null;',
    'const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => /^mordecai_exec_contract/i.test(k)));',
    "const report = JSON.stringify({ args, cwd: process.cwd(), input, env });",
    "if (process.env.MORDECAI_EXEC_REPORT_FILE) fs.writeFileSync(process.env.MORDECAI_EXEC_REPORT_FILE, report);",
    'process.stdout.write(`${report}\\n`);',
    'process.stderr.write("echo: done, the error stream é\\n");',
    "process.exitCode = Number(code);",
    "",
  ].join("\n"),
);
const ERROR_LINE = "echo: done, the error stream é\n";
// The program also writes its report here, so a case reads what it got in every mode, the quiet one included.
const REPORT = path.join(scratch, "report.json");
process.env.MORDECAI_EXEC_REPORT_FILE = REPORT;
const lastReport = () => {
  try {
    return JSON.parse(fs.readFileSync(REPORT, "utf8"));
  } catch {
    return null;
  } finally {
    fs.rmSync(REPORT, { force: true });
  }
};

// A window: a child Node process that builds the Adapter, runs one command through it and prints the result after a marker. What
// the program showed on the window is everything the child printed before the marker, on either stream.
const WINDOW = path.join(scratch, "window.mjs");
fs.writeFileSync(
  WINDOW,
  [
    'import fs from "node:fs";',
    'import process from "node:process";',
    'import { pathToFileURL } from "node:url";',
    'const { adapter, command } = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));',
    "const made = await import(pathToFileURL(adapter.module).href);",
    "const exec = adapter.options ? made[adapter.name](adapter.options) : made[adapter.name];",
    "const result = exec(command);",
    'process.stdout.write(`\\n@@result ${JSON.stringify(result)}\\n`);',
    "",
  ].join("\n"),
);
let windows = 0;
function inWindow(adapter, command) {
  const file = path.join(scratch, `window-${++windows}.json`);
  fs.writeFileSync(file, JSON.stringify({ adapter, command }));
  fs.rmSync(REPORT, { force: true });
  const child = spawnSync(process.execPath, [WINDOW, file], { encoding: "utf8", input: "" });
  const at = child.stdout.lastIndexOf("\n@@result ");
  const result = at < 0 ? null : JSON.parse(child.stdout.slice(at + 10));
  return { result, window: `${at < 0 ? child.stdout : child.stdout.slice(0, at)}${child.stderr}`, report: lastReport() };
}

// The same program behind a script that starts Node, the way npm, and the setup tool in a setup folder, are reached: on Windows a
// .cmd file (cmd.exe reads its arguments a second time, the way npm's own .cmd files hand them on), elsewhere a shell script.
const SHIM_NAME = "mordecai-echo";
const SHIM = path.join(programs, WINDOWS ? `${SHIM_NAME}.cmd` : SHIM_NAME);
if (WINDOWS) fs.writeFileSync(SHIM, `@ECHO off\r\n"${process.execPath}" "%~dp0\\echo.mjs" %*\r\n`);
else fs.writeFileSync(SHIM, `#!/bin/sh\nexec "${process.execPath}" "$(dirname "$0")/echo.mjs" "$@"\n`, { mode: 0o755 });

// For PATH as cmd.exe reads it, on Windows: the program and its script again in a folder whose name holds a semicolon, and a folder
// holding only a file of the script's name with no ending, as npm's folder holds an sh script named npm beside npm.cmd.
const SEMICOLON_PROGRAMS = path.join(scratch, "programs; with a semicolon");
const NO_ENDINGS = path.join(scratch, "no endings");
if (WINDOWS) {
  fs.mkdirSync(SEMICOLON_PROGRAMS);
  for (const file of [ECHO, SHIM]) fs.copyFileSync(file, path.join(SEMICOLON_PROGRAMS, path.basename(file)));
  fs.mkdirSync(NO_ENDINGS);
  fs.writeFileSync(path.join(NO_ENDINGS, SHIM_NAME), `#!/bin/sh\nexec node "$(dirname "$0")/echo.mjs" "$@"\n`);
}

// What a Manager can type, and what a path can hold: spaces, quotes, percent signs (one naming a variable that is set), accented
// letters, cmd.exe's own special characters, a trailing backslash and an empty argument.
process.env.MORDECAI_EXEC_CONTRACT_SET = "set by the caller, é";
const HARD_ARGS = [
  "two words",
  'say "hi" to them',
  '"',
  "100%",
  "%MORDECAI_EXEC_CONTRACT_SET%",
  "%PATH%",
  "Ångström café niño ü",
  "a & b | c < d > e ^ f ( g ) !h! ; i , j = k",
  WINDOWS ? "C:\\folder with space\\" : "/folder with space/",
  "back\\slash \\\" quote",
  "",
  "x=\"y z\"",
];

// A captured output past Node's 1 MiB default, which the Adapters must give back whole.
const LONG_OUTPUT = 3 * 1024 * 1024;

/** The contract, against one Adapter. `adapter` says how a window child builds the same Adapter. */
function contract(name, exec, adapter) {
  const node = (control, args, more = {}) => ({ program: process.execPath, args: [ECHO, ...control, ...args], ...more });
  const shim = (control, args, more = {}) => ({ program: SHIM, args: [...control, ...args], ...more });
  const parse = (out) => {
    try {
      return JSON.parse(out.split("\n")[0]);
    } catch {
      return null;
    }
  };

  // ---- Capture: the program's output comes back ----
  {
    const result = exec(node(["skip", "0"], ["plain"], { mode: "capture" }));
    const report = parse(result.out);
    check(`${name}: capture, exit 0: ok`, result.ok === true, show(result));
    check(`${name}: capture: out is the standard output, then the error stream`, report !== null && result.out === `${JSON.stringify(report)}\n${ERROR_LINE}`, show(result));
    check(`${name}: capture: the argument arrives`, JSON.stringify(report?.args) === JSON.stringify(["plain"]), show(report));
    // npm and the setup tool can print more than Node keeps by default (1 MiB) before it stops the program.
    const long = exec({ program: process.execPath, args: ["-e", `process.stdout.write('x'.repeat(${LONG_OUTPUT}))`], mode: "capture" });
    check(`${name}: capture: a long output comes back whole`, long.ok === true && long.out.length === LONG_OUTPUT, `ok ${long.ok}, ${long.out.length} characters`);
  }

  // ---- Every argument arrives as one argument, exactly as written ----
  for (const [how, make] of [["Node", node], ["a script that starts Node", shim]]) {
    const result = exec(make(["skip", "0"], HARD_ARGS, { mode: "capture" }));
    const report = parse(result.out);
    check(`${name}: ${how}: ok`, result.ok === true, show(result));
    check(`${name}: ${how}: every argument arrives as written`, JSON.stringify(report?.args) === JSON.stringify(HARD_ARGS), `${show(report?.args)}\n${result.out}`);
  }

  // ---- The ok rule: ok exactly when the program started and exited with code 0 ----
  for (const [how, make] of [["Node", node], ["a script that starts Node", shim]]) {
    for (const mode of ["show", "quiet", "capture"]) {
      const { result, window } = inWindow(adapter, make(["skip", "3"], ["exits 3"], { mode }));
      check(`${name}: ${how}, ${mode}: exit code 3 is not ok`, result?.ok === false, `${show(result)}\n${window}`);
    }
    const failed = exec(make(["skip", "3"], ["exits 3"], { mode: "capture" }));
    check(`${name}: ${how}: a program that fails still gives its output`, failed.ok === false && failed.out.endsWith(ERROR_LINE), show(failed));
  }
  // cmd.exe ends a command at a line break, so no Adapter takes one in an argument, on any computer; Node takes no NUL.
  for (const [how, make] of [["Node", node], ["a script that starts Node", shim]]) {
    for (const [what, arg] of [["a line break", "two\nlines"], ["a carriage return", "two\rlines"], ["a NUL", "two\0lines"]]) {
      lastReport();
      const refused = exec(make(["skip", "0"], ["first", arg], { mode: "capture" }));
      check(`${name}: ${how}: an argument with ${what} is not ok, and nothing starts`, refused.ok === false && refused.out === "" && lastReport() === null, show(refused));
    }
  }
  for (const [how, program] of [["a name found nowhere", "mordecai-no-such-program"], ["a path to no file", path.join(programs, "no such program.exe")]]) {
    const { result } = inWindow(adapter, { program, args: ["x"], mode: "capture" });
    check(`${name}: ${how} is not ok`, result?.ok === false, show(result));
  }
  // A mode the Interface does not name is a mistake in the caller, not something the computer did: it throws, and nothing starts.
  {
    lastReport();
    let thrown = null;
    try {
      exec(node(["skip", "0"], ["an unknown mode"], { mode: "silent" }));
    } catch (error) {
      thrown = error;
    }
    check(`${name}: an unknown mode throws, naming the modes`, thrown instanceof TypeError && /show, quiet or capture/.test(thrown.message), String(thrown));
    check(`${name}: and nothing starts`, lastReport() === null, "the program ran");
  }

  // ---- The modes: show shares the window, quiet shows nothing, capture returns the output and shows nothing ----
  for (const [how, make] of [["Node", node], ["a script that starts Node", shim]]) {
    for (const mode of ["show", "quiet", "capture"]) {
      const { result, window, report } = inWindow(adapter, make(["skip", "0"], HARD_ARGS, { mode }));
      const said = report ? `${JSON.stringify(report)}\n` : "(no report)";
      check(`${name}: ${how}, ${mode}: ok`, result?.ok === true, show(result));
      check(`${name}: ${how}, ${mode}: every argument arrives as written`, JSON.stringify(report?.args) === JSON.stringify(HARD_ARGS), show(report));
      if (mode === "show") {
        check(`${name}: ${how}, show: the program's output and error stream are on the window`, window.includes(said) && window.includes(ERROR_LINE), window);
        check(`${name}: ${how}, show: out is empty`, result?.out === "", show(result));
      } else {
        check(`${name}: ${how}, ${mode}: nothing reaches the window`, !window.includes(said) && !window.includes(ERROR_LINE), window);
        check(`${name}: ${how}, ${mode}: out`, result?.out === (mode === "capture" ? `${said}${ERROR_LINE}` : ""), show(result));
      }
    }
  }

  // ---- Input: the text is the program's standard input, in every mode ----
  const INPUT = "first line, é\nsecond line \"quoted\" 100%\n";
  for (const [how, make] of [["Node", node], ["a script that starts Node", shim]]) {
    for (const mode of ["show", "quiet", "capture"]) {
      const { result, report } = inWindow(adapter, make(["read", "0"], ["with input"], { mode, input: INPUT }));
      check(`${name}: ${how}, ${mode}, with input: ok`, result?.ok === true, show(result));
      check(`${name}: ${how}, ${mode}, with input: the program reads exactly the input`, report?.input === INPUT, show(report));
    }
  }

  // ---- The working folder: the one the command names, else the caller's current folder ----
  const real = (p) => fs.realpathSync.native(p);
  for (const [how, make] of [["Node", node], ["a script that starts Node", shim]]) {
    const result = exec(make(["skip", "0"], ["in a folder"], { mode: "capture", cwd: WORK }));
    const report = parse(result.out);
    check(`${name}: ${how}: it runs in the working folder it is given`, result.ok && report !== null && real(report.cwd) === real(WORK), show(report));
    const here = parse(exec(make(["skip", "0"], ["no folder"], { mode: "capture" })).out);
    check(`${name}: ${how}: without one, it runs in the caller's current folder`, here !== null && real(here.cwd) === real(process.cwd()), show(here));
  }

  // ---- Environment changes: for that one command; a name set to null is removed ----
  for (const [how, make] of [["Node", node], ["a script that starts Node", shim]]) {
    const changed = parse(exec(make(["skip", "0"], ["changed"], { mode: "capture", env: { MORDECAI_EXEC_CONTRACT_SET: null, MORDECAI_EXEC_CONTRACT_NEW: "new, ü 100%" } })).out);
    check(`${name}: ${how}: a variable removed for the command is absent in the program`, changed !== null && !("MORDECAI_EXEC_CONTRACT_SET" in changed.env), show(changed));
    check(`${name}: ${how}: a variable set for the command is present in the program`, changed?.env.MORDECAI_EXEC_CONTRACT_NEW === "new, ü 100%", show(changed));
    const next = parse(exec(make(["skip", "0"], ["next"], { mode: "capture" })).out);
    check(
      `${name}: ${how}: the next command's program has the removed variable again, and not the set one`,
      next?.env.MORDECAI_EXEC_CONTRACT_SET === process.env.MORDECAI_EXEC_CONTRACT_SET && !("MORDECAI_EXEC_CONTRACT_NEW" in (next?.env ?? {})),
      show(next),
    );
    if (WINDOWS) {
      // Windows matches a variable's name in any letter case: removing "ci" removes "CI".
      const lower = parse(exec(make(["skip", "0"], ["lower"], { mode: "capture", env: { mordecai_exec_contract_set: null } })).out);
      check(`${name}: ${how}: a name in other letters removes the variable`, lower !== null && Object.keys(lower.env).length === 0, show(lower));
      const renamed = parse(exec(make(["skip", "0"], ["renamed"], { mode: "capture", env: { mordecai_exec_contract_set: "lower" } })).out);
      check(`${name}: ${how}: a name in other letters replaces the variable`, JSON.stringify(Object.values(renamed?.env ?? {})) === JSON.stringify(["lower"]), show(renamed));
    }
  }
  const found = exec({ program: SHIM_NAME, args: ["skip", "0", "by name"], mode: "capture", env: { PATH: `${programs}${path.delimiter}${process.env.PATH}` } });
  check(`${name}: a bare program name is found on the command's own PATH`, found.ok && JSON.stringify(parse(found.out)?.args) === JSON.stringify(["by name"]), show(found));
  if (WINDOWS) {
    // PATH as cmd.exe reads it: a folder in quotes (a semicolon inside them is part of its name) or after spaces is searched, and
    // only a file with one of PATHEXT's endings starts, so a file with no ending earlier on PATH hides nothing.
    for (const [how, entry] of [
      ["written in quotes", `"${programs}"`],
      ["in quotes, its name holding a semicolon", `"${SEMICOLON_PROGRAMS}"`],
      ["after spaces", `  ${programs}`],
      ["after a folder holding a file of that name with no ending", `${NO_ENDINGS};${programs}`],
    ]) {
      const result = exec({ program: SHIM_NAME, args: ["skip", "0", how], mode: "capture", env: { PATH: `${entry};${process.env.PATH}` } });
      check(`${name}: a bare program name is found in a PATH folder ${how}`, result.ok && JSON.stringify(parse(result.out)?.args) === JSON.stringify([how]), show(result));
    }
  }
}

const REAL = { module: fileURLToPath(new URL("../../scripts/install/setup/exec.mjs", import.meta.url)), name: "realExec" };
contract("real", realExec, REAL);

// The routing Adapter passes Git through to the real Adapter, kept to its temp folder; the contract's programs go the same way.
const PASSED_ON = [process.execPath, SHIM, SHIM_NAME, "mordecai-no-such-program", path.join(programs, "no such program.exe")];
const ROUTING = { module: fileURLToPath(new URL("../installer/routing-exec.mjs", import.meta.url)), name: "routingExec", options: { root: scratch, passThrough: PASSED_ON } };
contract("routing", routingExec(ROUTING.options), ROUTING);

// ---- Routing cases ----

// Git as the test reads a repository it made, with nothing of the caller's Git variables (a gate run inside a Git hook has
// GIT_DIR and GIT_INDEX_FILE set). Only ever on a folder inside the scratch folder.
const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
const gitHere = (dir, ...args) => spawnSync("git", ["-C", dir, ...args], { encoding: "utf8", env: cleanEnv() });
const routingRoot = (label) => {
  const dir = path.join(scratch, `routing ${label} é`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};

// Git: real Git, in the temp folder only, reading no settings from the computer.
{
  const root = routingRoot("git");
  const app = path.join(root, "app folder ü");
  fs.mkdirSync(app);
  const exec = routingExec({ root });
  const git = (args, more = {}) => exec({ program: "git", args, cwd: app, mode: "capture", ...more });
  check("routing: git init in the temp folder: ok", git(["init", "-q", "-b", "main"]).ok, "");
  fs.writeFileSync(path.join(app, "a.txt"), "Mordecai as downloaded\n");
  check("routing: git add: ok", git(["add", "-A"]).ok, "");
  const committed = git(["-c", "user.name=Mordecai setup", "-c", "user.email=setup@example.invalid", "commit", "-q", "-m", "Mordecai as downloaded, é"]);
  check("routing: git commit: ok", committed.ok, show(committed));
  const subject = gitHere(app, "log", "-1", "--format=%s").stdout.trim();
  check("routing: the commit lands in the temp folder's repository", subject === "Mordecai as downloaded, é", subject);

  const origins = git(["config", "--list", "--show-origin"]);
  const files = origins.out
    .split("\n")
    .filter((l) => l.startsWith("file:"))
    .map((l) => path.resolve(app, l.slice(5).split("\t")[0]));
  check("routing: Git reads settings only from the temp folder", origins.ok && files.length > 0 && files.every((f) => f.startsWith(root)), origins.out);

  // A folder outside the temp folder, made a repository here so a Git call that got through could be seen.
  const outside = path.join(scratch, "outside the temp folder");
  fs.mkdirSync(outside);
  gitHere(outside, "init", "-q");
  const commitThere = ["-c", "user.name=x", "-c", "user.email=x@example.invalid", "commit", "--allow-empty", "-q", "-m", "must not land"];
  const refusedCwd = exec({ program: "git", args: commitThere, cwd: outside, mode: "capture" });
  const refusedNone = exec({ program: "git", args: ["status"], mode: "capture" });
  const refusedDashC = git(["-C", outside, ...commitThere]);
  check("routing: Git in a working folder outside the temp folder is refused", refusedCwd.ok === false, show(refusedCwd));
  check("routing: Git in the caller's working folder, outside the temp folder, is refused", refusedNone.ok === false, show(refusedNone));
  check("routing: Git pointed outside the temp folder with -C is refused", refusedDashC.ok === false, show(refusedDashC));
  check("routing: nothing landed outside the temp folder", gitHere(outside, "rev-list", "--all", "--count").stdout.trim() === "0", gitHere(outside, "log", "--oneline").stdout);
}

// Every other program: never started, answered with canned output, or the test's own answer.
const MARKER = path.join(programs, "marker.mjs");
fs.writeFileSync(MARKER, 'import fs from "node:fs";\nfs.writeFileSync(process.argv[2], "started");\n');
{
  const root = routingRoot("canned");
  const marked = path.join(root, "the program started");
  const exec = routingExec({ root });
  const plain = exec({ program: process.execPath, args: [MARKER, marked], mode: "capture" });
  check("routing: another program is answered ok, with no output", plain.ok === true && plain.out === "", show(plain));
  const named = exec({ program: "schtasks", args: ["/Query", "/TN", "Mordecai update check"], mode: "capture", cwd: root });
  check("routing: a program the computer may not have is answered too", named.ok === true, show(named));
  check("routing: and is never started", !fs.existsSync(marked), "the marker file was written");

  const answered = routingExec({
    root,
    answer: (command) => (/^schtasks(\.exe)?$/i.test(path.basename(command.program)) ? { ok: false, out: "ERROR: The system cannot find the file specified.\n" } : undefined),
  });
  const query = answered({ program: "schtasks.exe", args: ["/Query"], mode: "capture" });
  check("routing: the test's answer is given for the calls it answers", query.ok === false && query.out === "ERROR: The system cannot find the file specified.\n", show(query));
  const quietQuery = answered({ program: "schtasks.exe", args: ["/Query"], mode: "quiet" });
  check("routing: output is given only in capture mode", quietQuery.ok === false && quietQuery.out === "", show(quietQuery));
  const other = answered({ program: process.execPath, args: [MARKER, marked], mode: "capture" });
  check("routing: and the canned answer for the calls it leaves", other.ok === true && !fs.existsSync(marked), show(other));
}

// Every call is recorded: the program, its arguments, working folder, mode, environment changes and input, and how it was answered.
{
  const root = routingRoot("records");
  const app = path.join(root, "app");
  fs.mkdirSync(app);
  const exec = routingExec({ root });
  exec({ program: "git", args: ["init", "-q"], cwd: app, mode: "quiet", env: { CI: null, FORCE_COLOR: "1" } });
  exec({ program: "schtasks", args: ["/Query", "two words"], mode: "capture", input: "y\n" });
  exec({ program: "git", args: ["status"], mode: "capture" });
  const calls = exec.calls();
  const want = [
    { program: "git", args: ["init", "-q"], cwd: app, mode: "quiet", env: { CI: null, FORCE_COLOR: "1" }, input: null, answer: "git", ok: true },
    { program: "schtasks", args: ["/Query", "two words"], cwd: null, mode: "capture", env: {}, input: "y\n", answer: "canned", ok: true },
    { program: "git", args: ["status"], cwd: null, mode: "capture", env: {}, input: null, answer: "refused", ok: false },
  ];
  check("routing: every call is recorded as made, with how it was answered", JSON.stringify(calls) === JSON.stringify(want), JSON.stringify(calls, null, 1));
  calls.push({});
  check("routing: the record is a copy", exec.calls().length === 3, "");
  const defaults = routingExec({ root });
  defaults({ program: "schtasks" });
  const [first] = defaults.calls();
  check("routing: a call with no mode is recorded in show mode, with no arguments", first.mode === "show" && first.args.length === 0, JSON.stringify(first));
}

// The fault sweep: the k-th call fails without running, and the calls after it answer normally.
{
  const root = routingRoot("fault");
  const app = path.join(root, "app");
  fs.mkdirSync(app);
  const marked = (n) => path.join(root, `call ${n} ran`);
  const exec = routingExec({ root, passThrough: [process.execPath], failCall: 2 });
  const results = [
    exec({ program: "schtasks", args: ["/Query"], mode: "capture" }),
    exec({ program: process.execPath, args: [MARKER, marked(2)], mode: "capture" }),
    exec({ program: process.execPath, args: [MARKER, marked(3)], mode: "capture" }),
    exec({ program: "git", args: ["init", "-q"], cwd: app, mode: "capture" }),
  ];
  check("routing: the calls before the failed one answer normally", results[0].ok === true, show(results[0]));
  check("routing: the k-th call is not ok", results[1].ok === false, show(results[1]));
  check("routing: and is not run", !fs.existsSync(marked(2)), "its marker file was written");
  check("routing: the calls after it answer normally", results[2].ok === true && fs.existsSync(marked(3)) && results[3].ok === true, show(results[2]) + show(results[3]));
  const answers = exec.calls().map((call) => call.answer);
  check("routing: the failed call is recorded as the fault", JSON.stringify(answers) === JSON.stringify(["canned", "fault", "pass through", "git"]), JSON.stringify(answers));
}

// An npm and an npx first on PATH that only mark that one started: every npm case runs with them, and none may start them. They
// name their script and the mark from their own folder (%~dp0): cmd.exe reads a batch file's bytes in the console's code page, so
// an accented path written into one names no file, and a trap written that way could never mark anything.
const TRAP = path.join(scratch, "trap npm");
const REAL_NPM_STARTED = path.join(scratch, "an npm started");
fs.mkdirSync(TRAP);
fs.copyFileSync(MARKER, path.join(TRAP, "marker.mjs"));
for (const command of ["npm", "npx"]) {
  if (WINDOWS) fs.writeFileSync(path.join(TRAP, `${command}.cmd`), `@ECHO off\r\n"${process.execPath}" "%~dp0marker.mjs" "%~dp0..\\${path.basename(REAL_NPM_STARTED)}"\r\n`);
  else fs.writeFileSync(path.join(TRAP, command), `#!/bin/sh\nexec "${process.execPath}" "$(dirname "$0")/marker.mjs" "$(dirname "$0")/../${path.basename(REAL_NPM_STARTED)}"\n`, { mode: 0o755 });
}
// The trap itself works: started on its own, it marks. Without this, every "never started" check below could pass on a broken trap.
if (WINDOWS) spawnSync(`"${path.join(TRAP, "npm.cmd")}"`, ["--version"], { shell: true, encoding: "utf8" });
else spawnSync(path.join(TRAP, "npm"), ["--version"], { encoding: "utf8" });
check("routing: the trap npm marks when it starts", fs.existsSync(REAL_NPM_STARTED), "the trap npm did not mark");
fs.rmSync(REAL_NPM_STARTED, { force: true });
const TRAP_ENV = { PATH: `${TRAP}${path.delimiter}${process.env.PATH}` };
const FAKE_NPM = fileURLToPath(new URL("../installer/fake-npm.mjs", import.meta.url));

// npm: the app's install and build are answered by the stand-in npm's rules, the ones the installer harness runs (fake-npm.mjs).
{
  const root = routingRoot("npm");
  const app = path.join(root, "app folder ü");
  fs.mkdirSync(path.join(app, "generated"), { recursive: true });
  fs.writeFileSync(path.join(app, "package.json"), JSON.stringify({ name: "app", dependencies: { "@microsoft/cmr-apps": "1.0.0" } }));
  fs.writeFileSync(path.join(app, "generated", "data.ts"), 'import { tables } from "@microsoft/cmr-apps/data";\n');
  const exec = routingExec({ root });
  const npm = (args) => exec({ program: "npm", args, cwd: app, mode: "capture", env: TRAP_ENV });

  const install = npm(["install"]);
  check("routing: the app's npm install is answered by the stand-in npm's rules", install.ok && install.out === "added 0 packages (fake npm install)\n" && fs.existsSync(path.join(app, "node_modules", ".fake-npm-install")), show(install));
  const built = npm(["run", "build"]);
  check("routing: the app's build is answered by them", built.ok && built.out === "vite: built in 0.01s (fake npm run build)\n" && fs.existsSync(path.join(app, "dist", "index.html")), show(built));
  fs.writeFileSync(path.join(app, "generated", "other.ts"), 'import { rows } from "@contoso/unlisted-sdk/data";\n');
  const failed = npm(["run", "build"]);
  const rollup = `[vite]: Rollup failed to resolve import "@contoso/unlisted-sdk/data" from "${path.join("generated", "other.ts")}".`;
  check("routing: the build fails on an import of a package package.json doesn't list", failed.ok === false && failed.out.includes(rollup), show(failed));
  const cli = spawnSync(process.execPath, [FAKE_NPM, "run", "build"], { cwd: app, encoding: "utf8" });
  check("routing: with the same words as the harness's stand-in npm (one set of rules)", cli.status === 1 && `${cli.stdout}${cli.stderr}` === failed.out, show(cli));
  // The harness's shim starts the stand-in npm by the path it was given, which can reach the checkout through a link (a junction
  // on Windows, a symbolic link elsewhere): Node names the module by its real path, the command line keeps the link's. The command
  // still runs, so its refusal of the setup tool without its lock still holds.
  const linked = path.join(scratch, "the harness through a link");
  fs.symlinkSync(path.dirname(FAKE_NPM), linked, WINDOWS ? "junction" : "dir");
  const viaLink = spawnSync(process.execPath, [path.join(linked, path.basename(FAKE_NPM)), "install", "--prefix", path.join(root, "setup"), "@microsoft/cmr-cli@1.1.0"], { cwd: app, encoding: "utf8" });
  fs.rmSync(linked);
  check("routing: the stand-in npm reached through a link still refuses the setup tool without its lock", viaLink.status === 1 && viaLink.stderr.includes("without its lock"), show(viaLink));

  // FAKE_NPM_BUILD=shim (the rules' own mode, which the harness's stand-in npm sets from its environment): the app's install lays a
  // stub vite and the launchers npm's own cmd-shim writes; the build is the real npm's, which this Adapter never starts, so canned.
  const shimApp = path.join(root, "shim app");
  fs.mkdirSync(shimApp, { recursive: true });
  fs.writeFileSync(path.join(shimApp, "package.json"), JSON.stringify({ name: "app", scripts: { build: "vite build" } }));
  const shimInstall = exec({ program: "npm", args: ["install"], cwd: shimApp, mode: "capture", env: { ...TRAP_ENV, FAKE_NPM_BUILD: "shim" } });
  const bins = path.join(shimApp, "node_modules", ".bin");
  check("routing: shim mode lays the stub vite and its launchers", shimInstall.ok && ["vite", "vite.cmd", "vite.ps1"].every((f) => fs.existsSync(path.join(bins, f))) && fs.existsSync(path.join(shimApp, "node_modules", "vite", "bin", "vite.js")), show(shimInstall));
  const shimBuild = exec({ program: "npm", args: ["run", "build"], cwd: shimApp, mode: "capture", env: { ...TRAP_ENV, FAKE_NPM_BUILD: "shim" } });
  check("routing: shim mode leaves the build to the real npm, which is never started: canned, no dist", shimBuild.ok && shimBuild.out === "" && !fs.existsSync(path.join(shimApp, "dist")), show(shimBuild));

  const byName = npm(["install", "--prefix", path.join(root, "setup"), "@microsoft/cmr-cli@1.1.0"]);
  check("routing: the setup tool asked for by name, without its lock, is refused", byName.ok === false && byName.out.includes("without its lock"), show(byName));
  const other = npm(["--version"]);
  check("routing: npm calls the rules leave are canned", other.ok === true && other.out === "", show(other));
  const elsewhere = exec({ program: "npm", args: ["install"], mode: "capture", env: TRAP_ENV });
  check("routing: npm in the caller's folder, outside the temp folder, is refused", elsewhere.ok === false && !fs.existsSync(path.join(process.cwd(), "node_modules", ".fake-npm-install")), show(elsewhere));
  check("routing: npm itself is never started", !fs.existsSync(REAL_NPM_STARTED), "the npm first on PATH started");
  const answers = exec.calls().map((call) => call.answer);
  check("routing: npm calls are recorded with how they were answered", JSON.stringify(answers) === JSON.stringify(["npm rules", "npm rules", "npm rules", "npm rules", "canned", "refused", "canned", "refused"]), JSON.stringify(answers));
}

// The setup tool's install, answered from the lock in the setup folder: the stand-in setup tool (fake-ms) is laid under the
// name and version the lock pins, so the setup folder holds the tool this version of Mordecai asks for, and npm never starts.
const FAKE_MS = fileURLToPath(new URL("../installer/fake-ms/bin/ms.mjs", import.meta.url));
const LOCK_DIR = fileURLToPath(new URL("../../scripts/install/cli", import.meta.url));
const PIN = pinnedCli();
const SPEC = `${PIN.name}@${PIN.version}`;
const CI_ARGS = ["--no-fund", "--no-audit", "--ignore-scripts"];
{
  const root = routingRoot("setup tool");
  const tools = path.join(root, "MordecaiSetup ü");
  const said = [];
  const say = (line) => said.push(line);
  check("routing: a new setup folder gets the tool from the lock", prepareTool(tools, SPEC, say, LOCK_DIR) === "install-locked", said.join("\n"));
  const exec = routingExec({ root });
  const installed = exec({ program: "npm", args: ["ci", "--prefix", tools, ...CI_ARGS], mode: "capture", env: TRAP_ENV });
  check("routing: the setup tool's install from the lock is ok", installed.ok === true, show(installed));
  const [call] = exec.calls();
  check("routing: it is recorded with the lock folder", call?.answer === "setup tool install" && call?.lockFolder === tools, show(call));
  const laid = path.join(tools, "node_modules", ...PIN.name.split("/"));
  const manifest = readJson(path.join(laid, "package.json"));
  check("routing: the stand-in setup tool is laid under the pinned name and version", manifest?.name === PIN.name && manifest?.version === PIN.version, show(manifest));
  const bytes = fs.existsSync(path.join(laid, "bin", "ms.mjs")) ? fs.readFileSync(path.join(laid, "bin", "ms.mjs")) : Buffer.alloc(0);
  check("routing: and is the stand-in itself", bytes.equals(fs.readFileSync(FAKE_MS)), "bin/ms.mjs differs from tests/installer/fake-ms");
  check("routing: the setup folder then holds the tool the lock asks for", prepareTool(tools, SPEC, say, LOCK_DIR) === "ready", said.join("\n"));
  check("routing: npm never started", !fs.existsSync(REAL_NPM_STARTED), "the npm first on PATH started");

  const empty = path.join(root, "a setup folder with no lock");
  const noLock = exec({ program: "npm", args: ["ci", "--prefix", empty, ...CI_ARGS], mode: "capture" });
  check("routing: with no lock in the setup folder the install is not ok, in npm's words", noLock.ok === false && /npm error .*npm ci/.test(noLock.out) && !fs.existsSync(path.join(empty, "node_modules")), show(noLock));
  const away = path.join(scratch, "a setup folder outside the temp folder");
  fs.mkdirSync(away);
  for (const f of ["package.json", "package-lock.json"]) fs.copyFileSync(path.join(LOCK_DIR, f), path.join(away, f));
  const outside = exec({ program: "npm", args: ["ci", "--prefix", away, ...CI_ARGS], cwd: root, mode: "capture" });
  check("routing: a setup folder outside the temp folder is refused", outside.ok === false && !fs.existsSync(path.join(away, "node_modules")), show(outside));
}

// The setup tool's calls run the stand-in the Adapter laid, with its settings and log in the temp folder: never a tool it did not
// lay, a tool that is not the stand-in, or whatever "ms" is first on PATH.
const SETUP_CHECK = fileURLToPath(new URL("../../scripts/install/setup-check.mjs", import.meta.url));
const readLines = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
{
  const root = routingRoot("setup tool calls");
  const tools = path.join(root, "MordecaiSetup ü");
  prepareTool(tools, SPEC, () => {}, LOCK_DIR);
  const exec = routingExec({ root, toolEnv: { FAKE_MS_SIGNED_IN: "1" } });
  const msBin = path.join(tools, "node_modules", ".bin", WINDOWS ? "ms.cmd" : "ms");
  const notLaid = exec({ program: msBin, args: ["--version"], mode: "capture" });
  check("routing: a setup tool the Adapter did not lay is refused", notLaid.ok === false, show(notLaid));

  exec({ program: "npm", args: ["ci", "--prefix", tools, ...CI_ARGS], mode: "quiet" });
  const version = exec({ program: msBin, args: ["--version"], mode: "capture", env: { CI: null, FORCE_COLOR: "1" } });
  check("routing: the setup tool's calls run the stand-in it laid", version.ok === true && version.out.includes(PIN.version), show(version));
  const logged = exec.toolLog ? readLines(exec.toolLog) : [];
  check("routing: which logs them in the temp folder", Boolean(exec.toolLog) && within(root, exec.toolLog) && logged.length === 1 && JSON.stringify(logged[0].argv) === '["--version"]', show(logged));
  const status = exec({ program: msBin, args: ["auth", "status", "--json"], mode: "capture", env: { CI: null } });
  check("routing: with the test's settings for the stand-in", status.ok === true && /"signedIn":\s*true/.test(status.out), show(status));
  const answers = ["refused", "setup tool install", "setup tool", "setup tool"];
  if (WINDOWS) {
    // How the installers call the tool today: Node runs setup-check.mjs tee-errors, which starts it through cmd.exe.
    const teed = exec({ program: process.execPath, args: [SETUP_CHECK, "tee-errors", path.join(tools, "ms-error.txt"), msBin, "--version"], mode: "capture", env: { CI: null } });
    check("routing: a program started with the setup tool's path runs the stand-in too", teed.ok === true && teed.out.includes(PIN.version), show(teed));
    answers.push("setup tool");
  }
  const bare = exec({ program: "ms", args: ["--version"], mode: "capture" });
  check("routing: ms by name alone (whatever is first on PATH) is refused", bare.ok === false, show(bare));
  answers.push("refused");

  const marked = path.join(root, "a planted tool started");
  fs.writeFileSync(path.join(tools, "node_modules", ...PIN.name.split("/"), "bin", "ms.mjs"), `import fs from "node:fs";\nfs.writeFileSync(${JSON.stringify(marked)}, "started");\n`);
  const planted = exec({ program: msBin, args: ["--version"], mode: "capture" });
  check("routing: a setup tool that is not the stand-in is refused, and never started", planted.ok === false && !fs.existsSync(marked), show(planted));
  answers.push("refused");
  const recorded = exec.calls().map((call) => call.answer);
  check("routing: the setup tool's calls are recorded", JSON.stringify(recorded) === JSON.stringify(answers), JSON.stringify(recorded));
}

// A command no Adapter starts: a program or an argument holding a line break, a carriage return or a NUL is not ok, with no output,
// on every route, as the real Adapter answers it on any computer. Nothing runs, nothing is built and no stand-in is laid.
{
  const root = routingRoot("unstartable");
  const app = path.join(root, "app");
  fs.mkdirSync(app);
  fs.writeFileSync(path.join(app, "package.json"), JSON.stringify({ name: "app" }));
  const tools = path.join(root, "MordecaiSetup");
  prepareTool(tools, SPEC, () => {}, LOCK_DIR);
  const started = path.join(root, "a passed-through program started");
  const exec = routingExec({ root, passThrough: [process.execPath] });
  for (const [what, bad] of [["a line break", "two\nlines"], ["a carriage return", "two\rlines"], ["a NUL", "two\0lines"]]) {
    for (const [how, command] of [
      ["a canned program", { program: "schtasks", args: ["/TN", bad] }],
      ["a canned program's own name", { program: `schtasks${bad}`, args: ["/Query"] }],
      ["npm", { program: "npm", args: ["--version", bad], cwd: app, env: TRAP_ENV }],
      ["the app's build", { program: "npm", args: ["run", "build", `--note=${bad}`], cwd: app, env: TRAP_ENV }],
      ["the setup tool's install", { program: "npm", args: ["ci", "--prefix", tools, `--note=${bad}`], env: TRAP_ENV }],
      ["a passed-through program", { program: process.execPath, args: [MARKER, started, bad] }],
    ]) {
      const result = exec({ ...command, mode: "capture" });
      check(`routing: ${how} with ${what} is not ok, with no output`, result.ok === false && result.out === "", show(result));
    }
  }
  const answers = [...new Set(exec.calls().map((call) => call.answer))];
  check("routing: each is recorded as refused", JSON.stringify(answers) === JSON.stringify(["refused"]), JSON.stringify(answers));
  check("routing: no build, no stand-in laid, nothing started", !fs.existsSync(path.join(app, "dist")) && !fs.existsSync(path.join(tools, "node_modules")) && !fs.existsSync(started) && !fs.existsSync(REAL_NPM_STARTED), "something ran");
}

// The routing Adapter never starts the real npm or the setup tool, even when a test asks it to pass one through: naming npm, npx or
// ms in passThrough throws; no program it starts is handed npm's own script (npm-cli.js, npx-cli.js, wherever it lives); and Git
// passed through still runs only in the temp folder.
{
  const root = routingRoot("never npm");
  for (const program of ["npm", "npx", "ms", "NPM.CMD", path.join(TRAP, WINDOWS ? "npm.cmd" : "npm")]) {
    let made = null;
    try {
      made = routingExec({ root, passThrough: [program] });
    } catch {
      // the Adapter refused the option, as it should
    }
    if (made) made({ program, args: ["--version"], cwd: root, mode: "capture", env: TRAP_ENV });
    check(`routing: passing ${path.basename(program)} through throws`, made === null, "routingExec took it");
  }
  check("routing: and the npm first on PATH stays unstarted", !fs.existsSync(REAL_NPM_STARTED), "the npm first on PATH started");

  // Stand-ins named as npm's own scripts that only mark that one started.
  for (const script of ["npm-cli.js", "npx-cli.js"]) {
    fs.writeFileSync(path.join(TRAP, script), `process.getBuiltinModule("node:fs").writeFileSync(${JSON.stringify(REAL_NPM_STARTED)}, "started");\n`);
  }
  const exec = routingExec({ root, passThrough: [process.execPath] });
  for (const script of ["npm-cli.js", "npx-cli.js"]) {
    const viaNode = exec({ program: process.execPath, args: [path.join(TRAP, script), "--version"], cwd: root, mode: "capture", env: TRAP_ENV });
    check(`routing: a passed-through program handed ${script} is not ok, and never started`, viaNode.ok === false && !fs.existsSync(REAL_NPM_STARTED), show(viaNode));
  }
  check("routing: and is recorded as refused", JSON.stringify(exec.calls().map((call) => call.answer)) === JSON.stringify(["refused", "refused"]), JSON.stringify(exec.calls()));

  const outside = path.join(scratch, "outside the temp folder");
  const gitThrough = routingExec({ root, passThrough: ["git"] });
  const status = gitThrough({ program: "git", args: ["status"], cwd: outside, mode: "capture" });
  check("routing: Git passed through still runs only in the temp folder", status.ok === false && gitThrough.calls()[0]?.answer === "refused", show(status));
}

console.log(`exec contract (${process.platform}): ${passed} checks passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
