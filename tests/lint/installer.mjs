// Installer lint. Run by the gate:
//   node tests/lint/installer.mjs
// No installer file may start PowerShell with a command line that downloads a script and runs it
// (powershell.exe -Command "iex ((New-Object Net.WebClient).DownloadString(...))", or irm/iwr piped to iex).
// Microsoft Defender blocks that command line as Trojan:PowerShell/Sacepos on every stock Windows
// computer, and all the person sees is "Access is denied". Download with curl.exe or into a file, then
// run the file with -File (Get-Mordecai.cmd does this).
// The rule is proven on sample lines every run (SELF_TESTS); a rule that stops matching fails the gate.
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

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`Installer lint: ok (${files.length} files)`);
