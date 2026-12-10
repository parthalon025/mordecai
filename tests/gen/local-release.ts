// The program's release entry (local/src/release.ts, which local/main.ts wires to the real folder, settings file and
// log): what a start does over a fake folder, fake settings and a fake clock. A loosened folder ends the start with
// the sentence to ask IT to reinstall; no client id serves the not-set-up screen; with one, an app call answers
// "sign-in required" until real sign-in arrives; the program exits after 15 minutes without authenticated activity; a
// refused setting is logged by name only (docs/specs/local-route.md sections 7 and 8). The Graph Adapter here is the
// real one over a `fetch` that fails the suite if anything reaches it.
import crypto from "node:crypto";
import net from "node:net";
import path from "node:path";
import { answerIsProven, controlRequestHeaders, readRecord } from "../../local/src/control.ts";
import { createGraph } from "../../local/src/graph.ts";
import { logLine, type Log, type LogEntry } from "../../local/src/log.ts";
import { FOLDER_OPEN_SENTENCE } from "../../local/src/data-dir.ts";
import { runRelease, type ReleaseDeps } from "../../local/src/release.ts";
import { createSignedOutTokens, SignInRequired } from "../../local/src/tokens.ts";
import { IDLE_EXIT_MS, SESSION_HEADER, SESSION_PATH } from "../../local/src/wire.ts";
import { op, openSession, openWindow, raw } from "../local/session.ts";
import { sampleDist } from "../local/start-test-server.ts";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const REPO = path.resolve(process.cwd(), "../..");
const DIST = sampleDist();
const ID = "11111111-2222-4333-8444-555555555555";

const freePort = () =>
  new Promise<number>((resolve) => {
    const s = net.createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address() as net.AddressInfo;
      s.close(() => resolve(port));
    });
  });

interface Run {
  deps: ReleaseDeps;
  said: string[];
  exits: number[];
  log: LogEntry[];
  /** Resolves with the exit code when the program exits on its own. */
  exited: Promise<number>;
  fetched: number;
  settingsRead: number;
  clock: { now: number };
  /** Each record the release entry wrote: the folder, the text, and what a proven health check made with its key got at that moment. */
  records: { dir: string; text: string; health: number | "refused" }[];
}

/** A proven control request made with the key in a record's text, to the port it names, as the launcher sends it; and whether the answer is proven for the record's pid. */
async function proven(text: string, route: { method: string; path: string }, time: number) {
  const record = readRecord(text);
  if (!record) throw new Error("not a record");
  const nonce = crypto.randomBytes(16);
  const headers = controlRequestHeaders(record.key, { ...route, port: record.port, time, nonce });
  const res = await raw(record.port, { method: route.method, path: route.path, headers });
  return { ...res, proven: answerIsProven(record.key, { ...route, port: record.port, time, nonce: nonce.toString("base64url") }, res.headers, record.pid) };
}
const HEALTH = { method: "GET", path: "/mordecai/control/health" };
const STOP = { method: "POST", path: "/mordecai/control/stop" };
/** A release over a fake folder (`folder`: ok, or the sentence it fails with), fake settings text and a fake clock. */
async function release(opts: { settings?: Record<string, unknown> | string | null; env?: Record<string, string>; folder?: "ok" | string; port?: number; recordFails?: boolean } = {}) {
  const port = opts.port ?? (await freePort());
  const settings = opts.settings === undefined ? {} : opts.settings;
  let onExit: (code: number) => void = () => {};
  const run: Run = {
    said: [],
    exits: [],
    log: [],
    exited: new Promise((r) => (onExit = r)),
    fetched: 0,
    settingsRead: 0,
    clock: { now: 9_000_000 },
    records: [],
    deps: undefined as never,
  };
  const log: Log = { write: (e) => void run.log.push(e) };
  let drawn = 0;
  run.deps = {
    env: { MORDECAI_PORT: String(port), ...opts.env },
    prepareDataDir: async () => ((opts.folder ?? "ok") === "ok" ? { ok: true, dir: path.join(REPO, "..", "fake-data-dir") } : { ok: false, sentence: opts.folder! }),
    readSettings: () => {
      run.settingsRead++;
      return settings === null ? null : typeof settings === "string" ? settings : JSON.stringify(settings);
    },
    openLog: () => log,
    createTokens: (config) => createSignedOutTokens({ configured: config.clientId !== undefined }),
    createGraph: ({ cloud, tokens }) =>
      createGraph({ cloud, tokens, fetch: (async () => { run.fetched++; throw new Error("no network in a test"); }) as typeof fetch, sleep: async () => {} }),
    distDir: DIST,
    pagesDir: path.join(REPO, "local/pages"),
    now: () => run.clock.now,
    // Different bytes on every call, as real randomness gives (the control key and a session secret never match).
    randomBytes: (n) => {
      const call = ++drawn;
      return new Uint8Array(n).map((_, i) => (i * 7 + call * 13) % 256);
    },
    pid: 4242,
    writeRecord: async (dir, text) => {
      const health = await proven(text, HEALTH, run.clock.now).then((r) => r.status, () => "refused" as const);
      run.records.push({ dir, text, health });
      if (opts.recordFails) throw Object.assign(new Error("disk full"), { code: "ENOSPC" });
    },
    say: (s) => void run.said.push(s),
    exit: (code) => void (run.exits.push(code), onExit(code)),
  };
  const program = await runRelease(run.deps);
  return { run, program, port };
}
const sessionOf = async (program: { port: number; issueLaunchCode(): string }) => openSession(program.port, program.issueLaunchCode());
const stateOf = async (port: number, secret: string) => JSON.parse((await raw(port, { path: SESSION_PATH, headers: { [SESSION_HEADER]: secret } })).body) as Record<string, unknown>;

