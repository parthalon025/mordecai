// Runs under every company file.
// This week and Lead this week (src/lib/this-week.ts), at the module's interface: who the weekly lists cover (the
// people on screen minus the Manager's own Profile, when one is known) and folding a Crawler's many rows into one.
// Across Party sizes, Top 5, All 34 and mixed Profiles, with the Manager first, last, alone or not known, in an
// Alliance, a Boss Rooms row and a Loot box; on the company's default Skin.
import { FOLD_AT, leadCounts, thisWeek, weeklyScope, type WeekItem } from "@/lib/this-week";
import { bossMoves, bossWeekItems } from "@/lib/boss-integrations";
import { lootView, type LootBox } from "@/lib/loot";
import { teamMcc } from "@/lib/leadership";
import { performanceConversation } from "@/lib/company-model";
import type { DevelopmentPlan } from "@/lib/development";
import type { GapPlan } from "@/lib/boss-engine";
import type { PersonNotes } from "@/lib/manager-notes";
import { firstName, type Pairing, type Person } from "@/lib/roster";
import { SIZES, done, mk, ok, party, plan, scan } from "./lib/shapes";
import { bySkin, onCompanySkin } from "./lib/skin";

onCompanySkin();

const TODAY = "2026-10-15";
const notesOf = (extra: Partial<PersonNotes> = {}): PersonNotes => ({ notes: [], recognitions: [], readiness: null, path: null, log: [], ...extra });
const note = (date: string, followUps: string[] = []) => ({ id: date, date, talked: "Caught up", quest: "", followUps: followUps.map((text, i) => ({ id: `${date}-${i}`, text, done: false })) });
const rec = (date: string) => ({ id: date, date, how: "Thanks in the review" });
const key = (p: Person) => p.name.toLowerCase(); // name-ok: the notes file's key for a fixture Crawler
const ids = (rows: WeekItem[]) => rows.map((r) => r.id).join("|");

/** A Boss Rooms readiness row about one Crawler, as bossWeekItems writes it. */
const readiness = (name: string): WeekItem => ({ id: `brd-${name}`, kind: "boss-readiness", priority: 1, person: name, title: `Check ${firstName(name)}'s readiness`, detail: "It went poorly.", to: "/x" });
/** A Party-wide Boss Rooms row. */
const reveal: WeekItem = { id: "br-s1", kind: "boss-reveal", priority: 0, title: 'Finish "Escalation"', detail: "Waiting.", to: "/boss/s1" };

/** Everything a weekly list names: row people and names, and the Performance season's names. */
/** What a row says on screen (its link is a route, not words). */
const words = (rows: WeekItem[]) => rows.map((r) => ({ title: r.title, detail: r.detail }));
const named = (rows: WeekItem[]) => rows.flatMap((r) => [...(r.person ? [r.person] : []), ...(r.names ?? [])]);

