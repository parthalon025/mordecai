// The program's own data folder (local/src/data-dir.ts, docs/specs/local-route.md section 8): where it is, who may
// open it (Windows: the folder's saved permission text, SDDL, parsed on every start; macOS: mode, owner, no symlink),
// and what a start does when a check, a tool or its output fails. Pure Modules and fakes only: the real permission
// cycle is tests/tools/local-acl.test.mjs.
import { DATA_DIR_EXIT, FOLDER_OPEN_SENTENCE, FOLDER_PLACE_SENTENCE, FOLDER_UNSUPPORTED_SENTENCE, isPersonOnlySddl, macFolderOk, parseWhoamiSid, prepareDataDir, type DataDirPorts, type FolderStat } from "../../local/src/data-dir.ts";
import { windowsToolPath } from "../../local/src/data-dir-node.ts";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

const ME = "S-1-5-21-1111111111-2222222222-3333333333-1001";
const OTHER = "S-1-5-21-1111111111-2222222222-3333333333-1002";

/* ---------- The saved permission text (icacls /save) ---------- */
// What icacls writes for a protected folder: the folder's name, then its DACL.
const saved = (dacl: string) => `acltry\r\n${dacl}\r\n`;
{
  const protectedFolder = `D:PAI(A;OICI;FA;;;BA)(A;OICI;FA;;;SY)(A;OICI;FA;;;${ME})`;
  ok(isPersonOnlySddl(saved(protectedFolder), ME), "a protected folder open to the person, the system and administrators passes");
  ok(isPersonOnlySddl(saved(`D:P(A;OICI;FA;;;${ME})`), ME), "the person alone passes");
  ok(isPersonOnlySddl(saved(`D:P(A;OICI;FA;;;S-1-5-32-544)(A;OICI;FA;;;S-1-5-18)(A;OICI;FA;;;${ME.toLowerCase()})`), ME), "the long forms of the system and administrators pass, and a SID's letter case is ignored");
  ok(isPersonOnlySddl(`\uFEFF${saved(protectedFolder)}`, ME), "a byte-order mark is skipped");
  ok(isPersonOnlySddl(`acltry\n${protectedFolder}\n`, ME), "bare line feeds read too");
}
{
  const no = (dacl: string, what: string, me = ME) => ok(!isPersonOnlySddl(saved(dacl), me), what);
  no(`D:AI(A;OICI;FA;;;BA)(A;OICI;FA;;;SY)(A;OICI;FA;;;${ME})`, "a DACL that is not protected (inherits from the parent) fails");
  no(`D:PAI(A;ID;FA;;;BA)(A;OICI;FA;;;SY)(A;OICI;FA;;;${ME})`, "an inherited entry fails");
  no(`D:P(A;OICI;FA;;;${ME})(A;OICI;FRFX;;;AU)`, "Authenticated Users fails");
  no(`D:P(A;OICI;FA;;;${ME})(A;OICI;FRFX;;;BU)`, "Users fails");
  no(`D:P(A;OICI;FA;;;${ME})(A;OICI;FA;;;WD)`, "Everyone fails");
  no(`D:P(A;OICI;FA;;;${ME})(A;OICI;FA;;;${OTHER})`, "another person's SID fails");
  no(`D:P(A;OICI;FA;;;${ME})(A;OICI;FA;;;CO)`, "Creator Owner fails");
  no(`D:P(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)`, "a folder the person cannot open fails");
  no(`D:P(A;OICI;FRFX;;;${ME})(A;OICI;FA;;;SY)`, "a folder the person has only read access to fails");
  no(`D:P(A;OICI;FA;;;${ME})(D;OICI;FA;;;${OTHER})`, "a deny entry fails (only allow entries are expected)");
  no(`D:P(XA;OICI;FA;;;${ME};(@User.x==1))`, "a conditional entry fails");
  no(`D:P`, "an empty DACL fails");
  no(`D:PAI(A;OICI;FA;;;BA)(A;OICI;FA;;;SY)(A;OICI;FA;;;${ME})`, "a different person fails", OTHER);
  no(`D:PAI(A;OICI;FA;;;BA)(A;OICI;FA;;;SY)(A;OICI;FA;;;${ME})`, "an invalid person SID fails", "S-1-1-0");
}
{
  const bad = (text: string, what: string) => ok(!isPersonOnlySddl(text, ME), what);
  bad("", "empty output fails");
  bad("acltry\r\n", "a name and no DACL fails");
  bad("Successfully processed 0 files; Failed processing 1 files\r\n", "a tool's message instead of a DACL fails");
  bad(`acltry\r\nD:P(A;OICI;FA;;;${ME}`, "an unclosed entry fails");
  bad(`acltry\r\nD:P(A;OICI;FA;;;${ME})garbage`, "text after the entries fails");
  bad(`acltry\r\nD:P(A;OICI;FA;;;${ME}(A;OICI;FA;;;SY)`, "a nested parenthesis fails");
  bad(`acltry\r\nD:P(A;OICI;FA;;)`, "an entry with too few fields fails");
  bad(`acltry\r\nS:P(A;OICI;FA;;;${ME})`, "no DACL (a system ACL only) fails");
  bad(`acltry\r\nD:P(A;OICI;FA;;;${ME})\r\nD:P(A;OICI;FA;;;${ME})`, "two DACLs fail");
}

