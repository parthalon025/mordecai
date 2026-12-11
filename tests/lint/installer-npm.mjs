// The installer lint's proof of what npm reported and what each stop says about it (spec #329, ticket #331), run by
// tests/lint/installer.mjs in the gate. The setup Module (scripts/install/setup-check.mjs) reads npm's error text or debug log for the
// cause (npmLogSaid, npmCause), cleans the one line a stop shows after "npm said:" (cleanNpmText), and makes the stop's paragraphs for a
// route (npmStop, joined by npmStopText). All of it is pure, so every code, every cause and every sentence is held here, character for
// character, on the samples in tests/installer/npm-samples.mjs (one data module for the gate and the harness's stand-in npm).
// Spec #385 (ticket #386) adds the skip decision on the same samples: whether setup may skip its own check of the app when the app's
// install fails (appSkip), the lock check (lockFromRelease, also held to the repository's own package-lock.json), the report line
// (buildReport) and the publish-after-skip stop (publishAfterSkip), with their commands run as processes.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  APP_SKIP_STOPS,
  appSkip,
  buildReport,
  cleanNpmText,
  ERROR_LINE_MAX,
  lockFromRelease,
  NPM_CAUSES,
  NPM_CERTIFICATE_WORDS,
  NPM_ERRORS,
  NPM_MAC_PHRASES,
  NPM_PHRASES,
  NPM_STOP_ROUTES,
  npmBlocked,
  npmCause,
  npmLogSaid,
  npmStop,
  npmStopText,
  publishAfterSkip,
  ROUTE_TRASH,
  ROUTE_WORDS,
  SKIP_PHRASES,
} from "../../scripts/install/setup-check.mjs";
import { NPM_SAMPLES, npmDebugLogText, npmErrorText } from "../installer/npm-samples.mjs";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CHECK = path.join(APP, "scripts/install/setup-check.mjs");
const COMPANY = () => "https://npm.fabrikam.example/feed/";
const PUBLIC = () => "https://registry.npmjs.org/";
const SPEC = "@microsoft/cmr-cli@1.1.0";
// The computer's proxy as the stops read it, fixed: no proxy and no script, whatever computer the gate runs on.
const NO_PROXY = { kind: "none", address: "", leaveOut: [] };
const TOOL = `Microsoft's setup tool (${SPEC})`;
const APP_PARTS = "the parts the app is built from";

// Each sample's cause, and the line a stop shows ("" when npm said nothing a person can use).
const CAUSES = {
  SELF_SIGNED_CERT_IN_CHAIN: ["certificate", "self-signed certificate in certificate chain (SELF_SIGNED_CERT_IN_CHAIN)"],
  UNABLE_TO_GET_ISSUER_CERT: ["certificate", "unable to get issuer certificate (UNABLE_TO_GET_ISSUER_CERT)"],
  ECONNRESET: ["network", "read ECONNRESET (ECONNRESET)"],
  ECONNREFUSED: ["network", "connect ECONNREFUSED <address> (ECONNREFUSED)"],
  ETIMEDOUT: ["network", "connect ETIMEDOUT <address> (ETIMEDOUT)"],
  ENOTFOUND: ["network", "getaddrinfo ENOTFOUND <address> (ENOTFOUND)"],
  FETCH_ERROR: ["network", "FETCH_ERROR"],
  EPERM_CONNECT: ["network", "connect EPERM <address> (EPERM)"],
  E407: ["proxy-refused", "E407"],
  E401: ["sign-in", "Unable to authenticate, your authentication token seems to be invalid. (E401)"],
  E401_NO_TOKEN: ["sign-in", "Incorrect or missing password. (E401)"],
  E403: ["refused", "E403"],
  E404: ["held-back", "E404"],
  ETARGET: ["held-back", "ETARGET"],
  EBUSY: ["files", "EBUSY: resource busy or locked, rename '<path>' -> '<path>' (EBUSY)"],
  EPERM: ["files", "EPERM: operation not permitted, rename '<path>' -> '<path>' (EPERM)"],
  EACCES: ["files", "EACCES: permission denied, mkdir '<path>' (EACCES)"],
  ENOTEMPTY: ["files", "ENOTEMPTY: directory not empty, rmdir '<path>' (ENOTEMPTY)"],
  ENOSPC: ["disk", "ENOSPC: no space left on device, write (ENOSPC)"],
  E429: ["source-error", "E429"],
  E503: ["source-error", "E503"],
  EINTEGRITY: ["integrity", "sha512-AAAA integrity checksum failed when using sha512: wanted sha512-AAAA but got sha512-BBBB. (EINTEGRITY)"],
  EJSONPARSE: ["unknown", "JSON.parse Invalid package.json: JSONParseError: Unexpected end of JSON input while parsing empty string (EJSONPARSE)"],
  CERT_HAS_EXPIRED: ["unknown", "certificate has expired (CERT_HAS_EXPIRED)"],
  ERR_TLS_CERT_ALTNAME_INVALID: ["unknown", "Hostname/IP does not match certificate's altnames (ERR_TLS_CERT_ALTNAME_INVALID)"],
  ESBUILD_UNKNOWN: ["blocked", "spawnSync <path> UNKNOWN"],
  ESBUILD_EPERM: ["blocked", "spawnSync <path> EPERM (EPERM)"],
  ESBUILD_APPLOCKER: ["blocked", "This program is blocked by group policy. For more information, contact your system administrator."],
  none: ["unknown", ""],
};

