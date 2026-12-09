// The Skin registry (src/lib/skins/index.ts) under plain node, for the checks that run outside the app's
// build: the wording check, the e2e runner and the e2e smoke. It bundles the registry with esbuild from
// node_modules when it's asked, so every check reads the Skins the app is built with, never a copy of their
// words. The logic suites are built with esbuild already and import the registry directly.
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/**
 * The registry's exports: `SKINS` (every built-in Skin, in order), `PLAIN` (the plain Skin) and `START_SKIN`
 * (the one the app starts on). `entry` is another registry to read (the wording self-test's); `@/` always
 * names this repo's src/.
 */
export async function loadSkins(entry = path.join(REPO, "src/lib/skins/index.ts")) {
  const esbuild = createRequire(path.join(REPO, "package.json"))("esbuild");
  const { outputFiles } = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: "esm",
    platform: "neutral",
    alias: { "@": path.join(REPO, "src") },
    logLevel: "silent",
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString("base64")}`);
}
