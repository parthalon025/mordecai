import type { VoteSource } from "@/lib/boss-store";
import type { RawResponse, Session } from "@/lib/boss-types";
import { FormsError, normalizeForms, readResponse } from "@/lib/boss-forms";
import { deleteListItems, excelRows, listItemsSince, normalizeExcelRow, normalizeListItem } from "@/lib/boss-sources";
import { safeUrl } from "@/lib/safe-url";
import { productName } from "@/lib/skin";

// The vote source: where Crawlers' votes come from (a Microsoft Form, the form's
// Excel workbook, or a SharePoint list) behind one interface. Callers never ask
// which kind it is. The Microsoft 365 connector calls are a port: the connectors
// in the app, a fake in tests.

/** The workbook behind the form: its OneDrive drive, file and responses table. */
export interface Workbook {
  drive: string;
  file: string;
  table: string;
}

/** The connector calls the vote source makes. */
export interface VoteConnectors {
  /** One Forms response by number, or null when that number doesn't exist (yet). Throws FormsError. */
  formsResponse(formId: string, n: number): Promise<Record<string, unknown> | null>;
  /** Up to 500 workbook rows after the first `skip`, in table order. Throws SourceError. */
  excelRows(book: Workbook, skip: number): Promise<Record<string, unknown>[]>;
  /** Up to 500 list items created at or after `since`, oldest first. Throws SourceError. */
  listItems(site: string, list: string, since: string): Promise<Record<string, unknown>[]>;
  /** Delete list items by id; returns how many went. */
  deleteListItems(site: string, list: string, refs: string[]): Promise<number>;
}

/** The connector adapter used in the app. */
export const connectorVotes: VoteConnectors = { formsResponse: readResponse, excelRows, listItems: listItemsSince, deleteListItems };

/** What one read found. */
export interface SourceRead {
  /** Votes read, each normalized. */
  found: RawResponse[];
  /** How far the source has been read (a response number, row count or list item id). */
  cursor: number;
  /** Refs now known to be missing (deleted responses). */
  gaps: string[];
}

export interface VoteSourceReader {
  kind: VoteSource["kind"];
  /** How the source is named to the manager. */
  label: string;
  /** Where Crawlers go to vote (safe to render), or "". */
  link: string;
  /** Votes can be read: false while a form still waits for its test vote. */
  ready: boolean;
  /** Where a new Session starts reading, given the Sessions played so far. Throws when the source can't be read. */
  startCursor(played: Pick<Session, "source" | "cursor">[]): Promise<number>;
  /**
   * One read of the votes for this Session. `known` is what this tab already holds: the refs in memory and the
   * refs known to be missing. Returns the votes found, how far the source has been read, and refs now known to be
   * missing. Throws when the source can't be read.
   */
  read(session: Session, known: KnownRefs): Promise<SourceRead>;
  /**
   * Delete these Sessions' votes from the source where Mordecai can: a list's items. Forms responses can't be
   * deleted from here (the manager deletes them in Forms), and the workbook is the form's own. Throws on failure.
   */
  deleteVotes(sessions: Pick<Session, "source" | "loadouts" | "held">[]): Promise<void>;
}

const nothingToDelete = async () => {};

export interface KnownRefs {
  have: ReadonlySet<string>;
  absent: ReadonlySet<string>;
}

/** Rows the connectors return per page. */
const PAGE = 500;
/** How many missing response numbers in a row end the search for the newest one. */
const MAX_GAP = 3;
/** How many new response numbers one read looks at. */
const BATCH = 25;
/** How far past a missing number a read looks for a later response. */
const LOOK_AHEAD = 4;

/**
 * Numbers already counted (startRef < n <= cursor) that are neither in memory
 * nor known missing: read these back before reading new ones (after a reload).
 */
function rereadRefs(s: Pick<Session, "startRef" | "cursor">, known: KnownRefs): number[] {
  const out: number[] = [];
  for (let n = s.startRef + 1; n <= s.cursor; n++) if (!known.have.has(String(n)) && !known.absent.has(String(n))) out.push(n);
  return out;
}

/**
 * Reads new responses after `cursor`. A missing number is a gap only when a
 * later one (up to LOOK_AHEAD ahead, skipping known-missing numbers) exists,
 * and only after reading it again: a response can land between two reads.
 */
