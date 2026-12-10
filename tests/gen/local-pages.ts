// The documents the program serves and the text they show (docs/specs/local-route.md, sections 4.3-4.5): the shell
// rewrite (exactly one entry script under /mordecai/assets/), the exact CSP, boot.js's constants equal to the wire
// contract, every sentence of 4.5, and no Skin's own word and no "team" in any of them. Then boot.js itself, running
// in a window (happy-dom) against a real program: once the app runs, a stopped program, an ended session or another
// work account turns the window into the screen that says so, and the window never reloads or navigates on its own
// (threat 18).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { PLAIN, SKINS } from "@/lib/skins";
import { startProgram } from "../../local/src/program.ts";
import { BOOT_SCRIPT, CSP, launchDocument, noSessionDocument, rewriteShell, ShellError, STATUS_STYLES } from "../../local/src/shell.ts";
import * as WIRE from "../../local/src/wire.ts";
import { skinWordFinder } from "../wording/game-words.mjs";
import { createFakeTokens } from "../local/fake-tokens.ts";
import { CONTROL_KEY_BYTES, CONTROL_ROUTES } from "../../local/src/control.ts";
import { controlAsLauncher, openSession, pageFetch, raw } from "../local/session.ts";
import { sampleDist, startTestServer } from "../local/start-test-server.ts";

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
      now: () => Date.now(), randomBytes: (n) => new Uint8Array(n), control: { key: new Uint8Array(CONTROL_KEY_BYTES), pid: 1, onStopped: () => {} },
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
  ok(/sessionStorage\.setItem\(ACCOUNT_STORAGE_KEY, String\(state\.account\)\)/.test(start) && BOOT.match(/sessionStorage\.setItem\(ACCOUNT_STORAGE_KEY/g)?.length === 1, "boot.js keeps the account counter once, when it starts the app (it only drops it after, in endWindow)");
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
    // The program stopped while a window was open (spec #94, story 17).
    "Mordecai stopped on this computer",
    "Start it again with the Mordecai icon. You can close this window.",
    // The organization's IT has not approved Mordecai (spec #94, story 12; section 4.5). Skin-neutral: only "Mordecai", no Skin word, no "team".
    "Your organization hasn't approved Mordecai yet",
    "Send IT the approval link below. When IT has approved it, close this window and start Mordecai again from its icon.",
    "Approval link for IT",
  ];
  // The not-set-up screen reads, title then line: the owner's sentence (spec #94, story 13). It no longer says IT registers Mordecai or hands out a client id.
  ok(`${SPEC[2]}. ${SPEC[3]}` === "Mordecai isn't set up on this computer yet. Reinstall it from the Mordecai download, or ask IT for Mordecai's settings.", "the not-set-up screen reads as the owner's sentence");
  ok(![SPEC[2]!, SPEC[3]!].some((s) => /register|client ID|your organization/i.test(s)), "the not-set-up screen does not tell the Manager that IT registers Mordecai or gives out a client id");
  ok(!said.some((s) => /register|client ID/i.test(s)), "and no screen does");
  // The ask is the approval, which main's page sentence also names (src/lib/connector-error.ts routeFailureMessage "notApproved"): two sentences, one meaning.
  ok(/approved/i.test(SPEC[13]!) && /approval/i.test(SPEC[14]!) && /\bIT\b/.test(SPEC[14]!) && /icon/.test(SPEC[14]!) && /approval link/i.test(SPEC[15]!), "the not-approved screen asks IT for the approval, and says to start Mordecai again from its icon");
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

