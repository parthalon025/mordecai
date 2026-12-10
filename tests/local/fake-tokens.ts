// A fake TokenProvider for the test entry and the logic suites: two invented accounts whose tokens are the literal
// "test-token" (Elena Ruiz) and "test-token-b" (Avery Brooks), which only tests/local/fake-graph.ts accepts.
// Never imported by anything in local/ (tests/lint/local-route.mjs).
import { ConsentRequired, NetworkUnreachable, SignInRequired, type TokenProvider } from "../../local/src/tokens.ts";

export const ACCOUNT_TOKENS = { elena: "test-token", avery: "test-token-b" } as const;
export type FakeAccount = keyof typeof ACCOUNT_TOKENS;

export interface FakeTokens extends TokenProvider {
  signedIn: boolean;
  pending: boolean;
  failed: boolean;
  network: boolean;
  /** The organization has not approved Mordecai: the token port answers that an admin's consent is required, and sign-in cannot finish. */
  consentRequired: boolean;
  account: FakeAccount;
  /** Calls to token(), and those that asked for a forced refresh. */
  calls: number;
  forced: number;
  signIns: number;
  /** Finishes a sign-in as this account (a different account than before tells the program). */
  signInAs(account: FakeAccount): void;
}

/**
 * `completeAfterMs`: beginSignIn finishes on its own after this long as the current account (the browser e2e's
 * "Sign in" click); null leaves it pending until the test calls signInAs.
 */
export function createFakeTokens(opts: { signedIn?: boolean; account?: FakeAccount; completeAfterMs?: number | null } = {}): FakeTokens {
  const listeners: (() => void)[] = [];
  let last: FakeAccount | null = opts.signedIn === false ? null : (opts.account ?? "elena");
  const t: FakeTokens = {
    signedIn: opts.signedIn ?? true,
    pending: false,
    failed: false,
    network: false,
    consentRequired: false,
    account: opts.account ?? "elena",
    calls: 0,
    forced: 0,
    signIns: 0,
    async state() {
      return { configured: true, signedIn: t.signedIn, pending: t.pending, failed: t.failed, network: t.network, notApproved: t.consentRequired };
    },
    async token(o) {
      t.calls++;
      if (o?.forceRefresh) t.forced++;
      if (t.network) throw new NetworkUnreachable();
      if (t.consentRequired) throw new ConsentRequired();
      if (!t.signedIn) throw new SignInRequired();
      return ACCOUNT_TOKENS[t.account];
    },
    async beginSignIn() {
      t.signIns++;
      t.pending = true;
      t.failed = false;
      // An interactive sign-in that is answered with "consent required" never finishes: the state says not approved instead.
      if (t.consentRequired) {
        t.pending = false;
        return;
      }
      const after = opts.completeAfterMs === undefined ? 0 : opts.completeAfterMs;
      if (after !== null) setTimeout(() => t.signInAs(t.account), after);
    },
    async signOut() {
      t.signedIn = false;
      last = null;
      for (const l of listeners) l();
    },
    onAccountChange(listener) {
      listeners.push(listener);
    },
    signInAs(account) {
      t.account = account;
      t.signedIn = true;
      t.pending = false;
      if (last !== account) for (const l of listeners) l();
      last = account;
    },
  };
  return t;
}
