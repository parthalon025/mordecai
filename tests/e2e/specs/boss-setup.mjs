import { frameText, vote, says } from "./_boss.mjs";
export { skins } from "./_boss.mjs";

export const covers = [
  "src/lib/vote-source.ts",
  "src/lib/ranks.ts",
  "src/components/boss/**",
  "src/lib/boss-*.ts",
  "src/hooks/use-boss*.ts",
  "src/pages/encounters.tsx",
];

export async function steps({ skin, step, check, open, state, settled, shot }) {
const S = says(skin);
await step("Boss Rooms: link a form and learn it from the test vote", async () => {
  const b = await open("?route=" + encodeURIComponent("tactics?tab=boss"));
  await b.app.getByText("Set up voting (once)").waitFor({ timeout: 30000 });
  if (process.env.DBG) { await shot(b.page, "dbg-setup"); console.log((await frameText(b.page)).slice(0, 2500)); }
  check((await b.app.getByRole("tab", { name: S.bossRoomsTab }).getAttribute("aria-selected")) === "true", "Boss Rooms tab selected");
  const picker = b.app.getByRole("group", { name: S.partyRole });
  check(await picker.isVisible(), "first-time role question shows");
  check(/All packs/.test(await b.app.locator("select#boss-role").locator("option:checked").innerText().catch(() => "All packs")), "no pack until chosen");
  await picker.getByRole("button", { name: "Customer success" }).click();
  await b.app.getByText(/Customer success pack ready: 11 starter rooms/).waitFor({ timeout: 15000 });
  await b.app.getByText("Showing the Customer success pack and your own rooms.").waitFor();
  check(!(await picker.count()), "role question goes away once answered");
  const rs = JSON.parse((await state(b.page)).files["/Team Strengths Tracker/team-settings.json"]);
  check(rs.boss?.role === "customer-success" && rs.boss.rolePicked === true, "role saved to settings");
  const opts = await b.app.locator("select#boss-room option").count();
  check(opts === 11, `room picker shows the 11-room pack (${opts})`);
  await b.app.getByLabel("Your form's link").fill("https://forms.office.com/r/abc123");
  await b.app.getByRole("button", { name: "Check form" }).click();
  await b.app.getByText(/That's a short link/).waitFor();
  check(true, "short link explained");
  await b.app.getByLabel("Your form's link").fill("https://forms.office.com/Pages/ResponsePage.aspx?id=FORMID_abcdefghijklmnopqrstuvwxyz0123");
  await b.app.getByRole("button", { name: "Check form" }).click();
  await b.app.getByText('Found "Boss Rooms votes".').waitFor({ timeout: 15000 });
  await b.app.getByRole("button", { name: "I sent it" }).click();
  if (process.env.DBG) { await settled(b.page); const tt = await frameText(b.page); console.log(tt.slice(tt.indexOf("3. Send"), tt.indexOf("3. Send") + 900)); console.log(JSON.stringify((await state(b.page)).calls.filter((c) => c.src === "microsoftforms").map((c) => c.op + " " + JSON.stringify(c.q)).slice(0, 8))); }
  await b.app.getByText(S.formReady).first().waitFor({ timeout: 20000 });
  const st = await state(b.page);
  const settings = JSON.parse(st.files["/Team Strengths Tracker/team-settings.json"]);
  check(settings.boss?.source?.map?.first === "r1" && settings.boss.source.map.why === "r4", "question map learned from the test vote");
  check(settings.boss.source.calibratedRef === 1 && settings.boss.source.sequential === "yes", "response numbers are sequential");
  await shot(b.page, "40-boss-setup");
  await b.ctx.close();
});
}
