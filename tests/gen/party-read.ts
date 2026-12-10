// Party read at the thinking-map/Party-read seam (ADR 0008): the totals-only packet, its privacy, anchor and variety rules, the next-vignette brief, and the local Duel prep pick.
// Runs under every Skin.
import SCHEMA from "../../docs/specs/schemas/mordecai-partyread-1.x1.1.schema.json";
import OWNER_READ from "./lib/fixtures/example-partyread-x1.0.json";
import OWNER_RAID from "./lib/fixtures/example-raid-escalation-x1.0.json";
import { schemaErrors } from "./lib/schema";
import { fillNextBrief } from "@/lib/copilot-briefs";
import { blankTree, importRaid, lockTree, type RaidTree } from "@/lib/raid-tree";
import { chooseApproach, newSession, startCounter } from "@/lib/boss-session";
import { blankRoom } from "@/lib/boss-room";
import { ALL_THEMES } from "@/lib/boss-engine";
import { DOMAINS, type Domain } from "@/lib/roster";
import type { ApproachId, CountedLoadout, Room, Session } from "@/lib/boss-types";
import { labelWord } from "@/lib/skin";
import { duelNextVignette, medianHalfUp, nextTarget, partyHistory, partyRead, scrubNames } from "@/lib/party-read";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
type Json = Record<string, unknown>;

let seed = 7;
const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32);
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;

const locked: RaidTree = lockTree(importRaid(JSON.stringify(OWNER_RAID)).tree!, []).tree!;
const raidRoom = (title = "Outage at a top account"): Room => ({ ...blankRoom(), key: "room-x", type: "raid", title, pressures: ["time", "conflict"] });

interface PlayOpts { voters: number; names?: string[]; why?: string; date?: string; groupKey?: string; room?: Room; next?: boolean; sure?: boolean; picks?: () => [string, string, string]; noAnswers?: boolean }
/** A played Raid: action (approach B) → counter-1 (option B) → counter-2, each with vote 1 and vote 2. With `noAnswers`, nobody answers "Most like me" and the Manager makes every choice (an all-zero split). */
function played(o: PlayOpts): Session {
  const room = o.room ?? raidRoom();
  const members = Array.from({ length: o.voters }, (_, i) => `crawler${i}@example.com`);
  let s = newSession({ room, tree: locked, group: { key: o.groupKey ?? "g1", name: o.names?.[0] ?? "Party", members }, settings: { wantToLead: true, approachRound: true, managerVotes: false, excludeManager: true }, cursor: 0, sessionCount: 0, source: "forms", today: o.date ?? "2026-10-27" });
  const choose = (x: Session, id: ApproachId) => chooseApproach(x, id, !!o.noAnswers, o.noAnswers ? { A: 0, B: 0, C: 0, D: 0 } : undefined);
  s = startCounter(choose(s, "B"), false, "2026-10-27T10:10:00Z");
  s = startCounter(choose(s, "B"), false, "2026-10-27T10:20:00Z");
  s = choose(s, "A");
  const windows = s.moves.flatMap((m, i) => (["vote1", "vote2"] as const).map((kind, k) => ({ id: `${m.id}-${kind}`, kind, move: m.id, open: `2026-10-27T10:${i}${k}:00Z`, close: `2026-10-27T10:${i}${k}:50Z` })));
  const loadouts: CountedLoadout[] = windows.flatMap((w) =>
    members.map((voter, i): CountedLoadout => {
      const picks = o.picks ? o.picks() : ([...ALL_THEMES].sort(() => rnd() - 0.5).slice(0, 3) as [string, string, string]);
      const l: CountedLoadout & Json = { window: w.id, voter, picks, want: 3, most: o.noAnswers ? null : pick(["A", "B", "C", "D"] as const), least: null, ref: `${w.id}:${i + 1}`, submitted: w.open.replace(":00Z", ":30Z"), flags: { guest: false, manager: false, panel: false, duplicate: false, late: false, changed: false } };
      if (o.next !== false && w.kind === "vote1" && w.move === "action") l.next = pick(DOMAINS);
      if (o.sure !== false) l.sure = 1 + Math.floor(rnd() * 5);
      if (o.why) l.why = `${o.why} ${o.names?.[i % o.names.length] ?? ""}`;
      return l;
    }),
  );
  return { ...s, windows, loadouts, status: "closed", revealedAt: "2026-10-27T11:00:00Z", debrief: members.map((voter, i) => ({ voter, useful: pick(ALL_THEMES), change: `${o.why ?? "less talk"} ${o.names?.[i % (o.names?.length || 1)] ?? ""}`, ref: String(100 + i), submitted: "2026-10-27T10:59:00Z" })) };
}