/* ---------- The signed-out token port ---------- */
{
  const t = createSignedOutTokens({ configured: true });
  ok(JSON.stringify(await t.state()) === JSON.stringify({ configured: true, signedIn: false, pending: false, failed: false, network: false }), "signed out: configured, not signed in, nothing pending");
  ok(JSON.stringify(await createSignedOutTokens({ configured: false }).state()) === JSON.stringify({ configured: false, signedIn: false, pending: false, failed: false, network: false }), "no client id: not configured");
  let thrown: unknown = null;
  try { await t.token(); } catch (e) { thrown = e; }
  ok(thrown instanceof SignInRequired, "a token request answers sign-in required");
  thrown = null;
  try { await t.token({ forceRefresh: true }); } catch (e) { thrown = e; }
  ok(thrown instanceof SignInRequired, "a forced refresh answers sign-in required too");
  await t.beginSignIn();
  ok((await t.state()).failed === true && (await t.state()).pending === false, "a sign-in attempt before real sign-in exists ends at once, as one that did not finish");
  await t.signOut();
  t.onAccountChange(() => { throw new Error("never"); });
}

/* ---------- A loosened folder ---------- */
{
  const { run, program } = await release({ folder: FOLDER_OPEN_SENTENCE });
  ok(program === null, "a failed folder check starts no program");
  ok(run.said.join("|") === FOLDER_OPEN_SENTENCE && run.exits.join() === "4", "it says the sentence to ask IT to reinstall and exits with code 4");
  ok(run.settingsRead === 0 && run.log.length === 0 && run.fetched === 0, "nothing in the folder is read or written, and nothing leaves the computer");
}

/* ---------- No client id: the not-set-up screen ---------- */
for (const [what, settings] of [["no settings file", null], ["settings with no client id", {}], ["a file that is not JSON", "{oops"]] as const) {
  const { run, program, port } = await release({ settings });
  const live = program ?? (() => { throw new Error("did not start"); })();
  const secret = await sessionOf(live);
  const state = await stateOf(port, secret);
  ok(state.configured === false && state.signedIn === false, `${what}: the program serves, and says it is not set up`);
  ok(run.exits.length === 0 && run.fetched === 0, `${what}: it keeps running and reaches nowhere`);
  await live.stop();
}

