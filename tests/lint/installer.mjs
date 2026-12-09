// Installer lint. Run by the gate:
//   node tests/lint/installer.mjs
// No installer file may start PowerShell with a command line that downloads a script and runs it
// (powershell.exe -Command "iex ((New-Object Net.WebClient).DownloadString(...))", or irm/iwr piped to iex).
// Microsoft Defender blocks that command line as Trojan:PowerShell/Sacepos on every stock Windows
// computer, and all the person sees is "Access is denied". Download with curl.exe or into a file, then
// run the file with -File (Get-Mordecai.cmd does this).
// The rule is proven on sample lines every run (SELF_TESTS); a rule that stops matching fails the gate.
//
// Second rule: the Mac scripts (scripts/install/*.sh, *.command) run under the bash 3.2 macOS ships.
// CI parses them with bash 3.2 (bash -n), but bash -n cannot see a bash 4+ feature that only fails when
// the line runs: lower/upper-casing expansions, associative arrays, namerefs, mapfile and the like.
// This rule flags those lines (each pattern was checked against bash:3.2 in Docker). A line that
// is meant to stay carries "# bash4-ok: <reason>" and only after bash 3.2 ran it fine. Comment lines are exempt.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const RUNS = /\b(iex|invoke-expression)\b/i;
const FETCHES = /\b(downloadstring|irm|invoke-restmethod|iwr|invoke-webrequest)\b/i;
const STARTS_POWERSHELL = /\b(powershell|pwsh)(\.exe)?\b/i;
// A line that hands PowerShell a download-and-run command. Comments that explain the rule name no command.
const isCradle = (line) => STARTS_POWERSHELL.test(line) && RUNS.test(line) && FETCHES.test(line);

const SELF_TESTS = [
  [`powershell.exe -NoProfile -Command "iex ((New-Object Net.WebClient).DownloadString('https://x/y.ps1'))"`, true],
  [`("powershell.exe -NoProfile -ExecutionPolicy Bypass -Command ""iex ((New-Object Net.WebClient).DownloadString('$u'))"""),`, true],
  [`pwsh -c "irm https://x/y.ps1 | iex"`, true],
  [`powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%DEST%\\scripts\\install\\install-windows.ps1"`, false],
  [`curl.exe -fsSL -o "%WORK%\\mordecai.zip" "%URL%"`, false],
];
const failures = [];
for (const [line, want] of SELF_TESTS) {
  if (isCradle(line) !== want) failures.push(`self-test: expected ${want ? "a match" : "no match"} for: ${line}`);
}

