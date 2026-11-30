// Stage 1: get text out of a PDF, several ways, without ever failing silently.

export const MAX_REPORT_BYTES = 15 * 1024 * 1024;

export type ReadErrorClass = "not-pdf" | "too-large" | "protected" | "encrypted" | "unreadable" | "no-text" | "image";

export class ReadError extends Error {
  constructor(public errorClass: ReadErrorClass) {
    super(errorClass);
  }
}

const IMAGE_MIME = /^image\/(png|jpe?g)$/i;
const IMAGE_EXT = /\.(png|jpe?g)$/i;

/** PNG or JPEG/JPG, by MIME type or file extension. */
export function isImageFile(fileName: string, mimeType = ""): boolean {
  return IMAGE_MIME.test(mimeType.trim()) || IMAGE_EXT.test(fileName.trim());
}

export interface PdfText {
  pages: number;
  /** Text variants, each one string per page. */
  variants: Record<"lines" | "items" | "positioned", string[]>;
}

// Microsoft Purview / Office IRM protected PDFs: other readers get a one-page
// placeholder instead of the report. We detect it; we never try to open it.
const PROTECTED_BYTES = ["MicrosoftIRMServices", "MSIP_Label"];
const PROTECTED_TEXT = /This PDF file is protected|does not support opening files protected by Microsoft Office/i;

export function isProtectedPdf(bytes: Uint8Array, text = ""): boolean {
  if (PROTECTED_TEXT.test(text)) return true;
  const head = new TextDecoder("latin1").decode(bytes);
  return head.includes("/Encrypt") && PROTECTED_BYTES.some((m) => head.includes(m));
}

interface Item {
  str: string;
  x: number;
  y: number;
  hasEOL: boolean;
}

// Rebuild lines from item positions: same baseline (±2pt) = same line, left to right.
function positioned(items: Item[]): string {
  const rows: { y: number; items: Item[] }[] = [];
  for (const it of items) {
    if (!it.str.trim()) continue;
    const row = rows.find((r) => Math.abs(r.y - it.y) <= 2);
    if (row) row.items.push(it);
    else rows.push({ y: it.y, items: [it] });
  }
  return rows
    .sort((a, b) => b.y - a.y)
    .map((r) => r.items.sort((a, b) => a.x - b.x).map((i) => i.str).join(" "))
    .join("\n");
}

export async function readPdf(bytes: Uint8Array): Promise<PdfText> {
  if (bytes.byteLength > MAX_REPORT_BYTES) throw new ReadError("too-large");
  if (new TextDecoder("latin1").decode(bytes.subarray(0, 1024)).indexOf("%PDF-") < 0) throw new ReadError("not-pdf");
  if (isProtectedPdf(bytes)) throw new ReadError("protected");
  const { getDocumentProxy, extractText, extractTextItems } = await import("unpdf");
  let doc;
  try {
    // pdf.js takes ownership of the buffer it is given.
    doc = await getDocumentProxy(bytes.slice());
  } catch (err) {
    if ((err as Error)?.name === "PasswordException") throw new ReadError("encrypted");
    throw new ReadError("unreadable");
  }
  try {
    const { text, totalPages } = await extractText(doc, { mergePages: false });
    if (isProtectedPdf(new Uint8Array(), text.join("\n"))) throw new ReadError("protected");
    let items: string[] = text.map(() => "");
    let pos: string[] = text.map(() => "");
    try {
      const r = await extractTextItems(doc);
      items = r.items.map((p) => p.map((i) => i.str).join(" "));
      pos = r.items.map((p) => positioned(p));
    } catch {
      // Item positions are a second opinion only.
    }
    if (text.join("").replace(/\s/g, "").length < 20) throw new ReadError("no-text");
    return { pages: totalPages, variants: { lines: text, items, positioned: pos } };
  } catch (err) {
    if (err instanceof ReadError) throw err;
    throw new ReadError("unreadable");
  } finally {
    void doc.destroy?.();
  }
}
