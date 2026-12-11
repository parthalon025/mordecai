#!/usr/bin/env node
// The programs the Mac installers call by bare name, as stand-ins for the Mac installer harness (tests/installer/mac-run.mjs).
// The harness puts one small wrapper per program first on the installer's PATH; each runs this file with the program's name:
//   osascript   answers every dialog from the phase's rules (dialogs.json), the way a person clicking would, and logs it; it
//               answers Download only when MORDECAI_DOWNLOAD_DIR names the sandbox's download folder (rules.json downloadDir)
//   pbcopy      records what reached the clipboard
//   open        records what it was asked to open, opens nothing
//   launchctl   records what it was asked to register, registers and removes nothing; a "print" of the weekly check's job
//               answers "not loaded", as a Mac with no such job does
//   curl        answers the one address a phase names (routes in rules.json) from a file of the working tree, or as that route's mode says
//               (CURL_MODES: unreachable, a 200 block page, a partial download), and refuses every other address: nothing here reaches the network.
//               Network proxy-only (rules.json curlMode, CURL_NETWORKS, #383): a network that only works through the Mac's proxy, so a
//               routed call fails the way curl does when it can't connect (exit 7, curl's "Failed to connect" line) unless it carries -x
//               equal to the settings fixture's proxy (rules.json curlProxy), or https_proxy equal to it. Each call records the -x it
//               carried (proxy) and its https_proxy, each without a user name or password (#381)
//   xcode-select  records each call (xcode-select.jsonl); `--install` answers as the phase's xcodeSelect mode says (rules.json), and
//               nothing is ever installed (spec #361)
//   uname, sysctl  answer the chip reads (`uname -m`, `sysctl -n hw.optional.arm64`) as the phase's chip says (arm64, x64, unknown)
//               and leave every other call to the Mac's own program (spec #361)
//   sudo        records each call (sudo.jsonl) and fails: setup never uses an administrator, so a run that calls it is red
// Everything is recorded in the harness folder (MAC_HARNESS_DIR): dialogs.jsonl, clipboard.jsonl, opens.jsonl,
// launchctl.jsonl, curl.jsonl, xcode-select.jsonl, sudo.jsonl, and problems.jsonl for what the harness must turn red (a dialog no rule answers, a click the
// plan may not make, a request nothing serves). rules.json holds the phase's rules: { dialogs: [...], curl: { url: file | { mode, file } }, downloadDir }.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

// Buttons the harness never presses: they open a browser, send a Manager to a download page, or register the weekly check. (The Node.js
// question's page choice is a list item answered with OK, so this list never blocks it; today's dialog keeps its one Open download page
// button where the chip or the pin can't be read, and every scenario answers that one Cancel.)
export const NEVER_CLICK = ["Open Mordecai", "Open download page", "Check weekly"];

/**
 * What an `osascript -e ... -e ... arg ...` call asks: the dialog's kind, its text, its buttons, its choices.
 * The installers pass the dialog's words as arguments after the script lines, never inside the script (install-mac.sh, uninstall-mac.sh).
 */
export function parseOsascript(args) {
  const lines = [];
  let i = 0;
  while (i < args.length && args[i] === "-e") {
    lines.push(args[i + 1] ?? "");
    i += 2;
  }
  const argv = args.slice(i);
  const script = lines.join("\n");
  const word = (token) => {
    const quoted = token.trim().match(/^"(.*)"$/);
    if (quoted) return quoted[1];
    const item = token.trim().match(/^item (\d+) of argv$/);
    return item ? (argv[Number(item[1]) - 1] ?? "") : token.trim();
  };
  if (/choose from list/.test(script)) {
    return { kind: "choose", text: argv[0] ?? "", title: "Mordecai setup", buttons: ["Cancel", "OK"], items: argv.slice(1), script };
  }
  const buttonList = script.match(/buttons \{([^}]*)\}/);
  const buttons = buttonList ? buttonList[1].split(",").map(word) : ["OK"];
  const title = script.match(/with title \(item (\d+) of argv\)/);
  return {
    kind: /default answer/.test(script) ? "ask" : "dialog",
    text: argv[0] ?? "",
    title: title ? (argv[Number(title[1]) - 1] ?? "") : "",
    buttons,
    items: [],
    script,
  };
}

