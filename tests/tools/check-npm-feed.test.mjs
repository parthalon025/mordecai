// node tests/tools/check-npm-feed.test.mjs
// Pins scripts/check-npm-feed.mjs, CI's "Company npm feed has every locked package" job, offline: a fake fetch plays
// the feed and npmjs. A lock with a version the feed doesn't serve yet stops every company computer's install with
// E404 (1.13.2), so each way the check could pass wrongly is a case here.
import { checkFeed, lockedTarballs, report, availableOn, LOCKS, tarballsOf } from "../../scripts/check-npm-feed.mjs";

const FEED = "https://feed.example/npm/";
const NOW = Date.parse("2026-12-09T12:00:00Z");
const daysAgo = (d) => new Date(NOW - d * 86_400_000).toISOString();
let bad = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok || !detail ? "" : `\n${detail}`}`);
  if (!ok) bad++;
};

const tgz = (name, version) => `https://registry.npmjs.org/${name}/-/${name.split("/").pop()}-${version}.tgz`;
const lockOf = (pkgs, extra = {}) => ({
  lockfileVersion: 3,
  packages: {
    "": { name: "app", version: "0.1.0" },
    ...Object.fromEntries(pkgs.map(([name, version]) => [`node_modules/${name}`, { version, resolved: tgz(name, version) }])),
    ...extra,
  },
});
// Publish times npmjs reports.
const PUBLISHED = {
  vite: { "7.3.8": daysAgo(40) },
  "@typescript-eslint/parser": { "8.74.0": daysAgo(20), "8.75.0": "2026-12-07T17:06:15.850Z" },
  "js-yaml": { "4.3.3": daysAgo(3) },
};

/**
 * A fake fetch. feed(url, init) gives the feed's status (or throws for no answer); npmjs answers packuments from
 * PUBLISHED unless npmjsDown. Records every call.
 */
function fakeFetch({ feed, npmjsDown = false }) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? "GET", redirect: init.redirect });
    let cancelled = false;
    const res = (status, body) => ({ status, body: { cancel: async () => { cancelled = true; } }, json: async () => body, get cancelled() { return cancelled; } });
    if (url.startsWith(FEED)) {
      if ((init.method ?? "GET") === "HEAD") return res(405); // the real feed refuses HEAD
      return res(feed(url, init));
    }
    if (url.startsWith("https://registry.npmjs.org/")) {
      if (npmjsDown) throw new TypeError("fetch failed");
      const name = decodeURIComponent(url.slice("https://registry.npmjs.org/".length));
      return PUBLISHED[name] ? res(200, { name, time: PUBLISHED[name] }) : res(404, {});
    }
    throw new Error(`unexpected request ${url}`);
  };
  return { fn, calls };
}
const run = async (lock, fake) => {
  const result = await checkFeed({ lock, feed: FEED, fetchFn: fake.fn, now: NOW, sleep: async () => {} });
  return { result, ...report(result) };
};
const ALL_THERE = (url) => (url.includes("/vite/") ? 302 : 200);

// 1. Every tarball on the feed: green, by GET with redirect manual, and never HEAD (which the feed answers 405).
{
  const fake = fakeFetch({ feed: ALL_THERE });
  const r = await run(lockOf([["vite", "7.3.8"], ["@typescript-eslint/parser", "8.74.0"]]), fake);
  check("all on the feed (200, 302): green", r.ok && /VERDICT: green/.test(r.text), r.text);
  check("each tarball fetched at its feed address", fake.calls.some((c) => c.url === `${FEED}@typescript-eslint/parser/-/parser-8.74.0.tgz`));
  check("GET with redirect manual, never HEAD", fake.calls.filter((c) => c.url.startsWith(FEED)).every((c) => c.method === "GET" && c.redirect === "manual"));
  check("no npmjs lookup when nothing is missing", !fake.calls.some((c) => c.url.startsWith("https://registry.npmjs.org/")));
}