/* ---------- Who the weekly lists cover ---------- */
let views = 0;
for (let trial = 0; trial < 12; trial++)
  for (const size of SIZES) {
    const mix = (["top5", "all34", "mixed"] as const)[trial % 3]!;
    const people = party(trial, size, mix);
    const pairings: Pairing[] = people.length >= 2 ? [{ key: "m", names: [people[0]!.name, people[1]!.name], date: "2026-05-01", status: "active", checkIn: "", endedOn: "" }] : [];
    const plans = people.map((p, i) => plan(p.name, i));
    const notes = Object.fromEntries(people.map((p, i) => [key(p), notesOf({ notes: i % 3 ? [note(["2026-10-10", "2026-08-01"][i % 2]!, i % 2 ? ["Send the deck"] : [])] : [], recognitions: i % 4 ? [rec("2026-07-01")] : [] })]));
    const duels = Object.fromEntries(people.filter((_, i) => i % 2).map((p) => [p.name, { last: "2026-09-01T15:00:00Z", next: "2026-10-16T15:00:00Z" }]));
    const boss = people.map((p) => readiness(p.name)).concat(reveal);
    const extras = (me?: Person) => ({ duels, connect: { daysLeft: 10, needPrep: people.map((p) => p.name) }, loot: { fresh: 2, legendary: 1 }, boss, me });
    const before = thisWeek(people, pairings, plans, notes, TODAY, extras());
    const counts = leadCounts(people, plans, notes, duels, TODAY);
    // No Manager Profile known: the same as before; nor when the Profile isn't on screen.
    ok(ids(thisWeek(people, pairings, plans, notes, TODAY, extras(mk(9999, 5)))) === ids(before), `nobody left out when the Manager isn't on screen [${mix} ${size}]`);
    ok(JSON.stringify(leadCounts(people, plans, notes, duels, TODAY, undefined)) === JSON.stringify(counts), `Lead this week unchanged with no Manager Profile [${mix} ${size}]`);
    ok(named(before).filter((n) => people.some((p) => p.name === n)).length > 0 || size === 0, `everyone is listed with no Manager Profile [${mix} ${size}]`);
    if (!size) continue;
    for (const at of [0, size - 1]) {
      const me = people[at]!;
      const tag = `[${mix} ${size}, Manager ${at ? "last" : "first"}]`;
      const scope = weeklyScope(people, me);
      ok(scope.people.length === size - 1 && !scope.people.includes(me) && !scope.covers(me.name) && scope.isManager(me.name), `the scope leaves the Manager out ${tag}`);
      ok(people.filter((p) => p !== me).every((p) => scope.covers(p.name) && !scope.isManager(p.name)), `the scope covers everyone else ${tag}`);
      ok(!scope.covers("Someone Not On Screen"), `the scope covers only the people on screen ${tag}`);
      const rows = thisWeek(people, pairings, plans, notes, TODAY, extras(me));
      views++;
      scan(words(rows), `this week ${tag}`);
      ok(!named(rows).includes(me.name), `no row names the Manager ${tag}`);
      ok(!rows.some((r) => r.id.endsWith(`-${me.name}`)), `no row is about the Manager ${tag}`);
      // Everyone else keeps their rows: what the list without the Manager on screen gives, folded the same.
      const others = people.filter((p) => p !== me);
      const without = thisWeek(others, pairings.filter((h) => !h.names.includes(me.name)), plans, notes, TODAY, { ...extras(), boss: boss.filter((b) => b.person !== me.name), connect: { daysLeft: 10, needPrep: others.map((p) => p.name) } });
      ok(ids(rows) === ids(without), `everyone else listed as before ${tag}`);
      const season = rows.find((r) => r.kind === "connect");
      if (!performanceConversation()) ok(!season, `no Performance season row without one in the company file ${tag}`);
      else if (size === 1) ok(!season, `no Performance season row about the Manager alone ${tag}`);
      else ok(!!season && season.names!.length === size - 1 && new RegExp(`prep ${size - 1} `).test(season.title), `the season row counts everyone else ${tag}`);
      const lead = leadCounts(people, plans, notes, duels, TODAY, me);
      ok(JSON.stringify(lead) === JSON.stringify(leadCounts(others, plans, notes, duels, TODAY)), `Lead this week counts everyone else ${tag}`);
      ok(!lead.needPathNames.includes(firstName(me.name)) || others.some((p) => firstName(p.name) === firstName(me.name)), `Lead this week never asks the Manager what they want next ${tag}`);
      const moves = teamMcc({ people: others, stage: "", ...lead });
      scan(moves, `lead this week ${tag}`);
      // A hand-typed spelling of the Manager's name (other case, extra spaces) is still the Manager.
      const typed = { ...me, name: `  ${me.name.toUpperCase().replace(" ", "   ")} ` };
      ok(ids(thisWeek(people, pairings, plans, notes, TODAY, extras(typed))) === ids(rows), `a hand-typed spelling still leaves the Manager out ${tag}`);
    }
  }
ok(views > 50, `views checked (${views})`);

/* ---------- The Manager alone ---------- */
{
  const me = mk(1, 5);
  const rows = thisWeek([me], [], [], { [key(me)]: notesOf() }, TODAY, { me, boss: [readiness(me.name), reveal], connect: { daysLeft: 3, needPrep: [me.name] }, loot: { fresh: 0, legendary: 0 } });
  ok(ids(rows) === "br-s1", `the Manager alone: only Party-wide rows (${ids(rows)})`);
  ok(ids(thisWeek([me], [], [], { [key(me)]: notesOf() }, TODAY, { me })) === "", "the Manager alone, nothing Party-wide: all clear");
  ok(JSON.stringify(leadCounts([me], [], { [key(me)]: notesOf() }, {}, TODAY, me)) === JSON.stringify({ overdueQuests: 0, noQuest: 0, needOneOnOne: 0, needRecognition: 0, openFollowUps: 0, needPath: 0, needPathNames: [] }), "the Manager alone: zero counts");
}

