// The one parser for a file id the app hands back: a plain drive item id (the Manager's own OneDrive), or
// "<driveId>.<itemId>", the FileLocator form, whose drive must look like a Graph drive id (b!...). Everything
// else is refused before any request (docs/specs/local-route.md, section 16).
import { BadParameter } from "./handler.ts";

export const DRIVE_ID = /^b![A-Za-z0-9_-]{20,}$/;
const ITEM_ID = /^[A-Za-z0-9!_-]{1,256}$/;

export interface FileId {
  /** Absent for an item in the Manager's own drive (/me/drive). */
  driveId?: string;
  itemId: string;
}

export function parseFileId(raw: unknown, param = "id"): FileId {
  if (typeof raw !== "string") throw new BadParameter(param);
  const dot = raw.indexOf(".");
  if (dot === -1) {
    if (!ITEM_ID.test(raw)) throw new BadParameter(param);
    return { itemId: raw };
  }
  const driveId = raw.slice(0, dot);
  const itemId = raw.slice(dot + 1);
  if (!DRIVE_ID.test(driveId) || !ITEM_ID.test(itemId)) throw new BadParameter(param);
  return { driveId, itemId };
}
