// Every top-bar page opens, under both company files, each on its default Skin: Microsoft's with Dungeon, and
// the test company's with Plain. In each, no page shows another Skin's own word (its game words, labels,
// fiction or product name: the book's names are the Dungeon Skin's, so Plain shows none of them), and under
// the test company no page shows a Microsoft name or count. The words come from the Skin registry and
// Microsoft's company file through tests/wording/game-words.mjs, as the wording check and the logic suites read
// them; this proves that what the wording check can't see (words put together while the app runs) reaches no
// screen. `--changed` always runs this.
import fs from "node:fs";
import path from "node:path";
import { microsoftNameFinder, skinWordFinder } from "../../wording/game-words.mjs";
import { loadSkins } from "../../wording/skin-registry.mjs";

export const covers = ["src/components/app-shell.tsx", "src/routes.tsx", "src/pages/**", "src/lib/skin.ts", "src/lib/skins/**"];

/** The first match in `t` with the text around it, for a failure message ("" when there is none). */
const around = (t, word) => {
  if (!word) return "";
  const i = t.indexOf(word);
  return `"${word}" in …${t.slice(Math.max(0, i - 60), i + word.length + 40).replace(/\s+/g, " ")}…`;
};

// The words each Skin gives the navigation (src/lib/skins/dungeon/index.ts and plain-words.ts; Tactics is no glossary term).
const DUNGEON_NAV = ["Party", "Guilds", "Crawlers", "Alliances", "Tactics", "Encounters"];
const PLAIN_NAV = ["Org", "Groups", "People", "Partnerships", "Tactics", "Group exercises"];

export async function steps({ step, check, open, partyReady, navLabels, settled, APP }) {
const read = (rel) => fs.readFileSync(path.join(APP, rel), "utf8");
const skins = skinWordFinder(await loadSkins());
const microsoft = microsoftNameFinder(read("docs/specs/companies/microsoft.company.json"));
/** A finder for the words no page shows in the Skin a company file starts a new Manager on (its default Skin). */
const leakedOn = (file) => skins.shownIn(JSON.parse(read(file)).defaultSkin);
const inMicrosoft = leakedOn("docs/specs/companies/microsoft.company.json");
const inTestCompany = leakedOn("tests/fixtures/company/test-company.company.json");

/** Opens every top-bar page in turn, named in the Skin's words; `look(label, text)` checks each page's visible text. */
const everyPage = async (query, names, look) => {
  const { ctx, app, page } = await open(query);
  await partyReady(app);
  const labels = await navLabels(app);
  check(labels.join(", ") === names.join(", "), `the top bar names the pages in the Skin's words (${labels.join(", ")})`);
  const nav = app.getByRole("navigation", { name: "Main" });
  for (const label of labels) {
    await nav.getByRole("link", { name: label, exact: true }).click();
    const h1 = app.getByRole("heading", { level: 1 }).first();
    const ok = await h1.waitFor({ timeout: 15000 }).then(() => true, () => false);
    const text = ok ? await h1.innerText() : "";
    check(ok && !/not found|went wrong/i.test(text), `${label} opens (h1: ${text || "none"})`);
    if (ok && look) {
      await settled(page);
      look(label, await app.locator("body").innerText());
    }
  }
  await ctx.close();
};

await step("Smoke: every top-bar page opens, and under Dungeon no page shows another Skin's word", async () => {
  await everyPage("?variant=raw", DUNGEON_NAV, (label, text) => {
    const leaked = inMicrosoft(text);
    check(!leaked, `${label} shows no other Skin's word (${around(text, leaked) || "none"})`);
    check(/Mordecai/i.test(text), `${label} names the product Mordecai`);
  });
});

await step("Smoke: under the test company and Plain, no page shows another Skin's word, a book name or a Microsoft name", async () => {
  await everyPage("?variant=raw&company=test-company", PLAIN_NAV, (label, text) => {
    const leaked = inTestCompany(text);
    check(!leaked, `${label} shows no other Skin's word or book name (${around(text, leaked) || "none"})`);
    check(/Leader's Playbook/i.test(text), `${label} names the product Leader's Playbook`);
    const name = microsoft.model(text) || microsoft.parts(text);
    check(!name, `${label} shows no Microsoft name or count (${around(text, name) || "none"})`);
  });
});
}
