// Live Raid journey on a locked Raid tree: a mock Party of 8 plays build → lock (seeded) → play → Merge → review, with a tie,
// the played path lit, and Walk a path kept private. Which branch, version or button comes next is logic, checked in
// tests/gen/boss-session-flow.ts and boss-raid-live.ts; this spec checks the screens and the saved Session.
import fs from "node:fs";
import path from "node:path";
import { frameText, VOTERS, V2, vote, says } from "./_boss.mjs";
export { skins } from "./_boss.mjs";

export const covers = [
  "src/lib/ranks.ts",
  "src/components/boss/**",
  "src/lib/boss-*.ts",
  "src/lib/raid-tree.ts",
  "src/lib/raid-store.ts",
  "src/hooks/use-boss*.ts",
  "src/pages/boss-*.tsx",
  "src/pages/encounters.tsx",
];

const SESSIONS = "/Team Strengths Tracker/boss-sessions.json";

export async function steps({ skin, step, check, open, state, waitFor, shot, APP, OUT }) {
const S = says(skin);
const ex = JSON.parse(fs.readFileSync(path.join(APP, "docs/specs/examples/example-raid-escalation-x1.0.json"), "utf8"));
const text = (id, v = "normal") => ex.reactions.find((r) => r.id === id)[v];
let r;
const all = async (page) => JSON.parse((await state(page)).files[SESSIONS] || '{"sessions":[]}').sessions;
// The Session on screen (the file lists newest first), as an array so callers read it with .at(-1).
const sessions = async (page) => {
  const id = (page.frame({ url: /\/v1\/dev\// }).url().match(/\/boss\/([^/?#]+)/) || [])[1];
  return (await all(page)).filter((x) => x.id === id);
};
const settled = (page, pred, what) => waitFor(page, (st) => { const f = JSON.parse(st.files[SESSIONS] || '{"sessions":[]}'); return f.sessions.some(pred); }, what, 15000).catch(() => {});
// Voters see shuffled letters: the displayed letter for option X in this Session.
const shown = (s, x) => "ABCD"[s.approachOrder.indexOf(x)];
const round = async (app, page, picks, mosts) => {
  await app.getByRole("button", { name: S.openVote1 }).click();
  for (let i = 0; i < 8; i++) await vote(page, VOTERS[i], picks[i], "w1", 2, mosts[i]);
  await app.getByText(S.locked(8, 8)).waitFor({ timeout: 30000 });
  await app.getByRole("button", { name: S.closeVote1 }).click();
  await app.getByRole("button", { name: "Discussion" }).click();
  await app.getByRole("button", { name: S.openVote2 }).click();
  for (let i = 0; i < 8; i++) await vote(page, VOTERS[i], picks[i], "w2", 2, mosts[i]);
  await app.getByText(S.locked(8, 8)).waitFor({ timeout: 30000 });
  await app.getByRole("button", { name: "Close voting and reveal" }).click();
};
let HUB = "";
// ?bossTree=1 seeds the locked tree at start. A later run goes back to the Boss Rooms tab for a new Session; a step
// with its own page (fresh) is already there.
const startRaid = async (app, page, fresh = false) => {
  const frame = () => page.frame({ url: /\/v1\/dev\// });
  if (HUB && !fresh) await frame().goto(HUB);
  await app.locator("select#boss-room").waitFor({ timeout: 45000 });
  if (!HUB) HUB = frame().url();
  await app.locator("select#boss-room").selectOption("room-raid-e2e");
  await app.getByRole("button", { name: "Set up the session" }).click({ timeout: 20000 });
  await app.getByRole("button", { name: /Start: silent read/ }).click();
  await app.getByRole("button", { name: S.openVote1 }).waitFor({ timeout: 15000 });
  await waitFor(page, (s) => /approachOrder/.test(s.files[SESSIONS] || ""), "session saved", 15000);
};

await step("Live Raid: the locked tree checks the start and records its version", async () => {
  r = await open("?boss=1&bossRaid=1&bossTree=1&route=" + encodeURIComponent("tactics?tab=boss"));
  const { app, page } = r;
  await startRaid(app, page);
  const s = (await sessions(page)).at(-1);
  check(s.treeVersion === 1 && s.tree?.version === 1 && s.tree.locked, "the Session records tree version 1");
});

await step("Live Raid: a Party of 8 ties, the leader decides, and Turn 1 Normal plays", async () => {
  const { app, page } = r;
  const s = (await sessions(page)).at(-1);
  const A = shown(s, "A"), B = shown(s, "B");
  await round(app, page, V2, [A, A, A, A, B, B, B, B]);
  await app.getByText("Tie: the leader decides").waitFor({ timeout: 20000 });
  const t = await frameText(page);
  check(!/Avery|Priya|contoso/i.test(t), "the shared screen shows no names at the tie");
  check(!S.noEndYet.test(t), "no Merge straight from the approach vote");
  await app.locator("#tie-pick").selectOption({ label: `Option ${B}` });
  await app.getByRole("button", { name: "Release the reaction" }).click({ timeout: 20000 });
  await app.getByRole("heading", { name: /The situation reacts · Message/ }).waitFor({ timeout: 15000 });
  check(await app.getByText(text("R2").slice(0, 60)).isVisible(), "approach B plays R2 Normal on the first run");
  await settled(page, (x) => x.moves?.[1]?.reaction, "Turn 1 move saved");
  const m = (await sessions(page)).at(-1).moves;
  check(m[0].tieBreak && m[0].chosen === "B" && m[0].split?.A === 4 && m[0].split?.B === 4, `the tie split is recorded (${JSON.stringify(m[0].split)})`);
  check(m[1].reaction === "R2" && m[1].version === "normal", "the move records R2 Normal");
  await shot(page, "raid-live-turn1");
});

await step("Live Raid: Turn 1 option to Turn 2, no end suggestion, Turn 2 to the Merge, played path lit", async () => {
  const { app, page } = r;
  const s = (await sessions(page)).at(-1);
  const C = [["Relator", "Communication", "Empathy"], ["Relator", "Communication", "Empathy"], ["Relator", "Empathy", "Communication"], ["Relator", "Communication", "Empathy"], ["Restorative", "Command", "Strategic"], ["Restorative", "Empathy", "Command"], ["Communication", "Strategic", "Command"], ["Empathy", "Strategic", "Command"]];
  // Option B after R2 is C2I, which goes to T2B.
  await round(app, page, C, Array(8).fill(shown(s, "B")));
  await app.getByRole("button", { name: "Play turn 2" }).waitFor({ timeout: 20000 });
  const t = await frameText(page);
  check(S.moved.test(t), "\"Where the Party moved under pressure\" replaces gap cover");
  check(!/suggests ending|Gap cover|GAP COVERED/i.test(t), "no +20 end suggestion and no gap cover line");
  await app.getByRole("button", { name: "Play turn 2" }).click();
  await app.getByRole("heading", { name: /The situation reacts · Ticket/ }).waitFor({ timeout: 15000 });
  check(await app.getByText(text("T2B").slice(0, 60)).isVisible(), "Turn 2 plays T2B");
  await round(app, page, C, Array(8).fill(shown(s, "D")));
  await app.getByRole("button", { name: S.toMerge }).waitFor({ timeout: 20000 });
  await app.getByRole("button", { name: S.toMerge }).click();
  await app.getByText(ex.merge.text.slice(0, 60)).waitFor({ timeout: 15000 });
  await app.getByRole("button", { name: /After-action review/ }).click();
  await app.getByRole("heading", { name: S.pathTaken }).waitFor({ timeout: 15000 });
  const lit = await app.locator('section[aria-labelledby="played-path"] li[data-lit="true"]').allInnerTexts();
  check(lit.length === 6 && ["B", "R2", "C2I", "T2B", "T2BS", S.merge].every((id) => lit.some((x) => x.startsWith(id))), `the played path is lit: ${lit.map((x) => x.split("\n")[0])}`);
  check((await app.locator('section[aria-labelledby="played-path"] li[data-lit="false"]').count()) > 20, "untaken branches stay faint");
  check(await app.getByText(S.pathsNotTaken, { exact: true }).isVisible(), "Paths not taken lists the rest");
  await settled(page, (x) => x.moves?.[2]?.counteraction, "Turn 2 option saved");
  const pc = app.getByTestId("played-canvas");
  const litTree = await pc.locator('[data-state="lit"][data-node]').evaluateAll((xs) => xs.map((x) => x.dataset.node));
  check(["B", "R2", "C2I", "T2B", "T2BS", "MERGE"].every((id) => litTree.includes(id)), `the tree picture lights the played path: ${litTree}`);
  check((await pc.locator('[data-state="faint"][data-node]').count()) > 20, "the tree picture fades untaken branches");
  await pc.screenshot({ path: path.join(OUT, "raid-played-canvas.png") });
  const m = (await sessions(page)).at(-1).moves;
  check(m[1].counteraction === "C2I" && m[2].reaction === "T2B" && m[2].version === "normal" && m[2].counteraction === "T2BS", "each option, reaction and version is recorded");
  await shot(page, "raid-played-path");
  await app.getByRole("button", { name: S.closeRaid }).click();
  await app.getByRole("heading", { name: "This session is closed" }).waitFor({ timeout: 15000 });
});

await step("Live Raid: Walk a path is private and off in Presenting mode", async () => {
  const { app, page } = r;
  await startRaid(app, page);
  check(await app.getByText(/Walk a path: hidden while presenting/i).isVisible(), "Walk a path is off in Presenting mode");
  await app.getByRole("button", { name: "Presenting" }).click();
  await app.getByRole("button", { name: "Show private sections" }).click();
  await app.getByRole("heading", { name: "Walk a path (private)" }).waitFor({ timeout: 10000 });
  await app.getByLabel("Approach", { exact: true }).selectOption("D");
  await app.getByLabel("Turn 1 option").selectOption("B");
  await app.getByLabel("Turn 2 option").selectOption("A");
  const walked = await app.getByRole("list", { name: "The path walked" }).innerText();
  check(walked.includes(text("T2C").slice(0, 40)) && S.mergeRe.test(walked), "the picked walk is shown down to the Merge");
  check((await sessions(page)).at(-1).moves.length === 1, "walking changes nothing in the Session");
  for (const width of [390, 900, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const frame = page.frame({ url: /\/v1\/dev\// });
    const overflow = await frame.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(overflow <= 1, `Walk a path: no horizontal overflow at ${width} px (${overflow}px)`);
    await shot(page, `raid-walk-${width}`);
  }
  await r.ctx.close();
});

// Its own page and Session, so it runs alone with the term "no approach answers".
await step("Live Raid: no approach answers from a Party of 8, the Manager chooses and that reaction plays", async () => {
  const n = await open("?boss=1&bossRaid=1&bossTree=1&route=" + encodeURIComponent("tactics?tab=boss"));
  const { app, page } = n;
  await startRaid(app, page, true);
  const s = (await sessions(page)).at(-1);
  await round(app, page, V2, Array(8).fill(null));
  await app.getByText(S.noAnswers, { exact: true }).waitFor({ timeout: 20000 });
  check(!/Avery|Priya|contoso/i.test(await frameText(page)), "the shared screen shows no names with no answers");
  check(await app.getByRole("button", { name: "Release the reaction" }).isDisabled(), "the reaction waits for the Manager's choice");
  const offered = await app.locator("#tie-pick option").allInnerTexts();
  check(offered.join("|") === "Choose…|Option A|Option B|Option C|Option D", `the pick offers all four approaches: ${offered.join("|")}`);
  // Approach C goes to R3 in the owner's tree.
  await app.locator("#tie-pick").selectOption({ label: `Option ${shown(s, "C")}` });
  await app.getByRole("button", { name: "Release the reaction" }).click({ timeout: 20000 });
  await app.getByRole("heading", { name: /The situation reacts · Phone call/ }).waitFor({ timeout: 15000 });
  check(await app.getByText(text("R3").slice(0, 60)).isVisible(), "approach C plays R3 Normal");
  await settled(page, (x) => x.id === s.id && x.moves?.[1]?.reaction, "Turn 1 move saved");
  const m = (await sessions(page)).at(-1).moves;
  check(m[0].chosen === "C" && m[0].tieBreak === true && JSON.stringify(m[0].split) === JSON.stringify({ A: 0, B: 0, C: 0, D: 0 }), `the choice is saved as the Manager's with an all-zero split (${JSON.stringify(m[0])})`);
  check(m[1].reaction === "R3" && m[1].version === "normal", "the move records R3 Normal");
  await shot(page, "raid-no-answers");
  await n.ctx.close();
});

await step("Boss Rooms: session at 390 px", async () => {
  const m = await open("?boss=1&route=" + encodeURIComponent("tactics?tab=boss"), { viewport: { width: 390, height: 844 } });
  await m.app.locator("select#boss-room").waitFor({ timeout: 30000 });
  await m.app.getByRole("button", { name: "Set up the session" }).click();
  await m.app.getByRole("button", { name: /Start: silent read/ }).waitFor({ timeout: 20000 });
  await m.app.getByRole("button", { name: /Start: silent read/ }).click();
  await m.app.getByRole("button", { name: S.openVote1 }).click();
  await m.app.getByRole("img", { name: "QR code for the vote link" }).waitFor({ timeout: 10000 });
  const frame = m.page.frame({ url: /\/v1\/dev\// });
  const overflow = await frame.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(overflow <= 1, `no horizontal overflow at 390 px (${overflow}px)`);
  await shot(m.page, "45-boss-mobile");
  await m.ctx.close();
});
}
