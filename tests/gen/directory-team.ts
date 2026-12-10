// What the directory lookups mean for the Party, without the hooks: whose Party the directory shows, which
// lookups run, the sign-off, the manager's own Profile, the vote group's sign-in addresses, whose photo an avatar shows, and a
// profile photo in every shape the data SDK returns it.
import { directoryTeam, teamLookups, signOff, myProfile, foundIds, votingGroup, crawlerLookup, crawlerResolution, matchesOnRead, avatarPhoto, type Lookup } from "@/lib/directory-team";
import { photoDataUrl, type DirectoryPerson, type OrgTree, type Resolution } from "@/lib/directory";
import { readIdentity, type Person } from "@/lib/roster";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

const person = (id: string, displayName: string, o: Partial<DirectoryPerson> = {}): DirectoryPerson =>
  ({ id, displayName, givenName: displayName.split(" ")[0]!, mail: `${id}@contoso.com`, jobTitle: "", department: "", office: "", ...o });
const done = <T>(data: T): Lookup<T> => ({ data, isPending: false, isSuccess: true, error: null });
const waiting = <T>(): Lookup<T> => ({ data: undefined, isPending: true, isSuccess: false, error: null });
const failed = <T>(message: string): Lookup<T> => ({ data: undefined, isPending: false, isSuccess: false, error: new Error(message) });
const crawler = (name: string) => ({ name, themes: [], dominant: [] }) as unknown as Person;
const linked = (name: string, id: string, mail = `${id}@contoso.com`) => ({ ...crawler(name), identity: { kind: "entra" as const, id, mail } }) as Person;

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

/* ---------- The manager's own Profile by stored Entra ID ---------- */
{
  // A colleague with the manager's name, linked to their own Entra ID, is never taken for the manager.
  const colleague = linked("Ngozi Adeyemi", "ngozi2");
  ok(myProfile([colleague, crawler("Ama Mensah")], me, new Map()) === undefined, "a same-name colleague linked to another Entra ID: not the manager");
  const mine = linked("Ngozi A.", "me");
  ok(myProfile([colleague, mine], me, new Map())?.name === "Ngozi A.", "the Crawler holding the manager's Entra ID, whatever the roster spelling");
  ok(myProfile([crawler("Ngozi Adeyemi"), mine], me, new Map())?.name === "Ngozi A.", "stored Entra ID first, before a name match");
  ok(myProfile([crawler(" NGOZI adeyemi")], me, new Map())?.name === " NGOZI adeyemi", "not linked: matched by name as before");
}

/* ---------- Crawler resolution: by stored identity, else by name ---------- */
{
  const amaLinked = linked("Ama Mensah", "ama", "ama.mensah@contoso.com");
  ok(JSON.stringify(crawlerLookup(amaLinked)) === JSON.stringify({ kind: "id", id: "ama" }), "a linked Crawler is looked up by Entra ID, never by name");
  ok(JSON.stringify(crawlerLookup(crawler("Bo Li"))) === JSON.stringify({ kind: "name", name: "Bo Li" }), "an unlinked Crawler is looked up by name");
  const elsewhere = { ...crawler("Dee Roe"), identity: { kind: "elsewhere" as const, source: "hr-system" } };
  ok(crawlerLookup(elsewhere) === null, "a Crawler linked elsewhere is never looked up in Entra ID");
  ok(crawlerResolution(elsewhere, undefined, { status: "found", person: bo })?.status === "not-found", "linked elsewhere: never resolved to an Entra ID person");

  const renamed = { ...ama, displayName: "Ama Mensah-Owusu", jobTitle: "Designer" };
  const r = crawlerResolution(amaLinked, renamed, { status: "found", person: bo });
  ok(r?.status === "found" && r.person.id === "ama" && r.person.jobTitle === "Designer", "by-ID answer: that person, even after a rename in Entra ID; a name answer never counts");
  for (const [byId, what] of [[null, "the directory doesn't know the ID"], [undefined, "the by-ID lookup failed or hasn't answered"]] as const) {
    const s = crawlerResolution(amaLinked, byId, { status: "found", person: bo });
    ok(
      s?.status === "found" && s.person.id === "ama" && s.person.mail === "ama.mensah@contoso.com" && s.person.displayName === "Ama Mensah" && s.person.jobTitle === "",
      `${what}: the stored ID and address, with empty title fields (${JSON.stringify(s)})`,
    );
  }
  ok(crawlerResolution(crawler("Bo Li"), undefined, { status: "ambiguous", candidates: 3 })?.status === "ambiguous", "unlinked: the name lookup's answer");
  ok(crawlerResolution(crawler("Bo Li"), undefined, undefined) === undefined, "unlinked and not looked up yet: no answer");
}

