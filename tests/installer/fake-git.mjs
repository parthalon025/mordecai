#!/usr/bin/env node
// Stand-ins for the Git side of Microsoft's platform, for the installer harnesses (tests/installer/run.ps1 and mac-run.mjs): the
// platform's Git host and Git Credential Manager as setup's upload meets them. Neither ever reaches Microsoft. The stand-in setup tool's
// "app init" links the copy to the stand-in host and writes the stand-in helper into the copy's own Git settings, after an empty helper
// entry that clears any helper the computer has (as the real tool writes its keys there); the harness runs Git without the computer's
// system settings, so no other helper can answer (otherHelpers, below, proves it from Git's trace).
//
//   node fake-git.mjs host <harness folder>
//     A Git host on 127.0.0.1 for the bare repositories in <harness folder>/remotes, through `git http-backend`. It asks for a sign-in
//     first (401 with Basic), then accepts a password that starts with "fresh-" and refuses any other (a stored sign-in that expired).
//     Once it listens it writes its address to <harness folder>/fake-git-host.url; it logs every request to fake-git-host.jsonl. What it
//     does comes from <harness folder>/fake-git-host.txt, which the harness writes before each run of a scenario: the run's number on the
//     first line, its FAKE_MS_FAIL words on the second. A word with "-once" counts within one run.
//       upload-401                 refuse every signed-in request (401): Git says "Authentication failed"
//       upload-401-once            refuse the first signed-in request, then accept (a fresh sign-in refused on first use)
//       upload-403                 forbid every signed-in request (403)
//       upload-check               reject the upload with a check's reason (" ! [remote rejected] ... (reason)")
//       upload-check-timeout-once  reject the first upload with a check that timed out, then accept
//       upload-behind              the repository gets a commit this copy doesn't have before the upload ("fetch first"): another
//                                  copy's change, with the file every Mordecai copy holds (src/lib/versions.ts), so setup stops
//       upload-starter             an empty repository gets the one starting commit Microsoft's side can make for a new app (a
//                                  README.md) before the first upload: setup joins its copy onto it and uploads once more (#425)
//       upload-drop                cut the connection while the upload is sent. Every answer then closes its connection, so the
//                                  upload goes on a connection of its own: curl sends a request again when it failed on a
//                                  connection an earlier request used, which a streamed upload can't be ("unable to rewind rpc
//                                  post data"), and Apple's Git 2.39 then hangs instead of stopping
//     An upload it accepts prints one "remote:" line, as the platform's host does.
//     It is also an inspecting proxy (#343), as a company network's device is: it answers every CONNECT request itself, never
//     connects anywhere else, and logs each one (method CONNECT, the host:port asked for, the mode). The mode is the third line of
//     fake-git-host.txt (scenarios.ps1 Proxy; the harness sets HTTPS_PROXY to this host's address for that phase):
//       cert   it shows the test certificate (testCertificate, below): one self-signed leaf made at start, CA:FALSE, the one
//              .invalid name PROXY_CERTIFICATE_NAME, valid for two hours. Not a certificate authority, so it signs nothing else;
//              no real name in it. Nothing trusts it, so curl refuses the connection, as it refuses an inspecting device's
//              certificate that Windows doesn't accept
//       reset  it closes the connection when the secure handshake starts (a firewall or proxy that resets it)
//       refuse  it refuses the request (403), as a proxy that blocks the site does (#380)
//       sign-in it asks for a sign-in (407, Proxy-Authenticate Negotiate and NTLM), as a company proxy does (#380)
//       (none) it refuses the request (403)
//     A proxy settings fixture names this host too (#380, scenarios.ps1 ProxyAnswer), so a getter's retry through the computer's
//     proxy reaches it; the log's path is the host:port each CONNECT asked for.
//     No installer file and no other scenario names the test certificate (the installer lint holds it).
//
//   node fake-git.mjs credential <get|store|erase>        (Git runs it: the copy's credential.helper)
//     Git Credential Manager. get answers with the stored sign-in when there is one (it never checks its age, as the real one doesn't),
//     else with a fresh one, silently, when an earlier sign-in left a way to renew it, else it "opens its window": it prints the line
//     Credential Manager 3 prints then and plays the run's FAKE_MS_FAIL word, or signs in (a fresh password, renewable from then on):
//       gcm-cancel          the window closed, as Credential Manager 3 says it (an info: line, then quit=1: Git stops)
//       gcm-cancel-2.9      the dialog closed, as Credential Manager 2.9 says it (Git then asks on its console)
//       gcm-cancel-code     the code window closed
//       gcm-blocked         the organization blocked the sign-in (a Microsoft error line with an AADSTS code, trace and correlation ids),
//                           unwrapped, as Credential Manager 2.9 prints it
//       gcm-blocked-wrapped the same, wrapped at 80 columns, as Credential Manager 3 writes to a stream that isn't a console
//       gcm-browser-refused the browser came back without a sign-in code
//     store keeps the password Git hands it; erase forgets it (the way to renew stays). State: <FAKE_MS_STATE>/fake-gcm.json; every call
//     is logged to <FAKE_MS_STATE>/fake-gcm.jsonl, with whether a window opened.
//
//   node fake-git.mjs pushes <GIT_TRACE2_EVENT file> <held address> <stand-in address>
//     Each git push the event trace records, one a line, by the proxy it ran with (pushRoute): direct, held, stand-in, stand-in+loopback or other (#382).
//   node fake-git.mjs hide-credentials <GIT_TRACE2_EVENT file>
//     Writes the event trace again with each proxy variable's user name and password as <credentials> (hideTraceCredentials).
//   node fake-git.mjs other-helpers <GIT_TRACE file> [<sandbox folder> ...]
//     Prints every credential helper Git ran that isn't this stand-in, one per line; exit 1 when there is one, 0 when none. A launcher the
//     harness wrote under a sandbox folder named here (git-credential-manager, tests/README.md) counts as the stand-in.
//
//   node fake-git.mjs path-git <mode> <real git> [<argument> ...]      (the harnesses' `git` first on PATH runs it)
//     Git as the installer finds it on a computer where it differs from the runner's: a call the mode answers (pathGitAnswer, below)
//     gets that answer, and every other call runs the real Git with the same arguments, input and output. A phase picks the mode
//     (scenarios.ps1 Git, mac-scenarios.mjs git); each mode is one entry of PATH_GIT_MODES:
//       old   Git 2.20.1 ("git version 2.20.1.windows.1" on Windows, "git version 2.20.1" on a Mac): `init` with a branch name
//             (-b, --initial-branch) is refused with Git's usage text and exit 129, as every Git before 2.28 refuses it
//     The Mac's Apple Git that won't run (spec #361), each answering `--version` only (the Mac installer's Git check), with Apple's words as the
//     hunt records them (made up where they could pass for the real thing, tagged "(stand-in)"):
//       no-tools        Apple's no-developer-tools note, exit 1
//       licence         Apple's "You have not agreed to the Xcode license agreements" text, exit 69
//       licence-admin   the second licence text ("Agreeing to the Xcode/iOS license requires admin privileges ..."), exit 69
//       licence-home    a licence text whose first line holds the home folder (HOME in the environment: the sandbox's), exit 69
//       runner          answers nothing: every call is the runner's own Git (a phase whose PATH holds no Node.js folder, where Git sits beside it)
//     The names are shared with the harness's later Mac tickets (#314): a phase's `git` picks one.
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import process from "node:process";
import tls from "node:tls";
import { fileURLToPath } from "node:url";

