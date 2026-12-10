// Storage seam for the company file: the Manager's OneDrive folder on the in-memory drive, the company's
// SharePoint location on the in-memory SharePoint library. Expected models come from the company files
// themselves (their Principle labels), and every sentence a Manager reads is written here as a literal.
import { createMemoryDrive, createMemorySharePoint, setDriveAdapter, setSharePointAdapter } from "@/lib/drive";
import { COMPANY_MODEL, circlesOfImpact } from "@/lib/company-model";
import { PRINCIPLES, careSteps, lenses, principleShares } from "@/lib/leadership";
import { PRACTICES, PRINCIPLE_DOT } from "@/lib/practices";
import { PRINCIPLE_IDS, fetchClaims, fetchLootRaw, setClaim, LOOT_PATH } from "@/lib/loot";
import { readLoot } from "@/lib/loot-reader";
import { seasonDays } from "@/lib/campaign-log";
import { THEME_DOMAIN } from "@/lib/roster";
import { chooseSkin, loadCompany, openCompanyFile, recordCompanyLocation, saveCompanyFile, LAST_GOOD_PATH, MICROSOFT_LOCATION } from "@/lib/company-store";
import { ROSTER_PATH } from "@/lib/roster";
import { addRecognition, fetchNotes, notesFor, NOTES_PATH } from "@/lib/manager-notes";
import MICROSOFT_FILE from "../../docs/specs/companies/microsoft.company.json";
import TEST_COMPANY_FILE from "../fixtures/company/test-company.company.json";
import { activeSkin, runOnSkin, word } from "@/lib/skin";
import { PATHS, campaignName, isCampaignQuest, pathName } from "@/lib/paths";
import { SKINS, START_SKIN, PLAIN } from "@/lib/skins";
import { HARBOR_PRIMARY, harborSkin } from "../fixtures/company/harbor-skin.mjs";
import { dismissSkinNotice, dismissedSkinNotices, skinNotice, skinNoticeText } from "@/lib/skin-notice";
import { done, ok } from "./lib/shapes";

const SETTINGS = "/Team Strengths Tracker/team-settings.json";
const SITE = "https://contoso.sharepoint.com/sites/leadership";
const PATH = "/Shared Documents/Mordecai/company.json";
const LOCATION = { site: SITE, path: PATH };
const text = (f: unknown) => JSON.stringify(f, null, 2);
const labels = (f: { model: { principles: { label: string }[] } }) => f.model.principles.map((p) => p.label).join(" | ");
const TEST_COMPANY = labels(TEST_COMPANY_FILE);

/** A Manager whose settings record the company file's location, and the company's SharePoint library. */
function manager(sharePoint: Record<string, string>, folder: Record<string, string | object> = {}) {
  const drive = createMemoryDrive({ [SETTINGS]: { introCompleted: "2026-10-01", company: LOCATION }, ...folder });
  const sp = createMemorySharePoint(sharePoint);
  setDriveAdapter(drive);
  setSharePointAdapter(sp);
  return { drive, sp };
}

/* ---------- The company file comes from SharePoint, and a last good copy is kept ---------- */
{
  const { drive } = manager({ [`${SITE}|${PATH}`]: text(TEST_COMPANY_FILE) });
  const r = await loadCompany();
  ok(r.status === "ready", `a readable company file is ready (got ${r.status})`);
  ok(r.status === "ready" && labels({ model: { principles: r.model.principles } }) === TEST_COMPANY, "the model is the company file's");
  ok(COMPANY_MODEL.principles.map((p) => p.label).join(" | ") === TEST_COMPANY, "the app now runs on that model");
  ok(drive.files.get(LAST_GOOD_PATH) === text(TEST_COMPANY_FILE), "a last good copy is kept in the Manager's own folder");
  // Names other modules took from the model when they first loaded (Microsoft's file) follow the loaded one.
  ok(PRINCIPLES.map((p) => p.label).join(" | ") === TEST_COMPANY, `the Principles every screen lists are the loaded model's (got ${PRINCIPLES.map((p) => p.label).join(" | ")})`);
  ok(PRACTICES.length === 10 && PRACTICES[0]?.label === "Paint the picture", `so are the Proficiencies (got ${PRACTICES.length}, ${PRACTICES[0]?.label})`);
  ok(Object.keys(PRINCIPLE_DOT).join() === "direction,people,results,candor,customers", `each Principle has its colour (got ${Object.keys(PRINCIPLE_DOT).join()})`);
  ok(PRINCIPLE_IDS.join() === "direction,people,results,candor,customers", `Loot boxes check against its Principle ids (got ${PRINCIPLE_IDS.join()})`);
  const kai = { name: "Kai Osei", consentDate: "", dominantDomains: [], themes: ["Command", "Self-Assurance"].map((theme, i) => ({ rank: i + 1, theme, domain: THEME_DOMAIN[theme]! })) };
  ok(principleShares([kai]).lightest === "direction", "a Party's leadership reads the loaded model");
  ok(careSteps().includes("Point them to your employee assistance program for free, confidential support. Listen and help; don't diagnose."), "care steps point to the loaded file's Support referral");
  ok(seasonDays() === 28 && circlesOfImpact().length === 0, "the Performance season is four weeks, with no circles of impact");
  ok(lenses()[0]?.label === "Customers first", "decision checks use the loaded file's culture lenses");
}

/* ---------- SharePoint hands the file back as bytes (the data SDK does for application/octet-stream) ---------- */
{
  const { sp, drive } = manager({});
  const bytes = new TextEncoder().encode(text(TEST_COMPANY_FILE));
  setSharePointAdapter({ ...sp, readByPath: async () => ({ success: true, data: bytes }) });
  const r = await loadCompany();
  ok(r.status === "ready" && r.from === "SharePoint" && labels({ model: { principles: r.model.principles } }) === TEST_COMPANY, `a company file read as bytes loads (got ${r.status})`);
  ok(drive.files.get(LAST_GOOD_PATH) === text(TEST_COMPANY_FILE), "and its last good copy is the file's text");
}

/* ---------- SharePoint can't be reached: the last good copy ---------- */
{
  const { sp } = manager({}, { [LAST_GOOD_PATH]: text(TEST_COMPANY_FILE) });
  sp.down = true;
  const r = await loadCompany();
  ok(r.status === "ready" && labels({ model: { principles: r.model.principles } }) === TEST_COMPANY, "SharePoint down: the app starts on the last good copy");
  ok(r.status === "ready" && r.from === "last good copy", "and says where the model came from");
}

