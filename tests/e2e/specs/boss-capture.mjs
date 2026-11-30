// Capture (v1.6.0 ticket 04): the new optional questions learned from one test vote, old forms still work,
// "How sure" on every vote, "What will this test next" at the action's vote 1, derived time to vote, and the
// debrief vote after the Merge.
import { frameText, VOTERS, V2 } from "./_boss.mjs";

export const covers = [
  "src/lib/vote-source.ts",
  "src/lib/boss-capture.ts",
  "src/lib/boss-forms.ts",
  "src/lib/boss-vote-reader.ts",
  "src/lib/boss-session.ts",
  "src/lib/boss-sources.ts",
  "src/components/boss/setup.tsx",
  "src/components/boss/list-setup.tsx",
  "src/pages/boss-session.tsx",
  "src/hooks/use-boss*.ts",
];

const SETTINGS = "/Team Strengths Tracker/team-settings.json";
const SESSIONS = "/Team Strengths Tracker/boss-sessions.json";
const FORM = "https://forms.office.com/Pages/ResponsePage.aspx?id=FORMID_abcdefghijklmnopqrstuvwxyz0123";

// One Forms response with the v1.6.0 questions (r8 test next, r9 how sure, r10 most useful, r11 one thing to change).
// clock-ok: in the page, Date is the pinned clock still running; a vote must post-date the session that is already open
const push = (page, rec) => page.evaluate((r) => { window.__e2e.forms.responses.push({ submitDate: new Date().toISOString(), ...r }); }, rec);
const voteNew = (page, voter, picks, most, extra = {}) =>
  push(page, { responder: voter, r1: picks[0] + " (Domain)", r2: picks[1] + " (Domain)", r3: picks[2] + " (Domain)", r4: "w", r5: "2", r6: most, r7: "", ...extra });

