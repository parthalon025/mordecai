// Lint for the On this computer program (local/), threat 10 of docs/specs/local-route.md: nothing a test needs can
// reach a release. Run by the gate:
//   node tests/lint/local-route.mjs
// Fails on, in local/ (its node_modules and dist aside, which have their own rules):
//   MORDECAI_LOCAL_TEST or MORDECAI_LOCAL_DATA_DIR; an import from tests/; a Graph host outside local/src/graph.ts;
//   a login host outside local/src/msal-tokens.ts and local/src/config.ts; a runtime import of @azure/msal-node
//   outside local/main.ts; any import of @azure/msal-node-extensions; a Windows tool spawned by bare name (section 8);
//   a colour literal or bare length in local/pages/*.css outside its :root token block (4.4);
// in local/package.json and local/package-lock.json: a version that is not exact, no lockfile while there are
//   dependencies, a locked package with an install script outside INSTALL_SCRIPTS_ALLOWED (threat 13);
// in local/dist, when built: MORDECAI_LOCAL_TEST anywhere in it;
// in local/node_modules, when installed: a .node or .dll file other than msal-node-extensions' dpapi.node.
// Each rule is proven by tests/lint/local-route.test.mjs on sample files.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Locked packages allowed to carry an install script (they are installed with --ignore-scripts all the same). None yet. */
export const INSTALL_SCRIPTS_ALLOWED = [];
const NATIVE_ALLOWED = /^local\/node_modules\/@azure\/msal-node-extensions\/bin\/[a-z0-9]+\/dpapi\.node$/;
const GRAPH_HOST = /\b(?:dod-graph\.microsoft\.us|graph\.microsoft\.(?:com|us)|microsoftgraph\.chinacloudapi\.cn)\b/;
const LOGIN_HOST = /\blogin\.(?:microsoftonline\.(?:com|us)|partner\.microsoftonline\.cn|chinacloudapi\.cn)\b/;
const WINDOWS_TOOL = /\b(?:spawn|spawnSync|execFile|execFileSync|exec|execSync)\(\s*["'`](?:whoami|icacls|reg|rundll32|cmd|powershell|pwsh|explorer|wmic|takeown)(?:\.exe)?["'`]/i;
const SPECIFIERS = /\bimport\s+(type\s+)?(?:[^'"`;]*?\bfrom\s*)?["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)|\brequire\(\s*["']([^"']+)["']\s*\)|\bexport\s+(type\s+)?[^'"`;]*?\bfrom\s*["']([^"']+)["']/g;
const EXACT = /^\d+\.\d+\.\d+$/;

/** Each module a source imports: its specifier and whether the import is for types only. */
function imports(text) {
  return [...text.matchAll(SPECIFIERS)].map((m) => ({ spec: m[2] ?? m[3] ?? m[4] ?? m[6], typeOnly: !!(m[1] || m[5]) }));
}

/** A stylesheet's declarations outside its first :root block, without comments. */
function outsideRoot(css) {
  const code = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return code.replace(/:root\s*\{[^}]*\}/, "");
}

/**
 * The problems in a set of files, each named by its path from the repo root with forward slashes.
 * `files`: text of local/ sources (any depth, node_modules aside) and of local/dist when built;
 * `natives`: paths of .node and .dll files under local/node_modules.
 */
export function localRouteProblems({ files, natives = [] }) {
  const found = [];
  const add = (rel, what) => found.push(`${rel}: ${what}`);
  for (const [rel, text] of Object.entries(files)) {
    if (rel.startsWith("local/dist/")) {
      if (text.includes("MORDECAI_LOCAL_TEST")) add(rel, "the built app names MORDECAI_LOCAL_TEST");
      continue;
    }
    if (/\.(ts|mts|js|mjs|cjs)$/.test(rel)) {
      if (text.includes("MORDECAI_LOCAL_TEST")) add(rel, "MORDECAI_LOCAL_TEST belongs to tests/local only");
      if (text.includes("MORDECAI_LOCAL_DATA_DIR")) add(rel, "there is no data-folder override (threat 10)");
      if (GRAPH_HOST.test(text) && rel !== "local/src/graph.ts") add(rel, "a Graph host is named only in local/src/graph.ts");
      if (LOGIN_HOST.test(text) && rel !== "local/src/msal-tokens.ts" && rel !== "local/src/config.ts") add(rel, "a login host is named only in local/src/msal-tokens.ts and local/src/config.ts");
      if (WINDOWS_TOOL.test(text)) add(rel, "spawn a Windows tool by its System32 path, never by bare name (section 8)");
      for (const { spec, typeOnly } of imports(text)) {
        if (/(^|\/)tests\//.test(spec)) add(rel, `imports ${spec}: nothing in local/ imports from tests/`);
        if (spec === "@azure/msal-node-extensions" || spec.startsWith("@azure/msal-node-extensions/")) add(rel, "imports @azure/msal-node-extensions: only its dpapi.node is loaded, by path");
        if ((spec === "@azure/msal-node" || spec.startsWith("@azure/msal-node/")) && !typeOnly && rel !== "local/main.ts") add(rel, "a runtime import of @azure/msal-node belongs in local/main.ts only");
      }
    }
    if (/^local\/pages\/[^/]+\.css$/.test(rel)) {
      const rest = outsideRoot(text);
      if (/:[^;{}]*(?:#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\()/i.test(rest)) add(rel, "a colour outside the :root block: use the app's tokens");
      if (/:[^;{}]*(?<![\w-])\d*\.?\d+(?:px|rem|em)\b/.test(rest)) add(rel, "a bare length outside the :root block: use a --status-* token");
    }
  }
  const pkgText = files["local/package.json"];
  if (pkgText !== undefined) {
    const pkg = JSON.parse(pkgText);
    const deps = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.optionalDependencies };
    for (const [name, version] of Object.entries(deps)) if (!EXACT.test(String(version)) && !String(version).startsWith("file:")) add("local/package.json", `${name} ${version}: pin an exact version`);
    for (const [name, version] of Object.entries(pkg.overrides ?? {})) if (typeof version !== "string" || !(EXACT.test(version) || version.startsWith("file:"))) add("local/package.json", `override ${name}: pin an exact version or a file: stub`);
    const lockText = files["local/package-lock.json"];
    if (Object.keys(deps).length > 0 && lockText === undefined) add("local/package.json", "dependencies need local/package-lock.json");
    if (lockText !== undefined) {
      for (const [where, entry] of Object.entries(JSON.parse(lockText).packages ?? {})) {
        const name = where.replace(/^.*node_modules\//, "");
        if (entry?.hasInstallScript && !INSTALL_SCRIPTS_ALLOWED.includes(name)) add("local/package-lock.json", `${name} has an install script and is not in INSTALL_SCRIPTS_ALLOWED`);
      }
    }
  }
  for (const rel of natives) if (!NATIVE_ALLOWED.test(rel)) add(rel, "a native file other than msal-node-extensions' dpapi.node");
  return found;
}

/** The repo's local/ as localRouteProblems reads it. */
export function readLocal(repo) {
  const files = {};
  const natives = [];
  const rel = (f) => path.relative(repo, f).replaceAll("\\", "/");
  const walk = (dir, visit) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full, visit);
      else visit(full);
    }
  };
  const root = path.join(repo, "local");
  for (const e of fs.existsSync(root) ? fs.readdirSync(root, { withFileTypes: true }) : []) {
    const full = path.join(root, e.name);
    if (e.name === "node_modules") walk(full, (f) => /\.(node|dll)$/i.test(f) && natives.push(rel(f)));
    else if (e.name === "dist") walk(full, (f) => /\.(js|mjs|html)$/.test(f) && (files[rel(f)] = fs.readFileSync(f, "utf8")));
    else if (e.isDirectory()) walk(full, (f) => /\.(ts|mts|js|mjs|cjs|json|css|html)$/.test(f) && (files[rel(f)] = fs.readFileSync(f, "utf8")));
    else if (/\.(ts|mts|js|mjs|cjs|json|css|html)$/.test(e.name)) files[rel(full)] = fs.readFileSync(full, "utf8");
  }
  return { files, natives };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const local = readLocal(repo);
  const problems = localRouteProblems(local);
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log(`local-route lint ok (${Object.keys(local.files).length} files)`);
}
