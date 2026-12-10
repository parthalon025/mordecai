// The Directory contract (spec #94): what every Directory Adapter answers, written once as a function of an Adapter factory and the
// capabilities it declares, so each route's suite runs the same cases. tests/gen/directory.ts is the base caller: the in-memory
// Adapter below and the Microsoft 365 route's CMR Adapter over a scripted Office 365 Users record. The org walk's cases (its 5 levels
// and note, the 500-person cap, a person the directory doesn't know; #107 first checked them) drive the directory Module's exported
// walk over the Adapter (setDirectoryAdapter), since the walk lives above the Interface.
import { fetchOrgTree, ORG_MAX_DEPTH, ORG_MAX_PEOPLE, setDirectoryAdapter } from "@/lib/directory";
import type { Directory, DirectoryCapabilities, DirectoryPerson } from "@/lib/wire-shapes";
import { isDeepStrictEqual } from "node:util";

export type Ok = (c: boolean, what: string) => void;

/**
 * An invented organization: each person in the directory, by Entra ID, with the people who report to them in the order the
 * directory lists them. Someone named only as a report is a person the directory doesn't know.
 */
export type Org = Readonly<Record<string, readonly string[]>>;

/**
 * A fresh Adapter over an invented organization. A lookup naming one of the `failing` ids fails as the route says the directory did
 * not answer (under Microsoft 365, a 503), which is never "missing".
 */
export type MakeDirectory = (org: Org, failing?: readonly string[]) => Directory;

/** The person an invented id stands for. Every person is invented. */
const personOf = (id: string): DirectoryPerson => ({ id, displayName: `Person ${id}`, givenName: `P${id}`, mail: `${id}@contoso.com`, jobTitle: "", department: "", office: "" });

const known = (org: Org, id: string) => Object.hasOwn(org, id);
/** Whoever lists the person as a report first, or undefined. */
export const managerIn = (org: Org, id: string): string | undefined => Object.keys(org).find((boss) => org[boss]!.includes(id));
const ids = (n: number, prefix: string) => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);

const same = (a: unknown, b: unknown) => isDeepStrictEqual(a, b);
const settle = async <T>(p: Promise<T>): Promise<{ value?: T; thrown?: unknown; threw: boolean }> => {
  try {
    return { value: await p, threw: false };
  } catch (e) {
    return { thrown: e, threw: true };
  }
};
const quiet = () => {
  const e = console.error, w = console.warn;
  console.error = () => {};
  console.warn = () => {};
  return () => { console.error = e; console.warn = w; };
};
/** A line of people: root, l1 reports to root, l2 to l1, … down `levels` levels. */
const line = (levels: number): Org => Object.fromEntries(Array.from({ length: levels + 1 }, (_, i) => [i === 0 ? "root" : `l${i}`, i < levels ? [`l${i + 1}`] : []]));

