// Boss session view model across rooms (Single and Raid), steps, group sizes 0/1/many, votes and held responses.
// Runs under every Skin.
import * as V from "@/lib/boss-session-view";
import { whyView } from "@/lib/boss-why";
import { STARTER_ROOMS } from "@/lib/boss-content";
import { STEPS, goTo, newSession, startCounter, chooseApproach } from "@/lib/boss-session";
import { assignResponses } from "@/lib/boss-engine";
import { legacyPlan } from "@/lib/raid-tree";
import type { CountedLoadout, RawResponse, Session } from "@/lib/boss-types";
import { THEMES, done, ok, scan, shuffle } from "./lib/shapes";
import { skinLiteral } from "./lib/skins";

const flags = (o: Partial<CountedLoadout["flags"]> = {}) => ({ guest: false, manager: false, panel: false, duplicate: false, late: false, changed: false, ...o });
const raw = (i: number, why: string): RawResponse => ({ source: (["forms", "excel", "list"] as const)[i % 3]!, ref: String(100 + i), voter: `v${i}@x.com`, submitted: "2026-10-27T10:00:00Z", picks: shuffle(THEMES).slice(0, 3), why, want: null, most: null, least: null });

let views = 0;
const rooms = [...STARTER_ROOMS.filter((r) => r.type === "single").slice(0, 3), ...STARTER_ROOMS.filter((r) => r.type === "raid").slice(0, 2)];
for (const [ri, room] of rooms.entries())
  for (const n of [0, 1, 2, 7, 40])
    for (const votes of [0, 1, 3, 12])
      for (const status of STEPS.map((s) => s.id)) {
        const members = Array.from({ length: n }, (_, i) => `v${i}@x.com`);
        const judged = { ...room, referenceType: ri % 2 ? "judgment" : room.referenceType } as Session["room"];
        let s = newSession({ room: judged, group: { key: "g", name: n === 1 ? "Ada's crew" : "The Q-Squad", members }, settings: { wantToLead: true, approachRound: ri % 2 === 0, managerVotes: false, excludeManager: false }, cursor: 0, sessionCount: ri, source: (["forms", "excel", "list"] as const)[votes % 3]!, today: "2026-10-27" });
        s = goTo(s, "vote1", "2026-10-27T09:00:00Z");
        const w1 = s.windows[0]!;
        s = goTo(s, status === "panel" ? "panel" : status, "2026-10-27T09:30:00Z");
        const w = V.openWindow(s) ?? w1;
        s = {
          ...s,
          loadouts: Array.from({ length: votes }, (_, i) => ({ window: i % 4 === 3 ? w1.id : w.id, voter: `v${i}@x.com`, picks: shuffle(THEMES).slice(0, 3) as [string, string, string], want: null, most: null, least: null, ref: String(100 + i), submitted: "2026-10-27T09:10:00Z", flags: flags({ panel: i % 5 === 4, guest: i >= n, manager: i === 2 }) })),
          held: Array.from({ length: votes % 3 }, (_, i) => raw(50 + i, "")),
        };
        if (room.type === "raid" && status === "revealed" && votes % 2) s = startCounter(chooseApproach(s, "A", false), votes > 3, "2026-10-27T10:00:00Z");
        const responses = Array.from({ length: votes }, (_, i) => raw(i, i % 2 ? "Because the stakes are high." : ""));
        const display = assignResponses({ windows: s.windows, members, manager: "", revealedAt: s.revealedAt, assign: {}, ignore: [] }, responses);
        const tag = `[${room.type} ${status} n${n} v${votes}]`;
        views++;

        const t = V.voteTally(s, display, members);
        scan(t, `tally${tag}`);
        ok(t.count <= votes && t.expected >= Math.min(n, t.count), `tally counts${tag}`);
        ok((t.duplicatesText === "") === (t.duplicates === 0), `duplicates text${tag}`);
        if (!V.openWindow(s)) ok(t.count === 0 && t.expected === 0, `no open vote, no tally${tag}`);

        const rs = V.raidState(s, [s, { ...s, id: "older", date: "2026-01-01" }]);
        ok(rs.isRaid === (room.type === "raid") && rs.rerun === (room.type === "raid"), `raid state${tag}`);
        ok(rs.options.length > 0, `approach options${tag}`);
        if (rs.reaction) scan([rs.reaction.inject, rs.reaction.source], `reaction${tag}`);

        const d = V.draftView(s, votes % 2 ? "https://forms.office.com/x" : "");
        // Known: a one-member group reads "1 crawlers in …" (kept as-is in the move to the view model; fix separately).
        scan(d, `draft${tag}`);
        ok(d.canStart === !!(votes % 2) && d.checklist[1]!.startsWith(skinLiteral({ dungeon: `${n} crawler`, plain: n === 1 ? "1 person" : `${n} people` })), `draft checklist${tag}`);
        ok(d.judgment === (judged.referenceType === "judgment"), `judgment flag${tag}`);
        scan(V.panelVotesText(V.panelVotes(s)), `panel${tag}`);
        scan(V.scenarioRows(s.room), `scenario${tag}`);
        ok(V.scenarioRows(s.room).every(([, v]) => v), `scenario rows filled${tag}`);
        const whys = V.roundRobin(s, responses);
        scan(whys, `whys${tag}`);
        ok(whys.every((x) => !x.includes("@")), `why lines carry no names${tag}`);
        for (const nums of [[], [101], [101, 102, 140]]) scan(V.deleteSessionText(s, nums), `delete${tag}`);

        const h = V.heldView(s, display, (v) => (v.startsWith("v1") ? "Ada Lovelace" : undefined));
        scan(h, `held${tag}`);
        ok(h.empty === (!s.held.length && !s.loadouts.length && !display.flagged.some((f) => f.reason !== "duplicate")), `held empty-state${tag}`);
        ok(h.windows.reduce((k, x) => k + Number(x.heading.split(": ").pop()), 0) === s.loadouts.filter((l) => s.windows.some((x) => x.id === l.window && x.kind !== "panel")).length, `held counts every vote${tag}`);
        for (const x of s.held) scan(V.heldVoter(x, () => undefined), `held voter${tag}`);
        ok(V.heldVoter({ ...raw(1, ""), voter: "" }, () => undefined) === "unknown voter", `unknown voter${tag}`);
        scan(V.branchesNotTaken(s), `branches${tag}`);
        ok(V.branchesNotTaken(s).length <= (legacyPlan(s.room)?.reactions.length ?? 0), `branches${tag}`);
        const why = whyView(s, responses, V.vote1Refs(s));
        const so = V.speakingOrder(s, why);
        scan(so, `speaking order${tag}`);
        ok([...so.quotes].sort().join("|") === [...why.quotes].sort().join("|") && so.tags.length === why.tags.length, `speaking order keeps every why line${tag}`);
        ok(JSON.stringify(V.speakingOrder(s, why)) === JSON.stringify(so), `speaking order is seeded${tag}`);
        ok(so.quotes.every((x) => !x.includes("@")), `speaking order carries no names${tag}`);
      }

