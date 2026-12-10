// The one way a person's name is compared to a roster name (#57): spacing and case never matter, accents are kept as written.
import { mailKey, nameKey, namedIn, namesMatch, removeNames } from "@/lib/names";
import { insightsFor, normalizeInsights } from "@/lib/insights-store";
import { normalizeNotes } from "@/lib/manager-notes";
import { done, ok } from "./lib/shapes";

ok(nameKey("Avery Brooks") === "avery brooks", "a name key is lower case");
ok(nameKey("  Avery Brooks  ") === "avery brooks", "leading and trailing spaces do not count");
ok(nameKey("Avery   Brooks") === "avery brooks", "inner spaces collapse to one");
ok(nameKey("Avery\t\u00a0Brooks\n") === "avery brooks", "tabs, non-breaking and line-break spaces count as spaces");
ok(nameKey("AVERY BROOKS") === nameKey("avery brooks"), "case does not count");
ok(nameKey("Zoë Nguyễn") === "zoë nguyễn", "accents are kept as written");
ok(nameKey("Zoe Nguyen") !== nameKey("Zoë Nguyễn"), "an unaccented name is another name");
ok(nameKey("") === "" && nameKey("   ") === "", "an empty name has an empty key");

ok(namesMatch("Avery Brooks", " avery  BROOKS "), "the same name in another spacing and case matches");
ok(namesMatch(" avery  BROOKS ", "Avery Brooks"), "matching is symmetric");
ok(!namesMatch("Avery Brooks", "Avery Brook"), "a different name does not match");
ok(!namesMatch("Avery", "Avery Brooks"), "a first name alone is not the full name");
ok(!namesMatch("Zoe", "Zoë"), "accents are not folded");
ok(!namesMatch("", "   "), "two blank names are nobody");
ok(!namesMatch(undefined, "Avery"), "a missing name matches nothing");
ok(!namesMatch(42, "Avery"), "a non-text name matches nothing");

ok(mailKey("  Ola@Contoso.com ") === "ola@contoso.com" && mailKey("OLA@CONTOSO.COM") === mailKey("ola@contoso.com"), "a sign-in address is trimmed and compared in any case");

/* ---------- Names in text: replaced with "[person]", privacy first (#58) ---------- */
{
  const avery = ["Avery Brooks"];
  ok(removeNames("Avery-led review, Avery's idea", avery) === "[person]-led review, [person]'s idea", `a name joined by a hyphen is scrubbed: ${removeNames("Avery-led review, Avery's idea", avery)}`);
  ok(removeNames("the Brooks-Avery handover", avery) === "the Brooks-[person] handover", "on either side of the hyphen");
  ok(removeNames("avery brooks-led review", avery) === "[person]-led review", "a full name too, in any case");
  ok(removeNames("A third-party tool from Averyville", avery) === "A third-party tool from Averyville", "a word that only contains a name stays: no one called Party is on the list");
  ok(removeNames("Mary-Jane Watts and Mary-Jane", ["Mary-Jane Watts"]) === "[person] and [person]", "a hyphenated name is one name");
  ok(removeNames("Night Shift review, then night shift", [], { groups: ["Night  Shift"] }) === "[person] review, then [person]", "a Guild name goes whole, in any case and spacing");
  ok(removeNames("Night falls on The Builders' desk", [], { groups: ["Night Shift", "The Builders"] }) === "Night falls on [person]' desk", "a Guild name's first word alone stays: it is not a person's first name");
  ok(removeNames("Avery's Guild met; Avery spoke", ["Avery Brooks"], { groups: ["Avery's Guild"] }) === "[person] met; [person] spoke", "names and Guild names together");
}

/* ---------- A name someone who stays has is never rewritten (ADR 0013) ---------- */
{
  const keep = ["Avery Chen", "Mika Jordan", "Ana Li Chen"];
  const out = (text: string, names: string[]) => removeNames(text, names, { keep });
  ok(out("Avery Brooks hands over to Avery Chen", ["Avery Brooks"]) === "[person] hands over to Avery Chen", "the leaver's full name goes, a remaining Crawler's stays");
  ok(out("Avery asks, AVERY decides", ["Avery Brooks"]) === "Avery asks, AVERY decides", "a first name alone stays when someone who stays has it");
  ok(out("Jordan asks Mika  Jordan", ["Jordan Lee"]) === "[person] asks Mika  Jordan", "a first name alone goes when no one who stays has it, never out of a remaining Crawler's full name");
  ok(out("Ana Li briefs Ana Li Chen", ["Ana Li"]) === "[person] briefs Ana Li Chen", "a remaining Crawler's longer name that starts with the leaver's stays whole");
  ok(removeNames("Avery asks", ["Avery Brooks"], { keep: ["avery"] }) === "Avery asks", "a one-word name that stays is a first name too, in any case");
}

