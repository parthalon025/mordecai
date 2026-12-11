// The installer lint's proof of the sign-in's time limit (spec #354, ticket #355), run by tests/lint/installer.mjs in the gate. The setup
// Module (scripts/install/setup-check.mjs) holds the limit (SIGN_IN_LIMIT_SECONDS, which MORDECAI_SIGN_IN_SECONDS may only shorten), the
// time-limited call (runWithLimit, which its runner tee-errors uses for `auth login` only), the marker the runner writes to the errors file
// when the time is up, and the time-limit stop. These fixtures hold the setting, the duration words, the stop, the marker's place (never in
// a "Microsoft said:" line, never a retry cause) and, on Windows, the runner itself on a stand-in that starts a child and waits. The
// full-path rule is here too: the Module starts taskkill and pgrep only by their full system paths, so a program planted in the app
// folder never runs. It also holds the account sentences the register, sign-in and connector stops end with (accountTailFailures,
// ticket #359).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ACCOUNT_TAILS,
  accountTail,
  errorLine,
  limitWords,
  msStop,
  msStopText,
  KILL_GRACE_SECONDS,
  SIGN_IN_LIMIT_SECONDS,
  SIGN_IN_MARKER,
  SIGN_IN_TABLE,
  SIGN_IN_TIMED_OUT,
  signInSeconds,
  stillRuns,
  toolCause,
} from "../../scripts/install/setup-check.mjs";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MODULE = "scripts/install/setup-check.mjs";
const CHECK = path.join(APP, MODULE);

