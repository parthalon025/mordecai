// The Mac installer harness's scenarios (node tests/installer/mac-run.mjs --scenario <name>; --list prints them). Each is one or
// more phases run one after another in the same sandbox. A phase:
//   entry       get-mordecai  the Terminal line: scripts/install/get-mordecai.sh as text, handed to `bash -c`, with MORDECAI_ARCHIVE = a zip of
//                             this working tree (the getter's one test seam, as Get-Mordecai.cmd has)
//               package       Install-Mordecai.command in the release unzipped to Documents (unzipped on first use), or in `folder`
//               update-icon   the Update Mordecai.command the installer left in the setup folder; the curl stand-in serves the getter
//                             from the working tree for the one address the icon asks for, at the repository and branch the setup folder records
//               uninstall     the Uninstall Mordecai.command the installer left in the setup folder
//               line          a documented Mac line of the guide, run as text in an interactive shell (mac-harness.mjs macGuideLine, read through the
//                             guide's reader): kind install (default; the first Mac line under "The quickest way"), gestalt (the line with
//                             MORDECAI_GESTALT=1) or uninstall (the no-icon line; after a run that stopped no Uninstall icon exists, so this is
//                             how a Manager reaches the uninstaller then), as shell bash (/bin/bash --norc -i -c, default) or zsh (/bin/zsh -f -i
//                             -c). The curl stand-in answers the line's two addresses (the raw address, then the release download on github.com that
//                             the line asks only when the first gave no script) as the phase's `curl` and `curlSecond` say (serve the working
//                             tree's getter or uninstaller, by default), and the app folder is the default <home>/Mordecai. The line entry is
//                             exempt from "curl was asked for ..., though this entry needs no download" and gets MORDECAI_ARCHIVE (the getter's
//                             one test seam). Every address the line asks curl for must be one the stand-in routes, every other address in its
//                             text one it knows
//   kind        (entry line) install (default) | gestalt | uninstall: which of the guide's three Mac lines runs
//   shell       (entry line) bash (default) | zsh: the interactive shell the line runs under
//   curl        (entry line) how the curl stand-in answers the line's first address: serve (default; the working tree's file), unreachable (curl's
//               "(6) Could not resolve host" line, exit 6), block-page (HTTP 200, an HTML page, exit 0), partial (the first 200 bytes of the
//               file, then exit 18). A modeled answer is recorded in curl.jsonl with `served`, never as a problem (which turns a run red)
//   curlSecond  (entry line) the same modes for the second address (default: the mode `curl` names, so a phase that blocks the first blocks both)
//   curlAsked   (entry line) the addresses the line must have asked curl for, in order (default: its first address alone)
//   exitStatus  (entry line) zero | nonzero: the status the line itself ended with (a wrapper writes it to a file: the pseudo-terminal's own
//               exit code is not relied on). A line phase that must end nonzero names no check and no expectStop: it must show its stop
//   noAppFolder (entry line) true: no Mordecai folder was made in the home folder
//   folder      package: the app folder, relative to the sandbox (not to the home folder), unzipped there only when it is missing, so
//               a phase can run Install-Mordecai.command in a folder an earlier phase moved (#345, the Windows harness's Folder)
//   env         more environment for the installer (MORDECAI_GESTALT, FAKE_MS_FAIL, FAKE_NPM_FAIL, ...). FAKE_MS_FAIL also reaches the
//               stand-in Git host and Git Credential Manager (fake-git.mjs lists their upload-* and gcm-* words)
//   before      what the sandbox needs before the entry runs (mac-harness.mjs prepareBefore). weekly-check: the runs decline the weekly
//               check (the harness never clicks "Check weekly"), so the uninstall phase puts one in place first: the launch agent file
//               and the script it runs. expired-sign-in | no-stored-sign-in: the stand-in Git Credential Manager holds a stored sign-in
//               that expired (which it renews silently), or none. changed: a file of the app changed since the last upload.
//               expired-and-changed: both. second-remote: both, and a remote whose name sorts before origin, on the same host
//               older-update-icon: the setup folder's Update Mordecai.command without its second line (the remark), as an older
//               release's shorter icon text, which setup rewrites while it runs
//               desktop-unwritable: the sandbox Desktop is read-only (its mode recorded; the sandbox's removal gives the write
//               permission back before it deletes), as when a Manager answers Don't Allow to macOS's Desktop prompt
//               quarantined: Apple's download mark (flags, a hex time, an agent name, a made-up UUID: the quarantine attribute) on the
//               sandbox copy of the Mac uninstaller inside the unzipped release (entry package), read back first (a mark the file will
//               not give back stops the run), and on any Uninstall Mordecai icon already on the Desktop. macOS only: the Docker bash 3.2
//               job has no extended attributes
//               move-folder: the recorded app folder is renamed to mac-harness.mjs MOVED_FOLDER (a space, parentheses and an accent), as a
//               Manager who moved it (#345)
//               overwrite-config: the app folder's own ms.config.json is kept in the harness folder (mac-harness.mjs OWN_CONFIG_COPY) and
//               the release's is copied over it, as a ZIP-route update by hand that missed "except ms.config.json" (#348)
//               stale-own-node: the setup folder holds a Node.js that reports v22. own-gcm-broken | own-gcm-outdated: the setup folder holds
//               setup's own Git Credential Manager (gcm/git-credential-manager, and the gcm-version mark) that won't start (no execute
//               permission), or that reports another version than the downloads list pins
//               old-module: the app folder's setup Module is an older one that knows retry-env (#379) but has no "curl-stop", as an
//               app folder from before #383 holds; were the Update icon to ask it anyway, its answer would show "OLD MODULE ANSWERED"
//               other-account: the stand-in setup tool holds one made-up account of another organization, active; accounts-none-active:
//               it holds two made-up accounts and none is active (#358; mac-harness.mjs holdFakeMsAccounts, the Windows Set-FakeMsAccounts)
//   check       fresh | update | update-connect | resume | uninstalled: what must be true afterwards (mac-harness.mjs: testInstall, testUninstalled);
//               update-connect is an update that may connect a connector once more (testInstall's addsAllowed);
//               resume is a first install run again after it stopped, so it registers and connects nothing again. A phase with
//               expectStop names none
//   expectStop  a regex: this run must stop, and the "Setup stopped." dialog must say this; the next phase then runs
//   desktopRefused  true: the Desktop could not be written, so the install check accepts no Desktop icons and exactly one open,
//               of the setup folder (without it, any open fails the check). Names the same fault as the desktop-unwritable set-up step
//   noDownloadMark  the copies of Uninstall Mordecai.command that must carry no download mark after the run: "Desktop", "setup folder"
//   gestalt     none (default) | added | failed | kept | remembered: what the run must have done about Copilot Studio
//   saw/notSaw  regexes the dialogs and the Terminal of this run must (not) show (a dialog is shown as "dialog: <its text>")
//   sawInWindow regexes the Terminal itself must show (not a dialog)
//   lastSaw/lastNotSaw  regexes the last message (the stop dialog, whole) must (not) show
//   stopDialog  regexes the last "Setup stopped." dialog's own text must match, line breaks and all (lastSaw reads it flattened)
//   gcmWindows  how many times the stand-in Git Credential Manager opened its sign-in window in this run
//   noPrivateText  the last message holds no address of the Git host, no id shaped like a GUID and no home folder
//   upstream    the remote the copy's branch tracks afterwards
//   keeps       files and folders of the app folder this phase must leave as they were, and its Git history
//   noMsCalls   setup-tool verbs this run must never have reached
//   msOrder     (#358) call patterns, matched as msCalls, whose first calls this run made in that order (["^auth logout$", "^auth login$"]:
//               the sign-out before the new sign-in; the Windows harness's MsOrder). Each must have been made
//   gcm         the Mac's Git Credential Manager in this phase (mac-harness.mjs prepareGcm): set-up (default) the stand-in's launcher
//               on PATH and the sandbox's own Git settings set to use it; not-set-up the launcher on PATH, in a folder whose name has a
//               space, and no helper setting; wont-run a launcher on PATH without execute permission; none no launcher and no setting
//               (the runner first looks, the setup tool's way, for any Git Credential Manager the phase could reach, and ends the run
//               as harness-failed, exit 2, naming it)
//   gcmLauncher a folder of the sandbox's harness folder ("gcm launcher"): Git's trace must show Git ran the stand-in launcher there for a
//               sign-in (get), so the per-process helper setup handed Git reached the program the check found
//   gcmOwn      true: Git's trace must show Git ran setup's own Git Credential Manager (the setup folder's gcm/git-credential-manager)
//               for a sign-in (get), so the upload went through the copy setup downloaded
//   gcmStep     true: the Terminal's Git Credential Manager part (from "==== Checking for Node.js" up to the setup-tool step) and every
//               dialog that names Git Credential Manager show neither the sandbox's home folder nor a helper value (a "!'" form)
//   setupGcm    listed: the setup folder's gcm/git-credential-manager reports the version the downloads list pins (up to any "+")
//   gcmDownload the download stand-in for Git Credential Manager in this phase (mac-harness.mjs prepareDownloads, DOWNLOAD_VARIANTS):
//               good (default), file-missing, wrong-hash, no-chip-line, short-hash, bad-archive, not-a-program, other-version. Every
//               phase gets MORDECAI_DOWNLOADS (the sandbox's list) and MORDECAI_DOWNLOAD_DIR (its download folder); env may set both
//               to null, which unsets them
//   appFilesAs  { <file in the app folder>: <file in the sandbox's harness folder> }: the app file must equal, byte for byte, the copy a
//               set-up step kept there (#348: ms.config.json as the first install left it; mac-harness.mjs appFilesAsProblems)
//   msCallCounts  a map from a call pattern (a regex on the call's arguments joined by spaces) to the exact number of setup-tool
//               calls this run must have made that match it, as { "^app deploy$": 1 }; a different count fails, naming it
//   lockKept    true: the uploaded commit (the last app deploy that found its commit pushed) carries the release's package-lock.json
//               (#386: a lock an earlier run changed never reaches Microsoft's build). Every phase is also held to the guard by its last
//               app install: one npm run build after it when it worked, and no git push or app deploy after it when it failed and a stop
//               ended the phase (mac-harness.mjs appBuildProblems)
//   msCalls     (#293) a list of call patterns, presence only (msCallCounts, above, counts exactly): each regex (on the call's arguments joined by
//               spaces, as the Windows harness's MsCalls) must match at least one setup-tool call this run made, as
//               ["^app init --display-name Mordecai --repo native --environment-id <id>$"] (the call carried the ID the phase typed);
//               a pattern no call matched fails, naming it. noMsCalls is the other presence key: verbs never reached
//   fileCounts  a map from a file of the app folder to a map from a regex to the number of times it must match the file's text after the run,
//               as { "ms.config.json": { "apis/shared_office365\"": 1 } }
//   npmLogs     sandbox: npm's debug logs go to a folder of the run's own (npm_config_logs_dir), as a certificate scenario needs
//   npmInstalls "plain" or "trust" for each npm install and npm ci of the run, in order (trust: NODE_OPTIONS held the trust option)
//   trustStays  true: every npm and ms call from the first one with the trust option on carries it too (the rest of the run)
//   nodeOptionsKept  text every call with the trust option still has in NODE_OPTIONS (the Manager's own options)
//   noTrust     true: no npm or ms call carries the trust option
//   msTrust     { <regex>: "plain"/"trust" for each ms call of that kind, in order }, matched as msCallCounts (trust: NODE_OPTIONS held the
//               trust option): { "^auth login$": ["plain", "trust"] } signs in once without the option and once with it
//   globalUnchanged  true: the run changed none of the sandbox home's .npmrc, .gitconfig and shell profiles (mac-harness.mjs
//               GLOBAL_SETTING_FILES)
//   proxySettings  none (default) | manual | script: the settings fixture every installer of the phase reads as this Mac's proxy
//               (MORDECAI_PROXY_SETTINGS, what /usr/sbin/scutil --proxy prints; tests/installer/proxy-samples.mjs), its proxy
//               127.0.0.1 at the stand-in Git host's port. Every phase starts with no proxy variable of the runner's, in any letter case
//               (the environment is built); a phase whose env names a proxy variable, NODE_USE_ENV_PROXY or the lever, or whose fixture
//               or proxy names anything but 127.0.0.1, is refused (mac-harness.mjs proxyPhase, envProxyProblems)
//   runProxy    fixture: the run's own HTTPS_PROXY, HTTP_PROXY, https_proxy and http_proxy are the fixture's proxy (needs manual);
//               own (#381): they are 127.0.0.1 at the stand-in Git host's port whatever the fixture (its inspecting proxy, #382);
//               credential: the same behind a made-up user name and password; held (#382): 127.0.0.1 port 1, where nothing
//               listens (Git fails at once with "Failed to connect")
//   msProxied   { <regex>: "direct"/"proxy" for each ms call of that kind, in order }, matched as msCallCounts (#381; proxy as npmProxied)
//   msSameEnv   { <regex>: <regex> } (#357): the last ms call matching each key had the same proxy variables (every spelling, NO_PROXY,
//               NODE_USE_ENV_PROXY) and NODE_OPTIONS as the last one matching its value (mac-harness.mjs msSameEnvProblems)
//   childrenEnded  true (#355): right after the stop, before the harness kills anything of the run, no process the stand-in setup tool
//               recorded in this phase (its login-hang mode: itself and its child) still runs (mac-harness.mjs childrenEndedProblems)
//   notLogged   text no harness log of the run holds, in any letter case: the stand-ins' logs, Git's trace, the run's log (#381)
//   gitProxy    held (#382): Git's own http.proxy is 127.0.0.1 port 1 for this run only (GIT_CONFIG_COUNT), a setting setup never reads
//   proxyAnswer refuse | sign-in (#382): how the stand-in Git host's inspecting proxy answers each CONNECT (403, or 407 asking for a
//               sign-in); without it, it refuses
//   pushProxied how each git push of the run went, in order, from Git's event trace (GIT_TRACE2_EVENT with the proxy variables,
//               fake-git.mjs pushRoute): "direct" (no HTTPS_PROXY), "held", "stand-in" (the stand-in Git host's) or "stand-in+loopback" (loopback in NO_PROXY)
//   connects    how many CONNECT requests the stand-in Git host's inspecting proxy answered in this run
//   connectTo   the host:port every CONNECT request of this run asked for
//   npmProxied  "direct"/"proxy" for each npm install and npm ci of the run, in order (proxy: every spelling of HTTPS_PROXY and
//               HTTP_PROXY the fixture's proxy, NO_PROXY and no_proxy holding loopback, NODE_USE_ENV_PROXY=1)
//   proxyStays  true: every npm and ms call from the first one through the proxy on goes through it too
//   noCanary    true: no file named CANARY exists anywhere in the sandbox after the run
//   curlMode    open (default) | proxy-only: the network the curl stand-in stands for (mac-standin.mjs CURL_NETWORKS). proxy-only:
//               every routed call fails as curl does when it can't connect (exit 7, "Failed to connect") unless it carries -x equal to the
//               settings fixture's proxy, or https_proxy equal to it (#383). The line entry's per-address answer is another key, `curl`
//   curlProxied "direct"/"proxy" for each of the Update icon's curl calls, in order (proxy: -x and https_proxy the fixture's proxy;
//               mac-harness.mjs curlProxiedProblems); the icon's one address is fetched that many times. Needs entry update-icon
//   git         a stand-in git first on PATH (fake-git.mjs path-git, mac-harness.mjs writeStandins): old = Git 2.20.1, which refuses
//               `git init -b`; no-tools, licence, licence-admin and licence-home = Apple's Git that won't run (`git --version` fails with
//               Apple's no-developer-tools note, or its Xcode licence text, one of them with a line that holds the sandbox's home
//               folder). Every call its mode doesn't answer runs this Mac's Git
//   xcodeSelect the stand-in xcode-select (mac-standin.mjs, which records each call): what `--install` does. opens-window (default) =
//               Apple's "install requested" note, exit 0; refuses = "command line tools are already installed", exit 1; refuses-home =
//               a refusal whose line holds the sandbox's home folder, exit 1
//   xcodeInstallCalls  how many `xcode-select --install` calls this run must have made (the licence stops make none)
//   noNode      true: a Mac with no Node.js. PATH is the stand-ins, the system folders and the stand-in git wrapper (git "runner": the runner's
//               own Git, by its full path); neither the runner's Node.js folder nor the folder of a Git beside it is on it, and a PATH that
//               still resolves node refuses the phase. Not with `node`
//   node        v22: a stand-in node first on PATH that reports v22 (everything else runs the runner's own Node.js): an older Node.js on PATH
//   chip        arm64 | x64 | unknown: what the uname and sysctl stand-ins answer (sysctl -n hw.optional.arm64 prints 1 only for arm64; uname -m
//               prints x86_64 only for x64); every other call is the Mac's own. The Node.js download stand-in holds that chip's file alone
//   nodeDownload the download stand-in for Node.js (DOWNLOAD_VARIANTS, as gcmDownload): a .tar.gz in Node.js's layout (a top folder with bin/node
//               and bin/npm; its node prints the listed version for the version switch, else runs the runner's Node.js; its npm runs the
//               stand-in npm), listed in the downloads list with its real hash. Every phase has it, with the two levers
//   shareLater  yes | absent: the setup folder's 'share-later' setting after the phase (first line, trimmed, any letter case; yes asks the sharing
//               question at the next update). The before step share-later writes yes and a line break into it, as INSTALL.md's Terminal line does
//   clipboard   a regex (its source) the last text copied must match: /share/ for a share link, /play/ for the app's own link
//   dialogs     rules for this phase's dialogs, tried before the global ones, in their shape ({ match, choose, fill, click }): the sharing question
//               and the addresses it asks for are answered here, and so is the environment ID question (the global rule answers it with an
//               empty string, which is no ID; a phase that types one names its own rule, #293, and msCalls then shows the call carried it)
//   setupHas/setupLacks  names in the setup folder that must (not) be there after the phase
//   setupNode   listed: the setup folder's node/bin/node reports the version the downloads list names
//   ownNode     true: setup ran a program of its own Node.js (the stand-in in the setup folder records each call but its version switch)
//   opened      the addresses the open stand-in was asked for, exactly and in order ([] for none)
//   noHomePathInNodeStep  true: the Terminal's Node.js step ("==== Checking for Node.js" up to the next step) and every dialog that names
//               Node.js hold no home folder
//   Every phase is also held to: the sudo stand-in was never called, and no dialog's script says "with administrator privileges".
// A scenario with realBuild = true always runs the real npm install and vite build (--real-build runs any scenario that way).
// A scenario with pristine = true sets FAKE_MS_PRISTINE, for every phase, to the working tree's generated folder: the stand-in setup tool then
// puts back a connector file it trimmed (FAKE_MS_SKIP) when a later add comes without the policy; a file it never trimmed is never touched.
// expect is what the scenario says today: green, or red with the symptom (expectSymptom, a regex) a Manager sees.
// Every phase is also held to testMsConsole: signing in, registering and adding a connector ran with standard output on the Terminal;
// and to credentialHelperProblems: Git ran no credential helper but the stand-in.

import { APPLE_LICENCE, APPLE_LICENCE_ADMIN } from "./fake-git.mjs";
import { MOVED_FOLDER, OWN_CONFIG_COPY } from "./mac-harness.mjs";

// Dialog answers (install-mac.sh, window title "Mordecai setup"): the first rule whose match fits the dialog's text. `match` is a
// regex source; the osascript stand-in reads them from the phase's rules file. Never "Open Mordecai", "Open download page" or
// "Check weekly": the stand-in refuses them. These are the Windows harness's rules (scenarios.ps1 $SetupDialogs) for the same words.
export const SETUP_DIALOGS = [
  { match: "^Setup stopped\\.", click: "OK", symptom: true },
  { match: "^This sets up your own copy of Mordecai", click: "Start" },
  { match: "^Publish Mordecai", click: "Update" },
  // The Node.js question (spec #361): a list; Download Node.js for Mordecai only, which the osascript stand-in answers only while
  // MORDECAI_DOWNLOAD_DIR names the sandbox's download folder. Before today's dialog, whose rule below is the symptom. The first line is
  // what the installer says when MORDECAI_DOWNLOADS names another list (every phase here sets it).
  { match: "^(Setup is using the downloads list named by MORDECAI_DOWNLOADS, not its own\\.\\s+)?Mordecai needs Node\\.js", choose: "Download Node.js for Mordecai only", click: "OK" },
  { match: "^Mordecai needs ", click: "Cancel", symptom: true },
  // The Git Credential Manager download question (spec #369): Download, which the osascript stand-in answers only while
  // MORDECAI_DOWNLOAD_DIR names the sandbox's download folder; a scenario answers Cancel with a rule of its own (its dialogs come first).
  { match: "^Microsoft's setup tool needs Git Credential Manager", click: "Download" },
  { match: "^Your Mac needs Apple's command line tools", click: "OK", symptom: true },
  { match: "^Next, a browser opens", click: "OK" },
  // The question before registering (#358): the first option (the list's default), as a Manager whose account is right answers it; several
  // accounts with none chosen: sign them out and sign in again.
  { match: "^Microsoft's setup tool on this computer is (signed in as|already signed in)", click: "OK" },
  { match: "^More than one account is signed in to Microsoft's setup tool", click: "Sign in again" },
  { match: "^Next, setup uploads your copy to Microsoft", click: "OK" },
  { match: "^What should the app be called", fill: "Mordecai", click: "OK" },
  { match: "^Did your IT admin give you an environment ID", fill: "", click: "OK" },
  // The new-computer question (spec #344, #351): every first install whose list holds an app keeps the default, Make a new app, with a
  // new link, unless its scenario picks one; the words before the download, after a pick.
  { match: "^Your account can already update these apps", choose: "Make a new app, with a new link", click: "OK" },
  { match: "^Next, setup downloads ", click: "OK" },
  { match: "^Next, Mordecai connects to", click: "OK" },
  { match: "^Mordecai is published, but", click: "OK", symptom: true },
  { match: "^Check for new versions of Mordecai each week", click: "Cancel" },
  { match: "^Mordecai is published\\. Who else", choose: "Just me for now", click: "OK" },
  { match: "^Mordecai( \\d+\\.\\d+\\.\\d+)? is published\\.", click: "Cancel", done: true },
];

// Uninstall Mordecai.command's dialogs (window title "Uninstall Mordecai").
export const UNINSTALL_DIALOGS = [
  { match: "^Uninstall Mordecai from this computer\\?", click: "Uninstall" },
  { match: "except for these", click: "OK", symptom: true, done: true },
  { match: "^Mordecai is uninstalled from this computer\\.", click: "OK", done: true },
  { match: "^Mordecai isn't installed on this computer", click: "OK", symptom: true },
];

// Console answers: the closing line of Install-Mordecai.command and of the Update Mordecai icon.
export const CONSOLE_ANSWERS = [{ prompt: "Press Return to close this window\\. ", send: "\n" }];

// The words the phases of a scenario may name, and the checks the runner (mac-run.mjs) and its self-test hold them to.
export const ENTRIES = ["get-mordecai", "package", "update-icon", "uninstall", "line"];
export const BEFORES = ["weekly-check", "expired-sign-in", "no-stored-sign-in", "changed", "expired-and-changed", "second-remote", "older-update-icon", "share-later", "desktop-unwritable", "quarantined", "stale-own-node", "own-gcm-broken", "own-gcm-outdated", "old-module", "move-folder", "overwrite-config", "other-account", "accounts-none-active", "new-computer"];
export const CHECKS = ["fresh", "update", "update-connect", "resume", "uninstalled"];
// Every key a phase may carry (the header above); a phase with another key is a typo the runner refuses instead of ignoring.
export const PHASE_KEYS = [
  "entry", "folder", "env", "before", "check", "expectStop", "dialogs", "console", "gestalt", "saw", "notSaw", "sawInWindow", "lastSaw", "lastNotSaw", "gcmWindows", "noPrivateText", "upstream",
  "keeps", "noMsCalls", "msCalls", "msCallCounts", "appFilesAs", "lockKept", "fileCounts", "desktopRefused", "noDownloadMark", "git", "gcm", "npmLogs", "npmInstalls", "trustStays", "nodeOptionsKept", "noTrust", "msTrust", "globalUnchanged", "stopDialog", "xcodeSelect", "xcodeInstallCalls", "gcmDownload", "gcmLauncher", "msOrder",
  "shareLater", "clipboard", "noNode", "node", "chip", "nodeDownload", "setupHas", "setupLacks", "setupNode", "ownNode", "opened", "noHomePathInNodeStep", "gcmOwn", "gcmStep", "setupGcm",
  "proxySettings", "runProxy", "npmProxied", "proxyStays", "noCanary", "msProxied", "msSameEnv", "childrenEnded", "notLogged", "curlMode", "curlProxied", "gitProxy", "proxyAnswer", "pushProxied", "connects", "connectTo",
  "kind", "shell", "curl", "curlSecond", "curlAsked", "exitStatus", "noAppFolder",
  "firstApp", "toolReplaced", "appLacks", "tempLacks",
];
/** The keys of a phase that this runner does not know. */
export const unknownPhaseKeys = (phase) => Object.keys(phase).filter((k) => !PHASE_KEYS.includes(k));

