// The Mac installer harness's scenarios (node tests/installer/mac-run.mjs --scenario <name>; --list prints them). Each is one or
// more phases run one after another in the same sandbox. A phase:
//   entry       get-mordecai  the Terminal line: scripts/install/get-mordecai.sh as text, handed to `bash -c`, with MORDECAI_ARCHIVE = a zip of
//                             this working tree (the getter's one test seam, as Get-Mordecai.cmd has)
//               package       Install-Mordecai.command in the release unzipped to Documents (unzipped on first use)
//               update-icon   the Update Mordecai.command the installer left in the setup folder; the curl stand-in serves the getter
//                             from the working tree for the one address the icon asks for, at the repository and branch the setup folder records
//               uninstall     the Uninstall Mordecai.command the installer left in the setup folder
//   env         more environment for the installer (MORDECAI_GESTALT, FAKE_MS_FAIL, FAKE_NPM_FAIL, ...)
//   before      weekly-check: what the sandbox needs before the entry runs. The runs decline the weekly check (the harness never clicks
//               "Check weekly"), so the uninstall phase puts one in place first: the launch agent file and the script it runs
//   check       fresh | update | uninstalled: what must be true afterwards (mac-harness.mjs: testInstall, testUninstalled)
//   gestalt     none (default) | added | failed | kept | remembered: what the run must have done about Copilot Studio
//   saw/notSaw  regexes the dialogs and the Terminal of this run must (not) show (a dialog is shown as "dialog: <its text>")
//   keeps       files and folders of the app folder this phase must leave as they were, and its Git history
//   noMsCalls   setup-tool verbs this run must never have reached
// A scenario with realBuild = true always runs the real npm install and vite build (--real-build runs any scenario that way).
// expect is what the scenario says today: green, or red with the symptom (expectSymptom, a regex) a Manager sees.
// Every phase is also held to testMsConsole: signing in, registering and adding a connector ran with standard output on the Terminal.

// Dialog answers (install-mac.sh, window title "Mordecai setup"): the first rule whose match fits the dialog's text. `match` is a
// regex source; the osascript stand-in reads them from the phase's rules file. Never "Open Mordecai", "Open download page" or
// "Check weekly": the stand-in refuses them. These are the Windows harness's rules (scenarios.ps1 $SetupDialogs) for the same words.
export const SETUP_DIALOGS = [
  { match: "^Setup stopped\\.", click: "OK", symptom: true },
  { match: "^This sets up your own copy of Mordecai", click: "Start" },
  { match: "^Publish Mordecai", click: "Update" },
  { match: "^Mordecai needs ", click: "Cancel", symptom: true },
  { match: "^Your Mac needs Apple's command line tools", click: "OK", symptom: true },
  { match: "^Next, a browser opens", click: "OK" },
  { match: "^What should the app be called", fill: "Mordecai", click: "OK" },
  { match: "^Did your IT admin give you an environment ID", fill: "", click: "OK" },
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
export const ENTRIES = ["get-mordecai", "package", "update-icon", "uninstall"];
export const BEFORES = ["weekly-check"];
export const CHECKS = ["fresh", "update", "uninstalled"];

// What an update must show (install-mac.sh's dialog), and what it must never show: the first install's welcome and its sharing question
// (the Windows harness's $NoFirstInstallWords), and the weekly question, which a Manager who said no is never asked again. Without these
// an update taken for a first install, or one that asks again, would still end green: the dialog rules answer both.
const UPDATE_WORDS = ["dialog: Publish Mordecai", "Everyone who uses it gets this version"];
const NO_FIRST_INSTALL_WORDS = ["Who else should be able to open it", "This sets up your own copy"];
export const NO_WEEKLY_QUESTION = ["Check for new versions of Mordecai each week"];
const NO_COPILOT_STUDIO_WORDS = ["Copilot Studio", "Gestalt"];

export const SCENARIOS = {
  fresh: {
    description: "First install with the Terminal line (get-mordecai.sh to bash -c), the release zip of this working tree, the real npm install and build on this Mac.",
    expect: "green",
    realBuild: true,
    phases: [{ entry: "get-mordecai", notSaw: NO_COPILOT_STUDIO_WORDS, check: "fresh" }],
  },
  update: {
    description: "fresh with the fake build, then the Update Mordecai icon (Update Mordecai.command, which fetches the getter through the curl stand-in): an update that keeps the registered app.",
    expect: "green",
    phases: [
      { entry: "get-mordecai", check: "fresh" },
      {
        entry: "update-icon",
        saw: UPDATE_WORDS,
        notSaw: [...NO_FIRST_INSTALL_WORDS, ...NO_WEEKLY_QUESTION],
        keeps: ["ms.config.json", "gestalt.config.json", "generated", ".git"],
        noMsCalls: ["app init", "app add data-source"],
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
  "fault-build": {
    description: "fresh with the fake build told to fail (FAKE_NPM_FAIL=build): the run must end red, with the Manager's words.",
    expect: "red",
    expectSymptom: "^Setup stopped: The app didn't build",
    phases: [{ entry: "get-mordecai", env: { FAKE_NPM_FAIL: "build" }, check: "fresh" }],
  },
};
