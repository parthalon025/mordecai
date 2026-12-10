// The token Seam: the program asks a TokenProvider for the Manager's Graph token and the sign-in state. The real
// Adapter (msal-tokens.ts) arrives with real sign-in; tests use tests/local/fake-tokens.ts. A token value goes
// only to graph.ts, never to a log or the page.
import type { SessionState } from "./wire.ts";

export interface TokenProvider {
  /** Sign-in state for the page; `heartbeatMs`, `account` and `approvalLink` are filled in by the program. `notApproved` is true from the moment a sign-in answers that an admin's consent is required until a sign-in or a token succeeds. */
  state(): Promise<Omit<SessionState, "heartbeatMs" | "account" | "approvalLink">>;
  /** The Manager's Graph token. Throws SignInRequired, ConsentRequired or NetworkUnreachable. */
  token(opts?: { forceRefresh?: boolean }): Promise<string>;
  /** Starts the interactive sign-in, or re-opens the pending one. Resolves once it has started. */
  beginSignIn(): Promise<void>;
  signOut(): Promise<void>;
  /** Sign-out, or a different account signing in: the program forgets who "me" is and bumps its account counter. Signing in again as the same account is not a change. */
  onAccountChange(listener: () => void): void;
}

/** No usable sign-in: the page starts a sign-in. */
export class SignInRequired extends Error {
  constructor() {
    super("Sign-in required.");
    this.name = "SignInRequired";
  }
}

/** The organization's IT has not approved Mordecai (the consent-required error, or the sign-in errors AADSTS65001 and AADSTS90094): the page shows the approval link. */
export class ConsentRequired extends Error {
  constructor() {
    super("An administrator's consent is required.");
    this.name = "ConsentRequired";
  }
}

/** Microsoft 365 can't be reached from this computer (DNS, refused, reset, proxy). */
export class NetworkUnreachable extends Error {
  constructor() {
    super("Microsoft 365 can't be reached.");
    this.name = "NetworkUnreachable";
  }
}

/**
 * The token port of the release entry until real sign-in arrives: the Manager is never signed in, every token request
 * answers "sign-in required", and a sign-in attempt ends at once as one that did not finish (so the window says so
 * instead of waiting five minutes). `configured` is whether the settings hold a client id.
 */
export function createSignedOutTokens(opts: { configured: boolean }): TokenProvider {
  let failed = false;
  return {
    async state() {
      return { configured: opts.configured, signedIn: false, pending: false, failed, network: false, notApproved: false };
    },
    async token() {
      throw new SignInRequired();
    },
    async beginSignIn() {
      failed = true;
    },
    async signOut() {},
    onAccountChange() {},
  };
}
