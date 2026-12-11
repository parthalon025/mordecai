// npm's failures, one copy for every reader: the installer harness's stand-in npm (fake-npm.mjs) and the gate's fixtures
// (tests/lint/installer-network.mjs, including its npm-stop fixtures) read these. The setup Module (setup-check.mjs) never imports
// them: it ships to Managers, and tests/ does not. Each sample is one failure as npm 11 shows it
// twice: its error text (the "npm error ..." lines on its error stream) and its debug-log lines (the "<n> error ..." lines it writes
// to <logs-dir>/<time>-debug-0.log), so the error-text reader and the debug-log reader see the same failure in every stand-in mode.
// The addresses are made up (.invalid); the reasons are Node.js's own words for each code. Every sample carries its `mark`
// (#331): "observed" when npm 11.12.1 produced that shape against a local stand-in registry, "mapper" when it was built from
// npm's error mapper and never seen, so a change in npm's wording shows in the gate and the shapes never seen are known.

// Node.js's hint after a certificate it doesn't trust. It names the option even when the option is already on, so the stop's line
// is cut at the first ";" (setup-check.mjs npmLogSaid).
export const NODE_HINT = "if the root CA is installed locally, try running Node.js with --use-system-ca";
// The made-up address the stand-in's requests go to.
export const SAMPLE_ADDRESS = "https://registry.example.invalid/@microsoft%2fcmr-cli";

// One sample a code: its error lines, without npm's "npm error " or "<n> error " lead.
const request = (reason, hint) => `request to ${SAMPLE_ADDRESS} failed, reason: ${reason}${hint ? `; ${NODE_HINT}` : ""}`;
// npm 11 heads the request line of a failed connection with its log type, "network" (the certificate failures' line has none).
const networkRequest = (reason) => `network ${request(reason, false)}`;
const certificate = (code, reason, mark) => ({ code, reason, mark, lines: (hint = true) => [`code ${code}`, `errno ${code}`, request(reason, hint)] });

