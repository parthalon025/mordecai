import { createFiles, type DriveAdapter, type DriveFileMeta, type DriveResult, type SharePointFiles } from "@/lib/files-cmr";
import { parseJsonPayload } from "@/lib/payload";
import type { Files, OpenedFile, WriteAnswer } from "@/lib/wire-shapes";

// The Drive module: every Party-file read and write (JSON, text, photo files, workbook lookups) in the Manager's OneDrive goes
// through here, and so does every read of a SharePoint file the Manager may only read (the company file). It holds a Files
// Adapter (spec #94: the Files Interface, src/lib/wire-shapes.ts) and runs the read-modify-write loop above it; its exported
// functions keep the connector's result shapes, so no caller changes. The Adapter is the Microsoft 365 route's
// (src/lib/files-cmr.ts) over a record of connector calls: the generated clients in the app, the memory drive and the memory
// SharePoint library below in tests.

export type { DriveAdapter, DriveFileMeta, DriveResult, SharePointFiles };
export type { FileReadOptions, Files, FilesCalls, FilesCapabilities, LocatedFile, OpenedFile, WriteAnswer, WriteExpectation } from "@/lib/wire-shapes";

/** The connector calls under the Files Adapter: undefined for the generated clients, the Adapter's default. */
let driveCalls: DriveAdapter | undefined;
let sharePointCalls: SharePointFiles | undefined;
let adapter: Files = createFiles();

/** Puts a record of OneDrive connector calls (tests: the memory drive) under the Files Adapter. */
export function setDriveAdapter(next: DriveAdapter): void {
  driveCalls = next;
  adapter = createFiles(driveCalls, sharePointCalls);
}

/** Swaps the Files Adapter itself (the Files contract, tests/gen/lib/files-contract.ts). Returns the previous one. */
export function setFilesAdapter(next: Files): Files {
  const prev = adapter;
  adapter = next;
  return prev;
}

/** One connector call a memory double answered: the operation and its arguments. */
export type MemoryCall = [operation: string, args: unknown[]];

export interface MemoryDrive extends DriveAdapter {
  /** path -> text content */
  files: Map<string, string>;
  /** Runs once before the next write: simulates someone else saving in between. */
  beforeWrite?: () => void;
  /** Path -> error returned by every operation on that path. */
  failures: Map<string, unknown>;
  /** Every call it answered, in order. */
  calls: MemoryCall[];
}

const NOT_FOUND = { status: 404, message: "Not found" };

export function createMemoryDrive(initial: Record<string, string | object> = {}): MemoryDrive {
  const files = new Map<string, string>();
  for (const [p, v] of Object.entries(initial)) files.set(p, typeof v === "string" ? v : JSON.stringify(v));
  const failures = new Map<string, unknown>();
  const idOf = (path: string) => `id:${path}`;
  const pathOf = (id: string) => (id.startsWith("id:") ? id.slice(3) : "");
  const fail = (path: string) => (failures.has(path) ? { success: false, error: failures.get(path) } : null);
  const calls: MemoryCall[] = [];
  const drive: MemoryDrive = {
    files,
    failures,
    calls,
    async readByPath(path) {
      calls.push(["readByPath", [path]]);
      return fail(path) ?? (files.has(path) ? { success: true, data: files.get(path) } : { success: false, error: NOT_FOUND });
    },
    async lookup(path) {
      calls.push(["lookup", [path]]);
      return fail(path) ?? (files.has(path) ? { success: true, data: { Id: idOf(path), FileLocator: "" } } : { success: false, error: NOT_FOUND });
    },
    async readById(id) {
      calls.push(["readById", [id]]);
      const path = pathOf(id);
      return fail(path) ?? (files.has(path) ? { success: true, data: files.get(path) } : { success: false, error: NOT_FOUND });
    },
    async create(folder, name, body) {
      calls.push(["create", [folder, name, body]]);
      const path = `${folder}/${name}`;
      const f = fail(path);
      if (f) return f;
      runBeforeWrite();
      if (files.has(path)) return { success: false, error: { status: 409, message: "A file with that name already exists." } };
      files.set(path, body);
      return { success: true, data: { Id: idOf(path) } };
    },
    async update(id, body) {
      calls.push(["update", [id, body]]);
      const path = pathOf(id);
      const f = fail(path);
      if (f) return f;
      runBeforeWrite();
      if (!files.has(path)) return { success: false, error: NOT_FOUND };
      files.set(path, body);
      return { success: true, data: { Id: id } };
    },
    async remove(id) {
      calls.push(["remove", [id]]);
      const path = pathOf(id);
      if (!files.delete(path)) return { success: false, error: NOT_FOUND };
      return { success: true };
    },
  };
  function runBeforeWrite() {
    const hook = drive.beforeWrite;
    drive.beforeWrite = undefined;
    hook?.();
  }
  return drive;
}

