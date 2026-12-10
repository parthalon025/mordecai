// What the directory lookups mean for the Party, without the hooks: whose Party the directory shows, which
// lookups run, the sign-off, the manager's own Profile, the vote group's sign-in addresses, and a profile photo in every
// shape the data SDK returns it.
import { directoryTeam, teamLookups, signOff, myProfile, foundIds, votingGroup, type Lookup } from "@/lib/directory-team";
import { photoDataUrl, type DirectoryPerson, type OrgTree, type Resolution } from "@/lib/directory";
import type { Person } from "@/lib/roster";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

const person = (id: string, displayName: string, o: Partial<DirectoryPerson> = {}): DirectoryPerson =>
  ({ id, displayName, givenName: displayName.split(" ")[0]!, mail: `${id}@contoso.com`, jobTitle: "", department: "", office: "", ...o });
const done = <T>(data: T): Lookup<T> => ({ data, isPending: false, isSuccess: true, error: null });
const waiting = <T>(): Lookup<T> => ({ data: undefined, isPending: true, isSuccess: false, error: null });
const failed = <T>(message: string): Lookup<T> => ({ data: undefined, isPending: false, isSuccess: false, error: new Error(message) });
const crawler = (name: string) => ({ name, themes: [], dominant: [] }) as unknown as Person;

const me = person("me", "Ngozi Adeyemi");
const ama = person("ama", "Ama Mensah");
const bo = person("bo", "Bo Li");
const boss = person("boss", "Renée Dubois");
const org: OrgTree = { members: [{ ...ama, managerId: "me", depth: 1, leadId: "ama" }, { ...bo, managerId: "ama", depth: 2, leadId: "ama" }], truncated: true };

/* ---------- Which lookups run ---------- */
{
  ok(JSON.stringify(teamLookups({ me: waiting(), reports: waiting(), wantOrg: true })) === JSON.stringify({ org: false, manager: false }), "nobody signed in yet: no lookups");
  ok(JSON.stringify(teamLookups({ me: done(me), reports: waiting(), wantOrg: true })) === JSON.stringify({ org: false, manager: false }), "reports still loading: nothing else yet");
  const managing = teamLookups({ me: done(me), reports: done([ama]), wantOrg: false });
  ok(!managing.org && !managing.manager, "manages people: only their reports");
  const wide = teamLookups({ me: done(me), reports: done([ama]), wantOrg: true });
  ok(wide.org && !wide.manager, "Whole organization on: walk the org tree");
  const solo = teamLookups({ me: done(me), reports: done([]), wantOrg: true });
  ok(!solo.org && solo.manager, "no reports: ask for their manager, never the org tree");
  ok(!teamLookups({ me: done(me), reports: failed("x"), wantOrg: true }).manager, "reports failed: no manager lookup");
}

/* ---------- Whose Party ---------- */
{
  const base = { me: done(me), reports: done([ama, bo]), org: waiting<OrgTree>(), manager: waiting<DirectoryPerson | null>(), peers: waiting<DirectoryPerson[]>(), wantOrg: false };
  const t = directoryTeam(base);
  ok(t.team?.source === "reports" && t.team.ownerName === "Ngozi Adeyemi" && t.team.members.length === 2 && !t.isPending, `direct reports: ${JSON.stringify(t)}`);

  const wideWait = directoryTeam({ ...base, wantOrg: true });
  ok(wideWait.team === null && wideWait.isPending, "Whole organization: waits for the org tree");
  const wide = directoryTeam({ ...base, wantOrg: true, org: done(org) });
  ok(wide.team?.source === "org" && wide.team.org?.length === 2 && wide.team.leads?.length === 2 && wide.team.truncated === true, `org view names each lead and keeps the limit flag: ${JSON.stringify(wide.team)}`);

  const peers = directoryTeam({ ...base, reports: done([]), manager: done(boss), peers: done([me, ama]) });
  ok(peers.team?.source === "manager" && peers.team.ownerName === "Renée Dubois" && peers.team.members.length === 2, "no reports: the manager's Party, peers and themselves");
  const peersWait = directoryTeam({ ...base, reports: done([]), manager: done(boss) });
  ok(peersWait.team === null && peersWait.isPending, "manager found: waits for their reports");

  const none = directoryTeam({ ...base, reports: done([]), manager: done(null) });
  ok(none.noTeam && !none.isPending && none.team === null, "no reports and no manager: no Party, not loading");
  const wideNoReports = directoryTeam({ ...base, wantOrg: true, reports: done([]), manager: done(boss), peers: done([me]) });
  ok(wideNoReports.team?.source === "manager", "Whole organization with no reports falls back to the manager's Party");

  const err = directoryTeam({ ...base, reports: failed("throttled") });
  ok(err.error?.message === "throttled" && !err.isPending, "a failed lookup stops the wait and shows its error");
  const orgErrIgnored = directoryTeam({ ...base, org: failed("org down") });
  ok(orgErrIgnored.error === null, "an org-tree error only counts while the org view is on");
  ok(directoryTeam({ ...base, me: waiting() }).team === null && directoryTeam({ ...base, me: waiting() }).isPending, "not signed in yet: loading");
}

/* ---------- Sign-off ---------- */
ok(signOff(me) === "Thanks,\nNgozi", "sign-off uses the given name");
ok(signOff(person("x", "Søren Kierkegaard", { givenName: "" })) === "Thanks,\nSøren", "no given name: first word of the display name");
ok(signOff(undefined) === "Thanks,", "not signed in: plain sign-off");

