#!/usr/bin/env node
// Runs the real Mac installer entries end to end, unattended, in a throwaway sandbox, and says green or red. macOS only.
//
//   node tests/installer/mac-run.mjs --list
//   node tests/installer/mac-run.mjs --scenario fresh [--keep] [--real-build]
//
// One scenario per run (mac-scenarios.mjs). The entry files of this working tree run as a Manager runs them (the Terminal line, the
// unzipped release's Install-Mordecai.command, the Update and Uninstall Mordecai icons the installer leaves), each under a
// pseudo-terminal, with HOME and TMPDIR in a sandbox, Microsoft's ms swapped for tests/installer/fake-ms, and every program the
// installers call by bare name (osascript, pbcopy, open, launchctl, curl) swapped for a stand-in first on PATH (mac-standin.mjs).
// Prints "VERDICT: green" or "VERDICT: red: <what the Manager would see>", whether that is what the scenario expects
// ("EXPECTED: ..." or "UNEXPECTED: ..."), and the log's path. Exit code: 0 green, 1 red, 2 the harness itself failed (a missing or
// unknown scenario, another operating system), 3 the verdict is not what the scenario expects. See tests/README.md.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import {
  DOWNLOAD_MARK_COPIES, GCM_MODES, GETTER_FILE, REPO_ROOT, TOOL_LOCK_PATH, appVersion, buildEnvironment, childrenEndedProblems, compareFootprint, countLines, credentialHelperProblems, gcmNoneRefusal, gitExecPath,
  gitHistory, invokeEntry, resolveAppFolder, keepEvidence, lastMessage, launcherRanProblems, macPty, makeFakeMsPackage, makeReleaseZip, makeToolLock, msCallCountProblems, msCallProblems, appBuildProblems, appFilesAsProblems,
  lockKeptProblems, msVerb, newSandbox, pinnedCli, msOrderProblems, appLacksProblems, firstAppProblems, tempLacksProblems,
  clipboardProblems, shareLaterProblems, downloadLeftProblems, downloadMarkProblems, globalSettingProblems, globalSettings, trustRetryProblems, phaseExtra, platformProblem, phaseModeProblem, stopDialogProblems, prepareBefore, prepareDownloads, prepareGcm, privateTextProblems, readFootprint,
  canaryProblems, curlProxiedProblems, envProxyProblems, msSameEnvProblems, notLoggedProblems, npmProxyProblems, proxyPhase, proxyPhaseProblem, pushProxyProblems, pushRoutes, withoutCredentials,
  readJsonLines, readRecords, recordOffsets, removeOldHarnessFiles, removeSandbox, setFakeGitHostRun, setting, startFakeGitHost, stopFakeGitHost, stopSymptom, testInstall,
  testMsConsole, testUninstalled, trackedRemote, treeHash, writeStandins, xcodeInstallCallProblems,
  LINE_ROUTES, LINE_SHELLS, macGuideLine, lineAddressProblems, lineRoute, exitStatusProblems, noAppFolderProblems, curlAskedProblems, withoutJobControlNoise, noNodeProblem, nodeStepHomeProblems, gcmStepProblems, setupGcmProblems, openedProblems, ownNodeProblems, phaseChip, setupFolderProblems, setupNodeProblems, sudoProblems,
} from "./mac-harness.mjs";
import { BEFORES, CHECKS, CONSOLE_ANSWERS, ENTRIES, SCENARIOS, SETUP_DIALOGS, UNINSTALL_DIALOGS, unknownPhaseKeys } from "./mac-scenarios.mjs";
import { XCODE_SELECT_DEFAULT } from "./mac-standin.mjs";
import { hideTraceCredentials } from "./fake-git.mjs";
import { readGuide } from "../lint/installer.mjs";

/** The verdict line, whether it is what the scenario expects, and the exit code. Pure, so the self-test can show it on fixtures. */
export function verdictLines({ def, verdict, symptom }) {
  const line = verdict === "green" ? "VERDICT: green" : `VERDICT: ${verdict}: ${symptom}`;
  const expected = /^(green|red)/.exec(def.expect ?? "")?.[1] ?? null;
  let expectLine = null;
  if (verdict !== "error" && expected) {
    if (verdict !== expected) expectLine = `UNEXPECTED: ${verdict}, but the scenario expects ${expected}`;
    else if (verdict === "red" && def.expectSymptom && !new RegExp(def.expectSymptom).test(symptom ?? "")) expectLine = `UNEXPECTED: red, but not with the symptom the scenario expects (${def.expectSymptom}): ${symptom}`;
    else expectLine = `EXPECTED: ${expected}, as the scenario says`;
  }
  const exit = expectLine?.startsWith("UNEXPECTED") ? 3 : verdict === "green" ? 0 : verdict === "red" ? 1 : 2;
  return { line, expectLine, exit };
}

/** A line phase that must end with a failing status: it names no check and no expectStop, and is held to the stop it shows. */
const linePhaseStops = (ph) => ph.entry === "line" && ph.exitStatus === "nonzero";

