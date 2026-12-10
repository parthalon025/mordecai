// Claiming and tossing a Loot box, without the hook: what claiming each kind does (open a Quest, form an
// Alliance, or just claim), the note shown with the System's voice on or off, and the claims cache; and Boss Rooms
// boxes (a room draft is claimed when its room is saved; the other kinds change a saved room).
import { claimStep, bossClaimStep, tossNote, restoreNote, questNote, decided, withClaim } from "@/lib/loot-claim";
import { alreadyAlliesLine, claimLine, tossLine, undoLine } from "@/lib/loot-announcer";
import type { LootBox } from "@/lib/loot";
import { BOSS_LOOT_KINDS, type BossLootBox } from "@/lib/boss-loot";
import type { Room } from "@/lib/boss-types";
import type { Roster } from "@/lib/roster";
import { runOnSkin } from "@/lib/skin";
import { PLAIN } from "@/lib/skins";
import { skinById } from "./lib/skin";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const box = (o: Partial<LootBox>): LootBox => ({ id: "b1", created: "", about: [], kind: "insight", title: "Pair on demos", text: "Why it works", themes: [], principle: "", rarity: "bronze", ...o });
const roster: Roster = {
  people: [
    { name: "Zoë Nguyễn", themes: [{ rank: 3, theme: "Woo", domain: "Influencing" }, { rank: 12, theme: "Focus", domain: "Executing" }], dominant: [] },
    { name: "D'Angelo", themes: [], dominant: [] },
  ],
  pairingHistory: [
    { names: ["d'angelo", "ZOË NGUYỄN"], date: "2026-09-01", status: "active" },
    { names: ["Ola", "Zoë Nguyễn"], date: "2026-08-01", status: "ended" },
  ],
} as unknown as Roster;

/* ---------- Quest ideas open the Quest ---------- */
{
  const q = box({ kind: "quest", about: ["Zoë Nguyễn"], title: "Run the kickoff", text: "Use Woo", themes: ["Focus", "Woo"] });
  const s = claimStep(q, roster, true);
  ok(s.kind === "quest" && s.href === "/people/Zo%C3%AB%20Nguy%E1%BB%85n#crawler-grow", `opens their Grow section: ${JSON.stringify(s)}`);
  ok(s.kind === "quest" && s.draft.person === "Zoë Nguyễn" && s.draft.goal === "Run the kickoff" && s.draft.approach === "Use Woo" && s.draft.lootId === "b1" && s.draft.box === q, "the draft carries the box");
  ok(s.kind === "quest" && s.draft.leadTheme === "Woo", "lead Theme: the first the box names from their top 10");
  const unknown = claimStep({ ...q, about: ["Stranger"] }, roster, true);
  ok(unknown.kind === "quest" && unknown.draft.leadTheme === "", "a Crawler not on the roster: no lead Theme");
  ok(claimStep({ ...q, about: ["Zoë Nguyễn", "D'Angelo"] }, roster, false).kind === "claim", "a Quest idea about two Crawlers is just claimed");
  ok(claimStep(q, undefined, false).kind === "quest", "roster still loading: the Quest still opens");
}

/* ---------- Alliance ideas form the Alliance ---------- */
{
  const a = box({ kind: "alliance", about: ["Zoë Nguyễn", "D'Angelo"], title: "Demo duo" });
  const already = claimStep(a, roster, false);
  ok(already.kind === "already-allies" && already.note.title === "Already allies" && already.note.description === "Zoë Nguyễn and D'Angelo have an active alliance.", `active Alliance (any case, any order): no second one: ${JSON.stringify(already)}`);
  const voiced = claimStep(a, roster, true);
  ok(voiced.kind === "already-allies" && voiced.note.description === alreadyAlliesLine("b1"), "the System's voice when extras are on");

  const ended = claimStep({ ...a, about: ["Ola", "Zoë Nguyễn"] }, roster, false);
  ok(ended.kind === "ally" && ended.a === "Ola" && ended.b === "Zoë Nguyễn", "an ended Alliance can be formed again");
  ok(ended.kind === "ally" && ended.formed.title === "Alliance formed" && ended.formed.description === "Ola and Zoë Nguyễn", "plain note once formed");
  ok(ended.kind === "ally" && ended.failed === "Couldn't save the alliance to OneDrive. Try again.", "failure note");
  const voicedNew = claimStep({ ...a, about: ["Ola", "Zoë Nguyễn"] }, roster, true);
  ok(voicedNew.kind === "ally" && voicedNew.formed.description === claimLine({ ...a, about: ["Ola", "Zoë Nguyễn"] }), "the System announces it with extras on");
  ok(claimStep(a, undefined, false).kind === "ally", "roster still loading: no history, so it forms");
  ok(claimStep({ ...a, about: ["Ola"] }, roster, false).kind === "claim", "an Alliance idea about one Crawler is just claimed");
}

