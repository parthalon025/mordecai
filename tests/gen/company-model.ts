// Company model interface: read a company file, then each Proficiency fit and the Strongest principle
// for Crawler shapes (Top 5, partial, All 34, none), against worked examples written as literals.
// Expected values are worked by hand from each company file: carrier Themes per Proficiency (or per
// flat Principle), and weights #1 = 4, #2–5 = 3, #6–10 = 2, below #10 unknown (not counted).
import { COMPANY_FORMAT, readCompanyFile, type CompanyModel } from "@/lib/company-model";
import MICROSOFT_FILE from "../../docs/specs/companies/microsoft.company.json";
import TEST_COMPANY_FILE from "../fixtures/company/test-company.company.json";
import SIXTEEN_FILE from "../fixtures/company/sixteen-principles.company.json";
import { THEME_DOMAIN, type Person } from "@/lib/roster";
import { onSkin } from "@/lib/skin";
import { PLAIN, SKINS } from "@/lib/skins";
import { harborSkin } from "../fixtures/company/harbor-skin.mjs";
import { skinById } from "./lib/skin";
import { schemaErrors } from "./lib/schema";
import { done, ok } from "./lib/shapes";

// The Dungeon Skin, for the literal checks of company text in its words.
const DUNGEON = skinById("dungeon");

function load(file: unknown, name: string): CompanyModel {
  const read = readCompanyFile(file);
  if (!read.ok) throw new Error(`${name}'s company file doesn't load: ${read.problems.join(" / ")}`);
  ok(true, `${name}'s company file loads`);
  return read.model;
}

/* ---------- Microsoft's company file: exactly today's results ---------- */
let model = load(MICROSOFT_FILE, "Microsoft");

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

