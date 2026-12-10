import { GESTALT_TEST } from "../harness.mjs";

export const covers = [
  "src/lib/agent.ts",
  "src/lib/gestalt.ts",
  "src/lib/gestalt-settings.ts",
  "src/lib/connector-error.ts",
  "src/components/strengths/agent-panel.tsx",
  "src/lib/roster-write.ts",
];

export async function steps({ step, check, open, partyReady, state, waitFor, LOAD_MS }) {
await step("Agent skills in the app: add, record pairing, remove", async () => {
  const r = await open("?variant=raw", { gestalt: true });
  const { app, page } = r;
  await partyReady(app);
  await app.getByRole("button", { name: "Add crawler", exact: true }).click();
  const dlg = app.getByRole("dialog", { name: /Add a crawler/ });
  await dlg.waitFor();
  await dlg.getByLabel("Name").fill("Jord");
  await dlg.getByRole("button", { name: /Jordan Park/ }).click();
  check((await dlg.getByLabel("Name").inputValue()) === "Jordan Park", "name picked from Entra ID");
  await dlg.getByLabel("Themes in rank order").fill("CliftonStrengths Top 5 for Jordan Park\nYour Top 5\n1. Achiever 2. Relator\n3. Focus\n4. Learner\n5. Arranger\nAchiever: you work hard... your Learner theme");
  await dlg.getByText(/5 themes found/).waitFor();
  check(await dlg.getByText("Executing").first().isVisible(), "dominant domain previewed");
  await dlg.getByLabel(/agreed to share these results/).click();
  await dlg.getByRole("button", { name: "Add to party" }).click();
  await app.getByRole("heading", { name: "Jordan Park", level: 1 }).waitFor({ timeout: LOAD_MS });
  let s = await state(page);
  let roster = JSON.parse(s.files["/Team Strengths Tracker/roster.json"]);
  const j = roster.people.find((p) => p.name === "Jordan Park");
  check(!!j && j.themes[0].theme === "Achiever" && j.themes[0].rank === 1 && j.themes[0].domain === "Executing" && j.themes.length === 5, "profile written in the agent's format");
  check(j && j.dominantDomain === "Executing" && JSON.stringify(j.dominantDomains) === JSON.stringify(["Executing"]), "dominant domain saved in Gestalt's format");
  check(roster.schemaVersion === 1 && /Z$/.test(roster.lastUpdatedUtc || ""), "Gestalt file fields kept (schemaVersion, lastUpdatedUtc)");
  check(roster.people.length === 5 && roster.pairingHistory.length === 1, "other people and pairing history preserved");
  check(s.calls.some((c) => c.op === "UpdateFile" && /"people"/.test(typeof c.body === "string" ? c.body : JSON.stringify(c.body || ""))) && !s.calls.some((c) => c.op === "CreateFile" && c.q.name === "roster.json"), "updated the existing roster file");

  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Alliances" }).click();
  await app.getByRole("heading", { name: "Alliances", level: 1 }).waitFor({ timeout: LOAD_MS });
  await app.getByRole("button", { name: "Form alliance" }).first().click();
  // Wait on the saved roster, not the toast: a toast can come and go before a loaded runner looks for it.
  await waitFor(page, (x) => (JSON.parse(x.files["/Team Strengths Tracker/roster.json"] || "{}").pairingHistory || []).length === 2, "pairing saved", LOAD_MS);
  s = await state(page);
  roster = JSON.parse(s.files["/Team Strengths Tracker/roster.json"]);
  const last = roster.pairingHistory[roster.pairingHistory.length - 1];
  check(roster.pairingHistory.length === 2 && last.names.length === 2 && /^\d{4}-\d{2}-\d{2}$/.test(last.date), "pairing recorded with today's date");

  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Party" }).click();
  await app.getByRole("table", { name: /CliftonStrengths rank/ }).getByRole("link", { name: "Jordan Park" }).click();
  await app.getByRole("heading", { name: "Jordan Park", level: 1 }).waitFor({ timeout: LOAD_MS });
  const kept = roster.pairingHistory.filter((a) => !a.names.includes("Jordan Park"));
  await app.getByRole("button", { name: "Remove", exact: true }).click();
  await app.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  await waitFor(page, (x) => !/Jordan Park/.test(x.files["/Team Strengths Tracker/roster.json"] || "Jordan Park"), "profile removed", LOAD_MS);
  await partyReady(app);
  s = await state(page);
  roster = JSON.parse(s.files["/Team Strengths Tracker/roster.json"]);
  check(!roster.people.some((p) => p.name === "Jordan Park") && roster.people.length === 4, "profile removed");
  check(JSON.stringify(roster.pairingHistory) === JSON.stringify(kept), "on removal, Alliances that name them go and the others stay");

  await app.getByRole("button", { name: "Ask Gestalt", exact: true }).click();
  const link = app.getByRole("link", { name: /Open in Microsoft 365 Copilot/ });
  check((await link.getAttribute("href")) === GESTALT_TEST.copilotUrl && (await link.getAttribute("target")) === "_blank", "Copilot handoff link");
  await r.ctx.close();
});

await step("A copy with no Gestalt: the chat is explained, never offered, and Copilot Studio is never called", async () => {
  // lootEmpty: the Loot box card is there with no boxes in it, on the start Skin with the extras switch on (the defaults), whose own
  // empty-card lines tell a manager to ask Gestalt: a copy without Gestalt must show the plain line instead.
  const r = await open("?variant=raw&lootEmpty=1");
  const { app, page } = r;
  await partyReady(app);
  check(!(await app.getByRole("button", { name: /^Ask Gestalt/ }).count()), "no Ask Gestalt button on the Party page");
  const loot = app.locator("section#loot");
  await loot.waitFor({ timeout: LOAD_MS });
  const lt = await loot.innerText();
  check(/No suggestions from Gestalt yet\. If your organization has Gestalt/.test(lt), "the Loot box card says plainly there is nothing from Gestalt yet");
  check(!/(tell|get|ask) Gestalt|Gestalt is (standing by|thinking)/i.test(lt.replace(/If your organization has Gestalt/i, "")), "the Loot box card doesn't tell a manager to ask a Gestalt that isn't there");
  await app.getByRole("button", { name: "About Gestalt", exact: true }).click();
  const sheet = app.getByRole("dialog", { name: /Gestalt/ });
  await sheet.getByRole("heading", { name: "Gestalt isn't set up in your organization" }).waitFor({ timeout: 15000 });
  check(!(await sheet.getByRole("textbox").count()), "no chat box");
  check(!(await sheet.getByText("Suggested questions").count()), "no suggested questions");
  check(!(await sheet.getByRole("link", { name: /Microsoft 365 Copilot/ }).count()), "no link to an agent this copy doesn't know");
  check(!(await sheet.getByText(/GitHub Copilot harness/).count()), "no harness explanation for an agent that was never named");
  check(await sheet.getByRole("button", { name: "Add a crawler here" }).isVisible(), "in-app actions offered");
  await page.keyboard.press("Escape");
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Alliances" }).click();
  await app.getByRole("heading", { name: "Alliances", level: 1 }).waitFor({ timeout: LOAD_MS });
  check(!(await app.getByRole("button", { name: /Ask Gestalt/ }).count()), "no Ask Gestalt button on Alliances");
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Party" }).click();
  await app.getByRole("table", { name: /CliftonStrengths rank/ }).getByRole("link", { name: "Marcus Lee" }).click();
  await app.getByRole("heading", { name: "Marcus Lee", level: 1 }).waitFor({ timeout: LOAD_MS });
  check(!(await app.getByRole("button", { name: /^Ask about/ }).count()), "no Ask about button on a Crawler's page");
  const s = await state(page);
  check(s.agent.length === 0 && !s.calls.some((c) => c.op === "ExecuteCopilotAsyncV2"), "Copilot Studio was never called");
  await r.ctx.close();
});

await step("An agent named without the Copilot Studio connection: Ask Gestalt stays off, so no question can fail", async () => {
  // gestalt.config.json names an agent, but ms.config.json lists no Copilot Studio connection (setup added none, or Microsoft refused it).
  const r = await open("?variant=raw", { gestalt: true, noCopilotConnection: true });
  const { app, page } = r;
  await partyReady(app);
  check(!(await app.getByRole("button", { name: /^Ask Gestalt/ }).count()), "no Ask Gestalt button: the chat could never reach the agent");
  await app.getByRole("button", { name: "About Gestalt", exact: true }).click();
  const sheet = app.getByRole("dialog", { name: /Gestalt/ });
  await sheet.getByRole("heading", { name: "Gestalt isn't set up in your organization" }).waitFor({ timeout: 15000 });
  check(!(await sheet.getByRole("textbox").count()), "no chat box");
  const s = await state(page);
  check(s.agent.length === 0 && !s.calls.some((c) => c.op === "ExecuteCopilotAsyncV2"), "Copilot Studio was never called");
  await r.ctx.close();
});

// The connector's refusal has had three forms (the harness's old name, its name since October 2026, the preview-ended answer): each
// shows the can't-be-called state with the hand-off, names the connector, and never says Gestalt is still working.
for (const [form, what] of [[1, "the old harness name"], [2, "the Microsoft Copilot harness"], [3, "the preview-ended answer"]]) {
  await step(`Agent refused with ${what}: hand off instead of 'still working'`, async () => {
    const h = await open(`?variant=raw&agentHarness=${form}`, { gestalt: true });
    const { app } = h;
    await partyReady(app);
    await app.getByRole("button", { name: "Ask Gestalt", exact: true }).click();
    const sheet = app.getByRole("dialog", { name: /Gestalt/ });
    await sheet.getByRole("button", { name: "Show the party roster" }).click();
    await sheet.getByRole("heading", { name: /Use Gestalt in Microsoft 365 Copilot/ }).waitFor({ timeout: 15000 });
    check(!(await sheet.getByText(/still working on this/).count()), "no misleading 'still working' message");
    check(await sheet.getByText(/The Copilot Studio connector can't call agents built on the Microsoft Copilot harness, or agents kept in another environment/).first().isVisible(), "the connector is named as the cause");
    check(!(await sheet.getByText(/GitHub Copilot harness|Apps can't call/).count()), "no old harness name and no claim that apps can't call Gestalt");
    check(!(await sheet.getByRole("textbox", { name: /Message Gestalt/ }).count()), "chat box hidden when the agent can't be called");
    check(await sheet.getByRole("link", { name: /Open Gestalt/ }).isVisible(), "handoff link offered");
    check(await sheet.getByRole("button", { name: "Add a crawler here" }).isVisible(), "in-app action offered");
    await h.ctx.close();
  });
}

await step("A call with no Copilot Studio connection: the panel says it isn't connected, not the harness", async () => {
  // The app's own files name the connection (ms.config.json), but the host has none for it: the SDK answers "Connection reference not found".
  const h = await open("?variant=raw&hostNoCopilot=1", { gestalt: true });
  const { app } = h;
  await partyReady(app);
  await app.getByRole("button", { name: "Ask Gestalt", exact: true }).click();
  const sheet = app.getByRole("dialog", { name: /Gestalt/ });
  await sheet.getByRole("button", { name: "Show the party roster" }).click();
  await sheet.getByRole("heading", { name: /Use Gestalt in Microsoft 365 Copilot/ }).waitFor({ timeout: 15000 });
  check(await sheet.getByText(/Copilot Studio isn't connected to this copy/).first().isVisible(), "says Copilot Studio isn't connected to this copy");
  check(!(await sheet.getByText(/Microsoft Copilot harness|another environment/).count()), "and says nothing about the harness or another environment");
  check(!(await sheet.getByText(/still working on this|Try again in a moment/).count()), "and never tells the manager to wait or try again");
  check(await sheet.getByRole("link", { name: /Open Gestalt/ }).isVisible(), "handoff link offered");
  await h.ctx.close();
});
}
