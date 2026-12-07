// Raid canvas (ticket 08): drag a line from a card's dot, screen-reader names, and the stacked layout below 900 px.
// Lines and diamonds drawn from the picker data are logic (tests/gen/raid-canvas.ts); raid-builder's full build checks
// the canvas draws them on screen.
import fs from "node:fs";
import path from "node:path";
import { says } from "./_boss.mjs";
export { skins } from "./_boss.mjs";

export const covers = ["src/components/boss/raid-canvas.tsx", "src/lib/raid-canvas.ts", "src/components/boss/raid-builder.tsx"];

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
/** Picks a select option without the mouse: focus, then choose by keyboard-equivalent selection. */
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

const canvas = (app) => app.getByTestId("raid-canvas");
const lines = (app) => canvas(app).locator("path[data-edge]");

export async function steps({ skin, step, check, open, shot, APP, OUT }) {
const S = says(skin);
const ex = JSON.parse(fs.readFileSync(path.join(APP, "docs/specs/examples/example-raid-escalation-x1.0.json"), "utf8"));

await step("Raid canvas: drag a line from Approach A's dot to R2 sets the Goes to picker", async () => {
  const { app, page } = await openBuilder(open, { width: 1280, height: 900 });
  await fillRoom(app, page, ex, S);
  check((await canvas(app).getAttribute("data-layout")) === "canvas", "1280 px shows the left-to-right canvas");
  await app.getByLabel("Approach A goes to", { exact: true }).selectOption("__new__");
  await app.getByLabel("Approach B goes to", { exact: true }).selectOption("__new__");
  check((await canvas(app).locator('path[data-edge="A->R1"]').count()) === 1, "a picked line is drawn on the canvas");
  await canvas(app).locator('[data-node="A"]').scrollIntoViewIfNeeded();
  const dot = await canvas(app).locator('[data-dot="A"]').boundingBox();
  const to = await canvas(app).locator('[data-node="R2"]').boundingBox();
  await page.mouse.move(dot.x + dot.width / 2, dot.y + dot.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + 20, to.y + 10, { steps: 8 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 4 });
  await page.mouse.up();
  check((await app.getByLabel("Approach A goes to", { exact: true }).inputValue()) === "R2", "the drawn line set Approach A's Goes to picker to R2");
  check((await canvas(app).locator('path[data-edge="A->R2"]').count()) === 1 && (await canvas(app).locator('path[data-edge="A->R1"]').count()) === 0, "the canvas redraws from the picker data");
  check(/Line drawn: A goes to R2/.test(await canvas(app).getByRole("status").innerText()), "the drawn line is announced politely");
  // Dropping on a card that is not a target changes nothing.
  const room = await canvas(app).locator('[data-node="room"]').boundingBox();
  await page.mouse.move(dot.x + dot.width / 2, dot.y + dot.height / 2);
  await page.mouse.down();
  await page.mouse.move(room.x + 20, room.y + 20, { steps: 6 });
  await page.mouse.up();
  check((await app.getByLabel("Approach A goes to", { exact: true }).inputValue()) === "R2", "a drop outside the allowed targets leaves the line alone");
});

await step("Raid canvas: screen-reader names and the picker alternative", async () => {
  const { app, page } = await openBuilder(open, { width: 1280, height: 900 });
  await fillRoom(app, page, ex, S);
  await choose(app.getByLabel("Approach A goes to", { exact: true }), "__new__");
  const pic = app.getByRole("group", { name: S.treePicture });
  check(await pic.isVisible(), "the canvas is a named group");
  check(/Goes to pickers/.test(await pic.getAttribute("aria-describedby").then((id) => app.locator(`#${id}`).innerText())), "its description points keyboard and screen-reader users to the pickers");
  check((await canvas(app).locator('[data-dot][aria-hidden="true"]').count()) === (await canvas(app).locator("[data-dot]").count()), "drag dots are hidden from screen readers (the pickers set the same lines)");
  check((await canvas(app).locator("svg[aria-hidden=true]").count()) === 1, "the line drawing is decorative");
  check(/Decision point after the room: Approach vote/.test(await pic.innerText().catch(() => "")) || (await pic.getByText("Decision point after the room: Approach vote").count()) === 1, "the approach diamond has a spoken name");
  check((await canvas(app).getByRole("status").getAttribute("aria-live")) === "polite", "line changes are announced politely");
});

// The three widths share one builder, resized: the layout follows the width, not a reload.
let lp;
const layout = (width) => async () => {
  if (!lp) {
    lp = await openBuilder(open, { width, height: 900 });
    await fillRoom(lp.app, lp.page, ex, S);
    await choose(lp.app.getByLabel("Approach A goes to", { exact: true }), "__new__");
    await choose(lp.app.getByLabel("Approach B goes to", { exact: true }), "__new__");
    await choose(lp.app.getByLabel("Approach C goes to", { exact: true }), "R2");
  }
  const { app, page } = lp;
  await page.setViewportSize({ width, height: 900 });
  await canvas(app).and(app.locator(`[data-layout="${width < 900 ? "stacked" : "canvas"}"]`)).waitFor({ timeout: 10000 }).catch(() => {});
  const stacked = (await canvas(app).getAttribute("data-layout")) === "stacked";
  check(stacked === width < 900, `${width} px is ${width < 900 ? "stacked" : "the canvas"}`);
  if (stacked) {
    const branches = canvas(app).getByRole("list", { name: S.treeBranches });
    check((await branches.locator('[data-node="A"]').count()) === 1, "each approach is a branch");
    check((await branches.getByText("(shared, shown above)").count()) >= 1, "a shared reaction is a reference, not a copy");
    check((await branches.getByText(S.mergeShared).count()) >= 1, "the Merge is named as the shared sequel");
    const s = branches.locator('[data-node="A"] > details > summary');
    const d = branches.locator('[data-node="A"] > details');
    const isOpen = () => d.evaluate((x) => x.open);
    const before = await isOpen();
    await s.focus();
    await page.keyboard.press("Enter");
    const after = await isOpen();
    await page.keyboard.press("Enter");
    check(before !== after && (await isOpen()) === before, `a branch opens and collapses from the keyboard (${before} → ${after})`);
  }
  const overflow = await app.locator("body").evaluate((b) => b.scrollWidth - b.clientWidth);
  check(overflow <= 1, `no page-wide horizontal overflow at ${width} px (${overflow}px)`);
  await shot(page, `raid-canvas-${width}`);
  await canvas(app).screenshot({ path: path.join(OUT, `raid-canvas-tree-${width}.png`) });
};
await step("Raid canvas: stacked branches at 390 px", layout(390));
await step("Raid canvas: canvas at 900 px", layout(900));
await step("Raid canvas: canvas at 1280 px", layout(1280));
}
