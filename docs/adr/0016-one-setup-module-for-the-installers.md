---
status: accepted (owner, 2026-12-10; issue #96)
---

# One setup Module for the installers, with a host of two members, frozen names and a manifest

Setup and the weekly check move into one deep Module that every installer route runs. The Module talks to the computer only through a host with two members: dialogs, which asks the Manager, and exec, which runs programs. Windows and the Mac are data tables inside the Module, not Adapters. The file names and environment-variable names that installed copies and getters call by are frozen, and everything setup puts outside the app folder is listed in a manifest the uninstallers read.

## Context

- Three installers carry the same flow: the PowerShell route (`scripts/install/install-windows.ps1`), the route without PowerShell (`install-windows.cmd`, which runs `install-windows.mjs`) and the Mac's (`install-mac.sh`). Every fix to the flow lands three times, and the three drift apart.
- A copy installed today calls files of the next release by name (the Update Mordecai icon, the getters, the uninstallers' check that a folder is Mordecai's), and a getter published from main runs every older release's installer. A renamed file or environment variable breaks every installed copy at its first update.
- The uninstallers remove what fixed lists in each of them name. A file setup adds that a list forgets stays on the Manager's computer, and no test sees it.
- Microsoft's setup tool needs its environment changed and Git and npm need theirs left alone: since 1.13.3 the tool runs with its colour setting (FORCE_COLOR=1), so its error line can be found, and since #100 it runs without CI, which makes it refuse every call but `--version`.

## Decision

### The setup Module's Interface

One function takes a request and a host and returns an exit code.

- **The request:**
  - the task: `setup` or `check` (the weekly check);
  - the platform: `windows` or `mac`;
  - the app folder;
  - the environment variables;
  - for the check task, whether a window is open to ask in (the ask flag).
- **The exit code:** setup: 0 when it finished or the Manager cancelled, 1 when it stopped. check: 0 in every case (offline, a failed call, Later, Update now) except the dialogs failure, which is 1.
- **The host** has two members, each one function. Each is a Seam with more than one Adapter:
  - **dialogs** (the Manager Seam) takes a dialog and returns an answer. A dialog has a stable id, its text, one or two buttons (the first is the main one), an optional caution tone, and either an optional text field with a default or options to choose from. The answer is the button pressed (none for Cancel), plus the typed text or the chosen option. A text field starts out holding its default, so an empty answer comes back as the default (the empty text when it has none), and no option chosen comes back as the first option; no Adapter cleans an answer. A one-button dialog in the caution tone is a message (a stop, a warning), and without it a pause: a window waits for its button either way, while the console prints a message the way today's route without PowerShell prints a stop or a warning, reads nothing, and waits for Enter only at a pause. The Interface's full text is at the top of `scripts/install/setup/dialogs.mjs`, with the console Adapter, and `tests/tools/dialogs.test.mjs` holds the Adapters to one contract in the gate. Adapters: winforms (a small PowerShell helper, which falls back to console once when it can't start), console, osascript, and scripted for tests (`tests/installer/scripted-dialogs.mjs`), answering by dialog id.
  - **The dialogs failure:** when no window can be shown, dialogs answers with a failure that is never Cancel; on the console, the input ending before an answer is this failure. The setup task then stops with "No window could open" and exit code 1. The check task exits 1 and shows nothing.
  - **exec** (the programs Seam) takes a command and returns a result, synchronously. A command has a program, its arguments, an optional working folder, a mode (`show` shares the window, `quiet` shows nothing, `capture` returns the output), optional input, and optional changes to the program's environment. The result is ok or not, plus the captured output. The Interface's full text is at the top of the real Adapter, `scripts/install/setup/exec.mjs`. Adapters: real, and routing (`tests/installer/routing-exec.mjs`), the tests' stand-in, which never starts the real npm or Microsoft's real setup tool.
- **Environment changes** are part of exec's Interface, an addition to #96's list: a string sets a variable for that one command and null removes it (on Windows in any letter case). The next command sees the environment unchanged. So the setup tool's calls go without CI and with its colour setting, and Git and npm see the environment as it is.
- **Arguments arrive as written.** Each argument reaches the program as one argument, spaces, quotes, percent signs and accented letters included, through a batch file such as `npm.cmd` too. No argument may hold a line break, a carriage return or a NUL, on any computer and with either Adapter: cmd.exe ends a command at a line break, so such a command is not ok and nothing starts. The real Adapter owns this rule and the modes (`unstartable`, `modeOf`), and the routing Adapter applies them before any of its own, so a test through the routing exec sees what the Manager's computer would.
- **One contract holds both exec Adapters.** `tests/tools/exec.test.mjs` runs the same cases against the real Adapter and against the routing Adapter's pass-through, in the gate, on Linux and on Windows.
- **The cleaning rule** for what a Manager types (the app name, the environment id, email addresses) lives in the Module and applies to the answer, never in an Adapter.
- **Windows and the Mac are data tables** inside the Module: paths, icon text, the scheduler text, the Desktop lookup and the words that differ. Both Windows routes share the Windows table and differ only in their dialogs Adapter.

### Frozen file names

These names stay as they are. Each is called by name by an installed copy, a getter, or an uninstaller recognising an app folder:

| Name | Who calls it by this name |
|---|---|
| `Install-Mordecai.cmd`, `Install-Mordecai.command` | the Manager's double-click; each uninstaller recognises an app folder by its own one |
| `Get-Mordecai.cmd` | the published getter; the Update Mordecai icon on Windows runs the app folder's copy |
| `Uninstall-Mordecai.cmd` | the Uninstall Mordecai icon on Windows is a copy of it |
| `package.json` (in the app folder) | both uninstallers recognise an app folder by it |
| `scripts/install/install-windows.cmd` | the Windows launcher: `Get-Mordecai.cmd` calls it in the downloaded copy |
| `scripts/install/install-windows.ps1` | getters from 1.13.3 and earlier run it; it stays as a forwarder of at most six lines, and the Windows uninstaller recognises an app folder by it |
| `scripts/install/install-mac.sh` | the Mac getter runs it; the Mac uninstaller recognises an app folder by it |
| `scripts/install/get-mordecai.sh` | the Mac's Update Mordecai icon fetches it from GitHub by this path |
| `scripts/install/get-mordecai.ps1` | Update Mordecai icons installed before 1.13.1 fetch it from GitHub by this path |
| `scripts/install/uninstall-mac.sh` | the Uninstall Mordecai icon on the Mac is a copy of it |
| `scripts/install/setup/entry.mjs` | the Module's entry: the getter runs the launcher only when the downloaded release has it |

In the setup folder (`%LOCALAPPDATA%\MordecaiSetup` on Windows, `~/.mordecai-setup` on the Mac):

- the settings files `app-dir`, `installed-version`, `repo`, `branch`, `gestalt`, `check-updates` and `share-later` (platform: both; the word `yes` says sharing is still open, #295, and a Manager writes it with a line break after it, so it is read as `gestalt` is: first line, trimmed). Their bytes stay today's: UTF-8 without a byte-order mark, one trimmed line, no newline at the end;
- the icons `Update Mordecai.cmd` and `Uninstall Mordecai.cmd` on Windows, `Update Mordecai.command` and `Uninstall Mordecai.command` on the Mac;
- `manifest` (below).

The weekly check is the Windows task "Mordecai update check" and the Mac's launchd label `com.mordecai.update-check`.

### Frozen environment-variable names

They form the contract between a getter from main and a release's installer, and the installer harness's Seams. Each keeps its name and meaning:

- read by today's shells: `MORDECAI_ARCHIVE`, `MORDECAI_BRANCH`, `MORDECAI_CLI_PACKAGE`, `MORDECAI_DIR`, `MORDECAI_GESTALT`, `MORDECAI_REPO`, `MORDECAI_SETUP_DIR`, `MORDECAI_SHORTCUT_DIR` and `MORDECAI_TASK_NAME`;
- added with their first reader: `MORDECAI_DIALOGS` (the dialogs Adapter a shell picked), `MORDECAI_LATEST` (stands in for the latest-release lookup), `MORDECAI_GETTER` (where the Update launcher fetches the getter from) and `MORDECAI_ENTRY` (how this run of setup started, so a stop names the way the Manager came in; spec #305, #312, #313 and #314). Windows: `get-mordecai` and `get-mordecai-update`, set by Get-Mordecai.cmd and read by both Windows routes (`install-windows.cmd` and `install-windows.mjs`, and `install-windows.ps1`). Mac: `terminal-line` or `update-icon`, set by the Mac getter and read by the Mac installer's stops and pauses. Install-Mordecai sets nothing; empty, unknown, no marker or the other platform's value gives today's words. Also `MORDECAI_SIGN_IN_SECONDS` (a harness Seam, as `MORDECAI_ARCHIVE` is: a whole number from 1 to 600 shortens the sign-in's time limit, which nothing can lengthen; read by the setup Module; spec #354, #355).

`MORDECAI_MS_CALL` and `MORDECAI_UNINSTALL_COPY` are not frozen: each is set and read inside one script.

### The manifest

- A file named `manifest` in the setup folder: UTF-8 without a byte-order mark, one entry per line, each line ending in a line feed. An entry is its kind, one space, and its value, which is the rest of the line and may hold spaces.
- Four kinds:
  - **setup**: a file or folder in the setup folder, named relative to it;
  - **icon**: an icon, by absolute path;
  - **tree**: a folder listed whole, by absolute path. It goes through the uninstallers' existing "only what is provably Mordecai's" guards;
  - **check**: a scheduled check, by the Windows task name or the Mac's launchd label (the uninstaller derives the launchd file's path from the label).
- **The entry comes first:** setup appends an entry before it writes the file or makes the call that registers the check, so a stopped run's partial footprint is listed too. An entry already listed is not added again.
- One writer in the Module does everything setup puts outside the app folder and every check registration, so nothing it writes goes unlisted.
- Both uninstallers remove what the manifest lists plus today's lists. Today's lists stay as the fallback for copies installed before the manifest and never grow again. An uninstaller skips a line whose kind it doesn't know.
- **Amended (2026-12-10, #326):** until the manifest exists, today's lists grow. Each new name setup puts in the setup folder joins its platform's uninstaller list in the change that first writes it: on Windows, the Node.js fallback's `node-version`, `node`, `node-unpack` and `node-download.zip`, with `npm-error.txt` and `git-error.txt`, which setup already wrote there; on a Mac, setup's own Git Credential Manager's `gcm-version`, `gcm`, `gcm-unpack` and `gcm-download.tar.gz` (#375), and the same Node.js names as Windows with the Mac's file, `node-version`, `node`, `node-unpack` and `node-download.tar.gz` (#367). `share-later` (spec #295, platform `both`) joins the Windows uninstaller's list with the change that first reads it (#298) and the Mac's with the Mac change. "Never grow again" applies from the day the manifest lands.

## Considered options

- **A JSON manifest.** Rejected: the uninstallers stay native (cmd and the Mac's bash 3.2), because they run when Node may be gone, and a line of a kind and a value is what they read without a parser.
- **Windows and the Mac as Adapters of a platform Interface.** Rejected: what differs is data (paths, words, scheduler text). As tables, the flow stays in one place and a step changes once.
- **An exec that returns a promise.** Rejected: the flow is one step after another, and the setup tool shares the window while it signs in. A synchronous exec keeps each step a straight line, and every caller, a test included, sees the same result.
- **The Module setting process.env itself.** Rejected: a change made for the setup tool would reach Git and npm on the next call. Changes carried by the command end with it.
- **Keeping three installers and testing each.** Rejected: three copies of every fix, and the harness can only run them one at a time.

## Consequences

- The shells keep only the bootstrap: the route check, Git and Node, and the Node 24 check. The flow, its words and the uninstall list live in one Module.
- Renaming a frozen file or environment variable breaks installed copies. The installer lint freezes the names listed here (#175); a new name joins the list with its first reader.
- Tests drive the Module through its Interface: a request, scripted dialogs and the routing exec. They assert on what the Manager and the computer observe: the words, the buttons, the exit code, the programs run, the files written and the manifest. The contract suite keeps the real Adapters to the same Interface as the stand-ins.
- The routing exec reuses the installer harness's stand-ins: the stand-in setup tool (`tests/installer/fake-ms`, laid by `layFakeMs` in `tests/installer/mac-harness.mjs`) and the stand-in npm's rules (`npmAnswer` in `tests/installer/fake-npm.mjs`). One set of rules serves both.
