// npm for the installer harness. The harness puts an npm.cmd and npm.ps1 that run this ahead of Node.js on the installer's
// PATH in every run. Without -RealBuild it fakes the app's own "npm install" and "npm run build" (a few seconds instead of
// minutes); with it (the shim passes --real-build) it fakes nothing. Everything else, such as installing Microsoft's setup
// tool with --prefix, goes to the real npm next to this Node.js, with one refusal in both modes: the setup tool from the
// public registry. The installers reach the tool only through the release's lock (npm ci, which the harness points at the
// fake ms); an installer that asks npm for the tool by name has taken the unlocked path and would run Microsoft's real CLI
// in the sandbox, so the call is refused and the run is red.
//   FAKE_NPM_LOG   JSON lines, one per call: { at, argv, cwd, faked, exit, refused? }
//   FAKE_NPM_FAIL  comma list: install, build
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const realBuild = process.argv[2] === "--real-build";
const argv = process.argv.slice(realBuild ? 3 : 2);
const fails = new Set((process.env.FAKE_NPM_FAIL || "").split(",").map((s) => s.trim()).filter(Boolean));
const positional = argv.filter((a) => !a.startsWith("-"));

function finish(code, faked, refused = false) {
  if (process.env.FAKE_NPM_LOG) {
    fs.appendFileSync(process.env.FAKE_NPM_LOG, `${JSON.stringify({ at: new Date().toISOString(), argv, cwd: process.cwd(), faked, exit: code, ...(refused ? { refused } : {}) })}\n`);
  }
  process.exit(code);
}

// npm install --prefix <folder> @microsoft/cmr-cli[@version]: the setup tool, by name, from the registry.
const toolByName = ["install", "i"].includes(positional[0]) && argv.includes("--prefix") && positional.slice(1).some((spec) => /^@microsoft\/cmr-cli(@|$)/.test(spec));
if (toolByName) {
  console.error("harness: the installer tried to install the setup tool without its lock");
  finish(1, true, "setup tool without its lock");
}

const appInstall = !realBuild && ["install", "i", "ci"].includes(positional[0]) && positional.length === 1 && !argv.includes("--prefix");
if (appInstall) {
  if (fails.has("install")) {
    console.error("npm error code ECONNRESET\nnpm error network request to https://registry.npmjs.org/ failed (fake, FAKE_NPM_FAIL=install)");
    finish(1, true);
  }
  fs.mkdirSync("node_modules", { recursive: true });
  fs.writeFileSync(path.join("node_modules", ".fake-npm-install"), "Installed by tests/installer/fake-npm.mjs\n");
  console.log("added 0 packages (fake npm install)");
  finish(0, true);
}

// What the real build does with code in generated/ that imports a package package.json doesn't depend on (a setup
// tool for another SDK wrote it, or an earlier one that the installers' conversion didn't cover): Rollup can't
// resolve it and vite stops.
function unresolvedImport() {
  const manifest = JSON.parse(fs.readFileSync("package.json", "utf8"));
  const declared = { ...manifest.dependencies, ...manifest.devDependencies };
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  for (const file of fs.existsSync("generated") ? walk("generated") : []) {
    for (const m of fs.readFileSync(file, "utf8").matchAll(/from\s+['"]((@[^/'"]+\/)?[^/'"]+)([^'"]*)['"]/g)) {
      if (!m[1].startsWith(".") && !(m[1] in declared)) return `[vite]: Rollup failed to resolve import "${m[1]}${m[3]}" from "${file}".`;
    }
  }
  return null;
}

if (!realBuild && positional[0] === "run" && positional[1] === "build") {
  if (fails.has("build")) {
    console.error("error during build:\n[vite]: Rollup failed to resolve import (fake, FAKE_NPM_FAIL=build)");
    finish(1, true);
  }
  const unresolved = unresolvedImport();
  if (unresolved) {
    console.error(`error during build:\n${unresolved} (fake)`);
    finish(1, true);
  }
  fs.mkdirSync("dist", { recursive: true });
  fs.writeFileSync(path.join("dist", "index.html"), "<!doctype html><title>fake build</title>\n");
  console.log("vite: built in 0.01s (fake npm run build)");
  finish(0, true);
}

// The real npm comes with this Node.js: next to node on Windows (node_modules/npm), one folder up on a Mac or Linux
// (lib/node_modules/npm), or wherever the npm command next to node really lives.
const nodeDir = path.dirname(process.execPath);
const npmLink = path.join(nodeDir, "npm");
const realNpm = [path.join(nodeDir, "node_modules", "npm", "bin", "npm-cli.js"), path.join(nodeDir, "..", "lib", "node_modules", "npm", "bin", "npm-cli.js"), fs.existsSync(npmLink) ? fs.realpathSync(npmLink) : ""].find((p) => p && fs.existsSync(p));
if (!realNpm) {
  console.error("harness: no npm next to node (looked in node_modules/npm and ../lib/node_modules/npm)");
  finish(1, false);
}
const result = spawnSync(process.execPath, [realNpm, ...argv], { stdio: "inherit" });
finish(result.status ?? 1, false);
