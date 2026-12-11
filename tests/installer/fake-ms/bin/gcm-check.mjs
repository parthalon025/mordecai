// The pinned setup tool's own Git Credential Manager check (@microsoft/cmr-cli 1.1.0, the check its "app init" runs for a
// platform-managed repository, --repo native, before it writes anything), copied rule for rule for the stand-in tool (ms.mjs).
// It mirrors the tool's code and never imports the installers' check Module (scripts/install/setup-check.mjs): a stand-in that
// shared the code under test couldn't catch its mistakes. mac-selftest.mjs shows every rule on fixtures.
//
// The rules, in the tool's order:
//   - Git's exec-path, from one run of `git --exec-path` (none when that fails or prints nothing).
//   - Try `git-credential-manager`; only when it fails, `git-credential-manager-core`. Each is run by name with --version; when that
//     is "not found" (ENOENT), it is tried in the exec-path and, on Windows, in the bin folder two folders above it, each with and
//     without .exe; the first try that starts, or fails other than "not found", is the answer, else the by-name failure.
//   - Both names fail: all "not found" is the not-found sentence; else the first failure that isn't "not found" picks the sentence
//     (EACCES not permitted, EBADARCH or errno 86 another chip, anything else, a non-zero exit too, could not be started).
//   - A name starts: every credential.helper entry (`git config --get-all`, the run's environment, so per-process settings count) is
//     read; set up when one, trimmed, names the program by file name (after the start or a slash; optional .exe; then a quote, a
//     space or the end) or is exactly manager or manager-core. A failing `git config` is not set up.
import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";
import process from "node:process";

/** The tool's five sentences, as it prints them. */
export const GCM_SENTENCES = {
  missing:
    "Git Credential Manager is required for the native app flow but was not found. Install Git Credential Manager, then run `git-credential-manager configure` and retry.",
  notConfigured: "Git Credential Manager is installed but not configured as a Git credential helper. Run `git-credential-manager configure` and retry.",
  notPermitted: "Git Credential Manager is installed but is not permitted to run. Check its executable permissions and your endpoint security policy, then retry.",
  badArch: "Git Credential Manager is installed but is incompatible with this Mac. Install a build for this Mac's architecture, then retry.",
  noStart: "Git Credential Manager was found but could not be started. Check its installation and your endpoint security policy, then retry.",
};

/** One program start with --version, its output ignored, as the tool makes it: { success } or { success: false, error }. */
function startVersion(file) {
  try {
    execFileSync(file, ["--version"], { stdio: ["ignore", "ignore", "ignore"] });
    return { success: true };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error : new Error(String(error)) };
  }
}

/** One Git run, its standard output read: { success, stdout }. */
function runGit(args) {
  const r = spawnSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  return { success: !r.error && r.status === 0, stdout: r.stdout ?? "" };
}

const notFound = (error) => error?.code === "ENOENT";

function startSentence(error) {
  if (error.code === "EACCES") return GCM_SENTENCES.notPermitted;
  if (error.code === "EBADARCH" || error.errno === 86 || error.errno === -86) return GCM_SENTENCES.badArch;
  return GCM_SENTENCES.noStart;
}

const HELPER = /(?:^|[\\/])git-credential-manager(?:-core)?(?:\.exe)?(?:["']|\s|$)/i;
const BARE_HELPER = /^(?:manager|manager-core)$/i;

/**
 * The tool's check: null when it passes, else the sentence the tool refuses with. `start` and `git` are the program runner and the
 * Git runner (injected on fixtures); `platform` picks the Windows bin-folder lookup.
 */
export function gcmCheck({ platform = process.platform, start = startVersion, git = runGit } = {}) {
  const paths = platform === "win32" ? path.win32 : path.posix;
  const execPathRun = git(["--exec-path"]);
  const execPath = execPathRun.success && execPathRun.stdout.trim() ? execPathRun.stdout.trim() : undefined;
  const lookup = (name) => {
    const byName = start(name);
    if (byName.success || !notFound(byName.error) || !execPath) return byName;
    const up = paths.dirname(paths.dirname(execPath));
    const candidates =
      platform === "win32"
        ? [paths.join(execPath, `${name}.exe`), paths.join(execPath, name), paths.join(up, "bin", `${name}.exe`), paths.join(up, "bin", name)]
        : [paths.join(execPath, name)];
    for (const file of candidates) {
      const r = start(file);
      if (r.success || !notFound(r.error)) return r;
    }
    return byName;
  };
  const first = lookup("git-credential-manager");
  const found = first.success ? first : lookup("git-credential-manager-core");
  if (!found.success) {
    if (!first.success && notFound(first.error) && notFound(found.error)) return GCM_SENTENCES.missing;
    const cause = [first, found].filter((r) => !r.success).map((r) => r.error).find((e) => e.code !== "ENOENT");
    return cause ? startSentence(cause) : GCM_SENTENCES.missing;
  }
  const helpers = git(["config", "--get-all", "credential.helper"]);
  const setUp = helpers.success && helpers.stdout.split(/\r?\n/).some((line) => HELPER.test(line.trim()) || BARE_HELPER.test(line.trim()));
  return setUp ? null : GCM_SENTENCES.notConfigured;
}
