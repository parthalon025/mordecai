export const covers = [
  "src/lib/ranks.ts",
  "src/pages/tactics.tsx",
  "src/lib/tactics-plan.ts",
  "src/components/strengths/tactic-parts.tsx",
  "src/lib/playbook.ts",
  "src/lib/knowledge.ts",
  "src/hooks/use-knowledge.ts",
  "src/lib/coaching.ts",
  "src/lib/flex.ts",
  "src/lib/synergy.ts",
];

export async function steps({ step, check, open, go, partyReady, state, settled, OUT, LOAD_MS }) {
await step("Tactics: who should take this", async () => {
  const { app, ctx } = await open("?variant=raw");
  await go(app, "Tactics");
  await app.getByRole("heading", { name: "Tactics" }).waitFor({ timeout: 25000 });
  await app.getByLabel("The work (optional)").fill("Customer data deep dive");
  const pressed = async (name) => (await app.getByRole("button", { name }).getAttribute("aria-pressed")) === "true" || (await app.getByRole("button", { name }).getAttribute("data-state")) === "on";
  await app.getByText(/Picked from your description/).waitFor({ timeout: 10000 });
  check((await pressed("Dig into data or a hard problem")) && (await pressed("Build trust with a customer or stakeholder")), "description picks the matching needs");
  const natural = app.locator("div", { has: app.getByRole("heading", { name: "Natural fit", exact: true }) }).last();
  await natural.getByText(/Natural fit:/).first().waitFor({ timeout: 10000 });
  const t = await natural.innerText();
  check(/Analytical #|Input #|Relator #|Woo #/.test(t), "natural fits list matching themes with ranks");
  check(await app.getByRole("heading", { name: "Pair with", exact: true }).isVisible(), "partner suggestion shown");
  check(await app.getByRole("button", { name: /Offer it to/ }).first().isVisible(), "offer the work by email");
  await app.getByRole("button", { name: "Plan and organize moving parts" }).click();
  check(await app.getByText("You chose the needs below.").isVisible(), "choosing by hand takes over from the description");
  await app.getByRole("button", { name: "Present, persuade or sell" }).isDisabled().then((d) => check(d, "limited to three needs"));
  await app.getByRole("button", { name: "Pick from my description again" }).click();
  check(!(await pressed("Plan and organize moving parts")) && (await pressed("Dig into data or a hard problem")), "can go back to the description's picks");
  await app.getByLabel("The work (optional)").fill("Present the results to the agency CIO");
  await app.getByText(/Picked from your description: present, persuade or sell/).waitFor({ timeout: 10000 });
  check(true, "a different description picks different needs");
  await ctx.close();
});

await step("Tactics: feedback, friction, change, new adventurer, meeting kit", async () => {
  const { app, page, ctx } = await open("?variant=raw");
  await partyReady(app);
  await app.getByRole("link", { name: "Priya Shah" }).first().click();
  await app.getByRole("link", { name: "Plan feedback for Priya" }).click();
  await app.getByRole("heading", { name: "Land it with their strengths" }).waitFor({ timeout: 25000 });
  check(await app.getByText(/Keep it warm and personal/).isVisible(), "feedback tips from Priya's top 5");
  await app.getByLabel("Something that went really well").click();
  check(await app.getByText(/What made that work/).isVisible(), "question changes with the topic");

  await app.getByRole("tab", { name: "Friction" }).click();
  await app.getByLabel("First adventurer").click();
  await app.getByRole("option", { name: "Avery Brooks" }).click();
  await app.getByLabel("Second adventurer").click();
  await app.getByRole("option", { name: "Marcus Lee" }).click();
  await app.getByRole("heading", { name: "Talking points" }).waitFor();
  check(await app.getByText(/Thinkers and doers|vs|common tension pairs/).first().isVisible(), "friction read for the pair");

  await app.getByRole("tab", { name: "Change" }).click();
  await app.getByText("Wave 1").waitFor();
  const waves = await app.getByText(/^Wave \d$/).count();
  const chips = await app.locator("ol li").filter({ hasText: /^Wave/ }).getByRole("link").count();
  check(waves >= 2 && chips === 4, "every adventurer placed in one change group");
  await app.getByLabel("What's changing?").fill("Moving to a new ticketing tool in March");
  await app.getByText(/Read as: New tool or system · lands in March/).waitFor({ timeout: 10000 });
  const cp = await app.locator("ol").filter({ hasText: "Wave 1" }).innerText();
  check(/About moving to a new ticketing tool in March:/.test(cp), "what each group hears uses the description");
  check(/For this change/i.test(cp) && /training plan|early access|old way costs|worried about learning/.test(cp), "steps tailored to a tool change");
  check(/It lands in March, so start with this group well before then/.test(cp), "timing taken from the description");

  await app.getByRole("tab", { name: "New adventurer" }).click();
  await app.getByRole("heading", { name: "Onboarding buddy" }).waitFor();
  check(await app.getByRole("heading", { name: "First duel (1:1) questions" }).isVisible(), "first 1:1 questions");
  const form = app.getByRole("button", { name: "Form alliance" }).first();
  if (await form.count()) {
    await form.click();
    await app.getByText("Onboarding alliance formed").waitFor({ timeout: 15000 });
    const r = JSON.parse((await state(page)).files["/Team Strengths Tracker/roster.json"]);
    check(r.pairingHistory.length === 2, "buddy recorded as an alliance");
  } else check(false, "a buddy is suggested");

  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Encounters" }).click();
  await app.getByRole("heading", { name: "Encounters", level: 1 }).waitFor({ timeout: LOAD_MS });
  await app.getByRole("tab", { name: "Battle kit (meetings)" }).click();
  await app.getByText("Recommended for your party").first().waitFor();
  check((await app.getByText("Recommended for your party").count()) === 3, "three recommended exercises");
  await page.screenshot({ path: `${OUT}/30-tactics.png` });
  await ctx.close();
});

await step("Tactics reason from what's on file for each person", async () => {
  const { app, page, ctx } = await open("?variant=raw&diverse=1");
  await partyReady(app);
  await go(app, "Tactics");
  await app.getByRole("heading", { name: "Tactics" }).waitFor({ timeout: 20000 });
  const panel = () => app.getByRole("tabpanel");
  const pick = async (label, name) => { await panel().getByLabel(label, { exact: true }).click(); await app.getByRole("option", { name }).click(); await settled(page); };
  // Staffing
  await app.getByRole("button", { name: "Dig into data or a hard problem" }).click();
  await panel().getByRole("heading", { name: "Likely draining" }).waitFor({ timeout: 10000 });
  const dr = await panel().locator("div", { has: app.getByRole("heading", { name: "Likely draining" }) }).last().innerText();
  check(/Kenji Watanabe/.test(dr) && /Learner #33, Deliberative #32/.test(dr) && !/Mary-Jane/.test(dr), "draining flagged only from a full ranking's real lowest themes");
  check(/only part of\s+their ranking on file, so they may fit better than this shows/.test(await panel().innerText()), "partial profiles flagged as unknown, not unfit");
  check(/· Top 2|· 1 theme|· 3 themes|· Top 5/.test(await panel().innerText()), "chips show how much of each ranking is on file");
  // Coaching uses notes, quest, readiness and report
  await app.getByRole("tab", { name: "Coaching" }).click();
  await panel().getByRole("heading", { name: "What you know going in" }).waitFor({ timeout: 10000 });
  await pick("Who", "José García");
  const co = await panel().innerText();
  check(/Close the loop: Share the incident timeline/.test(co), "coaching carries open follow-ups");
  check(/Their quest: Own the incident review \(not started yet\)/.test(co), "coaching cites their real quest and status");
  check(/finding their current goal hard/.test(co), "coaching frames to recorded readiness");
  check(/Only 2 themes of José's ranking are on file/.test(co), "coaching says what's on file");
  await pick("Who", "Ola");
  check(/Ideas from their report/i.test(await panel().innerText()) && /Share the backstory before big decisions/.test(await panel().innerText()), "coaching offers ideas from their own report");
  // Feedback: report flags + lesser domain for full ranking
  await app.getByRole("tab", { name: "Feedback" }).click();
  await panel().getByRole("heading", { name: "Land it with their strengths" }).waitFor({ timeout: 10000 });
  await pick("Who", "Ola");
  check(/Their report flags/i.test(await panel().innerText()) && /hold onto how things were done/.test(await panel().innerText()), "feedback shows blind spots from their report");
  await pick("Who", "Mary-Jane Watson Parker");
  const fb = await panel().innerText();
  check(/Lower on their list:/.test(fb) && /full ranking is on file/.test(fb), "feedback uses a full ranking's lowest themes");
  await pick("Who", "Zoë Nguyễn");
  check(!/Lower on their list:/.test(await panel().innerText()), "no 'lowest themes' claims for a 1-theme profile");
  // Friction: opposite ends for two full rankings; honest note for partial
  await app.getByRole("tab", { name: "Friction" }).click();
  await panel().getByLabel("First adventurer", { exact: true }).waitFor({ timeout: 10000 });
  await pick("First adventurer", "Mary-Jane Watson Parker");
  await pick("Second adventurer", "Kenji Watanabe");
  check(/Woo: Mary-Jane's #1 and Kenji's #34/.test(await panel().innerText()), "opposite ends found from two full rankings");
  await pick("First adventurer", "Zoë Nguyễn");
  await pick("Second adventurer", "Ola");
  check(/active alliance/.test(await panel().innerText()), "friction knows they're allies");
  await pick("First adventurer", "Anna van der Berg");
  await pick("Second adventurer", "李 华");
  const fr = await panel().innerText();
  check(/alliance has ended/.test(fr), "friction knows the alliance ended");
  check(/themes on file \(Anna: 3 themes, 李: 4 themes\)/.test(fr), "friction is honest about partial rankings");
  // Decision + meeting coverage
  await app.getByRole("tab", { name: "Decision check" }).click();
  await panel().getByRole("heading", { name: "Give these roles" }).waitFor({ timeout: 10000 });
  check(/2 of 10 have their full ranking on file/.test(await panel().innerText()), "decision check states coverage");
  await page.screenshot({ path: `${OUT}/80-knowledge.png` });
  await ctx.close();
});
}
