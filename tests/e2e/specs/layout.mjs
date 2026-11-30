import { frameText } from "./_boss.mjs";

export const covers = [
  "src/components/strengths/disclosure.tsx",
  "src/lib/disclosure.ts",
  "src/components/page-section.tsx",
  "src/lib/presenting.ts",
  "src/lib/layout.ts",
  "src/index.css",
  "src/components/ui/**",
  "src/hooks/use-mobile.ts",
];

export async function steps({ step, check, open, partyReady, state, settled, shot, LOAD_MS }) {
await step("Progressive disclosure: secondary sections start closed, summarize, open on demand and remember", async () => {
  const { app, page, ctx } = await open("?variant=raw&loot=1&deep=1&cal=1&meAs=avery", { collapsed: true });
  await partyReady(app);
  const toggle = (name) => app.getByRole("heading", { name, exact: false }).getByRole("button").first();
  const expanded = async (name) => (await toggle(name).getAttribute("aria-expanded")) === "true";
  // Party: the four working panels start closed, each with a summary
  await app.locator("#this-week").waitFor({ timeout: 20000 });
  for (const [name, id] of [["This week", "this-week"], ["Loot boxes", "loot"], ["Lead this week", "lead-this-week"], ["Connect season", "connect-season"]]) {
    await app.locator(`#${id}`).waitFor({ timeout: 20000 });
    check(!(await expanded(name)), `${name} starts closed`);
    check(!(await app.locator(`#${id}-panel`).isVisible()), `${name} content is hidden`);
  }
  await app.locator("#loot").getByText(/5 new: 2 Legendary · 1 Gold · 2 Silver/).waitFor({ timeout: 20000 });
  check(true, "loot summary shows counts by rarity");
  check(/Do now \d/.test(await app.locator("#this-week").innerText()) && (await app.locator("#this-week").getByText(/^Next: /).isVisible()), "This week summary shows counts and what's next");
  check(/moves for the week\. Lightest principle/.test(await app.locator("#lead-this-week").innerText()), "Lead this week summary");
  check(/Still to prep|Everyone's ready/.test(await app.locator("#connect-season").innerText()), "Connect season summary");
  check(await app.locator("#loot").getByRole("button", { name: "Check for loot" }).isVisible(), "actions stay available while closed");
  // The report stays open, so PDFs stay complete
  check(await app.getByRole("heading", { name: "Party insights" }).isVisible() && (await app.getByRole("heading", { name: /Party alliance synergies/ }).isVisible()), "the strengths report stays open");
  // Keyboard: Enter on the heading button opens it
  await toggle("This week").focus();
  await page.keyboard.press("Enter");
  check(await expanded("This week") && (await app.locator("#this-week-panel").isVisible()), "Enter opens a section");
  // A link to a section opens it
  const lootLink = app.locator("#this-week").getByRole("link", { name: /Open 5 loot boxes from Gestalt/ });
  if (!(await lootLink.isVisible())) await app.locator("#this-week").getByRole("button", { name: /^Show all/ }).click();
  await lootLink.click();
  await app.locator("#loot-panel").waitFor({ state: "visible", timeout: 10000 });
  check(await expanded("Loot boxes"), "a link to Loot opens it");
  // Remembered after a reload
  await page.reload();
  await partyReady(app);
  await app.locator("#this-week").waitFor({ timeout: 20000 });
  check(await expanded("This week") && (await expanded("Loot boxes")) && !(await expanded("Lead this week")), "choices are remembered");
  // Open all and close all
  await app.getByRole("button", { name: "Open all" }).click();
  check((await expanded("Lead this week")) && (await expanded("Connect season")), "Open all");
  await app.getByRole("button", { name: "Close all" }).click();
  check(!(await expanded("This week")) && !(await expanded("Loot boxes")), "Close all");

  // Crawler sheet: the core stays open, the long tail starts closed
  await app.getByRole("link", { name: /^Priya Shah/ }).first().click();
  await app.getByRole("heading", { name: "Priya Shah", level: 1 }).waitFor({ timeout: LOAD_MS });
  await settled(page);
  for (const id of ["lens", "notes", "recognize", "log", "loot-grow", "loot-duel", "combos"]) {
    await app.locator(`#${id}`).waitFor({ timeout: 20000 });
    check((await app.locator(`#${id}`).getByRole("button", { expanded: false }).count()) >= 1 && !(await app.locator(`#${id}-panel`).isVisible()), `${id} starts closed on the sheet`);
  }
  check(/duels? logged · last/.test(await app.locator("#notes").innerText()), "duel log summary");
  check(/Last recognized|Not recognized yet/.test(await app.locator("#recognize").innerText()), "recognition summary");
  check(/This Connect period: /.test(await app.locator("#log").innerText()), "campaign log summary");
  check(/Best with /.test(await app.locator("#combos").innerText()), "combos summary");
  check(await app.getByRole("heading", { name: /Duel prep/ }).isVisible() && (await app.getByRole("heading", { name: /Crawler stats/ }).isVisible()), "duel prep and stats stay open");
  await app.locator("#notes").getByRole("button", { name: "Log a duel (1:1)" }).click();
  await app.locator("#notes-panel").waitFor({ state: "visible", timeout: 10000 });
  check(true, "Log a duel opens the duel log with the form");

  // Alliances: the strongest three, then the rest
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /^Alliances/ }).click();
  await app.getByRole("heading", { name: "Alliances", level: 1 }).waitFor({ timeout: LOAD_MS });
  const pairs = app.locator("section[aria-labelledby=pairs-heading] > ul > li");
  check((await pairs.count()) === 3, "three suggested alliances at first");
  await app.getByRole("button", { name: /Show all \d+ suggestions/ }).click();
  check((await pairs.count()) >= 4, "show all suggestions");

  // Handbook: reference sections closed; a link to versions opens it
  await app.getByRole("contentinfo").getByRole("link", { name: "Player's handbook" }).click();
  await app.getByRole("heading", { name: "Player's handbook", level: 1 }).waitFor({ timeout: LOAD_MS });
  check(!(await expanded("Glossary")) && /terms, from Party/.test(await app.locator("#glossary").innerText()), "glossary closed with a summary");
  check(await app.getByRole("heading", { name: "The campaign loop" }).isVisible(), "the campaign loop stays open");
  await app.getByRole("contentinfo").getByRole("button", { name: "What's new" }).click();
  const dlg = app.getByRole("dialog", { name: "What's new in Mordecai" });
  await dlg.getByRole("button", { name: "Player's handbook" }).click();
  await app.locator("#versions-panel").waitFor({ state: "visible", timeout: 10000 });
  check(true, "What's new links straight into the version history, open");
  await ctx.close();
});

