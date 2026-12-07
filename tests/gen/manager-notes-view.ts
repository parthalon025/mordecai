// Runs under every company file.
// Private Recognition and Duel log (1:1 notes) at the manager-notes-view interface:
// what each section shows, the records its forms save, and that a save lands only in
// the private notes file (memory Drive).
import * as N from "@/lib/manager-notes-view";
import { NOTES_PATH, addNote, addRecognition, fetchNotes, type PersonNotes, type Recognition } from "@/lib/manager-notes";
import { createMemoryDrive, setDriveAdapter } from "@/lib/drive";
import { ROSTER_PATH, type Person } from "@/lib/roster";
import { LENGTHS, done, mk, ok } from "./lib/shapes";
import { literal, without } from "./lib/company";
import { inSkin, plainUnderTestCompany } from "./lib/plain";

// The test company runs on Plain: no dungeon word in anything shown.
plainUnderTestCompany();

const person = (name: string, themes: string[]): Person =>
  ({ name, themes: themes.map((theme, i) => ({ rank: i + 1, theme, domain: "Executing" })), dominantDomains: [], consentDate: "" }) as unknown as Person;
const priya = person("Priya Shah", ["Woo", "Communication", "Achiever", "Relator", "Focus", "Learner"]);
const notesOf = (p: Partial<PersonNotes>): Record<string, PersonNotes> => ({ "priya shah": { notes: [], recognitions: [], readiness: null, path: null, log: [], ...p } });
const rec = (date: string, how: string, circle?: Recognition["circle"]): Recognition => ({ id: `${date}-${how}`, date, how, ...(circle ? { circle } : {}) });

/* ---------- Recognition ---------- */
{
  const v = N.recognitionView(priya, undefined);
  ok(v.first === "Priya" && v.last === "No recognition logged yet." && v.recent.length === 0, "nothing logged yet");
  ok(v.summary === `Not recognized yet · ${v.style.label}`, `summary before any recognition (${v.summary})`);
  ok(v.circles === "" && v.gap === "", "no circles line until one is tagged");
  ok(v.tagHint === literal({ microsoft: "Tag recognition Solo, Assist or Combo to track all three circles of impact for Connect.", "test-company": "" }), `tag hint names the circles, if any (${v.tagHint})`);
  ok(v.ideas.length > 0 && v.ideas.length <= 3 && v.ideas[0]!.theme === "Woo", `ideas from natural themes, lead first (${v.ideas.map((i) => i.theme)})`);
  ok(!v.ideas.some((i) => i.theme === "Learner"), "rank 6 is not a natural theme: no idea");

  // Newest first, as the notes file keeps them.
  const log = [rec("2026-10-03", "Demo", "solo"), rec("2026-10-02", "Unblocked Sam", "solo"), rec("2026-09-20", "Thanked"), rec("2026-09-01", "Old")];
  const w = N.recognitionView(priya, notesOf({ recognitions: log }));
  ok(w.last === "Last recognized Oct 3, 2026", `last date (${w.last})`);
  // The test company has no Circles of impact: recognition is unsorted, with no circle on any line.
  const recent = literal({ microsoft: "Oct 3 · Solo · Demo|Oct 2 · Solo · Unblocked Sam|Sep 20 · Thanked", "test-company": "Oct 3 · Demo|Oct 2 · Unblocked Sam|Sep 20 · Thanked" });
  ok(w.recent.map((r) => r.text).join("|") === recent, `three most recent (${w.recent.map((r) => r.text).join("|")})`);
  const tally = literal({ microsoft: "Solo 2 · Assist 0 · Combo 0", "test-company": "" });
  ok(w.circles === tally, `circles tally (${w.circles})`);
  ok(w.summary === `Last recognized Oct 3 · ${w.style.label}${tally ? ` · ${tally}` : ""}`, `summary (${w.summary})`);
  ok(w.gap === literal({ microsoft: "No Assist (contributing to others' success) logged yet. Look for one before their Connect.", "test-company": "" }), `gap once two are tagged (${w.gap})`);
  ok(N.recognitionView(priya, notesOf({ recognitions: [rec("2026-10-03", "Demo", "solo")] })).gap === "", "one tagged: no gap yet");

  ok(N.recognitionDraft("   ", "solo", "2026-10-15") === null, "blank recognition can't save");
  const r = N.recognitionDraft("  Called out her demo  ", "", "2026-10-15")!;
  ok(r.how === "Called out her demo" && r.date === "2026-10-15" && !("circle" in r) && r.id.length > 0, "untagged recognition, trimmed");
  ok(N.recognitionDraft("Demo", "combo", "2026-10-15")!.circle === "combo", "tagged recognition");

  const s = N.recognitionSaved({ solo: 1, assist: 1, combo: 0 }, "combo", "Priya Shah");
  ok(s.title === "Recognition logged" && s.fullCombo === literal({ microsoft: true, "test-company": false }), "third circle: Full Combo, only with circles of impact");
  ok(s.description === literal({ microsoft: "Priya Shah · Combo (building on others' work)", "test-company": "Priya Shah" }), `toast names a circle the company has (${s.description})`);
  ok(!N.recognitionSaved({ solo: 1, assist: 1, combo: 0 }, "", "Priya Shah").fullCombo, "untagged: no Full Combo");
  ok(N.recognitionSaved({ solo: 0, assist: 0, combo: 0 }, "", "Priya Shah").description === "Priya Shah", "untagged toast");

  for (const len of LENGTHS)
    for (let i = 0; i < 6; i++) {
      const p = mk(i * 31 + len, len, i % 2 === 0);
      const iv = N.recognitionView(p, undefined);
      const top = new Set(p.themes.filter((t) => t.rank <= 5).map((t) => t.theme));
      ok(iv.ideas.length <= 3 && iv.ideas.every((x) => top.has(x.theme)), `[${len}] ideas only from the Top 5`);
    }
}

