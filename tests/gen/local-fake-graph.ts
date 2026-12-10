// The fake Graph (tests/local/fake-graph.ts) driven directly through its own `fetch`, with no program, page or Graph
// Adapter in between: the file behaviour the other local-* suites lean on, proved once here. Files: reads by path and
// by item id, the download redirect, uploads, version checks, deletes, sites, libraries. Never posts to the program's
// operation endpoint (only the program HTTP suite does) and shapes no answer like a connector's.
import fs from "node:fs";
import path from "node:path";
import { createFakeGraph, DOWNLOAD_HOST, FAKE_DRIVE_ID, FAKE_HOST, FAKE_LIBRARY_ID, FAKE_SITE, OTHER_LIBRARY_ID, OTHER_SITE, type FakeGraph } from "../local/fake-graph.ts";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

const TOKEN = "test-token";
const enc = new TextEncoder();
const dec = new TextDecoder();
interface Answer { status: number; headers: Headers; json: Record<string, unknown> | undefined; bytes: Uint8Array }
/** One request to the fake, the way the Graph Adapter sends it: the bearer on Graph's own host, a path under /v1.0. */
async function call(g: FakeGraph, method: string, rel: string, o: { body?: string | Uint8Array; headers?: Record<string, string>; token?: string | null } = {}): Promise<Answer> {
  const headers = new Headers(o.headers);
  if (o.token !== null) headers.set("authorization", `Bearer ${o.token ?? TOKEN}`);
  const res = await g.fetch(`${FAKE_HOST}/v1.0${rel}`, { method, headers, body: o.body, redirect: "manual" });
  const bytes = new Uint8Array(await res.arrayBuffer());
  let json: Answer["json"];
  try { json = JSON.parse(dec.decode(bytes)) as Answer["json"]; } catch { json = undefined; }
  return { status: res.status, headers: res.headers, json, bytes };
}
const eTagOf = async (g: FakeGraph, rel: string) => (await call(g, "GET", rel)).json?.eTag;

/* ---------- Reads by path and by item id; the download redirect, served without the token ---------- */
{
  const g = createFakeGraph({ files: { "/Notes/a.json": '{"n":1}' } });
  const meta = await call(g, "GET", "/me/drive/root:/Notes/a.json");
  ok(meta.status === 200 && meta.json?.name === "a.json" && meta.json?.size === 7, "metadata by path: name and size");
  const id = String(meta.json?.id);
  const byId = await call(g, "GET", `/me/drive/items/${id}`);
  ok(byId.status === 200 && byId.json?.id === id && byId.json?.eTag === meta.json?.eTag, "metadata by item id is the same file");
  const inDrive = await call(g, "GET", `/drives/${FAKE_DRIVE_ID}/root:/Notes/a.json`);
  ok(inDrive.status === 200 && inDrive.json?.id === id, "the Manager's OneDrive is reachable by its drive id as well as /me/drive");
  for (const at of ["/me/drive/root:/Notes/a.json:/content", `/me/drive/items/${id}/content`]) {
    const redirect = await call(g, "GET", at);
    const to = new URL(String(redirect.headers.get("location")));
    ok(redirect.status === 302 && to.origin === DOWNLOAD_HOST, `${at} answers a 302 to the separate download host (${redirect.status} ${to.origin})`);
    const before = g.log.length;
    const served = await g.fetch(to.href);
    const hit = g.log[before];
    ok(served.status === 200 && dec.decode(new Uint8Array(await served.arrayBuffer())) === '{"n":1}', "the download host serves the content");
    ok(g.log.length === before + 1 && hit?.host === DOWNLOAD_HOST && hit.auth === false, "to a request that carries no token");
  }
  ok((await call(g, "GET", "/me/drive/root:/Notes/none.json")).status === 404, "a missing path is 404");
  ok((await call(g, "GET", "/me/drive/items/01FAKEITEM999999")).status === 404, "a missing item id is 404");
  ok((await call(g, "GET", "/me/drive/root:/Notes/a.json", { token: null })).status === 401, "no token is 401");
  ok((await call(g, "GET", "/me/drive/root:/Notes/a.json", { token: "not-a-token" })).status === 401, "a token the fake never issued is 401");
}

