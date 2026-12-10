// The handler Interface every connector file implements, and the failures a handler throws. Graph failures keep
// Graph's status (a missing file must stay 404: src/lib/drive.ts reads it as "no file yet") with a fixed sentence
// per status class, never Graph's own text (docs/specs/local-route.md, section 3).
import type { GraphPort, GraphResponse } from "../graph.ts";
import type { Log } from "../log.ts";
import type { OpResponse, WireCode } from "../wire.ts";

export interface OpContext {
  graph: GraphPort;
  /** The signed-in Manager's directory id, read once per account (GET /me?$select=id). */
  meId(): Promise<string>;
  /** Config fullProfiles: other people's job title, department and office are requested. */
  fullProfiles: boolean;
  log: Log;
}
export type Handler = (params: Record<string, unknown>, ctx: OpContext) => Promise<OpResponse>;

/** A parameter the handler refuses (named in the program only; the value is never logged). */
export class BadParameter extends Error {
  constructor(param: string) {
    super(`Bad parameter: ${param}`);
    this.name = "BadParameter";
  }
}

/** A Graph answer the handler did not map itself: its status reaches the app, with a fixed sentence. */
export class GraphFailure extends Error {
  readonly status: number;
  readonly code: WireCode;
  constructor(status: number, code: WireCode = "graphError") {
    super(failureMessage(status));
    this.name = "GraphFailure";
    this.status = status;
    this.code = code;
  }
}

/**
 * The fixed sentence for a failed Graph status. Only 404's names "not found": src/lib/drive.ts's isNotFound also
 * matches the message, so any other status must never say it.
 */
export function failureMessage(status: number): string {
  if (status === 404) return "The item was not found in Microsoft 365.";
  if (status === 403) return "Microsoft 365 refused this request for your account.";
  if (status === 409) return "That item already exists or changed in Microsoft 365.";
  if (status === 429) return "Microsoft 365 is busy right now. Try again in a moment.";
  if (status >= 500) return "Microsoft 365 had a problem answering. Try again in a moment.";
  return "Microsoft 365 didn't accept this request.";
}

/** Throws GraphFailure for any status of 400 and up; returns the response otherwise. */
export function ok(res: GraphResponse): GraphResponse {
  if (res.status >= 400) throw new GraphFailure(res.status);
  return res;
}

/** Graph JSON without its "@odata.*" annotations. */
export function withoutAnnotations(o: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) if (!k.startsWith("@odata.")) out[k] = v;
  return out;
}

/** Base64 text of bytes, for the wire. */
export const base64 = (b: Uint8Array): string => Buffer.from(b.buffer, b.byteOffset, b.byteLength).toString("base64");