/** The line entry's own phase keys (kind, shell, curl, curlSecond, curlAsked, exitStatus, noAppFolder) belong to it alone, and name what it knows: the problem, or null. */
export function linePhaseProblem(ph) {
  const own = ["kind", "shell", "curl", "curlSecond", "curlAsked", "exitStatus", "noAppFolder"].filter((k) => ph[k] !== undefined);
  if (ph.entry !== "line") return own.length ? `Phase key '${own[0]}' belongs to the line entry, not '${ph.entry}'.` : null;
  if (ph.kind !== undefined && !(ph.kind in LINE_ROUTES)) return `Unknown line kind '${ph.kind}' (${Object.keys(LINE_ROUTES).join(", ")}).`;
  if (ph.shell !== undefined && !(ph.shell in LINE_SHELLS)) return `Unknown shell '${ph.shell}' (${Object.keys(LINE_SHELLS).join(", ")}).`;
  if (ph.exitStatus !== undefined && !["zero", "nonzero"].includes(ph.exitStatus)) return `Unknown exitStatus '${ph.exitStatus}' (zero, nonzero).`;
  try {
    lineRoute(ph.curl, "x");
    lineRoute(ph.curlSecond, "x");
  } catch (error) {
    return error.message;
  }
  return null;
}

/** The status the line's wrapper recorded (an integer), or null when it wrote none. */
function readLineStatus(file) {
  const text = file && fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim() : "";
  return /^\d+$/.test(text) ? Number(text) : null;
}