/* ---------- The person's SID from whoami /user /fo csv /nh ---------- */
{
  ok(parseWhoamiSid(`"desktop-test\\someone","${ME}"\r\n`) === ME, "the SID is the second field of whoami's line");
  const entra = "S-1-12-1-1111111111-2222222222-3333333333-4444444444";
  ok(parseWhoamiSid(`"azuread\\someone","${entra}"`) === entra, "an Entra-only account's SID (S-1-12-1-…) is accepted");
  ok(parseWhoamiSid(`"desktop-test\\someone","S-1-5-18"`) === null, "the system's SID is not a person's");
  ok(parseWhoamiSid(`"desktop-test\\someone","S-1-5-21-1,S-1-5-21-2"`) === null, "an odd SID field is refused");
  ok(parseWhoamiSid("INFO: nothing") === null && parseWhoamiSid("") === null, "text that is not CSV is refused");
  ok(parseWhoamiSid(`"a","S-1-5-21-1-2-3"; rm -rf`) === null, "a SID with anything after it is refused");
}

/* ---------- macOS: mode, owner, no symlink (from lstat) ---------- */
{
  const dir = { isDirectory: true, isSymbolicLink: false, uid: 501, mode: 0o40700 };
  ok(macFolderOk(dir, 501), "a folder with mode 0700 owned by the person passes");
  ok(!macFolderOk({ ...dir, mode: 0o40755 }, 501), "group and other read access fails");
  ok(!macFolderOk({ ...dir, mode: 0o40750 }, 501), "group access fails");
  ok(!macFolderOk({ ...dir, mode: 0o40707 }, 501), "other access fails");
  ok(!macFolderOk({ ...dir, mode: 0o40701 }, 501), "other execute alone fails");
  ok(!macFolderOk(dir, 502), "a folder another user owns fails");
  ok(!macFolderOk({ ...dir, uid: 0 }, 501), "a folder root owns fails: the person must");
  ok(!macFolderOk({ ...dir, isSymbolicLink: true, isDirectory: false, mode: 0o120755 }, 501), "a symlink fails, wherever it points");
  ok(!macFolderOk({ ...dir, isSymbolicLink: true }, 501), "a link that also reads as a folder fails");
  ok(!macFolderOk({ ...dir, isDirectory: false, mode: 0o100600 }, 501), "a file in the folder's place fails");
}

