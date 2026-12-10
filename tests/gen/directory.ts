// The directory rules the Microsoft 365 route has always had and no suite ever checked (#107, spec #94): the org walk's depth limit of 5
// levels and its note, the 500-person cap, the 200-person limit on one person's reports, and a person the directory doesn't know.
// They are checked at the exported functions of src/lib/directory.ts over the scripted Office 365 Users connector (./lib/connectors),
// asserting today's behaviour as it is. What the connector is asked for, call by call, is the other suite's job (directory-calls).
import { fetchDirectReports, fetchOrgTree, ORG_MAX_DEPTH, ORG_MAX_PEOPLE } from "@/lib/directory";
import { connectors } from "./lib/connectors";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const quiet = () => { const e = console.error, w = console.warn; console.error = () => {}; console.warn = () => {}; return () => { console.error = e; console.warn = w; }; };

// An invented organization: who reports to whom. The connector answers a person's reports from it, as the real one does, at most
// `top` of them (its limit per request), and a person who isn't in it with the directory's 404.
type Org = Record<string, string[]>;
const graph = (id: string) => ({ id, displayName: `Person ${id}`, givenName: `P${id}`, mail: `${id}@contoso.com` });
function script(org: Org) {
  connectors.reset();
  connectors.answer("Office365UsersService", "DirectReports_V2", (id: unknown, _fields: unknown, top: unknown) => {
    const reports = org[id as string];
    if (!reports) return { success: false, error: { status: 404, message: "Resource not found" } };
    return { success: true, data: { value: reports.slice(0, top as number).map(graph) } };
  });
}
const asked = () => connectors.calls().map((c) => c.args[0] as string);
const ids = (n: number, prefix: string) => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);
// A line of people: root, l1 reports to root, l2 to l1, … down `levels` levels.
const line = (levels: number): Org => Object.fromEntries(Array.from({ length: levels + 1 }, (_, i) => [i === 0 ? "root" : `l${i}`, i < levels ? [`l${i + 1}`] : []]));
const walk = async (org: Org, root = "root") => { script(org); const restore = quiet(); try { return await fetchOrgTree(root); } finally { restore(); } };

/* ---------- The limits are the ones the app states ---------- */
ok(ORG_MAX_DEPTH === 5 && ORG_MAX_PEOPLE === 500, `the walk goes 5 levels or 500 people: ${ORG_MAX_DEPTH} and ${ORG_MAX_PEOPLE}`);

/* ---------- The depth limit of 5 levels, and its note ---------- */
{
  for (const levels of [1, 2, 3, 4]) {
    const tree = await walk(line(levels));
    ok(tree.members.length === levels && !tree.truncated, `${levels} level(s) deep: everyone listed, no note (${tree.members.length} people, truncated ${tree.truncated})`);
  }

  // KNOWN BUG: #243: someone at level 5 is enough for the note, though nobody sits below them.
  const five = await walk(line(5));
  ok(five.members.length === 5 && five.members[4]!.depth === 5, "someone at exactly level 5 is listed");
  ok(five.truncated, "KNOWN BUG #243: …and the note shows, though nobody sits below them");
  ok(same(asked(), ["root", "l1", "l2", "l3", "l4"]), `…and the person at level 5 is never asked for their reports: ${JSON.stringify(asked())}`);

  const seven = await walk(line(7));
  ok(seven.members.length === 5 && same(seven.members.map((m) => m.depth), [1, 2, 3, 4, 5]), "people below level 5 are left out");
  ok(seven.truncated, "…and the note shows");
  ok(same(seven.members.map((m) => m.id), ["l1", "l2", "l3", "l4", "l5"]), "a person at each of the five levels, nearest first");
  ok(!asked().includes("l5") && !asked().includes("l6"), "nobody from level 5 down is asked for their reports");

  // Level 5 holds many people, only some with reports: still one note, still no level 6.
  const wide = await walk({ ...line(4), l4: ["a", "b", "c"], a: ["x"], b: [], c: [] });
  ok(wide.members.length === 7 && wide.members.filter((m) => m.depth === 5).length === 3 && wide.truncated, "three people at level 5: all listed, the note shows");
  ok(!asked().includes("a"), "…and none of them is asked for their reports");

  // Every member keeps the person they report to, their level, and the direct report of the root whose organization they are in.
  const org: Org = { root: ["ama", "bo"], ama: ["cy"], bo: [], cy: ["dee"], dee: [] };
  const tree = await walk(org);
  ok(same(tree.members.map((m) => [m.id, m.managerId, m.depth, m.leadId]), [["ama", "root", 1, "ama"], ["bo", "root", 1, "bo"], ["cy", "ama", 2, "ama"], ["dee", "cy", 3, "ama"]]), `breadth first, each with manager, level and lead: ${JSON.stringify(tree.members.map((m) => [m.id, m.managerId, m.depth, m.leadId]))}`);
}

