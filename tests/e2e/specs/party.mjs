import fs from "node:fs";
import path from "node:path";

import { GESTALT_TEST, NAMESAKE_PHOTOS, PARTY_ROSTER, testDay } from "../harness.mjs";
import { pdfContent } from "../pdf-ink.mjs";

// The check-in is the 28th of the month after the pinned test clock (TEST_NOW).
const CHECK_IN = (() => {
  const [y, m] = testDay(0).split("-").map(Number);
  // clock-ok: calendar arithmetic from testDay(0)
  const n = new Date(y, m - 1, 1);
  const d = new Date(n.getFullYear(), n.getMonth() + 1, 28); // clock-ok: calendar arithmetic
  const p2 = (x) => String(x).padStart(2, "0");
  // clock-ok: calendar arithmetic
  const prev = new Date(d.getFullYear(), d.getMonth(), 27);
  return {
    iso: `${d.getFullYear()}-${p2(d.getMonth() + 1)}-28`,
    prevIso: `${prev.getFullYear()}-${p2(prev.getMonth() + 1)}-27`,
    month: d.toLocaleString("en-US", { month: "long" }),
    shown: `${d.toLocaleString("en-US", { weekday: "short" })}, ${d.toLocaleString("en-US", { month: "short" })} 28, ${d.getFullYear()}`,
  };
})();

export const covers = [
  "src/index.css",
  "tests/e2e/pdf-ink.mjs",
  "src/lib/party-data.ts",
  "src/lib/directory-team.ts",
  "src/lib/ranks.ts",
  "src/pages/home.tsx",
  "src/lib/party-overview.ts",
  "src/pages/person.tsx",
  "src/pages/partnerships.tsx",
  "src/lib/development.ts",
  "src/lib/email.ts",
  "src/lib/pdf-*.ts",
  "src/components/pdf-export-button.tsx",
  "src/lib/agent.ts",
  "src/components/strengths/agent-panel.tsx",
  "src/components/strengths/share-actions.tsx",
  "src/components/strengths/strength-wheel.tsx",
  "src/components/strengths/theme-map.tsx",
  "src/components/strengths/primitives.tsx",
  "src/components/strengths/checkin-calendar.tsx",
  "src/lib/calendar.ts",
  "src/lib/directory.ts",
  "src/hooks/use-directory.ts",
  "src/hooks/use-team-data.ts",
  "src/lib/roster.ts",
  "src/lib/partners.ts",
  "src/lib/text.ts",
];

