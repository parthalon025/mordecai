// Bug loop for report import: runs the app's real importReport on PDFs from disk.
// Usage: bash tests/gen/run.sh is for suites; run this with:
//   REPORTS="a.pdf b.pdf" bash tests/tools/run-import.sh
// Prints status and error class; red when a report that names itself All 34 does not yield 34 ranked themes (or Top 5 -> 5).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ingest } from "@/lib/ingest";

// A short hash of the theme order and section keys: compares runs without printing report content.
const fingerprint = (s: string) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 10);

let bad = 0;
for (const p of (process.env.REPORTS || "").split(/\s+/).filter(Boolean)) {
  const bytes = fs.readFileSync(p);
  const want = /ALL_34|All 34/i.test(p) ? 34 : /TOP_5/i.test(p) ? 5 : 0;
  const r = await ingest({ kind: "pdf", fileName: path.basename(p), bytes: new Uint8Array(bytes) });
  const ranks = r.themes.map((t) => t.rank).sort((a, b) => a - b);
  const okRanks = ranks.every((n, i) => n === i + 1);
  const pass = r.status === "complete" && (!want || r.themes.length === want) && okRanks;
  if (!pass) bad++;
  console.log(
    `${pass ? "GREEN" : "RED  "} ${path.basename(p)}: status=${r.status} class=${r.diagnostics.errorClass || "-"} pages=${r.pages} themes=${r.themes.length}/${want || "?"} ranksContiguous=${okRanks} sections=${Object.keys(r.sections).length} nameFound=${Boolean(r.name)} chosen=${r.diagnostics.chosen || "-"} fingerprint=${fingerprint(r.themes.map((t) => t.theme).join(",") + "|" + Object.keys(r.sections).sort().join(","))}`,
  );
}
process.exit(bad ? 1 : 0);