/* ---------- Duel log ---------- */
{
  ok(N.duelLogView("Priya Shah", undefined, true, false).summary === "Loading your notes…", "loading");
  const none = N.duelLogView("Priya Shah", undefined, false, false);
  ok(none.summary === inSkin({ dungeon: "No duels logged with Priya yet.", plain: "No 1:1s logged with Priya yet." }) && none.total === 0 && none.toggle === "", "no notes");

  const form = { date: "2026-10-01", talked: "  Client escalations  ", quest: " Kicked off ", followUps: "- Intro to the platform guild\n* Share the Q3 roadmap\n•   Book the demo\n\n   \n" };
  ok(!N.canSaveNote({ ...form, date: "" }) && N.noteDraft({ ...form, date: "" }) === null, "no date: can't save");
  ok(!N.canSaveNote({ date: "2026-10-01", talked: " ", quest: "", followUps: "\n" }), "nothing written: can't save");
  ok(N.canSaveNote({ date: "2026-10-01", talked: "", quest: "", followUps: "x" }), "a follow-up alone is enough");
  const n = N.noteDraft(form)!;
  ok(n.talked === "Client escalations" && n.quest === "Kicked off", "text trimmed");
  ok(n.followUps.map((f) => f.text).join("|") === "Intro to the platform guild|Share the Q3 roadmap|Book the demo", `follow-ups: one per line, bullets dropped (${n.followUps.map((f) => f.text)})`);
  ok(n.followUps.every((f) => !f.done && f.id) && new Set(n.followUps.map((f) => f.id)).size === 3, "follow-ups open, each with its own id");

  const one = N.duelLogView("Priya Shah", notesOf({ notes: [n] }), false, false);
  ok(one.summary === inSkin({ dungeon: "1 duel logged · last Oct 1 · 3 open follow-ups", plain: "1 1:1 logged · last Oct 1 · 3 open follow-ups" }), `one note (${one.summary})`);
  ok(one.open.map((o) => o.from).join() === "· from Oct 1,· from Oct 1,· from Oct 1", "follow-ups say which duel");

  const notes = ["2026-10-05", "2026-09-28", "2026-09-14", "2026-09-01", "2026-08-20"].map((date, i) => ({
    id: `n${i}`,
    date,
    talked: "",
    quest: "",
    followUps: [{ id: `f${i}`, text: `Item ${i}`, done: i === 0 }, { id: `e${i}`, text: "  ", done: false }],
  }));
  const five = N.duelLogView("Priya Shah", notesOf({ notes }), false, false);
  ok(five.summary === inSkin({ dungeon: "5 duels logged · last Oct 5 · 4 open follow-ups", plain: "5 1:1s logged · last Oct 5 · 4 open follow-ups" }), `five notes (${five.summary})`);
  ok(five.open.map((o) => o.item.text).join() === "Item 4,Item 3,Item 2,Item 1", "open follow-ups oldest first; done and blank left out");
  ok(five.shown.length === 3 && five.shown[0]!.date === "2026-10-05" && five.toggle === "Show all 5", "history shows the latest three");
  const all = N.duelLogView("Priya Shah", notesOf({ notes }), false, true);
  ok(all.shown.length === 5 && all.toggle === "Show fewer", "show all");
  ok(N.duelLogView("Priya Shah", notesOf({ notes: notes.slice(0, 3) }), false, false).toggle === "", "three notes: no toggle");
  const oneOpen = N.duelLogView("Priya Shah", notesOf({ notes: [notes[1]!] }), false, false);
  ok(oneOpen.summary.endsWith("· 1 open follow-up"), "singular follow-up");

  ok(N.noteDateLabel("2026-10-05") === "Mon, Oct 5, 2026", "history date");
  ok(N.deleteNoteLabel("2026-10-05") === "Delete the note from Oct 5, 2026", "delete button name");
  const p = N.deleteNotePrompt("2026-10-05");
  ok(p.title === inSkin({ dungeon: "Delete this duel (1:1) note?", plain: "Delete this 1:1 note?" }) && p.description === "The note from Oct 5, 2026 and its follow-ups will be removed." && p.confirmLabel === "Delete" && p.destructive, "delete confirm");
  ok(N.SAVE_ERROR === "Couldn't save to OneDrive. Try again.", "save error");
}

