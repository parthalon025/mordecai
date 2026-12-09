// The vote source at its interface: Microsoft Forms, the form's Excel workbook and a SharePoint list, each on a
// fake of the Microsoft 365 connector calls. What the manager sees of the source, where a new Session starts
// reading, what one read finds (re-reads after a reload, new votes, gaps) and which votes a delete removes.
// Runs under every Skin.
import { voteSource, type VoteConnectors } from "@/lib/vote-source";
import type { FormMap, VoteSource } from "@/lib/boss-store";
import type { Session } from "@/lib/boss-types";
import { FormsError } from "@/lib/boss-forms";
import { bySkin } from "./lib/skin";

// The app runs in a browser: links are checked against the page's origin.
(globalThis as { window?: unknown }).window ??= { location: { origin: "https://app.test" } };

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

const unused = async (): Promise<never> => { throw new Error("not called in this check"); };
/** A fake of the connector calls: every call fails unless the check supplies it. */
const port = (o: Partial<VoteConnectors> = {}): VoteConnectors => ({ formsResponse: unused, excelRows: unused, listItems: unused, deleteListItems: unused, ...o });

const MAP: FormMap = { first: "q1", second: "q2", third: "q3", why: "qw", want: "", most: "", least: "" };
const FORMS: VoteSource = { kind: "forms", formId: "f1", link: "https://forms.office.com/Pages/ResponsePage.aspx?id=f1", title: "Boss Rooms (Night Shift)", map: MAP, calibratedRef: 3, sequential: "yes" };
const EXCEL: VoteSource = { kind: "excel", formId: "f1", link: "https://forms.office.com/Pages/ResponsePage.aspx?id=f1", title: "", drive: "b!drive", file: "file1", table: "Table1" };
const LIST: VoteSource = { kind: "list", site: "https://contoso.sharepoint.com/sites/votes", list: "Loadouts", confirmed: [] };

/* ---------- What the manager sees of the source ---------- */
{
  ok(voteSource(null, port()) === null, "no source set up: none");
  const f = voteSource(FORMS, port())!;
  ok(f.kind === "forms" && f.label === 'Microsoft Form "Boss Rooms (Night Shift)"', `a form, by its title: ${f.label}`);
  ok(voteSource({ ...FORMS, title: "" }, port())!.label === 'Microsoft Form "Boss Rooms"', "a form without a title: the template's name");
  ok(f.link === FORMS.link, "a form's link is the vote link");
  ok(f.ready, "a form with its test vote read is ready");
  ok(!voteSource({ ...FORMS, map: null }, port())!.ready, "a form still waiting for the test vote isn't ready");
  ok(voteSource({ ...FORMS, link: "javascript:alert(1)" }, port())!.link === "", "an unsafe link is never handed on");

  const x = voteSource(EXCEL, port())!;
  ok(x.kind === "excel" && x.label === "Form workbook in Excel" && x.link === EXCEL.link && x.ready, `the workbook: ${x.label}`);

  const l = voteSource(LIST, port())!;
  ok(l.kind === "list" && l.label === 'SharePoint list "Loadouts"' && l.link === LIST.site && l.ready, `a list, by its name, linked to its site: ${l.label}`);
}

/* ---------- Where a new Session starts reading ---------- */
const played = (source: string, cursor: number) => ({ source, cursor }) as unknown as Session;
/** Forms with these response numbers present; logs every number read. */
const formsWith = (present: Iterable<number>, log: number[] = []) => {
  const have = new Set(present);
  return port({ formsResponse: async (_f, n) => { log.push(n); return have.has(n) ? { responder: "a@x.com", q1: "Empathy" } : null; } });
};
{
  const log: number[] = [];
  const f = voteSource(FORMS, formsWith([8, 9, 11], log))!;
  const at = await f.startCursor([played("forms", 7), played("list", 50), played("forms", 2)]);
  ok(at === 11, `after the newest response, past a small gap, from the last forms Session's cursor: ${at}`);
  ok(log[0] === 8 && log.at(-1) === 15, `probes from the last cursor until four numbers in a row are missing: ${log}`);
}
{
  const log: number[] = [];
  const at = await voteSource(FORMS, formsWith([5], log))!.startCursor([played("forms", 1)]);
  ok(at === 5 && log[0] === 4, `never before the test vote: ${at}, first probe ${log[0]}`);
}
{
  const at = await voteSource(FORMS, formsWith([8, 13]))!.startCursor([played("forms", 7)]);
  ok(at === 8, `a hole of four numbers ends the search: ${at}`);
}
{
  const at = await voteSource({ ...FORMS, calibratedRef: 0 }, formsWith([]))!.startCursor([]);
  ok(at === 0, "a new form with nothing in it: from the start");
}
{
  const skips: number[] = [];
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ ID: i + 1 }));
  const x = voteSource(EXCEL, port({ excelRows: async (book, skip) => { skips.push(skip); ok(book.table === "Table1", "the workbook's own table"); return rows(skip < 1000 ? 500 : 203); } }))!;
  const at = await x.startCursor([played("excel", 9_999)]);
  ok(at === 1203 && skips.join() === "0,500,1000", `the workbook: after every row already in it, whatever earlier Sessions read: ${at} (${skips})`);
}
{
  const at = await voteSource(LIST, port())!.startCursor([played("list", 40)]);
  ok(at === 0, "a list: reads by time, so from 0");
}

