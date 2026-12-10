// Raid tree module (validate, import, export, versions) and its storage through the Drive seam.
// Runs under every Skin.
import OWNER from "./lib/fixtures/example-raid-escalation-x1.0.json";
const OWNER_TEXT = JSON.stringify(OWNER, null, 2);
import { issueTarget, importRaid, exportRaid, validate, lockTree, walk, migrate, tolerantParse, newVersion, MERGE, type RaidTree, type RuleId } from "@/lib/raid-tree";
import { addExampleRaid, fetchRaidTrees, saveRaidTree, saveImportedRaid, saveLockedRaid } from "@/lib/raid-store";
import { createMemoryDrive, setDriveAdapter, type DriveResult } from "@/lib/drive";
import { ROOMS_PATH, deleteRoomFile, fetchRoomsFile, library, saveRoom } from "@/lib/boss-store";
import { STARTER_ROOMS } from "@/lib/boss-content";
import { checkRoom } from "@/lib/boss-engine";
import { blankRoom } from "@/lib/boss-room";
import { newSession, raidStartCheck } from "@/lib/boss-session";
import { DOMAINS, type Domain } from "@/lib/roster";
import { APPROACH_IDS, type RaidPlan, type Room } from "@/lib/boss-types";
import { bySkin, leakedTexts } from "./lib/skin";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

/* ---------- The owner's example ---------- */
{
  const r = importRaid(OWNER_TEXT);
  ok(r.errors.ok && r.errors.issues.length === 0, `owner example validates clean: ${JSON.stringify(r.errors.issues)}`);
  ok(r.tree?.room.category === "customer-escalation", "\"Critical escalation\" maps to customer-escalation");
}

/* ---------- Round trip: export is identical ---------- */
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const owner = (): Json => { const o = JSON.parse(OWNER_TEXT); o.room.category = "customer-escalation"; return o; };
{
  const r = importRaid(OWNER_TEXT);
  ok(r.notes.length === 1 && /Customer escalation/.test(r.notes[0]!), `the mapping is a note, not an error: ${r.notes}`);
  ok(r.tree?.room.role === "general" && r.tree.room.happening === OWNER.room.scenario, "scenario becomes the situation text; role is general");
  ok(r.tree?.version === 1 && r.tree.locked === false, "an import is an unlocked draft");
  const out = exportRaid(r.tree!);
  ok(JSON.stringify(JSON.parse(out)) === JSON.stringify(owner()), "export equals the owner's Raid field for field, in order");
  ok(exportRaid(importRaid(out).tree!) === out, "export → import → export is byte-identical");
}

