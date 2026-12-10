import { OneDriveforBusinessService, SharePointService } from "../../generated";
import { parseJsonPayload } from "@/lib/payload";

// The Drive module: every Party-file read and write (JSON, text, photo files,
// workbook lookups) in the manager's OneDrive goes through here, and so does every
// read of a SharePoint file the Manager may only read (the company file). The
// adapters are the seam: the connectors in the app, an in-memory drive and an
// in-memory SharePoint library in tests.

export interface DriveResult<T> {
  success: boolean;
  data?: T;
  error?: unknown;
}

export interface DriveFileMeta {
  Id?: string;
  FileLocator?: string;
}

/** The six file operations the app uses, in the connector's result shape. */
export interface DriveAdapter {
  readByPath(path: string): Promise<DriveResult<unknown>>;
  lookup(path: string): Promise<DriveResult<DriveFileMeta>>;
  readById(id: string): Promise<DriveResult<unknown>>;
  create(folder: string, name: string, body: string): Promise<DriveResult<unknown>>;
  update(id: string, body: string): Promise<DriveResult<unknown>>;
  remove(id: string): Promise<DriveResult<unknown>>;
}

export const connectorDrive: DriveAdapter = {
  readByPath: (path) => OneDriveforBusinessService.GetFileContentByPath(path, false),
  lookup: (path) => OneDriveforBusinessService.GetFileMetadataByPath(path),
  readById: (id) => OneDriveforBusinessService.GetFileContent(id, false),
  create: (folder, name, body) => OneDriveforBusinessService.CreateFile(folder, name, body),
  update: (id, body) => OneDriveforBusinessService.UpdateFile(id, body),
  remove: (id) => OneDriveforBusinessService.DeleteFile(id),
};

let adapter: DriveAdapter = connectorDrive;

/** Swaps the adapter (tests). Returns the previous one. */
export function setDriveAdapter(next: DriveAdapter): DriveAdapter {
  const prev = adapter;
  adapter = next;
  return prev;
}

export interface MemoryDrive extends DriveAdapter {
  /** path -> text content */
  files: Map<string, string>;
  /** Runs once before the next write: simulates someone else saving in between. */
  beforeWrite?: () => void;
  /** Path -> error returned by every operation on that path. */
  failures: Map<string, unknown>;
}

const NOT_FOUND = { status: 404, message: "Not found" };

