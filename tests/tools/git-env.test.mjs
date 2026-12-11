// node tests/tools/git-env.test.mjs
// A gate run from the Git hook has GIT_DIR and GIT_INDEX_FILE set, and Git inherits them. A test that makes its own
// scratch repository and passes its environment on then runs `git init`, `commit` and `checkout` on the real
// repository instead (issue #400). This check runs every gate test that makes a repository with GIT_DIR and
// GIT_INDEX_FILE pointing at a decoy repository, and fails if the decoy changes or the test fails. A gate test that
// starts to make a repository is picked up by itself: it is found by reading scripts/verify.sh and the tests it names.
import { execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
let bad = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) bad++; };

const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
const git = (dir, ...args) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { env: cleanEnv(), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

// The gate's node tests that make a repository: they name Git as a program and pass `init` with `-q` or a branch option, as `git init -q -b main` does.
const verify = fs.readFileSync(path.join(ROOT, "scripts", "verify.sh"), "utf8");
const gateTests = [...verify.matchAll(/^node (tests\/\S+\.mjs)/gm)].map((m) => m[1]).filter((f) => !f.endsWith("git-env.test.mjs"));
const makers = gateTests.filter((f) => { const text = fs.readFileSync(path.join(ROOT, f), "utf8"); return /["']git["']/.test(text) && /["']init["']\s*,\s*["'](-q|--quiet|-b|--initial-branch)/.test(text); });
check("the gate tests that make a repository are found", makers.length >= 3 && makers.includes("tests/e2e/connector-counts.test.mjs") && makers.includes("tests/tools/exec.test.mjs"));

// Everything in the decoy's Git folder, by name and bytes.
const fingerprint = (gitDir) => {
  const hash = crypto.createHash("sha256");
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else { hash.update(path.relative(gitDir, full)); hash.update(fs.readFileSync(full)); }
    }
  };
  walk(gitDir);
  return hash.digest("hex");
};

const scratch = fs.mkdtempSync(path.join(process.env.TEMP ?? os.tmpdir(), "git-env-"));
try {
  const decoy = path.join(scratch, "decoy");
  fs.mkdirSync(decoy);
  git(decoy, "init", "-q", "-b", "main");
  fs.writeFileSync(path.join(decoy, "keep"), "keep");
  git(decoy, "add", "keep");
  git(decoy, "commit", "-q", "-m", "keep");
  const gitDir = path.join(decoy, ".git");
  const before = fingerprint(gitDir);
  for (const test of makers) {
    const run = spawnSync(process.execPath, [path.join(ROOT, test)], { cwd: ROOT, encoding: "utf8", env: { ...process.env, GIT_DIR: gitDir, GIT_INDEX_FILE: path.join(gitDir, "index") }, maxBuffer: 1 << 26 });
    check(`${test}: passes with GIT_DIR and GIT_INDEX_FILE set`, run.status === 0);
    check(`${test}: leaves the repository GIT_DIR names as it was`, fingerprint(gitDir) === before);
  }
  check("the decoy still has its one commit on main and is not bare", git(decoy, "rev-list", "--count", "HEAD") === "1" && git(decoy, "branch", "--show-current") === "main" && git(decoy, "config", "core.bare") === "false");
} finally { fs.rmSync(scratch, { recursive: true, force: true }); }
process.exit(bad ? 1 : 0);
