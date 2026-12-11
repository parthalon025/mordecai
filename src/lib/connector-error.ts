// User-safe copy for a failed generated-connector call (`IOperationResult.error`,
// or that error rethrown inside a query). A connector blocked by a DLP / ACP
// policy is named as such so the user knows to ask an administrator; every
// other failure stays generic. The upstream message is never echoed: a policy
// block's body carries tenant and environment ids.
//
// It is also the one reader of the failures only the On this computer route gives (spec #94, "Failure reading"): a thrown
// error carrying one of the route's codes reads as one of eight kinds, each with its own sentence, and a Graph error no
// handler maps, or an argument the route turned down, reads by its status class. Under CMR (Microsoft 365) no failure
// carries those codes, so every failure there reads as before.
//
// A TypeError that names a method of src/lib/connector-actions.json (a method the setup tool left out of the connector code for a
// data policy) reads as a block of that action, with its connector and feature (spec #317).
import { CONNECTOR_POLICY_STATUS } from "./connector-policy-monitor";
import { productName } from "@/lib/skin";
import ACTIONS from "./connector-actions.json";

const CONNECTOR_POLICY_MARKER =
  "data loss prevention (dlp) or advanced connector policies";

function field(error: object, key: "status" | "code" | "message" | "cause"): unknown {
  return key in error ? (error as Record<string, unknown>)[key] : undefined;
}

/** One action Mordecai calls, from the list setup checks (src/lib/connector-actions.json), with the connector it belongs to. */
export type ListedAction = { method: string; action: string; feature: string; connector: string };

const LISTED: ListedAction[] = ACTIONS.flatMap((c) => c.actions.map((a) => ({ method: a.method, action: a.action, feature: a.feature, connector: c.name })));

/** The words of a connector's name, lower case: "OneDrive for Business" is onedrive, for, business. */
const wordsOf = (text: string): string[] => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/**
 * The listed actions a thrown TypeError names, or none. A method the setup tool left out of the connector code is no function
 * when called: "e.Method is not a function" (V8, Firefox), or "... ('e.Method' is undefined)" (Safari). The owner's name is
 * minified; the method's is not. The error may be the cause of another (three causes down at most).
 */
function namedActions(error: unknown, depth = 0): ListedAction[] {
  if (!error || typeof error !== "object" || depth > 3) return [];
  if (error instanceof TypeError) {
    const message = error.message;
    const method = /\.([\w$]+) is not a function/.exec(message)?.[1] ?? /'[\w$.]*\.([\w$]+)' is undefined/.exec(message)?.[1];
    const found = method ? LISTED.filter((a) => a.method === method) : [];
    if (found.length) return found;
  }
  return namedActions(field(error, "cause"), depth + 1);
}

/** Whether a failure is a TypeError naming a method of the list: a data policy left it out, so a retry cannot help. */
export function isBlockedActionError(error: unknown): boolean {
  return namedActions(error).length > 0;
}

/**
 * The listed entry (action, connector, feature) a thrown TypeError names, or null. A method two connectors share is settled by
 * `connector`: an entry matches when every word of the caller's name is a word of the entry's connector name (ignoring case:
 * "OneDrive" is OneDrive for Business, "Outlook" is Office 365 Outlook); with none or several matching, null.
 */
export function blockedActionOf(error: unknown, connector = ""): ListedAction | null {
  const named = namedActions(error);
  if (named.length <= 1) return named[0] ?? null;
  const asked = wordsOf(connector);
  const matching = asked.length ? named.filter((a) => asked.every((w) => wordsOf(a.connector).includes(w))) : [];
  return matching.length === 1 ? matching[0]! : null;
}

export function isConnectorPolicyBlock(error: unknown, depth = 0): boolean {
  if (!error || typeof error !== "object" || depth > 3) return false;
  if (depth === 0 && isBlockedActionError(error)) return true;
  if (field(error, "status") === CONNECTOR_POLICY_STATUS) return true;
  const message = field(error, "message");
  if (
    typeof message === "string" &&
    message.toLowerCase().includes(CONNECTOR_POLICY_MARKER)
  ) {
    return true;
  }
  return isConnectorPolicyBlock(field(error, "cause"), depth + 1);
}

/** The route's failure kinds: what a Manager is told, whatever the call (the program's wire codes map to them below). */
export type RouteFailure = "microsoft365Only" | "stopped" | "signIn" | "network" | "tooLarge" | "notHere" | "notApproved" | "accountChanged";

const KIND_OF_CODE: Record<string, RouteFailure> = {
  microsoft365Only: "microsoft365Only",
  programStopped: "stopped",
  sessionEnded: "stopped",
  signInRequired: "signIn",
  networkUnreachable: "network",
  attachmentTooLarge: "tooLarge",
  notOnThisComputerYet: "notHere",
  unknownOperation: "notHere",
  unsupportedQuery: "notHere",
  notApproved: "notApproved",
  accountChanged: "accountChanged",
};
/** The code of a Graph error no handler maps: it keeps the status, which the sentences read by class. */
const GRAPH_CODE = "graphError";
/**
 * The code of an argument the route turned down (spec #94: a search term that is too long). The feature works on this route, so it
 * is no route kind: it reads as the class of a request Microsoft 365 didn't accept (400), whatever status it carries.
 */
