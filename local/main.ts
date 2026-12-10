// The release entry: Mordecai On this computer, started from its staged folder (docs/specs/local-route.md, section 2).
// All the logic is local/src/release.ts; this file only picks the real folder, settings file, log, sign-in and Graph
// Adapters for it. Nothing here comes from tests/, and there is no setting for where the data folder is.
// Until real sign-in arrives the token port is the signed-out one: every app call answers "sign-in required".
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { RECORD_FILE } from "./src/control.ts";
import { prepareDataDir } from "./src/data-dir.ts";
import { nodeDataDirPorts } from "./src/data-dir-node.ts";
import { createGraph } from "./src/graph.ts";
import { createFileLog } from "./src/log.ts";
import { runRelease } from "./src/release.ts";
import { createSignedOutTokens } from "./src/tokens.ts";

await runRelease({
  env: process.env,
  prepareDataDir: () => prepareDataDir(nodeDataDirPorts({ env: process.env })),
  readSettings: (dir) => {
    try {
      return fs.readFileSync(path.join(dir, "config.json"), "utf8");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw e;
    }
  },
  openLog: (dir) => createFileLog({ file: path.join(dir, "program.log"), now: Date.now }),
  createTokens: (config) => createSignedOutTokens({ configured: config.clientId !== undefined }),
  createGraph: ({ cloud, tokens }) => createGraph({ cloud, tokens, fetch: globalThis.fetch, sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) }),
  distDir: path.join(import.meta.dirname, "dist"),
  pagesDir: path.join(import.meta.dirname, "pages"),
  now: Date.now,
  randomBytes: (n) => new Uint8Array(crypto.randomBytes(n)),
  pid: process.pid,
  writeRecord: async (dir, text) => {
    const file = path.join(dir, RECORD_FILE);
    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, text, { mode: 0o600 });
    fs.renameSync(temp, file);
  },
  say: (text) => void process.stderr.write(`${text}\n`),
  exit: (code) => process.exit(code),
});