export const FAKE_GIT = fileURLToPath(import.meta.url);
export const ACCOUNT = "harness@contoso.example";
const words = (text) => new Set(String(text ?? "").split(",").map((w) => w.trim()).filter(Boolean));
const appendJson = (file, record) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), ...record })}\n`);
};

/**
 * The proxy variables both harnesses have Git's event trace record for every Git run (#377, #382): GIT_TRACE2_EVENT names a file in the
 * sandbox and GIT_TRACE2_ENV_VARS this list, next to GIT_TRACE. Git writes each one it was started with as a def_param event.
 */
export const GIT_TRACE2_ENV_VARS = "HTTPS_PROXY,HTTP_PROXY,NO_PROXY,NODE_USE_ENV_PROXY,https_proxy,http_proxy,no_proxy";

/**
 * Each `git push` Git's event trace (GIT_TRACE2_EVENT, JSON lines) records, in order: { sid, env }, env the proxy variables it ran with
 * (GIT_TRACE2_ENV_VARS' def_param events of that process; a variable it didn't have is absent). Only the push itself: the programs it
 * starts (remote-https) are left out. A line that isn't JSON is skipped.
 */
export function tracedPushes(trace) {
  const events = String(trace ?? "")
    .split(/\r?\n/)
    .flatMap((line) => {
      try {
        return line.trim() ? [JSON.parse(line)] : [];
      } catch {
        return [];
      }
    });
  // The command word: the first argument after the program that isn't an option or an option's value (-c name=value, -C folder).
  const commandOf = (argv) => {
    for (let i = 1; i < argv.length; i++) {
      if (argv[i] === "-c" || argv[i] === "-C") i++;
      else if (!argv[i].startsWith("-")) return argv[i];
    }
    return "";
  };
  const pushes = events.filter((e) => e.event === "start" && Array.isArray(e.argv) && commandOf(e.argv) === "push").map((e) => ({ sid: e.sid, env: {} }));
  for (const e of events) {
    const push = e.event === "def_param" && pushes.find((p) => p.sid === e.sid);
    if (push && GIT_TRACE2_ENV_VARS.split(",").includes(e.param) && !(e.param in push.env)) push.env[e.param] = String(e.value ?? "");
  }
  return pushes;
}

/**
 * Writes Git's event trace `file` again with the user name and password of every proxy variable it recorded (the def_param events of
 * GIT_TRACE2_ENV_VARS) as <credentials>, as the stand-ins log a proxy address (#381). Those values are the run's own variables as the
 * harness set them (RunProxy credential's made-up user:secret@), so after this no harness log holds them and NotLogged still reads every
 * file; a credential setup put anywhere else (a Git command line, which GIT_TRACE and the "start" events record) stays as it was.
 */
export function hideTraceCredentials(file) {
  if (!fs.existsSync(file)) return;
  const names = GIT_TRACE2_ENV_VARS.split(",");
  const lines = fs.readFileSync(file, "utf8").split("\n").map((line) => {
    let e;
    try {
      e = JSON.parse(line);
    } catch {
      return line;
    }
    if (e?.event !== "def_param" || !names.includes(e.param) || typeof e.value !== "string" || !e.value.includes("@")) return line;
    return JSON.stringify({ ...e, value: e.value.replace(/^([a-z][a-z0-9+.-]*:\/\/)?[^@/]*@/i, "$1<credentials>@") });
  });
  fs.writeFileSync(file, lines.join("\n"));
}

/**
 * How one traced push (tracedPushes) went: "direct" with no HTTPS_PROXY; "held" through `held` (the closed port the phase holds); "stand-in"
 * through `standIn` (the stand-in Git host's proxy), and "stand-in+loopback" when NO_PROXY also holds localhost, 127.0.0.1 and ::1 (as
 * setup's retry sets it); else "other <its HTTPS_PROXY>". Addresses are compared without a trailing slash.
 */
export function pushRoute(push, { held = "", standIn = "" } = {}) {
  const bare = (v) => String(v ?? "").replace(/\/+$/, "");
  const https = bare(push.env.HTTPS_PROXY ?? push.env.https_proxy);
  const noProxy = String(push.env.NO_PROXY ?? push.env.no_proxy ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!https) return "direct";
  if (held && https === bare(held)) return "held";
  if (standIn && https === bare(standIn)) return ["localhost", "127.0.0.1", "::1"].every((e) => noProxy.includes(e)) ? "stand-in+loopback" : "stand-in";
  return `other ${https}`;
}

/**
 * The credential helpers a GIT_TRACE file shows Git ran that aren't this stand-in: what each was started as. Git starts a helper with
 * its action last (get, store or erase): "git credential-manager get", a path ("C:/tools/creds.bat get"), or a shell command in quotes
 * ('"node" "fake-git.mjs" credential get'). "git config --add credential.helper ..." is not a helper. A launcher the harness wrote
 * inside the sandbox (a program named git-credential-manager, with -core or .exe or neither, under one of `sandboxDirs`, which hands
 * get, store and erase to this stand-in) counts as the stand-in; a Git Credential Manager anywhere else is flagged.
 */
export function otherHelpers(trace, sandboxDirs = []) {
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const launchers = sandboxDirs
    .filter(Boolean)
    .flatMap((d) => [...new Set([d, d.replaceAll("\\", "/")])])
    .map((d) => new RegExp(`${escape(d.replace(/[\\/]+$/, ""))}[\\\\/](?:[^\\\\/'"]+[\\\\/])*git-credential-manager(?:-core)?(?:\\.exe)?(?=['"\\s]|$)`, "i"));
  const helpers = new Set();
  for (const line of String(trace ?? "").split(/\r?\n/)) {
    const command = /\btrace: (?:run_command|exec|built-in): (.*)$/.exec(line)?.[1]?.trim();
    if (!command || /\bfake-git\.mjs\b/.test(command) || launchers.some((re) => re.test(command))) continue;
    if (/\s(?:get|store|erase)'?$/.test(command) || /\bgit[ -]credential-/.test(command)) helpers.add(command);
  }
  return [...helpers];
}

// ---- The credential helper ----

// A Microsoft error line as Credential Manager prints it when the token endpoint refuses (the address is the stand-in's, not Microsoft's).
const BLOCKED =
  "fatal: invalid_grant: AADSTS53003: Access has been blocked by Conditional Access policies. The access policy does not allow token issuance. Trace ID: 0f8e3c2a-1b4d-4e5f-8a9b-0c1d2e3f4a5b Correlation ID: 9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d Timestamp: 2026-12-10 09:41:07Z [https://login.fake-ms.invalid/error?code=53003] (fake, FAKE_MS_FAIL=gcm-blocked)";

/** A line wrapped at 80 columns between words, as Credential Manager 3 (Spectre.Console) writes to a stream that isn't a console. */
export function wrap80(line) {
  const rows = [];
  let row = "";
  for (const word of line.split(" ")) {
    if (row && row.length + 1 + word.length > 80) {
      rows.push(row);
      row = word;
    } else row = row ? `${row} ${word}` : word;
  }
  return [...rows, row].join("\n");
}

function credential(action) {
  const stateDir = process.env.FAKE_MS_STATE || path.dirname(FAKE_GIT);
  const stateFile = path.join(stateDir, "fake-gcm.json");
  const logFile = path.join(stateDir, "fake-gcm.jsonl");
  let input = "";
  try {
    input = fs.readFileSync(0, "utf8");
  } catch {
    /* no input */
  }
  const asked = Object.fromEntries(input.split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
  const state = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8")) : {};
  const save = () => fs.writeFileSync(stateFile, `${JSON.stringify(state)}\n`);
  const record = { action, host: asked.host ?? "", window: false, answer: "" };
  const fail = words(process.env.FAKE_MS_FAIL);
  const answer = (password) => process.stdout.write(`username=${ACCOUNT}\npassword=${password}\n`);
  const fresh = () => {
    state.next = (state.next ?? 0) + 1;
    return `fresh-${state.next}`;
  };
  let exit = 0;
  if (action === "get") {
    if (state.token) {
      record.answer = "stored";
      answer(state.token);
    } else if (state.renewable) {
      record.answer = "renewed";
      answer(fresh());
      save();
    } else {
      record.window = true;
      process.stderr.write("info: opening browser to complete authentication...\n");
      const played = ["gcm-cancel", "gcm-cancel-2.9", "gcm-cancel-code", "gcm-blocked", "gcm-blocked-wrapped", "gcm-browser-refused"].find((w) => fail.has(w));
      record.answer = played ?? "signed-in";
      if (played === "gcm-cancel") {
        process.stderr.write("info: user cancelled the credential request.\n");
        process.stdout.write("quit=1\n");
      } else if (played === "gcm-cancel-2.9") {
        process.stderr.write("fatal: User cancelled dialog.\n");
        exit = 1;
      } else if (played === "gcm-cancel-code") {
        process.stderr.write("fatal: User canceled device code authentication\n");
        exit = 1;
      } else if (played === "gcm-blocked" || played === "gcm-blocked-wrapped") {
        const line = played === "gcm-blocked" ? BLOCKED : BLOCKED.replace("gcm-blocked)", "gcm-blocked-wrapped)");
        process.stderr.write(`${played === "gcm-blocked" ? line : wrap80(line)}\n`);
        exit = 1;
      } else if (played === "gcm-browser-refused") {
        process.stderr.write("fatal: Missing 'code' in response.\n");
        exit = 1;
      } else {
        state.renewable = true;
        answer(fresh());
        save();
      }
    }
  } else if (action === "store") {
    if (asked.password) state.token = asked.password;
    save();
  } else if (action === "erase") {
    record.erased = state.token ?? "";
    delete state.token;
    save();
  }
  appendJson(logFile, record);
  process.exit(exit);
}

// ---- The inspecting proxy's test certificate ----

/** The one name in the test certificate: a .invalid host, which never resolves. No other harness or installer file names it. */
export const PROXY_CERTIFICATE_NAME = "inspecting-proxy.stand-in.invalid";

// DER, by hand: Node.js makes keys and signs, but has no certificate builder, and the harness may not run another tool for it.
const der = (tag, ...parts) => {
  const body = Buffer.concat(parts.map((p) => (Buffer.isBuffer(p) ? p : Buffer.from(p))));
  const n = body.length;
  const size = n < 0x80 ? Buffer.from([n]) : n < 0x100 ? Buffer.from([0x81, n]) : Buffer.from([0x82, n >> 8, n & 0xff]);
  return Buffer.concat([Buffer.from([tag]), size, body]);
};
const oid = (dotted) => {
  const [a, b, ...rest] = dotted.split(".").map(Number);
  const bytes = [40 * a + b];
  for (const v of rest) {
    const chunk = [v & 0x7f];
    for (let x = v >> 7; x > 0; x >>= 7) chunk.unshift((x & 0x7f) | 0x80);
    bytes.push(...chunk);
  }
  return der(0x06, Buffer.from(bytes));
};
const seq = (...parts) => der(0x30, ...parts);
const utcTime = (d) => der(0x17, `${d.toISOString().slice(2, 19).replace(/[-T:]/g, "")}Z`);

/**
 * The test certificate the proxy shows in `cert` mode, made fresh each time: { key, cert } in PEM. One self-signed leaf for
 * PROXY_CERTIFICATE_NAME alone (subject and subject alternative name), basic constraints CA:FALSE (marked critical), for servers
 * only, valid from ten minutes ago for two hours, on a P-256 key that exists only in this process. `serial`: the 16 random bytes its
 * serial number is made from (the self-test names them).
 */
export function testCertificate(now = new Date(), { serial: given = crypto.randomBytes(16) } = {}) {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
  const ecdsaSha256 = seq(oid("1.2.840.10045.4.3.2"));
  const name = seq(der(0x31, seq(oid("2.5.4.3"), der(0x0c, PROXY_CERTIFICATE_NAME))));
  const extension = (id, critical, value) => seq(oid(id), ...(critical ? [der(0x01, Buffer.from([0xff]))] : []), der(0x04, value));
  const extensions = der(
    0xa3,
    seq(
      extension("2.5.29.19", true, seq()), // basic constraints: an empty sequence is CA:FALSE
      extension("2.5.29.15", true, der(0x03, Buffer.from([0x07, 0x80]))), // key usage: digital signature only
      extension("2.5.29.37", false, seq(oid("1.3.6.1.5.5.7.3.1"))), // extended key usage: a server
      extension("2.5.29.17", false, seq(der(0x82, PROXY_CERTIFICATE_NAME))), // subject alternative name: the .invalid name
    ),
  );
  // DER's INTEGER is minimal and signed: a first byte from 40 to 7f is never a leading zero (which OpenSSL refuses as "illegal
  // padding") and never negative.
  const serial = Buffer.from(given);
  serial[0] = (serial[0] & 0x3f) | 0x40;
  const tbs = seq(
    der(0xa0, der(0x02, Buffer.from([2]))),
    der(0x02, serial),
    ecdsaSha256,
    name,
    seq(utcTime(new Date(now.getTime() - 10 * 60 * 1000)), utcTime(new Date(now.getTime() + 2 * 60 * 60 * 1000))),
    name,
    publicKey.export({ type: "spki", format: "der" }),
    extensions,
  );
  const signature = crypto.sign("sha256", tbs, { key: privateKey, dsaEncoding: "der" });
  const cert = seq(tbs, ecdsaSha256, der(0x03, Buffer.concat([Buffer.from([0]), signature])));
  const pem = (label, data) => `-----BEGIN ${label}-----\n${data.toString("base64").match(/.{1,64}/g).join("\n")}\n-----END ${label}-----\n`;
  return { key: privateKey.export({ type: "pkcs8", format: "pem" }), cert: pem("CERTIFICATE", cert) };
}

/**
 * Answers one CONNECT request as an inspecting proxy in `mode` (cert, reset, refuse, sign-in, or none), never connecting anywhere: `socket` is the
 * client's connection, `head` what it already sent past the request, `context` the secure context holding the test certificate.
 */
export function answerConnect(mode, socket, head, context) {
  socket.on("error", () => {});
  if (mode === "sign-in") {
    socket.end("HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Negotiate\r\nProxy-Authenticate: NTLM\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
    return;
  }
  if (mode !== "cert" && mode !== "reset") {
    socket.end("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
    return;
  }
  socket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
  if (mode === "reset") {
    const cut = () => (typeof socket.resetAndDestroy === "function" ? socket.resetAndDestroy() : socket.destroy());
    if (head?.length) cut();
    else socket.once("data", cut);
    return;
  }
  if (head?.length) socket.unshift(head);
  const secure = new tls.TLSSocket(socket, { isServer: true, secureContext: context });
  secure.on("error", () => socket.destroy());
  secure.on("data", () => secure.end("HTTP/1.1 502 Bad Gateway (stand-in proxy)\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"));
}

// ---- The Git host ----

const pkt = (data) => {
  const body = Buffer.isBuffer(data) ? data : Buffer.from(data);
  return Buffer.concat([Buffer.from((body.length + 4).toString(16).padStart(4, "0")), body]);
};
const FLUSH = Buffer.from("0000");
const band = (n, data) => pkt(Buffer.concat([Buffer.from([n]), Buffer.isBuffer(data) ? data : Buffer.from(data)]));

/** The first command of a receive-pack request: its ref and the capabilities the client asked for. */
function firstCommand(body) {
  const size = parseInt(body.subarray(0, 4).toString(), 16);
  if (!size || size < 4) return null;
  const [command, caps = ""] = body.subarray(4, size).toString().replace(/\n$/, "").split("\0");
  const [, , ref] = command.split(" ");
  return { ref, caps: caps.split(" ") };
}

/** A receive-pack answer that turns the upload down with `reason`, as a check on the platform's side does. */
function rejection(body, reason) {
  const first = firstCommand(body);
  const ref = first?.ref ?? "refs/heads/main";
  const report = Buffer.concat([pkt("unpack ok\n"), pkt(`ng ${ref} ${reason}\n`), FLUSH]);
  if (!first?.caps.includes("side-band-64k") && !first?.caps.includes("side-band")) return report;
  return Buffer.concat([band(2, "Checking the upload (fake)...\n"), band(1, report), FLUSH]);
}

function hostMain(harness) {
  const remotes = path.join(harness, "remotes");
  const wordsFile = path.join(harness, "fake-git-host.txt");
  const logFile = path.join(harness, "fake-git-host.jsonl");
  const counted = new Map();
  const once = (run, word) => {
    const key = `${run}:${word}`;
    if (counted.has(key)) return false;
    counted.set(key, true);
    return true;
  };
  const phase = () => {
    const [run = "0", fail = "", proxy = ""] = fs.existsSync(wordsFile) ? fs.readFileSync(wordsFile, "utf8").split(/\r?\n/) : [];
    return { run: run.trim(), fail: words(fail), proxy: proxy.trim() };
  };
  const gitEnv = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot ?? "", HOME: harness, GIT_CONFIG_NOSYSTEM: "1" };
  const git = (args, cwd, input) => spawnSync("git", args, { cwd, input, encoding: "utf8", env: { ...gitEnv, GIT_AUTHOR_NAME: "Fake platform", GIT_AUTHOR_EMAIL: "platform@fake-ms.invalid", GIT_COMMITTER_NAME: "Fake platform", GIT_COMMITTER_EMAIL: "platform@fake-ms.invalid" } });
  // The platform's own line on an accepted upload, from the repository's post-receive hook.
  const hookUp = (repo) => {
    const hook = path.join(repo, "hooks", "post-receive");
    if (fs.existsSync(hook)) return;
    fs.mkdirSync(path.dirname(hook), { recursive: true });
    fs.writeFileSync(hook, '#!/bin/sh\necho "Your upload reached the stand-in Git host (fake)."\n', { mode: 0o755 });
  };
  // A tree holding one file at a path (folders a/b/file), written to the repository: its id.
  const treeWith = (repo, file, text) => {
    const parts = file.split("/");
    let id = git(["hash-object", "-w", "--stdin"], repo, text).stdout.trim();
    let mode = "100644 blob";
    for (const name of parts.reverse()) {
      id = git(["mktree"], repo, `${mode} ${id}\t${name}\n`).stdout.trim();
      mode = "040000 tree";
    }
    return id;
  };
  // A commit on main that this copy doesn't have, from another copy of Mordecai: on top of what the repository holds, or the first.
  const seedBehind = (repo) => {
    const tree = treeWith(repo, "src/lib/versions.ts", 'version: "0.0.0" // another copy (fake)\n');
    const parent = git(["rev-parse", "--verify", "-q", "refs/heads/main"], repo).stdout.trim();
    const commit = git(["commit-tree", tree, ...(parent ? ["-p", parent] : []), "-m", "Changed on the platform's side (fake, FAKE_MS_FAIL=upload-behind)"], repo).stdout.trim();
    git(["update-ref", "refs/heads/main", commit], repo);
  };
  // Microsoft's starting commit for a new app: the one commit an empty repository gets; a repository that holds anything keeps it.
  const seedStarter = (repo) => {
    if (git(["rev-parse", "--verify", "-q", "refs/heads/main"], repo).stdout.trim()) return false;
    const commit = git(["commit-tree", treeWith(repo, "README.md", "# App (fake starting commit)\n"), "-m", "Starting commit (fake, FAKE_MS_FAIL=upload-starter)"], repo).stdout.trim();
    git(["update-ref", "refs/heads/main", commit], repo);
    return true;
  };

  const backend = (req, body, url, user) =>
    new Promise((resolve) => {
      const child = spawn("git", ["http-backend"], {
        env: {
          ...gitEnv,
          GIT_PROJECT_ROOT: remotes,
          GIT_HTTP_EXPORT_ALL: "1",
          PATH_INFO: decodeURIComponent(url.pathname),
          QUERY_STRING: url.search.replace(/^\?/, ""),
          REQUEST_METHOD: req.method,
          CONTENT_TYPE: req.headers["content-type"] ?? "",
          CONTENT_LENGTH: String(body.length),
          REMOTE_USER: user,
          REMOTE_ADDR: "127.0.0.1",
          GIT_PROTOCOL: req.headers["git-protocol"] ?? "",
          HTTP_CONTENT_ENCODING: req.headers["content-encoding"] ?? "",
        },
      });
      const out = [];
      child.stdout.on("data", (d) => out.push(d));
      child.stderr.on("data", () => {});
      child.on("error", () => resolve({ status: 500, headers: {}, body: Buffer.from("git http-backend didn't start\n") }));
      child.on("close", () => {
        const all = Buffer.concat(out);
        let cut = all.indexOf("\r\n\r\n");
        let skip = 4;
        if (cut < 0) {
          cut = all.indexOf("\n\n");
          skip = 2;
        }
        const head = cut < 0 ? "" : all.subarray(0, cut).toString();
        const headers = {};
        let status = 200;
        for (const line of head.split(/\r?\n/)) {
          const at = line.indexOf(":");
          if (at < 0) continue;
          const name = line.slice(0, at).trim();
          const value = line.slice(at + 1).trim();
          if (/^status$/i.test(name)) status = parseInt(value, 10) || 200;
          else headers[name] = value;
        }
        resolve({ status, headers, body: cut < 0 ? all : all.subarray(cut + skip) });
      });
      child.stdin.on("error", () => {});
      child.stdin.end(body);
    });

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", async () => {
      const body = Buffer.concat(chunks);
      const url = new URL(req.url, "http://127.0.0.1");
      const { run, fail } = phase();
      const repoName = /^\/([^/]+\.git)\//.exec(url.pathname)?.[1] ?? "";
      const repo = path.join(remotes, repoName);
      const service = url.searchParams.get("service") ?? (url.pathname.endsWith("/git-receive-pack") ? "git-receive-pack" : url.pathname.endsWith("/git-upload-pack") ? "git-upload-pack" : "");
      const record = { run, method: req.method, path: url.pathname, service, auth: "none", status: 0, outcome: "" };
      const send = (status, headers = {}, data = "") => {
        record.status = status;
        appendJson(logFile, record);
        res.writeHead(status, { "Cache-Control": "no-cache", ...(fail.has("upload-drop") ? { Connection: "close" } : {}), ...headers });
        res.end(data);
      };
      const signIn = { "WWW-Authenticate": 'Basic realm="Stand-in platform Git host (fake)"' };
      const auth = req.headers.authorization ?? "";
      if (!auth.startsWith("Basic ")) return send(401, signIn, "Sign in first (fake).\n");
      const decoded = Buffer.from(auth.slice(6), "base64").toString();
      const user = decoded.slice(0, decoded.indexOf(":"));
      const password = decoded.slice(decoded.indexOf(":") + 1);
      record.auth = password.startsWith("fresh-") ? "fresh" : "expired";
      record.password = password;
      if (record.auth !== "fresh") return send(401, signIn, "That sign-in has expired (fake).\n");
      if (fail.has("upload-401") || (fail.has("upload-401-once") && once(run, "upload-401-once"))) {
        record.outcome = fail.has("upload-401") ? "upload-401" : "upload-401-once";
        return send(401, signIn, "Refused (fake).\n");
      }
      if (fail.has("upload-403")) {
        record.outcome = "upload-403";
        return send(403, {}, "Forbidden (fake).\n");
      }
      if (!repoName || !fs.existsSync(repo)) return send(404, {}, "No such repository (fake).\n");
      if (fail.has("upload-behind") && once(run, `upload-behind:${repoName}`)) {
        seedBehind(repo);
        record.seeded = true;
      }
      if (fail.has("upload-starter") && once(run, `upload-starter:${repoName}`) && seedStarter(repo)) record.seeded = "starter";
      const upload = req.method === "POST" && service === "git-receive-pack" && !(body.length === 4 && body.toString() === "0000");
      if (upload) {
        if (fail.has("upload-drop")) {
          record.outcome = "upload-drop";
          record.status = "dropped";
          appendJson(logFile, record);
          req.socket.destroy();
          return undefined;
        }
        const timeout = fail.has("upload-check-timeout-once") && once(run, "upload-check-timeout-once");
        if (fail.has("upload-check") || timeout) {
          record.outcome = timeout ? "upload-check-timeout-once" : "upload-check";
          const reason = timeout ? "A check on the platform's side timed out (fake, FAKE_MS_FAIL=upload-check-timeout-once)" : "The app package was refused by a check (fake, FAKE_MS_FAIL=upload-check)";
          return send(200, { "Content-Type": "application/x-git-receive-pack-result" }, rejection(body, reason));
        }
        hookUp(repo);
        record.outcome = "accepted";
      }
      const answer = await backend(req, body, url, user || "harness");
      return send(answer.status, answer.headers, answer.body);
    });
  });
  // The inspecting proxy: every CONNECT is answered here and logged; nothing connects onward.
  const context = tls.createSecureContext(testCertificate());
  server.on("connect", (req, socket, head) => {
    const { run, proxy } = phase();
    appendJson(logFile, { run, method: "CONNECT", path: req.url ?? "", service: "", auth: "none", status: proxy === "cert" || proxy === "reset" ? 200 : proxy === "sign-in" ? 407 : 403, outcome: proxy || "refused" });
    answerConnect(proxy, socket, head, context);
  });
  server.listen(0, "127.0.0.1", () => {
    const { port } = server.address();
    const urlFile = path.join(harness, "fake-git-host.url");
    fs.writeFileSync(`${urlFile}.tmp`, `http://127.0.0.1:${port}\n`);
    fs.renameSync(`${urlFile}.tmp`, urlFile);
  });
}

