// Every top-bar page opens. `--changed` always runs this.
export const covers = ["src/components/app-shell.tsx", "src/routes.tsx", "src/pages/**"];

export async function steps({ step, check, open, partyReady, navLabels }) {
await step("Smoke: every top-bar page opens", async () => {
  const { ctx, app } = await open("?variant=raw");
  await partyReady(app);
  const labels = await navLabels(app);
  check(labels.length >= 5, `top bar lists pages (${labels.join(", ")})`);
  const nav = app.getByRole("navigation", { name: "Main" });
  for (const label of labels) {
    await nav.getByRole("link", { name: label, exact: true }).click();
    const h1 = app.getByRole("heading", { level: 1 }).first();
    const ok = await h1.waitFor({ timeout: 15000 }).then(() => true, () => false);
    const text = ok ? await h1.innerText() : "";
    check(ok && !/not found|went wrong/i.test(text), `${label} opens (h1: ${text || "none"})`);
  }
  await ctx.close();
});
}
