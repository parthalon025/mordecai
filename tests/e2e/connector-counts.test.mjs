// node tests/e2e/connector-counts.test.mjs
// Pins the connector-operation counts (tests/e2e/connector-counts.mjs): each journey's count of connector calls
// is saved as a baseline and a later run is compared with it, naming the journey and the operation whose count
// differs. Order is never compared. No browser starts: the counts are built here the way the harness builds them.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { baselineRefusal, countCall, countJourney, describeDifference, loadBaseline, newCounts, saveBaseline, compareCounts, widenBaseline } from "./connector-counts.mjs";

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

// A poll's count follows how long the journey ran, not what the app does: such an operation counts as called.
const FORM = ["microsoftforms", "GetFormResponseById"], PHOTO = ["office365users", "UserPhoto_V2"];
const once = built({ "boss: vote": [FORM, FORM, FORM, READ] });
check("an operation the app polls on a timer counts as called once, however often it was asked", once["boss: vote"]["microsoftforms.GetFormResponseById"] === 1 && once["boss: vote"]["onedriveforbusiness.GetFileContentByPath"] === 1);
// A photo's count follows how a page happens to mount (4 or 6 calls in one journey), and it is still counted call by call:
// the captures widen its range, so a move that asks for photos more often than any capture did is a difference.
const faces = (n) => ({ "people: faces": Array(n).fill(PHOTO) });
const photos = captured(faces(4), faces(6), faces(4));
check("a photo is counted every time it is asked for", built(faces(6))["people: faces"]["office365users.UserPhoto_V2"] === 6);
check("a photo count inside the range the captures saw is not a difference", compareCounts(photos, built(faces(5))).length === 0);
const morePhotos = compareCounts(photos, built(faces(12)));
check("a move that asks for photos more often than any capture did is a difference", morePhotos.length === 1 && describeDifference(morePhotos[0]) === "[people: faces] office365users.UserPhoto_V2: was 4 to 6, now 12");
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

// A baseline holds only for the main it was captured from: the commit where this branch meets main must be that commit.
// Pinned on a real repository, since it is git's answer that matters: main A, then B; a branch from A.
// Git runs with none of the caller's GIT_* variables: a gate run from the Git hook has GIT_DIR and GIT_INDEX_FILE set,
// and they would send these commands to the real repository (issue #400; tests/tools/git-env.test.mjs holds it).
const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
const repo = fs.mkdtempSync(path.join(os.tmpdir(), "connector-counts-git-"));
try {
  const git = (...a) => execFileSync("git", a, { cwd: repo, env: cleanEnv, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const commit = (name) => { fs.writeFileSync(path.join(repo, name), name); git("add", name); git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "-m", name); return git("rev-parse", "HEAD"); };
  git("init", "-q", "-b", "main");
  const A = commit("a");
  git("checkout", "-q", "-b", "move");
  commit("move");
  check("there is no main to meet: the baseline is refused, saying so", /origin\/main/.test(baselineRefusal({ commit: A }, git) ?? ""));
  git("update-ref", "refs/remotes/origin/main", A);
  check("a baseline from the main this branch started from is accepted", baselineRefusal({ commit: A }, git) === null);
  git("checkout", "-q", "main");
  const B = commit("b");
  git("update-ref", "refs/remotes/origin/main", B);
  git("checkout", "-q", "move");
  check("main moving on, unmerged, leaves the baseline good: the branch still meets main where it was captured", baselineRefusal({ commit: A }, git) === null);
  check("a baseline from a main this branch has not merged is refused", baselineRefusal({ commit: B }, git) !== null);
  git("-c", "user.name=t", "-c", "user.email=t@example.com", "merge", "-q", "--no-edit", "main");
  const refused = baselineRefusal({ commit: A }, git) ?? "";
  check("a baseline from an older main is refused once the branch merges a newer one (that main's own changes would mix with the move's)", refused.includes(A) && /capture a new baseline/i.test(refused));
  check("and a baseline from the main it merged is accepted", baselineRefusal({ commit: B }, git) === null);
} finally { fs.rmSync(repo, { recursive: true, force: true }); }

process.exit(bad ? 1 : 0);
