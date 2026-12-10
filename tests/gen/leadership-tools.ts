// Runs under every company file.
// Runs under every Skin.
// Leadership tools (Coaching, Decision check, Care check, Your leadership, weekly self-check)
// across party sizes 0/1/many, Top 5, All 34 and mixed depths, plus worked examples with known answers.
import { COACHING_PURPOSES, type CoachingPurpose } from "@/lib/leadership";
import { careCheck, coachingPlan, decisionPlan, selfCheck, tickSelfCheck, yourLeadership } from "@/lib/leadership-tools";
import type { PersonNotes } from "@/lib/manager-notes";
import { DUEL_GAP_DAYS, RECOGNITION_GAP_DAYS, addDays } from "@/lib/day";
import type { Person } from "@/lib/roster";
import { SIZES, done, knowledge, ok, party, plan, roster, scan } from "./lib/shapes";
import { bySkin, onCompanySkin } from "./lib/skin";
import { foreignParts, literal, without } from "./lib/company";

onCompanySkin();
/** The coaching section of career directions, as each Skin titles it. */
const PATHS_TITLE = () => bySkin({ dungeon: "Paths to explore", plain: "Career directions to explore" });
const unique = (xs: string[]) => new Set(xs).size === xs.length;
const STEP_TITLES = ["Open", "Explore", "Use their strengths", "Commit", "Follow up"];
const ROLES = ["Devil's advocate", "People impact", "Long view", "Facts", "Closer"];
const PURPOSE_LABEL: Record<CoachingPurpose, string> = {
  develop: "Grow a skill or strength",
  stuck: "They're stuck on something",
  career: "Career and next steps",
  setback: "After a setback",
  stretch: "Taking on something bigger",
};
const STANCE_LABEL = { unset: "Ask first", new: "Show, then hand over", struggling: "Ask, then offer", capable: "Ask, don't tell", ready: "Let them struggle productively" } as const;
const TODAY = "2026-10-15";
// What each company file gives these tools, written out from the file.
const LENS_LABELS = literal({ microsoft: "Customer obsessed|Diverse and inclusive|One Microsoft|Growth mindset|Security and quality", "test-company": "Customers first|Say it straight|Leave it better" });
const EXPECTATION_LABELS = literal({ microsoft: "Model|Coach|Care", "test-company": "" });
const PRINCIPLE_NAMES = literal({ microsoft: /^(create clarity|generate energy|deliver success)$/, "test-company": /^(set direction|grow people|get results|speak plainly|serve customers)$/ });
const OTHER_PRINCIPLES = literal({ microsoft: "the other two principles", "test-company": "the other four principles" });
const emptyNotes = (extra: Partial<PersonNotes> = {}): PersonNotes => ({ notes: [], recognitions: [], readiness: null, path: null, log: [], ...extra });
const note = (date: string, talked = "Caught up") => ({ id: date, date, talked, quest: "", followUps: [] });
const rec = (date: string) => ({ id: date, date, how: "Thanks in the review" });

