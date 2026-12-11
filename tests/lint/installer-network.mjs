// The installer lint's network rules (#339), run by tests/lint/installer.mjs in the gate. Setup may try a step once more on a
// network that checks secure connections, and never weakens checking or changes a setting outside the run:
//   Twenty-third rule, no weakening: no installer file turns certificate checking off (NO_WEAKENING lists every form).
//   Twenty-fourth rule, no global change: no installer or harness file writes a setting outside the run (GLOBAL_CHANGES lists every
//     form). This is the one rule for it: a later ticket adds its own forms to GLOBAL_CHANGES and writes no second rule.
//   Twenty-fifth rule, retry only: the trust option (--use-system-ca) is written only in the setup Module's constant (TRUST_OPTION in
//     scripts/install/setup-check.mjs); each installer sets NODE_OPTIONS only inside its route's retrying helpers (RETRY_HELPERS);
//     and every npm install and npm ci in the installers runs through the route's npm helper (Invoke-Npm, npmCall, npm_call); on the
//     PowerShell route the line after it stops on npm's exit code (npmStopProblems).
//   Twenty-sixth rule, the pinned download (#326, docs/adr/0021): setup's own Node.js comes from nodejs.org by one curl call
//     per shell, held to its form: the system's curl by full path, -q first, https only, --fail, the named connect-wait and
//     low-speed constants, saved as node-download.zip or .tar.gz, no redirect, no weakening, no verbose or trace output, and
//     CURL_CA_BUNDLE, SSL_CERT_FILE, SSL_CERT_DIR and CURL_HOME unset for that call alone. --ssl-revoke-best-effort only in a
//     retry, and every curl.exe download in a Windows installer file has that one more try (#343, curlRetryProblems): a retry label
//     (cmd) or function (PowerShell) reached only from the line that tests the saved exit code for 35 or 60 (CERTIFICATE_RETRY_CODES),
//     which downloads again with the option, and repeats a lookup that comes before it; after it, each shell's certificate stop
//     stops on CERTIFICATE_STOP_CODES with CERTIFICATE_STOP_NAMES (certificateStopProblems). No file but the stand-in names the
//     inspecting proxy's test certificate. Each fallback shell (FALLBACK_SHELLS) reads its pin from downloads.txt and holds none of its own, runs certutil and
//     tar from the system folder, checks for curl and tar before the download and the hash before the unpack, and holds the hash
//     it worked out to 64 lowercase hex characters before it compares it with the pin (#327: a failed hash and a missing pin are
//     never two empty values that match). The two Windows shells name the same download constants.
//   Twenty-seventh rule, the Mac's fetch (#366, spec #361 decision 9): the Mac installer's one fetch routine, fetch_pinned (#375 builds
//     it; #367 turns the presence rules on with MAC_FETCH_PRESENCE), runs curl as `/usr/bin/env -u CURL_CA_BUNDLE -u SSL_CERT_FILE
//     -u SSL_CERT_DIR -u CURL_HOME /usr/bin/curl -q ...`, with `--proto =https`, `--fail` and the named connect wait and low-speed
//     limit, and with no weakening, revocation switch, certificate file, redirect to nodejs.org, or verbose or trace output; it
//     checks the hash (/usr/bin/shasum -a 256, 64 hex characters) before it unpacks (/usr/bin/tar), and a failed shasum or a bad
//     result deletes the download and stops before any tar line. The Mac installer holds no 64-hex literal, no Node.js version, no
//     global change (GLOBAL_CHANGES' Mac forms), and names the Node.js floor and the download constants once, as the Windows shells do.
//     Every rule passes vacuously until the installer has the routine. MAC_FETCH_SHAPE says the shape the rules read.
//     Its first caller, the Mac's own Git Credential Manager (#375, spec #369), turns on its own presence: the routine, the downloads
//     list read, a fetch_pinned call for git-credential-manager naming the four setup-folder names (GCM_SETUP_NAMES), the mark
//     written before the download (curl, or the MORDECAI_DOWNLOAD_DIR copy), no Git Credential Manager version literal, and the three
//     download constants named once with the Windows values. The macOS floor (#376, macGcmFloorProblems): the installer asks
//     setup-check.mjs gcm-macos before the download question (gcm-ask) and before the fetch_pinned call for git-credential-manager.
//     Its source (macGcmSourceProblems, spec #369 decision 10): GCM_RELEASES, GCM_REDIRECT_HOST and GCM_MOST_REDIRECTS named once with
//     GCM_SOURCE's values (the publisher's release, its redirect host, at most one redirect), the git-credential-manager branch's
//     url built from them, every curl call in the routine fetching "$url" alone with --max-redirs "$most", and the call handing both on.
//     Its Node.js source (macNodeSourceProblems, spec #361 decision 9): NODE_RELEASES named once as https://nodejs.org/dist, the node
//     branch's url built from it, and every node call handing on nodejs.org and 0 as its redirect host and most (macFetchProblems).
//   Thirty-first rule, the proxy (#377, #378): reg.exe and scutil start only by full path in every installer file (FULL_PATH_ONLY);
//     the proxy variables, NODE_USE_ENV_PROXY and NODE_OPTIONS are set only inside a route's retrying helpers (RETRY_HELPERS,
//     retryVariableProblems; the getter's hand-on and the Node.js download's are cmd labels), and each route's one reader of
//     retry-env's answer is called only inside them (RETRY_READERS, retryReaderProblems: the upload's network step, #382, is a helper
//     of its own on each route); each Windows helper
//     applies only the fixed names (RETRY_NAMES in the setup Module: APPLIED_NAMES); no proxy credential flag. The Mac (#379) reads
//     the answer with IFS='=' read -r, checks each name with a case on RETRY_NAMES_MAC and exports it (macAppliedNamesProblems), and no
//     Mac installer file runs eval, source or "." (macEvalProblems); scutil runs only as /usr/sbin/scutil --proxy (GLOBAL_CHANGES).
//     The Mac's curl (#383, macProxyFetchProblems): -x only on the one retry fetch, after retry-env curl in the same function (the
//     Update icon's text, and setup's Git Credential Manager download), through "$HTTPS_PROXY" alone; the Update icon's first fetch
//     stays today's line (macIconFirstFetchProblems).
//     The getter (#380, getterProxyProblems): no cmd file %-expands HTTPS_PROXY, HTTP_PROXY, ALL_PROXY or NO_PROXY; every curl.exe
//     call with -x is in a retry label and goes through the reader's address; its lists of curl's connection codes are the Module's CURL_NETWORK_CODES;
//     the retry is reached from 35 or 60, or from a connection code with a found proxy; the hand-on comes only after a retry through
//     the proxy worked, sets exactly HTTPS_PROXY, HTTP_PROXY, NO_PROXY and NODE_USE_ENV_PROXY and keeps the run's own NO_PROXY
//     (with loopback only: a narrower rule than retryEnv's on purpose, since the computer's leave-out list comes from a later
//     LEAVE_OUT_LINE retry); after a retry through the proxy, the codes that give the proxy stop are the Module's
//     CURL_PROXY_STOP_CODES in the getter and the Node.js download on both routes (proxyStopCodeProblems); its
//     words are the Module's GETTER_PROXY_WORDS; and "set <name> | findstr" never has a space before the pipe (cmd keeps it, and the
//     set then lists nothing). The Node.js download (#384, nodeDownloadProxyProblems, sharedReaderProblems): the shared reader
//     scripts/install/proxy-reader.cmd holds the getter's reader subroutine byte for byte and both routes call it from its folder as
//     .\proxy-reader.cmd; each route's -x calls are in its retry with the reader's address, its connection-code lists are the Module's,
//     the retry is reached from a connection code only with a found proxy that differs, its hand-on sets the getter's four names and
//     keeps the run's NO_PROXY, and its retry line, add-on and proxy and script stops are the Module's NODE_DOWNLOAD_PROXY_WORDS;
//     its stop is chosen in stopChoice's order (NODE_STOP_CHOICE): a connection code, the run's own proxy, then a script reading.
// It also proves the setup Module's npm pieces on fixtures every run: reading npm's debug log (the samples are the harness's own,
// tests/installer/npm-samples.mjs), the trust option, retry-env, the words and npm-stop. Each rule is red on its fixture every run.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  CERTIFICATE_CODES,
  CURL_NETWORK_CODES,
  CURL_PROXY_STOP_CODES,
  curlCause,
  curlStopCause,
  errorLine,
  gcmDownloadStop,
  gcmStop,
  GETTER_PROXY_WORDS,
  gitNetworkCause,
  hidePrivate,
  keepNpmLog,
  NPM_CAUSES,
  NPM_CERTIFICATE_WORDS,
  NPM_ERRORS,
  npmCause,
  npmDebugLog,
  npmLogsFolder,
  npmLogSaid,
  INSTALLER_RETRY_LINE,
  LEAVE_OUT_LINE,
  NODE_DOWNLOAD_PROXY_WORDS,
  nodeDownloadProxyStop,
  nodeDownloadStop,
  npmStop as npmStopParagraphs,
  npmStopText,
  parseMacProxy,
  parseWindowsProxy,
  PROXY_ADD_ON,
  proxyLine,
  proxySentence,
  readProxy,
  RETRY_LINE,
  RETRY_NAMES,
  RETRY_NAMES_MAC,
  ROUTE_WORDS,
  scriptSentence,
  stopChoice,
  retryEnv,
  runProxy,
  TOOL_PROXY_LINE,
  TRUST_ADD_ON,
  SIGN_IN_AGAIN_LINE,
  TOOL_CERTIFICATE_LEAD,
  TOOL_UNREACHABLE_LEAD,
  toolCause,
  toolLead,
  toolStop,
  TRUST_OPTION,
  trustsComputerCertificates,
  uploadStop,
  UPDATE_ICON_WORDS,
  updateIconStop,
  withTrustOption,
} from "../../scripts/install/setup-check.mjs";
import { PROXY_CERTIFICATE_NAME } from "../installer/fake-git.mjs";
import { NODE_HINT, NPM_SAMPLES, npmDebugLogName, npmDebugLogText, npmErrorText } from "../installer/npm-samples.mjs";
import { MAC_PROXY_SAMPLES, WINDOWS_PROXY_SAMPLES } from "../installer/proxy-samples.mjs";

