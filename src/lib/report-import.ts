import { capitalize } from "./text";

// Name helpers for report import (the pipeline itself is src/lib/ingest).

// Any script: a capitalized word, optionally joined by lowercase surname
// particles ("Anna van der Berg"), up to four words.
const WORD = "\\p{Lu}[\\p{L}\\p{M}'’.-]*";
const PARTICLE = "(?:van|von|der|den|de|del|della|la|le|du|da|di|dos|das|bin|al|el|ten|ter)";
const NAME = `(${WORD}(?:\\s+(?:${PARTICLE}\\s+)*${WORD}){1,3})`;

// Words that can follow the name in report text ("... for Jane Smith This report ...").
const TRAILING = new Set(["This", "The", "These", "Your", "You", "Report", "Strengths", "CliftonStrengths", "Gallup"]);

/** "Top 5 for Jane Smith" style headings in the report text. */
export function nameFromText(text: string): string {
  const m = new RegExp(`(?:Top\\s+\\d{1,2}|CliftonStrengths\\s*(?:®\\s*)?34|Strengths\\s+Insight\\s+Report)\\s+for\\s+${NAME}`, "u").exec(
    text.normalize("NFC"),
  );
  if (!m) return "";
  const words = m[1]!.trim().split(/\s+/);
  while (words.length > 2 && TRAILING.has(words[words.length - 1]!)) words.pop();
  if (TRAILING.has(words[words.length - 1]!)) words.pop();
  return words.length >= 2 ? words.join(" ") : "";
}

/**
 * Gallup's download names look like "Smith-Jane-ALL_34.pdf" or
 * "Smith-Jane-SF_TOP_5.pdf" (Last-First-REPORT). Any script, hyphenated
 * surnames and a browser's " (1)" duplicate suffix are allowed.
 */
export function nameFromFile(fileName: string): string {
  const m = /^([\p{L}\p{M}'’ -]+)-([\p{L}\p{M}'’ ]+)-([A-Z_]*\d[A-Z0-9_]*)(?:\s*\(\d+\)|\s+\d+)?\.pdf$/iu.exec(fileName.normalize("NFC").trim());
  return m ? `${m[2]!.trim()} ${m[1]!.trim()}` : "";
}

/** Letters only, lowercase: "JANE SMI TH" and "Jane Smith" compare equal. */
export function compactName(name: string): string {
  return name.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}]/gu, "");
}

/** The most frequent "NAME | MM-DD-YYYY" footer in the report. */
export function footerNameFromText(text: string): string {
  const counts = new Map<string, number>();
  for (const line of text.normalize("NFC").split(/\r?\n/)) {
    const m = /^\s*([\p{L}\p{M}'’. -]{3,60}?)\s*\|\s*\d{2}-\d{2}-\d{4}\s*$/u.exec(line);
    if (m) counts.set(m[1]!.trim(), (counts.get(m[1]!.trim()) ?? 0) + 1);
  }
  let best = "";
  for (const [k, n] of counts) if (n > (counts.get(best) ?? 0)) best = k;
  return best;
}

export function titleCase(name: string): string {
  return name
    .toLowerCase()
    .split(/\s+/)
    .map(capitalize)
    .join(" ");
}