/** Runs one scenario. */
export async function runScenario(name, { keep = false, realBuild = false, say = (line) => console.log(line) } = {}) {
  const def = SCENARIOS[name];
  for (const ph of def.phases) {
    if (!ENTRIES.includes(ph.entry)) throw new Error(`Unknown entry '${ph.entry}' (${ENTRIES.join(", ")}).`);
    // A phase that must stop (expectStop) names no check: it is held to what it showed and called.
    if (ph.check === undefined ? !ph.expectStop && !linePhaseStops(ph) : !CHECKS.includes(ph.check)) throw new Error(`Unknown check '${ph.check}' (${CHECKS.join(", ")}), or no check and no expectStop.`);
    if (ph.before !== undefined && !BEFORES.includes(ph.before)) throw new Error(`Unknown set-up step '${ph.before}' (${BEFORES.join(", ")}).`);
    if (ph.gcm !== undefined && !GCM_MODES.includes(ph.gcm)) throw new Error(`Unknown gcm mode '${ph.gcm}' (${GCM_MODES.join(", ")}).`);
    const lineProblem = linePhaseProblem(ph);
    if (lineProblem) throw new Error(lineProblem);
    const unknownKeys = unknownPhaseKeys(ph);
    if (unknownKeys.length) throw new Error(`Unknown phase key '${unknownKeys[0]}' (see the header of tests/installer/mac-scenarios.mjs).`);
    const unknownCopy = (ph.noDownloadMark ?? []).find((c) => !DOWNLOAD_MARK_COPIES.includes(c));
    if (unknownCopy !== undefined) throw new Error(`Unknown copy '${unknownCopy}' in noDownloadMark (${DOWNLOAD_MARK_COPIES.join(", ")}).`);
    const modeProblem = phaseModeProblem(ph);
    if (modeProblem) throw new Error(modeProblem);
    if (ph.npmLogs !== undefined && ph.npmLogs !== "sandbox") throw new Error(`Unknown npmLogs '${ph.npmLogs}' (sandbox).`);
    const proxyProblem = proxyPhaseProblem(ph);
    if (proxyProblem) throw new Error(proxyProblem);
  }
  const started = Date.now();
  let sandbox = null;
  let verdict = "error";
  let symptom = null;
  let where = null;
  let before = null;
  let report = null;
  let gitHost = null;
  const log = (text) => sandbox && fs.appendFileSync(sandbox.log, `${text}\n`);
  try {
    removeOldHarnessFiles();
    const version = appVersion();
    const pin = pinnedCli();
    sandbox = newSandbox(name);
    fs.writeFileSync(sandbox.log, "");
    const real = realBuild || def.realBuild === true;
    say(`Scenario ${name} (${real ? "real npm install + vite build" : "fake build"}): ${def.description}`);
    say(`Sandbox ${sandbox.dir}`);
    log(`# ${name} (${real ? "real npm install + vite build" : "fake build"})\n${def.description}\nExpect: ${def.expect}\nSandbox: ${sandbox.dir}\nStarted: ${new Date(started).toISOString()}\nRepository: ${REPO_ROOT}`);

    before = readFootprint();
    // The stand-in tool reaches the setup folder the way the real tool does: through the release's lock (scripts/install/cli), which
    // the zip carries with the tool resolved to the stand-in's package file; npm ci installs the other parts as locked.
    const cliPackage = makeFakeMsPackage(sandbox.harness, sandbox.npmCache);
    const toolLock = makeToolLock(sandbox, cliPackage);
    const zip = makeReleaseZip({ destination: path.join(sandbox.harness, "Mordecai.zip"), prefix: `Mordecai-${version}`, scratch: sandbox.harness, replace: { [TOOL_LOCK_PATH]: toolLock } });
    log(`Release zip: ${zip} (version ${version})\nStand-in setup tool: ${cliPackage}\nSetup tool lock in the zip: ${toolLock}`);
    const toolContract = path.join(sandbox.setup, "node_modules", ...pin.name.split("/"), "contract.json");
    // The platform's Git host for this scenario run (fake-git.mjs): the stand-in setup tool links each copy to it.
    gitHost = await startFakeGitHost(sandbox);
    log(`Stand-in Git host: ${sandbox.gitHost}`);

    for (let i = 0; i < def.phases.length; i++) {
      const ph = def.phases[i];
      // A phase with no Node.js on PATH keeps its Git through the stand-in git wrapper, which runs the runner's own by its full path.
      const bin = writeStandins(sandbox, { realBuild: real, git: ph.git ?? (ph.noNode ? "runner" : undefined), node: ph.node, chip: ph.chip });
      const recorded = setting(sandbox, "app-dir");
      let appDir;
      let file;
      let argv;
      const routes = {};
      let dialogs = SETUP_DIALOGS;
      let lineStatusFile = null;
      switch (ph.entry) {
        case "get-mordecai":
          // The Terminal line: the getter's text goes to `bash -c`, not as a file.
          appDir = path.join(sandbox.home, "Mordecai");
          file = path.join(REPO_ROOT, GETTER_FILE);
          argv = ["/bin/bash", "-c", fs.readFileSync(file, "utf8")];
          break;
        case "package":
          // folder: the app folder, relative to the sandbox; the release is unzipped there only when it is missing (#345, as #307's Windows key).
          appDir = ph.folder ? resolveAppFolder(sandbox, ph.folder) : path.join(sandbox.home, "Documents", `Mordecai-${version}`);
          if (!fs.existsSync(appDir)) {
            const into = ph.folder ? fs.mkdtempSync(path.join(sandbox.harness, "unzip-")) : path.join(sandbox.home, "Documents");
            const unzip = spawnSync("/usr/bin/unzip", ["-q", zip, "-d", into], { encoding: "utf8" });
            if (unzip.status !== 0) throw new Error(`unzip of ${zip} failed: ${unzip.stderr}`);
            if (ph.folder) {
              fs.mkdirSync(path.dirname(appDir), { recursive: true });
              fs.renameSync(path.join(into, `Mordecai-${version}`), appDir);
            }
          }
          file = path.join(appDir, "Install-Mordecai.command");
          argv = [file];
          break;
        case "update-icon":
          appDir = recorded;
          file = path.join(sandbox.setup, "Update Mordecai.command");
          argv = [file];
          // The one address the icon asks for, at the repository and branch the setup folder records.
          routes[`https://raw.githubusercontent.com/${setting(sandbox, "repo")}/${setting(sandbox, "branch")}/${GETTER_FILE}`] = path.join(REPO_ROOT, GETTER_FILE);
          break;
        case "uninstall":
          appDir = recorded;
          file = path.join(sandbox.setup, "Uninstall Mordecai.command");
          argv = [file];
          dialogs = UNINSTALL_DIALOGS;
          break;
        case "line": {
          // A documented Mac line of the guide, run as text in an interactive shell (bash or zsh). The curl stand-in answers its two addresses as
          // the phase says; the addresses the line asks curl for are held to those two (the self-test, and here). The shell runs under a
          // small wrapper that writes its exit status to a file, so the check never relies on the pseudo-terminal's own exit code.
          const kind = ph.kind ?? "install";
          const route = LINE_ROUTES[kind];
          const line = macGuideLine(kind, readGuide());
          const lineProblems = lineAddressProblems(line, kind);
          if (lineProblems.length) throw new Error(lineProblems[0]);
          appDir = path.join(sandbox.home, "Mordecai");
          file = null;
          lineStatusFile = path.join(sandbox.harness, "line-status");
          fs.rmSync(lineStatusFile, { force: true });
          argv = ["/bin/sh", "-c", 'f="$1"; shift; "$@"; echo $? > "$f"', "sh", lineStatusFile, ...LINE_SHELLS[ph.shell ?? "bash"], line];
          // The second address (the release download) answers as `curlSecond` says, else as the first does: a phase that blocks the first
          // blocks the second too unless it says the second serves (#316).
          routes[route.address] = lineRoute(ph.curl, path.join(REPO_ROOT, route.file));
          routes[route.second] = lineRoute(ph.curlSecond ?? ph.curl, path.join(REPO_ROOT, route.file));
          dialogs = kind === "uninstall" ? UNINSTALL_DIALOGS : SETUP_DIALOGS;
          break;
        }
      }
      if (!appDir) throw new Error(`No app folder for entry '${ph.entry}': the setup folder records none.`);
      if (file && ph.entry !== "get-mordecai" && !fs.existsSync(file)) throw new Error(`The installer file isn't there: ${file}`);
      if (ph.before !== undefined) prepareBefore(ph.before, sandbox, appDir);
      // The download stand-in: the folder MORDECAI_DOWNLOAD_DIR names and the list MORDECAI_DOWNLOADS names, laid for every phase. The
      // osascript stand-in answers Download only while the installer's MORDECAI_DOWNLOAD_DIR names that folder (downloadDir).
      const downloads = prepareDownloads(sandbox, ph.gcmDownload ?? "good", { node: ph.nodeDownload ?? "good", chip: phaseChip(ph.chip), npm: path.join(bin, "npm") });
      // The computer's proxy as every installer of this phase reads it (#377, #379): a settings fixture (proxySettings, none by default)
      // whose proxy is the stand-in Git host's port, and that proxy for the stand-in npm and curl; runProxy the run's own (mac-harness.mjs proxyPhase).
      const proxied = proxyPhase({ dir: sandbox.harness, phase: ph, index: i, port: new URL(sandbox.gitHost).port });
      if (proxied.problem) throw new Error(proxied.problem);
      // curlMode proxy-only (#383): the curl stand-in lets a call through only with the fixture's proxy (curlProxy).
      fs.writeFileSync(path.join(sandbox.harness, "rules.json"), JSON.stringify({ dialogs: [...(ph.dialogs ?? []), ...dialogs], curl: routes, curlMode: ph.curlMode ?? "open", curlProxy: proxied.proxy, xcodeSelect: ph.xcodeSelect ?? XCODE_SELECT_DEFAULT, downloadDir: sandbox.downloads, chip: ph.chip }));

      // What the phase must leave as it was, read now.
      const kept = {};
      for (const k of ph.keeps ?? []) {
        const p = path.join(appDir, k);
        kept[k] = k === ".git" ? gitHistory(appDir) : k === "generated" ? treeHash(p) : fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null;
      }

      // The two levers on every phase, MORDECAI_ARCHIVE for the entries that fetch the getter, the runner's own variables below, then the
      // phase's env (null unsets).
      const more = {};
      // pristine (the scenario's field): the working tree's generated folder, which the stand-in setup tool puts back into a connector file it
      // trimmed for a data policy (FAKE_MS_SKIP) when a later add comes without the policy.
      if (def.pristine === true) more.FAKE_MS_PRISTINE = path.join(REPO_ROOT, "generated");
      // npmLogs sandbox: npm's debug logs (and the stand-in npm's) in a folder of the run's own, where the installer finds them.
      if (ph.npmLogs === "sandbox") {
        more.npm_config_logs_dir = path.join(sandbox.dir, "npm-logs");
        fs.mkdirSync(more.npm_config_logs_dir, { recursive: true });
      }
      // FAKE_NPM_STATE: a folder of the phase's own (not made until used) for the stand-in npm's :once markers (FAKE_NPM_FAIL=install:EBUSY:once, #333).
      more.FAKE_NPM_STATE = path.join(sandbox.dir, `npm-state-${i + 1}`);
      Object.assign(more, proxied.extra);
      const extra = phaseExtra({ sandbox, phase: ph, zip, more });
      // proxyAnswer: how the stand-in Git host's inspecting proxy answers each CONNECT of this run (#382).
      setFakeGitHostRun(sandbox, i + 1, extra.FAKE_MS_FAIL ?? "", ph.proxyAnswer ?? "");
      // gcm: the phase's Git Credential Manager (the launcher's folder on PATH and the sandbox's own Git settings, or neither).
      const gcm = ph.gcm ?? "set-up";
      const env = buildEnvironment({ sandbox, extra, pathFirst: [bin, ...prepareGcm(sandbox, gcm)], toolContract, noNode: ph.noNode === true });
      // No proxy variable of the phase names anything but 127.0.0.1, in any letter case.
      const offLoopback = envProxyProblems(env);
      if (offLoopback.length) throw new Error(offLoopback[0]);
      if (ph.noNode) {
        const refusal = noNodeProblem(env);
        if (refusal) throw new Error(refusal);
      }
      if (gcm === "none") {
        const refusal = gcmNoneRefusal(env, gitExecPath(env));
        if (refusal) throw new Error(refusal);
      }
      const label = `run ${i + 1} of ${def.phases.length}: ${ph.entry}${gcm === "set-up" ? "" : `, Git Credential Manager ${gcm}`}`;
      say(`\n== ${label}`);
      log(`\n## ${label}\nFile: ${file}\nApp folder: ${appDir}\nExtra environment: ${Object.keys(extra).sort().map((k) => `${k}=${withoutCredentials(extra[k])}`).join("; ")}`);
      const msBefore = countLines(sandbox.msLog);
      const npmBefore = countLines(sandbox.npmLog);
      const offsets = recordOffsets(sandbox);
      const settingsBefore = globalSettings(sandbox);
      const pushesBefore = pushRoutes(sandbox, proxied.standIn).length;

      // childrenEnded (#355): what the stand-in recorded before this phase; the check reads before the harness's clean-up.
      const hangsBefore = countLines(path.join(sandbox.harness, "fake-ms-hang.jsonl"));
      const r = await invokeEntry({
        argv, cwd: sandbox.home, env, console: [...(ph.console ?? []), ...CONSOLE_ANSWERS], pty: macPty, harnessDir: sandbox.harness,
        idleSeconds: real ? 600 : 120, timeoutSeconds: real ? 2400 : 600, say: (line) => say(`   ${line}`),
        beforeCleanUp: ph.childrenEnded ? () => childrenEndedProblems(sandbox.harness, hangsBefore) : null,
      });
      // An interactive shell with no terminal of its own says so; the checks ignore that noise.
      if (ph.entry === "line") r.transcript = withoutJobControlNoise(r.transcript);
      const lineExit = ph.entry === "line" ? readLineStatus(lineStatusFile) : null;
      const calls = readJsonLines(sandbox.msLog, msBefore);
      const npmCalls = readJsonLines(sandbox.npmLog, npmBefore);
      const records = readRecords(sandbox, offsets);
      // Git's event trace holds the run's own proxy variables; a user name and password in them is written <credentials> (#381, #382).
      hideTraceCredentials(sandbox.gitTrace2);
      const pushes = pushRoutes(sandbox, proxied.standIn, pushesBefore);
      const hostCalls = readJsonLines(sandbox.gitHostLog).filter((c) => c.run === i + 1);
      log(`\n### What happened (${r.seconds} s, exit code ${r.exitCode})`);
      r.events.forEach(log);
      log(`\n### Terminal\n${r.transcript}`);
      if (ph.pushProxied) log(`\n### Git pushes (Git's event trace)\n${pushes.join("\n")}`);
      log("\n### ms calls");
      calls.forEach((c) => log(JSON.stringify(c)));
      log("\n### npm calls");
      npmCalls.forEach((c) => log(JSON.stringify(c)));
      log("\n### Stand-in records");
      for (const [k, v] of Object.entries(records)) v.forEach((x) => log(`${k}: ${JSON.stringify(x)}`));

      const done = r.done || records.dialogs.some((d) => d.done);
      const hasSymptom = Boolean(r.symptom) || records.dialogs.some((d) => d.symptom || d.rule === null) || records.problems.length > 0;
      const last = lastMessage(r, records);
      log(`\n### Last message\n${last}`);
      let failures = [];
      // expectStop: this phase must stop where the regex says (the "Setup stopped." dialog). A stop it expects isn't a symptom, and the
      // next phase runs; any other stop is.
      if (ph.expectStop) {
        const said = stopSymptom(r, records);
        if (!hasSymptom && done) failures.push(`it finished, but this run must stop: ${ph.expectStop}`);
        else if (!new RegExp(ph.expectStop).test(said)) symptom = said;
        else {
          log(`\n### Stopped as expected (${ph.expectStop})`);
          say(`   stopped as expected: ${ph.expectStop}`);
        }
      } else if (linePhaseStops(ph)) {
        // A line that must fail shows its stop in the Terminal (the sawInWindow words) and ends with a failing status; only a real symptom
        // (a dialog, a request nothing serves, a hang) is red here.
        if (hasSymptom) symptom = stopSymptom(r, records);
      } else if (hasSymptom || !done) symptom = stopSymptom(r, records);
      // Git's trace, read on every phase, a stopped one too: a credential helper but the stand-in would have signed in for real, so it is
      // the verdict whatever else the run did.
      const helpers = credentialHelperProblems(sandbox);
      log(`\n### Credential helpers Git ran (Git's trace)\n${helpers.length ? helpers.join("\n") : "none but the stand-in"}`);
      // On the console too, so a CI log shows the trace's answer without the log files (they are uploaded only on a failure).
      say(`   credential helpers Git ran (Git's trace): ${helpers.length ? helpers.join("; ") : "none but the stand-in"}`);
      if (symptom && helpers.length) symptom = `check failed: ${helpers[0]}`;
      if (!symptom) {
        const shown = `${r.events.join("\n")}\n${r.transcript}`;
        const windows = records.gcm.filter((c) => c.window).length;
        const tracks = ph.upstream ? trackedRemote(appDir) : null;
        failures = [
          ...failures,
          // noDownloadMark: the Uninstall Mordecai icon's copies that must carry no download mark (first, so it is the symptom a Manager meets).
          ...(ph.noDownloadMark ? downloadMarkProblems({ sandbox, copies: ph.noDownloadMark }) : []),
          // No download left the runner: the curl stand-in was asked for none of the stand-in's files.
          ...downloadLeftProblems(records.curl, downloads.files),
          ...(ph.saw ?? []).filter((re) => !new RegExp(re).test(shown)).map((re) => `the Manager was never shown: ${re}`),
          ...(ph.notSaw ?? []).filter((re) => new RegExp(re).test(shown)).map((re) => `the Manager was shown: ${new RegExp(re).exec(shown)[0].trim()}`),
          // sawInWindow: what the Terminal itself must show (not a dialog), in the order a regex with [\s\S]* names.
          ...(ph.sawInWindow ?? []).filter((re) => !new RegExp(re).test(r.transcript)).map((re) => `the Terminal window never showed: ${re}`),
          // lastSaw / lastNotSaw: what the installer's last message (the stop, or the closing message) must (not) show.
          ...(ph.lastSaw ?? []).filter((re) => !new RegExp(re).test(last)).map((re) => `the last message never showed: ${re}`),
          ...(ph.lastNotSaw ?? []).filter((re) => new RegExp(re).test(last)).map((re) => `the last message showed: ${new RegExp(re).exec(last)[0].trim()}`),
          // stopDialog: the stop dialog's own text, line breaks and all.
          ...stopDialogProblems(ph.stopDialog, records),
          // Git reached no credential helper but the stand-in (Git's trace), in any run: a real one would sign in for real.
          ...credentialHelperProblems(sandbox),
          // gcmLauncher: Git signed in through the stand-in launcher in that folder of the harness folder (Git's trace).
          ...(ph.gcmLauncher ? launcherRanProblems(sandbox, `${sandbox.harness}/${ph.gcmLauncher}`) : []),
          // gcmOwn: Git signed in through setup's own copy in the setup folder's gcm folder (Git's trace).
          ...(ph.gcmOwn ? launcherRanProblems(sandbox, `${sandbox.setup}/gcm`) : []),
          // gcmStep: the Git Credential Manager part of the Terminal and its dialogs show no home folder and no helper value.
          ...(ph.gcmStep ? gcmStepProblems({ transcript: r.transcript, dialogs: records.dialogs, home: sandbox.home }) : []),
          // gcmWindows: how many times the stand-in Git Credential Manager opened its sign-in window in this run.
          ...(ph.gcmWindows !== undefined && windows !== ph.gcmWindows ? [`Git Credential Manager opened its sign-in window ${windows} time(s) in this run, not ${ph.gcmWindows}`] : []),
          // noPrivateText: the last message holds no address of the Git host, no id and no home folder.
          ...(ph.noPrivateText ? privateTextProblems(last, sandbox) : []),
          // upstream: the remote the copy's branch tracks afterwards.
          ...(ph.upstream && !tracks.branch ? [`the copy is on no branch, so it tracks no remote (not '${ph.upstream}')`] : []),
          ...(ph.upstream && tracks.branch && tracks.remote !== ph.upstream ? [`the copy's branch ${tracks.branch} tracks '${tracks.remote}', not '${ph.upstream}'`] : []),
          // The line entry's own fields: the status it ended with, and no Mordecai folder where it must make none.
          ...(ph.entry === "line" ? [...exitStatusProblems(ph.exitStatus, lineExit), ...noAppFolderProblems(ph.noAppFolder, appDir)] : []),
          // Setup never uses an administrator: the sudo stand-in was never called (a dialog that asks for one is refused where it is shown).
          ...sudoProblems(records.sudo),
          ...(ph.noHomePathInNodeStep ? nodeStepHomeProblems({ transcript: r.transcript, dialogs: records.dialogs, home: sandbox.home }) : []),
          ...setupFolderProblems({ setup: sandbox.setup, has: ph.setupHas, lacks: ph.setupLacks }),
          // shareLater: the 'share-later' setting after the phase (yes or absent); clipboard: what the last copied text must match.
          ...shareLaterProblems(sandbox.setup, ph.shareLater),
          ...clipboardProblems(ph.clipboard, records),
          ...setupNodeProblems(ph.setupNode, sandbox.setup),
          ...setupGcmProblems(ph.setupGcm, sandbox.setup),
          ...ownNodeProblems(ph.ownNode, records.ownNode),
          ...openedProblems(ph.opened, records.opens),
          ...(ph.noMsCalls ?? []).filter((verb) => calls.some((c) => msVerb(c) === verb)).map((verb) => `ms was asked to '${verb}', which this run must never reach`),
          // msCallCounts: exactly this many calls of each kind (one app deploy: an update that ran twice publishes twice).
          ...msCallCountProblems(ph.msCallCounts, calls),
          // appFilesAs: app files equal to the copy a set-up step kept in the harness folder (#348: the folder's own ms.config.json).
          ...appFilesAsProblems(ph.appFilesAs, { appDir, harness: sandbox.harness }),
          // appLacks, tempLacks (#351): names the app folder and the sandbox's temporary folder must not hold afterwards.
          ...appLacksProblems(ph.appLacks, appDir),
          ...tempLacksProblems(ph.tempLacks, sandbox.tmp),
          // firstApp (#351): a new computer's run updated the app the scenario's first registration made, on its history, through the host.
          ...(ph.firstApp ? firstAppProblems({ sandbox, appDir, earlier: readJsonLines(sandbox.msLog).slice(0, msBefore), calls, hostCalls }) : []),
          // childrenEnded (#355): no process the stand-in recorded for the sign-in still ran right after the stop.
          ...(ph.childrenEnded ? r.beforeCleanUp ?? [] : []),
          // The guard by the phase's last app install (#386): one build after a good one; no upload or publish after a failed one that stopped.
          ...appBuildProblems({ npmCalls, msCalls: calls, pushes: pushes.length, stopped: hasSymptom || !done }),
          // lockKept: the uploaded commit carries the release's package-lock.json.
          ...(ph.lockKept ? lockKeptProblems({ appDir, msCalls: calls, release: fs.readFileSync(path.join(REPO_ROOT, "package-lock.json"), "utf8") }) : []),
          // msCalls: each pattern matched at least one call (the call carried the typed environment ID).
          ...msCallProblems(ph.msCalls, calls),
          // msOrder: calls this run made in that order (the sign-out before the new sign-in, #358).
          ...msOrderProblems(ph.msOrder, calls),
          // xcodeInstallCalls: exactly this many `xcode-select --install` requests (the licence stops make none; the working path one).
          ...xcodeInstallCallProblems(ph.xcodeInstallCalls, records.xcodeSelect),
          // npmInstalls, trustStays, nodeOptionsKept, noTrust: the certificate retry, from the stand-in npm's and ms's logs.
          ...trustRetryProblems({ npmCalls, msCalls: calls, phase: ph }),
          // npmProxied, proxyStays: the proxy retry, from the same logs (#379); noCanary: no value setup handed on ran as a command.
          ...npmProxyProblems({ npmCalls, msCalls: calls, phase: ph, proxy: proxied.proxy }),
          // msSameEnv (#357): the sign-in, through the Module's runner, got the same proxy and trust settings as registering.
          ...msSameEnvProblems(calls, ph),
          // pushProxied, connects, connectTo: the upload through a proxy (#382), from Git's event trace and the stand-in host's log.
          ...pushProxyProblems({ pushes, hostCalls, phase: ph }),
          ...(ph.noCanary ? canaryProblems(sandbox.dir) : []),
          // curlProxied: each of the Update icon's fetches went direct or through the fixture's proxy (#383).
          ...curlProxiedProblems(ph.curlProxied, records.curl, proxied.proxy),
          // notLogged (#381): text no harness log of the run holds (the stand-ins' logs, Git's trace, this run's log so far).
          ...(ph.notLogged ? notLoggedProblems({ harness: sandbox.harness, log: sandbox.log, texts: ph.notLogged }) : []),
          // globalUnchanged: the run changed no setting outside itself (the sandbox home's .npmrc, .gitconfig and shell profiles).
          ...(ph.globalUnchanged ? globalSettingProblems(settingsBefore, globalSettings(sandbox)) : []),
          // The installer asked npm for the setup tool by name, from the registry, instead of installing it from the release's lock.
          ...npmCalls.filter((c) => c.refused).map((c) => `the installer tried to install the setup tool without its lock (npm ${c.argv.join(" ")})`),
          // A call reached the setup tool with CI=true, which the stand-in refuses as the real one does.
          ...calls.filter((c) => c.ci).map((c) => `the setup tool got CI=true and refused 'ms ${c.argv.join(" ")}' as a service-principal sign-in`),
          ...testMsConsole(calls),
        ];
        const gestalt = ph.gestalt ?? "none";
        if (ph.expectStop || linePhaseStops(ph)) {
          /* a phase that stops is held to what it showed and called, not to a finished install */
        } else if (ph.check === "fresh") failures.push(...testInstall({ sandbox, appDir, calls, npmCalls, records, version, gestalt, lock: toolLock, desktopRefused: ph.desktopRefused === true }));
        else if (ph.check === "update") failures.push(...testInstall({ sandbox, appDir, calls, npmCalls, records, version, update: true, gestalt, lock: toolLock, desktopRefused: ph.desktopRefused === true, toolReplaced: ph.toolReplaced === true }));
        // An update that connects a connector once more (a data policy left an action out, and IT has allowed it since): data sources may be added.
        else if (ph.check === "update-connect") failures.push(...testInstall({ sandbox, appDir, calls, npmCalls, records, version, update: true, addsAllowed: true, gestalt, lock: toolLock, desktopRefused: ph.desktopRefused === true }));
        // A first install run again after it stopped: registering and connecting were done, so it does neither again.
        else if (ph.check === "resume") failures.push(...testInstall({ sandbox, appDir, calls, npmCalls, records, version, update: true, gestalt, lock: toolLock, desktopRefused: ph.desktopRefused === true, toolReplaced: ph.toolReplaced === true }));
        else failures.push(...testUninstalled({ sandbox, appDir, records, weeklyCheck: ph.before === "weekly-check" }));
        if (ph.entry === "update-icon") {
          const urls = records.curl.map((c) => c.url);
          // The icon's one address, once for each fetch curlProxied names (#383: a retry fetches it again), else once.
          const want = ph.curlProxied ? ph.curlProxied.map(() => Object.keys(routes)[0]) : Object.keys(routes);
          if (urls.length !== want.length || urls.some((u, n) => u !== want[n])) failures.push(`the Update Mordecai icon asked for ${urls.length ? urls.join(", ") : "nothing"}, not just ${want.join(", ")}`);
        } else if (ph.entry === "line") {
          // Exempt from "curl was asked for ..., though this entry needs no download": the line is the download. It must have asked for
          // exactly the addresses curlAsked names (default: its first address alone), in order.
          failures.push(...curlAskedProblems(ph.curlAsked ?? [LINE_ROUTES[ph.kind ?? "install"].address], records.curl));
        } else if (records.curl.length) failures.push(`curl was asked for ${records.curl.map((c) => c.url).join(", ")}, though this entry needs no download (MORDECAI_ARCHIVE)`);
        for (const [k, was] of Object.entries(kept)) {
          const p = path.join(appDir, k);
          if (k === ".git") {
            const now = gitHistory(appDir);
            if (was.some((sha) => !now.includes(sha))) failures.push("the app folder's Git history lost commits in the update");
          } else {
            const now = k === "generated" ? treeHash(p) : fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null;
            if (now === null) failures.push(`the app folder lost '${k}'`);
            else if (now !== was) failures.push(`the app folder's '${k}' was overwritten by the update`);
          }
        }
        // fileCounts: how many times each regex matches the text of a file in the app folder after the phase.
        for (const [file, counts] of Object.entries(ph.fileCounts ?? {})) {
          const p = path.join(appDir, file);
          if (!fs.existsSync(p)) {
            failures.push(`the app folder has no '${file}' to count in`);
            continue;
          }
          const text = fs.readFileSync(p, "utf8");
          for (const [re, want] of Object.entries(counts)) {
            const n = (text.match(new RegExp(re, "g")) ?? []).length;
            if (n !== want) failures.push(`the app folder's '${file}' matches ${re} ${n} time(s), not ${want}`);
          }
        }
        log(`\n### Checks (${ph.check ?? "stopped"})`);
        log(failures.length ? failures.map((x) => `FAIL ${x}`).join("\n") : "all passed");
        say(`   checks (${ph.check ?? "stopped"}): ${failures.length ? `${failures.length} failed` : "all passed"}`);
        failures.forEach((x) => say(`     FAIL ${x}`));
        if (failures.length) symptom = `check failed: ${failures[0]}${failures.length > 1 ? ` (and ${failures.length - 1} more, see the log)` : ""}`;
      }
      if (symptom) {
        where = label;
        break;
      }
    }

    const touched = compareFootprint(before, readFootprint(before.home), { remove: true });
    if (touched.length) {
      log(`\n### The real computer\n${touched.join("\n")}`);
      if (!symptom) symptom = `touched the real computer: ${touched.join("; ")}`;
    }
    verdict = symptom ? "red" : "green";
  } catch (error) {
    verdict = "error";
    symptom = `harness: ${error.message}`;
    log(`\n### Harness error\n${error.stack}`);
  } finally {
    stopFakeGitHost(gitHost);
    let kept = true;
    if (sandbox) {
      if (verdict !== "green") keepEvidence(sandbox);
      if (!keep) kept = !removeSandbox(sandbox);
    }
    const seconds = Math.round((Date.now() - started) / 1000);
    const { line, expectLine, exit } = verdictLines({ def, verdict, symptom });
    log(`\n${line}${expectLine ? `\n${expectLine}` : ""}${where ? `\nWHERE: ${where}` : ""}\nTIME: ${seconds} s`);
    say("");
    if (where) say(`WHERE: ${where}`);
    say(`TIME: ${seconds} s`);
    if (sandbox && kept) say(`SANDBOX: ${sandbox.dir}`);
    if (sandbox) say(`LOG: ${sandbox.log}`);
    say(line);
    if (expectLine) say(expectLine);
    report = { verdict, symptom, where, seconds, exit, line, expectLine };
  }
  return report;
}

