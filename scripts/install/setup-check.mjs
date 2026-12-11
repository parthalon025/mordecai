// The installers' checks that read files, JSON or the setup tool's error output, which bash 3.2 on a Mac can't do: whether
// the setup folder holds the right one of Microsoft's setup tools, whether the generated folder fits package.json, whether
// `ms auth status --json` says someone is signed in (and as which account), whether gestalt.config.json names an agent, the
// one line of what the setup tool said when a call failed, why setup's upload (git push) failed, and whether Git is too old.
// install-windows.ps1 and install-mac.sh run it with node; install-windows.mjs imports it. The installer lint
// (tests/lint/installer.mjs) runs the same functions on the repository and proves them on fixtures.
//
//   node scripts/install/setup-check.mjs tool <setup folder> <package spec> [<lock folder>]
//     The lock folder (scripts/install/cli) holds the package.json and package-lock.json that pin the tool and every part
//     it uses, at versions at least 7 days old, so a company package feed has them all. With it, the setup folder must
//     hold exactly that tree (npm's own record of what it installed, node_modules/.package-lock.json); a tool already
//     there that matches stays as it is. Without it (MORDECAI_CLI_PACKAGE names another tool), the spec is installed as is.
//     0  the setup folder holds that tool
//     1  it doesn't: install it with npm install --prefix <setup folder> <spec>. A different tool found there has been
//        removed (only its node_modules, package.json and package-lock.json; the installer's own files beside them stay).
//     2  a different tool is there and couldn't be removed, or the lock couldn't be copied into the setup folder
//     3  it doesn't, and the lock folder's package.json and package-lock.json are now in the setup folder: install it
//        with npm ci --prefix <setup folder>. A different tool was removed, as with 1.
//     4  the lock folder is missing, unreadable, or doesn't pin the tool the spec names (what is wrong is printed): this
//        copy of Mordecai is incomplete or was changed, so nothing is installed
//   node scripts/install/setup-check.mjs sdk <app folder>
//     First converts the generated folder's imports of an SDK Microsoft renamed (SDK_RENAMES) when package.json
//     lists the new name and not the old one, and says so. An update keeps generated/, so a copy connected by an
//     earlier setup tool still imports the old name. Then:
//     0  every Microsoft package the generated folder imports is one package.json depends on
//     1  it isn't: each such import is printed (only a fresh start gets past that)
//     2  a file couldn't be written (in use, or read-only): the conversion is safe to run again
//   node scripts/install/setup-check.mjs actions <app folder>
//     Does the generated folder still hold every action Mordecai calls? A Power Platform data policy can make Microsoft's setup tool
//     leave single actions out of the connector code it writes, and it still exits 0. The list is src/lib/connector-actions.json (the
//     actions, per generated client; tests/lint/check.mjs holds it to the source and to the committed connector code). A method counts as
//     present when its client file declares it as a static method; a client whose client file is absent is skipped.
//     0  every listed action is there: nothing is printed
//     1  some are missing: the words are printed, one line a missing action (BLOCKED_ACTIONS_SHOWN, then a count) and whose move it is
//     2  it can't tell (the list or a client file can't be read, a client file declares no static method at all, anything else):
//        one line is printed and setup goes on. Never node's own 1 for an error.
//   node scripts/install/setup-check.mjs actions-connectors <app folder> [<connector id> ...]
//     0  no connector (of the ids given, when any) has a missing action; 1  those that do are printed, one id a line;
//     2  it can't tell (nothing is printed). An update connects those connectors once more (actions-again, actions-again-failed).
//   node scripts/install/setup-check.mjs actions-again <connector id> | actions-again-failed <connector id>
//     0  the sentence before connecting that connector once more, or the one when that failed, is printed
//   <ms auth status --json> | node scripts/install/setup-check.mjs auth
//     0  signed in, or the text doesn't say (the tool's own exit code decides then)
//     1  the tool says nobody is signed in. Microsoft's cmr-cli 1.1.0 exits 0 either way and says it in this JSON;
//        an earlier tool exited 1 when signed out.
//   node scripts/install/setup-check.mjs gestalt <app folder>
//     0  gestalt.config.json names the organization's agent (a schema name, the rule in src/lib/gestalt.ts)
//     1  it doesn't: the file is missing, empty or garbled. Ask Gestalt stays off until it is filled in and the app
//        is published again, whether or not Copilot Studio is connected.
//   <what ms printed on its error stream> | node scripts/install/setup-check.mjs error-line
//     0  the line a stop adds after "Microsoft said:" is printed (errorLine below)
//     1  the text holds no such line: nothing is printed, and the stop says only its own words
//   <ms auth status --json> | node scripts/install/setup-check.mjs account
//     0  the account accountState names (the active one) is printed, for the words before the upload and the stops' account sentences
//     1  it names none: the words say "the same work or school account you used at the start"
//     3  more than one account is held and none is chosen (accountState below: several)
//   node scripts/install/setup-check.mjs account-words <named|unnamed|several|logout-failed> [<account>]
//     0  the question before registering is printed (accountWords): its paragraphs one a line, an empty line, then its options one
//        a line (none for several and logout-failed); 2  usage (an unknown kind)
//   node scripts/install/setup-check.mjs account-tail connect [<account>]
//     0  the connector stop's account sentence is printed (accountTail below), for after the shell's connector sentence; 2  usage
//        (an unknown step, or none). ms-stop takes --account <account> for the register stop's account sentence (the sign-in stop's names
//     no account).
//   <what git push printed on its error stream> | node scripts/install/setup-check.mjs git-retry [<kinds already tried>]
//     0  setup uploads once more (uploadRetry below): "<kind> <seconds to wait> <line to show>" is printed, the kind "sign-in"
//        (the host refused a sign-in and no sign-in window was closed) or "check-timeout" (a check on Microsoft's side timed
//        out). The kinds already tried come as words or as one list; each kind runs once a run
//     1  it doesn't: stop
//   node scripts/install/setup-check.mjs mac-line <owner/name> <install|gestalt|uninstall>
//     0  the Mac's pasted Terminal line of that kind for that repository is printed (macLine): the one text every published copy
//        (the guide, the README, the Mac scripts' headers, each release's notes) must equal; 2  usage (nothing but the usage is printed)
//   <what git push printed on its error stream> | node scripts/install/setup-check.mjs upload-stop [<account>]
//     0  the stop's words are printed: why the upload stopped, whose move it is, and "Git said:" with the line (uploadStop); the
//        proxy or script sentence by the stop choice, from this run's proxy variables and, only when it needs them, the computer's
//   node scripts/install/setup-check.mjs upload-words <first|update> <window> [<account>]
//     0  the words before the upload are printed, one paragraph a line (uploadWords): <window> as the advice names it ("the
//        black window", "the Terminal window"), <account> the one setup signed in with
//   <the app's own link on line 1, then what the link call printed on standard output> | node scripts/install/setup-check.mjs share-link <exit-code>
//     0  a share link was made (shareLink: the call exited 0 and printed a web address that is not the app's own link): the first such
//        address is printed
//     1  none was: nothing is printed. The exit code is the link call's, read on the line right after it, digits only
//   <the typed addresses on line 1, Microsoft's line on line 2> | node scripts/install/setup-check.mjs share-stop <link|people> <ps|node|mac>
//     0  the stop for a refused share is printed (shareStop): paragraphs a blank line apart, "Microsoft said:" only when line 2 is not
//        empty (the route passes it only when the call failed), the window phrase from ROUTE_WORDS (none for node: its stop is printed
//        in the window itself). Line 1 is the cleaned list of addresses for people
//     2  an unknown kind or route (the usage)
//   node scripts/install/setup-check.mjs share-offer
//     0  the offer after a refused link is printed: the question on line 1, the button's label on line 2
//   <the typed addresses on line 1> | node scripts/install/setup-check.mjs share-closing <link|people|just-me|failed|update|update-people|update-failed> <1|0> <before|after>
//     0  the sentence before the link (before) or the paragraph after it (after) is printed (shareClosing); nothing is printed when that
//        part is empty. <1|0> says whether there is any link at all: with 0 the sentence before is empty. 2  an unknown state or word
//   node scripts/install/setup-check.mjs share-state <made|none> <people|none> <failed|ok> <first|update>
//     0  the state of the run is printed (shareState): link when a link was made, else people when people were shared with, else failed
//        when a share was refused, else just-me (first install) or update; an update adds the "update-" prefix to people and failed.
//        The four words are what the run did: a link made, people shared with, a share refused, a first install or an update. 2  usage
//   Everything a Manager or Microsoft can type travels on standard input, never on the command line, and never as JSON; the command
//   lines hold fixed words and digits only.
//   node scripts/install/setup-check.mjs updates-words <question|warning|closing> <windows|mac> <setup folder> <program>
//     The last step's words (updatesWords below), from the state of each part on standard input, one line a part: "files=made",
//     "desktop=denied", "weekly=declined"; a line "<part>.said=<what the platform said>" adds the one line it said. The parts are
//     files, programs (Start menu, Windows only), desktop and weekly; the states made, denied, missing, failed, and for weekly also
//     declined and not-offered. <program> is the one that writes (powershell.exe, node.exe), as the warning asks IT to allow it.
//     0  the words are printed (closing: the update sentence, then the Uninstall sentence, one a line; a place named by its folder
//        puts that path on its own line)
//     1  there are none: no failure to warn about, or no weekly question to ask (the setup folder's files failed)
//     2  the arguments or a part state are not ones this knows
//   <git --version> | node scripts/install/setup-check.mjs git-floor [<windows|mac> <entry> <folder>]
//     Asked only after `git init -q -b main` failed.
//     0  Git is older than GIT_FLOOR: the stop that names both versions is printed (gitFloorStop below); it ends with the entry's way
//        in (the re-run table) when <entry> names one, else "then run setup again."
//     1  it isn't, or the text names no version: nothing is printed, and the stop keeps its own words
//   node scripts/install/setup-check.mjs gcm-stop <windows|mac> <missing|not-set-up|wont-start|download|mismatch|unchecked|unpack|wont-run> [<curl exit code>]
//     0  the Git Credential Manager stop for that platform and kind is printed (gcmStop below); it ends at whose move it is. The last
//        five are the Mac's own download's (#376). mac download with curl's exit code follows the stop choice (gcmDownloadStop, #383):
//        the proxy or script sentence when the download couldn't connect through a proxy or with a proxy script, else the stop as it was
//     1  a platform or kind it doesn't know: nothing is printed
//   node scripts/install/setup-check.mjs gcm-macos <what sw_vers -productVersion printed>
//     Asked on a Mac without Git Credential Manager, after setup's own copy is found missing or unusable and before the download
//     question and any download (#376).
//     0  the macOS is older than GCM_MACOS_FLOOR: the too-old stop, naming the version, is printed (gcmMacosStop below)
//     1  it isn't, or the text names no version: nothing is printed, and setup goes on to the question
//   node scripts/install/setup-check.mjs gcm-ask <mac> <missing|replace>
//     0  the first paragraph of the Mac's Git Credential Manager download question for that cause is printed (gcmAsk below)
//     1  a platform or cause it doesn't know: nothing is printed
//   node scripts/install/setup-check.mjs gcm-state
//     Run on every run, after the Node.js check and before "Getting Microsoft's setup tool": is Git Credential Manager ready, the
//     setup tool's way (gcmState below), in this run's environment (per-process Git settings count)?
//     0  one word: ready, missing, wont-start, or not-set-up, a space and the helper value for the program found (never one it read)
//     1  anything went wrong: no word. Every route acts only on exit 0 with a known word (gcmReading); anything else, node's own 1
//        on a crash and the usage's 2 too, means go on as today (the setup tool's own check still stands behind it)
//   node scripts/install/setup-check.mjs gcm-helper <full path>
//     0  the helper value Git is given for that program is printed: !'<full path>', each ' written as '\''
//     1  no path, or one on more than one line: nothing is printed
//   <what ms printed on its error stream> | node scripts/install/setup-check.mjs gcm-said <windows|mac>
//     Asked only after `app init` failed.
//     0  the tool refused with one of its five Git Credential Manager sentences: the stop that replaces the Copilot Managed Runtime
//        sentence is printed (gcmSaid below)
//     1  it didn't, or anything went wrong: nothing is printed, and the stop keeps its own words
//   <what ms printed on its error stream> | node scripts/install/setup-check.mjs blocked-tool [<setup folder as shown>]
//     Asked only after the tool's start check failed. The folder is as a person is shown it (setupFolderShown: MORDECAI_SETUP_DIR as set,
//     else %LOCALAPPDATA%\MordecaiSetup; no argument gives that too).
//     0  Windows refused to start the tool (no red print, a line starting "This program is blocked by group policy"): the stop's words are
//        printed (blockedToolStop below), paragraphs a blank line apart. The shell puts "Setup stopped: " before and its closing after
//     1  it didn't, or anything went wrong: nothing is printed, and the stop keeps its own words
//   node scripts/install/setup-check.mjs npm-log <since> <command word> <setup folder>
//     After an npm call failed: finds npm's debug log of the call that started at <since> (ms since 1970) with that command word
//     ("ci", "install") in npm's log folder (logs-dir, else _logs in its cache; it asks npm), keeps the log's error lines in
//     npm-error.txt in the setup folder (the error text npm-stop reads when the call ran once), and prints the cause (NPM_CAUSES):
//     certificate (a certificate trust code), network (couldn't connect), proxy-refused (E407) or unknown (any other code, or no
//     log). Exit 0.
//   node scripts/install/setup-check.mjs npm-stop <ps|node|mac> <tool|app> <setup folder> [<spec>] [<folder>] [<entry>]
//     Prints the whole stop of a failed npm install (npmStop), never empty, from the error text kept in npm-error.txt in the
//     setup folder (the relay's from the call's last run, or npm-log's): the paragraphs as the route joins them (npmStopText: the
//     dialog's CRLF CRLF for ps, a blank line for mac, one line break for node), the last "npm said: <line>"
//     (npm's own code and one cleaned line, left out when there is none). The stop choice (stopChoice) first: a certificate stop; the proxy sentence when a proxy refused or the run used one and couldn't
//     connect; the script sentence when it couldn't connect and the computer finds its proxy through a script; else the cause's own
//     words (NPM_CAUSES: held back, sign-in refused, refused, files held, app control, disk, source error, integrity, unknown), and
//     today's words when no text was kept or npm named no code. The package source's host comes from `npm config get registry` (one
//     it can't read is npm's own). tool names Microsoft's setup tool with <spec>; app the parts the app is built from. <folder> is the
//     folder the call works in, where the words need one (the app folder for app; the setup folder when left out). The route decides
//     the words' window and its own words. <entry> (how the Manager came in, MORDECAI_ENTRY; an empty <spec> or <folder> stands for none) picks the `newest` words of the held-back stop from the re-run table (RERUN_TABLE); without it the words are the
//     platform's default, as before. Exit 0; 2 for other arguments.
//   node scripts/install/setup-check.mjs rerun-words <windows|mac> <entry> <folder>
//     Prints the phrase that tells a Manager how to run setup again (rerunWords): the entry's, from the one table (RERUN_TABLE), with the
//     Mordecai folder's path in double quotes where the phrase names it. An empty, unknown or other-platform entry prints the default
//     phrase, with no folder. Exit 0; 2 for another platform.
//   node scripts/install/setup-check.mjs app-list <ps|node|mac> <errors file> <program> [<argument> ...]   (spec #344, ticket #346)
//     The new computer's list read: runs the setup-tool call (`app list --json --permission edit`, with --environment-id when one was
//     typed) under the list's time limit (listApps: runWithLimit, LIST_WAIT_SECONDS, no marker), its error stream kept in the errors file.
//     0  the new-computer question: its answers a line each (NEW_APP_ANSWER first), a blank line, "<app id> <name>" a line for each
//        listed app (by the position of its answer after the first), a blank line, then its text
//     1  no app to list: nothing is printed       3  the read failed or ran out of time: the list-failed line (and "Microsoft said:")
//     2  usage. Setup goes on registering on every exit but 0.
//   node scripts/install/setup-check.mjs earlier-publish <setup folder> <app folder> <original app id> <ps|node|mac>   (spec #344, ticket #347)
//     The earlier-publish question (earlierPublish): exit 0 with its answers a line each, as "<act><tab><answer>" (earlierPublishAct:
//     put-back, stop or go-on; the shells show the answer and act on the chosen line's act), a blank line, then its text; 1 with nothing
//     when there is no question or the check fails (the run goes on as today); 2 usage.
//   node scripts/install/setup-check.mjs put-back <app folder> <original app id>   (ticket #348)
//     putBack: exit 0 with PUT_BACK_LINE; 1 with the stop's words; 2 usage.
//   node scripts/install/setup-check.mjs download-words <ps|node|mac> <name> [<account>]
//     Prints the words before the download (downloadWords): Git Credential Manager's sign-in in the upload's words. Exit 0; 2 usage.
//   <what the download printed on its error stream> | node scripts/install/setup-check.mjs download-stop <ps|node|mac> <name> [<download folder>]
//     Prints the download stop (downloadStop), with "Microsoft said:" and the tool's line, and removes the download folder. Exit 0; 2 usage.
//   node scripts/install/setup-check.mjs adopt <ps|node|mac> <download folder> <app folder> <name>
//     Checks the download is a published copy of Mordecai (copyCheck: APP_FOLDER_MARKS and its ms.config.json) and lays this release over it (adopt, KEPT_ON_UPDATE),
//     ms.config.json last; the download folder is removed either way. 0 adopted, nothing printed; 3 the stop is printed; 2 usage.
//   node scripts/install/setup-check.mjs npm-rerun-line
//     Prints the line the window shows before the one more run that reads what npm says (NPM_RERUN_LINE). Exit 0.
//   node scripts/install/setup-check.mjs app-skip <ps|node|mac> <npm error file>
//     After the app's install still failed (the one extra run's error text, kept by the relay, is the file) and the lock was put back from
//     setup's last commit: may setup skip its own check of the app (appSkip, #386)? It reads package-lock.json in the current folder and
//     asks npm for its registry itself, as npm-stop does. The window phrase comes from ROUTE_WORDS by the route key.
//     0  skip: the skip's paragraphs, one a line (the route prints them on one line, joined by a space), then no npm run build
//     1  nothing is printed: the route runs fix 9's stop for the app's parts (npm-stop) (a company package source, a cause in
//        APP_SKIP_STOPS, an unknown route or no file)
//     2  the lock is not the release's: the lock stop's paragraphs, one a line
//   node scripts/install/setup-check.mjs build-report <checked|skipped>
//     0  skipped: the line before the report call (buildReport) is printed; 1  checked (or any other word): nothing is printed
//   <the deploy's "Microsoft said" line> | node scripts/install/setup-check.mjs publish-stop <reported|unreported> <ps|node|mac>
//     0  the stop when publishing failed after a skip (publishAfterSkip): its paragraphs, one a line, the line cleaned of ids, web
//        addresses and emails; reported when `ms app build-status --show-log --non-interactive` exited 0. 2  other arguments (the usage)
//   node scripts/install/setup-check.mjs retry-env <npm|tool|curl> [certificate|network|proxy-refused|<curl exit code>] [sign-in] [update-icon]
//   <what git push printed on its error stream> | node scripts/install/setup-check.mjs retry-env git
//     After a call failed with that cause (certificate when none is named; for git, the cause Git's lines name, gitNetworkCause:
//     network or proxy-refused, and any other cause gives no retry). It reads this computer's proxy (readProxy) only when the rule
//     needs it. curl may name its exit code instead (#383; curlCause): a connection code is network, any other no retry.
//     update-icon: the Mac Update icon asks, so the retry line is the icon's own (UPDATE_ICON_WORDS.retry).
//     0  setup's one retry applies to the program (retryEnv): NAME=value lines, only names of RETRY_NAMES (RETRY_NAMES_MAC on a Mac, the proxy variables in both letter cases; the environment to set
//        for the rest of the run), then the lines the window shows. sign-in: the tool's call is auth login, and the sign-in line
//        (SIGN_IN_AGAIN_LINE) comes last
//     1  it doesn't: nothing is printed
//   node scripts/install/setup-check.mjs curl-stop update-icon <curl exit code>
//     The Mac Update icon's message after its fetch of the getter failed (updateIconStop, #383): "Couldn't download the Mordecai
//     updater." then the proxy or script paragraph by the stop choice, else today's words byte for byte. Exit 0.
//   node scripts/install/setup-check.mjs proxy-settings
//     For the harness's self-test: prints the proxy reader's answer for the settings file MORDECAI_PROXY_SETTINGS names (proxyLine;
//     what reg.exe prints on Windows, what /usr/sbin/scutil --proxy prints on a Mac).
//     Without MORDECAI_PROXY_SETTINGS it prints nothing and exits 1, so it never shows this computer's own proxy.
//   <the line error-line printed> | node scripts/install/setup-check.mjs tool-cause
//     After a setup tool call failed (each route's tool helper, which tries a certificate cause once more through retry-env tool).
//     0  the cause is printed (toolCause): certificate (one of the pinned tool's three certificate sentences) or unreachable
//        ("Network request failed for ...")
//     1  any other line: nothing is printed
//   <the line error-line printed> | node scripts/install/setup-check.mjs tool-lead
//     0  the lead a stop says after its first sentence in place of its advice is printed (toolLead): the certificate lead or the
//        unreachable lead. The stop's "Microsoft said:" paragraph stays
//     1  any other line: nothing is printed, and the stop keeps its own advice
//   node scripts/install/setup-check.mjs folder-stop <words file> <app folder> <setup folder> <user folder> <system drive>   (Windows)
//     Run on both Windows routes after the Node.js check and before the Git Credential Manager check and "Getting Microsoft's setup tool"
//     (so before every npm call of the run): can the app be built from the app folder's path (folderKind below)? The PowerShell route
//     runs it with node and reads the words file with .NET; the route without PowerShell imports folderStopWords. The words
//     go to the file as UTF-8 (so an accent and an & survive), and the file is empty when the path is fine.
//     0  the path is fine: the words file is empty
//     3  setup stops: the words file holds the stop (folderStop below). A route stops only on exit 3 with a words file that isn't empty;
//        any other result (a crash, 1, 2, a missing file or argument) goes on in silence, so a broken check never blocks an install.
//   node scripts/install/setup-check.mjs tee-errors <errors file> <program> [<argument> ...]   (Windows; the Mac's sign-in, #357)
//     Runs the program through cmd.exe (elsewhere: the program itself, with no shell) with this window's input and output, and shows what it prints on its error stream on
//     this window as it comes, without colour codes, while keeping it (with them) in the errors file. The exit code is the
//     program's. When the two words right after the program are exactly auth and login, the call runs under the sign-in's time
//     limit (runWithLimit, #355): when the limit (SIGN_IN_LIMIT_SECONDS; MORDECAI_SIGN_IN_SECONDS may shorten it) is up, the call
//     and every program it started are ended, the marker line (SIGN_IN_MARKER) goes to the errors file only, and the exit code is
//     SIGN_IN_TIMED_OUT (124). ms-stop sign-in reads the marker as the time-limit stop, and error-line gives no line for it. How the Windows installers run every setup tool call that isn't read: a sign-in fallback link or a prompt's
//     error must not wait for the call to end, and a stop still adds the line the tool said (error-line, above). Setup's
//     upload (git push) runs through it too, so Git's and Git Credential Manager's lines show as they come and the stop
//     reads why the upload failed from the file (git-retry, upload-stop, above). install-mac.sh has git_call for that.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

/** Each SDK the app can depend on, and the setup tool whose code generator writes code for it. */
export const CODEGEN_PARTNER = {
  "@microsoft/managed-apps": "@microsoft/managed-apps-cli",
  "@microsoft/cmr-apps": "@microsoft/cmr-cli",
};

/**
 * Microsoft's renames of the SDK: old name -> new name. The same modules under a new name (November 2026: the
 * /data client the generated code imports is the same code, docs/adr/0014), so an import of the old name in
 * generated/ is rewritten to the new one. Nothing else in the file changes.
 */
export const SDK_RENAMES = {
  "@microsoft/managed-apps": "@microsoft/cmr-apps",
};

const NAME = /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i;
const EXACT = /^\d+\.\d+\.\d+(-[\w.-]+)?(\+[\w.-]+)?$/;
// The only files the installers put in the setup folder by installing the tool. Never anything else there.
const TOOL_FILES = ["node_modules", "package.json", "package-lock.json"];
// The setup tool's lock, as scripts/install/cli ships it and the setup folder gets it.
const LOCK_FILES = ["package.json", "package-lock.json"];

/**
 * What an npm package spec names: { name, version } for a registry spec (version null unless it is exact:
 * a bare name, a range or a tag pins nothing), { file } for a package file or folder on this computer,
 * or null for anything else (a URL, a git spec).
 */
export function parseSpec(spec) {
  const s = String(spec ?? "").trim();
  const at = s.lastIndexOf("@");
  const [name, version] = at > 0 ? [s.slice(0, at), s.slice(at + 1)] : [s, ""];
  if (NAME.test(name)) return { name, version: EXACT.test(version) ? version : null };
  if (s && fs.existsSync(s)) return { file: s };
  return null;
}

// package/package.json out of an npm package file (a gzipped tar, as npm pack writes it).
function manifestInTarball(file) {
  const tar = gunzipSync(fs.readFileSync(file));
  for (let at = 0; at + 512 <= tar.length; ) {
    const header = tar.subarray(at, at + 512);
    if (header.every((b) => b === 0)) break;
    const text = (from, to) => header.subarray(from, to).toString("utf8").replace(/\0.*$/s, "");
    const name = [text(345, 500), text(0, 100)].filter(Boolean).join("/");
    const size = parseInt(text(124, 136).trim() || "0", 8);
    if (/^[^/]+\/package\.json$/.test(name)) return JSON.parse(tar.subarray(at + 512, at + 512 + size).toString("utf8"));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return null;
}

/**
 * The tool a spec asks for: { name, version } (version null when the spec pins none), read from the package
 * itself for a file or folder. null when it can't be told (a URL, a git spec, an unreadable file).
 */
export function wantedTool(spec) {
  const parsed = parseSpec(spec);
  if (!parsed || parsed.name) return parsed;
  try {
    const manifest = fs.statSync(parsed.file).isDirectory()
      ? JSON.parse(fs.readFileSync(path.join(parsed.file, "package.json"), "utf8"))
      : manifestInTarball(parsed.file);
    return manifest?.name ? { name: manifest.name, version: manifest.version ?? null } : null;
  } catch {
    return null;
  }
}

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
};
const described = (name, version) => (version ? `${name} ${version}` : name);

// The commands a package's package.json "bin" names.
const binNames = (pkg) => (typeof pkg?.bin === "string" ? [pkg.name.split("/").pop()] : Object.keys(pkg?.bin ?? {}));
// Where npm links a command in a setup folder: ms.cmd on Windows (what the installers run), ms elsewhere.
const binLink = (tools, name, platform = process.platform) =>
  path.join(tools, "node_modules", ".bin", platform === "win32" ? `${name}.cmd` : name);

/**
 * The parts of an installed tree (npm's record in node_modules/.package-lock.json) that differ from a lock's
 * packages: a version other than the locked one, a locked part that isn't there (optional ones, built for other
 * computers, aside) or a part the lock doesn't name. null when there is no record of what npm installed.
 */
export function treeDrift(tools, lock) {
  const installed = readJson(path.join(tools, "node_modules", ".package-lock.json"))?.packages;
  if (!installed || typeof installed !== "object") return null;
  const locked = lock?.packages ?? {};
  const drift = [];
  for (const [key, entry] of Object.entries(locked)) {
    if (!key || entry?.link) continue;
    if (!installed[key]) {
      if (!entry?.optional) drift.push(key);
    } else if (installed[key].version !== entry?.version) drift.push(key);
  }
  for (const key of Object.keys(installed)) if (key && !(key in locked)) drift.push(key);
  return drift;
}

/**
 * What the setup folder holds against the tool wanted: { state: "ok" }, { state: "absent" } or
 * { state: "different", found } (found says what is there instead, in a few words; drift counts the parts that
 * differ from the lock when only those do). A tool that can't be told from its spec (want null) is taken as it is.
 * With a lock (the parsed package-lock.json), the tree npm installed must be the locked one too.
 */
export function toolState(tools, want, lock = null, platform = process.platform) {
  const manifest = readJson(path.join(tools, "package.json"));
  const deps = Object.keys(manifest?.dependencies ?? {});
  if (!manifest && !fs.existsSync(path.join(tools, "node_modules"))) return { state: "absent" };
  if (!want) return { state: "ok" };
  const installed = readJson(path.join(tools, "node_modules", ...want.name.split("/"), "package.json"));
  const linked = binNames(installed).every((b) => fs.existsSync(binLink(tools, b, platform)));
  if (installed?.name === want.name && (!want.version || installed.version === want.version) && deps.every((d) => d === want.name) && linked) {
    if (!lock) return { state: "ok" };
    const drift = treeDrift(tools, lock);
    if (drift && drift.length === 0) return { state: "ok" };
    return { state: "different", found: described(installed.name, installed.version), drift: drift ? drift.length : null };
  }
  const found = deps.map((d) => described(d, readJson(path.join(tools, "node_modules", ...d.split("/"), "package.json"))?.version));
  if (!found.length && installed) found.push(described(installed.name, installed.version));
  return { state: "different", found: found.length && linked ? found.join(", ") : "an unfinished install" };
}

/**
 * The setup tool's lock in `dir` (scripts/install/cli), checked against the tool wanted: { lock } (the parsed
 * package-lock.json) when package.json asks for exactly that tool, the lock pins it at that version, and every part
 * the lock names has an exact version, a download address and a checksum; otherwise { problem }, in plain words.
 */
