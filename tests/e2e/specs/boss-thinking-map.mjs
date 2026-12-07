// Thinking map (v1.6.0 ticket 06): the Party map on the Boss Rooms hub, an Adventurer's map on their record and in
// Duel prep, hidden in Presenting mode, and the reference comparison behind a manager toggle (C8).
import { frameText, says } from "./_boss.mjs";
export { skins } from "./_boss.mjs";

export const covers = [
  "src/lib/thinking-map.ts",
  "src/components/boss/thinking-map.tsx",
  "src/components/boss/record.tsx",
  "src/components/boss/hub.tsx",
  "src/components/boss/reveal.tsx",
  "src/lib/boss-content.ts",
];

const at = (route) => "?boss=1&bossMap=1&notes=1&route=" + encodeURIComponent(route);
const presentingOff = async (app) => {
  const b = app.getByRole("button", { name: "Presenting" });
  if ((await b.getAttribute("aria-pressed")) === "true") {
    await b.click();
    await app.getByRole("button", { name: "Show private sections" }).click();
  }
};

export async function steps({ skin, step, check, open, settled, shot, LOAD_MS }) {
const S = says(skin);
await step("Thinking map: the Party map on the Boss Rooms hub shows situational statements per Problem set", async () => {
  const { app, page, ctx } = await open(at("tactics?tab=boss"));
  await presentingOff(app);
  const btn = app.getByRole("button", { name: /Thinking map/ });
  await btn.waitFor({ timeout: LOAD_MS });
  await btn.focus();
  await page.keyboard.press("Enter");
  const list = app.getByTestId("party-map-list");
  await list.waitFor({ timeout: 15000 });
  const t = await list.innerText();
  check(/In the last 4 rooms/.test(t), `the Party map shows its statements: ${t}`);
  check(!/WHY-MAP-QUOTE|Avery|Priya|@contoso/.test(t), "the Party map names no one and quotes nothing");
  const sel = app.getByTestId("party-map-level");
  await sel.selectOption({ label: "Conflict rooms (4)" });
  check(/In the last 4 conflict rooms/.test(await list.innerText()), "pressure level after all rooms");
  for (const w of [390, 900, 1280]) { await page.setViewportSize({ width: w, height: 900 }); await shot(page, `thinking-map-party-${w}`); }
  await ctx.close();
});

await step("Thinking map: Presenting mode hides the Party map and the Adventurer map", async () => {
  const { app, page, ctx } = await open(at("tactics?tab=boss"));
  await presentingOff(app);
  await app.getByRole("button", { name: /Thinking map/ }).waitFor({ timeout: LOAD_MS });
  await app.getByRole("button", { name: "Presenting" }).click();
  await app.getByText(/Thinking map: hidden while presenting/i).first().waitFor({ timeout: 15000 });
  const t = await frameText(page);
  check(!/In the last \d+ rooms/.test(t), "no statements while presenting");
  for (const w of [390, 900, 1280]) { await page.setViewportSize({ width: w, height: 900 }); await shot(page, `thinking-map-presenting-${w}`); }
  await ctx.close();
  const p = await open(at("people/Avery%20Brooks"));
  await p.app.getByRole("heading", { name: "Avery Brooks", level: 1 }).waitFor({ timeout: LOAD_MS });
  const b = p.app.getByRole("button", { name: "Presenting" });
  if ((await b.getAttribute("aria-pressed")) !== "true") await b.click();
  await p.app.getByText(/Presenting mode is on/).waitFor();
  await settled(p.page);
  const pt = await frameText(p.page);
  check(!S.keptFirstRead.test(pt) && !/WHY-MAP-QUOTE|From the thinking map/.test(pt), "the record and Duel prep hide the map while presenting");
  await p.ctx.close();
});

await step("Thinking map: an Adventurer's map on their Boss Rooms record and in Duel prep", async () => {
  const { app, page, ctx } = await open(at("people/Avery%20Brooks"));
  await app.getByRole("heading", { name: "Avery Brooks", level: 1 }).waitFor({ timeout: LOAD_MS });
  await presentingOff(app);
  await app.getByRole("button", { name: S.record }).click({ timeout: 20000 });
  const map = app.getByTestId("crawler-thinking-map");
  await map.waitFor({ timeout: 15000 });
  const t = await map.innerText();
  check(/In the last 4 rooms .*Avery/.test(t), `the Adventurer's own map is shown: ${t}`);
  check(/WHY-MAP-QUOTE/.test(t), "quotes while the why text is saved");
  check(/hidden in Presenting mode, never in PDFs, emails or Gestalt files/i.test(t), "privacy note");
  await app.getByRole("heading", { name: S.duelPrep }).scrollIntoViewIfNeeded({ timeout: 20000 }).catch(() => app.locator("#duel").scrollIntoViewIfNeeded());
  const dl = app.getByTestId("duel-thinking-map");
  await dl.waitFor({ timeout: 20000 });
  check(/In the last \d+ /.test(await dl.innerText()), "Duel prep shows thinking map statements");
  for (const w of [390, 900, 1280]) { await page.setViewportSize({ width: w, height: 900 }); await shot(page, `thinking-map-crawler-${w}`); }
  await ctx.close();
});

await step("Thinking map: the panel comparison is relabeled and behind a manager toggle", async () => {
  const { app, page, ctx } = await open(at("boss/map-ref"));
  await app.getByRole("button", { name: "Presenting" }).waitFor({ timeout: LOAD_MS });
  await presentingOff(app);
  const toggle = app.getByRole("switch", { name: S.differentlySwitch });
  await toggle.waitFor({ timeout: LOAD_MS });
  check((await app.getByTestId("reveal-differently").count()) === 0, "hidden until the manager turns it on");
  await toggle.focus();
  await page.keyboard.press("Space");
  const sec = app.getByTestId("reveal-differently");
  await sec.waitFor({ timeout: 10000 });
  const t = await sec.innerText();
  check(S.differently.test(t) && !/Room vs\. reference|correct/i.test(t), "relabeled, never a right answer");
  for (const w of [390, 900, 1280]) { await page.setViewportSize({ width: w, height: 900 }); await shot(page, `thinking-map-differently-${w}`); }
  await ctx.close();
});
}
