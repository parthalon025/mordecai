// The installer lint's proof of the re-run words (spec #305, tickets #311 to #314), run by tests/lint/installer.mjs in the gate. The setup
// Module (scripts/install/setup-check.mjs) holds one table, RERUN_TABLE: for each platform and entry the phrase that tells a Manager how
// to run setup again (rerunWords) and the words that tell them to get the newest Mordecai (newestWords, which fill npmStop's {newest}).
// Each function here holds one half of the rule: rerunFailures the Module's (the table, its functions and commands, and that outside the
// table the Module names no way in), rerunMacFailures the Mac shells' half, rerunShellFailures the Windows shells' half. The shells'
// copies of the phrases are held to the table character for character; one scanner (rerunBanProblems) bans a way in or "run setup
// again" outside the table in every shell.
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

// The pattern of the re-run rule (the shells' half holds it with the same one): a way-in name followed by "again".
export const WAY_IN = /double-click(ing)?\b[^.\n]{0,80}\bagain/i;
// "run setup again" and "run it again" in code: a sentence that sends the Manager to setup without naming the way they came in.
export const RUN_AGAIN = /run (setup|it) again/i;
// The Mac shells' half of the rule (#314; #312 and #313 hold the Windows shells'): in these files no code line names a way in or says
// "run setup again" outside the Mac installer's copy of the phrases (between RERUN_COPY_BEGIN and RERUN_COPY_END). A stop takes the phrase
// from the Module (rerun-words) or, before Node.js is known to work, from the copy.
export const MAC_SHELLS = ["scripts/install/install-mac.sh", "scripts/install/get-mordecai.sh", "scripts/install/uninstall-mac.sh", "scripts/install/check-update-mac.sh", "Install-Mordecai.command"];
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

/** The first [begin, end] (0-based, markers included) where a line satisfies isBegin and a later one isEnd, or null when a marker is missing or out of order. */
function markedRange(lines, isBegin, isEnd) {
  const begin = lines.findIndex(isBegin);
  const end = lines.findIndex(isEnd);
  return begin < 0 || end < begin ? null : [begin, end];
}

/**
 * The problems of the Module half of the re-run rule in `text` (the Module's source): each place outside the table that names a way in
 * (WAY_IN), as "<file>:<line>: <the line>", unless a line holds a sentence of `allowed`. A missing marker is a problem too.
 */