/* ---------- Each single mutation fails with its rule ---------- */
const rulesOf = (text: string, sev: "error" | "warning" = "error", names?: string[]) => [...new Set(importRaid(text, { names }).errors.issues.filter((i) => i.severity === sev).map((i) => i.rule))].sort().join(",");
const counters = (after: string, turn: 1 | 2, goesTo = MERGE) => DOMAINS.map((d, i) => ({ id: `${after}${i}`, turn, afterReaction: after, domain: d, text: `Option ${i} after ${after}, written out in full here.`, goesTo }));
const LONG = "A plausible response that lands on the Party right after the move they chose.";
const MUTATIONS: [RuleId, (o: Json) => void, ("error" | "warning")?, string[]?][] = [
  ["schema-shape", (o) => { delete o.room.stakes; }],
  ["unknown-field", (o) => { o.approaches[0].why = "because"; }],
  ["too-long", (o) => { o.approaches[0].text = "Long. ".repeat(60); }],
  ["duplicate-id", (o) => { o.counteractions[1].id = o.counteractions[0].id; }],
  ["missing-ref", (o) => { o.counteractions[0].goesTo = "ZZ"; }],
  ["one-line-out", (o) => { o.approaches[0].goesTo = "R1,R2"; }],
  ["forward-only", (o) => { o.counteractions[12].goesTo = "T2B"; }],
  ["max-3-reactions", (o) => { o.approaches[3].goesTo = "R4"; o.reactions.push({ id: "R4", turn: 1, presses: "Executing", source: "Email", normal: LONG, heroic: LONG }); o.counteractions.push(...counters("R4", 1)); }],
  ["approach-domains", (o) => { o.approaches[1].domain = o.approaches[0].domain; }],
  ["counteraction-set", (o) => { o.counteractions[1].domain = "Executing"; }],
  ["end-early-turn1", (o) => { o.approaches[3].goesTo = MERGE; }],
  ["turn2-version", (o) => { o.reactions[3].heroic = LONG; }],
  ["heroic-missing", (o) => { o.reactions[0].heroic = ""; }],
  ["unreachable-card", (o) => { o.reactions.push({ id: "T2X", turn: 2, presses: "Influencing", source: "News", normal: LONG, heroic: "" }); o.counteractions.push(...counters("T2X", 2)); }],
  ["banned-word", (o) => { o.merge.text += " The deadly option looks optimal."; }],
  ["real-name", (o) => { o.room.stakes = "Zoë owns the renewal in 4 months"; }, "error", ["Zoë Nguyễn"]],
  ["neglected-domain", (o) => { o.reactions[0].presses = "Executing"; }, "warning"],
  ["shared-reaction-neglect", (o) => { o.reactions[2].presses = "Strategic Thinking"; }, "warning"],
];
ok(rulesOf("{ not json") === "parse", "unreadable text fails with parse");
for (const [rule, mut, sev, names] of MUTATIONS) {
  const o = owner(); mut(o);
  const got = rulesOf(JSON.stringify(o, null, 2), sev ?? "error", names);
  ok(got === rule, `mutation for ${rule} reports exactly ${rule}: got ${got}`);
}
{
  const o = owner(); o.reactions[0].normal = ""; o.counteractions[0].goesTo = "";
  const msgs = importRaid(JSON.stringify(o)).errors.issues.map((i) => i.message);
  ok(leakedTexts(msgs, "import messages").length === 0, `no other Skin's word: ${leakedTexts(msgs, "import messages").slice(0, 2)}`);
  ok(msgs.includes(bySkin({ dungeon: "Reaction R1: Normal is empty. Fill it in.", plain: "Reaction R1: Standard is empty. Fill it in." })) && msgs.includes("Option C1E: Goes to is empty. Fill it in."), `messages name the card, not the path: ${msgs}`);
}
ok(rulesOf(OWNER_TEXT, "warning") === "", "the owner's Raid has no warnings");
{
  const o = owner(); o.room.title = "<script>alert(1)</script> room";
  const r = importRaid(JSON.stringify(o));
  ok(r.errors.ok && r.tree?.room.title === o.room.title, "text is data: markup is kept as plain text");
  const bad = importRaid("[1,2]");
  ok(!bad.tree && bad.errors.issues.every((i) => i.message.length >= 5 && i.path.length <= 120), "a non-object is refused with readable issues");
}

/* ---------- Tolerant parser ---------- */
{
  const want = exportRaid(importRaid(OWNER_TEXT).tree!);
  const variants: [string, string][] = [
    ["code fence", "```json\n" + OWNER_TEXT + "\n```"],
    ["byte-order mark", "\uFEFF" + OWNER_TEXT],
    ["smart quotes", OWNER_TEXT.replace('"format": "mordecai.raid/1"', "\u201Cformat\u201D: \u201Cmordecai.raid/1\u201D").replace('"title":', "\u201Ctitle\u201D:")],
    ["trailing commas", OWNER_TEXT.replace(/\n\s*\]\s*\n\}$/, ",\n  ],\n}").replace('"constraints": ', '"constraints": ').replace(/("constraints": "[^"]*")/, "$1,")],
    ["everything at once", "\uFEFF```\n" + OWNER_TEXT.replace(/\n\}$/, ",\n}") + "\n```"],
  ];
  for (const [what, text] of variants) {
    const r = importRaid(text);
    ok(text !== OWNER_TEXT && r.errors.ok && !!r.tree && exportRaid(r.tree) === want, `tolerant parser: ${what}`);
  }
  ok(tolerantParse('{"a": "keep, ] this",}').value !== undefined && (tolerantParse('{"a": "keep, ] this",}').value as Json).a === "keep, ] this", "commas inside text are kept");
  ok((tolerantParse('{"a": "she said \u201Chi\u201D"}').value as Json).a === "she said \u201Chi\u201D", "smart quotes inside text are kept");
}

