// The installer lint's proof of what npm reported and what each stop says about it (spec #329, ticket #331), run by
// tests/lint/installer.mjs in the gate. The setup Module (scripts/install/setup-check.mjs) reads npm's error text or debug log for the
// cause (npmLogSaid, npmCause), cleans the one line a stop shows after "npm said:" (cleanNpmText), and makes the stop's paragraphs for a
// route (npmStop, joined by npmStopText). All of it is pure, so every code, every cause and every sentence is held here, character for
// character, on the samples in tests/installer/npm-samples.mjs (one data module for the gate and the harness's stand-in npm).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  cleanNpmText,
  ERROR_LINE_MAX,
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
  ROUTE_TRASH,
  ROUTE_WORDS,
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

  npmFailures.fixtures = fixtures;
  return failures;
}
