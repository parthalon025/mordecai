// Page boot for Mordecai On this computer (docs/specs/local-route.md, section 4.4). Plain JS: it cannot import the
// wire contract, so tests/gen/local-pages.ts holds the constants below equal to local/src/wire.ts. DOM through
// createElement and textContent only.
// 1. A launch redemption (mordecai-session meta): keep the secret in sessionStorage and move to the app.
// 2. No secret, or the program no longer knows it: "Open Mordecai from its icon".
// 3. Ask the program for the sign-in state and show the screen it calls for.
// 4. Signed in: keep the account counter, start the heartbeat and import the app's entry script.
// 5. Then, at each heartbeat and whenever the window is looked at again: a program that has stopped, that no longer
//    knows this window (after a sign-out), or whose account counter moved on (another work account signed in) turns the
//    window into the screen that says so. The app is set aside, never reloaded: the window never navigates on its own,
//    so whatever answers on the port number later cannot put a page into it (docs/specs/local-route.md, threat 18).

const BASE = "/mordecai/";
const SESSION_PATH = "/mordecai/api/session";
const SIGN_IN_PATH = "/mordecai/api/sign-in";
const SESSION_HEADER = "X-Mordecai-Session";
const SESSION_STORAGE_KEY = "mordecai.localSession";
const ACCOUNT_STORAGE_KEY = "mordecai.localAccount";
const SIGN_IN_POLL_MS = 1000;

const TEXT = {
  noSession: {
    title: "Open Mordecai from its icon",
    body: "This window only works when Mordecai opens it. Close it and start Mordecai from its icon.",
  },
  notSetUp: {
    title: "Mordecai isn't set up on this computer yet",
    body: "Reinstall it from the Mordecai download, or ask IT for Mordecai's settings.",
  },
  signIn: {
    title: "Sign in with your work account",
    body: "Mordecai reads your directory, files and calendar from Microsoft 365 with your own account. Your browser opens so you can sign in.",
    button: "Sign in",
    pending: "Finish signing in in your browser, then come back here.",
    failed: "Sign-in didn't finish. Try again.",
  },
  network: {
    title: "Mordecai can't reach Microsoft 365 from this computer",
    body: "Check your internet connection. If your company uses a proxy, ask IT for its address and add it to Mordecai's settings file. The Mordecai guide shows where.",
  },
  // The organization's IT has not approved Mordecai. Shown by endWindow: the window keeps no session, so after IT approves, the Manager starts Mordecai again from its icon.
  notApproved: {
    title: "Your organization hasn't approved Mordecai yet",
    body: "Send IT the approval link below. When IT has approved it, close this window and start Mordecai again from its icon.",
    linkLabel: "Approval link for IT",
  },
  stopped: {
    title: "Mordecai stopped on this computer",
    body: "Start it again with the Mordecai icon. You can close this window.",
  },
};

const secret = () => sessionStorage.getItem(SESSION_STORAGE_KEY);

/** Replaces the status screen with a heading, a line, and optional extra lines, a button and a link shown as text (never a navigation: the window must stay). */
function screen(text, extra = [], button = null, link = null) {
  document.querySelector(".mordecai-status")?.remove();
  const box = document.createElement("main");
  box.className = "mordecai-status";
  const title = document.createElement("h1");
  title.textContent = text.title;
  const body = document.createElement("p");
  body.textContent = text.body;
  box.append(title, body);
  for (const line of extra) {
    const p = document.createElement("p");
    p.className = "mordecai-status-note";
    p.setAttribute("role", "status");
    p.textContent = line;
    box.append(p);
  }
  if (link) {
    const label = document.createElement("p");
    label.textContent = text.linkLabel;
    const address = document.createElement("code");
    address.className = "mordecai-status-link";
    address.textContent = link;
    box.append(label, address);
  }
  if (button) box.append(button);
  document.body.append(box);
}

/** The program's sign-in state, "ended" when it no longer knows this window, or null when it can't be reached. */
async function readState() {
  try {
    const res = await fetch(SESSION_PATH, { headers: { [SESSION_HEADER]: secret() ?? "" }, credentials: "same-origin" });
    if (res.status === 401) return "ended";
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

function noSession() {
  sessionStorage.removeItem(SESSION_STORAGE_KEY);
  screen(TEXT.noSession);
}

let heartbeat = null;

/** The window is over: the program stopped, no longer knows this window, or the organization has not approved Mordecai. Say which, set the app aside and stop asking. */
function endWindow(text, link = null) {
  clearInterval(heartbeat);
  window.removeEventListener("focus", check);
  sessionStorage.removeItem(SESSION_STORAGE_KEY);
  sessionStorage.removeItem(ACCOUNT_STORAGE_KEY);
  screen(text, [], null, link);
  for (const el of document.body.children) if (!el.classList.contains("mordecai-status")) el.hidden = true;
}

/**
 * The heartbeat, and a look when the window comes back into view: is the program still there, does it still know this
 * window, and is the work account the one the window started with? After another account signs in, the window holds the
 * first account's data, and the account fence would refuse its next call.
 */
async function check() {
  const state = await readState();
  if (state === null) endWindow(TEXT.stopped);
  else if (state === "ended") endWindow(TEXT.noSession);
  else if (String(state.account) !== sessionStorage.getItem(ACCOUNT_STORAGE_KEY)) endWindow(TEXT.noSession);
}

function start(state) {
  // The account fence: the app's calls carry the account counter of this state, the one the app starts with.
  sessionStorage.setItem(ACCOUNT_STORAGE_KEY, String(state.account));
  document.querySelector(".mordecai-status")?.remove();
  heartbeat = setInterval(check, state.heartbeatMs);
  window.addEventListener("focus", check);
  const entry = document.querySelector('meta[name="mordecai-entry"]')?.getAttribute("content");
  if (entry) void import(entry);
}

function signInScreen(state) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = TEXT.signIn.button;
  const notes = state.failed ? [TEXT.signIn.failed] : state.pending ? [TEXT.signIn.pending] : [];
  screen(TEXT.signIn, notes, button);
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      await fetch(SIGN_IN_PATH, { method: "POST", headers: { "Content-Type": "application/json", [SESSION_HEADER]: secret() ?? "" }, body: "{}", credentials: "same-origin" });
    } catch {
      return noSession();
    }
    screen(TEXT.signIn, [TEXT.signIn.pending], button);
    for (;;) {
      await new Promise((r) => setTimeout(r, SIGN_IN_POLL_MS));
      const next = await readState();
      if (next === "ended" || next === null) return noSession();
      if (next.notApproved) return endWindow(TEXT.notApproved, next.approvalLink);
      if (next.signedIn) return start(next);
      if (next.failed) {
        button.disabled = false;
        return screen(TEXT.signIn, [TEXT.signIn.failed], button);
      }
    }
  });
}

async function boot() {
  const meta = document.querySelector('meta[name="mordecai-session"]');
  if (meta) {
    sessionStorage.setItem(SESSION_STORAGE_KEY, meta.getAttribute("content") ?? "");
    meta.remove();
    location.replace(BASE);
    return;
  }
  if (document.querySelector('meta[name="mordecai-screen"]') || !secret()) return noSession();
  const state = await readState();
  if (state === "ended" || state === null) return noSession();
  if (!state.configured) return screen(TEXT.notSetUp);
  if (state.notApproved) return endWindow(TEXT.notApproved, state.approvalLink);
  if (state.network) return screen(TEXT.network);
  if (!state.signedIn) return signInScreen(state);
  start(state);
}

void boot();
