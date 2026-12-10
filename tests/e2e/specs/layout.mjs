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
  "src/lib/company-model/**",
  "src/lib/party-overview.ts",
  "src/lib/crawler-sheet.ts",
  "src/components/strengths/leadership.tsx",
  "src/pages/handbook.tsx",
  "src/components/strengths/wrapping-tabs.tsx",
  "src/pages/tactics.tsx",
  "src/pages/encounters.tsx",
];

export async function steps({ step, check, open, partyReady, state, settled, shot, LOAD_MS, OUT }) {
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
  check(await app.locator("#loot").getByRole("button", { name: "Check for loot boxes" }).isVisible(), "actions stay available while closed");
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

await step("Leadership principles follow the company file at 390, 900 and 1280: no overflow, no empty columns, strongest three first", async () => {
  // Microsoft's three Principles, the test company's five (one flat) and sixteen flat Principles.
  const companies = [
    { name: "microsoft", query: "", count: 3, handbook: "Player's handbook" },
    { name: "test-company", query: "&company=test-company", count: 5, handbook: "Handbook" },
    { name: "sixteen-principles", query: "&company=sixteen-principles", count: 16, handbook: "Handbook" },
  ];
  // A Principle item reads "<label> · <pct>%" on the Party; the share is the strength the order follows.
  const pctOf = (t) => Number(/· (\d+)%/.exec(t)?.[1] ?? NaN);
  const frameOf = (page) => page.frame({ url: /\/v1\/dev\// });
  /** Overflow past the viewport (of the whole page, or of one section), and for each list the grid's columns against the columns its items fill. */
  const measure = (page, lists, scope) =>
    frameOf(page).evaluate(([labels, scope]) => ({
      overflow: scope
        ? Math.max(0, Math.round(document.querySelector(scope).getBoundingClientRect().right - document.documentElement.clientWidth), document.querySelector(scope).scrollWidth - document.querySelector(scope).clientWidth)
        : document.documentElement.scrollWidth - document.documentElement.clientWidth,
      grids: labels.map((label) => {
        const ul = document.querySelector(`ul[aria-label="${label}"]`);
        if (!ul) return { label, missing: true };
        const cols = getComputedStyle(ul).gridTemplateColumns.split(" ").filter(Boolean).length;
        const filled = new Set([...ul.children].map((li) => Math.round(li.getBoundingClientRect().left))).size;
        const wide = [...ul.querySelectorAll("*")].some((e) => e.scrollWidth - e.clientWidth > 1 && getComputedStyle(e).overflowX === "visible" && e.getBoundingClientRect().right > ul.getBoundingClientRect().right + 1);
        return { label, cols, filled, wide };
      }),
    }), [lists, scope]);
  // scope: measure one section's overflow instead of the page's.
  const atWidths = async (page, lists, what, scope = "") => {
    for (const width of [390, 900, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await settled(page);
      const m = await measure(page, lists, scope);
      check(m.overflow <= 1, `${what} at ${width}: no horizontal overflow (${m.overflow}px)`);
      for (const g of m.grids) check(!g.missing && g.cols === g.filled && !g.wide, `${what} at ${width}: "${g.label}" fills each of its ${g.cols} column(s) (${g.filled})`);
    }
  };
  for (const c of companies) {
    const { app, page, ctx } = await open(`?variant=raw${c.query}`);
    await partyReady(app);
    const party = app.getByRole("list", { name: "Leadership principles", exact: true });
    await party.waitFor({ timeout: LOAD_MS });
    const items = party.locator(":scope > li");
    const more = app.getByRole("button", { name: `Show ${c.count - 3} more principles` });
    if (c.count > 3) {
      check((await items.count()) === 3, `${c.name}: the Party shows three Principles first`);
      check(await more.isVisible(), `${c.name}: the other ${c.count - 3} are on expand`);
      const firstPcts = (await items.allInnerTexts()).map(pctOf);
      await more.click();
      check((await items.count()) === c.count, `${c.name}: expanding shows all ${c.count}`);
      const restPcts = (await items.allInnerTexts()).slice(3).map(pctOf);
      check(Math.min(...firstPcts) >= Math.max(...restPcts), `${c.name}: the three first are the Party's strongest (${firstPcts} then ${restPcts})`);
    } else {
      check((await items.count()) === c.count && !(await app.getByRole("button", { name: /more principles/ }).count()), `${c.name}: every Principle shows, nothing on expand`);
    }
    await atWidths(page, ["Leadership principles"], `${c.name} Party`);
    // Screenshots on a tall page, so nothing scrolls: Microsoft's are compared with the screens before company files.
    const tall = async () => { await page.setViewportSize({ width: 1280, height: 4200 }); await settled(page); };
    await tall();
    await app.locator("#lead-this-week").screenshot({ path: `${OUT}/principles-party-${c.name}.png` });
    // One Crawler: their three strongest Principles first, then the rest on expand.
    await app.getByRole("link", { name: /^Priya Shah/ }).first().click();
    const lead = app.locator("section[aria-labelledby=mcc-heading]");
    await lead.waitFor({ timeout: LOAD_MS });
    const mine = lead.getByRole("list", { name: "Priya's principles" });
    if (c.count > 3) {
      const rows = mine.locator(":scope > li");
      check((await rows.count()) === 3, `${c.name}: Priya's three strongest Principles first`);
      const strongest = (await lead.getByText(/^Strongest principle:/).innerText()).replace(/^Strongest principle:\s*/, "").trim();
      check((await rows.first().innerText()).toLowerCase().startsWith(strongest.toLowerCase()), `${c.name}: her Strongest principle (${strongest}) leads`);
      await lead.getByRole("button", { name: `Show ${c.count - 3} more principles` }).click();
      check((await rows.count()) === c.count, `${c.name}: expanding shows all ${c.count} of hers`);
      await atWidths(page, ["Priya's principles"], `${c.name} Lead Priya`, "section[aria-labelledby=mcc-heading]");
    } else {
      check(!(await mine.count()), `${c.name}: Lead Priya keeps its Proficiency chips`);
      await atWidths(page, [], `${c.name} Lead Priya`, "section[aria-labelledby=mcc-heading]");
    }
    await tall();
    await lead.screenshot({ path: `${OUT}/principles-person-${c.name}.png` });
    // The handbook lists every Principle, each with its Proficiencies or, when flat, its Themes.
    // The handbook's name is the company's default Skin's: Dungeon's under Microsoft's file, Plain's under the others.
    await app.getByRole("contentinfo").getByRole("link", { name: c.handbook, exact: true }).click();
    await app.getByRole("heading", { name: c.handbook, level: 1 }).waitFor({ timeout: LOAD_MS });
    const book = app.getByRole("list", { name: "Principles and what carries them" });
    check((await book.locator(":scope > li").count()) === c.count, `${c.name}: the handbook lists all ${c.count} Principles`);
    await atWidths(page, ["Principles and what carries them"], `${c.name} handbook`);
    await tall();
    await book.screenshot({ path: `${OUT}/principles-handbook-${c.name}.png` });
    await ctx.close();
  }
});

await step("Tabs wrap without covering the page on Tactics and Encounters at 390, 900 and 1280", async () => {
  const frameOf = (page) => page.frame({ url: /\/v1\/dev\// });
  // Every tab against the tab row's box, the row against the content card (the open tab's parent), and the page's width.
  const measure = (page) =>
    frameOf(page).evaluate(() => {
      const list = document.querySelector("[role=tablist]");
      const tabs = [...list.querySelectorAll("[role=tab]")].map((t) => ({ name: t.textContent.trim(), r: t.getBoundingClientRect() }));
      const row = list.getBoundingClientRect();
      const card = document.querySelector("[role=tabpanel]").parentElement.getBoundingClientRect();
      return {
        spill: tabs.filter(({ r }) => r.top < row.top - 0.5 || r.bottom > row.bottom + 0.5 || r.left < row.left - 0.5 || r.right > row.right + 0.5).map((t) => t.name),
        rows: new Set(tabs.map(({ r }) => Math.round(r.top))).size,
        rowBottom: Math.round(Math.max(row.bottom, ...tabs.map(({ r }) => r.bottom))),
        cardTop: Math.round(card.top),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
  const checkTabs = async (page, what) => {
    await settled(page);
    const m = await measure(page);
    check(m.spill.length === 0, `${what}: every tab lies inside the tab row (${m.spill.join(", ")} spill out)`);
    check(m.rowBottom <= m.cardTop, `${what}: the content starts below the last row of tabs (${m.rows} row(s) end at ${m.rowBottom}px, content at ${m.cardTop}px)`);
    check(m.overflow <= 1, `${what}: no sideways overflow (${m.overflow}px)`);
  };
  const tap = async (app, name, what) => {
    // A tab under the content card can't take the click: Playwright finds the card in the way and gives up.
    const tapped = await app.getByRole("tab", { name, exact: true }).click({ timeout: 5000 }).then(() => "", (e) => e.message.split("\n")[0]);
    const opened = !tapped && (await app.getByRole("tab", { name, exact: true, selected: true }).waitFor({ timeout: 5000 }).then(() => true, () => false));
    check(opened, `${what}: "${name}" can be tapped and opens${tapped ? ` (${tapped})` : ""}`);
  };
  const pages = [
    { route: "tactics", skin: "", taps: ["Your leadership", "New crawler"] },
    { route: "encounters", skin: "", taps: ["Battle kit (meetings)"] },
    // Plain's Encounters tab names fit on one row at 390, so Plain is checked on Tactics.
    { route: "tactics", skin: "&skin=plain", taps: ["New person"] },
  ];
  for (const pg of pages) {
    const where = `${pg.route}${pg.skin ? " (Plain)" : ""}`;
    const { app, page, ctx } = await open(`?variant=raw&route=${pg.route}${pg.skin}`, { viewport: { width: 390, height: 844 } });
    await app.getByRole("tablist").waitFor({ timeout: LOAD_MS });
    await checkTabs(page, `${where} at 390`);
    for (const name of pg.taps) {
      await tap(app, name, `${where} at 390`);
      await checkTabs(page, `${where} at 390 with "${name}" open`);
    }
    if (!pg.skin) {
      await shot(page, `tabs-${pg.route}-390`);
      for (const width of [900, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await checkTabs(page, `${where} at ${width}`);
        await shot(page, `tabs-${pg.route}-${width}`);
      }
    }
    await ctx.close();
  }
});
}
