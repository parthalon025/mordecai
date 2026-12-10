// Runs under every company file.
// Crawler sheet view model across profile depths (1–34 themes), party sizes and what's on file.
import * as C from "@/lib/crawler-sheet";
import { emptyPlan, STATUS_LABEL } from "@/lib/development";
import { addDays, localToday } from "@/lib/day";
import type { OneOnOneNote, PersonNotes } from "@/lib/manager-notes";
import { fill } from "@/lib/skin";
import { READINESS, expectationsFrame, mccForPerson } from "@/lib/leadership";
import { OPEN_QUESTIONS } from "@/lib/coaching";
import { pathById, pathName } from "@/lib/paths";
import { DOMAINS, THEME_DOMAIN, firstName, type Person, type Roster } from "@/lib/roster";
import type { PersonInsights } from "@/lib/insights-store";
import type { Resolution } from "@/lib/directory";
import { LENGTHS, SIZES, done, mk, ok, plan, roster, scan, scanDraft } from "./lib/shapes";
import { eachString } from "./lib/walk";
import { literal } from "./lib/company";
import { leakedWord, bySkin, onCompanySkin } from "./lib/skin";

// The test company runs on the plain Skin: no other Skin's word in anything shown.
onCompanySkin();

const dir = (i: number): Resolution | undefined =>
  [
    undefined,
    { status: "found", person: { id: "1", displayName: "X", givenName: "X", mail: "x@contoso.com", jobTitle: i % 2 ? "Engineer" : "", department: "Ops", office: i % 3 ? "" : "Oslo" } },
    { status: "found", person: { id: "1", displayName: "X", givenName: "X", mail: "", jobTitle: "", department: "", office: "Oslo" } },
    { status: "ambiguous", candidates: 2 + (i % 5) },
    { status: "not-found" },
  ][i % 5] as Resolution | undefined;

// Duel prep: its input and what a test reads back.
const TODAY = localToday();
const dayOff = (n: number) => addDays(TODAY, n);
const NO_NOTES: PersonNotes = { notes: [], recognitions: [], readiness: null, path: null, log: [] };
const note = (i: number, over: Partial<OneOnOneNote> = {}): OneOnOneNote => ({ id: `n${i}`, date: dayOff(-7 * (i + 1)), talked: "", quest: "", followUps: [], ...over });
const prepOf = (person: Person, over: Partial<C.DuelPrepInput> = {}) =>
  C.duelPrepView({ person, plan: undefined, roster: roster([person], 0), insights: undefined, notes: NO_NOTES, me: undefined, calendar: undefined, today: TODAY, ...over });
const ALL_LINES = (v: C.DuelPrepView) => [...v.privateLines, ...v.sections.flatMap((s) => s.lines)];
const sharedText = (v: C.DuelPrepView) => v.sections.flatMap((s) => [s.title, ...s.lines.flatMap((l) => [l.label ?? "", l.text])]).join("\n");
const privateText = (v: C.DuelPrepView) => v.privateLines.map((l) => `${l.label ?? ""}: ${l.text}`).join("\n");
/** Two lines repeat when they share a sentence (split at . ? !), case, runs of spaces and closing punctuation aside. */
const sentences = (t: string) => t.toLowerCase().split(/[.?!]+(?=\s|$)/).map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
const PREP_ORDER = ["At their best (their report)", "Thrives when (their report)", "Focus", "Motivate", "Recognize", "Ask", "Watch for"];
const PATH_IDS = [null, "specialist", "lead", "guide", "crossroads"] as const;
/** Each line once, nothing empty, sections in order, and the shown text in the Skin's words (the email in plain words). */
function checkPrep(v: C.DuelPrepView, tag: string) {
  scan({ subtitle: v.subtitle, privateLines: v.privateLines, sections: v.sections }, `duel prep${tag}`);
  const email = v.emailHtml("A note.");
  scan(email, `duel prep email${tag}`, { email: true });
  const shared = sharedText(v);
  const lines = ALL_LINES(v);
  ok(lines.every((l) => l.text.trim() !== ""), `duel prep: no empty line${tag}`);
  ok(v.sections.every((s) => s.lines.length > 0), `duel prep: no empty section${tag}`);
  const seen = new Map<string, string>();
  for (const l of lines)
    for (const s of new Set(sentences(l.text))) {
      ok(!seen.has(s), `duel prep: no two lines share a sentence${tag}: "${l.text}" and "${seen.get(s)}"`);
      seen.set(s, l.text);
    }
  const titles = v.sections.map((s) => s.title);
  const leadFirst = titles[0] === (expectationsFrame() || "Lead them this week") ? titles.slice(1) : titles;
  ok(JSON.stringify(leadFirst) === JSON.stringify(PREP_ORDER.filter((t) => leadFirst.includes(t))), `duel prep: Lead, then their report, Focus, Motivate, Recognize, Ask, Watch for${tag} (${titles})`);
  ok(!/Not discussed yet|Pick how ready they are/.test(shared), `duel prep: no "What they want next" or "Set readiness" line${tag}`);
  for (const l of v.privateLines) ok(!shared.includes(l.text) && !email.includes(l.text), `duel prep: a private line stays out of the guidance and the email${tag}: "${l.text}"`);
}

