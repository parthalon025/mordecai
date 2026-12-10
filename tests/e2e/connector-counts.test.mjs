// node tests/e2e/connector-counts.test.mjs
// Pins the connector-operation counts (tests/e2e/connector-counts.mjs): each journey's count of connector calls
// is saved as a baseline and a later run is compared with it, naming the journey and the operation whose count
// differs. Order is never compared. No browser starts: the counts are built here the way the harness builds them.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { countCall, countJourney, describeDifference, loadBaseline, newCounts, saveBaseline, compareCounts, widenBaseline } from "./connector-counts.mjs";

let bad = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) bad++; };

/** Counts for { journey: [[src, op], ...] }, calls made in the order written. */
const built = (journeys) => {
  const counts = newCounts();
  for (const [journey, calls] of Object.entries(journeys)) { countJourney(counts, journey); for (const [src, op] of calls) countCall(counts, journey, src, op); }
  return counts;
};
/** A baseline captured from one run, or from several (each widens a count that varied). */
const captured = (...runs) => runs.reduce((ranges, run) => widenBaseline(ranges, built(run)), null);
const SAVE = ["onedriveforbusiness", "UpdateFile"], READ = ["onedriveforbusiness", "GetFileContentByPath"], MAIL = ["office365", "SendEmailV2"];

// Counting.
const counted = built({ "party: edit saves": [READ, SAVE, READ] });
check("a journey's calls are counted per connector and operation", JSON.stringify(counted["party: edit saves"]) === JSON.stringify({ "onedriveforbusiness.GetFileContentByPath": 2, "onedriveforbusiness.UpdateFile": 1 }));
check("the same operation on another connector is counted apart", built({ j: [["onedriveforbusiness", "UpdateFile"], ["sharepointonline", "UpdateFile"]] }).j["sharepointonline.UpdateFile"] === 1);

// A poll's count follows how long the journey ran, not what the app does; a photo's follows how a page happens to mount.
// Such an operation counts as called.
const FORM = ["microsoftforms", "GetFormResponseById"], PHOTO = ["office365users", "UserPhoto_V2"];
const once = built({ "boss: vote": [FORM, FORM, FORM, READ], "people: faces": [PHOTO, PHOTO, PHOTO, PHOTO, PHOTO, PHOTO] });
check("an operation the app polls on a timer counts as called once, however often it was asked", once["boss: vote"]["microsoftforms.GetFormResponseById"] === 1 && once["boss: vote"]["onedriveforbusiness.GetFileContentByPath"] === 1);
check("so does a photo, which loads as the page mounts", once["people: faces"]["office365users.UserPhoto_V2"] === 1);
check("the poll's count never differs between runs", compareCounts(captured({ "boss: vote": [FORM] }), built({ "boss: vote": Array(40).fill(FORM) })).length === 0);
check("an operation that counts once still differs when it is not called at all", compareCounts(captured({ "boss: vote": [FORM] }), built({ "boss: vote": [] })).length === 1);

// Comparing.
const baseline = captured({ "party: edit saves": [READ, SAVE, READ], "mail: sends": [MAIL] });
check("equal counts differ nowhere", compareCounts(baseline, built({ "party: edit saves": [READ, SAVE, READ], "mail: sends": [MAIL] })).length === 0);
check("order is not compared", compareCounts(baseline, built({ "mail: sends": [MAIL], "party: edit saves": [SAVE, READ, READ] })).length === 0);

const more = compareCounts(baseline, built({ "party: edit saves": [READ, SAVE, SAVE, READ], "mail: sends": [MAIL] }));
check("a higher count names the journey and the operation, with both counts", more.length === 1 && more[0].journey === "party: edit saves" && more[0].operation === "onedriveforbusiness.UpdateFile" && more[0].min === 1 && more[0].max === 1 && more[0].now === 2);
check("the failure line names the journey and the operation", describeDifference(more[0]) === "[party: edit saves] onedriveforbusiness.UpdateFile: was 1, now 2");

const fewer = compareCounts(baseline, built({ "party: edit saves": [READ, SAVE, READ], "mail: sends": [] }));
check("an operation that stopped being called reads now 0", fewer.length === 1 && fewer[0].journey === "mail: sends" && fewer[0].operation === "office365.SendEmailV2" && fewer[0].min === 1 && fewer[0].max === 1 && fewer[0].now === 0);

const added = compareCounts(baseline, built({ "party: edit saves": [READ, SAVE, READ, MAIL], "mail: sends": [MAIL] }));
check("an operation that was never called before reads was 0", added.length === 1 && added[0].operation === "office365.SendEmailV2" && added[0].min === 0 && added[0].max === 0 && added[0].now === 1);

const two = compareCounts(baseline, built({ "party: edit saves": [SAVE, SAVE], "mail: sends": [MAIL, MAIL] }));
check("every differing operation is named, across journeys", two.length === 3);

