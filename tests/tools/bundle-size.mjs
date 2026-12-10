// The bundle size check: what a Manager's browser downloads before the first screen, gzip-compressed as a host serves
// it, stays under one ceiling. Counts the page, the JavaScript and the style sheets of a production build; fonts,
// images and other assets are compressed formats loaded as needed and are left out.
// node tests/tools/bundle-size.mjs   builds the app with the project's Vite into BUILD_OUT (default this checkout's
// build folder, tests/tools/default-out.mjs, outside the app folder), prints the verdict, exits 1 when over or empty.
// Self-test: tests/tools/bundle-size.test.mjs (both run in the gate).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { defaultOut } from "./default-out.mjs";

// Bytes, gzip at maximum level, of the page + JavaScript + style sheets. Set 2026-12-10 at the measured total
// (1,733,735 B: index.html 556, the one JS file 1,710,535, the one style sheet 22,644) plus about 10%, rounded up to
// the next 10 kB. Raise it only with a reason in the commit.
export const BUNDLE_CEILING = 1_910_000;

const COUNTED = new Set([".html", ".js", ".mjs", ".css"]);
const JS = new Set([".js", ".mjs"]);

/** "1,733.7 kB" (1 kB = 1000 bytes, as Vite reports). */
export const kB = (bytes) => `${(bytes / 1000).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kB`;

function filesUnder(dir, rel = "") {
  let entries;
  try { entries = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }); } catch { return []; }
  return entries.flatMap((e) => {
    const file = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? filesUnder(dir, file) : [file];
  });
}

/**
 * Measures a build folder: each counted file's gzip size (biggest first), the total and the verdict against the
 * ceiling: "under" (with headroom), "over" (with excess) or "empty" (no JavaScript found).
 */
export function measureBundle(dir, ceiling = BUNDLE_CEILING) {
  const files = filesUnder(dir)
    .filter((f) => COUNTED.has(path.extname(f).toLowerCase()))
    .map((file) => ({ file, bytes: zlib.gzipSync(fs.readFileSync(path.join(dir, file)), { level: zlib.constants.Z_BEST_COMPRESSION }).length }))
    .sort((a, b) => b.bytes - a.bytes || a.file.localeCompare(b.file));
  const total = files.reduce((n, f) => n + f.bytes, 0);
  const base = { dir, files, total, ceiling };
  if (!files.some((f) => JS.has(path.extname(f.file).toLowerCase()))) return { ...base, verdict: "empty" };
  return total > ceiling ? { ...base, verdict: "over", excess: total - ceiling } : { ...base, verdict: "under", headroom: ceiling - total };
}

/** The one line the gate prints for a measurement. */
export function verdictLine(m) {
  if (m.verdict === "empty") return `FAIL bundle size: the build produced no JavaScript in ${m.dir}: nothing to measure, so the build is broken.`;
  if (m.verdict === "under") return `ok   bundle size: ${kB(m.total)} compressed, ${kB(m.headroom)} under the ${kB(m.ceiling)} ceiling`;
  const biggest = m.files.slice(0, 3).map((f) => `${f.file} ${kB(f.bytes)}`).join(", ");
  return `FAIL bundle size: the compressed bundle is ${kB(m.total)}, ${kB(m.excess)} over the ${kB(m.ceiling)} ceiling; biggest: ${biggest}; raise BUNDLE_CEILING in tests/tools/bundle-size.mjs only with a reason in the commit.`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const out = process.env.BUILD_OUT || defaultOut("build");
  // The Vite config is template-owned: the output folder is passed here, outside the app folder (a write inside it
  // reloads the dev server). Vite's own output is shown only when the build fails.
  const vite = spawnSync(process.execPath, [path.join(app, "node_modules/vite/bin/vite.js"), "build", "--outDir", out, "--emptyOutDir", "--logLevel", "error"], { cwd: app, encoding: "utf8" });
  if (vite.status !== 0) {
    process.stderr.write(`${vite.stdout ?? ""}${vite.stderr ?? ""}${vite.error ? `${vite.error.message}\n` : ""}`);
    console.error("FAIL bundle size: the production build failed (above).");
    process.exit(1);
  }
  const m = measureBundle(out);
  console.log(verdictLine(m));
  process.exit(m.verdict === "under" ? 0 : 1);
}
