// Why text privacy (ADR 0004, 0010) at boss-why's seam: one table of every
// destination × (text saved / deleted) × (Private export opt-in on / off), with
// Crawler names and Unicode why text injected; nothing may leak where forbidden.
import * as XLSX from "xlsx";
import { importRaid, lockTree, type RaidTree } from "@/lib/raid-tree";
import OWNER_RAID from "./lib/fixtures/example-raid-escalation-x1.0.json";
import { chooseApproach, forgetPeople, newSession } from "@/lib/boss-session";
import { blankRoom } from "@/lib/boss-room";
import { bestiary, reveal, roomLoadouts, totalsRow } from "@/lib/boss-engine";
import { captureWhy, safeCopy, withoutWhyText, whyExportNote } from "@/lib/boss-why";
import { onSkin } from "@/lib/skin";
import { PLAIN } from "@/lib/skins";
import { createMemoryDrive, setDriveAdapter } from "@/lib/drive";
import { deleteWhyText, fetchSessions, saveSession, SESSIONS_PATH } from "@/lib/boss-store";
import { privateWorkbook, shareWorkbook } from "@/lib/boss-export";
import { sharedItem } from "@/lib/boss-sources";
import { partyRead } from "@/lib/party-read";
import { crawlerMap } from "@/lib/thinking-map";
import type { CountedLoadout, RawResponse, Room, Session } from "@/lib/boss-types";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

const NAMES = ["Zoë Ångström", "李小龍", "Ngozi Okonjo-Iweala"];
const VOTERS = ["zoe@example.com", "li@example.com", "ngozi@example.com"];
const TEXT = ["Ça dépend 🙂 — the customer first", "数据先行，风险最小 evidence", "Trust people; ask Zoë Ångström"];
/** Live-only text: read from the vote source, never saved. */
const LIVE = "ライブだけ live-only line ✨";
const nameOf = (v: string) => NAMES[VOTERS.indexOf(v)];

const tree: RaidTree = lockTree(importRaid(JSON.stringify(OWNER_RAID)).tree!, []).tree!;
const room: Room = { ...blankRoom(), key: "room-x", type: "raid", title: "Outage at a top account" };

function played(): { s: Session; live: RawResponse[] } {
  let s = newSession({ room, tree, group: { key: "g1", name: "Party", members: VOTERS }, settings: { wantToLead: false, approachRound: false, managerVotes: false, excludeManager: true }, cursor: 0, sessionCount: 0, source: "forms", today: "2026-10-27" });
  s = chooseApproach(s, "A", false);
  const m = s.moves[0]!;
  const windows = (["vote1", "vote2"] as const).map((kind, k) => ({ id: `${m.id}-${kind}`, kind, move: m.id, open: `2026-10-27T10:0${k}:00Z`, close: `2026-10-27T10:0${k}:50Z` }));
  const picks: [string, string, string][] = [["Analytical", "Input", "Learner"], ["Empathy", "Harmony", "Includer"], ["Command", "Woo", "Focus"]];
  const loadouts: CountedLoadout[] = windows.flatMap((w) => VOTERS.map((voter, i) => ({ window: w.id, voter, picks: picks[i]!, want: 3, most: "A", least: null, ref: `${w.id}:${i}`, submitted: w.open.replace(":00Z", ":30Z"), flags: { guest: false, manager: false, panel: false, duplicate: false, late: false, changed: false } }) as unknown as CountedLoadout));
  const live: RawResponse[] = loadouts.map((l, i) => ({ source: "forms", ref: l.ref, voter: l.voter, submitted: l.submitted, picks: l.picks, why: TEXT[i % 3]!, want: null, most: null, least: null }));
  const base: Session = { ...s, windows, loadouts, status: "closed", revealedAt: "2026-10-27T11:00:00Z", held: live.map((r) => ({ ...r, why: `${r.why} ${LIVE}` })) };
  return { s: captureWhy(base, live), live };
}