/** Runs every Directory contract case against fresh Adapters from `make`, which declare `capabilities`. */
export async function directoryContract(name: string, make: MakeDirectory, capabilities: DirectoryCapabilities, ok: Ok): Promise<void> {
  const say = (what: string) => `${name}: ${what}`;
  const cap = capabilities.reportsCap;

  /** Runs the exported org walk from `root` over a fresh Adapter on `org`, noting whose reports it asked the Interface for. */
  const walk = async (org: Org, root = "root", failing: readonly string[] = []) => {
    const d = make(org, failing);
    const asked: string[] = [];
    const counted: Directory = { ...d, capabilities: d.capabilities, reports: (level) => { asked.push(...level); return d.reports(level); } };
    const previous = setDirectoryAdapter(counted);
    const restore = quiet();
    try {
      return { ...(await fetchOrgTree(root)), asked };
    } finally {
      restore();
      setDirectoryAdapter(previous);
    }
  };

  ok(same(make({}).capabilities, capabilities), say(`declares ${JSON.stringify(capabilities)}`));

  /* ---------- Expected absence is a value; every other failure is thrown ---------- */
  {
    const d = make({ root: ["ama"], ama: [] });
    const nothing = async (what: string, p: Promise<unknown>, want: unknown) => {
      const r = await settle(p);
      ok(!r.threw && same(r.value, want), say(`${what} (${r.threw ? `threw ${JSON.stringify(r.thrown)}` : JSON.stringify(r.value)})`));
    };
    await nothing("an Entra ID the directory doesn't know is nothing", d.person("nobody"), null);
    await nothing("an unknown person's reports are an empty list", d.reports(["nobody"]), [[]]);
    await nothing("no manager is nothing", d.manager("root"), null);
    await nothing("no photo is nothing", d.photo("ama"), null);
  }
  {
    const d = make({ root: ["ama", "bo"], ama: [], bo: [] }, ["ama"]);
    const thrown = async (what: string, p: Promise<unknown>) => {
      const r = await settle(p);
      ok(r.threw, say(`${what} (${r.threw ? "thrown" : `answered ${JSON.stringify(r.value)}`})`));
    };
    await thrown("a person lookup the directory did not answer is thrown, not read as unknown", d.person("ama"));
    await thrown("a manager lookup the directory did not answer is thrown, not read as no manager", d.manager("ama"));
    await thrown("one person's reports the directory did not answer fail the whole level", d.reports(["bo", "ama"]));
    const failed = await settle(walk({ root: ["ama", "bo"], ama: ["cy"], bo: [] }, "root", ["ama"]));
    ok(failed.threw, say("…and fail the org walk, which shows no part of it"));
  }

  /* ---------- People the directory knows ---------- */
  {
    const d = make({ root: ["ama", "bo"], ama: [], bo: [] });
    ok((await d.person("ama"))?.id === "ama", say("one person by Entra ID"));
    ok((await d.manager("bo"))?.id === "root", say("a person's manager"));
    ok((await d.me()).id === "root", say("the signed-in Manager's profile"));
  }

  /* ---------- The walk: 5 levels and its note ---------- */
  ok(ORG_MAX_DEPTH === 5 && ORG_MAX_PEOPLE === 500, say(`the walk goes 5 levels or 500 people: ${ORG_MAX_DEPTH} and ${ORG_MAX_PEOPLE}`));
  for (const levels of [1, 2, 3, 4]) {
    const tree = await walk(line(levels));
    ok(tree.members.length === levels && !tree.truncated, say(`the walk, ${levels} level(s) deep: everyone listed, no note (${tree.members.length} people, truncated ${tree.truncated})`));
  }
  {
    // KNOWN BUG: #243: someone at level 5 is enough for the note, though nobody sits below them.
    const five = await walk(line(5));
    ok(five.members.length === 5 && five.members[4]!.depth === 5, say("the walk: someone at exactly level 5 is listed"));
    ok(five.truncated, say("KNOWN BUG #243: …and the note shows, though nobody sits below them"));
    ok(same(five.asked, ["root", "l1", "l2", "l3", "l4"]), say(`…and the person at level 5 is never asked for their reports: ${JSON.stringify(five.asked)}`));

    const seven = await walk(line(7));
    ok(seven.members.length === 5 && same(seven.members.map((m) => m.depth), [1, 2, 3, 4, 5]), say("the walk: people below level 5 are left out"));
    ok(seven.truncated, say("…and the note shows"));
    ok(same(seven.members.map((m) => m.id), ["l1", "l2", "l3", "l4", "l5"]), say("…a person at each of the five levels, nearest first"));
    ok(!seven.asked.includes("l5") && !seven.asked.includes("l6"), say("…and nobody from level 5 down is asked for their reports"));

    // Level 5 holds many people, only some with reports: still one note, still no level 6.
    const wide = await walk({ ...line(4), l4: ["a", "b", "c"], a: ["x"], b: [], c: [] });
    ok(wide.members.length === 7 && wide.members.filter((m) => m.depth === 5).length === 3 && wide.truncated, say("the walk: three people at level 5 are all listed, and the note shows"));
    ok(!wide.asked.includes("a"), say("…and none of them is asked for their reports"));

    // Every member keeps the person they report to, their level, and the direct report of the root whose organization they are in.
    const tree = await walk({ root: ["ama", "bo"], ama: ["cy"], bo: [], cy: ["dee"], dee: [] });
    const rows = tree.members.map((m) => [m.id, m.managerId, m.depth, m.leadId]);
    ok(same(rows, [["ama", "root", 1, "ama"], ["bo", "root", 1, "bo"], ["cy", "ama", 2, "ama"], ["dee", "cy", 3, "ama"]]), say(`the walk: breadth first, each with manager, level and lead: ${JSON.stringify(rows)}`));
    ok(same(tree.asked, ["root", "ama", "bo", "cy", "dee"]), say(`…one level after another: ${JSON.stringify(tree.asked)}`));
  }

  /* ---------- The walk lists each person once ---------- */
  {
    // Someone listed under two people, or a loop back up the chain, is listed once (under whoever the walk met first), and the walk ends.
    const tree = await walk({ root: ["ama", "bo"], ama: ["cy", "root"], bo: ["cy", "ama"], cy: ["bo"] });
    const rows = tree.members.map((m) => [m.id, m.managerId]);
    ok(same(rows, [["ama", "root"], ["bo", "root"], ["cy", "ama"]]), say(`the walk: listed once, under the first manager met: ${JSON.stringify(rows)}`));
    ok(!tree.truncated, say("…and a loop is no reason for the note"));
  }

  /* ---------- The walk's 500-person cap ---------- */
  {
    // Three leads of at most 200 each (the most one Microsoft 365 request returns), so the cap is met on the second level: 3 leads + 497 + n.
    const organization = (below: number): Org => {
      const [a, b, c] = [ids(200, "a"), ids(200, "b"), ids(below - 400, "c")];
      return { root: ["lead-a", "lead-b", "lead-c"], "lead-a": a, "lead-b": b, "lead-c": c, ...Object.fromEntries([...a, ...b, ...c].map((id) => [id, []])) };
    };
    const exactly = await walk(organization(497));
    ok(exactly.members.length === 500 && !exactly.truncated, say(`the walk: exactly 500 people are all listed, no note (${exactly.members.length}, truncated ${exactly.truncated})`));
    const over = await walk(organization(498));
    ok(over.members.length === 500 && over.truncated, say(`the walk: 501 people list the first 500, and the note shows (${over.members.length}, truncated ${over.truncated})`));
    ok(!over.members.some((m) => m.id === "c98"), say("…and the 501st is the one left out"));
    const far = await walk(organization(597));
    ok(far.members.length === 500 && far.truncated && new Set(far.members.map((m) => m.id)).size === 500, say("the walk: 600 people still list 500, each once, and the note shows"));

    // The cap counts people across levels, not per level: the first level is what one person's reports list.
    const firstLevel = cap === null ? 250 : Math.min(250, cap);
    const deep = await walk({ root: ids(250, "p"), ...Object.fromEntries(ids(250, "p").map((p) => [p, [`${p}-x`, `${p}-y`]])) });
    const at = (depth: number) => deep.members.filter((m) => m.depth === depth).length;
    ok(deep.members.length === 500 && deep.truncated, say("the walk: 250 reports each with two reports of their own list 500 in all, and the note shows"));
    ok(at(1) === firstLevel && at(2) === 500 - firstLevel, say(`…the ${firstLevel} the first level lists, then their reports (${at(1)} and ${at(2)})`));
  }

  /* ---------- A person the directory doesn't know ---------- */
  {
    const tree = await walk({}, "nobody");
    ok(tree.members.length === 0 && !tree.truncated, say("the walk from a person the directory doesn't know lists no one, with no note"));
    // A report the directory has lost track of stays listed; they just have no reports.
    const partial = await walk({ root: ["ama", "ghost"], ama: [] });
    ok(same(partial.members.map((m) => m.id), ["ama", "ghost"]) && !partial.truncated, say(`the walk: an unknown report is still listed, with no reports of their own: ${JSON.stringify(partial.members.map((m) => m.id))}`));
  }

  /* ---------- One person's reports, and the declared cap ---------- */
  {
    const many = { boss: ids(250, "r") };
    const [listed] = await make(many).reports(["boss"]);
    // KNOWN BUG: #88 stays open: the Microsoft 365 connector has no way to ask for the next page, so a Manager with more than 200
    // direct reports loses everyone past 200 on that route, and nothing says so. Spec #94 keeps it there; only On this computer lifts it.
    if (cap !== null) ok(listed!.length === cap && listed![cap - 1]!.id === `r${cap}`, say(`KNOWN BUG #88: 250 reports list as the first ${cap}, the cap it declares (${listed!.length})`));
    else ok(listed!.length === 250 && listed![249]!.id === "r250", say(`250 reports are all listed, with no cap (${listed!.length})`));
    const tree = await walk(many, "boss");
    if (cap !== null) ok(tree.members.length === cap && !tree.truncated, say(`KNOWN BUG #88: the walk lists ${cap} of 250 and shows no note (${tree.members.length}, truncated ${tree.truncated})`));
    else ok(tree.members.length === 250 && !tree.truncated, say(`the walk lists all 250, with no note (${tree.members.length}, truncated ${tree.truncated})`));

    const full = cap ?? 200;
    ok((await make({ boss: ids(full, "r") }).reports(["boss"]))[0]!.length === full, say(`exactly ${full} reports: all listed`));
    ok(same(await make({ boss: [] }).reports(["boss"]), [[]]), say("no reports: an empty list"));
  }
  {
    // A level of twelve, with someone the directory doesn't know among them: one list each, in the order given.
    const level = [...ids(6, "p"), "nobody", ...ids(12, "p").slice(6)];
    const lists = await make({ root: ids(12, "p"), ...Object.fromEntries(ids(12, "p").map((p) => [p, [`${p}-kid`, `${p}-twin`]])) }).reports(level);
    const want = level.map((id) => (id === "nobody" ? [] : [`${id}-kid`, `${id}-twin`]));
    ok(same(lists.map((l) => l.map((p) => p.id)), want), say(`a level's reports: one list per person, in the order given, each in the directory's order (${JSON.stringify(lists.map((l) => l.map((p) => p.id)))})`));
    ok(same(await make({}).reports([]), []), say("an empty level: no lists"));
  }
}