/* ---------- Lock and walk ---------- */
const base = (): RaidTree => importRaid(OWNER_TEXT).tree!;
{
  const t = base();
  ok(lockTree(t, []).tree?.locked === true, "a clean tree locks with nothing to acknowledge");
  const w = importRaid(JSON.stringify((() => { const o = owner(); o.reactions[0].presses = "Executing"; return o; })())).tree!;
  const first = lockTree(w, []);
  ok(first.tree === null && first.unacknowledged.length === 1, "a warning blocks lock until acknowledged");
  ok(lockTree(w, first.unacknowledged.map((i) => i.path)).tree?.locked === true, "acknowledging each warning allows lock");
  const e = base(); e.reactions[0]!.heroic = "";
  ok(lockTree(e, ["reactions[0].heroic"]).tree === null, "an error blocks lock even when acknowledged");
  const steps = walk(t, { approach: "A", counter1: "C1E", counter2: "T2AE" });
  ok(steps.map((s) => s.kind).join() === "approach,reaction,counteraction,reaction,counteraction,merge", `full path walks to the Merge: ${steps.map((s) => s.kind)}`);
  const early = walk(t, { approach: "A", counter1: "C1R" }, true);
  ok(early.at(-1)?.kind === "merge" && early[1]!.kind === "reaction" && early[1]!.version === "heroic", "end early reaches the Merge; a rerun plays Heroic");
  const t2 = walk(t, { approach: "A", counter1: "C1E", counter2: "T2AE" }, true);
  ok(t2[3]!.kind === "reaction" && t2[3]!.version === "normal", "Turn 2 plays its one version on a rerun");
}

/* ---------- Versions through the Drive seam ---------- */
{
  const d = createMemoryDrive({ [ROOMS_PATH]: { version: 1, rooms: [{ key: "keep" }], starter: {} } });
  setDriveAdapter(d);
  const t = base();
  let h = await saveRaidTree("room1", t);
  ok(h.length === 1 && h[0]!.version === 1, "first save is version 1");
  const edit = { ...t, merge: { ...t.merge, text: t.merge.text + " Edited." } };
  h = await saveRaidTree("room1", edit);
  ok(h.length === 1 && h[0]!.merge.text.endsWith("Edited."), "editing an unlocked draft updates it in place");
  const locked = lockTree(h[0]!, []).tree!;
  h = await saveLockedRaid("room1", locked);
  ok(h.length === 1 && h[0]!.locked, "lock saves on the same version");
  h = await saveRaidTree("room1", { ...locked, merge: { ...locked.merge, text: locked.merge.text + " Again." } });
  ok(h.length === 2 && h[0]!.locked && h[0]!.merge.text.endsWith("Edited.") && h[1]!.version === 2 && !h[1]!.locked, "an edit after lock makes version 2; version 1 stays");
  h = await saveImportedRaid("room1", base());
  ok(h.length === 3 && h[2]!.version === 3 && !h[2]!.locked, "an import makes a new unlocked version");
  const again = await fetchRaidTrees("room1");
  ok(JSON.stringify(again) === JSON.stringify(h), "versions read back from the file");
  ok((await fetchRaidTrees("other")).length === 0, "a room with no tree has no versions");
  ok(JSON.parse(d.files.get(ROOMS_PATH)!).rooms[0].key === "keep", "the room library in the same file is untouched");
  ok(newVersion(locked).version === locked.version + 1 && locked.locked, "newVersion copies; the old tree is unchanged");
}

