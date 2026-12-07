// Runs under every company file.
// Party overview view model across party sizes 0/1/many, Top 5, All 34, guilds and directory shapes.
import * as O from "@/lib/party-overview";
import { DOMAINS, THEME_DOMAIN, isPartialProfile, type Person } from "@/lib/roster";
import { literal } from "./lib/company";
import { LG_COLS, MD_COLS, gridCols } from "@/lib/layout";
import type { Guild } from "@/lib/guilds";
import type { DirectoryTeam } from "@/lib/directory-team";
import type { DirectoryPerson, OrgMember, Resolution } from "@/lib/directory";
import { SIZES, done, ok, party, plan, scan, scanDraft } from "./lib/shapes";
import { inSkin, plainUnderTestCompany } from "./lib/plain";

plainUnderTestCompany();

const dp = (i: number, name: string): DirectoryPerson => ({ id: `id${i}`, displayName: name, givenName: name, mail: i % 3 ? `p${i}@contoso.com` : "", jobTitle: i % 2 ? "Engineer" : "", department: "", office: "" });

let views = 0;
for (let trial = 0; trial < 30; trial++)
  for (const size of SIZES) {
    const mix = (["top5", "all34", "mixed"] as const)[trial % 3]!;
    const people = party(trial, size, mix);
    const tag = `[${mix} ${size}]`;
    views++;
    const guilds: Guild[] = Array.from({ length: trial % 5 }, (_, g) => ({ key: g % 2 ? `org:id${g}` : `tag:${g}`, kind: g % 2 ? "org" : "tag", name: `Northwind ${g}`, members: people.filter((_, i) => i % (g + 2) === 0).map((p) => p.name), stage: "", badge: "", lead: `Lead ${g}` }));

    const bal = O.domainBalance(people);
    scan(bal, `balance${tag}`, { skip: ["d"] });
    ok(bal.length === DOMAINS.length, `balance: every domain${tag}`);
    const top5Total = people.reduce((n, p) => n + p.themes.filter((t) => t.rank <= 5).length, 0);
    ok(bal.reduce((n, r) => n + r.total, 0) === top5Total, `balance counts every Top-5 theme${tag}`);
    ok(top5Total === 0 ? bal.every((r) => r.pct === 0) : Math.abs(bal.reduce((n, r) => n + r.pct, 0) - 100) < 1e-9, `balance shares sum to 100%${tag}`);
    ok(bal.every((r) => (r.total === 0) === (r.leaders.length === 0)), `leaders exactly when the domain shows up${tag}`);

    const groups = O.guildGroups(people, guilds);
    scan(groups.map((g) => [g.key, g.label, g.members.length]), `groups${tag}`);
    ok(groups.every((g) => g.members.length > 0), `no empty groups${tag}`);
    ok(people.every((p) => groups.some((g) => g.members.includes(p))), `everyone grouped${tag}`);
    if (size === 0) ok(groups.length === 0, `no groups for an empty party${tag}`);
    for (let n = 0; n <= guilds.length; n++) {
      const mg = O.memberGuilds(guilds.slice(0, n));
      scan(mg, `memberGuilds${tag}`, { skip: ["shown"] });
      ok(mg.shown.length === Math.min(n, O.BADGES_SHOWN) && mg.more === Math.max(0, n - O.BADGES_SHOWN), `badges: up to three then +N (${n})`);
      ok(mg.srText.startsWith(n === 1 ? inSkin({ dungeon: "(guild:", plain: "(group:" }) : inSkin({ dungeon: "(guilds:", plain: "(groups:" })), `badge label agrees (${n})`);
    }

    const rows = O.commonStrengths(people);
    scan(rows, `common${tag}`, { skip: ["domain"] });
    ok(rows.every((r, i) => i === 0 || rows[i - 1]!.total >= r.total), `common sorted by count${tag}`);
    ok(rows.reduce((n, r) => n + r.total, 0) === people.reduce((n, p) => n + p.themes.filter((t) => t.rank <= 10).length, 0), `common counts every top-10 theme${tag}`);
    ok(rows.every((r) => r.top5 + r.top10 <= size), `common counts ≤ party${tag}`);

    const plans = [...people.flatMap((p, i) => (i % 4 === 3 ? [] : [plan(p.name, i + trial)])), plan("Someone else", 1)];
    const stats = O.questStats(plans);
    ok(Number.isFinite(stats.active) && stats.active <= plans.length && stats.overdue <= plans.length, `quest stats${tag}`);
    const log = O.questLog(plans, people);
    scan(log.map((g) => [g.keyResult, g.doneLabel, g.plans.map(O.questLine)]), `quests${tag}`);
    ok(log.reduce((n, g) => n + g.plans.length, 0) === plans.filter((p) => people.some((x) => x.name === p.person)).length, `quest log: party only, each once${tag}`);
    ok(log.findIndex((g) => g.keyResult === "") === -1 || log[log.length - 1]!.keyResult === "", `no key result last${tag}`);
    ok(log.every((g) => g.done <= g.plans.length), `done ≤ quests${tag}`);
    if (size === 0) ok(log.length === 0, `empty party: empty quest log${tag}`);

    const members = Array.from({ length: (trial % 4) * 3 }, (_, i) => (i < size && i % 2 ? dp(i, people[i]!.name.toUpperCase()) : dp(i, `Other Person ${i}`)));
    const org: OrgMember[] = members.map((m, i) => ({ ...m, managerId: i % 3 ? "id0" : "me", depth: 1 + (i % 2), leadId: i % 2 ? "id1" : "id0" }));
    const teams: (DirectoryTeam | null)[] = [null, { source: "reports", ownerName: "Ada", members }, { source: "manager", ownerName: "Bo", members }, { source: "org", ownerName: "Ada", members: org, org, leads: members.slice(0, 2), truncated: true }];
    const resolved: (Resolution | undefined)[] = people.map((p, i) => (i % 3 === 0 ? { status: "found", person: dp(i, p.name) } : i % 3 === 1 ? { status: "not-found" } : undefined));
    for (const team of teams)
      for (const guild of [undefined, ...guilds]) {
        const c = O.partyCoverage(people, team, guild, resolved);
        scan({ ...c, members: c.members.length, covered: c.covered.length, missing: c.missing.length }, `coverage${tag}`);
        ok(c.covered.length + c.missing.length === c.members.length, `coverage splits members${tag}`);
        ok(c.pct >= 0 && c.pct <= 100 && (c.members.length || c.pct === 0), `coverage pct${tag}`);
        ok((c.scope === "") === !team, `coverage scope only with a party${tag}`);
        if (guild?.kind === "org" && team?.org) ok(c.scope === `${guild.lead}'s organization`, `org guild scope${tag}`);
        if (c.missing.length) {
          scanDraft(O.recruitEmail(c.missing.length, "Thanks,"), `recruit${tag}`);
          const og = O.orgMissing(c.missing, org, members.slice(0, 2));
          scan(og.map((g) => g.label), `org groups${tag}`);
          ok(og.reduce((n, g) => n + g.people.length, 0) === c.missing.length, `org groups cover the missing${tag}`);
          ok(og.findIndex((g) => g.key === "") <= 0, `direct reports first${tag}`);
        }
      }

    const partial = O.partialProfiles(people);
    ok(partial.every(isPartialProfile) && (mix !== "all34" || partial.length === 0), `partial profiles${tag}`);
    for (const m of [0, 1, 3]) scanDraft(O.askAll34Email(partial.length, m, "Thanks,\nAda"), `ask34${tag}`);
    const mail = O.partyMail(people, (n) => resolved[people.findIndex((p) => p.name === n)], plans);
    ok(mail.every(Boolean) && mail.length <= size, `party mail${tag}`);
    for (const g of [undefined, ...guilds]) {
      const e = O.overviewEmail(people, g, "Thanks,");
      scanDraft(e, `overview${tag}`);
      ok(e.description.startsWith(`${size} ${size === 1 ? "profile " : "profiles "}`), `overview count agrees${tag}`);
    }
  }