let views = 0;
for (let trial = 0; trial < 30; trial++)
  for (const size of SIZES.filter((n) => n > 0))
    for (const len of LENGTHS) {
      const others = Array.from({ length: size - 1 }, (_, i) => mk(trial * 1000 + i, LENGTHS[(i + trial) % LENGTHS.length]!, i % 3 === 0));
      const person: Person = mk(trial * 1000 + 999, len, trial % 4 === 0);
      const people = [...others.slice(0, trial % size), person, ...others.slice(trial % size)];
      const r = roster(people, trial);
      const tag = `[${len} themes, ${size}]`;
      views++;

      const h = C.sheetHeader(person, r, dir(trial + len));
      scan(h, `header${tag}`);
      ok((h.partialBadge !== "") === (len < 34), `partial badge only when part is on file${tag}`);
      ok(h.canSwitch === (size > 1), `switcher with more than one${tag}`);
      for (const e of [C.askAll34Email(person, "Thanks,\nAda"), C.summaryEmail(person, "Thanks,")]) {
        scanDraft(e, `email${tag}`);
        ok(e.note.startsWith(`Hi ${firstName(person.name)},`), `email greets them${tag}`);
      }
      ok(C.askAll34Email(person, "").note.includes(`Top ${len}.`), `ask cites their Top N${tag}`);
      const ex = C.sheetExtras(person, r, trial % 2 ? { label: "Lead", detail: "Wants to lead" } : null);
      // The sheet leaves the app, so it's in plain words whatever the Skin. How they lead is the
      // company file's own Proficiency text (Microsoft's file writes "Build parties stronger…"),
      // so only its shape is checked here; the Skin's words are checked everywhere else.
      scan({ ...ex, practices: [] }, `extras${tag}`, { email: true });
      scan(ex.practices, `extras practices${tag}`);
      ok(!!ex.path === !!(trial % 2), `path only when included${tag}`);
      scan(C.removeConfirm(person), `remove${tag}`);

      const sig = C.signatureThemes(person);
      ok(sig.top5.length === Math.min(5, len), `signature = Top ${Math.min(5, len)}${tag}`);
      ok(DOMAINS.reduce((n, d) => n + sig.top10[d], 0) === Math.min(10, len), `domain stats count top 10${tag}`);
      const insights = trial % 3 ? undefined : ({ name: person.name, source: "", importedOn: "", themes: Object.fromEntries(person.themes.slice(0, 2).map((t) => [t.theme, { succeed: "You succeed. More.", blindSpots: trial % 2 ? [] : ["Watch it. More."] }])) } as unknown as PersonInsights);
      const rows = C.claimRows(person, insights);
      scan(rows, `claim${tag}`);
      ok(rows.length === sig.top5.length && rows.every((x) => x.best && x.watch), `claim rows filled${tag}`);
      const fr = C.fullRanking(person);
      scan(fr.range, `ranking${tag}`);
      ok(fr.count === len && fr.rest.length === Math.max(0, len - 5) && (len > 5 ? fr.range === `themes 6–${len}` : fr.range === ""), `ranking range${tag}`);

      for (let i = 0; i < 6; i++) {
        const before = i % 2 ? plan(person.name, i) : emptyPlan(person.name);
        const draft = { ...before, goal: i % 3 ? " New goal " : before.goal, email: ["", "a@contoso.com", "nope", "a@contoso.com; b@contoso.com"][i % 4]!, status: i === 3 ? ("done" as const) : before.status };
        const f = C.questForm(person, r, draft, before, i === 5);
        ok(f.leadOptions.length === Math.min(10, len) && f.partners.length === size - 1, `quest form options${tag}`);
        ok((f.emailError !== null) === (i % 4 >= 2), `quest email check${tag}`);
        ok(!f.canSave || (draft.goal.trim() && !f.emailError && i !== 5), `can't save empty, invalid or while saving${tag}`);
        const saved = C.cleanQuest(draft, "2026-10-28T00:00:00Z");
        ok(saved.goal === draft.goal.trim() && saved.updatedAt === "2026-10-28T00:00:00Z", `clean quest${tag}`);
        const line = C.questLogLine(before, saved);
        scan(line, `log line${tag}`);
        if (!before.updatedAt) ok(line.startsWith("Set: "), `new quest logs Set${tag}`);
        else if (before.status !== saved.status) ok(line.startsWith(`${STATUS_LABEL[saved.status]}: `), `status change logged${tag}`);
        else if (before.goal.trim() === saved.goal) ok(line === "", `no line for small edits${tag}`);
        const prefill = i % 2 ? { person: person.name, goal: "Idea", approach: "Try it", leadTheme: i % 4 === 1 ? "" : person.themes[0]!.theme } : null;
        const st = C.questStart(person, i % 2 ? before : undefined, emptyPlan(person.name), "d@contoso.com", prefill);
        ok(prefill ? st.initial.goal === "Idea" : st.initial === st.base, `quest start prefill${tag}`);
        ok(i % 2 ? true : st.base.email === "d@contoso.com", `new quest takes directory mail${tag}`);
      }

      const al = C.allySuggestions(person, r);
      scan(al.items.map((x) => x.detail), `allies${tag}`);
      scan(al.empty, `allies${tag}`);
      ok(al.items.length <= C.MAX_ALLIES && (al.empty === "") === (al.items.length > 0), `allies list or empty text${tag}`);
      ok(al.items.every((x) => x.other.name !== person.name), `ally isn't themselves${tag}`);
      if (size === 1) ok(al.empty.includes("roster has 1."), `one-person roster says so${tag}`);
      const links = C.tacticsLinks(person, r);
      scan(links, `links${tag}`);
      ok(links.length === (size > 1 ? 4 : 2) && links.every((l) => l.label.includes(firstName(person.name))), `tactics links${tag}`);

      // Duel prep with what's on file in turn: notes, Readiness, Path, a calendar Duel, your own Profile (or theirs), their report.
      const pn: PersonNotes = trial % 6 === 0 ? NO_NOTES : {
        notes: [
          note(0, { talked: trial % 2 ? "Talked roadmap and the launch. Felt swamped" : "", quest: trial % 3 ? "Halfway through" : "", followUps: [{ id: "a", text: "Send the deck", done: false }, { id: "b", text: "send the deck.", done: false }, { id: "c", text: "", done: false }] }),
          note(1, { talked: "Roadmap again", followUps: [{ id: "d", text: OPEN_QUESTIONS[0]!, done: false }] }),
        ],
        recognitions: [],
        readiness: trial % 5 ? { level: READINESS[trial % READINESS.length]!.id, date: dayOff(-2) } : null,
        path: PATH_IDS[trial % PATH_IDS.length] ? { id: PATH_IDS[trial % PATH_IDS.length]!, date: dayOff(-20) } : null,
        log: [],
      };
      const pv = C.duelPrepView({
        person,
        plan: trial % 4 ? plan(person.name, trial) : undefined,
        roster: r,
        insights: insights && { ...insights, themes: Object.fromEntries(Object.entries(insights.themes).map(([k, x]) => [k, { ...x, thrive: trial % 2 ? "You thrive. More." : "" }])) } as PersonInsights,
        notes: pn,
        me: [undefined, person, others[0]][trial % 3],
        calendar: trial % 3 ? { next: trial % 2 ? `${dayOff(3)}T15:00:00Z` : undefined, count60: trial % 4, cadenceDays: trial % 4 > 1 ? 7 * (trial % 4) : undefined } : undefined,
        today: TODAY,
      });
      checkPrep(pv, tag);
      ok((pv.privateLines.length > 0) === (trial % 6 !== 0 || trial % 3 !== 0), `duel prep: the private block shows when something is on file${tag}`);
    }
