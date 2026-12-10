import { THEME_DOMAIN, type RankedTheme } from "@/lib/roster";
import { parseReportSections, type ThemeSections } from "@/lib/report-sections";
import { GALLUP_REPORTS, footerNameFromText, nameFromFile, nameFromText, titleCase } from "@/lib/report-import";
import { APP_VERSION } from "@/lib/versions";
import { normalizeText } from "@/lib/ingest/normalize";
import { MAX_REPORT_BYTES, ReadError, isImageFile, readPdf, type ReadErrorClass } from "@/lib/ingest/read";
import { runStrategies, typedCandidate, type Candidate, type Ranks } from "@/lib/ingest/strategies";
import { fromSkin, fill } from "@/lib/skin";

// Report ingest: read → normalize → extract several ways → validate.
// Unknown layouts end as "partial" (the ranks we are sure of) or "failed",
// never as a wrong rank. See tests/gen/ingest.ts.

export { MAX_REPORT_BYTES };

export type IngestInput = { kind: "pdf"; fileName: string; bytes: Uint8Array; mimeType?: string } | { kind: "text"; text: string };
export type IngestStatus = "complete" | "partial" | "failed";
export type IssueClass = ReadErrorClass | "no-themes" | "partial" | "conflict";

export interface IngestIssue {
  errorClass: IssueClass;
  message: string;
}

export interface IngestDiagnostics {
  appVersion: string;
  input: "pdf" | "text";
  fileNamePattern: string;
  sizeKb: number;
  pages: number;
  textLengthPerPage: number[];
  markers: string[];
  strategies: { name: string; ranks: number; contiguous: number; conflicts: number }[];
  chosen: string;
  expected: number | null;
  found: number;
  status: IngestStatus;
  errorClass: IssueClass | "";
}

export interface IngestResult {
  status: IngestStatus;
  /** 34 for All 34, 5 or 10 for Top N, null when the input doesn't say. */
  expected: number | null;
  /** Only ranks we are sure of, ascending; a partial result can have gaps. */
  themes: RankedTheme[];
  fileName: string;
  pages: number;
  name: string;
  /** Uppercase footer name ("JANE SMITH | 01-15-2026"); "" when absent. */
  footerName: string;
  sections: Record<string, ThemeSections>;
  issues: IngestIssue[];
  diagnostics: IngestDiagnostics;
}

/** What each issue says, in the words of the Skin in use. */
export const ISSUE_MESSAGES: Record<IssueClass, string> = fromSkin(() => ({
  "not-pdf": "That file isn't a PDF. Choose the Gallup report PDF, or paste the ranked list instead.",
  "too-large": "That PDF is larger than 15 MB. Choose the Gallup report itself, or paste the ranked list instead.",
  protected:
    "This copy of the report has a Microsoft sensitivity label that locks its content, so {product} can't read it. Labels are often added automatically when a file is saved on a work device. To add the profile: download the report again from Gallup's site and import that download straight away, paste the ranked list, or enter the order by hand.",
  encrypted: "This PDF needs a password, so {product} can't read it. Import a copy without a password, paste the ranked list, or enter the order by hand.",
  unreadable: "Couldn't read that PDF. Try another copy of the report, paste the ranked list, or enter the order by hand.",
  "no-text": "This PDF has no readable text (it may be a scan or photo). Paste the ranked list or enter the order by hand.",
  "no-themes": `No CliftonStrengths themes found in this PDF. Use the Gallup report itself (${GALLUP_REPORTS.either}), paste the ranked list, or enter the order by hand.`,
  image:
    fill("{product} can't read pictures of a report. Paste the ranked list or enter the order by hand. If your organization has Gestalt, you can also attach the image in a Gestalt chat and ask it to add this {crawler}'s strengths; Gestalt adds them to the roster, then refresh."),
  partial: "Some ranks couldn't be read for certain. Check the order below and place the rest.",
  conflict: "The report lists some themes in more than one place with different ranks; those are left for you to place.",
}));

const FULL_COUNTS = [5, 10, 34];
// Explicit rank numbers outrank reading order.
const tier = (c: Candidate) => (c.strategy === "number-first" || c.strategy === "theme-first" ? 0 : 1);
const STRATEGY_ORDER = ["number-first", "heading-order", "line-order", "theme-first", "typed-list"];

const MARKERS: [string, RegExp][] = [
  ["all34", /\bAll\s*34\b|CliftonStrengths\s*®?\s*34|Theme\s+Sequence/i],
  ["top10", /\bTop\s*10\b/i],
  ["top5", /\bTop\s*5\b|\bTop\s+Five\b/i],
  ["signature", /Signature\s+Themes/i],
  ["insight", /Strengths\s+Insight/i],
  ["thrive", /HOW\s+YOU\s+CAN\s+THRIVE/i],
];