/* ---------- An avatar's photo (#89) ---------- */
{
  const found = (p: DirectoryPerson): Resolution => ({ status: "found", person: p });
  const photo = (name: string, roster: Person[] | undefined, byName: Resolution | undefined, entraId?: string) => {
    const r = avatarPhoto({ entraId, roster, name, byName });
    return `${r.needsNameLookup ? "lookup" : "no-lookup"}:${r.photoOf ?? "none"}`;
  };
  const other = { ...person("bo2", "Bo Li"), mail: "other@contoso.com" };
  const answers: [Resolution | undefined, string][] = [
    [{ status: "ambiguous", candidates: 2 }, "several people"],
    [found(person("near", "Bo Lin")), "a near-miss"],
    [found(other), "another person with the same name"],
    [undefined, "a failure"],
  ];

  // An Entra ID given: that person's photo, never a name lookup.
  for (const [r, what] of answers) {
    ok(photo("Bo Li", [crawler("Bo Li")], r, "bo") === "no-lookup:bo", `an Entra ID given, name lookup says ${what}: that ID's photo, no lookup`);
  }
  ok(photo("Bo Li", undefined, undefined, "bo") === "no-lookup:bo", "an Entra ID given before the roster is read: still that ID's photo");
  ok(photo("Bo Li", [linked("Bo Li", "bo-linked")], undefined, "bo") === "no-lookup:bo", "an Entra ID given wins over the roster's");

  // A linked Crawler found by name: their stored Entra ID, never a name lookup.
  for (const [r, what] of answers) {
    ok(photo("Bo Li", [linked("Bo Li", "bo-linked")], r) === "no-lookup:bo-linked", `a linked Crawler, name lookup says ${what}: their stored ID's photo, no lookup`);
  }
  ok(photo(" bo  LI", [crawler("Ama Mensah"), linked("Bo Li", "bo-linked")], undefined) === "no-lookup:bo-linked", "the Crawler is found by the names module's rule (case and spacing)");
  ok(photo("Zoe Nguyen", [linked("Zoë Nguyen", "zoe")], undefined) === "lookup:none", "accents are kept: Zoe is not the linked Zoë, so the name fallback applies");

  // A Crawler linked to another source: initials, never searched.
  const elsewhere = { ...crawler("Dee Roe"), identity: { kind: "elsewhere" as const, source: "hr-system" } } as Person;
  ok(photo("Dee Roe", [elsewhere], found(person("dee", "Dee Roe"))) === "no-lookup:none", "linked elsewhere: no photo, no lookup, whatever a lookup would say");

  // An entra-id identity missing its ID or address reads as no identity, so the name fallback applies.
  const half = (raw: { source: string; id?: string; mail?: string }) => photo("Bo Li", [{ ...crawler("Bo Li"), identity: readIdentity(raw) } as Person], undefined);
  ok(half({ source: "entra-id", id: "x" }) === "lookup:none", "an entra-id identity missing its address counts as not linked: name lookup needed");
  ok(half({ source: "entra-id", mail: "x@contoso.com" }) === "lookup:none", "an entra-id identity missing its ID counts as not linked: name lookup needed");

  // No Entra ID known: a name lookup, and a photo only for exactly one person with exactly that name.
  ok(photo("Ama Mensah", [crawler("Ama Mensah")], undefined) === "lookup:none", "an unlinked Crawler: a name lookup is needed");
  ok(photo("Ama Mensah", [], undefined) === "lookup:none", "a name that is no Crawler's: a name lookup is needed");
  ok(photo("Ama Mensah", [crawler("Ama Mensah")], found(ama)) === "lookup:ama", "exactly one person with exactly that name: their photo");
  ok(photo("ama  MENSAH ", [], found(ama)) === "lookup:ama", "case and spacing differences still match");
  ok(photo("Zoe Nguyen", [], found(person("zoe", "Zoë Nguyen"))) === "lookup:none", "an accent difference does not match");
  ok(photo("Ama M", [], found(ama)) === "lookup:none", "a single result with a different name: initials");
  ok(photo("Bo Li", [], { status: "ambiguous", candidates: 2 }) === "lookup:none", "several people: initials");
  ok(photo("Bo Li", [], { status: "not-found" }) === "lookup:none", "no one: initials");
  ok(photo("Bo Li", [], undefined) === "lookup:none", "a failed or pending lookup: initials");

  // A roster not read yet: no photo and no lookup, even for a Crawler's name.
  ok(photo("Bo Li", undefined, found(person("bo", "Bo Li"))) === "no-lookup:none", "roster not read: no photo, no lookup, whatever the lookup says");
}