// What Git 2.20 prints for an option of `git init` it doesn't know, on its error stream (exit 129).
const OLD_INIT_USAGE = [
  "usage: git init [-q | --quiet] [--bare] [--template=<template-directory>] [--shared[=<permissions>]] [<directory>]",
  "",
  "    --template <template-directory>",
  "                          directory from which templates will be used",
  "    --bare                create a bare repository",
  "    --shared[=<permissions>]",
  "                          specify that the git repository is to be shared amongst several users",
  "    -q, --quiet           be quiet",
  "    --separate-git-dir <gitdir>",
  "                          separate git dir from working tree",
  "",
].join("\n");

// Apple's words for a Git that won't run, as the hunt records them (spec #361). Apple prints them on the standard error stream.
export const APPLE_NO_TOOLS = "xcode-select: note: no developer tools were found, requesting install. Choose an option in the dialog to download the command line developer tools. (stand-in)";
export const APPLE_LICENCE = "You have not agreed to the Xcode license agreements. Please run 'sudo xcodebuild -license' from within a Terminal window to review and agree to the Xcode license agreements. (stand-in)";
export const APPLE_LICENCE_ADMIN = "Agreeing to the Xcode/iOS license requires admin privileges, please run sudo xcodebuild -license and then retry this command.";
export const appleLicenceHome = (home) => `You have not agreed to the Xcode license agreements. They are in ${home}/Applications/Xcode.app/Contents/Resources/English.lproj/License.rtf (stand-in)`;
/** A mode that answers `git --version` with Apple's words and an exit code; every other call goes to the real Git. */
const versionRefusal = (exit, text) => (command, rest, platform, env) => (command === "--version" ? { exit, stdout: "", stderr: `${typeof text === "function" ? text(env.HOME ?? "/Users/stand-in") : text}\n` } : null);