/* ---------- Uploads: by path (any depth, no folder needs to exist), by item id, fail on conflict ---------- */
{
  const g = createFakeGraph({ files: { "/Notes/a.json": '{"n":1}' } });
  const deep = await call(g, "PUT", "/me/drive/root:/Plans/2026/Q4/team.json:/content", { body: enc.encode("{}") });
  ok(deep.status === 201 && deep.json?.name === "team.json", `an upload by path creates the file at depth though no folder exists (${deep.status})`);
  ok((deep.json?.parentReference as { path?: string })?.path === `/drives/${FAKE_DRIVE_ID}/root:/Plans/2026/Q4`, "under its parent folders");
  ok((await call(g, "GET", "/me/drive/root:/Plans/2026/Q4/team.json")).json?.id === deep.json?.id, "and it reads back by path");
  const replaced = await call(g, "PUT", "/me/drive/root:/Notes/a.json:/content", { body: enc.encode('{"n":2}') });
  ok(replaced.status === 200 && replaced.json?.size === 7, "an upload by path to an existing file replaces it");
  const before = [...g.files.keys()].sort().join("|");
  const gone = await call(g, "PUT", "/me/drive/items/01FAKEITEM999999/content", { body: enc.encode("x") });
  ok(gone.status === 404, "an upload by item id to a missing item is 404");
  ok([...g.files.keys()].sort().join("|") === before, "and creates nothing");
  const fresh = await call(g, "PUT", "/me/drive/root:/New/b.json:/content?@microsoft.graph.conflictBehavior=fail", { body: enc.encode("{}") });
  ok(fresh.status === 201, `fail on conflict creates a file that is not there (${fresh.status})`);
  const clash = await call(g, "PUT", "/me/drive/root:/New/b.json:/content?@microsoft.graph.conflictBehavior=fail", { body: enc.encode("OTHER") });
  ok(clash.status === 409 && JSON.stringify(clash.json).includes("nameAlreadyExists"), `fail on conflict to a name taken is 409 nameAlreadyExists (${clash.status})`);
  const still = await call(g, "GET", "/me/drive/root:/New/b.json");
  ok(still.json?.eTag === fresh.json?.eTag && still.json?.size === 2, "and changes nothing");
  const other = await call(g, "PUT", "/me/drive/root:/New/b.json:/content", { body: enc.encode("{ }") });
  ok(other.status === 200 && other.json?.id === fresh.json?.id, "an upload without it replaces the file and keeps its id");
}

/* ---------- Deletes ---------- */
{
  const g = createFakeGraph({ files: { "/Notes/a.json": "{}", "/Notes/b.json": "{}" } });
  const id = String((await call(g, "GET", "/me/drive/root:/Notes/b.json")).json?.id);
  const byPath = await call(g, "DELETE", "/me/drive/root:/Notes/a.json");
  ok(byPath.status === 204 && (await call(g, "GET", "/me/drive/root:/Notes/a.json")).status === 404, "a delete by path answers 204 and the file is gone");
  const byId = await call(g, "DELETE", `/me/drive/items/${id}`);
  ok(byId.status === 204 && (await call(g, "GET", `/me/drive/items/${id}`)).status === 404, "a delete by item id answers 204 and the file is gone");
  ok((await call(g, "DELETE", "/me/drive/root:/Notes/a.json")).status === 404, "deleting a file that is not there is 404");
  ok((await call(g, "DELETE", "/me/drive/root:/Notes/a.json:/content")).status === 405, "a content address cannot be deleted");
}

/* ---------- Sites: found by address; libraries by name and web address; a library of another site is foreign ---------- */
{
  const g = createFakeGraph({ sharePointFiles: { "/company.json": '{"c":1}' }, extraSites: [OTHER_SITE, { address: "https://microsoft.sharepoint.com/teams/crew", libraries: [{ id: "b!crewLibraryAbcdefghijklmnopqrstu0003", name: "Crew files", folder: "Crew Files" }] }] });
  const host = new URL(FAKE_SITE).host;
  const site = await call(g, "GET", `/sites/${host}:/sites/mordecai`);
  ok(site.status === 200 && site.json?.webUrl === FAKE_SITE && String(site.json?.id).startsWith(`${host},`), "a site is found by its /sites/ address");
  const crew = await call(g, "GET", `/sites/${host}:/teams/crew`);
  ok(crew.status === 200 && crew.json?.webUrl === "https://microsoft.sharepoint.com/teams/crew", "a site is found by its /teams/ address");
  ok((await call(g, "GET", `/sites/${host}:/sites/nobody`)).status === 404, "an unknown address is 404");
  ok((await call(g, "GET", `/sites/${host.toUpperCase()}:/sites/MORDECAI`)).status === 200, "the address is matched without regard to case");
  const drives = await call(g, "GET", `/sites/${String(site.json?.id)}/drives`);
  const list = (drives.json?.value ?? []) as { id: string; name: string; webUrl: string }[];
  ok(list.length === 1 && list[0]!.id === FAKE_LIBRARY_ID && list[0]!.name === "Documents", "its libraries are listed by id and name");
  ok(list[0]?.webUrl === `${FAKE_SITE}/Shared%20Documents`, `each with a web address that ends in the percent-encoded folder (${list[0]?.webUrl})`);
  const crewDrives = ((await call(g, "GET", `/sites/${String(crew.json?.id)}/drives`)).json?.value ?? []) as { name: string; webUrl: string }[];
  ok(crewDrives[0]?.name === "Crew files" && crewDrives[0].webUrl.endsWith("/Crew%20Files"), "a library's name and its folder name can differ");
  ok((await call(g, "GET", "/sites/not-a-site-id/drives")).status === 404, "libraries of an unknown site are 404");
  const company = await call(g, "GET", `/drives/${FAKE_LIBRARY_ID}/root:/company.json`);
  ok(company.status === 200 && company.json?.name === "company.json" && !!company.json?.sharepointIds, "a library's file is read by the library's drive id");
  ok((await call(g, "GET", "/drives/b!notALibraryAbcdefghijklmnopqrstu0000/root:/company.json")).status === 404, "a drive id that is nobody's is 404");
  ok(!list.some((d) => d.id === OTHER_LIBRARY_ID), "the other site's library is not among this site's libraries");
  const foreign = await call(g, "PUT", `/drives/${OTHER_LIBRARY_ID}/root:/x.json:/content`, { body: enc.encode("{}") });
  ok(foreign.status === 201 && (await call(g, "GET", `/drives/${FAKE_LIBRARY_ID}/root:/x.json`)).status === 404, "it is a real drive, but its files are not this library's");
}

