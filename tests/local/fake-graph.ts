// An in-process fake of the Microsoft Graph calls the On this computer program makes, as a `fetch` function, with
// seeded invented people and OneDrive files and a log of every request. Never contacts a network: the real Graph
// Adapter (local/src/graph.ts) runs over it unchanged. Tokens are the fake ones from fake-tokens.ts.
// Used by the logic suites (tests/gen/local-*.ts), the smoke check and the browser e2e's test server.

export const FAKE_HOST = "https://graph.microsoft.com";
/** Where a file's content is served after Graph's 302 (no Authorization expected there). */
export const DOWNLOAD_HOST = "https://download.files.example.invalid";
export const FAKE_DRIVE_ID = "b!fakeDriveAbcdefghijklmnopqrstuv0123";
/** The seeded SharePoint site, and the address of its default library's files ("/Shared Documents/<name>"). */
export const FAKE_SITE = "https://microsoft.sharepoint.com/sites/mordecai";
/** The default library's drive: its webUrl ends "/Shared%20Documents" (Graph percent-encodes it), its name is "Documents". */
export const FAKE_LIBRARY_ID = "b!fakeLibraryDocsAbcdefghijklmnopq0001";
/** A drive of a second site: valid as a drive id, but not one of FAKE_SITE's drives. */
export const OTHER_LIBRARY_ID = "b!otherLibraryDocsAbcdefghijklmnop0002";

export interface FakePerson {
  id: string;
  displayName: string;
  givenName?: string;
  surname?: string;
  mail?: string;
  userPrincipalName?: string;
  mailNickname?: string;
  jobTitle?: string;
  department?: string;
  officeLocation?: string;
  managerId?: string;
  /** An organizational contact, listed among reports but not a person the app shows. */
  orgContact?: boolean;
  photo?: Uint8Array;
}

export interface GraphLogEntry {
  method: string;
  /** Path from the host, "/v1.0/me". */
  path: string;
  /** The raw query string, decoded. */
  query: string;
  host: string;
  auth: boolean;
}

export interface FakeFailure {
  /** Tested against "<METHOD> <path>?<query>" (decoded). */
  match: RegExp;
  status: number;
  /** How many requests fail (default every one). */
  times?: number;
  headers?: Record<string, string>;
}

export interface FakeFile {
  id: string;
  content: Uint8Array;
  modified: string;
  /** Starts at 1 and goes up by one on every write: it is the number in the file's eTag. */
  version: number;
}
export interface FakeDrive {
  id: string;
  name: string;
  webUrl: string;
  /** Path ("/folder/name") -> file. */
  files: Map<string, FakeFile>;
}
export interface FakeSite {
  /** "https://<tenant>.sharepoint.com/sites/<name>". */
  address: string;
  /** Graph's composite id: "<host>,<guid>,<guid>". */
  id: string;
  drives: FakeDrive[];
}
export interface FakeSiteSpec {
  address: string;
  libraries: { id: string; name: string; /** Last segment of the library's webUrl, decoded: "Shared Documents". */ folder: string; files?: Record<string, string | Uint8Array> }[];
}

export interface FakeGraph {
  fetch: typeof fetch;
  log: GraphLogEntry[];
  people: Map<string, FakePerson>;
  /** The Manager's OneDrive (FAKE_DRIVE_ID) files by path. */
  files: Map<string, FakeFile>;
  /** Every drive by id: the Manager's OneDrive and each site's libraries. */
  drives: Map<string, FakeDrive>;
  sites: FakeSite[];
  /** Puts a file in a drive as someone else would (a conflict test creates one between a lookup and a create). */
  addFile(driveId: string, path: string, content: string | Uint8Array): FakeFile;
  failures: FakeFailure[];
  /** Called with each request as it arrives (the test server writes graph-log.jsonl from it). */
  onRequest?: (entry: GraphLogEntry) => void;
}

