// node tests/tools/default-out.test.mjs
// Pins the per-checkout default output folder: distinct roots differ, one root is stable, and the bash side (CLI) agrees with the node side.
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defaultOut } from "./default-out.mjs";

const tool = path.join(path.dirname(fileURLToPath(import.meta.url)), "default-out.mjs");
let bad = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) bad++; };
const tmp = path.resolve("/t");
const a = defaultOut("gen", path.resolve("/work/a"), tmp), b = defaultOut("gen", path.resolve("/work/b"), tmp);
check("different roots give different defaults", a !== b);
check("same root gives the same default", a === defaultOut("gen", path.resolve("/work/a"), tmp));
check("gen and e2e differ for one root", a !== defaultOut("e2e", path.resolve("/work/a"), tmp));
const builds = ["/work/a", "/work/b"].map((r) => defaultOut("build", path.resolve(r), tmp));
check("build differs from gen and e2e for one root", ![a, defaultOut("e2e", path.resolve("/work/a"), tmp)].includes(builds[0]));
check("build differs between roots", builds[0] !== builds[1]);
check("build name is mordecai-build-<8 hex>", /^mordecai-build-[0-9a-f]{8}$/.test(path.basename(builds[0])));
check("name is mordecai-<kind>-<8 hex>", /^mordecai-gen-[0-9a-f]{8}$/.test(path.basename(a)));
for (const kind of ["gen", "e2e", "build"]) {
  const cli = execFileSync("node", [tool, kind], { encoding: "utf8" }).trim();
  check(`bash side (CLI) agrees with node side for ${kind}`, path.resolve(cli) === path.resolve(defaultOut(kind)));
}
process.exit(bad ? 1 : 0);
