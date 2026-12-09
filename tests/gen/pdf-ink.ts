// What the e2e reads out of an exported PDF: how much of each page image is not its background colour.
// Why it matters: a blank export (every page one flat colour) used to pass the e2e, because the PDF checks only looked at
// the "%PDF-" header and the file size. PDFs here are made with jsPDF exactly as src/lib/pdf-export.ts adds a page (a PNG
// through addImage), then read back with the module the e2e uses. Expected shares come from the shapes drawn, not from the reader.
import zlib from "node:zlib";
import { jsPDF } from "jspdf";
import { pdfPageInks, pdfContent, MIN_PDF_INK } from "../e2e/pdf-ink.mjs";
import { ok, done } from "./lib/shapes";

/* ---------- a PNG writer (RGB, 8 bit, no filter) so the PDFs go through jsPDF's PNG path ---------- */
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type: string, data: Buffer) {
  const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4, "latin1");
  const tail = Buffer.alloc(4); tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
}
type Pixel = [number, number, number];
function png(w: number, h: number, at: (x: number, y: number) => Pixel) {
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = at(x, y), o = y * (1 + w * 3) + 1 + x * 3; raw[o] = p[0]; raw[o + 1] = p[1]; raw[o + 2] = p[2]; }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
type Compression = "FAST" | "MEDIUM" | "SLOW";
/** One PDF, one page per PNG, in the same call shape the exporter uses. */
function pdf(pages: Buffer[], compression: Compression = "FAST") {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  pages.forEach((p, i) => {
    if (i) doc.addPage();
    doc.addImage(`data:image/png;base64,${p.toString("base64")}`, "PNG", 36, 36, 300, 300, undefined, compression);
  });
  return Buffer.from(doc.output("arraybuffer"));
}

const W = 200, H = 160;
const BG: Pixel = [10, 10, 10];
/** The dark ground with a lighter, varied box over `share` of the page's pixels (full width, top rows). Every box pixel differs from the ground. */
const boxed = (share: number) => png(W, H, (x, y) => (y < Math.round(H * share) ? [40 + ((x * 7 + y * 3) % 200), 60 + ((x * 5) % 150), 90 + ((y * 11) % 120)] : BG));
const flat = (c: Pixel) => png(W, H, () => c);
const near = (a: number, b: number) => Math.abs(a - b) < 0.005;

/* ---------- a page of one flat colour reads as no content, whatever the colour ---------- */
for (const c of [BG, [255, 255, 255], [0, 0, 0], [200, 30, 30]] as Pixel[]) {
  const ink = pdfPageInks(pdf([flat(c)]));
  ok(ink.length === 1 && ink[0]!.ink === 0, `a flat page ${c.join(",")} has no ink (${JSON.stringify(ink)})`);
  ok(!pdfContent(pdf([flat(c)])).ok, `a flat page ${c.join(",")} is reported as having no content`);
}

/* ---------- a page with content reads the share of pixels that differ from the ground, in every PNG filter jsPDF can write ---------- */
for (const compression of ["FAST", "MEDIUM", "SLOW"] as Compression[]) {
  for (const share of [0.02, 0.1, 0.5, 1]) {
    const ink = pdfPageInks(pdf([boxed(share)], compression));
    ok(ink.length === 1 && near(ink[0]!.ink, share) && ink[0]!.width === W && ink[0]!.height === H, `${compression}: ${share * 100}% of the page drawn reads as about that (${ink[0]?.ink})`);
  }
}

/* ---------- the floor: a page with real content passes, a page with a speck does not ---------- */
ok(pdfContent(pdf([boxed(0.05)])).ok, "5% of the page drawn counts as content");
ok(!pdfContent(pdf([boxed(MIN_PDF_INK / 4)])).ok, "a sliver far below the floor does not count as content");
ok(/%/.test(pdfContent(pdf([boxed(0.05)])).note), "the note says how much of the page is drawn");

/* ---------- page order: page 1 is the first page image, later pages are read in order ---------- */
const two = pdfPageInks(pdf([flat(BG), boxed(0.5)]));
ok(two.length === 2 && two[0]!.ink === 0 && near(two[1]!.ink, 0.5), "a blank first page is not hidden by content on page 2");
ok(!pdfContent(pdf([flat(BG), boxed(0.5)])).ok, "content is judged on page 1: a blank page 1 fails even when page 2 has content");
ok(pdfContent(pdf([boxed(0.5), flat(BG)])).ok, "page 1 with content passes even when the last page is nearly empty");

/* ---------- what it cannot read fails, it never passes ---------- */
const empty = pdfContent(Buffer.from("not a pdf at all"));
ok(!empty.ok && /no page image/i.test(empty.note), `bytes with no page image are not content (${empty.note})`);
const text = Buffer.from(new jsPDF().text("hello", 10, 10).output("arraybuffer"));
ok(!pdfContent(text).ok, "a PDF with text and no page image is not content here");
const jpeg = Buffer.from(pdf([boxed(0.5)]).toString("latin1").replace("/Filter /FlateDecode", "/Filter /DCTDecode"), "latin1");
const unread = pdfContent(jpeg);
ok(!unread.ok && /unreadable|unsupported/i.test(unread.note), `an image in an encoding the reader does not know is not content (${unread.note})`);

done("pdf-ink");
