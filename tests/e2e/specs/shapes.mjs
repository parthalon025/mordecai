// Every report shape (1–34 themes, ties, unicode names, consent states) across every page.
import fs from "node:fs";
import path from "node:path";

export const covers = [
  "src/lib/ranks.ts",
  "src/lib/report-import.ts",
  "src/lib/report-sections.ts",
  "src/lib/theme-parse.ts",
  "src/lib/insights-store.ts",
  "src/lib/badge-image.ts",
  "src/lib/roster-write.ts",
  "src/components/strengths/profile-dialog.tsx",
  "src/lib/crawler-intake.ts",
  "src/components/strengths/person-insights.tsx",
  "src/components/strengths/team-insights.tsx",
  "src/components/strengths/crawler-depth.tsx",
  "src/pages/person.tsx",
  "src/pages/home.tsx",
  "src/pages/partnerships.tsx",
  "src/pages/tactics.tsx",
];

export async function steps({ step, check, open, partyReady, settled, HERE, LOAD_MS }) {
await step("Every report shape: all pages read correctly", async () => {
  const { app, page, ctx } = await open("?variant=raw&diverse=1");
  const errs = [];
  const BAD = [
    [/undefined|NaN|\[object|null\b/, "placeholder leaked"],
    [/\b1 (crawlers|people|themes|days|quests|follow-ups|guilds|members|teammates)\b/, "singular count with plural noun"],
    [/\bthemes 6–[1-5]\b/, "impossible theme range"],
    [/#0\b|#99\b|\bTop 0\b|\b0 of 0\b/, "impossible rank/count"],
    [/ {2,}\S| ,|\(\s*\)|\.\.(?!\.)/, "spacing/punctuation"],
    [/\b(\w+) \1\b(?<!\b(?:that|had|is|very|bye|no) \w+)/i, "doubled word"],
    [/(^|\. )[A-Z][\w-]+ (often show up|tend to )|\b\w+ and \w+ (often shows up|tends to )/, "subject-verb agreement"],
    [/^Model: Model\b|Care: Recharge:/, "repeated label"],
    [/\b(team|teams|teammates?|team's)\b|\bTeam(?!s\b)/, "says team instead of Party/Guild/Adventurer"],
  ];
  const FIXTURE_TEXT = fs.readFileSync(path.join(HERE, "harness.mjs"), "utf8").split("\n").filter((l) => l.includes("report-insights.json")).join("\n");
  const scanText = (where, text) => {
    if (/Overdue\s*\n\s*Next check-in/.test(text)) errs.push(`${where}: overdue quest says "Next check-in"`);
    for (const line of text.split("\n")) {
      for (const [re, why] of BAD) {
        if (!re.test(line)) continue;
        // Sentences quoted from a person's own imported report stay verbatim.
        if (why.startsWith("says team") && line.split(/[.\t]/).filter((x) => re.test(x)).every((x) => FIXTURE_TEXT.includes(x.replace(/^.*?: /, "").trim()))) continue;
        errs.push(`${where}: ${why}: "${line.trim().slice(0, 140)}"`);
      }
    }
  };
  const main = () => app.locator("main").innerText();
  await partyReady(app);
  await settled(page);
  scanText("Party", await main());
  const names = ["Zoë Nguyễn", "José García", "Anna van der Berg", "李 华", "Ama Mensah", "Siobhan O'Brien", "Priyanka Rao-Smith", "Ola", "Mary-Jane Watson Parker", "Kenji Watanabe"];
  for (const n of names) {
    await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Party" }).click();
    await partyReady(app);
    await app.getByRole("table", { name: /CliftonStrengths rank/ }).getByRole("link", { name: new RegExp("^" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first().click();
    await app.getByRole("heading", { name: n, level: 1 }).waitFor({ timeout: LOAD_MS });
    await app.getByRole("heading", { name: /Connect prep/ }).waitFor({ timeout: 15000 });
    const txt = await main();
    scanText(`Person ${n}`, txt);
    const count = (await app.getByRole("heading", { name: n, level: 1 }).count());
    if (count !== 1) errs.push(`Person ${n}: heading missing`);
  }
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Alliances" }).click();
  await app.getByRole("heading", { name: "Alliances", level: 1 }).waitFor({ timeout: LOAD_MS });
  await settled(page);
  scanText("Alliances", await main());
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Tactics" }).click();
  await app.getByRole("heading", { name: "Tactics" }).waitFor();
  for (const tab of ["Who should take this?", "Coaching", "Feedback", "Friction", "Decision check", "Change", "Care check", "New adventurer", "Your leadership"]) {
    await app.getByRole("tab", { name: tab }).click();
    await settled(page);
    if (tab === "Who should take this?") { await app.getByLabel("The work (optional)").fill("Fix the customer escalation backlog and present results"); await settled(page); }
    if (tab === "Friction") { await app.getByLabel("First adventurer").click(); await app.getByRole("option", { name: "Zoë Nguyễn" }).click(); await app.getByLabel("Second adventurer").click(); await app.getByRole("option", { name: "José García" }).click(); await settled(page); }
    if (tab === "Change") { await app.getByLabel("What's changing?").fill("Reorg under a new manager next quarter"); await settled(page); }
    if (tab === "Coaching" || tab === "Feedback" || tab === "New adventurer") {
      for (const n of ["Zoë Nguyễn", "José García", "Ola"]) {
        const picker = app.getByRole("tabpanel").getByLabel(tab === "New adventurer" ? "New adventurer" : "Who", { exact: true });
        await picker.click(); await app.getByRole("option", { name: n }).click(); await settled(page);
        scanText(`Tactics/${tab}/${n}`, await main());
      }
    }
    scanText(`Tactics/${tab}`, await main());
  }
  await app.getByRole("link", { name: /Handoff guide/ }).click();
  await app.getByRole("heading", { name: /How to lead/ }).waitFor();
  scanText("Handoff", await main());
  await app.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Guilds" }).click();
  await app.getByRole("heading", { name: "Guilds", level: 1 }).waitFor({ timeout: LOAD_MS });
  scanText("Guilds", await main());
  await app.getByRole("contentinfo").getByRole("link", { name: "Player's handbook" }).click();
  await app.getByRole("heading", { name: "Player's handbook", level: 1 }).waitFor({ timeout: LOAD_MS });
  scanText("Handbook", await main());
  const uniq = [...new Set(errs)];
  if (uniq.length) console.log("PROSE ISSUES\n" + uniq.slice(0, 40).join("\n"));
  check(uniq.length === 0, `every page reads correctly for every report shape (${uniq.length} issues)`);
  await ctx.close();
});
}