/* ---------- A client id: an app call says sign-in is required ---------- */
{
  const { run, program, port } = await release({ settings: { clientId: ID } });
  const live = program!;
  // A window as boot.js leaves it (its secret and the account counter), so the call passes the account fence.
  const window = await openWindow(live.port, live.issueLaunchCode());
  const state = await stateOf(port, window.secret);
  ok(state.configured === true && state.signedIn === false && state.pending === false, "with a client id the window is asked to sign in");
  const answer = await op(port, window, "office365users", "MyProfile_V2");
  ok(!answer.success && answer.error?.code === "signInRequired" && answer.error.status === 401, "an app call answers sign-in required");
  ok(run.fetched === 0, "and no request left the computer");
  await live.stop();
}
{
  const { program, port } = await release({ settings: {}, env: { MORDECAI_CLIENT_ID: ID } });
  const secret = await sessionOf(program!);
  ok((await stateOf(port, secret)).configured === true, "the client id can come from the environment override");
  await program!.stop();
}

/* ---------- The idle exit: 15 minutes, a fake clock, the process ends ---------- */
{
  const { run, program, port } = await release({ settings: { clientId: ID } });
  const live = program!;
  const secret = await sessionOf(live);
  await stateOf(port, secret); // authenticated activity at the start
  run.clock.now += IDLE_EXIT_MS - 1;
  await raw(port, { path: SESSION_PATH });
  ok(run.exits.length === 0, "14 minutes 59.999 seconds without authenticated activity: still running");
  await stateOf(port, secret); // a heartbeat
  run.clock.now += IDLE_EXIT_MS - 1;
  await raw(port, { path: SESSION_PATH });
  ok(run.exits.length === 0, "a heartbeat starts the 15 minutes again");
  run.clock.now += 1;
  await raw(port, { path: SESSION_PATH }).catch(() => undefined);
  const code = await Promise.race([run.exited, new Promise<string>((r) => setTimeout(() => r("never"), 3000))]);
  ok(code === 0 && run.exits.join() === "0", "at 15 minutes the process exits with code 0");
  let reachable = true;
  await raw(port, { path: SESSION_PATH }).catch(() => (reachable = false));
  ok(!reachable, "and the program no longer listens");
  ok(IDLE_EXIT_MS === 15 * 60_000, "the idle exit is 15 minutes");
}

/* ---------- The running program's record: written once it listens, holding only its pid, port and control key ---------- */
{
  const { run, program, port } = await release({ settings: { clientId: ID } });
  const live = program!;
  ok(run.records.length === 1 && run.records[0]!.dir === path.join(REPO, "..", "fake-data-dir"), `one record, written into the data folder (${run.records.length})`);
  const written = run.records[0]!;
  ok(written.health === 200, `it is written only once the program listens: a health check made with its key, at that moment, answers 200 (${written.health})`);
  const record = JSON.parse(written.text) as Record<string, unknown>;
  ok(Object.keys(record).sort().join() === "controlKey,pid,port", `the record holds the pid, the port number and the control key, nothing else (${Object.keys(record).sort().join()})`);
  ok(record.pid === 4242 && record.port === port && live.port === port, "the pid is the program's process and the port number the one it listens on");
  ok(typeof record.controlKey === "string" && Buffer.from(record.controlKey, "base64").length === 32 && Buffer.from(record.controlKey, "base64").toString("base64") === record.controlKey, "the control key is 32 bytes, as base64");
  const secret = await sessionOf(live);
  ok(!written.text.includes(secret) && !written.text.includes(ID), "no session secret and no setting in it");
  ok(run.log.every((e) => !JSON.stringify(e).includes(String(record.controlKey))), "the control key never reaches the log");

  // Stop through the record: the program answers, stops listening, and the process exits with 0.
  const stopped = await proven(written.text, STOP, run.clock.now);
  ok(stopped.status === 200 && stopped.proven, `a proven stop made with the record's key answers 200, proven for the record's pid (${stopped.status})`);
  const code = await Promise.race([run.exited, new Promise<string>((r) => setTimeout(() => r("never"), 3000))]);
  ok(code === 0 && run.exits.join() === "0", `the process exits with code 0 (${code})`);
  let reachable = true;
  await raw(port, { path: SESSION_PATH }).catch(() => (reachable = false));
  ok(!reachable, "and nothing listens on the port number any more");
}
{
  const failed = await release({ folder: FOLDER_OPEN_SENTENCE });
  const held = net.createServer();
  await new Promise<void>((r) => held.listen(0, "127.0.0.1", r));
  const heldPort = (held.address() as net.AddressInfo).port;
  const busy = await release({ settings: { clientId: ID }, port: heldPort });
  ok(failed.run.records.length === 0 && busy.run.records.length === 0, "no record when the folder check fails or the port number is held");
  await new Promise((r) => held.close(r));

  const { run, program, port } = await release({ settings: { clientId: ID }, recordFails: true });
  ok(program === null && run.exits.join() === "1" && run.said.length === 1, "a record that cannot be written ends the start: one sentence and exit code 1");
  ok(run.log.some((e) => e.event === "recordFailed" && e.code === "ENOSPC"), "the log names the failure by its code");
  let reachable = true;
  await raw(port, { path: SESSION_PATH }).catch(() => (reachable = false));
  ok(!reachable, "and the program it started no longer listens (a launcher could never reach it)");
}
{
  // What the launcher takes for a record (readRecord): exactly a pid, a port number and a 32-byte key, or nothing.
  const key = Buffer.alloc(32, 7).toString("base64");
  const good = { pid: 4242, port: 50123, controlKey: key };
  const back = readRecord(JSON.stringify(good));
  ok(back?.pid === 4242 && back.port === 50123 && Buffer.from(back.key).toString("base64") === key, "a record reads back as its pid, port number and key");
  const refused: [string, unknown][] = [
    ["a 31-byte key", { ...good, controlKey: Buffer.alloc(31, 7).toString("base64") }],
    ["a 33-byte key", { ...good, controlKey: Buffer.alloc(33, 7).toString("base64") }],
    ["a key in base64url", { ...good, controlKey: Buffer.alloc(32, 255).toString("base64url") }],
    ["no key", { pid: 4242, port: 50123 }],
    ["port 0", { ...good, port: 0 }],
    ["port 65536", { ...good, port: 65536 }],
    ["a port number as text", { ...good, port: "50123" }],
    ["pid 0", { ...good, pid: 0 }],
    ["a pid as text", { ...good, pid: "4242" }],
    ["a fractional pid", { ...good, pid: 1.5 }],
    ["an array", [good]],
    ["null", null],
  ];
  for (const [what, value] of refused) ok(readRecord(JSON.stringify(value)) === null, `readRecord refuses ${what}`);
  ok(readRecord("{pid") === null, "readRecord refuses text that is not JSON");
}

