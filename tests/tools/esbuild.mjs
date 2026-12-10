// The one way the test tools find esbuild: from a checkout's own package file, by Node's module resolution, so it is
// found wherever the package manager put it (npm, bun, a worktree's symlink or junction) on any operating system and
// CPU, and esbuild then finds its own platform binary. Never a global install or another checkout's.
// Used by the suite bundler (tests/gen/bundle.mjs) and the report import tool (tests/tools/run-import.sh).
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export class EsbuildMissing extends Error {}

/** esbuild's JavaScript interface, as installed in `root`'s node_modules. Throws EsbuildMissing with the one plain line to show. */
export function loadEsbuild(root = REPO) {
  const require = createRequire(path.join(path.resolve(root), "package.json"));
  try {
    require.resolve("esbuild");
  } catch {
    throw new EsbuildMissing(
      `esbuild is not installed in this checkout's node_modules (${path.resolve(root)}): run \`bun install --frozen-lockfile\` or \`npm install\` there.`,
    );
  }
  return require("esbuild");
}

/** For a command line: esbuild, or the plain line on stderr and exit 1. */
export function esbuildOrExit(root = REPO) {
  try {
    return loadEsbuild(root);
  } catch (e) {
    if (!(e instanceof EsbuildMissing)) throw e;
    console.error(e.message);
    process.exit(1);
  }
}
