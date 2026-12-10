// The suite bundler: one esbuild pass over the logic suites, through esbuild's JavaScript interface.
// node tests/gen/bundle.mjs [--root=<checkout>] [--local] <outdir> <microsoft|test-company> <start|plain> <entry.ts...>
// Every entry is bundled with the same options (node platform, ESM with the .mjs extension, the app's tsconfig, the
// `@` and xlsx aliases, the company file in effect, the pinned clock, the company and Skin stubs and the import.meta.glob stub injected, the
// generated connector client kept external and pointed at the stub connector client, tests/gen/stub/generated.mjs,
// copied into <outdir>; a suite scripts and reads that one stand-in through tests/gen/lib/connectors.ts). esbuild comes from <checkout>'s own package file
// (tests/tools/esbuild.mjs; default: this checkout); its self-test (bundle.test.mjs) points it at a throwaway one.
// --local is the On this computer pass (docs/specs/local-route.md): the generated client is bundled for real, its SDK's data
// and telemetry modules aliased to the page stand-in in src/lib/local-route/, as vite.config.local.ts does for the local build.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { esbuildOrExit, REPO } from "../tools/esbuild.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const COMPANY_FILES = {
  microsoft: path.join(REPO, "docs/specs/companies/microsoft.company.json"),
  "test-company": path.join(REPO, "tests/fixtures/company/test-company.company.json"),
};
// The suites' sources import the generated connector client as "../../generated"; in the bundle that import is kept
// out and pointed at the stub beside it. Done while esbuild resolves (no rewrite of the written files, no sed).
// A suite's own import of the stub (tests/gen/lib/connectors.ts, to script it and read its call log) is pointed at the same
// file, so the suite and the app under test share one stand-in, not a second copy bundled into the suite.
const stubConnectorClient = {
  name: "stub-connector-client",
  setup(build) {
    build.onResolve({ filter: /^\.\.\/\.\.\/generated$|(^|\/)stub\/generated\.mjs$/ }, () => ({ path: "./generated.mjs", external: true }));
  },
};

/** The data SDK's two entries, under both of its package names, aliased to the On this computer stand-ins (the --local pass). */
const LOCAL_ROUTE = path.join(REPO, "src/lib/local-route");
const SDK_STAND_INS = Object.fromEntries(
  ["managed-apps", "cmr-apps"].flatMap((sdk) => [
    [`@microsoft/${sdk}/data`, path.join(LOCAL_ROUTE, "data-client.ts")],
    [`@microsoft/${sdk}/telemetry`, path.join(LOCAL_ROUTE, "telemetry.ts")],
  ]),
);

export async function bundleSuites({ out, company, skin, entries, root = REPO, local = false }) {
  if (!COMPANY_FILES[company]) throw new Error(`unknown company "${company}" (microsoft or test-company)`);
  const esbuild = esbuildOrExit(root);
  fs.mkdirSync(out, { recursive: true });
  if (!local) fs.copyFileSync(path.join(HERE, "stub/generated.mjs"), path.join(out, "generated.mjs"));
  await esbuild.build({
    entryPoints: entries.map((e) => path.resolve(e)),
    bundle: true,
    platform: "node",
    format: "esm",
    outdir: out,
    outExtension: { ".js": ".mjs" },
    logLevel: "error",
    tsconfig: path.join(REPO, "tsconfig.app.json"),
    alias: { "company-file-in-effect": COMPANY_FILES[company], "@": path.join(REPO, "src"), xlsx: "xlsx/xlsx.mjs", ...(local ? SDK_STAND_INS : {}) },
    inject: [path.join(HERE, "stub/clock.mjs"), path.join(HERE, "stub/company.ts"), path.join(HERE, "stub/skin.ts"), path.join(HERE, "stub/glob.mjs")],
    // Vite's import.meta.glob, which esbuild doesn't know, finds nothing here (tests/gen/stub/glob.mjs).
    define: { "process.env.GEN_COMPANY": JSON.stringify(company), "process.env.GEN_SKIN": JSON.stringify(skin), "import.meta.glob": "viteGlobStub" },
    plugins: local ? [] : [stubConnectorClient],
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let args = process.argv.slice(2), root = REPO, local = false;
  if (args[0]?.startsWith("--root=")) { root = args[0].slice("--root=".length); args = args.slice(1); }
  if (args[0] === "--local") { local = true; args = args.slice(1); }
  const [out, company, skin, ...entries] = args;
  if (!out || !company || !skin || !entries.length) {
    console.error("usage: node tests/gen/bundle.mjs [--root=<checkout>] [--local] <outdir> <microsoft|test-company> <start|plain> <entry...>");
    process.exit(2);
  }
  // esbuild has already printed its errors (logLevel "error"); exit without a stack trace.
  await bundleSuites({ out, company, skin, entries, root, local }).catch((e) => { if (!e?.errors) console.error(e?.message ?? e); process.exit(1); });
}
