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
  await app.locator("#manager-pick").selectOption({ label: `Option ${B}` });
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

// It opens its own page and Session, so it needs nothing from the steps before it. The term "no approach answers"
// still runs those earlier steps first, as setup, like any step term.
await step("Live Raid: no approach answers from a Party of 8, the Manager chooses and that reaction plays", async () => {
  const n = await open("?boss=1&bossRaid=1&bossTree=1&route=" + encodeURIComponent("tactics?tab=boss"));
  const { app, page } = n;
  await startRaid(app, page, true);
  const s = (await sessions(page)).at(-1);
  await round(app, page, V2, Array(8).fill(null));
  await app.getByText(S.noAnswers, { exact: true }).waitFor({ timeout: 20000 });
  check(!/Avery|Priya|contoso/i.test(await frameText(page)), "the shared screen shows no names with no answers");
  const offered = await app.locator("#manager-pick option").allInnerTexts();
  check(offered.join("|") === "Choose…|Option A|Option B|Option C|Option D", `the pick offers all four approaches: ${offered.join("|")}`);
  // Approach C goes to R3 in the owner's tree.
  await app.locator("#manager-pick").selectOption({ label: `Option ${shown(s, "C")}` });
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

/* ---------- The Raids tab on Encounters (#77): a view onto the library's Raids, and the example Raid ---------- */
const raidsAt = (query = "", opts) => open(`?boss=1${query}&route=` + encodeURIComponent("encounters?tab=raids"), opts);
const frameOf = (page) => page.frame({ url: /\/v1\/dev\// });

await step("Raids tab: three Encounters tabs in order; ?tab=raids opens it and an unknown tab opens Boss Rooms", async () => {
  const { app, page, ctx } = await raidsAt();
  await app.getByRole("tab", { name: S.raidsTab, exact: true, selected: true }).waitFor({ timeout: 45000 });
  const tabs = (await app.getByRole("tab").allInnerTexts()).map((t) => t.trim());
  check(JSON.stringify(tabs) === JSON.stringify([S.bossRoomsTab, S.raidsTab, S.battleKitTab]), `Boss Rooms, Raids, the Battle kit, in the Skin's words (${tabs.join(" | ")})`);
  await frameOf(page).goto(frameOf(page).url().replace("tab=raids", "tab=nope"));
  await app.getByRole("tab", { name: S.bossRoomsTab, exact: true, selected: true }).waitFor({ timeout: 45000 });
  check(true, "an unknown tab opens Boss Rooms");
  await ctx.close();
});

const ROOMS = "/Team Strengths Tracker/boss-rooms.json";
const EXAMPLE = "example:outage-at-a-top-account";
const treeOf = (version, locked) => ({
  version, locked,
  room: { title: ex.room.title, category: "customer-escalation", role: "customer-success", pressures: ex.room.pressures, happening: ex.room.scenario, involved: ex.room.involved, stakes: ex.room.stakes, success: ex.room.success, constraints: ex.room.constraints },
  approaches: ex.approaches, reactions: ex.reactions, counteractions: ex.counteractions, merge: ex.merge, injects: ex.contingencyInjects,
});
const roomOf = (key, title) => ({
  key, source: "custom", title, category: "customer-escalation", role: "customer-success", pressures: ex.room.pressures, happening: ex.room.scenario, involved: ex.room.involved, stakes: ex.room.stakes,
  success: ex.room.success, constraints: ex.room.constraints, approaches: ex.approaches.map(({ id, text, domain }) => ({ id, text, domain })), type: "raid", referenceType: "none", anonymized: true, updated: "2026-12-01",
});
// The Raids list: one row per Raid (a row's own list of problems is not a row).
const rowsOf = (app) => app.getByRole("list", { name: S.raidsTab }).locator(":scope > li");
const rowOf = (app, title) => rowsOf(app).filter({ hasText: title });
const library = async (page) => JSON.parse((await state(page)).files[ROOMS] || "{}");
// Every Crawler in the mock roster: the whole Party.
const party = async (page) => JSON.parse((await state(page)).files["/Team Strengths Tracker/roster.json"]).people.map((p) => p.name);

await step("Raids tab: a Raid ready to run shows its line and the button; one that isn't shows what to fix and no button", async () => {
  // Which rooms the tab lists (the pack, archived rooms, rooms that aren't Raids) and the line under each title are rules,
  // checked in tests/gen/boss-session-view.ts; this step proves they reach the screen.
  const lib = {
    version: 1,
    starter: {},
    rooms: [roomOf("room-ready", "Ready to run"), roomOf("room-draft", "Edited since its lock")],
    raidTrees: { "room-ready": [treeOf(1, true)], "room-draft": [treeOf(1, true), treeOf(2, false)] },
  };
  const { app, page, ctx } = await raidsAt("", { files: { [ROOMS]: JSON.stringify(lib) } });
  await rowOf(app, "Ready to run").getByText("locked version 1").waitFor({ timeout: 45000 });
  const titles = await rowsOf(app).locator(":scope > div > p:first-child").allInnerTexts();
  check(JSON.stringify([...titles].sort()) === JSON.stringify(["Edited since its lock", "Ready to run"]), `the two Raids, and none of the pack's other rooms (${titles.join(" | ")})`);
  const ready = await rowOf(app, "Ready to run").innerText();
  check(/Customer escalation · locked version 1 · not run yet/.test(ready), `a row shows the category, the locked version and the runs (${ready.replace(/\n/g, " / ")})`);
  check((await rowOf(app, "Ready to run").getByRole("button", { name: "Set up the session" }).count()) === 1, "a Raid ready to run has the button");
  const draft = await rowOf(app, "Edited since its lock").innerText();
  check(/not locked yet/.test(draft) && /Lock version 2 of this .* tree in the room editor before you run it\./.test(draft), `an unlocked latest version shows the start check's problem (${draft.replace(/\n/g, " / ")})`);
  check((await rowOf(app, "Edited since its lock").getByRole("button").count()) === 0, "and no button");
  check(await app.getByRole("button", { name: S.addExample }).isVisible(), "the example is offered while it isn't in the library");
  const all = await party(page);
  check(await app.getByText(`Who plays: ${S.wholeParty(all.length)}`, { exact: true }).isVisible(), `who plays: the whole Party with its count (${all.length})`);
  await ctx.close();
});

await step("Raids tab: with no Raids it says so and offers the example; one click adds it locked, one click runs it with the form's defaults", async () => {
  const { app, page, ctx } = await raidsAt();
  await app.getByText(S.noRaids, { exact: true }).waitFor({ timeout: 45000 });
  const tab = frameOf(page).url();
  await app.getByRole("button", { name: S.addExample }).click();
  await rowOf(app, ex.room.title).getByText("locked version 1").waitFor({ timeout: 20000 });
  check((await app.getByRole("button", { name: S.addExample }).count()) === 0, "the offer goes away once the example is in the library");
  const f = await library(page);
  const room = f.rooms.find((x) => x.key === EXAMPLE);
  check(room?.source === "custom" && room.type === "raid" && room.anonymized === true && f.rooms.length === 1, "the example is the Manager's own Raid, marked as checked for names");
  check(f.raidTrees[EXAMPLE]?.length === 1 && f.raidTrees[EXAMPLE][0].locked && f.raidTrees[EXAMPLE][0].version === 1, "its tree is locked as version 1");
  check(/What would you do in the next hour\?$/.test(room?.happening || ""), "its What's happening ends on a would question");
  await rowOf(app, ex.room.title).getByRole("button", { name: "Set up the session" }).click();
  await app.getByRole("button", { name: /Start: silent read/ }).waitFor({ timeout: 20000 });
  const s = (await sessions(page)).at(-1);
  check(s?.roomKey === EXAMPLE && s.treeVersion === 1 && s.tree?.locked, "one click opens a Session on the example's locked version 1");
  check(JSON.stringify(s?.settings) === JSON.stringify({ wantToLead: true, approachRound: true, managerVotes: false, excludeManager: true }), `the Session carries the Sessions form's default settings (${JSON.stringify(s?.settings)})`);
  check(s?.group.key === "" && JSON.stringify(s.group.members) === JSON.stringify(await party(page)), `for the whole Party, as the line said (${s?.group.name}, ${s?.group.members.length})`);
  await frameOf(page).goto(tab);
  await rowOf(app, ex.room.title).getByText(/run 1×/).waitFor({ timeout: 20000 });
  check(true, "the row counts the run");
  await shot(page, "raids-tab");
  await ctx.close();
});

await step("Raids tab: with a Guild in view the Session is the Guild's; the example is an ordinary room of yours in Boss Rooms", async () => {
  const { app, page, ctx } = await raidsAt("&guilds=1");
  await app.getByRole("button", { name: S.addExample }).waitFor({ timeout: 45000 });
  await app.getByLabel("Viewing").click();
  await app.getByRole("option", { name: /Contoso account/ }).click();
  await app.getByText("Who plays: Contoso account (2)", { exact: true }).waitFor({ timeout: 20000 });
  check(true, "who plays: the Guild in view with its count");
  await app.getByRole("button", { name: S.addExample }).click();
  await rowOf(app, ex.room.title).getByText("locked version 1").waitFor({ timeout: 20000 });
  // Nothing about it is special in the Boss Rooms tab: a Raid of yours in the picker and the library, and it opens in the
  // room editor like one. (That it passes the authoring check is a rule: tests/gen/raid-tree.ts.)
  await app.getByRole("tab", { name: S.bossRoomsTab, exact: true }).click();
  await app.locator("select#boss-room").waitFor({ timeout: 20000 });
  const options = (await app.locator("select#boss-room option").allInnerTexts()).map((t) => t.trim());
  check(options.includes(`${ex.room.title} (${S.raid}) (yours)`), "the Sessions picker lists it as a Raid of yours");
  const lib = app.getByRole("button", { name: /Room library/ }).first();
  if ((await lib.getAttribute("aria-expanded")) !== "true") await lib.click();
  const edit = app.getByRole("button", { name: `Edit ${ex.room.title}` });
  await edit.waitFor({ timeout: 20000 });
  check(/Yours/.test(await app.locator("li", { has: edit }).innerText()), "the Room library lists it as yours");
  await edit.click();
  await app.getByText("Authoring check", { exact: true }).waitFor({ timeout: 20000 });
  check(true, "it opens in the room editor");
  await app.getByRole("button", { name: "Cancel" }).click();
  await app.getByRole("tab", { name: S.raidsTab, exact: true }).click();
  await rowOf(app, ex.room.title).getByRole("button", { name: "Set up the session" }).click();
  await app.getByRole("button", { name: /Start: silent read/ }).waitFor({ timeout: 20000 });
  const s = (await sessions(page)).at(-1);
  check(s?.group.key !== "" && s.group.name === "Contoso account" && JSON.stringify(s.group.members) === JSON.stringify(["Priya Shah", "Marcus Lee"]), `the Session is the Guild's, as the line said (${JSON.stringify(s?.group)})`);
  await ctx.close();
});

await step("Raids tab: with a Crawler named in the example's text, even one outside the Guild in view, it arrives unlocked, the tab says to check and lock it, and it can't run yet", async () => {
  // "Case" is a word in the example ("the support case"), so the lock's names check stops it. The roster is seeded before
  // the app loads: a roster changed under a running app races the app's own write when it links Crawlers on load.
  // Case Morgan isn't in the Guild in view: the names check runs against every Crawler, as the room editor's lock does.
  const first = await raidsAt();
  const roster = JSON.parse((await state(first.page)).files["/Team Strengths Tracker/roster.json"]);
  await first.ctx.close();
  const people = [...roster.people, { name: "Case Morgan", themes: roster.people[0].themes, dominantDomains: roster.people[0].dominantDomains }];
  const { app, page, ctx } = await raidsAt("&guilds=1", { files: { "/Team Strengths Tracker/roster.json": JSON.stringify({ ...roster, people }) } });
  await app.getByText(`Who plays: ${S.wholeParty(people.length)}`, { exact: true }).waitFor({ timeout: 45000 });
  await app.getByLabel("Viewing").click();
  await app.getByRole("option", { name: /Contoso account/ }).click();
  await app.getByText("Who plays: Contoso account (2)", { exact: true }).waitFor({ timeout: 20000 });
  await app.getByRole("button", { name: S.addExample }).click();
  await app.getByRole("status").filter({ hasText: "arrived unlocked" }).waitFor({ timeout: 20000 });
  check(/Check and lock it in the Room library before you run it\./.test(await app.getByRole("status").filter({ hasText: "arrived unlocked" }).innerText()), "the tab says to check and lock it in the Room library");
  const row = rowOf(app, ex.room.title);
  check(/not locked yet/.test(await row.innerText()) && (await row.getByRole("button").count()) === 0, "the row shows not locked yet and no button");
  const f = await library(page);
  check(f.rooms.find((x) => x.key === EXAMPLE)?.anonymized === false && f.raidTrees[EXAMPLE]?.at(-1)?.locked === false, "the room isn't marked as checked and its tree is unlocked");
  await ctx.close();
});

await step("Raids tab: with no vote source, Set up the session is off and says to link one", async () => {
  const { app, ctx } = await open("?bossRaid=1&bossTree=1&route=" + encodeURIComponent("encounters?tab=raids"));
  await rowOf(app, "Outage Raid").getByText("locked version 1").waitFor({ timeout: 45000 });
  check(await rowOf(app, "Outage Raid").getByRole("button", { name: "Set up the session" }).isDisabled(), "the button is off");
  check(await app.getByText("Link a vote source first.", { exact: true }).isVisible(), "and says to link a vote source first");
  await ctx.close();
});
}
