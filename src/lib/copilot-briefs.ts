import { CATEGORY_LABEL } from "@/lib/boss-content";
import type { Pressure, RoomCategory } from "@/lib/boss-types";
import { tolerantParse, type ImportErrors } from "@/lib/raid-tree";
import { BRIEF_PATHS, BRIEF_TEXT } from "@/lib/copilot-brief-text";
import type { PartyRead } from "@/lib/party-read";
import { readCompanyFile, type CompanyFile } from "@/lib/company-model";

// Fills the Copilot briefs for the round trip (ADR 0007). Pure. Briefs carry
// no names, votes or why text: Party names are replaced before anything leaves.

/** Each embedded contract file by its path under docs/specs. */
export const BRIEF_FILES: Record<string, string> = {
  [BRIEF_PATHS.draftRaid]: BRIEF_TEXT.draftRaid,
  [BRIEF_PATHS.fixErrors]: BRIEF_TEXT.fixErrors,
  [BRIEF_PATHS.raidSchema]: BRIEF_TEXT.raidSchema,
  [BRIEF_PATHS.nextVignette]: BRIEF_TEXT.nextVignette,
  [BRIEF_PATHS.draftCompanyFile]: BRIEF_TEXT.draftCompanyFile,
  [BRIEF_PATHS.companySchema]: BRIEF_TEXT.companySchema,
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Replaces each name (whole words, any case) with "[person]". */
export function removeNames(text: string, names: string[]): string {
  const list = [...new Set(names.map((n) => n.trim()).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!list.length) return text;
  return text.replace(new RegExp(`(?<![\\p{L}\\p{N}])(${list.map(escape).join("|")})(?![\\p{L}\\p{N}])`, "giu"), "[person]");
}

const dropComments = (s: string) => s.replace(/<!--[\s\S]*?-->\n*/g, "");
// Function replacers: no "$&"-style patterns in pasted text get expanded.
const put = (s: string, key: string, value: string) => s.split(key).join(value);

export interface DraftBriefInput { category: RoomCategory; pressures: Pressure[]; notes: string }

/** The draft-raid brief (x1.1), filled and with the x1.1 schema appended. */
export function fillDraftBrief(input: DraftBriefInput, names: string[]): string {
  const notes = removeNames(input.notes.trim().replace(/\s+/g, " "), names);
  let s = dropComments(BRIEF_TEXT.draftRaid);
  s = put(s, "{{category}}", CATEGORY_LABEL[input.category] ?? input.category);
  s = put(s, "{{pressures}}", input.pressures.length ? input.pressures.join(", ") : "(none chosen)");
  s = put(s, "{{managerNotes}}", notes || "(none)");
  s = put(s, "{{schema:mordecai-raid-1}}", "```json\n" + BRIEF_TEXT.raidSchema.trim() + "\n```");
  return s;
}

/** The fix-errors brief (x1.0) with the validator's issues and the last pasted text. */
export function fillFixBrief(errors: ImportErrors, lastText: string, names: string[]): string {
  const parsed = tolerantParse(lastText);
  const raid = parsed.error === undefined ? JSON.stringify(parsed.value, null, 2) : lastText.replace(/^\uFEFF/, "").replace(/```/g, "").trim();
  const issues = JSON.stringify(errors, null, 2);
  let s = dropComments(BRIEF_TEXT.fixErrors);
  s = put(s, "{{importerrors}}", removeNames(issues, names));
  s = put(s, "{{raid}}", removeNames(raid, names));
  return s;
}

/** The draft-raid brief's structure, reaction, wording and output rules (from "## Structure" up to its schema). */
function draftRaidRules(): string {
  const t = BRIEF_TEXT.draftRaid;
  return t.slice(t.indexOf("## Structure"), t.indexOf("## Schema")).trim();
}

/** The next-vignette brief (x1.1) with the totals-only Party read, the draft-raid rules and the x1.1 Raid schema. */
export function fillNextBrief(packet: PartyRead, categoryOverride: RoomCategory | ""): string {
  let s = dropComments(BRIEF_TEXT.nextVignette);
  s = put(s, "{{partyread}}", JSON.stringify(packet, null, 2));
  s = put(s, "{{categoryOverride}}", categoryOverride ? `use ${CATEGORY_LABEL[categoryOverride] ?? categoryOverride} instead` : "(none: keep the same category)");
  s = put(s, "{{brief:draft-raid-rules}}", draftRaidRules());
  s = put(s, "{{schema:mordecai-raid-1}}", "```json\n" + BRIEF_TEXT.raidSchema.trim() + "\n```");
  return s;
}

/**
 * The draft-company-file brief (x1.0): the company's own leadership documents, as the Company admin pasted
 * them, and the company file schema. The documents go in last, so nothing in them is read as a placeholder.
 */
export function fillCompanyFileBrief(documents: string): string {
  const docs = documents.replace(/\r\n?/g, "\n").trim();
  let s = dropComments(BRIEF_TEXT.draftCompanyFile);
  s = put(s, "{{schema:company-1}}", "```json\n" + BRIEF_TEXT.companySchema.trim() + "\n```");
  return put(s, "{{documents}}", docs || "(none)");
}

export interface CompanyDraft {
  /** The draft to review in the company file screen, or null when there's no model to review. */
  draft: CompanyFile | null;
  /** Every problem in plain words, as every Manager's app reads them on load. */
  problems: string[];
}

/**
 * Reads Copilot's company file draft as pasted back: code fences, a byte-order mark, smart quotes and
 * trailing commas are fine. It is checked by the same reader every Manager's app runs on load; a draft
 * with problems still opens for review, so the Company admin can fix it, but one with no model can't.
 */
export function readCompanyDraft(text: string): CompanyDraft {
  const parsed = tolerantParse(text);
  if (parsed.error !== undefined) return { draft: null, problems: ["This isn't readable JSON. Paste only the company file, from { to }."] };
  const read = readCompanyFile(parsed.value);
  if (read.ok) return { draft: read.file, problems: [] };
  const v = parsed.value as { model?: unknown } | null;
  const reviewable = !!v && typeof v === "object" && !Array.isArray(v) && !!v.model && typeof v.model === "object" && !Array.isArray(v.model);
  return { draft: reviewable ? (v as CompanyFile) : null, problems: read.problems };
}