async function main(argv) {
  const args = { scenario: null, keep: false, realBuild: false, list: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--list") args.list = true;
    else if (a === "--keep") args.keep = true;
    else if (a === "--real-build") args.realBuild = true;
    else if (a === "--scenario") args.scenario = argv[++i];
    else {
      console.log(`VERDICT: error: unknown argument '${a}' (--list shows the scenarios; run one with --scenario <name>)`);
      return 2;
    }
  }
  if (args.list) {
    for (const k of Object.keys(SCENARIOS).sort()) console.log(`${k.padEnd(16)} ${SCENARIOS[k].description}  [expect ${SCENARIOS[k].expect}]`);
    return 0;
  }
  if (!args.scenario) {
    console.log("VERDICT: error: no scenario given (--list shows them; run one with --scenario <name>)");
    return 2;
  }
  if (!SCENARIOS[args.scenario]) {
    console.log(`VERDICT: error: no scenario '${args.scenario}' (--list shows them)`);
    return 2;
  }
  const refusal = platformProblem();
  if (refusal) {
    console.log(`VERDICT: error: ${refusal}`);
    return 2;
  }
  return (await runScenario(args.scenario, { keep: args.keep, realBuild: args.realBuild })).exit;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (error) => {
    console.log(`VERDICT: error: harness: ${error.stack}`);
    process.exit(2);
  });
}
