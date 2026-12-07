// The Manager's Skin journey: open the Skin picker, switch to Plain, and the top bar, the navigation and
// the Party overview change words and look; the choice is written to the settings file and a reload keeps
// it; Dungeon extras is offered only in a Skin with flourishes; keyboard and screen-reader names work in
// both Skins. Rule edges (which words, which Skins, the settings file round trip) live in tests/gen/skin.ts
// and tests/gen/company-store.ts; this proves they reach the screen and the file.
export const covers = [
  "src/lib/skin.ts",
  "src/lib/skins/**",
  "src/lib/follow.ts",
  "src/lib/company-store.ts",
  "src/hooks/use-company.ts",
  "src/components/strengths/skin-frame.tsx",
  "src/components/strengths/site-footer.tsx",
  "src/components/app-shell.tsx",
  "src/pages/home.tsx",
  "src/routes.tsx",
  "src/lib/rulebook*.ts",
  "src/hooks/use-rulebook-sync.ts",
];

const SETTINGS = "/Team Strengths Tracker/team-settings.json";
const RULEBOOK = "/Team Strengths Tracker/mordecai-rulebook.md";
// The words each Skin gives the navigation (src/lib/skins/dungeon.ts and plain-words.ts; Tactics is no glossary term).
const DUNGEON_NAV = ["Party", "Guilds", "Crawlers", "Alliances", "Tactics", "Encounters"];
const PLAIN_NAV = ["Org", "Groups", "People", "Partnerships", "Tactics", "Group exercises"];
// The look: the app's dark tokens for Dungeon, its light ones for Plain (src/index.css).
const look = (page) =>
  page.frame({ url: /\/v1\/dev\// }).evaluate(() => ({
    dark: document.documentElement.classList.contains("dark"),
    primary: getComputedStyle(document.documentElement).getPropertyValue("--primary").trim(),
    body: getComputedStyle(document.body).backgroundColor,
  }));

export async function steps({ step, check, open, partyReady, navLabels, state, waitFor, settled, shot, LOAD_MS }) {
let saved = "";
await step("Skins: switch to Plain from the picker, words and look change, the choice is saved", async () => {
  const { app, page, ctx } = await open("?variant=raw");
  await partyReady(app);
  // Dungeon, as every existing Manager has it.
  let l = await look(page);
  check(l.dark && l.primary === "oklch(.76 .15 70)", `Dungeon is dark with its amber primary (${JSON.stringify(l)})`);
  check(JSON.stringify(await navLabels(app)) === JSON.stringify(DUNGEON_NAV), `Dungeon's navigation names (${(await navLabels(app)).join(", ")})`);
  const extras = app.getByRole("switch", { name: "Dungeon extras" });
  check(await extras.isVisible(), "Dungeon extras is offered in Dungeon");

  // Gestalt's rulebook is saved in Dungeon's words.
  await waitFor(page, (s) => /Dungeon Crawler Carl/.test(s.files[RULEBOOK] || ""), "the rulebook in Dungeon's words", 15000);

  // The picker: a labelled control listing the company's Skins.
  const picker = app.getByRole("combobox", { name: "Skin" });
  check(await picker.isVisible(), "the Skin picker has the name Skin");
  check((await picker.locator("option").allInnerTexts()).join(", ") === "Dungeon, Plain", "it lists Microsoft's Skins: Dungeon and Plain");
  await picker.selectOption({ label: "Plain" });
  await app.getByRole("heading", { name: "Org overview", level: 1 }).waitFor({ timeout: LOAD_MS });
  await settled(page);

  // Words: the navigation, the top bar and the Party overview.
  check(JSON.stringify(await navLabels(app)) === JSON.stringify(PLAIN_NAV), `Plain's navigation names (${(await navLabels(app)).join(", ")})`);
  const header = await app.getByRole("banner").innerText();
  check(/\bOrg\b/.test(header) && !/\bParty\b/.test(header), `the top bar names the open page in Plain words (${header.replace(/\s+/g, " ").slice(0, 120)})`);
  const hero = app.locator("section[aria-labelledby=hero-heading]");
  check(await hero.getByRole("heading", { name: "Org strengths" }).isVisible(), "the overview's strengths heading is Plain's");
  const stats = await hero.locator("dl").innerText();
  check(/People/.test(stats) && /Active growth goals/.test(stats) && !/Crawlers|quests/i.test(stats), `its counts use Plain words (${stats.replace(/\s+/g, " ")})`);
  check(await app.getByRole("heading", { name: "Growth goal log" }).isVisible(), "the Quest log is the Growth goal log");
  check(!(await app.getByRole("heading", { name: "Party overview" }).count()), "no Party overview heading left");

  // Look: light, with Plain's primary.
  l = await look(page);
  check(!l.dark && l.primary === "oklch(.509 .11 70)" && /^(oklch\(1 0 0\)|rgb\(255, 255, 255\))$/.test(l.body), `Plain is light (${JSON.stringify(l)})`);
  // No flourishes, so no Dungeon extras to switch.
  check(!(await extras.count()), "Dungeon extras isn't offered in Plain");
  check((await picker.inputValue()) === "plain", "the picker shows Plain");

  // Saved to the settings file, the rest of it kept.
  await waitFor(page, (s) => JSON.parse(s.files[SETTINGS] || "{}").skin === "plain", "the Skin choice in the settings file", 15000);
  saved = (await state(page)).files[SETTINGS];
  const settings = JSON.parse(saved);
  check(settings.skin === "plain" && settings.introCompleted === "2026-10-01" && !!settings.company?.site, "the choice is written to the settings file, the rest kept");

  // Gestalt's rulebook is saved again, in Plain's words, so Gestalt speaks Plain too.
  await waitFor(page, (s) => /in plain, everyday words/.test(s.files[RULEBOOK] || ""), "the rulebook rewritten in Plain's words", 15000);
  const rulebook = (await state(page)).files[RULEBOOK];
  check(/^## Work scenarios$/m.test(rulebook) && !/Dungeon Crawler Carl|^## Boss Rooms$/m.test(rulebook), "Gestalt's rulebook is rewritten in Plain's words");

  // Keyboard and screen-reader names in Plain: every tab has a name, and Enter on one opens it.
  const people = app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "People", exact: true });
  await people.focus();
  await page.keyboard.press("Enter");
  await app.getByRole("heading", { level: 1 }).filter({ hasNotText: "Org overview" }).first().waitFor({ timeout: LOAD_MS });
  check(/\/people$/.test(await app.locator("body").evaluate(() => location.pathname)), "Enter on the People tab opens it");
  await page.setViewportSize({ width: 390, height: 900 });
  await shot(page, "skins-plain-390");
  await ctx.close();
});

