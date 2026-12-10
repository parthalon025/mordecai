// The test entry: the real program (startProgram, the real Graph Adapter) over the fake Graph and fake tokens.
// Refuses to run (exit 2) unless MORDECAI_LOCAL_TEST=1, so it can never stand in for the release entry
// (docs/specs/local-route.md, threat 10). Run as a script it starts on a free port with a temp data folder, writes
// every fake Graph request to <dir>/graph-log.jsonl and, with the release entry's own writer, the running program's
// record to <dir>/program.json; prints one JSON line {port, launchUrl, dir} and serves until its stdin closes, it is
// stopped, or a proven control stop ends it. smoke.ts and the logic suites call startTestServer in process.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readConfig, type Config } from "../../local/src/config.ts";
import { CONTROL_KEY_BYTES, recordText } from "../../local/src/control.ts";
import { writeRecordFile } from "../../local/src/data-dir-node.ts";
import { createGraph } from "../../local/src/graph.ts";
import { createFileLog } from "../../local/src/log.ts";
import type { AnyCallTable } from "../../local/src/ops/handler.ts";
import { startProgram, type Program } from "../../local/src/program.ts";
import { createFakeGraph, ELENA, type FakeGraph } from "./fake-graph.ts";
import { createFakeTokens, type FakeTokens } from "./fake-tokens.ts";

export const TEST_FLAG = "MORDECAI_LOCAL_TEST";
const HERE = fileURLToPath(import.meta.url);
/** The repo root when run by node from tests/local; a logic suite (bundled elsewhere) passes its own. */
export const REPO = path.resolve(path.dirname(HERE), "../..");

const companyText = (repo: string) => fs.readFileSync(path.join(repo, "docs/specs/companies/microsoft.company.json"), "utf8");

/** The company's SharePoint library as the app expects it: the company file, where the Manager's settings point (FAKE_SITE, "/Shared Documents/microsoft.company.json"). */
export function appSharePointFiles(repo = REPO): Record<string, string> {
  return { "/microsoft.company.json": companyText(repo) };
}

/** The Manager's OneDrive as the app expects it before any screen renders: settings, a last good company file, the roster. */
export function appFiles(repo = REPO): Record<string, string> {
  const company = companyText(repo);
  const version = /version: "(\d+\.\d+\.\d+)"/.exec(fs.readFileSync(path.join(repo, "src/lib/versions.ts"), "utf8"))?.[1];
  const themes = [
    ["Strategic", "Strategic Thinking"],
    ["Ideation", "Strategic Thinking"],
    ["Futuristic", "Strategic Thinking"],
    ["Command", "Influencing"],
    ["Arranger", "Executing"],
  ].map(([theme, domain], i) => ({ rank: i + 1, theme, domain }));
  return {
    "/Team Strengths Tracker/team-settings.json": JSON.stringify({
      introCompleted: "2026-10-01",
      company: { site: "https://microsoft.sharepoint.com/sites/mordecai", path: "/Shared Documents/microsoft.company.json" },
      seenVersion: version,
    }),
    "/Team Strengths Tracker/company-file.json": company,
    "/Team Strengths Tracker/roster.json": JSON.stringify({ people: [{ name: ELENA.displayName, themes, dominantDomains: ["Strategic Thinking"] }], pairingHistory: [] }, null, 2),
  };
}

/** The names the sample build uses: a logic suite needs no real local build. */
export const SAMPLE_ENTRY = "/mordecai/assets/index-Sample01.js";
export const SAMPLE_STYLES = "/mordecai/assets/index-Sample02.css";

/** A stand-in for local/dist in a temp folder: an index.html shaped like Vite's, its entry script and stylesheet. */
export function sampleDist(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-local-dist-"));
  fs.mkdirSync(path.join(dir, "assets"));
  fs.writeFileSync(
    path.join(dir, "index.html"),
    `<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n    <title>App</title>\n    <script type="module" crossorigin src="${SAMPLE_ENTRY}"></script>\n    <link rel="stylesheet" crossorigin href="${SAMPLE_STYLES}">\n  </head>\n  <body>\n    <div id="root"></div>\n  </body>\n</html>\n`,
  );
  fs.writeFileSync(path.join(dir, SAMPLE_ENTRY.replace("/mordecai/", "")), "export {};\n");
  fs.writeFileSync(path.join(dir, SAMPLE_STYLES.replace("/mordecai/", "")), ":root{}\n");
  return dir;
}

