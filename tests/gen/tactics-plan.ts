// Runs under every company file.
// Tactics plan view model across party sizes 0/1/many, Top 5, All 34 and mixed depths.
import { WORK_NEEDS, FEEDBACK_TOPICS } from "@/lib/playbook";
import { STAGES } from "@/lib/coaching";
import { MAX_NEEDS, changePlan, feedbackPlan, frictionPlan, meetingKit, newcomerView, offerEmail, staffingPlan } from "@/lib/tactics-plan";
import { firstName, type Person } from "@/lib/roster";
import type { PrepSection } from "@/lib/email";
import { SIZES, done, knowledge, ok, party, roster, scan } from "./lib/shapes";
import { bySkin, onCompanySkin } from "./lib/skin";
import { word } from "@/lib/skin";

onCompanySkin();
const WORKS = ["", "Lead the Q3 customer onboarding revamp", "x", "Plan the offsite. Build the budget and analyze the data, then present it to execs!", "Moving to a new ticketing tool in March"];
const CHANGES = ["", "Moving to a new ticketing tool in March", "new priorities next quarter.", "Reorg", "we change the process by 3/14", "Office move on Friday!!"];
const needSets = [[], ...WORK_NEEDS.map((n) => [n.id]), WORK_NEEDS.slice(0, 2).map((n) => n.id), WORK_NEEDS.slice(-MAX_NEEDS).map((n) => n.id)];

function sectionsOk(sections: PrepSection[], where: string) {
  scan(sections, where);
  ok(new Set(sections.map((s) => s.title)).size === sections.length, `${where}: section titles unique`);
  ok(sections.every((s) => s.title.trim().length > 0), `${where}: titled sections`);
}

