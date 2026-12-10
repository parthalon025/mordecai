// The page transport of Mordecai On this computer (docs/specs/local-route.md, section 18): the one page-side Module
// that carries every call to the program, and nothing else. Every local Adapter sends through it, and so does the SDK
// stand-in (data-client.ts) for the connector operations it still sends. It imports no SDK package: its types come
// from the program's wire contract. It never navigates or reloads, and it writes no sentence of its own: a failure it
// makes carries routeFailureMessage's sentence (src/lib/connector-error.ts).
import { routeFailure, routeFailureMessage } from "@/lib/connector-error";
import {
  ACCOUNT_STORAGE_KEY,
  OP_PATH,
  SESSION_HEADER,
  SESSION_PATH,
  SESSION_STORAGE_KEY,
  SIGN_IN_PATH,
  SIGN_IN_POLL_MS,
  SIGN_IN_WINDOW_MS,
  type Call,
  type OpRequest,
  type OpResponse,
  type SessionState,
  type WireCode,
} from "../../../local/src/wire.ts";

export interface TransportDeps {
  fetch: typeof fetch;
  /** The window's session secret (sessionStorage[SESSION_STORAGE_KEY]), or null. */
  secret(): string | null;
  /** The account counter boot.js stored when it started the app (sessionStorage[ACCOUNT_STORAGE_KEY]), or null. */
  account(): number | null;
  sleep(ms: number): Promise<void>;
  now(): number;
}

export interface Transport {
  /**
   * Carries one call to the program and answers the program's result, or a failure the transport makes; never throws.
   * It makes "sessionEnded" (no secret or account counter, or a session the program doesn't know), "programStopped"
   * (no connection, or an answer that is not the program's) and, for a request a guard refuses, its status.
   * "signInRequired" starts the one sign-in episode every concurrent call shares: one sign-in post, then a session
   * check each SIGN_IN_POLL_MS for up to SIGN_IN_WINDOW_MS, then the call is retried once; if the sign-in never
   * finishes (or fails), the original failure comes back. A check that finds the organization has not approved Mordecai
   * ends the episode there, and the retry carries the program's "notApproved" answer back.
   * The account fence: once the program refuses the window's account counter ("accountChanged": sign-out, or another
   * account signed in since boot started the app), the window refuses every later call itself, with no request, and
   * each refusal says to open the app again from its icon. It does not reload: a program that took over a stopped
   * program's port number must never get to serve a page into the window.
   */
  send(call: Call): Promise<OpResponse>;
}

/** A failure the transport (or the SDK stand-in) makes: its message is the connector-error Module's sentence for its code. */
export function failure(status: number, code: WireCode): OpResponse {
  return { success: false, error: { status, code, message: routeFailureMessage(routeFailure({ code }) ?? "notHere") } };
}

export function createTransport(deps: TransportDeps): Transport {
  let episode: Promise<boolean> | null = null;
  /** The window, as boot opened it (its secret and counter), once the program refused its counter; it sends nothing more. */
  let fenced: string | null = null;
  const windowOf = (secret: string, account: number) => `${account}:${secret}`;

  async function post(call: Call): Promise<OpResponse> {
    const secret = deps.secret();
    const account = deps.account();
    if (!secret || account === null) return failure(401, "sessionEnded");
    if (fenced === windowOf(secret, account)) return failure(401, "accountChanged");
    const envelope: OpRequest = { tableName: call.tableName, operationName: call.operationName, parameters: call.parameters, account };
    let res: Response;
    try {
      res = await deps.fetch(OP_PATH, {
        method: "POST",
        headers: { "Content-Type": "application/json", [SESSION_HEADER]: secret },
        credentials: "same-origin",
        body: JSON.stringify(envelope),
      });
    } catch {
      return failure(503, "programStopped");
    }
    if (res.status === 401) return failure(401, "sessionEnded");
    if (!res.ok) return failure(res.status, "badParameter");
    let answer: OpResponse;
    try {
      answer = (await res.json()) as OpResponse;
    } catch {
      return failure(503, "programStopped");
    }
    if (answer.error?.code !== "accountChanged") return answer;
    fenced = windowOf(secret, account);
    return failure(401, "accountChanged");
  }

  /**
   * One sign-in for every call that needs it: post the sign-in request once, then check the session each second until
   * it finishes. True when the call is worth asking again: signed in, or the organization has not approved Mordecai
   * (no sign-in will finish, and the program answers the call with its notApproved code).
   */
  async function signIn(): Promise<boolean> {
    const secret = deps.secret();
    if (!secret) return false;
    try {
      const started = await deps.fetch(SIGN_IN_PATH, { method: "POST", headers: { "Content-Type": "application/json", [SESSION_HEADER]: secret }, credentials: "same-origin", body: "{}" });
      if (!started.ok) return false;
      const since = deps.now();
      while (deps.now() - since < SIGN_IN_WINDOW_MS) {
        await deps.sleep(SIGN_IN_POLL_MS);
        const res = await deps.fetch(SESSION_PATH, { headers: { [SESSION_HEADER]: secret }, credentials: "same-origin" });
        if (!res.ok) return false;
        const state = (await res.json()) as SessionState;
        if (state.signedIn || state.notApproved) return true;
        if (state.failed) return false;
      }
    } catch {
      return false;
    }
    return false;
  }

  return {
    async send(call) {
      const first = await post(call);
      if (first.success || first.error?.code !== "signInRequired") return first;
      episode ??= signIn().finally(() => {
        episode = null;
      });
      return (await episode) ? post(call) : first;
    },
  };
}

const storage = (key: string): string | null => {
  try {
    return globalThis.sessionStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
};

/**
 * The window's one transport: every local Adapter and the SDK stand-in share it, so they share one sign-in episode
 * and one fence. It reads the page's globals at each call (it is created when the app's code loads, after boot.js
 * stored the window's secret and account counter).
 */
export const pageTransport: Transport = createTransport({
  fetch: (input, init) => globalThis.fetch(input, init),
  secret: () => storage(SESSION_STORAGE_KEY),
  account: () => {
    const text = storage(ACCOUNT_STORAGE_KEY);
    return text !== null && /^\d{1,15}$/.test(text) ? Number(text) : null;
  },
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
});
