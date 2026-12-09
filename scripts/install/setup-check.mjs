// The installers' two checks that read package files, which bash 3.2 on a Mac can't do: whether the setup
// folder holds the right one of Microsoft's setup tools, and whether the generated folder fits package.json.
// install-windows.ps1 and install-mac.sh run it with node; install-windows.mjs imports it. The installer lint
// (tests/lint/installer.mjs) runs the same functions on the repository and proves them on fixtures.
//
//   node scripts/install/setup-check.mjs tool <setup folder> <package spec>
//     0  the setup folder holds that tool
//     1  it doesn't: install it. A different tool found there has been removed (only its node_modules,
//        package.json and package-lock.json; the installer's own files beside them stay).
//     2  a different tool is there and couldn't be removed
//   node scripts/install/setup-check.mjs sdk <app folder>
//     0  every Microsoft package the generated folder imports is one package.json depends on
//     1  it isn't: each such import is printed
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

/** Each SDK the app can depend on, and the setup tool whose code generator writes code for it. */
export const CODEGEN_PARTNER = {
  "@microsoft/managed-apps": "@microsoft/managed-apps-cli",
  "@microsoft/cmr-apps": "@microsoft/cmr-cli",
};

const NAME = /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i;
const EXACT = /^\d+\.\d+\.\d+(-[\w.-]+)?(\+[\w.-]+)?$/;
// The only files the installers put in the setup folder by installing the tool. Never anything else there.
const TOOL_FILES = ["node_modules", "package.json", "package-lock.json"];

/**
 * What an npm package spec names: { name, version } for a registry spec (version null unless it is exact:
 * a bare name, a range or a tag pins nothing), { file } for a package file or folder on this computer,
 * or null for anything else (a URL, a git spec).
 */
export function parseSpec(spec) {
  const s = String(spec ?? "").trim();
  const at = s.lastIndexOf("@");
  const [name, version] = at > 0 ? [s.slice(0, at), s.slice(at + 1)] : [s, ""];
  if (NAME.test(name)) return { name, version: EXACT.test(version) ? version : null };
  if (s && fs.existsSync(s)) return { file: s };
  return null;
}

// package/package.json out of an npm package file (a gzipped tar, as npm pack writes it).
function manifestInTarball(file) {
  const tar = gunzipSync(fs.readFileSync(file));
  for (let at = 0; at + 512 <= tar.length; ) {
    const header = tar.subarray(at, at + 512);
    if (header.every((b) => b === 0)) break;
    const text = (from, to) => header.subarray(from, to).toString("utf8").replace(/\0.*$/s, "");
    const name = [text(345, 500), text(0, 100)].filter(Boolean).join("/");
    const size = parseInt(text(124, 136).trim() || "0", 8);
    if (/^[^/]+\/package\.json$/.test(name)) return JSON.parse(tar.subarray(at + 512, at + 512 + size).toString("utf8"));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return null;
}

/**
 * The tool a spec asks for: { name, version } (version null when the spec pins none), read from the package
 * itself for a file or folder. null when it can't be told (a URL, a git spec, an unreadable file).
 */
export function wantedTool(spec) {
  const parsed = parseSpec(spec);
  if (!parsed || parsed.name) return parsed;
  try {
    const manifest = fs.statSync(parsed.file).isDirectory()
      ? JSON.parse(fs.readFileSync(path.join(parsed.file, "package.json"), "utf8"))
      : manifestInTarball(parsed.file);
    return manifest?.name ? { name: manifest.name, version: manifest.version ?? null } : null;
  } catch {
    return null;
  }
}

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
};
const described = (name, version) => (version ? `${name} ${version}` : name);

/**
 * What the setup folder holds against the tool wanted: { state: "ok" }, { state: "absent" } or
 * { state: "different", found } (found says what is there instead, in a few words). A tool that can't be told
 * from its spec (want null) is taken as it is.
 */
export function toolState(tools, want) {
  const manifest = readJson(path.join(tools, "package.json"));
  const deps = Object.keys(manifest?.dependencies ?? {});
  if (!manifest && !fs.existsSync(path.join(tools, "node_modules"))) return { state: "absent" };
  if (!want) return { state: "ok" };
  const installed = readJson(path.join(tools, "node_modules", ...want.name.split("/"), "package.json"));
  if (installed?.name === want.name && (!want.version || installed.version === want.version) && deps.every((d) => d === want.name)) {
    return { state: "ok" };
  }
  const found = deps.map((d) => described(d, readJson(path.join(tools, "node_modules", ...d.split("/"), "package.json"))?.version));
  if (!found.length && installed) found.push(described(installed.name, installed.version));
  return { state: "different", found: found.length ? found.join(", ") : "an unfinished install" };
}

/** Removes an installed tool from the setup folder: its node_modules, package.json and package-lock.json only. */
export function clearTool(tools) {
  for (const f of TOOL_FILES) fs.rmSync(path.join(tools, f), { recursive: true, force: true });
}

const IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"](@microsoft\/[^'"/]+)/g;
/** The Microsoft packages a source text imports, by package name (no subpath). */
export const microsoftImports = (text) => [...new Set([...String(text).matchAll(IMPORT)].map((m) => m[1]))];

/**
 * Every import in the app's generated folder of a Microsoft package that package.json doesn't depend on, as
 * { file (relative to the app folder, with forward slashes), pkg }. Empty when there is no generated folder.
 */
export function foreignSdkImports(appDir) {
  const manifest = readJson(path.join(appDir, "package.json")) ?? {};
  const declared = new Set(
    ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"].flatMap((k) => Object.keys(manifest[k] ?? {})),
  );
  const hits = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(c|m)?(j|t)sx?$/.test(entry.name)) {
        for (const pkg of microsoftImports(fs.readFileSync(full, "utf8"))) {
          if (!declared.has(pkg)) hits.push({ file: path.relative(appDir, full).split(path.sep).join("/"), pkg });
        }
      }
    }
  };
  const generated = path.join(appDir, "generated");
  if (fs.existsSync(generated)) walk(generated);
  return hits;
}

// ---- Run by the installers ----

/**
 * Gets the setup folder ready for the tool a spec asks for. "ready": it holds it. "install": the installer
 * must install it (a different tool found there was removed, and `say` was told). "stuck": that removal failed.
 */
export function prepareTool(tools, spec, say = console.log) {
  const want = wantedTool(spec);
  const now = toolState(tools, want);
  if (now.state === "ok") return "ready";
  if (now.state === "different") {
    say(`The setup folder holds ${now.found}; this version of Mordecai needs ${described(want.name, want.version)}. Replacing it.`);
    try {
      clearTool(tools);
    } catch (error) {
      say(error instanceof Error ? error.message : String(error));
      return "stuck";
    }
  }
  return "install";
}

/** Whether the app's generated folder fits package.json; each import that doesn't goes to `say`. */
export function sdkFits(appDir, say = console.log) {
  const hits = foreignSdkImports(appDir);
  for (const h of hits) say(`${h.file} imports ${h.pkg}, which package.json doesn't list.`);
  return hits.length === 0;
}

function main([command, folder, spec]) {
  if (command === "tool" && folder && spec) return { ready: 0, install: 1, stuck: 2 }[prepareTool(folder, spec)];
  if (command === "sdk" && folder) return sdkFits(folder) ? 0 : 1;
  console.log("Usage: node setup-check.mjs tool <setup folder> <package spec> | sdk <app folder>");
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