/* ---------- The schema checker agrees with the owner's example ---------- */
{
  const mapped = { ...OWNER_READ, problemSet: { ...OWNER_READ.problemSet, category: "customer-escalation" } };
  ok(schemaErrors(SCHEMA as Json, mapped).length === 0, `owner example (category mapped) validates: ${schemaErrors(SCHEMA as Json, mapped)}`);
  ok(schemaErrors(SCHEMA as Json, OWNER_READ).some((e) => e.includes("category")), "owner example's label category fails x1.1 only on category");
}

/* ---------- Packet shape: validates, C5 off ---------- */
for (let n = 0; n < 60; n++) {
  const s = played({ voters: 1 + Math.floor(rnd() * 50) });
  const res = partyRead(s, { sessions: [s], anchorRoom: "", today: "2026-10-29", names: [] });
  const p = res.packet as unknown as Json;
  const errs = p ? schemaErrors(SCHEMA as Json, p) : [res.problem];
  ok(errs.length === 0, `packet validates against x1.1 (${s.group.members.length} voters): ${errs.slice(0, 3)}`);
  if (!res.packet) continue;
  ok(res.packet.moves.every((m) => m.questionsAsked.prediction === false && m.predictedMostPicked.length === 0), "C5 off: prediction false, predictedMostPicked empty");
}

/* ---------- Privacy: injected names, Crawler IDs and why text never leave ---------- */
const NAMES = ["Zofia Kwiatkowska", "Ngozi Okafor", "José Ñúñez", "李小龙", "Ana Lima"];
const WHY = "secret-why-marker because the customer said so";
for (let n = 0; n < 40; n++) {
  const names = NAMES.slice(0, 1 + (n % NAMES.length));
  const s = played({ voters: 1 + Math.floor(rnd() * 30), names, why: WHY, room: raidRoom(`Outage for ${names[0]} at a top account`) });
  s.review = { planned: WHY, happened: WHY, why: WHY, sustain: WHY, improve: WHY };
  s.whyText = Object.fromEntries(s.loadouts.map((l, i) => [l.ref, `${WHY} ${names[i % names.length]}`]));
  s.reasons = Object.fromEntries(s.loadouts.map((l) => [l.ref, { tags: ["customer"], matches: true }]));
  const text = JSON.stringify(partyRead(s, { sessions: [s], anchorRoom: "", today: "2026-10-29", names }).packet);
  ok(!names.some((x) => text.includes(x)) && !/Zofia|Okafor|Ñúñez|李|Lima/.test(text), `no injected name leaves: ${names}`);
  ok(!text.includes("secret-why-marker") && !text.includes("less talk"), "no why or debrief free text leaves");
  ok(!/@example\.com|crawler\d/.test(text) && !text.includes(s.id) && !text.includes(s.group.key), "no Crawler IDs, Session or Party keys leave");
  ok(text.includes("[person]"), "a name in the Raid title is replaced");
}