// bash 4+ features that bash 3.2 rejects only when the line runs. Each regex was run against bash:3.2.
// Command words (mapfile, readarray, coproc) count only where a command can start, so prose in a string is not a hit.
const CMD = String.raw`(?:^|[;&|({]|\b(?:then|do|else)\b)\s*`;
const BASH4 = [
  ["lower/upper-casing expansion ${x,,} ${x^^} ${x,} ${x^}", /\$\{!?[A-Za-z_]\w*(\[[^\]]*\])?(,,?|\^\^?)/],
  ["associative array or nameref (declare/local/typeset -A, -n)", /\b(declare|local|typeset)\s+(-\S+\s+)*-[a-zA-Z]*[An][a-zA-Z]*(\s|$)/],
  ["mapfile / readarray", new RegExp(CMD + String.raw`(mapfile|readarray)\b`)],
  ["[[ -v name ]] / [ -v name ]", /(\[\[?|&&|\|\|)\s+(!\s+)?-v\s/],
  ["|& (pipe stderr)", /(^|[^|])\|&/],
  ["&>> (append stdout and stderr)", /&>>/],
  ["coproc", new RegExp(CMD + String.raw`coproc\b`)],
  ["negative length ${x:off:-n} (the offset form ${x: -1} is fine in 3.2)", /\$\{(@|\*|[A-Za-z_]\w*)(\[[^\]]*\])?:(?:[0-9$(][^:}]*|\s+-?\s*[0-9$(][^:}]*):\s*-/],
];
const OK_MARK = /#\s*bash4-ok:\s*\S/;
// The first bash 4+ feature a line of a Mac script uses, or "". Comment lines and lines marked "# bash4-ok: <reason>" are exempt.
const bash4Hit = (line) => {
  if (/^\s*#/.test(line) || OK_MARK.test(line)) return "";
  return BASH4.find(([, re]) => re.test(line))?.[0] ?? "";
};
const BASH4_TESTS = [
  ['s="${x,,}"', true], ['echo ${name^^}', true], ['echo ${x,}', true], ['echo ${x^}', true], ['echo "${arr[0],,}"', true],
  ['declare -A seen', true], ['local -A seen', true], ['typeset -A seen', true], ['declare -rA seen', true], ['declare -r -A seen', true],
  ['local -n ref=other', true], ['declare -n ref=other', true],
  ['mapfile -t lines < file', true], ['readarray -t lines < file', true], ['x=$(mapfile -t a < f)', true], ['if true; then readarray a < f; fi', true],
  ['[[ -v name ]]', true], ['if [[ ! -v name ]]; then', true], ['[ -v name ]', true], ['[[ -n $a && -v b ]]', true], ['[[ -z $a || ! -v b ]]', true],
  ['cmd |& tee log', true], ['cmd &>> log', true], ['coproc cat', true], ['x=${s:0:-1}', true], ['x=${s: 2: -1}', true], ['x=${@:1:-1}', true],
  // near misses: bash 3.2 runs all of these
  ['x=${y:-,,}', false], ['x=${y:-a,b}', false], ['x=${y//,/ }', false], ['x=${y%,}', false], ['x=${y#^}', false],
  ['declare -a list', false], ['local -r name=value', false], ['local -i n=1', false], ['declare -x NAME', false], ['local name=-n', false],
  ['echo "no mapfile or readarray here"', false], ['printf "coproc"', false],
  ['[[ -f file ]]', false], ['[ "$a" = -v ]', false], ['[[ $a == -v* ]]', false], ['[[ -n $a && -f b ]]', false], ['cmd && other -v x', false],
  ['a || b', false], ['a | b', false], ['a && b', false], ['cmd &> log', false], ['cmd >> log 2>&1', false],
  ['x=${s: -1}', false], ['x=${s:1:2}', false], ['x=${y:-1:-2}', false],
  ['  # mapfile -t lines < file is bash 4', false],
  ['mapfile -t lines < file # bash4-ok: runs under bash 3.2, checked in Docker', false],
];
for (const [line, want] of BASH4_TESTS) {
  if (!!bash4Hit(line) !== want) failures.push(`self-test: expected ${want ? "a bash 4 hit" : "no hit"} for: ${line}`);
}

const files = [
  ...fs.readdirSync(APP).filter((f) => /\.(cmd|command)$/i.test(f)),
  ...fs.readdirSync(path.join(APP, "scripts", "install")).map((f) => path.join("scripts", "install", f)),
];
for (const rel of files) {
  fs.readFileSync(path.join(APP, rel), "utf8")
    .split(/\r?\n/)
    .forEach((line, i) => {
      if (isCradle(line)) failures.push(`${rel}:${i + 1}: PowerShell is given a download-and-run command line, which Defender blocks. Download to a file, then run it with -File.`);
    });
}

// The Mac scripts: every scripts/install/*.sh and the .command file at the top.
const macFiles = files.filter((f) => /\.(sh|command)$/i.test(f));
for (const rel of macFiles) {
  fs.readFileSync(path.join(APP, rel), "utf8")
    .split(/\r?\n/)
    .forEach((line, i) => {
      const hit = bash4Hit(line);
      if (hit) failures.push(`${rel}:${i + 1}: bash 4+ feature (${hit}); macOS ships bash 3.2. Rewrite it, or if bash:3.2 runs the line fine, end it with "# bash4-ok: <reason>".`);
    });
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`Installer lint: ok (${files.length} files, ${macFiles.length} Mac scripts)`);
