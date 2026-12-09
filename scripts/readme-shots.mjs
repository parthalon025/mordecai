// Retakes the pictures in the README and docs/features.md (docs/images/*.png) from the e2e harness: the invented
// test Party on mocked connectors, the pinned clock, the start Skin. No real person's data is ever on screen.
//   node scripts/readme-shots.mjs [scene…]        (no names = every scene; E2E_OUT as for the e2e)
// Retake them when a pictured page changes enough that the docs mislead, then look at each one before you commit.
import fs from "node:fs";
import path from "node:path";
import { APP, EXPECTED_ERRORS, START_SKIN, startHarness, createRun } from "../tests/e2e/harness.mjs";
import { says, vote, VOTERS, V1, V2, MOSTS } from "../tests/e2e/specs/_boss.mjs";

const DIR = path.join(APP, "docs/images");
const VIEWPORT = { width: 1440, height: 900 };
const S = says(START_SKIN.id);
const at = (route) => "&route=" + encodeURIComponent(route);

/**
 * Each scene opens one harness query and takes one or more pictures. `s` holds the page, the app frame and:
 * snap(name) (waits for the page to settle, then saves docs/images/<name>.png), to(text) (scrolls the first
 * heading, button or summary starting with `text` to the top of the screen), presentingOff().
 */