/* ---------- A file with problems never replaces the last good copy ---------- */
{
  const broken = { ...TEST_COMPANY_FILE, format: "acme.company/1" };
  const { drive } = manager({ [`${SITE}|${PATH}`]: text(broken) }, { [LAST_GOOD_PATH]: text(MICROSOFT_FILE) });
  const r = await loadCompany();
  ok(r.status === "ready" && labels({ model: { principles: r.model.principles } }) === labels(MICROSOFT_FILE), "a file with problems: the app keeps running on the last good copy");
  ok(drive.files.get(LAST_GOOD_PATH) === text(MICROSOFT_FILE), "the last good copy is untouched");
  ok(r.status === "ready" && r.problems.join(" / ") === 'The company file\'s "format" is "acme.company/1". It should be "<product>.company/1".', `the file's problems are listed in plain words (got ${r.status === "ready" ? r.problems.join(" / ") : r.status})`);
  // Fixed on SharePoint: the next load takes it and keeps it as the new last good copy.
  setSharePointAdapter(createMemorySharePoint({ [`${SITE}|${PATH}`]: text(TEST_COMPANY_FILE) }));
  const fixed = await loadCompany();
  ok(fixed.status === "ready" && fixed.from === "SharePoint" && fixed.problems.length === 0, "once fixed, the file loads with no problems");
  ok(drive.files.get(LAST_GOOD_PATH) === text(TEST_COMPANY_FILE), "and becomes the last good copy");
}

/* ---------- Never loaded: the setup screen says what's missing ---------- */
{
  // A new Manager: no settings, no Party yet, no location.
  setDriveAdapter(createMemoryDrive());
  setSharePointAdapter(createMemorySharePoint());
  const r = await loadCompany();
  ok(r.status === "setup" && r.location === null, "a new Manager with no location gets the setup screen");
  ok(r.status === "setup" && r.missing === "Leader's Playbook doesn't know where your company file is yet. Ask your Company admin for its SharePoint site and file path.", `it names what's missing (got ${r.status === "setup" ? r.missing : r.status})`);

  const down = manager({});
  down.sp.down = true;
  const d = await loadCompany();
  ok(d.status === "setup" && d.location?.site === SITE && d.missing === "Leader's Playbook couldn't reach SharePoint to read your company file, and has no earlier copy to start from. Try again in a moment.", `SharePoint down and no copy (got ${d.status === "setup" ? d.missing : d.status})`);

  manager({});
  const gone = await loadCompany();
  ok(gone.status === "setup" && gone.missing === `There's no company file at ${PATH} on ${SITE}. Check the site and path with your Company admin.`, `no file at the location (got ${gone.status === "setup" ? gone.missing : gone.status})`);

  const { drive } = manager({ [`${SITE}|${PATH}`]: "{ not json" });
  const bad = await loadCompany();
  ok(bad.status === "setup" && bad.missing === "Your company file has problems, so Leader's Playbook can't start from it yet. Send these to your Company admin:", `a file with problems and no copy (got ${bad.status === "setup" ? bad.missing : bad.status})`);
  ok(bad.status === "setup" && bad.problems.join(" / ") === "The company file isn't valid JSON.", "with each problem in plain words");
  ok(!drive.files.has(LAST_GOOD_PATH), "nothing is kept as a last good copy");
}

/* ---------- Existing Microsoft Managers: pointed to Microsoft's file on first run ---------- */
{
  const MS = `${MICROSOFT_LOCATION.site}|${MICROSOFT_LOCATION.path}`;
  // A Manager from before company files: a Party and settings, no location.
  const drive = createMemoryDrive({ [SETTINGS]: { introCompleted: "2026-10-01", seenVersion: "1.6.0" }, [ROSTER_PATH]: { people: [], pairingHistory: [] } });
  setDriveAdapter(drive);
  setSharePointAdapter(createMemorySharePoint({ [MS]: text(MICROSOFT_FILE) }));
  const r = await loadCompany();
  ok(r.status === "ready" && labels({ model: { principles: r.model.principles } }) === labels(MICROSOFT_FILE), "an existing Manager runs on Microsoft's company file");
  ok(r.status === "ready" && r.file.defaultSkin === "dungeon", "with Dungeon as the default Skin, so nothing changes");
  const settings = JSON.parse(drive.files.get(SETTINGS)!);
  ok(settings.company?.site === MICROSOFT_LOCATION.site && settings.company?.path === MICROSOFT_LOCATION.path, "Microsoft's location is recorded once in their settings");
  ok(settings.introCompleted === "2026-10-01" && settings.seenVersion === "1.6.0", "and the rest of their settings are kept");

  // Only a roster, no settings file yet (walkthrough never finished): still an existing Manager.
  setDriveAdapter(createMemoryDrive({ [ROSTER_PATH]: { people: [], pairingHistory: [] } }));
  ok((await loadCompany()).status === "ready", "a Party without settings counts as an existing Manager");
}

/* ---------- The setup screen records a location once ---------- */
{
  const drive = createMemoryDrive();
  setDriveAdapter(drive);
  setSharePointAdapter(createMemorySharePoint({ [`${SITE}|${PATH}`]: text(TEST_COMPANY_FILE) }));
  ok((await recordCompanyLocation("contoso.sharepoint.com", PATH)) === "Paste the site's link, like https://contoso.sharepoint.com/sites/your-site.", "a site that isn't a SharePoint link is refused in plain words");
  ok((await recordCompanyLocation(SITE, "company")) === "Give the file's path within the site, like /Shared Documents/company.json.", "a path that isn't a .json file's is refused");
  ok(!drive.files.has(SETTINGS), "nothing is saved for a refused location");
  ok((await recordCompanyLocation(`${SITE}/Shared%20Documents/Forms/AllItems.aspx`, ` ${PATH} `)) === "", "a site link with a page on the end is fine");
  const settings = JSON.parse(drive.files.get(SETTINGS)!);
  ok(settings.company?.site === SITE && settings.company?.path === PATH, "the site address and path are recorded");
  const r = await loadCompany();
  ok(r.status === "ready" && labels({ model: { principles: r.model.principles } }) === TEST_COMPANY, "and the next load reads the company file from there");
}

/* ---------- A model change keeps saved ids ---------- */
{
  // Recognition saved under Microsoft's circles; then the company's file becomes one with no circles.
  const notes = { version: 1, people: { "avery brooks": { notes: [], recognitions: [{ id: "r1", date: "2026-09-01", how: "Unblocked the renewal", circle: "assist" }] } } };
  const { drive } = manager({ [`${SITE}|${PATH}`]: text(TEST_COMPANY_FILE) }, { [NOTES_PATH]: notes });
  await loadCompany();
  ok(!COMPANY_MODEL.circlesOfImpact, "the app now runs on a model with no Circles of impact");
  ok(notesFor(await fetchNotes(), "Avery Brooks").recognitions[0]?.circle === "assist", "a saved circle id the model doesn't know is kept on read");
  await addRecognition("Avery Brooks", { id: "r2", date: "2026-10-01", how: "Ran the retro" });
  const saved = JSON.parse(drive.files.get(NOTES_PATH)!).people["avery brooks"].recognitions;
  ok(saved.find((r: { id: string }) => r.id === "r1")?.circle === "assist", "and kept when the file is written again");
  // Back on Microsoft's file: the recognition is sorted by its circle again.
  setSharePointAdapter(createMemorySharePoint({ [`${SITE}|${PATH}`]: text(MICROSOFT_FILE) }));
  await loadCompany();
  ok(notesFor(await fetchNotes(), "Avery Brooks").recognitions.find((r) => r.id === "r1")?.circle === "assist", "back on a model with that circle, it counts again");
}

