// The documents and files the program serves (docs/specs/local-route.md, sections 4.3 and 4.4). At start the built
// app's index.html is rewritten into the shell: its one entry script becomes a mordecai-entry meta, and boot.js
// (which opens the session, shows the state screens and then imports the entry) plus status.css take its place.
// The shell never carries a session secret; only the single-use launch redemption document does.
import fs from "node:fs";
import path from "node:path";

/** The policy on every document. api.github.com is the update check's one request (src/lib/update-check.ts). */
export const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://api.github.com; worker-src 'self' blob:; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'";

export const BOOT_SCRIPT = '<script type="module" src="/mordecai/boot.js"></script>';
export const STATUS_STYLES = '<link rel="stylesheet" href="/mordecai/status.css">';

export class ShellError extends Error {
  constructor() {
    super("built app not found or not recognised");
    this.name = "ShellError";
  }
}

const ENTRY = /<script\b(?=[^>]*\btype="module")[^>]*\bsrc="(\/mordecai\/assets\/index-[A-Za-z0-9_-]+\.js)"[^>]*><\/script>/g;

export interface Shell {
  html: string;
  /** The app's entry script, "/mordecai/assets/index-*.js". */
  entry: string;
  /** The app's stylesheet links, which the status documents share so their screens wear the app's colours. */
  styles: string[];
}
const STYLESHEET = /<link\b(?=[^>]*\brel="stylesheet")[^>]*\bhref="\/mordecai\/assets\/[A-Za-z0-9_.-]+\.css"[^>]*>/g;

/** The shell from the built index.html: exactly one entry script, under /mordecai/assets/, else ShellError. */
export function rewriteShell(built: string): Shell {
  const found = [...built.matchAll(ENTRY)];
  if (found.length !== 1) throw new ShellError();
  const [tag, entry] = [found[0]![0], found[0]![1]!];
  const html = built.replace(tag, `<meta name="mordecai-entry" content="${entry}">\n    ${BOOT_SCRIPT}\n    ${STATUS_STYLES}`);
  return { html, entry, styles: [...built.matchAll(STYLESHEET)].map((m) => m[0]) };
}

/** Reads <distDir>/index.html once; ShellError when it is missing or not the app's build. */
export function loadShell(distDir: string): Shell {
  let built: string;
  try {
    built = fs.readFileSync(path.join(distDir, "index.html"), "utf8");
  } catch {
    throw new ShellError();
  }
  return rewriteShell(built);
}

const page = (head: string, styles: string[]) => `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Mordecai</title>\n${head}\n${[...styles, STATUS_STYLES].join("\n")}\n${BOOT_SCRIPT}\n</head>\n<body></body>\n</html>\n`;

/** The launch redemption: boot.js stores this secret in sessionStorage and moves to /mordecai/. */
export function launchDocument(secret: string, styles: string[] = []): string {
  if (!/^[A-Za-z0-9_-]+$/.test(secret)) throw new Error("not a session secret");
  return page(`<meta name="mordecai-session" content="${secret}">`, styles);
}

/** A used, expired or unknown launch code: boot.js shows "Open Mordecai from its icon". */
export function noSessionDocument(styles: string[] = []): string {
  return page('<meta name="mordecai-screen" content="noSession">', styles);
}

const TYPES: Record<string, string> = {
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".json": "application/json",
  ".wasm": "application/wasm",
  ".map": "application/json",
};

/** A file directly inside `root` (or a sub-folder), by its served name; null when missing or outside `root`. */
export function readStatic(root: string, name: string): { body: Buffer; type: string } | null {
  if (!/^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)*$/.test(name) || name.split("/").some((p) => p === "." || p === "..")) return null;
  const full = path.resolve(root, ...name.split("/"));
  if (!full.startsWith(path.resolve(root) + path.sep)) return null;
  try {
    const stat = fs.statSync(full);
    if (!stat.isFile()) return null;
    return { body: fs.readFileSync(full), type: TYPES[path.extname(full).toLowerCase()] ?? "application/octet-stream" };
  } catch {
    return null;
  }
}
