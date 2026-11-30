import { ExcelOnline_Business_Service, SharePointService } from "../../generated";
import { lookupFile } from "@/lib/drive";
import { themeFrom, ALL_THEMES } from "@/lib/boss-engine";
import { FORM_QUESTIONS, OLD_FORM_QUESTIONS } from "@/lib/boss-content";
import { optionalAnswers } from "@/lib/boss-forms";
import type { ApproachId, RawResponse, Session, TotalsRow } from "@/lib/boss-types";
import type { VoteSource } from "@/lib/boss-store";
import { DOMAINS, type Domain } from "@/lib/roster";

// Vote sources other than Microsoft Forms' response numbers: the form's live
// Excel workbook and a SharePoint Loadouts list. Each normalizes to RawResponse.
// Plus the shared Bestiary list, which holds totals rows only.

export interface SourceRead {
  found: RawResponse[];
  cursor: number;
  gaps: string[];
}

export class SourceError extends Error {
  constructor(
    message: string,
    readonly connection: "Excel Online (Business)" | "SharePoint" | "OneDrive for Business",
  ) {
    super(message);
  }
}

const o = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

function rowsOf(data: unknown): Record<string, unknown>[] {
  const list = Array.isArray(data) ? data : Array.isArray(o(data).value) ? (o(data).value as unknown[]) : null;
  if (!list) throw new Error("Unexpected rows response.");
  return list.map((r) => {
    const row = o(r);
    const nested = o(row.dynamicProperties);
    return { ...nested, ...row };
  });
}

const approach = (v: unknown): ApproachId | null => {
  const s = typeof v === "string" ? v : typeof o(v).Value === "string" ? String(o(v).Value) : "";
  const m = /^([ABCD])\b/.exec(s.trim());
  return m ? (m[1] as ApproachId) : null;
};
const choice = (v: unknown): string => (typeof v === "string" ? v : typeof o(v).Value === "string" ? String(o(v).Value) : "");
const iso = (v: unknown): string => {
  if (typeof v === "number" && Number.isFinite(v)) return new Date(Math.round((v - 25569) * 86_400_000)).toISOString(); // Excel serial date
  const t = Date.parse(String(v ?? ""));
  return Number.isFinite(t) ? new Date(t).toISOString() : "";
};

/* ---------- Excel: the form's live workbook ---------- */

export const EXCEL_COLUMNS = { id: "ID", completed: "Completion time", email: "Email" } as const;

/** Find the workbook in the manager's OneDrive by path, and its one table. */
export async function findWorkbook(path: string, driveOverride = ""): Promise<{ file: string; drive: string; table: string }> {
  const clean = path.trim().startsWith("/") ? path.trim() : `/${path.trim()}`;
  const meta = await lookupFile(clean);
  if (!meta.success || !meta.data?.Id) throw new SourceError("OneDrive couldn't find that workbook. Check the path, like /Boss Rooms votes.xlsx.", "OneDrive for Business");
  const file = meta.data.Id;
  const drive = driveOverride.trim() || (/b![A-Za-z0-9_-]{20,}/.exec(`${meta.data.FileLocator ?? ""} ${file}`)?.[0] ?? "");
  if (!drive) throw new SourceError("Mordecai couldn't work out which OneDrive holds the workbook. Paste the drive ID under Advanced.", "OneDrive for Business");
  return { file, drive, table: await firstTable(drive, file) };
}

export async function firstTable(drive: string, file: string): Promise<string> {
  const t = await ExcelOnline_Business_Service.GetTables("me", drive, file);
  if (!t.success) throw new SourceError("Excel couldn't open the workbook. Check that you can edit it, then reconnect Excel Online (Business).", "Excel Online (Business)");
  const list = rowsOf(t.data);
  const names = list.map((x) => String(x.Name ?? x.name ?? x.Id ?? x.id ?? "")).filter(Boolean);
  if (names.length !== 1) throw new SourceError(names.length ? "The workbook has more than one table. Keep only the form's responses table." : "The workbook has no table. Open the form's responses in Excel once so Forms creates it.", "Excel Online (Business)");
  return names[0];
}

export function normalizeExcelRow(row: Record<string, unknown>): RawResponse {
  const want = Number(row[FORM_QUESTIONS.want]);
  return {
    source: "excel",
    ref: String(row[EXCEL_COLUMNS.id] ?? ""),
    voter: String(row[EXCEL_COLUMNS.email] ?? "").trim().toLowerCase(),
    submitted: iso(row[EXCEL_COLUMNS.completed]),
    picks: [themeFrom(row[FORM_QUESTIONS.first]), themeFrom(row[FORM_QUESTIONS.second]), themeFrom(row[FORM_QUESTIONS.third])],
    why: typeof row[FORM_QUESTIONS.why] === "string" ? String(row[FORM_QUESTIONS.why]).slice(0, 300) : "",
    want: Number.isInteger(want) && want >= 1 && want <= 5 ? want : null,
    most: approach(row[FORM_QUESTIONS.most] ?? row[OLD_FORM_QUESTIONS.most]),
    least: approach(row[FORM_QUESTIONS.least] ?? row[OLD_FORM_QUESTIONS.least]),
    ...optionalAnswers((q) => row[FORM_QUESTIONS[q]], (q) => FORM_QUESTIONS[q] in row),
  };
}

