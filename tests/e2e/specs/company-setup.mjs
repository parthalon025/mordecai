// The Company admin's journey with the company file: open it from SharePoint, edit a Principle, see an
// invalid edit listed in plain words with nothing saved, fix it and save to the mocked SharePoint location,
// and a Manager's app runs on the change at its next start; the company's own Skin is allowed and made the
// default, and one with problems is listed and never saved. Rule edges live in tests/gen/company-store.ts
// and tests/gen/company-model.ts; this proves they reach the screen and the file.
import fs from "node:fs";
import path from "node:path";
import { loadSkins } from "../../wording/skin-registry.mjs";
import { harborSkin } from "../../fixtures/company/harbor-skin.mjs";

const { PLAIN } = await loadSkins();

export const covers = [
  "src/lib/company-store.ts",
  "src/lib/drive.ts",
  "src/hooks/use-company.ts",
  "src/pages/company-file.tsx",
  "src/components/strengths/company-file-editor.tsx",
  "src/components/strengths/company-setup.tsx",
  "src/lib/company-model/company-file.ts",
  "src/lib/skin-check.ts",
];

// The location the harness's mocked SharePoint serves Microsoft's file at (tests/e2e/harness.mjs COMPANY_LOCATIONS),
// which the default settings record.
const MICROSOFT = { site: "https://microsoft.sharepoint.com/sites/mordecai", path: "/Shared Documents/microsoft.company.json" };
const KEY = `${MICROSOFT.site}|${MICROSOFT.path}`;
const writes = (s) => s.calls.filter((c) => c.src === "sharepointonline" && (c.op === "UpdateFile" || c.op === "CreateFile"));
const noSideways = (app) => app.locator("html").evaluate((el) => el.scrollWidth <= el.clientWidth);

export async function steps({ step, check, open, partyReady, state, waitFor, settled, shot, APP, LOAD_MS }) {
let saved = "";
await step("Company setup: edit a Principle, an invalid edit is refused, fix and save to SharePoint", async () => {
  const { app, page, ctx } = await open("?variant=raw&route=company");
  await app.getByRole("heading", { name: "Company file", level: 1 }).waitFor({ timeout: LOAD_MS });
  // The fields fill in once the settings file is read, which can land after the heading: wait for the values, never read them once.
  const recorded = await page.frame({ url: /\/v1\/dev(\/|\?|$)/ }).waitForFunction((want) => {
    const value = (name) => [...document.querySelectorAll("label")].find((l) => l.textContent.trim() === name)?.control?.value;
    return value("Site link") === want.site && value("File path") === want.path;
  }, MICROSOFT, { timeout: LOAD_MS }).then(() => true, () => false);
  const shown = recorded ? "" : ` (shows "${await app.getByLabel("Site link").inputValue()}" and "${await app.getByLabel("File path").inputValue()}")`;
  check(recorded, `starts from the location in the settings file${shown}`);
  await app.getByRole("button", { name: "Open company file" }).click();
  const first = app.getByRole("group", { name: "Principle 1" });
  await first.waitFor({ timeout: LOAD_MS });
  const name = first.getByLabel("Name", { exact: true }).first();
  check((await name.inputValue()) === "Create clarity", "the file's first Principle opens for editing");
  check(await app.getByText("No problems. Managers' apps can start from this file.").isVisible(), "an unchanged file has no problems");
  for (const width of [390, 900, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await settled(page);
    check(await noSideways(app), `no sideways scroll at ${width}px`);
  }
  await shot(page, "company-file-1280");

  // An invalid edit: the Principle's name cleared. The problem shows at once, in the loader's words.
  await name.fill("");
  const problems = app.getByRole("list", { name: "Problems in the company file" });
  await problems.getByText('Principle 1 is missing "label".').waitFor({ timeout: 10000 });
  check(true, "an invalid edit is listed in plain words");
  await app.getByRole("button", { name: "Save to SharePoint" }).click();
  await app.getByText("Fix the problems listed before saving. Nothing was saved.").waitFor({ timeout: 10000 });
  let s = await state(page);
  check(!writes(s).length && JSON.parse(s.sharePoint[KEY]).model.principles[0].label === "Create clarity", "and nothing is saved");

  // Fixed: saved to the company's SharePoint location.
  await name.fill("Make it clear");
  await app.getByText("No problems. Managers' apps can start from this file.").waitFor({ timeout: 10000 });
  await app.getByRole("button", { name: "Save to SharePoint" }).click();
  await waitFor(page, (x) => writes(x).length > 0, "the company file written to SharePoint", 15000);
  await app.getByText("Saved. Managers' apps use it from their next start.").waitFor({ timeout: 10000 });
  s = await state(page);
  saved = s.sharePoint[KEY];
  const file = JSON.parse(saved);
  check(file.model.principles[0].label === "Make it clear" && file.model.principles[1].label === "Generate energy", "the edited file is written to the mocked SharePoint location");
  check(file.format === "<product>.company/1" && file.defaultSkin === "dungeon", "with the rest of the file kept");
  // The Company admin's own app loads the saved file at once.
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /^Party/ }).click();
  await partyReady(app);
  const lead = app.locator("section", { has: app.getByRole("heading", { name: /Lead this week/ }) });
  await lead.getByText(/Make it clear/).first().waitFor({ timeout: 15000 }).catch(() => {});
  check(/Make it clear/.test(await lead.innerText()), "the Company admin's own app runs on the saved file without a restart");
  await ctx.close();
});