export function readToolLock(dir, want) {
  const parsed = {};
  for (const f of LOCK_FILES) {
    const file = path.join(dir, f);
    if (!fs.existsSync(file)) return { problem: `${file} is missing.` };
    const json = readJson(file);
    if (!json || typeof json !== "object" || Array.isArray(json)) return { problem: `${file} isn't readable.` };
    parsed[f] = json;
  }
  const manifestFile = path.join(dir, "package.json");
  const lockFile = path.join(dir, "package-lock.json");
  if (!want?.name || !want.version) return { problem: `The setup tool must be pinned to an exact version to install it from ${lockFile}.` };
  const pin = JSON.stringify({ [want.name]: want.version });
  if (JSON.stringify(parsed["package.json"].dependencies ?? {}) !== pin) {
    return { problem: `${manifestFile} doesn't ask for ${described(want.name, want.version)} alone.` };
  }
  const lock = parsed["package-lock.json"];
  const packages = lock.packages;
  if (!packages || typeof packages !== "object" || JSON.stringify(packages[""]?.dependencies ?? {}) !== pin) {
    return { problem: `${lockFile} doesn't lock what ${manifestFile} asks for (${described(want.name, want.version)}).` };
  }
  const tool = packages[`node_modules/${want.name}`];
  if (tool?.version !== want.version) {
    return { problem: `${lockFile} locks ${tool?.version ? described(want.name, tool.version) : `no ${want.name}`}, not ${described(want.name, want.version)}.` };
  }
  for (const [key, entry] of Object.entries(packages)) {
    if (!key || entry?.link || entry?.inBundle) continue;
    if (!entry?.version || !entry.resolved || !entry.integrity) {
      return { problem: `${lockFile}: ${key.slice(key.lastIndexOf("node_modules/") + 13)} has no exact version, download address or checksum.` };
    }
  }
  return { lock };
}

/** Copies the lock folder's package.json and package-lock.json into the setup folder, for npm ci. */
export function stageToolLock(tools, dir) {
  fs.mkdirSync(tools, { recursive: true });
  for (const f of LOCK_FILES) fs.copyFileSync(path.join(dir, f), path.join(tools, f));
}

/** Removes an installed tool from the setup folder: its node_modules, package.json and package-lock.json only. */
export function clearTool(tools) {
  for (const f of TOOL_FILES) fs.rmSync(path.join(tools, f), { recursive: true, force: true });
}

const IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"](@microsoft\/[^'"/]+)/g;
/** The Microsoft packages a source text imports, by package name (no subpath). */
export const microsoftImports = (text) => [...new Set([...String(text).matchAll(IMPORT)].map((m) => m[1]))];

// Every package package.json names, in any dependency list.
function declaredPackages(appDir) {
  const manifest = readJson(path.join(appDir, "package.json")) ?? {};
  return new Set(
    ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"].flatMap((k) => Object.keys(manifest[k] ?? {})),
  );
}

// The source files in the app's generated folder (none when there is no such folder), each as { full, rel }.
function generatedSources(appDir) {
  const found = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(c|m)?(j|t)sx?$/.test(entry.name)) found.push({ full, rel: path.relative(appDir, full).split(path.sep).join("/") });
    }
  };
  const generated = path.join(appDir, "generated");
  if (fs.existsSync(generated)) walk(generated);
  return found;
}

/**
 * Every import in the app's generated folder of a Microsoft package that package.json doesn't depend on, as
 * { file (relative to the app folder, with forward slashes), pkg }. Empty when there is no generated folder.
 */
export function foreignSdkImports(appDir) {
  const declared = declaredPackages(appDir);
  const hits = [];
  for (const { full, rel } of generatedSources(appDir)) {
    for (const pkg of microsoftImports(fs.readFileSync(full, "utf8"))) if (!declared.has(pkg)) hits.push({ file: rel, pkg });
  }
  return hits;
}

/** The renames that apply to this app: { from, to } for each SDK_RENAMES entry whose new name package.json lists and old name it doesn't. */
export function sdkRenamesFor(appDir) {
  const declared = declaredPackages(appDir);
  return Object.entries(SDK_RENAMES)
    .filter(([from, to]) => declared.has(to) && !declared.has(from))
    .map(([from, to]) => ({ from, to }));
}

/** The text with each import of `from` (the package or a subpath of it) importing `to` instead. */
export function renameImports(text, from, to) {
  const escaped = from.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  const specifier = new RegExp(String.raw`(\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)(['"])${escaped}(?=['"/])`, "g");
  return String(text).replace(specifier, (_, lead, quote) => `${lead}${quote}${to}`);
}

/** Writes a file by writing a new one beside it and renaming that over it, so a failure never leaves half a file. */
export function writeFileWhole(file, text) {
  const staged = `${file}.mordecai-new`;
  try {
    fs.writeFileSync(staged, text);
    fs.renameSync(staged, file);
  } catch (error) {
    fs.rmSync(staged, { force: true });
    throw error;
  }
}

/**
 * Rewrites the generated folder's imports of a renamed SDK (sdkRenamesFor) to its new name. Returns
 * [{ from, to, files }] for each rename that changed at least one file (files relative, with forward slashes).
 * Every file is read and rewritten in memory first, so one that can't be read changes nothing. A write that
 * fails throws: the files before it are converted and the rest aren't, and a second run finishes the rest.
 * `write` is how a file is written (writeFileWhole; a test passes one that fails).
 */
export function convertSdkImports(appDir, write = writeFileWhole) {
  const planned = [];
  for (const { from, to } of sdkRenamesFor(appDir)) {
    const changes = [];
    for (const { full, rel } of generatedSources(appDir)) {
      const text = fs.readFileSync(full, "utf8");
      const next = renameImports(text, from, to);
      if (next !== text) changes.push({ full, rel, next });
    }
    if (changes.length) planned.push({ from, to, changes });
  }
  const done = [];
  for (const { from, to, changes } of planned) {
    const files = [];
    for (const { full, rel, next } of changes) {
      write(full, next);
      files.push(rel);
    }
    done.push({ from, to, files });
  }
  return done;
}

// ---- Run by the installers ----

/**
 * Gets the setup folder ready for the tool a spec asks for, from the lock in `lockDir` when one is given
 * (scripts/install/cli). "ready": it holds it (with a lock: the locked tree, which stays as it is). "install": the
 * installer must install the spec with npm install. "install-locked": the lock's package.json and package-lock.json
 * are in the setup folder, and the installer must run npm ci there. Either way a different tool found there was
 * removed first, and `say` was told. "stuck": that removal, or the copy of the lock, failed. "broken": the lock is
 * missing or doesn't pin the tool the spec names (`say` was told what is wrong); nothing in the setup folder changed.
 */
export function prepareTool(tools, spec, say = console.log, lockDir = null) {
  const want = wantedTool(spec);
  let lock = null;
  if (lockDir) {
    const read = readToolLock(lockDir, want);
    if (read.problem) {
      say(read.problem);
      return "broken";
    }
    lock = read.lock;
  }
  const now = toolState(tools, want, lock);
  if (now.state === "ok") return "ready";
  try {
    if (now.state === "different") {
      const needs = described(want.name, want.version);
      say(
        now.drift === undefined
          ? `The setup folder holds ${now.found}; this version of Mordecai needs ${needs}. Replacing it.`
          : `The setup folder holds ${now.found} with ${now.drift === null ? "no record of the parts it uses" : `${now.drift} of the parts it uses at versions this version of Mordecai wasn't tested with`}. Installing it again with the tested parts.`,
      );
      clearTool(tools);
    }
    if (!lock) return "install";
    stageToolLock(tools, lockDir);
  } catch (error) {
    say(error instanceof Error ? error.message : String(error));
    return "stuck";
  }
  return "install-locked";
}

/**
 * Gets the app's generated folder ready to build against package.json: converts the imports of a renamed SDK
 * (convertSdkImports, told to `say`), then checks every Microsoft import is a package package.json lists. Each
 * one that isn't goes to `say`. "fits": ready to build. "foreign": it imports a package package.json doesn't
 * list, which only a fresh start fixes. "stuck": a file couldn't be written (`say` was told why); running the
 * installer again converts the rest.
 */
export function prepareSdk(appDir, say = console.log, write = writeFileWhole) {
  try {
    for (const c of convertSdkImports(appDir, write)) {
      const n = c.files.length;
      say(`The connector code in the generated folder was written for ${c.from}, which Microsoft renamed ${c.to}. Converted ${n} file${n === 1 ? "" : "s"} to the new name.`);
    }
  } catch (error) {
    say(error instanceof Error ? error.message : String(error));
    return "stuck";
  }
  const hits = foreignSdkImports(appDir);
  for (const h of hits) say(`${h.file} imports ${h.pkg}, which package.json doesn't list.`);
  return hits.length === 0 ? "fits" : "foreign";
}

/**
 * Whether the text `ms auth status --json` printed says nobody is signed in: a line that is a JSON object with
 * "signedIn": false. Text that says nothing of the kind (an earlier tool, a warning, nothing) is not "signed out".
 */
export function signedOut(text) {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("{"))
    .some((line) => {
      try {
        return JSON.parse(line)?.signedIn === false;
      } catch {
        return false;
      }
    });
}

/**
 * Does this copy's gestalt.config.json name an agent? The same test as readGestaltSettings in src/lib/gestalt.ts (a schema
 * name of letters, digits and underscores); tests/lint/installer.mjs runs both on the same cases.
 */
export function gestaltNamed(appDir) {
  try {
    const schema = JSON.parse(fs.readFileSync(path.join(appDir, "gestalt.config.json"), "utf8"))?.schema;
    return typeof schema === "string" && /^[A-Za-z0-9_]{1,128}$/.test(schema.trim());
  } catch {
    return false;
  }
}

/** How many blocked actions the words list line by line; the rest are counted. */
export const BLOCKED_ACTIONS_SHOWN = 5;
// The list of actions Mordecai calls, in the app folder (tests/lint/check.mjs holds it to the source and to the committed connector code).
const ACTIONS_LIST = ["src", "lib", "connector-actions.json"];
const CANT_CHECK_ACTIONS = "Setup couldn't check which actions your organization's data policy allows, so it goes on.";

