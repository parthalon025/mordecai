// The documents the program serves and the text they show (docs/specs/local-route.md, sections 4.3-4.5): the shell
// rewrite (exactly one entry script under /mordecai/assets/), the exact CSP, boot.js's constants equal to the wire
// contract, every sentence of 4.5, and no Skin's own word and no "team" in any of them.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PLAIN, SKINS } from "@/lib/skins";
import { startProgram } from "../../local/src/program.ts";
import { BOOT_SCRIPT, CSP, launchDocument, noSessionDocument, rewriteShell, ShellError, STATUS_STYLES } from "../../local/src/shell.ts";
import * as WIRE from "../../local/src/wire.ts";
import { skinWordFinder } from "../wording/game-words.mjs";
import { createFakeTokens } from "../local/fake-tokens.ts";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const REPO = path.resolve(process.cwd(), "../..");
const BOOT = fs.readFileSync(path.join(REPO, "local/pages/boot.js"), "utf8");

/* ---------- The policy ---------- */
ok(
  CSP === "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://api.github.com; worker-src 'self' blob:; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
  "the CSP is exactly section 4.3's",
);
ok(!/unsafe-eval/.test(CSP) && !/script-src[^;]*unsafe-inline/.test(CSP), "no eval and no inline script");

/* ---------- The shell rewrite ---------- */
{
  const head = (scripts: string) => `<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n    ${scripts}\n    <link rel="modulepreload" crossorigin href="/mordecai/assets/vendor-Aa1.js">\n    <link rel="stylesheet" crossorigin href="/mordecai/assets/index-Bb2.css">\n  </head>\n  <body><div id="root"></div></body>\n</html>\n`;
  const entry = '<script type="module" crossorigin src="/mordecai/assets/index-Cc3_d-4.js"></script>';
  const shell = rewriteShell(head(entry));
  ok(shell.entry === "/mordecai/assets/index-Cc3_d-4.js", "the entry is found");
  ok(!shell.html.includes(entry) && shell.html.includes('<meta name="mordecai-entry" content="/mordecai/assets/index-Cc3_d-4.js">'), "the entry script becomes a mordecai-entry meta");
  ok(shell.html.includes(BOOT_SCRIPT) && shell.html.includes(STATUS_STYLES), "boot.js and status.css take its place");
  ok(shell.html.includes("modulepreload") && shell.html.includes("/mordecai/assets/index-Bb2.css"), "stylesheet and modulepreload links stay");
  ok(shell.styles.length === 1 && shell.styles[0]!.includes("index-Bb2.css"), "the app stylesheet is kept for the status documents");
  const refuses = (html: string, what: string) => {
    let thrown = false;
    try { rewriteShell(html); } catch (e) { thrown = e instanceof ShellError && e.message === "built app not found or not recognised"; }
    ok(thrown, what);
  };
  refuses(head(""), "no entry script: refused");
  refuses(head(entry + entry.replace("Cc3", "Dd5")), "two entry scripts: refused");
  refuses(head('<script type="module" crossorigin src="./assets/index-Cc3.js"></script>'), "an entry outside /mordecai/assets/ (the CMR build): refused");
  refuses(head('<script type="module" src="https://cdn.example/assets/index-Cc3.js"></script>'), "an entry on another host: refused");

  const launch = launchDocument("A".repeat(43), shell.styles);
  ok(launch.includes(`<meta name="mordecai-session" content="${"A".repeat(43)}">`) && launch.includes(BOOT_SCRIPT), "the launch document carries the secret and boot.js");
  let refusedSecret = false;
  try { launchDocument('x"><script>'); } catch { refusedSecret = true; }
  ok(refusedSecret, "the launch document takes only a base64url secret");
  const none = noSessionDocument(shell.styles);
  ok(none.includes('<meta name="mordecai-screen" content="noSession">') && !none.includes("mordecai-session") && none.includes("index-Bb2.css"), "the no-session document names its screen and wears the app's stylesheet");

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-local-pages-"));
  const written: string[] = [];
  let startError: unknown = null;
  try {
    await startProgram({
      config: { tenant: "organizations", cloud: "global", port: 0, fullProfiles: false },
      tokens: createFakeTokens(), graph: { request: async () => ({ status: 500, headers: {} }) },
      log: { write: (e) => written.push(e.event) }, distDir: dir, pagesDir: path.join(REPO, "local/pages"),
      now: () => Date.now(), randomBytes: (n) => new Uint8Array(n),
    });
  } catch (e) { startError = e; }
  ok(startError instanceof ShellError && written.includes("builtAppNotRecognised"), "with no built app the program refuses to start and logs why");
}

