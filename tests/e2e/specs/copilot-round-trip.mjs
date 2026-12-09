// Copilot round trip: "Copy for Copilot", the Paste Raid box, "Copy errors for Copilot" and the fix loop;
// and the Company admin's AI draft of the company file, reviewed in the company file screen and saved.
import fs from "node:fs";
import path from "node:path";

export const covers = [
  "src/components/boss/copilot-round-trip.tsx",
  "src/lib/copilot-briefs.ts",
  "src/lib/copilot-brief-text.ts",
  "src/components/boss/raid-builder.tsx",
  "src/components/boss/library.tsx",
  "src/components/strengths/company-draft-copilot.tsx",
  "src/components/strengths/company-file-editor.tsx",
];

const ROOMS = "/Team Strengths Tracker/boss-rooms.json";

async function openRaid(open, viewport) {
  const r = await open("?clipAllow=1&boss=1&route=" + encodeURIComponent("tactics?tab=boss"), viewport ? { viewport } : {});
  const { app } = r;
  const lib = app.getByRole("button", { name: /Room library/ }).first();
  await lib.waitFor({ timeout: 45000 });
  if ((await lib.getAttribute("aria-expanded")) !== "true") await lib.click();
  await app.getByRole("button", { name: "Write a room" }).click();
  await app.locator("#room-cat").selectOption("customer-escalation");
  for (const p of ["Time", "Conflict"]) await app.getByRole("checkbox", { name: p }).click();
  await app.locator("#room-type").selectOption("raid");
  await app.getByRole("heading", { name: "Raid tree" }).waitFor({ timeout: 15000 });
  return r;
}

/** Captures clipboard writes in every frame. Specs open with ?clipAllow=1, so the host delegates the clipboard and the app uses the async write this catches (the real clipboard and the fallbacks are tests/e2e/specs/copy-buttons.mjs). */
async function catchClipboard(page) {
  for (const f of page.frames()) {
    await f.evaluate(() => {
      window.__copied = [];
      try { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t) => { window.__copied.push(t); } } }); } catch { /* frame without a navigator */ }
    }).catch(() => {});
  }
}
const copied = async (page) => (await Promise.all(page.frames().map((f) => f.evaluate(() => window.__copied || []).catch(() => [])))).flat();

// The location the default settings record, where the harness's mocked SharePoint serves the company file.
const COMPANY_KEY = "https://microsoft.sharepoint.com/sites/mordecai|/Shared Documents/microsoft.company.json";
const sharePointWrites = (s) => s.calls.filter((c) => c.src === "sharepointonline" && (c.op === "UpdateFile" || c.op === "CreateFile"));
const principleLabels = (f) => f.model.principles.map((p) => p.label).join(" | ");

