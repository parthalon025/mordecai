// The installer lint's proof of the new-computer groundwork (spec #344, ticket #346) and of the earlier-publish question and put-back
// (tickets #347 and #348, earlierPublishFailures, at the end), run by tests/lint/installer.mjs in the gate. The setup
// Module (scripts/install/setup-check.mjs) reads the list of apps the account can update (appListQuestion, through the time-limited read
// listApps), checks that a download is a copy of Mordecai (copyCheck, APP_FOLDER_MARKS), lays this release over the download with the
// update's own copy rule (adopt, KEPT_ON_UPDATE) and holds the words around them. The harness's second-computer scenarios prove them in
// the installers; these fixtures prove the Module. Two lint rules hold what is still written twice: each getter's update copy leaves out exactly KEPT_ON_UPDATE plus
// node_modules and dist, and APP_FOLDER_MARKS equals the files each uninstaller recognises an app folder by. Fixture values are made up.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  APP_FOLDER_MARKS,
  EARLIER_PUBLISH_ANSWERS,
  KEPT_ON_UPDATE,
  LIST_WAIT_SECONDS,
  MAX_APPS_LISTED,
  NEW_APP_ANSWER,
  adopt,
  appListQuestion,
  copyCheck,
  downloadStop,
  downloadWords,
  earlierPublish,
  earlierPublishAct,
  iconStates,
  numberedQuestion,
  putBack,
  uploadWords,
} from "../../scripts/install/setup-check.mjs";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CHECK = path.join(APP, "scripts/install/setup-check.mjs");
const ROUTES = ["ps", "node", "mac"];
const WINDOW = { ps: "the black window", node: "this window", mac: "the Terminal window" };

// ---- The two lint rules ----

/** The three getters whose update copy leaves the app's own parts out, and the parts each must leave out besides KEPT_ON_UPDATE. */
export const GETTERS = ["Get-Mordecai.cmd", "scripts/install/get-mordecai.sh", "scripts/install/get-mordecai.ps1"];
const BUILT = ["node_modules", "dist"];