// Leadership principles in this Party: one column per Principle up to three, the Party's three strongest
// first, and a flat Principle with its carriers directly. Worked by hand from each company file:
// Kai has Command #1 = 4, Self-Assurance #2 = 3, Significance #3 = 3, Achiever #4 = 3;
// Ana has Focus #1 = 4, Achiever #2 = 3, Discipline #3 = 3.
{
  const crawler = (name: string, themes: string[]): Person => ({ name, consentDate: "yes", dominantDomains: [], themes: themes.map((theme, i) => ({ rank: i + 1, theme, domain: THEME_DOMAIN[theme]! })) });
  const kai = crawler("Kai Osei", ["Command", "Self-Assurance", "Significance", "Achiever"]);
  const ana = crawler("Ana Reyes", ["Focus", "Achiever", "Discipline"]);
  const v = O.partyPrinciples([kai, ana]);
  const col = (c: O.PrincipleColumn) =>
    `${c.label} ${c.pct}% [${c.strongestFor.join(", ")}] ` + (c.flat ? `carried by ${c.carriers.join(", ") || "-"}` : c.proficiencies.map((x) => `${x.label}: ${x.carriers.join(", ") || "-"}`).join("; "));
  const got = { columns: v.columns, first: v.first.map(col), rest: v.rest.map(col), lightest: v.lightest.label };
  const want = literal({
    microsoft: {
      columns: 3,
      first: [
        "Create clarity 30% [] Synthesize the complex: -; Ensure shared understanding: -; Define a course of action: Ana, Kai",
        "Generate energy 0% [] Inspire optimism, creativity and growth: -; Create an environment where everyone does their best work: -; Build parties stronger tomorrow than today: -",
        "Deliver success 70% [Kai, Ana] Drive innovation people love: Kai; Be boundary-less in seeking solutions: -; Tenaciously pursue the right outcomes: Ana, Kai",
      ],
      rest: [] as string[],
      lightest: "Generate energy",
    },
    "test-company": {
      columns: 3,
      first: [
        "Get results 48% [Ana] Follow through: Ana, Kai",
        "Speak plainly 37% [Kai] carried by Kai",
        "Set direction 15% [] Paint the picture: -; Choose what matters: Ana; Explain the why: -",
      ],
      rest: [
        "Grow people 0% [] Give useful feedback: -; Make room for everyone: -",
        "Serve customers 0% [] Listen to customers: -; Fix what's broken: -; Keep improving: -; Reach across groups: -",
      ],
      lightest: "Grow people",
    },
  });
  ok(JSON.stringify(got) === JSON.stringify(want), `party principles follow the company file (${JSON.stringify(got)})`);
}

console.log(`party overviews: ${views}`);
/* ---------- A row of columns leaves none empty ---------- */
// Up to four items take one column each; more wrap three to a row.
for (const [n, want] of [[1, ""], [2, "lg:grid-cols-2"], [3, "lg:grid-cols-3"], [4, "lg:grid-cols-4"], [5, "lg:grid-cols-3"], [16, "lg:grid-cols-3"]] as const)
  ok(gridCols(LG_COLS, n) === want, `${n} columns from the large breakpoint up: "${gridCols(LG_COLS, n)}", want "${want}"`);
ok(gridCols(MD_COLS, 4) === "md:grid-cols-2 lg:grid-cols-4", `four items from the medium breakpoint up: two, then four (got "${gridCols(MD_COLS, 4)}")`);

done("party-overview");