/** npm's failures by code (and "none": a failure that names no code). `lines(hint)` are its error lines; `reason` Node.js's words. */
export const NPM_SAMPLES = {
  SELF_SIGNED_CERT_IN_CHAIN: certificate("SELF_SIGNED_CERT_IN_CHAIN", "self-signed certificate in certificate chain", "mapper"),
  DEPTH_ZERO_SELF_SIGNED_CERT: certificate("DEPTH_ZERO_SELF_SIGNED_CERT", "self-signed certificate", "observed"),
  UNABLE_TO_GET_ISSUER_CERT_LOCALLY: certificate("UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "unable to get local issuer certificate", "mapper"),
  UNABLE_TO_GET_ISSUER_CERT: certificate("UNABLE_TO_GET_ISSUER_CERT", "unable to get issuer certificate", "mapper"),
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: certificate("UNABLE_TO_VERIFY_LEAF_SIGNATURE", "unable to verify the first certificate", "mapper"),
  CERT_UNTRUSTED: certificate("CERT_UNTRUSTED", "certificate not trusted", "mapper"),
  ECONNRESET: {
    code: "ECONNRESET",
    reason: "read ECONNRESET",
    mark: "observed",
    lines: () => ["code ECONNRESET", "syscall read", "errno ECONNRESET", networkRequest("read ECONNRESET"), "network This is a problem related to network connectivity."],
  },
  ECONNREFUSED: {
    code: "ECONNREFUSED",
    reason: "connect ECONNREFUSED 127.0.0.1:1",
    mark: "observed",
    lines: () => ["code ECONNREFUSED", "syscall connect", "errno ECONNREFUSED", networkRequest("connect ECONNREFUSED 127.0.0.1:1"), "network This is a problem related to network connectivity."],
  },
  // npm 11.12.1 against a stand-in registry that never answered: the shape a timeout prints.
  ETIMEDOUT: {
    code: "ETIMEDOUT",
    reason: "connect ETIMEDOUT 10.255.255.1:81",
    mark: "observed",
    lines: () => ["code ETIMEDOUT", "syscall connect", "errno ETIMEDOUT", networkRequest("connect ETIMEDOUT 10.255.255.1:81"), "network This is a problem related to network connectivity."],
  },
  // A network that only works through a proxy, tried directly (#377): the name of the package source can't be looked up.
  ENOTFOUND: {
    code: "ENOTFOUND",
    reason: "getaddrinfo ENOTFOUND registry.example.invalid",
    mark: "observed",
    lines: () => [
      "code ENOTFOUND",
      "syscall getaddrinfo",
      "errno ENOTFOUND",
      networkRequest("getaddrinfo ENOTFOUND registry.example.invalid"),
      "network This is a problem related to network connectivity.",
      "network In most cases you are behind a proxy or have bad network settings.",
    ],
  },
  // npm's own words for a download that timed out: its code is FETCH_ERROR.
  FETCH_ERROR: {
    code: "FETCH_ERROR",
    reason: "",
    mark: "observed",
    lines: () => ["code FETCH_ERROR", "errno FETCH_ERROR", "invalid json response body at https://registry.example.invalid/@microsoft%2fcmr-cli reason: Unexpected end of JSON input"],
  },
  // A connection the computer's firewall refused: EPERM whose syscall is connect.
  EPERM_CONNECT: { code: "EPERM", reason: "connect EPERM 127.0.0.1:9", mark: "mapper", lines: () => ["code EPERM", "syscall connect", "errno EPERM", request("connect EPERM 127.0.0.1:9", false)] },
  // A proxy that asks for a sign-in: copied from npm 11.12.1 run against a loopback proxy answering CONNECT with 407 (Negotiate and
  // NTLM) on 2026-12-11; only the address is the made-up one.
  E407: { code: "E407", reason: "", mark: "observed", lines: () => ["code E407", `407 Proxy Authentication Required - GET ${SAMPLE_ADDRESS}`] },
  // A sign-in the package source refused: npm's two texts, with a token that is no longer valid and with none.
  E401: { code: "E401", reason: "", mark: "observed", lines: () => ["code E401", "Unable to authenticate, your authentication token seems to be invalid.", "To correct this please try logging in again with:", "    npm login"] },
  E401_NO_TOKEN: { code: "E401", reason: "", mark: "observed", lines: () => ["code E401", "Incorrect or missing password.", "If you were trying to login, change your password, create an authentication token or enable two-factor authentication then that means you likely typed your password in incorrectly."] },
  // A package source that refuses a version by its rules or a sign-in answers 403.
  E403: { code: "E403", reason: "", mark: "observed", lines: () => ["code E403", `403 Forbidden - GET ${SAMPLE_ADDRESS} - Forbidden`] },
  E404: { code: "E404", reason: "", mark: "observed", lines: () => ["code E404", `404 Not Found - GET ${SAMPLE_ADDRESS} - Not found`] },
  ETARGET: { code: "ETARGET", reason: "", mark: "observed", lines: () => ["code ETARGET", "notarget No matching version found for @microsoft/cmr-cli@9.9.9."] },
  // A file another program holds, or one npm can't change: the folders are made up.
  EBUSY: {
    code: "EBUSY",
    reason: "",
    mark: "observed",
    lines: () => [
      "code EBUSY",
      "syscall rename",
      "path C:\\harness\\app\\node_modules\\.pkg-1a2b",
      "dest C:\\harness\\app\\node_modules\\pkg",
      "errno -4082",
      "EBUSY: resource busy or locked, rename 'C:\\harness\\app\\node_modules\\.pkg-1a2b' -> 'C:\\harness\\app\\node_modules\\pkg'",
    ],
  },
  EPERM: {
    code: "EPERM",
    reason: "",
    mark: "mapper",
    lines: () => [
      "code EPERM",
      "syscall rename",
      "path C:\\harness\\app\\node_modules\\.pkg-1a2b",
      "dest C:\\harness\\app\\node_modules\\pkg",
      "errno -4048",
      "EPERM: operation not permitted, rename 'C:\\harness\\app\\node_modules\\.pkg-1a2b' -> 'C:\\harness\\app\\node_modules\\pkg'",
    ],
  },
  EACCES: {
    code: "EACCES",
    reason: "",
    mark: "mapper",
    lines: () => ["code EACCES", "syscall mkdir", "path C:\\harness\\app\\node_modules\\pkg", "errno -4092", "EACCES: permission denied, mkdir 'C:\\harness\\app\\node_modules\\pkg'"],
  },
  // npm's root-owned cache note (printed on a Mac or Linux only): the Mac ticket's scenario reads it.
  EACCES_CACHE: {
    code: "EACCES",
    reason: "",
    mark: "mapper",
    lines: () => [
      "code EACCES",
      "syscall open",
      "path /Users/harness/.npm/_cacache/index-v5/aa/bb",
      "errno -13",
      "EACCES: permission denied, open '/Users/harness/.npm/_cacache/index-v5/aa/bb'",
      "",
      "Your cache folder contains root-owned files, due to a bug in",
      "previous versions of npm which has since been addressed.",
      "",
      "To permanently fix this problem, please run:",
      "  sudo chown -R 501:20 \"/Users/harness/.npm\"",
    ],
  },
  ENOSPC: { code: "ENOSPC", reason: "", mark: "mapper", lines: () => ["code ENOSPC", "syscall write", "errno -4055", "ENOSPC: no space left on device, write"] },
  ENOTEMPTY: {
    code: "ENOTEMPTY",
    reason: "",
    mark: "mapper",
    lines: () => ["code ENOTEMPTY", "syscall rmdir", "path C:\\harness\\app\\node_modules\\pkg", "errno -4051", "ENOTEMPTY: directory not empty, rmdir 'C:\\harness\\app\\node_modules\\pkg'"],
  },
  E429: { code: "E429", reason: "", mark: "observed", lines: () => ["code E429", `429 Too Many Requests - GET ${SAMPLE_ADDRESS}`] },
  E503: { code: "E503", reason: "", mark: "observed", lines: () => ["code E503", `503 Service Unavailable - GET ${SAMPLE_ADDRESS}`] },
  EINTEGRITY: {
    code: "EINTEGRITY",
    reason: "",
    mark: "observed",
    lines: () => ["code EINTEGRITY", "sha512-AAAA integrity checksum failed when using sha512: wanted sha512-AAAA but got sha512-BBBB."],
  },
  // A code setup doesn't know.
  EJSONPARSE: {
    code: "EJSONPARSE",
    reason: "",
    mark: "mapper",
    lines: () => ["code EJSONPARSE", "path C:\\harness\\app\\package.json", "JSON.parse Invalid package.json: JSONParseError: Unexpected end of JSON input while parsing empty string"],
  },
  // Certificate failures the computer's trusted certificates can't fix: an expired or wrong-name certificate reads unknown.
  CERT_HAS_EXPIRED: certificate("CERT_HAS_EXPIRED", "certificate has expired", "mapper"),
  ERR_TLS_CERT_ALTNAME_INVALID: certificate("ERR_TLS_CERT_ALTNAME_INVALID", "Hostname/IP does not match certificate's altnames", "mapper"),
  // The app's build program (esbuild.exe, started by its install script) that application control refused, in three forms: nested in
  // the install script's own failure (Node.js has no name for Windows error 1260, so it prints UNKNOWN with errno -4094), a plain
  // spawn that failed with EPERM, and AppLocker's own words (a gate fixture only: Windows' text does not reach npm through
  // execFileSync). Never seen from a real policy, so all three are mapper.
  ESBUILD_UNKNOWN: {
    code: "1",
    reason: "",
    mark: "mapper",
    lines: () => [
      "code 1",
      "path C:\\harness\\app\\node_modules\\esbuild",
      "command failed",
      "command C:\\WINDOWS\\system32\\cmd.exe /d /s /c node install.js",
      "node:internal/errors:984",
      "Error: Command failed: node C:\\harness\\app\\node_modules\\esbuild\\bin\\esbuild --version",
      "spawnSync C:\\harness\\app\\node_modules\\esbuild-win\\esbuild.exe UNKNOWN",
      "errno: -4094,",
      "code: 'UNKNOWN',",
      "syscall: 'spawnSync C:\\\\harness\\\\app\\\\node_modules\\\\esbuild-win\\\\esbuild.exe'",
    ],
  },
  ESBUILD_EPERM: {
    code: "EPERM",
    reason: "",
    mark: "mapper",
    lines: () => [
      "code EPERM",
      "syscall spawnSync C:\\harness\\app\\node_modules\\esbuild-win\\esbuild.exe",
      "path C:\\harness\\app\\node_modules\\esbuild-win\\esbuild.exe",
      "errno -4048",
      "spawnSync C:\\harness\\app\\node_modules\\esbuild-win\\esbuild.exe EPERM",
    ],
  },
  ESBUILD_APPLOCKER: {
    code: "1",
    reason: "",
    mark: "mapper",
    lines: () => ["code 1", "path C:\\harness\\app\\node_modules\\esbuild", "command failed", "This program is blocked by group policy. For more information, contact your system administrator."],
  },
  none: { code: "", reason: "", mark: "mapper", lines: () => ["The stand-in npm failed without a code (fake)."] },
};

/** What npm prints on its error stream for a sample: its error lines, each after "npm error ". */
export function npmErrorText(sample, { hint = true } = {}) {
  return `${[...sample.lines(hint), "A complete log of this run can be found in the debug log (fake)."].map((line) => `npm error ${line}`).join("\n")}\n`;
}

/**
 * npm 11's debug log of one call, as its <time>-debug-0.log holds it: its title and argv lines and, for a failure, the sample's
 * error lines. `argv` is what the call was given (["ci", "--prefix", ...]); `sample` null for a call that finished.
 */
export function npmDebugLogText(argv, sample = null, { hint = true } = {}) {
  const lines = [
    "verbose cli node npm-cli.js (the stand-in npm, tests/installer)",
    "info using npm@11.12.1",
    `verbose title npm ${argv.join(" ")}`,
    `verbose argv ${argv.map((word) => JSON.stringify(word)).join(" ")}`,
    ...(sample ? sample.lines(hint).map((line) => `error ${line}`) : []),
    `verbose exit ${sample ? 1 : 0}`,
  ];
  return `${lines.map((line, i) => `${i} ${line}`).join("\n")}\n`;
}

/** The name npm gives a debug log started at `date`: its time (":" and "." as "_") and -debug-0.log. */
export const npmDebugLogName = (date) => `${date.toISOString().replace(/[.:]/g, "_")}-debug-0.log`;
