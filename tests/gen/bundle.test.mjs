// node tests/gen/bundle.test.mjs
// Pins how the suite bundler (tests/gen/bundle.mjs) finds esbuild: through a checkout's own package file, by Node's
// module resolution, wherever the package manager put it (no platform folder, no .bin). It runs the bundler's command
// line on throwaway checkouts: one whose node_modules holds only a stub esbuild package, one with none. The real
// esbuild and the real bundle options are covered by the gate's own run of every suite.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const bundler = path.join(HERE, "bundle.mjs");
let bad = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok || !detail ? "" : `\n     ${detail}`}`); if (!ok) bad++; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-bundle-test-"));

function checkout(name, { esbuild }) {
  const root = path.join(tmp, name);
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ name, private: true }));
  if (esbuild) {
    const pkg = path.join(root, "node_modules", "esbuild");
    fs.mkdirSync(pkg, { recursive: true });
    fs.writeFileSync(path.join(pkg, "package.json"), JSON.stringify({ name: "esbuild", version: "0.0.0-stub", main: "lib/main.js" }));
    fs.mkdirSync(path.join(pkg, "lib"));
    // A stand-in for esbuild's JavaScript interface: one output file per entry, importing the generated connector
    // client as a suite's source does ("../../generated") and the stub's own script and call log as tests/gen/lib/connectors.ts
    // does ("../stub/generated.mjs"), and saying which esbuild wrote it. As esbuild does, it
    // asks the build's plugins to resolve that import first and keeps a path a plugin marks external.
    fs.writeFileSync(path.join(pkg, "lib", "main.js"), `
const path = require("node:path");
const file = (outdir, entry) => path.join(outdir, path.basename(entry).replace(/\\.ts$/, ".mjs"));
async function resolve(o, spec) {
  const hooks = [];
  for (const p of o.plugins ?? []) await p.setup({ initialOptions: o, onResolve: (f, cb) => hooks.push([f.filter, cb]), onLoad() {}, onStart() {}, onEnd() {} });
  for (const [filter, cb] of hooks) if (filter.test(spec)) { const r = await cb({ path: spec, kind: "import-statement" }); if (r?.external) return r.path; }
  return spec;
}
exports.build = async (o) => {
  const spec = await resolve(o, "../../generated"), scriptSpec = await resolve(o, "../stub/generated.mjs");
  const text = 'import { Office365UsersService } from "' + spec + '";\\nimport { connectorScript } from "' + scriptSpec + '";\\n' +
    'const r = await Office365UsersService.MyProfile();\\nconsole.log("stub esbuild; connector says " + r.error.message + "; log " + JSON.stringify(connectorScript.calls()));\\n';
  const outputFiles = o.entryPoints.map((e) => ({ path: file(o.outdir, e), text, contents: Buffer.from(text) }));
  if (o.write === false) return { outputFiles, errors: [], warnings: [] };
  const fs = require("node:fs"); fs.mkdirSync(o.outdir, { recursive: true });
  for (const f of outputFiles) fs.writeFileSync(f.path, f.text);
  return { errors: [], warnings: [] };
};
`);
  }
  return root;
}

const run = (args) => spawnSync(process.execPath, [bundler, ...args], { encoding: "utf8" });

try {
  // esbuild only in the throwaway checkout's node_modules: found through its package file, not this checkout's.
  const root = checkout("with-stub", { esbuild: true });
  const out = path.join(tmp, "out");
  const r = run([`--root=${root}`, out, "microsoft", "start", path.join(HERE, "a-suite.ts")]);
  check("bundler exits 0 with a stub esbuild in the checkout's node_modules", r.status === 0, r.stderr);
  const written = path.join(out, "a-suite.mjs");
  check("the bundled suite is written to the output folder", fs.existsSync(written));
  const ran = fs.existsSync(written) ? spawnSync(process.execPath, [written], { encoding: "utf8" }) : { stdout: "", stderr: "" };
  check("it was built by the checkout's own esbuild (the stub), not another one", /^stub esbuild;/.test(ran.stdout), ran.stdout + ran.stderr);
  check("the suite's own import of the stub is the same file: one call, one log entry", ran.stdout.trim().endsWith('; log [{"connector":"Office365UsersService","operation":"MyProfile","args":[]}]'), ran.stdout + ran.stderr);
  check("it loads the stub connector client in the output folder", /^stub esbuild; connector says stub;/.test(ran.stdout), ran.stdout + ran.stderr);

  // No esbuild in the checkout: one plain line naming the install command, no stack trace.
  const bare = checkout("without-esbuild", { esbuild: false });
  const m = run([`--root=${bare}`, path.join(tmp, "out-bare"), "microsoft", "start", path.join(HERE, "a-suite.ts")]);
  const lines = m.stderr.trim().split("\n").filter(Boolean);
  check("no esbuild: bundler exits non-zero", m.status !== 0 && m.status !== null);
  check("no esbuild: says so in one line", lines.length === 1 && /esbuild is not installed/.test(lines[0]), m.stderr);
  check("no esbuild: the line names the install commands", /bun install --frozen-lockfile/.test(m.stderr) && /npm install/.test(m.stderr), m.stderr);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
process.exit(bad ? 1 : 0);