let views = 0;
for (let trial = 0; trial < 18; trial++) {
  for (const size of SIZES) {
    const mix = (["top5", "all34", "mixed"] as const)[trial % 3]!;
    const people = party(trial, size, mix);
    const r = roster(people, trial);
    const of = (p: Person) => knowledge(p, people.indexOf(p) + trial, r.pairingHistory);
    const me = trial % 2 && people.length ? people[0] : undefined;
    const tag = `[${mix} ${size}]`;

    // Coaching
    ok(coachingPlan(people, "Nobody", "develop", of, me) === null, `coaching: unknown person${tag}`);
    for (const p of people.slice(0, 5))
      for (const { id } of COACHING_PURPOSES) {
        const v = coachingPlan(people, p.name, id, of, me)!; views++;
        // Path moves come from the growth area (src/lib/paths.ts), also in the Skin's words.
        scan(v.sections.filter((s) => s.title !== PATHS_TITLE()), `coaching.sections${tag}`);
        scan({ setup: v.setup, known: v.known, stance: v.stance, ideas: v.ideas, steps: v.steps }, `coaching${tag}`);
        scan({ paths: v.sections.filter((s) => s.title === PATHS_TITLE()), careerLines: v.careerLines }, `coaching${tag}`);
        const titles = v.sections.map((s) => s.title);
        ok(unique(titles), `coaching: section titles unique${tag}`);
        ok(titles.slice(0, 3).join("|") === "Before you start|What you know going in|Your answer or their learning?", `coaching: opening sections in order${tag}`);
        ok(v.steps.map((s) => s.title).join("|") === STEP_TITLES.join("|"), `coaching: five steps in order${tag}`);
        ok(v.subtitle === PURPOSE_LABEL[id] && v.emailHeading === `Coaching conversation · ${p.name}`, `coaching: email heading${tag}`);
        ok(unique(v.known.map((l) => l.label)) && unique(v.careerLines.map((l) => l.text)) && unique(v.ideas.map((i) => i.text)), `coaching: list keys unique${tag}`);
        ok(v.steps.every((s) => unique(s.lines)), `coaching: step lines unique${tag}`);
        ok(v.ideas.length <= 3, `coaching: at most 3 ideas${tag}`);
        ok((v.careerLines.length > 0) === (id === "career") && titles.includes(PATHS_TITLE()) === (id === "career"), `coaching: paths only in a career talk${tag}`);
        if (id === "career") ok(!v.known.some((l) => l.label === "Their path"), `coaching: career talk doesn't repeat their path${tag}`);
        const k = of(p);
        ok(v.stance.label === STANCE_LABEL[k.readiness ?? "unset"], `coaching: stance from readiness${tag}`);
        if (id === "career") {
          if (k.path) ok(v.careerLines[0]!.label === "Their path" && v.careerLines.length > 1, `coaching: career uses their path${tag}`);
          else ok(v.careerLines[0]!.text.startsWith("Ask which kind of leadership") && v.careerLines.length === 4, `coaching: no path, three paths to explore${tag}`);
        }
        const top = p.themes.find((t) => t.rank === 1)?.theme;
        ok(v.steps[2]!.lines[0] === (top ? `How could ${top} help here? Where has it helped before?` : "Which of your strengths could help here?"), `coaching: strengths step names their top theme${tag}`);
        const flex = v.known.some((l) => l.label === "Flex");
        if (!me || me.name === p.name) ok(!flex, `coaching: no flex line about yourself or without you${tag}`);
        const sec = v.sections.find((s) => s.title === "Your answer or their learning?")!;
        ok(sec.lines[1]!.text === "Transfer judgment, not answers: after they decide, ask what made it the right call.", `coaching: transfer judgment${tag}`);
      }

    // Decision check
    for (const fast of [false, true]) {
      const v = decisionPlan(people, fast); views++;
      scan(v, `decision${tag}`);
      const leads = new Set(people.map((p) => p.dominantDomains[0] ?? p.themes[0]?.domain ?? "Strategic Thinking"));
      ok(v.heavy.length === Math.min(2, leads.size) && v.heavy.every((d) => leads.has(d)), `decision: up to two heavy domains${tag}`);
      ok(v.risks.length === 2 * v.heavy.length && v.risks.every((r) => r.counter.length > 0), `decision: two biases per heavy domain${tag}`);
      ok(unique(v.risks.map((r) => r.bias)), `decision: bias keys unique${tag}`);
      ok(v.roles.map((r) => r.role).join("|") === ROLES.join("|"), `decision: five roles in order${tag}`);
      const filled = v.roles.filter((r) => r.person);
      if (size === 0) ok(filled.length === 0, `decision: no one to give roles to${tag}`);
      if (mix === "all34" && size >= 5) ok(filled.length === 5 && unique(filled.map((r) => r.person!.name)), `decision: five different people in a full party${tag}`);
      ok(v.sections.map((s) => s.title).join("|") === ["Watch for", "Roles", fast ? "Under pressure" : "Before you decide", "Check it against"].join("|"), `decision: email sections${tag}`);
      ok(v.sections[1]!.lines.length === filled.length && v.sections[1]!.lines.every((l, i) => l.text === `${filled[i]!.person!.name} (${filled[i]!.why})`), `decision: roles lines name who and why${tag}`);
      ok(v.stepsTitle === (fast ? "Under pressure" : "Before you decide") && v.steps.length === (fast ? 4 : 8), `decision: steps for the pace${tag}`);
      ok(v.steps[0]!.startsWith(fast ? "Observe:" : "What outcome"), `decision: first step${tag}`);
      ok(v.lenses.map((l) => l.label).join("|") === LENS_LABELS, `decision: the company's lenses${tag}`);
      ok(v.subtitle === (size === 1 ? bySkin({ dungeon: "1 crawler", plain: "1 person" }) : `${size} ${bySkin({ dungeon: "crawlers", plain: "people" })}`), `decision: subtitle counts crawlers${tag}`);
    }

    // Care check, shape sweep
    const notes = Object.fromEntries(people.map((p, i) => [p.name.toLowerCase(), emptyNotes({ notes: i % 3 ? [note(["2026-10-10", "2026-08-01", "2026-09-01"][i % 3]!, i % 2 ? "Feeling overwhelmed" : "Fine")] : [], recognitions: i % 4 ? [rec(["2026-10-12", "2026-07-01"][i % 2]!)] : [], readiness: i % 5 === 1 ? { level: "struggling", date: "2026-10-01" } : null })]));
    const plans = people.map((p, i) => plan(p.name, i));
    const duels = Object.fromEntries(people.filter((_, i) => i % 2).map((p) => [p.name, { last: "2026-10-13T15:00:00Z" }]));
    const c = careCheck(people, { notes, plans, duels, today: TODAY, of, me }); views++;
    scan(c, `care${tag}`);
    ok(c.checkIns.every((x) => x.cues.length > 0), `care: only people with something to check${tag}`);
    ok(c.checkIns.every((x, i) => i === 0 || c.checkIns[i - 1]!.cues.length >= x.cues.length), `care: most to check first${tag}`);
    ok(unique(c.checkIns.map((x) => x.person.name)), `care: each person once${tag}`);
    ok(c.checkIns.every((x) => unique(x.strain.map((s) => s.label))), `care: strain keys unique${tag}`);
    ok(c.ownLoad[0]!.startsWith("Supporting people through uncertainty") && c.ownLoad.length === (me?.dominantDomains[0] ? 4 : 3), `care: your own load${tag}`);

    // Your leadership
    for (const who of people.slice(0, 3)) {
      const v = yourLeadership(who, people); views++;
      scan(v, `you${tag}`, { skip: ["person"] });
      ok(v.pillars.map((p) => p.label).join("|") === EXPECTATION_LABELS, `you: the Manager expectations in order${tag}`);
      ok(v.pillars.every((p) => (p.natural === "") !== (p.plan === "")), `you: each pillar either comes naturally or is planned${tag}`);
      ok(v.depthLine === "" ? who.themes.length >= 34 : v.depthLine.startsWith(" "), `you: depth line only below All 34${tag}`);
      if (v.edge) ok(PRINCIPLE_NAMES.test(v.edge.principle) && (v.edge.practices === "" || /^[a-z]/.test(v.edge.practices)), `you: edge reads mid-sentence${tag}`);
      if (v.edge) ok(v.edge.others === OTHER_PRINCIPLES, `you: edge counts the other principles (${v.edge.others})${tag}`);
      const others = people.filter((p) => p.name !== who.name);
      ok((v.flex !== null) === (others.length > 0), `you: flex map only with others${tag}`);
      if (v.flex) {
        ok(v.flex.groups.map((g) => g.title).join("|") === bySkin({ dungeon: "Flex needed|Complements|Natural allies", plain: "Adjustment needed|Complements|Natural fit" }), `you: flex groups in order${tag}`);
        ok(v.flex.groups.reduce((n, g) => n + g.people.length, 0) === others.length, `you: everyone else in one group${tag}`);
        ok(!v.flex.groups.some((g) => g.people.some((x) => x.name === who.name)), `you: never yourself in the flex map${tag}`);
        ok(v.flex.summary === v.flex.groups.map((g) => `${g.title} ${g.people.length}`).join(" · "), `you: flex summary counts each group${tag}`);
        ok(v.flex.groups.every((g) => g.people.every((x) => x.href.length > 0)), `you: each crawler links to their page${tag}`);
      }
      ok((v.synergies === null) === (v.synergies?.items.length ?? 0) < 1, `you: synergies only when there are some${tag}`);
      if (v.synergies) ok(v.synergies.summary === v.synergies.items.map((s) => s.pair).join(" · ") && unique(v.synergies.items.map((s) => s.pair)), `you: synergy summary${tag}`);
      ok(v.tensions.summary === v.tensions.items.map((t) => t.label).join(" · ") && unique(v.tensions.items.map((t) => t.label)), `you: tension summary${tag}`);
    }
  }
}

