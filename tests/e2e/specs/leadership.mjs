export const covers = [
  "src/lib/company-model/**",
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
  "src/lib/party-overview.ts",
];

export async function steps({ step, check, open, go, partyReady, state, OUT, LOAD_MS }) {
await step("Leadership: lead this week, Model · Coach · Care per person, Connect prep", async () => {
  const { app, page, ctx } = await open("?variant=raw");
  await partyReady(app);
  const lead = app.locator("section", { has: app.getByRole("heading", { name: /Lead this week/ }) });
  await lead.waitFor({ timeout: 15000 });
  const lt = await lead.innerText();
  check(/MODEL/i.test(lt) && /COACH/i.test(lt) && /CARE/i.test(lt), "team Model · Coach · Care columns");
  check(/Microsoft CARES/.test(lt), "care points to Microsoft CARES");
  check(/Create clarity/.test(lt) && /Generate energy/.test(lt) && /Deliver success/.test(lt) && /Lightest:/.test(lt), "leadership principles balance with a move for the lightest");
  check(/no growth goal/.test(lt), "coach prompt from quest data");
  // Person page
  await app.getByRole("link", { name: /^Priya Shah/ }).first().click();
  const mcc = app.locator("section", { has: app.getByRole("heading", { name: /Lead Priya/ }) });
  await mcc.waitFor({ timeout: 15000 });
  check(await mcc.getByText(/Strongest principle:/).isVisible(), "shows their strongest leadership principle");
  check(await mcc.getByText(/Set readiness/).isVisible(), "asks for readiness before recommending a style");
  await mcc.getByLabel("Ready for their current goal?").click();
  await app.getByRole("option", { name: "Learning, and finding it hard" }).click();
  await mcc.getByText(/Coaching style/).waitFor({ timeout: 15000 });
  const f = JSON.parse((await state(page)).files["/Team Strengths Tracker/manager-notes.json"]);
  check(f.people["priya shah"].readiness.level === "struggling", "readiness saved privately");
  check(!/struggling/.test((await state(page)).files["/Team Strengths Tracker/roster.json"]), "readiness kept out of Gestalt's roster");
  check(await mcc.getByText(/Break it into smaller steps/).isVisible(), "confidence-building move matches readiness");
  const prep = app.locator("section", { has: app.getByRole("heading", { name: /Duel prep \(1:1\)/ }) });
  const prepText = await prep.innerText();
  const count = (re) => (prepText.match(re) || []).length;
  check(/MODEL · COACH · CARE/i.test(prepText) && /^Coach: /m.test(prepText) && count(/Building skill and confidence/g) === 1, "1:1 prep includes Model · Coach · Care, and the coaching how-to once");
  const privateNotes = prep.locator("div[data-pdf-exclude]").filter({ hasText: /From your private notes/i });
  check(/Style: Coaching/.test(prepText) && !/Style: Directing/.test(prepText) && count(/Learning, and finding it hard/gi) === 1 && /Learning, and finding it hard/.test(await privateNotes.innerText()), "prep focus follows the readiness you set, which shows only in your private notes");
  const con = app.locator("section", { has: app.getByRole("heading", { name: /Connect prep/ }) });
  const ct = await con.innerText();
  check(/Individual impact/i.test(ct) && /Contributing to others' success/i.test(ct) && /Building on others' work/i.test(ct), "three circles of impact");
  check(/Keep doing/i.test(ct) && /Rethink/i.test(ct), "keep doing / rethink");
  await con.getByRole("button", { name: "Email to me" }).click();
  const dlg = app.getByRole("dialog", { name: /Connect prep for Priya/ });
  await dlg.waitFor();
  check((await dlg.getByLabel(/^To/).inputValue()) === "dana.whitfield@contoso.com", "Connect prep goes to the manager");
  await dlg.getByRole("button", { name: /Cancel/ }).click();
  await page.screenshot({ path: `${OUT}/50-person-leadership.png`, fullPage: false });
  await ctx.close();
});

await step("Leadership tools: coaching, decision check, care check, your leadership, keep/rethink", async () => {
  const { app, page, ctx } = await open("?variant=raw&meAs=avery&notes=1");
  await partyReady(app);
  await app.getByRole("link", { name: /^Priya Shah/ }).first().click();
  await app.getByRole("link", { name: "Coaching conversation with Priya" }).click();
  await app.getByText("1. Open").waitFor({ timeout: 15000 });
  check(await app.getByText(/How could Woo help here/).isVisible(), "coaching flow uses their top theme");
  await app.getByLabel("After a setback").click();
  check(await app.getByText(/How are you feeling about what happened/).isVisible(), "flow changes with the conversation type");
  await app.getByRole("tab", { name: "Feedback" }).click();
  await app.getByRole("heading", { name: "Keep doing" }).waitFor({ timeout: 10000 }).catch(() => {});
  check(await app.getByRole("heading", { name: "Keep doing" }).isVisible() && (await app.getByRole("heading", { name: "Rethink" }).isVisible()), "feedback adds keep doing / rethink");
  await app.getByRole("tab", { name: "Decision check" }).click();
  await app.getByRole("heading", { name: "Give these roles" }).waitFor();
  const dt = await app.locator("main").innerText();
  check(/Devil's advocate/.test(dt) && /Closer/.test(dt), "decision roles assigned");
  await app.getByLabel("We need to decide fast").click();
  check(await app.getByText(/Observe: what's actually happening/).isVisible(), "fast decision mode");
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Tactics" }).click();
  await app.getByRole("tab", { name: "Care check" }).click();
  await app.getByRole("heading", { name: "Who to check in with" }).waitFor();
  const care = await app.locator("main").innerText();
  check(/Microsoft CARES/.test(care) && /emergency services/.test(care), "care steps include CARES and urgent help");
  await app.getByRole("tab", { name: "Your leadership" }).click();
  await app.getByRole("heading", { name: "Weekly self-check" }).waitFor({ timeout: 10000 });
  await page.screenshot({ path: `${OUT}/51-your-leadership.png` });
  await ctx.close();
  const n = await open("?variant=raw");
  await go(n.app, "Tactics");
  await n.app.getByRole("tab", { name: "Your leadership" }).click();
  await n.app.getByText("Add your own strengths to see this").waitFor({ timeout: 10000 });
  check(true, "asks the manager to add themselves first");
  await n.ctx.close();
});

await step("Leadership under the test company: its Principles and Proficiencies on screen", async () => {
  // Expected words come from tests/fixtures/company/test-company.company.json; Priya's order is worked by
  // hand from her ranks (Woo #1 = 4, Communication to Analytical #2–5 = 3, Positivity to Focus #6–10 = 2):
  // Set direction 10, Serve customers 9, Speak plainly 5, Grow people 2, Get results 2.
  const { app, ctx } = await open("?variant=raw&company=test-company");
  await partyReady(app);
  const lead = app.locator("#lead-this-week");
  await lead.getByRole("button", { name: "Show 2 more principles" }).click();
  const party = lead.getByRole("list", { name: "Leadership principles", exact: true });
  const pt = await party.innerText();
  check(["Set direction", "Grow people", "Get results", "Speak plainly", "Serve customers"].every((p) => pt.includes(p)), "the Party shows the test company's five Principles");
  check(["Paint the picture", "Choose what matters", "Give useful feedback", "Follow through", "Listen to customers", "Reach across groups"].every((p) => pt.includes(p)), "each with its own Proficiencies");
  const flat = party.locator(":scope > li").filter({ hasText: /^Speak plainly/ });
  check(/Carried by:/.test(await flat.innerText()), "the flat Principle shows its carriers with no Proficiency layer");

  await app.getByRole("link", { name: /^Priya Shah/ }).first().click();
  const mine = app.locator("section[aria-labelledby=mcc-heading]");
  await mine.waitFor({ timeout: LOAD_MS });
  check(await mine.getByText("Strongest principle: set direction").isVisible(), "Priya's Strongest principle comes from the test company");
  const rows = mine.getByRole("list", { name: "Priya's principles" }).locator(":scope > li");
  const first = await rows.allInnerTexts();
  check(first.length === 3 && first[0].startsWith("Set direction") && first[1].startsWith("Serve customers") && first[2].startsWith("Speak plainly"), `her three strongest first: ${first.map((t) => t.split("\n")[0]).join(", ")}`);
  check(/Choose what matters \(Analytical, Focus\)/.test(first[0]) && /Reach across groups \(Woo, Positivity\)/.test(first[1]), "with the Proficiencies her Themes carry");
  check(/Carried by Communication, Command/.test(first[2]), "and the flat Principle's Themes she has");
  await mine.getByRole("button", { name: "Show 2 more principles" }).click();
  check((await rows.count()) === 5, "the other two on expand");

  // The test company's default Skin is Plain, which names the handbook "Handbook".
  await app.getByRole("contentinfo").getByRole("link", { name: "Handbook", exact: true }).click();
  const book = app.getByRole("list", { name: "Principles and what carries them" });
  await book.waitFor({ timeout: LOAD_MS });
  const bt = await book.innerText();
  check(/Speak plainly\s+Command, Self-Assurance, Communication, Significance/.test(bt) && bt.includes("Keep improving"), "the handbook lists the flat Principle's Themes and the others' Proficiencies");
  await ctx.close();
});
}