// What an update must show (install-mac.sh's dialog), and what it must never show: the first install's welcome and its sharing question
// (the Windows harness's $NoFirstInstallWords), and the weekly question, which a Manager who said no is never asked again. Without these
// an update taken for a first install, or one that asks again, would still end green: the dialog rules answer both.
const UPDATE_WORDS = ["dialog: Publish Mordecai", "Everyone who uses it gets this version"];
const NO_FIRST_INSTALL_WORDS = ["Who else should be able to open it", "This sets up your own copy"];
export const NO_WEEKLY_QUESTION = ["Check for new versions of Mordecai each week"];
// What bash says when it reads on in a running script that was rewritten under it, at its old byte count: half a line run as a command.
const MISREAD_WORDS = ["syntax error", "unexpected EOF", "command not found"];
// The Update icon's closing line: the icon read its own text to the end.
const ICON_CLOSES = "Press Return to close this window\\.";
const NO_COPILOT_STUDIO_WORDS = ["Copilot Studio", "Gestalt"];
// What a Mac whose Git already uses Git Credential Manager (the default gcm set-up) never shows on fresh and update (spec #369, #374):
// no line or question about Git Credential Manager and no downloads list read. The upload's "small window named Git Credential
// Manager" words are not here: they belong to the upload, not to this check.
export const NO_GCM_WORDS = [
  "Git Credential Manager is on this Mac",
  "Using Git Credential Manager",
  "Microsoft's setup tool needs Git Credential Manager",
  "==== Downloading Git Credential Manager",
  "Setup is using the downloads list named by MORDECAI_DOWNLOADS",
];

// What the closing message says about who can open the link, by the state of the run (spec #295; the words are setup-check.mjs
// shareClosing's, the Windows harness's $ClosingJustMe and its twins): a first install that chose "Just me", one that shared with the two
// example people, an update that asked nothing, and an update that asked and added them. The paste sentence belongs to a made share link alone.
const CLOSING_JUST_ME = ["Its link is copied\\. Only you can open it for now:", 'see "Share it later" in INSTALL\\.md'];
const CLOSING_UPDATE = "Its link is copied\\. It opens for you and for anyone who already has access:";
const CLOSING_UPDATE_PEOPLE = "Its link is copied\\. It opens for you, for ana@example\\.com,ben@example\\.com and for anyone who already has access:";
const NO_PASTE_WORDS = ["paste it into an email"];
// The line setup shows before it runs a failed npm call once more to read what npm says (setup-check.mjs NPM_RERUN_LINE, #333), any run of
// white space between words in the Terminal. A successful install never shows it, and never leaves npm-error.txt in the setup folder.
const NPM_RERUN_LINE = "npm\\s+stopped\\.\\s+Setup\\s+is\\s+running\\s+it\\s+once\\s+more\\s+to\\s+read\\s+what\\s+it\\s+says\\.";

// The question before registering (spec #354, ticket #358; the Windows scenarios' $AccountQuestionNotSaw): never shown on a first install where
// nobody is signed in, nor on an update.
export const ACCOUNT_QUESTION_NOT_SAW = ["Microsoft's setup tool on this computer is (signed in as|already signed in)", "More than one account is signed in to Microsoft's setup tool"];

export const SCENARIOS = {
  fresh: {
    description: "First install with the Terminal line (get-mordecai.sh to bash -c), the release zip of this working tree, the real npm install and build on this Mac.",
    expect: "green",
    realBuild: true,
    phases: [{ entry: "get-mordecai", notSaw: [...NO_COPILOT_STUDIO_WORDS, ...NO_GCM_WORDS, NPM_RERUN_LINE, ...ACCOUNT_QUESTION_NOT_SAW], setupLacks: ["npm-error.txt"], lastSaw: CLOSING_JUST_ME, lastNotSaw: NO_PASTE_WORDS, check: "fresh" }],
  },
  update: {
    description: "fresh with the fake build, then the Update Mordecai icon (Update Mordecai.command, which fetches the getter through the curl stand-in): an update that keeps the registered app.",
    expect: "green",
    phases: [
      { entry: "get-mordecai", notSaw: [...NO_GCM_WORDS, ...ACCOUNT_QUESTION_NOT_SAW], check: "fresh" },
      {
        entry: "update-icon",
        saw: UPDATE_WORDS,
        notSaw: [...NO_FIRST_INSTALL_WORDS, ...NO_WEEKLY_QUESTION, ...NO_GCM_WORDS, ...ACCOUNT_QUESTION_NOT_SAW],
        keeps: ["ms.config.json", "gestalt.config.json", "generated", ".git"],
        noMsCalls: ["app init", "app add data-source"],
        msCallCounts: { "^app deploy$": 1 },
        lastSaw: [CLOSING_UPDATE],
        lastNotSaw: NO_PASTE_WORDS,
        check: "update",
      },
    ],
  },
  "update-icon-older": {
    description: "fresh with the fake build, then the Update Mordecai icon as an older release wrote it (older-update-icon: a shorter text), which the update writes again while it runs: one publish, and the icon finishes its own text with no error line.",
    expect: "green",
    phases: [
      { entry: "get-mordecai", check: "fresh" },
      {
        entry: "update-icon",
        before: "older-update-icon",
        saw: UPDATE_WORDS,
        notSaw: [...NO_FIRST_INSTALL_WORDS, ...NO_WEEKLY_QUESTION, ...MISREAD_WORDS, ...NO_GCM_WORDS],
        sawInWindow: [ICON_CLOSES],
        msCallCounts: { "^app deploy$": 1 },
        check: "update",
      },
    ],
  },
  "gestalt-added": {
    description: "Install-Mordecai.command in the unzipped release for an organization with its own Gestalt (MORDECAI_GESTALT=1): Copilot Studio is connected as the seventh connector, and the answer is remembered in the setup folder.",
    expect: "green",
    phases: [{ entry: "package", env: { MORDECAI_GESTALT: "1" }, gestalt: "added", check: "fresh" }],
  },
  uninstall: {
    description: "fresh with the fake build, then the Uninstall Mordecai icon: icons, app folder and setup folder go, and files that are not Mordecai's stay.",
    expect: "green",
    phases: [
      { entry: "get-mordecai", check: "fresh" },
      { entry: "uninstall", before: "weekly-check", check: "uninstalled" },
    ],
  },
  "desktop-unwritable": {
    description: "A first install on a Mac whose Desktop cannot be written (desktop-unwritable: macOS's Desktop prompt answered Don't Allow, or a profile that denies it): setup checks each Desktop copy, opens the setup folder, warns that the icons are not on the desktop (the Module's Mac words for a denied Desktop), and neither the weekly question nor the closing dialog says \"on your desktop\": both name the setup folder. Green since #287 (the phase's dialog rule answers the warning with OK, as no symptom).",
    expect: "green",
    phases: [
      {
        entry: "get-mordecai",
        before: "desktop-unwritable",
        desktopRefused: true,
        dialogs: [{ match: "^Mordecai is published, but setup couldn't put the Update Mordecai and Uninstall Mordecai icons on your desktop\\.", click: "OK" }],
        saw: [
          "dialog: Mordecai is published, but setup couldn't put the Update Mordecai and Uninstall Mordecai icons on your desktop\\. macOS refused to let Terminal change your desktop folder\\..*Files & Folders.*IT admin.*Setup opened that folder for you\\.",
          "dialog: Check for new versions of Mordecai each week\\?[^\\n]*You can also update any time with Update Mordecai in this folder:",
        ],
        notSaw: ["dialog: Check for new versions of Mordecai each week\\?[^\\n]*on your desktop"],
        lastSaw: ["double-click Update Mordecai in this folder:"],
        lastNotSaw: ["on your desktop"],
        check: "fresh",
      },
    ],
  },
  "uninstall-icon-quarantine": {
    description: "A first install from the unzipped release whose Mac uninstaller carries Apple's download mark (quarantined: as Safari and Archive Utility leave it), then an update over an Uninstall Mordecai icon on the Desktop that carries the mark: neither the Desktop copy nor the setup folder's may carry it afterwards, or Gatekeeper refuses the icon (\"Apple could not verify ... is free of malware\"). Macs only (extended attributes). Green since #289 (setup looks at each Uninstall Mordecai copy after copying it and removes the mark from a copy that carries one, so the update also repairs an icon an earlier setup left); Gatekeeper itself is checked by #188's run on a real Mac.",
    expect: "green",
    phases: [
      { entry: "package", before: "quarantined", noDownloadMark: ["Desktop", "setup folder"], check: "fresh" },
      { entry: "package", before: "quarantined", noDownloadMark: ["Desktop", "setup folder"], check: "update" },
    ],
  },
  "git-too-old": {
    description: "Install-Mordecai.command on a Mac whose Git is 2.20.1 (the stand-in Git, old): git init -b main fails, and setup stops naming the Git found and the 2.28 Mordecai needs, and says to update Git or ask IT. Nothing is registered, connected or published.",
    expect: "green",
    phases: [
      {
        entry: "package",
        git: "old",
        expectStop: "Couldn't prepare this folder with Git\\. Mordecai needs Git 2\\.28 or newer, and this computer has Git 2\\.20\\.1\\.",
        lastSaw: ["Update Git \\(git-scm\\.com has the newest\\), or ask your IT admin to update it"],
        // The stop already says to run setup again: no second re-run line after it.
        notSaw: ["picks up where it stopped"],
        noMsCalls: ["app init", "app add data-source", "app deploy"],
      },
    ],
  },
  "fault-build": {
    description: "fresh with the fake build told to fail (FAKE_NPM_FAIL=build): the run must end red, with the Manager's words.",
    expect: "red",
    expectSymptom: "^Setup stopped: The app didn't build",
    phases: [{ entry: "get-mordecai", env: { FAKE_NPM_FAIL: "build" }, check: "fresh" }],
  },
};

// ---- Setup's upload (#214): the stand-in Git host and Git Credential Manager (fake-git.mjs) fail it the ways the platform does ----
// The Windows harness's upload scenarios (scenarios.ps1, Add-UploadScenario), on the Mac: the same names, phases and words, with
// "Terminal window" where the Mac differs. FAKE_MS_FAIL words: gcm-* for the stand-in Git Credential Manager's window, upload-* for the
// stand-in host.

// The words before the upload, in the Terminal, and the line Credential Manager prints when its window opens: told first means the one
// comes before the other. A first install shows them in a dialog too.
const UPLOAD_WARNING = "Git may ask you to sign in once more, in a small window named Git Credential Manager";
const UPLOAD_ADVICE = `choose "Sign in with your browser" and sign in as harness@contoso\\.example[\\s\\S]*Don't close the small window: come back to the Terminal window`;
const UPLOAD_UPDATE_LINE = "Git may ask you to sign in again, in a small window named Git Credential Manager";
const NO_UPLOAD_WARNING_ON_UPDATE = ["Next, setup uploads your copy to Microsoft", "sign in once more"];
const UPLOAD_STOPPED = "Couldn't upload your copy to Microsoft\\.";
const STOP_WINDOW_CLOSED = `${UPLOAD_STOPPED} The Git Credential Manager sign-in window was closed before the sign-in finished\\.`;
// Every upload stop says running setup again rebuilds before it uploads, and picks up where it stopped; it publishes nothing.
const UPLOAD_STOP_WORDS = ["it builds the app again, then uploads", "picks up where it stopped"];
const NOTHING_AFTER_UPLOAD = ["app deploy", "app play", "app share", "app share link create"];
const SAID_WINDOW_CLOSED = "Git said: info: user cancelled the credential request\\.";
// Run again with the fault gone: it publishes, registering and connecting nothing again (one registration across both runs).
const RESUME = { entry: "package", check: "resume" };
// A phase that must stop with an upload stop: the stop's words, what it quotes, nothing published, nothing private shown.
const uploadStop = (fail, stop, said, more = {}) => ({
  entry: "package",
  env: { FAKE_MS_FAIL: fail },
  expectStop: stop,
  lastSaw: [...said, ...UPLOAD_STOP_WORDS],
  noPrivateText: true,
  noMsCalls: NOTHING_AFTER_UPLOAD,
  ...more,
});

export const UPLOAD_SCENARIOS = {
  "upload-told-first": {
    description: "A first install: before the upload, setup says Git may ask for a sign-in in a window named Git Credential Manager (which button, which account, not to close it), in a dialog and in the Terminal before the window opens.",
    expect: "green",
    phases: [
      {
        entry: "package",
        saw: [`dialog: Next, setup uploads your copy to Microsoft\\.[ |]*${UPLOAD_WARNING}`],
        sawInWindow: [`${UPLOAD_WARNING}[\\s\\S]*info: opening browser to complete authentication`, UPLOAD_ADVICE],
        gcmWindows: 1,
        check: "fresh",
      },
    ],
  },
  "upload-window-closed": {
    description: "The Git Credential Manager window is closed (Credential Manager 3: an info: line, then the helper tells Git to quit): the stop says so, quotes Git, asks for the sign-in once, publishes nothing; run again, it publishes with one registration.",
    expect: "green",
    phases: [
      uploadStop("gcm-cancel", STOP_WINDOW_CLOSED, [SAID_WINDOW_CLOSED], { sawInWindow: [`Setup stopped: ${STOP_WINDOW_CLOSED}`], gcmWindows: 1 }),
      { ...RESUME, gcmWindows: 1 },
    ],
  },
  "upload-window-closed-2.9": {
    description: "The Git Credential Manager dialog is closed (Credential Manager 2.9, after which Git asks on its own console): the console question is off, so setup stops with the reason instead of waiting.",
    expect: "green",
    phases: [uploadStop("gcm-cancel-2.9", STOP_WINDOW_CLOSED, ["Git said: fatal: User cancelled dialog\\."], { sawInWindow: ["terminal prompts disabled"], gcmWindows: 1 }), RESUME],
  },
  "upload-code-window-closed": {
    description: "The code window is closed: the stop says the sign-in window was closed and quotes Git.",
    expect: "green",
    phases: [uploadStop("gcm-cancel-code", STOP_WINDOW_CLOSED, ["Git said: fatal: User canceled device code authentication"], { gcmWindows: 1 }), RESUME],
  },
  "upload-blocked": {
    description: "The organization blocks the sign-in (a Microsoft error line with trace and correlation ids, wrapped at 80 columns as Credential Manager 3 writes it): the stop names the organization and the IT admin, keeps the AADSTS code and its words whole, and drops the ids. Run again and blocked again (Credential Manager 2.9's line, unwrapped): the same stop. Run again unblocked: it publishes.",
    expect: "green",
    phases: ["gcm-blocked-wrapped", "gcm-blocked"]
      .map((fail) =>
        uploadStop(
          fail,
          `${UPLOAD_STOPPED} Your organization blocked this sign-in\\.`,
          ["IT admin", "Git said: fatal: invalid_grant: AADSTS53003: Access has been blocked by Conditional Access policies\\. The access policy does not allow token issuance\\."],
          { lastNotSaw: ["Trace ID", "Correlation ID", "login\\.fake-ms\\.invalid"], gcmWindows: 1 },
        ),
      )
      .concat([RESUME]),
  },
  "upload-browser-refused": {
    description: "The browser comes back without a sign-in code: the stop says the browser sign-in didn't finish and that the browser page says why.",
    expect: "green",
    phases: [uploadStop("gcm-browser-refused", `${UPLOAD_STOPPED} The browser sign-in didn't finish: the browser page shows the reason\\.`, ["Git said: fatal: Missing 'code' in response\\."], { gcmWindows: 1 }), RESUME],
  },
  "upload-refused": {
    description: "Signed in, and the host refuses the sign-in twice (upload-401): setup tries once more, silently, then stops naming the account setup signed in with.",
    expect: "green",
    phases: [uploadStop("upload-401", `${UPLOAD_STOPPED} You signed in, but the sign-in was refused`, ["different account than harness@contoso\\.example", "Git said: fatal: Authentication failed for '<address>'"], { gcmWindows: 1 }), RESUME],
  },
  "upload-forbidden": {
    description: "Signed in, and the host forbids the upload (403): no second try (Git never said the sign-in was refused), and the stop names the account setup signed in with and quotes Git.",
    expect: "green",
    phases: [
      uploadStop("upload-403", `${UPLOAD_STOPPED} You signed in, but the sign-in was refused`, ["different account than harness@contoso\\.example", "Git said: fatal: unable to access '<address>': The requested URL returned error: 403"], {
        notSaw: ["tries the upload once more"],
        gcmWindows: 1,
      }),
      RESUME,
    ],
  },
  "upload-refused-once": {
    description: "A fresh sign-in refused on first use (upload-401-once): setup tries once more, silently, and publishes in one run.",
    expect: "green",
    phases: [{ entry: "package", env: { FAKE_MS_FAIL: "upload-401-once" }, gcmWindows: 1, check: "fresh" }],
  },
  "upload-rejected": {
    description: "A check on the platform's side rejects the upload: the stop says Microsoft's checks rejected it and quotes their reason.",
    expect: "green",
    phases: [uploadStop("upload-check", `${UPLOAD_STOPPED} Microsoft's checks rejected the upload`, ["Git said: ! \\[remote rejected\\] HEAD -> main \\(The app package was refused by a check \\(fake, FAKE_MS_FAIL=upload-check\\)\\)"]), RESUME],
  },
  "upload-check-timeout": {
    description: "A check on the platform's side times out once: setup waits, uploads once more and publishes.",
    expect: "green",
    phases: [{ entry: "package", env: { FAKE_MS_FAIL: "upload-check-timeout-once" }, sawInWindow: ["timed out[\\s\\S]*remote: Your upload reached the stand-in Git host"], check: "fresh" }],
  },
  "upload-behind": {
    description: "Microsoft's copy already has a commit this computer doesn't: the stop says so and never says to force anything.",
    expect: "green",
    phases: [uploadStop("upload-behind", `${UPLOAD_STOPPED} Microsoft's copy of this app already has changes this computer doesn't have`, ["Git said: ! \\[rejected\\] HEAD -> main \\(fetch first\\)"], { lastNotSaw: ["\\b[Ff]orc(e|ing)\\b"] })],
  },
  "upload-cut-off": {
    description: "The connection is cut while the upload is sent: the stop says it couldn't finish sending and names the IT admin.",
    expect: "green",
    phases: [uploadStop("upload-drop", `${UPLOAD_STOPPED} The upload started but couldn't finish sending`, ["IT admin", "Git said: error: RPC failed; curl"]), RESUME],
  },
  "upload-update-expired": {
    description: "An update weeks later: the stored Git sign-in has expired (Credential Manager hands it over unchecked, the host refuses it): setup tries once more, the sign-in is renewed silently, and it publishes with no window.",
    expect: "green",
    phases: [
      { entry: "package", check: "fresh" },
      { entry: "package", before: "expired-and-changed", sawInWindow: [UPLOAD_UPDATE_LINE], notSaw: NO_UPLOAD_WARNING_ON_UPDATE, gcmWindows: 0, check: "update" },
    ],
  },
  "upload-update-closed": {
    description: "An update with no stored Git sign-in where the window is closed: one window only (no hidden attempt asks first), Git's lines in the Terminal, and the stop says the window was closed.",
    expect: "green",
    phases: [
      { entry: "package", check: "fresh" },
      {
        entry: "package",
        before: "no-stored-sign-in",
        env: { FAKE_MS_FAIL: "gcm-cancel" },
        expectStop: STOP_WINDOW_CLOSED,
        sawInWindow: ["info: user cancelled the credential request\\."],
        lastSaw: [SAID_WINDOW_CLOSED],
        gcmWindows: 1,
        noMsCalls: NOTHING_AFTER_UPLOAD,
      },
    ],
  },
  "upload-update-shows-git": {
    description: "An update: every line Git prints during the upload is in the Terminal (the host's remote: line and the branch it updated).",
    expect: "green",
    phases: [
      { entry: "package", check: "fresh" },
      {
        entry: "package",
        before: "changed",
        sawInWindow: ["remote: Your upload reached the stand-in Git host \\(fake\\)", "[0-9a-f]+\\.\\.[0-9a-f]+ +HEAD -> main"],
        notSaw: NO_UPLOAD_WARNING_ON_UPDATE,
        gcmWindows: 0,
        check: "update",
      },
    ],
  },
  "upload-tracked-remote": {
    description: "An update where the copy also has a remote the Manager added, whose name sorts before origin, and the stored sign-in has expired: the upload goes to origin, which the branch still tracks.",
    expect: "green",
    phases: [
      { entry: "package", check: "fresh" },
      { entry: "package", before: "second-remote", upstream: "origin", check: "update" },
    ],
  },
};
Object.assign(SCENARIOS, UPLOAD_SCENARIOS);

// ---- Git Credential Manager (spec #369): the stand-in setup tool refuses registration without it, as the real one does ----
// The Windows twins are scenarios.ps1's Add-GcmScenario block (<name>-ps and <name>-node); gcm-none is the Mac's own (Apple's Git has no
// Git Credential Manager; Git for Windows has one). Each was recorded red on #370's code with the symptom then: the registration stop that
// sent the Manager to IT about Copilot Managed Runtime, after the sign-in and both questions. Since #372 the registration stop names Git
// Credential Manager and whose move it is (setup-check.mjs gcm-said), "Microsoft said:" quotes the tool's sentence, and nothing after
// registration runs. The check before the sign-in (#374) moved gcm-none, gcm-not-set-up and gcm-wont-run on, and the Mac's own copy (#375)
// moves gcm-none on again.
// The sentences are written out as the spec has them: the harness never imports the installers' Module.
// The one regex-escape for every pattern in this file.
const escapeWords = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const words = (text) => escapeWords(text).replace(/ /g, "\\s+");
const GCM_NEEDS = "Microsoft's setup tool needs Git Credential Manager, the program Git signs in to Microsoft with, and";
const GCM_STOP_MISSING = words(
  `${GCM_NEEDS} this Mac doesn't have it. To go on, install Git Credential Manager yourself: open github.com/git-ecosystem/git-credential-manager/releases/latest, download the .pkg file for your Mac (the one starting gcm-osx-arm64 on a Mac with Apple silicon, gcm-osx-x64 on an Intel Mac) and open it. Installing it asks for an administrator's name and password: if you don't have them, ask your IT admin to install it.`,
);
const GCM_YOURSELF =
  "install Git Credential Manager yourself: open github.com/git-ecosystem/git-credential-manager/releases/latest, download the .pkg file for your Mac (the one starting gcm-osx-arm64 on a Mac with Apple silicon, gcm-osx-x64 on an Intel Mac) and open it. Installing it asks for an administrator's name and password: if you don't have them, ask your IT admin to install it.";
// Each failure of setup's own download (#376): what failed first, then the Manager's move and IT's.
const GCM_STOP_DOWNLOAD = words(`Couldn't download Git Credential Manager from GitHub. Check your internet connection. If it stops here again, ask your IT admin whether downloads from GitHub are blocked, or ${GCM_YOURSELF}`);
const GCM_STOP_MISMATCH = words("The Git Credential Manager download didn't match the checksum GitHub lists for it, so setup deleted it without running it. If it stops here again, something on your network changes downloads: ask your IT admin to install Git Credential Manager on this Mac.");
const GCM_STOP_UNCHECKED = words(`Setup couldn't check the Git Credential Manager download against the checksum GitHub lists for it, so it kept nothing and ran nothing. To go on, ${GCM_YOURSELF}`);
const GCM_STOP_UNPACK = words(`Couldn't unpack Git Credential Manager into the setup folder. Close any other window that uses Mordecai setup. If it stops here again, ${GCM_YOURSELF}`);
const GCM_STOP_WONT_RUN = words(`Git Credential Manager was downloaded, but this Mac wouldn't run it from the setup folder. To go on, ${GCM_YOURSELF}`);
const GCM_STOP_WONT_START = words(`${GCM_NEEDS} this Mac wouldn't start the one it has. Ask your IT admin whether security software blocks it or whether it was built for another kind of Mac.`);
const SAID_GCM_MISSING = words("Microsoft said: Git Credential Manager is required for the native app flow but was not found.");
const SAID_GCM_START = words("Microsoft said: Git Credential Manager was found but could not be started.");
const NOTHING_AFTER_REGISTER = ["app add data-source", "app deploy", "app play", "app share", "app share link create"];
const gcmStop = (description, stop, phase, said = []) => ({
  description,
  expect: "green",
  phases: [{ entry: "package", expectStop: stop, lastSaw: said, lastNotSaw: ["Copilot Managed Runtime"], noMsCalls: NOTHING_AFTER_REGISTER, globalUnchanged: true, gcmStep: true, noPrivateText: true, ...phase }],
});

// The check before the sign-in (#374): a Mac where it won't start stops before any setup-tool call, with no question and nothing
// downloaded; one found but not set up is used for this run only, with one line, and the first install finishes through it. Each keeps
// the sandbox's own Git settings file as it was and shows no home folder.
// Every setup-tool verb: a run that stops before the setup tool reaches none of them.
const EVERY_MS_VERB = ["--version", "auth status", "auth login", "app init", "app add data-source", "app deploy", "app play", "app share", "app share link create"];
const GCM_NOT_SET_UP_LINE = words("Git Credential Manager is on this Mac, but Git isn't set to use it, so setup has Git use it for Mordecai setup only.");
const gcmCheckStop = (description, stop, gcm, more = {}) => ({
  description,
  expect: "green",
  phases: [
    {
      entry: "package",
      gcm,
      expectStop: stop,
      lastNotSaw: ["Copilot Managed Runtime", "Microsoft said:"],
      notSaw: ["==== Getting Microsoft's setup tool", GCM_NOT_SET_UP_LINE],
      noMsCalls: EVERY_MS_VERB,
      globalUnchanged: true,
      noPrivateText: true,
      ...more,
    },
  ],
});