/* ---------- A model change keeps saved Principle ids ---------- */
{
  // Gestalt's Loot box names Microsoft's "clarity" and the Manager claimed it; then the company's file becomes the test company's.
  const avery = { name: "Avery Brooks", consentDate: "", dominantDomains: [], themes: [{ rank: 1, theme: "Focus", domain: THEME_DOMAIN.Focus! }] };
  const loot = { boxes: [{ id: "g-1", about: ["Avery Brooks"], kind: "insight", text: "Avery sets the direction.", principle: "clarity" }] };
  const { drive } = manager({ [`${SITE}|${PATH}`]: text(MICROSOFT_FILE) }, { [LOOT_PATH]: loot });
  await loadCompany();
  await setClaim("g-1", { status: "claimed", on: "2026-10-01" });
  const lootBefore = drive.files.get(LOOT_PATH);
  setSharePointAdapter(createMemorySharePoint({ [`${SITE}|${PATH}`]: text(TEST_COMPANY_FILE) }));
  await loadCompany();
  ok(readLoot(await fetchLootRaw(), [avery], "2026-10-01").boxes.length === 0, "under a model without that Principle, the box is held back");
  ok(drive.files.get(LOOT_PATH) === lootBefore && (await fetchClaims())["g-1"]?.status === "claimed", "and the Loot box with its Principle id, and its claim, are kept");
  // Back on Microsoft's file: the box shows again under its Principle.
  setSharePointAdapter(createMemorySharePoint({ [`${SITE}|${PATH}`]: text(MICROSOFT_FILE) }));
  await loadCompany();
  ok(readLoot(await fetchLootRaw(), [avery], "2026-10-01").boxes[0]?.principle === "clarity", "back on a model with that Principle, the box names it again");
}

/* ---------- The Company admin opens the company file from its SharePoint location ---------- */
{
  const sp = createMemorySharePoint({ [`${SITE}|${PATH}`]: text(TEST_COMPANY_FILE) });
  setSharePointAdapter(sp);
  const opened = await openCompanyFile(LOCATION);
  ok(opened.status === "opened" && labels(opened.draft) === TEST_COMPANY && opened.problems.length === 0, "the file opens for editing, with no problems");

  // A file with a problem still opens, so the Company admin can fix it; the problem is the one every app reads on load.
  const broken = structuredClone(TEST_COMPANY_FILE);
  broken.model.principles[0].proficiencies![0].themes = ["Charisma"];
  sp.files.set(`${SITE}|${PATH}`, text(broken));
  const withProblem = await openCompanyFile(LOCATION);
  ok(
    withProblem.status === "opened" && withProblem.problems.join(" / ") === `"Charisma" under the Proficiency "Paint the picture" isn't one of the 34 CliftonStrengths Themes.`,
    `a file with problems opens with them listed (got ${withProblem.status === "opened" ? withProblem.problems.join(" / ") : withProblem.status})`,
  );

  sp.files.set(`${SITE}|${PATH}`, "{ not json");
  const notJson = await openCompanyFile(LOCATION);
  ok(notJson.status === "unavailable" && notJson.problem === "The company file isn't valid JSON.", "a file that isn't JSON can't be edited here");

  sp.files.clear();
  const gone = await openCompanyFile(LOCATION);
  ok(gone.status === "unavailable" && gone.problem === `There's no company file at ${PATH} on ${SITE}. Check the site and path.`, `no file at the location (got ${gone.status === "unavailable" ? gone.problem : gone.status})`);

  sp.down = true;
  const down = await openCompanyFile(LOCATION);
  ok(down.status === "unavailable" && down.problem === "Mordecai couldn't reach SharePoint to open the company file. Try again in a moment.", "SharePoint can't be reached");
}

/* ---------- The Company admin saves the company file to its SharePoint location ---------- */
{
  const sp = createMemorySharePoint({ [`${SITE}|${PATH}`]: text(MICROSOFT_FILE) });
  setSharePointAdapter(sp);
  setDriveAdapter(createMemoryDrive());
  // An edit with a problem: the first Principle's name cleared.
  const draft = structuredClone(MICROSOFT_FILE);
  draft.model.principles[0].label = "";
  const refused = await saveCompanyFile(LOCATION, draft);
  ok(!refused.saved && refused.problems.join(" / ") === 'Principle 1 is missing "label".', `a file with problems is refused, each problem in plain words (got ${refused.saved ? "saved" : refused.problems.join(" / ")})`);
  ok(sp.files.get(`${SITE}|${PATH}`) === text(MICROSOFT_FILE), "and nothing is saved");

  draft.model.principles[0].label = "Make it clear";
  const saved = await saveCompanyFile(LOCATION, draft);
  ok(saved.saved, `a file with no problems is saved (got ${saved.saved ? "saved" : saved.problems.join(" / ")})`);
  ok(JSON.parse(sp.files.get(`${SITE}|${PATH}`)!).model.principles[0].label === "Make it clear", "to the company's SharePoint location");

  sp.down = true;
  const offline = await saveCompanyFile(LOCATION, { ...draft, defaultSkin: "plain" });
  ok(!offline.saved && offline.problems.join(" / ") === "Mordecai couldn't save the company file to SharePoint. Check that you can edit the file there, then try again.", "a save SharePoint refuses says so in plain words");
  sp.down = false;

  // A Manager's app picks the change up on its next start: no redeploy.
  manager({ [`${SITE}|${PATH}`]: sp.files.get(`${SITE}|${PATH}`)! });
  const r = await loadCompany();
  ok(r.status === "ready" && labels({ model: { principles: r.model.principles } }) === "Make it clear | Generate energy | Deliver success", "a Manager's app runs on the saved file");
}

