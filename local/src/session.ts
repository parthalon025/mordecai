// Launch codes and sessions. The launcher gets a one-time launch code; the window redeems it once, within 60 s,
// for a session secret that boot.js keeps in sessionStorage and the page sends as SESSION_HEADER. Both are
// SECRET_BYTES random bytes, base64url. Only their SHA-256 is kept, and a secret is compared in constant time.
// Sessions live in memory: a program restart ends them all, and so does a sign-out from the launcher (endAll)
// (docs/specs/local-route.md, threats 3 and 4). The launcher's own requests are proven in control.ts instead.
import crypto from "node:crypto";
import { SECRET_BYTES } from "./wire.ts";

export const LAUNCH_CODE_MS = 60_000;
/** Sessions kept at once; the oldest goes first (each window open since start holds one). */
export const MAX_SESSIONS = 64;

export interface Sessions {
  issueLaunchCode(): string;
  /** The session secret a valid, unused, unexpired code unlocks, or null. A failed redemption leaves every other code as it was. */
  redeem(code: string): string | null;
  /** True when this header value names a live session. */
  isLive(secret: string | undefined): boolean;
  /** Sign-out: every live session ends, and every launch code not yet redeemed with it. */
  endAll(): void;
}

const SECRET_TEXT = new RegExp(`^[A-Za-z0-9_-]{${Math.ceil((SECRET_BYTES * 4) / 3)}}$`);
const digest = (s: string) => crypto.createHash("sha256").update(s).digest();
const toBase64Url = (b: Uint8Array) => Buffer.from(b).toString("base64url");

export function createSessions(deps: { now(): number; randomBytes(n: number): Uint8Array }): Sessions {
  const codes = new Map<string, number>(); // sha256 hex -> expiry time
  const live: Buffer[] = [];
  const fresh = () => {
    const bytes = deps.randomBytes(SECRET_BYTES);
    if (bytes.length !== SECRET_BYTES) throw new Error("randomBytes gave the wrong length");
    return toBase64Url(bytes);
  };
  return {
    issueLaunchCode() {
      const now = deps.now();
      for (const [k, expires] of codes) if (expires <= now) codes.delete(k);
      const code = fresh();
      codes.set(digest(code).toString("hex"), now + LAUNCH_CODE_MS);
      return code;
    },
    redeem(code) {
      if (!SECRET_TEXT.test(code)) return null;
      const key = digest(code).toString("hex");
      const expires = codes.get(key);
      if (expires === undefined) return null;
      codes.delete(key);
      if (expires <= deps.now()) return null;
      const secret = fresh();
      live.push(digest(secret));
      if (live.length > MAX_SESSIONS) live.shift();
      return secret;
    },
    isLive(secret) {
      if (typeof secret !== "string" || !SECRET_TEXT.test(secret)) return false;
      const d = digest(secret);
      let found = false;
      for (const s of live) if (crypto.timingSafeEqual(s, d)) found = true;
      return found;
    },
    endAll() {
      live.length = 0;
      codes.clear();
    },
  };
}
