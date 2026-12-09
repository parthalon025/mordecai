// The Manager's Skin journey: open the Skin picker, switch to Plain, and the top bar, the navigation and
// the Party overview change words and look; the choice is written to the settings file and a reload keeps
// it; Dungeon extras is offered only in a Skin with flourishes; keyboard and screen-reader names work in
// both Skins. The company file decides what the picker offers (its allowed Skins, plus Plain) and where a
// Skin it stops allowing falls back to (its default), and a Skin of its own is offered, picked and shown like
// the app's. Rule edges (which words, which Skins, the fallback, the settings file round trip, the one Skin
// check) live in tests/gen/skin.ts, tests/gen/company-store.ts and tests/gen/company-model.ts; this proves
// they reach the screen and the file.
import fs from "node:fs";
import path from "node:path";
import { APP_VERSION } from "../harness.mjs";
import { loadSkins } from "../../wording/skin-registry.mjs";
import { HARBOR_PRIMARY, HARBOR_WORDS, harborSkin } from "../../fixtures/company/harbor-skin.mjs";

const { PLAIN } = await loadSkins();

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
  "src/lib/skin-check.ts",
  "src/lib/skin-notice.ts",
  "src/components/strengths/notice-line.tsx",
  "src/lib/company-model/company-file.ts",
];

const SETTINGS = "/Team Strengths Tracker/team-settings.json";
const RULEBOOK = "/Team Strengths Tracker/mordecai-rulebook.md";
// Where the harness's mocked SharePoint serves the Manager's company file (tests/e2e/harness.mjs COMPANY_LOCATIONS),
// which the default settings record.
const MICROSOFT = { site: "https://microsoft.sharepoint.com/sites/mordecai", path: "/Shared Documents/microsoft.company.json" };
const KEY = `${MICROSOFT.site}|${MICROSOFT.path}`;
// The words each Skin gives the navigation (src/lib/skins/dungeon/index.ts and plain-words.ts; Tactics is no glossary term).
const DUNGEON_NAV = ["Party", "Guilds", "Crawlers", "Alliances", "Tactics", "Encounters"];
const PLAIN_NAV = ["Org", "Groups", "People", "Partnerships", "Tactics", "Group exercises"];
// Harbor, a company's own Skin (tests/fixtures/company/harbor-skin.mjs): its own words for the first three, Plain's for the rest.
const HARBOR_NAV = [HARBOR_WORDS.party.one, HARBOR_WORDS.guild.many, HARBOR_WORDS.crawler.many, ...PLAIN_NAV.slice(3)];
// partyReady knows the registered Skins' overview headings; Harbor is registered nowhere.
const CREW_OVERVIEW = `${HARBOR_WORDS.party.one} overview`;
// The look: the app's dark tokens for Dungeon, its light ones for Plain (src/index.css).
const look = (page) =>
  page.frame({ url: /\/v1\/dev\// }).evaluate(() => ({
    dark: document.documentElement.classList.contains("dark"),
    primary: getComputedStyle(document.documentElement).getPropertyValue("--primary").trim(),
    body: getComputedStyle(document.body).backgroundColor,
  }));

