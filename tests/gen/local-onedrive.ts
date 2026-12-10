// Runs on the local route.
// OneDrive reads by path end to end (docs/specs/local-route.md, section 16): the app's Drive Module and its CMR Files
// Adapter (src/lib/files-cmr.ts) -> the generated client -> the stand-in and the page transport -> a program in this
// process -> the fake Graph. Content through Graph's download redirect, a missing file as 404 (readJson's fallback), the
// metadata shape and its FileLocator, refused paths, and the one file-id parser, which takes back the FileLocator metadata
// gives. Since the Files move (#106) the Drive Module answers a file's text and where it is, so the connector's own shapes
// (bytes, the metadata's fields) are read on the generated client, the operations the Files Adapter calls.
import path from "node:path";
import { isNotFound, lookupFile, readFile, readJson } from "@/lib/drive";
import { OneDriveforBusinessService } from "../../generated/services/OneDriveforBusinessService";
import { parseFileId } from "../../local/src/ops/file-id.ts";
import { BadParameter } from "../../local/src/ops/handler.ts";
import { createFakeGraph, DOWNLOAD_HOST, FAKE_DRIVE_ID, FAKE_HOST } from "../local/fake-graph.ts";
import { asPage, openWindow } from "../local/session.ts";
import { appFiles, sampleDist, startTestServer } from "../local/start-test-server.ts";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const REPO = path.resolve(process.cwd(), "../..");
process.env.MORDECAI_LOCAL_TEST = "1";

const ROSTER = "/Team Strengths Tracker/roster.json";
const files = { ...appFiles(REPO), "/Team Strengths Tracker/Photos/a b#c.png": Uint8Array.from([137, 80, 78, 71]) };
const server = await startTestServer({ repo: REPO, distDir: sampleDist(), graph: createFakeGraph({ files }) });
const g = server.graph;
asPage(server.program.port, await openWindow(server.program.port, server.program.issueLaunchCode()));

/* ---------- Content by path ---------- */
{
  const roster = await readJson<{ people: { name: string }[] }>(ROSTER, { people: [] });
  ok(roster.people.map((p) => p.name).join() === "Elena Ruiz", "readJson reads the roster through the program");
  const [graphCall, download] = g.log;
  ok(graphCall?.host === FAKE_HOST && graphCall.path === `/v1.0/me/drive/root:${ROSTER}:/content` && graphCall.auth, `content by path from /me/drive/root:{path}:/content (${graphCall?.path})`);
  ok(download?.host === DOWNLOAD_HOST && !download.auth && g.log.length === 2, "the 302 is followed once, without Authorization");
  const raw = await OneDriveforBusinessService.GetFileContentByPath(ROSTER, false);
  ok(raw.success && raw.data instanceof Uint8Array && (raw as unknown as { fileName?: string }).fileName === "roster.json", "the content arrives as bytes with the file's name");
  ok((await readFile(ROSTER)).data === appFiles(REPO)[ROSTER], "the Drive Module's readFile answers the file's text");
  const binary = await OneDriveforBusinessService.GetFileContentByPath("/Team Strengths Tracker/Photos/a b#c.png", false);
  ok(binary.success && binary.data instanceof Uint8Array && Array.from(binary.data).join() === "137,80,78,71", "a name with a space and # is encoded and read");
  ok(g.log.some((e) => e.path === "/v1.0/me/drive/root:/Team Strengths Tracker/Photos/a b#c.png:/content"), "each segment is encoded once");

  g.log.length = 0;
  ok((await readJson("/Team Strengths Tracker/missing.json", { fallback: true })).fallback === true, "a missing file reads as readJson's fallback");
  const missing = await OneDriveforBusinessService.GetFileContentByPath("/Team Strengths Tracker/missing.json", false);
  ok(!missing.success && missing.error?.status === 404 && isNotFound(missing.error), `a missing path answers status 404 (${missing.error?.status})`);
  ok(!JSON.stringify(missing).includes("SECRET-GRAPH-MESSAGE"), "Graph's own message never reaches the page");
}

/* ---------- Metadata by path ---------- */
{
  const meta = await OneDriveforBusinessService.GetFileMetadataByPath(ROSTER);
  const m = (meta.data ?? {}) as Record<string, unknown>;
  ok(meta.success && typeof m.Id === "string" && m.Name === "roster.json" && m.NameNoExt === "roster" && m.DisplayName === "roster.json", "metadata names the file");
  ok(m.Path === ROSTER && m.IsFolder === false && m.MediaType === "application/json" && typeof m.Size === "number" && typeof m.ETag === "string" && m.LastModified === "2026-10-01T12:00:00Z", "metadata has the connector's fields");
  ok(m.FileLocator === `${FAKE_DRIVE_ID}.${m.Id}`, `FileLocator is <driveId>.<itemId> (${m.FileLocator})`);
  ok(/b![A-Za-z0-9_-]{20,}/.exec(String(m.FileLocator))?.[0] === FAKE_DRIVE_ID, "the drive id is found in FileLocator as boss-sources.ts finds it");
  const line = g.log.at(-1)!;
  ok(line.path === `/v1.0/me/drive/root:${ROSTER}` && line.query === "$select=id,name,size,eTag,lastModifiedDateTime,file,folder,parentReference", `metadata asks for its fields (${line.query})`);
  const located = await lookupFile(ROSTER);
  ok(located.success && located.data?.Id === m.Id && located.data?.FileLocator === m.FileLocator, "the Drive Module's lookupFile takes the item id and FileLocator from it");
  const gone = await lookupFile("/Team Strengths Tracker/missing.json");
  ok(!gone.success && isNotFound(gone.error), "missing metadata answers 404, which mutateFile reads as create");
}

/* ---------- File ids: a plain item id, or the FileLocator form ---------- */
{
  const meta = await lookupFile(ROSTER);
  const locator = String(meta.data?.FileLocator);
  const parsed = parseFileId(locator);
  ok(parsed.driveId === FAKE_DRIVE_ID && parsed.itemId === meta.data?.Id, "the FileLocator parses back to its drive and item");
  ok(JSON.stringify(parseFileId("01FAKEITEM000001")) === '{"itemId":"01FAKEITEM000001"}', "a plain item id is the Manager's own drive");
  for (const bad of ["", "a/b", "../x", "notadrive.01ITEM", `${FAKE_DRIVE_ID}.`, `${FAKE_DRIVE_ID}.a/b`, "b!short.01ITEM", 5, null]) {
    let refused = false;
    try { parseFileId(bad); } catch (e) { refused = e instanceof BadParameter; }
    ok(refused, `file id ${JSON.stringify(bad)} refused`);
  }
}

/* ---------- Refused paths: no request ---------- */
{
  const before = g.log.length;
  for (const bad of ["../roster.json", "/Team Strengths Tracker/../x.json", "/a//b.json", "/a/./b.json", "/a\\b.json", "/a/b\u0000.json", "", "/" + "x".repeat(1100)]) {
    const r = await OneDriveforBusinessService.GetFileContentByPath(bad, false);
    ok(!r.success && r.error?.status === 400 && r.error.code === "badParameter", `path ${JSON.stringify(bad.slice(0, 30))} refused with 400`);
    const m = await OneDriveforBusinessService.GetFileMetadataByPath(bad);
    ok(m.error?.status === 400, `metadata path ${JSON.stringify(bad.slice(0, 30))} refused with 400`);
  }
  ok(g.log.length === before, "a refused path never reaches Graph");
}

await server.program.stop();
console.log(`local-onedrive: ${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
