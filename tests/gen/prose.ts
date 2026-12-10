// Runs under every company file.
// Runs under every Skin.
import { THEME_DOMAIN, DOMAINS, firstName, type Person, type RankedTheme, type Pairing, type Domain } from "@/lib/roster";
import { staffing, WORK_NEEDS, frictionBetween, newcomerFit, firstOneOnOneQuestions, allianceNextMove, exercises } from "@/lib/playbook";
import { campaign, campaignName, pathMoves } from "@/lib/paths";
import { connectPrep, keepRethink, coachingFlow, decisionCheck, expectationsFrame, leadColumns, leaderProfile, myTensions, prepWords, teamMcc, mccForPerson, COACHING_PURPOSES } from "@/lib/leadership";
import { guidingImpact } from "@/lib/boss-integrations";
import { campaignLog, connectReadiness, connectSeason } from "@/lib/campaign-log";
import { dominantDomains } from "@/lib/theme-parse";
import { thisWeek } from "@/lib/this-week";
import type { PersonNotes } from "@/lib/manager-notes";
import type { DevelopmentPlan } from "@/lib/development";
import { CIRCLE_IDS, UNDER_TEST_COMPANY, foreignParts, foreignWords, literal, without } from "./lib/company";
import { flexFor, pairPrinciples } from "@/lib/flex";
import { glossary, loop, ruleStack, welcome } from "@/lib/handbook-content";
import { FEATURES } from "@/lib/features";
import { circlesOfImpact } from "@/lib/company-model";
import { rulebookMarkdown } from "@/lib/rulebook";
import { bySkin, leakedWord, onCompanySkin } from "./lib/skin";
import { eachString } from "./lib/walk";

// The company file's default Skin: Dungeon under Microsoft's file, Plain under the test company's.
onCompanySkin();

