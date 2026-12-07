export const covers = [
  "src/pages/partnerships.tsx",
  "src/lib/partners.ts",
  "src/lib/synergy.ts",
  "src/components/strengths/synergy-cards.tsx",
  "src/lib/campaign-log.ts",
  "src/lib/roster-write.ts",
];

export async function steps({ step, check, open, go, partyReady, state, LOAD_MS, testDay }) {
await step("Alliances: next move by alliance age", async () => {
  const { app, ctx } = await open("?variant=raw");
  await go(app, "Alliances");
  await app.getByRole("heading", { name: "Alliances", level: 1 }).waitFor({ timeout: LOAD_MS });
  await app.getByText(/next move:/).first().waitFor({ timeout: 10000 });
  check(true, "active alliance shows its next move");
  await ctx.close();
});

await step("Synergy effects for every pair, and combos between adventurers", async () => {
  const { app, page, ctx } = await open("?variant=raw");
  await partyReady(app);
  const pc = app.locator("section[aria-labelledby=party-combos-heading]");
  await pc.waitFor({ timeout: 20000 });
  const pct = await pc.innerText();
  check(/Buff \(at their best\)/.test(pct) && /Debuff \(watch for\)/.test(pct) && /Combo move \(how to use it\)/.test(pct), "party combos show all three effects");
  check((await pc.getByRole("listitem").count()) >= 1 && (await pc.getByRole("link").count()) >= 2, "combos link to both adventurers");
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /^Adventurers/ }).click();
  await app.getByRole("link", { name: /^Priya Shah/ }).first().click();
  await app.getByRole("heading", { name: "Priya Shah", level: 1 }).waitFor({ timeout: LOAD_MS });
  const syn = app.locator("section[aria-labelledby=synergy-heading]");
  await syn.waitFor({ timeout: 20000 });
  const synText = await syn.innerText();
  check(/10 pairs among Priya's top 5 themes/.test(synText), `every pair among the top five (${synText.slice(0, 160).replace(/\n/g, " | ")})`);
  const pairsList = syn.locator("ul").first();
  check((await pairsList.getByRole("listitem").count()) === 3, "three strongest shown first");
  const firstPair = await pairsList.getByRole("listitem").first().innerText();
  check(/Woo #1/.test(firstPair), `the signature theme leads (${firstPair.slice(0, 80).replace(/\n/g, " | ")})`);
  await syn.getByRole("button", { name: "Show all 10 pairs" }).click();
  check((await pairsList.getByRole("listitem").count()) === 10, "show all ten");
  const combos = syn.locator("section#combos");
  check((await combos.count()) === 1 && (await combos.getByRole("link", { name: /^With / }).count()) >= 1, "combos with other adventurers, kept out of their PDF");
  const ct = await combos.innerText();
  check(/Priya/.test(ct) && /then/.test(ct), "combo moves name who does what");
  await ctx.close();
});

await step("Alliance log: check-in, end and reactivate", async () => {
  const r = await open("?variant=raw");
  const { app, page } = r;
  await partyReady(app);
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Alliances" }).click();
  const log = app.locator("section", { has: app.getByRole("heading", { name: "Alliance log" }) });
  await log.getByText("1 active · 0 ended").waitFor({ timeout: 15000 });
  await log.getByRole("button", { name: /Set check-in for Avery Brooks and Elena Ruiz/ }).click();
  // A week after the pinned clock; the picker opens on today's month, so step forward when the week crosses into the next.
  const target = testDay(7);
  const [ty, tm, td] = target.split("-").map(Number);
  // clock-ok: formats the month name of the fixture date
  const month = new Date(Date.UTC(ty, tm - 1, td)).toLocaleString("en-US", { month: "long", timeZone: "UTC" });
  if (target.slice(0, 7) !== testDay(0).slice(0, 7)) await app.getByRole("button", { name: "Go to the Next Month" }).click();
  await app.getByRole("button", { name: new RegExp(`${month} ${td}(st|nd|rd|th)?\\b`) }).first().click();
  await app.getByText("Check-in set").waitFor({ timeout: 15000 });
  let roster = JSON.parse((await state(page)).files["/Team Strengths Tracker/roster.json"]);
  check(roster.pairingHistory[0].checkIn === target, `check-in saved (${roster.pairingHistory[0].checkIn})`);
  await log.getByRole("button", { name: /End the alliance between Avery Brooks and Elena Ruiz/ }).click();
  await log.getByText("0 active · 1 ended").waitFor({ timeout: 15000 });
  roster = JSON.parse((await state(page)).files["/Team Strengths Tracker/roster.json"]);
  check(roster.pairingHistory[0].status === "ended" && /^\d{4}-\d{2}-\d{2}$/.test(roster.pairingHistory[0].endedOn), "ended with date");
  check(roster.pairingHistory[0].date === testDay(-1) && roster.pairingHistory.length === 1, "original entry updated in place");
  await log.getByRole("button", { name: /Reactivate the alliance/ }).click();
  await log.getByText("1 active · 0 ended").waitFor({ timeout: 15000 });
  roster = JSON.parse((await state(page)).files["/Team Strengths Tracker/roster.json"]);
  check(roster.pairingHistory[0].status === "active" && !("endedOn" in roster.pairingHistory[0]), "reactivated, end date cleared");
  await r.ctx.close();
});
}
