// Copy buttons, against the REAL clipboard. The app runs in a cross-origin iframe, and a host that has not delegated the
// clipboard to it (the Cowork preview, this harness's host page) makes navigator.clipboard.writeText fail, so every Copy
// button once did nothing. Rules of the tries and the wording are in tests/gen/copy-text.ts; here:
//   - the text of each Copy button reaches the clipboard, read back from the top-level page (never the app frame);
//   - when the browser refuses, the text is shown selected, "copied" is never said, and Ctrl+C on it works;
//   - a host that delegates the clipboard uses the async write, and a write refused at run time still copies in the same click.
// Where each button's own content is checked: copilot-round-trip (Copy for Copilot, Copy errors for Copilot), party-read
// (Draft next vignette), crawlers (Copy details). The copy-and-paste text itself is the point of the checks here.

export const covers = [
  "src/lib/copy-text.ts",
  "src/components/copy-button.tsx",
  "src/pages/handbook.tsx",
  "src/components/boss/setup.tsx",
  "src/lib/rulebook.ts",
];

const toastWith = (app, text) => app.locator("[data-sonner-toast]").filter({ hasText: text });
const frameOf = (page) => page.frame({ url: /\/v1\/dev\// });
const policyDelegates = (page) => frameOf(page).evaluate(() => (document.permissionsPolicy ?? document.featurePolicy).allowsFeature("clipboard-write"));
/** The hand-copy box once it has taken focus (the effect that does it runs just after the box appears), with what it shows. */
async function boxState(page, box) {
  await frameOf(page).waitForFunction(() => { const el = document.activeElement; return el instanceof HTMLTextAreaElement && el.selectionStart === 0 && el.selectionEnd > 0; }, null, { timeout: 5000 }).catch(() => {});
  return box.evaluate((el) => ({ focused: el === document.activeElement, selected: el.selectionStart === 0 && el.selectionEnd === el.value.length && el.value.length > 0, readOnly: el.readOnly, value: el.value }));
}
/** Builds the voting form's steps open on the Boss Rooms setup, where the two Copy buttons for the form live. */
async function openSetup(open) {
  const r = await open("?route=" + encodeURIComponent("tactics?tab=boss"));
  await r.app.getByText("Set up voting (once)").waitFor({ timeout: 45000 });
  await r.app.getByText("Build the form step by step").click();
  return r;
}
const openHandbook = async (open, query = "") => {
  const r = await open(`?${query}route=handbook`);
  await r.app.getByRole("heading", { name: "Rulebook for Gestalt" }).waitFor({ timeout: 45000 });
  return r;
};

export async function steps({ step, check, open, withClipboard, errorsIn, shot }) {
const BLOCKED = "Copy buttons: a frame without the clipboard still copies the exact text (rulebook, form description, 34 options)";
await step(BLOCKED, async () => {
  const { app, page } = await openHandbook(open);
  const frame = frameOf(page);
  check((await policyDelegates(page)) === false, "premise: the host page does not delegate the clipboard to the app frame (like the Cowork preview)");
  await frame.evaluate(() => {
    window.__writeText = 0;
    const c = navigator.clipboard;
    const real = c.writeText.bind(c);
    c.writeText = (t) => { window.__writeText++; return real(t); };
  });

  // Copy rulebook: the whole rulebook, byte for byte what the page shows.
  const shown = await frame.evaluate(() => document.querySelector('textarea[aria-label="Rulebook for Gestalt"]').value);
  const rulebook = await withClipboard(page, async ({ sentinel, text }) => {
    await app.getByRole("button", { name: "Copy rulebook" }).click();
    await toastWith(app, "The rulebook copied.").waitFor({ timeout: 10000 });
    const got = await text();
    check(got !== sentinel, "Copy rulebook replaced what was on the clipboard");
    return got;
  });
  check(rulebook === shown && /^<!-- mordecai-rulebook \d+\.\d+\.\d+\+[0-9a-f]{8} -->/.test(rulebook) && rulebook.length > 5000, `Copy rulebook: the clipboard holds the whole rulebook (${rulebook.length} chars)`);
  check(await toastWith(app, "Gestalt's instructions in Copilot Studio").count() > 0, "the toast says what to do next");
  check((await app.getByLabel(/Copying is blocked here/).count()) === 0, "no hand-copy box when the copy worked");
  check((await frame.evaluate(() => window.__writeText)) === 0, "the blocked frame never calls the async write (it would log a permissions-policy violation)");

  // Boss Rooms setup: the form description and the 34 options.
  const setup = await openSetup(open);
  const intro = await setup.app.locator("blockquote").first().innerText();
  const description = await withClipboard(setup.page, async ({ text }) => {
    await setup.app.getByRole("button", { name: "Copy description" }).click();
    await toastWith(setup.app, "The description copied.").waitFor({ timeout: 10000 });
    return text();
  });
  check(description === intro.trim() && description.length > 40, "Copy description: the clipboard holds the form description shown above the button");
  const options = await withClipboard(setup.page, async ({ text }) => {
    await setup.app.getByRole("button", { name: "Copy the 34 options" }).click();
    await toastWith(setup.app, "The 34 options copied.").waitFor({ timeout: 10000 });
    return text();
  });
  const lines = options.split("\n");
  check(lines.length === 34 && new Set(lines).size === 34 && lines.every((l) => /^[A-Za-z-]+ \([A-Za-z ]+\)$/.test(l)), `Copy the 34 options: 34 distinct "Theme (Domain)" lines, one per line (${lines.length})`);
  check(lines.join("\n") === [...lines].sort((a, b) => a.localeCompare(b)).join("\n"), "the options are in A to Z order, ready to paste into Forms");
  check(!errorsIn(BLOCKED).some((e) => /Permissions policy violation/.test(e)), "no permissions-policy violation logged");
  check(!errorsIn(BLOCKED).some((e) => /pageerror|clipboard/i.test(e)), `no page errors or clipboard errors (${errorsIn(BLOCKED).join(" | ").slice(0, 200)})`);
});

const MANUAL = "Copy buttons: when the browser refuses, the text is shown selected to copy by hand and nothing says copied";
await step(MANUAL, async () => {
  // The harness already withholds the async write; here the browser also refuses the copy command, the worst case.
  const { app, page } = await openHandbook(open);
  const frame = frameOf(page);
  await frame.evaluate(() => { document.execCommand = () => false; });
  const shown = await frame.evaluate(() => document.querySelector('textarea[aria-label="Rulebook for Gestalt"]').value);
  await withClipboard(page, async ({ sentinel, text }) => {
    await app.getByRole("button", { name: "Copy rulebook" }).click();
    const box = app.getByLabel(/Copying is blocked here\. Select the text below and press Ctrl\+C/);
    await box.waitFor({ timeout: 10000 });
    const b = await boxState(page, box);
    check(b.focused && b.selected && b.readOnly, `the box takes focus with all its text selected, read-only (focused ${b.focused}, selected ${b.selected})`);
    check(b.value === shown, "the box holds the whole rulebook");
    check((await app.locator("[data-sonner-toast]").allInnerTexts()).every((t) => !/copied/i.test(t)), "no toast says copied");
    check((await text()) === sentinel, "the clipboard is untouched, so nothing may claim it was copied");
    // The box is real: Ctrl+C on it (what the label asks for) puts the rulebook on the clipboard.
    await page.keyboard.press("ControlOrMeta+C");
    await page.waitForFunction(async (s) => (await navigator.clipboard.readText()) !== s, sentinel, { timeout: 10000 });
    const typed = await text();
    check(typed === shown, `Ctrl+C on the selected text copies the whole rulebook (${typed.length} of ${shown.length} chars: ${JSON.stringify(typed.slice(0, 60))})`);
  });
  // Pressing the button again selects the text again.
  await app.getByLabel(/Copying is blocked here/).evaluate((el) => { el.setSelectionRange(0, 0); el.blur(); });
  await app.getByRole("button", { name: "Copy rulebook" }).click();
  check((await boxState(page, app.getByLabel(/Copying is blocked here/))).selected, "a second press selects the text again");
  // The box takes its own line after the row; it does not push Save to OneDrive away from its sibling.
  const at = async (loc) => loc.boundingBox();
  const [save, copy, hand] = [await at(app.getByRole("button", { name: "Save to OneDrive" })), await at(app.getByRole("button", { name: "Copy rulebook" })), await at(app.getByLabel(/Copying is blocked here/))];
  check(Math.abs(save.y - copy.y) < 4 && hand.y >= copy.y + copy.height, `Save to OneDrive stays beside Copy rulebook, and the box sits on its own line below them (buttons at y ${Math.round(save.y)} and ${Math.round(copy.y)}, box at y ${Math.round(hand.y)})`);

  // Boss Rooms setup, by keyboard: the 34 options used to be a dead end (not printed anywhere to copy by hand).
  const setup = await openSetup(open);
  await frameOf(setup.page).evaluate(() => { document.execCommand = () => false; });
  const btn = setup.app.getByRole("button", { name: "Copy the 34 options" });
  await btn.focus();
  await setup.page.keyboard.press("Enter");
  const box = setup.app.getByLabel(/Copying is blocked here/);
  await box.waitFor({ timeout: 10000 });
  const b = await boxState(setup.page, box);
  check(b.focused && b.selected && b.value.split("\n").length === 34, "Enter on Copy the 34 options: the box shows all 34 options, selected and focused");
  check((await toastWith(setup.app, "copied").count()) === 0, "no toast says the options were copied");
  await shot(setup.page, "copy-buttons-manual-1440");
  check(!errorsIn(MANUAL).some((e) => /pageerror|clipboard|permissions policy/i.test(e)), `no page errors, clipboard errors or permissions-policy violations (${errorsIn(MANUAL).join(" | ").slice(0, 200)})`);

  // At phone width the box fits the screen.
  await setup.page.setViewportSize({ width: 390, height: 900 });
  check(await frameOf(setup.page).evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "no sideways scroll at 390 px with the box open");
  await shot(setup.page, "copy-buttons-manual-390");
});

await step("Copy buttons: a host that delegates the clipboard uses the async write, and a refused write still copies in the same click", async () => {
  const { app, page } = await openHandbook(open, "clipAllow=1&");
  const frame = frameOf(page);
  check((await policyDelegates(page)) === true, "premise: the host page delegates clipboard-write to the app frame");
  const shown = await frame.evaluate(() => document.querySelector('textarea[aria-label="Rulebook for Gestalt"]').value);
  await frame.evaluate(() => {
    window.__spy = { writeText: 0, exec: 0 };
    const c = navigator.clipboard;
    const real = c.writeText.bind(c);
    c.writeText = (t) => { window.__spy.writeText++; return real(t); };
    const exec = document.execCommand.bind(document);
    document.execCommand = (...a) => { window.__spy.exec++; return exec(...a); };
  });
  const got = await withClipboard(page, async ({ text }) => {
    await app.getByRole("button", { name: "Copy rulebook" }).click();
    await toastWith(app, "The rulebook copied.").waitFor({ timeout: 10000 });
    return text();
  });
  const spy = await frame.evaluate(() => window.__spy);
  check(got === shown, `delegated frame: the clipboard holds the whole rulebook (${got.length} of ${shown.length} chars: ${JSON.stringify(got.slice(0, 60))})`);
  check(spy.writeText === 1 && spy.exec === 0, `delegated frame: one async write, the copy command untouched (${JSON.stringify(spy)})`);

  // Delegated on paper, refused when it counts (a denied permission, as in headless browsers).
  await frame.evaluate(() => {
    window.__spy = { writeText: 0, exec: 0 };
    navigator.clipboard.writeText = () => { window.__spy.writeText++; return Promise.reject(new DOMException("Write permission denied.", "NotAllowedError")); };
  });
  const again = await withClipboard(page, async ({ sentinel, text }) => {
    await app.getByRole("button", { name: "Copy rulebook" }).click();
    await page.waitForFunction(async (s) => (await navigator.clipboard.readText()) !== s, sentinel, { timeout: 10000 });
    return text();
  });
  const spy2 = await frame.evaluate(() => window.__spy);
  check(again === shown && spy2.writeText === 1 && spy2.exec === 1, `a refused async write falls back to the copy command in the same click (${JSON.stringify(spy2)})`);
  check((await app.getByLabel(/Copying is blocked here/).count()) === 0, "…and no hand-copy box shows, since the copy worked");
});
}
