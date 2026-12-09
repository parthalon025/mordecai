// Report ingest: synthetic reports in every layout, many random orders, many
// text mutations. A result may be partial; it may never hold a wrong rank.
// A subset is rendered to real PDFs with jsPDF (outside the app folder).
import fs from "node:fs";
import path from "node:path";
import { jsPDF } from "jspdf";
import { THEME_DOMAIN } from "@/lib/roster";
import { ingest, ingestText, maskFileName, diagnosticsText, ISSUE_MESSAGES, type IngestResult } from "@/lib/ingest";
import { isProtectedPdf } from "@/lib/ingest/read";

const THEMES = Object.keys(THEME_DOMAIN);
const OUT = path.join(process.env.GEN_OUT || "/tmp/mordecai-gen" /* run.sh always exports GEN_OUT */, "ingest-pdfs");
fs.mkdirSync(OUT, { recursive: true });

let seed = 7;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]!;
const shuffle = <T,>(a: T[]) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [b[i], b[j]] = [b[j]!, b[i]!];
  }
  return b;
};
let fails = 0;
let checks = 0;
const failKinds = new Map<string, { n: number; example: string }>();
const bad = (what: string) => {
  fails++;
  const kind = what.replace(/#\d+/, "").replace(/\(.*$/, "").replace(/rank \d+/, "rank N");
  const cur = failKinds.get(kind) ?? { n: 0, example: what };
  cur.n++;
  failKinds.set(kind, cur);
};
const ok = (cond: boolean, what: string) => {
  checks++;
  if (!cond) bad(what);
};

/* ---------- layouts: each returns lines (pages split by "\f") ---------- */

const NAMES = ["Zoë Nguyễn", "Ama Mensah", "Anna van der Berg", "Kim Lee", "Siobhan O'Brien"];
const prose = (order: string[], i: number) =>
  `You bring ${order[(i + 7) % 34]} and “Focus” into the work, unlike ${order[(i + 3) % 34]}. 3 Focus areas help.`;
const footer = (name: string, page: number) => [`${name.toUpperCase()} | 01-15-2026`, "StrengthsFinder®", `| Copyright © 2000, 2018 Gallup, Inc. All rights reserved. ${page}`];

interface Layout {
  id: string;
  count: 5 | 10 | 34;
  numbered: boolean;
  /** Text input (pasted) instead of a file. */
  text?: boolean;
  file: (name: string) => string;
  build: (order: string[], name: string) => string[];
}

const LAYOUTS: Layout[] = [
  {
    id: "all34-list",
    count: 34,
    numbered: true,
    file: () => "Diaz-Mara-ALL_34.pdf",
    build: (o, n) => [
      `CliftonStrengths 34 for ${n}`,
      "STRENGTHEN",
      ...o.slice(0, 10).map((t, i) => `${i + 1}. ${t}`),
      "NAVIGATE",
      ...o.slice(10).map((t, i) => `${i + 11}. ${t}`),
      ...footer(n, 2),
      "\f",
      ...o.slice(0, 10).flatMap((t, i) => ["STRATEGIC THINKING", `${i + 1}. ${t}® HOW YOU CAN THRIVE`, prose(o, i), `WHY YOU SUCCEED USING ${t.toUpperCase()}`, prose(o, i + 1), ...footer(n, i + 3), "\f"]),
    ],
  },
  {
    id: "all34-two-columns",
    count: 34,
    numbered: true,
    file: () => "report.pdf",
    build: (o, n) => [`All 34 for ${n}`, "Your CliftonStrengths 34 Theme Sequence", ...o.slice(0, 17).map((t, i) => `${i + 1}. ${t}    ${i + 18}. ${o[i + 17]}`)],
  },
  {
    id: "all34-headings-unnumbered",
    count: 34,
    numbered: false,
    file: () => "Diaz-Mara-ALL_34.pdf",
    build: (o, n) => [`CliftonStrengths 34 for ${n}`, ...o.flatMap((t, i) => [`${t}® HOW YOU CAN THRIVE`, prose(o, i), "\f"])],
  },
  {
    id: "top5",
    count: 5,
    numbered: true,
    file: () => "Diaz-Mara-SF_TOP_5.pdf",
    build: (o, n) => [`CliftonStrengths® Top 5 for ${n}`, "This report presents your top five themes.", ...o.slice(0, 5).map((t, i) => `${i + 1}. ${t} ® ${prose(o, i)}`)],
  },
  {
    id: "top10",
    count: 10,
    numbered: true,
    file: () => "strengths.pdf",
    build: (o, n) => [`CliftonStrengths Top 10 for ${n}`, "Your Top 10 Themes", ...o.slice(0, 10).map((t, i) => `${i + 1}. ${t}`), prose(o, 1)],
  },
  {
    id: "signature-themes",
    count: 5,
    numbered: false,
    file: () => "StrengthsFinder.pdf",
    build: (o, n) => [`Strengths Insight Guide for ${n}`, "Your Signature Themes", ...o.slice(0, 5).flatMap((t, i) => [t, prose(o, i)])],
  },
  {
    id: "rank-after",
    count: 34,
    numbered: true,
    file: () => "Diaz-Mara-ALL_34.pdf",
    build: (o) => ["CliftonStrengths 34 results", ...shuffle(o.map((t, i) => `${t} (${i + 1})`))],
  },
  {
    id: "pasted-ranked-list",
    count: 34,
    numbered: true,
    text: true,
    file: () => "",
    build: (o) => o.map((t, i) => `${i + 1}) ${t}`),
  },
  {
    id: "pasted-top5-numbered",
    count: 5,
    numbered: true,
    text: true,
    file: () => "",
    build: (o) => o.slice(0, 5).map((t, i) => `#${i + 1} ${t}`),
  },
  {
    id: "typed-comma-list",
    count: 5,
    numbered: false,
    text: true,
    file: () => "",
    build: (o) => [o.slice(0, 5).join(", ")],
  },
];

/* ---------- mutations ---------- */

interface Mutation {
  id: string;
  /** May remove information: partial is then acceptable. */
  lossy?: boolean;
  /** Only for layouts with rank numbers. */
  numberedOnly?: boolean;
  apply: (lines: string[], name: string) => string[];
}

const LIG: Record<string, string> = { fi: "ﬁ", fl: "ﬂ", ff: "ﬀ" };
const onThemes = (lines: string[], f: (t: string) => string) =>
  lines.map((l) => l.replace(new RegExp(`\\b(${THEMES.map((t) => t.replace("-", "\\-")).join("|")})\\b(?!\\s+Thinking)`, "g"), (t) => f(t)));

const MUTATIONS: Mutation[] = [
  { id: "none", apply: (l) => l },
  { id: "ligatures", apply: (l) => l.map((s) => s.replace(/fi|fl|ff/g, (m) => LIG[m]!)) },
  { id: "kerning-spaces", apply: (l) => onThemes(l, (t) => t.toUpperCase().split("").join(" ")) },
  { id: "split-heading", apply: (l) => onThemes(l, (t) => (t.length > 5 ? `${t.slice(0, 3)} ${t.slice(3)}` : t)) },
  { id: "all-caps", apply: (l) => l.map((s) => s.toUpperCase()) },
  { id: "spelling-variants", apply: (l) => onThemes(l, (t) => (t === "Self-Assurance" ? pick(["Self-assurance", "Self Assurance", "SELF-ASSURANCE", "Self‑Assurance"]) : t === "Woo" ? "WOO" : t === "Maximizer" ? "Maximiser" : t === "Individualization" ? "Individualisation" : t)) },
  { id: "invisible-chars", apply: (l) => onThemes(l, (t) => `\u200B${t.slice(0, 2)}\u00AD${t.slice(2)}`).map((s) => s.replace(/ /g, () => (rnd() < 0.3 ? "\u00A0" : " "))) },
  { id: "curly-quotes", apply: (l) => l.map((s) => s.replace(/'/g, "’").replace(/"/g, "”")) },
  {
    id: "line-wraps",
    apply: (l) => l.flatMap((s) => {
      const m = /^(\d{1,2}[.)]) (.+)$/.exec(s);
      if (m && rnd() < 0.5) return [m[1]!, m[2]!];
      return [s.replace(/\b(Individual)(ization)\b/, "$1-\n$2").replace(/\b(Responsi)(bility)\b/, "$1-\n$2")];
    }).flatMap((s) => s.split("\n")),
  },
  {
    id: "column-interleave",
    numberedOnly: true,
    apply: (l) => {
      const idx = l.map((s, i) => (/^\d{1,2}[.)]/.test(s) ? i : -1)).filter((i) => i >= 0);
      const vals = idx.map((i) => l[i]!);
      const half = Math.ceil(vals.length / 2);
      const inter = vals.slice(0, half).flatMap((v, k) => (vals[half + k] ? [v, vals[half + k]!] : [v]));
      const out = [...l];
      idx.forEach((i, k) => (out[i] = inter[k]!));
      return out;
    },
  },
  {
    id: "page-break-mid-list",
    apply: (l, n) => {
      const at = Math.max(1, Math.floor(l.length / 2) - 3);
      return [...l.slice(0, at), ...footer(n, 2), "\f", `${n.toUpperCase()} | 01-15-2026`, ...l.slice(at)];
    },
  },
  { id: "duplicate-headers", apply: (l, n) => l.flatMap((s, i) => (i % 6 === 0 ? [s, "CliftonStrengths®", ...footer(n, i)] : [s])) },
  {
    id: "missing-page",
    lossy: true,
    apply: (l) => {
      const at = Math.floor(rnd() * l.length);
      return [...l.slice(0, at), ...l.slice(at + 1 + Math.floor(rnd() * 8))];
    },
  },
];

/* ---------- checks ---------- */

function verify(r: IngestResult, order: string[], layout: Layout, mutation: Mutation, label: string) {
  for (const t of r.themes) ok(order[t.rank - 1] === t.theme, `${label}: wrong rank ${t.rank} (got ${t.theme}, want ${order[t.rank - 1]})`);
  ok(new Set(r.themes.map((t) => t.theme)).size === r.themes.length, `${label}: duplicate theme`);
  if (r.status === "complete" && r.expected !== null) ok(r.themes.length === layout.count, `${label}: complete with ${r.themes.length}/${layout.count}`);
  if (!mutation.lossy) ok(r.status === "complete", `${label}: ${r.status} (${r.themes.length}/${layout.count})`);
  const d = diagnosticsText(r);
  for (const t of r.themes) ok(!d.includes(t.theme), `${label}: diagnostics mention a theme`);
  for (const n of NAMES) ok(!d.includes(n) && !d.toUpperCase().includes(n.toUpperCase()), `${label}: diagnostics mention a name`);
}

const stats = { runs: 0, complete: 0, partial: 0, failed: 0 };
const ORDERS = 25;
for (const layout of LAYOUTS) {
  for (const mutation of MUTATIONS) {
    if (mutation.numberedOnly && !layout.numbered) continue;
    if (layout.id === "typed-comma-list" && !["none", "all-caps", "spelling-variants", "curly-quotes"].includes(mutation.id)) continue;
    for (let k = 0; k < ORDERS; k++) {
      const order = shuffle(THEMES);
      const name = pick(NAMES);
      const lines = mutation.apply(layout.build(order, name), name);
      const text = lines.join("\n");
      const r = layout.text
        ? ingestText(text)
        : // Synthetic PDFs are text already; feed them through the text stages as one page per "\f".
          ingestPages(layout.file(name), text.split("\f"));
      stats.runs++;
      stats[r.status]++;
      verify(r, order, layout, mutation, `${layout.id}+${mutation.id}#${k}`);
    }
  }
}

function ingestPages(fileName: string, pages: string[]): IngestResult {
  // The text stages run the same for a PDF and for pasted pages; the file
  // name still informs how many themes to expect.
  return ingestTextAsPdf(fileName, pages);
}
import { __ingestPagesForTests as ingestTextAsPdf } from "@/lib/ingest";

console.log("text runs:", stats);

/* ---------- real PDFs via jsPDF ---------- */

function makePdf(lines: string[], opts: { twoColumns?: [string, string][]; meta?: boolean } = {}): Uint8Array {
  const doc = new jsPDF(opts.meta ? { encryption: { userPermissions: ["print"] } } : {});

  doc.setFontSize(10);
  let y = 15;
  for (const l of lines) {
    if (l === "\f" || y > 280) {
      doc.addPage();
      y = 15;
      if (l === "\f") continue;
    }
    doc.text(l, 12, y);
    y += 6;
  }
  for (const [a, b] of opts.twoColumns ?? []) {
    if (y > 280) {
      doc.addPage();
      y = 15;
    }
    doc.text(a, 12, y);
    doc.text(b, 110, y);
    y += 6;
  }
  const bytes = new Uint8Array(doc.output("arraybuffer"));
  // Label markers as a protected file carries them in plain bytes (jsPDF would encrypt metadata).
  return opts.meta ? new Uint8Array([...bytes, ...new TextEncoder().encode("\n%MSIP_Label_0000_Enabled MicrosoftIRMServices\n")]) : bytes;
}

const pdfStats = { runs: 0, complete: 0, partial: 0, failed: 0 };
const PDF_LAYOUTS = LAYOUTS.filter((l) => !l.text && l.id !== "all34-two-columns");
const PDF_MUTATIONS = MUTATIONS.filter((m) => ["none", "all-caps", "kerning-spaces", "line-wraps", "page-break-mid-list", "duplicate-headers", "missing-page"].includes(m.id));
for (const layout of PDF_LAYOUTS) {
  for (const mutation of PDF_MUTATIONS) {
    for (let k = 0; k < 2; k++) {
      const order = shuffle(THEMES);
      const name = pick(NAMES.filter((n) => /^[\x20-\x7e]+$/.test(n)));
      const lines = mutation.apply(layout.build(order, name), name).map((s) => s.replace(/[“”]/g, '"'));
      const bytes = makePdf(lines);
      if (k === 0 && mutation.id === "none") fs.writeFileSync(path.join(OUT, `${layout.id}.pdf`), bytes);
      const r = await ingest({ kind: "pdf", fileName: layout.file(name), bytes });
      pdfStats.runs++;
      pdfStats[r.status]++;
      verify(r, order, layout, mutation, `pdf:${layout.id}+${mutation.id}#${k}`);
    }
  }
}
// Two real columns placed side by side on the page.
for (let k = 0; k < 6; k++) {
  const order = shuffle(THEMES);
  const bytes = makePdf(["CliftonStrengths 34 for Kim Lee", "Your CliftonStrengths 34 Theme Sequence"], {
    twoColumns: order.slice(0, 17).map((t, i) => [`${i + 1}. ${t}`, `${i + 18}. ${order[i + 17]}`]),
  });
  const r = await ingest({ kind: "pdf", fileName: "Lee-Kim-ALL_34.pdf", bytes });
  pdfStats.runs++;
  pdfStats[r.status]++;
  verify(r, order, LAYOUTS[1]!, MUTATIONS[0]!, `pdf:two-columns#${k}`);
}
console.log("pdf runs:", pdfStats);

/* ---------- read stage: protected, encrypted-free failures, scans, non-PDFs ---------- */

const PLACEHOLDER = [
  "This PDF file is protected",
  "You'll need a different reader in order to view this content.",
  "The reader you are using does not support opening files protected by Microsoft Office.",
];
const placeholderPdf = makePdf(PLACEHOLDER);
const r1 = await ingest({ kind: "pdf", fileName: "Diaz-Mara-ALL_34.pdf", bytes: placeholderPdf });
ok(r1.status === "failed" && r1.diagnostics.errorClass === "protected", `placeholder text → protected (got ${r1.diagnostics.errorClass})`);
ok(r1.issues[0]?.message === ISSUE_MESSAGES.protected, "protected message");
ok(/sensitivity label/.test(ISSUE_MESSAGES.protected) && !/\byou\b|\byour\b|remove|downgrade|change the label/i.test(ISSUE_MESSAGES.protected), "protected message is neutral and never suggests touching the label");
const markerPdf = makePdf(["CliftonStrengths 34 for Kim Lee", "1. Achiever"], { meta: true });
ok(isProtectedPdf(markerPdf), "byte markers + /Encrypt detected");
const r2 = await ingest({ kind: "pdf", fileName: "x.pdf", bytes: markerPdf });
ok(r2.diagnostics.errorClass === "protected", `byte markers → protected (got ${r2.diagnostics.errorClass})`);
ok(!isProtectedPdf(makePdf(["MSIP_Label mentioned in plain text"])), "marker word alone without /Encrypt is not protected");
fs.writeFileSync(path.join(OUT, "protected-label.pdf"), new Uint8Array([...placeholderPdf]));

const blank = makePdf([" "]);
const r3 = await ingest({ kind: "pdf", fileName: "scan.pdf", bytes: blank });
ok(r3.diagnostics.errorClass === "no-text", `empty text → no-text (got ${r3.diagnostics.errorClass})`);
const r4 = await ingest({ kind: "pdf", fileName: "a.pdf", bytes: new TextEncoder().encode("hello, not a pdf") });
ok(r4.diagnostics.errorClass === "not-pdf", "not a PDF");
for (const [fn, mime] of [["a.png", ""], ["b.JPG", ""], ["c.jpeg", ""], ["x.PNG", "image/png"], ["pic", "image/jpeg"], ["pic", "IMAGE/JPG"], ["report.pdf", "image/png"]] as const) {
  const ri = await ingest({ kind: "pdf", fileName: fn, mimeType: mime, bytes: new Uint8Array([137, 80, 78, 71]) });
  ok(ri.status === "failed" && ri.diagnostics.errorClass === "image" && ri.themes.length === 0, `image ${fn} ${mime} → image`);
  ok(ri.issues[0]?.message === ISSUE_MESSAGES.image && !/\bteam/i.test(ISSUE_MESSAGES.image), "image message");
}
ok((await ingest({ kind: "pdf", fileName: "a.pdf", bytes: new TextEncoder().encode("hello") })).diagnostics.errorClass === "not-pdf", "pdf name stays not-pdf");
const r5 = await ingest({ kind: "pdf", fileName: "a.pdf", bytes: new Uint8Array(15 * 1024 * 1024 + 1) });
ok(r5.diagnostics.errorClass === "too-large", "too large");
const r6 = await ingest({ kind: "pdf", fileName: "a.pdf", bytes: new TextEncoder().encode("%PDF-1.7\ngarbage") });
ok(r6.status === "failed" && r6.diagnostics.errorClass === "unreadable", `broken PDF → unreadable (got ${r6.diagnostics.errorClass})`);
const r7 = await ingest({ kind: "pdf", fileName: "budget.pdf", bytes: makePdf(["Quarterly budget", "Travel 1200", "Focus on costs in Q3"]) });
ok(r7.status === "failed" && r7.diagnostics.errorClass === "no-themes", "non-report PDF → no-themes");

/* ---------- file name masking ---------- */
for (const [inName, want] of [
  ["Smith-Jane-ALL_34.pdf", "Last-First-ALL_34.pdf"],
  ["Nguyễn-Zoë-SF_TOP_5 (1).pdf", "Last-First-SF_TOP_5.pdf"],
  ["Jane Smith strengths.pdf", "x x x.pdf"],
] as const) ok(maskFileName(inName) === want, `mask ${inName} → ${maskFileName(inName)}`);

for (const [k, v] of [...failKinds].sort((a, b) => b[1].n - a[1].n)) console.log(`✗ ${v.n}× ${k} — e.g. ${v.example}`);
console.log(`${checks} checks, ${fails} failures`);
process.exit(fails ? 1 : 0);
