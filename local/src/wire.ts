// The wire contract between the page (the page transport in src/lib/local-route/transport.ts, the stand-in beside it,
// and local/pages/boot.js) and the program: paths, the session header, shared thresholds and the result shapes.
// Types and constants only, so the page can import it without pulling program code in (docs/specs/local-route.md, section 3).

export const BASE = "/mordecai/";
export const OP_PATH = "/mordecai/api/op";
export const SESSION_PATH = "/mordecai/api/session";
export const SIGN_IN_PATH = "/mordecai/api/sign-in";
export const SESSION_HEADER = "X-Mordecai-Session";
export const SESSION_STORAGE_KEY = "mordecai.localSession";
/** Where boot.js keeps the account counter it saw when it started the app; the page transport sends it with every call. */
export const ACCOUNT_STORAGE_KEY = "mordecai.localAccount";
// Thresholds shared by the page transport, the program and boot.js; each lives here once (CODING_STANDARDS.md "Build for everyone").
/** How long the page transport polls for a finished sign-in, and the age at which a pending sign-in is superseded. */
export const SIGN_IN_WINDOW_MS = 5 * 60_000;
export const SIGN_IN_POLL_MS = 1_000;
/** boot.js reads it from GET SESSION_PATH (plain JS cannot import TS). */
export const HEARTBEAT_MS = 60_000;
/** The program exits after this long without authenticated activity; always above HEARTBEAT_MS. */
export const IDLE_EXIT_MS = 15 * 60_000;
export const MAX_OP_BODY_BYTES = 8 * 1024 * 1024;
export const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024;
/** Launch codes and session secrets: this many random bytes, base64url. */
export const SECRET_BYTES = 32;

export type WireCode =
  | "signInRequired"
  | "sessionEnded"
  | "programStopped"
  | "networkUnreachable"
  | "microsoft365Only"
  | "notOnThisComputerYet"
  | "unknownOperation"
  | "unsupportedQuery"
  | "badParameter"
  | "nameAlreadyExists"
  | "attachmentTooLarge"
  | "graphError"
  /** The organization's IT has not approved Mordecai; the page transport passes it through as the "notApproved" kind (src/lib/connector-error.ts). */
  | "notApproved"
  /** The account fence: the call carried an account counter older than the program's (section 18). */
  | "accountChanged";

/** What the app reads from a failed result: `status` and `message` (src/lib/files-cmr.ts, src/lib/directory.ts). */
export interface WireError {
  status: number;
  code?: WireCode;
  message: string;
}
/** A typed call rides the same shape as a connector operation: `tableName` is its area and `operationName` its method ("files", "read"), `parameters` its arguments (ops/handler.ts CallTable). */
export interface Call {
  tableName: string;
  operationName: string;
  parameters?: Record<string, unknown>;
}
/** The body of POST OP_PATH: a call in its envelope, which the page transport (src/lib/local-route/transport.ts) fills in. */
export interface OpRequest extends Call {
  /** The account counter the window last saw (the account fence, docs/specs/local-route.md section 18). */
  account: number;
}
export interface OpResult<T> {
  success: boolean;
  data: T;
  error?: WireError;
  fileName?: string;
}
/** The program's answer to POST OP_PATH: `bytes` (base64) becomes `data: Uint8Array` in the shim. */
export interface OpResponse {
  success: boolean;
  data?: unknown;
  bytes?: string;
  fileName?: string;
  error?: WireError;
}
/** The generated client's Seam: `getClient(dataSources).executeAsync({ connectorOperation })`. */
export interface ConnectorClient {
  executeAsync<P, R>(op: { connectorOperation?: { tableName: string; operationName: string; parameters?: P } }): Promise<OpResult<R>>;
}
export interface SessionState {
  configured: boolean;
  signedIn: boolean;
  pending: boolean;
  failed: boolean;
  network: boolean;
  /** An admin's consent is required: the organization's IT has not approved Mordecai. The window shows the approval link. */
  notApproved: boolean;
  /** Only with `notApproved`: the link IT opens to approve Mordecai, built from the settings (config.ts approvalLink). */
  approvalLink?: string;
  heartbeatMs: number;
  /** The account counter: it goes up at every sign-out and every change of signed-in account (the account fence). */
  account: number;
}