// Setup's own copy (#375): on a Mac without Git Credential Manager (gcm none) setup reads this chip's pin from the downloads list (the
// sandbox's, named by MORDECAI_DOWNLOADS, so the announced line comes first), asks, and on Download writes the mark, copies the listed file
// from MORDECAI_DOWNLOAD_DIR (curl never runs), checks it against the pinned hash, unpacks it into gcm-unpack, runs it, and makes it gcm;
// later runs use it with no question while it reports the pinned version. Each was recorded red on #374's code, where the missing stop
// came before any question. Each failure gives its own stop (#376): what failed first, then the Manager's move and IT's.
const GCM_ANNOUNCED = words("Setup is using the downloads list named by MORDECAI_DOWNLOADS, not its own.");
const GCM_VERSION = "\\d+\\.\\d+\\.\\d+";
const GCM_ASK_MISSING = words(`${GCM_NEEDS} this Mac doesn't have it.`);
const GCM_ASK_REPLACE = words(`${GCM_NEEDS} the copy in the setup folder is out of date or won't start.`);
const GCM_QUESTION = `${words("Setup can download Git Credential Manager")}\\s+${GCM_VERSION}\\s+${words("from its makers' release page on GitHub into the setup folder and use it for Mordecai setup only. That needs no administrator password and changes none of your Git settings.")}`;
const GCM_DOWNLOADING = `==== Downloading Git Credential Manager ${GCM_VERSION} from GitHub`;
const GCM_CHECKING = words("==== Checking the download against the checksum GitHub lists for it");
const GCM_UNPACKING = words("==== Unpacking Git Credential Manager into the setup folder");
const GCM_READY = `Git Credential Manager ${GCM_VERSION} ${words("is ready in the setup folder. Setup uses it for Mordecai setup only.")}`;
const GCM_USING = `Using Git Credential Manager ${GCM_VERSION} ${words("from the setup folder, where setup put it earlier.")}`;
// The names setup keeps in its folder for its own copy: the mark (written before the download), the program's folder, the unpack folder, the file.
const GCM_SETUP_NAMES = ["gcm-version", "gcm", "gcm-unpack", "gcm-download.tar.gz"];
const GCM_FINISHED = { setupHas: ["gcm/git-credential-manager", "gcm-version"], setupLacks: ["gcm-unpack", "gcm-download.tar.gz"], setupGcm: "listed" };
// A phase on a Mac with no Git Credential Manager: the sandbox's Git settings file stays absent, and nothing shows the home folder or a helper value.
const gcmNonePhase = (more) => ({ entry: "package", gcm: "none", globalUnchanged: true, gcmStep: true, ...more });
const GCM_DOWNLOADED = gcmNonePhase({
  saw: [GCM_ASK_MISSING, GCM_QUESTION],
  sawInWindow: [`${GCM_ANNOUNCED}[\\s\\S]*${GCM_DOWNLOADING}[\\s\\S]*${GCM_CHECKING}[\\s\\S]*${GCM_UNPACKING}[\\s\\S]*${GCM_READY}`],
  notSaw: [GCM_ASK_REPLACE, GCM_USING],
  lastNotSaw: ["Copilot Managed Runtime"],
  msCallCounts: { "^app init": 1 },
  gcmOwn: true,
  ...GCM_FINISHED,
  check: "fresh",
});
// A download that fails after the question: the stop, only the mark left, nothing unpacked, no setup-tool call.
const gcmFails = (variant, what, stop) => ({
  description: `${what} (gcmDownload ${variant}): after the question and Download, setup stops with that failure's own stop; nothing is unpacked, and nothing this run fetched stays in the setup folder but the mark.`,
  expect: "green",
  phases: [gcmNonePhase({
    gcmDownload: variant,
    saw: [GCM_ASK_MISSING, GCM_QUESTION],
    sawInWindow: [GCM_DOWNLOADING],
    expectStop: stop,
    setupHas: ["gcm-version"],
    setupLacks: ["gcm", "gcm-unpack", "gcm-download.tar.gz"],
    noMsCalls: EVERY_MS_VERB,
    noPrivateText: true,
  })],
});
// A pin setup can't use: the stop before any question, nothing in the setup folder.
const gcmBadPin = (variant, what) => ({
  description: `${what} (gcmDownload ${variant}): the reader reads the list MORDECAI_DOWNLOADS names (the announced line), finds no usable line and stops before any question with the couldn't-check stop; nothing is fetched or written in the setup folder.`,
  expect: "green",
  phases: [gcmNonePhase({
    gcmDownload: variant,
    sawInWindow: [GCM_ANNOUNCED],
    notSaw: [GCM_QUESTION, "==== Downloading Git Credential Manager"],
    expectStop: GCM_STOP_UNCHECKED,
    setupLacks: GCM_SETUP_NAMES,
    noMsCalls: EVERY_MS_VERB,
    noPrivateText: true,
  })],
});
// Setup's own copy that won't start, or reports another version: the replace cause line, Download, a fresh copy, a finished install.
const gcmReplace = (before, what) => ({
  description: `${what} (${before}): the question with the replace cause line, Download, a fresh copy that reports the pinned version, and a first install that finishes through it.`,
  expect: "green",
  phases: [{ ...GCM_DOWNLOADED, before, saw: [GCM_ASK_REPLACE, GCM_QUESTION], notSaw: [GCM_ASK_MISSING, GCM_USING] }],
});

export const GCM_SCENARIOS = {
  "gcm-none": {
    description: "A Mac with Apple's Git only, no Git Credential Manager (gcm none): the question, Download, and a first install that finishes through setup's own copy in the setup folder (the upload signed in through it; app init once; curl never ran; the Mac's Git settings file still absent). Then the Update Mordecai icon: the Using line, no question, no download, an update. Then uninstall: the setup folder is gone.",
    expect: "green",
    phases: [
      GCM_DOWNLOADED,
      gcmNonePhase({
        entry: "update-icon",
        sawInWindow: [GCM_USING],
        saw: UPDATE_WORDS,
        notSaw: [...NO_FIRST_INSTALL_WORDS, "Microsoft's setup tool needs Git Credential Manager", "==== Downloading Git Credential Manager"],
        msCallCounts: { "^app deploy$": 1 },
        check: "update",
      }),
      { entry: "uninstall", gcm: "none", check: "uninstalled" },
    ],
  },
  "gcm-none-tool-fails": {
    description: "gcm none: Download, setup's own copy is ready, then the setup tool's install fails (FAKE_NPM_FAIL=tool) and setup stops; then INSTALL.md's no-icon Mac line (no Uninstall icon exists after a stop): the setup folder, with setup's own copy and its mark, is gone.",
    expect: "green",
    phases: [
      gcmNonePhase({
        env: { FAKE_NPM_FAIL: "tool" },
        saw: [GCM_ASK_MISSING, GCM_QUESTION],
        sawInWindow: [GCM_READY],
        expectStop: words("Couldn't download Microsoft's setup tool"),
        setupHas: ["gcm/git-credential-manager", "gcm-version"],
        noMsCalls: ["auth login", "app init", "app deploy"],
      }),
      { entry: "line", kind: "uninstall", gcm: "none", check: "uninstalled" },
    ],
  },
  "gcm-declined": gcmCheckStop(
    "gcm none, and the Manager answers the download question with Cancel: the Mac missing stop, nothing downloaded or written in the setup folder, no setup-tool call.",
    GCM_STOP_MISSING,
    "none",
    { dialogs: [{ match: "^Microsoft's setup tool needs Git Credential Manager", click: "Cancel" }], saw: [GCM_QUESTION], setupLacks: GCM_SETUP_NAMES, gcmStep: true },
  ),
  "gcm-not-set-up": {
    description: "Git Credential Manager on PATH, in a folder whose name has a space, but Git isn't set to use it (gcm not-set-up): one line, no question, and the first install finishes, signing in through the found launcher, with the Mac's Git settings as they were.",
    expect: "green",
    phases: [
      {
        entry: "package",
        gcm: "not-set-up",
        check: "fresh",
        sawInWindow: [GCM_NOT_SET_UP_LINE],
        // No question: the default dialogs answer the download question, so neither it nor a stop that says the tool needs Git
        // Credential Manager may show.
        notSaw: [words("Microsoft's setup tool needs Git Credential Manager"), GCM_QUESTION],
        // Not the registration stop: only the last message, since the welcome dialog names Copilot Managed Runtime on every run.
        lastNotSaw: ["Copilot Managed Runtime"],
        msCallCounts: { "^app init": 1 },
        gcmLauncher: "gcm launcher",
        globalUnchanged: true,
        // The Git Credential Manager part shows no home folder and no helper value (setup makes one from the launcher's path); the
        // closing message no Git host address, no home folder, and no id but the published app's own link.
        gcmStep: true,
        noPrivateText: true,
      },
    ],
  },
  "gcm-wont-run": gcmCheckStop(
    "A Git Credential Manager on PATH without execute permission (gcm wont-run): setup stops before the setup tool with the won't-start stop, which sends the Manager to IT, and asks and downloads nothing.",
    GCM_STOP_WONT_START,
    "wont-run",
    { notSaw: ["==== Getting Microsoft's setup tool", GCM_NOT_SET_UP_LINE, GCM_QUESTION, "==== Downloading Git Credential Manager"], setupLacks: GCM_SETUP_NAMES },
  ),
  "gcm-said-missing": gcmStop("The default Mac, where the tool still refuses registration with its not-found sentence (FAKE_MS_FAIL=init-gcm-missing): the stop names Git Credential Manager, not Copilot Managed Runtime, and quotes the tool.", GCM_STOP_MISSING, { env: { FAKE_MS_FAIL: "init-gcm-missing" } }, [SAID_GCM_MISSING]),
  "gcm-said-start": gcmStop("The default Mac, where the tool still refuses registration with its could-not-be-started sentence (FAKE_MS_FAIL=init-gcm-start): the stop names Git Credential Manager, not Copilot Managed Runtime, and quotes the tool.", GCM_STOP_WONT_START, { env: { FAKE_MS_FAIL: "init-gcm-start" } }, [SAID_GCM_START]),
  "gcm-fetch-missing": gcmFails("file-missing", "The listed archive isn't in the download folder", GCM_STOP_DOWNLOAD),
  "gcm-fetch-mismatch": gcmFails("wrong-hash", "The archive's hash isn't the listed one", GCM_STOP_MISMATCH),
  "gcm-fetch-no-chip-line": gcmBadPin("no-chip-line", "A downloads list with no Git Credential Manager line for this chip"),
  "gcm-fetch-short-hash": gcmBadPin("short-hash", "A downloads list whose Git Credential Manager hash has 63 characters"),
  "gcm-fetch-bad-archive": gcmFails("bad-archive", "A file that isn't a .tar.gz, listed with its real hash: it passes the hash check and fails at the unpack", GCM_STOP_UNPACK),
  "gcm-fetch-not-a-program": gcmFails("not-a-program", "An archive whose program isn't a program", GCM_STOP_WONT_RUN),
  "gcm-fetch-other-version": gcmFails("other-version", "An archive whose program reports another version", GCM_STOP_WONT_RUN),
  "gcm-own-broken": gcmReplace("own-gcm-broken", "Setup's own copy in the setup folder won't start"),
  "gcm-own-outdated": gcmReplace("own-gcm-outdated", "Setup's own copy in the setup folder reports another version than the pin"),
};
// Recorded red first (#375, CI run on the red commit): gcm-none, gcm-none-tool-fails and gcm-own-* with the missing stop, gcm-declined and
// the after-question fetch failures never showing the question, no-chip-line and short-hash never showing the announced line. Green since.
// The seven gcm-fetch-* scenarios were recorded red again (#376, CI run on its red commit) when each began to expect its own stop: the
// Mac missing stop was the symptom. Green since.
Object.assign(SCENARIOS, GCM_SCENARIOS);

// ---- A data policy that leaves one action out of a connector (spec #317): the stand-in setup tool drops it and says "Skipped" ----
// The Windows twins are scenarios.ps1's Add-ConnectorActionScenario block (<name>-ps and <name>-node). FAKE_MS_SKIP (fake-ms/bin/ms.mjs)
// does what a data policy does: an add for office365 leaves the listed method out of the connector's client file, prints the "Skipped"
// line and exits 0. pristine: the stand-in can put a trimmed file back, for the #334 update scenarios.
// connector-action-skipped is green since #336 (setup says which action is blocked, in the Terminal and in the closing message); the others stay green.
const SKIPPED_LINE = words("Skipped 1 of");
const BLOCKS_OUTLOOK_SEND = words("Your organization's data policy blocks Send an email (V2) on Office 365 Outlook, so sending email won't work.");
const ASK_IT_ALLOW = words("Ask your IT admin to allow it, then update Mordecai.");
// A run that blocks nothing says nothing of a data policy (#336).
const NO_DATA_POLICY_WORDS = ["data policy blocks"];

export const CONNECTOR_ACTION_SCENARIOS = {
  "connector-action-skipped": {
    description: "A first install where the data policy leaves Send an email (V2) out of the Office 365 Outlook code (FAKE_MS_SKIP=office365:SendEmailV2): setup finishes and publishes, the Terminal shows the tool's Skipped line and then the warning before the Building step line, and the Terminal and the last message name the blocked action, the connector, the feature and whose move it is, in the closing message's place (before the link line).",
    expect: "green",
    pristine: true,
    phases: [{
      entry: "package", env: { FAKE_MS_SKIP: "office365:SendEmailV2" }, notSaw: ["Setup stopped"], msCallCounts: { "^app deploy$": 1 },
      sawInWindow: [`${SKIPPED_LINE}[\\s\\S]*${BLOCKS_OUTLOOK_SEND}[\\s\\S]*${ASK_IT_ALLOW}[\\s\\S]*==== Building the app`], lastSaw: [BLOCKS_OUTLOOK_SEND, ASK_IT_ALLOW, `${BLOCKS_OUTLOOK_SEND}[\\s\\S]*${ASK_IT_ALLOW}[\\s\\S]*Its link is copied`], check: "fresh",
    }],
  },
  "connector-action-unused-skipped": {
    description: "A first install where the data policy leaves out an action Mordecai does not call (FAKE_MS_SKIP=office365:SharedMailboxSendEmailV2): the Terminal shows the tool's Skipped line and nothing about a data policy; setup finishes as it always did.",
    expect: "green",
    pristine: true,
    phases: [{ entry: "package", env: { FAKE_MS_SKIP: "office365:SharedMailboxSendEmailV2" }, notSaw: ["Setup stopped", "data policy blocks"], sawInWindow: [SKIPPED_LINE], lastNotSaw: ["data policy blocks"], check: "fresh" }],
  },
};

// An update connects a connector once more when a data policy left an action out of it (#334). Phase one is a first install with the action
// dropped (one add for office365, no second connection); phase two is the update (update-connect: the check that lets a data source be added).
// The calls are counted per connector (msCallCounts), and the files are read back (fileCounts: the method, one registration reference) or held
// byte for byte (keeps). The Windows twins are scenarios.ps1's <name>-ps and <name>-node.
const ADD_OFFICE365 = "^app add data-source --connector shared_office365 ";
const OUTLOOK_FILE = "generated/services/Office365OutlookService.ts";
const SEND_EMAIL_METHOD = "public static async SendEmailV2\\(";
const OFFICE365_REFERENCE = 'apis/shared_office365"';
const CONNECTING_AGAIN = words("Connecting office365 again");
const CONNECT_AGAIN_SENTENCE = words("Setup connects office365 again, in case your IT admin has allowed the blocked action since. If it asks which connection to use, choose the one you chose before.");
const CONNECT_AGAIN_FAILED = words("Setup couldn't connect office365 again, so that part stays as it was.");
const FIRST_SKIPPED = {
  entry: "package", env: { FAKE_MS_SKIP: "office365:SendEmailV2" }, notSaw: ["Setup stopped", "Connecting office365 again"], msCallCounts: { [ADD_OFFICE365]: 1 },
  fileCounts: { [OUTLOOK_FILE]: { [SEND_EMAIL_METHOD]: 0 } }, check: "fresh",
};
const UPDATE_AGAIN = { entry: "package", saw: UPDATE_WORDS, notSaw: [...NO_FIRST_INSTALL_WORDS, "Setup stopped"], check: "update-connect" };
// The warning (#336): in the Terminal and in the closing message while the action is still blocked, in neither once IT has allowed it.
const STILL_BLOCKED_WORDS = { sawInWindow: [BLOCKS_OUTLOOK_SEND, ASK_IT_ALLOW], lastSaw: [BLOCKS_OUTLOOK_SEND, ASK_IT_ALLOW] };
const UPDATE_ALLOWED = { ...UPDATE_AGAIN, notSaw: [...UPDATE_AGAIN.notSaw, ...NO_DATA_POLICY_WORDS], lastNotSaw: NO_DATA_POLICY_WORDS };
Object.assign(CONNECTOR_ACTION_SCENARIOS, {
  "connector-action-allowed-again": {
    description: "A first install where the data policy leaves Send an email (V2) out (FAKE_MS_SKIP), then IT allows it and the update runs (no skip): office365 is connected exactly once more, the step line and the sentence show in the Terminal, setup does not stop, the client file holds SendEmailV2 again, and the registration holds one office365 reference.",
    expect: "green",
    pristine: true,
    phases: [
      FIRST_SKIPPED,
      {
        ...UPDATE_ALLOWED, sawInWindow: [CONNECTING_AGAIN, CONNECT_AGAIN_SENTENCE], msCallCounts: { [ADD_OFFICE365]: 1 },
        fileCounts: { [OUTLOOK_FILE]: { [SEND_EMAIL_METHOD]: 1 }, "ms.config.json": { [OFFICE365_REFERENCE]: 1 } },
      },
    ],
  },
  "connector-action-still-blocked": {
    description: "The same first install, then an update where the action is still blocked (FAKE_MS_SKIP still on): one second connection of office365, no loop, no stop, and the client file is still without the method.",
    expect: "green",
    pristine: true,
    phases: [
      FIRST_SKIPPED,
      {
        ...UPDATE_AGAIN, env: { FAKE_MS_SKIP: "office365:SendEmailV2" }, sawInWindow: [CONNECTING_AGAIN, CONNECT_AGAIN_SENTENCE, ...STILL_BLOCKED_WORDS.sawInWindow], lastSaw: STILL_BLOCKED_WORDS.lastSaw, msCallCounts: { [ADD_OFFICE365]: 1 },
        fileCounts: { [OUTLOOK_FILE]: { [SEND_EMAIL_METHOD]: 0 }, "ms.config.json": { [OFFICE365_REFERENCE]: 1 } },
      },
    ],
  },
  "connector-action-resume": {
    description: "A first install with the action dropped that stops at the build (FAKE_NPM_FAIL=build), then runs again as a first install: no second connection (no add of office365 at all) and none of the connect-again words, as the policy has not changed since the run before.",
    expect: "green",
    pristine: true,
    phases: [
      { entry: "package", env: { FAKE_MS_SKIP: "office365:SendEmailV2", FAKE_NPM_FAIL: "build" }, expectStop: "The app didn't build\\.", msCallCounts: { [ADD_OFFICE365]: 1 } },
      {
        entry: "package", saw: ["Who else should be able to open it"], notSaw: ["Setup stopped", "Connecting office365 again", "connects office365 again", "connect office365 again", "Everyone who uses it gets this version"],
        msCallCounts: { [ADD_OFFICE365]: 0 }, ...STILL_BLOCKED_WORDS, check: "resume",
      },
    ],
  },
  "connector-action-reconnect-failed": {
    description: "An update where the second connection fails late (FAKE_MS_FAIL=data-source-late:office365: a half-written client file and registration, then the failure): the update finishes, says the tool could not connect office365 again, and the client file and ms.config.json equal their state before the update, byte for byte.",
    expect: "green",
    pristine: true,
    phases: [
      FIRST_SKIPPED,
      {
        ...UPDATE_AGAIN, env: { FAKE_MS_FAIL: "data-source-late:office365" }, sawInWindow: [CONNECTING_AGAIN, CONNECT_AGAIN_SENTENCE, CONNECT_AGAIN_FAILED], msCallCounts: { [ADD_OFFICE365]: 1 },
        keeps: [OUTLOOK_FILE, "ms.config.json"],
      },
    ],
  },
  "connector-action-reconnect-keeps-added": {
    description: "The same first install, then an update that turns Ask Gestalt on (MORDECAI_GESTALT=1) and whose second connection of office365 fails late (FAKE_MS_FAIL=data-source-late:office365): the rollback puts back what the second connection changed, not the connector the update had just added, so ms.config.json still holds one Copilot Studio reference.",
    expect: "green",
    pristine: true,
    phases: [
      FIRST_SKIPPED,
      {
        ...UPDATE_AGAIN, env: { MORDECAI_GESTALT: "1", FAKE_MS_FAIL: "data-source-late:office365" }, sawInWindow: [CONNECTING_AGAIN, CONNECT_AGAIN_SENTENCE, CONNECT_AGAIN_FAILED], gestalt: "added",
        msCallCounts: { [ADD_OFFICE365]: 1, "^app add data-source --connector shared_microsoftcopilotstudio ": 1 },
        fileCounts: { "ms.config.json": { 'apis/shared_microsoftcopilotstudio"': 1 } },
      },
    ],
  },
});
Object.assign(SCENARIOS, CONNECTOR_ACTION_SCENARIOS);
// The plain install, its updates and the Gestalt scenario never show the warning (#336).
for (const name of ["fresh", "update", "update-icon-older", "gestalt-added"]) {
  for (const phase of SCENARIOS[name].phases) phase.notSaw = [...(phase.notSaw ?? []), ...NO_DATA_POLICY_WORDS];
}

// ---- The Git step (spec #361): Apple's Git that won't run, and Apple's request to install the command line tools ----
// Recorded red by #362 on the code before the fix: setup threw away what Git and Apple said, asked Apple anyway, and showed "A window to
// install them should be open now" (exit 0) even when Git refused over Xcode's licence and when Apple's request failed. The fix (#363)
// keeps what they said and stops with it, so each is green. tools-install-window is the working path: today's two sentences and the one
// the fix adds, exit 0, one request.
const TOOLS_DIALOG_TODAY = "^Your Mac needs Apple's command line tools";
const FALSE_WINDOW_DIALOG = "A window to install them should be open now";
const LICENCE_STOP = "Git won't run because Xcode's licence on this computer hasn't been accepted\\. Accepting it needs an administrator: if you are one, open Xcode once and click Agree; if not, ask your IT admin to accept it\\. Then double-click Install-Mordecai again\\. Git said: ";
const APPLE_STOP = "Git doesn't run on this computer, and Apple's tool for installing its command line tools said it couldn't\\. Ask your IT admin to install or repair Apple's command line tools \\(they include Git\\), then double-click Install-Mordecai again\\. Apple said: ";
const APPLE_REFUSAL = 'xcode-select: error: command line tools are already installed, use "Software Update" to install updates';
const APPLE_REFUSAL_HOME = "xcode-select: error: invalid developer directory '~/Applications/Xcode.app/Contents/Developer' (stand-in)";
const LICENCE_HOME_LINE = "You have not agreed to the Xcode license agreements. They are in ~/Applications/Xcode.app/Contents/Resources/English.lproj/License.rtf (stand-in)";
// The sandbox's home folder is <root>/<scenario>-<n>/home (newSandbox): a run that names the scenario shows it in a path with this tail.
const sandboxHome = (scenario) => `${escapeWords(scenario)}-\\d+/home`;
const gitStop = (scenario, git, xcodeSelect, stop, calls, more = {}) => ({
  entry: "package",
  git,
  xcodeSelect,
  expectStop: stop,
  lastSaw: [stop],
  notSaw: [FALSE_WINDOW_DIALOG, ...(more.home ? [sandboxHome(scenario)] : [])],
  noPrivateText: true,
  xcodeInstallCalls: calls,
  noMsCalls: ["app init", "app add data-source", "app deploy"],
});
const toolsStop = (description, phase) => ({ description, expect: "green", phases: [phase] });

export const TOOLS_SCENARIOS = {
  "git-licence-window": toolsStop(
    "Git refuses because Xcode's licence was never accepted (git licence: exit 69) and Apple's request would open a window (opens-window): setup stops with the licence words and Git's line, and never asks Apple (xcodeInstallCalls 0).",
    gitStop("git-licence-window", "licence", "opens-window", `${LICENCE_STOP}${escapeWords(APPLE_LICENCE)}`, 0),
  ),
  "git-licence-no-window": toolsStop(
    "Git refuses with Apple's second licence text (licence-admin: accepting needs an administrator) and Apple's request would refuse (refuses): the same stop with that Git line, and no request.",
    gitStop("git-licence-no-window", "licence-admin", "refuses", `${LICENCE_STOP}${escapeWords(APPLE_LICENCE_ADMIN)}`, 0),
  ),
  "git-licence-home": toolsStop(
    "Git's licence line holds the home folder (licence-home): the stop quotes it with ~ and neither the stop nor the Terminal shows the home folder; no request.",
    gitStop("git-licence-home", "licence-home", "opens-window", `${LICENCE_STOP}${escapeWords(LICENCE_HOME_LINE)}`, 0, { home: true }),
  ),
  "tools-refused": toolsStop(
    "Git says no developer tools are installed (no-tools) and Apple's request is refused as already installed (refuses): setup stops with Apple's sentence and Apple's line, one request.",
    gitStop("tools-refused", "no-tools", "refuses", `${APPLE_STOP}${escapeWords(APPLE_REFUSAL)}`, 1),
  ),
  "tools-refused-home": toolsStop(
    "No developer tools (no-tools) and Apple's refusal holds the home folder (refuses-home): the stop quotes it with ~ and neither the stop nor the Terminal shows the home folder.",
    gitStop("tools-refused-home", "no-tools", "refuses-home", `${APPLE_STOP}${escapeWords(APPLE_REFUSAL_HOME)}`, 1, { home: true }),
  ),
  "tools-install-window": {
    description: "No developer tools (no-tools) and Apple's request opens its window (opens-window), the working path: the dialog says a window is open, click Install, double-click Install-Mordecai again, and (added by the fix) to ask the IT admin if Apple's window says it can't install them; exit 0, no stop, one request. ",
    expect: "green",
    phases: [
      {
        entry: "package",
        git: "no-tools",
        xcodeSelect: "opens-window",
        // The working path's dialog ends the run at a pause, so the run counts as the stop it is.
        expectStop: TOOLS_DIALOG_TODAY,
        lastSaw: [
          "A window to install them should be open now; click Install there\\.",
          "When it finishes, double-click Install-Mordecai again\\.",
          "If Apple's window says it can't install them, close it and ask your IT admin to install them\\.",
        ],
        lastNotSaw: ["Setup stopped"],
        xcodeInstallCalls: 1,
        noMsCalls: ["app init", "app add data-source", "app deploy"],
      },
    ],
  },
};
Object.assign(SCENARIOS, TOOLS_SCENARIOS);

