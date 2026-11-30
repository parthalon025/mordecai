// Reading votes while a window is open, without the hook: when to poll, what one read does (re-read after a
// reload, new responses, gaps), what is saved, and the polling loop with its back-off, on a fake clock.
import { BATCH, closeTime, pollMode, pollStep, readVotes, recount, revealVotes, startPolling, type Clock, type VoteReads } from "@/lib/boss-vote-reader";
import { goTo } from "@/lib/boss-session";
import { useLive } from "@/lib/boss-live";
import { FormsError } from "@/lib/boss-forms";
import type { FormMap, VoteSource } from "@/lib/boss-store";
import type { RawResponse, Session } from "@/lib/boss-types";
import type { SourceRead } from "@/lib/boss-sources";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

const W = { id: "w1", kind: "vote1", move: "main", open: "2026-10-28T10:00:00Z", close: "" };
let sid = 0;
const session = (o: Partial<Session> = {}): Session =>
  ({ id: `s${++sid}`, windows: [W], approachOrder: ["A", "B", "C", "D"], startRef: 10, cursor: 10, revealedAt: "", overrides: { assign: {}, ignore: [] }, loadouts: [], held: [], ...o }) as unknown as Session;
const resp = (ref: number, voter: string, o: Partial<RawResponse> = {}): RawResponse =>
  ({ source: "forms", ref: String(ref), voter, submitted: "2026-10-28T10:05:00Z", picks: ["Empathy", "Command", "Focus"], want: null, most: null, least: null, ...o });
const members = ["a@x.com", "b@x.com", "c@x.com"];
const group = { ready: true, members, manager: "m@x.com" };

const MAP: FormMap = { first: "q1", second: "q2", third: "q3", why: "qw", want: "", most: "", least: "" };
const FORMS: VoteSource = { kind: "forms", formId: "f1", link: "", title: "", map: MAP, calibratedRef: 0, sequential: "yes" };
const LIST: VoteSource = { kind: "list", site: "s", list: "l", confirmed: [] };
const voterAt = (n: number) => members[n % 3]!;
const record = (n: number, why = "") => ({ responder: voterAt(n), submitDate: "2026-10-28T10:05:00Z", q1: "Empathy", q2: "Command", q3: "Focus", qw: why });
/** Forms with these response numbers present; logs every number read. */
const forms = (present: Iterable<number>, log: number[] = []): VoteReads => {
  const have = new Set(present);
  return {
    response: async (_f, n) => { log.push(n); return have.has(n) ? record(n) : null; },
    rows: async () => { throw new Error("not a list"); },
  };
};
const rows = (read: SourceRead): VoteReads => ({ response: async () => null, rows: async () => read });
const memory = (s: Session) => Object.keys(useLive.getState().responses[s.id] ?? {}).sort((a, b) => +a - +b).join();
const absent = (s: Session) => [...(useLive.getState().absent[s.id] ?? [])].sort().join();
const read = (s: Session, reads: VoteReads, o: { source?: VoteSource | null; fresh?: Session; ready?: boolean } = {}) =>
  readVotes({ session: s, fresh: () => o.fresh, source: o.source === undefined ? FORMS : o.source, group: { ...group, ready: o.ready ?? true }, reads });

/* ---------- When to poll ---------- */
ok(pollMode(undefined) === "none", "no session: no reads");
ok(pollMode(session()) === "live", "a window is open: poll");
ok(pollMode(session({ windows: [{ ...W, close: "2026-10-28T10:30:00Z" }] as never })) === "once", "every window closed: read back once (why lines show from memory)");
ok(pollMode(session({ windows: [] })) === "once", "no window yet: read back once");

/* ---------- Waiting ---------- */
{
  const log: number[] = [];
  const nothing = { changed: null, saved: false };
  ok(JSON.stringify(await readVotes({ session: undefined, fresh: () => undefined, source: FORMS, group, reads: forms([11], log) })) === JSON.stringify(nothing), "no session: nothing read");
  ok(JSON.stringify(await read(session(), forms([11], log), { source: null })) === JSON.stringify(nothing), "no vote source: nothing read");
  ok(JSON.stringify(await read(session(), forms([11], log), { ready: false })) === JSON.stringify(nothing), "a Crawler's address still unknown: wait");
  ok(log.length === 0, "waiting reads nothing from Forms");
  let threw: unknown = null;
  try { await read(session(), forms([11]), { source: { ...FORMS, map: null } as VoteSource }); } catch (e) { threw = e; }
  ok(threw instanceof FormsError && threw.message === "Finish setup: send the test vote so Mordecai can read your form.", "a form not set up yet: the setup message");
}

