// The release entry's logic (docs/specs/local-route.md, section 2): checks the data folder, reads the settings, builds
// the Adapters and starts the program, which exits after IDLE_EXIT_MS without authenticated activity. local/main.ts
// wires the real folder, settings file, log and token port into it; a logic suite wires fakes. It reads no setting for
// the folder's place, and names no setting's value anywhere: a refused setting is logged by its name only.
import { readConfig, type Cloud } from "./config.ts";
import { DATA_DIR_EXIT, type DataDirResult } from "./data-dir.ts";
import type { GraphPort } from "./graph.ts";
import type { Log } from "./log.ts";
import { startProgram, type Program } from "./program.ts";
import type { TokenProvider } from "./tokens.ts";
import { IDLE_EXIT_MS } from "./wire.ts";

export const START_FAILED_SENTENCE = "Mordecai couldn't start on this computer. Close any other open Mordecai, then open it again from its icon, or ask IT to reinstall it.";
export const START_FAILED_EXIT = 1;

export interface ReleaseDeps {
  /** The process environment: each setting's override (config.ts ENV_OVERRIDES). */
  env: Record<string, string | undefined>;
  /** The folder guard: makes the data folder if it is missing, and checks who can open it (data-dir.ts prepareDataDir). */
  prepareDataDir(): Promise<DataDirResult>;
  /** config.json's text in the data folder, or null when there is none. */
  readSettings(dir: string): string | null;
  openLog(dir: string): Log;
  createTokens(config: { clientId?: string }): TokenProvider;
  createGraph(opts: { cloud: Cloud; tokens: TokenProvider }): GraphPort;
  /** The built app (local/dist) and the page boot files (local/pages). */
  distDir: string;
  pagesDir: string;
  now(): number;
  randomBytes(n: number): Uint8Array;
  /** Prints one sentence for the person (standard error). Never a setting's value. */
  say(text: string): void;
  exit(code: number): void;
}

/**
 * Starts the program, or ends the start: a folder that fails its check exits with DATA_DIR_EXIT and the sentence, a
 * program that cannot listen exits with START_FAILED_EXIT. Returns the program when it runs; the idle exit calls
 * `exit(0)` once the program has stopped.
 */
export async function runRelease(deps: ReleaseDeps): Promise<Program | null> {
  const folder = await deps.prepareDataDir();
  if (!folder.ok) {
    deps.say(folder.sentence);
    deps.exit(DATA_DIR_EXIT);
    return null;
  }
  let text: string | null;
  try {
    text = deps.readSettings(folder.dir);
  } catch {
    text = ""; // A file that cannot be read is treated like one that is not valid JSON: named, never shown.
  }
  const { config, problems } = readConfig(text, deps.env);
  const log = deps.openLog(folder.dir);
  for (const problem of problems) log.write(problem === "config.json" ? { event: "settingsFileRefused" } : { event: "settingRefused", code: problem });
  const tokens = deps.createTokens(config);
  let program: Program | null = null;
  try {
    program = await startProgram({
      config,
      tokens,
      graph: deps.createGraph({ cloud: config.cloud, tokens }),
      log,
      distDir: deps.distDir,
      pagesDir: deps.pagesDir,
      now: deps.now,
      randomBytes: deps.randomBytes,
      idle: { ms: IDLE_EXIT_MS, onIdle: () => void program?.stop().then(() => deps.exit(0)) },
    });
  } catch (e) {
    const code = e instanceof Error ? ((e as NodeJS.ErrnoException).code ?? e.name) : "unknown";
    log.write({ event: "startFailed", code });
    deps.say(START_FAILED_SENTENCE);
    deps.exit(START_FAILED_EXIT);
    return null;
  }
  return program;
}