/** Puts a record of SharePoint connector calls (tests: the memory SharePoint library) under the Files Adapter. */
export function setSharePointAdapter(next: SharePointFiles): void {
  sharePointCalls = next;
  adapter = createFiles(driveCalls, sharePointCalls);
}

export interface MemorySharePoint extends SharePointFiles {
  /** "site|path" -> text content */
  files: Map<string, string>;
  /** While true, every read and write fails as if SharePoint can't be reached. */
  down: boolean;
  /** Every call it answered, in order. */
  calls: MemoryCall[];
}

export function createMemorySharePoint(initial: Record<string, string | object> = {}): MemorySharePoint {
  const files = new Map<string, string>();
  for (const [k, v] of Object.entries(initial)) files.set(k, typeof v === "string" ? v : JSON.stringify(v));
  const sp: MemorySharePoint = {
    files,
    down: false,
    calls: [],
    async readByPath(site, path) {
      sp.calls.push(["readByPath", [site, path]]);
      if (sp.down) return { success: false, error: { status: 503, message: "SharePoint can't be reached." } };
      const k = `${site}|${path}`;
      return files.has(k) ? { success: true, data: files.get(k) } : { success: false, error: NOT_FOUND };
    },
    async writeByPath(site, path, body) {
      sp.calls.push(["writeByPath", [site, path, body]]);
      if (sp.down) return { success: false, error: { status: 503, message: "SharePoint can't be reached." } };
      files.set(`${site}|${path}`, body);
      return { success: true };
    },
  };
  return sp;
}

/** Writes a SharePoint file by site and path (only the Company admin's editor), in the connector's result shape. */
export async function writeSharePointFile(site: string, path: string, body: string): Promise<DriveResult<unknown>> {
  try {
    await adapter.writeSharePoint(site, path, body);
    return { success: true };
  } catch (error) {
    return { success: false, error };
  }
}

/** A SharePoint file's text by site and path, in the connector's result shape: a 404 failure when it is missing. */
export async function readSharePointFile(site: string, path: string): Promise<DriveResult<unknown>> {
  try {
    const text = await adapter.readSharePoint(site, path);
    return text === null ? { success: false, error: NOT_FOUND } : { success: true, data: text };
  } catch (error) {
    return { success: false, error };
  }
}

/** Reads a failure in one of this Module's results as a missing file: a 404 status, or a message that says so. */
export function isNotFound(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const { status, message } = error as Record<string, unknown>;
  return status === 404 || (typeof message === "string" && /\b404\b|not\s*found/i.test(message));
}

/** Only an explicit 404 status (the roster files' older rule). mutateFile turns it into the Files Adapter's roster option. */
export function isStatus404(error: unknown): boolean {
  return !!error && typeof error === "object" && (error as { status?: unknown }).status === 404;
}

/**
 * A file's text by path, in the connector's result shape, for callers that read the failure themselves: a 404 failure when it is
 * missing. Only a 404 status counts as missing here (the roster option), so every other failure comes back as it came, for the
 * caller's own rule.
 */
export async function readFile(path: string): Promise<DriveResult<unknown>> {
  try {
    const text = await adapter.read(path, { roster: true });
    return text === null ? { success: false, error: NOT_FOUND } : { success: true, data: text };
  } catch (error) {
    return { success: false, error };
  }
}

/** Where a file is (its item id and file locator), in the connector's result shape: a 404 failure when it is missing. */
export async function lookupFile(path: string): Promise<DriveResult<DriveFileMeta>> {
  try {
    const located = await adapter.locate(path);
    return located ? { success: true, data: { Id: located.id, FileLocator: located.drive } } : { success: false, error: NOT_FOUND };
  } catch (error) {
    return { success: false, error };
  }
}

/** Best-effort delete by path; a missing file is a no-op. A failure is logged, never thrown. */
export async function deleteFile(path: string): Promise<void> {
  try {
    await adapter.remove(path);
  } catch (error) {
    console.error("delete failed", path, error);
  }
}

