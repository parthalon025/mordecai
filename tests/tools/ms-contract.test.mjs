// The contract snapshot's parsers (scripts/ms-contract.mjs), which decide every option and value rule the harness's fake ms and
// the installer lint's ninth rule enforce. CI's contract job only shows two runs and the committed file agree; this shows the
// parsers read help text correctly: the committed snapshot's own help re-parses to exactly what it stores (no tool runs), and
// hand-made help texts hold the shapes that are easy to misread (a wrapped description, an optional value, an alias-only flag).
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseOptions, parseTypes, takesPositional, toolEnv } from "../../scripts/ms-contract.mjs";

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const contract = JSON.parse(fs.readFileSync(path.join(APP, "scripts", "install", "cli", "contract.json"), "utf8"));

let checked = 0;
for (const [commandPath, entry] of Object.entries(contract.commands)) {
  if (entry.missing) continue;
  if (entry.group) assert.deepEqual(parseTypes(entry.help), entry.types, `types of "ms ${commandPath}"`);
  else {
    assert.deepEqual(parseOptions(entry.help), entry.options, `options of "ms ${commandPath}"`);
    assert.equal(takesPositional(entry.help, commandPath), entry.positional, `positional arguments of "ms ${commandPath}"`);
  }
  checked++;
}
assert.ok(checked >= 5, `the snapshot has ${checked} command paths with help to re-parse`);

// A wrapped description, a required value, an optional value, an alias with no long name, a flag with no value.
const HELP = [
  "Usage: ms app share [options] <principal...>",
  "",
  "Share the app.",
  "",
  "Options:",
  "  -a, --access <level>   Who can do what, one of view",
  "                         or edit (default: view)",
  "  --note [message]       A note for the people",
  "  -q                     Say less",
  "  --no-browser           Don't open a browser",
  "  -h, --help             display help for command",
  "",
  "Footer: something else",
].join("\n");
assert.deepEqual(parseOptions(HELP), [
  { flags: "-a, --access <level>", long: "access", alias: "a", value: true },
  { flags: "--note [message]", long: "note", alias: "", value: "optional" },
  { flags: "-q", long: "", alias: "q", value: false },
  { flags: "--no-browser", long: "no-browser", alias: "", value: false },
  { flags: "-h, --help", long: "help", alias: "h", value: false },
]);
assert.deepEqual(parseOptions("Usage: ms deploy\n\nNo options here.\n"), []);
assert.equal(takesPositional(HELP, "app share"), true);
assert.equal(takesPositional("Usage: ms app deploy [options]\n", "app deploy"), false);
assert.equal(takesPositional("Usage: ms app clone [directory] [options]\n", "app clone"), true, "an optional positional argument ([directory]) is one too (#349)");
assert.equal(takesPositional("Usage: ms app add <type> [flags]\n", "app add"), false, "[flags] are the options, not a positional argument");
assert.equal(takesPositional("Usage: ms [options] [command]\n", ""), false, "the tool itself takes a command, not a positional argument");
assert.equal(takesPositional("Usage: ms app add [options] <type>\n", "app add"), false, "a group takes a type, not a positional argument");
assert.deepEqual(parseTypes("Usage: ms app add <type>\n\nTypes:\n  data-source   Add a connector\n  link create   Make a link\n\nOptions:\n  -h, --help\n"), ["data-source", "link create"]);
assert.deepEqual(parseTypes("Usage: ms app deploy\n"), []);

// The tool runs as on a Manager's computer, also inside a GitHub Actions job: CI=true makes it pick service-principal sign-in and
// answer `ms app add --help` with an error, so the maker drops CI along with the tool's own settings.
const env = toolEnv({ CI: "true", ci: "1", MS_CLI_USE_SP_AUTH: "true", FORCE_COLOR: "1", NODE_OPTIONS: "--x", PATH: "/bin" }, "/p");
for (const k of ["CI", "ci", "MS_CLI_USE_SP_AUTH", "FORCE_COLOR", "NODE_OPTIONS"]) assert.equal(env[k], undefined, `${k} reaches the tool`);
assert.equal(env.PATH, "/bin");
assert.equal(env.HOME, "/p");
assert.equal(env.USERPROFILE, "/p");
assert.equal(env.NO_COLOR, "1");

console.log(`ms-contract parsers: ok (${checked} command paths re-parsed from the snapshot)`);