/* ---------- Worked examples ---------- */

// Care check: one person per rule, dates relative to the pinned clock (2026-10-15). Notes are filed by lower-cased name.
{
  const [a, b, cc, d, e] = party(900, 5, "top5");
  const people = [a!, b!, cc!, d!, e!];
  const notes = {
    [a!.name.toLowerCase()]: emptyNotes(),
    [b!.name.toLowerCase()]: emptyNotes({ notes: [note("2026-10-10")], recognitions: [rec("2026-10-12")] }),
    [cc!.name.toLowerCase()]: emptyNotes({ notes: [note("2026-09-01")], recognitions: [rec("2026-08-01")] }),
    [d!.name.toLowerCase()]: emptyNotes({ notes: [note("2026-10-12", "She's overwhelmed and working weekends")], recognitions: [rec("2026-10-01")], readiness: { level: "struggling", date: "2026-10-01" } }),
    [e!.name.toLowerCase()]: emptyNotes({ notes: [note("2026-08-01")], recognitions: [rec("2026-10-14")] }),
  };
  const plans = [plan(d!.name, 3, { checkIn: "2026-10-01" }), plan(e!.name, 1, { goal: " ", checkIn: "2026-10-01" }), plan(b!.name, 1, { status: "done", checkIn: "2026-10-01" })];
  const duels = { [e!.name]: { last: "2026-10-14T15:00:00Z" } };
  const of = (p: Person) => knowledge(p, 0, []);
  const c = careCheck(people, { notes, plans, duels, today: TODAY, of, me: undefined });
  const by = Object.fromEntries(c.checkIns.map((x) => [x.person.name, x.cues]));
  ok(JSON.stringify(by[d!.name]) === JSON.stringify(['you wrote "overwhelmed" on Oct 12', 'you wrote "working weekends" on Oct 12', bySkin({ dungeon: "quest check-in overdue", plain: "growth goal check-in overdue" }), "finding their goal hard"]), `care: strain, overdue quest, struggling (${by[d!.name]})`);
  ok(JSON.stringify(by[a!.name]) === JSON.stringify([bySkin({ dungeon: "no duel (1:1) notes yet", plain: "no 1:1 notes yet" }), "not recognized yet"]), `care: nothing on file (${by[a!.name]})`);
  ok(JSON.stringify(by[cc!.name]) === JSON.stringify([bySkin({ dungeon: "last duel (1:1) Sep 1", plain: "last 1:1 Sep 1" }), "last recognized Aug 1"]), `care: stale duel and recognition (${by[cc!.name]})`);
  ok(!(b!.name in by), "care: recent duel and recognition, nothing to check (a done quest is never overdue)");
  ok(!(e!.name in by), "care: a calendar duel counts as a recent duel (1:1); a quest with no goal is never overdue");
  ok(c.checkIns.map((x) => x.person.name).join("|") === [d!.name, a!.name, cc!.name].join("|"), "care: most to check first, ties keep party order");
  const none = careCheck([b!], { notes, plans, duels, today: TODAY, of, me: undefined });
  ok(none.checkIns.length === 0, "care: empty when everyone is fine");

  // Edges: a duel (1:1) at the Duel gap (21 days) and a recognition at the recognition gap (30 days) are due; a day short isn't.
  const ago = (days: number) => addDays(TODAY, -days);
  const edge = (duel: string, recognized: string) =>
    careCheck([a!], { notes: { [a!.name.toLowerCase()]: emptyNotes({ notes: [note(duel)], recognitions: [rec(recognized)] }) }, plans: [], duels: {}, today: TODAY, of, me: undefined }).checkIns[0]?.cues ?? [];
  ok(JSON.stringify(edge(ago(DUEL_GAP_DAYS), ago(RECOGNITION_GAP_DAYS))) === JSON.stringify([bySkin({ dungeon: "last duel (1:1) Sep 24", plain: "last 1:1 Sep 24" }), "last recognized Sep 15"]), `care: due at 21 and 30 days (${edge(ago(DUEL_GAP_DAYS), ago(RECOGNITION_GAP_DAYS))})`);
  ok(edge(ago(DUEL_GAP_DAYS - 1), ago(RECOGNITION_GAP_DAYS - 1)).length === 0, `care: not yet due at 20 and 29 days (${edge(ago(DUEL_GAP_DAYS - 1), ago(RECOGNITION_GAP_DAYS - 1))})`);
}

