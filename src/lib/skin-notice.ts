import type { LeftOutSkin } from "@/lib/company-model";
import type { CompanyLoad } from "@/lib/company-store";
import { listOf } from "@/lib/text";

// What a Manager is told when the app left out a Skin their company offers (out of date after an app update,
// or with a problem: company-model/company-file.ts decides which), and so can't be picked. Only the Company admin
// sees the file's problems (the /company screen), so this short notice names the Skin and says who to ask.
// The decision is a pure function of the load and what the Manager dismissed; a dismissal is for one Skin in one
// version of the company file, so the notice comes back when a different Skin is left out or the file changes.

/** The notice to show: the Skins left out, the Skin the Manager is on instead, and the dismissal keys that hide it. */
export interface SkinNotice {
  skins: LeftOutSkin[];
  /** The name of the Skin the Manager is on. */
  on: string;
  /** One for each Skin named, to pass to dismissSkinNotice. */
  keys: string[];
}

/** Where this browser keeps the dismissals: the browser's own in the app, a stand-in in tests/gen/company-store.ts. */
export type NoticeStorage = Pick<Storage, "getItem" | "setItem"> | null;

// Kept in this browser only, like the new-version notice's dismissal (src/lib/update-check.ts).
const DISMISSED_KEY = "mordecai.skinNoticeDismissed";
/** The most dismissals kept: the latest ones, so old file versions don't pile up. */
const KEEP = 50;

const keyOf = (fileVersion: string, skin: LeftOutSkin) => `${fileVersion}:${skin.id}`;

/** The notice for a load, or null when no Skin was left out or each one left out was dismissed for this file version. */
export function skinNotice(load: Extract<CompanyLoad, { status: "ready" }>, dismissed: readonly string[]): SkinNotice | null {
  const skins = load.leftOut.filter((s) => !dismissed.includes(keyOf(load.fileVersion, s)));
  return skins.length ? { skins, on: load.skin.name, keys: skins.map((s) => keyOf(load.fileVersion, s)) } : null;
}

/**
 * The Skins left out, as a sentence names them: `<lead>Skin "A"`, `<lead>Skins "A" and "B"`. A Skin with no name to
 * show (see LeftOutSkin) is "one of your company's Skins"; with one of those in the list, each Skin is named in
 * full and the lead is left off.
 */
export function skinsNamed(skins: readonly LeftOutSkin[], lead = ""): string {
  const names = skins.map((s) => (s.name === null ? null : `"${s.name}"`));
  if (names.every((n) => n !== null)) return `${lead}${skins.length > 1 ? "Skins" : "Skin"} ${listOf(names)}`;
  return listOf(names.map((n) => (n === null ? "one of your company's Skins" : `the Skin ${n}`)));
}

/** The notice's sentence. Skin names are words only (see LeftOutSkin), and shown as text, never as markup. */
export function skinNoticeText(notice: SkinNotice, product: string): string {
  const many = notice.skins.length > 1;
  const named = skinsNamed(notice.skins, "Your company's ");
  const subject = named[0]!.toUpperCase() + named.slice(1);
  return `${subject} ${many ? "are" : "is"} out of date or ${many ? "have" : "has"} a problem, so ${product} left ${many ? "them" : "it"} out. You're on ${notice.on}. Ask your Company admin to update ${many ? "them" : "it"}.`;
}

/** The dismissal keys this browser kept; none when storage is off or holds anything but a list of text. */
export function dismissedSkinNotices(storage: NoticeStorage): string[] {
  try {
    const v = JSON.parse(storage?.getItem(DISMISSED_KEY) || "[]") as unknown;
    return Array.isArray(v) ? v.filter((k): k is string => typeof k === "string") : [];
  } catch {
    return [];
  }
}

/** Remembers the dismissals in this browser, after the earlier ones. A full or refusing storage keeps nothing, silently. */
export function dismissSkinNotice(storage: NoticeStorage, keys: readonly string[]): void {
  try {
    storage?.setItem(DISMISSED_KEY, JSON.stringify([...dismissedSkinNotices(storage), ...keys].slice(-KEEP)));
  } catch {
    // The notice is gone for this visit either way.
  }
}