function expectedCount(fileName: string, text: string, markers: string[], maxRank: number): number | null {
  if (maxRank > 10 || /ALL[_ -]?34/i.test(fileName)) return 34;
  if (/TOP[_ -]?10/i.test(fileName)) return 10;
  if (/TOP[_ -]?5/i.test(fileName)) return Math.max(5, maxRank) > 5 ? 10 : 5;
  if (/\bTop\s*(?:5|Five)\s+(?:for|Themes|Report)\b/i.test(text) || markers.includes("signature")) return maxRank > 5 ? 10 : 5;
  if (/\bTop\s*10\s+(?:for|Themes|Report)\b/i.test(text)) return 10;
  if (markers.includes("all34")) return 34;
  if (maxRank > 5) return 10;
  if (markers.includes("top5") || markers.includes("insight")) return 5;
  return null;
}

const contiguous = (r: Ranks) => {
  let n = 0;
  while (r.has(n + 1)) n++;
  return n;
};
const isComplete = (r: Ranks, expected: number | null) =>
  expected ? r.size === expected && contiguous(r) === expected : r.size > 0 && contiguous(r) === r.size;

function choose(cands: Candidate[], expected: number | null): { ranks: Ranks; chosen: string; conflict: boolean } {
  const score = (c: Candidate) => [-tier(c), isComplete(c.ranks, expected) ? 1 : 0, c.ranks.size, -c.conflicts, -STRATEGY_ORDER.indexOf(c.strategy)];
  const sorted = [...cands].filter((c) => c.ranks.size > 0).sort((a, b) => {
    const sa = score(a), sb = score(b);
    for (let i = 0; i < sa.length; i++) if (sa[i] !== sb[i]) return sb[i]! - sa[i]!;
    return 0;
  });
  const best = sorted[0];
  if (!best) return { ranks: new Map(), chosen: "", conflict: false };
  const ranks: Ranks = new Map(best.ranks);
  let conflict = false;
  const disputed = new Set<number>();
  // Any other reading with real support that disagrees vetoes the disputed ranks.
  for (const c of sorted.slice(1)) {
    // Only a reading that itself starts a list at rank 1 can dispute.
    if (contiguous(c.ranks) < 3 || tier(c) > tier(best)) continue;
    for (const [r, t] of c.ranks) {
      const mine = ranks.get(r);
      if (mine !== undefined && mine !== t) {
        ranks.delete(r);
        disputed.add(r);
        conflict = true;
      }
      for (const [r2, t2] of ranks) if (t2 === t && r2 !== r) {
        ranks.delete(r2);
        disputed.add(r2);
        conflict = true;
      }
    }
  }
  // Fill gaps from readings that agree with everything they overlap.
  if (!isComplete(ranks, expected)) {
    for (const c of sorted.slice(1)) {
      const overlap = [...c.ranks].filter(([r]) => ranks.has(r));
      if (overlap.length < 3 || overlap.some(([r, t]) => ranks.get(r) !== t)) continue;
      const used = new Set(ranks.values());
      for (const [r, t] of c.ranks) if (!ranks.has(r) && !disputed.has(r) && !used.has(t)) ranks.set(r, t);
    }
  }
  return { ranks, chosen: `${best.strategy}/${best.variant}`, conflict };
}