/** Columns the workbook must have (the template's exact titles). */
export function missingExcelColumns(row: Record<string, unknown>): string[] {
  return [EXCEL_COLUMNS.id, EXCEL_COLUMNS.completed, EXCEL_COLUMNS.email, FORM_QUESTIONS.first, FORM_QUESTIONS.second, FORM_QUESTIONS.third, FORM_QUESTIONS.why].filter((c) => !(c in row));
}

export async function checkWorkbook(src: { drive: string; file: string; table: string }): Promise<{ rows: number; missing: string[] }> {
  const r = await ExcelOnline_Business_Service.GetItems("me", src.drive, src.file, src.table, undefined, undefined, 1, 0, undefined, undefined, "ISO 8601");
  if (!r.success) throw new SourceError("Excel didn't return the form's rows. Reconnect Excel Online (Business), or check the workbook.", "Excel Online (Business)");
  const rows = rowsOf(r.data);
  return { rows: rows.length, missing: rows.length ? missingExcelColumns(rows[0]) : [] };
}

async function readExcel(src: Extract<VoteSource, { kind: "excel" }>, s: Session): Promise<SourceRead> {
  // Every row since the session started, each time: it also restores memory after a reload.
  const r = await ExcelOnline_Business_Service.GetItems("me", src.drive, src.file, src.table, undefined, undefined, 500, s.startRef, undefined, undefined, "ISO 8601");
  if (!r.success) throw new SourceError("Excel didn't return the form's rows. Reconnect Excel Online (Business), or check the workbook.", "Excel Online (Business)");
  const rows = rowsOf(r.data);
  return { found: rows.map(normalizeExcelRow).filter((x) => x.ref), cursor: s.startRef + rows.length, gaps: [] };
}

/** Rows already in the workbook, so a new session starts after them. */
export async function excelRowCount(src: { drive: string; file: string; table: string }): Promise<number> {
  let n = 0;
  for (;;) {
    const r = await ExcelOnline_Business_Service.GetItems("me", src.drive, src.file, src.table, undefined, undefined, 500, n, "ID");
    if (!r.success) throw new SourceError("Excel didn't return the form's rows.", "Excel Online (Business)");
    const rows = rowsOf(r.data);
    n += rows.length;
    if (rows.length < 500) return n;
  }
}

/* ---------- SharePoint: a Loadouts list the manager owns ---------- */

export const LIST_COLUMNS = { first: "Strength1", second: "Strength2", third: "Strength3", why: "Why", want: "WantToLead", most: "MostLikely", least: "LeastLikely" } as const;
/** Optional v1.6.0 columns: read when the list has them, never required. */
export const LIST_OPTIONAL = { next: "TestNext", sure: "Sure", useful: "MostUseful", change: "OneChange" } as const;

/** Required columns missing from one list item. */
export function checkListColumns(row: Record<string, unknown>): string[] {
  return Object.values(LIST_COLUMNS).filter((c) => !(c in row));
}

/** A site link, trimmed to https://<tenant>.sharepoint.com/sites/<name> (or /teams/<name>). */
export function siteUrl(input: string): string | null {
  try {
    const u = new URL(input.trim());
    if (u.protocol !== "https:" || !/\.sharepoint\.com$/i.test(u.hostname)) return null;
    const m = /^\/(sites|teams)\/[^/]+/i.exec(u.pathname);
    return m ? `${u.origin}${m[0]}` : null;
  } catch {
    return null;
  }
}

export function normalizeListItem(item: Record<string, unknown>): RawResponse {
  const author = o(item.Author ?? item["Created By"]);
  const want = Number(item[LIST_COLUMNS.want]);
  return {
    source: "list",
    ref: String(item.ID ?? item.Id ?? ""),
    voter: String(author.Email ?? author.email ?? "").trim().toLowerCase(),
    submitted: iso(item.Created),
    modified: iso(item.Modified),
    picks: [themeFrom(choice(item[LIST_COLUMNS.first])), themeFrom(choice(item[LIST_COLUMNS.second])), themeFrom(choice(item[LIST_COLUMNS.third]))],
    why: typeof item[LIST_COLUMNS.why] === "string" ? String(item[LIST_COLUMNS.why]).slice(0, 300) : "",
    want: Number.isInteger(want) && want >= 1 && want <= 5 ? want : null,
    most: approach(item[LIST_COLUMNS.most]),
    least: approach(item[LIST_COLUMNS.least]),
    ...optionalAnswers((q) => (q === "sure" ? item[LIST_OPTIONAL[q]] : choice(item[LIST_OPTIONAL[q]])), (q) => LIST_OPTIONAL[q] in item),
  };
}