/* ---------- The Manager's Skin: chosen once, kept in their settings file ---------- */
{
  // A Microsoft Manager who never chose starts on Microsoft's default Skin, Dungeon.
  const { drive } = manager({ [`${SITE}|${PATH}`]: text(MICROSOFT_FILE) });
  const r = await loadCompany();
  ok(r.status === "ready" && r.skin.name === "Dungeon" && activeSkin().name === "Dungeon", `no choice yet: the company's default Skin (got ${r.status === "ready" ? r.skin.name : r.status})`);
  ok(r.status === "ready" && r.skins.map((s) => s.name).join(", ") === "Dungeon, Plain", `the Skins on offer are Microsoft's allowed ones (got ${r.status === "ready" ? r.skins.map((s) => s.name).join(", ") : r.status})`);
  if (r.status !== "ready") throw new Error("not ready");

  // Switching to Plain writes the choice into the settings file, and the app runs on Plain at once.
  ok((await chooseSkin(r.file, "plain"))?.name === "Plain", "the Manager picks Plain");
  const settings = JSON.parse(drive.files.get(SETTINGS)!);
  ok(settings.skin === "plain", `the choice is in the settings file (got ${settings.skin})`);
  ok(settings.introCompleted === "2026-10-01" && settings.company?.site === SITE, "and the rest of the settings are kept");
  ok(activeSkin().name === "Plain" && word("party") === "Org", `every word is now Plain's (got ${word("party")})`);

  // The next start (a reload, or another device reading the same folder: the app starts on the registry's start Skin) keeps it.
  runOnSkin(START_SKIN);
  const again = await loadCompany();
  ok(again.status === "ready" && again.skin.name === "Plain" && activeSkin().name === "Plain", "a reload starts on the Manager's choice");

  // And back.
  ok((await chooseSkin(r.file, "dungeon"))?.name === "Dungeon", "the Manager picks Dungeon again");
  ok(JSON.parse(drive.files.get(SETTINGS)!).skin === "dungeon" && word("party") === "Party", "the choice round-trips through the settings file");

  // A Skin the company file doesn't offer can't be picked; nothing is written.
  ok((await chooseSkin(r.file, "castle")) === null, "a Skin that isn't on offer is refused");
  ok(JSON.parse(drive.files.get(SETTINGS)!).skin === "dungeon" && activeSkin().name === "Dungeon", "and nothing changes");

  // The test company allows only Plain, its default.
  manager({ [`${SITE}|${PATH}`]: text(TEST_COMPANY_FILE) });
  const t = await loadCompany();
  ok(t.status === "ready" && t.skins.map((s) => s.name).join(", ") === "Plain" && activeSkin().name === "Plain", "a company that allows only Plain starts its Managers on Plain");
  runOnSkin(START_SKIN);
}

/* ---------- The company file decides which Skins are on offer, and the default ---------- */
{
  const allowing = (allowedSkins: string[], defaultSkin: string) => text({ ...structuredClone(MICROSOFT_FILE), allowedSkins, defaultSkin });
  const names = (r: Awaited<ReturnType<typeof loadCompany>>) => (r.status === "ready" ? r.skins.map((s) => s.name).join(", ") : r.status);

  // Plain is always allowed, even when the file doesn't list it.
  manager({ [`${SITE}|${PATH}`]: allowing(["dungeon"], "dungeon") });
  const dungeonOnly = await loadCompany();
  ok(names(dungeonOnly) === "Dungeon, Plain", `a file that lists only Dungeon offers Dungeon and Plain (got ${names(dungeonOnly)})`);
  ok(dungeonOnly.status === "ready" && dungeonOnly.skin.name === "Dungeon", "and a new Manager starts on its default, Dungeon");
  ok(dungeonOnly.status === "ready" && (await chooseSkin(dungeonOnly.file, "plain"))?.name === "Plain", "Plain can be picked though the file doesn't list it");

  // A Skin id the app has no Skin for is never offered.
  manager({ [`${SITE}|${PATH}`]: allowing(["castle", "dungeon"], "dungeon") });
  const unknown = await loadCompany();
  ok(names(unknown) === "Dungeon, Plain", `a Skin the app doesn't have isn't offered (got ${names(unknown)})`);
  ok(unknown.status === "ready" && (await chooseSkin(unknown.file, "castle")) === null, "nor can it be picked");

  // A default Skin the app doesn't have: the Manager starts on Plain.
  manager({ [`${SITE}|${PATH}`]: allowing(["castle"], "castle") });
  const noDefault = await loadCompany();
  ok(names(noDefault) === "Plain" && activeSkin().name === "Plain", `a default Skin the app doesn't have: Plain (got ${names(noDefault)}, ${activeSkin().name})`);

  // A new Manager at a company whose default is Plain, though it allows Dungeon too.
  manager({ [`${SITE}|${PATH}`]: allowing(["dungeon", "plain"], "plain") });
  const plainDefault = await loadCompany();
  ok(plainDefault.status === "ready" && plainDefault.skin.name === "Plain" && names(plainDefault) === "Dungeon, Plain", "a new Manager starts on the company's default, Plain, with Dungeon on offer");
  runOnSkin(START_SKIN);
}

/* ---------- A Skin the company stops allowing falls back to the company default ---------- */
{
  // The Manager picked Dungeon; then the Company admin stops allowing it.
  const savedSettings = { introCompleted: "2026-10-01", company: LOCATION, skin: "dungeon" };
  const { drive } = manager({ [`${SITE}|${PATH}`]: text({ ...structuredClone(MICROSOFT_FILE), allowedSkins: ["plain"], defaultSkin: "plain" }) }, { [SETTINGS]: savedSettings });
  const r = await loadCompany();
  ok(r.status === "ready" && r.skin.name === "Plain" && activeSkin().name === "Plain", `a saved Skin the company no longer allows falls back to its default, Plain (got ${r.status === "ready" ? r.skin.name : r.status})`);
  ok(r.status === "ready" && r.skins.map((s) => s.name).join(", ") === "Plain", "and it's no longer on offer");
  ok(word("party") === "Org", "every word is the default Skin's");
  ok(JSON.parse(drive.files.get(SETTINGS)!).skin === "dungeon", "the Manager's saved choice is kept in the settings file");

  // The company allows Dungeon again: the Manager's choice is back.
  setSharePointAdapter(createMemorySharePoint({ [`${SITE}|${PATH}`]: text(MICROSOFT_FILE) }));
  const again = await loadCompany();
  ok(again.status === "ready" && again.skin.name === "Dungeon" && word("party") === "Party", "allowed again, the Manager is back on their choice");

  // A saved Skin the app no longer has falls back to the company default, Dungeon at Microsoft, not to Plain.
  manager({ [`${SITE}|${PATH}`]: text(MICROSOFT_FILE) }, { [SETTINGS]: { ...savedSettings, skin: "castle" } });
  runOnSkin(PLAIN);
  const gone = await loadCompany();
  ok(gone.status === "ready" && gone.skin.name === "Dungeon" && activeSkin().name === "Dungeon", `a saved Skin the app doesn't have falls back to the company's default, Dungeon (got ${gone.status === "ready" ? gone.skin.name : gone.status})`);

  // The Company admin's own app: saving a file that stops allowing the Skin in use switches it at the next load, no restart.
  const sp = createMemorySharePoint({ [`${SITE}|${PATH}`]: text(MICROSOFT_FILE) });
  setSharePointAdapter(sp);
  setDriveAdapter(createMemoryDrive({ [SETTINGS]: savedSettings }));
  ok((await loadCompany()).status === "ready" && activeSkin().name === "Dungeon", "the Company admin is on Dungeon");
  ok((await saveCompanyFile(LOCATION, { ...structuredClone(MICROSOFT_FILE), allowedSkins: ["plain"], defaultSkin: "plain" })).saved, "saves a file that allows only Plain");
  const after = await loadCompany();
  ok(after.status === "ready" && after.skin.name === "Plain" && activeSkin().name === "Plain", "and the next load runs on the company default");
  runOnSkin(START_SKIN);
}