const flat = (text) => text.replace(/\s*\n\s*/g, " | ").trim();

const samePlace = (a, b) => {
  const where = (p) => {
    try {
      return fs.realpathSync(p);
    } catch {
      return path.resolve(p);
    }
  };
  return where(a) === where(b);
};

/**
 * Why the plan may not click Download now, or null: setup downloads for real unless MORDECAI_DOWNLOAD_DIR (`leverDir`, the installer's
 * environment) names the sandbox's download folder (`sandboxDir`), as the Windows harness's Get-ClickRisk holds.
 */
export function downloadClickRisk({ leverDir, sandboxDir } = {}) {
  return leverDir && sandboxDir && samePlace(leverDir, sandboxDir) ? null : "the plan may not click 'Download': MORDECAI_DOWNLOAD_DIR isn't the sandbox's folder, so setup would download for real";
}

/** Setup never asks for an administrator: why a dialog tool's script that says "with administrator privileges" is refused, or null. */
export function adminPrivilegesProblem(script) {
  return /with administrator privileges/i.test(script ?? "") ? "the dialog tool's script asks for an administrator ('with administrator privileges'), which setup never uses" : null;
}

/**
 * The answer to one dialog, from the phase's rules: the first rule whose `match` fits the text.
 * Returns { exit, stdout, stderr, record, problem }. A dialog no rule answers is a problem, and is answered Cancel
 * (OK on a dialog that has only OK), as the Windows harness does. `guard` ({ leverDir, sandboxDir }) is what downloadClickRisk weighs.
 */
export function answerDialog(rules, dialog, guard = {}) {
  const rule = rules.find((r) => new RegExp(r.match).test(dialog.text));
  const canceled = { exit: 1, stdout: "", stderr: "execution error: User canceled. (-128)\n" };
  const record = { kind: dialog.kind, title: dialog.title, text: dialog.text, buttons: dialog.buttons };
  const admin = adminPrivilegesProblem(dialog.script);
  if (admin) return { ...canceled, record: { ...record, rule: rule?.match ?? null, click: "Cancel" }, problem: `${admin} (in: ${flat(dialog.text)})` };
  if (!rule) {
    const cancelable = dialog.buttons.includes("Cancel");
    return { ...(cancelable ? canceled : { exit: 0, stdout: "", stderr: "" }), record: { ...record, rule: null, click: cancelable ? "Cancel" : dialog.buttons[0] }, problem: `unexpected dialog: ${flat(dialog.text)}` };
  }
  const click = rule.click;
  // chooseMatch (#351): the first item whose text the regex matches (an app's label carries the day it was last published).
  const choice = rule.chooseMatch ? (dialog.items ?? []).find((item) => new RegExp(rule.chooseMatch).test(item)) : rule.choose;
  if (rule.chooseMatch && choice === undefined) return { ...canceled, record: { ...record, rule: rule.match, click }, problem: `no choice matching /${rule.chooseMatch}/ in: ${flat(dialog.text)}` };
  const seen = { ...record, rule: rule.match, click, ...("fill" in rule ? { fill: rule.fill } : {}), ...(choice ? { choose: choice } : {}), ...(rule.symptom ? { symptom: true } : {}), ...(rule.done ? { done: true } : {}) };
  if (NEVER_CLICK.includes(click)) return { ...canceled, record: seen, problem: `the plan may not click '${click}' (in: ${flat(dialog.text)})` };
  // The Download button, or a Download choice in a list (the Node.js question), downloads for real unless the levers feed it.
  const risk = click === "Download" || /^Download\b/.test(choice ?? "") ? downloadClickRisk(guard) : null;
  if (risk) return { ...canceled, record: seen, problem: `${risk} (in: ${flat(dialog.text)})` };
  if ("fill" in rule && dialog.kind !== "ask") return { ...canceled, record: seen, problem: `no text box to fill in: ${flat(dialog.text)}` };
  if (rule.choose && !dialog.items.includes(rule.choose)) return { ...canceled, record: seen, problem: `no choice '${rule.choose}' in: ${flat(dialog.text)}` };
  if (!dialog.buttons.includes(click)) return { ...canceled, record: seen, problem: `no '${click}' button in: ${flat(dialog.text)} (it has ${dialog.buttons.join(", ")})` };
  if (click === "Cancel") return { ...canceled, record: seen, problem: null };
  // The real osascript prints what the script returns: the typed text, or the chosen item.
  const stdout = dialog.kind === "ask" ? `${rule.fill ?? ""}\n` : dialog.kind === "choose" ? `${choice ?? dialog.items[0] ?? ""}\n` : "";
  return { exit: 0, stdout, stderr: "", record: seen, problem: null };
}

