// Raid tree builder: a keyboard-only build of the owner's Raid through the guided stages and "Goes to" pickers (drawn on
// the canvas), the validation panel, warning acknowledgment, lock and versions. Validation rules are logic
// (tests/gen/raid-tree.ts); this spec checks the screens, focus and what is saved.
import fs from "node:fs";
import path from "node:path";
import { says } from "./_boss.mjs";
export { skins } from "./_boss.mjs";

export const covers = ["src/components/boss/raid-builder.tsx", "src/components/boss/library.tsx", "src/lib/raid-tree.ts", "src/lib/raid-store.ts"];

const ROOMS = "/Team Strengths Tracker/boss-rooms.json";

async function openBuilder(open, viewport) {
  const r = await open("?boss=1&route=" + encodeURIComponent("tactics?tab=boss"), viewport ? { viewport } : {});
  const { app } = r;
  const lib = app.getByRole("button", { name: /Room library/ }).first();
  await lib.waitFor({ timeout: 45000 });
  if ((await lib.getAttribute("aria-expanded")) !== "true") await lib.click();
  await app.getByRole("button", { name: "Write a room" }).click();
  return r;
}

/** Fills a field without the mouse: focus, then type. */
const typeIn = async (page, loc, text) => { await loc.focus(); await loc.fill(""); await page.keyboard.insertText(text); };
/** Picks a select option without the mouse: focus, then select. */
const choose = async (loc, value) => { await loc.focus(); await loc.selectOption(value); };

/** `S` is what the screens say on the run's Skin (says(skin)): both Skins' runs share this module. */
async function fillRoom(app, page, ex, S) {
  await typeIn(page, app.locator("#room-title"), ex.room.title);
  await choose(app.locator("#room-cat"), "customer-escalation");
  for (const p of ["Time", "Conflict"]) { await app.getByRole("checkbox", { name: p }).focus(); await page.keyboard.press("Space"); }
  await typeIn(page, app.locator("#room-happening"), ex.room.scenario);
  for (const k of ["involved", "stakes", "success", "constraints"]) await typeIn(page, app.locator(`#room-${k}`), ex.room[k]);
  for (const a of ex.approaches) {
    await typeIn(page, app.getByLabel(`Approach ${a.id}`, { exact: true }), a.text);
    await choose(app.getByLabel(`Approach ${a.id} domain`), a.domain);
  }
  await choose(app.locator("#room-type"), "raid");
  await app.getByRole("heading", { name: S.raidTree }).waitFor({ timeout: 15000 });
}

const next = async (app) => { const b = app.getByRole("button", { name: /^Next:/ }); await b.focus(); await b.press("Enter"); };