// Emails and the Character sheet download leave the app, so they're in plain words whatever the
// Skin; what stays on screen is in the Skin's words.
{
  const ana: Person = { name: "Ana Reyes", consentDate: "yes", dominantDomains: [], themes: ["Focus", "Achiever", "Woo", "Relator", "Ideation"].map((theme, i) => ({ rank: i + 1, theme, domain: THEME_DOMAIN[theme]! })) };
  const ask = C.askAll34Email(ana, "Thanks,");
  ok(ask.note.includes("so I can match partners and growth goals more precisely."), `ask email: plain words (${ask.note})`);
  ok(!leakedWord(ask.note, true), "ask email: plain words only");
  const sum = C.summaryEmail(ana, "Thanks,");
  ok(sum.title === bySkin({ dungeon: "Email Ana their summary (character sheet)", plain: "Email Ana their summary (strengths summary)" }), `summary email: on-screen title in the Skin's words (${sum.title})`);
  const ex = C.sheetExtras(ana, roster([ana], 0), null);
  ok(!leakedWord(JSON.stringify(ex.synergies), true), `sheet download: theme pairings in plain words (${JSON.stringify(ex.synergies)})`);
  // Remove deletes what names them (ADR 0013): the dialog no longer promises to keep past pairings.
  const rm = C.removeConfirm(ana);
  ok(rm.title === bySkin({ dungeon: "Remove Ana Reyes from the party?", plain: "Remove Ana Reyes from the org?" }), `remove: title in the Skin's words (${rm.title})`);
  ok(rm.description === "Everything that names them is deleted from your files. It can't be undone.", `remove: says everything that names them goes (${rm.description})`);
  ok(rm.smallPrint === bySkin({
    dungeon: "Nothing is kept as an archive. Copies you already exported or emailed are outside Mordecai and stay where they are. If they come back, add them again with their consent.",
    plain: "Nothing is kept as an archive. Copies you already exported or emailed are outside Leader's Playbook and stay where they are. If they come back, add them again with their consent.",
  }), `remove: no archive, copies already sent are outside the app (${rm.smallPrint})`);
}
// How they lead, on the character sheet: the company's Proficiencies their strengths carry, worked by
// hand from each company file (Focus #1 = 4, Achiever #2 = 3, Discipline #3 = 3).
{
  const ana: Person = { name: "Ana Reyes", consentDate: "yes", dominantDomains: [], themes: ["Focus", "Achiever", "Discipline"].map((theme, i) => ({ rank: i + 1, theme, domain: THEME_DOMAIN[theme]! })) };
  const practices = C.sheetExtras(ana, roster([ana], 0), null).practices;
  ok(JSON.stringify(practices) === JSON.stringify(literal({
    microsoft: ["Tenaciously pursue the right outcomes (Focus, Achiever)", "Define a course of action (Focus)"],
    "test-company": ["Follow through (Focus, Achiever)", "Choose what matters (Focus)"],
  })), `sheet: how they lead, from the company's Proficiencies (${practices})`);
}