/** The stand-in Git's modes (path-git): each answers some calls and leaves the rest to the real Git. */
export const PATH_GIT_MODES = {
  // The runner's own Git for every call: a phase with no Node.js on PATH keeps its Git through this wrapper, never the folder it sits in.
  runner: () => null,
  "no-tools": versionRefusal(1, APPLE_NO_TOOLS),
  licence: versionRefusal(69, APPLE_LICENCE),
  "licence-admin": versionRefusal(69, APPLE_LICENCE_ADMIN),
  "licence-home": versionRefusal(69, appleLicenceHome),
  old: (command, rest, platform) => {
    if (command === "--version") return { exit: 0, stdout: `git version 2.20.1${platform === "win32" ? ".windows.1" : ""}\n`, stderr: "" };
    const branch = rest.find((a) => a === "-b" || a === "--initial-branch" || a.startsWith("--initial-branch=") || /^-[a-z]*b/.test(a));
    if (command === "init" && branch) {
      const name = branch.startsWith("--") ? branch.slice(2).split("=")[0] : "b";
      return { exit: 129, stdout: "", stderr: `error: unknown ${name.length > 1 ? "option" : "switch"} \`${name}'\n${OLD_INIT_USAGE}` };
    }
    return null;
  },
};

/**
 * The stand-in Git's answer to one call in a mode: { exit, stdout, stderr }, or null for a call the real Git runs. The command is the
 * first argument after Git's own options (-C <folder>, -c <name=value>, --git-dir=...); --version counts as one.
 */
