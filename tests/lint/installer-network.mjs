// The installer lint's network rules (#339), run by tests/lint/installer.mjs in the gate. Setup may try a step once more on a
// network that checks secure connections, and never weakens checking or changes a setting outside the run:
//   Twenty-third rule, no weakening: no installer file turns certificate checking off (NO_WEAKENING lists every form).
//   Twenty-fourth rule, no global change: no installer or harness file writes a setting outside the run (GLOBAL_CHANGES lists every
//     form). This is the one rule for it: a later ticket adds its own forms to GLOBAL_CHANGES and writes no second rule.
//   Twenty-fifth rule, retry only: the trust option (--use-system-ca) is written only in the setup Module's constant (TRUST_OPTION in
//     scripts/install/setup-check.mjs); each installer sets NODE_OPTIONS only inside its route's retrying helpers (RETRY_HELPERS);
//     and every npm install and npm ci in the installers runs through the route's npm helper (Invoke-Npm, npmCall, npm_call).
// It also proves the setup Module's npm pieces on fixtures every run: reading npm's debug log (the samples are the harness's own,
// tests/installer/npm-samples.mjs), the trust option, retry-env, the words and npm-stop. Each rule is red on its fixture every run.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  CERTIFICATE_CODES,
  keepNpmLog,
  NPM_CAUSES,
  NPM_CERTIFICATE_WORDS,
  NPM_ERRORS,
  npmCause,
  npmDebugLog,
  npmLogsFolder,
  npmLogSaid,
  npmStop,
  RETRY_LINE,
  retryEnv,
  SIGN_IN_AGAIN_LINE,
  TOOL_CERTIFICATE_LEAD,
  TOOL_UNREACHABLE_LEAD,
  toolCause,
  toolLead,
  toolStop,
  TRUST_OPTION,
  trustsComputerCertificates,
  withTrustOption,
} from "../../scripts/install/setup-check.mjs";
import { NODE_HINT, NPM_SAMPLES, npmDebugLogName, npmDebugLogText, npmErrorText } from "../installer/npm-samples.mjs";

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

