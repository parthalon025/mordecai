// Leadership tools (Coaching, Decision check, Care check, Your leadership, weekly self-check)
// across party sizes 0/1/many, Top 5, All 34 and mixed depths, plus worked examples with known answers.
import { COACHING_PURPOSES, type CoachingPurpose } from "@/lib/leadership";
import { careCheck, coachingPlan, decisionPlan, selfCheck, tickSelfCheck, yourLeadership } from "@/lib/leadership-tools";
import type { PersonNotes } from "@/lib/manager-notes";
import type { Person } from "@/lib/roster";
import { SIZES, done, knowledge, ok, party, plan, roster, scan } from "./lib/shapes";
import { TEST_COMPANY, underCompany, without } from "./lib/company";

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
        scan(v.sections, `coaching.sections${tag}`);
        scan({ setup: v.setup, known: v.known, stance: v.stance, careerLines: v.careerLines, ideas: v.ideas, steps: v.steps }, `coaching${tag}`);
        const titles = v.sections.map((s) => s.title);
        ok(unique(titles), `coaching: section titles unique${tag}`);
        ok(titles.slice(0, 3).join("|") === "Before you start|What you know going in|Your answer or their learning?", `coaching: opening sections in order${tag}`);
        ok(v.steps.map((s) => s.title).join("|") === STEP_TITLES.join("|"), `coaching: five steps in order${tag}`);
        ok(v.subtitle === PURPOSE_LABEL[id] && v.emailHeading === `Coaching conversation · ${p.name}`, `coaching: email heading${tag}`);
        ok(unique(v.known.map((l) => l.label)) && unique(v.careerLines.map((l) => l.text)) && unique(v.ideas.map((i) => i.text)), `coaching: list keys unique${tag}`);
        ok(v.steps.every((s) => unique(s.lines)), `coaching: step lines unique${tag}`);
        ok(v.ideas.length <= 3, `coaching: at most 3 ideas${tag}`);
        ok((v.careerLines.length > 0) === (id === "career") && titles.includes("Paths to explore") === (id === "career"), `coaching: paths only in a career talk${tag}`);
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
      ok(v.lenses.map((l) => l.label).join("|") === "Customer obsessed|Diverse and inclusive|One Microsoft|Growth mindset|Security and quality", `decision: five lenses${tag}`);
      ok(v.subtitle === (size === 1 ? "1 crawler" : `${size} crawlers`), `decision: subtitle counts crawlers${tag}`);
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
      ok(v.pillars.map((p) => p.label).join("|") === "Model|Coach|Care", `you: Model · Coach · Care in order${tag}`);
      ok(v.pillars.every((p) => (p.natural === "") !== (p.plan === "")), `you: each pillar either comes naturally or is planned${tag}`);
      ok(v.depthLine === "" ? who.themes.length >= 34 : v.depthLine.startsWith(" "), `you: depth line only below All 34${tag}`);
      if (v.edge) ok(/^(create clarity|generate energy|deliver success)$/.test(v.edge.principle) && (v.edge.practices === "" || /^[a-z]/.test(v.edge.practices)), `you: edge reads mid-sentence${tag}`);
      const others = people.filter((p) => p.name !== who.name);
      ok((v.flex !== null) === (others.length > 0), `you: flex map only with others${tag}`);
      if (v.flex) {
        ok(v.flex.groups.map((g) => g.title).join("|") === "Flex needed|Complements|Natural allies", `you: flex groups in order${tag}`);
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
  ok(JSON.stringify(by[d!.name]) === JSON.stringify(['you wrote "overwhelmed" on Oct 12', 'you wrote "working weekends" on Oct 12', "quest check-in overdue", "finding their goal hard"]), `care: strain, overdue quest, struggling (${by[d!.name]})`);
  ok(JSON.stringify(by[a!.name]) === JSON.stringify(["no duel (1:1) notes yet", "not recognized yet"]), `care: nothing on file (${by[a!.name]})`);
  ok(JSON.stringify(by[cc!.name]) === JSON.stringify(["last duel (1:1) Sep 1", "last recognized Aug 1"]), `care: stale duel and recognition (${by[cc!.name]})`);
  ok(!(b!.name in by), "care: recent duel and recognition, nothing to check (a done quest is never overdue)");
  ok(!(e!.name in by), "care: a calendar duel counts as a recent duel (1:1); a quest with no goal is never overdue");
  ok(c.checkIns.map((x) => x.person.name).join("|") === [d!.name, a!.name, cc!.name].join("|"), "care: most to check first, ties keep party order");
  const none = careCheck([b!], { notes, plans, duels, today: TODAY, of, me: undefined });
  ok(none.checkIns.length === 0, "care: empty when everyone is fine");

  // Edges: a duel (1:1) 21 days ago and a recognition 30 days ago are due; a day later isn't.
  const edge = (duel: string, recognized: string) =>
    careCheck([a!], { notes: { [a!.name.toLowerCase()]: emptyNotes({ notes: [note(duel)], recognitions: [rec(recognized)] }) }, plans: [], duels: {}, today: TODAY, of, me: undefined }).checkIns[0]?.cues ?? [];
  ok(JSON.stringify(edge("2026-09-24", "2026-09-15")) === JSON.stringify(["last duel (1:1) Sep 24", "last recognized Sep 15"]), `care: due at 21 and 30 days (${edge("2026-09-24", "2026-09-15")})`);
  ok(edge("2026-09-25", "2026-09-16").length === 0, `care: not yet due at 20 and 29 days (${edge("2026-09-25", "2026-09-16")})`);
}