// Lead them, on the crawler page: their strongest Proficiencies, a flat Principle counting as one, and
// with more than three Principles their three strongest Principles first. Worked by hand from each
// company file (Command #1 = 4, Self-Assurance #2 = 3, Significance #3 = 3, Achiever #4 = 3).
{
  const kai: Person = { name: "Kai Osei", consentDate: "yes", dominantDomains: [], themes: ["Command", "Self-Assurance", "Significance", "Achiever"].map((theme, i) => ({ rank: i + 1, theme, domain: THEME_DOMAIN[theme]! })) };
  const view = C.leadershipView(kai);
  const natural = view.natural.map((x) => x.text);
  ok(JSON.stringify(natural) === JSON.stringify(literal({
    microsoft: ["Tenaciously pursue the right outcomes (Self-Assurance, Achiever)", "Define a course of action (Command)", "Drive innovation people love (Significance)"],
    "test-company": ["Speak plainly (Command, Self-Assurance)", "Follow through (Achiever)"],
  })), `lead them: their strongest Proficiencies, a flat Principle as one (${natural})`);
  const rows = (list: { label: string; flat: boolean; carries: string[] }[]) => list.map((r) => `${r.label}${r.flat ? " [flat]" : ""}: ${r.carries.join("; ")}`);
  const principles = view.principles && { first: rows(view.principles.first), rest: rows(view.principles.rest) };
  ok(JSON.stringify(principles) === JSON.stringify(literal({
    microsoft: null,
    "test-company": {
      first: ["Speak plainly [flat]: Command; Self-Assurance; Significance", "Get results: Follow through (Achiever)", "Set direction: "],
      rest: ["Grow people: ", "Serve customers: "],
    },
  })), `lead them: with more than three Principles, their three strongest first (${JSON.stringify(principles)})`);
}

