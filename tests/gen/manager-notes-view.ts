// Private Recognition and Duel log (1:1 notes) at the manager-notes-view interface:
// what each section shows, the records its forms save, and that a save lands only in
// the private notes file (memory Drive).
import * as N from "@/lib/manager-notes-view";
import { NOTES_PATH, addNote, addRecognition, fetchNotes, type PersonNotes, type Recognition } from "@/lib/manager-notes";
import { createMemoryDrive, setDriveAdapter } from "@/lib/drive";
import { ROSTER_PATH, type Person } from "@/lib/roster";
import { LENGTHS, done, mk, ok } from "./lib/shapes";
import { MICROSOFT, TEST_COMPANY, underCompany, without } from "./lib/company";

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
  ok(v.tagHint === "Tag recognition Solo, Assist or Combo to track all three circles of impact for Connect.", `tag hint names the circles (${v.tagHint})`);
  ok(v.ideas.length > 0 && v.ideas.length <= 3 && v.ideas[0]!.theme === "Woo", `ideas from natural themes, lead first (${v.ideas.map((i) => i.theme)})`);
  ok(!v.ideas.some((i) => i.theme === "Learner"), "rank 6 is not a natural theme: no idea");

  // Newest first, as the notes file keeps them.
  const log = [rec("2026-10-03", "Demo", "solo"), rec("2026-10-02", "Unblocked Sam", "solo"), rec("2026-09-20", "Thanked"), rec("2026-09-01", "Old")];
  const w = N.recognitionView(priya, notesOf({ recognitions: log }));
  ok(w.last === "Last recognized Oct 3, 2026", `last date (${w.last})`);
  ok(w.recent.map((r) => r.text).join("|") === "Oct 3 · Solo · Demo|Oct 2 · Solo · Unblocked Sam|Sep 20 · Thanked", `three most recent (${w.recent.map((r) => r.text).join("|")})`);
  ok(w.circles === "Solo 2 · Assist 0 · Combo 0", `circles tally (${w.circles})`);
  ok(w.summary === `Last recognized Oct 3 · ${w.style.label} · Solo 2 · Assist 0 · Combo 0`, `summary (${w.summary})`);
  ok(w.gap === "No Assist (contributing to others' success) logged yet. Look for one before their Connect.", `gap once two are tagged (${w.gap})`);
  ok(N.recognitionView(priya, notesOf({ recognitions: [rec("2026-10-03", "Demo", "solo")] })).gap === "", "one tagged: no gap yet");

  ok(N.recognitionDraft("   ", "solo", "2026-10-15") === null, "blank recognition can't save");
  const r = N.recognitionDraft("  Called out her demo  ", "", "2026-10-15")!;
  ok(r.how === "Called out her demo" && r.date === "2026-10-15" && !("circle" in r) && r.id.length > 0, "untagged recognition, trimmed");
  ok(N.recognitionDraft("Demo", "combo", "2026-10-15")!.circle === "combo", "tagged recognition");

  const s = N.recognitionSaved({ solo: 1, assist: 1, combo: 0 }, "combo", "Priya Shah");
  ok(s.fullCombo && s.title === "Recognition logged" && s.description === "Priya Shah · Combo (building on others' work)", "third circle: Full Combo");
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
  ok(none.summary === "No duels logged with Priya yet." && none.total === 0 && none.toggle === "", "no notes");

  const form = { date: "2026-10-01", talked: "  Client escalations  ", quest: " Kicked off ", followUps: "- Intro to the platform guild\n* Share the Q3 roadmap\n•   Book the demo\n\n   \n" };
  ok(!N.canSaveNote({ ...form, date: "" }) && N.noteDraft({ ...form, date: "" }) === null, "no date: can't save");
  ok(!N.canSaveNote({ date: "2026-10-01", talked: " ", quest: "", followUps: "\n" }), "nothing written: can't save");
  ok(N.canSaveNote({ date: "2026-10-01", talked: "", quest: "", followUps: "x" }), "a follow-up alone is enough");
  const n = N.noteDraft(form)!;
  ok(n.talked === "Client escalations" && n.quest === "Kicked off", "text trimmed");
  ok(n.followUps.map((f) => f.text).join("|") === "Intro to the platform guild|Share the Q3 roadmap|Book the demo", `follow-ups: one per line, bullets dropped (${n.followUps.map((f) => f.text)})`);
  ok(n.followUps.every((f) => !f.done && f.id) && new Set(n.followUps.map((f) => f.id)).size === 3, "follow-ups open, each with its own id");

  const one = N.duelLogView("Priya Shah", notesOf({ notes: [n] }), false, false);
  ok(one.summary === "1 duel logged · last Oct 1 · 3 open follow-ups", `one note (${one.summary})`);
  ok(one.open.map((o) => o.from).join() === "· from Oct 1,· from Oct 1,· from Oct 1", "follow-ups say which duel");

  const notes = ["2026-10-05", "2026-09-28", "2026-09-14", "2026-09-01", "2026-08-20"].map((date, i) => ({
    id: `n${i}`,
    date,
    talked: "",
    quest: "",
    followUps: [{ id: `f${i}`, text: `Item ${i}`, done: i === 0 }, { id: `e${i}`, text: "  ", done: false }],
  }));
  const five = N.duelLogView("Priya Shah", notesOf({ notes }), false, false);
  ok(five.summary === "5 duels logged · last Oct 5 · 4 open follow-ups", `five notes (${five.summary})`);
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
  ok(p.title === "Delete this duel (1:1) note?" && p.description === "The note from Oct 5, 2026 and its follow-ups will be removed." && p.confirmLabel === "Delete" && p.destructive, "delete confirm");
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
  ok(N.recognitionView(priya, saved).circles === "Solo 0 · Assist 1 · Combo 0", "recognition read back");
  ok([...drive.files.keys()].sort().join() === [NOTES_PATH, ROSTER_PATH].sort().join(), `only the notes file is written (${[...drive.files.keys()]})`);
  ok(drive.files.get(ROSTER_PATH) === roster, "roster untouched");
  ok(!/SECRET-NOTE-TEXT|Thanked in all-hands/.test(drive.files.get(ROSTER_PATH)!), "notes never in the roster");
}

