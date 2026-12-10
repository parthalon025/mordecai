import fs from "node:fs";
import path from "node:path";

import { pdfContent } from "../pdf-ink.mjs";

export const covers = [
  "tests/e2e/pdf-ink.mjs",
  "src/lib/ranks.ts",
  "src/lib/report-import.ts",
  "src/lib/ingest/*.ts",
  "src/components/strengths/rank-fixer.tsx",
  "src/lib/report-sections.ts",
  "src/lib/theme-parse.ts",
  "src/lib/insights-store.ts",
  "src/lib/badge-image.ts",
  "src/lib/roster-write.ts",
  "src/components/strengths/profile-dialog.tsx",
  "src/lib/crawler-intake.ts",
  "src/components/strengths/person-insights.tsx",
  "src/components/strengths/team-insights.tsx",
  "src/components/strengths/crawler-depth.tsx",
  "src/pages/person.tsx",
  "src/lib/close-out.ts",
  "src/lib/boss-session.ts",
  "src/lib/boss-why.ts",
  "src/components/strengths/remove-crawler-dialog.tsx",
  "src/pages/home.tsx",
  "src/pages/partnerships.tsx",
  "src/pages/tactics.tsx",
  "src/components/strengths/entra-picker.tsx",
  "src/components/strengths/pick-in-entra-dialog.tsx",
  "src/lib/crawler-sheet.ts",
  "src/lib/directory.ts",
  "src/lib/directory-cmr.ts",
  "src/lib/directory-team.ts",
  "src/hooks/use-directory.ts",
  "src/hooks/use-match-on-read.ts",
  "src/hooks/use-removal.ts",
];

