import { readCompanyFile, runOnCompanyModel, type CompanyFile, type CompanyFileRead, type CompanyModel, type LeftOutSkin } from "@/lib/company-model";
import { siteUrl } from "@/lib/boss-sources";
import { isNotFound, lookupFile, mutateJson, readFile, readJson, readSharePointFile, writeSharePointFile, writeText } from "@/lib/drive";
import { SETTINGS_PATH } from "@/lib/insights-store";
import { payloadText } from "@/lib/payload";
import { ROSTER_PATH } from "@/lib/roster";
import { builtInSkin, knowCompanySkins, productName, runOnSkin, type Skin } from "@/lib/skin";
import { PLAIN } from "@/lib/skins";
import { fingerprint } from "@/lib/text";

// Where a Manager's company file comes from. The Company admin keeps it in a SharePoint location they
// own, read-only for Managers (set up by hand, ADR 0005). Each Manager's settings file records that
// location once; the last good copy is kept in the Manager's own folder, so the app still starts when
// SharePoint can't be reached. A file with problems never replaces the last good copy, and a problem in a
// company's own Skin costs the Manager that Skin, never the company's model. The Manager's Skin is read with
// it: their choice, kept in the same settings file so it follows them, among the Skins the company file offers.

export interface CompanyLocation {
  /** The SharePoint site's address, like https://contoso.sharepoint.com/sites/leadership. */
  site: string;
  /** The file's path within the site, like /Shared Documents/Mordecai/company.json. */
  path: string;
}

/** The last good copy of the company file, in the Manager's own folder. */
export const LAST_GOOD_PATH = "/Team Strengths Tracker/company-file.json";

export type CompanyLoad =
  | {
      status: "ready";
      file: CompanyFile;
      model: CompanyModel;
      /** Where the model came from: SharePoint, or the last good copy when SharePoint's can't be used. */
      from: "SharePoint" | "last good copy";
      /**
       * In plain words, the problems that kept SharePoint's copy, or some of the company's own Skins, from
       * being used; none when the app runs on all of SharePoint's copy.
       */
      problems: string[];
      /** The Skin the Manager sees: their choice when the company offers it, else the company's default. */
      skin: Skin;
      /** The Skins the Manager may pick from: the company's allowed ones, and the plain Skin. */
      skins: Skin[];
      /**
       * The company's own Skins the file allows that the app left out (out of date, or with a problem), so the
       * Manager can't pick them; empty when none, and when the app ran on a whole copy that still has them.
       */
      leftOut: LeftOutSkin[];
      /** A fingerprint of the text of the file the app ran on: another edit of the file is another version. */
      fileVersion: string;
    }
  | {
      /** No company file has ever loaded: the Manager sees the setup screen. */
      status: "setup";
      /** The recorded location, or null when none is recorded yet. */
      location: CompanyLocation | null;
      /** What's missing, as one sentence for the Manager. */
      missing: string;
      /** The file's problems in plain words, when it was read but can't be used. */
      problems: string[];
    };

const asText = (raw: unknown): string =>
  raw && typeof raw === "object" && !ArrayBuffer.isView(raw) && !(raw instanceof ArrayBuffer) && typeof (raw as { $content?: unknown }).$content !== "string"
    ? JSON.stringify(raw, null, 2)
    : payloadText(raw);

/**
 * Where Microsoft keeps Microsoft's company file. Managers who used the app before company files are
 * pointed here on their first run after the update. The owner sets the real site and path.
 */
export const MICROSOFT_LOCATION: CompanyLocation = {
  // wording-ok: Microsoft's location, recorded for its Managers' first run (ADR 0012); never shown
  site: "https://microsoft.sharepoint.com/sites/mordecai",
  // wording-ok: the file's name at that location
  path: "/Shared Documents/microsoft.company.json",
};

const saveLocation = (company: CompanyLocation) => mutateJson<Record<string, unknown>>(SETTINGS_PATH, {}, (cur) => ({ ...cur, company }));

/**
 * Records where the company file is, from what the Manager pasted on the setup screen. Returns "" once
 * saved, or what's wrong in plain words (nothing is saved then).
 */