// 2. A 404 on the feed: red, naming the package, its publish time and the day it reaches the feed.
{
  const fake = fakeFetch({ feed: (url) => (url.includes("parser-8.75.0") ? 404 : 200) });
  const r = await run(lockOf([["vite", "7.3.8"], ["@typescript-eslint/parser", "8.75.0"]]), fake);
  check("a 404: red", !r.ok && /VERDICT: red: 1 missing/.test(r.text), r.text);
  check("names the package and version", /MISSING @typescript-eslint\/parser@8\.75\.0 \(the feed answered 404\)/.test(r.text), r.text);
  check("says when it was published and when it reaches the feed", /published 2026-12-07 17:06 UTC, on the feed from about 2026-12-14 17:06 UTC/.test(r.text), r.text);
  check("says when to re-run", /re-run this check after 2026-12-15/.test(r.text), r.text);
  check("an ::error:: line for CI", /^::error::1 locked package isn't on the company npm feed/m.test(r.text), r.text);
  check("availableOn is publish + 7 days", availableOn("2026-12-07T17:06:15.850Z") === "2026-12-14T17:06:15.850Z");
}

// 3. A 403 (the feed refuses it) counts as missing too.
{
  const r = await run(lockOf([["vite", "7.3.8"]]), fakeFetch({ feed: () => 403 }));
  check("a 403: red", !r.ok && /MISSING vite@7\.3\.8 \(the feed answered 403\)/.test(r.text), r.text);
}

// 4. 429 and 5xx are asked again; one that clears is there, one that never does falls back to the age rule.
{
  const tries = new Map();
  const fake = fakeFetch({
    feed: (url) => {
      const n = (tries.get(url) ?? 0) + 1;
      tries.set(url, n);
      if (url.includes("/vite/")) return n < 2 ? 429 : 200;
      return 503;
    },
  });
  const r = await run(lockOf([["vite", "7.3.8"], ["@typescript-eslint/parser", "8.74.0"]]), fake);
  check("a 429 then 200: asked again and there", (tries.get(`${FEED}vite/-/vite-7.3.8.tgz`) ?? 0) === 2);
  check("503 every time: judged by age, old enough, green with a warning", r.ok && /::warning::1 of them got no answer/.test(r.text), r.text);
}

// 5. The feed can't be reached at all: the age rule decides, and says so.
{
  const unreachable = () => { throw new TypeError("fetch failed"); };
  const old = await run(lockOf([["vite", "7.3.8"], ["@typescript-eslint/parser", "8.74.0"]]), fakeFetch({ feed: unreachable }));
  check("feed down, every version old enough: green", old.ok, old.text);
  check("feed down: a ::warning:: line names the fallback", /::warning::2 of them got no answer from feed\.example, so they were judged by age instead/.test(old.text), old.text);
  const young = await run(lockOf([["vite", "7.3.8"], ["js-yaml", "4.3.3"]]), fakeFetch({ feed: unreachable }));
  check("feed down, a version younger than 7 days: red", !young.ok && /MISSING js-yaml@4\.3\.3 \(the feed didn't answer and it is younger than the hold\)/.test(young.text), young.text);
  const blind = await run(lockOf([["vite", "7.3.8"]]), fakeFetch({ feed: unreachable, npmjsDown: true }));
  check("feed and npmjs both down: red, never a silent pass", !blind.ok && /neither the feed nor npmjs answered/.test(blind.text), blind.text);
}

// 6. Lock entries without an npmjs tarball are skipped: the root, links, workspaces, bundled, git and file deps.
{
  const lock = lockOf([["vite", "7.3.8"]], {
    "node_modules/local": { resolved: "packages/local", link: true },
    "packages/local": { version: "1.0.0" },
    "node_modules/bundled": { version: "1.0.0", inBundle: true },
    "node_modules/from-git": { version: "1.0.0", resolved: "git+ssh://git@github.com/x/y.git#abc" },
    "node_modules/from-file": { version: "1.0.0", resolved: "file:vendor/z.tgz" },
    "node_modules/a/node_modules/vite": { version: "7.3.8", resolved: tgz("vite", "7.3.8") },
  });
  const list = lockedTarballs(lock, FEED);
  check("only npmjs tarballs, each once", list.length === 1 && list[0].name === "vite", JSON.stringify(list));
  const fake = fakeFetch({ feed: ALL_THERE });
  const r = await run(lock, fake);
  check("skipped entries are never fetched", r.ok && fake.calls.length === 1, JSON.stringify(fake.calls));
  const empty = report(await checkFeed({ lock: lockOf([]), feed: FEED, fetchFn: fake.fn, now: NOW, sleep: async () => {} }));
  check("a lock with nothing to check is red, not a silent pass", !empty.ok, empty.text);
}

// 7. Two locks: the app's and Microsoft's setup tool's (scripts/install/cli), which the installers install with npm ci. A
// tarball both name is fetched once; a missing one names the lock that holds it; a lock with nothing to check is red.
{
  check("by default both locks the installers install from", JSON.stringify(LOCKS) === JSON.stringify(["package-lock.json", "scripts/install/cli/package-lock.json"]));
  const app = { file: "package-lock.json", lock: lockOf([["vite", "7.3.8"], ["@typescript-eslint/parser", "8.74.0"]]) };
  const tool = { file: "scripts/install/cli/package-lock.json", lock: lockOf([["vite", "7.3.8"], ["@typescript-eslint/parser", "8.75.0"]]) };
  const { items } = tarballsOf([app, tool], FEED);
  const vite = items.find((i) => i.name === "vite");
  check("a tarball both locks name is listed once, from both", items.length === 3 && vite.from.join() === "package-lock.json,scripts/install/cli/package-lock.json", JSON.stringify(items));
  const fake = fakeFetch({ feed: (url) => (url.includes("parser-8.75.0") ? 404 : 200) });
  const result = await checkFeed({ locks: [app, tool], feed: FEED, fetchFn: fake.fn, now: NOW, sleep: async () => {} });
  const r = report(result);
  check("fetched once each", fake.calls.filter((c) => c.url.startsWith(FEED)).length === 3, JSON.stringify(fake.calls));
  check("the header names both locks", /^3 locked packages \(package-lock\.json, scripts\/install\/cli\/package-lock\.json\) checked/.test(r.text), r.text);
  check("a package only the setup tool's lock names: red, naming that lock", !r.ok && /MISSING @typescript-eslint\/parser@8\.75\.0 \(the feed answered 404\), locked in scripts\/install\/cli\/package-lock\.json:/.test(r.text), r.text);
  const blank = report(await checkFeed({ locks: [app, { file: "scripts/install/cli/package-lock.json", lock: lockOf([]) }], feed: FEED, fetchFn: fakeFetch({ feed: ALL_THERE }).fn, now: NOW, sleep: async () => {} }));
  check("a second lock with nothing to check is red, by name", !blank.ok && /::error::scripts\/install\/cli\/package-lock\.json names no package from npmjs/.test(blank.text), blank.text);
}

process.exit(bad ? 1 : 0);