/* ---------- boot.js in a window, once the app runs ---------- */
{
  process.env.MORDECAI_LOCAL_TEST = "1";
  const dist = sampleDist();
  const KEY = new Uint8Array(CONTROL_KEY_BYTES).fill(21);
  // happy-dom is loaded from the repo at run time: its own dependencies cannot be bundled into a suite.
  const { Window } = (await import(pathToFileURL(path.join(REPO, "node_modules/happy-dom/lib/index.js")).href)) as typeof import("happy-dom");
  const until = async (done: () => boolean, ms = 3000) => {
    const end = Date.now() + ms;
    while (!done() && Date.now() < end) await new Promise((r) => setTimeout(r, 10));
    return done();
  };
  /** True once nothing answers on the port number any more (within 3 s). */
  const gone = async (port: number) => {
    const end = Date.now() + 3000;
    while (Date.now() < end) {
      if (!(await raw(port, { path: "/mordecai/" }).then(() => true, () => false))) return true;
      await new Promise((r) => setTimeout(r, 10));
    }
    return false;
  };
  /** A proven control request, as the launcher sends it; true when it is answered and the answer is proven. */
  const control = async (port: number, route: { method: string; path: string }) => {
    const answer = await controlAsLauncher(port, KEY, route, process.pid);
    return answer.status === 200 && answer.proven;
  };
  let opened = 0;
  /** A window that boot.js has started on the app: the app's root, its timers and every move it made. */
  const openAppWindow = async (port: number, secret: string) => {
    const win = new Window({ url: `http://127.0.0.1:${port}/mordecai/` });
    const doc = win.document;
    const root = doc.createElement("div");
    root.id = "root";
    root.textContent = "The app";
    doc.body.append(root);
    win.sessionStorage.setItem(WIRE.SESSION_STORAGE_KEY, secret);
    const beats: (() => unknown)[] = [];
    const cleared: unknown[] = [];
    const moves: string[] = [];
    Object.assign(globalThis, {
      window: win,
      document: doc,
      sessionStorage: win.sessionStorage,
      fetch: pageFetch(port),
      location: { replace: (u: string) => moves.push(`replace ${u}`), reload: () => moves.push("reload"), assign: (u: string) => moves.push(`assign ${u}`) },
      setInterval: (fn: () => unknown) => beats.push(fn),
      clearInterval: (id: unknown) => void cleared.push(id),
    });
    await import(`${pathToFileURL(path.join(REPO, "local/pages/boot.js")).href}?window=${++opened}`);
    // The app starts (a heartbeat is set) or a status screen takes the window; either settles boot.js.
    await until(() => beats.length === 1 || doc.querySelector(".mordecai-status") !== null);
    const started = beats.length === 1;
    const shown = () => ({ title: doc.querySelector(".mordecai-status h1")?.textContent ?? null, body: doc.querySelector(".mordecai-status p")?.textContent ?? null });
    const lines = () => [...doc.querySelectorAll(".mordecai-status p, .mordecai-status code")].map((el) => el.textContent ?? "");
    return { win, doc, root, beats, cleared, moves, started, shown, lines };
  };

  // Stop: the program goes; the next heartbeat says so.
  {
    const server = await startTestServer({ repo: REPO, distDir: dist, control: { key: KEY } });
    const port = server.program.port;
    const w = await openAppWindow(port, await openSession(port, server.program.issueLaunchCode()));
    ok(w.started && w.shown().title === null && !w.root.hidden, "a window boot.js started: the app shows, with its heartbeat set");
    ok(w.win.sessionStorage.getItem(WIRE.ACCOUNT_STORAGE_KEY) !== null, "and it keeps the account counter its calls carry");
    await w.beats[0]!();
    ok(w.shown().title === null && !w.root.hidden, "a heartbeat while the program runs changes nothing");
    ok(await control(port, CONTROL_ROUTES.stop), "the launcher's proven stop is answered");
    ok(await gone(port), "the program has stopped");
    await w.beats[0]!();
    ok(await until(() => w.shown().title !== null), "the next heartbeat brings up a status screen");
    ok(w.shown().title === "Mordecai stopped on this computer" && w.shown().body === "Start it again with the Mordecai icon. You can close this window.", `it says Mordecai stopped and that its icon starts it again ("${w.shown().title}")`);
    ok(w.root.hidden === true, "the app is set aside, not reloaded");
    ok(w.moves.length === 0, `the window never reloads or navigates (${w.moves.join(", ")})`);
    ok(w.cleared.includes(1) && w.win.sessionStorage.length === 0, `the heartbeat stops and the window forgets its session and its account counter (${w.win.sessionStorage.length} kept)`);
    await w.win.happyDOM.close();
  }

  // Sign out: the program keeps running, but no longer knows this window; it says so as soon as it is looked at again.
  {
    const tokens = createFakeTokens();
    const server = await startTestServer({ repo: REPO, distDir: dist, tokens, control: { key: KEY } });
    const port = server.program.port;
    const w = await openAppWindow(port, await openSession(port, server.program.issueLaunchCode()));
    ok(w.started && w.shown().title === null, "a second window, started on the app");
    ok(await control(port, CONTROL_ROUTES.signOut) && !tokens.signedIn, "the launcher's proven sign-out is answered");
    w.win.dispatchEvent(new w.win.Event("focus"));
    ok(await until(() => w.shown().title !== null), "the window, looked at again, brings up a status screen at once");
    ok(w.shown().title === "Open Mordecai from its icon", `it says to open Mordecai from its icon ("${w.shown().title}")`);
    ok(w.root.hidden === true && w.moves.length === 0, "the app is set aside, and nothing reloads or navigates");
    ok(w.win.sessionStorage.length === 0, `the window forgets its ended session and its account counter (${w.win.sessionStorage.length} kept)`);
    await w.win.happyDOM.close();
    await server.program.stop();
  }

  // Another work account signs in: the program still runs and still knows this window, but the window holds the first
  // account's data. It says so at its next heartbeat, before the Manager makes a call the fence would refuse (spec #94,
  // story 20).
  {
    const tokens = createFakeTokens();
    const server = await startTestServer({ repo: REPO, distDir: dist, tokens, control: { key: KEY } });
    const port = server.program.port;
    const w = await openAppWindow(port, await openSession(port, server.program.issueLaunchCode()));
    const startedOn = w.win.sessionStorage.getItem(WIRE.ACCOUNT_STORAGE_KEY);
    ok(w.started && w.shown().title === null && startedOn === "0", `a third window, started on the app with account counter 0 (${startedOn})`);
    tokens.signInAs(tokens.account);
    await w.beats[0]!();
    ok(w.shown().title === null && !w.root.hidden, "the same account signing in again changes nothing at the heartbeat");
    tokens.signInAs("avery");
    await w.beats[0]!();
    ok(await until(() => w.shown().title !== null), "after another account signs in, the next heartbeat brings up a status screen");
    ok(w.shown().title === "Open Mordecai from its icon", `it says to open Mordecai from its icon ("${w.shown().title}")`);
    ok(w.root.hidden === true && w.moves.length === 0, "the app is set aside, and nothing reloads or navigates");
    ok(w.cleared.includes(1) && w.win.sessionStorage.length === 0, `the heartbeat stops and the window forgets its session and its account counter (${w.win.sessionStorage.length} kept)`);
    await w.win.happyDOM.close();
    await server.program.stop();
  }
  // Not approved: the organization's IT has not approved Mordecai. The window shows the approval link and nothing else.
  // A fixed dummy client id: no real one is ever in the repo.
  const CLIENT = "11111111-2222-4333-8444-555555555555";
  const LINK = `https://login.microsoftonline.com/common/adminconsent?client_id=${CLIENT}`;
  const NOT_APPROVED = { title: "Your organization hasn't approved Mordecai yet", body: "Send IT the approval link below. When IT has approved it, close this window and start Mordecai again from its icon." };

  // The first answer already says so: boot.js ends the window before it starts the app.
  {
    const tokens = createFakeTokens({ signedIn: false });
    tokens.consentRequired = true;
    const server = await startTestServer({ repo: REPO, distDir: dist, tokens, config: { clientId: CLIENT }, control: { key: KEY } });
    const port = server.program.port;
    const w = await openAppWindow(port, await openSession(port, server.program.issueLaunchCode()));
    ok(!w.started && w.shown().title === NOT_APPROVED.title && w.shown().body === NOT_APPROVED.body, `the first answer says not approved: the not-approved screen (${w.shown().title})`);
    ok(w.lines().join("|") === `${NOT_APPROVED.body}|Approval link for IT|${LINK}`, `it shows the approval link built from the settings (${w.lines().join("|")})`);
    ok(w.doc.querySelector(".mordecai-status button") === null && w.beats.length === 0, "with no sign-in button, and no heartbeat started");
    ok(w.root.hidden === true && [...w.doc.body.children].every((el) => el.classList.contains("mordecai-status") || (el as unknown as { hidden: boolean }).hidden), "the app is set aside: the approval link is the only thing on the page");
    ok(w.win.sessionStorage.length === 0, `the window keeps no session and no account counter (${w.win.sessionStorage.length} kept)`);
    ok(w.moves.length === 0, "and nothing reloads or navigates");
    await w.win.happyDOM.close();
    await server.program.stop();
  }

  // The usual case: consent is found during sign-in, which the poll sees.
  {
    const tokens = createFakeTokens({ signedIn: false, completeAfterMs: null });
    const server = await startTestServer({ repo: REPO, distDir: dist, tokens, config: { clientId: CLIENT }, control: { key: KEY } });
    const port = server.program.port;
    const w = await openAppWindow(port, await openSession(port, server.program.issueLaunchCode()));
    ok(!w.started && w.shown().title === "Sign in with your work account", "a window not yet signed in shows the sign-in screen");
    tokens.consentRequired = true;
    (w.doc.querySelector(".mordecai-status button") as unknown as { click(): void }).click();
    ok(await until(() => w.shown().title === NOT_APPROVED.title, 5000), `the sign-in finds the organization has not approved Mordecai: the not-approved screen (${w.shown().title})`);
    ok(w.lines().join("|") === `${NOT_APPROVED.body}|Approval link for IT|${LINK}`, "with the approval link");
    ok(w.doc.querySelector(".mordecai-status button") === null && w.beats.length === 0, "the sign-in button is gone, and no heartbeat started");
    ok(w.root.hidden === true && w.win.sessionStorage.length === 0 && w.moves.length === 0, "the app is set aside, the window keeps no session, and nothing navigates");
    await w.win.happyDOM.close();
    await server.program.stop();
  }
}

console.log(`local-pages: ${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