// The header's pick offer: only for a Crawler not linked to Entra ID, saying why, and in the Skin's words.
{
  const ama: Person = { name: "Ama Mensah", consentDate: "yes", dominantDomains: [], themes: [] };
  const linked: Person = { ...ama, identity: { kind: "entra", id: "u-ama", mail: "ama@contoso.com" } };
  const amaDir = { id: "u-ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com", jobTitle: "Designer", department: "", office: "" };
  const party = (...people: Person[]) => roster(people, 0);
  const until = bySkin({
    dungeon: "Until you pick who this crawler is, their email isn't filled in and Remove can't find their Boss Room answers.",
    plain: "Until you pick who this person is, their email isn't filled in and Remove can't find their work scenario answers.",
  });
  const several = C.sheetHeader(ama, party(ama), { status: "ambiguous", candidates: 3 }).pickOffer;
  ok(several?.text === `3 people in Entra ID have this name. ${until}` && several.action === "Pick in Entra ID", `several: says how many, offers the pick (${JSON.stringify(several)})`);
  const none = C.sheetHeader(ama, party(ama), { status: "not-found" }).pickOffer;
  ok(none?.text === `No one in Entra ID has this name. ${until}` && none.action === "Pick in Entra ID", `none: says so, offers the pick (${JSON.stringify(none)})`);
  const nearMiss = C.sheetHeader(ama, party(ama), { status: "found", person: { ...amaDir, displayName: "Ama Mensah-Owusu" } }).pickOffer;
  ok(nearMiss?.text === `No one in Entra ID has this name. ${until}`, "a single near-miss is no one with this name: offered the pick");
  const taken = C.sheetHeader(ama, party({ ...linked, name: "Ama M." }, ama), { status: "found", person: amaDir }).pickOffer;
  ok(taken?.text.startsWith(bySkin({ dungeon: "The one person in Entra ID with this name is already another crawler in your party.", plain: "The one person in Entra ID with this name is already another person in your org." })) === true && taken.action === "Pick in Entra ID", `taken: says so (${JSON.stringify(taken)})`);
  const down = C.sheetHeader(ama, party(ama), undefined, true).pickOffer;
  ok(
    down?.text === bySkin({
      dungeon: "Couldn't reach Entra ID to find who this crawler is. Until they're linked, their email isn't filled in and Remove can't find their Boss Room answers.",
      plain: "Couldn't reach Entra ID to find who this person is. Until they're linked, their email isn't filled in and Remove can't find their work scenario answers.",
    }) && down.action === "",
    `unreachable: says so, no action yet (${JSON.stringify(down)})`,
  );
  ok(C.sheetHeader(ama, party(ama), { status: "found", person: amaDir }).pickOffer === null, "one exact match: no offer (the match on read links them)");
  ok(C.sheetHeader(linked, party(linked), { status: "found", person: amaDir }).pickOffer === null && C.sheetHeader(linked, party(linked), undefined, true).pickOffer === null, "a linked Crawler: no offer, even while Entra ID is unreachable");
  const h = C.sheetHeader(linked, party(linked), { status: "found", person: amaDir });
  ok(h.directoryLine === "Designer", `a linked Crawler's directory line (${h.directoryLine})`);
  ok(C.sheetHeader(ama, party(ama), undefined).pickOffer === null, "not looked up yet: no offer");
  scan([several, none, taken, down], "pick offer");

  ok(C.pickRefusal("taken", "Ama Mensah") === bySkin({ dungeon: "Ama Mensah is already linked to another crawler in your party.", plain: "Ama Mensah is already linked to another person in your org." }), `the page's pick refuses someone linked to another Crawler (${C.pickRefusal("taken", "Ama Mensah")})`);
  ok(C.pickRefusal("linked", "Ama Mensah") === "", "linked: nothing to say");
  scan(["taken", "already-linked", "not-found"].map((r) => C.pickRefusal(r as "taken", "Ama Mensah")), "pick refusals");
}

