// Each e2e journey's count of connector operations: saved as a baseline from one main, compared after a change.
// A journey is one step of one spec ("<spec>: <step>"); an operation is "<connector>.<operation>" as the host mock
// sees it (onedriveforbusiness.UpdateFile). Only counts are kept: no order, no URL, no body, nothing a person wrote.
// Order is not compared on purpose: the CMR pass checks order. A baseline holds only for the main it was captured
// from, so the file records that commit. Used by run.mjs (--save-counts, --compare-counts); pinned by connector-counts.test.mjs.
import fs from "node:fs";
import path from "node:path";

/** An empty tally: { journey: { "connector.operation": n } }. */
export const newCounts = () => ({});

/** Records that `journey` ran, so a journey with no connector calls still has an (empty) count. */
export const countJourney = (counts, journey) => (counts[journey] ??= {});

/**
 * Operations counted as called or not called, never as how often: how often follows the clock, not what the app does. Boss
 * Rooms reads a form's responses one by one, again at each check for new votes, for as long as a Session is open (28 to 81
 * calls across runs of one journey). Their absence is still a difference. A count that only varies a little between runs (a
 * person's photo, asked for 4 or 6 times as parts of a page mount in another order) is counted call by call: the captures
 * widen its range (widenBaseline). The Votes move (#111) cannot prove its response reads by these counts: #242.
 */
export const COUNTED_AS_CALLED = new Set(["microsoftforms.GetFormResponseById"]);

/** Counts one connector call in `journey`. */
export function countCall(counts, journey, src, op) {
  const mine = countJourney(counts, journey);
  const key = `${src}.${op}`;
  mine[key] = COUNTED_AS_CALLED.has(key) ? 1 : (mine[key] ?? 0) + 1;
}

/**
 * The baseline after one more capture: { journey: { operation: { min, max } } }, the fewest and most calls any capture of
 * that journey saw. Some counts follow the clock and not the code (a photo that is asked for again after a failure, a
 * search that fires as someone types, a poll), and they vary between runs of one main; each capture at the same main
 * widens such a count's range, so a count that never varies stays exact. An operation a capture lacks counts 0 there.
 * Journeys the capture did not run keep their range. Returns a new baseline; `ranges` (null for none yet) is left as it was.
 */
export function widenBaseline(ranges, tally) {
  const out = structuredClone(ranges ?? {});
  for (const [journey, now] of Object.entries(tally)) {
    const before = out[journey];
    out[journey] = {};
    for (const op of new Set([...Object.keys(before ?? {}), ...Object.keys(now)])) {
      const n = now[op] ?? 0;
      out[journey][op] = before ? { min: Math.min(before[op]?.min ?? 0, n), max: Math.max(before[op]?.max ?? 0, n) } : { min: n, max: n };
    }
  }
  return out;
}

/**
 * Every difference between a baseline and a run's counts, in journey then operation order:
 * { journey, operation, min, max, now } for a count outside the range the baseline holds (min and max are equal for a count
 * that never varied), { journey, operation: null, missing: "run" } for a journey the baseline has and the run lacks
 * (reported only when `full`: a filtered run leaves out journeys on purpose), and { journey, operation: null,
 * missing: "baseline" } for a journey the run has and the baseline lacks.
 */
export function compareCounts(baseline, current, { full = false } = {}) {
  const out = [];
  for (const journey of [...new Set([...Object.keys(baseline), ...Object.keys(current)])].sort()) {
    if (!(journey in current)) { if (full) out.push({ journey, operation: null, missing: "run" }); continue; }
    if (!(journey in baseline)) { out.push({ journey, operation: null, missing: "baseline" }); continue; }
    for (const operation of [...new Set([...Object.keys(baseline[journey]), ...Object.keys(current[journey])])].sort()) {
      const { min, max } = baseline[journey][operation] ?? { min: 0, max: 0 };
      const now = current[journey][operation] ?? 0;
      if (now < min || now > max) out.push({ journey, operation, min, max, now });
    }
  }
  return out;
}

/** One line for a difference: the journey and the operation whose count differs. */
export function describeDifference(d) {
  if (d.missing === "run") return `[${d.journey}] did not run, and the baseline has it`;
  if (d.missing === "baseline") return `[${d.journey}] is not in the baseline`;
  return `[${d.journey}] ${d.operation}: was ${d.min === d.max ? d.min : `${d.min} to ${d.max}`}, now ${d.now}`;
}

/**
 * Why `baseline` cannot be compared in this checkout, or null when it can. A baseline holds only for the main it was captured
 * from, so the commit where this branch meets main (`git merge-base HEAD origin/main`) must be that commit. Being built on it is
 * not enough: a branch that has merged a newer main carries that main's own count changes too, and they would mix with the
 * move's (a +1 from one and a -1 from the other on one operation cancel out). `git(...args)` runs git in the checkout and
 * returns its trimmed output, throwing when git fails.
 */
export function baselineRefusal(baseline, git) {
  let meets;
  try { meets = git("merge-base", "HEAD", "origin/main"); } catch {
    return `Can't find where this branch meets origin/main, so the baseline from ${baseline.commit} can't be checked. Fetch origin, then compare again.`;
  }
  if (meets === baseline.commit) return null;
  return `The baseline was captured from ${baseline.commit}, and this branch meets main at ${meets}. Capture a new baseline from ${meets} (the main this branch is built on), then compare again.`;
}

/** Writes the baseline (the commit it was captured from, how many captures widened it, and its ranges with journeys in sorted order), making its folder. */
export function saveBaseline(file, { commit, captures = 1, counts }) {
  const sorted = Object.fromEntries(Object.keys(counts).sort().map((j) => [j, Object.fromEntries(Object.keys(counts[j]).sort().map((o) => [o, counts[j][o]]))]));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ commit, captures, counts: sorted }, null, 2) + "\n");
}

/** Reads a baseline written by saveBaseline; a missing or misshapen file says how to capture one. */
export function loadBaseline(file) {
  const how = "Capture one from main with: node tests/e2e/run.mjs --save-counts";
  let raw;
  try { raw = fs.readFileSync(file, "utf8"); } catch { throw new Error(`There is no baseline at ${file}. ${how}`); }
  let data;
  try { data = JSON.parse(raw); } catch { data = null; }
  const isRange = (v) => v && Number.isInteger(v.min) && Number.isInteger(v.max) && v.min >= 0 && v.min <= v.max;
  const ok = data && typeof data.commit === "string" && data.counts && typeof data.counts === "object" && !Array.isArray(data.counts)
    && Object.values(data.counts).every((j) => j && typeof j === "object" && !Array.isArray(j) && Object.values(j).every(isRange));
  if (!ok) throw new Error(`${file} is not a baseline. ${how}`);
  return { commit: data.commit, captures: Number.isInteger(data.captures) && data.captures > 0 ? data.captures : 1, counts: data.counts };
}
