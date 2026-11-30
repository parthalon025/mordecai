// Group moments (v1.6.0 ticket 09) on the shared screen of a live Raid: the vote 1 spread and a random speaking order
// before the round robin, the move debrief and "What will this test next?" before the reaction, and the
// "Paths not taken" walk in the after-action review. No names on any of them. What each moment holds (shares, order,
// prompts, paths) is checked in tests/gen/boss-group-moments.ts and boss-session-view.ts; this spec checks the screens.
import { frameText, VOTERS, V1, V2, vote } from "./_boss.mjs";

export const covers = ["src/lib/boss-session-view.ts", "src/components/boss/raid-live.tsx", "src/pages/boss-session.tsx"];

const SESSIONS = "/Team Strengths Tracker/boss-sessions.json";
const NAMES = /avery|priya|marcus|elena|jordan|okafor|taylor|riley|contoso/i;

export async function steps({ step, check, open, waitFor, shot }) {
const sizes = async (page, name) => { for (const w of [390, 900, 1280]) { await page.setViewportSize({ width: w, height: 900 }); await shot(page, `${name}-${w}`); } };
const noNames = async (page, where) => check(!NAMES.test(await frameText(page)), `${where}: the shared screen shows no names`);
const vote1 = async (app, page, whys) => {
  await app.getByRole("button", { name: "Open vote 1" }).click();
  for (let i = 0; i < 8; i++) await vote(page, VOTERS[i], V1[i], whys[i], 2, "A");
  await app.getByText("8 of 8 loadouts locked in").waitFor({ timeout: 30000 });
  await app.getByRole("button", { name: /Close vote 1/ }).click();
};
const vote2 = async (app, page, most) => {
  await app.getByRole("button", { name: "Discussion" }).click();
  await app.getByRole("button", { name: "Open vote 2" }).click();
  for (let i = 0; i < 8; i++) await vote(page, VOTERS[i], V2[i], "w2", 2, most);
  await app.getByText("8 of 8 loadouts locked in").waitFor({ timeout: 30000 });
  await app.getByRole("button", { name: "Close voting and reveal" }).click();
};
// The reveal counts down #3, #2, #1 on the manager's clicks, then shows the full result.
const countdown = async (app) => {
  const full = app.getByRole("button", { name: "Show the full result" });
  await app.getByRole("button", { name: /^Reveal #\d|Show the full result/ }).first().waitFor({ timeout: 30000 });
  while (!(await full.count())) await app.getByRole("button", { name: /^Reveal #\d/ }).first().click();
  await full.click();
};
const WHYS = Array.from({ length: 8 }, (_, i) => `First read line ${i + 1}.`);
let r;

await step("Group moments: vote 1 spread and a random speaking order before the round robin, no names", async () => {
  r = await open("?boss=1&bossRaid=1&bossTree=1&route=" + encodeURIComponent("tactics?tab=boss"));
  const { app, page } = r;
  await app.locator("select#boss-room").waitFor({ timeout: 45000 });
  await app.locator("select#boss-room").selectOption("room-raid-e2e");
  await app.getByRole("button", { name: "Set up the session" }).click({ timeout: 20000 });
  await app.getByRole("button", { name: /Start: silent read/ }).click();
  await waitFor(page, (s) => /approachOrder/.test(s.files[SESSIONS] || ""), "session saved", 15000);
  await vote1(app, page, WHYS);
  await app.getByRole("heading", { name: "Vote 1 spread: every first read, no names" }).waitFor({ timeout: 20000 });
  const spread = await app.locator('section[aria-labelledby="spread"]').innerText();
  check(/\d+%/.test(spread) && /Most picked: .*\(\d+ picks?\)/.test(spread), `the spread shows domain shares and pick counts: ${spread.replace(/\n/g, " ").slice(0, 160)}`);
  const lines = await app.getByRole("list", { name: "Speaking order" }).locator("li").allInnerTexts();
  check(lines.length === 8 && WHYS.every((w) => lines.some((l) => l.includes(w))), `the round robin lists every why line in a speaking order (${lines.length})`);
  check(await app.getByText(/Speaking order is random for this move/).isVisible(), "the speaking order note shows");
  await noNames(page, "round robin");
  await sizes(page, "group-spread");
});

await step("Group moments: the move debrief and What will this test next before the reaction, no names", async () => {
  const { app, page } = r;
  await vote2(app, page, "A");
  await countdown(app);
  await app.getByRole("heading", { name: "Debrief: the approach" }).waitFor({ timeout: 30000 });
  check(await app.getByRole("heading", { name: "What will this test next?" }).isVisible(), "What will this test next? shows before the reaction");
  check(await app.getByRole("button", { name: "Release the reaction" }).isVisible(), "the reaction is not released yet");
  await noNames(page, "move debrief");
  await sizes(page, "group-debrief");
});

await step("Group moments: Turn 1 debrief, then Paths not taken walked one branch at a time", async () => {
  const { app, page } = r;
  await app.getByRole("button", { name: "Release the reaction" }).click({ timeout: 20000 });
  await app.getByRole("heading", { name: /The boss reacts/ }).waitFor({ timeout: 15000 });
  await vote1(app, page, WHYS);
  // The list fills as the closed vote is read: wait for the eighth line, not a snapshot count.
  const turn1 = await app.getByRole("list", { name: "Speaking order" }).locator("li").nth(7).waitFor({ timeout: 20000 }).then(() => true, () => false);
  check(turn1, "Turn 1 has its own speaking order");
  await vote2(app, page, "A");
  await countdown(app);
  await app.getByRole("heading", { name: "Debrief: Turn 1" }).waitFor({ timeout: 30000 });
  await noNames(page, "Turn 1 debrief");
  await app.getByRole("button", { name: /End the Raid early: go to the Merge|Go to the merge phase/ }).click({ timeout: 20000 });
  await app.getByRole("button", { name: /After-action review/ }).click({ timeout: 15000 });
  const walk = app.locator('section[aria-labelledby="not-taken"]');
  await walk.getByRole("heading", { name: "Paths not taken" }).waitFor({ timeout: 15000 });
  const first = await walk.innerText();
  const total = Number((first.match(/Path 1 of (\d+)/) || [])[1]);
  check(total > 1, `the walk starts at Path 1 of ${total}`);
  check(await walk.getByRole("button", { name: "Previous path" }).isDisabled(), "Previous path is off at the first path");
  await walk.getByRole("button", { name: "Next path" }).focus();
  await page.keyboard.press("Enter");
  await walk.getByText(`Path 2 of ${total}`).waitFor({ timeout: 10000 });
  check(true, "Next path moves the walk by keyboard");
  await noNames(page, "Paths not taken");
  await sizes(page, "group-not-taken");
});
}
