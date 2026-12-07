// Why text (v1.6.0 ticket 05): reason tags and coverage per Session, delete per Session, delete all,
// delete with the Session, each followed by the guided "Clear Form responses" step; the round robin falls
// back to tags once text is deleted; the Private export leaves why text out unless included.
import { frameText } from "./_boss.mjs";
export { skins } from "./_boss.mjs";

export const covers = [
  "src/lib/boss-why.ts",
  "src/lib/boss-store.ts",
  "src/lib/boss-export.ts",
  "src/lib/boss-content.ts",
  "src/components/boss/why-text.tsx",
  "src/components/boss/exports.tsx",
  "src/components/boss/hub.tsx",
  "src/pages/boss-session.tsx",
  "src/hooks/use-boss*.ts",
];

const SESSIONS = "/Team Strengths Tracker/boss-sessions.json";
const Q1 = "WHY-QUOTE-ONE", Q2 = "WHY-QUOTE-TWO";

export async function steps({ step, check, open, state, waitFor, shot }) {
const file = async (page) => (await state(page)).files[SESSIONS] || "";
const sessionsOf = async (page) => JSON.parse((await file(page)) || '{"sessions":[]}').sessions;
const at = (id) => "?boss=1&bossWhy=1&route=" + encodeURIComponent(id);

await step("Why text: a closed Session shows reason tags and coverage with no quotes in totals", async () => {
  const { app, page, ctx } = await open(at("boss/why-a"));
  const panel = app.getByTestId("session-why");
  await panel.waitFor({ timeout: 45000 });
  const t = await panel.innerText();
  check(/3 why lines tagged by fixed word rules/.test(t) && /untagged: 1/.test(t), `the Session's tag summary is shown: ${t}`);
  check(!t.includes(Q1) && !t.includes(Q2), "the tag summary never quotes why text");
  check(/saved privately for this Session until you delete it/.test(t), "kept until deleted, no time limit");
  for (const w of [390, 900, 1280]) { await page.setViewportSize({ width: w, height: 900 }); await shot(page, `why-session-${w}`); }
  await ctx.close();
});

await step("Why text: delete for one Session shows the Clear Form responses step and keeps tags", async () => {
  const { app, page, ctx } = await open(at("boss/why-a"));
  const del = app.getByRole("button", { name: "Delete why text for this Session" });
  await del.waitFor({ timeout: 45000 });
  await del.focus();
  await page.keyboard.press("Enter");
  await app.getByRole("alertdialog").getByRole("button", { name: "Delete why text" }).click();
  const dlg = app.getByRole("dialog", { name: "Clear Form responses" });
  await dlg.waitFor({ timeout: 15000 });
  check(/Delete all responses/.test(await dlg.innerText()), "the guided step lists how to delete the Form responses");
  for (const w of [390, 900, 1280]) { await page.setViewportSize({ width: w, height: 900 }); await shot(page, `why-clear-form-${w}`); }
  await dlg.getByRole("button", { name: "Done" }).click();
  await waitFor(page, (s) => !JSON.parse(s.files[SESSIONS]).sessions.find((x) => x.id === "why-a").whyText, "why-a text deleted", 15000);
  const list = await sessionsOf(page);
  const a = list.find((s) => s.id === "why-a"), b = list.find((s) => s.id === "why-b");
  check(!a.whyText && a.reasons["901"].tags.join() === "customer,speed", "tags kept after delete");
  check(!!b.whyText, "the other Session keeps its text");
  await app.getByText("Why text for this Session is deleted. Tags are kept.").waitFor({ timeout: 15000 });
  check(true, "the delete is announced politely");
  await ctx.close();
});

await step("Why text: the round robin falls back to reason tags after delete", async () => {
  const { app, page, ctx } = await open(at("boss/why-rr"));
  await app.getByText("Why text deleted: reason tags only.").waitFor({ timeout: 45000 });
  const t = await frameText(page);
  check(!t.includes(Q1) && !t.includes(Q2), "no quotes once text is deleted");
  check(/customer, speed/.test(t) && /risk, evidence/.test(t), "reason tags shown instead");
  for (const w of [390, 900, 1280]) { await page.setViewportSize({ width: w, height: 900 }); await shot(page, `why-roundrobin-tags-${w}`); }
  await ctx.close();
});

await step("Why text: Delete all saved why text shows the count and the Clear Form responses step", async () => {
  const { app, page, ctx } = await open(at("tactics?tab=boss"));
  await app.getByRole("button", { name: /Exports/ }).click({ timeout: 45000 });
  const box = app.getByTestId("why-delete-all");
  await box.getByText("3 Sessions hold saved why text. It stays until you delete it.").waitFor({ timeout: 15000 });
  check(true, "count of Sessions holding text shown");
  for (const w of [390, 900, 1280]) { await page.setViewportSize({ width: w, height: 900 }); await shot(page, `why-delete-all-${w}`); }
  await box.getByRole("button", { name: "Delete all saved why text" }).click();
  await app.getByRole("alertdialog").getByRole("button", { name: "Delete all" }).click();
  await app.getByRole("dialog", { name: "Clear Form responses" }).waitFor({ timeout: 15000 });
  await waitFor(page, (s) => !/WHY-QUOTE/.test(s.files[SESSIONS] || ""), "all text deleted", 15000);
  const list = await sessionsOf(page);
  check(list.every((s) => !s.whyText && Object.keys(s.reasons ?? {}).length === 3), "every Session's text gone, tags kept");
  await app.getByRole("dialog", { name: "Clear Form responses" }).getByRole("button", { name: "Done" }).click();
  await box.getByText("No Session holds saved why text.").waitFor({ timeout: 15000 });
  check(true, "count updates after delete");
  await ctx.close();
});

await step("Why text: the Private export leaves why text out unless included for that export", async () => {
  const { app, page, ctx } = await open(at("tactics?tab=boss"));
  await app.getByRole("button", { name: /Exports/ }).click({ timeout: 45000 });
  const opt = app.getByRole("checkbox", { name: "Include why text in this export" });
  await opt.waitFor({ timeout: 15000 });
  check((await opt.getAttribute("aria-checked")) === "false", "why text is left out by default");
  await opt.focus();
  await page.keyboard.press("Space");
  check((await opt.getAttribute("aria-checked")) === "true", "opt in with the keyboard");
  const dl = page.waitForEvent("download", { timeout: 15000 });
  await app.getByRole("button", { name: "Private export (confidential)" }).click();
  check(/^Confidential/.test((await dl).suggestedFilename()), "the file is marked Confidential");
  check((await opt.getAttribute("aria-checked")) === "false", "the opt-in resets after each export");
  for (const w of [390, 900, 1280]) { await page.setViewportSize({ width: w, height: 900 }); await shot(page, `why-private-export-${w}`); }
  await ctx.close();
});

await step("Why text: deleting a Session deletes its text and shows the Clear Form responses step", async () => {
  const { app, page, ctx } = await open(at("boss/why-live"));
  check(JSON.parse(await file(page)).sessions.find((x) => x.id === "why-live").whyText, "the Session holds why text before delete");
  await app.getByRole("button", { name: "Delete", exact: true }).click({ timeout: 45000 });
  await app.getByRole("alertdialog").getByRole("button", { name: "Delete session" }).click();
  await app.getByRole("dialog", { name: "Clear Form responses" }).waitFor({ timeout: 20000 });
  await waitFor(page, (s) => !(s.files[SESSIONS] || "").includes('"why-live"'), "Session deleted", 15000);
  check(!(await sessionsOf(page)).some((s) => s.id === "why-live"), "the Session and its text are gone");
  await shot(page, "why-session-delete");
  await ctx.close();
});
}
