// Runs on the local route.
// The Office 365 Users calls end to end (docs/specs/local-route.md, sections 6 and 16): the app's own directory
// functions -> the generated client -> the stand-in and the page transport -> a program in this process -> the real
// Graph Adapter -> the fake Graph. Exact requests, basic and extended fields, paging past 200, people only, 403
// manager as none, the search filter, photos, a second account (the first account's window fenced off, a window
// opened again reading the new Manager), and $batch coalescing.
import path from "node:path";
import { fetchDirectReports, fetchManager, fetchMe, fetchOrgTree, fetchPhoto, searchPeople } from "@/lib/directory";
import { Office365UsersService } from "../../generated/services/Office365UsersService";
import { AVERY, createFakeGraph, ELENA, manyPeople, MARCUS, PRIYA, SEED_PEOPLE, type FakeGraph, type FakePerson } from "../local/fake-graph.ts";
import { createFakeTokens, type FakeTokens } from "../local/fake-tokens.ts";
import { asPage, openWindow } from "../local/session.ts";
import { sampleDist, startTestServer, type TestServer } from "../local/start-test-server.ts";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const REPO = path.resolve(process.cwd(), "../..");
process.env.MORDECAI_LOCAL_TEST = "1";
const dist = sampleDist();
const quiet = () => { const e = console.error, w = console.warn; console.error = () => {}; console.warn = () => {}; return () => { console.error = e; console.warn = w; }; };

/** A program over a fake Graph holding `people`, with this process acting as its window. */
async function open(people: FakePerson[], opts: { fullProfiles?: boolean; pageSize?: number; tokens?: FakeTokens } = {}): Promise<TestServer & { graph: FakeGraph }> {
  const server = await startTestServer({ repo: REPO, distDir: dist, graph: createFakeGraph({ people, pageSize: opts.pageSize }), fullProfiles: opts.fullProfiles, tokens: opts.tokens });
  asPage(server.program.port, await openWindow(server.program.port, server.program.issueLaunchCode()));
  return server;
}
const lines = (g: FakeGraph) => g.log.map((e) => `${e.method} ${e.path}${e.query ? `?${e.query}` : ""}`);
const selectOf = (line: string) => /\$select=([^&]*)/.exec(line)?.[1] ?? "";

