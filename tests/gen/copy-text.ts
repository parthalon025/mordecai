// Copying text to the clipboard (src/lib/copy-text.ts), without a browser: what each way of copying leads to,
// and that "copied" is only ever said when the text verifiably reached the clipboard. Two layers:
//   1. copyText over a fake ClipboardPort: the order of tries and the outcome of each combination.
//   2. the browser adapter over a fake navigator and document: the permissions-policy check and the copy-event trick.
import { browserClipboardFor, copyNotice, copyText, MANUAL_LABEL, type BrowserEnv, type ClipboardPort, type CopyOutcome } from "@/lib/copy-text";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const TEXT = "# Mordecai rulebook\nLine two ünïcode 李 华\n";

/* ---------- 1. copyText over a fake port ---------- */
type Plan = { allowed: boolean | "throws"; write?: "resolves" | "rejects" | "throws"; event?: boolean | "throws" };
function fakePort(plan: Plan) {
  const calls: string[] = [];
  const port: ClipboardPort = {
    asyncAllowed: () => { calls.push("asyncAllowed"); if (plan.allowed === "throws") throw new Error("policy check broke"); return plan.allowed; },
    writeText: (t) => {
      calls.push(`writeText:${t === TEXT ? "text" : t}`);
      if (plan.write === "throws") throw new Error("sync throw");
      return plan.write === "rejects" ? Promise.reject(new DOMException("blocked by permissions policy", "NotAllowedError")) : Promise.resolve();
    },
    copyEvent: (t) => { calls.push(`copyEvent:${t === TEXT ? "text" : t}`); if (plan.event === "throws") throw new Error("exec broke"); return plan.event === true; },
  };
  return { port, calls };
}
async function run(plan: Plan): Promise<{ outcome: CopyOutcome; calls: string }> {
  const f = fakePort(plan);
  const outcome = await copyText(TEXT, f.port);
  return { outcome, calls: f.calls.join(" > ") };
}

{
  // The async write is allowed and works: done, and the legacy way is never touched.
  const r = await run({ allowed: true, write: "resolves", event: true });
  ok(r.outcome === "copied" && r.calls === "asyncAllowed > writeText:text", `async copy resolves: copied without the copy event (${r.calls})`);
}
{
  // Allowed on paper but refused at write time (headless browsers, a denied permission): the same click still copies the old way.
  const r = await run({ allowed: true, write: "rejects", event: true });
  ok(r.outcome === "copied" && r.calls === "asyncAllowed > writeText:text > copyEvent:text", `async copy rejected, copy event works: copied (${r.calls})`);
  const m = await run({ allowed: true, write: "rejects", event: false });
  ok(m.outcome === "manual", `async copy rejected and the copy event refused: manual, never copied (${m.outcome})`);
  const t = await run({ allowed: true, write: "throws", event: true });
  ok(t.outcome === "copied" && t.calls === "asyncAllowed > writeText:text > copyEvent:text", `a synchronous throw from writeText counts as a rejection (${t.calls})`);
}
{
  // The host iframe does not delegate the clipboard (the permissions policy says no): writeText is never called, so the
  // browser logs no "Permissions policy violation" on every click.
  const r = await run({ allowed: false, write: "resolves", event: true });
  ok(r.outcome === "copied" && r.calls === "asyncAllowed > copyEvent:text", `policy denies the async write: skipped, copy event copies (${r.calls})`);
  ok(!r.calls.includes("writeText"), "policy denies the async write: writeText is never called");
  const m = await run({ allowed: false, event: false });
  ok(m.outcome === "manual" && m.calls === "asyncAllowed > copyEvent:text", `policy denies the async write and the copy event refuses: manual (${m.calls})`);
}
{
  // Faults in the port never escape: the person gets the manual box instead of a dead button.
  const a = await run({ allowed: "throws", event: true });
  ok(a.outcome === "copied" && a.calls === "asyncAllowed > copyEvent:text", `a policy check that throws is read as "not allowed" (${a.calls})`);
  const b = await run({ allowed: false, event: "throws" });
  ok(b.outcome === "manual", `a copy event that throws: manual (${b.outcome})`);
  const c = await run({ allowed: true, write: "rejects", event: "throws" });
  ok(c.outcome === "manual", `both ways failing hard: manual (${c.outcome})`);
}
{
  // User activation: the copy event has to run in the same click, so nothing may be awaited before it when the async write is off.
  const f = fakePort({ allowed: false, event: true });
  const p = copyText(TEXT, f.port);
  ok(f.calls.join(" > ") === "asyncAllowed > copyEvent:text", `with the async write off, the copy event runs before copyText returns its promise (${f.calls.join(" > ")})`);
  ok((await p) === "copied", "…and the promise then says copied");
  // With the async write on, writeText is the first and only thing started synchronously.
  const g = fakePort({ allowed: true, write: "resolves" });
  const q = copyText(TEXT, g.port);
  ok(g.calls.join(" > ") === "asyncAllowed > writeText:text", `with the async write on, writeText starts before copyText returns its promise (${g.calls.join(" > ")})`);
  await q;
}
{
  // The whole text goes through untouched, whatever it holds.
  for (const t of ["", "x", "line\r\nline\n", "<b>not markup</b> & \u0000 nul", "a".repeat(200_000)]) {
    const seen: string[] = [];
    const out = await copyText(t, { asyncAllowed: () => true, writeText: async (x) => { seen.push(x); }, copyEvent: () => false });
    ok(out === "copied" && seen[0] === t, `text of ${t.length} chars goes to the clipboard unchanged`);
  }
}