/* ---------- Names: first names, former members, Guild names, never the Party's own word (#58) ---------- */
{
  const title = (t: string, scrub: { names: string[]; groups?: string[] }) => partyRead(played({ voters: 3, room: raidRoom(t) }), { sessions: [], anchorRoom: "", today: "2026-10-29", ...scrub }).packet!.raid.title;
  ok(title("Avery asked twice about billing", { names: ["Avery Brooks"] }) === "[person] asked twice about billing", "a first name alone is scrubbed from the Raid title");
  ok(title("The Avery-led review", { names: ["Avery Brooks"] }) === "The [person]-led review", "a name joined by a hyphen is scrubbed");
  const whole = scrubNames({ roster: ["Avery Brooks"], members: ["Noor Haddad", "Avery Brooks"], group: { key: "", name: labelWord("party") } });
  ok(whole.names.join() === "Noor Haddad,Avery Brooks", "the scrub list is the Session's members and the roster, once each");
  ok(whole.groups.length === 0, `a whole-Party Session's group name, the Skin's own word, is never on the list: ${whole.groups}`);
  ok(title("A third-party outage at the Party offsite", whole) === "A third-party outage at the Party offsite", "so a word like \"third-party\" stays");
  ok(title("Noor escalated the outage", whole) === "[person] escalated the outage", "a former member, off the roster, is scrubbed");
  const guilds = [{ name: "Jordan Lee's Guild", lead: "Jordan Lee" }, { name: "Night Shift" }, { name: labelWord("party") }, { name: labelWord("guild", true) }];
  const org = scrubNames({ roster: ["Avery Brooks"], members: ["Avery Brooks"], group: { key: "org:1", name: "Avery Brooks's Guild" }, guilds });
  ok(org.groups.join() === "Avery Brooks's Guild,Jordan Lee's Guild,Night Shift", `the Session's own Guild and every Guild by name, never a Skin's word: ${org.groups}`);
  ok(org.names.includes("Jordan Lee"), "an org Guild's lead, named in its name, is a name to scrub");
  ok(title("Avery Brooks's Guild and the Night Shift review", org) === "[person] and the [person] review", `Guild names reach no packet: ${title("Avery Brooks's Guild and the Night Shift review", org)}`);
  ok(title("Night falls on Jordan's desk", org) === "Night falls on [person]'s desk", "a Guild name's first word alone stays; a lead's first name goes");
}

/* ---------- Debrief: Theme counts only (moved from the party-read e2e) ---------- */
{
  const s = played({ voters: 7 });
  const said = ["Communication (Influencing)", "Communication (Influencing)", "Empathy (Relationship Building)", "Focus", "Achiever", "Arranger", "not a theme"];
  s.debrief = s.debrief!.map((d, i) => ({ ...d, useful: said[i]!, change: `secret-debrief ${i}` }));
  const top = partyRead(s, { sessions: [s], anchorRoom: "", today: "2026-10-29", names: [] }).packet!.debrief.mostUsefulStrength;
  ok(top.map((t) => `${t.theme}:${t.count}`).join() === "Communication:2,Achiever:1,Arranger:1,Empathy:1,Focus:1", `debrief: Theme counts, most first then A–Z, top 5, domain label and non-themes dropped: ${JSON.stringify(top)}`);
  ok(!JSON.stringify(top).includes("secret-debrief") && !JSON.stringify(top).includes("Influencing"), "debrief: no free text and no domain label leave");
}