/** Check the list's columns from one item (the app can't read list settings or permissions). */
export async function checkList(site: string, list: string): Promise<{ missing: string[]; empty: boolean }> {
  const r = await SharePointService.GetItems(site, list, undefined, undefined, 1);
  if (!r.success) throw new SourceError("SharePoint couldn't open that list. Check the site link and the list name, and that you own the list.", "SharePoint");
  const rows = rowsOf(r.data);
  if (!rows.length) return { missing: [], empty: true };
  return { missing: checkListColumns(rows[0]), empty: false };
}

async function readList(src: Extract<VoteSource, { kind: "list" }>, s: Session): Promise<SourceRead> {
  const open = s.windows.map((w) => w.open).sort()[0];
  const since = open ? new Date(Date.parse(open) - 60_000).toISOString() : new Date().toISOString();
  const r = await SharePointService.GetItems(src.site, src.list, `Created ge '${since}'`, "ID asc", 500);
  if (!r.success) throw new SourceError("SharePoint didn't return the votes. Reconnect SharePoint, or check the list.", "SharePoint");
  const found = rowsOf(r.data).map(normalizeListItem).filter((x) => x.ref);
  const max = Math.max(s.cursor, ...found.map((f) => Number(f.ref) || 0));
  return { found, cursor: max, gaps: [] };
}

export async function deleteListItems(site: string, list: string, refs: string[]): Promise<number> {
  let n = 0;
  for (const ref of refs) {
    const id = Number(ref);
    if (!Number.isInteger(id)) continue;
    const r = await SharePointService.DeleteItem(site, list, id);
    if (r.success) n++;
  }
  return n;
}

export async function readSourceRows(source: Exclude<VoteSource, { kind: "forms" }>, session: Session): Promise<SourceRead> {
  return source.kind === "excel" ? readExcel(source, session) : readList(source, session);
}

/* ---------- The shared Bestiary list (totals only) ---------- */

export const SHARED_COLUMNS = ["Title", "RoomKey", "Category", "Role", "SessionDate", "Voters", "Move", "Party", "Points", "Agreement", "Shift", "Contested", "ReferenceType", "TotalsKey"] as const;

/** A totals row as a list item. Names, addresses and why text are never part of it. */
export function sharedItem(row: TotalsRow, party: string): Record<string, unknown> {
  return {
    Title: row.title.slice(0, 250),
    RoomKey: row.roomKey,
    Category: row.category,
    Role: row.role,
    SessionDate: row.date,
    Voters: row.voters,
    Move: row.move,
    Party: party,
    Points: JSON.stringify(row.points),
    Agreement: row.agreement,
    Shift: row.shift,
    Contested: row.contested,
    ReferenceType: row.referenceType,
    TotalsKey: row.key,
  };
}

export type SharedRow = TotalsRow & { party: string; itemId: number };

export function fromSharedItem(item: Record<string, unknown>): SharedRow | null {
  const points: Record<string, number> = {};
  try {
    const raw = o(JSON.parse(String(item.Points ?? "{}")));
    for (const t of ALL_THEMES) points[t] = Number(raw[t]) > 0 ? Number(raw[t]) : 0;
  } catch {
    return null;
  }
  const split = Object.fromEntries(DOMAINS.map((d) => [d, 0])) as Record<Domain, number>;
  return {
    key: String(item.TotalsKey ?? ""),
    roomKey: String(item.RoomKey ?? ""),
    title: String(item.Title ?? ""),
    category: String(item.Category ?? "") as TotalsRow["category"],
    role: String(item.Role ?? "") as TotalsRow["role"],
    date: String(item.SessionDate ?? ""),
    voters: Number(item.Voters) || 0,
    move: item.Move === "counter" ? "counter" : "action",
    points,
    split,
    agreement: typeof item.Agreement === "number" ? item.Agreement : null,
    shift: typeof item.Shift === "number" ? item.Shift : null,
    contested: item.Contested === true,
    referenceType: (["judgment", "consensus", "none"].includes(String(item.ReferenceType)) ? item.ReferenceType : "none") as TotalsRow["referenceType"],
    party: String(item.Party ?? ""),
    itemId: Number(item.ID ?? item.Id) || 0,
  };
}

export async function readShared(site: string, list: string): Promise<SharedRow[]> {
  const r = await SharePointService.GetItems(site, list, undefined, "ID asc", 5000);
  if (!r.success) throw new SourceError("SharePoint couldn't read the shared Bestiary list.", "SharePoint");
  return rowsOf(r.data)
    .map(fromSharedItem)
    .filter((x): x is SharedRow => !!x && !!x.roomKey);
}

export async function addShared(site: string, list: string, rows: TotalsRow[], party: string): Promise<number[]> {
  const ids: number[] = [];
  for (const row of rows) {
    const r = await SharePointService.PostItem(site, list, sharedItem(row, party));
    if (!r.success) throw new SourceError("SharePoint didn't accept the totals row. Check you can add items to the shared list.", "SharePoint");
    const id = Number(o(r.data).ID ?? o(r.data).Id);
    if (id) ids.push(id);
  }
  return ids;
}