// The full paths the Module may start taskkill and pgrep by: Windows' own folder (built with path.win32.join from SystemRoot, so the
// literal is "taskkill.exe" right after "System32"), and the Mac's /usr/bin.
const TOOL_WORD = /\b(taskkill|pgrep)\b/i;
const LITERAL = /(["'`])((?:\\.|(?!\1).)*?)\1/g;

/**
 * The full-path rule's problems in `text` (the Module's source): each string literal on a code line that names taskkill or pgrep and is not
 * "/usr/bin/pgrep", or "taskkill.exe" right after "System32" in a path.win32.join. Comment lines are not read.
 */
export function fullPathProblems(text, rel = MODULE) {
  const problems = [];
  String(text)
    .split(/\r?\n/)
    .forEach((line, i) => {
      const code = line.trim();
      if (code.startsWith("//") || code.startsWith("*") || code.startsWith("/*")) return;
      for (const m of code.matchAll(LITERAL)) {
        const word = m[2];
        if (!TOOL_WORD.test(word)) continue;
        if (word === "/usr/bin/pgrep") continue;
        if (word === "taskkill.exe" && /"System32",\s*"taskkill\.exe"/.test(code)) continue;
        problems.push(`${rel}:${i + 1}: starts ${TOOL_WORD.exec(word)[1]} as ${JSON.stringify(word)}: the Module starts taskkill and pgrep only by their full system paths (%SystemRoot%\\System32\\taskkill.exe, /usr/bin/pgrep), so a program planted in the app folder never runs (#355).`);
      }
    });
  return problems;
}

const red = (text) => `\x1b[31m${text}\x1b[39m\n`;
const SESSION = red("Session ID: 00000000-0000-0000-0000-000000000000");
const MARKER_LINE = `${SIGN_IN_MARKER}\n`;
const CERTIFICATE = red("TLS certificate trust failed. Configure your operating system and Node.js to trust your organization's certificate authority, then try again.");
const hangSentence = (within) =>
  `Sign-in didn't finish: the browser didn't come back to setup within ${within}. If you closed the browser tab, it is your move: run setup again and leave the tab open until it says "You can close this window now". If the browser showed a Microsoft page such as "You can't get there from here", your organization lets you sign in only from a browser or computer it trusts: make Microsoft Edge, signed in to your work account, your default browser, then run setup again. If that page comes back, this is for your IT admin: show them the page. If no browser opened at all, this is for your IT admin: show them this message.`;


export function signInFailures() {
  const failures = [];
  const same = (what, got, want) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`self-test: ${what}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
  };

  // The limit and its setting: one constant of 600 seconds; a whole number from 1 to 600 shortens it, anything else is ignored.
  same("SIGN_IN_LIMIT_SECONDS", SIGN_IN_LIMIT_SECONDS, 600);
  same("SIGN_IN_TIMED_OUT", SIGN_IN_TIMED_OUT, 124);
  for (const [value, want] of [[undefined, 600], ["0", 600], ["601", 600], ["abc", 600], ["", 600], ["-5", 600], ["2.5", 600], ["1", 1], ["600", 600], ["20", 20]]) {
    same(`signInSeconds with MORDECAI_SIGN_IN_SECONDS=${JSON.stringify(value)}`, signInSeconds(value === undefined ? {} : { MORDECAI_SIGN_IN_SECONDS: value }), want);
  }
  // The duration words: whole minutes when the limit divides by 60, else seconds; one is singular.
  for (const [seconds, want] of [[600, "10 minutes"], [120, "2 minutes"], [60, "1 minute"], [20, "20 seconds"], [1, "1 second"], [90, "90 seconds"]]) same(`limitWords(${seconds})`, limitWords(seconds), want);

  // The marker holds no word a failure classifier reads.
  if (/timed out|ETIMEDOUT|network/i.test(SIGN_IN_MARKER)) failures.push(`self-test: the marker ${JSON.stringify(SIGN_IN_MARKER)} holds a word a classifier reads`);

  // The time-limit row: first in the sign-in table, matched on the marker, with no "Microsoft said:" line, its key in its sentence.
  const row = SIGN_IN_TABLE[0];
  same("the sign-in table's first row", { cause: row?.cause, key: row?.key }, { cause: "time-limit", key: "the browser didn't come back to setup within" });
  for (const [what, text, env, within] of [
    ["the marker alone, the limit at 20 seconds", MARKER_LINE, { MORDECAI_SIGN_IN_SECONDS: "20" }, "20 seconds"],
    ["the marker alone, no setting", MARKER_LINE, {}, "10 minutes"],
    ["the marker after a red certificate line", CERTIFICATE + SESSION + MARKER_LINE, { MORDECAI_SIGN_IN_SECONDS: "60" }, "1 minute"],
    ["the marker after an AADSTS line", red("AADSTS50020: a refusal (fake).") + MARKER_LINE, { MORDECAI_SIGN_IN_SECONDS: "1" }, "1 second"],
  ]) {
    const got = msStop("sign-in", text, { platform: "windows", env });
    same(`msStop sign-in (${what})`, got, { cause: "time-limit", sentence: hangSentence(within), line: "" });
    if (msStopText(got).includes("Microsoft said:")) failures.push(`self-test: the time-limit stop (${what}) shows "Microsoft said:"`);
    if (!got.sentence.includes(row.key)) failures.push(`self-test: the time-limit stop (${what}) doesn't hold its guide key`);
  }
  const command = spawnSync(process.execPath, [CHECK, "ms-stop", "sign-in", "windows", "Sign-in didn't finish."], { input: MARKER_LINE, encoding: "utf8", env: { ...process.env, MORDECAI_SIGN_IN_SECONDS: "20" } });
  same("setup-check.mjs ms-stop sign-in with the marker, the limit at 20", [command.status, command.stdout], [0, `${hangSentence("20 seconds")}\n`]);
  // A tool that exits 124 by itself is an ordinary failure: the code alone is not the marker.
  same("msStop sign-in with no marker", msStop("sign-in", red("Sign-in failed (fake).") + SESSION, { platform: "windows" }).cause, "nothing");

  // The marker never shows in an error line, and gives packages 3 and 4's classifier (toolCause of the error line) no retry cause.
  for (const [what, text] of [
    ["the marker alone", MARKER_LINE],
    ["the marker after plain lines", `Opening your browser to sign in\n${MARKER_LINE}`],
    ["the marker after a red certificate line", CERTIFICATE + SESSION + MARKER_LINE],
    ["the marker after an unreachable line", red("Network request failed for POST https://api.fake-ms.invalid/apps. DNS lookup failed - unable to resolve hostname.") + MARKER_LINE],
  ]) {
    const line = errorLine(text);
    if (line.includes(SIGN_IN_MARKER)) failures.push(`self-test: errorLine (${what}) shows the marker: ${JSON.stringify(line)}`);
    same(`the retry cause of an errors file holding ${what}`, toolCause(line), "");
    const run = spawnSync(process.execPath, [CHECK, "error-line"], { input: text, encoding: "utf8" });
    if (run.stdout.includes(SIGN_IN_MARKER) || run.status !== 1) failures.push(`self-test: setup-check.mjs error-line (${what}) gave exit ${run.status} and ${JSON.stringify(run.stdout)}`);
  }
  // Without the marker the classifier reads as before.
  same("the retry cause of a certificate line with no marker", toolCause(errorLine(CERTIFICATE + SESSION)), "certificate");

  // The full-path rule: red on a fixture that starts taskkill by bare name, and on one that starts pgrep from PATH; the Module as it is.
  same("the full-path rule on a bare taskkill", fullPathProblems('  spawnSync("taskkill", ["/T", "/F", "/PID", String(pid)]);\n', "fixture.mjs").length, 1);
  same("the full-path rule on a pgrep from PATH", fullPathProblems('  const ids = execFileSync("pgrep", ["-P", String(pid)]);\n', "fixture.mjs").length, 1);
  same("the full-path rule on the full paths", fullPathProblems('const a = path.win32.join(root, "System32", "taskkill.exe");\nconst b = "/usr/bin/pgrep";\n// taskkill in a comment\n', "fixture.mjs").length, 0);
  failures.push(...fullPathProblems(fs.readFileSync(CHECK, "utf8")));

  // The runner on Windows: a .cmd that starts Node.js on a script that starts a child and waits. As `<that .cmd> auth login`, with the
  // limit at 2 seconds, it ends within the limit and the grace, with its child; the errors file ends with the marker; the exit code is 124.
  // The same .cmd with other words is not ended: it exits 0 by itself after 3 seconds, past the limit.
  if (process.platform === "win32") {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-sign-in-limit-"));
    try {
      const pids = path.join(dir, "pids.txt");
      const script = path.join(dir, "stand-in.mjs");
      fs.writeFileSync(
        script,
        [
          'import { spawn } from "node:child_process";',
          'import fs from "node:fs";',
          'const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1 << 30)"], { stdio: "ignore" });',
          `fs.writeFileSync(${JSON.stringify(pids)}, \`\${process.pid} \${child.pid}\`);`,
          'process.stderr.write("stand-in started\\n");',
          'if (process.argv.slice(2).join(" ") !== "auth login") setTimeout(() => { child.kill(); process.exit(0); }, 3000);',
          "else setInterval(() => {}, 1 << 30);",
          "",
        ].join("\n"),
      );
      const cmd = path.join(dir, "stand-in.cmd");
      fs.writeFileSync(cmd, `@"${process.execPath}" "${script}" %*\r\n`);
      const errors = path.join(dir, "errors.txt");
      const env = { ...process.env, MORDECAI_SIGN_IN_SECONDS: "2" };
      const startedAt = Date.now();
      const run = spawnSync(process.execPath, [CHECK, "tee-errors", errors, cmd, "auth", "login"], { encoding: "utf8", env, timeout: 30_000 });
      const took = (Date.now() - startedAt) / 1000;
      const kept = fs.existsSync(errors) ? fs.readFileSync(errors, "utf8") : "";
      const ids = fs.existsSync(pids) ? fs.readFileSync(pids, "utf8").trim().split(" ").map(Number) : [];
      const left = ids.filter((pid) => stillRuns(pid));
      for (const pid of left) process.kill(pid);
      if (run.status !== SIGN_IN_TIMED_OUT || took > 2 + KILL_GRACE_SECONDS || ids.length !== 2 || left.length || !kept.trimEnd().endsWith(SIGN_IN_MARKER)) {
        failures.push(`self-test: tee-errors on "<stand-in.cmd> auth login" with the limit at 2 seconds gave exit ${run.status} after ${took.toFixed(1)} s (expected ${SIGN_IN_TIMED_OUT} within ${2 + KILL_GRACE_SECONDS} s), left ${left.length} of ${ids.length} programs running, errors file ${JSON.stringify(kept)}`);
      }
      if (run.stderr.includes(SIGN_IN_MARKER)) failures.push("self-test: tee-errors showed the marker in the window: it goes to the errors file only");
      fs.rmSync(pids, { force: true });
      const other = spawnSync(process.execPath, [CHECK, "tee-errors", errors, cmd, "app", "list"], { encoding: "utf8", env, timeout: 30_000 });
      const otherKept = fs.existsSync(errors) ? fs.readFileSync(errors, "utf8") : "";
      if (other.status !== 0 || otherKept.includes(SIGN_IN_MARKER)) failures.push(`self-test: tee-errors on "<stand-in.cmd> app list" with the limit at 2 seconds gave exit ${other.status} and errors file ${JSON.stringify(otherKept)}: only auth login has the limit`);
      for (const pid of fs.existsSync(pids) ? fs.readFileSync(pids, "utf8").trim().split(" ").map(Number) : []) if (stillRuns(pid)) process.kill(pid);
      // When taskkill can't run (SystemRoot names a folder with no taskkill.exe in it, as an application control policy or a moved Windows
      // folder can make it), the runner still ends the call it waits on and exits 124 within the limit and the grace: setup never hangs.
      // The programs under the call are left running then; the check ends them below.
      fs.rmSync(pids, { force: true });
      const noTaskkill = path.join(dir, "no-windows");
      fs.mkdirSync(noTaskkill);
      const blockedAt = Date.now();
      // Windows names these variables in any case (SYSTEMROOT, SystemRoot): drop every spelling, or the old one wins in the child.
      const noTaskkillEnv = Object.fromEntries(Object.entries(env).filter(([name]) => !/^(systemroot|windir)$/i.test(name)));
      const blocked = spawnSync(process.execPath, [CHECK, "tee-errors", errors, cmd, "auth", "login"], {
        encoding: "utf8",
        env: { ...noTaskkillEnv, SystemRoot: noTaskkill, windir: noTaskkill },
        // The stand-in the call started outlives it here (only taskkill ends a tree), so it must not hold a pipe this check waits on.
        stdio: ["ignore", "ignore", "pipe"],
        timeout: 30_000,
      });
      const blockedTook = (Date.now() - blockedAt) / 1000;
      const blockedKept = fs.existsSync(errors) ? fs.readFileSync(errors, "utf8") : "";
      for (const pid of fs.existsSync(pids) ? fs.readFileSync(pids, "utf8").trim().split(" ").map(Number) : []) if (stillRuns(pid)) process.kill(pid);
      if (blocked.status !== SIGN_IN_TIMED_OUT || blockedTook > 2 + KILL_GRACE_SECONDS || !blockedKept.trimEnd().endsWith(SIGN_IN_MARKER)) {
        failures.push(`self-test: tee-errors on "<stand-in.cmd> auth login" with no taskkill.exe to start gave exit ${blocked.status} after ${blockedTook.toFixed(1)} s (expected ${SIGN_IN_TIMED_OUT} within ${2 + KILL_GRACE_SECONDS} s), errors file ${JSON.stringify(blockedKept)}`);
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  } else {
    failures.push(...directRunnerFailures());
  }
  return failures;
}

/**
 * The runner's direct path on a system that isn't Windows (#357; the gate in CI runs it): tee-errors starts the tool itself, with no shell,
 * as the Mac's ms_call does for the sign-in. The stand-in is an executable script that starts Node.js on a script that starts a child and
 * waits. As `<that script> auth login` with the limit at 2 seconds it must end within the limit and the grace, with its child (one that
 * ignores the polite signal too: the forced one ends it), write the marker to the errors file only, as its last line (after what the
 * stand-in says as the polite signal ends it), and exit 124. With other words it is not
 * ended, and a word holding a quote and $(...) reaches it unchanged.
 */
function directRunnerFailures() {
  const failures = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-sign-in-limit-"));
  const idsIn = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim().split(" ").filter(Boolean).map(Number) : []);
  const endLeft = (file) => {
    for (const pid of idsIn(file)) if (stillRuns(pid)) process.kill(pid, "SIGKILL");
  };
  try {
    const pids = path.join(dir, "pids.txt");
    const words = path.join(dir, "words.json");
    const script = path.join(dir, "stand-in.mjs");
    fs.writeFileSync(
      script,
      [
        'import { spawn } from "node:child_process";',
        'import fs from "node:fs";',
        "const argv = process.argv.slice(2);",
        `if (argv[0] === "words") { fs.writeFileSync(${JSON.stringify(words)}, JSON.stringify(argv)); process.exit(0); }`,
        // The child ignores the polite signal: only the forced one, after the grace, ends it.
        'const child = spawn(process.execPath, ["-e", "process.on(\\"SIGTERM\\", () => {}); setInterval(() => {}, 1 << 30)"], { stdio: "ignore" });',
        `fs.writeFileSync(${JSON.stringify(pids)}, \`\${process.pid} \${child.pid}\`);`,
        'process.stderr.write("stand-in started\\n");',
        'if (argv.join(" ") !== "auth login") setTimeout(() => { child.kill("SIGKILL"); process.exit(0); }, 3000);',
        // It says something as the polite signal ends it, as a tool may: the marker still comes after, the errors file's last line.
        'else { process.on("SIGTERM", () => { process.stderr.write("stand-in stopping\\n", () => process.exit(143)); }); setInterval(() => {}, 1 << 30); }',
        "",
      ].join("\n"),
    );
    const tool = path.join(dir, "stand-in");
    fs.writeFileSync(tool, `#!/bin/sh\nexec "${process.execPath}" "${script}" "$@"\n`, { mode: 0o755 });
    const errors = path.join(dir, "errors.txt");
    const env = { ...process.env, MORDECAI_SIGN_IN_SECONDS: "2" };
    const startedAt = Date.now();
    const run = spawnSync(process.execPath, [CHECK, "tee-errors", errors, tool, "auth", "login"], { encoding: "utf8", env, timeout: 30_000 });
    const took = (Date.now() - startedAt) / 1000;
    const kept = fs.existsSync(errors) ? fs.readFileSync(errors, "utf8") : "";
    const ids = idsIn(pids);
    const left = ids.filter((pid) => stillRuns(pid));
    endLeft(pids);
    if (run.status !== SIGN_IN_TIMED_OUT || took > 2 + KILL_GRACE_SECONDS + 2 || ids.length !== 2 || left.length || !kept.trimEnd().endsWith(SIGN_IN_MARKER) || !kept.includes("stand-in started") || !kept.includes("stand-in stopping")) {
      failures.push(`self-test: tee-errors (direct) on "<stand-in> auth login" with the limit at 2 seconds gave exit ${run.status} after ${took.toFixed(1)} s (expected ${SIGN_IN_TIMED_OUT} within ${2 + KILL_GRACE_SECONDS} s and the grace), left ${left.length} of ${ids.length} programs running, errors file ${JSON.stringify(kept)}, error stream ${JSON.stringify(run.stderr)}`);
    }
    if (run.stderr.includes(SIGN_IN_MARKER)) failures.push("self-test: tee-errors (direct) showed the marker in the window: it goes to the errors file only");
    fs.rmSync(pids, { force: true });
    const other = spawnSync(process.execPath, [CHECK, "tee-errors", errors, tool, "app", "list"], { encoding: "utf8", env, timeout: 30_000 });
    const otherKept = fs.existsSync(errors) ? fs.readFileSync(errors, "utf8") : "";
    endLeft(pids);
    if (other.status !== 0 || otherKept.includes(SIGN_IN_MARKER)) failures.push(`self-test: tee-errors (direct) on "<stand-in> app list" with the limit at 2 seconds gave exit ${other.status} and errors file ${JSON.stringify(otherKept)}: only auth login has the limit`);
    const canary = path.join(dir, "CANARY");
    const odd = ["words", `it's "quoted"`, `$(touch ${canary})`, "`touch " + canary + "`", "a b"];
    const quoted = spawnSync(process.execPath, [CHECK, "tee-errors", errors, tool, ...odd], { encoding: "utf8", env, timeout: 30_000 });
    const got = fs.existsSync(words) ? JSON.parse(fs.readFileSync(words, "utf8")) : null;
    if (quoted.status !== 0 || JSON.stringify(got) !== JSON.stringify(odd) || fs.existsSync(canary)) {
      failures.push(`self-test: tee-errors (direct) gave the stand-in ${JSON.stringify(got)} (exit ${quoted.status}${fs.existsSync(canary) ? ", and a shell ran the $(...)" : ""}), not the words unchanged ${JSON.stringify(odd)}`);
    }
  } finally {
    endLeft(path.join(dir, "pids.txt"));
    fs.rmSync(dir, { recursive: true, force: true });
  }
  return failures;
}

// ---- The account sentences (spec #354, ticket #359) ----
// A register stop (every row but several accounts, and a refusal setup can't place) and the connector stop name the account setup used and
// the way to change it; a sign-in stop (an AADSTS refusal, and one setup can't place; not the time limit) says the browser asks which account
// to use next time. The words are written out here in full, so a change in the Module is a change here too.
const REGISTER_NAMED = (account) =>
  `Setup used ${account}. If that isn't your Microsoft 365 work or school account, it is your move: run setup again and choose "Use a different account".`;
const REGISTER_UNNAMED =
  'Setup used the account Microsoft\'s setup tool is signed in to. If that isn\'t your Microsoft 365 work or school account, it is your move: run setup again and choose "Use a different account".';
const CONNECT_NAMED = (account) =>
  `Setup used ${account}. If that isn't your Microsoft 365 work or school account, tell whoever supports Mordecai before you run setup again: the app was registered with that account.`;
const CONNECT_UNNAMED =
  "Setup used the account Microsoft's setup tool is signed in to. If that isn't your Microsoft 365 work or school account, tell whoever supports Mordecai before you run setup again: the app was registered with that account.";
const SIGN_IN_ACCOUNT = "When you run setup again, the browser asks which account to use: choose your Microsoft 365 work or school account.";
const SEVERAL_ACCOUNTS =
  "Microsoft didn't register the app: more than one account is signed in to Microsoft's setup tool on this computer, and none is chosen. It is your move: run setup again. It offers to sign those accounts out, and then you sign in with your Microsoft 365 work or school account.";
const NOTHING_NO_ID =
  "Microsoft didn't register the app. Ask your IT admin whether Copilot Managed Runtime is turned on for you. If it is, ask them for an environment ID for Mordecai, then run setup again and paste it when it asks. This is for your IT admin: show them this message.";
const SIGN_IN_PLAIN = "Sign-in didn't finish. If your account was refused, ask your IT admin whether Copilot Managed Runtime is turned on for you.";
const NOT_PLACED = red("The environment is not enabled for Copilot Managed Runtime (fake).") + SESSION;
const NOT_PLACED_SAID = "The environment is not enabled for Copilot Managed Runtime (fake).";
const ACCOUNTS_TEXT = red("Multiple accounts are cached and no active account is selected.\n  ana@contoso.example\n  ben@fabrikam.example\nRun `ms auth switch` to choose the account to use.") + SESSION;
const PLAIN_TEXT = red("Sign-in failed (fake).") + SESSION;
const NO_PROXY = { kind: "none", address: "", leaveOut: [] };

export function accountTailFailures() {
  const failures = [];
  const same = (what, got, want) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`self-test: ${what} gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
  };
  // accountTail: each step, named and unnamed; a name that isn't a plain account name is the unnamed form; an unknown step throws.
  same("accountTail register named", accountTail("register", "ana@contoso.example"), REGISTER_NAMED("ana@contoso.example"));
  same("accountTail register unnamed", accountTail("register", ""), REGISTER_UNNAMED);
  same("accountTail register with no account", accountTail("register"), REGISTER_UNNAMED);
  same("accountTail register with a name that isn't a plain account", accountTail("register", 'ana@contoso.example" & calc'), REGISTER_UNNAMED);
  same("accountTail connect named", accountTail("connect", "ana@contoso.example"), CONNECT_NAMED("ana@contoso.example"));
  same("accountTail connect unnamed", accountTail("connect", ""), CONNECT_UNNAMED);
  same("accountTail sign-in", accountTail("sign-in", "ana@contoso.example"), SIGN_IN_ACCOUNT);
  try {
    accountTail("upload", "ana@contoso.example");
    failures.push("self-test: accountTail with an unknown step did not throw");
  } catch {
    /* as it must */
  }
  // Every form, named and unnamed, holds its guide key word for word.
  for (const [step, forms] of [["register", [REGISTER_NAMED("ana@contoso.example"), REGISTER_UNNAMED]], ["connect", [CONNECT_NAMED("ana@contoso.example"), CONNECT_UNNAMED]]]) {
    const key = ACCOUNT_TAILS[step]?.key;
    if (!key) failures.push(`self-test: ACCOUNT_TAILS has no ${step} key`);
    else for (const form of forms) if (!form.includes(key)) failures.push(`self-test: the ${step} account sentence ${JSON.stringify(form)} doesn't hold its guide key ${JSON.stringify(key)}`);
  }
  same("the register guide key", ACCOUNT_TAILS.register?.key, "If that isn't your Microsoft 365 work or school account");
  same("the connect guide key", ACCOUNT_TAILS.connect?.key, "the app was registered with that account");
  // msStop: the account sentence after the stop's own, before "Microsoft said:"; none on several accounts, the time limit or a reading's lead.
  same("msStop register, nothing placed, named", msStop("register", NOT_PLACED, { account: "ana@contoso.example", reading: NO_PROXY }), { cause: "nothing", sentence: `${NOTHING_NO_ID} ${REGISTER_NAMED("ana@contoso.example")}`, line: NOT_PLACED_SAID });
  same("msStop register, nothing placed, no account", msStop("register", NOT_PLACED, { reading: NO_PROXY }), { cause: "nothing", sentence: `${NOTHING_NO_ID} ${REGISTER_UNNAMED}`, line: NOT_PLACED_SAID });
  const several = msStop("register", ACCOUNTS_TEXT, { account: "ana@contoso.example", reading: NO_PROXY });
  same("msStop register, several accounts (no account sentence)", several.sentence, SEVERAL_ACCOUNTS);
  same("msStop sign-in, nothing placed", msStop("sign-in", PLAIN_TEXT, { account: "ana@contoso.example", reading: NO_PROXY }).sentence, `${SIGN_IN_PLAIN} ${SIGN_IN_ACCOUNT}`);
  const limited = msStop("sign-in", MARKER_LINE, { account: "ana@contoso.example", env: { MORDECAI_SIGN_IN_SECONDS: "20" }, reading: NO_PROXY });
  if (limited.sentence.includes("Setup used") || limited.sentence.includes(SIGN_IN_ACCOUNT)) failures.push(`self-test: the time-limit stop carries an account sentence: ${JSON.stringify(limited.sentence)}`);
  const lead = msStop("register", CERTIFICATE + SESSION, { account: "ana@contoso.example", fallback: "Microsoft didn't register the app.", reading: NO_PROXY });
  if (lead.cause !== "tool" || lead.sentence.includes("Setup used")) failures.push(`self-test: a register stop with the certificate lead carries an account sentence: ${JSON.stringify(lead)}`);
  // ms-stop with and without --account (anywhere among its words), as the shells call it.
  const msStopRun = (args, input) => spawnSync(process.execPath, [CHECK, "ms-stop", ...args], { input, encoding: "utf8" });
  const withNamed = `${NOTHING_NO_ID} ${REGISTER_NAMED("ana@contoso.example")}\n\nMicrosoft said: ${NOT_PLACED_SAID}\n`;
  for (const args of [["register", "no-id", "windows", "Microsoft didn't register the app.", "--account", "ana@contoso.example"], ["register", "no-id", "--account", "ana@contoso.example", "mac", "Microsoft didn't register the app."]]) {
    const run = msStopRun(args, NOT_PLACED);
    if (run.status !== 0 || run.stdout !== withNamed) failures.push(`self-test: setup-check.mjs ms-stop ${args.join(" ")} gave exit ${run.status} and ${JSON.stringify(run.stdout)}, expected ${JSON.stringify(withNamed)}`);
  }
  for (const args of [["register", "no-id", "windows", "Microsoft didn't register the app."], ["register", "no-id", "windows", "Microsoft didn't register the app.", "--account", ""]]) {
    const run = msStopRun(args, NOT_PLACED);
    const want = `${NOTHING_NO_ID} ${REGISTER_UNNAMED}\n\nMicrosoft said: ${NOT_PLACED_SAID}\n`;
    if (run.status !== 0 || run.stdout !== want) failures.push(`self-test: setup-check.mjs ms-stop ${args.join(" ")} gave exit ${run.status} and ${JSON.stringify(run.stdout)}, expected ${JSON.stringify(want)}`);
  }
  {
    const run = msStopRun(["sign-in", "windows", "Sign-in didn't finish.", "--account", "ana@contoso.example"], PLAIN_TEXT);
    const want = `${SIGN_IN_PLAIN} ${SIGN_IN_ACCOUNT}\n\nMicrosoft said: Sign-in failed (fake).\n`;
    if (run.status !== 0 || run.stdout !== want) failures.push(`self-test: setup-check.mjs ms-stop sign-in --account gave exit ${run.status} and ${JSON.stringify(run.stdout)}, expected ${JSON.stringify(want)}`);
    const bare = msStopRun(["register", "no-id", "--account"], NOT_PLACED);
    if (bare.status !== 2) failures.push(`self-test: setup-check.mjs ms-stop register no-id --account (no account after it) gave exit ${bare.status}, expected 2`);
  }
  // account-tail connect [<account>]: the connector stop's sentence and exit 0; an unknown step, or none, exits 2 with nothing a stop could show.
  const tailRun = (...args) => spawnSync(process.execPath, [CHECK, "account-tail", ...args], { encoding: "utf8" });
  for (const [args, want] of [[["connect", "ana@contoso.example"], CONNECT_NAMED("ana@contoso.example")], [["connect", ""], CONNECT_UNNAMED], [["connect"], CONNECT_UNNAMED]]) {
    const run = tailRun(...args);
    if (run.status !== 0 || run.stdout !== `${want}\n`) failures.push(`self-test: setup-check.mjs account-tail ${args.join(" ")} gave exit ${run.status} and ${JSON.stringify(run.stdout)}`);
  }
  for (const args of [["upload", "ana@contoso.example"], []]) {
    const run = tailRun(...args);
    if (run.status !== 2 || run.stdout.includes("Setup used")) failures.push(`self-test: setup-check.mjs account-tail ${args.join(" ") || "(no step)"} gave exit ${run.status} and ${JSON.stringify(run.stdout)}, expected exit 2`);
  }
  return failures;
}
