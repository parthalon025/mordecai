// npm's failures, one copy for every reader: the installer harness's stand-in npm (fake-npm.mjs) and the gate's fixtures
// (tests/lint/installer-network.mjs, including its npm-stop fixtures) read these. The setup Module (setup-check.mjs) never imports
// them: it ships to Managers, and tests/ does not. Each sample is one failure as npm 11 shows it
// twice: its error text (the "npm error ..." lines on its error stream) and its debug-log lines (the "<n> error ..." lines it writes
// to <logs-dir>/<time>-debug-0.log), so the error-text reader and the debug-log reader see the same failure in every stand-in mode.
// The addresses are made up (.invalid); the reasons are Node.js's own words for each code.

// Node.js's hint after a certificate it doesn't trust. It names the option even when the option is already on, so the stop's line
// is cut at the first ";" (setup-check.mjs npmLogSaid).
export const NODE_HINT = "if the root CA is installed locally, try running Node.js with --use-system-ca";
// The made-up address the stand-in's requests go to.
export const SAMPLE_ADDRESS = "https://registry.example.invalid/@microsoft%2fcmr-cli";

// One sample a code: its error lines, without npm's "npm error " or "<n> error " lead.
const request = (reason, hint) => `request to ${SAMPLE_ADDRESS} failed, reason: ${reason}${hint ? `; ${NODE_HINT}` : ""}`;
const certificate = (code, reason) => ({ code, reason, lines: (hint = true) => [`code ${code}`, `errno ${code}`, request(reason, hint)] });

/** npm's failures by code (and "none": a failure that names no code). `lines(hint)` are its error lines; `reason` Node.js's words. */
export const NPM_SAMPLES = {
  SELF_SIGNED_CERT_IN_CHAIN: certificate("SELF_SIGNED_CERT_IN_CHAIN", "self-signed certificate in certificate chain"),
  DEPTH_ZERO_SELF_SIGNED_CERT: certificate("DEPTH_ZERO_SELF_SIGNED_CERT", "self-signed certificate"),
  UNABLE_TO_GET_ISSUER_CERT_LOCALLY: certificate("UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "unable to get local issuer certificate"),
  UNABLE_TO_GET_ISSUER_CERT: certificate("UNABLE_TO_GET_ISSUER_CERT", "unable to get issuer certificate"),
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: certificate("UNABLE_TO_VERIFY_LEAF_SIGNATURE", "unable to verify the first certificate"),
  CERT_UNTRUSTED: certificate("CERT_UNTRUSTED", "certificate not trusted"),
  ECONNRESET: {
    code: "ECONNRESET",
    reason: "read ECONNRESET",
    lines: () => ["code ECONNRESET", "syscall read", "errno ECONNRESET", request("read ECONNRESET", false), "network This is a problem related to network connectivity."],
  },
  // A network that only works through a proxy, tried directly (#377): the name of the package source can't be looked up.
  ENOTFOUND: {
    code: "ENOTFOUND",
    reason: "getaddrinfo ENOTFOUND registry.example.invalid",
    lines: () => [
      "code ENOTFOUND",
      "syscall getaddrinfo",
      "errno ENOTFOUND",
      request("getaddrinfo ENOTFOUND registry.example.invalid", false),
      "network This is a problem related to network connectivity.",
      "network In most cases you are behind a proxy or have bad network settings.",
    ],
  },
  // A connection the computer's firewall refused: EPERM whose syscall is connect.
  EPERM_CONNECT: { code: "EPERM", reason: "connect EPERM 127.0.0.1:9", lines: () => ["code EPERM", "syscall connect", "errno EPERM", request("connect EPERM 127.0.0.1:9", false)] },
  // A proxy that asks for a sign-in: copied from npm 11.12.1 run against a loopback proxy answering CONNECT with 407 (Negotiate and
  // NTLM) on 2026-12-11; only the address is the made-up one.
  E407: { code: "E407", reason: "", lines: () => ["code E407", `407 Proxy Authentication Required - GET ${SAMPLE_ADDRESS}`] },
  E404: { code: "E404", reason: "", lines: () => ["code E404", `404 Not Found - GET ${SAMPLE_ADDRESS} - Not found`] },
  ETARGET: { code: "ETARGET", reason: "", lines: () => ["code ETARGET", "notarget No matching version found for @microsoft/cmr-cli@9.9.9."] },
  none: { code: "", reason: "", lines: () => ["The stand-in npm failed without a code (fake)."] },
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
