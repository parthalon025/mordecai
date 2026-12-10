// npm for the installer harness. The harness puts an npm.cmd and npm.ps1 that run this ahead of Node.js on the installer's
// PATH in every run. Without -RealBuild it fakes the app's own "npm install" and "npm run build" (a few seconds instead of
// minutes); with it (the shim passes --real-build) it fakes nothing. Everything else, such as installing Microsoft's setup
// tool with --prefix, goes to the real npm next to this Node.js, with one refusal in both modes: the setup tool from the
// public registry. The installers reach the tool only through the release's lock (npm ci, which the harness points at the
// fake ms); an installer that asks npm for the tool by name has taken the unlocked path and would run Microsoft's real CLI
// in the sandbox, so the call is refused and the run is red.
// The rules are npmAnswer below, which the routing exec Adapter (routing-exec.mjs) answers npm calls with too: one set of
// rules for the harness and the setup Module's tests.
//   FAKE_NPM_LOG   JSON lines, one per call: { at, argv, cwd, faked, exit, refused? }
//   FAKE_NPM_FAIL  comma list: install, build
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { npmCliPath } from "./mac-harness.mjs";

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

/**
 * The stand-in npm's answer to one call, made in `cwd`: { exit, stdout, stderr, faked: true, refused? } for a call it fakes or
 * refuses (the app's install or build is done in `cwd`), or null for one the real npm would get. `fails` holds "install" and
 * "build" for the calls that fail the way the network or the build does; `realBuild` fakes nothing but the refusal.
 */
export function npmAnswer(argv, { cwd = process.cwd(), fails = new Set(), realBuild = false } = {}) {
  const positional = argv.filter((a) => !a.startsWith("-"));
  const answer = (exit, { stdout = "", stderr = "", refused } = {}) => ({ exit, stdout, stderr, faked: true, ...(refused ? { refused } : {}) });

  // npm install --prefix <folder> @microsoft/cmr-cli[@version]: the setup tool, by name, from the registry.
  const toolByName = ["install", "i"].includes(positional[0]) && argv.includes("--prefix") && positional.slice(1).some((spec) => /^@microsoft\/cmr-cli(@|$)/.test(spec));
  if (toolByName) return answer(1, { stderr: "harness: the installer tried to install the setup tool without its lock\n", refused: "setup tool without its lock" });

  const appInstall = !realBuild && ["install", "i", "ci"].includes(positional[0]) && positional.length === 1 && !argv.includes("--prefix");
  if (appInstall) {
    if (fails.has("install")) return answer(1, { stderr: "npm error code ECONNRESET\nnpm error network request to https://registry.npmjs.org/ failed (fake, FAKE_NPM_FAIL=install)\n" });
    fs.mkdirSync(path.join(cwd, "node_modules"), { recursive: true });
    fs.writeFileSync(path.join(cwd, "node_modules", ".fake-npm-install"), "Installed by tests/installer/fake-npm.mjs\n");
    return answer(0, { stdout: "added 0 packages (fake npm install)\n" });
  }

  if (!realBuild && positional[0] === "run" && positional[1] === "build") {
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

  function finish(code, faked, refused = false) {
    if (process.env.FAKE_NPM_LOG) {
      fs.appendFileSync(process.env.FAKE_NPM_LOG, `${JSON.stringify({ at: new Date().toISOString(), argv, cwd: process.cwd(), faked, exit: code, ...(refused ? { refused } : {}) })}\n`);
    }
    process.exit(code);
  }

  const answered = npmAnswer(argv, { cwd: process.cwd(), fails, realBuild });
  if (answered) {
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
  const result = spawnSync(process.execPath, [realNpm, ...argv], { stdio: "inherit" });
  finish(result.status ?? 1, false);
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