/* ---------- A start, over a fake disk and fake Windows tools ---------- */
const WIN_HOME = "C:\\Users\\Someone";
const WIN_ENV = { LOCALAPPDATA: "C:\\Users\\Someone\\AppData\\Local" };
const WIN_DIR = "C:\\Users\\Someone\\AppData\\Local\\Mordecai\\OnThisComputer";
const MAC_HOME = "/Users/someone";
const MAC_DIR = "/Users/someone/Library/Application Support/Mordecai/OnThisComputer";
const GOOD_DACL = `D:PAI(A;OICI;FA;;;BA)(A;OICI;FA;;;SY)(A;OICI;FA;;;${ME})`;
const LOOSE_DACL = `D:AI(A;OICI;FA;;;BA)(A;OICI;FA;;;SY)(A;OICI;FA;;;${ME})(A;OICI;FRFX;;;AU)`;

interface Fake {
  ports: DataDirPorts;
  calls: string[];
  dirs: Map<string, FolderStat>;
  files: Map<string, Uint8Array>;
  /** Overrides: what a tool answers instead of the working fake. */
  tool: { whoami?: { code: number; out: string } | "throws"; grant?: { code: number } | "throws"; save?: { code: number; dacl?: string; raw?: Uint8Array } | "throws" };
  /** The DACL the fake folder has now. */
  dacl: string;
}
const utf16 = (s: string) => new Uint8Array(Buffer.from(s, "utf16le"));
function fake(over: Partial<DataDirPorts> & { existing?: { path: string; stat: FolderStat; dacl?: string } } = {}): Fake {
  const f: Fake = { calls: [], dirs: new Map(), files: new Map(), tool: {}, dacl: LOOSE_DACL, ports: undefined as never };
  if (over.existing) {
    f.dirs.set(over.existing.path, over.existing.stat);
    if (over.existing.dacl) f.dacl = over.existing.dacl;
  }
  f.ports = {
    platform: "win32",
    env: WIN_ENV,
    home: WIN_HOME,
    uid: null,
    async runTool(tool, args, cwd) {
      f.calls.push(`${tool} ${args.join(" ")} @${cwd}`);
      if (tool === "whoami") {
        if (f.tool.whoami === "throws") throw new Error("spawn failed");
        const w = f.tool.whoami ?? { code: 0, out: `"host\\someone","${ME}"\r\n` };
        return { code: w.code, stdout: new Uint8Array(Buffer.from(w.out)) };
      }
      if (args.includes("/inheritance:r")) {
        if (f.tool.grant === "throws") throw new Error("spawn failed");
        if (f.tool.grant && f.tool.grant.code !== 0) return { code: f.tool.grant.code, stdout: new Uint8Array() };
        f.dacl = GOOD_DACL;
        return { code: 0, stdout: new Uint8Array(Buffer.from("Successfully processed 1 files; Failed processing 0 files")) };
      }
      if (f.tool.save === "throws") throw new Error("spawn failed");
      if (f.tool.save && f.tool.save.code !== 0) return { code: f.tool.save.code, stdout: new Uint8Array() };
      f.files.set(args[2]!, f.tool.save?.raw ?? utf16(`OnThisComputer\r\n${f.tool.save?.dacl ?? f.dacl}\r\n`));
      return { code: 0, stdout: new Uint8Array() };
    },
    fs: {
      lstat: (p) => f.dirs.get(p) ?? null,
      mkdir: (p, mode) => void (f.calls.push(`mkdir ${p} ${mode.toString(8)}`), f.dirs.set(p, { isDirectory: true, isSymbolicLink: false, uid: f.ports.uid ?? 0, mode: 0o40000 | (mode & ~0o022) })),
      chmod: (p, mode) => void (f.calls.push(`chmod ${p} ${mode.toString(8)}`), f.dirs.set(p, { ...f.dirs.get(p)!, mode: 0o40000 | mode })),
      readFile: (p) => {
        const b = f.files.get(p);
        if (!b) throw new Error("ENOENT");
        return b;
      },
      rm: (p) => void (f.calls.push(`rm ${p}`), f.files.delete(p)),
    },
    ...over,
  };
  return f;
}
const folder: FolderStat = { isDirectory: true, isSymbolicLink: false, uid: 0, mode: 0o40777 };

