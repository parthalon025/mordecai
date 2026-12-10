// node tests/e2e/connector-counts.test.mjs
// Pins the connector-operation counts (tests/e2e/connector-counts.mjs): each journey's count of connector calls
// is saved as a baseline and a later run is compared with it, naming the journey and the operation whose count
// differs. Order is never compared. No browser starts: the counts are built here the way the harness builds them.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { countCall, countJourney, describeDifference, loadBaseline, newCounts, saveBaseline, compareCounts } from "./connector-counts.mjs";

let bad = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) bad++; };

/** Counts for { journey: [[src, op], ...] }, calls made in the order written. */
const built = (journeys) => {
  const counts = newCounts();
  for (const [journey, calls] of Object.entries(journeys)) { countJourney(counts, journey); for (const [src, op] of calls) countCall(counts, journey, src, op); }
  return counts;
};
const SAVE = ["onedriveforbusiness", "UpdateFile"], READ = ["onedriveforbusiness", "GetFileContentByPath"], MAIL = ["office365", "SendEmailV2"];

// Counting.
const counted = built({ "party: edit saves": [READ, SAVE, READ] });
check("a journey's calls are counted per connector and operation", JSON.stringify(counted["party: edit saves"]) === JSON.stringify({ "onedriveforbusiness.GetFileContentByPath": 2, "onedriveforbusiness.UpdateFile": 1 }));
check("the same operation on another connector is counted apart", built({ j: [["onedriveforbusiness", "UpdateFile"], ["sharepointonline", "UpdateFile"]] }).j["sharepointonline.UpdateFile"] === 1);

// Comparing.
const baseline = built({ "party: edit saves": [READ, SAVE, READ], "mail: sends": [MAIL] });
check("equal counts differ nowhere", compareCounts(baseline, built({ "party: edit saves": [READ, SAVE, READ], "mail: sends": [MAIL] })).length === 0);
check("order is not compared", compareCounts(baseline, built({ "mail: sends": [MAIL], "party: edit saves": [SAVE, READ, READ] })).length === 0);

const more = compareCounts(baseline, built({ "party: edit saves": [READ, SAVE, SAVE, READ], "mail: sends": [MAIL] }));
check("a higher count names the journey and the operation, with both counts", more.length === 1 && more[0].journey === "party: edit saves" && more[0].operation === "onedriveforbusiness.UpdateFile" && more[0].was === 1 && more[0].now === 2);
check("the failure line names the journey and the operation", describeDifference(more[0]) === "[party: edit saves] onedriveforbusiness.UpdateFile: was 1, now 2");

const fewer = compareCounts(baseline, built({ "party: edit saves": [READ, SAVE, READ], "mail: sends": [] }));
check("an operation that stopped being called reads now 0", fewer.length === 1 && fewer[0].journey === "mail: sends" && fewer[0].operation === "office365.SendEmailV2" && fewer[0].was === 1 && fewer[0].now === 0);

const added = compareCounts(baseline, built({ "party: edit saves": [READ, SAVE, READ, MAIL], "mail: sends": [MAIL] }));
check("an operation that was never called before reads was 0", added.length === 1 && added[0].operation === "office365.SendEmailV2" && added[0].was === 0 && added[0].now === 1);

const two = compareCounts(baseline, built({ "party: edit saves": [SAVE, SAVE], "mail: sends": [MAIL, MAIL] }));
check("every differing operation is named, across journeys", two.length === 3);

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
  check("a saved baseline loads back as saved", back.commit === "abc1234" && compareCounts(baseline, back.counts, { full: true }).length === 0);
  check("a saved baseline lists its journeys in a stable order", Object.keys(JSON.parse(fs.readFileSync(file, "utf8")).counts).join() === ["mail: sends", "party: edit saves"].join());
  let said = "";
  try { loadBaseline(path.join(dir, "none.json")); } catch (e) { said = String(e.message); }
  check("a missing baseline says how to capture one", /no baseline/i.test(said) && /--save-counts/.test(said));
  fs.writeFileSync(path.join(dir, "bad.json"), JSON.stringify({ counts: [1, 2] }));
  said = "";
  try { loadBaseline(path.join(dir, "bad.json")); } catch (e) { said = String(e.message); }
  check("a baseline in the wrong shape is refused, naming the file", /bad\.json/.test(said) && /--save-counts/.test(said));
} finally { fs.rmSync(dir, { recursive: true, force: true }); }

process.exit(bad ? 1 : 0);