/* ---------- Rooms store only trees: v1.5.0 plans convert on load ---------- */
const OLD_MERGE = "Two weeks later the account is stable and the review is next week. ".repeat(2).trim();
const oldPlan = (): RaidPlan => ({
  map: { A: "r1", B: "r2", C: "r3", D: "r3" },
  reactions: ["r1", "r2", "r3"].map((id, i) => ({ id, likely: { inject: `Normal ${i} ${LONG}`, source: "An email", presses: DOMAINS[(i + 1) % 4]! }, dangerous: { inject: `Heroic ${i} ${LONG}`, source: "A call", presses: DOMAINS[(i + 1) % 4]! } })),
  counterOptions: APPROACH_IDS.map((id, i) => ({ id, text: `Counter ${id} written in full.`, domain: DOMAINS[i]! })),
  contingency: [],
  merge: OLD_MERGE,
  locked: false,
});
const oldRoom = (key: string) => ({ ...blankRoom(), key, title: `Old raid ${key}`, type: "raid", raid: oldPlan() });
{
  setDriveAdapter(createMemoryDrive({ [ROOMS_PATH]: { version: 1, rooms: [oldRoom("old")], starter: {} } }));
  const file = await fetchRoomsFile();
  ok(file.rooms.length === 1 && !("raid" in file.rooms[0]!), "old file, plan only: the room loads without its plan");
  const h = await fetchRaidTrees("old");
  ok(h.length === 1 && h[0]!.version === 1 && !h[0]!.locked, `old file, plan only: the plan loads as tree version 1: ${h.length}`);
  ok(h[0]?.approaches.map((a) => a.goesTo).join() === "r1,r2,r3,r3" && h[0]?.reactions[0]?.normal === `Normal 0 ${LONG}` && h[0]?.reactions[0]?.heroic === `Heroic 0 ${LONG}` && h[0]?.merge.text === OLD_MERGE, "old file, plan only: lines, reactions and the Merge carry over");
}
{
  const t = lockTree(base(), []).tree!;
  const v2 = { ...t, version: 2 };
  const { raid: _plan, ...plain } = oldRoom("new"); // eslint-disable-line @typescript-eslint/no-unused-vars
  setDriveAdapter(createMemoryDrive({ [ROOMS_PATH]: { version: 1, rooms: [plain], starter: {}, raidTrees: { new: [t, v2] } } }));
  ok(JSON.stringify(await fetchRaidTrees("new")) === JSON.stringify([t, v2]), "tree only: every version loads as stored");
  setDriveAdapter(createMemoryDrive({ [ROOMS_PATH]: { version: 1, rooms: [oldRoom("both")], starter: {}, raidTrees: { both: [t] } } }));
  const h = await fetchRaidTrees("both");
  ok(h.length === 1 && JSON.stringify(h[0]) === JSON.stringify(t), "plan and tree both present: the tree wins");
  ok(!("raid" in (await fetchRoomsFile()).rooms[0]!), "plan and tree both present: the plan is dropped");
}
{
  const starter = STARTER_ROOMS[0]!;
  setDriveAdapter(createMemoryDrive({ [ROOMS_PATH]: { version: 1, rooms: [], starter: { [starter.key]: { type: "raid", archived: false, raid: oldPlan() } } } }));
  const file = await fetchRoomsFile();
  const h = await fetchRaidTrees(starter.key);
  ok(h.length === 1 && h[0]!.room.title === starter.title && h[0]!.reactions[0]!.normal === `Normal 0 ${LONG}`, "a starter room's plan loads as its tree, with the starter's scenario");
  ok(!("raid" in file.starter[starter.key]!) && file.starter[starter.key]!.type === "raid", "the starter overlay keeps its other changes, not the plan");
}

{
  const partial = { ...oldRoom("partial"), raid: { reactions: [{ id: "r1", likely: { inject: `Normal 0 ${LONG}` } }, "junk"], merge: OLD_MERGE } };
  setDriveAdapter(createMemoryDrive({ [ROOMS_PATH]: { version: 1, rooms: [partial, oldRoom("fine")], starter: {} } }));
  let file;
  try { file = await fetchRoomsFile(); } catch (e) { ok(false, `a partial plan doesn't break the library: ${e}`); }
  ok(file?.rooms.length === 2 && file.raidTrees.fine?.length === 1, "a partial plan doesn't break the library");
  ok(file?.raidTrees.partial?.[0]?.reactions[0]?.normal === `Normal 0 ${LONG}` && file.raidTrees.partial[0].merge.text === OLD_MERGE, "a partial plan keeps what it has");
}

