export const covers = [
  "src/lib/loot-claim.ts",
  "src/lib/loot.ts",
  "src/lib/loot-reader.ts",
  "src/lib/boss-loot.ts",
  "src/lib/loot-announcer.ts",
  "src/hooks/use-loot.ts",
  "src/components/strengths/loot-card.tsx",
  "src/components/boss/loot.tsx",
  "src/components/boss/library.tsx",
  "src/lib/duels.ts",
];

export async function steps({ step, check, open, partyReady, state, waitFor, settled, errorsIn, LOAD_MS }) {
await step("Loot boxes from Gestalt: rarity, toss and undo, keep, alliance, duel, quest, refresh after a chat", async () => {
  const { app, page, ctx } = await open("?variant=raw&loot=1", { gestalt: true });
  const CLAIMS = "/Team Strengths Tracker/loot-claims.json";
  await partyReady(app);
  const LOOT = app.locator("section#loot");
  await LOOT.getByText("Ask who they'd like to win over next", { exact: true }).waitFor({ timeout: 25000 });
  let lt = await LOOT.innerText();
  check(/5 new/.test(lt), "five unopened boxes for the party");
  check(/2 Legendary · 1 Gold · 2 Silver/.test(lt), "counted by rarity, which Mordecai decides");
  check(/2 boxes were left out/.test(lt) && !/Should never show/.test(lt), "boxes about someone not in the party, or unreadable, are left out and counted");
  check(lt.includes("<script>alert(1)</script>") && !lt.includes("**") && !/javascript:/i.test(await LOOT.innerHTML()) && !(await LOOT.locator("script").count()), "Gestalt's text shows as plain text: no markup, no links");
  check((await LOOT.getAttribute("data-pdf-exclude")) !== null, "loot stays out of PDFs");
  const shouts = await LOOT.locator("p.font-mono").allInnerTexts();
  check(shouts.length === 5 && shouts.every((t) => /(BRONZE|SILVER|GOLD|LEGENDARY)/.test(t)), "the System announces every box");
  check(shouts.some((t) => /LEGENDARY/.test(t) && /the whole party/.test(t)) && shouts.some((t) => /GOLD/.test(t) && /quest for Priya/.test(t)), "announcements match rarity, kind and who it's for");
  check(!shouts.some((t) => /\b(team|teammates?)\b/i.test(t.replace(/Teams/g, ""))), "the announcer never says team");
  const wk = app.locator("section", { has: app.getByRole("heading", { name: "This week", exact: true }) });
  const more = wk.getByRole("button", { name: /^Show all/ });
  if (await more.count()) await more.click();
  check(await wk.getByText("Open 5 loot boxes from Gestalt").isVisible(), "This week counts unopened loot");

  // Toss, then undo
  await LOOT.getByRole("button", { name: "Toss: Bold party insight" }).click();
  await waitFor(page, (x) => /"g-4":\s*\{\s*"status":\s*"tossed"/.test(x.files[CLAIMS] || ""), "toss saved");
  check(!(await LOOT.getByText("Bold party insight", { exact: true }).count()), "a tossed box disappears");
  check(await app.getByText(/TOSSED|Tossed!|BOLD!|Into the bin!/).first().isVisible(), "tossing gets the System's commentary");
  await app.getByRole("button", { name: "Undo" }).click();
  await waitFor(page, (x) => !!x.files[CLAIMS] && !/"g-4"/.test(x.files[CLAIMS]), "undo clears the decision");
  await LOOT.getByText("Bold party insight", { exact: true }).waitFor();
  check(true, "undo brings it back");
  // Keep a party-wide insight
  await LOOT.getByRole("button", { name: "Keep: Bold party insight" }).click();
  await LOOT.getByText(/Kept · claimed/).waitFor({ timeout: 10000 });
  check(true, "kept loot stays on the Party page");
  await app.getByText("Loot Goblin").first().waitFor({ timeout: 10000 });
  check(true, "first claim unlocks an achievement");
  // Alliance: recorded in the roster
  await LOOT.getByRole("button", { name: "Form alliance: Priya and Marcus on onboarding" }).click();
  await waitFor(page, (x) => JSON.parse(x.files["/Team Strengths Tracker/roster.json"]).pairingHistory.some((h) => h.names.includes("Priya Shah") && h.names.includes("Marcus Lee") && h.status === "active"), "alliance recorded in the roster");
  await waitFor(page, (x) => /"g-3":\s*\{\s*"status":\s*"claimed"/.test(x.files[CLAIMS] || ""), "alliance box claimed");
  check(true, "claiming an alliance idea forms the alliance");

  // On Priya's sheet: a duel question, then a quest idea
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /^Crawlers/ }).click();
  await app.getByRole("link", { name: /^Priya Shah/ }).first().click();
  await app.getByRole("heading", { name: "Priya Shah", level: 1 }).waitFor({ timeout: LOAD_MS });
  const duelLoot = app.locator("section[aria-labelledby=loot-duel-heading]");
  await duelLoot.waitFor({ timeout: 20000 });
  check((await duelLoot.getAttribute("data-pdf-exclude")) !== null, "sheet loot stays out of PDFs");
  await duelLoot.getByRole("button", { name: /^Add to next duel/ }).click();
  await duelLoot.getByText(/Ask in your next duel \(1:1\)/).first().waitFor({ timeout: 10000 });
  check(true, "a claimed duel question waits for the next duel");
  const growLoot = app.locator("section[aria-labelledby=loot-grow-heading]");
  await growLoot.getByRole("button", { name: /^Start as quest/ }).click();
  const qd = app.getByRole("dialog", { name: /Start a quest|Edit quest/ });
  await qd.waitFor({ timeout: 10000 });
  check((await qd.getByLabel("Goal").inputValue()) === "Run the partner kickoff", "a quest idea fills in the goal");
  check(await qd.getByText(/From a loot box/).isVisible(), "says where it came from");
  await qd.getByRole("button", { name: "Save quest" }).click();
  await waitFor(page, (x) => /Run the partner kickoff/.test(x.files["/Team Strengths Tracker/development-plans.json"] || "") && /"g-2":\s*\{\s*"status":\s*"claimed"/.test(x.files[CLAIMS] || ""), "quest saved and box claimed");
  check(!(await growLoot.count()) || !(await growLoot.getByRole("button", { name: /^Start as quest/ }).count()), "a claimed quest idea leaves the sheet");

  // Gestalt drops a box during a chat; it shows after the reply
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /^Party/ }).click();
  await partyReady(app);
  await app.getByRole("button", { name: "Ask Gestalt", exact: true }).click();
  const sheet = app.getByRole("dialog", { name: /Gestalt/ });
  await sheet.getByRole("textbox", { name: /Message Gestalt/ }).fill("Any loot for Elena?");
  await sheet.getByRole("button", { name: "Send message" }).click();
  await sheet.getByText(/dropped a loot box/).waitFor({ timeout: 20000 });
  await page.keyboard.press("Escape");
  await app.locator("section#loot").getByText("Give Elena the first draft of the strategy", { exact: true }).waitFor({ timeout: 20000 });
  check(true, "new loot appears after Gestalt replies");
  const claims = JSON.parse((await state(page)).files[CLAIMS]);
  check(claims.version === 1 && Object.keys(claims.claims).length >= 4, "decisions live in their own file");
  check(!(await state(page)).calls.some((c) => (c.op === "UpdateFile" || c.op === "CreateFile") && /gestalt-loot/.test(JSON.stringify(c.q) + (c.url || ""))), "Mordecai never writes Gestalt's loot file");
  await app.getByRole("switch", { name: "Dungeon extras" }).click();
  await settled(page);
  check(!(await app.locator("section#loot p.font-mono").count()) && (await app.locator("section#loot").getByText("Give Elena the first draft of the strategy", { exact: true }).isVisible()), "Dungeon extras off: plain wording, same loot");
  await app.getByRole("switch", { name: "Dungeon extras" }).click();
  await ctx.close();
});