/** Every string a destination's output carries. */
const flat = (x: unknown): string => (typeof x === "string" ? x : JSON.stringify(x));
const cellsOf = (wb: XLSX.WorkBook) => wb.SheetNames.map((n) => JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets[n]!, { header: 1 }))).join("\n");

type Rule = "always" | "never" | "if-saved" | "if-saved-and-opt-in";
interface Destination {
  name: string;
  out: (s: Session, o: { optIn: boolean; live: RawResponse[] }) => Promise<string>;
  text: Rule;
  names: "allowed" | "never";
  /** Must say Confidential (and why text's warning when it holds text). */
  confidential?: boolean;
  /** Tags must remain after delete. */
  tagsAfterDelete?: boolean;
}

const rv = (s: Session) => reveal(roomLoadouts(s.loadouts, s.windows[0]!.id, true), roomLoadouts(s.loadouts, s.windows[1]!.id, true));
const totals = (s: Session) => [totalsRow(s, "k1", rv(s))];
const profileOf = () => undefined;

const DESTINATIONS: Destination[] = [
  {
    name: "store (boss-sessions.json)",
    text: "if-saved",
    names: "never",
    out: async (s) => {
      const d = createMemoryDrive();
      setDriveAdapter(d);
      await saveSession(s);
      // A stale copy with the text still in it must not bring deleted text back.
      if (!s.whyText) {
        await saveSession({ ...s, whyText: playedOnce.s.whyText });
        const back = (await fetchSessions())[0]!;
        ok(!back.whyText, "store: a stale copy does not bring deleted text back");
        ok(Object.keys(back.reasons ?? {}).length === 6, "store: tags kept after delete");
      }
      return d.files.get(SESSIONS_PATH) ?? "";
    },
  },
  {
    name: "Private export",
    text: "if-saved-and-opt-in",
    names: "allowed",
    confidential: true,
    out: async (s, o) => cellsOf(privateWorkbook({ today: "2026-10-29", sessions: [s], nameOf, live: { [s.id]: Object.fromEntries(o.live.map((r) => [r.ref, r])) }, includeWhy: o.optIn }, XLSX.utils.book_new())),
  },
  {
    name: "Share export",
    text: "never",
    names: "never",
    out: async (s) => cellsOf(shareWorkbook({ scope: "party", today: "2026-10-29", bestiary: bestiary({ sessions: [s], today: "2026-10-29", profileOf }), gaps: [], domains: [], plan: [], totals: totals(s) })),
  },
  { name: "shared Bestiary list", text: "never", names: "never", out: async (s) => flat(totals(s).map((r) => sharedItem(r, "Party"))) },
  { name: "totals (boss-rooms-totals.json)", text: "never", names: "never", out: async (s) => flat(totals(s)) },
  { name: "Bestiary", text: "never", names: "never", out: async (s) => flat(bestiary({ sessions: [s], today: "2026-10-29", profileOf })) },
  { name: "Party read (Gestalt-readable)", text: "never", names: "never", out: async (s) => flat(partyRead(s, { sessions: [s], anchorRoom: "", today: "2026-10-29", names: NAMES })) },
  { name: "shared copy for any shared file", text: "never", names: "never", out: async (s) => flat(safeCopy("shared", s)) },
  {
    name: "shared screen",
    text: "if-saved",
    names: "never",
    tagsAfterDelete: true,
    out: async (s, o) => {
      const v = safeCopy("screen", s, { responses: o.live, refs: s.loadouts.map((l) => l.ref) });
      return flat(v);
    },
  },
];

const playedOnce = played();
const STATES = [
  { label: "text saved", s: playedOnce.s, saved: true },
  { label: "text deleted", s: withoutWhyText(playedOnce.s), saved: false },
];