/** What the in-memory Adapter throws for a lookup naming a failing id. */
const NO_ANSWER = { status: 503, message: "The directory did not answer." };

/**
 * The in-memory Directory Adapter (spec #94), for the logic suites: an invented organization answered from memory, with no cap on one
 * person's reports. The signed-in Manager is the first person the organization lists, a person's manager is whoever lists them first,
 * nobody has a photo, and a search matches the start of a display name, given name or address. A lookup naming a `failing` id throws
 * NO_ANSWER.
 */
export function memoryDirectory(org: Org, failing: readonly string[] = []): Directory {
  const answer = (id: string) => {
    if (failing.includes(id)) throw NO_ANSWER;
  };
  return {
    capabilities: { reportsCap: null },
    async me() {
      const id = Object.keys(org)[0];
      if (id === undefined) throw new Error("The invented organization lists nobody.");
      return personOf(id);
    },
    async person(id) {
      answer(id);
      return known(org, id) ? personOf(id) : null;
    },
    async reports(level) {
      level.forEach(answer);
      return level.map((id) => (known(org, id) ? org[id]!.map(personOf) : []));
    },
    async manager(id) {
      answer(id);
      const boss = managerIn(org, id);
      return boss === undefined ? null : personOf(boss);
    },
    async search(term, limit) {
      const t = term.toLowerCase();
      return Object.keys(org).map(personOf).filter((p) => [p.displayName, p.givenName, p.mail].some((v) => v.toLowerCase().startsWith(t))).slice(0, limit);
    },
    async photo() {
      return null;
    },
  };
}
