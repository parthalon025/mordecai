// Party statistics at its public seam: every voter floor, agreement band, blind-spot, pace,
// median and confidence rule. Expected values are worked by hand from the spec, not recomputed.
// Runs under every Skin.
import { agreementBand, bandFor, readableBands, blindSpots, certaintyMedian, confidence, earlyRead, fewVoters, matchupReady, medianHalfUp, paceBand } from "@/lib/party-stats";
import { DOMAINS, DOMAIN_THEMES } from "@/lib/roster";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

const ex = DOMAIN_THEMES[DOMAINS[0]];
const same = (n: number) => Array.from({ length: n }, () => ({ picks: [ex[0], ex[1], ex[2]] }));

// Agreement band: "Too few" under 6 voters or when W can't be computed.
ok(agreementBand([]) === "Too few", "empty → Too few");
ok(agreementBand(same(1)) === "Too few", "1 voter → Too few");
ok(agreementBand(same(5)) === "Too few", "exactly 5 identical voters → Too few");
ok(agreementBand(same(6)) === "Strong", "exactly 6 identical voters → Strong");
ok(agreementBand(same(50)) === "Strong", "50 identical voters → Strong");
ok(bandFor(0.5, 6) === "Strong", "W 0.5 is Strong (tie at edge)");
ok(bandFor(0.4999, 6) === "Mixed", "W just under 0.5 is Mixed");
ok(bandFor(0.3, 6) === "Mixed", "W 0.3 is Mixed (tie at edge)");
ok(bandFor(0.2999, 6) === "Scattered", "W just under 0.3 is Scattered");
ok(bandFor(0, 50) === "Scattered", "W 0 is Scattered");
ok(bandFor(1, 5) === "Too few", "5 voters stay Too few at any W");
ok(bandFor(null, 50) === "Too few", "no W → Too few");
ok(JSON.stringify(readableBands([same(6), same(5), [], same(50)])) === '["Strong","Strong"]', "readable bands drop Too few rooms");
ok(!fewVoters(6) && fewVoters(5) && fewVoters(0), "few voters below 6");
ok(matchupReady(6) && !matchupReady(5) && !matchupReady(0), "Matchup needs 6 votes");

// Blind spots: only from 5 voters; the Domains no first pick fell in, in the given order.
const firsts = new Set([DOMAINS[0], DOMAINS[2]]);
ok(blindSpots(DOMAINS, firsts, 4).length === 0, "4 voters → no blind spots");
ok(blindSpots(DOMAINS, firsts, 0).length === 0, "empty → no blind spots");
ok(JSON.stringify(blindSpots(DOMAINS, firsts, 5)) === JSON.stringify([DOMAINS[1], DOMAINS[3]]), "exactly 5 voters → blind spots");
ok(JSON.stringify(blindSpots(DOMAINS, firsts, 50)) === JSON.stringify([DOMAINS[1], DOMAINS[3]]), "50 voters → blind spots");
ok(blindSpots(DOMAINS, new Set(DOMAINS), 6).length === 0, "every Domain picked → none");

// Median rounds half up.
ok(medianHalfUp([]) === 0, "median of empty is 0");
ok(medianHalfUp([4]) === 4, "median of one");
ok(medianHalfUp([2, 3]) === 3 && medianHalfUp([3, 4]) === 4, "median .5 rounds up");
ok(medianHalfUp(Array.from({ length: 50 }, (_, i) => i + 1)) === 26, "median of 1..50 is 25.5 → 26");
ok(certaintyMedian([1, 2, 9, 0, 5, NaN]) === 2, "certainty median keeps 1–5 only");
ok(certaintyMedian([]) === 0, "certainty median of none is 0");

// Pace: ≤ 0.75× the median is quick, ≥ 1.3× slow.
const all = [10, 20, 30];
ok(paceBand(15, all) === "quick", "0.75× median → quick (edge)");
ok(paceBand(16, all) === "steady", "0.8× → steady");
ok(paceBand(26, all) === "slow", "1.3× median → slow (edge)");
ok(paceBand(25, all) === "steady", "1.25× → steady");
ok(paceBand(10, [10]) === null, "1 voter → no pace");
ok(paceBand(10, []) === null, "empty → no pace");
ok(paceBand(0, [0, 0]) === "steady" && paceBand(3, [0, 0]) === "slow", "zero median");
ok(paceBand(-1, all) === null && paceBand(5, [NaN, 4, -2]) === null, "bad seconds ignored");

// Confidence and early read.
ok(confidence(4, 30) === "Good", "4 sessions, 30 votes → Good");
ok(confidence(3, 30) === "Fair" && confidence(4, 29) === "Fair", "under Good → Fair");
ok(confidence(2, 0) === "Fair" && confidence(1, 15) === "Fair", "2 sessions or 15 votes → Fair");
ok(confidence(1, 14) === "Too few to call" && confidence(0, 0) === "Too few to call", "below Fair → Too few to call");
ok(earlyRead(2) && !earlyRead(3) && earlyRead(0), "early read under 3 sessions");

console.log(`${checks - fails}/${checks} party-stats checks passed`);
if (fails) process.exit(1);