let views = 0;
for (let trial = 0; trial < 24; trial++) {
  for (const size of SIZES) {
    const mix = (["top5", "all34", "mixed"] as const)[trial % 3]!;
    const people = party(trial, size, mix);
    const r = roster(people, trial);
    const of = (p: Person) => knowledge(p, people.indexOf(p) + trial, r.pairingHistory);
    const me = trial % 2 && people.length ? people[0] : undefined;
    const tag = `[${mix} ${size}]`;

    for (const work of WORKS)
      for (const picked of [null, ...needSets]) {
        const v = staffingPlan(people, work, picked, of); views++;
        scan({ ...v, sections: undefined, natural: undefined, stretch: undefined }, `staffing${tag}`, { skip: ["sections", "natural", "stretch", "result"] });
        sectionsOk(v.sections, `staffing.sections${tag}`);
        for (const f of [...v.natural, ...v.stretch]) {
          scan({ lead: f.lead, fromReport: f.fromReport, pathLabel: f.pathLabel, capacity: f.capacity }, `fit${tag}`);
          ok(!f.capacity || f.capacity.startsWith(firstName(f.fit.person.name)), `capacity names them${tag}`);
          const e = offerEmail(f.fit, work, v.needLabel, "Thanks,\nAda");
          scan(e, `offer${tag}`, { email: true });
          ok(e.note.includes(`Hi ${firstName(f.fit.person.name)},`), `offer greets them${tag}`);
        }
        ok(v.needs === (picked ?? v.needs), `picked needs win${tag}`);
        ok(!v.result === (v.needs.length === 0), `result only with needs${tag}`);
        if (v.result) {
          ok(v.natural.length <= 3 && v.natural.every((f) => f.fit.natural.length > 0), `natural fits are Top 5${tag}`);
          ok(v.stretch.every((f) => f.fit.growth.every((t) => t.rank >= 6 && t.rank <= 17)), `stretch in growth zone${tag}`);
          if (mix === "top5" && size) ok(v.stretch.length === 0 && v.stretchEmpty.includes("All 34"), `Top 5 party: stretch needs All 34${tag}`);
          if (mix === "all34") ok(v.unknownFitNote === "", `All 34 party: no unknown-fit note${tag}`);
          if (mix === "top5" && size > 3) ok(v.unknownFitNote !== "", `Top 5 party: unknown-fit note${tag}`);
          ok(!v.partnerText || v.result.natural.length > 0, `partner only with a natural fit${tag}`);
          ok(v.handOff.every((h) => h.startsWith(firstName(v.result!.natural[0]!.person.name))), `hand-off names top pick${tag}`);
        } else ok(v.sections.length === 0 && v.natural.length === 0, `no needs, no plan${tag}`);
        ok(v.emailHeading === (work.trim() ? `Staffing: ${work.trim()}` : "Who should take this?"), `staffing heading${tag}`);
      }

    ok(feedbackPlan(people, "Nobody", "commitment", of, me) === null, `feedback: unknown person${tag}`);
    for (const p of people.slice(0, 6))
      for (const t of FEEDBACK_TOPICS) {
        const v = feedbackPlan(people, p.name, t.id, of, me)!; views++;
        sectionsOk(v.sections, `feedback${tag}`);
        ok(v.emailHeading === `Feedback plan · ${p.name}` && v.topicLabel === t.label, `feedback heading${tag}`);
        ok(v.sections.some((s) => s.title === "Ask"), `feedback asks${tag}`);
      }

    ok(frictionPlan(people, people[0]?.name ?? "", people[0]?.name ?? "", of) === null, `friction: same person twice${tag}`);
    for (let i = 0; i + 1 < Math.min(people.length, 8); i++) {
      const v = frictionPlan(people, people[i]!.name, people[i + 1]!.name, of)!; views++;
      sectionsOk(v.sections, `friction${tag}`);
      scan({ ...v, sections: undefined, read: undefined }, `friction${tag}`, { skip: ["sections"] });
      const pulls = v.read.tensions.length > 0 || !!v.read.axis;
      ok(!!v.nothingText === (!pulls && v.mirrorLines.length === 0), `friction: nothing text exactly when nothing pulls${tag}`);
      ok(v.showPullApart === pulls, `friction: pull-apart block${tag}`);
      ok(!v.partialNote || pulls, `friction: partial note only with tensions${tag}`);
    }

    for (const what of CHANGES) {
      const v = changePlan(people, what); views++;
      sectionsOk(v.sections, `change${tag}`);
      scan({ ...v, sections: undefined, plans: v.plans.map((g) => ({ say: g.say, timing: g.timing, tip: g.tip ?? "" })), askFirst: undefined }, `change${tag}`, { skip: ["sections", "askFirst"] });
      ok(v.plans.reduce((n, g) => n + g.people.length, 0) + v.askFirst.length === size, `change: everyone placed once${tag}`);
      ok(v.emailSubtitle === `${size} ${size === 1 ? bySkin({ dungeon: "adventurer", plain: "person" }) : bySkin({ dungeon: "adventurers", plain: "people" })}`, `change subtitle${tag}`);
      ok(v.askFirstText.includes(v.askFirst.length === 1 ? "Ask them " : "Ask each of them "), `change ask-first agrees${tag}`);
    }

    ok(newcomerView(r, "Nobody", "party") === null, `newcomer: unknown${tag}`);
    for (const p of people.slice(0, 6))
      for (const term of ["party", "guild"] as const) {
        const v = newcomerView(r, p.name, word(term, { lower: true }))!; views++; // the page passes the Skin's word
        scan({ ...v, fit: undefined, buddies: v.buddies.map((b) => b.why), allied: undefined, plan90: v.plan90.map((x) => [x.when, ...x.steps]) }, `newcomer${tag}`, { skip: ["fit", "allied"] });
        ok(v.questions.length > 0 && v.plan90.length > 0, `newcomer has questions and a plan${tag}`);
        ok(v.depthTop === p.themes.length < 10 && v.depthPlan === p.themes.length < 5, `newcomer depth notes${tag}`);
        ok(!!v.addsEmpty === (v.adds.length === 0 && !v.uniqueText), `newcomer adds empty-state${tag}`);
        ok(v.buddies.every((b) => b.person.name !== p.name), `newcomer: not their own buddy${tag}`);
      }

    for (const st of ["", ...STAGES.map((s) => s.id)] as const) {
      const v = meetingKit(people, st); views++;
      sectionsOk(v.sections, `kit${tag}`);
      scan({ coverageNote: v.coverageNote, emailSubtitle: v.emailSubtitle, stageLabel: v.stageLabel ?? "" }, `kit${tag}`);
      ok(v.picks.length + v.rest.length === new Set([...v.picks, ...v.rest]).size, `kit: picks and rest disjoint${tag}`);
      const facs = v.picks.map((e) => v.roleFor.get(e.id)?.facilitator?.person.name).filter(Boolean);
      ok(facs.every((n) => people.some((p) => p.name === n)), `kit: facilitators are in the party${tag}`);
      ok(!!v.stageLabel === (st !== ""), `kit stage label${tag}`);
    }
  }
}
console.log(`tactics views: ${views}`);
done("tactics-plan");
