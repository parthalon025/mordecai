// Prints one version's release notes as Markdown, from src/lib/versions.ts, for its GitHub release
// (.github/workflows/release.yml cuts the release).
//   node scripts/release-notes.mjs 1.8.0
// The text is filled in the Plain Skin with no company file: the everyday words every company sees
// before its own company file is read. Fails when versions.ts has no release with that version.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const version = process.argv[2] || "";
if (!/^[0-9]+\.[0-9]+\.[0-9]+$/.test(version)) {
  console.error("Usage: node scripts/release-notes.mjs <version>, such as 1.8.0");
  process.exit(1);
}

// versions.ts fills its text from the Skin and the company file in use, so it runs bundled, as the
// logic suites do (tests/gen/run.sh), rather than read as text.
const entry = `
import { onSkin } from "@/lib/skin";
import { PLAIN } from "@/lib/skins";
import { RELEASES } from "@/lib/versions";
export const release = onSkin(PLAIN, () => {
  const r = RELEASES.find((x) => x.version === ${JSON.stringify(version)});
  return r && { name: r.name, summary: r.summary, items: r.items.map((i) => ({ title: i.title, text: i.text })) };
});
`;
const out = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-notes-"));
let release;
try {
  const file = path.join(out, "notes.mjs");
  await build({
    stdin: { contents: entry, resolveDir: APP, loader: "ts" },
    bundle: true,
    platform: "node",
    format: "esm",
    outfile: file,
    tsconfig: path.join(APP, "tsconfig.app.json"),
    alias: { "@": path.join(APP, "src") },
    logLevel: "error",
  });
  ({ release } = await import(pathToFileURL(file).href));
} finally {
  fs.rmSync(out, { recursive: true, force: true });
}
if (!release) {
  console.error(`src/lib/versions.ts has no release ${version}.`);
  process.exit(1);
}

const sentence = (s) => (/[.!?]$/.test(s) ? s : `${s}.`);
console.log(`**${sentence(release.name)}** ${release.summary}\n`);
for (const item of release.items) console.log(`- **${sentence(item.title)}** ${item.text}`);