// Speaking order: a different order on a different move, same lines (seeded by session and move).
{
  const room = STARTER_ROOMS[0]!;
  let s = newSession({ room, group: { key: "g", name: "P", members: [] }, settings: { wantToLead: true, approachRound: true, managerVotes: false, excludeManager: false }, cursor: 0, sessionCount: 0, source: "forms", today: "2026-10-27" });
  s = goTo(s, "vote1", "2026-10-27T09:00:00Z");
  const w = s.windows[0]!;
  const rs = Array.from({ length: 8 }, (_, i) => raw(i, `Line ${i}.`));
  s = { ...s, loadouts: rs.map((r) => ({ window: w.id, voter: r.voter, picks: ["Achiever", "Focus", "Empathy"] as [string, string, string], want: null, most: null, least: null, ref: r.ref, submitted: r.submitted, flags: flags() })) };
  const a = V.speakingOrder(s, whyView(s, rs, V.vote1Refs(s))).quotes;
  const other = { ...s, currentMove: "counter-1", windows: s.windows.map((x) => ({ ...x, move: "counter-1" })) };
  const b = V.speakingOrder(other, whyView(other, rs, V.vote1Refs(other))).quotes;
  const tags = Array.from({ length: 8 }, (_, i) => ({ tags: [`t${i}`] }));
  const ta = V.speakingOrder(s, { quotes: [], tags }).tags, tb = V.speakingOrder(other, { quotes: [], tags }).tags;
  ok(ta.length === 8 && ta.map((x) => x.tags[0]).join() !== tb.map((x) => x.tags[0]).join(), "speaking order: tag chips reorder on another move when text is deleted");
  ok(a.length === 8 && [...a].sort().join() === [...b].sort().join(), "speaking order: same lines on another move");
  ok(a.join() !== b.join(), "speaking order: a new order on another move");
  ok(a.join() !== rs.map((r) => r.why).join(), "speaking order: not the arrival order");
}
scan(V.REVIEW_FIELDS, "review");
scan(Object.values(V.CONTINGENCY_LABEL), "contingency");
console.log(`boss session views: ${views}`);
done("boss-session-view");