/* ---------- New responses and gaps ---------- */
{
  const s = session();
  const r = await read(s, forms([11, 12, 13]));
  ok(r.saved && r.changed?.cursor === 13 && r.changed.loadouts.length === 3, `reads new responses in order and counts them: ${r.changed?.cursor}`);
  ok(memory(s) === "11,12,13", "responses kept in memory");
}
{
  const s = session();
  const r = await read(s, forms([11, 13, 14]));
  ok(r.changed?.cursor === 14 && absent(s) === "12" && memory(s) === "11,13,14", `a deleted response becomes a gap: ${absent(s)}`);
}
{
  const s = session();
  const r = await read(s, forms([11, 16]));
  ok(r.changed?.cursor === 11 && absent(s) === "", "a hole wider than the look-ahead stops the read");
}
{
  const s = session();
  useLive.getState().markAbsent(s.id, ["13"]);
  const log: number[] = [];
  const r = await read(s, forms([11, 14], log));
  ok(log.filter((n) => n === 13).length === 1, `a known-missing number is skipped as look-ahead, only re-checked: ${log}`);
  ok(r.changed?.cursor === 14 && absent(s) === "12,13" && memory(s) === "11,14", `known gap: ${absent(s)}`);
}
{
  // Race: 12 lands between the first miss and the re-check, so it's found, not a gap.
  const s = session({ startRef: 10, cursor: 11 });
  useLive.getState().add(s.id, [resp(11, "a@x.com")]);
  let calls = 0;
  const reads: VoteReads = { response: async (_f, n) => (n === 12 ? (++calls > 1 ? record(12) : null) : n === 13 ? record(13) : null), rows: async () => ({ found: [], cursor: 0, gaps: [] }) };
  const r = await read(s, reads);
  ok(memory(s) === "11,12,13" && absent(s) === "" && r.changed?.cursor === 13, `late arrival re-read, not a gap: ${memory(s)}`);
}
{
  const s = session({ startRef: 0, cursor: 0 });
  const r = await read(s, forms(Array.from({ length: 60 }, (_, i) => i + 1)));
  ok(r.changed?.cursor === BATCH, "one read takes at most a batch");
  const r2 = await read(r.changed!, forms(Array.from({ length: 60 }, (_, i) => i + 1)));
  ok(r2.changed?.cursor === 2 * BATCH, "the next read carries on from there");
}

/* ---------- After a reload ---------- */
{
  // Counted up to 14 before the reload; memory is empty. Never recount from partial memory: read back first.
  const s = session({ startRef: 10, cursor: 14 });
  useLive.getState().add(s.id, [resp(11, "a@x.com")]);
  useLive.getState().markAbsent(s.id, ["12"]);
  const log: number[] = [];
  const r = await read(s, forms([13], log));
  ok(log.slice(0, 2).join() === "13,14", `re-reads only what's neither in memory nor known missing, before new numbers: ${log}`);
  ok(memory(s) === "11,13" && absent(s) === "12,14", "a read-back miss is marked missing");
  ok(r.changed?.loadouts.length === 2, "recounted from everything in memory");
}
{
  const log: number[] = [];
  await read(session({ startRef: 10, cursor: 10 }), forms([], log));
  ok(log[0] === 11, "nothing counted yet: nothing to re-read, straight to new numbers");
}

/* ---------- Excel and list sources ---------- */
{
  const s = session();
  const r = await read(s, rows({ found: [resp(11, "a@x.com", { source: "list" })], cursor: 11, gaps: ["9"] }), { source: LIST });
  ok(r.saved && r.changed?.loadouts.length === 1 && memory(s) === "11" && absent(s) === "9", "a list read: rows counted, gaps marked");
}