export function pathGitAnswer(mode, args, platform = process.platform, env = process.env) {
  const answer = PATH_GIT_MODES[mode];
  if (!answer) throw new Error(`fake-git.mjs path-git: no mode '${mode}' (${Object.keys(PATH_GIT_MODES).join(", ")})`);
  let i = 0;
  while (i < args.length && args[i].startsWith("-") && args[i] !== "--version") i += ["-C", "-c"].includes(args[i]) ? 2 : 1;
  return answer(args[i] ?? "", args.slice(i + 1), platform, env);
}

function pathGit([mode, realGit, ...args]) {
  const answer = pathGitAnswer(mode, args);
  if (answer) {
    // Written synchronously: process.stdout on a pipe is asynchronous on a Mac, and process.exit right after it can lose the text.
    if (answer.stdout) fs.writeSync(1, answer.stdout);
    if (answer.stderr) fs.writeSync(2, answer.stderr);
    process.exit(answer.exit);
  }
  const run = spawnSync(realGit, args, { stdio: "inherit" });
  if (run.error) {
    process.stderr.write(`fake-git.mjs path-git: the real Git (${realGit}) didn't start: ${run.error.message}\n`);
    process.exit(2);
  }
  process.exit(run.status ?? 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === FAKE_GIT) {
  const [command, arg] = process.argv.slice(2);
  if (command === "path-git" && process.argv.length >= 5) pathGit(process.argv.slice(3));
  else if (command === "credential") credential(arg);
  else if (command === "host" && arg) hostMain(path.resolve(arg));
  else if (command === "pushes" && arg) {
    // Each traced push's route (pushRoute), one a line: pushes <GIT_TRACE2_EVENT file> <held address> <stand-in address>.
    const trace = fs.existsSync(arg) ? fs.readFileSync(arg, "utf8") : "";
    for (const push of tracedPushes(trace)) console.log(pushRoute(push, { held: process.argv[4] ?? "", standIn: process.argv[5] ?? "" }));
  } else if (command === "hide-credentials" && arg) hideTraceCredentials(arg);
  else if (command === "other-helpers" && arg) {
    const found = otherHelpers(fs.existsSync(arg) ? fs.readFileSync(arg, "utf8") : "", process.argv.slice(4));
    for (const h of found) console.log(h);
    process.exit(found.length ? 1 : 0);
  } else {
    console.log("Usage: node fake-git.mjs host <harness folder> | credential <get|store|erase> | other-helpers <GIT_TRACE file> [<sandbox folder> ...] | pushes <GIT_TRACE2_EVENT file> <held address> <stand-in address> | hide-credentials <GIT_TRACE2_EVENT file> | path-git <mode> <real git> [<argument> ...]");
    process.exit(2);
  }
}