/* ---------- boot.js: the wire constants, the sentences, DOM by textContent ---------- */
{
  const constant = (name: string) => /^const (\w+) = (.+);$/m.exec(BOOT.slice(BOOT.indexOf(`const ${name} =`)))?.[2];
  for (const name of ["BASE", "SESSION_PATH", "SIGN_IN_PATH", "SESSION_HEADER", "SESSION_STORAGE_KEY", "ACCOUNT_STORAGE_KEY", "SIGN_IN_POLL_MS"] as const) {
    const v = constant(name);
    ok(v !== undefined && JSON.stringify(WIRE[name]) === v, `boot.js ${name} equals the wire contract (${v})`);
  }
  // The account fence: the window keeps the counter of the state it starts the app with, and nothing later rewrites it
  // (the browser journey, tests/local/e2e.mjs, proves the app then reaches the program with it).
  const start = BOOT.slice(BOOT.indexOf("function start(state)"), BOOT.indexOf("\n}", BOOT.indexOf("function start(state)")));
  ok(/sessionStorage\.setItem\(ACCOUNT_STORAGE_KEY, String\(state\.account\)\)/.test(start) && BOOT.match(/ACCOUNT_STORAGE_KEY/g)?.length === 2, "boot.js keeps the account counter once, when it starts the app");
  const block = BOOT.slice(BOOT.indexOf("const TEXT = {"), BOOT.indexOf("\n};", BOOT.indexOf("const TEXT = {")));
  const said = [...block.matchAll(/^\s+\w+: "((?:[^"\\]|\\.)*)",?$/gm)].map((m) => m[1]!);
  const SPEC = [
    "Open Mordecai from its icon",
    "This window only works when Mordecai opens it. Close it and start Mordecai from its icon.",
    "Mordecai isn't set up on this computer yet",
    "Reinstall it from the Mordecai download, or ask IT for Mordecai's settings.",
    "Sign in with your work account",
    "Mordecai reads your directory, files and calendar from Microsoft 365 with your own account. Your browser opens so you can sign in.",
    "Sign in",
    "Finish signing in in your browser, then come back here.",
    "Sign-in didn't finish. Try again.",
    "Mordecai can't reach Microsoft 365 from this computer",
    "Check your internet connection. If your company uses a proxy, ask IT for its address and add it to Mordecai's settings file. The Mordecai guide shows where.",
  ];
  // The not-set-up screen reads, title then line: the owner's sentence (spec #94, story 13). It no longer says IT registers Mordecai or hands out a client id.
  ok(`${SPEC[2]}. ${SPEC[3]}` === "Mordecai isn't set up on this computer yet. Reinstall it from the Mordecai download, or ask IT for Mordecai's settings.", "the not-set-up screen reads as the owner's sentence");
  ok(!said.some((s) => /register|client ID|your organization/i.test(s)), "no screen tells the Manager that IT registers Mordecai or gives out a client id");
  for (const s of SPEC) ok(said.includes(s), `boot.js says "${s.slice(0, 40)}…"`);
  ok(said.length === SPEC.length, `boot.js says nothing else (${said.length} sentences)`);
  const docs = [launchDocument("A".repeat(43)), noSessionDocument()].map((d) => d.replace(/<[^>]+>/g, " "));
  const texts = [...said, ...docs];
  const foreign = (skinWordFinder({ SKINS, PLAIN }) as { foreignTo: () => (s: string) => string }).foreignTo();
  ok(SKINS.length > 1 && SKINS.every((skin) => foreign(skin.product) !== ""), "the finder knows every Skin's own words");
  for (const t of texts) {
    // "Mordecai" is the icon's name, the same in every Skin (section 4.5).
    const hit = foreign(t.replaceAll("Mordecai", ""));
    ok(hit === "", `no Skin's own word in "${t.trim().slice(0, 40)}" (${hit})`);
    ok(!/\bteams?\b/i.test(t), `no "team" in "${t.trim().slice(0, 40)}"`);
  }
  ok(!/\.(innerHTML|outerHTML|insertAdjacentHTML)\b|document\.write/.test(BOOT), "boot.js builds the DOM with createElement and textContent only");
  ok(/location\.replace\(BASE\)/.test(BOOT) && !/location\.(reload|assign|href\s*=)/.test(BOOT), "boot.js moves on only by location.replace to the app");
}

console.log(`local-pages: ${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