/* ---------- Saves stay private (memory Drive) ---------- */
{
  const roster = JSON.stringify({ people: [{ name: "Priya Shah", themes: [] }], pairingHistory: [] });
  const drive = createMemoryDrive({ [ROSTER_PATH]: roster });
  setDriveAdapter(drive);
  const note = N.noteDraft({ date: "2026-10-01", talked: "SECRET-NOTE-TEXT", quest: "", followUps: "Send the Q3 roadmap" })!;
  await addNote("Priya Shah", note);
  await addRecognition("Priya Shah", N.recognitionDraft("Thanked in all-hands", "assist", "2026-10-02")!);
  const saved = await fetchNotes();
  const v = N.duelLogView("Priya Shah", saved, false, false);
  ok(v.total === 1 && v.open[0]?.item.text === "Send the Q3 roadmap", "note read back through the notes file");
  ok(N.recognitionView(priya, saved).recent[0]?.text.endsWith("Thanked in all-hands") === true, "recognition read back");
  ok(N.recognitionView(priya, saved).circles === literal({ microsoft: "Solo 0 · Assist 1 · Combo 0", "test-company": "" }), "recognition read back, by circle if the company has them");
  ok([...drive.files.keys()].sort().join() === [NOTES_PATH, ROSTER_PATH].sort().join(), `only the notes file is written (${[...drive.files.keys()]})`);
  ok(drive.files.get(ROSTER_PATH) === roster, "roster untouched");
  ok(!/SECRET-NOTE-TEXT|Thanked in all-hands/.test(drive.files.get(ROSTER_PATH)!), "notes never in the roster");
}

/* ---------- Saved circle ids the model doesn't know are kept on read and write, and not shown ---------- */
{
  const unknown = literal({ microsoft: "retired", "test-company": "solo" }); // "solo" is Microsoft's, and the test company has no circles
  const before = { version: 1, people: { "priya shah": { notes: [], recognitions: [{ id: "r1", date: "2026-10-03", how: "Demo", circle: unknown }], readiness: null, path: null, log: [] } } };
  const drive = createMemoryDrive({ [NOTES_PATH]: JSON.stringify(before) });
  setDriveAdapter(drive);
  const read = await fetchNotes();
  ok(read["priya shah"]?.recognitions[0]?.circle === unknown, "a saved circle id the model doesn't know is kept on read");
  ok(N.recognitionView(priya, read).recent[0]?.text === "Oct 3 · Demo", "and not shown");
  await addRecognition("Priya Shah", N.recognitionDraft("Thanked in all-hands", "", "2026-10-04")!);
  const after = JSON.parse(drive.files.get(NOTES_PATH)!) as typeof before;
  ok(after.people["priya shah"].recognitions.find((r) => r.id === "r1")?.circle === unknown, "and kept when the notes file is written again");
}
await without(["performanceConversation"], () => {
  const log = [rec("2026-10-03", "Demo", "solo"), rec("2026-10-02", "Unblocked Sam", "solo")];
  const v = N.recognitionView(priya, notesOf({ recognitions: log }));
  ok(v.gap === literal({ microsoft: "No Assist (contributing to others' success) logged yet. Look for one.", "test-company": "" }), `no Performance conversation: the gap names none (${v.gap})`);
  ok(v.tagHint === literal({ microsoft: "Tag recognition Solo, Assist or Combo to track all three circles of impact.", "test-company": "" }), `no Performance conversation: the hint names none (${v.tagHint})`);
});

done("manager-notes-view");
