// User-safe copy for a failed generated-connector call (`IOperationResult.error`,
// or that error rethrown inside a query). A connector blocked by a DLP / ACP
// policy is named as such so the user knows to ask an administrator; every
// other failure stays generic. The upstream message is never echoed: a policy
// block's body carries tenant and environment ids.
import { CONNECTOR_POLICY_STATUS } from "./connector-policy-monitor";
import { productName } from "@/lib/skin";

const CONNECTOR_POLICY_MARKER =
  "data loss prevention (dlp) or advanced connector policies";

function field(error: object, key: "status" | "code" | "message" | "cause"): unknown {
  return key in error ? (error as Record<string, unknown>)[key] : undefined;
}

export function isConnectorPolicyBlock(error: unknown, depth = 0): boolean {
  if (!error || typeof error !== "object" || depth > 3) return false;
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

/**
 * A failure only the On this computer route gives (docs/specs/local-route.md, section 11), read from the error's
 * code; null for every other failure, which is all a failure under CMR ever is.
 */
export type RouteFailure = "microsoft365Only" | "stopped" | "signIn" | "network" | "tooLarge" | "notHere" | "accountChanged";

export function routeFailure(error: unknown): RouteFailure | null {
  const code = error && typeof error === "object" ? field(error, "code") : undefined;
  switch (code) {
    case "microsoft365Only":
      return "microsoft365Only";
    case "programStopped":
    case "sessionEnded":
      return "stopped";
    case "signInRequired":
      return "signIn";
    case "networkUnreachable":
      return "network";
    case "attachmentTooLarge":
      return "tooLarge";
    case "accountChanged":
      return "accountChanged";
    case "notOnThisComputerYet":
    case "unknownOperation":
    case "unsupportedQuery":
    case "badParameter":
      return "notHere";
    default:
      return null;
  }
}

/** The one sentence for each route failure; the route's own words live only here. */
export function routeFailureMessage(kind: RouteFailure): string {
  switch (kind) {
    case "microsoft365Only":
      return `This works only in ${productName()} for Microsoft 365, not on this computer.`;
    case "stopped":
      // wording-ok: the name of the icon the installer creates, the same in every Skin
      return `${productName()} stopped on this computer. Start it again with the Mordecai icon.`;
    case "signIn":
      return "Your Microsoft 365 sign-in has ended. Sign in again in the window that opened.";
    case "network":
      return "Can't reach Microsoft 365 from this computer. Check your connection or proxy.";
    case "tooLarge":
      return "The PDF is too big to email from this computer. Download it and send it yourself.";
    case "notHere":
      return `This doesn't work on this computer yet. It works in ${productName()} for Microsoft 365.`;
    case "accountChanged":
      // The account fence (docs/specs/local-route.md, section 18): sign-out, or a different account signing in.
      // wording-ok: the name of the icon the installer creates, the same in every Skin
      return `${productName()} was signed out, or another work account signed in, since this window opened. Open it again from the Mordecai icon.`;
  }
}

export function connectorErrorMessage(error: unknown, connector: string): string {
  if (isConnectorPolicyBlock(error)) {
    return `${connector} is blocked by your organization's data policy for this environment. Ask an administrator to allow the ${connector} connector, then reload the app.`;
  }
  return `Couldn't load data from ${connector}. Try again.`;
}