// A count that varies between runs of the same main: the baseline keeps the range every capture saw.
const varied = captured({ "party: edit saves": [READ, SAVE, READ] }, { "party: edit saves": [READ, SAVE, READ, READ, READ] }, { "party: edit saves": [READ, READ, READ, READ] });
const within = (reads, saves) => compareCounts(varied, built({ "party: edit saves": [...Array(reads).fill(READ), ...Array(saves).fill(SAVE)] }));
check("a count inside the range every capture saw is not a difference", within(3, 1).length === 0 && within(2, 1).length === 0 && within(4, 1).length === 0 && within(4, 0).length === 0);
const above = within(5, 1);
check("a count outside the range is one, and says the range", above.length === 1 && describeDifference(above[0]) === "[party: edit saves] onedriveforbusiness.GetFileContentByPath: was 2 to 4, now 5");
const below = within(2, 2);
check("an operation that varied between 0 and 1 is a difference only past 1", below.length === 1 && below[0].operation === "onedriveforbusiness.UpdateFile" && describeDifference(below[0]) === "[party: edit saves] onedriveforbusiness.UpdateFile: was 0 to 1, now 2");
check("a capture of another journey leaves this one's range alone", compareCounts(widenBaseline(varied, built({ "mail: sends": [MAIL] })), built({ "party: edit saves": [READ, READ, READ, SAVE] })).length === 0);
check("widening does not change the baseline it widens", compareCounts(varied, built({ "party: edit saves": [READ, READ, READ, READ, READ, READ] })).length === 1 && within(4, 1).length === 0);

// A journey that made no connector calls still counts as having run.
const quiet = built({ "layout: wraps": [] });
check("a journey with no calls is recorded as an empty count", JSON.stringify(quiet) === JSON.stringify({ "layout: wraps": {} }));

// Journeys the baseline and the run do not share.
const full = compareCounts(baseline, built({ "party: edit saves": [READ, SAVE, READ] }), { full: true });
check("a full run that lacks a baseline journey names it", full.length === 1 && full[0].journey === "mail: sends" && describeDifference(full[0]) === "[mail: sends] did not run, and the baseline has it");
check("a filtered run leaves the journeys it did not run alone", compareCounts(baseline, built({ "party: edit saves": [READ, SAVE, READ] }), { full: false }).length === 0);
for (const f of [true, false]) {
  const fresh = compareCounts(baseline, built({ "party: edit saves": [READ, SAVE, READ], "mail: sends": [MAIL], "new: journey": [READ] }), { full: f });
  check(`a journey the baseline lacks is named (full: ${f})`, fresh.length === 1 && fresh[0].journey === "new: journey" && describeDifference(fresh[0]) === "[new: journey] is not in the baseline");
}

// Saving and loading.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "connector-counts-"));
try {
  const file = path.join(dir, "nested", "baseline.json");
  saveBaseline(file, { commit: "abc1234", counts: baseline });
  const back = loadBaseline(file);
  check("a saved baseline loads back as saved", back.commit === "abc1234" && compareCounts(back.counts, built({ "party: edit saves": [READ, SAVE, READ], "mail: sends": [MAIL] }), { full: true }).length === 0);
  check("a baseline counts one capture unless told more", back.captures === 1);
  saveBaseline(file, { commit: "abc1234", captures: 3, counts: varied });
  check("a baseline remembers how many captures widened it", loadBaseline(file).captures === 3);
  check("a saved range loads back as a range", compareCounts(loadBaseline(file).counts, built({ "party: edit saves": [READ, READ, READ, READ, SAVE] })).length === 0 && compareCounts(loadBaseline(file).counts, built({ "party: edit saves": [READ, SAVE] })).length === 1);
  saveBaseline(file, { commit: "abc1234", counts: baseline });
  check("a saved baseline lists its journeys in a stable order", Object.keys(JSON.parse(fs.readFileSync(file, "utf8")).counts).join() === ["mail: sends", "party: edit saves"].join());
  let said = "";
  try { loadBaseline(path.join(dir, "none.json")); } catch (e) { said = String(e.message); }
  check("a missing baseline says how to capture one", /no baseline/i.test(said) && /--save-counts/.test(said));
  fs.writeFileSync(path.join(dir, "bad.json"), JSON.stringify({ commit: "abc1234", counts: { j: { "a.b": 3 } } }));
  said = "";
  try { loadBaseline(path.join(dir, "bad.json")); } catch (e) { said = String(e.message); }
  check("a baseline in the wrong shape is refused, naming the file", /bad\.json/.test(said) && /--save-counts/.test(said));
} finally { fs.rmSync(dir, { recursive: true, force: true }); }

process.exit(bad ? 1 : 0);