/** What one getter's update copy leaves out: robocopy's /XD and /XF names, or tar's --exclude ./<name>, on the line that holds them. */
function leftOut(rel, text) {
  const lines = String(text).split(/\r?\n/).filter((line) => !/^\s*(?:rem\b|::|#)/i.test(line));
  if (rel.endsWith(".sh")) {
    const copy = lines.filter((line) => /\btar\b.*--exclude/.test(line));
    return copy.map((line) => [...line.matchAll(/--exclude\s+\.\/(\S+)/g)].map((m) => m[1]));
  }
  const copy = lines.filter((line) => /\brobocopy\b.*\/XD\b/i.test(line));
  return copy.map((line) => {
    const names = [];
    for (const m of line.matchAll(/\/X[DF]((?:\s+(?![/|>])\S+)+)/gi)) names.push(...m[1].trim().split(/\s+/));
    return names;
  });
}

/** The keep-list rule: each getter's update copy (one line each) leaves out exactly KEPT_ON_UPDATE plus node_modules and dist. */
export function keepListProblems(texts, kept = KEPT_ON_UPDATE) {
  const want = [...kept, ...BUILT].sort();
  const problems = [];
  for (const rel of GETTERS) {
    const copies = leftOut(rel, texts[rel] ?? "");
    if (copies.length !== 1) {
      problems.push(`${rel}: has ${copies.length} update copies that leave parts out; the getter has one, leaving out ${want.join(", ")} (KEPT_ON_UPDATE in setup-check.mjs, plus ${BUILT.join(" and ")}).`);
      continue;
    }
    const got = [...new Set(copies[0])].sort();
    if (JSON.stringify(got) !== JSON.stringify(want)) {
      const missing = want.filter((name) => !got.includes(name));
      const extra = got.filter((name) => !want.includes(name));
      problems.push(`${rel}: its update copy leaves out ${got.join(", ")}; it leaves out exactly ${want.join(", ")} (KEPT_ON_UPDATE in setup-check.mjs, plus ${BUILT.join(" and ")})${missing.length ? `: it copies ${missing.join(", ")} over the app's own` : ""}${extra.length ? `: it doesn't copy ${extra.join(", ")}` : ""}.`);
    }
  }
  return problems;
}

/** Each uninstaller and the platform whose app folder it recognises. */
export const UNINSTALLERS = { "Uninstall-Mordecai.cmd": "windows", "scripts/install/uninstall-mac.sh": "mac" };

/** The files an uninstaller recognises an app folder by: the if-exist tests on its APP_OK line, or the [ -f ] tests on the line that reads APP_DIR. */
function marksOf(rel, text) {
  const lines = String(text).split(/\r?\n/);
  if (rel.endsWith(".cmd")) {
    const line = lines.find((one) => /\bset "APP_OK=1"/.test(one)) ?? "";
    return [...line.matchAll(/if exist "%APPDIR%\\([^"]+)"/gi)].map((m) => m[1].replace(/\\/g, "/"));
  }
  const line = lines.find((one) => /removable "\$APP_DIR"/.test(one) && /\[ -f /.test(one)) ?? "";
  return [...line.matchAll(/\[ -f "\$P\/([^"]+)" \]/g)].map((m) => m[1]);
}

/** The marks rule: APP_FOLDER_MARKS for each platform equals the files that platform's uninstaller recognises an app folder by. */
export function marksProblems(texts, marks = APP_FOLDER_MARKS) {
  const problems = [];
  for (const [rel, platform] of Object.entries(UNINSTALLERS)) {
    const got = marksOf(rel, texts[rel] ?? "").sort();
    const want = [...marks[platform]].sort();
    if (JSON.stringify(got) !== JSON.stringify(want)) problems.push(`${rel}: recognises an app folder by ${got.join(", ") || "nothing"}; APP_FOLDER_MARKS.${platform} in setup-check.mjs is ${want.join(", ")}, and the two are the same list.`);
  }
  return problems;
}

// ---- Fixtures ----

const ESC = String.fromCharCode(27);
const colour = (line) => `${ESC}[36m${line}${ESC}[39m`;
const app = (n, { name = `Made-up app ${n}`, time = `2026-0${1 + (n % 9)}-1${n % 10}T09:00:00.000Z`, edit = true } = {}) => ({
  appId: `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`,
  displayName: name,
  ...(time ? { lastDeployedTime: time } : {}),
  appPlayUri: `https://apps.contoso.example/play/${n}`,
  hasEditAccess: edit,
  ...(edit ? { cloneUrl: `https://git.contoso.example/app-${n}.git` } : {}),
});
const listed = (items) => JSON.stringify({ success: true, items }, null, 2);
const QUESTION =
  "Your account can already update these apps. Is one of them the Mordecai you published before, on another computer or with someone else?\n\n" +
  "Choose it to update that app: its link stays the same, and everyone who uses it gets this version. Or choose Make a new app, with a new link.";
const LIST_FAILED = "Setup couldn't list the apps your account can update, so it registers a new app.";

export function newComputerFailures() {
  const failures = [];
  const same = (what, got, want) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`self-test: ${what}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
  };

  // The named constants.
  same("KEPT_ON_UPDATE", KEPT_ON_UPDATE, [".git", "generated", "ms.config.json", "gestalt.config.json"]);
  same("APP_FOLDER_MARKS", APP_FOLDER_MARKS, {
    windows: ["Install-Mordecai.cmd", "scripts/install/install-windows.ps1", "package.json"],
    mac: ["Install-Mordecai.command", "scripts/install/install-mac.sh", "package.json"],
  });
  same("MAX_APPS_LISTED", MAX_APPS_LISTED, 10);
  same("LIST_WAIT_SECONDS", LIST_WAIT_SECONDS, 60);
  same("NEW_APP_ANSWER", NEW_APP_ANSWER, "Make a new app, with a new link");

  // ---- The app list reader ----
  const label = (a) => `${a.displayName} (last published ${a.lastDeployedTime.slice(0, 10)})`;
  const ask = (apps) => ({ kind: "ask", text: QUESTION, answers: [NEW_APP_ANSWER, ...apps.map(label)], apps: apps.map((a) => ({ id: a.appId, name: a.displayName })) });
  const three = [app(1, { time: "2026-03-04T10:00:00Z" }), app(2, { time: "2026-11-30T23:59:59Z" }), app(3, { time: "2026-07-01T00:00:00Z" })];
  for (const route of ROUTES) {
    // The tool's JSON shape, newest published first.
    same(`the list's JSON (${route})`, appListQuestion(listed(three), route), ask([three[1], three[2], three[0]]));
    // The same with colour codes and lines that aren't the JSON around it.
    const painted = ["Checking Git Credential Manager...", ...listed(three).split("\n").map(colour), colour("Done (fake).")].join("\r\n");
    same(`the list's JSON with colour codes (${route})`, appListQuestion(painted, route), ask([three[1], three[2], three[0]]));
  }
  // An app without edit access, and one never published, are dropped.
  same("an app without edit access", appListQuestion(listed([app(1), app(2, { edit: false })]), "ps"), ask([app(1)]));
  same("an app with no publish date", appListQuestion(listed([app(3, { time: "" }), app(1)]), "ps"), ask([app(1)]));
  same("an app whose publish date can't be read", appListQuestion(listed([app(3, { time: "soon" }), app(1)]), "ps"), ask([app(1)]));
  // Eleven apps: ten, newest first.
  const eleven = Array.from({ length: 11 }, (_, i) => app(i + 1, { time: `2026-${String(i + 1).padStart(2, "0")}-05T08:00:00Z` }));
  same("eleven apps", appListQuestion(listed(eleven), "mac"), ask(eleven.slice(1).reverse()));
  // Two (and three) apps with the same name and date: every label unique.
  const twins = [app(4, { name: "Mordecai", time: "2026-10-02T08:00:00Z" }), app(5, { name: "Mordecai", time: "2026-10-02T17:00:00Z" }), app(6, { name: "Mordecai", time: "2026-10-02T12:00:00Z" })];
  same("three apps with the same name and date", appListQuestion(listed(twins), "node")?.answers, [
    NEW_APP_ANSWER,
    "Mordecai (last published 2026-10-02)",
    "Mordecai (last published 2026-10-02) (2)",
    "Mordecai (last published 2026-10-02) (3)",
  ]);
  same("the twins' app ids, by position", appListQuestion(listed(twins), "node")?.apps?.map((a) => a.id), [twins[1].appId, twins[2].appId, twins[0].appId]);
  // No apps: nothing is asked.
  same("no apps", appListQuestion(listed([]), "ps"), { kind: "none" });
  same("only apps without edit access", appListQuestion(listed([app(1, { edit: false })]), "ps"), { kind: "none" });
  // Text that isn't the JSON: a failed read, with the list-failed line (and Microsoft's line when the tool gave one).
  for (const [what, text] of [
    ["text that isn't JSON", "Something went wrong (fake).\n"],
    ["no text", ""],
    ["JSON that reports a failure", JSON.stringify({ success: false, exitCode: 1, errorMessage: "No (fake)." }, null, 2)],
    ["JSON with no list", JSON.stringify({ success: true }, null, 2)],
    ["JSON cut off", listed(three).slice(0, 80)],
  ]) {
    same(`${what}`, appListQuestion(text, "ps"), { kind: "failed", text: LIST_FAILED });
  }
  same("a failed read with Microsoft's line", appListQuestion("nope", "mac", "Your session expired (fake)."), { kind: "failed", text: `${LIST_FAILED}\n\nMicrosoft said: Your session expired (fake).` });
  // A display name with a line break or a tab stays on one line in its label.
  same("a name with a line break", appListQuestion(listed([app(7, { name: "Two\nlines\there", time: "2026-02-02T02:02:02Z" })]), "ps")?.answers?.[1], "Two lines here (last published 2026-02-02)");
  // A route the Module doesn't know is an error.
  let refused = false;
  try {
    appListQuestion(listed(three), "windows");
  } catch {
    refused = true;
  }
  if (!refused) failures.push("self-test: appListQuestion took a route that is none of ps, node and mac");

  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-new-computer-"));
  try {
    // ---- The time-limited read ----
    // A stand-in that prints the list and exits is read; one that outlasts a short limit (passed by the fixture) is ended and reads as failed.
    const quick = path.join(scratch, "quick.mjs");
    fs.writeFileSync(quick, `process.stdout.write(${JSON.stringify(listed(three))});\nprocess.stderr.write("a line on the error stream\\n");\n`);
    const slow = path.join(scratch, "slow.mjs");
    const pidFile = path.join(scratch, "slow-pid.txt");
    fs.writeFileSync(slow, `import fs from "node:fs";\nfs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));\nprocess.stdout.write(${JSON.stringify(listed(three).slice(0, 40))});\nsetInterval(() => {}, 1 << 30);\n`);
    const runner = (script, seconds) =>
      spawnSync(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          `import { listApps } from ${JSON.stringify(pathToFileURL(CHECK).href)};\nconst got = await listApps(process.execPath, [${JSON.stringify(script)}], { route: "ps", seconds: ${seconds}, options: { stdio: ["ignore", "pipe", "ignore"] } });\nprocess.stdout.write(JSON.stringify(got));`,
        ],
        { encoding: "utf8", timeout: 60_000 },
      );
    const read = runner(quick, 30);
    let readGot = null;
    try {
      readGot = JSON.parse(read.stdout);
    } catch {
      /* reported below */
    }
    same("listApps on a stand-in that prints the list", readGot, { ...ask([three[1], three[2], three[0]]), code: 0 });
    const startedAt = Date.now();
    const hung = runner(slow, 1);
    const took = (Date.now() - startedAt) / 1000;
    let hungGot = null;
    try {
      hungGot = JSON.parse(hung.stdout);
    } catch {
      /* reported below */
    }
    same("listApps on a stand-in that outlasts the limit", hungGot, { kind: "failed", text: LIST_FAILED, code: 124 });
    if (took > 20) failures.push(`self-test: listApps with a 1-second limit took ${took.toFixed(1)} s`);
    const pid = fs.existsSync(pidFile) ? Number(fs.readFileSync(pidFile, "utf8")) : 0;
    if (pid && alive(pid)) {
      failures.push("self-test: listApps left the stand-in that outlasted the limit running");
      process.kill(pid);
    }
    // The command the shells call: answers, a blank line, the app ids and names by position, a blank line, the text (exit 0); nothing
    // when there are no apps (exit 1); the list-failed line, and Microsoft's line from the errors file, when the read failed (exit 3).
    const errors = path.join(scratch, "errors.txt");
    const cli = (...args) => spawnSync(process.execPath, [CHECK, "app-list", ...args], { encoding: "utf8", timeout: 60_000 });
    const listedRun = cli("ps", errors, process.execPath, quick);
    const wantCli = `${ask([three[1], three[2], three[0]]).answers.join("\n")}\n\n${[three[1], three[2], three[0]].map((a) => `${a.appId} ${a.displayName}`).join("\n")}\n\n${QUESTION}\n`;
    same("setup-check.mjs app-list on a list", [listedRun.status, listedRun.stdout.replace(/\r\n/g, "\n")], [0, wantCli]);
    same("app-list keeps the error stream in the errors file", fs.existsSync(errors) ? fs.readFileSync(errors, "utf8") : null, "a line on the error stream\n");
    const empty = path.join(scratch, "empty.mjs");
    fs.writeFileSync(empty, `process.stdout.write(${JSON.stringify(listed([]))});\n`);
    same("setup-check.mjs app-list on no apps", [cli("mac", errors, process.execPath, empty).status, cli("mac", errors, process.execPath, empty).stdout], [1, ""]);
    const broken = path.join(scratch, "broken.mjs");
    fs.writeFileSync(broken, `process.stderr.write("${ESC}[31mYour session expired (fake).${ESC}[39m\\n");\nprocess.exit(1);\n`);
    const failedRun = cli("node", errors, process.execPath, broken);
    same("setup-check.mjs app-list on a failed read", [failedRun.status, failedRun.stdout.replace(/\r\n/g, "\n")], [3, `${LIST_FAILED}\n\nMicrosoft said: Your session expired (fake).\n`]);
    same("setup-check.mjs app-list with a wrong route", cli("windows", errors, process.execPath, quick).status, 2);
    same("setup-check.mjs app-list with no program", cli("ps", errors).status, 2);

    // ---- The copy check ----
    const folder = (name, files) => {
      const dir = path.join(scratch, name);
      for (const [rel, text] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
        fs.writeFileSync(path.join(dir, rel), text);
      }
      fs.mkdirSync(dir, { recursive: true });
      return dir;
    };
    const marked = (platform) => Object.fromEntries(APP_FOLDER_MARKS[platform].map((rel) => [rel, `${rel} (fake)\n`]));
    const NOT_A_COPY = (name) => `${name} isn't a copy of Mordecai, so setup left it as it is and published nothing. Run setup again and choose the Mordecai you published, or Make a new app, with a new link.`;
    for (const route of ROUTES) {
      // A published copy: one platform's marks and its ms.config.json (the file that says which app it is).
      const config = { "ms.config.json": "{}\n" };
      same(`a Windows-marked folder (${route})`, copyCheck(folder(`win marks ${route}`, { ...marked("windows"), ...config }), "Made-up app", route), "");
      same(`a Mac-marked folder (${route})`, copyCheck(folder(`mac marks ${route}`, { ...marked("mac"), ...config }), "Made-up app", route), "");
      same(`a marked folder with no ms.config.json (${route})`, copyCheck(folder(`no config ${route}`, marked("windows")), "Made-up app", route), NOT_A_COPY("Made-up app"));
      const short = { ...marked("windows") };
      delete short["scripts/install/install-windows.ps1"];
      same(`a folder missing one mark (${route})`, copyCheck(folder(`one short ${route}`, { ...short, "Install-Mordecai.command": "x\n" }), "Made-up app", route), NOT_A_COPY("Made-up app"));
      same(`a folder that is another app (${route})`, copyCheck(folder(`another ${route}`, { "package.json": '{ "name": "contoso-tasks" }\n', "src/main.tsx": "x\n" }), "Contoso Tasks", route), NOT_A_COPY("Contoso Tasks"));
    }

    // ---- Adopt ----
    // A release (this app folder, its ms.config.json already removed as setup does before it registers) and a download of the published copy.
    let n = 0;
    const release = () =>
      folder(`release ${++n}`, {
        ...marked("windows"),
        ...marked("mac"),
        "package.json": '{ "name": "mordecai", "version": "9.9.9" }\n',
        "src/app.tsx": "release app\n",
        "generated/release-only.ts": "release generated\n",
        "gestalt.config.json": '{ "release": true }\n',
        ".git/HEAD": "ref: refs/heads/release\n",
      });
    const download = (extra = {}) =>
      folder(`download ${++n}`, {
        ...marked("windows"),
        ...marked("mac"),
        "package.json": '{ "name": "published-copy", "version": "1.0.0" }\n',
        "src/app.tsx": "published app\n",
        "src/only-published.tsx": "a file only the published copy has\n",
        "generated/connector.ts": "published generated\n",
        "ms.config.json": '{ "appId": "00000000-0000-4000-8000-0000000000aa" }\n',
        ".git/HEAD": "ref: refs/heads/main\n",
        ".git/objects/pack/fake.pack": "published history\n",
        ...extra,
      });
    const files = (dir) => {
      const all = {};
      const walk = (rel) => {
        for (const entry of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
          const child = rel ? `${rel}/${entry.name}` : entry.name;
          if (entry.isDirectory()) walk(child);
          else all[child] = fs.readFileSync(path.join(dir, child), "utf8");
        }
      };
      walk("");
      return Object.fromEntries(Object.entries(all).sort(([a], [b]) => a.localeCompare(b)));
    };
    for (const route of ROUTES) {
      const appFolder = release();
      const before = files(appFolder);
      const down = download({ "gestalt.config.json": '{ "organization": "contoso" }\n' });
      const result = adopt({ download: down, appFolder, name: "Made-up app", route });
      same(`adopt (${route})`, result, { stop: "" });
      const after = files(appFolder);
      // The Git history and the kept files are the download's; the release's own kept parts are gone.
      same(`adopt's Git history (${route})`, [after[".git/HEAD"], after[".git/objects/pack/fake.pack"]], ["ref: refs/heads/main\n", "published history\n"]);
      same(`adopt's generated folder (${route})`, Object.keys(after).filter((rel) => rel.startsWith("generated/")), ["generated/connector.ts"]);
      same(`adopt's ms.config.json and gestalt.config.json (${route})`, [after["ms.config.json"], after["gestalt.config.json"]], ['{ "appId": "00000000-0000-4000-8000-0000000000aa" }\n', '{ "organization": "contoso" }\n']);
      // A file only the download has is kept; every release file outside the kept parts stays as the release has it.
      same(`adopt keeps a file only the download has (${route})`, after["src/only-published.tsx"], "a file only the published copy has\n");
      for (const rel of Object.keys(before).filter((one) => !KEPT_ON_UPDATE.some((part) => one === part || one.startsWith(`${part}/`)))) {
        if (after[rel] !== before[rel]) failures.push(`self-test: adopt (${route}) changed the release's ${rel}`);
      }
      if (fs.existsSync(down)) failures.push(`self-test: adopt (${route}) left the download folder`);
    }
    // The release's gestalt.config.json stays when the download has none.
    {
      const appFolder = release();
      const down = download();
      same("adopt with no gestalt.config.json in the download", adopt({ download: down, appFolder, name: "Made-up app", route: "ps" }), { stop: "" });
      same("the release's gestalt.config.json, kept", readIf(path.join(appFolder, "gestalt.config.json")), '{ "release": true }\n');
    }
    // ms.config.json is written last, after every other part and file.
    {
      const appFolder = release();
      const order = [];
      adopt({ download: download({ "gestalt.config.json": "{}\n" }), appFolder, name: "Made-up app", route: "mac", wrote: (rel) => order.push(rel) });
      same("adopt writes ms.config.json last", [order.indexOf("ms.config.json"), order.includes("src/only-published.tsx"), order.includes(".git")], [order.length - 1, true, true]);
    }
    // Not a copy of Mordecai: the stop, nothing changed in the app folder, the download folder removed.
    {
      const appFolder = release();
      const before = files(appFolder);
      const down = folder(`download ${++n}`, { "package.json": '{ "name": "contoso-tasks" }\n', "ms.config.json": "{}\n", ".git/HEAD": "x\n" });
      same("adopt of another app", adopt({ download: down, appFolder, name: "Contoso Tasks", route: "node" }), { stop: NOT_A_COPY("Contoso Tasks") });
      same("the app folder after adopting another app", files(appFolder), before);
      if (fs.existsSync(down)) failures.push("self-test: adopt of another app left the download folder");
    }
    // A download with no ms.config.json can't say which app it is: the not-a-copy stop, checked before anything is written, so the app
    // folder keeps what it had (the run never goes on as an update with no ms.config.json), and the download folder removed.
    {
      const appFolder = release();
      const before = files(appFolder);
      const down = download();
      fs.rmSync(path.join(down, "ms.config.json"));
      same("adopt of a download with no ms.config.json", adopt({ download: down, appFolder, name: "Made-up app", route: "ps" }), { stop: NOT_A_COPY("Made-up app") });
      same("the app folder after a download with no ms.config.json", files(appFolder), before);
      if (fs.existsSync(down)) failures.push("self-test: adopt of a download with no ms.config.json left the download folder");
    }
    // A file adopt can't write: the quoted stop naming it, no ms.config.json (so a rerun is a first install again), the download folder
    // removed; once the file can be written, a second run finishes.
    {
      const appFolder = release();
      const locked = path.join(appFolder, "gestalt.config.json");
      fs.chmodSync(locked, 0o444);
      const down = download({ "gestalt.config.json": '{ "organization": "contoso" }\n' });
      const result = adopt({ download: down, appFolder, name: "Made-up app", route: "ps" });
      same("adopt on a read-only file", result, { stop: "Setup couldn't put Made-up app's files into this folder: gestalt.config.json couldn't be changed. Close any program that has it open, then run setup again." });
      if (fs.existsSync(path.join(appFolder, "ms.config.json"))) failures.push("self-test: adopt wrote ms.config.json after a file it couldn't write");
      if (fs.existsSync(down)) failures.push("self-test: adopt left the download folder after a file it couldn't write");
      fs.chmodSync(locked, 0o644);
      same("adopt run again once the file can be written", adopt({ download: download({ "gestalt.config.json": '{ "organization": "contoso" }\n' }), appFolder, name: "Made-up app", route: "ps" }), { stop: "" });
      same("the second run's files", [readIf(locked), readIf(path.join(appFolder, "ms.config.json")), readIf(path.join(appFolder, "src/only-published.tsx"))], ['{ "organization": "contoso" }\n', '{ "appId": "00000000-0000-4000-8000-0000000000aa" }\n', "a file only the published copy has\n"]);
    }
    // The command the shells call: exit 0 and nothing printed when adopted; exit 3 and the stop when not; usage 2.
    {
      const run = (...args) => spawnSync(process.execPath, [CHECK, "adopt", ...args], { encoding: "utf8" });
      const appFolder = release();
      const ok = run("ps", download(), appFolder, "Made-up app");
      same("setup-check.mjs adopt", [ok.status, ok.stdout], [0, ""]);
      const other = folder(`download ${++n}`, { "package.json": "{}\n" });
      const stopped = run("mac", other, release(), "Contoso Tasks");
      same("setup-check.mjs adopt of another app", [stopped.status, stopped.stdout.replace(/\r\n/g, "\n")], [3, `${NOT_A_COPY("Contoso Tasks")}\n`]);
      if (fs.existsSync(other)) failures.push("self-test: setup-check.mjs adopt of another app left the download folder");
      same("setup-check.mjs adopt with a wrong route", run("windows", download(), release(), "x").status, 2);
    }
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }

  // ---- Words ----
  const ACCOUNT = "zoe.nunez@contoso.example";
  for (const route of ROUTES) {
    for (const [account, clause] of [
      [ACCOUNT, `sign in as ${ACCOUNT}`],
      ["", "sign in with the same work or school account you used at the start"],
    ]) {
      same(
        `the words before the download (${route}, ${account ? "an account" : "no account"})`,
        downloadWords("Made-up app", route, account),
        `Next, setup downloads Made-up app from Microsoft into this folder. Git may ask you to sign in once more, in a small window named Git Credential Manager. If it does, choose "Sign in with your browser" and ${clause}. Don't close the small window: come back to ${WINDOW[route]} when the browser says the sign-in worked.`,
      );
      // The upload's sign-in sentence is built by the same clause.
      if (!uploadWords("first", WINDOW[route], account)[1]?.includes(`"Sign in with your browser" and ${clause}.`)) failures.push(`self-test: the upload's words (${route}) don't share the download's sign-in clause`);
    }
    same(`the download stop (${route})`, downloadStop("Made-up app", route, ""), "Couldn't download Made-up app from Microsoft. Run setup again to try once more, or choose Make a new app, with a new link there.");
    same(`the download stop with Microsoft's line (${route})`, downloadStop("Made-up app", route, "Repository not found (fake)."), "Couldn't download Made-up app from Microsoft. Run setup again to try once more, or choose Make a new app, with a new link there.\n\nMicrosoft said: Repository not found (fake).");
    same(`the not-a-copy stop (${route})`, copyCheck(path.join(os.tmpdir(), "mordecai-no-such-folder-346"), "Made-up app", route), NOT_A_COPY_WORDS);
    same(`the list-failed line (${route})`, appListQuestion("", route), { kind: "failed", text: LIST_FAILED });
  }
  // The commands the shells call for the words.
  const words = spawnSync(process.execPath, [CHECK, "download-words", "mac", "Made-up app", ACCOUNT], { encoding: "utf8" });
  same("setup-check.mjs download-words", [words.status, words.stdout.replace(/\r\n/g, "\n")], [0, `${downloadWords("Made-up app", "mac", ACCOUNT)}\n`]);
  const stopDir = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-download-stop-"));
  const stop = spawnSync(process.execPath, [CHECK, "download-stop", "node", "Made-up app", stopDir], { encoding: "utf8", input: `${ESC}[31mRepository not found (fake).${ESC}[39m\n` });
  same("setup-check.mjs download-stop", [stop.status, stop.stdout.replace(/\r\n/g, "\n")], [0, `${downloadStop("Made-up app", "node", "Repository not found (fake).")}\n`]);
  if (fs.existsSync(stopDir)) {
    failures.push("self-test: setup-check.mjs download-stop left the download folder");
    fs.rmSync(stopDir, { recursive: true, force: true });
  }
  same("setup-check.mjs download-words with a wrong route", spawnSync(process.execPath, [CHECK, "download-words", "windows", "x"], { encoding: "utf8" }).status, 2);

  // ---- The lint rules: green on the real files, red on fixtures that break them ----
  const read = (rel) => fs.readFileSync(path.join(APP, rel), "utf8");
  // The stand-in setup tool's list-hang waits past setup's limit: its copy of LIST_WAIT_SECONDS (it is packed on its own and can't import
  // the Module) is the Module's.
  const standIn = /^const LIST_WAIT_SECONDS = (\d+);$/m.exec(read("tests/installer/fake-ms/bin/ms.mjs"))?.[1];
  same("the stand-in setup tool's LIST_WAIT_SECONDS (tests/installer/fake-ms/bin/ms.mjs)", Number(standIn), LIST_WAIT_SECONDS);
  const getters = Object.fromEntries(GETTERS.map((rel) => [rel, read(rel)]));
  failures.push(...keepListProblems(getters));
  const fewer = { ...getters, "Get-Mordecai.cmd": getters["Get-Mordecai.cmd"].replace("/XF ms.config.json gestalt.config.json", "/XF ms.config.json") };
  same("the keep-list rule on a getter that keeps one part too few", keepListProblems(fewer).length, 1);
  const fewerMac = { ...getters, "scripts/install/get-mordecai.sh": getters["scripts/install/get-mordecai.sh"].replace("--exclude ./generated ", "") };
  same("the keep-list rule on the Mac getter keeping one part too few", keepListProblems(fewerMac).length, 1);
  const fewerPs = { ...getters, "scripts/install/get-mordecai.ps1": getters["scripts/install/get-mordecai.ps1"].replace("/XD .git generated", "/XD generated") };
  same("the keep-list rule on the legacy getter keeping one part too few", keepListProblems(fewerPs).length, 1);
  same("the keep-list rule on the real getters, against a longer keep list", keepListProblems(getters, [...KEPT_ON_UPDATE, "secrets.json"]).length, 3);
  const uninstallers = Object.fromEntries(Object.keys(UNINSTALLERS).map((rel) => [rel, read(rel)]));
  failures.push(...marksProblems(uninstallers));
  const differs = { ...uninstallers, "Uninstall-Mordecai.cmd": uninstallers["Uninstall-Mordecai.cmd"].replace(' if exist "%APPDIR%\\package.json"', "") };
  same("the marks rule on an uninstaller whose marks differ", marksProblems(differs).length, 1);
  same("the marks rule on a marks list that differs from the Mac uninstaller's", marksProblems(uninstallers, { ...APP_FOLDER_MARKS, mac: ["Install-Mordecai.command", "package.json"] }).length, 1);
  return failures;
}

// ---- This computer already published Mordecai (spec #344: ticket #347, and put-back, ticket #348) ----

/**
 * The earlier-publish question's proofs (earlierPublish, earlierPublishAct, numberedQuestion, iconStates and the earlier-publish command)
 * and put-back's (putBack and the put-back command), as failures. Its place in each installer (EARLIER_PUBLISH_ORDER) is held in
 * tests/lint/installer.mjs, with GCM_ORDER.
 */
export function earlierPublishFailures() {
  const failures = [];
  // The earlier-publish question (setup-check.mjs earlierPublish, earlier-publish; spec #344, ticket #347): on a run about to register,
  // when the setup folder records an earlier publish. Made-up folders under a scratch folder; the icon place from the icon files that
  // exist (the harness's MORDECAI_SHORTCUT_DIR on Windows, HOME's Desktop on the Mac); folders compared by real path, without case.
  {
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-earlier-publish-"));
    const ORIGINAL = "00000000-0000-4000-8000-0000000000aa";
    try {
      const made = (...parts) => {
        const dir = path.join(scratch, ...parts);
        fs.mkdirSync(dir, { recursive: true });
        return dir;
      };
      const write = (file, text) => {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, text);
      };
      let n = 0;
      // A case of its own: a setup folder, the folder published from (recorded in app-dir unless `record` says otherwise), this app folder
      // (with the release's ms.config.json, carrying the original app id, unless `config` says otherwise) and the icon stand-ins.
      const setUp = ({ record = "published", installed = true, config = "original", winIcons = [], macIcons = false } = {}) => {
        n += 1;
        const base = made(`case ${n}`);
        const setup = made(`case ${n}`, "Setup");
        const published = made(`case ${n}`, "Zo\u00eb (published)", "Mordecai");
        const app = made(`case ${n}`, "Downloads", "Mordecai second copy");
        if (installed) write(path.join(setup, "installed-version"), "1.15.4");
        const recorded = record === "published" ? published : record === "gone" ? path.join(base, "moved away", "Mordecai") : record === "this" ? app : typeof record === "string" ? record : "";
        if (recorded) write(path.join(setup, "app-dir"), recorded);
        if (config === "original") write(path.join(app, "ms.config.json"), `{ "appId": "${ORIGINAL}" }\n`);
        if (config === "own") write(path.join(app, "ms.config.json"), '{ "appId": "11111111-2222-4333-8444-555555555555" }\n');
        const shortcuts = made(`case ${n}`, "shortcuts");
        for (const place of winIcons) write(path.join(shortcuts, place === "desktop" ? "Desktop" : "Programs", "Update Mordecai.lnk"), "");
        const home = made(`case ${n}`, "home");
        if (macIcons) write(path.join(home, "Desktop", "Update Mordecai.command"), "");
        return { setup, published, app, recorded, env: { MORDECAI_SHORTCUT_DIR: shortcuts, HOME: home } };
      };
      const ask = (c, route) => earlierPublish({ setupFolder: c.setup, appFolder: c.app, originalAppId: ORIGINAL, route, env: c.env });
      const eqText = (what, got, want) => {
        if (got !== want) failures.push(`self-test: earlierPublish, ${what}: got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
      };
      const SECOND = "Going on makes a second app, with a new link, and the people who use the first one won't get this version.";
      const stillThere = (c, update) =>
        `This computer already published Mordecai, from the folder ${c.recorded}. ${SECOND}\n\n` +
        `To update the Mordecai you already published, choose Stop here, then double-click ${update}` +
        `${update.includes("\n") ? "\n" : ". "}Or copy everything in this folder into ${c.recorded} except ms.config.json, the generated folder and gestalt.config.json, then double-click Install-Mordecai there.`;
      const folderGone = (c) =>
        `This computer already published Mordecai, from the folder ${c.recorded}, which isn't there any more. ${SECOND}\n\n` +
        "If you moved that folder, choose Stop here, then double-click Install-Mordecai in the folder you moved it to: it updates the app you already published.\n\n" +
        "If you deleted it, choose Stop here, double-click Uninstall Mordecai, then install Mordecai the way you did the first time. If setup then lists an app you published before, choose it to keep its link.";
      const noFolder =
        `This computer already published Mordecai. ${SECOND}\n\n` +
        "To update the Mordecai you already published, choose Stop here, then copy everything in this folder into the folder you published from, except ms.config.json, the generated folder and gestalt.config.json, and double-click Install-Mordecai there.";
      const thisFolder =
        `This computer already published Mordecai from this folder, but its ms.config.json, the file that says which app it is, was replaced or removed. ${SECOND}\n\n` +
        "If you have a copy of that file, choose Stop here, put it back in this folder, then double-click Install-Mordecai again.";

      // No record, or a run that isn't about to register: no question.
      for (const route of ["ps", "node", "mac"]) {
        if (ask(setUp({ record: "", installed: false }), route) !== null) failures.push(`self-test: earlierPublish (${route}) asked though the setup folder records no earlier publish`);
        if (ask(setUp({ config: "own" }), route) !== null) failures.push(`self-test: earlierPublish (${route}) asked though this folder has its own ms.config.json (an update, or a run that already registered)`);
      }
      // Variant 1, the folder still there: where Update Mordecai is, from the icon files that exist (four Windows states, two Mac states).
      const WIN_PLACES = [
        [[], null],
        [["desktop"], "the Update Mordecai icon on your desktop"],
        [["programs"], "the Update Mordecai icon in the Start menu"],
        [["desktop", "programs"], "the Update Mordecai icon on your desktop or in the Start menu"],
      ];
      for (const [winIcons, update] of WIN_PLACES) {
        for (const route of ["ps", "node"]) {
          const c = setUp({ winIcons });
          const want = stillThere(c, update ?? `Update Mordecai in this folder:\n${c.setup}`);
          const got = ask(c, route);
          eqText(`the folder still there, ${route}, Windows icons [${winIcons.join(", ")}]`, got?.text, want);
          if (JSON.stringify(got?.answers) !== JSON.stringify(["Stop here", "Make a second app, with a new link"])) failures.push(`self-test: earlierPublish's answers are ${JSON.stringify(got?.answers)}`);
        }
      }
      for (const macIcons of [true, false]) {
        const c = setUp({ macIcons, winIcons: ["desktop", "programs"] });
        eqText(`the folder still there, mac, desktop icon ${macIcons}`, ask(c, "mac")?.text, stillThere(c, macIcons ? "the Update Mordecai icon on your desktop" : `Update Mordecai in this folder:\n${c.setup}`));
      }
      // Variants 2 to 4, with Windows and Mac words (the same sentences: no icon place in them, Install-Mordecai on both).
      for (const route of ["ps", "node", "mac"]) {
        const gone = setUp({ record: "gone" });
        eqText(`the folder gone, ${route}`, ask(gone, route)?.text, folderGone(gone));
        eqText(`no folder recorded, ${route}`, ask(setUp({ record: "" }), route)?.text, noFolder);
        eqText(`the recorded folder is this one, its ms.config.json absent, ${route}`, ask(setUp({ record: "this", config: "none" }), route)?.text, thisFolder);
        eqText(`the recorded folder is this one, its ms.config.json the original author's, ${route}`, ask(setUp({ record: "this" }), route)?.text, thisFolder);
      }
      // Variant 4's way to run setup again is rerunWords', for the way the Manager came in (MORDECAI_ENTRY): the Mac's Terminal line here.
      const lineCase = setUp({ record: "this" });
      eqText(
        "the recorded folder is this one, from the Mac's Terminal line",
        earlierPublish({ setupFolder: lineCase.setup, appFolder: lineCase.app, originalAppId: ORIGINAL, route: "mac", env: { ...lineCase.env, MORDECAI_ENTRY: "terminal-line" } })?.text,
        thisFolder.replace("then double-click Install-Mordecai again.", `then paste the Terminal line again, or double-click Install-Mordecai in your Mordecai folder ("${lineCase.app}").`),
      );
      // app-dir alone records a publish too, and installed-version alone gives the no-folder variant.
      const appDirOnly = setUp({ installed: false, record: "gone" });
      eqText("app-dir with no installed-version", ask(appDirOnly, "ps")?.text, folderGone(appDirOnly));
      // Folders that differ only in case, or through a link, count as this folder (where the file system ignores case, as NTFS and APFS do by default).
      const caseCase = setUp({ record: "this" });
      const flipped = caseCase.app.replace(/[A-Za-z]/g, (ch) => (ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase()));
      if (fs.existsSync(flipped)) {
        fs.writeFileSync(path.join(caseCase.setup, "app-dir"), flipped);
        for (const route of ["ps", "mac"]) eqText(`the recorded folder this one in other letter case, ${route}`, ask(caseCase, route)?.text, thisFolder);
      }
      const linked = setUp({ record: "" });
      const link = path.join(scratch, `case ${n}`, "link to this folder");
      fs.symlinkSync(linked.app, link, process.platform === "win32" ? "junction" : "dir");
      fs.writeFileSync(path.join(linked.setup, "app-dir"), link);
      for (const route of ["ps", "mac"]) eqText(`the recorded folder this one through a link, ${route}`, ask(linked, route)?.text, thisFolder);
      // A route the Module doesn't know is an error, never a question in another route's words.
      let refused = false;
      try {
        ask(setUp(), "windows");
      } catch {
        refused = true;
      }
      if (!refused) failures.push("self-test: earlierPublish took a route that is none of ps, node and mac");
      // The answers and the one that goes on, and the black window's numbered form.
      if (EARLIER_PUBLISH_ANSWERS[0] !== "Stop here" || earlierPublishAct(EARLIER_PUBLISH_ANSWERS, 0) !== "stop") failures.push("self-test: the first answer, Stop here, stops");
      if (earlierPublishAct(EARLIER_PUBLISH_ANSWERS, EARLIER_PUBLISH_ANSWERS.length - 1) !== "go-on") failures.push("self-test: the last answer goes on");
      for (const outside of [-1, EARLIER_PUBLISH_ANSWERS.length, 0.5, Number.NaN]) {
        if (earlierPublishAct(EARLIER_PUBLISH_ANSWERS, outside) !== "stop") failures.push(`self-test: earlierPublishAct at ${outside}, no answer, doesn't stop`);
      }
      eqText("numberedQuestion, two answers", numberedQuestion({ text: "Q?", answers: ["A", "B"] }), "Q?\n\n  1  A\n  2  B\nType 1 or 2");
      eqText("numberedQuestion, three answers", numberedQuestion({ text: "Q?", answers: ["A", "B", "C"] }), "Q?\n\n  1  A\n  2  B\n  3  C\nType 1, 2 or 3");
      // iconStates reads the files the installers write: a shortcut or a copy on Windows, the .command on the Mac.
      const icons = setUp();
      write(path.join(icons.env.MORDECAI_SHORTCUT_DIR, "Programs", "Update Mordecai.cmd"), "");
      if (JSON.stringify(iconStates("windows", icons.env)) !== JSON.stringify({ desktop: "missing", programs: "made" })) failures.push(`self-test: iconStates on Windows read ${JSON.stringify(iconStates("windows", icons.env))}`);
      // The command the PowerShell route and the Mac call: each answer as "<act><tab><answer>" (the act is earlierPublishAct's, so the shells
      // keep no rule of their own), a blank line, the text; exit 1 with nothing when there is no question; usage 2.
      const cli = (...args) => spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "earlier-publish", ...args], { encoding: "utf8", env: { ...process.env, ...icons.env } });
      const asked = cli(icons.setup, icons.app, ORIGINAL, "ps");
      const wantCli = `stop\tStop here\ngo-on\tMake a second app, with a new link\n\n${stillThere(icons, "the Update Mordecai icon in the Start menu")}\n`;
      if (asked.status !== 0 || asked.stdout.replace(/\r\n/g, "\n") !== wantCli) failures.push(`self-test: setup-check.mjs earlier-publish gave exit ${asked.status} and ${JSON.stringify(asked.stdout)}`);
      const none = setUp({ config: "own" });
      const quiet = cli(none.setup, none.app, ORIGINAL, "mac");
      if (quiet.status !== 1 || quiet.stdout !== "") failures.push(`self-test: setup-check.mjs earlier-publish with no question gave exit ${quiet.status} and ${JSON.stringify(quiet.stdout)}`);
      if (cli(icons.setup, icons.app, ORIGINAL, "windows").status !== 2 || cli(icons.setup).status !== 2) failures.push("self-test: setup-check.mjs earlier-publish with a wrong route or too few arguments isn't usage (exit 2)");

      // Put-back (spec #344, ticket #348): variant 4, with this folder's own ms.config.json in its Git history (a temporary fixture
      // history: the newest committed file that doesn't carry the original app id), offers to put it back; with none, variant 4 stands.
      const git = (dir, ...args) => {
        // None of the gate's GIT_ variables, so a run from the Git hook never touches the repository GIT_DIR names (#400).
        const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
        const run = spawnSync("git", ["-c", "user.name=Fixture", "-c", "user.email=fixture@contoso.example", "-C", dir, ...args], { encoding: "utf8", env });
        if (run.status !== 0) throw new Error(`git ${args.join(" ")}: ${run.stderr}`);
      };
      const commitConfig = (dir, text, message) => {
        if (text === null) fs.rmSync(path.join(dir, "ms.config.json"), { force: true });
        else write(path.join(dir, "ms.config.json"), text);
        git(dir, "add", "-A");
        git(dir, "commit", "-q", "--allow-empty", "-m", message);
      };
      const OWN_OLD = '{ "appId": "22222222-2222-4222-8222-222222222222" }\n';
      const OWN = '{ "appId": "33333333-3333-4333-8333-333333333333" }\n';
      const ORIGINAL_TEXT = `{ "appId": "${ORIGINAL}" }\n`;
      // `history` is the ms.config.json of each commit, oldest first (null: a commit that deleted it); `now` what the folder holds now.
      const withHistory = (history, now = ORIGINAL_TEXT) => {
        const c = setUp({ record: "this", config: "none" });
        git(c.app, "init", "-q");
        git(c.app, "config", "core.autocrlf", "false");
        write(path.join(c.app, "package.json"), "{}\n");
        commitConfig(c.app, null, "as downloaded");
        for (const text of history) commitConfig(c.app, text, text === null ? "deleted" : "next");
        if (now === null) fs.rmSync(path.join(c.app, "ms.config.json"), { force: true });
        else write(path.join(c.app, "ms.config.json"), now);
        return c;
      };
      const putBackText =
        "This computer already published Mordecai from this folder, but its ms.config.json, the file that says which app it is, was replaced or removed. Setup can put back this folder's own copy of that file and update the app you already published.\n\n" +
        `Going on without it makes a second app, with a new link, and the people who use the first one won't get this version.`;
      const PUT_BACK_ANSWERS = ["Put back the file and update", "Stop here", "Make a second app, with a new link"];
      const PUT_BACK_LINE = "Setup put back this folder's own ms.config.json.";
      const readConfig = (c) => fs.readFileSync(path.join(c.app, "ms.config.json"), "utf8");
      const putBackCases = [
        ["an own file in the last commit", [ORIGINAL_TEXT, OWN], ORIGINAL_TEXT, OWN],
        ["an own file only in an earlier commit, after a commit that deleted it", [OWN_OLD, OWN, null, ORIGINAL_TEXT], null, OWN],
        ["no own file", [ORIGINAL_TEXT], ORIGINAL_TEXT, null],
        ["no own file, only a commit that deleted the original", [ORIGINAL_TEXT, null], null, null],
      ];
      for (const [what, history, now, own] of putBackCases) {
        for (const route of ["ps", "node", "mac"]) {
          const c = withHistory(history, now);
          const got = ask(c, route);
          eqText(`put-back, ${what}, ${route}`, got?.text, own ? putBackText : thisFolder);
          const wantAnswers = own ? PUT_BACK_ANSWERS : ["Stop here", "Make a second app, with a new link"];
          if (JSON.stringify(got?.answers) !== JSON.stringify(wantAnswers)) failures.push(`self-test: earlierPublish, put-back, ${what}, ${route}: answers ${JSON.stringify(got?.answers)}`);
          // Each answer's act, by its position: put back (only when offered), stop, or go on and register a second app.
          const acts = wantAnswers.map((_, i) => earlierPublishAct(got?.answers ?? [], i));
          const wantActs = own ? ["put-back", "stop", "go-on"] : ["stop", "go-on"];
          if (JSON.stringify(acts) !== JSON.stringify(wantActs)) failures.push(`self-test: earlierPublishAct, ${what}, ${route}: ${JSON.stringify(acts)}`);
        }
        const c = withHistory(history, now);
        const done = putBack({ appFolder: c.app, originalAppId: ORIGINAL });
        if (own) {
          if (done.line !== PUT_BACK_LINE || done.stop) failures.push(`self-test: putBack, ${what}: ${JSON.stringify(done)}`);
          else eqText(`putBack wrote, ${what}`, readConfig(c), own);
          if (ask(c, "ps") !== null) failures.push(`self-test: earlierPublish still asks after putBack, ${what}: the run is an update now`);
        } else if (!done.stop || done.line) failures.push(`self-test: putBack with no own file in the history, ${what}: ${JSON.stringify(done)}`);
      }
      // A folder with no Git history of its own (inside another one's, even) offers no put-back.
      const outer = setUp({ record: "this", config: "original" });
      git(outer.app, "init", "-q");
      const inner = path.join(outer.app, "inner");
      write(path.join(inner, "ms.config.json"), ORIGINAL_TEXT);
      commitConfig(outer.app, OWN, "outer's own");
      fs.writeFileSync(path.join(outer.setup, "app-dir"), inner);
      eqText("put-back, a folder with no Git history of its own", ask({ ...outer, app: inner }, "ps")?.text, thisFolder);
      // A write that fails is reported: the stop's words, and the file left as it was.
      const stuck = withHistory([ORIGINAL_TEXT, OWN], null);
      fs.mkdirSync(path.join(stuck.app, "ms.config.json"));
      const failed = putBack({ appFolder: stuck.app, originalAppId: ORIGINAL });
      eqText(
        "putBack, a write that fails",
        failed.stop,
        "Setup couldn't put back this folder's own ms.config.json: the file couldn't be changed. Close any program that has it open.",
      );
      if (failed.line) failures.push(`self-test: putBack reported a write that failed as done: ${JSON.stringify(failed)}`);
      // The command the PowerShell route and the Mac call: the three answers with their acts, then the text; put-back prints its line
      // (exit 0) or its stop (exit 1).
      const cliBack = withHistory([ORIGINAL_TEXT, OWN]);
      const offered = cli(cliBack.setup, cliBack.app, ORIGINAL, "mac");
      const offeredLines = PUT_BACK_ANSWERS.map((answer, i) => `${["put-back", "stop", "go-on"][i]}\t${answer}`);
      if (offered.status !== 0 || offered.stdout.replace(/\r\n/g, "\n") !== `${offeredLines.join("\n")}\n\n${putBackText}\n`) failures.push(`self-test: setup-check.mjs earlier-publish with put-back gave exit ${offered.status} and ${JSON.stringify(offered.stdout)}`);
      const putCli = (...args) => spawnSync(process.execPath, [path.join(APP, "scripts/install/setup-check.mjs"), "put-back", ...args], { encoding: "utf8" });
      const wrote = putCli(cliBack.app, ORIGINAL);
      if (wrote.status !== 0 || wrote.stdout.replace(/\r\n/g, "\n") !== `${PUT_BACK_LINE}\n` || readConfig(cliBack) !== OWN) failures.push(`self-test: setup-check.mjs put-back gave exit ${wrote.status} and ${JSON.stringify(wrote.stdout)}`);
      const notWrote = putCli(stuck.app, ORIGINAL);
      if (notWrote.status !== 1 || !notWrote.stdout.startsWith("Setup couldn't put back this folder's own ms.config.json")) failures.push(`self-test: setup-check.mjs put-back on a write that fails gave exit ${notWrote.status} and ${JSON.stringify(notWrote.stdout)}`);
      if (putCli(cliBack.app).status !== 2) failures.push("self-test: setup-check.mjs put-back with too few arguments isn't usage (exit 2)");
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  }
  return failures;
}

const NOT_A_COPY_WORDS = "Made-up app isn't a copy of Mordecai, so setup left it as it is and published nothing. Run setup again and choose the Mordecai you published, or Make a new app, with a new link.";

/** A file's text, or null when it isn't there. */
const readIf = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null);

/** Whether a process id still runs (signal 0 asks without signalling). */
function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}