await step("Company setup: a Manager's app shows the change at its next start", async () => {
  check(!!saved, "the Company admin saved a file");
  const { app, ctx } = await open("?variant=raw", { sharePoint: { [KEY]: saved } });
  await partyReady(app);
  const lead = app.locator("section", { has: app.getByRole("heading", { name: /Lead this week/ }) });
  await lead.getByText(/Make it clear/).first().waitFor({ timeout: 15000 }).catch(() => {});
  const text = await lead.innerText();
  check(/Make it clear/.test(text), "the Manager's Lead this week shows the new Principle name, with no redeploy");
  check(!/Create clarity/.test(text), "and no longer the old one");
  await ctx.close();
});

await step("Company setup: text from the file renders as text", async () => {
  const MARKUP = "<img src=x onerror=alert(1)>Create clarity";
  const file = JSON.parse(saved || "{}");
  if (!file.model) return check(false, "needs the saved file");
  file.model.principles[0].label = MARKUP;
  file.model.principles[0].proficiencies[0].themes = ["<b>Charisma</b>"];
  const { app, ctx } = await open("?variant=raw&route=company", { sharePoint: { [KEY]: JSON.stringify(file) } });
  await app.getByRole("heading", { name: "Company file", level: 1 }).waitFor({ timeout: LOAD_MS });
  await app.getByRole("button", { name: "Open company file" }).click();
  const first = app.getByRole("group", { name: "Principle 1" });
  await first.waitFor({ timeout: LOAD_MS });
  check((await first.getByLabel("Name", { exact: true }).first().inputValue()) === MARKUP, "a Principle name with markup is shown as typed");
  const problems = app.getByRole("list", { name: "Problems in the company file" });
  await problems.waitFor({ timeout: 10000 });
  check((await problems.innerText()).includes('"<b>Charisma</b>" under the Proficiency'), "a problem quoting file text shows it as text");
  check(!(await app.getByRole("form", { name: "Company file" }).locator("img, b, script").count()), "no markup from the file becomes an element");
  await ctx.close();
});