/* ---------- One read: the list and the workbook ---------- */
const W = { id: "w1", kind: "vote1", move: "main", open: "2026-10-28T10:00:00Z", close: "" };
const session = (o: Partial<Session> = {}): Session => ({ id: "s1", windows: [W], startRef: 10, cursor: 10, ...o }) as unknown as Session;
const nothingKnown = { have: new Set<string>(), absent: new Set<string>() };
{
  let asked = "";
  const items = [
    { ID: 31, Author: { Email: "A@X.com" }, Created: "2026-10-28T10:02:00Z" },
    { Title: "no id" },
    { ID: 33, Author: { Email: "b@x.com" }, Created: "2026-10-28T10:03:00Z" },
  ];
  const l = voteSource(LIST, port({ listItems: async (site, list, since) => { asked = `${site}|${list}|${since}`; return items; } }))!;
  const r = await l.read(session({ windows: [W, { ...W, id: "w0", open: "2026-10-28T09:30:00Z" }] as never, cursor: 12 }), nothingKnown);
  ok(asked === `${LIST.site}|Loadouts|2026-10-28T09:29:00.000Z`, `items since a minute before the first window opened: ${asked}`);
  ok(r.found.map((f) => `${f.source}:${f.ref}:${f.voter}`).join() === "list:31:a@x.com,list:33:b@x.com", `each item a vote, addresses in lower case, items without an id left out: ${JSON.stringify(r.found.map((f) => f.ref))}`);
  ok(r.cursor === 33 && r.gaps.length === 0, `cursor at the newest item: ${r.cursor}`);
  const none = await voteSource(LIST, port({ listItems: async () => [] }))!.read(session({ cursor: 12 }), nothingKnown);
  ok(none.cursor === 12 && none.found.length === 0, "no items yet: the cursor stays");
}
{
  let skipped = -1;
  const rows = [{ ID: 101, Email: "C@x.com", "Completion time": "2026-10-28T10:04:00Z" }, { Email: "nobody" }];
  const x = voteSource(EXCEL, port({ excelRows: async (_b, skip) => { skipped = skip; return rows; } }))!;
  const r = await x.read(session({ startRef: 100, cursor: 100 }), nothingKnown);
  ok(skipped === 100, `every row since the Session started, each read (it also restores memory after a reload): skip ${skipped}`);
  ok(r.found.map((f) => `${f.source}:${f.ref}:${f.voter}:${f.submitted}`).join() === "excel:101:c@x.com:2026-10-28T10:04:00.000Z", `rows become votes, rows without an id left out: ${JSON.stringify(r.found)}`);
  ok(r.cursor === 102 && r.gaps.length === 0, `cursor past every row read: ${r.cursor}`);
}

