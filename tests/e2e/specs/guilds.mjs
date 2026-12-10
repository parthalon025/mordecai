import path from "node:path";

export const covers = [
  "src/lib/guild-data.ts",
  "src/pages/guilds.tsx",
  "src/lib/guilds.ts",
  "src/lib/guilds-context.ts",
  "src/hooks/use-guilds.ts",
  "src/components/strengths/guild-*.tsx",
  "src/components/strengths/guilds-*.tsx",
  "src/components/strengths/person-guilds.tsx",
  "src/lib/directory.ts",
  "src/lib/directory-cmr.ts",
  "src/components/strengths/team-insights.tsx",
  "src/lib/party-overview.ts",
];

export async function steps({ step, check, open, go, partyReady, pickInEntra, navLabels, state, waitFor, settled, OUT, HERE, LOAD_MS }) {
await step("Guilds: whole organization and org-chart guilds", async () => {
  const { app, page, ctx } = await open("?variant=raw&org=1");
  await go(app, "Guilds");
  await app.getByRole("heading", { name: "Guilds", level: 1 }).waitFor({ timeout: LOAD_MS });
  check(await app.getByText("No guilds yet").isVisible(), "empty state for your own guilds");
  await app.getByLabel(/My whole organization/).click();
  await app.getByRole("heading", { name: "Avery Brooks's guild" }).waitFor({ timeout: 20000 });
  let st = await state(page);
  check(JSON.parse(st.files["/Team Strengths Tracker/team-settings.json"]).reach === "org", "reach saved");
  check(await app.getByText(/Org chart · 2 of 4 with a profile/).isVisible(), "org guild counts everyone under the lead (any depth)");
  check(!(await app.getByRole("heading", { name: /Priya Shah's guild/ }).count()), "no guild for direct reports who don't manage people");
  await app.getByRole("button", { name: "Choose a badge for Avery Brooks's guild" }).click();
  await app.getByRole("radio", { name: "Skull" }).click();
  await app.getByRole("button", { name: "Save badge" }).click();
  await app.getByText("Badge saved").waitFor({ timeout: 15000 });
  check(JSON.parse((await state(page)).files["/Team Strengths Tracker/guilds.json"]).orgBadges["u-avery"] === "icon:skull", "org guild badge saved by lead");
  const navText = (await navLabels(app)).join(" ");
  check(/Party Guilds Crawlers/.test(navText), "Guilds sits next to Party in the top bar");
  // Coverage across the organization, grouped by lead
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Party" }).click();
  const cov = app.locator("section", { has: app.getByRole("heading", { name: /^Level/ }) });
  await cov.getByText("your whole organization").waitFor({ timeout: 20000 });
  check(await cov.getByText("Avery Brooks's organization · 2").isVisible(), "missing people grouped under their lead (Riley, Kai)");
  check(await cov.getByText("Your direct reports · 2").isVisible(), "direct reports without a team grouped together");
  check(await cov.getByRole("button", { name: "Add a profile for Kai Long" }).isVisible(), "third-level person can be added");
  // Open the org guild from the scope bar
  await app.getByLabel("Viewing").click();
  await app.getByRole("option", { name: /Avery Brooks's guild · 2/ }).click();
  await app.getByRole("heading", { name: "Avery Brooks's guild", level: 1 }).waitFor({ timeout: LOAD_MS });
  check(await app.getByText(/Every page shows Avery Brooks's guild only/).isVisible(), "scope is clearly shown");
  check(await app.getByTestId("guild-backdrop").locator("svg").count() === 1, "icon badge shown faded behind an open guild");
  { const bannerTxt = await app.getByRole("banner").innerText().catch((e) => "ERR " + e.message.slice(0, 80)); const bodyTxt = await app.locator("body").innerText();
    const idx = bodyTxt.indexOf("Mordecail");
    check(/MORDECAI|Mordecai/.test(bannerTxt) && idx < 0, `app is called Mordecai on screen (banner: ${bannerTxt.slice(0, 40)} | ${idx >= 0 ? bodyTxt.slice(Math.max(0, idx - 40), idx + 30) : "no old name"})`); }
  const hero = await app.locator("section", { has: app.getByRole("heading", { name: "Guild strengths" }) }).innerText().catch(() => "");
  check(/Crawlers\s*2/.test(hero), "overview counts only the guild");
  check(/Guild members/.test(hero) && !/Party members/.test(hero), "says guild instead of party inside a guild");
  // A guild of two: its insights wait for a third profile, and keep the stage picker
  const ins = app.locator("section[aria-labelledby=insights-heading]");
  const it = await ins.innerText();
  check(/insights start at 3 profiles\. Add one more profile to see them\./.test(it) && !/Blind spots/.test(it) && (await ins.getByRole("combobox").count()) === 1, "a guild of two: insights wait, with the stage picker");
  const navNow = (await navLabels(app)).join(" ");
  check(/^Guild Guilds/.test(navNow), `top menu says Guild while a guild is open (${navNow.replace(/\s+/g, " ").slice(0, 30)})`);
  check(await app.getByRole("button", { name: "Email guild" }).isVisible(), "Email guild button");
  // Fixed while scrolling: top bar, guild bar, title row and user name
  await app.locator("body").evaluate(() => window.scrollTo(0, 1600));
  await settled(page);
  const tops = await app.locator("body").evaluate(() => {
    const t = (el) => (el ? Math.round(el.getBoundingClientRect().top) : null);
    return { y: window.scrollY, header: t(document.querySelector("header")), scope: t(document.getElementById("scope-select")), title: t([...document.querySelectorAll("h1")].find((h) => /Avery Brooks's guild/i.test(h.textContent || ""))) };
  });
  check(tops.y > 500 && tops.header === 0 && tops.scope !== null && tops.scope > 0 && tops.scope < 140 && tops.title !== null && tops.title > 0 && tops.title < 260, `top bar, guild bar and guild title stay on screen when scrolled (${JSON.stringify(tops)})`);
  check(await app.getByRole("banner").getByLabel("Signed in as Dana Whitfield").isVisible(), "signed-in name stays in the top bar");
  await page.screenshot({ path: `${OUT}/44-sticky-scrolled.png` });
  await app.locator("body").evaluate(() => window.scrollTo(0, 0));
  await cov.getByText("Avery Brooks's organization").first().waitFor({ timeout: 10000 });
  check(true, "coverage narrows to the lead's organization");
  // Guild stage saved per guild
  await app.getByLabel("Guild stage").click();
  await app.getByRole("option", { name: "Storming" }).click();
  await waitFor(page, (s) => /storming/.test(s.files["/Team Strengths Tracker/guilds.json"] || ""), "guild stage saved");
  st = await state(page);
  check(!/guild/i.test(st.files["/Team Strengths Tracker/roster.json"]), "Gestalt's roster untouched");
  // Alliances inside the guild only
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Alliances" }).click();
  await app.getByRole("heading", { name: "Alliances", level: 1 }).waitFor({ timeout: LOAD_MS });
  const al = await app.locator("main").innerText();
  check(!/Priya Shah|Marcus Lee|Elena Ruiz/.test(al), "alliances show guild members only");
  await app.getByRole("button", { name: "Back to whole party" }).click();
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Party" }).click();
  await partyReady(app);
  check(true, "back to the whole party");
  await page.screenshot({ path: `${OUT}/40-org-coverage.png` });
  await ctx.close();
});

await step("Guilds: form, open, add crawler into it, edit, delete", async () => {
  const { app, page, ctx } = await open("?variant=raw");
  await go(app, "Guilds");
  await app.getByRole("button", { name: "Form a guild" }).first().click();
  const dlg = app.getByRole("dialog", { name: "Form a guild" });
  await dlg.getByLabel("Guild name").fill("Contoso account");
  await dlg.getByLabel("Priya Shah").click();
  await dlg.getByLabel("Marcus Lee").click();
  await dlg.getByRole("radio", { name: "Crown" }).click();
  check((await dlg.getByRole("radio", { name: "Crown" }).getAttribute("aria-checked")) === "true", "icon badge selectable");
  await dlg.getByRole("button", { name: "Form guild" }).click();
  await app.getByText("Guild formed").waitFor({ timeout: 15000 });
  let g = JSON.parse((await state(page)).files["/Team Strengths Tracker/guilds.json"]);
  check(g.guilds[0].name === "Contoso account" && g.guilds[0].members.length === 2, "guild saved in its own file");
  check(g.guilds[0].badge === "icon:crown", "badge icon saved");
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Party" }).click();
  const strip = app.locator("section", { has: app.getByRole("heading", { name: /^Guilds/ }) });
  await strip.getByRole("button", { name: /Open Contoso account, 2 crawlers/ }).waitFor({ timeout: 15000 });
  check(true, "guild listed on the party overview");
  await page.screenshot({ path: `${OUT}/42-guild-strip.png` });
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Guilds" }).click();
  await app.getByRole("button", { name: "Form a guild" }).first().click();
  await app.getByRole("dialog", { name: "Form a guild" }).getByLabel("Guild name").fill("contoso ACCOUNT");
  check(await app.getByText("A guild with that name already exists.").isVisible(), "duplicate names blocked");
  await app.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await app.getByRole("button", { name: "Open Contoso account" }).click();
  await app.getByRole("heading", { name: "Contoso account", level: 1 }).waitFor({ timeout: LOAD_MS });
  check(!(await app.getByRole("heading", { name: /^Level/ }).count()), "org coverage hidden for a hand-made guild");
  const wk = await app.locator("section", { has: app.getByRole("heading", { name: "This week", exact: true }) }).innerText();
  check(!/Avery|Elena/.test(wk), "This week covers guild members only");
  // Tactics scoped
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Tactics" }).click();
  await app.getByText(/Grow Contoso account/).waitFor();
  await app.getByRole("tab", { name: "Change" }).click();
  await app.getByText("Wave 1").waitFor();
  check((await app.locator("ol li").filter({ hasText: /^Wave/ }).getByRole("link").count()) === 2, "change plan covers the guild");
  await app.getByRole("link", { name: /Handoff guide/ }).click();
  await app.getByRole("heading", { name: "How to lead Contoso account" }).waitFor({ timeout: 15000 });
  check(true, "handoff guide for the guild");
  // Add a crawler while the guild is open
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Guild", exact: true }).click();
  await app.getByRole("button", { name: "Add crawler" }).click();
  const add = app.getByRole("dialog");
  await pickInEntra(add, "Jordan", "Jordan Park");
  await add.getByLabel(/Or type or paste themes/).fill("Achiever, Relator, Focus, Learner, Arranger");
  await add.getByLabel(/agreed to share these results/).click();
  await add.getByRole("button", { name: "Add to guild" }).click();
  await app.getByText(/also added to Contoso account/).waitFor({ timeout: 20000 });
  await waitFor(page, (s) => /Jordan Park/.test(s.files["/Team Strengths Tracker/guilds.json"] || ""), "joined the open guild");
  check(true, "new crawler joins the open guild");
  // Person page chips + new guild from the person
  await app.getByRole("heading", { name: "Jordan Park", level: 1 }).waitFor({ timeout: LOAD_MS });
  await app.getByText("Contoso account", { exact: true }).first().waitFor({ timeout: 15000 });
  check(true, "guild chip on the person");
  await app.getByRole("button", { name: "Change Jordan's guilds" }).click();
  await app.getByLabel("New guild with Jordan").fill("Renewals pod");
  await app.getByRole("button", { name: "Form", exact: true }).click();
  await app.getByText("Guild formed").first().waitFor();
  await waitFor(page, (s) => /Renewals pod/.test(s.files["/Team Strengths Tracker/guilds.json"] || ""), "second guild");
  check(true, "guild formed from a person page");
  await page.keyboard.press("Escape");
  // Edit and delete
  await app.getByRole("button", { name: "Back to whole party" }).click();
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Guilds" }).click();
  await app.getByRole("button", { name: "Edit Renewals pod" }).click();
  await app.getByRole("dialog").getByLabel("Guild name").fill("Renewals");
  await app.getByRole("dialog").getByLabel("Upload a badge photo").setInputFiles(path.join(HERE, "fixtures", "too-big.png"));
  await app.getByRole("dialog").getByText(/larger than 2 MB/).waitFor({ timeout: 10000 });
  check(true, "oversized photo rejected with a clear message");
  await app.getByRole("dialog").getByLabel("Upload a badge photo").setInputFiles(path.join(HERE, "fixtures", "badge.png"));
  await app.getByRole("dialog").getByRole("button", { name: "Replace photo" }).waitFor({ timeout: 10000 });
  check((await app.getByRole("dialog").locator('img[src^="data:image/png"]').count()) >= 1, "photo preview shown");
  await app.getByRole("dialog").getByLabel("Avery Brooks").click();
  await app.getByRole("dialog").getByRole("button", { name: "Save guild" }).click();
  await app.getByText("Guild saved").waitFor({ timeout: 15000 });
  g = JSON.parse((await state(page)).files["/Team Strengths Tracker/guilds.json"]);
  const ren = g.guilds.find((x) => x.name === "Renewals");
  check(ren && ren.members.includes("Avery Brooks") && ren.members.includes("Jordan Park"), "rename and members saved");
  const photoId = ren && /^file:([a-z0-9]+)$/.exec(ren.badge)?.[1];
  const pf = (await state(page)).files[`/Team Strengths Tracker/guild-badges/${photoId}.json`];
  check(!!pf && JSON.parse(pf).dataUrl.startsWith("data:image/png;base64,"), "photo saved as its own OneDrive file");
  await app.locator("li", { has: app.getByRole("heading", { name: "Renewals" }) }).locator('img[src^="data:image/png"]').first().waitFor({ timeout: 10000 });
  check(true, "uploaded photo shown as the guild badge");
  // Open it: faded badge in the background
  await app.getByRole("button", { name: "Open Renewals" }).click();
  await app.getByRole("heading", { name: "Renewals", level: 1 }).waitFor({ timeout: LOAD_MS });
  const bd = app.getByTestId("guild-backdrop");
  await bd.locator('img[src^="data:image/png"]').waitFor({ state: "attached", timeout: 10000 });
  const op = await bd.locator("img").evaluate((el) => Number(getComputedStyle(el).opacity));
  check(op > 0 && op < 0.15, `guild badge shown large and faded behind the page (opacity ${op})`);
  await page.screenshot({ path: `${OUT}/43-guild-backdrop.png` });
  await app.getByRole("button", { name: "Back to whole party" }).click();
  check(!(await app.getByTestId("guild-backdrop").count()), "no backdrop on the whole party");
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Guilds" }).click();
  await app.getByRole("button", { name: "Delete Renewals" }).click();
  await app.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await app.getByText("Guild deleted").waitFor({ timeout: 15000 });
  g = JSON.parse((await state(page)).files["/Team Strengths Tracker/guilds.json"]);
  check(g.guilds.length === 1, "guild deleted, others kept");
  await page.screenshot({ path: `${OUT}/41-guilds.png` });
  await ctx.close();
});

await step("Guilds: the badge picker names the icons a Skin words in that Skin's words, and saves the same ids", async () => {
  // Dungeon keeps Banner, Shield, Crown and Castle; Plain, the test company's default, words them for business.
  const skins = [
    { query: "?variant=raw", guilds: "Guilds", names: ["Banner", "Shield", "Crown", "Castle"], gone: ["Flag", "Security", "Award", "Headquarters"] },
    { query: "?variant=raw&company=test-company", guilds: "Groups", names: ["Flag", "Security", "Award", "Headquarters"], gone: ["Banner", "Crown", "Castle"] },
  ];
  for (const { query, guilds, names, gone } of skins) {
    const { app, page, ctx } = await open(query);
    await go(app, guilds);
    await app.getByRole("button", { name: /^Form an? /i }).first().click();
    const dlg = app.getByRole("dialog", { name: /^Form an? /i });
    const picker = dlg.getByRole("radiogroup", { name: "Badge icon" });
    for (const name of names) check((await picker.getByRole("radio", { name, exact: true }).count()) === 1, `${guilds}: the picker offers "${name}"`);
    for (const name of gone) check(!(await picker.getByRole("radio", { name, exact: true }).count()), `${guilds}: the picker doesn't offer "${name}"`);
    const radios = await picker.getByRole("radio").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    check(new Set(radios).size === radios.length, `${guilds}: every icon in the picker has a name of its own`);
    // The second named icon is saved under its id, whatever it's called.
    await picker.getByRole("radio", { name: names[2], exact: true }).click();
    await dlg.getByLabel(/name$/i).first().fill("Contoso account");
    await dlg.getByLabel("Priya Shah").click();
    await dlg.getByRole("button", { name: /^Form / }).last().click();
    await waitFor(page, (s) => JSON.parse(s.files["/Team Strengths Tracker/guilds.json"] || "{}").guilds?.[0]?.badge === "icon:crown", `${guilds}: the badge saved as icon:crown`, 15000);
    await ctx.close();
  }
});

await step("Party overview shows each member's guilds", async () => {
  const { app, page, ctx } = await open("?variant=raw&guilds=1");
  await partyReady(app);
  const hero = app.locator("section", { has: app.getByRole("heading", { name: "Party strengths" }) });
  await hero.getByRole("link", { name: /^Priya Shah \(guild: Contoso account\)$/ }).waitFor({ timeout: 15000 });
  check(true, "member chip names their guild (badge + accessible name)");
  check(await hero.getByRole("link", { name: /^Avery Brooks$/ }).count() === 1, "members outside guilds have no badge");
  await hero.getByRole("radio", { name: "By guild" }).click();
  const grp = hero.getByRole("region", { name: "Contoso account" });
  await grp.waitFor();
  check((await grp.getByRole("link").count()) === 2, "grouped under the guild");
  check((await hero.getByRole("region", { name: "Not in a guild" }).getByRole("link").count()) === 2, "everyone else listed as not in a guild");
  await hero.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}/45-members-by-guild.png` });
  await ctx.close();
});
}
