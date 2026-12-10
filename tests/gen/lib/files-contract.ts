// The Files contract (spec #94): what every Files Adapter answers, written once as a function of an Adapter factory and the
// capabilities it declares, so each route's suite runs the same cases. tests/gen/drive.ts is the base caller: the Microsoft 365
// route's CMR Adapter over the memory drive. The loop cases drive the Drive Module's exported mutate functions over the Adapter
// (setFilesAdapter), since the loop lives above the Interface.
import { routeFailure } from "@/lib/connector-error";
import { mutateFile, mutateJson, setFilesAdapter } from "@/lib/drive";
import type { Files, FilesCapabilities, OpenedFile, WriteExpectation } from "@/lib/wire-shapes";
import { isDeepStrictEqual } from "node:util";

export type Ok = (c: boolean, what: string) => void;

/** One Adapter over a fresh, empty store, and a way to act on that store as someone else (never through `files`). */
export interface FilesHarness {
  files: Files;
  /** Someone else saves this text at the path. */
  save(path: string, text: string): void;
  /** Someone else deletes the file at the path. */
  drop(path: string): void;
  /** The text stored at the path, or undefined when there is no file. */
  stored(path: string): string | undefined;
  /** `run` runs once, just before the Adapter's next write reaches the store: someone else saving in between. */
  beforeNextWrite(run: () => void): void;
  /** Someone else saves this text at the SharePoint site and path. */
  saveSharePoint(site: string, path: string, text: string): void;
  storedSharePoint(site: string, path: string): string | undefined;
}

const SITE = "https://example.sharepoint.com/sites/Studio";
const COMPANY = "/Shared Documents/Company/company.json";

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

