// A stand-in for the `claude` CLI, for tests/tools/review-pr.test.mjs (REVIEW_CLAUDE_BIN points at this file).
// Records each call (arguments, stdin, working folder, environment) in $FAKE_CLAUDE_DIR/calls.jsonl, then
// answers with the nth entry of $FAKE_CLAUDE_DIR/responses.json (the last one repeats):
//   { stdout, stderr, code }  prints stdout (an object is printed as JSON), stderr, exits with code (default 0)
//   { hang: true }            never answers, so the caller's timeout has to kill it
// `auth status --json` (how the script learns whose account it runs as) is answered from $FAKE_CLAUDE_DIR/auth.json
// (default: signed in with no email) and is not recorded as a call.
import fs from "node:fs";
import path from "node:path";

const dir = process.env.FAKE_CLAUDE_DIR;
if (process.argv[2] === "auth") {
  const file = path.join(dir, "auth.json");
  process.stdout.write(fs.existsSync(file) ? fs.readFileSync(file, "utf8") : JSON.stringify({ loggedIn: true }));
  process.exit(0);
}
const stdin = await new Promise((resolve) => {
  const parts = [];
  process.stdin.on("data", (d) => parts.push(d));
  process.stdin.on("end", () => resolve(Buffer.concat(parts).toString("utf8")));
});
const log = path.join(dir, "calls.jsonl");
const n = fs.existsSync(log) ? fs.readFileSync(log, "utf8").split("\n").filter(Boolean).length : 0;
fs.appendFileSync(log, JSON.stringify({ args: process.argv.slice(2), stdin, cwd: process.cwd(), env: process.env, entries: fs.readdirSync(process.cwd()) }) + "\n");
const responses = JSON.parse(fs.readFileSync(path.join(dir, "responses.json"), "utf8"));
const r = responses[Math.min(n, responses.length - 1)];
if (r.hang) setInterval(() => {}, 1000);
else {
  process.stdout.write(typeof r.stdout === "string" ? r.stdout : JSON.stringify(r.stdout ?? {}));
  process.stderr.write(r.stderr || "");
  process.exit(r.code ?? 0);
}