export function createMemoryDrive(initial: Record<string, string | object> = {}): MemoryDrive {
  const files = new Map<string, string>();
  for (const [p, v] of Object.entries(initial)) files.set(p, typeof v === "string" ? v : JSON.stringify(v));
  const failures = new Map<string, unknown>();
  const idOf = (path: string) => `id:${path}`;
  const pathOf = (id: string) => (id.startsWith("id:") ? id.slice(3) : "");
  const fail = (path: string) => (failures.has(path) ? { success: false, error: failures.get(path) } : null);
  const drive: MemoryDrive = {
    files,
    failures,
    async readByPath(path) {
      return fail(path) ?? (files.has(path) ? { success: true, data: files.get(path) } : { success: false, error: NOT_FOUND });
    },
    async lookup(path) {
      return fail(path) ?? (files.has(path) ? { success: true, data: { Id: idOf(path), FileLocator: "" } } : { success: false, error: NOT_FOUND });
    },
    async readById(id) {
      const path = pathOf(id);
      return fail(path) ?? (files.has(path) ? { success: true, data: files.get(path) } : { success: false, error: NOT_FOUND });
    },
    async create(folder, name, body) {
      const path = `${folder}/${name}`;
      const f = fail(path);
      if (f) return f;
      runBeforeWrite();
      if (files.has(path)) return { success: false, error: { status: 409, message: "A file with that name already exists." } };
      files.set(path, body);
      return { success: true, data: { Id: idOf(path) } };
    },
    async update(id, body) {
      const path = pathOf(id);
      const f = fail(path);
      if (f) return f;
      runBeforeWrite();
      if (!files.has(path)) return { success: false, error: NOT_FOUND };
      files.set(path, body);
      return { success: true, data: { Id: id } };
    },
    async remove(id) {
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

/**
 * Files in a SharePoint document library: the company file. Managers may only read it; only the Company
 * admin's editor writes it, as the person who owns the location.
 */
export interface SharePointFiles {
  /** A file's content by its site address and its path within the site. */
  readByPath(site: string, path: string): Promise<DriveResult<unknown>>;
  /** Replaces a file's content by site and path, creating the file when it isn't there yet. */
  writeByPath(site: string, path: string, body: string): Promise<DriveResult<unknown>>;
}

export const connectorSharePoint: SharePointFiles = {
  readByPath: (site, path) => SharePointService.GetFileContentByPath(site, path, false),
  async writeByPath(site, path, body) {
    const meta = await SharePointService.GetFileMetadataByPath(site, path);
    const id = meta.success ? meta.data?.Id : undefined;
    if (id) return SharePointService.UpdateFile(site, id, body);
    if (meta.success || !isNotFound(meta.error)) return { success: false, error: meta.error };
    const { folder, name } = split(path);
    return SharePointService.CreateFile(site, folder, name, body);
  },
};

let sharePoint: SharePointFiles = connectorSharePoint;

/** Swaps the SharePoint adapter (tests). Returns the previous one. */
export function setSharePointAdapter(next: SharePointFiles): SharePointFiles {
  const prev = sharePoint;
  sharePoint = next;
  return prev;
}

export interface MemorySharePoint extends SharePointFiles {
  /** "site|path" -> text content */
  files: Map<string, string>;
  /** While true, every read fails as if SharePoint can't be reached. */
  down: boolean;
}

export function createMemorySharePoint(initial: Record<string, string | object> = {}): MemorySharePoint {
  const files = new Map<string, string>();
  for (const [k, v] of Object.entries(initial)) files.set(k, typeof v === "string" ? v : JSON.stringify(v));
  const sp: MemorySharePoint = {
    files,
    down: false,
    async readByPath(site, path) {
      if (sp.down) return { success: false, error: { status: 503, message: "SharePoint can't be reached." } };
      const k = `${site}|${path}`;
      return files.has(k) ? { success: true, data: files.get(k) } : { success: false, error: NOT_FOUND };
    },
    async writeByPath(site, path, body) {
      if (sp.down) return { success: false, error: { status: 503, message: "SharePoint can't be reached." } };
      files.set(`${site}|${path}`, body);
      return { success: true };
    },
  };
  return sp;
}

/** Writes a SharePoint file by site and path (only the Company admin's editor), in the connector's result shape. */
export function writeSharePointFile(site: string, path: string, body: string): Promise<DriveResult<unknown>> {
  return sharePoint.writeByPath(site, path, body);
}

/** A SharePoint file's raw content by site and path, in the connector's result shape. */
export function readSharePointFile(site: string, path: string): Promise<DriveResult<unknown>> {
  return sharePoint.readByPath(site, path);
}

export function isNotFound(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const { status, message } = error as Record<string, unknown>;
  return status === 404 || (typeof message === "string" && /\b404\b|not\s*found/i.test(message));
}

/** Only an explicit 404 status (the roster files' older rule). */
export function isStatus404(error: unknown): boolean {
  return !!error && typeof error === "object" && (error as { status?: unknown }).status === 404;
}

/** Create lost a race: the file appeared between lookup and create. */
export function isConflict(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const { status, code, message } = error as Record<string, unknown>;
  return status === 409 || code === "nameAlreadyExists" || (typeof message === "string" && /nameAlreadyExists/i.test(message));
}

const split = (path: string) => ({ folder: path.slice(0, path.lastIndexOf("/")), name: path.slice(path.lastIndexOf("/") + 1) });

/** Raw content by path, in the connector's result shape (callers that handle errors themselves). */
export function readFile(path: string): Promise<DriveResult<unknown>> {
  return adapter.readByPath(path);
}

/** File metadata (id, locator) by path. */
export function lookupFile(path: string): Promise<DriveResult<DriveFileMeta>> {
  return adapter.lookup(path);
}

/** Best-effort delete by path; a missing file is a no-op. */
export async function deleteFile(path: string): Promise<void> {
  const meta = await adapter.lookup(path);
  if (!meta.success && !isNotFound(meta.error)) console.error("lookup failed", path, meta.error);
  const id = meta.success ? meta.data?.Id : undefined;
  if (!id) return;
  const res = await adapter.remove(id);
  if (!res.success && !isNotFound(res.error)) console.error("delete failed", path, res.error);
}

export async function readJson<T>(path: string, fallback: T): Promise<T> {
  const result = await adapter.readByPath(path);
  if (!result.success) {
    if (isNotFound(result.error)) return fallback;
    console.error("read failed", path, result.error);
    throw result.error;
  }
  try {
    return parseJsonPayload(result.data) as T;
  } catch (err) {
    console.error("parse failed", path, (err as Error).message);
    throw new Error("A saved file could not be read.");
  }
}

export interface MutateOptions {
  /** Log prefix, like "roster " (default: none). */
  label?: string;
  /** What counts as "no file yet" on lookup (default isNotFound). */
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

/**
 * Read-modify-write against the latest copy: looks the file up, reads it by
 * id (or starts from nothing), and writes `change`'s text back, creating the
 * file when it's missing. `change` gets the raw payload, or undefined. Writes
 * to one file from this app run one after another.
 */
export function mutateFile(path: string, change: (raw: unknown | undefined) => string, opts: MutateOptions = {}): Promise<void> {
  return oneAtATime(path, () => mutateNow(path, change, opts));
}

async function mutateNow(path: string, change: (raw: unknown | undefined) => string, opts: MutateOptions): Promise<void> {
  const label = opts.label ?? "";
  const notFound = opts.notFound ?? isNotFound;
  const { folder, name } = split(path);
  const attempt = async (retry: boolean): Promise<DriveResult<unknown>> => {
    const meta = await adapter.lookup(path);
    if (!meta.success && !notFound(meta.error)) {
      console.error(`${label}lookup failed`, path, meta.error);
      throw meta.error;
    }
    const id = meta.success ? meta.data?.Id : undefined;
    if (retry && !id) return { success: false, error: { status: 409, message: "A file with that name already exists." } };
    let raw: unknown | undefined;
    if (id) {
      const res = await adapter.readById(id);
      if (!res.success) {
        console.error(`${label}read failed`, path, res.error);
        throw res.error;
      }
      raw = res.data;
    }
    const body = change(raw);
    return id ? adapter.update(id, body) : adapter.create(folder, name, body);
  };
  let write = await attempt(false);
  // Someone created the file after our lookup: build on their copy once, as an update.
  if (!write.success && isConflict(write.error)) write = await attempt(true);
  if (!write.success) {
    console.error(`${label}write failed`, path, write.error);
    throw write.error;
  }
}

export function mutateJson<T>(path: string, fallback: T, change: (current: T) => T): Promise<void> {
  return mutateFile(path, (raw) => JSON.stringify(change(raw === undefined ? fallback : (parseJsonPayload(raw) as T)), null, 2));
}

/** Writes a plain text file (like markdown), creating it or replacing what's there. */
export async function writeText(path: string, text: string): Promise<void> {
  const { folder, name } = split(path);
  const lookup = async () => {
    const meta = await adapter.lookup(path);
    if (!meta.success && !isNotFound(meta.error)) {
      console.error("lookup failed", path, meta.error);
      throw meta.error;
    }
    return meta.success ? meta.data?.Id : undefined;
  };
  const id = await lookup();
  let write = id ? await adapter.update(id, text) : await adapter.create(folder, name, text);
  if (!write.success && !id && isConflict(write.error)) {
    const again = await lookup();
    if (again) write = await adapter.update(again, text);
  }
  if (!write.success) {
    console.error("write failed", path, write.error);
    throw write.error;
  }
}