/* ---------- No write stores a plan ---------- */
{
  const hasPlan = (text: string) => /"raid"\s*:/.test(text);
  const starter = STARTER_ROOMS[0]!;
  const OLD = { version: 1, rooms: [oldRoom("a"), oldRoom("b")], starter: { [starter.key]: { type: "raid", raid: oldPlan() } }, extra: { kept: true } };
  const writes: [string, () => Promise<unknown>][] = [
    ["saving a room", async () => saveRoom((await fetchRoomsFile()).rooms.find((r) => r.key === "a")!)],
    ["saving a room that still carries a plan", () => saveRoom({ ...blankRoom(), ...oldRoom("a") } as Room)],
    ["saving a starter overlay", () => saveRoom({ ...starter, type: "raid", archived: true })],
    ["deleting a room", () => deleteRoomFile("b")],
    ["saving a tree", () => saveRaidTree("a", base())],
    ["saving an import", () => saveImportedRaid("b", base())],
    ["saving a lock", () => saveLockedRaid("a", lockTree(base(), []).tree!)],
  ];
  for (const [what, write] of writes) {
    const d = createMemoryDrive({ [ROOMS_PATH]: OLD });
    setDriveAdapter(d);
    await write();
    const text = d.files.get(ROOMS_PATH)!;
    ok(!hasPlan(text), `${what} writes no plan`);
    const saved = JSON.parse(text);
    ok(saved.extra?.kept === true, `${what} keeps other parts of the file`);
    ok((saved.raidTrees.a?.length ?? 0) >= 1 && saved.raidTrees[starter.key]?.length === 1, `${what} stores the converted trees`);
  }
  const d = createMemoryDrive({ [ROOMS_PATH]: { version: 1, rooms: [], starter: {} } });
  setDriveAdapter(d);
  await saveRoom({ ...blankRoom(), ...oldRoom("c") } as Room);
  const saved = JSON.parse(d.files.get(ROOMS_PATH)!);
  ok(!hasPlan(JSON.stringify(saved)) && saved.raidTrees.c?.[0]?.reactions[0]?.normal === `Normal 0 ${LONG}`, "a new room that still carries a plan is stored with the plan as its tree, not lost");
}

/* ---------- v1.5.0 migration ---------- */
{
  const room = blankRoom();
  Object.assign(room, { title: "Old raid", happening: "x", pressures: ["time"], type: "raid" });
  room.approaches = room.approaches.map((a) => ({ ...a, text: `Approach ${a.id} spelled out at enough length to pass.` }));
  const plan = oldPlan();
  plan.reactions = plan.reactions.map((r, i) => ({ ...r, likely: { ...r.likely, inject: `Normal ${i} ${LONG}`, source: ["Email from the CIO", "A phone call", "Carrier pigeon"][i]! }, dangerous: { ...r.dangerous, inject: `Heroic ${i} ${LONG}` } }));
  plan.counterOptions = plan.counterOptions.map((o) => ({ ...o, text: `Counter ${o.id} written in full.` }));
  plan.contingency = [{ id: "c1", kind: "speed-up", text: "The CIO joins the call in five minutes." }];
  plan.merge = "Two weeks later the account is stable and the review is next week. ".repeat(2);
  const { tree, notes } = migrate(room, plan);
  ok(tree.version === 1 && !tree.locked, "a v1.5.0 Raid becomes version 1");
  ok(APPROACH_IDS.every((id) => tree.approaches.find((a) => a.id === id)!.goesTo === plan.map[id]), "the approach map becomes approach lines");
  const t1 = tree.reactions.filter((r) => r.turn === 1);
  ok(t1.length === 3 && t1.every((r, i) => r.normal === plan.reactions[i]!.likely.inject && r.heroic === plan.reactions[i]!.dangerous.inject), "likely/dangerous become Normal/Heroic");
  ok(t1.map((r) => r.source).join() === "Email,Phone call,Message" && notes.some((n) => /pigeon/.test(n)), `sources map by keyword, else Message with a note: ${t1.map((r) => r.source)}`);
  const targets = new Set(plan.counterOptions.map((o) => plan.map[o.id]));
  const t2r = tree.reactions.filter((r) => r.turn === 2);
  ok(t2r.length === targets.size && t2r.every((r) => r.heroic === "" && targets.has(r.id.replace(/-2$/, ""))), "Turn 2 reactions are copied from the Turn 1 targets");
  ok(tree.reactions.every((r) => tree.counteractions.filter((c) => c.afterReaction === r.id).length === 4), "the shared options are copied after each reaction");
  ok(tree.injects[0]?.purpose === "speed up", "inject kinds map to purposes");
  const structural: RuleId[] = ["missing-ref", "forward-only", "counteraction-set", "one-line-out", "duplicate-id", "unreachable-card", "turn2-version"];
  const bad = validate(tree).issues.filter((i) => structural.includes(i.rule));
  ok(bad.length === 0, `a migrated tree is structurally sound: ${JSON.stringify(bad.slice(0, 2))}`);
}