/* ---------- The Manager, her reports, her manager ---------- */
{
  const photo = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUg==", "base64"));
  const contact: FakePerson = { id: "00000000-0000-4000-8000-000000000090", displayName: "Shared Mailbox", orgContact: true, managerId: ELENA.id };
  const nameless: FakePerson = { id: "00000000-0000-4000-8000-000000000091", displayName: "", managerId: ELENA.id };
  const quoted: FakePerson = { id: "00000000-0000-4000-8000-000000000092", displayName: "Dana O'Brien", givenName: "Dana", surname: "O'Brien", mail: "dana.obrien@contoso.example", managerId: PRIYA.id };
  const server = await open([...SEED_PEOPLE.map((p) => (p.id === PRIYA.id ? { ...p, photo } : p)), contact, nameless, quoted]);
  const g = server.graph;

  const me = await fetchMe();
  ok(me.id === ELENA.id && me.displayName === "Elena Ruiz" && me.jobTitle === "Solutions Architect", "fetchMe returns the seeded Manager with her own job title");
  ok(lines(g)[0] === "GET /v1.0/me?$select=id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", `MyProfile_V2 asks for the eight profile fields (${lines(g)[0]})`);

  g.log.length = 0;
  const reports = await fetchDirectReports(ELENA.id);
  ok(reports.map((p) => p.displayName).sort().join() === "Avery Brooks,Marcus Lee,Priya Shah", `the three seeded reports, no contact and no nameless entry (${reports.map((p) => p.displayName)})`);
  const reportLine = lines(g).find((l) => l.includes("directReports")) ?? "";
  ok(reportLine.startsWith("GET /v1.0/me/directReports?"), `the Manager's own reports come from /me/directReports (${reportLine})`);
  ok(selectOf(reportLine).split(",").sort().join() === "displayName,givenName,id,mail,userPrincipalName", `other people: basic fields only (${selectOf(reportLine)})`);
  ok(!reportLine.includes("$top"), "the app's $top is not passed on");

  g.log.length = 0;
  ok((await fetchManager(AVERY.id))?.id === ELENA.id, "a report's manager");
  ok(lines(g).some((l) => l.startsWith(`GET /v1.0/users/${AVERY.id}/manager?`)), "another person's manager from /users/{id}/manager");
  ok((await fetchManager(ELENA.id)) === null, "no manager (404): null");
  ok(lines(g).some((l) => l.startsWith("GET /v1.0/me/manager?")), "the Manager's own manager from /me/manager");
  g.failures.push({ match: /\/manager\?/, status: 403 });
  ok((await fetchManager(PRIYA.id)) === null, "a manager the account may not read (403) answers as none");
  const raw403 = await Office365UsersService.Manager_V2(PRIYA.id, "id");
  ok(raw403.error?.status === 404, `403 on manager becomes 404 (${raw403.error?.status})`);
  g.failures.length = 0;

  g.log.length = 0;
  const bySurname = await searchPeople("Shah");
  ok(bySurname.map((p) => p.displayName).join() === "Priya Shah", "a surname search finds the seeded person");
  const byMail = await searchPeople("priya.sh");
  ok(byMail.map((p) => p.displayName).join() === "Priya Shah", "an email-prefix search finds the seeded person");
  const searchLine = lines(g)[0] ?? "";
  for (const f of ["displayName", "givenName", "surname", "mail", "mailNickname", "userPrincipalName"]) ok(searchLine.includes(`startswith(${f},'Shah')`), `the search filter covers ${f}`);
  ok(/\$top=5(&|$)/.test(searchLine) && !selectOf(searchLine).includes("jobTitle"), "the app's top is sent; basic fields only");
  const obrien = await searchPeople("O'Brien");
  ok(obrien.map((p) => p.displayName).join() === "Dana O'Brien" && lines(g).some((l) => l.includes("startswith(surname,'O''Brien')")), "a quote in the term is doubled");
  const shape = await Office365UsersService.SearchUserV2("Marcus", 5, true);
  const first = (shape.data as unknown as { value: Record<string, unknown>[] }).value[0] ?? {};
  ok(first.Id === MARCUS.id && first.DisplayName === "Marcus Lee" && !("JobTitle" in first), "search answers the connector's PascalCase list");
  const before = g.log.length;
  const blank = await Office365UsersService.SearchUserV2("", 5, true);
  ok(blank.success && (blank.data as unknown as { value: unknown[] }).value.length === 0 && g.log.length === before, "an empty required term: no people and no request");
  const long = await Office365UsersService.SearchUserV2("x".repeat(101), 5, true);
  ok(long.error?.status === 400 && long.error.code === "badParameter", "a term over 100 characters: 400");

  ok((await fetchPhoto(PRIYA.id))?.startsWith("data:image/png;base64,iVBOR") === true, "a photo arrives as a data URL");
  ok(lines(g).some((l) => l === `GET /v1.0/users/${PRIYA.id}/photo/$value`), "the photo is read from /users/{id}/photo/$value");
  ok((await fetchPhoto(MARCUS.id)) === null, "no photo (404): initials");
  const badId = await Office365UsersService.UserPhoto_V2("../me");
  ok(badId.error?.status === 400, "a photo id that is neither a GUID nor a UPN: 400");

  const tree = await fetchOrgTree(ELENA.id);
  ok(tree.members.length === 4 && tree.members.some((m) => m.displayName === "Dana O'Brien" && m.depth === 2 && m.leadId === PRIYA.id), `fetchOrgTree walks the seeded org (${tree.members.map((m) => m.displayName)})`);

  // $batch: five reports lookups at once leave as one request.
  g.log.length = 0;
  const five = [AVERY, PRIYA, MARCUS, quoted, ELENA].map((p) => fetchDirectReports(p.id));
  const answered = await Promise.all(five);
  const batches = lines(g).filter((l) => l === "POST /v1.0/$batch");
  ok(batches.length === 1, `5 concurrent DirectReports_V2 calls: one POST /v1.0/$batch (${lines(g).join(" | ")})`);
  ok(!lines(g).some((l) => l.includes("directReports")), "no report lookup went alone");
  ok(answered[1]!.map((p) => p.displayName).join() === "Dana O'Brien" && answered[4]!.length === 3, "each caller gets its own answer from the batch");

  // A second account: sign out, then Avery signs in. Elena's window is fenced off before any request; a window opened
  // again from the icon reads Avery's own reports from /me/directReports.
  await server.tokens.signOut();
  server.tokens.signInAs("avery");
  g.log.length = 0;
  const restore = quiet();
  let fenced: unknown = null;
  try { await fetchDirectReports(ELENA.id); } catch (e) { fenced = e; }
  restore();
  ok((fenced as { code?: string } | null)?.code === "accountChanged" && g.log.length === 0, `Elena's window gets the account fence and sends nothing to Graph (${(fenced as { code?: string } | null)?.code}, ${g.log.length} requests)`);
  asPage(server.program.port, await openWindow(server.program.port, server.program.issueLaunchCode()));
  const hers = await fetchDirectReports(AVERY.id);
  ok(hers.length === 0, "Avery has no reports");
  ok(lines(g)[0] === "GET /v1.0/me?$select=id" && lines(g).some((l) => l.startsWith("GET /v1.0/me/directReports?")), `after the account changes, the new Manager's id is read again and her reports come from /me (${lines(g).join(" | ")})`);
  await server.program.stop();
}