// ---- The skip in the installers (spec #385, tickets #387 for Windows, #388 for the Mac) ----
// Each installer's own forms of the calls the rules read: the skip decision, its app-parts stop (fix 9's), the step after the build, the
// npm calls, the deploy and the report call; the Mac's also the read of the deploy's line (error-line), which must come between the
// deploy and the report call, before the report call's own error stream takes its place in ms-error.txt. `plants` are the installer's
// own lines the rules are shown red with.
export const SKIP_INSTALLERS = [
  {
    rel: "scripts/install/install-windows.ps1",
    appInstall: /^\s*Invoke-Npm app install\b/,
    decision: /Read-SetupCheck app-skip ps\b/,
    appStop: /Stop-Setup \$NpmStop\b/,
    saving: /Write-Step 'Saving your copy'/,
    npm: /(^|[\s(;])(& npm\b|Invoke-Npm\b)/,
    build: /^\s*& npm run build\s*$/,
    deploy: /^\s*Invoke-Ms app deploy\s*$/,
    report: /\bbuild-status\b/,
    reportCall: /^\s*Invoke-Ms app build-status --show-log --non-interactive\s*$/,
    plants: {
      noDecision: "$skipWords = ''",
      stopFirst: "if ($LASTEXITCODE -ne 0) { Stop-Setup $NpmStop }",
      npmCall: "  & npm install --no-fund",
      registry: "  $env:npm_config_registry = 'https://npm.fabrikam.example/'",
      reportFirst: "Invoke-Ms app build-status --show-log --non-interactive",
      comment: "#",
    },
  },
  {
    rel: "scripts/install/install-windows.mjs",
    appInstall: /\bnpmCall\("app"/,
    decision: /\bappSkip\(\{/,
    appStop: /stopSetup\(appStop\)/,
    saving: /step\("Saving your copy"\)/,
    npm: /\b(npm|npmCall)\(/,
    build: /\bnpm\(\["run", "build"\]\)/,
    deploy: /\bms\("app", "deploy"\)/,
    report: /\bbuild-status\b/,
    reportCall: /\bms\("app", "build-status", "--show-log", "--non-interactive"\)/,
    plants: {
      noDecision: "const answer = { act: 'skip', words: [] };",
      stopFirst: "if (appStop) stopSetup(appStop);",
      npmCall: 'npm(["install", "--no-fund"]);',
      registry: "env.npm_config_registry = 'https://npm.fabrikam.example/';",
      reportFirst: 'ms("app", "build-status", "--show-log", "--non-interactive");',
      comment: "//",
    },
  },
  {
    rel: "scripts/install/install-mac.sh",
    appInstall: /\bnpm_call app install\b/,
    decision: /\bnode "\$SETUP_CHECK" app-skip mac\b/,
    appStop: /\bstop "\$NPM_STOP"/,
    saving: /^step "Saving your copy"\s*$/,
    npm: /(^|[\s;(|&!])(npm|npm_call)\s/,
    build: /^\s*npm run build\b/,
    deploy: /\bms_with_retry app deploy\b/,
    report: /\bbuild-status\b/,
    reportCall: /\bms_with_retry app build-status --show-log --non-interactive\b/,
    deploySaid: /^\s*DEPLOY_SAID="\$\(node "\$SETUP_CHECK" error-line\b.*"\$MS_ERRORS"/,
    plants: {
      noDecision: 'SKIP_WORDS=""',
      stopFirst: 'stop "$NPM_STOP"',
      npmCall: "  npm install --no-fund",
      registry: "  export npm_config_registry=https://npm.fabrikam.example/",
      reportFirst: "ms_with_retry app build-status --show-log --non-interactive",
      comment: "#",
    },
  },
];
// What names a package source: npm's own address, a --registry flag or npm's registry setting.
const NAMES_REGISTRY = /registry\.npmjs\.org|--registry\b|npm_config_registry|config", "set"|config set\b/i;
// The sentences only the Module holds (setup-check.mjs appSkip, buildReport, publishAfterSkip): a phrase of each.
export const SKIP_SENTENCES = [
  SKIP_PHRASES.skip,
  SKIP_PHRASES.lock,
  SKIP_PHRASES.publish,
  "Microsoft builds the app itself",
  "Setup is asking Microsoft for its report",
  "had no report on a build of this version",
  "was the first build of this version",
];

/**
 * The installer lint's rules for the skip (#387), for one Windows installer's text: it asks for the skip decision exactly once and its
 * app-parts stop comes after that call; between the decision and "Saving your copy" no npm call but the one npm run build, and no
 * package source named; app build-status appears once, only with --show-log --non-interactive, after the deploy call; and none of the
 * skip's, lock stop's, report's or publish-after-skip sentences is in it. Comment lines are read too, but for the npm and source rules.
 */
export function skipInstallerProblems(installer, text) {
  const problems = [];
  const lines = text.split(/\r?\n/);
  const code = (line) => !/^\s*(#|\/\/|\*|\/\*)/.test(line);
  const at = (re) => lines.flatMap((line, i) => (code(line) && re.test(line) ? [i] : []));
  const decisions = at(installer.decision);
  if (decisions.length !== 1) problems.push(`${installer.rel}: asks for the skip decision ${decisions.length} times, not once (#387).`);
  const saving = at(installer.saving)[0];
  const install = at(installer.appInstall)[0];
  const stops = at(installer.appStop);
  if (decisions.length && install !== undefined) {
    const before = stops.filter((i) => i > install && i < decisions[0]).length;
    const after = stops.filter((i) => i > decisions[0] && (saving === undefined || i < saving)).length;
    if (before || after !== 1) problems.push(`${installer.rel}: its stop for the app's parts must come once, after the skip decision, and never between the app's install and it (#387).`);
  } else if (install === undefined) problems.push(`${installer.rel}: has no install of the app's parts (#387).`);
  if (decisions.length && saving !== undefined) {
    const between = lines.slice(decisions[0], saving).filter(code);
    const calls = between.filter((line) => installer.npm.test(line) && !installer.build.test(line));
    for (const line of calls) problems.push(`${installer.rel}: runs npm between the skip decision and "Saving your copy" (${line.trim()}): only the one npm run build may run there (#387).`);
    if (between.filter((line) => installer.build.test(line)).length !== 1) problems.push(`${installer.rel}: needs exactly one npm run build between the skip decision and "Saving your copy" (#387).`);
    for (const line of between.filter((l) => NAMES_REGISTRY.test(l))) problems.push(`${installer.rel}: names a package source between the skip decision and "Saving your copy" (${line.trim()}) (#387).`);
  } else if (saving === undefined) problems.push(`${installer.rel}: has no "Saving your copy" step (#387).`);
  const reports = at(installer.report);
  const calls = at(installer.reportCall);
  const deploy = at(installer.deploy)[0];
  if (reports.length !== 1 || calls.length !== 1) problems.push(`${installer.rel}: app build-status must appear once, only as the call with --show-log --non-interactive (it appears ${reports.length} times) (#387).`);
  else if (deploy === undefined || calls[0] < deploy) problems.push(`${installer.rel}: app build-status must come after the deploy call (#387).`);
  else if (installer.deploySaid && !at(installer.deploySaid).some((i) => i > deploy && i < calls[0])) problems.push(`${installer.rel}: reads no deploy's line (error-line) between the deploy call and app build-status, whose own error stream then replaces it (#388).`);
  for (const sentence of SKIP_SENTENCES) if (text.includes(sentence)) problems.push(`${installer.rel}: holds "${sentence}": the skip's words live only in setup-check.mjs (#387).`);
  return problems;
}

// A user folder, a home folder, an e-mail address or a tenant id: nothing a sample may hold. Tested on the lines joined by line breaks, so
// a Windows path's single backslashes show (a JSON text would double them).
const PERSONAL = /[A-Za-z]:\\Users\\|\/Users\/(?!harness\b)|\/home\/(?!harness\b)|@[\w-]+\.(com|org|net)\b|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/i;

/** The failures of the npm reader, the cleaning and the stops, and of their fixtures (`npmFailures.fixtures` counts them). */
export function npmFailures() {
  const failures = [];
  let fixtures = 0;
  const same = (what, got, want) => {
    fixtures += 1;
    if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`self-test: ${what}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
  };
  const ci = ["ci", "--prefix", "C:\\harness\\MordecaiSetup", "--no-fund", "--no-audit", "--ignore-scripts"];

  // The samples themselves: each is marked, and none holds a real person, tenant, e-mail address or host.
  for (const [name, sample] of Object.entries(NPM_SAMPLES)) {
    same(`sample ${name} is marked observed or mapper`, ["observed", "mapper"].includes(sample.mark), true);
    const text = sample.lines().join("\n");
    same(`sample ${name} holds no personal path, address or tenant`, PERSONAL.test(text), false);
    for (const host of text.match(/https?:\/\/[^/\s"'\\]+/g) ?? []) same(`sample ${name} names only made-up hosts (${host})`, /\.invalid$|\/\/(127\.0\.0\.1|10\.255\.255\.1)(:\d+)?$/.test(host), true);
  }

  // The personal-text check shown red on planted lines: a Windows user folder, a Mac user folder, a Linux home folder, an e-mail address
  // and a tenant id are each flagged.
  for (const [what, line] of [
    ["a Windows user folder", "rename C:\\Users\\ana\\app\\x"],
    ["a Mac user folder", "rename /Users/ana/x"],
    ["a Linux home folder", "rename /home/ana/x"],
    ["an e-mail address", "user ana@fabrikam.com refused"],
    ["a tenant id", "tenant 0b1c2d3e-1111-2222-3333-444455556666"],
  ]) same(`the personal-text check flags ${what}`, PERSONAL.test(["code EFOO", line].join("\n")), true);

  // Every sample's cause and line, from npm's error text and from its debug log: the two readers agree.
  for (const [name, [cause, line]] of Object.entries(CAUSES)) {
    const sample = NPM_SAMPLES[name];
    if (!sample) {
      failures.push(`self-test: no sample named ${name}`);
      continue;
    }
    const fromText = npmLogSaid(npmErrorText(sample));
    same(`npm's error text for ${name}: cause`, fromText.cause, cause);
    same(`npm's error text for ${name}: line`, fromText.line, line);
    const fromLog = npmLogSaid(npmDebugLogText(ci, sample));
    same(`npm 11 log for ${name}: cause`, fromLog.cause, cause);
  }
  same("the root-owned cache note gives cacheOwner", npmLogSaid(npmErrorText(NPM_SAMPLES.EACCES_CACHE)).cacheOwner, true);
  same("an ordinary EACCES gives no cacheOwner", npmLogSaid(npmErrorText(NPM_SAMPLES.EACCES)).cacheOwner, false);
  same("the blocked program's file name, never its path", npmLogSaid(npmErrorText(NPM_SAMPLES.ESBUILD_UNKNOWN)).program, "esbuild.exe");
  same("a blocked program beats npm's own code 1", npmLogSaid(npmErrorText(NPM_SAMPLES.ESBUILD_UNKNOWN)).code, "1");
  same("AppLocker's words name no program", npmLogSaid(npmErrorText(NPM_SAMPLES.ESBUILD_APPLOCKER)).program, "");
  same("a spawn of a file that is not a program (.json) is not blocked", npmBlocked(["Command failed: node x", "spawnSync C:\\harness\\app\\package.json UNKNOWN"]), null);
  same("npmCause: EACCES on a connect is network", npmCause("EACCES", "connect"), "network");
  same("npmCause: EPERM on a rename is files", npmCause("EPERM", "rename"), "files");
  same("npmCause: E5xx is source-error", [npmCause("E500"), npmCause("E502"), npmCause("E599")], ["source-error", "source-error", "source-error"]);
  same("npmCause: a code setup doesn't know", npmCause("EWHATEVER"), "unknown");
  same("NPM_CAUSES names a phrase for every cause the stop uses", Object.keys(NPM_CAUSES).every((cause) => typeof NPM_PHRASES[cause] === "string"), true);
  same("NPM_PHRASES has the unknown cause", typeof NPM_PHRASES.unknown, "string");

  // The line after "npm said:": addresses, ids, e-mail addresses, absolute paths and connect/getaddrinfo targets never show (#381's
  // cleaning, and the targets and bare addresses #331 adds). Colour codes and CRLF are dropped. A number alone is not shown.
  const ESC = String.fromCharCode(27);
  const cleaned = (text) => cleanNpmText(text);
  same("clean: connect target with a port", cleaned("connect ECONNREFUSED 127.0.0.1:1"), "connect ECONNREFUSED <address>");
  same("clean: connect target with a timeout address", cleaned("connect ETIMEDOUT 10.255.255.1:81"), "connect ETIMEDOUT <address>");
  same("clean: getaddrinfo target, a host name", cleaned("getaddrinfo ENOTFOUND npm.fabrikam.example"), "getaddrinfo ENOTFOUND <address>");
  same("clean: a bare IPv4 address", cleaned("proxy at 192.168.4.7 refused"), "proxy at <address> refused");
  same("clean: a bare IPv6 address", cleaned("reached [2001:db8::7a] first"), "reached <address> first");
  same("clean: a drive path", cleaned("rename 'C:\\harness\\app\\x' -> 'D:\\y'"), "rename '<path>' -> '<path>'");
  same("clean: a user folder", cleaned("rename 'C:\\Users\\ana\\x' -> 'C:\\Users\\ana\\y'"), "rename '<user folder>' -> '<user folder>'");
  same("clean: a network share path", cleaned("open \\\\server\\share\\folder\\file"), "open <path>");
  same("clean: a web address with a user and token", cleaned("failed https://ana:secret@npm.fabrikam.example/x?token=abc").includes("secret"), false);
  same("clean: an e-mail address", cleaned("user ana@fabrikam.example refused").includes("ana@"), false);
  same("clean: a tenant id", cleaned("tenant 0b1c2d3e-1111-2222-3333-444455556666 refused").includes("0b1c2d3e"), false);
  same("clean: a three-part version number is not an address", cleaned("needs node 20.19.0 or newer"), "needs node 20.19.0 or newer");
  const said = (text) => npmLogSaid(text).line;
  same("npm said: a CRLF text", said("npm error code ENOTFOUND\r\nnpm error syscall getaddrinfo\r\nnpm error errno ENOTFOUND\r\nnpm error request to https://x.invalid/y failed, reason: getaddrinfo ENOTFOUND x.invalid\r\n"), "getaddrinfo ENOTFOUND <address> (ENOTFOUND)");
  same("npm said: colour codes", said(`npm error code ECONNRESET\nnpm error ${ESC}[31mrequest to https://x.invalid/y failed, reason: read ECONNRESET${ESC}[39m`), "read ECONNRESET (ECONNRESET)");
  same("npm said: a number alone is not shown", said("npm error code 1"), "");
  same("npm said: a reason with an address falls back to the code", said("1 error code CERT_UNTRUSTED\n2 error request to x failed, reason: refused by https://proxy.example.invalid"), "CERT_UNTRUSTED");
  same("npm said: no lines at all", said(""), "");
  same("npm said: no more than the line cap", said(`npm error code EFOO\nnpm error ${"x".repeat(2 * ERROR_LINE_MAX)}`).length <= ERROR_LINE_MAX, true);

  // The stops: every cause and every sentence, by route.
  const stop = (route, kind, sample, ask = COMPANY, more = {}) =>
    npmStop(route, kind, { spec: SPEC, folder: route === "mac" ? "/Users/x/Mordecai" : "C:\\harness\\Mordecai", errors: npmErrorText(NPM_SAMPLES[sample]), ask, reading: NO_PROXY, ...more });
  const words = (route) => ROUTE_WORDS[route];
  const detail = (route) => `the lines starting with "npm error" in ${words(route)}`;
  const joined = (route, kind, sample, ask, more) => npmStopText(route, stop(route, kind, sample, ask, more));
  const FOLDER = "C:\\harness\\Mordecai";
  const lead = (what) => `Couldn't download ${what}.`;
  const said404 = "npm said: E404";

  // Today's sentences, byte for byte, with each route's join.
  const heldBack = (route, what, newest) => [
    `${lead(what)} Your organization's package source (npm.fabrikam.example) didn't have a part this version needs. Such sources often hold new versions back for about a week.`,
    `${newest}, or show your IT admin ${detail(route)}.`,
    said404,
  ];
  same("held-back, company source, PowerShell", joined("ps", "tool", "E404"), heldBack("ps", TOOL, "Download the newest Get-Mordecai.cmd and run it again").join("\r\n\r\n"));
  same("held-back, company source, Node.js route", joined("node", "tool", "E404"), `${heldBack("node", TOOL, "Download the newest Get-Mordecai.cmd and run it again").slice(0, 2).join("\n")}\n\n${said404}`);
  same("held-back, company source, Mac", joined("mac", "tool", "E404"), heldBack("mac", TOOL, "Run the Terminal line in INSTALL.md (The quickest way) again to get the newest Mordecai").join("\n\n"));
  same("held-back, the other code (ETARGET)", stop("ps", "tool", "ETARGET").slice(0, 2), heldBack("ps", TOOL, "Download the newest Get-Mordecai.cmd and run it again").slice(0, 2));
  const publicWords = (route, what) => `${lead(what)} Check your internet connection, or ask your IT admin whether a proxy is in the way. The lines starting with "npm error" in ${words(route)} say what went wrong.`;
  same("network, public source, PowerShell (today's words)", joined("ps", "app", "ECONNRESET", PUBLIC), `${publicWords("ps", APP_PARTS)}\r\n\r\nnpm said: read ECONNRESET (ECONNRESET)`);
  same("network, public source, Node.js route", joined("node", "app", "ECONNRESET", PUBLIC), `${publicWords("node", APP_PARTS)}\n\nnpm said: read ECONNRESET (ECONNRESET)`);
  same("network, company source names the source", stop("ps", "app", "ETIMEDOUT")[0], `${lead(APP_PARTS)} This computer couldn't reach your organization's package source (npm.fabrikam.example).`);
  same("E404 on the public source is not held back", stop("ps", "app", "E404", PUBLIC)[0].includes("week"), false);
  same("E404 on the public source: the unknown sentence", stop("ps", "app", "E404", PUBLIC)[0], `${lead(APP_PARTS)} ${NPM_PHRASES.unknown} on its own.`);

  // The new causes: each stop names its cause's phrase, whose move it is, and what npm said.
  const phrase = (cause) => NPM_PHRASES[cause];
  for (const [sample, cause, route, kind] of [
    ["E401", "sign-in", "ps", "tool"],
    ["E403", "refused", "ps", "tool"],
    ["EBUSY", "files", "ps", "app"],
    ["EBUSY", "files", "mac", "app"],
    ["ESBUILD_UNKNOWN", "blocked", "ps", "app"],
    ["ENOSPC", "disk", "node", "app"],
    ["E503", "source-error", "node", "tool"],
    ["EINTEGRITY", "integrity", "mac", "tool"],
    ["EJSONPARSE", "unknown", "ps", "app"],
    ["ETIMEDOUT", "network", "ps", "tool"],
  ]) {
    const paragraphs = stop(route, kind, sample);
    const text = paragraphs.join("\n");
    same(`${cause} stop (${sample}, ${route}) says its cause`, text.includes(route === "mac" && cause === "files" ? "this Mac wouldn't let npm change a file it needs" : phrase(cause)), true);
    same(`${cause} stop (${sample}, ${route}) ends with what npm said`, paragraphs.at(-1).startsWith("npm said: "), true);
    same(`${cause} stop (${sample}, ${route}) names no other window`, Object.entries(ROUTE_WORDS).filter(([other]) => other !== route).some(([, word]) => text.includes(word) && !ROUTE_WORDS[route].includes(word)), false);
    same(`${cause} stop (${sample}, ${route}) never says force or run setup again`, /force|run setup again|double-click/i.test(text), false);
    same(`${cause} stop (${sample}, ${route}) says "week" only when held back`, /week/.test(text), false);
  }
  same("sign-in, company source: the sentences", stop("ps", "tool", "E401"), [
    `${lead(TOOL)} Your organization's package source (npm.fabrikam.example) refused this computer's sign-in, so waiting won't help.`,
    `This is for your IT admin: ask them to refresh your npm sign-in for npm.fabrikam.example. They can read ${detail("ps")}.`,
    "npm said: Unable to authenticate, your authentication token seems to be invalid. (E401)",
  ]);
  same("refused, company source: the sentences", stop("ps", "tool", "E403"), [
    `${lead(TOOL)} Your organization's package source (npm.fabrikam.example) refused a part this version needs. Its rules may hold new versions back, or may not accept this computer's sign-in.`,
    "This is for your IT admin: show them the line below.",
    "npm said: E403",
  ]);
  same("sign-in on the public source: refused, a filter may be blocking", stop("ps", "app", "E401", PUBLIC)[1], "A filter or proxy on your network may be blocking it. Ask your IT admin whether this computer may reach registry.npmjs.org.");
  same("files, PowerShell: antivirus, the folder, the move", stop("ps", "app", "EBUSY", PUBLIC), [
    `Couldn't install ${APP_PARTS}: a program on this computer is ${phrase("files")}. Antivirus or other security software is the usual cause.`,
    `Wait a minute and close any program that has files in ${FOLDER} open. If it stops here again, ask your IT admin to let your antivirus skip that folder.`,
    "npm said: EBUSY: resource busy or locked, rename '<path>' -> '<path>' (EBUSY)",
  ]);
  same("files, Mac, the root-owned cache", stop("mac", "app", "EACCES_CACHE", PUBLIC).slice(0, 2), [
    `Couldn't install ${APP_PARTS}: npm's cache folder on this Mac belongs to another account, so npm can't change it.`,
    `This is for your IT admin: show them ${detail("mac")}; npm names the folder and the command that fixes it.`,
  ]);
  // The Mac's own files words (#333): the usual EACCES on a Mac is a folder this account doesn't own or npm's root-owned cache, never antivirus.
  same("files, Mac, an EACCES with no cache note: the Mac's words, a folder this account doesn't own", stop("mac", "app", "EACCES", PUBLIC).slice(0, 2), [
    `Couldn't install ${APP_PARTS}: ${NPM_MAC_PHRASES.files}. A folder your account doesn't own, or security software, is the usual cause.`,
    `Close any program that has files in /Users/x/Mordecai open. If it stops here again, show your IT admin ${detail("mac")}.`,
  ]);
  same("files, Mac: neither sentence says antivirus", ["EACCES", "EACCES_CACHE", "EBUSY"].some((sample) => /antivirus/i.test(stop("mac", "app", sample, PUBLIC).join("\n"))), false);
  same("files, Mac, the cache note: the cache words", stop("mac", "app", "EACCES_CACHE", PUBLIC)[0].includes(NPM_MAC_PHRASES["cache-owner"]), true);
  same("files, Mac: the cache note is read only on a Mac", stop("ps", "app", "EACCES_CACHE", PUBLIC)[0].includes(NPM_MAC_PHRASES["cache-owner"]), false);
  same("blocked, Mac: the Windows words of app control never match, the failure falls to its code", [
    stop("mac", "app", "ESBUILD_UNKNOWN", PUBLIC)[0],
    stop("mac", "app", "ESBUILD_APPLOCKER", PUBLIC)[0],
  ], [`${lead(APP_PARTS)} ${NPM_PHRASES.unknown} on its own.`, `${lead(APP_PARTS)} ${NPM_PHRASES.unknown} on its own.`]);
  same("blocked: the program's name, never a path, and whose move", stop("ps", "app", "ESBUILD_UNKNOWN", PUBLIC).slice(0, 2), [
    `Couldn't install ${APP_PARTS}. Your organization's app control, or its security software, ${phrase("blocked")} (esbuild.exe).`,
    `This is for your IT admin: ask them to allow programs to run from ${FOLDER}.`,
  ]);
  same("blocked without a program: no parentheses", stop("ps", "app", "ESBUILD_APPLOCKER", PUBLIC)[0], `Couldn't install ${APP_PARTS}. Your organization's app control, or its security software, ${phrase("blocked")}.`);
  same("ROUTE_TRASH is keyed as ROUTE_WORDS is (the two route tables stay in step)", Object.keys(ROUTE_TRASH), Object.keys(ROUTE_WORDS));
  // Whole stops, word for word from #329's "The words" (the cause fixtures above hold the phrase; these hold every sentence).
  for (const route of ["ps", "node"]) {
    same(`disk, ${route}: both sentences`, stop(route, "app", "ENOSPC", PUBLIC).slice(0, 2), [
      `Couldn't install ${APP_PARTS}: this computer's disk is full.`,
      "Free some space: emptying the Recycle Bin and clearing Downloads are the usual ways.",
    ]);
  }
  same("source-error, company source, PowerShell: both sentences", stop("ps", "tool", "E503").slice(0, 2), [
    `${lead(TOOL)} Your organization's package source (npm.fabrikam.example) answered with an error, which is usually temporary.`,
    `Wait a few minutes. If it stops here again, show your IT admin ${detail("ps")}.`,
  ]);
  same("source-error, public source, PowerShell: both sentences", stop("ps", "tool", "E503", PUBLIC).slice(0, 2), [
    `${lead(TOOL)} npm's package source (registry.npmjs.org) answered with an error, which is usually temporary.`,
    `Wait a few minutes. If it stops here again, show your IT admin ${detail("ps")}.`,
  ]);
  same("integrity, PowerShell: both sentences", stop("ps", "tool", "EINTEGRITY").slice(0, 2), [
    `Couldn't download ${TOOL}: a file arrived changed, so npm refused it.`,
    `Security software or a proxy that rewrites downloads, or a damaged copy in npm's cache, can cause this. If it stops here again, show your IT admin ${detail("ps")}.`,
  ]);
  same("network, company source, PowerShell: both sentences", stop("ps", "app", "ETIMEDOUT").slice(0, 2), [
    `${lead(APP_PARTS)} This computer couldn't reach your organization's package source (npm.fabrikam.example).`,
    `Check your internet connection or VPN, or ask your IT admin whether a proxy is in the way. The lines starting with "npm error" in ${words("ps")} say what went wrong.`,
  ]);
  for (const sample of ["E401", "E403"]) {
    same(`${sample} on the public source, PowerShell: both sentences`, stop("ps", "tool", sample, PUBLIC).slice(0, 2), [
      `${lead(TOOL)} npm's package source (registry.npmjs.org) ${NPM_PHRASES["public-refused"]}.`,
      "A filter or proxy on your network may be blocking it. Ask your IT admin whether this computer may reach registry.npmjs.org.",
    ]);
  }
  same("files, Node.js route: both sentences", stop("node", "app", "EBUSY", PUBLIC).slice(0, 2), [
    `Couldn't install ${APP_PARTS}: a program on this computer is ${phrase("files")}. Antivirus or other security software is the usual cause.`,
    `Wait a minute and close any program that has files in ${FOLDER} open. If it stops here again, ask your IT admin to let your antivirus skip that folder.`,
  ]);
  same("disk: the route's trash", [stop("ps", "app", "ENOSPC", PUBLIC)[1], stop("mac", "app", "ENOSPC", PUBLIC)[1]], [
    "Free some space: emptying the Recycle Bin and clearing Downloads are the usual ways.",
    "Free some space: emptying the Trash and clearing Downloads are the usual ways.",
  ]);
  same("source-error: temporary, wait", stop("node", "tool", "E503")[1], `Wait a few minutes. If it stops here again, show your IT admin ${detail("node")}.`);
    same("unknown: its own sentence, then IT", stop("ps", "app", "EJSONPARSE").slice(0, 2), [`${lead(APP_PARTS)} ${NPM_PHRASES.unknown} on its own.`, `Show your IT admin ${detail("ps")}.`]);
  same("certificate: the certificate stop, whatever the source", joined("node", "app", "SELF_SIGNED_CERT_IN_CHAIN", PUBLIC), `${lead(APP_PARTS)} ${NPM_CERTIFICATE_WORDS}\n\nnpm said: self-signed certificate in certificate chain (SELF_SIGNED_CERT_IN_CHAIN)`);
  same("no text kept: today's public words, no npm said", npmStop("ps", "app", { ask: PUBLIC, reading: NO_PROXY }), [publicWords("ps", APP_PARTS)]);
  same("a stop never holds a clean-away address", stop("ps", "app", "ECONNREFUSED", PUBLIC).join("\n").includes("127.0.0.1"), false);
  same("the stop-maker's app kind for any cause and registry (#385)", [NPM_STOP_ROUTES, typeof npmStop("ps", "app", { errors: npmErrorText(NPM_SAMPLES.E503), ask: PUBLIC })[0]], [["ps", "node", "mac"], "string"]);
  same("a proxy at the app's step: the proxy sentence, then what npm said", stop("ps", "app", "E407", PUBLIC).at(-1), "npm said: E407");

  // The join of each route: the dialog and the Mac's Terminal window break a paragraph with an empty line, the Node.js route's window
  // keeps the stop's own paragraphs on the next line and sets "npm said:" apart.
  // Each route's own join is what the shells print (the npm-stop command below runs it as a process).
  same("join: PowerShell", npmStopText("ps", ["a", "b", "npm said: c"]), "a\r\n\r\nb\r\n\r\nnpm said: c");
  same("join: Mac", npmStopText("mac", ["a", "b", "npm said: c"]), "a\n\nb\n\nnpm said: c");
  same("join: Node.js route", npmStopText("node", ["a", "b", "npm said: c"]), "a\nb\n\nnpm said: c");

  // The command: the kept text from the setup folder, joined as the route joins it (npmStopText); its empty folder gives today's words.
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-npm-reader-"));
  try {
    fs.writeFileSync(path.join(folder, NPM_ERRORS), npmErrorText(NPM_SAMPLES.E404));
    const run = (route) =>
      spawnSync(process.execPath, [CHECK, "npm-stop", route, "tool", folder, SPEC, FOLDER], { encoding: "utf8", env: { ...process.env, npm_config_registry: "https://npm.fabrikam.example/feed/" } });
    for (const route of ["ps", "mac", "node"]) {
      const result = run(route);
      same(`npm-stop ${route} as a process: the route's join`, [result.status, result.stdout], [0, `${npmStopText(route, stop(route, "tool", "E404"))}\n`]);
    }
    same("npm-stop ps as a process: the dialog's break, byte for byte", run("ps").stdout.includes("\r\n\r\nnpm said: E404\n"), true);
    same("npm-stop mac as a process: a blank line, byte for byte", run("mac").stdout.includes("\n\nnpm said: E404\n") && !run("mac").stdout.includes("\r"), true);
    fs.rmSync(path.join(folder, NPM_ERRORS));
    const empty = run("ps");
    same("npm-stop with nothing kept: today's company words", [empty.status, empty.stdout.includes("hold new versions back"), empty.stdout.includes("npm said")], [0, true, false]);
    const rerun = spawnSync(process.execPath, [CHECK, "npm-rerun-line"], { encoding: "utf8" });
    same("npm-rerun-line", [rerun.status, rerun.stdout], [0, "npm stopped. Setup is running it once more to read what it says.\n"]);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }

  // ---- The skip decision (spec #385, ticket #386): when the app's install still fails, may setup skip its own check of the app? ----
  const LOCK = fs.readFileSync(path.join(APP, "package-lock.json"), "utf8");
  // The release's lock with one download address taken out: what an earlier run under another npm setting could leave.
  const planted = (() => {
    const lock = JSON.parse(LOCK);
    const name = Object.keys(lock.packages).find((key) => key && lock.packages[key].resolved);
    delete lock.packages[name].resolved;
    return `${JSON.stringify(lock, null, 2)}\n`;
  })();
  const part = (name) => ({ version: "1.0.0", resolved: `https://registry.npmjs.org/${name}/-/${name}-1.0.0.tgz`, integrity: "sha512-AAAA" });
  const lockOf = (packages, version = 3) => JSON.stringify({ name: "x", lockfileVersion: version, packages: { "": { name: "x" }, ...packages } });
  const bundled = lockOf({ "node_modules/a": part("a"), "node_modules/a/node_modules/b": { version: "1.0.0", inBundle: true }, "node_modules/c": { resolved: "packages/c", link: true } });
  // The lint: the repository's own lock passes the check, so the check never refuses a release.
  if (!lockFromRelease(LOCK)) failures.push("package-lock.json: an entry has no download address on npm's public source or no sha512 checksum (lockFromRelease), so setup would refuse to publish the release after a skip");
  same("lock check: the repository's lock passes", lockFromRelease(LOCK), true);
  same("lock check: one download address removed is refused", lockFromRelease(planted), false);
  same("lock check: bundled and link entries need neither field", lockFromRelease(bundled), true);
  same("lock check: a lock of format 2 is refused", lockFromRelease(lockOf({ "node_modules/a": part("a") }, 2)), false);
  same("lock check: another package source's address is refused", lockFromRelease(lockOf({ "node_modules/a": { ...part("a"), resolved: "https://npm.fabrikam.example/a/-/a-1.0.0.tgz" } })), false);
  same("lock check: a sha1 checksum is refused", lockFromRelease(lockOf({ "node_modules/a": { ...part("a"), integrity: "sha1-AAAA" } })), false);
  same("lock check: text that isn't a lock is refused", [lockFromRelease(""), lockFromRelease("{"), lockFromRelease("null"), lockFromRelease(JSON.stringify({ lockfileVersion: 3 }))], [false, false, false, false]);

  const skip = (sample, { registry = "https://registry.npmjs.org/", lock = LOCK, window = "ps" } = {}) =>
    appSkip({ npmText: sample === "" ? "" : npmErrorText(NPM_SAMPLES[sample]), registry, lock, window });
  const SKIP_FIRST = "Setup couldn't download the parts the app is built from, so it skips its own check of the app and goes on. Microsoft builds the app itself when setup publishes it. You don't need to do anything.";
  same("the skip's stop list is the five causes the spec names", [...APP_SKIP_STOPS].sort(), ["certificate", "integrity", "proxy-refused", "refused", "sign-in"]);
  // On npm's public source: a dropped connection, a held file, app control, a public E404 and no text at all give the skip.
  for (const sample of ["ECONNRESET", "EBUSY", "ESBUILD_UNKNOWN", "E404", ""]) {
    for (const route of NPM_STOP_ROUTES) same(`skip: ${sample || "empty text"} on the public source (${route})`, skip(sample, { window: route }).act, "skip");
  }
  // A refused sign-in, a refusal, a proxy sign-in, a changed download and a certificate failure stop on any source, with fix 9's words.
  for (const sample of ["E401", "E401_NO_TOKEN", "E403", "E407", "EINTEGRITY", "SELF_SIGNED_CERT_IN_CHAIN", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY"]) {
    for (const route of NPM_STOP_ROUTES) same(`npm-stop: ${sample} on the public source (${route})`, skip(sample, { window: route }), { act: "npm-stop" });
  }
  // A made-up company host: every sample, and no text at all, gives fix 9's stop.
  for (const sample of [...Object.keys(NPM_SAMPLES), ""]) same(`npm-stop: ${sample || "empty text"} on a company source`, skip(sample, { registry: COMPANY() }), { act: "npm-stop" });
  // A registry setup can't read counts as npm's own, as in fix 9.
  for (const registry of ["", "null", "not an address"]) same(`skip: an unreadable registry (${JSON.stringify(registry)}) counts as the public one`, skip("ECONNRESET", { registry }).act, "skip");
  // The npm checks come first: a stop npm decides never reads the lock.
  same("npm-stop beats a changed lock", skip("E403", { lock: planted }), { act: "npm-stop" });
  same("a company source beats a changed lock", skip("ECONNRESET", { registry: COMPANY(), lock: planted }), { act: "npm-stop" });
  same("skip with a lock that has bundled entries", skip("ECONNRESET", { lock: bundled }).act, "skip");
  const lockWords = (route) => [
    "Setup couldn't download the parts the app is built from. It could publish without them, but the list of those parts in this folder (package-lock.json) was changed on this computer, so setup won't publish it.",
    `This is for your IT admin: show them the lines starting with "npm error" in ${ROUTE_WORDS[route]}.`,
  ];
  for (const route of NPM_STOP_ROUTES) {
    same(`lock-stop: one address removed (${route})`, skip("ECONNRESET", { lock: planted, window: route }), { act: "lock-stop", words: lockWords(route) });
    same(`lock-stop: no lock at all (${route})`, skip("EBUSY", { lock: "", window: route }), { act: "lock-stop", words: lockWords(route) });
  }

  // The skip's words: the first paragraph word for word, then what npm said (fix 9's reader's cleaned line) or the "npm error" sentence.
  same("skip words: the reset", skip("ECONNRESET").words, [SKIP_FIRST, "npm said: read ECONNRESET (ECONNRESET)"]);
  for (const sample of ["ECONNRESET", "EBUSY", "E404"]) same(`skip words: npm said is fix 9's cleaned line (${sample})`, skip(sample).words[1], `npm said: ${npmLogSaid(npmErrorText(NPM_SAMPLES[sample])).line}`);
  same("skip words: app control names the program on Windows", skip("ESBUILD_UNKNOWN", { window: "node" }).words[1], "npm said: spawnSync <path> UNKNOWN (esbuild.exe)");
  same("skip words: on the Mac no program is named", skip("ESBUILD_UNKNOWN", { window: "mac" }).words[1].includes("esbuild.exe"), false);
  for (const route of NPM_STOP_ROUTES) {
    same(`skip words: empty text points at the npm error lines (${route})`, skip("", { window: route }).words, [SKIP_FIRST, `The lines starting with "npm error" in ${ROUTE_WORDS[route]} say why the download failed.`]);
    for (const sample of ["ECONNRESET", "EBUSY", "ESBUILD_UNKNOWN", "E404", ""]) {
      const words = skip(sample, { window: route }).words;
      same(`skip words (${sample || "empty"}, ${route}): no paragraph starts with "Couldn't"`, words.some((w) => w.startsWith("Couldn't")), false);
      same(`skip words (${sample || "empty"}, ${route}): no week, internet, IT admin or again`, words.filter((w) => /week|internet|IT admin|again/.test(w)), []);
    }
  }
  same("the skip's phrase is in its first paragraph", SKIP_FIRST.includes(SKIP_PHRASES.skip), true);
  same("the lock stop's phrase is in its first paragraph", lockWords("ps")[0].includes(SKIP_PHRASES.lock), true);

  // The report line, only after a skip.
  same("buildReport after a skip", buildReport(true), "Publishing stopped. Setup is asking Microsoft for its report on the app's build.");
  same("buildReport after a check", buildReport(false), "");

  // The stop when publishing fails after a skip, for each route, reported and unreported, with and without Microsoft's line.
  const LINE = "Build failed: npm run build exited with code 1 (fake). Commit SHA: 0a1b2c3.";
  const reported = (window, said) => [
    `Publishing didn't finish. Setup skipped its own check of the app on this computer, so Microsoft's build while publishing was the first build of this version. Microsoft's report on that build is in ${window}, just above.`,
    `If the report says the build failed, please open an issue on Mordecai's GitHub page with the lines of the report that say why, and leave out any ids, web addresses and names: that one is for Mordecai's makers. If it says the build worked, show your IT admin ${said}: it says why publishing stopped.`,
  ];
  const unreported = (said) => [
    "Publishing didn't finish. Setup skipped its own check of the app on this computer, and Microsoft had no report on a build of this version to show.",
    `Show your IT admin ${said}: it says why publishing stopped.`,
  ];
  const AFTER = 'the line after "Microsoft said:"';
  for (const route of NPM_STOP_ROUTES) {
    const window = ROUTE_WORDS[route];
    same(`publish after a skip: reported, with a line (${route})`, publishAfterSkip({ reported: true, said: LINE, window: route }), [...reported(window, AFTER), `Microsoft said: ${LINE}`]);
    same(`publish after a skip: reported, no line (${route})`, publishAfterSkip({ reported: true, said: "", window: route }), reported(window, `the text in ${window}`));
    same(`publish after a skip: unreported, with a line (${route})`, publishAfterSkip({ reported: false, said: LINE, window: route }), [...unreported(AFTER), `Microsoft said: ${LINE}`]);
    same(`publish after a skip: unreported, no line (${route})`, publishAfterSkip({ reported: false, said: "  ", window: route }), unreported(`the text in ${window}`));
  }
  same("publish after a skip: the reported form says to leave out any ids", publishAfterSkip({ reported: true, said: "", window: "ps" }).join(" ").includes("leave out any ids"), true);
  same("publish after a skip: the phrase is in its first paragraph", publishAfterSkip({ reported: false, said: "", window: "mac" })[0].includes(SKIP_PHRASES.publish), true);
  same(
    "publish after a skip: a made-up id, web address and email come out cleaned",
    publishAfterSkip({ reported: true, said: "Build failed: tenant 0b1c2d3e-1111-2222-3333-444455556666 at https://build.fabrikam.example/logs/7?run=2 for ana@fabrikam.example.", window: "ps" }).at(-1),
    "Microsoft said: Build failed: tenant <id> at <address> for <email>.",
  );
  same("no publish-after-skip paragraph says to run setup again", publishAfterSkip({ reported: true, said: LINE, window: "ps" }).some((w) => /again/.test(w)), false);

  // The three commands, run as processes on fixtures, print what their functions return, one paragraph a line.
  const skipDir = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-app-skip-"));
  try {
    const errorsFile = path.join(skipDir, "npm-error.txt");
    const run = (args, { registry = "https://registry.npmjs.org/", input = "" } = {}) =>
      spawnSync(process.execPath, [CHECK, ...args], { cwd: skipDir, input, encoding: "utf8", env: { ...process.env, npm_config_registry: registry } });
    const lines = (paragraphs) => `${paragraphs.join("\n")}\n`;
    fs.writeFileSync(errorsFile, npmErrorText(NPM_SAMPLES.ECONNRESET));
    fs.writeFileSync(path.join(skipDir, "package-lock.json"), LOCK);
    for (const route of NPM_STOP_ROUTES) {
      const result = run(["app-skip", route, errorsFile]);
      same(`app-skip ${route} as a process: exit 0 and the skip words`, [result.status, result.stdout], [0, lines(skip("ECONNRESET", { window: route }).words)]);
    }
    const company = run(["app-skip", "ps", errorsFile], { registry: COMPANY() });
    same("app-skip on a company source: exit 1, nothing printed", [company.status, company.stdout], [1, ""]);
    const missing = run(["app-skip", "node", path.join(skipDir, "nothing-kept.txt")]);
    same("app-skip with no error text kept: the npm error lines sentence", [missing.status, missing.stdout], [0, lines(skip("", { window: "node" }).words)]);
    fs.writeFileSync(path.join(skipDir, "package-lock.json"), planted);
    const changed = run(["app-skip", "mac", errorsFile]);
    same("app-skip with a changed lock: exit 2 and the lock stop", [changed.status, changed.stdout], [2, lines(lockWords("mac"))]);
    const unknown = run(["app-skip", "window", errorsFile]);
    same("app-skip with an unknown route: exit 1, nothing printed", [unknown.status, unknown.stdout], [1, ""]);
    const report = run(["build-report", "skipped"]);
    same("build-report skipped: the line, exit 0", [report.status, report.stdout], [0, `${buildReport(true)}\n`]);
    const checked = run(["build-report", "checked"]);
    same("build-report checked: nothing, exit 1", [checked.status, checked.stdout], [1, ""]);
    for (const route of NPM_STOP_ROUTES) {
      const told = run(["publish-stop", "reported", route], { input: `${LINE}\n` });
      same(`publish-stop reported ${route}: the paragraphs, one a line`, [told.status, told.stdout], [0, lines(publishAfterSkip({ reported: true, said: LINE, window: route }))]);
      const none = run(["publish-stop", "unreported", route]);
      same(`publish-stop unreported ${route} with nothing said`, [none.status, none.stdout], [0, lines(publishAfterSkip({ reported: false, said: "", window: route }))]);
    }
    same("publish-stop with an unknown answer is the usage, exit 2", run(["publish-stop", "maybe", "ps"]).status, 2);
  } finally {
    fs.rmSync(skipDir, { recursive: true, force: true });
  }

  // ---- The installer rules for the skip (#387): green on the repository, each red on a planted violation ----
  for (const installer of SKIP_INSTALLERS) {
    const text = fs.readFileSync(path.join(APP, installer.rel), "utf8");
    for (const problem of skipInstallerProblems(installer, text)) failures.push(problem);
    const lines = text.split(/\r?\n/);
    const plant = (re, change) => {
      const i = lines.findIndex((line) => re.test(line) && !/^\s*(#|\/\/)/.test(line));
      return i < 0 ? text : [...lines.slice(0, i), ...change(lines[i]), ...lines.slice(i + 1)].join("\n");
    };
    const red = (what, planted) => same(`skip rules (${installer.rel}): ${what} is red`, skipInstallerProblems(installer, planted).length > 0, true);
    const p = installer.plants;
    red("a second skip decision", plant(installer.decision, (line) => [line, line]));
    red("no skip decision", plant(installer.decision, () => [p.noDecision]));
    red("the app-parts stop before the skip decision", plant(installer.decision, (line) => [p.stopFirst, line]));
    red("an npm call between the decision and the save", plant(installer.build, (line) => [p.npmCall, line]));
    red("a second npm run build", plant(installer.build, (line) => [line, line]));
    red("a package source named", plant(installer.build, (line) => [p.registry, line]));
    red("the report call without --non-interactive", plant(installer.reportCall, (line) => [line.replace(/,? "?--non-interactive"?/, "")]));
    red("a second report call", plant(installer.reportCall, (line) => [line, line]));
    red("the report call before the deploy", plant(installer.deploy, (line) => [p.reportFirst, line]));
    if (installer.deploySaid) red("the deploy's line read after the report call", plant(installer.deploySaid, () => []));
    for (const sentence of SKIP_SENTENCES) red(`the sentence "${sentence}"`, `${text}\n${p.comment} ${sentence}\n`);
  }

  npmFailures.fixtures = fixtures;
  return failures;
}
