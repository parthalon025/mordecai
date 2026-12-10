// Runs under every company file.
// Crawler sheet view model across profile depths (1–34 themes), party sizes and what's on file.
import * as C from "@/lib/crawler-sheet";
import { emptyPlan, STATUS_LABEL } from "@/lib/development";
import { DOMAINS, THEME_DOMAIN, firstName, type Person } from "@/lib/roster";
import type { PersonInsights } from "@/lib/insights-store";
import type { Resolution } from "@/lib/directory";
import { LENGTHS, SIZES, done, mk, ok, plan, roster, scan, scanDraft } from "./lib/shapes";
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

console.log(`crawler sheets: ${views}`);
done("crawler-sheet");