export async function recordCompanyLocation(siteInput: string, pathInput: string): Promise<string> {
  const site = siteUrl(siteInput);
  if (!site) return "Paste the site's link, like https://contoso.sharepoint.com/sites/your-site.";
  const path = pathInput.trim();
  if (!/^\/.+\.json$/i.test(path) || path.length > 300) return "Give the file's path within the site, like /Shared Documents/company.json.";
  await saveLocation({ site, path });
  return "";
}

/** A location as the settings file holds it, or null when it holds none (or something else). */
function locationOf(v: unknown): CompanyLocation | null {
  if (!v || typeof v !== "object") return null;
  const { site, path } = v as Record<string, unknown>;
  return typeof site === "string" && site && typeof path === "string" && path ? { site, path } : null;
}

const setup = (location: CompanyLocation | null, missing: string, problems: string[] = []): CompanyLoad => ({ status: "setup", location, missing, problems });

/**
 * Loads the company file and makes its model the one the app runs on: SharePoint's copy when it can be
 * read and has no problems (kept as the new last good copy), else the last good copy. When neither reads
 * whole, a copy whose only problems are in the company's own Skins runs without those Skins (SharePoint's
 * first), so an app update that makes a company Skin out of date never locks its Managers out; that copy
 * is never kept. With none, the Manager gets the setup screen, saying what's missing.
 */
export async function loadCompany(): Promise<CompanyLoad> {
  const settings = await readJson<Record<string, unknown> | null>(SETTINGS_PATH, null);
  let location = locationOf(settings?.company);
  // Before company files the app ran only at Microsoft: a Manager who already has settings or a Party
  // is a Microsoft Manager, pointed to Microsoft's file once.
  if (!location && (settings || (await lookupFile(ROSTER_PATH)).success)) {
    location = MICROSOFT_LOCATION;
    await saveLocation(location);
  }
  if (!location) return setup(null, `${productName()} doesn't know where your company file is yet. Ask your Company admin for its SharePoint site and file path.`);
  const [res, saved] = await Promise.all([readSharePointFile(location.site, location.path), readFile(LAST_GOOD_PATH)]);
  const savedText = saved.success ? asText(saved.data) : "";
  let problems: string[] = [];
  let fresh: CompanyFileRead | null = null;
  let freshText = "";
  if (res.success) {
    freshText = asText(res.data);
    fresh = readCompanyFile(freshText);
    if (fresh.ok) {
      if (freshText !== savedText) await writeText(LAST_GOOD_PATH, freshText);
      return ready(fresh.file, fresh.model, "SharePoint", [], settings?.skin, freshText);
    }
    problems = fresh.problems;
  }
  const copy = readCompanyFile(savedText);
  if (copy.ok) return ready(copy.file, copy.model, "last good copy", problems, settings?.skin, savedText);
  // Neither copy reads whole. A Skin is never worth the company's model: a copy whose only problems are in its
  // own Skins runs without them, its problems listed, and is never kept as the last good copy.
  const sharePoints = fresh?.ok === false ? fresh.withoutBrokenSkins : undefined;
  if (sharePoints) return ready(sharePoints.file, sharePoints.model, "SharePoint", problems, settings?.skin, freshText, sharePoints.leftOut);
  if (copy.withoutBrokenSkins)
    return ready(copy.withoutBrokenSkins.file, copy.withoutBrokenSkins.model, "last good copy", [...new Set([...problems, ...copy.problems])], settings?.skin, savedText, copy.withoutBrokenSkins.leftOut);
  if (problems.length) return setup(location, `Your company file has problems, so ${productName()} can't start from it yet. Send these to your Company admin:`, problems);
  if (isNotFound(res.error)) return setup(location, `There's no company file at ${location.path} on ${location.site}. Check the site and path with your Company admin.`);
  return setup(location, `${productName()} couldn't reach SharePoint to read your company file, and has no earlier copy to start from. Try again in a moment.`);
}

/** The location recorded in the Manager's settings file, or null when none is recorded. */
export async function recordedCompanyLocation(): Promise<CompanyLocation | null> {
  const settings = await readJson<Record<string, unknown> | null>(SETTINGS_PATH, null);
  return locationOf(settings?.company);
}