await step("Dark mode and mobile layouts render", async () => {
  const d = await open("?variant=raw", { dark: true });
  await partyReady(d.app);
  await shot(d.page, "05-team-dark");
  await d.app.getByRole("table", { name: /CliftonStrengths rank/ }).getByRole("link", { name: "Elena Ruiz" }).click();
  await d.app.getByRole("heading", { name: "Elena Ruiz", level: 1 }).waitFor({ timeout: LOAD_MS });
  await shot(d.page, "06-person-dark");
  await d.ctx.close();
  const m = await open("?variant=raw", { viewport: { width: 390, height: 844 } });
  await partyReady(m.app);
  await settled(m.page);
  const frame = m.page.frame({ url: /\/v1\/dev\// });
  const overflow = await frame.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(overflow <= 1, `no page-level horizontal overflow on mobile (${overflow}px)`);
  await shot(m.page, "07-team-mobile");
  await m.ctx.close();
});

await step("Presenting mode hides private sections", async () => {
  const p = await open("?notes=1&route=" + encodeURIComponent("people/Avery%20Brooks"));
  await p.app.getByRole("heading", { name: "Avery Brooks", level: 1 }).waitFor({ timeout: LOAD_MS });
  await p.app.getByText("SECRET-NOTE-TEXT").first().waitFor({ timeout: 20000 });
  const toggle = p.app.getByRole("button", { name: "Presenting" });
  check((await toggle.getAttribute("aria-pressed")) === "false", "off by default");
  await toggle.click();
  await p.app.getByText(/Presenting mode is on/).waitFor();
  check((await toggle.getAttribute("aria-pressed")) === "true", "pressed state announced");
  await settled(p.page);
  const t = await frameText(p.page);
  check(!t.includes("SECRET-NOTE-TEXT"), "private note text is not in the page");
  check(/Hidden while presenting/i.test(t), "placeholder shows");
  await shot(p.page, "39-presenting");
  await toggle.click();
  await p.app.getByRole("button", { name: "Show private sections" }).click();
  await p.app.getByText("SECRET-NOTE-TEXT").first().waitFor({ timeout: 10000 });
  check(true, "content returns when turned off");
  await p.ctx.close();
});

await step("Top bar: open page named, others icons with a floating label", async () => {
  const t = await open("?variant=raw");
  await partyReady(t.app);
  const nav = t.app.getByRole("navigation", { name: "Main" });
  const party = nav.getByRole("link", { name: /^Party/ });
  check(/Party/.test(await party.innerText()), "open page shows its name");
  const tactics = nav.getByRole("link", { name: "Tactics" });
  check(!(await tactics.innerText()).trim(), "other pages show only the icon");
  const boxes = async () => Promise.all(["Guilds", "Crawlers", "Alliances", "Tactics", "Encounters"].map(async (n) => (await nav.getByRole("link", { name: new RegExp(`^${n}`) }).boundingBox()).x));
  const before = await boxes();
  // Hover pill: the hovered tab's pill slides out over its neighbours; only that one shows.
  const shownPills = async () => nav.locator("[data-nav-pill]").evaluateAll((els) => els.filter((e) => getComputedStyle(e).opacity === "1").map((e) => e.textContent.trim()));
  for (const n of ["Guilds", "Crawlers", "Alliances", "Tactics", "Encounters"]) {
    await nav.getByRole("link", { name: new RegExp(`^${n}`) }).hover({ position: { x: 6, y: 8 } });
    await settled(t.page);
    const shown = await shownPills();
    check(shown.length === 1 && shown[0].startsWith(n), `sliding across: ${n} pill shows alone (${shown.join("/")})`);
  }
  await nav.getByRole("link", { name: "Tactics" }).hover({ position: { x: 6, y: 8 } });
  await settled(t.page);
  const after = await boxes();
  check(before.every((x, i) => Math.abs(x - after[i]) < 0.5), "hovering never moves the other tabs");
  await shot(t.page, "47-top-bar");
  await nav.getByRole("link", { name: "Tactics" }).click();
  await t.app.getByRole("heading", { name: "Tactics", level: 1 }).waitFor({ timeout: LOAD_MS });
  check(/Tactics/.test(await nav.getByRole("link", { name: "Tactics" }).innerText()), "the page you open gets its name");
  await nav.getByRole("link", { name: /^Encounters/ }).click();
  await t.app.getByRole("tab", { name: "Boss Rooms (scenario voting)", selected: true }).waitFor({ timeout: 15000 });
  check(true, "Encounters opens on Boss Rooms");
  await t.ctx.close();
});
}