/* ---------- What is saved ---------- */
{
  const s = session();
  const empty = await read(s, forms([]));
  ok(empty.changed === null && !empty.saved, "empty memory and no new numbers: nothing to do");
  const first = await read(s, forms([11, 12]));
  ok(first.saved && first.changed?.loadouts.length === 2, "new votes: save");
  const again = await read(first.changed!, forms([11, 12]));
  ok(!again.saved && again.changed === null, "unchanged counts: no save");
}
{
  const s = session();
  const moved = await read(s, rows({ found: [], cursor: 12, gaps: ["11", "12"] }), { source: LIST });
  ok(moved.saved && moved.changed?.cursor === 12 && moved.changed.loadouts.length === 0 && absent(s) === "11,12", "cursor moved past gaps only: save, no votes");
}
{
  // Stale session: the manager closed the window and moved the cursor while we were reading.
  const s = session({ cursor: 10 });
  const latest = { ...s, cursor: 15, windows: [{ ...W, close: "2026-10-28T10:30:00Z" }], status: "revealed" } as unknown as Session;
  const r = await read(s, forms([11]), { fresh: latest });
  ok(r.changed?.cursor === 15, "count against the freshest copy: cursor never goes back");
  ok(r.changed?.windows[0]!.close === "2026-10-28T10:30:00Z" && (r.changed as { status?: string }).status === "revealed", "manager's later changes kept");
}
{
  // A stale save heals: counts on file differ from memory, so recount saves.
  const s = session({ cursor: 12, loadouts: [] });
  useLive.getState().add(s.id, [resp(11, "a@x.com"), resp(12, "")]);
  const r = await read(s, forms([]));
  ok(r.saved && r.changed?.loadouts.length === 1, "stale counts on file are corrected");
  ok(r.changed?.held.length === 1, "an unnamed response is held and saved");
}
{
  // Why lines are captured privately even when the counts don't change.
  const s = session();
  const first = await read(s, forms([11]));
  useLive.getState().add(s.id, [{ ...useLive.getState().responses[s.id]!["11"]!, why: "Customers come first" }]);
  const r = await read(first.changed!, forms([11]));
  ok(!r.saved && r.changed?.whyText?.["11"] === "Customers come first", `a new why line is handed on without a recount save: ${JSON.stringify(r)}`);
  const again = await read(r.changed!, forms([11]));
  ok(again.changed === null, "a why line already tagged isn't handed on again");
}

/* ---------- Recount ---------- */
{
  const s = session({ approachOrder: ["C", "A", "D", "B"], cursor: 12 });
  const counted = recount(s, [resp(11, "a@x.com", { most: "A", least: "D" })], members, "m@x.com");
  ok(counted.loadouts[0]?.most === "C" && counted.loadouts[0]?.least === "B", `shuffled letters map back: ${JSON.stringify(counted.loadouts[0])}`);
  const out = recount(s, [resp(9, "a@x.com"), resp(13, "b@x.com")], members, "m@x.com");
  ok(out.loadouts.length === 0, "responses outside startRef..cursor aren't counted");
}
/* ---------- Capture (ticket 04): new optional questions ---------- */
{
  const w1 = { id: "w1", kind: "vote1", move: "action", open: "2026-10-28T10:00:00Z", close: "2026-10-28T10:10:00Z" };
  const w2 = { id: "w2", kind: "vote2", move: "action", open: "2026-10-28T10:20:00Z", close: "2026-10-28T10:30:00Z" };
  const w3 = { id: "w3", kind: "vote1", move: "counter-1", open: "2026-10-28T10:40:00Z", close: "2026-10-28T10:50:00Z" };
  const wd = { id: "wd", kind: "debrief", move: "merge", open: "2026-10-28T11:00:00Z", close: "" };
  const s = session({ windows: [w1, w2, w3, wd] as never, cursor: 20 });
  const mem = [
    resp(11, "a@x.com", { submitted: "2026-10-28T10:01:30Z", next: "Influencing", sure: 4 }),
    resp(12, "a@x.com", { submitted: "2026-10-28T10:21:00Z", next: "Executing", sure: 5 }),
    resp(13, "a@x.com", { submitted: "2026-10-28T10:41:00Z", next: "Executing", sure: 2 }),
    resp(14, "b@x.com", { submitted: "2026-10-28T10:02:00Z" }),
    resp(15, "a@x.com", { submitted: "2026-10-28T11:01:00Z", picks: ["", "", ""], useful: "Focus", change: "Less reading time" }),
    resp(16, "a@x.com", { submitted: "2026-10-28T11:02:00Z", picks: ["", "", ""], useful: "Empathy", change: "" }),
  ];
  const out = recount(s, mem, members, "m@x.com");
  const at = (w: string, v = "a@x.com") => out.loadouts.find((l) => l.window === w && l.voter === v);
  ok(at("w1")?.next === "Influencing", `"what will this test next" kept at the action's vote 1: ${JSON.stringify(at("w1"))}`);
  ok(at("w2")?.next === undefined && at("w3")?.next === undefined, "\"what will this test next\" only at the action's vote 1");
  ok(at("w1")?.sure === 4 && at("w2")?.sure === 5 && at("w3")?.sure === 2, "how sure: kept on every vote");
  ok(at("w1", "b@x.com")?.sure === undefined && at("w1", "b@x.com")?.next === undefined, "an old form's vote: questions not asked stay absent");
  ok(at("w1")?.seconds === 90, `time to vote derived from the window opening: ${at("w1")?.seconds}`);
  ok(!out.held.some((h) => h.ref === "15" || h.ref === "16") && !out.loadouts.some((l) => l.window === "wd"), "a debrief vote is neither held nor counted as a loadout");
  useLive.getState().add(s.id, mem);
  const saved = await read({ ...out, debrief: [] }, forms([]));
  ok(saved.saved && saved.changed?.debrief?.length === 1, "a new debrief answer is saved");
  ok(!(await read(out, forms([]))).saved, "an unchanged debrief: no save");
  ok(out.debrief?.length === 1 && out.debrief[0].useful === "Empathy" && out.debrief[0].voter === "a@x.com", `debrief vote after the Merge: latest per Crawler: ${JSON.stringify(out.debrief)}`);
}