export interface TestServer {
  program: Program;
  graph: FakeGraph;
  tokens: FakeTokens;
  dir: string;
  /** The control key the launcher would read from the program's record, and the pid every proven answer names (this process's). */
  control: { key: Uint8Array; pid: number };
  launchUrl(): string;
}

export async function startTestServer(opts: { repo?: string; dir?: string; distDir?: string; graph?: FakeGraph; tokens?: FakeTokens; fullProfiles?: boolean; config?: Partial<Config>; calls?: AnyCallTable; idle?: { ms: number; onIdle(): void }; now?: () => number; control?: { key?: Uint8Array; onStopped?(): void } } = {}): Promise<TestServer> {
  if (process.env[TEST_FLAG] !== "1") throw new Error(`${TEST_FLAG}=1 is required`);
  const dir = opts.dir ?? fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-local-test-"));
  const repo = opts.repo ?? REPO;
  const graph = opts.graph ?? createFakeGraph({ files: appFiles(repo), sharePointFiles: appSharePointFiles(repo) });
  const tokens = opts.tokens ?? createFakeTokens();
  const now = opts.now ?? (() => Date.now());
  const control = { key: opts.control?.key ?? new Uint8Array(crypto.randomBytes(CONTROL_KEY_BYTES)), pid: process.pid };
  const onStopped = opts.control?.onStopped ?? (() => {});
  const { config } = readConfig(null, {});
  const program = await startProgram({
    config: { ...config, ...opts.config, port: 0, fullProfiles: opts.fullProfiles ?? false },
    tokens,
    graph: createGraph({ cloud: "global", tokens, fetch: graph.fetch, sleep: (ms) => new Promise((r) => setTimeout(r, ms)) }),
    log: createFileLog({ file: path.join(dir, "program.log"), now }),
    calls: opts.calls,
    distDir: opts.distDir ?? path.join(repo, "local", "dist"),
    pagesDir: path.join(repo, "local", "pages"),
    now,
    randomBytes: (n) => new Uint8Array(crypto.randomBytes(n)),
    idle: opts.idle,
    control: { ...control, onStopped },
  });
  return { program, graph, tokens, dir, control, launchUrl: () => `http://127.0.0.1:${program.port}/mordecai/launch?code=${program.issueLaunchCode()}` };
}

if (path.basename(HERE) === "start-test-server.ts" && process.argv[1] && path.resolve(process.argv[1]) === HERE) {
  if (process.env[TEST_FLAG] !== "1") {
    console.error(`start-test-server runs only with ${TEST_FLAG}=1.`);
    process.exit(2);
  }
  const at = process.argv.indexOf("--dir");
  const dir = at > 0 ? process.argv[at + 1]! : fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-local-test-"));
  fs.mkdirSync(dir, { recursive: true });
  const graph = createFakeGraph({ files: appFiles(), sharePointFiles: appSharePointFiles() });
  const graphLog = path.join(dir, "graph-log.jsonl");
  graph.onRequest = (e) => fs.appendFileSync(graphLog, `${JSON.stringify(e)}\n`);
  const server = await startTestServer({ dir, graph, tokens: createFakeTokens({ signedIn: false, completeAfterMs: 300 }), control: { onStopped: () => stop() } });
  writeRecordFile(dir, recordText({ pid: server.control.pid, port: server.program.port, key: server.control.key }));
  console.log(JSON.stringify({ port: server.program.port, launchUrl: server.launchUrl(), dir }));
  // On the way out, the Manager's OneDrive as it ended (path -> text) for the e2e to read: what the app saved is in the fake Graph.
  function stop() {
    void server.program.stop().then(() => {
      const saved = Object.fromEntries([...graph.files].map(([p, f]) => [p, new TextDecoder().decode(f.content)]));
      fs.writeFileSync(path.join(dir, "onedrive-files.json"), JSON.stringify(saved));
      process.exit(0);
    });
  }
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  process.stdin.on("end", stop);
  process.stdin.resume();
}