/* ---------- Remove's yes-or-no form: it says yes exactly when the scrub would change the text (#148) ---------- */
{
  const avery = ["Avery Brooks"];
  ok(namedIn("Avery asked twice", avery) && namedIn("AVERY BROOKS signed", avery) && namedIn("by avery  brooks", avery), "a first name as written or in capitals, a full name in any case and spacing");
  ok(!namedIn("avery asked", avery), "a first name in lower case is an ordinary word, as the scrub treats it");
  ok(namedIn("Avery-led review", avery) && !namedIn("A third-party tool from Averyville", avery) && !namedIn("", avery) && !namedIn("Avery asked", []), "a hyphen joins, a longer word does not, no text or no names say no");
  ok(namedIn("Night Shift met", [], { groups: ["Night  Shift"] }) && !namedIn("Night falls", [], { groups: ["Night Shift"] }), "a Guild name goes whole");
  const keep = ["Avery Chen", "Mika Jordan"];
  ok(!namedIn("Avery asks", avery, { keep }), "a first name a Crawler who stays also has is not found alone");
  ok(namedIn("Jordan asks Mika  Jordan", ["Jordan Lee"], { keep }) && !namedIn("Mika  Jordan asks", ["Jordan Lee"], { keep }), "a first name no one who stays has is found, never inside a stayer's full name");
  ok(namedIn("Avery Brooks hands over to Avery Chen", avery, { keep }) && !namedIn("Avery Chen", avery, { keep }), "the leaver's full name is found beside a stayer's, a stayer's alone is not");
  // Over every mix of the pieces, the form and the scrub never disagree. namedIn is the scrub today; this guards any faster rewrite of it
  // (a regex test without the replace) against drifting from removeNames.
  const people = ["Avery Brooks", "Jordan Lee", "Zoë Nguyễn", "Ola", "Mary-Jane Watts", "Ng Vu", "Mika Jordan", "Avery Chen"];
  const bits = ["Avery", "AVERY", "avery", "Brooks", "Jordan", "Jordan Lee", "mika  jordan", "Zoë", "Zoe", "ola", "Ola", "Mary-Jane", "Mary-Jane Watts", "Ng", "fleet", "Averyville", "[person]", "and", "-", "'s", "."];
  let seed = 148;
  const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2 ** 31), Math.floor((seed / 2 ** 31) * n));
  const some = <T,>(xs: T[], max: number) => Array.from({ length: rnd(max + 1) }, () => xs[rnd(xs.length)]!);
  let disagree = 0, yes = 0, no = 0;
  for (let i = 0; i < 3000; i++) {
    const text = some(bits, 6).join(rnd(2) ? " " : "");
    const names = some(people, 3);
    const o = { keep: some(people, 3), groups: rnd(4) === 0 ? some(["Night Shift", "Avery's Guild"], 1) : [] };
    const scrubbed = removeNames(text, names, o) !== text;
    scrubbed ? yes++ : no++;
    if (namedIn(text, names, o) !== scrubbed) disagree++;
  }
  ok(disagree === 0 && yes > 200 && no > 200, `the yes-or-no form agrees with the scrub over 3,000 random texts (${yes} yes, ${no} no, ${disagree} disagree)`);
}

/* ---------- Files saved under an older key still read whole ---------- */
{
  const note = (id: string, date: string) => ({ id, date, talked: id, quest: "", followUps: [] });
  const saved = {
    version: 1,
    people: {
      "avery  brooks": { notes: [note("n1", "2026-01-01")], recognitions: [{ id: "r1", date: "2026-01-02", how: "a" }], readiness: { level: "capable", date: "2026-01-03" }, path: null, log: [{ date: "2026-01-03", kind: "readiness", text: "x" }] },
      "Avery Brooks ": { notes: [note("n2", "2026-02-01")], recognitions: [{ id: "r2", date: "2026-02-02", how: "b" }], readiness: { level: "ready", date: "2026-02-03" }, path: { id: "lead", date: "2026-02-04" }, log: [{ date: "2026-02-03", kind: "readiness", text: "y" }] },
      "elena ruiz": { notes: [note("n3", "2026-03-01")] },
    },
  };
  const n = normalizeNotes(saved).people;
  ok(Object.keys(n).sort().join("|") === "avery brooks|elena ruiz", `entries are re-keyed through nameKey: ${Object.keys(n)}`);
  ok(n["elena ruiz"]!.notes.length === 1, "a double-spaced key reads back under its name key");
  const a = n["avery brooks"]!;
  ok(a.notes.map((x) => x.id).join() === "n1,n2" && a.recognitions.map((x) => x.id).join() === "r1,r2", "two colliding keys keep both notes and recognitions");
  ok(a.log.length === 2 && a.log[0]!.text === "y", "the log keeps both entries, newest first");
  ok(a.readiness?.level === "ready" && a.path?.id === "lead", "a single value keeps the newer");
  const tie = normalizeNotes({ version: 1, people: { "a  b": { readiness: { level: "new", date: "2026-01-01" } }, "A B": { readiness: { level: "ready", date: "2026-01-01" } } } }).people["a b"]!;
  ok(tie.readiness?.level === "new", "on a tie the first single value stays");

  const ins = (importedOn: string, themes: string[]) => ({ name: "Avery Brooks", source: "s", importedOn, themes: Object.fromEntries(themes.map((t) => [t, { summary: t }])) });
  const i = normalizeInsights({ version: 1, people: { "avery  brooks": ins("2026-01-01", ["Focus"]), "AVERY BROOKS": ins("2026-02-01", ["Learner"]), "zoë": ins("2026-01-01", ["Input"]) } }).people;
  ok(Object.keys(i).sort().join("|") === "avery brooks|zoë", "insights entries are re-keyed through nameKey");
  ok(insightsFor(i, "Avery  Brooks")?.importedOn === "2026-02-01", "the newer import's fields win");
  ok(Object.keys(insightsFor(i, "avery brooks")!.themes).sort().join() === "Focus,Learner", "both entries' themes are kept");
  ok(normalizeInsights(null).people && Object.keys(normalizeInsights({ people: { x: null } }).people).length === 0, "a bad file or entry reads as empty");
}

done("names");
