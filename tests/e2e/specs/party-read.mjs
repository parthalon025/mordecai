// Feedback loop (v1.6.0 ticket 07): Export Party read (totals only), Draft next vignette, the anchor room,
// a pasted vignette arriving as a draft Raid, and the local Duel prep pick.
import fs from "node:fs";
import path from "node:path";
import { testDay } from "../harness.mjs";
import { VOTERS, V1, V2, MOSTS } from "./_boss.mjs";

export const covers = [
  "src/lib/party-read.ts",
  "src/lib/copilot-briefs.ts",
  "src/lib/copilot-brief-text.ts",
  "src/components/boss/party-read.tsx",
  "src/components/boss/record.tsx",
  "src/lib/boss-store.ts",
  "src/pages/boss-session.tsx",
];

const ROOMS = "/Team Strengths Tracker/boss-rooms.json";
const SESSIONS = "/Team Strengths Tracker/boss-sessions.json";
const SETTINGS = "/Team Strengths Tracker/team-settings.json";
const NAMES = ["Avery Brooks", "Priya Shah", "Marcus Lee"];
const WHY = "SECRET-WHY-TEXT";
const DEBRIEF = "SECRET-DEBRIEF-TEXT";
const ID = "bs-e2e-read";

/** Seeds a closed Raid Session (played 120 days ago) before the app reads Boss Rooms, then routes inside the app. */
async function openSession(open, route, viewport) {
  const r = await open("?bossRaid=1&route=handbook", viewport ? { viewport } : {});
  await r.app.getByRole("heading", { name: "Player's handbook", level: 1 }).waitFor({ timeout: 45000 });
  await r.page.evaluate(([R, S, id, voters, v1, v2, mosts, why, debrief, names, playedOn]) => {
    const rooms = JSON.parse(window.__e2e.files.get(R).content);
    const room = rooms.rooms[0];
    const date = playedOn;
    const moves = [
      { id: "action", turn: 1, type: "action", chosen: "A", tieBreak: false, reaction: "r1", version: "normal", injects: [] },
      { id: "counter-1", turn: 1, type: "counter", chosen: "C", tieBreak: false, reaction: "r1", version: "normal", injects: [] },
    ];
    const windows = moves.flatMap((m, i) => ["vote1", "vote2"].map((kind, k) => ({ id: `${m.id}-${kind}`, kind, move: m.id, open: `${date}T10:${i}${k}:00.000Z`, close: `${date}T10:${i}${k}:50.000Z` })));
    const flags = { guest: false, manager: false, panel: false, duplicate: false, late: false, changed: false };
    const loadouts = windows.flatMap((w) => voters.map((voter, i) => ({ window: w.id, voter, picks: w.kind === "vote1" ? v1[i] : v2[i], want: 3, most: mosts[i], least: null, ref: String(i + 2), submitted: w.open.replace(":00.000Z", ":30.000Z"), flags, sure: 1 + (i % 5), ...(w.kind === "vote1" && w.move === "action" ? { next: "Influencing" } : {}) })));
    const whyText = Object.fromEntries(loadouts.map((l, i) => [l.ref + l.window, `${why} ${names[i % names.length]}`]));
    loadouts.forEach((l) => (l.ref = l.ref + l.window));
    const reasons = Object.fromEntries(loadouts.map((l) => [l.ref, { tags: ["customer"], matches: true }]));
    const s = {
      whyText, reasons,
      id, roomKey: room.key, room: { ...room, title: `${room.title} with ${names[0]}` }, group: { key: "", name: "Party", members: voters }, date,
      settings: { wantToLead: true, approachRound: true, managerVotes: false, excludeManager: true }, windows, status: "closed",
      approachOrder: ["A", "B", "C", "D"], domainOrder: ["Strategic Thinking", "Executing", "Relationship Building", "Influencing"], chosen: null, tieBreak: false, moves, endedEarly: false,
      revealedAt: `${date}T11:00:00.000Z`, review: { planned: why, happened: why, why, sustain: why, improve: why }, loadouts, held: [],
      debrief: voters.map((voter, i) => ({ voter, useful: "Communication (Influencing)", change: `${debrief} ${names[i % names.length]}`, ref: String(50 + i), submitted: `${date}T10:59:00.000Z` })),
      decisions: [], outcomes: [], cursor: 20, startRef: 1, overrides: { assign: {}, ignore: [] }, currentMove: "merge", stepAt: "", stepSeconds: 0, source: "forms", totalsKey: "t-e2e-read",
    };
    window.__e2e.put(S, JSON.stringify({ version: 1, sessions: [s] }));
  }, [ROOMS, SESSIONS, ID, VOTERS, V1, V2, MOSTS, WHY, DEBRIEF, NAMES, testDay(-120)]);
  const frame = r.page.frame({ url: /\/v1\/dev\// });
  await frame.evaluate((to) => {
    const base = location.pathname.replace(/handbook\/?$/, "");
    history.pushState({}, "", base + to);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, route);
  return r;
}

async function catchClipboard(page) {
  for (const f of page.frames()) {
    await f.evaluate(() => {
      window.__copied = [];
      try { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t) => { window.__copied.push(t); } } }); } catch { /* frame without a navigator */ }
    }).catch(() => {});
  }
}
const copied = async (page) => (await Promise.all(page.frames().map((f) => f.evaluate(() => window.__copied || []).catch(() => [])))).flat();
const leaks = (text) => [...NAMES, ...NAMES.map((n) => n.split(" ")[1]), WHY, DEBRIEF, "@contoso.com", ID].filter((x) => text.includes(x));

