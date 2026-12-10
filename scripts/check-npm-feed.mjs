// Does the company npm feed serve every package package-lock.json locks? CI runs it (.github/workflows/ci.yml,
// "Company npm feed has every locked package"):
//   node scripts/check-npm-feed.mjs [package-lock.json]
//   NPM_FEED_URL  the feed (default Microsoft's package feed proxy, which company computers install from)
// Company computers point npm at a feed that serves a version only once it is HOLD_DAYS old, and npm swaps
// registry.npmjs.org in the lock for that feed, so a lock with a younger version stops the installers' npm
// install with E404. Each locked tarball is fetched from the feed (GET: the feed answers HEAD with 405).
// When the feed doesn't answer, a package counts as there once npmjs published it HOLD_DAYS ago, and a
// ::warning:: line says so. A package neither can vouch for counts as missing: the check never passes on
// a guess. Exit 0 when every package is there, 1 otherwise.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

export const DEFAULT_FEED = "https://packagefeedproxy.microsoft.io/npm/";
export const NPMJS = "https://registry.npmjs.org/";
/** How long the feed holds a new version back, in days (measured: between 6.93 and 7.27). */
export const HOLD_DAYS = 7;
const DAY_MS = 86_400_000;

/** Every tarball the lock downloads from npmjs, once each: { name, version, tarball (npmjs), url (on the feed) }. */
export function lockedTarballs(lock, feed = DEFAULT_FEED) {
  const base = feed.endsWith("/") ? feed : `${feed}/`;
  const seen = new Map();
  for (const entry of Object.values(lock?.packages ?? {})) {
    const resolved = entry?.resolved;
    // The root, links, workspaces and bundled packages have no npmjs tarball.
    if (typeof resolved !== "string" || !resolved.startsWith(NPMJS) || seen.has(resolved)) continue;
    const rest = resolved.slice(NPMJS.length);
    const name = decodeURIComponent(rest.slice(0, rest.indexOf("/-/")));
    seen.set(resolved, { name, version: entry.version, tarball: resolved, url: base + rest });
  }
  return [...seen.values()];
}

/** What a feed status means: "there" (2xx, 3xx), "retry" (429, 5xx, no answer) or "missing" (any other answer). */
export function feedVerdict(status) {
  if (typeof status !== "number") return "retry";
  if (status >= 200 && status < 400) return "there";
  if (status === 429 || status >= 500) return "retry";
  return "missing";
}

/** When a version published at `published` (ISO time) reaches the feed: HOLD_DAYS later, as an ISO time. */
export const availableOn = (published) => new Date(Date.parse(published) + HOLD_DAYS * DAY_MS).toISOString();

/** Whether a version published at `published` is old enough for the feed at `now` (ms). */
export const oldEnough = (published, now) => now - Date.parse(published) >= HOLD_DAYS * DAY_MS;

// One request, again on 429, 5xx or no answer. Returns the last status, or null when nothing ever answered.
async function ask(fetchFn, url, init, { retries, sleep }) {
  let last = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt) await sleep(500 * attempt);
    try {
      const res = await fetchFn(url, init);
      last = res.status;
      if (feedVerdict(res.status) !== "retry") return res;
      await res.body?.cancel?.().catch(() => {});
    } catch {
      // no answer: try again
    }
  }
  return last === null ? null : { status: last, body: null, json: async () => null };
}

async function inParallel(items, limit, fn) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      await fn(items[i], i);
    }
  }));
}

/**
 * Checks every locked tarball against the feed. Ports: fetchFn (fetch), now (ms), sleep. Returns
 * { feed, checked, missing: [{ name, version, why, published, availableOn }], judgedByAge }: judgedByAge counts the
 * packages the feed didn't answer for, judged by the npmjs publish time instead.
 */
