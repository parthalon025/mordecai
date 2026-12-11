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
