// The setup Module (ADR 0016): the setup flow every installer route runs, in one place.
//
// Its Interface is one function, setup(request, host) -> exit code:
//   request  { task, platform, appDir, env }
//     task      "setup" (the weekly check, "check", arrives with #183). Any other task throws a TypeError.
//     platform  "windows" (the Mac, "mac", arrives with #186): which data table the flow reads. Any other throws a TypeError.
//     appDir    the app folder: the downloaded copy that is registered, built and published.
//     env       the environment variables, as a plain object (process.env in the entry). On Windows a name is read in any
//               letter case, as Windows reads it.
//   host     { dialogs, exec }: the Manager Seam (scripts/install/setup/dialogs.mjs) and the programs Seam
//            (scripts/install/setup/exec.mjs). The Module asks the Manager and starts programs only through them: Microsoft's setup
//            tool, npm, Git, the registry query, the clipboard and opening a link are all exec calls.
//   exit code  0 when setup finished or the Manager pressed Cancel ("Setup cancelled. Nothing more was changed."), 1 when it
//              stopped: a step failed (the stop is a caution message naming what to do), or no window could open to ask a
//              question (the dialogs failure, "No window could open"; never "Setup cancelled").
// The steps run in one order (STEPS): Microsoft's setup tool, sign-in, registering the app, its connectors, the build, the local
// route's step (its slot is empty until that route lands), saving the copy, publishing, updates (the settings files and the icons),
// sharing, and the closing words. Running setup again is safe: a step that is already done is skipped. A first install that
// stopped after registering runs again as a first install; once the app is registered as the Manager's own and published, a run
// is an update, which registers nothing and asks no sharing question.
// Everything setup puts outside the app folder goes through one writer (writerFor), which lists it in the setup folder's manifest
// first. Window text (each step's line, what a step says as it goes) is printed on this process's standard output.
// Nothing starts this Module yet: the installers still run their own flows. tests/tools/setup.test.mjs drives it through this
// Interface, and the installer lint reads it beside the three installers.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { errorLine, gestaltNamed, prepareSdk, prepareTool, signedOut, withoutColour } from "../setup-check.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
// The package checks (ADR 0014), run in this process, and as the relay every setup tool call that isn't read goes through.
const SETUP_CHECK = path.join(here, "..", "setup-check.mjs");

// The original author's app: a copy still carrying this id hasn't been registered as the Manager's own yet.
const ORIGINAL_APP_ID = "ae965b09-e8d9-4df7-838a-94b9628c18d7";
// The six connectors every copy needs. Microsoft Copilot Studio is optional: only an organization with its own Gestalt adds it
// (docs/adr/0002), because it is the one connector Microsoft's default allowed list leaves out, so on most organizations adding
// it fails and would stop a default install at its last connector.
const connectors = ["onedriveforbusiness", "excelonlinebusiness", "microsoftforms", "office365", "sharepointonline", "office365users"];
const gestaltConnector = "microsoftcopilotstudio";

// ---- The platforms: data, not code ----

// The Update Mordecai icon on Windows runs a copy of the app's own Get-Mordecai.cmd, which finds its own route (with PowerShell or
// without). It never changes, so an update never rewrites it while it runs.
const WINDOWS_UPDATER = [
  "@echo off",
  "rem Downloads the newest Mordecai and publishes it. Made by the Mordecai installer.",
  "rem It runs a copy of Get-Mordecai.cmd, so the update never changes a file while it runs.",
  "setlocal",
  "rem app-dir is UTF-8: without this, a folder name with accents is read wrongly and the copy fails.",
  "chcp 65001 >nul",
  'if defined MORDECAI_SETUP_DIR (set "TOOLS=%MORDECAI_SETUP_DIR%") else (set "TOOLS=%LOCALAPPDATA%\\MordecaiSetup")',
  'set /p APPDIR=<"%TOOLS%\\app-dir"',
  'set "RUN=%TEMP%\\mordecai-update-%RANDOM%.cmd"',
  'copy /y "%APPDIR%\\Get-Mordecai.cmd" "%RUN%" >nul',
  "if errorlevel 1 goto missing",
  'call "%RUN%"',
  'del "%RUN%" 2>nul',
  "exit /b",
  ":missing",
  'echo Mordecai isn\'t in "%APPDIR%" any more. Download Get-Mordecai.cmd again: see INSTALL.md.',
  "pause",
  "",
].join("\r\n");

// Where the registry keeps the Desktop's folder (often inside OneDrive).
const DESKTOP_KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders";