export function wayInProblems(text, allowed = ALLOWED_WAY_IN, rel = MODULE) {
  const lines = text.split(/\r?\n/);
  const range = markedRange(lines, (line) => line.startsWith(BEGIN), (line) => line.startsWith(END));
  if (!range) return [`${rel}: the re-run table's markers (${BEGIN}, ${END}) are missing or out of order`];
  const [begin, end] = range;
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
 * The problems of the shells' half of the re-run rule, for one file: each code line of `code` ([{ line, n }]: a comment is not a sentence
 * a Manager reads) outside `region` (the [first, last] line numbers of the file's own copy of the phrases, or null) that names a way in
 * (WAY_IN) or says "run setup/it again" (RUN_AGAIN), unless it holds a sentence of `allowed` ([sentence, why] pairs). A sentence broken
 * over two lines (an echo and the next) counts. `advice` finishes each message, as "<file>:<line>: <the line>".
 */
export function rerunBanProblems(rel, code, { region = null, allowed = [], advice }) {
  const found = [];
  const says = (words) => WAY_IN.test(words) || RUN_AGAIN.test(words);
  code.forEach(({ line, n }, at) => {
    if (region && n >= region[0] && n <= region[1]) return;
    const next = at + 1 < code.length && code[at + 1].n === n + 1 ? code[at + 1].line.trim() : "";
    const joined = line.trim() && next ? `${line} ${next}` : line;
    // A line is reported when it says it alone, or when it starts a sentence the next line finishes (and that line doesn't say it alone).
    if (!(says(line) || (says(joined) && !says(next)))) return;
    if (allowed.some(([sentence]) => joined.includes(sentence))) return;
    found.push(`${rel}:${n}: says how to run setup again outside the re-run table (${line.trim().slice(0, 100)}): ${advice}`);
  });
  return found;
}

/** The Mac shells' half for one file's text: code lines are the lines that are not comments; the copy is between RERUN_COPY_BEGIN and RERUN_COPY_END. */
export function macWayInProblems(rel, text, allowed = ALLOWED_MAC_WAY_IN) {
  const lines = text.split(/\r?\n/);
  const range = markedRange(lines, (line) => line.startsWith(RERUN_COPY_BEGIN), (line) => line.startsWith(RERUN_COPY_END));
  const code = lines.map((line, at) => ({ line, n: at + 1 })).filter(({ line }) => !/^\s*#/.test(line));
  return rerunBanProblems(rel, code, { region: range ? [range[0] + 1, range[1] + 1] : null, allowed, advice: "a stop's tail takes the entry's phrase from rerun_words, a pause's from rerun_copy (#314)" });
}

/** The text between the copy's markers, markers included ("" when they are missing or out of order). */
export function macCopyBlock(text) {
  const lines = text.split(/\r?\n/);
  const range = markedRange(lines, (line) => line.startsWith(RERUN_COPY_BEGIN), (line) => line.startsWith(RERUN_COPY_END));
  return range ? lines.slice(range[0], range[1] + 1).join("\n") : "";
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
  // The home folder is never shown (spec #361): a folder under HOME is written with a literal ~, one that only starts like it is not.
  for (const [home, folder, shown] of [["/Users/example", "/Users/example/Mordecai", "~/Mordecai"], ["/Users/example", "/Users/example", "~"], ["/Users/exam", "/Users/example/Mordecai", "/Users/example/Mordecai"], ["/Users/example/", "/Users/example/Mordecai", "/Users/example/Mordecai"], ["", "/Users/example/Mordecai", "/Users/example/Mordecai"]]) {
    for (const entry of ["terminal-line", "update-icon", ""]) {
      const want = rerunWords("mac", entry, shown);
      const copy = bashRun(`set -u\n${block}\nprintf "%s" "$(rerun_copy)"`, { APP_DIR: folder, MORDECAI_ENTRY: entry, HOME: home });
      if (copy.status !== 0 || copy.stdout !== want) problems.push(`scripts/install/install-mac.sh: rerun_copy for ${JSON.stringify(entry)} in ${JSON.stringify(folder)} under the home folder ${JSON.stringify(home)} printed ${JSON.stringify(copy.stdout)}, expected ${JSON.stringify(want)}`);
    }
  }
  // MORDECAI_ENTRY unset (set -u) is the default words, not an error.
  const unset = bashRun(`set -u\nunset MORDECAI_ENTRY\n${block}\nprintf "%s" "$(rerun_copy)"`, { APP_DIR: "/x" });
  if (unset.stdout !== "double-click Install-Mordecai again") problems.push(`scripts/install/install-mac.sh: rerun_copy with MORDECAI_ENTRY unset printed ${JSON.stringify(unset.stdout)}, not today's words`);
  return problems;
}

/**
 * The problems of how the Mac installer uses the phrases: stop() takes its tail from rerun_words (no tail when it has a second word),
 * rerun_words asks the Module (rerun-words mac <entry> <folder as shown>) before the copy, the Git floor's stop is asked for with the
 * entry (git-floor mac <entry> <folder as shown>), and the npm stop is given the entry.
 */
export function macStopProblems(text) {
  const problems = [];
  const code = text.split(/\r?\n/).filter((line) => !/^\s*#/.test(line)).join("\n");
  if (!/^\s*node "\$SETUP_CHECK" rerun-words mac "\$\{MORDECAI_ENTRY:-\}" "\$\(shown_folder\)" 2>\/dev\/null \|\| rerun_copy\s*$/m.test(code)) {
    problems.push('scripts/install/install-mac.sh: rerun_words doesn\'t run node "$SETUP_CHECK" rerun-words mac "${MORDECAI_ENTRY:-}" "$(shown_folder)" with the copy as its fallback');
  }
  if (!/\| node "\$SETUP_CHECK" git-floor mac "\$\{MORDECAI_ENTRY:-\}" "\$\(shown_folder\)"/.test(code)) {
    problems.push('scripts/install/install-mac.sh: the Git floor\'s stop isn\'t asked for with the entry (git-floor mac "${MORDECAI_ENTRY:-}" "$(shown_folder)"), so it can\'t end with the entry\'s phrase');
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
  const range = markedRange(lines, (line) => line.startsWith("# entry-begin"), (line) => line.startsWith("# entry-end"));
  return range ? lines.slice(range[0], range[1] + 1).join("\n") : "";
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

/** The failures of the re-run table, its functions and commands, and of the Module's half of the rule (`rerunFailures.fixtures` counts the fixtures). */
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

  rerunFailures.fixtures = fixtures;
  return failures;
}

/**
 * The failures of the Mac shells' half of the rule (spec #305, ticket #314): the ban, the installer's copy of the phrases, its stops, and
 * the getter's entry, each shown red on a fixture and green on the repository's own files (`rerunMacFailures.fixtures` counts them).
 */
export function rerunMacFailures() {
  const failures = [];
  let fixtures = 0;
  const same = (what, got, want) => {
    fixtures += 1;
    if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`self-test: ${what}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
  };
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
  same("the Mac stop: a rerun_words that shows the home folder is caught", macStopProblems(MAC_INSTALLER_TEXT.replace('rerun-words mac "${MORDECAI_ENTRY:-}" "$(shown_folder)"', 'rerun-words mac "${MORDECAI_ENTRY:-}" "$APP_DIR"')).length, 1);
  same("the Mac stop: today's Git floor stop (no entry) is caught", macStopProblems(MAC_INSTALLER_TEXT.replace('git-floor mac "${MORDECAI_ENTRY:-}" "$(shown_folder)"', "git-floor")).length, 1);
  same("the Mac copy: a folder shown in full under the home folder is caught", macCopyProblems(MAC_INSTALLER_TEXT.replace('"$(shown_folder)" ;;', '"$APP_DIR" ;;')).length > 0, true);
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

  rerunMacFailures.fixtures = fixtures;
  return failures;
}

// ---- The shells' half of the re-run rule: the black-window route (spec #305, ticket #312) ----
// Get-Mordecai.cmd sets MORDECAI_ENTRY; the batch file install-windows.cmd and the Node.js script install-windows.mjs read it. No code
// line of these three files says how to run setup again outside the table (the Module's, RERUN_TABLE) and the batch file's copy of it.
// The PowerShell route's file (#313) is scanned the same way; the Mac (#314) holds its own.
export const BLACK_WINDOW_SHELLS = ["Get-Mordecai.cmd", "scripts/install/install-windows.cmd", "scripts/install/install-windows.mjs"];
export const POWERSHELL_SHELLS = ["scripts/install/install-windows.ps1"];
const PS_SCRIPT = "scripts/install/install-windows.ps1";
const BATCH = "scripts/install/install-windows.cmd";
const NODE_SCRIPT = "scripts/install/install-windows.mjs";
const GETTER = "Get-Mordecai.cmd";
// The code lines of the Windows shells that may hold one anyway, each with why (a line that holds the text; start-over sentences go here).
// None today: the Git floor's stop takes the entry's phrase from the Module (gitFloorStop), so no shell swaps words.
export const ALLOWED_SHELL_WAY_IN = [];
// The batch file's copy is marked with rem lines, the PowerShell script's function with comment lines.
const COPY_BEGIN = /^\s*(rem|#)\s+rerun-words-begin\b/i;
const COPY_END = /^\s*(rem|#)\s+rerun-words-end\b/i;

/** The lines (1-based numbers) of a Windows shell's copy of the phrases, markers included, or null when a marker is missing. */
function copyRegion(lines) {
  const range = markedRange(lines, (line) => COPY_BEGIN.test(line), (line) => COPY_END.test(line));
  return range ? [range[0] + 1, range[1] + 1] : null;
}

/**
 * Each code line of a Windows shell that says how to run setup again, outside the table's copy and the allow-list (rerunBanProblems).
 * `codeLines` is the installer lint's (a comment is not a sentence a Manager reads).
 */
export function shellWayInProblems(rel, text, codeLines, allowed = ALLOWED_SHELL_WAY_IN) {
  const region = /\.(cmd|ps1)$/i.test(rel) ? copyRegion(text.split(/\r?\n/)) : null;
  return rerunBanProblems(rel, codeLines(rel, text), { region, allowed, advice: "take the entry's phrase (rerunWords; in the batch file, %AGAIN%)" });
}

/**
 * The problems of the batch file's copy of the phrases: between `rem rerun-words-begin` and `rem rerun-words-end` it sets AGAIN to the
 * default phrase, then once for each Windows entry of the table (`if /i "%ENTRY_ANSWER%"=="<entry>" set AGAIN=...`), then
 * AGAIN_CAPITAL (the same words with a capital first letter, for a sentence that starts with them). Each phrase equals the table's
 * (the folder's variable, %APP_FOLDER%, is the table's {folder}).
 */
export function batchPhraseProblems(text, table = RERUN_TABLE.windows, rel = BATCH) {
  const lines = text.split(/\r?\n/);
  const region = copyRegion(lines);
  if (!region) return [`${rel}: the markers of the copy of the re-run phrases (rem rerun-words-begin, rem rerun-words-end) are missing or out of order`];
  const inside = lines.slice(region[0], region[1] - 1);
  const phraseOf = (words) => words.replace(/%APP_FOLDER%/g, "{folder}");
  const problems = [];
  const defaults = inside.filter((line) => /^set AGAIN=/.test(line));
  if (defaults.length !== 1) problems.push(`${rel}: the copy sets AGAIN ${defaults.length} times without a condition; it needs exactly one, the default phrase`);
  else if (phraseOf(defaults[0].slice("set AGAIN=".length)) !== table.default.rerun) problems.push(`${rel}: the batch file's default phrase ${JSON.stringify(defaults[0].slice("set AGAIN=".length))} differs from the table's ${JSON.stringify(table.default.rerun)}`);
  const entries = inside.map((line) => /^if \/i "%ENTRY_ANSWER%"=="([^"]*)" set AGAIN=(.*)$/.exec(line)).filter(Boolean);
  for (const [name, row] of Object.entries(table.entries)) {
    const hits = entries.filter((m) => m[1] === name);
    if (hits.length !== 1) problems.push(`${rel}: the copy holds ${hits.length} phrases for the entry ${name}; it needs exactly one`);
    else if (phraseOf(hits[0][2]) !== row.rerun) problems.push(`${rel}: the batch file's phrase for ${name} ${JSON.stringify(phraseOf(hits[0][2]))} differs from the table's ${JSON.stringify(row.rerun)}`);
  }
  for (const m of entries) if (!(m[1] in table.entries)) problems.push(`${rel}: the copy holds a phrase for ${m[1]}, which the table has no row for`);
  if (!inside.includes("set AGAIN_CAPITAL=D%AGAIN:~1%")) problems.push(`${rel}: the copy must end with set AGAIN_CAPITAL=D%AGAIN:~1% (the phrase with a capital first letter)`);
  return problems;
}

/**
 * The problems of the PowerShell script's copy of the phrases, Get-AgainWords: between `# rerun-words-begin` and `# rerun-words-end` it
 * sets `$words` to the default phrase, then once for each Windows entry of the table
 * (`if ($entry -eq '<entry>') { $words = "<phrase>" }`). Each phrase equals the table's (the folder, written
 * `""$AppDir""` inside a double-quoted string, is the table's {folder}). The function asks the Module (rerun-words windows) once Node.js
 * is known to work ($NodeReady), and `$NodeReady = $true` is set once, after the Node.js check and before the folder stop.
 */
export function psPhraseProblems(text, table = RERUN_TABLE.windows, rel = PS_SCRIPT) {
  const lines = text.split(/\r?\n/);
  const region = copyRegion(lines);
  if (!region) return [`${rel}: the markers of the copy of the re-run phrases (# rerun-words-begin, # rerun-words-end) are missing or out of order`];
  const inside = lines.slice(region[0], region[1] - 1);
  const phraseOf = (words) => words.replace(/""\$AppDir""/g, '"{folder}"');
  const problems = [];
  const defaults = inside.map((line) => /^\s*\$words = '([^']*)'\s*$/.exec(line)).filter(Boolean);
  if (defaults.length !== 1) problems.push(`${rel}: the copy sets the default phrase ${defaults.length} times; it needs exactly one ($words = '...')`);
  else if (defaults[0][1] !== table.default.rerun) problems.push(`${rel}: the script's default phrase ${JSON.stringify(defaults[0][1])} differs from the table's ${JSON.stringify(table.default.rerun)}`);
  const entries = inside.map((line) => /^\s*if \(\$entry -eq '([^']*)'\) \{ \$words = "(.*)" \}\s*$/.exec(line)).filter(Boolean);
  for (const [name, row] of Object.entries(table.entries)) {
    const hits = entries.filter((m) => m[1] === name);
    if (hits.length !== 1) problems.push(`${rel}: the copy holds ${hits.length} phrases for the entry ${name}; it needs exactly one`);
    else if (phraseOf(hits[0][2]) !== row.rerun) problems.push(`${rel}: the script's phrase for ${name} ${JSON.stringify(phraseOf(hits[0][2]))} differs from the table's ${JSON.stringify(row.rerun)}`);
  }
  for (const m of entries) if (!(m[1] in table.entries)) problems.push(`${rel}: the copy holds a phrase for ${m[1]}, which the table has no row for`);
  const after = lines.slice(region[1]).join("\n");
  if (!/\$NodeReady\b[^\n]*\n[^\n]*Read-SetupCheck rerun-words windows\b/.test(after)) problems.push(`${rel}: Get-AgainWords must ask the Module (Read-SetupCheck rerun-words windows) once $NodeReady`);
  const ready = lines.map((line, i) => [line, i]).filter(([line]) => /^\$NodeReady = \$true\s*$/.test(line));
  const nodeCheck = lines.findIndex((line) => /^Write-Step 'Checking for Node\.js'/.test(line));
  const folderStop = lines.findIndex((line) => /^\$FolderStop = ''/.test(line));
  if (ready.length !== 1 || nodeCheck < 0 || ready[0][1] < nodeCheck || (folderStop >= 0 && ready[0][1] > folderStop)) problems.push(`${rel}: $NodeReady = $true must be set once, after the Node.js check and before the folder stop`);
  return problems;
}

/**
 * The stops of the PowerShell script that take the entry's phrase from Get-AgainWords: the dialog's tail (Stop-Setup), the two stops that
 * end "then PHRASE." after Node.js works (setup tool in use, connector code in use), and the stops before Node.js is known to work (the
 * download page, Git, Node.js and its download), each found by a part of its sentence. A listed sentence without the call, or gone from
 * the file, is a problem. The npm stop is given the entry, so {newest} comes from the entry's row.
 */
export const PS_PHRASE_STOPS = [
  "You can fix the problem and ",
  "Close any other window that uses it, then ",
  "Close any program that has files in the Mordecai folder open, then ",
  "install it with the normal installer, then ",
  "Install Git for Windows yourself from git-scm.com",
  "Git was installed, but this window cannot find it yet",
  "was not found. Close this window and ",
  "Check your internet connection and ",
  " to download it once more.",
  "kept nothing and ran nothing",
  "Couldn't unpack Node.js into the setup folder",
  "has no built-in curl and tar",
  "Windows wouldn't run it from your user folder",
];
export function psStopProblems(text, rel = PS_SCRIPT) {
  const problems = [];
  for (const part of PS_PHRASE_STOPS) {
    const at = text.indexOf(part);
    if (at < 0) {
      problems.push(`${rel}: the stop that holds "${part.slice(0, 60)}" is gone: take it out of the list in tests/lint/installer-rerun.mjs (PS_PHRASE_STOPS) or restore it`);
      continue;
    }
    // The sentence's own line.
    const lineStart = text.lastIndexOf("\n", at) + 1;
    const lineEnd = text.indexOf("\n", at);
    const line = text.slice(lineStart, lineEnd < 0 ? undefined : lineEnd);
    if (!/\$\(Get-AgainWords\b/.test(line)) problems.push(`${rel}: the stop that holds "${part.slice(0, 60)}" doesn't carry the entry's phrase ($(Get-AgainWords))`);
  }
  if (!/\bnpm-stop ps\b[^\n]*\$env:MORDECAI_ENTRY/.test(text)) problems.push(`${rel}: its npm stop must be given the entry (npm-stop ps ... "$($env:MORDECAI_ENTRY)"), so {newest} comes from the entry's row`);
  if (!/\| & node \$SetupCheck git-floor windows "\$\(\$env:MORDECAI_ENTRY\)" \$AppDir\)/.test(text)) problems.push(`${rel}: the Git floor's stop must be asked for with the entry (git-floor windows "$($env:MORDECAI_ENTRY)" $AppDir), so the Module ends it with the entry's phrase`);
  return problems;
}

/** The batch file's by-hand stop (no winget: cmd's own start opens a real browser, so no scenario runs it) carries the phrase. */
export function byHandProblems(text, rel = BATCH) {
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((line) => /^:install_by_hand\s*$/.test(line));
  if (at < 0) return [`${rel}: the label :install_by_hand is missing`];
  const end = lines.findIndex((line, i) => i > at && /^exit \/b\b/i.test(line));
  const body = lines.slice(at, end < 0 ? undefined : end).join("\n");
  return /%AGAIN%/.test(body) ? [] : [`${rel}: the by-hand stop (:install_by_hand) doesn't carry the entry's phrase (%AGAIN%)`];
}

/** The Node.js script reads the entry: the phrase from the table for its folder, and the entry on to the npm stop. */
export function nodeScriptProblems(text, rel = NODE_SCRIPT) {
  const problems = [];
  if (!/\brerunWords\(\s*"windows",\s*env\.MORDECAI_ENTRY,\s*appDir\s*\)/.test(text)) problems.push(`${rel}: it must take the phrase from the table: rerunWords("windows", env.MORDECAI_ENTRY, appDir)`);
  if (!/\bnpmStop\("node",[^\n]*\bentry: env\.MORDECAI_ENTRY\b/.test(text)) problems.push(`${rel}: its npm stop must be given the entry (entry: env.MORDECAI_ENTRY), so {newest} comes from the entry's row`);
  if (!/\bgitFloorStop\([^\n]*\{[^\n}]*\bplatform: "windows",\s*entry: env\.MORDECAI_ENTRY\b/.test(text)) problems.push(`${rel}: its Git floor stop must be given the entry (gitFloorStop(..., { platform: "windows", entry: env.MORDECAI_ENTRY, folder: appDir })), so the Module ends it with the entry's phrase`);
  return problems;
}

/**
 * Get-Mordecai.cmd sets MORDECAI_ENTRY beside its MORDECAI_REPO and MORDECAI_BRANCH exports (so after the block of colon lines and
 * before either route is chosen), only when it isn't set: get-mordecai for a first install, get-mordecai-update otherwise. The flag that
 * tells the two apart is set once, on the line after the "Putting Mordecai" echo.
 */
export function getterEntryProblems(text, rel = GETTER) {
  const lines = text.split(/\r?\n/);
  const problems = [];
  const repo = lines.findIndex((line) => /^set "MORDECAI_REPO=%REPO%"$/.test(line));
  const branch = lines.findIndex((line) => /^set "MORDECAI_BRANCH=%BRANCH%"$/.test(line));
  const route = lines.findIndex((line) => /^if not "%PS_OK%"=="ok" goto install_without_powershell$/.test(line));
  const colons = lines.reduce((last, line, i) => (/^:+$/.test(line) ? i : last), -1);
  const sets = lines.map((line, i) => [line, i]).filter(([line]) => /^if not defined MORDECAI_ENTRY\b/.test(line));
  const both = sets.filter(([line]) => /"MORDECAI_ENTRY=get-mordecai"/.test(line) && /"MORDECAI_ENTRY=get-mordecai-update"/.test(line));
  if (both.length !== 1 || sets.length !== 1) problems.push(`${rel}: it must set MORDECAI_ENTRY once, on one line that starts "if not defined MORDECAI_ENTRY" and names get-mordecai and get-mordecai-update`);
  else {
    const [, at] = both[0];
    if (repo < 0 || branch < 0 || Math.abs(at - repo) > 2 || Math.abs(at - branch) > 2) problems.push(`${rel}:${at + 1}: the MORDECAI_ENTRY line must sit beside the MORDECAI_REPO and MORDECAI_BRANCH exports`);
    if (at < colons) problems.push(`${rel}:${at + 1}: the MORDECAI_ENTRY line must be after the block of colon lines (no byte above it moves)`);
    if (route >= 0 && at > route) problems.push(`${rel}:${at + 1}: the MORDECAI_ENTRY line must come before either route is chosen`);
    const flag = /\bif defined (\w+)\b/.exec(both[0][0])?.[1];
    const flagSets = flag ? lines.map((line, i) => [line, i]).filter(([line]) => new RegExp(`^set "${flag}=\\S+"$`).test(line)) : [];
    const putting = lines.findIndex((line) => /^echo Putting Mordecai in\b/.test(line));
    if (!flag || flagSets.length !== 1 || putting < 0 || flagSets[0][1] !== putting + 1) problems.push(`${rel}: the first-install flag must be set once, on the line after the "Putting Mordecai" echo`);
    // Also while no install has finished (no installed-version in the setup folder, the installers' test for an update): the Manager has no Update Mordecai icon yet.
    const unfinished = lines.map((line, i) => [line, i]).filter(([line]) => flag && line === `if not exist "%TOOLS%\\installed-version" set "${flag}=1"`);
    if (unfinished.length !== 1 || unfinished[0][1] > at) problems.push(`${rel}: the first-install flag must also be set, once, before the MORDECAI_ENTRY line, while the setup folder has no installed-version (if not exist "%TOOLS%\\installed-version" set "${flag || "GET_FIRST_INSTALL"}=1")`);
  }
  return problems;
}

/**
 * The failures of the shells' half for the black-window route: the real files (`read(rel)` gives a repository file's text) and the
 * fixtures that show each rule red on today's text. `codeLines` is the installer lint's. `rerunShellFailures.fixtures` counts them.
 */
export function rerunShellFailures({ codeLines, read }) {
  const failures = [];
  let fixtures = 0;
  const count = (what, problems, want) => {
    fixtures += 1;
    if (problems.length !== want) failures.push(`self-test: ${what}: expected ${want} problem(s), got ${problems.length}${problems.length ? ` (${problems.join(" | ").slice(0, 300)})` : ""}`);
  };
  const lf = (rel) => read(rel).replace(/\r\n/g, "\n");
  const getter = lf(GETTER);
  const batch = lf(BATCH);
  const node = lf(NODE_SCRIPT);
  const ps = lf(PS_SCRIPT);
  const edit = (text, from, to) => {
    if (!text.includes(from)) {
      failures.push(`self-test: a re-run fixture edits text that is no longer there: ${from.slice(0, 80)}`);
      return text;
    }
    return text.replace(from, () => to);
  };

  // The real files: every rule is green on the repository.
  for (const rel of BLACK_WINDOW_SHELLS) count(`the way-in ban on ${rel}`, shellWayInProblems(rel, lf(rel), codeLines), 0);
  count("the batch file's phrases equal the table's", batchPhraseProblems(batch), 0);
  count("the batch file's by-hand stop carries the phrase", byHandProblems(batch), 0);
  count("the Node.js script reads the entry", nodeScriptProblems(node), 0);
  count("Get-Mordecai sets the entry", getterEntryProblems(getter), 0);
  // The PowerShell route (#313): the same rules on its file.
  for (const rel of POWERSHELL_SHELLS) count(`the way-in ban on ${rel}`, shellWayInProblems(rel, lf(rel), codeLines), 0);
  count("the PowerShell script's phrases equal the table's", psPhraseProblems(ps), 0);
  count("the PowerShell script's stops carry the phrase", psStopProblems(ps), 0);

  // The ban: today's sentences, and the shapes the spec names, are each one problem in a shell's code; a comment is not.
  const BAN = [
    ["today's batch sentence", "echo then double-click Install-Mordecai again."],
    ["a sentence split over two echo lines", "echo Check your internet connection and double-click\necho Install-Mordecai again. If it stops here again, ask."],
    ["'then double-click again'", "echo Fix it, then double-click again."],
    ["'double-click Install-Mordecai (or Get-Mordecai) again'", "echo Close it, then double-click Install-Mordecai (or Get-Mordecai) again."],
    ["'run setup again'", "echo Update Git, then run setup again."],
    ["'run it again'", "echo Then run it again."],
  ];
  for (const [what, line] of BAN) count(`the ban: ${what}, in the batch file`, shellWayInProblems(BATCH, `${batch}\n${line}\n`, codeLines), 1);
  count("the ban: today's sentence in the Node.js script", shellWayInProblems(NODE_SCRIPT, `${node}\nconsole.log("Fix the problem and double-click Install-Mordecai again: it picks up where it stopped.");\n`, codeLines), 1);
  count("the ban: today's sentence in the getter", shellWayInProblems(GETTER, `${getter}\necho Then double-click Install-Mordecai again.\n`, codeLines), 1);
  count("the ban: a comment may name the sentence", shellWayInProblems(BATCH, `${batch}\nrem it used to say double-click Install-Mordecai again\n`, codeLines), 0);
  count("the ban: the phrase variable is the sentence", shellWayInProblems(BATCH, `${batch}\necho Then %AGAIN%.\n`, codeLines), 0);
  count("the ban: a start-over sentence names no way in", shellWayInProblems(NODE_SCRIPT, `${node}\nconsole.log("Download the newest Get-Mordecai.cmd and double-click it.");\n`, codeLines), 0);
  count("the ban: an allowed sentence", shellWayInProblems(NODE_SCRIPT, `${node}\nconst a = "Delete the folder, then run setup again.";\n`, codeLines, [["then run setup again", "a start-over sentence"]]), 0);
  count("the ban: no sentence is allowed today", ALLOWED_SHELL_WAY_IN, 0);

  // The PowerShell script: the ban on today's sentences (the stops are held one by one below), a comment may name one.
  for (const [what, line] of BAN) count(`the ban: ${what}, in the PowerShell script`, shellWayInProblems(PS_SCRIPT, `${ps}\nStop-Setup "${line.replace(/^echo /, "")}"\n`, codeLines), 1);
  count("the ban: a comment may name the sentence, in the PowerShell script", shellWayInProblems(PS_SCRIPT, `${ps}\n# it used to say double-click Install-Mordecai again\n`, codeLines), 0);
  count("the ban: the phrase function is the sentence, in the PowerShell script", shellWayInProblems(PS_SCRIPT, `${ps}\nStop-Setup "Then $(Get-AgainWords)."\n`, codeLines), 0);

  // The PowerShell script's copy of the phrases: each phrase held to the table's.
  count("the PS copy: a missing marker", psPhraseProblems(edit(ps, "# rerun-words-end", "# done")), 1);
  count("the PS copy: the default phrase changed", psPhraseProblems(edit(ps, "$words = 'double-click Install-Mordecai again'", "$words = 'double-click Install-Mordecai once more'")), 1);
  count("the PS copy: the first-install phrase changed", psPhraseProblems(edit(ps, '$words = "double-click Get-Mordecai again, or', '$words = "double-click Get-Mordecai, or')), 1);
  count("the PS copy: the update phrase lost its icon", psPhraseProblems(edit(ps, "double-click Get-Mordecai (or Update Mordecai) again", "double-click Get-Mordecai again")), 1);
  count("the PS copy: the folder is not shown", psPhraseProblems(edit(ps, 'Mordecai folder (""$AppDir"")" }\n  if ($entry -eq \'get-mordecai-update\')', 'Mordecai folder" }\n  if ($entry -eq \'get-mordecai-update\')')), 1);
  count("the PS copy: an entry is missing", psPhraseProblems(ps.split("\n").filter((line) => !line.includes("-eq 'get-mordecai-update'")).join("\n")), 1);
  count("the PS copy: the Module is never asked", psPhraseProblems(edit(ps, "Read-SetupCheck rerun-words windows", "Read-SetupCheck rerun-words mac")), 1);
  count("the PS copy: Node.js never known to work", psPhraseProblems(edit(ps, "\n$NodeReady = $true\n", "\n")), 1);
  count("the PS copy: Node.js known to work too early", psPhraseProblems(edit(edit(ps, "\n$NodeReady = $true\n", "\n"), "Write-Step 'Checking for Git'", "$NodeReady = $true\nWrite-Step 'Checking for Git'")), 1);

  // Each stop of the PowerShell script that names the way in: today's sentence in its place is red, one at a time.
  for (const part of PS_PHRASE_STOPS) {
    const at = ps.indexOf(part);
    const start = ps.lastIndexOf("\n", at) + 1;
    const end = ps.indexOf("\n", at);
    const line = ps.slice(start, end);
    const today = line.replace(/\$\(Get-AgainWords( -Capital)?\)/, (m, capital) => (capital ? "Double-click Install-Mordecai again" : "double-click Install-Mordecai again"));
    if (today === line) {
      failures.push(`self-test: the PS stop holding "${part.slice(0, 40)}" has no $(Get-AgainWords) to swap for today's sentence`);
      continue;
    }
    count(`the PS stop holding "${part.slice(0, 40)}": today's sentence`, psStopProblems(ps.slice(0, start) + today + ps.slice(end)), 1);
  }
  count("the PS stops: the npm stop is not given the entry", psStopProblems(edit(ps, '$folder "$($env:MORDECAI_ENTRY)"', "$folder")), 1);
  count("the PS stops: the Git floor's stop takes no entry", psStopProblems(edit(ps, 'git-floor windows "$($env:MORDECAI_ENTRY)" $AppDir', "git-floor")), 1);

  // The batch file's copy of the phrases: each phrase held to the table's.
  count("the copy: a missing marker", batchPhraseProblems(edit(batch, "rem rerun-words-end", "rem done")), 1);
  count("the copy: the default phrase changed", batchPhraseProblems(edit(batch, "set AGAIN=double-click Install-Mordecai again", "set AGAIN=double-click Install-Mordecai once more")), 1);
  count("the copy: the first-install phrase changed", batchPhraseProblems(edit(batch, "set AGAIN=double-click Get-Mordecai again, or", "set AGAIN=double-click Get-Mordecai, or")), 1);
  count("the copy: the update phrase lost its icon", batchPhraseProblems(edit(batch, "double-click Get-Mordecai (or Update Mordecai) again", "double-click Get-Mordecai again")), 1);
  count("the copy: the folder is not shown", batchPhraseProblems(edit(batch, 'Mordecai folder ("%APP_FOLDER%")', "Mordecai folder")), 1);
  count("the copy: an entry is missing", batchPhraseProblems(batch.split(/\r?\n/).filter((line) => !line.includes('"get-mordecai-update" set AGAIN=')).join("\n")), 1);
  count("the copy: the capital line is missing", batchPhraseProblems(edit(batch, "set AGAIN_CAPITAL=D%AGAIN:~1%", "rem none")), 1);

  // The by-hand stop: today's sentence is red.
  count("the by-hand stop: today's sentence", byHandProblems(edit(batch, "echo then %AGAIN%.\nstart", "echo then double-click Install-Mordecai again.\nstart")), 1);

  // The Node.js script and the getter.
  count("the Node.js script: no table phrase", nodeScriptProblems(edit(node, 'rerunWords("windows", env.MORDECAI_ENTRY, appDir)', '"double-click Install-Mordecai again"')), 1);
  count("the Node.js script: the npm stop is not given the entry", nodeScriptProblems(node.replace(/entry: env\.MORDECAI_ENTRY,\s*/, "")), 1);
  count("the Node.js script: the Git floor's stop takes no entry", nodeScriptProblems(edit(node, 'gitFloorStop(git(["--version"], "capture").out, { platform: "windows", entry: env.MORDECAI_ENTRY, folder: appDir })', 'gitFloorStop(git(["--version"], "capture").out)')), 1);
  count("the getter: no entry set (today's text)", getterEntryProblems(getter.split(/\r?\n/).filter((line) => !line.includes("MORDECAI_ENTRY")).join("\n")), 1);
  count("the getter: the entry set above the colon block", getterEntryProblems(`if not defined MORDECAI_ENTRY if defined GET_FIRST_INSTALL (set "MORDECAI_ENTRY=get-mordecai") else (set "MORDECAI_ENTRY=get-mordecai-update")\n${getter.split(/\r?\n/).filter((line) => !/^if not defined MORDECAI_ENTRY/.test(line)).join("\n")}`), 3);
  count("the getter: a first install that stopped is not yet an update", getterEntryProblems(getter.split(/\r?\n/).filter((line) => !line.includes("installed-version")).join("\n")), 1);
  count("the getter: the first-install flag set elsewhere", getterEntryProblems(edit(getter, 'echo Putting Mordecai in "%DEST%"\n', 'echo Putting Mordecai in "%DEST%"\necho\n')), 1);

  rerunShellFailures.fixtures = fixtures;
  return failures;
}