// ---- The Node.js step on a Mac with no Node.js and no administrator (spec #361, ticket #364) ----
// Recorded red first (#364) on the code whose Node.js step showed a dialog with one Open download page button and ended with exit code 0:
// it never offered Node.js for this Mac alone. Each is green since #367, with the words below, which are the spec's, written out here: the
// harness never imports the installer. Every phase sets both levers (MORDECAI_DOWNLOADS the sandbox's list, so the announced line leads the
// question; MORDECAI_DOWNLOAD_DIR its download folder).
const ANNOUNCED = words("Setup is using the downloads list named by MORDECAI_DOWNLOADS, not its own.");
// The announced line exactly once in the Terminal (the downloads-list reader says it once per run, whichever fetch reads first).
const ANNOUNCED_ONCE = `^(?![\\s\\S]*${ANNOUNCED}[\\s\\S]*${ANNOUNCED})[\\s\\S]*${ANNOUNCED}`;
const NODE_QUESTION = "^(Setup is using the downloads list named by MORDECAI_DOWNLOADS, not its own\\.\\s+)?Mordecai needs Node\\.js";
// The question as the stand-in flattens it for the run's last message (lines joined by " | "), with or without the announced line leading it.
const NODE_QUESTION_SHOWN = "(^|\\| )Mordecai needs Node\\.js, version 24 or newer\\. \\| (This computer has|Setup can download Node\\.js)";
const NODE_CHOICE = "Download Node\\.js for Mordecai only";
const NODE_VERSION = "\\d+\\.\\d+\\.\\d+";
const NODE_DOWNLOADING = `==== Downloading Node\\.js ${NODE_VERSION} from nodejs\\.org`;
const NODE_READY = `Node\\.js ${NODE_VERSION} is ready in the setup folder\\. Setup uses it for Mordecai only\\.`;
const NODE_USING = `Using Node\\.js ${NODE_VERSION} from the setup folder, where setup put it earlier\\.`;
const NODE_OLDER = words("This computer has Node.js 22, and Mordecai needs 24 or newer.");
const IT_NODE = "ask your IT admin to install Node.js 24 or newer (an LTS version) on this computer.";
const NODE_LINE_UNKNOWN_CHIP = "Setup couldn't tell which Node.js build fits this computer, so it can't offer to download Node.js.";
const NODE_LINE_BAD_LIST = "Setup couldn't check which Node.js build to download (its list of downloads is missing or damaged), so it can't offer to download Node.js.";
const NODE_LINE_SHARED = `If the download page's installer asks for an administrator's name and password and you don't have them, ${IT_NODE}`;
// Today's dialog, word for word (what the fix still shows when the chip or the pin can't be read), as the stand-in flattens it.
const NODE_TODAY_RULE = "^Mordecai needs Node\\.js, version 24 or newer\\.\\n\\nClick Open download page";
const NODE_TODAY = "^Mordecai needs Node\\.js, version 24 or newer\\. \\| Click Open download page, download the LTS version for Mac and install it\\. Then double-click Install-Mordecai again\\.$";
const NODE_STOPS = {};
NODE_STOPS.download = "Couldn't download Node.js from nodejs.org. Check your internet connection and double-click Install-Mordecai again. If it stops here again, ask your IT admin whether nodejs.org is blocked, or ask them to install Node.js 24 or newer (an LTS version) on this computer.";
NODE_STOPS.mismatch = `The Node.js download didn't match the checksum nodejs.org published, so setup deleted it without running it. Double-click Install-Mordecai again to download it once more. If it stops here again, something on your network changes downloads: ${IT_NODE}`;
NODE_STOPS.unpack = `Couldn't unpack Node.js into the setup folder. Close any other window that uses Mordecai setup, then double-click Install-Mordecai again. If it stops here again, ${IT_NODE}`;
NODE_STOPS.wontRun = "Node.js was downloaded, but this Mac wouldn't run it from your home folder. Installing Node.js for everyone on this computer needs an administrator: ask your IT admin to install Node.js 24 or newer (an LTS version), then double-click Install-Mordecai again.";
// The names setup keeps in its folder for Node.js: the mark (written before anything is fetched), the program, the unpack folder, the file.
const NODE_NAMES = ["node", "node-version", "node-unpack", "node-download.tar.gz"];
const NODE_FINISHED = { setupHas: ["node/bin/node", "node-version"], setupLacks: ["node-unpack", "node-download.tar.gz"] };
const NODE_LEFT_NOTHING = { setupLacks: NODE_NAMES };
const nodePhase = (more) => ({ entry: "package", noNode: true, chip: "arm64", noHomePathInNodeStep: true, ...more });
const nodeScenario = (description, phases) => ({ description, expect: "green", phases });
// A phase that must stop with a Node.js stop: the stop's words (exact, in the Terminal and in the dialog, which has no generic tail), the mark
// and nothing else of the download left, no home folder and no private text, nothing registered or published.
const nodeStop = (variant, stop, more = {}) => nodePhase({
  nodeDownload: variant,
  expectStop: words(stop),
  lastSaw: [words(stop)],
  stopDialog: [`^Setup stopped\\.\\n\\n${escapeWords(stop)}\\n\\nThe Terminal window shows the details\\.$`],
  setupHas: ["node-version"],
  setupLacks: ["node", "node-unpack", "node-download.tar.gz"],
  noPrivateText: true,
  noMsCalls: ["app init", "app add data-source", "app deploy"],
  ...more,
});
// The question is shown, today's dialog stays (the chip or the pin can't be read), and nothing is downloaded or written in the setup folder.
const nodeToday = (terminalLine, more) => nodePhase({
  dialogs: [{ match: NODE_TODAY_RULE, click: "Cancel", symptom: true }],
  expectStop: NODE_TODAY,
  sawInWindow: [`${words(terminalLine)}[\\s\\S]*${words(NODE_LINE_SHARED)}`],
  notSaw: [NODE_CHOICE],
  opened: [],
  ...NODE_LEFT_NOTHING,
  ...more,
});
const FALLBACK = { saw: [ANNOUNCED, "Mordecai needs Node\\.js, version 24 or newer\\.", NODE_CHOICE, NODE_DOWNLOADING, NODE_READY], ownNode: true, opened: [], globalUnchanged: true, ...NODE_FINISHED, check: "fresh" };
const UPDATE_PHASE = { saw: UPDATE_WORDS, notSaw: [...NO_FIRST_INSTALL_WORDS, ...NO_WEEKLY_QUESTION], msCallCounts: { "^app deploy$": 1 }, check: "update" };

export const NODE_SCENARIOS = {
  "node-fallback": nodeScenario(
    "A Mac with no Node.js, Apple silicon, no administrator (sudo and the administrator box refused): the Manager chooses Download Node.js for Mordecai only, MORDECAI_DOWNLOADS is set (the announced line shows), setup's own Node.js reports the listed version and runs the setup tool, nothing is opened, nothing is written to a shell profile.",
    [nodePhase(FALLBACK)],
  ),
  "node-fallback-x64": nodeScenario(
    "node-fallback on the Intel chip (chip x64): only the x64 file is in the download folder, so fetching it is what finishes the run.",
    [nodePhase({ ...FALLBACK, chip: "x64" })],
  ),
  "node-fallback-older-node": nodeScenario(
    "node-fallback where a Node.js 22 is on PATH (node v22): the cause line names Node.js 22, and the PATH one is left as it was.",
    [{ ...nodePhase({ ...FALLBACK, saw: [...FALLBACK.saw, NODE_OLDER] }), noNode: false, node: "v22" }],
  ),
  "node-chip-unknown": nodeScenario(
    "A Mac whose chip can't be told (chip unknown: sysctl and uname answer nothing useful): the Terminal says setup can't tell which build fits and the shared line, then today's dialog word for word; nothing is downloaded and nothing is in the setup folder.",
    [nodeToday(NODE_LINE_UNKNOWN_CHIP, { chip: "unknown" })],
  ),
  "node-pin-missing-line": nodeScenario(
    "A downloads list with no Node.js line for this chip (nodeDownload no-chip-line): the Terminal says the list is missing or damaged and the shared line, then today's dialog; nothing is downloaded.",
    [nodeToday(NODE_LINE_BAD_LIST, { nodeDownload: "no-chip-line" })],
  ),
  "node-pin-short-hash": nodeScenario(
    "A downloads list whose Node.js hash has 63 characters (nodeDownload short-hash): the same Terminal line and today's dialog; nothing is downloaded.",
    [nodeToday(NODE_LINE_BAD_LIST, { nodeDownload: "short-hash" })],
  ),
  "node-cancel": nodeScenario(
    "The Manager cancels the question: today's quiet exit, nothing opened, nothing downloaded or written in the setup folder. The question offers the download choice beside it.",
    [nodePhase({
      dialogs: [{ match: NODE_QUESTION, click: "Cancel", symptom: true }],
      expectStop: NODE_QUESTION_SHOWN,
      saw: [NODE_CHOICE],
      opened: [],
      ...NODE_LEFT_NOTHING,
    })],
  ),
  "node-open-page": nodeScenario(
    "The Manager chooses the download page: today's action (the page is opened, nothing else) and exit, nothing downloaded or written in the setup folder. The question offers the download choice beside it.",
    [nodePhase({
      dialogs: [{ match: NODE_QUESTION, choose: "Open the download page", click: "OK", symptom: true }],
      expectStop: NODE_QUESTION_SHOWN,
      saw: [NODE_CHOICE],
      opened: ["https://nodejs.org/en/download"],
      ...NODE_LEFT_NOTHING,
    })],
  ),
  "node-update-icon": nodeScenario(
    "node-fallback, then the Update Mordecai icon with no downloads list and no download folder set: no question, no download, the Using Node.js line (setup's own Node.js, found in the setup folder) and the announced line absent, and a finished update.",
    [
      nodePhase(FALLBACK),
      nodePhase({
        entry: "update-icon",
        env: { MORDECAI_DOWNLOADS: null, MORDECAI_DOWNLOAD_DIR: null },
        ...UPDATE_PHASE,
        saw: [...UPDATE_WORDS, NODE_USING],
        notSaw: [...UPDATE_PHASE.notSaw, ANNOUNCED, "Mordecai needs Node", "==== Downloading Node"],
        ownNode: true,
      }),
    ],
  ),
  "node-stale-own": nodeScenario(
    "The setup folder already holds a Node.js that reports v22 (stale-own-node): it is not used, the download replaces it, and the setup folder's node then reports the listed version.",
    [nodePhase({ ...FALLBACK, before: "stale-own-node", setupNode: "listed" })],
  ),
  "node-stop-download": nodeScenario(
    "The download is missing from the folder (nodeDownload file-missing): the download stop in its exact words, only the mark left in the setup folder.",
    [nodeStop("file-missing", NODE_STOPS.download)],
  ),
  "node-stop-mismatch": nodeScenario(
    "The download's checksum isn't the listed one (nodeDownload wrong-hash): the mismatch stop, the file deleted, nothing unpacked.",
    [nodeStop("wrong-hash", NODE_STOPS.mismatch)],
  ),
  "node-stop-unpack": nodeScenario(
    "The file matches its checksum but isn't a tarball (nodeDownload bad-archive): the unpack stop, nothing left but the mark.",
    [nodeStop("bad-archive", NODE_STOPS.unpack)],
  ),
  "node-stop-wont-run": nodeScenario(
    "The unpacked node has no execute right (nodeDownload not-a-program): the won't-run stop, nothing left but the mark.",
    [nodeStop("not-a-program", NODE_STOPS.wontRun)],
  ),
  "node-stop-other-version": nodeScenario(
    "The unpacked node reports another version (nodeDownload other-version): the same won't-run stop, nothing left but the mark.",
    [nodeStop("other-version", NODE_STOPS.wontRun)],
  ),
  "node-uninstall": nodeScenario(
    "node-fallback, then the Uninstall Mordecai icon: the setup folder (with its Node.js) and the app folder are gone, and files that are not Mordecai's stay.",
    [nodePhase(FALLBACK), nodePhase({ entry: "uninstall", before: "weekly-check", check: "uninstalled" })],
  ),
  "node-both-fallbacks": nodeScenario(
    "A Mac with neither Node.js nor Git Credential Manager (gcm none, noNode) takes both fallbacks in one run: the Manager chooses Download Node.js for Mordecai only, then Download for Git Credential Manager; both downloads finish, Git Credential Manager is fetched and run by setup's own Node.js, and the announced line shows once in the Terminal.",
    [nodePhase({
      ...GCM_DOWNLOADED,
      saw: [...FALLBACK.saw, ...GCM_DOWNLOADED.saw],
      sawInWindow: [...GCM_DOWNLOADED.sawInWindow, `${NODE_DOWNLOADING}[\\s\\S]*${NODE_READY}[\\s\\S]*${GCM_DOWNLOADING}`, ANNOUNCED_ONCE],
      ownNode: true,
      opened: [],
      noHomePathInNodeStep: true,
      setupHas: [...NODE_FINISHED.setupHas, ...GCM_FINISHED.setupHas],
      setupLacks: [...NODE_FINISHED.setupLacks, ...GCM_FINISHED.setupLacks],
    })],
  ),
  "node-stop-uninstall": nodeScenario(
    "A checksum-mismatch stop, then INSTALL.md's no-icon Mac line through the line entry, kind uninstall (no Uninstall icon exists after a stop): the setup folder the mark made is gone.",
    [nodeStop("wrong-hash", NODE_STOPS.mismatch), nodePhase({ entry: "line", kind: "uninstall", check: "uninstalled" })],
  ),
};
Object.assign(SCENARIOS, NODE_SCENARIOS);

// ---- A network that checks secure connections (#339) ----
// The Windows harness's certificate scenarios (scenarios.ps1, Add-RouteScenario $Cert), on the Mac: the same names and phases, with
// "Terminal window" where the Mac differs. The stand-in npm fails every install with npm 11's certificate failure (FAKE_NPM_FAIL=cert)
// until Node.js trusts the computer's certificates (the trust option in NODE_OPTIONS), or even then (cert-always). Setup tries once more
// with that option, keeps it for the rest of the run, and changes nothing outside the run. Each runs with npm's logs in the sandbox
// (npmLogs) and npm's normal cache. The words as the spec says them, any run of white space between words in the Terminal.
const wordsPattern = (text) => escapeWords(text).replace(/ /g, "\\s+");
const CERT_RETRY_TEXT =
  "The network showed a certificate that Node.js doesn't trust. Company networks that check secure connections do this. Setup tries once more, and for the rest of this run it trusts the certificates this computer already trusts, as your browser does.";
const CERT_NPM_TEXT =
  "Node.js doesn't trust the certificate the network showed, even with the certificates this computer trusts. On a company network, this is for your IT admin: show them the line below. They can give Node.js your company's root certificate (the NODE_EXTRA_CA_CERTS setting). On any other network, stop: don't set up Mordecai over it.";
const CERT_TOOL_TEXT = `Couldn't download Microsoft's setup tool (@microsoft/cmr-cli@1.1.0). ${CERT_NPM_TEXT}`;
const CERT_SAID_TEXT = "npm said: self-signed certificate in certificate chain (SELF_SIGNED_CERT_IN_CHAIN)";
const CERT_RETRY_LINE = wordsPattern(CERT_RETRY_TEXT);
const CERT_TOOL_STOP = wordsPattern(CERT_TOOL_TEXT);
// The whole stop dialog, exactly: the stop's words, a blank line, npm's line, and the dialog's own closing paragraph after it.
const CERT_TOOL_DIALOG = { stopDialog: [`^Setup stopped\\.\\n\\n${escapeWords(CERT_TOOL_TEXT)}\\n\\n${escapeWords(CERT_SAID_TEXT)}\\n\\nThe Terminal window shows the details\\.`] };
const NPM_NETWORK_WORDS = "Check your internet connection, or ask your IT admin whether a proxy is in the way\\.";
// The retry line, then the second install npm finished.
const CERT_RETRIED = `${CERT_RETRY_LINE}[\\s\\S]*added \\d+ packages?`;

// Microsoft's setup tool on such a network (#342), with the pinned tool's own sentences: the leads its stops give, and what it said.
const TOOL_CERT_LEAD =
  "Microsoft's setup tool doesn't trust the certificate the network showed, even with the certificates this computer trusts. On a company network, this is for your IT admin: show them the line below. They can give Node.js your company's root certificate (the NODE_EXTRA_CA_CERTS setting). On any other network, stop: don't set up Mordecai over it.";
const TOOL_OFFLINE_LEAD =
  "This computer couldn't reach Microsoft's setup service. Check your internet connection. If it stops here again, this is for your IT admin: a firewall or proxy on your company network may be in the way. Show them the line below.";
const SIGN_IN_AGAIN = wordsPattern("A browser opens again: sign in the same way.");
// The stand-in tool's line when a sign-in works (fake-ms/bin/ms.mjs, auth login). The Mac runs the tool on the Terminal itself (testMsConsole
// holds every sign-in to it) and prints no "(fake ms: window check" line, so this line after the two above is the Mac's form of the Windows
// twin's window check: the retried sign-in ran where the Manager sees it.
const SIGNED_IN = wordsPattern("Signed in as harness@contoso.example");
const SAID_TLS_TRUST = "Microsoft said: TLS certificate trust failed\\. Configure your operating system";
const SAID_TLS_PRESENTED = "Microsoft said: The service presented a TLS certificate that could not be validated\\. Try again later\\.";
const SAID_OFFLINE = "Microsoft said: Network request failed for POST https://api\\.fake-ms\\.invalid/apps\\. DNS lookup failed - unable to resolve hostname\\.";
const MADE_UP_ENV_ID = "11111111-2222-4333-8444-555555555555";
// A phase that types the made-up ID at the environment ID question and shows the setup tool's call carried it (#293).
const TYPED_ENV_ID = {
  dialogs: [{ match: "^Did your IT admin give you an environment ID", fill: MADE_UP_ENV_ID, click: "OK" }],
  msCalls: [`^app init --display-name Mordecai --repo native --environment-id ${MADE_UP_ENV_ID}$`],
};
const ENV_ID_PHASE = {
  dialogs: TYPED_ENV_ID.dialogs,
  msCallCounts: { [`^app init --display-name Mordecai --repo native --environment-id ${MADE_UP_ENV_ID}$`]: 2, "^app add data-source": 0 },
};
// A phase that stops at registration with the setup tool's certificate stop: one retry with the trust option, the whole stop dialog,
// two app init calls and nothing after them. Never the session ID or an operation ID (the "presented" sentence names one in words of its own).
const toolCertStop = (fail, said, more = {}) => ({
  entry: "package", env: { FAKE_MS_FAIL: fail }, expectStop: `Microsoft didn't register the app\\. ${wordsPattern(TOOL_CERT_LEAD)}`,
  stopDialog: [`^Setup stopped\\.\\n\\nMicrosoft didn't register the app\\. ${escapeWords(TOOL_CERT_LEAD)}\\n\\n${said}`],
  lastNotSaw: ["Copilot Managed Runtime", "Session ID: ", "Operation ID"], sawInWindow: [CERT_RETRY_LINE], msCallCounts: { "^app init": 2, "^app add data-source": 0 },
  msTrust: { "^app init": ["plain", "trust"] }, noMsCalls: NOTHING_AFTER_REGISTER, globalUnchanged: true, ...more,
});

export const CERT_SCENARIOS = {
  "cert-tool": {
    description: "A network that checks secure connections (FAKE_NPM_FAIL=cert): the setup tool's npm ci fails on the certificate, setup says it tries once more with the certificates this computer trusts, and from then on every npm and ms call carries the trust option; it publishes, and no setting outside the run changed.",
    expect: "green",
    phases: [
      {
        entry: "package", env: { FAKE_NPM_FAIL: "cert" }, npmLogs: "sandbox", npmInstalls: ["plain", "trust", "trust"], trustStays: true, globalUnchanged: true,
        sawInWindow: [CERT_RETRIED], notSaw: [NPM_NETWORK_WORDS], check: "fresh",
      },
    ],
  },
  "cert-every-run": {
    description: "The trust option lasts one run: a first install on such a network retries the setup tool's install; the update after it starts without the option again, retries the app's install with it, and publishes. No setting outside either run changed.",
    expect: "green",
    phases: [
      { entry: "package", env: { FAKE_NPM_FAIL: "cert" }, npmLogs: "sandbox", npmInstalls: ["plain", "trust", "trust"], trustStays: true, globalUnchanged: true, sawInWindow: [CERT_RETRIED], check: "fresh" },
      { entry: "package", env: { FAKE_NPM_FAIL: "cert" }, npmLogs: "sandbox", npmInstalls: ["plain", "trust"], trustStays: true, globalUnchanged: true, sawInWindow: [CERT_RETRIED], check: "update" },
    ],
  },
  "cert-always": {
    description: "A certificate this computer doesn't trust either (cert-always), with a made-up company package source as npm's registry: one retry, then the certificate stop with npm's line, never the package source's words, and no call to the setup tool.",
    expect: "green",
    phases: [
      {
        entry: "package", env: { FAKE_NPM_FAIL: "cert-always", npm_config_registry: "https://packages.contoso.invalid/npm/" }, npmLogs: "sandbox", expectStop: CERT_TOOL_STOP,
        lastNotSaw: ["didn't have a part", "contoso\\.invalid", "--use-system-ca"], npmInstalls: ["plain", "trust"], sawInWindow: [CERT_RETRY_LINE], noMsCalls: EVERY_MS_VERB, globalUnchanged: true,
        ...CERT_TOOL_DIALOG,
      },
    ],
  },
  "cert-keeps-node-options": {
    description: "The Manager's own NODE_OPTIONS (--max-old-space-size=4096) on such a network: the retry adds the trust option after it, and every later call carries both.",
    expect: "green",
    phases: [
      {
        entry: "package", env: { FAKE_NPM_FAIL: "cert", NODE_OPTIONS: "--max-old-space-size=4096" }, npmLogs: "sandbox", npmInstalls: ["plain", "trust", "trust"], trustStays: true,
        nodeOptionsKept: "--max-old-space-size=4096", sawInWindow: [CERT_RETRIED], check: "fresh",
      },
    ],
  },
  "cert-already-trusted": {
    description: "A Mac whose NODE_OPTIONS already trusts its certificates (--use-system-ca), on a network whose certificate it doesn't trust (cert-always): no retry and no retry line, but the rerun line (#333) and the setup tool's install once more (two installs, both with the option), then the certificate stop with npm's line.",
    expect: "green",
    phases: [
      {
        entry: "package", env: { FAKE_NPM_FAIL: "cert-always", NODE_OPTIONS: "--use-system-ca" }, npmLogs: "sandbox", expectStop: CERT_TOOL_STOP, notSaw: [CERT_RETRY_LINE],
        npmInstalls: ["trust", "trust"], sawInWindow: [`${NPM_RERUN_LINE}[\\s\\S]*Setup stopped:`], noMsCalls: EVERY_MS_VERB, ...CERT_TOOL_DIALOG,
      },
    ],
  },
  "cert-signin": {
    description: "Microsoft's setup tool can't trust the network's certificate at sign-in (FAKE_MS_FAIL=cert-login, the tool's \"TLS certificate trust failed.\"): setup says it tries once more with the certificates this Mac trusts and that a browser opens again, signs in once more with the trust option, keeps it for every later call, and publishes.",
    expect: "green",
    phases: [
      {
        entry: "package", env: { FAKE_MS_FAIL: "cert-login" }, sawInWindow: [`${CERT_RETRY_LINE}[\\s\\S]*${SIGN_IN_AGAIN}[\\s\\S]*${SIGNED_IN}`], notSaw: ["Sign-in didn't finish"],
        msTrust: { "^auth login$": ["plain", "trust"] }, msCallCounts: { "^auth login$": 2 }, trustStays: true, globalUnchanged: true, check: "fresh",
      },
    ],
  },
  "cert-register-always": {
    description: "Registering fails on the certificate even with the computer's certificates (FAKE_MS_FAIL=cert-init-always): one retry, then the stop names certificates and IT, not Copilot Managed Runtime, and keeps what Microsoft said; nothing is connected. The same with an environment ID typed in.",
    expect: "green",
    phases: [toolCertStop("cert-init-always", SAID_TLS_TRUST), toolCertStop("cert-init-always", SAID_TLS_TRUST, ENV_ID_PHASE)],
  },
  "cert-register-presented": {
    description: "Registering fails with the tool's \"The service presented a TLS certificate that could not be validated.\" on both tries (FAKE_MS_FAIL=cert-init-presented): one retry, then the same certificate stop with what Microsoft said.",
    expect: "green",
    phases: [toolCertStop("cert-init-presented", SAID_TLS_PRESENTED)],
  },
  "offline-register": {
    description: "Microsoft's setup tool can't reach the service when registering (FAKE_MS_FAIL=offline-init, \"Network request failed for ... DNS lookup failed\"): no retry, and the stop says to check the connection, then IT, never Copilot Managed Runtime, and keeps what Microsoft said.",
    expect: "green",
    phases: [
      {
        entry: "package", env: { FAKE_MS_FAIL: "offline-init" }, expectStop: `Microsoft didn't register the app\\. ${wordsPattern(TOOL_OFFLINE_LEAD)}`,
        stopDialog: [`^Setup stopped\\.\\n\\nMicrosoft didn't register the app\\. ${escapeWords(TOOL_OFFLINE_LEAD)}\\n\\n${SAID_OFFLINE}`],
        lastNotSaw: ["Copilot Managed Runtime", "Session ID: ", "Operation ID"], notSaw: [CERT_RETRY_LINE], msCallCounts: { "^app init": 1, "^app add data-source": 0 }, noTrust: true, noMsCalls: NOTHING_AFTER_REGISTER,
      },
    ],
  },
  "npm-network-unchanged": {
    description: "A dropped connection while npm installs the app's parts (FAKE_NPM_FAIL=install, ECONNRESET): no retry line, no certificate words, and no call with the trust option.",
    expect: "green",
    phases: [{ entry: "package", env: { FAKE_NPM_FAIL: "install" }, expectStop: "Couldn't download the parts the app is built from\\.", notSaw: [CERT_RETRY_LINE, wordsPattern(CERT_NPM_TEXT), "NODE_EXTRA_CA_CERTS"], noTrust: true }],
  },
};
Object.assign(SCENARIOS, CERT_SCENARIOS);