/* ---------- Every registered Skin: a company file offers it and starts on it, and a Manager's choice of it is kept ---------- */
{
  // Read from the registry, so a Skin added there is offered, started on, picked and kept with no change here.
  const allowing = (allowedSkins: string[], defaultSkin: string) => ({ [`${SITE}|${PATH}`]: text({ ...structuredClone(MICROSOFT_FILE), allowedSkins, defaultSkin }) });
  for (const skin of SKINS) {
    manager(allowing([skin.id], skin.id));
    const only = await loadCompany();
    ok(only.status === "ready" && only.skin === skin && activeSkin() === skin, `a company that allows only ${skin.name}, its default, starts a new Manager on it`);
    ok(only.status === "ready" && only.skins.includes(skin) && only.skins.includes(PLAIN), `and offers ${skin.name} and ${PLAIN.name}`);

    const { drive } = manager(allowing(SKINS.map((s) => s.id), START_SKIN.id));
    const all = await loadCompany();
    if (all.status !== "ready") throw new Error("not ready");
    ok(all.skins.length === SKINS.length && SKINS.every((s) => all.skins.includes(s)), "a company that allows every Skin offers each one once");
    ok((await chooseSkin(all.file, skin.id)) === skin && JSON.parse(drive.files.get(SETTINGS)!).skin === skin.id, `the Manager picks ${skin.name}, saved by its id`);
    runOnSkin(START_SKIN);
    const reload = await loadCompany();
    ok(reload.status === "ready" && reload.skin === skin && activeSkin() === skin, `a reload starts on ${skin.name}`);
  }
  runOnSkin(START_SKIN);
}

/* ---------- A company's own Skin: offered, picked and kept like a built-in one ---------- */
{
  const HARBOR = harborSkin(PLAIN);
  const withHarbor = (over: Record<string, unknown> = {}) => ({ ...structuredClone(MICROSOFT_FILE), allowedSkins: ["dungeon", "harbor"], skins: [HARBOR], ...over });
  const names = (r: Awaited<ReturnType<typeof loadCompany>>) => (r.status === "ready" ? r.skins.map((s) => s.name).join(", ") : r.status);
  const skinOf = (r: Awaited<ReturnType<typeof loadCompany>>) => (r.status === "ready" ? r.skin.name : r.status);

  // Microsoft's file with Harbor allowed: a new Manager starts on the default, and Harbor is on offer between the built-in ones.
  const { drive, sp } = manager({ [`${SITE}|${PATH}`]: text(withHarbor()) });
  const r = await loadCompany();
  ok(names(r) === "Dungeon, Harbor, Plain", `the company's own Skin is on offer in the file's order (got ${names(r)})`);
  ok(skinOf(r) === "Dungeon", `a new Manager starts on the default, Dungeon (got ${skinOf(r)})`);
  if (r.status !== "ready") throw new Error("not ready");

  // The Manager picks Harbor: kept by its id in the settings file, and the app runs on its words and look at once.
  ok((await chooseSkin(r.file, "harbor"))?.name === "Harbor", "the Manager picks Harbor");
  ok(JSON.parse(drive.files.get(SETTINGS)!).skin === "harbor", `the choice is in the settings file (got ${JSON.parse(drive.files.get(SETTINGS)!).skin})`);
  ok(activeSkin().name === "Harbor" && word("party") === "Crew" && word("guild", { many: true }) === "Fleets", `every word is Harbor's (got ${word("party")}, ${word("guild", { many: true })})`);
  ok(activeSkin().look.scheme === "dark" && activeSkin().look.tokens.primary === HARBOR_PRIMARY, "and so is the look");

  // A reload keeps it, from SharePoint and from the last good copy alike.
  runOnSkin(START_SKIN);
  const again = await loadCompany();
  ok(skinOf(again) === "Harbor" && activeSkin().name === "Harbor", `a reload starts on Harbor (got ${skinOf(again)})`);
  ok(drive.files.get(LAST_GOOD_PATH) === text(withHarbor()), "the last good copy holds the company's Skin");
  sp.down = true;
  runOnSkin(START_SKIN);
  const offline = await loadCompany();
  ok(offline.status === "ready" && offline.from === "last good copy" && skinOf(offline) === "Harbor" && word("party") === "Crew", `SharePoint down: the last good copy still starts on Harbor (got ${skinOf(offline)})`);
  sp.down = false;

  // A company Skin with a problem never replaces the last good copy: the Manager stays on Harbor as it was, and the problem is listed.
  const bad = structuredClone(HARBOR);
  bad.look.tokens.primary = "url(https://evil.example/x.png)";
  bad.words.party.one = "<b>Crew</b>";
  setSharePointAdapter(createMemorySharePoint({ [`${SITE}|${PATH}`]: text(withHarbor({ skins: [bad] })) }));
  runOnSkin(START_SKIN);
  const broken = await loadCompany();
  ok(broken.status === "ready" && broken.from === "last good copy", `a file whose Skin has problems: the app runs on the last good copy (got ${broken.status === "ready" ? broken.from : broken.status})`);
  ok(drive.files.get(LAST_GOOD_PATH) === text(withHarbor()), "the last good copy is untouched");
  ok(
    broken.status === "ready" &&
      broken.problems.join(" / ") ===
        [
          '"words.party.one" of the Skin "Harbor" has markup in it. A Skin\'s text is words only: no links, markup or code.',
          '"look.tokens.primary" of the Skin "Harbor" isn\'t an oklch colour like oklch(0.62 0.13 230): lightness 0 to 1 (or 0% to 100%), chroma 0 to 0.5, hue 0 to 360, and an opacity after a slash if it needs one.',
        ].join(" / "),
    `its problems are listed in plain words (got ${broken.status === "ready" ? broken.problems.join(" / ") : broken.status})`,
  );
  ok(activeSkin().name === "Harbor" && word("party") === "Crew" && activeSkin().look.tokens.primary === HARBOR_PRIMARY, "and the Manager is on the good copy's Harbor");

  // The company stops allowing Harbor, or stops defining it: the Manager falls back to the default; their choice is kept.
  setSharePointAdapter(createMemorySharePoint({ [`${SITE}|${PATH}`]: text(withHarbor({ allowedSkins: ["dungeon"] })) }));
  const notAllowed = await loadCompany();
  ok(names(notAllowed) === "Dungeon, Plain" && skinOf(notAllowed) === "Dungeon", `a company Skin the file defines but doesn't allow isn't on offer (got ${names(notAllowed)}; ${skinOf(notAllowed)})`);
  ok(notAllowed.status === "ready" && (await chooseSkin(notAllowed.file, "harbor")) === null, "nor can it be picked");
  setSharePointAdapter(createMemorySharePoint({ [`${SITE}|${PATH}`]: text(withHarbor({ skins: undefined })) }));
  const undefinedSkin = await loadCompany();
  ok(names(undefinedSkin) === "Dungeon, Plain" && skinOf(undefinedSkin) === "Dungeon", `a Skin the file allows but no longer defines isn't on offer (got ${names(undefinedSkin)}; ${skinOf(undefinedSkin)})`);
  ok(JSON.parse(drive.files.get(SETTINGS)!).skin === "harbor", "the Manager's saved choice is kept in the settings file");

  // Harbor as the company's default: a new Manager starts on it.
  manager({ [`${SITE}|${PATH}`]: text(withHarbor({ defaultSkin: "harbor" })) });
  const harborDefault = await loadCompany();
  ok(skinOf(harborDefault) === "Harbor" && activeSkin().name === "Harbor", `a company whose default is its own Skin starts a new Manager on it (got ${skinOf(harborDefault)})`);
  runOnSkin(START_SKIN);
}