/** Runs every Files contract case against fresh Adapters from `make`, which declare `capabilities`. */
export async function filesContract(name: string, make: () => FilesHarness, capabilities: FilesCapabilities, ok: Ok): Promise<void> {
  const say = (what: string) => `${name}: ${what}`;
  const versioned = capabilities.versionedWrites;

  ok(isDeepStrictEqual(make().files.capabilities, capabilities), say(`declares ${JSON.stringify(capabilities)}`));

  /* ---------- A missing file is a value: nothing ---------- */
  {
    const { files, stored } = make();
    ok((await files.read("/F/missing.json")) === null, say("read: a missing file is nothing"));
    ok((await files.open("/F/missing.json")) === null, say("open: a missing file is nothing"));
    ok((await files.locate("/F/missing.json")) === null, say("locate: a missing file is nothing"));
    ok((await files.readSharePoint(SITE, COMPANY)) === null, say("readSharePoint: a missing file is nothing"));
    const removed = await settle(files.remove("/F/missing.json"));
    ok(!removed.threw && stored("/F/missing.json") === undefined, say("remove: a missing file counts as done"));
  }

  /* ---------- A file that is there ---------- */
  {
    const { files, save } = make();
    save("/F/a.json", '{"n":1}');
    ok((await files.read("/F/a.json")) === '{"n":1}', say("read: a file's text"));
    const opened = await files.open("/F/a.json");
    ok(opened?.text === '{"n":1}' && typeof opened.version === "string" && opened.version !== "", say(`open: a file's text and a version (${JSON.stringify(opened)})`));
    const located = await files.locate("/F/a.json");
    ok(!!located && typeof located.id === "string" && located.id !== "" && typeof located.drive === "string", say(`locate: a file's id and drive (${JSON.stringify(located)})`));
  }

  /* ---------- The roster option changes nothing on a store whose only "missing" is a 404 ---------- */
  {
    const { files, save } = make();
    save("/F/roster.json", '{"people":[]}');
    ok((await files.read("/F/none.json", { roster: true })) === null && (await files.open("/F/none.json", { roster: true })) === null, say("the roster option: a missing file is still nothing"));
    ok((await files.read("/F/roster.json", { roster: true })) === (await files.read("/F/roster.json")), say("the roster option: read answers the same text"));
    ok(isDeepStrictEqual(await files.open("/F/roster.json", { roster: true }), await files.open("/F/roster.json")), say("the roster option: open answers the same text and version"));
  }

  /* ---------- Writes: "absent", a version, "any" ---------- */
  {
    const { files, save, stored } = make();
    ok((await files.write("/F/new.json", "mine", "absent")) === "done" && stored("/F/new.json") === "mine", say('write "absent": a missing file is created'));
    save("/F/there.json", "theirs");
    ok((await files.write("/F/there.json", "mine", "absent")) === "exists" && stored("/F/there.json") === "theirs", say('write "absent": a file that is there answers "exists" and keeps its text'));

    const opened = (await files.open("/F/there.json")) as OpenedFile;
    ok((await files.write("/F/there.json", "mine", { version: opened.version })) === "done" && stored("/F/there.json") === "mine", say("write with the version opened: done"));

    // A stale version: someone else saved after the open.
    const before = (await files.open("/F/there.json")) as OpenedFile;
    save("/F/there.json", "someone else's");
    const stale = await files.write("/F/there.json", "mine again", { version: before.version });
    if (versioned) ok(stale === "changed" && stored("/F/there.json") === "someone else's", say(`write with a stale version: "changed", and their text stays (${stale})`));
    else ok(stale === "done" && stored("/F/there.json") === "mine again", say(`write with a stale version: the last writer wins (${stale})`));

    ok((await files.write("/F/any.md", "# one", "any")) === "done" && stored("/F/any.md") === "# one", say('write "any": a missing file is created'));
    ok((await files.write("/F/any.md", "# two", "any")) === "done" && stored("/F/any.md") === "# two", say('write "any": a file that is there is replaced'));

    await files.remove("/F/any.md");
    await files.remove("/F/any.md");
    ok(stored("/F/any.md") === undefined && (await files.read("/F/any.md")) === null, say("remove: the file is gone, and a second remove is done"));
  }
  {
    // A write to a version whose file someone else deleted: not found, thrown.
    const { files, save, drop } = make();
    save("/F/gone.json", "theirs");
    const opened = (await files.open("/F/gone.json")) as OpenedFile;
    drop("/F/gone.json");
    const r = await settle(files.write("/F/gone.json", "mine", { version: opened.version }));
    ok(r.threw && (r.thrown as { status?: unknown })?.status === 404, say(`write to a version whose file is gone: throws not found (${JSON.stringify(r)})`));
  }
  {
    // "any" when the file appears between the Adapter's own steps: the text is still saved.
    const { files, stored, beforeNextWrite, save } = make();
    beforeNextWrite(() => save("/F/race.md", "theirs"));
    ok((await files.write("/F/race.md", "mine", "any")) === "done" && stored("/F/race.md") === "mine", say('write "any": a file that appears meanwhile is replaced'));
  }

  /* ---------- SharePoint files ---------- */
  {
    const { files, saveSharePoint, storedSharePoint } = make();
    await files.writeSharePoint(SITE, COMPANY, '{"name":"Studio"}');
    ok(storedSharePoint(SITE, COMPANY) === '{"name":"Studio"}', say("writeSharePoint: a missing file is created"));
    saveSharePoint(SITE, COMPANY, '{"name":"Old"}');
    await files.writeSharePoint(SITE, COMPANY, '{"name":"New"}');
    ok(storedSharePoint(SITE, COMPANY) === '{"name":"New"}' && (await files.readSharePoint(SITE, COMPANY)) === '{"name":"New"}', say("writeSharePoint: a file that is there is replaced, and reads back"));
  }

  /* ---------- The loop above the Interface: the Drive Module's mutate ---------- */
  // Each case runs the exported mutate over this Adapter, counting the writes it asks for.
  const loop = async (run: (h: FilesHarness, writes: () => WriteExpectation[]) => Promise<void>) => {
    const h = make();
    const asked: WriteExpectation[] = [];
    const counted: Files = { ...h.files, capabilities: h.files.capabilities, write: (path, text, expect) => { asked.push(expect); return h.files.write(path, text, expect); } };
    const previous = setFilesAdapter(counted);
    try {
      await run(h, () => asked);
    } finally {
      setFilesAdapter(previous);
    }
  };

  await loop(async ({ save, stored }, writes) => {
    await mutateJson<{ list: number[] }>("/F/list.json", { list: [] }, (c) => ({ list: [...c.list, 1] }));
    ok(stored("/F/list.json") === JSON.stringify({ list: [1] }, null, 2), say(`mutate: a missing file is made from the fallback, as pretty JSON (${stored("/F/list.json")})`));
    ok(isDeepStrictEqual(writes(), ["absent"]), say(`mutate: a missing file is written expecting "absent" (${JSON.stringify(writes())})`));
    save("/F/list.json", JSON.stringify({ list: [1, 2] }));
    await mutateJson<{ list: number[] }>("/F/list.json", { list: [] }, (c) => ({ list: [...c.list, 3] }));
    ok(JSON.parse(stored("/F/list.json") ?? "{}").list.join() === "1,2,3", say(`mutate: the change starts from the latest copy (${stored("/F/list.json")})`));
  });

  await loop(async ({ save, stored, beforeNextWrite }, writes) => {
    // The file appears between the open and the create: the change is made again on their copy.
    beforeNextWrite(() => save("/F/race.json", JSON.stringify({ theirs: 1 })));
    const saw: unknown[] = [];
    await mutateJson<Record<string, number>>("/F/race.json", {}, (c) => { saw.push(c); return { ...c, mine: 1 }; });
    ok(stored("/F/race.json") === JSON.stringify({ theirs: 1, mine: 1 }, null, 2), say(`mutate: a file created meanwhile is changed again on their copy (${stored("/F/race.json")})`));
    ok(isDeepStrictEqual(saw, [{}, { theirs: 1 }]) && writes().length === 2 && writes()[0] === "absent", say(`mutate: "exists" opens again and re-applies the change (${JSON.stringify({ saw, writes: writes() })})`));
  });

  await loop(async ({ save, stored, beforeNextWrite }, writes) => {
    // Someone else saves between the open and the write.
    save("/F/stale.json", JSON.stringify({ list: [1] }));
    beforeNextWrite(() => save("/F/stale.json", JSON.stringify({ list: [1, 99] })));
    await mutateJson<{ list: number[] }>("/F/stale.json", { list: [] }, (c) => ({ list: [...c.list, 2] }));
    const list = JSON.parse(stored("/F/stale.json") ?? "{}").list.join();
    if (versioned) ok(list === "1,99,2" && writes().length === 2, say(`mutate: "changed" opens again and re-applies the change on their copy (${list}, ${writes().length} writes)`));
    else ok(list === "1,2" && writes().length === 1, say(`mutate: without versions the last writer wins, in one write (${list}, ${writes().length} writes)`));
  });

  await loop(async ({ save, stored, beforeNextWrite }, writes) => {
    // Someone else saves before every write: the loop gives up after 3 attempts (only an Adapter that checks versions ever sees this).
    save("/F/busy.json", JSON.stringify({ n: 0 }));
    let theirs = 0;
    const again = () => { save("/F/busy.json", JSON.stringify({ n: ++theirs * 100 })); beforeNextWrite(again); };
    beforeNextWrite(again);
    const restore = quiet();
    const r = await settle(mutateJson<{ n: number }>("/F/busy.json", { n: 0 }, (c) => ({ n: c.n + 1 })));
    restore();
    if (versioned) {
      ok(r.threw && writes().length === 3, say(`mutate: after 3 attempts that lose to another save, it throws (${JSON.stringify(r)}, ${writes().length} writes)`));
      // The failure reader tells the Manager the change wasn't saved and the newer copy was kept (#251), not a plain "try again".
      ok(routeFailure(r.thrown) === "changedMeanwhile", say(`mutate: the give-up reads as a change saved somewhere else meanwhile (${JSON.stringify(r.thrown)})`));
      ok(stored("/F/busy.json") === JSON.stringify({ n: 300 }), say(`mutate: the file keeps the other save (${stored("/F/busy.json")})`));
    } else {
      ok(!r.threw && writes().length === 1 && stored("/F/busy.json") === JSON.stringify({ n: 1 }, null, 2), say(`mutate: without versions one write saves it (${JSON.stringify(r)}, ${writes().length} writes)`));
    }
  });

  await loop(async ({ save, stored }, writes) => {
    save("/F/keep.json", JSON.stringify({ list: [1] }));
    const r = await settle(mutateFile("/F/keep.json", () => { throw new Error("nope"); }));
    ok(r.threw && writes().length === 0 && stored("/F/keep.json") === JSON.stringify({ list: [1] }), say("mutate: a change that throws writes nothing"));
  });
}