/* ---------- Everything else is claimed ---------- */
{
  for (const kind of ["insight", "synergy", "tactic", "duel", "recognition"] as const) {
    const b = box({ kind, about: ["Zoë Nguyễn"] });
    const plain = claimStep(b, roster, false);
    ok(plain.kind === "claim" && plain.note.title === "Loot box claimed" && plain.note.description === "Pair on demos", `${kind}: claimed with its title`);
    const voiced = claimStep(b, roster, true);
    ok(voiced.kind === "claim" && voiced.note.description === claimLine(b), `${kind}: the System's line with extras on`);
  }
  ok(claimStep(box({ about: [] }), roster, false).kind === "claim", "a whole-Party box is claimed");
}

/* ---------- Boss Rooms loot: a room draft is claimed when its room is saved ---------- */
{
  const room = (o: Partial<Room>): Room => ({ key: "r1", source: "custom", title: "Outage room", category: "customer-escalation", role: "general", pressures: [], happening: "x", involved: "", stakes: "", success: "", constraints: "", approaches: [], type: "single", referenceType: "none", updated: "2026-10-01", ...o }) as Room;
  const draft = (key: string) => room({ key, source: "gestalt", title: "Drafted room" });
  const bossBox = (o: Partial<BossLootBox>): BossLootBox => ({ id: "g-8", created: "2026-10-24", kind: "room-draft", room: "", title: "Drafted room", draft: draft(""), ...o });
  const library = [room({ key: "r1" }), room({ key: "r2", title: "Other room" })];

  const open = bossClaimStep(bossBox({}), library);
  ok(open.kind === "open-editor" && open.room.key === "gestalt-g-8" && open.room.title === "Drafted room" && open.room.source === "gestalt", `a room draft opens its draft under a key from the box id: ${JSON.stringify(open).slice(0, 120)}`);
  const claimLabel = BOSS_LOOT_KINDS.find((k) => k.id === "room-draft")!.claim;
  ok(open.kind === "open-editor" && /saved/.test(open.failed) && /still listed/.test(open.failed) && open.failed.includes(`"${claimLabel}"`), `the failure note says the room is saved, the box is still listed, and names the button by its label: ${open.kind === "open-editor" ? open.failed : ""}`);
  const again = bossClaimStep(bossBox({}), library);
  ok(open.kind === "open-editor" && again.kind === "open-editor" && again.room.key === open.room.key, "the same box twice opens under the same key");
  const crowded = bossClaimStep(bossBox({}), [...library, room({ key: "gestalt-g-9" }), room({ key: "gestalt-g-8-g-8" })]);
  ok(crowded.kind === "open-editor" && crowded.room.key === "gestalt-g-8", "the key does not depend on what the library holds");
  const written = bossClaimStep(bossBox({ room: "r1", draft: draft("r1") }), library);
  ok(written.kind === "open-editor" && written.room.key === "gestalt-g-8", "a room key the box writes is not a room to change: a draft always makes a new room");
  const other = bossClaimStep(bossBox({ id: "g-9" }), library);
  ok(other.kind === "open-editor" && other.room.key === "gestalt-g-9", "another box, another key");

  const saved = bossClaimStep(bossBox({}), [...library, room({ key: "gestalt-g-8", title: "Drafted room" })]);
  ok(saved.kind === "already-saved" && saved.note.title === "Room already saved" && saved.note.description === "That room is already in your library, so its draft is claimed.", `a draft whose room is already in the library is claimed, no second copy: ${JSON.stringify(saved)}`);
  ok(bossClaimStep(bossBox({ draft: undefined }), library).kind === "refuse", "a room draft with no draft in it is refused");

  const reference = bossBox({ kind: "reference-draft", room: "r1", draft: undefined, reference: { points: {}, top: [], phaseNote: "", label: "gestalt" } });
  const inject = bossBox({ kind: "inject-list", room: "r1", draft: undefined, raid: { locked: false } });
  const review = bossBox({ kind: "room-review", room: "r1", draft: undefined, review: { pass: true, notes: [], date: "2026-10-24" } });
  for (const b of [reference, inject, review]) {
    const step = bossClaimStep(b, library);
    ok(step.kind === "change-room" && step.room.key === "r1", `${b.kind}: with its room present, change that room then claim`);
    const gone = bossClaimStep(b, [room({ key: "r2" })]);
    ok(gone.kind === "refuse" && gone.message === "That room isn't in your library anymore.", `${b.kind}: its room gone, refused`);
  }
}

