import { OneDriveforBusinessService, SharePointService } from "../../generated";
import type { FileReadOptions, Files } from "@/lib/wire-shapes";

// The Microsoft 365 route's Files Adapter (CMR, spec #94): the Files Interface (src/lib/wire-shapes.ts) over the OneDrive for
// Business and SharePoint connectors. It takes its connector calls as an injected record in the connector's result shape (the
// generated clients by default; the memory drive and the memory SharePoint library in the logic suites) and keeps the call
// sequences main made (tests/gen/lib/fixtures/drive-calls.ts and files-calls.ts record them). It owns what a connector failure
// means for a file: the general "missing" rule, and the roster files' status-only rule as the read and open option. It turns what
// the content operations hand back into text. The version is the item id, which nothing checks, so the last writer wins
// (versionedWrites: false). It imports only the generated clients and the wire Module (tests/lint/check.mjs, rule 8).

/** A connector operation's answer. */
export interface DriveResult<T> {
  success: boolean;
  data?: T;
  error?: unknown;
}

/** What the metadata operation answers: the item id and the file locator, which carries the drive id. */
export interface DriveFileMeta {
  Id?: string;
  FileLocator?: string;
}

/** The six file operations of the OneDrive for Business connector, in its result shape. */
export interface DriveAdapter {
  readByPath(path: string): Promise<DriveResult<unknown>>;
  lookup(path: string): Promise<DriveResult<DriveFileMeta>>;
  readById(id: string): Promise<DriveResult<unknown>>;
  create(folder: string, name: string, body: string): Promise<DriveResult<unknown>>;
  update(id: string, body: string): Promise<DriveResult<unknown>>;
  remove(id: string): Promise<DriveResult<unknown>>;
}

/**
 * Files in a SharePoint document library: the company file. Managers may only read it; only the Company admin's editor writes it,
 * as the person who owns the location.
 */
export interface SharePointFiles {
  /** A file's content by its site address and its path within the site. */
  readByPath(site: string, path: string): Promise<DriveResult<unknown>>;
  /** Replaces a file's content by site and path, creating the file when it isn't there yet. */
  writeByPath(site: string, path: string, body: string): Promise<DriveResult<unknown>>;
}

const connectorDrive: DriveAdapter = {
  readByPath: (path) => OneDriveforBusinessService.GetFileContentByPath(path, false),
  lookup: (path) => OneDriveforBusinessService.GetFileMetadataByPath(path),
  readById: (id) => OneDriveforBusinessService.GetFileContent(id, false),
  create: (folder, name, body) => OneDriveforBusinessService.CreateFile(folder, name, body),
  update: (id, body) => OneDriveforBusinessService.UpdateFile(id, body),
  remove: (id) => OneDriveforBusinessService.DeleteFile(id),
};

const connectorSharePoint: SharePointFiles = {
  readByPath: (site, path) => SharePointService.GetFileContentByPath(site, path, false),
  // Looked up by site and path, then updated by site and item id; a missing file is created in its folder.
  async writeByPath(site, path, body) {
    const meta = await SharePointService.GetFileMetadataByPath(site, path);
    const id = meta.success ? meta.data?.Id : undefined;
    if (id) return SharePointService.UpdateFile(site, id, body);
    if (meta.success || !isMissing(meta.error)) return { success: false, error: meta.error };
    const { folder, name } = split(path);
    return SharePointService.CreateFile(site, folder, name, body);
  },
};

/* ---------- Decoding the connector's shapes ---------- */

function decodeBase64Utf8(b64: string): string {
  const bin = atob(b64);
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/**
 * A file's text from any shape the file-content operations hand back: bytes (how OneDrive serves a .json file), base64 text,
 * plain text, a { $content } envelope, or JSON the connector already parsed (as pretty JSON text). Anything else is "".
 */
function fileText(raw: unknown): string {
  if (raw instanceof ArrayBuffer) return fileText(new Uint8Array(raw));
  if (ArrayBuffer.isView(raw)) return new TextDecoder().decode(new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength));
  if (raw && typeof raw === "object") {
    const envelope = raw as Record<string, unknown>;
    return typeof envelope.$content === "string" ? fileText(envelope.$content) : JSON.stringify(raw, null, 2);
  }
  if (typeof raw !== "string") return "";
  const text = raw.replace(/^\uFEFF/, "");
  const compact = text.trim();
  // Plain text has spaces or punctuation; base64 never does.
  if (compact.length >= 8 && /^[A-Za-z0-9+/]+={0,2}$/.test(compact)) {
    try {
      return decodeBase64Utf8(compact).replace(/^\uFEFF/, "");
    } catch {
      return text;
    }
  }
  return text;
}