export async function checkFeed({ lock, feed = DEFAULT_FEED, fetchFn = fetch, now = Date.now(), sleep, retries = 2, concurrency = 16 }) {
  const wait = sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const items = lockedTarballs(lock, feed);
  const missing = [];
  const unanswered = [];
  await inParallel(items, concurrency, async (item) => {
    const res = await ask(fetchFn, item.url, { method: "GET", redirect: "manual" }, { retries, sleep: wait });
    if (res) await res.body?.cancel?.().catch(() => {});
    const verdict = res ? feedVerdict(res.status) : "retry";
    if (verdict === "missing") missing.push({ ...item, why: `the feed answered ${res.status}` });
    else if (verdict === "retry") unanswered.push(item);
  });

  // Publish times from npmjs, once per package name: for every missing package, and for the age rule.
  const times = new Map();
  const names = [...new Set([...missing, ...unanswered].map((m) => m.name))];
  await inParallel(names, concurrency, async (name) => {
    const res = await ask(fetchFn, NPMJS + name.replace("/", "%2F"), { method: "GET" }, { retries, sleep: wait });
    if (res && res.status === 200) times.set(name, (await res.json().catch(() => null))?.time ?? null);
    else await res?.body?.cancel?.().catch(() => {});
  });
  const published = (m) => times.get(m.name)?.[m.version] ?? null;

  for (const m of unanswered) {
    const p = published(m);
    if (!p) missing.push({ ...m, why: "neither the feed nor npmjs answered" });
    else if (!oldEnough(p, now)) missing.push({ ...m, why: "the feed didn't answer and it is younger than the hold" });
  }
  for (const m of missing) {
    m.published = published(m);
    m.availableOn = m.published ? availableOn(m.published) : null;
  }
  missing.sort((a, b) => (a.availableOn ?? "~").localeCompare(b.availableOn ?? "~") || a.name.localeCompare(b.name));
  return { feed, checked: items.length, missing, judgedByAge: unanswered.length };
}

const day = (iso) => iso.slice(0, 10);
const minute = (iso) => `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;

/** The report a person reads, and whether the check passed. */
export function report({ feed, checked, missing, judgedByAge }) {
  const host = (() => {
    try {
      return new URL(feed).host;
    } catch {
      return feed;
    }
  })();
  const lines = [`${checked} locked packages checked against ${feed}`];
  if (!checked) {
    lines.push("::error::The lock names no package from npmjs, so there was nothing to check: is it the right file?", "VERDICT: red: nothing checked");
    return { ok: false, text: lines.join("\n") };
  }
  if (judgedByAge) {
    lines.push(
      `::warning::${judgedByAge} of them got no answer from ${host}, so they were judged by age instead: a version counts as there once npmjs published it ${HOLD_DAYS} days ago.`,
    );
  }
  for (const m of missing) {
    const when = m.published ? `published ${minute(m.published)}, on the feed from about ${minute(m.availableOn)}` : "publish time unknown";
    lines.push(`MISSING ${m.name}@${m.version} (${m.why}): ${when}`);
  }
  if (missing.length) {
    const dates = missing.map((m) => m.availableOn).filter(Boolean).sort();
    const rerun = dates.length ? day(new Date(Date.parse(dates.at(-1)) + DAY_MS).toISOString()) : null;
    lines.push(
      `::error::${missing.length} locked package${missing.length === 1 ? " isn't" : "s aren't"} on the company npm feed (${host}) yet, so the installers' npm install stops there with E404. ` +
        (rerun
          ? `The feed serves a version ${HOLD_DAYS} days after it is published: re-run this check after ${rerun}, or lock older versions.`
          : "Re-run this check; if it stays red, lock older versions."),
      `VERDICT: red: ${missing.length} missing`,
    );
  } else {
    lines.push("VERDICT: green");
  }
  return { ok: missing.length === 0, text: lines.join("\n") };
}

async function main() {
  const lockPath = path.resolve(process.argv[2] || "package-lock.json");
  const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
  const result = await checkFeed({ lock, feed: process.env.NPM_FEED_URL || DEFAULT_FEED });
  const { ok, text } = report(result);
  console.log(text);
  return ok ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then(
    (code) => process.exit(code),
    (error) => {
      console.log(`::error::${error instanceof Error ? error.message : String(error)}`);
      process.exit(1);
    },
  );
}
