// The new version notice's check (src/lib/update-check.ts), at its interface, with GitHub, the browser's storage and
// the clock as stand-ins: which release tags count, when a release is newer than the app, one check a day per
// browser, dismissal per version, and failing silently when GitHub can't be reached (the content security policy
// refused it, offline, rate-limited, timed out, garbled).
import {
  CHECK_EVERY_MS,
  LATEST_RELEASE_URL,
  UPDATE_REPO,
  dismissVersion,
  dismissedVersion,
  latestVersion,
  newerRelease,
  releaseNotesUrl,
  tagVersion,
  type ReleaseResponse,
  type UpdateCheckPorts,
} from "@/lib/update-check";
import { APP_VERSION } from "@/lib/versions";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

/** An in-memory localStorage. */
function memoryStorage(seed: Record<string, string> = {}) {
  const m = new Map(Object.entries(seed));
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}
/** Storage that refuses every read and write, as some embedded players do. */
const refusingStorage = { getItem: (): string | null => { throw new Error("storage off"); }, setItem: (): void => { throw new Error("storage off"); } };

/** GitHub's stand-in: answers with a tag, a status, a body, a rejection or never; counts the requests. */
interface Answer { tag?: unknown; status?: number; body?: () => Promise<unknown>; reject?: unknown; throwNow?: boolean; hang?: boolean }
function fakeGitHub(first: Answer) {
  const gh = {
    answer: first,
    seen: [] as { url: string; init: RequestInit }[],
    fetch: (url: string, init: RequestInit): Promise<ReleaseResponse> => {
      gh.seen.push({ url, init });
      const a = gh.answer;
      if (a.throwNow) throw new TypeError("fetch is not available");
      if (a.reject !== undefined) return Promise.reject(a.reject);
      if (a.hang) return new Promise((_, no) => init.signal?.addEventListener("abort", () => no(new DOMException("The operation was aborted.", "AbortError"))));
      const status = a.status ?? 200;
      return Promise.resolve({ ok: status >= 200 && status < 300, json: a.body ?? (() => Promise.resolve({ tag_name: a.tag })) });
    },
  };
  return gh;
}
type GitHub = ReturnType<typeof fakeGitHub>;
const T0 = Date.UTC(2026, 11, 8, 15); // clock-ok: a fixed instant the stand-in clock starts from
const HOUR = 60 * 60 * 1000;
const ports = (gh: GitHub, storage: UpdateCheckPorts["storage"], now = T0): UpdateCheckPorts => ({ fetch: gh.fetch, storage, now: () => now, timeoutMs: 20 });

// Nothing in this suite may log or leave a promise rejected: that is what the console capture and the policy
// banner would see.
const logged: string[] = [];
const LEVELS = ["log", "info", "warn", "error", "debug"] as const;
const realConsole = Object.fromEntries(LEVELS.map((l) => [l, console[l]])) as Record<(typeof LEVELS)[number], (...a: unknown[]) => void>;
for (const level of LEVELS) {
  console[level] = (...args: unknown[]) => {
    // This suite's own failure lines still print.
    if (typeof args[0] === "string" && args[0].startsWith("✗")) return realConsole[level](...args);
    logged.push(`${level}: ${args.map(String).join(" ")}`);
  };
}
let unhandled = 0;
process.on("unhandledrejection", () => { unhandled++; });

/* ---------- Which tags count ---------- */
ok(tagVersion("v1.10.0") === "1.10.0" && tagVersion("v2.0.0") === "2.0.0" && tagVersion("v10.20.30") === "10.20.30", "a v-prefixed MAJOR.MINOR.PATCH tag names a version");
for (const t of ["installer", "1.10.0", "v1.10", "v1.10.0-beta", "v1.10.0.1", " v1.10.0", "v1.10.0 ", "V1.10.0", "", "latest"]) ok(tagVersion(t) === null, `tag "${t}" names no version`);
for (const t of [null, undefined, 110, { tag: "v1.0.0" }, ["v1.0.0"]]) ok(tagVersion(t) === null, `a tag that isn't text (${JSON.stringify(t)}) names no version`);