// ---- A network that needs a proxy: npm on the Mac (#377, #379) ----
// The Windows harness's proxy scenarios (scenarios.ps1, $ProxyNet), on the Mac: every phase reads the Mac's proxy from a settings
// fixture (proxySettings: none by default, manual or script), whose proxy is 127.0.0.1 at the stand-in Git host's port. The stand-in npm
// fails every install the way npm does when it can't connect (FAKE_NPM_FAIL=offline) until the call goes through that proxy with
// loopback left out of it, or always (offline-always). Setup tries once more through the Mac's proxy, exports it in both letter cases for
// the rest of the run, and changes nothing outside the run. npmProxied and proxyStays read the stand-ins' logs.
const PROXY_RETRY_LINE = wordsPattern("Setup couldn't connect directly. This computer is set to use a proxy, as your browser does, so setup tries once more through it, and uses it for the rest of this run.");
const PROXY_TRUST_ADD_ON = wordsPattern("For the rest of this run it also trusts the certificates this computer already trusts, as your browser does.");
const PROXY_RETRIED = `${PROXY_RETRY_LINE}\\s*${PROXY_TRUST_ADD_ON}`;
const TOOL_COULDNT_TEXT = "Couldn't download Microsoft's setup tool (@microsoft/cmr-cli@1.1.0).";
const NPM_PROXY_TEXT =
  "This computer is set to use a proxy, and the connection through it failed. This is for your IT admin: the proxy may ask for a sign-in, which setup can't give, or it may block npm's package source. Show them the lines starting with \"npm error\" in the Terminal window.";
const NPM_SCRIPT_TEXT =
  "This computer finds its proxy through a proxy script, which setup can't read. This is for your IT admin: ask them to put the proxy's address in the HTTPS_PROXY setting for your account. Show them the lines starting with \"npm error\" in the Terminal window.";
const NPM_TODAY_TEXT = "Check your internet connection, or ask your IT admin whether a proxy is in the way. The lines starting with \"npm error\" in the Terminal window say what went wrong.";
// What npm said when it couldn't find its package source (the stand-in's ENOTFOUND), as the Module's last paragraph (#333).
const NPM_SAID_NOT_FOUND = "npm said: getaddrinfo ENOTFOUND <address> (ENOTFOUND)";
// The whole stop dialog after the setup tool's install: its words, npm's own paragraph (#333) when the stop has one, then the dialog's own closing paragraph.
const npmToolStop = (text, said = "") => ({
  expectStop: wordsPattern(`${TOOL_COULDNT_TEXT} ${text}`),
  stopDialog: [`^Setup stopped\\.\\n\\n${escapeWords(`${TOOL_COULDNT_TEXT} ${text}`)}${said ? `\\n\\n${escapeWords(said)}` : ""}\\n\\nThe Terminal window shows the details\\.`],
});
// The setup tool's proxy sentence (#381), the line that tells it to use the run's HTTPS_PROXY, and its line naming a proxy, cleaned.
const TOOL_PROXY_TEXT =
  "This computer is set to use a proxy, and the connection through it failed. This is for your IT admin: the proxy may ask for a sign-in, which setup can't give, or it may block Microsoft's setup service. Show them the line below.";
const TOOL_ENV_LINE = wordsPattern("Microsoft's setup tool doesn't use the proxy in the HTTPS_PROXY setting by itself, so setup tries once more and tells it to, for the rest of this run.");
const SAID_OFFLINE_PROXY = "Microsoft said: Network request failed for POST https://api\\.fake-ms\\.invalid/apps\\. Proxy <address> refused the tunnel - connect ECONNREFUSED <address>\\.";
// A Manager's own NODE_OPTIONS that a shell would run if it ever expanded the retry's answer: Node.js takes it as the process title.
const CANARY_OPTIONS = '--title="$(touch CANARY)"';
// A first install on a network that only works through the Mac's proxy: one failed npm call, the retry line and the trust add-on,
// every later npm and ms call through the proxy in both letter cases with loopback left out, the upload to the loopback stand-in host
// works, one registration and one publish.
const proxyRecovers = (more = {}) => ({
  entry: "package", proxySettings: "manual", env: { FAKE_NPM_FAIL: "offline", ...(more.env ?? {}) }, npmLogs: "sandbox", npmInstalls: ["plain", "trust", "trust"],
  npmProxied: ["direct", "proxy", "proxy"], proxyStays: true, trustStays: true, globalUnchanged: true, sawInWindow: [PROXY_RETRIED], msCallCounts: { "^app init": 1, "^app deploy$": 1 },
  check: "fresh", ...Object.fromEntries(Object.entries(more).filter(([k]) => k !== "env")),
});
// Before #379 the four that the failure reaches were red, each stopping at the setup tool's install with today's words ("Couldn't
// download Microsoft's setup tool (...). Check your internet connection"); proxy-npm-none held today's path.

export const PROXY_SCENARIOS = {
  "proxy-npm": {
    description: "A network that only works through the proxy this Mac is set to use (FAKE_NPM_FAIL=offline, a manual proxy in its settings): the setup tool's npm ci fails once, setup says it tries once more through that proxy and trusts the computer's certificates, and every later npm and ms call goes through it (HTTPS_PROXY, https_proxy, HTTP_PROXY, http_proxy, NO_PROXY and no_proxy with loopback, NODE_USE_ENV_PROXY=1); the upload to the loopback Git host works; one registration, one publish; nothing outside the run changed.",
    expect: "green",
    phases: [proxyRecovers()],
  },
  // The sign-in through the setup Module's runner (#357): with the proxy and the trust option the retry set (HTTPS_PROXY in every spelling,
  // NO_PROXY with loopback, NODE_USE_ENV_PROXY=1, NODE_OPTIONS with the trust option), auth login gets exactly what app init gets.
  "proxy-signin-env": {
    description: "As proxy-npm (the setup tool's npm ci fails once and setup goes on through the proxy this Mac is set to use, trusting the computer's certificates): the sign-in, which runs through the setup Module's runner, reaches the setup tool with the same proxy, NO_PROXY and trust settings as registering.",
    expect: "green",
    phases: [proxyRecovers({ msCallCounts: { "^auth login$": 1, "^app init": 1, "^app deploy$": 1 }, msProxied: { "^auth login$": ["proxy"] }, msTrust: { "^auth login$": ["trust"] }, msSameEnv: { "^auth login$": "^app init" } })],
  },
  "proxy-npm-fails": {
    description: "The proxy this Mac is set to use doesn't get through either (offline-always): one retry through it, then \"Couldn't download Microsoft's setup tool (...).\" and the proxy sentence with npm's package source and the Terminal window, then npm's own paragraph (#333); exactly two npm calls (the retry is the one more run, so no rerun line) and nothing after.",
    expect: "green",
    phases: [
      {
        entry: "package", proxySettings: "manual", env: { FAKE_NPM_FAIL: "offline-always" }, npmLogs: "sandbox", ...npmToolStop(NPM_PROXY_TEXT, NPM_SAID_NOT_FOUND), sawInWindow: [PROXY_RETRIED], notSaw: [NPM_RERUN_LINE],
        npmInstalls: ["plain", "trust"], npmProxied: ["direct", "proxy"], noMsCalls: EVERY_MS_VERB, globalUnchanged: true,
      },
    ],
  },
  "proxy-npm-script": {
    description: "This Mac finds its proxy through a proxy script (ProxyAutoConfigEnable), and npm can't connect directly: no retry line, the rerun line (#333) and two npm calls (the second reads npm's words), then the script sentence with the Terminal window and npm's own paragraph.",
    expect: "green",
    phases: [
      {
        entry: "package", proxySettings: "script", env: { FAKE_NPM_FAIL: "offline-always" }, npmLogs: "sandbox", ...npmToolStop(NPM_SCRIPT_TEXT, NPM_SAID_NOT_FOUND), notSaw: [PROXY_RETRY_LINE],
        sawInWindow: [NPM_RERUN_LINE], npmInstalls: ["plain", "plain"], npmProxied: ["direct", "direct"], noMsCalls: EVERY_MS_VERB, globalUnchanged: true,
      },
    ],
  },
  "proxy-npm-none": {
    description: "No proxy setting at all (the default fixture), and npm can't connect (offline-always): no retry, today's words byte for byte, then npm's own paragraph (#333), and two npm calls (the rerun line, then the second run that reads npm's words).",
    expect: "green",
    phases: [
      {
        entry: "package", env: { FAKE_NPM_FAIL: "offline-always" }, npmLogs: "sandbox", ...npmToolStop(NPM_TODAY_TEXT, NPM_SAID_NOT_FOUND), notSaw: [PROXY_RETRY_LINE, wordsPattern(NPM_PROXY_TEXT), wordsPattern(NPM_SCRIPT_TEXT)],
        sawInWindow: [NPM_RERUN_LINE], npmInstalls: ["plain", "plain"], npmProxied: ["direct", "direct"], noTrust: true, noMsCalls: EVERY_MS_VERB, globalUnchanged: true,
      },
    ],
  },
  "proxy-npm-canary": {
    description: `As proxy-npm, where the Manager's own NODE_OPTIONS holds ${CANARY_OPTIONS}: the retry keeps it word for word beside the trust option, applies its answer with read, case and export only (never eval or source), and no CANARY file exists afterwards.`,
    expect: "green",
    phases: [proxyRecovers({ env: { NODE_OPTIONS: CANARY_OPTIONS }, nodeOptionsKept: CANARY_OPTIONS, noCanary: true })],
  },
  // Microsoft's setup tool on such a network (#381), the Windows harness's twins (scenarios.ps1, $ProxyNet): the stand-in tool fails as the
  // pinned tool does when it can't reach the service until the call runs with NODE_USE_ENV_PROXY=1 and an HTTPS_PROXY (offline-login,
  // offline-init), or always with a line naming a made-up proxy address and user:secret@ (offline-init-always). Before #381 the first
  // three that the failure reaches stopped with the unreachable lead, and proxy-init-fails showed the proxy's address in the dialog.
  "proxy-login": {
    description: "Microsoft's setup tool can't reach the service at sign-in until it goes through the proxy this Mac is set to use (FAKE_MS_FAIL=offline-login, a manual proxy): setup says it tries once more through that proxy, that a browser opens again, signs in once more through it, keeps it for every later call, and publishes; nothing outside the run changed.",
    expect: "green",
    phases: [
      {
        entry: "package", proxySettings: "manual", env: { FAKE_MS_FAIL: "offline-login" }, sawInWindow: [`${PROXY_RETRIED}\\s*${SIGN_IN_AGAIN}[\\s\\S]*${SIGNED_IN}`], notSaw: ["Sign-in didn't finish"],
        msCallCounts: { "^auth login$": 2, "^app deploy$": 1 }, msProxied: { "^auth login$": ["direct", "proxy"] }, proxyStays: true, trustStays: true, globalUnchanged: true, check: "fresh",
      },
    ],
  },
  "proxy-tool-env": {
    description: "The run's own HTTPS_PROXY (127.0.0.1) with no proxy in this Mac's settings, and Microsoft's setup tool can't reach the service while it ignores that setting (offline-init): setup says the tool doesn't use HTTPS_PROXY by itself and tries once more telling it to; registering recovers, and the install publishes.",
    expect: "green",
    phases: [
      {
        entry: "package", runProxy: "own", env: { FAKE_MS_FAIL: "offline-init" }, sawInWindow: [`${TOOL_ENV_LINE}\\s*${PROXY_TRUST_ADD_ON}`], notSaw: [PROXY_RETRY_LINE, "Microsoft didn't register the app"],
        msCallCounts: { "^app init": 2, "^app deploy$": 1 }, msProxied: { "^app init": ["direct", "proxy"] }, proxyStays: true, globalUnchanged: true, check: "fresh",
      },
    ],
  },
  "proxy-tool-env-credential": {
    description: "The run's own HTTPS_PROXY carries a made-up user name and password (before 127.0.0.1), and the setup tool can't reach the service (offline-init): no retry, so setup never makes the tool send a password; the stop names the proxy, and neither the user name nor the password shows in the window, the dialog or any harness log.",
    expect: "green",
    phases: [
      {
        entry: "package", runProxy: "credential", env: { FAKE_MS_FAIL: "offline-init" }, expectStop: `Microsoft didn't register the app\\. ${wordsPattern(TOOL_PROXY_TEXT)}`,
        stopDialog: [`^Setup stopped\\.\\n\\nMicrosoft didn't register the app\\. ${escapeWords(TOOL_PROXY_TEXT)}\\n\\n${SAID_OFFLINE}`],
        lastNotSaw: ["Copilot Managed Runtime", "Session ID: ", "Operation ID"], notSaw: [TOOL_ENV_LINE, PROXY_RETRY_LINE, "secret", "user:"], notLogged: ["secret"],
        msCallCounts: { "^app init": 1, "^app add data-source": 0 }, noTrust: true, noMsCalls: NOTHING_AFTER_REGISTER, globalUnchanged: true,
      },
    ],
  },
  "proxy-init-fails": {
    description: "Registering fails even through the proxy this Mac is set to use (offline-init-always, a manual proxy), with a line that names a made-up proxy address and a user name and password: one retry through the proxy, then \"Microsoft didn't register the app.\" with the proxy sentence and \"Microsoft said:\" with the line cleaned, never the address, the user name or the password; nothing is connected.",
    expect: "green",
    phases: [
      {
        entry: "package", proxySettings: "manual", env: { FAKE_MS_FAIL: "offline-init-always" }, expectStop: `Microsoft didn't register the app\\. ${wordsPattern(TOOL_PROXY_TEXT)}`,
        stopDialog: [`^Setup stopped\\.\\n\\nMicrosoft didn't register the app\\. ${escapeWords(TOOL_PROXY_TEXT)}\\n\\n${SAID_OFFLINE_PROXY}`],
        lastNotSaw: ["Copilot Managed Runtime", "Session ID: ", "Operation ID", "secret", "proxy\\.fake-ms\\.invalid", "10\\.0\\.0\\.5"], sawInWindow: [PROXY_RETRIED],
        msCallCounts: { "^app init": 2, "^app add data-source": 0 }, msProxied: { "^app init": ["direct", "proxy"] }, noMsCalls: NOTHING_AFTER_REGISTER, globalUnchanged: true,
      },
    ],
  },
};

// ---- The Mac Update icon on a network that needs a proxy (#383) ----
// The curl stand-in in proxy-only fails the icon's fetch of the getter as curl does when it can't connect, unless the fetch goes through
// the settings fixture's proxy (127.0.0.1 at the stand-in Git host's port). After a failed fetch the icon asks the app folder's setup Module
// (retry-env curl <code> update-icon), applies its answer with read, case and export, fetches once more with -x, and runs the getter, which
// hands the variables on to the installer, npm, the setup tool and Git. Otherwise the Module's stop for the fetch, or today's words.
const ICON_TODAY = "Couldn't download the Mordecai updater. Check your internet connection and try again.";
const ICON_RETRY_LINE = wordsPattern("The Mac couldn't connect to GitHub directly. This Mac is set to use a proxy, as your browser does, so the update tries once more through it.");
const ICON_PROXY_TEXT =
  "Couldn't download the Mordecai updater. This Mac is set to use a proxy, and the connection through it failed. This is for your IT admin: the proxy may ask for a sign-in, which setup can't give, or it may block GitHub. Show them the curl line above.";
const ICON_SCRIPT_TEXT =
  "Couldn't download the Mordecai updater. This Mac finds its proxy through a proxy script, which setup can't read. This is for your IT admin: ask them to put the proxy's address in the HTTPS_PROXY setting for your account.";
// A line of the Terminal exactly as the icon printed it (the pseudo-terminal ends each line with CR LF).
const iconLine = (text) => `(^|\\n)${escapeWords(text)}\\r?\\n`;
// The icon stopped after its fetch: no dialog, no publish; it printed its message and closed (mac-harness.mjs stopSymptom's words).
const ICON_STOPPED = "the installer ended without finishing";
// curl's own line when it can't connect (mac-standin.mjs CURL_CONNECT_LINE), shown in the Terminal above the stop.
const CURL_FAILED_LINE = "curl: \\(7\\) Failed to connect";
const iconStops = (more) => ({ entry: "update-icon", curlMode: "proxy-only", expectStop: ICON_STOPPED, noMsCalls: EVERY_MS_VERB, globalUnchanged: true, ...more });
// Before #383 update-icon-proxy was red: the icon's one fetch failed and it showed today's words, and no update ran; update-icon-proxy-script
// showed today's words in place of the script paragraph. update-icon-proxy-none and update-icon-old-folder held today's path.
export const ICON_PROXY_SCENARIOS = {
  "update-icon-proxy": {
    description: "fresh with the fake build, then the Update Mordecai icon on a network that only works through the proxy this Mac is set to use (curl proxy-only, a manual proxy in its settings): the icon's fetch fails, it shows the Mac Update icon retry line, fetches once more with -x through that proxy, and the update runs with every npm and ms call through it (both letter cases, loopback left out, NODE_USE_ENV_PROXY=1); one publish, the registered app kept, nothing outside the run changed.",
    expect: "green",
    phases: [
      { entry: "get-mordecai", check: "fresh" },
      {
        entry: "update-icon", proxySettings: "manual", curlMode: "proxy-only", curlProxied: ["direct", "proxy"],
        sawInWindow: [`${CURL_FAILED_LINE}[\\s\\S]*${ICON_RETRY_LINE}`, ICON_CLOSES], saw: UPDATE_WORDS,
        notSaw: [...NO_FIRST_INSTALL_WORDS, ...NO_WEEKLY_QUESTION, wordsPattern(ICON_TODAY)],
        proxyStays: true, globalUnchanged: true,
        keeps: ["ms.config.json", "gestalt.config.json", "generated", ".git"], noMsCalls: ["app init", "app add data-source"], msCallCounts: { "^app deploy$": 1 },
        check: "update",
      },
    ],
  },
  // #391: the same icon behind the same stand-in after a fallback install. The update phase keeps nodePhase's no-Node.js PATH, so the icon's
  // retry call (retry-env curl, run as "$own" "$module" ...) can only run under the setup folder's node/bin/node: with no node on PATH the
  // retry line, the second fetch with -x and the finished update are shown only if the setup folder's Node.js ran it.
  "node-update-icon-proxy": {
    description: "node-fallback, then the Update Mordecai icon on a network that only works through the proxy this Mac is set to use (curl proxy-only, a manual proxy in its settings), with no downloads list and no download folder set and no Node.js on PATH: the icon's fetch fails, its retry call runs under the setup folder's Node.js and shows the retry line, the second fetch carries -x through that proxy, and the update finishes with every npm and ms call through it, one publish, the registered app kept.",
    expect: "green",
    phases: [
      nodePhase(FALLBACK),
      nodePhase({
        entry: "update-icon", proxySettings: "manual", curlMode: "proxy-only", curlProxied: ["direct", "proxy"],
        env: { MORDECAI_DOWNLOADS: null, MORDECAI_DOWNLOAD_DIR: null },
        sawInWindow: [`${CURL_FAILED_LINE}[\\s\\S]*${ICON_RETRY_LINE}`, ICON_CLOSES], saw: [...UPDATE_WORDS, NODE_USING],
        notSaw: [...UPDATE_PHASE.notSaw, ANNOUNCED, "Mordecai needs Node", "==== Downloading Node", wordsPattern(ICON_TODAY)],
        ownNode: true, proxyStays: true, globalUnchanged: true,
        keeps: ["ms.config.json", "gestalt.config.json", "generated", ".git"], noMsCalls: ["app init", "app add data-source"], msCallCounts: { "^app deploy$": 1 },
        check: "update",
      }),
    ],
  },
  "update-icon-proxy-script": {
    description: "fresh, then the Update Mordecai icon where this Mac finds its proxy through a proxy script (curl proxy-only): one fetch, no retry line, and the script paragraph after today's first sentence; no update runs.",
    expect: "green",
    phases: [
      { entry: "get-mordecai", check: "fresh" },
      iconStops({ proxySettings: "script", curlProxied: ["direct"], sawInWindow: [iconLine(ICON_SCRIPT_TEXT)], notSaw: [ICON_RETRY_LINE, wordsPattern(ICON_TODAY)] }),
    ],
  },
  "update-icon-proxy-none": {
    description: "fresh, then the Update Mordecai icon with no proxy setting at all (curl proxy-only): one fetch, no retry, today's message byte for byte; no update runs. It holds today's path.",
    expect: "green",
    phases: [
      { entry: "get-mordecai", check: "fresh" },
      iconStops({ curlProxied: ["direct"], sawInWindow: [iconLine(ICON_TODAY)], notSaw: [ICON_RETRY_LINE, wordsPattern(ICON_PROXY_TEXT), wordsPattern(ICON_SCRIPT_TEXT)] }),
    ],
  },
  "update-icon-old-folder": {
    description: "fresh, then the Update Mordecai icon over an app folder whose setup Module predates the icon's calls (old-module, no curl-stop), on a network that only works through this Mac's proxy: the icon asks it nothing, one fetch, today's message byte for byte. It holds today's path.",
    expect: "green",
    phases: [
      { entry: "get-mordecai", check: "fresh" },
      iconStops({ before: "old-module", proxySettings: "manual", curlProxied: ["direct"], sawInWindow: [iconLine(ICON_TODAY)], notSaw: [ICON_RETRY_LINE, "OLD MODULE ANSWERED", wordsPattern(ICON_PROXY_TEXT)] }),
    ],
  },
};
Object.assign(PROXY_SCENARIOS, ICON_PROXY_SCENARIOS);
Object.assign(SCENARIOS, PROXY_SCENARIOS);

// ---- What npm said (#329, #333) ----
// The Windows harness's npm scenarios (scenarios.ps1, $NpmStops), on the Mac, with "Terminal window" and the Mac's blank-line join. The
// stand-in npm fails the app's install (install:<sample>) or the setup tool's npm ci from its lock (tool:<sample>) with the npm 11 error
// a sample of npm-samples.mjs holds, and writes npm's debug log too (:once fails the first call only; the harness gives each phase its
// own FAKE_NPM_STATE). Each run shows the failed call, the rerun line and the second run, which keeps npm's text for the stop: the
// Module's words, then npm's own paragraph. Each scenario names one step and one cause; the causes are proven in the gate
// (tests/lint/installer-npm.mjs). The company-source ones set npm_config_registry as cert-always does, to a made-up source. The
// application-control stop is Windows-only: a Mac failure with those words falls to its code (a gate fixture), so no Mac scenario.
// #388 turns npm-network and npm-files (the app's step on the public source) into skip scenarios later.
const COMPANY_FEED = "https://packages.contoso.invalid/npm/";
const APP_PARTS = "the parts the app is built from";
const NPM_NOT_THIS = ["Check your internet connection", "ask your IT admin whether a proxy", "[Ff]orc(e|ing)\\b", "[Rr]un setup again"];
const NPM_NO_WEEK = ["[Ww]eek"];
// The whole stop dialog: each paragraph of the Module's stop, a blank line apart, then the dialog's own closing paragraph.
const npmStopDialog = (...paragraphs) => ({ stopDialog: [`^Setup stopped\\.\\n\\n${paragraphs.map(escapeWords).join("\\n\\n")}\\n\\nThe Terminal window shows the details\\.`] });
const NPM_STOPPED_AT_APP = { npmLogs: "sandbox", npmInstalls: ["plain", "plain", "plain"], setupLacks: ["npm-error.txt"], noMsCalls: NOTHING_AFTER_UPLOAD };