/**
 * A Files Adapter that checks versions, kept in memory: a version is a counter that every save moves on. Test-only, so the
 * contract's versioned cases and the loop's 3-attempt cap run before the local route's Adapter (#121) exists.
 */
export function versionedMemoryFiles(): FilesHarness {
  const store = new Map<string, { text: string; version: number }>();
  const sharePoint = new Map<string, string>();
  let tick = 0;
  let hook: (() => void) | undefined;
  const put = (path: string, text: string) => store.set(path, { text, version: ++tick });
  const NOT_FOUND = { status: 404, message: "Not found" };
  const files: Files = {
    capabilities: { versionedWrites: true },
    async read(path) {
      return store.get(path)?.text ?? null;
    },
    async open(path) {
      const f = store.get(path);
      return f ? { text: f.text, version: String(f.version) } : null;
    },
    async write(path, text, expect) {
      const run = hook;
      hook = undefined;
      run?.();
      const f = store.get(path);
      if (expect === "absent") {
        if (f) return "exists";
      } else if (expect !== "any") {
        if (!f) throw NOT_FOUND;
        if (String(f.version) !== expect.version) return "changed";
      }
      put(path, text);
      return "done";
    },
    async remove(path) {
      store.delete(path);
    },
    async locate(path) {
      return store.has(path) ? { id: `item:${path}`, drive: "memory" } : null;
    },
    async readSharePoint(site, path) {
      return sharePoint.get(`${site}|${path}`) ?? null;
    },
    async writeSharePoint(site, path, text) {
      sharePoint.set(`${site}|${path}`, text);
    },
  };
  return {
    files,
    save: put,
    drop: (path) => void store.delete(path),
    stored: (path) => store.get(path)?.text,
    beforeNextWrite: (run) => { hook = run; },
    saveSharePoint: (site, path, text) => void sharePoint.set(`${site}|${path}`, text),
    storedSharePoint: (site, path) => sharePoint.get(`${site}|${path}`),
  };
}