/* ---------- A quest started from a campaign is known as one whichever of the company's Skins saved it ---------- */
// A campaign's quest is saved with the campaign's name in the Skin in use ("90-day voyage: …"). A Manager who
// switches between two company Skins, or to a built-in one, still sees earlier campaign quests as campaigns.
{
  const ownCampaign = (id: string, name: string, one: string) => ({ ...harborSkin(PLAIN), id, name, product: `${name} app`, words: { ...harborSkin(PLAIN).words, campaign: { one, many: `${one}s` } } });
  const file = { ...structuredClone(MICROSOFT_FILE), allowedSkins: ["dungeon", "harbor", "tide"], skins: [ownCampaign("harbor", "Harbor", "Voyage"), ownCampaign("tide", "Tide", "Tour")] };
  manager({ [`${SITE}|${PATH}`]: text(file) });
  const r = await loadCompany();
  if (r.status !== "ready") throw new Error(`not ready: ${r.status === "setup" ? r.problems.join(" / ") : ""}`);
  const startedIn = async (id: string) => {
    await chooseSkin(r.file, id);
    return `${campaignName()}: ${pathName(PATHS[0]!)}`;
  };
  const voyage = await startedIn("harbor");
  const tour = await startedIn("tide");
  ok(voyage.startsWith("90-day voyage: ") && tour.startsWith("90-day tour: "), `each company Skin names its campaign in its own words (${voyage}; ${tour})`);
  for (const id of ["tide", "harbor", "dungeon", PLAIN.id]) {
    await chooseSkin(r.file, id);
    ok(isCampaignQuest(voyage) && isCampaignQuest(tour), `on ${activeSkin().name}, the quests started on Harbor and on Tide are both campaigns' (${voyage}; ${tour})`);
  }
  ok(!isCampaignQuest("90-day sprint: Lead the review"), "a quest named like no Skin's campaign isn't one");
  // A Skin the app no longer knows (removed from the file, or left out after an app update) still started a campaign:
  // the quest is "90-day <its word>: <a path>", with a path name a known Skin gives (#45).
  const gone = `90-day expedition: ${pathName(PATHS[0]!)}`;
  ok(isCampaignQuest(gone), `a quest from a Skin the app no longer knows is still a campaign's (${gone})`);
  ok(!isCampaignQuest(`Expedition: ${pathName(PATHS[0]!)}`) && !isCampaignQuest(`90-day expedition: ${pathName(PATHS[0]!)} and more`), "only the campaign's own shape counts");
  // That Skin may have renamed the path too: then the approach, whose floor headings never follow the Skin, says so.
  const renamed = "90-day expedition: Lone wolf (deepen senior-IC leadership)";
  const approach = "Floor 1 · Days 1–30 · Establish a baseline\n- Pick one important live outcome.";
  ok(isCampaignQuest(renamed, approach), `a quest from a gone Skin that renamed its paths is a campaign's by its approach (${renamed})`);
  ok(!isCampaignQuest(renamed) && !isCampaignQuest(renamed, "Floor 2 · Days 31–60 · elsewhere"), "without the first floor's heading, an unknown path name isn't a campaign's");
  runOnSkin(START_SKIN);
}

