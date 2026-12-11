// The installer lint's proof of the re-run words (spec #305, ticket #311), run by tests/lint/installer.mjs in the gate. The setup Module
// (scripts/install/setup-check.mjs) holds one table, RERUN_TABLE: for each platform and entry the phrase that tells a Manager how to run
// setup again (rerunWords) and the words that tell them to get the newest Mordecai (newestWords, which fill npmStop's {newest}). No shell
// reads it yet; these fixtures hold every phrase character for character, then the commands run as child processes. The Module half of
// the re-run rule is here too: outside the table, the Module names no way in.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NPM_ERRORS, newestWords, npmStop, npmStopText, RERUN_TABLE, rerunWords } from "../../scripts/install/setup-check.mjs";
import { NPM_SAMPLES, npmErrorText } from "../installer/npm-samples.mjs";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MODULE = "scripts/install/setup-check.mjs";
const CHECK = path.join(APP, MODULE);

// The pattern of the re-run rule (#312 and #314 hold the shells' half with the same one): a way-in name followed by "again".
export const WAY_IN = /double-click(ing)?\b[^.\n]{0,80}\bagain/i;
// The Mac shells' half of the rule (#314; #312 and #313 hold the Windows shells'): in these files no code line names a way in or says
// "run setup again" outside the Mac installer's copy of the phrases (between RERUN_COPY_BEGIN and RERUN_COPY_END). A stop takes the phrase
// from the Module (rerun-words) or, before Node.js is known to work, from the copy.
export const MAC_SHELLS = ["scripts/install/install-mac.sh", "scripts/install/get-mordecai.sh", "scripts/install/uninstall-mac.sh", "scripts/install/check-update-mac.sh", "Install-Mordecai.command"];
export const MAC_RUN_AGAIN = /run (setup|it) again/i;
export const RERUN_COPY_BEGIN = "# rerun-copy-begin";
export const RERUN_COPY_END = "# rerun-copy-end";
// The Mac sentences that may name a way in and are start-over words: none today (the start-over stops say "Run the Terminal line in INSTALL.md
// (The quickest way) again", which names no double-click). Each entry would be [sentence, why].
export const ALLOWED_MAC_WAY_IN = [];
// The sentences of the Module that name a way in outside the table, each with why. Start-over sentences go here (delete the folder,
// download the newest Get-Mordecai, run the Terminal line from the guide). "Run setup again" in a cause sentence needs no entry: the
// pattern is about the double-click.
export const ALLOWED_WAY_IN = [];

// The table sits between these two markers in the Module.
const BEGIN = "// rerun-table-begin";
const END = "// rerun-table-end";

/**
 * The problems of the Module half of the re-run rule in `text` (the Module's source): each place outside the table that names a way in
 * (WAY_IN), as "<file>:<line>: <the line>", unless a line holds a sentence of `allowed`. A missing marker is a problem too.
 */
export function wayInProblems(text, allowed = ALLOWED_WAY_IN, rel = MODULE) {
  const lines = text.split(/\r?\n/);
  const begin = lines.findIndex((line) => line.startsWith(BEGIN));
  const end = lines.findIndex((line) => line.startsWith(END));
  if (begin < 0 || end < begin) return [`${rel}: the re-run table's markers (${BEGIN}, ${END}) are missing or out of order`];
  const found = [];
  lines.forEach((line, at) => {
    if (at >= begin && at <= end) return;
    if (WAY_IN.test(line) && !allowed.some(([sentence]) => line.includes(sentence))) {
      found.push(`${rel}:${at + 1}: names a way in outside the re-run table (${line.trim().slice(0, 100)}): the shell's tail takes the entry's phrase from rerunWords (#311)`);
    }
  });
  return found;
}

/**
 * The problems of the Mac shells' half of the re-run rule in one file's text: each code line (not a comment) outside the copy markers that
 * names a way in (WAY_IN) or says "run setup/it again" (MAC_RUN_AGAIN), as "<file>:<line>: <the line>", unless it holds an allowed sentence.
 */
