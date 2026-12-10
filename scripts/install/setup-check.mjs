// The installers' three checks that read files or JSON, which bash 3.2 on a Mac can't do: whether the setup
// folder holds the right one of Microsoft's setup tools, whether the generated folder fits package.json, and
// whether `ms auth status --json` says someone is signed in.
// install-windows.ps1 and install-mac.sh run it with node; install-windows.mjs imports it. The installer lint
// (tests/lint/installer.mjs) runs the same functions on the repository and proves them on fixtures.
//
//   node scripts/install/setup-check.mjs tool <setup folder> <package spec>
//     0  the setup folder holds that tool
//     1  it doesn't: install it. A different tool found there has been removed (only its node_modules,
//        package.json and package-lock.json; the installer's own files beside them stay).
//     2  a different tool is there and couldn't be removed
//   node scripts/install/setup-check.mjs sdk <app folder>
//     First converts the generated folder's imports of an SDK Microsoft renamed (SDK_RENAMES) when package.json
//     lists the new name and not the old one, and says so. An update keeps generated/, so a copy connected by an
//     earlier setup tool still imports the old name. Then:
//     0  every Microsoft package the generated folder imports is one package.json depends on
//     1  it isn't: each such import is printed (only a fresh start gets past that)
//     2  a file couldn't be written (in use, or read-only): the conversion is safe to run again
//   <ms auth status --json> | node scripts/install/setup-check.mjs auth
//     0  signed in, or the text doesn't say (the tool's own exit code decides then)
//     1  the tool says nobody is signed in. Microsoft's cmr-cli 1.1.0 exits 0 either way and says it in this JSON;
//        an earlier tool exited 1 when signed out.
//   node scripts/install/setup-check.mjs gestalt <app folder>
//     0  gestalt.config.json names the organization's agent (a schema name, the rule in src/lib/gestalt.ts)
//     1  it doesn't: the file is missing, empty or garbled. Ask Gestalt stays off until it is filled in and the app
//        is published again, whether or not Copilot Studio is connected.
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

/**
 * Microsoft's renames of the SDK: old name -> new name. The same modules under a new name (November 2026: the
 * /data client the generated code imports is the same code, docs/adr/0014), so an import of the old name in
 * generated/ is rewritten to the new one. Nothing else in the file changes.
 */
export const SDK_RENAMES = {
  "@microsoft/managed-apps": "@microsoft/cmr-apps",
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

// Every package package.json names, in any dependency list.
function declaredPackages(appDir) {
  const manifest = readJson(path.join(appDir, "package.json")) ?? {};
  return new Set(
    ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"].flatMap((k) => Object.keys(manifest[k] ?? {})),
  );
}

// The source files in the app's generated folder (none when there is no such folder), each as { full, rel }.
function generatedSources(appDir) {
  const found = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(c|m)?(j|t)sx?$/.test(entry.name)) found.push({ full, rel: path.relative(appDir, full).split(path.sep).join("/") });
    }
  };
  const generated = path.join(appDir, "generated");
  if (fs.existsSync(generated)) walk(generated);
  return found;
}

/**
 * Every import in the app's generated folder of a Microsoft package that package.json doesn't depend on, as
 * { file (relative to the app folder, with forward slashes), pkg }. Empty when there is no generated folder.
 */
export function foreignSdkImports(appDir) {
  const declared = declaredPackages(appDir);
  const hits = [];
  for (const { full, rel } of generatedSources(appDir)) {
    for (const pkg of microsoftImports(fs.readFileSync(full, "utf8"))) if (!declared.has(pkg)) hits.push({ file: rel, pkg });
  }
  return hits;
}

/** The renames that apply to this app: { from, to } for each SDK_RENAMES entry whose new name package.json lists and old name it doesn't. */
export function sdkRenamesFor(appDir) {
  const declared = declaredPackages(appDir);
  return Object.entries(SDK_RENAMES)
    .filter(([from, to]) => declared.has(to) && !declared.has(from))
    .map(([from, to]) => ({ from, to }));
}

/** The text with each import of `from` (the package or a subpath of it) importing `to` instead. */
export function renameImports(text, from, to) {
  const escaped = from.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  const specifier = new RegExp(String.raw`(\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)(['"])${escaped}(?=['"/])`, "g");
  return String(text).replace(specifier, (_, lead, quote) => `${lead}${quote}${to}`);
}