async function scanNew<T>(cursor: number, absent: ReadonlySet<string>, readAt: (n: number) => Promise<T | null>): Promise<{ found: { n: number; rec: T }[]; cursor: number; gaps: string[] }> {
  const found: { n: number; rec: T }[] = [];
  const gaps: string[] = [];
  for (let i = 0; i < BATCH; i++) {
    const n = cursor + 1;
    const rec = await readAt(n);
    if (!rec) {
      let jumped = false;
      for (let k = 2; k <= LOOK_AHEAD; k++) {
        if (absent.has(String(cursor + k))) continue;
        const ahead = await readAt(cursor + k);
        if (ahead) {
          for (let g = 1; g < k; g++) {
            const again = await readAt(cursor + g);
            if (again) found.push({ n: cursor + g, rec: again });
            else gaps.push(String(cursor + g));
          }
          found.push({ n: cursor + k, rec: ahead });
          cursor += k;
          jumped = true;
          break;
        }
      }
      if (!jumped) break;
      continue;
    }
    found.push({ n, rec });
    cursor = n;
  }
  return { found, cursor, gaps };
}

/** The vote source the settings describe, or null when none is set up. */
export function voteSource(settings: VoteSource | null, port: VoteConnectors = connectorVotes): VoteSourceReader | null {
  if (!settings) return null;
  if (settings.kind === "forms") {
    const src = settings;
    return {
      kind: "forms",
      // wording-ok: an untitled form goes by the Forms template's own name, the same under every Skin
      label: `Microsoft Form "${src.title || "Boss Rooms"}"`,
      link: safeUrl(src.link) ?? "",
      ready: !!src.map,
      // After the newest response: from the last forms Session's cursor (never before the test vote), probing over small gaps.
      async startCursor(played) {
        const from = Math.max(0, src.calibratedRef, ...played.filter((s) => s.source === "forms").map((s) => s.cursor));
        let newest = from;
        let misses = 0;
        for (let n = from + 1; misses <= MAX_GAP && n - from < PAGE; n++) {
          if (await port.formsResponse(src.formId, n)) {
            newest = n;
            misses = 0;
          } else misses++;
        }
        return newest;
      },
      async read(s, known) {
        const map = src.map;
        if (!map) throw new FormsError(`Finish setup: send the test vote so ${productName()} can read your form.`, "other");
        const found: RawResponse[] = [];
        const gaps: string[] = [];
        // Never recount from partial memory (after a reload): read back what's missing first.
        const now = new Date().toISOString();
        for (const n of rereadRefs(s, known)) {
          const rec = await port.formsResponse(src.formId, n);
          if (rec) found.push(normalizeForms(rec, map, n, now));
          else gaps.push(String(n));
        }
        const scanAt = new Date().toISOString();
        const scan = await scanNew(s.cursor, new Set([...known.absent, ...gaps]), (n) => port.formsResponse(src.formId, n));
        found.push(...scan.found.map((f) => normalizeForms(f.rec, map, f.n, scanAt)));
        return { found, cursor: scan.cursor, gaps: [...gaps, ...scan.gaps] };
      },
      deleteVotes: nothingToDelete,
    };
  }
  if (settings.kind === "excel") {
    const src = settings;
    return {
      kind: "excel",
      label: "Form workbook in Excel",
      link: safeUrl(src.link) ?? "",
      ready: true,
      // After every row already in the workbook.
      async startCursor() {
        let n = 0;
        for (;;) {
          const rows = await port.excelRows(src, n);
          n += rows.length;
          if (rows.length < PAGE) return n;
        }
      },
      // Every row since the Session started, each time: it also restores memory after a reload.
      async read(s) {
        const rows = await port.excelRows(src, s.startRef);
        return { found: rows.map(normalizeExcelRow).filter((x) => x.ref), cursor: s.startRef + rows.length, gaps: [] };
      },
      deleteVotes: nothingToDelete,
    };
  }
  const src = settings;
  return {
    kind: "list",
    label: `SharePoint list "${src.list}"`,
    link: safeUrl(src.site) ?? "",
    ready: true,
    // A list is read by time, not by number.
    startCursor: async () => 0,
    // Every item created since a minute before the first window opened.
    async read(s) {
      const open = s.windows.map((w) => w.open).sort()[0];
      const since = open ? new Date(Date.parse(open) - 60_000).toISOString() : new Date().toISOString();
      const found = (await port.listItems(src.site, src.list, since)).map(normalizeListItem).filter((x) => x.ref);
      return { found, cursor: Math.max(s.cursor, ...found.map((f) => Number(f.ref) || 0)), gaps: [] };
    },
    async deleteVotes(sessions) {
      const refs = sessions.filter((s) => s.source === "list").flatMap((s) => [...s.loadouts.map((l) => l.ref), ...s.held.map((h) => h.ref)]);
      if (refs.length) await port.deleteListItems(src.site, src.list, [...new Set(refs)]);
    },
  };
}
