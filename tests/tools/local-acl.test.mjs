// The On this computer program's data folder against the real Windows permission tool (local/src/data-dir-node.ts,
// docs/specs/local-route.md section 8), on a temp folder and nothing else: made protected (inheritance removed, the
// person, the system and administrators only), checked on a later start, the running program's record written into it
// as the release entry writes it, then loosened two ways, and each time the check fails with the sentence to ask IT to
// reinstall. Windows only; elsewhere it prints its skip line and passes.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CONTROL_KEY_BYTES, readRecord, RECORD_FILE, recordText } from "../../local/src/control.ts";
import { FOLDER_OPEN_SENTENCE, prepareDataDir } from "../../local/src/data-dir.ts";
import { nodeDataDirPorts, windowsToolPath, writeRecordFile } from "../../local/src/data-dir-node.ts";

if (process.platform !== "win32") {
  console.log("skip: local-acl needs Windows (the real icacls); nothing was run");
  process.exit(0);
}

let fails = 0;
let checks = 0;
const ok = (c, what) => {
  checks++;
  if (!c) {
    fails++;
    console.log("✗", what);
  }
};

const icacls = (...args) => execFileSync(windowsToolPath(process.env, "icacls"), args, { windowsHide: true, encoding: "utf8" });

const base = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-local-acl-"));
try {
  const ports = nodeDataDirPorts({ env: { ...process.env, LOCALAPPDATA: base } });
  const dir = path.join(base, "Mordecai", "OnThisComputer");

  const first = await prepareDataDir(ports);
  ok(first.ok && first.dir === dir, "a first start makes Mordecai\\OnThisComputer under the local application-data folder");
  const shown = icacls(dir);
  ok(!/\(I\)/.test(shown), "the folder inherits nothing");
  ok(!/Everyone|BUILTIN\\Users|Authenticated Users/i.test(shown), "no broad group is on the folder");
  ok(/NT AUTHORITY\\SYSTEM:\(OI\)\(CI\)\(F\)/.test(shown) && /BUILTIN\\Administrators:\(OI\)\(CI\)\(F\)/.test(shown), "the system and administrators have full control");
  ok(!fs.existsSync(path.join(dir, "acl-check.txt")), "the check leaves no file behind");

  const again = await prepareDataDir(ports);
  ok(again.ok, "a later start checks the same folder and passes");

  const record = (port) => recordText({ pid: process.pid, port, key: new Uint8Array(CONTROL_KEY_BYTES).fill(7) });
  writeRecordFile(dir, record(47821));
  writeRecordFile(dir, record(47822));
  const read = readRecord(fs.readFileSync(path.join(dir, RECORD_FILE), "utf8"));
  ok(read?.pid === process.pid && read.port === 47822, `the program's record is written into the folder, a second write replacing the first (${read?.port})`);
  ok(fs.readdirSync(dir).every((f) => !f.endsWith(".tmp")), "no temp file of the record is left behind");
  const recordShown = icacls(path.join(dir, RECORD_FILE));
  ok(!/Everyone|BUILTIN\\Users|Authenticated Users/i.test(recordShown) && /NT AUTHORITY\\SYSTEM:\(I\)\(F\)/.test(recordShown), "the record carries the folder's protection and nothing broader");

  icacls(dir, "/grant", "*S-1-5-32-545:(OI)(CI)R", "/q"); // BUILTIN\Users: read
  const loosened = await prepareDataDir(ports);
  ok(!loosened.ok && loosened.sentence === FOLDER_OPEN_SENTENCE, "a read entry for Users added: the check fails with the reinstall sentence");
  ok(!fs.existsSync(path.join(dir, "acl-check.txt")), "a failed check leaves no file behind either");

  icacls(dir, "/remove", "*S-1-5-32-545", "/q");
  ok((await prepareDataDir(ports)).ok, "with that entry removed the check passes again");

  icacls(dir, "/inheritance:e", "/q"); // inherit from the parent again
  const inheriting = await prepareDataDir(ports);
  ok(!inheriting.ok && inheriting.sentence === FOLDER_OPEN_SENTENCE, "inheritance turned back on: the check fails with the reinstall sentence");
} finally {
  fs.rmSync(base, { recursive: true, force: true });
}

console.log(`local-acl: ${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