// Weekly self-check: 2026-10-15 is in ISO week 2026-W42. One check per Principle, then one per Manager expectation.
{
  const { all, A, B, C } = literal({
    microsoft: { all: "Create clarity|Generate energy|Deliver success|Model|Coach|Care", A: "Coach", B: "Care", C: "Model" },
    "test-company": { all: "Set direction|Grow people|Get results|Speak plainly|Serve customers", A: "Grow people", B: "Get results", C: "Set direction" },
  });
  const total = literal({ microsoft: "6", "test-company": "5" });
  const fresh = selfCheck({}, TODAY);
  ok(fresh.thisWeek === "2026-W42", `self-check: this week (${fresh.thisWeek})`);
  ok(fresh.summary === `This week: 0 of ${total}. Dots show the last 8 weeks, oldest first.`, `self-check: empty summary (${fresh.summary})`);
  ok(fresh.items.map((i) => i.label).join("|") === all, `self-check: one check per Principle and Manager expectation, in order (${fresh.items.map((i) => i.label)})`);
  ok(fresh.items.every((i) => !i.checked && i.dots.length === 8 && i.dots.every((x) => !x)), "self-check: nothing ticked");
  const freshA = fresh.items.find((i) => i.label === A)!;
  ok(freshA.historyLabel === `${A} history: 0 of the last 8 weeks`, `self-check: history label (${freshA.historyLabel})`);

  const one = tickSelfCheck({}, TODAY, A, true);
  ok(JSON.stringify(one) === JSON.stringify({ "2026-W42": [A] }), `self-check: tick saves this week (${JSON.stringify(one)})`);
  const three = tickSelfCheck(tickSelfCheck(one, TODAY, B, true), TODAY, C, true);
  ok(JSON.stringify(three["2026-W42"]) === JSON.stringify([A, B, C]), "self-check: ticks kept in the order made");
  ok(JSON.stringify(tickSelfCheck(three, TODAY, B, false)["2026-W42"]) === JSON.stringify([A, C]), "self-check: untick removes only that one");
  ok(JSON.stringify(tickSelfCheck(one, TODAY, A, true)) === JSON.stringify(one), "self-check: ticking twice is one tick");

  const history = { "2026-W42": [A], "2026-W41": [A, B], "2026-W40": [C], "2026-W35": [A], "2026-W30": [A] };
  const after = tickSelfCheck(history, TODAY, B, true);
  ok(after["2026-W41"] === history["2026-W41"] && after["2026-W30"] === history["2026-W30"], "self-check: other weeks untouched");
  const v = selfCheck(history, TODAY);
  ok(v.summary === `This week: 1 of ${total} · 3-week streak. Dots show the last 8 weeks, oldest first.`, `self-check: streak (${v.summary})`);
  const a = v.items.find((i) => i.label === A)!;
  ok(a.checked && a.historyLabel === `${A} history: 3 of the last 8 weeks`, `self-check: 8-week window (${a.historyLabel})`);
  ok(JSON.stringify(a.dots) === JSON.stringify([true, false, false, false, false, false, true, true]), `self-check: dots oldest first (${a.dots})`);
  ok(selfCheck({ "2026-W41": [B] }, TODAY).summary === `This week: 0 of ${total}. Dots show the last 8 weeks, oldest first.`, "self-check: one-week streak isn't shown");
}