/* ---------- The add-file hook: someone else writes between a lookup and a write ---------- */
{
  const g = createFakeGraph();
  const lookup = await call(g, "GET", "/me/drive/root:/Plans/team.json");
  ok(lookup.status === 404, "the lookup finds nothing");
  g.addFile(FAKE_DRIVE_ID, "/Plans/team.json", "{\"by\":\"someone else\"}");
  const create = await call(g, "PUT", "/me/drive/root:/Plans/team.json:/content?@microsoft.graph.conflictBehavior=fail", { body: enc.encode("{}") });
  ok(create.status === 409, `the create that follows is 409 (${create.status})`);
  const theirs = await call(g, "GET", "/me/drive/root:/Plans/team.json");
  ok(theirs.status === 200 && theirs.json?.size === 21, "and the other writer's file is the one that stays");

  const seen = await call(g, "GET", "/me/drive/root:/Plans/team.json");
  const version = String(seen.json?.eTag);
  g.addFile(FAKE_DRIVE_ID, "/Plans/team.json", "{\"by\":\"again\"}");
  const late = await call(g, "PUT", "/me/drive/root:/Plans/team.json:/content", { body: enc.encode("MINE"), headers: { "If-Match": version } });
  ok(late.status === 412, `a write that names the version looked up before the hook is 412 (${late.status})`);
  const keep = await call(g, "GET", "/me/drive/root:/Plans/team.json");
  ok(keep.json?.size === 14 && keep.json?.eTag !== version, "and the file the hook added stays");

  const lib = createFakeGraph({ sharePointFiles: {} });
  lib.addFile(FAKE_LIBRARY_ID, "/late.json", "{}");
  ok((await call(lib, "GET", `/drives/${FAKE_LIBRARY_ID}/root:/late.json`)).status === 200, "the hook adds to a library as well as to the OneDrive");
}

/* ---------- Each write changes the file's eTag ---------- */
{
  const g = createFakeGraph({ files: { "/Notes/a.json": '{"n":1}' } });
  const first = await eTagOf(g, "/me/drive/root:/Notes/a.json");
  ok(typeof first === "string" && first.length > 0, `a file has an eTag (${String(first)})`);
  ok(await eTagOf(g, "/me/drive/root:/Notes/a.json") === first, "reading changes nothing: the eTag is the same");
  const byPath = await call(g, "PUT", "/me/drive/root:/Notes/a.json:/content", { body: enc.encode('{"n":2}') });
  ok(byPath.status === 200 && byPath.json?.eTag !== first, `an upload by path answers a new eTag (${String(first)} then ${String(byPath.json?.eTag)})`);
  ok(await eTagOf(g, "/me/drive/root:/Notes/a.json") === byPath.json?.eTag, "the new eTag is the one a read answers");
  const id = String(byPath.json?.id);
  const byId = await call(g, "PUT", `/me/drive/items/${id}/content`, { body: enc.encode('{"n":3}') });
  ok(byId.status === 200 && byId.json?.eTag !== byPath.json?.eTag, `an upload by item id answers another eTag (${String(byPath.json?.eTag)} then ${String(byId.json?.eTag)})`);
  const same = await call(g, "PUT", "/me/drive/root:/Notes/a.json:/content", { body: enc.encode('{"n":3}') });
  ok(same.json?.eTag !== byId.json?.eTag, "an upload of the same text is still a write: the eTag changes");
}