const THEMES = Object.keys(THEME_DOMAIN);
let fails = 0, checks = 0;
const ok = (cond: boolean, what: string) => { checks++; if (!cond) { fails++; if (fails <= 30) console.log("✗", what); } };
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; } return b; };
const FIRST = ["Zoë", "José", "Anna", "Siobhan", "Ama", "Priyanka", "Kim", "Ola", "Mary-Jane", "Nguyễn", "Lars", "Fatima"];
function mk(i: number): Person {
  const len = [5, 10, 34][Math.floor(rnd() * 3)]!;
  const themes: RankedTheme[] = shuffle(THEMES).slice(0, len).map((t, k) => ({ rank: k + 1, theme: t, domain: THEME_DOMAIN[t]! }));
  return { name: `${FIRST[i % FIRST.length]} Test${i}`, themes, dominantDomains: dominantDomains(themes), consentDate: "2026-01-01" };
}
const rank = (p: Person, t: string) => p.themes.find((x) => x.theme === t)?.rank ?? 99;
// Grammar rules for any generated sentence, which also holds no other Skin's word.
const grammar = (s: string, where: string) => {
  ok(!/\b1 (crawlers|people|follow-ups|themes|days|quests|guilds)\b/.test(s), `plural "1 Xs" in ${where}: ${s}`);
  ok(!/\b([02-9]|\d{2,}) (crawler|follow-up|theme|day|quest|guild)\b(?![-\w])(?! check-ins)/.test(s), `missing plural in ${where}: ${s}`);
  ok(!/ {2,}| ,| \.|\.\.(?!\.)|\(\s*\)|undefined|NaN|\[object/.test(s), `punctuation/undefined in ${where}: ${s}`);
  ok(!foreignWords(s), `another company's model (${foreignWords(s)}) in ${where}: ${s}`);
  ok(!leakedWord(s), `another Skin's word (${leakedWord(s)}) in ${where}: ${s}`);
};
const walk = (o: unknown, where: string) => eachString(o, grammar, where, ["person", "fit", "a", "b"]);

for (let trial = 0; trial < 250; trial++) {
  const size = 1 + Math.floor(rnd() * 25);
  const people = Array.from({ length: size }, (_, i) => mk(trial * 40 + i));
  const pairings: Pairing[] = size > 2 ? [{ key: "k", names: [people[0]!.name, people[2]!.name], date: "2026-09-01", status: "active", checkIn: "", endedOn: "" }] : [];
  for (const p of people) {
    const top3 = p.themes.filter((t) => t.rank <= 3).map((t) => t.theme);
    // Connect prep names the person's real top 3 and real alliance partners
    const cp = connectPrep(p, pairings);
    walk(cp, "connectPrep");
    ok(cp.circles.map((c) => c.id).join() === CIRCLE_IDS.join(), `connect prep has the company file's circles for ${p.name}`);
    if (CIRCLE_IDS.length) {
      const ind = cp.circles[0]!.prompts[1]!;
      ok(top3.every((t) => ind.includes(t)), `connect prep top themes for ${p.name}`);
      const partner = pairings.find((h) => h.names.includes(p.name))?.names.find((n) => n !== p.name);
      const others0 = people.filter((x) => x.name !== p.name).map((x) => x.name);
      ok(partner ? cp.circles[1]!.prompts[0]!.includes(partner) : !others0.some((n) => cp.circles[1]!.prompts[0]!.includes(n)), `connect prep alliance partner for ${p.name}`);
      ok(cp.circles[1]!.prompts[0]!.includes(firstName(p.name)), `connect prep uses ${p.name}'s first name`);
    }
    // Keep/rethink cites only top-5 themes
    const kr = keepRethink(p);
    ok([...kr.keep, ...kr.rethink].every((k) => rank(p, k.theme) <= 5), `keep/rethink outside top 5 for ${p.name}`);
    // Coaching flow cites their #1 theme
    for (const c of COACHING_PURPOSES) {
      const f = coachingFlow(p, c.id);
      walk(f, "coaching");
      const s = f.steps.find((x) => x.title === "Use their strengths")!.lines[0]!;
      ok(s.includes(p.themes[0]!.theme), `coaching cites #1 theme for ${p.name}`);
    }
    // First duel questions cite rank-1 theme
    ok(firstOneOnOneQuestions(p).some((q) => q.includes(p.themes[0]!.theme)) && firstOneOnOneQuestions(p)[0]!.includes(firstName(p.name)), `first questions personalised for ${p.name}`);
    // Leader profile "comes naturally" themes are in their top 10
    const lp = leaderProfile(p);
    walk(lp, "leader");
    ok(lp.pillars.every((pl) => pl.natural.every((t) => rank(p, t) <= 10)), `leader natural themes top10 for ${p.name}`);
    ok(lp.overuse.every((o) => rank(p, o.theme) <= 3), `overuse themes top3 for ${p.name}`);
    // MCC "Aim <theme>" is their #1
    const m = mccForPerson(p, "capable", "x.");
    const aim = m.coach.find((l) => l.label?.startsWith("Aim "));
    ok(!aim || aim.label === `Aim ${p.themes[0]!.theme}`, `aim theme for ${p.name}`);
    walk(m, "mcc");
    // Newcomer facts
    const nf = newcomerFit(p, people);
    const others = people.filter((x) => x.name !== p.name);
    ok(nf.unique.every((u) => rank(p, u.theme) <= 10 && others.every((o) => rank(o, u.theme) > 10)), `newcomer unique themes for ${p.name}`);
    ok(nf.common.every((c) => others.filter((o) => rank(o, c.theme) <= 10).length === c.count), `newcomer shared counts for ${p.name}`);
    ok(nf.buddies.every((b) => b.why.every((w) => { const m2 = /^(\S+) \(#(\d+)\)$/.exec(w); return !m2 || rank(b.person, m2[1]!) === Number(m2[2]); })), `buddy ranks for ${p.name}`);
    walk(nf, "newcomer");
  }
  // Staffing: natural = Top 5, growth zone = 6-17
  for (const n of WORK_NEEDS.slice(0, 6)) {
    const st = staffing(people, [n.id]);
    ok(st.natural.every((f) => f.natural.every((t) => t.rank <= 5 && rank(f.person, t.theme) === t.rank && n.themes.includes(t.theme))), `staffing natural facts`);
    ok(st.stretch.every((f) => f.natural.length === 0 && f.growth.every((t) => t.rank >= 6 && t.rank <= 17)), `staffing stretch facts`);
  }
  // Friction cites each side's own themes
  if (size > 1) {
    const fr = frictionBetween(people[0]!, people[1]!);
    ok(fr.tensions.every((t) => rank(people[0]!, t.aTheme) <= 10 && rank(people[1]!, t.bTheme) <= 10), "friction sides");
    ok(fr.shared.every((t) => rank(people[0]!, t) <= 10 && rank(people[1]!, t) <= 10), "friction shared");
  }
  // Decision check: "team leads with" = the two most common lead domains
  const dc = decisionCheck(people);
  const counts = Object.fromEntries(DOMAINS.map((d) => [d, people.filter((p) => (p.dominantDomains[0] ?? p.themes[0]!.domain) === d).length])) as Record<Domain, number>;
  const maxc = Math.max(...Object.values(counts));
  ok(counts[dc.heavy[0]!] === maxc, "decision heavy domain is the most common");
  ok(dc.roles.every((r) => !r.person || r.themes.some((t) => rank(r.person!, t) <= 34)), "decision roles grounded in themes");
  // Team MCC counts read correctly at 0, 1 and many
  for (const n of [0, 1, 2, 7]) walk(teamMcc({ people, stage: "", overdueQuests: n, noQuest: n, needOneOnOne: n, needRecognition: n, openFollowUps: n }), `teamMcc(${n})`);
  // This week: counts, names and due phrasing
  const notes: Record<string, PersonNotes> = {};
  const plans: DevelopmentPlan[] = people.slice(0, 3).map((p, i) => ({ person: p.name, goal: "Ship the thing", leadTheme: p.themes[0]!.theme, approach: "", partner: "", email: "", keyResult: "", calendarEventId: "", calendarFor: "", calendarLink: "", checkIn: ["2026-10-22", "2026-10-23", "2026-10-25"][i]!, status: "in-progress", updatedAt: "" }));
  // The three with a Quest had a Duel (1:1) and recognition lately, so their check-in rows aren't folded away; the fourth has an open follow-up
  for (const p of people.slice(0, 3)) notes[p.name.toLowerCase()] = { notes: [{ id: "b", date: "2026-10-20", talked: "", quest: "", followUps: [] }], recognitions: [{ id: "r", date: "2026-10-20", how: "Thanks" }], readiness: null };
  if (people[3]) notes[people[3].name.toLowerCase()] = { notes: [{ id: "a", date: "2026-10-01", talked: "", quest: "", followUps: [{ id: "f", text: "Do X", done: false }] }], recognitions: [], readiness: null };
  const wk = thisWeek(people, pairings, plans, notes, "2026-10-22");
  for (const it of wk) {
    grammar(it.title + " " + it.detail, "thisWeek");
    if (it.person) ok(it.title.includes(firstName(it.person)), `this-week title names ${it.person}`);
  }
  if (size >= 3) {
    const good = wk.some((i) => i.detail === "Due today.") && wk.some((i) => i.detail === "Due tomorrow.") && wk.some((i) => i.detail === "Due in 3 days.");
    if (!good && fails < 3) console.log("WK", JSON.stringify(wk.filter((i) => i.kind.startsWith("quest")).map((i) => i.detail)));
    ok(good, "due phrasing today/tomorrow/in N days");
  }
  ok(!wk.some((i) => /1 open follow-ups/.test(i.title)), "1 open follow-up singular");
}
/* ---------- Optional parts: each company's own, and nothing for a part it lacks ---------- */
// Microsoft: Model · Coach · Care, Connect with a six-week Connect season, Solo · Assist · Combo, Microsoft CARES.
// The test company: no Manager expectations, no Circles of impact, a Growth review with four weeks of
// Review prep, an Employee assistance program. The walk below fails on any Microsoft word under it.
{
  const people = Array.from({ length: 4 }, (_, i) => mk(9100 + i));
  const x = { people, stage: "storming", overdueQuests: 1, noQuest: 2, needOneOnOne: 1, needRecognition: 2, openFollowUps: 3, needPath: 1 };
  const team = teamMcc(x);
  const cols = leadColumns<string>(team);
  ok(cols.map((c) => c.label).join("|") === literal({ microsoft: "Model|Coach|Care", "test-company": "This week" }), `Lead this week: a column per Manager expectation, or one neutral column (${cols.map((c) => c.label)})`);
  ok(cols.flatMap((c) => c.lines).length === team.model.length + team.coach.length + team.care.length, "Lead this week keeps every move");
  const program = literal({ microsoft: "Microsoft CARES", "test-company": "Employee assistance program" });
  ok(cols.some((c) => c.lines.includes(`Ask each ${bySkin({ dungeon: "crawler", plain: "person" })} "How are you doing, really?", and point anyone who's struggling to ${program}.`)), "Lead this week points to the company's program");
  ok(expectationsFrame() === literal({ microsoft: "Model · Coach · Care", "test-company": "" }), "the frame's name");
  const person = leadColumns<{ text: string }>(mccForPerson(people[0]!, "capable", "Quietly"));
  ok(person.map((c) => c.label).join("|") === literal({ microsoft: "Model|Coach|Care", "test-company": "This week" }), "Lead on a crawler: the same columns");
  const cp = connectPrep(people[0]!, []);
  ok(cp.circles.length === CIRCLE_IDS.length && cp.questions.length === 6, "prep has the company's circles, then its questions");
  const w = prepWords(people[0]!)!;
  ok(JSON.stringify([w.title, w.circles, w.emailSubject, w.emailSubtitle, w.footer]) === JSON.stringify(literal({
    microsoft: ["Connect prep", "three circles of impact", `Connect prep: ${people[0]!.name}`, "Three circles of impact", "Use alongside their own Connect. These prompts help you find evidence and ask good questions; they don't rate anyone. Recognition counts are private and stay out of the email."],
    "test-company": ["Growth review prep", "", `Growth review prep: ${people[0]!.name}`, "Prompts and questions", "Use alongside their own Growth review. These prompts help you find evidence and ask good questions; they don't rate anyone."],
  })), `prep words (${JSON.stringify(w)})`);
  const plans = [{ person: people[1]!.name, partner: people[0]!.name, leadTheme: "Woo", goal: "Grow Woo" }] as DevelopmentPlan[];
  ok(guidingImpact(people[0]!.name, plans, ["Woo"])?.text === literal({ microsoft: bySkin({ dungeon: `Mentoring ${firstName(people[1]!.name)} in Woo, a critical gap for the party (Assist).`, plain: `Mentoring ${firstName(people[1]!.name)} in Woo, a critical gap for the org (contributing to others' success).` }), "test-company": undefined }), "mentoring falls in the company's mentoring circle, or nowhere");
  const prose = JSON.stringify([team, person, cp, w, leaderProfile(people[0]!)]);
  ok(!foreignParts(prose), `no other company's optional part in leadership prose (${foreignParts(prose)})`);
  walk([team, person, cp, w], "optional parts prose");

  // Paths, campaigns, tensions, Battle exercises and alliance moves name the circles only when the company has them.
  const log = bySkin({ dungeon: "Keep a weekly log of Solo, Assist and Combo impact (all three circles of impact).", plain: "Keep a weekly log of impact in all three circles of impact." });
  const crossroads = pathMoves(people[0]!, "crossroads", 5).map((m) => m.text);
  ok(crossroads.includes(log) === !UNDER_TEST_COMPANY && crossroads.every((t) => t === log || !/weekly log/.test(t)), `the circles log among the crossroads moves (${crossroads})`);
  ok(campaign(people[0]!, "lead")[0]!.steps.includes(log) === !UNDER_TEST_COMPANY, "the circles log on a campaign's first floor");
  const round = exercises().find((e) => e.id === "circles");
  ok(JSON.stringify(round && [round.title, round.why, ...round.steps]) === JSON.stringify(literal({
    microsoft: bySkin({
      dungeon: [
        "Solo, Assist, Combo round",
        "Makes all three circles of impact visible, not only individual output.",
        "Each crawler names one Solo result (individual impact).",
        "Then one Assist (how they helped someone else succeed) and one Combo (work they built on).",
        "Thank the people named, and note the examples for Connects.",
      ],
      plain: [
        "Circles of impact round",
        "Makes all three circles of impact visible, not only individual output.",
        "Each person names one result of their own.",
        "Then one way they helped someone else succeed and one piece of someone else's work they built on.",
        "Thank the people named, and note the examples for Connects.",
      ],
    }),
    "test-company": undefined,
  })), `the circles round among the Battle exercises (${round?.title})`);
  const tension = myTensions({ ...people[0]!, themes: [{ rank: 1, theme: "Competition", domain: "Influencing" }] }).find((t) => t.label === "Your own impact vs. enabling others");
  ok(tension?.move === `Keep a credible personal contribution, and invest in reusable work, mentoring and others' success.${literal({ microsoft: bySkin({ dungeon: " Solo, Assist and Combo all count.", plain: " All three circles of impact count." }), "test-company": "" })}`, `the impact tension (${tension?.move})`);
  const day = (n: number) => new Date(Date.UTC(2026, 9, 22 - n)).toISOString().slice(0, 10);
  const established = allianceNextMove({ key: "k", names: ["A", "B"], date: day(90), status: "active", checkIn: "", endedOn: "" }, "2026-10-22");
  const long = allianceNextMove({ key: "k", names: ["A", "B"], date: day(200), status: "active", checkIn: "", endedOn: "" }, "2026-10-22");
  ok(established?.move === literal({
    microsoft: bySkin({
      dungeon: "Take on something bigger together, or have each teach the other a skill. Note each Combo (building on the other's work) for Connect.",
      plain: "Take on something bigger together, or have each teach the other a skill. Note each time one builds on the other's work for Connect.",
    }),
    "test-company": "Take on something bigger together, or have each teach the other a skill.",
  }), `established alliance move (${established?.move})`);
  ok(long?.move === literal({
    microsoft: bySkin({
      dungeon: "Celebrate what it achieved, credit the Assists both ways (how each helped the other succeed), and consider rotating partners.",
      plain: "Celebrate what it achieved, credit how each helped the other succeed, and consider rotating partners.",
    }),
    "test-company": "Celebrate what it achieved, credit how each helped the other succeed, and consider rotating partners.",
  }), `long-running alliance move (${long?.move})`);
}

/* ---------- The welcome screen names the company's own Principles ---------- */
{
  const w = welcome();
  walk(w, "welcome");
  ok(!foreignParts(JSON.stringify(w)), `the welcome screen names no other company's parts (${foreignParts(JSON.stringify(w))})`);
  const intro = literal({
    microsoft: bySkin({
      dungeon: "Mordecai reads your party's Gallup CliftonStrengths reports and fuses them with your company's leadership principles: create clarity, generate energy and deliver success, plus Model · Coach · Care. You get concrete moves for duels (1:1s), battles (meetings), pairings and growth.",
      plain: "Leader's Playbook reads your org's Gallup CliftonStrengths reports and fuses them with your company's leadership principles: create clarity, generate energy and deliver success, plus Model · Coach · Care. You get concrete moves for 1:1s, meetings, pairings and growth.",
    }),
    "test-company": "Leader's Playbook reads your org's Gallup CliftonStrengths reports and fuses them with your company's leadership principles: set direction, grow people, get results, speak plainly and serve customers. You get concrete moves for 1:1s, meetings, pairings and growth.",
  });
  ok(w.intro === intro, `the welcome names the company's Principles (got ${w.intro})`);
  ok(w.coach === literal({
    microsoft: bySkin({
      dungeon: "Duel prep (1:1), private notes, Solo, Assist and Combo recognition (the three circles of impact), and a path for what they want next, with a 90-day campaign.",
      plain: "1:1 prep, private notes, recognition across the three circles of impact, and a path for what they want next, with a 90-day plan.",
    }),
    "test-company": "1:1 prep, private notes, recognition, and a path for what they want next, with a 90-day plan.",
  }), `the welcome's coaching line follows the circles of impact (got ${w.coach})`);
}

/* ---------- Performance season, This week and the adventure log follow the Company model ---------- */
{
  // Microsoft: Connect, six weeks (42 days) of Connect season. The test company: Growth review, four weeks (28 days) of Review prep.
  const last = literal({ microsoft: "2026-12-04", "test-company": "2026-11-20" });
  ok(connectSeason(last, "", "2026-10-23").inSeason, `the last day in season is ${last}`);
  ok(!connectSeason(literal({ microsoft: "2026-12-05", "test-company": "2026-11-21" }), "", "2026-10-23").inSeason, "the day after is not");
  // Microsoft holds Connect twice a year; the test company its Growth review once a year. With no last date on file, the period starts one cycle before the next.
  const start = connectSeason("2026-12-01", "", "2026-10-23").periodStart;
  ok(start === literal({ microsoft: "2026-06-01", "test-company": "2025-12-01" }), `the period starts one cycle before the next conversation (got ${start})`);
  ok(connectSeason("2026-12-01", "2026-07-15", "2026-10-23").periodStart === "2026-07-15", "or at the last one, when it's on file");
  const P = (n: string): Person => ({ name: n, themes: [{ rank: 1, theme: "Woo", domain: "Influencing" }], dominantDomains: ["Influencing"], consentDate: "" });
  const w = thisWeek([P("Priya Shah"), P("Sam Lee")], [], [], {}, "2026-10-23", { connect: { daysLeft: 20, needPrep: ["Priya Shah", "Sam Lee"] } });
  const item = w.find((i) => i.kind === "connect");
  ok(item?.title === `${literal({ microsoft: "Connect", "test-company": "Growth review" })} in 20 days: prep 2 ${bySkin({ dungeon: "crawlers", plain: "people" })}`, `This week names the Performance conversation (${item?.title})`);
  const priya = mk(9400);
  const pairings: Pairing[] = [{ key: "a", names: [priya.name, "Ola 9"], date: "2026-08-01", status: "ended", checkIn: "", endedOn: "2026-10-01" }];
  const pn: PersonNotes = {
    notes: [{ id: "n1", date: "2026-10-20", talked: "Roadmap", quest: "", followUps: [] }], readiness: null, path: { id: "guide", date: "2026-10-05" },
    recognitions: [{ id: "r1", date: "2026-10-12", how: "Unblocked Marcus", circle: "assist" }, { id: "r2", date: "2026-04-02", how: "Old win" }],
    // What the app wrote when the quest started, in the Skin in use.
    log: [{ date: "2026-10-06", kind: "quest", text: `Not started: ${campaignName()}` }],
  };
  const r = connectReadiness(priya, pn, undefined, "2026-05-01", pairings);
  ok(r.gaps.join("; ") === literal({ microsoft: bySkin({ dungeon: "No Solo or Combo logged; No quest", plain: "No recognition for individual impact or building on others' work logged; No growth goal" }), "test-company": "No growth goal" }), `readiness gaps (${r.gaps.join("; ")})`);
  const adventures = campaignLog(priya, pn, pairings);
  walk(adventures.map((i) => [i.title, i.detail]), "adventure log");
  ok(!foreignParts(JSON.stringify(adventures)), `the adventure log names no other company's circles (${foreignParts(JSON.stringify(adventures))})`);
}
await without(["performanceConversation"], () => {
  ok(!connectSeason("2026-10-23", "", "2026-10-23").inSeason && !connectSeason("2026-10-24", "", "2026-10-23").inSeason, "no Performance conversation: never in season");
  const P = { name: "Priya Shah", themes: [{ rank: 1, theme: "Woo", domain: "Influencing" as const }], dominantDomains: ["Influencing" as const], consentDate: "" };
  ok(!thisWeek([P], [], [], {}, "2026-10-23", { connect: { daysLeft: 1, needPrep: ["Priya Shah"] } }).some((i) => i.kind === "connect"), "no Performance conversation: no This week item");
  ok(prepWords(mk(9200)) === null, "no Performance conversation: no prep to show");
});
await without(["supportReferral"], () => {
  const team = teamMcc({ people: [mk(9201)], stage: "", overdueQuests: 0, noQuest: 0, needOneOnOne: 0, needRecognition: 0, openFollowUps: 0 });
  ok(team.care.includes(`Ask each ${bySkin({ dungeon: "crawler", plain: "person" })} "How are you doing, really?", and listen before you fix.`), "no Support referral: Lead this week names no program");
});

/* ---------- The handbook and rulebook name only the parts the Company model has, under its names ---------- */
{
  const g = glossary();
  const season = g.find((x) => x.term === literal({ microsoft: "Connect season", "test-company": "Review prep" }));
  ok(season?.means === literal({
    microsoft: `The six weeks before your next Connect, when prep shows up on the ${bySkin({ dungeon: "Party", plain: "Org" })} page and in This week.`,
    "test-company": "The four weeks before your next Growth review, when prep shows up on the Org page and in This week.",
  }), `the Performance season in the handbook (${season?.means})`);
  ok(g.some((x) => x.term === bySkin({ dungeon: "Solo, Assist, Combo", plain: "Circles of impact" })) === !UNDER_TEST_COMPANY, "the handbook names circles of impact only when the company has them");
  ok(ruleStack().map((r) => r.items.join(", ")).join(" | ") === literal({
    microsoft: "Growth mindset, Customer obsessed, Diverse and inclusive, One Microsoft | Respect, Integrity, Accountability",
    "test-company": "Customers first, Say it straight, Leave it better | Candor, Care, Craft",
  }), `the rule stack holds the company's own culture and values (${ruleStack().map((r) => r.items.join(", ")).join(" | ")})`);
  const text = JSON.stringify([g, loop(), ruleStack()]);
  ok(!foreignParts(text) && !(UNDER_TEST_COMPANY && /six weeks/.test(text)), `the handbook never names another company's parts (${foreignParts(text)})`);
  const rb = rulebookMarkdown();
  ok(/## Model · Coach · Care \(what the manager adds\)/.test(rb) === !UNDER_TEST_COMPANY && /## Three circles of impact/.test(rb) === !UNDER_TEST_COMPANY, "the rulebook has Manager expectations and circles of impact only when the company has them");
}
await without(["cultureAndValues"], () => ok(ruleStack().length === 0, "no Culture and values: an empty rule stack"));

/* ---------- The handbook's loop links open the page they name, at the section their step is about ---------- */
// The sheet's sections, as the jump bar and the Lead and Grow links elsewhere (This week, Matchup, Loot boxes) write them.
const LOOP_SECTION: Record<string, string> = { "See how they lead": "/people#crawler-lead", "Grow them": "/people#crawler-grow", "Count every kind of impact": "/people#crawler-connect" };
const loopLinks = (where: string) => {
  const steps = loop();
  for (const st of steps) {
    const page = FEATURES.find((f) => f.path === st.to.split("#")[0]);
    ok(!!page && page.page === st.link, `${where}: "${st.title}" opens a page the app has and names it as the nav does (${st.to}, "${st.link}" vs "${page?.page}")`);
    const section = LOOP_SECTION[st.title];
    ok(section ? st.to === section : !st.to.includes("#"), `${where}: "${st.title}" opens ${section ?? "its page, with no section"} (${st.to})`);
  }
  ok(steps.some((x) => x.title === "See how they lead") && steps.some((x) => x.title === "Grow them"), `${where}: the loop leads and grows`);
  ok(steps.some((x) => x.title === "Count every kind of impact") === circlesOfImpact().length > 0, `${where}: the impact step only with circles of impact`);
};
loopLinks("loop");
await without(["performanceConversation"], () => loopLinks("loop with no Performance conversation"));
await without(["circlesOfImpact"], () => loopLinks("loop with no circles of impact"));

/* ---------- Worked examples: Principle prose follows the company file ---------- */
// Strongest principles worked by hand from each company file (weights #1 = 4, #2–5 = 3):
// Ana and Cara: Deliver success at Microsoft, Get results at the test company. Ben: Create clarity, Set direction.
{
  const crawler = (name: string, themes: string[]): Person => ({ name, themes: themes.map((theme, i) => ({ rank: i + 1, theme, domain: THEME_DOMAIN[theme]! })), dominantDomains: [], consentDate: "" });
  const ana = crawler("Ana Reyes", ["Focus", "Achiever", "Discipline"]);
  const ben = crawler("Ben Okafor", ["Strategic"]);
  const cara = crawler("Cara Lind", ["Achiever", "Discipline", "Focus"]);
  const same = flexFor(ana, cara).principles;
  ok(same === literal({
    microsoft: `You share a strongest principle: deliver success. Lean on others in the ${bySkin({ dungeon: "party", plain: "org" })} for the other two.`,
    "test-company": "You share a strongest principle: get results. Lean on others in the org for the other four.",
  }), `flex: a shared strongest principle counts the others (${same})`);
  const differ = flexFor(ana, ben).principles;
  ok(differ === literal({
    microsoft: "Your strongest principle is deliver success; Ben's is create clarity. Let them lead when that's what's needed.",
    "test-company": "Your strongest principle is get results; Ben's is set direction. Let them lead when that's what's needed.",
  }), `flex: two strongest principles (${differ})`);
  const pairSame = pairPrinciples(ana, cara);
  ok(pairSame === literal({
    microsoft: "Both have the same strongest principle, deliver success. Bring in someone who covers the other two.",
    "test-company": "Both have the same strongest principle, get results. Bring in someone who covers the other four.",
  }), `alliance: a shared strongest principle counts the others (${pairSame})`);
  const pairDiffer = pairPrinciples(ana, ben);
  ok(pairDiffer === literal({
    microsoft: `Ana's strongest principle is deliver success; Ben's is create clarity. Two of the three in one ${bySkin({ dungeon: "alliance", plain: "partnership" })}.`,
    "test-company": "Ana's strongest principle is get results; Ben's is set direction. Two of the five in one partnership.",
  }), `alliance: two strongest principles out of the model's count (${pairDiffer})`);
  const floor1 = campaign(ana, "lead")[0]!.steps[0]!;
  ok(floor1 === literal({
    microsoft: "Pick one important live outcome, and map it to create clarity, generate energy and deliver success.",
    "test-company": "Pick one important live outcome, and map it to set direction, grow people, get results, speak plainly and serve customers.",
  }), `campaign: floor 1 maps to every Principle (${floor1})`);
  const strongest = glossary().find((g) => g.term === "Strongest principle")!.means;
  ok(strongest === literal({
    microsoft: "Create clarity, generate energy or deliver success: the one their practices add up to most.",
    "test-company": "Set direction, grow people, get results, speak plainly or serve customers: the one their practices add up to most.",
  }), `handbook: Strongest principle names every Principle (${strongest})`);
  const lead = loop().find((l) => l.title === "See how they lead")!.text;
  ok(lead === literal({
    microsoft: `Leadership proficiencies: which of the nine leadership practices each ${bySkin({ dungeon: "crawler", plain: "person" })}'s strengths carry, no title needed.`,
    "test-company": "Leadership proficiencies: which of the ten leadership practices each person's strengths carry, no title needed.",
  }), `handbook: the count of practices (${lead})`);
  walk([same, differ, pairSame, pairDiffer], "worked examples");
  walk([floor1, strongest, lead], "worked examples");
}

console.log(`prose checks: ${checks}; failures: ${fails}`);
process.exit(fails ? 1 : 0);