export const NPM_SCENARIOS = {
  "npm-held-back": {
    description: "The company package source has no such version yet (install:E404, a made-up company source), at the app's step: today's held-back words word for word, a blank line between paragraphs, then \"npm said: E404\"; the rerun line first, npm's own line in the Terminal window, no npm-error.txt left.",
    expect: "green",
    phases: [
      {
        entry: "package", env: { FAKE_NPM_FAIL: "install:E404", npm_config_registry: COMPANY_FEED }, ...NPM_STOPPED_AT_APP, expectStop: `Couldn't download ${APP_PARTS}\\.`,
        ...npmStopDialog(
          `Couldn't download ${APP_PARTS}. Your organization's package source (packages.contoso.invalid) didn't have a part this version needs. Such sources often hold new versions back for about a week.`,
          'Run the Terminal line in INSTALL.md (The quickest way) again to get the newest Mordecai, or show your IT admin the lines starting with "npm error" in the Terminal window.',
          "npm said: E404",
        ),
        lastNotSaw: NPM_NOT_THIS.slice(0, 2), sawInWindow: [`${NPM_RERUN_LINE}[\\s\\S]*npm\\s+error\\s+code\\s+E404`],
      },
    ],
  },
  "npm-network": {
    description: "The connection drops while npm gets the app's parts (FAKE_NPM_FAIL=install, ECONNRESET, the public source): today's connection words word for word, then \"npm said: read ECONNRESET (ECONNRESET)\"; the rerun line first, no npm-error.txt left.",
    expect: "green",
    phases: [
      {
        entry: "package", env: { FAKE_NPM_FAIL: "install" }, ...NPM_STOPPED_AT_APP, expectStop: `Couldn't download ${APP_PARTS}\\.`,
        ...npmStopDialog(
          `Couldn't download ${APP_PARTS}. Check your internet connection, or ask your IT admin whether a proxy is in the way. The lines starting with "npm error" in the Terminal window say what went wrong.`,
          "npm said: read ECONNRESET (ECONNRESET)",
        ),
        lastNotSaw: NPM_NO_WEEK, sawInWindow: [`${NPM_RERUN_LINE}[\\s\\S]*npm\\s+error\\s+code\\s+ECONNRESET`],
      },
    ],
  },
  "npm-sign-in-tool": {
    description: "The company package source refuses the sign-in at the setup tool's npm ci (tool:E401, a made-up company source): the sign-in sentence (waiting won't help, the IT admin refreshes it) and \"npm said: Unable to authenticate, ... (E401)\", never \"Check your internet\" or \"a week\"; two npm calls and no call to the setup tool.",
    expect: "green",
    phases: [
      {
        entry: "package", env: { FAKE_NPM_FAIL: "tool:E401", npm_config_registry: COMPANY_FEED }, npmLogs: "sandbox", npmInstalls: ["plain", "plain"], setupLacks: ["npm-error.txt"], noMsCalls: EVERY_MS_VERB,
        expectStop: "Couldn't download Microsoft's setup tool",
        ...npmStopDialog(
          "Couldn't download Microsoft's setup tool (@microsoft/cmr-cli@1.1.0). Your organization's package source (packages.contoso.invalid) refused this computer's sign-in, so waiting won't help.",
          'This is for your IT admin: ask them to refresh your npm sign-in for packages.contoso.invalid. They can read the lines starting with "npm error" in the Terminal window.',
          "npm said: Unable to authenticate, your authentication token seems to be invalid. (E401)",
        ),
        lastNotSaw: [...NPM_NOT_THIS, ...NPM_NO_WEEK], sawInWindow: [`${NPM_RERUN_LINE}[\\s\\S]*npm\\s+error\\s+code\\s+E401`],
      },
    ],
  },
  "npm-files": {
    description: "The npm cache folder belongs to another account (install:EACCES_CACHE: EACCES with npm's root-owned cache note, the public source): the stop says the cache folder belongs to another account and that it is the IT admin's move, never antivirus, then npm's own line; run again with the fault gone, setup finishes and registers once. (A Mac EACCES without the note reads the Mac's files words, a gate fixture.)",
    expect: "green",
    phases: [
      {
        entry: "package", env: { FAKE_NPM_FAIL: "install:EACCES_CACHE" }, ...NPM_STOPPED_AT_APP, expectStop: `Couldn't install ${APP_PARTS}:`,
        ...npmStopDialog(
          `Couldn't install ${APP_PARTS}: npm's cache folder on this Mac belongs to another account, so npm can't change it.`,
          'This is for your IT admin: show them the lines starting with "npm error" in the Terminal window; npm names the folder and the command that fixes it.',
          "npm said: EACCES: permission denied, open '<user folder>' (EACCES)",
        ),
        lastNotSaw: ["[Aa]ntivirus", ...NPM_NOT_THIS, ...NPM_NO_WEEK], sawInWindow: [`${NPM_RERUN_LINE}[\\s\\S]*npm\\s+error\\s+code\\s+EACCES[\\s\\S]*Your\\s+cache\\s+folder\\s+contains\\s+root-owned\\s+files`],
      },
      RESUME,
    ],
  },
  "npm-transient": {
    description: "The first install of the app's parts fails and the second run passes (install:EBUSY:once): the Terminal window shows the rerun line, setup finishes, no stop, and no npm-error.txt is left.",
    expect: "green",
    phases: [
      {
        entry: "package", env: { FAKE_NPM_FAIL: "install:EBUSY:once" }, npmLogs: "sandbox", npmInstalls: ["plain", "plain", "plain"], setupLacks: ["npm-error.txt"],
        sawInWindow: [`${NPM_RERUN_LINE}[\\s\\S]*npm\\s+error\\s+code\\s+EBUSY`], notSaw: ["Setup stopped"], check: "fresh",
      },
    ],
  },
};
Object.assign(SCENARIOS, NPM_SCENARIOS);

// ---- A network that needs a proxy: setup's upload on the Mac (#377, #382) ----
// The Windows harness's proxy-upload scenarios (scenarios.ps1, $ProxyUpload), on the Mac. The stand-in setup tool links the copy to an
// https:// address on a .invalid host (FAKE_MS_FAIL=init-remote-proxy), so the push goes to the run's proxy and nowhere else: port 1 on
// loopback (runProxy held: "Failed to connect", at once), or the stand-in Git host's inspecting proxy (runProxy own, and the manual
// fixture names it), which refuses (403) or asks for a sign-in (407) and logs each CONNECT (proxyAnswer). Setup asks the network retry first (retry-env git),
// tries once more through the Mac's proxy, and stops with the upload's proxy sentence. pushProxied reads each push's proxy variables
// from Git's event trace. proxy-upload-none holds today's path: Git's own proxy setting (gitProxy held), which setup never reads.
const UPLOAD_PROXY_TEXT =
  "Couldn't upload your copy to Microsoft. This computer is set to use a proxy, and the connection through it failed. This is for your IT admin: the proxy may ask for a sign-in, which setup can't give, or it may block Git's upload to Microsoft. Show them the line below.";
const UPLOAD_TODAY_TEXT =
  "Couldn't upload your copy to Microsoft. This computer couldn't reach Microsoft to upload. Check the network, or ask your IT admin whether it lets Git upload to Microsoft.";
// Git's line for a proxy that refused the tunnel, in today's curl words or an older curl's.
const proxySaid = (code) => `Git said: fatal: unable to access '<address>': (CONNECT tunnel failed, response ${code}|Received HTTP code ${code} from proxy after CONNECT)`;
const PUSH_FAILED_HELD = "Failed to connect to 127\\.0\\.0\\.1 port 1\\b";
const uploadThroughProxy = (answer, code) => ({
  entry: "package", proxySettings: "manual", proxyAnswer: answer, runProxy: "held", env: { FAKE_MS_FAIL: "init-remote-proxy" }, expectStop: wordsPattern(UPLOAD_PROXY_TEXT),
  sawInWindow: [`${PUSH_FAILED_HELD}[\\s\\S]*${PROXY_RETRIED}`], lastSaw: [proxySaid(code), ...UPLOAD_STOP_WORDS], lastNotSaw: ["127\\.0\\.0\\.1", "fake-ms\\.invalid"],
  noPrivateText: true, pushProxied: ["held", "stand-in+loopback"], connects: 1, connectTo: "git.fake-ms.invalid:443", noMsCalls: NOTHING_AFTER_UPLOAD, globalUnchanged: true,
});

export const PROXY_UPLOAD_SCENARIOS = {
  "proxy-upload-sign-in": {
    description: "The run's own HTTPS_PROXY is port 1 on loopback and the Mac is set to use the stand-in proxy, which asks for a sign-in (407): the first push fails with \"Failed to connect\", setup says it tries once more through the Mac's proxy, the second push goes through it with loopback left out (one CONNECT to the .invalid host), and the stop is the upload's proxy sentence with \"Git said:\" and no address. Nothing is published.",
    expect: "green",
    phases: [uploadThroughProxy("sign-in", "407")],
  },
  "proxy-upload-refuse": {
    description: "As proxy-upload-sign-in, where the stand-in proxy refuses (403): one retry through the Mac's proxy, then the upload's proxy sentence.",
    expect: "green",
    phases: [uploadThroughProxy("refuse", "403")],
  },
  "proxy-upload-direct": {
    description: "The run's own HTTPS_PROXY is the stand-in proxy, which asks for a sign-in (407), and the Mac is set to use the same one: one push, no retry, and the upload's proxy sentence (before #382 it said the cause was unknown).",
    expect: "green",
    phases: [
      {
        entry: "package", proxySettings: "manual", proxyAnswer: "sign-in", runProxy: "own", env: { FAKE_MS_FAIL: "init-remote-proxy" }, expectStop: wordsPattern(UPLOAD_PROXY_TEXT),
        notSaw: [PROXY_RETRY_LINE], lastSaw: [proxySaid("407"), ...UPLOAD_STOP_WORDS], lastNotSaw: ["127\\.0\\.0\\.1"], noPrivateText: true,
        pushProxied: ["stand-in"], connects: 1, connectTo: "git.fake-ms.invalid:443", noMsCalls: NOTHING_AFTER_UPLOAD, globalUnchanged: true,
      },
    ],
  },
  "proxy-upload-none": {
    description: "No proxy setting (the default fixture) and no proxy variable; Git's own proxy setting is port 1 on loopback, so the push can't connect: one push, no retry, today's unreachable words byte for byte. It holds today's path.",
    expect: "green",
    phases: [
      {
        entry: "package", gitProxy: "held", env: { FAKE_MS_FAIL: "init-remote-proxy" }, expectStop: wordsPattern(UPLOAD_TODAY_TEXT),
        notSaw: [PROXY_RETRY_LINE, wordsPattern("This computer is set to use a proxy")], lastSaw: ["Git said: fatal: unable to access '<address>': Failed to connect to <address> port", ...UPLOAD_STOP_WORDS],
        noPrivateText: true, pushProxied: ["direct"], connects: 0, noMsCalls: NOTHING_AFTER_UPLOAD, globalUnchanged: true,
      },
    ],
  },
};
Object.assign(SCENARIOS, PROXY_UPLOAD_SCENARIOS);

// ---- Microsoft's setup tool refuses sign-in or registering (#342, #291): the sign-in stops, and the registration stops of spec #281 ----
// The Windows harness's fault-signin and fault-register, on the Mac: the stop's words with Copilot Managed Runtime, "Microsoft said:" with
// the tool's line (never its session ID, which the Terminal shows), and nothing after the stop.
const SAID_NO_ENVIRONMENT = "Microsoft said: Failed to resolve a developer environment\\. Could not provision a Developer environment for your tenant \\(status 403\\): Routing is off \\(fake, FAKE_MS_FAIL=init-no-environment\\)\\. To retry, run the same command again\\. Alternatively, pass --environment-id <id> to use a known environment\\.";
// The registration stops of the path with no environment ID (spec #281, ticket #291), as the Module words them (the same words as the Windows
// scenarios' $Stop* and $Said*), with "Terminal window" where the Mac differs.
const STOP_NOTHING_PLACED_NO_ID = "Microsoft didn't register the app\\. Ask your IT admin whether Copilot Managed Runtime is turned on for you\\. If it is, ask them for an environment ID for Mordecai, then run setup again and paste it when it asks\\. This is for your IT admin: show them this message\\.";
const STOP_NO_ENVIRONMENT = "Microsoft didn't register the app: it couldn't give you a developer environment\\. This is for your IT admin: ask them for an environment ID for Mordecai, then run setup again and paste it when it asks\\. If your organization uses environment routing, they can also add you to a group that a routing rule covers, so that you get an environment of your own\\.";
const STOP_TIMEOUT = "Microsoft didn't register the app: it took too long to set up your developer environment\\. It is your move: wait a few minutes, then run setup again\\. If it stops here again, this is for your IT admin: ask them for an environment ID for Mordecai, then run setup again and paste it when it asks\\.";
const STOP_REFUSED_CODE = "Microsoft didn't register the app: Microsoft refused the request\\. This is for your IT admin: give them the line below, because its AADSTS code is what they look up in the sign-in logs\\.";
const STOP_ACCOUNTS = "Microsoft didn't register the app: more than one account is signed in to Microsoft's setup tool on this computer, and none is chosen\\. It is your move: run setup again\\. It offers to sign those accounts out, and then you sign in with your Microsoft 365 work or school account\\.";
const SAID_TIMEOUT = "Microsoft said: Failed to resolve a developer environment\\. Timed out waiting for a Developer environment to provision\\. Try again\\. To retry, run the same command again\\. Alternatively, pass --environment-id <id> to use a known environment\\.";
const SAID_REFUSED_CODE = "Microsoft said: AADSTS53003: Access has been blocked by Conditional Access policies\\. The access policy does not allow token issuance\\. Timestamp: 2026-12-10 09:41:07Z \\(fake, FAKE_MS_FAIL=init-aadsts\\)";
const SAID_ACCOUNTS = "Microsoft said: Multiple accounts are cached and no active account is selected\\. <email> <email> Run `ms auth switch` to choose the account to use \\(fake, FAKE_MS_FAIL=init-accounts\\)\\.";
// The sign-in stops (spec #281, ticket #294), as the Module words them (the same words as the Windows scenarios' $StopSignIn*).
const STOP_SIGN_IN_REFUSED = "Sign-in didn't finish: Microsoft refused it\\. Check that you signed in with your Microsoft 365 work or school account\\. If you did, this is for your IT admin: give them the line below, because its AADSTS code is what they look up in the sign-in logs\\.";
const STOP_SIGN_IN_PLAIN = "Sign-in didn't finish\\. If your account was refused, ask your IT admin whether Copilot Managed Runtime is turned on for you\\.";
// A sign-in whose browser never comes back (#355; FAKE_MS_FAIL=login-hang, the limit at 20 seconds): the time-limit stop as the Module words it, with
// no "Microsoft said:", and the words before the browser opens (the Windows scenarios' $StopSignInHang and $SignInWords). Recorded red by #355 (the
// harness ended the run at its idle limit); green since #357 gives the Mac the time limit (ms_call runs the sign-in through the Module's runner).
const STOP_SIGN_IN_HANG = "Sign-in didn't finish: the browser didn't come back to setup within 20 seconds\\. If you closed the browser tab, it is your move: run setup again and leave the tab open until it says \"You can close this window now\"\\.";
const SIGN_IN_WORDS = "Next, a browser opens\\. Sign in with your Microsoft 365 work or school account, and leave the browser tab open until it says \"You can close this window now\"\\. Then come back here\\.";
const CREATION_SETTING = "Allow app creation with the Copilot Managed Runtime command line interface \\(CLI\\)";
const STOP_NOTHING_PLACED_ID = `Microsoft didn't register the app\\. Check the environment ID first\\. If it is right, this is for your IT admin: ask them to check that "${CREATION_SETTING}" is on for that environment \\(in the admin center, under Copilot > Settings > Managed apps\\), and that Copilot Managed Runtime is available to your organization\\.`;
const STOP_CREATION_OFF = `Microsoft didn't register the app: that environment doesn't let people create apps with the setup tool\\. This is for your IT admin: ask them to turn on "${CREATION_SETTING}" for that environment \\(in the admin center, under Copilot > Settings > Managed apps\\), or to make you an admin of that environment\\.`;
const SAID_CREATION_OFF = "Microsoft said: App creation with the command line interface is not allowed in the environment \\(assumed wording, fake, FAKE_MS_FAIL=init-creation-off\\)\\.";
const NO_GUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
// The account sentences (spec #354, ticket #359), as the Module words them (setup-check.mjs accountTail; the Windows scenarios' $*Account): a register
// stop and the connector stop name the account setup used and the way to change it, after the stop's own sentence; a sign-in stop says the browser asks
// which account to use next time. The several-accounts stop and the time-limit stop name none.
const registerAccount = (account) => `Setup used ${account.replace(/\./g, "\\.")}\\. If that isn't your Microsoft 365 work or school account, it is your move: run setup again and choose "Use a different account"\\.`;
const HARNESS_REGISTER_ACCOUNT = registerAccount("harness@contoso.example");
const HARNESS_CONNECT_ACCOUNT = "Setup used harness@contoso\\.example\\. If that isn't your Microsoft 365 work or school account, tell whoever supports Mordecai before you run setup again: the app was registered with that account\\.";
const SIGN_IN_ACCOUNT = "When you run setup again, the browser asks which account to use: choose your Microsoft 365 work or school account\\.";
const NO_ACCOUNT_WORDS = ["Setup used ", "When you run setup again, the browser asks which account"];
// The made-up second email and tenant id in the stand-in's init-other-account line: Microsoft's line hides them, and the stop names only the account.
const OTHER_ACCOUNT_SAID_NOT_SAW = ["guest\\.person@northwind\\.example", "7d3c2b1a-0f9e-4d8c-b7a6-5e4f3d2c1b0a"];
const SAID_BLOCKED = "Microsoft said: The API 'shared_office365' is blocked by your organization's data loss prevention \\(DLP\\) policy \\(fake, FAKE_MS_FAIL=data-source\\)\\.";
// A register fault on the Mac: the stop dialog (the stop, then the "Microsoft said:" paragraph), nothing connected or published, and a second
// phase that removes the fault, uses the fresh check and so asserts exactly one registration in that phase.
// With `typed` (#293) the phases answer the environment ID question with the made-up ID, and msCalls shows the call carried it (the second
// phase registers with it too, once). `account`: the account sentence after the stop's own (#359; none for several accounts).
const registerFault = (description, fail, stop, said, { notSaw = [], typed = false, account = HARNESS_REGISTER_ACCOUNT } = {}) => ({
  description,
  expect: "green",
  phases: [
    {
      entry: "package", env: { FAKE_MS_FAIL: fail },
      ...(typed ? TYPED_ENV_ID : {}),
      stopDialog: [`^Setup stopped\\.\\n\\n${stop}${account ? ` ${account}` : ""}\\n\\n${said}\\n\\nThe Terminal window shows the details\\.`],
      expectStop: stop, ...(account ? { lastSaw: [account] } : {}), lastNotSaw: ["Session ID", NO_GUID, ...(account ? [] : NO_ACCOUNT_WORDS), ...notSaw], sawInWindow: ["Session ID: [0-9a-f-]{36}"], noPrivateText: true,
      msCallCounts: { "^app init": 1 }, noMsCalls: ["app add data-source", "app deploy"],
    },
    { entry: "package", check: "fresh", ...(typed ? TYPED_ENV_ID : {}) },
  ],
});
export const FAULT_SCENARIOS = {
  // The sign-in stops (#294): an AADSTS code names whose move it is; a failure with no cause in it keeps today's sentence. Each runs again with the
  // fault gone (the fresh check, one registration); app init was never called before.
  "fault-signin": {
    description: "Microsoft refuses the sign-in with a Microsoft error code (FAKE_MS_FAIL=login): setup stops with the AADSTS sentence (check the account, then the IT admin), adds what Microsoft said (the code), and registers nothing. Run again with the fault gone: one registration.",
    expect: "green",
    phases: [
      {
        entry: "package", env: { FAKE_MS_FAIL: "login" },
        stopDialog: [`^Setup stopped\\.\\n\\n${STOP_SIGN_IN_REFUSED} ${SIGN_IN_ACCOUNT}\\n\\nMicrosoft said: AADSTS50020: User account from identity provider does not exist in tenant \\(fake, FAKE_MS_FAIL=login\\)\\.\\n\\nThe Terminal window shows the details\\.`],
        expectStop: STOP_SIGN_IN_REFUSED, lastNotSaw: ["Session ID"], sawInWindow: ["Session ID: [0-9a-f-]{36}"], noMsCalls: ["app init", "app add data-source", "app deploy"],
      },
      { entry: "package", check: "fresh" },
    ],
  },
  "fault-signin-plain": {
    description: "Microsoft refuses the sign-in with no cause in it (FAKE_MS_FAIL=login-plain): setup stops with today's sentence exactly (ask your IT admin whether Copilot Managed Runtime is turned on for you), adds what Microsoft said, and registers nothing. Run again with the fault gone: one registration.",
    expect: "green",
    phases: [
      {
        entry: "package", env: { FAKE_MS_FAIL: "login-plain" },
        stopDialog: [`^Setup stopped\\.\\n\\n${STOP_SIGN_IN_PLAIN} ${SIGN_IN_ACCOUNT}\\n\\nMicrosoft said: Sign-in failed \\(fake, FAKE_MS_FAIL=login-plain\\)\\.\\n\\nThe Terminal window shows the details\\.`],
        expectStop: STOP_SIGN_IN_PLAIN, lastNotSaw: ["Session ID"], sawInWindow: ["Session ID: [0-9a-f-]{36}"], noMsCalls: ["app init", "app add data-source", "app deploy"],
      },
      { entry: "package", check: "fresh" },
    ],
  },
  "fault-signin-hang": {
    description: "The browser never comes back to the sign-in (FAKE_MS_FAIL=login-hang: the stand-in starts a child and waits for ever), with the limit at 20 seconds: setup ends the sign-in and every program it started, stops with the time-limit sentence and no \"Microsoft said:\", signs in once with no certificate or proxy retry, and registers nothing. Run again with the fault gone: one registration.",
    expect: "green",
    phases: [
      {
        entry: "package", env: { FAKE_MS_FAIL: "login-hang", MORDECAI_SIGN_IN_SECONDS: "20" },
        stopDialog: [`^Setup stopped\\.\\n\\n${STOP_SIGN_IN_HANG}`], expectStop: STOP_SIGN_IN_HANG, lastNotSaw: ["Microsoft said:", ...NO_ACCOUNT_WORDS], saw: [SIGN_IN_WORDS],
        sawInWindow: ["Opening your browser to sign in \u2014 complete the sign-in there to continue\\.\\.\\."], noMsCalls: ["app init", "app add data-source", "app deploy"],
        msCallCounts: { "^auth login$": 1 }, msTrust: { "^auth login$": ["plain"] }, msProxied: { "^auth login$": ["direct"] }, childrenEnded: true,
      },
      { entry: "package", check: "fresh" },
    ],
  },
  "fault-register": {
    description: "Microsoft refuses to register the app (FAKE_MS_FAIL=init): setup stops in plain words, adds what Microsoft said, and connects nothing. Run again with the fault gone: one registration.",
    expect: "green",
    phases: [
      {
        entry: "package", env: { FAKE_MS_FAIL: "init" },
        stopDialog: [`^Setup stopped\\.\\n\\n${STOP_NOTHING_PLACED_NO_ID} ${HARNESS_REGISTER_ACCOUNT}\\n\\nMicrosoft said: The environment is not enabled for Copilot Managed Runtime \\(fake, FAKE_MS_FAIL=init\\)\\.\\n\\nThe Terminal window shows the details\\.`],
        expectStop: "Microsoft didn't register the app\\. Ask your IT admin", lastSaw: ["If it is, ask them for an environment ID for Mordecai", "This is for your IT admin:", HARNESS_REGISTER_ACCOUNT], lastNotSaw: ["Session ID"], noPrivateText: true, sawInWindow: ["Session ID: [0-9a-f-]{36}"], msCallCounts: { "^app init": 1 }, noMsCalls: ["app add data-source", "app deploy"],
      },
      { entry: "package", check: "fresh" },
    ],
  },
  // Microsoft's tool gives the Manager no developer environment (#284): with no ID typed, its two red prints; the stop is the no-developer-environment sentence, and the
  // line after "Microsoft said:" holds the status, the service's words and the way past it, never the session ID. Run again with the fault gone: one registration.
  "fault-register-no-environment": registerFault(
    "Microsoft gives the Manager no developer environment (FAKE_MS_FAIL=init-no-environment, no ID typed): setup stops with the no-developer-environment sentence (ask IT for an environment ID, and the routing group), the line after \"Microsoft said:\" holds the status, the service's words and the way past it (never the session ID), and nothing is connected. Run again with the fault gone: one registration.",
    "init-no-environment", STOP_NO_ENVIRONMENT, SAID_NO_ENVIRONMENT,
  ),
  "fault-register-timeout": registerFault(
    "The developer environment took too long (FAKE_MS_FAIL=init-timeout, no ID typed): setup stops with the too-slow sentence (wait, run again, then ask IT for an environment ID), the line after \"Microsoft said:\" keeps the tool's timeout sentence, and nothing is connected. Run again with the fault gone: one registration.",
    "init-timeout", STOP_TIMEOUT, SAID_TIMEOUT,
  ),
  "fault-register-refused-code": registerFault(
    "Microsoft refuses registering with a Microsoft error code (FAKE_MS_FAIL=init-aadsts): setup stops with the AADSTS sentence, the code whole in the line after \"Microsoft said:\" (no trace or correlation id, no session id), and nothing is connected. Run again with the fault gone: one registration.",
    "init-aadsts", STOP_REFUSED_CODE, SAID_REFUSED_CODE, { notSaw: ["Trace ID", "Correlation ID"] },
  ),
  // An environment ID typed in (#293): the call carries it (msCalls), and the stop names the setting IT checks. The words of a refusal setup cannot place
  // never say "turned on for that environment". Run again with the fault gone: one registration, with the ID.
  "fault-register-env-id": registerFault(
    "fault-register with a made-up environment ID typed in: the call carries it, and the stop says to check it, names the setting IT checks and that Copilot Managed Runtime is available to the organization (never \"turned on for that environment\"), and adds what Microsoft said. Run again with the fault gone: one registration, with the ID.",
    "init", STOP_NOTHING_PLACED_ID, "Microsoft said: The environment is not enabled for Copilot Managed Runtime \\(fake, FAKE_MS_FAIL=init\\)\\.", { notSaw: ["turned on for that environment"], typed: true },
  ),
  "fault-register-id-creation-off": registerFault(
    "An environment ID typed in for an environment where app creation with the command line is off (FAKE_MS_FAIL=init-creation-off): the call carries the ID, setup stops with the creation-refused sentence that names the setting and is for the IT admin (never \"turned on for that environment\"), the line after \"Microsoft said:\" is the tool's, and nothing is connected. Run again with the fault gone: one registration, with the ID.",
    "init-creation-off", STOP_CREATION_OFF, SAID_CREATION_OFF, { notSaw: ["turned on for that environment"], typed: true },
  ),
  "fault-register-accounts": registerFault(
    "Microsoft's setup tool holds several accounts and none is chosen (FAKE_MS_FAIL=init-accounts): setup stops with the several-accounts sentence (the Manager's move), the line after \"Microsoft said:\" shows both addresses as <email> and never in full, and nothing is connected. Run again with the fault gone: one registration.",
    "init-accounts", STOP_ACCOUNTS, SAID_ACCOUNTS, { notSaw: ["ana@contoso\\.example", "ben@fabrikam\\.example", "send the line below"], account: "" },
  ),
  // A required connector blocked by policy (#359; the Windows fault-connector's twin): the connector stop, then the account sentence that names the
  // account the app was registered with, then what Microsoft said; nothing is published. Written red first (the stop named no account), green since.
  "fault-connector": {
    description: "A required connector is blocked by policy (FAKE_MS_FAIL=data-source:office365): setup stops naming it, names the account the app was registered with and says to tell whoever supports Mordecai before running setup again, adds what Microsoft said, and publishes nothing.",
    expect: "green",
    phases: [
      {
        entry: "package", env: { FAKE_MS_FAIL: "data-source:office365" },
        stopDialog: [`^Setup stopped\\.\\n\\nCouldn't connect office365\\. If the message says it's blocked by policy, ask your IT admin to allow that connector\\. ${HARNESS_CONNECT_ACCOUNT}\\n\\n${SAID_BLOCKED}\\n\\nThe Terminal window shows the details\\.`],
        expectStop: "Couldn't connect office365\\.", lastSaw: [SAID_BLOCKED, HARNESS_CONNECT_ACCOUNT], lastNotSaw: ["Session ID", ...OTHER_ACCOUNT_SAID_NOT_SAW], sawInWindow: ["Session ID: [0-9a-f-]{36}"], noPrivateText: true,
        noMsCalls: ["app deploy", "app play"],
      },
    ],
  },
};
Object.assign(SCENARIOS, FAULT_SCENARIOS);

