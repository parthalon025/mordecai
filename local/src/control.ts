// The launcher's control of a running program (docs/specs/local-route.md, threat 5 and section 10). Each control
// request carries a one-time number (nonce), a time and a keyed proof (HMAC-SHA256) over a text that starts with this
// Module's domain name and names the request's method, its path, the port number the launcher dialled, the nonce and
// the time. The program checks the proof with its own listening port, so a squatter on another port that relays the
// request to the real program is refused. A proven answer names the program's pid and proves it the same way. The
// control key is never sent: the launcher reads it from the program's record in the data folder. Both sides use this
// Module: the program admits requests and proves its answers; the launcher (S8) proves requests and checks answers.
import crypto from "node:crypto";

/** The four control endpoints, launcher only. */
export const CONTROL_ROUTES = {
  health: { method: "GET", path: "/mordecai/control/health" },
  launch: { method: "POST", path: "/mordecai/control/launch" },
  signOut: { method: "POST", path: "/mordecai/control/sign-out" },
  stop: { method: "POST", path: "/mordecai/control/stop" },
} as const;
export type ControlRoute = keyof typeof CONTROL_ROUTES;

export const NONCE_HEADER = "X-Mordecai-Nonce";
export const TIME_HEADER = "X-Mordecai-Time";
export const PROOF_HEADER = "X-Mordecai-Proof";
export const PID_HEADER = "X-Mordecai-Pid";
/** The control key: this many random bytes, made at each start and kept in the program's record. */
export const CONTROL_KEY_BYTES = 32;
/** A nonce: this many random bytes, base64url. */
export const NONCE_BYTES = 16;
/** A request whose time is further than this from the program's clock, either way, is refused. */
export const CONTROL_TIME_WINDOW_MS = 30_000;
/** How long the program remembers a nonce it admitted: past this, the request's time is out of its window anyway. */
export const NONCE_MEMORY_MS = 2 * CONTROL_TIME_WINDOW_MS;

/** The running program's record in the data folder: its pid, its port number and its control key. */
export const RECORD_FILE = "program.json";
export interface ProgramRecord {
  pid: number;
  port: number;
  key: Uint8Array;
}

/** The record's text: `{"pid", "port", "controlKey"}`, the key as base64. Nothing else goes in it. */
export function recordText(r: ProgramRecord): string {
  return JSON.stringify({ pid: r.pid, port: r.port, controlKey: Buffer.from(r.key).toString("base64") });
}

/** The record a text holds, or null when it is not exactly a pid, a port number and a CONTROL_KEY_BYTES key. */
export function readRecord(text: string): ProgramRecord | null {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const { pid, port, controlKey } = v as Record<string, unknown>;
  if (!Number.isInteger(pid) || (pid as number) < 1 || !Number.isInteger(port) || (port as number) < 1 || (port as number) > 65535) return null;
  if (typeof controlKey !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(controlKey)) return null;
  const key = new Uint8Array(Buffer.from(controlKey, "base64"));
  return key.length === CONTROL_KEY_BYTES ? { pid: pid as number, port: port as number, key } : null;
}

const DOMAIN = "mordecai-control-v1";
const NONCE_TEXT = new RegExp(`^[A-Za-z0-9_-]{${Math.ceil((NONCE_BYTES * 4) / 3)}}$`);
const TIME_TEXT = /^\d{1,16}$/;
const PROOF_TEXT = /^[A-Za-z0-9_-]{43}$/;

/** What a control request names: its method and path, the port number it was sent to, its nonce and its time (ms). */
export interface ControlRequest {
  method: string;
  path: string;
  port: number;
  nonce: string;
  time: number;
}

const hmac = (key: Uint8Array, lines: (string | number)[]) => crypto.createHmac("sha256", key).update([DOMAIN, ...lines].join("\n")).digest();
const requestProof = (key: Uint8Array, r: ControlRequest) => hmac(key, ["request", r.method, r.path, r.port, r.nonce, r.time]);
const answerProof = (key: Uint8Array, r: ControlRequest, pid: number) => hmac(key, ["response", r.method, r.path, r.port, r.nonce, r.time, pid]);

/** Launcher side: the headers that prove one request. `nonce` is NONCE_BYTES fresh random bytes; `port` is the one dialled. */
export function controlRequestHeaders(key: Uint8Array, r: Omit<ControlRequest, "nonce"> & { nonce: Uint8Array }): Record<string, string> {
  const nonce = Buffer.from(r.nonce).toString("base64url");
  return { [NONCE_HEADER]: nonce, [TIME_HEADER]: String(r.time), [PROOF_HEADER]: requestProof(key, { ...r, nonce }).toString("base64url") };
}

/**
 * Launcher side: true when an answer names `pid` exactly and proves it, under the key, for this request on the port
 * number dialled. Header names in lower case. A squatter cannot make this proof, and a relayed answer names the real
 * program's port number, not the one dialled.
 */
export function answerIsProven(key: Uint8Array, r: ControlRequest, headers: Record<string, string | string[] | undefined>, pid: number): boolean {
  const named = headers[PID_HEADER.toLowerCase()];
  const proof = headers[PROOF_HEADER.toLowerCase()];
  if (named !== String(pid) || typeof proof !== "string" || !PROOF_TEXT.test(proof)) return false;
  const given = Buffer.from(proof, "base64url");
  const expected = answerProof(key, r, pid);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

/** The program's side: which requests it admits, and the proof on its answers. */
export interface ControlGate {
  /**
   * The request a control request proves, or null: its headers must carry a nonce not admitted before, a time within
   * CONTROL_TIME_WINDOW_MS of the program's clock and a proof made with the key for this method and path and the
   * program's own port. An admitted request uses its nonce up. Header names in lower case.
   */
  admit(req: { method: string; path: string; headers: Record<string, string | undefined> }): ControlRequest | null;
  /** The headers that prove the answer to an admitted request: the program's pid and the answer proof. */
  answerHeaders(req: ControlRequest): Record<string, string>;
}

export function createControlGate(deps: { key: Uint8Array; pid: number; port(): number; now(): number }): ControlGate {
  const seen = new Map<string, number>(); // nonce -> when it was admitted
  return {
    admit(req) {
      const nonce = req.headers[NONCE_HEADER.toLowerCase()];
      const time = req.headers[TIME_HEADER.toLowerCase()];
      const proof = req.headers[PROOF_HEADER.toLowerCase()];
      if (!nonce || !NONCE_TEXT.test(nonce) || !time || !TIME_TEXT.test(time) || !proof || !PROOF_TEXT.test(proof)) return null;
      const asked: ControlRequest = { method: req.method, path: req.path, port: deps.port(), nonce, time: Number(time) };
      if (Math.abs(deps.now() - asked.time) > CONTROL_TIME_WINDOW_MS) return null;
      const given = Buffer.from(proof, "base64url");
      const expected = requestProof(deps.key, asked);
      if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
      // Only a proven request uses its nonce up, so a request without the key can neither fill nor probe the memory.
      const now = deps.now();
      for (const [n, at] of seen) if (now - at > NONCE_MEMORY_MS) seen.delete(n);
      if (seen.has(nonce)) return null;
      seen.set(nonce, now);
      return asked;
    },
    answerHeaders(req) {
      return { [PID_HEADER]: String(deps.pid), [PROOF_HEADER]: answerProof(deps.key, req, deps.pid).toString("base64url") };
    },
  };
}