/* ---------- Worked example: blind spots, agreement bands, splits ---------- */
{
  const same = (): [string, string, string] => ["Achiever", "Arranger", "Belief"];
  const six = partyRead(played({ voters: 6, picks: same }), { sessions: [], anchorRoom: "", today: "2026-10-29", names: [] }).packet!;
  const m = six.moves[0]!;
  ok(m.vote1.domainSplit.executing === 100 && m.vote1.domainSplit.influencing === 0, "all-Executing picks split 100/0/0/0");
  ok(m.vote1.agreement === "Strong", "identical rankings from 6 voters agree Strong");
  ok(m.blindSpots.join() === "Influencing,Relationship Building,Strategic Thinking", `domains nobody read first are blind spots: ${m.blindSpots}`);
  ok(m.vote1.topThemes.map((t) => `${t.theme}:${t.points}`).join() === "Achiever:18,Arranger:12,Belief:6", "top themes carry points (3/2/1 per voter)");
  ok(six.session.voterCount === 6 && six.moves.length === 3 && six.moves.map((x) => x.moveId).join() === "action,counter-1,counter-2", "three moves with the engine's move IDs");
  ok(six.moves[0]!.kind === "action" && six.moves[0]!.optionTaken === "B" && six.moves[1]!.optionTaken === "C2I" && six.moves[1]!.kind === "counteraction", "options taken use the tree's IDs");
  ok(six.moves[0]!.reactionPressed === OWNER_RAID.reactions.find((r) => r.id === "R2")!.presses && six.moves[2]!.reactionPressed === "None", "reaction pressed follows the move; the last move goes to the Merge");
  // Nobody answered "Most like me" and the Manager chose each option: the options taken, a zero count for every option, the same format.
  const chosen = partyRead(played({ voters: 6, picks: same, noAnswers: true }), { sessions: [], anchorRoom: "", today: "2026-10-29", names: [] }).packet!;
  ok(chosen.moves.map((x) => x.optionTaken).join() === "B,C2I,T2BE", `Manager's choices with no answers are the options taken: ${chosen.moves.map((x) => x.optionTaken)}`);
  ok(chosen.moves.every((x) => x.optionVotes.length === 4 && x.optionVotes.every((v) => v.count === 0)), `with no answers every option counts zero: ${JSON.stringify(chosen.moves.map((x) => x.optionVotes))}`);
  ok(schemaErrors(SCHEMA as Json, chosen).length === 0, `a Session chosen with no answers still validates: ${schemaErrors(SCHEMA as Json, chosen)}`);
  const five = partyRead(played({ voters: 5, picks: same }), { sessions: [], anchorRoom: "", today: "2026-10-29", names: [] }).packet!.moves[0]!;
  ok(five.blindSpots.length === 3 && five.vote1.agreement === "Too few", "5 voters: blind spots shown, agreement Too few (under 6)");
  const four = partyRead(played({ voters: 4, picks: same }), { sessions: [], anchorRoom: "", today: "2026-10-29", names: [] }).packet!.moves[0]!;
  ok(four.blindSpots.length === 0, "blind spots empty under 5 voters");
  const one = partyRead(played({ voters: 1 }), { sessions: [], anchorRoom: "", today: "2026-10-29", names: [] }).packet!.moves[0]!;
  ok(one.vote1.agreement === "Too few", "one voter: W can't be computed, Too few");
  const noQ = partyRead(played({ voters: 7, next: false, sure: false }), { sessions: [], anchorRoom: "", today: "2026-10-29", names: [] }).packet!.moves[0]!;
  ok(!noQ.questionsAsked.expectedNext && !noQ.questionsAsked.certainty && noQ.certaintyMedian === 0 && Object.values(noQ.expectedNext).every((x) => x === 0), "questions not asked: false, zero counts, median 0");
  ok(medianHalfUp([3, 4]) === 4 && medianHalfUp([2, 3, 5]) === 3 && medianHalfUp([]) === 0, "median rounds half up");
  const tagged = played({ voters: 6 });
  tagged.reasons = Object.fromEntries(tagged.loadouts.filter((l) => l.window === "action-vote2").map((l, i) => [l.ref, { tags: i % 3 === 0 ? ["untagged"] : ["customer", "long term"], matches: null }]));
  const rt = partyRead(tagged, { sessions: [], anchorRoom: "", today: "2026-10-29", names: [] }).packet!.moves[0]!.reasonTags;
  ok(rt.customer === 4 && rt.longTerm === 4 && rt.untagged === 2 && rt.people === 0, `vote 2 why lines count each tag; untagged counted: ${JSON.stringify(rt)}`);
}