await step("Skins: a reload keeps Plain, and switching back brings Dungeon and its extras", async () => {
  check(!!saved, "the first step saved a settings file");
  const { app, page, ctx } = await open("?variant=raw", { files: { [SETTINGS]: saved } });
  await app.getByRole("heading", { name: "Org overview", level: 1 }).waitFor({ timeout: LOAD_MS });
  await settled(page);
  check(!(await look(page)).dark, "the next start is Plain, light");
  const picker = app.getByRole("combobox", { name: "Skin" });
  check((await picker.inputValue()) === "plain", "and the picker shows Plain");
  await shot(page, "skins-plain-1280");

  // The picker takes keyboard focus like any form control.
  await picker.focus();
  check(await picker.evaluate((el) => el === document.activeElement), "the picker takes keyboard focus");
  await picker.selectOption({ label: "Dungeon" });
  await partyReady(app);
  await settled(page);
  const l = await look(page);
  check(l.dark && l.primary === "oklch(.76 .15 70)", "back on Dungeon, dark again");
  check(JSON.stringify(await navLabels(app)) === JSON.stringify(DUNGEON_NAV), "with Dungeon's navigation names");
  check(await app.getByRole("switch", { name: "Dungeon extras" }).isVisible(), "and Dungeon extras offered again");
  await waitFor(page, (s) => JSON.parse(s.files[SETTINGS] || "{}").skin === "dungeon", "Dungeon in the settings file", 15000);
  check(true, "the settings file says Dungeon");
  await ctx.close();
});

await step("Skins: a company that allows only Plain offers no picker and no Dungeon extras", async () => {
  const { app, page, ctx } = await open("?variant=raw&company=test-company");
  await app.getByRole("heading", { name: "Org overview", level: 1 }).waitFor({ timeout: LOAD_MS });
  await settled(page);
  check(!(await look(page)).dark, "the test company's Managers start on Plain, its default");
  check(!(await app.getByRole("combobox", { name: "Skin" }).count()), "with one Skin, there is nothing to pick");
  check(!(await app.getByRole("switch", { name: "Dungeon extras" }).count()), "and no Dungeon extras");
  await ctx.close();
});
}
