// Split from leadership.mjs to keep each spec short.
import path from "node:path";

import { pdfContent } from "../pdf-ink.mjs";
import { landedOnSheet } from "./_landing.mjs";
import { APP_VERSION, RELEASE_VERSIONS, RELEASE_NAMES } from "../harness.mjs";

export const covers = [
  "tests/e2e/pdf-ink.mjs",
  "src/lib/party-data.ts",
  "src/lib/ranks.ts",
  "src/lib/leadership.ts",
  "src/lib/crawler-sheet.ts",
  "src/components/strengths/person-insights.tsx",
  "src/components/strengths/leadership.tsx",
  "src/components/strengths/leadership-tools.tsx",
  "src/lib/leadership-tools.ts",
  "src/lib/practices.ts",
  "src/lib/paths.ts",
  "src/components/strengths/path-card.tsx",
  "src/lib/roles.ts",
  "src/lib/flex.ts",
  "src/lib/coaching.ts",
  "src/lib/rulebook*.ts",
  "src/hooks/use-rulebook-sync.ts",
  "src/lib/calendar.ts",
  "src/components/strengths/crawler-depth.tsx",
  "src/pages/handbook.tsx",
  "src/lib/handbook-content.ts",
  "src/lib/theme-guide.ts",
  "src/lib/deep-link.ts",
  "src/lib/this-week.ts",
];

