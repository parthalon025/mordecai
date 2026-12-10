import { APP_VERSION, RELEASE_VERSIONS, NEWEST_FIRST_TO, compareVersions } from "../harness.mjs";

// The versions come from src/lib/versions.ts through the harness: a new release needs no edit here.
const esc = (v) => v.replaceAll(".", "\\.");
const showsVersion = (v) => new RegExp(`v${esc(v)}(?!\\d)`);

export const covers = [
  "src/components/strengths/intake-wizard.tsx",
  "src/components/strengths/whats-new.tsx",
  "src/components/strengths/notice-line.tsx",
  "src/components/strengths/site-footer.tsx",
  "src/components/strengths/easter-eggs.tsx",
  "src/lib/fun.ts",
  "src/hooks/use-fun.ts",
  "src/lib/versions.ts",
  "src/lib/update-check.ts",
  "src/pages/not-found.tsx",
  "src/lib/store.ts",
  "src/lib/company-store.ts",
  "src/hooks/use-company.ts",
  "src/components/strengths/company-setup.tsx",
];

const SETTINGS = "/Team Strengths Tracker/team-settings.json";
const LAST_GOOD = "/Team Strengths Tracker/company-file.json";
// The same locations the harness's mocked SharePoint serves (tests/e2e/harness.mjs COMPANY_LOCATIONS).
const MICROSOFT = { site: "https://microsoft.sharepoint.com/sites/mordecai", path: "/Shared Documents/microsoft.company.json" };
const CONTOSO = { site: "https://contoso.sharepoint.com/sites/leadership", path: "/Shared Documents/Mordecai/company.json" };
const spRead = (s, loc) => s.calls.some((c) => c.src === "sharepointonline" && c.op === "GetFileContentByPath" && decodeURIComponent(decodeURIComponent(c.url)).includes(loc.path));