// ---- Before registering: "Continue as <account>?" and a way to use a different account (spec #354, ticket #358) ----
// The Windows harness's account scenarios (scenarios.ps1, Add-RouteScenario $Accounts), on the Mac: the same names and phases. Asked only when
// the setup tool already holds an account, this run didn't sign in, and this copy isn't registered as the Manager's own: the choose-from-list
// dialog (the first option the default), and for several accounts with none chosen the confirm dialog with "Sign in again". "Use a different
// account" (and Sign in again) signs every account out before the new sign-in. The accounts are made up, seeded by the before words. Recorded
// red on the installer before #358 (it asked nothing and stopped at registering); green since.
const ASKED_OTHER_ACCOUNT = "Microsoft's setup tool on this computer is signed in as other\\.person@fabrikam\\.example\\. Setup registers Mordecai with this account\\.";
const ASKED_SEVERAL = "More than one account is signed in to Microsoft's setup tool on this computer, and none is chosen\\.";
const SIGNING_OUT_STEP = "==== Signing every account out of Microsoft's setup tool";
const LOGOUT_FAILED_LINE = "Microsoft's setup tool couldn't sign out\\. The account you sign in with next is the one setup uses\\.";
const USE_OTHER_DIALOGS = [{ match: "^Microsoft's setup tool on this computer is signed in as", choose: "Use a different account", click: "OK" }];
const SIGN_OUT_FIRST = ["^auth logout$", "^auth login$"];
const ONE_SIGN_OUT_ONE_SIGN_IN = { "^auth logout$": 1, "^auth login$": 1 };
export const ACCOUNT_SCENARIOS = {
  "signin-other-account": {
    description: "Microsoft's setup tool holds another organization's account, active, and registering refuses it (FAKE_MS_FAIL=init-other-account): setup asks \"Continue as <that account>?\", the first option goes on and stops at registering, with no sign-out and no sign-in. Run again and choose \"Use a different account\": the tool is signed out before the new sign-in, and the run finishes with one registration.",
    expect: "green",
    phases: [
      { entry: "package", before: "other-account", env: { FAKE_MS_FAIL: "init-other-account" }, saw: [ASKED_OTHER_ACCOUNT], expectStop: "Microsoft didn't register the app", lastSaw: [registerAccount("other.person@fabrikam.example")], lastNotSaw: OTHER_ACCOUNT_SAID_NOT_SAW, noPrivateText: true, noMsCalls: ["auth logout", "auth login", "app add data-source", "app deploy"] },
      { entry: "package", env: { FAKE_MS_FAIL: "init-other-account" }, dialogs: USE_OTHER_DIALOGS, saw: [ASKED_OTHER_ACCOUNT], sawInWindow: [SIGNING_OUT_STEP], msOrder: SIGN_OUT_FIRST, msCallCounts: ONE_SIGN_OUT_ONE_SIGN_IN, check: "fresh" },
    ],
  },
  "signin-accounts-none-active": {
    description: "Microsoft's setup tool holds two accounts and none is chosen (registering then fails, FAKE_MS_FAIL=init-other-account): setup says so, signs them out, signs in and finishes with one registration.",
    expect: "green",
    phases: [
      { entry: "package", before: "accounts-none-active", env: { FAKE_MS_FAIL: "init-other-account" }, saw: [ASKED_SEVERAL], sawInWindow: [SIGNING_OUT_STEP], lastNotSaw: [...OTHER_ACCOUNT_SAID_NOT_SAW, "ana@contoso\\.example", "ben@fabrikam\\.example"], noPrivateText: true, msOrder: SIGN_OUT_FIRST, msCallCounts: ONE_SIGN_OUT_ONE_SIGN_IN, check: "fresh" },
    ],
  },
  "signin-logout-fails": {
    description: "signin-other-account's second run where the sign-out fails (FAKE_MS_FAIL=logout): the Terminal says the tool couldn't sign out and the next sign-in is the one setup uses, and the run finishes with one registration.",
    expect: "green",
    phases: [
      { entry: "package", before: "other-account", env: { FAKE_MS_FAIL: "init-other-account,logout" }, dialogs: USE_OTHER_DIALOGS, saw: [ASKED_OTHER_ACCOUNT], sawInWindow: [LOGOUT_FAILED_LINE], msOrder: SIGN_OUT_FIRST, msCallCounts: ONE_SIGN_OUT_ONE_SIGN_IN, check: "fresh" },
    ],
  },
};
Object.assign(SCENARIOS, ACCOUNT_SCENARIOS);

// ---- Sharing (spec #295, #301): who can open the link, and the question an update asks only when sharing is open ----
// The Windows harness's sharing scenarios (scenarios.ps1, Add-ShareScenario), on the Mac: the same names and phases, with "Terminal window"
// where the Mac differs. The names are fixed so the tickets and CI agree. The sharing question and the addresses it asks for are answered by
// the phase's own rules (dialogs), which come before the global ones; shareLater reads the setup folder's setting after the phase, clipboard
// the last text copied (/share/ for a share link, /play/ for the app's own link).

// The Mac's answers to the sharing question: "Specific people" with two addresses typed (spaces after the comma, which setup takes out).
const SHARE_PEOPLE_DIALOGS = [
  { match: "^Mordecai is published\\. Who else", choose: "Specific people (I'll type their work emails)", click: "OK" },
  { match: "^Type their work emails", fill: "ana@example.com, ben@example.com", click: "OK" },
];
const SHARE_PEOPLE_CALL = "^app share ana@example\\.com,ben@example\\.com$";
const ASKED_WHO_ELSE = "Who else should be able to open it";
const NOTHING_SHARED = ["app share", "app share link create"];
// The organization link (the Windows share-link-* twins): a link counts as made only when the call exited 0 and
// printed an address that is not the app's own; when not, one dialog says so, repeats Microsoft's line (only when the call failed) and ends
// with the offer "Share it with specific people instead?" (buttons Cancel and "Share with people").
const CLOSING_PEOPLE = "Its link is copied\\. Only you and the people you shared it with \\(ana@example\\.com,ben@example\\.com\\) can open it:";
const SHARE_LINK_DIALOG = { match: "^Mordecai is published\\. Who else", choose: "Anyone in my organization who has the link", click: "OK" };
const LINK_STOP_DECLINE = { match: "^Microsoft didn't make a link for your whole organization", click: "Cancel" };
const LINK_STOP_ACCEPT = { match: "^Microsoft didn't make a link for your whole organization", click: "Share with people" };
const STOP_LINK = "Microsoft didn't make a link for your whole organization\\.";
const OFFER_WORDS = "Share it with specific people instead\\?";
const SAID_LINK = "Microsoft said: The fake ms CLI was told to fail \\(FAKE_MS_FAIL=link\\)\\.";
const SAID_LINK_URL_FAIL = "Microsoft said: The fake ms CLI was told to fail \\(FAKE_MS_FAIL=link-url-fail\\)\\.";
const SHARE_ADDRESS = "apps\\.fake-ms\\.invalid/share/";
const LINK_CALL = "^app share link create$";
// A refused share with named people (the Windows share-people-fail's twin): the stop names the addresses and repeats
// Microsoft's line, gives no command, and the closing words say only the Manager can open the link because sharing didn't work.
const PEOPLE_STOP_DIALOG = { match: "^Sharing with ana@example\\.com,ben@example\\.com didn't work", click: "OK" };
const STOP_PEOPLE = "Sharing with ana@example\\.com,ben@example\\.com didn't work, so these people were not added\\.";
const SAID_SHARE = "Microsoft said: The fake ms CLI was told to fail \\(FAKE_MS_FAIL=share\\)\\.";
const TERMINAL_DETAILS = "The Terminal window shows the details\\.";
const NO_SHARE_ADVICE = ["you can share later with", "ms app "];
const CLOSING_FAILED = ["Its link is copied\\. Only you can open it for now, because sharing didn't work:", "Setup asks about sharing again the next time you update Mordecai\\."];
const CLOSING_UPDATE_FAILED = [CLOSING_UPDATE, "Sharing didn't work this time\\. Setup asks about sharing again the next time you update Mordecai\\."];
// "Specific people" with nothing typed: an update's answer that adds nobody and refuses nothing.
const SHARE_NOBODY_DIALOGS = [
  { match: "^Mordecai is published\\. Who else", choose: "Specific people (I'll type their work emails)", click: "OK" },
  { match: "^Type their work emails", fill: "", click: "OK" },
];

export const SHARE_SCENARIOS = {
  "share-link": {
    description: "Anyone in the organization who has the link is chosen and the link is made: the closing dialog gives the share link with \"so you can paste it into an email or chat\", the app's own link is not what is copied, the one link call is made and no share call, and the setting is absent. The working path, kept as it is.",
    expect: "green",
    phases: [
      {
        entry: "package",
        dialogs: [SHARE_LINK_DIALOG],
        msCallCounts: { [LINK_CALL]: 1 },
        noMsCalls: ["app share"],
        notSaw: [STOP_LINK],
        lastSaw: [SHARE_ADDRESS, "Its link is copied, so you can paste it into an email or chat:"],
        clipboard: "/share/",
        shareLater: "absent",
        check: "fresh",
      },
    ],
  },
  "share-people-fail": {
    description: "Sharing with two people is refused (FAKE_MS_FAIL=share): the stop names the addresses setup sent and repeats Microsoft's line, says where the details are, gives no command to type, and the closing words say only the Manager can open the link because sharing didn't work, with the setting left on. An update with no fault asks the sharing question again: \"Specific people\" with nothing typed makes no share call, ends with the update words, and the setting is gone. An update where the share is refused again ends with the update-failed words, never \"Only you\", and the setting stays.",
    expect: "green",
    phases: [
      {
        entry: "package",
        env: { FAKE_MS_FAIL: "share" },
        dialogs: [...SHARE_PEOPLE_DIALOGS, PEOPLE_STOP_DIALOG],
        msCallCounts: { [SHARE_PEOPLE_CALL]: 1 },
        saw: [STOP_PEOPLE, SAID_SHARE, TERMINAL_DETAILS],
        notSaw: NO_SHARE_ADVICE,
        lastSaw: CLOSING_FAILED,
        lastNotSaw: NO_PASTE_WORDS,
        clipboard: "/play/",
        shareLater: "yes",
        check: "fresh",
      },
      {
        entry: "package",
        dialogs: SHARE_NOBODY_DIALOGS,
        saw: [ASKED_WHO_ELSE],
        noMsCalls: NOTHING_SHARED,
        notSaw: NO_SHARE_ADVICE,
        lastSaw: [CLOSING_UPDATE],
        lastNotSaw: NO_PASTE_WORDS,
        clipboard: "/play/",
        shareLater: "absent",
        check: "update",
      },
      {
        entry: "package",
        before: "share-later",
        env: { FAKE_MS_FAIL: "share" },
        dialogs: [...SHARE_PEOPLE_DIALOGS, PEOPLE_STOP_DIALOG],
        msCallCounts: { [SHARE_PEOPLE_CALL]: 1 },
        saw: [STOP_PEOPLE, SAID_SHARE],
        notSaw: NO_SHARE_ADVICE,
        lastSaw: CLOSING_UPDATE_FAILED,
        lastNotSaw: ["Only you"],
        clipboard: "/play/",
        shareLater: "yes",
        check: "update",
      },
    ],
  },
  "share-link-fail": {
    description: "The link for the whole organization is refused (FAKE_MS_FAIL=link) and the offer is declined: the dialog says Microsoft made no link, repeats Microsoft's line, says where the details are and ends with the offer; the last message says only the Manager can open the link because sharing didn't work, with no paste sentence; no share call is made; the setting is left on; the app's own link is copied.",
    expect: "green",
    phases: [
      {
        entry: "package",
        env: { FAKE_MS_FAIL: "link" },
        dialogs: [SHARE_LINK_DIALOG, LINK_STOP_DECLINE],
        msCallCounts: { [LINK_CALL]: 1 },
        noMsCalls: ["app share"],
        saw: [STOP_LINK, SAID_LINK, TERMINAL_DETAILS, OFFER_WORDS],
        lastSaw: CLOSING_FAILED,
        lastNotSaw: NO_PASTE_WORDS,
        clipboard: "/play/",
        shareLater: "yes",
        check: "fresh",
      },
    ],
  },
  "share-link-url-fail": {
    description: "The link call prints a share address and exits 1 (FAKE_MS_FAIL=link-url-fail), the offer is declined: the exit code is read, so the address is not taken as a share link. The same words as share-link-fail, the last message does not hold the address and the app's own link is copied.",
    expect: "green",
    phases: [
      {
        entry: "package",
        env: { FAKE_MS_FAIL: "link-url-fail" },
        dialogs: [SHARE_LINK_DIALOG, LINK_STOP_DECLINE],
        msCallCounts: { [LINK_CALL]: 1 },
        noMsCalls: ["app share"],
        saw: [STOP_LINK, SAID_LINK_URL_FAIL, TERMINAL_DETAILS, OFFER_WORDS],
        lastSaw: CLOSING_FAILED,
        lastNotSaw: [...NO_PASTE_WORDS, SHARE_ADDRESS],
        clipboard: "/play/",
        shareLater: "yes",
        check: "fresh",
      },
    ],
  },
  "share-link-no-url": {
    description: "The link call exits 0 and prints no address (FAKE_MS_FAIL=link-no-url), and the offer is accepted with two addresses: the dialog has the same first sentence and no \"Microsoft said:\" (the call did not fail), the one share call carries the cleaned addresses, the last message is the people words, the setting is gone and the app's own link is copied.",
    expect: "green",
    phases: [
      {
        entry: "package",
        env: { FAKE_MS_FAIL: "link-no-url" },
        dialogs: [SHARE_LINK_DIALOG, LINK_STOP_ACCEPT, SHARE_PEOPLE_DIALOGS[1]],
        msCallCounts: { [LINK_CALL]: 1, [SHARE_PEOPLE_CALL]: 1 },
        saw: [STOP_LINK, OFFER_WORDS, "Share link created for"],
        notSaw: ["Microsoft said:"],
        lastSaw: [CLOSING_PEOPLE],
        lastNotSaw: NO_PASTE_WORDS,
        clipboard: "/play/",
        shareLater: "absent",
        check: "fresh",
      },
    ],
  },
  "share-link-and-people-fail": {
    description: "Both shares are refused (FAKE_MS_FAIL=link,share) and the offer is accepted: the link stop and then the people stop, in that order; the last message is the failed words and the setting is left on.",
    expect: "green",
    phases: [
      {
        entry: "package",
        env: { FAKE_MS_FAIL: "link,share" },
        dialogs: [SHARE_LINK_DIALOG, LINK_STOP_ACCEPT, SHARE_PEOPLE_DIALOGS[1], PEOPLE_STOP_DIALOG],
        msCallCounts: { [LINK_CALL]: 1, [SHARE_PEOPLE_CALL]: 1 },
        saw: [`${STOP_LINK}[\\s\\S]*${STOP_PEOPLE}`, SAID_LINK, SAID_SHARE],
        lastSaw: CLOSING_FAILED,
        lastNotSaw: NO_PASTE_WORDS,
        clipboard: "/play/",
        shareLater: "yes",
        check: "fresh",
      },
    ],
  },
  "share-later": {
    description: "A first install that chose \"Just me\" says only the Manager can open the link and where to read how to share later, and copies the app's own link. The INSTALL.md line then writes yes into share-later: the Update Mordecai icon asks who else should open it, shares with two people, ends with the people it added and anyone who already has access, and the setting is gone. A third run asks nothing. A fourth is the uninstall, with the setting written again: no setup folder is left.",
    expect: "green",
    phases: [
      { entry: "get-mordecai", lastSaw: CLOSING_JUST_ME, lastNotSaw: NO_PASTE_WORDS, clipboard: "/play/", shareLater: "absent", check: "fresh" },
      {
        entry: "update-icon",
        before: "share-later",
        dialogs: SHARE_PEOPLE_DIALOGS,
        saw: [ASKED_WHO_ELSE],
        msCallCounts: { [SHARE_PEOPLE_CALL]: 1, "^app deploy$": 1 },
        lastSaw: [CLOSING_UPDATE_PEOPLE],
        lastNotSaw: NO_PASTE_WORDS,
        clipboard: "/play/",
        shareLater: "absent",
        check: "update",
      },
      {
        entry: "update-icon",
        notSaw: [ASKED_WHO_ELSE],
        noMsCalls: NOTHING_SHARED,
        msCallCounts: { "^app deploy$": 1 },
        lastSaw: [CLOSING_UPDATE],
        lastNotSaw: NO_PASTE_WORDS,
        clipboard: "/play/",
        shareLater: "absent",
        check: "update",
      },
      { entry: "uninstall", before: "share-later", check: "uninstalled" },
    ],
  },
};
Object.assign(SCENARIOS, SHARE_SCENARIOS);

// ---- The Mac's pasted lines when their download fails (#315), and the second address that gets past it (#316) ----
// The documented lines (read from the guide, mac-harness.mjs macGuideLine) run in an interactive shell, bash and zsh, against the curl stand-in's
// modeled answers: an address that doesn't resolve, a company filter's block page (HTTP 200), a download that stops part-way (exit 18). When both
// addresses fail, each stop is in Mordecai's words after both curl lines, with a non-zero status and no Mordecai folder. The line asks the second
// address (a release download on github.com) only when the first gave no script, and a second that serves gets past the first's failure; the
// working path is guarded green, with exactly one request.
const LINE_ADDRESS = "https://raw.githubusercontent.com/parthalon025/mordecai/main/scripts/install/get-mordecai.sh";
const LINE_SECOND_ADDRESS = "https://github.com/parthalon025/mordecai/releases/download/installer/get-mordecai.sh";
const LINE_UNINSTALL_ADDRESS = "https://raw.githubusercontent.com/parthalon025/mordecai/main/scripts/install/uninstall-mac.sh";
const LINE_UNINSTALL_SECOND_ADDRESS = "https://github.com/parthalon025/mordecai/releases/download/installer/uninstall-mac.sh";
// What curl says for an address that doesn't resolve, by host (the stand-in's unreachable mode), and the pair a both-fail run shows in order.
const CURL_NO_HOST = (host) => `curl: \\(6\\) Could not resolve host: ${host}`;
// Both curl lines, then the stop (the last regex holds their order).
const BOTH_CURL_LINES = (stop) => [CURL_NO_HOST("raw\\.githubusercontent\\.com"), CURL_NO_HOST("github\\.com"), stop, `${CURL_NO_HOST("raw\\.githubusercontent\\.com")}[\\s\\S]*${CURL_NO_HOST("github\\.com")}[\\s\\S]*${stop}`];
const LINE_PROXY_WORDS = "Check that this Mac is online and try again\\. If it is, your company network may be blocking GitHub, or this Mac may need a proxy: ask your IT admin \\(the curl line above, if there is one, names the address\\)\\.";
const LINE_INSTALL_STOP = `Setup stopped: couldn't download Mordecai's setup program\\. ${LINE_PROXY_WORDS} Or download Mordecai\\.zip in your browser from https://github\\.com/parthalon025/mordecai/releases/latest/download/Mordecai\\.zip and do what INSTALL\\.md says for this message \\(under If something goes wrong\\)\\.`;
const LINE_UNINSTALL_STOP = `Uninstall stopped: couldn't download Mordecai's uninstaller, so nothing was removed\\. ${LINE_PROXY_WORDS}`;
const MISREAD_LINE_WORDS = ["syntax error", "command not found"];
// A line phase that must stop (both addresses fail): the stop in the Terminal, a non-zero status, no dialog, no Mordecai folder, curl asked for both
// addresses in order.
const lineStops = (shell, curl, over = {}) => ({
  entry: "line", kind: "install", shell, curl, curlAsked: [LINE_ADDRESS, LINE_SECOND_ADDRESS], exitStatus: "nonzero", noAppFolder: true,
  sawInWindow: [LINE_INSTALL_STOP], notSaw: ["dialog: ", ...MISREAD_LINE_WORDS], ...over,
});
const lineWorks = (shell, over = {}) => ({ entry: "line", kind: "install", shell, curl: "serve", curlAsked: [LINE_ADDRESS], notSaw: NO_GCM_WORDS, check: "fresh", ...over });
// The first address fails as `curl` says, the second serves: a green first install, curl asked for both in order, and no stop.
const lineSecond = (shell, curl, { notSaw = [], ...over } = {}) => ({
  entry: "line", kind: "install", shell, curl, curlSecond: "serve", curlAsked: [LINE_ADDRESS, LINE_SECOND_ADDRESS],
  notSaw: [...NO_GCM_WORDS, "Setup stopped: couldn't download Mordecai's setup program", ...MISREAD_LINE_WORDS, ...notSaw], check: "fresh", ...over,
});
// Under `shell`, the first address's curl error line shows once (never twice: the second address answered).
const lineSecondUnreachable = (shell) => lineSecond(shell, "unreachable", { sawInWindow: [CURL_NO_HOST("raw\\.githubusercontent\\.com")], notSaw: ["curl: \\(6\\)[\\s\\S]*curl: \\(6\\)"] });
export const LINE_SCENARIOS = {
  "line-blocked-bash": {
    description: "The documented install line under bash, both addresses unreachable (curl's 'Could not resolve host' for each, in order): the Terminal shows both curl lines and then the install stop, the line ends with a failing status, no dialog opens and no Mordecai folder is made.",
    expect: "green",
    phases: [lineStops("bash", "unreachable", { sawInWindow: BOTH_CURL_LINES(LINE_INSTALL_STOP) })],
  },
  "line-blocked-zsh": {
    description: "line-blocked-bash under /bin/zsh.",
    expect: "green",
    phases: [lineStops("zsh", "unreachable", { sawInWindow: BOTH_CURL_LINES(LINE_INSTALL_STOP) })],
  },
  "line-block-page-bash": {
    description: "The install line under bash, both addresses answering 200 with a company filter's HTML page: the stop shows, the status is not 0, and the Terminal shows no 'syntax error' and no 'command not found' (bash never ran the page).",
    expect: "green",
    phases: [lineStops("bash", "block-page")],
  },
  "line-block-page-zsh": {
    description: "line-block-page-bash under /bin/zsh.",
    expect: "green",
    phases: [lineStops("zsh", "block-page")],
  },
  "line-partial-bash": {
    description: "The install line under bash, both addresses serving the first 200 bytes of the getter and curl exiting 18 (the download dropped): the stop shows, the status is not 0, no Mordecai folder is made, and the getter never ran (its start is a valid #! script).",
    expect: "green",
    phases: [lineStops("bash", "partial")],
  },
  "line-works-bash": {
    description: "The install line under bash, the address serving the working tree's getter (a local archive): a green first install, curl asked for exactly the one address. Guards the working path.",
    expect: "green",
    phases: [lineWorks("bash")],
  },
  "line-works-zsh": {
    description: "line-works-bash under /bin/zsh.",
    expect: "green",
    phases: [lineWorks("zsh")],
  },
  "line-uninstall-blocked": {
    description: "A first install, then the uninstall line with both addresses unreachable: the uninstall stop shows ('so nothing was removed'), the status is not 0, and the app folder and the setup folder's icons are all still there.",
    expect: "green",
    phases: [
      { entry: "get-mordecai", check: "fresh" },
      {
        entry: "line", kind: "uninstall", shell: "bash", curl: "unreachable", curlAsked: [LINE_UNINSTALL_ADDRESS, LINE_UNINSTALL_SECOND_ADDRESS], exitStatus: "nonzero",
        sawInWindow: BOTH_CURL_LINES(LINE_UNINSTALL_STOP), notSaw: ["dialog: ", ...MISREAD_LINE_WORDS],
        keeps: ["package.json", ".git"], setupHas: ["Uninstall Mordecai.command", "Update Mordecai.command"],
      },
    ],
  },
  "line-gestalt-works": {
    description: "The Gestalt line under bash, the address serving the working tree's getter: the install runs with MORDECAI_GESTALT=1 (Copilot Studio is connected as the seventh connector and the answer is remembered). Guards the variant.",
    expect: "green",
    phases: [lineWorks("bash", { kind: "gestalt", gestalt: "added" })],
  },
  "line-second-address-bash": {
    description: "The install line under bash, the raw address unreachable and the second address (the release download) serving the working tree's getter (a local archive): a green first install, curl asked for both addresses in order, and the Terminal shows the first address's curl error line once and no stop.",
    expect: "green",
    phases: [lineSecondUnreachable("bash")],
  },
  "line-second-address-zsh": {
    description: "line-second-address-bash under /bin/zsh.",
    expect: "green",
    phases: [lineSecondUnreachable("zsh")],
  },
  "line-second-address-after-block-page": {
    description: "The install line under bash, the raw address answering 200 with a company filter's HTML page and the second serving the getter: a green first install, both addresses asked in order, bash never ran the page.",
    expect: "green",
    phases: [lineSecond("bash", "block-page")],
  },
  "line-second-address-after-partial": {
    description: "The install line under bash, the raw address serving part of the getter and curl exiting 18, the second serving the getter: a green first install, both addresses asked in order, and the truncated text never ran (no error from a half script).",
    expect: "green",
    phases: [lineSecond("bash", "partial", { notSaw: ["unexpected end of file", "unexpected EOF"] })],
  },
  "line-first-address-only": {
    description: "The install line under bash, the raw address serving the working tree's getter (the second address would also serve): a green first install and exactly one request, to the raw address. Guards the working path: the second address is never asked when the first works.",
    expect: "green",
    phases: [lineWorks("bash", { curlSecond: "serve", curlAsked: [LINE_ADDRESS] })],
  },
  "line-second-address-uninstall": {
    description: "A first install, then the uninstall line with the raw address unreachable and the second serving the uninstaller: both addresses asked in order, the uninstall runs and removes Mordecai, and no stop shows.",
    expect: "green",
    phases: [
      { entry: "get-mordecai", check: "fresh" },
      {
        entry: "line", kind: "uninstall", shell: "bash", curl: "unreachable", curlSecond: "serve", curlAsked: [LINE_UNINSTALL_ADDRESS, LINE_UNINSTALL_SECOND_ADDRESS],
        notSaw: ["Uninstall stopped: couldn't download Mordecai's uninstaller", ...MISREAD_LINE_WORDS], check: "uninstalled",
      },
    ],
  },
};
Object.assign(SCENARIOS, LINE_SCENARIOS);