/**
 * The ways a routed address answers (#315). A route's value is a file (serve, as always) or { mode, file }: serve the file; unreachable
 * (curl's own line for a host that doesn't resolve, exit 6); block-page (HTTP 200 with an HTML page, as a company filter answers, exit
 * 0); partial (the first 200 bytes of the file, then exit 18, a download that dropped part-way).
 */
export const CURL_MODES = ["serve", "unreachable", "block-page", "partial"];
export const BLOCK_PAGE = "<html><head><title>Access blocked</title></head><body><h1>Access blocked</h1><p>This site is blocked by your company's web filter.</p></body></html>\n";
export const PARTIAL_BYTES = 200;

/**
 * The curl stand-in's answer to one call: { url, out, proxy, serve: file | null, mode: one of CURL_MODES | "unknown" | null }. Only a
 * request a route names is answered; mode null is an address no route names, which stays a problem. The address after -x or --proxy
 * (proxy) is the proxy's, not the request's.
 */
export function routeCurl(args, routes) {
  const at = args.findIndex((a) => a === "-x" || a === "--proxy");
  const proxy = at >= 0 ? (args[at + 1] ?? "") : (args.find((a) => a.startsWith("--proxy="))?.slice("--proxy=".length) ?? "");
  const url = args.find((a, i) => /^https?:\/\//.test(a) && !(at >= 0 && i === at + 1)) ?? "";
  const out = args.includes("-o") ? args[args.indexOf("-o") + 1] : null;
  if (!Object.prototype.hasOwnProperty.call(routes, url)) return { url, out, proxy, serve: null, mode: null };
  const route = routes[url];
  if (typeof route === "string") return { url, out, proxy, serve: route, mode: "serve" };
  const mode = CURL_MODES.includes(route?.mode) ? route.mode : "unknown";
  return { url, out, proxy, serve: route?.file ?? null, mode };
}

/** A proxy address with any user name and password written <credentials> (#381): no harness log ever holds one. */
export const withoutCredentials = (value) => String(value ?? "").replace(/^([a-z][a-z0-9+.-]*:\/\/)?[^@/]*@/i, "$1<credentials>@");

/** A curl call's arguments as the stand-in records them: the address after -x or --proxy, or in --proxy=, without credentials. */
export const curlArgsLogged = (args) =>
  args.map((a, i) => (args[i - 1] === "-x" || args[i - 1] === "--proxy" ? withoutCredentials(a) : a.startsWith("--proxy=") ? `--proxy=${withoutCredentials(a.slice(8))}` : a));

/** The networks the curl stand-in stands for (rules.json curlMode, #383): open (the default) lets every call through; proxy-only only a call through the proxy. */
export const CURL_NETWORKS = ["open", "proxy-only"];
/** curl's own line when it can't connect, as the stand-in prints it for a proxy-only call that went direct (exit 7). */
export const CURL_CONNECT_LINE = "curl: (7) Failed to connect to raw.githubusercontent.com port 443 after 0 ms: Couldn't connect to server";

/**
 * Whether a curl call gets through on network `network` (CURL_NETWORKS): proxy-only lets a call through only when it carries -x equal
 * to `want` (the settings fixture's proxy), or `httpsProxy` (the call's https_proxy) equal to it; never with no proxy to compare. An
 * open network lets every call through.
 */
export function curlGetsThrough(network, { proxy = "", httpsProxy = "", want = "" } = {}) {
  if (network !== "proxy-only") return true;
  return Boolean(want) && (proxy === want || httpsProxy === want);
}

// ---- xcode-select: Apple's request to install the command line tools (spec #361) ----

/** What `xcode-select --install` does, by the name a phase's xcodeSelect gives it (the names package 12's Mac ticket, #314, reuses). */
export const XCODE_SELECT_MODES = ["opens-window", "refuses", "refuses-home"];
export const XCODE_SELECT_DEFAULT = "opens-window";

/**
 * Apple's answer to one `xcode-select` call in a mode: { exit, stdout, stderr }. `--install` is the only call answered: opens-window is
 * Apple's "install requested" note and exit 0 (its window would open); refuses is Apple's already-installed refusal, exit 1; refuses-home
 * is a refusal whose line holds the home folder (`home`, the sandbox's), as Apple's does when Xcode lives under the Manager's Applications
 * folder. Another call is refused with exit 2, naming itself, so a call nobody planned for is seen.
 */
export function xcodeSelectAnswer(mode, args, home) {
  if (!XCODE_SELECT_MODES.includes(mode)) throw new Error(`xcode-select stand-in: no mode '${mode}' (${XCODE_SELECT_MODES.join(", ")})`);
  if (args.length !== 1 || args[0] !== "--install") return { exit: 2, stdout: "", stderr: `xcode-select stand-in: only --install is answered, not 'xcode-select ${args.join(" ")}'\n` };
  switch (mode) {
    case "opens-window":
      return { exit: 0, stdout: "", stderr: "xcode-select: note: install requested for command line developer tools\n" };
    case "refuses":
      return { exit: 1, stdout: "", stderr: 'xcode-select: error: command line tools are already installed, use "Software Update" to install updates\n' };
    default:
      return { exit: 1, stdout: "", stderr: `xcode-select: error: invalid developer directory '${home}/Applications/Xcode.app/Contents/Developer' (stand-in)\n` };
  }
}

// ---- uname and sysctl: the chip reads (spec #361) ----

/** The chips a phase's `chip` may name. */
export const CHIPS = ["arm64", "x64", "unknown"];

/**
 * What the Mac's chip reads answer for a phase's chip, or null for any other call (left to the Mac's own program). `sysctl -n
 * hw.optional.arm64` prints 1 only for arm64 (0 for x64; for unknown it fails and prints nothing); `uname -m` prints x86_64 only for
 * x64 (arm64 for arm64; a name no one matches for unknown). The installer calls both by bare name, so these answer in their place.
 */
export function chipAnswer(chip, tool, args) {
  if (!CHIPS.includes(chip)) throw new Error(`chip stand-in: no chip '${chip}' (${CHIPS.join(", ")})`);
  const call = args.join(" ");
  if (tool === "sysctl" && call === "-n hw.optional.arm64") {
    if (chip === "unknown") return { exit: 1, stdout: "", stderr: "sysctl: unknown oid 'hw.optional.arm64' (stand-in)\n" };
    return { exit: 0, stdout: chip === "arm64" ? "1\n" : "0\n", stderr: "" };
  }
  if (tool === "uname" && call === "-m") return { exit: 0, stdout: `${{ arm64: "arm64", x64: "x86_64", unknown: "unknown" }[chip]}\n`, stderr: "" };
  return null;
}

/** The programs the chip stand-ins hand every other call to. */
const MAC_OWN = { uname: "/usr/bin/uname", sysctl: "/usr/sbin/sysctl" };

/** What the sudo stand-in does: fails, as a Mac does when no password can be given, and runs nothing. */
export const SUDO_ANSWER = { exit: 1, stdout: "", stderr: "sudo: a terminal is required to read the password (stand-in: setup never uses an administrator)\n" };

function main() {
  const [tool, ...args] = process.argv.slice(2);
  const dir = process.env.MAC_HARNESS_DIR;
  if (!dir) {
    process.stderr.write(`mordecai mac stand-in ${tool}: MAC_HARNESS_DIR is not set (this program runs only inside tests/installer/mac-run.mjs)\n`);
    process.exit(2);
  }
  const at = () => new Date().toISOString();
  const append = (name, obj) => fs.appendFileSync(path.join(dir, name), `${JSON.stringify({ at: at(), ...obj })}\n`);
  const rules = (() => {
    try {
      return JSON.parse(fs.readFileSync(path.join(dir, "rules.json"), "utf8"));
    } catch {
      return { dialogs: [], curl: {} };
    }
  })();

  switch (tool) {
    case "osascript": {
      const dialog = parseOsascript(args);
      const answer = answerDialog(rules.dialogs ?? [], dialog, { leverDir: process.env.MORDECAI_DOWNLOAD_DIR, sandboxDir: rules.downloadDir });
      append("dialogs.jsonl", answer.record);
      if (answer.problem) append("problems.jsonl", { kind: "dialog", text: answer.problem });
      process.stdout.write(answer.stdout);
      process.stderr.write(answer.stderr);
      process.exit(answer.exit);
      break;
    }
    case "pbcopy": {
      append("clipboard.jsonl", { text: fs.readFileSync(0, "utf8") });
      process.exit(0);
      break;
    }
    case "open":
    case "launchctl": {
      append(`${tool === "open" ? "opens" : "launchctl"}.jsonl`, { argv: args });
      if (tool === "launchctl" && args[0] === "print") {
        process.stderr.write(`Could not find service "${args[1] ?? ""}" in domain for user gui (stand-in)\n`);
        process.exit(113);
      }
      process.exit(0);
      break;
    }
    case "curl": {
      const { url, out, proxy, serve, mode } = routeCurl(args, rules.curl ?? {});
      const httpsProxy = process.env.https_proxy ?? "";
      const through = curlGetsThrough(rules.curlMode, { proxy, httpsProxy, want: rules.curlProxy ?? "" });
      append("curl.jsonl", { argv: curlArgsLogged(args), url, proxy: withoutCredentials(proxy), httpsProxy: withoutCredentials(httpsProxy), served: mode === "serve" && through, mode });
      if (mode === null) {
        append("problems.jsonl", { kind: "curl", text: `curl asked for ${url || args.join(" ")}, which nothing here serves (the run must not reach the network)` });
        process.stderr.write(`curl: (22) The requested URL returned error: 404 (stand-in refused ${url})\n`);
        process.exit(22);
      }
      // A network that only works through the Mac's proxy (#383): a routed call that went direct fails as curl does when it can't connect.
      if (!through) {
        process.stderr.write(`${CURL_CONNECT_LINE}\n`);
        process.exit(7);
      }
      // A modeled answer (#315) is a Manager's network misbehaving, not the harness's problem: recorded above, never in problems.jsonl.
      const send = (body) => (out ? fs.writeFileSync(out, body) : process.stdout.write(body));
      if (mode === "unknown") {
        append("problems.jsonl", { kind: "curl", text: `the route for ${url} names a mode this stand-in doesn't know (${CURL_MODES.join(", ")})` });
        process.exit(2);
      }
      if (mode === "unreachable") {
        process.stderr.write(`curl: (6) Could not resolve host: ${new URL(url).hostname}\n`);
        process.exit(6);
      }
      if (mode === "block-page") {
        send(BLOCK_PAGE);
        process.exit(0);
      }
      const body = fs.readFileSync(serve);
      if (mode === "partial") {
        send(body.subarray(0, PARTIAL_BYTES));
        process.stderr.write("curl: (18) transfer closed with outstanding read data remaining\n");
        process.exit(18);
      }
      send(body);
      process.exit(0);
      break;
    }
    case "xcode-select": {
      const answer = xcodeSelectAnswer(rules.xcodeSelect ?? XCODE_SELECT_DEFAULT, args, process.env.HOME ?? "/Users/stand-in");
      append("xcode-select.jsonl", { argv: args, mode: rules.xcodeSelect ?? XCODE_SELECT_DEFAULT, exit: answer.exit });
      if (answer.exit === 2) append("problems.jsonl", { kind: "xcode-select", text: answer.stderr.trim() });
      process.stdout.write(answer.stdout);
      process.stderr.write(answer.stderr);
      process.exit(answer.exit);
      break;
    }
    case "uname":
    case "sysctl": {
      const answer = chipAnswer(rules.chip ?? "unknown", tool, args);
      if (!answer) process.exit(spawnSync(MAC_OWN[tool], args, { stdio: "inherit" }).status ?? 1);
      append("chip.jsonl", { tool, argv: args, chip: rules.chip });
      process.stdout.write(answer.stdout);
      process.stderr.write(answer.stderr);
      process.exit(answer.exit);
      break;
    }
    case "sudo": {
      append("sudo.jsonl", { argv: args });
      process.stderr.write(SUDO_ANSWER.stderr);
      process.exit(SUDO_ANSWER.exit);
      break;
    }
    default:
      process.stderr.write(`mordecai mac stand-in: no program named '${tool}'\n`);
      process.exit(2);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
