// Company model interface, under Microsoft's model: each Proficiency fit and the Strongest principle
// for Crawler shapes (Top 5, partial, All 34, none), against worked examples written as literals.
// Expected values are worked by hand from Microsoft's company file: carrier Themes per Proficiency,
// and weights #1 = 4, #2–5 = 3, #6–10 = 2, below #10 unknown (not counted).
import { companyModel } from "@/lib/company-model";
import { MICROSOFT } from "@/lib/company-model/microsoft";
import { THEME_DOMAIN, type Person } from "@/lib/roster";
import { done, ok } from "./lib/shapes";

const model = companyModel(MICROSOFT);

/** A Crawler whose Themes are ranked in the order given (#1 first). */
const crawler = (name: string, themes: string[]): Person => ({
  name,
  themes: themes.map((theme, i) => ({ rank: i + 1, theme, domain: THEME_DOMAIN[theme]! })),
  dominantDomains: [],
  consentDate: "",
});

type Fits = Record<string, [score: number, themes: string[]]>;
type Scores = Record<string, number>;

function checkFits(p: Person, expected: Fits) {
  const fits = model.proficiencyFits(p);
  ok(fits.map((f) => f.proficiency.id).join() === Object.keys(expected).join(), `${p.name}: one fit per Proficiency, in the company file's order`);
  for (const f of fits) {
    const [score, themes] = expected[f.proficiency.id] ?? [-1, []];
    ok(f.score === score, `${p.name}: ${f.proficiency.id} fit is ${score} (got ${f.score})`);
    ok(f.themes.join() === themes.join(), `${p.name}: ${f.proficiency.id} carried by ${themes.join(", ") || "nothing"} (got ${f.themes.join(", ")})`);
  }
}

function checkStrongest(p: Person, scores: Scores, strongest: string | null) {
  const got = model.principleScores(p);
  ok(JSON.stringify(got) === JSON.stringify(scores), `${p.name}: Principle scores ${JSON.stringify(scores)} (got ${JSON.stringify(got)})`);
  ok((model.strongestPrinciple(p)?.id ?? null) === strongest, `${p.name}: Strongest principle is ${strongest} (got ${model.strongestPrinciple(p)?.id})`);
}

/* ---------- Top 5 ---------- */
const top5 = crawler("Top 5", ["Strategic", "Achiever", "Relator", "Learner", "Includer"]);
checkFits(top5, {
  synthesize: [4, ["Strategic"]],
  shared: [6, ["Relator", "Includer"]],
  course: [0, []],
  optimism: [3, ["Learner"]],
  environment: [6, ["Relator", "Includer"]],
  stronger: [6, ["Relator", "Learner"]],
  innovation: [4, ["Strategic"]],
  boundaryless: [6, ["Relator", "Includer"]],
  tenacious: [3, ["Achiever"]],
});
checkStrongest(top5, { clarity: 10, energy: 15, success: 13 }, "energy");

/* ---------- Partial: three Themes ---------- */
const partial = crawler("Partial", ["Focus", "Achiever", "Discipline"]);
checkFits(partial, {
  synthesize: [0, []],
  shared: [0, []],
  course: [4, ["Focus"]],
  optimism: [0, []],
  environment: [0, []],
  stronger: [0, []],
  innovation: [0, []],
  boundaryless: [0, []],
  tenacious: [10, ["Focus", "Achiever", "Discipline"]],
});
checkStrongest(partial, { clarity: 4, energy: 0, success: 10 }, "success");

/* ---------- Partial: one Theme, a tie goes to the earlier Principle ---------- */
const one = crawler("One theme", ["Strategic"]);
checkFits(one, {
  synthesize: [4, ["Strategic"]],
  shared: [0, []],
  course: [0, []],
  optimism: [0, []],
  environment: [0, []],
  stronger: [0, []],
  innovation: [4, ["Strategic"]],
  boundaryless: [0, []],
  tenacious: [0, []],
});
checkStrongest(one, { clarity: 4, energy: 0, success: 4 }, "clarity");

/* ---------- All 34: only the top 10 count (Includer at #11 doesn't) ---------- */
const all34 = crawler("All 34", [
  "Woo", "Communication", "Positivity", "Activator", "Command", "Ideation", "Competition", "Significance", "Futuristic", "Self-Assurance",
  "Includer", "Achiever", "Adaptability", "Analytical", "Arranger", "Belief", "Connectedness", "Consistency", "Context", "Deliberative", "Developer", "Discipline",
  "Empathy", "Focus", "Harmony", "Individualization", "Input", "Intellection", "Learner", "Maximizer", "Relator", "Responsibility", "Restorative", "Strategic",
]);
ok(all34.themes.length === 34 && new Set(all34.themes.map((t) => t.theme)).size === 34 && all34.themes.every((t) => !!t.domain), "All 34 example holds every Theme once");
checkFits(all34, {
  synthesize: [0, []],
  shared: [3, ["Communication"]],
  course: [8, ["Activator", "Command", "Futuristic"]],
  optimism: [12, ["Woo", "Positivity", "Activator", "Ideation"]],
  environment: [0, []],
  stronger: [0, []],
  innovation: [8, ["Ideation", "Competition", "Significance", "Futuristic"]],
  boundaryless: [7, ["Woo", "Communication"]],
  tenacious: [4, ["Competition", "Self-Assurance"]],
});
checkStrongest(all34, { clarity: 11, energy: 12, success: 19 }, "success");

/* ---------- No Themes on file ---------- */
const none = crawler("No themes", []);
ok(model.proficiencyFits(none).every((f) => f.score === 0 && f.themes.length === 0), "No themes: every fit is empty");
checkStrongest(none, { clarity: 0, energy: 0, success: 0 }, null);

/* ---------- Principles, Proficiencies and the optional parts, as Microsoft's file has them ---------- */
ok(model.principles.map((p) => p.label).join("|") === "Create clarity|Generate energy|Deliver success", "three Principles in order");
ok(model.proficienciesOf("energy").map((p) => p.label).join("|") === "Inspire optimism, creativity and growth|Create an environment where everyone does their best work|Build parties stronger tomorrow than today", "a Principle's Proficiencies in order");
ok(model.proficienciesOf("nowhere").length === 0, "an unknown Principle has no Proficiencies");
ok(model.managerExpectations?.map((x) => x.label).join("|") === "Model|Coach|Care", "Manager expectations: Model · Coach · Care");
const perf = model.performanceConversation;
ok(perf?.name === "Connect" && perf.season === "Connect season" && perf.seasonWeeks === 6, "Performance conversation: Connect, a six-week Connect season");
const circles = model.circlesOfImpact;
ok(circles?.circles.map((c) => c.game).join("|") === "Solo|Assist|Combo", "Circles of impact: Solo, Assist, Combo");
ok(circles?.mentoring.game === "Assist", "mentoring is always Assist");
ok(model.supportReferral?.program === "Microsoft CARES", "Support referral: Microsoft CARES");
ok(model.cultureAndValues?.lenses.map((l) => l.label).join("|") === "Customer obsessed|Diverse and inclusive|One Microsoft|Growth mindset|Security and quality", "Culture and values: five decision-check lenses");
ok(model.callsOn("coop.align").map((p) => p.label).join("|") === "Ensure shared understanding|Define a course of action|Synthesize the complex", "an activity calls on Proficiencies, most important first");
ok(model.callsOn("no such activity").length === 0, "an activity the company file doesn't link calls on nothing");

done("company-model");