export async function steps({ step, check, open, partyReady, state, waitFor, settled, shot, OUT, LOAD_MS }) {
let main;
await step("Team overview renders every section", async () => {
  main = await open("?variant=raw", { gestalt: true });
  const { app, page } = main;
  await partyReady(app);
  await settled(page);
  check(await app.getByRole("img", { name: /Party strengths wheel/ }).isVisible(), "team wheel visible");
  check((await app.getByRole("heading", { name: "Top-5 themes by domain" }).count()) === 1, "domain balance section");
  check((await app.getByRole("link", { name: /Avery Brooks|Priya Shah|Marcus Lee|Elena Ruiz/ }).count()) >= 8, "people links (chips + grid)");
  check(await app.getByRole("heading", { name: /Most common strengths/ }).isVisible(), "common strengths section");
  check(await app.getByText("No quests yet").isVisible(), "check-ins empty state");
  check((await app.locator("h1").count()) === 1, "exactly one h1");
  check((await app.locator("main").count()) === 1, "one main landmark");
  const unnamed = await app.locator("button").evaluateAll((els) => els.filter((b) => !(b.getAttribute("aria-label") || b.textContent || "").trim()).length);
  check(unnamed === 0, `all buttons have names (unnamed=${unnamed})`);
  await shot(page, "01-team-light");
});

await step("Navigation: nav bar and grid deep links", async () => {
  const { app } = main;
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Alliances" }).click();
  await app.getByRole("heading", { name: "Alliances", level: 1 }).waitFor({ timeout: LOAD_MS });
  check((await app.getByRole("img", { name: /dominant domain/i }).count()) === 1, "compass visible");
  const pairs = await app.locator("ul li", { has: app.getByText(/New alliance|Suggested before/) }).count();
  check(pairs >= 2, `complementary pairs listed (${pairs})`);
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Party" }).click();
  await partyReady(app);
  await app.getByRole("table", { name: /CliftonStrengths rank/ }).getByRole("link", { name: "Priya Shah" }).click();
  await app.getByRole("heading", { name: "Priya Shah", level: 1 }).waitFor({ timeout: LOAD_MS });
  check(await app.getByRole("img", { name: /Priya Shah's strengths fingerprint/ }).isVisible(), "fingerprint visible");
  check(await app.getByText("Woo", { exact: true }).first().isVisible(), "signature theme Woo listed");
  check(await app.getByText("No quest yet", { exact: true }).isVisible(), "no plan yet");
});

const GOAL = "Lead two client workshops <b>& more</b>";
await step("Entra ID: photos, job titles, coverage and invite", async () => {
  const { app, page } = main;
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Party" }).click();
  await partyReady(app);
  const cov = app.locator("section", { has: app.getByRole("heading", { name: /^Level/ }) });
  await cov.getByText("crawlers have a profile").waitFor({ timeout: 20000 });
  check(/your direct reports/.test(await cov.getByRole("heading", { name: /^Level/ }).innerText()), "coverage uses direct reports");
  const covText = await cov.innerText();
  check(/4\s*of 6/.test(covText.replace(/\n/g, " ")), "4 of 6 covered");
  check(covText.includes("Jordan Park") && covText.includes("Sam Okafor") && !covText.includes("Elena Ruiz-Ortega"), "missing teammates listed");
  const photos = await app.locator('img[src^="data:image/png;base64,"]').count();
  check(photos >= 2, `Entra ID photos rendered (${photos})`);
  // Each person already known by Entra ID is asked for by that ID; none of them is searched for by name (#89).
  const log = (await state(page)).calls;
  const photoOf = new Set(log.filter((c) => c.op === "UserPhoto_V2").map((c) => decodeURIComponent(/\/users\/([^/?]+)/.exec(new URL(c.url).pathname)?.[1] ?? "")));
  check(["u-jordan", "u-sam", "u-me"].every((id) => photoOf.has(id)), `a photo request by Entra ID for each "No profile yet" person and the signed-in Manager (${[...photoOf]})`);
  const searched = log.filter((c) => c.op === "SearchUserV2").map((c) => String(c.q.searchTerm));
  check(!searched.some((t) => /jordan park|sam okafor|dana whitfield/i.test(t)), `no name search for them (${searched})`);
  await cov.getByRole("button", { name: "Recruit 2" }).click();
  const dlg = app.getByRole("dialog", { name: /Recruit crawlers/ });
  await dlg.waitFor();
  const to = await dlg.getByLabel("To", { exact: true }).inputValue();
  check(to.includes("jordan.park@contoso.com") && to.includes("sam.okafor@contoso.com"), "invite To from Entra ID");
  check((await dlg.getByLabel("Message").inputValue()).trim().length > 0, "invite message is prefilled");
  check(!(await dlg.getByLabel(/Attach PDF/).count()), "invite has no PDF option");
  await dlg.getByLabel(/Cc me/).click();
  await dlg.getByRole("button", { name: "Send" }).click();
  await waitFor(page, (x) => x.emails.length === 1, "invite email");
  const m = (await state(page)).emails[0];
  check(m.Cc === "dana.whitfield@contoso.com" && m.Body.includes("How to add your profile"), "invite sent with Cc me");
  await page.evaluate(() => (window.__e2e.emails.length = 0));
});

// A namesake in Entra ID (#89): the harness serves a second person with a linked Crawler's name and another with a "No profile yet" person's name,
// each with a different photo. Priya's Entra ID is seeded because the match on read links only on a single exact match.
await step("Entra ID: a namesake never takes a photo, hides one or costs a search", async () => {
  const roster = { ...PARTY_ROSTER, people: PARTY_ROSTER.people.map((p) => (p.name === "Priya Shah" ? { ...p, identity: { source: "entra-id", id: "u-priya", mail: "priya.shah@contoso.com" } } : p)) };
  const { app, page, ctx } = await open("?variant=raw&namesakes=1", { files: { "/Team Strengths Tracker/roster.json": JSON.stringify(roster) } });
  await partyReady(app);
  const cov = app.locator("section", { has: app.getByRole("heading", { name: /^Level/ }) });
  await cov.getByText("crawlers have a profile").waitFor({ timeout: 20000 });
  const photo = (id) => `img[src="data:image/png;base64,${NAMESAKE_PHOTOS[id]}"]`;
  await app.locator("a", { hasText: "Priya Shah" }).locator(photo("u-priya")).first().waitFor({ timeout: LOAD_MS });
  check(true, "the linked Crawler shows their own photo, not their namesake's");
  const jordan = cov.locator("li", { hasText: "Jordan Park" });
  await jordan.locator(photo("u-jordan")).waitFor({ timeout: LOAD_MS });
  check(true, "the \"No profile yet\" person shows their own photo, not their namesake's");
  check((await app.locator(`${photo("u-priya2")}, ${photo("u-jordan2")}`).count()) === 0, "no namesake's photo is shown anywhere");
  const sam = cov.locator("li", { hasText: "Sam Okafor" });
  check((await sam.locator("img").count()) === 0 && /\bSO\b/.test(await sam.innerText()), "a person with no photo (404) still shows initials");
  const imgs = await app.locator('img[src^="data:image/png;base64,"]').evaluateAll((els) => els.map((i) => [i.getAttribute("alt"), i.getAttribute("aria-hidden")]));
  check(imgs.length >= 2 && imgs.every(([alt, hidden]) => alt === "" && hidden === "true"), `every photo has empty alt text and is hidden from assistive technology (${JSON.stringify(imgs)})`);
  const log = (await state(page)).calls;
  const photoOf = new Set(log.filter((c) => c.op === "UserPhoto_V2").map((c) => decodeURIComponent(/\/users\/([^/?]+)/.exec(new URL(c.url).pathname)?.[1] ?? "")));
  check(["u-priya", "u-jordan", "u-sam", "u-me"].every((id) => photoOf.has(id)) && !photoOf.has("u-priya2") && !photoOf.has("u-jordan2"), `photos asked for by each person's own Entra ID, never a namesake's (${[...photoOf]})`);
  const searched = log.filter((c) => c.op === "SearchUserV2").map((c) => String(c.q.searchTerm));
  check(!searched.some((t) => /priya shah|jordan park|sam okafor|dana whitfield/i.test(t)), `no name search for the linked Crawler or the people from Entra ID (${searched})`);
  await ctx.close();
});

await step("Entra ID: person details and directory-filled recipients", async () => {
  const { app } = main;
  await app.getByRole("table", { name: /CliftonStrengths rank/ }).getByRole("link", { name: "Elena Ruiz" }).click();
  await app.getByRole("heading", { name: "Elena Ruiz", level: 1 }).waitFor({ timeout: LOAD_MS });
  await app.getByText(/Solutions Architect/).waitFor({ timeout: 15000 });
  check(true, "exact-name match chosen over Elena Ruiz-Ortega");
  await app.getByRole("button", { name: "Email Elena" }).click();
  const dlg = app.getByRole("dialog", { name: /Email Elena/ });
  check((await dlg.getByLabel("To", { exact: true }).inputValue()) === "elena.ruiz@contoso.com", "person To filled from Entra ID");
  await dlg.getByRole("button", { name: "Cancel" }).click();
  await app.getByRole("button", { name: "Start quest" }).click();
  const form = app.getByRole("dialog", { name: /Start a quest/ });
  check((await form.getByLabel("Their email").inputValue()) === "elena.ruiz@contoso.com", "plan email prefilled from Entra ID");
  await form.getByRole("button", { name: "Cancel" }).click();
});

await step("Partnerships: introduce a pair by email", async () => {
  const { app, page } = main;
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Alliances" }).click();
  await app.getByRole("heading", { name: "Alliances", level: 1 }).waitFor({ timeout: LOAD_MS });
  await app.getByRole("button", { name: "Introduce" }).first().click();
  const dlg = app.getByRole("dialog", { name: /Introduce/ });
  await dlg.waitFor();
  const to = await dlg.getByLabel("To", { exact: true }).inputValue();
  check(to.split(";").filter((x) => x.trim()).length === 2, `both partners addressed (${to})`);
  await dlg.getByRole("button", { name: "Send" }).click();
  await waitFor(page, (x) => x.emails.length === 1, "intro email");
  const m = (await state(page)).emails[0];
  check(/Strengths partners:/.test(m.Subject) && m.Body.includes("Balancing themes") || m.Body.includes("brings"), "intro email has pair details");
  await page.evaluate(() => (window.__e2e.emails.length = 0));
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Party" }).click();
});

await step("Create a development plan (first save creates the file)", async () => {
  const { app, page } = main;
  await partyReady(app);
  await app.getByRole("table", { name: /CliftonStrengths rank/ }).getByRole("link", { name: "Priya Shah" }).click();
  await app.getByRole("heading", { name: "Priya Shah", level: 1 }).waitFor({ timeout: LOAD_MS });
  await app.getByRole("button", { name: "Start quest" }).click();
  const dlg = app.getByRole("dialog", { name: /Start a quest/ });
  await dlg.waitFor();
  check(await dlg.getByRole("button", { name: "Save quest" }).isDisabled(), "save disabled before goal");
  await dlg.getByLabel("Goal").fill(GOAL);
  await dlg.getByRole("combobox", { name: "Lead with" }).click();
  await app.getByRole("option", { name: "1. Woo" }).click();
  await dlg.getByText(/Idea for Woo:/).waitFor({ timeout: 10000 });
  check(true, "starter quest idea for the lead theme");
  await dlg.getByRole("button", { name: "Use idea" }).click();
  check(/three new stakeholders/.test(await dlg.getByLabel("How they'll use it").inputValue()), "idea fills the approach");
  await dlg.getByRole("combobox", { name: "Partner" }).click();
  await app.getByRole("option", { name: "Elena Ruiz" }).click();
  await dlg.getByLabel("How they'll use it").fill("Open each workshop and recruit two new sponsors.");
  await dlg.getByRole("button", { name: /Next check-in/ }).click();
  await app.getByRole("button", { name: /next month/i }).click();
  await app.getByRole("button", { name: new RegExp(`${CHECK_IN.month} 28`) }).click();
  await dlg.getByLabel("Their email").fill("not-an-email");
  check(await dlg.getByText("Enter one valid email address.").isVisible(), "invalid email flagged");
  check(await dlg.getByRole("button", { name: "Save quest" }).isDisabled(), "save blocked by invalid email");
  await dlg.getByLabel("Their email").fill("priya.shah@contoso.com");
  await dlg.getByLabel("Key result (OKR)").fill("KR2: Adoption to 80%");
  await dlg.getByRole("radio", { name: "In progress" }).click();
  await dlg.getByRole("button", { name: "Save quest" }).click();
  await app.getByText("Priya Shah's quest is saved.").waitFor({ timeout: 10000 });
  await dlg.waitFor({ state: "detached", timeout: 5000 });
  check(await app.getByText(GOAL, { exact: true }).isVisible(), "goal shown as literal text (escaped)");
  check(await app.getByText("In progress").first().isVisible(), "status badge In progress");
  check(await app.getByText(`Next check-in ${CHECK_IN.shown}`).isVisible(), "check-in date shown");
  const s = await state(page);
  const create = s.calls.find((c) => c.op === "CreateFile" && c.q.name === "development-plans.json");
  check(!!create, "CreateFile called");
  check(create && create.q.folderPath === "/Team Strengths Tracker" && create.q.name === "development-plans.json", "file created next to roster");
  const saved = JSON.parse(s.files["/Team Strengths Tracker/development-plans.json"]);
  check(saved.version === 1 && saved.plans[0].person === "Priya Shah" && saved.plans[0].goal === GOAL, "saved JSON round-trips");
  check(saved.plans[0].checkIn === CHECK_IN.iso && saved.plans[0].email === "priya.shah@contoso.com", "date and email saved");
  check(!s.calls.some((c) => c.op === "UpdateFile" && /"plans"/.test(typeof c.body === "string" ? c.body : JSON.stringify(c.body || ""))), "no UpdateFile on first save");
  check(saved.plans[0].keyResult === "KR2: Adoption to 80%", "key result saved");
  await app.locator("section", { has: app.getByRole("heading", { name: /Aim it/ }) }).getByText("KR2: Adoption to 80%").waitFor({ timeout: 10000 });
  check(true, "key result shown on the quest");
  await app.getByRole("button", { name: "Add check-in to calendar" }).click();
  const cal = app.getByRole("dialog", { name: /Schedule the check-in/ });
  await cal.waitFor();
  check(await cal.getByLabel(/Invite Priya \(priya.shah@contoso.com\)/).isChecked(), "invite defaults on when an email is known");
  await cal.getByRole("button", { name: "Schedule and invite" }).click();
  await app.getByText("On your calendar").waitFor({ timeout: 20000 });
  const st = await state(page);
  const ev = st.events[0];
  check(st.events.length === 1 && /cal-main/.test(ev.table), "event created on the primary calendar (not Birthdays)");
  check(ev && ev.item.subject === "Quest check-in: Priya Shah" && ev.item.requiredAttendees === "priya.shah@contoso.com", "subject and invitee");
  check(ev && ev.item.timeZone === "(UTC) Coordinated Universal Time" && (ev.item.start.startsWith(CHECK_IN.iso) || ev.item.start.startsWith(CHECK_IN.prevIso)) && ev.item.body.includes("KR2: Adoption to 80%"), `date, zone and body (${ev && ev.item.start})`);
  const plan2 = JSON.parse(st.files["/Team Strengths Tracker/development-plans.json"]).plans[0];
  check(plan2.calendarEventId === "evt-1" && plan2.calendarFor === CHECK_IN.iso, "event remembered on the quest");
  check(!(await app.getByRole("button", { name: "Add check-in to calendar" }).count()), "no duplicate scheduling for the same date");
  await shot(page, "02-person-light");
});

await step("Edit the plan (second save updates the same file)", async () => {
  const { app, page } = main;
  await app.getByRole("button", { name: "Edit quest" }).click();
  const dlg = app.getByRole("dialog", { name: /Edit quest/ });
  await dlg.waitFor();
  check((await dlg.getByLabel("Goal").inputValue()) === GOAL, "form re-reads saved goal");
  await dlg.getByRole("radio", { name: "Done" }).click();
  await dlg.getByRole("button", { name: "Save quest" }).click();
  await app.getByText("Priya Shah's quest is saved.").first().waitFor();
  await dlg.waitFor({ state: "detached", timeout: 5000 });
  const s = await state(page);
  const bodyOf = (c) => (typeof c.body === "string" ? c.body : JSON.stringify(c.body || ""));
  check(s.calls.filter((c) => c.op === "UpdateFile" && /"plans"/.test(bodyOf(c))).length === 2, "plans file updated twice (calendar link, then the edit)");
  check(s.calls.filter((c) => c.op === "CreateFile" && c.q.name === "development-plans.json").length === 1, "plans file still created only once");
  await waitFor(page, (x) => ((x.files["/Team Strengths Tracker/manager-notes.json"] || "").match(/"kind":\s*"quest"/g) || []).length === 2, "quest events logged privately");
  const qlog = (await state(page)).files["/Team Strengths Tracker/manager-notes.json"];
  check(/"text":\s*"Set: /.test(qlog) && /"text":\s*"Done: /.test(qlog), "log records the new quest and the status change, not the calendar link");
  const saved = JSON.parse(s.files["/Team Strengths Tracker/development-plans.json"]);
  check(saved.plans.length === 1 && saved.plans[0].status === "done", "plan updated to done, no duplicate");
  check(await app.getByText("Done", { exact: true }).first().isVisible(), "Done badge shown");
});

await step("Quest log groups quests by key result", async () => {
  const { app } = main;
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Party" }).click();
  const log = app.locator("section", { has: app.getByRole("heading", { name: "Quest log" }) });
  await log.getByRole("heading", { name: "KR2: Adoption to 80%" }).waitFor({ timeout: 15000 });
  check(await log.getByText("1/1 done").isVisible(), "progress per key result");
});

await step("Team check-ins reflect the saved plan", async () => {
  const { app } = main;
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Party" }).click();
  const checkins = app.getByRole("region", { name: "Quest log" }).or(app.locator("section", { has: app.getByRole("heading", { name: "Quest log" }) }));
  await checkins.getByText("Priya Shah").first().waitFor();
  check(await checkins.getByText("Done").first().isVisible(), "status in check-ins");
  check(await checkins.getByText(/Leading with Woo/).isVisible(), "lead theme in check-ins");
});

await step("Download PDF (individual and team)", async () => {
  const { app, page } = main;
  await app.getByRole("table", { name: /CliftonStrengths rank/ }).getByRole("link", { name: "Priya Shah" }).click();
  await app.getByRole("heading", { name: "Priya Shah", level: 1 }).waitFor({ timeout: LOAD_MS });
  // No settled(page) here: a person clicking Download right after the page opens, while the wheel is still growing in,
  // must get the PDF (the click waits for the page to settle), not "PDF export failed".
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), app.getByRole("button", { name: "Download PDF" }).click()]);
  const file = path.join(OUT, dl.suggestedFilename());
  await dl.saveAs(file);
  const buf = fs.readFileSync(file);
  check(dl.suggestedFilename() === "Priya Shah strengths summary.pdf", `person PDF name (${dl.suggestedFilename()})`);
  check(buf.subarray(0, 5).toString() === "%PDF-" && buf.length > 20000, `person PDF valid (${buf.length} bytes)`);
  const person = pdfContent(buf);
  check(person.ok, `person PDF shows the page, not a flat colour (${person.note})`);
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Party" }).click();
  await partyReady(app);
  await settled(page);
  const [dl2] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), app.getByRole("button", { name: "Download PDF" }).click()]);
  const file2 = path.join(OUT, dl2.suggestedFilename());
  await dl2.saveAs(file2);
  const buf2 = fs.readFileSync(file2);
  check(dl2.suggestedFilename() === "Leader's Playbook org overview.pdf", `team PDF name (${dl2.suggestedFilename()})`);
  check(buf2.subarray(0, 5).toString() === "%PDF-" && buf2.length > 20000, `team PDF valid (${buf2.length} bytes)`);
  const team = pdfContent(buf2);
  check(team.ok, `team PDF shows the page, not a flat colour (${team.note})`);
  check(!(await app.getByText("PDF export failed.").count()), "no PDF export error shown");
});