// ---- The way in, named at each pause and stop (spec #305, ticket #314) ----
// The Terminal line (get-mordecai.sh) and the Update Mordecai icon pass MORDECAI_ENTRY (terminal-line, update-icon) to the installer, and
// every pause and recoverable stop that tells the Manager to run setup again names that way, with the Mordecai folder in quotes. Install-
// Mordecai.command (entry package) sets nothing: every sentence is today's, and none says "Terminal line" (entry-words-package). The
// folder is the sandbox's <home>/Mordecai. Recorded red by #314 on the code before the fix: every sentence said "double-click Install-Mordecai
// again", whatever the way in.
const ENTRY_FOLDER = '\\("[^"\\n]*/Mordecai"\\)';
const TERMINAL_LINE_PHRASE = `paste the Terminal line again, or double-click Install-Mordecai in your Mordecai folder ${ENTRY_FOLDER}`;
const UPDATE_ICON_PHRASE = `double-click Update Mordecai again, or Install-Mordecai in your Mordecai folder ${ENTRY_FOLDER}`;
const ENTRY_TAIL = (phrase) => `The Terminal window shows the details\\. You can fix the problem and ${phrase}: it picks up where it stopped\\.$`;
const BUILD_STOP = "The app didn't build\\.";
// The command line tools pause (git no-tools, Apple's request opens its window): one request, no setup-tool call, the dialog and the Terminal
// both end with the phrase.
const toolsPause = (entry, sentence, more = {}) => ({
  entry, git: "no-tools", xcodeSelect: "opens-window", xcodeInstallCalls: 1, expectStop: TOOLS_DIALOG_TODAY,
  lastSaw: [sentence], sawInWindow: [sentence], lastNotSaw: ["Setup stopped"], noMsCalls: EVERY_MS_VERB, ...more,
});
// The Node.js question on a Mac whose Node.js reports v22: the Manager cancels, so the page is never opened and nothing is downloaded.
const nodePause = (entry, sentence, more = {}) => ({
  ...nodePhase({ entry, dialogs: [{ match: NODE_QUESTION, click: "Cancel", symptom: true }], expectStop: sentence, opened: [], ...NODE_LEFT_NOTHING }),
  noNode: false, node: "v22", ...more,
});
export const ENTRY_SCENARIOS = {
  "entry-words-terminal-stop": {
    description: "The Terminal line with the fake build failing: the stop's dialog ends with the Terminal-line phrase (paste the Terminal line again, or double-click Install-Mordecai in your Mordecai folder, with the folder in quotes), not today's 'double-click Install-Mordecai again'.",
    expect: "green",
    phases: [{ entry: "get-mordecai", env: { FAKE_NPM_FAIL: "build" }, expectStop: BUILD_STOP, stopDialog: [ENTRY_TAIL(TERMINAL_LINE_PHRASE)], noMsCalls: ["app deploy"] }],
  },
  "entry-words-update-icon": {
    description: "A green first install, then the Update Mordecai icon with the fake build failing: the stop's dialog ends with the update-icon phrase (double-click Update Mordecai again, or Install-Mordecai in your Mordecai folder).",
    expect: "green",
    phases: [
      { entry: "get-mordecai", check: "fresh" },
      { entry: "update-icon", env: { FAKE_NPM_FAIL: "build" }, expectStop: BUILD_STOP, stopDialog: [ENTRY_TAIL(UPDATE_ICON_PHRASE)], noMsCalls: ["app deploy"] },
    ],
  },
  "entry-words-terminal-git": {
    description: "The Terminal line on a Mac with no developer tools (git no-tools) and Apple's request opening its window: one xcode-select --install, no setup-tool call, and the dialog and the Terminal both end 'When it finishes, paste the Terminal line again, or double-click Install-Mordecai in your Mordecai folder (...).'",
    expect: "green",
    phases: [toolsPause("get-mordecai", `When it finishes, ${TERMINAL_LINE_PHRASE}\\.`)],
  },
  "entry-words-terminal-node": {
    description: "The Terminal line on a Mac whose Node.js reports v22: the Node.js question ends 'Then paste the Terminal line again, or double-click Install-Mordecai in your Mordecai folder (...).' (the dialog and the Terminal), and the download page is never opened.",
    expect: "green",
    phases: [nodePause("get-mordecai", `Then ${TERMINAL_LINE_PHRASE}\\.`, { sawInWindow: [`Then ${TERMINAL_LINE_PHRASE}\\.`] })],
  },
  "entry-words-terminal-git-old": {
    description: "The Terminal line on a Mac whose Git is 2.20.1 (git old): git init -b main fails, and the Git floor's stop ends 'then paste the Terminal line again, or double-click Install-Mordecai in your Mordecai folder (...).', never 'run setup again' and with no second re-run line.",
    expect: "green",
    phases: [
      {
        entry: "get-mordecai", git: "old",
        expectStop: "Couldn't prepare this folder with Git\\. Mordecai needs Git 2\\.28 or newer, and this computer has Git 2\\.20\\.1\\.",
        lastSaw: [`then ${TERMINAL_LINE_PHRASE}\\.`], lastNotSaw: ["run setup again"], notSaw: ["picks up where it stopped"],
        noMsCalls: ["app init", "app add data-source", "app deploy"],
      },
    ],
  },
  "entry-words-package": {
    description: "Guard: Install-Mordecai.command (no marker) with the build failing, with no developer tools, and with Node.js 22: every sentence is today's ('double-click Install-Mordecai again') and none says 'Terminal line' or names the Mordecai folder.",
    expect: "green",
    phases: [
      { entry: "package", env: { FAKE_NPM_FAIL: "build" }, expectStop: BUILD_STOP, stopDialog: ["The Terminal window shows the details\\. You can fix the problem and double-click Install-Mordecai again: it picks up where it stopped\\.$"], notSaw: ["Terminal line", "in your Mordecai folder"] },
      toolsPause("package", "When it finishes, double-click Install-Mordecai again\\.", { notSaw: ["Terminal line", "in your Mordecai folder"] }),
      nodePause("package", "Then double-click Install-Mordecai again\\.", { notSaw: ["Terminal line", "in your Mordecai folder"] }),
    ],
  },
  "entry-words-held-back": {
    description: "A green first install, then the Update Mordecai icon where the company package source holds a version back (install:E404, a made-up company source): the held-back stop's newest-Mordecai words are the update-icon row's, which has no 'again'.",
    expect: "green",
    phases: [
      { entry: "get-mordecai", check: "fresh" },
      {
        entry: "update-icon", env: { FAKE_NPM_FAIL: "install:E404", npm_config_registry: "https://packages.contoso.invalid/npm/" }, npmLogs: "sandbox",
        expectStop: "Couldn't download the parts the app is built from\\.",
        lastSaw: [words('Run the Terminal line in INSTALL.md (The quickest way) to get the newest Mordecai, or show your IT admin the lines starting with "npm error" in the Terminal window.')],
        lastNotSaw: [words("(The quickest way) again to get the newest Mordecai")],
      },
    ],
  },
};
Object.assign(SCENARIOS, ENTRY_SCENARIOS);

// ---- The recorded app folder is gone (#345, spec #344): the Mac twin of update-icon-moved-folder ----
// The Update icon sets MORDECAI_DIR to the folder it was written in and runs the newest getter, which stops before getting anything
// when that folder is gone, setup recorded one and there is no Mordecai folder in the home folder. Install-Mordecai.command in the moved
// folder updates the app already published and writes the icon again, naming the new place.
const FOLDER_GONE_LINES =
  'Setup stopped: Mordecai isn\'t in "[^"\\r\\n]*/Mordecai" any more\\.\\r?\\n' +
  "If you moved that folder, double-click Install-Mordecai in the folder you moved it to: it updates the app you already published and remembers the new place, so Update Mordecai works again\\.\\r?\\n" +
  "If you deleted it, double-click Uninstall Mordecai, then install Mordecai the way you did the first time\\. If setup then lists an app you published before, choose it to keep its link; otherwise it makes a new app, with a new link\\.";
const NO_INIT_AFTER_INSTALL = { "^app init": 0, "^app deploy$": 1 };
export const MOVED_FOLDER_SCENARIOS = {
  "update-moved-folder": {
    description: "The app folder moved: the Update icon stops before getting anything beyond the getter, with the three lines naming the recorded folder; Install-Mordecai.command in the moved folder updates the app and writes the icon again; the Update icon then updates. No second app init.",
    expect: "green",
    phases: [
      { entry: "get-mordecai", check: "fresh" },
      {
        entry: "update-icon",
        before: "move-folder",
        expectStop: "Setup stopped: Mordecai isn't in ",
        sawInWindow: [FOLDER_GONE_LINES],
        notSaw: ["Using the Mordecai zip", "Putting Mordecai in", "Updating your Mordecai in", ...NO_FIRST_INSTALL_WORDS],
        noMsCalls: EVERY_MS_VERB,
      },
      { entry: "package", folder: MOVED_FOLDER, saw: UPDATE_WORDS, notSaw: NO_FIRST_INSTALL_WORDS, msCallCounts: NO_INIT_AFTER_INSTALL, check: "update" },
      { entry: "update-icon", saw: UPDATE_WORDS, notSaw: [...NO_FIRST_INSTALL_WORDS, ...NO_WEEKLY_QUESTION], msCallCounts: NO_INIT_AFTER_INSTALL, check: "update" },
    ],
  },
};
Object.assign(SCENARIOS, MOVED_FOLDER_SCENARIOS);

// ---- This computer already published Mordecai (#347, spec #344): the Mac twin of zip-second-copy ----
// Install from the zip, then Install-Mordecai.command in a second unzipped copy (folder, unzipped there because it is missing): setup asks
// before it registers a second app, in the choice list, naming the folder it published from; Stop here (the default) ends with "Setup
// cancelled" before the setup tool is fetched: no ms call. Today's red: a second app init.
const SECOND_COPY_FOLDER = "home/Second copy/Mordecai";
export const SECOND_COPY_SCENARIOS = {
  "second-copy": {
    description: "Install from the zip, then Install-Mordecai.command in a second unzipped copy: setup asks before it registers a second app, naming the folder it published from and the Update icon on the desktop; Stop here ends with \"Setup cancelled\" before the setup tool is fetched, with no ms call.",
    expect: "green",
    phases: [
      { entry: "package", check: "fresh" },
      {
        entry: "package",
        folder: SECOND_COPY_FOLDER,
        dialogs: [{ match: "^This computer already published Mordecai", choose: "Stop here", click: "OK" }],
        expectStop: "Setup cancelled\\. Nothing more was changed\\.",
        saw: [
          "This computer already published Mordecai, from the folder [^\\n]*/Documents/Mordecai-\\d+\\.\\d+\\.\\d+\\. Going on makes a second app, with a new link",
          "choose Stop here, then double-click the Update Mordecai icon on your desktop\\.",
        ],
        notSaw: ["==== Getting Microsoft's setup tool", "Setup stopped"],
        noMsCalls: EVERY_MS_VERB,
        msCallCounts: { "^app init": 0 },
      },
    ],
  },
};
Object.assign(SCENARIOS, SECOND_COPY_SCENARIOS);

// ---- A ZIP-route update copied the release's ms.config.json over the Manager's own (#348, spec #344): the Mac twin of
// zip-update-overwrote-config ----
// Install from the zip; the overwrite-config set-up step keeps the app folder's own ms.config.json in the harness folder and copies the
// release's over it; Install-Mordecai.command runs in the same folder. The earlier-publish question offers to put the folder's own file
// back from its Git history, and its default answer does: the line, then an update (no app init, no sharing question) with the folder's
// own ms.config.json, byte for byte. Today's red: the question with no put-back (or, before #347, a second app init).
export const OVERWROTE_CONFIG_SCENARIOS = {
  "update-overwrote-config": {
    description: "Install from the zip, then copy the release's ms.config.json over the app folder's and run Install-Mordecai.command there: the earlier-publish question offers to put back the folder's own file from its Git history; Put back the file and update does, says so, and the run is an update: no app init, no sharing question, ms.config.json as the first install left it.",
    expect: "green",
    phases: [
      { entry: "package", check: "fresh" },
      {
        entry: "package",
        before: "overwrite-config",
        dialogs: [{ match: "^This computer already published Mordecai from this folder", choose: "Put back the file and update", click: "OK" }],
        saw: [
          "This computer already published Mordecai from this folder, but its ms\\.config\\.json, the file that says which app it is, was replaced or removed\\. Setup can put back this folder's own copy of that file and update the app you already published\\.",
          "Everyone who uses it gets this version",
        ],
        sawInWindow: ["Setup put back this folder's own ms\\.config\\.json\\.\\n"],
        notSaw: ["Who else should be able to open it"],
        msCallCounts: { "^app init": 0, "^app deploy$": 1 },
        appFilesAs: { "ms.config.json": OWN_CONFIG_COPY },
        check: "update",
      },
    ],
  },
};
Object.assign(SCENARIOS, OVERWROTE_CONFIG_SCENARIOS);

// ---- A new computer, or a second publisher (#351, spec #344): the Mac twins of second-computer and its stops ----
// Phase 1 publishes from the zip. Then the new-computer set-up step takes away everything that says "this is my app" (the setup folder,
// the app folders, the sign-ins and the icons). Phase 2 runs the Terminal line, which makes a fresh copy in the home folder: after the
// name and environment questions setup lists the apps this account can update (app list), the rule picks the first app in the choice
// list, the words before the download come before the download (app clone, whose stand-in prints "Checking Git Credential Manager..."),
// and the run goes on as an update of that app: no app init in the whole run but phase 1's, the deploy is of the first app on top of its
// Git history, and the upload reaches the stand-in host (firstApp). The wiped setup folder makes one npm ci of the tool (toolReplaced).
// Today's red: a second app init.
const NEW_COMPUTER_QUESTION = "Your account can already update these apps\\. Is one of them the Mordecai you published before, on another computer or with someone else\\?";
const PICK_FIRST_APP = { match: "^Your account can already update these apps", chooseMatch: "^Mordecai \\(last published \\d{4}-\\d{2}-\\d{2}\\)$", click: "OK" };
// The words before the download, then the step line, then the download itself (the stand-in's first line), in that order.
const DOWNLOAD_WORDS_FIRST = `${words("Next, setup downloads Mordecai from Microsoft into this folder. Git may ask you to sign in once more, in a small window named Git Credential Manager.")}[\\s\\S]*${words("==== Downloading Mordecai from Microsoft")}[\\s\\S]*Checking Git Credential Manager\\.\\.\\.`;
const SECOND_COMPUTER = {
  entry: "get-mordecai",
  before: "new-computer",
  dialogs: [PICK_FIRST_APP],
  saw: ["dialog: This sets up your own copy of Mordecai", `dialog: ${NEW_COMPUTER_QUESTION}`, "dialog: Next, setup downloads Mordecai from Microsoft"],
  sawInWindow: [DOWNLOAD_WORDS_FIRST],
  notSaw: ["Who else should be able to open it"],
  msCallCounts: { "^app init": 0, "^app list": 1, "^app clone": 1 },
  firstApp: true,
  toolReplaced: true,
  check: "update",
};
// The stops after a pick: nothing is published, the app folder is as it was before the pick (no ms.config.json, nothing of the other
// app) and the download folder is gone. An app another person shared (FAKE_MS_APPS), on a Mac that published nothing.
const OTHER_APP = '[{"name":"Expense tracker","published":"2026-11-02T10:00:00Z"}]';
const AFTER_A_PICK_STOP = {
  entry: "package",
  dialogs: [{ match: "^Your account can already update these apps", choose: "Expense tracker (last published 2026-11-02)", click: "OK" }],
  noMsCalls: ["app init", "app add data-source", "app deploy"],
  msCallCounts: { "^app clone": 1 },
  appLacks: ["ms.config.json", "ANOTHER-APP.md"],
  tempLacks: ["mordecai-download-*"],
};
const LIST_FAILED_LINE = words("Setup couldn't list the apps your account can update, so it registers a new app.");
export const NEW_COMPUTER_SCENARIOS = {
  "second-computer": {
    description: "A new Mac: publish from the zip, then take away the setup folder, the app folders, the sign-ins and the icons, and paste the Terminal line. Setup lists the apps this account can update, the Manager picks the first app, setup downloads it (the words before the download first) and goes on as an update of that app: no second app init, the deploy is of the first app on top of its history, through the stand-in Git host, and no sharing question.",
    expect: "green",
    phases: [{ entry: "package", check: "fresh" }, SECOND_COMPUTER],
  },
  "second-computer-resume": {
    description: "second-computer where the publish fails after the download (FAKE_MS_FAIL=deploy), then the Terminal line again: no app list, no app clone and no app init, and the sharing question comes.",
    expect: "green",
    phases: [
      { entry: "package", check: "fresh" },
      { entry: "get-mordecai", before: "new-computer", dialogs: [PICK_FIRST_APP], env: { FAKE_MS_FAIL: "deploy" }, expectStop: "Publishing didn't finish\\.", msCallCounts: { "^app init": 0, "^app list": 1, "^app clone": 1 } },
      { entry: "get-mordecai", saw: ["Who else should be able to open it"], msCallCounts: { "^app init": 0, "^app list": 0, "^app clone": 0, "^app deploy$": 1 }, check: "resume" },
    ],
  },
  "second-computer-not-mordecai": {
    description: "A first install where the Manager picks an app another person shared that isn't a copy of Mordecai (FAKE_MS_APPS): the not-a-copy stop, nothing registered or published, the app folder as it was before the pick and the download folder gone.",
    expect: "green",
    phases: [{ ...AFTER_A_PICK_STOP, env: { FAKE_MS_APPS: OTHER_APP }, expectStop: words("Expense tracker isn't a copy of Mordecai, so setup left it as it is and published nothing. Run setup again and choose the Mordecai you published, or Make a new app, with a new link.") }],
  },
  "fault-clone": {
    description: 'A first install where the download of the app the Manager picked fails (FAKE_MS_FAIL=clone): the download stop with "Microsoft said:" and the tool\'s line, never its session ID; nothing registered or published, the app folder as it was and the download folder gone.',
    expect: "green",
    phases: [
      {
        ...AFTER_A_PICK_STOP,
        env: { FAKE_MS_APPS: OTHER_APP, FAKE_MS_FAIL: "clone" },
        expectStop: words("Couldn't download Expense tracker from Microsoft. Run setup again to try once more, or choose Make a new app, with a new link there."),
        lastSaw: [words("Microsoft said: Failed to clone the app's repository: the service returned 404 Not Found (fake, FAKE_MS_FAIL=clone).")],
        lastNotSaw: ["Session ID"],
      },
    ],
  },
  "fault-list": {
    description: 'fresh where the list of apps fails (FAKE_MS_FAIL=list): one line with "Microsoft said:", then one registration, and the run finishes as a first install.',
    expect: "green",
    phases: [
      {
        entry: "package",
        env: { FAKE_MS_FAIL: "list" },
        sawInWindow: [`${LIST_FAILED_LINE}\\s+${words("Microsoft said: Failed to list apps: the service returned 503")}[\\s\\S]*==== Registering Mordecai`],
        notSaw: [NEW_COMPUTER_QUESTION],
        msCallCounts: { "^app list": 1, "^app init": 1 },
        check: "fresh",
      },
    ],
  },
};
Object.assign(SCENARIOS, NEW_COMPUTER_SCENARIOS);

// ---- The one Mac listing: which macOS CI step runs which scenarios, and with which exit code ----
// Every Mac CI step is `run_one <name> <code>` lines, exactly its group's, in this order (.github/workflows/ci.yml, job mac-installer); a
// group of its own is a step of its own, so a red one never hides another. The exit code follows the scenario's verdict (0 green, 1 red),
// so a fix ticket that turns a scenario green changes its code here and its line in ci.yml. `windows` ties a group to its Windows twins in
// scenarios.ps1 (the helper and list that make them, and the Mac scenarios that have none). mac-selftest.mjs holds all of it in one check;
// a later ticket adds a group entry here, its step in ci.yml, and writes no check.
const ciCodes = (names) => Object.fromEntries(names.map((n) => [n, SCENARIOS[n].expect === "red" ? 1 : 0]));
export const CI_GROUPS = [
  { step: "The eight scenarios", scenarios: ciCodes(["fresh", "update", "update-icon-older", "gestalt-added", "uninstall", "fault-build", "desktop-unwritable", "uninstall-icon-quarantine"]), windows: null },
  { step: "The upload scenarios (#214)", scenarios: ciCodes(Object.keys(UPLOAD_SCENARIOS)), windows: { helper: "Add-UploadScenario", list: "$Upload", macOnly: [] } },
  { step: "The Git scenarios (#320)", scenarios: ciCodes(Object.keys(SCENARIOS).filter((n) => !(n in TOOLS_SCENARIOS) && !(n in ENTRY_SCENARIOS) && SCENARIOS[n].phases.some((p) => p.git !== undefined))), windows: null },
  { step: "The Git and Apple tool scenarios (#362)", scenarios: ciCodes(Object.keys(TOOLS_SCENARIOS)), windows: null },
  { step: "The Git Credential Manager scenarios (#369)", scenarios: ciCodes(Object.keys(GCM_SCENARIOS)), windows: { helper: "Add-GcmScenario", list: "$Gcm", macOnly: ["gcm-none", "gcm-none-tool-fails", "gcm-declined", "gcm-fetch-missing", "gcm-fetch-mismatch", "gcm-fetch-no-chip-line", "gcm-fetch-short-hash", "gcm-fetch-bad-archive", "gcm-fetch-not-a-program", "gcm-fetch-other-version", "gcm-own-broken", "gcm-own-outdated"] } },
  { step: "The connector action scenarios (#318)", scenarios: ciCodes(Object.keys(CONNECTOR_ACTION_SCENARIOS)), windows: { helper: "Add-ConnectorActionScenario", list: "$ConnectorAction", macOnly: [] } },
  { step: "The Node.js scenarios (#364)", scenarios: ciCodes(Object.keys(NODE_SCENARIOS)), windows: null },
  { step: "The certificate scenarios (#339)", scenarios: ciCodes(Object.keys(CERT_SCENARIOS)), windows: { helper: "Add-RouteScenario", list: "$Cert", macOnly: [] } },
  { step: "The sign-in and register fault scenarios (#342)", scenarios: ciCodes(Object.keys(FAULT_SCENARIOS)), windows: null },
  { step: "The sharing scenarios (#301)", scenarios: ciCodes(Object.keys(SHARE_SCENARIOS)), windows: { helper: "Add-ShareScenario", list: "$Share", macOnly: ["share-link"] } },
  { step: "The proxy scenarios (#379)", scenarios: ciCodes(Object.keys(PROXY_SCENARIOS)), windows: null },
  { step: "The npm scenarios (#333)", scenarios: ciCodes(Object.keys(NPM_SCENARIOS)), windows: { helper: "Add-RouteScenario", list: "$NpmStops", macOnly: [], windowsOnly: ["npm-app-control"] } },
  { step: "The Mac line scenarios (#315, #316)", scenarios: ciCodes(Object.keys(LINE_SCENARIOS)), windows: null },
  { step: "The entry words scenarios (#314)", scenarios: ciCodes(Object.keys(ENTRY_SCENARIOS)), windows: null },
  { step: "The proxy upload scenarios (#382)", scenarios: ciCodes(Object.keys(PROXY_UPLOAD_SCENARIOS)), windows: { helper: "Add-RouteScenario", list: "$ProxyUpload", macOnly: [] } },
  { step: "The moved app folder scenario (#345)", scenarios: ciCodes(Object.keys(MOVED_FOLDER_SCENARIOS)), windows: null },
  { step: "The second copy scenario (#347)", scenarios: ciCodes(Object.keys(SECOND_COPY_SCENARIOS)), windows: null },
  { step: "The overwritten ms.config.json scenario (#348)", scenarios: ciCodes(Object.keys(OVERWROTE_CONFIG_SCENARIOS)), windows: null },
  { step: "The new computer scenarios (#351)", scenarios: ciCodes(Object.keys(NEW_COMPUTER_SCENARIOS)), windows: null },
  { step: "The account question scenarios (#358)", scenarios: ciCodes(Object.keys(ACCOUNT_SCENARIOS)), windows: { helper: "Add-RouteScenario", list: "$Accounts", macOnly: [] } },
];