export type CompanyFileOpen =
  /** The file as it is, for editing: it may not match the format yet, and `problems` says where. */
  | { status: "opened"; draft: CompanyFile; problems: string[] }
  /** Nothing to edit: why, in one sentence. */
  | { status: "unavailable"; problem: string };

/**
 * Opens the company file for the Company admin's editor. A file with problems still opens, listing them
 * as every app reads them on load, so the Company admin can fix it; a file that isn't a JSON object can't.
 */
export async function openCompanyFile(location: CompanyLocation): Promise<CompanyFileOpen> {
  const res = await readSharePointFile(location.site, location.path);
  if (!res.success) {
    if (isNotFound(res.error)) return { status: "unavailable", problem: `There's no company file at ${location.path} on ${location.site}. Check the site and path.` };
    return { status: "unavailable", problem: `${productName()} couldn't reach SharePoint to open the company file. Try again in a moment.` };
  }
  const text = asText(res.data);
  const read = readCompanyFile(text);
  if (read.ok) return { status: "opened", draft: read.file, problems: [] };
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    raw = null;
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { status: "unavailable", problem: read.problems[0] };
  return { status: "opened", draft: raw as CompanyFile, problems: read.problems };
}

export type CompanyFileSave ={ saved: true } | { saved: false; problems: string[] };

/**
 * The Company admin's save: checks the edited file with the same reader every app runs on load, and
 * writes it to its SharePoint location only when it has no problems. Managers' apps read it on their next
 * start.
 */
export async function saveCompanyFile(location: CompanyLocation, draft: unknown): Promise<CompanyFileSave> {
  const read = readCompanyFile(draft);
  if (!read.ok) return { saved: false, problems: read.problems };
  const res = await writeSharePointFile(location.site, location.path, `${JSON.stringify(draft, null, 2)}\n`);
  if (res.success) return { saved: true };
  console.error("company file save failed", res.error);
  return { saved: false, problems: [`${productName()} couldn't save the company file to SharePoint. Check that you can edit the file there, then try again.`] };
}

/**
 * The Skins a company's Managers may pick from: its allowed Skins, in order, each one built into the app or
 * one the file defines (its `skins`, checked when the file was read), and the plain Skin. An allowed id with
 * neither is never offered.
 */
export function skinChoices(file: CompanyFile): Skin[] {
  const skin = (id: string) => builtInSkin(id) ?? file.skins?.find((s) => s.id === id);
  const allowed = file.allowedSkins.map(skin).filter((s): s is Skin => !!s);
  return allowed.includes(PLAIN) ? allowed : [...allowed, PLAIN];
}

/** The Manager's saved choice when the company offers it, else the company's default, else the plain Skin. */
function skinFor(file: CompanyFile, saved: unknown): Skin {
  const choices = skinChoices(file);
  return choices.find((s) => s.id === saved) ?? choices.find((s) => s.id === file.defaultSkin) ?? PLAIN;
}

/**
 * The Manager picks a Skin: it's kept in their settings file (so it follows them to every device and
 * survives a reload) and the app runs on it at once. Returns the Skin, or null when the company file
 * doesn't offer it (nothing is written then).
 */
export async function chooseSkin(file: CompanyFile, id: string): Promise<Skin | null> {
  const skin = skinChoices(file).find((s) => s.id === id);
  if (!skin) return null;
  await mutateJson<Record<string, unknown>>(SETTINGS_PATH, {}, (cur) => ({ ...cur, skin: skin.id }));
  runOnSkin(skin);
  return skin;
}

function ready(file: CompanyFile, model: CompanyModel, from: "SharePoint" | "last good copy", problems: string[], saved: unknown, fileText: string, leftOut: LeftOutSkin[] = []): CompanyLoad {
  runOnCompanyModel(model);
  knowCompanySkins(file.skins ?? []);
  const skin = skinFor(file, saved);
  runOnSkin(skin);
  return { status: "ready", file, model, from, problems, skin, skins: skinChoices(file), leftOut, fileVersion: fingerprint(fileText) };
}
