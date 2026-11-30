import { deleteFile, mutateJson, readJson } from "@/lib/drive";
import { newId } from "@/lib/manager-notes";

// Guild badge photos. Each uploaded photo is kept as its own small file in the
// manager's OneDrive (guilds.json stores only a reference), read back as a
// data: URL because that's the only image source the player shows. The photo
// is read on the device and stored as-is: the app doesn't redraw images.

export const BADGE_FOLDER = "/Team Strengths Tracker/guild-badges";
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const MAX_DATA_URL_CHARS = Math.ceil((MAX_PHOTO_BYTES * 4) / 3) + 64;
const ACCEPTED = ["image/png", "image/jpeg", "image/webp", "image/gif"];
export const BADGE_ACCEPT = ACCEPTED.join(",");

export class BadgeImageError extends Error {}

const SAFE_DATA_URL = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/;
const PHOTO_ID = /^[a-z0-9]{6,32}$/;

export function isSafeBadgeImage(url: string): boolean {
  return url.length <= MAX_DATA_URL_CHARS && SAFE_DATA_URL.test(url);
}

export function isPhotoId(id: string): boolean {
  return PHOTO_ID.test(id);
}

const photoPath = (id: string) => `${BADGE_FOLDER}/${id}.json`;

/** Reads a picked image as a data: URL for preview, after checking type and size. */
export function readPhoto(file: File): Promise<string> {
  if (!ACCEPTED.includes(file.type)) return Promise.reject(new BadgeImageError("Choose a PNG, JPEG, WebP or GIF image."));
  if (file.size > MAX_PHOTO_BYTES) {
    return Promise.reject(new BadgeImageError("That image is larger than 2 MB. Use a smaller photo or logo, or crop it first."));
  }
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const url = String(r.result);
      if (isSafeBadgeImage(url)) resolve(url);
      else reject(new BadgeImageError("Couldn't read that image. Try another file."));
    };
    r.onerror = () => reject(new BadgeImageError("Couldn't read that image. Try another file."));
    r.readAsDataURL(file);
  });
}

/** Saves a previewed photo to OneDrive and returns the badge reference to store. */
export async function savePhoto(dataUrl: string): Promise<string> {
  if (!isSafeBadgeImage(dataUrl)) throw new BadgeImageError("That image can't be used.");
  const id = newId().toLowerCase().replace(/[^a-z0-9]/g, "");
  await mutateJson<unknown>(photoPath(id), {}, () => ({ version: 1, dataUrl }));
  return `file:${id}`;
}

export async function fetchPhoto(id: string): Promise<string | null> {
  if (!isPhotoId(id)) return null;
  const raw = await readJson<{ dataUrl?: unknown } | null>(photoPath(id), null);
  const url = raw && typeof raw.dataUrl === "string" ? raw.dataUrl : "";
  return isSafeBadgeImage(url) ? url : null;
}

/** Best effort: removes a photo file that's no longer used. */
export async function deletePhoto(id: string): Promise<void> {
  if (!isPhotoId(id)) return;
  try {
    await deleteFile(photoPath(id));
  } catch (err) {
    console.error("badge photo cleanup failed", err);
  }
}

/**
 * Turns a badge chosen in the picker into what's stored: an uploaded photo
 * preview ("img:") is saved to OneDrive first and becomes "file:<id>".
 */
export async function persistBadge(badge: string): Promise<string> {
  return badge.startsWith("img:") ? savePhoto(badge.slice(4)) : badge;
}