export function macWayInProblems(rel, text, allowed = ALLOWED_MAC_WAY_IN) {
  const lines = text.split(/\r?\n/);
  const begin = lines.findIndex((line) => line.startsWith(RERUN_COPY_BEGIN));
  const end = lines.findIndex((line) => line.startsWith(RERUN_COPY_END));
  const found = [];
  lines.forEach((line, at) => {
    if (/^\s*#/.test(line) || (begin >= 0 && at >= begin && at <= end)) return;
    if ((WAY_IN.test(line) || MAC_RUN_AGAIN.test(line)) && !allowed.some(([sentence]) => line.includes(sentence))) {
      found.push(`${rel}:${at + 1}: names a way in outside the re-run table and the Mac installer's copy (${line.trim().slice(0, 100)}): the stop's tail takes the entry's phrase from rerun_words, a pause's from rerun_copy (#314)`);
    }
  });
  return found;
}

/** The text between the copy's markers, markers included ("" when they are missing or out of order). */
export function macCopyBlock(text) {
  const lines = text.split(/\r?\n/);
  const begin = lines.findIndex((line) => line.startsWith(RERUN_COPY_BEGIN));
  const end = lines.findIndex((line) => line.startsWith(RERUN_COPY_END));
  return begin < 0 || end < begin ? "" : lines.slice(begin, end + 1).join("\n");
}

/** Runs bash on a script with the given environment (and the PATH); { status, stdout }. */
function bashRun(script, env) {
  const run = spawnSync("bash", ["-c", script], { encoding: "utf8", env: { PATH: process.env.PATH, ...env } });
  return { status: run.status, stdout: run.stdout };
}

/**
 * The problems of the Mac installer's copy of the phrases (its rerun_copy function, between the markers): run under bash, for each entry and
 * folder, it prints what the Module's rerunWords does, and rerun_first the same with its first letter a capital.
 */
export function macCopyProblems(text) {
  const block = macCopyBlock(text);
  if (!block) return [`scripts/install/install-mac.sh: the copy's markers (${RERUN_COPY_BEGIN}, ${RERUN_COPY_END}) are missing or out of order`];
  const problems = [];
  const entries = ["", "terminal-line", "update-icon", " UPDATE-ICON\t", "Terminal-Line ", "get-mordecai", "get-mordecai-update", "bogus"];
  const folders = ["/Users/example/Mordecai", "/Users/a$&b/Mor`d", '/Users/Zoë "N"/Mordecai'];
  for (const entry of entries) {
    for (const folder of folders) {
      const want = rerunWords("mac", entry, folder);
      const env = { APP_DIR: folder, MORDECAI_ENTRY: entry };
      const copy = bashRun(`set -u\n${block}\nprintf "%s" "$(rerun_copy)"`, env);
      if (copy.status !== 0 || copy.stdout !== want) problems.push(`scripts/install/install-mac.sh: rerun_copy for ${JSON.stringify(entry)} in ${JSON.stringify(folder)} printed ${JSON.stringify(copy.stdout)}, the Module's rerunWords says ${JSON.stringify(want)}`);
      const first = bashRun(`set -u\n${block}\nprintf "%s" "$(rerun_first)"`, env);
      const wantFirst = want[0].toUpperCase() + want.slice(1);
      if (first.status !== 0 || first.stdout !== wantFirst) problems.push(`scripts/install/install-mac.sh: rerun_first for ${JSON.stringify(entry)} printed ${JSON.stringify(first.stdout)}, expected ${JSON.stringify(wantFirst)}`);
    }
  }
  // MORDECAI_ENTRY unset (set -u) is the default words, not an error.
  const unset = bashRun(`set -u\nunset MORDECAI_ENTRY\n${block}\nprintf "%s" "$(rerun_copy)"`, { APP_DIR: "/x" });
  if (unset.stdout !== "double-click Install-Mordecai again") problems.push(`scripts/install/install-mac.sh: rerun_copy with MORDECAI_ENTRY unset printed ${JSON.stringify(unset.stdout)}, not today's words`);
  return problems;
}

/**
 * The problems of how the Mac installer uses the phrases: stop() takes its tail from rerun_words (no tail when it has a second word),
 * rerun_words asks the Module (rerun-words mac <entry> <app folder>) before the copy, and the npm stop is given the entry.
 */
export function macStopProblems(text) {
  const problems = [];
  const code = text.split(/\r?\n/).filter((line) => !/^\s*#/.test(line)).join("\n");
  if (!/^\s*node "\$SETUP_CHECK" rerun-words mac "\$\{MORDECAI_ENTRY:-\}" "\$APP_DIR" 2>\/dev\/null \|\| rerun_copy\s*$/m.test(code)) {
    problems.push('scripts/install/install-mac.sh: rerun_words doesn\'t run node "$SETUP_CHECK" rerun-words mac "${MORDECAI_ENTRY:-}" "$APP_DIR" with the copy as its fallback');
  }
  if (!/AGAIN=" You can fix the problem and \$\(rerun_words\): it picks up where it stopped\."/.test(code)) {
    problems.push("scripts/install/install-mac.sh: stop() doesn't end with ' You can fix the problem and $(rerun_words): it picks up where it stopped.'");
  }
  if (!/npm-stop mac "\$kind" "\$TOOLS" "\$CLI_PACKAGE" "\$folder" "\$\{MORDECAI_ENTRY:-\}"/.test(code)) {
    problems.push('scripts/install/install-mac.sh: the npm stop isn\'t given the entry (npm-stop mac <kind> <setup folder> <spec> <folder> "${MORDECAI_ENTRY:-}"), so its newest words can\'t come from the entry\'s row');
  }
  return problems;
}

/** The text of the getter's entry block (between its markers), "" when missing. */
export function getterEntryBlock(text) {
  const lines = text.split(/\r?\n/);
  const begin = lines.findIndex((line) => line.startsWith("# entry-begin"));
  const end = lines.findIndex((line) => line.startsWith("# entry-end"));
  return begin < 0 || end < begin ? "" : lines.slice(begin, end + 1).join("\n");
}

/** What MORDECAI_ENTRY holds after the getter's block runs with these variables set (null for unset) and the marker as given (null for unset). */
export function getterEntry(text, vars, marker = null) {
  const block = getterEntryBlock(text);
  const set = Object.entries(vars).filter(([, v]) => v !== null).map(([k, v]) => `export ${k}=${JSON.stringify(v)}`).join("\n");
  const preset = marker === null ? "" : `export MORDECAI_ENTRY=${JSON.stringify(marker)}`;
  const run = bashRun(`set -euo pipefail\n${set}\n${preset}\n${block}\nprintf "%s" "\${MORDECAI_ENTRY-unset}"`, {});
  return run.status === 0 ? run.stdout : `(failed ${run.status})`;
}

/** The problems of the Mac getter: the entry block, and that it passes the marker to the installer. */
export function macGetterProblems(text) {
  if (!getterEntryBlock(text)) return ["scripts/install/get-mordecai.sh: the entry block's markers (# entry-begin, # entry-end) are missing or out of order"];
  const problems = [];
  const all = { MORDECAI_DIR: "/Users/example/Mordecai", MORDECAI_SETUP_DIR: "/Users/example/.mordecai-setup", MORDECAI_REPO: "owner/name" };
  const cases = [
    ["nothing set: the Terminal line", {}, null, "terminal-line"],
    ["all three set (the Update icon's exports)", all, null, "update-icon"],
    ["only MORDECAI_DIR set", { MORDECAI_DIR: all.MORDECAI_DIR }, null, "terminal-line"],
    ["MORDECAI_DIR and MORDECAI_SETUP_DIR set, no repository", { MORDECAI_DIR: all.MORDECAI_DIR, MORDECAI_SETUP_DIR: all.MORDECAI_SETUP_DIR }, null, "terminal-line"],
    ["all three set and a marker already set", all, "terminal-line", "terminal-line"],
    ["a marker already set with nothing else", {}, "update-icon", "update-icon"],
    ["an empty marker stays as it was", all, "", ""],
  ];
  for (const [what, vars, marker, want] of cases) {
    const got = getterEntry(text, vars, marker);
    if (got !== want) problems.push(`scripts/install/get-mordecai.sh: ${what}: MORDECAI_ENTRY is ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
  }
  if (!/MORDECAI_ENTRY="\$MORDECAI_ENTRY"[^\n]*bash "\$DEST\/scripts\/install\/install-mac\.sh"/.test(text)) {
    problems.push("scripts/install/get-mordecai.sh: the last line doesn't pass MORDECAI_ENTRY to install-mac.sh");
  }
  return problems;
}

/** The failures of the re-run table, its functions and commands, and of the Module half of the rule (`rerunFailures.fixtures` counts the fixtures). */
export function rerunFailures() {
  const failures = [];
  let fixtures = 0;
  const same = (what, got, want) => {
    fixtures += 1;
    if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`self-test: ${what}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
  };
  const WIN = 'C:\\Users\\example\\Mordecai';
  const MAC = "/Users/example/Mordecai";
  const GET_NEWEST = "Download the newest Get-Mordecai.cmd and run it again";
  const LINE_NEWEST = "Run the Terminal line in INSTALL.md (The quickest way) again to get the newest Mordecai";

  // The five phrases and the default, exact, for a made-up folder.
  const PHRASES = [
    ["windows", "", WIN, "double-click Install-Mordecai again"],
    ["mac", "", MAC, "double-click Install-Mordecai again"],
    ["windows", "get-mordecai", WIN, `double-click Get-Mordecai again, or Install-Mordecai in your Mordecai folder ("${WIN}")`],
    ["windows", "get-mordecai-update", WIN, `double-click Get-Mordecai (or Update Mordecai) again, or Install-Mordecai in your Mordecai folder ("${WIN}")`],
    ["mac", "terminal-line", MAC, `paste the Terminal line again, or double-click Install-Mordecai in your Mordecai folder ("${MAC}")`],
    ["mac", "update-icon", MAC, `double-click Update Mordecai again, or Install-Mordecai in your Mordecai folder ("${MAC}")`],
  ];
  for (const [platform, entry, folder, want] of PHRASES) same(`rerunWords(${platform}, ${JSON.stringify(entry)})`, rerunWords(platform, entry, folder), want);

  // An entry that is empty, unknown or the other platform's gives the default and no folder; case and the ends are not read.
  same("rerunWords: entry empty", rerunWords("windows", "", WIN), "double-click Install-Mordecai again");
  same("rerunWords: entry bogus", rerunWords("windows", "bogus", WIN), "double-click Install-Mordecai again");
  same("rerunWords: GET-MORDECAI with a trailing space, Windows", rerunWords("windows", "GET-MORDECAI ", WIN), PHRASES[2][3]);
  same("rerunWords: terminal-line on Windows", rerunWords("windows", "terminal-line", WIN), "double-click Install-Mordecai again");
  same("rerunWords: get-mordecai on the Mac", rerunWords("mac", "get-mordecai", MAC), "double-click Install-Mordecai again");
  same("rerunWords: no entry at all", rerunWords("mac", undefined, MAC), "double-click Install-Mordecai again");
  same("rerunWords: an unknown platform is refused", (() => { try { return rerunWords("linux", "", ""); } catch { return "refused"; } })(), "refused");

  // The folder appears once, in double quotes, as given (a path with $ and quotes is not read as a pattern).
  for (const folder of [WIN, MAC, "/Users/a$&b/Mor`d", 'C:\\Users\\Zo\u00eb "N"\\Mordecai']) {
    for (const [platform, entry] of [["windows", "get-mordecai"], ["windows", "get-mordecai-update"], ["mac", "terminal-line"], ["mac", "update-icon"]]) {
      const words = rerunWords(platform, entry, folder);
      same(`the folder once, in double quotes, as given (${platform} ${entry} ${folder})`, [words.split(folder).length - 1, words.includes(`("${folder}")`)], [1, true]);
    }
  }
  same("the default names no folder", rerunWords("windows", "", WIN).includes("Mordecai folder"), false);

  // The table is data: every phrase can be read, and every row has both.
  same("the table holds two platforms", Object.keys(RERUN_TABLE), ["windows", "mac"]);
  same("the Windows entries", Object.keys(RERUN_TABLE.windows.entries), ["get-mordecai", "get-mordecai-update"]);
  same("the Mac entries", Object.keys(RERUN_TABLE.mac.entries), ["terminal-line", "update-icon"]);
  for (const [platform, { default: fallback, entries }] of Object.entries(RERUN_TABLE)) {
    for (const [name, row] of [["default", fallback], ...Object.entries(entries)]) {
      same(`the ${platform} ${name} row holds both phrases`, [typeof row.rerun, typeof row.newest, row.rerun !== "" && row.newest !== ""], ["string", "string", true]);
    }
  }
  same("the table is frozen", [Object.isFrozen(RERUN_TABLE), Object.isFrozen(RERUN_TABLE.mac.entries), Object.isFrozen(RERUN_TABLE.mac.entries["update-icon"])], [true, true, true]);

  // The newest rows, exact: the default is today's words for each platform, byte for byte.
  const NEWEST = [
    ["windows", "", GET_NEWEST],
    ["mac", "", LINE_NEWEST],
    ["windows", "get-mordecai", GET_NEWEST],
    ["windows", "get-mordecai-update", GET_NEWEST],
    ["mac", "terminal-line", LINE_NEWEST],
    ["mac", "update-icon", "Run the Terminal line in INSTALL.md (The quickest way) to get the newest Mordecai"],
  ];
  for (const [platform, entry, want] of NEWEST) same(`newestWords(${platform}, ${JSON.stringify(entry)})`, newestWords(platform, entry), want);
  same("newestWords: unknown entry, Windows", newestWords("windows", "bogus"), GET_NEWEST);
  same("newestWords: other platform's entry, Windows", newestWords("windows", "update-icon"), GET_NEWEST);
  same("newestWords: other platform's entry, Mac", newestWords("mac", "get-mordecai-update"), LINE_NEWEST);
  same("newestWords: case and ends", newestWords("mac", " UPDATE-ICON\t"), NEWEST[5][2]);

  // npmStop: {newest} comes from the row of the route's platform and the entry; with no entry the words are #329's.
  const held = (route, entry) => npmStop(route, "tool", { spec: "x@1.0.0", errors: npmErrorText(NPM_SAMPLES.E404), ask: () => "https://npm.fabrikam.example/feed/", entry, reading: { kind: "none", address: "", leaveOut: [] } });
  const WINDOW = { ps: "the black window", node: "this window", mac: "the Terminal window" };
  const stopWords = (route, newest) => `${newest}, or show your IT admin the lines starting with "npm error" in ${WINDOW[route]}.`;
  for (const route of ["ps", "node", "mac"]) {
    same(`npmStop ${route}: no entry gives today's words`, held(route, undefined)[1], stopWords(route, route === "mac" ? LINE_NEWEST : GET_NEWEST));
    for (const [platform, entry, want] of NEWEST.slice(2)) {
      if ((platform === "mac") === (route === "mac")) same(`npmStop ${route} with ${entry}: the row's words`, held(route, entry)[1], stopWords(route, want));
      else same(`npmStop ${route} with the other platform's ${entry}: the default`, held(route, entry)[1], stopWords(route, route === "mac" ? LINE_NEWEST : GET_NEWEST));
    }
  }

  // The commands, run as processes.
  const run = (args, env = {}) => spawnSync(process.execPath, [CHECK, ...args], { encoding: "utf8", env: { ...process.env, ...env } });
  for (const [args, want] of [
    [["rerun-words", "mac", "terminal-line", MAC], PHRASES[4][3]],
    [["rerun-words", "mac", "bogus", MAC], "double-click Install-Mordecai again"],
    [["rerun-words", "mac", "", MAC], "double-click Install-Mordecai again"],
    [["rerun-words", "windows", "get-mordecai-update", WIN], PHRASES[3][3]],
    [["rerun-words", "windows", "Get-Mordecai ", WIN], PHRASES[2][3]],
    [["rerun-words", "windows", "update-icon", WIN], "double-click Install-Mordecai again"],
  ]) {
    const result = run(args);
    same(`setup-check.mjs ${args.join(" ")}`, [result.status, result.stdout], [0, `${want}\n`]);
  }
  same("rerun-words: another platform is usage", run(["rerun-words", "linux", "", ""]).status, 2);
  same("rerun-words: a missing folder is usage", run(["rerun-words", "mac", "update-icon"]).status, 2);

  // npm-stop as a process, with an entry (last), prints what npmStop gives, joined as the route joins it (npmStopText).
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-rerun-"));
  try {
    fs.writeFileSync(path.join(folder, NPM_ERRORS), npmErrorText(NPM_SAMPLES.E404));
    const env = { npm_config_registry: "https://npm.fabrikam.example/feed/" };
    const stopOf = (route, entry) => {
      const paragraphs = npmStop(route, "tool", { spec: "x@1.0.0", folder, errors: npmErrorText(NPM_SAMPLES.E404), ask: () => env.npm_config_registry, entry, reading: () => ({ kind: "none", address: "", leaveOut: [] }) });
      return `${npmStopText(route, paragraphs)}\n`;
    };
    for (const [route, entry] of [["ps", "get-mordecai"], ["node", "get-mordecai-update"], ["mac", "terminal-line"], ["mac", "update-icon"], ["mac", "bogus"], ["ps", ""]]) {
      const result = run(["npm-stop", route, "tool", folder, "x@1.0.0", "", entry], env);
      same(`npm-stop ${route} as a process with entry ${JSON.stringify(entry)}`, [result.status, result.stdout], [0, stopOf(route, entry)]);
    }
    const bare = run(["npm-stop", "mac", "tool", folder, "x@1.0.0"], env);
    same("npm-stop without an entry: today's words", [bare.status, bare.stdout], [0, stopOf("mac", undefined)]);
    same("npm-stop mac update-icon reads the row without 'again'", run(["npm-stop", "mac", "tool", folder, "x@1.0.0", "", "update-icon"], env).stdout.includes("(The quickest way) to get the newest Mordecai, or show"), true);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }

  // The Module half of the re-run rule: each fixture is a Module's text; the repository's own is checked last.
  const MODULE_TEXT = fs.readFileSync(CHECK, "utf8");
  same("the way-in rule is green on the Module", wayInProblems(MODULE_TEXT), []);
  same("the way-in rule: a planted way-in sentence outside the table", wayInProblems(`${MODULE_TEXT}\nconst X = "Close the window, then double-click Install-Mordecai again.";\n`).length, 1);
  same("the way-in rule: 'then double-click again'", wayInProblems(`${MODULE_TEXT}\nconst X = "Fix it, then double-click again.";\n`).length, 1);
  same("the way-in rule: 'double-click Install-Mordecai (or Get-Mordecai) again'", wayInProblems(`${MODULE_TEXT}\nconst X = "double-click Install-Mordecai (or Get-Mordecai) again";\n`).length, 1);
  same("the way-in rule: a sentence end between the click and 'again' is not a way in", wayInProblems(`${MODULE_TEXT}\nconst X = "Double-click it. Then try again.";\n`).length, 0);
  same("the way-in rule: DOUBLE-CLICKING with 'again' in the same sentence", wayInProblems(`${MODULE_TEXT}\nconst X = "DOUBLE-CLICKING it did nothing; try again";\n`).length, 1);
  same("the way-in rule: 'Run setup again' in a cause sentence is allowed", wayInProblems(`${MODULE_TEXT}\nconst X = "Windows refused it, so run setup again.";\n`), []);
  same("the way-in rule: a phrase inside the table is allowed", wayInProblems(MODULE_TEXT.replace(BEGIN, `${BEGIN}\n// double-click Install-Mordecai again`)), []);
  same(
    "the way-in rule: a start-over sentence on the allow-list is allowed",
    wayInProblems(`${MODULE_TEXT}\nconst X = "Delete the folder, then double-click Get-Mordecai again.";\n`, [["then double-click Get-Mordecai again", "a start-over sentence"]]),
    [],
  );
  same("the way-in rule: the markers are needed", wayInProblems("const X = 1;\n").length, 1);

  // The Mac shells' half of the rule (#314): each fixture is a shell's text; the repository's own files are checked last.
  const macPlant = (line) => macWayInProblems("x.sh", `echo ok\n${line}\n`).length;
  same("the Mac rule: today's stop tail", macPlant('  AGAIN=" You can fix the problem and double-click Install-Mordecai again: it picks up where it stopped."'), 1);
  same("the Mac rule: today's pause", macPlant('When it finishes, double-click Install-Mordecai again."'), 1);
  same("the Mac rule: 'then double-click again'", macPlant('stop "Fix it, then double-click again."'), 1);
  same("the Mac rule: 'double-click Install-Mordecai (or Get-Mordecai) again'", macPlant('stop "double-click Install-Mordecai (or Get-Mordecai) again"'), 1);
  same("the Mac rule: 'run setup again'", macPlant('stop "Windows refused it, so run setup again."'), 1);
  same("the Mac rule: 'run it again'", macPlant('stop "Fix it and run it again."'), 1);
  same("the Mac rule: a comment is not a sentence", macPlant("# double-click Install-Mordecai again"), 0);
  same("the Mac rule: the stop with a phrase variable", macPlant('stop "Close it, then $(rerun_copy)."'), 0);
  same("the Mac rule: a start-over sentence names no double-click", macPlant('stop "Run the Terminal line in INSTALL.md (The quickest way) again to get the newest Mordecai." fresh'), 0);
  same(
    "the Mac rule: a start-over sentence on the allow-list is allowed",
    macWayInProblems("x.sh", 'stop "Delete the folder, then double-click Get-Mordecai again."\n', [["then double-click Get-Mordecai again", "a start-over sentence"]]),
    [],
  );
  same("the Mac rule: the copy's lines are exempt", macWayInProblems("x.sh", `${RERUN_COPY_BEGIN}\nprintf "double-click Install-Mordecai again"\n${RERUN_COPY_END}\n`), []);
  same("the Mac rule: a line after the copy is not", macWayInProblems("x.sh", `${RERUN_COPY_BEGIN}\n:\n${RERUN_COPY_END}\nprintf "double-click Install-Mordecai again"\n`).length, 1);
  const MAC_INSTALLER_TEXT = fs.readFileSync(path.join(APP, "scripts/install/install-mac.sh"), "utf8");
  const GETTER_TEXT = fs.readFileSync(path.join(APP, "scripts/install/get-mordecai.sh"), "utf8");
  // The copy: red when it drifts from the Module's table, green on the repository's.
  same("the Mac copy is the Module's phrases for every entry and folder", macCopyProblems(MAC_INSTALLER_TEXT), []);
  same("the Mac copy: a changed update-icon phrase is caught", macCopyProblems(MAC_INSTALLER_TEXT.replace("double-click Update Mordecai again, or Install-Mordecai", "double-click Update Mordecai, or Install-Mordecai")).length > 0, true);
  same("the Mac copy: a dropped terminal-line arm is caught", macCopyProblems(MAC_INSTALLER_TEXT.replace(/^\s*terminal-line\).*$/m, "")).length > 0, true);
  same("the Mac copy: today's one-phrase copy is caught", macCopyProblems(`${RERUN_COPY_BEGIN}\nrerun_copy() { printf "double-click Install-Mordecai again"; }\nrerun_first() { printf "Double-click Install-Mordecai again"; }\n${RERUN_COPY_END}\n`).length > 0, true);
  same("the Mac copy: missing markers are a problem", macCopyProblems("echo hi\n").length, 1);
  same("the Mac copy's block holds both functions", [macCopyBlock(MAC_INSTALLER_TEXT).includes("rerun_copy()"), macCopyBlock(MAC_INSTALLER_TEXT).includes("rerun_first()")], [true, true]);
  // The stop and the npm stop.
  same("the Mac installer's stop, rerun_words and npm stop are as the rule needs", macStopProblems(MAC_INSTALLER_TEXT), []);
  same("the Mac stop: today's tail is caught", macStopProblems(MAC_INSTALLER_TEXT.replace("fix the problem and $(rerun_words)", "fix the problem and double-click Install-Mordecai again")).length, 1);
  same("the Mac stop: a rerun_words that skips the Module is caught", macStopProblems(MAC_INSTALLER_TEXT.replace('rerun-words mac "${MORDECAI_ENTRY:-}"', "rerun-words mac terminal-line")).length, 1);
  same("the Mac stop: an npm stop with no entry is caught", macStopProblems(MAC_INSTALLER_TEXT.replace(' "${MORDECAI_ENTRY:-}" 2>/dev/null)', ' 2>/dev/null)')).length, 1);
  // The getter.
  same("the Mac getter infers the entry and passes it on", macGetterProblems(GETTER_TEXT), []);
  same("the Mac getter: an inference from MORDECAI_DIR alone is caught", macGetterProblems(GETTER_TEXT.replace(/ && \[ -n "\$\{MORDECAI_SETUP_DIR:-\}" \] && \[ -n "\$\{MORDECAI_REPO:-\}" \]/, "")).length > 0, true);
  same("the Mac getter: no marker at all is caught", macGetterProblems(GETTER_TEXT.replace(/^\s*MORDECAI_ENTRY=.*$/gm, ":")).length > 0, true);
  same("the Mac getter: an installer call without the marker is caught", macGetterProblems(GETTER_TEXT.replace('MORDECAI_ENTRY="$MORDECAI_ENTRY" ', "")).length, 1);
  same("the Mac getter: a marker the caller set, overwritten, is caught", macGetterProblems(GETTER_TEXT.replace('[ -n "${MORDECAI_ENTRY+x}" ] || ', "")).length > 0, true);
  // The ban on every Mac shell file of the repository.
  for (const rel of MAC_SHELLS) {
    const file = path.join(APP, rel);
    same(`the Mac rule is green on ${rel}`, fs.existsSync(file) ? macWayInProblems(rel, fs.readFileSync(file, "utf8")) : [`missing: ${rel}`], []);
  }
  // The frozen name: both Mac files name MORDECAI_ENTRY in code, and the decision record lists it.
  for (const rel of ["scripts/install/get-mordecai.sh", "scripts/install/install-mac.sh"]) {
    const code = fs.readFileSync(path.join(APP, rel), "utf8").split(/\r?\n/).filter((l) => !/^\s*#/.test(l)).join("\n");
    same(`${rel} names MORDECAI_ENTRY`, /(?<![A-Za-z0-9_])MORDECAI_ENTRY(?![A-Za-z0-9_])/.test(code), true);
  }
  const adr = fs.readdirSync(path.join(APP, "docs/adr")).find((f) => f.startsWith("0016"));
  same("ADR 0016 lists MORDECAI_ENTRY", /MORDECAI_ENTRY/.test(fs.readFileSync(path.join(APP, "docs/adr", adr), "utf8")), true);

  rerunFailures.fixtures = fixtures;
  return failures;
}