/* ---------- Closing a vote ---------- */
// Forms stamps each vote with its own clock, this PC closes windows with its clock: a vote read and shown as
// locked in before the close can carry a later time. Records here are stamped 10:05:00 (record()).
{
  const room = { type: "single" } as Session["room"];
  const reveal = (s: Session, reads: VoteReads, at: string, fresh?: () => Session | undefined) =>
    revealVotes({ session: s, fresh: fresh ?? (() => s), source: FORMS, group, reads }, at);
  {
    const s = session({ room, status: "vote2" });
    const live = (await read(s, forms([11, 12, 13]))).changed!;
    ok(live.loadouts.length === 3, "three votes locked in while vote 2 is open");
    const r = (await reveal(live, forms([11, 12, 13]), "2026-10-28T10:04:58Z"))!;
    ok(r.status === "revealed" && r.loadouts.length === 3, `revealed 2 s "before" Forms' stamps: every vote already read counts: ${r.loadouts.length}`);
    ok(r.windows.every((w) => w.close) && r.revealedAt === r.windows[0]!.close, "vote 2 is closed at the reveal");
    const late: VoteReads = { response: async (_f, n) => (n <= 13 ? record(n) : n === 14 ? { ...record(14), submitDate: "2026-10-28T10:07:00Z" } : null), rows: async () => ({ found: [], cursor: 0, gaps: [] }) };
    const after = await read(r, late, { fresh: r });
    ok((after.changed ?? r).loadouts.length === 3, "a vote sent after the reveal still doesn't count");
  }
  {
    const s = session({ room, status: "vote2" });
    const live = (await read(s, forms([11, 12]))).changed!;
    const r = (await reveal(live, forms([11, 12, 13]), "2026-10-28T10:06:00Z"))!;
    ok(r.loadouts.length === 3, `a vote only the reveal's own read finds is counted: ${r.loadouts.length}`);
  }
  {
    // Vote 2 closes before the last read's save lands: the cached copy still has the old cursor.
    const s = session({ room, status: "vote2" });
    const r = (await reveal(s, forms([11, 12, 13]), "2026-10-28T10:06:00Z", () => s))!;
    ok(r.loadouts.length === 3 && r.cursor === 13, `counted from the reveal's read, not a copy its save hasn't reached: ${r.loadouts.length} counted, cursor ${r.cursor}`);
  }
  {
    const live = (await read(session({ room, status: "vote2" }), forms([11, 12]))).changed!;
    const down: VoteReads = { response: async () => { throw new Error("Forms is busy."); }, rows: async () => { throw new Error("x"); } };
    const r = (await reveal(live, down, "2026-10-28T10:06:00Z"))!;
    ok(r.status === "revealed" && r.loadouts.length === 2, "the source down at the reveal: reveal what's already read");
  }
  {
    // Close vote 1 (to the round robin) 2 s "before" Forms' stamps; the next read recounts.
    const s = session({ room, status: "vote1" });
    const live = (await read(s, forms([11, 12, 13]))).changed!;
    const closed = goTo(live, "roundrobin", "2026-10-28T10:04:58Z", closeTime(live.id, "2026-10-28T10:04:58Z"));
    const r = (await read(closed, forms([11, 12, 13]), { fresh: closed })).changed ?? closed;
    ok(r.loadouts.length === 3 && r.held.length === 0, `closing vote 1 keeps every vote already read: ${r.loadouts.length} counted, ${r.held.length} held`);
    ok(r.stepAt === "2026-10-28T10:04:58Z", "the step clock still starts at this PC's time");
  }
  {
    const s = session();
    ok(closeTime(s.id, "2026-10-28T10:30:00Z") === "2026-10-28T10:30:00Z", "nothing read yet: close now");
    useLive.getState().add(s.id, [resp(11, "a@x.com")]);
    ok(closeTime(s.id, "2026-10-28T10:30:00Z") === "2026-10-28T10:30:00Z", "every vote read stamped earlier: close now");
    ok(closeTime(s.id, "2026-10-28T10:04:00Z") === "2026-10-28T10:05:00.001Z", "a vote read with a later stamp: close just after it");
  }
}