/* ---------- What a connector failure means ---------- */

/**
 * The general rule for a missing file: a 404 status, or a message that says so. The Drive Module hands it on to its callers as
 * isNotFound, for the failures in its own results (one rule in one place).
 */
export function isMissing(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const { status, message } = error as Record<string, unknown>;
  return status === 404 || (typeof message === "string" && /\b404\b|not\s*found/i.test(message));
}

/** The roster files' rule for a missing file: only an explicit 404 status. */
const isStatus404 = (error: unknown): boolean => !!error && typeof error === "object" && (error as { status?: unknown }).status === 404;

const missingBy = (options?: FileReadOptions) => (options?.roster ? isStatus404 : isMissing);

/** A create that lost a race: a file with that name is there. */
function isConflict(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const { status, code, message } = error as Record<string, unknown>;
  return status === 409 || code === "nameAlreadyExists" || (typeof message === "string" && /nameAlreadyExists/i.test(message));
}

/** A path's folder and file name, as the connector's create takes them. */
const split = (path: string) => ({ folder: path.slice(0, path.lastIndexOf("/")), name: path.slice(path.lastIndexOf("/") + 1) });

/**
 * The CMR Files Adapter over a record of connector calls: the OneDrive for Business port and the SharePoint port, in the
 * connector's result shape. The defaults are the generated clients; the logic suites pass the memory drive.
 */
export function createFiles(drive: DriveAdapter = connectorDrive, sharePoint: SharePointFiles = connectorSharePoint): Files {
  /** A file's item id by its path, or "" when it is missing (by `missing`) or the lookup names no id. Any other failure is thrown. */
  const itemId = async (path: string, missing: (error: unknown) => boolean): Promise<string> => {
    const meta = await drive.lookup(path);
    if (meta.success) return meta.data?.Id ?? "";
    if (missing(meta.error)) return "";
    throw meta.error;
  };
  return {
    capabilities: { versionedWrites: false },
    async read(path, options) {
      const res = await drive.readByPath(path);
      if (res.success) return fileText(res.data);
      if (missingBy(options)(res.error)) return null;
      throw res.error;
    },
    async open(path, options) {
      const id = await itemId(path, missingBy(options));
      if (!id) return null;
      const res = await drive.readById(id);
      if (!res.success) throw res.error;
      return { text: fileText(res.data), version: id };
    },
    async write(path, text, expect) {
      const { folder, name } = split(path);
      if (expect === "absent") {
        const made = await drive.create(folder, name, text);
        if (made.success) return "done";
        if (isConflict(made.error)) return "exists";
        throw made.error;
      }
      if (expect !== "any") {
        // The version is the item id, and nothing checks it: the last writer wins.
        const saved = await drive.update(expect.version, text);
        if (saved.success) return "done";
        throw saved.error;
      }
      const id = await itemId(path, isMissing);
      let saved = id ? await drive.update(id, text) : await drive.create(folder, name, text);
      // The file appeared between the lookup and the create: replace it by its id instead.
      if (!saved.success && !id && isConflict(saved.error)) {
        const again = await itemId(path, isMissing);
        if (again) saved = await drive.update(again, text);
      }
      if (saved.success) return "done";
      throw saved.error;
    },
    async remove(path) {
      const id = await itemId(path, isMissing);
      if (!id) return;
      const gone = await drive.remove(id);
      if (gone.success || isMissing(gone.error)) return;
      throw gone.error;
    },
    async locate(path) {
      const meta = await drive.lookup(path);
      if (!meta.success) {
        if (isMissing(meta.error)) return null;
        throw meta.error;
      }
      return meta.data?.Id ? { id: meta.data.Id, drive: meta.data.FileLocator ?? "" } : null;
    },
    async readSharePoint(site, path) {
      const res = await sharePoint.readByPath(site, path);
      if (res.success) return fileText(res.data);
      if (isMissing(res.error)) return null;
      throw res.error;
    },
    async writeSharePoint(site, path, text) {
      const saved = await sharePoint.writeByPath(site, path, text);
      if (!saved.success) throw saved.error;
    },
  };
}
