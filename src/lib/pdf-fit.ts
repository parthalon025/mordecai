import type { RefObject } from "react";
import { MAX_CAPTURE_PIXELS, MAX_CAPTURE_SIDE, type PdfCaptureOptions } from "@/lib/pdf-export";

// The exporter pads every capture by 8px on each side.
const BLEED = 16;
// Headroom for sub-pixel differences between the page and the export's copy.
const SAFETY = 0.98;

/**
 * The sharpest capture scale (1 to 2) that keeps an element inside the PDF
 * export's size limits. Measured on the live element, which is never smaller
 * than what gets captured (parts marked data-pdf-exclude are dropped from the
 * copy), so the answer is always safe for any profile, party size or report.
 */
export function fitScale(el: HTMLElement | null): number {
  if (!el) return 2;
  const r = el.getBoundingClientRect();
  const w = Math.ceil(r.width) + BLEED;
  const h = Math.ceil(r.height) + BLEED;
  if (!(w > BLEED) || !(h > BLEED)) return 2;
  const limit = Math.min(MAX_CAPTURE_SIDE / w, MAX_CAPTURE_SIDE / h, Math.sqrt(MAX_CAPTURE_PIXELS / (w * h)));
  if (limit >= 2) return 2;
  return Math.max(1, Math.floor(limit * SAFETY * 100) / 100);
}

/**
 * Capture options that size themselves when the export starts, not when the
 * page renders. `expandContainers` makes the exporter measure its trimmed copy
 * (private, excluded sections removed) instead of the whole page, so long
 * manager-only sections never push a shareable PDF over the limit.
 */
export function fittedPdfOptions(ref: RefObject<HTMLElement | null>, base: PdfCaptureOptions = {}): PdfCaptureOptions {
  return {
    ...base,
    expandContainers: true,
    get scale() {
      return fitScale(ref.current);
    },
  };
}

/** True when an export failed because the content is too big, so retrying the same thing won't help. */
export function isPdfSizeError(message: string): boolean {
  return /exceeds|maximum|supported size/i.test(message);
}