/** What a leadership screen shows first and on expand, as Principle labels. */
function checkFirst(what: string, scores: Scores, first: string[], rest: string[]) {
  const got = model.strongestFirst(scores);
  ok(got.first.map((x) => x.label).join("|") === first.join("|"), `${what}: first ${first.join(", ")} (got ${got.first.map((x) => x.label).join(", ")})`);
  ok(got.rest.map((x) => x.label).join("|") === rest.join("|"), `${what}: on expand ${rest.join(", ") || "nothing"} (got ${got.rest.map((x) => x.label).join(", ")})`);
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
// Three Principles or fewer: every one, in the company file's order, whatever the scores.
checkFirst("Microsoft, Top 5", { clarity: 10, energy: 15, success: 13 }, ["Create clarity", "Generate energy", "Deliver success"], []);

/* ---------- Principles, Proficiencies and the optional parts, as Microsoft's file has them ---------- */
ok(model.principles.map((p) => p.label).join("|") === "Create clarity|Generate energy|Deliver success", "three Principles in order");
ok(model.proficienciesOf("energy").map((p) => p.label).join("|") === "Inspire optimism, creativity and growth|Create an environment where everyone does their best work|Build parties stronger tomorrow than today", "a Principle's Proficiencies in order");
ok(model.proficienciesOf("nowhere").length === 0, "an unknown Principle has no Proficiencies");
ok(model.managerExpectations?.map((x) => x.label).join("|") === "Model|Coach|Care", "Manager expectations: Model · Coach · Care");
const perf = model.performanceConversation;
ok(perf?.name === "Connect" && perf.season === "Connect season" && perf.seasonWeeks === 6 && perf.perYear === 2, "Performance conversation: Connect twice a year, a six-week Connect season");
const circles = model.circlesOfImpact;
ok(circles?.circles.map((c) => c.game).join("|") === "Solo|Assist|Combo", "Circles of impact: Solo, Assist, Combo");
ok(circles?.mentoring.game === "Assist", "mentoring is always Assist");
ok(model.supportReferral?.program === "Microsoft CARES", "Support referral: Microsoft CARES");

/* ---------- Company text in the Skin's words ---------- */
// Microsoft's file writes its sentences with {term} placeholders: Dungeon's words in Dungeon, Plain's in Plain,
// read when they're asked for, so a switch of Skin reaches them.
{
  const both = (what: string, read: () => string, dungeon: string, plain: string) => {
    ok(onSkin(DUNGEON, read) === dungeon, `${what} in Dungeon: "${dungeon}" (got "${onSkin(DUNGEON, read)}")`);
    ok(onSkin(PLAIN, read) === plain, `${what} in Plain: "${plain}" (got "${onSkin(PLAIN, read)}")`);
  };
  both("a Proficiency's label", () => model.proficienciesOf("energy")[2]!.label, "Build parties stronger tomorrow than today", "Build orgs stronger tomorrow than today");
  both("a Principle's check", () => model.principles[0]!.check, "Could each crawler say the outcome, owner and date for their top priority?", "Could each person say the outcome, owner and date for their top priority?");
  both(
    "a Proficiency's stretch",
    () => model.proficienciesOf("clarity")[1]!.ask,
    "Ask them to close the next battle (meeting) by checking that every crawler can say the decision back.",
    "Ask them to close the next meeting by checking that every person can say the decision back.",
  );
  both("a Manager expectation's practice", () => model.managerExpectations![1]!.practices[0]!.label, "Define party objectives and outcomes", "Define org objectives and outcomes");
  both("an article and a possessive", () => model.managerExpectations![2]!.check, "Did you adapt one thing to a crawler's strengths or to what they want next?", "Did you adapt one thing to a person's strengths or to what they want next?");
  // A circle's name on screen: its short name in a Skin with game words, what it means at work in Plain.
  both("the circles' names", () => model.circlesOfImpact!.circles.map((c) => c.name).join("|"), "Solo|Assist|Combo", "Individual impact|Contributing to others' success|Building on others' work");
  both("the mentoring circle's name", () => model.circlesOfImpact!.mentoring.name, "Assist", "Contributing to others' success");
  ok(onSkin(PLAIN, () => model.circlesOfImpact!.circles.map((c) => c.id).join("|")) === "solo|assist|combo", "circle ids stay the same in every Skin");
}
ok(model.cultureAndValues?.lenses.map((l) => l.label).join("|") === "Customer obsessed|Diverse and inclusive|One Microsoft|Growth mindset|Security and quality", "Culture and values: five decision-check lenses");
ok(model.cultureAndValues?.culture?.join("|") === "Growth mindset|Customer obsessed|Diverse and inclusive|One Microsoft", "Culture and values: the culture");
ok(model.cultureAndValues?.values?.join("|") === "Respect|Integrity|Accountability", "Culture and values: the values");
ok(model.callsOn("coop.align").map((p) => p.label).join("|") === "Ensure shared understanding|Define a course of action|Synthesize the complex", "an activity calls on Proficiencies, most important first");
ok(model.callsOn("no such activity").length === 0, "an activity the company file doesn't link calls on nothing");
{
  const read = readCompanyFile(MICROSOFT_FILE);
  ok(read.ok && read.file.allowedSkins.join() === "dungeon,plain" && read.file.defaultSkin === "dungeon", "Microsoft allows Dungeon and Plain, with Dungeon the default");
}

type PrincipleFits = Record<string, [score: number, themes: string[]]>;
function checkPrincipleFits(p: Person, expected: PrincipleFits) {
  const fits = model.principleFits(p);
  ok(fits.map((f) => f.principle.id).join() === Object.keys(expected).join(), `${p.name}: one fit per Principle, in the company file's order`);
  for (const f of fits) {
    const [score, themes] = expected[f.principle.id] ?? [-1, []];
    ok(f.score === score, `${p.name}: Principle ${f.principle.id} fit is ${score} (got ${f.score})`);
    ok(f.themes.join() === themes.join(), `${p.name}: Principle ${f.principle.id} carried by ${themes.join(", ") || "nothing"} (got ${f.themes.join(", ")})`);
  }
}
// Two-level Principles: the Crawler's Themes behind any of its Proficiencies, strongest first.
checkPrincipleFits(top5, {
  clarity: [10, ["Strategic", "Relator", "Includer"]],
  energy: [15, ["Relator", "Learner", "Includer"]],
  success: [13, ["Strategic", "Achiever", "Relator", "Includer"]],
});

/* ---------- The test company: 5 Principles, one flat, uneven Proficiencies, few optional parts ---------- */
model = load(TEST_COMPANY_FILE, "The test company");
ok(model.principles.map((p) => p.label).join("|") === "Set direction|Grow people|Get results|Speak plainly|Serve customers", "five Principles in order");
ok(model.principles.map((p) => model.proficienciesOf(p.id).length).join() === "3,2,1,0,4", "uneven Proficiencies: 3, 2, 1, none and 4");
ok(model.proficiencies.length === 10, "ten Proficiencies in all");
ok(model.principles[3]?.themes.join() === "Command,Self-Assurance,Communication,Significance", "the flat Principle carries its own Themes");
ok(model.managerExpectations === null, "no Manager expectations");
ok(model.performanceConversation?.name === "Growth review" && model.performanceConversation.season === "Review prep" && model.performanceConversation.seasonWeeks === 4 && model.performanceConversation.perYear === 1, "Performance conversation: Growth review once a year, four weeks of Review prep");
ok(model.circlesOfImpact === null, "no Circles of impact");
ok(model.supportReferral?.program === "Employee assistance program", "a generic Support referral");
ok(model.callsOn("coop.align").length === 0, "no activity calls on a Proficiency");
{
  const read = readCompanyFile(TEST_COMPANY_FILE);
  ok(read.ok && read.file.allowedSkins.join() === "plain" && read.file.defaultSkin === "plain", "the test company allows only Plain");
}

// Top 5: Communication, Focus, Empathy, Maximizer, Command.
const mixed = crawler("Mixed", ["Communication", "Focus", "Empathy", "Maximizer", "Command"]);
checkFits(mixed, {
  vision: [0, []],
  priorities: [3, ["Focus"]],
  explain: [4, ["Communication"]],
  feedback: [3, ["Maximizer"]],
  belonging: [3, ["Empathy"]],
  followthrough: [3, ["Focus"]],
  listen: [3, ["Empathy"]],
  fix: [0, []],
  improve: [3, ["Maximizer"]],
  reach: [0, []],
});
checkPrincipleFits(mixed, {
  direction: [7, ["Communication", "Focus"]],
  people: [6, ["Empathy", "Maximizer"]],
  results: [3, ["Focus"]],
  candor: [7, ["Communication", "Command"]],
  customers: [6, ["Empathy", "Maximizer"]],
});
checkStrongest(mixed, { direction: 7, people: 6, results: 3, candor: 7, customers: 6 }, "direction");

// Partial, four Themes: the flat Principle is strongest.
const plainSpoken = crawler("Plain-spoken", ["Command", "Self-Assurance", "Significance", "Achiever"]);
checkPrincipleFits(plainSpoken, {
  direction: [0, []],
  people: [0, []],
  results: [3, ["Achiever"]],
  candor: [10, ["Command", "Self-Assurance", "Significance"]],
  customers: [0, []],
});
checkStrongest(plainSpoken, { direction: 0, people: 0, results: 3, candor: 10, customers: 0 }, "candor");
ok(model.proficiencyFits(plainSpoken).filter((f) => f.score).map((f) => f.proficiency.id).join() === "followthrough", "Plain-spoken: only Follow through has a Proficiency fit");
checkStrongest(none, { direction: 0, people: 0, results: 0, candor: 0, customers: 0 }, null);
// More than three: the three strongest first (the earlier on a tie), the rest in the company file's order.
checkFirst("Mixed", { direction: 7, people: 6, results: 3, candor: 7, customers: 6 }, ["Set direction", "Speak plainly", "Grow people"], ["Get results", "Serve customers"]);
checkFirst("Plain-spoken", { direction: 0, people: 0, results: 3, candor: 10, customers: 0 }, ["Speak plainly", "Get results", "Set direction"], ["Grow people", "Serve customers"]);
checkFirst("No themes", { direction: 0, people: 0, results: 0, candor: 0, customers: 0 }, ["Set direction", "Grow people", "Get results"], ["Speak plainly", "Serve customers"]);

/* ---------- Sixteen flat Principles (for layout) ---------- */
model = load(SIXTEEN_FILE, "The sixteen-Principle");
ok(model.principles.length === 16 && model.proficiencies.length === 0, "sixteen flat Principles, no Proficiencies");
// Deliberative #1 (4), Discipline #2 (3), Responsibility #3 (3).
const careful = crawler("Careful", ["Deliberative", "Discipline", "Responsibility"]);
const carefulFits = Object.fromEntries(model.principleFits(careful).filter((f) => f.score).map((f) => [f.principle.id, `${f.score} ${f.themes.join("+")}`]));
ok(
  JSON.stringify(carefulFits) === JSON.stringify({ simple: "3 Discipline", care: "7 Deliberative+Responsibility", evidence: "4 Deliberative", promises: "6 Discipline+Responsibility", thrift: "7 Deliberative+Discipline" }),
  `Careful: flat Principle fits (got ${JSON.stringify(carefulFits)})`,
);
ok(model.strongestPrinciple(careful)?.label === "Act with care", "Careful: a tie at 7 goes to the earlier Principle, Act with care");
checkFirst(
  "Careful",
  { simple: 3, care: 7, evidence: 4, promises: 6, thrift: 7 },
  ["Act with care", "Spend wisely", "Keep promises"],
  [
    "Start with the customer", "Think long term", "Keep it simple", "Stay curious", "Raise the bar", "Decide with evidence", "Move at pace",
    "Speak up", "Finish what matters", "Hire for strengths", "Know the detail", "Disagree, then commit", "Win together",
  ],
);

/* ---------- The documented format, and where the test files may be used ---------- */
{
  const fs = await import("node:fs");
  const path = await import("node:path");
  const DOCS = path.resolve(process.cwd(), "../../docs/specs/schemas");
  const schema = JSON.parse(fs.readFileSync(path.join(DOCS, "company-1.x1.1.schema.json"), "utf8"));
  ok(schema.$id === COMPANY_FORMAT && schema.properties.format.enum.join() === COMPANY_FORMAT, "the schema's format id is the one the reader checks");
  for (const [name, file] of [["Microsoft", MICROSOFT_FILE], ["test company", TEST_COMPANY_FILE], ["sixteen-Principle", SIXTEEN_FILE]] as const) {
    const errs = schemaErrors(schema, file);
    ok(errs.length === 0, `the ${name} file matches the documented schema (${errs.join("; ")})`);
  }
  ok(fs.readFileSync(path.join(DOCS, "README.md"), "utf8").includes("company-1.x1.1.schema.json"), "the schemas README documents the company file");
  // A company's own Skins are documented in the Skin schema the company schema refers to: a file carrying one matches
  // both, and so does every built-in Skin, so the documented shape is the one the app reads.
  const skinSchema = JSON.parse(fs.readFileSync(path.join(DOCS, "skin-1.x1.0.schema.json"), "utf8"));
  const withHarbor = { ...structuredClone(MICROSOFT_FILE), allowedSkins: ["dungeon", "harbor"], skins: [harborSkin(PLAIN)] };
  const harborErrs = schemaErrors(schema, withHarbor);
  ok(harborErrs.length === 0, `a file carrying its own Skin matches the documented schema (${harborErrs.join("; ")})`);
  ok(schemaErrors(schema, { ...withHarbor, skins: [{ ...harborSkin(PLAIN), style: "body{}" }] }).join() === "$.skins[0].style: unknown field", "and the schema documents a Skin's every field");
  for (const skin of SKINS) {
    const errs = schemaErrors(skinSchema, skin);
    ok(errs.length === 0, `the built-in ${skin.name} Skin matches the documented Skin schema (${errs.join("; ")})`);
  }
  ok(fs.readFileSync(path.join(DOCS, "README.md"), "utf8").includes("skin-1.x1.0.schema.json"), "the schemas README documents a company's own Skins");
  // The test company and the sixteen-Principle file are for tests only: nothing in the app reads them.
  const SRC = path.resolve(process.cwd(), "../../src");
  const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const users = walk(SRC).filter((f) => /fixtures\/company|test-company|sixteen-principles/.test(fs.readFileSync(f, "utf8")));
  ok(users.length === 0, `no app file reads a test company file (got ${users.join(", ")})`);
  // The app bundles no company's model, Microsoft's included: every model comes from a company file read at run time.
  const bundled = walk(SRC).filter((f) => /\.company\.json$/.test(f) || /from\s+["'][^"']*\.company\.json["']/.test(fs.readFileSync(f, "utf8")));
  ok(bundled.length === 0, `no company file is in or imported by the app (got ${bundled.join(", ")})`);
}

/* ---------- Validation: every problem, in plain words ---------- */
// Each case edits a copy of Microsoft's file and lists the exact sentences a Company admin reads.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Edit = (f: any) => void;
function rejects(name: string, edit: Edit, expected: string[]) {
  const f = JSON.parse(JSON.stringify(MICROSOFT_FILE));
  edit(f);
  const read = readCompanyFile(f);
  const got = read.ok ? [] : read.problems;
  ok(!read.ok, `${name}: the file is rejected`);
  for (const e of expected) ok(got.includes(e), `${name}: lists "${e}" (got ${JSON.stringify(got)})`);
  ok(got.length === expected.length, `${name}: lists ${expected.length} problem(s) (got ${JSON.stringify(got)})`);
}

// A missing required part.
ok(!readCompanyFile(null).ok && (readCompanyFile(null) as { problems: string[] }).problems.join() === "The company file isn't a JSON object.", "a file that isn't an object is rejected");
ok((readCompanyFile("{ not json") as { problems: string[] }).problems.join() === "The company file isn't valid JSON.", "text that isn't JSON is rejected");
ok(readCompanyFile(JSON.stringify(MICROSOFT_FILE)).ok, "the file's JSON text loads too");
rejects("no format", (f) => delete f.format, ['The company file is missing "format". It should be "<product>.company/1".']);
rejects("another format", (f) => (f.format = "mordecai.raid/1"), ['The company file\'s "format" is "mordecai.raid/1". It should be "<product>.company/1".']);
rejects("no model", (f) => delete f.model, ['The company file is missing "model".']);
rejects("no Principles", (f) => { f.model.principles = []; delete f.model.callsOn; }, ["The model has no Principles. Add at least one."]);
rejects("no Skins", (f) => { delete f.allowedSkins; delete f.defaultSkin; }, ['The company file is missing "allowedSkins".', 'The company file is missing "defaultSkin".']);
rejects("a Principle with no label", (f) => delete f.model.principles[1].label, ['Principle 2 is missing "label".']);
rejects("a blank Proficiency text", (f) => (f.model.principles[0].proficiencies[2].habit = "  "), ['The Proficiency "Define a course of action" is missing "habit".']);
rejects("text that isn't text", (f) => (f.model.principles[2].check = 7), ['"check" of the Principle "Deliver success" should be text.']);
rejects("an optional part missing a required part", (f) => delete f.model.supportReferral.line, ['The Support referral is missing "line".']);
rejects("a Performance season with no length", (f) => (f.model.performanceConversation.seasonWeeks = 0), ['"seasonWeeks" of the Performance conversation should be a whole number of weeks from 1 to 26.']);
rejects("a Performance conversation with no cadence", (f) => delete f.model.performanceConversation.perYear, ['The Performance conversation is missing "perYear".']);
rejects("a cadence that doesn't divide the year", (f) => (f.model.performanceConversation.perYear = 5), ['"perYear" of the Performance conversation should be how many times a year it happens: 1, 2, 3, 4, 6 or 12.']);
rejects("a season longer than the time between conversations", (f) => (f.model.performanceConversation.perYear = 12), [
  'The Performance season is 6 weeks long, but the Performance conversation comes every 4 weeks. Make the season shorter, or the conversation less often.',
]);

rejects("culture and values that aren't names", (f) => { f.model.cultureAndValues.culture = ["Growth mindset", 3]; f.model.cultureAndValues.values = "Respect"; }, [
  'Item 2 of "culture" of Culture and values should be text.',
  '"values" of Culture and values should be a list.',
]);
rejects("a value over the name limit", (f) => f.model.cultureAndValues.values.push("v".repeat(81)), ['Item 4 of "values" of Culture and values is 81 characters long. The most it can be is 80.']);

// Duplicate ids.
rejects("two Principles with one id", (f) => (f.model.principles[2].id = "clarity"), ['The id "clarity" is used by more than one Principle: "Create clarity" and "Deliver success". Give each its own id.']);
rejects("three Proficiencies with one id, across Principles", (f) => { delete f.model.callsOn; f.model.principles[1].proficiencies[0].id = "shared"; f.model.principles[2].proficiencies[1].id = "shared"; }, [
  'The id "shared" is used by more than one Proficiency: "Ensure shared understanding", "Inspire optimism, creativity and growth" and "Be boundary-less in seeking solutions". Give each its own id.',
]);
rejects("two Manager expectations with one id", (f) => (f.model.managerExpectations[2].id = "coach"), ['The id "coach" is used by more than one Manager expectation: "Coach" and "Care". Give each its own id.']);
rejects("two circles with one id", (f) => (f.model.circlesOfImpact.circles[0].id = "combo"), ['The id "combo" is used by more than one circle of impact: "Solo" and "Combo". Give each its own id.']);
rejects("two Skins with one id", (f) => (f.allowedSkins = ["dungeon", "plain", "dungeon"]), ['The Skin "dungeon" is allowed more than once. List each Skin once.']);

// More than two levels.
rejects("a Proficiency with Proficiencies of its own", (f) => (f.model.principles[0].proficiencies[0].proficiencies = [{ id: "deeper", label: "Go deeper", how: "x", themes: ["Input"], ask: "x", habit: "x" }]), [
  'The Proficiency "Synthesize the complex" has Proficiencies of its own. A company file has at most two levels: Principles, and the Proficiencies under them.',
]);
rejects("a Principle with its own Themes and Proficiencies", (f) => (f.model.principles[1].themes = ["Woo"]), [
  'The Principle "Generate energy" has Proficiencies, so its Themes go on its Proficiencies, not on the Principle.',
]);
rejects("a field the format doesn't know", (f) => (f.model.supportReferal = { program: "x", line: "y" }), ['The model has a field the format doesn\'t know: "supportReferal".']);

// A Theme that isn't one of the 34.
rejects("a misspelled Theme on a Proficiency", (f) => (f.model.principles[1].proficiencies[0].themes[3] = "Wooo"), [
  '"Wooo" under the Proficiency "Inspire optimism, creativity and growth" isn\'t one of the 34 CliftonStrengths Themes.',
]);
rejects("a Theme in the wrong case, and one that isn't text", (f) => { f.model.managerExpectations[0].themes = ["achiever", 5]; f.model.circlesOfImpact.circles[1].themes.push("Teamwork"); }, [
  '"achiever" under the Manager expectation "Model" isn\'t one of the 34 CliftonStrengths Themes.',
  '5 under the Manager expectation "Model" isn\'t one of the 34 CliftonStrengths Themes.',
  '"Teamwork" under the circle of impact "Assist" isn\'t one of the 34 CliftonStrengths Themes.',
]);

// A Principle with no carrier Theme, directly or through its Proficiencies.
rejects("Proficiencies with no Themes", (f) => { for (const x of f.model.principles[0].proficiencies) x.themes = []; }, [
  'The Principle "Create clarity" has no Themes, either its own or through its Proficiencies. Name at least one Theme that carries it.',
]);
rejects("a flat Principle with no Themes", (f) => { delete f.model.principles[2].proficiencies; f.model.principles[2].themes = []; f.model.callsOn = {}; }, [
  'The Principle "Deliver success" has no Themes, either its own or through its Proficiencies. Name at least one Theme that carries it.',
]);

// Over-long text: ids up to 40 characters, names up to 80, sentences up to 300 (counted as characters, not bytes).
{
  const f = JSON.parse(JSON.stringify(MICROSOFT_FILE));
  f.model.principles[0].id = "c".repeat(40);
  f.model.principles[0].label = "é".repeat(80);
  f.model.principles[0].light = "👍".repeat(300);
  ok(readCompanyFile(f).ok, "text at each limit loads");
}
rejects("text over each limit", (f) => {
  f.model.principles[0].id = "c".repeat(41);
  f.model.principles[1].proficiencies[1].label = "Create an environment where everyone does their best work, every single day, everywhere";
  f.model.supportReferral.line = "👍".repeat(301);
  f.allowedSkins.push("d".repeat(41));
  f.defaultSkin = "d".repeat(41);
}, [
  '"id" of the Principle "Create clarity" is 41 characters long. The most it can be is 40.',
  '"label" of the Proficiency "Create an environment where everyone does their best work, every single day, everywhere" is 87 characters long. The most it can be is 80.',
  '"line" of the Support referral is 301 characters long. The most it can be is 300.',
  'Skin 3 of "allowedSkins" is 41 characters long. The most it can be is 40.',
  '"defaultSkin" of the company file is 41 characters long. The most it can be is 40.',
]);

// What one part names must exist: the default Skin, the mentoring circle, a circle's focus, an activity's Proficiencies.
rejects("a default Skin that isn't allowed", (f) => (f.defaultSkin = "gothic"), ['The default Skin "gothic" isn\'t one of "allowedSkins". Plain is always allowed too.']);
{
  const f = JSON.parse(JSON.stringify(MICROSOFT_FILE));
  f.allowedSkins = [];
  f.defaultSkin = "plain";
  ok(readCompanyFile(f).ok, "Plain can be the default without being listed");
}
rejects("mentoring in a circle that isn't there", (f) => (f.model.circlesOfImpact.mentoring = "mentor"), ['Mentoring falls into "mentor", which isn\'t the id of one of the Circles of impact.']);
rejects("a circle with an unknown focus", (f) => (f.model.circlesOfImpact.circles[2].focus = "team"), ['"focus" of the circle of impact "Combo" should be "own", "others" or "reuse".']);
// Placeholders name a glossary term; ids hold none, since they stay the same in every Skin.
rejects("a placeholder that names no term", (f) => { f.model.principles[0].check = "Could each {player} say what matters?"; f.model.cultureAndValues.values.push("{Guildmate:many} first"); }, [
  '"check" of the Principle "Create clarity" has {player}, which isn\'t a placeholder a Skin fills in. A placeholder names a glossary term, such as {crawler} or {party}.',
  'Item 4 of "values" of Culture and values has {Guildmate:many}, which isn\'t a placeholder a Skin fills in. A placeholder names a glossary term, such as {crawler} or {party}.',
]);
rejects("a placeholder in an id", (f) => (f.model.circlesOfImpact.circles[0].id = "{crawler}-solo"), ['"id" of the circle of impact "Solo" has a placeholder. Ids stay the same in every Skin, so they hold none.']);
rejects("an activity calling on a Proficiency that isn't there", (f) => (f.model.callsOn["coop.align"] = ["shared", "vision"]), ['The activity "coop.align" calls on "vision", which isn\'t the id of a Proficiency.']);

/* ---------- A company's own Skins: in the file, through the same check as the built-in Skins ---------- */
{
  const HARBOR = harborSkin(PLAIN);
  const file = { ...structuredClone(MICROSOFT_FILE), allowedSkins: ["dungeon", "harbor"], defaultSkin: "harbor", skins: [HARBOR] };
  const read = readCompanyFile(JSON.stringify(file));
  ok(read.ok, `a company file can carry its own Skin, which it may allow and start on (${read.ok ? "" : read.problems.join(" / ")})`);
  const harbor = read.ok ? read.file.skins?.[0] : undefined;
  ok(harbor?.name === "Harbor" && harbor.product === "Harborlight" && harbor.words.party.one === "Crew" && harbor.look.tokens.primary === "oklch(0.62 0.13 230)", "the Skin is read with its words and look");
  ok(read.ok && read.file.allowedSkins.join() === "dungeon,harbor" && read.file.defaultSkin === "harbor", "the file allows it by its id, and may make it the default");
  ok(readCompanyFile(MICROSOFT_FILE).ok && !("skins" in MICROSOFT_FILE), "a file with no Skins of its own still reads: they're optional");
}
{
  const HARBOR = harborSkin(PLAIN);
  rejects("Skins that aren't a list", (f) => (f.skins = HARBOR), ['"skins" of the company file should be a list.']);
  rejects("a Skin that isn't an object", (f) => (f.skins = ["harbor"]), ['Skin 1 of "skins" should be a JSON object.']);
  // The built-in Skins' check: a company Skin lacking a word is refused, in the same sentence.
  rejects("a company Skin missing a word", (f) => { const s = harborSkin(PLAIN); delete s.words.party; f.skins = [HARBOR, s]; }, [
    'The id "harbor" is used by more than one Skin: "Harbor" and "Harbor". Give each its own id.',
    'The name "Harbor" is used by more than one Skin: "harbor" and "harbor". Give each its own name.',
    'The Skin "Harbor" is missing "words.party".',
  ]);
  // The logo icon is the Skin's too: a company Skin without one, or with one off the allow-list, is refused like any other Skin.
  rejects("a company Skin with no logo icon", (f) => { const s = harborSkin(PLAIN); delete s.look.logo; f.skins = [s]; }, ['The Skin "Harbor" is missing "look.logo".']);
  rejects("a company Skin's logo icon off the allow-list", (f) => { const s = harborSkin(PLAIN); s.look.logo = "Skull"; f.skins = [s]; }, [
    `"look.logo" of the Skin "Harbor" isn't one of the icons a Skin may use: Castle, Flag, Shield, Swords, Crosshair, Dices, House, Users, User, Handshake, Target, Puzzle and Briefcase.`,
  ]);
  rejects("a company Skin with no name", (f) => (f.skins = [{ ...HARBOR, name: undefined }]), ['Skin 1 of "skins" is missing "name".']);
  // A Skin's id has the documented limit, as every id in the file does: 40 characters.
  ok(readCompanyFile({ ...structuredClone(MICROSOFT_FILE), skins: [{ ...HARBOR, id: "h".repeat(40) }] }).ok, "a company Skin's id at the limit loads");
  rejects("a company Skin's id over the limit", (f) => (f.skins = [{ ...HARBOR, id: "h".repeat(41) }]), ['"id" of the Skin "Harbor" is 41 characters long. The most it can be is 40.']);
  // A company Skin never stands in for a built-in one: its id is its own.
  rejects("a company Skin with a built-in Skin's id", (f) => (f.skins = [{ ...HARBOR, id: PLAIN.id }]), [
    `The Skin "Harbor" has the id "${PLAIN.id}", which a Skin built into the app already has. Give it its own id.`,
  ]);
  // Nor by its name: the Skin picker lists Skins by name, so each is its own, as every built-in Skin's is (in any case).
  for (const builtIn of SKINS)
    rejects(`a company Skin named like the built-in ${builtIn.name} Skin`, (f) => (f.skins = [{ ...HARBOR, id: "copy", name: builtIn.name }]), [
      `The Skin "${builtIn.name}" has the name of a Skin built into the app, so Managers couldn't tell the two apart. Give it its own name.`,
    ]);
  rejects("a company Skin named like a built-in one in other letters", (f) => (f.skins = [{ ...HARBOR, id: "copy", name: ` ${PLAIN.name.toUpperCase()}` }]), [
    `The Skin " ${PLAIN.name.toUpperCase()}" has the name of a Skin built into the app, so Managers couldn't tell the two apart. Give it its own name.`,
  ]);
  rejects("a company Skin with a built-in Skin's id and name", (f) => (f.skins = [{ ...structuredClone(PLAIN) }]), [
    `The Skin "${PLAIN.name}" has the id "${PLAIN.id}", which a Skin built into the app already has. Give it its own id.`,
    `The Skin "${PLAIN.name}" has the name of a Skin built into the app, so Managers couldn't tell the two apart. Give it its own name.`,
  ]);
  rejects("two company Skins with one name", (f) => (f.skins = [HARBOR, { ...HARBOR, id: "harbor-2", name: "harbor" }]), [
    'The name "Harbor" is used by more than one Skin: "harbor" and "harbor-2". Give each its own name.',
  ]);
  rejects("a default Skin the file defines but doesn't allow", (f) => { f.skins = [HARBOR]; f.defaultSkin = "harbor"; }, ['The default Skin "harbor" isn\'t one of "allowedSkins". Plain is always allowed too.']);
}

/* ---------- A hostile company Skin: no URL, markup, CSS or script gets through ---------- */
// A company Skin is untrusted: its text is only ever words, and its look reaches the page only as allow-listed
// colour tokens holding oklch colours, the two schemes and type styles, and allow-listed icons. Read from JSON
// text, as a file arrives, so a "__proto__" key is the file's own field.
{
  const WORDS_ONLY = "A Skin's text is words only: no links, markup or code.";
  const OKLCH = "isn't an oklch colour like oklch(0.62 0.13 230): lightness 0 to 1 (or 0% to 100%), chroma 0 to 0.5, hue 0 to 360, and an opacity after a slash if it needs one.";
  const hostile = harborSkin(PLAIN);
  hostile.flourishes = structuredClone(SKINS.find((s) => s.flourishes)!.flourishes);
  hostile.product = "Harborlight <script>alert(1)</script>";
  hostile.voice = "an <iframe src=//evil.example> voice";
  hostile.words.party.one = "<img src=x onerror=alert(1)>";
  hostile.words.crawler.many = "Deckhands, see https://evil.example";
  hostile.words.guild.html = "<b>Fleet</b>";
  hostile.labels.branch = "javascript:alert(1)";
  hostile.look.tokens.primary = "oklch(0.62 0.13 230); background-image: url(https://evil.example/x.png)";
  hostile.look.tokens.background = "url(javascript:alert(1))";
  hostile.look.tokens.ring = "expression(alert(1))";
  hostile.look.tokens.radius = "0";
  hostile.look.style = "body { display: none }";
  hostile.look.announcer.font = "Comic Sans MS; color: red";
  hostile.look.icons.party = "__proto__";
  hostile.flourishes.quips[0] = 'Click <a href="https://evil.example">here</a>';
  hostile.flourishes.dice[0] = "data:text/html,alert(1)";
  hostile.flourishes.lines.start = "Set sail with {constructor}";
  hostile.onload = "alert(1)";
  const text = JSON.stringify({ ...structuredClone(MICROSOFT_FILE), allowedSkins: ["harbor"], defaultSkin: "harbor", skins: [hostile] }).replace(
    '"words":{',
    '"words":{"__proto__":{"polluted":true},',
  );
  const read = readCompanyFile(text);
  const got = read.ok ? [] : read.problems;
  const want = [
    'The Skin "Harbor" has a field the format doesn\'t know: "onload".',
    `"product" of the Skin "Harbor" has markup in it. ${WORDS_ONLY}`,
    'The Skin "Harbor" has a field the format doesn\'t know: "words.__proto__".',
    `"words.party.one" of the Skin "Harbor" has markup in it. ${WORDS_ONLY}`,
    'The Skin "Harbor" has a field the format doesn\'t know: "words.guild.html".',
    `"words.crawler.many" of the Skin "Harbor" has a link in it. ${WORDS_ONLY}`,
    `"labels.branch" of the Skin "Harbor" has a link in it. ${WORDS_ONLY}`,
    'The Skin "Harbor" has a field the format doesn\'t know: "look.style".',
    'The Skin "Harbor" has a field the format doesn\'t know: "look.tokens.radius".',
    `"look.tokens.background" of the Skin "Harbor" ${OKLCH}`,
    `"look.tokens.primary" of the Skin "Harbor" ${OKLCH}`,
    `"look.tokens.ring" of the Skin "Harbor" ${OKLCH}`,
    '"look.announcer.font" of the Skin "Harbor" should be "mono" or "sans".',
    '"look.icons.party" of the Skin "Harbor" isn\'t one of the icons a Skin may use: Castle, Flag, Shield, Swords, Crosshair, Dices, House, Users, User, Handshake, Target, Puzzle and Briefcase.',
    `"flourishes.quips[0]" of the Skin "Harbor" has markup in it. ${WORDS_ONLY}`,
    `"flourishes.quips[0]" of the Skin "Harbor" has a link in it. ${WORDS_ONLY}`,
    `"flourishes.dice[0]" of the Skin "Harbor" has a link in it. ${WORDS_ONLY}`,
    '"flourishes.lines.start" of the Skin "Harbor" has {constructor}, which isn\'t a placeholder a Skin fills in. A placeholder names a glossary term, such as {crawler} or {party}.',
    `"voice" of the Skin "Harbor" has markup in it. ${WORDS_ONLY}`,
  ];
  ok(!read.ok, "a hostile company Skin makes the file one with problems: nothing of it is used");
  for (const w of want) ok(got.includes(w), `the hostile Skin: lists "${w}"`);
  ok(got.length === want.length, `the hostile Skin: lists ${want.length} problems (got ${got.length}: ${JSON.stringify(got.filter((g) => !want.includes(g)))})`);
  ok(({} as { polluted?: unknown }).polluted === undefined, "a __proto__ field reaches no object");
  // Its name is untrusted too: one with markup never names it; its place in the file does.
  ok(
    JSON.stringify((readCompanyFile({ ...structuredClone(MICROSOFT_FILE), skins: [{ ...harborSkin(PLAIN), name: "<b>Harbor</b>" }] }) as { problems: string[] }).problems) ===
      JSON.stringify([`"name" of Skin 1 of "skins" has markup in it. ${WORDS_ONLY}`]),
    "a Skin whose name has markup is named by its place in the file",
  );
  // Colours: oklch in range, written the ways CSS writes it, and nothing else.
  const tokens = (primary: string) => {
    const s = harborSkin(PLAIN);
    s.look.tokens.primary = primary;
    const r = readCompanyFile({ ...structuredClone(MICROSOFT_FILE), skins: [s] });
    return r.ok ? "" : r.problems.join(" / ");
  };
  for (const good of ["oklch(0.62 0.13 230)", "oklch(.76 .15 70)", "oklch(62% 0.13 230deg)", "oklch(1 0 0 / 10%)", "oklch(0.5 0.1 70 / 0.5)", "oklch(0 0 360)"])
    ok(tokens(good) === "", `${good} is an oklch colour (${tokens(good)})`);
  for (const bad of ["oklch(1.2 0.1 70)", "oklch(101% 0.1 70)", "oklch(0.5 0.6 70)", "oklch(0.5 0.1 361)", "oklch(0.5 0.1 70 / 1.5)", "oklch(0.5 0.1 70 / 101%)", "oklch(-0.5 0.1 70)", "oklch(0.5, 0.1, 70)", "#ffcc00", "var(--primary)", "oklch(0.5 0.1 70)  ", "OKLCH(0.5 0.1 70)"])
    ok(tokens(bad) === `"look.tokens.primary" of the Skin "Harbor" ${OKLCH}`, `${bad} isn't (${tokens(bad)})`);
}
// The model's text too: a placeholder only names a glossary term, never something every object has; a field
// the format doesn't know is one, whatever it's called.
rejects("a placeholder named like something every object has", (f) => (f.model.principles[0].check = "Ask {constructor} and {toString:many}."), [
  '"check" of the Principle "Create clarity" has {constructor}, which isn\'t a placeholder a Skin fills in. A placeholder names a glossary term, such as {crawler} or {party}.',
  '"check" of the Principle "Create clarity" has {toString:many}, which isn\'t a placeholder a Skin fills in. A placeholder names a glossary term, such as {crawler} or {party}.',
]);
rejects("a field named like something every object has", (f) => (f.model.supportReferral.constructor = "x"), ['The Support referral has a field the format doesn\'t know: "constructor".']);

done("company-model");