/* ---------- Sessions keep their tree; issue targets ---------- */
{
  const t = lockTree(base(), []).tree!;
  const v3 = { ...t, version: 3 };
  const room = { ...blankRoom(), type: "raid" as const };
  const sess = newSession({ room, tree: v3, group: { key: "all", name: "Party", members: [] }, settings: { wantToLead: false, approachRound: true, managerVotes: false, excludeManager: true }, cursor: 0, sessionCount: 0, source: "forms", today: "2026-10-29" });
  ok(sess.treeVersion === 3 && sess.tree?.version === 3 && JSON.stringify(sess.tree) === JSON.stringify(v3), `a Session stores the tree it plays, frozen: ${sess.treeVersion}`);
  ok(!("raid" in sess.room), "a Session's room copy carries no plan");
  ok(newSession({ room: blankRoom(), group: { key: "all", name: "Party", members: [] }, settings: sess.settings, cursor: 0, sessionCount: 0, source: "forms", today: "2026-10-29" }).treeVersion === undefined, "a Single room has no tree version");
  ok(issueTarget(t, "reactions[3].heroic").stage === "turn2" && issueTarget(t, "reactions[3].heroic").card === "raid-card-reaction-T2A", "a Turn 2 reaction issue links to its card");
  ok(issueTarget(t, "counteractions[0].goesTo").card === "raid-card-counter-C1E" && issueTarget(t, "room.scenario").card === "room-happening", "option and room issues link to their fields");
}

