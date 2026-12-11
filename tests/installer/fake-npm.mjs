// npm for the installer harness. The harness puts an npm.cmd and npm.ps1 that run this ahead of Node.js on the installer's
// PATH in every run. Without -RealBuild it fakes the app's own "npm install" and "npm run build" (a few seconds instead of
// minutes); with it (the shim passes --real-build) it fakes nothing. Everything else, such as installing Microsoft's setup
// tool with --prefix, goes to the real npm next to this Node.js, with one refusal in both modes: the setup tool from the
// public registry. The installers reach the tool only through the release's lock (npm ci, which the harness points at the
// fake ms); an installer that asks npm for the tool by name has taken the unlocked path and would run Microsoft's real CLI
// in the sandbox, so the call is refused and the run is red.
// The rules are npmAnswer below, which the routing exec Adapter (routing-exec.mjs) answers npm calls with too: one set of
// rules for the harness and the setup Module's tests.
// A network that checks secure connections: FAKE_NPM_FAIL=cert fails every npm install and npm ci (the setup tool's ci from its
// lock and the app's install) with npm 11's certificate failure (SELF_SIGNED_CERT_IN_CHAIN) unless NODE_OPTIONS holds the trust
// option, as Node.js does once it trusts the computer's certificates; cert-always fails them even then (a certificate the
// computer doesn't trust either). Like npm, it writes a debug log for every call it answers itself: <time>-debug-0.log in
// npm_config_logs_dir, else in _logs under npm_config_cache, with the failure's "<n> error" lines (tests/installer/npm-samples.mjs).
// A network that only works through a proxy (#377): offline fails every install and ci (the setup tool's from its lock and the
// app's) the way npm does when it can't connect (ENOTFOUND) until the call runs with HTTPS_PROXY equal to the settings fixture's
// proxy (FAKE_NPM_PROXY, which the harness sets from the phase's MORDECAI_PROXY_SETTINGS) and NO_PROXY holding the loopback entries;
// offline-always fails them either way; offline-source fails them until NO_PROXY holds the made-up company source the fixture leaves
// out of the proxy (proxy-samples.mjs HARNESS_SOURCE_HOST); proxy-407 fails them with npm's E407 (a proxy that asks for a sign-in).
// A call passed to the real npm loses the proxy variables first, so nothing reaches the network.
//   FAKE_NPM_LOG   JSON lines, one per call: { at, argv, cwd, faked, exit, trust, nodeOptions, proxy: { https, http, noProxy,
//                  useEnvProxy, exact }, refused? } (proxy: HTTPS_PROXY, HTTP_PROXY, NO_PROXY and NODE_USE_ENV_PROXY as the call had them;
//                  exact: { upper, lower }, each { https, http, noProxy }: the first three in each letter case as it was, which a Mac
//                  keeps apart. No object holds two keys that differ only in letter case, since the Windows harness reads these
//                  lines with ConvertFrom-Json, which refuses them.)
//   FAKE_NPM_FAIL  comma list: install (a dropped connection, ECONNRESET), tool (the same, on the setup tool's install from its lock
//                  only: npm ci or install with --prefix), build, cert, cert-always, offline, offline-always,
//                  offline-source, proxy-407; and (#331) install:<sample> (the app's install fails with that npm error, a name in
//                  npm-samples.mjs: E401, EBUSY, ESBUILD_UNKNOWN ...), tool:<sample> (the setup tool's npm ci --prefix from its lock;
//                  the by-name install keeps its refusal), each with an optional :once suffix (the first matching call fails, the next
//                  pass: the marker is a file in FAKE_NPM_STATE, a folder the scenario hands the stand-in). The plain words install,
//                  tool and build are whole words, never the start of these: the new words are read apart (SAMPLE_MODE).
//                  The lock words (#386), read apart from those: install-lock (the app's install removes every "resolved" field from the
//                  app folder's package-lock.json, then fails exactly as install does) and rewrite-lock (the same rewrite, then the
//                  install succeeds): a lock an earlier run changed, which setup's lock check must refuse.
//   FAKE_NPM_STATE a folder for :once's markers, one file a mode word
//   FAKE_NPM_PROXY the settings fixture's proxy (http://127.0.0.1:<port>), for offline
//   FAKE_NPM_BUILD  shim: the app's install lays a stub vite package and the launcher npm itself writes for it (npm's own cmd-shim
//                   module, found next to the real npm; nothing is downloaded), and `run build` goes to the real npm, which runs
//                   `vite build` through cmd.exe against that launcher, as it does on a Manager's computer. A plain fake can't see
//                   a failure that lives in the launcher (an & in the app folder's path cuts it); this mode can.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { trustsComputerCertificates } from "../../scripts/install/setup-check.mjs";
import { npmCliPath } from "./mac-harness.mjs";
import { NPM_SAMPLES, npmDebugLogName, npmDebugLogText, npmErrorText } from "./npm-samples.mjs";
import { HARNESS_SOURCE_HOST } from "./proxy-samples.mjs";

