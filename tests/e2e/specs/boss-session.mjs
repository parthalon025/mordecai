import fs from "node:fs";
import path from "node:path";
import { frameText, VOTERS, V2, V1, MOSTS, vote } from "./_boss.mjs";

export const covers = [
  "src/lib/vote-source.ts",
  "src/lib/ranks.ts",
  "src/components/boss/**",
  "src/lib/boss-*.ts",
  "src/hooks/use-boss*.ts",
  "src/pages/boss-*.tsx",
  "src/pages/encounters.tsx",
];

export async function steps({ step, check, open, state, waitFor, settled, shot, OUT, APP, LOAD_MS }) {
let boss;
await step("Boss Rooms: a full session reveals the worked example", async () => {
  boss = await open("?boss=1&route=" + encodeURIComponent("tactics?tab=boss"));
  const { app, page } = boss;
  await app.locator("select#boss-room").waitFor({ timeout: 30000 });
  await app.locator("select#boss-room").selectOption("starter:customer-success:outage-renewal");
  await app.getByRole("button", { name: "Set up the session" }).click();
  await app.getByRole("heading", { name: "Down for three hours, renewal in four months", level: 1 }).waitFor({ timeout: LOAD_MS });
  await app.getByRole("button", { name: /Start: silent read/ }).click();
  await app.getByText(/Presenting mode is on for this Boss Room/).waitFor();
  check((await app.getByRole("timer").count()) === 1, "step clock present");
  await app.getByRole("button", { name: "Open vote 1" }).click();
  await app.getByRole("img", { name: "QR code for the vote link" }).waitFor({ timeout: 10000 });
  check(await app.getByRole("heading", { name: "The 34 strengths" }).isVisible(), "theme board on screen");
  for (let i = 0; i < 8; i++) await vote(page, VOTERS[i], V1[i], `Why line ${i + 1}: restore service first`, i === 3 ? 4 : 2, MOSTS[i]);
  await vote(page, "kai.long@contoso.com", ["Woo", "Woo", "Focus"], "oops", null, "");
  if (process.env.DBG2) { await settled(page); const tt = await frameText(page); console.log(tt.slice(0, 1800)); console.log(JSON.stringify((await state(page)).calls.filter((c) => c.src === "microsoftforms").map((c) => c.op + " " + JSON.stringify(c.q)).slice(-12))); }
  await app.getByText("8 of 8 loadouts locked in").waitFor({ timeout: 30000 });
  await app.getByText(/One loadout picked a strength twice/).waitFor({ timeout: 10000 });
  check(true, "live count and duplicate prompt");
  await shot(page, "41-boss-vote");
  await app.getByRole("button", { name: /Close vote 1/ }).click();
  await app.getByText("“Why line 3: restore service first”").waitFor({ timeout: 10000 });
  const t1 = await frameText(page);
  check(!/Avery Brooks|Priya Shah|Marcus Lee|Elena Ruiz|jordan\.park/.test(t1), "no names on the shared screen during the round robin");
  await app.getByRole("button", { name: "Discussion" }).click();
  await app.getByText(/Speak last/).waitFor();
  await app.getByRole("button", { name: "Open vote 2" }).click();
  for (let i = 0; i < 8; i++) await vote(page, VOTERS[i], V2[i], `Second why ${i + 1}`, i === 3 ? 4 : 2, MOSTS[i]);
  await app.getByText("8 of 8 loadouts locked in").waitFor({ timeout: 30000 });
  await app.getByRole("button", { name: "Close voting and reveal" }).click();
  if (process.env.DBG) { const fr = page.frame({ url: /\/v1\/dev\// }); await settled(page); console.log("connected-check", await fr.evaluate(async () => { const b = [...document.querySelectorAll("button")].find((x) => /Reveal #3/.test(x.textContent)); let n = 0; const mo = new MutationObserver((m) => (n += m.length)); mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true }); await new Promise((r) => setTimeout(r, 2000)); mo.disconnect(); return { found: !!b, still: b ? b.isConnected : null, mutations: n }; })); }
  for (const n of [3, 2, 1]) { await app.getByRole("button", { name: `Reveal #${n}` }).click({ force: true }); await settled(page); }
  await app.getByRole("button", { name: "Show the full result" }).click({ force: true });
  await app.getByRole("heading", { name: "The Party's loadout" }).waitFor();
  const t2 = await frameText(page);
  // The worked example's numbers (points, split, W, shift, contested, guests) are checked in tests/gen/boss.ts; here, that the reveal shows them.
  check(/Restorative\s*14 pts/.test(t2) && /Influencing\s*42%/.test(t2) && /W = 0\.56/.test(t2) && /Contested:/.test(t2) && /from outside the group/.test(t2), "the reveal shows points, split, agreement, contested and guests");
  check(!/Self-bias/.test(t2), "self-bias hidden while presenting");
  check(/Matchup \(private\): hidden while presenting/i.test(t2), "Matchup hidden while presenting");
  await shot(page, "42-boss-reveal");
  await waitFor(page, (s) => (s.files["/Team Strengths Tracker/boss-rooms-totals.json"] || "").includes('"Restorative": 14'), "totals row written", 15000).catch(() => {});
  const st = await state(page);
  const totals = st.files["/Team Strengths Tracker/boss-rooms-totals.json"] || "";
  check(totals.includes('"Restorative": 14'), "totals row written");
  check(!/contoso|Avery|Priya|Marcus|Elena|why line/i.test(totals), "totals have no names, addresses or why text");
  const sess = st.files["/Team Strengths Tracker/boss-sessions.json"] || "";
  // ADR 0010: why text stays in boss-sessions.json (never read by Gestalt) until the manager deletes it.
  check(sess.includes("priya.shah@contoso.com") && /Second why/.test(sess), "sessions keep why text until deleted");
  const leaks = Object.entries(st.files).filter(([f, t]) => !f.endsWith("/boss-sessions.json") && /Second why/.test(t || "")).map(([f]) => f);
  check(leaks.length === 0, `why text only in boss-sessions.json, never in totals or Gestalt's files (${leaks.join(", ")})`);
});

await step("Boss Rooms: Matchup, Bestiary, gap map, exports and the character sheet", async () => {
  const { app, page } = boss;
  await app.getByRole("button", { name: "Presenting" }).click();
  await app.getByRole("button", { name: "Show private sections" }).click();
  await app.getByRole("link", { name: "Matchup" }).first().click();
  await app.getByText("Matchup · private to you").waitFor({ timeout: 15000 });
  const lead = app.locator("li", { has: app.getByRole("link", { name: "Priya Shah" }) }).first();
  check(/Communication in their Top 5/.test(await lead.innerText()), "Priya's evidence: Communication in Top 5");
  const mt = await frameText(page);
  check(!/\bscore\b|\bcan't\b/i.test(mt.replace(/never a score/gi, "")), "no score or can't");
  await lead.getByRole("button", { name: "Choose as Lead" }).click();
  await app.getByRole("heading", { name: /Support for Priya Shah/ }).waitFor();
  await app.getByRole("heading", { name: "Outcome log" }).waitFor();
  await app.getByRole("button", { name: "Poor" }).first().click();
  await app.getByText(/Logged .*poor/).waitFor({ timeout: 10000 });
  await app.getByText(/Check Priya's readiness and coach before the next stretch/).waitFor({ timeout: 10000 });
  check(true, "poor outcome prompts a readiness check");
  await shot(page, "43-boss-matchup");
  await app.getByRole("link", { name: /Back to the session/ }).click();
  await app.getByRole("link", { name: "Boss Rooms" }).click();
  await app.getByRole("button", { name: /Bestiary · what the work calls on/ }).click();
  await app.getByText(/Confidence: Too few to call/).waitFor({ timeout: 15000 });
  await app.getByRole("button", { name: /Gap map and growth plan/ }).click();
  await app.getByRole("heading", { name: /Critical gap \(\d+\)/ }).waitFor();
  await app.getByRole("button", { name: /^Exports/ }).click();
  const [dl] = await Promise.all([page.waitForEvent("download"), app.getByRole("button", { name: /Share export/ }).click()]);
  const file = path.join(OUT, "share.xlsx");
  await dl.saveAs(file);
  const { createRequire } = await import("node:module");
  const XLSX = createRequire(APP + "/package.json")("xlsx");
  const wb = XLSX.readFile(file);
  check(["Summary", "Demand", "Gap map", "Plan", "Sessions"].every((n) => wb.SheetNames.includes(n)), "share workbook sheets");
  const all = wb.SheetNames.map((n) => XLSX.utils.sheet_to_csv(wb.Sheets[n])).join("\n");
  check(!/Avery|Priya|Marcus|Elena|contoso/i.test(all), "share export has no names");
  check(/Restorative/.test(all), "share export has demand");
  await shot(page, "44-boss-hub");
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Party" }).click();
  if (process.env.DBG) { await settled(page); const tt = await frameText(page); fs.writeFileSync(path.join(OUT, "dbg-party.txt"), tt); }
  await app.getByRole("heading", { name: "Bestiary · what the work calls on" }).waitFor({ timeout: 20000 });
  check(true, "Party page Bestiary summary");
  const showAll = app.locator("#this-week").getByRole("button", { name: /Show all/ });
  if (await showAll.count()) await showAll.click();
  check(/Check Priya's readiness/.test(await app.locator("#this-week").innerText()), "This week: check readiness");
  if ((await app.getByRole("button", { name: "Presenting" }).getAttribute("aria-pressed")) === "true") {
    await app.getByRole("button", { name: "Presenting" }).click();
    await app.getByRole("button", { name: "Show private sections" }).click();
  }
  await app.getByRole("table", { name: /CliftonStrengths rank/ }).getByRole("link", { name: "Priya Shah" }).click();
  await app.getByRole("heading", { name: "Priya Shah", level: 1 }).waitFor({ timeout: LOAD_MS });
  await app.getByRole("button", { name: /Called upon · Boss Rooms/ }).waitFor({ timeout: 20000 });
  const ct = await frameText(page);
  check(!/Restorative, Communication, Command|want to lead|Second why/i.test(ct.split("Called upon")[1]?.slice(0, 400) || ""), "sheet never shows how they voted");
  await app.getByRole("button", { name: /Boss Rooms record/ }).waitFor({ timeout: 20000 });
  await app.getByRole("button", { name: /Boss Rooms record/ }).click();
  await app.getByRole("table", { name: /Strengths Priya picks/ }).waitFor();
  const rt = await app.locator("#boss-record").innerText();
  check(/1 Session \(early read\)|Early read/.test(rt) && /Changed their loadout after the discussion: 0 of 1/.test(rt), "record: early read and no change after discussion");
  check(/"Want to lead this\?" over time/.test(rt) && /2 of 5/.test(rt), "record: want to lead over time");
  const logBtn = app.locator("#log").getByRole("button", { name: /Adventure log/ });
  if ((await logBtn.getAttribute("aria-expanded")) !== "true") await logBtn.click();
  const allBtn = app.locator("#log").getByRole("button", { name: /^All/ });
  if (await allBtn.count()) await allBtn.first().click().catch(() => {});
  const lt = await app.locator("#log").evaluate((el) => el.textContent || "");
  check(/Chosen as Lead/.test(lt) && /Outcome: poor/.test(lt), "adventure log: chosen as Lead and the outcome");
  await app.getByRole("button", { name: "Presenting" }).click();
  await app.getByText(/Presenting mode is on/).waitFor();
  await settled(page);
  const pt = await frameText(page);
  check(!/From Boss Rooms\n/.test(pt.replace("From Boss Rooms: hidden", "")) && !/Strengths Priya picks|Changed their loadout/.test(pt), "presenting hides the record and the questions");
  await app.getByRole("button", { name: "Presenting" }).click();
  await app.getByRole("button", { name: "Show private sections" }).click();
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Party" }).click();
  await app.getByRole("table", { name: /CliftonStrengths rank/ }).getByRole("link", { name: "Avery Brooks" }).click();
  await app.getByRole("heading", { name: "Avery Brooks", level: 1 }).waitFor({ timeout: LOAD_MS });
  await app.getByText("From Boss Rooms").first().waitFor({ timeout: 20000 });
  check(/You changed your loadout after the discussion on "Down for three hours, renewal in four months"\. What moved you\?/.test(await frameText(page)), "duel prep: question from their own votes");
  await boss.ctx.close();
});
}
