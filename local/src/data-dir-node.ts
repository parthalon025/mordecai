// The real Adapter of data-dir.ts's ports: the operating system's own folder, the disk and, on Windows, whoami and
// icacls started by their full System32 path, never by bare name (a bare `whoami` from a Git Bash environment ran GNU
// coreutils' whoami, not Windows'; docs/specs/local-route.md section 8). A logic suite uses a fake instead; the real
// permission cycle is tests/tools/local-acl.test.mjs.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DataDirPorts, FolderStat } from "./data-dir.ts";

const TOOL_TIMEOUT_MS = 15_000;

/** A Windows tool's full path: `<SystemRoot>\System32\<name>.exe`. */
export function windowsToolPath(env: Record<string, string | undefined>, tool: "whoami" | "icacls"): string {
  return path.win32.join(env.SystemRoot ?? env.windir ?? "C:\\Windows", "System32", `${tool}.exe`);
}

/** The ports over this computer. `env` is process.env; a test passes its own with another LOCALAPPDATA (the release entry never does). */
export function nodeDataDirPorts(opts: { env: Record<string, string | undefined> }): DataDirPorts {
  return {
    platform: process.platform,
    env: opts.env,
    home: os.homedir(),
    uid: typeof process.getuid === "function" ? process.getuid() : null,
    runTool: (tool, args, cwd) =>
      new Promise((resolve, reject) => {
        execFile(windowsToolPath(opts.env, tool), args, { cwd, windowsHide: true, timeout: TOOL_TIMEOUT_MS, encoding: "buffer" }, (error, stdout) => {
          // A tool that ran and failed has an exit code; one that could not start has none.
          if (error && typeof error.code !== "number") return reject(error);
          resolve({ code: typeof error?.code === "number" ? error.code : 0, stdout });
        });
      }),
    fs: {
      lstat(p): FolderStat | null {
        try {
          const st = fs.lstatSync(p);
          return { isDirectory: st.isDirectory(), isSymbolicLink: st.isSymbolicLink(), uid: st.uid, mode: st.mode };
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
          throw e;
        }
      },
      mkdir: (p, mode) => void fs.mkdirSync(p, { recursive: true, mode }),
      chmod: (p, mode) => fs.chmodSync(p, mode),
      readFile: (p) => fs.readFileSync(p),
      rm: (p) => fs.rmSync(p, { force: true }),
    },
  };
}
