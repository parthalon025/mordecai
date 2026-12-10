// The On this computer program's data folder against the real Windows permission tool (local/src/data-dir-node.ts,
// docs/specs/local-route.md section 8), on a temp folder and nothing else: made protected (inheritance removed, the
// person, the system and administrators only), checked on a later start, then loosened two ways, and each time the
// check fails with the sentence to ask IT to reinstall. Windows only; elsewhere it prints its skip line and passes.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { FOLDER_OPEN_SENTENCE, prepareDataDir } from "../../local/src/data-dir.ts";
import { nodeDataDirPorts } from "../../local/src/data-dir-node.ts";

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

const system32 = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32");
const icacls = (...args) => execFileSync(path.join(system32, "icacls.exe"), args, { windowsHide: true, encoding: "utf8" });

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
