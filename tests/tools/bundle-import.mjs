// Bundles tests/tools/import-report.ts for run-import.sh, with esbuild from this checkout's package file
// (tests/tools/esbuild.mjs). Usage: node tests/tools/bundle-import.mjs <outfile.mjs>
import path from "node:path";
import { fileURLToPath } from "node:url";
import { esbuildOrExit, REPO } from "./esbuild.mjs";

const outfile = process.argv[2];
if (!outfile) { console.error("usage: node tests/tools/bundle-import.mjs <outfile.mjs>"); process.exit(2); }
const esbuild = esbuildOrExit();
await esbuild.build({
  entryPoints: [path.join(path.dirname(fileURLToPath(import.meta.url)), "import-report.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile,
  logLevel: "error",
  tsconfig: path.join(REPO, "tsconfig.app.json"),
  alias: { "@": path.join(REPO, "src") },
  banner: { js: "import{createRequire as __cr}from'module';const require=__cr(import.meta.url);" },
}).catch(() => process.exit(1)); // esbuild has printed its errors