await step("Loot boxes for rooms from Gestalt are listed in the Boss Rooms library", async () => {
  // The room view takes its boxes from the same reader as the Party's card: the box for a room that the card does not count as left out shows here.
  const { app, ctx } = await open("?boss=1&loot=1&route=" + encodeURIComponent("encounters?tab=boss#boss-library"), { gestalt: true });
  const ROOMS = app.locator("section[aria-labelledby=boss-loot]");
  await ROOMS.getByText(/Review of the outage room/).waitFor({ timeout: 45000 });
  check(/Room review:\s*Review of the outage room · passes/.test(await ROOMS.innerText()), "a Gestalt box for a room is listed in the Boss Rooms library");
  check(!(await ROOMS.getByText("Bold party insight").count()), "the Party's boxes are not listed there");
  await ctx.close();
});

await step("A room draft from Gestalt is claimed when its room is saved: Cancel, another room and a failed save leave it", async () => {
  // ?bossRaid=1 puts the Manager's own room file in place, so a spec can refuse its saves.
  const { app, page, ctx } = await open("?boss=1&bossRaid=1&loot=1&route=" + encodeURIComponent("encounters?tab=boss#boss-library"), { gestalt: true });
  const ROOMS = app.locator("section[aria-labelledby=boss-loot]");
  const LIBRARY = "/Team Strengths Tracker/boss-rooms.json";
  const CLAIMS = "/Team Strengths Tracker/loot-claims.json";
  const A = "Late handoff draft", B = "Silent vendor draft";
  const row = (name) => ROOMS.locator("li", { hasText: name });
  const openIt = (name) => row(name).getByRole("button", { name: "Open in the editor" }).click();
  const title = app.locator("#room-title");
  const tick = () => app.getByRole("checkbox", { name: /I checked that this room names no customer/ }).click();
  const refuse = (path) => page.evaluate((p) => (window.__e2e.fail.update = p), path);
  const files = async () => (await state(page)).files;
  const rooms = async () => JSON.parse((await files())[LIBRARY]).rooms;
  const claimedPattern = (id) => new RegExp(`"${id}":\\s*\\{\\s*"status":\\s*"claimed"`);
  const claimed = async (id) => claimedPattern(id).test((await files())[CLAIMS] || "");
  const untouched = async (id) => !new RegExp(id).test((await files())[CLAIMS] || "");
  await row(A).waitFor({ timeout: 45000 });
  await row(B).waitFor();

  // Opening a draft claims nothing, and Cancel leaves the box where it was.
  await openIt(A);
  await title.waitFor();
  check((await title.inputValue()) === A, "Open in the editor shows the draft");
  await settled(page);
  check(await untouched("g-8"), "opening the draft claims nothing");
  await app.getByRole("button", { name: "Cancel" }).click();
  await settled(page);
  check((await row(A).count()) === 1 && (await untouched("g-8")), "Cancel: the box is still listed and nothing is claimed");

  // The editor shows the room opened last.
  await openIt(A);
  await title.waitFor();
  const happening = await app.locator("#room-happening").inputValue(); // text that passes the editor's checks, for the other room below
  await app.getByRole("button", { name: "Edit Outage Raid" }).click();
  await settled(page);
  check((await title.inputValue()) === "Outage Raid", "Edit on another room shows that room, not the draft");
  check((await row(A).count()) === 1 && (await untouched("g-8")), "the draft's box is left alone");
  // Saving that room writes no claim for the draft's box.
  await app.locator("#room-happening").fill(happening);
  await app.getByRole("button", { name: "Save room" }).click();
  await app.getByText("Room saved.").first().waitFor({ timeout: 10000 });
  await settled(page);
  check((await row(A).count()) === 1 && (await untouched("g-8")), "saving the other room leaves the draft's box alone");

  // A save that fails claims nothing; a save that works claims the box.
  await openIt(A);
  await title.waitFor();
  await tick();
  await refuse(LIBRARY);
  await app.getByRole("button", { name: "Save room" }).click();
  await settled(page);
  check((await title.count()) === 1 && !(await rooms()).some((r) => r.title === A) && (await untouched("g-8")), "a failed save keeps the editor open and claims nothing");
  await refuse("");
  await app.getByRole("button", { name: "Save room" }).click();
  await waitFor(page, (x) => JSON.parse(x.files[LIBRARY]).rooms.some((r) => r.title === A) && claimedPattern("g-8").test(x.files[CLAIMS] || ""), "room saved and box claimed");
  await row(A).waitFor({ state: "detached", timeout: 10000 });
  check((await rooms()).find((r) => r.title === A)?.key === "gestalt-g-8", "the saved room has the key the box gives it");

  // A saved room whose claim failed: the box waits, and opening it again claims it without a second copy.
  await refuse(CLAIMS);
  await openIt(B);
  await title.waitFor();
  await tick();
  await app.getByRole("button", { name: "Save room" }).click();
  await app.getByText(/The room is saved, but its draft couldn't be marked claimed/).first().waitFor({ timeout: 10000 });
  check((await rooms()).some((r) => r.title === B) && (await row(B).count()) === 1 && !(await claimed("g-9")), "room saved, box still listed and unclaimed");
  await refuse("");
  await openIt(B);
  await waitFor(page, (x) => claimedPattern("g-9").test(x.files[CLAIMS] || ""), "box claimed with no second copy");
  await row(B).waitFor({ state: "detached", timeout: 10000 });
  check((await title.count()) === 0 && (await rooms()).filter((r) => r.title === B).length === 1, "no editor opened and the library holds one copy");
  await ctx.close();
});

const REFUSED = "A refused room write leaves a room's box listed and says so, with nothing thrown";
await step(REFUSED, async () => {
  const { app, page, ctx } = await open("?boss=1&bossRaid=1&loot=1&route=" + encodeURIComponent("encounters?tab=boss#boss-library"), { gestalt: true });
  const ROOMS = app.locator("section[aria-labelledby=boss-loot]");
  const LIBRARY = "/Team Strengths Tracker/boss-rooms.json";
  const CLAIMS = "/Team Strengths Tracker/loot-claims.json";
  const row = ROOMS.locator("li", { hasText: "Review of the raid room" });
  await row.waitFor({ timeout: 45000 });
  await page.evaluate((p) => (window.__e2e.fail.update = p), LIBRARY);
  await row.getByRole("button", { name: "Show on the room" }).click();
  await app.getByText("Couldn't save to OneDrive. Try again.").first().waitFor({ timeout: 10000 });
  await settled(page);
  const files = (await state(page)).files;
  check((await row.count()) === 1 && !/g-10/.test(files[CLAIMS] || "") && !/"review"/.test(files[LIBRARY]), "the room write was refused: the box is still listed, nothing is claimed and the room is unchanged");
  check(!errorsIn(REFUSED).some((e) => /pageerror/.test(e)), "the refused write threw nothing");
  await page.evaluate(() => (window.__e2e.fail.update = ""));
  await row.getByRole("button", { name: "Show on the room" }).click();
  await waitFor(page, (x) => /"review"/.test(x.files[LIBRARY]) && /"g-10":\s*\{\s*"status":\s*"claimed"/.test(x.files[CLAIMS] || ""), "room changed and box claimed");
  await row.waitFor({ state: "detached", timeout: 10000 });
  await ctx.close();
});
}