export async function steps({ step, check, open, partyReady, state, waitFor, settled, shot, OUT, LOAD_MS, TEST_NOW }) {
await step("Company setup screen: a new Manager with no company file", async () => {
  const { app, page, ctx } = await open("?variant=raw&firstRun=1&noRoster=1&companyAt=contoso");
  const h = app.getByRole("heading", { name: "Set up your company file", level: 1 });
  await h.waitFor({ timeout: LOAD_MS });
  check(!(await app.getByRole("navigation", { name: "Main" }).count()), "no screen of the app shows before a company file loads");
  check(await app.getByText("Mordecai doesn't know where your company file is yet. Ask your Company admin for its SharePoint site and file path.").isVisible(), "names what's missing");
  const steps = await app.getByRole("list", { name: "Steps for your Company admin" }).innerText();
  check(/give Managers Read, not Edit or Contribute/.test(steps) && /only owner/.test(steps), "guided steps give Managers read access only");
  check(/doesn't let apps create sites or set permissions/.test(await app.getByRole("main").innerText()), "explains why setup is by hand (data policy)");
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await shot(page, `company-setup-${width}`);
    check(await app.locator("html").evaluate((el) => el.scrollWidth <= el.clientWidth), `no sideways scroll at ${width}px`);
  }
  await app.getByLabel("Site link").fill("contoso.sharepoint.com");
  await app.getByLabel("File path").fill(CONTOSO.path);
  await app.getByRole("button", { name: "Load company file" }).click();
  await app.getByText("Paste the site's link, like https://contoso.sharepoint.com/sites/your-site.").waitFor({ timeout: 10000 });
  check(!(await state(page)).files[SETTINGS], "a wrong site link is refused in plain words, and nothing is saved");
  await app.getByLabel("Site link").fill(CONTOSO.site);
  await app.getByRole("button", { name: "Load company file" }).click();
  await app.getByRole("dialog", { name: /Welcome to Mordecai\b/ }).waitFor({ timeout: LOAD_MS });
  check(true, "with the location entered, the app starts (the first-time walkthrough opens)");
  const s = await state(page);
  const settings = JSON.parse(s.files[SETTINGS] || "{}");
  check(settings.company?.site === CONTOSO.site && settings.company?.path === CONTOSO.path, "the location is recorded once in the Manager's settings");
  check(spRead(s, CONTOSO), "the company file was read from SharePoint");
  check(!s.calls.some((c) => c.src === "sharepointonline" && c.op !== "GetFileContentByPath"), "nothing but a read ever goes to SharePoint");
  check(!!s.files[LAST_GOOD] && JSON.parse(s.files[LAST_GOOD]).format === "<product>.company/1", "the last good copy is kept in the Manager's own folder");
  await ctx.close();
});

await step("Company file on first run: an existing Microsoft Manager sees no change", async () => {
  const { app, page, ctx } = await open("?variant=raw&beforeCompany=1");
  await partyReady(app);
  check(!(await app.getByRole("heading", { name: "Set up your company file" }).count()), "no setup screen");
  await waitFor(page, (s) => !!JSON.parse(s.files[SETTINGS] || "{}").company, "location recorded", 15000);
  const s = await state(page);
  const settings = JSON.parse(s.files[SETTINGS]);
  check(settings.company.site === MICROSOFT.site && settings.company.path === MICROSOFT.path, "pointed to Microsoft's company file, recorded in their settings");
  check(settings.introCompleted === "2026-10-01" && settings.seenVersion === APP_VERSION, "the rest of their settings are untouched");
  check(spRead(s, MICROSOFT), "Microsoft's file is read from SharePoint");
  check(JSON.parse(s.files[LAST_GOOD] || "{}").defaultSkin === "dungeon", "its last good copy is kept, with Dungeon as the default Skin");
  await settled(page);
  check(!(await app.getByRole("dialog").count()), "no pop-up: nothing changes for them");
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Tactics" }).click();
  await app.getByRole("heading", { name: "Tactics", level: 1 }).waitFor({ timeout: LOAD_MS });
  await app.getByRole("tab", { name: "Decision check" }).click();
  await app.getByText(/One Microsoft/).first().waitFor({ timeout: 15000 });
  check(true, "Microsoft's model is in use (One Microsoft in decision checks)");
  await ctx.close();
  // A later start with SharePoint down: the app starts from the last good copy.
  const down = await open("?variant=raw&spDown=1&seedLastGood=1");
  await partyReady(down.app);
  check(!(await down.app.getByRole("heading", { name: "Set up your company file" }).count()), "SharePoint down: the app starts from the last good copy");
  await down.ctx.close();
});


await step("First-time walkthrough under the test company: the Manager sees its own Principles", async () => {
  const { app, ctx } = await open("?variant=raw&firstRun=1&company=test-company");
  const dlg = app.getByRole("dialog", { name: /Welcome to Leader's Playbook\b/ });
  await dlg.waitFor({ timeout: LOAD_MS });
  const text = await dlg.innerText();
  check(/your company's leadership principles: set direction, grow people, get results, speak plainly and serve customers\./.test(text), "the welcome names the test company's Principles");
  check(!/Microsoft|create clarity|Model · Coach|circles of impact/i.test(text), "and nothing of Microsoft's model");
  await ctx.close();
});

await step("First-time walkthrough: intro, add yourself, party, stage, finish", async () => {
  const w = await open("?variant=raw&firstRun=1");
  const { app, page } = w;
  const dlg = app.getByRole("dialog", { name: /Welcome to Mordecai\b/ });
  await dlg.waitFor({ timeout: 25000 });
  check(await dlg.getByText("Step 1 of 5").isVisible(), "opens automatically for a first-time manager");
  check(await dlg.getByText(/Turn strengths reports into a playbook/).isVisible(), "intro explains the app");
  check(await dlg.getByText(/saved in your own OneDrive/).isVisible(), "privacy explained up front");
  check(await dlg.getByText("Lead at every level").isVisible() && (await dlg.getByText("Form guilds").isVisible()), "How it works covers leadership and guilds");
  check(await dlg.getByText(/fuses them with your company's leadership principles: create clarity, generate energy and deliver success/).isVisible(), "How it works explains the fusion with the company's Principles");
  await settled(page); await page.screenshot({ path: `${OUT}/w1.png` });
  await dlg.getByRole("button", { name: "Get started" }).click();
  const you = app.getByRole("dialog", { name: "You" });
  await you.getByTestId("entra-pick").waitFor({ timeout: 15000 });
  check((await you.getByTestId("entra-pick").innerText()).includes("dana.whitfield@contoso.com") && (await you.getByLabel("Name", { exact: true }).inputValue()) === "Dana Whitfield", "own Entra ID entry already picked");
  await you.getByLabel(/Or type or paste themes/).fill("Activator, Command, Strategic, Focus, Relator");
  await you.getByLabel(/agreed to share these results/).click();
  await you.getByRole("button", { name: "Add me" }).click();
  const party = app.getByRole("dialog", { name: "Your party" });
  await party.getByText(/4 of 6 in the party/).waitFor({ timeout: 20000 });
  check(true, "team from Entra ID with who's already added");
  let roster = JSON.parse((await state(page)).files["/Team Strengths Tracker/roster.json"]);
  check(roster.people.some((p) => p.name === "Dana Whitfield" && p.themes[0].theme === "Activator"), "manager's own profile saved");
  check(await party.getByRole("button", { name: "Ask 2 to share" }).isVisible(), "one-click ask for the rest");
  check(await party.getByRole("button", { name: "Add Jordan Park" }).isVisible(), "add a teammate from the list");
  await page.screenshot({ path: `${OUT}/w3.png` });
  await party.getByRole("button", { name: "Next", exact: true }).click();
  const stage = app.getByRole("dialog", { name: "Party stage" });
  await stage.getByRole("radio", { name: /Norming/ }).click();
  await stage.getByRole("button", { name: "Next", exact: true }).click();
  const ready = app.getByRole("dialog", { name: "Ready" });
  await ready.getByText(/Your party is ready/).waitFor();
  check(/Crawlers\s*5/.test((await ready.innerText()).replace(/\n/g, " ")) && (await ready.getByText("Norming").isVisible()), "summary shows party size and stage");
  await ready.getByRole("button", { name: "Back" }).click();
  check(await app.getByRole("dialog", { name: "Party stage" }).isVisible(), "Back works");
  await app.getByRole("dialog", { name: "Party stage" }).getByRole("button", { name: "Next", exact: true }).click();
  await app.getByRole("dialog", { name: "Ready" }).getByRole("button", { name: "Enter the dungeon" }).click();
  await app.getByText("Party assembled").waitFor({ timeout: 15000 });
  await waitFor(page, (s) => /"stage":\s*"norming"/.test(s.files["/Team Strengths Tracker/team-settings.json"] || ""), "walkthrough settings saved", 15000).catch(() => {});
  const settings = JSON.parse((await state(page)).files["/Team Strengths Tracker/team-settings.json"] || "{}");
  check(/^\d{4}-\d{2}-\d{2}$/.test(settings.introCompleted || "") && settings.stage === "norming", "completion and stage saved");
  check(settings.seenVersion === APP_VERSION, "walkthrough counts as seeing this version (no extra pop-up)");
  check(!(await app.getByRole("dialog").count()), "walkthrough closed");
  // You and them now works for the manager
  await page.screenshot({ path: `${OUT}/20-after-walkthrough.png` }).catch(() => {});
  await app.getByRole("link", { name: "Priya Shah" }).first().click();
  await app.getByRole("heading", { name: "Priya Shah", level: 1 }).waitFor({ timeout: LOAD_MS });
  await settled(page);
  await page.screenshot({ path: `${OUT}/22-lens.png`, fullPage: true }).catch(() => {});
  await app.getByRole("heading", { name: /You and Priya/ }).waitFor({ timeout: 15000 });
  check(await app.getByText(/You drive the conversation|You set the pace|You both lead with Influencing/).first().isVisible(), "lens works after adding yourself");
  // Reopen from the header
  await app.getByRole("button", { name: "How it works" }).click();
  const again = app.getByRole("dialog", { name: /Welcome to Mordecai\b/ });
  await again.waitFor();
  check(await again.getByText("Step 1 of 5").isVisible() && !(await again.getByRole("button", { name: "Skip the walkthrough" }).count()), "reopens at the start, with Close instead of Skip");
  await again.getByRole("button", { name: "Close" }).last().click();
  await w.ctx.close();
});

await step("First-time walkthrough: skip is remembered", async () => {
  const w = await open("?variant=raw&firstRun=1");
  const { app, page } = w;
  const dlg = app.getByRole("dialog", { name: /Welcome to Mordecai\b/ });
  await dlg.waitFor({ timeout: 25000 });
  await dlg.getByRole("button", { name: "Skip the walkthrough" }).click();
  await waitFor(page, (s) => /introCompleted/.test(s.files["/Team Strengths Tracker/team-settings.json"] || ""), "skip saved", 15000).catch(() => {});
  const settings = JSON.parse((await state(page)).files["/Team Strengths Tracker/team-settings.json"] || "{}");
  check(/^\d{4}-\d{2}-\d{2}$/.test(settings.introCompleted || ""), "skip saved so it won't reopen");
  check(!(await app.getByRole("dialog").count()), "closed after skip");
  await w.ctx.close();
  const e = await open("?empty=1&firstRun=1");
  await e.app.getByRole("dialog", { name: /Welcome to Mordecai\b/ }).waitFor({ timeout: 25000 });
  await e.app.getByRole("button", { name: "Skip the walkthrough" }).click();
  await e.page.screenshot({ path: `${OUT}/21-empty-after-skip.png` }).catch(() => {});
  await e.app.getByRole("button", { name: "Start the walkthrough" }).waitFor({ timeout: 10000 }).catch(() => {});
  check(await e.app.getByRole("button", { name: "Start the walkthrough" }).isVisible(), "empty party offers the walkthrough");
  await e.ctx.close();
});

await step("What's new pops up once for returning managers", async () => {
  const { app, page, ctx } = await open("?variant=raw&whatsNew=1");
  const dlg = app.getByRole("dialog", { name: "What's new in Mordecai" });
  await dlg.waitFor({ timeout: 25000 });
  const homePath = await app.locator("body").evaluate(() => location.pathname);
  const dt = await dlg.innerText();
  check(new RegExp(`You're on v${esc(APP_VERSION)}\\. Here's everything since v1\\.1\\.0`).test(dt), "catches up on every version since the one last used");
  const heads = await dlg.getByRole("heading", { level: 3 }).allInnerTexts();
  // Every release newer than the one last used (1.1.0), newest first: a release the screen misses or a wrong version fails this.
  const missed = RELEASE_VERSIONS.filter((v) => compareVersions(v, "1.1.0") > 0);
  check(heads.length === missed.length && missed.every((v, i) => showsVersion(v).test(heads[i])), `lists each missed version and none older (${heads.join(" | ")})`);
  check(dt.indexOf("v1.4.0") < dt.indexOf("v1.3.0") && dt.indexOf("v1.3.0") < dt.indexOf("v1.2.0"), "newest first");
  check(await dlg.getByText("Loot boxes from Gestalt").isVisible() && (await dlg.getByText("Flex for every crawler").isVisible()), "features from each version");
  await dlg.getByRole("button", { name: "Back to the dungeon" }).click();
  await waitFor(page, (st) => { const x = JSON.parse(st.files["/Team Strengths Tracker/team-settings.json"] || "{}"); return x.seenVersion === APP_VERSION && x.updatedFrom === "1.1.0" && /^\d{4}-\d{2}-\d{2}$/.test(x.updatedOn || ""); }, "version marked seen");
  check(true, "dismissing saves the version, and where you came from");
  await dlg.waitFor({ state: "detached", timeout: 5000 }).catch(() => {});
  check(!(await app.getByRole("dialog").count()), "closed");
  const nav = app.getByRole("navigation", { name: "Main" });
  await nav.getByRole("link", { name: /Tactics, new features/ }).waitFor({ timeout: 10000 });
  check(await nav.getByRole("link", { name: /Crawlers, new features/ }).isVisible() && !(await nav.getByRole("link", { name: /Alliances, new features/ }).count()), "nav tags pages with new features, and only those");
  check(showsVersion(APP_VERSION).test(await app.getByRole("contentinfo").innerText()), "footer shows the version");
  await app.getByRole("contentinfo").getByRole("button", { name: "What's new" }).click();
  await dlg.waitFor();
  // From the footer it shows the current release alone: one release heading, and it is APP_VERSION's (the dialog's header line also says v<APP_VERSION>, so the text alone proves nothing).
  const footerHeads = await dlg.getByRole("heading", { level: 3 }).allInnerTexts();
  check(!/Here's everything since/.test(await dlg.innerText()) && footerHeads.length === 1 && showsVersion(APP_VERSION).test(footerHeads[0]), `from the footer: the current version alone (${footerHeads.join(" | ")})`);
  // The newest release's first card closes What's new and opens the page its release entry names.
  await dlg.locator(`section[aria-labelledby="release-${APP_VERSION}"] button`).first().click();
  await dlg.waitFor({ state: "detached", timeout: 5000 });
  const cardPath = NEWEST_FIRST_TO.split(/[?#]/)[0].replace(/\/$/, "");
  // A card that leads to "/" has no path to end with: it must land exactly where the app started.
  const landed = (await app.locator("body").evaluate(() => location.pathname)).replace(/\/$/, "");
  check(cardPath ? landed.endsWith(cardPath) : landed === homePath.replace(/\/$/, ""), `update cards link to the feature (${NEWEST_FIRST_TO})`);
  await app.getByRole("contentinfo").getByRole("button", { name: "What's new" }).click();
  await dlg.waitFor();
  await dlg.getByRole("button", { name: "Player's handbook", exact: true }).click();
  await app.getByRole("heading", { name: "Player's handbook", level: 1 }).waitFor({ timeout: LOAD_MS });
  check(true, "reopens from the footer and leads to every version in the handbook");
  const vh = app.locator("section#versions");
  await vh.waitFor({ timeout: LOAD_MS });
  const vt = await vh.innerText();
  // One row per release, newest first: a missing row (the newest too, whose version the title and summary also name) or a wrong version in a row fails this.
  const rows = await vh.locator("ol > li > details > summary").allInnerTexts();
  check(new RegExp(`you're on v${esc(APP_VERSION)}`, "i").test(vt) && rows.length === RELEASE_VERSIONS.length && RELEASE_VERSIONS.every((v, i) => showsVersion(v).test(rows[i])), `handbook lists every version (${rows.length} rows)`);
  await ctx.close();
  const again = await open("?variant=raw");
  await partyReady(again.app);
  // Settled = settings read and every section rendered: the intro would be open by now.
  await settled(again.page);
  check(!(await again.app.getByRole("dialog").count()), "doesn't pop up once seen");
  await again.ctx.close();
  // Someone who last saw the release before version numbers sees only what's newer.
  const legacy = await open("?variant=raw&legacy=1");
  const ld = legacy.app.getByRole("dialog", { name: "What's new in Mordecai" });
  await ld.waitFor({ timeout: 25000 });
  const lt = await ld.innerText();
  check(lt.includes(`v${APP_VERSION}`) && lt.includes("v1.4.0") && /since v1\.3\.0/.test(lt) && !lt.includes("v1.2.0"), "an old release name maps to its version");
  await ld.getByRole("button", { name: "Back to the dungeon" }).click();
  await waitFor(legacy.page, (st) => JSON.parse(st.files["/Team Strengths Tracker/team-settings.json"] || "{}").updatedFrom === "1.3.0", "legacy update recorded");
  check(true, "update from 1.3.0 recorded");
  await legacy.ctx.close();
});

// The new version notice (src/lib/update-check.ts). The harness's stand-in GitHub answers the latest-release read.
// Each page load restarts the harness clock at TEST_NOW, so a reload sets the time of the last check itself.
const CHECK = "mordecai.latestRelease";
const HOUR = 60 * 60 * 1000;
const noticeFor = (app, v) => app.locator("p", { hasText: new RegExp(`v${v.replace(/\./g, "\\.")} is out\\.`) });
const storage = (app) => app.locator("html");
const lastCheck = async (app) => JSON.parse((await storage(app).evaluate((_, k) => localStorage.getItem(k), CHECK)) || "null");
const checkedAt = (app, at, version) => storage(app).evaluate((_, [k, v]) => localStorage.setItem(k, v), [CHECK, JSON.stringify({ at, version })]);

await step("New version notice: says when a newer version is out, until dismissed", async () => {
  const { app, page, ctx, github } = await open("?variant=raw", { latestRelease: "v99.0.0" });
  await partyReady(app);
  const line = noticeFor(app, "99.0.0");
  await line.waitFor({ timeout: 15000 });
  const text = await line.innerText();
  check(/^Mordecai v99\.0\.0 is out\. Whoever set up Mordecai for your organization can update it with the Update Mordecai icon on their computer\./.test(text), `worded for whoever set Mordecai up (${text})`);
  const notes = line.getByRole("link", { name: /^Release notes/ });
  check((await notes.getAttribute("href")) === "https://github.com/parthalon025/mordecai/releases/tag/v99.0.0" && (await notes.getAttribute("target")) === "_blank" && /noopener/.test((await notes.getAttribute("rel")) || ""), "links to that version's release notes, in a new tab");
  check(!(await app.getByRole("dialog").count()), "a line on the page, not a pop-up");
  check(github.requests === 1 && (await lastCheck(app))?.version === "99.0.0", `asked GitHub once and kept the answer (${github.requests} requests)`);
  await shot(page, "update-notice");
  await app.getByRole("button", { name: "Presenting" }).click();
  await line.waitFor({ state: "detached", timeout: 5000 });
  check(!(await line.count()), "hidden while Presenting");
  await app.getByRole("button", { name: "Presenting" }).click();
  await app.getByRole("button", { name: "Show private sections" }).click();
  await line.waitFor({ timeout: 5000 });
  check(await line.isVisible(), "back once Presenting is off");
  await app.getByRole("button", { name: "Dismiss the notice about v99.0.0" }).click();
  await line.waitFor({ state: "detached", timeout: 5000 });
  check((await storage(app).evaluate(() => localStorage.getItem("mordecai.updateDismissed"))) === "99.0.0", "dismissing remembers the version");
  // A check from an hour ago is reused: GitHub isn't asked, and the dismissed version stays away.
  await checkedAt(app, TEST_NOW.getTime() - HOUR, "99.0.0");
  await page.reload();
  await partyReady(app);
  await settled(page);
  check(github.requests === 1 && !(await noticeFor(app, "99.0.0").count()), `a check from an hour ago is reused; the dismissed version stays away (${github.requests} requests)`);
  // A day later it asks again, and a newer version shows though an older one was dismissed.
  github.tag = "v99.1.0";
  await checkedAt(app, TEST_NOW.getTime() - 25 * HOUR, "99.0.0");
  await page.reload();
  await partyReady(app);
  await noticeFor(app, "99.1.0").waitFor({ timeout: 15000 });
  check(github.requests === 2, `asks again a day later and shows the newer version (${github.requests} requests)`);
  await ctx.close();
});

await step("New version notice: silent where the organization's Content Security Policy blocks GitHub", async () => {
  // Copilot Managed Runtime's default policy. The browser refuses the request before the stand-in sees it.
  const { app, page, ctx, github } = await open("?variant=raw", { latestRelease: "v99.0.0", csp: "connect-src 'self'" });
  await partyReady(app);
  await settled(page);
  const last = await lastCheck(app);
  check(github.requests === 0 && last && typeof last.at === "number" && last.version === null, `the request was refused and the failed check counts for the day (${github.requests} requests, ${JSON.stringify(last)})`);
  check(!(await app.locator("p", { hasText: / is out\./ }).count()), "no notice");
  check(!(await app.locator("[data-sonner-toast]").count()) && !(await app.getByRole("alert").count()), "no toast, no error and no policy banner");
  // console-capture forwards the app's console to the host: prove the channel works, then that it carried nothing about GitHub.
  await storage(app).evaluate(() => console.error("simulated probe: console capture works"));
  await page.waitForFunction(() => window.__e2e.forwarded.some((m) => m.includes("simulated probe")), null, { timeout: 5000 });
  const forwarded = (await state(page)).forwarded;
  check(!forwarded.some((m) => /github/i.test(m)), `nothing about GitHub reaches the host's console capture (${forwarded.length} lines forwarded)`);
  await ctx.close();
});

await step("Footer: get to know the creator", async () => {
  const { app, page, ctx } = await open("?variant=raw");
  await partyReady(app);
  await app.getByRole("contentinfo").getByRole("button", { name: "Get to know the creator" }).click();
  const dlg = app.getByRole("dialog", { name: "Get to know the creator" });
  await dlg.waitFor();
  check(await dlg.getByText("Justin McFarland", { exact: true }).isVisible(), "creator named");
  const li = dlg.getByRole("link", { name: /Connect on LinkedIn/ });
  check((await li.getAttribute("href")) === "https://www.linkedin.com/in/justin-mcfarland-profile" && (await li.getAttribute("target")) === "_blank", "LinkedIn link opens in a new tab");
  check(/teams\.microsoft\.com\/l\/chat\/0\/0\?users=b-jmcfarland%40microsoft\.com/.test((await dlg.getByRole("link", { name: /Chat in Teams/ }).getAttribute("href")) || ""), "Teams chat link");
  check(/^mailto:b-jmcfarland@microsoft\.com\?subject=Mordecai%20feedback$/.test((await dlg.getByRole("link", { name: /Email feedback/ }).getAttribute("href")) || ""), "email link");
  await page.screenshot({ path: `${OUT}/60-creator.png` });
  await ctx.close();
});

await step("Dungeon extras: achievements, d20, secret code, class, 404, off switch", async () => {
  const { app, page, ctx } = await open("?variant=raw");
  await partyReady(app);
  const footer = app.getByRole("contentinfo");
  await footer.getByRole("button", { name: "Roll a d20" }).click();
  check(/Rolled \d+|Crit|Oof/.test(await footer.innerText()), "d20 rolls");
  await page.keyboard.press("Alt+Shift+D");
  const banners = app.getByRole("list", { name: "Achievements" });
  await banners.getByText("Cheat Code Detected").waitFor({ timeout: 5000 });
  check(true, "secret code (Alt+Shift+D) unlocks an achievement");
  check(await banners.evaluate((el) => getComputedStyle(el).pointerEvents) === "none", "banners never block clicks");
  for (let i = 0; i < 3; i++) await app.getByRole("button", { name: /Mordecai/ }).first().click();
  await banners.getByText("Your game guide", { exact: true }).waitFor({ timeout: 5000 });
  check(true, "logo clicks summon the game guide");
  // achievement from real work
  await app.getByRole("link", { name: /^Priya Shah/ }).first().click();
  await app.getByText("Class: Bard").waitFor({ timeout: 15000 });
  check(true, "tabletop class on the crawler page");
  const card = app.locator("section", { has: app.getByRole("heading", { name: "Recognize Priya" }) });
  await card.getByRole("button", { name: "Log recognition" }).click();
  await card.getByLabel("What did you recognize?").fill("Great demo");
  await card.getByRole("button", { name: "Save" }).click();
  await banners.getByText("Morale Boost").waitFor({ timeout: 15000 });
  check(true, "first recognition earns an achievement");
  await page.screenshot({ path: `${OUT}/61-achievement.png` });
  // switch off
  await footer.getByLabel("Dungeon extras").click();
  check(!(await footer.getByRole("button", { name: "Roll a d20" }).count()) && !(await app.getByText("Class: Bard").count()), "extras can be switched off");
  await ctx.close();
  const nf = await open("?variant=raw&route=nowhere-floor");
  await nf.app.getByRole("heading", { name: "You've wandered off the map" }).waitFor({ timeout: 25000 });
  await nf.app.getByRole("list", { name: "Achievements" }).getByText("Off the Map").waitFor({ timeout: 5000 });
  check(true, "404 is a lost floor with its own achievement");
  await nf.ctx.close();
});
}
