// node tests/tools/bundle-size.test.mjs
// Pins the bundle size check's measuring (tests/tools/bundle-size.mjs) on throwaway build folders: what it counts
// (the page, JavaScript, style sheets; never fonts or images), the gzip total, and the verdict and its line.
// The check's own production build is exercised by the gate's real run.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { measureBundle, verdictLine, kB } from "./bundle-size.mjs";

let bad = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok || !detail ? "" : `\n     ${detail}`}`); if (!ok) bad++; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-bundle-size-test-"));
// Random bytes barely compress, so a file's size sets the order of its gzip size.
const folder = (name, files) => {
  const dir = path.join(tmp, name);
  for (const [file, bytes] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), typeof bytes === "number" ? crypto.randomBytes(bytes) : bytes);
  }
  return dir;
};
const gz = (dir, file) => zlib.gzipSync(fs.readFileSync(path.join(dir, file)), { level: 9 }).length;

try {
  const app = { "index.html": "<!doctype html><title>x</title>".repeat(20), "assets/index-a.js": 30_000, "assets/index-b.css": 5_000 };
  const dir = folder("app", app);
  const sum = Object.keys(app).reduce((n, f) => n + gz(dir, f), 0);

  const under = measureBundle(dir, 1_000_000);
  check("the total is the sum of each counted file's maximum-level gzip size", under.total === sum, `${under.total} vs ${sum}`);
  check("the page, the JavaScript and the style sheet are counted", under.files.map((f) => f.file).sort().join(",") === "assets/index-a.js,assets/index-b.css,index.html");
  check("under the ceiling: verdict under, headroom is ceiling minus total", under.verdict === "under" && under.headroom === 1_000_000 - sum);
  const ok = verdictLine(under);
  check("a pass names the total and the headroom", ok.includes(kB(sum)) && ok.includes(kB(1_000_000 - sum)) && !/^FAIL/.test(ok), ok);

  const over = measureBundle(dir, 20_000);
  check("over the ceiling: verdict over, excess is total minus ceiling", over.verdict === "over" && over.excess === sum - 20_000);
  const fail = verdictLine(over);
  check("a failure names the total, the excess and the ceiling", /^FAIL/.test(fail) && fail.includes(kB(sum)) && fail.includes(kB(sum - 20_000)) && fail.includes(kB(20_000)), fail);
  const order = ["assets/index-a.js", "assets/index-b.css", "index.html"].map((f) => fail.indexOf(f));
  check("a failure lists the biggest files, biggest first", order.every((i, n) => i > 0 && (n === 0 || i > order[n - 1])), fail);
  check("a failure says how to raise the ceiling", /raise .*only with a reason in the commit/.test(fail), fail);

  const withAssets = folder("with-assets", { ...app, "assets/font-a.woff2": 40_000, "assets/logo.png": 40_000, "assets/model.glb": 9_000, "assets/pic.svg": 2_000 });
  fs.copyFileSync(path.join(dir, "assets/index-a.js"), path.join(withAssets, "assets/index-a.js"));
  fs.copyFileSync(path.join(dir, "assets/index-b.css"), path.join(withAssets, "assets/index-b.css"));
  check("fonts, images and other assets leave the total unchanged", measureBundle(withAssets, 1_000_000).total === sum);

  const noJs = measureBundle(folder("no-js", { "index.html": "<!doctype html>", "assets/index.css": 3_000 }), 1_000_000);
  check("a build with no JavaScript is empty", noJs.verdict === "empty");
  check("an empty build fails", /^FAIL/.test(verdictLine(noJs)) && /no JavaScript/.test(verdictLine(noJs)), verdictLine(noJs));
  check("a missing build folder is empty", measureBundle(path.join(tmp, "never-built"), 1_000_000).verdict === "empty");
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
process.exit(bad ? 1 : 0);
