// The one place that decides where a checkout's test output goes when GEN_OUT / E2E_OUT / BUILD_OUT are not set.
// <tmpdir>/mordecai-<kind>-<8 hex of the repo root's absolute path>: two worktrees never share bundled output.
// Kinds: gen (logic suites), e2e (end-to-end output), build (the bundle size check's production build).
// Node: import { defaultOut }. Bash: OUT=$(node tests/tools/default-out.mjs gen)   (prints a forward-slash path)
import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export function defaultOut(kind, root = REPO, tmp = os.tmpdir()) {
  const hash = crypto.createHash("sha256").update(path.resolve(root)).digest("hex").slice(0, 8);
  return path.join(tmp, `mordecai-${kind}-${hash}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(defaultOut(process.argv[2]).replace(/\\/g, "/"));
}