export async function steps({ step, check, open, state, waitFor, settled, shot, APP, LOAD_MS }) {
const ex = JSON.parse(fs.readFileSync(path.join(APP, "docs/specs/examples/example-raid-escalation-x1.0.json"), "utf8"));
const company = JSON.parse(fs.readFileSync(path.join(APP, "tests/fixtures/company/test-company.company.json"), "utf8"));

await step("Copilot round trip: draft the company file from our documents, review it in the company file screen, save", async () => {
  const { app, page, ctx } = await open("?clipAllow=1&variant=raw&route=company");
  await app.getByRole("heading", { name: "Company file", level: 1 }).waitFor({ timeout: LOAD_MS });
  await app.getByText("Draft with Copilot").click();
  await catchClipboard(page);
  const DOCS = "How we lead at Northwind\n\nSet direction: paint the picture of where we're going.\nGrow people: give useful feedback every week.";
  await app.getByLabel("Our leadership documents").fill(DOCS);
  await app.getByRole("button", { name: "Copy for Copilot" }).click();
  await app.getByRole("status").filter({ hasText: "The Copilot brief" }).waitFor({ timeout: 5000 });
  const brief = (await copied(page)).at(-1) || "";
  check(brief.includes(DOCS) && brief.includes('"$id": "<product>.company/1"'), "the copied brief carries our documents and the company file format");
  for (const width of [390, 900, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await settled(page);
    check(await app.locator("html").evaluate((el) => el.scrollWidth <= el.clientWidth), `no sideways scroll at ${width} px`);
  }
  await shot(page, "company-draft-copilot-1280");

  // A reply that isn't a company file: listed under the paste box, nothing opens.
  await app.getByLabel("Paste Copilot's draft").fill("Here are your principles: set direction and grow people.");
  await app.getByRole("button", { name: "Check the draft" }).click();
  await app.getByRole("list", { name: "Problems in the pasted draft" }).getByText("This isn't readable JSON. Paste only the company file, from { to }.").waitFor({ timeout: 10000 });
  check(!(await app.getByRole("form", { name: "Company file", exact: true }).count()), "a reply that isn't a company file opens nothing");

  // An invalid draft: a Theme Gallup doesn't have. It opens for review with the problem in plain words, and is never saved.
  const wrong = structuredClone(company);
  wrong.model.principles[0].proficiencies[0].themes = ["Charisma"];
  await app.getByLabel("Paste Copilot's draft").fill("```json\n" + JSON.stringify(wrong, null, 2) + "\n```");
  await app.getByRole("button", { name: "Check the draft" }).click();
  const problems = app.getByRole("list", { name: "Problems in the company file" });
  await problems.getByText(`"Charisma" under the Proficiency "Paint the picture" isn't one of the 34 CliftonStrengths Themes.`).waitFor({ timeout: 10000 });
  const first = app.getByRole("group", { name: "Principle 1" });
  check((await first.getByLabel("Name", { exact: true }).first().inputValue()) === company.model.principles[0].label, "the draft opens in the company file screen for review");
  await app.getByRole("button", { name: "Save to SharePoint" }).click();
  await app.getByText("Fix the problems listed before saving. Nothing was saved.").waitFor({ timeout: 10000 });
  let s = await state(page);
  check(!sharePointWrites(s).length && principleLabels(JSON.parse(s.sharePoint[COMPANY_KEY])) === "Create clarity | Generate energy | Deliver success", "an invalid draft is never saved");

  // Fixed in the screen, then saved to the company file's location.
  await first.getByRole("group", { name: "Proficiency 1" }).getByLabel("Themes", { exact: true }).fill(company.model.principles[0].proficiencies[0].themes.join(", "));
  await app.getByText("No problems. Managers' apps can start from this file.").waitFor({ timeout: 10000 });
  await app.getByRole("button", { name: "Save to SharePoint" }).click();
  await waitFor(page, (x) => x.calls.some((c) => c.src === "sharepointonline" && (c.op === "UpdateFile" || c.op === "CreateFile")), "the reviewed draft written to SharePoint", 15000);
  await app.getByText("Saved. Managers' apps use it from their next start.").waitFor({ timeout: 10000 });
  s = await state(page);
  check(JSON.stringify(JSON.parse(s.sharePoint[COMPANY_KEY])) === JSON.stringify(company), "the reviewed draft is written to the company file's SharePoint location");
  await ctx.close();
});

await step("Copilot round trip: copy the brief, paste a Raid with 3 errors, copy errors, paste the fix, get a draft", async () => {
  const { app, page } = await openRaid(open);
  await app.getByText("Draft with Copilot").click();
  await catchClipboard(page);
  await app.getByLabel("My notes for Copilot").fill("Support is short on people this week.");
  await app.getByRole("button", { name: "Copy for Copilot" }).click();
  await app.getByRole("status").filter({ hasText: "The Copilot brief" }).waitFor({ timeout: 5000 });
  const brief = (await copied(page)).at(-1) || "";
  check(brief.includes("Work category: Customer escalation") && brief.includes("Support is short on people"), "the copied brief carries the editor's category and notes");
  check(!/\bvote|why text/i.test(brief.split("## Schema")[0].replace(/votes? on|the vote/gi, "")), "the brief carries no votes or why text");

  const bad = JSON.parse(JSON.stringify(ex));
  bad.approaches[0].goesTo = "R99";
  bad.reactions[0].source = "Carrier pigeon";
  bad.extraField = true;
  const pasted = "\uFEFF```json\n" + JSON.stringify(bad, null, 2).replace(/"title":/, "\u201Ctitle\u201D:") + "\n```";
  await app.getByLabel("Paste Raid").fill(pasted);
  await app.getByRole("button", { name: "Check and import" }).click();
  await app.getByRole("status").filter({ hasText: "Not imported" }).waitFor({ timeout: 5000 });
  check(await app.getByRole("list", { name: "Problems in the last paste" }).getByText("extraField").count() > 0, "the unknown field is listed");
  await app.getByRole("button", { name: "Copy errors for Copilot" }).click();
  await app.getByRole("status").filter({ hasText: "The fix brief" }).waitFor({ timeout: 5000 });
  const fix = (await copied(page)).at(-1) || "";
  check(fix.includes('"extraField": true'), "the copied fix brief carries the last pasted JSON");

  await app.getByLabel("Paste Raid").fill("```json\n" + JSON.stringify(ex, null, 2) + "\n```");
  await app.getByRole("button", { name: "Check and import" }).click();
  await app.getByRole("status").filter({ hasText: /Imported as draft version 1, not locked/ }).waitFor({ timeout: 15000 });
  await waitFor(page, (s) => /raidTrees/.test(s.files[ROOMS] || ""), "imported tree saved", 15000);
  const trees = Object.values(JSON.parse((await state(page)).files[ROOMS]).raidTrees)[0];
  check(trees.length === 1 && trees[0].locked === false, "the import is one unlocked version");
  check((await app.locator("#room-happening").inputValue()) === ex.room.scenario, "the room editor shows the imported situation");
  await app.getByText("Version 1 · Draft").first().waitFor();
});

await step("Copilot round trip: controls work by keyboard and at 390 px", async () => {
  // One page, resized: the controls are the same at every width.
  const { app, page, ctx } = await openRaid(open, { width: 390, height: 900 });
  const summary = app.getByText("Draft with Copilot");
  await summary.focus();
  await page.keyboard.press("Enter");
  await app.getByLabel("Paste Raid").waitFor();
  for (const width of [390, 900, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const ok = await app.locator("body").evaluate((b) => b.scrollWidth <= window.innerWidth + 1);
    check(ok, `no sideways scroll at ${width} px`);
    await app.getByLabel("Paste Raid").fill("not a raid");
    await app.getByRole("button", { name: "Check and import" }).focus();
    await page.keyboard.press("Enter");
    await app.getByRole("status").filter({ hasText: "Not imported" }).waitFor({ timeout: 5000 });
    await shot(page, `copilot-round-trip-${width}`);
  }
  await ctx.close();
});
}