const BAD_PARAMETER = "badParameter";

/** The first error in this one's cause chain (itself first, three causes down at most) whose code is a route code, or null: a CMR failure has none. */
function routeError(error: unknown, depth = 0): { code: string; error: object } | null {
  if (!error || typeof error !== "object" || depth > 3) return null;
  const code = field(error, "code");
  if (typeof code === "string" && (code === GRAPH_CODE || code === BAD_PARAMETER || Object.hasOwn(KIND_OF_CODE, code))) return { code, error };
  return routeError(field(error, "cause"), depth + 1);
}

/** Which of the route's kinds this failure is, read from its code and never from a status; null for every other failure. */
export function routeFailure(error: unknown): RouteFailure | null {
  const found = routeError(error);
  return found && Object.hasOwn(KIND_OF_CODE, found.code) ? KIND_OF_CODE[found.code]! : null;
}

/** The one sentence for each route kind; the route's own words live only here. Each shows the Skin's product name where the Dungeon Skin shows Mordecai. */
export function routeFailureMessage(kind: RouteFailure): string {
  const product = productName();
  switch (kind) {
    case "microsoft365Only":
      return `This works only in ${product} for Microsoft 365, not on this computer.`;
    case "stopped":
      // wording-ok: the name of the icon the installer creates, the same in every Skin
      return `${product} stopped on this computer. Start it again with the Mordecai icon.`;
    case "signIn":
      return "Your Microsoft 365 sign-in has ended. Sign in again in the window that opened.";
    case "network":
      return "Can't reach Microsoft 365 from this computer. Check your connection or proxy.";
    case "tooLarge":
      return "The PDF is too big to email from this computer. Download it and send it yourself.";
    case "notHere":
      return `This doesn't work on this computer yet. It works in ${product} for Microsoft 365.`;
    case "notApproved":
      return `Your organization hasn't approved ${product} to read your Microsoft 365 data. Ask an administrator for the approval, then sign in again.`;
    case "accountChanged":
      // The account fence (docs/specs/local-route.md, section 18): sign-out, or a different account signing in.
      // wording-ok: the name of the icon the installer creates, the same in every Skin
      return `${product} was signed out, or another work account signed in, since this window opened. Open it again from the Mordecai icon.`;
  }
}

/**
 * The sentence for a Graph error no handler maps, by the class of its status, or null when the failure is worth repeating (a timeout,
 * throttling or a server failure: the generic sentence says to try again) or the status is no HTTP failure. Never Graph's own text,
 * and only 404 says "not found".
 */
function graphStatusMessage(status: number): string | null {
  if (!Number.isInteger(status) || status < 400 || status > 599) return null;
  if (status === 408 || status === 429 || status >= 500) return null;
  switch (status) {
    case 401:
      return "Microsoft 365 turned down your sign-in for this request. Sign in again, then try again.";
    case 403:
      return "Microsoft 365 refused this request. Ask the owner of what you asked for to share it with you.";
    case 404:
      return "That was not found in Microsoft 365. It may have been moved or deleted.";
    case 409:
    case 412:
      return "That changed in Microsoft 365 while you were working. Reload, then try again.";
    default:
      return "Microsoft 365 didn't accept this request. Trying again won't change that.";
  }
}

export function connectorErrorMessage(error: unknown, connector: string): string {
  const kind = routeFailure(error);
  if (kind) return routeFailureMessage(kind);
  if (isBlockedActionError(error)) {
    const listed = blockedActionOf(error, connector);
    // wording-ok: the name of the icon the installer creates, the same in every Skin
    if (listed) return `Your organization's data policy blocks ${listed.action} on ${listed.connector}, so ${listed.feature} won't work. Ask your IT admin to allow it, then use the Update Mordecai icon.`;
    // wording-ok: the name of the icon the installer creates, the same in every Skin
    return `Your organization's data policy blocks an action on ${connector}, so this won't work. Ask your IT admin to allow it, then use the Update Mordecai icon.`;
  }
  if (isConnectorPolicyBlock(error)) {
    return `${connector} is blocked by your organization's data policy for this environment. Ask an administrator to allow the ${connector} connector, then reload the app.`;
  }
  const graph = routeError(error);
  const status = graph?.code === BAD_PARAMETER ? 400 : graph ? field(graph.error, "status") : undefined;
  const byClass = typeof status === "number" ? graphStatusMessage(status) : null;
  return byClass ?? `Couldn't load data from ${connector}. Try again.`;
}

/**
 * A bare 403 from a connector: either the organization's data policy blocks the connector for apps (Microsoft says such
 * blocks often come back as 403, not 442) or this person has no access to the thing asked for. The two look alike from
 * here, so both are said, with who to ask for each. `what` is the thing asked for ("Gestalt").
 */
export function connectorForbiddenMessage(connector: string, what: string): string {
  return `${connector} refused the request. Either your organization's data policy blocks the ${connector} connector for apps (ask an administrator to allow it), or you don't have access to ${what} (ask its owner to share it with you).`;
}