/* ---------- When a release is newer ---------- */
const n = newerRelease("1.10.0", "1.9.0", "");
ok(n?.version === "1.10.0" && n.notesUrl === "https://github.com/parthalon025/mordecai/releases/tag/v1.10.0", `a newer release, with its release notes on GitHub (${JSON.stringify(n)})`);
ok(releaseNotesUrl("2.0.0") === `https://github.com/${UPDATE_REPO}/releases/tag/v2.0.0` && UPDATE_REPO === "parthalon025/mordecai", "release notes come from the one repository updates come from");
ok(LATEST_RELEASE_URL === "https://api.github.com/repos/parthalon025/mordecai/releases/latest", "the check reads GitHub's newest release of it");
ok(newerRelease("1.10.0", "1.10.0", "") === null, "the same version as the app: nothing to tell");
ok(newerRelease("1.9.0", "1.10.0", "") === null, "an older release: nothing to tell");
ok(newerRelease("1.10.0", "1.9.9", "")?.version === "1.10.0" && newerRelease("2.0.0", "1.99.99", "")?.version === "2.0.0" && newerRelease("1.9.10", "1.10.0", "") === null, "versions compare by number, not as text");
ok(newerRelease("1.10.1", "1.10.0", "")?.version === "1.10.1" && newerRelease("1.11.0", "1.10.5", "")?.version === "1.11.0", "a newer patch or minor counts");
ok(newerRelease(APP_VERSION, APP_VERSION, "") === null, `this app's own version (${APP_VERSION}) shows nothing`);
for (const latest of [null, "", "v1.11.0", "installer", "1.11", "junk"]) ok(newerRelease(latest, "1.10.0", "") === null, `nothing known (${JSON.stringify(latest)}): nothing to tell`);

/* ---------- Dismissed per version ---------- */
ok(newerRelease("1.11.0", "1.10.0", "1.11.0") === null, "dismissed for this version: hidden");
ok(newerRelease("1.12.0", "1.10.0", "1.11.0")?.version === "1.12.0", "dismissed for an earlier version: the next version shows again");
ok(newerRelease("1.11.0", "1.10.0", "1.12.0") === null, "dismissed for a later version: hidden");
ok(newerRelease("1.11.0", "1.10.0", "junk")?.version === "1.11.0", "an unreadable dismissal hides nothing");
{
  const s = memoryStorage();
  ok(dismissedVersion(s) === "", "nothing dismissed yet");
  dismissVersion(s, "1.11.0");
  ok(dismissedVersion(s) === "1.11.0", "a dismissal is remembered in this browser");
  ok(dismissedVersion(memoryStorage({ "mordecai.updateDismissed": "<b>1.11.0</b>" })) === "", "a stored dismissal that isn't a version is ignored");
  ok(dismissedVersion(null) === "" && dismissedVersion(refusingStorage) === "", "storage off: nothing dismissed");
  let threw = false;
  try { dismissVersion(null, "1.11.0"); dismissVersion(refusingStorage, "1.11.0"); } catch { threw = true; }
  ok(!threw, "dismissing with storage off doesn't throw");
}

/* ---------- One check a day per browser ---------- */
{
  const gh = fakeGitHub({ tag: "v9.9.9" });
  const s = memoryStorage();
  ok((await latestVersion(ports(gh, s))) === "9.9.9", "the first check reads the newest release");
  const req = gh.seen[0];
  ok(gh.seen.length === 1 && req?.url === LATEST_RELEASE_URL, "one request, to GitHub's newest release");
  ok(req?.init.credentials === "omit" && req.init.referrerPolicy === "no-referrer", "no cookies, and GitHub isn't told which app asked");
  ok((req?.init.headers as Record<string, string> | undefined)?.Accept === "application/vnd.github+json" && req?.init.signal instanceof AbortSignal, "asks for GitHub's JSON, with a time limit");
  for (const later of [1, HOUR, 5 * HOUR, CHECK_EVERY_MS - 1]) ok((await latestVersion(ports(gh, s, T0 + later))) === "9.9.9", `${later} ms later: the browser's last check answers`);
  ok(gh.seen.length === 1, "no more requests that day");
  gh.answer = { tag: "v10.0.0" };
  ok((await latestVersion(ports(gh, s, T0 + CHECK_EVERY_MS))) === "10.0.0" && gh.seen.length === 2, "a day later: asks again and takes the newer release");
  ok((await latestVersion(ports(gh, s, T0 - HOUR))) === "10.0.0" && gh.seen.length === 3, "a clock set back before the last check: asks again rather than waiting");
}
for (const stored of ["{", "null", "[]", '{"at":"yesterday","version":"9.9.9"}', '{"version":"9.9.9"}']) {
  const gh = fakeGitHub({ tag: "v9.9.9" });
  ok((await latestVersion(ports(gh, memoryStorage({ "mordecai.latestRelease": stored })))) === "9.9.9" && gh.seen.length === 1, `an unreadable last check (${stored}) is checked again`);
}
{
  const gh = fakeGitHub({ tag: "v9.9.9" });
  const s = memoryStorage({ "mordecai.latestRelease": JSON.stringify({ at: T0 - HOUR, version: "<script>" }) });
  ok((await latestVersion(ports(gh, s))) === null && gh.seen.length === 0, "a stored version that isn't one is never shown");
}