/* ---------- An app update that makes a company Skin out of date leaves the Skin out, never the model ---------- */
// A term, label or colour token the app adds, or a built-in Skin with a company Skin's id or name, makes that
// Skin a problem in SharePoint's copy and the last good copy alike. The Managers keep their company's model:
// the Skin is left out of the choices with its problem listed, and they are on the default Skin, or Plain.
{
  const HARBOR = harborSkin(PLAIN);
  const MS_LABELS = labels(MICROSOFT_FILE);
  const outdated = structuredClone(HARBOR);
  delete (outdated.words as Record<string, unknown>).party; // as if the app had added the term since the file was written
  const withSkin = (skin: unknown, over: Record<string, unknown> = {}) => text({ ...structuredClone(MICROSOFT_FILE), allowedSkins: ["dungeon", "harbor"], skins: [skin], ...over });
  const harborChosen = { [SETTINGS]: { introCompleted: "2026-10-01", company: LOCATION, skin: "harbor" } };
  const lacking = 'The Skin "Harbor" is missing "words.party".';
  const describe = (r: Awaited<ReturnType<typeof loadCompany>>) =>
    r.status === "ready" ? `${r.from}; ${labels({ model: { principles: r.model.principles } })}; ${r.skins.map((x) => x.name).join(", ")}; on ${r.skin.name}; ${r.problems.join(" / ")}` : `${r.status}: ${r.problems.join(" / ")}`;

  // SharePoint's copy and the last good copy carry the same Skin, now out of date.
  const { drive } = manager({ [`${SITE}|${PATH}`]: withSkin(outdated) }, { ...harborChosen, [LAST_GOOD_PATH]: withSkin(outdated) });
  const r = await loadCompany();
  ok(describe(r) === `SharePoint; ${MS_LABELS}; Dungeon, Plain; on Dungeon; ${lacking}`, `the model stays, the Skin is left out and listed, and the Manager is on the default (got ${describe(r)})`);
  ok(COMPANY_MODEL.principles.map((p) => p.label).join(" | ") === MS_LABELS && activeSkin().name === "Dungeon", "the app runs on the company's model, on the default Skin");
  ok(drive.files.get(LAST_GOOD_PATH) === withSkin(outdated), "the last good copy is untouched");
  ok(JSON.parse(drive.files.get(SETTINGS)!).skin === "harbor", "the Manager's choice is kept, for when the Company admin brings the Skin up to date");

  // SharePoint down: the last good copy alone does the same.
  const offline = manager({}, { ...harborChosen, [LAST_GOOD_PATH]: withSkin(outdated) });
  offline.sp.down = true;
  const r2 = await loadCompany();
  ok(describe(r2) === `last good copy; ${MS_LABELS}; Dungeon, Plain; on Dungeon; ${lacking}`, `SharePoint down: the last good copy runs without the Skin (got ${describe(r2)})`);

  // The out-of-date Skin was the default: the Manager is on Plain.
  manager({ [`${SITE}|${PATH}`]: withSkin(outdated, { allowedSkins: ["harbor"], defaultSkin: "harbor" }) });
  const r3 = await loadCompany();
  ok(describe(r3) === `SharePoint; ${MS_LABELS}; Plain; on Plain; ${lacking}`, `the default Skin left out: the Manager is on Plain (got ${describe(r3)})`);

  // A release adds a built-in Skin with the company Skin's id: the company's Skin is left out, never the model.
  const clash = { ...structuredClone(HARBOR), id: PLAIN.id };
  manager({ [`${SITE}|${PATH}`]: withSkin(clash) }, { [LAST_GOOD_PATH]: withSkin(clash) });
  const r4 = await loadCompany();
  ok(
    describe(r4) === `SharePoint; ${MS_LABELS}; Dungeon, Plain; on Dungeon; The Skin "Harbor" has the id "${PLAIN.id}", which a Skin built into the app already has. Give it its own id.`,
    `a company Skin whose id a built-in Skin now has is left out (got ${describe(r4)})`,
  );

  // Two of the file's Skins with one name: the picker couldn't tell them apart, so neither is on offer.
  manager({ [`${SITE}|${PATH}`]: withSkin(HARBOR, { allowedSkins: ["dungeon", "harbor", "harbor-2"], skins: [HARBOR, { ...structuredClone(HARBOR), id: "harbor-2" }] }) });
  const twins = await loadCompany();
  ok(
    describe(twins) === `SharePoint; ${MS_LABELS}; Dungeon, Plain; on Dungeon; The name "Harbor" is used by more than one Skin: "harbor" and "harbor-2". Give each its own name.`,
    `two Skins with one name are both left out (got ${describe(twins)})`,
  );

  // A file whose only problem is a Skin, and no last good copy yet: the Managers start on its model without the
  // Skin, and the file is never kept as the last good copy.
  const first = manager({ [`${SITE}|${PATH}`]: withSkin(outdated) });
  const r5 = await loadCompany();
  ok(describe(r5) === `SharePoint; ${MS_LABELS}; Dungeon, Plain; on Dungeon; ${lacking}`, `a first run on a file whose only problem is a Skin (got ${describe(r5)})`);
  ok(!first.drive.files.has(LAST_GOOD_PATH), "nothing is kept as a last good copy");

  // A problem in the model still gives no model: the setup screen, every problem listed.
  manager({ [`${SITE}|${PATH}`]: withSkin(outdated, { format: "acme.company/1" }) });
  const r6 = await loadCompany();
  ok(
    describe(r6) === `setup: The company file's "format" is "acme.company/1". It should be "<product>.company/1". / ${lacking}`,
    `a file with a problem outside its Skins still gives no model (got ${describe(r6)})`,
  );
  runOnSkin(START_SKIN);
}