export async function steps({ step, check, open, go, partyReady, state, waitFor, settled, shot, OUT, LOAD_MS, testDay }) {
await step("Fused leadership: practices, paths, circles, co-op and tactics", async () => {
  const { app, page, ctx } = await open("?variant=raw&meAs=avery");
  await partyReady(app);
  // Party: the nine practices with the crawlers who carry them, aspirations, co-op
  const lead = app.locator("section", { has: app.getByRole("heading", { name: /Lead this week/ }) });
  await lead.waitFor({ timeout: 15000 });
  await lead.getByText(/Synthesize the complex:/).waitFor({ timeout: 15000 });
  const lt = await lead.innerText();
  check(/Live the culture · Embody the values · Practice the leadership principles/.test(lt), "Model shows its formal practices");
  check(/Know individual capabilities and aspirations/.test(lt), "Care shows its formal practices");
  check(/Synthesize the complex:/.test(lt) && /Be boundary-less in seeking solutions:/.test(lt) && /Build parties stronger tomorrow than today:/.test(lt), "nine practices under the three principles");
  check(/Ask [A-Z][^.]* what they want next: Specialist \(deeper expertise\), Leader \(informal leadership\) or Guide \(people management\)/.test(lt), "care asks about aspirations, naming who");
  check(/\d crawlers? haven't had a duel/.test(lt) && !/people haven't/.test(lt), "care speaks of crawlers, not people");
  check(/composition: each practice/.test(lt), "party composition framing");
  const ins = app.locator("section", { has: app.getByRole("heading", { name: "Party insights" }) });
  await ins.getByText("Co-op · Align · Act · Adapt").waitFor({ timeout: 15000 });
  const it = await ins.innerText();
  check(/How the party works together/.test(it) && /Debrief|debrief/.test(it), "co-op block with prompts");
  check(/Session zero\s+\(Align\)/.test(it) && /Spotlight\s+\(Act\)/.test(it) && /Stars and wishes\s+\(Adapt\)/.test(it), "co-op in tabletop terms with the original words");

  // Crawler: how they lead, their path, a campaign that becomes their quest
  await app.getByRole("link", { name: /^Priya Shah/ }).first().click();
  const mcc = app.locator("section", { has: app.getByRole("heading", { name: /Lead Priya/ }) });
  await mcc.waitFor({ timeout: 15000 });
  const mt = await mcc.innerText();
  check(/Leadership proficiencies/.test(mt) && /How Priya leads, no title needed/.test(mt), "proficiencies: how they lead, from their strengths");
  check(/Strongest principle: (create clarity|generate energy|deliver success)/.test(mt), "strongest principle, same words everywhere");
  check(/What they want next: Not discussed yet/.test(mt), "care asks what they want next");
  const pathSec = app.locator("section", { has: app.getByRole("heading", { name: /Priya's path/ }) });
  await pathSec.waitFor({ timeout: 15000 });
  check(/Specialist \(deepen senior-IC leadership\)/.test(await pathSec.innerText()), "paths explained before one is chosen");
  await pathSec.getByLabel("Their path").click();
  await app.getByRole("option", { name: "Guide (explore people management)" }).click();
  await pathSec.getByText("90-day campaign · three floors").waitFor({ timeout: 15000 });
  const nf = JSON.parse((await state(page)).files["/Team Strengths Tracker/manager-notes.json"]);
  check(nf.people["priya shah"].path.id === "guide", "path saved privately");
  check(!/"guide"/.test((await state(page)).files["/Team Strengths Tracker/roster.json"]), "path kept out of Gestalt's roster");
  const pt = await pathSec.innerText();
  check(/Floor 1 · Days 1–30/i.test(pt) && /Floor 2 · Days 31–60/i.test(pt) && /Floor 3 · Days 61–90/i.test(pt), "three floors");
  check(/Plays to their/.test(pt), "next moves cite their strengths");
  check(/Does helping others succeed satisfy you/.test(pt) && /not a readiness checklist/.test(pt), "Guide reflection questions, not a rating");
  await pathSec.getByRole("button", { name: "Use as Priya's quest" }).click();
  await waitFor(page, (st) => /90-day campaign: Guide/.test(st.files["/Team Strengths Tracker/development-plans.json"] || ""), "campaign saved as quest");
  const plan = JSON.parse((await state(page)).files["/Team Strengths Tracker/development-plans.json"]).plans.find((x) => x.person === "Priya Shah");
  check(plan.status === "not-started" && /Floor 2/.test(plan.approach) && plan.checkIn === testDay(30) && !!plan.leadTheme, "quest carries the floors, a lead theme and a 30-day check-in");
  await pathSec.getByText(/This campaign is Priya's quest/).waitFor({ timeout: 15000 });
  check(!(await pathSec.getByRole("button", { name: "Use as Priya's quest" }).count()), "won't overwrite an active quest");
  check(await app.getByText("Campaign Begins").first().isVisible(), "starting a campaign earns loot");
  const aim = app.locator("section[aria-labelledby=aim-heading]");
  await aim.getByRole("button", { name: "From Priya's path" }).waitFor({ timeout: 10000 });
  check(await pathSec.getByRole("button", { name: "Open their quest" }).isVisible(), "path and quest point at each other");
  await mcc.getByText(/Guide \(explore people management\)\. Back it with one move/).waitFor({ timeout: 10000 });
  check(true, "care column follows their path");

  // Recognition by circle of impact: Solo, Assist, Combo
  const card = app.locator("section", { has: app.getByRole("heading", { name: /Recognize Priya/ }) });
  await card.getByRole("button", { name: "Log recognition" }).click();
  await card.getByLabel("What did you recognize?").fill("Unblocked Marcus on the renewal");
  await card.getByRole("radio", { name: "Assist (contributing to others' success)" }).click();
  await card.getByRole("button", { name: "Save" }).click();
  await waitFor(page, (st) => /"circle":\s*"assist"/.test(st.files["/Team Strengths Tracker/manager-notes.json"] || ""), "circle saved");
  await card.getByText(/Solo 0 · Assist 1 · Combo 0/).waitFor({ timeout: 10000 });
  check(true, "recognition tallied by circle");
  const con = app.locator("section", { has: app.getByRole("heading", { name: /Connect prep/ }) });
  await con.getByText("1 in your recognition log").waitFor({ timeout: 10000 });
  const ct = await con.innerText();
  check(/Solo \(individual impact\)/i.test(ct) && /Assist \(contributing to others' success\)/i.test(ct) && /Combo \(building on others' work\)/i.test(ct), "circles in game words with the original wording");
  check(/Do you already lead before you have authority/.test(ct), "Connect asks the question for their path");
  check(/Where did the outcome differ from what you intended/.test(ct), "Connect compares outcome with intent");
  // Private data stays out of emails
  await con.getByRole("button", { name: "Email to me" }).click();
  let dlg = app.getByRole("dialog", { name: /Connect prep for Priya/ });
  await dlg.waitFor();
  await dlg.getByRole("button", { name: "Send" }).click();
  await waitFor(page, (x) => x.emails.length === 1, "connect email");
  const ce = (await state(page)).emails[0].Body;
  check(!/recognition log|Unblocked Marcus/.test(ce) && /Assist \(contributing/i.test(ce), "Connect email keeps the circles, not your private log");
  const prep = app.locator("section", { has: app.getByRole("heading", { name: /Duel prep \(1:1\)/ }) });
  check(/Their path: Guide \(explore people management\)/.test(await prep.innerText()), "duel prep shows their path privately");
  await prep.getByRole("button", { name: "Email to me" }).click();
  dlg = app.getByRole("dialog", { name: /duel prep/i });
  await dlg.waitFor();
  await dlg.getByRole("button", { name: "Send" }).click();
  await waitFor(page, (x) => x.emails.length === 2, "prep email");
  check(!/Their path|since you last talked/.test((await state(page)).emails[1].Body), "duel prep email leaves the private path line out");
  await page.evaluate(() => (window.__e2e.emails.length = 0));

  // Tactics, fused with the guide
  const nav = (label) => app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: label }).click();
  await nav("Tactics");
  await app.getByRole("heading", { name: "Tactics" }).waitFor({ timeout: 15000 });
  await app.getByLabel("The work (optional)").fill("Customer data deep dive");
  await app.getByRole("heading", { name: "Kickoff brief" }).waitFor({ timeout: 15000 });
  const kb = await app.locator("main").innerText();
  check(/Escalate/.test(kb) && /What does job complete look like/.test(kb) && /Delegate the method/.test(kb), "kickoff brief: done, checkpoints, escalation");
  await app.getByLabel("The work (optional)").fill("Get the account leads to agreement on priorities");
  await app.getByText(/Picked from your description:.*bring people to agreement/).waitFor({ timeout: 10000 });
  await app.getByText(/Fits their path: Guide \(explore people management\)/).first().waitFor({ timeout: 10000 });
  check(true, "staffing flags work that moves someone's path forward");
  await app.getByRole("tab", { name: "Feedback" }).click();
  await app.getByRole("heading", { name: "Care and accountability" }).waitFor({ timeout: 10000 });
  const fb = await app.locator("main").innerText();
  check(/Care isn't avoidance/.test(fb) && /Your Relator may tempt you to soften it/.test(fb), "care and accountability, tailored to the manager's own strengths");
  await app.getByRole("tab", { name: "Friction" }).click();
  await app.getByLabel("First crawler").click();
  await app.getByRole("option", { name: "Priya Shah" }).click();
  await app.getByLabel("Second crawler").click();
  await app.getByRole("option", { name: "Marcus Lee" }).click();
  await app.getByRole("heading", { name: "When to step in" }).waitFor({ timeout: 10000 });
  check(/decision rights or risk require it/.test(await app.locator("main").innerText()), "when to step in");
  await app.getByRole("tab", { name: "Change" }).click();
  await app.getByRole("heading", { name: "Say it straight" }).waitFor({ timeout: 10000 });
  check(/without downplaying constraints/.test(await app.locator("main").innerText()), "optimism with realism");
  await app.getByRole("tab", { name: "New crawler" }).click();
  await app.getByRole("heading", { name: "First 90 days · Session zero, Spotlight, Stars and wishes" }).waitFor({ timeout: 10000 });
  check(/Weeks 1–2/.test(await app.locator("main").innerText()) && /Days 30, 60 and 90/.test(await app.locator("main").innerText()), "first 90 days in three phases");
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Encounters" }).click();
  await app.getByRole("heading", { name: "Encounters", level: 1 }).waitFor({ timeout: LOAD_MS });
  await app.getByRole("tab", { name: "Battle kit (meetings)" }).click();
  await app.getByText("Recommended for your party").first().waitFor();
  const phases = await app.locator("li", { has: app.getByText("Recommended for your party") }).allInnerTexts();
  const tags = new Set(phases.map((t) => (t.match(/\b(Session zero|Spotlight|Stars and wishes)\b/) || [])[1]).filter(Boolean));
  check(phases.length === 3 && tags.size >= 2, `battle picks span teaming phases (${[...tags].join(", ")})`);

  // Alliances: principles each brings, from strengths
  await nav("Alliances");
  await app.getByRole("heading", { name: "Alliances", level: 1 }).waitFor({ timeout: LOAD_MS });
  await app.getByText("Leadership principles").first().waitFor({ timeout: 15000 });
  check(/strongest principle/i.test(await app.locator("main").innerText()), "alliances show each crawler's strongest principle");
  await shot(page, "60-fused-leadership");
  await app.getByRole("contentinfo").getByRole("link", { name: "Player's handbook" }).click();
  await app.getByRole("heading", { name: "Player's handbook", level: 1 }).waitFor({ timeout: LOAD_MS });
  const hb = await app.locator("main").innerText();
  check(/The campaign loop/i.test(hb) && /How the rules stack/i.test(hb) && /Glossary/i.test(hb), "handbook: loop, rules stack and glossary");
  check(/Session zero \(Align\)/.test(hb) && /Specialist \(deepen senior-IC leadership\)/.test(hb) && /solo \(individual impact\)/i.test(hb), "handbook glossary is built from the same lists as the app");
  check(/Wizard \(Strategic Thinking\)/.test(hb) && /Table rules/.test(hb) && /Respect · Integrity · Accountability/.test(hb), "handbook ties classes, culture and values together");
  check(!/\b(team|teams|teammates?)\b|\bTeam(?!s\b)/.test(hb), "handbook keeps the Party/Guild/Crawler voice");
  await app.getByRole("link", { name: /^Alliances/ }).last().click();
  await app.getByRole("heading", { name: "Alliances", level: 1 }).waitFor({ timeout: LOAD_MS });
  check(true, "handbook links into the app");
  await ctx.close();

  // Handoff: how the party leads, how each crawler leads (consented strengths only)
  const h = await open("?variant=raw&consent=1");
  await go(h.app, "Tactics");
  await h.app.getByRole("link", { name: /Handoff guide/ }).click();
  await h.app.getByText("How it leads:").waitFor({ timeout: 15000 });
  const ht = await h.app.locator("main").innerText();
  check(/Create clarity \d+% · Generate energy \d+% · Deliver success \d+%/.test(ht) && /Leads by/.test(ht), "handoff: how the party and each crawler lead");
  await h.ctx.close();
});

await step("Deeper and personal: deep link, flex, synergies, thrive, notes, calendar, log, roles, Connect, sheet, rulebook", async () => {
  const { app, page, ctx } = await open("?variant=raw&meAs=avery&deep=1&cal=1");
  await partyReady(app);
  // Party: This week reads the calendar; Connect season is on
  const wk = app.locator("section", { has: app.getByRole("heading", { name: "This week", exact: true }) });
  await wk.getByText("Duel with Priya tomorrow").waitFor({ timeout: 20000 });
  const wt = await wk.innerText();
  // Marcus has three things, folded into one row with a brief list
  check(/3 things for Marcus\nRecognize · Add duel \(1:1\) notes · Set a quest/.test(wt), "after a calendar duel: add notes, not a nag");
  check(/Connect in 20 days: prep \d crawlers?/.test(wt), "Connect season item in This week");
  check(!/Elena 1:1|Party battle/.test(wt), "group battles and cancelled 1:1s aren't duels");
  const season = app.locator("#connect-season");
  await season.waitFor({ timeout: 15000 });
  const st = await season.innerText();
  check(/Connect season/.test(st) && /20 days left/.test(st) && /Priya Shah/.test(st), "Connect season card with a row per crawler");
  check(/Path not discussed this period/.test(st), "Connect gaps are specific");
  const ins = app.locator("section[aria-labelledby=insights-heading]");
  await ins.getByText(/to lead it:/).first().waitFor({ timeout: 15000 });
  check(true, "co-op phases name who could lead them");

  // Crawler sheet, through the "Duel soon" row: a deep link to Priya's Duel region (lib/deep-link)
  await wk.getByRole("link", { name: /Duel with Priya tomorrow/ }).click();
  await app.getByRole("heading", { name: "Priya Shah", level: 1 }).waitFor({ timeout: LOAD_MS });
  await settled(page);
  const jump = app.getByRole("navigation", { name: "Priya's sheet" });
  // Landed: the region holds focus and its top sits just under the top bar and the jump bar, inside the window.
  const landed = async (id, what) => check(await landedOnSheet(page, id, LOAD_MS), `${what}: in view under the top bar and the jump bar, and focused`);
  await landed("crawler-duel", "\"Duel soon\" opens the Duel region");
  check((await app.locator("[data-focus-look=faded]").count()) === 0, "a deep link starts no Focus mode: nothing fades");
  const width = page.viewportSize();
  for (const [w, chip, id] of [[390, "Lead", "crawler-lead"], [900, "Grow", "crawler-grow"]]) {
    await page.setViewportSize({ width: w, height: 900 });
    await settled(page);
    await jump.getByRole("link", { name: chip, exact: true }).click();
    await landed(id, `the jump bar's ${chip} chip at ${w} px`);
  }
  await page.setViewportSize(width);
  check((await jump.getByRole("link").count()) === 5, "jump bar: Sheet, Lead, Grow, Duel, Connect");
  for (const g of ["Sheet", "Lead", "Grow", "Duel", "Connect"]) check(await app.getByRole("region", { name: g, exact: true }).count() === 1, `${g} region`);
  const syn = app.locator("section[aria-labelledby=synergy-heading]");
  check(/Woo #1 \+ Communication #2/.test(await syn.innerText()) && /Wins people over/.test(await syn.innerText()), "synergies read their top pair (a known one)");
  const lens = app.locator("section[aria-labelledby=lens-heading]");
  const lt = await lens.innerText();
  check(/Talk with them/.test(lt) && /Hand them work/.test(lt) && /Recognize them/.test(lt), "flex: talk, delegate, recognize");
  check(/Natural allies|Complements|Flex needed/.test(lt), "flex rapport named");
  await app.getByRole("button", { name: /Woo/ }).first().click();
  await app.getByText("How they can thrive").first().waitFor({ timeout: 10000 });
  check(/meet new people and win them over/.test(await app.locator("section[aria-labelledby=report-heading]").innerText()), "their report's thrive section shown");
  const mcc = app.locator("section", { has: app.getByRole("heading", { name: /Lead Priya/ }) });
  await mcc.getByText(/Thrives when/).waitFor({ timeout: 15000 });
  check(true, "Care uses how they thrive, in their words");
  const prep = app.locator("section", { has: app.getByRole("heading", { name: /Duel prep \(1:1\)/ }) });
  await prep.getByText(/Next duel/).first().waitFor({ timeout: 15000 });
  const pt = await prep.innerText();
  check(/Last time/.test(pt) && /Comes up often: roadmap \(2 duels\)/.test(pt), "notes read back: last time, recurring topics");
  check(/Possible strain: you wrote "overwhelmed"/.test(pt), "strain cue, as you wrote it");
  check(/From your calendar: next duel/.test(pt) && /about every 2 weeks/.test(pt), "calendar: next duel and cadence");
  check(/Flex:/.test(pt) || /FLEX/i.test(pt), "flex line in duel prep");
  // Duel prep opens on the private notes, outside the PDF capture area, and says each line once.
  const prepLayout = () => prep.evaluate((sec) => {
    const priv = [...sec.querySelectorAll("h3")].find((h) => /from your private notes/i.test(h.textContent))?.closest("div");
    const capture = [...sec.querySelectorAll("p.sr-only")].find((p) => /for Priya Shah/.test(p.textContent))?.parentElement;
    return {
      heads: [...sec.querySelectorAll("h2, h3")].map((h) => h.textContent.trim()),
      excluded: !!priv?.hasAttribute("data-pdf-exclude"),
      outside: !!priv && !!capture && !capture.contains(priv) && !!(priv.compareDocumentPosition(capture) & Node.DOCUMENT_POSITION_FOLLOWING),
      items: [...(priv?.querySelectorAll("li") ?? []), ...(capture?.querySelectorAll("li") ?? [])].map((li) => li.textContent.replace(/\s+/g, " ").trim()),
      spans: !!priv && !!capture && priv.getBoundingClientRect().width >= capture.getBoundingClientRect().width,
    };
  });
  const pl = await prepLayout();
  check(/^From your private notes$/i.test(pl.heads[1] ?? ""), `duel prep opens on your private notes (${pl.heads.slice(0, 3).join(" | ")})`);
  check(pl.excluded && pl.outside, "the private block stays out of PDFs, above and outside the capture area");
  check(pl.items.length > 5 && new Set(pl.items).size === pl.items.length, `no line in duel prep appears twice (${pl.items.filter((x, i) => pl.items.indexOf(x) !== i)})`);
  const vp = page.viewportSize();
  for (const width of [390, 900, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await settled(page);
    check((await prepLayout()).spans, `the private block spans the card at ${width}`);
  }
  await page.setViewportSize(vp);
  const pathSec = app.locator("section", { has: app.getByRole("heading", { name: /Priya's path/ }) });
  check(/From your duel notes: "mentor"/.test(await pathSec.innerText()), "path hint from your notes");
  await pathSec.getByLabel("Their path").click();
  await app.getByRole("option", { name: "Guide (explore people management)" }).click();
  await waitFor(page, (x) => /"kind":\s*"path"/.test(x.files["/Team Strengths Tracker/manager-notes.json"] || ""), "path change logged privately");
  const log = app.locator("section[aria-labelledby=log-heading]");
  await log.getByText("Guide (explore people management)").waitFor({ timeout: 15000 });
  const lg = await log.innerText();
  check(/Duel \(1:1\)/.test(lg) && /Recognized · Assist/.test(lg) && /Path/.test(lg), "campaign log: duels, recognition by circle, path change");
  const rosterPriya = JSON.parse((await state(page)).files["/Team Strengths Tracker/roster.json"]).people.find((p) => p.name === "Priya Shah");
  check(rosterPriya && !("log" in rosterPriya) && !("path" in rosterPriya) && !/Explore people management|overwhelmed|"kind"/.test(JSON.stringify(rosterPriya)), "path, log and notes stay out of the shared roster");
  const con = app.locator("section", { has: app.getByRole("heading", { name: /Connect prep/ }) });
  check(await con.getByLabel("Next Connect").inputValue() !== "", "Connect dates in Connect prep");
  const SETTINGS = "/Team Strengths Tracker/team-settings.json";
  const savedNext = JSON.parse((await state(page)).files[SETTINGS]).connectDate;
  await con.getByLabel("Next Connect").fill("0202-01-15");
  check(await con.getByText("Use a date from 2000 to 2100.").isVisible(), "a half-typed year is flagged");
  // A valid date saves 700 ms after the last keystroke (crawler-depth.tsx), so 1200 ms with no write shows
  // the half-typed year is never saved; there is no event for "didn't happen".
  // elapsed-time: proves an absence
  await page.waitForTimeout(1200);
  check(JSON.parse((await state(page)).files[SETTINGS]).connectDate === savedNext, "and never saved");
  await con.getByLabel("Next Connect").fill("2027-01-15");
  await waitFor(page, (x) => JSON.parse(x.files["/Team Strengths Tracker/team-settings.json"]).connectDate === "2027-01-15", "a real date saves");
  check(!(await con.getByText("Use a date from 2000 to 2100.").isVisible()), "hint clears once the date is real");

  // Their character sheet, with the path only when you include it
  await app.getByRole("button", { name: "Email Priya" }).click();
  let dlg = app.getByRole("dialog", { name: /Email Priya their summary/ });
  await dlg.waitFor();
  check(await dlg.getByText(/Include what they told you they want next/).isVisible(), "opt-in for their path");
  await dlg.getByRole("button", { name: "Send" }).click();
  await waitFor(page, (x) => x.emails.length === 1, "sheet email");
  let body = (await state(page)).emails[0].Body;
  const sheetPdf = (await state(page)).emails[0].Attachments?.[0];
  const pdfBytes = sheetPdf ? Buffer.from(sheetPdf.ContentBytes, "base64") : Buffer.alloc(0);
  const pdfPages = (pdfBytes.toString("latin1").match(/\/Type \/Page[^s]/g) || []).length;
  console.log("SHEET_PDF_PAGES", pdfPages, pdfBytes.length);
  (await import("node:fs")).writeFileSync(path.join(OUT, "sheet-deep.pdf"), pdfBytes);
  check(pdfBytes.subarray(0, 5).toString() === "%PDF-", "sheet email carries a real PDF, even with long private sections");
  check(pdfPages >= 1 && pdfPages <= 6, "PDF holds only the shareable sheet, not the manager sections");
  const sheetContent = pdfContent(pdfBytes);
  check(sheetContent.ok, `sheet PDF shows the page, not a flat colour (${sheetContent.note})`);
  check(/How you tend to lead/.test(body) && /How your top themes work together/.test(body) && !/What you want next/.test(body), "sheet without the path by default");
  check(!/Crawler|Duel \(|Battle \(/.test(body.replace(/<[^>]+>/g, " ")), "plain wording to the crawler");
  await app.getByRole("button", { name: "Email Priya" }).click();
  dlg = app.getByRole("dialog", { name: /Email Priya their summary/ });
  await dlg.waitFor();
  await dlg.getByLabel(/Include what they told you they want next/).click();
  await dlg.getByRole("button", { name: "Send" }).click();
  await waitFor(page, (x) => x.emails.length === 2, "sheet email with path");
  body = (await state(page)).emails[1].Body;
  check(/What you want next/.test(body) && /Explore people management/.test(body), "path included when you choose");
  await page.evaluate(() => (window.__e2e.emails.length = 0));

  // Tactics: roles, strain in the care check, your party map, tracked self-check
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Tactics" }).click();
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Encounters" }).click();
  await app.getByRole("heading", { name: "Encounters", level: 1 }).waitFor({ timeout: LOAD_MS });
  await app.getByRole("tab", { name: "Battle kit (meetings)" }).click();
  await app.getByText("Facilitator:").first().waitFor({ timeout: 10000 });
  check(true, "battle exercises name a facilitator");
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Tactics" }).click();
  await app.getByRole("tab", { name: "Care check" }).click();
  await app.getByText(/you wrote "overwhelmed"/).waitFor({ timeout: 10000 });
  check(true, "care check surfaces strain from your notes");
  await app.getByRole("tab", { name: "Your leadership" }).click();
  await app.getByRole("heading", { name: "Your party, through your eyes" }).waitFor({ timeout: 10000 });
  const yl = await app.locator("main").innerText();
  check(/Natural allies|Complements|Flex needed/.test(yl) && /Your synergies/i.test(yl), "party flex map and your synergies");
  await app.getByRole("checkbox", { name: /^Coach:/ }).click();
  await app.getByRole("img", { name: /^Coach history: 1 of the last 8 weeks/ }).waitFor({ timeout: 10000 });
  check(true, "8-week history is announced and updates at once");
  await waitFor(page, (x) => /"selfChecks"/.test(x.files["/Team Strengths Tracker/team-settings.json"] || ""), "self-check saved");
  await app.getByText(/This week: 1 of 6/).waitFor({ timeout: 10000 });
  check(true, "self-check tracked this week");
  await app.getByRole("checkbox", { name: /^Care:/ }).click();
  await app.getByRole("checkbox", { name: /^Model:/ }).click();
  await waitFor(page, (x) => { const w = Object.values(JSON.parse(x.files["/Team Strengths Tracker/team-settings.json"]).selfChecks || {})[0] || []; return w.length === 3; }, "quick ticks all saved, in order");
  check(await app.getByRole("checkbox", { name: /^Model:/ }).isChecked(), "ticks show at once and stick");

  // Handbook: the rulebook for Gestalt
  await app.getByRole("contentinfo").getByRole("link", { name: "Player's handbook" }).click();
  await app.getByRole("heading", { name: "Rulebook for Gestalt" }).waitFor({ timeout: 15000 });
  const RB = "/Team Strengths Tracker/mordecai-rulebook.md";
  const auto = (await state(page)).files[RB] || "";
  // The rulebook's header carries the current version and it lists every release (with its name where the name has no {term}), newest first as in versions.ts.
  const releasesListed = RELEASE_VERSIONS.every((v) => auto.includes(`### v${v} · ${RELEASE_NAMES[v] ?? ""}`));
  check(new RegExp(`^<!-- mordecai-rulebook ${APP_VERSION.replaceAll(".", "\\.")}\\+[0-9a-f]{8} -->`).test(auto) && /## Loot boxes \(sending suggestions to Mordecai\)/.test(auto) && /## Features/.test(auto) && releasesListed && /### v1\.9\.0 · Plain.s own name/.test(auto) && /## Boss Rooms/.test(auto), "rulebook saved by itself, with version, features and loot format");
  check((await state(page)).calls.filter((c) => c.op === "CreateFile" && c.q.name === "mordecai-rulebook.md").length === 1, "written once per update, not on every page");
  await app.getByRole("button", { name: "Save to OneDrive" }).click();
  await waitFor(page, (x) => /# Mordecai rulebook/.test(x.files["/Team Strengths Tracker/mordecai-rulebook.md"] || ""), "rulebook saved next to the roster");
  check(/Synergies/.test(await app.locator("main").innerText()) && /Adventure log/.test(await app.locator("main").innerText()), "glossary covers the new terms");
  await shot(page, "70-deeper");
  await ctx.close();
});
}
