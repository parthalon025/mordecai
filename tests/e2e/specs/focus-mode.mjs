// Focus mode (v1.6.0 #11). Focus starts only when a person opens a section, so the
// harness's DISCLOSURE_IDS (every section stored open at start) fades nothing in older steps.
export const covers = [
  "src/lib/focus-mode.ts",
  "src/components/strengths/focus-mode.tsx",
  "src/components/strengths/disclosure.tsx",
  "src/index.css",
  "src/components/app-shell.tsx",
];

export async function steps({ step, check, open, partyReady, settled, shot }) {
const look = (app, id) => app.locator(`#${id}`).getAttribute("data-focus-look");
// The filter animates in over 150 ms (computed "none" on the first frame), so poll for it.
const blurred = async (app, sel, ms = 2000) => {
  // clock-ok: poll deadline, not a date
  const t = Date.now();
  do {
    const f = await app.locator(sel).evaluate((el) => getComputedStyle(el).filter).catch(() => "none");
    if (/blur\((?!0px)/.test(f)) return true;
    await new Promise((r) => setTimeout(r, 100));
  } while (Date.now() - t < ms); // clock-ok: poll deadline
  return false;
};
const toggle = (app, id) => app.locator(`#${id}-heading`).getByRole("button");

await step("Focus mode: opening a section fades the others, Esc and Show everything restore, clicking a faded section moves focus", async () => {
  const { app, page } = await open("?variant=raw&loot=1&deep=1&cal=1", { collapsed: true });
  await partyReady(app);
  await app.locator("#this-week").waitFor({ timeout: 20000 });
  check((await look(app, "loot")) === "none" && (await look(app, "this-week")) === "none", "nothing fades on load");
  await toggle(app, "this-week").click();
  check((await look(app, "this-week")) === "focused", "the opened section has focus");
  check((await look(app, "loot")) === "faded" && (await look(app, "connect-season")) === "faded", "other sections fade");
  check(await blurred(app, "#loot > :nth-child(2)"), "faded content is blurred at desktop width");
  check((await app.locator("#loot").getAttribute("inert")) === null && (await app.locator("#loot").getAttribute("aria-hidden")) === null, "faded sections are not inert or hidden");
  check(await app.getByRole("heading", { name: "Party overview" }).evaluate((el) => !el.closest("[data-focus-look=faded]")), "page title stays sharp");
  await shot(page, "focus-mode-1440");
  // Page-wide: Esc works with keyboard focus outside every section too.
  await app.locator("body").evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
  await page.keyboard.press("Escape");
  check((await look(app, "loot")) === "none" && (await look(app, "this-week")) === "none", "Esc restores every section, from anywhere on the page");
  await toggle(app, "loot").click();
  await app.locator("#this-week").click({ position: { x: 20, y: 60 } });
  check((await look(app, "this-week")) === "focused" && (await look(app, "loot")) === "faded", "clicking a faded section moves the focus there");
  await app.locator("#this-week").getByRole("button", { name: "Show everything" }).click();
  check((await look(app, "loot")) === "none", "Show everything restores");
  // Loot is still open from above: close it, open it (focus), then close it again: the close is wired to the focus.
  await toggle(app, "loot").click();
  await toggle(app, "loot").click();
  await toggle(app, "loot").click();
  check((await look(app, "this-week")) === "none" && (await look(app, "loot")) === "none", "closing the focused section restores");
});

await step("Focus mode: phones fade without blur", async () => {
  const { app, page } = await open("?variant=raw&loot=1", { collapsed: true, viewport: { width: 390, height: 844 } });
  await partyReady(app);
  await toggle(app, "this-week").click();
  check((await look(app, "loot")) === "faded", "others fade on a phone");
  await settled(page);
  check(!(await blurred(app, "#loot > :nth-child(2)", 0)), "no blur under 640 px");
  await shot(page, "focus-mode-390");
});

await step("Focus mode: nothing fades in Presenting mode or with the setting off", async () => {
  const { app } = await open("?variant=raw&loot=1", { collapsed: true });
  await partyReady(app);
  await app.getByRole("button", { name: "Presenting" }).click();
  await toggle(app, "this-week").click();
  check((await look(app, "loot")) === "none", "nothing fades while presenting");
  await toggle(app, "this-week").click();
  await app.getByRole("button", { name: "Presenting" }).click();
  await app.getByRole("button", { name: "Show private sections" }).click();
  const fm = app.getByRole("button", { name: "Focus mode" });
  check((await fm.getAttribute("aria-pressed")) === "true", "Focus mode is on by default");
  await fm.click();
  check((await fm.getAttribute("aria-pressed")) === "false", "Focus mode turns off");
  await toggle(app, "this-week").click();
  check((await look(app, "loot")) === "none" && (await look(app, "this-week")) === "none", "setting off: no fade");
});

await step("Focus mode: page screenshots", async () => {
  // Opens one section by hand on each page (so focus mode applies) and saves shots at three widths.
  const focusFirst = async (app) => {
    const sec = app.locator("main [data-disclosure]").first();
    await sec.waitFor({ timeout: 45000 });
    const id = await sec.getAttribute("data-disclosure");
    const btn = toggle(app, id);
    if ((await btn.getAttribute("aria-expanded")) === "true") await btn.click();
    await btn.click();
    return id;
  };
  const pages = [
    ["party", "?variant=raw&loot=1&deep=1&cal=1", true],
    ["crawler", "?variant=raw&notes=1&route=" + encodeURIComponent("people/Avery%20Brooks"), false],
    ["tactics", "?variant=raw&route=tactics", false],
    ["boss-rooms", "?boss=1&route=" + encodeURIComponent("encounters?tab=boss"), false],
  ];
  // Each page opens once and is resized through the three widths: focus stays where the person put it.
  const WIDTHS = [390, 900, 1280];
  for (const [name, q, party] of pages) {
    const { app, page, ctx } = await open(q, { collapsed: true, viewport: { width: WIDTHS[0], height: 900 } });
    if (party) await partyReady(app);
    if (name === "tactics") {
      // Tactics has no collapsible sections: focus mode leaves it as it is.
      await app.getByRole("heading", { name: "Tactics" }).waitFor({ timeout: 45000 });
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        check((await app.locator("main [data-disclosure]").count()) === 0 && (await app.locator('[data-focus-look="faded"]').count()) === 0, `tactics ${width}: nothing fades`);
        await shot(page, `focus-${name}-${width}`);
      }
      await ctx.close();
      continue;
    }
    const id = await focusFirst(app);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      const sharp = await look(app, id);
      const others = await app.locator("main [data-disclosure]").count();
      check(sharp === "focused" && (others < 2 || (await app.locator('main [data-focus-look="faded"]').count()) > 0), `${name} ${width}: ${id} has focus, others fade`);
      await shot(page, `focus-${name}-${width}`);
    }
    await ctx.close();
  }
  // A Raid builder card selected for editing
  const { app, page, ctx } = await open("?boss=1&route=" + encodeURIComponent("tactics?tab=boss"), { viewport: { width: WIDTHS[0], height: 900 } });
  const lib = app.getByRole("button", { name: /Room library/ }).first();
  await lib.waitFor({ timeout: 45000 });
  if ((await lib.getAttribute("aria-expanded")) !== "true") await lib.click();
  await app.getByRole("button", { name: "Write a room" }).click();
  await app.locator("#room-type").selectOption("raid");
  await app.getByRole("heading", { name: "Raid tree" }).waitFor({ timeout: 15000 });
  const card = app.locator('section[id^="raid-card-"]').first();
  await card.locator("input,textarea,select").first().focus();
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    check((await card.getAttribute("data-focus-look")) === "focused", `raid card ${width}: the edited card has focus`);
    await card.scrollIntoViewIfNeeded();
    await shot(page, `focus-raid-card-${width}`);
  }
  await ctx.close();
});
}