/* ---------- The example Raid: added in one click, locked, at most once ---------- */
// The app's own copy of the spec's example, which ends on a "would" question so it passes the authoring check.
const PARTY = ["Avery Brooks", "Priya Shah", "Zoë Nguyễn"];
const CLOSING = "What would you do in the next hour?";
const mustFix = (room: Room) => checkRoom(room, PARTY).filter((f) => f.level === "must fix");
const ownRooms = async () => library(await fetchRoomsFile()).filter((r) => r.source !== "starter");
{
  setDriveAdapter(createMemoryDrive({}));
  const res = await addExampleRaid(PARTY);
  ok(res === "added", `adding the example to an empty library adds it (${res})`);
  const mine = await ownRooms();
  const room = mine[0]!;
  ok(mine.length === 1 && room.type === "raid" && room.source === "custom", `one room the Manager owns, a Raid (${mine.map((r) => `${r.source} ${r.type}`)})`);
  ok(room.anonymized === true, "it is marked as checked for names of customers, companies and people");
  ok(mustFix(room).length === 0, `it has no must-fix authoring finding: ${JSON.stringify(mustFix(room))}`);
  const h = await fetchRaidTrees(room.key);
  ok(h.length === 1 && h[0]!.version === 1 && h[0]!.locked, `its tree is locked as version 1 (${h.map((t) => `${t.version}${t.locked ? " locked" : ""}`)})`);
  ok(raidStartCheck(h).tree?.version === 1, `the start check accepts it: ${raidStartCheck(h).problems}`);
  const spec = importRaid(OWNER_TEXT).tree!;
  ok(spec.room.happening.endsWith("What do you do in the next hour?") && h[0]!.room.happening === spec.room.happening.replace("What do you do in the next hour?", CLOSING), `What's happening ends "${CLOSING}"`);
  const asSpec = { ...h[0]!, locked: false, room: { ...h[0]!.room, happening: spec.room.happening } };
  ok(JSON.stringify(asSpec) === JSON.stringify(spec), "the added tree is the spec's example as the import reads it, apart from the closing question");

  // At most once: an active example adds nothing.
  const again = await addExampleRaid(PARTY);
  ok(again === "already there", `adding again says it is already there (${again})`);
  ok((await ownRooms()).length === 1 && JSON.stringify(await fetchRaidTrees(room.key)) === JSON.stringify(h), "adding again leaves one room and the same tree history");

  // Archived: adding restores it, and changes nothing else.
  await saveRoom({ ...room, archived: true });
  const restored = await addExampleRaid(PARTY);
  const back = await ownRooms();
  ok(restored === "restored", `adding an archived example restores it (${restored})`);
  ok(back.length === 1 && JSON.stringify({ ...back[0], archived: true }) === JSON.stringify({ ...room, archived: true }) && !back[0]!.archived, "restoring clears the archived flag and nothing else");
  ok(JSON.stringify(await fetchRaidTrees(room.key)) === JSON.stringify(h), "restoring leaves the tree history as it was");

  // Deleted after an edit (an unlocked version 2): its history stays in the file, so the new copy is version 3, locked.
  const edited = await saveRaidTree(room.key, { ...h[0]!, merge: { ...h[0]!.merge, text: `${h[0]!.merge.text} Edited.` } });
  ok(edited.length === 2 && !edited[1]!.locked, "an edit to the example's locked version is a new unlocked version, like any room's");
  // A copy the Manager made from it is their own room under another key.
  const copy: Room = { ...room, key: "room-copyofexample", title: `${room.title} (copy)` };
  await saveRoom(copy);
  await deleteRoomFile(room.key);
  const readded = await addExampleRaid(PARTY);
  const after = await fetchRaidTrees(room.key);
  ok(readded === "added", `a duplicate under another key leaves the deleted example addable (${readded})`);
  ok(after.length === 3 && after[2]!.version === 3 && after[2]!.locked && JSON.stringify(after.slice(0, 2)) === JSON.stringify(edited), `the new tree is numbered after the history the deleted room left (${after.map((t) => `${t.version}${t.locked ? " locked" : ""}`)})`);
  ok(raidStartCheck(after).tree?.version === 3, `the start check accepts it: ${raidStartCheck(after).problems}`);
  const both = await ownRooms();
  ok(both.length === 2 && both.some((r) => r.key === copy.key && r.title === copy.title), "the copy is left alone");
}
// A Crawler's name is a word in the example's text ("the support case"): the lock refuses it, as the room editor's would.
{
  setDriveAdapter(createMemoryDrive({}));
  const named = [...PARTY, "Case Morgan"];
  const res = await addExampleRaid(named);
  const [room] = await ownRooms();
  const h = await fetchRaidTrees(room!.key);
  ok(res === "added unlocked", `a Party name in the text adds it unlocked (${res})`);
  ok(h.length === 1 && !h[0]!.locked && raidStartCheck(h).tree === null, "its latest tree version is unlocked, so it can't start yet");
  ok(!room!.anonymized, "a room that arrived unlocked is not marked as checked for names");
}
// The room and its tree are one write: a write the Drive Adapter refuses (the first, or a later one) never leaves a room without its tree.
for (const refused of [1, 2]) {
  const d = createMemoryDrive({ [ROOMS_PATH]: { version: 1, rooms: [], starter: {} } });
  let writes = 0;
  const refuse = <A extends unknown[]>(write: (...a: A) => Promise<DriveResult<unknown>>) => (...a: A) => (++writes === refused ? Promise.resolve({ success: false, error: { status: 500, message: "refused" } }) : write(...a));
  setDriveAdapter({ ...d, create: refuse(d.create), update: refuse(d.update) });
  const threw = await addExampleRaid(PARTY).then(() => false, () => true);
  const saved = JSON.parse(d.files.get(ROOMS_PATH)!);
  const hasRoom = (saved.rooms ?? []).length > 0;
  const hasTree = Object.values<unknown[]>(saved.raidTrees ?? {}).some((h) => h.length > 0);
  ok(hasRoom === hasTree, `refusing write ${refused}: the room and its tree are saved together or not at all (room ${hasRoom}, tree ${hasTree})`);
  if (refused === 1) ok(threw && !hasRoom, "a refused write rejects and leaves neither the room nor the tree in the library file");
}