/* ---------- One read: the form ---------- */
const voterAt = (n: number) => ["a@x.com", "b@x.com", "c@x.com"][n % 3]!;
const record = (n: number) => ({ responder: voterAt(n), submitDate: "2026-10-28T10:05:00Z", q1: "Empathy", q2: "Command", q3: "Focus", qw: "" });
const form = (present: Iterable<number>, log: number[] = []) => {
  const have = new Set(present);
  return voteSource(FORMS, port({ formsResponse: async (_f, n) => { log.push(n); return have.has(n) ? record(n) : null; } }))!;
};
const refs = (r: { found: { ref: string }[] }) => r.found.map((f) => f.ref).join();
const known = (have: string[] = [], absent: string[] = []) => ({ have: new Set(have), absent: new Set(absent) });
{
  let threw: unknown = null;
  try { await voteSource({ ...FORMS, map: null }, port())!.read(session(), nothingKnown); } catch (e) { threw = e; }
  ok(threw instanceof FormsError && threw.message === `Finish setup: send the test vote so ${bySkin({ dungeon: "Mordecai", plain: "Leader's Playbook" })} can read your form.`, "a form not set up yet: the setup message");
}
{
  const r = await form([11, 12, 13]).read(session(), nothingKnown);
  ok(refs(r) === "11,12,13" && r.cursor === 13 && r.gaps.length === 0, `new responses in order: ${refs(r)}, cursor ${r.cursor}`);
  const v = r.found[1]!;
  ok(v.source === "forms" && v.voter === "a@x.com" && v.picks.join() === "Empathy,Command,Focus" && v.submitted === "2026-10-28T10:05:00.000Z", `read through the form's question map: ${JSON.stringify(v)}`);
}
{
  const r = await form([11, 13, 14]).read(session(), nothingKnown);
  ok(refs(r) === "11,13,14" && r.cursor === 14 && r.gaps.join() === "12", `a deleted response becomes a gap: ${r.gaps}`);
}
{
  const r = await form([11, 16]).read(session(), nothingKnown);
  ok(r.cursor === 11 && r.gaps.length === 0, "a hole wider than the look-ahead stops the read");
}
{
  const log: number[] = [];
  const r = await form([11, 14], log).read(session(), known([], ["13"]));
  ok(log.filter((n) => n === 13).length === 1, `a known-missing number is skipped as look-ahead, only re-checked: ${log}`);
  ok(r.cursor === 14 && r.gaps.join() === "12,13" && refs(r) === "11,14", `known gap: ${r.gaps}`);
}
{
  // Race: 12 lands between the first miss and the re-check, so it's found, not a gap.
  let calls = 0;
  const f = voteSource(FORMS, port({ formsResponse: async (_f, n) => (n === 12 ? (++calls > 1 ? record(12) : null) : n === 13 ? record(13) : null) }))!;
  const r = await f.read(session({ startRef: 10, cursor: 11 }), known(["11"]));
  ok(refs(r) === "12,13" && r.gaps.length === 0 && r.cursor === 13, `late arrival re-read, not a gap: ${refs(r)}`);
}
{
  const all = Array.from({ length: 60 }, (_, i) => i + 1);
  const r = await form(all).read(session({ startRef: 0, cursor: 0 }), nothingKnown);
  ok(r.cursor === 25, `one read takes at most a batch of 25: ${r.cursor}`);
  const r2 = await form(all).read(session({ startRef: 0, cursor: r.cursor }), known(refs(r).split(",")));
  ok(r2.cursor === 50, "the next read carries on from there");
}
{
  // Counted up to 14 before a reload; 11 is back in memory, 12 known missing. Read back the rest first.
  const log: number[] = [];
  const r = await form([13], log).read(session({ startRef: 10, cursor: 14 }), known(["11"], ["12"]));
  ok(log.slice(0, 2).join() === "13,14", `re-reads only what's neither in memory nor known missing, before new numbers: ${log}`);
  ok(refs(r) === "13" && r.gaps.join() === "14" && r.cursor === 14, `a read-back miss is a gap: found ${refs(r)}, gaps ${r.gaps}`);
}
{
  const log: number[] = [];
  await form([], log).read(session({ startRef: 10, cursor: 10 }), nothingKnown);
  ok(log[0] === 11, "nothing counted yet: nothing to re-read, straight to new numbers");
}

/* ---------- Deleting a Session's votes ---------- */
{
  const ref = (r: string) => ({ ref: r }) as never;
  const listSession = { source: "list", loadouts: [ref("31"), ref("32")], held: [ref("32"), ref("33")] } as unknown as Session;
  const formsSession = { source: "forms", loadouts: [ref("21")], held: [] } as unknown as Session;
  const calls: string[] = [];
  const l = voteSource(LIST, port({ deleteListItems: async (site, list, ids) => { calls.push(`${site}|${list}|${ids.join(",")}`); return ids.length; } }))!;
  await l.deleteVotes([listSession, formsSession]);
  ok(calls.join() === `${LIST.site}|Loadouts|31,32,33`, `a list deletes its Sessions' votes, counted or held, once each: ${calls}`);
  calls.length = 0;
  await l.deleteVotes([formsSession]);
  ok(calls.length === 0, "no list Session: nothing to delete on the list");
  // The fake fails any call: Forms responses can't be deleted from here, and the workbook is the form's own.
  await voteSource(FORMS, port())!.deleteVotes([formsSession, listSession]);
  await voteSource(EXCEL, port())!.deleteVotes([formsSession]);
  ok(true, "a form or its workbook: nothing deleted from here");
}

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