/* ---------- More than 200 reports: every page ---------- */
{
  const crowd = manyPeople(250, ELENA.id);
  const server = await open([...SEED_PEOPLE, ...crowd], { pageSize: 100 });
  const reports = await fetchDirectReports(ELENA.id);
  ok(reports.length === 253, `every report past 200 is returned (${reports.length})`);
  ok(lines(server.graph).filter((l) => l.includes("directReports")).length === 3, "three pages, each nextLink followed");
  const tree = await fetchOrgTree(ELENA.id);
  ok(tree.members.length === 253 && !tree.truncated, "fetchOrgTree sees the whole Party");
  await server.program.stop();
}

/* ---------- fullProfiles: extended fields, and the fallback when refused ---------- */
{
  const server = await open(SEED_PEOPLE, { fullProfiles: true });
  const g = server.graph;
  const reports = await fetchDirectReports(ELENA.id);
  const line = lines(g).find((l) => l.includes("directReports")) ?? "";
  ok(["jobTitle", "department", "officeLocation"].every((f) => selectOf(line).includes(f)), `with fullProfiles the reports' job, department and office are asked for (${selectOf(line)})`);
  ok(reports.find((p) => p.id === PRIYA.id)?.jobTitle === "Customer Success Lead", "and arrive");
  const search = await Office365UsersService.SearchUserV2("Avery", 5, true);
  ok(((search.data as unknown as { value: Record<string, unknown>[] }).value[0] ?? {}).JobTitle === "Program Manager", "search includes JobTitle with fullProfiles");
  g.log.length = 0;
  g.failures.push({ match: /directReports\?.*jobTitle/, status: 403 });
  const fallback = await fetchDirectReports(ELENA.id);
  ok(fallback.length === 3 && lines(g).filter((l) => l.includes("directReports")).length === 2, "a 403 on the extended fields retries once with the basic fields");
  ok(!selectOf(lines(g).filter((l) => l.includes("directReports"))[1] ?? "jobTitle").includes("jobTitle"), "the retry asks for basic fields only");
  await server.program.stop();
}

/* ---------- Failures the app reads ---------- */
{
  const server = await open(SEED_PEOPLE);
  server.graph.failures.push({ match: /directReports/, status: 404 });
  ok((await fetchDirectReports(PRIYA.id)).length === 0, "reports 404: the app shows none");
  server.graph.failures.length = 0;
  server.graph.failures.push({ match: /^GET \/v1\.0\/me\?/, status: 500 });
  const restore = quiet();
  let thrown: unknown = null;
  try { await fetchMe(); } catch (e) { thrown = e; }
  restore();
  ok((thrown as { status?: number } | null)?.status === 500, "a Graph 500 on the profile reaches the app as status 500");
  await server.program.stop();
}

console.log(`local-users: ${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