/* ---------- Duel prep ---------- */

// The private block: what only the Manager knows, in a fixed order, and nothing when nothing is on file.
{
  const kai: Person = { name: "Kai Osei", consentDate: "yes", dominantDomains: ["Executing"], themes: ["Achiever", "Focus", "Discipline", "Woo", "Ideation"].map((theme, i) => ({ rank: i + 1, theme, domain: THEME_DOMAIN[theme]! })) };
  ok(prepOf(kai).privateLines.length === 0, "duel prep: nothing on file and no calendar duel, no private lines");
  const cal = prepOf(kai, { calendar: { next: `${dayOff(2)}T15:00:00Z`, count60: 3, cadenceDays: 14 } }).privateLines;
  ok(cal.length === 1 && cal[0]!.label === "From your calendar" && /about every 2 weeks/.test(cal[0]!.text), `duel prep: only a calendar duel, only the calendar line (${JSON.stringify(cal)})`);
  const ready = prepOf(kai, { notes: { ...NO_NOTES, readiness: { level: "struggling", date: dayOff(-3) } } }).privateLines;
  ok(ready.length === 1 && ready[0]!.label === fill("{Readiness}") && ready[0]!.text === "Learning, and finding it hard", `duel prep: only a Readiness, only the Readiness line (${JSON.stringify(ready)})`);
  const pathOnly = prepOf(kai, { notes: { ...NO_NOTES, path: { id: "guide", date: dayOff(-3) } } }).privateLines;
  ok(pathOnly.length === 1 && pathOnly[0]!.label === "Their path", `duel prep: only a Path, only the Path line (${JSON.stringify(pathOnly)})`);

  const full: PersonNotes = {
    notes: [
      note(0, { talked: "Roadmap worries, a family emergency last week", quest: "Halfway through the review", followUps: [{ id: "f1", text: "Send the roadmap draft", done: false }, { id: "f2", text: "Send the roadmap draft", done: false }, { id: "f3", text: "Done already", done: true }] }),
      note(1, { talked: "Roadmap planning and hiring", followUps: [{ id: "f4", text: "Book the offsite", done: false }] }),
    ],
    recognitions: [],
    readiness: { level: "capable", date: dayOff(-3) },
    path: { id: "lead", date: dayOff(-30) },
    log: [],
  };
  const v = prepOf(kai, { notes: full, calendar: { next: `${dayOff(2)}T15:00:00Z`, count60: 3, cadenceDays: 14 } });
  const labels = v.privateLines.map((l) => (l.label ?? "").replace(/ \(.*\)$/, ""));
  const want = ["Follow up", "Follow up", fill("{Quest} last time"), "Their path", fill("{Readiness}"), "Last time", "Comes up often", "Possible strain", "From your calendar"];
  ok(JSON.stringify(labels) === JSON.stringify(want), `duel prep: private lines in order, each follow-up once (${JSON.stringify(labels)})`);
  ok(v.privateLines.filter((l) => l.text === "Send the roadmap draft").length === 1 && v.privateLines.some((l) => l.text === "Book the offsite"), "duel prep: two follow-ups that say the same thing are listed once");
  ok(v.privateLines.find((l) => l.label === "Possible strain")?.strain === true, "duel prep: the strain line is marked as strain");
  ok(v.privateLines.find((l) => l.label === fill("{Readiness}"))?.text === "Capable, but unsure", "duel prep: the Readiness line names the Readiness you set");
}