// Weekly self-check: 2026-10-15 is in ISO week 2026-W42.
{
  const fresh = selfCheck({}, TODAY);
  ok(fresh.thisWeek === "2026-W42", `self-check: this week (${fresh.thisWeek})`);
  ok(fresh.summary === "This week: 0 of 6. Dots show the last 8 weeks, oldest first.", `self-check: empty summary (${fresh.summary})`);
  ok(fresh.items.map((i) => i.label).join("|") === "Create clarity|Generate energy|Deliver success|Model|Coach|Care", "self-check: six checks in order");
  ok(fresh.items.every((i) => !i.checked && i.dots.length === 8 && i.dots.every((x) => !x)), "self-check: nothing ticked");
  ok(fresh.items[4]!.historyLabel === "Coach history: 0 of the last 8 weeks", `self-check: history label (${fresh.items[4]!.historyLabel})`);

  const one = tickSelfCheck({}, TODAY, "Coach", true);
  ok(JSON.stringify(one) === JSON.stringify({ "2026-W42": ["Coach"] }), `self-check: tick saves this week (${JSON.stringify(one)})`);
  const three = tickSelfCheck(tickSelfCheck(one, TODAY, "Care", true), TODAY, "Model", true);
  ok(JSON.stringify(three["2026-W42"]) === JSON.stringify(["Coach", "Care", "Model"]), "self-check: ticks kept in the order made");
  ok(JSON.stringify(tickSelfCheck(three, TODAY, "Care", false)["2026-W42"]) === JSON.stringify(["Coach", "Model"]), "self-check: untick removes only that one");
  ok(JSON.stringify(tickSelfCheck(one, TODAY, "Coach", true)) === JSON.stringify(one), "self-check: ticking twice is one tick");

  const history = { "2026-W42": ["Coach"], "2026-W41": ["Coach", "Care"], "2026-W40": ["Model"], "2026-W35": ["Coach"], "2026-W30": ["Coach"] };
  const after = tickSelfCheck(history, TODAY, "Care", true);
  ok(after["2026-W41"] === history["2026-W41"] && after["2026-W30"] === history["2026-W30"], "self-check: other weeks untouched");
  const v = selfCheck(history, TODAY);
  ok(v.summary === "This week: 1 of 6 · 3-week streak. Dots show the last 8 weeks, oldest first.", `self-check: streak (${v.summary})`);
  const coach = v.items.find((i) => i.label === "Coach")!;
  ok(coach.checked && coach.historyLabel === "Coach history: 3 of the last 8 weeks", `self-check: 8-week window (${coach.historyLabel})`);
  ok(JSON.stringify(coach.dots) === JSON.stringify([true, false, false, false, false, false, true, true]), `self-check: dots oldest first (${coach.dots})`);
  ok(selfCheck({ "2026-W41": ["Care"] }, TODAY).summary === "This week: 0 of 6. Dots show the last 8 weeks, oldest first.", "self-check: one-week streak isn't shown");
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

// Your leadership's words around Manager expectations and the Support referral, under Microsoft's file.
{
  const me = party(950, 1, "all34")[0]!;
  const v = yourLeadership(me, [me]);
  ok(v.intro === "How your own strengths show up in Model · Coach · Care, and where to plan deliberately. Leading well starts with knowing yourself.", `you: intro (${v.intro})`);
  ok(v.selfCare === "Look after yourself too. Microsoft CARES is there for managers as well.", `you: self-care line (${v.selfCare})`);
}

/* ---------- The optional parts under the test company ---------- */
// No Manager expectations and no Circles of impact; a Growth review, an Employee assistance program
// and three lenses of its own. Nothing of Microsoft's optional parts shows anywhere.
const MICROSOFT_WORDS = /Microsoft|CARES|Model · Coach|\b(Connect (prep|season|period|dates)|(their|your|next|last|for|to|before) Connect)\b|\bSolo\b|\bAssist\b|\bCombo\b|Customer obsessed|Growth mindset|circles of impact/;
await underCompany(TEST_COMPANY, () => {
  const people = party(960, 5, "all34");
  const me = people[0]!;
  const of = (p: Person) => knowledge(p, people.indexOf(p), []);
  const notes = Object.fromEntries(people.map((p) => [p.name.toLowerCase(), emptyNotes()]));
  const d = decisionPlan(people, false);
  ok(d.lenses.map((l) => l.label).join("|") === "Customers first|Say it straight|Leave it better", `test company: its own lenses (${d.lenses.map((l) => l.label)})`);
  ok(d.sections[3]?.title === "Check it against" && d.sections[3]!.lines[0]!.text === "Which customer is better off, and how will we know?", "test company: decision check emails its lenses");
  const c = careCheck(people, { notes, plans: [], duels: {}, today: TODAY, of, me });
  ok(c.ownLoad[c.ownLoad.length - 1] === "Employee assistance program offers free, confidential support to managers too.", `test company: own load names its program (${c.ownLoad.at(-1)})`);
  const s = selfCheck({}, TODAY);
  ok(s.items.map((i) => i.label).join("|") === "Set direction|Grow people|Get results|Speak plainly|Serve customers", `test company: one check per Principle, none for Manager expectations (${s.items.map((i) => i.label)})`);
  ok(s.summary === "This week: 0 of 5. Dots show the last 8 weeks, oldest first.", `test company: self-check summary (${s.summary})`);
  const y = yourLeadership(me, people);
  ok(y.pillars.length === 0, "test company: no Manager expectation columns in Your leadership");
  ok(y.intro === "How your own strengths show up as a leader, and where to plan deliberately. Leading well starts with knowing yourself.", `test company: neutral intro (${y.intro})`);
  ok(y.selfCare === "Look after yourself too. Employee assistance program is there for managers as well.", `test company: self-care names its program (${y.selfCare})`);
  const all = JSON.stringify([d, c, s, y, ...COACHING_PURPOSES.map((x) => coachingPlan(people, me.name, x.id, of, me))]);
  ok(!MICROSOFT_WORDS.test(all), `test company: no Microsoft optional part in any leadership tool (${all.match(MICROSOFT_WORDS)?.[0]})`);
});
await underCompany(without(TEST_COMPANY, "supportReferral", "cultureAndValues"), () => {
  const people = party(970, 3, "top5");
  const d = decisionPlan(people, true);
  ok(d.lenses.length === 0 && !d.sections.some((x) => x.title === "Check it against"), "no Culture and values: no lenses in the decision check");
  const c = careCheck(people, { notes: {}, plans: [], duels: {}, today: TODAY, of: (p) => knowledge(p, 0, []), me: people[0] });
  ok(!c.ownLoad.some((l) => /program|support to managers/.test(l)), `no Support referral: no program named (${c.ownLoad})`);
  ok(yourLeadership(people[0]!, people).selfCare === "Look after yourself too.", "no Support referral: self-care names no program");
});

console.log(`views: ${views}`);
done("leadership-tools");
