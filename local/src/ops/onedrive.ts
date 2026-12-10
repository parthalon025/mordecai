// OneDrive for Business operations over the Manager's own drive (/me/drive). Paths are validated and each segment
// percent-encoded; a missing file keeps Graph's 404, which the app reads as "no file yet" (docs/specs/local-route.md,
// section 16). Files are read by path here; the id-based reads and the writes follow in their own slice.
import { seg } from "../graph.ts";
import { BadParameter, base64, ok, type Handler } from "./handler.ts";

const MAX_PATH = 1024;
const META_SELECT = "id,name,size,eTag,lastModifiedDateTime,file,folder,parentReference";

/** A drive path ("/folder/file.json") as encoded segments; refuses "..", ".", empty segments, backslashes and control characters. */
export function drivePath(raw: unknown, param = "path"): { encoded: string; name: string } {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.length > MAX_PATH || /[\\\p{Cc}]/u.test(raw)) throw new BadParameter(param);
  const parts = raw.slice(1).split("/");
  if (parts.some((p) => p === "" || p === "." || p === "..")) throw new BadParameter(param);
  return { encoded: parts.map(seg).join("/"), name: parts[parts.length - 1]! };
}

interface DriveItem {
  id?: string;
  name?: string;
  size?: number;
  eTag?: string;
  lastModifiedDateTime?: string;
  file?: { mimeType?: string };
  folder?: unknown;
  parentReference?: { driveId?: string };
}

/** The connector's BlobMetadata from a driveItem; FileLocator is "<driveId>.<itemId>". */
export function blobMetadata(item: DriveItem, path: string): Record<string, unknown> {
  const name = item.name ?? "";
  const dot = name.lastIndexOf(".");
  const driveId = item.parentReference?.driveId;
  return {
    Id: item.id,
    Name: name,
    NameNoExt: dot > 0 ? name.slice(0, dot) : name,
    DisplayName: name,
    Path: path,
    LastModified: item.lastModifiedDateTime,
    Size: item.size,
    MediaType: item.file?.mimeType,
    IsFolder: !!item.folder,
    ETag: item.eTag,
    FileLocator: driveId && item.id ? `${driveId}.${item.id}` : undefined,
  };
}

export const getFileContentByPath: Handler = async (params, ctx) => {
  const { encoded, name } = drivePath(params.path);
  const res = ok(await ctx.graph.request({ method: "GET", path: `/me/drive/root:/${encoded}:/content`, expect: "bytes", safeToRepeat: true }));
  return { success: true, bytes: base64(res.bytes ?? new Uint8Array()), fileName: name };
};

export const getFileMetadataByPath: Handler = async (params, ctx) => {
  const { encoded } = drivePath(params.path);
  const res = ok(await ctx.graph.request({ method: "GET", path: `/me/drive/root:/${encoded}`, query: { $select: META_SELECT }, expect: "json", safeToRepeat: true }));
  return { success: true, data: blobMetadata((res.json ?? {}) as DriveItem, params.path as string) };
};
