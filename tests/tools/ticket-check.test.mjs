// node tests/tools/ticket-check.test.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const tool = path.join(path.dirname(fileURLToPath(import.meta.url)), "ticket-check.mjs");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ticket-check-"));
const w = (p, s) => { fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.writeFileSync(path.join(dir, p), s); };
w("root/tests/gen/raid-tree.ts", 'check("rule ids")');
w("root/tests/e2e/specs/a.mjs", 'await step("Raid builder: lock blocked", f)');
w("root/src/lib/x.ts", "");
w("out/s.png", "x".repeat(2000));
w("out/empty.png", "");
const env = { ...process.env, TICKET_CHECK_ROOT: path.join(dir, "root"), E2E_OUT: path.join(dir, "out") };
const good = `**Status:** done (x)
- [x] a (evidence: gen:raid-tree "rule ids")
- [x] b (evidence: e2e:"Raid builder: lock blocked")
- [x] c (evidence: file:src/lib/x.ts)
- [x] d (evidence: shot:s.png)
- [x] e (evidence: n/a — docs only)
`;
const cases = [
  ["all good with --run", good, true, 0],
  ["good without --run", good, false, 0],
  ["unchecked box", good + "- [ ] f\n", false, 1],
  ["status not done", good.replace("done", "ready-for-agent"), false, 1],
  ["missing evidence", good + "- [x] f\n", false, 1],
  ["n/a without reason", good + "- [x] f (evidence: n/a)\n", false, 1],
  ["missing file", good + "- [x] f (evidence: file:src/nope.ts)\n", true, 1],
  ["missing file ignored without --run", good + "- [x] f (evidence: file:src/nope.ts)\n", false, 0],
  ["gen text absent", good + '- [x] f (evidence: gen:raid-tree "zzz")\n', true, 1],
  ["gen suite absent", good + "- [x] f (evidence: gen:nope)\n", true, 1],
  ["e2e step absent", good + '- [x] f (evidence: e2e:"nope")\n', true, 1],
  ["shot empty", good + "- [x] g (evidence: shot:empty.png)\n", true, 1],
  ["shot absent", good + "- [x] f (evidence: shot:no.png)\n", true, 1],
];
let bad = 0;
for (const [name, body, runFlag, code] of cases) {
  const f = path.join(dir, "t.md");
  fs.writeFileSync(f, body);
  const r = spawnSync("node", [tool, f, ...(runFlag ? ["--run"] : [])], { env, encoding: "utf8" });
  const ok = r.status === code;
  if (!ok) { bad++; console.log(r.stdout + r.stderr); }
  console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
}
fs.rmSync(dir, { recursive: true, force: true });
console.log(bad ? `${bad} failed` : "all passed");
process.exit(bad ? 1 : 0);