/* ---------- 2. copyNotice: what the person is told ---------- */
{
  const c = copyNotice("copied", "The Copilot brief", "Paste it into Copilot.");
  ok(c.toast?.title === "The Copilot brief copied." && c.toast.description === "Paste it into Copilot." && c.status === "The Copilot brief copied.", `copied: names what was copied, hint in the toast (${JSON.stringify(c)})`);
  const n = copyNotice("copied", "The 34 options");
  ok(n.toast?.title === "The 34 options copied." && n.toast.description === undefined, "copied without a hint: no description");
  for (const what of ["The Copilot brief", "The 34 options", "The rulebook", "The details", "The description", "The fix brief", "The next vignette brief"]) {
    const m = copyNotice("manual", what, "Paste it somewhere.");
    ok(m.toast === undefined, `manual (${what}): no success toast`);
    ok(!/copied/i.test(m.status), `manual (${what}): the status never says copied (${m.status})`);
    ok(m.status.toLowerCase().includes(what.slice(4).toLowerCase()) && /by hand/.test(m.status), `manual (${what}): says what to copy by hand (${m.status})`);
  }
  ok(!/copied/i.test(MANUAL_LABEL) && /Ctrl\+C/.test(MANUAL_LABEL) && /Cmd\+C/.test(MANUAL_LABEL), "the manual label names the keys for Windows and Mac and never says copied");
  ok(!/\bteams?\b/i.test(`${MANUAL_LABEL} ${copyNotice("manual", "The details").status}`), "wording: never team");
}

/* ---------- 3. the browser adapter over a fake navigator and document ---------- */
type DocPlan = { exec?: boolean | "throws"; fires?: boolean; setDataThrows?: boolean; policy?: "allowed" | "denied" | "absent"; policyKey?: "permissionsPolicy" | "featurePolicy" };
function fakeEnv(plan: { clipboard?: "resolves" | "rejects" | "none" } & DocPlan) {
  const written: string[] = [];
  const data: Record<string, string> = {};
  const listeners = new Set<(e: { clipboardData: { setData: (t: string, d: string) => void } | null; preventDefault: () => void }) => void>();
  const state = { prevented: false, execCalls: 0, writeCalls: 0 };
  const doc: NonNullable<BrowserEnv["document"]> = {
    addEventListener: (type, fn, capture) => { if (type === "copy" && capture === true) listeners.add(fn); },
    removeEventListener: (type, fn) => { if (type === "copy") listeners.delete(fn); },
    execCommand: (cmd) => {
      state.execCalls++;
      if (cmd !== "copy" || plan.exec === "throws") throw new Error("exec broke");
      // Data a listener supplies only reaches the clipboard when the browser accepts the command.
      const pending: Record<string, string> = {};
      if (plan.fires !== false) for (const l of [...listeners]) l({ clipboardData: { setData: (t, d) => { if (plan.setDataThrows) throw new Error("setData broke"); pending[t] = d; } }, preventDefault: () => { state.prevented = true; } });
      if (plan.exec !== false) Object.assign(data, pending);
      return plan.exec !== false;
    },
  };
  if (plan.policy && plan.policy !== "absent") {
    const p = { allowsFeature: (f: string) => (f === "clipboard-write" ? plan.policy === "allowed" : true) };
    (doc as { permissionsPolicy?: typeof p; featurePolicy?: typeof p })[plan.policyKey ?? "permissionsPolicy"] = p;
  }
  const nav: BrowserEnv["navigator"] = plan.clipboard === "none"
    ? {}
    : { clipboard: { writeText: async (t: string) => { state.writeCalls++; if (plan.clipboard === "rejects") throw new DOMException("The Clipboard API has been blocked because of a permissions policy", "NotAllowedError"); written.push(t); } } };
  return { env: { navigator: nav, document: doc } as BrowserEnv, written, data, listeners, state };
}