// Whether a line is only a comment, by the file's own comment syntax (as installer.mjs reads it).
const isComment = (rel, line) => (/\.cmd$/i.test(rel) ? /^\s*(rem\b|::)/i : /\.(mjs|js)$/i.test(rel) ? /^\s*(\/\/|\/?\*)/ : /^\s*#/).test(line);
const codeLinesOf = (rel, text) => {
  const block = /\.ps1$/i.test(rel);
  let inBlock = false;
  const code = [];
  String(text)
    .split(/\r?\n/)
    .forEach((line, i) => {
      if (block && !inBlock && /^\s*<#/.test(line)) inBlock = true;
      const skip = inBlock || isComment(rel, line);
      if (inBlock && line.includes("#>")) inBlock = false;
      if (!skip) code.push({ line, n: i + 1 });
    });
  return code;
};

// ---- Twenty-third rule: no weakening ----

/** Every form that turns certificate checking off, by name. */
export const NO_WEAKENING = [
  ["NODE_TLS_REJECT_UNAUTHORIZED", /\bNODE_TLS_REJECT_UNAUTHORIZED\b/i],
  ["strict-ssl false", /\bstrict[-_]ssl\b\s*[=:]?\s*["']?(false|0)\b|--no-strict-ssl\b/i],
  ["npm_config_strict_ssl", /\bnpm_config_strict_ssl\b/i],
  ["rejectUnauthorized: false", /\brejectUnauthorized\b\s*[:=]\s*(false|0)\b/],
  ["checkServerIdentity", /\bcheckServerIdentity\b/],
  ["ServerCertificateValidationCallback", /\bServerCertificateValidationCallback\b/i],
  ["SkipCertificateCheck", /\bSkipCertificateCheck\b/i],
  ["CheckCertificateRevocationList = $false", /\bCheckCertificateRevocationList\s*=\s*\$false\b/i],
  ["http.sslVerify false", /\bhttp\.sslVerify\b\s*[= ]\s*["']?(false|0)\b/i],
  ["GIT_SSL_NO_VERIFY", /\bGIT_SSL_NO_VERIFY\b/i],
  ["curl -k", /\bcurl(\.exe)?\b.*\s-[A-Za-z]*k[A-Za-z]*(\s|$)/],
  ["--insecure", /--insecure\b/],
  ["--proxy-insecure", /--proxy-insecure\b/],
  ["--ssl-no-revoke", /--ssl-no-revoke\b/],
];

/** The lines of one installer file that turn certificate checking off. */
export function weakeningProblems(rel, text) {
  const problems = [];
  for (const { line, n } of codeLinesOf(rel, text)) {
    const hit = NO_WEAKENING.find(([, re]) => re.test(line));
    if (hit) problems.push(`${rel}:${n}: turns certificate checking off (${hit[0]}). Setup never weakens checking: on a network that checks secure connections it tries once more with the computer's own certificates (the twenty-third rule).`);
  }
  return problems;
}

// ---- Twenty-fourth rule: no global change ----

// The certificate and proxy variables no installer sets for the user or the computer.
const NETWORK_VARIABLES = String.raw`NODE_OPTIONS|NODE_EXTRA_CA_CERTS|NODE_USE_SYSTEM_CA|NODE_TLS_REJECT_UNAUTHORIZED|SSL_CERT_FILE|NODE_USE_ENV_PROXY|(?:HTTPS?|ALL|NO|FTP)_PROXY|npm_config_(?:https_)?proxy`;
const SHELL_PROFILES = String.raw`\.(?:bashrc|bash_profile|bash_login|profile|zshrc|zprofile|zshenv|zlogin)\b`;

/** The Mac installer, the one file the Mac-only global-change forms read. */
export const MAC_INSTALLER = "scripts/install/install-mac.sh";
const MAC_INSTALLER_ONLY = /(^|\/)install-mac\.sh$/;

/** Every form that writes a setting outside the run, by name ([name, pattern] or [name, pattern, the files it reads]). A later ticket adds the forms of its own scope here. */
export const GLOBAL_CHANGES = [
  ["setx", /(^|[\s&|;(])setx(\.exe)?\s/i],
  ["SetEnvironmentVariable with User or Machine scope for a certificate or proxy variable", new RegExp(String.raw`SetEnvironmentVariable\(\s*['"](${NETWORK_VARIABLES})['"][^)]*\b(User|Machine)\b`, "i")],
  // The Node.js download (#326) puts its folder first on PATH for the run only: any variable saved for the user or the computer.
  ["SetEnvironmentVariable with User or Machine scope", /SetEnvironmentVariable\([^\n]*\b(User|Machine)\b/i],
  ["npm config set", /\bnpm(\.cmd)?\s+config\s+set\b/i],
  ["git config --global or --system", /\bgit(\.exe)?\s+(-c\s+\S+\s+)*config\b[^\n]*--(global|system)\b/i],
  ["Import-Certificate", /\bImport-Certificate\b/i],
  ["certutil -addstore", /\bcertutil(\.exe)?\b[^\n]*-addstore\b/i],
  ["security add-trusted-cert", /\bsecurity\s+add-trusted-cert\b/],
  ["reg add or reg delete", /(^|[\s&|;("'])reg(\.exe)?\s+(add|delete)\b/i],
  ["netsh winhttp set, import or reset proxy", /\bnetsh(\.exe)?\s+winhttp\s+(set|import|reset)\s+proxy\b/i],
  // A proxy credential: setup never signs in to a proxy (#377).
  ["a proxy credential flag", /(^|\s)(--proxy-(user|ntlm|negotiate|anyauth|basic|digest)\b|-U\s)/],
  ["networksetup", /\bnetworksetup\b/],
  ["scutil other than /usr/sbin/scutil --proxy", { test: (line) => /\bscutil\b/.test(line.replaceAll("/usr/sbin/scutil --proxy", "")) }],
  ["a write to a shell profile", new RegExp(String.raw`(>>?|\btee\b(\s+-a)?)\s*["']?[^\s"'|;&]*${SHELL_PROFILES}|\b(Add-Content|Set-Content|Out-File)\b[^\n]*\$PROFILE\b|>>?\s*["']?\$PROFILE\b`, "i")],
  // A command, not words that name it in backticks (the setup tool's own sentences, which its stand-in quotes) or after "type" (the
  // Mac stop that asks the Manager to type it in Terminal, setup-check.mjs gcmStop).
  ["git-credential-manager configure", /(?<!`|\btype )\bgit-credential-manager(\.exe)?\s+configure\b/i],
  // The Mac installer's own forms (#366, spec #361 decision 8): it never uses an administrator, never writes a shell profile or a
  // saved setting, never sets an npm global setting and never writes outside the setup folder. The third word limits an entry to
  // the files it names (the harness's stand-in sudo and the uninstaller may name these).
  ["sudo", /(?<![\w-])sudo(?![\w-])/, MAC_INSTALLER_ONLY],
  ["administrator privileges", /administrator privileges/i, MAC_INSTALLER_ONLY],
  ["launchctl setenv", /\blaunchctl\s+(setenv|unsetenv)\b/, MAC_INSTALLER_ONLY],
  ["a shell profile file", new RegExp(String.raw`(?<!\w)${SHELL_PROFILES}`), MAC_INSTALLER_ONLY],
  ["an npm global setting or install", /\bnpm(\.cmd)?\b[^\n]*\s(-g|--global|--location[= ]global)(\s|$)|\bnpm_config_(global|prefix|location)\b/i, MAC_INSTALLER_ONLY],
  [
    "a write under /usr/local",
    new RegExp(String.raw`(>>?|\b(?:tee|cp|mv|mkdir|ln|install|rm|touch|chmod|chown|curl|tar|ditto|unzip|rsync)\b)[^\n]*(?<![\w.-])/usr/local\b|--prefix[= ]\S*/usr/local|\b(?:PREFIX|prefix)=\S*/usr/local`),
    MAC_INSTALLER_ONLY,
  ],
];

/** The lines of one installer or harness file that write a setting outside the run. */
export function globalChangeProblems(rel, text) {
  const problems = [];
  for (const { line, n } of codeLinesOf(rel, text)) {
    const hit = GLOBAL_CHANGES.find(([, re, only]) => (!only || only.test(rel)) && re.test(line));
    if (hit) problems.push(`${rel}:${n}: changes a setting outside the run (${hit[0]}). Setup changes nothing on the computer: what a retry needs it sets for the run only (the twenty-fourth rule).`);
  }
  return problems;
}

// ---- Twenty-fifth rule: retry only ----

/** Where the trust option may be written: the setup Module's constant, and nowhere else in the installers. */
export const TRUST_CONSTANT = { rel: "scripts/install/setup-check.mjs", line: `export const TRUST_OPTION = "${TRUST_OPTION}";` };

/** The lines of one installer file that write the trust option outside the Module's constant. */
export function trustOptionProblems(rel, text) {
  return codeLinesOf(rel, text)
    .filter(({ line }) => line.includes(TRUST_OPTION) && !(rel === TRUST_CONSTANT.rel && line.trim() === TRUST_CONSTANT.line))
    .map(({ n }) => `${rel}:${n}: writes ${TRUST_OPTION} outside the setup Module's TRUST_OPTION. The trust option comes only from retry-env, after a certificate failure (the twenty-fifth rule).`);
}

/** Each installer's retrying helpers, the only places that set NODE_OPTIONS: its npm helper, its setup tool helper, and the one reader
 * of retry-env's output they share (a shell's; the Node.js route sets it in each helper). */
export const RETRY_HELPERS = {
  "scripts/install/install-windows.ps1": ["Invoke-Npm", "Invoke-Ms", "Use-UploadProxy", "Set-RunVariables", "Invoke-NodeDownloadRetry"],
  "scripts/install/install-windows.mjs": ["npmCall", "msCall", "uploadThroughProxy"],
  // fetch_pinned: Git Credential Manager's download, which tries once more through the Mac's proxy (#383).
  "scripts/install/install-mac.sh": ["npm_call", "ms_with_retry", "upload_through_proxy", "fetch_pinned", "use_retry_env"],
  // The getter's hand-on (#380): a cmd label, read as its block (blockOf).
  "Get-Mordecai.cmd": ["proxy_hand_on"],
  // The Node.js download's hand-on (#384): a cmd label on the route without PowerShell; the retry function on the PowerShell route.
  "scripts/install/install-windows.cmd": ["node_proxy_hand_on"],
};
/** Each installer's npm helper, which every npm install and npm ci runs through. */
export const NPM_HELPERS = { "scripts/install/install-windows.ps1": "Invoke-Npm", "scripts/install/install-windows.mjs": "npmCall", "scripts/install/install-mac.sh": "npm_call" };

// The line numbers inside each top-level function a file names (from its "function <name>" line, or a bash script's "<name>() {",
// to the next "}" at the start of a line).
function insideFunctions(text, names) {
  const inside = new Set();
  const lines = String(text).split(/\r?\n/);
  lines.forEach((line, i) => {
    if (!names.some((name) => new RegExp(String.raw`^(function\s+${name}\b|${name}\s*\(\)\s*\{)`).test(line))) return;
    for (let j = i; j < lines.length; j++) {
      inside.add(j + 1);
      if (j > i && /^}/.test(lines[j])) break;
    }
  });
  return inside;
}

// The variables only a retry sets: NODE_OPTIONS (#339), and the proxy variables and NODE_USE_ENV_PROXY (#377).
const RETRY_VARIABLES = String.raw`NODE_OPTIONS|HTTPS_PROXY|HTTP_PROXY|ALL_PROXY|NO_PROXY|NODE_USE_ENV_PROXY`;
// A write of one of them, in any installer's language (an object key too, for the proxy variables: { ...env, HTTPS_PROXY: x }).
const SETS_RETRY_VARIABLE = new RegExp(
  [
    String.raw`\$env:(${RETRY_VARIABLES})\s*=(?!=)`,
    String.raw`(?<!\$)Env:\\?(${RETRY_VARIABLES})\b`,
    String.raw`SetEnvironmentVariable\(\s*['"](${RETRY_VARIABLES})['"]`,
    String.raw`(?<![\w$.])(${RETRY_VARIABLES})\s*=(?!=)`,
    String.raw`\.(${RETRY_VARIABLES})\s*=(?!=)`,
    String.raw`\[\s*["'](${RETRY_VARIABLES})["']\s*\]\s*=(?!=)`,
    String.raw`\bset\s+"?(${RETRY_VARIABLES})=`,
    String.raw`\bexport\s+(${RETRY_VARIABLES})\b`,
    // An object key, not a shell's read of the value (${HTTPS_PROXY:-}).
    String.raw`(?<![\w$])(?<!\$\{)(HTTPS_PROXY|HTTP_PROXY|ALL_PROXY|NO_PROXY|NODE_USE_ENV_PROXY)["']?\s*:(?!:)`,
  ].join("|"),
  "i",
);

/** The lines of one installer that set NODE_OPTIONS, a proxy variable or NODE_USE_ENV_PROXY outside its retrying helpers (`helpers`: their function names). */
export function retryVariableProblems(rel, text, helpers = []) {
  const isCmd = /\.cmd$/i.test(rel);
  const lines = String(text).split(/\r?\n/);
  // A cmd file's helpers are labels: a line is inside one when its block (the nearest label above) is one of them.
  const inside = isCmd ? new Set(lines.flatMap((_, i) => (helpers.some((h) => h.toLowerCase() === blockOf(rel, lines, i).name.toLowerCase()) ? [i + 1] : []))) : insideFunctions(text, helpers);
  // In cmd, a findstr search string (/c:"HTTPS_PROXY=...") and an echo's words set nothing.
  const sets = (line) => SETS_RETRY_VARIABLE.test(isCmd ? line.replace(/\/c:"[^"]*"/gi, "").replace(/(^|[\s&(])echo(\s.*)?$/i, "$1") : line);
  return codeLinesOf(rel, text)
    .filter(({ line, n }) => sets(line) && !inside.has(n))
    .map(({ n }) => `${rel}:${n}: sets NODE_OPTIONS, a proxy variable or NODE_USE_ENV_PROXY outside the retrying helpers (${helpers.join(", ") || "none"}). Only a retry after a failure sets them, for the rest of the run (the twenty-fifth and thirty-first rules).`);
}

/**
 * Each installer's one reader of retry-env's answer (#382): the function that shows a retry's lines and sets its variables. It is called
 * only inside the route's retrying helpers (RETRY_HELPERS: the npm helper, the setup tool helper, a download's retry and the upload's
 * network step), so a retry's proxy variables are set nowhere else, the upload's included.
 */
export const RETRY_READERS = {
  "scripts/install/install-windows.ps1": "Set-RunVariables",
  "scripts/install/install-windows.mjs": "applyRetry",
  "scripts/install/install-mac.sh": "use_retry_env",
};
/** The lines of one installer that call its retry-env reader (`reader`) outside its retrying helpers (`helpers`). */
export function retryReaderProblems(rel, text, reader, helpers = []) {
  if (!reader) return [];
  const inside = insideFunctions(text, helpers);
  const calls = new RegExp(String.raw`(?<![\w-])${reader}(?![\w-])`);
  const defines = new RegExp(String.raw`^\s*(function\s+${reader}\b|${reader}\s*\(\)\s*\{)`);
  return codeLinesOf(rel, text)
    .filter(({ line, n }) => calls.test(line) && !defines.test(line) && !inside.has(n))
    .map(({ n }) => `${rel}:${n}: calls ${reader}, which sets a retry's proxy variables, outside the retrying helpers (${helpers.join(", ")}). Only the retrying helpers (npm's, the setup tool's, a download's, the upload's network step) apply a retry (the thirty-first rule, #382).`);
}

// ---- Thirty-first rule: the proxy (#377, #378) ----

/** Programs started only by full path (by bare name, a program in the current folder or earlier on PATH would answer instead). */
export const FULL_PATH_ONLY = [
  ["reg.exe by a bare name", /\(\s*["']reg(\.exe)?["']|(^|[\s&|;("'])reg(\.exe)?\s+(query|add|delete|import|export|save|load|unload|copy|compare|restore)\b/i],
  ["scutil by a bare name", /(^|[^/\w-])scutil\b/],
];
/** The lines of one installer file that start reg.exe or scutil by a bare name. */
export function fullPathProblems(rel, text) {
  const problems = [];
  for (const { line, n } of codeLinesOf(rel, text)) {
    const hit = FULL_PATH_ONLY.find(([, re]) => re.test(line));
    if (hit) problems.push(`${rel}:${n}: starts ${hit[0]}. reg.exe runs as %SystemRoot%\\System32\\reg.exe and scutil as /usr/sbin/scutil (the thirty-first rule).`);
  }
  return problems;
}

/**
 * Where each Windows installer applies a retry's variables, and the fixed list it checks each name against (RETRY_NAMES in the
 * setup Module). The Mac's (read, case, export) comes with its retry (#379).
 */
export const APPLIED_NAMES = {
  "scripts/install/install-windows.ps1": { list: /^\$RetryNames\s*=\s*@\(([^)]*)\)\s*$/m, applies: /Set-Item\s+-LiteralPath\s+"Env:\$\(\$Matches\[1\]\)"/, checks: /\$RetryNames\s+-ccontains\s+\$Matches\[1\]/ },
  "scripts/install/install-windows.mjs": { list: null, applies: /Object\.assign\(\s*env\b|\benv\[\s*name\s*\]\s*=(?!=)/, checks: /\bRETRY_NAMES\b/ },
};
/** The lines of a Windows installer that apply a retry's names without checking them against the fixed list (or a list that isn't RETRY_NAMES). */
export function appliedNamesProblems(rel, text, names, shape = APPLIED_NAMES[rel]) {
  const problems = [];
  if (!shape) return problems;
  if (shape.list) {
    const m = shape.list.exec(text);
    const listed = m ? [...m[1].matchAll(/'([^']*)'/g)].map((x) => x[1]) : null;
    if (JSON.stringify(listed) !== JSON.stringify([...names])) problems.push(`${rel}: its list of the names a retry may set is ${JSON.stringify(listed)}, not the setup Module's RETRY_NAMES ${JSON.stringify([...names])} (the thirty-first rule).`);
  }
  for (const { line, n } of codeLinesOf(rel, text)) {
    if (shape.applies.test(line) && !shape.checks.test(line)) problems.push(`${rel}:${n}: applies a name the setup Module printed without checking it against the fixed list on the same line (the thirty-first rule).`);
  }
  return problems;
}

// An npm install or npm ci an installer runs itself.
const RUNS_NPM_INSTALL = /(^|[\s&;(|])npm(\.cmd)?\s+(install|i|ci)\b|\bnpm\(\s*\[\s*["'](install|i|ci)["']|\brun\(\s*["']npm["']\s*,\s*\[\s*["'](install|i|ci)["']/;

/**
 * The Mac's way to apply a retry (#379): each NAME=value line read with `IFS='=' read -r name value`, the name checked by a case on the
 * fixed list (RETRY_NAMES_MAC, the lower-case spellings too), then `export "$name=$value"` on that one case line. Never eval or source.
 */
export const MAC_APPLY = { read: /\bIFS='='\s+read\s+-r\s+name\s+value\b/, line: /^\s*([A-Za-z_]+(?:\s*\|\s*[A-Za-z_]+)*)\)\s*export\s+"\$name=\$value"\s*;;\s*$/ };
/**
 * The lines of a Mac installer file that apply a variable the setup Module printed other than through MAC_APPLY: an export of a name
 * held in a variable (`export "$line"`, `export "$name=..."`) that isn't the one case line on the fixed list, a case list that isn't
 * `names`, and, where the file asks retry-env, no `IFS='=' read -r name value`.
 */
export function macAppliedNamesProblems(rel, text, names) {
  const problems = [];
  let applies = 0;
  for (const { line, n } of codeLinesOf(rel, text)) {
    if (!/\bexport\s+"?\$/.test(line)) continue;
    const m = MAC_APPLY.line.exec(line);
    if (!m) {
      problems.push(`${rel}:${n}: exports a name held in a variable outside the one case line on the fixed list (the thirty-first rule: read, case, export).`);
      continue;
    }
    applies++;
    const listed = m[1].split("|").map((name) => name.trim());
    if (JSON.stringify(listed) !== JSON.stringify([...names])) problems.push(`${rel}:${n}: its case list of the names a retry may set is ${JSON.stringify(listed)}, not the setup Module's RETRY_NAMES_MAC ${JSON.stringify([...names])} (the thirty-first rule).`);
  }
  if (/\bretry-env\b/.test(text) && !(applies && MAC_APPLY.read.test(text))) problems.push(`${rel}: asks retry-env but doesn't read its answer with IFS='=' read -r name value and apply it on one case line (the thirty-first rule).`);
  return problems;
}

/** The lines of a Mac installer file (*.sh, *.command) that run eval or source (or "."): no installer runs text it read as shell code. */
export function macEvalProblems(rel, text) {
  if (!/\.(sh|command)$/.test(rel)) return [];
  return codeLinesOf(rel, text)
    .filter(({ line }) => /(^|[;&|({`]|\$\(|\bthen|\bdo|\belse)\s*(eval|source|\.)\s/.test(line))
    .map(({ n }) => `${rel}:${n}: runs eval, source or "." in a Mac installer. Nothing setup reads (the setup Module's answers, a settings file) runs as shell code (the thirty-first rule).`);
}

/**
 * The Mac's curl through a proxy (#383): the lines of a Mac installer file (*.sh, *.command) that call curl with -x or --proxy other
 * than on the one retry fetch. Such a call comes after a line that asks `retry-env curl` in the same top-level function (the Update
 * icon's text is written inside write_setup_files, so its retry counts there), and its proxy is "$HTTPS_PROXY", the address the
 * applied answer set, never a literal or a variable of its own. A line that only shows text (printf, echo) calls nothing.
 */
export function macProxyFetchProblems(rel, text) {
  if (!/\.(sh|command)$/.test(rel)) return [];
  const problems = [];
  const lines = bashLines(rel, text);
  let asked = false;
  for (const { line, n } of lines) {
    if (/^\s*(?:function\s+)?[A-Za-z_][\w-]*\s*\(\)\s*\{\s*$/.test(line) || /^}/.test(line)) asked = false;
    if (/(?<![\w-])retry-env\s+curl(?![\w-])/.test(line)) asked = true;
    const curl = CURL_COMMAND.exec(line);
    if (!curl || SAYS_ONLY.test(line)) continue;
    const args = words(line.slice(curl.index + curl[0].length));
    const k = args.findIndex((a) => a === "-x" || a === "--proxy" || a.startsWith("--proxy="));
    if (k < 0) continue;
    const value = plain(args[k].startsWith("--proxy=") ? args[k].slice("--proxy=".length) : (args[k + 1] ?? "")).replace(/[{}]/g, "");
    if (!asked) problems.push(`${rel}:${n}: calls curl through a proxy outside the one retry: -x comes only after retry-env curl in the same function (the thirty-first rule, #383).`);
    if (value !== "$HTTPS_PROXY") problems.push(`${rel}:${n}: calls curl through ${value || "nothing"}, not "$HTTPS_PROXY", the address the retry's answer set (the thirty-first rule, #383).`);
  }
  return problems;
}

/** The Mac Update icon's first fetch of the getter, as install-mac.sh writes it: today's line, byte for byte (#383 changes only what follows a failure). */
export const MAC_ICON_FIRST_FETCH =
  `printf 'if script="$(curl -fsSL %q)"; then\\n  /bin/bash -c "$script"\\n' "https://raw.githubusercontent.com/$REPO/$BRANCH/scripts/install/get-mordecai.sh"`;
/** The Mac installer's problems with the Update icon's first fetch: it writes MAC_ICON_FIRST_FETCH exactly once. */
export function macIconFirstFetchProblems(rel, text) {
  if (!MAC_INSTALLER_ONLY.test(rel)) return [];
  const found = String(text).split(/\r?\n/).filter((line) => line.trim() === MAC_ICON_FIRST_FETCH).length;
  return found === 1 ? [] : [`${rel}: writes the Update icon's first fetch ${found} times as today's line (${MAC_ICON_FIRST_FETCH}); it writes it once, unchanged, and only what follows a failed fetch is new (the thirty-first rule, #383).`];
}

/** The lines of an installer that run npm install or npm ci outside its npm helper. */
export function npmHelperProblems(rel, text, helper) {
  const inside = insideFunctions(text, [helper]);
  return codeLinesOf(rel, text)
    .filter(({ line, n }) => RUNS_NPM_INSTALL.test(line) && !inside.has(n))
    .map(({ n }) => `${rel}:${n}: runs npm install or npm ci outside ${helper}. Every npm install goes through the route's npm helper, which tries once more after a certificate failure (the twenty-fifth rule).`);
}

/**
 * The PowerShell route's stop after npm (#339 review): every statement that runs Invoke-Npm is followed by the line that stops on
 * npm's exit code, so a failed install stops even when npm-stop printed nothing ($NpmStop is then plain words Invoke-Npm made).
 */
export const NPM_STOP_LINE = "if ($LASTEXITCODE -ne 0) { Stop-Setup $NpmStop }";
// The app's install may open the skip branch instead (#387): a block on the same exit code, which stops but where setup-check.mjs app-skip
// says to skip its own check (the skip rules in installer-npm.mjs hold that block to one decision and the app's stop after it).
export const NPM_SKIP_OPEN = "if ($LASTEXITCODE -ne 0) {";
export function npmStopProblems(rel, text) {
  if (!/\.ps1$/i.test(rel)) return [];
  const code = codeLinesOf(rel, text);
  const next = (n) => code.find((c) => c.n > n)?.line.trim();
  return code
    .filter(({ line }) => /^\s*Invoke-Npm\s/.test(line))
    .filter(({ line, n }) => next(n) !== NPM_STOP_LINE && !(/^\s*Invoke-Npm\s+app\s/.test(line) && next(n) === NPM_SKIP_OPEN))
    .map(({ n }) => `${rel}:${n}: runs Invoke-Npm without the next line stopping on npm's exit code (${NPM_STOP_LINE}). A failed install stops on the failure itself, never on whether the stop's words came (the twenty-fifth rule).`);
}

/**
 * The installers' npm helper (#331 for the two Windows routes, #333 for the Mac, the twenty-fifth rule's extension): it runs npm at most
 * twice, the first run as today's call, the second through the relay (the Windows routes' tee-errors, the Mac's own tee), which keeps
 * npm's error text; it never deletes that text on a failure (the one failure exit does, after the stop is made); and the app's install
 * is one helper call.
 */
export const WINDOWS_NPM_FILES = /^scripts\/install\/install-windows\.(ps1|mjs)$/;
export const MAC_NPM_FILE = /^scripts\/install\/install-mac\.sh$/;
const NPM_FIRST_RUN = /(^|[\s&;(|])npm(\.cmd)?\s+@|\bnpm\(\s*args\b/;
const NPM_RELAY_RUN = /\btee-errors\b/;
const ERRORS_DELETE = /(Remove-Item[^\n]*\$NpmErrors|rmSync\(\s*errorsFile|unlinkSync\(\s*errorsFile)/;
// The Mac's helper is bash: npm "$@" is the first run, the same call with its error stream through tee "$NPM_ERRORS" the relay.
const MAC_NPM_FIRST_RUN = /(^|[\s&;({])npm\s+"\$@"/;
const MAC_NPM_RELAY_RUN = /\|\s*tee\s+"\$NPM_ERRORS"/;
const MAC_ERRORS_DELETE = /\brm\s+(-\w+\s+)*"?\$\{?NPM_ERRORS\}?"?/;
export function npmRunProblems(rel, text, helper) {
  const mac = MAC_NPM_FILE.test(rel);
  if (!WINDOWS_NPM_FILES.test(rel) && !mac) return [];
  const inside = insideFunctions(text, [helper]);
  const code = codeLinesOf(rel, text).filter(({ n }) => inside.has(n));
  const problems = [];
  const isRelay = (line) => (mac ? MAC_NPM_RELAY_RUN : NPM_RELAY_RUN).test(line);
  const first = code.filter(({ line }) => (mac ? MAC_NPM_FIRST_RUN : NPM_FIRST_RUN).test(line) && !isRelay(line));
  const relay = code.filter(({ line }) => isRelay(line));
  if (first.length !== 1) problems.push(`${rel}: ${helper} runs npm itself ${first.length} times; it runs it once, as the call always did (the twenty-fifth rule, #331).`);
  if (relay.length !== 1) problems.push(`${rel}: ${helper} runs npm through the relay ${relay.length} times; it runs it once more, through the relay, never a third time (the twenty-fifth rule, #331).`);
  // A delete of npm's error text is allowed before the first run (a clean start) or in the branch where the call finished.
  code.forEach(({ line, n }, at) => {
    if (!(mac ? MAC_ERRORS_DELETE : ERRORS_DELETE).test(line)) return;
    const before = first.length ? first[0].n : Infinity;
    if (n < before) return;
    if (mac) {
      // A one-line delete that runs only when the call finished ([ "$status" -ne 0 ] || rm -f ...), or one inside an if that tests it finished.
      const guard = code.slice(0, at).reverse().find(({ line: other }) => /^\s*(if|elif|else)\b/.test(other));
      if (/\[\s*"\$status"\s+-ne\s+0\s*\]\s*\|\|/.test(line) || (guard && /"\$status"\s+-eq\s+0/.test(guard.line) && !/^\s*else\b/.test(guard.line))) return;
      problems.push(`${rel}:${n}: ${helper} deletes npm's error text where the call may have failed; only the stop's exit does that, after the stop is made (the twenty-fifth rule, #333).`);
      return;
    }
    const guard = code.slice(0, at).reverse().find(({ line: other }) => /^\s*(if|else|\}\s*else)\b|^\s*\}\s*else\b/.test(other));
    if (!guard || !/(\$code\s+-eq\s+0|\bif\s*\(\s*ok\s*\))/.test(guard.line)) problems.push(`${rel}:${n}: ${helper} deletes npm's error text where the call may have failed; only the stop's exit does that, after the stop is made (the twenty-fifth rule, #331).`);
  });
  const calls = codeLinesOf(rel, text).filter(({ line, n }) => !inside.has(n) && /\b(Invoke-Npm\s+app|npmCall\(\s*["']app["']|npm_call\s+app\b)/.test(line));
  if (calls.length !== 1) problems.push(`${rel}: runs the app's npm install through ${helper} ${calls.length} times; it is one call, with one failure exit (the twenty-fifth rule, #331).`);
  return problems;
}

/** The relay (setup-check.mjs tee-errors) keeps npm's error text: it never deletes the file it writes. */
export function relayKeepsTextProblems(rel, text) {
  if (!/setup-check\.mjs$/.test(rel)) return [];
  const lines = String(text).split(/\r?\n/);
  const start = lines.findIndex((line) => /^function teeErrors\b/.test(line));
  if (start < 0) return [`${rel}: has no teeErrors, the relay that keeps npm's error text (#331).`];
  const end = lines.findIndex((line, i) => i > start && /^}/.test(line));
  return lines
    .slice(start, end < 0 ? lines.length : end)
    .map((line, i) => ({ line, n: start + i + 1 }))
    .filter(({ line }) => /\b(rmSync|unlinkSync|rm)\(/.test(line) && !/^\s*\/\//.test(line))
    .map(({ n }) => `${rel}:${n}: the relay deletes a file; npm's error text stays until the stop's exit removes it (#331).`);
}

/** The words the installers used to hold for npm's stops: the Module makes them now, so no installer carries them. */
export const OLD_NPM_WORDS = [
  /Check your internet connection, or ask your IT admin whether a proxy is in the way/,
  /Such sources often hold new versions back/,
  /Couldn't download (Microsoft's setup tool|the parts the app is built from)/,
  /Get-Mordecai\.cmd and run it again/,
];
/** The three copies of the host-based npm wording (#329) are gone for good: their names appear in no installer file, comments included. */
export const OLD_NPM_NAMES = /\b(Get-NpmTrouble|npmTrouble|npm_trouble)\b/;
export function oldNpmWordsProblems(rel, text) {
  if (!WINDOWS_NPM_FILES.test(rel) && !MAC_NPM_FILE.test(rel)) return [];
  const names = String(text)
    .split(/\r?\n/)
    .flatMap((line, i) => (OLD_NPM_NAMES.test(line) ? [`${rel}:${i + 1}: names ${OLD_NPM_NAMES.exec(line)[0]}, the host-based npm wording that is gone: the setup Module's npmStop makes the stop's words (#329).`] : []));
  return [
    ...names,
    ...codeLinesOf(rel, text)
      .filter(({ line }) => OLD_NPM_WORDS.some((words) => words.test(line)))
      .map(({ n }) => `${rel}:${n}: holds npm stop wording; the setup Module's npmStop makes the stop's words, and the installer's own fallback names no cause (#331).`),
  ];
}

// ---- Twenty-sixth rule: the pinned download (#326, docs/adr/0021) ----

/** The two Windows shells, by the key each rule reads them with: the one list every Windows rule names them from. */
export const WINDOWS_SHELLS = { cmd: "scripts/install/install-windows.cmd", ps: "scripts/install/install-windows.ps1" };
/** The shells that download setup's own Node.js when winget can't install it: the route without PowerShell (#326) and the PowerShell route (#327). */
export const FALLBACK_SHELLS = WINDOWS_SHELLS;
/** The Windows shells, each naming the download's connect wait and low-speed limit once, the same values (cmd name, PowerShell name). */
export const DOWNLOAD_CONSTANTS = [
  ["DOWNLOAD_CONNECT_WAIT", "$DownloadConnectWait"],
  ["DOWNLOAD_LOW_SPEED", "$DownloadLowSpeed"],
  ["DOWNLOAD_LOW_SPEED_TIME", "$DownloadLowSpeedTime"],
];
export const DOWNLOAD_CONSTANT_SHELLS = WINDOWS_SHELLS;
// The variables curl reads its certificates and settings from: each unset for the pinned download's call.
export const CURL_VARIABLES = ["CURL_CA_BUNDLE", "SSL_CERT_FILE", "SSL_CERT_DIR", "CURL_HOME"];
// curl by full path: the system folder's on Windows, the Mac's own.
const CURL_PROGRAM = /"%SystemRoot%\\System32\\curl\.exe"|"?\$env:SystemRoot\\System32\\curl\.exe"?|\/usr\/bin\/curl\b/i;
const ANY_CURL = /(?<![\w.-])curl(\.exe)?(?![\w-])/i;
// A pinned download saves under setup's own fixed name (ADR 0021): node-download.zip on Windows, node-download.tar.gz on the Mac.
const PINNED_NAME = /(?<![\w.-])node-download\.(zip|tar\.gz)(?![\w.])/;
// The options a pinned download never carries: a redirect followed, certificate checking weakened, or curl's own reports, which can
// print a proxy's credential.
const BANNED_LONG = ["--location", "--location-trusted", "--insecure", "--proxy-insecure", "--ssl-no-revoke", "--verbose", "--trace", "--trace-ascii"];
const BANNED_SHORT = /^-[A-Za-z]*[Lkv][A-Za-z]*$/;
const BEST_EFFORT = /--ssl-revoke-best-effort\b/;

// The words of a command line, quotes kept (a word in quotes stays one word).
const words = (text) => text.match(/"[^"]*"|'[^']*'|[^\s"']+(?:"[^"]*"|'[^']*'|[^\s"']*)*/g) ?? [];
const plain = (word) => word.replace(/^(["'])(.*)\1$/, "$2");
const constantKey = (name) => name.replace(/[^A-Za-z0-9]/g, "").toLowerCase();

// The block a line is in: for cmd the nearest ":label" above it, for PowerShell the "function" it is inside; as { name, start }.
function blockOf(rel, lines, i) {
  if (/\.cmd$/i.test(rel)) {
    for (let j = i; j >= 0; j--) {
      const m = /^:(\w+)/.exec(lines[j]);
      if (m) return { name: m[1], start: j };
    }
    return { name: "", start: 0 };
  }
  if (/\.ps1$/i.test(rel)) {
    for (let j = i; j >= 0; j--) {
      const m = /^function\s+([\w-]+)/.exec(lines[j]);
      if (m) return { name: m[1], start: j };
      if (j < i && /^\}/.test(lines[j])) break;
    }
  }
  return { name: "", start: 0 };
}

/** The problems of each pinned-download curl call in one installer file: a curl line that saves under setup's fixed name. */
export function pinnedCurlProblems(rel, text) {
  const problems = [];
  const lines = String(text).split(/\r?\n/);
  const at = (n) => `${rel}:${n}`;
  for (const { line, n } of codeLinesOf(rel, text)) {
    if (!ANY_CURL.test(line) || !PINNED_NAME.test(line) || /^\s*(if\s+not\s+exist|Test-Path)\b/i.test(line)) continue;
    const say = (what) => problems.push(`${at(n)}: the pinned download ${what} (the twenty-sixth rule, docs/adr/0021).`);
    const program = CURL_PROGRAM.exec(line);
    if (!program) {
      say("runs curl by name; it runs the system folder's curl by its full path (\"%SystemRoot%\\System32\\curl.exe\"; on the Mac /usr/bin/curl)");
      continue;
    }
    const before = line.slice(0, program.index);
    const args = words(line.slice(program.index + program[0].length)).map(plain);
    if (args[0] !== "-q") say(`doesn't take -q as curl's first argument (it has ${args[0] ?? "none"}): without it curl reads a personal settings file (.curlrc, _curlrc) first`);
    const value = (flag) => {
      const k = args.indexOf(flag);
      return k >= 0 ? (args[k + 1] ?? "") : null;
    };
    if (value("--proto") !== "=https") say("doesn't carry --proto =https: it fetches over HTTPS only");
    if (!args.includes("--fail")) say("doesn't carry --fail: a failed HTTP answer is a failure");
    for (const [flag, cmdName, psName] of [
      ["--connect-timeout", ...DOWNLOAD_CONSTANTS[0]],
      ["--speed-limit", ...DOWNLOAD_CONSTANTS[1]],
      ["--speed-time", ...DOWNLOAD_CONSTANTS[2]],
    ]) {
      const v = value(flag);
      if (v === null) say(`doesn't carry ${flag}: the connect wait and the low-speed limit end a download that can't connect or stalls`);
      else if (!/\.sh$/i.test(rel) && ![cmdName, psName].some((name) => constantKey(v) === constantKey(name))) say(`gives ${flag} ${v}, not the named constant (${cmdName}, ${psName})`);
    }
    const out = value("-o");
    if (out === null || !PINNED_NAME.test(out) || out.replace(PINNED_NAME, "") !== "") say(`saves as ${out ?? "nothing"}; it saves in the setup folder as node-download.zip (node-download.tar.gz on the Mac), by that bare name`);
    const urls = args.filter((a, j) => /^[a-z]+:\/\//i.test(a) && !OPTION_WITH_VALUE.test(args[j - 1] ?? ""));
    if (urls.length !== 1 || !urls[0].startsWith("https://nodejs.org/dist/v")) say(`fetches ${urls.join(", ") || "no address"}; it fetches from nodejs.org's release folder, https://nodejs.org/dist/v<version>/<file name>`);
    for (const a of args) {
      if (BANNED_LONG.includes(a.split("=")[0]) || BANNED_SHORT.test(a)) say(`carries ${a}: no redirect is followed, no certificate check is weakened, and no -v, --verbose, --trace or --trace-ascii`);
    }
    // The four variables, unset for this call: on the Mac by env -u on the line; in cmd by set "NAME=" after a setlocal in the call's
    // block; in PowerShell by $env:NAME = $null (or Remove-Item Env:NAME) in the call's function.
    const block = blockOf(rel, lines, n - 1);
    const above = lines.slice(block.start, n - 1).filter((l) => !/^\s*(rem\b|::|#)/i.test(l));
    for (const name of CURL_VARIABLES) {
      const unset = /\.sh$/i.test(rel)
        ? new RegExp(String.raw`/usr/bin/env\b[^\n]*\s-u\s+${name}\b`).test(before)
        : /\.cmd$/i.test(rel)
          ? above.some((l) => /^\s*setlocal\b/i.test(l)) && above.some((l) => new RegExp(String.raw`^\s*set\s+"?${name}="?\s*$`, "i").test(l))
          : above.some((l) => new RegExp(String.raw`\$env:${name}\s*=\s*\$null\b|Remove-Item\s+(-Path\s+)?Env:\\?${name}\b`, "i").test(l));
      if (!unset) say(`keeps ${name} for curl; it is unset for the call (cmd: setlocal and set "${name}=" before it; the Mac: /usr/bin/env -u ${name})`);
    }
  }
  return problems;
}

/** --ssl-revoke-best-effort anywhere in one installer file but a retry label (cmd) or a retry function (PowerShell): #343's one retry. */
export function bestEffortProblems(rel, text) {
  const lines = String(text).split(/\r?\n/);
  return codeLinesOf(rel, text)
    .filter(({ line }) => BEST_EFFORT.test(line))
    .filter(({ n }) => /\.sh$/i.test(rel) || !/retry/i.test(blockOf(rel, lines, n - 1).name))
    .map(({ n }) => `${rel}:${n}: carries --ssl-revoke-best-effort outside a retry label (cmd) or the one retry function (PowerShell). It goes only on the one retry after curl exits 35 or 60 (#343; the twenty-sixth rule).`);
}

// ---- The twenty-sixth rule, the one more try (#343): every curl.exe download in a Windows installer file has it ----

/**
 * curl's certificate exit codes (35, 60): the one rule that sends a failed download to its one more try, in the getter and the Node.js
 * download on both routes. A later spec widens this list, and only here: the retry lines below are built from it.
 */
export const CERTIFICATE_RETRY_CODES = ["35", "60"];
// The line that sends a download to its retry: cmd `for %%c in (35 60) do if "%<saved code>%"=="%%c" goto <retry label>`, after any
// if-conditions; PowerShell `<saved code> -in 35, 60` on the line that calls the retry function.
const CMD_RETRY_GOTO = new RegExp(String.raw`\bfor\s+%%(\w)\s+in\s+\(${CERTIFICATE_RETRY_CODES.join(String.raw`\s+`)}\)\s+do\s+if\s+"%\w+%"=="%%\1"\s+goto\s+:?(\w+)\s*$`, "i");
const PS_RETRY_TEST = new RegExp(String.raw`\$\w+\s+-in\s+${CERTIFICATE_RETRY_CODES.join(String.raw`\s*,\s*`)}\b(?!\s*,)`, "i");
// A curl.exe call (not a check that the file is there): curl.exe, then an option.
const CURL_EXE_CALL = /curl\.exe"?(?=\s+-)/i;
// curl's options that take a value, whose value is never what the call fetches.
const OPTION_WITH_VALUE = /^(-[xomwU]|--(proxy|connect-timeout|max-time|output|write-out|speed-limit|speed-time|stderr|proto))$/;
// The getter's other line into its retry (#377, #380): a connection code with a proxy that differs from the run's (the reader's
// PROXY_DIFFERS), `if defined PROXY_DIFFERS for %%c in (5 6 7 28 56) do if "%<saved code>%"=="%%c" goto <retry label>`, the codes
// the Module's CURL_NETWORK_CODES.
const CMD_NETWORK_GOTO = new RegExp(String.raw`\bif\s+defined\s+PROXY_DIFFERS\s+for\s+%%(\w)\s+in\s+\(${CURL_NETWORK_CODES.join(String.raw`\s+`)}\)\s+do\s+if\s+"%\w+%"=="%%\1"\s+goto\s+:?(\w+)\s*$`, "i");

/**
 * The problems of the one more try in one Windows installer file (`rel` .cmd or .ps1, `text`), the curl rule of #343:
 *   - a retry is a label (cmd) or a function (PowerShell) whose name holds "retry"; only a retry carries --ssl-revoke-best-effort
 *     (bestEffortProblems); a PowerShell function is held to the call rule below only when it also calls curl.exe with
 *     --ssl-revoke-best-effort or -x, so a helper whose name holds "retry" for what it sets isn't taken for a curl retry;
 *   - every jump into a retry from outside one (cmd goto or call, a PowerShell call) is on a line that tests the saved exit code for
 *     35 or 60, the one rule CERTIFICATE_RETRY_CODES builds;
 *   - every first-try curl.exe download (-o to a file) has a retry: a call with --ssl-revoke-best-effort in a retry, saving to the same file;
 *   - a lookup (-I or --head) is covered by the retry of the download that follows it: a download follows it, and a retry repeats the
 *     lookup (the same address) with --ssl-revoke-best-effort.
 */
export function curlRetryProblems(rel, text) {
  if (!/\.(cmd|ps1)$/i.test(rel)) return [];
  const problems = [];
  const lines = String(text).split(/\r?\n/);
  const code = codeLinesOf(rel, text);
  const isCmd = /\.cmd$/i.test(rel);
  const inRetry = (n) => /retry/i.test(blockOf(rel, lines, n - 1).name);
  const say = (n, what) => problems.push(`${rel}:${n}: ${what} (#343; the twenty-sixth rule).`);
  // Each curl.exe call: a lookup or a download, where it saves, what it fetches, and whether it carries the option.
  const calls = [];
  for (const { line, n } of code) {
    const m = CURL_EXE_CALL.exec(line);
    if (!m) continue;
    const args = words(line.slice(m.index + m[0].length)).map(plain);
    const k = args.indexOf("-o");
    const out = k >= 0 ? (args[k + 1] ?? "") : "";
    const lookup = args.some((a) => /^-[A-Za-z]*I[A-Za-z]*$/.test(a) || a === "--head");
    // What it fetches: the first address or variable that isn't an option's value (the proxy after -x, a wait, a file).
    const url = args.find((a, j) => !OPTION_WITH_VALUE.test(args[j - 1] ?? "") && (/^https?:\/\//i.test(a) || /^%\w+%$/.test(a) || /^\$\w+$/.test(a))) ?? "";
    calls.push({ n, out, lookup, url, download: !lookup && out !== "" && !/^nul$/i.test(out), best: BEST_EFFORT.test(line), proxy: args.includes("-x") || args.includes("--proxy"), retry: inRetry(n) });
  }
  const retries = calls.filter((c) => c.retry && c.best);
  for (const c of calls.filter((c) => !c.retry)) {
    if (c.download && !retries.some((r) => r.download && r.out.toLowerCase() === c.out.toLowerCase())) {
      say(c.n, `downloads ${c.out} with curl.exe and has no retry: after curl exits ${CERTIFICATE_RETRY_CODES.join(" or ")}, a retry label (cmd) or retry function (PowerShell) downloads it once more with --ssl-revoke-best-effort`);
    }
    if (c.lookup) {
      if (!calls.some((d) => !d.retry && d.download && d.n > c.n)) say(c.n, "looks up with curl.exe, but no download follows it whose retry covers it");
      if (!retries.some((r) => r.lookup && r.url === c.url)) say(c.n, `looks up ${c.url} with curl.exe and its download's retry doesn't repeat the lookup with --ssl-revoke-best-effort`);
    }
  }
  // The jumps into a retry from outside one.
  if (isCmd) {
    const labels = new Set(lines.map((l) => /^:(\w+)/.exec(l)?.[1]?.toLowerCase()).filter((l) => l && /retry/.test(l)));
    for (const { line, n } of code) {
      if (inRetry(n)) continue;
      for (const m of line.matchAll(/\b(?:goto\s+:?|call\s+:)(\w+)/gi)) {
        if (!labels.has(m[1].toLowerCase())) continue;
        const rule = CMD_RETRY_GOTO.exec(line) ?? CMD_NETWORK_GOTO.exec(line);
        if (!rule || rule[2].toLowerCase() !== m[1].toLowerCase()) say(n, `goes to the retry label ${m[1]} from a line that doesn't test the saved exit code for ${CERTIFICATE_RETRY_CODES.join(" or ")} (for %%c in (${CERTIFICATE_RETRY_CODES.join(" ")}) do if "%<saved>%"=="%%c" goto ${m[1]}), or for ${CURL_NETWORK_CODES.join(", ")} with a found proxy (if defined PROXY_DIFFERS for %%c in (${CURL_NETWORK_CODES.join(" ")}) do ...)`);
      }
    }
  } else {
    // A retry function by what it holds, not by its name alone: a function whose name holds "retry" and that calls curl.exe with
    // --ssl-revoke-best-effort or -x (a helper named for what it sets, such as the run's variables, is not a curl retry).
    const curlRetry = new Set(calls.filter((c) => c.retry && (c.best || c.proxy)).map((c) => blockOf(rel, lines, c.n - 1).name.toLowerCase()));
    const names = [...String(text).matchAll(/^function\s+([\w-]*retry[\w-]*)/gim)].map((m) => m[1]).filter((name) => curlRetry.has(name.toLowerCase()));
    for (const { line, n } of code) {
      if (inRetry(n)) continue;
      for (const name of names) {
        if (new RegExp(String.raw`(?<![\w-])${name}(?![\w-])`, "i").test(line) && !PS_RETRY_TEST.test(line)) say(n, `calls the retry function ${name} from a line that doesn't test the saved exit code for ${CERTIFICATE_RETRY_CODES.join(" or ")} (<saved code> -in ${CERTIFICATE_RETRY_CODES.join(", ")})`);
      }
    }
  }
  return problems;
}

// ---- The thirty-first rule, the getter's proxy (#377, #380) ----

/** The getter: the cmd file whose retry may go through the computer's proxy, with its reader's variables and its hand-on label. */
export const GETTER_PROXY = { rel: "Get-Mordecai.cmd", found: "PROXY_DIFFERS", address: "PROXY_ADDRESS", handOn: "proxy_hand_on" };
/** The names the getter's hand-on sets, and only these (#377): the installer it starts uses the proxy from its first try. */
export const HAND_ON_NAMES = Object.freeze(["HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY", "NODE_USE_ENV_PROXY"]);
// A %-expansion of the run's proxy variables, in any case, whole or in part (%HTTPS_PROXY:~0,5%).
const RAW_PROXY_EXPANSION = /%(HTTPS?_PROXY|ALL_PROXY|NO_PROXY)(:[^%]*)?%/i;
// curl's options that hand a proxy a sign-in: setup never gives one (#377).
const PROXY_SIGN_IN = /(?:^|\s)(-U|--proxy-user|--proxy-ntlm|--proxy-negotiate|--proxy-anyauth|--proxy-basic|--proxy-digest|-u|--user|--negotiate|--ntlm|--anyauth)(?=\s|$)/;
// "set <name> | findstr": cmd keeps the space before the pipe, so the set lists the names that start with "<name> " (none).
const SPACED_SET_PIPE = /\bset\s+\w+(\s+2>\s*nul)?\s+\|/i;

/** The lines of one cmd file that %-expand HTTPS_PROXY, HTTP_PROXY, ALL_PROXY or NO_PROXY, or pipe a set with a space before the |, or hand curl a sign-in. */
export function cmdProxyProblems(rel, text) {
  if (!/\.cmd$/i.test(rel)) return [];
  const problems = [];
  for (const { line, n } of codeLinesOf(rel, text)) {
    if (RAW_PROXY_EXPANSION.test(line)) problems.push(`${rel}:${n}: expands ${RAW_PROXY_EXPANSION.exec(line)[0]}. A proxy value with & or " would run as a command: ask "if defined", compare with set <name> and findstr, or read it through for /f (the thirty-first rule, #380).`);
    if (/curl\.exe/i.test(line) && PROXY_SIGN_IN.test(line)) problems.push(`${rel}:${n}: hands curl a sign-in (${PROXY_SIGN_IN.exec(line)[1]}). Setup never signs in to a proxy: the stop tells the user it's for their IT admin (the thirty-first rule, #380).`);
    if (SPACED_SET_PIPE.test(line)) problems.push(`${rel}:${n}: pipes "set <name>" with a space before the |: cmd keeps the space and the set lists nothing. Write "set <name> 2>nul| findstr" (the thirty-first rule, #380).`);
  }
  return problems;
}

/**
 * The getter's proxy problems (`rel`, `text`; `codes`: the setup Module's CURL_NETWORK_CODES; `sayings`: its GETTER_PROXY_WORDS):
 *   - every curl.exe call with -x or --proxy is in a retry label, and its proxy is "http://%PROXY_ADDRESS%", the reader's;
 *   - every list of curl codes (a for list with 7 in it) holds the connection codes, and one without 35 is exactly them;
 *   - the hand-on label sets exactly HAND_ON_NAMES; it keeps the run's NO_PROXY (a for /f over "set NO_PROXY" that sets
 *     NO_PROXY=%%<v>,localhost,127.0.0.1,::1, and the loopback list alone only under "if not defined"); it is reached only by a line in a
 *     retry label that tests a 0 exit code and the found proxy (if "%<code>%"=="0" if defined PROXY_DIFFERS goto proxy_hand_on), and
 *     never by falling into it;
 *   - each of the getter's proxy words is echoed as the Module says it (<N>: %STOP_CODE%), and is plain ASCII.
 */
export function getterProxyProblems(rel, text, codes = CURL_NETWORK_CODES, sayings = GETTER_PROXY_WORDS) {
  const problems = cmdProxyRetryProblems(rel, text, codes, GETTER_PROXY);
  const say = (n, what) => problems.push(`${rel}${n ? `:${n}` : ""}: ${what} (the thirty-first rule, #380).`);
  const code = codeLinesOf(rel, text);
  // The words, as the Module says them, plain ASCII.
  const echoed = new Set(code.map(({ line }) => /^\s*(?:if\b.*?\s)?echo\s(.*)$/i.exec(line)?.[1]?.trimEnd()).filter(Boolean));
  for (const [key, sentence] of Object.entries(sayings)) {
    if (!/^[\x20-\x7e]+$/.test(sentence)) say(0, `the getter's ${key} words aren't plain ASCII`);
    const want = sentence.replaceAll("<N>", "%STOP_CODE%");
    if (!echoed.has(want)) say(0, `doesn't echo the getter's ${key} words as the setup Module's GETTER_PROXY_WORDS say them: "${want}"`);
  }
  return problems;
}

/**
 * The proxy checks of a cmd file's retry (`shape`: { found, address, handOn, ticket }, GETTER_PROXY or NODE_DOWNLOAD_PROXY.cmd):
 *   - every curl.exe call with -x or --proxy is in a retry label, and its proxy is "http://%<address>%", the reader's;
 *   - every list of curl codes (a for list with 7 in it) holds the connection codes, and one without 35 is exactly them;
 *   - the hand-on label sets exactly HAND_ON_NAMES; it keeps the run's NO_PROXY (a for /f over "set NO_PROXY" that sets
 *     NO_PROXY=%%<v>,localhost,127.0.0.1,::1, and the loopback list alone only under "if not defined"); it is reached only by a line in a
 *     retry label that tests a 0 exit code and the found proxy (if "%<code>%"=="0" if defined <found> goto <handOn>), and never by
 *     falling into it.
 */
export function cmdProxyRetryProblems(rel, text, codes, shape) {
  const problems = [];
  const say = (n, what) => problems.push(`${rel}${n ? `:${n}` : ""}: ${what} (the thirty-first rule, ${shape.ticket ?? "#380"}).`);
  const lines = String(text).split(/\r?\n/);
  const code = codeLinesOf(rel, text);
  const block = (n) => blockOf(rel, lines, n - 1).name;
  const { found, address, handOn } = shape;
  for (const { line, n } of code) {
    const m = CURL_EXE_CALL.exec(line);
    if (m) {
      const args = words(line.slice(m.index + m[0].length)).map(plain);
      args.forEach((a, j) => {
        if (a !== "-x" && a !== "--proxy") return;
        if (!/retry/i.test(block(n))) say(n, "calls curl.exe with -x outside a retry label: only the one retry goes through the computer's proxy");
        if (args[j + 1] !== `http://%${address}%`) say(n, `calls curl.exe with -x ${args[j + 1] ?? ""}, not the reader's address (-x "http://%${address}%")`);
      });
    }
    for (const list of line.matchAll(/\bfor\s+%%(\w)\s+in\s+\(([\d\s]+)\)/gi)) {
      const listed = list[2].trim().split(/\s+/);
      // A list of curl codes: tested against a saved code (if "%<...>CODE%"=="%%c"); a counting loop (1 to 8) is not one.
      if (!listed.includes("7") || !new RegExp(String.raw`"%\w*CODE%"=="%%${list[1]}"`, "i").test(line)) continue;
      const missing = codes.filter((c) => !listed.includes(c));
      if (missing.length) say(n, `lists curl's connection codes without ${missing.join(", ")}: the setup Module's CURL_NETWORK_CODES are ${codes.join(" ")}`);
      else if (!listed.includes("35") && listed.length !== codes.length) say(n, `lists curl's connection codes as ${listed.join(" ")}, not the setup Module's CURL_NETWORK_CODES (${codes.join(" ")})`);
    }
  }
  // The hand-on.
  const labelAt = lines.findIndex((l) => new RegExp(String.raw`^:${handOn}\s*$`, "i").test(l));
  if (labelAt < 0) say(0, `has no hand-on label :${handOn}`);
  else {
    const inHandOn = code.filter(({ n }) => block(n).toLowerCase() === handOn.toLowerCase());
    const setNames = new Set(inHandOn.flatMap(({ line }) => [...line.matchAll(/\bset\s+"(\w+)=/gi)].map((x) => x[1].toUpperCase())));
    const retryNames = new Set([...setNames].filter((name) => new RegExp(String.raw`^(${RETRY_VARIABLES})$`, "i").test(name)));
    if (JSON.stringify([...retryNames].sort()) !== JSON.stringify([...HAND_ON_NAMES].sort())) say(labelAt + 1, `the hand-on sets ${[...retryNames].sort().join(", ") || "nothing"}, not exactly ${HAND_ON_NAMES.join(", ")}`);
    const keeps = inHandOn.some(({ line }) => /\bfor\s+\/f\b[^\n]*\(\s*'set\s+NO_PROXY\b[^\n]*\bset\s+"NO_PROXY=%%\w,localhost,127\.0\.0\.1,::1"/i.test(line));
    if (!keeps) say(labelAt + 1, "the hand-on doesn't keep the run's own NO_PROXY: read it with for /f over set NO_PROXY and add localhost,127.0.0.1,::1 to it");
    for (const { line, n } of inHandOn) {
      if (/\bset\s+"NO_PROXY=/i.test(line) && !/\bfor\s+\/f\b/i.test(line) && !/^\s*if\s+not\s+defined\s+\w+\s/i.test(line)) say(n, "the hand-on overwrites NO_PROXY: the loopback list alone only when the run has none (if not defined)");
    }
    const before = lines.slice(0, labelAt).map((l, i) => ({ l, i })).filter(({ l }) => l.trim() && !isComment(rel, l)).pop();
    if (before && !/^\s*(goto\s+\S+|exit\s+\/b\b.*)\s*$/i.test(before.l)) say(before.i + 1, `falls into :${handOn}: only a retry that worked through the proxy goes there`);
    for (const { line, n } of code) {
      if (!new RegExp(String.raw`\b(goto\s+:?|call\s+:)${handOn}\b`, "i").test(line)) continue;
      const tested = new RegExp(String.raw`^\s*if\s+"%\w+%"=="0"\s+if\s+defined\s+${found}\s+goto\s+:?${handOn}\s*$`, "i").test(line);
      if (!tested || !/retry/i.test(block(n))) say(n, `goes to :${handOn} from a line that isn't a retry's 0 exit code with the found proxy (if "%<code>%"=="0" if defined ${found} goto ${handOn})`);
    }
  }
  return problems;
}

// ---- The thirty-first rule, the Node.js download's proxy (#377, #384) ----

/** The shared reader beside the installers (#384): the getter's reader subroutine byte for byte, which both Windows routes call. */
export const SHARED_READER = { rel: "scripts/install/proxy-reader.cmd", getter: "Get-Mordecai.cmd" };
const READER_START = "\r\n:proxy_reader\r\n";
const READER_END = "rem ---- The proxy reader ends ----";
/** A cmd file's proxy reader subroutine: its text from the ":proxy_reader" line up to "rem ---- The proxy reader ends ----"; null without one. */
export function readerSubroutine(text) {
  const t = String(text);
  const at = t.indexOf(READER_START);
  const end = t.indexOf(READER_END);
  return at >= 0 && end > at ? t.slice(at + 2, end) : null;
}
/** The shared reader's problems: it and the getter each hold a reader subroutine, and the two are the same, byte for byte. */
export function sharedReaderProblems(getterText, sharedText, { getter, rel } = SHARED_READER) {
  const mine = readerSubroutine(sharedText);
  const theirs = readerSubroutine(getterText);
  const say = (what) => `${rel}: ${what} (the thirty-first rule, #384).`;
  if (theirs === null) return [say(`${getter} has no reader subroutine (:proxy_reader ... "${READER_END}") to hold it to`)];
  if (mine === null) return [say(`has no reader subroutine (:proxy_reader ... "${READER_END}", CRLF line ends)`)];
  if (mine === theirs) return [];
  const a = mine.split("\r\n");
  const b = theirs.split("\r\n");
  const k = a.findIndex((line, i) => line !== b[i]);
  return [say(`its reader subroutine differs from ${getter}'s at its line ${(k < 0 ? a.length : k) + 1}: the two are the same, byte for byte`)];
}

/** The Node.js download's retry through the computer's proxy in each Windows shell: cmd's reader variables and hand-on label, PowerShell's retry function, its proxy parameter and the found-proxy variable. */
export const NODE_DOWNLOAD_PROXY = {
  cmd: { rel: WINDOWS_SHELLS.cmd, found: "PROXY_DIFFERS", address: "PROXY_ADDRESS", handOn: "node_proxy_hand_on", ticket: "#384", reader: String.raw`call .\proxy-reader.cmd` },
  ps: { rel: WINDOWS_SHELLS.ps, retry: "Invoke-NodeDownloadRetry", address: "ProxyAddress", found: "differs", reader: String.raw`cmd.exe /d /c '.\proxy-reader.cmd /print'` },
};

/**
 * The Node.js download's stop choice in each Windows shell, in the setup Module's order (stopChoice): only a download that couldn't
 * connect (one of curl's connection codes) gets a proxy sentence; then the run's own proxy (HTTPS_PROXY or ALL_PROXY, only asked about,
 * never read) gives the proxy stop; only then does a script reading give the script stop. `lines`: those tests, one after another;
 * `script`: the one way to the script stop. A harness run can't reach the script stop with no proxy of the run's own (the download's
 * curl takes -q, so only the run's HTTPS_PROXY can hold its first try at a closed port): the setup Module proves the choice
 * (nodeDownloadProxyStop, below) and this holds each route's copy of it to the Module's order.
 */
export const NODE_STOP_CHOICE = {
  cmd: {
    lines: ["if not defined NODE_STOP_NETWORK goto node_download_stop_today", "if defined HTTPS_PROXY goto node_proxy_stop", "if defined ALL_PROXY goto node_proxy_stop", 'if "%PROXY_KIND%"=="script" goto node_script_stop'],
    script: /\bgoto\s+:?node_script_stop\b/i,
  },
  ps: {
    lines: ["if (-not $env:MORDECAI_DOWNLOAD_DIR -and $code -in 5, 6, 7, 28, 56) {", "if ($env:HTTPS_PROXY -or $env:ALL_PROXY) { Stop-NodeDownload 'proxy' }", "if ($reading.Kind -eq 'script') { Stop-NodeDownload 'script' }"],
    script: /\bStop-NodeDownload\s+['"]?script\b/i,
  },
};
// PowerShell's lists of codes (`-in 5, 6, 7, 28, 56`), and what comes before one.
const PS_CODE_LIST = /(\$\w+\s+-and\s+)?(\$\w+)\s+-in\s+(\d+(?:\s*,\s*\d+)*)/gi;

/**
 * The Node.js download's proxy problems in one Windows shell (`key`: cmd or ps; `text`): the cmd retry's proxy checks
 * (cmdProxyRetryProblems); in PowerShell, every curl.exe call with -x is in the retry function and goes through its proxy parameter
 * ("http://$ProxyAddress"), every list of curl's codes with 7 and without 35 is exactly CURL_NETWORK_CODES and comes after the
 * found-proxy test ($differs -and), and the hand-on in the retry function sets exactly HAND_ON_NAMES and keeps the run's NO_PROXY. Both:
 * the reader is proxy-reader.cmd, called as each route calls it, and the retry line, the proxy add-on and the proxy and script stops
 * are the setup Module's (NODE_DOWNLOAD_PROXY_WORDS, PROXY_ADD_ON, nodeDownloadStop), the floor written as the shell's constant.
 */
export function nodeDownloadProxyProblems(key, text, codes = CURL_NETWORK_CODES) {
  const shape = NODE_DOWNLOAD_PROXY[key];
  const rel = shape.rel;
  const problems = key === "cmd" ? cmdProxyRetryProblems(rel, text, codes, shape) : [];
  const say = (n, what) => problems.push(`${rel}${n ? `:${n}` : ""}: ${what} (the thirty-first rule, #384).`);
  const lines = String(text).split(/\r?\n/);
  const code = codeLinesOf(rel, text);
  if (!code.some(({ line }) => line.includes(shape.reader))) say(0, `doesn't read the computer's proxy with the shared reader as this route calls it (${shape.reader})`);
  const w = NODE_DOWNLOAD_PROXY_WORDS;
  const floor = key === "cmd" ? "%NODE_FLOOR%" : "$NodeFloor";
  const route = key === "cmd" ? "node" : "ps";
  const wants = { retry: w.retry, "proxy add-on": PROXY_ADD_ON, "proxy stop": nodeDownloadStop("proxy", route, floor), "script stop": nodeDownloadStop("script", route, floor) };
  const echoed = new Set(code.map(({ line }) => /^\s*(?:if\b.*?\s)?echo\s(.*)$/i.exec(line)?.[1]?.trimEnd()).filter(Boolean));
  for (const [what, sentence] of Object.entries(wants)) {
    if (!/^[\x20-\x7e]+$/.test(sentence)) say(0, `the Node.js download's ${what} isn't plain ASCII`);
    const stop = what.endsWith("stop");
    const has = key === "cmd" ? echoed.has(stop ? `Setup stopped: ${sentence}` : sentence) : code.some(({ line }) => line.includes(`"${sentence}"`));
    if (!has) say(0, `doesn't say the Node.js download's ${what} as the setup Module says it: "${sentence}"`);
  }
  const choice = NODE_STOP_CHOICE[key];
  const at = code.findIndex(({ line }) => line.trim() === choice.lines[0]);
  const inOrder = at >= 0 && choice.lines.every((want, k) => code[at + k]?.line.trim() === want);
  const ways = code.filter(({ line }, i) => choice.script.test(line) && !(inOrder && i === at + choice.lines.length - 1));
  if (!inOrder) say(at < 0 ? 0 : code[at].n, `doesn't choose the Node.js download's stop in the setup Module's order (stopChoice), these lines one after another: ${choice.lines.join(" / ")}`);
  else if (ways.length) say(ways[0].n, `reaches the Node.js download's script stop another way; its one way is ${choice.lines.at(-1)}`);
  if (key !== "ps") return problems;
  const inRetry = (n) => blockOf(rel, lines, n - 1).name === shape.retry;
  for (const { line, n } of code) {
    const m = CURL_EXE_CALL.exec(line);
    if (m) {
      const args = words(line.slice(m.index + m[0].length)).map(plain);
      args.forEach((a, j) => {
        if (a !== "-x" && a !== "--proxy") return;
        if (!inRetry(n)) say(n, `calls curl.exe with -x outside ${shape.retry}: only the one retry goes through the computer's proxy`);
        if (args[j + 1] !== `http://$${shape.address}`) say(n, `calls curl.exe with -x ${args[j + 1] ?? ""}, not the reader's address (-x "http://$${shape.address}")`);
      });
    }
    for (const list of line.matchAll(PS_CODE_LIST)) {
      const listed = list[3].split(/\s*,\s*/);
      if (!listed.includes("7") || listed.includes("35")) continue;
      if (JSON.stringify(listed) !== JSON.stringify([...codes])) say(n, `lists curl's connection codes as ${listed.join(", ")}, not the setup Module's CURL_NETWORK_CODES (${codes.join(", ")})`);
      else if (new RegExp(String.raw`(?<![\w-])${shape.retry}(?![\w-])`, "i").test(line) && !new RegExp(String.raw`^\$${shape.found}\s+-and\s+$`, "i").test(list[1] ?? "")) say(n, `tests curl's connection codes without the found proxy first ($${shape.found} -and ${list[2]} -in ${codes.join(", ")})`);
    }
  }
  const handOn = code.filter(({ n }) => inRetry(n));
  const setNames = new Set(handOn.flatMap(({ line }) => [...line.matchAll(/\$env:(\w+)\s*=(?!=)/gi)].map((x) => x[1].toUpperCase())));
  const retryNames = [...setNames].filter((name) => new RegExp(String.raw`^(${RETRY_VARIABLES})$`, "i").test(name)).sort();
  if (JSON.stringify(retryNames) !== JSON.stringify([...HAND_ON_NAMES].sort())) say(0, `${shape.retry}'s hand-on sets ${retryNames.join(", ") || "nothing"}, not exactly ${HAND_ON_NAMES.join(", ")}`);
  const keeps = String.raw`$env:NO_PROXY = if ($env:NO_PROXY) { "$($env:NO_PROXY),localhost,127.0.0.1,::1" } else { 'localhost,127.0.0.1,::1' }`;
  if (!handOn.some(({ line }) => line.trim() === keeps)) say(0, `${shape.retry}'s hand-on doesn't keep the run's own NO_PROXY: ${keeps}`);
  return problems;
}

/**
 * After a retry through the computer's proxy, the proxy stop (#377): the three Windows shells that download before Node.js exists
 * (the getter's retry, the Node.js download's on both routes) each list curl's codes that give it, and each list is the setup Module's
 * CURL_PROXY_STOP_CODES, in its order. A list of them is one on a line that goes to the proxy stop, tested against a saved code:
 * cmd's `for %%c in (...) do if "%<...>CODE%"=="%%c" goto <...>proxy_stop<...>`, PowerShell's `$code -in ... { Stop-NodeDownload 'proxy' }`.
 * Each shell has at least one.
 */
export const PROXY_STOP_SHELLS = Object.freeze([GETTER_PROXY.rel, WINDOWS_SHELLS.cmd, WINDOWS_SHELLS.ps]);
export function proxyStopCodeProblems(rel, text, codes = CURL_PROXY_STOP_CODES) {
  const problems = [];
  const say = (n, what) => problems.push(`${rel}${n ? `:${n}` : ""}: ${what} (the thirty-first rule, #377).`);
  const isCmd = /\.cmd$/i.test(rel);
  let lists = 0;
  const toStop = isCmd ? /\bgoto\s+:?\w*proxy_stop\w*\s*$/i : /\bStop-NodeDownload\s+['"]?proxy['"]?/i;
  for (const { line, n } of codeLinesOf(rel, text)) {
    if (!toStop.test(line)) continue;
    const found = isCmd
      ? [...line.matchAll(/\bfor\s+%%(\w)\s+in\s+\(([\d\s]+)\)/gi)].filter((m) => new RegExp(String.raw`"%\w*CODE%"=="%%${m[1]}"`, "i").test(line)).map((m) => m[2].trim().split(/\s+/))
      : [...line.matchAll(PS_CODE_LIST)].map((m) => m[3].split(/\s*,\s*/));
    for (const listed of found) {
      lists++;
      if (JSON.stringify(listed) !== JSON.stringify([...codes])) say(n, `lists the codes that give the proxy stop after a retry through the proxy as ${listed.join(" ")}, not the setup Module's CURL_PROXY_STOP_CODES (${codes.join(" ")})`);
    }
  }
  if (!lists) say(0, `has no list of the codes that give the proxy stop after its retry through the proxy: the setup Module's CURL_PROXY_STOP_CODES (${codes.join(" ")})`);
  return problems;
}

/**
 * After the one more try, the certificate stop (#343): curl's exit codes that stop with it, the same in every shell that has a retry.
 * The retry ended with `stop`; or with `named` and curl's line names a certificate (CERTIFICATE_STOP_NAMES); or with `olderCurl`
 * (curl older than 7.70 refused the option) after a first try that ended with `stop`. Anything else is that download's own stop.
 * Get-Mordecai.cmd, install-windows.cmd and install-windows.ps1 each write this decision (no Module can be shared: the getter runs
 * before Node.js exists), and certificateStopProblems holds each to these constants.
 */
export const CERTIFICATE_STOP_CODES = { stop: "60", named: "35", olderCurl: "2" };
/** The words in curl's error line that name a certificate (Windows' Schannel codes, and the word itself), in this order. */
export const CERTIFICATE_STOP_NAMES = ["CRYPT_E_", "SEC_E_UNTRUSTED_ROOT", "SEC_E_CERT", "CERT_E_", "certificate"];

// One shell's certificate stop decisions, as { n, stop: [codes], named: [codes], olderCurl: [[code, first code]], names: [[...]] }.
// cmd: the lines that set a variable named ...CERTIFICATE_STOP to 1: `if "%<retry code>%"=="60" set ...`, a second if-test for the
// first try's code, or a findstr /c: list. PowerShell: the line that tests `$<code> -eq ...` and stops with 'certificate', each -or
// a case; the variable a case ands with is the line `$<it> = ... -match '<names, | between>'`.
function certificateStops(rel, text) {
  const code = codeLinesOf(rel, text);
  if (/\.cmd$/i.test(rel)) {
    const lines = code.filter(({ line }) => /\bset\s+"\w*CERTIFICATE_STOP=1"/i.test(line));
    if (!lines.length) return [];
    const one = { n: lines[0].n, stop: [], named: [], olderCurl: [], names: [] };
    for (const { line } of lines) {
      const tests = [...line.matchAll(/\bif\s+"%\w+%"=="(\w+)"/gi)].map((m) => m[1]);
      if (/\bfindstr\b/i.test(line)) {
        one.named.push(...tests);
        one.names.push([...line.matchAll(/\/c:"([^"]*)"/gi)].map((m) => m[1]));
      } else if (tests.length === 1) one.stop.push(tests[0]);
      else one.olderCurl.push(tests);
    }
    return [one];
  }
  const stops = [];
  for (const { line, n } of code) {
    if (!/'certificate'/.test(line) || !/-eq\s+\d+/.test(line)) continue;
    const one = { n, stop: [], named: [], olderCurl: [], names: [] };
    for (const part of line.split(/\s-or\s/i)) {
      const tests = [...part.matchAll(/-eq\s+(\d+)/gi)].map((m) => m[1]);
      const anded = /-and\s+\$(\w+)\s*\)/i.exec(part)?.[1];
      if (anded) {
        one.named.push(...tests);
        const set = new RegExp(String.raw`^\s*\$${anded}\s*=.*-match\s+'([^']*)'`, "im").exec(text);
        one.names.push(set ? set[1].split("|") : []);
      } else if (tests.length === 1) one.stop.push(tests[0]);
      else one.olderCurl.push(tests);
    }
    stops.push(one);
  }
  return stops;
}

/**
 * The problems of the certificate stop in one Windows installer file (`rel` .cmd or .ps1): a file with a retry (a curl.exe call with
 * --ssl-revoke-best-effort) writes the stop, and each stop it writes stops on exactly CERTIFICATE_STOP_CODES with CERTIFICATE_STOP_NAMES.
 */
export function certificateStopProblems(rel, text) {
  if (!/\.(cmd|ps1)$/i.test(rel)) return [];
  const say = (n, what) => `${rel}:${n}: ${what} (#343, the pinned download's one more try).`;
  const stops = certificateStops(rel, text);
  const hasRetry = codeLinesOf(rel, text).some(({ line }) => CURL_EXE_CALL.test(line) && BEST_EFFORT.test(line));
  if (hasRetry && !stops.length) return [`${rel}: has a curl.exe retry but no certificate stop after it: stop on ${CERTIFICATE_STOP_CODES.stop}, on ${CERTIFICATE_STOP_CODES.named} with a line naming a certificate, and on ${CERTIFICATE_STOP_CODES.olderCurl} after a first ${CERTIFICATE_STOP_CODES.stop} (CERTIFICATE_STOP_CODES; #343, the pinned download's one more try).`];
  const problems = [];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const { stop, named, olderCurl } = CERTIFICATE_STOP_CODES;
  for (const s of stops) {
    if (!same(s.stop, [stop])) problems.push(say(s.n, `the certificate stop stops on ${s.stop.join(", ") || "no"} exit code alone; it stops on ${stop} (CERTIFICATE_STOP_CODES.stop)`));
    if (!same(s.named, [named])) problems.push(say(s.n, `the certificate stop reads curl's line on ${s.named.join(", ") || "no"} exit code; it reads it on ${named} (CERTIFICATE_STOP_CODES.named)`));
    if (!same(s.olderCurl, [[olderCurl, stop]])) problems.push(say(s.n, `the certificate stop for an older curl tests ${s.olderCurl.map((t) => t.join(" after ")).join(", ") || "nothing"}; it stops on ${olderCurl} after a first ${stop} (CERTIFICATE_STOP_CODES.olderCurl)`));
    for (const names of s.names) {
      if (!same(names, CERTIFICATE_STOP_NAMES)) problems.push(say(s.n, `the certificate stop names ${names.join(", ") || "nothing"} in curl's line; it names ${CERTIFICATE_STOP_NAMES.join(", ")}, in that order (CERTIFICATE_STOP_NAMES)`));
    }
  }
  return problems;
}

/** The files that may name the inspecting proxy's test certificate: the stand-in that makes it. */
export const TEST_CERTIFICATE_OWNER = "tests/installer/fake-git.mjs";
/** The lines of one installer or harness file that name the test certificate (PROXY_CERTIFICATE_NAME), outside its stand-in. */
export function testCertificateProblems(rel, text, name) {
  if (rel === TEST_CERTIFICATE_OWNER) return [];
  return String(text)
    .split(/\r?\n/)
    .flatMap((line, i) => (line.includes(name) ? [`${rel}:${i + 1}: names the stand-in proxy's test certificate (${name}); only ${TEST_CERTIFICATE_OWNER} does (#343).`] : []));
}

/**
 * One fallback shell's order and tools (`rel`, `text`): it reads the downloads list and holds no 64-hex literal or Node.js version of its
 * own; it has a pinned download; certutil and tar run from the system folder by full path; the check for curl and tar comes before the
 * first download, and the hash check before the unpack; and the hash it works out is format-checked before the compare (hashFormatProblems).
 */
export function fallbackShellProblems(rel, text) {
  const problems = [];
  const code = codeLinesOf(rel, text);
  const say = (what) => problems.push(`${rel}: ${what} (the twenty-sixth rule, docs/adr/0021).`);
  // What a line runs, not the words it shows: an echo's text is left out, and in PowerShell a message's words (a double-quoted string
  // with a space in it keeps only its $(...) parts; a program path or an address has no space and stays whole).
  const runs = (line) =>
    line
      .replace(/(^|\s)echo(\s.*)?$/i, "$1")
      .replace(/Write-(Host|Step)\b.*$/i, "")
      .replace(/"(?:[^"`]|`.|"")*"/g, (m) => (/\.ps1$/i.test(rel) && /\s/.test(m) ? `"${subexpressions(m).join(" ")}"` : m));
  if (!code.some(({ line }) => /downloads\.txt\b/i.test(line))) say("doesn't read the downloads list (downloads.txt): the pin comes from that one file");
  for (const { line, n } of code) {
    if (/(?<![0-9a-f])[0-9a-f]{64}(?![0-9a-f])/i.test(line)) problems.push(`${rel}:${n}: holds a 64-hex literal; the checksum comes from the downloads list only (the twenty-sixth rule).`);
    // A package pin (name@1.2.3, Microsoft's setup tool) is not a Node.js version.
    if (/(?<![\w.@])v?\d+\.\d+\.\d+(?![\w.])/.test(runs(line))) problems.push(`${rel}:${n}: holds a version literal; the Node.js version comes from the downloads list only (the twenty-sixth rule).`);
    for (const m of runs(line).matchAll(/(?<![\w-])(certutil|tar)(\.exe)?(?![\w-])/gi)) {
      if (!/System32\\$/i.test(runs(line).slice(0, m.index))) problems.push(`${rel}:${n}: runs ${m[1]} by name; it runs the system folder's ${m[1]}.exe by its full path (the twenty-sixth rule).`);
    }
  }
  const first = (re) => code.find(({ line }) => re.test(runs(line)))?.n ?? -1;
  const curl = first(/curl(\.exe)?"?\s[^\n]*node-download\./i);
  if (curl < 0) say("has no pinned download (a curl call that saves node-download.zip)");
  for (const tool of ["curl", "tar"]) {
    const check = first(new RegExp(String.raw`(exist|Test-Path)\b[^\n]*System32\\${tool}\.exe`, "i"));
    if (check < 0) say(`never checks that ${tool}.exe is there: the "no built-in curl and tar" stop comes before the first download`);
    else if (curl >= 0 && check > curl) say(`checks for ${tool}.exe at line ${check}, after the first download (line ${curl})`);
  }
  const hash = first(/certutil(\.exe)?"?\s[^\n]*-hashfile\b|\bGet-FileHash\b/i);
  const unpack = first(/tar(\.exe)?"?\s+-x/i);
  if (hash < 0) say("never checks the download's hash");
  if (unpack < 0) say("never unpacks the download");
  if (hash >= 0 && unpack >= 0 && hash > unpack) say(`checks the hash at line ${hash}, after the unpack at line ${unpack}: nothing is unpacked before its hash matches`);
  problems.push(...hashFormatProblems(rel, text));
  return problems;
}

// The $(...) parts of a PowerShell double-quoted string, each with its brackets balanced: the code a message runs.
function subexpressions(text) {
  const parts = [];
  for (let i = text.indexOf("$("); i >= 0; i = text.indexOf("$(", i + 1)) {
    let depth = 0;
    for (let j = i + 1; j < text.length; j++) {
      if (text[j] === "(") depth++;
      else if (text[j] === ")" && --depth === 0) {
        parts.push(text.slice(i, j + 1));
        i = j;
        break;
      }
    }
  }
  return parts;
}

/**
 * The hash a fallback shell works out (`rel`, `text`), held to its format before the compare (#327): the variable the hash command
 * sets (PowerShell: lowercased on the Get-FileHash line; cmd: the certutil loop's) is checked to be 64 lowercase hex characters
 * (PowerShell: -cmatch or -cnotmatch '^[0-9a-f]{64}$'; cmd: call :is_hash "%VAR%") on a line after it and before its first
 * compare. Without it a failed hash command and a missing pin are two empty values, and `$null -eq $null` passes.
 */
export function hashFormatProblems(rel, text) {
  const problems = [];
  const code = codeLinesOf(rel, text);
  const say = (n, what) => problems.push(`${rel}:${n}: ${what} (the twenty-sixth rule, docs/adr/0021).`);
  const ps = /\.ps1$/i.test(rel);
  const at = code.findIndex(({ line }) => (ps ? /\bGet-FileHash\b/i : /certutil(\.exe)?"?\s[^\n]*-hashfile\b/i).test(line));
  if (at < 0) return problems;
  const { line, n } = code[at];
  const name = (ps ? /^\s*\$(\w+)\s*=/ : /\bset\s+"(\w+)=%%/i).exec(line)?.[1];
  if (!name) {
    say(n, "puts the hash command's result into no variable the rule can follow (PowerShell: $got = ...; cmd: set \"GOT_HASH=%%h\")");
    return problems;
  }
  if (ps && !/\.ToLower(Invariant)?\(\)/.test(line)) say(n, `doesn't lowercase Get-FileHash's result ($${name}); the pin is lowercase, and the compare is exact`);
  const use = ps ? new RegExp(String.raw`\$${name}\b`) : new RegExp(String.raw`%${name}%`, "i");
  const compare = ps ? /-c?(eq|ne)\b/i : /==/;
  const format = ps ? /-c(not)?match\s+'\^\[0-9a-f\]\{64\}\$'/ : new RegExp(String.raw`call\s+:is_hash\s+"%${name}%"`, "i");
  const later = code.slice(at + 1);
  const first = later.findIndex(({ line: l }) => use.test(l) && compare.test(l) && !format.test(l));
  if (first < 0) {
    say(n, `never compares the hash it works out (${name}) with the pin`);
    return problems;
  }
  if (!later.slice(0, first).some(({ line: l }) => use.test(l) && format.test(l))) {
    say(later[first].n, `compares the hash it worked out (${name}) with the pin before checking it is 64 lowercase hex characters; a failed hash command and a missing pin would match as two empty values`);
  }
  return problems;
}

/** The Windows shells' download constants (`texts`: { cmd, ps }): each named once, a whole number, the same in both. */
export function downloadConstantProblems(texts) {
  const problems = [];
  for (const [cmdName, psName] of DOWNLOAD_CONSTANTS) {
    const found = {};
    for (const [shell, name] of [["cmd", cmdName], ["ps", psName]]) {
      const rel = DOWNLOAD_CONSTANT_SHELLS[shell];
      const re = shell === "cmd" ? new RegExp(String.raw`^\s*set\s+"${name}=([^"]*)"\s*$`, "i") : new RegExp(String.raw`^\s*\$` + name.slice(1) + String.raw`\s*=\s*(.*?)\s*$`);
      const defs = codeLinesOf(rel, texts[shell] ?? "").flatMap(({ line }) => (re.exec(line) ? [re.exec(line)[1]] : []));
      if (defs.length !== 1) problems.push(`${rel}: names ${name} ${defs.length} times; it names it exactly once (the twenty-sixth rule).`);
      else if (!/^\d+$/.test(defs[0])) problems.push(`${rel}: ${name} is ${defs[0]}; it is a whole number, written plainly (the twenty-sixth rule).`);
      else found[shell] = defs[0];
    }
    if (found.cmd && found.ps && found.cmd !== found.ps) problems.push(`${cmdName} (${found.cmd}) and ${psName} (${found.ps}) differ; the two Windows shells name the same values (the twenty-sixth rule).`);
  }
  return problems;
}

// ---- Twenty-seventh rule: the Mac's fetch (#366, spec #361 decision 9) ----

/**
 * Whether the presence rules are on: the Mac installer must have fetch_pinned, the Node.js floor and the three download constants, and
 * read the downloads list. On since the Node.js step (#367) is in.
 */
export const MAC_FETCH_PRESENCE = true;
/** The routine #375 builds, and the constants the Mac installer names once each (the floor is #367's; the others #375's), as the Windows shells name theirs. */
export const MAC_FETCH_ROUTINE = "fetch_pinned";
export const MAC_CONSTANTS = ["NODE_FLOOR", "DOWNLOAD_CONNECT_WAIT", "DOWNLOAD_LOW_SPEED", "DOWNLOAD_LOW_SPEED_TIME"];
/** The shape the rules read, for whoever builds the routine. */
export const MAC_FETCH_SHAPE =
  "a bash function `fetch_pinned() {` ... `}` (closing brace alone in its first column's indent) holding the curl call, the shasum line, " +
  "the 64-hex check (a pattern with {64} and a hex class, as `if ! ... ; then ... fi` or `... || { ...; }`) and the tar line, in that order; " +
  "constants written as NAME=number at the start of a line, used as \"$NAME\"";

// The curl options a Mac fetch never carries: a trusted redirect, certificate checking weakened or pinned to a file, revocation checking softened, or curl's own reports.
const MAC_BANNED = ["--location-trusted", "-k", "--insecure", "--ssl-no-revoke", "--ssl-revoke-best-effort", "--cacert", "--capath", "--proxy-insecure", "--doh-insecure", "-v", "--verbose", "--trace", "--trace-ascii"];
const NODE_RELEASE_FOLDER = "https://nodejs.org/dist/v";

// A line of bash without its trailing comment (a # at the start of a word, outside quotes).
function noComment(line) {
  let quote = "";
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "\\" && quote !== "'") i++;
    else if (quote) quote = c === quote ? "" : quote;
    else if (c === "'" || c === '"') quote = c;
    else if (c === "#" && (i === 0 || /\s/.test(line[i - 1]))) return line.slice(0, i);
  }
  return line;
}

// The code of one bash file as logical lines: comments dropped, a line that ends in a backslash joined to the next; as { line, n } (n: the first line's number).
function bashLines(rel, text) {
  const out = [];
  let open = null;
  for (const { line, n } of codeLinesOf(rel, text)) {
    const code = noComment(line).replace(/\s+$/, "");
    if (open) {
      open.line += ` ${code.trim()}`;
      if (!code.endsWith("\\")) {
        out.push(open);
        open = null;
      } else open.line = open.line.replace(/\\$/, "").trimEnd();
    } else if (code.endsWith("\\")) open = { line: code.replace(/\\$/, "").trimEnd(), n };
    else out.push({ line: code, n });
  }
  if (open) out.push(open);
  return out;
}

/**
 * The one reader of a bash function's body, shared by the network rules and the sentence rules: `lines` are strings (a line each),
 * `name` a regex source for the function's name. Returns { start, end } for each definition: the index of its `name() {` line and of
 * the closing `}` that stands alone at the definition's own indent (lines.length when it never closes). The body is start + 1 .. end.
 */
export function bashFunctionRanges(lines, name) {
  const definition = new RegExp(String.raw`^(\s*)(?:function\s+)?(?:${name})\s*(?:\(\s*\))?\s*\{\s*$`);
  const found = [];
  lines.forEach((line, i) => {
    const m = definition.exec(line);
    if (!m) return;
    let end = lines.length;
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j] === `${m[1]}}`) {
        end = j;
        break;
      }
    }
    found.push({ start: i, end });
  });
  return found;
}

// The routines of one file named fetch_pinned, as { lines } (the logical lines between the definition and its closing brace).
function fetchRoutines(lines) {
  return bashFunctionRanges(lines.map(({ line }) => line), String.raw`fetch_pinned\w*`).map(({ start, end }) => ({ start, lines: lines.slice(start + 1, end) }));
}

// curl as a program, not the word that names it to the setup Module (retry-env curl).
const CURL_COMMAND = /(?<![\w$.-])(?<!retry-env\s+)(\/usr\/bin\/)?curl(?![\w.-])/;
const SAYS_ONLY = /^\s*(printf|echo)\b/;
// A call of the routine: fetch_pinned followed by its arguments (not its definition).
const FETCH_CALL = /(?:^|[\s;&|(!]|\$\()fetch_pinned\s+(?!\(|\{)/;

/**
 * The problems of the Mac installer's fetch (`rel`, `text`): each curl call of the routine, each call of the routine, the unpack's
 * order and the presence rules. `presence` turns the presence rules on (MAC_FETCH_PRESENCE).
 */
export function macFetchProblems(rel, text, presence = false) {
  const problems = [];
  const lines = bashLines(rel, text);
  const routines = fetchRoutines(lines);
  const say = (n, what) => problems.push(`${rel}:${n}: ${what} (the twenty-seventh rule, spec #361).`);
  const sayAll = (what) => problems.push(`${rel}: ${what} (the twenty-seventh rule, spec #361).`);

  // Each curl call: in the routine, or anywhere naming a pinned download's file.
  const inRoutine = new Set(routines.flatMap((r) => r.lines.map((l) => l.n)));
  for (const { line, n } of lines) {
    const curl = CURL_COMMAND.exec(line);
    if (!curl || SAYS_ONLY.test(line) || !(inRoutine.has(n) || /-download\.tar\.gz/.test(line))) continue;
    const args = words(line.slice(curl.index + curl[0].length)).map(plain);
    const before = line.slice(0, curl.index);
    const value = (flag) => {
      const k = args.findIndex((a) => a === flag || a.startsWith(`${flag}=`));
      return k < 0 ? null : args[k].includes("=") && args[k].startsWith(`${flag}=`) ? args[k].slice(flag.length + 1) : (args[k + 1] ?? "");
    };
    if (!curl[1]) say(n, "runs curl by name; the Mac fetch runs /usr/bin/curl by its full path");
    else {
      const unset = [...before.matchAll(/\s-u\s+(\w+)/g)].map((m) => m[1]);
      const viaEnv = /\/usr\/bin\/env\b(\s+-u\s+\w+)+\s*$/.test(before);
      for (const name of CURL_VARIABLES) {
        if (!viaEnv || !unset.includes(name)) say(n, `keeps ${name} for curl; it runs as /usr/bin/env -u CURL_CA_BUNDLE -u SSL_CERT_FILE -u SSL_CERT_DIR -u CURL_HOME /usr/bin/curl -q`);
      }
    }
    if (args[0] !== "-q") say(n, `doesn't take -q as curl's first argument (it has ${args[0] ?? "none"}): without it curl reads a personal settings file (.curlrc) first`);
    if (value("--proto") !== "=https") say(n, "doesn't carry --proto =https: it fetches over HTTPS only");
    if (!args.includes("--fail")) say(n, "doesn't carry --fail: a failed HTTP answer is a failure");
    for (const [flag, name] of [["--connect-timeout", "DOWNLOAD_CONNECT_WAIT"], ["--speed-limit", "DOWNLOAD_LOW_SPEED"], ["--speed-time", "DOWNLOAD_LOW_SPEED_TIME"]]) {
      const v = value(flag);
      if (v === null) say(n, `doesn't carry ${flag}: the connect wait and the low-speed limit end a download that can't connect or stalls`);
      else if (!new RegExp(String.raw`^\$\{?${name}\}?$`).test(v)) say(n, `gives ${flag} ${v}, not the named constant ($${name})`);
    }
    for (const a of args) {
      if (MAC_BANNED.includes(a.split("=")[0]) || /^-[A-Za-z]*[kv][A-Za-z]*$/.test(a) || a.startsWith("--trace")) {
        say(n, `carries ${a}: no certificate check is weakened or pinned to a file, revocation checking isn't softened, and curl prints no -v, --verbose or trace output`);
      }
    }
    // Redirects are per host: nodejs.org none; the GitHub release, HTTPS only with a named most.
    const redirects = args.some((a) => a === "-L" || a === "--location" || /^-[A-Za-z]*L[A-Za-z]*$/.test(a));
    const urls = args.filter((a) => /^https?:\/\//i.test(a));
    const node = /nodejs\.org|node-download\./.test(line);
    if (redirects && node) say(n, "the nodejs.org call follows a redirect (-L or --location); it follows none");
    else if (redirects) {
      if (value("--proto-redir") !== "=https") say(n, "follows redirects without --proto-redir =https: a redirect may only go to HTTPS");
      const most = value("--max-redirs");
      if (most === null || most === "") say(n, "follows redirects without --max-redirs: the most redirects is named");
    }
    if (node && urls.length && (urls.length !== 1 || !urls[0].startsWith(NODE_RELEASE_FOLDER))) say(n, `the Node.js fetch names ${urls.join(", ")}; it names nodejs.org's release folder only, ${NODE_RELEASE_FOLDER}<version>/<file name>`);
    else if (!node && urls.some((u) => !u.startsWith(NODE_RELEASE_FOLDER) && !u.startsWith("https://github.com/"))) say(n, `fetches ${urls.join(", ")}; a pinned program comes from nodejs.org's release folder or its GitHub release, over https`);
  }

  // Each call of the routine: the nodejs.org call grants no redirect (redirect host nodejs.org, most 0) and names only nodejs.org's release folder.
  for (const { line, n } of lines) {
    if (!FETCH_CALL.test(line) || SAYS_ONLY.test(line)) continue;
    const call = FETCH_CALL.exec(line);
    const args = words(line.slice(call.index + call[0].length)).map(plain);
    const urls = args.filter((a) => /^https?:\/\//i.test(a));
    const node = /nodejs\.org/.test(line) || args[0] === "node";
    if (!node) continue;
    if (args.some((a) => a === "-L" || a === "--location" || a === "--proto-redir" || a === "--max-redirs")) say(n, "the nodejs.org call grants a redirect; it follows none");
    // The routine's one curl line follows -L up to its most; the node call's redirect host and most (its 8th and 9th arguments) are what hold that at none.
    const redirectWord = (a) => (a ?? "").replace(/[{}]/g, "").replace(/[);]+$/, "");
    if (args[0] === "node" && (redirectWord(args[7]) !== "nodejs.org" || redirectWord(args[8]) !== "0")) say(n, "the nodejs.org call grants a redirect (its redirect host must be nodejs.org and its most redirects 0); it follows none");
    if (urls.length && (urls.length !== 1 || !urls[0].startsWith(NODE_RELEASE_FOLDER))) say(n, `the Node.js fetch names ${urls.join(", ")}; it names nodejs.org's release folder only, ${NODE_RELEASE_FOLDER}<version>/<file name>`);
  }

  // The hash check before the unpack, inside the routine.
  for (const routine of routines) {
    const body = routine.lines.filter(({ line }) => !SAYS_ONLY.test(line));
    const at = (re) => body.findIndex(({ line }) => re.test(line));
    const SHASUM = /(?<![\w$.-])(\/usr\/bin\/)?shasum(?![\w.-])/;
    const TAR = /(?<![\w$.-])(\/usr\/bin\/)?tar(?![\w.-])/;
    for (const { line, n } of body) {
      const s = SHASUM.exec(line);
      if (s && !s[1]) say(n, "runs shasum by name; it runs /usr/bin/shasum by its full path");
      else if (s && !/\/usr\/bin\/shasum\s+-a\s+256\b/.test(line)) say(n, "doesn't run /usr/bin/shasum -a 256");
      const t = TAR.exec(line);
      if (t && !t[1]) say(n, "runs tar by name; it runs /usr/bin/tar by its full path");
    }
    const sha = at(SHASUM);
    const tar = at(TAR);
    if (tar >= 0 && sha < 0) say(body[tar].n, "unpacks without ever checking the download's hash with /usr/bin/shasum -a 256");
    else if (sha >= 0 && tar >= 0 && sha > tar) say(body[sha].n, `checks the hash after the unpack (line ${body[tar].n}): nothing is unpacked before its hash matches`);
    else if (sha >= 0) {
      const stop = tar < 0 ? body.length : tar;
      const check = body.findIndex(({ line }, i) => i > sha && i < stop && /\{64\}/.test(line) && /0-9a-f|xdigit/i.test(line));
      if (check < 0) say(body[sha].n, "falls through to the comparison: the computed hash isn't checked to be 64 hex characters (a pattern with {64}) before it is compared, so a failed shasum or a bad result is never the couldn't-check stop");
      else {
        const first = body[check];
        const indent = /^\s*/.exec(first.line)[0];
        let branch = first.line;
        let ends = check;
        if (/\bthen\s*$/.test(first.line)) {
          ends = body.findIndex(({ line }, i) => i > check && line === `${indent}fi`);
          if (ends < 0) ends = body.length - 1;
          branch = body.slice(check, ends + 1).map((l) => l.line).join("\n");
        } else if (!/\|\|/.test(first.line)) branch = "";
        if (!branch) say(first.n, "the 64-hex check has no branch that stops (an `if ...; then ... fi` or `... || { ...; }`)");
        else {
          if (!/(?<![\w-])rm\s/.test(branch)) say(first.n, "a failed shasum or a bad result doesn't delete the download before the unpack");
          if (!/(?<![\w-])(return|exit|stop)\b/.test(branch)) say(first.n, "a failed shasum or a bad result falls through to the unpack: its branch doesn't return or stop");
          if (tar >= 0 && ends >= tar) say(first.n, "the unpack sits inside the 64-hex check's branch");
        }
      }
    }
  }

  // The routine is the one place for a pin: no 64-hex literal and no Node.js version of its own anywhere in the Mac installer.
  for (const { line, n } of lines) {
    if (/(?<![0-9a-f])[0-9a-f]{64}(?![0-9a-f])/i.test(line)) say(n, "holds a 64-hex literal; the checksum comes from the downloads list only");
    if (/node/i.test(line) && /(?<![\w.])v?\d+\.\d+\.\d+(?![\w.])/.test(line)) say(n, "holds a Node.js version literal; the version comes from the downloads list only");
  }

  if (presence) {
    if (!routines.length) sayAll(`has no ${MAC_FETCH_ROUTINE}, the one routine that fetches a pinned program (${MAC_FETCH_SHAPE})`);
    if (!lines.some(({ line }) => /downloads\.txt\b/.test(line))) sayAll("doesn't read the downloads list (downloads.txt): the pin comes from that one file");
  }
  return problems;
}

// ---- The Mac's own Git Credential Manager (#375, spec #369 decision 10): the first caller of fetch_pinned ----

/** The names setup's own Git Credential Manager keeps in the setup folder: the mark, the program's folder, the unpack folder, the file. */
export const GCM_SETUP_NAMES = ["gcm-version", "gcm", "gcm-unpack", "gcm-download.tar.gz"];
/** The constants the Git Credential Manager download needs (the Node.js floor is #367's, with the presence rules). */
export const MAC_DOWNLOAD_CONSTANTS = ["DOWNLOAD_CONNECT_WAIT", "DOWNLOAD_LOW_SPEED", "DOWNLOAD_LOW_SPEED_TIME"];
// A line that writes the mark inside the routine: a redirect into the mark the routine was handed ($mark, or $TOOLS/$mark).
const MARK_WRITE = />\s*"?(?:\$\{?TOOLS\}?\/)?\$\{?mark\}?"?(?:\s|$|;|\|)/;
// The download inside the routine: the curl call, or the MORDECAI_DOWNLOAD_DIR copy in its place.
const DOWNLOAD_LINE = /(?<![\w$.-])(\/usr\/bin\/)?curl(?![\w.-])|(?<![\w-])cp\s[^\n]*MORDECAI_DOWNLOAD_DIR/;

/**
 * The Mac installer's own Git Credential Manager download (`rel`, `text`): it has fetch_pinned and reads the downloads list; it calls
 * the routine for git-credential-manager with the four setup-folder names; inside the routine the mark is written before the download
 * (curl, or the MORDECAI_DOWNLOAD_DIR copy); and no line holds a Git Credential Manager version of its own.
 */
export function macGcmFetchProblems(rel, text) {
  const problems = [];
  const lines = bashLines(rel, text);
  const routines = fetchRoutines(lines);
  const say = (n, what) => problems.push(`${rel}${n ? `:${n}` : ""}: ${what} (the twenty-seventh rule, spec #369).`);
  if (!routines.length) say(0, `has no ${MAC_FETCH_ROUTINE}, the one routine that fetches a pinned program (${MAC_FETCH_SHAPE})`);
  if (!lines.some(({ line }) => /downloads\.txt\b/.test(line))) say(0, "doesn't read the downloads list (downloads.txt): the pin comes from that one file");
  const calls = lines.filter(({ line }) => FETCH_CALL.test(line) && !SAYS_ONLY.test(line) && /(?<![\w-])git-credential-manager(?![\w-])/.test(line));
  if (!calls.length) say(0, "never calls fetch_pinned for git-credential-manager");
  for (const { line, n } of calls) {
    const args = words(line.slice(FETCH_CALL.exec(line).index)).map(plain);
    const missing = GCM_SETUP_NAMES.filter((name) => !args.includes(name));
    if (missing.length) say(n, `the Git Credential Manager fetch doesn't name ${missing.join(", ")}; it uses the setup folder's names ${GCM_SETUP_NAMES.join(", ")}`);
  }
  for (const routine of routines) {
    const body = routine.lines;
    const mark = body.findIndex(({ line }) => MARK_WRITE.test(line));
    const download = body.findIndex(({ line }) => DOWNLOAD_LINE.test(line) && !SAYS_ONLY.test(line));
    if (download >= 0 && mark < 0) say(body[download].n, "downloads without writing the mark first (a line that writes \"$mark\" in the setup folder): the uninstaller counts the folder by it, even if the run stops");
    else if (download >= 0 && mark > download) say(body[mark].n, `writes the mark after the download (line ${body[download].n}); it comes before it`);
  }
  for (const { line, n } of lines) {
    if (/gcm|credential/i.test(line) &&/(?<![\w.])v?\d+\.\d+\.\d+(?![\w.])/.test(line)) say(n, "holds a Git Credential Manager version literal; the version comes from the downloads list only");
  }
  return problems;
}

/**
 * Where the Mac's Git Credential Manager comes from (spec #369 decision 10, story 39): the publisher's GitHub release only, its
 * redirect host and a most of one redirect. Each is a constant the Mac installer names exactly once, with this value (the most a
 * whole number no greater than this).
 */
export const GCM_SOURCE = {
  GCM_RELEASES: "https://github.com/git-ecosystem/git-credential-manager/releases/download",
  GCM_REDIRECT_HOST: "release-assets.githubusercontent.com",
  GCM_MOST_REDIRECTS: 1,
};
// fetch_pinned's git-credential-manager branch: the address it builds, from the constant and the pin alone.
const GCM_URL_LINE = /^\s*git-credential-manager\)\s*url="\$GCM_RELEASES\/v\$PIN_VERSION\/\$PIN_FILE"(?:\s|;|$)/;

/**
 * The Mac's Git Credential Manager source (`rel`, `text`; #375's part of the twenty-seventh rule): GCM_RELEASES, GCM_REDIRECT_HOST and
 * GCM_MOST_REDIRECTS named once each with GCM_SOURCE's values; fetch_pinned's git-credential-manager branch builds
 * url="$GCM_RELEASES/v$PIN_VERSION/$PIN_FILE"; every curl call in the routine fetches "$url" alone (no address of its own) with
 * --max-redirs "$most"; and every fetch_pinned call for git-credential-manager hands it "$GCM_REDIRECT_HOST" "$GCM_MOST_REDIRECTS".
 * macFetchProblems reads only literal addresses on the curl line, so without this rule the real address is never checked.
 */
export function macGcmSourceProblems(rel, text) {
  const problems = [];
  const lines = bashLines(rel, text);
  const say = (n, what) => problems.push(`${rel}${n ? `:${n}` : ""}: ${what} (the twenty-seventh rule, spec #369 decision 10).`);
  for (const [name, want] of Object.entries(GCM_SOURCE)) {
    const defs = lines.flatMap(({ line, n }) => {
      const m = new RegExp(String.raw`^\s*(?:readonly\s+)?${name}=(.*)$`).exec(line);
      return m ? [{ n, value: plain(m[1].trim()) }] : [];
    });
    if (defs.length !== 1) {
      say(defs[0]?.n ?? 0, `names ${name} ${defs.length} times; it names it exactly once`);
      continue;
    }
    const { n, value } = defs[0];
    if (typeof want === "number") {
      if (!/^\d+$/.test(value) || Number(value) > want) say(n, `${name} is ${value}; it is a whole number no greater than ${want}`);
    } else if (value !== want) say(n, `${name} is ${value}; it is ${want}, the publisher's own`);
  }
  const routines = fetchRoutines(lines);
  if (routines.length && !routines.some((r) => r.lines.some(({ line }) => GCM_URL_LINE.test(line)))) say(0, 'fetch_pinned\'s git-credential-manager branch doesn\'t build url="$GCM_RELEASES/v$PIN_VERSION/$PIN_FILE"');
  for (const routine of routines) {
    for (const { line, n } of routine.lines) {
      const curl = CURL_COMMAND.exec(line);
      if (!curl || SAYS_ONLY.test(line)) continue;
      const args = words(line.slice(curl.index + curl[0].length));
      const addresses = args.filter((a) => /^https?:\/\//i.test(plain(a)) || a === '"$url"' || a === "$url" || a === '"${url}"');
      if (addresses.length !== 1 || plain(addresses[0]).replace(/[{}]/g, "") !== "$url") say(n, `curl fetches ${addresses.join(", ") || "no address"}; it fetches "$url" alone, the address the branch built`);
      const k = args.findIndex((a) => a === "--max-redirs");
      if (k < 0 || plain(args[k + 1] ?? "").replace(/[{}]/g, "") !== "$most") say(n, 'curl\'s --max-redirs isn\'t "$most", the most the call was handed');
    }
  }
  const calls = lines.filter(({ line }) => FETCH_CALL.test(line) && !SAYS_ONLY.test(line) && /(?<![\w-])git-credential-manager(?![\w-])/.test(line));
  for (const { line, n } of calls) {
    const args = words(line.slice(FETCH_CALL.exec(line).index)).slice(1).map((a) => plain(a).replace(/[{}]/g, ""));
    if (args[7] !== "$GCM_REDIRECT_HOST" || args[8] !== "$GCM_MOST_REDIRECTS") say(n, 'the Git Credential Manager fetch doesn\'t hand on "$GCM_REDIRECT_HOST" "$GCM_MOST_REDIRECTS" as its redirect host and most');
  }
  return problems;
}

// A call of setup-check.mjs gcm-macos (the macOS floor) and of gcm-ask (the download question), as words on a code line.
const FLOOR_CALL = /(?<![\w-])gcm-macos(?![\w-])/;
const ASK_CALL = /(?<![\w-])gcm-ask(?![\w-])/;
/**
 * The Mac's macOS floor (#376, spec #369 decision 10): the Mac installer asks setup-check.mjs gcm-macos, and the first time it does
 * comes before the download question (gcm-ask) and before any fetch_pinned call for git-credential-manager, so a Mac too old for the
 * pinned Git Credential Manager is told before it is asked or anything is downloaded.
 */
export function macGcmFloorProblems(rel, text) {
  const problems = [];
  const lines = bashLines(rel, text).filter(({ line }) => !SAYS_ONLY.test(line));
  const say = (n, what) => problems.push(`${rel}${n ? `:${n}` : ""}: ${what} (the twenty-seventh rule, spec #369).`);
  const first = (test) => lines.find(({ line }) => test(line))?.n ?? 0;
  const floor = first((line) => FLOOR_CALL.test(line));
  if (!floor) {
    say(0, "never asks setup-check.mjs gcm-macos (the macOS floor) before the Git Credential Manager download question");
    return problems;
  }
  const ask = first((line) => ASK_CALL.test(line));
  const fetch = first((line) => FETCH_CALL.test(line) && /(?<![\w-])git-credential-manager(?![\w-])/.test(line));
  if (ask && ask < floor) say(floor, `asks gcm-macos (the macOS floor) after the download question (line ${ask}); it comes before it`);
  if (fetch && fetch < floor) say(floor, `asks gcm-macos (the macOS floor) after the Git Credential Manager download (line ${fetch}); it comes before it`);
  return problems;
}

// ---- The Mac's own Node.js (#367, spec #361): the second caller of fetch_pinned ----

/** The names setup's own Node.js keeps in the setup folder (the Windows shells' names, with the Mac's file node-download.tar.gz for their node-download.zip): the mark, the program's folder, the unpack folder, the file. */
export const NODE_SETUP_NAMES = ["node-version", "node", "node-unpack", "node-download.tar.gz"];

/**
 * The Mac installer's own Node.js download (`rel`, `text`): it calls fetch_pinned for node with the four setup-folder names
 * (NODE_SETUP_NAMES), the exact ones the uninstaller removes. The routine, the list and the constants are the presence rules' and the Git
 * Credential Manager rule's; this rule reads the Node.js call.
 */
export function macNodeFetchProblems(rel, text) {
  const problems = [];
  const say = (n, what) => problems.push(`${rel}${n ? `:${n}` : ""}: ${what} (the twenty-seventh rule, spec #361).`);
  const calls = bashLines(rel, text).filter(({ line }) => FETCH_CALL.test(line) && !SAYS_ONLY.test(line) && words(line.slice(FETCH_CALL.exec(line).index + FETCH_CALL.exec(line)[0].length)).map(plain)[0] === "node");
  if (!calls.length) say(0, "never calls fetch_pinned for node");
  for (const { line, n } of calls) {
    // The routine's arguments: program, unpack folder, version switch, words, mark, folder, download file.
    const args = words(line.slice(FETCH_CALL.exec(line).index + FETCH_CALL.exec(line)[0].length)).map(plain);
    const given = { "node-version": args[4], node: args[5], "node-unpack": args[1], "node-download.tar.gz": args[6] };
    const wrong = NODE_SETUP_NAMES.filter((name) => given[name] !== name);
    if (wrong.length) say(n, `the Node.js fetch doesn't name ${wrong.join(", ")} where the routine takes it; it uses the setup folder's names ${NODE_SETUP_NAMES.join(", ")}`);
  }
  return problems;
}

/** Where the Mac's own Node.js comes from (spec #361 decision 9): nodejs.org's release folder, over https. */
export const NODE_SOURCE = { NODE_RELEASES: "https://nodejs.org/dist" };
// fetch_pinned's node branch: the address it builds, from the constant and the pin alone.
const NODE_URL_LINE = /^\s*node\)\s*url="\$NODE_RELEASES\/v\$PIN_VERSION\/\$PIN_FILE"(?:\s|;|$)/;

/**
 * The Mac's Node.js source (`rel`, `text`; the twenty-seventh rule): NODE_RELEASES named once with NODE_SOURCE's value, and
 * fetch_pinned's node branch builds url="$NODE_RELEASES/v$PIN_VERSION/$PIN_FILE". That every curl call of the routine fetches "$url"
 * alone is macGcmSourceProblems'; that every node call hands on nodejs.org and 0 is macFetchProblems'. macFetchProblems reads only
 * literal addresses on the curl line, so without this rule the real address is never checked.
 */
export function macNodeSourceProblems(rel, text) {
  const problems = [];
  const lines = bashLines(rel, text);
  const say = (n, what) => problems.push(`${rel}${n ? `:${n}` : ""}: ${what} (the twenty-seventh rule, spec #361 decision 9).`);
  for (const [name, want] of Object.entries(NODE_SOURCE)) {
    const defs = lines.flatMap(({ line, n }) => {
      const m = new RegExp(String.raw`^\s*(?:readonly\s+)?${name}=(.*)$`).exec(line);
      return m ? [{ n, value: plain(m[1].trim()) }] : [];
    });
    if (defs.length !== 1) say(defs[0]?.n ?? 0, `names ${name} ${defs.length} times; it names it exactly once`);
    else if (defs[0].value !== want) say(defs[0].n, `${name} is ${defs[0].value}; it is ${want}, nodejs.org's own`);
  }
  const routines = fetchRoutines(lines);
  if (routines.length && !routines.some((r) => r.lines.some(({ line }) => NODE_URL_LINE.test(line)))) say(0, 'fetch_pinned\'s node branch doesn\'t build url="$NODE_RELEASES/v$PIN_VERSION/$PIN_FILE"');
  return problems;
}

/**
 * The Mac installer's constants (`want`: name -> the Windows shells' value, or null when not known): each named once at most (exactly
 * once with `presence`), a whole number, the Windows value. `names`: the constants to check (all of MAC_CONSTANTS by default).
 */
export function macConstantProblems(rel, text, want, presence = false, names = MAC_CONSTANTS) {
  const problems = [];
  const lines = bashLines(rel, text);
  for (const name of names) {
    const defs = lines.flatMap(({ line, n }) => {
      const m = new RegExp(String.raw`^\s*(?:readonly\s+)?${name}=(.*)$`).exec(line);
      return m ? [{ n, value: m[1].replace(/^(["'])(.*)\1$/, "$2") }] : [];
    });
    if (defs.length > 1) problems.push(`${rel}: names ${name} ${defs.length} times; it names it exactly once (the twenty-seventh rule).`);
    else if (!defs.length) {
      if (presence) problems.push(`${rel}: never names ${name}; it names it once, with the Windows shells' value (the twenty-seventh rule).`);
    } else if (!/^\d+$/.test(defs[0].value)) problems.push(`${rel}:${defs[0].n}: ${name} is ${defs[0].value}; it is a whole number, written plainly (the twenty-seventh rule).`);
    else if (want[name] != null && Number(defs[0].value) !== Number(want[name])) problems.push(`${rel}:${defs[0].n}: ${name} is ${defs[0].value}, but the Windows shells' is ${want[name]}; they name the same value (the twenty-seventh rule).`);
  }
  return problems;
}

// ---- The setup Module's proxy pieces (#377, #378), proven every run ----

/** The sample this computer's reader reads from the lever (the Windows one on Windows, the Mac one on a Mac), for the spawned commands. */
const hostProxySample = (windows, mac) => (process.platform === "darwin" ? MAC_PROXY_SAMPLES[mac] : WINDOWS_PROXY_SAMPLES[windows]);
/** What this computer's reader answers for a host sample: its want on Windows and a Mac, none on any other system. */
const hostReading = (sample) => (["win32", "darwin"].includes(process.platform) ? sample.want : { kind: "none", address: "", leaveOut: [] });

/** The reader's answer with no proxy, for fixtures that must never read this computer's settings. */
const NO_PROXY_READING = Object.freeze({ kind: "none", address: "", leaveOut: [] });
// An empty settings file (no proxy) for the commands the fixtures run, and the run's proxy variables emptied.
const NO_PROXY_FILE = path.join(os.tmpdir(), "mordecai-lint-no-proxy.txt");
fs.writeFileSync(NO_PROXY_FILE, "");
const PROXY_FREE_ENV = { HTTPS_PROXY: "", HTTP_PROXY: "", ALL_PROXY: "", NO_PROXY: "", NODE_USE_ENV_PROXY: "", MORDECAI_PROXY_SETTINGS: NO_PROXY_FILE };

/**
 * The proxy reader, the run's own proxy, the npm causes, the retry rule and the stop choice, on fixtures (the reader's are the
 * harness's own, tests/installer/proxy-samples.mjs). `same(what, got, want)` counts and records each. Returns more failures.
 */
function proxyFailures(app, same) {
  const failures = [];
  const NONE = Object.freeze({ kind: "none", address: "", leaveOut: [] });
  const module = path.join(app, "scripts/install/setup-check.mjs");

  // The Windows reader: every sample gives its kind, address and list.
  for (const [name, sample] of Object.entries(WINDOWS_PROXY_SAMPLES)) same(`the Windows proxy reader on ${name}`, parseWindowsProxy(sample.text), sample.want);
  // With the lever set, the reader reads the file and starts no program; without it, it starts reg.exe by its full path, both queries.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-proxy-"));
  try {
    const lever = path.join(dir, "settings.txt");
    fs.writeFileSync(lever, WINDOWS_PROXY_SAMPLES["leave-out"].text);
    const started = [];
    const recording = (file, args) => {
      started.push([file, ...args]);
      return args.includes("ProxySettingsPerUser") ? "" : WINDOWS_PROXY_SAMPLES.manual.text;
    };
    same("the reader with the lever", readProxy({ env: { MORDECAI_PROXY_SETTINGS: lever, SystemRoot: "C:\\Windows" }, exec: recording, platform: "win32" }), WINDOWS_PROXY_SAMPLES["leave-out"].want);
    same("the reader with the lever starts no program", started, []);
    same("the reader without the lever", readProxy({ env: { SystemRoot: "C:\\Windows" }, exec: recording, platform: "win32" }), WINDOWS_PROXY_SAMPLES.manual.want);
    same("the reader without the lever starts reg.exe by its full path, both queries", started, [
      ["C:\\Windows\\System32\\reg.exe", "query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings"],
      ["C:\\Windows\\System32\\reg.exe", "query", "HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\CurrentVersion\\Internet Settings", "/v", "ProxySettingsPerUser"],
    ]);
    same("the reader never throws: reg.exe fails", readProxy({ env: { SystemRoot: "C:\\Windows" }, exec: () => { throw new Error("no reg.exe"); }, platform: "win32" }), NONE);
    same("the reader never throws: the lever names no file", readProxy({ env: { MORDECAI_PROXY_SETTINGS: path.join(dir, "none.txt") }, exec: recording, platform: "win32" }), NONE);
    // The Mac reader (#379): every sample gives its kind, address and list; with the lever it reads the file, without it it starts
    // /usr/sbin/scutil --proxy and nothing else.
    for (const [name, sample] of Object.entries(MAC_PROXY_SAMPLES)) same(`the Mac proxy reader on ${name}`, parseMacProxy(sample.text), sample.want);
    const macLever = path.join(dir, "mac.txt");
    fs.writeFileSync(macLever, MAC_PROXY_SAMPLES.exceptions.text);
    started.length = 0;
    const scutil = (file, args) => {
      started.push([file, ...args]);
      return MAC_PROXY_SAMPLES["https-on"].text;
    };
    same("the Mac reader with the lever", readProxy({ env: { MORDECAI_PROXY_SETTINGS: macLever }, exec: scutil, platform: "darwin" }), MAC_PROXY_SAMPLES.exceptions.want);
    same("the Mac reader with the lever starts no program", started, []);
    same("the Mac reader without the lever", readProxy({ env: {}, exec: scutil, platform: "darwin" }), MAC_PROXY_SAMPLES["https-on"].want);
    same("the Mac reader without the lever starts /usr/sbin/scutil --proxy", started, [["/usr/sbin/scutil", "--proxy"]]);
    same("the Mac reader never throws: scutil fails", readProxy({ env: {}, exec: () => { throw new Error("no scutil"); }, platform: "darwin" }), NONE);
    same("the Mac reader never throws: the lever names no file", readProxy({ env: { MORDECAI_PROXY_SETTINGS: path.join(dir, "none.txt") }, exec: scutil, platform: "darwin" }), NONE);
    same("another system reads none", readProxy({ env: { MORDECAI_PROXY_SETTINGS: macLever }, exec: scutil, platform: "linux" }), NONE);
    // The print command: refuses without the lever (nothing printed, a non-zero exit); with it, the answer on one line.
    const print = (env) => spawnSync(process.execPath, [module, "proxy-settings"], { encoding: "utf8", env: { ...process.env, MORDECAI_PROXY_SETTINGS: "", ...env } });
    const refused = print({});
    same("proxy-settings without the lever prints nothing and fails", [refused.status !== 0, refused.stdout, refused.stderr], [true, "", ""]);
    // The commands run on this computer, so the lever holds what this system's reader reads (#379): reg.exe's text on Windows,
    // scutil's on a Mac; any other system (the gate's Linux job) reads none.
    const hostSample = hostProxySample("leave-out", "exceptions");
    fs.writeFileSync(lever, hostSample.text);
    const printed = print({ MORDECAI_PROXY_SETTINGS: lever });
    same("proxy-settings with the lever", [printed.status, printed.stdout], [0, `${proxyLine(hostReading(hostSample))}\n`]);
    if (process.platform === "win32") same("proxy-settings with the lever, on Windows", printed.stdout, "proxy http://proxy.fabrikam.example:8080 .corp.fabrikam.example,intranet,192.168.40.7\n");
    fs.writeFileSync(lever, hostProxySample("inject-command", "inject-command").text);
    const injected = print({ MORDECAI_PROXY_SETTINGS: lever });
    same("proxy-settings on an injection sample", [injected.status, injected.stdout, injected.stderr], [0, "none\n", ""]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // The causes: npm's network codes (and EPERM or EACCES on connect or getaddrinfo) are network, E407 proxy-refused, E403 refused (#331 gave the other codes their causes).
  for (const code of ["ECONNRESET", "ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT", "ERR_SOCKET_TIMEOUT", "EAI_FAIL", "EAI_AGAIN", "ENETUNREACH", "EHOSTUNREACH", "ECONNABORTED", "FETCH_ERROR"]) {
    same(`npmCause(${code})`, npmCause(code), "network");
  }
  for (const [code, syscall, cause] of [["EPERM", "connect", "network"], ["EACCES", "getaddrinfo", "network"], ["EPERM", "open", "files"], ["EACCES", "", "files"], ["E407", "", "proxy-refused"], ["E403", "", "refused"]]) {
    same(`npmCause(${code}, ${syscall || "no syscall"})`, npmCause(code, syscall), cause);
  }
  const ci = ["ci", "--prefix", "C:\\Users\\ana\\AppData\\Local\\MordecaiSetup", "--no-fund", "--no-audit", "--ignore-scripts"];
  for (const [name, cause] of [["ENOTFOUND", "network"], ["ECONNRESET", "network"], ["EPERM_CONNECT", "network"], ["E407", "proxy-refused"]]) {
    same(`npm 11 log for ${name}`, npmLogSaid(npmDebugLogText(ci, NPM_SAMPLES[name])).cause, cause);
    same(`npm's error text for ${name}`, npmLogSaid(npmErrorText(NPM_SAMPLES[name])).cause, cause);
  }
  same("NPM_CAUSES' rows", Object.keys(NPM_CAUSES), ["certificate", "network", "proxy-refused", "held-back", "sign-in", "refused", "files", "blocked", "disk", "source-error", "integrity"]);

  // The run's own proxy: only the host and port; a user name and password are dropped when the value is parsed.
  for (const [value, want] of [
    ["http://proxy.fabrikam.example:8080", { address: "http://proxy.fabrikam.example:8080", credentials: false }],
    ["http://user:secret@proxy.fabrikam.example:8080/", { address: "http://proxy.fabrikam.example:8080", credentials: true }],
    ["proxy.fabrikam.example:3128", { address: "http://proxy.fabrikam.example:3128", credentials: false }],
    ["https://PROXY.Fabrikam.example:443", { address: "http://proxy.fabrikam.example:443", credentials: false }],
    ["http://proxy.fabrikam.example", { address: "", credentials: false }],
    ["p&echo x:8080", { address: "", credentials: false }],
    ["", { address: "", credentials: false }],
  ]) same(`the run's proxy ${JSON.stringify(value)}`, runProxy(value), want);

  // The retry rule: a table of program, cause, run environment and reading, with the variables and lines each answers.
  const PROXY = "http://127.0.0.1:8080";
  const reading = (address, leaveOut = []) => ({ kind: "proxy", address, leaveOut });
  const SCRIPT = { kind: "script", address: "", leaveOut: [] };
  const R = reading(PROXY);
  const SOURCE = reading(PROXY, ["packages.contoso.invalid"]);
  const LOOPBACK = "localhost,127.0.0.1,::1";
  const HANDED_ON = { HTTPS_PROXY: PROXY, HTTP_PROXY: PROXY, NO_PROXY: LOOPBACK, NODE_USE_ENV_PROXY: "1" };
  const CREDENTIALS = "http://user:secret@proxy.example:8080";
  const proxyVars = { HTTPS_PROXY: PROXY, HTTP_PROXY: PROXY, NO_PROXY: LOOPBACK, NODE_USE_ENV_PROXY: "1" };
  const rows = [
    ["npm, network, the computer's proxy", "npm", "network", {}, R, {}, { vars: { ...proxyVars, NODE_OPTIONS: TRUST_OPTION }, says: [INSTALLER_RETRY_LINE, TRUST_ADD_ON] }],
    ["npm, network, already trusting", "npm", "network", { NODE_OPTIONS: TRUST_OPTION }, R, {}, { vars: proxyVars, says: [INSTALLER_RETRY_LINE] }],
    ["npm, network, no proxy setting (a plain reset)", "npm", "network", {}, NO_PROXY_READING, {}, null],
    ["npm, network, a proxy script", "npm", "network", {}, SCRIPT, {}, null],
    ["npm, proxy-refused, the run's proxy is the computer's", "npm", "proxy-refused", { HTTPS_PROXY: PROXY }, R, {}, null],
    ["npm, proxy-refused, a stale HTTPS_PROXY", "npm", "proxy-refused", { HTTPS_PROXY: "http://old-proxy.fabrikam.example:3128" }, R, {}, { vars: { ...proxyVars, NODE_OPTIONS: TRUST_OPTION }, says: [INSTALLER_RETRY_LINE, TRUST_ADD_ON] }],
    ["npm, network, the run's NO_PROXY kept", "npm", "network", { NO_PROXY: "intranet.fabrikam.example" }, R, {}, { vars: { ...proxyVars, NO_PROXY: `${LOOPBACK},intranet.fabrikam.example`, NODE_OPTIONS: TRUST_OPTION }, says: [INSTALLER_RETRY_LINE, TRUST_ADD_ON] }],
    ["npm, network, the hand-on and a company source left out", "npm", "network", HANDED_ON, SOURCE, {}, { vars: { NO_PROXY: `${LOOPBACK},packages.contoso.invalid`, NODE_OPTIONS: TRUST_OPTION }, says: [LEAVE_OUT_LINE, TRUST_ADD_ON] }],
    ["npm, network, the hand-on, nothing to leave out", "npm", "network", HANDED_ON, R, {}, null],
    ["npm, network, ALL_PROXY only (npm doesn't use it)", "npm", "network", { ALL_PROXY: PROXY }, R, {}, { vars: { ...proxyVars, NODE_OPTIONS: TRUST_OPTION }, says: [INSTALLER_RETRY_LINE, TRUST_ADD_ON] }],
    ["git, network, ALL_PROXY only (Git uses it)", "git", "network", { ALL_PROXY: PROXY }, R, {}, null],
    ["tool, network, HTTPS_PROXY the tool isn't using", "tool", "network", { HTTPS_PROXY: "http://proxy.fabrikam.example:8080" }, NO_PROXY_READING, {}, { vars: { NO_PROXY: LOOPBACK, NODE_USE_ENV_PROXY: "1", NODE_OPTIONS: TRUST_OPTION }, says: [TOOL_PROXY_LINE, TRUST_ADD_ON] }],
    ["tool, network, HTTPS_PROXY with a user name and password", "tool", "network", { HTTPS_PROXY: CREDENTIALS }, NO_PROXY_READING, {}, null],
    ["npm, network, HTTPS_PROXY with a user name, the same address", "npm", "network", { HTTPS_PROXY: CREDENTIALS }, reading("http://proxy.example:8080"), {}, null],
    ["tool, network, before a sign-in", "tool", "network", {}, R, { signIn: true }, { vars: { ...proxyVars, NODE_OPTIONS: TRUST_OPTION }, says: [INSTALLER_RETRY_LINE, TRUST_ADD_ON, SIGN_IN_AGAIN_LINE] }],
    ["npm, certificate, with the computer's proxy", "npm", "certificate", {}, R, {}, { vars: { ...proxyVars, NODE_OPTIONS: TRUST_OPTION }, says: [RETRY_LINE, PROXY_ADD_ON] }],
    ["npm, certificate, no proxy setting", "npm", "certificate", {}, NO_PROXY_READING, {}, { vars: { NODE_OPTIONS: TRUST_OPTION }, says: [RETRY_LINE] }],
    ["git, certificate", "git", "certificate", {}, R, {}, null],
    ["npm, unknown", "npm", "unknown", {}, R, {}, null],
  ];
  const CAUSES = ["certificate", "network", "proxy-refused"];
  for (const [what, program, cause, env, read, more, want] of rows) {
    const got = retryEnv(program, env, { cause, reading: read, platform: "win32", ...more });
    same(`retry-env: ${what}`, got, want);
    if (/secret|user:/.test(JSON.stringify(got))) failures.push(`self-test: retry-env (${what}) shows a user name or password: ${JSON.stringify(got)}`);
    if (!got) continue;
    // The invariant: after the answer, asking again for any program and cause gives no retry.
    const after = { ...env, ...got.vars };
    for (const again of ["npm", "tool", "git", "curl"]) {
      for (const c of CAUSES) {
        const more2 = retryEnv(again, after, { cause: c, reading: read, platform: "win32" });
        if (more2) failures.push(`self-test: after retry-env (${what}), ${again} ${c} still answers ${JSON.stringify(more2)}`);
      }
    }
  }
  // On a Mac (#379) a retry sets the lower-case spellings too (npm, curl and Git read either; a Mac keeps them apart), in
  // RETRY_NAMES_MAC's order; NODE_USE_ENV_PROXY and NODE_OPTIONS have one spelling. The invariant holds there too.
  const macProxyVars = { HTTPS_PROXY: PROXY, https_proxy: PROXY, HTTP_PROXY: PROXY, http_proxy: PROXY, NO_PROXY: LOOPBACK, no_proxy: LOOPBACK, NODE_USE_ENV_PROXY: "1" };
  const macRows = [
    ["npm, network, the Mac's proxy", "npm", "network", {}, R, { vars: { ...macProxyVars, NODE_OPTIONS: TRUST_OPTION }, says: [INSTALLER_RETRY_LINE, TRUST_ADD_ON] }],
    ["npm, network, a stale lower-case https_proxy", "npm", "network", { https_proxy: "http://old-proxy.fabrikam.example:3128" }, R, { vars: { ...macProxyVars, NODE_OPTIONS: TRUST_OPTION }, says: [INSTALLER_RETRY_LINE, TRUST_ADD_ON] }],
    ["npm, network, the run's lower-case no_proxy kept", "npm", "network", { no_proxy: "intranet.fabrikam.example" }, R, { vars: { ...macProxyVars, NO_PROXY: `${LOOPBACK},intranet.fabrikam.example`, no_proxy: `${LOOPBACK},intranet.fabrikam.example`, NODE_OPTIONS: TRUST_OPTION }, says: [INSTALLER_RETRY_LINE, TRUST_ADD_ON] }],
    ["npm, network, already through the Mac's proxy in both spellings", "npm", "network", { ...macProxyVars, NODE_OPTIONS: TRUST_OPTION }, R, null],
    ["npm, network, a proxy script", "npm", "network", {}, SCRIPT, null],
    ["npm, certificate, no proxy setting", "npm", "certificate", {}, NO_PROXY_READING, { vars: { NODE_OPTIONS: TRUST_OPTION }, says: [RETRY_LINE] }],
  ];
  for (const [what, program, cause, env, read, want] of macRows) {
    const got = retryEnv(program, env, { cause, reading: read, platform: "darwin" });
    same(`retry-env on a Mac: ${what}`, got, want);
    if (got) same(`retry-env on a Mac: ${what}, in RETRY_NAMES_MAC's order`, Object.keys(got.vars), RETRY_NAMES_MAC.filter((name) => name in got.vars));
    if (!got) continue;
    const after = { ...env, ...got.vars };
    for (const again of ["npm", "tool", "git", "curl"]) {
      for (const c of CAUSES) {
        const more2 = retryEnv(again, after, { cause: c, reading: read, platform: "darwin" });
        if (more2) failures.push(`self-test: after retry-env on a Mac (${what}), ${again} ${c} still answers ${JSON.stringify(more2)}`);
      }
    }
  }
  same("the names a Mac shell applies", [...RETRY_NAMES_MAC], ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy", "NO_PROXY", "no_proxy", "NODE_USE_ENV_PROXY", "NODE_OPTIONS"]);

  // The Mac's curl fetches (#383): the Update icon's fetch of the getter and setup's Git Credential Manager download. curl's exit code
  // is the cause (a connection code is network, any other none), the retry says the icon's own line for the icon and the installer's
  // for the download, and each stop follows the stop choice: the proxy paragraph through a proxy, the script one with a script, else
  // today's words.
  for (const [code, want] of [["5", "network"], ["6", "network"], ["7", "network"], ["28", "network"], ["56", "network"], ["22", ""], ["35", ""], ["60", ""], ["0", ""], ["", ""], ["7x", ""], [" 7 ", "network"]]) {
    same(`curlCause(${JSON.stringify(code)})`, curlCause(code), want);
  }
  // Through a proxy, curl 8 with --fail ends a proxy's refusal of the tunnel (403, 407) with 22, and an inspecting proxy's broken
  // handshake or empty answer with 35 or 52: each is the proxy stop, as the three Windows shells say it after their retry.
  same("CURL_PROXY_STOP_CODES", [...CURL_PROXY_STOP_CODES], ["5", "6", "7", "22", "28", "35", "52", "56"]);
  for (const [code, proxy, want] of [["22", PROXY, "network"], ["35", PROXY, "network"], ["52", PROXY, "network"], ["7", PROXY, "network"], ["60", PROXY, ""], ["0", PROXY, ""], ["22", "", ""], ["7", "", "network"], [" 22 ", PROXY, "network"]]) {
    same(`curlStopCause(${JSON.stringify(code)}, ${proxy ? "through a proxy" : "no proxy"})`, curlStopCause(code, runProxy(proxy)), want);
  }
  same("retry-env curl for the Mac Update icon: its own line, then the trust add-on", retryEnv("curl", {}, { cause: "network", reading: R, platform: "darwin", updateIcon: true }),
    { vars: { ...macProxyVars, NODE_OPTIONS: TRUST_OPTION }, says: [UPDATE_ICON_WORDS.retry, TRUST_ADD_ON] });
  same("retry-env curl for the Mac's Git Credential Manager download: the installer's line", retryEnv("curl", {}, { cause: "network", reading: R, platform: "darwin" }),
    { vars: { ...macProxyVars, NODE_OPTIONS: TRUST_OPTION }, says: [INSTALLER_RETRY_LINE, TRUST_ADD_ON] });
  same("retry-env curl for the Mac Update icon, no proxy setting: no retry", retryEnv("curl", {}, { cause: "network", reading: NO_PROXY_READING, platform: "darwin", updateIcon: true }), null);
  same("retry-env curl for the Mac Update icon, a proxy script: no retry", retryEnv("curl", {}, { cause: "network", reading: SCRIPT, platform: "darwin", updateIcon: true }), null);
  same("retry-env curl for the Mac Update icon, already through the Mac's proxy: no retry", retryEnv("curl", { ...macProxyVars, NODE_OPTIONS: TRUST_OPTION }, { cause: "network", reading: R, platform: "darwin", updateIcon: true }), null);
  same("retry-env npm with the update-icon word keeps the installer's line", retryEnv("npm", {}, { cause: "network", reading: R, platform: "darwin", updateIcon: true })?.says, [INSTALLER_RETRY_LINE, TRUST_ADD_ON]);
  const ICON_WORDS = {
    retry: "The Mac couldn't connect to GitHub directly. This Mac is set to use a proxy, as your browser does, so the update tries once more through it.",
    first: "Couldn't download the Mordecai updater.",
    connection: "Check your internet connection and try again.",
    proxy: "This Mac is set to use a proxy, and the connection through it failed. This is for your IT admin: the proxy may ask for a sign-in, which setup can't give, or it may block GitHub. Show them the curl line above.",
    script: "This Mac finds its proxy through a proxy script, which setup can't read. This is for your IT admin: ask them to put the proxy's address in the HTTPS_PROXY setting for your account.",
  };
  same("UPDATE_ICON_WORDS", { ...UPDATE_ICON_WORDS }, ICON_WORDS);
  for (const [name, text] of Object.entries(UPDATE_ICON_WORDS)) if (!/^[\x20-\x7e]*$/.test(text)) failures.push(`self-test: UPDATE_ICON_WORDS.${name} must be plain ASCII`);
  const TODAY_ICON = "Couldn't download the Mordecai updater. Check your internet connection and try again.";
  const MAC_RUN_PROXY = { HTTPS_PROXY: PROXY, https_proxy: PROXY };
  for (const [what, code, env, read, want] of [
    ["no proxy setting: today's words byte for byte", "7", {}, NO_PROXY_READING, TODAY_ICON],
    ["a proxy script", "7", {}, SCRIPT, `${ICON_WORDS.first} ${ICON_WORDS.script}`],
    ["through the Mac's proxy, after the retry", "7", MAC_RUN_PROXY, R, `${ICON_WORDS.first} ${ICON_WORDS.proxy}`],
    ["the run's own lower-case proxy, a broken connection", "56", { https_proxy: PROXY }, NO_PROXY_READING, `${ICON_WORDS.first} ${ICON_WORDS.proxy}`],
    ["the run's ALL_PROXY (curl uses it)", "28", { ALL_PROXY: PROXY }, NO_PROXY_READING, `${ICON_WORDS.first} ${ICON_WORDS.proxy}`],
    ["a proxy that refused the tunnel (22), through the Mac's proxy", "22", MAC_RUN_PROXY, R, `${ICON_WORDS.first} ${ICON_WORDS.proxy}`],
    ["a certificate code, through a proxy", "60", MAC_RUN_PROXY, R, TODAY_ICON],
    ["an HTTP failure (22), no proxy, a proxy script", "22", {}, SCRIPT, TODAY_ICON],
    ["not a connection code, a proxy script", "35", {}, SCRIPT, TODAY_ICON],
    ["no code", "", {}, SCRIPT, TODAY_ICON],
  ]) same(`updateIconStop: ${what}`, updateIconStop(code, { env, reading: read }), want);
  const GCM_FIRST = "Couldn't download Git Credential Manager from GitHub.";
  const GCM_DETAIL = "the curl line in the Terminal window";
  for (const [what, code, env, read, want] of [
    ["no proxy setting: today's download stop", "7", {}, NO_PROXY_READING, gcmStop("mac", "download")],
    ["a proxy script", "6", {}, SCRIPT, `${GCM_FIRST} ${scriptSentence(GCM_DETAIL)}`],
    ["through the Mac's proxy, after the retry", "7", MAC_RUN_PROXY, R, `${GCM_FIRST} ${proxySentence("GitHub", GCM_DETAIL)}`],
    ["a proxy that refused the tunnel (22), through the Mac's proxy", "22", MAC_RUN_PROXY, R, `${GCM_FIRST} ${proxySentence("GitHub", GCM_DETAIL)}`],
    ["a certificate code, through a proxy", "60", MAC_RUN_PROXY, R, gcmStop("mac", "download")],
    ["no code, a proxy script", "", {}, SCRIPT, gcmStop("mac", "download")],
  ]) same(`gcmDownloadStop: ${what}`, gcmDownloadStop(code, { env, reading: read }), want);
  same("the Mac download stop today starts with the proxy stops' first sentence", gcmStop("mac", "download").startsWith(`${GCM_FIRST} `), true);
  for (const stop of [updateIconStop("7", { env: { HTTPS_PROXY: CREDENTIALS }, reading: NO_PROXY_READING }), gcmDownloadStop("7", { env: { HTTPS_PROXY: CREDENTIALS }, reading: NO_PROXY_READING })]) {
    for (const secret of ["user", "secret", "proxy.example", "8080"]) if (stop.includes(secret)) failures.push(`self-test: a Mac curl stop shows ${secret}: ${stop}`);
  }
  // The words, exactly, in plain ASCII.
  const WORDS = {
    INSTALLER_RETRY_LINE: [INSTALLER_RETRY_LINE, "Setup couldn't connect directly. This computer is set to use a proxy, as your browser does, so setup tries once more through it, and uses it for the rest of this run."],
    LEAVE_OUT_LINE: [LEAVE_OUT_LINE, "Setup tries once more and leaves out of the proxy the addresses this computer leaves out, as your browser does."],
    TOOL_PROXY_LINE: [TOOL_PROXY_LINE, "Microsoft's setup tool doesn't use the proxy in the HTTPS_PROXY setting by itself, so setup tries once more and tells it to, for the rest of this run."],
    TRUST_ADD_ON: [TRUST_ADD_ON, "For the rest of this run it also trusts the certificates this computer already trusts, as your browser does."],
    PROXY_ADD_ON: [PROXY_ADD_ON, "It also goes through the proxy this computer is set to use, as your browser does."],
    proxySentence: [proxySentence("<site>", "<detail>"), "This computer is set to use a proxy, and the connection through it failed. This is for your IT admin: the proxy may ask for a sign-in, which setup can't give, or it may block <site>. Show them <detail>."],
    scriptSentence: [scriptSentence("<detail>"), "This computer finds its proxy through a proxy script, which setup can't read. This is for your IT admin: ask them to put the proxy's address in the HTTPS_PROXY setting for your account. Show them <detail>."],
  };
  for (const [what, [got, want]] of Object.entries(WORDS)) {
    same(`the words: ${what}`, got, want);
    if (!/^[\x20-\x7e]*$/.test(got)) failures.push(`self-test: ${what} must be plain ASCII (the Windows scripts show them)`);
  }
  same("ROUTE_WORDS", ROUTE_WORDS, { ps: "the black window", node: "this window", mac: "the Terminal window" });

  // The stop choice, row by row: a certificate cause, a proxy that refused, a connection that failed through the run's proxy, one
  // that failed with no proxy where the computer finds its proxy through a script, and anything else (the stop's own words).
  for (const [what, cause, used, read, want] of [
    ["certificate", "certificate", "", R, "certificate"],
    ["a proxy refused", "proxy-refused", "", NO_PROXY_READING, "proxy"],
    ["network through the run's proxy", "network", PROXY, NO_PROXY_READING, "proxy"],
    ["network through the run's proxy, a script (node-fallback-script-*)", "network", PROXY, SCRIPT, "proxy"],
    ["network, no proxy, a script", "network", "", SCRIPT, "script"],
    ["network, no proxy, no setting", "network", "", NO_PROXY_READING, ""],
    ["network, no proxy, a manual setting", "network", "", R, ""],
    ["unknown, through a proxy", "unknown", PROXY, SCRIPT, ""],
  ]) same(`stopChoice: ${what}`, stopChoice(cause, { used: runProxy(used), reading: read }), want);

  // The Node.js download's stop and retry at the Module seam (#384): no harness run can reach its script stop (that needs a first try
  // with no proxy of the run's own, which would reach nodejs.org), so the Module proves it here, on both routes. A reader that says
  // script gives no retry and the script stop; the run's own proxy (node-fallback-script-*'s held port) the proxy stop; a code that
  // isn't a connection code, or no proxy setting, the download's own words ("").
  const HELD = { HTTPS_PROXY: "http://127.0.0.1:9" };
  for (const route of ["ps", "node"]) {
    for (const [what, code, env, read, want] of [
      ["a connection code, no proxy of the run's own, a script", "7", {}, SCRIPT, nodeDownloadStop("script", route, "24")],
      ["a connection code through the run's own proxy, a script", "7", HELD, SCRIPT, nodeDownloadStop("proxy", route, "24")],
      ["a connection code through the run's ALL_PROXY, a script", "28", { ALL_PROXY: PROXY }, SCRIPT, nodeDownloadStop("proxy", route, "24")],
      ["a connection code, no proxy, no setting", "7", {}, NO_PROXY_READING, ""],
      ["a connection code, no proxy, a manual setting", "56", {}, R, ""],
      ["an HTTP failure, a script", "22", {}, SCRIPT, ""],
      ["a certificate code, a script", "60", {}, SCRIPT, ""],
    ]) same(`the Node.js download's stop (${route}): ${what}`, nodeDownloadProxyStop(route, code, { env, reading: read, floor: "24" }), want);
  }
  same("the Node.js download's stop: the script stop is NODE_DOWNLOAD_PROXY_WORDS' with the script sentence", nodeDownloadProxyStop("ps", "7", { reading: SCRIPT, floor: "24" }), `${NODE_DOWNLOAD_PROXY_WORDS.lead} ${scriptSentence(NODE_DOWNLOAD_PROXY_WORDS.detail.ps)} ${NODE_DOWNLOAD_PROXY_WORDS.also.replace("<floor>", "24")}`);
  same("the Node.js download's retry: none when the reader says script", retryEnv("curl", {}, { cause: "network", reading: SCRIPT }), null);

  // npm's stop: "Couldn't download <what>. " then the sentence with npm's package source and the route's window word; with no proxy
  // situation, today's words byte for byte.
  const toolWhat = "Microsoft's setup tool (@microsoft/cmr-cli@1.1.0)";
  const npmDetail = (route) => `the lines starting with "npm error" in ${ROUTE_WORDS[route]}`;
  const offline = npmErrorText(NPM_SAMPLES.ENOTFOUND);
  same("npm-stop ps, network through the run's proxy", npmStop("ps", "tool", { spec: "@microsoft/cmr-cli@1.1.0", errors: offline, env: { HTTPS_PROXY: PROXY }, reading: R }),
    `Couldn't download ${toolWhat}. ${proxySentence("npm's package source", npmDetail("ps"))}\r\n\r\nnpm said: getaddrinfo ENOTFOUND <address> (ENOTFOUND)`);
  same("npm-stop node, a proxy that asks for a sign-in", npmStop("node", "app", { errors: npmErrorText(NPM_SAMPLES.E407), env: {}, reading: NO_PROXY_READING }),
    `Couldn't download the parts the app is built from. ${proxySentence("npm's package source", npmDetail("node"))}\n\nnpm said: E407`);
  same("npm-stop mac, network through the run's proxy", npmStop("mac", "app", { errors: offline, env: { https_proxy: PROXY }, reading: NO_PROXY_READING }),
    `Couldn't download the parts the app is built from. ${proxySentence("npm's package source", npmDetail("mac"))}\n\nnpm said: getaddrinfo ENOTFOUND <address> (ENOTFOUND)`);
  same("npm-stop ps, network, a proxy script", npmStop("ps", "app", { errors: offline, env: {}, reading: SCRIPT }),
    `Couldn't download the parts the app is built from. ${scriptSentence(npmDetail("ps"))}\r\n\r\nnpm said: getaddrinfo ENOTFOUND <address> (ENOTFOUND)`);
  same("npm-stop ps, network, no proxy setting: today's words", npmStop("ps", "app", { errors: offline, env: {}, reading: NO_PROXY_READING }),
    `Couldn't download the parts the app is built from. Check your internet connection, or ask your IT admin whether a proxy is in the way. The lines starting with "npm error" in the black window say what went wrong.\r\n\r\nnpm said: getaddrinfo ENOTFOUND <address> (ENOTFOUND)`);
  same("npm-stop node, a company source, network, no proxy: the source named", npmStop("node", "tool", { spec: "x@1.0.0", errors: offline, env: {}, reading: NO_PROXY_READING, ask: () => "https://npm.fabrikam.example/feed/" }),
    `Couldn't download Microsoft's setup tool (x@1.0.0). This computer couldn't reach your organization's package source (npm.fabrikam.example).\nCheck your internet connection or VPN, or ask your IT admin whether a proxy is in the way. The lines starting with "npm error" in this window say what went wrong.\n\nnpm said: getaddrinfo ENOTFOUND <address> (ENOTFOUND)`);
  same("npm-stop ps, certificate through a proxy stays the certificate stop", npmStop("ps", "app", { errors: npmErrorText(NPM_SAMPLES.SELF_SIGNED_CERT_IN_CHAIN), env: { HTTPS_PROXY: PROXY }, reading: R }).includes("NODE_EXTRA_CA_CERTS"), true);
  // No stop holds the proxy's address, a user name or a password.
  const withUser = npmStop("ps", "app", { errors: offline, env: { HTTPS_PROXY: CREDENTIALS }, reading: NO_PROXY_READING });
  for (const secret of ["user", "secret", "proxy.example", "8080", "127.0.0.1"]) if (withUser.includes(secret)) failures.push(`self-test: npm's proxy stop shows ${secret}: ${withUser}`);

  // Setup's upload (#382): Git's cause as the retry reads it (gitNetworkCause: unreachable is network, a proxy that refused or asked for
  // a sign-in proxy-refused, anything else none), and the upload's stop by the stop choice: "Couldn't upload your copy to Microsoft. ",
  // the proxy or script sentence with Git's upload and "the line below", the rerun sentence, then "Git said:" and the cleaned line.
  // Git uses HTTPS_PROXY, else ALL_PROXY. With no proxy situation, today's words byte for byte. The lines are Git 2.51's.
  const GIT_UNREACHABLE = "fatal: unable to access 'https://git.fake-ms.invalid/abc.git/': Failed to connect to 127.0.0.1 port 1 after 2012 ms: Could not connect to server\n";
  const GIT_407 = "fatal: unable to access 'https://git.fake-ms.invalid/abc.git/': CONNECT tunnel failed, response 407\n";
  const GIT_OTHER = "fatal: Authentication failed for 'https://git.fake-ms.invalid/abc.git/'\n";
  same("gitNetworkCause: couldn't connect", gitNetworkCause(GIT_UNREACHABLE), "network");
  same("gitNetworkCause: a proxy asked for a sign-in", gitNetworkCause(GIT_407), "proxy-refused");
  same("gitNetworkCause: a refused sign-in", gitNetworkCause(GIT_OTHER), "");
  same("gitNetworkCause: nothing", gitNetworkCause(""), "");
  const UPLOAD_STOPPED = "Couldn't upload your copy to Microsoft.";
  const RERUN = "Running setup again asks no question it already asked: it builds the app again, then uploads.";
  const SAID_UNREACHABLE = "Git said: fatal: unable to access '<address>': Failed to connect to <address> port 1 after 2012 ms: Could not connect to server";
  const SAID_407 = "Git said: fatal: unable to access '<address>': CONNECT tunnel failed, response 407";
  const UPLOAD_PROXY = proxySentence("Git's upload to Microsoft", "the line below");
  const UPLOAD_TODAY = "This computer couldn't reach Microsoft to upload. Check the network, or ask your IT admin whether it lets Git upload to Microsoft.";
  const noScriptRead = () => {
    throw new Error("the stop read the computer's proxy when the run already used one");
  };
  for (const [what, text, env, read, want] of [
    ["a proxy asked for a sign-in", GIT_407, {}, NO_PROXY_READING, `${UPLOAD_STOPPED} ${UPLOAD_PROXY} ${RERUN} ${SAID_407}`],
    ["couldn't connect through the run's HTTPS_PROXY", GIT_UNREACHABLE, { HTTPS_PROXY: PROXY }, noScriptRead, `${UPLOAD_STOPPED} ${UPLOAD_PROXY} ${RERUN} ${SAID_UNREACHABLE}`],
    ["couldn't connect through the run's ALL_PROXY", GIT_UNREACHABLE, { ALL_PROXY: PROXY }, noScriptRead, `${UPLOAD_STOPPED} ${UPLOAD_PROXY} ${RERUN} ${SAID_UNREACHABLE}`],
    ["couldn't connect, no proxy, a proxy script", GIT_UNREACHABLE, {}, SCRIPT, `${UPLOAD_STOPPED} ${scriptSentence("the line below")} ${RERUN} ${SAID_UNREACHABLE}`],
    ["couldn't connect, no proxy, a manual setting no retry used", GIT_UNREACHABLE, {}, R, `${UPLOAD_STOPPED} ${UPLOAD_TODAY} ${RERUN} ${SAID_UNREACHABLE}`],
    ["couldn't connect, no proxy setting: today's words", GIT_UNREACHABLE, {}, NO_PROXY_READING, `${UPLOAD_STOPPED} ${UPLOAD_TODAY} ${RERUN} ${SAID_UNREACHABLE}`],
    ["couldn't connect, a user name in HTTPS_PROXY", GIT_UNREACHABLE, { HTTPS_PROXY: CREDENTIALS }, noScriptRead, `${UPLOAD_STOPPED} ${UPLOAD_PROXY} ${RERUN} ${SAID_UNREACHABLE}`],
  ]) same(`uploadStop: ${what}`, uploadStop(text, "", { env, reading: read }), want);
  // Without a run environment and with no proxy setting (the lint's other fixtures), the stop is today's. Every fixture names its
  // reading: the default reads the real computer's proxy.
  same("uploadStop: no run environment", uploadStop(GIT_UNREACHABLE, "", { reading: NO_PROXY_READING }), `${UPLOAD_STOPPED} ${UPLOAD_TODAY} ${RERUN} ${SAID_UNREACHABLE}`);
  same("the names a shell applies", [...RETRY_NAMES], ["HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY", "NODE_USE_ENV_PROXY", "NODE_OPTIONS"]);
  // The command: the cause as a word, the lever's settings.
  const leverDir = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-retry-"));
  try {
    const lever = path.join(leverDir, "manual.txt");
    const sample = hostProxySample("manual", "https-on");
    fs.writeFileSync(lever, sample.text);
    const run = spawnSync(process.execPath, [module, "retry-env", "npm", "network"], { encoding: "utf8", env: { ...process.env, ...PROXY_FREE_ENV, NODE_OPTIONS: "", MORDECAI_PROXY_SETTINGS: lever } });
    const want = retryEnv("npm", {}, { cause: "network", reading: hostReading(sample) });
    same("setup-check.mjs retry-env npm network", [run.status, run.stdout], want ? [0, [...Object.entries(want.vars).map(([n, v]) => `${n}=${v}`), ...want.says, ""].join("\n")] : [1, ""]);
    // retry-env git reads Git's error stream on standard input for the cause (gitNetworkCause): the run's proxy a closed port, the
    // computer's another, so the upload tries once more through the computer's; a proxy that refused through the computer's own proxy,
    // or any cause but a network one, gives no retry (nothing printed, exit 1).
    const gitRun = (input, env) => spawnSync(process.execPath, [module, "retry-env", "git"], { input, encoding: "utf8", env: { ...process.env, ...PROXY_FREE_ENV, NODE_OPTIONS: "", MORDECAI_PROXY_SETTINGS: lever, ...env } });
    const held = "http://127.0.0.1:1";
    const gitWant = retryEnv("git", { HTTPS_PROXY: held, HTTP_PROXY: held }, { cause: "network", reading: hostReading(sample) });
    const viaHeld = gitRun(GIT_UNREACHABLE, { HTTPS_PROXY: held, HTTP_PROXY: held });
    same("setup-check.mjs retry-env git, couldn't connect", [viaHeld.status, viaHeld.stdout], gitWant ? [0, [...Object.entries(gitWant.vars).map(([n, v]) => `${n}=${v}`), ...gitWant.says, ""].join("\n")] : [1, ""]);
    if (process.platform === "win32") {
      same("setup-check.mjs retry-env git, couldn't connect, on Windows", viaHeld.stdout,
        `HTTPS_PROXY=http://proxy.fabrikam.example:8080\nHTTP_PROXY=http://proxy.fabrikam.example:8080\nNO_PROXY=${LOOPBACK}\nNODE_USE_ENV_PROXY=1\nNODE_OPTIONS=${TRUST_OPTION}\n${INSTALLER_RETRY_LINE}\n${TRUST_ADD_ON}\n`);
    }
    const computers = hostReading(sample).address;
    const already = gitRun(GIT_407, computers ? { HTTPS_PROXY: computers, HTTP_PROXY: computers, NO_PROXY: LOOPBACK, NODE_USE_ENV_PROXY: "1", NODE_OPTIONS: TRUST_OPTION } : {});
    same("setup-check.mjs retry-env git, refused through the computer's proxy", [already.status, already.stdout], [1, ""]);
    const signIn = gitRun(GIT_OTHER, { HTTPS_PROXY: held });
    same("setup-check.mjs retry-env git, a refused sign-in", [signIn.status, signIn.stdout], [1, ""]);
    // curl names its exit code (#383): a connection code asks the rule, any other code is no retry; update-icon says the icon's line.
    const curlRun = (...args) => spawnSync(process.execPath, [module, ...args], { encoding: "utf8", env: { ...process.env, ...PROXY_FREE_ENV, NODE_OPTIONS: "", MORDECAI_PROXY_SETTINGS: lever } });
    const iconWant = retryEnv("curl", {}, { cause: "network", reading: hostReading(sample), updateIcon: true });
    same("setup-check.mjs retry-env curl 7 update-icon", [curlRun("retry-env", "curl", "7", "update-icon").status, curlRun("retry-env", "curl", "7", "update-icon").stdout], iconWant ? [0, [...Object.entries(iconWant.vars).map(([n, v]) => `${n}=${v}`), ...iconWant.says, ""].join("\n")] : [1, ""]);
    same("setup-check.mjs retry-env curl 22 update-icon: not a connection code, no retry", [curlRun("retry-env", "curl", "22", "update-icon").status, curlRun("retry-env", "curl", "22", "update-icon").stdout], [1, ""]);
    same("setup-check.mjs curl-stop update-icon 22: today's words", curlRun("curl-stop", "update-icon", "22").stdout, "Couldn't download the Mordecai updater. Check your internet connection and try again.\n");
    if (process.platform === "win32") {
      same("setup-check.mjs retry-env npm network, on Windows", run.stdout,
        `HTTPS_PROXY=http://proxy.fabrikam.example:8080\nHTTP_PROXY=http://proxy.fabrikam.example:8080\nNO_PROXY=${LOOPBACK}\nNODE_USE_ENV_PROXY=1\nNODE_OPTIONS=${TRUST_OPTION}\n${INSTALLER_RETRY_LINE}\n${TRUST_ADD_ON}\n`);
    }
  } finally {
    fs.rmSync(leverDir, { recursive: true, force: true });
  }
  return failures;
}

// ---- The rules, and the setup Module's npm pieces, proven every run ----

// npm's stop as a route's window or dialog shows it: the Module returns the paragraphs, npmStopText joins them for the route.
const npmStop = (route, kind, options) => npmStopText(route, npmStopParagraphs(route, kind, options));

/** The failures of the network rules on this repository (`files`: the installer files; `harness`: the harness files), and of their fixtures. */
export function networkFailures(app, files, harness) {
  const failures = [];
  let fixtures = 0;
  const expect = (what, got, count) => {
    fixtures++;
    if (got.length !== count) failures.push(`self-test: ${what}: expected ${count} problem(s), got ${got.length}: ${JSON.stringify(got)}`);
  };
  const same = (what, got, want) => {
    fixtures++;
    if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`self-test: ${what}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
  };

  // The cause table: the six trust codes are its certificate row, every other code is unknown.
  same("the certificate trust codes", [...CERTIFICATE_CODES], ["SELF_SIGNED_CERT_IN_CHAIN", "DEPTH_ZERO_SELF_SIGNED_CERT", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "UNABLE_TO_GET_ISSUER_CERT", "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "CERT_UNTRUSTED"]);
  same("NPM_CAUSES' certificate row is the trust codes", NPM_CAUSES.certificate, CERTIFICATE_CODES);
  for (const code of ["CERT_HAS_EXPIRED", "ERR_TLS_CERT_ALTNAME_INVALID", ""]) same(`npmCause(${code || "no code"})`, npmCause(code), "unknown");

  // Reading npm's log: npm 11's lines for each trust code, with Node.js's hint and without it, give the same line; other codes and
  // a log with no code give unknown. The error text (the relay's) reads the same.
  const ci = ["ci", "--prefix", "C:\\Users\\ana\\AppData\\Local\\MordecaiSetup", "--no-fund", "--no-audit", "--ignore-scripts"];
  for (const code of CERTIFICATE_CODES) {
    const sample = NPM_SAMPLES[code];
    const want = { cause: "certificate", code, line: `${sample.reason} (${code})`, program: "", cacheOwner: false };
    same(`npm 11 log for ${code}, with Node.js's hint`, npmLogSaid(npmDebugLogText(ci, sample)), want);
    same(`npm 11 log for ${code}, without the hint`, npmLogSaid(npmDebugLogText(ci, sample, { hint: false })), want);
    same(`npm's error text for ${code}`, npmLogSaid(npmErrorText(sample)), want);
  }
  same("the stop's line for SELF_SIGNED_CERT_IN_CHAIN", npmLogSaid(npmDebugLogText(ci, NPM_SAMPLES.SELF_SIGNED_CERT_IN_CHAIN)).line, "self-signed certificate in certificate chain (SELF_SIGNED_CERT_IN_CHAIN)");
  for (const [name, cause] of [["E404", "held-back"], ["ETARGET", "held-back"], ["none", "unknown"]]) same(`npm 11 log for ${name}`, npmLogSaid(npmDebugLogText(ci, NPM_SAMPLES[name])).cause, cause);
  same("a log with no failure", npmLogSaid(npmDebugLogText(ci)), { cause: "unknown", code: "", line: "", program: "", cacheOwner: false });

  // A log that names a made-up company registry with a user, a token-like query and a proxy address: the line holds none of them.
  const company = [
    "0 verbose cli node npm-cli.js",
    "1 verbose config https-proxy http://proxy.fabrikam.example:3128",
    `2 verbose argv ${ci.map((w) => JSON.stringify(w)).join(" ")}`,
    "3 error code SELF_SIGNED_CERT_IN_CHAIN",
    "4 error errno SELF_SIGNED_CERT_IN_CHAIN",
    `5 error request to https://ana.lopez:***@npm.fabrikam.example/feed/@microsoft%2fcmr-cli?token=tok_8f2a6c1d9e failed, reason: self-signed certificate in certificate chain; ${NODE_HINT}`,
    "6 verbose exit 1",
  ].join("\n");
  const companyLine = npmLogSaid(company).line;
  same("a company registry's log", companyLine, "self-signed certificate in certificate chain (SELF_SIGNED_CERT_IN_CHAIN)");
  for (const secret of ["fabrikam", "ana.lopez", "***", "tok_", "token", "proxy", "3128", TRUST_OPTION]) {
    if (companyLine.includes(secret)) failures.push(`self-test: npm's line ${JSON.stringify(companyLine)} shows ${secret}`);
  }
  // A reason that holds an address or a user name gives the code alone.
  same("a reason with an address", npmLogSaid("1 error code CERT_UNTRUSTED\n2 error request to x failed, reason: refused by https://proxy.example.invalid").line, "CERT_UNTRUSTED");
  same("a reason with a user name", npmLogSaid("npm error code CERT_UNTRUSTED\nnpm error request to x failed, reason: user ana@fabrikam.example").line, "CERT_UNTRUSTED");
  same("a code with no reason", npmLogSaid("1 error code SELF_SIGNED_CERT_IN_CHAIN").line, "SELF_SIGNED_CERT_IN_CHAIN");

  // Finding the call's log: the oldest log at or after the call's start whose argv starts with its command word.
  const logs = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-npm-logs-"));
  try {
    const start = Date.parse("2026-12-10T09:41:07.000Z");
    const write = (dir, ms, text) => {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, npmDebugLogName(new Date(start + ms))), text);
    };
    const certLog = npmDebugLogText(ci, NPM_SAMPLES.SELF_SIGNED_CERT_IN_CHAIN);
    const one = path.join(logs, "one");
    write(one, 120, certLog);
    write(one, 900, npmDebugLogText(["config", "get", "logs-dir"]));
    write(one, 950, npmDebugLogText(["config", "get", "cache"]));
    const found = npmDebugLog(one, start, "ci");
    same("a ci log with newer config get logs after it", found && npmLogSaid(found).cause, "certificate");
    same("the same logs for an install", npmDebugLog(one, start, "install"), null);
    const two = path.join(logs, "two");
    write(two, -5000, certLog);
    write(two, 300, npmDebugLogText(ci));
    const late = npmDebugLog(two, start, "ci");
    same("a certificate log written before the call, beside a newer one without a code", late && npmLogSaid(late).cause, "unknown");
    same("no log folder", npmDebugLog(path.join(logs, "none"), start, "ci"), null);
    // npm's log folder: logs-dir, else _logs in the cache; npm prints "null" for a setting that isn't set.
    const cache = path.join(logs, "cache");
    write(path.join(cache, "_logs"), 50, certLog);
    const ask = (settings) => (key) => settings[key] ?? "null";
    same("logs-dir set", npmLogsFolder(ask({ "logs-dir": one, cache })), one);
    same("the _logs-in-the-cache fallback", npmLogsFolder(ask({ cache })), path.join(cache, "_logs"));
    same("neither set", npmLogsFolder(ask({})), null);
    const kept = path.join(logs, NPM_ERRORS);
    same("the fallback finds the log", keepNpmLog(ask({ cache }), start, "ci", kept), "certificate");
    same("the kept error text is the log's error lines", npmLogSaid(fs.readFileSync(kept, "utf8")).line, "self-signed certificate in certificate chain (SELF_SIGNED_CERT_IN_CHAIN)");
    if (fs.readFileSync(kept, "utf8").includes("verbose")) failures.push("self-test: keepNpmLog must keep only the log's error lines");
    same("no log: unknown, and nothing kept", [keepNpmLog(ask({}), start, "ci", kept), fs.existsSync(kept)], ["unknown", false]);
  } finally {
    fs.rmSync(logs, { recursive: true, force: true });
  }

  // The trust option: added after the Manager's own options; already trusting only when NODE_OPTIONS holds it as a whole word.
  for (const [given, trusting, next] of [
    ["", false, TRUST_OPTION],
    ["--max-old-space-size=4096", false, `--max-old-space-size=4096 ${TRUST_OPTION}`],
    [TRUST_OPTION, true, TRUST_OPTION],
    [`--max-old-space-size=4096 ${TRUST_OPTION}`, true, `--max-old-space-size=4096 ${TRUST_OPTION}`],
    [`${TRUST_OPTION}-not`, false, `${TRUST_OPTION}-not ${TRUST_OPTION}`],
  ]) {
    same(`trusting with NODE_OPTIONS=${JSON.stringify(given)}`, trustsComputerCertificates(given), trusting);
    same(`NODE_OPTIONS after the retry from ${JSON.stringify(given)}`, withTrustOption(given), next);
  }
  // retry-env: NODE_USE_SYSTEM_CA=1 alone is not yet trusting; an option already there means no retry; git and curl get nothing here.
  same("retry-env npm with NODE_USE_SYSTEM_CA=1 alone", retryEnv("npm", { NODE_USE_SYSTEM_CA: "1" }, { reading: NO_PROXY_READING }), { vars: { NODE_OPTIONS: TRUST_OPTION }, says: [RETRY_LINE] });
  same("retry-env tool with the Manager's options", retryEnv("tool", { NODE_OPTIONS: "--max-old-space-size=4096" }, { reading: NO_PROXY_READING }), { vars: { NODE_OPTIONS: `--max-old-space-size=4096 ${TRUST_OPTION}` }, says: [RETRY_LINE] });
  same("retry-env npm already trusting", retryEnv("npm", { NODE_OPTIONS: TRUST_OPTION }, { reading: NO_PROXY_READING }), null);
  same("retry-env git", retryEnv("git", {}, { reading: NO_PROXY_READING }), null);
  // Every command runs with no proxy of its own and the empty settings file as the lever, so none reads this computer's proxy.
  const command = (args, env) => spawnSync(process.execPath, [path.join(app, "scripts/install/setup-check.mjs"), ...args], { encoding: "utf8", env: { ...process.env, ...PROXY_FREE_ENV, ...env } });
  const run = command(["retry-env", "npm"], { NODE_OPTIONS: "", NODE_USE_SYSTEM_CA: "1" });
  same("setup-check.mjs retry-env npm", [run.status, run.stdout], [0, `NODE_OPTIONS=${TRUST_OPTION}\n${RETRY_LINE}\n`]);
  const none = command(["retry-env", "npm"], { NODE_OPTIONS: TRUST_OPTION });
  same("setup-check.mjs retry-env npm, already trusting", [none.status, none.stdout], [1, ""]);

  // The words, exactly as the spec says them, in plain ASCII.
  same("the retry line", RETRY_LINE, "The network showed a certificate that Node.js doesn't trust. Company networks that check secure connections do this. Setup tries once more, and for the rest of this run it trusts the certificates this computer already trusts, as your browser does.");
  same("the npm certificate words", NPM_CERTIFICATE_WORDS, "Node.js doesn't trust the certificate the network showed, even with the certificates this computer trusts. On a company network, this is for your IT admin: show them the line below. They can give Node.js your company's root certificate (the NODE_EXTRA_CA_CERTS setting). On any other network, stop: don't set up Mordecai over it.");
  for (const [what, words] of [["the retry line", RETRY_LINE], ["the npm certificate words", NPM_CERTIFICATE_WORDS]]) {
    if (!/^[\x20-\x7e]*$/.test(words)) failures.push(`self-test: ${what} must be plain ASCII (the Windows scripts show them)`);
  }

  // npm-stop: a certificate cause wins over a company package source; every other cause keeps today's words, per route.
  const tool = "Microsoft's setup tool (@microsoft/cmr-cli@1.1.0)";
  const certText = npmErrorText(NPM_SAMPLES.SELF_SIGNED_CERT_IN_CHAIN);
  const feed = () => "https://npm.fabrikam.example/feed/";
  same("npm-stop ps, certificate, company source", npmStop("ps", "tool", { spec: "@microsoft/cmr-cli@1.1.0", errors: certText, ask: feed }),
    `Couldn't download ${tool}. ${NPM_CERTIFICATE_WORDS}\r\n\r\nnpm said: self-signed certificate in certificate chain (SELF_SIGNED_CERT_IN_CHAIN)`);
  same("npm-stop node, certificate", npmStop("node", "app", { errors: certText }),
    `Couldn't download the parts the app is built from. ${NPM_CERTIFICATE_WORDS}\n\nnpm said: self-signed certificate in certificate chain (SELF_SIGNED_CERT_IN_CHAIN)`);
  same("npm-stop ps, a dropped connection", npmStop("ps", "app", { errors: npmErrorText(NPM_SAMPLES.ECONNRESET), reading: NO_PROXY_READING }),
    `Couldn't download the parts the app is built from. Check your internet connection, or ask your IT admin whether a proxy is in the way. The lines starting with "npm error" in the black window say what went wrong.\r\n\r\nnpm said: read ECONNRESET (ECONNRESET)`);
  same("npm-stop node, no kept text, company source with a port: the host without the port", npmStop("node", "tool", { spec: "x@1.0.0", ask: () => "https://npm.fabrikam.example:8443/feed/" }),
    `Couldn't download Microsoft's setup tool (x@1.0.0). Your organization's package source (npm.fabrikam.example) didn't have a part this version needs. Such sources often hold new versions back for about a week.\nDownload the newest Get-Mordecai.cmd and run it again, or show your IT admin the lines starting with "npm error" in this window.`);
  same("npm-stop ps, E404 from a company source", npmStop("ps", "tool", { spec: "x@1.0.0", errors: npmErrorText(NPM_SAMPLES.E404), ask: () => "https://npm.fabrikam.example:8443/feed/" }),
    `Couldn't download Microsoft's setup tool (x@1.0.0). Your organization's package source (npm.fabrikam.example) didn't have a part this version needs. Such sources often hold new versions back for about a week.\r\n\r\nDownload the newest Get-Mordecai.cmd and run it again, or show your IT admin the lines starting with "npm error" in the black window.\r\n\r\nnpm said: E404`);
  same("npm-stop node, npm's own registry", npmStop("node", "app", { ask: () => "https://registry.npmjs.org/" }),
    `Couldn't download the parts the app is built from. Check your internet connection, or ask your IT admin whether a proxy is in the way. The lines starting with "npm error" in this window say what went wrong.`);
  // The Mac route (install-mac.sh npm_call): the Terminal window's words, byte for byte as the Mac said them before; its feed names
  // the host without the port, as its sed did.
  same("npm-stop mac, certificate, company source", npmStop("mac", "tool", { spec: "@microsoft/cmr-cli@1.1.0", errors: certText, ask: feed }),
    `Couldn't download ${tool}. ${NPM_CERTIFICATE_WORDS}\n\nnpm said: self-signed certificate in certificate chain (SELF_SIGNED_CERT_IN_CHAIN)`);
  same("npm-stop mac, a dropped connection", npmStop("mac", "app", { errors: npmErrorText(NPM_SAMPLES.ECONNRESET), ask: () => "https://registry.npmjs.org/", reading: NO_PROXY_READING }),
    `Couldn't download the parts the app is built from. Check your internet connection, or ask your IT admin whether a proxy is in the way. The lines starting with "npm error" in the Terminal window say what went wrong.\n\nnpm said: read ECONNRESET (ECONNRESET)`);
  same("npm-stop mac, E404 from a company source", npmStop("mac", "tool", { spec: "x@1.0.0", errors: npmErrorText(NPM_SAMPLES.E404), ask: () => "https://npm.fabrikam.example:8443/feed/" }),
    `Couldn't download Microsoft's setup tool (x@1.0.0). Your organization's package source (npm.fabrikam.example) didn't have a part this version needs. Such sources often hold new versions back for about a week.\n\nRun the Terminal line in INSTALL.md (The quickest way) again to get the newest Mordecai, or show your IT admin the lines starting with "npm error" in the Terminal window.\n\nnpm said: E404`);
  // The command: the kept text from the setup folder, the paragraphs joined by an empty line (the PowerShell route's installer makes it the dialog's break).
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-npm-stop-"));
  try {
    fs.writeFileSync(path.join(folder, NPM_ERRORS), certText);
    const stop = command(["npm-stop", "ps", "tool", folder, "@microsoft/cmr-cli@1.1.0"]);
    same("setup-check.mjs npm-stop ps tool", [stop.status, stop.stdout], [0, `Couldn't download ${tool}. ${NPM_CERTIFICATE_WORDS}\n\nnpm said: self-signed certificate in certificate chain (SELF_SIGNED_CERT_IN_CHAIN)\n`]);
    const mac = command(["npm-stop", "mac", "tool", folder, "@microsoft/cmr-cli@1.1.0"]);
    same("setup-check.mjs npm-stop mac tool", [mac.status, mac.stdout], [0, `Couldn't download ${tool}. ${NPM_CERTIFICATE_WORDS}\n\nnpm said: self-signed certificate in certificate chain (SELF_SIGNED_CERT_IN_CHAIN)\n`]);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }

  // Microsoft's setup tool on such a network (#342): its line (errorLine's) read for the cause, by the pinned tool's own sentences;
  // the leads a stop gives in place of its advice; retry-env's sign-in line; the commands.
  const TOOL_SENTENCES = {
    certificate: [
      "TLS certificate trust failed. Configure your operating system and Node.js to trust your organization's certificate authority, then try again. Contact your network administrator if you do not manage the trust configuration.",
      "The service presented a TLS certificate that could not be validated. Try again later. If the problem continues, contact Microsoft support and include the CLI session ID.",
      "A TLS certificate could not be validated. Check that your operating system and Node.js trust your organization's certificate authority. If the trust configuration is correct, try again later or contact Microsoft support with the CLI session ID.",
    ],
    unreachable: [
      " DNS lookup failed - unable to resolve hostname.",
      " Connection refused - server is not accepting connections.",
      " Connection timed out - server did not respond in time.",
      " Connection reset - server closed the connection unexpectedly.",
    ].map((ending) => `Network request failed for POST https://api.example.invalid/apps.${ending}`),
  };
  // The sentences are the pinned tool's: each one, and each "Network request failed" ending, is in its code when it is installed.
  const toolDist = path.join(app, "node_modules", "@microsoft", "cmr-cli", "dist");
  if (fs.existsSync(toolDist)) {
    const code = fs.readdirSync(toolDist).filter((f) => f.endsWith(".js")).map((f) => fs.readFileSync(path.join(toolDist, f), "utf8")).join("\n");
    const pinned = [...TOOL_SENTENCES.certificate, "Network request failed for ", ...TOOL_SENTENCES.unreachable.map((line) => line.slice(line.indexOf(". ") + 1))];
    for (const sentence of pinned) if (!code.includes(sentence)) failures.push(`self-test: the pinned setup tool doesn't print ${JSON.stringify(sentence)}`);
  }
  for (const [cause, lines] of Object.entries(TOOL_SENTENCES)) for (const line of lines) same(`toolCause(${line.slice(0, 40)}...)`, toolCause(line), cause);
  for (const line of ["The environment is not enabled for Copilot Managed Runtime (fake, FAKE_MS_FAIL=init).", "Copilot Managed Runtime is not enabled for this tenant (fake).", "", "Network request failed"]) {
    same(`toolCause(${JSON.stringify(line)})`, toolCause(line), "");
    same(`toolLead(${JSON.stringify(line)})`, toolLead(line), "");
  }
  same("the setup tool's certificate lead", TOOL_CERTIFICATE_LEAD, "Microsoft's setup tool doesn't trust the certificate the network showed, even with the certificates this computer trusts. On a company network, this is for your IT admin: show them the line below. They can give Node.js your company's root certificate (the NODE_EXTRA_CA_CERTS setting). On any other network, stop: don't set up Mordecai over it.");
  same("the setup tool's unreachable lead", TOOL_UNREACHABLE_LEAD, "This computer couldn't reach Microsoft's setup service. Check your internet connection. If it stops here again, this is for your IT admin: a firewall or proxy on your company network may be in the way. Show them the line below.");
  same("the sign-in line", SIGN_IN_AGAIN_LINE, "A browser opens again: sign in the same way.");
  for (const [what, words] of [["the certificate lead", TOOL_CERTIFICATE_LEAD], ["the unreachable lead", TOOL_UNREACHABLE_LEAD], ["the sign-in line", SIGN_IN_AGAIN_LINE]]) {
    if (!/^[\x20-\x7e]*$/.test(words)) failures.push(`self-test: ${what} must be plain ASCII (the Windows scripts show them)`);
  }
  same("toolLead of a certificate line", toolLead(TOOL_SENTENCES.certificate[1]), TOOL_CERTIFICATE_LEAD);
  same("toolLead of an unreachable line", toolLead(TOOL_SENTENCES.unreachable[0], { reading: NO_PROXY_READING }), TOOL_UNREACHABLE_LEAD);
  // A stop: its first sentence, then the lead in place of its advice; any other line keeps the first sentence and the advice.
  const signIn = ["Sign-in didn't finish.", "If your account was refused, ask your IT admin whether Copilot Managed Runtime is turned on for you."];
  same("toolStop, certificate", toolStop(...signIn, TOOL_SENTENCES.certificate[0]), `Sign-in didn't finish. ${TOOL_CERTIFICATE_LEAD}`);
  same("toolStop, unreachable, no advice", toolStop("Publishing didn't finish.", "", TOOL_SENTENCES.unreachable[2], { reading: NO_PROXY_READING }), `Publishing didn't finish. ${TOOL_UNREACHABLE_LEAD}`);
  same("toolStop, another line", toolStop(...signIn, "AADSTS50020: User account from identity provider does not exist in tenant."), signIn.join(" "));
  same("toolStop, no line, no advice", toolStop("Microsoft's setup tool didn't start.", "", ""), "Microsoft's setup tool didn't start.");
  // retry-env tool before a repeated sign-in: the retry line, then the sign-in line; nothing when the run already trusts.
  same("retry-env tool before a sign-in", retryEnv("tool", {}, { signIn: true, reading: NO_PROXY_READING }), { vars: { NODE_OPTIONS: TRUST_OPTION }, says: [RETRY_LINE, SIGN_IN_AGAIN_LINE] });
  same("retry-env tool before a sign-in, already trusting", retryEnv("tool", { NODE_OPTIONS: TRUST_OPTION }, { signIn: true, reading: NO_PROXY_READING }), null);
  const signInRun = command(["retry-env", "tool", "sign-in"], { NODE_OPTIONS: "" });
  same("setup-check.mjs retry-env tool sign-in", [signInRun.status, signInRun.stdout], [0, `NODE_OPTIONS=${TRUST_OPTION}\n${RETRY_LINE}\n${SIGN_IN_AGAIN_LINE}\n`]);
  // The lever names no file, so the command reads no proxy setting and never the real computer's.
  const piped = (args, input) =>
    spawnSync(process.execPath, [path.join(app, "scripts/install/setup-check.mjs"), ...args], { encoding: "utf8", input, env: { ...process.env, MORDECAI_PROXY_SETTINGS: path.join(app, "no-such-settings-file") } });
  for (const [line, cause, lead] of [
    [TOOL_SENTENCES.certificate[2], "certificate", TOOL_CERTIFICATE_LEAD],
    [TOOL_SENTENCES.unreachable[1], "unreachable", TOOL_UNREACHABLE_LEAD],
    ["The environment is not enabled for Copilot Managed Runtime (fake, FAKE_MS_FAIL=init).", "", ""],
  ]) {
    const causeRun = piped(["tool-cause"], `${line}\r\n`);
    same(`setup-check.mjs tool-cause for ${cause || "another line"}`, [causeRun.status, causeRun.stdout], cause ? [0, `${cause}\n`] : [1, ""]);
    const leadRun = piped(["tool-lead"], `${line}\r\n`);
    same(`setup-check.mjs tool-lead for ${cause || "another line"}`, [leadRun.status, leadRun.stdout], lead ? [0, `${lead}\n`] : [1, ""]);
  }

  // The setup tool on a network that needs a proxy (#381): the one cleaning function, the tool's unreachable line cleaned before a stop
  // shows it, and the stop choice in place of the unreachable lead.
  for (const [what, line, want] of [
    ["a proxy address with a user name and a password", "Proxy http://user:secret@proxy.example:8080 refused the tunnel.", "Proxy <address> refused the tunnel."],
    ["an IP and port after connect", "connect ECONNREFUSED 10.0.0.5:8080", "connect ECONNREFUSED <address>"],
    ["a host and port after a proxy", "Proxy connection to proxy.example:8080 timed out.", "Proxy connection to <address> timed out."],
    ["a host and port after tunnel", "Could not open a tunnel through http://proxy.example:3128/", "Could not open a tunnel through <address>"],
    ["an address after ETIMEDOUT", "ETIMEDOUT 10.0.0.5:443", "ETIMEDOUT <address>"],
    ["an address after ENOTFOUND", "getaddrinfo ENOTFOUND proxy.example:8080", "getaddrinfo ENOTFOUND <address>"],
    ["a web address alone (no user name, no network word)", "Network request failed for POST https://api.example.invalid/apps. DNS lookup failed - unable to resolve hostname.", "Network request failed for POST https://api.example.invalid/apps. DNS lookup failed - unable to resolve hostname."],
    ["an email address", "Signed in as megan@contoso.example.", "Signed in as <email>."],
  ]) same(`hidePrivate (${what})`, hidePrivate(line), want);
  const toolProxyLine =
    "Network request failed for POST https://api.fake-ms.invalid/apps. Proxy http://user:secret@proxy.example:8080 refused the tunnel - connect ECONNREFUSED 10.0.0.5:8080.";
  const cleanedToolLine = errorLine(`\u001b[31m${toolProxyLine}\u001b[39m\n\u001b[31mSession ID: 0\u001b[39m\n`);
  same("errorLine of the tool's unreachable line naming a proxy", cleanedToolLine, "Network request failed for POST https://api.fake-ms.invalid/apps. Proxy <address> refused the tunnel - connect ECONNREFUSED <address>.");
  for (const secret of ["user", "secret", "proxy.example", "10.0.0.5", "8080"]) {
    if (cleanedToolLine.includes(secret)) failures.push(`self-test: the cleaned tool line still holds ${secret}`);
  }
  same("errorLine of a certificate line is not cleaned", errorLine(`${TOOL_SENTENCES.certificate[0]}\n`), TOOL_SENTENCES.certificate[0]);
  const scriptReading = { kind: "script", address: "", leaveOut: [] };
  const toolProxy = proxySentence("Microsoft's setup service", "the line below");
  const toolScript = scriptSentence("the line below");
  for (const [what, env, reading, want] of [
    ["no proxy anywhere", {}, NO_PROXY_READING, TOOL_UNREACHABLE_LEAD],
    ["the tool went through the run's proxy", { HTTPS_PROXY: "http://127.0.0.1:9", NODE_USE_ENV_PROXY: "1" }, NO_PROXY_READING, toolProxy],
    ["the run's proxy carries a user name, so the tool was never told to use it", { HTTPS_PROXY: "http://user:secret@127.0.0.1:9" }, NO_PROXY_READING, toolProxy],
    ["no proxy, and the computer finds its proxy through a script", {}, scriptReading, toolScript],
  ]) same(`toolLead of an unreachable line (${what})`, toolLead(TOOL_SENTENCES.unreachable[0], { env, reading }), want);
  same("toolLead of a certificate line with a proxy", toolLead(TOOL_SENTENCES.certificate[0], { env: { HTTPS_PROXY: "http://127.0.0.1:9" } }), TOOL_CERTIFICATE_LEAD);
  same(
    "toolStop, register, through the proxy",
    toolStop("Microsoft didn't register the app.", "Ask your IT admin whether Copilot Managed Runtime is turned on for you.", TOOL_SENTENCES.unreachable[1], { env: { HTTPS_PROXY: "http://127.0.0.1:9", NODE_USE_ENV_PROXY: "1" } }),
    `Microsoft didn't register the app. ${toolProxy}`,
  );
  const proxyLead = spawnSync(process.execPath, [path.join(app, "scripts/install/setup-check.mjs"), "tool-lead"], {
    encoding: "utf8",
    input: `${TOOL_SENTENCES.unreachable[0]}\n`,
    env: { ...process.env, HTTPS_PROXY: "http://127.0.0.1:9", NODE_USE_ENV_PROXY: "1", MORDECAI_PROXY_SETTINGS: path.join(app, "no-such-settings-file") },
  });
  same("setup-check.mjs tool-lead through the run's proxy", [proxyLead.status, proxyLead.stdout], [0, `${toolProxy}\n`]);
  // retry-env tool for an unreachable line (the shells ask with the cause network): the computer's proxy, or the run's own HTTPS_PROXY.
  const manualReading = { kind: "proxy", address: "http://127.0.0.1:9", leaveOut: [] };
  same("retry-env tool network, the computer's proxy, before a sign-in", retryEnv("tool", {}, { cause: "network", signIn: true, reading: manualReading, platform: "win32" }), {
    vars: { HTTPS_PROXY: "http://127.0.0.1:9", HTTP_PROXY: "http://127.0.0.1:9", NO_PROXY: "localhost,127.0.0.1,::1", NODE_USE_ENV_PROXY: "1", NODE_OPTIONS: TRUST_OPTION },
    says: [INSTALLER_RETRY_LINE, TRUST_ADD_ON, SIGN_IN_AGAIN_LINE],
  });
  same("retry-env tool network, the run's own HTTPS_PROXY", retryEnv("tool", { HTTPS_PROXY: "http://127.0.0.1:9" }, { cause: "network", reading: NO_PROXY_READING, platform: "win32" }), {
    vars: { NO_PROXY: "localhost,127.0.0.1,::1", NODE_USE_ENV_PROXY: "1", NODE_OPTIONS: TRUST_OPTION },
    says: [TOOL_PROXY_LINE, TRUST_ADD_ON],
  });
  same("retry-env tool network, the run's HTTPS_PROXY with a user name", retryEnv("tool", { HTTPS_PROXY: "http://user:secret@127.0.0.1:9" }, { cause: "network", reading: NO_PROXY_READING, platform: "win32" }), null);

  failures.push(...proxyFailures(app, same));

  // Twenty-third rule: each form red in a made-up installer file.
  for (const [rel, line] of [
    ["x.ps1", "$env:NODE_TLS_REJECT_UNAUTHORIZED = '0'"],
    ["x.cmd", "npm config set strict-ssl false"],
    ["x.mjs", 'spawnSync("npm", ["install", "--strict-ssl=false"]);'],
    ["x.sh", "npm install --no-strict-ssl"],
    ["x.sh", "export npm_config_strict_ssl=false"],
    ["x.mjs", "https.get(url, { rejectUnauthorized: false });"],
    ["x.mjs", "const agent = { checkServerIdentity: () => undefined };"],
    ["x.ps1", "[Net.ServicePointManager]::ServerCertificateValidationCallback = { $true }"],
    ["x.ps1", "Invoke-WebRequest $u -SkipCertificateCheck"],
    ["x.ps1", "[Net.ServicePointManager]::CheckCertificateRevocationList = $false"],
    ["x.sh", "git -c http.sslVerify=false push"],
    ["x.cmd", "set GIT_SSL_NO_VERIFY=1"],
    ["x.cmd", 'curl.exe -fsSLk -o "%WORK%\\m.zip" "%URL%"'],
    ["x.sh", 'curl -k -o "$work/m.zip" "$url"'],
    ["x.cmd", 'curl.exe --insecure -o m.zip "%URL%"'],
    ["x.sh", 'curl --proxy-insecure -o m.zip "$url"'],
    ["x.cmd", 'curl.exe --ssl-no-revoke -fsSL -o m.zip "%URL%"'],
  ]) {
    expect(`no weakening: ${line}`, weakeningProblems(rel, `${line}\n`), 1);
  }
  for (const [rel, line] of [
    ["x.cmd", 'curl.exe -fsSL -o "%WORK%\\mordecai.zip" "%URL%"'],
    ["x.cmd", 'curl.exe -fsSLI -o nul -w "%%{url_effective}" "%URL%"'],
    ["x.ps1", "# never NODE_TLS_REJECT_UNAUTHORIZED, never --insecure"],
    ["x.mjs", "// npm's strict-ssl stays on"],
  ]) {
    expect(`no weakening, allowed: ${line}`, weakeningProblems(rel, `${line}\n`), 0);
  }

  // Twenty-fourth rule: each form red in a made-up installer file.
  for (const [rel, line] of [
    ["x.cmd", 'setx NODE_OPTIONS "--use-system-ca"'],
    ["x.ps1", "[Environment]::SetEnvironmentVariable('NODE_OPTIONS', $value, 'User')"],
    ["x.ps1", "[Environment]::SetEnvironmentVariable('NODE_EXTRA_CA_CERTS', $pem, [EnvironmentVariableTarget]::Machine)"],
    ["x.ps1", "[Environment]::SetEnvironmentVariable('HTTPS_PROXY', $proxy, 'User')"],
    ["x.ps1", "[Environment]::SetEnvironmentVariable('SSL_CERT_FILE', $pem, 'Machine')"],
    ["x.cmd", "call npm config set cafile C:\\certs\\root.pem"],
    ["x.sh", "git config --global http.sslCAInfo /tmp/root.pem"],
    ["x.ps1", "& git config --system http.proxy $proxy"],
    ["x.ps1", "Import-Certificate -FilePath root.cer -CertStoreLocation Cert:\\CurrentUser\\Root"],
    ["x.cmd", "certutil -addstore -user Root root.cer"],
    ["x.sh", "security add-trusted-cert -d -r trustRoot root.cer"],
    ["x.cmd", 'reg add "HKCU\\Environment" /v NODE_OPTIONS /d x /f'],
    ["x.cmd", 'reg delete "HKCU\\Environment" /v NODE_OPTIONS /f'],
    ["x.cmd", "netsh winhttp set proxy proxy.fabrikam.example:3128"],
    ["x.cmd", "netsh winhttp import proxy source=ie"],
    ["x.cmd", 'curl.exe -x "%PROXY%" --proxy-user ana:secret -o m.zip "%URL%"'],
    ["x.cmd", 'curl.exe -x "%PROXY%" --proxy-negotiate -U : -o m.zip "%URL%"'],
    ["x.sh", 'curl -x "$proxy" --proxy-ntlm -o m.zip "$url"'],
    ["x.sh", 'networksetup -setsecurewebproxy Wi-Fi "$host" 3128'],
    ["x.sh", 'proxy=$(scutil --proxy)'],
    ["x.sh", "/usr/sbin/scutil --set HostName mac.fabrikam.example"],
    ["x.mjs", 'spawnSync("/usr/sbin/scutil", ["--proxy"]);'],
    ["x.sh", "echo 'export NODE_OPTIONS=x' >> ~/.zshrc"],
    ["x.sh", 'printf "%s\\n" "$line" >> "$HOME/.bash_profile"'],
    ["x.ps1", "Add-Content -Path $PROFILE -Value $line"],
    ["x.sh", "git-credential-manager configure"],
  ]) {
    expect(`no global change: ${line}`, globalChangeProblems(rel, `${line}\n`), 1);
  }
  for (const [rel, line] of [
    ["x.sh", "proxy=$(/usr/sbin/scutil --proxy)"],
    ["x.ps1", "[Environment]::SetEnvironmentVariable('CI', $null)"],
    ["x.ps1", "& powershell.exe -NoProfile -File x.ps1"],
    ["x.mjs", 'spawnSync("reg", ["query", key, "/v", "Desktop"]);'],
    ["x.ps1", "& git config user.email 'mordecai-setup@users.noreply.localhost'"],
    ["x.ps1", "$env:NODE_OPTIONS = $value"],
    ["x.mjs", "const said = \"Run `git-credential-manager configure` and retry.\";"],
    ["x.mjs", "const stop = \"To go on, open Terminal, type git-credential-manager configure and press Return.\";"],
  ]) {
    expect(`no global change, allowed: ${line}`, globalChangeProblems(rel, `${line}\n`), 0);
  }

  // Twenty-fifth rule: the trust option only in the Module's constant; NODE_OPTIONS only in the retrying helpers; npm installs only
  // through the npm helper.
  expect("the trust option in the Module's constant", trustOptionProblems(TRUST_CONSTANT.rel, `${TRUST_CONSTANT.line}\n`), 0);
  expect("the trust option in an installer", trustOptionProblems("scripts/install/install-windows.ps1", `$env:NODE_OPTIONS = '${TRUST_OPTION}'\n`), 1);
  expect("the trust option in the Module, outside its constant", trustOptionProblems(TRUST_CONSTANT.rel, `${TRUST_CONSTANT.line}\nconst again = "${TRUST_OPTION}";\n`), 1);
  const psHelpers = RETRY_HELPERS["scripts/install/install-windows.ps1"];
  const helperPs = ["function Invoke-Npm([string]$Kind) {", "  $env:NODE_OPTIONS = $value", "  & npm @args", "}", ""].join("\n");
  expect("NODE_OPTIONS set inside Invoke-Npm", retryVariableProblems("x.ps1", helperPs, psHelpers), 0);
  expect("NODE_OPTIONS set at top level", retryVariableProblems("x.ps1", `${helperPs}$env:NODE_OPTIONS = '${TRUST_OPTION}'\n`, psHelpers), 1);
  expect("NODE_OPTIONS set in another function", retryVariableProblems("x.ps1", `${helperPs}function Get-Ready {\n  Set-Item -Path Env:NODE_OPTIONS -Value x\n}\n`, psHelpers), 1);
  expect("NODE_OPTIONS set at top level (Node.js route)", retryVariableProblems("x.mjs", "env.NODE_OPTIONS = withTrustOption(env.NODE_OPTIONS);\n", RETRY_HELPERS["scripts/install/install-windows.mjs"]), 1);
  expect("NODE_OPTIONS read, not set", retryVariableProblems("x.mjs", "const now = env.NODE_OPTIONS ?? '';\nif (env.NODE_OPTIONS === x) {}\n", []), 0);
  // The reader of retry-env's answer is called only inside the retrying helpers (#382): the upload's network step is one; a call at the
  // upload loop's own level, or in another function, is red. Its own definition is not a call.
  for (const [rel, body, count] of [
    ["x.ps1", "function Use-UploadProxy {\n  $answer = Read-GitSaid @('retry-env', 'git')\n  Set-RunVariables $answer\n}\nif (Use-UploadProxy) { }\n", 0],
    ["x.ps1", "function Set-RunVariables([string]$Retry) {\n}\nwhile ($true) {\n  Set-RunVariables (Read-GitSaid @('retry-env', 'git'))\n}\n", 1],
    ["x.ps1", "function Get-Ready {\n  Set-RunVariables $x\n}\n", 1],
    ["x.mjs", "function uploadThroughProxy(said) {\n  applyRetry(retry);\n}\n", 0],
    ["x.mjs", "for (;;) {\n  applyRetry(retryEnv(\"git\", env, { cause }));\n}\n", 1],
    ["x.sh", "upload_through_proxy() {\n  use_retry_env \"$answer\"\n}\n", 0],
    ["x.sh", "use_retry_env() {\n  :\n}\nuntil git_call push; do\n  use_retry_env \"$(node \"$SETUP_CHECK\" retry-env git < \"$GIT_ERRORS\")\"\ndone\n", 1],
  ]) {
    const route = { ps1: "scripts/install/install-windows.ps1", mjs: "scripts/install/install-windows.mjs", sh: "scripts/install/install-mac.sh" }[rel.split(".").pop()];
    expect(`the retry-env reader (${rel}): ${body.split("\n").find((l) => /Set-RunVariables|applyRetry|use_retry_env/.test(l) && !/^(function|use_retry_env\(\))/.test(l))?.trim() ?? "none"}`, retryReaderProblems(rel, body, RETRY_READERS[route], RETRY_HELPERS[route]), count);
  }
  // The proxy variables and NODE_USE_ENV_PROXY: only inside the retrying helpers, in every form.
  for (const [rel, line] of [
    ["x.ps1", "$env:HTTPS_PROXY = 'http://127.0.0.1:8080'"],
    ["x.ps1", "Set-Item -Path Env:NO_PROXY -Value x"],
    ["x.cmd", 'set "HTTPS_PROXY=http://127.0.0.1:8080"'],
    ["x.cmd", "set NODE_USE_ENV_PROXY=1"],
    ["x.mjs", "env.HTTP_PROXY = proxy;"],
    ["x.mjs", 'env["NO_PROXY"] = list;'],
    ["x.mjs", "spawnSync(git, args, { env: { ...env, HTTPS_PROXY: proxy } });"],
    ["x.sh", 'export NODE_USE_ENV_PROXY=1'],
    ["x.sh", 'https_proxy="$proxy" curl -x "$proxy" -o x "$url"'],
  ]) expect(`a proxy variable set outside the helpers: ${line}`, retryVariableProblems(rel, `${line}\n`, []), 1);
  for (const [rel, line] of [
    ["x.ps1", "if ($env:HTTPS_PROXY) { $x = 1 }"],
    ["x.mjs", 'const used = envValue(env, "HTTPS_PROXY");'],
    ["x.mjs", "const NO_PROXY_SETTING = Object.freeze({});"],
    ["x.sh", 'if [ -n "${HTTPS_PROXY:-}" ]; then curl -fsSL -x "$HTTPS_PROXY" "$url"; fi'],
  ]) expect(`a proxy variable read, not set: ${line}`, retryVariableProblems(rel, `${line}\n`, []), 0);
  expect("a proxy variable set inside Invoke-Npm", retryVariableProblems("x.ps1", "function Invoke-Npm([string]$Kind) {\n  $env:HTTPS_PROXY = $p\n}\n", psHelpers), 0);
  // reg.exe and scutil only by full path.
  for (const [rel, line] of [
    ["x.mjs", 'spawnSync("reg", ["query", key, "/v", "Desktop"]);'],
    ["x.mjs", 'execFileSync("reg.exe", ["query", key]);'],
    ["x.cmd", 'for /f "tokens=3" %%a in (\'reg query "%KEY%" /v ProxyServer\') do set "P=%%a"'],
    ["x.ps1", "$out = & reg.exe query $key"],
    ["x.sh", "settings=$(scutil --proxy)"],
  ]) expect(`a bare program: ${line}`, fullPathProblems(rel, `${line}\n`), 1);
  for (const [rel, line] of [
    ["x.mjs", 'const reg = path.win32.join(env.SystemRoot, "System32", "reg.exe");'],
    ["x.cmd", 'for /f "tokens=3" %%a in (\'"%SystemRoot%\\System32\\reg.exe" query "%KEY%" /v ProxyServer\') do set "P=%%a"'],
    ["x.sh", "settings=$(/usr/sbin/scutil --proxy)"],
    ["x.mjs", "const registry = 1;"],
  ]) expect(`a program by full path: ${line}`, fullPathProblems(rel, `${line}\n`), 0);
  // Only the fixed names applied.
  const psApply = (list, apply) => `${list}\nfunction Invoke-Npm {\n${apply}\n}\n`;
  const psList = "$RetryNames = @('HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY', 'NODE_USE_ENV_PROXY', 'NODE_OPTIONS')";
  const psChecked = `  if ($line -match '^(\\w+)=(.*)$') { if ($RetryNames -ccontains $Matches[1]) { Set-Item -LiteralPath "Env:$($Matches[1])" -Value $Matches[2] } }`;
  const psUnchecked = `  if ($line -match '^(\\w+)=(.*)$') { Set-Item -LiteralPath "Env:$($Matches[1])" -Value $Matches[2] }`;
  const PS = "scripts/install/install-windows.ps1";
  expect("the fixed names, checked", appliedNamesProblems(PS, psApply(psList, psChecked), RETRY_NAMES), 0);
  expect("a name applied unchecked", appliedNamesProblems(PS, psApply(psList, psUnchecked), RETRY_NAMES), 1);
  expect("a list that isn't the Module's", appliedNamesProblems(PS, psApply("$RetryNames = @('HTTPS_PROXY', 'PATH')", psChecked), RETRY_NAMES), 1);
  expect("the Node.js route, unchecked", appliedNamesProblems("scripts/install/install-windows.mjs", "Object.assign(env, retry.vars);\n", RETRY_NAMES), 1);
  expect("the Node.js route, checked", appliedNamesProblems("scripts/install/install-windows.mjs", "for (const name of RETRY_NAMES) if (name in retry.vars) env[name] = retry.vars[name];\n", RETRY_NAMES), 0);
  // The Mac (#379): read, a case on the fixed list, export; never eval or source.
  const macList = RETRY_NAMES_MAC.join(" | ");
  const macApply = (body) => `apply_retry() {\n  local name value\n  while IFS='=' read -r name value; do\n    case "$name" in\n${body}\n    esac\n  done <<< "$1"\n}\nx="$(node "$SETUP_CHECK" retry-env npm network)"\n`;
  const macCase = `      ${macList}) export "$name=$value" ;;\n      *) printf '%s\\n' "$name" ;;`;
  const MAC = "scripts/install/install-mac.sh";
  expect("the Mac, read, case on the fixed list, export", macAppliedNamesProblems(MAC, macApply(macCase), RETRY_NAMES_MAC), 0);
  expect("the Mac, any name exported (#339's pattern case)", macAppliedNamesProblems(MAC, macApply(`      "$line" | '' | [0-9]* | *[!A-Za-z0-9_]*) printf x ;;\n      *) export "$line" ;;`), RETRY_NAMES_MAC), 2);
  expect("the Mac, a case list that isn't the Module's", macAppliedNamesProblems(MAC, macApply(`      HTTPS_PROXY | PATH) export "$name=$value" ;;`), RETRY_NAMES_MAC), 1);
  expect("the Mac, the upper-case names only", macAppliedNamesProblems(MAC, macApply(`      ${RETRY_NAMES.join(" | ")}) export "$name=$value" ;;`), RETRY_NAMES_MAC), 1);
  expect("the Mac, an export on its own line after the case", macAppliedNamesProblems(MAC, macApply(`      ${macList})\n        export "$name=$value" ;;`), RETRY_NAMES_MAC), 2);
  expect("the Mac, retry-env read another way", macAppliedNamesProblems(MAC, macApply(macCase).replace("IFS='=' read -r name value", "IFS= read -r line"), RETRY_NAMES_MAC), 1);
  for (const line of ['eval "$(node "$SETUP_CHECK" retry-env npm network)"', 'source <(node "$SETUP_CHECK" retry-env npm)', '. "$TOOLS/retry.env"', 'retry="$(x)"; eval "$retry"', 'if true; then source "$f"; fi', 'x=$(. "$f")']) {
    expect(`no eval or source on the Mac: ${line}`, macEvalProblems("scripts/install/install-mac.sh", `${line}\n`), 1);
  }
  for (const line of ['printf "%s\\n" "a. b"', "# eval is never used", 'step "Getting Microsoft\'s setup tool. This can take a minute."', 'cd "$APP_DIR" || exit 1', 'echo "The source of the trouble"']) {
    expect(`eval or source not run on the Mac: ${line}`, macEvalProblems("scripts/install/install-mac.sh", `${line}\n`), 0);
  }
  expect("eval read only in Mac files", macEvalProblems("x.ps1", "eval x\n"), 0);
  // The Mac's curl through a proxy (#383): -x only on the one retry fetch, after retry-env curl in the same function (or the same icon
  // text), and only through the address the retry applied ("$HTTPS_PROXY"), never a literal. The icon's first fetch is today's line.
  const ask = '  retry="$(node "$SETUP_CHECK" retry-env curl "$code")" || return 1\n  use_retry_env "$retry"\n';
  const fn = (body) => `fetch_it() {\n${body}}\n`;
  expect("a Mac curl with -x after retry-env curl in its function", macProxyFetchProblems(MAC, fn(`${ask}  curl -fsSL -x "$HTTPS_PROXY" "$url"\n`)), 0);
  expect("a Mac curl with -x and no retry-env curl before it", macProxyFetchProblems(MAC, fn('  curl -fsSL -x "$HTTPS_PROXY" "$url"\n')), 1);
  expect("a Mac curl with -x before the retry-env curl", macProxyFetchProblems(MAC, fn(`  curl -fsSL -x "$HTTPS_PROXY" "$url"\n${ask}`)), 1);
  expect("a Mac curl with -x whose retry-env curl is another function's", macProxyFetchProblems(MAC, `${fn(ask)}other() {\n  curl -fsSL -x "$HTTPS_PROXY" "$url"\n}\n`), 1);
  expect("a Mac curl with a literal proxy", macProxyFetchProblems(MAC, fn(`${ask}  curl -fsSL -x http://127.0.0.1:8080 "$url"\n`)), 1);
  expect("a Mac curl with --proxy and a variable of its own", macProxyFetchProblems(MAC, fn(`${ask}  curl -fsSL --proxy "$proxy" "$url"\n`)), 1);
  expect("a Mac curl with --proxy= and a literal", macProxyFetchProblems(MAC, fn(`${ask}  curl -fsSL --proxy=http://127.0.0.1:8080 "$url"\n`)), 1);
  expect("a Mac curl with -x from retry-env npm", macProxyFetchProblems(MAC, fn('  x="$(node "$SETUP_CHECK" retry-env npm network)"\n  curl -fsSL -x "$HTTPS_PROXY" "$url"\n')), 1);
  expect("the icon text's retry fetch, in the function that writes it", macProxyFetchProblems(MAC, fn(`  cat <<'ICON'\n  if answer="$("$node" "$module" retry-env curl "$code" update-icon 2>/dev/null)"; then\n    script="$(curl -fsSL -x "$HTTPS_PROXY" "$url")"\n  fi\nICON\n`)), 0);
  expect("a Mac curl with no proxy needs no retry-env", macProxyFetchProblems(MAC, fn('  curl -fsSL "$url"\n')), 0);
  expect("a curl line only shown is not a call", macProxyFetchProblems(MAC, fn("  printf 'curl -x \"$p\" %q\\n' \"$url\"\n")), 0);
  expect("-x read only in Mac files", macProxyFetchProblems("x.ps1", 'curl.exe -x "$p" $u\n'), 0);
  const firstFetch = `write_setup_files() {\n  {\n    ${MAC_ICON_FIRST_FETCH}\n  } > "$next"\n}\n`;
  expect("the Mac Update icon's first fetch is today's line", macIconFirstFetchProblems(MAC, firstFetch), 0);
  expect("the Mac Update icon's first fetch changed", macIconFirstFetchProblems(MAC, firstFetch.replace("curl -fsSL", "curl -fsSL --retry 2")), 1);
  expect("the Mac Update icon's first fetch through a proxy", macIconFirstFetchProblems(MAC, firstFetch.replace("curl -fsSL", 'curl -fsSL -x \\"$HTTPS_PROXY\\"')), 1);
  expect("the first fetch is read only in the Mac installer", macIconFirstFetchProblems("scripts/install/uninstall-mac.sh", "echo\n"), 0);
  expect("npm install through Invoke-Npm", npmHelperProblems("x.ps1", `${helperPs}Invoke-Npm 'app' install --no-fund --no-audit\n`, "Invoke-Npm"), 0);
  expect("a bare npm install outside Invoke-Npm", npmHelperProblems("x.ps1", `${helperPs}& npm install --no-fund --no-audit\n`, "Invoke-Npm"), 1);
  expect("a bare npm ci outside Invoke-Npm", npmHelperProblems("x.ps1", `${helperPs}& npm ci --prefix $Tools --no-fund\n`, "Invoke-Npm"), 1);
  expect("a bare npm install outside npmCall", npmHelperProblems("x.mjs", 'function npmCall(kind, args) {\n  return npm(args);\n}\nnpm(["install", "--no-fund"]);\n', "npmCall"), 1);
  expect("npm config get is not an install", npmHelperProblems("x.ps1", "& npm config get registry\n", "Invoke-Npm"), 0);
  // The same rules in a made-up Mac script: its helper is a bash function (npm_call() { ... }).
  const helperSh = ["npm_call() {", "  export \"$line\"", "  export NODE_OPTIONS=\"$value\"", "  npm \"$@\"", "}", ""].join("\n");
  expect("NODE_OPTIONS exported inside npm_call", retryVariableProblems("x.sh", helperSh, ["npm_call"]), 0);
  expect("an export NODE_OPTIONS= outside npm_call", retryVariableProblems("x.sh", `${helperSh}export NODE_OPTIONS="--max-old-space-size=4096"\n`, ["npm_call"]), 1);
  expect("an export NODE_OPTIONS= in another function", retryVariableProblems("x.sh", `${helperSh}ms_call() {\n  export NODE_OPTIONS="$x"\n}\n`, ["npm_call"]), 1);
  expect("a set NODE_OPTIONS= in an installer file with no retrying helper", retryVariableProblems("x.cmd", 'set "NODE_OPTIONS=--max-old-space-size=4096"\r\n', RETRY_HELPERS["x.cmd"] ?? []), 1);
  expect("NODE_OPTIONS in a cmd comment", retryVariableProblems("x.cmd", 'rem never set "NODE_OPTIONS=" here\r\n', []), 0);
  expect("npm install through npm_call", npmHelperProblems("x.sh", `${helperSh}npm_call app install --no-fund --no-audit || stop "$NPM_STOP"\n`, "npm_call"), 0);
  expect("Invoke-Npm, then the stop on npm's exit code", npmStopProblems("x.ps1", `Invoke-Npm app install --no-fund\r\n${NPM_STOP_LINE}\r\n`), 0);
  expect("the app's Invoke-Npm, then the skip branch on npm's exit code (#387)", npmStopProblems("x.ps1", `Invoke-Npm app install --no-fund\r\n${NPM_SKIP_OPEN}\r\n`), 0);
  expect("the tool's Invoke-Npm, then a block that is not the stop (#387)", npmStopProblems("x.ps1", `Invoke-Npm tool ci --prefix x\r\n${NPM_SKIP_OPEN}\r\n`), 1);
  expect("Invoke-Npm, then a stop keyed on the stop's words", npmStopProblems("x.ps1", "Invoke-Npm app install --no-fund\r\nif ($NpmStop) { Stop-Setup $NpmStop }\r\n"), 1);
  expect("Invoke-Npm with no stop after it", npmStopProblems("x.ps1", "Invoke-Npm app install --no-fund\r\nWrite-Host 'done'\r\n"), 1);
  // #331: the helper runs npm once and once more through the relay, keeps the error text on a failure, and the app's install is one call.
  const goodPs = ["function Invoke-Npm([string]$Kind) {", "  & npm @npmArgs", "  if ($code -ne 0) {", "    & node $SetupCheck tee-errors $NpmErrors npm @npmArgs", "  }", "  if ($code -eq 0) {", "    Remove-Item -LiteralPath $NpmErrors -Force", "  }", "}", "Invoke-Npm app install --no-fund", ""].join("\n");
  const WIN = "scripts/install/install-windows.ps1";
  expect("the helper: one run, one relay run, the delete on success", npmRunProblems(WIN, goodPs, "Invoke-Npm"), 0);
  expect("the helper: a third run", npmRunProblems(WIN, goodPs.replace("  }\n  if ($code -eq 0)", "  }\n  & npm @npmArgs\n  if ($code -eq 0)"), "Invoke-Npm"), 1);
  expect("the helper: a second relay run", npmRunProblems(WIN, goodPs.replace("  }\n  if ($code -eq 0)", "    & node $SetupCheck tee-errors $NpmErrors npm @npmArgs\n  }\n  if ($code -eq 0)"), "Invoke-Npm"), 1);
  expect("the helper: no relay run", npmRunProblems(WIN, goodPs.replace("    & node $SetupCheck tee-errors $NpmErrors npm @npmArgs\n", ""), "Invoke-Npm"), 1);
  const deletedOnFailure = ["function Invoke-Npm([string]$Kind) {", "  & npm @npmArgs", "  if ($code -ne 0) {", "    & node $SetupCheck tee-errors $NpmErrors npm @npmArgs", "    Remove-Item -LiteralPath $NpmErrors -Force", "  }", "}", "Invoke-Npm app install --no-fund", ""].join("\n");
  expect("the helper: the error text deleted where the call failed", npmRunProblems(WIN, deletedOnFailure, "Invoke-Npm"), 1);
  expect("the helper: the app's install twice", npmRunProblems(WIN, `${goodPs}Invoke-Npm app install --no-fund\n`, "Invoke-Npm"), 1);
  const goodMjs = ["function npmCall(kind, args) {", "  const relay = () => spawnSync(node, [file, \"tee-errors\", errorsFile, \"npm\", ...args]).status === 0;", "  let ok = npm(args).ok;", "  if (!ok) ok = relay();", "  if (ok) {", "    fs.rmSync(errorsFile, { force: true });", "  }", "}", "const appStop = npmCall(\"app\", [\"install\"]);", ""].join("\n");
  const WINMJS = "scripts/install/install-windows.mjs";
  expect("the Node.js helper: one run, one relay run, the delete on success", npmRunProblems(WINMJS, goodMjs, "npmCall"), 0);
  expect("the Node.js helper: the error text deleted after any call", npmRunProblems(WINMJS, goodMjs.replace("  if (ok) {\n    fs.rmSync(errorsFile, { force: true });\n  }", "  fs.rmSync(errorsFile, { force: true });"), "npmCall"), 1);
  expect("the Node.js helper: a third run", npmRunProblems(WINMJS, goodMjs.replace("  if (ok) {", "  ok = npm(args).ok;\n  if (ok) {"), "npmCall"), 1);
  // #333: the Mac's helper is read the same way: the first run as today's call, one more through tee "$NPM_ERRORS", the delete only where the call finished.
  const MACSH = "scripts/install/install-mac.sh";
  const goodSh = [
    "npm_call() {",
    '  local kind="$1" status',
    '  rm -f "$NPM_ERRORS"',
    '  npm "$@"',
    "  status=$?",
    '  if [ "$status" -ne 0 ]; then',
    '    { npm "$@" 2>&1 1>&3 3>&- | tee "$NPM_ERRORS" >&2; status=${PIPESTATUS[0]}; } 3>&1',
    "  fi",
    '  [ "$status" -ne 0 ] || rm -f "$NPM_ERRORS"',
    '  return "$status"',
    "}",
    'npm_call app install --no-fund --no-audit || stop "$NPM_STOP"',
    "",
  ].join("\n");
  expect("the Mac helper: one run, one relay run, the delete on success", npmRunProblems(MACSH, goodSh, "npm_call"), 0);
  expect("the Mac helper: a third run", npmRunProblems(MACSH, goodSh.replace("  fi\n", '  fi\n  npm "$@"\n'), "npm_call"), 1);
  expect("the Mac helper: a second relay run", npmRunProblems(MACSH, goodSh.replace("  fi\n", '  fi\n  { npm "$@" 2>&1 | tee "$NPM_ERRORS" >&2; } 3>&1\n'), "npm_call"), 1);
  expect("the Mac helper: no relay run", npmRunProblems(MACSH, goodSh.replace(/^ {4}\{ npm .*\n/m, "    :\n"), "npm_call"), 1);
  expect("the Mac helper: the error text deleted after any call", npmRunProblems(MACSH, goodSh.replace('  [ "$status" -ne 0 ] || rm -f "$NPM_ERRORS"\n', '  rm -f "$NPM_ERRORS"\n'), "npm_call"), 1);
  expect("the Mac helper: a delete planted in the failure branch", npmRunProblems(MACSH, goodSh.replace("3>&1\n", '3>&1\n    rm -f "$NPM_ERRORS"\n'), "npm_call"), 1);
  expect("the Mac helper: the delete inside an if that tests the call finished", npmRunProblems(MACSH, goodSh.replace('  [ "$status" -ne 0 ] || rm -f "$NPM_ERRORS"\n', '  if [ "$status" -eq 0 ]; then\n    rm -f "$NPM_ERRORS"\n  fi\n'), "npm_call"), 0);
  expect("the Mac helper: the app's install twice", npmRunProblems(MACSH, `${goodSh}npm_call app install --no-fund\n`, "npm_call"), 1);
  expect("the Mac helper: a comment that names npm does not count", npmRunProblems(MACSH, goodSh.replace("  status=$?\n", '  status=$?\n  # npm "$@" once more, through tee "$NPM_ERRORS"\n'), "npm_call"), 0);
  const relayText = "function teeErrors([file]) {\n  const out = fs.openSync(file, \"w\");\n  process.exit(0);\n}\n";
  expect("the relay keeps the file", relayKeepsTextProblems("scripts/install/setup-check.mjs", relayText), 0);
  expect("the relay deletes the file", relayKeepsTextProblems("scripts/install/setup-check.mjs", relayText.replace("  process.exit(0);", "  fs.rmSync(file, { force: true });\n  process.exit(0);")), 1);
  expect("old npm wording in the PowerShell installer", oldNpmWordsProblems(WIN, 'Stop-Setup "Couldn\'t download the parts the app is built from. Check your internet connection, or ask your IT admin whether a proxy is in the way."\n'), 1);
  expect("old npm wording in the Node.js installer", oldNpmWordsProblems(WINMJS, 'return "Such sources often hold new versions back for about a week.";\n'), 1);
  expect("the Node.js download's own words are not npm wording", oldNpmWordsProblems(WIN, 'Stop-Setup "Couldn\'t download Node.js from nodejs.org. Check your internet connection and double-click Install-Mordecai again."\n'), 0);
  expect("old npm wording in the Mac installer (#333)", oldNpmWordsProblems(MACSH, 'echo "Such sources often hold new versions back"\n'), 1);
  expect("the Mac installer's old public words as its fallback", oldNpmWordsProblems(MACSH, 'NPM_STOP="Couldn\'t download $x. Check your internet connection, or ask your IT admin whether a proxy is in the way."\n'), 1);
  expect("the Mac's own fixed sentence names no cause", oldNpmWordsProblems(MACSH, 'NPM_STOP="Couldn\'t install $x. The lines starting with \\"npm error\\" in the Terminal window say what went wrong."\n'), 0);
  expect("npm_trouble named in the Mac installer", oldNpmWordsProblems(MACSH, "npm_trouble() {\n  :\n}\n"), 1);
  expect("npm_trouble named in a comment", oldNpmWordsProblems(MACSH, "# npm_trouble is gone\n"), 1);
  expect("Get-NpmTrouble named in the PowerShell installer", oldNpmWordsProblems(WIN, "function Get-NpmTrouble {\n}\n"), 1);
  expect("npmTrouble named in the Node.js installer", oldNpmWordsProblems(WINMJS, "function npmTrouble() {}\n"), 1);
  expect("old npm wording is read in the installers only", oldNpmWordsProblems("scripts/install/uninstall-mac.sh", 'echo "Such sources often hold new versions back"\n'), 0);
  expect("a bare npm install outside npm_call", npmHelperProblems("x.sh", `${helperSh}npm install --no-fund --no-audit || stop "x"\n`, "npm_call"), 1);
  expect("a bare npm ci outside npm_call", npmHelperProblems("x.sh", `${helperSh}  3) npm ci --prefix "$TOOLS" --no-fund ;;\n`, "npm_call"), 1);

  // Twenty-sixth rule: the pinned download. Each fixture is one curl call in a made-up installer file; the good one passes.
  const unset = ["setlocal", ...CURL_VARIABLES.map((name) => `set "${name}="`)];
  const goodCurl = '"%SystemRoot%\\System32\\curl.exe" -q --proto =https --fail --show-error --progress-bar --connect-timeout %DOWNLOAD_CONNECT_WAIT% --speed-limit %DOWNLOAD_LOW_SPEED% --speed-time %DOWNLOAD_LOW_SPEED_TIME% -o node-download.zip https://nodejs.org/dist/v%PIN_VERSION%/%PIN_FILE%';
  const cmdCall = (call, before = unset, label = ":node_curl") => [label, ...before, call, "endlocal & exit /b %ERRORLEVEL%", ""].join("\r\n");
  const curlCase = (what, text, count, rel = "x.cmd") => expect(`pinned download: ${what}`, pinnedCurlProblems(rel, text), count);
  curlCase("the call as the rule reads it", cmdCall(goodCurl), 0);
  curlCase("no -q", cmdCall(goodCurl.replace(" -q", "")), 1);
  curlCase("-q later in the line", cmdCall(goodCurl.replace(" -q --proto =https", " --proto =https -q")), 1);
  curlCase("CURL_CA_BUNDLE kept", cmdCall(goodCurl, unset.filter((l) => !l.includes("CURL_CA_BUNDLE"))), 1);
  curlCase("the four variables unset with no setlocal, so for the rest of the run", cmdCall(goodCurl, unset.slice(1)), 4);
  curlCase("the variables unset in another label", [":other", ...unset, ":node_curl", goodCurl, ""].join("\r\n"), 4);
  for (const flag of ["-v", "--verbose", "--trace curl.log", "--trace-ascii curl.log", "-L", "--location", "-k", "--insecure", "--ssl-no-revoke", "-sSL"]) {
    curlCase(`carries ${flag}`, cmdCall(goodCurl.replace(" --fail", ` ${flag} --fail`)), 1);
  }
  curlCase("no --proto =https", cmdCall(goodCurl.replace(" --proto =https", "")), 1);
  curlCase("no --fail", cmdCall(goodCurl.replace(" --fail", "")), 1);
  curlCase("no connect wait", cmdCall(goodCurl.replace(" --connect-timeout %DOWNLOAD_CONNECT_WAIT%", "")), 1);
  curlCase("no low-speed limit", cmdCall(goodCurl.replace(" --speed-limit %DOWNLOAD_LOW_SPEED% --speed-time %DOWNLOAD_LOW_SPEED_TIME%", "")), 2);
  curlCase("a connect wait written as a number, not the constant", cmdCall(goodCurl.replace("%DOWNLOAD_CONNECT_WAIT%", "30")), 1);
  curlCase("saved under another name", cmdCall(goodCurl.replace("-o node-download.zip", "-o node-download.zip.part -O").replace("node-download.zip.part", "%PIN_FILE% node-download.zip")), 1);
  curlCase("saved into a path", cmdCall(goodCurl.replace("-o node-download.zip", '-o "%TOOLS%\\node-download.zip"')), 1);
  curlCase("from another host", cmdCall(goodCurl.replace("https://nodejs.org/dist/", "https://mirror.example/dist/")), 1);
  curlCase("over http", cmdCall(goodCurl.replace("https://nodejs.org", "http://nodejs.org")), 1);
  curlCase("curl by name", cmdCall(goodCurl.replace('"%SystemRoot%\\System32\\curl.exe"', "curl.exe")), 1);
  curlCase("the Mac's call form", "/usr/bin/env -u CURL_CA_BUNDLE -u SSL_CERT_FILE -u SSL_CERT_DIR -u CURL_HOME /usr/bin/curl -q --proto =https --fail --connect-timeout 30 --speed-limit 1000 --speed-time 60 -o node-download.tar.gz \"https://nodejs.org/dist/v$version/$file\"\n", 0, "x.sh");
  curlCase("the Mac's call keeping CURL_HOME", "/usr/bin/env -u CURL_CA_BUNDLE -u SSL_CERT_FILE -u SSL_CERT_DIR /usr/bin/curl -q --proto =https --fail --connect-timeout 30 --speed-limit 1000 --speed-time 60 -o node-download.tar.gz \"https://nodejs.org/dist/v$version/$file\"\n", 1, "x.sh");
  curlCase("another curl that saves another file is not the pinned download", 'curl.exe -fsSL -o "%WORK%\\mordecai.zip" "%URL%"\r\n', 0);
  const effort = (what, text, count, rel = "x.cmd") => expect(`best-effort revocation: ${what}`, bestEffortProblems(rel, text), count);
  effort("on the pinned download", cmdCall(goodCurl.replace(" -q", " -q --ssl-revoke-best-effort")), 1);
  effort("in a retry label", cmdCall(goodCurl.replace(" -q", " -q --ssl-revoke-best-effort"), unset, ":node_curl_retry"), 0);
  effort("in the retry function", "function Invoke-NodeDownloadRetry {\n  & curl.exe -q --ssl-revoke-best-effort\n}\n", 0, "x.ps1");
  effort("in another function", "function Get-Node {\n  & curl.exe -q --ssl-revoke-best-effort\n}\n", 1, "x.ps1");
  effort("in a comment", "rem never --ssl-revoke-best-effort outside the retry\r\n", 0);

  // The one more try (#343): a made-up getter, its lookup and download each repeated in a retry reached from the 35/60 line.
  const lookupCall = (more = "") => `for /f "delims=" %%u in ('%SystemRoot%\\System32\\curl.exe -fsSLI${more} -m 30 -o nul -w "%%{url_effective}" "https://github.com/%REPO%/releases/latest" 2^>nul') do set "LATEST=%%u"`;
  const downloadCall = (more = "") => `"%SystemRoot%\\System32\\curl.exe" -fsSL${more} -o "%WORK%\\mordecai.zip" "%URL%"`;
  const madeUpGetter = (o = {}) =>
    [
      ":start",
      o.lookup ?? lookupCall(),
      ":tag_known",
      o.first ?? downloadCall(),
      "if errorlevel 1 goto download_failed",
      "goto downloaded",
      ...(o.more ?? []),
      ":download_failed",
      'set "DOWNLOAD_CODE=%errorlevel%"',
      o.entry ?? 'if not defined MORDECAI_ARCHIVE if not defined RETRIED for %%c in (35 60) do if "%DOWNLOAD_CODE%"=="%%c" goto certificate_retry',
      "echo Setup stopped: couldn't download Mordecai.",
      "goto done",
      ":certificate_retry",
      'set "RETRIED=1"',
      "if defined TAG goto certificate_retry_download",
      o.retryLookup ?? lookupCall(" --ssl-revoke-best-effort"),
      ":certificate_retry_download",
      o.retry ?? `${downloadCall(" --ssl-revoke-best-effort")} 2>"%WORK%\\curl-error.txt"`,
      'if "%errorlevel%"=="0" goto downloaded',
      "goto download_failed",
      ":downloaded",
      ":done",
      "",
    ].join("\r\n");
  const retryCase = (what, text, count, rel = "x.cmd") => expect(`one more try: ${what}`, [...bestEffortProblems(rel, text), ...curlRetryProblems(rel, text)], count);
  retryCase("the made-up getter as the rule reads it", madeUpGetter(), 0);
  retryCase("its retry lacks the option", madeUpGetter({ retry: `${downloadCall()} 2>"%WORK%\\curl-error.txt"` }), 1);
  retryCase("its retry is reached from another code", madeUpGetter({ entry: 'for %%c in (35 7) do if "%DOWNLOAD_CODE%"=="%%c" goto certificate_retry' }), 1);
  retryCase("its retry is reached from any failure", madeUpGetter({ entry: "goto certificate_retry" }), 1);
  retryCase("its retry is called from another line", madeUpGetter({ more: ["call :certificate_retry_download"] }), 1);
  retryCase("a first-try download carries --ssl-revoke-best-effort", madeUpGetter({ first: downloadCall(" --ssl-revoke-best-effort") }), 1);
  retryCase("a curl.exe download has no retry", madeUpGetter({ more: ['"%SystemRoot%\\System32\\curl.exe" -fsSL -o "%WORK%\\other.zip" "%OTHER%"'] }), 1);
  retryCase("a lookup has no retry", madeUpGetter({ retryLookup: "rem no lookup again" }), 1);
  retryCase("a lookup that no download follows", madeUpGetter({ more: [lookupCall()] }), 1);
  // The getter's proxy (#380): a made-up getter as the thirty-first rule reads it, and each way it goes wrong.
  const proxyGetter = ({ entry, retryCall, success, handOn, before, more = [] } = {}) =>
    [
      ":download_failed",
      entry ?? 'if defined PROXY_DIFFERS for %%c in (5 6 7 28 56) do if "%DOWNLOAD_CODE%"=="%%c" goto download_retry',
      "goto download_stop",
      ":download_retry",
      retryCall ?? '"%SystemRoot%\\System32\\curl.exe" -fsSL -x "http://%PROXY_ADDRESS%" --ssl-revoke-best-effort -o "%WORK%\\mordecai.zip" "%URL%" 2>"%WORK%\\curl-error.txt"',
      'set "RETRY_CODE=%errorlevel%"',
      success ?? 'if "%RETRY_CODE%"=="0" if defined PROXY_DIFFERS goto proxy_hand_on',
      before ?? "goto download_stop",
      ":proxy_hand_on",
      ...(handOn ?? [
        'set "HTTPS_PROXY=http://%PROXY_ADDRESS%"',
        'set "HTTP_PROXY=http://%PROXY_ADDRESS%"',
        'set "HAND_ON_KEPT="',
        `for /f "tokens=1* delims==" %%a in ('set NO_PROXY 2^>nul') do if /i "%%a"=="NO_PROXY" (set "NO_PROXY=%%b,localhost,127.0.0.1,::1" & set "HAND_ON_KEPT=1")`,
        'if not defined HAND_ON_KEPT set "NO_PROXY=localhost,127.0.0.1,::1"',
        'set "NODE_USE_ENV_PROXY=1"',
      ]),
      "goto downloaded",
      ":download_stop",
      ...Object.values(GETTER_PROXY_WORDS).map((s) => `echo ${s.replaceAll("<N>", "%STOP_CODE%")}`),
      ...more,
      ":downloaded",
      "",
    ].join("\r\n");
  const getterCase = (what, text, count) => {
    const rel = GETTER_PROXY.rel;
    expect(`the getter's proxy: ${what}`, [...getterProxyProblems(rel, text), ...cmdProxyProblems(rel, text), ...curlRetryProblems(rel, text), ...retryVariableProblems(rel, text, RETRY_HELPERS[rel])], count);
  };
  getterCase("the made-up getter as the rule reads it", proxyGetter(), 0);
  getterCase("a curl -x outside a retry label", proxyGetter({ more: ['"%SystemRoot%\\System32\\curl.exe" -fsSL -x "http://%PROXY_ADDRESS%" -o nul "%URL%"'] }), 1);
  getterCase("a curl -x with another proxy than the reader's", proxyGetter({ retryCall: '"%SystemRoot%\\System32\\curl.exe" -fsSL -x "%HTTPS_PROXY%" --ssl-revoke-best-effort -o "%WORK%\\mordecai.zip" "%URL%"' }), 2);
  getterCase("a curl --proxy with a raw value", proxyGetter({ retryCall: '"%SystemRoot%\\System32\\curl.exe" -fsSL --proxy "http://%PROXY_SERVER%" --ssl-revoke-best-effort -o "%WORK%\\mordecai.zip" "%URL%"' }), 1);
  getterCase("the retry reached from a connection code without a found proxy", proxyGetter({ entry: 'for %%c in (5 6 7 28 56) do if "%DOWNLOAD_CODE%"=="%%c" goto download_retry' }), 1);
  getterCase("the retry reached from any connection code", proxyGetter({ entry: 'if defined PROXY_DIFFERS for %%c in (5 6 7 28 52 56) do if "%DOWNLOAD_CODE%"=="%%c" goto download_retry' }), 2);
  getterCase("connection codes that leave one out", proxyGetter({ more: ['for %%c in (5 6 7 56) do if "%STOP_CODE%"=="%%c" set "STOP_NETWORK=1"'] }), 1);
  getterCase("a hand-on that overwrites NO_PROXY", proxyGetter({ handOn: ['set "HTTPS_PROXY=http://%PROXY_ADDRESS%"', 'set "HTTP_PROXY=http://%PROXY_ADDRESS%"', 'set "NO_PROXY=localhost,127.0.0.1,::1"', 'set "NODE_USE_ENV_PROXY=1"'] }), 2);
  getterCase("a hand-on that leaves out NODE_USE_ENV_PROXY", proxyGetter({ handOn: ['set "HTTPS_PROXY=http://%PROXY_ADDRESS%"', 'set "HTTP_PROXY=http://%PROXY_ADDRESS%"', `for /f "tokens=1* delims==" %%a in ('set NO_PROXY 2^>nul') do if /i "%%a"=="NO_PROXY" (set "NO_PROXY=%%b,localhost,127.0.0.1,::1" & set "HAND_ON_KEPT=1")`, 'if not defined HAND_ON_KEPT set "NO_PROXY=localhost,127.0.0.1,::1"'] }), 1);
  getterCase("a hand-on that also sets ALL_PROXY", proxyGetter({ handOn: ['set "HTTPS_PROXY=http://%PROXY_ADDRESS%"', 'set "HTTP_PROXY=http://%PROXY_ADDRESS%"', 'set "ALL_PROXY=http://%PROXY_ADDRESS%"', `for /f "tokens=1* delims==" %%a in ('set NO_PROXY 2^>nul') do if /i "%%a"=="NO_PROXY" (set "NO_PROXY=%%b,localhost,127.0.0.1,::1" & set "HAND_ON_KEPT=1")`, 'if not defined HAND_ON_KEPT set "NO_PROXY=localhost,127.0.0.1,::1"', 'set "NODE_USE_ENV_PROXY=1"'] }), 1);
  getterCase("a hand-on reached without a tested retry", proxyGetter({ success: "goto proxy_hand_on" }), 1);
  getterCase("a hand-on reached from outside a retry", proxyGetter({ more: ['if "%DOWNLOAD_CODE%"=="0" if defined PROXY_DIFFERS goto proxy_hand_on'] }), 1);
  getterCase("a hand-on fallen into", proxyGetter({ before: 'set "RETRY_DONE=1"' }), 1);
  getterCase("a proxy stop worded otherwise", proxyGetter().replace("echo This computer is set to use a proxy, and", "echo This computer uses a proxy, and"), 1);
  for (const line of ["echo %HTTPS_PROXY%", 'if "%https_proxy%"=="" goto x', "set P=%All_Proxy:~0,7%", 'echo "%NO_PROXY%"', "set HTTP_PROXY 2>nul | findstr /b /c:x"]) {
    expect(`the getter's proxy: a raw proxy value or a spaced set pipe: ${line}`, cmdProxyProblems("x.cmd", `${line}\r\n`), 1);
  }
  for (const line of ['"%SystemRoot%\\System32\\curl.exe" -fsSL -x "http://%PROXY_ADDRESS%" -U "%USERNAME%:" -o nul "%URL%"', '"%SystemRoot%\\System32\\curl.exe" -fsSL --proxy-ntlm -o nul "%URL%"', '"%SystemRoot%\\System32\\curl.exe" -fsSL --proxy-negotiate -o nul "%URL%"']) {
    expect(`the getter's proxy: a sign-in: ${line}`, cmdProxyProblems("x.cmd", `${line}\r\n`), 1);
  }
  for (const line of ["if defined HTTPS_PROXY goto x", "set HTTPS_PROXY 2>nul| findstr /i /x /c:\"HTTPS_PROXY=%PROXY_ADDRESS%\" >nul", "rem %HTTPS_PROXY% in a comment"]) {
    expect(`the getter's proxy, allowed: ${line}`, cmdProxyProblems("x.cmd", `${line}\r\n`), 0);
  }
  expect("the getter's proxy: reg.exe by a bare name", fullPathProblems(GETTER_PROXY.rel, 'for /f "tokens=1,2,*" %%a in (\'reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings" 2^>nul\') do echo %%a\r\n'), 1);
  expect("the getter's proxy: reg.exe by full path", fullPathProblems(GETTER_PROXY.rel, 'for /f "tokens=1,2,*" %%a in (\'"%SystemRoot%\\System32\\reg.exe" query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings" 2^>nul\') do echo %%a\r\n'), 0);
  const psRetry = (call) =>
    [
      "function Get-Thing {",
      '  & "$env:SystemRoot\\System32\\curl.exe" -q --fail -o node-download.zip "https://nodejs.org/dist/v1/x.zip"',
      "  $code = $LASTEXITCODE",
      `  ${call}`,
      "}",
      "function Invoke-NodeDownloadRetry {",
      '  & "$env:SystemRoot\\System32\\curl.exe" -q --fail --ssl-revoke-best-effort -o node-download.zip "https://nodejs.org/dist/v1/x.zip"',
      "}",
      "",
    ].join("\n");
  retryCase("PowerShell: the retry function called on the 35/60 line", psRetry("if ($code -in 35, 60) { $fetched = Invoke-NodeDownloadRetry $pin $code }"), 0, "x.ps1");
  retryCase("PowerShell: the retry function called after any failure", psRetry("if ($code -ne 0) { $fetched = Invoke-NodeDownloadRetry $pin $code }"), 1, "x.ps1");
  retryCase("PowerShell: the retry function called on a wider list", psRetry("if ($code -in 35, 60, 7) { $fetched = Invoke-NodeDownloadRetry $pin $code }"), 1, "x.ps1");
  retryCase("PowerShell: a function whose name holds retry but that calls no curl.exe isn't a curl retry", psRetry("if ($code -in 35, 60) { $fetched = Invoke-NodeDownloadRetry $pin $code }") + "function Set-RetryVariables([string]$Retry) {\n  $env:X = $Retry\n}\nSet-RetryVariables 'x'\n", 0, "x.ps1");
  retryCase("PowerShell: a download with no retry", psRetry("$fetched = $false").replace(/function Invoke-NodeDownloadRetry \{[\s\S]*?\n\}\n/, ""), 1, "x.ps1");
  // The proxy stop after a retry through the proxy (#377): each Windows shell's list is CURL_PROXY_STOP_CODES, in its order.
  const stopList = (codes) => `for %%c in (${codes}) do if "%RETRY_CODE%"=="%%c" goto proxy_stop_retried`;
  const psStopList = (codes) => `  if ($ProxyAddress -and $code -in ${codes}) { Stop-NodeDownload 'proxy' }`;
  expect("the proxy stop codes: the getter's list as the Module's", proxyStopCodeProblems("x.cmd", stopList("5 6 7 22 28 35 52 56")), 0);
  expect("the proxy stop codes: PowerShell's list as the Module's", proxyStopCodeProblems("x.ps1", psStopList("5, 6, 7, 22, 28, 35, 52, 56")), 0);
  expect("the proxy stop codes: a cmd list without 22", proxyStopCodeProblems("x.cmd", stopList("5 6 7 28 35 52 56")), 1);
  expect("the proxy stop codes: a PowerShell list with another code", proxyStopCodeProblems("x.ps1", psStopList("5, 6, 7, 22, 28, 35, 52, 56, 60")), 1);
  expect("the proxy stop codes: in another order", proxyStopCodeProblems("x.cmd", stopList("7 5 6 22 28 35 52 56")), 1);
  expect("the proxy stop codes: no list at all", proxyStopCodeProblems("x.cmd", 'for %%c in (35 60 5 6 7 28 56) do if "%RETRY_CODE%"=="%%c" goto retry'), 1);
  expect("the proxy stop codes: a list in a comment isn't one", proxyStopCodeProblems("x.ps1", `# ${psStopList("5, 6, 7, 35")}`), 1);
  // The certificate stop after the retry: the same codes and names in every shell (CERTIFICATE_STOP_CODES, CERTIFICATE_STOP_NAMES).
  const findNames = (names = CERTIFICATE_STOP_NAMES) => names.map((name) => `/c:"${name}"`).join(" ");
  const cmdStop = (o = {}) =>
    madeUpGetter({
      more: [
        'set "CERTIFICATE_STOP="',
        o.stop ?? 'if "%RETRY_CODE%"=="60" set "CERTIFICATE_STOP=1"',
        o.older ?? 'if "%RETRY_CODE%"=="2" if "%FIRST_CODE%"=="60" set "CERTIFICATE_STOP=1"',
        o.named ?? `if "%RETRY_CODE%"=="35" findstr /i ${findNames(o.names)} "%WORK%\\curl-error.txt" >nul 2>&1 && set "CERTIFICATE_STOP=1"`,
        "if not defined CERTIFICATE_STOP goto download_failed",
      ],
    });
  const stopCase = (what, text, count, rel = "x.cmd") => expect(`certificate stop: ${what}`, certificateStopProblems(rel, text), count);
  stopCase("the made-up getter's stop as the rule reads it", cmdStop(), 0);
  stopCase("a retry with no stop after it", madeUpGetter(), 1);
  stopCase("the stop on another code alone", cmdStop({ stop: 'if "%RETRY_CODE%"=="7" set "CERTIFICATE_STOP=1"' }), 1);
  stopCase("a second code alone", cmdStop({ stop: 'if "%RETRY_CODE%"=="60" set "CERTIFICATE_STOP=1"\r\nif "%RETRY_CODE%"=="7" set "CERTIFICATE_STOP=1"' }), 1);
  stopCase("curl's line read on another code", cmdStop({ named: `if "%RETRY_CODE%"=="7" findstr /i ${findNames()} "%WORK%\\curl-error.txt" >nul 2>&1 && set "CERTIFICATE_STOP=1"` }), 1);
  stopCase("the older curl's stop after another first code", cmdStop({ older: 'if "%RETRY_CODE%"=="2" if "%FIRST_CODE%"=="35" set "CERTIFICATE_STOP=1"' }), 1);
  stopCase("no older curl's stop", cmdStop({ older: "rem none" }), 1);
  stopCase("a name left out", cmdStop({ names: CERTIFICATE_STOP_NAMES.slice(1) }), 1);
  stopCase("a name added", cmdStop({ names: [...CERTIFICATE_STOP_NAMES, "SEC_E_WRONG_PRINCIPAL"] }), 1);
  const psStop = (o = {}) =>
    [
      "function Invoke-NodeDownloadRetry($Pin, [int]$FirstCode) {",
      '  & "$env:SystemRoot\\System32\\curl.exe" -q --fail --ssl-revoke-best-effort -o node-download.zip "https://nodejs.org/dist/v1/x.zip"',
      "  $code = $LASTEXITCODE",
      `  $named = ($said -join "\`n") -match '${(o.names ?? CERTIFICATE_STOP_NAMES).join("|")}'`,
      `  ${o.test ?? "if ($code -eq 60 -or ($code -eq 35 -and $named) -or ($code -eq 2 -and $FirstCode -eq 60)) { Stop-NodeDownload 'certificate' }"}`,
      "}",
      "",
    ].join("\n");
  stopCase("PowerShell: the stop as the rule reads it", psStop(), 0, "x.ps1");
  stopCase("PowerShell: no stop", psStop({ test: "return $false" }), 1, "x.ps1");
  stopCase("PowerShell: the stop on another code alone", psStop({ test: "if ($code -eq 7 -or ($code -eq 35 -and $named) -or ($code -eq 2 -and $FirstCode -eq 60)) { Stop-NodeDownload 'certificate' }" }), 1, "x.ps1");
  stopCase("PowerShell: curl's line read on another code", psStop({ test: "if ($code -eq 60 -or ($code -eq 7 -and $named) -or ($code -eq 2 -and $FirstCode -eq 60)) { Stop-NodeDownload 'certificate' }" }), 1, "x.ps1");
  stopCase("PowerShell: the older curl's stop after another first code", psStop({ test: "if ($code -eq 60 -or ($code -eq 35 -and $named) -or ($code -eq 2 -and $FirstCode -eq 35)) { Stop-NodeDownload 'certificate' }" }), 1, "x.ps1");
  stopCase("PowerShell: a name left out", psStop({ names: CERTIFICATE_STOP_NAMES.slice(0, -1) }), 1, "x.ps1");
  // The test certificate's name: only its stand-in names it.
  expect("test certificate: an installer file names it", testCertificateProblems("scripts/install/x.ps1", `$name = '${PROXY_CERTIFICATE_NAME}'\n`, PROXY_CERTIFICATE_NAME), 1);
  expect("test certificate: a scenario names it", testCertificateProblems("tests/installer/scenarios.ps1", `Saw = @('${PROXY_CERTIFICATE_NAME}')\n`, PROXY_CERTIFICATE_NAME), 1);
  expect("test certificate: its stand-in names it", testCertificateProblems(TEST_CERTIFICATE_OWNER, `export const PROXY_CERTIFICATE_NAME = "${PROXY_CERTIFICATE_NAME}";\n`, PROXY_CERTIFICATE_NAME), 0);

  // One fallback shell: the list read, no pin of its own, the tools by full path, the checks in order.
  const shell = [
    'set "DOWNLOADS=%~dp0downloads.txt"',
    'if not exist "%SystemRoot%\\System32\\curl.exe" goto node_no_tools',
    'if not exist "%SystemRoot%\\System32\\tar.exe" goto node_no_tools',
    cmdCall(goodCurl),
    `for /f "skip=1 delims=" %%h in ('"%SystemRoot%\\System32\\certutil.exe" -hashfile node-download.zip SHA256 2^>nul') do set "GOT_HASH=%%h"`,
    'call :is_hash "%GOT_HASH%"',
    'if not "%GOT_HASH%"=="%PIN_HASH%" goto node_mismatch',
    '"%SystemRoot%\\System32\\tar.exe" -xf node-download.zip -C node-unpack --strip-components=1 >nul 2>&1',
    "echo This version of Windows has no built-in curl and tar, which setup downloads Node.js with.",
    "",
  ].join("\r\n");
  const order = (what, text, count) => expect(`fallback shell: ${what}`, fallbackShellProblems("x.cmd", text), count);
  order("the shell as the rule reads it", shell, 0);
  order("no downloads list read", shell.replace("downloads.txt", "pins.txt"), 1);
  order("a 64-hex pin of its own", `${shell}set "PIN_HASH=${"a".repeat(64)}"\r\n`, 1);
  order("a Node.js version of its own", `${shell}set "PIN_VERSION=24.24.0"\r\n`, 1);
  order("certutil by name", shell.replace('"%SystemRoot%\\System32\\certutil.exe"', "certutil"), 1);
  order("tar by name", shell.replace('"%SystemRoot%\\System32\\tar.exe" -xf', "tar -xf"), 1);
  order("the hash checked after the unpack", shell.replace(/^(for \/f .*)\r\n([\s\S]*?)\r\n(".*tar\.exe" -xf.*)$/m, "$3\r\n$1\r\n$2"), 1);
  order("no check for curl", shell.replace(/^if not exist .*curl\.exe.*\r\n/m, ""), 1);
  order("the check for tar after the download", shell.replace(/^(if not exist .*tar\.exe.*)\r\n([\s\S]*?endlocal[^\r\n]*)\r\n/m, "$2\r\n$1\r\n"), 1);
  order("no pinned download", shell.replace(goodCurl, "rem no download"), 1);
  order("the hash compared before its format check", shell.replace(/^call :is_hash.*\r\n(if not .*node_mismatch)\r\n/m, '$1\r\ncall :is_hash "%GOT_HASH%"\r\n'), 1);
  order("the hash compared with no format check", shell.replace(/^call :is_hash.*\r\n/m, ""), 1);

  // The same order on the PowerShell route (#327): one function, the hash lowercased and format-checked before the compare.
  const goodCurlPs = '& "$env:SystemRoot\\System32\\curl.exe" -q --proto =https --fail --show-error --progress-bar --connect-timeout $DownloadConnectWait --speed-limit $DownloadLowSpeed --speed-time $DownloadLowSpeedTime -o node-download.zip "https://nodejs.org/dist/v$($pin.Version)/$($pin.File)"';
  const shellPs = [
    "$Downloads = Join-Path $PSScriptRoot 'downloads.txt'",
    "function Install-OwnNode {",
    '  if (-not (Test-Path -LiteralPath "$env:SystemRoot\\System32\\curl.exe") -or -not (Test-Path -LiteralPath "$env:SystemRoot\\System32\\tar.exe")) { Stop-NodeDownload \'no-tools\' }',
    ...CURL_VARIABLES.map((name) => `  $env:${name} = $null`),
    `  ${goodCurlPs}`,
    `  $got = "$((Get-FileHash -LiteralPath 'node-download.zip' -Algorithm SHA256 -ErrorAction SilentlyContinue).Hash)".ToLowerInvariant()`,
    "  if ($got -cnotmatch '^[0-9a-f]{64}$') { Stop-NodeDownload 'unchecked' }",
    "  if ($got -cne $pin.Hash) { Stop-NodeDownload 'mismatch' }",
    '  & "$env:SystemRoot\\System32\\tar.exe" -xf node-download.zip -C node-unpack --strip-components=1 2>&1 | Out-Null',
    "}",
    "function Stop-NodeDownload([string]$Kind) {",
    '  $text = switch ($Kind) { \'no-tools\' { "This version of Windows has no built-in curl and tar, which setup downloads Node.js with." } }',
    "}",
    "",
  ].join("\r\n");
  const orderPs = (what, text, count) => expect(`fallback shell, PowerShell: ${what}`, fallbackShellProblems("x.ps1", text), count);
  orderPs("the shell as the rule reads it (a message naming tar is no tar run by name)", shellPs, 0);
  expect("pinned download, PowerShell: the call as the rule reads it", pinnedCurlProblems("x.ps1", shellPs), 0);
  // The PowerShell branch of the rule can fail too: a certificate variable kept, and curl reading a personal settings file.
  expect("pinned download, PowerShell: CURL_CA_BUNDLE kept", pinnedCurlProblems("x.ps1", shellPs.replace(/^.*\$env:CURL_CA_BUNDLE = \$null.*\r\n/m, "")), 1);
  expect("pinned download, PowerShell: no -q", pinnedCurlProblems("x.ps1", shellPs.replace(goodCurlPs, goodCurlPs.replace(" -q", ""))), 1);
  orderPs("a Get-FileHash compare without the format check", shellPs.replace(/^.*-cnotmatch.*\r\n/m, ""), 1);
  orderPs("the format check after the compare", shellPs.replace(/^(.*-cnotmatch.*)\r\n(.*-cne .*)\r\n/m, "$2\r\n$1\r\n"), 1);
  orderPs("a format check that ignores case", shellPs.replace("-cnotmatch", "-notmatch"), 1);
  orderPs("Get-FileHash's result not lowercased", shellPs.replace(".ToLowerInvariant()", ""), 1);
  orderPs("the hash never compared with the pin", shellPs.replace(/^.*-cne .*\r\n/m, ""), 1);
  orderPs("tar by name", shellPs.replace('& "$env:SystemRoot\\System32\\tar.exe" -xf', "& tar.exe -xf"), 1);
  orderPs("a version written in an address", shellPs.replace("v$($pin.Version)", "v24.11.1"), 1);
  orderPs("no check for tar", shellPs.replace(' -or -not (Test-Path -LiteralPath "$env:SystemRoot\\System32\\tar.exe")', ""), 1);

  // The download constants: once each, whole numbers, the same in both Windows shells.
  const constCmd = 'set "DOWNLOAD_CONNECT_WAIT=30"\r\nset "DOWNLOAD_LOW_SPEED=1000"\r\nset "DOWNLOAD_LOW_SPEED_TIME=60"\r\n';
  const constPs = "$DownloadConnectWait = 30\r\n$DownloadLowSpeed = 1000\r\n$DownloadLowSpeedTime = 60\r\n";
  expect("download constants the same", downloadConstantProblems({ cmd: constCmd, ps: constPs }), 0);
  expect("download constants that differ", downloadConstantProblems({ cmd: constCmd, ps: constPs.replace("= 30", "= 20") }), 1);
  expect("a download constant missing", downloadConstantProblems({ cmd: constCmd.replace(/^set "DOWNLOAD_LOW_SPEED=.*\r\n/m, ""), ps: constPs }), 1);
  expect("a download constant named twice", downloadConstantProblems({ cmd: constCmd + 'set "DOWNLOAD_CONNECT_WAIT=30"\r\n', ps: constPs }), 1);
  expect("a download constant that isn't a number", downloadConstantProblems({ cmd: constCmd, ps: constPs.replace("= 1000", "= '1000'") }), 1);

  // The global-change forms of the download (#326): any User or Machine SetEnvironmentVariable, reg add on an Environment key.
  for (const [rel, line] of [
    ["x.ps1", "[Environment]::SetEnvironmentVariable('Path', \"$node;$path\", 'User')"],
    ["x.ps1", "[Environment]::SetEnvironmentVariable('MORDECAI_NODE', $dir, [EnvironmentVariableTarget]::Machine)"],
    ["x.cmd", 'reg add "HKCU\\Environment" /v Path /t REG_EXPAND_SZ /d "%TOOLS%\\node;%PATH%" /f'],
  ]) {
    expect(`no global change: ${line}`, globalChangeProblems(rel, `${line}\n`), 1);
  }
  expect("no global change, allowed: PATH for the run", globalChangeProblems("x.cmd", 'set "PATH=%TOOLS%\\node;%PATH%"\n'), 0);
  expect("no global change, allowed: a Process-scope variable", globalChangeProblems("x.ps1", "[Environment]::SetEnvironmentVariable('Path', $p, 'Process')\n"), 0);

  // Twenty-seventh rule: the Mac's fetch (#366). Each fixture is a made-up Mac installer; the good one passes.
  {
    const MAC = "scripts/install/install-mac.sh";
    const envCurl = "/usr/bin/env -u CURL_CA_BUNDLE -u SSL_CERT_FILE -u SSL_CERT_DIR -u CURL_HOME /usr/bin/curl";
    const flags = '--proto =https --fail --connect-timeout "$DOWNLOAD_CONNECT_WAIT" --speed-limit "$DOWNLOAD_LOW_SPEED" --speed-time "$DOWNLOAD_LOW_SPEED_TIME"';
    const nodeUrl = '"https://nodejs.org/dist/v$VERSION/$NAME"';
    const curlLine = `  ${envCurl} -q ${flags} -o "$FILE" ${nodeUrl} || { rm -f "$FILE"; return 2; }`;
    const shaLine = `  got="$(/usr/bin/shasum -a 256 "$FILE" 2>/dev/null | cut -d' ' -f1)" || got=""`;
    const hexCheck = ["  if ! printf '%s' \"$got\" | /usr/bin/grep -Eq '^[0-9a-f]{64}$'; then", '    rm -f "$FILE"', "    return 3", "  fi"].join("\n");
    const compare = '  [ "$got" = "$WANT" ] || { rm -f "$FILE"; return 4; }';
    const tarLine = '  /usr/bin/tar -xzf "$FILE" -C "$UNPACK" --strip-components=1 || return 5';
    const constants = ["NODE_FLOOR=24", "DOWNLOAD_CONNECT_WAIT=30", "DOWNLOAD_LOW_SPEED=1000", "DOWNLOAD_LOW_SPEED_TIME=60"].join("\n");
    const routine = (curl = curlLine, sha = shaLine, check = hexCheck, cmp = compare, tar = tarLine) => ["fetch_pinned() {", '  step "Downloading $1"', curl, sha, check, cmp, tar, "}"].join("\n");
    const fullNodeCall = 'fetch_pinned node node-unpack --version "Node.js" node-version node node-download.tar.gz nodejs.org 0';
    const installer = (r = routine(), tail = fullNodeCall) => [constants, "DOWNLOADS=\"$APP_DIR/scripts/install/downloads.txt\"", r, tail, ""].join("\n");
    const fetchCase = (what, text, count, presence = false) => expect(`Mac fetch: ${what}`, macFetchProblems(MAC, text, presence), count);
    const withCurl = (change) => installer(routine(curlLine.replace(...change)));

    fetchCase("the fetch as the rules read it", installer(), 0);
    fetchCase("no routine yet, nothing to read (vacuous)", "echo hello\n", 0);
    fetchCase("the guide's printf of a curl line is not a fetch", "printf 'if script=\"$(curl -fsSL %q)\"; then' \"$url\"\n", 0);
    fetchCase("the Module asked about curl (retry-env curl) is not a fetch", installer(routine(`${curlLine}\n  retry="$(node "$SETUP_CHECK" retry-env curl "$FETCH_CODE")" || return 1`)), 0);
    // The curl call's form.
    fetchCase("a bare curl", withCurl(["/usr/bin/curl", "curl"]), 1);
    fetchCase("a fetch without -q", withCurl([" -q ", " "]), 1);
    fetchCase("-q later in the line", withCurl([" -q --proto =https", " --proto =https -q"]), 1);
    fetchCase("a fetch that keeps CURL_CA_BUNDLE", withCurl(["-u CURL_CA_BUNDLE ", ""]), 1);
    fetchCase("a fetch that keeps CURL_HOME", withCurl([" -u CURL_HOME", ""]), 1);
    fetchCase("a fetch with no env at all", withCurl(["/usr/bin/env -u CURL_CA_BUNDLE -u SSL_CERT_FILE -u SSL_CERT_DIR -u CURL_HOME ", ""]), 4);
    for (const flag of ["-v", "--verbose", "--trace curl.log", "--trace-ascii curl.log", "-k", "--insecure", "--ssl-no-revoke", "--ssl-revoke-best-effort", "--cacert root.pem", "--capath /certs", "--proxy-insecure", "--doh-insecure", "--location-trusted"]) {
      fetchCase(`a fetch carrying ${flag}`, withCurl([" --fail ", ` --fail ${flag} `]), 1);
    }
    fetchCase("a revocation switch in the retry", installer(`${routine()}\nfetch_pinned_retry() {\n${curlLine.replace(" -q ", " -q --ssl-revoke-best-effort ")}\n}`), 1);
    // The options every call carries.
    fetchCase("no --proto =https", withCurl([" --proto =https", ""]), 1);
    fetchCase("--proto allowing http", withCurl(["--proto =https", "--proto =http,https"]), 1);
    fetchCase("no --fail", withCurl([" --fail", ""]), 1);
    fetchCase("no connect wait", withCurl([' --connect-timeout "$DOWNLOAD_CONNECT_WAIT"', ""]), 1);
    fetchCase("no low-speed limit", withCurl([' --speed-limit "$DOWNLOAD_LOW_SPEED" --speed-time "$DOWNLOAD_LOW_SPEED_TIME"', ""]), 2);
    fetchCase("a connect wait written as a number, not the constant", withCurl(['"$DOWNLOAD_CONNECT_WAIT"', "30"]), 1);
    // Redirects, per host.
    fetchCase("a redirect flag on the nodejs.org call", withCurl([" --fail ", " --fail -L "]), 1);
    fetchCase("--location on the nodejs.org call", withCurl([" --fail ", " --fail --location "]), 1);
    const gitHubUrl = '"https://github.com/example/tool/releases/download/v$VERSION/$NAME"';
    const gitHub = (extra) => withCurl([nodeUrl, `${extra} ${gitHubUrl}`.trim()]);
    fetchCase("the GitHub call with no redirect", gitHub(""), 0);
    fetchCase("the GitHub call with redirects, HTTPS only and a named most", gitHub('-L --proto-redir =https --max-redirs "$MOST"'), 0);
    fetchCase("the GitHub call without --proto-redir =https", gitHub('-L --max-redirs "$MOST"'), 1);
    fetchCase("the GitHub call with --proto-redir allowing http", gitHub('-L --proto-redir =http,https --max-redirs "$MOST"'), 1);
    fetchCase("the GitHub call without a most redirects", gitHub("-L --proto-redir =https"), 1);
    fetchCase("the GitHub call over http", gitHub("").replace("https://github.com", "http://github.com"), 1);
    fetchCase("the nodejs.org call from another host", withCurl(["https://nodejs.org/dist/", "https://mirror.example/dist/"]), 1);
    fetchCase("the nodejs.org call over http", withCurl(["https://nodejs.org/dist/", "http://nodejs.org/dist/"]), 1);
    fetchCase("the nodejs.org call that names a download page", withCurl(["https://nodejs.org/dist/v$VERSION/$NAME", "https://nodejs.org/en/download"]), 1);
    fetchCase("a call of the routine for nodejs.org", installer(routine(), fullNodeCall), 0);
    fetchCase("a call of the routine in a command substitution", installer(routine(), `kind="$(${fullNodeCall})"`), 0);
    fetchCase("a node call that grants 5 redirects", installer(routine(), fullNodeCall.replace("nodejs.org 0", "nodejs.org 5")), 1);
    fetchCase("a node call with another redirect host", installer(routine(), fullNodeCall.replace("nodejs.org 0", "github.com 3")), 1);
    fetchCase("a node call that hands on no redirect host or most", installer(routine(), fullNodeCall.replace(" nodejs.org 0", "")), 1);
    fetchCase("a redirect flag on the nodejs.org call of the routine", installer(routine(), `${fullNodeCall} -L`), 1);
    fetchCase("a redirect allowance on the nodejs.org call of the routine", installer(routine(), `${fullNodeCall} --max-redirs 5`), 1);
    fetchCase("the nodejs.org call of the routine naming another host", installer(routine(), `${fullNodeCall} https://mirror.example/dist/v$VERSION/x.tar.gz`), 1);
    // The hash check and the unpack.
    fetchCase("shasum by name", installer(routine(curlLine, shaLine.replace("/usr/bin/shasum", "shasum"))), 1);
    fetchCase("shasum without -a 256", installer(routine(curlLine, shaLine.replace(" -a 256", ""))), 1);
    fetchCase("shasum -a 512", installer(routine(curlLine, shaLine.replace("256", "512"))), 1);
    fetchCase("tar by name", installer(routine(curlLine, shaLine, hexCheck, compare, tarLine.replace("/usr/bin/tar", "tar"))), 1);
    fetchCase("the unpack before the hash check", installer(["fetch_pinned() {", curlLine, tarLine, shaLine, hexCheck, compare, "}"].join("\n")), 1);
    fetchCase("a failed shasum that falls through to the comparison", installer(routine(curlLine, shaLine, "")), 1);
    fetchCase("a failed shasum that falls through to tar", installer(routine(curlLine, shaLine, hexCheck.replace("    return 3\n", ""))), 1);
    fetchCase("a bad result that keeps the download", installer(routine(curlLine, shaLine, hexCheck.replace('    rm -f "$FILE"\n', ""))), 1);
    fetchCase("a result check with no branch", installer(routine(curlLine, shaLine, `  [[ "$got" =~ ^[0-9a-f]{64}$ ]] && ok=yes`)), 1);
    fetchCase("a result check in one line that stops", installer(routine(curlLine, shaLine, `  [[ "$got" =~ ^[0-9a-f]{64}$ ]] || { rm -f "$FILE"; return 3; }`)), 0);
    fetchCase("a result check after the unpack", installer(routine(curlLine, shaLine, "", compare, `${tarLine}\n${hexCheck}`)), 1);
    fetchCase("an unpack inside the check's branch", installer(routine(curlLine, shaLine, hexCheck.replace("  fi", `${tarLine}\n  fi`), compare, "")), 1);
    fetchCase("an unpack with no hash check at all", installer(["fetch_pinned() {", curlLine, tarLine, "}"].join("\n")), 1);
    // The pin comes from the list.
    fetchCase("a 64-hex literal", installer(routine(), `WANT="${"ab12".repeat(16)}"`), 1);
    fetchCase("a Node.js version of its own", installer(routine(), 'NODE_VERSION="24.1.0"'), 1);
    fetchCase("another program's version", installer(routine(), 'echo "Git 2.28.0 is the oldest"'), 0);
    // The presence rules, off until #367.
    fetchCase("the presence rules on, a Mac installer with no routine", 'echo "hello"\n', 2, true);
    fetchCase("the presence rules on, a routine and no list read", installer().replace("downloads.txt", "pins.txt"), 1, true);
    fetchCase("the presence rules on, the whole routine", installer(), 0, true);

    // The Git Credential Manager download (#375): the routine, the list, its call with the four names, the mark before the download, no version of its own.
    const markLine = '  printf \'%s\\n\' "$PIN_VERSION" > "$TOOLS/$mark" || return 1';
    const gcmCall = 'fetch_pinned git-credential-manager gcm-unpack --version "Git Credential Manager" gcm-version gcm gcm-download.tar.gz "$GCM_REDIRECT_HOST" "$GCM_MOST_REDIRECTS"';
    const gcmRoutine = (mark = markLine, curl = curlLine) => ["fetch_pinned() {", mark, '  step "Downloading $1"', curl, shaLine, hexCheck, compare, tarLine, "}"].filter((l) => l !== null).join("\n");
    const gcmInstaller = (r = gcmRoutine(), call = gcmCall) => [constants, "DOWNLOADS=\"$APP_DIR/scripts/install/downloads.txt\"", r, call, ""].join("\n");
    const gcmCase = (what, text, count) => expect(`Mac Git Credential Manager fetch: ${what}`, macGcmFetchProblems(MAC, text), count);
    gcmCase("the fetch as the rules read it", gcmInstaller(), 0);
    gcmCase("a Mac installer with no routine, no list and no call", 'echo "hello"\n', 3);
    gcmCase("no list read", gcmInstaller().replace("downloads.txt", "pins.txt"), 1);
    gcmCase("no call for git-credential-manager", gcmInstaller(gcmRoutine(), fullNodeCall), 1);
    gcmCase("a call that names another download file", gcmInstaller(gcmRoutine(), gcmCall.replace("gcm-download.tar.gz", "gcm.tar.gz")), 1);
    gcmCase("a call that names another mark", gcmInstaller(gcmRoutine(), gcmCall.replace("gcm-version", "gcm-pin")), 1);
    gcmCase("the mark after the download", gcmInstaller(["fetch_pinned() {", curlLine, markLine, shaLine, hexCheck, compare, tarLine, "}"].join("\n")), 1);
    gcmCase("the mark after the MORDECAI_DOWNLOAD_DIR copy", gcmInstaller(["fetch_pinned() {", '  cp "$MORDECAI_DOWNLOAD_DIR/$PIN_FILE" "$download" || return 1', markLine, shaLine, hexCheck, compare, tarLine, "}"].join("\n")), 1);
    gcmCase("no mark at all", gcmInstaller(gcmRoutine(null)), 1);
    gcmCase("a mark written as $mark alone", gcmInstaller(gcmRoutine('  echo "$PIN_VERSION" > "$mark"')), 0);
    gcmCase("a Git Credential Manager version of its own", gcmInstaller(gcmRoutine(), `${gcmCall}\nGCM_VERSION="3.0.2" # git-credential-manager`), 1);
    // The Node.js download (#367): the call names the four setup-folder names the uninstaller removes.
    const nodeCall = 'fetch_pinned node node-unpack --version "Node.js" node-version node node-download.tar.gz nodejs.org 0';
    const nodeCase = (what, text, count) => expect(`Mac Node.js fetch: ${what}`, macNodeFetchProblems(MAC, text), count);
    nodeCase("the call as the rules read it", gcmInstaller(gcmRoutine(), nodeCall), 0);
    nodeCase("the call inside a command substitution", gcmInstaller(gcmRoutine(), `kind="$(${nodeCall})"`), 0);
    nodeCase("no call for node", gcmInstaller(gcmRoutine(), gcmCall), 1);
    nodeCase("a call that names another mark", gcmInstaller(gcmRoutine(), nodeCall.replace("node-version", "node-pin")), 1);
    nodeCase("a call that names another folder", gcmInstaller(gcmRoutine(), nodeCall.replace(" node node-download", " nodejs node-download")), 1);
    nodeCase("a call that names another unpack folder", gcmInstaller(gcmRoutine(), nodeCall.replace("node-unpack", "node-tmp")), 1);
    nodeCase("a call that names another download file", gcmInstaller(gcmRoutine(), nodeCall.replace("node-download.tar.gz", "node.tar.gz")), 1);
    nodeCase("the Git Credential Manager call is not a Node.js call", gcmInstaller(gcmRoutine(), `${gcmCall}\n${nodeCall}`), 0);
    gcmCase("a gcm version in a line", gcmInstaller(gcmRoutine(), `${gcmCall}\n[ "$v" = "3.0.2" ] || rm -rf gcm`), 1);
    gcmCase("Git's own version is not one", gcmInstaller(gcmRoutine(), `${gcmCall}\necho "Git 2.28.0 is the oldest"`), 0);
    gcmCase("a 64-hex literal is the fetch rule's, not this one's", gcmInstaller(gcmRoutine(), `${gcmCall}\nWANT="${"ab12".repeat(16)}"`), 0);
    // Where it comes from (spec #369 decision 10): the publisher's release, its redirect host, a most of one, built into "$url".
    const sourceConstants = ['GCM_RELEASES="https://github.com/git-ecosystem/git-credential-manager/releases/download"', 'GCM_REDIRECT_HOST="release-assets.githubusercontent.com"', "GCM_MOST_REDIRECTS=1"];
    const urlBranch = '    git-credential-manager) url="$GCM_RELEASES/v$PIN_VERSION/$PIN_FILE" source=GitHub ;;';
    const sourceCurl = `  final="$(${envCurl} -q ${flags} -L --proto-redir =https --max-redirs "$most" -o "$download" "$url")" || final=""`;
    const sourceText = ({ consts = sourceConstants, branch = urlBranch, curl = sourceCurl, call = gcmCall } = {}) =>
      [...consts, "fetch_pinned() {", '  local host="$8" most="$9" url', '  case "$1" in', branch, "    *) return 1 ;;", "  esac", markLine, curl, shaLine, hexCheck, compare, tarLine, "}", call, ""].join("\n");
    const sourceCase = (what, change, count) => expect(`Mac Git Credential Manager source: ${what}`, macGcmSourceProblems(MAC, sourceText(change)), count);
    const constant = (i, value) => ({ consts: sourceConstants.map((c, k) => (k === i ? value : c)) });
    sourceCase("the publisher's release, its redirect host and one redirect", {}, 0);
    sourceCase("a most of none", constant(2, "GCM_MOST_REDIRECTS=0"), 0);
    sourceCase("the release on another host", constant(0, 'GCM_RELEASES="https://evil.example/gcm"'), 1);
    sourceCase("the release over http", constant(0, 'GCM_RELEASES="http://github.com/git-ecosystem/git-credential-manager/releases/download"'), 1);
    sourceCase("another GitHub repository's release", constant(0, 'GCM_RELEASES="https://github.com/someone/git-credential-manager/releases/download"'), 1);
    sourceCase("another redirect host", constant(1, 'GCM_REDIRECT_HOST="evil.example"'), 1);
    sourceCase("a most of 2", constant(2, "GCM_MOST_REDIRECTS=2"), 1);
    sourceCase("a most that is not a number", constant(2, 'GCM_MOST_REDIRECTS="$MOST"'), 1);
    sourceCase("a constant named twice", { consts: [...sourceConstants, 'GCM_RELEASES="https://evil.example/gcm"'] }, 1);
    sourceCase("a constant never named", { consts: sourceConstants.slice(1) }, 1);
    sourceCase("a branch that builds another address", { branch: urlBranch.replace("$GCM_RELEASES/", "https://evil.example/") }, 1);
    sourceCase("a curl line that names its own literal address", { curl: sourceCurl.replace('"$url"', '"https://github.com/git-ecosystem/git-credential-manager/releases/download/v$PIN_VERSION/$PIN_FILE"') }, 1);
    sourceCase("a curl line with an address beside $url", { curl: sourceCurl.replace('"$url"', '"$url" "https://evil.example/x"') }, 1);
    sourceCase("a curl line with a most of its own", { curl: sourceCurl.replace('--max-redirs "$most"', "--max-redirs 5") }, 1);
    sourceCase("a call that hands on another most", { call: gcmCall.replace('"$GCM_MOST_REDIRECTS"', "5") }, 1);
    sourceCase("a call that hands on another host", { call: gcmCall.replace('"$GCM_REDIRECT_HOST"', "evil.example") }, 1);
    // The Node.js source (spec #361 decision 9): nodejs.org's release folder, built into "$url".
    const nodeConstant = 'NODE_RELEASES="https://nodejs.org/dist"';
    const nodeBranch = '    node) url="$NODE_RELEASES/v$PIN_VERSION/$PIN_FILE" source=nodejs.org ;;';
    const nodeSourceText = ({ consts = [nodeConstant], branch = nodeBranch } = {}) => [...consts, "fetch_pinned() {", '  local host="$8" most="$9" url', '  case "$1" in', branch, "    *) return 1 ;;", "  esac", sourceCurl, "}", fullNodeCall, ""].join("\n");
    const nodeSourceCase = (what, change, count) => expect(`Mac Node.js source: ${what}`, macNodeSourceProblems(MAC, nodeSourceText(change)), count);
    nodeSourceCase("nodejs.org's release folder", {}, 0);
    nodeSourceCase("another host", { consts: ['NODE_RELEASES="https://mirror.example/dist"'] }, 1);
    nodeSourceCase("over http", { consts: ['NODE_RELEASES="http://nodejs.org/dist"'] }, 1);
    nodeSourceCase("never named", { consts: [] }, 1);
    nodeSourceCase("named twice", { consts: [nodeConstant, 'NODE_RELEASES="https://mirror.example/dist"'] }, 1);
    nodeSourceCase("a branch that builds another address", { branch: nodeBranch.replace("$NODE_RELEASES/", "https://mirror.example/") }, 1);
    // The macOS floor (#376): the Mac installer asks gcm-macos before the download question (gcm-ask) and before any download.
    const floorLine = '  old="$(node "$SETUP_CHECK" gcm-macos "$(sw_vers -productVersion 2>/dev/null)" 2>/dev/null)" && [ -n "$old" ] && stop "$old"';
    const askLine = '  ask="$(node "$SETUP_CHECK" gcm-ask mac "$cause" 2>/dev/null)" || ask=""';
    const floorCase = (what, lines, count) => expect(`Mac macOS floor: ${what}`, macGcmFloorProblems(MAC, ["gcm_own() {", ...lines, "}", ""].join("\n")), count);
    floorCase("the floor, then the question, then the download", [floorLine, askLine, `  ${gcmCall}`], 0);
    floorCase("no floor check at all", [askLine, `  ${gcmCall}`], 1);
    floorCase("the floor after the question", [askLine, floorLine, `  ${gcmCall}`], 1);
    floorCase("the floor after the download", [askLine.replace("gcm-ask", "gcm-ask-later"), `  ${gcmCall}`, floorLine], 1);
    floorCase("the floor after both", [askLine, `  ${gcmCall}`, floorLine], 2);
    floorCase("a floor check only in a comment", [`  # ${floorLine.trim()}`, askLine, `  ${gcmCall}`], 1);
    floorCase("a floor check only printed", ['  printf \'%s\\n\' "gcm-macos"', askLine, `  ${gcmCall}`], 1);
    // The constants: once each, whole numbers, the Windows values.
    const want = { NODE_FLOOR: 24, DOWNLOAD_CONNECT_WAIT: 30, DOWNLOAD_LOW_SPEED: 1000, DOWNLOAD_LOW_SPEED_TIME: 60 };
    const constCase = (what, text, count, presence = true) => expect(`Mac constants: ${what}`, macConstantProblems(MAC, text, want, presence), count);
    constCase("each once, the Windows values", `${constants}\n`, 0);
    constCase("none yet, presence off", "echo hello\n", 0, false);
    constCase("none, presence on", "echo hello\n", 4);
    constCase("a constant missing", constants.replace(/^DOWNLOAD_LOW_SPEED=.*\n/m, ""), 1);
    constCase("a constant named twice", `${constants}\nNODE_FLOOR=24\n`, 1);
    constCase("a constant named twice, presence off", `${constants}\nNODE_FLOOR=24\n`, 1, false);
    constCase("the floor differs from the Windows shells'", constants.replace("NODE_FLOOR=24", "NODE_FLOOR=22"), 1);
    constCase("the connect wait differs", constants.replace("DOWNLOAD_CONNECT_WAIT=30", "DOWNLOAD_CONNECT_WAIT=20"), 1);
    constCase("a constant that isn't a number", constants.replace("DOWNLOAD_LOW_SPEED=1000", "DOWNLOAD_LOW_SPEED='fast'"), 1);
    constCase("a constant written readonly and quoted", constants.replace("NODE_FLOOR=24", 'readonly NODE_FLOOR="24"'), 0);
    constCase("a constant in a comment", `# NODE_FLOOR=22\n${constants}\n`, 0);
    const downloadCase = (what, text, count) => expect(`Mac download constants: ${what}`, macConstantProblems(MAC, text, want, true, MAC_DOWNLOAD_CONSTANTS), count);
    downloadCase("the three, with no Node.js floor yet", `${constants.replace(/^NODE_FLOOR=.*\n/m, "")}\n`, 0);
    downloadCase("the low-speed time missing", constants.replace(/^DOWNLOAD_LOW_SPEED_TIME=.*$/m, ""), 1);

    // The Mac's global-change forms (the twenty-fourth rule's own list).
    for (const line of [
      "sudo /usr/sbin/installer -pkg node.pkg -target /",
      'osascript -e \'do shell script "x" with administrator privileges\'',
      "launchctl setenv PATH \"$node:$PATH\"",
      'source ~/.zprofile',
      '. "$HOME/.bash_profile"',
      "npm install -g @microsoft/cmr-cli",
      "npm i --global typescript",
      'export npm_config_prefix="$HOME/.npm-global"',
      "cp node /usr/local/bin/node",
      'tar -xzf "$FILE" -C /usr/local',
      'echo 24 > /usr/local/share/node-version',
    ]) {
      expect(`no global change on the Mac: ${line}`, globalChangeProblems(MAC, `${line}\n`), 1);
    }
    for (const [rel, line] of [
      [MAC, 'launchctl bootstrap "gui/$(id -u)" "$plist"'],
      [MAC, 'PATH="/usr/local/bin:$PATH"'],
      [MAC, 'npm install --prefix "$TOOLS" "$CLI_PACKAGE"'],
      [MAC, 'stop "Accepting it needs an administrator: if you are one, open Xcode once."'],
      [MAC, "# never sudo: setup uses no administrator"],
      ["scripts/install/uninstall-mac.sh", "sudo -k"],
      ["tests/installer/mac-standin.mjs", 'const sudo = "records and fails";'],
    ]) {
      expect(`no global change on the Mac, allowed: ${line}`, globalChangeProblems(rel, `${line}\n`), 0);
    }
  }

  // The Node.js download's proxy (#384): the shared reader held to the getter's, byte for byte; then each Windows shell as it is in
  // this repository, and with one thing planted wrong (a planted change that finds no place is red as that).
  {
    const own = (rel) => fs.readFileSync(path.join(app, rel), "utf8");
    const reader = ':proxy_reader\r\nset "PROXY_KIND=none"\r\nexit /b\r\n';
    const getterOf = (r) => `@echo off\r\nrem ...\r\n${r}rem ---- The proxy reader ends ----\r\n`;
    const sharedOf = (r) => `@echo off\r\ncall :proxy_reader\r\nexit /b 0\r\n${r}rem ---- The proxy reader ends ----\r\n`;
    expect("the shared reader: the same subroutine as the getter's", sharedReaderProblems(getterOf(reader), sharedOf(reader)), 0);
    expect("the shared reader: one byte differs", sharedReaderProblems(getterOf(reader), sharedOf(reader.replace("none", "nonE"))), 1);
    expect("the shared reader: a line more", sharedReaderProblems(getterOf(reader), sharedOf(reader.replace("exit /b", 'set "PROXY_ADDRESS="\r\nexit /b'))), 1);
    expect("the shared reader: LF line ends", sharedReaderProblems(getterOf(reader), sharedOf(reader).replaceAll("\r\n", "\n")), 1);
    expect("the shared reader: no subroutine", sharedReaderProblems(getterOf(reader), "@echo off\r\nexit /b 0\r\n"), 1);
    const shells = { cmd: own(NODE_DOWNLOAD_PROXY.cmd.rel), ps: own(NODE_DOWNLOAD_PROXY.ps.rel) };
    const nodeCase = (key, what, from, to, count = 1) => {
      const rel = NODE_DOWNLOAD_PROXY[key].rel;
      // A string is planted as written; a pattern (line ends either way) with its $1-style groups.
      const text = from === null ? shells[key] : typeof from === "string" ? shells[key].replace(from, () => to) : shells[key].replace(from, to);
      const got = [...nodeDownloadProxyProblems(key, text), ...curlRetryProblems(rel, text), ...bestEffortProblems(rel, text), ...pinnedCurlProblems(rel, text), ...cmdProxyProblems(rel, text), ...retryVariableProblems(rel, text, RETRY_HELPERS[rel])];
      expect(`the Node.js download's proxy (${key}): ${what}`, from !== null && text === shells[key] ? ["the planted change found no place"] : got, count);
    };
    nodeCase("cmd", "as it is", null, null, 0);
    nodeCase("ps", "as it is", null, null, 0);
    // The route without PowerShell.
    nodeCase("cmd", "--ssl-revoke-best-effort on the first try", "--fail --show-error --progress-bar", "--fail --show-error --progress-bar --ssl-revoke-best-effort");
    nodeCase("cmd", "-x on the first try", "--fail --show-error --progress-bar", '--fail --show-error --progress-bar -x "http://%PROXY_ADDRESS%"');
    nodeCase("cmd", "-x with a written-out proxy in the retry", '-x "http://%PROXY_ADDRESS%" --ssl-revoke-best-effort', '-x "http://127.0.0.1:8080" --ssl-revoke-best-effort');
    nodeCase("cmd", "the retry reached from a connection code without a found proxy", 'if defined PROXY_DIFFERS for %%c in (5 6 7 28 56) do if "%NODE_DOWNLOAD_CODE%"=="%%c" goto node_download_retry', 'for %%c in (5 6 7 28 56) do if "%NODE_DOWNLOAD_CODE%"=="%%c" goto node_download_retry');
    nodeCase("cmd", "connection codes that leave one out", 'for %%c in (5 6 7 28 56) do if "%NODE_STOP_CODE%"=="%%c" set "NODE_STOP_NETWORK=1"', 'for %%c in (5 6 7 56) do if "%NODE_STOP_CODE%"=="%%c" set "NODE_STOP_NETWORK=1"');
    nodeCase("cmd", "a hand-on that overwrites NO_PROXY", 'if not defined HAND_ON_KEPT set "NO_PROXY=localhost,127.0.0.1,::1"', 'set "NO_PROXY=localhost,127.0.0.1,::1"');
    nodeCase("cmd", "a hand-on reached without a found proxy", 'if "%NODE_RETRY_CODE%"=="0" if defined PROXY_DIFFERS goto node_proxy_hand_on', 'if "%NODE_RETRY_CODE%"=="0" goto node_proxy_hand_on');
    nodeCase("cmd", "the proxy stop worded otherwise", "or it may block nodejs.org. Show them the curl line above.", "or it may block nodejs.org. Show them the line above.");
    nodeCase("cmd", "the script stop with a re-run clause", "for your account. Show them the curl line above.", "for your account. Show them the curl line above, then double-click Install-Mordecai again.");
    nodeCase("cmd", "the floor written out in a stop", "or it may block nodejs.org. Show them the curl line above. They can also install Node.js %NODE_FLOOR%", "or it may block nodejs.org. Show them the curl line above. They can also install Node.js 24");
    nodeCase("cmd", "the retry line worded otherwise", "echo Windows couldn't connect to nodejs.org directly.", "echo Windows couldn't reach nodejs.org directly.");
    // Two rules: the expansion, and the stop choice's run-proxy line that is no longer there.
    nodeCase("cmd", "a proxy variable expanded", "if defined HTTPS_PROXY goto node_proxy_stop", 'if not "%HTTPS_PROXY%"=="" goto node_proxy_stop', 2);
    // The stop choice (stopChoice's order): the script stop only for a connection code, and only after the run's own proxy.
    nodeCase("cmd", "the script stop asked before the run's own proxy", /(if defined HTTPS_PROXY goto node_proxy_stop\r?\nif defined ALL_PROXY goto node_proxy_stop\r?\n)(if "%PROXY_KIND%"=="script" goto node_script_stop\r?\n)/, "$2$1");
    nodeCase("cmd", "the script stop reached for any code", /if not defined NODE_STOP_NETWORK goto node_download_stop_today\r?\n/, "");
    nodeCase("cmd", "the run's ALL_PROXY not asked", /if defined ALL_PROXY goto node_proxy_stop\r?\n/, "");
    nodeCase("cmd", "a second way to the script stop", /(if defined NODE_RETRY goto node_download_stop\r?\n)/, '$1if "%PROXY_KIND%"=="script" goto node_script_stop\r\n');
    nodeCase("cmd", "the reader called by its full path", "call .\\proxy-reader.cmd", 'call "%~dp0proxy-reader.cmd"');
    // The PowerShell route.
    nodeCase("ps", "--ssl-revoke-best-effort on the first try", "--fail --show-error --progress-bar", "--fail --show-error --progress-bar --ssl-revoke-best-effort");
    nodeCase("ps", "-x on the first try", "--fail --show-error --progress-bar", '--fail --show-error --progress-bar -x "http://$ProxyAddress"');
    nodeCase("ps", "-x with another variable in the retry", '-x "http://$ProxyAddress" --ssl-revoke-best-effort', '-x "$env:HTTPS_PROXY" --ssl-revoke-best-effort');
    nodeCase("ps", "the retry reached from a connection code without a found proxy", "if ($code -in 35, 60 -or ($differs -and $code -in 5, 6, 7, 28, 56)) { $code = Invoke-NodeDownloadRetry", "if ($code -in 35, 60 -or ($code -in 5, 6, 7, 28, 56)) { $code = Invoke-NodeDownloadRetry");
    nodeCase("ps", "connection codes that leave one out", "($differs -and $code -in 5, 6, 7, 28, 56)) { $code = Invoke-NodeDownloadRetry", "($differs -and $code -in 5, 6, 7, 56)) { $code = Invoke-NodeDownloadRetry");
    nodeCase("ps", "a hand-on that overwrites NO_PROXY", "$env:NO_PROXY = if ($env:NO_PROXY) { \"$($env:NO_PROXY),localhost,127.0.0.1,::1\" } else { 'localhost,127.0.0.1,::1' }", "$env:NO_PROXY = 'localhost,127.0.0.1,::1'");
    nodeCase("ps", "a hand-on that leaves out NODE_USE_ENV_PROXY", "      $env:NODE_USE_ENV_PROXY = '1'\r\n", "");
    nodeCase("ps", "the script stop worded otherwise", "for your account. Show them the curl line in the window behind this message.", "for your account. Show them the curl line.");
    nodeCase("ps", "the proxy add-on worded otherwise", '"It also goes through the proxy this computer is set to use, as your browser does."', '"It also goes through the proxy this computer uses."');
    nodeCase("ps", "the script stop asked before the run's own proxy", /( *if \(\$env:HTTPS_PROXY -or \$env:ALL_PROXY\) \{ Stop-NodeDownload 'proxy' \}\r?\n)( *if \(\$reading\.Kind -eq 'script'\) \{ Stop-NodeDownload 'script' \}\r?\n)/, "$2$1");
    nodeCase("ps", "the script stop reached for any code", "if (-not $env:MORDECAI_DOWNLOAD_DIR -and $code -in 5, 6, 7, 28, 56) {", "if (-not $env:MORDECAI_DOWNLOAD_DIR) {");
    nodeCase("ps", "the run's ALL_PROXY not asked", "if ($env:HTTPS_PROXY -or $env:ALL_PROXY) { Stop-NodeDownload 'proxy' }", "if ($env:HTTPS_PROXY) { Stop-NodeDownload 'proxy' }");
    nodeCase("ps", "a second way to the script stop", "Stop-NodeDownload 'download'\r\n  }", "if ($reading.Kind -eq 'script') { Stop-NodeDownload 'script' }\r\n    Stop-NodeDownload 'download'\r\n  }");
    nodeCase("ps", "the reader called another way", "cmd.exe /d /c '.\\proxy-reader.cmd /print'", "cmd.exe /d /c 'proxy-reader.cmd /print'");
  }

  // The rules on this repository.
  const read = (rel) => fs.readFileSync(path.join(app, rel), "utf8");
  for (const rel of files) failures.push(...pinnedCurlProblems(rel, read(rel)), ...bestEffortProblems(rel, read(rel)), ...curlRetryProblems(rel, read(rel)), ...certificateStopProblems(rel, read(rel)));
  for (const rel of [...files, ...harness]) failures.push(...testCertificateProblems(rel, read(rel), PROXY_CERTIFICATE_NAME));
  for (const rel of Object.values(FALLBACK_SHELLS)) failures.push(...fallbackShellProblems(rel, read(rel)));
  failures.push(...downloadConstantProblems({ cmd: read(DOWNLOAD_CONSTANT_SHELLS.cmd), ps: read(DOWNLOAD_CONSTANT_SHELLS.ps) }));
  for (const rel of files) {
    const text = read(rel);
    failures.push(...weakeningProblems(rel, text), ...globalChangeProblems(rel, text), ...trustOptionProblems(rel, text));
  }
  for (const rel of harness) failures.push(...globalChangeProblems(rel, read(rel)));
  // The Mac installer: the fetch rules and the constants, with the Windows shells' values.
  const winCmd = read(DOWNLOAD_CONSTANT_SHELLS.cmd);
  const winValue = (name) => Number(new RegExp(String.raw`^\s*set\s+"${name}=(\d+)"\s*$`, "im").exec(winCmd)?.[1] ?? NaN);
  const macWant = Object.fromEntries(MAC_CONSTANTS.map((name) => [name, winValue(name)]));
  failures.push(...macFetchProblems(MAC_INSTALLER, read(MAC_INSTALLER), MAC_FETCH_PRESENCE), ...macConstantProblems(MAC_INSTALLER, read(MAC_INSTALLER), macWant, MAC_FETCH_PRESENCE));
  // The Git Credential Manager download (#375) is on: the routine, the list, its call and its constants must be there.
  failures.push(...macGcmFloorProblems(MAC_INSTALLER, read(MAC_INSTALLER)));
  failures.push(...macGcmSourceProblems(MAC_INSTALLER, read(MAC_INSTALLER)));
  failures.push(...macGcmFetchProblems(MAC_INSTALLER, read(MAC_INSTALLER)), ...macConstantProblems(MAC_INSTALLER, read(MAC_INSTALLER), macWant, true, MAC_DOWNLOAD_CONSTANTS));
  // The Node.js download (#367) is on: its call names the setup folder's four names.
  failures.push(...macNodeFetchProblems(MAC_INSTALLER, read(MAC_INSTALLER)), ...macNodeSourceProblems(MAC_INSTALLER, read(MAC_INSTALLER)));
  // Every installer file: a file outside RETRY_HELPERS has no helper, so any retry variable it sets is red.
  for (const rel of files) failures.push(...retryReaderProblems(rel, read(rel), RETRY_READERS[rel], RETRY_HELPERS[rel] ?? []), ...retryVariableProblems(rel, read(rel), RETRY_HELPERS[rel] ?? []), ...fullPathProblems(rel, read(rel)), ...appliedNamesProblems(rel, read(rel), RETRY_NAMES), ...macEvalProblems(rel, read(rel)));
  for (const rel of Object.keys(RETRY_HELPERS)) if (!files.includes(rel)) failures.push(`${rel}: is in RETRY_HELPERS but not in the installer files the lint reads (the twenty-fifth rule).`);
  failures.push(...macAppliedNamesProblems(MAC_INSTALLER, read(MAC_INSTALLER), RETRY_NAMES_MAC));
  // The Mac's curl through a proxy (#383): -x only on the one retry fetch; the Update icon's first fetch is today's line.
  for (const rel of files) failures.push(...macProxyFetchProblems(rel, read(rel)));
  failures.push(...macIconFirstFetchProblems(MAC_INSTALLER, read(MAC_INSTALLER)));
  for (const rel of files) failures.push(...cmdProxyProblems(rel, read(rel)));
  if (files.includes(GETTER_PROXY.rel)) failures.push(...getterProxyProblems(GETTER_PROXY.rel, read(GETTER_PROXY.rel)));
  else failures.push(`${GETTER_PROXY.rel}: the thirty-first rule reads the getter, and it is not among the installer files.`);
  if (files.includes(SHARED_READER.rel)) failures.push(...sharedReaderProblems(read(SHARED_READER.getter), read(SHARED_READER.rel)));
  else failures.push(`${SHARED_READER.rel}: the thirty-first rule reads the shared proxy reader, and it is not among the installer files.`);
  for (const key of Object.keys(NODE_DOWNLOAD_PROXY)) failures.push(...nodeDownloadProxyProblems(key, read(NODE_DOWNLOAD_PROXY[key].rel)));
  for (const rel of PROXY_STOP_SHELLS) {
    if (files.includes(rel)) failures.push(...proxyStopCodeProblems(rel, read(rel)));
    else failures.push(`${rel}: the thirty-first rule reads its proxy stop codes, and it is not among the installer files.`);
  }
  for (const [rel, helper] of Object.entries(NPM_HELPERS)) {
    const text = read(rel);
    failures.push(...npmHelperProblems(rel, text, helper), ...npmStopProblems(rel, text), ...npmRunProblems(rel, text, helper), ...oldNpmWordsProblems(rel, text));
    if (!insideFunctions(text, [helper]).size) failures.push(`${rel}: has no ${helper}, the npm helper every npm install goes through (the twenty-fifth rule).`);
  }
  failures.push(...relayKeepsTextProblems("scripts/install/setup-check.mjs", read("scripts/install/setup-check.mjs")));
  if (!read(TRUST_CONSTANT.rel).split(/\r?\n/).some((line) => line.trim() === TRUST_CONSTANT.line)) failures.push(`${TRUST_CONSTANT.rel}: the trust option's constant must read ${TRUST_CONSTANT.line}`);
  networkFailures.fixtures = fixtures;
  return failures;
}

/** The harness's files the twenty-fourth rule reads, relative to `app`: everything in tests/installer but its logs. */
export function harnessFiles(app) {
  const walk = (rel) =>
    fs.readdirSync(path.join(app, rel), { withFileTypes: true }).flatMap((e) => {
      const child = path.posix.join(rel, e.name);
      if (e.isDirectory()) return walk(child);
      return e.isFile() && /\.(mjs|js|ps1|psm1|cs|cmd|sh|json)$/i.test(e.name) ? [child] : [];
    });
  return walk("tests/installer");
}