const GUID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const person = (n: number, displayName: string, more: Partial<FakePerson> = {}): FakePerson => {
  const [given, ...rest] = displayName.split(" ");
  const nick = displayName.toLowerCase().replace(/[^a-z]+/g, ".");
  return { id: GUID(n), displayName, givenName: given, surname: rest.join(" "), mail: `${nick}@contoso.example`, userPrincipalName: `${nick}@contoso.example`, mailNickname: nick, ...more };
};

/** The seeded Manager and her Party: Elena Ruiz manages Avery Brooks, Priya Shah and Marcus Lee. */
export const ELENA = person(1, "Elena Ruiz", { jobTitle: "Solutions Architect", department: "Customer Success", officeLocation: "Building 4" });
export const AVERY = person(2, "Avery Brooks", { jobTitle: "Program Manager", department: "Operations", officeLocation: "Building 2", managerId: ELENA.id });
export const PRIYA = person(3, "Priya Shah", { jobTitle: "Customer Success Lead", department: "Customer Success", officeLocation: "Building 4", managerId: ELENA.id });
export const MARCUS = person(4, "Marcus Lee", { jobTitle: "Support Engineer", department: "Customer Success", officeLocation: "Building 4", managerId: ELENA.id });
export const SEED_PEOPLE: FakePerson[] = [ELENA, AVERY, PRIYA, MARCUS];
/** Each fake token and the account it signs in as. */
export const FAKE_ACCOUNTS: Record<string, string> = { "test-token": ELENA.id, "test-token-b": AVERY.id };

/** Invented people for a large Party: "Person 0001"... reporting to `managerId`. */
export function manyPeople(count: number, managerId: string, from = 1000): FakePerson[] {
  return Array.from({ length: count }, (_, i) => person(from + i, `Person ${String(i + 1).padStart(4, "0")}`, { managerId }));
}

const enc = new TextEncoder();
/** A file's eTag, in the shape Graph gives one: the item id and the version, in quotes. */
const eTagOf = (file: FakeFile) => `"{${file.id}},${file.version}"`;
/** One answer before it becomes a Response (a $batch packs answers as JSON). */
interface Answer {
  status: number;
  headers?: Record<string, string>;
  json?: unknown;
  bytes?: Uint8Array;
}
const json = (status: number, body: unknown, headers: Record<string, string> = {}): Answer => ({ status, headers: { "content-type": "application/json", ...headers }, json: body });
/** Graph's error body, with a message that must never reach the page or a log. */
const graphError = (status: number, code: string): Answer => json(status, { error: { code, message: "Graph says no: SECRET-GRAPH-MESSAGE" } });
const toResponse = (a: Answer) => new Response(a.bytes ?? (a.json === undefined ? null : JSON.stringify(a.json)), { status: a.status, headers: a.headers });

/** The seeded site: one library, "Documents", at "/Shared Documents", holding `sharePointFiles` (paths inside the library, "/company.json"). */
const seedSite = (files: Record<string, string | Uint8Array> = {}): FakeSiteSpec => ({ address: FAKE_SITE, libraries: [{ id: FAKE_LIBRARY_ID, name: "Documents", folder: "Shared Documents", files }] });
/** A second site, so a drive id can be valid yet foreign to the first. */
export const OTHER_SITE: FakeSiteSpec = { address: "https://microsoft.sharepoint.com/sites/other", libraries: [{ id: OTHER_LIBRARY_ID, name: "Documents", folder: "Shared Documents" }] };