for (const d of DESTINATIONS)
  for (const st of STATES)
    for (const optIn of [false, true]) {
      const tag = `${d.name} · ${st.label} · opt-in ${optIn ? "on" : "off"}`;
      const out = await d.out(st.s, { optIn, live: playedOnce.live });
      const allowed = d.text === "always" || (d.text === "if-saved" && st.saved) || (d.text === "if-saved-and-opt-in" && st.saved && optIn);
      for (const t of TEXT) ok(out.includes(t) === allowed, `${tag}: why text ${allowed ? "present" : "absent"} (${t.slice(0, 12)}…)`);
      ok(!out.includes(LIVE), `${tag}: live-only text never leaves`);
      if (d.names === "never") for (const n of NAMES) ok(!out.includes(n) || (allowed && TEXT.some((t) => t.includes(n))), `${tag}: no name ${n}`);
      else ok(NAMES.every((n) => out.includes(n)), `${tag}: names present in the Private export`);
      if (d.confidential) {
        ok(out.includes("Confidential"), `${tag}: marked Confidential`);
        ok(out.includes(onSkin(PLAIN, whyExportNote)) === optIn, `${tag}: says deleting doesn't delete the export only when opted in`);
      }
      if (d.tagsAfterDelete && !st.saved) ok(out.includes("evidence") && out.includes("customer"), `${tag}: tags shown once text is deleted`);
    }

// Deleting keeps tags, removes text, per Session and all.
{
  const d = createMemoryDrive();
  setDriveAdapter(d);
  const a = playedOnce.s, b = { ...playedOnce.s, id: "other" };
  await saveSession(a);
  await saveSession(b);
  await deleteWhyText([a.id]);
  let raw = d.files.get(SESSIONS_PATH) ?? "";
  ok(TEXT.every((t) => raw.split(t).length === 3), "per Session delete leaves only the other Session's text (two lines each)");
  await deleteWhyText("all");
  raw = d.files.get(SESSIONS_PATH) ?? "";
  ok(TEXT.every((t) => !raw.includes(t)) && (await fetchSessions()).every((s) => Object.keys(s.reasons ?? {}).length === 6), "delete all: no text, tags kept");
}

// A Crawler who left (ADR 0013): their why text goes with them, the tags and everyone else's text stay, and no destination keeps their address.
// A line another Crawler wrote that names them keeps its words, with their name replaced by "[person]" (ADR 0018), in every copy that can
// show why text, also where a live read still holds the original line.
{
  const gone = forgetPeople(playedOnce.s, { names: [NAMES[0]!], mails: [VOTERS[0]!] }, NAMES.slice(1));
  const RENAMED = "Trust people; ask [person]";
  const leaver = (out: string) => [NAMES[0]!, "Zoë", VOTERS[0]!, TEXT[0]!].filter((t) => out.includes(t));
  const liveById = { [gone.id]: Object.fromEntries(playedOnce.live.map((r) => [r.ref, r])) };
  const copies: [string, string][] = [
    ["the store", await DESTINATIONS[0]!.out(gone, { optIn: true, live: playedOnce.live })],
    ["the shared screen", flat(safeCopy("screen", gone, { responses: playedOnce.live, refs: gone.loadouts.map((l) => l.ref) }))],
    ["the Private export", cellsOf(privateWorkbook({ today: "2026-10-29", sessions: [gone], nameOf, live: liveById, includeWhy: true }, XLSX.utils.book_new()))],
    ["the staying Crawler's Thinking map", flat(crawlerMap(VOTERS[2]!, NAMES[2]!, [gone]).map((m) => m.quotes))],
  ];
  for (const [where, out] of copies) {
    ok(out.includes(RENAMED) && !out.includes(TEXT[2]!), `after Remove, ${where}: the staying Crawler's line reads with "[person]" in the leaver's place`);
    ok(leaver(out).length === 0, `after Remove, ${where}: nothing of the leaver's name, address or text: ${leaver(out)}`);
  }
  ok(flat(gone).includes(TEXT[1]!), "after Remove: a line that doesn't name them stays as written");
  ok(JSON.stringify(gone.reasons) === JSON.stringify(playedOnce.s.reasons), "after Remove: all reason tags stay, as they were");
  ok(JSON.stringify(totals(gone)) === JSON.stringify(totals(playedOnce.s)), "after Remove: totals are the same");
}

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