// A static method of a generated client class, with the comment block the setup tool writes above it (its first line is Microsoft's name for the action).
const SERVICE_METHOD = /(?:\/\*\*[ \t]*\r?\n[ \t]*\*[ \t]*([^\r\n]*)(?:\r?\n[ \t]*\*(?!\/)[^\r\n]*)*\r?\n[ \t]*\*\/[ \t]*\r?\n)?[ \t]*(?:public[ \t]+)?static[ \t]+(?:async[ \t]+)?(\w+)[ \t]*[(<]/g;

/** The static methods a generated client file declares, each as { method, action }: action is the first line of its comment ("" when it has none). */
export function serviceMethods(text) {
  return [...String(text).matchAll(SERVICE_METHOD)].map((m) => ({ method: m[2], action: (m[1] ?? "").trim() }));
}

/** The list of actions Mordecai calls, one entry per generated client: { client, connector, name, actions: [{ method, action, feature }] }. Throws when it can't be read or doesn't have that shape. */
export function actionList(appDir, read = fs.readFileSync) {
  const list = JSON.parse(read(path.join(appDir, ...ACTIONS_LIST), "utf8"));
  const text = (v) => typeof v === "string" && v.length > 0;
  const fits =
    Array.isArray(list) &&
    list.length > 0 &&
    list.every(
      (c) =>
        c && /^\w+$/.test(c.client) && text(c.connector) && text(c.name) && Array.isArray(c.actions) && c.actions.length > 0 && c.actions.every((a) => a && /^\w+$/.test(a.method) && text(a.action) && text(a.feature)),
    );
  if (!fits) throw new Error("the list of actions is not a list of clients with actions");
  return list;
}

/**
 * The actions of the list the app's connector code doesn't declare, in list order, each as { client, connector, name, method, action, feature }.
 * A client whose client file is absent is skipped. Throws when a client file can't be read or declares no static method at all (a changed
 * shape of the tool's output must read as "can't check", never as every action blocked).
 */
export function missingActions(appDir, read = fs.readFileSync) {
  const missing = [];
  for (const c of actionList(appDir, read)) {
    const file = path.join(appDir, "generated", "services", `${c.client}.ts`);
    let text;
    try {
      text = read(file, "utf8");
    } catch (error) {
      if (error?.code === "ENOENT") continue;
      throw error;
    }
    const declared = new Set(serviceMethods(text).map((m) => m.method));
    if (declared.size === 0) throw new Error(`${c.client} declares no static method`);
    for (const a of c.actions) if (!declared.has(a.method)) missing.push({ client: c.client, connector: c.connector, name: c.name, ...a });
  }
  return missing;
}

/** What setup says about the missing actions: a line each (the first BLOCKED_ACTIONS_SHOWN), a count of the rest, and whose move it is. */
export function actionsWords(missing) {
  const lines = missing.slice(0, BLOCKED_ACTIONS_SHOWN).map((m) => `Your organization's data policy blocks ${m.action} on ${m.name}, so ${m.feature} won't work.`);
  const more = missing.length - BLOCKED_ACTIONS_SHOWN;
  if (more > 0) lines.push(`And ${more} more action${more === 1 ? " is" : "s are"} blocked.`);
  lines.push(`Ask your IT admin to allow ${missing.length === 1 ? "it" : "them"}, then update Mordecai.`);
  return lines;
}

/**
 * Does the app's connector code hold every action Mordecai calls? 0: yes, nothing said. 1: no, the words are said. 2: it couldn't be
 * checked (the list or a client file can't be read, a client file declares no static method, or anything else went wrong): one line, and
 * setup goes on. An unexpected error is 2 here, never node's own 1.
 */
export function actionsCheck(appDir, say = console.log, read = fs.readFileSync) {
  try {
    const missing = missingActions(appDir, read);
    for (const line of missing.length ? actionsWords(missing) : []) say(line);
    return missing.length ? 1 : 0;
  } catch {
    say(CANT_CHECK_ACTIONS);
    return 2;
  }
}

/** The connector ids that have a missing action (only those in `only` when it names any), as { ids, status }: status 0 none, 1 some, 2 couldn't read (ids empty). */
export function actionsConnectors(appDir, only = [], read = fs.readFileSync) {
  try {
    const ids = [...new Set(missingActions(appDir, read).map((m) => m.connector))].filter((id) => !only.length || only.includes(id));
    return { ids, status: ids.length ? 1 : 0 };
  } catch {
    return { ids: [], status: 2 };
  }
}

/** The sentence before setup connects a connector once more (an update, when an action is still missing), and the one when that fails. */
export const actionsAgain = (id) => `Setup connects ${id} again, in case your IT admin has allowed the blocked action since. If it asks which connection to use, choose the one you chose before.`;
export const actionsAgainFailed = (id) => `Setup couldn't connect ${id} again, so that part stays as it was.`;

// The setup tool's own lines after a failure that are never what it said: the IDs to quote to Microsoft's support.
const SESSION_LINE = /^(Session ID|Operation ID):/i;
const RED = new Set([31, 91]);
export const ERROR_LINE_MAX = 300;

// Terminal sequences, built from the escape character (no control characters in a regex literal: the lint's no-control-regex).
const ESC = String.fromCharCode(27);
const BEL = String.fromCharCode(7);
const SEQUENCE = new RegExp(`${ESC}\\[[0-9;?]*[ -/]*[@-~]|${ESC}\\][^${BEL}${ESC}]*(?:${BEL}|${ESC}\\\\)?|${ESC}[@-Z\\\\-_]`, "g");
const COLOUR = new RegExp(`${ESC}\\[([0-9;]*)m`, "g");

/** Text without colour codes or other terminal sequences, its lines as they were. */
export const withoutColour = (text) => String(text ?? "").replace(SEQUENCE, "");

// Terminal sequences and control characters out; one line of single spaces.
const tidyLine = (text) =>
  [...withoutColour(text)]
    .map((ch) => {
      const code = ch.codePointAt(0);
      return code < 32 || (code >= 127 && code < 160) ? " " : ch;
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();

// The line tidied, at most 300 characters (or max).
function plainLine(text, max = ERROR_LINE_MAX) {
  const line = tidyLine(text);
  return line.length > max ? `${line.slice(0, max - 3)}...` : line;
}

// cmd.exe's own refusal when it can't find the tool to run: Windows' words, not the tool's, so never "Microsoft said".
const CMD_REFUSAL = /is not recognized as an internal or external command|^operable program or batch file\.?$|^The system cannot find the (?:path|file) specified\.?$/i;

// A line of a Node.js stack trace: "at <name> (<file>:<line>:<column>)" or "at <file>:<line>:<column>" (a sentence that begins "at least" is not one).
const STACK_FRAME = /^at\s+(?!least\b)(?:.+\s\(.+:\d+:\d+\)|\S.*:\d+:\d+)$/;

// The text's non-blank lines, tidied and not cut: a stop cuts the one line it quotes, once cleaned.
const linesOf = (text) =>
  String(text)
    .split(/\r\n|\r|\n/)
    .map(tidyLine)
    .filter(Boolean);

/**
 * The text split where its foreground colour changes: [{ red, text }]. Microsoft's setup tool prints each part of an error
 * as its own red print (util.styleText): the message, "Details: <the service's words>", the tails of what a program it ran
 * printed, then "Session ID: ..." and "Operation ID: ...". A warning before it is yellow.
 */
function colouredPrints(text) {
  const prints = [];
  let red = false;
  let coloured = false;
  let at = 0;
  const add = (part) => {
    if (!part) return;
    const last = prints[prints.length - 1];
    if (last && last.red === red && last.coloured === coloured) last.text += part;
    else prints.push({ red, coloured, text: part });
  };
  for (const m of String(text).matchAll(COLOUR)) {
    add(text.slice(at, m.index));
    at = m.index + m[0].length;
    const codes = m[1] === "" ? [0] : m[1].split(";").map(Number);
    for (let i = 0; i < codes.length; i++) {
      const c = codes[i];
      if (c === 0 || c === 39) [red, coloured] = [false, false];
      else if ((c >= 30 && c <= 37) || (c >= 90 && c <= 97)) [red, coloured] = [RED.has(c), true];
      else if (c === 38) {
        [red, coloured] = [false, true];
        i += codes[i + 1] === 5 ? 2 : 4; // 38;5;n or 38;2;r;g;b
      }
    }
  }
  add(text.slice(at));
  return prints;
}

// errorLine's first rule: the reason of the last run of red prints, whole (not yet cleaned or cut): the first print that isn't a session
// line, with the next print added when it starts "Details:", their non-blank lines joined in order with single spaces and stack frames
// dropped. "" when that run holds only session lines, or null when the text has no red print at all.
function redReason(all) {
  const runs = [];
  let run = null;
  for (const p of colouredPrints(all)) {
    if (p.red) {
      if (!run) runs.push((run = []));
      run.push(p.text);
    } else if (p.text.trim()) run = null;
  }
  if (!runs.length) return null;
  const prints = runs[runs.length - 1].map((text) => linesOf(text).filter((line) => !STACK_FRAME.test(line))).filter((lines) => lines.length);
  const at = prints.findIndex((lines) => !SESSION_LINE.test(lines[0]));
  if (at < 0) return "";
  const details = prints[at + 1];
  const said = details && /^Details:/i.test(details[0]) ? [...prints[at], ...details] : prints[at];
  return said.filter((line) => !SESSION_LINE.test(line)).join(" ");
}

// A Microsoft error code as Microsoft prints it (case-sensitive): its number is group 1. Every place that looks for one uses this.
const MICROSOFT_CODE = /\bAADSTS(\d+)/;

// A line cut at max characters ("..." at its end). An AADSTS code the cut would drop or split stays whole: the text is cut shorter, then
// "... " and the code, so the IT admin can look it up.
function cutLine(line, max = ERROR_LINE_MAX) {
  if (line.length <= max) return line;
  const code = MICROSOFT_CODE.exec(line);
  if (code && code.index + code[0].length > max - 3) {
    const tail = `... ${code[0]}`;
    return `${line.slice(0, max - tail.length).trimEnd()}${tail}`;
  }
  return `${line.slice(0, max - 3)}...`;
}

// Private details out of a line a stop quotes after "Microsoft said:" or "Git said:": trace and correlation ids dropped; in a sentence
// with a Microsoft error code every value in single quotes (account, identity provider, organization, application; not an apostrophe
// inside a word) hidden; then every web address, and what hidePrivate hides. The Microsoft error code and its wording stay.
function cleanSaid(line) {
  let text = line.replace(/\s*\b(?:Trace|Correlation) ID: \S+/g, "");
  if (MICROSOFT_CODE.test(text)) text = text.replace(/(?<!\w)'[^']*'(?!\w)/g, "'<name>'");
  return hidePrivate(text.replace(/\b(?:https?|ssh|git):\/\/[^\s'"<>\])]+/gi, "<address>"));
}

/**
 * The one line a stop adds after "Microsoft said:", out of what Microsoft's setup tool printed on its error stream (the
 * installers run it with FORCE_COLOR=1, so its errors stay red when the stream is a file or a pipe). "" when it said
 * nothing a person can use.
 *  - The reason is the last run of red prints' first print that isn't a session line (prints with only blank text between
 *    them are one run), its non-blank lines joined in order with single spaces and its stack frames dropped. When the next red
 *    print starts with "Details:", its lines are added. Tails and session lines (Session ID, Operation ID) are never the reason:
 *    a run of only session lines gives no line.
 *  - With no red: the first line that starts with "error:" or names an error ("TypeError: ..."), else the last line that
 *    isn't blank or a session line. cmd.exe's "... is not recognized as an internal or external command, operable program
 *    or batch file." or "The system cannot find the path specified." (the tool isn't there to start) is Windows' own text and gives no line.
 *  - A call the sign-in's time limit ended (the marker, signInTimedOut) gives no line: setup ended it, so nothing Microsoft printed
 *    before is why, and no retry cause follows from it (#355).
 *  - Private details are hidden on every line (cleanSaid: ids, quoted names beside a Microsoft error code, web addresses, email
 *    addresses, user-folder paths), then the line is cut at 300 characters, keeping an AADSTS code whole (cutLine). A line for a
 *    service the tool couldn't reach (toolCause "unreachable") goes through hidePrivate alone, so it names no proxy address,
 *    user name or password and keeps the service's address, which is what IT looks up (#381).
 */
export function errorLine(text) {
  // A call setup ended at its time limit (#355): what the tool said before is not why it ended, so no line, and so no retry cause.
  if (signInTimedOut(text)) return "";
  return lineOfReason(errorReason(text));
}

// The clean-and-cut step of errorLine, on a reason already worked out (msStop works the reason out once and uses it for the line and the rows).
function lineOfReason(reason) {
  return cutLine(toolCause(reason) === "unreachable" ? hidePrivate(reason) : cleanSaid(reason));
}

/**
 * The reason errorLine quotes, whole (not yet cleaned or cut): the last run of red prints' first print that isn't a session line (with the
 * next print added when it starts "Details:"), its non-blank lines joined in order with single spaces; with no red print, the one line setup
 * picks. The registration stop's rows match on it, so an AADSTS code in an earlier print or a warning never gives the AADSTS stop.
 */
function errorReason(text) {
  // The time limit's marker is setup's own line, never Microsoft's reason.
  const all = String(text ?? "")
    .split(/(?<=\n)/)
    .filter((line) => line.trim() !== SIGN_IN_MARKER)
    .join("");
  const red = redReason(all);
  const lines = linesOf(all).filter((line) => !SESSION_LINE.test(line) && !CMD_REFUSAL.test(line));
  return red ?? lines.find((line) => /^error:/i.test(line) || /\b[A-Za-z]*Error: \S/.test(line)) ?? lines[lines.length - 1] ?? "";
}

const accountName = (name) => (typeof name === "string" && /^[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,8}$/.test(name) ? name : "");

/**
 * Which accounts `ms auth status --json` says the setup tool holds (spec #354): { state, account }, the state one of
 *   signed-out  it says nobody is signed in, or the text isn't that JSON
 *   named       an account is active, and `account` is its plain name (accountName)
 *   unnamed     signed in, but with no name setup can use (a name a shell or cmd.exe could read, or none listed)
 *   several     more than one account is held and none is active: every call that needs a token fails then
 * The routes ask before registering only after the tool said someone is signed in, and ask the unnamed question for anything but
 * named and several then. `account` is "" for every state but named.
 */
export function accountState(text) {
  const all = String(text ?? "");
  const tries = all.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.startsWith("{"));
  if (all.includes("{")) tries.push(all.slice(all.indexOf("{"), all.lastIndexOf("}") + 1));
  for (const json of tries) {
    let status;
    try {
      status = JSON.parse(json);
    } catch {
      continue;
    }
    if (!status || typeof status !== "object" || status.signedIn === false) break;
    const held = Array.isArray(status.accounts) ? status.accounts.filter((a) => a && typeof a === "object") : [];
    // The active account: activeAccount, else the account marked isActive. One account held but none marked is not named (the tool
    // hasn't said it is the one it uses).
    const marked = held.find((a) => a.isActive);
    if (status.activeAccount || marked) {
      const account = accountName(status.activeAccount?.username ?? marked?.username);
      return { state: account ? "named" : "unnamed", account };
    }
    if (held.length > 1) return { state: "several", account: "" };
    return { state: held.length || status.signedIn === true ? "unnamed" : "signed-out", account: "" };
  }
  return { state: "signed-out", account: "" };
}

/**
 * The account `ms auth status --json` reports as active, for #214's words before the upload: accountState's account, so every route
 * names the same one. "" when nobody is signed in, the text isn't that JSON, or the name isn't an account name (a work or school
 * account is name@domain; anything else could hold characters a shell or cmd.exe would read).
 */
export const activeAccount = (text) => accountState(text).account;

/** The kinds of words accountWords gives (the account-words command's first word). */
export const ACCOUNT_WORD_KINDS = ["named", "unnamed", "several", "logout-failed"];

/**
 * The question setup asks before registering when the setup tool already holds an account this run didn't sign in (spec #354): the
 * question's paragraphs and its options, in order (none for several, which a route asks as a yes-or-no question, and for
 * logout-failed, a line in the window after a sign-out that failed). `account` is the name accountState read; a named question
 * with no plain name gives the unnamed words. The PowerShell and Mac routes read them through the account-words command.
 */
export function accountWords(kind, account = "") {
  if (!ACCOUNT_WORD_KINDS.includes(kind)) throw new Error(`accountWords: unknown kind ${JSON.stringify(kind)}`);
  const useOther = '"Use a different account" signs Microsoft\'s setup tool on this computer out of every account it holds, then opens a browser for you to sign in.';
  const name = kind === "named" ? accountName(account) : "";
  if (name) {
    return {
      question: [`Microsoft's setup tool on this computer is signed in as ${name}. Setup registers Mordecai with this account. Is this your Microsoft 365 work or school account?`, useOther],
      options: [`Continue as ${name}`, "Use a different account"],
    };
  }
  if (kind === "named" || kind === "unnamed") {
    return {
      question: ["Microsoft's setup tool on this computer is already signed in. Setup registers Mordecai with that account. Is it your Microsoft 365 work or school account?", useOther],
      options: ["Continue with that account", "Use a different account"],
    };
  }
  if (kind === "several") {
    return {
      question: [
        "More than one account is signed in to Microsoft's setup tool on this computer, and none is chosen. Setup signs Microsoft's setup tool out of every account it holds. Then a browser opens for you to sign in with your Microsoft 365 work or school account. Sign them out and sign in again?",
      ],
      options: [],
    };
  }
  return { question: ["Microsoft's setup tool couldn't sign out. The account you sign in with next is the one setup uses."], options: [] };
}

// What Git and Git Credential Manager print at the start of a line of their own. Any other line continues the one before it:
// Git Credential Manager 3 wraps its messages at 80 columns when its error stream isn't a console.
const GIT_LINE = new RegExp(
  [
    "^(?:fatal|error|warning|info|hint|remote|send-pack|usage):",
    "^To \\S+$",
    "^Everything up-to-date",
    "^(?:Enumerating|Counting|Delta|Compressing|Writing) ",
    "^Total \\d",
    "^POST git-",
    "^[Bb]ranch '",
    "^(?:Username|Password) for ",
    "^ [!*+=-] ",
    "^ {3}[0-9a-f]{4,}",
  ].join("|"),
);
// The sign-in window was closed: Git Credential Manager 3's info line and the helper's "quit" that follows it, 2.9's dialog
// and code window, and the Microsoft sign-in library's own cancel.
const CANCEL = /User cancell?ed (?:dialog|device code authentication|authentication|the credential request)|told us to quit/i;
const QUIT = /told us to quit/i;
// Microsoft error codes that are the Manager's move, not the organization's block: an account this organization doesn't hold
// (another organization's account, or none by that name: 50020, 50034, 90072), and a grant that expired or was revoked
// (inactivity, a revoked session, a password change: 700082, 50173, 50133). Both read as a refused sign-in. Every other code
// (Conditional Access, a policy) is the organization's block.
const REFUSED_CODE = /^(?:50020|50034|90072|700082|50173|50133)$/;
const CHECK_REJECTED = /^! \[remote rejected\] .*\((.*)\)$/;
const TIMED_OUT = /\btimed? ?out\b|\btime-out\b/i;
const BEHIND = /^! \[rejected\] .*\((?:fetch first|non-fast-forward)\)$/;
const SIGN_IN_REFUSED = /Authentication failed for/;
const REFUSED = /Authentication failed for|returned error: 40[13]\b/;
const CUT_OFF = /RPC failed|unexpected disconnect|remote end hung up|early EOF|Connection was reset|Empty reply/i;
// Any refusal Git prints with its reason in brackets (" ! [rejected] HEAD -> main (stale info)"): the line to quote when no cause
// above reads it. The closing lines name only the address, so they are never quoted.
const PUSH_REFUSED = /^! \[(?:rejected|remote rejected|remote failure)\] .*\(.+\)$/;
const CLOSING = /failed to push some refs|^To \S+$/;
const UNREACHABLE = /Could not resolve (?:host|proxy)|Failed to connect to|Could(?:n't| not) connect to server|Connection refused/i;
// A proxy answered and refused the tunnel, or asked for a sign-in (#377): curl's words through Git, today's and an older curl's.
const PROXY_REFUSED = /CONNECT tunnel failed, response|from proxy after CONNECT|Proxy CONNECT aborted/i;

/**
 * The one cleaning of a line a stop quotes (#381): a web address that carries a user name or password (scheme://user:pass@...), all
 * of it; every GUID-shaped id, email address and path under a user folder; and a host:port or IP:port after "connect", "proxy",
 * "tunnel", ECONNREFUSED, ETIMEDOUT or ENOTFOUND (a proxy's address). Each is written <address>, <id>, <email> or <user folder>, so no
 * stop dialog holds a proxy's address, a user name or a password. Any other web address stays: Git's line has cleanGitLine hide those.
 */
export function hidePrivate(line) {
  return String(line ?? "")
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s/@'"<>]*@[^\s'"<>\])]*[^\s'"<>\]).,;:]/gi, "<address>")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "<id>")
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "<email>")
    .replace(/(['"])(?:[A-Za-z]:[\\/]+(?:Users|Documents and Settings)[\\/]|\/(?:Users|home)\/)[^'"]*\1/gi, "$1<user folder>$1")
    .replace(/(?:[A-Za-z]:[\\/]+(?:Users|Documents and Settings)[\\/]|(?<![\w.])\/(?:Users|home)\/)\S*/gi, "<user folder>")
    .replace(
      /\b(connect|proxy|tunnel|ECONNREFUSED|ETIMEDOUT|ENOTFOUND)\b((?:[^:\n]|:(?=\s))*?\s)(?:[a-z][a-z0-9+.-]*:\/\/)?(?:\[[0-9a-f:.]+\]|[A-Za-z0-9.-]+):\d+\b\/?/gi,
      "$1$2<address>",
    );
}

// Private details out of one line of what Git said: cleanSaid, and the address Git couldn't resolve or connect to.
function cleanGitLine(line) {
  return plainLine(cleanSaid(line).replace(/(Could not resolve (?:host|proxy):|Failed to connect to) (?!<)\S+/gi, "$1 <address>"));
}

/**
 * What Git said when setup's upload failed, from Git's error stream: the cause, the one line a stop quotes after "Git said:"
 * (private details hidden; "" when no line names the cause), whether a check that rejected the upload timed out, and whether
 * setup uploads once more ("sign-in" when Git says "Authentication failed for" and no sign-in window was closed before it: a
 * stored sign-in that expired, or a fresh one refused on first use; "check-timeout" when a check on Microsoft's side timed out).
 * Causes: window-closed, blocked, browser-refused, refused, rejected, behind, proxy-refused (a proxy refused the tunnel or asked for a
 * sign-in, #377), cut-off, unreachable, unknown. A Microsoft error
 * code is "blocked" (the IT admin's move) unless it is one of REFUSED_CODE (the Manager's: another account, an expired grant).
 */
export function gitSaid(text) {
  const lines = [];
  for (const raw of withoutColour(text).split(/\r\n|\r|\n/)) {
    if (!raw.trim()) continue;
    if (lines.length && !GIT_LINE.test(raw)) lines[lines.length - 1] += ` ${raw.trim()}`;
    else lines.push(raw);
  }
  // Cut to length only once cleaned: trace ids and addresses dropped first leave room for the words.
  const plain = lines.map((line) => plainLine(line, Infinity));
  const said = (cause, line = "", more = {}) => ({ cause, line: line ? cleanGitLine(line) : "", timedOut: false, retry: "", ...more });
  const find = (re) => plain.find((line) => re.test(line));
  if (find(CANCEL)) return said("window-closed", plain.find((line) => CANCEL.test(line) && !QUIT.test(line)));
  // From here no sign-in window was closed: a refused sign-in is tried once more, whichever line Git printed first.
  const retrySignIn = find(SIGN_IN_REFUSED) ? "sign-in" : "";
  const code = find(MICROSOFT_CODE);
  if (code) return said(REFUSED_CODE.test(MICROSOFT_CODE.exec(code)[1]) ? "refused" : "blocked", code, { retry: retrySignIn });
  if (find(/Missing 'code' in response/)) return said("browser-refused", find(/Missing 'code' in response/));
  const rejected = find(CHECK_REJECTED);
  if (rejected) {
    const timedOut = TIMED_OUT.test(rejected.match(CHECK_REJECTED)[1]);
    return said("rejected", rejected, { timedOut, retry: timedOut ? "check-timeout" : "" });
  }
  if (find(BEHIND)) return said("behind", find(BEHIND));
  if (find(REFUSED)) return said("refused", find(SIGN_IN_REFUSED) ?? find(REFUSED), { retry: retrySignIn });
  if (find(PROXY_REFUSED)) return said("proxy-refused", find(PROXY_REFUSED));
  if (find(CUT_OFF)) return said("cut-off", find(/RPC failed/) ?? find(CUT_OFF));
  if (find(UNREACHABLE)) return said("unreachable", find(UNREACHABLE));
  if (find(PUSH_REFUSED)) return said("unknown", find(PUSH_REFUSED));
  const other = plain.filter((line) => !QUIT.test(line) && !/^hint:/.test(line) && !CLOSING.test(line));
  return said("unknown", other.find((line) => /^fatal:/.test(line)) ?? other.find((line) => /^error:/.test(line)) ?? other[other.length - 1]);
}

// Whose move it is, per cause, in the words a Manager reads (the account in "refused" when setup knows it).
const UPLOAD_CAUSE = {
  "window-closed": () =>
    'The Git Credential Manager sign-in window was closed before the sign-in finished. When you run setup again it asks you to sign in once more: choose "Sign in with your browser" and leave the small window open until the browser says the sign-in worked.',
  blocked: () => "Your organization blocked this sign-in. Give your IT admin the line below: its AADSTS code is what they look up.",
  "browser-refused": () => "The browser sign-in didn't finish: the browser page shows the reason. When you run setup again it asks you to sign in once more.",
  refused: (account) =>
    account
      ? `You signed in, but the sign-in was refused: you may be signed in to Git as a different account than ${account}, the one setup used. Run setup again and sign in as ${account}.`
      : "You signed in, but the sign-in was refused: you may be signed in to Git as a different account than the one setup used. Run setup again and sign in with the same work or school account you used at the start.",
  rejected: (account, timedOut) =>
    timedOut
      ? "Microsoft's checks rejected the upload: a check on Microsoft's side timed out, also when setup tried once more. Run setup again in a few minutes."
      : "Microsoft's checks rejected the upload, for the reason in the line below. Nothing on this computer is wrong: send that line to whoever supports Mordecai.",
  behind: () =>
    "Microsoft's copy of this app already has changes this computer doesn't have, and setup never replaces them. Ask whoever supports Mordecai to bring those changes into this copy first.",
  "cut-off": () => "The upload started but couldn't finish sending: the network cut it off. If it happens again, give your IT admin the line below.",
  unreachable: () => "This computer couldn't reach Microsoft to upload. Check the network, or ask your IT admin whether it lets Git upload to Microsoft.",
  "proxy-refused": () => "",
  unknown: () => "",
};

/**
 * The cause setup's network retry reads in what Git said (#377, #382): "network" when Git couldn't connect (gitSaid's unreachable),
 * "proxy-refused" when a proxy refused the tunnel or asked for a sign-in, "" for any other cause (today's git-retry reads those).
 */
export function gitNetworkCause(text) {
  return networkCauseOf(gitSaid(text).cause);
}

/** The network cause (gitNetworkCause's) of a cause gitSaid named: "network", "proxy-refused" or "". */
const networkCauseOf = (cause) => ({ unreachable: "network", "proxy-refused": "proxy-refused" })[cause] ?? "";

/**
 * The stop a failed upload ends in, for the black window and the dialog alike: "Couldn't upload your copy to Microsoft.",
 * whose move it is, that running setup again asks nothing it already asked and builds the app before it uploads, then
 * "Git said:" and the line (left out when Git named no cause). The stop choice (stopChoice, #382) comes first: a proxy that refused,
 * or a connection that failed while Git used a proxy (`env`: the run's variables after any retry; Git uses HTTPS_PROXY, else
 * ALL_PROXY), says the proxy sentence; one that failed with no proxy where the computer finds its proxy through a script (`reading`:
 * readProxy's answer, or a function that reads it, called only then; by default the computer's, read with `env`'s lever) the script
 * sentence; each in place of the cause's own words.
 */
export function uploadStop(text, account = "", { env = {}, reading = () => readProxy({ env }) } = {}) {
  const { cause, line, timedOut } = gitSaid(text);
  const network = networkCauseOf(cause);
  const choice = network ? stopChoice(network, { used: usedProxy("git", env), reading }) : "";
  return [
    "Couldn't upload your copy to Microsoft.",
    choiceSentence(choice, UPLOAD_SITE, UPLOAD_DETAIL) || UPLOAD_CAUSE[cause](accountName(account), timedOut),
    "Running setup again asks no question it already asked: it builds the app again, then uploads.",
    line ? `Git said: ${line}` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

// The upload's row of the stop choice's sentences (#377): the site a proxy may block and what to show IT.
const UPLOAD_SITE = "Git's upload to Microsoft";
const UPLOAD_DETAIL = "the line below";

/** How long setup waits before it uploads once more after a check on Microsoft's side timed out, in seconds. */
export const UPLOAD_RETRY_WAIT_SECONDS = 10;

// The one more upload, per kind of retry gitSaid names: how long setup waits first and the line the window shows.
const UPLOAD_RETRY = {
  "sign-in": { wait: 0, says: "Microsoft refused the sign-in Git used (a saved sign-in may have expired), so setup tries the upload once more." },
  "check-timeout": { wait: UPLOAD_RETRY_WAIT_SECONDS, says: "A check on Microsoft's side timed out, so setup tries the upload once more in a few seconds." },
};

/**
 * Whether setup uploads once more after a failed upload, from what Git said and the kinds of retry this run already made:
 * { kind, wait, says } (wait in seconds; says, the line the window shows before it), or null. Each kind runs once a run, and
 * none after the sign-in window was closed (gitSaid names no retry then), which would only open it again.
 */
export function uploadRetry(text, tried = []) {
  const { retry } = gitSaid(text);
  return retry && !tried.includes(retry) ? { kind: retry, ...UPLOAD_RETRY[retry] } : null;
}

/**
 * How a sentence asks for Git Credential Manager's sign-in: "sign in as <account>" when setup knows the account, else "sign in with the
 * same work or school account you used at the start". The upload's words and the words before the download (spec #344) both take it,
 * so the two sign-in sentences can't differ.
 */
function signInClause(account) {
  const name = accountName(account);
  return name ? `sign in as ${name}` : "sign in with the same work or school account you used at the start";
}

/**
 * The words setup shows before its upload, where Git Credential Manager may ask for a sign-in of its own, one paragraph an item:
 * on a first install ("first") the lead line and the advice (the window shows them as one line, a dialog as two paragraphs),
 * on an update ("update") one line. `window` names the window setup runs in, as the advice says it ("the black window", "the
 * Terminal window", "this window"); `account` is the account the `account` command printed (accountState). With no account name, the
 * words say to use the same work or school account as at the start.
 */
export function uploadWords(kind, window, account = "") {
  const signInAs = signInClause(account);
  if (kind === "update") {
    return [`Git may ask you to sign in again, in a small window named Git Credential Manager: choose "Sign in with your browser", ${signInAs}, and leave the small window open until the browser says the sign-in worked.`];
  }
  return [
    "Next, setup uploads your copy to Microsoft.",
    `Git may ask you to sign in once more, in a small window named Git Credential Manager. If it does, choose "Sign in with your browser" and ${signInAs}. Don't close the small window: come back to ${window} when the browser says the sign-in worked.`,
  ];
}

/**
 * The oldest Git setup works with: every installer prepares the app folder with `git init -b main`, and Git learned -b in 2.28
 * (one above the 2.27 Microsoft's setup tool declares).
 */
export const GIT_FLOOR = "2.28";

// "git version 2.20.1.windows.1", "git version 2.39.5 (Apple Git-154)", or the bare number: the first three numbers, the third optional.
const GIT_VERSION = /(?:^|\bgit version\s+)(\d+)\.(\d+)(?:\.(\d+))?/im;

/**
 * The stop for a Git older than GIT_FLOOR, from what `git --version` said, or "" when Git meets the floor or the text names no
 * version. Setup asks only after `git init -b main` failed, so a working Git never meets it; "" keeps that stop's own words.
 * It ends "then run setup again." unless `entry` (how the Manager came in, MORDECAI_ENTRY) is a row of RERUN_TABLE for `platform`:
 * then it ends with that row's words (rerunWords, with `folder` shown), so each route and each platform gets one rule.
 */
export function gitFloorStop(text, { platform, entry, folder } = {}) {
  const found = GIT_VERSION.exec(withoutColour(text).trim());
  if (!found) return "";
  const [major, minor] = GIT_FLOOR.split(".").map(Number);
  const [have, haveMinor] = [Number(found[1]), Number(found[2])];
  if (have > major || (have === major && haveMinor >= minor)) return "";
  const version = found.slice(1).filter((part) => part !== undefined).join(".");
  const again = platform && Object.hasOwn(RERUN_TABLE, platform) && rerunNamesEntry(platform, entry) ? rerunWords(platform, entry, folder) : "run setup again";
  return `Couldn't prepare this folder with Git. Mordecai needs Git ${GIT_FLOOR} or newer, and this computer has Git ${version}. Update Git (git-scm.com has the newest), or ask your IT admin to update it, then ${again}.`;
}

// ---- Git Credential Manager (spec #369): the stops that name it ----
// Microsoft's setup tool won't register an app with its own Git storage (app init --repo native) unless Git Credential Manager is
// installed and set up as Git's credential helper. Each stop ends at whose move it is; the shell's tail says how to run setup again.
const GCM_NEEDS = "Microsoft's setup tool needs Git Credential Manager, the program Git signs in to Microsoft with, and";
const GCM_YOURSELF =
  "install Git Credential Manager yourself: open github.com/git-ecosystem/git-credential-manager/releases/latest, download the .pkg file for your Mac (the one starting gcm-osx-arm64 on a Mac with Apple silicon, gcm-osx-x64 on an Intel Mac) and open it. Installing it asks for an administrator's name and password: if you don't have them, ask your IT admin to install it.";
// The first paragraph of the Mac's download question (#375), by its cause: missing (none is on this Mac) or replace (setup's own copy in
// the setup folder won't start or reports another version than the pin). The missing line is also the Mac missing stop's first sentence.
const GCM_ASKS = {
  mac: {
    missing: `${GCM_NEEDS} this Mac doesn't have it.`,
    replace: `${GCM_NEEDS} the copy in the setup folder is out of date or won't start.`,
  },
};
const GCM_WINDOWS_MISSING = `${GCM_NEEDS} the Git on this computer doesn't use it. Install Git for Windows from git-scm.com and keep its default choices, which include Git Credential Manager, or ask your IT admin to.`;
const GCM_STOPS = {
  windows: {
    // Yours, or your IT admin's. Windows never sets a helper, so not set up reads as missing.
    missing: GCM_WINDOWS_MISSING,
    "not-set-up": GCM_WINDOWS_MISSING,
    // Your IT admin's.
    "wont-start": `${GCM_NEEDS} Windows wouldn't start the one on this computer. Ask your IT admin whether security software blocks it.`,
  },
  mac: {
    // Yours, then your IT admin's.
    missing: `${GCM_ASKS.mac.missing} To go on, ${GCM_YOURSELF}`,
    "not-set-up": `${GCM_NEEDS} Git on this Mac isn't set to use it. To go on, open Terminal, type git-credential-manager configure and press Return, or ask your IT admin to set it up.`,
    // Your IT admin's.
    "wont-start": `${GCM_NEEDS} this Mac wouldn't start the one it has. Ask your IT admin whether security software blocks it or whether it was built for another kind of Mac.`,
    // Setup's own download (#376), one kind for each way install-mac.sh's fetch_pinned stops (FETCH_STOP), and unchecked also for a
    // pin the downloads list can't give. Each says what failed first. Yours, then your IT admin's.
    download: `Couldn't download Git Credential Manager from GitHub. Check your internet connection. If it stops here again, ask your IT admin whether downloads from GitHub are blocked, or ${GCM_YOURSELF}`,
    mismatch: "The Git Credential Manager download didn't match the checksum GitHub lists for it, so setup deleted it without running it. If it stops here again, something on your network changes downloads: ask your IT admin to install Git Credential Manager on this Mac.",
    unchecked: `Setup couldn't check the Git Credential Manager download against the checksum GitHub lists for it, so it kept nothing and ran nothing. To go on, ${GCM_YOURSELF}`,
    unpack: `Couldn't unpack Git Credential Manager into the setup folder. Close any other window that uses Mordecai setup. If it stops here again, ${GCM_YOURSELF}`,
    "wont-run": `Git Credential Manager was downloaded, but this Mac wouldn't run it from the setup folder. To go on, ${GCM_YOURSELF}`,
  },
};

// The oldest macOS the Git Credential Manager setup can download runs on (its release notes; a pin bump re-reads them, spec #369
// decision 7). Below it, the Mac is told before the download question and any download (#376).
export const GCM_MACOS_FLOOR = 14;

/**
 * The too-old stop for the Mac's macOS version as `sw_vers -productVersion` printed it (one to three dot-separated numbers): the stop
 * when its major version is below GCM_MACOS_FLOOR, else "" (at or above the floor, or text that names no version). Yours, or your IT admin's.
 */
export function gcmMacosStop(text) {
  const version = String(text ?? "").trim();
  if (!/^\d+(?:\.\d+){0,2}$/.test(version) || Number(version.split(".")[0]) >= GCM_MACOS_FLOOR) return "";
  return `${GCM_NEEDS} the one setup can download needs macOS ${GCM_MACOS_FLOOR} or newer. This Mac has macOS ${version}. Update macOS, or ask your IT admin to install Git Credential Manager.`;
}

/**
 * The Git Credential Manager stop for a platform (windows, mac) and a kind (missing, not-set-up, wont-start; on the Mac also download,
 * mismatch, unchecked, unpack, wont-run); "" for any other.
 */
export function gcmStop(platform, kind) {
  const stops = Object.hasOwn(GCM_STOPS, platform) ? GCM_STOPS[platform] : {};
  return Object.hasOwn(stops, kind) ? stops[kind] : "";
}

/** The first paragraph of the download question for a platform (mac) and a cause (missing, replace); "" for any other. */
export function gcmAsk(platform, cause) {
  const asks = Object.hasOwn(GCM_ASKS, platform) ? GCM_ASKS[platform] : {};
  return Object.hasOwn(asks, cause) ? asks[cause] : "";
}

// The pinned tool's five Git Credential Manager sentences (cmr-cli 1.1.0), each by its first sentence, and the kind of stop it gives.
const GCM_SAID = [
  [/^Git Credential Manager is required for the native app flow but was not found\./, "missing"],
  [/^Git Credential Manager is installed but not configured as a Git credential helper\./, "not-set-up"],
  [/^Git Credential Manager is installed but is not permitted to run\./, "wont-start"],
  [/^Git Credential Manager is installed but is incompatible with this Mac\./, "wont-start"],
  [/^Git Credential Manager was found but could not be started\./, "wont-start"],
];

/**
 * The registration stop's first sentence when a failed `app init` was the tool refusing for Git Credential Manager: `text` is what
 * the tool printed on its error stream (red, as errorLine reads it), `platform` windows or mac. "" when its red message is not one
 * of the five sentences (another refusal, no red at all), so the installer keeps its own sentence. The "Microsoft said:" line
 * (errorLine) still follows the stop.
 */
export function gcmSaid(text, platform) {
  const message = redReason(String(text ?? ""));
  const hit = message ? GCM_SAID.find(([sentence]) => sentence.test(message)) : undefined;
  return hit ? gcmStop(platform, hit[1]) : "";
}

// ---- Windows blocks Microsoft's setup tool (spec #275, ticket #278) ----
// AppLocker (a group policy) refuses to start the setup tool from the setup folder: cmd.exe prints "This program is blocked by group
// policy. For more information, contact your system administrator." as plain text and the call fails. Both Windows routes read that
// refusal here and stop with the same words: Windows blocked it, whose move it is, and which paragraph of the guide to give the IT admin.

/** The heading of the guide's paragraph that lists the places AppLocker must allow: the stop names it, and the installer lint holds INSTALL.md to it. */
export const IT_ADMIN_HEAD = "For your IT admin: where AppLocker blocks scripts and programs";
const DEFAULT_SETUP_FOLDER_SHOWN = "%LOCALAPPDATA%\\MordecaiSetup";
const WINDOWS_BLOCKED = /^This program is blocked by group policy/;

/** The setup folder as a person is shown it: the one MORDECAI_SETUP_DIR sets, as set; else the default by its variable (the user-folder name stays out). */
export function setupFolderShown(env = process.env) {
  return String(env.MORDECAI_SETUP_DIR ?? "").trim() ? env.MORDECAI_SETUP_DIR : DEFAULT_SETUP_FOLDER_SHOWN;
}

/**
 * The stop for a setup tool Windows refused to start, out of what its start printed on its error stream (`text`, raw: with colour
 * codes) and the setup folder as shown (setupFolderShown). "" unless the text has no red print (the tool ran, so what it said is
 * its own: errorLine's) and one of its lines starts with Windows' refusal; then the stop, its paragraphs apart by a blank line, ending
 * in "Windows said:" and that line as printed. The shells put their own "Setup stopped: " before it and their own closing sentence after.
 */
export function blockedToolStop(text, folderShown) {
  const all = String(text ?? "");
  if (redReason(all) !== null) return "";
  const line = linesOf(all).find((one) => WINDOWS_BLOCKED.test(one));
  if (!line) return "";
  return `Microsoft's setup tool didn't start: Windows blocked it. Your organization's rules don't let programs run from the setup folder (${folderShown}). This is for your IT admin: ask them to allow the places listed in INSTALL.md under "${IT_ADMIN_HEAD}".\n\nWindows said: ${line}`;
}

// ---- Git Credential Manager (spec #369 decision 1, #374): the check before the sign-in ----
// The pinned setup tool's own check (cmr-cli 1.1.0, the one its `app init --repo native` runs before it writes anything), rule for rule,
// so setup never stops a computer the tool would accept. The stand-in tool (tests/installer/fake-ms/bin/gcm-check.mjs) mirrors the
// tool's code on its own and never imports this one.
const GCM_NAMES = ["git-credential-manager", "git-credential-manager-core"];
// A helper entry that names the program by file name (after the start or a slash; with or without .exe; then a quote, a space or the
// end), or is exactly manager or manager-core.
const GCM_HELPER_ENTRY = /(?:^|[\\/])git-credential-manager(?:-core)?(?:\.exe)?(?:["']|\s|$)/i;
const GCM_BARE_HELPER = /^(?:manager|manager-core)$/i;
const GCM_STATE_WORDS = ["ready", "missing", "wont-start"];

/** One start of a program with --version, its output ignored: { success } or { success: false, error }. */
function startVersion(file) {
  const r = spawnSync(file, ["--version"], { stdio: "ignore" });
  if (r.error) return { success: false, error: r.error };
  if (r.status !== 0) return { success: false, error: Object.assign(new Error(`${file} --version exited ${r.status}`), { status: r.status }) };
  return { success: true };
}

/** One Git run, its standard output read: { success, stdout }. */
function runGitRead(args) {
  const r = spawnSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  return { success: !r.error && r.status === 0, stdout: r.stdout ?? "" };
}

/** Whether a file is there as an executable file. */
function isExecutableFile(file) {
  try {
    if (!fs.statSync(file).isFile()) return false;
    if (process.platform !== "win32") fs.accessSync(file, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** The helper value Git is given for a program: "!", then its full path in single quotes, each ' written as '\''. */
export function gcmHelper(file) {
  const text = String(file ?? "");
  if (!text || /[\r\n\0]/.test(text)) throw new Error("gcm-helper needs one full path on one line");
  return `!'${text.replaceAll("'", "'\\''")}'`;
}

/**
 * Whether Git Credential Manager is ready, the tool's way: "ready", "missing", "wont-start", or "not-set-up " and the helper value
 * for the program it found (gcmHelper of its full path: the exec-path file it found, or the first PATH folder holding an executable
 * of that name). It never returns a helper value it read. Injected for the gate: `platform` (the Windows bin-folder lookup), `start`
 * (one program start with --version), `git` (one Git run, read), `env` (PATH) and `isExecutable`. Throws when the found program's
 * full path can't be told.
 */
export function gcmState({ platform = process.platform, start = startVersion, git = runGitRead, env = process.env, isExecutable = isExecutableFile } = {}) {
  const paths = platform === "win32" ? path.win32 : path.posix;
  const notFound = (error) => error?.code === "ENOENT";
  const execRun = git(["--exec-path"]);
  const execPath = execRun.success && execRun.stdout.trim() ? execRun.stdout.trim() : "";
  // One name: by name first; when that is "not found", in the exec-path and (Windows) the bin folder two folders above it.
  const lookup = (name) => {
    const byName = start(name);
    if (byName.success || !notFound(byName.error) || !execPath) return { ...byName, name, file: "" };
    const up = paths.dirname(paths.dirname(execPath));
    const files =
      platform === "win32"
        ? [paths.join(execPath, `${name}.exe`), paths.join(execPath, name), paths.join(up, "bin", `${name}.exe`), paths.join(up, "bin", name)]
        : [paths.join(execPath, name)];
    for (const file of files) {
      const r = start(file);
      if (r.success || !notFound(r.error)) return { ...r, name, file };
    }
    return { ...byName, name, file: "" };
  };
  const first = lookup(GCM_NAMES[0]);
  const found = first.success ? first : lookup(GCM_NAMES[1]);
  if (!found.success) {
    // Every failure "not found" is missing; else the first that isn't (a first name that won't start counts when -core is missing too).
    return [first, found].every((r) => notFound(r.error)) ? "missing" : "wont-start";
  }
  const helpers = git(["config", "--get-all", "credential.helper"]);
  const setUp = helpers.success && helpers.stdout.split(/\r?\n/).some((line) => GCM_HELPER_ENTRY.test(line.trim()) || GCM_BARE_HELPER.test(line.trim()));
  if (setUp) return "ready";
  return `not-set-up ${gcmHelper(found.file || programOnPath(found.name, platform, env, isExecutable))}`;
}

/** The first PATH folder holding an executable of that name, as a full path (Windows: name.exe, then the bare name). Throws when none does. */
function programOnPath(name, platform, env, isExecutable) {
  const paths = platform === "win32" ? path.win32 : path.posix;
  const key = Object.keys(env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
  const folders = String(env[key] ?? "").split(platform === "win32" ? ";" : ":").filter(Boolean);
  for (const folder of folders) {
    for (const file of platform === "win32" ? [`${name}.exe`, name] : [name]) {
      const full = paths.join(folder, file);
      if (paths.isAbsolute(full) && isExecutable(full)) return full;
    }
  }
  throw new Error(`no PATH folder holds ${name}`);
}

/** gcm-state's answer: { status: 0, text: the word } or, on any error, { status: 1, text: "" }: no word means "go on as today". */
export function gcmStateAnswer(options) {
  try {
    return { status: 0, text: gcmState(options) };
  } catch {
    return { status: 1, text: "" };
  }
}

/**
 * How every route reads gcm-state: null ("go on as today") unless the exit is 0 with a known word; else { kind, helper }, the helper
 * value only for not-set-up (its "!" form; anything else is no known word).
 */
export function gcmReading(status, text) {
  if (status !== 0) return null;
  const answer = String(text ?? "").replace(/\r?\n$/, "");
  if (GCM_STATE_WORDS.includes(answer)) return { kind: answer, helper: "" };
  const unset = /^not-set-up (!'.+)$/.exec(answer);
  return unset ? { kind: "not-set-up", helper: unset[1] } : null;
}

/** The five states a part comes back in, and the parts. A part not given is not attempted (files, when absent, was made). */
const PART_STATES = {
  files: ["made", "denied", "missing", "failed"],
  programs: ["made", "denied", "missing", "failed"],
  desktop: ["made", "denied", "missing", "failed"],
  weekly: ["made", "declined", "denied", "failed", "not-offered"],
};
const UNINSTALL_SENTENCE = "Uninstall Mordecai, next to it, removes Mordecai from this computer.";

/**
 * Where Update Mordecai is, from the Desktop and Start menu states (the made ones count; the Mac gives the Desktop alone): "on your
 * desktop or in the Start menu", "in the Start menu", "on your desktop", or with neither "in this folder:" and the setup folder's
 * path on its own line (just "in this folder:" when no folder is given). The one rule every caller of the last step's words shares.
 */
export function iconWhere(states, folder = "") {
  const places = [states?.desktop === "made" && "on your desktop", states?.programs === "made" && "in the Start menu"].filter(Boolean);
  return places.length ? places.join(" or ") : `in this folder:${folder ? `\n${folder}` : ""}`;
}

/**
 * What "Update Mordecai" is when a sentence names it as the thing to use: "the Update Mordecai icon on your desktop or in the Start
 * menu" when an icon place was made, else "Update Mordecai in this folder:" and the setup folder's path on its own line. The one rule
 * for the question, the warning's update line and every later caller (iconWhere keeps the closing words' "double-click Update Mordecai
 * {where}"). With no icon place the phrase ends in the path; otherwise a sentence adds its own full stop.
 */
export function updateWhere(states, folder = "") {
  const where = iconWhere(states, folder);
  return where.startsWith("in this folder:") ? `Update Mordecai ${where}` : `the Update Mordecai icon ${where}`;
}

/**
 * The sentences as one paragraph: a space between them, a line break where the sentence before ends in a path on its own line
 * (the PowerShell route's dialog and the Mac's join the closing words so; the no-PowerShell route prints each on its own line).
 */
export const joinSentences = (sentences) => sentences.reduce((all, one, i) => (i ? `${all}${sentences[i - 1].includes("\n") ? "\n" : " "}${one}` : one), "");

const failedPart = (state) => state !== undefined && state !== "made";

// Why an icon place failed, in the words a Manager reads and whose move it is. `os` is the platform's name, `program` the one that writes.
const ICON_REASON = {
  windows: {
    desktop: {
      denied: (program) => `Windows refused to change your desktop folder. If your company turned on Controlled folder access, ask your IT admin to allow ${program} to change it, then run setup again.`,
      missing: () => "Your desktop folder isn't available right now (it may be kept on a network drive that isn't connected). Connect it and run setup again.",
    },
    programs: {
      denied: (program) => `Windows refused to change your Start menu folder. Ask your IT admin to allow ${program} to change it, then run setup again.`,
      missing: () => "Your Start menu folder isn't available. Run setup again once it is.",
    },
  },
  mac: {
    desktop: {
      denied: () =>
        "macOS refused to let Terminal change your desktop folder. In System Settings, Privacy & Security, Files & Folders, allow Terminal to use the Desktop Folder, then run setup again. If a company profile blocks it, ask your IT admin to allow it.",
      missing: () => "There is no Desktop folder in your home folder, so the icons are only in the folder below.",
    },
  },
};
const OS_NAME = { windows: "Windows", mac: "macOS" };

/**
 * The last step's words, from what each part made, as setup-check.mjs updates-words gives them. `kind`: "question" (the weekly
 * question's last sentence, "" when the question is not asked), "warning" (what failed, whose move it is, and where to update; ""
 * when nothing failed) or "closing" (the update sentence, then the Uninstall sentence; just "To update later, update the way you
 * installed." when the setup folder's files failed). `parts` holds a state for files, programs, desktop and weekly, and `said`,
 * the one line the platform said for a part. With every icon made the question and closing words are the same bytes as before.
 */
export function updatesWords(kind, platform, folder, program, parts = {}) {
  const os = OS_NAME[platform];
  const { files = "made", programs, desktop, weekly = "not-offered", said = {} } = parts;
  const states = { desktop, programs: platform === "mac" ? undefined : programs };
  const where = iconWhere(states, folder);
  const here = where.startsWith("in this folder:");
  if (kind === "question") return files === "made" ? `You can also update any time with ${updateWhere(states, folder)}${here ? "" : "."}` : "";
  if (kind === "closing") {
    if (files !== "made") return ["To update later, update the way you installed."];
    return [`To update later, double-click Update Mordecai ${where}${here ? "" : "."}`, UNINSTALL_SENTENCE];
  }
  // What the platform said, as a sentence of its own: its words come through byte for byte, with a full stop added when it ends without one.
  const saidBy = (part) => (said[part] ? `${os} said: ${said[part]}${/[.!?]$/.test(said[part]) ? "" : "."}` : "");
  if (files !== "made") {
    return joinSentences([`Mordecai is published, but setup couldn't write its update files in ${folder}.`, saidBy("files"), "You can update any time the way you installed."].filter(Boolean));
  }
  const icons = [["desktop", "on your desktop"], ["programs", "in the Start menu"]].filter(([part]) => part === "desktop" || platform !== "mac").filter(([part]) => failedPart(states[part]));
  const weeklyFailed = weekly === "denied" || weekly === "failed";
  if (!icons.length && !weeklyFailed) return "";
  const sentences = [];
  const weeklyReason = weekly === "denied" && platform === "windows" ? "Windows didn't let your account add it to Task Scheduler. Ask your IT admin to allow it, or update by hand when you want a new version." : saidBy("weekly");
  if (icons.length) {
    sentences.push(`Mordecai is published, but setup couldn't put the Update Mordecai and Uninstall Mordecai icons ${icons.map(([, place]) => place).join(" or ")}.`);
    for (const [part] of icons) sentences.push(ICON_REASON[platform][part]?.[states[part]]?.(program) ?? saidBy(part));
    if (weeklyFailed) sentences.push("The weekly check for new versions couldn't be set up either.", weeklyReason);
  } else {
    sentences.push("Mordecai is published, but the weekly check for new versions couldn't be set up.", weeklyReason);
  }
  sentences.push(`You can update any time with ${updateWhere(states, folder)}${here ? "" : "."}`);
  if (platform === "mac" && icons.length) sentences.push("Setup opened that folder for you.");
  return joinSentences(sentences.filter(Boolean));
}

/** The part states a shell hands updates-words: lines of "part=state" and "part.said=text", or null when a part or state is unknown. */
function readParts(text) {
  const parts = { said: {} };
  for (const raw of String(text).split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const at = raw.indexOf("=");
    const [key, value] = at < 0 ? [raw.trim(), ""] : [raw.slice(0, at).trim(), raw.slice(at + 1).replace(/^\uFEFF/, "").trim()];
    const said = /^(\w+)\.said$/.exec(key);
    if (said && PART_STATES[said[1]]) parts.said[said[1]] = value;
    else if (PART_STATES[key]?.includes(value)) parts[key] = value;
    else return null;
  }
  return parts;
}

// ---- npm on a network that checks secure connections (#339) ----

/**
 * The certificate trust codes: the failures the certificates this computer already trusts can fix (a company network that checks
 * secure connections signs each one again with its own certificate). An expired, revoked or wrong-name certificate is not here.
 */
export const CERTIFICATE_CODES = Object.freeze([
  "SELF_SIGNED_CERT_IN_CHAIN",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "UNABLE_TO_GET_ISSUER_CERT",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "CERT_UNTRUSTED",
]);

/**
 * Why an npm call failed, by npm's error code: each cause and its codes. Every other code, and a call with no log, is "unknown".
 * Every reader of npm's words maps codes only through this table (npmCause). "network" (#377): npm couldn't connect, including EPERM
 * or EACCES whose syscall is connect or getaddrinfo (written "<code> <syscall>"). "proxy-refused": only a proxy sends 407; E403 is
 * "refused" here, because a package source sends it for a rule or a sign-in. The rows after it are #331's: "held-back" (the package
 * or version isn't there yet), "sign-in" (E401), "refused" (E403), "files" (a file npm needs to change is held: EPERM, EBUSY, EACCES,
 * ENOTEMPTY, after "network" took the connect and getaddrinfo ones), "blocked" (no code: application control refused a program the
 * install started, found by evidence in the text, npmBlocked), "disk" (ENOSPC), "source-error" (E429, E5xx: "E5xx" stands for every
 * E5 and two digits) and "integrity" (EINTEGRITY). The order is the order a code is looked up in.
 */
export const NPM_CAUSES = Object.freeze({
  certificate: CERTIFICATE_CODES,
  network: Object.freeze([
    "ECONNRESET",
    "ECONNREFUSED",
    "ENOTFOUND",
    "ETIMEDOUT",
    "ERR_SOCKET_TIMEOUT",
    "EAI_FAIL",
    "EAI_AGAIN",
    "ENETUNREACH",
    "EHOSTUNREACH",
    "ECONNABORTED",
    "FETCH_ERROR",
    "EPERM connect",
    "EPERM getaddrinfo",
    "EACCES connect",
    "EACCES getaddrinfo",
  ]),
  "proxy-refused": Object.freeze(["E407"]),
  "held-back": Object.freeze(["E404", "ETARGET"]),
  "sign-in": Object.freeze(["E401"]),
  refused: Object.freeze(["E403"]),
  files: Object.freeze(["EPERM", "EBUSY", "EACCES", "ENOTEMPTY"]),
  blocked: Object.freeze([]),
  disk: Object.freeze(["ENOSPC"]),
  "source-error": Object.freeze(["E429", "E5xx"]),
  integrity: Object.freeze(["EINTEGRITY"]),
});

/** The cause (NPM_CAUSES) of an npm error code and its syscall: "unknown" for any code the table doesn't list, and for none. */
export function npmCause(code, syscall = "") {
  for (const [cause, codes] of Object.entries(NPM_CAUSES)) {
    if (code && (codes.includes(code) || codes.includes(`${code} ${syscall}`) || (codes.includes("E5xx") && /^E5\d\d$/.test(code)))) return cause;
  }
  return "unknown";
}

/** Node.js's option to trust the certificates this computer trusts, as the browser does: setup's one retry adds it to NODE_OPTIONS. */
export const TRUST_OPTION = "--use-system-ca";

/** Whether NODE_OPTIONS already holds the trust option, as a whole word (NODE_USE_SYSTEM_CA is not read). */
export const trustsComputerCertificates = (nodeOptions) => String(nodeOptions ?? "").split(/\s+/).includes(TRUST_OPTION);

/** NODE_OPTIONS with the trust option added after the Manager's own options, which stay. */
export function withTrustOption(nodeOptions) {
  const now = String(nodeOptions ?? "").trim();
  return trustsComputerCertificates(now) ? now : [now, TRUST_OPTION].filter(Boolean).join(" ");
}

/** The line the window shows before setup's one more try with the computer's certificates. */
export const RETRY_LINE =
  "The network showed a certificate that Node.js doesn't trust. Company networks that check secure connections do this. Setup tries once more, and for the rest of this run it trusts the certificates this computer already trusts, as your browser does.";

/** What an npm stop says after "Couldn't download <what>." when npm's cause is a certificate. */
export const NPM_CERTIFICATE_WORDS =
  "Node.js doesn't trust the certificate the network showed, even with the certificates this computer trusts. On a company network, this is for your IT admin: show them the line below. They can give Node.js your company's root certificate (the NODE_EXTRA_CA_CERTS setting). On any other network, stop: don't set up Mordecai over it.";

// The retry's lines (#377): the installer's for a connection that failed directly, for the computer's list to leave out alone, for
// the setup tool and the run's own HTTPS_PROXY; and the add-ons after a retry line when the trust option or the proxy goes in too.
export const INSTALLER_RETRY_LINE =
  "Setup couldn't connect directly. This computer is set to use a proxy, as your browser does, so setup tries once more through it, and uses it for the rest of this run.";
export const LEAVE_OUT_LINE = "Setup tries once more and leaves out of the proxy the addresses this computer leaves out, as your browser does.";
export const TOOL_PROXY_LINE =
  "Microsoft's setup tool doesn't use the proxy in the HTTPS_PROXY setting by itself, so setup tries once more and tells it to, for the rest of this run.";
export const TRUST_ADD_ON = "For the rest of this run it also trusts the certificates this computer already trusts, as your browser does.";
export const PROXY_ADD_ON = "It also goes through the proxy this computer is set to use, as your browser does.";

/** The only variables a retry sets, in the order retry-env prints them; each shell applies only these names. */
export const RETRY_NAMES = Object.freeze(["HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY", "NODE_USE_ENV_PROXY", "NODE_OPTIONS"]);
/**
 * On a Mac (#379) a retry sets the lower-case spellings of the proxy variables too: npm, curl and Git read either, and a Mac keeps
 * them apart (curl reads only http_proxy for an http address). The Mac's npm helper applies only these names (install-mac.sh).
 */
export const RETRY_NAMES_MAC = Object.freeze(["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy", "NO_PROXY", "no_proxy", "NODE_USE_ENV_PROXY", "NODE_OPTIONS"]);
/** The loopback addresses that always stay direct once a run uses a proxy (sign-in and the upload talk to this computer). */
export const LOOPBACK = Object.freeze(["localhost", "127.0.0.1", "::1"]);
// An entry of NO_PROXY setup keeps or writes.
const SAFE_NO_PROXY = /^[A-Za-z0-9.:*-]+$/;

// A variable of the run in any letter case (Windows keeps one per name; a Mac can hold both spellings): the upper case first.
function envValue(env, name) {
  if (env[name] != null && env[name] !== "") return String(env[name]);
  const lower = name.toLowerCase();
  if (env[lower] != null && env[lower] !== "") return String(env[lower]);
  const key = Object.keys(env).find((k) => k.toUpperCase() === name && env[k] != null && env[k] !== "");
  return key ? String(env[key]) : "";
}

/**
 * A proxy variable's value read for its host and port only: { address: "http://<host>:<port>" ("" when it doesn't parse or the
 * safety rule refuses it), credentials: whether it carried a user name or password }. The user name and password are dropped here:
 * never compared, put in an answer, shown or written.
 */
export function runProxy(value) {
  const m = /^(?:[a-z][a-z0-9+.-]*:\/\/)?(?:([^@/]*)@)?([^:/@]+):([^:/@]+)\/?$/i.exec(String(value ?? "").trim());
  return { address: m ? safeAddress(m[2], m[3]) : "", credentials: Boolean(m?.[1]) };
}

/**
 * The proxy a program used, from the run's variables (runProxy): npm uses HTTPS_PROXY; Git and curl HTTPS_PROXY, else ALL_PROXY;
 * Microsoft's setup tool HTTPS_PROXY only with NODE_USE_ENV_PROXY=1.
 */
export function usedProxy(program, env) {
  if (program === "tool" && envValue(env, "NODE_USE_ENV_PROXY") !== "1") return runProxy("");
  const https = envValue(env, "HTTPS_PROXY");
  if (https || program === "npm" || program === "tool") return runProxy(https);
  return runProxy(envValue(env, "ALL_PROXY"));
}

// The proxy reading `reading` gives: an answer, or a function that reads it (called once, only when a rule needs it).
const readingOf = (reading) => {
  let answer = null;
  return () => (answer ??= (typeof reading === "function" ? reading() : reading) ?? NO_PROXY_SETTING);
};

/**
 * setup's one retry for a program after a failure (#339, widened by #377): { vars: { NAME: value }, says: [lines the window shows] }
 * for the rest of the run, or null when no retry applies. `program`: "npm", "tool" (Microsoft's setup tool), "git" or "curl".
 * `cause`: "certificate" (npm and the tool, while the run doesn't trust the computer's certificates yet), or "network" and
 * "proxy-refused" (any program, when the retry would go a different way: the computer's proxy, `reading` (readProxy's answer, or a
 * function that reads it), differs from the one the program used; or the run already uses the computer's proxy and its NO_PROXY lacks
 * addresses the computer leaves out; or, for the tool only, the run has an HTTPS_PROXY the tool isn't using yet and it carries no user
 * name or password). Whatever triggers it, the retry turns on everything the run doesn't have yet: the computer's proxy (HTTPS_PROXY,
 * HTTP_PROXY), NO_PROXY with loopback, the computer's list and the run's own entries, NODE_USE_ENV_PROXY=1 whenever the run then has a
 * proxy without a user name, and NODE_OPTIONS with the trust option. Each only where it changes something; every value is checked.
 * `signIn`: the tool's call is `auth login`, so a browser opens again, and the window says so last (SIGN_IN_AGAIN_LINE).
 * `platform`: on a Mac ("darwin") the proxy variables are set in both letter cases (RETRY_NAMES_MAC), each spelling compared as it is.
 * `updateIcon`: the Mac Update icon asks for its curl fetch of the getter (#383), so a retry through the computer's proxy says the
 * icon's own line (UPDATE_ICON_WORDS.retry) in place of the installer's.
 */
export function retryEnv(program, env = process.env, { signIn = false, cause = "certificate", reading = () => readProxy({ env }), platform = process.platform, updateIcon = false } = {}) {
  if (!["npm", "tool", "git", "curl"].includes(program)) return null;
  const read = readingOf(reading);
  const nodeOptions = env.NODE_OPTIONS ?? "";
  const trusting = trustsComputerCertificates(nodeOptions);
  const used = usedProxy(program, env);
  const says = [];
  let computerOn = false;
  if (cause === "certificate") {
    if ((program !== "npm" && program !== "tool") || trusting) return null;
    const computer = read();
    computerOn = computer.kind === "proxy" && computer.address !== used.address;
    says.push(RETRY_LINE, ...(computerOn ? [PROXY_ADD_ON] : []));
  } else if (cause === "network" || cause === "proxy-refused") {
    const computer = read();
    const own = runProxy(envValue(env, "HTTPS_PROXY"));
    const noProxy = envValue(env, "NO_PROXY").split(",").map((e) => e.trim().toLowerCase());
    if (computer.kind === "proxy" && computer.address !== used.address) {
      computerOn = true;
      says.push(updateIcon && program === "curl" ? UPDATE_ICON_WORDS.retry : INSTALLER_RETRY_LINE);
    } else if (computer.kind === "proxy" && computer.leaveOut.some((e) => !noProxy.includes(e))) says.push(LEAVE_OUT_LINE);
    else if (program === "tool" && own.address && !own.credentials && envValue(env, "NODE_USE_ENV_PROXY") !== "1") says.push(TOOL_PROXY_LINE);
    else return null;
    if (!trusting) says.push(TRUST_ADD_ON);
  } else return null;

  const computer = read();
  const mac = platform === "darwin";
  const vars = {};
  // A Mac's lower-case spelling is its own variable, compared as it is; Windows keeps one variable per name in any letter case.
  const set = (name, value) => {
    if (mac ? String(env[name] ?? "") !== value : envValue(env, name) !== value) vars[name] = value;
    if (mac && name.endsWith("_PROXY") && String(env[name.toLowerCase()] ?? "") !== value) vars[name.toLowerCase()] = value;
  };
  if (computerOn) {
    set("HTTPS_PROXY", computer.address);
    set("HTTP_PROXY", computer.address);
  }
  const proxy = computerOn ? { address: computer.address, credentials: false } : runProxy(envValue(env, "HTTPS_PROXY"));
  if (proxy.address) {
    const leaveOut = computer.kind === "proxy" && computer.address === proxy.address ? computer.leaveOut : [];
    const own = [...envValue(env, "NO_PROXY").split(","), ...(mac ? String(env.no_proxy ?? "").split(",") : [])];
    const entries = [];
    for (const entry of [...LOOPBACK, ...leaveOut, ...own].map((e) => e.trim())) {
      if (entry && SAFE_NO_PROXY.test(entry) && !entries.some((e) => e.toLowerCase() === entry.toLowerCase())) entries.push(entry);
    }
    set("NO_PROXY", entries.join(","));
    if (!proxy.credentials) set("NODE_USE_ENV_PROXY", "1");
  }
  if (!trusting) set("NODE_OPTIONS", withTrustOption(nodeOptions));
  if (Object.values(vars).some((value) => /[\r\n]/.test(value))) return null;
  if (program === "tool" && signIn) says.push(SIGN_IN_AGAIN_LINE);
  // In RETRY_NAMES' order (RETRY_NAMES_MAC's on a Mac), so every shell prints and applies them the same way.
  return { vars: Object.fromEntries((mac ? RETRY_NAMES_MAC : RETRY_NAMES).filter((name) => name in vars).map((name) => [name, vars[name]])), says };
}

// ---- Microsoft's setup tool on such a network (#339) ----

/**
 * Why a setup tool call failed, by the start of its line (errorLine's): the pinned tool (cmr-cli 1.1.0) never prints the error code,
 * so its sentence is the only sign. "certificate": its three certificate sentences (a certificate Node.js doesn't trust, one the
 * service presented that couldn't be validated, which an inspecting device's incomplete chain gives, and one that couldn't be
 * validated); "unreachable": it couldn't reach the service at all.
 */
export const TOOL_CAUSES = Object.freeze({
  certificate: Object.freeze([
    "TLS certificate trust failed.",
    "The service presented a TLS certificate that could not be validated.",
    "A TLS certificate could not be validated.",
  ]),
  unreachable: Object.freeze(["Network request failed for "]),
});

/** The cause (TOOL_CAUSES) of the setup tool's line: "certificate", "unreachable", or "" for any other line. */
export function toolCause(line) {
  const text = String(line ?? "").trim();
  for (const [cause, starts] of Object.entries(TOOL_CAUSES)) if (starts.some((start) => text.startsWith(start))) return cause;
  return "";
}

/** The line the window shows after the retry line, before a repeated `auth login`: a second browser window comes. */
export const SIGN_IN_AGAIN_LINE = "A browser opens again: sign in the same way.";

/** A setup tool stop's advice when the tool's line is a certificate one, after the stop's first sentence. */
export const TOOL_CERTIFICATE_LEAD =
  "Microsoft's setup tool doesn't trust the certificate the network showed, even with the certificates this computer trusts. On a company network, this is for your IT admin: show them the line below. They can give Node.js your company's root certificate (the NODE_EXTRA_CA_CERTS setting). On any other network, stop: don't set up Mordecai over it.";

/** A setup tool stop's advice when the tool couldn't reach the service: the Manager's connection first, then IT. */
export const TOOL_UNREACHABLE_LEAD =
  "This computer couldn't reach Microsoft's setup service. Check your internet connection. If it stops here again, this is for your IT admin: a firewall or proxy on your company network may be in the way. Show them the line below.";

/** What the setup tool's stops name as the site a proxy may block, and what to show IT (#377's table). */
const TOOL_SITE = "Microsoft's setup service";
const TOOL_DETAIL = "the line below";

/**
 * The lead that replaces a stop's advice for the setup tool's line, or "" for any other line. A certificate line gives the certificate
 * lead. An unreachable line goes through the stop choice (stopChoice, as cause network, #381): the proxy sentence when the run has an
 * HTTPS_PROXY (the tool went through it, or setup never told it to because it carries a user name, which setup never sends); the script
 * sentence when it has none and the computer finds its proxy through a script (`reading`: readProxy's answer, or a function that reads it,
 * called only then; by default the computer's, read with `env`'s lever); else the unreachable lead. `env`: the run's variables after
 * any retry.
 */
export function toolLead(line, { env = {}, reading = () => readProxy({ env }) } = {}) {
  const cause = toolCause(line);
  if (cause === "certificate") return TOOL_CERTIFICATE_LEAD;
  if (cause !== "unreachable") return "";
  // The run's own proxy, whether or not the tool was told to use it.
  const choice = stopChoice("network", { used: runProxy(envValue(env, "HTTPS_PROXY")), reading });
  return choiceSentence(choice, TOOL_SITE, TOOL_DETAIL) || TOOL_UNREACHABLE_LEAD;
}

/**
 * A stop after a failed setup tool call, without its "Microsoft said:" paragraph: its first sentence (what didn't happen), then the lead
 * for the tool's line (toolLead, with `run`'s env and reading) in place of its advice; with no lead, the advice as it always was ("" for
 * a stop that has none).
 */
export function toolStop(first, advice, line, run = {}) {
  return [first, toolLead(line, run) || advice].filter(Boolean).join(" ");
}

// ---- The registration stop (spec #281, ticket #291) ----

/** The clause a shell holds for when the Module cannot run, and the first sentence of the stops that keep a lead after it. */
export const REGISTER_FALLBACK = "Microsoft didn't register the app.";
const CREATION_SETTING = `"Allow app creation with the Copilot Managed Runtime command line interface (CLI)"`;
const CREATION_WHERE = "(in the admin center, under Copilot > Settings > Managed apps)";
// The environment ID way past, the one sentence three stops share.
const ASK_FOR_ID = "ask them for an environment ID for Mordecai, then run setup again and paste it when it asks.";

// The two stops that read the same on both paths.
// Several accounts with none chosen: setup now offers the sign-out itself when it runs again (spec #354), so the stop names no account.
const ACCOUNTS_STOP =
  "Microsoft didn't register the app: more than one account is signed in to Microsoft's setup tool on this computer, and none is chosen. It is your move: run setup again. It offers to sign those accounts out, and then you sign in with your Microsoft 365 work or school account.";
const AADSTS_STOP =
  "Microsoft didn't register the app: Microsoft refused the request. This is for your IT admin: give them the line below, because its AADSTS code is what they look up in the sign-in logs.";

/**
 * The registration stop's table (the rows after the tool's own readings), first match wins. Each row: its cause word, the pattern on the
 * reason (errorReason; the patterns ignore case, except the Microsoft error code, which is as Microsoft prints it), the paths it applies to
 * (with-id, no-id), the stop sentence for each of those paths, and the guide key (the clause that tells the stop apart in INSTALL.md's
 * troubleshooting table). The creation-refused wording is an assumption (spec #281, Further Notes 1); a miss falls to "nothing placed", which
 * names the same setting. Every sentence names whose move it is.
 */
export const REGISTER_TABLE = Object.freeze([
  {
    cause: "accounts",
    pattern: /Multiple accounts are cached/i,
    key: "more than one account is signed in to Microsoft's setup tool",
    sentences: { "with-id": ACCOUNTS_STOP, "no-id": ACCOUNTS_STOP },
  },
  {
    cause: "aadsts",
    pattern: MICROSOFT_CODE,
    key: "Microsoft refused the request",
    sentences: { "with-id": AADSTS_STOP, "no-id": AADSTS_STOP },
  },
  {
    cause: "timeout",
    // With an ID the tool skips the developer-environment lookup, so this text cannot occur there.
    pattern: /Timed out waiting for a Developer environment to provision/i,
    key: "it took too long to set up your developer environment",
    sentences: {
      "no-id": `Microsoft didn't register the app: it took too long to set up your developer environment. It is your move: wait a few minutes, then run setup again. If it stops here again, this is for your IT admin: ${ASK_FOR_ID}`,
    },
  },
  {
    cause: "no-environment",
    pattern: /developer environment/i,
    key: "it couldn't give you a developer environment",
    sentences: {
      "no-id": `Microsoft didn't register the app: it couldn't give you a developer environment. This is for your IT admin: ${ASK_FOR_ID} If your organization uses environment routing, they can also add you to a group that a routing rule covers, so that you get an environment of your own.`,
    },
  },
  {
    cause: "creation-refused",
    // Assumed wording, built from Microsoft's governance page: the setting's own name, or "creating apps ... not allowed".
    pattern: /\b(?:app creation|creat(?:e|ing) apps?)\b.{0,120}\b(?:disabled|not allowed|not enabled|not permitted|turned off|blocked)\b/i,
    key: "that environment doesn't let people create apps with the setup tool",
    sentences: {
      "with-id": `Microsoft didn't register the app: that environment doesn't let people create apps with the setup tool. This is for your IT admin: ask them to turn on ${CREATION_SETTING} for that environment ${CREATION_WHERE}, or to make you an admin of that environment.`,
    },
  },
]);

/** The stop for a refusal the table cannot place, one sentence per path, and the guide key of each. */
export const REGISTER_NOTHING = Object.freeze({
  "with-id": {
    key: "Check the environment ID first",
    sentence: `Microsoft didn't register the app. Check the environment ID first. If it is right, this is for your IT admin: ask them to check that ${CREATION_SETTING} is on for that environment ${CREATION_WHERE}, and that Copilot Managed Runtime is available to your organization.`,
  },
  "no-id": {
    key: "Ask your IT admin whether Copilot Managed Runtime is turned on for you. If it is",
    sentence: `Microsoft didn't register the app. Ask your IT admin whether Copilot Managed Runtime is turned on for you. If it is, ${ASK_FOR_ID} This is for your IT admin: show them this message.`,
  },
});

// ---- The account sentences (spec #354, ticket #359) ----

/**
 * The account sentences a stop carries after its own sentence: on the register step (every row of REGISTER_TABLE but several accounts, and a
 * refusal setup can't place) and on the connector stop, the account setup used and the way to change it; each holds its guide key (the
 * clause INSTALL.md's troubleshooting row is keyed on) word for word. The connector sentence itself stays in the shells (account-tail).
 */
export const ACCOUNT_TAILS = Object.freeze({
  register: { key: "If that isn't your Microsoft 365 work or school account", move: 'it is your move: run setup again and choose "Use a different account".' },
  connect: { key: "the app was registered with that account", move: "tell whoever supports Mordecai before you run setup again: the app was registered with that account." },
});
/** The sign-in rows' account sentence (an AADSTS refusal, and one setup can't place; never the time limit). It adds no move, so no guide row. */
export const SIGN_IN_ACCOUNT = "When you run setup again, the browser asks which account to use: choose your Microsoft 365 work or school account.";

/**
 * The account sentence for a stop of `step` (register, connect or sign-in). `account` is the name accountState read: a plain account name
 * is named ("Setup used <account>."); anything else, an empty one too, is the unnamed form, so a stop never shows text setup didn't check.
 * Throws on any other step.
 */
export function accountTail(step, account = "") {
  if (step === "sign-in") return SIGN_IN_ACCOUNT;
  const tail = Object.hasOwn(ACCOUNT_TAILS, step) ? ACCOUNT_TAILS[step] : null;
  if (!tail) throw new Error(`accountTail: unknown step ${JSON.stringify(step)}`);
  const name = accountName(account);
  const used = name ? `Setup used ${name}.` : "Setup used the account Microsoft's setup tool is signed in to.";
  return `${used} ${ACCOUNT_TAILS.register.key}, ${tail.move}`;
}

// ---- The sign-in stop (spec #281, ticket #294) ----

/** The clause the shells hold for the sign-in step when the Module cannot run, and the first sentence of a sign-in stop that keeps a lead after it. */
export const SIGN_IN_FALLBACK = "Sign-in didn't finish.";

// ---- The sign-in's time limit (spec #354, ticket #355) ----

/** How long setup waits for the browser to come back to the sign-in, in seconds: one constant, for every route. */
export const SIGN_IN_LIMIT_SECONDS = 600;
/** The exit code of a call the time limit ended (runWithLimit). A tool that exits 124 by itself is an ordinary failure: the marker decides. */
export const SIGN_IN_TIMED_OUT = 124;
/**
 * The line the runner writes to the errors file (never to the window) when the time limit ended the sign-in. It holds no word any failure
 * classifier reads (no "timed out", no "ETIMEDOUT", no "Network"), so nothing but the time-limit stop reads it.
 */
export const SIGN_IN_MARKER = "mordecai-sign-in-limit";
/** How long a polite signal has before the forced one, on a system that isn't Windows (Windows' taskkill /F ends the tree at once). */
export const KILL_GRACE_SECONDS = 5;

/**
 * The limit in force: MORDECAI_SIGN_IN_SECONDS when it is a whole number from 1 to SIGN_IN_LIMIT_SECONDS (the harness proves the limit in
 * seconds with it), else the constant. It can only shorten the wait: 0, a larger number, a fraction or anything else is ignored.
 */
export function signInSeconds(env = process.env) {
  const value = String(env?.MORDECAI_SIGN_IN_SECONDS ?? "").trim();
  if (!/^[0-9]+$/.test(value)) return SIGN_IN_LIMIT_SECONDS;
  const seconds = Number(value);
  return seconds >= 1 && seconds <= SIGN_IN_LIMIT_SECONDS ? seconds : SIGN_IN_LIMIT_SECONDS;
}

/** A limit in plain words: whole minutes when it divides by 60, else seconds; one is singular ("1 minute", "1 second"). */
export function limitWords(seconds) {
  const [n, unit] = seconds % 60 === 0 ? [seconds / 60, "minute"] : [seconds, "second"];
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}

/** Whether a call's error text holds the marker: the time limit ended it, and setup, not Microsoft, ended the call. */
export const signInTimedOut = (text) => String(text ?? "").split(/\r\n|\r|\n/).some((line) => line.trim() === SIGN_IN_MARKER);

/** The time-limit stop, for the limit in force. No "Microsoft said:" line goes with it: Microsoft said nothing. */
const signInLimitSentence = (seconds) =>
  `Sign-in didn't finish: the browser didn't come back to setup within ${limitWords(seconds)}. If you closed the browser tab, it is your move: run setup again and leave the tab open until it says "You can close this window now". If the browser showed a Microsoft page such as "You can't get there from here", your organization lets you sign in only from a browser or computer it trusts: make Microsoft Edge, signed in to your work account, your default browser, then run setup again. If that page comes back, this is for your IT admin: show them the page. If no browser opened at all, this is for your IT admin: show them this message.`;

/** taskkill by its full path (Windows' own folder, as regExe), never by name: a program planted in the app folder never runs. */
export const taskkillExe = (env = process.env) => path.win32.join(env.SystemRoot || env.windir || "C:\\Windows", "System32", "taskkill.exe");
/** pgrep by its full path, never from PATH. */
export const PGREP = "/usr/bin/pgrep";

/** Every program under `pid`, found with pgrep -P and followed down (children before their own children), on a system that isn't Windows. */
function programsUnder(pid, pgrep = (id) => spawnSync(PGREP, ["-P", String(id)], { encoding: "utf8" }).stdout ?? "") {
  const found = [];
  for (let at = [pid]; at.length; ) {
    const next = at.flatMap((id) => String(pgrep(id)).split(/\s+/).filter((x) => /^[0-9]+$/.test(x)).map(Number));
    found.push(...next);
    at = next;
  }
  return found;
}

/** Whether a process id still runs (signal 0 asks without signalling; EPERM: it runs, as someone else). */
export function stillRuns(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

/**
 * Ends a call and every program it started, and resolves when that is done: on Windows %SystemRoot%\System32\taskkill.exe /T /F /PID <pid>
 * (it collects the tree, then ends it; when taskkill can't run or fails, the call itself is ended); elsewhere every program under the call is collected first (pgrep -P, followed down), then each and
 * the call get a polite signal and, when any still runs after KILL_GRACE_SECONDS, a forced one, through Node.js's own process.kill, never a
 * kill command. It resolves once all are gone or the forced signal went, so a program that ignores the polite one never outlives setup (#357).
 */
function endTree(pid, { platform = process.platform, env = process.env } = {}) {
  if (platform === "win32") {
    const ended = spawnSync(taskkillExe(env), ["/T", "/F", "/PID", String(pid)], { stdio: "ignore", windowsHide: true });
    // taskkill that couldn't run (an application control policy, a SystemRoot that names another folder) or didn't end the call: end at
    // least the call the runner waits on, so its exit comes and setup never hangs (#355).
    if (ended.error || ended.status !== 0) {
      try {
        process.kill(pid, "SIGKILL");
      } catch {
        /* already gone */
      }
    }
    return Promise.resolve();
  }
  const all = [...programsUnder(pid), pid];
  const signal = (name) => {
    for (const id of all) {
      try {
        process.kill(id, name);
      } catch {
        /* already gone */
      }
    }
  };
  signal("SIGTERM");
  const forcedAt = Date.now() + KILL_GRACE_SECONDS * 1000;
  return new Promise((resolve) => {
    const look = () => {
      if (!all.some(stillRuns)) return resolve();
      if (Date.now() >= forcedAt) {
        signal("SIGKILL");
        return resolve();
      }
      setTimeout(look, 100);
    };
    look();
  });
}

/**
 * A time-limited call (spec #354): spawns `file` with `args` and spawn's `options` (the caller's standard streams; `capture` pipes standard
 * output and returns it as `stdout`), and when `seconds` pass before the call ends, ends it and every program it started (endTree), then calls
 * `marker(SIGN_IN_MARKER + "\n")` when the caller gave one (tee-errors writes it to the errors file; a caller with none gets no marker line),
 * and answers code SIGN_IN_TIMED_OUT. It ends nothing when the call has already exited. The call stays in this process's group, so Ctrl+C and
 * closing the window end it as they end setup. `started(child)` sees the call as it starts (tee-errors reads its error stream there).
 * Resolves { code, timedOut, stdout }; a call that can't start rejects with spawn's error.
 */
export function runWithLimit(file, args, { seconds = signInSeconds(), options = {}, capture = false, marker = null, started = () => {}, platform = process.platform, env = process.env } = {}) {
  return new Promise((resolve, reject) => {
    const stdio = capture ? [options.stdio?.[0] ?? "inherit", "pipe", options.stdio?.[2] ?? "inherit"] : options.stdio;
    const child = spawn(file, args, { ...options, stdio });
    let out = "";
    let exited = false;
    let timedOut = false;
    let ended = Promise.resolve();
    if (capture) {
      child.stdout.setEncoding("utf8");
      child.stdout.on("data", (chunk) => (out += chunk));
    }
    started(child);
    const timer = setTimeout(() => {
      if (exited || child.exitCode !== null || child.signalCode !== null) return;
      timedOut = true;
      // The marker once the tree is ended, so it is the errors file's last line on every system (a tool may say something as it ends).
      ended = endTree(child.pid, { platform, env }).then(() => marker?.(`${SIGN_IN_MARKER}\n`));
    }, seconds * 1000);
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    // A program the call started that escaped the tree may still hold its streams open: after a time-limit end the call's own exit, and the
    // end of the programs found under it (endTree), is enough.
    child.on("exit", () => {
      exited = true;
      clearTimeout(timer);
      if (timedOut) ended.then(() => resolve({ code: SIGN_IN_TIMED_OUT, timedOut, stdout: out }));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (!timedOut) resolve({ code: code ?? 1, timedOut, stdout: out });
    });
  });
}

/**
 * The sign-in stop's table (the rows after the tool's own readings), first match wins. Each row: its cause word, the pattern, the stop
 * sentence and the guide key. The time-limit row is first and matched on the marker (signInTimedOut on the whole text), ahead of every
 * reading: its sentence names the limit in force, and it has no "Microsoft said:" line. The other rows match on the reason as REGISTER_TABLE's.
 * The several-accounts text never comes from `auth login` (it is a register stop), so the sign-in step never reads it.
 */
export const SIGN_IN_TABLE = Object.freeze([
  {
    cause: "time-limit",
    marker: true,
    key: "the browser didn't come back to setup within",
    sentence: signInLimitSentence,
  },
  {
    cause: "aadsts",
    pattern: MICROSOFT_CODE,
    key: "Sign-in didn't finish: Microsoft refused it",
    sentence:
      "Sign-in didn't finish: Microsoft refused it. Check that you signed in with your Microsoft 365 work or school account. If you did, this is for your IT admin: give them the line below, because its AADSTS code is what they look up in the sign-in logs.",
  },
]);

/** The stop for a sign-in refusal the table cannot place: today's sentence, the fallback of a working path, and its guide key. */
export const SIGN_IN_NOTHING = Object.freeze({
  key: "If your account was refused",
  sentence: "Sign-in didn't finish. If your account was refused, ask your IT admin whether Copilot Managed Runtime is turned on for you.",
});

/**
 * The stop after a failed setup tool call, picked from what the tool printed on its error stream (`text`, colour codes and all): { cause,
 * sentence, line }, or null for a step this Module doesn't read ("register" and "sign-in"). `withId`: whether an environment ID was given
 * (the register step's path; the sign-in step has none).
 * `fallback`: the shell's clause, the first sentence of a stop that keeps the tool's lead after it. `platform`: windows or mac (the Git
 * Credential Manager stop is the platform's). `env` and `reading`: the run's variables and the computer's proxy settings, as toolLead takes them
 * (with no `reading`, the computer's own settings are read, once, and only when a rule needs them).
 * A sign-in the time limit ended (the marker, #355) is the time-limit row before anything else, with an empty line.
 * First the readings gcmSaid (the tool refusing for Git Credential Manager, "gcm") and toolLead (a certificate, an unreachable service or a
 * proxy, "tool") give, called as they are (their words and retry rule stay theirs). Then the table's rows on the reason, then "nothing" (a refusal setup cannot place). `line` is the "Microsoft said:" line (errorLine), "" when the tool said
 * nothing a person can use.
 * `account`: the account accountState read (#359). A register row but several accounts, and a register refusal setup can't place, end with
 * the register account sentence (accountTail: named when it is a plain account name, else unnamed); a sign-in row (an AADSTS refusal, and
 * one setup can't place) ends with the sign-in account sentence. The time limit and the readings' stops carry none.
 */
export function msStop(step, text, { withId = false, fallback, platform = "windows", env = {}, reading = () => readProxy({ env }), account = "" } = {}) {
  if (step !== "register" && step !== "sign-in") return null;
  fallback ??= step === "register" ? REGISTER_FALLBACK : SIGN_IN_FALLBACK;
  const all = String(text ?? "");
  // The time limit ended the sign-in (#355): checked first, on the marker, with no line of Microsoft's.
  const limit = SIGN_IN_TABLE.find((r) => r.marker);
  if (step === "sign-in" && signInTimedOut(all)) return { cause: limit.cause, sentence: limit.sentence(signInSeconds(env)), line: "" };
  const reason = errorReason(all);
  const line = lineOfReason(reason);
  const gcm = gcmSaid(all, platform);
  if (gcm) return { cause: "gcm", sentence: gcm, line };
  const lead = toolLead(line, { env, reading });
  if (lead) return { cause: "tool", sentence: [fallback, lead].join(" "), line };
  if (step === "sign-in") {
    const signIn = SIGN_IN_TABLE.find((r) => !r.marker && r.pattern.test(reason));
    const [cause, sentence] = signIn ? [signIn.cause, signIn.sentence] : ["nothing", SIGN_IN_NOTHING.sentence];
    return { cause, sentence: `${sentence} ${accountTail("sign-in")}`, line };
  }
  const path = withId ? "with-id" : "no-id";
  const row = REGISTER_TABLE.find((r) => r.sentences[path] !== undefined && r.pattern.test(reason));
  if (row?.cause === "accounts") return { cause: row.cause, sentence: row.sentences[path], line };
  const [cause, sentence] = row ? [row.cause, row.sentences[path]] : ["nothing", REGISTER_NOTHING[path].sentence];
  return { cause, sentence: `${sentence} ${accountTail("register", account)}`, line };
}

/** A stop (msStop's answer) as the window shows it: the sentence, then a blank line and "Microsoft said: <line>" when there is a line. */
export const msStopText = ({ sentence, line }) => (line ? `${sentence}\n\nMicrosoft said: ${line}` : sentence);

// ---- Networks that need a proxy (#377; docs/adr/0022: one more try through the computer's proxy, never a sign-in) ----

/**
 * A host setup accepts from the computer's settings or the run's own: letters, digits, dots and hyphens only (no user name, "@",
 * space, quote, %, !, &, |, ^, underscore or IPv6 address); a port only as digits. Anything else is never used, so a strange value
 * can't run as a command in cmd or bash.
 */
const SAFE_HOST = /^[A-Za-z0-9.-]+$/;
const SAFE_PORT = /^\d{1,5}$/;
const safeAddress = (host, port) => (SAFE_HOST.test(host) && SAFE_PORT.test(port) ? `http://${host.toLowerCase()}:${Number(port)}` : "");

/** The reader's answer when there is no proxy to use (also anything it can't read). */
const NO_PROXY_SETTING = Object.freeze({ kind: "none", address: "", leaveOut: Object.freeze([]) });

/** Windows' internet settings keys the reader asks reg.exe about: the current user's, and the policy that can make them the computer's. */
export const PROXY_KEYS = Object.freeze({
  user: "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings",
  policy: "HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\CurrentVersion\\Internet Settings",
});

/**
 * The computer's proxy from what reg.exe prints for the two queries (PROXY_KEYS, one text): { kind, address, leaveOut }.
 * kind "proxy": ProxyEnable 1 with a ProxyServer (a plain host:port for every scheme, or a per-scheme list's https= entry), the
 * address as http://<host>:<port>, and ProxyOverride's addresses to leave out (plain hosts, IP addresses and .domain, with *.domain
 * written .domain; <local> and other wildcards dropped). kind "script": an AutoConfigURL and no enabled proxy for secure
 * connections (setup can't read a proxy script). kind "none": anything else, ProxySettingsPerUser 0 (policy sets one proxy for the
 * whole computer, which this reader doesn't read), and any host or port the safety rule refuses. "Automatically detect settings"
 * is not read: it is on by default.
 */
export function parseWindowsProxy(text) {
  const values = {};
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const m = /^ {4}(\S(?:.*?\S)?) {4}(REG_[A-Z_]+)(?: {4}(.*))?$/.exec(line);
    if (m && !(m[1] in values)) values[m[1]] = (m[3] ?? "").trim();
  }
  const dword = (name) => (/^0x[0-9a-f]+$/i.test(values[name] ?? "") ? Number.parseInt(values[name], 16) : null);
  if (dword("ProxySettingsPerUser") === 0) return NO_PROXY_SETTING;
  if (dword("ProxyEnable") === 1 && values.ProxyServer) {
    const server = values.ProxyServer;
    let target = server;
    if (server.includes("=")) target = server.split(";").map((part) => /^https=(.*)$/i.exec(part.trim())?.[1] ?? "").find(Boolean) ?? "";
    if (target) {
      const m = /^(?:http:\/\/)?([^:/]*):([^:/]*)\/?$/i.exec(target);
      const address = m ? safeAddress(m[1], m[2]) : "";
      return address ? { kind: "proxy", address, leaveOut: proxyOverride(values.ProxyOverride) } : NO_PROXY_SETTING;
    }
  }
  return values.AutoConfigURL ? { kind: "script", address: "", leaveOut: [] } : NO_PROXY_SETTING;
}

// ProxyOverride's addresses to leave out of the proxy: plain hosts, IP addresses and .domain (*.domain written .domain); <local>,
// any other wildcard and anything the safety rule refuses are dropped. The Mac's ExceptionsList is read the same way (an array).
function proxyOverride(value) {
  const kept = [];
  for (const entry of (Array.isArray(value) ? value : String(value ?? "").split(";")).map((e) => String(e).trim())) {
    const name = entry.startsWith("*.") ? entry.slice(1) : entry;
    if (name && !name.includes("*") && SAFE_HOST.test(name) && !kept.includes(name.toLowerCase())) kept.push(name.toLowerCase());
  }
  return kept;
}

/** The one program and argument the Mac's reader starts, by its full path (tests/lint/installer-network.mjs allows no other scutil). */
export const SCUTIL_PROXY = "/usr/sbin/scutil --proxy";

/**
 * The Mac's proxy from what /usr/sbin/scutil --proxy prints (a dictionary of "<key> : <value>" lines, ExceptionsList an <array>), as
 * parseWindowsProxy answers. kind "proxy": HTTPSEnable 1 with HTTPSProxy and HTTPSPort, else the same for HTTP (HTTPEnable,
 * HTTPProxy, HTTPPort), the address as http://<host>:<port>, and ExceptionsList's addresses to leave out (as ProxyOverride's: *.domain
 * written .domain, other wildcards and ranges dropped). kind "script": ProxyAutoConfigEnable 1 or ProxyAutoDiscoveryEnable 1 and no
 * enabled HTTPS or HTTP proxy (setup can't read a proxy script or automatic discovery). kind "none": anything else, and any host or port
 * the safety rule refuses (an underscore, an IPv6 address, a user name).
 */
export function parseMacProxy(text) {
  const values = {};
  let list = null;
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const array = /^\s*(\w+) : <array> \{\s*$/.exec(line);
    if (array) {
      list = values[array[1]] = [];
      continue;
    }
    if (list && /^\s*\}\s*$/.test(line)) {
      list = null;
      continue;
    }
    const m = /^\s*(\w+) : (.*?)\s*$/.exec(line);
    if (!m) continue;
    if (list) list.push(m[2]);
    else if (!(m[1] in values)) values[m[1]] = m[2];
  }
  const on = (name) => values[name] === "1";
  for (const scheme of ["HTTPS", "HTTP"]) {
    if (on(`${scheme}Enable`) && values[`${scheme}Proxy`] && values[`${scheme}Port`]) {
      const address = safeAddress(values[`${scheme}Proxy`], values[`${scheme}Port`]);
      return address ? { kind: "proxy", address, leaveOut: proxyOverride(values.ExceptionsList ?? []) } : NO_PROXY_SETTING;
    }
  }
  return on("ProxyAutoConfigEnable") || on("ProxyAutoDiscoveryEnable") ? { kind: "script", address: "", leaveOut: [] } : NO_PROXY_SETTING;
}

// Runs a program by its full path and returns what it printed; "" when it couldn't run or failed.
function execText(file, args) {
  const result = spawnSync(file, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
  return result.status === 0 ? result.stdout : "";
}

/** reg.exe by its full path in the system folder (#377): a bare name would find a reg.exe in the current folder or earlier on PATH first. */
export const regExe = (env = process.env) => path.win32.join(env.SystemRoot || env.windir || "C:\\Windows", "System32", "reg.exe");

/**
 * The proxy this computer is set to use, as { kind, address, leaveOut } (parseWindowsProxy, parseMacProxy). It never throws: anything
 * it can't read is "none". With MORDECAI_PROXY_SETTINGS set (the harness's lever, never a Manager's), it reads that file, which holds
 * what reg.exe (Windows) or scutil (a Mac) prints, and asks the computer nothing. Without it, it starts reg.exe by its full path in the
 * system folder on Windows, or /usr/sbin/scutil --proxy on a Mac (`exec(file, args)` returns what the program printed). Any other
 * system reads none.
 */
export function readProxy({ env = process.env, exec = execText, platform = process.platform } = {}) {
  try {
    const lever = env.MORDECAI_PROXY_SETTINGS;
    if (platform === "darwin") {
      const [program, ...args] = SCUTIL_PROXY.split(" ");
      return parseMacProxy(lever ? fs.readFileSync(lever, "utf8") : exec(program, args));
    }
    if (platform !== "win32") return NO_PROXY_SETTING;
    if (lever) return parseWindowsProxy(fs.readFileSync(lever, "utf8"));
    const reg = regExe(env);
    return parseWindowsProxy(`${exec(reg, ["query", PROXY_KEYS.user])}\n${exec(reg, ["query", PROXY_KEYS.policy, "/v", "ProxySettingsPerUser"])}`);
  } catch {
    return NO_PROXY_SETTING;
  }
}

/**
 * curl's connection exit codes (#377): 5 (the proxy's name didn't resolve), 6 (the host's didn't), 7 (no connection), 28 (timed out)
 * and 56 (the connection broke). The one rule for a curl call that couldn't connect: the Windows getter (Get-Mordecai.cmd), which
 * runs before Node.js exists, holds a copy of it, and the installer lint holds the copy equal to this.
 */
export const CURL_NETWORK_CODES = Object.freeze(["5", "6", "7", "28", "56"]);

/** The cause of a curl call that ended with exit code `code`: "network" for a connection code (CURL_NETWORK_CODES), else "". */
export const curlCause = (code) => (CURL_NETWORK_CODES.includes(String(code ?? "").trim()) ? "network" : "");

/**
 * curl's exit codes that give the proxy stop when the call went through a proxy (#377): the connection codes (CURL_NETWORK_CODES),
 * and 22 (curl 8 with --fail ends a proxy's refusal of the tunnel, 403 or 407, with 22: "The requested URL returned error: 407";
 * measured with curl 8.21 on Windows), 35 (an inspecting proxy broke the handshake) and 52 (it answered nothing). The one rule for a
 * curl call through a proxy that couldn't get through: the three Windows shells that download before Node.js exists (the getter's
 * retry, and the Node.js download's on both routes) each hold a copy of it, and the installer lint holds each copy equal to this.
 */
export const CURL_PROXY_STOP_CODES = Object.freeze(["5", "6", "7", "22", "28", "35", "52", "56"]);

/**
 * The cause of a curl call that ended with exit code `code`, given the proxy it used (`used`: usedProxy's answer): through a proxy,
 * "network" for any of CURL_PROXY_STOP_CODES, so the stop choice names the proxy; with none, curlCause's.
 */
export const curlStopCause = (code, used = runProxy("")) =>
  used.address ? (CURL_PROXY_STOP_CODES.includes(String(code ?? "").trim()) ? "network" : "") : curlCause(code);

/**
 * The Mac Update icon's words (#383): the line it shows before it fetches the getter once more through the Mac's proxy, and its stop,
 * "Couldn't download the Mordecai updater." then the proxy or script paragraph in place of today's advice (connection). Plain ASCII.
 */
export const UPDATE_ICON_WORDS = Object.freeze({
  retry: "The Mac couldn't connect to GitHub directly. This Mac is set to use a proxy, as your browser does, so the update tries once more through it.",
  first: "Couldn't download the Mordecai updater.",
  connection: "Check your internet connection and try again.",
  proxy: "This Mac is set to use a proxy, and the connection through it failed. This is for your IT admin: the proxy may ask for a sign-in, which setup can't give, or it may block GitHub. Show them the curl line above.",
  script: "This Mac finds its proxy through a proxy script, which setup can't read. This is for your IT admin: ask them to put the proxy's address in the HTTPS_PROXY setting for your account.",
});

/**
 * The Mac Update icon's message after its fetch of the getter failed with curl exit code `code`, by the stop choice (stopChoice): the
 * proxy paragraph when the fetch went through a proxy (the run's own, or the retry's), the script paragraph when there was none and the
 * Mac finds its proxy through a script, else today's words byte for byte. `env`: the icon's environment; `reading`: readProxy's answer,
 * or a function that reads it (called only for a connection code with no proxy).
 */
export function updateIconStop(code, { env = process.env, reading = () => readProxy({ env }) } = {}) {
  const used = usedProxy("curl", env);
  const choice = stopChoice(curlStopCause(code, used), { used, reading });
  const paragraph = { proxy: UPDATE_ICON_WORDS.proxy, script: UPDATE_ICON_WORDS.script }[choice];
  return `${UPDATE_ICON_WORDS.first} ${paragraph ?? UPDATE_ICON_WORDS.connection}`;
}

/**
 * The Mac's stop after setup's own Git Credential Manager download failed with curl exit code `code` (#383), by the stop choice: its
 * first sentence, then the proxy or script sentence with GitHub and the curl line in the Terminal window; else the download stop as it
 * was (gcmStop mac download). `env` and `reading` as updateIconStop's.
 */
export function gcmDownloadStop(code, { env = process.env, reading = () => readProxy({ env }) } = {}) {
  const used = usedProxy("curl", env);
  const choice = stopChoice(curlStopCause(code, used), { used, reading });
  const sentence = choiceSentence(choice, "GitHub", "the curl line in the Terminal window");
  return sentence ? `Couldn't download Git Credential Manager from GitHub. ${sentence}` : gcmStop("mac", "download");
}

/**
 * The Windows getter's words on a network that needs a proxy (#377, #380): its retry line and its three stops, each "Setup stopped:
 * couldn't download Mordecai." then the lines below. Get-Mordecai.cmd runs before Node.js exists, so it echoes its own copy, which
 * the installer lint holds to these (<N>: curl's exit code, %STOP_CODE% in the getter). The proxy add-on after the certificate retry
 * line is PROXY_ADD_ON. Plain ASCII.
 */
export const GETTER_PROXY_WORDS = Object.freeze({
  retry: "Windows couldn't connect to GitHub directly. This computer is set to use a proxy, as your browser does, so setup tries once more through it.",
  stopped: "Setup stopped: couldn't download Mordecai.",
  proxy: "This computer is set to use a proxy, and the connection through it failed. This is for your IT admin: the proxy may ask for a sign-in, which setup can't give, or it may block GitHub.",
  afterRetry: "Show them the curl line above.",
  code: "Tell them curl ended with code <N>.",
  script: "This computer finds its proxy through a proxy script, which setup can't read. This is for your IT admin: ask them to put the proxy's address in the HTTPS_PROXY setting for your Windows account.",
  connection: "Check your internet connection and try again.",
  connectionIt: "If websites open in your browser but this still stops, a company proxy or filter may be in the way. This is for your IT admin: tell them curl ended with code <N>.",
});

/**
 * The Mac's pasted Terminal lines (#315): the one place their text lives. `macLine({ repo, kind })` writes the line of a kind
 * (install, gestalt, uninstall) for a repository ("owner/name"); `mac-line <repo> <kind>` prints it. The guide's three lines, the
 * README's line and the header comments of the Mac getter and uninstaller are copies, and so is the line the release workflow prints
 * into every release's notes (it calls the command); the installer lint holds each to this text.
 *
 * Each line holds its download in a variable and runs it only when curl succeeded (`|| s=""`: a download that dropped part-way, or
 * a curl that failed after printing something, runs nothing) and the text starts with `#!`. It asks the raw address first and the same
 * script as a release download on github.com only when that gave no script (#316), so a filter that blocks the raw host but lets
 * release downloads through no longer stops the Manager. On success it runs the script it downloaded (from whichever address gave
 * it) with `/bin/bash -c "$s"`, the Terminal as its input, as the line always did. Otherwise it prints the stop (after the curl error
 * lines of both addresses) and sets the status to 1 with `(exit 1)`: the line never calls `exit` itself, which would close the
 * Terminal window. A `!` appears only inside single quotes (the shell a paste reaches expands history). The text works in zsh and in
 * the bash 3.2 macOS ships.
 */
export const MAC_LINE_KINDS = Object.freeze(["install", "gestalt", "uninstall"]);
export function macLine({ repo, kind }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(String(repo ?? ""))) throw new Error(`macLine: the repository must be owner/name, not ${JSON.stringify(repo)}`);
  if (!MAC_LINE_KINDS.includes(kind)) throw new Error(`macLine: the kind must be one of ${MAC_LINE_KINDS.join(", ")}, not ${JSON.stringify(kind)}`);
  const file = kind === "uninstall" ? "uninstall-mac.sh" : "get-mordecai.sh";
  const proxy = "Check that this Mac is online and try again. If it is, your company network may be blocking GitHub, or this Mac may need a proxy: ask your IT admin (the curl line above, if there is one, names the address).";
  const stop = kind === "uninstall"
    ? `Uninstall stopped: couldn't download Mordecai's uninstaller, so nothing was removed. ${proxy}`
    : `Setup stopped: couldn't download Mordecai's setup program. ${proxy} Or download Mordecai.zip in your browser from https://github.com/${repo}/releases/latest/download/Mordecai.zip and do what INSTALL.md says for this message (under If something goes wrong).`;
  const run = `${kind === "gestalt" ? "MORDECAI_GESTALT=1 " : ""}/bin/bash -c "$s"`;
  // The first address is the raw host, as every line pasted or published before has asked; the second is the same file on the "installer"
  // release (installer.yml keeps it there), asked only when the first gave no script. The loop stops at the first answer that came from a
  // successful curl and starts with `#!`; a failed curl, a block page or a partial download leaves `s` empty or wrong and the next address is tried.
  const first = `https://raw.githubusercontent.com/${repo}/main/scripts/install/${file}`;
  const second = `https://github.com/${repo}/releases/download/installer/${file}`;
  return `for u in ${first} ${second}; do s="$(curl -fsSL "$u")" || s=""; case "$s" in '#!'*) break;; esac; done; case "$s" in '#!'*) ${run};; *) echo "${stop}"; (exit 1);; esac`;
}

/**
 * The Node.js download's words on a network that needs a proxy (#377, #384), on both Windows routes: its retry line, and its stop's
 * lead, site, detail (what to show IT, by route: ps or node) and last sentence (<floor>: the Node.js floor). install-windows.cmd and
 * install-windows.ps1 download Node.js before it exists, so each holds its own copy of nodeDownloadStop's rendering (<floor> written
 * %NODE_FLOOR% or $NodeFloor), which the installer lint holds to it. The proxy add-on after the certificate retry line is
 * PROXY_ADD_ON. Plain ASCII.
 */
export const NODE_DOWNLOAD_PROXY_WORDS = Object.freeze({
  retry: "Windows couldn't connect to nodejs.org directly. This computer is set to use a proxy, as your browser does, so setup tries once more through it, and uses it for the rest of this run.",
  lead: "Couldn't download Node.js from nodejs.org.",
  site: "nodejs.org",
  detail: Object.freeze({ node: "the curl line above", ps: "the curl line in the window behind this message" }),
  also: "They can also install Node.js <floor> or newer (an LTS version) on this computer.",
});

/** The Node.js download's stop for the stop choice `choice` (proxy or script) on `route` (ps or node), the floor written `floor`. */
export function nodeDownloadStop(choice, route, floor = "<floor>") {
  const w = NODE_DOWNLOAD_PROXY_WORDS;
  return `${w.lead} ${choiceSentence(choice, w.site, w.detail[route])} ${w.also.replace("<floor>", floor)}`;
}

/**
 * The Node.js download's stop on `route` (ps or node) after its last try ended with curl's exit code `code` (#384): the stop choice
 * (stopChoice) with a connection code (CURL_NETWORK_CODES) as the network cause, curl's proxy from the run's variables `env`
 * (usedProxy) and the computer's proxy `reading` (by default the computer's, read with `env`'s lever); the proxy or script stop (nodeDownloadStop, the floor written `floor`), or "" for
 * the download's own words. Both Windows routes run before Node.js exists and hold their own copy of this choice, which the installer
 * lint holds to this order (NODE_STOP_CHOICE).
 */
export function nodeDownloadProxyStop(route, code, { env = {}, reading = () => readProxy({ env }), floor = "<floor>" } = {}) {
  const choice = stopChoice(curlCause(code), { used: usedProxy("curl", env), reading });
  return choice === "proxy" || choice === "script" ? nodeDownloadStop(choice, route, floor) : "";
}

/** The reader's answer on one line, as the print command shows it: "none", "script", or "proxy <address>[ <list,to,leave,out>]". */
export const proxyLine = (reading) => [reading.kind, reading.address, reading.leaveOut.join(",")].filter(Boolean).join(" ");

/** The file in the setup folder that keeps the error text of an npm call's last run, for its stop (npm-log, tee-errors, npm-stop). */
export const NPM_ERRORS = "npm-error.txt";

/** The time in an npm debug log's name (<time>-debug-<n>.log: when npm started, ":" and "." written "_"), in ms; NaN for another name. */
export function npmLogTime(name) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2})_(\d{2})_(\d{2})_(\d{3})Z-debug-\d+\.log$/.exec(String(name));
  return m ? Date.parse(`${m[1]}T${m[2]}:${m[3]}:${m[4]}.${m[5]}Z`) : NaN;
}

/**
 * npm's log folder, found the way npm finds it: its logs-dir setting, else _logs in its cache. `ask(key)` is what
 * `npm config get <key>` prints ("null" for a setting that isn't set). null when npm names neither.
 */
export function npmLogsFolder(ask) {
  const setting = (key) => {
    const value = String(ask(key) ?? "").trim();
    return value && value !== "null" && value !== "undefined" ? value : "";
  };
  const dir = setting("logs-dir");
  if (dir) return dir;
  const cache = setting("cache");
  return cache ? path.join(cache, "_logs") : null;
}

/**
 * The debug log of the npm call that started at `since` (ms): among the logs in `folder` whose name time is at or after it, the
 * oldest whose "verbose argv" line starts with the call's command word (`command`: "ci", "install"). The whole argv line is not
 * compared: npm masks parts of paths in it. Its text, or null (no folder, or npm wrote no such log: logs-max 0).
 */
export function npmDebugLog(folder, since, command) {
  let names;
  try {
    names = fs.readdirSync(folder);
  } catch {
    return null;
  }
  const logs = names
    .map((name) => ({ name, at: npmLogTime(name) }))
    .filter(({ at }) => at >= since)
    .sort((a, b) => a.at - b.at || a.name.localeCompare(b.name));
  for (const { name } of logs) {
    let text;
    try {
      text = fs.readFileSync(path.join(folder, name), "utf8");
    } catch {
      continue;
    }
    if (/^\d+ verbose argv (.*)$/m.exec(text)?.[1].startsWith(`"${command}"`)) return text;
  }
  return null;
}

// One of npm's error lines, as its debug log writes it ("<n> error <text>") or its error stream ("npm error <text>").
const NPM_ERROR_LINE = /^(?:\d+ error|npm error)(?: (.*))?$/;
const npmErrorLines = (text) =>
  withoutColour(text)
    .split(/\r\n|\r|\n/)
    .map((line) => NPM_ERROR_LINE.exec(line.trim()))
    .filter(Boolean)
    .map((m) => (m[1] ?? "").trim());

// The lines npm prints as keys of a failure, never the line that says what happened, and its pointer to its own log file.
const NPM_KEY_LINE = /^(?:errno|syscall|path|dest|command)\b/;
const NPM_LOG_FILE_LINE = /^A complete log of this run can be found in/i;
// A program application control refused to start (Windows only): a spawn of a .exe that failed with UNKNOWN (Node.js has no name for
// Windows error 1260, "access disabled by policy"), EPERM or EACCES; or Windows' or AppLocker's own words. The failure also arrives
// nested in an install script's own ("Command failed: node ...\bin\esbuild --version"), so it is looked for anywhere in the text.
const SPAWN_REFUSED = /\bspawn(?:Sync)?[ \t]+(.+?\.exe)[ \t]+(?:UNKNOWN|EPERM|EACCES)\b/i;
const POLICY_WORDS = /blocked by group policy|blocked by your system administrator|This program is blocked|Application Control|AppLocker|Code Integrity|\berror 1260\b/i;
const CACHE_NOTE = /root-owned files/i;

/**
 * The evidence in npm's error lines that application control stopped a program the install started: { line, program } (the line that
 * holds it, the program's file name, "" when none is named), or null. Windows evidence only; the caller decides whether it applies.
 */
export function npmBlocked(lines) {
  for (const line of lines) {
    const spawn = SPAWN_REFUSED.exec(line);
    if (spawn) return { line, program: spawn[1].split(/[\\/]/).pop() };
  }
  for (const line of lines) {
    if (POLICY_WORDS.test(line)) return { line, program: /([\w.-]+\.exe)\b/i.exec(line)?.[1] ?? "" };
  }
  return null;
}

// A bare address: IPv4 (with a port) or IPv6 (compressed or in full, with brackets and a port).
const BARE_IPV4 = /(?<![\w.])(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?(?![\w.])/g;
const BARE_IPV6 =
  /(?<![\w:])\[?(?:(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}|(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,6})?::(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,6})?)\]?(?::\d+)?(?![\w:])/gi;

/**
 * The one cleaning of the line "npm said:" quotes (#331, on #381's hidePrivate, which runs first: web addresses with a sign-in, ids,
 * emails, a user folder as <user folder>, a host:port after connect and the like): the target after "connect <CODE>" and
 * "getaddrinfo <CODE>" (a host name, which hidePrivate leaves) as <address>, every bare IPv4 and IPv6 address, with or without a port,
 * as <address>, and every other absolute path (a drive path, a share path) as <path>. A callable function of its own, so the skip
 * decision and the stops use it without the stop-maker.
 */
export function cleanNpmText(text) {
  return hidePrivate(String(text ?? ""))
    .replace(/\b(connect|getaddrinfo) ([A-Z][A-Z0-9_]+) (?!<)\S+/g, "$1 $2 <address>")
    .replace(BARE_IPV4, "<address>")
    .replace(BARE_IPV6, "<address>")
    .replace(/(?<![\w<])[A-Za-z]:[\\/][^\s'"<>|*?]*/g, "<path>")
    .replace(/\\\\[\w.$-]+\\[^\s'"<>|*?]*/g, "<path>");
}

/**
 * What npm said when a call failed, from its debug log or its error text: { cause, code, line, program, cacheOwner }. The cause is
 * the "error code" line's code through NPM_CAUSES ("unknown" with no code), but a program application control refused to start
 * (npmBlocked, Windows evidence: `windows` false on a Mac, where it never matches) is "blocked", whatever the code; `program` is its
 * file name. `cacheOwner`: npm printed its root-owned cache note. The line, for the stop's "npm said:", is the first line after the
 * code line that is no key line (errno, syscall, path, dest, command) and not npm's log-file line (for a blocked program, the evidence
 * line), cleaned (cleanNpmText), cut to ERROR_LINE_MAX, then " (<CODE>)"; the code alone when the text is missing or holds an
 * address, a user name or the trust option, checked before it is cleaned. For a "failed, reason:" line the text is what follows
 * "reason: " up to the first ";" (which drops Node.js's own hint). A code that is only a number (a package script's exit code) is not
 * shown; "" with no code and no evidence.
 */
export function npmLogSaid(text, { windows = true } = {}) {
  const lines = npmErrorLines(text);
  const code = lines.map((line) => /^code (\S+)$/.exec(line)?.[1]).find(Boolean) ?? "";
  const cacheOwner = CACHE_NOTE.test(lines.join("\n"));
  const blocked = windows ? npmBlocked(lines) : null;
  if (!code && !blocked) return { cause: "unknown", code: "", line: "", program: "", cacheOwner };
  const syscall = lines.map((line) => /^syscall (\S+)$/.exec(line)?.[1]).find(Boolean) ?? "";
  const cause = blocked ? "blocked" : npmCause(code, syscall);
  const codeAt = lines.findIndex((line) => /^code \S+$/.test(line));
  const said = blocked
    ? blocked.line
    : (lines.slice(codeAt + 1).find((line) => line && !NPM_KEY_LINE.test(line) && !NPM_LOG_FILE_LINE.test(line)) ?? "");
  const failed = said.indexOf("failed, reason: ");
  let raw = failed >= 0 ? said.slice(failed + "failed, reason: ".length).split(";")[0].trim() : said.trim();
  if (raw.includes("://") || raw.includes("@") || raw.includes(TRUST_OPTION)) raw = "";
  const shown = code && !/^\d+$/.test(code) ? ` (${code})` : "";
  const clean = raw ? plainLine(cleanNpmText(raw), ERROR_LINE_MAX - shown.length) : "";
  return { cause, code, line: clean ? `${clean}${shown}` : shown ? code : "", program: blocked?.program ?? "", cacheOwner };
}

/**
 * After an npm call failed: finds its debug log (npmLogsFolder from `ask`, npmDebugLog), keeps the log's error lines as the call's
 * error text in `errorsFile` (what npm-stop reads when the call runs only once), and returns the cause ("unknown" with no log).
 */
export function keepNpmLog(ask, since, command, errorsFile) {
  fs.rmSync(errorsFile, { force: true });
  const folder = npmLogsFolder(ask);
  const log = folder ? npmDebugLog(folder, since, command) : null;
  if (!log) return "unknown";
  fs.mkdirSync(path.dirname(errorsFile), { recursive: true });
  fs.writeFileSync(errorsFile, `${log.split(/\r?\n/).filter((line) => /^\d+ error\b/.test(line)).join("\n")}\n`);
  return npmLogSaid(log).cause;
}

// ---- The words that say how to run setup again, and how to get the newest Mordecai (#311, spec #305) ----

// rerun-table-begin: the one place this file names a way in (the installer lint reads everything outside these two markers).
/**
 * For each platform, the words of its default entry and of each entry a getter or an icon can name (MORDECAI_ENTRY): `rerun` is the
 * phrase for "run setup again" (`{folder}` is the Mordecai folder's path, shown in double quotes), `newest` the words that tell a
 * Manager to get the newest Mordecai (they fill npmStop's {newest}). A start the table doesn't know, or the other platform's, gets the
 * platform's default: today's words, with no folder.
 */
export const RERUN_TABLE = Object.freeze({
  windows: Object.freeze({
    default: Object.freeze({
      rerun: "double-click Install-Mordecai again",
      newest: "Download the newest Get-Mordecai.cmd and run it again",
    }),
    entries: Object.freeze({
      "get-mordecai": Object.freeze({
        rerun: 'double-click Get-Mordecai again, or Install-Mordecai in your Mordecai folder ("{folder}")',
        newest: "Download the newest Get-Mordecai.cmd and run it again",
      }),
      "get-mordecai-update": Object.freeze({
        rerun: 'double-click Get-Mordecai (or Update Mordecai) again, or Install-Mordecai in your Mordecai folder ("{folder}")',
        newest: "Download the newest Get-Mordecai.cmd and run it again",
      }),
    }),
  }),
  mac: Object.freeze({
    default: Object.freeze({
      rerun: "double-click Install-Mordecai again",
      newest: "Run the Terminal line in INSTALL.md (The quickest way) again to get the newest Mordecai",
    }),
    entries: Object.freeze({
      "terminal-line": Object.freeze({
        rerun: 'paste the Terminal line again, or double-click Install-Mordecai in your Mordecai folder ("{folder}")',
        newest: "Run the Terminal line in INSTALL.md (The quickest way) again to get the newest Mordecai",
      }),
      // No "again" in the newest words: this Manager did not come in by the line.
      "update-icon": Object.freeze({
        rerun: 'double-click Update Mordecai again, or Install-Mordecai in your Mordecai folder ("{folder}")',
        newest: "Run the Terminal line in INSTALL.md (The quickest way) to get the newest Mordecai",
      }),
    }),
  }),
});
// rerun-table-end

/** The row for a platform and an entry: the entry's own, else the platform's default. The entry is trimmed and read without regard to case, as MORDECAI_GESTALT is. */
function rerunRow(platform, entry) {
  if (!Object.hasOwn(RERUN_TABLE, platform)) throw new Error(`No platform ${platform}`);
  const { default: fallback, entries } = RERUN_TABLE[platform];
  const key = String(entry ?? "").trim().toLowerCase();
  return Object.hasOwn(entries, key) ? entries[key] : fallback;
}

/** Whether `entry` is a row of its own in the platform's table (not the default): a way in the Manager named. */
const rerunNamesEntry = (platform, entry) => Object.hasOwn(RERUN_TABLE[platform].entries, String(entry ?? "").trim().toLowerCase());

/**
 * The words that tell a Manager how to run setup again: the phrase of this platform ("windows" or "mac") and entry, with `folder`
 * (the Mordecai folder's path) in double quotes where the phrase names it. An empty, unknown or other-platform entry gives the default
 * phrase, which names no folder.
 */
export const rerunWords = (platform, entry, folder) => rerunRow(platform, entry).rerun.replace("{folder}", () => String(folder ?? ""));

/** The words that tell a Manager to get the newest Mordecai, for a platform and an entry (the default for an empty, unknown or other-platform one). */
export const newestWords = (platform, entry) => rerunRow(platform, entry).newest;

// ---- The stop choice on a network that needs a proxy (#377) ----

/** The window each route's stops point to: the PowerShell route's black window, the route without PowerShell's own, the Mac's Terminal. */
export const ROUTE_WORDS = Object.freeze({ ps: "the black window", node: "this window", mac: "the Terminal window" });

// ---- This computer already published Mordecai (spec #344, ticket #347) ----

/**
 * The earlier-publish question's answers, in order: the first, the default, stops (as Cancel, a closed dialog or Enter do); the
 * second goes on exactly as today. What each answer does is earlierPublishAct's alone; a shell acts on the chosen answer's act.
 */
export const EARLIER_PUBLISH_ANSWERS = Object.freeze(["Stop here", "Make a second app, with a new link"]);
/**
 * With put-back (variant 4, this folder's own ms.config.json found in its Git history; ticket #348): the first answer, the default, puts
 * that file back and goes on as an update; then the two usual answers. The answer that goes on is always the last one.
 */
export const EARLIER_PUBLISH_PUT_BACK_ANSWERS = Object.freeze(["Put back the file and update", ...EARLIER_PUBLISH_ANSWERS]);
/** The line after put-back wrote the file. */
export const PUT_BACK_LINE = "Setup put back this folder's own ms.config.json.";
const EARLIER_PUBLISH_PLATFORM = Object.freeze({ ps: "windows", node: "windows", mac: "mac" });
const SECOND_APP = "Going on makes a second app, with a new link, and the people who use the first one won't get this version.";
const COPY_LEAVING_OUT = "except ms.config.json, the generated folder and gestalt.config.json";
// The Update Mordecai icon's files, where each platform's installers write them (the Windows routes write a shortcut or a copy).
const UPDATE_ICON_FILES = Object.freeze({ windows: ["Update Mordecai.lnk", "Update Mordecai.cmd"], mac: ["Update Mordecai.command"] });

/** A folder's real path, read without case (NTFS and APFS ignore case by default): "" when it isn't there. */
function realFolder(folder) {
  if (!folder) return "";
  try {
    return fs.realpathSync.native(folder).replace(/[\\/]+$/, "").toLowerCase();
  } catch {
    return "";
  }
}

/**
 * The newest ms.config.json committed in this folder's own Git history that doesn't carry the original app id (setup commits the
 * Manager's own file after registering), as Git would check it out: a Buffer, or null when there is none, the folder has no Git history
 * of its own (a .git in it; never a parent folder's, nor one a GIT_DIR names), or Git can't be read. A commit that deleted the file is passed over.
 */
function ownConfigInHistory(appFolder, originalAppId) {
  if (!appFolder || !fs.existsSync(path.join(appFolder, ".git"))) return null;
  // None of the run's GIT_ variables: GIT_DIR would point Git at another repository than this folder's (#400).
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
  const git = (args, encoding) => spawnSync("git", ["-C", appFolder, ...args], { encoding, env, stdio: ["ignore", "pipe", "ignore"], windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
  const log = git(["log", "--format=%H", "--", "ms.config.json"], "utf8");
  if (log.status !== 0) return null;
  for (const commit of log.stdout.split(/\r?\n/).filter(Boolean)) {
    // --filters: the file as a checkout writes it (line ends included); a commit that deleted it has none, and is passed over.
    const blob = git(["cat-file", "--filters", `${commit}:ms.config.json`], "buffer");
    if (blob.status !== 0 || !blob.stdout?.length) continue;
    if (originalAppId && blob.stdout.toString("utf8").includes(originalAppId)) continue;
    return blob.stdout;
  }
  return null;
}

/**
 * Put back this folder's own ms.config.json (ticket #348, on the put-back answer): the newest committed one without the original app id
 * (ownConfigInHistory). { line } when it is written (the run then reads the installer's update rule again and goes on as an update), else
 * { stop }: the words of the stop, the Manager's move (each route's stop adds its own re-run line).
 */
export function putBack({ appFolder, originalAppId } = {}) {
  const stop = "Setup couldn't put back this folder's own ms.config.json: the file couldn't be changed. Close any program that has it open.";
  appFolder = folderPathAsRead(appFolder);
  const own = ownConfigInHistory(appFolder, originalAppId);
  if (!own) return { stop };
  try {
    fs.writeFileSync(path.join(appFolder, "ms.config.json"), own);
  } catch {
    return { stop };
  }
  return { line: PUT_BACK_LINE };
}

/**
 * What the earlier-publish answer at `position` (from 0) in `answers` (the list earlierPublish returned) does: "put-back" (the first,
 * when the list offers it), "go-on" (the last: register a second app) or "stop" (every other, as Cancel, a closed dialog or Enter do).
 */
export function earlierPublishAct(answers, position) {
  if (!Number.isInteger(position) || position < 0 || position >= answers.length) return "stop";
  if (position === answers.length - 1) return "go-on";
  if (position === 0 && answers[0] === EARLIER_PUBLISH_PUT_BACK_ANSWERS[0]) return "put-back";
  return "stop";
}

/** Is this run about to register: the app folder has no ms.config.json of its own (none, or one that still carries the original author's app id)? */
export function aboutToRegister(appFolder, originalAppId) {
  const file = path.join(appFolder, "ms.config.json");
  if (!fs.existsSync(file)) return true;
  return Boolean(originalAppId) && fs.readFileSync(file, "utf8").includes(originalAppId);
}

/**
 * Where the Windows installers write the Update and Uninstall icons, and where the earlier-publish question looks for them: { desktop,
 * programs }. MORDECAI_SHORTCUT_DIR stands in for both (the installer harness, tests/installer). Else the Desktop is where Windows keeps
 * it (often inside OneDrive; reg.exe by its full path, regExe, #377) and the Start menu's Programs folder is under APPDATA.
 */
export function windowsIconFolders(env = process.env) {
  if (env.MORDECAI_SHORTCUT_DIR) return { desktop: path.join(env.MORDECAI_SHORTCUT_DIR, "Desktop"), programs: path.join(env.MORDECAI_SHORTCUT_DIR, "Programs") };
  const key = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders";
  const value = /Desktop\s+REG_(?:EXPAND_)?SZ\s+(.+)/.exec(execText(regExe(env), ["query", key, "/v", "Desktop"]))?.[1]?.trim();
  const desktop = value ? value.replace(/%([^%]+)%/g, (whole, name) => env[name] ?? whole) : path.join(env.USERPROFILE || "", "Desktop");
  return { desktop, programs: path.join(env.APPDATA || "", "Microsoft", "Windows", "Start Menu", "Programs") };
}

/**
 * Where the Update Mordecai icon is now, as the states iconWhere and updateWhere read (made where one of its files exists): the Desktop
 * and the Start menu on Windows (the stand-in folders MORDECAI_SHORTCUT_DIR names, when set), the Desktop alone on the Mac.
 */
export function iconStates(platform, env = process.env) {
  const has = (folder) => Boolean(folder) && UPDATE_ICON_FILES[platform].some((name) => fs.existsSync(path.join(folder, name)));
  const state = (folder) => (has(folder) ? "made" : "missing");
  if (platform === "mac") return { desktop: state(env.HOME ? path.join(env.HOME, "Desktop") : "") };
  const { desktop, programs } = windowsIconFolders(env);
  return { desktop: state(desktop), programs: state(programs) };
}

/**
 * The earlier-publish question, asked on every route after the Node.js, folder and Git Credential Manager checks and before Microsoft's
 * setup tool is fetched: null when this run isn't about to register (aboutToRegister) or the setup folder records no earlier publish
 * (neither installed-version nor app-dir), else { text, answers }. The text is one of four variants: the recorded folder is still there
 * (with where Update Mordecai is now, from the icon files that exist: iconStates through updateWhere), it is gone, no folder is
 * recorded, or the recorded folder is this one (its ms.config.json was replaced or removed; how to run setup again is rerunWords', for
 * the way the Manager came in, MORDECAI_ENTRY). Folders are compared by real path, without case. `route` is ps, node or mac; `icons` stands in for the icon states (iconStates reads them from `env` otherwise).
 */
export function earlierPublish({ setupFolder, appFolder, originalAppId, route, env = process.env, icons } = {}) {
  if (!Object.hasOwn(EARLIER_PUBLISH_PLATFORM, route)) throw new Error(`No route ${route}`);
  const platform = EARLIER_PUBLISH_PLATFORM[route];
  appFolder = folderPathAsRead(appFolder);
  if (!aboutToRegister(appFolder, originalAppId)) return null;
  const appDirFile = path.join(setupFolder, "app-dir");
  const recorded = fs.existsSync(appDirFile) ? fs.readFileSync(appDirFile, "utf8").trim() : "";
  if (!recorded && !fs.existsSync(path.join(setupFolder, "installed-version"))) return null;
  const paragraphs = (...list) => ({ text: list.join("\n\n"), answers: [...EARLIER_PUBLISH_ANSWERS] });
  if (!recorded) {
    return paragraphs(
      `This computer already published Mordecai. ${SECOND_APP}`,
      `To update the Mordecai you already published, choose Stop here, then copy everything in this folder into the folder you published from, ${COPY_LEAVING_OUT}, and double-click Install-Mordecai there.`,
    );
  }
  const there = realFolder(recorded);
  if (!there) {
    return paragraphs(
      `This computer already published Mordecai, from the folder ${recorded}, which isn't there any more. ${SECOND_APP}`,
      "If you moved that folder, choose Stop here, then double-click Install-Mordecai in the folder you moved it to: it updates the app you already published.",
      "If you deleted it, choose Stop here, double-click Uninstall Mordecai, then install Mordecai the way you did the first time. If setup then lists an app you published before, choose it to keep its link.",
    );
  }
  if (there === realFolder(appFolder)) {
    if (ownConfigInHistory(appFolder, originalAppId)) {
      return {
        text: [
          "This computer already published Mordecai from this folder, but its ms.config.json, the file that says which app it is, was replaced or removed. Setup can put back this folder's own copy of that file and update the app you already published.",
          "Going on without it makes a second app, with a new link, and the people who use the first one won't get this version.",
        ].join("\n\n"),
        answers: [...EARLIER_PUBLISH_PUT_BACK_ANSWERS],
      };
    }
    return paragraphs(
      `This computer already published Mordecai from this folder, but its ms.config.json, the file that says which app it is, was replaced or removed. ${SECOND_APP}`,
      `If you have a copy of that file, choose Stop here, put it back in this folder, then ${rerunWords(platform, env.MORDECAI_ENTRY, appFolder)}.`,
    );
  }
  const update = updateWhere(icons ?? iconStates(platform, env), setupFolder);
  return paragraphs(
    `This computer already published Mordecai, from the folder ${recorded}. ${SECOND_APP}`,
    joinSentences([
      `To update the Mordecai you already published, choose Stop here, then double-click ${update}${update.includes("\n") ? "" : "."}`,
      `Or copy everything in this folder into ${recorded} ${COPY_LEAVING_OUT}, then double-click Install-Mordecai there.`,
    ]),
  );
}

/** A question as the black window asks it: the text, each answer numbered from 1, then "Type 1 or 2" (or "Type 1, 2 or 3"); Enter takes 1. */
export function numberedQuestion({ text, answers }) {
  const numbers = answers.map((_, i) => String(i + 1));
  const type = numbers.length > 1 ? `${numbers.slice(0, -1).join(", ")} or ${numbers.at(-1)}` : numbers[0];
  return `${text}\n\n${answers.map((answer, i) => `  ${i + 1}  ${answer}`).join("\n")}\nType ${type}`;
}

// ---- A new computer or a second publisher (spec #344, ticket #346) ----
// On a first install with no earlier publish recorded, setup asks Microsoft which apps this account can update (app list), and when the
// Manager picks one, downloads it (app clone), checks the download is a copy of Mordecai and lays this release over it with the update's
// own copy rule (adopt), so the run goes on as an update of that app. The three routes call these entries (#349 Windows, #351 Mac).

/**
 * The app's own parts an update keeps (every getter's update copy leaves them out, with node_modules and dist; the installer lint holds
 * the three getters to this list): the Git history, the generated connector code, which app it is, and the organization's own Gestalt.
 */
export const KEPT_ON_UPDATE = Object.freeze([".git", "generated", "ms.config.json", "gestalt.config.json"]);
/** The files a folder holds when it is a copy of Mordecai, for each platform: the ones each uninstaller recognises an app folder by. */
export const APP_FOLDER_MARKS = Object.freeze({
  windows: Object.freeze(["Install-Mordecai.cmd", "scripts/install/install-windows.ps1", "package.json"]),
  mac: Object.freeze(["Install-Mordecai.command", "scripts/install/install-mac.sh", "package.json"]),
});
/** The most apps the new-computer question lists (the newest published). */
export const MAX_APPS_LISTED = 10;
/** How long setup waits for the list of apps, in seconds: a list that takes longer counts as a failed read, and setup goes on. */
export const LIST_WAIT_SECONDS = 60;
/** The new-computer question's first answer, its default: registering goes on as today. */
export const NEW_APP_ANSWER = "Make a new app, with a new link";
const NEW_COMPUTER_TEXT =
  "Your account can already update these apps. Is one of them the Mordecai you published before, on another computer or with someone else?\n\n" +
  `Choose it to update that app: its link stays the same, and everyone who uses it gets this version. Or choose ${NEW_APP_ANSWER}.`;
const LIST_FAILED = "Setup couldn't list the apps your account can update, so it registers a new app.";

/** The route's window words (ROUTE_WORDS); a route that is none of ps, node and mac is an error, never another route's words. */
function routeWindow(route) {
  if (!Object.hasOwn(ROUTE_WORDS, route)) throw new Error(`No route ${route}`);
  return ROUTE_WORDS[route];
}

/** The tool's JSON answer in `text`, without colour codes and the lines around it (the first block of whole lines that parses), or null. */
function jsonIn(text) {
  const lines = withoutColour(text).split(/\r\n|\r|\n/);
  for (let start = 0; start < lines.length; start += 1) {
    if (!lines[start].trimStart().startsWith("{")) continue;
    for (let end = lines.length; end > start; end -= 1) {
      if (!lines[end - 1].trimEnd().endsWith("}")) continue;
      try {
        return JSON.parse(lines.slice(start, end).join("\n"));
      } catch {
        /* not this block */
      }
    }
  }
  return null;
}

/** A name on one line: line breaks, tabs and other control characters become spaces. */
const oneLine = (text) => [...String(text ?? "")].map((ch) => (ch < " " || ch === "\u007f" ? " " : ch)).join("").replace(/ {2,}/g, " ").trim();

/**
 * The new-computer question, out of what `app list --json --permission edit` printed (`text`) and the route key: { kind: "ask", text,
 * answers, apps } when the account can update any published app (the answers are NEW_APP_ANSWER, then one unique label per app,
 * "<display name> (last published <yyyy-mm-dd>)", a repeat getting " (2)", " (3)"; `apps` holds each app's id and name by the position of
 * its answer after the first), { kind: "none" } when it can update none, and { kind: "failed", text } when the text can't be read (the
 * list-failed line, with "Microsoft said:" and `said`, the tool's line, when it gave one). Only apps with edit access and a readable
 * publish date count, newest published first, at most MAX_APPS_LISTED.
 */
export function appListQuestion(text, route, said = "") {
  routeWindow(route);
  const answer = jsonIn(text);
  if (!answer || answer.success !== true || !Array.isArray(answer.items)) return { kind: "failed", text: msStopText({ sentence: LIST_FAILED, line: said }) };
  const published = answer.items
    .map((item) => ({ item, when: Date.parse(item?.lastDeployedTime ?? "") }))
    .filter(({ item, when }) => item?.hasEditAccess === true && typeof item.appId === "string" && item.appId && Number.isFinite(when))
    .sort((a, b) => b.when - a.when)
    .slice(0, MAX_APPS_LISTED);
  if (!published.length) return { kind: "none" };
  const answers = [NEW_APP_ANSWER];
  const apps = [];
  for (const { item, when } of published) {
    const name = oneLine(item.displayName) || item.appId;
    const label = `${name} (last published ${new Date(when).toISOString().slice(0, 10)})`;
    let unique = label;
    for (let n = 2; answers.includes(unique); n += 1) unique = `${label} (${n})`;
    answers.push(unique);
    apps.push({ id: item.appId, name });
  }
  return { kind: "ask", text: NEW_COMPUTER_TEXT, answers, apps };
}

/**
 * The list read, time-limited: runs `file` with `args` (the shell's setup-tool call, `app list --json --permission edit` with
 * --environment-id when the Manager typed one) through runWithLimit with standard output captured and no marker line, for `seconds`
 * (LIST_WAIT_SECONDS; a fixture passes a shorter one). A call cut off at the limit (exit SIGN_IN_TIMED_OUT, 124), a failed call or text that
 * can't be read is a failed read. `said()` gives the tool's line when the read failed. Resolves appListQuestion's answer with the call's `code`.
 */
export async function listApps(file, args, { route, seconds = LIST_WAIT_SECONDS, options = {}, said = () => "" } = {}) {
  routeWindow(route);
  let run;
  try {
    run = await runWithLimit(file, args, { seconds, options, capture: true });
  } catch {
    return { ...appListQuestion("", route, said()), code: 1 };
  }
  const read = run.code === 0 && !run.timedOut ? appListQuestion(run.stdout, route) : { kind: "failed" };
  return { ...(read.kind === "failed" ? appListQuestion("", route, run.timedOut ? "" : said()) : read), code: run.code };
}

/** The words before the download: what it downloads, and Git Credential Manager's sign-in in the upload's words (signInClause). */
export function downloadWords(name, route, account = "") {
  const window = routeWindow(route);
  return `Next, setup downloads ${name} from Microsoft into this folder. Git may ask you to sign in once more, in a small window named Git Credential Manager. If it does, choose "Sign in with your browser" and ${signInClause(account)}. Don't close the small window: come back to ${window} when the browser says the sign-in worked.`;
}

/** The download stop: the download from Microsoft failed; the Manager's move, with "Microsoft said:" and the tool's line when it gave one. */
export function downloadStop(name, route, said = "") {
  routeWindow(route);
  return msStopText({ sentence: `Couldn't download ${name} from Microsoft. Run setup again to try once more, or choose ${NEW_APP_ANSWER} there.`, line: said });
}

/** Whether a folder is a copy of Mordecai: it holds every file of APP_FOLDER_MARKS for one platform. */
function isMordecaiCopy(folder) {
  return Object.values(APP_FOLDER_MARKS).some((marks) => marks.every((rel) => fs.existsSync(path.join(folder, rel))));
}

/**
 * "" when the download is a published copy of Mordecai (its marks, and its ms.config.json, the file that says which app it is: without
 * it, adopt would leave the folder with none and the run would go on as an update of no app), else the not-a-copy stop (the Manager's move).
 */
export function copyCheck(folder, name, route) {
  routeWindow(route);
  if (isMordecaiCopy(folder) && fs.existsSync(path.join(folder, "ms.config.json"))) return "";
  return `${name} isn't a copy of Mordecai, so setup left it as it is and published nothing. Run setup again and choose the Mordecai you published, or ${NEW_APP_ANSWER}.`;
}

/** Every file under `folder`, as paths relative to it ("/" between parts), outside the parts `leaveOut` names at its top. */
function filesUnder(folder, leaveOut = []) {
  const found = [];
  const walk = (rel) => {
    for (const entry of fs.readdirSync(path.join(folder, rel), { withFileTypes: true })) {
      const child = rel ? `${rel}/${entry.name}` : entry.name;
      if (!rel && leaveOut.includes(entry.name)) continue;
      if (entry.isDirectory()) walk(child);
      else found.push(child);
    }
  };
  walk("");
  return found;
}

/**
 * Adopt: checks the download is a copy of Mordecai (copyCheck), then lays this release (the app folder) over it with the update's own copy
 * rule, so the folder holds what an update of the published copy would leave. The download's KEPT_ON_UPDATE parts replace the app folder's
 * (a part the download lacks is removed, but the release's gestalt.config.json stays when the download has none); every file the download
 * has and the app folder lacks is copied in; every other file stays as the release has it, so no file the running installer reads is
 * rewritten. ms.config.json is written last: a stop before it leaves a folder a rerun treats as a first install again. The download folder
 * is removed on success and on every stop. Returns { stop }: "" when adopted, else the not-a-copy stop or the couldn't-write stop.
 * `wrote(rel)` sees each part as it is written, in order (the gate's fixtures read the order there).
 */
export function adopt({ download, appFolder, name, route, wrote = () => {} }) {
  routeWindow(route);
  let current = "";
  try {
    const notCopy = copyCheck(download, name, route);
    if (notCopy) return { stop: notCopy };
    const from = (rel) => path.join(download, rel);
    const to = (rel) => path.join(appFolder, rel);
    const replace = (rel) => {
      current = rel;
      if (!fs.existsSync(from(rel))) {
        if (rel !== "gestalt.config.json") fs.rmSync(to(rel), { recursive: true, force: true });
        return;
      }
      if (fs.statSync(from(rel)).isDirectory()) {
        fs.rmSync(to(rel), { recursive: true, force: true });
        fs.cpSync(from(rel), to(rel), { recursive: true });
      } else fs.copyFileSync(from(rel), to(rel));
      wrote(rel);
    };
    for (const rel of KEPT_ON_UPDATE.filter((part) => part !== "ms.config.json")) replace(rel);
    for (const rel of filesUnder(download, KEPT_ON_UPDATE)) {
      if (fs.existsSync(to(rel))) continue;
      current = rel;
      fs.mkdirSync(path.dirname(to(rel)), { recursive: true });
      fs.copyFileSync(from(rel), to(rel), fs.constants.COPYFILE_EXCL);
      wrote(rel);
    }
    replace("ms.config.json");
    return { stop: "" };
  } catch (error) {
    const where = error?.dest ?? error?.path;
    const inside = where ? path.relative(appFolder, where) : "";
    const file = inside && !inside.startsWith("..") && !path.isAbsolute(inside) ? inside : current.split("/").join(path.sep);
    return { stop: `Setup couldn't put ${name}'s files into this folder: ${file} couldn't be changed. Close any program that has it open, then run setup again.` };
  } finally {
    fs.rmSync(download, { recursive: true, force: true });
  }
}

/** A Windows setup-tool call as cmd.exe runs it: cmd /d /s /c "<line>", each word in double quotes (Node's own quoting would double them). */
function cmdCall(words) {
  const line = words.map((word) => `"${String(word).replace(/"/g, "")}"`).join(" ");
  return { file: process.env.ComSpec || "cmd.exe", args: ["/d", "/s", "/c", `"${line}"`], options: { windowsVerbatimArguments: true } };
}

/** The proxy sentence: the run used a proxy and the connection through it failed, or a proxy refused. IT's move. */
export const proxySentence = (site, detail) =>
  `This computer is set to use a proxy, and the connection through it failed. This is for your IT admin: the proxy may ask for a sign-in, which setup can't give, or it may block ${site}. Show them ${detail}.`;
/** The script sentence: the computer finds its proxy through a proxy script, which setup can't read. IT's move. */
export const scriptSentence = (detail) =>
  `This computer finds its proxy through a proxy script, which setup can't read. This is for your IT admin: ask them to put the proxy's address in the HTTPS_PROXY setting for your account. Show them ${detail}.`;

/** The sentence for the stop choice `choice`: the proxy sentence (with `site` and `detail`), the script sentence, or "" for any other. */
export const choiceSentence = (choice, site, detail) =>
  choice === "proxy" ? proxySentence(site, detail) : choice === "script" ? scriptSentence(detail) : "";

/**
 * The stop choice, one table for every installer stop: "certificate" (#339's certificate stop) for a certificate cause; "proxy" (the
 * proxy sentence) for a proxy that refused, or a connection that failed while the program used a proxy (`used`: usedProxy's
 * answer, its own variables or the retry's); "script" (the script sentence) for a connection that failed with no proxy where the
 * computer finds its proxy through a script (`reading`: readProxy's answer, or a function that reads it, called only then); and ""
 * for anything else: the stop's own words.
 */
export function stopChoice(cause, { used = runProxy(""), reading = NO_PROXY_SETTING } = {}) {
  if (cause === "certificate") return "certificate";
  if (cause === "proxy-refused") return "proxy";
  if (cause !== "network") return "";
  if (used.address) return "proxy";
  return readingOf(reading)().kind === "script" ? "script" : "";
}

// What each kind of npm install downloads, as its stop names it.
const NPM_WHAT = { tool: (spec) => `Microsoft's setup tool (${spec})`, app: () => "the parts the app is built from" };

/** Where a full disk's room is made, by route ({trash}). */
export const ROUTE_TRASH = Object.freeze({ ps: "Recycle Bin", node: "Recycle Bin", mac: "Trash" });
export const NPM_STOP_ROUTES = Object.keys(ROUTE_WORDS);

/** The line the window shows before the one more run that reads what npm says (npm-rerun-line). */
export const NPM_RERUN_LINE = "npm stopped. Setup is running it once more to read what it says.";

/**
 * For each cause of NPM_CAUSES (and "unknown"), the one phrase of its stop's first paragraph that tells it apart from the others.
 * INSTALL.md keys a troubleshooting row on each; the gate fails a cause with no row that holds its phrase. "files" is the Windows
 * stop's (the Mac's own words are NPM_MAC_PHRASES); "network" is the company package source's (the public source keeps today's
 * words, which have their row); "held-back" is the company source's.
 */
export const NPM_PHRASES = Object.freeze({
  certificate: "doesn't trust the certificate the network showed",
  network: "couldn't reach your organization's package source",
  "proxy-refused": "This computer is set to use a proxy, and the connection through it failed",
  "held-back": "didn't have a part this version needs",
  "sign-in": "refused this computer's sign-in",
  refused: "refused a part this version needs",
  "public-refused": "refused this computer's request",
  files: "holding a file npm needs to change",
  blocked: "stopped a program the build needs from starting",
  disk: "disk is full",
  "source-error": "answered with an error",
  integrity: "a file arrived changed",
  unknown: "npm reported an error that setup can't explain",
});

/**
 * The two stops only the Mac makes (#333), each by the one phrase of its first paragraph that tells it apart: npm refused a file on this
 * Mac (a folder the account doesn't own, or security software), and npm's cache folder belongs to another account (the root-owned note
 * npm prints on a Mac or Linux). INSTALL.md keys a row on each; the gate fails a phrase with no row.
 */
export const NPM_MAC_PHRASES = Object.freeze({
  files: "this Mac wouldn't let npm change a file it needs",
  "cache-owner": "belongs to another account, so npm can't change it",
});

const PUBLIC_SOURCE = "registry.npmjs.org";
/** The host of the registry npm uses (what `npm config get registry` printed); npm's own when none is named or it can't be read. */
function registryHost(registry) {
  try {
    return new URL(String(registry ?? "").trim()).hostname || PUBLIC_SOURCE;
  } catch {
    return PUBLIC_SOURCE;
  }
}
// The sentence of a stop with no code, or a code that is a connection failure on npm's public source: today's words.
const publicWords = (lead, window) => `${lead} Check your internet connection, or ask your IT admin whether a proxy is in the way. The lines starting with "npm error" in ${window} say what went wrong.`;

/**
 * The whole stop of a failed npm install as an array of paragraphs, never empty (#331). `route`: ps, node or mac; `kind`: tool (with
 * `spec`, the tool's package spec) or app; `folder`: the folder the call works in (the setup folder for tool, the app folder for app);
 * `errors`: the error text kept from the call's last run ("" when none was kept); `entry`: how the Manager came in (MORDECAI_ENTRY: the
 * table's `newest` words fill {newest}; none gives today's); `env`: the run's variables after any retry;
 * `reading`: the computer's proxy (readProxy's answer, or a function that reads it; by default the computer's, read with `env`'s
 * lever); `ask("registry")`: the registry npm uses, a
 * company's package source when its host isn't npm's own (a registry that can't be read counts as npm's own). The stop choice
 * (stopChoice) first: a certificate cause gives the certificate words, a proxy that refused or a connection that failed through a
 * proxy the proxy sentence, a connection that failed with a proxy script the script sentence; else the cause's own words
 * (npmLogSaid reads it), and with no code today's words. The last paragraph is "npm said: <line>", left out when there is none.
 * The words are the Module's only: the routes join the paragraphs (npmStopText) and add their closing line.
 */
export function npmStop(route, kind, { spec = "", folder = "", errors = "", entry = "", ask = () => "", env = {}, reading = () => readProxy({ env }) } = {}) {
  const what = NPM_WHAT[kind](spec);
  const lead = `Couldn't download ${what}.`;
  const said = npmLogSaid(errors, { windows: route !== "mac" });
  const window = ROUTE_WORDS[route];
  const detail = `the lines starting with "npm error" in ${window}`;
  const where = folder || "the Mordecai folder";
  const source = registryHost(ask("registry"));
  const company = source !== PUBLIC_SOURCE;
  const choice = stopChoice(said.cause, { used: usedProxy("npm", env), reading });
  const feed = (them) => `Your organization's package source (${source}) ${them}`;
  const sourceName = company ? `Your organization's package source (${source})` : `npm's package source (${source})`;
  const unknown = [`${lead} ${NPM_PHRASES.unknown} on its own.`, `Show your IT admin ${detail}.`];
  const feedHeldBack = [
    `${lead} ${feed(`${NPM_PHRASES["held-back"]}. Such sources often hold new versions back for about a week.`)}`,
    `${newestWords(route === "mac" ? "mac" : "windows", entry)}, or show your IT admin ${detail}.`,
  ];
  const words = (() => {
    if (choice === "certificate") return [`${lead} ${NPM_CERTIFICATE_WORDS}`];
    const sentence = choiceSentence(choice, "npm's package source", detail);
    if (sentence) return [`${lead} ${sentence}`];
    switch (said.cause) {
      case "held-back":
        return company ? feedHeldBack : unknown;
      case "sign-in":
      case "refused":
        if (!company) {
          return [`${lead} npm's package source (${source}) ${NPM_PHRASES["public-refused"]}.`, `A filter or proxy on your network may be blocking it. Ask your IT admin whether this computer may reach ${source}.`];
        }
        return said.cause === "sign-in"
          ? [
              `${lead} ${feed(`${NPM_PHRASES["sign-in"]}, so waiting won't help.`)}`,
              `This is for your IT admin: ask them to refresh your npm sign-in for ${source}. They can read ${detail}.`,
            ]
          : [
              `${lead} ${feed(`${NPM_PHRASES.refused}. Its rules may hold new versions back, or may not accept this computer's sign-in.`)}`,
              "This is for your IT admin: show them the line below.",
            ];
      case "network":
        return company
          ? [
              `${lead} This computer ${NPM_PHRASES.network} (${source}).`,
              `Check your internet connection or VPN, or ask your IT admin whether a proxy is in the way. ${detail[0].toUpperCase()}${detail.slice(1)} say what went wrong.`,
            ]
          : [publicWords(lead, window)];
      case "files":
        if (route === "mac" && said.cacheOwner) {
          return [
            `Couldn't install ${what}: npm's cache folder on this Mac ${NPM_MAC_PHRASES["cache-owner"]}.`,
            `This is for your IT admin: show them ${detail}; npm names the folder and the command that fixes it.`,
          ];
        }
        return route === "mac"
          ? [
              `Couldn't install ${what}: ${NPM_MAC_PHRASES.files}. A folder your account doesn't own, or security software, is the usual cause.`,
              `Close any program that has files in ${where} open. If it stops here again, show your IT admin ${detail}.`,
            ]
          : [
              `Couldn't install ${what}: a program on this computer is ${NPM_PHRASES.files}. Antivirus or other security software is the usual cause.`,
              `Wait a minute and close any program that has files in ${where} open. If it stops here again, ask your IT admin to let your antivirus skip that folder.`,
            ];
      case "blocked":
        return [
          `Couldn't install ${what}. Your organization's app control, or its security software, ${NPM_PHRASES.blocked}${said.program ? ` (${said.program})` : ""}.`,
          `This is for your IT admin: ask them to allow programs to run from ${where}.`,
        ];
      case "disk":
        return [`Couldn't install ${what}: this computer's ${NPM_PHRASES.disk}.`, `Free some space: emptying the ${ROUTE_TRASH[route]} and clearing Downloads are the usual ways.`];
      case "source-error":
        return [`${lead} ${sourceName} ${NPM_PHRASES["source-error"]}, which is usually temporary.`, `Wait a few minutes. If it stops here again, show your IT admin ${detail}.`];
      case "integrity":
        return [
          `Couldn't download ${what}: ${NPM_PHRASES.integrity}, so npm refused it.`,
          `Security software or a proxy that rewrites downloads, or a damaged copy in npm's cache, can cause this. If it stops here again, show your IT admin ${detail}.`,
        ];
      default:
        // No code, or a failure with no "npm error" lines: today's words. A code setup doesn't know: its own sentence.
        if (said.code) return unknown;
        return company ? feedHeldBack : [publicWords(lead, window)];
    }
  })();
  return said.line ? [...words, `npm said: ${said.line}`] : words;
}

/**
 * A stop's paragraphs as the route's window or dialog shows them: the PowerShell route's dialog and the Mac's Terminal window break
 * a paragraph with an empty line (CRLF CRLF for the dialog); the Node.js route's window keeps the paragraphs of the stop's own words on
 * the next line, as it always did, and sets "npm said:" apart by an empty line, as the certificate stop always did.
 */
export function npmStopText(route, paragraphs) {
  if (route === "ps") return paragraphs.join("\r\n\r\n");
  if (route === "mac") return paragraphs.join("\n\n");
  return paragraphs.map((paragraph, at) => (at === 0 ? paragraph : `${paragraph.startsWith("npm said:") ? "\n\n" : "\n"}${paragraph}`)).join("");
}

// ---- The skip of setup's own check of the app (spec #385, ticket #386) ----
// Nothing setup builds on the computer is published: setup uploads the source with Git, and Microsoft builds the uploaded commit when
// setup publishes (cmr-cli 1.1.0's deploy of a Git-backed app; docs/adr/0020). So when the app's own install still fails after every
// retry, setup may skip its own check (the install and the build) and go on, but only on npm's public package source, only for a
// failure that is no policy or security answer, and only with the release's lock in the folder.

/** The causes (NPM_CAUSES) that stop setup on any package source: a policy or security answer, never routed around by a skip. */
export const APP_SKIP_STOPS = Object.freeze(["sign-in", "refused", "proxy-refused", "certificate", "integrity"]);

/** The one phrase of each new message's first paragraph that INSTALL.md's troubleshooting row holds (the guide check). */
export const SKIP_PHRASES = Object.freeze({
  skip: "skips its own check of the app",
  lock: "was changed on this computer, so setup won't publish it",
  publish: "Setup skipped its own check of the app on this computer",
});

const PUBLIC_DOWNLOAD = `https://${PUBLIC_SOURCE}/`;

/**
 * Whether a lock file's text is the release's kind of lock (#386): format version 3, and every entry of its package list but the root,
 * link entries and bundled entries names a download address on npm's public source and a sha512 checksum. Microsoft's build then
 * installs exactly the parts the release was tested with. The gate holds the repository's own package-lock.json to it.
 */
export function lockFromRelease(lockText) {
  let lock;
  try {
    lock = JSON.parse(String(lockText ?? ""));
  } catch {
    return false;
  }
  if (!lock || lock.lockfileVersion !== 3 || !lock.packages || typeof lock.packages !== "object") return false;
  return Object.entries(lock.packages).every(
    ([name, part]) =>
      name === "" ||
      part?.link === true ||
      part?.inBundle === true ||
      (String(part?.resolved ?? "").startsWith(PUBLIC_DOWNLOAD) && String(part?.integrity ?? "").startsWith("sha512-")),
  );
}

// The route key's window phrase (ROUTE_WORDS); callers pass the key (ps, node, mac), never a phrase. An unknown key is the ps window.
const windowOf = (route) => ROUTE_WORDS[route] ?? ROUTE_WORDS.ps;

/**
 * May setup skip its own check of the app after the app's install still failed (#386)? `npmText`: npm's error text the relay kept from
 * the one extra run (fix 9's reader reads it, npmLogSaid); `registry`: what `npm config get registry` printed; `lock`: the app folder's
 * package-lock.json, put back from setup's last commit; `window`: the route key (ps, node, mac), whose window ROUTE_WORDS names.
 *  - { act: "npm-stop" }: a company package source (the registry's host is not npm's own; one setup can't read is npm's own), or a
 *    cause in APP_SKIP_STOPS. The route runs fix 9's stop for the app's parts.
 *  - { act: "lock-stop", words }: the lock is not the release's (lockFromRelease), checked only when npm's answer allows a skip.
 *  - { act: "skip", words }: anything else. The words are paragraphs; the route prints them on one line, joined by a space. Its
 *    "npm said:" line is the reader's cleaned line, then the program application control refused to start, "(esbuild.exe)", which
 *    the cleaning took out of the line with its folder: for an IT admin it is the useful part.
 */
export function appSkip({ npmText = "", registry = "", lock = "", window = "ps" } = {}) {
  const said = npmLogSaid(npmText, { windows: window !== "mac" });
  if (registryHost(registry) !== PUBLIC_SOURCE || APP_SKIP_STOPS.includes(said.cause)) return { act: "npm-stop" };
  const where = windowOf(window);
  if (!lockFromRelease(lock)) {
    return {
      act: "lock-stop",
      words: [
        `Setup couldn't download the parts the app is built from. It could publish without them, but the list of those parts in this folder (package-lock.json) ${SKIP_PHRASES.lock}.`,
        `This is for your IT admin: show them the lines starting with "npm error" in ${where}.`,
      ],
    };
  }
  return {
    act: "skip",
    words: [
      `Setup couldn't download the parts the app is built from, so it ${SKIP_PHRASES.skip} and goes on. Microsoft builds the app itself when setup publishes it. You don't need to do anything.`,
      said.line ? `npm said: ${saidWithProgram(said)}` : `The lines starting with "npm error" in ${where} say why the download failed.`,
    ],
  };
}

// The reader's line with the refused program's name after it, when the line doesn't already hold it.
const saidWithProgram = ({ line, program }) => (program && !line.includes(program) ? `${line} (${program})` : line);

/** The line a route shows before it asks Microsoft for its report on the app's build: only after a skip (`skipped`), else "". */
export const buildReport = (skipped) => (skipped ? "Publishing stopped. Setup is asking Microsoft for its report on the app's build." : "");

/**
 * The stop when publishing failed after a skip (#386), as paragraphs. `reported`: Microsoft's report call exited 0 (its report is in the
 * window); `said`: the line the deploy's "Microsoft said:" quotes, cleaned here of ids, web addresses, emails and user folders
 * (cleanSaid) and cut (cutLine); `window`: the route key. The last paragraph is "Microsoft said: <line>", left out when there is none.
 * Publishing that fails without a skip keeps today's stop, which this never makes.
 */
export function publishAfterSkip({ reported = false, said = "", window = "ps" } = {}) {
  const where = windowOf(window);
  const line = cutLine(cleanSaid(plainLine(said, Infinity)));
  const show = line ? 'the line after "Microsoft said:"' : `the text in ${where}`;
  const words = reported
    ? [
        `Publishing didn't finish. ${SKIP_PHRASES.publish}, so Microsoft's build while publishing was the first build of this version. Microsoft's report on that build is in ${where}, just above.`,
        `If the report says the build failed, please open an issue on Mordecai's GitHub page with the lines of the report that say why, and leave out any ids, web addresses and names: that one is for Mordecai's makers. If it says the build worked, show your IT admin ${show}: it says why publishing stopped.`,
      ]
    : [`Publishing didn't finish. ${SKIP_PHRASES.publish}, and Microsoft had no report on a build of this version to show.`, `Show your IT admin ${show}: it says why publishing stopped.`];
  return line ? [...words, `Microsoft said: ${line}`] : words;
}

// `npm config get <key>`, asked of the npm on PATH in this folder.
function askNpm(key) {
  const result = spawnSync("npm", ["config", "get", key], { shell: true, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  return result.status === 0 ? result.stdout.trim() : "";
}

// The longest readStdin waits for a writer that hasn't written yet, in milliseconds.
const STDIN_WAIT = 60_000;

/**
 * What was piped in, to its end; nothing when there is no input to read. On a Mac the reading end of a pipe can come non-blocking, and
 * then a read before the program on the other end has written (a `git --version` that is itself a Node.js program still starting)
 * says EAGAIN: that waits a moment and reads again, up to STDIN_WAIT, instead of reading as nothing (which dropped the Git-floor stop).
 */
function readStdin() {
  const chunks = [];
  const chunk = Buffer.alloc(65536);
  const pause = new Int32Array(new SharedArrayBuffer(4));
  let waited = 0;
  for (;;) {
    let n = 0;
    try {
      n = fs.readSync(0, chunk, 0, chunk.length, null);
    } catch (error) {
      if (error.code === "EAGAIN" && waited < STDIN_WAIT) {
        Atomics.wait(pause, 0, 0, 20);
        waited += 20;
        continue;
      }
      // EOF: Windows' word for a pipe whose writer has closed it. Anything else (no input at all) keeps what was read.
      break;
    }
    if (n === 0) break;
    chunks.push(Buffer.from(chunk.subarray(0, n)));
  }
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * Runs a program with this process's input and output and returns, through process.exit, its exit code: the program's error
 * stream is shown on this process's error stream line by line as it comes (colour codes dropped) and written whole to the
 * errors file. A program that can't start gives the file its error and exit code 1. When the two words right after the program
 * are exactly auth and login, the call runs under the sign-in's time limit (runWithLimit, #355): the marker goes to the errors file
 * only, and the exit code is SIGN_IN_TIMED_OUT. Every other call, Git's upload among them, runs as it always did.
 */
function teeErrors([file, program, ...rest]) {
  const words = [program, ...rest];
  const out = fs.openSync(file, "w");
  let pending = "";
  const show = (text) => process.stderr.write(withoutColour(text));
  const finish = (code) => {
    if (pending) show(pending);
    fs.closeSync(out);
    process.exit(code);
  };
  const relay = (child) => {
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => {
      fs.writeSync(out, chunk);
      pending += chunk;
      const cut = pending.lastIndexOf("\n");
      if (cut >= 0) {
        show(pending.slice(0, cut + 1));
        pending = pending.slice(cut + 1);
      }
    });
  };
  // Windows: cmd /s /c "<line>" runs the line as written (cmdCall: Node's own quoting would double the quotes around every word). Elsewhere
  // (the Mac's sign-in, #357) the program starts itself with its words as they are, with no shell, so no word is ever read as shell code.
  const call = process.platform === "win32" ? cmdCall(words) : { file: program, args: rest, options: {} };
  const { file: shell, args: shellArgs } = call;
  const options = { ...call.options, stdio: ["inherit", "inherit", "pipe"] };
  if (words[1] === "auth" && words[2] === "login") {
    runWithLimit(shell, shellArgs, { options, started: relay, marker: (text) => fs.writeSync(out, text) }).then(
      ({ code }) => finish(code),
      (error) => {
        fs.writeSync(out, `${error.message}\n`);
        finish(1);
      },
    );
    return;
  }
  const child = spawn(shell, shellArgs, options);
  relay(child);
  child.on("error", (error) => {
    fs.writeSync(out, `${error.message}\n`);
    finish(1);
  });
  child.on("close", (code) => finish(code ?? 1));
}

// ---- The app folder's path (spec #304, ticket #308): where the build can't work, setup stops before it installs anything for the app ----

/**
 * The characters in a path that stop setup. npm's launcher for the build tool (node_modules\.bin\vite.cmd) is run by cmd.exe: cmd cuts
 * it at an & and mangles it at a ^, and npm puts <folder>\node_modules\.bin on the search path, which a ; splits. A real npm build with
 * each of %, !, (, ), comma, =, ', [, ], $ in the path built fine, so none of them is here.
 */
export const FOLDER_REFUSED = "&^;";
/** The refused characters as the stop says them: "an &, a ^ or a ;". */
const FOLDER_REFUSED_WORDS = (() => {
  const each = [...FOLDER_REFUSED].map((c) => `${c === "&" ? "an" : "a"} ${c}`);
  return `${each.slice(0, -1).join(", ")} or ${each.at(-1)}`;
})();
/** The first words of each stop, as INSTALL.md's "If something goes wrong" table opens a row with them (the installer lint holds the guide to this list). */
export const FOLDER_STOP_OPENERS = [
  "Mordecai can't be set up in this folder: its path has",
  "Mordecai can't be set up in this folder: it is on a network share",
  "Mordecai can't be set up on this computer yet: the setup folder",
];
const FOLDER_PROVIDER_PREFIX = /^Microsoft\.PowerShell\.Core\\FileSystem::/i;

/**
 * A folder's path as a person reads it: PowerShell's provider prefix (Microsoft.PowerShell.Core\FileSystem::) removed, a long-path
 * share (\\?\UNC\server\share) as \\server\share, and any other \\?\ prefix removed.
 */
export function folderPathAsRead(folder) {
  let text = String(folder ?? "").replace(FOLDER_PROVIDER_PREFIX, "");
  if (/^\\\\\?\\UNC\\/i.test(text)) return `\\\\${text.slice(8)}`;
  if (text.startsWith("\\\\?\\")) text = text.slice(4);
  return text;
}
const holdsRefused = (text) => [...text].some((c) => FOLDER_REFUSED.includes(c));
/** Is the path on a network share? A path that begins with two backslashes is; a drive letter is not (a mapped drive is not detected). */
const onShare = (text) => text.startsWith("\\\\");

/**
 * What the app folder's path says about setting up, for the app folder and the setup folder (where Microsoft's setup tool is
 * installed; the user folder and the system drive only decide where the stop's words send the Manager): "fine", "setup folder" (the tool can't start from a setup folder whose path holds a refused
 * character; for IT), "network share" or "characters". When more than one applies the first of those wins, in that order.
 */
export function folderKind(appFolder, setupFolder) {
  const app = folderPathAsRead(appFolder);
  if (holdsRefused(folderPathAsRead(setupFolder))) return "setup folder";
  if (onShare(app)) return "network share";
  if (holdsRefused(app)) return "characters";
  return "fine";
}

/** "your user folder (C:\Users\Ana)" when that folder passes the check the app folder does; else "the Mordecai folder on your system drive (C:\Mordecai)". */
function folderDestination(userFolder, systemDrive) {
  const user = folderPathAsRead(userFolder);
  if (user && !holdsRefused(user) && !onShare(user)) return `your user folder (${user})`;
  const letter = /^\s*([A-Za-z]):?/.exec(String(systemDrive ?? ""))?.[1] ?? "C";
  return `the Mordecai folder on your system drive (${letter.toUpperCase()}:\\Mordecai)`;
}

/** The stop's words for a kind folderKind gave ("" for "fine" or any other word), with the Manager's real paths in them. */
export function folderStop(kind, appFolder, setupFolder, userFolder, systemDrive) {
  const where = folderDestination(userFolder, systemDrive);
  const move = (what) => `It is your move: move the Mordecai folder to ${what}, such as ${where}, then double-click Install-Mordecai in the moved folder.`;
  if (kind === "setup folder") {
    return `Mordecai can't be set up on this computer yet: the setup folder (${folderPathAsRead(setupFolder)}) has ${FOLDER_REFUSED_WORDS} in its path, and the tool can't start from a path like that. This is for your IT admin: ask them to set up Mordecai from a Windows account whose user folder name has none of them.`;
  }
  if (kind === "characters") {
    return `Mordecai can't be set up in this folder: its path has ${FOLDER_REFUSED_WORDS} in it (${folderPathAsRead(appFolder)}), and the app can't be built from a path like that. ${move("a folder whose path has none of them")} If the folder's own name has one of them, rename it first.`;
  }
  if (kind === "network share") {
    return `Mordecai can't be set up in this folder: it is on a network share (${folderPathAsRead(appFolder)}), and Windows can't run setup's programs from there. ${move("your own computer")}`;
  }
  return "";
}

/** The one call a route makes: "" when the app folder's path is fine, else the stop's words. `app`, `setup`, `user` and `drive` are the paths folderKind and folderStop read. */
export function folderStopWords({ app, setup, user, drive }) {
  const kind = folderKind(app, setup);
  return kind === "fine" ? "" : folderStop(kind, app, setup, user, drive);
}

// ---- Sharing: when a link counts as made, and what a Manager reads about who can open it (spec #295) ----

/** The setup-folder setting that says sharing is still open: setup asks the sharing question at the next update when it reads `yes`. */
export const SHARE_LATER = "share-later";
/** The offer made after the link for the whole organization was refused, and its button. */
export const SHARE_OFFER_QUESTION = "Share it with specific people instead?";
export const SHARE_OFFER_BUTTON = "Share with people";

/**
 * The share link the setup tool's link call made, or "" when none was. A link counts as made only when the call exited 0 and printed
 * a web address that is not the app's own link (the first such address wins): neither the exit code alone nor a bare address is
 * trusted. Web addresses are found as the shells always found them (`https://` up to a space, a quote or an angle bracket); the
 * app's own link is matched as the exact string, ignoring one trailing slash, and when it was not read (empty) any address counts.
 */
export function shareLink(output, exitCode, appLink = "") {
  if (String(exitCode).trim() !== "0") return "";
  const own = String(appLink ?? "").trim().replace(/\/$/, "");
  const found = withoutColour(output).match(/https:\/\/[^\s"'<>]+/g) ?? [];
  return found.find((address) => !own || address.replace(/\/$/, "") !== own) ?? "";
}

const SHARE_STOP_ROUTES = ["ps", "node", "mac"];
const SHARE_STOPS = {
  link: () =>
    "Microsoft didn't make a link for your whole organization. Mordecai is published and works for you. Your IT admin may have turned off sharing with the whole organization: that is theirs to change.",
  people: (emails) =>
    `Sharing with ${emails} didn't work, so these people were not added. Check that each address is a work email address, typed right, and separated by commas. A guest account or an address outside your organization may be refused: that is for your IT admin to allow.`,
};

/**
 * The stop for a share that was refused: kind `link` (the link for the whole organization) or `people` (the named people, `emails` the
 * cleaned list setup sent). `said` is Microsoft's line (errorLine), passed only when the call failed and unchanged; empty adds no
 * "Microsoft said:" paragraph. `route` is the route key (ps, node, mac): the window phrase is ROUTE_WORDS's, and the route node, whose
 * stop is printed in the window itself, says no "shows the details" sentence. Paragraphs are a blank line apart (LF).
 */
export function shareStop(kind, said, emails, route) {
  if (!Object.hasOwn(SHARE_STOPS, kind) || !SHARE_STOP_ROUTES.includes(route)) throw new Error(`No sharing stop for ${kind} on ${route}`);
  const window = ROUTE_WORDS[route].replace(/^the /, "");
  return [SHARE_STOPS[kind](emails), said ? `Microsoft said: ${said}` : "", route === "node" ? "" : `The ${window} shows the details.`].filter(Boolean).join("\n\n");
}

const SHARE_AGAIN = "Setup asks about sharing again the next time you update Mordecai.";
const SHARE_UPDATE = "Its link is copied. It opens for you and for anyone who already has access:";
const SHARE_CLOSINGS = {
  link: () => ["Its link is copied, so you can paste it into an email or chat:", ""],
  people: (emails) => [`Its link is copied. Only you and the people you shared it with (${emails}) can open it:`, ""],
  "just-me": () => ["Its link is copied. Only you can open it for now:", 'To let others open it later, see "Share it later" in INSTALL.md.'],
  failed: () => ["Its link is copied. Only you can open it for now, because sharing didn't work:", SHARE_AGAIN],
  update: () => [SHARE_UPDATE, ""],
  "update-people": (emails) => [`Its link is copied. It opens for you, for ${emails} and for anyone who already has access:`, ""],
  "update-failed": () => [SHARE_UPDATE, `Sharing didn't work this time. ${SHARE_AGAIN}`],
};
export const SHARE_STATES = Object.keys(SHARE_CLOSINGS);

/**
 * The state of a run's sharing (one of SHARE_STATES), from what the run did: a share `linkMade` for the whole organization, else
 * people it `sharedWith` (the cleaned list, empty when none), else a share that was refused (`failed`); an `update` run with none of
 * these says what an update can know (it opens for whoever already has access), a first install says "just-me". The one place the
 * mapping lives: the three routes pass the facts (the share-state command) and never decide it.
 */
export function shareState({ linkMade = false, sharedWith = "", failed = false, update = false } = {}) {
  if (linkMade) return "link";
  if (sharedWith) return update ? "update-people" : "people";
  if (failed) return update ? "update-failed" : "failed";
  return update ? "update" : "just-me";
}

/**
 * What the closing words say about who can open the link, by the state of the run (SHARE_STATES): { before, after }, the sentence that
 * goes before the link and the paragraph after it (either may be empty). With no link at all (`hasLink` false: the app's own link
 * was not read and no share link was made) there is no sentence before; the paragraph after still appears. "Only you" is said for
 * first installs only: on an update setup cannot know who already has access.
 */
export function shareClosing(state, emails, hasLink) {
  if (!Object.hasOwn(SHARE_CLOSINGS, state)) throw new Error(`No sharing state ${state}`);
  const [before, after] = SHARE_CLOSINGS[state](emails);
  return { before: hasLink ? before : "", after };
}

/** The lines on standard input as the sharing commands read them: CR, LF or CRLF ends a line. */
const inputLines = (text) => String(text ?? "").split(/\r\n|\r|\n/);

/**
 * The four sharing commands, for the shells (everything a Manager or Microsoft can type travels on standard input, never on the command
 * line). Returns { status, text }: the words to print ("" prints nothing) and the exit code; 2 is the usage.
 *   share-link <exit-code>                 standard input: the app's own link, then the call's output. 0 and the address, or 1 and nothing
 *   share-stop <link|people> <ps|node|mac> standard input: the typed addresses, then Microsoft's line
 *   share-offer                            the question, then the button's label, a line each
 *   share-closing <state> <1|0> <before|after>   standard input: the typed addresses. <1|0> says whether there is any link
 *   share-state <made|none> <people|none> <failed|ok> <first|update>   the state of the run from what it did (shareState); no standard input
 */
export function shareCommand(command, args, input = "") {
  const usage = { status: 2, text: "" };
  const [first, second, third] = args;
  const [line1 = "", line2 = ""] = inputLines(input);
  if (command === "share-link" && /^\d+$/.test(first ?? "") && args.length === 1) {
    const link = shareLink(inputLines(input).slice(1).join("\n"), first, line1);
    return { status: link ? 0 : 1, text: link };
  }
  if (command === "share-stop" && args.length === 2 && Object.hasOwn(SHARE_STOPS, first) && SHARE_STOP_ROUTES.includes(second)) {
    return { status: 0, text: shareStop(first, line2, line1, second) };
  }
  if (command === "share-offer" && !args.length) return { status: 0, text: `${SHARE_OFFER_QUESTION}\n${SHARE_OFFER_BUTTON}` };
  if (command === "share-state" && args.length === 4 && ["made", "none"].includes(first) && ["people", "none"].includes(second) && ["failed", "ok"].includes(third) && ["first", "update"].includes(args[3])) {
    return { status: 0, text: shareState({ linkMade: first === "made", sharedWith: second === "people" ? "people" : "", failed: third === "failed", update: args[3] === "update" }) };
  }
  if (command === "share-closing" && args.length === 3 && Object.hasOwn(SHARE_CLOSINGS, first) && ["1", "0"].includes(second) && ["before", "after"].includes(third)) {
    return { status: 0, text: shareClosing(first, line1, second === "1")[third] };
  }
  return usage;
}

/** folder-stop's work: the words go to the file as UTF-8, and the exit code is 3 when setup stops, else 0 with an empty file. */
export function folderStopCommand(wordsFile, appFolder, setupFolder, userFolder, systemDrive) {
  const words = folderStopWords({ app: appFolder, setup: setupFolder, user: userFolder, drive: systemDrive });
  fs.writeFileSync(wordsFile, words, "utf8");
  return words ? 3 : 0;
}

function main([command, ...args]) {
  const [folder, spec, lockDir] = args;
  if (command === "tool" && folder && spec) {
    // An error nothing above expected must never read as 1 (node's own exit code for one), which would install the
    // tool without its lock.
    try {
      return { ready: 0, install: 1, stuck: 2, "install-locked": 3, broken: 4 }[prepareTool(folder, spec, console.log, lockDir || null)];
    } catch (error) {
      console.log(error instanceof Error ? error.message : String(error));
      return 4;
    }
  }
  if (command === "sdk" && folder) return { fits: 0, foreign: 1, stuck: 2 }[prepareSdk(folder)];
  if (command === "actions" && folder) return actionsCheck(folder);
  if (command === "actions-connectors" && folder) {
    // An error nothing above expected is 2, never node's own 1.
    const { ids, status } = actionsConnectors(folder, args.slice(1));
    for (const id of ids) console.log(id);
    return status;
  }
  // These two take a connector id, not a folder.
  const connectorId = args[0];
  if (command === "actions-again" && connectorId) {
    console.log(actionsAgain(connectorId));
    return 0;
  }
  if (command === "actions-again-failed" && connectorId) {
    console.log(actionsAgainFailed(connectorId));
    return 0;
  }
  if (command === "auth") return signedOut(readStdin()) ? 1 : 0;
  if (command === "gestalt" && folder) return gestaltNamed(folder) ? 0 : 1;
  if (command === "error-line") {
    const line = errorLine(readStdin());
    if (line) console.log(line);
    return line ? 0 : 1;
  }
  if (command === "account") {
    const { state, account } = accountState(readStdin());
    if (account) console.log(account);
    return state === "named" ? 0 : state === "several" ? 3 : 1;
  }
  if (command === "account-tail") {
    // account-tail connect [<account>] (#359): the connector stop's account sentence, which the shells put after their own connector
    // sentence. An unknown step, or none, is usage: exit 2, and the shell's stop goes on without it.
    if (args[0] !== "connect") {
      console.log("Usage: node setup-check.mjs account-tail connect [<account>]");
      return 2;
    }
    console.log(accountTail("connect", args[1] ?? ""));
    return 0;
  }
  if (command === "account-words" && ACCOUNT_WORD_KINDS.includes(args[0])) {
    const { question, options } = accountWords(args[0], args[1] ?? "");
    for (const line of [...question, "", ...options]) console.log(line);
    return 0;
  }
  if (command === "git-retry") {
    // The kinds of retry this run already made, as separate words or as one list (the Mac installer hands them as one).
    const tried = args.flatMap((word) => word.split(/[\s,]+/)).filter(Boolean);
    const retry = uploadRetry(readStdin(), tried);
    if (retry) console.log(`${retry.kind} ${retry.wait} ${retry.says}`);
    return retry ? 0 : 1;
  }
  if (command === "git-floor") {
    // Optional <windows|mac> <entry> <folder>: the entry's way in ends the sentence (gitFloorStop); with none it ends "run setup again."
    const stop = gitFloorStop(readStdin(), ["windows", "mac"].includes(args[0]) ? { platform: args[0], entry: args[1], folder: args[2] } : {});
    if (stop) console.log(stop);
    return stop ? 0 : 1;
  }
  if (command === "folder-stop" && args.length >= 5) {
    // Anything that goes wrong is exit 1 with no stop: only exit 3 and words in the file stop setup.
    try {
      return folderStopCommand(args[0], args[1], args[2], args[3], args[4]);
    } catch {
      return 1;
    }
  }
  if (command === "gcm-stop") {
    // The Mac's download stop with curl's exit code (#383) follows the stop choice; every other stop is as it was.
    const stop = args[0] === "mac" && args[1] === "download" && args[2] !== undefined ? gcmDownloadStop(args[2], { env: process.env }) : gcmStop(args[0], args[1]);
    if (stop) console.log(stop);
    return stop ? 0 : 1;
  }
  if (command === "gcm-macos") {
    const stop = gcmMacosStop(args[0]);
    if (stop) console.log(stop);
    return stop ? 0 : 1;
  }
  if (command === "gcm-ask") {
    const ask = gcmAsk(args[0], args[1]);
    if (ask) console.log(ask);
    return ask ? 0 : 1;
  }
  if (command === "gcm-state") {
    // The body is wrapped: any error is a non-zero exit with no word, and the installer goes on as today.
    const { status, text } = gcmStateAnswer();
    if (text) console.log(text);
    return status;
  }
  if (command === "gcm-helper" && args.length === 1) {
    try {
      console.log(gcmHelper(args[0]));
      return 0;
    } catch {
      return 1;
    }
  }
  if (command === "gcm-said") {
    // Any error is 1 with nothing printed, never a sentence: the installer keeps its own.
    try {
      const stop = gcmSaid(readStdin(), args[0]);
      if (stop) console.log(stop);
      return stop ? 0 : 1;
    } catch {
      return 1;
    }
  }
  if (command === "ms-stop") {
    // ms-stop register with-id|no-id [windows|mac [<fallback clause>]], the tool's error text on standard input. An unknown step or path is
    // usage, exit 2. Any other error is exit 1 with nothing printed: the shell keeps its fallback clause and the "Microsoft said:" line.
    // ms-stop sign-in [windows|mac [<fallback clause>]]: the sign-in step has no path word. --account <account> (#359), anywhere among the
    // words, is for the register stop's account sentence: the account accountState read ("" or none: the unnamed form). The sign-in
    // stop's account sentence names no account, so the sign-in step ignores it.
    const at = args.indexOf("--account");
    if (at >= 0 && at + 1 >= args.length) {
      console.log("Usage: --account needs the account after it (\"\" for none)");
      return 2;
    }
    const account = at >= 0 ? args[at + 1] : "";
    const [step, ...rest] = at >= 0 ? [...args.slice(0, at), ...args.slice(at + 2)] : args;
    const [idPath, platform = "windows", fallback] = step === "register" ? rest : [null, ...rest];
    if (!["register", "sign-in"].includes(step) || (step === "register" && !["with-id", "no-id"].includes(idPath)) || !["windows", "mac"].includes(platform)) {
      console.log("Usage: node setup-check.mjs ms-stop register <with-id|no-id> [<windows|mac> [<fallback clause>]] [--account <account>] | ms-stop sign-in [<windows|mac> [<fallback clause>]] (reads what ms printed on its error stream)");
      return 2;
    }
    try {
      console.log(msStopText(msStop(step, readStdin(), { withId: idPath === "with-id", platform, fallback, env: process.env, account })));
      return 0;
    } catch {
      return 1;
    }
  }
  if (command === "blocked-tool") {
    // Any error is 1 with nothing printed, never a sentence: the stop keeps its own words.
    try {
      const stop = blockedToolStop(readStdin(), args[0] || setupFolderShown());
      if (stop) console.log(stop);
      return stop ? 0 : 1;
    } catch {
      return 1;
    }
  }
  if (command === "upload-stop") {
    const [account = ""] = args;
    console.log(uploadStop(readStdin(), account, { env: process.env }));
    return 0;
  }
  if (command === "upload-words" && ["first", "update"].includes(args[0]) && args[1]) {
    const [kind, window, account = ""] = args;
    for (const paragraph of uploadWords(kind, window, account)) console.log(paragraph);
    return 0;
  }
  if (["share-link", "share-stop", "share-offer", "share-closing", "share-state"].includes(command)) {
    const { status, text } = shareCommand(command, args, ["share-offer", "share-state"].includes(command) ? "" : readStdin());
    if (text) console.log(text);
    if (status === 2) console.log("Usage: node setup-check.mjs share-link <exit-code> | share-stop <link|people> <ps|node|mac> | share-offer | share-closing <state> <1|0> <before|after> | share-state <made|none> <people|none> <failed|ok> <first|update> (read their text on standard input)");
    return status;
  }
  if (command === "mac-line") {
    // Prints the line of a kind for a repository (macLine); a call that names neither is usage, never a line.
    const [repo, kind] = args;
    try {
      console.log(macLine({ repo, kind }));
      return 0;
    } catch {
      console.log("Usage: node setup-check.mjs mac-line <owner/name> <install|gestalt|uninstall>");
      return 2;
    }
  }
  if (command === "updates-words") {
    const [kind, platform, setupFolder, program = ""] = args;
    const parts = readParts(readStdin());
    if (!["question", "warning", "closing"].includes(kind) || !OS_NAME[platform] || !setupFolder || !parts) {
      console.log("Usage: node setup-check.mjs updates-words <question|warning|closing> <windows|mac> <setup folder> <program> (reads the part states, one part=state a line)");
      return 2;
    }
    const words = updatesWords(kind, platform, setupFolder, program, parts);
    // The closing words come as one paragraph (a line break stays after a sentence that ends in a path), so no shell writes that rule again.
    const text = Array.isArray(words) ? joinSentences(words) : words;
    if (text) console.log(text);
    return text ? 0 : 1;
  }
  if (command === "npm-log" && args.length === 3 && /^\d+$/.test(args[0])) {
    const [since, word, setupFolder] = args;
    console.log(keepNpmLog(askNpm, Number(since), word, path.join(setupFolder, NPM_ERRORS)));
    return 0;
  }
  if (command === "npm-stop" && NPM_STOP_ROUTES.includes(args[0]) && ["tool", "app"].includes(args[1]) && args[2]) {
    const [route, kind, setupFolder, spec = "", folder = "", entry = ""] = args;
    const kept = path.join(setupFolder, NPM_ERRORS);
    const errors = fs.existsSync(kept) ? fs.readFileSync(kept, "utf8") : "";
    // The route's own join (npmStopText), so the shells print what the gate holds: the dialog's CRLF CRLF, the Terminal's blank line.
    const paragraphs = npmStop(route, kind, { spec, folder: folder || setupFolder, errors, entry, ask: askNpm, env: process.env });
    process.stdout.write(`${npmStopText(route, paragraphs)}\n`);
    return 0;
  }
  if (command === "download-words" || command === "download-stop") {
    // download-words <ps|node|mac> <name> [<account>]: the words before the download. download-stop <ps|node|mac> <name> [<download
    // folder>] (reads what the download printed on its error stream): the download stop, and the download folder removed.
    const [route, name, extra = ""] = args;
    if (!Object.hasOwn(ROUTE_WORDS, route) || !name) {
      console.log("Usage: node setup-check.mjs download-words <ps|node|mac> <name> [<account>] | download-stop <ps|node|mac> <name> [<download folder>]");
      return 2;
    }
    if (command === "download-words") {
      console.log(downloadWords(name, route, extra));
      return 0;
    }
    const said = errorLine(readStdin());
    if (extra) fs.rmSync(extra, { recursive: true, force: true });
    console.log(downloadStop(name, route, said));
    return 0;
  }
  if (command === "adopt") {
    // adopt <ps|node|mac> <download folder> <app folder> <name>: exit 0 with nothing printed when adopted; exit 3 with the stop (not a
    // copy of Mordecai, or a file it couldn't write); the download folder is removed either way. Usage is exit 2.
    const [route, download, appFolder, name] = args;
    if (args.length !== 4 || !Object.hasOwn(ROUTE_WORDS, route) || !download || !appFolder || !name) {
      console.log("Usage: node setup-check.mjs adopt <ps|node|mac> <download folder> <app folder> <name>");
      return 2;
    }
    const { stop } = adopt({ download, appFolder: folderPathAsRead(appFolder), name, route });
    if (!stop) return 0;
    console.log(stop);
    return 3;
  }
  if (command === "earlier-publish") {
    // The earlier-publish question (earlierPublish): exit 0 with its answers, a line each as "<act><tab><answer>" (earlierPublishAct:
    // put-back, stop or go-on, so the shells keep no rule of their own), a blank line, then its text; exit 1 with nothing when there is
    // no question, or when anything goes wrong (the run then goes on as today); usage is exit 2.
    const [setupFolder, appFolder, originalAppId, route] = args;
    if (args.length !== 4 || !setupFolder || !appFolder || !Object.hasOwn(EARLIER_PUBLISH_PLATFORM, route)) {
      console.log("Usage: node setup-check.mjs earlier-publish <setup folder> <app folder> <original app id> <ps|node|mac>");
      return 2;
    }
    try {
      const question = earlierPublish({ setupFolder, appFolder, originalAppId, route });
      if (!question) return 1;
      const lines = question.answers.map((answer, i) => `${earlierPublishAct(question.answers, i)}\t${answer}`);
      console.log(`${lines.join("\n")}\n\n${question.text}`);
      return 0;
    } catch {
      return 1;
    }
  }
  if (command === "put-back") {
    // put-back <app folder> <original app id> (putBack): exit 0 with its line when the file is written, exit 1 with the stop's words.
    const [appFolder, originalAppId] = args;
    if (args.length !== 2 || !appFolder || !originalAppId) {
      console.log("Usage: node setup-check.mjs put-back <app folder> <original app id>");
      return 2;
    }
    const done = putBack({ appFolder, originalAppId });
    console.log(done.line ?? done.stop);
    return done.line ? 0 : 1;
  }
  if (command === "app-skip") {
    // app-skip <ps|node|mac> <npm error file>: an unknown route or no file is 1 with nothing printed (the route runs fix 9's stop); never 2,
    // which is the lock stop's.
    const [route, errorsFile] = args;
    if (!NPM_STOP_ROUTES.includes(route) || !errorsFile) {
      process.stderr.write("Usage: node setup-check.mjs app-skip <ps|node|mac> <npm error file> (reads package-lock.json in this folder)\n");
      return 1;
    }
    const readText = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "");
    const answer = appSkip({ npmText: readText(errorsFile), registry: askNpm("registry"), lock: readText("package-lock.json"), window: route });
    if (answer.act === "npm-stop") return 1;
    for (const paragraph of answer.words) console.log(paragraph);
    return answer.act === "skip" ? 0 : 2;
  }
  if (command === "build-report") {
    const line = buildReport(args[0] === "skipped");
    if (line) console.log(line);
    return line ? 0 : 1;
  }
  if (command === "publish-stop" && ["reported", "unreported"].includes(args[0]) && NPM_STOP_ROUTES.includes(args[1])) {
    for (const paragraph of publishAfterSkip({ reported: args[0] === "reported", said: readStdin(), window: args[1] })) console.log(paragraph);
    return 0;
  }
  if (command === "rerun-words" && ["windows", "mac"].includes(args[0]) && args.length === 3) {
    console.log(rerunWords(args[0], args[1], args[2]));
    return 0;
  }
  if (command === "npm-rerun-line") {
    console.log(NPM_RERUN_LINE);
    return 0;
  }
  if (command === "tool-cause" || command === "tool-lead") {
    const line = readStdin().trim();
    const said = command === "tool-cause" ? toolCause(line) : toolLead(line, { env: process.env });
    if (said) console.log(said);
    return said ? 0 : 1;
  }
  if (command === "proxy-settings") {
    // For the harness's self-test only: without the lever it prints nothing and fails, so it never shows the real computer's proxy.
    if (!process.env.MORDECAI_PROXY_SETTINGS) return 1;
    console.log(proxyLine(readProxy()));
    return 0;
  }
  if (command === "curl-stop" && args[0] === "update-icon") {
    console.log(updateIconStop(args[1] ?? "", { env: process.env }));
    return 0;
  }
  if (command === "retry-env" && args[0]) {
    // The cause and the sign-in flag in either order after the program; a call with no cause asks about a certificate (#339's). curl
    // may name its exit code instead (#383): a connection code is network, any other code no retry. For git (#382) the cause is
    // Git's, from what it printed on its error stream on standard input (gitNetworkCause).
    const words = args.slice(1);
    const code = args[0] === "curl" ? words.find((word) => /^\d+$/.test(word)) : undefined;
    const cause =
      args[0] === "git" ? gitNetworkCause(readStdin()) : code !== undefined ? curlCause(code) || "none" : (words.find((word) => ["certificate", "network", "proxy-refused"].includes(word)) ?? "certificate");
    const retry = retryEnv(args[0], process.env, { signIn: words.includes("sign-in"), cause, updateIcon: words.includes("update-icon") });
    if (!retry) return 1;
    for (const [name, value] of Object.entries(retry.vars)) console.log(`${name}=${value}`);
    for (const line of retry.says) console.log(line);
    return 0;
  }
  console.log(
    "Usage: node setup-check.mjs tool <setup folder> <package spec> [<lock folder>] | sdk <app folder> | auth (reads ms auth status --json) | gestalt <app folder> | error-line (reads what ms printed on its error stream) | account (reads ms auth status --json) | account-words <named|unnamed|several|logout-failed> [<account>] | account-tail connect [<account>] | git-retry [<kinds already tried>] | upload-stop [<account>] (read what git push printed on its error stream) | upload-words <first|update> <window> [<account>] | mac-line <owner/name> <install|gestalt|uninstall> | updates-words <question|warning|closing> <windows|mac> <setup folder> <program> (reads the part states) | git-floor [<windows|mac> <entry> <folder>] (reads git --version) | gcm-stop <windows|mac> <missing|not-set-up|wont-start|download|mismatch|unchecked|unpack|wont-run> [<curl exit code>] | gcm-macos <macOS version> | gcm-ask mac <missing|replace> | gcm-said <windows|mac> (reads what ms printed on its error stream) | ms-stop register <with-id|no-id> [<windows|mac> [<fallback clause>]] [--account <account>] | ms-stop sign-in [<windows|mac> [<fallback clause>]] (reads what ms printed on its error stream) | blocked-tool [<setup folder as shown>] (reads what ms printed on its error stream) | gcm-state | gcm-helper <full path> | folder-stop <words file> <app folder> <setup folder> <user folder> <system drive> | actions <app folder> | actions-connectors <app folder> [<connector id> ...] | actions-again <connector id> | actions-again-failed <connector id> | npm-log <since> <command word> <setup folder> | npm-stop <ps|node|mac> <tool|app> <setup folder> [<spec>] [<folder>] [<entry>] | rerun-words <windows|mac> <entry> <folder> | npm-rerun-line | app-skip <ps|node|mac> <npm error file> | build-report <checked|skipped> | publish-stop <reported|unreported> <ps|node|mac> (reads the deploy's Microsoft said line) | retry-env <npm|tool|curl> [certificate|network|proxy-refused|<curl exit code>] [sign-in] [update-icon] | retry-env git (reads what git push printed on its error stream) | curl-stop update-icon <curl exit code> | proxy-settings (needs MORDECAI_PROXY_SETTINGS) | tool-cause | earlier-publish <setup folder> <app folder> <original app id> <ps|node|mac> | put-back <app folder> <original app id> | app-list <ps|node|mac> <errors file> <program> [<argument> ...] | download-words <ps|node|mac> <name> [<account>] | download-stop <ps|node|mac> <name> [<download folder>] (reads what the download printed on its error stream) | adopt <ps|node|mac> <download folder> <app folder> <name> | tool-lead (read the line error-line printed)",
  );
  return 2;
}

/**
 * app-list <ps|node|mac> <errors file> <program> [<argument> ...]: the list read (listApps), the program run through cmd.exe on Windows
 * (as tee-errors runs a setup-tool call) and as itself elsewhere, its error stream kept in the errors file. Exit 0: the answers a line each,
 * a blank line, each listed app's id and name a line each ("<app id> <name>", by the position of its answer after the first), a blank line,
 * then the question's text. Exit 1 with nothing printed: no app to list. Exit 3: the list-failed line, with "Microsoft said:" and the line
 * the errors file gives (error-line) when the call failed. Exit 2: usage. Setup goes on as today on every exit but 0.
 */
async function appListCommand([route, errors, program, ...words]) {
  if (!Object.hasOwn(ROUTE_WORDS, route) || !errors || !program) {
    console.log("Usage: node setup-check.mjs app-list <ps|node|mac> <errors file> <program> [<argument> ...]");
    return 2;
  }
  const out = fs.openSync(errors, "w");
  const call = process.platform === "win32" ? cmdCall([program, ...words]) : { file: program, args: words, options: {} };
  const said = () => errorLine(fs.readFileSync(errors, "utf8"));
  let read;
  try {
    read = await listApps(call.file, call.args, { route, options: { ...call.options, stdio: ["ignore", "pipe", out] }, said });
  } finally {
    fs.closeSync(out);
  }
  if (read.kind === "none") return 1;
  if (read.kind === "failed") {
    console.log(read.text);
    return 3;
  }
  console.log(`${read.answers.join("\n")}\n\n${read.apps.map((one) => `${one.id} ${one.name}`).join("\n")}\n\n${read.text}`);
  return 0;
}

/**
 * Are these two paths the same file? Windows paths are not case-sensitive, and node's URL for a file on a network share (the
 * app folder reached as \\computer\share) writes the computer's name in lower case, so a run from a share would otherwise
 * read as an import and do nothing (every command of this file, exit 0, nothing printed).
 */
export function samePath(a, b, platform = process.platform) {
  return platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
}

if (process.argv[1] && samePath(path.resolve(process.argv[1]), fileURLToPath(import.meta.url))) {
  const [command, ...rest] = process.argv.slice(2);
  if (command === "tee-errors" && rest.length >= 2) teeErrors(rest);
  else if (command === "app-list") appListCommand(rest).then((code) => process.exit(code));
  else process.exit(main(process.argv.slice(2)));
}