/* ---------- Boss Rooms and Loot boxes use the same rule ---------- */
{
  const [me, a, b] = [mk(2, 34), mk(3, 34), mk(4, 34)] as [Person, Person, Person];
  const scope = weeklyScope([me, a, b], me);
  const gap = (mentors: string[], learners: string[]): GapPlan => ({ theme: "Strategic", domain: "Strategic Thinking", mentors, learners: learners.map((name) => ({ name, rank: 20, want: null })), needFullReport: [], battle: "" });
  const pair = bossMoves([], [gap([me.name, b.name], [a.name])], scope.covers).coach.join(" ");
  ok(pair.startsWith(`Pair ${firstName(b.name)} with ${firstName(a.name)}`), `a mentor other than the Manager when one fits (${pair})`);
  const alone = bossMoves([], [gap([me.name], [me.name])], scope.covers);
  ok(!JSON.stringify(alone).includes(firstName(me.name)), `no move pairs the Manager with themselves (${JSON.stringify(alone)})`);
  const gaps = bossWeekItems([], [], [gap([me.name, b.name], [a.name])], [], TODAY, scope.covers, () => "", scope.isManager);
  ok(gaps.length === 1 && !gaps[0]!.detail.includes(firstName(me.name)) && gaps[0]!.detail.includes(`${firstName(b.name)} could mentor`), `a growth-gap row names a mentor other than the Manager (${gaps[0]?.detail})`);
  ok(bossWeekItems([], [], [gap([b.name], [me.name])], [], TODAY, scope.covers, () => "", scope.isManager).length === 0, "a growth-gap row about the Manager alone stays out");
  // A mentor is picked among the people the lists cover: one off screen is never named.
  const elsewhere = gap(["Someone Elsewhere"], [a.name]);
  const far = bossWeekItems([], [], [elsewhere], [], TODAY, scope.covers, () => "", scope.isManager);
  ok(far.length === 1 && !far[0]!.detail.includes("could mentor"), `no mentor named from off screen (${far[0]?.detail})`);
  ok(!JSON.stringify(bossMoves([], [elsewhere], scope.covers)).includes("Someone"), "no move pairs a Crawler with someone off screen");
  const box = (id: string, about: string[]): LootBox => ({ id, created: "2026-10-01", about, kind: "quest", title: "A box", text: "Try it.", themes: [], principle: "", rarity: "bronze" });
  const fresh = lootView([box("x1", [me.name]), box("x2", [a.name]), box("x3", [me.name, b.name]), box("x4", [])], {}, { lastDuel: () => "", lastRecognition: () => "" }, { inScope: scope.covers }).fresh;
  ok(fresh.map((x) => x.id).sort().join() === "x2,x3,x4", `the Loot box count leaves out a box about the Manager alone (${fresh.map((x) => x.id)})`);
}