/** Every form that writes a setting outside the run, by name. A later ticket adds the forms of its own scope here. */
export const GLOBAL_CHANGES = [
  ["setx", /(^|[\s&|;(])setx(\.exe)?\s/i],
  ["SetEnvironmentVariable with User or Machine scope for a certificate or proxy variable", new RegExp(String.raw`SetEnvironmentVariable\(\s*['"](${NETWORK_VARIABLES})['"][^)]*\b(User|Machine)\b`, "i")],
  ["npm config set", /\bnpm(\.cmd)?\s+config\s+set\b/i],
  ["git config --global or --system", /\bgit(\.exe)?\s+(-c\s+\S+\s+)*config\b[^\n]*--(global|system)\b/i],
  ["Import-Certificate", /\bImport-Certificate\b/i],
  ["certutil -addstore", /\bcertutil(\.exe)?\b[^\n]*-addstore\b/i],
  ["security add-trusted-cert", /\bsecurity\s+add-trusted-cert\b/],
  ["reg add or reg delete", /(^|[\s&|;("'])reg(\.exe)?\s+(add|delete)\b/i],
  ["netsh winhttp set proxy", /\bnetsh(\.exe)?\s+winhttp\s+set\s+proxy\b/i],
  ["networksetup", /\bnetworksetup\b/],
  ["scutil other than /usr/sbin/scutil --proxy", { test: (line) => /\bscutil\b/.test(line.replaceAll("/usr/sbin/scutil --proxy", "")) }],
  ["a write to a shell profile", new RegExp(String.raw`(>>?|\btee\b(\s+-a)?)\s*["']?[^\s"'|;&]*${SHELL_PROFILES}|\b(Add-Content|Set-Content|Out-File)\b[^\n]*\$PROFILE\b|>>?\s*["']?\$PROFILE\b`, "i")],
  // A command, not words that name it in backticks (the setup tool's own sentences, which its stand-in quotes) or after "type" (the
  // Mac stop that asks the Manager to type it in Terminal, setup-check.mjs gcmStop).
  ["git-credential-manager configure", /(?<!`|\btype )\bgit-credential-manager(\.exe)?\s+configure\b/i],
];

/** The lines of one installer or harness file that write a setting outside the run. */
export function globalChangeProblems(rel, text) {
  const problems = [];
  for (const { line, n } of codeLinesOf(rel, text)) {
    const hit = GLOBAL_CHANGES.find(([, re]) => re.test(line));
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

/** Each installer's retrying helpers, the only places that set NODE_OPTIONS: its npm helper and its setup tool helper. */
export const RETRY_HELPERS = {
  "scripts/install/install-windows.ps1": ["Invoke-Npm", "Invoke-Ms"],
  "scripts/install/install-windows.mjs": ["npmCall", "msCall"],
  "scripts/install/install-mac.sh": ["npm_call", "ms_with_retry"],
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

// A write of NODE_OPTIONS, in any installer's language.
const SETS_NODE_OPTIONS = /\$env:NODE_OPTIONS\s*=(?!=)|Env:\\?NODE_OPTIONS\b|SetEnvironmentVariable\(\s*['"]NODE_OPTIONS['"]|\bNODE_OPTIONS\s*=(?!=)|\[\s*["']NODE_OPTIONS["']\s*\]\s*=(?!=)|\bset\s+"?NODE_OPTIONS=|\bexport\s+NODE_OPTIONS\b/i;

/** The lines of one installer that set NODE_OPTIONS outside its retrying helpers (`helpers`: their function names). */
export function nodeOptionsProblems(rel, text, helpers = []) {
  const inside = insideFunctions(text, helpers);
  return codeLinesOf(rel, text)
    .filter(({ line, n }) => SETS_NODE_OPTIONS.test(line) && !inside.has(n))
    .map(({ n }) => `${rel}:${n}: sets NODE_OPTIONS outside the retrying helpers (${helpers.join(", ") || "none"}). Only a retry after a certificate failure sets it, for the rest of the run (the twenty-fifth rule).`);
}

// An npm install or npm ci an installer runs itself.
const RUNS_NPM_INSTALL = /(^|[\s&;(|])npm(\.cmd)?\s+(install|i|ci)\b|\bnpm\(\s*\[\s*["'](install|i|ci)["']|\brun\(\s*["']npm["']\s*,\s*\[\s*["'](install|i|ci)["']/;

/** The lines of an installer that run npm install or npm ci outside its npm helper. */
export function npmHelperProblems(rel, text, helper) {
  const inside = insideFunctions(text, [helper]);
  return codeLinesOf(rel, text)
    .filter(({ line, n }) => RUNS_NPM_INSTALL.test(line) && !inside.has(n))
    .map(({ n }) => `${rel}:${n}: runs npm install or npm ci outside ${helper}. Every npm install goes through the route's npm helper, which tries once more after a certificate failure (the twenty-fifth rule).`);
}

// ---- The rules, and the setup Module's npm pieces, proven every run ----

/** The failures of the network rules on this repository (`files`: the installer files; `harness`: the harness files), and of their fixtures. */
export function networkFailures(app, files, harness) {
  const failures = [];
  const expect = (what, got, count) => {
    if (got.length !== count) failures.push(`self-test: ${what}: expected ${count} problem(s), got ${got.length}: ${JSON.stringify(got)}`);
  };
  const same = (what, got, want) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`self-test: ${what}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
  };

  // The cause table: the six trust codes are its certificate row, every other code is unknown.
  same("the certificate trust codes", [...CERTIFICATE_CODES], ["SELF_SIGNED_CERT_IN_CHAIN", "DEPTH_ZERO_SELF_SIGNED_CERT", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "UNABLE_TO_GET_ISSUER_CERT", "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "CERT_UNTRUSTED"]);
  same("NPM_CAUSES' certificate row is the trust codes", NPM_CAUSES.certificate, CERTIFICATE_CODES);
  for (const code of ["ECONNRESET", "E404", "ETARGET", "CERT_HAS_EXPIRED", ""]) same(`npmCause(${code || "no code"})`, npmCause(code), "unknown");

  // Reading npm's log: npm 11's lines for each trust code, with Node.js's hint and without it, give the same line; other codes and
  // a log with no code give unknown. The error text (the relay's) reads the same.
  const ci = ["ci", "--prefix", "C:\\Users\\ana\\AppData\\Local\\MordecaiSetup", "--no-fund", "--no-audit", "--ignore-scripts"];
  for (const code of CERTIFICATE_CODES) {
    const sample = NPM_SAMPLES[code];
    const want = { cause: "certificate", code, line: `${sample.reason} (${code})` };
    same(`npm 11 log for ${code}, with Node.js's hint`, npmLogSaid(npmDebugLogText(ci, sample)), want);
    same(`npm 11 log for ${code}, without the hint`, npmLogSaid(npmDebugLogText(ci, sample, { hint: false })), want);
    same(`npm's error text for ${code}`, npmLogSaid(npmErrorText(sample)), want);
  }
  same("the stop's line for SELF_SIGNED_CERT_IN_CHAIN", npmLogSaid(npmDebugLogText(ci, NPM_SAMPLES.SELF_SIGNED_CERT_IN_CHAIN)).line, "self-signed certificate in certificate chain (SELF_SIGNED_CERT_IN_CHAIN)");
  for (const name of ["ECONNRESET", "E404", "ETARGET", "none"]) same(`npm 11 log for ${name}`, npmLogSaid(npmDebugLogText(ci, NPM_SAMPLES[name])).cause, "unknown");
  same("a log with no failure", npmLogSaid(npmDebugLogText(ci)), { cause: "unknown", code: "", line: "" });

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
  same("retry-env npm with NODE_USE_SYSTEM_CA=1 alone", retryEnv("npm", { NODE_USE_SYSTEM_CA: "1" }), { vars: { NODE_OPTIONS: TRUST_OPTION }, says: [RETRY_LINE] });
  same("retry-env tool with the Manager's options", retryEnv("tool", { NODE_OPTIONS: "--max-old-space-size=4096" }), { vars: { NODE_OPTIONS: `--max-old-space-size=4096 ${TRUST_OPTION}` }, says: [RETRY_LINE] });
  same("retry-env npm already trusting", retryEnv("npm", { NODE_OPTIONS: TRUST_OPTION }), null);
  same("retry-env git", retryEnv("git", {}), null);
  const command = (args, env) => spawnSync(process.execPath, [path.join(app, "scripts/install/setup-check.mjs"), ...args], { encoding: "utf8", env: { ...process.env, ...env } });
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
  same("npm-stop ps, a dropped connection", npmStop("ps", "app", { errors: npmErrorText(NPM_SAMPLES.ECONNRESET) }),
    `Couldn't download the parts the app is built from. Check your internet connection, or ask your IT admin whether a proxy is in the way. The lines starting with "npm error" in the black window say what went wrong.`);
  same("npm-stop node, no kept text, company source with a port", npmStop("node", "tool", { spec: "x@1.0.0", ask: () => "https://npm.fabrikam.example:8443/feed/" }),
    `Couldn't download Microsoft's setup tool (x@1.0.0). Your organization's package source (npm.fabrikam.example:8443) didn't have a part this version needs. Such sources often hold new versions back for about a week.\nDownload the newest Get-Mordecai.cmd and run it again, or show your IT admin the lines starting with "npm error" in this window.`);
  same("npm-stop ps, E404 from a company source", npmStop("ps", "tool", { spec: "x@1.0.0", errors: npmErrorText(NPM_SAMPLES.E404), ask: () => "https://npm.fabrikam.example:8443/feed/" }),
    `Couldn't download Microsoft's setup tool (x@1.0.0). Your organization's package source (npm.fabrikam.example) didn't have a part this version needs. Such sources often hold new versions back for about a week.\r\n\r\nDownload the newest Get-Mordecai.cmd and run it again, or show your IT admin the lines starting with "npm error" in the black window.`);
  same("npm-stop node, npm's own registry", npmStop("node", "app", { ask: () => "https://registry.npmjs.org/" }),
    `Couldn't download the parts the app is built from. Check your internet connection, or ask your IT admin whether a proxy is in the way. The lines starting with "npm error" in this window say what went wrong.`);
  // The Mac route (install-mac.sh npm_call): the Terminal window's words, byte for byte as the Mac said them before; its feed names
  // the host without the port, as its sed did.
  same("npm-stop mac, certificate, company source", npmStop("mac", "tool", { spec: "@microsoft/cmr-cli@1.1.0", errors: certText, ask: feed }),
    `Couldn't download ${tool}. ${NPM_CERTIFICATE_WORDS}\n\nnpm said: self-signed certificate in certificate chain (SELF_SIGNED_CERT_IN_CHAIN)`);
  same("npm-stop mac, a dropped connection", npmStop("mac", "app", { errors: npmErrorText(NPM_SAMPLES.ECONNRESET), ask: () => "https://registry.npmjs.org/" }),
    `Couldn't download the parts the app is built from. Check your internet connection, or ask your IT admin whether a proxy is in the way. The lines starting with "npm error" in the Terminal window say what went wrong.`);
  same("npm-stop mac, E404 from a company source", npmStop("mac", "tool", { spec: "x@1.0.0", errors: npmErrorText(NPM_SAMPLES.E404), ask: () => "https://npm.fabrikam.example:8443/feed/" }),
    `Couldn't download Microsoft's setup tool (x@1.0.0). Your organization's package source (npm.fabrikam.example) didn't have a part this version needs. Such sources often hold new versions back for about a week.\n\nRun the Terminal line in INSTALL.md (The quickest way) again to get the newest Mordecai, or show your IT admin the lines starting with "npm error" in the Terminal window.`);
  // The command: the kept text from the setup folder, the PowerShell route's paragraph break as it is.
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-npm-stop-"));
  try {
    fs.writeFileSync(path.join(folder, NPM_ERRORS), certText);
    const stop = command(["npm-stop", "ps", "tool", folder, "@microsoft/cmr-cli@1.1.0"]);
    same("setup-check.mjs npm-stop ps tool", [stop.status, stop.stdout], [0, `Couldn't download ${tool}. ${NPM_CERTIFICATE_WORDS}\r\n\r\nnpm said: self-signed certificate in certificate chain (SELF_SIGNED_CERT_IN_CHAIN)\n`]);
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
  same("toolLead of an unreachable line", toolLead(TOOL_SENTENCES.unreachable[0]), TOOL_UNREACHABLE_LEAD);
  // A stop: its first sentence, then the lead in place of its advice; any other line keeps the first sentence and the advice.
  const signIn = ["Sign-in didn't finish.", "If your account was refused, ask your IT admin whether Copilot Managed Runtime is turned on for you."];
  same("toolStop, certificate", toolStop(...signIn, TOOL_SENTENCES.certificate[0]), `Sign-in didn't finish. ${TOOL_CERTIFICATE_LEAD}`);
  same("toolStop, unreachable, no advice", toolStop("Publishing didn't finish.", "", TOOL_SENTENCES.unreachable[2]), `Publishing didn't finish. ${TOOL_UNREACHABLE_LEAD}`);
  same("toolStop, another line", toolStop(...signIn, "AADSTS50020: User account from identity provider does not exist in tenant."), signIn.join(" "));
  same("toolStop, no line, no advice", toolStop("Microsoft's setup tool didn't start.", "", ""), "Microsoft's setup tool didn't start.");
  // retry-env tool before a repeated sign-in: the retry line, then the sign-in line; nothing when the run already trusts.
  same("retry-env tool before a sign-in", retryEnv("tool", {}, { signIn: true }), { vars: { NODE_OPTIONS: TRUST_OPTION }, says: [RETRY_LINE, SIGN_IN_AGAIN_LINE] });
  same("retry-env tool before a sign-in, already trusting", retryEnv("tool", { NODE_OPTIONS: TRUST_OPTION }, { signIn: true }), null);
  const signInRun = command(["retry-env", "tool", "sign-in"], { NODE_OPTIONS: "" });
  same("setup-check.mjs retry-env tool sign-in", [signInRun.status, signInRun.stdout], [0, `NODE_OPTIONS=${TRUST_OPTION}\n${RETRY_LINE}\n${SIGN_IN_AGAIN_LINE}\n`]);
  const piped = (args, input) => spawnSync(process.execPath, [path.join(app, "scripts/install/setup-check.mjs"), ...args], { encoding: "utf8", input });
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
    ["x.sh", 'networksetup -setsecurewebproxy Wi-Fi "$host" 3128'],
    ["x.sh", 'proxy=$(scutil --proxy)'],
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
  expect("NODE_OPTIONS set inside Invoke-Npm", nodeOptionsProblems("x.ps1", helperPs, psHelpers), 0);
  expect("NODE_OPTIONS set at top level", nodeOptionsProblems("x.ps1", `${helperPs}$env:NODE_OPTIONS = '${TRUST_OPTION}'\n`, psHelpers), 1);
  expect("NODE_OPTIONS set in another function", nodeOptionsProblems("x.ps1", `${helperPs}function Get-Ready {\n  Set-Item -Path Env:NODE_OPTIONS -Value x\n}\n`, psHelpers), 1);
  expect("NODE_OPTIONS set at top level (Node.js route)", nodeOptionsProblems("x.mjs", "env.NODE_OPTIONS = withTrustOption(env.NODE_OPTIONS);\n", RETRY_HELPERS["scripts/install/install-windows.mjs"]), 1);
  expect("NODE_OPTIONS read, not set", nodeOptionsProblems("x.mjs", "const now = env.NODE_OPTIONS ?? '';\nif (env.NODE_OPTIONS === x) {}\n", []), 0);
  expect("npm install through Invoke-Npm", npmHelperProblems("x.ps1", `${helperPs}Invoke-Npm 'app' install --no-fund --no-audit\n`, "Invoke-Npm"), 0);
  expect("a bare npm install outside Invoke-Npm", npmHelperProblems("x.ps1", `${helperPs}& npm install --no-fund --no-audit\n`, "Invoke-Npm"), 1);
  expect("a bare npm ci outside Invoke-Npm", npmHelperProblems("x.ps1", `${helperPs}& npm ci --prefix $Tools --no-fund\n`, "Invoke-Npm"), 1);
  expect("a bare npm install outside npmCall", npmHelperProblems("x.mjs", 'function npmCall(kind, args) {\n  return npm(args);\n}\nnpm(["install", "--no-fund"]);\n', "npmCall"), 1);
  expect("npm config get is not an install", npmHelperProblems("x.ps1", "& npm config get registry\n", "Invoke-Npm"), 0);
  // The same rules in a made-up Mac script: its helper is a bash function (npm_call() { ... }).
  const helperSh = ["npm_call() {", "  export \"$line\"", "  export NODE_OPTIONS=\"$value\"", "  npm \"$@\"", "}", ""].join("\n");
  expect("NODE_OPTIONS exported inside npm_call", nodeOptionsProblems("x.sh", helperSh, ["npm_call"]), 0);
  expect("an export NODE_OPTIONS= outside npm_call", nodeOptionsProblems("x.sh", `${helperSh}export NODE_OPTIONS="--max-old-space-size=4096"\n`, ["npm_call"]), 1);
  expect("an export NODE_OPTIONS= in another function", nodeOptionsProblems("x.sh", `${helperSh}ms_call() {\n  export NODE_OPTIONS="$x"\n}\n`, ["npm_call"]), 1);
  expect("npm install through npm_call", npmHelperProblems("x.sh", `${helperSh}npm_call app install --no-fund --no-audit || stop "$NPM_STOP"\n`, "npm_call"), 0);
  expect("a bare npm install outside npm_call", npmHelperProblems("x.sh", `${helperSh}npm install --no-fund --no-audit || stop "x"\n`, "npm_call"), 1);
  expect("a bare npm ci outside npm_call", npmHelperProblems("x.sh", `${helperSh}  3) npm ci --prefix "$TOOLS" --no-fund ;;\n`, "npm_call"), 1);

  // The rules on this repository.
  const read = (rel) => fs.readFileSync(path.join(app, rel), "utf8");
  for (const rel of files) {
    const text = read(rel);
    failures.push(...weakeningProblems(rel, text), ...globalChangeProblems(rel, text), ...trustOptionProblems(rel, text));
  }
  for (const rel of harness) failures.push(...globalChangeProblems(rel, read(rel)));
  for (const [rel, helpers] of Object.entries(RETRY_HELPERS)) failures.push(...nodeOptionsProblems(rel, read(rel), helpers));
  for (const [rel, helper] of Object.entries(NPM_HELPERS)) {
    const text = read(rel);
    failures.push(...npmHelperProblems(rel, text, helper));
    if (!insideFunctions(text, [helper]).size) failures.push(`${rel}: has no ${helper}, the npm helper every npm install goes through (the twenty-fifth rule).`);
  }
  if (!read(TRUST_CONSTANT.rel).split(/\r?\n/).some((line) => line.trim() === TRUST_CONSTANT.line)) failures.push(`${TRUST_CONSTANT.rel}: the trust option's constant must read ${TRUST_CONSTANT.line}`);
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