export async function steps({ step, check, open, partyReady, navLabels, state, waitFor, settled, shot, APP, LOAD_MS }) {
// Microsoft's company file with other allowed Skins and default, as the Company admin would save it.
const allowing = (allowedSkins, defaultSkin) => {
  const file = JSON.parse(fs.readFileSync(path.join(APP, "docs/specs/companies/microsoft.company.json"), "utf8"));
  return JSON.stringify({ ...file, allowedSkins, defaultSkin }, null, 2);
};
/** The lucide name of the icon in the top bar's logo, from its class ("swords" for lucide-swords). */
const logoIcon = async (app) => /\blucide-([\w-]+)/.exec((await app.getByRole("banner").locator("button").first().locator("svg").first().getAttribute("class")) ?? "")?.[1] ?? "none";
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
  check((await logoIcon(app)) === "swords", `Dungeon's top bar logo is crossed swords (${await logoIcon(app)})`);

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
  const footer = app.getByRole("contentinfo");
  check(await footer.getByRole("link", { name: "Handbook", exact: true }).isVisible() && !/Player's handbook/.test(await footer.innerText()), "the footer's handbook link is Plain's Handbook");

  check((await logoIcon(app)) === "briefcase", `Plain's top bar logo is a briefcase (${await logoIcon(app)})`);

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

await step("Skins: the picker lists only the company's allowed Skins, plus Plain", async () => {
  // The company file lists only Dungeon; Plain is always allowed.
  const { app, ctx } = await open("?variant=raw", { sharePoint: { [KEY]: allowing(["dungeon"], "dungeon") } });
  await partyReady(app);
  const picker = app.getByRole("combobox", { name: "Skin" });
  await picker.waitFor({ timeout: LOAD_MS });
  const options = (await picker.locator("option").allInnerTexts()).join(", ");
  check(options === "Dungeon, Plain", `the picker lists Dungeon, the one Skin the file allows, and Plain (${options})`);
  check((await picker.inputValue()) === "dungeon", "and starts on the company's default, Dungeon");
  await ctx.close();
});

await step("Skins: a Skin the company stops allowing falls back to the company default", async () => {
  // The Manager picked Dungeon earlier; the company file now allows only Plain, its default.
  const settings = JSON.stringify({ introCompleted: "2026-10-01", company: MICROSOFT, seenVersion: APP_VERSION, skin: "dungeon" });
  const { app, page, ctx } = await open("?variant=raw", { files: { [SETTINGS]: settings }, sharePoint: { [KEY]: allowing(["plain"], "plain") } });
  await app.getByRole("heading", { name: "Org overview", level: 1 }).waitFor({ timeout: LOAD_MS });
  await settled(page);
  check(!(await look(page)).dark, "the Manager starts on the company's default, Plain, light");
  check(JSON.stringify(await navLabels(app)) === JSON.stringify(PLAIN_NAV), `with Plain's navigation names (${(await navLabels(app)).join(", ")})`);
  check(!(await app.getByRole("combobox", { name: "Skin" }).count()), "Dungeon isn't on offer, so there is nothing to pick");
  check(!(await app.getByRole("switch", { name: "Dungeon extras" }).count()), "and no Dungeon extras");
  check(JSON.parse((await state(page)).files[SETTINGS]).skin === "dungeon", "the Manager's saved choice is kept in the settings file");
  await ctx.close();
});

await step("Skins: a company's own Skin is offered, picked and shown, and a reload keeps it", async () => {
  // Microsoft's file with Harbor, the company's own Skin, allowed beside Dungeon.
  const file = JSON.parse(fs.readFileSync(path.join(APP, "docs/specs/companies/microsoft.company.json"), "utf8"));
  const sharePoint = { [KEY]: JSON.stringify({ ...file, allowedSkins: ["dungeon", "harbor"], skins: [harborSkin(PLAIN)] }, null, 2) };
  const { app, page, ctx } = await open("?variant=raw", { sharePoint });
  await partyReady(app);
  const picker = app.getByRole("combobox", { name: "Skin" });
  const options = (await picker.locator("option").allInnerTexts()).join(", ");
  check(options === "Dungeon, Harbor, Plain", `the picker lists the company's own Skin among the app's (${options})`);
  await picker.selectOption({ label: "Harbor" });
  await app.getByRole("heading", { name: CREW_OVERVIEW, level: 1 }).waitFor({ timeout: LOAD_MS });
  await settled(page);
  check(JSON.stringify(await navLabels(app)) === JSON.stringify(HARBOR_NAV), `Harbor's navigation names (${(await navLabels(app)).join(", ")})`);
  const l = await look(page);
  check(l.dark && l.primary === HARBOR_PRIMARY, `Harbor's look: dark, with its own primary (${JSON.stringify(l)})`);
  check((await logoIcon(app)) === "flag", `Harbor's top bar logo is its own icon (${await logoIcon(app)})`);
  check(!(await app.getByRole("switch", { name: "Dungeon extras" }).count()), "a Skin without flourishes offers no extras");
  await waitFor(page, (s) => JSON.parse(s.files[SETTINGS] || "{}").skin === "harbor", "Harbor in the settings file", 15000);
  const settings = (await state(page)).files[SETTINGS];
  check(JSON.parse(settings).skin === "harbor", "the choice is written to the settings file by the Skin's id");
  await page.setViewportSize({ width: 390, height: 900 });
  await shot(page, "skins-harbor-390");
  await ctx.close();

  // The next start keeps it.
  const again = await open("?variant=raw", { files: { [SETTINGS]: settings }, sharePoint });
  await again.app.getByRole("heading", { name: CREW_OVERVIEW, level: 1 }).waitFor({ timeout: LOAD_MS });
  await settled(again.page);
  const l2 = await look(again.page);
  check(l2.dark && l2.primary === HARBOR_PRIMARY, "a reload starts on Harbor, its look included");
  check((await again.app.getByRole("combobox", { name: "Skin" }).inputValue()) === "harbor", "and the picker shows Harbor");
  await again.ctx.close();
});

await step("Skins: a company Skin the app left out is named in a notice that says to ask the Company admin", async () => {
  // Harbor is allowed but out of date (the app has added a word to Skins since the file was written), so the
  // Manager keeps the company's model and is on Dungeon, the company's default, with no Harbor to pick.
  const file = JSON.parse(fs.readFileSync(path.join(APP, "docs/specs/companies/microsoft.company.json"), "utf8"));
  const outdated = harborSkin(PLAIN);
  delete outdated.words.party;
  const serve = (skins, allowedSkins) => ({ [KEY]: JSON.stringify({ ...file, allowedSkins, skins }, null, 2) });
  const { app, page, ctx } = await open("?variant=raw", { sharePoint: serve([outdated], ["dungeon", "harbor"]) });
  await partyReady(app);
  const line = app.locator("p", { hasText: /^Your company's Skins? .* (is|are) out of date/ });
  await line.waitFor({ timeout: 15000 });
  const text = await line.innerText();
  check(
    text === `Your company's Skin "Harbor" is out of date or has a problem, so Mordecai left it out. You're on Dungeon. Ask your Company admin to update it.`,
    `names the Skin, the Skin the Manager is on, and who to ask (${text})`,
  );
  check(!/\bteams?\b/i.test(text), "and never says team");
  check(!(await app.getByRole("dialog").count()), "a line on the page, not a pop-up");
  check((await app.getByRole("combobox", { name: "Skin" }).locator("option").allInnerTexts()).join(", ") === "Dungeon, Plain", "Harbor isn't on offer in the picker");
  await shot(page, "skins-left-out-notice");

  // Never on a shared screen.
  await app.getByRole("button", { name: "Presenting" }).click();
  await line.waitFor({ state: "detached", timeout: 5000 });
  check(!(await line.count()), "hidden while Presenting");
  await app.getByRole("button", { name: "Presenting" }).click();
  await app.getByRole("button", { name: "Show private sections" }).click();
  await line.waitFor({ timeout: 5000 });
  check(await line.isVisible(), "back once Presenting is off");

  // Dismissed, it stays away for this Skin in this version of the file, through a reload.
  await app.getByRole("button", { name: 'Dismiss the notice about the Skin "Harbor"' }).click();
  await line.waitFor({ state: "detached", timeout: 5000 });
  const kept = await app.locator("html").evaluate(() => JSON.parse(localStorage.getItem("mordecai.skinNoticeDismissed") || "[]"));
  check(kept.length === 1 && /^[0-9a-f]{8}:harbor$/.test(kept[0]), `dismissing remembers the Skin and the file version (${JSON.stringify(kept)})`);
  await page.reload();
  await partyReady(app);
  await settled(page);
  check(!(await line.count()), "a reload keeps it dismissed");

  // The Company admin changes the file and another Skin is left out too: the notice returns, naming both.
  const tide = { ...structuredClone(outdated), id: "tide", name: "Tide" };
  await ctx.addInitScript((files) => { window.__e2eSharePoint = files; }, serve([outdated, tide], ["dungeon", "harbor", "tide"]));
  await page.reload();
  await partyReady(app);
  const again = app.locator("p", { hasText: /^Your company's Skins "Harbor" and "Tide" are out of date or have a problem/ });
  await again.waitFor({ timeout: 15000 });
  check((await again.innerText()).endsWith("Ask your Company admin to update them."), "a changed file, with a different Skin left out, tells again");

  // The Company admin brings them up to date: nothing to tell.
  await ctx.addInitScript((files) => { window.__e2eSharePoint = files; }, serve([harborSkin(PLAIN)], ["dungeon", "harbor"]));
  await page.reload();
  await partyReady(app);
  await settled(page);
  check(!(await app.locator("p", { hasText: /is out of date or has a problem|are out of date or have a problem/ }).count()), "a Skin that is in order is never reported");
  await ctx.close();
});
}