/* ---------- Anchor room and pressure variety ---------- */
{
  const s1 = played({ voters: 6, date: "2026-06-01" });
  const s2 = { ...played({ voters: 6, date: "2026-10-01" }), id: "s2" };
  const other = { ...played({ voters: 6, date: "2026-10-20", groupKey: "g2" }), id: "s3" };
  const r2 = OWNER_RAID.reactions.find((r) => r.id === "R2")!.presses as Domain;
  const h = partyHistory([s1, s2, other], "g1", "room-x", "2026-10-29");
  ok(h.lastPressedDomains.join() === [r2, r2].join(), `last pressed: newest first, this Party only: ${h.lastPressedDomains}`);
  ok(!h.anchorDue, "the anchor played 28 days ago is not due");
  ok(partyHistory([s1], "g1", "room-x", "2026-10-29").anchorDue, "the anchor last played over a quarter ago is due");
  ok(partyHistory([], "g1", "room-x", "2026-10-29").anchorDue, "a marked anchor never played is due");
  ok(!partyHistory([s1], "g1", "", "2026-10-29").anchorDue, "no anchor marked: never due");
  ok(partyHistory([s1, s2, other, { ...s2, id: "s4" }, { ...s2, id: "s5" }], "g1", "", "2026-10-29").lastPressedDomains.length === 3, "at most 3 last pressed");

  const reads: { split: Record<Domain, number>; blind: Domain[]; last: Domain[]; want: Domain }[] = [
    { split: { Executing: 40, Influencing: 30, "Relationship Building": 20, "Strategic Thinking": 10 }, blind: [], last: [], want: "Strategic Thinking" },
    { split: { Executing: 40, Influencing: 30, "Relationship Building": 20, "Strategic Thinking": 10 }, blind: [], last: ["Strategic Thinking", "Strategic Thinking"], want: "Relationship Building" },
    { split: { Executing: 40, Influencing: 30, "Relationship Building": 20, "Strategic Thinking": 10 }, blind: [], last: ["Strategic Thinking", "Executing"], want: "Strategic Thinking" },
    { split: { Executing: 40, Influencing: 30, "Relationship Building": 30, "Strategic Thinking": 0 }, blind: ["Strategic Thinking"], last: [], want: "Strategic Thinking" },
    { split: { Executing: 40, Influencing: 10, "Relationship Building": 30, "Strategic Thinking": 20 }, blind: ["Strategic Thinking"], last: [], want: "Strategic Thinking" },
  ];
  for (const r of reads) {
    const p = partyRead(played({ voters: 6 }), { sessions: [], anchorRoom: "", today: "2026-10-29", names: [] }).packet!;
    const ds = { executing: r.split.Executing, influencing: r.split.Influencing, relationshipBuilding: r.split["Relationship Building"], strategicThinking: r.split["Strategic Thinking"] };
    p.moves = p.moves.map((m) => ({ ...m, vote1: { ...m.vote1, domainSplit: ds }, blindSpots: r.blind }));
    p.history.lastPressedDomains = r.last;
    ok(nextTarget(p) === r.want, `target ${r.want} for ${JSON.stringify(r)}: got ${nextTarget(p)}`);
  }
  // Generated: never the same domain more than 2 in a row.
  for (let n = 0; n < 300; n++) {
    const p = partyRead(played({ voters: 1 + Math.floor(rnd() * 20) }), { sessions: [], anchorRoom: "", today: "2026-10-29", names: [] }).packet!;
    const d = pick(DOMAINS);
    p.history.lastPressedDomains = [d, d];
    ok(nextTarget(p) !== d, "never presses a domain a third time in a row");
  }
}