export async function steps({ step, check, open, state, waitFor, shot }) {
const sessions = async (page) => JSON.parse((await state(page)).files[SESSIONS] || '{"sessions":[]}').sessions;
const shown = (s, x) => "ABCD"[s.approachOrder.indexOf(x)];
let r;

await step("Capture: an old form keeps working and asks for a new test vote", async () => {
  const b = await open("?boss=1&route=" + encodeURIComponent("tactics?tab=boss"));
  await b.app.getByRole("button", { name: /Vote source/ }).click({ timeout: 45000 });
  await b.app.getByText(/Your form was set up before the new questions\. Votes still come through\./).waitFor({ timeout: 15000 });
  check(true, "an old question map shows the new test vote notice");
  const t = await frameText(b.page);
  check(/"Most like me \(optional\)" and "Least like me \(optional\)"/.test(t), "the approach questions are retitled Most like me / Least like me");
  check(!/most likely|least likely/i.test(t), "no \"most likely\" wording in setup");
  await shot(b.page, "capture-old-form");
  await b.ctx.close();
});

await step("Capture: a test vote with the new questions is learned", async () => {
  r = await open("?bossRaid=1&bossTree=1&route=" + encodeURIComponent("tactics?tab=boss"));
  const { app, page } = r;
  await app.getByText("Set up voting (once)").waitFor({ timeout: 45000 });
  const picker = app.getByRole("group", { name: "Your Party's role" });
  if (await picker.count()) await picker.getByRole("button", { name: "Customer success" }).click();
  await page.evaluate(() => { const v = window.__e2e.forms.responses[0]; Object.assign(v, { r8: "Strategic Thinking", r9: "3", r10: "Analytical (Strategic Thinking)", r11: "change check" }); });
  await app.getByLabel("Your form's link").fill(FORM);
  await app.getByRole("button", { name: "Check form" }).click();
  await app.getByText('Found "Boss Rooms votes".').waitFor({ timeout: 15000 });
  await app.getByRole("button", { name: "I sent it" }).click();
  await app.getByText("Your form is ready for Boss Rooms.").first().waitFor({ timeout: 20000 });
  const map = JSON.parse((await state(page)).files[SETTINGS]).boss.source.map;
  check(map.next === "r8" && map.sure === "r9" && map.useful === "r10" && map.change === "r11", `new questions learned: ${JSON.stringify(map)}`);
  const gone = await app.getByText(/set up before the new questions/).waitFor({ state: "detached", timeout: 15000 }).then(() => true, () => false);
  check(gone, "no new test vote notice after it");
  await shot(page, "capture-setup");
});

await step("Capture: a Raid keeps how sure on every vote and what next at vote 1, with time to vote", async () => {
  const { app, page } = r;
  // ?bossTree=1 seeded the locked tree at start: no reseed or reload.
  await app.locator("select#boss-room").waitFor({ timeout: 45000 });
  await app.locator("select#boss-room").selectOption("room-raid-e2e");
  await app.getByRole("button", { name: "Set up the session" }).click({ timeout: 20000 });
  await app.getByRole("button", { name: /Start: silent read/ }).click();
  await waitFor(page, (s) => /approachOrder/.test(s.files[SESSIONS] || ""), "session saved", 15000);
  const s0 = (await sessions(page)).at(-1);
  const A = shown(s0, "A");
  await app.getByRole("button", { name: "Open vote 1" }).click();
  for (let i = 0; i < 8; i++) await voteNew(page, VOTERS[i], V2[i], A, { r8: i === 0 ? "Influencing" : "", r9: String((i % 5) + 1) });
  await app.getByText("8 of 8 loadouts locked in").waitFor({ timeout: 30000 });
  await app.getByRole("button", { name: /Close vote 1/ }).click();
  await app.getByRole("button", { name: "Discussion" }).click();
  await app.getByRole("button", { name: "Open vote 2" }).click();
  for (let i = 0; i < 8; i++) await voteNew(page, VOTERS[i], V2[i], A, { r8: "Executing", r9: "4" });
  await app.getByText("8 of 8 loadouts locked in").waitFor({ timeout: 30000 });
  await app.getByRole("button", { name: "Close voting and reveal" }).click();
  await app.getByRole("button", { name: "Release the reaction" }).waitFor({ timeout: 20000 });
  // The Party's choice is saved just after the reveal; wait for it on file.
  await waitFor(page, (st) => /"chosen":"[A-D]"/.test(st.files[SESSIONS] || ""), "choice saved", 15000).catch(() => {});
  const s = (await sessions(page)).at(-1);
  const w1 = s.windows.find((w) => w.kind === "vote1" && w.move === "action").id;
  const w2 = s.windows.find((w) => w.kind === "vote2" && w.move === "action").id;
  const one = s.loadouts.find((l) => l.window === w1 && l.voter === VOTERS[0]);
  check(one?.next === "Influencing", `"What will this situation test next?" kept at vote 1: ${JSON.stringify(one)}`);
  check(s.loadouts.filter((l) => l.window === w2).every((l) => l.next === undefined && l.sure === 4), "vote 2: how sure kept, test next dropped");
  check(s.loadouts.every((l) => typeof l.seconds === "number"), "derived fields (time to vote) are saved with the loadouts");
});

await step("Capture: the debrief vote after the Merge is read and announced politely", async () => {
  const { app, page } = r;
  const s = (await sessions(page)).at(-1);
  await app.getByRole("button", { name: "Release the reaction" }).click();
  await app.getByRole("button", { name: "Open vote 1" }).waitFor({ timeout: 20000 });
  const B = shown(s, "B");
  for (const w of ["Open vote 1", "Open vote 2"]) {
    if (w === "Open vote 2") { await app.getByRole("button", { name: /Close vote 1/ }).click(); await app.getByRole("button", { name: "Discussion" }).click(); }
    await app.getByRole("button", { name: w }).click();
    for (let i = 0; i < 8; i++) await voteNew(page, VOTERS[i], V2[i], B, { r9: "3" });
    await app.getByText("8 of 8 loadouts locked in").waitFor({ timeout: 30000 });
  }
  await app.getByRole("button", { name: "Close voting and reveal" }).click();
  await app.getByRole("button", { name: /End the Raid early: go to the Merge|Go to the merge phase/ }).first().click({ timeout: 20000 });
  await app.getByRole("button", { name: "Open the debrief vote" }).click({ timeout: 15000 });
  const live = app.locator('[role="status"][aria-live="polite"]', { hasText: /debrief answers in/ });
  await live.waitFor({ timeout: 15000 });
  await push(page, { responder: VOTERS[0], r10: "Empathy (Relationship Building)", r11: "More time to read" });
  await push(page, { responder: VOTERS[1], r10: "Focus (Executing)", r11: "" });
  await app.getByText(/^2 of \d+ debrief answers in$/).waitFor({ timeout: 30000 });
  await waitFor(page, (st) => /"debrief":\[\{/.test(st.files[SESSIONS] || "") && (st.files[SESSIONS].match(/"useful":/g) || []).length >= 2, "debrief saved", 15000).catch(() => {});
  const s2 = (await sessions(page)).at(-1);
  check(s2.debrief?.length === 2 && s2.debrief.some((x) => x.useful === "Empathy" && x.change === "More time to read"), `debrief answers saved: ${JSON.stringify(s2.debrief)}`);
  check(!s2.held.length, "debrief responses are not held as loadouts");
  for (const w of [390, 900, 1280]) { await page.setViewportSize({ width: w, height: 900 }); await shot(page, `capture-debrief-${w}`); }
  await r.ctx.close();
});
}
