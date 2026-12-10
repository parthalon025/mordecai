// Whether a newer version is out, for the line at the top of every page (UpdateNotice in
// src/components/strengths/whats-new.tsx). It reads GitHub's newest release of the repository updates come from,
// at most once a day per browser, and fails silently. Copilot Managed Runtime's default content security policy
// (connect-src 'self') refuses the request unless the organization's IT admin adds https://api.github.com
// (INSTALL.md, "Before you start"), and GitHub answers at most 60 unsigned requests an hour from one address. A
// refused, offline, timed-out, rate-limited or garbled check is never an error: nothing is thrown, logged or
// retried, so the console capture (src/lib/console-capture.ts) sees nothing, and the connector policy banner
// can't rise (src/lib/connector-policy-monitor.ts watches the host's connector requests for HTTP 442; this one is
// the browser's own). The browser itself still prints one "Refused to connect" line when the policy refuses it.

import { compareVersions } from "@/lib/versions";
import { DAY_MS } from "@/lib/day";

/** The GitHub repository releases come from: the one the installer downloads from (scripts/install/). */
export const UPDATE_REPO = "parthalon025/mordecai";
/** GitHub's newest release of it. Drafts and pre-releases never count as the newest. */
export const LATEST_RELEASE_URL = `https://api.github.com/repos/${UPDATE_REPO}/releases/latest`;
/** One check counts this long: a browser asks GitHub at most once in it. */
export const CHECK_EVERY_MS = DAY_MS;
/** How long GitHub gets to answer before the check counts as failed. */
export const CHECK_TIMEOUT_MS = 10_000;

// Kept in this browser only, like the other display choices (src/lib/disclosure.ts, src/lib/fun.ts).
const CHECK_KEY = "mordecai.latestRelease";
const DISMISSED_KEY = "mordecai.updateDismissed";
const VERSION = /^\d+\.\d+\.\d+$/;

/** The part of a fetch Response the check reads. */
export interface ReleaseResponse {
  ok: boolean;
  json(): Promise<unknown>;
}

/** What the check needs from the browser: the browser's own in the app, stand-ins in tests/gen/update-check.ts. */
export interface UpdateCheckPorts {
  /** Asks GitHub. It may reject: offline, or the content security policy refused it. */
  fetch: (url: string, init: RequestInit) => Promise<ReleaseResponse>;
  /** Where this browser keeps its last check and the version it dismissed; null when storage is off. */
  storage: Pick<Storage, "getItem" | "setItem"> | null;
  /** Milliseconds since the epoch. */
  now: () => number;
  /** How long GitHub gets to answer (CHECK_TIMEOUT_MS unless a test sets it). */
  timeoutMs?: number;
}

/** This browser's localStorage, or null where it's off (some embedded players refuse it). */
export function browserStorage(): Pick<Storage, "getItem" | "setItem"> | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function browserPorts(): UpdateCheckPorts {
  return { fetch: (url, init) => window.fetch(url, init), storage: browserStorage(), now: () => Date.now() };
}

/** The version a release's tag names ("v1.10.0" gives "1.10.0"), or null for any other tag, such as "installer". */
export function tagVersion(tag: unknown): string | null {
  if (typeof tag !== "string") return null;
  const m = /^v(\d+\.\d+\.\d+)$/.exec(tag);
  return m ? m[1]! : null;
}

/** The release notes page for a version. */
export function releaseNotesUrl(version: string): string {
  return `https://github.com/${UPDATE_REPO}/releases/tag/v${version}`;
}

function read(storage: UpdateCheckPorts["storage"], key: string): string {
  try {
    return storage?.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function write(storage: UpdateCheckPorts["storage"], key: string, value: string): void {
  try {
    storage?.setItem(key, value);
  } catch {
    // Storage can be full or off; the check still answers for this visit.
  }
}

interface LastCheck {
  at: number;
  version: string | null;
}

function lastCheck(storage: UpdateCheckPorts["storage"]): LastCheck | null {
  try {
    const v = JSON.parse(read(storage, CHECK_KEY) || "null") as unknown;
    if (!v || typeof v !== "object") return null;
    const { at, version } = v as Record<string, unknown>;
    if (typeof at !== "number" || !Number.isFinite(at)) return null;
    return { at, version: typeof version === "string" && VERSION.test(version) ? version : null };
  } catch {
    return null;
  }
}

/** The version GitHub's newest release names, or null when GitHub can't be read or its newest release names none. */
async function askGitHub(ports: UpdateCheckPorts): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ports.timeoutMs ?? CHECK_TIMEOUT_MS);
  try {
    const res = await ports.fetch(LATEST_RELEASE_URL, {
      signal: controller.signal,
      headers: { Accept: "application/vnd.github+json" },
      // No cookies and no Referer (the page's address). The browser still sends the Origin, as on any cross-site read.
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (!res.ok) return null;
    const body = await res.json();
    return tagVersion(body && typeof body === "object" ? (body as Record<string, unknown>).tag_name : undefined);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The newest release's version ("1.10.0"), or null while none is known. Asks GitHub only when this browser's last
 * check is a day old or more, or there is none. A check that fails still counts, so a refused or offline browser
 * asks again the next day, not on every load, and keeps the version an earlier check found. Never throws.
 */
export async function latestVersion(ports: UpdateCheckPorts): Promise<string | null> {
  try {
    const now = ports.now();
    const last = lastCheck(ports.storage);
    if (last && now >= last.at && now - last.at < CHECK_EVERY_MS) return last.version;
    const version = (await askGitHub(ports)) ?? last?.version ?? null;
    write(ports.storage, CHECK_KEY, JSON.stringify({ at: now, version }));
    return version;
  } catch {
    return null;
  }
}

/** The version this browser dismissed the notice for, or "". */
export function dismissedVersion(storage: UpdateCheckPorts["storage"]): string {
  const v = read(storage, DISMISSED_KEY);
  return VERSION.test(v) ? v : "";
}

export function dismissVersion(storage: UpdateCheckPorts["storage"], version: string): void {
  write(storage, DISMISSED_KEY, version);
}

export interface NewerRelease {
  version: string;
  /** Its release notes on GitHub. */
  notesUrl: string;
}

/** The release to tell about: strictly newer than the app's version and than any version dismissed; otherwise null. */
export function newerRelease(latest: string | null, current: string, dismissed: string): NewerRelease | null {
  if (!latest || !VERSION.test(latest) || compareVersions(latest, current) <= 0) return null;
  if (VERSION.test(dismissed) && compareVersions(latest, dismissed) <= 0) return null;
  return { version: latest, notesUrl: releaseNotesUrl(latest) };
}