const SCENES = {
  party: ["?variant=raw&loot=1&cal=1", {}, async (s) => {
    await s.partyReady();
    await s.snap("party");
    // One of the harness's boxes carries markup to test escaping; toss it so the picture shows only real suggestions.
    await s.app.getByRole("button", { name: "Toss: Bold party insight" }).click();
    await s.app.getByRole("button", { name: "Undo" }).waitFor({ state: "hidden", timeout: 30000 }).catch(() => {});
    for (const [text, name] of [["Loot boxes", "party-loot"], ["Lead this week", "party-lead"], ["Party strengths", "party-strengths"], ["Party insights", "party-insights"], ["Party alliance synergies", "party-synergies"], ["Most common strengths", "party-level"]]) {
      await s.to(text);
      await s.snap(name);
    }
  }],
  "add-crawler": ["?variant=raw", {}, async (s) => {
    await s.partyReady();
    await s.app.getByRole("button", { name: "Add crawler", exact: true }).click();
    await s.app.getByRole("dialog", { name: /Add a crawler/ }).waitFor();
    await s.snap("crawler-add");
  }],
  gestalt: ["?variant=raw", {}, async (s) => {
    await s.partyReady();
    await s.app.getByRole("button", { name: "Ask Gestalt", exact: true }).click();
    await s.app.getByRole("dialog").first().waitFor();
    await s.snap("gestalt");
  }],
  "whats-new": ["?variant=raw&whatsNew=1", { noHeading: true }, async (s) => {
    await s.app.getByRole("heading", { name: /What's new in/ }).waitFor({ timeout: s.LOAD_MS });
    await s.snap("whats-new");
  }],
  crawler: ["?variant=raw" + at("people"), { collapsed: true }, async (s) => s.snap("crawler")],
  "crawler-sheet": ["?variant=raw&meAs=avery&deep=1&loot=1&cal=1" + at("people/Priya Shah"), {}, async (s) => {
    for (const [text, name] of [["In Priya", "crawler-words"], ["Synergies", "crawler-synergies"], ["Lead Priya", "crawler-lead"], ["You and Priya", "crawler-flex"], ["Priya's path", "crawler-grow"], ["Duel prep", "crawler-duel"], ["Duel log", "crawler-duel-log"], ["Connect prep", "crawler-connect"]]) {
      await s.to(text);
      await s.snap(name);
    }
  }],
  tactics: ["?variant=raw&notes=1&deep=1" + at("tactics"), {}, async (s) => {
    for (const need of ["Dig into data or a hard problem", "Plan and organize moving parts", "Build trust with a customer or stakeholder"])
      await s.app.getByRole("button", { name: need, exact: true }).click();
    await s.snap("tactics");
    for (const [tab, name] of [["Coaching", "tactics-coaching"], ["Feedback", "tactics-feedback"], ["Decision check", "tactics-decision"], ["Change", "tactics-change"], ["Care check", "tactics-care"], ["New crawler", "tactics-newcomer"]]) {
      await s.app.getByRole("tab", { name: tab }).click();
      await s.snap(name);
    }
    await s.app.getByRole("tab", { name: "Friction" }).click();
    for (const [id, who] of [["#fr-a", "Avery Brooks"], ["#fr-b", "Priya Shah"]]) {
      await s.app.locator(id).focus();
      await s.page.keyboard.press("Enter");
      await s.app.getByRole("option", { name: new RegExp(who) }).press("Enter");
    }
    await s.snap("tactics-friction");
  }],
  "tactics-you": ["?variant=raw&meAs=avery" + at("tactics"), {}, async (s) => {
    await s.app.getByRole("tab", { name: "Your leadership" }).click();
    await s.snap("tactics-you");
  }],
  alliances: ["?variant=raw" + at("partnerships"), { collapsed: true }, async (s) => s.snap("alliances")],
  guilds: ["?variant=raw&guilds=1" + at("guilds"), { collapsed: true }, async (s) => s.snap("guilds")],
  "guild-focus": ["?variant=raw&guilds=1", { collapsed: true }, async (s) => {
    await s.partyReady();
    await s.app.getByRole("combobox").first().click();
    await s.app.getByRole("option", { name: /Contoso account/ }).click();
    await s.snap("guild-focus");
  }],
  "boss-setup": ["?variant=raw" + at("encounters"), {}, async (s) => s.snap("boss-setup")],
  // A whole Session, as the boss-session spec runs it: the live vote, the reveal and the Matchup.
  "boss-session": ["?boss=1" + at("tactics?tab=boss"), { noHeading: true }, async (s) => {
    const { app, page } = s;
    await s.extrasOff(); // the achievement pop-ups would cover the vote and the reveal
    await app.locator("select#boss-room").waitFor({ timeout: s.LOAD_MS });
    await app.locator("select#boss-room").selectOption("starter:customer-success:outage-renewal");
    await app.getByRole("button", { name: "Set up the session" }).click();
    await app.getByRole("heading", { name: "Down for three hours, renewal in four months", level: 1 }).waitFor({ timeout: s.LOAD_MS });
    await app.getByRole("button", { name: /Start: silent read/ }).click();
    await app.getByText(S.presentingRoom).waitFor();
    await app.getByRole("button", { name: S.openVote1 }).click();
    await app.getByRole("img", { name: "QR code for the vote link" }).waitFor();
    for (let i = 0; i < 8; i++) await vote(page, VOTERS[i], V1[i], `Restore service first, then talk renewal (${i + 1})`, i === 3 ? 4 : 2, MOSTS[i]);
    await app.getByText(S.locked(8, 8)).waitFor({ timeout: 30000 });
    await s.snap("boss-vote");
    await app.getByRole("button", { name: S.closeVote1 }).click();
    await app.getByText(/Restore service first, then talk renewal/).first().waitFor({ timeout: 10000 });
    await app.getByRole("button", { name: "Discussion" }).click();
    await app.getByText(/Speak last/).waitFor();
    await app.getByRole("button", { name: S.openVote2 }).click();
    for (let i = 0; i < 8; i++) await vote(page, VOTERS[i], V2[i], `Own the outage before the renewal (${i + 1})`, i === 3 ? 4 : 2, MOSTS[i]);
    await app.getByText(S.locked(8, 8)).waitFor({ timeout: 30000 });
    await app.getByRole("button", { name: "Close voting and reveal" }).click();
    for (const n of [3, 2, 1]) { await app.getByRole("button", { name: `Reveal #${n}` }).click({ force: true }); await s.settled(); }
    await app.getByRole("button", { name: "Show the full result" }).click({ force: true });
    await app.getByRole("heading", { name: S.partyLoadout }).waitFor();
    await s.snap("boss-reveal");
    await s.presentingOff();
    await app.getByRole("link", { name: S.matchup }).first().click();
    await app.getByRole("heading", { level: 1 }).first().waitFor();
    await s.snap("boss-matchup");
  }],
  encounters: ["?boss=1&bossMap=1&bossRaid=1&bossTree=1" + at("tactics?tab=boss"), { collapsed: true }, async (s) => {
    await s.presentingOff();
    for (const [section, name] of [["Bestiary", "encounters"], ["Gap map", "boss-gaps"], ["Thinking map", "boss-thinking"], ["Room library", "boss-library"]]) {
      const button = s.app.getByRole("button", { name: new RegExp(`^${section}`) }).first();
      if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
      await s.to(section);
      await s.snap(name);
      if (section !== "Room library") await button.click(); // closed again, so the next section sits where it starts
    }
    await s.app.getByRole("button", { name: "Edit Outage Raid" }).click();
    await s.app.getByRole("button", { name: /Preview and lock/ }).click();
    const picture = s.app.getByRole("group", { name: S.treePicture });
    await picture.waitFor({ timeout: s.LOAD_MS });
    await picture.evaluate((el) => { el.scrollIntoView({ block: "start" }); window.scrollBy(0, -200); });
    await s.snap("boss-raid");
  }],
  "battle-kit": ["?variant=raw" + at("encounters?tab=meeting"), {}, async (s) => s.snap("battle-kit")],
  handoff: ["?variant=raw&consent=1" + at("handoff"), {}, async (s) => s.snap("handoff")],
  company: ["?variant=raw" + at("company"), {}, async (s) => {
    await s.app.getByRole("button", { name: "Open company file" }).click();
    await s.app.getByRole("group", { name: "Principle 1" }).waitFor({ timeout: s.LOAD_MS });
    await s.snap("company");
  }],
  handbook: ["?variant=raw" + at("handbook"), {}, async (s) => s.snap("handbook")],
};

const only = process.argv.slice(2);
const h = await startHarness();
const run = createRun(h, "readme-shots");
const { open, partyReady, settled, LOAD_MS } = run.api;
let failed = 0;
const taken = [];
fs.mkdirSync(path.join(run.api.OUT, "readme-shots"), { recursive: true });
for (const [scene, [query, opts, take]] of Object.entries(SCENES)) {
  if (only.length && !only.includes(scene)) continue;
  const { ctx, page, app } = await open(query, { viewport: VIEWPORT, collapsed: !!opts.collapsed });
  const frame = () => page.frame({ url: /\/v1\/dev(\/|\?|$)/ });
  const s = {
    app, page, LOAD_MS,
    partyReady: () => partyReady(app),
    settled: () => settled(page),
    snap: async (name) => {
      await settled(page);
      // Into E2E_OUT first: a write inside the app folder reloads the dev server mid-scene. Copied in at the end.
      await page.screenshot({ path: path.join(run.api.OUT, "readme-shots", `${name}.png`) });
      taken.push(name);
      console.log(`✓ ${name}`);
    },
    to: async (text) => {
      // A deferred section renders only once it nears the screen, so scroll down a screen at a time until it shows.
      for (let tries = 0; ; tries++) {
        const found = await frame().evaluate((t) => {
          const el = [...document.querySelectorAll("h2, h3, button, summary, legend")].find((e) => e.textContent.trim().startsWith(t));
          if (!el) { window.scrollBy(0, window.innerHeight); return false; }
          el.scrollIntoView({ block: "start" });
          window.scrollBy(0, -150); // clear of the sticky top bar and page header
          return true;
        }, text);
        if (found) return;
        if (tries > 30) throw new Error(`nothing on the page starts with "${text}"`);
        await settled(page);
      }
    },
    extrasOff: async () => {
      const extras = app.getByRole("switch", { name: /extras/i });
      await extras.waitFor({ timeout: LOAD_MS });
      if ((await extras.getAttribute("aria-checked")) === "true") await extras.click();
    },
    presentingOff: async () => {
      const presenting = app.getByRole("button", { name: "Presenting" });
      await presenting.waitFor({ timeout: LOAD_MS });
      if ((await presenting.getAttribute("aria-pressed")) === "true") {
        await presenting.click();
        await app.getByRole("button", { name: "Show private sections" }).click();
      }
    },
  };
  try {
    if (!opts.noHeading) await app.getByRole("heading", { level: 1 }).first().waitFor({ timeout: LOAD_MS });
    await take(s);
  } catch (e) {
    failed++;
    console.log(`✗ ${scene}: ${String(e.message || e).split("\n")[0]}`);
    await page.screenshot({ path: path.join(run.api.OUT, `readme-shots-${scene}.png`) }).catch(() => {});
  }
  await ctx.close();
}
const errors = run.consoleErrors.filter((e) => !EXPECTED_ERRORS.test(e));
if (errors.length) console.log("console errors:\n" + errors.join("\n"));
await h.close();
for (const name of taken) fs.copyFileSync(path.join(run.api.OUT, "readme-shots", `${name}.png`), path.join(DIR, `${name}.png`));
console.log(`${taken.length} pictures copied to docs/images`);
process.exit(failed ? 1 : 0);