export function createFakeGraph(opts: { people?: FakePerson[]; files?: Record<string, string | Uint8Array>; pageSize?: number; sharePointFiles?: Record<string, string | Uint8Array>; extraSites?: FakeSiteSpec[] } = {}): FakeGraph {
  const people = new Map((opts.people ?? SEED_PEOPLE).map((p) => [p.id, p]));
  const pageSize = opts.pageSize ?? 100;
  const files = new Map<string, FakeFile>();
  const drives = new Map<string, FakeDrive>([[FAKE_DRIVE_ID, { id: FAKE_DRIVE_ID, name: "OneDrive", webUrl: "https://microsoft-my.sharepoint.com/personal/elena", files }]]);
  let nextFile = 1;
  const newFile = (v: string | Uint8Array): FakeFile => ({ id: `01FAKEITEM${String(nextFile++).padStart(6, "0")}`, content: typeof v === "string" ? enc.encode(v) : v, modified: "2026-10-01T12:00:00Z", version: 1 });
  for (const [p, v] of Object.entries(opts.files ?? {})) files.set(p, newFile(v));
  const sites: FakeSite[] = [seedSite(opts.sharePointFiles), ...(opts.extraSites ?? [])].map((spec, n) => {
    const host = new URL(spec.address).host;
    const site: FakeSite = { address: spec.address, id: `${host},${GUID(9000 + n)},${GUID(9100 + n)}`, drives: [] };
    for (const lib of spec.libraries) {
      const drive: FakeDrive = { id: lib.id, name: lib.name, webUrl: `${spec.address}/${encodeURIComponent(lib.folder)}`, files: new Map() };
      for (const [p, v] of Object.entries(lib.files ?? {})) drive.files.set(p, newFile(v));
      site.drives.push(drive);
      drives.set(drive.id, drive);
    }
    return site;
  });
  const g: FakeGraph = {
    fetch: undefined as unknown as typeof fetch,
    log: [],
    people,
    files,
    drives,
    sites,
    addFile(driveId, p, content) {
      const file = newFile(content);
      drives.get(driveId)!.files.set(p, file);
      return file;
    },
    failures: [],
  };

  const pick = (p: FakePerson, select: string | null): Record<string, unknown> => {
    const fields = select ? select.split(",") : ["id", "displayName", "givenName", "surname", "mail", "userPrincipalName", "jobTitle", "officeLocation"];
    const out: Record<string, unknown> = { "@odata.type": p.orgContact ? "#microsoft.graph.orgContact" : "#microsoft.graph.user" };
    for (const f of fields) out[f] = (p as unknown as Record<string, unknown>)[f] ?? null;
    return out;
  };
  const byIdOrUpn = (key: string) => people.get(key) ?? [...people.values()].find((p) => p.userPrincipalName?.toLowerCase() === key.toLowerCase());

  const itemJson = (drive: FakeDrive, p: string, file: FakeFile) => {
    const name = p.slice(p.lastIndexOf("/") + 1);
    const folder = p.slice(0, p.lastIndexOf("/"));
    return {
      id: file.id,
      name,
      size: file.content.length,
      eTag: eTagOf(file),
      lastModifiedDateTime: file.modified,
      file: { mimeType: name.endsWith(".json") ? "application/json" : "application/octet-stream" },
      parentReference: { driveId: drive.id, path: `/drives/${drive.id}/root:${folder}` },
      ...(drive.id === FAKE_DRIVE_ID ? {} : { sharepointIds: { listItemId: String(Number(file.id.slice(-6)) + 100) } }),
    };
  };
  /** A request about one file of one drive, by path or by item id. */
  function driveRoute(method: string, drive: FakeDrive, at: { path?: string; id?: string; content: boolean }, params: URLSearchParams, body: unknown, ifMatch: string | null): Answer {
    let p = at.path;
    if (at.id !== undefined) p = [...drive.files.keys()].find((k) => drive.files.get(k)!.id === at.id);
    const file = p === undefined ? undefined : drive.files.get(p);
    if (method === "GET") {
      if (!p || !file) return graphError(404, "itemNotFound");
      if (at.content) return { status: 302, headers: { location: `${DOWNLOAD_HOST}/files/${file.id}?tempauth=SECRET-DOWNLOAD-TOKEN` } };
      return json(200, itemJson(drive, p, file));
    }
    if (method === "DELETE") {
      if (!p || !file || at.content) return graphError(at.content ? 405 : 404, at.content ? "methodNotAllowed" : "itemNotFound");
      drive.files.delete(p);
      return { status: 204 };
    }
    if (method === "PUT" && at.content && body instanceof Uint8Array) {
      // By path a missing file is created (conflictBehavior=fail refuses an existing name); by id a missing item is 404.
      if (at.id !== undefined && !file) return graphError(404, "itemNotFound");
      if (p === undefined) return graphError(405, "methodNotAllowed");
      if (file && params.get("@microsoft.graph.conflictBehavior") === "fail") return graphError(409, "nameAlreadyExists");
      // A version check: the upload goes through only when the file is there and If-Match names its current eTag (or "*").
      // ASSUMPTION stale-version-412: a content replace whose If-Match names a stale version answers 412 and changes nothing (Microsoft Learn, driveItem upload: https://learn.microsoft.com/en-us/graph/api/driveitem-put-content)
      // ASSUMPTION if-match-missing-file: a content upload by path whose If-Match names a file that is not there answers 412 and creates nothing (RFC 9110, section 13.1.1: https://www.rfc-editor.org/rfc/rfc9110#section-13.1.1)
      if (ifMatch !== null && (!file || (ifMatch !== "*" && ifMatch !== eTagOf(file)))) return graphError(412, "preconditionFailed");
      // ASSUMPTION upload-creates-parent-folders: an upload by path creates the missing parent folders, to any depth (Microsoft Learn, driveItem upload by path: https://learn.microsoft.com/en-us/graph/api/driveitem-put-content)
      const saved: FakeFile = file ? { ...file, content: body, modified: "2026-10-02T12:00:00Z", version: file.version + 1 } : { ...newFile(body) };
      drive.files.set(p, saved);
      return json(file ? 200 : 201, itemJson(drive, p, saved));
    }
    return graphError(405, "methodNotAllowed");
  }

  /** One Graph request (relative to /v1.0) for the signed-in account `me`. */
  function route(method: string, rel: string, params: URLSearchParams, me: FakePerson, body: unknown, ifMatch: string | null = null): Answer {
    const select = params.get("$select");
    let m: RegExpExecArray | null;
    if (method === "POST" && rel === "/$batch") {
      const requests = ((body as { requests?: { id: string; method: string; url: string }[] })?.requests ?? []).slice(0, 20);
      const responses = requests.map((r) => {
        const u = new URL(`${FAKE_HOST}/v1.0${r.url}`);
        const res = route(r.method, decodeURIComponent(u.pathname.slice("/v1.0".length)), u.searchParams, me, undefined);
        return { id: r.id, status: res.status, headers: res.headers ?? {}, body: res.json };
      });
      return json(200, { responses });
    }
    if (method !== "GET" && !/^\/(?:me\/drive|drives\/)/.test(rel)) return graphError(405, "methodNotAllowed");
    if (rel === "/me") return json(200, pick(me, select));
    if ((m = /^\/(?:me|users\/([^/]+))\/directReports$/.exec(rel))) {
      const who = m[1] ? byIdOrUpn(m[1]) : me;
      if (!who) return graphError(404, "Request_ResourceNotFound");
      const all = [...people.values()].filter((p) => p.managerId === who.id);
      const skip = Number(params.get("$skiptoken") ?? 0);
      const page = all.slice(skip, skip + pageSize).map((p) => pick(p, select));
      const more = skip + pageSize < all.length;
      const next = new URLSearchParams(params);
      next.set("$skiptoken", String(skip + pageSize));
      return json(200, { value: page, ...(more ? { "@odata.nextLink": `${FAKE_HOST}/v1.0/users/${who.id}/directReports?${next}` } : {}) });
    }
    if ((m = /^\/(?:me|users\/([^/]+))\/manager$/.exec(rel))) {
      const who = m[1] ? byIdOrUpn(m[1]) : me;
      const boss = who?.managerId ? people.get(who.managerId) : undefined;
      return boss ? json(200, pick(boss, select)) : graphError(404, "Request_ResourceNotFound");
    }
    if ((m = /^\/users\/([^/]+)\/photo\/\$value$/.exec(rel))) {
      const who = byIdOrUpn(m[1]!);
      return who?.photo ? { status: 200, headers: { "content-type": "image/png" }, bytes: who.photo } : graphError(404, "ImageNotFound");
    }
    if (rel === "/users") {
      const filter = params.get("$filter") ?? "";
      const terms = [...filter.matchAll(/startswith\((\w+),'((?:[^']|'')*)'\)/g)].map(([, f, v]) => [f!, v!.replaceAll("''", "'").toLowerCase()] as const);
      const hits = [...people.values()].filter((p) => !filter || terms.some(([f, v]) => String((p as unknown as Record<string, unknown>)[f] ?? "").toLowerCase().startsWith(v)));
      return json(200, { value: hits.slice(0, Number(params.get("$top") ?? 100)).map((p) => pick(p, select)) });
    }
    if ((m = /^\/sites\/([^/:]+):\/(sites|teams)\/([^/]+)$/.exec(rel))) {
      const site = sites.find((x) => x.address.toLowerCase() === `https://${m![1]}/${m![2]}/${m![3]}`.toLowerCase());
      return site ? json(200, { id: site.id, webUrl: site.address }) : graphError(404, "itemNotFound");
    }
    if ((m = /^\/sites\/([^/]+)\/drives$/.exec(rel))) {
      const site = sites.find((x) => x.id === m![1]);
      return site ? json(200, { value: site.drives.map((d) => ({ id: d.id, name: d.name, webUrl: d.webUrl })) }) : graphError(404, "itemNotFound");
    }
    // Files: the Manager's own drive (/me/drive) or any drive by id (/drives/<id>), by path or by item id.
    if ((m = /^\/(?:me\/drive|drives\/([^/]+))\/(?:root:(\/.+?)(:\/content)?|items\/([^/]+?)(\/content)?)$/.exec(rel))) {
      const drive = drives.get(m[1] ?? FAKE_DRIVE_ID);
      if (!drive) return graphError(404, "itemNotFound");
      if (drive.id === FAKE_DRIVE_ID && me.id !== ELENA.id && me.id !== AVERY.id) return graphError(403, "accessDenied");
      return driveRoute(method, drive, { path: m[2], id: m[4], content: !!(m[3] || m[5]) }, params, body, ifMatch);
    }
    return graphError(400, "BadRequest");
  }

  g.fetch = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const headers = new Headers(init.headers);
    const method = (init.method ?? "GET").toUpperCase();
    const entry: GraphLogEntry = { method, path: decodeURIComponent(url.pathname), query: decodeURIComponent(url.search.slice(1)), host: url.origin, auth: headers.has("authorization") };
    g.log.push(entry);
    g.onRequest?.(entry);
    const line = `${method} ${entry.path}${entry.query ? `?${entry.query}` : ""}`;
    const failure = g.failures.find((f) => f.match.test(line) && (f.times ?? Infinity) > 0);
    if (failure) {
      if (failure.times !== undefined) failure.times--;
      return toResponse({ ...graphError(failure.status, "injected"), headers: { "content-type": "application/json", ...failure.headers } });
    }
    if (url.origin === DOWNLOAD_HOST) {
      const id = /^\/files\/(.+)$/.exec(url.pathname)?.[1];
      const file = [...drives.values()].flatMap((d) => [...d.files.values()]).find((f) => f.id === id);
      return toResponse(file ? { status: 200, headers: { "content-type": "application/octet-stream" }, bytes: file.content } : graphError(404, "itemNotFound"));
    }
    if (url.origin !== FAKE_HOST || !url.pathname.startsWith("/v1.0/")) throw new TypeError("fetch failed: the fake Graph only answers its own host");
    const token = /^Bearer (.+)$/.exec(headers.get("authorization") ?? "")?.[1] ?? "";
    const me = Object.hasOwn(FAKE_ACCOUNTS, token) ? people.get(FAKE_ACCOUNTS[token]!) : undefined;
    if (!me) return toResponse(graphError(401, "InvalidAuthenticationToken"));
    let body: unknown;
    if (typeof init.body === "string") body = JSON.parse(init.body);
    else if (init.body instanceof Uint8Array) body = init.body;
    return toResponse(route(method, decodeURIComponent(url.pathname.slice("/v1.0".length)), url.searchParams, me, body, headers.get("if-match")));
  }) as typeof fetch;
  return g;
}