/* ---------- Matches on read ---------- */
{
  const found = (p: DirectoryPerson): Resolution => ({ status: "found", person: p });
  const links = (people: Person[], resolved: [string, Resolution | undefined][]) =>
    matchesOnRead(people, new Map(resolved)).map((l) => `${l.name}>${l.identity.source}:${l.identity.id}:${l.identity.mail}`).join("|");
  ok(links([crawler("Ama Mensah")], [["Ama Mensah", found(ama)]]) === "Ama Mensah>entra-id:ama:ama@contoso.com", "exactly one person with that exact name: linked, roster spelling kept");
  ok(links([crawler("ama  MENSAH ")], [["ama  MENSAH ", found(ama)]]) === "ama  MENSAH >entra-id:ama:ama@contoso.com", "a name differing only in case or spacing still matches");
  ok(links([crawler("Zoe Nguyen")], [["Zoe Nguyen", found(person("zoe", "Zoë Nguyễn"))]]) === "", "accents are kept: Zoe is not Zoë");
  ok(links([crawler("Ama M")], [["Ama M", found(ama)]]) === "", "one fuzzy hit (the lookup's single near-miss) is refused");
  ok(links([crawler("Bo Li")], [["Bo Li", { status: "ambiguous", candidates: 2 }]]) === "", "several people with the name: nothing");
  ok(links([crawler("Bo Li")], [["Bo Li", { status: "not-found" }]]) === "", "no one: nothing");
  ok(links([crawler("Bo Li")], [["Bo Li", undefined]]) === "", "not looked up yet: nothing");
  ok(links([crawler("Ama Mensah"), crawler("AMA MENSAH")], [["Ama Mensah", found(ama)], ["AMA MENSAH", found(ama)]]) === "", "one person matching two Crawlers: neither is linked");
  ok(links([linked("Someone Else", "ama"), crawler("Ama Mensah")], [["Ama Mensah", found(ama)]]) === "", "an Entra ID another Crawler already holds: not linked");
  ok(links([linked("Ama Mensah", "ama")], [["Ama Mensah", found(ama)]]) === "", "an already linked Crawler is never matched again");
  ok(links([{ ...crawler("Ama Mensah"), identity: { kind: "elsewhere", source: "hr-system" } }], [["Ama Mensah", found(ama)]]) === "", "linked elsewhere: never matched");
  ok(links([], []) === "", "no Crawlers: nothing");
  ok(
    links([crawler("Ama Mensah"), crawler("Bo Li"), crawler("Cy")], [["Ama Mensah", found(ama)], ["Bo Li", found(bo)], ["Cy", { status: "not-found" }]]) === "Ama Mensah>entra-id:ama:ama@contoso.com|Bo Li>entra-id:bo:bo@contoso.com",
    "each Crawler with one exact match is linked, the rest are left",
  );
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

/* ---------- Vote group: stored sign-in addresses first ---------- */
{
  // A linked Crawler with a common name: their stored address ties their votes to them, whatever a name lookup says or before it answers.
  const all = [linked("Bo Li", "bo", "Bo.Li@Contoso.com"), crawler("Ama Mensah")];
  const resolved = new Map<string, Resolution | undefined>([["Ama Mensah", { status: "found", person: ama }]]);
  const g = votingGroup({ all, resolved, names: ["Bo Li", "Ama Mensah"], me, rosterLoaded: true });
  ok(g.mailOf("Bo Li") === "bo.li@contoso.com" && g.nameOf("BO.LI@contoso.com") === "Bo Li", "a linked Crawler's votes map by their stored address, lowercased");
  ok(g.members.join() === "bo.li@contoso.com,ama@contoso.com", `members carry stored and looked-up addresses (${g.members.join()})`);
  ok(g.ready, "a linked Crawler needs no lookup to be ready");
  const wrong = new Map<string, Resolution | undefined>([...resolved, ["Bo Li", { status: "found", person: person("bo2", "Bo Li", { mail: "other.bo@contoso.com" }) }]]);
  ok(votingGroup({ all, resolved: wrong, names: [], me, rosterLoaded: true }).mailOf("Bo Li") === "bo.li@contoso.com", "the stored address wins over a lookup");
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