/* ---------- A version check: If-Match names the version the write expects ---------- */
{
  const g = createFakeGraph({ files: { "/Notes/a.json": '{"n":1}' } });
  const at = "/me/drive/root:/Notes/a.json";
  const v1 = String(await eTagOf(g, at));
  const mine = await call(g, "PUT", `${at}:/content`, { body: enc.encode('{"n":2}'), headers: { "If-Match": v1 } });
  ok(mine.status === 200, `an upload naming the current version is written (${mine.status})`);
  const v2 = String(mine.json?.eTag);
  ok(v2 !== v1, "and it moves the version on");
  const stale = await call(g, "PUT", `${at}:/content`, { body: enc.encode("STALE WRITE"), headers: { "If-Match": v1 } });
  ok(stale.status === 412, `an upload naming a stale version answers 412 (${stale.status})`);
  ok(JSON.stringify(stale.json).includes("preconditionFailed") && !JSON.stringify(stale.json).includes("STALE"), "with an error body that names no content");
  const after = await call(g, "GET", `${at}:/content`);
  const kept = await call(g, "GET", at);
  ok(after.status === 302 && kept.json?.eTag === v2, "the refused upload changed nothing: the version is still the last one written");
  const bytes = await (await g.fetch(String(after.headers.get("location")))).arrayBuffer();
  ok(dec.decode(new Uint8Array(bytes)) === '{"n":2}', "and so is the content");
  const id = String(kept.json?.id);
  const staleById = await call(g, "PUT", `/me/drive/items/${id}/content`, { body: enc.encode("STALE WRITE"), headers: { "If-Match": v1 } });
  ok(staleById.status === 412, `a stale version by item id answers 412 too (${staleById.status})`);
  const byId = await call(g, "PUT", `/me/drive/items/${id}/content`, { body: enc.encode('{"n":3}'), headers: { "If-Match": v2 } });
  ok(byId.status === 200 && byId.json?.eTag !== v2, "the current version by item id is written");
  const star = await call(g, "PUT", `${at}:/content`, { body: enc.encode('{"n":4}'), headers: { "If-Match": "*" } });
  ok(star.status === 200, "If-Match * matches any file that exists");
  const noCheck = await call(g, "PUT", `${at}:/content`, { body: enc.encode('{"n":5}') });
  ok(noCheck.status === 200, "an upload with no If-Match replaces whatever version is there (the last writer wins)");
  const missing = await call(g, "PUT", "/me/drive/root:/Notes/none.json:/content", { body: enc.encode("x"), headers: { "If-Match": v1 } });
  ok(missing.status === 412 && (await call(g, "GET", "/me/drive/root:/Notes/none.json")).status === 404, "a version check on a file that is not there answers 412 and creates nothing");
}

/* ---------- Each assumption the fake rests on is tagged, and each tag has its line in the first-live-check list ---------- */
{
  // The suites run with tests/gen as the working folder (run.sh).
  const REPO = path.resolve(process.cwd(), "../..");
  const fake = fs.readFileSync(path.join(REPO, "tests/local/fake-graph.ts"), "utf8");
  const design = fs.readFileSync(path.join(REPO, "docs/specs/local-route.md"), "utf8");
  const tagged = [...fake.matchAll(/^\s*\/\/ ASSUMPTION ([a-z0-9-]+): (.+)$/gm)].map((m) => ({ tag: m[1]!, text: m[2]! }));
  const tags = tagged.map((t) => t.tag);
  ok(new Set(tags).size === tags.length, `a tag is given once in the fake (${tags.join(", ")})`);
  const section = design.slice(design.indexOf("## 21. First live check"));
  const rows = section.split("\n").filter((l) => l.startsWith("| `")).map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
  ok(rows.every((r) => r.length === 4 && r.every((c) => c !== "")), "every line of the list has its tag, assumption, source and an answer cell");
  const listed = rows.map((r) => r[0]!.replaceAll("`", ""));
  ok(listed.slice().sort().join() === tags.slice().sort().join(), `the tags in the fake and the lines of the list are the same (fake: ${tags.join(", ")}; list: ${listed.join(", ")})`);
  const sourceOf = (r: string[]) => /\((https:\/\/[^)]+)\)$/.exec(r[2]!)?.[1];
  ok(rows.every((r) => { const t = tagged.find((x) => x.tag === r[0]!.replaceAll("`", "")); return !!t && !!sourceOf(r) && t.text.includes(sourceOf(r)!); }), "each tag in the fake names the source its line in the list names");
  for (const must of ["stale-version-412", "upload-creates-parent-folders"]) {
    const row = rows.find((r) => r[0] === `\`${must}\``);
    ok(!!row && /^Microsoft Learn, [^(]+\(https:\/\/learn\.microsoft\.com\/en-us\/graph\/api\/[a-z0-9-]+\)$/.test(row[2]!), `${must} is tagged with its Microsoft Learn source (${row?.[2]})`);
  }
}

console.log(`local-fake-graph: ${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