// The proxy variables a call had, in any letter case (Windows keeps one per name).
const PROXY_NAMES = ["HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY", "NODE_USE_ENV_PROXY", "ALL_PROXY"];
const envOf = (env, name) => {
  const key = Object.keys(env).find((k) => k.toUpperCase() === name);
  return key ? String(env[key] ?? "") : "";
};
// Each spelling a Mac keeps apart (a retry there sets both, #379); on Windows each reads the one variable of that name. Kept as two
// objects with the same keys, never as HTTPS_PROXY beside https_proxy: PowerShell's ConvertFrom-Json refuses keys that differ only in case.
const exactOf = (env, spell) => ({ https: withoutCredentials(env[spell("HTTPS_PROXY")]), http: withoutCredentials(env[spell("HTTP_PROXY")]), noProxy: String(env[spell("NO_PROXY")] ?? "") });
/** A proxy address with any user name and password written <credentials> (#381): no harness log ever holds one. */
export const withoutCredentials = (value) => String(value ?? "").replace(/^([a-z][a-z0-9+.-]*:\/\/)?[^@/]*@/i, "$1<credentials>@");
/**
 * The proxy variables of a call, as FAKE_NPM_LOG and FAKE_MS_LOG record them (`exact`: each letter case as it is, in `upper` and
 * `lower`; a user name and password in an address written <credentials>).
 */
export const proxyOf = (env) => ({
  https: withoutCredentials(envOf(env, "HTTPS_PROXY")),
  http: withoutCredentials(envOf(env, "HTTP_PROXY")),
  noProxy: envOf(env, "NO_PROXY"),
  useEnvProxy: envOf(env, "NODE_USE_ENV_PROXY"),
  exact: { upper: exactOf(env, (n) => n), lower: exactOf(env, (n) => n.toLowerCase()) },
});
const noProxyHas = (proxy, names) => names.every((name) => proxy.noProxy.split(",").map((e) => e.trim().toLowerCase()).includes(name));
const sameProxy = (a, b) => Boolean(a && b) && a.trim().replace(/\/+$/, "").toLowerCase() === b.trim().replace(/\/+$/, "").toLowerCase();