export async function readJson<T>(path: string, fallback: T): Promise<T> {
  let text: string | null;
  try {
    text = await adapter.read(path);
  } catch (error) {
    console.error("read failed", path, error);
    throw error;
  }
  if (text === null) return fallback;
  try {
    return parseJsonPayload(text) as T;
  } catch (err) {
    console.error("parse failed", path, (err as Error).message);
    throw new Error("A saved file could not be read.");
  }
}

export interface MutateOptions {
  /** Log prefix, like "roster " (default: none). */
  label?: string;
  /** What counts as "no file yet": the general rule (isNotFound, the default) or the roster files' rule (isStatus404). */
  notFound?: (error: unknown) => boolean;
}

/** The last write started on each file (by lower-cased path), so the next one on that file waits for it. */
const writing = new Map<string, Promise<unknown>>();

/**
 * One read-modify-write per file at a time in this app. Two at once would read the same copy and the later write would undo the earlier
 * one's change; that happens once a write runs in the background (the match on read, ADR 0015) while the Manager saves.
 */
function oneAtATime<T>(path: string, run: () => Promise<T>): Promise<T> {
  const key = path.toLowerCase();
  const next = (writing.get(key) ?? Promise.resolve()).catch(() => undefined).then(run);
  const settled = next.catch(() => undefined);
  writing.set(key, settled);
  void settled.then(() => {
    if (writing.get(key) === settled) writing.delete(key);
  });
  return next;
}

/** At most this many opens, changes and writes in one mutate. */
const ATTEMPTS = 3;
/** What the loop throws when its last attempt still found a file where it expected none. */
const CONFLICT = { status: 409, message: "A file with that name already exists." };
/**
 * What the loop throws when its last attempt still found a newer copy than the one it opened. Its code is the one the
 * connector-error Module reads as a change saved somewhere else meanwhile (src/lib/connector-error.ts, #251); only an
 * Adapter with version checks ever answers "changed", so the Microsoft 365 route never throws it.
 */
const CHANGED = { status: 412, code: "changedMeanwhile", message: "The file changed while it was being saved." };

/**
 * Read-modify-write against the latest copy: opens the file (or starts from nothing), and writes `change`'s text back expecting
 * what it opened, that version or no file. When another save got there first ("exists" or "changed") it opens the file again and
 * makes the change again on that copy, at most 3 attempts in all, then throws. `change` gets the file's text, or undefined. Writes
 * to one file from this app run one after another.
 */
export function mutateFile(path: string, change: (text: string | undefined) => string, opts: MutateOptions = {}): Promise<void> {
  return oneAtATime(path, () => mutateNow(path, change, opts));
}

async function mutateNow(path: string, change: (text: string | undefined) => string, opts: MutateOptions): Promise<void> {
  const label = opts.label ?? "";
  const roster = opts.notFound === isStatus404;
  if (opts.notFound && !roster && opts.notFound !== isNotFound) throw new Error("mutateFile reads a missing file by isNotFound or the roster files' isStatus404, nothing else.");
  let last: WriteAnswer | undefined;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    let opened: OpenedFile | null;
    try {
      opened = await adapter.open(path, { roster });
    } catch (error) {
      console.error(`${label}read failed`, path, error);
      throw error;
    }
    // "exists", then no file to open again: the create would only fail again.
    if (!opened && last === "exists") break;
    const body = change(opened?.text);
    try {
      last = await adapter.write(path, body, opened ? { version: opened.version } : "absent");
    } catch (error) {
      console.error(`${label}write failed`, path, error);
      throw error;
    }
    if (last === "done") return;
  }
  const error = last === "changed" ? CHANGED : CONFLICT;
  console.error(`${label}write failed`, path, error);
  throw error;
}

export function mutateJson<T>(path: string, fallback: T, change: (current: T) => T): Promise<void> {
  return mutateFile(path, (text) => JSON.stringify(change(text === undefined ? fallback : (parseJsonPayload(text) as T)), null, 2));
}

/** Writes a plain text file (like markdown), creating it or replacing what's there. */
export async function writeText(path: string, text: string): Promise<void> {
  try {
    await adapter.write(path, text, "any");
  } catch (error) {
    console.error("write failed", path, error);
    throw error;
  }
}