await step("Company setup: the company's own Skin is allowed and made the default, and one with problems is listed and not saved", async () => {
  const file = JSON.parse(fs.readFileSync(path.join(APP, "docs/specs/companies/microsoft.company.json"), "utf8"));
  const withHarbor = { ...file, allowedSkins: ["dungeon"], skins: [harborSkin(PLAIN)] };
  const { app, page, ctx } = await open("?variant=raw&route=company", { sharePoint: { [KEY]: JSON.stringify(withHarbor, null, 2) } });
  await app.getByRole("heading", { name: "Company file", level: 1 }).waitFor({ timeout: LOAD_MS });
  await app.getByRole("button", { name: "Open company file" }).click();
  await app.getByRole("group", { name: "Principle 1" }).waitFor({ timeout: LOAD_MS });
  check(await app.getByText("No problems. Managers' apps can start from this file.").isVisible(), "a file with its own Skin opens with no problems");
  const skins = app.getByRole("region", { name: "Skins" });
  const harbor = skins.getByRole("checkbox", { name: "Harbor" });
  check((await harbor.count()) === 1 && !(await harbor.isChecked()), "the company's own Skin is listed to allow, after the app's, not yet allowed");
  await harbor.click();
  const select = skins.getByRole("combobox", { name: "Default Skin" });
  const options = (await select.locator("option").allInnerTexts()).join(", ");
  check(options === "Dungeon, Harbor, Plain", `once allowed it can be the default (${options})`);
  await select.selectOption({ label: "Harbor" });
  await app.getByText("No problems. Managers' apps can start from this file.").waitFor({ timeout: 10000 });
  await app.getByRole("button", { name: "Save to SharePoint" }).click();
  await waitFor(page, (x) => writes(x).length > 0, "the company file written to SharePoint", 15000);
  const written = JSON.parse((await state(page)).sharePoint[KEY]);
  check(JSON.stringify(written.allowedSkins) === '["dungeon","harbor"]' && written.defaultSkin === "harbor", `the file allows Harbor and starts on it (${JSON.stringify(written.allowedSkins)}, ${written.defaultSkin})`);
  check(JSON.stringify(written.skins) === JSON.stringify(withHarbor.skins), "with the company's Skin kept as written");
  await ctx.close();

  // A company Skin with problems, its name holding markup: the problems are listed as text, and nothing is saved.
  const bad = harborSkin(PLAIN);
  bad.name = "<img src=x onerror=alert(1)>Harbor";
  bad.look.tokens.primary = "url(https://evil.example/x.png)";
  const second = await open("?variant=raw&route=company", { sharePoint: { [KEY]: JSON.stringify({ ...file, allowedSkins: ["dungeon", "harbor"], skins: [bad] }) } });
  await second.app.getByRole("heading", { name: "Company file", level: 1 }).waitFor({ timeout: LOAD_MS });
  await second.app.getByRole("button", { name: "Open company file" }).click();
  const problems = second.app.getByRole("list", { name: "Problems in the company file" });
  await problems.waitFor({ timeout: LOAD_MS });
  const listed = await problems.locator("li").allInnerTexts();
  check(
    JSON.stringify(listed) ===
      JSON.stringify([
        `"name" of Skin 1 of "skins" has markup in it. A Skin's text is words only: no links, markup or code.`,
        `"look.tokens.primary" of Skin 1 of "skins" isn't an oklch colour like oklch(0.62 0.13 230): lightness 0 to 1 (or 0% to 100%), chroma 0 to 0.5, hue 0 to 360, and an opacity after a slash if it needs one.`,
      ]),
    `the company Skin's problems are listed in plain words (${listed.join(" / ")})`,
  );
  check(await second.app.getByRole("region", { name: "Skins" }).getByRole("checkbox", { name: bad.name }).isChecked(), "the Skin is still listed by its name, shown as text");
  check(!(await second.app.getByRole("form", { name: "Company file" }).locator("img, script").count()), "no markup from the Skin becomes an element");
  await second.app.getByRole("button", { name: "Save to SharePoint" }).click();
  await second.app.getByText("Fix the problems listed before saving. Nothing was saved.").waitFor({ timeout: 10000 });
  check(!writes(await state(second.page)).length, "and nothing is saved");
  await second.ctx.close();
});
}
