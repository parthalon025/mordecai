// e2e harness for Mordecai (Team Strengths Explorer): host page, mocked connectors, browser helpers.
// Drives the running dev preview in headless Chromium inside a host page that
// plays the connector bridge with a STATEFUL in-memory OneDrive, Outlook and
// Copilot Studio, so full flows (read -> edit -> save -> re-read -> export ->
// email -> agent) run end to end without touching real tenant data.
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { defaultOut } from "../tools/default-out.mjs";
import { loadSkins } from "../wording/skin-registry.mjs";
import { countCall, countJourney, newCounts } from "./connector-counts.mjs";
const HERE = path.dirname(fileURLToPath(import.meta.url));
/** The one test clock: every browser context starts at this instant (America/Chicago) and time runs on from it.
 *  Fixtures and checks derive dates from it. E2E_NOW (any Date-parsable string) moves it. */
export const TEST_TZ = "America/Chicago";
export const TEST_NOW = new Date(process.env.E2E_NOW || "2026-10-15T15:00:00-05:00");
if (Number.isNaN(TEST_NOW.getTime())) throw new Error(`E2E_NOW is not a date: ${process.env.E2E_NOW}`);
/** yyyy-MM-dd for TEST_NOW + n days, as the app sees it in TEST_TZ. */
export function testDay(n = 0) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TEST_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(TEST_NOW).map((x) => [x.type, x.value]));
  const d = new Date(Date.UTC(+p.year, +p.month - 1, +p.day + n));
  return d.toISOString().slice(0, 10);
}
// Playwright helpers ship with the App Builder skill, whose folder moves between sessions:
// CAPTURE_MJS wins, else search /opt/workspace-config/.github for app-generation/references/visual-qa/capture.mjs.
// Without it (a plain clone, Windows) the harness starts the dev server and finds Playwright itself, below.
const findCapture = () => {
  if (process.env.CAPTURE_MJS) return process.env.CAPTURE_MJS;
  const root = "/opt/workspace-config/.github", tail = "app-generation/references/visual-qa/capture.mjs";
  const q = [root];
  for (let depth = 0; q.length && depth < 4; depth++) for (const d of q.splice(0)) {
    if (fs.existsSync(path.join(d, tail))) return pathToFileURL(path.join(d, tail)).href;
    try { for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) q.push(path.join(d, e.name)); } catch { /* unreadable */ }
  }
  return null;
};
const capturePath = findCapture();
// A CAPTURE_MJS given as a plain path (not a file: URL) must still import on Windows.
const capture = capturePath ? await import(/^[a-z]:[\\/]/i.test(capturePath) || capturePath.startsWith("/") ? pathToFileURL(capturePath).href : capturePath) : null;
/** The registered Skins, and the one the app starts on (src/lib/skins/index.ts): a run on any other is seeded in the settings file. */
export const { SKINS, START_SKIN } = await loadSkins();

const APP = path.resolve(HERE, "../..");
/**
 * An organization's own Gestalt, as gestalt.config.json names it. A copy ships with none (the file is empty), so the app starts
 * as a default install, without the chat; open(query, { gestalt: true }) answers the app's read of that file with this.
 */