/* ---------- Toss, restore, Quest saved ---------- */
{
  const b = box({});
  ok(JSON.stringify(tossNote(b, false)) === JSON.stringify({ title: "Loot box tossed", description: "Pair on demos" }), "toss: plain note with the title");
  ok(tossNote(b, true).description === tossLine(b), "toss: the System's line");
  ok(restoreNote(b, false) === null, "undo with extras off: no second note");
  ok(JSON.stringify(restoreNote(b, true)) === JSON.stringify({ title: "Loot box restored", description: undoLine(b) }), "undo with extras on: the System notes it");
  ok(questNote(b, false) === null, "Quest saved, extras off: no note");
  ok(JSON.stringify(questNote(b, true)) === JSON.stringify({ title: "Quest accepted", description: claimLine(b) }), "Quest saved, extras on: the System accepts it");
}

/* ---------- Claims ---------- */
{
  ok(JSON.stringify(decided("claimed")) === JSON.stringify({ status: "claimed", on: "2026-10-15" }), "a decision is dated today");
  const before = { a: decided("tossed") };
  const after = withClaim(before, "b", decided("claimed"));
  ok(Object.keys(after).join() === "a,b" && Object.keys(before).join() === "a", "a decision is added without changing the old copy");
  ok(Object.keys(withClaim(after, "a", null)).join() === "b", "undo clears the decision");
  ok(Object.keys(withClaim(undefined, "a", null)).length === 0, "no claims yet: clearing is harmless");
}

/* ---------- On Plain, the notes use Plain's words ---------- */
{
  runOnSkin(PLAIN);
  const b = box({ kind: "insight", about: ["Zoë Nguyễn"] });
  const claimed = claimStep(b, roster, false);
  ok(claimed.kind === "claim" && claimed.note.title === "Gestalt's suggestion claimed", "Plain: claimed");
  ok(tossNote(b, false).title === "Gestalt's suggestion tossed", "Plain: tossed");
  const a = box({ kind: "alliance", about: ["Zoë Nguyễn", "D'Angelo"] });
  const already = claimStep(a, roster, false);
  ok(already.kind === "already-allies" && already.note.description === "Zoë Nguyễn and D'Angelo have an active partnership.", "Plain: already partners");
  const formed = claimStep({ ...a, about: ["Ola", "Zoë Nguyễn"] }, roster, false);
  ok(formed.kind === "ally" && formed.formed.title === "Partnership formed" && formed.failed === "Couldn't save the partnership to OneDrive. Try again.", "Plain: a partnership formed, or not saved");
  // The notes for a room draft have no article or possessive in front of the Skin's word, which on Plain is "Gestalt's suggestion".
  const draftBox: BossLootBox = { id: "g-8", created: "2026-10-24", kind: "room-draft", room: "", title: "Drafted room", draft: { key: "", source: "gestalt", title: "Drafted room" } as Room };
  const saved = bossClaimStep(draftBox, [{ key: "gestalt-g-8" } as Room]);
  const open = bossClaimStep(draftBox, []);
  const words = [saved.kind === "already-saved" ? saved.note.description : "", open.kind === "open-editor" ? open.failed : ""];
  ok(words.every((w) => w && !/(\bthe|\ba|'s) Gestalt's/.test(w)), `Plain: the room draft notes read right: ${words.join(" | ")}`);
  runOnSkin(skinById("dungeon"));
}

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