await step("Email a person their summary with the PDF attached", async () => {
  const { app, page } = main;
  await app.getByRole("table", { name: /CliftonStrengths rank/ }).getByRole("link", { name: "Priya Shah" }).click();
  await app.getByRole("heading", { name: "Priya Shah", level: 1 }).waitFor({ timeout: LOAD_MS });
  await settled(page);
  await app.getByRole("button", { name: "Email Priya" }).click();
  const dlg = app.getByRole("dialog", { name: /Email Priya their summary/ });
  await dlg.waitFor();
  check((await dlg.getByLabel("To", { exact: true }).inputValue()) === "priya.shah@contoso.com", "To prefilled from plan");
  await dlg.getByLabel("To", { exact: true }).fill("priya.shah@contoso.com; nope");
  await dlg.getByRole("button", { name: "Send" }).click();
  check(await dlg.getByText(/Not a valid email address: nope/).isVisible(), "invalid recipient blocked");
  check((await state(page)).emails.length === 0, "nothing sent while invalid");
  await dlg.getByLabel("To", { exact: true }).fill("priya.shah@contoso.com");
  await dlg.getByLabel("Cc", { exact: true }).fill("manager@contoso.com");
  await dlg.getByRole("button", { name: "Send" }).click();
  await app.getByText("Email sent to priya.shah@contoso.com").waitFor({ timeout: 60000 });
  const s = await state(page);
  const m = s.emails[0];
  check(m && m.To === "priya.shah@contoso.com" && m.Cc === "manager@contoso.com", "To/Cc sent");
  check(m && m.Subject === "Priya, your CliftonStrengths development summary", "subject sent");
  check(m && m.Body.includes("Priya Shah · CliftonStrengths summary") && m.Body.includes("Signature themes"), "body has summary");
  check(m && m.Body.includes("&lt;b&gt;&amp; more&lt;/b&gt;") && !m.Body.includes("<b>& more</b>"), "user text HTML-escaped in email");
  const att = m && m.Attachments && m.Attachments[0];
  check(att && att.Name === "Priya Shah strengths summary.pdf", "PDF attached by name");
  const sent = att ? Buffer.from(att.ContentBytes, "base64") : Buffer.alloc(0);
  check(sent.subarray(0, 5).toString() === "%PDF-", "attachment is a real PDF");
  const sentContent = pdfContent(sent);
  check(sentContent.ok, `emailed PDF shows the page, not a flat colour (${sentContent.note})`);
  fs.writeFileSync(path.join(OUT, "email-person.html"), m ? m.Body : "");
});