/* ---------- Under the test company: no Circles of impact, so recognition is unsorted ---------- */
await underCompany(TEST_COMPANY, async () => {
  const log = [rec("2026-10-03", "Demo", "solo"), rec("2026-10-02", "Unblocked Sam", "assist"), rec("2026-09-20", "Thanked")];
  const v = N.recognitionView(priya, notesOf({ recognitions: log }));
  ok(v.recent.map((r) => r.text).join("|") === "Oct 3 · Demo|Oct 2 · Unblocked Sam|Sep 20 · Thanked", `test company: no circle on any line (${v.recent.map((r) => r.text).join("|")})`);
  ok(v.circles === "" && v.gap === "", `test company: no circles line, no gap (${v.circles}|${v.gap})`);
  ok(v.summary === `Last recognized Oct 3 · ${v.style.label}`, `test company: summary without circles (${v.summary})`);
  ok(v.tagHint === "", "test company: no hint to tag circles");
  const s = N.recognitionSaved({}, "", "Priya Shah");
  ok(!s.fullCombo && s.description === "Priya Shah", "test company: no Full Combo");

  // Saved circle ids the test company doesn't know are kept on read and write, and not shown.
  const before = { version: 1, people: { "priya shah": { notes: [], recognitions: [{ id: "r1", date: "2026-10-03", how: "Demo", circle: "solo" }], readiness: null, path: null, log: [] } } };
  const drive = createMemoryDrive({ [NOTES_PATH]: JSON.stringify(before) });
  setDriveAdapter(drive);
  const read = await fetchNotes();
  ok(read["priya shah"]?.recognitions[0]?.circle === "solo", "test company: a saved circle id it doesn't know is kept on read");
  ok(N.recognitionView(priya, read).recent[0]?.text === "Oct 3 · Demo", "test company: and not shown");
  await addRecognition("Priya Shah", N.recognitionDraft("Thanked in all-hands", "", "2026-10-04")!);
  const after = JSON.parse(drive.files.get(NOTES_PATH)!) as typeof before;
  const kept = after.people["priya shah"].recognitions.find((r) => r.id === "r1");
  ok(kept?.circle === "solo", "test company: and kept when the notes file is written again");
});
await underCompany(without(MICROSOFT, "performanceConversation"), () => {
  const log = [rec("2026-10-03", "Demo", "solo"), rec("2026-10-02", "Unblocked Sam", "solo")];
  const v = N.recognitionView(priya, notesOf({ recognitions: log }));
  ok(v.gap === "No Assist (contributing to others' success) logged yet. Look for one.", `no Performance conversation: the gap names none (${v.gap})`);
  ok(v.tagHint === "Tag recognition Solo, Assist or Combo to track all three circles of impact.", `no Performance conversation: the hint names none (${v.tagHint})`);
});
{
  // Back on Microsoft's file, the same saved id is shown again.
  const drive = createMemoryDrive({ [NOTES_PATH]: JSON.stringify({ version: 1, people: { "priya shah": { notes: [], recognitions: [{ id: "r1", date: "2026-10-03", how: "Demo", circle: "solo" }], readiness: null, path: null, log: [] } } }) });
  setDriveAdapter(drive);
  ok(N.recognitionView(priya, await fetchNotes()).recent[0]?.text === "Oct 3 · Solo · Demo", "Microsoft: the kept circle id shows again");
}

done("manager-notes-view");