/**
 * Windows: the setup folder, the setup tool's command in it, Windows' own programs by their full path under the Windows folder
 * (so a program of the same name found first on PATH never runs; Git, npm and Node are found as everywhere else), the icons, where
 * they go, and the words that differ from the Mac's.
 */
const WINDOWS = {
  caseless: true,
  setupFolder: (env, appDir) => path.join(env.LOCALAPPDATA || appDir, "MordecaiSetup"),
  toolCommand: path.join("node_modules", ".bin", "ms.cmd"),
  programs: (env) => {
    const windows = env.SYSTEMROOT || "C:\\Windows";
    return {
      registry: path.win32.join(windows, "System32", "reg.exe"),
      clipboard: path.win32.join(windows, "System32", "clip.exe"),
      browser: path.win32.join(windows, "explorer.exe"),
    };
  },
  // The Update icon is the updater above; the Uninstall icon is a copy of the app's own Uninstall-Mordecai.cmd, which works
  // without PowerShell and runs from a temporary copy of itself, so it can remove the folder it's in.
  icons: (appDir) => ({
    "Update Mordecai.cmd": WINDOWS_UPDATER,
    "Uninstall Mordecai.cmd": fs.readFileSync(path.join(appDir, "Uninstall-Mordecai.cmd"), "utf8"),
  }),
  // The folders the icons go in besides the setup folder: the Desktop and the Start menu. MORDECAI_SHORTCUT_DIR stands in for
  // both (the installer harness and the tests).
  iconFolders: (ctx) => {
    const shortcuts = ctx.env.MORDECAI_SHORTCUT_DIR;
    if (shortcuts) return [path.join(shortcuts, "Desktop"), path.join(shortcuts, "Programs")];
    const programs = ctx.env.APPDATA ? path.join(ctx.env.APPDATA, "Microsoft", "Windows", "Start Menu", "Programs") : null;
    return [windowsDesktop(ctx), programs];
  },
  words: {
    again: "double-click Install-Mordecai again",
    getter: "Get-Mordecai.cmd",
    lockFolder: "scripts\\install\\cli",
    updateLater: "To update later, double-click Update Mordecai on your desktop or in the Start menu.",
    uninstall: "Uninstall Mordecai, next to it, removes Mordecai from this computer.",
    weeklyCheck: "The weekly check for new versions needs PowerShell, so it isn't set up on this computer.",
  },
};
const PLATFORMS = { windows: WINDOWS };

/**
 * The Desktop's folder, as the registry names it, its variables (%USERPROFILE%) filled in from the request's environment; the
 * Desktop in the user's folder when the registry doesn't say; null when neither is known.
 */
function windowsDesktop(ctx) {
  const query = ctx.host.exec({ program: ctx.programs.registry, args: ["query", DESKTOP_KEY, "/v", "Desktop"], cwd: ctx.appDir, mode: "capture" });
  const value = /Desktop\s+REG_(?:EXPAND_)?SZ\s+(.+)/.exec(query.ok ? query.out : "")?.[1]?.trim();
  if (!value) return ctx.env.USERPROFILE ? path.join(ctx.env.USERPROFILE, "Desktop") : null;
  return value.replace(/%([^%]+)%/g, (whole, name) => ctx.env[name.toUpperCase()] ?? whole).replace(/[\\/]+/g, path.sep);
}

// ---- What the Manager types: the one cleaning rule ----

