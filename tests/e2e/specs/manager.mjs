import fs from "node:fs";
import path from "node:path";

import { pdfContent } from "../pdf-ink.mjs";

export const covers = [
  "tests/e2e/pdf-ink.mjs",
  "src/lib/this-week.ts",
  "src/lib/day.ts",
  "src/components/strengths/this-week.tsx",
  "src/lib/manager-notes.ts",
  "src/lib/note-signals.ts",
  "src/components/strengths/person-notes.tsx",
  "src/lib/manager-notes-view.ts",
  "src/components/strengths/private.tsx",
  "src/pages/handoff.tsx",
  "src/pages/person.tsx",
  "src/hooks/use-duels.ts",
  "src/lib/duels.ts",
];

export async function steps({ step, check, open, go, partyReady, state, settled, OUT, LOAD_MS }) {
await step("This week: what needs the manager", async () => {
  const { app, ctx } = await open("?variant=raw&notes=1");
  const wk = app.locator("section", { has: app.getByRole("heading", { name: "This week", exact: true }) });
  // Nobody has a quest in this fixture: Avery (an open follow-up, old notes, old recognition) and Priya (no notes) each
  // have three or more rows, so each folds into one row with the count and a brief list.
  await wk.getByText("4 things for Avery").waitFor({ timeout: 25000 });
  const text = await wk.innerText();
  check(/Do now 1/.test(text) && /This week 3/.test(text), "grouped by urgency, counted after folding");
  check(/Close follow-ups · Log a duel \(1:1\) · Recognize · Set a quest/.test(text), "folded row lists Avery's things briefly");
  check(/3 things for Priya/.test(text) && /Log a duel \(1:1\) · Recognize · Set a quest/.test(text), "folded row for a crawler with no notes");
  check(!/1 open follow-up with Avery|Recognize Avery/.test(text), "a folded crawler's rows aren't listed again");
  check(!/Show all/.test(text) && (text.match(/\d things for /g) ?? []).length === 4, "a new party of four fits in four rows, before Show all");
  await wk.getByRole("link", { name: /4 things for Avery/ }).click();
  await app.getByRole("heading", { name: "Avery Brooks", level: 1 }).waitFor({ timeout: LOAD_MS });
  check(true, "folded row opens the person");
  await ctx.close();
});

await step("1:1 notes: log, follow-ups carry into prep, check off, delete", async () => {
  const { app, page, ctx } = await open("?variant=raw");
  await partyReady(app);
  await app.getByRole("link", { name: "Priya Shah" }).first().click();
  const sec = app.locator("section", { has: app.getByRole("heading", { name: "Duel log (1:1 notes)" }) });
  await sec.getByRole("button", { name: "Log a duel (1:1)" }).click();
  await sec.getByLabel("What you talked about").fill("Client escalations and growth goals");
  await sec.getByLabel("How their quest is going").fill("Kicked off");
  await sec.getByLabel(/Follow-ups/).fill("- Intro to the platform team\nShare the Q3 roadmap");
  await sec.getByRole("button", { name: "Save note" }).click();
  await app.getByText("Duel (1:1) note saved").waitFor({ timeout: 15000 });
  await sec.getByText("Open follow-ups · 2").waitFor({ timeout: 15000 });
  let f = JSON.parse((await state(page)).files["/Team Strengths Tracker/manager-notes.json"]);
  const n = f.people["priya shah"].notes[0];
  check(n.talked === "Client escalations and growth goals", "note saved");
  const roster = JSON.parse((await state(page)).files["/Team Strengths Tracker/roster.json"]);
  check(!JSON.stringify(roster).includes("Client escalations"), "notes kept out of the roster");
  const prep = app.locator("section", { has: app.getByRole("heading", { name: /Duel prep \(1:1\)/ }) });
  check(await prep.getByText("From your private notes").isVisible() && (await prep.getByText("Intro to the platform team").isVisible()), "follow-ups shown in 1:1 prep");
  await sec.getByRole("checkbox", { name: /Intro to the platform team/ }).first().click();
  await sec.getByText("Open follow-ups · 1").waitFor({ timeout: 15000 });
  f = JSON.parse((await state(page)).files["/Team Strengths Tracker/manager-notes.json"]);
  check(f.people["priya shah"].notes[0].followUps[0].done === true, "check-off saved");
  await sec.getByRole("button", { name: /Delete the note from/ }).click();
  await app.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await sec.getByText("History · 0").waitFor({ timeout: 15000 });
  check(true, "note deleted after confirm");
  await ctx.close();
});

await step("Recognition: style, ideas and log", async () => {
  const { app, page, ctx } = await open("?variant=raw");
  await partyReady(app);
  await app.getByRole("link", { name: "Priya Shah" }).first().click();
  const card = app.locator("section", { has: app.getByRole("heading", { name: "Recognize Priya" }) });
  await card.waitFor({ timeout: 15000 });
  check(await card.getByText("Out loud, in front of others").isVisible(), "style matches Woo/Communication lead");
  check(await card.getByText(/Woo:/).isVisible(), "theme-specific ideas");
  await card.getByRole("button", { name: "Log recognition" }).click();
  await card.getByLabel("What did you recognize?").fill("Called out her demo in the team meeting");
  await card.getByRole("button", { name: "Save" }).click();
  await card.getByText(/Last recognized/).waitFor({ timeout: 15000 });
  const f = JSON.parse((await state(page)).files["/Team Strengths Tracker/manager-notes.json"]);
  check(f.people["priya shah"].recognitions[0].how === "Called out her demo in the team meeting", "recognition saved privately");
  await ctx.close();
});

await step("Handoff guide: consent only, no private notes", async () => {
  const { app, page, ctx } = await open("?variant=raw&consent=1&notes=1");
  await go(app, "Tactics");
  await app.getByRole("link", { name: /Handoff guide/ }).click();
  await app.getByRole("heading", { name: "How to lead this party" }).waitFor({ timeout: 25000 });
  const guide = app.locator("div", { has: app.getByRole("heading", { name: "How to lead this party" }) }).last();
  const text = await guide.innerText();
  check(/Avery Brooks/.test(text) && /Elena Ruiz/.test(text) && /Priya Shah/.test(text), "consented crawlers included (date or true)");
  check(!/Marcus Lee/.test(text), "no-consent crawler left out");
  check(await app.getByText(/Not included \(no consent recorded\): Marcus Lee/).isVisible(), "exclusion disclosed");
  check(!/SECRET-NOTE-TEXT|Send the Q3 roadmap|Thanked in all-hands/.test(await page.locator("#app").contentFrame().locator("body").innerText()), "private notes never on the page");
  check(/Recognize them/i.test(text) && /Active alliances/i.test(text), "how to work with each person and alliances");
  await settled(page);
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), app.getByRole("button", { name: "Download PDF" }).click()]);
  check(dl.suggestedFilename() === "Mordecai handoff guide.pdf", `guide downloads as PDF (${dl.suggestedFilename()})`);
  const guideFile = path.join(OUT, dl.suggestedFilename());
  await dl.saveAs(guideFile);
  const guideContent = pdfContent(fs.readFileSync(guideFile));
  check(guideContent.ok, `guide PDF shows the page, not a flat colour (${guideContent.note})`);
  await page.screenshot({ path: `${OUT}/31-handoff.png`, fullPage: false });
  await ctx.close();
});
}
