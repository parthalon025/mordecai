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

/** Counts one connector call in `journey`. */
export function countCall(counts, journey, src, op) {
  const mine = countJourney(counts, journey);
  const key = `${src}.${op}`;
  mine[key] = (mine[key] ?? 0) + 1;
}

/**
 * Every difference between a baseline's counts and a run's, in journey then operation order:
 * { journey, operation, was, now } for a count that differs, { journey, operation: null, missing: "run" } for a
 * journey the baseline has and the run lacks (reported only when `full`: a filtered run leaves out journeys on
 * purpose), and { journey, operation: null, missing: "baseline" } for a journey the run has and the baseline lacks.
 */
export function compareCounts(baseline, current, { full = false } = {}) {
  const out = [];
  for (const journey of [...new Set([...Object.keys(baseline), ...Object.keys(current)])].sort()) {
    if (!(journey in current)) { if (full) out.push({ journey, operation: null, missing: "run" }); continue; }
    if (!(journey in baseline)) { out.push({ journey, operation: null, missing: "baseline" }); continue; }
    for (const operation of [...new Set([...Object.keys(baseline[journey]), ...Object.keys(current[journey])])].sort()) {
      const was = baseline[journey][operation] ?? 0, now = current[journey][operation] ?? 0;
      if (was !== now) out.push({ journey, operation, was, now });
    }
  }
  return out;
}

/** One line for a difference: the journey and the operation whose count differs. */
export function describeDifference(d) {
  if (d.missing === "run") return `[${d.journey}] did not run, and the baseline has it`;
  if (d.missing === "baseline") return `[${d.journey}] is not in the baseline`;
  return `[${d.journey}] ${d.operation}: was ${d.was}, now ${d.now}`;
}

/** Writes the baseline (the commit it was captured from, and the counts with journeys in sorted order), making its folder. */
export function saveBaseline(file, { commit, counts }) {
  const sorted = Object.fromEntries(Object.keys(counts).sort().map((j) => [j, Object.fromEntries(Object.keys(counts[j]).sort().map((o) => [o, counts[j][o]]))]));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ commit, counts: sorted }, null, 2) + "\n");
}

/** Reads a baseline written by saveBaseline; a missing or misshapen file says how to capture one. */
export function loadBaseline(file) {
  const how = "Capture one from main with: node tests/e2e/run.mjs --save-counts";
  let raw;
  try { raw = fs.readFileSync(file, "utf8"); } catch { throw new Error(`There is no baseline at ${file}. ${how}`); }
  let data;
  try { data = JSON.parse(raw); } catch { data = null; }
  const isCount = (v) => Number.isInteger(v) && v >= 0;
  const ok = data && typeof data.commit === "string" && data.counts && typeof data.counts === "object" && !Array.isArray(data.counts)
    && Object.values(data.counts).every((j) => j && typeof j === "object" && !Array.isArray(j) && Object.values(j).every(isCount));
  if (!ok) throw new Error(`${file} is not a baseline. ${how}`);
  return { commit: data.commit, counts: data.counts };
}
