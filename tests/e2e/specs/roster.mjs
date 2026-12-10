export const covers = [
  "src/lib/party-data.ts",
  "src/lib/directory-team.ts",
  "src/lib/roster.ts",
  "src/lib/roster-write.ts",
  "src/lib/onedrive-json.ts",
  "src/lib/drive.ts",
  "src/lib/payload.ts",
  "src/lib/store.ts",
  "src/lib/connector-error.ts",
  "src/hooks/use-team-data.ts",
  "src/hooks/use-directory.ts",
  "src/lib/directory.ts",
  "src/lib/directory-cmr.ts",
  "src/components/strengths/with-roster.tsx",
  "src/components/states.tsx",
  "src/pages/home.tsx",
];

export async function steps({ step, check, open, partyReady, LOAD_MS }) {
for (const variant of ["raw", "json", "envelope"]) {
  await step(`Roster loads from OneDrive (${variant} file payload)`, async () => {
    const { ctx, app } = await open(`?variant=${variant}`);
    await partyReady(app);
    // In the page, not the top bar, whose page names are there (hidden below the wide breakpoint) on every link.
    check(await app.locator("main").getByText("Crawlers", { exact: true }).first().isVisible(), "Profiles stat visible");
    const rows = await app.getByRole("table", { name: /CliftonStrengths rank of every theme/ }).getByRole("row").count();
    check(rows === 2 + 4, `team grid has 4 people (rows=${rows})`);
    await ctx.close();
  });
}

await step("Reads a roster written by Gestalt (no ranks, single dominantDomain)", async () => {
  const g = await open("?variant=raw&gestaltFormat=1");
  const { app } = g;
  await partyReady(app);
  const rows = await app.getByRole("table", { name: /CliftonStrengths rank of every theme/ }).getByRole("row").count();
  check(rows === 2 + 4, `all 4 crawlers shown (rows=${rows})`);
  await app.getByRole("table", { name: /CliftonStrengths rank/ }).getByRole("link", { name: "Priya Shah" }).click();
  await app.getByRole("heading", { name: "Priya Shah", level: 1 }).waitFor({ timeout: LOAD_MS });
  check(await app.getByText("Woo", { exact: true }).first().isVisible(), "rank taken from theme order");
  check(await app.getByText("Influencing", { exact: true }).first().isVisible(), "dominant domain from dominantDomain");
  await g.ctx.close();
});

await step("First-load failure and empty roster states", async () => {
  const a = await open("?failRoster=1");
  await a.app.getByText(/Couldn't load data from OneDrive for Business/).waitFor({ timeout: 30000 });
  check(await a.app.getByRole("button", { name: "Try again" }).isVisible(), "retry offered");
  await a.ctx.close();
  const b = await open("?empty=1");
  await b.app.getByText("The party is empty").waitFor({ timeout: 20000 });
  check(await b.app.getByRole("button", { name: "Add your first crawler" }).isVisible(), "empty roster offers a first step");
  await b.ctx.close();
  const c = await open("?noRoster=1");
  await c.app.getByText("The party is empty").waitFor({ timeout: 20000 });
  check(!(await c.app.getByText(/Couldn't load data/).count()), "a new manager with no roster file sees onboarding, not an error");
  const bb = c;
  await bb.ctx.close();
});

await step("Entra ID: falls back to manager's team when you have no reports", async () => {
  const f = await open("?noReports=1");
  const cov = f.app.locator("section", { has: f.app.getByRole("heading", { name: /^Level/ }) });
  await cov.getByText("crawlers have a profile").waitFor({ timeout: 30000 });
  check(/Lee Chen's party/.test(await cov.getByRole("heading", { name: /^Level/ }).innerText()), "label names the manager's party");
  check(/4\s*of 7/.test((await cov.innerText()).replace(/\n/g, " ")), "peers plus me counted (4 of 7)");
  await f.ctx.close();
});
}