/** Writes a file by writing a new one beside it and renaming that over it, so a failure never leaves half a file. */
export function writeFileWhole(file, text) {
  const staged = `${file}.mordecai-new`;
  try {
    fs.writeFileSync(staged, text);
    fs.renameSync(staged, file);
  } catch (error) {
    fs.rmSync(staged, { force: true });
    throw error;
  }
}

/**
 * Rewrites the generated folder's imports of a renamed SDK (sdkRenamesFor) to its new name. Returns
 * [{ from, to, files }] for each rename that changed at least one file (files relative, with forward slashes).
 * Every file is read and rewritten in memory first, so one that can't be read changes nothing. A write that
 * fails throws: the files before it are converted and the rest aren't, and a second run finishes the rest.
 * `write` is how a file is written (writeFileWhole; a test passes one that fails).
 */
export function convertSdkImports(appDir, write = writeFileWhole) {
  const planned = [];
  for (const { from, to } of sdkRenamesFor(appDir)) {
    const changes = [];
    for (const { full, rel } of generatedSources(appDir)) {
      const text = fs.readFileSync(full, "utf8");
      const next = renameImports(text, from, to);
      if (next !== text) changes.push({ full, rel, next });
    }
    if (changes.length) planned.push({ from, to, changes });
  }
  const done = [];
  for (const { from, to, changes } of planned) {
    const files = [];
    for (const { full, rel, next } of changes) {
      write(full, next);
      files.push(rel);
    }
    done.push({ from, to, files });
  }
  return done;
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

/**
 * Gets the app's generated folder ready to build against package.json: converts the imports of a renamed SDK
 * (convertSdkImports, told to `say`), then checks every Microsoft import is a package package.json lists. Each
 * one that isn't goes to `say`. "fits": ready to build. "foreign": it imports a package package.json doesn't
 * list, which only a fresh start fixes. "stuck": a file couldn't be written (`say` was told why); running the
 * installer again converts the rest.
 */
export function prepareSdk(appDir, say = console.log, write = writeFileWhole) {
  try {
    for (const c of convertSdkImports(appDir, write)) {
      const n = c.files.length;
      say(`The connector code in the generated folder was written for ${c.from}, which Microsoft renamed ${c.to}. Converted ${n} file${n === 1 ? "" : "s"} to the new name.`);
    }
  } catch (error) {
    say(error instanceof Error ? error.message : String(error));
    return "stuck";
  }
  const hits = foreignSdkImports(appDir);
  for (const h of hits) say(`${h.file} imports ${h.pkg}, which package.json doesn't list.`);
  return hits.length === 0 ? "fits" : "foreign";
}

/**
 * Whether the text `ms auth status --json` printed says nobody is signed in: a line that is a JSON object with
 * "signedIn": false. Text that says nothing of the kind (an earlier tool, a warning, nothing) is not "signed out".
 */
export function signedOut(text) {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("{"))
    .some((line) => {
      try {
        return JSON.parse(line)?.signedIn === false;
      } catch {
        return false;
      }
    });
}

/**
 * Does this copy's gestalt.config.json name an agent? The same test as readGestaltSettings in src/lib/gestalt.ts (a schema
 * name of letters, digits and underscores); tests/lint/installer.mjs runs both on the same cases.
 */
export function gestaltNamed(appDir) {
  try {
    const schema = JSON.parse(fs.readFileSync(path.join(appDir, "gestalt.config.json"), "utf8"))?.schema;
    return typeof schema === "string" && /^[A-Za-z0-9_]{1,128}$/.test(schema.trim());
  } catch {
    return false;
  }
}

// What was piped in; nothing when there is no input to read.
function readStdin() {
  try {
    return fs.readFileSync(0, "utf8");
  } catch {
    return "";
  }
}

function main([command, folder, spec]) {
  if (command === "tool" && folder && spec) return { ready: 0, install: 1, stuck: 2 }[prepareTool(folder, spec)];
  if (command === "sdk" && folder) return { fits: 0, foreign: 1, stuck: 2 }[prepareSdk(folder)];
  if (command === "auth") return signedOut(readStdin()) ? 1 : 0;
  if (command === "gestalt" && folder) return gestaltNamed(folder) ? 0 : 1;
  console.log("Usage: node setup-check.mjs tool <setup folder> <package spec> | sdk <app folder> | auth (reads ms auth status --json) | gestalt <app folder>");
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
