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
import { NPM_ERRORS, newestWords, npmStop, RERUN_TABLE, rerunWords } from "../../scripts/install/setup-check.mjs";
import { NPM_SAMPLES, npmErrorText } from "../installer/npm-samples.mjs";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MODULE = "scripts/install/setup-check.mjs";
const CHECK = path.join(APP, MODULE);

// The pattern of the re-run rule (#312 and #314 hold the shells' half with the same one): a way-in name followed by "again".
export const WAY_IN = /double-click(ing)?\b[^.\n]{0,80}\bagain/i;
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

  // npm-stop as a process, with an entry (last), prints what npmStop gives, a blank line between paragraphs.
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-rerun-"));
  try {
    fs.writeFileSync(path.join(folder, NPM_ERRORS), npmErrorText(NPM_SAMPLES.E404));
    const env = { npm_config_registry: "https://npm.fabrikam.example/feed/" };
    const stopOf = (route, entry) => {
      const paragraphs = npmStop(route, "tool", { spec: "x@1.0.0", folder, errors: npmErrorText(NPM_SAMPLES.E404), ask: () => env.npm_config_registry, entry, reading: () => ({ kind: "none", address: "", leaveOut: [] }) });
      return `${paragraphs.join("\n\n")}\n`;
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

// ---- The shells' half of the re-run rule: the black-window route (spec #305, ticket #312) ----
// Get-Mordecai.cmd sets MORDECAI_ENTRY; the batch file install-windows.cmd and the Node.js script install-windows.mjs read it. No code
// line of these three files says how to run setup again outside the table (the Module's, RERUN_TABLE) and the batch file's copy of it.
// The PowerShell route (#313) and the Mac (#314) add their shells to the scan when they take their words from the table.
export const BLACK_WINDOW_SHELLS = ["Get-Mordecai.cmd", "scripts/install/install-windows.cmd", "scripts/install/install-windows.mjs"];
const BATCH = "scripts/install/install-windows.cmd";
const NODE_SCRIPT = "scripts/install/install-windows.mjs";
const GETTER = "Get-Mordecai.cmd";
// "run setup again" and "run it again" in code: a sentence that sends the Manager to setup without naming the way they came in.
const RUN_AGAIN = /run (setup|it) again/i;
// The code lines of the black-window shells that may hold one anyway, each with why (a line that holds the text; start-over sentences go here).
export const ALLOWED_SHELL_WAY_IN = [
  [
    "run setup again\\.$",
    "the Module's Git-floor stop (setup-check.mjs gitFloorStop) ends 'then run setup again.': the Node.js script swaps the entry's phrase for those words, and keeps them when no entry named a way in",
  ],
];
const COPY_BEGIN = /^rem rerun-words-begin\b/i;
const COPY_END = /^rem rerun-words-end\b/i;

/** The lines (1-based numbers) of the batch file's copy of the phrases, markers included, or null when a marker is missing. */
function copyRegion(lines) {
  const begin = lines.findIndex((line) => COPY_BEGIN.test(line));
  const end = lines.findIndex((line) => COPY_END.test(line));
  return begin < 0 || end < begin ? null : [begin + 1, end + 1];
}

/**
 * Each code line of a black-window shell that says how to run setup again, outside the table's copy and the allow-list: the ban
 * pattern (WAY_IN) or "run setup again"/"run it again". A sentence broken over two lines (an echo and the next) counts. `codeLines`
 * is the installer lint's (a comment is not a sentence a Manager reads).
 */
export function shellWayInProblems(rel, text, codeLines, allowed = ALLOWED_SHELL_WAY_IN) {
  const lines = text.split(/\r?\n/);
  const region = /\.cmd$/i.test(rel) ? copyRegion(lines) : null;
  const code = codeLines(rel, text);
  const found = [];
  code.forEach(({ line, n }, at) => {
    if (region && n >= region[0] && n <= region[1]) return;
    const says = (words) => WAY_IN.test(words) || RUN_AGAIN.test(words);
    const next = at + 1 < code.length && code[at + 1].n === n + 1 ? code[at + 1].line.trim() : "";
    const joined = line.trim() && next ? `${line} ${next}` : line;
    // A line is reported when it says it alone, or when it starts a sentence the next line finishes (and that line doesn't say it alone).
    if (!(says(line) || (says(joined) && !says(next)))) return;
    if (allowed.some(([sentence]) => joined.includes(sentence))) return;
    found.push(`${rel}:${n}: says how to run setup again outside the re-run table (${line.trim().slice(0, 100)}): take the entry's phrase (rerunWords; in the batch file, %AGAIN%)`);
  });
  return found;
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
  count("the ban: an allowed sentence", shellWayInProblems(NODE_SCRIPT, `${node}\nconst a = "x".replace(/run setup again\\.$/, "y");\n`, codeLines), 0);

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
  count("the getter: no entry set (today's text)", getterEntryProblems(getter.split(/\r?\n/).filter((line) => !line.includes("MORDECAI_ENTRY")).join("\n")), 1);
  count("the getter: the entry set above the colon block", getterEntryProblems(`if not defined MORDECAI_ENTRY if defined GET_FIRST_INSTALL (set "MORDECAI_ENTRY=get-mordecai") else (set "MORDECAI_ENTRY=get-mordecai-update")\n${getter.split(/\r?\n/).filter((line) => !/^if not defined MORDECAI_ENTRY/.test(line)).join("\n")}`), 2);
  count("the getter: the first-install flag set elsewhere", getterEntryProblems(edit(getter, 'echo Putting Mordecai in "%DEST%"\n', 'echo Putting Mordecai in "%DEST%"\necho\n')), 1);

  rerunShellFailures.fixtures = fixtures;
  return failures;
}