await step("Email without attachment, team email, and send failure", async () => {
  const { app, page } = main;
  await app.getByRole("button", { name: "Email Priya" }).click();
  let dlg = app.getByRole("dialog", { name: /Email Priya/ });
  await dlg.getByLabel(/Attach PDF/).click();
  await dlg.getByRole("button", { name: "Send" }).click();
  await waitFor(page, (x) => x.emails.length === 2, "second email");
  await dlg.waitFor({ state: "detached", timeout: 10000 });
  let s = await state(page);
  check(s.emails.length === 2 && !s.emails[1].Attachments, "second email has no attachment");
  await app.getByRole("button", { name: "Email Priya" }).click();
  dlg = app.getByRole("dialog", { name: /Email Priya/ });
  await dlg.getByLabel("To", { exact: true }).fill("fail@contoso.com");
  await dlg.getByLabel(/Attach PDF/).click();
  await dlg.getByRole("button", { name: "Send" }).click();
  await dlg.getByRole("alert").waitFor({ timeout: 20000 });
  check(/Couldn't load data from Outlook|Outlook/.test(await dlg.getByRole("alert").innerText()), "send failure shown in dialog");
  check(await dlg.isVisible(), "dialog stays open after failure");
  await dlg.getByRole("button", { name: "Cancel" }).click();
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Party" }).click();
  await app.getByRole("button", { name: "Email party" }).click();
  dlg = app.getByRole("dialog", { name: /Email the party overview/ });
  const teamTo = await dlg.getByLabel("To", { exact: true }).inputValue();
  check(["avery.brooks", "priya.shah", "marcus.lee", "elena.ruiz@"].every((x) => teamTo.includes(x)) && !teamTo.includes("ortega"), `team To filled from Entra ID (${teamTo})`);
  await dlg.getByLabel("To", { exact: true }).fill("team@contoso.com");
  await dlg.getByRole("button", { name: "Send" }).click();
  await waitFor(page, (x) => x.emails.length === 3, "team email");
  await app.getByText("Email sent to team@contoso.com").waitFor({ timeout: 10000 });
  s = await state(page);
  const t = s.emails[s.emails.length - 1];
  check(t.To === "team@contoso.com" && t.Body.includes("Team strengths summary") && t.Attachments?.[0]?.Name === "Leader's Playbook org overview.pdf", "team email with team PDF");
  const teamSent = pdfContent(Buffer.from(t.Attachments?.[0]?.ContentBytes ?? "", "base64"));
  check(teamSent.ok, `emailed team PDF shows the page, not a flat colour (${teamSent.note})`);
  fs.writeFileSync(path.join(OUT, "email-team.html"), t.Body);
});

await step("Built-in agent: chat, conversation continuity, live roster refresh", async () => {
  const { app, page } = main;
  await app.getByRole("button", { name: "Ask Gestalt", exact: true }).click();
  const sheet = app.getByRole("dialog", { name: /Gestalt/ });
  await sheet.waitFor();
  await sheet.getByRole("button", { name: "Show the party roster" }).click();
  await sheet.getByText("Want pairing ideas next?").waitFor({ timeout: 20000 });
  check(await sheet.locator("li strong", { hasText: "Avery Brooks" }).isVisible(), "agent markdown rendered (list + bold)");
  await sheet.getByRole("textbox", { name: /Message Gestalt/ }).fill("Add Taylor Reed: Maximizer, Significance, Self-Assurance, Competition, Futuristic");
  await sheet.getByRole("button", { name: "Send message" }).click();
  await sheet.getByText(/Added/).waitFor({ timeout: 20000 });
  const s = await state(page);
  check(s.agent.length === 2, "two agent calls");
  check(s.agent[0].conversation === null && s.agent[1].conversation === "conv-123", "conversation id carried to follow-up");
  check(s.agent[0].copilot.includes(GESTALT_TEST.schema), "calls the agent this organization named in gestalt.config.json");
  check(s.agent[0].body && s.agent[0].body.notificationUrl, "sync placeholder URL sent");
  check(s.agent[0].body && typeof s.agent[0].body.locale === "string", "locale sent");
  await app.getByRole("button", { name: "Close" }).click();
  await app.getByRole("link", { name: "Taylor Reed" }).first().waitFor({ timeout: 15000 });
  check(true, "roster refreshed with the agent's change (Taylor Reed appears)");
  await shot(page, "03-team-after-agent");
});

await step("Agent: contextual prompt from a person page and error bubble", async () => {
  const { app, page } = main;
  await app.getByRole("table", { name: /CliftonStrengths rank/ }).getByRole("link", { name: "Marcus Lee" }).click();
  await app.getByRole("heading", { name: "Marcus Lee", level: 1 }).waitFor({ timeout: LOAD_MS });
  await app.getByRole("button", { name: "Ask about Marcus" }).click();
  const sheet = app.getByRole("dialog", { name: /Gestalt/ });
  const box = sheet.getByRole("textbox", { name: /Message Gestalt/ });
  check((await box.inputValue()) === "How should I coach Marcus Lee based on their strengths?", "draft prefilled with person context");
  await sheet.getByRole("button", { name: "Send message" }).click();
  await waitFor(page, (x) => x.agent.some((a) => /coach Marcus Lee/.test(a.message)), "first agent call");
  await settled(page);
  await box.fill("please fail");
  await sheet.getByRole("button", { name: "Send message" }).click();
  await sheet.getByText(/Couldn.t reach Gestalt/).waitFor({ timeout: 20000 });
  check(true, "agent failure shown as an error bubble");
  await box.fill("notfound please");
  await sheet.getByRole("button", { name: "Send message" }).click();
  await sheet.getByRole("heading", { name: /Use Gestalt in Microsoft 365 Copilot/ }).waitFor({ timeout: 20000 });
  check(await sheet.getByText(/Microsoft Copilot harness/).first().isVisible(), "setup error explains harness/environment");
  await shot(page, "04-agent-panel");
  await sheet.getByRole("button", { name: "Try the agent again" }).click();
  await sheet.getByRole("button", { name: "Start a new conversation" }).click();
  check(await sheet.getByText("Suggested questions").isVisible(), "new conversation resets to suggestions");
  await app.getByRole("button", { name: "Close" }).click();
});

await step("Refresh failure keeps the last roster visible", async () => {
  const { app, page } = main;
  await page.evaluate(() => (window.__e2e.fail.roster = true));
  await app.getByRole("button", { name: "Refresh" }).click();
  await app.getByText(/Couldn't refresh the roster from OneDrive/).waitFor({ timeout: 20000 });
  check(await app.getByRole("heading", { name: "Marcus Lee", level: 1 }).isVisible(), "page content still shown");
  await page.evaluate(() => (window.__e2e.fail.roster = false));
  await main.ctx.close();
});
}