/* ---------- Folding ---------- */
{
  ok(FOLD_AT === 3, "the fold threshold");
  const p = mk(5, 34);
  const q = mk(6, 34);
  const first = firstName(p.name);
  const fresh = notesOf({ notes: [note("2026-10-14")], recognitions: [rec("2026-10-14")] });
  const rowsFor = (n: PersonNotes, opts: { person?: Person; plans?: DevelopmentPlan[]; boss?: WeekItem[]; pairings?: Pairing[]; extra?: Person[] } = {}) => {
    const who = opts.person ?? p;
    const people = [who, ...(opts.extra ?? [])];
    return thisWeek(people, opts.pairings ?? [], opts.plans ?? [], Object.fromEntries(people.map((x) => [key(x), x === who ? n : fresh])), TODAY, { boss: opts.boss });
  };
  // Two rows stay two: recognize, set a Quest.
  const two = rowsFor(notesOf({ notes: [note("2026-10-14")] }));
  ok(ids(two) === `rc-${p.name}|nq-${p.name}`, `two rows stay two (${ids(two)})`);
  // Three rows fold into one: a Duel (1:1), recognition, a Quest.
  const three = rowsFor(notesOf());
  ok(three.length === 1 && three[0]!.kind === "folded" && three[0]!.count === 3, `three rows fold into one (${ids(three)})`);
  const f = three[0]!;
  ok(f.id === `fold-${p.name}` && f.person === p.name && !f.to && f.priority === 1, `the folded row is the Crawler's, links to their page, in the most urgent group (${JSON.stringify(f)})`);
  ok(f.title === `3 things for ${first}`, `folded title (${f.title})`);
  ok(f.detail === bySkin({ dungeon: "Log a duel (1:1) · Recognize · Set a quest", plain: "Log a 1:1 · Recognize · Set a growth goal" }), `folded detail lists the rows briefly (${f.detail})`);
  scan(words(three), "folded row");
  // Four rows (Top 5 only) fold into one that says four.
  const top5 = mk(7, 5);
  const four = rowsFor(notesOf(), { person: top5 });
  ok(four.length === 1 && four[0]!.count === 4 && four[0]!.title === `4 things for ${firstName(top5.name)}`, `four rows fold into one that says four (${four.map((r) => r.title)})`);
  ok(four[0]!.detail === bySkin({ dungeon: "Log a duel (1:1) · Recognize · Ask for their All 34 · Set a quest", plain: "Log a 1:1 · Recognize · Ask for their All 34 · Set a growth goal" }), `a Top 5 Profile's rows in the brief list, by urgency then title (${four[0]!.detail})`);
  // The folded row takes the most urgent priority, and lists the urgent one first.
  const overdue = rowsFor(notesOf(), { plans: [plan(p.name, 1, { status: "in-progress", goal: "Lead the review", checkIn: "2026-10-01" })] });
  ok(overdue.length === 1 && overdue[0]!.priority === 0 && overdue[0]!.count === 3, `an overdue Quest check-in folds into Do now (${JSON.stringify(overdue)})`);
  ok(overdue[0]!.detail.startsWith(bySkin({ dungeon: "Quest check-in overdue", plain: "Growth goal check-in overdue" })), `the urgent row comes first in the brief list (${overdue[0]!.detail})`);
  ok(!overdue[0]!.detail.includes("2026"), "the brief list carries no dates or note text");
  // A follow-up's text from the private notes never shows in a folded row.
  const follow = rowsFor(notesOf({ notes: [note("2026-09-01", ["Private: salary talk"])] }));
  ok(follow.length === 1 && !JSON.stringify(follow).includes("salary"), `a folded row never shows a follow-up's text (${JSON.stringify(follow)})`);
  // A Crawler's Boss Rooms readiness row folds with their own rows.
  const withBoss = rowsFor(notesOf({ notes: [note("2026-10-14")] }), { boss: [readiness(p.name), reveal] });
  ok(ids(withBoss) === `br-s1|fold-${p.name}` && withBoss[1]!.count === 3, `a readiness row folds with the Crawler's own rows; a Party-wide row stays (${ids(withBoss)})`);
  // Rows naming two people never fold: an Alliance row stays its own.
  const alliance: Pairing = { key: "pq", names: [p.name, q.name], date: "2026-01-01", status: "active", checkIn: "", endedOn: "" };
  const withAlliance = rowsFor(notesOf(), { pairings: [alliance], extra: [q] });
  ok(ids(withAlliance) === `fold-${p.name}|al-pq|nq-${q.name}` && withAlliance[0]!.count === 3, `an Alliance row is never folded, nor counted in a fold (${ids(withAlliance)})`);
  // The Performance season and Loot box rows never fold.
  const seasonRows = thisWeek([p], [], [], { [key(p)]: notesOf() }, TODAY, { connect: { daysLeft: 3, needPrep: [p.name] }, loot: { fresh: 1, legendary: 0 } });
  ok((!performanceConversation() || seasonRows.some((r) => r.kind === "connect")) && seasonRows.some((r) => r.kind === "loot") && seasonRows.some((r) => r.kind === "folded"), `season and loot rows stay their own (${ids(seasonRows)})`);
  // Sorted after folding: by urgency, then title.
  const mixed = thisWeek([p, q], [], [], { [key(p)]: notesOf(), [key(q)]: notesOf({ notes: [note("2026-10-14")] }) }, TODAY, { boss: [reveal] });
  const sorted = [...mixed].sort((a, b) => a.priority - b.priority || a.title.localeCompare(b.title));
  ok(ids(mixed) === ids(sorted), `rows sorted by urgency then title after folding (${ids(mixed)})`);
  // A new Party of eight opens to eight rows, one per person, each with its count.
  const eight = party(40, 8, "all34");
  const fresh8 = thisWeek(eight, [], [], Object.fromEntries(eight.map((x) => [key(x), notesOf()])), TODAY);
  ok(fresh8.length === 8 && fresh8.every((r) => r.kind === "folded" && r.count === 3), `a new Party of eight opens to eight rows (${fresh8.length})`);
  const forty = party(41, 40, "top5");
  const fresh40 = thisWeek(forty, [], [], Object.fromEntries(forty.map((x) => [key(x), notesOf()])), TODAY);
  ok(fresh40.length === 40 && new Set(fresh40.map((r) => r.person)).size === 40, `a Party of 40: one row per Crawler (${fresh40.length})`);
}

done("this-week");