export async function steps({ step, check, open, partyReady, pickInEntra, state, waitFor, settled, shot, withClipboard, OUT, HERE, LOAD_MS, testDay }) {
await step("Add crawler: import a Gallup report PDF", async () => {
  const r = await open("?variant=raw");
  const { app, page } = r;
  const FX = path.join(HERE, "fixtures") + "/";
  await partyReady(app);
  await app.getByRole("button", { name: "Add crawler", exact: true }).click();
  let dlg = app.getByRole("dialog", { name: /Add a crawler/ });
  await dlg.waitFor();
  // not a report
  await dlg.locator('input[type="file"]').setInputFiles(FX + "budget.pdf");
  await dlg.getByText(/No CliftonStrengths themes found in this PDF/).waitFor({ timeout: 20000 });
  check(true, "non-report PDF rejected with a clear message");
  // Top 5 report
  await dlg.locator('input[type="file"]').setInputFiles(FX + "Park-Jordan-SF_TOP_5.pdf");
  await dlg.getByText("Park-Jordan-SF_TOP_5.pdf").waitFor({ timeout: 20000 });
  await dlg.getByTestId("entra-pick").waitFor({ timeout: 15000 });
  check((await dlg.getByLabel("Name", { exact: true }).inputValue()) === "Jordan Park" && (await dlg.getByTestId("entra-pick").innerText()).includes("jordan.park@contoso.com"), "the report's name picks its one match in Entra ID");
  check(await dlg.getByText(/5 themes found/).isVisible(), "5 themes found");
  check(!(await dlg.getByText(/No CliftonStrengths themes found/).count()), "earlier error cleared");
  check(!(await dlg.getByLabel(/Or type or paste themes/).count()), "manual box hidden while a report is attached");
  await dlg.getByLabel(/agreed to share these results/).click();
  await dlg.getByRole("button", { name: "Add to party" }).click();
  await app.getByRole("heading", { name: "Jordan Park", level: 1 }).waitFor({ timeout: LOAD_MS });
  let roster = JSON.parse((await state(page)).files["/Team Strengths Tracker/roster.json"]);
  const j = roster.people.find((p) => p.name === "Jordan Park");
  check(j && j.themes.map((t) => t.theme).join(",") === "Achiever,Relator,Focus,Learner,Arranger", `Top 5 order saved (${j && j.themes.map((t) => t.theme).join(",")})`);
  check(j && j.dominantDomain === "Executing", "dominant domain from the report");
  check(j && /^\d{4}-\d{2}-\d{2}$/.test(j.sharedWithConsent || ""), "consent date saved");
  check(j && JSON.stringify(j.identity) === JSON.stringify({ source: "entra-id", id: "u-jordan", mail: "jordan.park@contoso.com" }), `who they are in Entra ID is saved with them (${JSON.stringify(j && j.identity)})`);
  check(await app.getByText(/Shared with consent/).isVisible(), "consent shown on the crawler page");
  check(await app.getByText("Top 5 only").isVisible(), "Top 5 only badge");
  await app.getByRole("button", { name: "Ask for All 34" }).click();
  const a34 = app.getByRole("dialog", { name: /Ask Jordan for their full 34/ });
  check((await a34.getByLabel("To", { exact: true }).inputValue()) === "jordan.park@contoso.com", "All 34 request addressed from Entra ID");
  await a34.getByRole("button", { name: "Cancel" }).click();
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Party" }).click();
  const cov = app.locator("section", { has: app.getByRole("heading", { name: /^Level/ }) });
  await cov.getByText(/Top 5 only · 1/).waitFor({ timeout: 15000 });
  check(await cov.getByRole("button", { name: "Ask 1 for All 34" }).isVisible(), "Top 5-only group with bulk request");
  // All 34 report; a pick made before the import is kept, removing the file brings the manual box back
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Party" }).click();
  await app.getByRole("button", { name: "Add crawler", exact: true }).click();
  dlg = app.getByRole("dialog", { name: /Add a crawler/ });
  await pickInEntra(dlg, "Okafor", "Sam Okafor");
  await dlg.locator('input[type="file"]').setInputFiles(FX + "Okafor-Sam-ALL_34.pdf");
  await dlg.getByText(/34 themes found/).waitFor({ timeout: 20000 });
  await dlg.getByRole("button", { name: "Remove imported report" }).click();
  check(await dlg.getByLabel(/Or type or paste themes/).isVisible(), "manual entry returns after removing the file");
  await dlg.locator('input[type="file"]').setInputFiles(FX + "Okafor-Sam-ALL_34.pdf");
  await dlg.getByText(/34 themes found/).waitFor({ timeout: 20000 });
  check((await dlg.getByLabel("Name", { exact: true }).inputValue()) === "Sam Okafor" && (await dlg.getByTestId("entra-pick").isVisible()), "the earlier pick is kept through the import");
  await dlg.getByLabel(/agreed to share these results/).click();
  await dlg.getByRole("button", { name: "Add to party" }).click();
  await app.getByRole("heading", { name: "Sam Okafor", level: 1 }).waitFor({ timeout: LOAD_MS });
  roster = JSON.parse((await state(page)).files["/Team Strengths Tracker/roster.json"]);
  const sm = roster.people.find((p) => p.name === "Sam Okafor");
  check(sm && sm.identity && sm.identity.id === "u-sam", "saved with the picked person's Entra ID");
  const want = JSON.parse(fs.readFileSync(FX + "all34-order.json", "utf8"));
  check(sm && sm.themes.length === 34 && sm.themes.map((t) => t.theme).join(",") === want.join(","), "all 34 saved in report order");
  check(sm && sm.dominantDomain === "Strategic Thinking", "All 34 dominant domain");
  await r.ctx.close();
});

await step("Insights: report text, 1:1 prep, team insights, team stage", async () => {
  const r = await open("?variant=raw");
  const { app, page } = r;
  const FX = path.join(HERE, "fixtures") + "/";
  await partyReady(app);
  // Team insights
  const ti = app.locator("section", { has: app.getByRole("heading", { name: "Party insights" }) });
  await ti.waitFor();
  const over = ti.locator("div", { has: app.getByRole("heading", { name: "Overused strengths" }) }).last();
  check(/Learner\s*3 of 4/.test((await over.innerText()).replace(/\n/g, " ")), "shared theme flagged (Learner 3 of 4)");
  check(await ti.getByText(/Learning for its own sake/).isVisible(), "risk prompt for the shared theme");
  check(await ti.getByText(/Admit one of your own mistakes/).isVisible(), "psychological safety prompts");
  check(await ti.getByText(/Themes no one has in their top 10/).isVisible(), "blind-spot themes listed");
  // Team stage
  await ti.getByRole("combobox", { name: "Party stage" }).click();
  await app.getByRole("option", { name: "Storming" }).click();
  await ti.getByText(/Treat conflict as normal/).waitFor({ timeout: 15000 });
  check(/Marcus/.test(await ti.innerText()), "lean-on people for the stage");
  await waitFor(page, (x) => JSON.parse(x.files["/Team Strengths Tracker/team-settings.json"] || "{}").stage === "storming", "team stage saved");
  let st = await state(page);
  check(true, "team stage saved");
  // Import All 34 with personal sections
  await app.getByRole("button", { name: "Add crawler", exact: true }).click();
  const dlg = app.getByRole("dialog", { name: /Add a crawler/ });
  await dlg.locator('input[type="file"]').setInputFiles(FX + "Okafor-Sam-ALL_34.pdf");
  await dlg.getByText(/personal insights for 2 themes/).waitFor({ timeout: 20000 });
  await dlg.getByLabel(/agreed to share these results/).click();
  await dlg.getByRole("button", { name: "Add to party" }).click();
  await app.getByRole("heading", { name: "Sam Okafor", level: 1 }).waitFor({ timeout: LOAD_MS });
  await waitFor(page, (s) => /sam okafor/.test(s.files["/Team Strengths Tracker/report-insights.json"] || ""), "report insights saved", 15000).catch(() => {});
  st = await state(page);
  const ins = JSON.parse(st.files["/Team Strengths Tracker/report-insights.json"] || "{}");
  const sam = ins.people && ins.people["sam okafor"];
  check(sam && sam.themes.Strategic && /three routes/.test(sam.themes.Strategic.unique), "personal report text saved separately");
  const rosterNow = JSON.parse(st.files["/Team Strengths Tracker/roster.json"]);
  check(!JSON.stringify(rosterNow).includes("three routes"), "report text kept out of Gestalt's roster");
  const words = app.locator("section", { has: app.getByRole("heading", { name: /In Sam's words/ }) });
  await words.getByRole("button", { name: /Strategic/ }).click();
  check(await words.getByText(/sketches three routes/).isVisible(), "personal 'why it's unique' shown");
  check(await app.getByRole("table").getByText("You weigh alternative paths fast and pick the best one.").isVisible(), "Claim it uses their own report");
  // 1:1 prep
  const prep = app.locator("section", { has: app.getByRole("heading", { name: /Duel prep \(1:1\)/ }) });
  await prep.getByText(/Style: Directing/).waitFor({ timeout: 15000 }).catch(() => {});
  check(await prep.getByText(/Style: Directing/).isVisible(), "leadership style suggested (no quest yet)");
  check(await prep.getByText(/Give them the problem, not the solution/).isVisible(), "motivation moves for their domain");
  check(await prep.getByText("You weigh alternative paths fast and pick the best one.").isVisible(), "their-report excerpt in prep");
  await prep.getByRole("button", { name: "Email to me" }).click();
  const em = app.getByRole("dialog", { name: /Email yourself the duel prep \(1:1\)/ });
  check((await em.getByLabel("To", { exact: true }).inputValue()) === "dana.whitfield@contoso.com", "prep goes to the signed-in manager");
  await em.getByRole("button", { name: "Send" }).click();
  await waitFor(page, (x) => x.emails.some((e) => /Duel prep \(1:1\): Sam Okafor/.test(e.Subject)), "prep email");
  const pe = (await state(page)).emails.find((e) => /Duel prep \(1:1\)/.test(e.Subject));
  check(/Motivate/.test(pe.Body) && /Watch for/.test(pe.Body), "prep email content");
  await settled(page);
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), prep.getByRole("button", { name: "Download prep" }).click()]);
  const f = path.join(OUT, dl.suggestedFilename());
  await dl.saveAs(f);
  const prepPdf = fs.readFileSync(f);
  check(prepPdf.subarray(0, 5).toString() === "%PDF-" && dl.suggestedFilename() === "Duel prep (1-1) Sam Okafor.pdf", `prep PDF downloads (${dl.suggestedFilename()})`);
  const prepContent = pdfContent(prepPdf);
  check(prepContent.ok, `prep PDF shows the page, not a flat colour (${prepContent.note})`);
  // You and them, not in roster yet
  const lens = app.locator("section", { has: app.getByRole("heading", { name: /You and Sam/ }) });
  check(await lens.getByRole("button", { name: "Add my profile" }).isVisible(), "prompt to add the manager's own profile");
  await shot(page, "08-insights-person");
  await r.ctx.close();
});

await step("You and them: manager in the roster", async () => {
  const r = await open("?variant=raw&meAs=avery");
  const { app } = r;
  await partyReady(app);
  // The manager's own Profile reaches This week and Lead this week, which leave them out
  const wk = app.locator("#this-week");
  await wk.getByText(/things for Priya|with Priya|Priya/).first().waitFor({ timeout: 20000 });
  const showAll = wk.getByRole("button", { name: /^Show all/ });
  if (await showAll.count()) await showAll.click();
  const lead = app.locator("section", { has: app.getByRole("heading", { name: /Lead this week/ }) });
  await lead.waitFor({ timeout: 15000 });
  // Lead this week's moves (the Party's principles below them describe the whole Party, the manager included)
  const moves = (await lead.innerText()).split("Leadership principles in this party")[0];
  check(!/Avery/.test(await wk.innerText()) && /Ask Priya, Marcus and Elena what they want next/.test(moves) && !/Avery/.test(moves), "This week and Lead this week leave the manager out");
  await app.getByRole("table", { name: /CliftonStrengths rank/ }).getByRole("link", { name: "Priya Shah" }).click();
  const lens = app.locator("section", { has: app.getByRole("heading", { name: /You and Priya/ }) });
  await lens.getByText(/You want it done; they want it seen/).waitFor({ timeout: 20000 });
  check(true, "domain-pair tip (Executing manager, Influencing report)");
  check(/Relator|Analytical|Focus/.test(await lens.innerText()), "common ground listed");
  await app.getByRole("table", { name: /CliftonStrengths rank/ }).getByRole("link", { name: "Avery Brooks" }).click().catch(() => {});
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Party" }).click();
  await app.getByRole("table", { name: /CliftonStrengths rank/ }).getByRole("link", { name: "Avery Brooks" }).click();
  await app.getByText(/This is your profile/).waitFor({ timeout: 15000 });
  check(true, "own profile recognized");
  await r.ctx.close();
});

await step("Add crawler: an image upload points to Gestalt", async () => {
  const { app, page } = await open("?variant=raw");
  await partyReady(app);
  // 1x1 transparent PNG written outside the app folder
  const png = path.join(OUT, "report-picture.png");
  fs.writeFileSync(png, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64"));
  await app.getByRole("button", { name: "Add crawler", exact: true }).click();
  const dlg = app.getByRole("dialog", { name: /Add a crawler/ });
  await dlg.waitFor();
  await dlg.locator('input[type="file"]').setInputFiles(png);
  const alert = dlg.getByRole("alert");
  await alert.getByText(/can't read pictures of a report/).waitFor({ timeout: 20000 });
  check(await alert.getByText(/attach the image in a Gestalt chat/).isVisible(), "image: says what to ask Gestalt, if the organization has one");
  check(!(await alert.getByRole("button", { name: "Ask Gestalt" }).count()) && (await alert.getByRole("button", { name: "Paste the ranked list" }).isVisible()), "image: with no Gestalt set up, paste or by hand is offered, not a chat");
  check(!/team/i.test(await alert.innerText()), "image: never says team");
  // The real clipboard, read back from the top-level page (the host does not delegate it to the app frame, and the copy still works).
  const copied = await withClipboard(page, async ({ sentinel, text }) => {
    await alert.getByRole("button", { name: "Copy details" }).click();
    await app.locator("[data-sonner-toast]").filter({ hasText: "The details copied." }).waitFor({ timeout: 10000 });
    const got = await text();
    check(got !== sentinel, "image: Copy details put the details on the clipboard");
    return got;
  });
  check((await dlg.getByLabel(/Select the details below/).count()) === 0, "image: no hand-copy box when the copy worked");
  check(/"errorClass": "image"/.test(copied), "image: details name the class");
  check(!/iVBOR|PNG/.test(copied), "image: details hold no image content");
});
await step("Add crawler: import issues never dead-end", async () => {
  const { app, page, ctx } = await open("?variant=raw");
  const FX = path.join(HERE, "fixtures") + "/";
  await partyReady(app);
  await app.getByRole("button", { name: "Add crawler", exact: true }).click();
  const dlg = app.getByRole("dialog", { name: /Add a crawler/ });
  await dlg.waitFor();
  // Sensitivity-labeled copy: plain message, the ways forward, never a hint to touch the label.
  await dlg.locator('input[type="file"]').setInputFiles(FX + "protected-label.pdf");
  const alert = dlg.getByRole("alert");
  await alert.getByText(/has a Microsoft sensitivity label that locks its content/).waitFor({ timeout: 20000 });
  check(await alert.getByText(/download the report again from Gallup's site/).isVisible(), "protected: suggests a fresh download from Gallup");
  check(!/remov|downgrad|your label/i.test(await alert.innerText()), "protected: never suggests changing the label");
  check(!(await dlg.getByText(/scan/i).count()), "protected is not called a scan");
  // A browser that refuses the copy command too: the details show, selected, for copying by hand (inside the modal dialog).
  await page.frame({ url: /\/v1\/dev\// }).evaluate(() => { document.execCommand = () => false; });
  await alert.getByRole("button", { name: "Copy details" }).click();
  const details = alert.getByLabel(/Select the details below/);
  await details.waitFor({ timeout: 10000 });
  const copied = await details.inputValue();
  check(/"errorClass": "protected"/.test(copied) && /"fileNamePattern": "x-x\.pdf"/.test(copied), "details name the class");
  check(!/Achiever|Reyes|This PDF file/.test(copied), "details hold nothing personal or from the report");
  // Enter Top 5 by hand
  await alert.getByRole("button", { name: "Enter the order by hand" }).click();
  const fixer = dlg.getByRole("group", { name: "Rank order" });
  const top5 = ["Achiever", "Relator", "Focus", "Learner", "Arranger"];
  for (const [i, t] of top5.entries()) await fixer.getByLabel(`Rank ${i + 1}`, { exact: true }).selectOption(t);
  check(await fixer.getByText("5 of 5 placed").isVisible(), "manual Top 5 placed");
  await pickInEntra(dlg, "Taylor", "Taylor Reed");
  await dlg.getByLabel(/agreed to share these results/).click();
  await dlg.getByRole("button", { name: "Add to party" }).click();
  await app.getByRole("heading", { name: "Taylor Reed", level: 1 }).waitFor({ timeout: LOAD_MS });
  let roster = JSON.parse((await state(page)).files["/Team Strengths Tracker/roster.json"]);
  const lee = roster.people.find((p) => p.name === "Taylor Reed");
  check(lee && lee.themes.map((t) => t.theme).join(",") === top5.join(","), "manual order saved");
  // Partial All 34: found ranks are kept, the manager places the missing ones.
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Party" }).click();
  await app.getByRole("button", { name: "Add crawler", exact: true }).click();
  const d2 = app.getByRole("dialog", { name: /Add a crawler/ });
  await d2.locator('input[type="file"]').setInputFiles(FX + "Reyes-Ana-ALL_34.pdf");
  await d2.getByText(/32 of 34 ranks read/).waitFor({ timeout: 20000 });
  const f2 = d2.getByRole("group", { name: "Rank order" });
  check(await f2.getByText("32 of 34 placed").isVisible(), "partial: found ranks pre-placed");
  const want = JSON.parse(fs.readFileSync(FX + "all34-order.json", "utf8"));
  await f2.getByLabel("Rank 12", { exact: true }).selectOption(want[11]);
  await f2.getByLabel("Rank 20", { exact: true }).selectOption(want[19]);
  check(await d2.getByText(/34 themes found/).isVisible(), "partial fixed: 34 themes");
  // No one in Entra ID has the report's name: it says so, and Save waits for a pick.
  await d2.getByText(`No one in Entra ID has the report's name, "Ana Reyes". Pick who this report belongs to.`).waitFor({ timeout: 15000 });
  await d2.getByLabel(/agreed to share these results/).click();
  check(await d2.getByRole("button", { name: "Add to party" }).isDisabled(), "a report whose name matches no one can't be saved until a pick");
  await pickInEntra(d2, "Riley", "Riley Chen");
  await d2.getByRole("button", { name: "Add to party" }).click();
  await app.getByRole("heading", { name: "Riley Chen", level: 1 }).waitFor({ timeout: LOAD_MS });
  roster = JSON.parse((await state(page)).files["/Team Strengths Tracker/roster.json"]);
  check(!roster.people.some((p) => p.name === "Ana Reyes"), "the report's unmatched name is never saved");
  const ana = roster.people.find((p) => p.name === "Riley Chen");
  check(ana && ana.themes.map((t) => t.theme).join(",") === want.join(","), "partial fixed: all 34 saved in order");
  await ctx.close();
});

await step("Add crawler: typed themes are checked, not silently dropped", async () => {
  const { app, page, ctx } = await open("?variant=raw");
  await partyReady(app);
  await app.getByRole("button", { name: "Add crawler" }).click();
  const dlg = app.getByRole("dialog");
  await pickInEntra(dlg, "Kai", "Kai Long");
  await dlg.getByLabel(/Or type or paste themes/).fill("Achiever, Strategy, Focuss, Woo, banana, woo");
  await dlg.getByText(/"Strategy" isn't a CliftonStrengths theme\. Did you mean Strategic\?/).waitFor({ timeout: 10000 });
  check(await dlg.getByText("2 themes found", { exact: false }).isVisible(), "preview shows what will actually be saved");
  await dlg.getByRole("button", { name: "Use Strategic" }).click();
  await dlg.getByRole("button", { name: "Use Focus" }).click();
  check((await dlg.getByLabel(/Or type or paste themes/).inputValue()) === "Achiever, Strategic, Focus, Woo, banana, woo", "fixes replace the word where it was typed");
  check(await dlg.getByText("4 themes found", { exact: false }).isVisible(), "fixed themes now count");
  await dlg.getByLabel(/agreed to share these results/).click();
  await dlg.getByRole("button", { name: "Add to party" }).click();
  await app.getByRole("heading", { name: "Kai Long", level: 1 }).waitFor({ timeout: LOAD_MS });
  const r = JSON.parse((await state(page)).files["/Team Strengths Tracker/roster.json"]);
  const robin = r.people.find((p) => p.name === "Kai Long");
  check(robin && robin.themes.map((t) => t.theme).join(",") === "Achiever,Strategic,Focus,Woo", `saved ranking matches the fixed list (${robin && robin.themes.map((t) => t.theme).join(",")})`);
  await ctx.close();
});

// Remove (ADR 0013): Elena has a Quest, an ended Alliance with Avery, a Loot box, and is the partner on Avery's Quest. In a Boss Room Session
// she never joined, Priya's saved why line names her (ADR 0018).
const ROSTER = "/Team Strengths Tracker/roster.json", PLANS = "/Team Strengths Tracker/development-plans.json", LOOT = "/Team Strengths Tracker/gestalt-loot.json", SESSIONS = "/Team Strengths Tracker/boss-sessions.json";
const ROOM = { key: "room-rm-e2e", source: "custom", title: "Launch slip", category: "customer-escalation", role: "general", pressures: ["time"], happening: "x", involved: "x", stakes: "x", success: "x", constraints: "x", type: "single", referenceType: "none", updated: "",
  approaches: [["A", "Executing"], ["B", "Influencing"], ["C", "Relationship Building"], ["D", "Strategic Thinking"]].map(([id, domain]) => ({ id, text: `Approach ${id}`, domain })) };
// Refs are out of the mock form's range, so a read of the votes finds nothing.
const whySession = () => ({ id: "rm-s1", roomKey: ROOM.key, room: ROOM, group: { key: "party", name: "Party", members: ["Avery Brooks", "Priya Shah"] }, date: testDay(-20),
  settings: { wantToLead: false, approachRound: false, managerVotes: false, excludeManager: false }, windows: [{ id: "rm-w1", kind: "vote1", move: "main", open: `${testDay(-20)}T09:00:00Z`, close: `${testDay(-20)}T09:05:00Z` }],
  status: "closed", approachOrder: ["A", "B", "C", "D"], domainOrder: [], chosen: null, tieBreak: false, moves: [], endedEarly: false, revealedAt: "", review: { planned: "", happened: "", why: "", sustain: "", improve: "" },
  loadouts: [{ window: "rm-w1", voter: "priya.shah@contoso.com", picks: ["Woo", "Communication", "Activator"], want: null, most: null, least: null, ref: "901", submitted: `${testDay(-20)}T09:01:00Z`, flags: {} }],
  held: [], decisions: [], outcomes: [], cursor: 999, startRef: 900, overrides: { assign: {}, ignore: [] }, currentMove: "main", stepAt: "", stepSeconds: 0, source: "forms", totalsKey: "rm-s1",
  whyText: { "901": "Ask Elena Ruiz about the long term" }, reasons: { "901": { tags: ["long term"], matches: null } } });
const leaver = () => ({
  [ROSTER]: JSON.stringify({ people: [
    { name: "Avery Brooks", themes: ["Achiever", "Focus", "Discipline", "Responsibility", "Learner"], dominantDomains: ["Executing"], sharedWithConsent: testDay(-60) },
    { name: "Priya Shah", themes: ["Woo", "Communication", "Activator", "Relator", "Analytical"], dominantDomains: ["Influencing"], sharedWithConsent: testDay(-60) },
    { name: "Elena Ruiz", themes: ["Strategic", "Ideation", "Futuristic", "Command", "Arranger"], dominantDomains: ["Strategic Thinking"], sharedWithConsent: testDay(-60) },
  ], pairingHistory: [
    { names: ["Avery Brooks", "Elena Ruiz"], date: testDay(-40), status: "ended", endedOn: testDay(-10) },
    { names: ["Avery Brooks", "Priya Shah"], date: testDay(-5), status: "active" },
  ] }),
  [PLANS]: JSON.stringify({ version: 1, plans: [
    { person: "Avery Brooks", goal: "Run the launch checklist", leadTheme: "Achiever", approach: "", partner: "Elena Ruiz", email: "", keyResult: "", checkIn: testDay(7), status: "in-progress", updatedAt: testDay(-3) },
    { person: "Elena Ruiz", goal: "Map the partner roadmap", leadTheme: "Strategic", approach: "", partner: "", email: "", keyResult: "", checkIn: testDay(7), status: "in-progress", updatedAt: testDay(-3) },
  ] }),
  [LOOT]: JSON.stringify({ schemaVersion: 1, boxes: [
    { id: "rm-1", created: testDay(-2), about: ["Elena Ruiz"], kind: "insight", title: "Ask Elena for the long view", text: "Her Futuristic pulls the room forward." },
    { id: "rm-2", created: testDay(-2), about: ["Priya Shah"], kind: "insight", title: "Priya opens doors", text: "Her Woo brings new partners in." },
  ] }),
  [SESSIONS]: JSON.stringify({ version: 1, sessions: [whySession()] }),
});
const whyAfter = (all) => JSON.parse(all[SESSIONS]).sessions[0].whyText["901"];
const files = async (page) => (await state(page)).files;
const names = (text, who) => new RegExp(who, "i").test(text);
// The fixture's Crawlers have no stored identity; each one exactly one person in Entra ID matches is linked once the app has read the roster.
const linkedOnLoad = (page, n) => waitFor(page, (s) => (String(s.files[ROSTER] || "").match(/"identity"/g) || []).length === n, `${n} Crawlers linked on load`, LOAD_MS);

await step("Remove a crawler: counts first, then no Quest, ended Alliance or Loot box names them", async () => {
  const { app, page, ctx } = await open("?variant=raw&route=" + encodeURIComponent("people/Elena%20Ruiz"), { files: leaver() });
  await app.getByRole("heading", { name: "Elena Ruiz", level: 1 }).waitFor({ timeout: LOAD_MS });
  await linkedOnLoad(page, 3);
  check(JSON.parse((await files(page))[ROSTER]).people.find((p) => p.name === "Elena Ruiz").identity.mail === "elena.ruiz@contoso.com", "a Crawler saved before linking is linked on load, by their one exact match");
  const before = await files(page);
  await app.getByRole("button", { name: "Remove", exact: true }).click();
  const dlg = app.getByRole("alertdialog");
  const list = dlg.getByRole("list", { name: "What this removes" });
  await list.waitFor({ timeout: LOAD_MS });
  const lines = await list.getByRole("listitem").allInnerTexts();
  check(["Their profile", "1 quest", "Their name as partner on 1 other quest (the quest stays)", "1 alliance that names them", "1 loot box that names them", "Their name in the text of 1 Boss Room session (the session stays)"].every((l) => lines.includes(l)), `the dialog counts each kind from the files, in the Skin's words (${JSON.stringify(lines)})`);
  check(!(await dlg.innerText()).includes("Past pairings"), "the dialog no longer says past pairings stay");
  check(!/can't be found/.test(await dlg.innerText()), "a linked Crawler's Boss Room answers are found from their stored address: no can't-be-found note");
  const now = await files(page);
  check([ROSTER, PLANS, LOOT, SESSIONS].every((p) => now[p] === before[p]), "nothing is deleted before the Manager confirms");
  await dlg.getByRole("button", { name: "Remove", exact: true }).click();
  await waitFor(page, (s) => !/Elena Ruiz/.test(s.files["/Team Strengths Tracker/roster.json"] || "Elena Ruiz"), "roster written last", LOAD_MS);
  await partyReady(app);
  const after = await files(page);
  const roster = JSON.parse(after[ROSTER]);
  check(roster.people.map((p) => p.name).join() === "Avery Brooks,Priya Shah", "the Profile leaves the roster");
  check(roster.pairingHistory.length === 1 && roster.pairingHistory[0].names.join() === "Avery Brooks,Priya Shah", `the ended Alliance goes, the other stays (${JSON.stringify(roster.pairingHistory)})`);
  const plans = JSON.parse(after[PLANS]).plans;
  check(plans.length === 1 && plans[0].person === "Avery Brooks" && plans[0].partner === "" && plans[0].goal === "Run the launch checklist", `their Quest goes; Avery's stays without the partner name (${JSON.stringify(plans)})`);
  check(JSON.parse(after[LOOT]).boxes.map((b) => b.id).join() === "rm-2", "their Loot box goes, Priya's stays");
  check(whyAfter(after) === "Ask [person] about the long term", `Priya's saved why line keeps its words, with "[person]" for them (${whyAfter(after)})`);
  check(!Object.values(after).some((t) => names(t, "Elena Ruiz")), "no file names them");
  await ctx.close();
});

await step("Remove a crawler: a file that fails is named, the profile stays, and Remove again finishes", async () => {
  const { app, page, ctx } = await open("?variant=raw&route=" + encodeURIComponent("people/Elena%20Ruiz"), { files: leaver() });
  await app.getByRole("heading", { name: "Elena Ruiz", level: 1 }).waitFor({ timeout: LOAD_MS });
  await linkedOnLoad(page, 3);
  await page.evaluate((p) => (window.__e2e.fail.update = p), LOOT);
  await app.getByRole("button", { name: "Remove", exact: true }).click();
  const dlg = app.getByRole("alertdialog");
  await dlg.getByRole("list", { name: "What this removes" }).waitFor({ timeout: LOAD_MS });
  await dlg.getByRole("button", { name: "Remove", exact: true }).click();
  const alert = dlg.getByRole("alert");
  await alert.waitFor({ timeout: LOAD_MS });
  check((await alert.innerText()) === "Couldn't update your loot boxes in OneDrive. Their profile stays on the roster until everything else has gone. Remove again to finish.", `the failed file is named to the Manager (${await alert.innerText()})`);
  let now = await files(page);
  check(names(now[ROSTER], "Elena Ruiz") && names(now[LOOT], "Elena Ruiz") && !names(now[PLANS], "Elena Ruiz"), "the Profile and the failed file stay; the other files went");
  await page.evaluate(() => (window.__e2e.fail.update = ""));
  await dlg.getByRole("button", { name: "Remove", exact: true }).click();
  await waitFor(page, (s) => !/Elena Ruiz/.test(s.files["/Team Strengths Tracker/roster.json"] || "Elena Ruiz"), "second Remove finishes", LOAD_MS);
  await partyReady(app);
  now = await files(page);
  check(!Object.values(now).some((t) => names(t, "Elena Ruiz")), "after the second Remove no file names them");
  await ctx.close();
});

await step("Remove a crawler the directory can't find: says their answers stay, removes anyway, and never claims everything went", async () => {
  // The directory knows no one by this name, so their Boss Room answers can't be found by sign-in address.
  const f = leaver();
  const roster = JSON.parse(f[ROSTER]);
  const kai = { name: "Kai Nowhere", themes: ["Learner", "Input", "Intellection", "Deliberative", "Restorative"], dominantDomains: ["Strategic Thinking"], sharedWithConsent: testDay(-60) };
  const { app, page, ctx } = await open("?variant=raw&route=" + encodeURIComponent("people/Kai%20Nowhere"), { files: { ...f, [ROSTER]: JSON.stringify({ ...roster, people: [...roster.people, kai] }) } });
  await app.getByRole("heading", { name: "Kai Nowhere", level: 1 }).waitFor({ timeout: LOAD_MS });
  await linkedOnLoad(page, 3);
  await app.getByRole("button", { name: "Remove", exact: true }).click();
  const dlg = app.getByRole("alertdialog");
  await dlg.getByRole("list", { name: "What this removes" }).waitFor({ timeout: LOAD_MS });
  check(/answers can't be found without their sign-in address, so any they gave stay in your files\./.test(await dlg.innerText()), "the dialog says their Boss Room answers can't be found");
  const button = dlg.getByRole("button", { name: "Remove", exact: true });
  check(await button.isEnabled(), "Remove is not blocked");
  await button.click();
  await waitFor(page, (s) => !/Kai Nowhere/.test(s.files[ROSTER] || "Kai Nowhere"), "the Profile leaves the roster", LOAD_MS);
  const toast = await app.getByText(/Kai Nowhere left the/).innerText({ timeout: LOAD_MS });
  check(!/Everything that named/.test(toast) && /except any/.test(toast), `the toast doesn't claim everything went (${toast})`);
  await ctx.close();
});

// Clear leftovers (ADR 0013): Elena left before Remove deleted everything, so only her Profile is gone from the roster.
const stranded = () => {
  const f = leaver();
  const roster = JSON.parse(f[ROSTER]);
  return { ...f, [ROSTER]: JSON.stringify({ ...roster, people: roster.people.filter((p) => p.name !== "Elena Ruiz") }) };
};

await step("Clear leftovers: counts first, clears only what names someone off the roster", async () => {
  const { app, page, ctx } = await open("?variant=raw", { files: stranded() });
  await partyReady(app);
  await linkedOnLoad(page, 2);
  const before = await files(page);
  await app.getByRole("button", { name: "Clear leftovers", exact: true }).click();
  const dlg = app.getByRole("alertdialog");
  const list = dlg.getByRole("list", { name: "What this clears" });
  await list.waitFor({ timeout: LOAD_MS });
  const lines = await list.getByRole("listitem").allInnerTexts();
  check(["1 quest", "Their name as partner on 1 other quest (the quest stays)", "1 alliance that names them", "1 loot box that names them", "Their name in the text of 1 Boss Room session (the session stays)"].every((l) => lines.includes(l)), `the dialog counts each kind from the files (${JSON.stringify(lines)})`);
  const now = await files(page);
  check([ROSTER, PLANS, LOOT, SESSIONS].every((p) => now[p] === before[p]), "nothing is deleted before the Manager confirms");
  await dlg.getByRole("button", { name: "Clear", exact: true }).click();
  await waitFor(page, (s) => !/Elena Ruiz/.test(s.files["/Team Strengths Tracker/roster.json"] || "Elena Ruiz"), "roster written last", LOAD_MS);
  const after = await files(page);
  const roster = JSON.parse(after[ROSTER]);
  check(roster.people.map((p) => p.name).join() === "Avery Brooks,Priya Shah" && roster.pairingHistory.map((a) => a.names.join("+")).join() === "Avery Brooks+Priya Shah", "the Party's Profiles and Alliance stay, the ended Alliance goes");
  const plans = JSON.parse(after[PLANS]).plans;
  check(plans.length === 1 && plans[0].person === "Avery Brooks" && plans[0].goal === "Run the launch checklist", "Avery's Quest stays");
  check(JSON.parse(after[LOOT]).boxes.map((b) => b.id).join() === "rm-2", "Priya's Loot box stays");
  check(whyAfter(after) === "Ask [person] about the long term", `Priya's saved why line keeps its words, with "[person]" for them (${whyAfter(after)})`);
  check(!Object.values(after).some((t) => names(t, "Elena Ruiz")), "no file names them");
  await app.getByRole("button", { name: "Clear leftovers", exact: true }).click();
  await app.getByRole("alertdialog").getByText("Nothing to clear.").waitFor({ timeout: LOAD_MS });
  check(true, "with nothing left, the dialog says nothing to clear");
  await ctx.close();
});

// ADR 0015: a Crawler's name comes only from Entra ID.
await step("Add crawler: only a pick from Entra ID saves; typing never does, and an unreachable Entra ID says so", async () => {
  const { app, page, ctx } = await open("?variant=raw");
  await partyReady(app);
  await app.getByRole("button", { name: "Add crawler", exact: true }).click();
  const dlg = app.getByRole("dialog", { name: /Add a crawler/ });
  await dlg.waitFor();
  const save = dlg.getByRole("button", { name: "Add to party" });
  const name = dlg.getByLabel("Name", { exact: true });
  await dlg.getByLabel(/Or type or paste themes/).fill("Achiever, Relator, Focus, Learner, Arranger");
  await dlg.getByLabel(/agreed to share these results/).click();
  await name.fill("Jo");
  check(await dlg.getByText("Type 3 or more letters of their name or sign-in address to search Entra ID.").isVisible(), "asks for 3 letters before searching");
  await name.fill("Jordan Park");
  await dlg.getByText("1 person in Entra ID matches. Pick the person you mean.").waitFor({ timeout: 15000 });
  check(await dlg.getByRole("option", { name: /^Jordan Park/ }).getByText("Account Manager · jordan.park@contoso.com").isVisible(), "each result shows name, job title and sign-in address");
  check(await save.isDisabled(), "typing a name that exactly matches someone doesn't turn Save on");
  await dlg.getByRole("option", { name: /^Jordan Park/ }).click();
  await dlg.getByTestId("entra-pick").waitFor();
  check(await save.isEnabled(), "picking them does");
  await name.fill("Jordan Par");
  check((await dlg.getByTestId("entra-pick").count()) === 0 && (await save.isDisabled()), "changing the text clears the pick");
  await name.fill("nobody here");
  await dlg.getByText(`No one in Entra ID matches "nobody here". Search by first name, last name or sign-in address.`).waitFor({ timeout: 15000 });
  check(await save.isDisabled(), "no match: Save stays off");
  await name.fill("priya.shah@");
  await dlg.getByRole("option", { name: /^Priya Shah/ }).waitFor({ timeout: 15000 });
  check(true, "searches by sign-in address too");
  await name.press("Escape");
  check((await dlg.getByRole("option").count()) === 0 && (await dlg.isVisible()), "Escape closes the results, not the dialog");
  await name.fill("priya.shah");
  await name.press("ArrowDown");
  await dlg.getByRole("option", { name: /^Priya Shah/ }).waitFor({ timeout: 15000 });
  // Long names and addresses fit: no sideways scroll in the dialog at phone, tablet and wide sizes.
  await dlg.getByRole("option", { name: /^Priya Shah/ }).click();
  for (const width of [390, 900, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await settled(page);
    const fits = await dlg.evaluate((el) => el.scrollWidth <= el.clientWidth + 1) && (await app.locator("html").evaluate((el) => el.scrollWidth <= el.clientWidth));
    check(fits, `the picked person fits the dialog at ${width} px`);
    await shot(page, `add-crawler-pick-${width}`);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  // Entra ID unreachable: the dialog says so, and nobody can be added.
  await page.evaluate(() => (window.__e2e.fail.directory = true));
  await dlg.getByRole("button", { name: /^Change from/ }).click();
  await name.fill("Riley");
  await dlg.getByText("Couldn't reach Entra ID, so no one can be added yet. Try again in a moment.").waitFor({ timeout: 15000 });
  check(await save.isDisabled(), "Entra ID unreachable: says so and Save stays off");
  await ctx.close();
});

await step("Match on read: a Crawler no one matches gets the pick offer, and picking links them without renaming", async () => {
  const kai = { name: "Kai Nowhere", themes: ["Learner", "Input", "Intellection", "Deliberative", "Restorative"], dominantDomains: ["Strategic Thinking"], sharedWithConsent: testDay(-60) };
  const marcus = { name: "Marcus Lee", themes: ["Empathy", "Developer", "Harmony", "Includer", "Input"], dominantDomains: ["Relationship Building"], sharedWithConsent: testDay(-60) };
  const { app, page, ctx } = await open("?variant=raw&route=" + encodeURIComponent("people/Kai%20Nowhere"), { files: { [ROSTER]: JSON.stringify({ people: [marcus, kai], pairingHistory: [] }) } });
  await app.getByRole("heading", { name: "Kai Nowhere", level: 1 }).waitFor({ timeout: LOAD_MS });
  await linkedOnLoad(page, 1);
  let roster = JSON.parse((await files(page))[ROSTER]);
  check(roster.people.find((p) => p.name === "Marcus Lee").identity.id === "u-marcus" && !roster.people.find((p) => p.name === "Kai Nowhere").identity, "the one exact match is linked on load; no match leaves the Crawler as they were");
  const offer = app.getByTestId("pick-offer");
  await offer.waitFor({ timeout: LOAD_MS });
  check((await offer.innerText()).includes("No one in Entra ID has this name. Until you pick who this crawler is, their email isn't filled in and Remove can't find their Boss Room answers."), `the page says why they aren't linked (${await offer.innerText()})`);
  await offer.getByRole("button", { name: "Pick in Entra ID" }).click();
  const dlg = app.getByRole("dialog", { name: "Pick in Entra ID" });
  await dlg.waitFor();
  // Someone another Crawler already holds is refused.
  await pickInEntra(dlg, "Marcus", "Marcus Lee");
  await dlg.getByRole("button", { name: "Link" }).click();
  await dlg.getByRole("alert").getByText(/Marcus Lee is already linked to another crawler/).waitFor({ timeout: LOAD_MS });
  check(true, "a person already linked to another Crawler is refused");
  await dlg.getByRole("button", { name: /^Change from/ }).click();
  await pickInEntra(dlg, "Kai", "Kai Long");
  await dlg.getByRole("button", { name: "Link" }).click();
  await waitFor(page, (s) => /"u-kai"/.test(s.files[ROSTER] || ""), "the pick is stored", LOAD_MS);
  roster = JSON.parse((await files(page))[ROSTER]);
  const k = roster.people.find((p) => p.identity && p.identity.id === "u-kai");
  check(k && k.name === "Kai Nowhere" && k.identity.mail === "kai.long@contoso.com", `picking links them and never renames them (${JSON.stringify(k)})`);
  await app.getByTestId("pick-offer").waitFor({ state: "detached", timeout: LOAD_MS });
  check(true, "once linked, the offer goes");
  await ctx.close();
});
}
