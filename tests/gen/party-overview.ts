// Runs under every company file.
// Party overview view model across party sizes 0/1/many, Top 5, All 34, guilds and directory shapes.
import * as O from "@/lib/party-overview";
import { DOMAINS, THEME_DOMAIN, isPartialProfile, type Person } from "@/lib/roster";
import { BLIND_SPOT_SHARE, DOMINANT_SHARE } from "@/lib/coaching";
import { literal } from "./lib/company";
import { LG_COLS, MD_COLS, gridCols } from "@/lib/layout";
import type { Guild } from "@/lib/guilds";
import type { DirectoryTeam } from "@/lib/directory-team";
import type { DirectoryPerson, OrgMember, Resolution } from "@/lib/directory";
import { SIZES, done, ok, party, plan, scan, scanDraft } from "./lib/shapes";
import { bySkin, onCompanySkin } from "./lib/skin";

onCompanySkin();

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
      ok(mg.srText.startsWith(n === 1 ? bySkin({ dungeon: "(guild:", plain: "(group:" }) : bySkin({ dungeon: "(guilds:", plain: "(groups:" })), `badge label agrees (${n})`);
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

/* ---------- Party insights wait for three Profiles ---------- */
ok(O.INSIGHTS_MIN_PROFILES === 3, "Party insights start at three Profiles");
ok(BLIND_SPOT_SHARE === 0.15 && DOMINANT_SHARE === 0.35 && O.OVERLAP_SHARE === 0.5 && O.TOP_TEN === 10, "the shares the insights compare against keep their values");
const waitingSentence = (more: number) =>
  bySkin({
    dungeon: `Party insights start at 3 profiles. ${more === 1 ? "Add one more profile to see them." : `Add ${more} more profiles to see them.`}`,
    plain: `Org insights start at 3 profiles. ${more === 1 ? "Add one more profile to see them." : `Add ${more} more profiles to see them.`}`,
  });
for (let trial = 0; trial < 6; trial++)
  for (const size of [...SIZES, 4]) {
    const mix = (["top5", "all34", "mixed"] as const)[trial % 3]!;
    const people = party(trial + 70, size, mix);
    const tag = `[${mix} ${size}]`;
    const got = O.partyInsights(people, "");
    scan(got, `party insights${tag}`, { skip: ["d"] });
    if (size < O.INSIGHTS_MIN_PROFILES) {
      ok(got.state === "waiting", `waiting below three Profiles${tag}`);
      if (got.state !== "waiting") continue;
      ok(got.profiles === size && got.needed === 3 && got.more === 3 - size && got.more > 0, `waiting counts${tag}: ${JSON.stringify(got)}`);
      ok(got.sentence === waitingSentence(3 - size), `the waiting sentence${tag}: ${got.sentence}`);
    } else {
      ok(got.state === "ready", `ready from three Profiles${tag}`);
      if (got.state !== "ready") continue;
      ok(got.n === size && got.safety.length >= 1 && Object.keys(got.teaming).length === 3, `ready holds every block${tag}`);
      ok(got.overlaps.every((o) => o.c >= 2 && o.c / size >= 0.5), `overused strengths are shared by half or more${tag}`);
    }
  }
// A Profile counts when it holds a ranked theme: a hand-edited entry with none never counts.
{
  const [a, b] = party(80, 2, "top5") as [Person, Person];
  const empty: Person = { ...a, name: "Empty Entry", themes: [] };
  const got = O.partyInsights([a, b, empty], "");
  ok(got.state === "waiting" && got.profiles === 2 && got.more === 1, `an entry with no themes isn't a Profile (${JSON.stringify(got)})`);
  const mixed = O.partyInsights([...party(81, 2, "top5"), ...party(82, 1, "all34")], "");
  ok(mixed.state === "ready", "Top 5 and All 34 Profiles each count once");
}
// Worked example: four Profiles, every theme in their Top 5. Executing 7 of 20 (35%) and Strategic 8 of 20 (40%)
// dominate; Influencing 3 of 20 (exactly 15%) is not a blind spot, Relationship Building 2 of 20 (10%) is;
// Achiever is in half the Party's top 10.
{
  const person = (name: string, themes: string[]): Person => {
    const ranked = themes.map((theme, i) => ({ rank: i + 1, theme, domain: THEME_DOMAIN[theme]! }));
    return { name, themes: ranked, dominantDomains: [], consentDate: "" } as unknown as Person;
  };
  const four = [
    person("Ana Ito", ["Achiever", "Arranger", "Activator", "Analytical", "Context"]),
    person("Ben Ode", ["Achiever", "Belief", "Command", "Futuristic", "Ideation"]),
    person("Cy Park", ["Consistency", "Deliberative", "Communication", "Input", "Intellection"]),
    person("Di Ruiz", ["Discipline", "Adaptability", "Connectedness", "Learner", "Strategic"]),
  ];
  const got = O.partyInsights(four, "");
  ok(got.state === "ready", "four Profiles: ready");
  if (got.state === "ready") {
    ok(got.gaps.join() === "Relationship Building", `blind spot below 15%, not at it (${got.gaps})`);
    ok(got.pressured.join() === "Strategic Thinking,Executing", `dominant at 35% or more (${got.pressured})`);
    ok(JSON.stringify(got.overlaps.map((o) => [o.theme, o.c])) === '[["Achiever",2]]', `a theme in exactly half the Party is overused (${JSON.stringify(got.overlaps)})`);
    ok(got.missing.find((m) => m.d === "Relationship Building")!.themes.includes("Empathy") && !got.missing.some((m) => m.themes.includes("Achiever")), "themes no one has in their top 10");
    ok(Math.abs(got.share.Executing - 0.35) < 1e-9, "Executing share");
  }
  const three = O.partyInsights(four.slice(1), "");
  ok(three.state === "ready" && three.overlaps.length === 0, "three Profiles: a theme one of them has is not overused");
}

for (const [n, want] of [[1, ""], [2, "lg:grid-cols-2"], [3, "lg:grid-cols-3"], [4, "lg:grid-cols-4"], [5, "lg:grid-cols-3"], [16, "lg:grid-cols-3"]] as const)
  ok(gridCols(LG_COLS, n) === want, `${n} columns from the large breakpoint up: "${gridCols(LG_COLS, n)}", want "${want}"`);
ok(gridCols(MD_COLS, 4) === "md:grid-cols-2 lg:grid-cols-4", `four items from the medium breakpoint up: two, then four (got "${gridCols(MD_COLS, 4)}")`);

done("party-overview");