// Every answer a Manager types is cleaned here, once: the dialogs Adapters hand back text as typed. Quotes and percent signs would
// change what a command line or a batch file reads.
const CLEAN = {
  appName: (text) => text.replace(/["%]/g, "").trim() || "Mordecai",
  environmentId: (text) => text.replace(/[^A-Za-z0-9-]/g, ""),
  emails: (text) => text.replace(/["%\s]/g, ""),
};

// ---- How a run ends early ----

/** A step that can't go on: the plain words, whether running again would stop at the same place, and what Microsoft said. */
class Stopped extends Error {
  constructor(text, { freshStart = false, said = "" } = {}) {
    super(text);
    this.freshStart = freshStart;
    this.said = said;
  }
}
/** The Manager pressed Cancel. */
class Cancelled extends Error {}
/** No window could open to ask the Manager (the dialogs failure). */
class NoWindow extends Error {}

const stop = (text, options) => {
  throw new Stopped(text, options);
};

/** Asks the Manager. Cancel and the dialogs failure end the run; any other answer comes back. */
function ask(ctx, dialog) {
  const answer = ctx.host.dialogs(dialog);
  if (answer.noWindow) throw new NoWindow();
  if (answer.button === null) throw new Cancelled();
  return answer;
}

// ---- The window ----

const say = (text) => process.stdout.write(`${text}\n`);
const step = (text) => say(`\n==== ${text}`);

// ---- Running programs: every one through exec ----

const git = (ctx, args, mode = "show") => ctx.host.exec({ program: "git", args, cwd: ctx.appDir, mode, env: ctx.gitSettings });
const npm = (ctx, args, mode = "show") => ctx.host.exec({ program: "npm", args, cwd: ctx.appDir, mode });

/**
 * Every call to Microsoft's setup tool, each argument written out at the call site: ms("app", "deploy"). Its environment is this
 * process's with three changes for the call alone: CI removed, because the tool reads CI=true (which GitHub Actions and deployment
 * pipelines set) as "sign in as a service principal" and then refuses every call but --version; FORCE_COLOR=1, which keeps its
 * errors red, which is how the line it said is found; and the unsigned-commit setting, for its own commit when it registers. Git
 * and npm keep CI.
 * A call that isn't read shares the window, where the tool asks its questions and signs in. setup-check.mjs tee-errors relays it,
 * showing its error stream as it comes (a sign-in link printed while the call waits is seen) and keeping it in ms-error.txt in the
 * setup folder, so a failed call's said is the line a stop adds after "Microsoft said:" (errorLine), or "" when the tool said
 * nothing a person can use. ms.read(...) captures what the tool printed, without colour codes, as out (whether anyone is signed
 * in, the app's link, a share link).
 */
function msCall(ctx, read, args) {
  const msPath = path.join(ctx.tools, ctx.table.toolCommand);
  const env = { ...ctx.gitSettings, CI: null, FORCE_COLOR: "1" };
  if (read) {
    const result = ctx.host.exec({ program: msPath, args, cwd: ctx.appDir, mode: "capture", env });
    return { ok: result.ok, out: withoutColour(result.out), said: result.ok ? "" : errorLine(result.out) };
  }
  const errorsFile = path.join(ctx.tools, "ms-error.txt");
  ctx.write.lists(["setup ms-error.txt"]);
  const result = ctx.host.exec({ program: process.execPath, args: [SETUP_CHECK, "tee-errors", errorsFile, msPath, ...args], cwd: ctx.appDir, mode: "show", env });
  const errors = fs.existsSync(errorsFile) ? fs.readFileSync(errorsFile, "utf8") : "";
  fs.rmSync(errorsFile, { force: true });
  return { ok: result.ok, out: "", said: result.ok ? "" : errorLine(errors) };
}

// Why an npm install of `what` failed, in plain words. Work computers often get packages from the organization's own package
// source, which holds new versions back for about a week.
function npmTrouble(ctx, what) {
  const registry = npm(ctx, ["config", "get", "registry"], "capture").out.trim();
  let source = "";
  try {
    source = new URL(registry).host;
  } catch {
    // no registry named: npm's own
  }
  if (source && source !== "registry.npmjs.org") {
    return (
      `Couldn't download ${what}. Your organization's package source (${source}) didn't have a part this version needs. ` +
      "Such sources often hold new versions back for about a week.\n" +
      `Download the newest ${ctx.table.words.getter} and run it again, or show your IT admin the lines starting with "npm error" in this window.`
    );
  }
  return `Couldn't download ${what}. Check your internet connection, or ask your IT admin whether a proxy is in the way. The lines starting with "npm error" in this window say what went wrong.`;
}

const firstUrl = (text) => /https:\/\/[^\s"'<>]+/.exec(text)?.[0] ?? null;

// ---- The one writer of everything outside the app folder ----

/**
 * The writer: everything setup puts outside the app folder goes through it, and each goes into the manifest (the setup folder's
 * `manifest`, ADR 0016) before it is written, so a run that stops leaves its partial footprint listed too. The manifest is UTF-8
 * without a byte-order mark, one entry per line, each line ending in a line feed: its kind, one space, its value. It lists itself
 * first. An entry already listed is not added again.
 *   lists(entries)       lists what another owner is about to write (the setup tool's install, the tool's error file)
 *   setting(name, value) a settings file: UTF-8 without a byte-order mark, one trimmed line, no newline at the end
 *   file(name, text)     a file in the setup folder (an icon's copy there), written only when it changes
 *   icon(file, text)     an icon outside the setup folder, by its full path, written only when it changes
 */
function writerFor(tools) {
  const manifest = path.join(tools, "manifest");
  let listed = null;
  const lists = (entries) => {
    if (!listed) {
      fs.mkdirSync(tools, { recursive: true });
      if (!fs.existsSync(manifest)) fs.writeFileSync(manifest, "setup manifest\n");
      listed = new Set(fs.readFileSync(manifest, "utf8").split("\n").filter(Boolean));
    }
    for (const entry of entries) {
      if (/[\r\n]/.test(entry)) throw new Error(`The manifest can't list ${JSON.stringify(entry)}: an entry is one line.`);
      if (listed.has(entry)) continue;
      fs.appendFileSync(manifest, `${entry}\n`);
      listed.add(entry);
    }
  };
  const writeIfChanged = (file, text) => {
    if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === text) return;
    fs.writeFileSync(file, text);
  };
  return {
    lists,
    setting(name, value) {
      const line = String(value).trim();
      if (/[\r\n]/.test(line)) throw new Error(`The setting ${name} is one line, not ${JSON.stringify(line)}.`);
      lists([`setup ${name}`]);
      fs.writeFileSync(path.join(tools, name), line);
    },
    file(name, text) {
      lists([`setup ${name}`]);
      writeIfChanged(path.join(tools, name), text);
    },
    icon(file, text) {
      lists([`icon ${file}`]);
      writeIfChanged(file, text);
    },
  };
}

// ---- The steps ----

/**
 * Microsoft's setup tool in the setup folder. The tool already there must be the one this version needs, with every part it uses
 * at the versions in scripts/install/cli/package-lock.json (all old enough for a company package feed): a different one is
 * removed, the lock is copied in and npm ci installs exactly that. MORDECAI_CLI_PACKAGE names another tool, installed as it is,
 * without the lock.
 */
function setupTool(ctx) {
  const { tools, words } = ctx;
  const { ms } = ctx;
  step("Getting Microsoft's setup tool");
  ctx.write.lists(["setup package.json", "setup package-lock.json", "setup node_modules"]);
  let toolReady;
  try {
    toolReady = prepareTool(tools, ctx.cliPackage, say, ctx.env.MORDECAI_CLI_PACKAGE ? null : path.join(here, "..", "cli"));
  } catch (error) {
    say(error instanceof Error ? error.message : String(error));
    toolReady = "broken";
  }
  if (toolReady === "stuck") stop(`Couldn't replace Microsoft's setup tool in ${tools}. Close any other window that uses it, then ${words.again}.`);
  if (toolReady === "broken") {
    stop(
      `This copy of Mordecai can't install Microsoft's setup tool: the list of the tool's parts in ${words.lockFolder} is missing or was changed. ` +
        `The lines above say what is wrong.\nDownload the newest ${words.getter} and double-click it.`,
      { freshStart: true },
    );
  }
  if (toolReady === "install") {
    if (!npm(ctx, ["install", "--prefix", tools, ctx.cliPackage, "--no-fund", "--no-audit"]).ok) stop(npmTrouble(ctx, `Microsoft's setup tool (${ctx.cliPackage})`));
  } else if (toolReady === "install-locked") {
    if (!npm(ctx, ["ci", "--prefix", tools, "--no-fund", "--no-audit", "--ignore-scripts"]).ok) stop(npmTrouble(ctx, `Microsoft's setup tool (${ctx.cliPackage})`));
  }
  const toolStarts = ms("--version");
  if (!toolStarts.ok) stop("Microsoft's setup tool didn't start.", { said: toolStarts.said });
  // An explicit answer is remembered as soon as it is decided, so a run that stops later (sign-in, a blocked required connector, a
  // cancel) and is run again still tries Copilot Studio. The default answer is written once the connectors are done.
  if ((ctx.env.MORDECAI_GESTALT ?? "").trim()) ctx.write.setting("gestalt", ctx.wantGestalt ? "yes" : "no");
}

/**
 * Sign-in. Microsoft's cmr-cli 1.1.0 answers "auth status" with exit code 0 whether or not anyone is signed in, and says which in
 * its --json text (signedOut reads it). A tool that exits 1 when signed out still counts as signed out.
 */
function signIn(ctx) {
  const { ms } = ctx;
  step("Signing in to Microsoft 365");
  const authStatus = ms.read("auth", "status", "--json");
  if (authStatus.ok && !signedOut(authStatus.out)) return;
  ask(ctx, { id: "sign-in", text: "Next, a browser opens. Sign in with your Microsoft 365 work or school account, then come back here.", buttons: ["OK"] });
  const login = ms("auth", "login");
  if (!login.ok) {
    stop("Sign-in didn't finish. If your account was refused, ask your IT admin whether Copilot Managed Runtime is turned on for you.", { said: login.said });
  }
}

/**
 * Saves everything in the app folder to Git. A failed add or commit stops here, in plain words with the first line Git said (which
 * names the file it couldn't write, as with a leftover .git/index.lock): nothing goes on to the upload or the publish.
 */
function commitAll(ctx, message) {
  let result = git(ctx, ["add", "-A"], "capture");
  if (result.ok) {
    if (result.out.trim()) say(result.out.trimEnd()); // Git's warnings
    if (!git(ctx, ["diff", "--cached", "--quiet"], "quiet").ok) result = git(ctx, ["commit", "-q", "--no-verify", "-m", message], "capture");
  }
  if (!result.ok) {
    say(result.out.trimEnd());
    // The line Git names the cause on starts with error: or fatal:; a warning (CRLF, say) can come before it.
    const lines = result.out.split(/\r?\n/);
    const said = lines.find((line) => /^(error|fatal):/.test(line)) ?? lines.find((line) => line.trim());
    stop(`Couldn't save your copy. Close any other program that has the Mordecai folder open.${said ? ` Git said: ${said.trim()}` : ""}`);
  }
}

/** Registers the app as the Manager's own: a copy still carrying the original author's id is registered afresh. */
function register(ctx) {
  const { ms } = ctx;
  if (readConfig(ctx).includes(ORIGINAL_APP_ID)) fs.rmSync(ctx.configFile); // registering below writes this copy's own
  if (!fs.existsSync(path.join(ctx.appDir, ".git"))) {
    step("Preparing this folder");
    if (!git(ctx, ["init", "-q", "-b", "main"]).ok) stop("Couldn't prepare this folder with Git.");
  }
  if (!git(ctx, ["config", "user.email"], "capture").out.trim()) {
    git(ctx, ["config", "user.name", "Mordecai setup"]);
    git(ctx, ["config", "user.email", "mordecai-setup@users.noreply.localhost"]);
  }
  commitAll(ctx, "Mordecai as downloaded");
  if (fs.existsSync(ctx.configFile)) return;
  const appName = CLEAN.appName(ask(ctx, { id: "app-name", text: "What should the app be called? People see this name when they open it", buttons: ["OK", "Cancel"], field: { default: "Mordecai" } }).text);
  const envId = CLEAN.environmentId(
    ask(ctx, {
      id: "environment-id",
      text: "Did your IT admin give you an environment ID for Mordecai? Paste it here.\nIf not, just press Enter: Mordecai goes in your own developer environment",
      buttons: ["OK", "Cancel"],
      field: {},
    }).text,
  );
  step(`Registering ${appName} in your Microsoft 365`);
  if (envId) {
    const init = ms("app", "init", "--display-name", appName, "--repo", "native", "--environment-id", envId);
    if (!init.ok) {
      stop("Microsoft didn't register the app. Check the environment ID, or ask your IT admin whether Copilot Managed Runtime is turned on for that environment.", { said: init.said });
    }
  } else {
    const init = ms("app", "init", "--display-name", appName, "--repo", "native");
    if (!init.ok) stop("Microsoft didn't register the app. Ask your IT admin whether Copilot Managed Runtime is turned on for you.", { said: init.said });
  }
}

/** The connectors the copy doesn't have yet, the six required ones first and Copilot Studio last, when it is asked for. */
function connect(ctx) {
  const { ms } = ctx;
  const config = readConfig(ctx);
  const toConnect = connectors.filter((c) => !new RegExp(`"(shared_)?${c}"`).test(config));
  // Last, so a refusal never holds back a required connector. A connection a copy already has is never removed.
  if (ctx.wantGestalt && !new RegExp(`"(shared_)?${gestaltConnector}"`).test(config)) toConnect.push(gestaltConnector);
  if (toConnect.length > 0) {
    const connecting =
      toConnect.length > 1 ? `${toConnect.length} Microsoft services, one at a time` : toConnect[0] === gestaltConnector ? "Microsoft Copilot Studio" : "1 Microsoft service";
    ask(ctx, {
      id: "connectors",
      text:
        `Next, Mordecai connects to ${connecting}.\n` +
        "For each one, this window asks which connection to use. Use the arrow keys and Enter to choose a new connection " +
        "(or your existing one, if it lists one). If a browser opens, sign in there.",
      buttons: ["OK"],
    });
    for (const c of toConnect) {
      step(`Connecting ${c}`);
      const added = ms("app", "add", "data-source", "--connector", `shared_${c}`, "--as", "action");
      if (added.ok) continue;
      if (c === gestaltConnector) {
        // Optional: Microsoft's default allowed list leaves Copilot Studio out. Everything else works without it.
        ctx.gestaltOff = true;
        ctx.gestaltSaid = added.said;
        say("Ask Gestalt is off: Microsoft didn't connect Microsoft Copilot Studio (your organization may not allow it). Mordecai works fully without it, so setup goes on.");
        continue;
      }
      stop(`Couldn't connect ${c}. If the message says it's blocked by policy, ask your IT admin to allow that connector.`, { said: added.said });
    }
  }
  // Remembered, so an update asks for the same: yes tries Copilot Studio again (once Microsoft allows it, it connects).
  ctx.write.setting("gestalt", ctx.wantGestalt ? "yes" : "no");
}

/**
 * The build. The connector code in generated must be written for the SDK in package.json. Code an earlier Mordecai connected
 * imports the SDK under Microsoft's earlier name: prepareSdk converts it and says so. Code for any other package can't be built,
 * and running setup again keeps that code, so the only way on is a fresh start.
 */
function build(ctx) {
  step("Building the app (a few minutes)");
  const sdkReady = prepareSdk(ctx.appDir, say);
  if (sdkReady === "stuck") {
    stop(`Couldn't change the connector code in ${ctx.appDir}. Close any program that has files in the Mordecai folder open, then ${ctx.words.again}.`);
  }
  if (sdkReady !== "fits") {
    stop(
      "This folder was set up by a different version of Microsoft's setup tool, so the app can't be built from it.\n" +
        `Delete this folder:\n${ctx.appDir}\nand the setup folder:\n${ctx.tools}\nThen download ${ctx.words.getter} again and double-click it.`,
      { freshStart: true },
    );
  }
  if (!npm(ctx, ["install", "--no-fund", "--no-audit"]).ok) stop(npmTrouble(ctx, "the parts the app is built from"));
  if (!npm(ctx, ["run", "build"]).ok) stop("The app didn't build. Please open an issue on Mordecai's GitHub page with the text in this window.");
}

/** Saves the copy and uploads it to the place Microsoft linked when it registered the app. */
function save(ctx) {
  step("Saving your copy");
  commitAll(ctx, "Set up Mordecai");
  const remote = git(ctx, ["remote"], "capture").out.split(/\r?\n/)[0].trim();
  if (!remote) stop("Microsoft didn't link a place to keep this app's code. Please open an issue on Mordecai's GitHub page with the text in this window.");
  if (!git(ctx, ["push", "-q"], "quiet").ok && !git(ctx, ["push", "-u", remote, "HEAD"]).ok) stop("Couldn't upload your copy to Microsoft.");
}

/** Publishes the uploaded copy, and reads the app's link. */
function publish(ctx) {
  const { ms } = ctx;
  step("Publishing");
  const deploy = ms("app", "deploy");
  if (!deploy.ok) stop("Publishing didn't finish.", { said: deploy.said });
  ctx.url = firstUrl(ms.read("app", "play", "--no-browser").out);
}

/**
 * Updates: the settings files the Update icon and the next setup read, and the Update and Uninstall icons in the setup folder, on
 * the Desktop and in the Start menu (each folder only when it exists). installed-version is this folder's versions.ts: exactly what
 * was downloaded (a release's tag names the same version); branch is where updates come from before the first release exists. A
 * failure here never undoes the publish: it says so, and setup goes on.
 */
function updates(ctx) {
  step("Setting up updates");
  try {
    const settings = { "installed-version": ctx.appVersion, "app-dir": ctx.appDir, repo: ctx.repo, branch: ctx.branch };
    for (const [name, value] of Object.entries(settings)) ctx.write.setting(name, value);
    const icons = ctx.table.icons(ctx.appDir);
    for (const [name, text] of Object.entries(icons)) ctx.write.file(name, text);
    for (const folder of ctx.table.iconFolders(ctx)) {
      if (!folder || !fs.existsSync(folder)) continue;
      for (const [name, text] of Object.entries(icons)) ctx.write.icon(path.join(folder, name), text);
    }
    say(ctx.words.updateLater);
    say(ctx.words.uninstall);
    say(ctx.words.weeklyCheck);
  } catch (error) {
    if (error instanceof Cancelled || error instanceof NoWindow || error instanceof Stopped) throw error;
    ask(ctx, {
      id: "updates-failed",
      text: `${error instanceof Error ? error.message : String(error)}\nMordecai is published, but the Update or Uninstall Mordecai icon couldn't be set up. You can update any time the way you installed.`,
      buttons: ["OK"],
      caution: true,
    });
  }
}

/** Sharing, on a first install: just the Manager, people by their work emails, or everyone in the organization with the link. */
function sharing(ctx) {
  const { ms } = ctx;
  if (ctx.isUpdate) return;
  const SPECIFIC = "Specific people (you type their work emails)";
  const ORGANIZATION = "Anyone in my organization who has the link";
  const who = ask(ctx, {
    id: "share",
    text: "Mordecai is published. Who else should be able to open it?\nEach person who opens it gets their own private Mordecai: their data stays in their own OneDrive.",
    buttons: ["OK", "Cancel"],
    options: ["Just me for now", SPECIFIC, ORGANIZATION],
  }).option;
  if (who === SPECIFIC) {
    const emails = CLEAN.emails(ask(ctx, { id: "share-emails", text: "Type their work emails, separated by commas", buttons: ["OK", "Cancel"], field: {} }).text);
    if (!emails) return;
    step(`Sharing with ${emails}`);
    if (!ms("app", "share", emails).ok) {
      ask(ctx, { id: "share-failed", text: "Sharing didn't work. Check the emails; you can share later with: ms app share their@email", buttons: ["OK"], caution: true });
    }
  } else if (who === ORGANIZATION) {
    step("Creating a link for your organization");
    const out = ms.read("app", "share", "link", "create").out;
    say(out);
    ctx.url = firstUrl(out) ?? ctx.url;
  }
}

/**
 * The closing words, in one place: what was published, the link, what Ask Gestalt still needs (the connector and an agent named in
 * gestalt.config.json, read when the app is built), and where the company file is.
 */
function closingWords(ctx) {
  const version = ctx.appVersion ? ` ${ctx.appVersion}` : "";
  const lines = [ctx.isUpdate ? `Mordecai${version} is published. Everyone who uses it gets this version the next time they open it.` : "Mordecai is published."];
  if (ctx.url) lines.push(`Its link is copied, so you can paste it into an email or chat:\n${ctx.url}`);
  const agentNamed = ctx.wantGestalt && gestaltNamed(ctx.appDir);
  if (ctx.gestaltOff) {
    const missing = agentNamed ? "allow that connector" : `allow that connector, and put your agent in gestalt.config.json in ${ctx.appDir}`;
    lines.push(
      `\nAsk Gestalt is off: Microsoft didn't connect Microsoft Copilot Studio. Everything else in Mordecai works. Ask your IT admin to ${missing}, then update Mordecai to turn Ask Gestalt on.${ctx.gestaltSaid ? `\n\nMicrosoft said: ${ctx.gestaltSaid}` : ""}`,
    );
  } else if (ctx.wantGestalt && !agentNamed) {
    lines.push(`\nMicrosoft Copilot Studio is connected. To turn on Ask Gestalt, put your agent in gestalt.config.json in ${ctx.appDir}, then update Mordecai.`);
  }
  lines.push(
    "\nThe first time you open it, Mordecai asks where your company file is. Ask your Company admin, or see step 7 in INSTALL.md." +
      "\nTip: in Microsoft Edge, choose ... > Apps > Install this site as an app, to give Mordecai its own icon.",
  );
  return lines.join("\n");
}

/** Done: the link on the clipboard, the closing words, and the app opened when the Manager asks for it. */
function done(ctx) {
  const { ms } = ctx;
  if (ctx.url) ctx.host.exec({ program: ctx.programs.clipboard, args: [], cwd: ctx.appDir, mode: "quiet", input: ctx.url });
  step("Done");
  const answer = ctx.host.dialogs({ id: "open-now", text: `${closingWords(ctx)}\n\nOpen Mordecai now?`, buttons: ["Open Mordecai", "Cancel"] });
  if (answer.noWindow) throw new NoWindow();
  if (answer.button !== "Open Mordecai") return; // Cancel here only means "don't open it"
  if (ctx.url) ctx.host.exec({ program: ctx.programs.browser, args: [ctx.url], cwd: ctx.appDir, mode: "quiet" });
  else ms("app", "play");
}

const STEPS = [
  setupTool,
  signIn,
  register,
  connect,
  build,
  // The On this computer route's step goes here, when that route lands.
  save,
  publish,
  updates,
  sharing,
  done,
];

// ---- The Interface ----

const readConfig = (ctx) => (fs.existsSync(ctx.configFile) ? fs.readFileSync(ctx.configFile, "utf8") : "");

/**
 * Does this organization have its own Gestalt, so Copilot Studio gets connected? An explicit answer: MORDECAI_GESTALT (1, yes, true
 * or on asks for it; anything else, such as 0 or no, doesn't), else the answer remembered in the setup folder ('gestalt': yes or
 * no). Nothing is asked: a default install never connects it.
 */
function gestaltAsked(env, tools) {
  let answer = (env.MORDECAI_GESTALT ?? "").trim().toLowerCase();
  const remembered = path.join(tools, "gestalt");
  if (!answer && fs.existsSync(remembered)) answer = fs.readFileSync(remembered, "utf8").trim().toLowerCase();
  return ["1", "yes", "true", "on"].includes(answer);
}

/** Runs setup: see the Interface at the top of this file. */
export function setup(request, host) {
  if (request.task !== "setup") throw new TypeError(`setup: the task must be setup, not ${request.task}`);
  const table = PLATFORMS[request.platform];
  if (!table) throw new TypeError(`setup: the platform must be windows, not ${request.platform}`);
  const appDir = path.resolve(request.appDir);
  // The environment as the platform reads it: on Windows a name in any letter case (the names below are upper case there).
  const env = {};
  for (const [name, value] of Object.entries(request.env ?? {})) if (typeof value === "string") env[table.caseless ? name.toUpperCase() : name] = value;
  const tools = env.MORDECAI_SETUP_DIR || table.setupFolder(env, appDir);
  // Microsoft's setup tool, pinned: the one whose code generator writes for the SDK in package.json (tests/lint/installer.mjs
  // checks the installers and this Module name the same one, and that it is the version package.json lists, so the tool's own
  // package.json edit during registering changes nothing).
  const cliPackage = env.MORDECAI_CLI_PACKAGE || "@microsoft/cmr-cli@1.1.0";
  // Setup's commits are never signed: a computer whose Git signs every commit, with no signer that works here, would stop setup at
  // "Couldn't save your copy", and the setup tool's own commit (ms app init) with it. Every Git and setup tool call carries this.
  const n = /^\d+$/.test(env.GIT_CONFIG_COUNT ?? "") ? Number(env.GIT_CONFIG_COUNT) : 0;
  const gitSettings = { [`GIT_CONFIG_KEY_${n}`]: "commit.gpgsign", [`GIT_CONFIG_VALUE_${n}`]: "false", GIT_CONFIG_COUNT: String(n + 1) };
  const versions = path.join(appDir, "src", "lib", "versions.ts");
  const appVersion = fs.existsSync(versions) ? (/version: "(\d+\.\d+\.\d+)"/.exec(fs.readFileSync(versions, "utf8"))?.[1] ?? "") : "";
  const ctx = {
    host,
    table,
    words: table.words,
    env,
    appDir,
    tools,
    cliPackage,
    gitSettings,
    appVersion,
    configFile: path.join(appDir, "ms.config.json"),
    programs: table.programs(env),
    repo: env.MORDECAI_REPO || "parthalon025/mordecai",
    branch: env.MORDECAI_BRANCH || "main",
    write: writerFor(tools),
    wantGestalt: gestaltAsked(env, tools),
    gestaltOff: false,
    gestaltSaid: "",
    url: null,
  };
  // Already registered as the Manager's own app and published once (installed-version is written after the first publish): this
  // run is an update. A first install that stopped after registering runs again as a first install: registering is still
  // skipped, and the sharing question still comes.
  ctx.isUpdate = fs.existsSync(ctx.configFile) && !readConfig(ctx).includes(ORIGINAL_APP_ID) && fs.existsSync(path.join(tools, "installed-version"));
  const ms = (...args) => msCall(ctx, false, args);
  ms.read = (...args) => msCall(ctx, true, args);
  ctx.ms = ms;

  try {
    for (const run of STEPS) run(ctx);
    return 0;
  } catch (error) {
    if (error instanceof Cancelled) {
      say("\nSetup cancelled. Nothing more was changed.");
      return 0;
    }
    if (error instanceof NoWindow) {
      say(`\nSetup stopped: No window could open to ask you the next question. ${ctx.words.again[0].toUpperCase()}${ctx.words.again.slice(1)}: it picks up where it stopped.`);
      return 1;
    }
    if (!(error instanceof Stopped)) throw error;
    // freshStart: running again would stop at the same place (the words say to start over). said: what Microsoft's setup tool
    // said when the call before the stop failed, after the plain words.
    const again = error.freshStart ? "" : `\nFix the problem and ${ctx.words.again}: it picks up where it stopped.`;
    const text = `Setup stopped: ${error.message}${error.said ? `\n\nMicrosoft said: ${error.said}` : ""}${again}`;
    const answer = host.dialogs({ id: "setup-stopped", text, buttons: ["OK"], caution: true });
    if (answer.noWindow) say(`\n${text}`);
    return 1;
  }
}