ok(DATA_DIR_EXIT === 4, "a failed folder check exits with code 4");
{
  const f = fake();
  const r = await prepareDataDir(f.ports);
  ok(r.ok && r.dir === WIN_DIR, "Windows: the folder is Mordecai\\OnThisComputer under the person's local application data");
  ok(
    f.calls.join("\n") ===
      [
        `mkdir ${WIN_DIR} 700`,
        `whoami /user /fo csv /nh @${WIN_DIR}`,
        `icacls ${WIN_DIR} /inheritance:r /grant:r *${ME}:(OI)(CI)F *S-1-5-18:(OI)(CI)F *S-1-5-32-544:(OI)(CI)F /q @${WIN_DIR}`,
        `icacls ${WIN_DIR} /save ${WIN_DIR}\\acl-check.txt /q @${WIN_DIR}`,
        `rm ${WIN_DIR}\\acl-check.txt`,
      ].join("\n"),
    "Windows, first start: make the folder, ask whoami, remove inheritance and grant the person, the system and administrators, then check the saved permissions and delete the check file",
  );
}
{
  const f = fake({ existing: { path: WIN_DIR, stat: folder, dacl: GOOD_DACL } });
  const r = await prepareDataDir(f.ports);
  ok(r.ok && !f.calls.some((c) => c.includes("/grant") || c.startsWith("mkdir")), "Windows, a later start: the folder is only checked, never changed");
  ok(f.calls.some((c) => c.includes("/save")), "Windows, a later start: the check runs");
}
{
  const f = fake({ existing: { path: WIN_DIR, stat: folder, dacl: LOOSE_DACL } });
  const r = await prepareDataDir(f.ports);
  ok(!r.ok && r.sentence === FOLDER_OPEN_SENTENCE, "Windows: a loosened folder ends the start with the sentence to ask IT to reinstall");
  ok(!f.calls.some((c) => c.includes("/grant")), "Windows: a loosened folder is not quietly tightened");
  ok(f.files.size === 0, "Windows: the check file is deleted even when the check fails");
}
{
  const existing = { path: WIN_DIR, stat: folder, dacl: GOOD_DACL };
  const bad = async (what: string, setup: (f: Fake) => void, withFolder = true) => {
    const f = fake(withFolder ? { existing } : {});
    setup(f);
    const r = await prepareDataDir(f.ports);
    ok(!r.ok && r.sentence === FOLDER_OPEN_SENTENCE, `Windows: ${what} ends the start with the same sentence`);
    ok(f.files.size === 0, `Windows: ${what}: no check file is left`);
  };
  await bad("a failing whoami", (f) => (f.tool.whoami = { code: 1, out: "" }));
  await bad("a whoami that cannot start", (f) => (f.tool.whoami = "throws"));
  await bad("whoami's output with no SID", (f) => (f.tool.whoami = { code: 0, out: "ERROR: Access is denied." }));
  await bad("a failing icacls save", (f) => (f.tool.save = { code: 5 }));
  await bad("an icacls that cannot start", (f) => (f.tool.save = "throws"));
  await bad("an unreadable save file", (f) => (f.tool.save = { code: 0, raw: new Uint8Array([0xff, 0xfe, 0x00]) }));
  await bad("saved text that is not a DACL", (f) => (f.tool.save = { code: 0, dacl: "Successfully processed 0 files; Failed processing 1 files" }));
  await bad("a save file in the wrong place", (f) => { const r = f.ports.fs.readFile; f.ports.fs.readFile = (p) => r(p + ".missing"); });
  await bad("another person's SID in the permissions", (f) => (f.tool.save = { code: 0, dacl: GOOD_DACL.replace(ME, "S-1-5-21-9-9-9") }));
  await bad("a junction or link made in the folder's place", (f) => (f.ports.fs.mkdir = (p) => void f.dirs.set(p, { ...folder, isSymbolicLink: true })), false);
  await bad("a junction or link already in the folder's place", (f) => f.dirs.set(WIN_DIR, { ...folder, isSymbolicLink: true }));
  await bad("a failing icacls grant", (f) => (f.tool.grant = { code: 5 }), false);
  await bad("an icacls grant that cannot start", (f) => (f.tool.grant = "throws"), false);
  await bad("a folder that is not there after it was made", (f) => (f.ports.fs.mkdir = () => {}), false);
}
{
  const r = await prepareDataDir(fake({ env: {} }).ports);
  ok(!r.ok && r.sentence === FOLDER_PLACE_SENTENCE, "Windows: with no local application-data folder there is no place for the settings");
  const empty = await prepareDataDir(fake({ env: { LOCALAPPDATA: "" } }).ports);
  ok(!empty.ok && empty.sentence === FOLDER_PLACE_SENTENCE, "Windows: an empty local application-data value counts as none");
  const relative = await prepareDataDir(fake({ env: { LOCALAPPDATA: "AppData\\Local" } }).ports);
  ok(!relative.ok && relative.sentence === FOLDER_PLACE_SENTENCE, "Windows: a relative local application-data path is refused");
}
{
  const other = fake({ platform: "linux" });
  const r = await prepareDataDir(other.ports);
  ok(!r.ok && r.sentence === FOLDER_UNSUPPORTED_SENTENCE && other.calls.length === 0, "another system: Windows and macOS only, nothing touched");
}
{
  const f = fake({ platform: "darwin", env: {}, home: MAC_HOME, uid: 501 });
  const r = await prepareDataDir(f.ports);
  ok(r.ok && r.dir === MAC_DIR, "macOS: the folder is Mordecai/OnThisComputer under Application Support in the person's Library");
  ok(f.calls.join("|") === `mkdir ${MAC_DIR} 700|chmod ${MAC_DIR} 700`, "macOS, first start: made with mode 0700, then set to 0700 whatever the umask said");
}
{
  const dir = { isDirectory: true, isSymbolicLink: false, uid: 501, mode: 0o40700 };
  const start = (stat: FolderStat, uid: number | null = 501) => prepareDataDir(fake({ platform: "darwin", env: {}, home: MAC_HOME, uid, existing: { path: MAC_DIR, stat } }).ports);
  ok((await start(dir)).ok, "macOS, a later start: a 0700 folder the person owns passes with no change");
  const loose = await start({ ...dir, mode: 0o40755 });
  ok(!loose.ok && loose.sentence === FOLDER_OPEN_SENTENCE, "macOS: a loosened folder ends the start with the sentence");
  ok(!(await start({ ...dir, uid: 502 })).ok, "macOS: a folder another user owns ends the start");
  ok(!(await start({ ...dir, isSymbolicLink: true, isDirectory: false })).ok, "macOS: a symlink ends the start");
  ok(!(await start(dir, null)).ok, "macOS: with no user id the owner cannot be checked, so the start ends");
}

/* ---------- Windows' tools by their full path ---------- */
{
  ok(windowsToolPath({ SystemRoot: "C:\\Windows" }, "icacls") === "C:\\Windows\\System32\\icacls.exe", "icacls is run from the System32 folder");
  ok(windowsToolPath({ SystemRoot: "D:\\WinNT" }, "whoami") === "D:\\WinNT\\System32\\whoami.exe", "whoami is run from the system folder the computer names");
  ok(windowsToolPath({ windir: "C:\\Windows" }, "whoami") === "C:\\Windows\\System32\\whoami.exe" && windowsToolPath({}, "icacls") === "C:\\Windows\\System32\\icacls.exe", "windir, then C:\\Windows, stand in when SystemRoot is missing: never a bare name");
}

console.log(`local-data-dir: ${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
