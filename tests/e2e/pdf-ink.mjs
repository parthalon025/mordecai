// Reads an exported PDF the way a person sees it: how much of each page image is not its background colour.
// A PDF the exporter made from an invisible page is the right size and has the right header but one flat colour on
// every page, so file name, "%PDF-" and byte size prove nothing about content. Node built-ins only; shared by the e2e
// specs that download or attach a PDF, and proven on made-up PDFs by tests/gen/pdf-ink.ts.
//
// It reads what jsPDF writes for the exporter's pages: 8-bit RGB or grey images, Flate with PNG predictors. Anything
// else is "unreadable", which never passes: a reader that cannot decode must not call a page good.
import zlib from "node:zlib";

/** A page counts as having content when at least this share of its pixels differ from its most common colour. Real
 *  report pages measure several percent; a blank export measures exactly 0. */
export const MIN_PDF_INK = 0.01;

/** One entry per page image, in page order (jsPDF writes them as the pages are added); `ink` is 0 to 1. Throws on an
 *  image it cannot decode, so `pdfContent` is the form for a check. */
export function pdfPageInks(buf) {
  const s = buf.toString("latin1");
  const images = [];
  for (let at = s.indexOf("/Subtype /Image"); at >= 0; at = s.indexOf("/Subtype /Image", at + 1)) {
    const objStart = s.lastIndexOf(" obj", at);
    const streamAt = s.indexOf("stream", at);
    const dict = s.slice(objStart, streamAt);
    const start = streamAt + "stream".length + (s[streamAt + 6] === "\r" ? 2 : 1);
    const length = Number(/\/Length\s+(\d+)/.exec(dict)?.[1]);
    if (!(length > 0) || s.indexOf("endstream", start + length) < 0) throw new Error("unreadable: an image stream has no usable length");
    images.push({ dict, raw: buf.subarray(start, start + length), smask: /\/SMask\s+(\d+)\s+0\s+R/.exec(dict)?.[1], id: s.slice(s.lastIndexOf("\n", objStart) + 1, objStart).trim() });
  }
  // An alpha mask is a second image object that belongs to the first, not a page of its own.
  const masks = new Set(images.map((i) => i.smask).filter(Boolean));
  return images.filter((i) => !masks.has(i.id.split(/\s+/)[0])).map((i) => ink(i.dict, i.raw));
}

function ink(dict, raw) {
  const num = (key) => Number(new RegExp(`/${key}\\s+(\\d+)`).exec(dict)?.[1]);
  const width = num("Width"), height = num("Height");
  const filter = /\/Filter\s*\[?\s*\/(\w+)/.exec(dict)?.[1];
  const space = /\/ColorSpace\s*\/(\w+)/.exec(dict)?.[1];
  const colors = space === "DeviceRGB" ? 3 : space === "DeviceGray" ? 1 : 0;
  if (filter !== "FlateDecode" || !colors || num("BitsPerComponent") !== 8 || !(width > 0 && height > 0)) {
    throw new Error(`unsupported image encoding (${filter ?? "no filter"}, ${space ?? "no colour space"}, ${num("BitsPerComponent")} bit)`);
  }
  const data = zlib.inflateSync(raw);
  const predictor = Number(/\/Predictor\s+(\d+)/.exec(dict)?.[1] ?? 1);
  const pixels = predictor >= 10 ? unfilter(data, width, height, colors) : data;
  if (pixels.length < width * height * colors) throw new Error("unreadable: the image holds fewer pixels than it declares");
  return { width, height, ink: share(pixels, width * height, colors) };
}

/** Undoes PNG row filters (None, Sub, Up, Average, Paeth). Each row is a filter byte, then the row's samples. */
function unfilter(data, width, height, bpp) {
  const stride = width * bpp;
  if (data.length < height * (stride + 1)) throw new Error("unreadable: the image holds fewer rows than it declares");
  const out = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const tag = data[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? out[dst + i - bpp] : 0; // left
      const b = y ? out[dst - stride + i] : 0; // above
      const c = y && i >= bpp ? out[dst - stride + i - bpp] : 0; // above left
      let predicted;
      if (tag === 0) predicted = 0;
      else if (tag === 1) predicted = a;
      else if (tag === 2) predicted = b;
      else if (tag === 3) predicted = (a + b) >> 1;
      else if (tag === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        predicted = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else throw new Error(`unreadable: unknown PNG filter ${tag}`);
      out[dst + i] = (data[src + i] + predicted) & 255;
    }
  }
  return out;
}

/** Share of pixels that are not the page's most common colour. */
function share(pixels, count, bpp) {
  const key = (p) => (bpp === 3 ? (pixels[p * 3] << 16) | (pixels[p * 3 + 1] << 8) | pixels[p * 3 + 2] : pixels[p]);
  const seen = new Map();
  for (let p = 0; p < count; p += 7) seen.set(key(p), (seen.get(key(p)) ?? 0) + 1);
  let ground = -1, most = 0;
  for (const [k, n] of seen) if (n > most) { ground = k; most = n; }
  let other = 0;
  for (let p = 0; p < count; p++) if (key(p) !== ground) other++;
  return other / count;
}

/** For a check: does page 1 hold content? `note` says what was measured, or why it could not be read. */
export function pdfContent(buf) {
  let pages;
  try {
    pages = pdfPageInks(buf);
  } catch (err) {
    return { ok: false, note: String(err.message || err) };
  }
  if (!pages.length) return { ok: false, note: "no page image in the PDF" };
  const first = pages[0].ink;
  return { ok: first >= MIN_PDF_INK, note: `${(first * 100).toFixed(1)}% of page 1 is not its background, ${pages.length} page${pages.length === 1 ? "" : "s"}` };
}
