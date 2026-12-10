// Why text (ticket 05): rule-based reason tags, coverage, matches-picks,
// the why store in boss-sessions.json, delete paths and the Private export.
// Runs under every Skin.
import { tagReason, tagCoverage, matchesPicks, captureWhy, whyView, reasonSummary, sessionsWithWhy } from "@/lib/boss-why";
import { createMemoryDrive, setDriveAdapter } from "@/lib/drive";
import { fetchSessions, saveSession, deleteSessions, deleteWhyText, SESSIONS_PATH } from "@/lib/boss-store";
import { privateFileName, privateWorkbook, shareFileName, shareWorkbook } from "@/lib/boss-export";
import { leakedWord } from "./lib/skin";
import type { RawResponse, Session } from "@/lib/boss-types";
import * as XLSX from "xlsx";
import { formIntro } from "@/lib/boss-content";
import { DATA_FILES } from "@/lib/features";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

/* ---------- Reason tags ---------- */
{
  ok(tagReason("The customer needs an answer today").join() === "customer,speed", `customer + speed: ${tagReason("The customer needs an answer today")}`);
  ok(tagReason("Look at the data before we risk the launch").join() === "risk,evidence", `risk + evidence: ${tagReason("Look at the data before we risk the launch")}`);
  ok(tagReason("Build trust with people for the long term").join() === "people,long term", "people + long term");
  ok(tagReason("Write a clear plan with steps").join() === "process", "process");
  ok(tagReason("Because.").join() === "untagged", "no rule matches: untagged");
  ok(tagReason("").join() === "untagged", "empty: untagged");
  ok(tagReason("CUSTOMERS first!").join() === tagReason("customers first").join(), "case does not matter");
  ok(tagReason("Ça dépend 🙂 — 你好").join() === "untagged", "Unicode text does not throw");
  const again = tagReason("The customer needs an answer today");
  ok(again.join() === tagReason("The customer needs an answer today").join(), "deterministic");
}
{
  ok(tagCoverage(["customer first", "because", "the data says so", "ok"]) === 50, `coverage 2 of 4 is 50: ${tagCoverage(["customer first", "because", "the data says so", "ok"])}`);
  ok(tagCoverage([]) === 0, "no lines: 0");
  ok(tagCoverage(["a", "b", "risk"]) === 33, "coverage rounds");
}
{
  ok(matchesPicks("Look at the data first", ["Analytical", "Input", "Learner"]) === true, "evidence reason with Strategic Thinking picks matches");
  ok(matchesPicks("Look at the data first", ["Woo", "Communication", "Command"]) === false, "evidence reason with Influencing picks does not match");
  ok(matchesPicks("I trust my Empathy here", ["Empathy", "Achiever", "Focus"]) === true, "naming a pick matches");
  ok(matchesPicks("Because.", ["Empathy"]) === null, "untagged: no call");
}

/* ---------- Why store (boss-sessions.json through the memory drive) ---------- */
const W1 = "w1";
const resp = (ref: string, voter: string, why: string, picks = ["Analytical", "Input", "Learner"]): RawResponse => ({ source: "forms", ref, voter, submitted: "2026-10-28T10:00:00Z", picks, why, want: null, most: null, least: null });
const session = (id: string, refs: string[]): Session => ({
  id, roomKey: "r", room: { title: "Room" } as Session["room"], group: { key: "party", name: "Party", members: [] }, date: "2026-10-28",
  settings: { wantToLead: false, approachRound: false, managerVotes: false, excludeManager: false },
  windows: [{ id: W1, kind: "vote1", move: "main", open: "2026-10-28T09:00:00Z" } as Session["windows"][number]], status: "closed", approachOrder: [], domainOrder: [], chosen: null, tieBreak: false, moves: [], endedEarly: false, revealedAt: "",
  review: { planned: "", happened: "", why: "", sustain: "", improve: "" },
  loadouts: refs.map((ref, i) => ({ ref, voter: `v${i}@x.com`, window: W1, picks: ["Analytical", "Input", "Learner"], submitted: "2026-10-28T10:00:00Z", want: null, most: null, least: null, flags: {} }) as unknown as Session["loadouts"][number]),
  held: [], decisions: [], outcomes: [], cursor: 0, startRef: 0, overrides: { assign: {}, ignore: [] }, currentMove: "main", stepAt: "", stepSeconds: 0, source: "forms", totalsKey: id,
});
const QUOTE_A = "Look at the data before we risk the launch";
const QUOTE_B = "The customer needs an answer today";
const QUOTE_C = "Because.";
const memA = [resp("1", "v0@x.com", QUOTE_A), resp("2", "v1@x.com", QUOTE_B), resp("3", "v2@x.com", QUOTE_C), resp("9", "other@x.com", "not in this Session"), resp("4", "v3@x.com", "setup check")];
const raw = (d: { files: Map<string, string> }) => d.files.get(SESSIONS_PATH) ?? "";
{
  const d = createMemoryDrive();
  setDriveAdapter(d);
  const a = captureWhy(session("s-a", ["1", "2", "3", "4"]), memA);
  ok(a.whyText?.["1"] === QUOTE_A && !a.whyText?.["9"] && !a.whyText?.["4"], `captured only this Session's lines, no setup check: ${JSON.stringify(a.whyText)}`);
  ok(a.reasons?.["1"]?.tags.join() === "risk,evidence" && a.reasons?.["1"]?.matches === true && a.reasons?.["3"]?.tags.join() === "untagged", `tags and matches kept per line: ${JSON.stringify(a.reasons)}`);
  ok(captureWhy(a, memA) === a, "nothing new: same Session back (no save)");
  // A saved line Remove rewrote (someone it named left, ADR 0016) stays rewritten when a later read still holds the original answer.
  const renamed = { ...a, whyText: { ...a.whyText, "1": "Look at the data before [person] risks the launch" } };
  ok(captureWhy(renamed, memA) === renamed, "a line whose reason tags are saved is never saved again: a rewritten line stays rewritten");
  const b = captureWhy(session("s-b", ["1"]), [resp("1", "v0@x.com", QUOTE_B)]);
  await saveSession(a);
  await saveSession(b);
  ok(raw(d).includes(QUOTE_A), "why text saved in boss-sessions.json");
  ok(sessionsWithWhy(await fetchSessions()) === 2, "two Sessions hold text");
  const sum = reasonSummary(a);
  ok(sum.counts.risk === 1 && sum.counts.customer === 1 && sum.counts.untagged === 1 && sum.coverage === 67 && sum.lines === 3, `summary: ${JSON.stringify(sum)}`);
  ok(!JSON.stringify(sum).includes("data before"), "summary never quotes text");

  // Per Session delete: text gone, tags kept, quotes gone from the view, live read falls back to tags.
  await deleteWhyText(["s-a"]);
  const [sa] = (await fetchSessions()).filter((s) => s.id === "s-a");
  ok(!raw(d).includes(QUOTE_A) && raw(d).includes(QUOTE_B), "per Session delete removes only that Session's text");
  ok(!sa.whyText && sa.reasons?.["1"]?.tags.join() === "risk,evidence", "tags kept after delete");
  const v = whyView(sa, memA);
  ok(!v.quotes.length && v.tags.some((t) => t.tags.includes("evidence")), `live read falls back to tags: ${JSON.stringify(v)}`);
  ok(!JSON.stringify(v).includes(QUOTE_A), "no quote in the view after delete");
  ok(captureWhy(sa, memA) === sa, "a later live read does not save deleted text again");
  await saveSession({ ...a });
  ok(!raw(d).includes(QUOTE_A), "a stale copy saved after delete does not bring the text back");
  ok(sessionsWithWhy(await fetchSessions()) === 1, "one Session holds text");

  // Delete all.
  await deleteWhyText("all");
  const all = await fetchSessions();
  ok(sessionsWithWhy(all) === 0 && !raw(d).includes(QUOTE_B), "delete all removes every Session's text");
  ok(all.every((s) => Object.keys(s.reasons ?? {}).length > 0), "delete all keeps tags");

  // Session delete.
  const c = captureWhy(session("s-c", ["1"]), memA);
  await saveSession(c);
  ok(raw(d).includes(QUOTE_A), "text saved for a new Session");
  await deleteSessions(["s-c"]);
  ok(!raw(d).includes(QUOTE_A), "Session delete removes its text");

  // Not deleted: the view quotes saved text even without a live read.
  const e = captureWhy(session("s-e", ["1", "2"]), memA);
  ok(whyView(e, []).quotes.length === 2, "saved text shows without a live read");
}