/* ---------- A Manager is told which of the company's Skins was left out, so they know to ask the Company admin ---------- */
// The load says which Skins the company offers (allowed by id) were left out, and a fingerprint of the file text it
// ran on; a pure decision turns that and what the Manager dismissed into the notice. Nothing is told about a Skin
// that was never on offer, nor when the app ran on a whole copy.
{
  const HARBOR = harborSkin(PLAIN);
  const outdated = structuredClone(HARBOR);
  delete (outdated.words as Record<string, unknown>).party;
  const withSkins = (skins: unknown[], allowedSkins = ["dungeon", "harbor"], over: Record<string, unknown> = {}) => text({ ...structuredClone(MICROSOFT_FILE), allowedSkins, skins, ...over });
  const ready = async () => {
    const r = await loadCompany();
    if (r.status !== "ready") throw new Error(`not ready: ${r.status}`);
    return r;
  };
  const left = (r: Awaited<ReturnType<typeof ready>>) => r.leftOut.map((s) => `${s.id}=${s.name}`).join(", ");

  // An out-of-date Skin the company allows: left out, by id and name.
  manager({ [`${SITE}|${PATH}`]: withSkins([outdated]) });
  const one = await ready();
  ok(left(one) === "harbor=Harbor", `an allowed Skin that is out of date is left out (got ${left(one)})`);
  ok(/^[0-9a-f]{8}$/.test(one.fileVersion), `the load carries a fingerprint of the file it ran on (got ${one.fileVersion})`);

  // The last good copy alone says the same, with its own fingerprint.
  const offline = manager({}, { [LAST_GOOD_PATH]: withSkins([outdated]) });
  offline.sp.down = true;
  const fromCopy = await ready();
  ok(left(fromCopy) === "harbor=Harbor" && fromCopy.fileVersion === one.fileVersion, `SharePoint down: the same Skin, the same file version (got ${left(fromCopy)}, ${fromCopy.fileVersion})`);

  // Another edit to the file is another file version.
  manager({ [`${SITE}|${PATH}`]: withSkins([outdated], ["dungeon", "harbor"], { defaultSkin: "harbor" }) });
  ok((await ready()).fileVersion !== one.fileVersion, "a changed file has another version");

  // Two Skins with one name: both left out, in the file's order.
  manager({ [`${SITE}|${PATH}`]: withSkins([HARBOR, { ...structuredClone(HARBOR), id: "harbor-2" }], ["dungeon", "harbor", "harbor-2"]) });
  ok(left(await ready()) === "harbor=Harbor, harbor-2=Harbor", "two Skins that share a name are both left out");

  // A Skin with no usable name is named by its id; a long name is cut to the limit a name may have.
  const nameless = { ...structuredClone(outdated), name: 7 };
  manager({ [`${SITE}|${PATH}`]: withSkins([nameless]) });
  ok(left(await ready()) === "harbor=harbor", "a Skin whose name can't be read is named by its id");
  manager({ [`${SITE}|${PATH}`]: withSkins([{ ...structuredClone(outdated), name: "H".repeat(100) }]) });
  ok((await ready()).leftOut[0]!.name === "H".repeat(80), "a long name is cut to 80 characters");

  // The notice speaks in the app's own voice, so it names a Skin only by words: a name with markup, a link, a
  // placeholder or a built-in Skin's name is never repeated; the id is named instead when it is a plain id.
  const named = async (over: Record<string, unknown>, allowed = ["dungeon", "harbor"]) => {
    manager({ [`${SITE}|${PATH}`]: withSkins([{ ...structuredClone(outdated), ...over }], allowed) });
    return left(await ready());
  };
  ok((await named({ name: "Fix it at www.example.test" })) === "harbor=harbor", "a name with a link is not repeated: the id is named");
  ok((await named({ name: "Open https://example.test/x" })) === "harbor=harbor", "a name with an address is not repeated");
  ok((await named({ name: "<b>Harbor</b>" })) === "harbor=harbor", "a name with markup is not repeated");
  ok((await named({ name: "Harbor {party}" })) === "harbor=harbor", "a name with a placeholder is not repeated");
  ok((await named({ name: "Dungeon" })) === "harbor=harbor", "a built-in Skin's name is not repeated");
  ok((await named({ name: " plain " })) === "harbor=harbor", "nor is it with other case or spaces");
  ok((await named({ name: "A".repeat(80) + "<b>" })) === `harbor=${"A".repeat(80)}`, "only the first 80 characters of a name are ever shown, and those are checked");
  ok((await named({ id: "Not a plain id!", name: "<i>x</i>" }, ["dungeon", "Not a plain id!"])) === "Not a plain id!=null", "no name and no plain id: no name to repeat");
  ok((await named({ id: "Not a plain id!", name: "Harbor" }, ["dungeon", "Not a plain id!"])) === "Not a plain id!=Harbor", "a usable name is named whatever the id is");
  ok((await named({ name: "Harbor Line" })) === "harbor=Harbor Line", "a plain name is named as the file names it");

  // Never told: a Skin the company doesn't allow, a clean file, an unknown id, and a copy that is whole.
  manager({ [`${SITE}|${PATH}`]: withSkins([outdated], ["dungeon"]) });
  ok(left(await ready()) === "", "a broken Skin the company doesn't allow was never on offer");
  manager({ [`${SITE}|${PATH}`]: withSkins([HARBOR]) });
  const clean = await ready();
  ok(left(clean) === "" && skinNotice(clean, []) === null, "a file with every Skin in order tells nothing");
  manager({ [`${SITE}|${PATH}`]: withSkins([], ["dungeon", "castle"]) });
  ok(left(await ready()) === "", "an allowed id the file doesn't define is not a Skin that was left out");
  manager({ [`${SITE}|${PATH}`]: withSkins([outdated]) }, { [LAST_GOOD_PATH]: withSkins([HARBOR]) });
  const whole = await ready();
  ok(whole.from === "last good copy" && left(whole) === "" && whole.skins.some((s) => s.id === "harbor"), "a whole last good copy keeps the Skin, so nothing was left out");

  // The decision: what to show, and what a dismissal covers.
  const notice = skinNotice(one, []);
  ok(notice?.skins.map((s) => s.name).join() === "Harbor" && notice.on === "Dungeon", `the notice names the Skin and the Skin the Manager is on (got ${JSON.stringify(notice)})`);
  ok(
    skinNoticeText(notice!, "Mordecai") === 'Your company\'s Skin "Harbor" is out of date or has a problem, so Mordecai left it out. You\'re on Dungeon. Ask your Company admin to update it.',
    `one Skin, in plain words (got ${skinNoticeText(notice!, "Mordecai")})`,
  );
  const two = { ...one, leftOut: [{ id: "a", name: "Alpha" }, { id: "b", name: "Beta" }, { id: "c", name: "Gamma" }] };
  ok(
    skinNoticeText(skinNotice(two, [])!, "Mordecai") === 'Your company\'s Skins "Alpha", "Beta" and "Gamma" are out of date or have a problem, so Mordecai left them out. You\'re on Dungeon. Ask your Company admin to update them.',
    "several Skins, in plain words",
  );
  ok(!/\bteams?\b/i.test(skinNoticeText(skinNotice(two, [])!, "Mordecai")), "and never the word team");
  const unnamed = { ...one, leftOut: [{ id: "x y", name: null }] };
  ok(
    skinNoticeText(skinNotice(unnamed, [])!, "Mordecai") === "One of your company's Skins is out of date or has a problem, so Mordecai left it out. You're on Dungeon. Ask your Company admin to update it.",
    `a Skin with no name to show: neutral words (got ${skinNoticeText(skinNotice(unnamed, [])!, "Mordecai")})`,
  );
  const mixed = { ...one, leftOut: [{ id: "a", name: "Alpha" }, { id: "x y", name: null }] };
  ok(
    skinNoticeText(skinNotice(mixed, [])!, "Mordecai").startsWith('The Skin "Alpha" and one of your company\'s Skins are out of date or have a problem, so Mordecai left them out.'),
    "one named and one not: each in its own words",
  );
  ok(skinNotice(one, notice!.keys) === null, "dismissed: nothing to show");
  ok(skinNotice({ ...one, fileVersion: "00000000" }, notice!.keys)?.skins.length === 1, "a dismissal is for one file version: another version tells again");
  const other = { ...one, leftOut: [{ id: "tide", name: "Tide" }] };
  ok(skinNotice(other, notice!.keys)?.skins.map((s) => s.name).join() === "Tide", "a different Skin left out tells again");
  const both = { ...one, leftOut: [{ id: "harbor", name: "Harbor" }, { id: "tide", name: "Tide" }] };
  ok(skinNotice(both, notice!.keys)?.skins.map((s) => s.name).join() === "Tide", "with one of two dismissed, only the other is told");
  ok(skinNotice(both, [])!.keys.length === 2, "and dismissing covers every Skin told");

  // Dismissals are kept in this browser, and a storage that is off or garbled hides nothing.
  const items: Record<string, string> = {};
  const storage = { getItem: (k: string) => items[k] ?? null, setItem: (k: string, v: string) => void (items[k] = v) };
  ok(dismissedSkinNotices(storage).length === 0, "nothing dismissed at first");
  dismissSkinNotice(storage, notice!.keys);
  ok(dismissedSkinNotices(storage).join() === notice!.keys.join(), "a dismissal is remembered in this browser");
  dismissSkinNotice(storage, ["x:y"]);
  ok(dismissedSkinNotices(storage).join() === [...notice!.keys, "x:y"].join(), "and adds to the earlier ones");
  dismissSkinNotice(storage, Array.from({ length: 60 }, (_, i) => `k${i}`));
  ok(dismissedSkinNotices(storage).length === 50 && dismissedSkinNotices(storage).at(-1) === "k59", "only the latest 50 are kept");
  items["mordecai.skinNoticeDismissed"] = "<b>junk</b>";
  ok(dismissedSkinNotices(storage).length === 0, "a stored value that isn't a list is ignored");
  items["mordecai.skinNoticeDismissed"] = JSON.stringify(["a:b", 3, null]);
  ok(dismissedSkinNotices(storage).join() === "a:b", "only text entries count");
  ok(dismissedSkinNotices(null).length === 0, "storage off: nothing dismissed");
  let threw = false;
  try {
    dismissSkinNotice(null, ["a:b"]);
    dismissSkinNotice({ getItem: () => { throw new Error("off"); }, setItem: () => { throw new Error("full"); } }, ["a:b"]);
  } catch {
    threw = true;
  }
  ok(!threw, "a storage that refuses never throws");
  runOnSkin(START_SKIN);
}

done("company-store");