{
  // asyncAllowed: only an explicit "no" from the policy, or a missing navigator.clipboard, turns the async way off.
  ok(browserClipboardFor(fakeEnv({ policy: "allowed" }).env).asyncAllowed() === true, "adapter: clipboard present and policy allows: async allowed");
  ok(browserClipboardFor(fakeEnv({ policy: "denied" }).env).asyncAllowed() === false, "adapter: permissions policy denies clipboard-write: async not allowed");
  ok(browserClipboardFor(fakeEnv({ policy: "denied", policyKey: "featurePolicy" }).env).asyncAllowed() === false, "adapter: older featurePolicy denies it too");
  ok(browserClipboardFor(fakeEnv({ policy: "allowed", policyKey: "featurePolicy" }).env).asyncAllowed() === true, "adapter: older featurePolicy allows it");
  ok(browserClipboardFor(fakeEnv({ policy: "absent" }).env).asyncAllowed() === true, "adapter: no policy check at all: try the async way");
  ok(browserClipboardFor(fakeEnv({ policy: "allowed", clipboard: "none" }).env).asyncAllowed() === false, "adapter: navigator.clipboard missing: async not allowed");
  ok(browserClipboardFor({ navigator: undefined, document: undefined }).asyncAllowed() === false, "adapter: no navigator or document at all: async not allowed");
}
{
  // The copy event: the listener supplies the text, then execCommand has to say yes AND the event has to have run.
  const f = fakeEnv({ exec: true, fires: true });
  const port = browserClipboardFor(f.env);
  ok(port.copyEvent(TEXT) === true, "copy event: runs, supplies the text, execCommand agrees: true");
  ok(f.data["text/plain"] === TEXT && f.state.prevented, "copy event: the clipboard data is the exact text, as text/plain, and the default copy is cancelled");
  ok(f.listeners.size === 0, "copy event: the listener is removed afterwards");

  const refused = fakeEnv({ exec: false, fires: true });
  ok(browserClipboardFor(refused.env).copyEvent(TEXT) === false && refused.listeners.size === 0, "copy event: execCommand refuses: false, listener removed");
  const silent = fakeEnv({ exec: true, fires: false });
  ok(browserClipboardFor(silent.env).copyEvent(TEXT) === false && silent.listeners.size === 0, "copy event: execCommand says true but no copy event ran (nothing was copied): false");
  const bad = fakeEnv({ exec: true, fires: true, setDataThrows: true });
  ok(browserClipboardFor(bad.env).copyEvent(TEXT) === false && bad.listeners.size === 0, "copy event: setData throws: false, listener removed");
  const boom = fakeEnv({ exec: "throws" });
  ok(browserClipboardFor(boom.env).copyEvent(TEXT) === false && boom.listeners.size === 0, "copy event: execCommand throws: false, listener removed");
  ok(browserClipboardFor({ navigator: undefined, document: undefined }).copyEvent(TEXT) === false, "copy event: no document: false");
}

/* ---------- 4. the real chain: copyText over the browser adapter, one case per browser situation ---------- */
{
  // Desktop Chrome or Edge with the clipboard delegated to the app's frame.
  const a = fakeEnv({ policy: "allowed", clipboard: "resolves", exec: true });
  ok((await copyText(TEXT, browserClipboardFor(a.env))) === "copied" && a.written[0] === TEXT && a.state.execCalls === 0, "chain: delegated frame: async copy, the legacy way untouched");
  // Cross-origin host iframe without allow="clipboard-write" (the Cowork preview, the local host page).
  const b = fakeEnv({ policy: "denied", clipboard: "resolves", exec: true });
  ok((await copyText(TEXT, browserClipboardFor(b.env))) === "copied" && b.state.writeCalls === 0 && b.data["text/plain"] === TEXT, "chain: blocked frame: no async call (no policy violation logged), the copy event puts the text on the clipboard");
  // Delegated, but the browser refuses the write.
  const c = fakeEnv({ policy: "allowed", clipboard: "rejects", exec: true });
  ok((await copyText(TEXT, browserClipboardFor(c.env))) === "copied" && c.state.writeCalls === 1 && c.data["text/plain"] === TEXT, "chain: write refused at run time: falls back in the same click");
  // No navigator.clipboard at all (an old browser, an insecure page).
  const d = fakeEnv({ policy: "absent", clipboard: "none", exec: true });
  ok((await copyText(TEXT, browserClipboardFor(d.env))) === "copied" && d.data["text/plain"] === TEXT, "chain: missing navigator.clipboard: the copy event copies");
  // A browser that refuses everything: the person must be told to copy by hand, never "copied".
  for (const [name, env] of [["blocked frame", fakeEnv({ policy: "denied", exec: false })], ["write refused", fakeEnv({ policy: "allowed", clipboard: "rejects", exec: false })], ["no navigator.clipboard", fakeEnv({ policy: "absent", clipboard: "none", exec: false })], ["execCommand lies", fakeEnv({ policy: "denied", exec: true, fires: false })]] as const) {
    ok((await copyText(TEXT, browserClipboardFor(env.env))) === "manual" && env.written.length === 0 && !("text/plain" in env.data), `chain: ${name}, execCommand refuses: manual, nothing claimed`);
  }
}

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