// Your leadership: a known profile.
{
  const me: Person = { name: "Avery Kim", consentDate: "yes", dominantDomains: ["Executing"], themes: ["Achiever", "Focus", "Relator", "Strategic", "Learner"].map((theme, i) => ({ rank: i + 1, theme, domain: i < 2 ? "Executing" : i === 2 ? "Relationship Building" : "Strategic Thinking" })) } as Person;
  const v = yourLeadership(me, [me]);
  ok(v.depthLine.startsWith(" ") && v.flex === null, "you: Top 5 only, no party");
  ok(v.tensions.items.some((t) => /Your Achiever and Focus may tempt you to take the work back/.test(t.text)), `you: tensions from your top themes (${v.tensions.items.map((t) => t.text)})`);
  ok(v.overuse.map((o) => o.theme).join("|") === "Achiever|Focus|Relator", "you: overuse from your Top 3");
  ok(v.pressure.length > 0 && v.growthTrigger.length > 0, "you: under pressure and growth trigger");
}

// Your leadership's words around Manager expectations and the Support referral, from each company file.
{
  const me = party(950, 1, "all34")[0]!;
  const v = yourLeadership(me, [me]);
  ok(v.intro === literal({
    microsoft: "How your own strengths show up in Model · Coach · Care, and where to plan deliberately. Leading well starts with knowing yourself.",
    "test-company": "How your own strengths show up as a leader, and where to plan deliberately. Leading well starts with knowing yourself.",
  }), `you: intro (${v.intro})`);
  ok(v.selfCare === literal({
    microsoft: "Look after yourself too. Microsoft CARES is there for managers as well.",
    "test-company": "Look after yourself too. Employee assistance program is there for managers as well.",
  }), `you: self-care line (${v.selfCare})`);
}

