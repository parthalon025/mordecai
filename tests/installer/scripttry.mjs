import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "st-"));
const seed = path.join(dir, "seed.txt");
fs.writeFileSync(seed, "yes\n");
const run = (name, cmd, args, stdio) => new Promise((resolve) => {
  const c = spawn(cmd, args, { stdio });
  let out = "";
  c.stdout?.on("data", (d) => (out += d));
  c.stderr?.on("data", (d) => (out += d));
  const t = setTimeout(() => { c.kill("SIGKILL"); }, 8000);
  c.on("close", (code) => { clearTimeout(t); console.log(`${name}: exit ${code}: ${JSON.stringify(out)}`); resolve(); });
});
const inner = "echo hi; test -t 0 && echo tty-in; test -t 1 && echo tty-out; sleep 2; read -r -p 'prompt: ' x; echo got-$x; read -r -p 'again: ' y; echo got2-$y";
await run("G regular file seeded", "/usr/bin/script", ["-q", "/dev/null", "/bin/bash", "-c", inner], [fs.openSync(seed, "r"), "pipe", "pipe"]);
await run("H python pty, pipe stdin", "python3", ["-c", "import pty,sys; sys.exit(pty.spawn(sys.argv[1:]) >> 8)", "/bin/bash", "-c", inner], ["pipe", "pipe", "pipe"]);
await run("I devnull", "/usr/bin/script", ["-q", "/dev/null", "/bin/bash", "-c", inner], ["ignore", "pipe", "pipe"]);