/** "Smith-Jane-ALL_34 (1).pdf" → "Last-First-ALL_34.pdf"; other names lose every word but report tokens. */
export function maskFileName(fileName: string): string {
  const ext = /\.[a-z0-9]{1,5}$/i.exec(fileName)?.[0] ?? "";
  const m = /-((?:SF_)?(?:ALL_34|TOP_\d+)|[A-Z_]*\d[A-Z0-9_]*)(?:\s*\(\d+\))?\.\w+$/i.exec(fileName);
  if (m && nameFromFile(fileName)) return `Last-First-${m[1]}${ext}`;
  return fileName
    .slice(0, fileName.length - ext.length)
    .replace(/(ALL_34|SF_TOP_\d+|TOP_\d+)|[\p{L}\p{M}'’]+/giu, (w, keep) => (keep ? w : "x"))
    .concat(ext);
}

function emptyDiagnostics(input: IngestInput): IngestDiagnostics {
  return {
    appVersion: APP_VERSION,
    input: input.kind,
    fileNamePattern: input.kind === "pdf" ? maskFileName(input.fileName) : "",
    sizeKb: input.kind === "pdf" ? Math.round(input.bytes.byteLength / 1024) : Math.round(input.text.length / 1024),
    pages: 0,
    textLengthPerPage: [],
    markers: [],
    strategies: [],
    chosen: "",
    expected: null,
    found: 0,
    status: "failed",
    errorClass: "",
  };
}

function fromVariants(input: IngestInput, rawPages: string[], variants: Record<string, string[]>, pages: number): IngestResult {
  const fileName = input.kind === "pdf" ? input.fileName : "";
  const d = emptyDiagnostics(input);
  d.pages = pages;
  d.textLengthPerPage = rawPages.map((p) => p.length);
  const norm = Object.fromEntries(Object.entries(variants).map(([k, ps]) => [k, ps.map(normalizeText).join("\n")]));
  const all = Object.values(norm).join("\n");
  d.markers = MARKERS.filter(([, re]) => re.test(all)).map(([k]) => k);

  const cands: Candidate[] = [];
  for (const [v, text] of Object.entries(norm)) if (text.trim()) cands.push(...runStrategies(v, text, "numbered", []));
  if (input.kind === "text" && input.text.trim().length <= 400) {
    // A short typed list keeps every theme in the order typed.
    cands.push(typedCandidate(norm.pasted!));
  }
  const maxRank = Math.max(0, ...cands.filter((c) => c.strategy === "number-first").flatMap((c) => [...c.ranks.keys()]));
  let expected = expectedCount(fileName, all, d.markers, maxRank);
  // An unnumbered order can't show a missing entry, so it counts only at the full expected length.
  const orderCounts = expected ? [expected] : input.kind === "text" ? FULL_COUNTS : [];
  for (const [v, text] of Object.entries(norm)) if (text.trim()) cands.push(...runStrategies(v, text, "order", orderCounts));
  const { ranks, chosen, conflict } = choose(cands, expected);
  if (expected === null && input.kind === "pdf" && ranks.size > 0) {
    const n = contiguous(ranks);
    expected = FULL_COUNTS.find((c) => c >= Math.max(n, ...ranks.keys())) ?? 34;
  }
  const complete = !conflict && isComplete(ranks, expected);
  const status: IngestStatus = complete ? "complete" : ranks.size > 0 ? "partial" : "failed";
  const issues: IngestIssue[] = [];
  const issue = (c: IssueClass) => issues.push({ errorClass: c, message: ISSUE_MESSAGES[c] });
  if (status === "failed") issue("no-themes");
  if (status === "partial") issue("partial");
  if (conflict) issue("conflict");

  d.strategies = cands.map((c) => ({ name: `${c.strategy}/${c.variant}`, ranks: c.ranks.size, contiguous: contiguous(c.ranks), conflicts: c.conflicts }));
  d.chosen = chosen;
  d.expected = expected;
  d.found = ranks.size;
  d.status = status;
  d.errorClass = issues[0]?.errorClass ?? "";

  const rawText = rawPages.join("\n");
  const footerName = footerNameFromText(rawText);
  const footerWords = footerName.split(/\s+/).filter(Boolean);
  let sections = parseReportSections(rawPages);
  if (Object.keys(sections).length === 0 && input.kind === "pdf") sections = parseReportSections(rawPages.map(normalizeText));
  return {
    status,
    expected,
    themes: [...ranks].sort((a, b) => a[0] - b[0]).map(([rank, theme]) => ({ rank, theme, domain: THEME_DOMAIN[theme]! })),
    fileName,
    pages,
    name: input.kind === "pdf" ? nameFromFile(fileName) || nameFromText(rawText) || (footerWords.length === 2 ? titleCase(footerName) : "") : "",
    footerName: input.kind === "pdf" ? footerName : "",
    sections: input.kind === "pdf" ? sections : {},
    issues,
    diagnostics: d,
  };
}

function failed(input: IngestInput, errorClass: ReadErrorClass): IngestResult {
  const d = emptyDiagnostics(input);
  d.errorClass = errorClass;
  return {
    status: "failed",
    expected: null,
    themes: [],
    fileName: input.kind === "pdf" ? input.fileName : "",
    pages: 0,
    name: "",
    footerName: "",
    sections: {},
    issues: [{ errorClass, message: ISSUE_MESSAGES[errorClass] }],
    diagnostics: d,
  };
}

/** Pasted report text or a typed ranked list; synchronous for live preview. */
export function ingestText(text: string): IngestResult {
  const input: IngestInput = { kind: "text", text };
  return fromVariants(input, [text], { pasted: [text] }, 0);
}

export async function ingest(input: IngestInput): Promise<IngestResult> {
  if (input.kind === "text") return ingestText(input.text);
  if (isImageFile(input.fileName, input.mimeType)) return failed(input, "image");
  try {
    const pdf = await readPdf(input.bytes);
    return fromVariants(input, pdf.variants.lines, pdf.variants, pdf.pages);
  } catch (err) {
    if (err instanceof ReadError) return failed(input, err.errorClass);
    console.error("report ingest failed", (err as Error)?.name);
    return failed(input, "unreadable");
  }
}

/** Facts safe to share when asking for help: no names, no themes, no report text. */
export function diagnosticsText(r: IngestResult): string {
  return JSON.stringify(r.diagnostics, null, 2);
}

/** Test seam: run the text stages on pages as if they came from a PDF named `fileName`. */
export function __ingestPagesForTests(fileName: string, pages: string[]): IngestResult {
  return fromVariants({ kind: "pdf", fileName, bytes: new Uint8Array() }, pages, { lines: pages }, pages.length);
}