/* ---------- The optional parts, from each company file ---------- */
// The test company has no Manager expectations and no Circles of impact, and a Growth review, an Employee
// assistance program and three lenses of its own. Under it, nothing of Microsoft's optional parts shows anywhere.
{
  const people = party(960, 5, "all34");
  const me = people[0]!;
  const of = (p: Person) => knowledge(p, people.indexOf(p), []);
  const notes = Object.fromEntries(people.map((p) => [p.name.toLowerCase(), emptyNotes()]));
  const d = decisionPlan(people, false);
  const firstLens = literal({ microsoft: "Which customer outcome changes, and how will we see it?", "test-company": "Which customer is better off, and how will we know?" });
  ok(d.sections[3]?.title === "Check it against" && d.sections[3]!.lines[0]!.text === firstLens, "decision check emails the company's lenses");
  const c = careCheck(people, { notes, plans: [], duels: {}, today: TODAY, of, me });
  const program = literal({ microsoft: "Microsoft CARES", "test-company": "Employee assistance program" });
  ok(c.ownLoad[c.ownLoad.length - 1] === `${program} offers free, confidential support to managers too.`, `own load names the company's program (${c.ownLoad.at(-1)})`);
  const s = selfCheck({}, TODAY);
  ok(s.items.map((i) => i.label).join("|") === literal({
    microsoft: "Create clarity|Generate energy|Deliver success|Model|Coach|Care",
    "test-company": "Set direction|Grow people|Get results|Speak plainly|Serve customers",
  }), `one check per Principle, then one per Manager expectation (${s.items.map((i) => i.label)})`);
  ok(s.summary === `This week: 0 of ${literal({ microsoft: 6, "test-company": 5 })}. Dots show the last 8 weeks, oldest first.`, `self-check summary (${s.summary})`);
  const y = yourLeadership(me, people);
  ok(y.pillars.length === literal({ microsoft: 3, "test-company": 0 }), "a Manager expectation column in Your leadership for each the company has");
  const all = JSON.stringify([d, c, s, y, ...COACHING_PURPOSES.map((x) => coachingPlan(people, me.name, x.id, of, me))]);
  ok(!foreignParts(all), `no other company's optional part in any leadership tool (${foreignParts(all)})`);
}
await without(["supportReferral", "cultureAndValues"], () => {
  const people = party(970, 3, "top5");
  const d = decisionPlan(people, true);
  ok(d.lenses.length === 0 && !d.sections.some((x) => x.title === "Check it against"), "no Culture and values: no lenses in the decision check");
  const c = careCheck(people, { notes: {}, plans: [], duels: {}, today: TODAY, of: (p) => knowledge(p, 0, []), me: people[0] });
  ok(!c.ownLoad.some((l) => /program|CARES|support to managers/.test(l)), `no Support referral: no program named (${c.ownLoad})`);
  ok(yourLeadership(people[0]!, people).selfCare === "Look after yourself too.", "no Support referral: self-care names no program");
});

// Your leadership edge: Strongest principle and the Proficiencies behind it, worked by hand from each
// company file (Focus #1 = 4, Achiever #2 = 3, Discipline #3 = 3).
{
  const ana: Person = { name: "Ana Reyes", consentDate: "yes", dominantDomains: ["Executing"], themes: ["Focus", "Achiever", "Discipline"].map((theme, i) => ({ rank: i + 1, theme, domain: "Executing" })) } as Person;
  const edge = yourLeadership(ana, [ana]).edge;
  ok(JSON.stringify(edge) === JSON.stringify(literal({
    microsoft: { principle: "deliver success", practices: "tenaciously pursue the right outcomes (Focus, Achiever)", others: "the other two principles" },
    "test-company": { principle: "get results", practices: "follow through (Focus, Achiever)", others: "the other four principles" },
  })), `you: edge from the company's model (${JSON.stringify(edge)})`);
}

console.log(`views: ${views}`);
done("leadership-tools");