export async function steps({ skin, step, check, open, state, waitFor, shot, APP, OUT }) {
const S = says(skin);
const ex = JSON.parse(fs.readFileSync(path.join(APP, "docs/specs/examples/example-raid-escalation-x1.0.json"), "utf8"));

await step("Raid builder: build the owner's Raid by pickers, fix an error, acknowledge a warning, lock", async () => {
  const r = await openBuilder(open, { width: 1280, height: 900 });
  const { app, page } = r;
  await fillRoom(app, page, ex, S);
  check(await app.getByRole("button", { name: /1\. Approach lines/ }).getAttribute("aria-current") === "step", "guided mode starts at the approach lines");
  const made = new Set();
  const pick = async (label, target) => {
    const value = target === "MERGE" ? "MERGE" : made.has(target) ? target : "__new__";
    made.add(target);
    await choose(app.getByLabel(label, { exact: true }), value);
  };
  for (const a of ex.approaches) await pick(`Approach ${a.id} goes to`, a.goesTo);
  await next(app);
  const fillReaction = async (re) => {
    await choose(app.getByLabel(`${re.id} presses`), re.presses);
    await choose(app.getByLabel(`${re.id} arrives as`), re.source);
    await typeIn(page, app.getByLabel(re.turn === 1 ? S.normal(re.id) : `${re.id} reaction`), re.normal);
    if (re.turn === 1) await typeIn(page, app.getByLabel(S.heroic(re.id)), re.heroic);
  };
  for (const re of ex.reactions.filter((x) => x.turn === 1)) await fillReaction(re);
  await next(app);
  const myId = (c) => c.afterReaction + { Executing: "E", Influencing: "I", "Relationship Building": "R", "Strategic Thinking": "S" }[c.domain];
  for (const c of ex.counteractions.filter((x) => x.turn === 1)) {
    await typeIn(page, app.getByLabel(`${myId(c)} text`), c.text);
    await pick(`${myId(c)} goes to`, c.goesTo);
  }
  await next(app);
  for (const re of ex.reactions.filter((x) => x.turn === 2)) await fillReaction(re);
  await next(app);
  for (const c of ex.counteractions.filter((x) => x.turn === 2)) await typeIn(page, app.getByLabel(`${myId(c)} text`), c.text);
  await next(app);
  await choose(app.getByLabel(S.mergeArrives), ex.merge.source);
  await typeIn(page, app.getByLabel(S.mergeText), ex.merge.text);
  const drawn = await app.getByTestId("raid-canvas").locator("path[data-edge]").evaluateAll((ps) => ps.map((p) => p.dataset.edge));
  const goes = [...ex.approaches.map((a) => `${a.id}->${a.goesTo}`), ...ex.counteractions.map((c) => `${myId(c)}->${c.goesTo}`)];
  check(goes.every((g) => drawn.includes(g)), `the canvas draws every "Goes to" set by the pickers: missing ${goes.filter((g) => !drawn.includes(g))}`);
  await shot(page, "raid-canvas-keyboard-build");
  await next(app);
  for (const [i, x] of ex.contingencyInjects.entries()) {
    await app.getByRole("button", { name: "Add an inject" }).click();
    await app.locator(`#raid-inject-${i}-purpose`).selectOption(x.purpose);
    await app.getByLabel(`Inject ${x.id} arrives as`).selectOption(x.source);
    await app.getByLabel(`Inject ${x.id} text`).fill(x.text);
  }
  await next(app);
  const status = app.locator("#raid-validation-title ~ [role=status]");
  await status.filter({ hasText: "No issues" }).waitFor({ timeout: 10000 }).catch(() => {});
  const s0 = await status.innerText();
  check(/No issues/.test(s0), `the owner's Raid built by pickers validates clean: ${s0} ${s0.includes("No") ? "" : await app.locator("#raid-validation-title").locator("..").innerText()}`);
  check((await status.getAttribute("aria-live")) === "polite", "validation summary is announced politely");
  const lock = app.getByRole("button", { name: "Lock this version" });

  // An error blocks lock; "Go to card" takes focus to the card.
  await app.getByRole("button", { name: /2\. Turn 1 reactions/ }).click();
  await app.getByLabel(S.heroic("R1")).fill("");
  await status.filter({ hasText: "1 error" }).waitFor({ timeout: 5000 });
  check(await lock.isDisabled(), "lock is blocked by an error");
  await app.getByRole("button", { name: /1\. Approach lines/ }).click();
  const row = app.locator("li", { hasText: "heroic-missing" });
  await row.getByRole("button", { name: /Go to the card/ }).click();
  await app.getByLabel(S.heroic("R1")).waitFor();
  const focused = await app.locator(":focus").getAttribute("id");
  check(focused === "raid-card-reaction-R1", `Go to card opens the stage and focuses the card (${focused})`);
  await app.getByLabel(S.heroic("R1")).fill(ex.reactions[0].heroic);
  await status.filter({ hasText: "No issues" }).waitFor({ timeout: 5000 });

  // A warning needs acknowledgment.
  await app.getByLabel("R1 presses").selectOption("Executing");
  await status.filter({ hasText: "0 errors, 1 warning" }).waitFor({ timeout: 5000 });
  check(await lock.isDisabled(), "lock waits for the warning to be acknowledged");
  await app.locator('section[aria-labelledby="raid-builder-title"]').screenshot({ path: path.join(OUT, "raid-builder-card-warning-1440.png") });
  await app.getByRole("checkbox", { name: /Keep this knowingly/ }).click();
  check(await lock.isEnabled(), "acknowledging the warning allows lock");
  await lock.click();
  await waitFor(page, (s) => /"locked": true/.test(s.files[ROOMS] || ""), "locked tree saved", 15000);
  const trees = JSON.parse((await state(page)).files[ROOMS]).raidTrees;
  const h = Object.values(trees)[0];
  check(h.length === 1 && h[0].version === 1 && h[0].locked && h[0].counteractions.length === 24 && h[0].reactions.length === 6, "version 1 saved locked with every card");
  await app.getByText("Version 1 · Locked").first().waitFor();
  check(await app.getByLabel("R1 presses").isDisabled(), "a locked version's cards are frozen");
  await app.getByRole("button", { name: "Edit as a new version" }).click();
  await app.getByText("Version 2 · Draft, not saved").first().waitFor();
  await app.getByRole("button", { name: S.saveRaidTree }).click();
  await waitFor(page, (s) => (JSON.parse(s.files[ROOMS] || "{}").raidTrees ? Object.values(JSON.parse(s.files[ROOMS]).raidTrees)[0].length === 2 : false), "version 2 saved", 15000);
  const h2 = Object.values(JSON.parse((await state(page)).files[ROOMS]).raidTrees)[0];
  check(h2[0].locked && !h2[1].locked && h2[1].version === 2, "editing after lock makes version 2; version 1 stays locked");
  await r.ctx.close();
});

// The three widths share one builder, resized.
let lp;
const layout = (width) => async () => {
    if (!lp) {
      lp = await openBuilder(open, { width, height: 900 });
      await fillRoom(lp.app, lp.page, ex, S);
      await lp.app.getByLabel("Approach A goes to", { exact: true }).selectOption("__new__");
      await lp.app.getByRole("button", { name: /^Next:/ }).click();
      await lp.app.getByLabel(S.normal("R1")).waitFor();
    }
    const { app, page } = lp;
    await page.setViewportSize({ width, height: 900 });
    const frame = page.frame({ url: /\/v1\/dev\// });
    const overflow = await frame.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(overflow <= 1, `no horizontal overflow at ${width} px (${overflow}px)`);
    await shot(page, `raid-builder-${width}`);
    await app.locator('section[aria-labelledby="raid-builder-title"]').screenshot({ path: path.join(OUT, `raid-builder-card-${width}.png`) });
};
await step("Raid builder: layout at 390 px", layout(390));
await step("Raid builder: layout at 900 px", layout(900));
await step("Raid builder: layout at 1280 px", layout(1280));
}