// Each line once: the Readiness's how-to shows once, Lead takes the next line under the same Manager expectation,
// an expectation with nothing left is left out, and a private line that repeats a shared one leaves the private block.
{
  const kai: Person = { name: "Kai Osei", consentDate: "yes", dominantDomains: ["Executing"], themes: ["Achiever", "Focus", "Discipline", "Woo", "Ideation", "Learner"].map((theme, i) => ({ rank: i + 1, theme, domain: THEME_DOMAIN[theme]! })) };
  const lead = (v: C.DuelPrepView) => v.sections[0]!.lines;
  const COACHING_HOW = "Building skill and confidence: explain the why, ask for their ideas, check in often.";
  const BUILD = "Break it into smaller steps, and give specific encouragement about what's improving.";
  const set = prepOf(kai, { notes: { ...NO_NOTES, readiness: { level: "struggling", date: dayOff(-3) } } });
  const focus = set.sections.find((s) => s.title === "Focus")!.lines[0]!;
  ok(focus.label === "Style: Coaching" && focus.text.includes(COACHING_HOW), `duel prep: Focus gives the style the Readiness sets and how to use it (${JSON.stringify(focus)})`);
  ok(ALL_LINES(set).filter((l) => l.text.includes(COACHING_HOW)).length === 1, "duel prep: the coaching how-to shows once");
  ok(lead(set).some((l) => l.text === BUILD), `duel prep: Lead's Coach line is the next Coach line, Build confidence (${JSON.stringify(lead(set))})`);
  if (literal({ microsoft: true, "test-company": false })) ok(lead(set).map((l) => l.label).join(" · ") === "Model · Coach · Care", `duel prep: one Lead line per Manager expectation (${JSON.stringify(lead(set))})`);
  else ok(set.sections[0]!.title === "Lead them this week" && lead(set).length === 3 && lead(set).every((l) => !l.label), `duel prep: no Manager expectations, three unlabelled Lead lines (${JSON.stringify(lead(set))})`);
  ok(!/learning, and finding it hard/i.test(sharedText(set)) && !/learning, and finding it hard/i.test(set.emailHtml("")), "duel prep: the Readiness you set is never quoted in the guidance or the email");

  const unset = prepOf(kai);
  ok(!ALL_LINES(unset).some((l) => /Pick how ready they are/.test(l.text)) && lead(unset).length === 3, `duel prep: without a Readiness, Lead skips the Set readiness prompt (${JSON.stringify(lead(unset))})`);
  ok(unset.sections.find((s) => s.title === "Focus")!.lines[0]!.label === "Style: Directing", "duel prep: without a Readiness or a Quest, the style is suggested from the Quest status");

  for (const id of ["specialist", "lead", "guide", "crossroads"] as const) {
    const v = prepOf(kai, { notes: { ...NO_NOTES, path: { id, date: dayOff(-3) } } });
    const name = pathName(pathById(id)!);
    ok(!sharedText(v).includes(name) && !/Not discussed yet/.test(sharedText(v)), `duel prep: with a Path set, no Lead line names it or says it wasn't discussed (${id})`);
  }

  // Their report says every Coach line Lead could pick, so Coach is left out.
  const mcc = mccForPerson(kai, "struggling", "");
  const coachTexts = mcc.coach.map((l) => l.text);
  const says = coachTexts.filter((x) => x !== COACHING_HOW);
  const report = { name: kai.name, source: "", importedOn: "", themes: Object.fromEntries(kai.themes.slice(0, 3).map((t, i) => [t.theme, { succeed: says[i] ?? "", thrive: says[i + 3] ?? "", blindSpots: [], actions: [], unique: "" }])) } as unknown as PersonInsights;
  ok(says.length <= 5, `duel prep: their report can say every Coach line (${says.length})`);
  const covered = prepOf(kai, { insights: report, notes: { ...NO_NOTES, readiness: { level: "struggling", date: dayOff(-3) } } });
  ok(!lead(covered).some((l) => coachTexts.some((t) => l.text.includes(t))), `duel prep: every Coach line repeats, so Coach is left out (${JSON.stringify(lead(covered))})`);
  ok(lead(covered).length === 2, `duel prep: the other expectations keep their line (${JSON.stringify(lead(covered))})`);

  // A follow-up that repeats a question Ask already shows stays in Ask and leaves the private block.
  const asked = "What would make the next two weeks a win for you?";
  const rep = prepOf(kai, { notes: { ...NO_NOTES, notes: [note(0, { followUps: [{ id: "f", text: `${asked.toUpperCase().replace("?", "")}  `, done: false }, { id: "g", text: "Send the deck", done: false }] })] } });
  ok(rep.sections.find((s) => s.title === "Ask")!.lines.some((l) => l.text === asked), "duel prep: a private line that repeats a shared one stays in the guidance");
  ok(rep.privateLines.length === 1 && rep.privateLines[0]!.text === "Send the deck", `duel prep: and leaves the private block (case, spacing and closing punctuation ignored) (${JSON.stringify(rep.privateLines)})`);
}