export async function steps({ step, check, open, state, waitFor, shot, OUT, APP }) {
const ex = JSON.parse(fs.readFileSync(path.join(APP, "docs/specs/examples/example-raid-escalation-x1.0.json"), "utf8"));
let r;

await step("Party read: Export Party read saves a totals-only packet with no names, Crawler IDs or why text", async () => {
  r = await openSession(open, `boss/${ID}`);
  if (!r) r = await openSession(open, `boss/${ID}`);
  const { app, page } = r;
  const panel = app.getByRole("region", { name: "Party read and next vignette" });
  await panel.waitFor({ timeout: 45000 });
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 20000 }), panel.getByRole("button", { name: "Export Party read" }).click()]);
  const f = path.join(OUT, "party-read-e2e.json");
  await dl.saveAs(f);
  const text = fs.readFileSync(f, "utf8");
  const p = JSON.parse(text);
  check(p.format === "mordecai.partyread/1" && /^party-read-\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()), `a mordecai.partyread/1 file (${dl.suggestedFilename()})`);
  check(leaks(text).length === 0, `no names, Crawler IDs, why or debrief text: ${leaks(text)}`);
  check(p.session.voterCount === 8 && p.moves.length === 2, "the packet is built from the Session on screen (8 voters, 2 moves)");
  check(await panel.getByRole("status").filter({ hasText: "Totals only" }).count() > 0, "the export is announced politely");
  await shot(page, "party-read-1280");
});

await step("Party read: Draft next vignette copies the x1.1 brief with the packet, the Raid rules and the schema", async () => {
  if (!r) r = await openSession(open, `boss/${ID}`);
  const { app, page } = r;
  const panel = app.getByRole("region", { name: "Party read and next vignette" });
  await catchClipboard(page);
  await panel.getByLabel("Category for the next vignette").selectOption("people-and-growth");
  await panel.getByRole("button", { name: "Draft next vignette" }).click();
  await panel.getByRole("status").filter({ hasText: "The next vignette brief" }).waitFor({ timeout: 5000 });
  const b = (await copied(page)).at(-1) || "";
  check(b.includes('"format": "mordecai.partyread/1"') && b.includes("People and growth"), "the copied brief carries the packet and the picked category");
  check(leaks(b).length === 0, `no names or text in the brief: ${leaks(b)}`);
});