/* ---------- Generated trees ---------- */
let seed = 1606;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; } return b; };
const NAMES = ["Zoë Nguyễn", "José García", "李 华", "Ola", "Siobhan O'Brien", "D'Angelo", "Ng"];
const WORDS = ["renewal", "outage", "café", "naïve", "über", "日本", "plan", "risk", "the", "client", "roadmap", "€500"];
const say = (min: number) => { let s = ""; while (s.length < min) s += `${WORDS[Math.floor(rnd() * WORDS.length)]} `; return s.trim() + "."; };
const other = (d: Domain) => shuffle(DOMAINS.filter((x) => x !== d))[0]!;
function genTree(): Json {
  const ad = shuffle(DOMAINS);
  const nR1 = 1 + Math.floor(rnd() * 3);
  const r1 = Array.from({ length: nR1 }, (_, i) => `R${i + 1}`);
  const approaches = APPROACH_IDS.map((id, i) => ({ id, domain: ad[i]!, text: say(45), goesTo: r1[i < nR1 ? i : Math.floor(rnd() * nR1)]! }));
  const reactions: Json[] = [];
  const cs: Json[] = [];
  let t2n = 0;
  for (const id of r1) {
    const from = approaches.filter((a) => a.goesTo === id).map((a) => a.domain);
    const presses = shuffle(DOMAINS).find((d) => !from.includes(d)) ?? other(from[0]!);
    reactions.push({ id, turn: 1, presses, source: "Email", normal: say(45), heroic: say(45) });
    const n2 = 1 + Math.floor(rnd() * 3);
    const t2ids = Array.from({ length: n2 }, () => `T${++t2n}`);
    DOMAINS.forEach((d, k) => {
      const end = rnd() < 0.25;
      cs.push({ id: `${id}c${k}`, turn: 1, afterReaction: id, domain: d, text: say(25), goesTo: end ? MERGE : t2ids[k % n2]! });
    });
    for (const t of t2ids) {
      if (!cs.some((c) => c.goesTo === t)) { cs.find((c) => c.afterReaction === id)!.goesTo = t; }
    }
    for (const t of t2ids) {
      const from2 = cs.filter((c) => c.goesTo === t).map((c) => c.domain);
      if (!from2.length) continue;
      reactions.push({ id: t, turn: 2, presses: DOMAINS.find((d) => !from2.includes(d)) ?? other(from2[0]), source: "Report", normal: say(45), heroic: "" });
      DOMAINS.forEach((d, k) => cs.push({ id: `${t}c${k}`, turn: 2, afterReaction: t, domain: d, text: say(25), goesTo: MERGE }));
    }
  }
  return { format: "mordecai.raid/1", room: { title: say(5).slice(0, 70), category: "people-and-growth", pressures: ["change"], scenario: say(220), involved: "Two leads", stakes: "Trust", success: "A clear owner", constraints: "One week" },
    approaches, reactions, counteractions: cs, merge: { source: "Meeting", text: say(110) }, contingencyInjects: [] };
}
let gen = 0;
for (let n = 0; n < 300; n++) {
  const o = genTree();
  if (o.reactions.length > 12 || o.counteractions.length > 48) continue;
  gen++;
  const text = JSON.stringify(o);
  const r = importRaid(text, { names: NAMES });
  const errs = r.errors.issues.filter((i) => i.severity === "error");
  ok(r.errors.ok, `generated tree ${n} validates: ${JSON.stringify(errs.slice(0, 2))}`);
  if (!r.tree) continue;
  ok(JSON.stringify(JSON.parse(exportRaid(r.tree))) === JSON.stringify(o), `generated tree ${n} exports identically`);
  for (const a of r.tree.approaches) {
    const reaction = a.goesTo;
    for (const c1 of r.tree.counteractions.filter((c) => c.afterReaction === reaction)) {
      const c2s = c1.goesTo === MERGE ? [undefined] : r.tree.counteractions.filter((c) => c.afterReaction === c1.goesTo).map((c) => c.id);
      for (const c2 of c2s) ok(walk(r.tree, { approach: a.id, counter1: c1.id, counter2: c2 }).at(-1)?.kind === "merge", `every path of tree ${n} reaches the Merge`);
    }
  }
  const [rule, mut, sev, names] = MUTATIONS[n % MUTATIONS.length]!;
  if (rule === "max-3-reactions" || rule === "forward-only" || rule === "end-early-turn1" || rule === "counteraction-set" || rule === "shared-reaction-neglect" || rule === "neglected-domain" || rule === "turn2-version" || rule === "missing-ref" || rule === "duplicate-id") continue;
  const m = JSON.parse(text); mut(m);
  const pick = NAMES[n % NAMES.length]!;
  if (rule === "real-name") m.room.stakes = `Ask ${pick} first`;
  const got = rulesOf(JSON.stringify(m), sev ?? "error", rule === "real-name" ? [pick] : names);
  ok(got === rule, `generated tree ${n}: mutation for ${rule} reports exactly ${rule}: got ${got}`);
}
ok(gen > 100, `enough generated trees: ${gen}`);

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