// What the real build does with code in generated/ that imports a package package.json doesn't depend on (a setup
// tool for another SDK wrote it, or an earlier one that the installers' conversion didn't cover): Rollup can't
// resolve it and vite stops. Files are named from the app folder, as vite names them.
function unresolvedImport(cwd) {
  const manifest = JSON.parse(fs.readFileSync(path.join(cwd, "package.json"), "utf8"));
  const declared = { ...manifest.dependencies, ...manifest.devDependencies };
  const walk = (dir) => fs.readdirSync(path.join(cwd, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  for (const file of fs.existsSync(path.join(cwd, "generated")) ? walk("generated") : []) {
    for (const m of fs.readFileSync(path.join(cwd, file), "utf8").matchAll(/from\s+['"]((@[^/'"]+\/)?[^/'"]+)([^'"]*)['"]/g)) {
      if (!m[1].startsWith(".") && !(m[1] in declared)) return `[vite]: Rollup failed to resolve import "${m[1]}${m[3]}" from "${file}".`;
    }
  }
  return null;
}

// The stub vite package FAKE_NPM_BUILD=shim lays: `vite build` writes dist as the fake build does.
const STUB_VITE = `#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
if (process.argv[2] !== "build") process.exit(0);
fs.mkdirSync(path.join(process.cwd(), "dist"), { recursive: true });
fs.writeFileSync(path.join(process.cwd(), "dist", "index.html"), "<!doctype html><title>fake build (stub vite)</title>\\n");
console.log("vite: built in 0.01s (stub vite, FAKE_NPM_BUILD=shim)");
`;

/**
 * Lays node_modules/vite (a stub package) and node_modules/.bin/vite, vite.cmd and vite.ps1 in `cwd`, the launchers written by the
 * real npm's own cmd-shim module (the one npm links a package's commands with), so they are the ones a real install would leave.
 * Returns null, or what went wrong.
 */
function layStubVite(cwd) {
  const stub = path.join(cwd, "node_modules", "vite");
  fs.mkdirSync(path.join(stub, "bin"), { recursive: true });
  fs.writeFileSync(path.join(stub, "package.json"), JSON.stringify({ name: "vite", version: "0.0.0-stub", bin: { vite: "bin/vite.js" } }));
  fs.writeFileSync(path.join(stub, "bin", "vite.js"), STUB_VITE);
  let cmdShim;
  try {
    cmdShim = createRequire(npmCliPath()).resolve("cmd-shim");
  } catch (error) {
    return `harness: no cmd-shim next to the real npm (${error.message})`;
  }
  const bins = path.join(cwd, "node_modules", ".bin");
  fs.mkdirSync(bins, { recursive: true });
  // cmd-shim is asynchronous and npmAnswer is not: a child process runs it and ends when the files are written.
  const script = "require(process.argv[1])(process.argv[2], process.argv[3]).then(() => {}, (e) => { console.error(e.message); process.exit(1); })";
  const done = spawnSync(process.execPath, ["-e", script, cmdShim, path.join(stub, "bin", "vite.js"), path.join(bins, "vite")], { encoding: "utf8" });
  return done.status === 0 ? null : `harness: cmd-shim failed: ${done.stderr}`;
}

/**
 * install-lock and rewrite-lock (#386): every "resolved" field (a part's download address) out of `cwd`'s package-lock.json, written back
 * the way npm writes a lock (two spaces, a closing new line). null, or what went wrong (no lock to rewrite).
 */
function dropResolved(cwd) {
  const file = path.join(cwd, "package-lock.json");
  let lock;
  try {
    lock = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    return `harness: FAKE_NPM_FAIL's lock words need a package-lock.json to rewrite (${error.message})`;
  }
  for (const part of Object.values(lock.packages ?? {})) delete part.resolved;
  fs.writeFileSync(file, `${JSON.stringify(lock, null, 2)}\n`);
  return null;
}

// The words of FAKE_NPM_FAIL that name a sample (#331): install:<sample> or tool:<sample>, then an optional :once.
const SAMPLE_MODE = /^(install|tool):([A-Za-z0-9_]+)(:once)?$/;

/**
 * The failure a sample word of `fails` asks of this kind of call ("install": the app's install; "tool": the setup tool's install
 * from its lock): { sample } to fail with, { problem } for a word the harness can't carry out (an unknown sample, :once with no state
 * folder), or null for none. A :once word fails the first call it matches and records that in `state`, a folder.
 */
function sampleFailure(fails, kind, state) {
  for (const word of fails) {
    const m = SAMPLE_MODE.exec(word);
    if (!m || m[1] !== kind) continue;
    const sample = NPM_SAMPLES[m[2]];
    if (!sample) return { problem: `harness: FAKE_NPM_FAIL=${word} names no sample in tests/installer/npm-samples.mjs` };
    if (!m[3]) return { sample };
    if (!state) return { problem: `harness: FAKE_NPM_FAIL=${word} needs FAKE_NPM_STATE, a folder for its marker` };
    const marker = path.join(state, `once-${word.replace(/[^A-Za-z0-9]/g, "-")}`);
    if (fs.existsSync(marker)) return null;
    fs.mkdirSync(state, { recursive: true });
    fs.writeFileSync(marker, "failed once (tests/installer/fake-npm.mjs)\n");
    return { sample };
  }
  return null;
}

/**
 * The stand-in npm's answer to one call, made in `cwd`: { exit, stdout, stderr, faked: true, refused? } for a call it fakes or
 * refuses (the app's install or build is done in `cwd`), or null for one the real npm would get. `fails` holds "install",
 * "tool", "build", "cert" and "cert-always" for the calls that fail the way the network or the build does; `trusting`: whether Node.js
 * trusts the computer's certificates (the trust option in NODE_OPTIONS); `realBuild` fakes nothing but the refusal and the
 * certificate and network failures. A failure from npm-samples.mjs carries its `sample`, for the debug log. `build` is FAKE_NPM_BUILD:
 * "shim" lays a stub build tool with a real launcher on install and leaves `run build` to the real npm. `proxy` is the call's proxy
 * variables (proxyOf) and `wantProxy` the settings fixture's proxy, for offline, offline-always, offline-source and proxy-407.
 */
export function npmAnswer(argv, { cwd = process.cwd(), fails = new Set(), realBuild = false, trusting = false, build = "", proxy = proxyOf({}), wantProxy = "", state = "" } = {}) {
  const positional = argv.filter((a) => !a.startsWith("-"));
  const answer = (exit, { stdout = "", stderr = "", refused, sample } = {}) => ({ exit, stdout, stderr, faked: true, ...(refused ? { refused } : {}), ...(sample ? { sample } : {}) });
  const failWith = (sample) => answer(1, { stderr: npmErrorText(sample), sample });

  // npm install --prefix <folder> @microsoft/cmr-cli[@version]: the setup tool, by name, from the registry.
  const toolByName = ["install", "i"].includes(positional[0]) && argv.includes("--prefix") && positional.slice(1).some((spec) => /^@microsoft\/cmr-cli(@|$)/.test(spec));
  if (toolByName) return answer(1, { stderr: "harness: the installer tried to install the setup tool without its lock\n", refused: "setup tool without its lock" });

  // A network that checks secure connections: every install, the setup tool's from its lock too, meets a certificate Node.js
  // doesn't trust.
  const installs = ["install", "i", "ci"].includes(positional[0]);
  if (installs && (fails.has("cert-always") || (fails.has("cert") && !trusting))) return failWith(NPM_SAMPLES.SELF_SIGNED_CERT_IN_CHAIN);
  // A network that only works through a proxy (#377): no connection until the call goes through the fixture's proxy with loopback
  // left out of it (offline), never (offline-always), until the company source is left out (offline-source); or a proxy that asks for
  // a sign-in (proxy-407).
  if (installs && fails.has("proxy-407")) return failWith(NPM_SAMPLES.E407);
  if (installs && fails.has("offline-always")) return failWith(NPM_SAMPLES.ENOTFOUND);
  if (installs && fails.has("offline") && !(sameProxy(proxy.https, wantProxy) && noProxyHas(proxy, ["localhost", "127.0.0.1", "::1"]))) return failWith(NPM_SAMPLES.ENOTFOUND);
  if (installs && fails.has("offline-source") && !noProxyHas(proxy, [HARNESS_SOURCE_HOST])) return failWith(NPM_SAMPLES.ENOTFOUND);

  // FAKE_NPM_FAIL=tool: the setup tool's install from its lock (npm ci --prefix <setup folder>) meets a dropped connection; the
  // app's own install is untouched.
  if (installs && argv.includes("--prefix") && fails.has("tool")) return failWith(NPM_SAMPLES.ECONNRESET);
  // FAKE_NPM_FAIL=tool:<sample> (#331): the same call fails with that npm error instead.
  if (installs && argv.includes("--prefix")) {
    const failure = sampleFailure(fails, "tool", state);
    if (failure?.problem) return answer(1, { stderr: `${failure.problem}\n` });
    if (failure) return failWith(failure.sample);
  }

  const appInstall = !realBuild && ["install", "i", "ci"].includes(positional[0]) && positional.length === 1 && !argv.includes("--prefix");
  if (appInstall) {
    // install-lock and rewrite-lock (#386): the lock rewritten with every download address removed, then a failure or a success.
    if (fails.has("install-lock") || fails.has("rewrite-lock")) {
      const problem = dropResolved(cwd);
      if (problem) return answer(1, { stderr: `${problem}\n` });
      if (fails.has("install-lock")) return failWith(NPM_SAMPLES.ECONNRESET);
    }
    if (fails.has("install")) return failWith(NPM_SAMPLES.ECONNRESET);
    const failure = sampleFailure(fails, "install", state);
    if (failure?.problem) return answer(1, { stderr: `${failure.problem}\n` });
    if (failure) return failWith(failure.sample);
    fs.mkdirSync(path.join(cwd, "node_modules"), { recursive: true });
    fs.writeFileSync(path.join(cwd, "node_modules", ".fake-npm-install"), "Installed by tests/installer/fake-npm.mjs\n");
    if (build === "shim") {
      const problem = layStubVite(cwd);
      if (problem) return answer(1, { stderr: `${problem}\n` });
      return answer(0, { stdout: "added 1 package (fake npm install, FAKE_NPM_BUILD=shim: a stub vite and its launcher)\n" });
    }
    return answer(0, { stdout: "added 0 packages (fake npm install)\n" });
  }

  // The shim mode's build is the real npm's: it runs `vite build` through cmd.exe against the launcher laid above.
  if (!realBuild && build !== "shim" && positional[0] === "run" && positional[1] === "build") {
    if (fails.has("build")) return answer(1, { stderr: "error during build:\n[vite]: Rollup failed to resolve import (fake, FAKE_NPM_FAIL=build)\n" });
    const unresolved = unresolvedImport(cwd);
    if (unresolved) return answer(1, { stderr: `error during build:\n${unresolved} (fake)\n` });
    fs.mkdirSync(path.join(cwd, "dist"), { recursive: true });
    fs.writeFileSync(path.join(cwd, "dist", "index.html"), "<!doctype html><title>fake build</title>\n");
    return answer(0, { stdout: "vite: built in 0.01s (fake npm run build)\n" });
  }
  return null;
}

function main() {
  const realBuild = process.argv[2] === "--real-build";
  const argv = process.argv.slice(realBuild ? 3 : 2);
  const fails = new Set((process.env.FAKE_NPM_FAIL || "").split(",").map((s) => s.trim()).filter(Boolean));
  const nodeOptions = process.env.NODE_OPTIONS ?? "";
  const trust = trustsComputerCertificates(nodeOptions);
  const proxy = proxyOf(process.env);
  const started = new Date();

  function finish(code, faked, refused = false) {
    if (process.env.FAKE_NPM_LOG) {
      fs.appendFileSync(process.env.FAKE_NPM_LOG, `${JSON.stringify({ at: new Date().toISOString(), argv, cwd: process.cwd(), faked, exit: code, trust, nodeOptions, proxy, ...(refused ? { refused } : {}) })}\n`);
    }
    process.exit(code);
  }

  const answered = npmAnswer(argv, { cwd: process.cwd(), fails, realBuild, trusting: trust, build: process.env.FAKE_NPM_BUILD || "", proxy, wantProxy: process.env.FAKE_NPM_PROXY || "", state: process.env.FAKE_NPM_STATE || "" });
  if (answered) {
    writeDebugLog(argv, started, answered.sample ?? null);
    process.stdout.write(answered.stdout);
    process.stderr.write(answered.stderr);
    finish(answered.exit, true, answered.refused);
  }

  // The real npm comes with this Node.js; mac-harness.mjs's npmCliPath finds it (next to node on Windows, one folder up on a Mac
  // or Linux, or wherever the npm command next to node really lives), and the self-test exercises that one lookup on fixtures.
  let realNpm;
  try {
    realNpm = npmCliPath();
  } catch (error) {
    console.error(`harness: ${error.message}`);
    finish(1, false);
  }
  // The real npm never sees a proxy: a run's proxy is a closed port or the stand-in, and nothing may reach the network.
  const realEnv = { ...process.env };
  for (const name of Object.keys(realEnv)) if (PROXY_NAMES.includes(name.toUpperCase())) delete realEnv[name];
  const result = spawnSync(process.execPath, [realNpm, ...argv], { stdio: "inherit", env: realEnv });
  finish(result.status ?? 1, false);
}

/** npm's debug log of a call the stand-in answered, where npm writes it: npm_config_logs_dir, else _logs in npm_config_cache. */
function writeDebugLog(argv, started, sample) {
  const folder = process.env.npm_config_logs_dir || (process.env.npm_config_cache && path.join(process.env.npm_config_cache, "_logs"));
  if (!folder) return;
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, npmDebugLogName(started)), npmDebugLogText(argv, sample));
}

/**
 * Whether Node was started on this file. Node names a module by its real path, but argv[1] keeps the path the caller typed, which
 * can reach the checkout through a junction or a symbolic link (the harness's shim uses its own folder): compare real paths, with
 * the function Node's loader uses. A miss here would let every npm call through the shim end at once with nothing done.
 */
function startedHere() {
  try {
    return Boolean(process.argv[1]) && fs.realpathSync(path.resolve(process.argv[1])) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

if (startedHere()) main();