/* ---------- Private export ---------- */
{
  const s = captureWhy(session("s-x", ["1", "2"]), memA);
  const share = shareWorkbook({ scope: "party", today: "2026-10-29", bestiary: { sessions: 1, votes: 2, confidence: "low", rows: [], split: {} } as never, gaps: [], domains: [], plan: [], totals: [] });
  const text = (wb: XLSX.WorkBook) => wb.SheetNames.map((n) => XLSX.utils.sheet_to_csv(wb.Sheets[n])).join("\n");
  ok(!text(share).includes(QUOTE_A), "Share export has no why text");
  // The Share workbook leaves the app: plain words in every Skin, its file name included.
  const shareLeaks = [...text(share).split(/[\n,]/), shareFileName("2026-10-29")].map((c) => leakedWord(c, true)).filter(Boolean);
  ok(shareLeaks.length === 0, `Share workbook and its file name hold only plain words: ${shareLeaks.join(", ")}`);
  ok(shareFileName("2026-10-29").endsWith(" 2026-10-29.xlsx"), `Share file name ends with the date: ${shareFileName("2026-10-29")}`);
  const def = privateWorkbook({ today: "2026-10-29", sessions: [s], nameOf: () => undefined, live: { "s-x": Object.fromEntries(memA.map((r) => [r.ref, r])) } }, share);
  ok(!text(def).includes(QUOTE_A) && !text(def).includes(QUOTE_B), "Private export leaves why text out by default (saved and live)");
  ok(text(def).includes("risk; evidence"), "Private export carries reason tags by default");
  const opt = privateWorkbook({ today: "2026-10-29", sessions: [s], nameOf: () => undefined, live: {}, includeWhy: true }, share);
  ok(text(opt).includes(QUOTE_A), "opt-in includes saved why text");
  // The Private workbook is a download too: plain words in every Skin, its sheet names and file name included.
  const privateLeaks = [...text(opt).split(/[\n,]/), ...opt.SheetNames, privateFileName("2026-10-29")].map((c) => leakedWord(c, true)).filter(Boolean);
  ok(privateLeaks.length === 0, `Private workbook and its file name hold only plain words: ${privateLeaks.join(", ")}`);
  ok(/Confidential/.test(text(opt)) && /does not delete this export/.test(text(opt)), "opt-in file is marked Confidential and says deleting in Mordecai does not delete it");
}

/* ---------- Privacy wording ---------- */
ok(formIntro().includes("the manager keeps these answers until they delete them, including the original form responses"), "form privacy wording says answers are kept until deleted");
ok(!/quarter|days/i.test(formIntro()), "no time-based promise in the form wording");
ok(DATA_FILES.find((f) => f.name === "boss-sessions.json")?.gestalt === "never", "Gestalt never opens the sessions file");
ok(DATA_FILES.filter((f) => f.gestalt !== "never").every((f) => !/why lines \(kept/.test(f.holds)), "only the sessions file holds why text");

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