/* ---------- The manager's own Profile ---------- */
{
  const people = [crawler("Ama Mensah"), crawler("  ngozi adeyemi ")];
  const resolved = new Map<string, Resolution | undefined>([["Ama Mensah", { status: "found", person: ama }]]);
  ok(myProfile(people, me, resolved)?.name === "  ngozi adeyemi ", "unresolved: matched by display name, ignoring case and spaces");
  const byId = new Map<string, Resolution | undefined>([["Ama Mensah", { status: "found", person: { ...ama, id: "me" } }]]);
  ok(myProfile(people, me, byId)?.name === "Ama Mensah", "resolved: matched by directory id, not name");
  const otherId = new Map<string, Resolution | undefined>([["  ngozi adeyemi ", { status: "found", person: bo }]]);
  ok(myProfile([crawler("  ngozi adeyemi ")], me, otherId) === undefined, "same name but another directory person: not the manager");
  ok(myProfile(people, undefined, resolved) === undefined, "not signed in: no Profile");
  ok(myProfile([], me, new Map()) === undefined, "empty Party: no Profile");
}

/* ---------- Directory ids for Guilds ---------- */
{
  const resolved = new Map<string, Resolution | undefined>([
    ["Ama Mensah", { status: "found", person: ama }],
    ["Bo Li", { status: "ambiguous", candidates: 2 }],
    ["李雷", undefined],
  ]);
  ok(JSON.stringify(foundIds(["Ama Mensah", "Bo Li", "李雷"], resolved)) === JSON.stringify([["Ama Mensah", "ama"]]), "only people found exactly get an id");
}

/* ---------- Vote group ---------- */
{
  const all = [crawler("Ama Mensah"), crawler("Bo Li"), crawler("李雷")];
  const resolved = new Map<string, Resolution | undefined>([
    ["Ama Mensah", { status: "found", person: { ...ama, mail: "Ama.Mensah@Contoso.com" } }],
    ["Bo Li", { status: "not-found" }],
    ["李雷", { status: "found", person: person("li", "李雷") }],
  ]);
  const g = votingGroup({ all, resolved, names: ["Ama Mensah", "Bo Li"], guild: { key: "tag:1", name: "Night Shift" }, me: { ...me, mail: "Ngozi@Contoso.com" }, rosterLoaded: true });
  ok(g.key === "tag:1" && g.name === "Night Shift", "a Guild's key and name");
  ok(g.people.map((p) => p.name).join() === "Ama Mensah,Bo Li", "people are the named members");
  ok(g.members.join() === "ama.mensah@contoso.com", "members: lowercased sign-in addresses, nobody without one");
  ok(g.nameOf("AMA.MENSAH@contoso.com") === "Ama Mensah" && g.nameOf("li@contoso.com") === "李雷", "any Crawler's address maps back to their name, in any case");
  ok(g.nameOf("stranger@contoso.com") === undefined && g.mailOf("Bo Li") === "", "unknown address or no address");
  ok(g.profileOf("ama.mensah@contoso.com")?.name === "Ama Mensah", "address to Profile");
  ok(g.manager === "ngozi@contoso.com", "manager's address lowercased");
  ok(g.ready, "every Crawler looked up (found or not): ready");

  const party = votingGroup({ all, resolved, names: all.map((p) => p.name), me, rosterLoaded: true });
  ok(party.key === "" && party.name === "Party" && party.people.length === 3, "no Guild: the whole Party");
  const waitingDir = votingGroup({ all, resolved: new Map([...resolved].slice(0, 2)), names: [], me, rosterLoaded: true });
  ok(!waitingDir.ready, "a Crawler not looked up yet: not ready");
  ok(!votingGroup({ all, resolved, names: [], me: undefined, rosterLoaded: true }).ready, "not signed in: not ready");
  ok(!votingGroup({ all: [], resolved: new Map(), names: [], me, rosterLoaded: false }).ready, "roster still loading: not ready");
  ok(votingGroup({ all: [], resolved: new Map(), names: [], me, rosterLoaded: true }).ready, "empty Party: ready at once");
}

/* ---------- A profile photo in every shape the data SDK returns it ---------- */
{
  // A 1x1 PNG: its base64 starts "iVBOR". @microsoft/cmr-apps 1.1.0 returns an image response as bytes (a Uint8Array),
  // the SDK before it as base64 text.
  const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
  const b64 = btoa(String.fromCharCode(...png));
  const url = `data:image/png;base64,${b64}`;
  ok(photoDataUrl(png) === url, `bytes (Uint8Array) become a PNG data: URL (got ${photoDataUrl(png)?.slice(0, 40)})`);
  const padded = new Uint8Array(png.length + 7);
  padded.set(png, 5);
  ok(photoDataUrl(padded.subarray(5, 5 + png.length)) === url, "a view into a larger buffer reads only its own bytes");
  ok(photoDataUrl(png.buffer.slice(0)) === url, "an ArrayBuffer reads the same");
  ok(photoDataUrl(b64) === url && photoDataUrl(`data:image/png;base64,${b64}`) === url, "base64 text, bare or as a data: URL, reads the same");
  const asText = new TextEncoder().encode(b64);
  ok(photoDataUrl(asText) === url && photoDataUrl(new TextEncoder().encode(`data:image/png;base64,${b64}\n`)) === url, "base64 text handed back as its bytes (no bodyEncoding from the host) reads as that text");
  ok(photoDataUrl(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))?.startsWith("data:image/jpeg;base64,") === true, "JPEG bytes are a JPEG");
  ok(photoDataUrl(new Uint8Array(0)) === null && photoDataUrl("") === null, "no bytes: no photo");
  ok(photoDataUrl("<html>not a photo</html>") === null && photoDataUrl(null) === null && photoDataUrl(42) === null, "text that isn't base64, or no data: no photo");
}

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