await step("Party read: marking the anchor room stops Draft next vignette while it is due", async () => {
  if (!r) r = await openSession(open, `boss/${ID}`);
  const { app, page } = r;
  const panel = app.getByRole("region", { name: "Party read and next vignette" });
  await panel.getByRole("checkbox", { name: /anchor room/ }).click();
  await waitFor(page, (s) => /"anchors":\{"":"room-raid-e2e"\}/.test((s.files[SETTINGS] || "").replace(/\s/g, "")), "anchor saved", 15000);
  await panel.getByText("The quarterly anchor room is due.").waitFor({ timeout: 10000 });
  check(await panel.getByRole("button", { name: "Draft next vignette" }).isDisabled(), "drafting is off while the anchor (played 120 days ago) is due");
  await panel.getByRole("checkbox", { name: /anchor room/ }).click();
  await panel.getByText("The quarterly anchor room is due.").waitFor({ state: "detached", timeout: 10000 });
  check(await panel.getByRole("button", { name: "Draft next vignette" }).isEnabled(), "unmarking turns drafting back on");
});

await step("Party read: a pasted next vignette arrives as an unlocked draft Raid in the Library", async () => {
  if (!r) r = await openSession(open, `boss/${ID}`);
  const { app, page } = r;
  const panel = app.getByRole("region", { name: "Party read and next vignette" });
  const next = { ...ex, room: { ...ex.room, title: "Next vignette from the Party read" } };
  await panel.getByLabel("Paste the next vignette").fill("```json\n" + JSON.stringify(next, null, 2) + "\n```");
  await panel.getByRole("button", { name: "Check and add draft" }).click();
  await panel.getByRole("status").filter({ hasText: "arrived as a draft Raid" }).waitFor({ timeout: 15000 });
  const f = JSON.parse((await state(page)).files[ROOMS]);
  const room = f.rooms.find((x) => x.title === "Next vignette from the Party read");
  const trees = room && f.raidTrees?.[room.key];
  check(!!room && room.type === "raid" && room.category === "customer-escalation", "the draft room is in the Library");
  check(Array.isArray(trees) && trees.length === 1 && trees[0].locked === false, "its tree is an unlocked draft for the manager's approval");
});

await step("Party read: the panel works at 390 and 900 px with keyboard labels", async () => {
  // One page, resized.
  const s = await openSession(open, `boss/${ID}`, { width: 390, height: 900 });
  const panel = s.app.getByRole("region", { name: "Party read and next vignette" });
  await panel.waitFor({ timeout: 45000 });
  for (const w of [390, 900]) {
    await s.page.setViewportSize({ width: w, height: 900 });
    const over = await s.page.frame({ url: /\/v1\/dev\// }).evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    check(!over, `no sideways scroll at ${w} px`);
    await panel.getByRole("button", { name: "Export Party read" }).focus();
    check(await panel.getByRole("button", { name: "Export Party read" }).evaluate((e) => e === document.activeElement), `Export Party read takes keyboard focus at ${w} px`);
    await shot(s.page, `party-read-${w}`);
  }
  await s.ctx.close();
});

await step("Duel prep: suggests a Crawler's next vignette from the library by a local rule", async () => {
  if (r) await r.ctx.close();
  const s = await openSession(open, "people/Avery%20Brooks");
  const { app, page } = s;
  const next = app.getByTestId("duel-next-vignette");
  await next.waitFor({ timeout: 45000 });
  const t = await next.innerText();
  check(/Next vignette for Avery:/.test(t) && /nothing goes to AI/.test(t), `the local pick is shown: ${t}`);
  const st = await state(page);
  check(!st.agent.length, "no AI call made");
  await shot(page, "party-read-duel-prep");
  await s.ctx.close();
});

}