// Private notes never leave the Manager's view: one table of every kind of private note, with a Crawler's name
// (one in no Alliance with them, so it has no place in the guidance) and Unicode text injected, checked against
// both exits, every string in the shared sections and the prep email built from them.
{
  const kai: Person = { name: "Kai Osei", consentDate: "yes", dominantDomains: ["Influencing"], themes: ["Woo", "Communication", "Command", "Achiever", "Focus", "Learner"].map((theme, i) => ({ rank: i + 1, theme, domain: THEME_DOMAIN[theme]! })) };
  const zoe: Person = { ...mk(4242, 5), name: "Zoë Ångström" };
  const ada: Person = { ...mk(4243, 34), name: "Ada Lindqvist" };
  const party = { people: [kai, zoe, ada], pairingHistory: [{ key: "x", names: [zoe.name, ada.name], date: "", status: "active", checkIn: "", endedOn: "" }] } as Roster;
  const SAID = ["Zoë Ångström", "李小龍 asked about the 路线图", "Ça dépend 🙂 said Zoë Ångström"];
  type Row = { kind: string; notes: PersonNotes; secret: string; shown: boolean };
  const rows: Row[] = [
    ...SAID.map((s) => ({ kind: "follow-up", notes: { ...NO_NOTES, notes: [note(0, { followUps: [{ id: "f", text: s, done: false }] })] }, secret: s, shown: true })),
    ...SAID.map((s) => ({ kind: "duel note", notes: { ...NO_NOTES, notes: [note(0, { talked: s })] }, secret: s, shown: true })),
    ...SAID.map((s) => ({ kind: "quest last time", notes: { ...NO_NOTES, notes: [note(0, { quest: s })] }, secret: s, shown: true })),
    ...PATH_IDS.filter((id) => id).map((id) => ({ kind: `path ${id}`, notes: { ...NO_NOTES, path: { id: id!, date: dayOff(-5) } }, secret: pathName(pathById(id)!), shown: true })),
    ...READINESS.map((x) => ({ kind: `readiness ${x.id}`, notes: { ...NO_NOTES, readiness: { level: x.id, date: dayOff(-5) } }, secret: x.label, shown: true })),
    { kind: "strain cue", notes: { ...NO_NOTES, notes: [note(0, { talked: "Zoë Ångström had a family emergency 🙂" })] }, secret: "family emergency", shown: true },
    { kind: "recurring topic", notes: { ...NO_NOTES, notes: [note(0, { talked: "Ångström rollout" }), note(1, { talked: "the ångström rollout again" })] }, secret: "ångström", shown: true },
    ...SAID.map((s) => ({ kind: "recognition", notes: { ...NO_NOTES, recognitions: [{ id: "r", date: dayOff(-3), how: s }] }, secret: s, shown: false })),
    ...SAID.map((s) => ({ kind: "log", notes: { ...NO_NOTES, log: [{ date: dayOff(-3), kind: "quest" as const, text: s }] }, secret: s, shown: false })),
  ];
  for (const row of rows)
    for (const me of [undefined, ada]) {
      const v = prepOf(kai, { notes: row.notes, roster: party, me, plan: plan(kai.name, 1), calendar: { next: `${dayOff(1)}T15:00:00Z`, count60: 2, cadenceDays: 14 } });
      const exits: string[] = [];
      eachString(v.sections, (s) => exits.push(s));
      const email = v.emailHtml("");
      const leaked = (s: string) => exits.some((x) => x.toLowerCase().includes(s.toLowerCase())) || email.toLowerCase().includes(s.toLowerCase());
      ok(!leaked(row.secret), `privacy: ${row.kind} "${row.secret}" stays out of the shared sections and the email${me ? " (with your Profile)" : ""}`);
      ok(!leaked("Zoë") && !leaked("Ångström") && !leaked("李小龍") && !leaked("🙂"), `privacy: ${row.kind}: no injected name or text in the shared sections or the email`);
      if (row.shown) ok(privateText(v).toLowerCase().includes(row.secret.toLowerCase()), `privacy: ${row.kind} "${row.secret}" shows in the private block (${privateText(v)})`);
    }
}

console.log(`crawler sheets: ${views}`);
done("crawler-sheet");