/* ---------- Listed once ---------- */
{
  // Someone listed under two people, or a loop back up the chain, is listed once (under whoever the walk met first), and the walk ends.
  const tree = await walk({ root: ["ama", "bo"], ama: ["cy", "root"], bo: ["cy", "ama"], cy: ["bo"] });
  ok(same(tree.members.map((m) => [m.id, m.managerId]), [["ama", "root"], ["bo", "root"], ["cy", "ama"]]), `listed once, under the first manager met: ${JSON.stringify(tree.members.map((m) => [m.id, m.managerId]))}`);
  ok(!tree.truncated, "a loop is no reason for the note");
}

/* ---------- The 500-person cap ---------- */
{
  // Three leads of 200 are the most one request returns, so the cap is met on the second level: 3 leads + 497 + n.
  const organization = (below: number): Org => {
    const [a, b, c] = [ids(200, "a"), ids(200, "b"), ids(below - 400, "c")];
    return { root: ["lead-a", "lead-b", "lead-c"], "lead-a": a, "lead-b": b, "lead-c": c, ...Object.fromEntries([...a, ...b, ...c].map((id) => [id, []])) };
  };
  const exactly = await walk(organization(497));
  ok(exactly.members.length === 500 && !exactly.truncated, `exactly 500 people: all listed, no note (${exactly.members.length}, truncated ${exactly.truncated})`);
  const over = await walk(organization(498));
  ok(over.members.length === 500 && over.truncated, `501 people: the first 500 listed, the note shows (${over.members.length}, truncated ${over.truncated})`);
  ok(!over.members.some((m) => m.id === "c98"), "…and the 501st is the one left out");
  const far = await walk(organization(597));
  ok(far.members.length === 500 && far.truncated && new Set(far.members.map((m) => m.id)).size === 500, "600 people: still 500, each once, the note shows");

  // The cap counts people across levels, not per level.
  const levels: Org = { root: ids(250, "p"), ...Object.fromEntries(ids(250, "p").map((p) => [p, [`${p}-x`, `${p}-y`]])) };
  const deep = await walk(levels);
  ok(deep.members.length === 500 && deep.truncated, "250 reports each with two reports of their own: 500 listed in all, the note shows");
  ok(deep.members.filter((m) => m.depth === 1).length === 200 && deep.members.filter((m) => m.depth === 2).length === 300, `…the 200 one request returns, then their reports (${deep.members.filter((m) => m.depth === 1).length} and ${deep.members.filter((m) => m.depth === 2).length})`);
}