/* ---------- Fails silently ---------- */
const silent: [string, Answer][] = [
  ["the content security policy refuses it (connect-src 'self')", { reject: new TypeError("Failed to fetch") }],
  ["offline", { reject: new TypeError("NetworkError when attempting to fetch resource.") }],
  ["a rejection that isn't an Error", { reject: "nope" }],
  ["fetch throws before it starts", { throwNow: true }],
  ["rate-limited (403)", { status: 403 }],
  ["rate-limited (429)", { status: 429 }],
  ["no releases yet (404)", { status: 404 }],
  ["GitHub is down (502)", { status: 502 }],
  ["a body that isn't JSON", { body: () => Promise.reject(new SyntaxError("Unexpected token <")) }],
  ["a body that isn't an object", { body: () => Promise.resolve("v9.9.9") }],
  ["an empty body", { body: () => Promise.resolve(null) }],
  ["no tag", { body: () => Promise.resolve({ name: "Mordecai 9.9.9" }) }],
  ["the newest release isn't a version (installer)", { tag: "installer" }],
  ["no answer in time", { hang: true }],
];
for (const [what, answer] of silent) {
  const gh = fakeGitHub(answer);
  const s = memoryStorage();
  let threw = false, got: string | null = "unset";
  try { got = await latestVersion(ports(gh, s)); } catch { threw = true; }
  ok(!threw && got === null, `${what}: nothing known, nothing thrown (got ${JSON.stringify(got)})`);
  for (let load = 1; load <= 5; load++) await latestVersion(ports(gh, s, T0 + load * HOUR));
  ok(gh.seen.length === 1, `${what}: the failed check still counts, so five more loads that day ask nothing (${gh.seen.length} requests)`);
  await latestVersion(ports(gh, s, T0 + CHECK_EVERY_MS));
  ok(gh.seen.length === 2, `${what}: asks again the next day`);
}
{
  // A version found earlier stays known through a failed check.
  const gh = fakeGitHub({ tag: "v9.9.9" });
  const s = memoryStorage();
  await latestVersion(ports(gh, s));
  gh.answer = { reject: new TypeError("Failed to fetch") };
  ok((await latestVersion(ports(gh, s, T0 + CHECK_EVERY_MS))) === "9.9.9", "a failed check keeps the version an earlier one found");
  gh.answer = { tag: "installer" };
  ok((await latestVersion(ports(gh, s, T0 + 2 * CHECK_EVERY_MS))) === "9.9.9", "and so does a newest release that names no version");
}
{
  const gh = fakeGitHub({ tag: "v9.9.9" });
  ok((await latestVersion(ports(gh, null))) === "9.9.9" && (await latestVersion(ports(gh, null))) === "9.9.9" && gh.seen.length === 2, "storage off: each load asks (the app's query cache keeps it to once a load)");
  const gh2 = fakeGitHub({ tag: "v9.9.9" });
  ok((await latestVersion(ports(gh2, refusingStorage))) === "9.9.9", "storage that refuses reads and writes: still answers");
}

// Let any stray rejection surface before counting.
await new Promise((r) => setTimeout(r, 30));
ok(unhandled === 0, `no promise left rejected (${unhandled})`);
ok(logged.length === 0, `nothing logged, so the console capture sees nothing (${logged.slice(0, 3).join(" | ")})`);
for (const level of LEVELS) console[level] = realConsole[level];

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
