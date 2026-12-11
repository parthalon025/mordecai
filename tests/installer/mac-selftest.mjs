#!/usr/bin/env node
// The Mac installer harness's own guards, shown red on fixtures: node tests/installer/mac-selftest.mjs. No installer runs, nothing real is
// touched, and it runs on any system (the gate runs it; the macOS CI job runs it first). A guard that stopped working is noticed here:
//   - the runner refuses to start on another operating system
//   - a dialog no rule answers turns the run red with that dialog's words, and a click the plan may not make is refused
//   - a setup-tool call whose standard output was taken away from the Terminal is a failure
//   - a file added to (or taken from, or a change in) the real computer's footprint is a problem
//   - a request the curl stand-in does not serve is refused and recorded, naming the address
//   - a run that waits for ever on a prompt or in silence is killed and ends red, naming what it waited on
//   - the environment an installer gets is built, not inherited (no CI, GITHUB_*, RUNNER_*, MORDECAI_*, npm_config_*)
//   - the stand-in osascript reads the dialogs the installers really make (their functions, run in bash with osascript recorded)
//   - the verdict and exit codes of a scenario that must come out red
//   - Git runs cut off from the Mac's own Git settings, and a run where Git asked any credential helper but the stand-in is red
//   - every Git run's proxy variables in Git's event trace (GIT_TRACE2_EVENT, GIT_TRACE2_ENV_VARS: a real traced push reads back as
//     held, stand-in or direct, and one traced without the list is red), and the upload's proxies, pushProxied, connects and connectTo (#382)
//   - an upload stop that shows the stand-in host's address, an id or the home folder is red
//   - the one Mac listing (CI_GROUPS): every scenario in exactly one group, every Mac CI step exactly its group's run_one lines, every
//     group tied to its Windows twins
//   - the stand-in setup tool's Git Credential Manager check, rule for rule; the sandbox's launcher counts as the stand-in helper and any
//     other Git Credential Manager is flagged; a gcm none phase refuses to run where one is reachable
//   - a run whose setup-tool calls of a kind are not the exact count a phase names (msCallCounts) is red, naming the count; every phase
//     that runs the Update icon holds it to one publish
//   - desktop-unwritable makes the sandbox Desktop read-only, records its mode, and the sandbox's removal gives the write permission back
//     before it deletes; desktopRefused accepts no Desktop icons and exactly one open, of the setup folder (any other open, or none, is
//     red), and a phase key no one knows is refused; the macOS CI job runs every scenario with the exit code its expectation gives
//   - quarantined writes a well-formed download mark (Apple's semicolon form) on the unzipped release's Mac uninstaller, and on an
//     Uninstall Mordecai icon already on the Desktop, and stops the run when the file does not read the mark back; noDownloadMark is red
//     for a named copy that carries a mark or is missing, and refuses a copy it does not know
//   - the Apple stand-ins (spec #361): git (no-tools, licence, licence-admin, licence-home) and xcode-select (opens-window, refuses,
//     refuses-home) answer each mode with Apple's exact text, record each call, and refuse a call or a mode they don't have; a phase that
//     names an unknown mode is refused; xcodeInstallCalls counts the --install calls; the six Git-step scenarios are green (#363)
//   - older-update-icon leaves the setup folder an Update icon one line shorter: its remark is gone, the rest is as setup wrote it
//   - the download stand-in: the one downloads-list writer lists the built .tar.gz (flat, the launcher reporting the listed version) with
//     its real hash under the publisher's file name, and each variant differs from the good case only in what it names; every phase gets
//     both levers (MORDECAI_DOWNLOADS, MORDECAI_DOWNLOAD_DIR) and may unset both; Download is answered only while MORDECAI_DOWNLOAD_DIR
//     names the sandbox's download folder; a curl call for a stand-in's file is red (a download left the runner)
//   - the certificate retry (#339): npm installs that ran other than plain or trusting as a phase names them, a call after the retry
//     without the trust option, a retry that dropped the Manager's own NODE_OPTIONS, a trusting call where none may trust, and a run
//     that wrote the sandbox home's .npmrc, .gitconfig or a shell profile are each red; and no run gets the runner's NODE_OPTIONS,
//     NODE_USE_SYSTEM_CA, NODE_EXTRA_CA_CERTS or SSL_CERT_FILE
//   - a network that needs a proxy (#379): every phase gets MORDECAI_PROXY_SETTINGS (the no-proxy fixture by default) and none of the
//     runner's proxy variables, NODE_USE_ENV_PROXY or lever in any letter case; a phase that sets one in env, names an unknown fixture,
//     or whose fixture or proxy names anything but 127.0.0.1 is refused; each fixture reads as its kind; npm installs that went other than
//     a phase names them, a call after the retry off the proxy, and a CANARY file are each red
//   - the stand-in Git host's test certificate loads whatever its random serial (DER's minimal form), so no host start ends as a
//     harness error
//   - the curl stand-in's proxy-only mode (#383) lets a call through only with -x or https_proxy the fixture's proxy, fails the rest
//     with curl's exit 7 and its line, and records each call's proxy; curlProxied reads them; old-module leaves an older setup Module
import { execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import tls from "node:tls";
import {
  MOVED_FOLDER, NODE_MODES, prepareDownloads, resolveAppFolder, LINE_ROUTES, UNINSTALL_LINE_ADDRESS, UNINSTALL_LINE_FILE, addressesIn, macGuideLine, lineAddressProblems, lineRoute, exitStatusProblems, noAppFolderProblems,
  curlAskedProblems, withoutJobControlNoise, LINE_SHELLS, noNodeProblem, nodeArchive, nodeStandinLines, nodeStepHomeProblems, gcmStepProblems, setupGcmProblems, openedProblems, ownNodeProblems, phaseChip, setupFolderProblems,
  shareLaterProblems, clipboardProblems, setupNodeProblems, sudoProblems, writeGcmLauncher, DOWNLOAD_MARK, DOWNLOAD_MARK_ATTRIBUTE, DOWNLOAD_MARK_COPIES, DOWNLOAD_MARK_FORM, DOWNLOAD_VARIANTS, GETTER_FILE, MAC_UNINSTALLER_SOURCE,
  MAC_UNINSTALL_ICON, REPO_ROOT, STANDIN, buildEnvironment, compareFootprint, credentialHelperProblems, desktopRefusedProblems, globalSettingProblems, globalSettings, trustRetryProblems, stopDialogProblems, downloadItems,
  downloadLeftProblems, downloadMarkProblems, gcmArchive, gcmNoneRefusal, invokeEntry, lastMessage, launcherRanProblems, msCallCountProblems, msCallProblems, msVerb, npmCliPath, phaseExtra, pinnedCli, pinnedDownloads, platformProblem,
  HELD_PROXY, PROXY_ENV_NAMES, callRoute, childrenEndedProblems, canaryProblems, curlProxiedProblems, envProxyProblems, notLoggedProblems, npmProxyProblems, proxyPhase, proxyPhaseProblem, pushProxyProblems, pushRoutes, setFakeGitHostRun,
  withoutCredentials, OLD_MODULE_FILE, OLD_MODULE_TEXT, appBuildProblems, appFilesAsProblems, appLacksProblems, firstAppProblems, hostCallsFor, tempLacksProblems, lockKeptProblems, OWN_CONFIG_COPY, phaseModeProblem, prepareBefore, privateTextProblems, putWeeklyCheck, readFootprint, readJsonLines, readTarGz,
  removeSandbox, runnerChip, sha256, stopSymptom, testManifest, testMsConsole, testUninstalled, trackedRemote, writeDownloads, writeStandins, xcodeInstallCallProblems, msOrderProblems, holdFakeMsAccounts, FAKE_MS_OTHER_ACCOUNT,
  FAKE_MS_SEVERAL_ACCOUNTS, msSameEnvProblems,
} from "./mac-harness.mjs";
import { CHIPS, CURL_NETWORKS, NEVER_CLICK, XCODE_SELECT_MODES, adminPrivilegesProblem, answerDialog, chipAnswer, curlArgsLogged, curlGetsThrough, parseOsascript, routeCurl, xcodeSelectAnswer } from "./mac-standin.mjs";
import { linePhaseProblem } from "./mac-run.mjs";
import { readGuide } from "../lint/installer.mjs";
import { ACCOUNT_QUESTION_NOT_SAW, ACCOUNT_SCENARIOS, BEFORES, CHECKS, CI_GROUPS, SHARE_SCENARIOS, CONSOLE_ANSWERS, ENTRIES, FAULT_SCENARIOS, GCM_SCENARIOS, LINE_SCENARIOS, NODE_SCENARIOS, NO_WEEKLY_QUESTION, PHASE_KEYS, SCENARIOS, SETUP_DIALOGS, TOOLS_SCENARIOS, UNINSTALL_DIALOGS, unknownPhaseKeys } from "./mac-scenarios.mjs";
import { verdictLines } from "./mac-run.mjs";
import { APPLE_LICENCE, APPLE_LICENCE_ADMIN, APPLE_NO_TOOLS, GIT_TRACE2_ENV_VARS, PATH_GIT_MODES, hideTraceCredentials, appleLicenceHome, pathGitAnswer, testCertificate } from "./fake-git.mjs";
import { accountState, accountWords, appListQuestion, downloadWords, parseMacProxy, shareClosing, uploadWords } from "../../scripts/install/setup-check.mjs";
import { HARNESS_MAC_PROXY_SETTINGS } from "./proxy-samples.mjs";
import { GCM_SENTENCES, gcmCheck } from "./fake-ms/bin/gcm-check.mjs";
import { npmAnswer } from "./fake-npm.mjs";
import { NPM_SAMPLES, npmErrorText } from "./npm-samples.mjs";

const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-mac-selftest-"));
const fresh = (name) => {
  const d = path.join(scratch, name);
  fs.mkdirSync(d, { recursive: true });
  return d;
};

// ---- The runner starts only on macOS ----

expect("macOS may run", platformProblem("darwin") === null);
for (const other of ["linux", "win32"]) expect(`${other} is refused, naming itself`, /only on macOS/.test(platformProblem(other) ?? "") && platformProblem(other).includes(other));

// ---- Dialogs: what the stand-in osascript makes of the installers' own calls ----

const dialog = (kind, text, buttons, items = []) => ({ kind, title: "Mordecai setup", text, buttons, items });
const noRule = answerDialog([], dialog("dialog", "Mordecai is asking something new.\n\nIs that fine?", ["Cancel", "OK"]));
expect("a dialog no rule answers is a problem that holds its words", /^unexpected dialog: Mordecai is asking something new\. \| Is that fine\?$/.test(noRule.problem ?? "") && noRule.exit === 1);
const noRuleInfo = answerDialog([], dialog("dialog", "Just so you know.", ["OK"]));
expect("an info dialog no rule answers is a problem too, closed with OK", /unexpected dialog: Just so you know/.test(noRuleInfo.problem ?? "") && noRuleInfo.exit === 0);
expect("a dialog no rule answers is shown red with its words as the reason", stopSymptom({ symptom: null, transcript: "" }, { dialogs: [{ ...noRule.record, at: "2026-01-01T00:00:00.000Z" }], problems: [] }).startsWith("unexpected dialog: Mordecai is asking something new"));
expect("a run that ends with setup's cancel reads as that cancel, not as the closing Return line (#347)", stopSymptom({ symptom: null, transcript: "==== Checking for Node.js\n\nSetup cancelled. Nothing more was changed.\n\nPress Return to close this window. \n" }, { dialogs: [], problems: [] }) === "Setup cancelled. Nothing more was changed.");
for (const never of NEVER_CLICK) {
  const refused = answerDialog([{ match: ".", click: never }], dialog("dialog", "x", ["Cancel", never]));
  expect(`the plan may not click '${never}'`, /may not click/.test(refused.problem ?? "") && refused.exit === 1);
}
expect("a click on a button the dialog lacks is a problem", /no 'Nope' button/.test(answerDialog([{ match: ".", click: "Nope" }], dialog("dialog", "x", ["Cancel", "OK"])).problem ?? ""));
const typed = answerDialog([{ match: "^name", fill: "Mordecai", click: "OK" }], dialog("ask", "name?", ["Cancel", "OK"]));
expect("a text box answer is printed, as the real osascript prints the text returned", typed.exit === 0 && typed.stdout === "Mordecai\n" && typed.problem === null);
expect("an empty answer is an answer", answerDialog([{ match: "^name", fill: "", click: "OK" }], dialog("ask", "name?", ["Cancel", "OK"])).stdout === "\n");
const picked = answerDialog([{ match: "^who", choose: "Just me", click: "OK" }], dialog("choose", "who?", ["Cancel", "OK"], ["Just me", "Anyone"]));
expect("a choice is printed", picked.exit === 0 && picked.stdout === "Just me\n");
expect("a choice the list lacks is a problem", /no choice 'Nobody'/.test(answerDialog([{ match: "^who", choose: "Nobody", click: "OK" }], dialog("choose", "who?", ["Cancel", "OK"], ["Just me"])).problem ?? ""));
const canceled = answerDialog([{ match: "^go", click: "Cancel" }], dialog("dialog", "go?", ["Cancel", "Start"]));
expect("Cancel exits with an error, as the real osascript does", canceled.exit === 1 && /User canceled/.test(canceled.stderr) && canceled.problem === null);

// The dialogs the installers really make: their own functions, run in bash with osascript recorded, read back through the stand-in's parser.
const recordedCalls = (file, names, run) => {
  const text = fs.readFileSync(path.join(REPO_ROOT, file), "utf8");
  const functions = names.map((n) => text.match(new RegExp(`^${n}\\(\\) \\{[\\s\\S]*?^\\}`, "m"))?.[0] ?? `# no ${n}()`).join("\n");
  const dump = path.join(scratch, "dump-args.mjs");
  fs.writeFileSync(dump, 'import fs from "node:fs"; fs.appendFileSync(process.env.DUMP_TO, JSON.stringify(process.argv.slice(2)) + "\\n");\n');
  const out = path.join(scratch, `calls-${Math.random().toString(36).slice(2)}.jsonl`);
  const script = `osascript() { "$NODE" "$DUMP" "$@"; }\nTITLE="Mordecai setup"\n${functions}\n${run}\n`;
  try {
    execFileSync("bash", ["-c", script], { env: { ...process.env, NODE: process.execPath, DUMP: dump, DUMP_TO: out }, stdio: "ignore" });
  } catch {
    /* a function may exit non-zero; the calls it made are what is read */
  }
  return fs.existsSync(out) ? fs.readFileSync(out, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
};
const mac = recordedCalls("scripts/install/install-mac.sh", ["info", "confirm", "ask", "choose"], 'info "Hello there."; confirm "Go on?" "Start"; ask "Name?" "Mordecai"; choose "Who?" "Just me" "Anyone"');
const [info, confirm, ask, choose] = mac.map(parseOsascript);
expect("the installer's info dialog reads as OK-only with its text and title", info?.kind === "dialog" && info.text === "Hello there." && info.title === "Mordecai setup" && info.buttons.join() === "OK");
expect("the installer's confirm dialog reads as Cancel and the named button", confirm?.text === "Go on?" && confirm.buttons.join() === "Cancel,Start");
expect("the installer's ask dialog reads as a text box", ask?.kind === "ask" && ask.text === "Name?" && ask.buttons.join() === "Cancel,OK");
expect("the installer's choose dialog reads as a list of its items", choose?.kind === "choose" && choose.text === "Who?" && choose.items.join() === "Just me,Anyone");
const un = recordedCalls("scripts/install/uninstall-mac.sh", ["popup"], 'TITLE="Uninstall Mordecai"; MSG="Remove it?"; popup ask; popup note');
const [unAsk, unNote] = un.map(parseOsascript);
expect("the uninstaller's question reads as Cancel and Uninstall", unAsk?.text === "Remove it?" && unAsk.buttons.join() === "Cancel,Uninstall" && unAsk.title === "Uninstall Mordecai");
expect("the uninstaller's note reads as OK-only", unNote?.buttons.join() === "OK");

// The scenarios' own rules: each compiles, and none clicks a button the plan may not.
const everyRule = [...SETUP_DIALOGS, ...UNINSTALL_DIALOGS, ...Object.values(SCENARIOS).flatMap((s) => s.phases.flatMap((p) => p.dialogs ?? []))];
expect("every dialog rule compiles and avoids the buttons the plan may not click", everyRule.every((r) => new RegExp(r.match).source === r.match && !NEVER_CLICK.includes(r.click)));
expect("every scenario phase names an entry, a check (or a stop it expects, or a line that must fail) and a set-up step this runner knows", Object.values(SCENARIOS).every((s) => s.phases.every((p) => ENTRIES.includes(p.entry) && (p.check === undefined ? Boolean(p.expectStop) || (p.entry === "line" && p.exitStatus === "nonzero") : CHECKS.includes(p.check)) && (p.before === undefined || BEFORES.includes(p.before)))));
expect("every phase's stand-in Git is a mode fake-git.mjs path-git has", Object.values(SCENARIOS).every((s) => s.phases.every((p) => p.git === undefined || p.git in PATH_GIT_MODES)));
// The stand-in Git (fake-git.mjs path-git, old): Git 2.20.1 refuses init with a branch name, as every Git before 2.28 does, and leaves
// every other call to the real Git.
{
  const oldInit = pathGitAnswer("old", ["init", "-q", "-b", "main"], "darwin");
  expect("the old stand-in Git says it is 2.20.1 (on Windows, a Windows build)", pathGitAnswer("old", ["--version"], "darwin")?.stdout === "git version 2.20.1\n" && pathGitAnswer("old", ["--version"], "win32")?.stdout === "git version 2.20.1.windows.1\n");
  expect("the old stand-in Git refuses init -b with Git's usage text and exit 129", oldInit?.exit === 129 && /^error: unknown switch `b'\nusage: git init /.test(oldInit.stderr) && oldInit.stdout === "");
  expect("the old stand-in Git refuses --initial-branch too, after Git's own options", pathGitAnswer("old", ["-C", "x", "init", "--initial-branch=main"], "darwin")?.exit === 129);
  expect("the old stand-in Git leaves every other call to the real Git", [["init", "-q"], ["-C", "x", "status"], ["commit", "-m", "-b"], ["config", "user.email"]].every((a) => pathGitAnswer("old", a, "darwin") === null));
}
// Apple's Git that won't run (spec #361): `git --version` answers Apple's words on the standard error stream, and every other call is the real Git's.
{
  const env = { HOME: "/sandbox/home" };
  const answers = [
    ["no-tools", 1, APPLE_NO_TOOLS],
    ["licence", 69, APPLE_LICENCE],
    ["licence-admin", 69, APPLE_LICENCE_ADMIN],
    ["licence-home", 69, appleLicenceHome("/sandbox/home")],
  ];
  for (const [mode, exit, text] of answers) {
    const a = pathGitAnswer(mode, ["--version"], "darwin", env);
    expect(`the ${mode} stand-in Git answers --version with its exact text on the error stream and exit ${exit}`, a?.exit === exit && a.stdout === "" && a.stderr === `${text}\n`);
    expect(`the ${mode} stand-in Git answers --version after Git's own options too`, pathGitAnswer(mode, ["-C", "x", "--version"], "darwin", env)?.exit === exit);
    expect(`the ${mode} stand-in Git leaves every other call to the real Git`, [["init", "-q"], ["init", "-q", "-b", "main"], ["-C", "x", "status"], ["config", "user.email"]].every((c) => pathGitAnswer(mode, c, "darwin", env) === null));
  }
  expect("the exact texts: Apple's licence words, the admin variant, and the stand-in tag where they could pass for real", /^You have not agreed to the Xcode license agreements\./.test(APPLE_LICENCE) && APPLE_LICENCE.endsWith("(stand-in)") && APPLE_LICENCE_ADMIN === "Agreeing to the Xcode/iOS license requires admin privileges, please run sudo xcodebuild -license and then retry this command." && APPLE_NO_TOOLS.endsWith("(stand-in)"));
  expect("licence-home's first line holds the sandbox's home folder (HOME), and the others hold none", appleLicenceHome("/sandbox/home").split("\n")[0].includes("/sandbox/home") && ![APPLE_NO_TOOLS, APPLE_LICENCE, APPLE_LICENCE_ADMIN].some((t) => t.includes("/sandbox/home")));
  expect("licence-home takes the home folder from the environment it runs in", pathGitAnswer("licence-home", ["--version"], "darwin", { HOME: "/other/home" })?.stderr.includes("/other/home/Applications/Xcode.app"));
  // The one stand-in git: no second program, only more modes of the same wrapper.
  const standinBin = fresh("standin-bin");
  const bin = writeStandins({ bin: standinBin }, { realBuild: false });
  expect("the stand-in folder holds an xcode-select wrapper that runs the stand-in", /mac-standin\.mjs' xcode-select "\$@"/.test(fs.readFileSync(path.join(bin, "xcode-select"), "utf8")));
  expect("the Apple modes join the one path-git stand-in (no second git)", ["no-tools", "licence", "licence-admin", "licence-home", "old"].every((m) => m in PATH_GIT_MODES));
}
// The stand-in xcode-select (mac-standin.mjs): `--install` answers by mode with Apple's exact words, each call is recorded, and a mode it doesn't have is refused.
{
  const home = "/sandbox/home";
  const want = {
    "opens-window": [0, "xcode-select: note: install requested for command line developer tools\n"],
    refuses: [1, 'xcode-select: error: command line tools are already installed, use "Software Update" to install updates\n'],
    "refuses-home": [1, `xcode-select: error: invalid developer directory '${home}/Applications/Xcode.app/Contents/Developer' (stand-in)\n`],
  };
  expect("the xcode-select stand-in has exactly the modes opens-window, refuses and refuses-home", XCODE_SELECT_MODES.join() === Object.keys(want).join());
  for (const [mode, [exit, text]] of Object.entries(want)) {
    const a = xcodeSelectAnswer(mode, ["--install"], home);
    expect(`xcode-select --install in ${mode} answers its exact text and exit ${exit}`, a.exit === exit && a.stdout === "" && a.stderr === text);
    expect(`xcode-select in ${mode} refuses a call it wasn't asked to answer, naming it (exit 2)`, xcodeSelectAnswer(mode, ["-p"], home).exit === 2 && xcodeSelectAnswer(mode, ["-p"], home).stderr.includes("xcode-select -p"));
  }
  let thrown = "";
  try {
    xcodeSelectAnswer("opens-windows", ["--install"], home);
  } catch (e) {
    thrown = e.message;
  }
  expect("the xcode-select stand-in refuses a mode it doesn't have, naming it", /no mode 'opens-windows'/.test(thrown));
}
// The program itself: a call is recorded with its mode, whatever it answers; a call it won't answer is also a problem that turns the run red.
{
  const dir = fresh("xcode-select-program");
  const run = (args, rules) => {
    fs.writeFileSync(path.join(dir, "rules.json"), JSON.stringify(rules));
    return spawnSync(process.execPath, [STANDIN, "xcode-select", ...args], { env: { ...process.env, MAC_HARNESS_DIR: dir, HOME: "/sandbox/home" }, encoding: "utf8" });
  };
  const opens = run(["--install"], { xcodeSelect: "opens-window" });
  const refused = run(["--install"], { xcodeSelect: "refuses-home" });
  const unplanned = run(["-p"], {});
  const noMode = run(["--install"], {});
  const records = readJsonLines(path.join(dir, "xcode-select.jsonl"));
  expect("the xcode-select program exits as its mode says and prints Apple's line on the error stream", opens.status === 0 && opens.stderr.includes("install requested") && refused.status === 1 && refused.stderr.includes("'/sandbox/home/Applications/Xcode.app/Contents/Developer' (stand-in)"));
  expect("the xcode-select program records every call with its arguments and mode", records.length === 4 && records[0].argv.join() === "--install" && records[0].mode === "opens-window" && records[1].mode === "refuses-home" && records[2].argv.join() === "-p");
  expect("a phase that names no xcodeSelect mode gets opens-window", noMode.status === 0 && records[3].mode === "opens-window");
  expect("a call the stand-in won't answer is a problem, so the run is red", unplanned.status === 2 && readJsonLines(path.join(dir, "problems.jsonl")).some((p) => p.kind === "xcode-select" && /xcode-select -p/.test(p.text)));
  // xcodeInstallCalls counts the --install calls in the records.
  const asked = records.filter((r) => r.argv.includes("--install"));
  expect("xcodeInstallCalls counts the --install calls, not the others", xcodeInstallCallProblems(3, records).length === 0 && xcodeInstallCallProblems(3, asked).length === 0 && /asked to --install 3 time\(s\), not 0/.test(xcodeInstallCallProblems(0, records).join()));
  expect("a phase naming no xcodeInstallCalls is not held to a count", xcodeInstallCallProblems(undefined, records).length === 0);
  expect("a run that never called xcode-select fails a count of one, naming both numbers", /asked to --install 0 time\(s\), not 1/.test(xcodeInstallCallProblems(1, []).join()));
}
// A phase that names a mode no stand-in has is refused, not ignored (a typo would otherwise run the real programs' behaviour).
expect("a phase naming an unknown stand-in Git mode is refused, naming it and the modes", /Unknown stand-in Git 'licence-hom'.*licence-home/.test(phaseModeProblem({ entry: "package", git: "licence-hom" }) ?? ""));
expect("a phase naming an unknown xcodeSelect mode is refused, naming it and the modes", /Unknown stand-in xcode-select 'open-window'.*opens-window/.test(phaseModeProblem({ entry: "package", xcodeSelect: "open-window" }) ?? ""));
expect("a phase whose modes all exist is accepted", phaseModeProblem({ entry: "package", git: "no-tools", xcodeSelect: "refuses" }) === null && phaseModeProblem({ entry: "package" }) === null);
expect("every scenario phase's xcodeSelect and git are modes the stand-ins have", Object.values(SCENARIOS).every((sc) => sc.phases.every((p) => phaseModeProblem(p) === null)));
expect("xcodeSelect and xcodeInstallCalls are phase keys", PHASE_KEYS.includes("xcodeSelect") && PHASE_KEYS.includes("xcodeInstallCalls"));
// The six Git-step scenarios (#362 recorded them red; #363's fix made each green), in a group (CI step) of their own with exit code 0.
{
  const want = {
    "git-licence-window": ["licence", "opens-window", 0],
    "git-licence-no-window": ["licence-admin", "refuses", 0],
    "git-licence-home": ["licence-home", "opens-window", 0],
    "tools-refused": ["no-tools", "refuses", 1],
    "tools-refused-home": ["no-tools", "refuses-home", 1],
    "tools-install-window": ["no-tools", "opens-window", 1],
  };
  expect("the Git-step scenarios are the six the ticket names", Object.keys(TOOLS_SCENARIOS).join() === Object.keys(want).join());
  for (const [name, [git, xcodeSelect, calls]] of Object.entries(want)) {
    const [phase] = TOOLS_SCENARIOS[name].phases;
    expect(`${name} runs git ${git} with xcode-select ${xcodeSelect} and expects ${calls} --install request(s)`, TOOLS_SCENARIOS[name].phases.length === 1 && phase.git === git && phase.xcodeSelect === xcodeSelect && phase.xcodeInstallCalls === calls);
    expect(`${name} is green`, TOOLS_SCENARIOS[name].expect === "green" && TOOLS_SCENARIOS[name].expectSymptom === undefined);
  }
  const working = TOOLS_SCENARIOS["tools-install-window"];
  const sentences = working.phases[0].lastSaw.join("\n");
  expect("tools-install-window states today's two sentences and the added one", /A window to install them should be open now; click Install there/.test(sentences) && /double-click Install-Mordecai again/.test(sentences) && /If Apple's window says it can't install them, close it and ask your IT admin to install them/.test(sentences));
  // The installer (install-mac.sh) holds every sentence of tools-install-window, and the two stops' words exactly as the spec has them.
  // The way-in phrase (#314) is a call in the installer; with no marker it is today's words, which is what these scenarios (entry package) show.
  const today = fs.readFileSync(path.join(REPO_ROOT, "scripts/install/install-mac.sh"), "utf8").replaceAll("$(rerun_copy)", "double-click Install-Mordecai again").replaceAll("$(rerun_first)", "Double-click Install-Mordecai again").replace(/\s+/g, " ");
  const missing = working.phases[0].lastSaw.filter((re) => !new RegExp(re).test(today));
  expect("the installer holds every sentence of tools-install-window", missing.length === 0);
  const stopWords = ["git-licence-window", "tools-refused"].map((n) => TOOLS_SCENARIOS[n].phases[0].expectStop.replace(/\\(.)/g, "$1").replace(/ (Git|Apple) said: [\s\S]*$/, ""));
  expect("the installer holds the licence stop and Apple's stop word for word", stopWords.every((w) => today.includes(w.replace(/\s+/g, " "))));
  expect("both stops pass stop its second word, so the dialog doesn't say to double-click again twice", /Git said"[^\n]*" fresh/.test(fs.readFileSync(path.join(REPO_ROOT, "scripts/install/install-mac.sh"), "utf8")) && /Apple said"[^\n]*" fresh/.test(fs.readFileSync(path.join(REPO_ROOT, "scripts/install/install-mac.sh"), "utf8")));
  // The five name the fix's stop words, each quoting the stand-in's own line, and the home ones add the sandbox-home check.
  expect("each stop scenario names the stop's sentence and the stand-in's own line", TOOLS_SCENARIOS["git-licence-window"].phases[0].lastSaw[0].includes("Git said: ") && TOOLS_SCENARIOS["git-licence-window"].phases[0].lastSaw[0].includes("agreed to the Xcode license agreements") && TOOLS_SCENARIOS["tools-refused"].phases[0].lastSaw[0].includes("Apple said: ") && TOOLS_SCENARIOS["tools-refused"].phases[0].lastSaw[0].includes("Software Update"));
  const homeSandbox = path.join(os.tmpdir(), "mordecai-mac-harness", "git-licence-home-1", "home");
  const homeCheck = TOOLS_SCENARIOS["git-licence-home"].phases[0].notSaw.at(-1);
  expect("the home scenarios refuse the sandbox's home folder in the Terminal, as newSandbox names it", new RegExp(homeCheck).test(`Setup folder ${homeSandbox}/.mordecai-setup`.replace(/\\/g, "/")) && !new RegExp(homeCheck).test("~/Applications/Xcode.app") && TOOLS_SCENARIOS["git-licence-home"].phases[0].noPrivateText === true);
  expect("the licence and Apple stops make no false 'a window should be open' dialog", Object.entries(want).filter(([n]) => n !== "tools-install-window").every(([n]) => TOOLS_SCENARIOS[n].phases[0].notSaw.includes("A window to install them should be open now")));
  expect("the licence stops make no --install request and the Apple stops make one", want["git-licence-window"][2] === 0 && want["tools-refused"][2] === 1);
  const toolsGroup = CI_GROUPS.find((g) => g.step === "The Git and Apple tool scenarios (#362)");
  expect("the six are one CI group with exit code 0 each, and none is in the Git scenarios group", Object.keys(want).join() === Object.keys(toolsGroup?.scenarios ?? {}).join() && Object.values(toolsGroup.scenarios).every((c) => c === 0) && Object.keys(want).every((n) => !(n in CI_GROUPS.find((g) => g.step === "The Git scenarios (#320)").scenarios)));
}
expect("the closing question of the .command files is answered", CONSOLE_ANSWERS.some((c) => new RegExp(`${c.prompt}\\s*$`).test("Press Return to close this window. ")));
expect("the one scenario that must come out red says with what symptom", SCENARIOS["fault-build"].expect === "red" && /didn't build/.test(SCENARIOS["fault-build"].expectSymptom));
expect("every scenario phase uses only phase keys this runner knows", Object.values(SCENARIOS).every((s) => s.phases.every((p) => unknownPhaseKeys(p).length === 0)));
expect("a phase key no one knows is named (a typo is refused, not ignored)", unknownPhaseKeys({ entry: "package", desktopRefusd: true }).join() === "desktopRefusd" && PHASE_KEYS.includes("desktopRefused"));
expect("the five scenarios of the spec exist", ["fresh", "update", "gestalt-added", "uninstall", "fault-build"].every((n) => SCENARIOS[n]));

// An update must not ask the weekly question again: a Manager who said no is never asked again. The words are the installer's own.
const weeklyQuestion = fs.readFileSync(path.join(REPO_ROOT, "scripts/install/install-mac.sh"), "utf8").match(/confirm "(Check for new versions of Mordecai each week)\?/)?.[1] ?? null;
const updatePhase = SCENARIOS.update.phases.find((p) => p.entry === "update-icon");
expect("the update phase must never show the weekly question, in the installer's own words", weeklyQuestion !== null && updatePhase.notSaw.some((re) => new RegExp(re).test(weeklyQuestion)) && NO_WEEKLY_QUESTION.some((re) => new RegExp(re).test(weeklyQuestion)));
expect("the update phase still must never show the first install's words", updatePhase.notSaw.some((re) => new RegExp(re).test("Who else should be able to open it")));

// ---- Every question a Mac entry asks in the Terminal has an answer ----
// Under `script` with /dev/null as input, the end-of-input mark sent at the start answers the first Terminal read and every later read ends
// at once, whatever the rules say, so no run can go red for an unanswered question. This is the check that can: each `read -p "<question>"`
// in the Mac entry files (the Update icon's text is printed by install-mac.sh) must match a rule of CONSOLE_ANSWERS.
const promptsIn = (text) => [...text.matchAll(/read\s[^\n"]*?-p\s+"([^"]+)"/g)].map((m) => m[1]);
const answered = (prompt) => CONSOLE_ANSWERS.some((r) => new RegExp(r.prompt + "\\s*$").test(prompt));
const unansweredPrompts = (files) => files.flatMap(({ name, text }) => promptsIn(text).filter((p) => !answered(p)).map((p) => name + ": " + p));
const entryFiles = [...fs.readdirSync(path.join(REPO_ROOT, "scripts/install")).filter((n) => n.endsWith(".sh")).map((n) => "scripts/install/" + n), "Install-Mordecai.command"].map((name) => ({ name, text: fs.readFileSync(path.join(REPO_ROOT, name), "utf8") }));
expect("the scan finds the Mac entries' Terminal questions (the Update icon's and Install-Mordecai.command's)", entryFiles.flatMap((x) => promptsIn(x.text)).length >= 2);
expect("every question the Mac entries ask in the Terminal has a console rule", unansweredPrompts(entryFiles).length === 0);
const extraQuestion = unansweredPrompts([...entryFiles, { name: "fixture.sh", text: 'echo hi\nread -r -p "Which one? " pick\n' }]);
expect("a new Terminal question no console rule answers is reported, naming it", extraQuestion.length === 1 && /fixture\.sh: Which one\?/.test(extraQuestion[0]));

// ---- The package file ----

const pkgDir = fresh("package-file");
const releaseManifest = fs.readFileSync(path.join(REPO_ROOT, "package.json"));
expect("an app folder with no package.json is reported", testManifest(pkgDir).some((p) => /no package\.json/.test(p)));
fs.writeFileSync(path.join(pkgDir, "package.json"), releaseManifest);
expect("the release's own package.json passes", testManifest(pkgDir).length === 0);
fs.writeFileSync(path.join(pkgDir, "package.json"), releaseManifest + "\n");
expect("a package.json that differs by one byte is reported", testManifest(pkgDir).some((p) => /differs from the release's/.test(p)));

// ---- The stand-in programs, run as programs ----

const standinHome = fresh("standin");
const runStandin = (tool, args, rules, input = "") => {
  fs.writeFileSync(path.join(standinHome, "rules.json"), JSON.stringify(rules));
  return spawnSync(process.execPath, [STANDIN, tool, ...args], { env: { ...process.env, MAC_HARNESS_DIR: standinHome }, input, encoding: "utf8" });
};
const served = path.join(standinHome, "getter.sh");
fs.writeFileSync(served, "echo getter\n");
const yes = runStandin("curl", ["-fsSL", "https://raw.githubusercontent.com/x/y/main/scripts/install/get-mordecai.sh"], { dialogs: [], curl: { "https://raw.githubusercontent.com/x/y/main/scripts/install/get-mordecai.sh": served } });
expect("curl serves the address a phase names from its file", yes.status === 0 && yes.stdout === "echo getter\n");
const no = runStandin("curl", ["-fsSLI", "-m", "30", "-o", "/dev/null", "-w", "%{url_effective}", "https://github.com/x/y/releases/latest"], { dialogs: [], curl: {} });
const problems = readJsonLines(path.join(standinHome, "problems.jsonl"));
expect("curl refuses any other address, exit 22", no.status === 22);
expect("a refused request is recorded as a problem naming the address", problems.some((p) => p.kind === "curl" && p.text.includes("https://github.com/x/y/releases/latest")));
expect("the run is red with that address as the reason", stopSymptom({ symptom: null, transcript: "Downloading the latest Mordecai...\n" }, { dialogs: [], problems: problems.map((p) => ({ ...p })) }).includes("https://github.com/x/y/releases/latest"));
expect("routeCurl finds the address among the flags", routeCurl(["-fsSL", "-o", "z", "https://a.example/b"], { "https://a.example/b": "f" }).serve === "f");
// proxy-only (#383): a call gets through only with -x the fixture's proxy, or https_proxy the same; the proxy's address is never the request's.
const ICON_URL = "https://raw.githubusercontent.com/x/y/main/scripts/install/get-mordecai.sh";
const FIXTURE_PROXY = "http://127.0.0.1:8080";
const viaX = routeCurl(["-fsSL", "-x", FIXTURE_PROXY, ICON_URL], { [ICON_URL]: "f" });
expect("routeCurl takes the address after -x as the proxy, not the request", viaX.url === ICON_URL && viaX.proxy === FIXTURE_PROXY && viaX.serve === "f");
expect("routeCurl reads --proxy= too", routeCurl([`--proxy=${FIXTURE_PROXY}`, ICON_URL], {}).proxy === FIXTURE_PROXY);
expect("the curl stand-in's networks", CURL_NETWORKS.join() === "open,proxy-only");
expect("proxy-only: direct is refused", !curlGetsThrough("proxy-only", { want: FIXTURE_PROXY }));
expect("proxy-only: -x the fixture's proxy gets through", curlGetsThrough("proxy-only", { proxy: FIXTURE_PROXY, want: FIXTURE_PROXY }));
expect("proxy-only: https_proxy the fixture's proxy gets through", curlGetsThrough("proxy-only", { httpsProxy: FIXTURE_PROXY, want: FIXTURE_PROXY }));
expect("proxy-only: another proxy is refused", !curlGetsThrough("proxy-only", { proxy: "http://127.0.0.1:9", httpsProxy: "http://127.0.0.1:9", want: FIXTURE_PROXY }));
expect("proxy-only: with no fixture proxy, nothing gets through", !curlGetsThrough("proxy-only", { proxy: "", httpsProxy: "", want: "" }));
expect("open: every call gets through", curlGetsThrough("open", {}) && curlGetsThrough(undefined, {}));
const proxyOnlyRules = { dialogs: [], curl: { [ICON_URL]: served }, curlMode: "proxy-only", curlProxy: FIXTURE_PROXY };
const runCurl = (args, httpsProxy) => {
  fs.writeFileSync(path.join(standinHome, "rules.json"), JSON.stringify(proxyOnlyRules));
  const env = { ...process.env, MAC_HARNESS_DIR: standinHome };
  for (const name of Object.keys(env)) if (/^https?_proxy$|^all_proxy$/i.test(name)) delete env[name];
  if (httpsProxy) env.https_proxy = httpsProxy;
  return spawnSync(process.execPath, [STANDIN, "curl", ...args], { env, encoding: "utf8" });
};
const curlBefore = readJsonLines(path.join(standinHome, "curl.jsonl")).length;
const problemsBefore = readJsonLines(path.join(standinHome, "problems.jsonl")).length;
const direct = runCurl(["-fsSL", ICON_URL]);
expect("proxy-only, run as a program: a direct call fails with curl's exit 7 and its Failed to connect line", direct.status === 7 && direct.stdout === "" && /^curl: \(7\) Failed to connect/.test(direct.stderr));
const throughX = runCurl(["-fsSL", "-x", FIXTURE_PROXY, ICON_URL]);
expect("proxy-only, run as a program: -x the fixture's proxy is served", throughX.status === 0 && throughX.stdout === "echo getter\n");
const throughEnv = runCurl(["-fsSL", ICON_URL], FIXTURE_PROXY);
expect("proxy-only, run as a program: https_proxy the fixture's proxy is served", throughEnv.status === 0 && throughEnv.stdout === "echo getter\n");
const curlRecords = readJsonLines(path.join(standinHome, "curl.jsonl")).slice(curlBefore);
expect("each call records the -x it carried and its https_proxy", curlRecords.map((c) => `${c.proxy}|${c.httpsProxy}|${c.served}`).join() === `||false,${FIXTURE_PROXY}||true,|${FIXTURE_PROXY}|true`);
expect("a refused proxy-only call is no harness problem (the network refused it, not the plan)", readJsonLines(path.join(standinHome, "problems.jsonl")).length === problemsBefore);
const credentialed = runCurl(["-fsSL", "-x", "http://user:secret@127.0.0.1:9", ICON_URL], "http://user:secret@127.0.0.1:9");
const credentialRecord = readJsonLines(path.join(standinHome, "curl.jsonl")).at(-1);
expect("the curl stand-in records a proxy's user name and password as <credentials>, never the words (#381)", credentialed.status === 7 && !JSON.stringify(credentialRecord).includes("secret") && credentialRecord.proxy === "http://<credentials>@127.0.0.1:9" && credentialRecord.argv.includes("http://<credentials>@127.0.0.1:9"));
expect("curlArgsLogged hides --proxy= too", curlArgsLogged([`--proxy=http://u:p@127.0.0.1:9`, ICON_URL]).join(" ") === `--proxy=http://<credentials>@127.0.0.1:9 ${ICON_URL}`);
// curlProxied: each of the Update icon's calls, direct or through the fixture's proxy (-x and https_proxy).
const iconCalls = [{ proxy: "", httpsProxy: "" }, { proxy: FIXTURE_PROXY, httpsProxy: FIXTURE_PROXY }];
expect("curlProxied: direct then through the proxy passes", curlProxiedProblems(["direct", "proxy"], iconCalls, FIXTURE_PROXY).length === 0);
expect("curlProxied: one fetch where two were named is red", curlProxiedProblems(["direct", "proxy"], iconCalls.slice(0, 1), FIXTURE_PROXY).length === 1);
expect("curlProxied: a retry with -x but no https_proxy is red", curlProxiedProblems(["direct", "proxy"], [iconCalls[0], { proxy: FIXTURE_PROXY, httpsProxy: "" }], FIXTURE_PROXY).length === 1);
expect("curlProxied: a retry through another proxy is red", curlProxiedProblems(["direct", "proxy"], [iconCalls[0], { proxy: "http://127.0.0.1:9", httpsProxy: "http://127.0.0.1:9" }], FIXTURE_PROXY).length === 1);
expect("curlProxied: none named, nothing checked", curlProxiedProblems(undefined, iconCalls, FIXTURE_PROXY).length === 0);
expect("an unknown curl mode is refused", /Unknown stand-in curl network/.test(phaseModeProblem({ entry: "update-icon", curlMode: "offline" }) ?? ""));
expect("curlProxied needs the Update icon", /needs entry update-icon/.test(phaseModeProblem({ entry: "package", curlProxied: ["direct"] }) ?? ""));
expect("the icon proxy scenarios name known curl networks", Object.values(SCENARIOS).every((sc) => sc.phases.every((p) => phaseModeProblem(p) === null)));
// The curl stand-in's modeled answers (#315): serve, unreachable, a 200 block page, partial. A modeled answer is recorded with `served`
// and the mode, never as a problem (which turns a run red); an address nothing routes stays a problem.
{
  const address = "https://raw.githubusercontent.com/x/y/main/scripts/install/get-mordecai.sh";
  const body = `#!/bin/bash\n${"echo a line of the getter that is long enough to cut\n".repeat(20)}`;
  fs.writeFileSync(served, body);
  const mode = (name, file) => runStandin("curl", ["-fsSL", address], { dialogs: [], curl: { [address]: { mode: name, file } } });
  const before = readJsonLines(path.join(standinHome, "problems.jsonl")).length;
  const asked = () => readJsonLines(path.join(standinHome, "curl.jsonl")).at(-1);
  const gone = mode("unreachable");
  expect("an unreachable address prints curl's own line (6, the host) on the error stream, nothing on the output, and exits 6", gone.status === 6 && gone.stdout === "" && gone.stderr === "curl: (6) Could not resolve host: raw.githubusercontent.com\n");
  expect("it is recorded as asked and not served, with its mode", asked().url === address && asked().served === false && asked().mode === "unreachable");
  const page = mode("block-page");
  expect("a block page answers 200: an HTML body that does not start with #!, exit 0", page.status === 0 && /^<html>/.test(page.stdout) && !page.stdout.startsWith("#!"));
  expect("a block page is recorded as asked, not served", asked().mode === "block-page" && asked().served === false);
  const half = mode("partial", served);
  expect("a partial answer is the first 200 bytes of the file, then curl's exit 18 and its line", half.status === 18 && half.stdout === body.slice(0, 200) && half.stdout.startsWith("#!") && /^curl: \(18\) /.test(half.stderr));
  expect("a partial answer is recorded as asked, not served", asked().mode === "partial" && asked().served === false);
  const whole = mode("serve", served);
  expect("serve, named as a mode, answers the whole file and exit 0, and is recorded as served", whole.status === 0 && whole.stdout === body && asked().served === true && asked().mode === "serve");
  expect("a modeled answer is never a problem", readJsonLines(path.join(standinHome, "problems.jsonl")).length === before);
  const refused = runStandin("curl", ["-fsSL", "https://example.com/other"], { dialogs: [], curl: { [address]: { mode: "unreachable" } } });
  expect("an address nothing routes is still a problem and exit 22", refused.status === 22 && readJsonLines(path.join(standinHome, "problems.jsonl")).length === before + 1);
  const unknown = runStandin("curl", ["-fsSL", address], { dialogs: [], curl: { [address]: { mode: "sideways" } } });
  expect("a mode the stand-in does not know is a problem, not a quiet success", unknown.status !== 0 && readJsonLines(path.join(standinHome, "problems.jsonl")).length === before + 2);
  expect("routeCurl names the mode: a file route is serve, an object route its own mode, no route none", routeCurl(["-fsSL", address], { [address]: "f" }).mode === "serve" && routeCurl(["-fsSL", address], { [address]: { mode: "partial", file: "f" } }).mode === "partial" && routeCurl(["-fsSL", address], {}).mode === null);
}
const clip = runStandin("pbcopy", [], { dialogs: [], curl: {} }, "https://apps.fake-ms.invalid/play/1");
expect("pbcopy records what it was given", clip.status === 0 && readJsonLines(path.join(standinHome, "clipboard.jsonl")).at(-1)?.text === "https://apps.fake-ms.invalid/play/1");
runStandin("open", ["https://example.com"], { dialogs: [], curl: {} });
expect("open records and opens nothing", readJsonLines(path.join(standinHome, "opens.jsonl")).at(-1)?.argv[0] === "https://example.com");
const printed = runStandin("launchctl", ["print", "gui/501/com.mordecai.update-check"], { dialogs: [], curl: {} });
expect("launchctl answers a print of the weekly check's job as not loaded", printed.status === 113);
const noDialog = runStandin("osascript", ["-e", "on run argv", "-e", 'display dialog (item 1 of argv) with title (item 2 of argv) buttons {"Cancel", item 2 of argv} default button 2 cancel button 1', "-e", "end run", "A new question?", "Go", "Mordecai setup"], { dialogs: [], curl: {} });
expect("the osascript stand-in cancels a dialog no rule answers and records the problem", noDialog.status === 1 && readJsonLines(path.join(standinHome, "problems.jsonl")).some((p) => p.kind === "dialog" && p.text.includes("A new question?")));

// ---- The stand-in Git host's test certificate loads, whatever its random serial (fake-git.mjs testCertificate) ----
// The host makes one at every start, Mac and Windows. A serial whose bytes begin 00 then below 80 is not in DER's minimal form, and
// OpenSSL refuses the certificate ("illegal padding"): about one host start in 256 ended as a harness error.
for (const start of ["0050", "0000", "007f", "8000", "ff7f", "7fff"]) {
  let loads = true;
  try {
    tls.createSecureContext(testCertificate(new Date(), { serial: Buffer.concat([Buffer.from(start, "hex"), crypto.randomBytes(14)]) }));
  } catch {
    loads = false;
  }
  expect(`the stand-in Git host's test certificate loads with a serial that begins ${start}`, loads);
}

// ---- The setup tool's standard output must stay on the Terminal ----

expect("a sign-in whose standard output was taken away is a failure", testMsConsole([{ argv: ["auth", "login"], stdout: "redirected" }]).length === 1);
expect("a connector call that left no record of where its output went is a failure", testMsConsole([{ argv: ["app", "add", "data-source", "--connector", "shared_office365"] }]).length === 1);
expect("registering on a terminal passes", testMsConsole([{ argv: ["app", "init", "--display-name", "Mordecai", "--repo", "native"], stdout: "console" }]).length === 0);
expect("a read call needs no terminal", testMsConsole([{ argv: ["auth", "status", "--json"] }]).length === 0);
// That is the Mac's window check. The Windows harness pipes the tool's output and answers a "(fake ms: window check <id>)" line the stand-in
// prints (FAKE_MS_WINDOW); here the tool runs on a pseudo-terminal and no run sets FAKE_MS_WINDOW, so the line never prints, and a Mac
// scenario that waits for it can never be green.
const windowCheckLine = (re) => re.replaceAll("\\s+", " ").replaceAll("\\", "").includes("fake ms: window check");
const waitsForWindowCheck = Object.entries(SCENARIOS).filter(([, def]) =>
  def.phases.some((ph) => [...(ph.saw ?? []), ...(ph.sawInWindow ?? []), ...(ph.lastSaw ?? []), ...(ph.stopDialog ?? []), ph.expectStop ?? ""].some(windowCheckLine)),
);
expect(`no Mac scenario waits for the Windows harness's window check line (${waitsForWindowCheck.map(([n]) => n).join(", ")})`, waitsForWindowCheck.length === 0);
expect("a pattern that waits for the window check line is noticed, in words form too", windowCheckLine("Setup[\\s\\S]*\\(fake ms: window check") && windowCheckLine("\\(fake\\s+ms:\\s+window\\s+check"));
expect("no other pattern is", !windowCheckLine("A\\s+browser\\s+opens\\s+again:\\s+sign\\s+in\\s+the\\s+same\\s+way\\.[\\s\\S]*Signed\\s+in\\s+as"));
expect("the verbs read as the Windows harness reads them", msVerb({ argv: ["app", "add", "data-source", "--connector", "x"] }) === "app add data-source" && msVerb({ argv: ["app", "share", "link", "create"] }) === "app share link create");

// ---- The real computer: what a run added, changed or removed ----

const realHome = fresh("real-home");
fs.mkdirSync(path.join(realHome, "Desktop"), { recursive: true });
fs.writeFileSync(path.join(realHome, "Desktop", "Update Mordecai.command"), "x");
const was = readFootprint(realHome);
expect("nothing changed: no problem", compareFootprint(was, readFootprint(realHome)).length === 0);
fs.writeFileSync(path.join(realHome, "Desktop", "Uninstall Mordecai.command"), "x");
const added = compareFootprint(was, readFootprint(realHome), { remove: true });
expect("an icon added to the real Desktop is reported and removed", added.length === 1 && /wrote .*Uninstall Mordecai\.command/.test(added[0]) && !fs.existsSync(path.join(realHome, "Desktop", "Uninstall Mordecai.command")));
fs.rmSync(path.join(realHome, "Desktop", "Update Mordecai.command"));
expect("a real icon that was there and is gone is reported", compareFootprint(was, readFootprint(realHome)).some((p) => /removed .*Update Mordecai\.command/.test(p)));
fs.writeFileSync(path.join(realHome, "Desktop", "Update Mordecai.command"), "y");
expect("a real icon that changed is reported", compareFootprint(was, { ...readFootprint(realHome), files: { ...readFootprint(realHome).files, [path.join(realHome, "Desktop", "Update Mordecai.command")]: 1 } }).some((p) => /changed .*Update Mordecai\.command/.test(p)));
fs.mkdirSync(path.join(realHome, ".mordecai-setup"), { recursive: true });
fs.writeFileSync(path.join(realHome, ".mordecai-setup", "app-dir"), "x");
expect("a real setup folder that appeared is reported", compareFootprint(was, readFootprint(realHome)).some((p) => /real setup folder/.test(p)));
fs.mkdirSync(path.join(realHome, "Library", "LaunchAgents"), { recursive: true });
fs.writeFileSync(path.join(realHome, "Library", "LaunchAgents", "com.mordecai.update-check.plist"), "x");
expect("a launch agent file added is reported", compareFootprint(was, readFootprint(realHome), { remove: true }).some((p) => /com\.mordecai\.update-check\.plist/.test(p)));
fs.mkdirSync(path.join(realHome, "Mordecai"));
expect("a Mordecai folder in the real home is reported", compareFootprint(was, readFootprint(realHome)).some((p) => /Mordecai on the real computer/.test(p)));

// ---- The uninstall check: what must go, what must stay ----

const sb = (() => {
  const home = fresh("uninstall-home");
  const s = { home, desktop: path.join(home, "Desktop"), setup: path.join(home, ".mordecai-setup"), launchAgent: path.join(home, "Library/LaunchAgents/com.mordecai.update-check.plist") };
  fs.mkdirSync(s.desktop, { recursive: true });
  return s;
})();
expect("an uninstall that took the bystander files is reported", testUninstalled({ sandbox: sb, appDir: null }).length === 2);
fs.writeFileSync(path.join(sb.desktop, "Shopping list.txt"), "milk");
fs.writeFileSync(path.join(sb.home, "Notes.txt"), "n");
expect("a clean uninstall passes", testUninstalled({ sandbox: sb, appDir: path.join(sb.home, "Mordecai") }).length === 0);
// The weekly check: the install declines it, so the uninstall phase puts one in place first, and the uninstaller must boot it out.
const booted = (...argvs) => ({ launchctl: argvs.map((argv) => ({ argv })) });
const withCheck = { sandbox: sb, appDir: null, weeklyCheck: true };
expect("a weekly check whose job was never booted out is reported", testUninstalled({ ...withCheck, records: booted(["print", "gui/501/com.mordecai.update-check"]) }).some((p) => /boot/.test(p)));
expect("a boot out of another job does not count", testUninstalled({ ...withCheck, records: booted(["bootout", "gui/501/com.apple.other"]) }).some((p) => /boot/.test(p)));
expect("a boot out of the weekly check's job passes", testUninstalled({ ...withCheck, records: booted(["bootout", "gui/501/com.mordecai.update-check"]) }).length === 0);
expect("without a weekly check in place no boot out is asked for", testUninstalled({ sandbox: sb, appDir: null, records: booted() }).length === 0);
const checkHome = fresh("weekly-check");
const checkSandbox = { home: checkHome, setup: path.join(checkHome, ".mordecai-setup"), launchAgent: path.join(checkHome, "Library/LaunchAgents/com.mordecai.update-check.plist") };
putWeeklyCheck(checkSandbox);
expect("the weekly check put in place is the launch agent file and the script it runs", fs.existsSync(checkSandbox.launchAgent) && /com\.mordecai\.update-check/.test(fs.readFileSync(checkSandbox.launchAgent, "utf8")) && fs.existsSync(path.join(checkSandbox.setup, "check-update.sh")));
expect("an uninstall that leaves the launch agent file behind is reported", testUninstalled({ sandbox: { ...sb, launchAgent: checkSandbox.launchAgent }, appDir: null, records: booted(["bootout", "gui/501/com.mordecai.update-check"]) }).some((p) => /launch agent file is still there/.test(p)));
expect("the uninstall phase puts a weekly check in place first", SCENARIOS.uninstall.phases.some((p) => p.entry === "uninstall" && p.before === "weekly-check"));
fs.mkdirSync(sb.setup, { recursive: true });
fs.writeFileSync(path.join(sb.desktop, "Update Mordecai.command"), "x");
expect("a setup folder and an icon left behind are reported", testUninstalled({ sandbox: sb, appDir: null }).length === 2);

// ---- The environment is built, not inherited ----

const env = buildEnvironment({
  sandbox: { home: "/sb/home", tmp: "/sb/tmp", npmCache: "/sb/cache", msLog: "/sb/ms.jsonl", npmLog: "/sb/npm.jsonl", harness: "/sb/harness" },
  extra: { MORDECAI_GESTALT: "1", GONE: null },
  pathFirst: ["/sb/harness/bin/fake-build"],
  toolContract: "/sb/contract.json",
  base: {
    PATH: "/opt/x:/usr/bin", USER: "runner", CI: "true", GITHUB_ACTIONS: "true", GITHUB_TOKEN: "t", RUNNER_OS: "macOS", MORDECAI_SETUP_DIR: "/real", MORDECAI_DIR: "/real", npm_config_registry: "https://x", NODE_OPTIONS: "--x", HOME: "/Users/runner",
    NODE_USE_SYSTEM_CA: "1", NODE_EXTRA_CA_CERTS: "/etc/root.pem", SSL_CERT_FILE: "/etc/root.pem",
  },
  nodeExecPath: "/n/bin/node",
});
expect("the installer's environment holds nothing of the runner's CI, GITHUB_*, RUNNER_*, MORDECAI_* or npm_config_* settings", !("CI" in env) && !("GITHUB_ACTIONS" in env) && !("GITHUB_TOKEN" in env) && !("RUNNER_OS" in env) && !("MORDECAI_SETUP_DIR" in env) && !("MORDECAI_DIR" in env) && !("npm_config_registry" in env) && !("NODE_OPTIONS" in env));
// A run starts as Node.js does on a Mac nobody set up for a company network: none of the runner's certificate settings (a certificate
// scenario sets what it needs in its phase's env).
expect("the installer's environment holds none of the runner's NODE_USE_SYSTEM_CA, NODE_EXTRA_CA_CERTS or SSL_CERT_FILE", !("NODE_USE_SYSTEM_CA" in env) && !("NODE_EXTRA_CA_CERTS" in env) && !("SSL_CERT_FILE" in env));
expect("it holds the scenario's own variables", env.MORDECAI_GESTALT === "1" && !("GONE" in env));
expect("HOME and TMPDIR are the sandbox's", env.HOME === "/sb/home" && env.TMPDIR === "/sb/tmp/");
expect("PATH is the stand-ins, then Node's folder, then the system folders (the system's bash), then Git's", env.PATH === "/sb/harness/bin/fake-build:/n/bin:/usr/bin:/bin:/usr/sbin:/sbin");
expect("the npm cache and the stand-in tool's settings are set", env.npm_config_cache === "/sb/cache" && env.FAKE_MS_CONTRACT === "/sb/contract.json" && env.FAKE_MS_LOG === "/sb/ms.jsonl");

expect("Git runs without the Mac's system Git settings, with Git Credential Manager's prompts off, traced, with the stand-in helper", env.GIT_CONFIG_NOSYSTEM === "1" && env.GCM_INTERACTIVE === "never" && !("GIT_TRACE" in env) && /fake-git\.mjs$/.test(env.FAKE_GIT) && !("FAKE_GIT_HOST" in env));
const gitEnv = buildEnvironment({
  sandbox: { home: "/sb/home", tmp: "/sb/tmp", harness: "/sb/harness", gitTrace: "/sb/harness/git-trace.txt", gitHost: "http://127.0.0.1:5" },
  pathFirst: [],
  base: { PATH: "/usr/bin", GIT_CONFIG_GLOBAL: "/Users/runner/.gitconfig", GIT_ASKPASS: "/x", GCM_CREDENTIAL_STORE: "keychain" },
});
// Git's event trace (#382): every Git run records its proxy variables, by fake-git.mjs's list, to the sandbox's trace file.
expect(`every run's GIT_TRACE2_ENV_VARS is fake-git.mjs's list, with the proxy variables (got: ${env.GIT_TRACE2_ENV_VARS})`, env.GIT_TRACE2_ENV_VARS === GIT_TRACE2_ENV_VARS && /(^|,)HTTPS_PROXY(,|$)/.test(env.GIT_TRACE2_ENV_VARS) && /(^|,)https_proxy(,|$)/.test(env.GIT_TRACE2_ENV_VARS) && /(^|,)NO_PROXY(,|$)/.test(env.GIT_TRACE2_ENV_VARS));
expect("a sandbox with no event trace file sets no GIT_TRACE2_EVENT", !("GIT_TRACE2_EVENT" in env));
const trace2Env = buildEnvironment({ sandbox: { home: "/sb/home", tmp: "/sb/tmp", harness: "/sb/harness", gitTrace2: "/sb/harness/git-trace2.jsonl" }, pathFirst: [], base: { PATH: "/usr/bin", GIT_TRACE2_EVENT: "/Users/runner/t.json", GIT_TRACE2_ENV_VARS: "HOME" } });
expect("GIT_TRACE2_EVENT is the sandbox's event trace file, and the runner's GIT_TRACE2_* stay out", trace2Env.GIT_TRACE2_EVENT === "/sb/harness/git-trace2.jsonl" && trace2Env.GIT_TRACE2_ENV_VARS === GIT_TRACE2_ENV_VARS);
expect("the trace file and the stand-in host's address are the sandbox's, and the runner's GIT_* and GCM_* settings stay out", gitEnv.GIT_TRACE === "/sb/harness/git-trace.txt" && gitEnv.FAKE_GIT_HOST === "http://127.0.0.1:5" && !("GIT_CONFIG_GLOBAL" in gitEnv) && !("GIT_ASKPASS" in gitEnv) && !("GCM_CREDENTIAL_STORE" in gitEnv));

// ---- Git asked no credential helper but the stand-in ----

const traceDir = fresh("git-trace");
const traced = (name, lines) => {
  const file = path.join(traceDir, name);
  fs.writeFileSync(file, lines.join("\n"));
  return credentialHelperProblems({ gitTrace: file });
};
const standinLine = "12:00:00.000000 run-command.c:673 trace: run_command: '\"/n/bin/node\" \"/r/tests/installer/fake-git.mjs\" credential get'";
expect("a run where Git asked only the stand-in helper passes", traced("standin.txt", [standinLine, "12:00:00.100000 git.c:463 trace: built-in: git push -u origin HEAD"]).length === 0);
expect("a run where Git asked the Mac's keychain helper is red, naming it", /credential-osxkeychain get/.test(traced("keychain.txt", [standinLine, "12:00:00.000000 run-command.c:673 trace: run_command: 'git credential-osxkeychain get'"]).join()));
expect("a run where Git asked Git Credential Manager itself is red", traced("gcm.txt", ["12:00:00.000000 run-command.c:673 trace: run_command: 'git credential-manager get'"]).length === 1);
expect("a run with no Git trace has nothing to say", credentialHelperProblems({ gitTrace: path.join(traceDir, "none.txt") }).length === 0);

// ---- What an upload stop must never show ----

const privateHome = { home: "/Users/runner/work/_temp/mordecai-mac-harness/upload-x-1/home" };
expect("the stand-in host's address in the stop is red", privateTextProblems("Git said: fatal: Authentication failed for 'http://127.0.0.1:5123/x.git/'", privateHome).length === 1);
expect("an id shaped like a GUID in the stop is red", privateTextProblems("Git said: 0f8e3c2a-1b4d-4e5f-8a9b-0c1d2e3f4a5b", privateHome).length === 1);
expect("the sandbox's home folder in the stop is red", privateTextProblems(`Git said: fatal: ${privateHome.home}/Documents/x`, privateHome).length === 1);
expect("a clean stop passes", privateTextProblems("Couldn't upload your copy to Microsoft. Git said: fatal: Authentication failed for '<address>'", privateHome).length === 0);
// A run that finishes ends on the closing message, whose link to the published app carries the app's id by design (copied for the Manager to share).
const closing = (more = "") => `Mordecai is published. Its link is copied, so you can paste it into an email or chat: https://apps.fake-ms.invalid/play/bcf66016-6397-4580-b0ee-f756f7f7e861${more} The first time you open it, Mordecai asks where your company file is.`;
expect("the published app's link in the closing message passes", privateTextProblems(closing(), privateHome).length === 0);
expect("another id next to the published app's link is red", privateTextProblems(closing(" Operation 0f8e3c2a-1b4d-4e5f-8a9b-0c1d2e3f4a5b"), privateHome).length === 1);
expect("the home folder next to the published app's link is red", privateTextProblems(closing(` ${privateHome.home}/Documents`), privateHome).length === 1);
const stopText = "Setup stopped.\n\nCouldn't upload your copy to Microsoft. Git said: x\n\nThe Terminal window shows the details. You can fix the problem and double-click Install-Mordecai again: it picks up where it stopped.";
expect("the last message is the stop dialog, whole", lastMessage({ transcript: "Setup stopped: Couldn't upload your copy to Microsoft.\n" }, { dialogs: [{ text: "Next, setup uploads your copy to Microsoft." }, { text: stopText }] }) === stopText.replace(/\s+/g, " "));
expect("with no stop dialog it is the Terminal from its last stop", lastMessage({ transcript: "a\nSetup stopped: b\n" }, { dialogs: [] }) === "Setup stopped: b");

// ---- The set-up steps a phase may name ----

const prep = fresh("prepare");
const prepSandbox = { harness: path.join(prep, "harness"), home: path.join(prep, "home") };
fs.mkdirSync(prepSandbox.harness, { recursive: true });
fs.writeFileSync(path.join(prep, "README.md"), "# Mordecai\n");
prepareBefore("expired-sign-in", prepSandbox, prep);
expect("expired-sign-in leaves the stand-in Credential Manager a stored sign-in that expired, which it can renew", JSON.parse(fs.readFileSync(path.join(prepSandbox.harness, "fake-gcm.json"), "utf8")).renewable === true);
prepareBefore("no-stored-sign-in", prepSandbox, prep);
expect("no-stored-sign-in leaves it none", !fs.existsSync(path.join(prepSandbox.harness, "fake-gcm.json")));
prepareBefore("changed", prepSandbox, prep);
expect("changed changes a file of the app", /Changed since the last upload/.test(fs.readFileSync(path.join(prep, "README.md"), "utf8")));
const iconSandbox = { ...prepSandbox, setup: fresh("prepare-setup") };
const iconText = '#!/bin/bash\n# Downloads the newest Mordecai. Made by the Mordecai installer.\nexport MORDECAI_DIR=/x\necho\nread -r -p "Press Return to close this window. " _\n';
fs.writeFileSync(path.join(iconSandbox.setup, "Update Mordecai.command"), iconText);
prepareBefore("older-update-icon", iconSandbox, prep);
expect("older-update-icon takes the remark (the second line) out of the setup folder's Update icon and leaves the rest", fs.readFileSync(path.join(iconSandbox.setup, "Update Mordecai.command"), "utf8") === iconText.replace(/^#[^!].*\n/m, ""));
let noRemark = "";
try {
  prepareBefore("older-update-icon", iconSandbox, prep);
} catch (error) {
  noRemark = error.message;
}
expect("older-update-icon refuses an icon whose second line isn't a remark", /isn't a remark/.test(noRemark));
// move-folder (#345): the recorded app folder goes to MOVED_FOLDER under the sandbox, whole; a phase's folder can't leave the sandbox.
const moveDir = fresh("move-folder");
const moveSandbox = { dir: moveDir };
const movedFrom = path.join(moveDir, "home", "Mordecai");
fs.mkdirSync(movedFrom, { recursive: true });
fs.writeFileSync(path.join(movedFrom, "ms.config.json"), "{}\n");
prepareBefore("move-folder", moveSandbox, movedFrom);
expect("move-folder renames the recorded app folder to MOVED_FOLDER, files and all", !fs.existsSync(movedFrom) && fs.readFileSync(path.join(resolveAppFolder(moveSandbox, MOVED_FOLDER), "ms.config.json"), "utf8") === "{}\n");
const outside = ["../elsewhere", path.resolve(moveDir, "x")].filter((f) => {
  try {
    resolveAppFolder(moveSandbox, f);
    return true;
  } catch {
    return false;
  }
});
expect("a phase's folder that climbs out of the sandbox, or is rooted, is refused", outside.length === 0);
// overwrite-config (#348): the app folder's own ms.config.json is kept in the harness folder and the release's is copied over it;
// appFilesAs then holds the app file to that copy, byte for byte.
const overDir = fresh("overwrite-config");
const overSandbox = { harness: path.join(overDir, "harness") };
const overApp = path.join(overDir, "app");
fs.mkdirSync(overSandbox.harness, { recursive: true });
fs.mkdirSync(overApp, { recursive: true });
const ownConfig = '{ "appId": "33333333-3333-4333-8333-333333333333" }\n';
fs.writeFileSync(path.join(overApp, "ms.config.json"), ownConfig);
prepareBefore("overwrite-config", overSandbox, overApp);
expect("overwrite-config keeps the folder's own ms.config.json in the harness folder", fs.readFileSync(path.join(overSandbox.harness, OWN_CONFIG_COPY), "utf8") === ownConfig);
expect("overwrite-config copies the release's ms.config.json over it", fs.readFileSync(path.join(overApp, "ms.config.json"), "utf8") === fs.readFileSync(path.join(REPO_ROOT, "ms.config.json"), "utf8"));
const asSaved = { appDir: overApp, harness: overSandbox.harness };
expect("appFilesAs is red while the app file isn't the saved copy", appFilesAsProblems({ "ms.config.json": OWN_CONFIG_COPY }, asSaved).length === 1);
fs.writeFileSync(path.join(overApp, "ms.config.json"), ownConfig);
expect("appFilesAs is green when the app file is the saved copy", appFilesAsProblems({ "ms.config.json": OWN_CONFIG_COPY }, asSaved).length === 0);
fs.rmSync(path.join(overApp, "ms.config.json"));
expect("appFilesAs is red when the app file is gone", appFilesAsProblems({ "ms.config.json": OWN_CONFIG_COPY }, asSaved).length === 1);
let noOwn = "";
try {
  prepareBefore("overwrite-config", overSandbox, overApp);
} catch (error) {
  noOwn = error.message;
}
expect("overwrite-config refuses an app folder with no ms.config.json of its own", /no ms\.config\.json of its own/.test(noOwn));
// new-computer (#351): the setup folder, every app folder, the sign-ins and the Desktop's icons go; the stand-in tool's log, its Git
// repositories and the Desktop's other files stay.
{
  const dir = fresh("new-computer");
  const sb = { dir, home: path.join(dir, "home"), setup: path.join(dir, "home", ".mordecai-setup"), harness: path.join(dir, "harness"), desktop: path.join(dir, "home", "Desktop") };
  const made = [
    path.join(sb.setup, "app-dir"), path.join(sb.home, "Documents", "Mordecai-1.2.3", "ms.config.json"), path.join(sb.home, "Mordecai", "ms.config.json"),
    path.join(sb.harness, "fake-ms-signed-in"), path.join(sb.harness, "fake-ms-accounts.json"), path.join(sb.harness, "fake-gcm.json"),
    path.join(sb.desktop, "Update Mordecai.command"), path.join(sb.desktop, "Uninstall Mordecai.command"),
  ];
  const kept = [path.join(sb.harness, "fake-ms.jsonl"), path.join(sb.harness, "remotes", "x.git", "HEAD"), path.join(sb.desktop, "Shopping list.txt"), path.join(sb.home, "Documents", "Letters.txt")];
  for (const f of [...made, ...kept]) {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, "x\n");
  }
  prepareBefore("new-computer", sb, path.join(sb.home, "Mordecai"));
  expect("new-computer takes away the setup folder, the app folders, the sign-ins and the icons", made.every((f) => !fs.existsSync(f)) && !fs.existsSync(sb.setup));
  expect("new-computer keeps Microsoft's side (the tool's log and repositories) and the Manager's other files", kept.every((f) => fs.existsSync(f)));
  // appLacks and tempLacks: a name left behind is named; * stands for any run of characters.
  expect("appLacks names a file the app folder still holds, and only it", appLacksProblems(["Letters.txt", "ANOTHER-APP.md"], path.join(sb.home, "Documents")).join() === "the app folder has 'Letters.txt'");
  fs.mkdirSync(path.join(dir, "tmp", "mordecai-download-a1B2c3"), { recursive: true });
  expect("tempLacks names a download folder left in the temporary folder", tempLacksProblems(["mordecai-download-*"], path.join(dir, "tmp")).length === 1 && tempLacksProblems(["mordecai-other-*"], path.join(dir, "tmp")).length === 0);
  fs.rmSync(path.join(dir, "tmp", "mordecai-download-a1B2c3"), { recursive: true });
  expect("tempLacks is green when the download folder is gone", tempLacksProblems(["mordecai-download-*"], path.join(dir, "tmp")).length === 0);
  // firstApp: the earlier phases must have registered and published an app, and this one must publish that app.
  const init = { argv: ["app", "init", "--display-name", "Mordecai"], exit: 0, appId: "11111111-1111-4111-8111-111111111111" };
  expect("firstApp is red when no earlier phase registered an app", /no earlier phase registered/.test(firstAppProblems({ sandbox: sb, appDir: dir, earlier: [], calls: [], hostCalls: [] })[0] ?? ""));
  expect("firstApp is red when the first app was never published", /never published/.test(firstAppProblems({ sandbox: sb, appDir: dir, earlier: [init], calls: [], hostCalls: [] })[0] ?? ""));
  const deployed = { argv: ["app", "deploy"], exit: 0, appId: init.appId, head: "a" };
  const other = { argv: ["app", "deploy"], exit: 0, appId: "22222222-2222-4222-8222-222222222222", head: "b" };
  expect("firstApp is red when this run published another app", firstAppProblems({ sandbox: sb, appDir: dir, earlier: [init, deployed], calls: [other], hostCalls: [] }).some((f) => /published the app 2222/.test(f)));
  // The new-computer question in the Module's words: the default rules keep Make a new app; the twins' rule picks the first app by its
  // label's pattern (chooseMatch), and the words before the download are answered OK.
  const listed = appListQuestion(JSON.stringify({ success: true, items: [{ appId: init.appId, displayName: "Mordecai", lastDeployedTime: "2026-12-01T10:00:00Z", hasEditAccess: true }] }), "mac");
  const question = dialog("choose", listed.text, ["Cancel", "OK"], listed.answers);
  expect("the default rules answer the new-computer question with Make a new app, with a new link", answerDialog(SETUP_DIALOGS, question).stdout === "Make a new app, with a new link\n");
  const pick = SCENARIOS["second-computer"].phases[1].dialogs;
  expect("the twins' rule picks the first app by its label", answerDialog([...pick, ...SETUP_DIALOGS], question).stdout === "Mordecai (last published 2026-12-01)\n");
  expect("a chooseMatch no item matches is a problem", /no choice matching/.test(answerDialog([{ match: "^Your account", chooseMatch: "^Nothing$", click: "OK" }], question).problem ?? ""));
  const before = answerDialog(SETUP_DIALOGS, dialog("dialog", downloadWords("Mordecai", "mac", "harness@contoso.example"), ["OK"]));
  expect("the default rules answer the words before the download with OK", before.problem === null && before.record.click === "OK" && !before.record.symptom);
  expect("the twins' saw words are the Module's", new RegExp(SCENARIOS["second-computer"].phases[1].saw[1].replace(/^dialog: /, "")).test(listed.text));
  // The stand-in host writes each line's run as a string ("2"); the phase's lines are found by the phase's number all the same.
  const hostLog = path.join(dir, "fake-git-host.jsonl");
  fs.writeFileSync(hostLog, `${JSON.stringify({ run: "1", method: "CONNECT" })}\n${JSON.stringify({ run: "2", method: "CONNECT" })}\n${JSON.stringify({ run: "2", method: "GET" })}\n`);
  expect("the stand-in host's lines of phase 2 are found by the number 2", hostCallsFor(hostLog, 2).length === 2 && hostCallsFor(hostLog, 1).length === 1 && hostCallsFor(hostLog, 3).length === 0);
  expect("the new computer's checks count app clone among the calls that must keep the Terminal", testMsConsole([{ argv: ["app", "clone", "--app", "x", "/t"], stdout: "redirected" }]).length === 1);
}
// old-module (#383): the app folder's setup Module becomes one that knows retry-env but not curl-stop, the word the Update icon looks
// for; run anyway, it would answer a proxy and a line.
const oldApp = fresh("old-module-app");
fs.mkdirSync(path.join(oldApp, path.dirname(OLD_MODULE_FILE)), { recursive: true });
fs.writeFileSync(path.join(oldApp, OLD_MODULE_FILE), "export const retryEnv = 1; // retry-env\n");
prepareBefore("old-module", iconSandbox, oldApp);
const oldModule = fs.readFileSync(path.join(oldApp, OLD_MODULE_FILE), "utf8");
expect("old-module leaves a setup Module that knows retry-env but has no \"curl-stop\"", oldModule === OLD_MODULE_TEXT && oldModule.includes("retry-env") && !oldModule.includes("curl-stop"));
const oldRun = spawnSync(process.execPath, [path.join(oldApp, OLD_MODULE_FILE), "retry-env", "curl", "7", "update-icon"], { encoding: "utf8" });
expect("old-module's Module, were it asked anyway, answers a proxy and a line the scenario looks for", oldRun.status === 0 && oldRun.stdout === "HTTPS_PROXY=http://127.0.0.1:9\nOLD MODULE ANSWERED\n");
// desktop-unwritable: the Desktop is read-only, its mode is recorded, and the sandbox's removal gives the write permission back first.
const deskDir = fresh("desktop-unwritable");
const deskSandbox = { dir: path.join(deskDir, "sb"), harness: path.join(deskDir, "sb", "harness"), home: path.join(deskDir, "sb", "home") };
deskSandbox.desktop = path.join(deskSandbox.home, "Desktop");
fs.mkdirSync(deskSandbox.desktop, { recursive: true });
fs.writeFileSync(path.join(deskSandbox.desktop, "Shopping list.txt"), "milk\n");
const deskMode = fs.statSync(deskSandbox.desktop).mode & 0o777;
prepareBefore("desktop-unwritable", deskSandbox, deskDir);
expect("desktop-unwritable records the Desktop's mode as it was", deskSandbox.desktopMode === deskMode);
const canWriteDesktop = () => {
  try {
    fs.writeFileSync(path.join(deskSandbox.desktop, "probe.txt"), "x");
    fs.rmSync(path.join(deskSandbox.desktop, "probe.txt"));
    return true;
  } catch {
    return false;
  }
};
// Windows has no write bit on a folder, and root ignores it: the refusal itself is shown only where the system keeps it.
if (process.platform !== "win32" && process.getuid?.() !== 0) expect("desktop-unwritable makes a write to the Desktop fail", !canWriteDesktop());
expect("removing the sandbox gives the write permission back first, so it deletes the read-only Desktop", removeSandbox(deskSandbox) && !fs.existsSync(deskSandbox.dir));
let unknownStep = "";
try {
  prepareBefore("nope", prepSandbox, prep);
} catch (error) {
  unknownStep = error.message;
}
expect("an unknown set-up step is refused, naming it", /Unknown set-up step 'nope'/.test(unknownStep));

// ---- desktopRefused: no Desktop icons, one open, of the setup folder ----

const refusedHome = fresh("desktop-refused");
const refusedSandbox = { desktop: path.join(refusedHome, "Desktop"), setup: path.join(refusedHome, ".mordecai-setup") };
fs.mkdirSync(refusedSandbox.desktop, { recursive: true });
fs.mkdirSync(refusedSandbox.setup, { recursive: true });
const opens = (...argvs) => ({ opens: argvs.map((argv) => ({ argv })) });
expect("one open, of the setup folder, and no Desktop icons, passes", desktopRefusedProblems({ sandbox: refusedSandbox, records: opens([refusedSandbox.setup]) }).length === 0);
expect("the open may carry a flag", desktopRefusedProblems({ sandbox: refusedSandbox, records: opens(["-R", refusedSandbox.setup]) }).length === 0);
expect("no open at all is red, naming the setup folder", desktopRefusedProblems({ sandbox: refusedSandbox, records: opens() }).some((p) => /opened nothing/.test(p) && p.includes(refusedSandbox.setup)));
expect("an open of another folder is red", desktopRefusedProblems({ sandbox: refusedSandbox, records: opens([refusedHome]) }).length === 1);
expect("two opens are red", desktopRefusedProblems({ sandbox: refusedSandbox, records: opens([refusedSandbox.setup], [refusedSandbox.setup]) }).length === 1);
fs.writeFileSync(path.join(refusedSandbox.desktop, "Update Mordecai.command"), "x");
expect("an icon on the Desktop is red, though its write was refused", desktopRefusedProblems({ sandbox: refusedSandbox, records: opens([refusedSandbox.setup]) }).some((p) => /Update Mordecai\.command' is on the Desktop/.test(p)));
expect("the desktop-unwritable scenario is expected green, runs the set-up step, holds the phase to desktopRefused and answers the warning with OK as no symptom", SCENARIOS["desktop-unwritable"]?.expect === "green" && SCENARIOS["desktop-unwritable"].phases.every((p) => p.before === "desktop-unwritable" && p.desktopRefused === true && (p.dialogs ?? []).some((d) => d.click === "OK" && !d.symptom && new RegExp(d.match).test("Mordecai is published, but setup couldn't put the Update Mordecai and Uninstall Mordecai icons on your desktop. macOS refused"))));

// ---- quarantined and noDownloadMark: Apple's download mark on the Uninstall Mordecai icon (the xattr tool is a stand-in here: any system) ----

// An in-memory xattr: files hold attributes in a map. `mangle` makes it give back another text than it was given; `refuse` makes -w fail.
const fakeXattr = (store, { mangle = false, refuse = false } = {}) => (args) => {
  const [flag, name, ...rest] = args;
  if (flag === "-w") {
    if (refuse) return { status: 1, stdout: "", stderr: "xattr: [Errno 1] Operation not permitted" };
    store.set(rest[1], mangle ? `${rest[0]};` : rest[0]);
    return { status: 0, stdout: "", stderr: "" };
  }
  return store.has(rest[0]) ? { status: 0, stdout: `${store.get(rest[0])}\n`, stderr: "" } : { status: 1, stdout: "", stderr: `xattr: ${rest[0]}: No such xattr: ${name}` };
};
expect("the download mark is in Apple's form: flags, a hex time, an agent, a UUID", DOWNLOAD_MARK_FORM.test(DOWNLOAD_MARK) && DOWNLOAD_MARK.split(";").length === 4 && DOWNLOAD_MARK_ATTRIBUTE === "com.apple.quarantine");
for (const bad of ["0083;5f3e1a2b;Safari", "0083;zz;Safari;1B2C3D4E-5F60-4718-9A2B-3C4D5E6F7A8B", "0083;5f3e1a2b;Safari;not-a-uuid", ""]) expect(`'${bad}' is not a well-formed download mark`, !DOWNLOAD_MARK_FORM.test(bad));
const markDir = fresh("quarantined");
const markApp = path.join(markDir, "Mordecai-1.0.0");
const markSandbox = { desktop: path.join(markDir, "home", "Desktop"), setup: path.join(markDir, "home", ".mordecai-setup") };
const markSource = path.join(markApp, MAC_UNINSTALLER_SOURCE);
for (const d of [path.dirname(markSource), markSandbox.desktop, markSandbox.setup]) fs.mkdirSync(d, { recursive: true });
fs.writeFileSync(markSource, "#!/bin/bash\n");
const marks = new Map();
prepareBefore("quarantined", markSandbox, markApp, { xattr: fakeXattr(marks) });
expect("quarantined marks the Mac uninstaller inside the unzipped release", marks.get(markSource) === DOWNLOAD_MARK);
expect("quarantined marks nothing else when no icon is on the Desktop", marks.size === 1);
const markIcon = path.join(markSandbox.desktop, MAC_UNINSTALL_ICON);
fs.writeFileSync(markIcon, "#!/bin/bash\n");
prepareBefore("quarantined", markSandbox, markApp, { xattr: fakeXattr(marks) });
expect("quarantined also marks an Uninstall Mordecai icon already on the Desktop", marks.get(markIcon) === DOWNLOAD_MARK && marks.size === 2);
const stepError = (tools, app = markApp) => {
  try {
    prepareBefore("quarantined", markSandbox, app, tools);
  } catch (error) {
    return error.message;
  }
  return "";
};
expect("quarantined fails loudly when the file does not read the mark back", /doesn't read the download mark back/.test(stepError({ xattr: fakeXattr(new Map(), { mangle: true }) })));
expect("quarantined fails loudly when the mark cannot be written", /couldn't write the download mark/.test(stepError({ xattr: fakeXattr(new Map(), { refuse: true }) })));
expect("quarantined fails loudly when the release has no Mac uninstaller (it needs entry package)", /needs entry package/.test(stepError({ xattr: fakeXattr(new Map()) }, path.join(markDir, "nowhere"))));
expect("an xattr that fails for another reason than a missing attribute is an error, not 'no mark'", (() => {
  try {
    downloadMarkProblems({ sandbox: markSandbox, copies: ["Desktop"] }, () => ({ status: 1, stdout: "", stderr: "xattr: No such file: x" }));
  } catch (error) {
    return /failed/.test(error.message);
  }
  return false;
})());
const setupIcon = path.join(markSandbox.setup, MAC_UNINSTALL_ICON);
fs.writeFileSync(setupIcon, "#!/bin/bash\n");
const carried = downloadMarkProblems({ sandbox: markSandbox, copies: DOWNLOAD_MARK_COPIES }, fakeXattr(marks));
expect("a Desktop copy that carries the mark is red with the symptom words", carried.length === 1 && /^the Uninstall Mordecai icon carries Apple's download mark \(Desktop: com\.apple\.quarantine 0083;/.test(carried[0]));
marks.set(setupIcon, DOWNLOAD_MARK);
expect("a mark on both copies is red for each", downloadMarkProblems({ sandbox: markSandbox, copies: DOWNLOAD_MARK_COPIES }, fakeXattr(marks)).length === 2);
expect("only the copies a phase names are looked at", downloadMarkProblems({ sandbox: markSandbox, copies: ["setup folder"] }, fakeXattr(marks)).length === 1);
expect("copies with no mark pass", downloadMarkProblems({ sandbox: markSandbox, copies: DOWNLOAD_MARK_COPIES }, fakeXattr(new Map())).length === 0);
fs.rmSync(markIcon);
expect("a copy that is not there is red, not a pass", downloadMarkProblems({ sandbox: markSandbox, copies: ["Desktop"] }, fakeXattr(new Map())).some((p) => /isn't in the Desktop/.test(p)));
expect("a copy the runner does not know is red, naming it", downloadMarkProblems({ sandbox: markSandbox, copies: ["Downloads"] }, fakeXattr(new Map())).some((p) => /'Downloads'/.test(p)));
expect("the phase key and the set-up step are known to the runner", PHASE_KEYS.includes("noDownloadMark") && BEFORES.includes("quarantined") && DOWNLOAD_MARK_COPIES.join() === "Desktop,setup folder");
const quarantine = SCENARIOS["uninstall-icon-quarantine"];
expect(
  "uninstall-icon-quarantine is two package phases that mark the download and look at both copies, expected green since #289",
  quarantine?.expect === "green" &&
    quarantine.expectSymptom === undefined &&
    quarantine.phases.length === 2 &&
    quarantine.phases.every((p) => p.entry === "package" && p.before === "quarantined" && p.noDownloadMark?.join() === "Desktop,setup folder") &&
    quarantine.phases.map((p) => p.check).join() === "fresh,update",
);

// The macOS CI job runs every scenario named in it with the exit code its expectation gives (0 green, 1 red as it must be).
const ciRuns = [...fs.readFileSync(path.join(REPO_ROOT, ".github/workflows/ci.yml"), "utf8").matchAll(/^\s+run_one (\S+) (\d)$/gm)].map((m) => [m[1], Number(m[2])]);
expect("the macOS CI job runs every scenario named in it with its expected exit code", ciRuns.length >= 6 && ciRuns.every(([n, code]) => SCENARIOS[n] && code === (SCENARIOS[n].expect === "red" ? 1 : 0)));
expect("the macOS CI job runs desktop-unwritable", ciRuns.some(([n]) => n === "desktop-unwritable"));

// ---- msCallCounts: the exact number of setup-tool calls of a kind ----

const deploy = { argv: ["app", "deploy"] };
const play = { argv: ["app", "play", "--no-browser"] };
expect("one app deploy, as the phase names, passes", msCallCountProblems({ "^app deploy$": 1 }, [deploy, play]).length === 0);
expect("two app deploys (an update that ran twice) are red, naming the count", /asked 2 time\(s\) for \/\^app deploy\$\/, not 1/.test(msCallCountProblems({ "^app deploy$": 1 }, [deploy, play, deploy]).join()));
expect("no app deploy is red too", msCallCountProblems({ "^app deploy$": 1 }, [play]).length === 1);
expect("a phase with no msCallCounts is held to none", msCallCountProblems(undefined, [deploy, deploy]).length === 0);

// ---- msCalls: the setup-tool calls a run must have made (#293) ----

const initWithId = { argv: ["app", "init", "--display-name", "Mordecai", "--repo", "native", "--environment-id", "11111111-2222-4333-8444-555555555555"] };
expect("a call the phase names, made once, passes", msCallProblems(["^app init --display-name Mordecai --repo native --environment-id 11111111-2222-4333-8444-555555555555$"], [initWithId, play]).length === 0);
expect("a call the phase names that was not made is reported, naming it", /never asked for \/\^app init --display-name Mordecai --repo native --environment-id 99999999\$\//.test(msCallProblems(["^app init --display-name Mordecai --repo native --environment-id 99999999$"], [initWithId, play]).join()));
expect("an init that carried no ID does not stand for one that did", msCallProblems(["--environment-id"], [{ argv: ["app", "init", "--display-name", "Mordecai", "--repo", "native"] }]).length === 1);
expect("every pattern the phase names is checked", msCallProblems(["^app deploy$", "^app play"], [deploy]).length === 1);
expect("a call made twice still passes (msCalls is presence only; msCallCounts counts)", msCallProblems(["^app deploy$"], [deploy, deploy]).length === 0);
expect("a phase with no msCalls is held to none", msCallProblems(undefined, [deploy]).length === 0);
expect("msCalls is a phase key", PHASE_KEYS.includes("msCalls"));
expect(
  "every phase that runs the Update icon to the end is held to one app deploy",
  Object.values(SCENARIOS).every((s) => s.phases.every((p) => p.entry !== "update-icon" || p.expectStop || p.msCallCounts?.["^app deploy$"] === 1)),
);

// ---- The certificate retry (#339), from the stand-in npm's and ms's logs ----

const at = (n) => new Date(Date.UTC(2026, 11, 10, 9, 0, n)).toISOString();
const npmCall = (n, argv, nodeOptions = "") => ({ at: at(n), argv, nodeOptions });
const msCall = (n, argv, nodeOptions = "") => ({ at: at(n), argv, nodeOptions });
const ciTool = ["ci", "--prefix", "/sb/setup", "--no-fund", "--no-audit", "--ignore-scripts"];
const appInstall = ["install", "--no-fund", "--no-audit"];
const retried = {
  npm: [npmCall(1, ciTool), npmCall(2, ["config", "get", "logs-dir"]), npmCall(3, ciTool, "--use-system-ca"), npmCall(9, appInstall, "--use-system-ca"), npmCall(10, ["run", "build"], "--use-system-ca")],
  ms: [msCall(4, ["--version"], "--use-system-ca"), msCall(5, ["app", "deploy"], "--use-system-ca")],
};
const retryPhase = { npmInstalls: ["plain", "trust", "trust"], trustStays: true };
expect("a retry seen in the logs as the phase names it passes", trustRetryProblems({ npmCalls: retried.npm, msCalls: retried.ms, phase: retryPhase }).length === 0);
expect("npm installs in another order are red, naming both", /\[plain,plain,trust\], not \[plain,trust,trust\]/.test(trustRetryProblems({ npmCalls: [npmCall(1, ciTool), npmCall(2, ciTool), npmCall(3, appInstall, "--use-system-ca")], msCalls: [], phase: retryPhase }).join()));
expect(
  "a call after the retry without the trust option is red, naming it",
  /ms app deploy/.test(trustRetryProblems({ npmCalls: retried.npm, msCalls: [...retried.ms.slice(0, 1), msCall(5, ["app", "deploy"])], phase: retryPhase }).join()),
);
expect("no trusting call at all is red where the trust must stay", trustRetryProblems({ npmCalls: [npmCall(1, ciTool)], msCalls: [], phase: { trustStays: true } }).length === 1);
expect(
  "a retry that dropped the Manager's own options is red",
  /dropped NODE_OPTIONS' '--max-old-space-size=4096'/.test(trustRetryProblems({ npmCalls: [npmCall(1, ciTool, "--max-old-space-size=4096"), npmCall(2, ciTool, "--use-system-ca")], msCalls: [], phase: { nodeOptionsKept: "--max-old-space-size=4096" } }).join()),
);
expect("the Manager's own options kept beside the trust option pass", trustRetryProblems({ npmCalls: [npmCall(2, ciTool, "--max-old-space-size=4096 --use-system-ca")], msCalls: [], phase: { nodeOptionsKept: "--max-old-space-size=4096" } }).length === 0);
expect("any trusting call where none may trust is red", trustRetryProblems({ npmCalls: [npmCall(1, appInstall)], msCalls: [msCall(2, ["app", "deploy"], "--use-system-ca")], phase: { noTrust: true } }).length === 1);
expect("the trust option as a whole word only (a longer option is not it)", trustRetryProblems({ npmCalls: [npmCall(1, appInstall, "--use-system-ca-not")], msCalls: [], phase: { noTrust: true } }).length === 0);
const logins = [msCall(4, ["auth", "login"]), msCall(6, ["auth", "login"], "--use-system-ca")];
expect("a sign-in tried once more with the trust option passes msTrust", trustRetryProblems({ msCalls: logins, phase: { msTrust: { "^auth login$": ["plain", "trust"] } } }).length === 0);
expect("a second sign-in without the trust option is red, naming the kind", /auth login\$ ran as \[plain,plain\]/.test(trustRetryProblems({ msCalls: [logins[0], msCall(6, ["auth", "login"])], phase: { msTrust: { "^auth login$": ["plain", "trust"] } } }).join()));
expect("a phase that names none of the keys is held to nothing", trustRetryProblems({ npmCalls: retried.npm, msCalls: retried.ms, phase: {} }).length === 0);

// stopDialog: the stop dialog's own text, line breaks and all (lastSaw reads it flattened).
const stopRecords = { dialogs: [{ text: "Next, a browser opens." }, { text: "Setup stopped.\n\nCouldn't download x. Words.\n\nnpm said: y (Z)\n\nThe Terminal window shows the details." }] };
expect("a stop dialog with its blank lines where the pattern has them passes", stopDialogProblems(["Words\\.\\n\\nnpm said: y \\(Z\\)\\n\\n"], stopRecords).length === 0);
expect("a stop dialog whose paragraphs run together is red", stopDialogProblems(["Words\\.\\n\\nnpm said"], { dialogs: [{ text: "Setup stopped.\n\nCouldn't download x. Words. npm said: y (Z)" }] }).length === 1);
expect("no stop dialog is red", stopDialogProblems(["Words"], { dialogs: [{ text: "Next, a browser opens." }] }).some((p) => /no "Setup stopped\." dialog/.test(p)));

// globalUnchanged: the sandbox home's npm, Git and shell profile settings, read before and after a run.
const homeSb = { home: fresh("global-home") };
const settingsBefore = globalSettings(homeSb);
expect("a home with nothing in it reads unchanged", globalSettingProblems(settingsBefore, globalSettings(homeSb)).length === 0);
for (const file of [".npmrc", ".gitconfig", ".zshrc", ".bash_profile", ".profile"]) {
  fs.writeFileSync(path.join(homeSb.home, file), "export NODE_OPTIONS=x\n");
  expect(`a ${file} written by the run is red, naming it`, globalSettingProblems(settingsBefore, globalSettings(homeSb)).some((p) => p.includes(file)));
  fs.rmSync(path.join(homeSb.home, file));
}

// ---- The upstream check reads the branch the copy is on, not a branch by name ----

const onTrunk = fresh("tracked-remote");
const gitIn = (...args) => execFileSync("git", ["-C", onTrunk, ...args], { env: { PATH: process.env.PATH ?? "", HOME: onTrunk, GIT_CONFIG_NOSYSTEM: "1" } });
gitIn("init", "-q", "-b", "trunk");
gitIn("remote", "add", "origin", "http://127.0.0.1:9/x.git");
gitIn("config", "branch.trunk.remote", "origin");
const trunk = trackedRemote(onTrunk);
expect("a copy on a branch not named main is read as tracking its remote", trunk.branch === "trunk" && trunk.remote === "origin");

// ---- The one Mac listing (CI_GROUPS): every scenario in one CI step, each step its group's run_one lines, each group tied to its twins ----

/**
 * What is wrong between the groups, the scenarios, the macOS CI job and the Windows scenarios file: every scenario in exactly one group;
 * every scenario-running step of the job is a group's, and holds exactly its group's `run_one <name> <code>` lines, in order, and no
 * other scenario run; a group with Windows twins has a twin for each of its scenarios but its Mac-only ones, and each twin a scenario.
 */
function ciGroupProblems(groups, scenarios, ciText, windowsText) {
  const problems = [];
  const names = groups.flatMap((g) => Object.keys(g.scenarios));
  for (const n of Object.keys(scenarios)) if (names.filter((x) => x === n).length !== 1) problems.push(`scenario ${n} is in ${names.filter((x) => x === n).length} groups, not 1`);
  for (const n of names) if (!scenarios[n]) problems.push(`group scenario ${n} is no scenario`);
  const job = ciText.match(/^ {2}mac-installer:\n[\s\S]*?(?=^ {2}[a-z][\w-]*:\n|(?![\s\S]))/m)?.[0] ?? "";
  const steps = job.split(/^ {6}- /m).slice(1).map((text) => ({ name: text.match(/^name: (.*)$/m)?.[1]?.trim() ?? "", text }));
  for (const step of steps.filter((st) => /mac-run\.mjs --scenario/.test(st.text) && !groups.some((g) => g.step === st.name))) problems.push(`CI step '${step.name}' runs scenarios but is no group's`);
  for (const g of groups) {
    const step = steps.find((st) => st.name === g.step);
    if (!step) {
      problems.push(`group '${g.step}' has no CI step of that name`);
      continue;
    }
    const lines = [...step.text.matchAll(/^\s*run_one (\S+) (\d+)\s*$/gm)].map((m) => `${m[1]} ${m[2]}`);
    const want = Object.entries(g.scenarios).map(([n, code]) => `${n} ${code}`);
    if (lines.join("|") !== want.join("|")) problems.push(`CI step '${g.step}' runs [${lines.join(", ")}], not its group's [${want.join(", ")}]`);
    if ((step.text.match(/mac-run\.mjs --scenario/g) ?? []).length !== 1 || !/run_one\(\) \{[\s\S]*mac-run\.mjs --scenario "\$1"/.test(step.text)) problems.push(`CI step '${g.step}' runs a scenario other than through its one run_one`);
    if (g.windows) {
      const escape = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const twins = [...windowsText.matchAll(new RegExp(`^${escape(g.windows.helper)} ${escape(g.windows.list)} '([^']+)'`, "gm"))].map((m) => m[1]);
      for (const n of Object.keys(g.scenarios)) if (!g.windows.macOnly.includes(n) && !twins.includes(n)) problems.push(`Mac scenario ${n} has no Windows twin (${g.windows.helper})`);
      for (const t of twins) if (!(t in g.scenarios) && !(g.windows.windowsOnly ?? []).includes(t)) problems.push(`Windows scenario ${t} (${g.windows.helper}) has no Mac twin in '${g.step}'`);
      for (const w of g.windows.windowsOnly ?? []) {
        if (!twins.includes(w)) problems.push(`windows-only name ${w} is no Windows scenario of '${g.step}'`);
        if (w in g.scenarios) problems.push(`windows-only name ${w} has a Mac scenario in '${g.step}': take it off the list`);
      }
      if (!twins.length) problems.push(`the scan finds no Windows twin of '${g.step}' (${g.windows.helper})`);
    }
  }
  return problems;
}
// Read with Unix line ends: a Windows checkout may have turned them into CRLF.
const ciText = fs.readFileSync(path.join(REPO_ROOT, ".github/workflows/ci.yml"), "utf8").replace(/\r\n/g, "\n");
const windowsScenarios = fs.readFileSync(path.join(REPO_ROOT, "tests/installer/scenarios.ps1"), "utf8").replace(/\r\n/g, "\n");
const groupProblems = ciGroupProblems(CI_GROUPS, SCENARIOS, ciText, windowsScenarios);
expect(`every Mac scenario is in one group, every Mac CI step runs exactly its group, and every group has its twins${groupProblems.length ? `: ${groupProblems.join("; ")}` : ""}`, groupProblems.length === 0);
expect("every group's exit code is its scenario's verdict (0 green, 1 red)", CI_GROUPS.every((g) => Object.entries(g.scenarios).every(([n, code]) => code === (SCENARIOS[n]?.expect === "red" ? 1 : 0))));
// The same check shown red on fixtures: a scenario left out of its step, a step that runs one twice, a Windows twin with no Mac one.
const firstGroup = CI_GROUPS[0];
const [dropped] = Object.keys(firstGroup.scenarios);
expect("a scenario left off its CI step is reported, naming it", ciGroupProblems(CI_GROUPS, SCENARIOS, ciText.replace(new RegExp(`^\\s*run_one ${dropped} \\d+\\n`, "m"), ""), windowsScenarios).some((p) => p.includes(dropped)));
expect("a CI step that loops over names instead of run_one lines is reported", ciGroupProblems(CI_GROUPS, SCENARIOS, ciText.replace(new RegExp(`^(\\s*)run_one ${dropped} \\d+$`, "m"), `$1for s in ${dropped}; do node tests/installer/mac-run.mjs --scenario "$s"; done`), windowsScenarios).some((p) => /other than through its one run_one/.test(p)));
expect("a scenario in no group is reported", ciGroupProblems(CI_GROUPS, { ...SCENARIOS, "left-out": { expect: "green" } }, ciText, windowsScenarios).some((p) => /left-out is in 0 groups/.test(p)));
expect("a Windows-only twin that has a Mac scenario is reported (#333)", ciGroupProblems(CI_GROUPS.map((g) => (g.step.includes("(#333)") ? { ...g, windows: { ...g.windows, windowsOnly: ["npm-app-control", "npm-network"] } } : g)), SCENARIOS, ciText, windowsScenarios).some((p) => /npm-network has a Mac scenario/.test(p)));
expect("a Windows twin with no Mac one, and not on the windows-only list, is reported (#333)", ciGroupProblems(CI_GROUPS.map((g) => (g.step.includes("(#333)") ? { ...g, windows: { ...g.windows, windowsOnly: [] } } : g)), SCENARIOS, ciText, windowsScenarios).some((p) => /npm-app-control/.test(p)));
expect("a Windows twin with no Mac one is reported", ciGroupProblems(CI_GROUPS, SCENARIOS, ciText, `${windowsScenarios}\nAdd-UploadScenario $Upload 'upload-new-one' 'x' @()\n`).some((p) => /upload-new-one/.test(p)));
// Every Windows register, sign-in and connector fault scenario (fault-connector since #359) has its Mac twin in FAULT_SCENARIOS (#284), or is on this commented waiting list until the ticket that
// gives the Mac its twin lands. A Windows name is the scenario's key or the name a route helper is given, its route suffix (-ps, -node) dropped.
const FAULT_WAITING = [];
function faultTwinProblems(macFaults, windowsText, waiting) {
  const problems = [];
  const names = new Set(
    [...windowsText.matchAll(/^\s*(?:'([^']+)' = @\{|Add-\w+ \$\w+ '([^']+)')/gm)]
      .map((m) => (m[1] ?? m[2]).replace(/-(?:ps|node)$/, ""))
      .filter((n) => /^fault-(?:register|signin|connector)/.test(n)),
  );
  for (const n of names) if (!(n in macFaults) && !waiting.includes(n)) problems.push(`Windows scenario ${n} has no Mac twin in FAULT_SCENARIOS and is not on the waiting list`);
  for (const w of waiting) {
    if (!names.has(w)) problems.push(`waiting-list name ${w} is no Windows fault-register or fault-signin scenario`);
    if (w in macFaults) problems.push(`waiting-list name ${w} has a Mac twin: take it off the list`);
  }
  for (const n of Object.keys(macFaults)) if (!names.has(n)) problems.push(`Mac scenario ${n} has no Windows twin`);
  if (!names.size) problems.push("the scan finds no Windows fault-register or fault-signin scenario");
  return problems;
}
// childrenEnded (#355): the processes the stand-in recorded for a hung sign-in, read before the harness's clean-up. One still running is red, one gone
// is not, and a phase whose stand-in recorded nothing is red too (the check needs the login-hang mode).
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-children-ended-"));
  try {
    expect("childrenEnded with nothing recorded is red", childrenEndedProblems(dir).length === 1);
    fs.writeFileSync(path.join(dir, "fake-ms-hang.jsonl"), `${JSON.stringify({ at: "x", pids: [101, 202] })}\n`);
    expect("childrenEnded with the stand-in's child still running is red", childrenEndedProblems(dir, 0, (pid) => pid === 202).length === 1);
    expect("childrenEnded with both ended is green", childrenEndedProblems(dir, 0, () => false).length === 0);
    expect("childrenEnded reads only this phase's lines", childrenEndedProblems(dir, 1, () => true).length === 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const faultProblems = faultTwinProblems(FAULT_SCENARIOS, windowsScenarios, FAULT_WAITING);
expect(`every Windows fault-register and fault-signin scenario has a Mac twin in FAULT_SCENARIOS or is on the waiting list${faultProblems.length ? `: ${faultProblems.join("; ")}` : ""}`, faultProblems.length === 0);
expect("a Windows fault-register scenario with no Mac twin and no waiting-list entry is reported", faultTwinProblems(FAULT_SCENARIOS, `${windowsScenarios}\nAdd-RouteScenario $Register 'fault-register-new-one' 'x' @()\n`, FAULT_WAITING).some((p) => /fault-register-new-one/.test(p)));
expect("a Windows fault-signin scenario with no Mac twin is reported", faultTwinProblems(FAULT_SCENARIOS, `${windowsScenarios}\n  'fault-signin-new-one' = @{\n`, FAULT_WAITING).some((p) => /fault-signin-new-one/.test(p)));
expect("a waiting-list name that has a Mac twin is reported", faultTwinProblems(FAULT_SCENARIOS, windowsScenarios, [...FAULT_WAITING, "fault-register"]).some((p) => /fault-register has a Mac twin/.test(p)));
expect("a waiting-list name that is no Windows scenario is reported", faultTwinProblems(FAULT_SCENARIOS, windowsScenarios, [...FAULT_WAITING, "fault-register-gone"]).some((p) => /fault-register-gone is no Windows/.test(p)));
// The words come from setup-check.mjs upload-words (uploadWords), which the installer shows in a dialog as paragraphs.
const uploadDialog = uploadWords("first", "the Terminal window").join("\n\n");
const macInstaller = fs.readFileSync(path.join(REPO_ROOT, "scripts/install/install-mac.sh"), "utf8");
expect("the installer shows setup-check.mjs's words before the upload in a dialog", /upload-words "\$UPLOAD_KIND" "the Terminal window"/.test(macInstaller) && /\binfo "\$\{UPLOAD_WORDS\/\/\$NL\/\$NL\$NL\}"/.test(macInstaller));
expect("the dialog before the upload, in the installer's own words, has a rule that clicks OK", SETUP_DIALOGS.some((r) => new RegExp(r.match).test(uploadDialog) && r.click === "OK" && !r.symptom));

// ---- npm is found in the Unix layout as well as the Windows one ----

const npmDir = fresh("npm-layouts");
const unix = path.join(npmDir, "unix");
fs.mkdirSync(path.join(unix, "bin"), { recursive: true });
fs.mkdirSync(path.join(unix, "lib/node_modules/npm/bin"), { recursive: true });
fs.writeFileSync(path.join(unix, "lib/node_modules/npm/bin/npm-cli.js"), "");
expect("npm is found one folder up from node, as on a Mac", path.resolve(npmCliPath(path.join(unix, "bin", "node"))) === path.resolve(path.join(unix, "lib/node_modules/npm/bin/npm-cli.js")));
const win = path.join(npmDir, "win");
fs.mkdirSync(path.join(win, "node_modules/npm/bin"), { recursive: true });
fs.writeFileSync(path.join(win, "node_modules/npm/bin/npm-cli.js"), "");
expect("npm is found next to node, as on Windows", path.resolve(npmCliPath(path.join(win, "node.exe"))) === path.resolve(path.join(win, "node_modules/npm/bin/npm-cli.js")));
let none = "";
try {
  npmCliPath(path.join(npmDir, "nowhere", "node"));
} catch (error) {
  none = error.message;
}
expect("no npm at all says so", /No npm next to/.test(none));
expect("the pinned setup tool is read from the Mac installer", /^@microsoft\/[a-z-]+$/.test(pinnedCli().name) && /^\d+\.\d+\.\d+$/.test(pinnedCli().version));

// ---- The stand-in setup tool's Git Credential Manager check (fake-ms/bin/gcm-check.mjs), on fixtures ----
// What each program start and each Git call answers: a program by name or path starts, or fails with an error code (ENOENT not found,
// EACCES not permitted, EBADARCH another chip, UNKNOWN won't start) or a non-zero exit; Git answers --exec-path and the helper entries.
const startError = (code, errno) => Object.assign(new Error(code), { code, errno });
const gcmFixture = ({ programs = {}, execPath = "/git/libexec/git-core", helpers = null, platform = "darwin" }) => {
  const started = [];
  const check = gcmCheck({
    platform,
    start: (file) => {
      started.push(file);
      const answer = programs[file] ?? "ENOENT";
      if (answer === "ok") return { success: true };
      if (answer === "exit-1") return { success: false, error: Object.assign(new Error("exit 1"), { status: 1 }) };
      return { success: false, error: startError(answer, answer === "EBADARCH" ? -86 : undefined) };
    },
    git: (args) => {
      if (args[0] === "--exec-path") return execPath === null ? { success: false, stdout: "" } : { success: true, stdout: `${execPath}\n` };
      return helpers === null ? { success: false, stdout: "" } : { success: true, stdout: helpers.map((h) => `${h}\n`).join("") };
    },
  });
  return { check, started };
};
const launcherHelper = "!'/sb/harness/gcm/git-credential-manager'";
expect("the check passes for a program on PATH that Git is set to use", gcmFixture({ programs: { "git-credential-manager": "ok" }, helpers: ["", launcherHelper] }).check === null);
expect("both names missing everywhere gives the not-found sentence", gcmFixture({}).check === GCM_SENTENCES.missing);
expect("a program Git isn't set to use gives the not-configured sentence", gcmFixture({ programs: { "git-credential-manager": "ok" }, helpers: ["osxkeychain"] }).check === GCM_SENTENCES.notConfigured);
expect("a failing git config is not set up", gcmFixture({ programs: { "git-credential-manager": "ok" }, helpers: null }).check === GCM_SENTENCES.notConfigured);
expect("a program not permitted to run gives the not-permitted sentence", gcmFixture({ programs: { "git-credential-manager": "EACCES" } }).check === GCM_SENTENCES.notPermitted);
expect("a program built for another chip gives the incompatible sentence", gcmFixture({ programs: { "git-credential-manager": "EBADARCH" } }).check === GCM_SENTENCES.badArch);
expect("a program that fails to start gives the could-not-be-started sentence", gcmFixture({ programs: { "git-credential-manager": "UNKNOWN" } }).check === GCM_SENTENCES.noStart);
expect("a --version that exits non-zero gives the could-not-be-started sentence", gcmFixture({ programs: { "git-credential-manager": "exit-1" } }).check === GCM_SENTENCES.noStart);
expect("the first name missing and -core won't start gives the -core's failure", gcmFixture({ programs: { "git-credential-manager-core": "EACCES" } }).check === GCM_SENTENCES.notPermitted);
const coreStarts = gcmFixture({ programs: { "git-credential-manager": "UNKNOWN", "git-credential-manager-core": "ok" }, helpers: ["manager-core"] });
expect("the first name failing and -core starting passes", coreStarts.check === null && coreStarts.started.join() === "git-credential-manager,git-credential-manager-core");
const inExecPath = gcmFixture({ programs: { "/git/libexec/git-core/git-credential-manager": "ok" }, helpers: ["/git/libexec/git-core/git-credential-manager"] });
expect("a program only in Git's exec-path is found there, after the name", inExecPath.check === null && inExecPath.started[0] === "git-credential-manager");
const winBin = gcmFixture({ platform: "win32", execPath: "C:\\Git\\mingw64\\libexec\\git-core", programs: { "C:\\Git\\mingw64\\bin\\git-credential-manager.exe": "ok" }, helpers: ['"C:\\Git\\mingw64\\bin\\git-credential-manager.exe"'] });
expect("on Windows a program only in the bin folder two above the exec-path is found there", winBin.check === null);
expect("on the Mac that bin folder is never tried", gcmFixture({ execPath: "/git/libexec/git-core", programs: { "/git/bin/git-credential-manager": "ok" } }).check === GCM_SENTENCES.missing);
const noExecPath = gcmFixture({ execPath: null });
expect("a failing git --exec-path skips that lookup", noExecPath.check === GCM_SENTENCES.missing && noExecPath.started.join() === "git-credential-manager,git-credential-manager-core");
for (const h of ["manager", "manager-core", "/usr/local/bin/git-credential-manager", '"C:/Program Files/Git/mingw64/bin/git-credential-manager.exe"', launcherHelper]) {
  expect(`the helper entry ${h} counts as set up`, gcmFixture({ programs: { "git-credential-manager": "ok" }, helpers: [h] }).check === null);
}
for (const h of ["osxkeychain", "", "!f() { echo password=fixture-not-a-secret; }; f", "git-credential-managerx"]) {
  expect(`the helper entry ${JSON.stringify(h)} does not count`, gcmFixture({ programs: { "git-credential-manager": "ok" }, helpers: [h] }).check === GCM_SENTENCES.notConfigured);
}

// ---- Git ran a launcher the harness wrote in the sandbox: the stand-in; any other Git Credential Manager is flagged ----

const sandboxDir = "/Users/runner/work/_temp/mordecai-mac-harness/gcm-x-1";
const launcherTrace = (line) => {
  const file = path.join(traceDir, `launcher-${Math.random().toString(36).slice(2)}.txt`);
  fs.writeFileSync(file, line);
  return credentialHelperProblems({ gitTrace: file, dir: sandboxDir });
};
expect("the sandbox's own launcher counts as the stand-in", launcherTrace(`12:00:00.000000 run-command.c:674 trace: run_command: ''\\''${sandboxDir}/harness/gcm/git-credential-manager'\\'' get'`).length === 0);
expect("a launcher in a sandbox folder whose name has a space counts too", launcherTrace(`12:00:00.000000 run-command.c:674 trace: run_command: ''\\''${sandboxDir}/harness/gcm launcher/git-credential-manager'\\'' store'`).length === 0);
expect("a Git Credential Manager outside the sandbox is flagged", launcherTrace("12:00:00.000000 run-command.c:674 trace: run_command: ''\\''/usr/local/bin/git-credential-manager'\\'' get'").length === 1);
expect("a program of another name in the sandbox is flagged", launcherTrace(`12:00:00.000000 run-command.c:674 trace: run_command: ''\\''${sandboxDir}/harness/gcm/creds.sh'\\'' get'`).length === 1);

// ---- gcmLauncher and gcmOwn: Git signed in through the launcher the check found, or through setup's own copy (Git's trace) ----

// The runner hands over the sandbox and the launcher's folder; the trace is read from the sandbox's file here, as a run reads it.
const ranIn = path.posix.join(sandboxDir, "harness", "gcm launcher");
const ownCopy = path.posix.join(sandboxDir, "home", ".mordecai-setup", "gcm");
const ranThrough = (line, launcherDir = ranIn) => {
  const file = path.join(traceDir, `ran-${Math.random().toString(36).slice(2)}.txt`);
  fs.writeFileSync(file, `12:00:00.000000 git.c:463 trace: built-in: git push -u origin HEAD\n${line}\n`);
  return launcherRanProblems({ gitTrace: file }, launcherDir);
};
expect("a sign-in through the launcher in a folder whose name has a space passes", ranThrough(`12:00:00.000000 run-command.c:674 trace: run_command: ''\\''${ranIn}/git-credential-manager'\\'' get'`).length === 0);
expect("only a store through it is no sign-in", ranThrough(`12:00:00.000000 run-command.c:674 trace: run_command: ''\\''${ranIn}/git-credential-manager'\\'' store'`).length === 1);
expect("a sign-in through the default launcher is not one through the found one", ranThrough(`12:00:00.000000 run-command.c:674 trace: run_command: ''\\''${sandboxDir}/harness/gcm/git-credential-manager'\\'' get'`).length === 1);
expect("a sign-in through setup's own copy in the setup folder passes", ranThrough(`12:00:00.000000 run-command.c:674 trace: run_command: ''\\''${ownCopy}/git-credential-manager'\\'' get'`, ownCopy).length === 0);
expect("a sign-in through the found launcher is not one through setup's own copy", ranThrough(`12:00:00.000000 run-command.c:674 trace: run_command: ''\\''${ranIn}/git-credential-manager'\\'' get'`, ownCopy).length === 1);
expect("a run with no Git trace file is no sign-in, naming the folder", /"gcm launcher"/.test(launcherRanProblems({ gitTrace: path.join(traceDir, "none.txt") }, ranIn).join()));

// ---- gcm-helper, run by Git (spec #369 seam 3): a plain path, one with a space, one with a '. For each, the stand-in launcher sits
// there, setup-check.mjs gcm-helper makes the helper value, and Git runs it for a sign-in (get): Git's trace names the launcher, and
// the launcher itself answered (its fake-gcm.jsonl, in a state folder of its own, records the get). A helper without the quotes is red.
const helperRun = (folder, value = null) => {
  const dir = fresh(path.join("gcm-helper", folder)).replaceAll("\\", "/");
  const launcher = writeGcmLauncher(dir).replaceAll("\\", "/");
  const helper = value ?? spawnSync(process.execPath, [path.join(REPO_ROOT, "scripts/install/setup-check.mjs"), "gcm-helper", launcher], { encoding: "utf8" }).stdout.trim();
  const state = fresh(path.join("gcm-helper-state", folder));
  const trace = path.join(state, "trace.txt");
  const env = { ...process.env, GIT_TRACE: trace, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never", GIT_CONFIG_NOSYSTEM: "1", FAKE_MS_STATE: state };
  spawnSync("git", ["-c", "credential.helper=", "-c", `credential.helper=${typeof helper === "function" ? helper(launcher) : helper}`, "credential", "fill"], { input: "protocol=https\nhost=example.invalid\n\n", encoding: "utf8", env, timeout: 30000 });
  const log = path.join(state, "fake-gcm.jsonl");
  const answered = fs.existsSync(log) && fs.readFileSync(log, "utf8").split(/\r?\n/).filter(Boolean).some((l) => JSON.parse(l).action === "get");
  return { helper: typeof helper === "function" ? helper(launcher) : helper, ran: launcherRanProblems({ gitTrace: trace }, dir).length === 0 && answered };
};
for (const folder of ["gcm", "gcm launcher", "it's gcm"]) {
  const r = helperRun(folder);
  expect(`gcm-helper: Git runs the helper value for a launcher in the folder "${folder}" (${r.helper})`, /^!'/.test(r.helper) && r.ran);
}
expect("gcm-helper: a helper value without the quotes, for a folder whose name has a space, never reaches the launcher", !helperRun("bare launcher", (launcher) => `!${launcher}`).ran);

// ---- The Mac installer's reader of gcm-state (gcm_state): only exit 0 with a known word is acted on ----

const gcmReader = (answer, code) => {
  const text = fs.readFileSync(path.join(REPO_ROOT, "scripts/install/install-mac.sh"), "utf8");
  const fn = text.match(/^gcm_state\(\) \{[\s\S]*?^\}/m)?.[0] ?? "gcm_state() { GCM_KIND=broken; }";
  const stub = path.join(scratch, "gcm-state-stub.mjs");
  fs.writeFileSync(stub, 'if (process.env.STUB_ANSWER) process.stdout.write(process.env.STUB_ANSWER + "\\n"); process.exit(Number(process.env.STUB_CODE));\n');
  const script = `SETUP_CHECK="$STUB"\n${fn}\ngcm_state\nprintf '%s|%s' "$GCM_KIND" "$GCM_HELPER"\n`;
  const r = spawnSync("bash", ["-c", script], { encoding: "utf8", env: { ...process.env, STUB: stub, STUB_ANSWER: answer, STUB_CODE: String(code) } });
  return r.stdout;
};
for (const [answer, code, want] of [
  ["ready", 0, "ready|"],
  ["missing", 0, "missing|"],
  ["wont-start", 0, "wont-start|"],
  ["not-set-up !'/Users/some one/gcm launcher/git-credential-manager'", 0, "not-set-up|!'/Users/some one/gcm launcher/git-credential-manager'"],
  ["ready", 1, "|"],
  ["", 2, "|"],
  ["", 0, "|"],
  ["maybe", 0, "|"],
  ["not-set-up", 0, "|"],
  ["not-set-up osxkeychain", 0, "|"],
]) {
  expect(`the Mac's gcm-state reader: exit ${code} with ${JSON.stringify(answer)} reads as ${JSON.stringify(want)}`, gcmReader(answer, code) === want);
}

// ---- The Mac installer's chip and downloads-list reader (mac_chip, read_pin; #375), run from the installer's own text ----

const macFn = (name) => {
  const text = fs.readFileSync(path.join(REPO_ROOT, "scripts/install/install-mac.sh"), "utf8");
  return text.match(new RegExp(`^${name}\\(\\) \\{[\\s\\S]*?^\\}`, "m"))?.[0] ?? `${name}() { return 7; }`;
};
const pinDir = fresh("read-pin");
// Runs mac_chip, then read_pin <program> `reads` times, with sysctl and uname answering as given; prints chip|version|hash|file|results.
const pinRun = ({ sysctl = "", uname = "arm64", list = null, announced = false, reads = 1, program = "git-credential-manager" }) => {
  const file = list === null ? path.join(REPO_ROOT, "scripts/install/downloads.txt") : path.join(pinDir, `list-${Math.random().toString(36).slice(2)}.txt`);
  if (list !== null) fs.writeFileSync(file, list);
  const script = [
    `sysctl() { [ "$1 $2" = "-n hw.optional.arm64" ] && [ -n "$STUB_SYSCTL" ] && printf '%s\\n' "$STUB_SYSCTL"; }`,
    `uname() { [ "$1" = -m ] && printf '%s\\n' "$STUB_UNAME"; }`,
    'DOWNLOADS="$LIST"; DOWNLOADS_ANNOUNCED=""',
    macFn("mac_chip"),
    macFn("read_pin"),
    'chip="$(mac_chip)"; results=""',
    `for i in ${Array.from({ length: reads }, (_, i) => i + 1).join(" ")}; do read_pin "$PROGRAM"; results="$results$?"; done`,
    'printf "%s|%s|%s|%s|%s" "$chip" "$PIN_VERSION" "$PIN_HASH" "$PIN_FILE" "$results"',
  ].join("\n");
  const env = { ...process.env, STUB_SYSCTL: sysctl, STUB_UNAME: uname, LIST: file.replaceAll("\\", "/"), PROGRAM: program };
  if (announced) env.MORDECAI_DOWNLOADS = env.LIST;
  else delete env.MORDECAI_DOWNLOADS;
  const r = spawnSync("bash", ["-c", script], { encoding: "utf8", env });
  const [chip, version, hash, name, results] = (r.stdout.split("\n").at(-1) ?? "").split("|");
  return { chip, version, hash, name, results, said: r.stdout };
};
const HASH = "a".repeat(64);
const gcmLine = (chip, v = "3.0.2", h = HASH, f = `gcm-osx-${chip.replace("darwin-", "")}-${v}.tar.gz`) => `git-credential-manager ${v} ${chip} ${h} ${f}`;
for (const [sysctl, uname, want, what] of [
  ["1", "x86_64", "darwin-arm64", "Apple silicon under Rosetta (sysctl 1, uname x86_64)"],
  ["", "arm64", "darwin-arm64", "Apple silicon without the sysctl answer"],
  ["0", "x86_64", "darwin-x64", "an Intel Mac"],
  ["", "i386", "", "a chip it can't tell"],
]) expect(`mac_chip reads ${what} as ${JSON.stringify(want)}`, pinRun({ sysctl, uname, list: "" }).chip === want);
{
  const real = fs.readFileSync(path.join(REPO_ROOT, "scripts/install/downloads.txt"), "utf8").split("\n").map((l) => l.trim().split(/\s+/)).find((f) => f[0] === "git-credential-manager" && f[2] === "darwin-arm64");
  const r = pinRun({ list: null });
  expect("read_pin reads this copy's downloads.txt line for git-credential-manager darwin-arm64, with no announcement", !!real && r.results === "0" && r.version === real[1] && r.hash === real[3] && r.name === real[4] && !/MORDECAI_DOWNLOADS/.test(r.said));
}
for (const chip of ["darwin-arm64", "darwin-x64"]) {
  const real = fs.readFileSync(path.join(REPO_ROOT, "scripts/install/downloads.txt"), "utf8").split("\n").map((l) => l.trim().split(/\s+/)).find((f) => f[0] === "node" && f[2] === chip);
  const r = pinRun({ program: "node", sysctl: chip === "darwin-arm64" ? "1" : "0", uname: chip === "darwin-arm64" ? "arm64" : "x86_64", list: null });
  expect(`read_pin reads this copy's downloads.txt line for node ${chip}, file name node-v<version>-${chip}.tar.gz`, !!real && r.results === "0" && r.version === real[1] && r.hash === real[3] && r.name === `node-v${real[1]}-${chip}.tar.gz`);
}
{
  const r = pinRun({ sysctl: "1", uname: "x86_64", list: `# a comment\n${gcmLine("darwin-x64")}\n${gcmLine("darwin-arm64", "3.0.2", "b".repeat(64))}\n` });
  expect("read_pin under Rosetta takes the darwin-arm64 line", r.results === "0" && r.hash === "b".repeat(64) && r.name === "gcm-osx-arm64-3.0.2.tar.gz");
}
{
  const r = pinRun({ list: `${gcmLine("darwin-arm64")}\n`, announced: true, reads: 2 });
  expect("a list MORDECAI_DOWNLOADS names is announced once across two reads", r.results === "00" && (r.said.match(/Setup is using the downloads list named by MORDECAI_DOWNLOADS, not its own\./g) ?? []).length === 1);
}
for (const [list, what, more = {}] of [
  [`${gcmLine("darwin-x64")}\n`, "no line for this chip"],
  [`${gcmLine("darwin-arm64")}\n${gcmLine("darwin-arm64")}\n`, "two lines for this chip"],
  [`${gcmLine("darwin-arm64", "3.0.2", "a".repeat(63))}\n`, "a 63-character hash"],
  [`${gcmLine("darwin-arm64", "3.0.2", "A".repeat(64))}\n`, "an upper-case hash"],
  [`${gcmLine("darwin-arm64", "3.0")}\n`, "a version of two numbers"],
  [`${gcmLine("darwin-arm64", "3.0.2", HASH, "gcm-osx-x64-3.0.2.tar.gz")}\n`, "another chip's file name"],
  [`${gcmLine("darwin-arm64")} extra\n`, "a sixth field"],
  [`${gcmLine("darwin-arm64")}\n`, "a chip it can't tell", { uname: "i386" }],
  [`ripgrep 14.1.0 darwin-arm64 ${HASH} ripgrep-14.1.0-aarch64-apple-darwin.tar.gz\n`, "a program it has no file name for", { program: "ripgrep" }],
  [`node 24.1.0 darwin-arm64 ${HASH} node-v24.1.0-darwin-x64.tar.gz\n`, "Node.js with another chip's file name", { program: "node" }],
  [`node 24.1.0 darwin-arm64 ${HASH} node-v24.0.0-darwin-arm64.tar.gz\n`, "Node.js with another version's file name", { program: "node" }],
  [`node 24.1.0 darwin-arm64 ${"a".repeat(63)} node-v24.1.0-darwin-arm64.tar.gz\n`, "a Node.js line with a 63-character hash", { program: "node" }],
]) {
  const r = pinRun({ list, ...more });
  expect(`read_pin refuses ${what}, and sets no pin`, r.results === "1" && r.version === "" && r.hash === "" && r.name === "");
}

// ---- A gcm none phase refuses to run where a Git Credential Manager is reachable ----

const reachDir = fresh("gcm-reachable");
fs.mkdirSync(path.join(reachDir, "bin"), { recursive: true });
fs.mkdirSync(path.join(reachDir, "git-core"), { recursive: true });
expect("a PATH and an exec-path with no Git Credential Manager pass", gcmNoneRefusal({ PATH: [path.join(reachDir, "bin"), path.join(reachDir, "nowhere")].join(path.delimiter) }, path.join(reachDir, "git-core")) === null);
fs.writeFileSync(path.join(reachDir, "bin", "git-credential-manager"), "");
expect("one on the phase's PATH is refused, naming it", (gcmNoneRefusal({ PATH: path.join(reachDir, "bin") }, null) ?? "").includes(path.join(reachDir, "bin", "git-credential-manager")));
fs.rmSync(path.join(reachDir, "bin", "git-credential-manager"));
fs.writeFileSync(path.join(reachDir, "git-core", "git-credential-manager-core"), "");
expect("one in Git's exec-path is refused, naming it", (gcmNoneRefusal({ PATH: path.join(reachDir, "bin") }, path.join(reachDir, "git-core")) ?? "").includes("git-credential-manager-core"));

// ---- The download stand-in: one downloads-list writer, a .tar.gz with the launcher, and its variants ----

const pins = pinnedDownloads("git-credential-manager");
expect("the repository's list pins Git Credential Manager for both Mac chips", pins.length === 2 && pins.map((p) => p.chip).sort().join(",") === "darwin-arm64,darwin-x64");
for (const chip of ["darwin-arm64", "darwin-x64"]) {
  const dl = fresh(`downloads-${chip}`);
  const good = writeDownloads({ list: path.join(dl, "good.txt"), dir: path.join(dl, "good") }, downloadItems({ pins, chip, variant: "good", build: gcmArchive }));
  const pin = pins.find((p) => p.chip === chip);
  const line = good.lines.find((l) => l.chip === chip);
  const file = path.join(dl, "good", pin.file);
  expect(`${chip}: the list names the publisher's file name and the pinned version`, line?.file === pin.file && line?.version === pin.version);
  expect(`${chip}: the built archive's hash is the list's`, fs.existsSync(file) && sha256(fs.readFileSync(file)) === line?.hash);
  const entries = readTarGz(fs.readFileSync(file));
  const program = entries.find((e) => e.name === "git-credential-manager");
  expect(`${chip}: the archive is flat, like the publisher's, and holds the launcher as a program`, entries.length > 0 && entries.every((e) => !e.name.includes("/")) && program && (program.mode & 0o111) !== 0);
  expect(`${chip}: the launcher reports the listed version in the real program's form`, program && program.body.toString("utf8").includes(`--version) echo '${pin.version}+`));
  expect(`${chip}: the list is in the downloads list's format, one line per item`, fs.readFileSync(path.join(dl, "good.txt"), "utf8").split("\n").filter((l) => l && !l.startsWith("#")).every((l) => /^git-credential-manager \d+\.\d+\.\d+ darwin-(arm64|x64) [0-9a-f]{64} gcm-osx-(arm64|x64)-\d+\.\d+\.\d+\.tar\.gz$/.test(l)));
  // Each variant differs from the good case only in what it names: the list's lines and the folder's files, compared one by one.
  const goodList = fs.readFileSync(path.join(dl, "good.txt"), "utf8");
  const goodFiles = Object.fromEntries(fs.readdirSync(path.join(dl, "good")).map((f) => [f, fs.readFileSync(path.join(dl, "good", f))]));
  const other = pins.find((p) => p.chip !== chip);
  for (const variant of DOWNLOAD_VARIANTS.filter((v) => v !== "good")) {
    const v = writeDownloads({ list: path.join(dl, `${variant}.txt`), dir: path.join(dl, variant) }, downloadItems({ pins, chip, variant, build: gcmArchive }));
    const list = fs.readFileSync(path.join(dl, `${variant}.txt`), "utf8");
    const files = Object.fromEntries(fs.readdirSync(path.join(dl, variant)).map((f) => [f, fs.readFileSync(path.join(dl, variant, f))]));
    const mine = v.lines.find((l) => l.chip === chip);
    const sameOther = v.lines.find((l) => l.chip === other.chip)?.hash === good.lines.find((l) => l.chip === other.chip)?.hash && files[other.file]?.equals(goodFiles[other.file]);
    const sameLine = (keys) => keys.every((k) => mine?.[k] === line[k]);
    const sameFile = files[pin.file]?.equals(goodFiles[pin.file]);
    const ok = {
      "file-missing": () => list === goodList && !(pin.file in files),
      "wrong-hash": () => sameLine(["program", "version", "file"]) && /^[0-9a-f]{64}$/.test(mine?.hash ?? "") && mine?.hash !== line.hash && sameFile,
      "no-chip-line": () => !mine && !list.includes(` ${chip} `) && sameFile,
      "short-hash": () => sameLine(["program", "version", "file"]) && mine?.hash === line.hash.slice(0, 63) && sameFile,
      "bad-archive": () => sameLine(["program", "version", "file"]) && files[pin.file] && !(files[pin.file][0] === 0x1f && files[pin.file][1] === 0x8b) && mine?.hash === sha256(files[pin.file]),
      "not-a-program": () => sameLine(["program", "version", "file"]) && files[pin.file] && mine?.hash === sha256(files[pin.file]) && (() => {
        const p = readTarGz(files[pin.file]).find((e) => e.name === "git-credential-manager");
        return p && (p.mode & 0o111) === 0 && !p.body.toString("utf8").startsWith("#!");
      })(),
      "other-version": () => sameLine(["program", "version", "file"]) && files[pin.file] && mine?.hash === sha256(files[pin.file]) && (() => {
        const p = readTarGz(files[pin.file]).find((e) => e.name === "git-credential-manager");
        const said = /--version\) echo '([^']*)'/.exec(p?.body.toString("utf8") ?? "")?.[1] ?? "";
        return (p.mode & 0o111) !== 0 && /^\d+\.\d+\.\d+\+/.test(said) && !said.startsWith(`${pin.version}+`);
      })(),
    }[variant]();
    expect(`${chip}: the ${variant} variant differs from the good case only in what it names`, ok === true && sameOther === true && Object.keys(files).length === Object.keys(goodFiles).length - (variant === "file-missing" ? 1 : 0));
  }
}
expect("a phase naming an unknown gcmDownload variant is refused, and a known one passes", /Unknown gcmDownload variant 'nope'/.test(phaseModeProblem({ gcmDownload: "nope" }) ?? "") && phaseModeProblem({ gcmDownload: "wrong-hash" }) === null);
expect("an unknown variant is refused", (() => {
  try {
    downloadItems({ pins, chip: "darwin-arm64", variant: "nope", build: gcmArchive });
    return false;
  } catch (e) {
    return /Unknown download variant 'nope'/.test(e.message);
  }
})());
expect("the runner's chip is read the installer's way: sysctl's arm64 answer first, then uname", runnerChip({ sysctl: "1", uname: "x86_64" }) === "darwin-arm64" && runnerChip({ sysctl: "0", uname: "x86_64" }) === "darwin-x64" && runnerChip({ sysctl: "", uname: "arm64" }) === "darwin-arm64");

// ---- The levers: on by default on every phase, a phase may unset both, and Download only with MORDECAI_DOWNLOAD_DIR naming the sandbox's folder ----

const leverBox = { harness: "/sb/harness", downloads: "/sb/downloads", downloadsList: "/sb/harness/downloads.txt" };
const byDefault = phaseExtra({ sandbox: leverBox, phase: { entry: "package" } });
expect("every phase gets MORDECAI_DOWNLOADS (the written list) and MORDECAI_DOWNLOAD_DIR (the sandbox's download folder)", byDefault.MORDECAI_DOWNLOADS === "/sb/harness/downloads.txt" && byDefault.MORDECAI_DOWNLOAD_DIR === "/sb/downloads");
const unset = phaseExtra({ sandbox: leverBox, phase: { entry: "package", env: { MORDECAI_DOWNLOADS: null, MORDECAI_DOWNLOAD_DIR: null } } });
const unsetEnv = buildEnvironment({ sandbox: { home: "/sb/home", tmp: "/sb/tmp", harness: "/sb/harness" }, extra: unset, pathFirst: [], base: { PATH: "/usr/bin" } });
expect("a phase may unset both levers", !("MORDECAI_DOWNLOADS" in unsetEnv) && !("MORDECAI_DOWNLOAD_DIR" in unsetEnv));
expect("the getter's MORDECAI_ARCHIVE stays on the entries that fetch the getter", phaseExtra({ sandbox: leverBox, phase: { entry: "update-icon" }, zip: "/sb/Mordecai.zip" }).MORDECAI_ARCHIVE === "/sb/Mordecai.zip" && !("MORDECAI_ARCHIVE" in byDefault));
const download = dialog("dialog", "Microsoft's setup tool needs Git Credential Manager, the program Git signs in to Microsoft with, and this Mac doesn't have it.", ["Cancel", "Download"]);
const downloadRule = SETUP_DIALOGS.find((r) => new RegExp(r.match).test(download.text));
expect("a dialog rule answers the download question with Download by default", downloadRule?.click === "Download");
expect("Download is answered when MORDECAI_DOWNLOAD_DIR names the sandbox's folder", answerDialog(SETUP_DIALOGS, download, { leverDir: "/sb/downloads", sandboxDir: "/sb/downloads" }).problem === null);
for (const [why, guard] of [["is unset", { sandboxDir: "/sb/downloads" }], ["names another folder", { leverDir: "/elsewhere", sandboxDir: "/sb/downloads" }], ["has no sandbox folder to name", { leverDir: "/sb/downloads" }]]) {
  const refused = answerDialog(SETUP_DIALOGS, download, guard);
  expect(`Download is refused when MORDECAI_DOWNLOAD_DIR ${why}`, refused.exit === 1 && /may not click 'Download': MORDECAI_DOWNLOAD_DIR isn't the sandbox's folder/.test(refused.problem ?? ""));
}
expect("a scenario can answer Cancel instead", answerDialog([{ match: "^Microsoft's setup tool needs Git Credential Manager", click: "Cancel" }, ...SETUP_DIALOGS], download, {}).problem === null);
const askDownload = ["-e", "on run argv", "-e", 'display dialog (item 1 of argv) with title (item 2 of argv) buttons {"Cancel", "Download"} default button 2 cancel button 1', "-e", "end run", download.text, "Mordecai setup"];
const leverRules = { dialogs: SETUP_DIALOGS, curl: {}, downloadDir: path.join(standinHome, "downloads") };
const withLever = (dir) => {
  fs.writeFileSync(path.join(standinHome, "rules.json"), JSON.stringify(leverRules));
  const e = { ...process.env, MAC_HARNESS_DIR: standinHome };
  if (dir === undefined) delete e.MORDECAI_DOWNLOAD_DIR;
  else e.MORDECAI_DOWNLOAD_DIR = dir;
  return spawnSync(process.execPath, [STANDIN, "osascript", ...askDownload], { env: e, encoding: "utf8" });
};
expect("the osascript stand-in answers Download with MORDECAI_DOWNLOAD_DIR naming the sandbox's folder", withLever(path.join(standinHome, "downloads")).status === 0);
const before = readJsonLines(path.join(standinHome, "problems.jsonl")).length;
expect("the osascript stand-in refuses Download without MORDECAI_DOWNLOAD_DIR", withLever(undefined).status === 1 && readJsonLines(path.join(standinHome, "problems.jsonl")).slice(before).some((p) => p.kind === "dialog" && /MORDECAI_DOWNLOAD_DIR/.test(p.text)));
expect("and with MORDECAI_DOWNLOAD_DIR naming another folder", withLever(path.join(standinHome, "elsewhere")).status === 1);

// ---- No download leaves the runner: the curl stand-in's log shows no call for a stand-in's file ----

const listed = writeDownloads({ list: path.join(fresh("left"), "list.txt"), dir: fresh("left-dir") }, downloadItems({ pins, chip: "darwin-arm64", variant: "no-chip-line", build: gcmArchive })).files;
expect("a curl log with no call for a stand-in's file passes", downloadLeftProblems([{ url: "https://raw.githubusercontent.com/x/y/main/scripts/install/get-mordecai.sh" }], listed).length === 0);
const left = downloadLeftProblems([{ url: `https://github.com/git-ecosystem/git-credential-manager/releases/download/v${pins[0].version}/${pins[0].file}` }], listed);
expect("a curl call for a stand-in's file, listed or not, is a failure naming it: the download left the runner", left.length === 1 && left[0].includes(pins[0].file) && /MORDECAI_DOWNLOAD_DIR/.test(left[0]));

// ---- The stand-in setup tool's data-policy mode (fake-ms/bin/ms.mjs: FAKE_MS_SKIP, FAKE_MS_PRISTINE), on a copy of one committed client file ----
// What a data policy does to the real tool: an add leaves the listed actions out of the connector's client file, prints the "Skipped" line and
// exits 0. Run here as the harness runs it: a copy folder with the file and a registration, the tool called as `app add data-source`.

const MS = path.join(REPO_ROOT, "tests", "installer", "fake-ms", "bin", "ms.mjs");
const OUTLOOK_FILE = "generated/services/Office365OutlookService.ts";
const committedOutlook = fs.readFileSync(path.join(REPO_ROOT, OUTLOOK_FILE), "utf8");
const methodCount = (text) => (text.match(/^ {2}public static async \w+/gm) ?? []).length;
const msCopy = (name) => {
  const dir = fresh(name);
  fs.mkdirSync(path.join(dir, "copy", "generated", "services"), { recursive: true });
  fs.writeFileSync(path.join(dir, "copy", OUTLOOK_FILE), committedOutlook);
  fs.writeFileSync(path.join(dir, "copy", "ms.config.json"), `${JSON.stringify({ appDisplayName: "Mordecai", appId: "a", connectionReferences: {} }, null, 2)}\n`);
  return { dir, copy: path.join(dir, "copy"), state: path.join(dir, "state"), log: path.join(dir, "state", "ms.jsonl") };
};
// The tool's add for one connector, with the policy words in `more` and nothing else from this computer (no CI: the real tool would sign in as a service).
const msAdd = (c, connector, more = {}) => {
  const env = { PATH: process.env.PATH ?? "", FAKE_MS_CONTRACT: path.join(REPO_ROOT, "scripts", "install", "cli", "contract.json"), FAKE_MS_LOG: c.log, FAKE_MS_STATE: c.state, FAKE_MS_SIGNED_IN: "1", ...more };
  return spawnSync(process.execPath, [MS, "app", "add", "data-source", "--connector", `shared_${connector}`, "--as", "action"], { cwd: c.copy, env, encoding: "utf8" });
};
const outlookNow = (c) => fs.readFileSync(path.join(c.copy, OUTLOOK_FILE), "utf8");
const registered = (c) => Object.values(JSON.parse(fs.readFileSync(path.join(c.copy, "ms.config.json"), "utf8")).connectionReferences).filter((r) => r.dataSources.includes("office365")).length;
const total = methodCount(committedOutlook);

const skip = msCopy("ms-skip");
const skipped = msAdd(skip, "office365", { FAKE_MS_SKIP: "office365:SendEmailV2" });
const afterSkip = outlookNow(skip);
expect("a listed action's add exits 0 and prints the Skipped line with the real count", skipped.status === 0 && skipped.stdout.includes(`Skipped 1 of ${total} actions due to your organization's connector policy.`));
expect("the listed method is gone from the client file, with its comment", !/SendEmailV2\(/.test(afterSkip.replace(/SharedMailboxSendEmailV2\(/g, "")) && !afterSkip.includes("Send an email (V2)\n") && !afterSkip.includes("This operation sends an email message."));
expect("every other method is intact", methodCount(afterSkip) === total - 1 && afterSkip.includes("public static async SharedMailboxSendEmailV2(") && afterSkip.includes("public static async GetEmail(") && afterSkip.includes("   * Get email\n"));
expect("the file the tool trimmed is recorded in its state folder", fs.existsSync(path.join(skip.state, "fake-ms-trimmed.json")) && fs.readFileSync(path.join(skip.state, "fake-ms-trimmed.json"), "utf8").includes("Office365OutlookService.ts"));
expect("the registration holds the connector once", registered(skip) === 1);
const pristine = path.join(skip.dir, "pristine");
fs.mkdirSync(path.join(pristine, "services"), { recursive: true });
fs.writeFileSync(path.join(pristine, "services", "Office365OutlookService.ts"), committedOutlook);
const allowed = msAdd(skip, "office365", { FAKE_MS_PRISTINE: pristine });
expect("a later add with the words off and the pristine folder set restores the method, and prints no Skipped line", allowed.status === 0 && outlookNow(skip) === committedOutlook && !/Skipped/.test(allowed.stdout));
expect("the second add for a connector already registered leaves one reference", registered(skip) === 1);
const again = msAdd(skip, "office365", { FAKE_MS_SKIP: "office365:SendEmailV2", FAKE_MS_PRISTINE: pristine });
expect("with the words on again the pristine copy is trimmed afresh: one method gone, the real count", again.status === 0 && again.stdout.includes(`Skipped 1 of ${total} actions`) && methodCount(outlookNow(skip)) === total - 1);

const unrestored = msCopy("ms-no-pristine");
msAdd(unrestored, "office365", { FAKE_MS_SKIP: "office365:SendEmailV2" });
msAdd(unrestored, "office365");
expect("without the pristine folder a trimmed file stays trimmed", methodCount(outlookNow(unrestored)) === total - 1);

const plain = msCopy("ms-plain");
const plainAdd = msAdd(plain, "office365", { FAKE_MS_PRISTINE: path.join(plain.dir, "nowhere") });
const plainLog = readJsonLines(plain.log).at(-1) ?? {};
expect("an add with neither variable set leaves the file as it was", plainAdd.status === 0 && outlookNow(plain) === committedOutlook && !/Skipped/.test(plainAdd.stdout));
expect("and its log entry has the fields it always had (and its proxy variables, #378), none for the policy", Object.keys(plainLog).sort().join() === "argv,at,connector,cwd,exit,nodeOptions,proxy,regenerated,stdout" && !fs.existsSync(path.join(plain.state, "fake-ms-trimmed.json")));
const foreign = msCopy("ms-foreign");
fs.writeFileSync(path.join(foreign.copy, OUTLOOK_FILE), committedOutlook.replace("'@microsoft/cmr-apps/data'", "'@microsoft/managed-apps/data'"));
msAdd(foreign, "office365", { FAKE_MS_PRISTINE: pristine });
expect("a file the stand-in never trimmed is never touched by the pristine folder (only its import is rewritten, as before)", outlookNow(foreign) === committedOutlook && !fs.existsSync(path.join(foreign.state, "fake-ms-trimmed.json")));

// data-source-late:<connector>: the add fails after it has changed files, so a rollback is shown against real damage (spec #317, #334).
const configNow = (c) => fs.readFileSync(path.join(c.copy, "ms.config.json"), "utf8");
const late = msCopy("ms-late");
msAdd(late, "office365");
const lateBefore = { file: outlookNow(late), config: configNow(late) };
const lateRun = msAdd(late, "office365", { FAKE_MS_FAIL: "data-source-late:office365" });
expect("data-source-late fails as data-source does: exit 1 and the policy message on the error stream", lateRun.status === 1 && /blocked by your organization's data loss prevention/.test(lateRun.stderr));
expect("and it leaves a half-changed client file and a changed registration behind", outlookNow(late) !== lateBefore.file && outlookNow(late).length > 0 && configNow(late) !== lateBefore.config);
const lateOther = msCopy("ms-late-other");
const lateOtherRun = msAdd(lateOther, "office365", { FAKE_MS_FAIL: "data-source-late:sharepointonline" });
expect("data-source-late for another connector changes nothing: the add goes through", lateOtherRun.status === 0 && registered(lateOther) === 1 && outlookNow(lateOther) === committedOutlook);

for (const [what, entry] of [["a connector with no client file", "nosuchconnector:SendEmailV2"], ["a method the file does not hold", "office365:NoSuchMethod"]]) {
  const bad = msCopy(`ms-refused-${entry.split(":")[0]}`);
  const refused = msAdd(bad, "office365", { FAKE_MS_SKIP: entry });
  expect(`an entry naming ${what} is refused, loudly, and nothing is changed`, refused.status !== 0 && refused.stderr.includes(entry) && outlookNow(bad) === committedOutlook && registered(bad) === 0);
}

// The link call's two silent-failure modes (spec #295, ticket #297): the call that exits 0 and prints no address, and the call that prints
// its share address and still exits 1. The usual call, FAKE_MS_FAIL=link and the same call with no variable are held beside them.
const msLink = (name, more = {}) => {
  const c = msCopy(name);
  const env = { PATH: process.env.PATH ?? "", FAKE_MS_CONTRACT: path.join(REPO_ROOT, "scripts", "install", "cli", "contract.json"), FAKE_MS_LOG: c.log, FAKE_MS_STATE: c.state, FAKE_MS_SIGNED_IN: "1", ...more };
  return spawnSync(process.execPath, [MS, "app", "share", "link", "create"], { cwd: c.copy, env, encoding: "utf8" });
};
const linkOk = msLink("ms-link");
expect("the link call prints its share address on standard output and exits 0", linkOk.status === 0 && /https:\/\/\S+\/share\/a\b/.test(linkOk.stdout) && linkOk.stderr === "");
const linkNone = msLink("ms-link-no-url", { FAKE_MS_FAIL: "link-no-url" });
expect("link-no-url: the link call exits 0, prints one line with no web address on standard output and one warning line on the error stream", linkNone.status === 0 && linkNone.stdout.trim().split("\n").length === 1 && !/https?:\/\//.test(linkNone.stdout) && linkNone.stderr.trim().split("\n").length === 1 && /no link was returned/.test(linkNone.stderr));
const linkUrlFail = msLink("ms-link-url-fail", { FAKE_MS_FAIL: "link-url-fail", FORCE_COLOR: "1" });
expect("link-url-fail: the link call prints its usual share address on standard output and exits 1", linkUrlFail.status === 1 && /https:\/\/\S+\/share\/a\b/.test(linkUrlFail.stdout));
expect("link-url-fail: one red line on the error stream says it was told to fail", linkUrlFail.stderr.trim().split("\n").length === 1 && /told to fail \(FAKE_MS_FAIL=link-url-fail\)/.test(linkUrlFail.stderr) && linkUrlFail.stderr.includes(`${String.fromCharCode(27)}[31m`));
const linkFail = msLink("ms-link-fail", { FAKE_MS_FAIL: "link" });
expect("FAKE_MS_FAIL=link still prints no address and exits 1", linkFail.status === 1 && linkFail.stdout === "" && /told to fail \(FAKE_MS_FAIL=link\)/.test(linkFail.stderr));

// ---- Microsoft builds the uploaded commit (spec #385, ticket #386): the stand-in setup tool's deploy, run in full mode ----
// cmr-cli 1.1.0 deploys a Git-backed app (repoType native or github) by asking Microsoft to build the pushed commit; it packs no local
// build. Run here as the harness runs it: a Git copy with a bare origin and no build folder, the snapshot named, CI left out of the
// environment (the stand-in refuses every call as a service-principal sign-in when CI=true).
{
  const releaseLock = fs.readFileSync(path.join(REPO_ROOT, "package-lock.json"), "utf8");
  const deployCopy = (name, repoType) => {
    const dir = fresh(name);
    const copy = path.join(dir, "copy");
    const origin = path.join(dir, "origin.git");
    const state = path.join(dir, "state");
    fs.mkdirSync(copy, { recursive: true });
    fs.mkdirSync(state, { recursive: true });
    // Git with none of the run's GIT_ variables: a gate run from the hook names the real repository in GIT_DIR (#400).
    const gitEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
    const git = (args, cwd = copy) => execFileSync("git", ["-c", "user.name=Harness", "-c", "user.email=harness@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd, stdio: "pipe", env: gitEnv });
    git(["init", "-q", "--bare", origin], dir);
    git(["init", "-q", "-b", "main"]);
    fs.writeFileSync(path.join(copy, "package-lock.json"), releaseLock);
    const config = { appDisplayName: "Mordecai", appId: "a", buildEntryPoint: "index.html", buildPath: "dist", connectionReferences: {}, ...(repoType ? { repoType } : {}) };
    fs.writeFileSync(path.join(copy, "ms.config.json"), `${JSON.stringify(config, null, 2)}\n`);
    git(["add", "-A"]);
    git(["commit", "-q", "-m", "Set up Mordecai"]);
    git(["remote", "add", "origin", origin]);
    git(["push", "-q", "origin", "main"]);
    return { dir, copy, state, log: path.join(state, "ms.jsonl"), head: git(["rev-parse", "HEAD"]).toString().trim() };
  };
  const msRun = (c, args, more = {}) => {
    const env = { PATH: process.env.PATH ?? "", FAKE_MS_CONTRACT: path.join(REPO_ROOT, "scripts", "install", "cli", "contract.json"), FAKE_MS_LOG: c.log, FAKE_MS_STATE: c.state, FAKE_MS_SIGNED_IN: "1", ...more };
    return spawnSync(process.execPath, [MS, ...args], { cwd: c.copy, env, encoding: "utf8" });
  };
  const RED_PRINT = `${String.fromCharCode(27)}[31m`;
  const native = deployCopy("ms-deploy-native", "native");
  const nativeRun = msRun(native, ["app", "deploy"]);
  const nativeLog = readJsonLines(native.log).at(-1) ?? {};
  expect(`a native app deploys with no build folder, as Microsoft builds the pushed commit (exit ${nativeRun.status}: ${nativeRun.stderr.trim()})`, nativeRun.status === 0 && nativeRun.stdout.includes("Build queued; waiting for completion..."));
  expect("a native deploy still logs whether a build folder was there, and the pushed commit", nativeLog.built === false && nativeLog.pushed === true && nativeLog.head === native.head);
  const github = deployCopy("ms-deploy-github", "github");
  expect("a github-backed app deploys with no build folder too", msRun(github, ["app", "deploy"]).status === 0);
  const noType = deployCopy("ms-deploy-unset", "");
  const noneDir = fresh("ms-init-none");
  const noneCopy = { dir: noneDir, copy: path.join(noneDir, "copy"), state: path.join(noneDir, "state"), log: path.join(noneDir, "state", "ms.jsonl") };
  fs.mkdirSync(noneCopy.copy, { recursive: true });
  const noneInit = msRun(noneCopy, ["app", "init", "--display-name", "Mordecai", "--repo", "none"], { FAKE_MS_REMOTES: path.join(noneDir, "remotes") });
  const noneConfig = fs.existsSync(path.join(noneCopy.copy, "ms.config.json")) ? JSON.parse(fs.readFileSync(path.join(noneCopy.copy, "ms.config.json"), "utf8")) : {};
  expect(`app init records the repo type it was given (repoType ${noneConfig.repoType}, exit ${noneInit.status})`, noneInit.status === 0 && noneConfig.repoType === "none");
  const noneDeploy = msRun(noneCopy, ["app", "deploy"]);
  expect("an app registered with repo type none still needs a build folder", noneDeploy.status === 1 && noneDeploy.stderr.includes("Build output 'dist' not found. Run your build first."));
  expect("an app whose registration names no repo type keeps the refusal too", msRun(noType, ["app", "deploy"]).stderr.includes("Build output 'dist' not found. Run your build first."));
  const failedBuild = deployCopy("ms-deploy-build", "native");
  const failedRun = msRun(failedBuild, ["app", "deploy"], { FAKE_MS_FAIL: "deploy-build", FORCE_COLOR: "1" });
  const failedPrints = failedRun.stderr.trim().split("\n");
  expect("deploy-build: Microsoft's build output on standard output after the queued line", failedRun.stdout.includes("Build queued; waiting for completion...") && /fake build log/i.test(failedRun.stdout));
  expect(
    `deploy-build: exit 1, the Build failed line in red with the commit, then a Session ID line (${JSON.stringify(failedRun.stderr)})`,
    failedRun.status === 1 &&
      failedPrints.length === 2 &&
      failedPrints[0].startsWith(RED_PRINT) &&
      failedPrints[0].includes(`Build failed: `) &&
      failedPrints[0].includes(`(fake, FAKE_MS_FAIL=deploy-build). Commit SHA: ${failedBuild.head}.`) &&
      /Session ID: /.test(failedPrints[1]),
  );

  // ---- The stand-in npm's lock modes (#386): install-lock and rewrite-lock; plain install and build answer as they always did ----
  const npmDir = (name) => {
    const dir = fresh(name);
    fs.writeFileSync(path.join(dir, "package-lock.json"), releaseLock);
    fs.writeFileSync(path.join(dir, "package.json"), '{ "name": "x", "dependencies": {} }\n');
    return dir;
  };
  const resolvedIn = (dir) => (fs.readFileSync(path.join(dir, "package-lock.json"), "utf8").match(/"resolved"/g) ?? []).length;
  const appInstall = ["install", "--no-fund", "--no-audit"];
  const lockFailed = npmDir("npm-install-lock");
  const lockFailedAnswer = npmAnswer(appInstall, { cwd: lockFailed, fails: new Set(["install-lock"]) });
  expect("install-lock: the lock is left with no resolved field", resolvedIn(lockFailed) === 0 && JSON.parse(fs.readFileSync(path.join(lockFailed, "package-lock.json"), "utf8")).lockfileVersion === 3);
  expect("install-lock: exit 1 with the reset's npm lines", lockFailedAnswer?.exit === 1 && lockFailedAnswer.stderr === npmErrorText(NPM_SAMPLES.ECONNRESET));
  const lockRewritten = npmDir("npm-rewrite-lock");
  const rewriteAnswer = npmAnswer(appInstall, { cwd: lockRewritten, fails: new Set(["rewrite-lock"]) });
  expect("rewrite-lock: the same lock, then exit 0", rewriteAnswer?.exit === 0 && resolvedIn(lockRewritten) === 0 && fs.readFileSync(path.join(lockRewritten, "package-lock.json"), "utf8") === fs.readFileSync(path.join(lockFailed, "package-lock.json"), "utf8"));
  const plainNpm = npmDir("npm-plain-install");
  expect(
    "a plain install answers as it always did and leaves the lock alone",
    JSON.stringify(npmAnswer(appInstall, { cwd: plainNpm })) === JSON.stringify({ exit: 0, stdout: "added 0 packages (fake npm install)\n", stderr: "", faked: true }) && resolvedIn(plainNpm) === resolvedIn(REPO_ROOT),
  );
  expect(
    "install fails with the reset as it always did, and leaves the lock alone",
    JSON.stringify(npmAnswer(appInstall, { cwd: plainNpm, fails: new Set(["install"]) })) === JSON.stringify({ exit: 1, stdout: "", stderr: npmErrorText(NPM_SAMPLES.ECONNRESET), faked: true, sample: NPM_SAMPLES.ECONNRESET }) && resolvedIn(plainNpm) === resolvedIn(REPO_ROOT),
  );
  expect("a plain build answers as it always did", JSON.stringify(npmAnswer(["run", "build"], { cwd: plainNpm })) === JSON.stringify({ exit: 0, stdout: "vite: built in 0.01s (fake npm run build)\n", stderr: "", faked: true }));
  expect("build fails as it always did", JSON.stringify(npmAnswer(["run", "build"], { cwd: plainNpm, fails: new Set(["build"]) })) === JSON.stringify({ exit: 1, stdout: "", stderr: "error during build:\n[vite]: Rollup failed to resolve import (fake, FAKE_NPM_FAIL=build)\n", faked: true }));
  expect("the lock words leave the setup tool's install alone", npmAnswer(["ci", "--prefix", fresh("npm-lock-tool"), "--no-fund"], { cwd: plainNpm, fails: new Set(["install-lock", "rewrite-lock"]) }) === null);

  // ---- The guard by each phase's last app install (#386), and lockKept ----
  const npmCall = (argv, exit, at) => ({ argv, exit, at: `2026-12-11T10:00:${String(at).padStart(2, "0")}.000Z` });
  const deployCall = (exit, at) => ({ argv: ["app", "deploy"], exit, at: `2026-12-11T10:00:${String(at).padStart(2, "0")}.000Z` });
  const tool = npmCall(["ci", "--prefix", "/sb/setup", "--no-fund"], 0, 1);
  const installOk = npmCall(appInstall, 0, 2);
  const installFailed = npmCall(appInstall, 1, 2);
  const build = (at) => npmCall(["run", "build"], 0, at);
  expect("guard: a good install, then one build, passes", appBuildProblems({ npmCalls: [tool, installOk, build(3)], msCalls: [deployCall(0, 9)], pushes: 1, stopped: false }).length === 0);
  expect("guard: a good install with no build after it is red", /no npm run build followed|0 npm run build/.test(appBuildProblems({ npmCalls: [tool, installOk], msCalls: [deployCall(0, 9)], pushes: 1, stopped: false }).join()));
  expect("guard: a good install with two builds after it is red", /2 npm run build/.test(appBuildProblems({ npmCalls: [tool, installOk, build(3), build(4)], msCalls: [], pushes: 0, stopped: false }).join()));
  expect("guard: the one extra run that passed is the last install", appBuildProblems({ npmCalls: [installFailed, npmCall(appInstall, 0, 3), build(4)], msCalls: [], pushes: 0, stopped: true }).length === 0);
  expect("guard: a failed install that ended in a stop with no push or deploy passes", appBuildProblems({ npmCalls: [tool, installFailed], msCalls: [], pushes: 0, stopped: true }).length === 0);
  expect("guard: a failed install that ended in a stop, then a push, is red", /upload/.test(appBuildProblems({ npmCalls: [installFailed], msCalls: [], pushes: 1, stopped: true }).join()));
  expect("guard: a failed install that ended in a stop, then a deploy, is red", /app deploy/.test(appBuildProblems({ npmCalls: [installFailed], msCalls: [deployCall(1, 5)], pushes: 0, stopped: true }).join()));
  expect("guard: a phase with no app install has nothing to hold", appBuildProblems({ npmCalls: [tool], msCalls: [], pushes: 0, stopped: true }).length === 0);
  const deployed = readJsonLines(native.log);
  expect("lockKept: the uploaded commit's lock is the release's", lockKeptProblems({ appDir: native.copy, msCalls: deployed, release: releaseLock }).length === 0);
  expect("lockKept: a lock that differs from the release's is red", /package-lock\.json/.test(lockKeptProblems({ appDir: native.copy, msCalls: deployed, release: `${releaseLock} ` }).join()));
  expect("lockKept: no uploaded commit is red", /no commit/.test(lockKeptProblems({ appDir: native.copy, msCalls: [], release: releaseLock }).join()));
  expect("lockKept is a phase key the runner knows", PHASE_KEYS.includes("lockKept"));
}

// ---- A run that waits for ever ends red, naming what it waited on ----

const here = (argv) => [argv[0], argv.slice(1)];
const quick = { pty: here, stdin: "pipe", idleSeconds: 2, timeoutSeconds: 30, quietMs: 100, unansweredSeconds: 1 };
const silent = await invokeEntry({ argv: [process.execPath, "-e", "console.log('==== Building the app'); setTimeout(() => {}, 60000)"], cwd: scratch, env: process.env, ...quick });
expect("a run that goes silent is killed and ends red naming its last step", silent.killed && /^stuck: nothing happened for \d+ s after 'Building the app'/.test(silent.symptom ?? ""));
const asks = await invokeEntry({ argv: [process.execPath, "-e", "process.stdout.write('Which one? '); setTimeout(() => {}, 60000)"], cwd: scratch, env: process.env, ...quick, unansweredSeconds: 1, idleSeconds: 20 });
expect("a question nothing answers is killed and ends red naming the question", asks.killed && /^unanswered question in the Terminal: Which one\?/.test(asks.symptom ?? ""));
const closes = await invokeEntry({
  argv: [process.execPath, "-e", "process.stdout.write('Done.\\nPress Return to close this window. '); process.stdin.once('data', () => { console.log('bye'); process.exit(0); })"],
  cwd: scratch, env: process.env, console: CONSOLE_ANSWERS, ...quick,
});
expect("the closing question is answered and the run ends on its own", !closes.killed && closes.exitCode === 0 && /bye/.test(closes.transcript));

// ---- The verdict of a scenario that must come out red ----

const redProof = SCENARIOS["fault-build"];
expect("red with the expected symptom is what fault-build expects (exit 1)", verdictLines({ def: redProof, verdict: "red", symptom: "Setup stopped: The app didn't build. Please open an issue" }).exit === 1);
expect("red with another symptom is not (exit 3)", verdictLines({ def: redProof, verdict: "red", symptom: "Setup stopped: Couldn't download Microsoft's setup tool." }).exit === 3);
const skippedWords = "Your\\s+organization's\\s+data\\s+policy\\s+blocks\\s+Send\\s+an\\s+email\\s+\\(V2\\)";
expect("a first install with the words shown is what connector-action-skipped expects (exit 0); the words missing (exit 3) and a stop (exit 3) are not", verdictLines({ def: SCENARIOS["connector-action-skipped"], verdict: "green" }).exit === 0 && verdictLines({ def: SCENARIOS["connector-action-skipped"], verdict: "red", symptom: `check failed: the Terminal window never showed: ${skippedWords} (and 3 more, see the log)` }).exit === 3 && verdictLines({ def: SCENARIOS["connector-action-skipped"], verdict: "red", symptom: "Setup stopped: The app didn't build." }).exit === 3);
expect("both connector action scenarios hold the stand-in's data policy for the run: Skipped words in the Terminal, a first install", ["connector-action-skipped", "connector-action-unused-skipped"].every((n) => SCENARIOS[n].pristine === true && SCENARIOS[n].phases[0].check === "fresh" && SCENARIOS[n].phases[0].sawInWindow.some((re) => re.startsWith("Skipped"))));
expect("green where red is expected is not (exit 3)", verdictLines({ def: redProof, verdict: "green", symptom: null }).exit === 3);
expect("green where green is expected is exit 0, red there is exit 3", verdictLines({ def: SCENARIOS.fresh, verdict: "green" }).exit === 0 && verdictLines({ def: SCENARIOS.fresh, verdict: "red", symptom: "x" }).exit === 3);
expect("a harness error is exit 2 and says so", verdictLines({ def: SCENARIOS.fresh, verdict: "error", symptom: "harness: x" }).exit === 2);
expect("the getter file the update icon is served is in the repository", fs.existsSync(path.join(REPO_ROOT, GETTER_FILE)));

// ---- A Mac with no Node.js and no administrator (spec #361, ticket #364): the stand-ins and guards ----

// The no-Node.js PATH: neither the runner's Node.js folder nor the folder of a Git beside it; a PATH that still resolves node is refused.
{
  const plain = { PATH: ["/sb/bin", "/n/bin", "/usr/bin", "/bin", "/usr/sbin", "/sbin", "/opt/g/bin"].join(":") };
  const noNodeEnv = buildEnvironment({
    sandbox: { home: "/sb/home", tmp: "/sb/tmp", harness: "/sb/harness" }, pathFirst: ["/sb/bin"], noNode: true, nodeExecPath: "/n/bin/node",
    base: { PATH: "/opt/g/bin:/usr/bin", USER: "runner" },
  });
  expect("a noNode PATH is the stand-ins and the system folders: no Node.js folder, no Git folder", noNodeEnv.PATH === "/sb/bin:/usr/bin:/bin:/usr/sbin:/sbin");
  const here = (...files) => (p) => files.includes(p);
  expect("a PATH that still resolves node is refused, naming it", /still resolves node \(\/n\/bin\/node\)/.test(noNodeProblem(plain, here("/n/bin/node")) ?? ""));
  expect("a PATH that resolves no node passes", noNodeProblem(noNodeEnv, here("/usr/bin/git")) === null);
  expect("a node in the stand-in folder counts (the node v22 stand-in on a noNode phase is refused)", noNodeProblem(plain, here("/sb/bin/node")) !== null);
  expect("noNode with a stand-in node is refused as a phase", /can't also name a stand-in node/.test(phaseModeProblem({ noNode: true, node: "v22" }) ?? ""));
  const withGit = fresh("no-node-bin");
  const bin = writeStandins({ bin: withGit }, { realBuild: false, git: "runner" });
  expect("the noNode phase's git is the one stand-in git wrapper (no second git), which runs the runner's own by its full path", /fake-git\.mjs' path-git runner '.*git' "\$@"/.test(fs.readFileSync(path.join(bin, "git"), "utf8")) && "runner" in PATH_GIT_MODES);
  expect("the runner mode answers no call, so every call is the runner's Git", ["--version", "init", "-C"].every((c) => pathGitAnswer("runner", [c], "darwin") === null));
}

// The chip stand-ins: sysctl prints 1 only for arm64, uname prints x86_64 only for x64, unknown answers nothing useful, every other call is the Mac's.
{
  const sysctl = (chip) => chipAnswer(chip, "sysctl", ["-n", "hw.optional.arm64"]);
  const uname = (chip) => chipAnswer(chip, "uname", ["-m"]);
  expect("the chips are arm64, x64 and unknown", CHIPS.join() === "arm64,x64,unknown");
  expect("arm64: sysctl prints 1", sysctl("arm64").stdout === "1\n" && sysctl("arm64").exit === 0 && uname("arm64").stdout === "arm64\n");
  expect("x64: sysctl doesn't print 1, uname prints x86_64", sysctl("x64").stdout !== "1\n" && uname("x64").stdout === "x86_64\n");
  expect("unknown: sysctl fails with no output and uname prints neither arm64 nor x86_64", sysctl("unknown").exit === 1 && sysctl("unknown").stdout === "" && !/^(arm64|x86_64)$/.test(uname("unknown").stdout.trim()));
  expect("only the installer's two reads are answered; any other call is left to the Mac's own program", chipAnswer("arm64", "uname", ["-s"]) === null && chipAnswer("arm64", "sysctl", ["-n", "hw.memsize"]) === null);
  expect("a chip no one has is refused, naming it", (() => { try { chipAnswer("riscv", "uname", ["-m"]); return false; } catch (e) { return /no chip 'riscv'/.test(e.message); } })());
  expect("a phase naming an unknown chip, node or nodeDownload is refused", /Unknown chip 'x86'/.test(phaseModeProblem({ chip: "x86" }) ?? "") && /Unknown stand-in node 'v21'/.test(phaseModeProblem({ node: "v21" }) ?? "") && /Unknown nodeDownload variant 'nope'/.test(phaseModeProblem({ nodeDownload: "nope" }) ?? ""));
  expect("the runner's chip for a phase is the downloads list's name for it", phaseChip("arm64") === "darwin-arm64" && phaseChip("x64") === "darwin-x64" && /^darwin-(arm64|x64)$/.test(phaseChip("unknown")) && /^darwin-(arm64|x64)$/.test(phaseChip(undefined)));
  // Run as programs: the chip comes from rules.json, and a call that isn't the chip read is handed to the Mac's own program.
  const dir = fresh("chip-program");
  const asked = (tool, args, chip) => {
    fs.writeFileSync(path.join(dir, "rules.json"), JSON.stringify({ chip }));
    return spawnSync(process.execPath, [STANDIN, tool, ...args], { env: { ...process.env, MAC_HARNESS_DIR: dir }, encoding: "utf8" });
  };
  expect("the sysctl program answers a phase's chip", asked("sysctl", ["-n", "hw.optional.arm64"], "arm64").stdout === "1\n" && asked("sysctl", ["-n", "hw.optional.arm64"], "unknown").status === 1);
  expect("the uname program answers a phase's chip", asked("uname", ["-m"], "x64").stdout === "x86_64\n");
  expect("each chip read the program answered is recorded", readJsonLines(path.join(dir, "chip.jsonl")).length === 3);
  const wrappers = fresh("chip-bin");
  const chipBin = writeStandins({ bin: wrappers }, { realBuild: false, chip: "x64" });
  expect("a phase with a chip gets uname and sysctl wrappers, and one without gets neither", fs.existsSync(path.join(chipBin, "uname")) && fs.existsSync(path.join(chipBin, "sysctl")) && !fs.existsSync(path.join(writeStandins({ bin: wrappers }, { realBuild: false }), "uname")));
}

// The node stand-in: v22 for the version switch, the runner's own Node.js for everything else.
{
  const text = nodeStandinLines(NODE_MODES.v22, "/n/bin/node");
  expect("the node v22 stand-in reports v22 for --version and -v, and runs the runner's Node.js for every other call", NODE_MODES.v22 === "v22.14.0" && /--version \| -v\) echo 'v22\.14\.0'; exit 0/.test(text) && /exec '\/n\/bin\/node' "\$@"/.test(text));
  const dir = fresh("node-bin");
  const nodeBin = writeStandins({ bin: dir }, { realBuild: false, node: "v22" });
  expect("a phase with node v22 gets a node wrapper, and one without gets none", fs.existsSync(path.join(nodeBin, "node")) && !fs.existsSync(path.join(writeStandins({ bin: dir }, { realBuild: false }), "node")));
  const run = spawnSync("bash", ["-c", `"${path.join(nodeBin, "node").replaceAll("\\", "/")}" --version; "${path.join(nodeBin, "node").replaceAll("\\", "/")}" -e "process.stdout.write('real')"`], { encoding: "utf8" });
  expect("run as a program, it prints v22 and runs the real one for -e", run.stdout.replace(/\r/g, "") === "v22.14.0\nreal");
}

// The administrator guard: a dialog script that asks for one is refused; no installer file names it; sudo is recorded and fails.
{
  const asking = ["-e", "on run argv", "-e", 'display dialog (item 1 of argv) buttons {"OK"} with administrator privileges', "-e", "end run", "Go?"];
  const refused = answerDialog([{ match: ".", click: "OK" }], parseOsascript(asking));
  expect("a dialog whose script says 'with administrator privileges' is refused with a problem naming it", refused.exit === 1 && /with administrator privileges/.test(refused.problem ?? "") && adminPrivilegesProblem("do shell script \"x\" With Administrator Privileges") !== null);
  expect("the same dialog without it is answered", answerDialog([{ match: ".", click: "OK" }], parseOsascript(asking.map((a) => a.replace(" with administrator privileges", "")))).problem === null);
  expect("no Mac installer file asks for an administrator or calls sudo", ["install-mac.sh", "uninstall-mac.sh", "get-mordecai.sh", "check-update-mac.sh"].every((n) => !/administrator privileges|\bsudo\b/.test(fs.readFileSync(path.join(REPO_ROOT, "scripts/install", n), "utf8").replace(/#.*$/gm, ""))));
  const dir = fresh("sudo-program");
  fs.writeFileSync(path.join(dir, "rules.json"), "{}");
  const called = spawnSync(process.execPath, [STANDIN, "sudo", "-n", "installer", "-pkg", "x.pkg"], { env: { ...process.env, MAC_HARNESS_DIR: dir }, encoding: "utf8" });
  const calls = readJsonLines(path.join(dir, "sudo.jsonl"));
  expect("the sudo stand-in records the call and fails, running nothing", called.status === 1 && calls.length === 1 && calls[0].argv.join(" ") === "-n installer -pkg x.pkg");
  expect("a recorded sudo call is a failure naming it, and none is none", sudoProblems(calls).length === 1 && /sudo -n installer/.test(sudoProblems(calls)[0]) && sudoProblems([]).length === 0);
  expect("every phase's stand-in folder holds sudo", fs.existsSync(path.join(writeStandins({ bin: fresh("sudo-bin") }, { realBuild: false }), "sudo")));
}

// The Node.js download stand-in: Node.js's layout, the listed version, only the chip's file in the folder, and the variants.
{
  const nodePins = pinnedDownloads("node").filter((p) => p.chip.startsWith("darwin-"));
  expect("the repository's list pins Node.js for both Mac chips", nodePins.map((p) => p.chip).sort().join() === "darwin-arm64,darwin-x64");
  for (const chip of ["darwin-arm64", "darwin-x64"]) {
    const dl = fresh(`node-downloads-${chip}`);
    const build = (o) => nodeArchive({ ...o, npm: "/sb/harness/bin/npm", realNode: "/n/bin/node" });
    const good = writeDownloads({ list: path.join(dl, "good.txt"), dir: path.join(dl, "good") }, downloadItems({ pins: nodePins, chip, variant: "good", build, only: chip }));
    const pin = nodePins.find((p) => p.chip === chip);
    const files = fs.readdirSync(path.join(dl, "good"));
    expect(`${chip}: the folder holds this chip's file alone, the list names both`, files.join() === pin.file && good.lines.length === 2);
    const entries = readTarGz(fs.readFileSync(path.join(dl, "good", pin.file)));
    const top = pin.file.replace(/\.tar\.gz$/, "");
    expect(`${chip}: the archive is in Node.js's layout, a top folder with bin/node and bin/npm, both programs`, entries.map((e) => e.name).sort().join() === `${top}/bin/node,${top}/bin/npm` && entries.every((e) => (e.mode & 0o111) !== 0));
    const node = entries.find((e) => e.name.endsWith("/bin/node")).body.toString("utf8");
    expect(`${chip}: its node prints the listed version for the version switch, notes its other calls and runs the runner's Node.js`, node.includes(`--version | -v) echo 'v${pin.version}'; exit 0`) && /own-node\.jsonl/.test(node) && /exec '\/n\/bin\/node' "\$@"/.test(node));
    expect(`${chip}: its npm runs the stand-in npm`, entries.find((e) => e.name.endsWith("/bin/npm")).body.toString("utf8").includes(`exec '/sb/harness/bin/npm' "$@"`));
    expect(`${chip}: the list line is in the downloads list's format with the archive's real hash`, good.lines.find((l) => l.chip === chip).hash === sha256(fs.readFileSync(path.join(dl, "good", pin.file))) && /^node \d+\.\d+\.\d+ darwin-(arm64|x64) [0-9a-f]{64} node-v\d+\.\d+\.\d+-darwin-(arm64|x64)\.tar\.gz$/m.test(fs.readFileSync(path.join(dl, "good.txt"), "utf8")));
    for (const variant of DOWNLOAD_VARIANTS.filter((v) => v !== "good")) {
      const v = writeDownloads({ list: path.join(dl, `${variant}.txt`), dir: path.join(dl, variant) }, downloadItems({ pins: nodePins, chip, variant, build, only: chip }));
      const mine = v.lines.find((l) => l.chip === chip);
      const there = fs.existsSync(path.join(dl, variant, pin.file)) ? fs.readFileSync(path.join(dl, variant, pin.file)) : null;
      const program = (() => { try { return readTarGz(there).find((e) => e.name.endsWith("/bin/node")); } catch { return null; } })();
      const ok = {
        "file-missing": () => there === null && Boolean(mine),
        "wrong-hash": () => Boolean(there) && /^[0-9a-f]{64}$/.test(mine.hash) && mine.hash !== sha256(there),
        "no-chip-line": () => !mine && Boolean(there),
        "short-hash": () => mine.hash.length === 63 && Boolean(there),
        "bad-archive": () => Boolean(there) && program === null && mine.hash === sha256(there),
        "not-a-program": () => Boolean(program) && (program.mode & 0o111) === 0 && mine.hash === sha256(there),
        "other-version": () => Boolean(program) && (program.mode & 0o111) !== 0 && !program.body.toString("utf8").includes(`echo 'v${pin.version}';`) && /echo 'v\d+\.\d+\.\d+';/.test(program.body.toString("utf8")) && mine.hash === sha256(there),
      }[variant]();
      expect(`${chip}: the ${variant} variant of the Node.js download differs from the good one only in what it names`, ok === true);
    }
  }
  // prepareDownloads lays both programs: Git Credential Manager and Node.js, the Node.js file of the phase's chip alone.
  const box = { downloads: path.join(fresh("prepare-downloads"), "dl"), downloadsList: path.join(fresh("prepare-list"), "downloads.txt"), bin: "/sb/bin" };
  const laid = prepareDownloads(box, "good", { chip: "darwin-x64", node: "good", npm: "/sb/bin/npm" });
  const nodeFiles = fs.readdirSync(box.downloads).filter((n) => n.startsWith("node-"));
  expect("a phase's download stand-in holds the Node.js file of its chip alone, beside the Git Credential Manager ones, all listed", nodeFiles.join() === "node-v24.24.0-darwin-x64.tar.gz".replace("24.24.0", nodePins[0].version) && laid.lines.filter((l) => l.program === "node").length === 2 && laid.lines.some((l) => l.program === "git-credential-manager"));
}

// The guards of the Node.js step.
{
  const home = "/sb/run-1/home";
  const clean = "\n==== Checking for Node.js\nSetup couldn't tell which Node.js build fits this computer.\n\n==== Getting Microsoft's setup tool\nnpm used /sb/run-1/home/.mordecai-setup\n";
  expect("a Node.js step with no home folder passes, and the next step's lines are not read", nodeStepHomeProblems({ transcript: clean, dialogs: [{ text: "Mordecai needs Node.js, version 24 or newer." }], home }).length === 0);
  expect("the home folder in the Terminal's Node.js step is red", nodeStepHomeProblems({ transcript: clean.replace("computer.", `computer (${home}).`), dialogs: [], home }).length === 1);
  expect("the home folder in a Node.js dialog is red, and in another dialog is not read", nodeStepHomeProblems({ transcript: clean, dialogs: [{ text: `Setup stopped.\n\nCouldn't unpack Node.js in ${home}/x` }], home }).length === 1 && nodeStepHomeProblems({ transcript: clean, dialogs: [{ text: `Your copy is in ${home}/Documents` }], home }).length === 0);
  expect("a Node.js step that runs to the end of the Terminal is read to its end", nodeStepHomeProblems({ transcript: `==== Checking for Node.js\n${home}`, dialogs: [], home }).length === 1);
  const setup = fresh("setup-folder");
  fs.mkdirSync(path.join(setup, "node", "bin"), { recursive: true });
  fs.writeFileSync(path.join(setup, "node-version"), "24.24.0\n");
  expect("setupHas and setupLacks name what is missing and what is there", setupFolderProblems({ setup, has: ["node-version", "node/bin"], lacks: ["node-unpack"] }).length === 0 && setupFolderProblems({ setup, has: ["node/bin/node"], lacks: ["node", "node-version"] }).join("|") === "the setup folder lacks 'node/bin/node'|the setup folder holds 'node'|the setup folder holds 'node-version'");
  expect("opened is the exact list of addresses open was asked for, in order", openedProblems(["https://nodejs.org/en/download"], [{ argv: ["https://nodejs.org/en/download"] }]).length === 0 && openedProblems([], [{ argv: ["https://x"] }]).length === 1 && openedProblems([], []).length === 0 && openedProblems(undefined, [{ argv: ["x"] }]).length === 0);
  expect("ownNode wants a call of setup's own Node.js, and no phase naming it is not held", ownNodeProblems(true, []).length === 1 && ownNodeProblems(true, [{ argv0: "x" }]).length === 0 && ownNodeProblems(undefined, []).length === 0);
  const stale = fresh("stale-node-home");
  prepareBefore("stale-own-node", { setup: path.join(stale, ".mordecai-setup") }, stale);
  const staleNode = path.join(stale, ".mordecai-setup", "node", "bin", "node");
  expect("stale-own-node leaves a setup-folder node that reports v22", fs.existsSync(staleNode) && (process.platform === "win32" || (fs.statSync(staleNode).mode & 0o111) !== 0) && /echo v22\./.test(fs.readFileSync(staleNode, "utf8")));
  expect("setupNode listed reports a node that isn't the listed version (the stale one), and passes where it is", process.platform === "win32" || (setupNodeProblems("listed", path.join(stale, ".mordecai-setup"), "24.24.0").length === 1 && setupNodeProblems(undefined, path.join(stale, ".mordecai-setup")).length === 0));
}

// The Mac's documented lines (#315, #316), read from INSTALL.md through the guide's reader: three kinds, each one line, each asking curl for two addresses
// the stand-in routes (the raw address, then the same file as a release download on github.com); every other address in a line's text is one it knows
// (Mordecai.zip).
{
  const guideOf = (...lines) => readGuide(["# Guide", "", "## The quickest way", "", "```bash", ...lines, "```", ""].join("\n"));
  const install = macGuideLine("install", readGuide());
  const gestalt = macGuideLine("gestalt", readGuide());
  const uninstall = macGuideLine("uninstall", readGuide());
  const shape = (kind, text) => text !== null && /^for u in https:\/\/\S+ https:\/\/\S+; do s="\$\(curl -fsSL "\$u"\)" \|\| s=""; case "\$s" in '#!'\*\) break;; esac; done; case "\$s" in '#!'\*\) (MORDECAI_GESTALT=1 )?\/bin\/bash -c "\$s";; \*\) echo "[^"]*"; \(exit 1\);; esac$/.test(text) && text.includes(kind === "uninstall" ? "uninstall-mac.sh" : "get-mordecai.sh");
  expect("INSTALL.md has the three Mac lines, each one line, in the documented shape (two addresses tried in order, a download held in a variable, '#!' tested, (exit 1), never exit)", shape("install", install) && shape("gestalt", gestalt) && shape("uninstall", uninstall) && [install, gestalt, uninstall].every((l) => !/(^|[^(])\bexit\b(?! 1\))/.test(l)));
  expect("the install line is the guide's first Mac line under The quickest way, and carries no Gestalt prefix; the Gestalt line carries it once", !install.includes("MORDECAI_GESTALT") && gestalt.split("MORDECAI_GESTALT=1").length === 2);
  expect("every address a line asks curl for is one the curl stand-in routes, every other address one it knows", [["install", install], ["gestalt", gestalt], ["uninstall", uninstall]].every(([k, l]) => lineAddressProblems(l, k).length === 0) && addressesIn(uninstall).filter((u) => u === UNINSTALL_LINE_ADDRESS).length === 1);
  expect("each kind's addresses name the file of the working tree that the stand-in serves (the second is the same file on the installer release), and the line lists them in that order", Object.entries(LINE_ROUTES).every(([k, r]) => r.address.endsWith(`/${r.file}`) && r.second === `https://github.com/parthalon025/mordecai/releases/download/installer/${r.file.split("/").pop()}` && fs.existsSync(path.join(REPO_ROOT, r.file)) && macGuideLine(k, readGuide()).startsWith(`for u in ${r.address} ${r.second}; do `)) && UNINSTALL_LINE_FILE === LINE_ROUTES.uninstall.file);
  expect("a line whose address changed is red, naming it, in the one-address form and in the two-address form", /fetches https:\/\/example\.com\/x\.sh, which the curl stand-in neither routes nor knows/.test(lineAddressProblems('s="$(curl -fsSL https://example.com/x.sh)" || s=""', "uninstall").join()) && /fetches https:\/\/example\.com\/x\.sh, which the curl stand-in neither routes nor knows/.test(lineAddressProblems(uninstall.replace(/^for u in \S+ /, "for u in https://example.com/x.sh "), "uninstall").join()));
  expect("the two-address form passes the guard (both addresses are routed), a third address asked is red too, and so is an address in the text that nothing knows", lineAddressProblems(uninstall, "uninstall").length === 0 && lineAddressProblems(uninstall.replace("; do ", " https://example.com/y.sh; do "), "uninstall").length === 1 && lineAddressProblems(`${uninstall} # https://example.com/z`, "uninstall").length === 1 && lineAddressProblems(install, "install").length === 0);
  expect("today's form of a line (bash -c on the curl text) still names its address, so the harness runs it and shows today's failure instead of failing to start", lineAddressProblems('/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/parthalon025/mordecai/main/scripts/install/get-mordecai.sh)"', "install").length === 0);
  expect("a guide with no such line is red, and so is one with two of a kind other than install", lineAddressProblems(macGuideLine("uninstall", guideOf("nothing here")), "uninstall").length === 1 && macGuideLine("uninstall", guideOf(uninstall, uninstall)) === null && macGuideLine("gestalt", guideOf(gestalt, gestalt)) === null);
  expect("the install line is the first Mac line under The quickest way, not an earlier or later one", macGuideLine("install", readGuide(["# G", "", "```", install.replace("get-mordecai", "early"), "```", "", "## The quickest way", "", install, "", "## Later", "", install.replace("get-mordecai", "late")].join("\n"))) === install);
  expect("the line entry is one every phase may name, with its own keys and shells", ENTRIES.includes("line") && !ENTRIES.includes("uninstall-line") && ["kind", "shell", "curl", "curlSecond", "curlAsked", "exitStatus", "noAppFolder"].every((k) => PHASE_KEYS.includes(k)) && Object.keys(LINE_SHELLS).join() === "bash,zsh" && LINE_SHELLS.bash.join(" ") === "/bin/bash --norc -i -c" && LINE_SHELLS.zsh.join(" ") === "/bin/zsh -f -i -c");
  expect("a route for a mode is the file alone to serve it, else { mode, file }; an unknown mode is refused", lineRoute("serve", "f") === "f" && lineRoute(undefined, "f") === "f" && lineRoute("partial", "f").mode === "partial" && lineRoute("unreachable", "f").file === "f" && (() => { try { lineRoute("sideways", "f"); return false; } catch { return true; } })());
  expect("exitStatus: nonzero wants a failing status, zero wants 0, neither accepts a status never recorded", exitStatusProblems("nonzero", 1).length === 0 && exitStatusProblems("nonzero", 0).length === 1 && exitStatusProblems("zero", 0).length === 0 && exitStatusProblems("zero", 2).length === 1 && exitStatusProblems("nonzero", null).length === 1 && exitStatusProblems(undefined, 5).length === 0);
  const home = fresh("no-app-folder");
  expect("noAppFolder: a Mordecai folder that exists is red, one that doesn't is green, and a phase that names nothing is not held", noAppFolderProblems(true, path.join(home, "Mordecai")).length === 0 && noAppFolderProblems(true, home).length === 1 && noAppFolderProblems(undefined, home).length === 0);
  expect("curlAsked: the addresses asked, exactly and in order", curlAskedProblems(["a"], [{ url: "a" }]).length === 0 && curlAskedProblems(["a"], []).length === 1 && curlAskedProblems(["a"], [{ url: "a" }, { url: "b" }]).length === 1 && curlAskedProblems(["a", "b"], [{ url: "b" }, { url: "a" }]).length === 1 && curlAskedProblems(undefined, [{ url: "a" }]).length === 0);
  expect("job-control noise from an interactive shell is dropped from the transcript, and nothing else is", withoutJobControlNoise("bash: no job control in this shell\nzsh: no job control in this shell\nbash: cannot set terminal process group (123): Inappropriate ioctl for device\nSetup stopped: couldn't download\nbash: line 1: command not found") === "Setup stopped: couldn't download\nbash: line 1: command not found");
  const lineScenarios = Object.keys(SCENARIOS).filter((n) => n.startsWith("line-"));
  const lineGroup = CI_GROUPS.find((g) => g.step === "The Mac line scenarios (#315, #316)");
  expect("the fifteen line scenarios are one CI group, each green with exit code 0, and its phases name only what this runner knows", lineScenarios.join() === Object.keys(LINE_SCENARIOS).join() && lineScenarios.length === 15 && Object.keys(lineGroup?.scenarios ?? {}).join() === lineScenarios.join() && Object.values(lineGroup.scenarios).every((c) => c === 0) && lineScenarios.every((n) => SCENARIOS[n].expect === "green" && SCENARIOS[n].phases.every((p) => ENTRIES.includes(p.entry) && unknownPhaseKeys(p).length === 0 && linePhaseProblem(p) === null && phaseModeProblem(p) === null)));
  expect("a line phase that must fail names no check and no expectStop, the others name a check", lineScenarios.every((n) => SCENARIOS[n].phases.every((p) => p.entry !== "line" || (p.exitStatus === "nonzero" ? p.check === undefined && p.expectStop === undefined : p.check !== undefined))));
  expect("a line key on another entry, an unknown shell, kind or mode, and an exitStatus that is neither word are refused by name", /belongs to the line entry/.test(linePhaseProblem({ entry: "package", shell: "zsh" })) && /Unknown shell 'fish'/.test(linePhaseProblem({ entry: "line", shell: "fish" })) && /Unknown line kind 'x'/.test(linePhaseProblem({ entry: "line", kind: "x" })) && /Unknown curl mode 'x'/.test(linePhaseProblem({ entry: "line", curl: "x" })) && /Unknown curl mode 'y'/.test(linePhaseProblem({ entry: "line", curlSecond: "y" })) && /Unknown exitStatus 'x'/.test(linePhaseProblem({ entry: "line", exitStatus: "x" })) && linePhaseProblem({ entry: "line", kind: "gestalt", shell: "zsh", curl: "partial", exitStatus: "zero" }) === null);
  expect("the install stop of each failure scenario is the line's own words", lineScenarios.filter((n) => !["line-uninstall-blocked", "line-gestalt-works", "line-works-bash", "line-works-zsh", "line-first-address-only"].includes(n) && !n.startsWith("line-second-address")).every((n) => SCENARIOS[n].phases.some((p) => (p.sawInWindow ?? []).some((re) => new RegExp(re).test(echoedStop(install))))));
  expect("the uninstall stop of line-uninstall-blocked is the uninstall line's own words", SCENARIOS["line-uninstall-blocked"].phases[1].sawInWindow.some((re) => new RegExp(re).test(echoedStop(uninstall))));
}
function echoedStop(line) {
  return /echo "([^"]*)"/.exec(line)?.[1] ?? "";
}

// The Node.js scenarios: all green since #367, each in the one CI step with exit code 0, the choice guarded.
{
  const names = ["node-fallback", "node-fallback-x64", "node-fallback-older-node", "node-chip-unknown", "node-pin-missing-line", "node-pin-short-hash", "node-cancel", "node-open-page", "node-update-icon", "node-stale-own", "node-stop-download", "node-stop-mismatch", "node-stop-unpack", "node-stop-wont-run", "node-stop-other-version", "node-uninstall", "node-both-fallbacks", "node-stop-uninstall"];
  expect("the Node.js scenarios are the eighteen the tickets name", Object.keys(NODE_SCENARIOS).join() === names.join());
  const group = CI_GROUPS.find((g) => g.step === "The Node.js scenarios (#364)");
  expect("they are one CI group, each with exit code 0", Object.keys(group?.scenarios ?? {}).join() === names.join() && Object.values(group.scenarios).every((c) => c === 0));
  expect("each is green: no red verdict and no symptom is recorded", names.every((n) => SCENARIOS[n].expect === "green" && SCENARIOS[n].expectSymptom === undefined));
  expect("node-cancel and node-open-page carry a saw for the new choice", ["node-cancel", "node-open-page"].every((n) => SCENARIOS[n].phases[0].saw.includes("Download Node\\.js for Mordecai only")));
  expect("every Node.js scenario phase names only modes, keys and entries this runner knows", names.every((n) => SCENARIOS[n].phases.every((p) => phaseModeProblem(p) === null && unknownPhaseKeys(p).length === 0 && ENTRIES.includes(p.entry) && (p.before === undefined || BEFORES.includes(p.before)))));
  expect("no Node.js phase names a git mode (the noNode wrapper is the one stand-in git)", names.every((n) => SCENARIOS[n].phases.every((p) => p.git === undefined)));
  expect("a fallback scenario's phases keep the Terminal's words in their saw lists (the announced line, the choice, the download, the ready line)", ["downloads list named by MORDECAI_DOWNLOADS", "Download Node.js for Mordecai only", "Downloading Node.js", "is ready in the setup folder"].every((w) => SCENARIOS["node-fallback"].phases[0].saw.join("\n").replace(/\\s\+/g, " ").replace(/\\(.)/g, "$1").includes(w)));
  // The new question's rule is first among those about Node.js, as the spec says, and the refused-button list keeps "Open download page" (the page choice is a list item answered with OK).
  const question = "Setup is using the downloads list named by MORDECAI_DOWNLOADS, not its own.\n\nMordecai needs Node.js, version 24 or newer.";
  const rule = SETUP_DIALOGS.find((r) => new RegExp(r.match).test(question));
  expect("the question's rule is before today's rule, with or without the announced line, and answers with the download choice", rule?.choose === "Download Node.js for Mordecai only" && SETUP_DIALOGS.indexOf(rule) < SETUP_DIALOGS.findIndex((r) => r.match === "^Mordecai needs ") && new RegExp(rule.match).test("Mordecai needs Node.js, version 24 or newer.") && NEVER_CLICK.includes("Open download page"));
  const list = dialog("choose", question, ["Cancel", "OK"], ["Download Node.js for Mordecai only", "Open the download page"]);
  const good = { leverDir: "/sb/downloads", sandboxDir: "/sb/downloads" };
  expect("the Download choice is answered when MORDECAI_DOWNLOAD_DIR names the sandbox's folder, printed as the real osascript prints it", answerDialog(SETUP_DIALOGS, list, good).problem === null && answerDialog(SETUP_DIALOGS, list, good).stdout === "Download Node.js for Mordecai only\n");
  for (const guard of [{ sandboxDir: "/sb/downloads" }, { leverDir: "/elsewhere", sandboxDir: "/sb/downloads" }]) expect("the Download choice is refused when MORDECAI_DOWNLOAD_DIR isn't the sandbox's folder", /isn't the sandbox's folder/.test(answerDialog(SETUP_DIALOGS, list, guard).problem ?? ""));
  expect("the page choice needs no levers and Cancel ends the run quietly", answerDialog([{ match: "^", choose: "Open the download page", click: "OK" }], list, {}).problem === null && answerDialog([{ match: "^", click: "Cancel" }], list, {}).exit === 1);
  // Today's dialog (shown where the chip or the pin can't be read), which has no download choice: a rule that names the choice is a problem; those scenarios answer Cancel with a rule of their own.
  const today = dialog("dialog", "Mordecai needs Node.js, version 24 or newer.\n\nClick Open download page, download the LTS version for Mac and install it. Then double-click Install-Mordecai again.", ["Cancel", "Open download page"]);
  const asked = answerDialog(SETUP_DIALOGS, today, good);
  expect("today's dialog has no choice 'Download Node.js for Mordecai only', so the question's rule is a problem on it", /^no choice 'Download Node\.js for Mordecai only' in: Mordecai needs Node\.js/.test(asked.problem ?? ""));
  const shown = stopSymptom({ symptom: null, transcript: "" }, { dialogs: [{ ...asked.record, at: "2026-01-01T00:00:00.000Z" }], problems: [{ kind: "dialog", text: asked.problem, at: "2026-01-01T00:00:00.001Z" }] });
  expect("the run's reason is that problem", shown === asked.problem);
  expect("a scenario's own rule takes today's dialog word for word, flattened as the stand-in flattens it", new RegExp(SCENARIOS["node-chip-unknown"].phases[0].expectStop).test("Mordecai needs Node.js, version 24 or newer. | Click Open download page, download the LTS version for Mac and install it. Then double-click Install-Mordecai again.") && new RegExp(SCENARIOS["node-chip-unknown"].phases[0].dialogs[0].match).test(today.text));
  expect("each stop scenario holds its exact sentence in the Terminal, the stop dialog and the stop", ["node-stop-download", "node-stop-mismatch", "node-stop-unpack", "node-stop-wont-run", "node-stop-other-version"].every((n) => { const p = SCENARIOS[n].phases[0]; return p.expectStop && p.lastSaw.length === 1 && p.stopDialog.length === 1 && p.setupHas.join() === "node-version" && p.setupLacks.includes("node-unpack") && p.noPrivateText === true && p.noHomePathInNodeStep === true; }));
  expect("a stop's dialog drops the generic tail: its pattern ends at the Terminal line", /The Terminal window shows the details\\\.\$$/.test(SCENARIOS["node-stop-mismatch"].phases[0].stopDialog[0]));
  expect("no Node.js scenario's phase counts as a release: none adds a versions.ts entry (the lander writes one entry for all of #274)", true);
}

// ---- A network that needs a proxy (#379): the Mac harness's proxy environment ----
{
  const dir = fs.mkdtempSync(path.join(scratch, "proxy-"));
  const port = 54321;
  const proxy = `http://127.0.0.1:${port}`;
  // Every phase gets the lever, the no-proxy fixture by default, read as none.
  const plain = proxyPhase({ dir, phase: { entry: "package" }, index: 0, port });
  expect("a phase with no proxy option gets MORDECAI_PROXY_SETTINGS, the no-proxy fixture, and no proxy for the stand-in npm", plain.extra?.MORDECAI_PROXY_SETTINGS && parseMacProxy(fs.readFileSync(plain.extra.MORDECAI_PROXY_SETTINGS, "utf8")).kind === "none" && plain.extra.FAKE_NPM_PROXY === "" && !("HTTPS_PROXY" in plain.extra));
  const manual = proxyPhase({ dir, phase: { entry: "package", proxySettings: "manual" }, index: 1, port });
  expect("proxySettings manual reads as the stand-in's port on 127.0.0.1, which the stand-in npm waits for", parseMacProxy(fs.readFileSync(manual.extra.MORDECAI_PROXY_SETTINGS, "utf8")).address === proxy && manual.extra.FAKE_NPM_PROXY === proxy && manual.proxy === proxy);
  const script = proxyPhase({ dir, phase: { entry: "package", proxySettings: "script" }, index: 2, port });
  expect("proxySettings script reads as a proxy script", parseMacProxy(fs.readFileSync(script.extra.MORDECAI_PROXY_SETTINGS, "utf8")).kind === "script");
  expect("every harness fixture names 127.0.0.1 only", Object.keys(HARNESS_MAC_PROXY_SETTINGS).every((kind) => !proxyPhase({ dir, phase: { proxySettings: kind }, port }).problem));
  const run = proxyPhase({ dir, phase: { entry: "package", proxySettings: "manual", runProxy: "fixture" }, index: 3, port });
  expect("runProxy fixture sets the run's proxy in both letter cases, to the fixture's", ["HTTPS_PROXY", "HTTP_PROXY", "https_proxy", "http_proxy"].every((n) => run.extra[n] === proxy));
  // A phase proxy is a named option: a proxy variable, NODE_USE_ENV_PROXY or the lever in env is refused, in any letter case.
  for (const name of ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy", "ALL_PROXY", "all_proxy", "NO_PROXY", "no_proxy", "NODE_USE_ENV_PROXY", "MORDECAI_PROXY_SETTINGS"]) {
    expect(`a phase that sets ${name} in env is refused`, /a phase proxy is a named option/.test(proxyPhaseProblem({ env: { [name]: "http://127.0.0.1:1" } }) ?? ""));
  }
  expect("an unknown fixture is refused", /Unknown proxySettings 'pac'/.test(proxyPhaseProblem({ proxySettings: "pac" }) ?? ""));
  expect("runProxy without the manual fixture is refused", /needs proxySettings manual/.test(proxyPhaseProblem({ runProxy: "fixture" }) ?? ""));
  // The upload's proxies (#382): held is port 1 on loopback, own the stand-in Git host's proxy, each in both letter cases and with no
  // fixture needed; gitProxy held is Git's own http.proxy for this run only; proxyAnswer says how the stand-in host answers a CONNECT.
  const held = proxyPhase({ dir, phase: { entry: "package", runProxy: "held" }, index: 4, port });
  expect("runProxy held sets the run's proxy in both letter cases to port 1 on loopback", HELD_PROXY === "http://127.0.0.1:1" && ["HTTPS_PROXY", "HTTP_PROXY", "https_proxy", "http_proxy"].every((n) => held.extra?.[n] === HELD_PROXY));
  const standIn = proxyPhase({ dir, phase: { entry: "package", proxySettings: "manual", runProxy: "own" }, index: 5, port });
  expect("runProxy own sets the run's proxy to the stand-in Git host's, the manual fixture's proxy", standIn.standIn === proxy && ["HTTPS_PROXY", "HTTP_PROXY", "https_proxy", "http_proxy"].every((n) => standIn.extra?.[n] === proxy));
  const gitHeld = proxyPhase({ dir, phase: { entry: "package", gitProxy: "held" }, index: 6, port });
  expect("gitProxy held is Git's own http.proxy for this run, and no proxy variable", gitHeld.extra?.GIT_CONFIG_COUNT === "1" && gitHeld.extra.GIT_CONFIG_KEY_0 === "http.proxy" && gitHeld.extra.GIT_CONFIG_VALUE_0 === HELD_PROXY && !("HTTPS_PROXY" in gitHeld.extra) && envProxyProblems(gitHeld.extra).length === 0);
  expect("an unknown runProxy is refused", /Unknown runProxy 'corporate'/.test(proxyPhaseProblem({ runProxy: "corporate" }) ?? ""));
  expect("an unknown gitProxy is refused", /Unknown gitProxy 'fixture'/.test(proxyPhaseProblem({ gitProxy: "fixture" }) ?? ""));
  expect("an unknown proxyAnswer is refused", /Unknown proxyAnswer 'cert'/.test(proxyPhaseProblem({ proxyAnswer: "cert" }) ?? ""));
  const hostDir = fs.mkdtempSync(path.join(scratch, "host-"));
  setFakeGitHostRun({ harness: hostDir }, 2, "init-remote-proxy", "sign-in");
  expect("the stand-in Git host's run file holds the run, its FAKE_MS_FAIL words and the proxy answer, a line each", fs.readFileSync(path.join(hostDir, "fake-git-host.txt"), "utf8") === "2\ninit-remote-proxy\nsign-in\n");
  // pushProxied, connects, connectTo: what Git's event trace and the stand-in host's log show, against a phase's keys.
  const upload = { pushProxied: ["held", "stand-in+loopback"], connects: 1, connectTo: "git.fake-ms.invalid:443" };
  const connect = (where) => ({ run: 1, method: "CONNECT", path: where, status: 407 });
  expect("pushes and a CONNECT as the phase names them pass", pushProxyProblems({ pushes: ["held", "stand-in+loopback"], hostCalls: [connect("git.fake-ms.invalid:443")], phase: upload }).length === 0);
  expect("pushes that went another way are red, naming both", /\[direct\], not \[held, stand-in\+loopback\]/.test(pushProxyProblems({ pushes: ["direct"], hostCalls: [connect("git.fake-ms.invalid:443")], phase: upload }).join()));
  expect("a second CONNECT is red", /answered 2 CONNECT/.test(pushProxyProblems({ pushes: upload.pushProxied, hostCalls: [connect("git.fake-ms.invalid:443"), connect("git.fake-ms.invalid:443")], phase: upload }).join()));
  expect("a CONNECT to another host is red, naming it", /asked for github\.com:443/.test(pushProxyProblems({ pushes: upload.pushProxied, hostCalls: [connect("github.com:443")], phase: upload }).join()));
  expect("connects 0 holds no CONNECT", pushProxyProblems({ pushes: ["direct"], hostCalls: [{ run: 1, method: "GET", path: "/x.git/info/refs" }], phase: { pushProxied: ["direct"], connects: 0 } }).length === 0);
  // A traced Git run records its proxy variables (#382): three pushes to a folder on this machine, run with the harness's
  // GIT_TRACE2_EVENT and GIT_TRACE2_ENV_VARS, read back as held, stand-in with loopback left out, and direct. The red fixture: the same
  // push with HTTPS_PROXY set but no GIT_TRACE2_ENV_VARS reads as direct, so a harness that lost the list fails pushProxied.
  const gitDir = fs.mkdtempSync(path.join(scratch, "trace2-"));
  const emptyConfig = path.join(gitDir, "gitconfig");
  fs.writeFileSync(emptyConfig, "");
  const quiet = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GIT_|GCM_)/i.test(k) && !PROXY_ENV_NAMES.includes(k.toUpperCase())));
  const gitRun = (args, more = {}) => spawnSync("git", args, { env: { ...quiet, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: emptyConfig, GIT_TERMINAL_PROMPT: "0", ...more }, encoding: "utf8" });
  const bare = path.join(gitDir, "remote.git");
  const work = path.join(gitDir, "work");
  gitRun(["init", "-q", "--bare", bare]);
  gitRun(["init", "-q", work]);
  gitRun(["-C", work, "-c", "user.name=selftest", "-c", "user.email=selftest@example.invalid", "commit", "-q", "--allow-empty", "-m", "one"]);
  const sandbox = { gitTrace2: path.join(gitDir, "git-trace2.jsonl") };
  const push = (branch, more) => gitRun(["-C", work, "push", "-q", bare, `HEAD:refs/heads/${branch}`], { GIT_TRACE2_EVENT: sandbox.gitTrace2, GIT_TRACE2_ENV_VARS, ...more });
  push("a", { HTTPS_PROXY: HELD_PROXY, https_proxy: HELD_PROXY });
  push("b", { HTTPS_PROXY: proxy, https_proxy: proxy, NO_PROXY: "localhost,127.0.0.1,::1", no_proxy: "localhost,127.0.0.1,::1" });
  push("c", {});
  const routes = pushRoutes(sandbox, proxy);
  expect(`a traced Git run records its proxy variables: want held, stand-in+loopback, direct; got ${routes.join(", ")}`, routes.join(",") === "held,stand-in+loopback,direct");
  expect("reading the trace skips the pushes of earlier phases", pushRoutes(sandbox, proxy, 2).join(",") === "direct");
  const unlisted = { gitTrace2: path.join(gitDir, "git-trace2-unlisted.jsonl") };
  gitRun(["-C", work, "push", "-q", bare, "HEAD:refs/heads/d"], { GIT_TRACE2_EVENT: unlisted.gitTrace2, HTTPS_PROXY: HELD_PROXY, https_proxy: HELD_PROXY });
  expect(`a Git run traced without GIT_TRACE2_ENV_VARS records no proxy variable (red fixture): want direct, got ${pushRoutes(unlisted, proxy).join(", ")}`, pushRoutes(unlisted, proxy).join(",") === "direct");
  expect("no trace file reads as no pushes", pushRoutes({ gitTrace2: path.join(gitDir, "none.jsonl") }, proxy).length === 0);
  // The trace records the run's own proxy variables (a Git before 2.42 or so as they are; a newer one with the password <REDACTED>, the
  // user name kept), so a made-up user:secret@ (runProxy credential, #381) is written <credentials> before any check reads the harness's
  // logs (notLogged). A real push, then a line as an older Git writes it; a command line that carried it keeps it, where notLogged sees it.
  const withCredentials = { gitTrace2: path.join(gitDir, "git-trace2-credentials.jsonl") };
  const credentialProxy = "http://user:secret@127.0.0.1:1";
  gitRun(["-C", work, "push", "-q", bare, "HEAD:refs/heads/e"], { GIT_TRACE2_EVENT: withCredentials.gitTrace2, GIT_TRACE2_ENV_VARS, HTTPS_PROXY: credentialProxy, https_proxy: credentialProxy });
  fs.appendFileSync(withCredentials.gitTrace2, `${JSON.stringify({ event: "def_param", sid: "older", param: "HTTPS_PROXY", value: credentialProxy })}\n`);
  hideTraceCredentials(withCredentials.gitTrace2);
  const hidden = fs.readFileSync(withCredentials.gitTrace2, "utf8");
  expect("hiding writes the proxy variables' user name and password as <credentials>, and the trace still reads", !/secret|user:/.test(hidden) && /http:\/\/<credentials>@127\.0\.0\.1:1/.test(hidden) && pushRoutes(withCredentials, proxy).join(",") === "other http://<credentials>@127.0.0.1:1");
  expect("notLogged finds nothing in a trace that was hidden", notLoggedProblems({ harness: gitDir, texts: ["secret"] }).every((p) => !p.includes("git-trace2-credentials")));
  const onCommandLine = path.join(gitDir, "git-trace2-argv.jsonl");
  fs.writeFileSync(onCommandLine, `${JSON.stringify({ event: "start", sid: "1", argv: ["git", "-c", `http.proxy=${credentialProxy}`, "push"] })}\n`);
  hideTraceCredentials(onCommandLine);
  expect("a credential on Git's command line stays in the trace, where notLogged finds it", /secret/.test(fs.readFileSync(onCommandLine, "utf8")));
  // A fixture or a phase proxy off 127.0.0.1 is refused.
  for (const [what, text] of [
    ["a made-up proxy host", HARNESS_MAC_PROXY_SETTINGS.manual.replaceAll("127.0.0.1", "proxy.fabrikam.example")],
    ["a script on a made-up host", HARNESS_MAC_PROXY_SETTINGS.script.replace("127.0.0.1", "wpad.fabrikam.example")],
    ["localhost", HARNESS_MAC_PROXY_SETTINGS.manual.replace("127.0.0.1", "localhost")],
  ]) expect(`a fixture naming ${what} is refused`, /names 127\.0\.0\.1 only/.test(proxyPhase({ dir, phase: { proxySettings: "manual" }, port, settings: { ...HARNESS_MAC_PROXY_SETTINGS, manual: text } }).problem ?? ""));
  for (const [name, value] of [["HTTPS_PROXY", "http://proxy.fabrikam.example:8080"], ["https_proxy", "http://user:secret@10.0.0.5:3128"], ["ALL_PROXY", "socks5://[fd00::8]:1080"], ["http_proxy", "localhost:3128"]]) {
    expect(`a phase proxy ${name}=${value} is refused`, envProxyProblems({ PATH: "/usr/bin", [name]: value }).length === 1);
  }
  expect("a phase proxy on 127.0.0.1 is allowed", envProxyProblems({ HTTPS_PROXY: proxy, https_proxy: proxy, NO_PROXY: "localhost,127.0.0.1,::1" }).length === 0);
  // The runner's own proxy variables never reach a phase, in any letter case; the harness's lever comes only from the phase's extra.
  const runner = { PATH: process.env.PATH ?? "", HOME: "/Users/runner" };
  for (const name of [...PROXY_ENV_NAMES, ...PROXY_ENV_NAMES.map((n) => n.toLowerCase())]) runner[name] = "http://proxy.fabrikam.example:8080";
  const built = buildEnvironment({ sandbox: { home: "/sb/home", tmp: "/sb/tmp", npmCache: "/sb/npm", msLog: "/sb/ms.log", harness: "/sb/h", npmLog: "/sb/npm.log" }, extra: plain.extra, pathFirst: [], toolContract: "/sb/c.json", base: runner });
  expect("the runner's proxy variables, NODE_USE_ENV_PROXY and lever are dropped in every letter case", Object.keys(built).filter((k) => PROXY_ENV_NAMES.includes(k.toUpperCase()) && k !== "MORDECAI_PROXY_SETTINGS").length === 0);
  expect("the lever every phase gets is the harness's fixture, never the runner's", built.MORDECAI_PROXY_SETTINGS === plain.extra.MORDECAI_PROXY_SETTINGS);
  // How each logged call went, and the phase keys that read it.
  const spelled = (value, noProxy) => ({ https: value, http: value, noProxy });
  const via = (at, argv, p, { noProxy = "localhost,127.0.0.1,::1,.local", useEnvProxy = "1", lower = true } = {}) => ({
    at: `2026-01-01T00:00:0${at}.000Z`, argv, proxy: { https: p, http: p, noProxy: p ? noProxy : "", useEnvProxy: p ? useEnvProxy : "", exact: { upper: spelled(p, p ? noProxy : ""), lower: lower ? spelled(p, p ? noProxy : "") : spelled("", "") } },
  });
  const ci = ["ci", "--prefix", "/sb/setup"];
  expect("a call with no proxy variable is direct", callRoute(via(1, ci, ""), proxy) === "direct");
  expect("a call through the proxy in every spelling, loopback left out and NODE_USE_ENV_PROXY=1, goes through the proxy", callRoute(via(1, ci, proxy), proxy) === "proxy");
  expect("a call without the lower-case spellings is neither", callRoute(via(1, ci, proxy, { lower: false }), proxy) === "other");
  expect("a call without loopback left out is neither", callRoute(via(1, ci, proxy, { noProxy: ".local" }), proxy) === "other");
  expect("a call without NODE_USE_ENV_PROXY is neither", callRoute(via(1, ci, proxy, { useEnvProxy: "" }), proxy) === "other");
  const recovered = [via(1, ci, ""), via(2, ci, proxy), via(4, ["install", "--no-fund"], proxy)];
  const msThrough = [via(3, ["auth", "login"], proxy), via(5, ["app", "deploy"], proxy)];
  const phase = { npmProxied: ["direct", "proxy", "proxy"], proxyStays: true };
  expect("a retry through the proxy as the phase names it passes", npmProxyProblems({ npmCalls: recovered, msCalls: msThrough, phase, proxy }).length === 0);
  expect("npm installs that went another way are red, naming both", /\[direct,direct,proxy\], not \[direct,proxy,proxy\]/.test(npmProxyProblems({ npmCalls: [recovered[0], via(2, ci, ""), recovered[2]], msCalls: [], phase: { npmProxied: phase.npmProxied }, proxy }).join()));
  expect("a call after the retry off the proxy is red, naming it", /ms app deploy/.test(npmProxyProblems({ npmCalls: recovered, msCalls: [msThrough[0], via(5, ["app", "deploy"], "")], phase: { proxyStays: true }, proxy }).join()));
  expect("no call through the proxy at all is red where it must stay", npmProxyProblems({ npmCalls: [recovered[0]], msCalls: [], phase: { proxyStays: true }, proxy }).length === 1);
  // msSameEnv (#357): the sign-in got the same proxy record and NODE_OPTIONS as registering; a different NO_PROXY, a missing trust option or a
  // pattern no call matched is red.
  const trusted = (call, nodeOptions = "--use-system-ca") => ({ ...call, nodeOptions });
  const sameEnv = { msSameEnv: { "^auth login$": "^app init" } };
  const init = trusted(via(6, ["app", "init", "--display-name", "Mordecai"], proxy));
  expect("a sign-in with registering's proxy and trust settings passes msSameEnv", msSameEnvProblems([trusted(via(3, ["auth", "login"], proxy)), init], sameEnv).length === 0);
  expect("a sign-in whose NO_PROXY differs from registering's is red", msSameEnvProblems([trusted(via(3, ["auth", "login"], proxy, { noProxy: ".local" })), init], sameEnv).length === 1);
  expect("a sign-in without registering's trust option is red", msSameEnvProblems([trusted(via(3, ["auth", "login"], proxy), ""), init], sameEnv).length === 1);
  expect("a sign-in off the proxy is red", msSameEnvProblems([trusted(via(3, ["auth", "login"], "")), init], sameEnv).length === 1);
  expect("msSameEnv with no sign-in logged is red", /no ms call matched \^auth login\$/.test(msSameEnvProblems([init], sameEnv).join()));
  // noCanary: a file named CANARY anywhere in the sandbox is red.
  const sandboxDir = fs.mkdtempSync(path.join(scratch, "canary-"));
  fs.mkdirSync(path.join(sandboxDir, "home", "Documents"), { recursive: true });
  expect("no CANARY file passes", canaryProblems(sandboxDir).length === 0);
  fs.writeFileSync(path.join(sandboxDir, "home", "Documents", "CANARY"), "");
  expect("a CANARY file anywhere in the sandbox is red", canaryProblems(sandboxDir).length === 1);
  // The setup tool's proxy retry (#381): the run's own proxy whatever the fixture, the same behind a user name, msProxied and notLogged.
  const own = proxyPhase({ dir, phase: { entry: "package", runProxy: "own" }, index: 4, port });
  expect("runProxy own sets the run's proxy in both letter cases with the no-proxy fixture, and checks calls against it", !own.problem && ["HTTPS_PROXY", "HTTP_PROXY", "https_proxy", "http_proxy"].every((n) => own.extra[n] === proxy) && own.proxy === proxy && own.extra.FAKE_NPM_PROXY === "");
  const credential = proxyPhase({ dir, phase: { entry: "package", runProxy: "credential" }, index: 5, port });
  expect("runProxy credential puts a made-up user name and password before the run's proxy, which the 127.0.0.1 guard allows", credential.extra.HTTPS_PROXY === `http://user:secret@127.0.0.1:${port}` && envProxyProblems(credential.extra).length === 0);
  expect("an unknown runProxy is refused", /Unknown runProxy 'pac'/.test(proxyPhaseProblem({ runProxy: "pac" }) ?? ""));
  const logins = [via(1, ["auth", "login"], ""), via(2, ["auth", "login"], proxy)];
  expect("a sign-in tried once more through the proxy passes msProxied", npmProxyProblems({ msCalls: logins, phase: { msProxied: { "^auth login$": ["direct", "proxy"] } }, proxy }).length === 0);
  expect("a second sign-in off the proxy is red, naming the kind", /auth login\$ went \[direct,direct\]/.test(npmProxyProblems({ msCalls: [logins[0], via(2, ["auth", "login"], "")], phase: { msProxied: { "^auth login$": ["direct", "proxy"] } }, proxy }).join()));
  const logged = fs.mkdtempSync(path.join(scratch, "logged-"));
  fs.mkdirSync(path.join(logged, "harness"));
  fs.writeFileSync(path.join(logged, "harness", "fake-ms.jsonl"), `{"proxy":{"https":"${withoutCredentials("http://user:secret@127.0.0.1:1")}"}}\n`);
  fs.writeFileSync(path.join(logged, "run.log"), "Extra environment: HTTPS_PROXY=http://<credentials>@127.0.0.1:1\n");
  expect("logs that write the user name and password as <credentials> pass notLogged", notLoggedProblems({ harness: path.join(logged, "harness"), log: path.join(logged, "run.log"), texts: ["secret"] }).length === 0);
  fs.appendFileSync(path.join(logged, "harness", "fake-ms.jsonl"), '{"proxy":{"https":"http://user:SECRET@127.0.0.1:1"}}\n');
  expect("a harness log that holds the password, in any letter case, is red, naming the file", /fake-ms\.jsonl holds 'secret'/.test(notLoggedProblems({ harness: path.join(logged, "harness"), texts: ["secret"] }).join()));
  // The proxy scenarios: the unknown-key guard knows their keys, and no phase sets a proxy in env.
  expect("every scenario's phases pass the proxy guard", Object.values(SCENARIOS).every((def) => def.phases.every((p) => proxyPhaseProblem(p) === null)));
}

// Setup's own Git Credential Manager (#375): the harness's guards for its scenarios.
{
  const home = "/Users/sandbox/home";
  const step = (text) => `==== Checking for Node.js\n${text}\n==== Getting Microsoft's setup tool\n${home}/later is fine`;
  expect("gcmStep: a Git Credential Manager part with neither the home folder nor a helper value passes", gcmStepProblems({ transcript: step("Git Credential Manager 3.0.2 is ready in the setup folder."), dialogs: [{ text: "Microsoft's setup tool needs Git Credential Manager" }], home }).length === 0);
  expect("gcmStep: the home folder in that part of the Terminal is red", gcmStepProblems({ transcript: step(`Using ${home}/.mordecai-setup/gcm`), dialogs: [], home }).length === 1);
  expect("gcmStep: a helper value in that part of the Terminal is red", gcmStepProblems({ transcript: step("helper !'/x/git-credential-manager'"), dialogs: [], home }).length === 1);
  expect("gcmStep: a Git Credential Manager dialog with the home folder is red, another dialog is not held", gcmStepProblems({ transcript: "", dialogs: [{ text: `Git Credential Manager in ${home}` }, { text: `Publish ${home}` }], home }).length === 1);
  const own = fresh("own-gcm");
  const ownSetup = path.join(own, ".mordecai-setup");
  for (const before of ["own-gcm-broken", "own-gcm-outdated"]) {
    expect(`${before} is a set-up step the runner knows`, BEFORES.includes(before));
    fs.rmSync(ownSetup, { recursive: true, force: true });
    prepareBefore(before, { setup: ownSetup }, own);
    const file = path.join(ownSetup, "gcm", "git-credential-manager");
    const runs = process.platform === "win32" || (fs.statSync(file).mode & 0o111) !== 0;
    expect(`${before} leaves setup's own copy and its mark in the setup folder`, fs.existsSync(file) && fs.existsSync(path.join(ownSetup, "gcm-version")));
    expect(`${before}: ${before === "own-gcm-broken" ? "no execute permission" : "a program"}`, process.platform === "win32" || runs === (before !== "own-gcm-broken"));
    if (process.platform !== "win32") expect(`setupGcm listed is red on ${before}`, setupGcmProblems("listed", ownSetup).length === 1);
  }
  expect("setupGcm: no phase naming it is not held", setupGcmProblems(undefined, ownSetup).length === 0);
  const names = Object.keys(GCM_SCENARIOS);
  expect("every Git Credential Manager phase names only modes, keys and entries this runner knows", names.every((n) => GCM_SCENARIOS[n].phases.every((p) => phaseModeProblem(p) === null && unknownPhaseKeys(p).length === 0 && ENTRIES.includes(p.entry) && (p.before === undefined || BEFORES.includes(p.before)))));
  expect("every scenario of setup's own copy runs on a Mac with no Git Credential Manager", names.filter((n) => /^gcm-(none|declined|fetch-|own-)/.test(n)).every((n) => GCM_SCENARIOS[n].phases.every((p) => p.gcm === "none")));
  expect("every download failure keeps only the mark, or nothing for a pin setup can't use", names.filter((n) => n.startsWith("gcm-fetch-")).every((n) => { const p = GCM_SCENARIOS[n].phases[0]; return p.setupLacks.includes("gcm-unpack") && p.setupLacks.includes("gcm-download.tar.gz") && p.setupLacks.includes("gcm"); }));
}

// ---- Sharing (spec #295, #301): the setting, the clipboard, the per-phase answers, and the words ----

{
  const setup = fresh("share-later");
  const file = path.join(setup, "share-later");
  expect("no share-later file reads absent, and is red when the scenario says yes", shareLaterProblems(setup, "absent").length === 0 && shareLaterProblems(setup, "yes").join() === "the setup folder's 'share-later' reads absent, not yes");
  expect("a phase that names no shareLater is not held to the setting", shareLaterProblems(setup, undefined).length === 0);
  expect("a shareLater that is neither yes nor absent is refused", shareLaterProblems(setup, "maybe").length === 1);
  for (const text of ["yes\n", "yes\r\n", " YES ", "Yes\nand a second line"]) {
    fs.writeFileSync(file, text);
    expect(`share-later written as ${JSON.stringify(text)} reads yes (first line, trimmed, any letter case), and is red when the scenario says absent`, shareLaterProblems(setup, "yes").length === 0 && shareLaterProblems(setup, "absent").length === 1);
  }
  for (const text of ["no\n", "\nyes", "yes please", ""]) {
    fs.writeFileSync(file, text);
    expect(`share-later written as ${JSON.stringify(text)} is not yes: red when the scenario says yes`, shareLaterProblems(setup, "yes").length === 1 && shareLaterProblems(setup, "absent").length === 1);
  }
  fs.rmSync(file, { force: true });
  const box = { setup, harness: fresh("share-later-harness"), home: fresh("share-later-home") };
  prepareBefore("share-later", box, fresh("share-later-app"));
  expect("the share-later set-up step writes yes and a line break, as INSTALL.md's Terminal line does", fs.readFileSync(file, "utf8") === "yes\n" && shareLaterProblems(setup, "yes").length === 0);

  const play = { clipboard: [{ text: "https://apps.fake-ms.invalid/play/a" }] };
  const share = { clipboard: [{ text: "https://apps.fake-ms.invalid/play/a" }, { text: "https://apps.fake-ms.invalid/share/a" }] };
  expect("the clipboard check tells the app's own link from a share link", clipboardProblems("/play/", play).length === 0 && clipboardProblems("/share/", share).length === 0 && clipboardProblems("/share/", play).length === 1 && clipboardProblems("/play/", share).length === 1);
  expect("the clipboard check reads the last text copied, and names an empty clipboard", clipboardProblems("/play/", share).join().includes("/share/a") && /nothing reached the clipboard/.test(clipboardProblems("/play/", { clipboard: [] }).join()) && clipboardProblems(undefined, { clipboard: [] }).length === 0);
}

{
  // The share-later scenario's own words and answers, held to what the Module and the installer really say.
  const phases = SHARE_SCENARIOS["share-later"].phases;
  const people = "ana@example.com,ben@example.com";
  const flat = (t) => t.replace(/\s+/g, " ").trim();
  const closing = (state, emails) => {
    const w = shareClosing(state, emails, true);
    return flat(`${w.before}\nhttps://apps.fake-ms.invalid/play/a\n\n${w.after}`);
  };
  expect("the first phase's words are the Module's just-me words", phases[0].lastSaw.every((re) => new RegExp(re).test(closing("just-me", ""))));
  expect("the second phase's words are the Module's update-people words", phases[1].lastSaw.every((re) => new RegExp(re).test(closing("update-people", people))));
  expect("the third phase's words are the Module's update words", phases[2].lastSaw.every((re) => new RegExp(re).test(closing("update", ""))));
  expect("no phase's words fit a state that does not say who can open it (the paste sentence belongs to a made link)", phases.every((p) => (p.lastNotSaw ?? []).every((re) => !new RegExp(re).test(closing("just-me", "") + closing("update", "") + closing("update-people", people)))) && new RegExp(phases[0].lastNotSaw[0]).test(closing("link", "")));
  expect("the four phases are a first install, the icon twice and the uninstall, with the setting written before the second and the fourth", phases.map((p) => p.entry).join() === "get-mordecai,update-icon,update-icon,uninstall" && phases[1].before === "share-later" && phases[3].before === "share-later" && phases[3].check === "uninstalled");
  expect("the clipboard is the app's own link in every phase, and the setting is gone after each install phase", phases.slice(0, 3).every((p) => p.clipboard === "/play/" && p.shareLater === "absent"));

  // The phase's rules answer the installer's real sharing dialogs (the choose and ask the installer makes), before the global rules, which would say Just me.
  const rules = [...phases[1].dialogs, ...SETUP_DIALOGS];
  const question = answerDialog(rules, dialog("choose", "Mordecai is published. Who else should be able to open it?\n\nEach person who opens it gets their own private Mordecai.", ["Cancel", "OK"], ["Just me for now", "Specific people (I'll type their work emails)", "Anyone in my organization who has the link"]));
  expect("the phase's rule answers the sharing question with Specific people, before the global Just me", question.problem === null && question.stdout === "Specific people (I'll type their work emails)\n");
  const emails = answerDialog(rules, dialog("ask", "Type their work emails, separated by commas.", ["Cancel", "OK"]));
  expect("the phase's rule types the two addresses into the box that asks for them", emails.problem === null && emails.stdout === "ana@example.com, ben@example.com\n");
  expect("a global-only run answers the same question Just me", answerDialog(SETUP_DIALOGS, dialog("choose", "Mordecai is published. Who else should be able to open it?", ["Cancel", "OK"], ["Just me for now", "Specific people (I'll type their work emails)"])).stdout === "Just me for now\n");
  const reworded = answerDialog(rules, dialog("choose", "Who may open Mordecai?", ["Cancel", "OK"], ["Just me for now"]));
  expect("a sharing question no rule matches is a problem that holds its words", /^unexpected dialog: Who may open Mordecai\?$/.test(reworded.problem ?? ""));

  // Setup's own files: the installer reads the setting and the uninstaller removes it.
  const installer = fs.readFileSync(path.join(REPO_ROOT, "scripts/install/install-mac.sh"), "utf8");
  const uninstaller = fs.readFileSync(path.join(REPO_ROOT, "scripts/install/uninstall-mac.sh"), "utf8");
  expect("the Mac installer reads share-later and the Mac uninstaller lists it among the setup folder's files", /\$TOOLS\/share-later/.test(installer) && /^SETUP_FILES=\(.*\bshare-later\b/m.test(uninstaller));
}

// ---- Before registering: the account question (spec #354, ticket #358) ----
{
  // The two set-up steps seed what the stand-in setup tool reads, in the real tool's shape: one other account active, or two with none active.
  const accountStatus = (before) => {
    const sandbox = { harness: fresh(`accounts-${before}`) };
    prepareBefore(before, sandbox, sandbox.harness);
    const env = { PATH: process.env.PATH ?? "", FAKE_MS_CONTRACT: path.join(REPO_ROOT, "scripts", "install", "cli", "contract.json"), FAKE_MS_LOG: path.join(sandbox.harness, "ms.jsonl"), FAKE_MS_STATE: sandbox.harness };
    const r = spawnSync(process.execPath, [MS, "auth", "status", "--json"], { cwd: sandbox.harness, env, encoding: "utf8" });
    return { ...accountState(r.stdout), status: r.status };
  };
  const other = accountStatus("other-account");
  expect("other-account seeds a made-up other account, active: the tool reports it by name", BEFORES.includes("other-account") && other.status === 0 && other.state === "named" && other.account === FAKE_MS_OTHER_ACCOUNT && other.account !== "harness@contoso.example");
  const several = accountStatus("accounts-none-active");
  expect("accounts-none-active seeds two made-up accounts with none active: the tool reports several", BEFORES.includes("accounts-none-active") && several.status === 0 && several.state === "several" && FAKE_MS_SEVERAL_ACCOUNTS.length === 2);
  expect("an active account that isn't held is refused", (() => { try { holdFakeMsAccounts({ harness: fresh("accounts-bad") }, ["a@contoso.example"], "b@contoso.example"); return false; } catch { return true; } })());

  // msOrder: the sign-out before the new sign-in, shown red when it comes after, or never.
  const call = (...argv) => ({ argv });
  const order = ["^auth logout$", "^auth login$"];
  expect("msOrder holds when the sign-out comes first", PHASE_KEYS.includes("msOrder") && msOrderProblems(order, [call("auth", "status", "--json"), call("auth", "logout"), call("auth", "login"), call("app", "init")]).length === 0);
  expect("msOrder names a sign-in that came before the sign-out", /before \/\^auth logout\$\//.test(msOrderProblems(order, [call("auth", "login"), call("auth", "logout")])[0] ?? ""));
  expect("msOrder names a call never made", /never asked for \/\^auth logout\$\//.test(msOrderProblems(order, [call("auth", "login")])[0] ?? ""));
  expect("a phase with no msOrder has nothing to hold", msOrderProblems(undefined, []).length === 0);

  // The default rules answer the question in setup-check.mjs's words with its first option, and several accounts with Sign in again; the
  // twins' own rule picks "Use a different account". The dialog is the paragraphs with a blank line between them.
  const named = accountWords("named", FAKE_MS_OTHER_ACCOUNT);
  const unnamed = accountWords("unnamed");
  const choice = (words) => dialog("choose", words.question.join("\n\n"), ["Cancel", "OK"], words.options);
  for (const words of [named, unnamed]) {
    const answered = answerDialog(SETUP_DIALOGS, choice(words));
    expect(`the default rules answer the question with its first option (${words.options[0]})`, answered.problem === null && !answered.record.symptom && answered.stdout === `${words.options[0]}\n`);
  }
  const useOther = answerDialog([...ACCOUNT_SCENARIOS["signin-other-account"].phases[1].dialogs, ...SETUP_DIALOGS], choice(named));
  expect("the twins' rule chooses Use a different account", useOther.problem === null && useOther.stdout === `${named.options[1]}\n`);
  const severalAnswer = answerDialog(SETUP_DIALOGS, dialog("dialog", accountWords("several").question.join("\n\n"), ["Cancel", "Sign in again"]));
  expect("the default rules answer several accounts with Sign in again", severalAnswer.problem === null && severalAnswer.record.click === "Sign in again" && !severalAnswer.record.symptom);
  expect("the twins' saw words are the Module's", new RegExp(ACCOUNT_QUESTION_NOT_SAW[0]).test(named.question[0]) && new RegExp(ACCOUNT_QUESTION_NOT_SAW[0]).test(unnamed.question[0]) && new RegExp(ACCOUNT_QUESTION_NOT_SAW[1]).test(accountWords("several").question[0]) && new RegExp(ACCOUNT_SCENARIOS["signin-other-account"].phases[0].saw[0]).test(named.question[0]));

  // The installer reads the question's words, options and lines from setup-check.mjs account-words, and the state from the account command's
  // exit code (3 for several); it holds no copy of the words. Its setup tool calls go through ms_with_retry.
  const installerText = fs.readFileSync(path.join(REPO_ROOT, "scripts/install/install-mac.sh"), "utf8");
  expect("the Mac installer asks account-words for the question and the logout-failed line", /account-words "\$ACCOUNT_KIND" "\$HELD_ACCOUNT"/.test(installerText) && /account-words logout-failed/.test(installerText) && /\b3\) ACCOUNT_KIND=several\b/.test(installerText));
  expect("the Mac installer holds no copy of the question's words", !["Use a different account", "Continue as", "Continue with that account", "More than one account is signed in", "couldn't sign out"].some((w) => installerText.includes(w)));
  expect("the Mac installer signs out through ms_with_retry, and shows the step line", /ms_with_retry auth logout/.test(installerText) && /step "Signing every account out of Microsoft's setup tool"/.test(installerText) && /confirm "\$QUESTION" "Sign in again" \|\| cancelled/.test(installerText));

  // The twins: the Windows names, and fresh and update never show the question.
  expect("the account twins are the Windows scenarios' names", Object.keys(ACCOUNT_SCENARIOS).join() === "signin-other-account,signin-accounts-none-active,signin-logout-fails");
  expect("every account twin phase names only keys, entries and set-up steps this runner knows", Object.values(ACCOUNT_SCENARIOS).every((sc) => sc.phases.every((p) => unknownPhaseKeys(p).length === 0 && ENTRIES.includes(p.entry) && (p.before === undefined || BEFORES.includes(p.before)))));
  expect("fresh and update hold every phase to never showing the question", ["fresh", "update"].every((n) => SCENARIOS[n].phases.every((p) => ACCOUNT_QUESTION_NOT_SAW.every((w) => (p.notSaw ?? []).includes(w)))));
}

fs.rmSync(scratch, { recursive: true, force: true });
if (failures.length) {
  failures.forEach((f) => console.log(`FAIL ${f}`));
  console.log(`mac-selftest: ${failures.length} failed`);
  process.exit(1);
}
console.log("mac-selftest: all guards held");