export const GESTALT_TEST = { schema: "Default_Gestalt_4f2a9c", environmentId: "", copilotUrl: "https://m365.cloud.microsoft/chat/?titleId=T_e2e-gestalt" };
// The releases, read from src/lib/versions.ts the way the installers read it (the first version: "x.y.z" is the
// current one), so a new release needs no edit in the e2e. RELEASE_VERSIONS is every release, newest first;
// NEWEST_FIRST_TO is the page the newest release's first card leads to.
const VERSIONS_TS = fs.readFileSync(path.join(APP, "src/lib/versions.ts"), "utf8");
export const RELEASE_VERSIONS = [...VERSIONS_TS.matchAll(/^\s*version: "(\d+\.\d+\.\d+)",/gm)].map((m) => m[1]);
export const APP_VERSION = /version: "(\d+\.\d+\.\d+)"/.exec(VERSIONS_TS)?.[1];
if (!APP_VERSION || RELEASE_VERSIONS[0] !== APP_VERSION) throw new Error("src/lib/versions.ts: the first release is not the first version: entry");
// The newest release's own block, so a missing target is never read from an older release.
const NEWEST_START = VERSIONS_TS.indexOf(`version: "${APP_VERSION}"`);
const NEXT_START = VERSIONS_TS.indexOf('version: "', NEWEST_START + 1);
const NEWEST_BLOCK = VERSIONS_TS.slice(NEWEST_START, NEXT_START === -1 ? undefined : NEXT_START);
export const NEWEST_FIRST_TO = /^"(\/[^"]*)"$/.exec(/^\s*to: (.+?),\s*$/m.exec(NEWEST_BLOCK)?.[1] ?? "")?.[1];
if (NEWEST_FIRST_TO === undefined) throw new Error("src/lib/versions.ts: the newest release's first item needs a literal to: \"/path\" (the e2e follows its card)");
/** Each release's name as written, for the ones written without {term} placeholders (the others are filled in by the Skin in use). */
export const RELEASE_NAMES = Object.fromEntries(
  [...VERSIONS_TS.matchAll(/^\s*version: "(\d+\.\d+\.\d+)",\s*\n\s*date: "[^"]*",\s*\n\s*name: "((?:[^"\\]|\\.)*)",/gm)]
    .map((m) => [m[1], JSON.parse(`"${m[2]}"`)])
    .filter(([, name]) => !name.includes("{")),
);
/** Negative when a is older than b (MAJOR.MINOR.PATCH). */
export const compareVersions = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
// Output lives OUTSIDE the app folder: any write inside it makes the dev server reload mid-test.
const OUT = process.env.E2E_OUT || defaultOut("e2e");
fs.mkdirSync(OUT, { recursive: true });
let appUrl;

/** Playwright: the App Builder skill's copy, else one installed in this app, else the global npm one. */
function resolvePlaywright() {
  if (capture) return capture.resolvePlaywright();
  const tries = [APP];
  try { tries.push(path.join(execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", ["root", "-g"], { encoding: "utf8", shell: process.platform === "win32" }).trim(), "/")); } catch { /* no npm */ }
  for (const dir of tries) {
    for (const name of ["playwright", "playwright-core"]) {
      try { return createRequire(path.join(dir, "x.js"))(name); } catch { /* try the next */ }
    }
  }
  throw new Error("Playwright not found: install it (npm i -g playwright) or set CAPTURE_MJS");
}

/**
 * Chromium: E2E_CHROME wins, then the App Builder image's copy, else Playwright's own download
 * (npx playwright install chromium), which is where Windows and macOS runs find it.
 */
function chromePath() {
  if (process.env.E2E_CHROME) return process.env.E2E_CHROME;
  const baked = `${process.env.AETHER_DOCGEN_BROWSERS_PATH || "/opt/docgen-browsers"}/chromium-1208/chrome-linux64/chrome`;
  return fs.existsSync(baked) ? baked : undefined;
}

/** The app under the path the App Builder preview serves it at (/v1/dev/): the skill's server, E2E_URL, or a Vite we start. */
async function startApp() {
  if (capture) return { url: capture.findDevServer(APP), stop: async () => {} };
  if (process.env.E2E_URL) return { url: new URL(process.env.E2E_URL), stop: async () => {} };
  const port = await new Promise((ok) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
  const vite = spawn(process.execPath, [path.join(APP, "node_modules/vite/bin/vite.js"), "--port", String(port), "--host", "127.0.0.1", "--strictPort", "--base", "/v1/dev/"], { cwd: APP, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  vite.stdout.on("data", (d) => { log += d; });
  vite.stderr.on("data", (d) => { log += d; });
  const url = new URL(`http://127.0.0.1:${port}/v1/dev/`);
  for (let i = 0; i < 120; i++) {
    if (vite.exitCode !== null) throw new Error(`dev server exited: ${log.slice(-400)}`);
    try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
    if (i === 119) { vite.kill(); throw new Error(`dev server did not start: ${log.slice(-400)}`); }
  }
  process.on("exit", () => vite.kill());
  return { url, stop: async () => { vite.kill(); } };
}

/* ---------------- Fictional test roster ---------------- */
const DOMAINS = {
  "Strategic Thinking": "Analytical Context Futuristic Ideation Input Intellection Learner Strategic".split(" "),
  Executing: "Achiever Arranger Belief Consistency Deliberative Discipline Focus Responsibility Restorative".split(" "),
  "Relationship Building": "Adaptability Connectedness Developer Empathy Harmony Includer Individualization Positivity Relator".split(" "),
  Influencing: "Activator Command Communication Competition Maximizer Self-Assurance Significance Woo".split(" "),
};
const TD = Object.fromEntries(Object.entries(DOMAINS).flatMap(([d, ts]) => ts.map((t) => [t, d])));
const ALL = Object.keys(TD);
function person(name, top, dom, seed) {
  const rest = ALL.filter((t) => !top.includes(t)).sort((a, b) => ((a.charCodeAt(1) * seed) % 17) - ((b.charCodeAt(1) * seed) % 17) || a.localeCompare(b));
  return { name, themes: [...top, ...rest].map((t, i) => ({ rank: i + 1, theme: t, domain: TD[t] })), dominantDomains: dom };
}
export const ROSTER = {
  people: [
    person("Avery Brooks", ["Achiever", "Focus", "Discipline", "Responsibility", "Learner", "Arranger", "Relator", "Analytical", "Belief", "Developer"], ["Executing"], 3),
    person("Priya Shah", ["Woo", "Communication", "Activator", "Relator", "Analytical", "Positivity", "Includer", "Strategic", "Command", "Focus"], ["Influencing"], 5),
    person("Marcus Lee", ["Empathy", "Developer", "Harmony", "Includer", "Input", "Adaptability", "Connectedness", "Learner", "Consistency", "Woo"], ["Relationship Building"], 7),
    person("Elena Ruiz", ["Strategic", "Ideation", "Futuristic", "Command", "Arranger", "Input", "Intellection", "Maximizer", "Learner", "Achiever"], ["Strategic Thinking"], 11),
  ],
  pairingHistory: [{ names: ["Avery Brooks", "Elena Ruiz"], date: testDay(-1) }],
};
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
// ?namesakes=1: a second person shares a display name with Priya Shah (a Crawler) and with Jordan Park (a person with no profile yet). Each of
// the four has a different photo, answered for their own Entra ID; Sam Okafor stays photoless. Nothing changes without the switch.
export const NAMESAKE_PHOTOS = {
  "u-priya": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGM4IScHAAK2AQU0pnWqAAAAAElFTkSuQmCC",
  "u-priya2": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGOQOyEHAAIMAQUtuDZBAAAAAElFTkSuQmCC",
  "u-jordan": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGOQkzsBAAFiAQURG6MhAAAAAElFTkSuQmCC",
  "u-jordan2": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGM4cUIOAAQKAa9ALaa4AAAAAElFTkSuQmCC",
};
const NAMESAKE_PEOPLE = [["u-priya2", "Priya Shah", "Priya", "Sales Lead", "Sales", "priya.shah.sales@contoso.com"], ["u-jordan2", "Jordan Park", "Jordan", "Recruiter", "People", "jordan.park.people@contoso.com"]];
const DIR = [
  ["u-avery", "Avery Brooks", "Avery", "Program Manager", "Operations"],
  ["u-priya", "Priya Shah", "Priya", "Customer Success Lead", "Customer Success"],
  ["u-marcus", "Marcus Lee", "Marcus", "Support Engineer", "Customer Success"],
  ["u-elena", "Elena Ruiz", "Elena", "Solutions Architect", "Customer Success"],
  ["u-elena2", "Elena Ruiz-Ortega", "Elena", "Finance Analyst", "Finance"],
  ["u-jordan", "Jordan Park", "Jordan", "Account Manager", "Customer Success"],
  ["u-sam", "Sam Okafor", "Sam", "Data Analyst", "Customer Success"],
  ["u-taylor", "Taylor Reed", "Taylor", "Partner Manager", "Customer Success"],
  ["u-riley", "Riley Chen", "Riley", "Team Lead", "Customer Success"],
  ["u-kai", "Kai Long", "Kai", "Engineer", "Customer Success"],
].map(([id, displayName, givenName, jobTitle, department]) => ({ id, displayName, givenName, jobTitle, department, mail: displayName.toLowerCase().replace(/[^a-z]+/g, ".") + "@contoso.com" }));
const TEAM_IDS = ["u-avery", "u-priya", "u-marcus", "u-elena", "u-jordan", "u-sam"];
// Every shape of report: 1–34 themes, domain ties, unicode names, all consent states.
function shaped(name, themes, consent) {
  const ts = themes.map((t, i) => ({ rank: i + 1, theme: t, domain: TD[t] }));
  const top = ts.slice(0, 5); const counts = {}; for (const t of top) counts[t.domain] = (counts[t.domain] || 0) + 1;
  const max = Math.max(...Object.values(counts)); const dom = Object.keys(counts).filter((d) => counts[d] === max);
  return { name, themes: ts, dominantDomains: dom, ...(consent === undefined ? {} : { sharedWithConsent: consent }) };
}
/* ---------------- Locked Raid tree (the owner's example) for ?bossTree=1 ---------------- */
const RAID_EX = JSON.parse(fs.readFileSync(path.join(APP, "docs/specs/examples/example-raid-escalation-x1.0.json"), "utf8"));
const RAID_TREE = {
  version: 1, locked: true,
  room: { title: RAID_EX.room.title, category: "customer-escalation", role: "general", pressures: RAID_EX.room.pressures, happening: RAID_EX.room.scenario, involved: RAID_EX.room.involved, stakes: RAID_EX.room.stakes, success: RAID_EX.room.success, constraints: RAID_EX.room.constraints },
  approaches: RAID_EX.approaches, reactions: RAID_EX.reactions, counteractions: RAID_EX.counteractions, merge: RAID_EX.merge, injects: RAID_EX.contingencyInjects,
};
/** The payload of a Gestalt room-draft box that passes the room editor's checks (60-120 words ending on a "would" question, four even approaches, no names). */
const ROOM_DRAFT_PAYLOAD = (title) => ({
  title,
  category: "customer-escalation",
  pressures: ["time", "ambiguity"],
  happening:
    "A customer's rollout stalls on a Friday afternoon. The contractor who owned the final handoff has left the company, and nobody wrote down which steps remain. The customer's operations lead has a launch on Monday and sends a short message asking for a status. Two colleagues each believe the other is handling it, and the shared folder holds three conflicting checklists. You have two hours before the lead calls again, and your own manager is away until tomorrow. What would you do first?",
  involved: "The operations lead, two colleagues and you",
  stakes: "A launch on Monday and the customer's trust",
  success: "The lead hears one clear plan before the call",
  constraints: "Two hours and no manager",
  approaches: [
    { text: "Message the lead now with what is known and a time for the next update.", domain: "Relationship Building" },
    { text: "Sort the three checklists into one list before saying anything to the lead.", domain: "Executing" },
    { text: "Call both colleagues together and settle who owns the handoff today.", domain: "Influencing" },
    { text: "Ask the lead what Monday needs at the very least and plan around that.", domain: "Strategic Thinking" },
  ],
});
const DIVERSE = {
  people: [
    shaped("Zoë Nguyễn", ["Empathy"], "2026-02-01"),
    shaped("José García", ["Command", "Analytical"], true),
    shaped("Anna van der Berg", ["Restorative", "Harmony", "Ideation"], undefined),
    shaped("李 华", ["Woo", "Focus", "Input", "Relator"], "2026-03-04"),
    shaped("Ama Mensah", ["Achiever", "Discipline", "Strategic", "Learner", "Woo"], "2026-01-09"),
    shaped("Siobhan O'Brien", ["Maximizer", "Significance", "Empathy", "Harmony", "Analytical", "Input", "Belief"], "2026-05-05"),
    shaped("Priyanka Rao-Smith", ["Includer", "Developer", "Positivity", "Connectedness", "Adaptability", "Individualization", "Relator", "Empathy", "Harmony", "Woo"], "2026-06-06"),
    shaped("Ola", ["Context", "Futuristic", "Strategic", "Intellection", "Activator", "Communication", "Competition", "Self-Assurance", "Arranger", "Belief", "Consistency", "Deliberative", "Responsibility", "Focus", "Learner", "Input", "Ideation"], "2026-07-07"),
    shaped("Mary-Jane Watson Parker", ALL.slice().reverse(), "2026-08-08"),
    // Full ranking with the analysis themes at the bottom and Woo last (opposite of Mary-Jane's #1).
    shaped("Kenji Watanabe", [...ALL.filter((t) => !["Analytical", "Input", "Intellection", "Deliberative", "Learner", "Woo"].includes(t)), "Analytical", "Input", "Intellection", "Deliberative", "Learner", "Woo"], "2026-08-09"),
  ],
  pairingHistory: [
    { names: ["Zoë Nguyễn", "Ola"], date: "2026-10-20", status: "active" },
    { names: ["José García", "Ama Mensah"], date: "2026-01-02", status: "active", checkIn: "2026-10-01" },
    { names: ["Anna van der Berg", "李 华"], date: "2026-03-03", status: "ended", endedOn: "2026-06-01" },
  ],
};
const TAYLOR = person("Taylor Reed", ["Maximizer", "Significance", "Self-Assurance", "Competition", "Futuristic"], ["Influencing"], 13);
/* ---------------- Company files on the mocked SharePoint connector ---------------- */
// Microsoft's company file at Microsoft's location (MICROSOFT_LOCATION in src/lib/company-store.ts), and
// an invented company's location used by the setup screen's journey.
export const COMPANY_LOCATIONS = {
  microsoft: { site: "https://microsoft.sharepoint.com/sites/mordecai", path: "/Shared Documents/microsoft.company.json" },
  contoso: { site: "https://contoso.sharepoint.com/sites/leadership", path: "/Shared Documents/Mordecai/company.json" },
};
const MICROSOFT_COMPANY_FILE = fs.readFileSync(path.join(APP, "docs/specs/companies/microsoft.company.json"), "utf8");
// The test-only company files, for ?company=<name>.
const COMPANY_FIXTURES = Object.fromEntries(
  ["test-company", "sixteen-principles"].map((n) => [n, fs.readFileSync(path.join(APP, "tests/fixtures/company", `${n}.company.json`), "utf8")]),
);

/* ---------------- Host page with a stateful bridge ---------------- */
function hostPage(variant) {
  const embed = (v) => JSON.stringify(v).replaceAll("<", "\\u003c");
  return `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0}iframe{display:block;border:0;width:100%;height:100vh}</style>
<iframe id="app" title="app"></iframe>
<script>
const ROSTER_PATH = "/Team Strengths Tracker/roster.json";
const params = new URLSearchParams(location.search);
const VARIANT = ${embed(variant)};
const enc = (s) => btoa(unescape(encodeURIComponent(s)));
const DAY = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const AT = (n, h) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(h, 0, 0, 0); return d.toISOString(); };
const files = new Map();
let nextId = 1;
function put(path, content) { let f = files.get(path); if (!f) { f = { id: "file-" + (nextId++), path }; files.set(path, f); } f.content = content; return f; }
const base = ${embed(ROSTER)}; const TAYLOR = ${embed(TAYLOR)};
const roster = params.get("empty") ? { people: [], pairingHistory: [] }
  : params.get("gestaltFormat") ? { schemaVersion: 1, people: base.people.map((p) => ({ name: p.name, themes: p.themes.map(({ theme, domain }) => ({ theme, domain })), dominantDomain: p.dominantDomains[0] })), pairingHistory: base.pairingHistory, lastUpdatedUtc: "2026-10-22T03:05:27Z" }
  : params.get("diverse") ? ${embed(DIVERSE)}
  : params.get("consent") ? { ...base, people: base.people.map((p) => ({ ...p, sharedWithConsent: p.name === "Priya Shah" ? true : p.name === "Marcus Lee" ? undefined : "2026-09-15" })) }
  : base;
if (params.get("diverse")) put("/Team Strengths Tracker/development-plans.json", JSON.stringify({ version: 1, plans: [
  { person: "Zoë Nguyễn", goal: "Run the onboarding buddy program", leadTheme: "Empathy", approach: "", partner: "Ola", email: "", keyResult: "", checkIn: "2026-09-01", status: "in-progress", updatedAt: "2026-09-01T00:00:00Z" },
  { person: "José García", goal: "Own the incident review", leadTheme: "Command", approach: "", partner: "", email: "", keyResult: "KR1: MTTR under 2h", checkIn: "2099-01-01", status: "not-started", updatedAt: "2026-09-01T00:00:00Z" },
  { person: "Ama Mensah", goal: "Ship the dashboard", leadTheme: "Achiever", approach: "", partner: "", email: "", keyResult: "", checkIn: "", status: "done", updatedAt: "2026-09-01T00:00:00Z" },
] }));
if (params.get("diverse")) {
  put("/Team Strengths Tracker/report-insights.json", JSON.stringify({ version: 1, people: { "ola": { name: "Ola", source: "Ola-ALL_34.pdf", importedOn: "2026-10-01", themes: { Context: { thrive: "", unique: "You look back to understand the present.", succeed: "Your sense of history helps the team avoid repeat mistakes. More.", actions: ["Share the backstory before big decisions. More."], blindSpots: ["You may hold onto how things were done. More."] } } } } }));
  put("/Team Strengths Tracker/manager-notes.json", JSON.stringify({ version: 1, people: { "josé garcía": { notes: [{ id: "n1", date: "2026-10-01", talked: "Incident follow-ups", quest: "", followUps: [{ id: "f1", text: "Share the incident timeline", done: false }] }], recognitions: [], readiness: { level: "struggling", date: "2026-10-01" } } } }));
}
if (params.get("notes")) put("/Team Strengths Tracker/manager-notes.json", JSON.stringify({ version: 1, people: { "avery brooks": { notes: [{ id: "n1", date: "2026-09-01", talked: "Quarterly priorities. SECRET-NOTE-TEXT", quest: "Draft shared", followUps: [{ id: "f1", text: "Send the Q3 roadmap", done: false }, { id: "f2", text: "Book the offsite", done: true }] }], recognitions: [{ id: "r1", date: "2026-08-01", how: "Thanked in all-hands" }] } } }));
if (!params.get("noRoster")) put(ROSTER_PATH, JSON.stringify(roster, null, 2));
// An empty loot file: the Loot box card is there, with no boxes in it (what a copy shows before any suggestion exists).
if (params.get("lootEmpty")) put("/Team Strengths Tracker/gestalt-loot.json", JSON.stringify({ schemaVersion: 1, boxes: [] }));
if (params.get("loot")) put("/Team Strengths Tracker/gestalt-loot.json", JSON.stringify({ schemaVersion: 1, boxes: [
  { id: "g-1", created: "2026-10-20", about: ["Priya Shah"], kind: "duel", title: "Ask who they'd like to win over next", text: "Their Woo and Communication light up when there's someone new to bring in. Ask which partner they'd most like to win over this quarter.", themes: ["Woo", "Communication"], principle: "energy" },
  { id: "g-2", created: "2026-10-21", about: ["Priya Shah"], kind: "quest", title: "Run the partner kickoff", text: "Lead the next partner kickoff end to end, using Woo to open doors.", themes: ["Woo", "Activator"], principle: "success" },
  { id: "g-3", created: "2026-10-22", about: ["priya shah", "Marcus Lee"], kind: "alliance", title: "Priya and Marcus on onboarding", text: "Priya opens doors; Marcus makes people feel at home. Pair them on onboarding new partners.", themes: ["Woo", "Empathy"] },
  { id: "g-4", created: "2026-10-23", about: [], kind: "insight", title: "**Bold** party insight", text: "The party leans on <script>alert(1)<\\/script> relationships; plan one battle (meeting) a month on [hard calls](javascript:alert(1)).", themes: ["Relator"] },
  { id: "g-5", created: "2026-10-23", about: ["Marcus Lee"], kind: "recognition", title: "Thank Marcus in front of the party", text: "Name the newcomer he helped settle in.", themes: ["Developer"] },
  { id: "g-6", created: "2026-10-23", about: ["Ghost Person"], kind: "insight", title: "Left the party", text: "Should never show." },
  // A valid box for a room (the Boss Rooms kinds): the Party's card must not count it as left out.
  { id: "g-7", created: "2026-10-24", kind: "room-review", room: "r1", title: "Review of the outage room", payload: { rules: [{ rule: "No right answer", pass: true, note: "Reads as a judgment call." }] } },
  // Two valid drafts of a room (A and B), for the Boss Rooms library's claim-on-save journey: neither names a Crawler, both pass the room editor's checks.
  { id: "g-8", created: "2026-10-25", kind: "room-draft", room: "", title: "Late handoff draft", payload: ${embed(ROOM_DRAFT_PAYLOAD("Late handoff draft"))} },
  { id: "g-9", created: "2026-10-26", kind: "room-draft", room: "", title: "Silent vendor draft", payload: ${embed(ROOM_DRAFT_PAYLOAD("Silent vendor draft"))} },
  // A review of the room that ?bossRaid=1 puts in the library, for the journey where a refused room write leaves its box listed.
  { id: "g-10", created: "2026-10-27", kind: "room-review", room: "room-raid-e2e", title: "Review of the raid room", payload: { rules: [{ rule: "No right answer", pass: true, note: "Reads as a judgment call." }] } },
  "junk",
] }));
const BOSS_SOURCE = { kind: "forms", formId: "FORMID_abcdefghijklmnopqrstuvwxyz0123", link: "https://forms.office.com/Pages/ResponsePage.aspx?id=FORMID_abcdefghijklmnopqrstuvwxyz0123", title: "Boss Rooms votes", map: { first: "r1", second: "r2", third: "r3", why: "r4", want: "r5", most: "r6", least: "r7" }, calibratedRef: 1, sequential: "yes" };
if (params.get("bossRaid")) {
  const ap = [["A", "Pull both engineering groups into one call, name an owner and set update times.", "Executing"], ["B", "Brief your executive sponsor first so the CIO hears one clear message from us.", "Influencing"], ["C", "Call the project lead now, listen, and agree on how they want updates.", "Relationship Building"], ["D", "Map what failed and what the likely causes are before the customer call.", "Strategic Thinking"]].map(([id, text, domain]) => ({ id, text, domain }));
  const re = (id) => ({ id, likely: { inject: "The CIO writes: nobody has called us.", source: "Email from the CIO", presses: "Relationship Building" }, dangerous: { inject: "The CIO escalates to your CEO.", source: "A call", presses: "Relationship Building" } });
  put("/Team Strengths Tracker/boss-rooms.json", JSON.stringify({ version: 1, starter: {}, rooms: [{ key: "room-raid-e2e", source: "custom", title: "Outage Raid", category: "customer-escalation", role: "customer-success", pressures: ["time"], happening: "x", involved: "x", stakes: "x", success: "x", constraints: "x", approaches: ap, type: "raid", referenceType: "none", anonymized: true, updated: "2026-10-27", raid: { map: { A: "r1", B: "r1", C: "r2", D: "r1" }, reactions: [re("r1"), { ...re("r2"), likely: { inject: "Your sponsor asks for a one-line update.", source: "A call", presses: "Influencing" }, dangerous: { inject: "Your sponsor is now on the call.", source: "A call", presses: "Influencing" } }], counterOptions: ap, contingency: [{ id: "c1", kind: "speed-up", text: "The customer call moves up 10 minutes." }], merge: "Everyone joins the customer call together.", locked: true } }] }));
}
// ?bossTree=1 (with ?bossRaid=1): the Raid room carries the locked example tree from the start, so specs need no reseed and reload.
if (params.get("bossRaid") && params.get("bossTree")) {
  const f = JSON.parse(files.get("/Team Strengths Tracker/boss-rooms.json").content), t = ${embed(RAID_TREE)};
  f.rooms[0].approaches = t.approaches.map(({ id, text, domain }) => ({ id, text, domain }));
  // The room editor keeps the room's text in step with its tree.
  for (const k of ["happening", "involved", "stakes", "success", "constraints"]) f.rooms[0][k] = t.room[k];
  f.raidTrees = { "room-raid-e2e": [t] };
  put("/Team Strengths Tracker/boss-rooms.json", JSON.stringify(f));
}
// ?bossWhy=1: Sessions holding saved why text and reason tags (ticket 05). Refs are out of the mock form's range, so live reads find nothing.
if (params.get("bossWhy")) {
  const ap = [["A", "Call the customer now.", "Influencing"], ["B", "Write a plan with steps.", "Executing"], ["C", "Listen to the people involved.", "Relationship Building"], ["D", "Look at the data first.", "Strategic Thinking"]].map(([id, text, domain]) => ({ id, text, domain }));
  const room = { key: "room-why-e2e", source: "custom", title: "Why Room", category: "customer-escalation", role: "customer-success", pressures: ["time"], happening: "x", involved: "x", stakes: "x", success: "x", constraints: "x", approaches: ap, type: "single", referenceType: "none", anonymized: true, updated: "2026-10-27" };
  const lines = [["901", "avery.brooks@contoso.com", "WHY-QUOTE-ONE the customer needs an answer today", ["customer", "speed"], true], ["902", "priya.shah@contoso.com", "WHY-QUOTE-TWO look at the data before we risk it", ["risk", "evidence"], false], ["903", "marcus.lee@contoso.com", "WHY-QUOTE-THREE because", ["untagged"], null]];
  const ses = (id, status, saved) => ({ id, roomKey: room.key, room, group: { key: "party", name: "Party", members: [] }, date: "2026-10-28", settings: { wantToLead: false, approachRound: false, managerVotes: false, excludeManager: false },
    windows: [{ id: id + "-w1", kind: "vote1", move: "main", open: "2026-10-28T09:00:00Z", close: "2026-10-28T09:05:00Z" }], status, approachOrder: ["A", "B", "C", "D"], domainOrder: [], chosen: null, tieBreak: false, moves: [], endedEarly: false, revealedAt: "", review: { planned: "", happened: "", why: "", sustain: "", improve: "" },
    loadouts: lines.map(([ref, voter]) => ({ window: id + "-w1", voter, picks: ["Analytical", "Input", "Learner"], want: null, most: null, least: null, ref, submitted: "2026-10-28T09:01:00Z", flags: {} })),
    held: [], decisions: [], outcomes: [], cursor: 999, startRef: 900, overrides: { assign: {}, ignore: [] }, currentMove: "main", stepAt: "", stepSeconds: 0, source: "forms", totalsKey: id,
    ...(saved ? { whyText: Object.fromEntries(lines.map(([ref, , t]) => [ref, t])) } : {}), reasons: Object.fromEntries(lines.map(([ref, , , tags, matches]) => [ref, { tags, matches }])) });
  put("/Team Strengths Tracker/boss-sessions.json", JSON.stringify({ version: 1, sessions: [ses("why-a", "closed", true), ses("why-b", "closed", true), ses("why-rr", "roundrobin", false), ses("why-live", "discussion", true)] }));
}
// ?bossMap=1: three closed Sessions and one revealed with a panel, for the thinking map (ticket 06). Avery keeps their first read; WHY-MAP-QUOTE is saved why text.
if (params.get("bossMap")) {
  const V = ["avery.brooks", "priya.shah", "marcus.lee", "elena.ruiz", "jordan.park", "sam.okafor"].map((x) => x + "@contoso.com");
  const ap = [["A", "Call the customer now.", "Influencing"], ["B", "Write a plan with steps.", "Executing"], ["C", "Listen to the people involved.", "Relationship Building"], ["D", "Look at the data first.", "Strategic Thinking"]].map(([id, text, domain]) => ({ id, text, domain }));
  const room = (k) => ({ key: "room-map-" + k, source: "custom", title: "Map Room " + k, category: "conflict-and-alignment", role: "general", pressures: ["conflict"], happening: "x", involved: "x", stakes: "x", success: "x", constraints: "x", approaches: ap, type: "single", referenceType: "judgment", anonymized: true, updated: "2026-10-01" });
  const P = [["Restorative", "Communication", "Command"], ["Analytical", "Strategic", "Input"], ["Empathy", "Harmony", "Includer"], ["Achiever", "Focus", "Discipline"], ["Woo", "Command", "Activator"], ["Restorative", "Strategic", "Input"]];
  const fl = (o) => ({ guest: false, manager: false, panel: false, duplicate: false, late: false, changed: false, ...o });
  const ses = (id, date, status, panel) => {
    const wins = [{ id: id + "-1", kind: "vote1", move: "main", open: date + "T09:00:00Z", close: date + "T09:05:00Z" }, { id: id + "-2", kind: "vote2", move: "main", open: date + "T09:10:00Z", close: date + "T09:15:00Z" }];
    if (panel) wins.unshift({ id: id + "-p", kind: "panel", move: "main", open: date + "T08:00:00Z", close: date + "T08:30:00Z" });
    const ls = V.flatMap((v, i) => [
      { window: id + "-1", voter: v, picks: P[i === 0 ? 0 : (i + 1) % 6], want: null, most: null, least: null, ref: id + "1" + i, submitted: date + "T09:01:00Z", flags: fl(), next: i < 4 ? "Influencing" : "Executing", sure: 3 + (i % 3), seconds: i === 0 ? 20 : 60 + i * 5 },
      { window: id + "-2", voter: v, picks: P[i === 0 ? 0 : i], want: null, most: ["D", "A", "C", "B", "A", "D"][i], least: null, ref: id + "2" + i, submitted: date + "T09:11:00Z", flags: fl() },
    ]);
    if (panel) for (const [i, v] of ["peer.one@fabrikam.com", "peer.two@fabrikam.com", "peer.three@fabrikam.com"].entries()) ls.push({ window: id + "-p", voter: v, picks: P[(i + 3) % 6], want: null, most: null, least: null, ref: id + "p" + i, submitted: date + "T08:05:00Z", flags: fl({ panel: true }) });
    return { id, roomKey: room(id).key, room: room(id), group: { key: "party", name: "Party", members: [] }, date, settings: { wantToLead: false, approachRound: true, managerVotes: false, excludeManager: false },
      windows: wins, status, approachOrder: ["A", "B", "C", "D"], domainOrder: [], chosen: null, tieBreak: false, moves: [], endedEarly: false, revealedAt: date + "T09:20:00Z", review: { planned: "", happened: "", why: "", sustain: "", improve: "" },
      loadouts: ls, held: [], decisions: [], outcomes: [], cursor: 999, startRef: 900, overrides: { assign: {}, ignore: [] }, currentMove: "main", stepAt: "", stepSeconds: 0, source: "forms", totalsKey: id,
      whyText: { [id + "20"]: "WHY-MAP-QUOTE the customer needs an answer today" }, reasons: { [id + "20"]: { tags: ["customer", "speed"], matches: true }, [id + "21"]: { tags: ["evidence"], matches: true } } };
  };
  put("/Team Strengths Tracker/boss-sessions.json", JSON.stringify({ version: 1, sessions: [ses("map-a", "2026-08-12", "closed"), ses("map-b", "2026-09-14", "closed"), ses("map-c", "2026-10-16", "closed"), ses("map-ref", "2026-10-20", "closed", true)] }));
}
// The company's SharePoint library: "site|path" -> text. Microsoft's file is always there; ?companyAt=contoso
// also serves it at the invented company's location. ?spDown=1 makes every SharePoint file read fail.
// ?company=test-company (or sixteen-principles) serves that test-only file at the Manager's location instead,
// so the app runs on another Company model.
const LOC = ${embed(COMPANY_LOCATIONS)};
const FIXTURES = ${embed(COMPANY_FIXTURES)};
const spFiles = new Map([[LOC.microsoft.site + "|" + LOC.microsoft.path, FIXTURES[params.get("company")] ?? ${embed(MICROSOFT_COMPANY_FILE)}]]);
if (params.get("companyAt") === "contoso") spFiles.set(LOC.contoso.site + "|" + LOC.contoso.path, ${embed(MICROSOFT_COMPANY_FILE)});
// open(query, { sharePoint: { "site|path": text } }) seeds files before the app loads (an init script sets this).
for (const [k, v] of Object.entries(window.__e2eSharePoint || {})) spFiles.set(k, v);
const spIds = new Map(); // id -> "site|path", for the metadata, update and create calls of the Company admin's save
const spDecoded = (raw) => { try { return decodeURIComponent(decodeURIComponent(raw)); } catch { try { return decodeURIComponent(raw); } catch { return raw; } } };
const spKeyIn = (url) => [...spFiles.keys()].find((k) => { const [site, file] = k.split("|"); return url.includes(site) && url.includes(file); });
// ?seedLastGood=1: the Manager's folder already holds a last good copy of Microsoft's file.
if (params.get("seedLastGood")) put("/Team Strengths Tracker/company-file.json", ${embed(MICROSOFT_COMPANY_FILE)});
// Returning manager by default, already pointed to Microsoft's company file; ?firstRun=1 starts with no
// settings file, ?beforeCompany=1 with settings from before company files (no location).
if (!params.get("firstRun")) put("/Team Strengths Tracker/team-settings.json", JSON.stringify({ introCompleted: "2026-10-01", ...(params.get("beforeCompany") ? {} : { company: LOC.microsoft }), ...(params.get("whatsNew") ? {} : params.get("legacy") ? { seenRelease: "2026-10-deeper" } : { seenVersion: ${embed(APP_VERSION)} }), ...(params.get("reach") ? { reach: params.get("reach") } : {}), ...(params.get("skin") ? { skin: params.get("skin") } : {}), ...(params.get("deep") ? { connectDate: DAY(20), lastConnectDate: DAY(-150) } : {}), ...(params.get("boss") ? { boss: { source: BOSS_SOURCE, templateLink: "", role: "customer-success", shared: null, thresholds: {} } } : {}) }));
// open(query, { files: { path: text } }) replaces OneDrive files before the app loads (a settings file from an earlier session).
for (const [k, v] of Object.entries(window.__e2eFiles || {})) put(k, v);
if (params.get("deep")) {
  put("/Team Strengths Tracker/manager-notes.json", JSON.stringify({ version: 1, people: { "priya shah": {
    notes: [
      { id: "d1", date: DAY(-5), talked: "Roadmap review. Felt overwhelmed by the workload this sprint. Wants to mentor the new hires.", quest: "", followUps: [] },
      { id: "d2", date: DAY(-19), talked: "Roadmap planning and the hiring plan.", quest: "", followUps: [] },
    ],
    recognitions: [{ id: "r1", date: DAY(-10), how: "Unblocked Marcus on the renewal", circle: "assist" }],
    readiness: null, path: null, log: [],
  } } }));
  put("/Team Strengths Tracker/report-insights.json", JSON.stringify({ version: 1, people: { "priya shah": { name: "Priya Shah", source: "Priya-ALL_34.pdf", importedOn: DAY(-30), themes: {
    Woo: { thrive: "You thrive when you can meet new people and win them over. Seek roles with a steady stream of new contacts.", unique: "You enjoy the challenge of meeting new people.", succeed: "You build networks quickly.", actions: ["Join a cross-group community."], blindSpots: ["You may spread yourself thin."] },
  } } } }));
}
if (params.get("org") === "1") { const rr = JSON.parse(files.get(ROSTER_PATH).content); rr.people.push(TAYLOR); put(ROSTER_PATH, JSON.stringify(rr, null, 2)); }
if (params.get("guilds") === "1") put("/Team Strengths Tracker/guilds.json", JSON.stringify({ version: 1, guilds: [{ id: "g1", name: "Contoso account", members: ["Priya Shah", "Marcus Lee"], stage: "", createdOn: "2026-10-01" }], orgStages: {} }));
const DIR = ${embed(DIR)}; const TEAM_IDS = ${embed(TEAM_IDS)}; const PNG = ${embed(PNG)};
const NAMESAKE_PHOTO = params.get("namesakes") === "1" ? ${embed(NAMESAKE_PHOTOS)} : null;
if (NAMESAKE_PHOTO) for (const [id, displayName, givenName, jobTitle, department, mail] of ${embed(NAMESAKE_PEOPLE)}) DIR.push({ id, displayName, givenName, jobTitle, department, mail });
const ME = params.get("meAs") === "avery"
  ? { id: "u-avery", displayName: "Avery Brooks", givenName: "Avery", mail: "avery.brooks@contoso.com", jobTitle: "Program Manager" }
  : { id: "u-me", displayName: "Dana Whitfield", givenName: "Dana", mail: "dana.whitfield@contoso.com", jobTitle: "Engineering Manager" };
const MGR = { id: "u-mgr", displayName: "Lee Chen", givenName: "Lee", mail: "lee.chen@contoso.com" };
const NO_REPORTS = params.get("noReports") === "1";
const ORG = params.get("org") === "1";
const v1 = (u) => ({ Id: u.id, DisplayName: u.displayName, GivenName: u.givenName, Mail: u.mail, JobTitle: u.jobTitle, Department: u.department });
// version counts state changes, so the harness waits for the next one instead of polling.
const S = window.__e2e = { version: 0, calls: [], emails: [], agent: [], forwarded: [], fail: { roster: params.get("failRoster") === "1", forms: false, directory: params.get("dirDown") === "1" }, put: (p, c) => { const f = put(p, c); S.version++; return f; }, files, spFiles, taylor: ${embed(TAYLOR)} };
const json = (status, body, type) => ({ status, headers: { "content-type": type || "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) });
function fileResponse(content) {
  if (VARIANT === "envelope") return json(200, { "$content-type": "application/octet-stream", "$content": enc(content) });
  if (VARIANT === "json") return json(200, content, "application/json");
  return json(200, content, "application/octet-stream");
}
function fileIdFrom(url) { const m = /files\\/([^/?]+)/.exec(url); return m ? decodeURIComponent(m[1]) : null; }
S.forms = { responses: [{ responder: "dana.whitfield@contoso.com", submitDate: new Date(Date.now() - 86400000).toISOString(), r1: "Achiever (Executing)", r2: "Activator (Influencing)", r3: "Adaptability (Relationship Building)", r4: "setup check", r5: "1", r6: "A", r7: "B" }] };
if (params.get("formsEmpty")) S.forms.responses = [];
S.vote = (voter, picks, why, want, most) => {
  const lab = (t) => t + " (" + ({ Achiever: "Executing" }[t] || "x") + ")";
  S.version++;
  S.forms.responses.push({ responder: voter, submitDate: new Date().toISOString(), r1: picks[0] + " (Domain)", r2: picks[1] + " (Domain)", r3: picks[2] + " (Domain)", r4: why, r5: want == null ? "" : String(want), r6: most || "", r7: "" });
  return S.forms.responses.length;
};
function handle(p) {
  const op = String(p.context.operationName).replace("connectorDataOperation.", "");
  const src = p.context.connection.dataSourceName;
  const u = new URL(p.url);
  const q = Object.fromEntries(u.searchParams);
  let body = p.body;
  let parsed = body;
  if (typeof body === "string") { try { parsed = JSON.parse(body); } catch { parsed = body; } }
  S.calls.push({ src, op, method: p.method, url: p.url, q, body, headers: p.headers });
  // The run counts each journey's connector operations (connector-counts.mjs); the binding is there when the harness made the context.
  if (window.__e2eCalled) window.__e2eCalled(src, op).catch(() => {});
  if (src === "onedriveforbusiness") {
    if (op === "GetFileContentByPath") {
      if (S.fail.roster && q.path === ROSTER_PATH) return json(500, { error: { message: "simulated outage" } });
      const f = files.get(q.path); return f ? fileResponse(f.content) : json(404, { status: 404, message: "File not found" });
    }
    if (op === "GetFileMetadataByPath") {
      const f = files.get(q.path); return f ? json(200, { Id: f.id, Name: f.path.split("/").pop(), Path: f.path, IsFolder: false }) : json(404, { status: 404, message: "File not found" });
    }
    if (op === "GetFileContent") {
      const id = fileIdFrom(p.url); const f = [...files.values()].find((x) => x.id === id);
      return f ? fileResponse(f.content) : json(404, { message: "File not found" });
    }
    if (op === "CreateFile") {
      const raw = typeof body === "string" ? body : JSON.stringify(body);
      const f = put((q.folderPath || "") + "/" + q.name, raw);
      return json(200, { Id: f.id, Name: q.name, Path: f.path });
    }
    if (op === "DeleteFile") {
      const id = fileIdFrom(p.url); const f = [...files.values()].find((x) => x.id === id);
      if (f) files.delete(f.path);
      return f ? json(200, {}) : json(404, { message: "File not found" });
    }
    if (op === "UpdateFile") {
      const id = fileIdFrom(p.url); const f = [...files.values()].find((x) => x.id === id);
      if (!f) return json(404, { message: "File not found" });
      // A spec sets window.__e2e.fail.update to a path to refuse every save of that file (its reads still answer).
      if (S.fail.update && f.path === S.fail.update) return json(500, { error: { message: "simulated save failure" } });
      f.content = typeof body === "string" ? body : JSON.stringify(body);
      return json(200, { Id: f.id, Path: f.path });
    }
  }
  if (src === "sharepointonline" && op === "GetFileContentByPath") {
    if (params.get("spDown")) return json(503, { error: { message: "simulated SharePoint outage" } });
    // The site and path arrive encoded in the URL; match the file whose site and path both appear in it.
    const url = spDecoded(p.url);
    const key = spKeyIn(url);
    S.spReads = (S.spReads || []).concat(url);
    return key ? fileResponse(spFiles.get(key)) : json(404, { status: 404, message: "File not found" });
  }
  // The Company admin's save: look the file up by path, then update it by id (or create it).
  if (src === "sharepointonline" && op === "GetFileMetadataByPath") {
    if (params.get("spDown")) return json(503, { error: { message: "simulated SharePoint outage" } });
    const key = spKeyIn(spDecoded(p.url));
    if (!key) return json(404, { status: 404, message: "File not found" });
    const id = "sp-" + ([...spIds.values()].indexOf(key) + 1 || spIds.size + 1);
    spIds.set(id, key);
    return json(200, { Id: id, Name: key.split("/").pop(), Path: key.split("|")[1], IsFolder: false });
  }
  if (src === "sharepointonline" && op === "UpdateFile") {
    const id = [...spIds.keys()].find((x) => spDecoded(p.url).includes("/files/" + x));
    if (!id) return json(404, { message: "File not found" });
    spFiles.set(spIds.get(id), typeof body === "string" ? body : JSON.stringify(body));
    return json(200, { Id: id });
  }
  if (src === "sharepointonline" && op === "CreateFile") {
    const url = spDecoded(p.url), site = [LOC.microsoft.site, LOC.contoso.site].find((x) => url.includes(x));
    if (!site) return json(404, { message: "Site not found" });
    spFiles.set(site + "|" + (q.folderPath || "") + "/" + q.name, typeof body === "string" ? body : JSON.stringify(body));
    return json(200, { Id: "sp-new", Name: q.name });
  }
  if (src === "microsoftforms") {
    if (S.fail.forms) return json(500, { error: { message: "simulated forms outage" } });
    if (op === "GetFormDetailsById") return json(200, { title: "Boss Rooms votes", status: "Active", createdDate: "2026-10-01" });
    if (op === "GetFormResponseById") {
      const m = /responses?\D{0,6}(\d+)/i.exec(decodeURIComponent(p.url));
      const n = Number(q.response_id || (m && m[1]) || 0);
      const r = S.forms.responses[n - 1];
      S.formsUrl = p.url;
      return r ? json(200, r) : json(404, { error: { code: "ResponseNotFound", message: "Response not found" } });
    }
  }
  if (src === "office365users") {
    const idm = /\\/users\\/([^/?]+)/.exec(u.pathname); const uid = idm ? decodeURIComponent(idm[1]) : null;
    // ?dirDown=1, or a spec setting window.__e2e.fail.directory, makes every directory lookup but the photo fail (Entra ID unreachable).
    if (S.fail.directory && op !== "UserPhoto_V2") return json(503, { error: { message: "simulated directory outage" } });
    if (op === "MyProfile_V2") return json(200, ME);
    if (op === "SearchUserV2") { const t = String(q.searchTerm || "").toLowerCase(); return json(200, { value: DIR.filter((x) => x.displayName.toLowerCase().includes(t) || x.mail.includes(t)).map(v1) }); }
    // A Crawler linked to Entra ID is looked up by their stored Entra ID; an ID the directory doesn't know is a 404.
    if (op === "UserProfile_V2") { const x = [ME, ...DIR].find((d) => d.id === uid); return x ? json(200, x) : json(404, { error: { code: "Request_ResourceNotFound", message: "not found" } }); }
    if (op === "Manager_V2") return uid === "u-me" ? json(200, MGR) : json(404, { message: "not found" });
    if (op === "DirectReports_V2") {
      const team = DIR.filter((x) => TEAM_IDS.includes(x.id));
      if (uid === "u-me") return json(200, { value: NO_REPORTS ? [] : team });
      if (uid === "u-mgr") return json(200, { value: [...team, ME] });
      // ?org=1: Avery leads Taylor and Riley; Riley leads Kai.
      if (ORG && uid === "u-avery") return json(200, { value: DIR.filter((x) => x.id === "u-taylor" || x.id === "u-riley") });
      if (ORG && uid === "u-riley") return json(200, { value: DIR.filter((x) => x.id === "u-kai") });
      return json(200, { value: [] });
    }
    // The host sends an image as base64 with bodyEncoding "base64"; @microsoft/cmr-apps hands the app its bytes.
    const photoOf = NAMESAKE_PHOTO ?? { "u-avery": PNG, "u-priya": PNG };
    if (op === "UserPhoto_V2") return photoOf[uid] ? { status: 200, headers: { "content-type": "image/png" }, body: photoOf[uid], bodyEncoding: "base64" } : json(404, { message: "no photo" });
  }
  if (src === "office365" && op === "GetEventsCalendarViewV3") {
    if (!params.get("cal")) return json(200, { value: [] });
    const me = ME.mail;
    const ev = (start, subject, people, extra) => Object.assign({ id: "e-" + subject + start, subject, start: start.replace("Z", ""), end: start.replace("Z", ""), organizer: me, requiredAttendees: people.join(";") + ";", optionalAttendees: "", isAllDay: false, webLink: "https://outlook.office.com/calendar/item/x" }, extra || {});
    return json(200, { value: [
      ev(AT(1, 10), "Priya / Avery 1:1", [me, "priya.shah@contoso.com"]),
      ev(AT(-13, 10), "Priya / Avery 1:1", [me, "priya.shah@contoso.com"]),
      ev(AT(-27, 10), "Priya / Avery 1:1", [me, "priya.shah@contoso.com"]),
      ev(AT(-3, 11), "Marcus sync", [me, "marcus.lee@contoso.com"]),
      ev(AT(-2, 9), "Party battle", [me, "marcus.lee@contoso.com", "priya.shah@contoso.com"]),
      ev(AT(-1, 9), "Canceled: Elena 1:1", [me, "elena.ruiz@contoso.com"]),
    ] });
  }
  if (src === "office365" && op === "CalendarGetTables") return json(200, { value: [{ Name: "cal-birthdays", DisplayName: "Birthdays" }, { Name: "cal-main", DisplayName: "Calendar" }] });
  if (src === "office365" && op === "V4CalendarPostItem") {
    S.events = S.events || []; S.events.push({ table: u.pathname, item: parsed });
    return json(200, { id: "evt-" + S.events.length, webLink: "https://outlook.office.com/calendar/item/evt-" + S.events.length, subject: parsed && parsed.subject });
  }
  if (src === "office365" && op === "SendEmailV2") {
    const m = parsed && parsed.emailMessage ? parsed.emailMessage : parsed;
    if (String(m && m.To).includes("fail@")) return json(500, { error: { message: "simulated send failure" } });
    S.emails.push(m); return { status: 200, headers: {}, body: "" };
  }
  if (src === "microsoftcopilotstudio" && op === "ExecuteCopilotAsyncV2") {
    const msg = parsed && parsed.message ? String(parsed.message) : "";
    const conv = p.headers && (p.headers["x-ms-conversation-id"] || p.headers["X-Ms-Conversation-Id"]);
    S.agent.push({ message: msg, conversation: conv || null, copilot: u.pathname, body: parsed });
    // ?agentHarness=1|2|3: the connector's refusal in each form it has taken: the harness's old name, its name since October 2026, and the preview-ended answer.
    const REFUSALS = {
      1: "This action doesn't support agents built with the GitHub Copilot harness. [Learn more](https://learn.microsoft.com/en-us/power-automate/call-copilot-studio-agent)",
      2: "This action doesn't support agents built with the Microsoft Copilot harness. [Learn more](https://learn.microsoft.com/en-us/power-automate/call-copilot-studio-agent)",
      3: "Enhanced task completion preview has ended. Agents built with it can't be called from this action.",
    };
    if (REFUSALS[params.get("agentHarness")]) {
      const refusal = REFUSALS[params.get("agentHarness")];
      return json(200, { responses: [refusal], lastResponse: refusal, conversationId: "conv-h", completed: false });
    }
    if (/fail/i.test(msg)) return json(500, { error: { message: "simulated agent failure" } });
    if (/notfound/i.test(msg)) return json(404, { error: { message: "bot not found" } });
    if (/loot/i.test(msg)) {
      const LP = "/Team Strengths Tracker/gestalt-loot.json";
      const cur = files.get(LP) ? JSON.parse(files.get(LP).content) : { schemaVersion: 1, boxes: [] };
      cur.boxes.push({ id: "g-chat-1", created: "2026-10-24", about: ["Elena Ruiz"], kind: "tactic", title: "Give Elena the first draft of the strategy", text: "Her Strategic and Ideation do best on a blank page. Hand her the first draft, then review it together.", themes: ["Strategic", "Ideation"] });
      put(LP, JSON.stringify(cur));
      return json(200, { responses: ["I dropped a loot box for Elena in Mordecai."], lastResponse: "Dropped", conversationId: "conv-loot", completed: true });
    }
    if (/add taylor reed/i.test(msg)) {
      const r = JSON.parse(files.get(ROSTER_PATH).content); r.people.push(S.taylor); put(ROSTER_PATH, JSON.stringify(r));
      return json(200, { responses: ["Added **Taylor Reed**: 1. Maximizer (Influencing), 2. Significance (Influencing). Dominant domain: **Influencing**."], lastResponse: "Added", conversationId: "conv-123", completed: true });
    }
    return json(200, {
      responses: ["Here is your roster:\\n\\n- **Avery Brooks** — Executing\\n- **Priya Shah** — Influencing\\n\\nWant pairing ideas next?"],
      lastResponse: "Here is your roster", conversationId: "conv-123", completed: true,
    });
  }
  return json(404, { message: "no mock for " + src + "." + op });
}
const frame = document.getElementById("app");
window.addEventListener("message", (e) => {
  if (e.source !== frame.contentWindow) return;
  const d = e.data;
  // What src/lib/console-capture.ts forwards to the host (console.log/warn/error, uncaught errors).
  if (d && d.type === "console") { S.forwarded.push(d.level + " " + d.message); return; }
  if (d && d.type === "managed-host:sdk-port" && e.ports.length === 1) {
    const port = e.ports[0];
    port.onmessage = (rpc) => {
      const m = rpc.data; const reply = (result) => port.postMessage({ jsonrpc: "2.0", id: m.id, result });
      if (m.method === "channel/initialize") return reply({ protocolVersion: m.params && m.params.protocolVersion, capabilities: [], component: "e2e", componentVersion: "1" });
      if (m.method === "data/getAppConnections") { const out = {}; for (const n of ["onedriveforbusiness", "office365", "microsoftcopilotstudio", "office365users", "microsoftforms", "excelonlinebusiness", "sharepointonline"]) if (!(n === "microsoftcopilotstudio" && params.get("hostNoCopilot"))) out[n] = { apiId: "/providers/Microsoft.PowerApps/apis/shared_" + n, connectionId: "c-" + n, runtimeUrl: ${embed(appUrl.origin)}, tableName: n, datasetName: "default" }; return reply(out); }
      if (m.method === "http/send") return setTimeout(() => { const r = handle(m.params); S.version++; reply(r); }, 120);
      if (m.id !== undefined) reply({});
    };
    port.start();
  }
});
// ?clipAllow=1: the host hands the clipboard to the app frame (allow=...), as a host that delegates it would. Without it the frame is not
// delegated, which is what the Cowork preview and the local host page are.
if (params.get("clipAllow")) frame.setAttribute("allow", "clipboard-read; clipboard-write");
frame.src = ${embed(appUrl.href)} + (params.get("route") || "");
</script>`;
}


/* ---------------- Shared helpers (no per-run state) ---------------- */
export { HERE, APP, OUT };
/** One budget for page-load waits (party ready, a page's h1). Checks keep their own timeouts. */
export const LOAD_MS = Number(process.env.E2E_LOAD_MS || 45000);
/** In a counting run, a journey's connector calls are counted once the app has been settled and quiet for QUIET_MS, or DRAIN_MS after a step ends, whichever is first. */
const QUIET_MS = 400, DRAIN_MS = 8000;
export const DISCLOSURE_IDS = ["this-week", "loot", "lead-this-week", "connect-season", "log", "lens", "notes", "recognize", "combos", "party-flex-map", "my-synergies", "my-tensions", "versions", "stack", "glossary", "loot-lead", "loot-grow", "loot-duel"];
/**
 * Console errors that come from simulated failures, not bugs. The last is the browser's own line when a content
 * security policy refuses the new-version check (src/lib/update-check.ts); Chrome words it either way.
 */
export const EXPECTED_ERRORS = /simulated|forms outage|status of 500|status of 404|Failed to load resource|roster read failed|agent request failed|agent call failed|share email failed|send email failed|connector error|development plans read failed|(Fetch API cannot load |Refused to connect to ')https:\/\/api\.github\.com\//;

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const PARTY_OVERVIEW = new RegExp(`^(${SKINS.map((s) => escape(s.words.party.one)).join("|")}) overview$`);
/** The party overview (in any registered Skin's words), including sections that render just after first paint. */
export async function partyReady(app, opts = {}) {
  await app.getByRole("heading", { name: PARTY_OVERVIEW }).waitFor({ timeout: LOAD_MS, ...opts });
  await app.getByRole("table", { name: /CliftonStrengths rank/ }).waitFor({ timeout: 15000 }).catch(() => {});
}
/** Picks a person in a dialog's Entra ID Name box: types `text`, clicks the result whose name starts with `name`, waits for the pick. */
export async function pickInEntra(dlg, text, name) {
  await dlg.getByLabel("Name", { exact: true }).fill(text);
  await dlg.getByRole("option", { name: new RegExp("^" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).click();
  await dlg.getByTestId("entra-pick").waitFor();
}
export async function go(app, label) {
  await partyReady(app);
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: label }).click();
}
// Nav helper: tab names in order, read from each link's aria-label (icon-only tabs have no text).
export const navLabels = async (app) =>
  (await app.getByRole("navigation", { name: "Main" }).getByRole("link").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label") || ""))).map((l) => l.replace(/, new features$/, ""));
/** Snapshot of the page's mocked connectors (window.__e2e). */
export const state = (page) => page.evaluate(() => ({ version: window.__e2e.version, events: window.__e2e.events || [], calls: window.__e2e.calls, emails: window.__e2e.emails, agent: window.__e2e.agent, forwarded: window.__e2e.forwarded, files: Object.fromEntries([...window.__e2e.files.entries()].map(([k, v]) => [k, v.content])), sharePoint: Object.fromEntries(window.__e2e.spFiles) }));
/**
 * The real clipboard belongs to the whole browser, which every parallel spec shares, so steps that use it take turns.
 * fn gets { sentinel, text }: the clipboard held `sentinel` when fn started (so "still the sentinel" means nothing was copied),
 * and text() reads it back from the TOP-LEVEL page. Never read it from the app frame: the frame is the thing under test.
 * text() returns line breaks as LF only: Chromium on Windows hands back CRLF for text written by the async API.
 */
let clipboardTurn = Promise.resolve();
export function withClipboard(page, fn) {
  const turn = clipboardTurn.then(async () => {
    const sentinel = `SENTINEL-${Math.random().toString(36).slice(2)}`;
    await page.bringToFront();
    await page.evaluate((t) => navigator.clipboard.writeText(t), sentinel);
    const text = async () => (await page.evaluate(() => navigator.clipboard.readText())).replaceAll("\r\n", "\n");
    if ((await text()) !== sentinel) throw new Error("the top-level page could not use the clipboard");
    return fn({ sentinel, text });
  });
  clipboardTurn = turn.catch(() => {});
  return turn;
}

/** Waits until pred(state) holds, re-checking on each change to the mocks (window.__e2e.version), not on a timer. */
export const waitFor = async (page, pred, what, ms = 60000) => {
  const end = Date.now() + ms;
  for (;;) {
    const s = await state(page);
    if (pred(s)) return true;
    const left = end - Date.now();
    if (left <= 0) throw new Error("timed out waiting for " + what);
    await page.waitForFunction((v) => window.__e2e.version !== v, s.version, { timeout: left }).catch(() => {});
  }
};
/**
 * Waits until the app is settled: fonts loaded, the frame has painted twice (so a click's re-render and any
 * query it starts are visible), then <html data-settled="true"> (src/lib/settled.ts: no query fetching, no
 * mutation pending, no deferred section waiting, no finite animation or transition running).
 * It can't see a route change still rendering in a transition: wait for the new page's heading first.
 */
// The app's frame: its URL is the dev base, with no trailing slash on the Party page ("/v1/dev").
const APP_FRAME = /\/v1\/dev(\/|\?|$)/;
export async function settled(page, ms = LOAD_MS) {
  const frame = page.frame({ url: APP_FRAME });
  await frame.evaluate(() => Promise.all([document.fonts.ready, new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0))))]));
  await frame.waitForFunction(() => document.documentElement.getAttribute("data-settled") === "true", null, { timeout: ms });
}
export async function shot(page, name) {
  const frame = page.frame({ url: APP_FRAME });
  const h = await frame.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: page.viewportSize().width, height: Math.min(Math.max(h, 800), 4200) });
  await settled(page);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
}

/* ---------------- Browser + host page server ---------------- */
/** Starts the host-page server and one Chromium. Shared by every spec run. */
export async function startHarness() {
  const app = await startApp();
  appUrl = app.url;
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, "http://localhost");
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    res.end(hostPage(u.searchParams.get("variant") || "raw"));
  });
  // Port 0 = any free port, so back-to-back runs never clash. E2E_PORT pins one if needed.
  await new Promise((ok) => server.listen(Number(process.env.E2E_PORT || 0), "localhost", ok));
  const port = server.address().port;
  const { chromium } = resolvePlaywright();
  const browser = await chromium.launch({
    executablePath: chromePath(),
    args: ["--no-sandbox"],
  });
  return { browser, port, close: async () => { await browser.close(); server.close(); await app.stop(); } };
}

/** A step's name in a run on `skin`: a run on any but the start Skin names each step "<step> (<Skin name>)". */
const stepName = (name, skin) => (skin === START_SKIN.id ? name : `${name} (${SKINS.find((s) => s.id === skin)?.name ?? skin})`);
/** What a run gives a spec's `steps()` that is a value, not a browser helper. */
const runValues = (skin) => ({ skin, OUT, HERE, APP, DISCLOSURE_IDS, LOAD_MS, TEST_NOW, testDay });

/**
 * The names a run of a spec's `steps` on `skin` gives its steps, in order, exactly as a full run names them (names built
 * from constants or in loops, and the Skin's name). It calls `steps` with a `step` that only records the name: no step
 * body runs, and any browser helper called outside a step throws, so nothing opens a browser or needs a dev server.
 * A name used twice throws too: a run picks its steps by name, so a later step of that name would run with the first.
 */
export async function learnStepNames(steps, skin = START_SKIN.id) {
  const names = [];
  const step = async (name) => {
    name = stepName(name, skin);
    if (names.includes(name)) throw new Error(`two steps are named "${name}": a term picks steps by name, so give each its own`);
    names.push(name);
  };
  const values = { ...runValues(skin), step };
  const noBrowser = (key) => () => { throw new Error(`${key}() outside a step: step names are learned without a browser`); };
  await steps(new Proxy(values, { get: (v, key) => (key in v ? v[key] : noBrowser(String(key))) }));
  return names;
}

/**
 * One spec's run: its own results, console errors and browser contexts, so specs can run in parallel. Returns what
 * a spec's `steps()` receives as `api`. `pick` lists the steps to run, by the names `learnStepNames` gives (a run knows
 * them before it starts, so a step's setup can run with it); every other step is left out, and `closeAll()` adds a failed
 * check to `results` for each picked step the run never came to, so a pick that went wrong fails. With no `pick`, every
 * step runs. `skin` is the id of the Skin the app starts on (the registry's start Skin, or another seeded in the
 * settings file): a spec that exports `skins` runs once per Skin. `count` (run.mjs's --save-counts and --compare-counts)
 * counts each journey's connector operations into `counts`. Only a counting run waits for the app to go quiet at the end of
 * each step and before a browser closes (drain, at least QUIET_MS each and up to DRAIN_MS), so every other run keeps its speed.
 */
export function createRun(h, spec, pick = null, skin = START_SKIN.id, { count = false } = {}) {
  const picked = pick && new Set(pick), reached = new Set();
  const results = [], consoleErrors = [], contexts = [];
  // Connector operations per journey ("<spec>: <step>"), counted as the host mock answers them. A call belongs to the step
  // that opened its browser context; a step's journey stops counting once the step is over and the app has gone quiet (drain).
  const counts = newCounts();
  const frozen = new Set(); // journeys whose step is over and drained: later calls (a page left open) are not counted
  let calls = 0; // every connector call this run's mock has answered, so a drain can tell the app has gone quiet
  let current = "";
  let stepContexts = [];
  function check(cond, what) {
    results.push({ test: current, ok: !!cond, what });
    if (!cond) console.log(`   ✗ [${spec}] ${what}`);
  }
  async function open(query = "", opts = {}) {
    const ctx = await h.browser.newContext({ viewport: opts.viewport || { width: 1440, height: 1000 }, colorScheme: opts.dark ? "dark" : "light", acceptDownloads: true, timezoneId: TEST_TZ });
    contexts.push(ctx);
    if (count) {
      const journey = `${spec}: ${current || "(outside a step)"}`;
      countJourney(counts, journey);
      await ctx.exposeBinding("__e2eCalled", (_source, src, op) => { calls++; if (!frozen.has(journey)) countCall(counts, journey, src, op); });
      stepContexts.push(ctx);
      // A spec closes its browser the moment its checks pass, while the app may still be loading: the calls in flight would be
      // lost to chance. Closing waits for the app to go quiet first, so a journey's count is the same on every run.
      const close = ctx.close.bind(ctx);
      ctx.close = async (...a) => { await drain([ctx]); return close(...a); };
    }
    for (const origin of [`http://localhost:${h.port}`, appUrl.origin]) await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
    // Pinned clock: Date starts at TEST_NOW and keeps running. Only Date moves; timers, requestAnimationFrame
    // and performance.now stay real (Playwright's clock.install fakes those too and stalls the app's animations).
    await ctx.addInitScript((pin) => {
      const Real = Date, offset = pin - Real.now();
      class Pinned extends Real {
        constructor(...a) { if (a.length) super(...a); else super(Real.now() + offset); }
        static now() { return Real.now() + offset; }
      }
      Object.defineProperty(Pinned, "name", { value: "Date" });
      globalThis.Date = Pinned;
    }, TEST_NOW.getTime());
    // Older steps test what's inside sections, so they start with every collapsible section open.
    // The progressive-disclosure step passes { collapsed: true } to test the real defaults.
    if (!opts.collapsed) {
      await ctx.addInitScript((ids) => {
        try {
          if (!localStorage.getItem("mordecai.open")) localStorage.setItem("mordecai.open", JSON.stringify(Object.fromEntries(ids.map((i) => [i, true]))));
        } catch {}
      }, DISCLOSURE_IDS);
    }
    // opts.noCopilotConnection: a copy whose ms.config.json lists no Copilot Studio connection (a default install, or Microsoft
    // refused the connector). The app reads the connections at build time, so the harness answers that module's request.
    if (opts.noCopilotConnection) {
      await ctx.route((u) => u.pathname.endsWith("/ms.config.json"), (route) => route.fulfill({ status: 200, contentType: "text/javascript", headers: { "cache-control": "no-store" }, body: "export const connectionReferences = {};\nexport default { connectionReferences };" }));
    }
    // opts.gestalt: an organization with its own Gestalt (GESTALT_TEST). The app reads gestalt.config.json as a module, so the
    // harness answers that one request; with no opts.gestalt it is the file the copy ships with.
    if (opts.gestalt) {
      await ctx.route((u) => u.pathname.endsWith("/gestalt.config.json"), (route) => route.fulfill({ status: 200, contentType: "text/javascript", headers: { "cache-control": "no-store" }, body: `export default ${JSON.stringify(GESTALT_TEST)};` }));
    }
    // SharePoint files seeded before the app loads ({ "site|path": text }), read by the host page's mock library.
    if (opts.sharePoint) await ctx.addInitScript((files) => { window.__e2eSharePoint = files; }, opts.sharePoint);
    // OneDrive files seeded before the app loads ({ path: text }), replacing the default seed (a settings file saved earlier).
    if (opts.files) await ctx.addInitScript((files) => { window.__e2eFiles = files; }, opts.files);
    // GitHub's latest-release read (src/lib/update-check.ts) never leaves the test browser. A stand-in answers with
    // an old tag, so no notice shows, unless opts.latestRelease names one; a spec can change github.tag between
    // loads and read github.requests. It answers inside the page, not with a route: any route makes Playwright
    // intercept every request of the context and turn its cache off.
    const github = { tag: opts.latestRelease ?? "v0.0.1", requests: 0 };
    const answer = () => { github.requests++; return JSON.stringify({ tag_name: github.tag }); };
    if (!opts.csp) {
      await ctx.exposeBinding("__e2eLatestRelease", answer);
      await ctx.addInitScript(() => {
        const real = window.fetch.bind(window);
        window.fetch = (input, init) => {
          const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
          if (!url.startsWith("https://api.github.com/")) return real(input, init);
          return window.__e2eLatestRelease().then((body) => new Response(body, { status: 200, headers: { "content-type": "application/json" } }));
        };
      });
    } else {
      // opts.csp serves the app's page with that Content Security Policy (Copilot Managed Runtime's default is
      // "connect-src 'self'"). The app's real request goes out, so the browser itself refuses it; the route counts
      // any request that gets past the policy.
      await ctx.route("https://api.github.com/**", (route) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: answer() }));
      await ctx.route((u) => u.href.startsWith(appUrl.href), async (route, req) => {
        if (req.resourceType() !== "document") return route.fallback();
        const res = await route.fetch();
        return route.fulfill({ response: res, headers: { ...res.headers(), "content-security-policy": opts.csp } });
      });
    }
    const page = await ctx.newPage();
    page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(`[${current}] ${m.text().slice(0, 300)}`); });
    page.on("pageerror", (e) => consoleErrors.push(`[${current}] pageerror ${String(e).slice(0, 300)}`));
    // A run on another Skin seeds it in the settings file (?skin=<id>), so the app starts on it.
    const q = skin === START_SKIN.id ? query : query.startsWith("?") ? `?skin=${skin}&${query.slice(1)}` : `?skin=${skin}${query}`;
    await page.goto(`http://localhost:${h.port}/${q}`);
    const app = page.frameLocator("#app");
    return { ctx, page, app, github };
  }
  /**
   * Waits until the app in each context is settled (settled()) and no connector call has been answered for a short while,
   * for at most DRAIN_MS: a page that polls never goes quiet, and its count is then the calls up to that time.
   */
  async function drain(ctxs) {
    const pages = ctxs.flatMap((c) => c.pages()).filter((pg) => !pg.isClosed());
    if (!pages.length) return;
    const end = Date.now() + DRAIN_MS;
    for (;;) {
      const before = calls;
      for (const pg of pages) await settled(pg, Math.max(1, end - Date.now())).catch(() => {});
      await pages[0].waitForTimeout(QUIET_MS).catch(() => {}); // elapsed-time: a connector call that is still to come has no event to wait on
      if (calls === before || Date.now() >= end) return;
    }
  }
  async function step(name, fn) {
    name = stepName(name, skin);
    if (picked && !picked.has(name)) return;
    reached.add(name);
    current = name;
    stepContexts = [];
    const t = Date.now();
    try {
      await fn();
      console.log(`✓ [${spec}] ${name} (${Date.now() - t} ms)`);
    } catch (e) {
      results.push({ test: name, ok: false, what: `threw: ${String(e.message || e).split("\n")[0].slice(0, 300)}` });
      const tag = `fail-${name.replace(/\W+/g, "-").slice(0, 40)}`;
      try { let k = 0; for (const c of contexts) for (const pg of c.pages()) { await pg.screenshot({ path: path.join(OUT, `${tag}-${k++}.png`) }); const fr = pg.frame({ url: APP_FRAME }); if (fr) fs.writeFileSync(path.join(OUT, `${tag}-${k}.txt`), (await fr.evaluate(() => document.body.innerText)).slice(0, 4000)); } } catch {}
      console.log(`✗ [${spec}] ${name}: ${String(e.message || e).split("\n").slice(0, 12).join(" | ").slice(0, 1500)}`);
    }
    // In a counting run the step is over: let what it started finish, then stop counting its journey (a page it left open goes on running).
    if (count) {
      await drain(stepContexts);
      frozen.add(`${spec}: ${name}`);
    }
  }
  const closeAll = async () => {
    // A picked step the run never came to fails: nothing tested is not a pass.
    for (const name of pick ?? []) if (!reached.has(name)) results.push({ test: name, ok: false, what: "picked, but the run never reached it" });
    for (const c of contexts) await c.close().catch(() => {});
  };
  // errorsIn(step): the console errors the browser logged while that step ran, without the step-name prefix.
  const errorsIn = (name) => consoleErrors.filter((e) => e.startsWith(`[${name}] `)).map((e) => e.slice(name.length + 3));
  return { results, consoleErrors, counts, closeAll, api: { ...runValues(skin), step, check, open, go, partyReady, pickInEntra, navLabels, state, waitFor, settled, shot, withClipboard, errorsIn } };
}