/* ---------- The 200-person request limit on the Microsoft 365 route ---------- */
{
  script({ boss: ids(250, "r"), ...Object.fromEntries(ids(250, "r").map((r) => [r, []])) });
  const people = await fetchDirectReports("boss");
  const call = connectors.calls()[0]!;
  ok(call.operation === "DirectReports_V2" && call.args[2] === 200, `one person's reports are asked for 200 at a time: ${JSON.stringify(call.args)}`);
  // KNOWN BUG: #88 stays open: the connector has no way to ask for the next page, so a Manager with more than 200 direct reports loses
  // everyone past 200 on this route, and nothing says so. The Microsoft 365 route keeps this cap under spec #94; only On this computer lifts it.
  ok(people.length === 200 && people[199]!.id === "r200", `KNOWN BUG #88: 250 reports list as 200, the first 200 (${people.length})`);
  ok(connectors.calls().length === 1, "KNOWN BUG #88: …and no second request asks for the rest");

  const tree = await walk({ boss: ids(250, "r"), ...Object.fromEntries(ids(250, "r").map((r) => [r, []])) }, "boss");
  ok(tree.members.length === 200 && !tree.truncated, `KNOWN BUG #88: the org walk lists 200 of 250 and shows no note (${tree.members.length}, truncated ${tree.truncated})`);

  script({ boss: ids(200, "r"), ...Object.fromEntries(ids(200, "r").map((r) => [r, []])) });
  ok((await fetchDirectReports("boss")).length === 200, "exactly 200 reports: all listed");
  script({ boss: [] });
  ok((await fetchDirectReports("boss")).length === 0, "no reports: an empty list");
}

/* ---------- A person the directory doesn't know ---------- */
{
  script({});
  const restore = quiet();
  const none = await fetchDirectReports("nobody");
  const tree = await fetchOrgTree("nobody");
  restore();
  ok(Array.isArray(none) && none.length === 0, "an unknown person's reports come back empty, not as a failure");
  ok(tree.members.length === 0 && !tree.truncated, "…and the walk from them lists no one, with no note");

  // A report the directory has lost track of stays listed; they just have no reports.
  const partial = await walk({ root: ["ama", "ghost"], ama: [] });
  ok(same(partial.members.map((m) => m.id), ["ama", "ghost"]) && !partial.truncated, `an unknown report is still listed, with no reports of their own: ${JSON.stringify(partial.members.map((m) => m.id))}`);

  // Any other failure is not "unknown": it fails the lookup, and the walk with it.
  connectors.reset();
  connectors.answer("Office365UsersService", "DirectReports_V2", { success: false, error: { status: 403, message: "Forbidden" } });
  const restore2 = quiet();
  let threw: unknown = null;
  try { await fetchDirectReports("boss"); } catch (e) { threw = e; }
  let walkThrew: unknown = null;
  try { await fetchOrgTree("boss"); } catch (e) { walkThrew = e; }
  restore2();
  ok(same(threw, { status: 403, message: "Forbidden" }), "a refused lookup is thrown, not read as no reports");
  ok(same(walkThrew, { status: 403, message: "Forbidden" }), "…and fails the walk the same way");
}

/* ---------- Waves of 5 across a larger level ---------- */
{
  // Twelve people on a level: lookups run five at a time, and the answers keep the order the level lists them in.
  const org: Org = { root: ids(12, "p"), ...Object.fromEntries(ids(12, "p").map((p) => [p, [`${p}-kid`]])) };
  connectors.reset();
  let inFlight = 0, widest = 0;
  connectors.answer("Office365UsersService", "DirectReports_V2", (id: unknown) => {
    inFlight++; widest = Math.max(widest, inFlight);
    return new Promise((resolve) => setTimeout(() => { inFlight--; resolve({ success: true, data: { value: (org[id as string] ?? []).map(graph) } }); }, 0));
  });
  const tree = await fetchOrgTree("root");
  ok(widest === 5, `never more than 5 lookups at once (${widest})`);
  ok(same(tree.members.filter((m) => m.depth === 1).map((m) => m.id), ids(12, "p")), "every level-1 person is listed, in order");
  ok(same(tree.members.filter((m) => m.depth === 2).map((m) => m.managerId), ids(12, "p")), "…and each one's report, in the order of their managers");
}

console.log(`directory: checks: ${checks}; failures: ${fails}`);
process.exit(fails ? 1 : 0);