/* ---------- A refused setting: its name in the log, never its value ---------- */
{
  const secretish = "super-secret-value-9";
  const { run, program, port } = await release({
    settings: { clientId: `${secretish}`, tenant: "common", cloud: `${secretish}-cloud`, fullProfiles: `${secretish}-yes`, proxy: `http://user:${secretish}@proxy.example:8080/path` },
  });
  ok(program !== null && run.exits.length === 0, "refused settings fall back to their defaults and the program starts");
  const lines = run.log.map((e) => logLine(e, 0));
  const names = run.log.filter((e) => e.event === "settingRefused").map((e) => e.code).sort().join();
  ok(names === "clientId,cloud,fullProfiles,proxy,tenant", `each refused setting is logged by name (${names})`);
  ok(!lines.some((l) => l.includes(secretish) || l.includes("common") || l.includes("proxy.example")), "no value reaches the log");
  ok(!run.said.some((s) => s.includes(secretish) || s.includes("common")) && run.said.length === 0, "nothing is printed");
  const secret = await sessionOf(program!);
  ok((await stateOf(port, secret)).configured === false, "a refused client id leaves the program not set up");
  await program!.stop();

  const bad = await release({ settings: "{not json" });
  ok(bad.run.log.some((e) => e.event === "settingsFileRefused") && bad.run.log.every((e) => !JSON.stringify(e).includes("not json")), "an unreadable settings file is logged as the file, not its text");
  await bad.program!.stop();
}

/* ---------- A port that is taken ---------- */
{
  const taken = net.createServer();
  await new Promise<void>((r) => taken.listen(0, "127.0.0.1", r));
  const port = (taken.address() as net.AddressInfo).port;
  const { run, program } = await release({ settings: { clientId: ID }, port });
  ok(program === null && run.exits.join() === "1" && run.said.length === 1, "a port that is already held ends the start with one sentence and exit code 1");
  ok(run.log.some((e) => e.event === "startFailed") && run.said.every((s) => !s.includes(String(port))), "it logs the failure and prints no setting");
  await new Promise((r) => taken.close(r));
}

console.log(`local-release: ${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