/* ---------- Draft next vignette: the x1.1 brief, filled ---------- */
{
  const s = played({ voters: 8, names: NAMES, why: WHY, room: raidRoom("Outage for Ana Lima") });
  const p = partyRead(s, { sessions: [s], anchorRoom: "", today: "2026-10-29", names: NAMES }).packet!;
  const b = fillNextBrief(p, "");
  ok(b.startsWith("# Copilot brief: draft the next scenario from the group's last session (x1.1)"), "the x1.1 next-vignette brief");
  ok(!/\{\{/.test(b) && !b.includes("<!--"), "every placeholder filled; Mordecai comment dropped");
  const json = b.split("```json\n")[1]!.split("\n```")[0]!;
  ok(JSON.stringify(JSON.parse(json)) === JSON.stringify(p), "the packet goes in verbatim");
  ok(b.includes("## Structure (follow exactly)") && b.includes("## Rules for reactions") && b.includes("## Wording rules") && b.includes("optimal"), "the draft-raid rules (x1.1) are appended");
  ok(b.includes('"$id": "mordecai.raid/1"') && b.includes("## Schema"), "the Raid schema is appended");
  ok(/keep the same category/i.test(b) && fillNextBrief(p, "people-and-growth").includes("People and growth"), "category override: none, or the chosen category's label");
  ok(!NAMES.some((x) => b.includes(x)) && !b.includes("secret-why-marker"), "no names or why text in the brief");
  ok(!/most likely/i.test(b.split("## Then write")[0]!), "step 5 says the approach the group is expected to pick");
}

/* ---------- Duel prep: the next vignette for one Crawler, chosen locally by rule ---------- */
{
  const exec = (): [string, string, string] => ["Achiever", "Focus", "Discipline"];
  const s = played({ voters: 3, picks: exec });
  const voter = s.group.members[0]!;
  const trees: Record<string, RaidTree[]> = {};
  const presses = (key: string, title: string, d: Domain, extra: Partial<Room> = {}): Room => {
    const room = { ...raidRoom(title), key, ...extra };
    trees[key] = [{ ...blankTree(room), reactions: [{ id: "R1", turn: 1, presses: d, source: "Email", normal: "x", heroic: "y" }] }];
    return room;
  };
  const rooms = [presses("r-ex", "Budget cut", "Executing"), presses("r-st", "New market", "Strategic Thinking"), presses("r-old", "Archived one", "Influencing", { archived: true })];
  const got = duelNextVignette(voter, [s], rooms, trees);
  ok(got?.roomKey === "r-st" && got.domain === "Strategic Thinking", `presses a domain the Crawler read least: ${JSON.stringify(got)}`);
  const st = duelNextVignette(voter, [s], [presses("r-st", "New market", "Strategic Thinking"), presses("r-ex", "Budget cut", "Executing")], trees);
  ok(st?.roomKey === "r-st", `prefers a room pressing a domain the Crawler rarely reads: ${st?.roomKey}`);
  ok(!duelNextVignette(voter, [s], [rooms[2]!], trees), "archived rooms are never suggested");
  ok(duelNextVignette("nobody@example.com", [s], rooms, trees) === null, "no votes: no suggestion");
  ok(JSON.stringify(duelNextVignette(voter, [s], rooms, trees)) === JSON.stringify(duelNextVignette(voter, [s], [...rooms].reverse(), trees)), "same input, same pick, whatever the order");
  const played2 = duelNextVignette(voter, [s, { ...s, id: "z", roomKey: "r-st", room: rooms[1]! }], [rooms[1]!, presses("r-st2", "Another market", "Strategic Thinking")], trees);
  ok(played2?.roomKey === "r-st2", "prefers a room the Crawler hasn't played");
  ok(!!got && !/@|crawler\d/.test(got.reason) && got.reason.length > 0, "the reason is plain and names no one");
}

console.log(`party-read: ${checks - fails}/${checks}`);
if (fails) process.exit(1);