/* ---------- Polling: the step and the loop ---------- */
const status = (id: string) => useLive.getState().status[id];
{
  const ok1 = await pollStep({ id: "p1", read: async () => true, stopped: () => false });
  ok(ok1 === 4_000 && status("p1")?.state === "idle", "a good read: idle, next in 4 seconds");
  const delays: (number | null)[] = [];
  for (let i = 0; i < 4; i++) delays.push(await pollStep({ id: "p1", read: async () => { throw new Error("Forms is busy."); }, stopped: () => false }));
  ok(delays.join() === "8000,16000,30000,30000", `errors in a row back off: 8, 16, then at most 30 seconds: ${delays}`);
  ok(status("p1")?.state === "error" && status("p1")?.message === "Forms is busy." && status("p1")?.errors === 4, "the error is shown, counted across reads");
  await pollStep({ id: "p1", read: async () => { throw "odd"; }, stopped: () => false });
  ok(status("p1")?.message === "The vote source didn't respond.", "an error without a message: plain wording");
  ok((await pollStep({ id: "p1", read: async () => true, stopped: () => false })) === 4_000 && status("p1")?.errors === 0, "a good read resets the back-off");
  let seen = "";
  await pollStep({ id: "p2", read: async () => { seen = status("p2")?.state ?? ""; }, stopped: () => false });
  ok(seen === "reading", "reading is shown while the read runs");
  let stop = false;
  const gone = await pollStep({ id: "p3", read: async () => { stop = true; throw new Error("late"); }, stopped: () => stop });
  ok(gone === null && status("p3")?.state === "reading", "stopped during a read: no further status, no next read");
}
{
  // The loop on a fake clock: reads at once, then at each step's delay, until stopped.
  let now = 0;
  const timers: { at: number; fn: () => void; id: number }[] = [];
  let tid = 0;
  const clock: Clock = {
    set: (fn, ms) => { timers.push({ at: now + ms, fn, id: ++tid }); return tid; },
    clear: (h) => { const i = timers.findIndex((t) => t.id === h); if (i >= 0) timers.splice(i, 1); },
  };
  const settle = () => new Promise((r) => setImmediate(r));
  const advance = async (ms: number) => {
    const end = now + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const t = timers[0];
      if (!t || t.at > end) break;
      timers.shift();
      now = t.at;
      t.fn();
      await settle();
    }
    now = end;
  };
  const readsAt: number[] = [];
  let fail = false;
  const stopLoop = startPolling({ id: "loop", read: async () => { readsAt.push(now); if (fail) throw new Error("down"); }, clock });
  await settle();
  ok(readsAt.join() === "0", "reads at once");
  await advance(3_999);
  ok(readsAt.length === 1, "nothing before 4 seconds");
  await advance(1);
  ok(readsAt.join() === "0,4000", "again after 4 seconds");
  fail = true;
  await advance(4_000 + 8_000 + 16_000 + 30_000 + 30_000);
  ok(readsAt.join() === "0,4000,8000,16000,32000,62000,92000", `backs off while the source fails: 8, 16, then every 30 seconds: ${readsAt}`);
  await advance(29_999);
  ok(readsAt.length === 7, "never sooner than 30 seconds after many errors in a row");
  fail = false;
  await advance(1 + 4_000);
  ok(readsAt.slice(-2).join() === "122000,126000", `back to every 4 seconds after a good read: ${readsAt}`);
  fail = true;
  await advance(4_000 + 8_000);
  ok(readsAt.slice(-2).join() === "130000,138000", `a new run of errors starts again at 8 seconds: ${readsAt}`);
  stopLoop();
  await advance(60_000);
  ok(readsAt.length === 11 && timers.length === 0, "stopped: no more reads, no timer left");
}

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
