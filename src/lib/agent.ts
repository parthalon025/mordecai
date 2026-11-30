import { MicrosoftCopilotStudioService } from "../../generated";

// Gestalt, the Copilot Studio agent (schema name below), called through the
// signed-in user's own Copilot Studio connection.
export const AGENT_NAME = "Gestalt";
// Where the agent is published (Microsoft 365 Copilot), from its share link.
export const AGENT_COPILOT_URL = "https://m365.cloud.microsoft/chat/?titleId=T_04ea268a-d0d9-3b0f-bca2-a3fe521b691f";
// "Gestalt for Mordecail": the copy built for this app. Same roster file as
// the original Gestalt (Default_Team_Strengths_Tracker_477db2).
const AGENT_SCHEMA = "Default_Gestalt_for_Mordecail_62f4d9";
// Required by the synchronous "execute and wait" API but not used by it.
const NOTIFICATION_PLACEHOLDER = "https://notificationurlplaceholder";
// The environment that contains the agent. Leave undefined when the agent is
// in the same Power Platform environment as this app; set it to the agent's
// environment ID otherwise (the connector's optional "Environment ID" input).
const AGENT_ENVIRONMENT_ID: string | undefined = undefined;

/** The agent exists but can't be called from an app (for example, its harness). */
export class AgentUnreachableError extends Error {
  readonly status = 422;
  constructor() {
    super("agent unreachable from app");
    this.name = "AgentUnreachableError";
  }
}

// The connector reports an unsupported agent as a normal, unfinished reply
// carrying this sentence, not as an HTTP error.
const UNSUPPORTED_AGENT = /doesn'?t support agents built with the GitHub Copilot harness/i;

export interface AgentReply {
  text: string;
  conversationId: string | null;
  completed: boolean;
}

// The generated client types this response as void; the documented shape is
// { responses: string[], lastResponse: string, conversationId, completed }.
// Accept only that shape (possibly with a lower-case or wrapped variant) and
// reject anything else instead of showing an empty answer.
function readReply(data: unknown): AgentReply {
  const obj = (data && typeof data === "object" ? data : null) as Record<string, unknown> | null;
  if (!obj) throw new Error("The agent returned an unexpected response.");
  const responses = Array.isArray(obj.responses)
    ? obj.responses.filter((r): r is string => typeof r === "string" && r.trim().length > 0)
    : [];
  const last = typeof obj.lastResponse === "string" ? obj.lastResponse : "";
  const text = responses.length > 0 ? responses.join("\n\n") : last;
  const conversationId =
    typeof obj.conversationId === "string"
      ? obj.conversationId
      : typeof obj.ConversationId === "string"
        ? obj.ConversationId
        : null;
  const completed = obj.completed === undefined ? true : obj.completed === true;
  if (UNSUPPORTED_AGENT.test(text) || UNSUPPORTED_AGENT.test(last)) throw new AgentUnreachableError();
  if (!text && completed) throw new Error("The agent returned an empty response.");
  return { text, conversationId, completed };
}

export async function askAgent(message: string, conversationId: string | null): Promise<AgentReply> {
  const result = await MicrosoftCopilotStudioService.ExecuteCopilotAsyncV2(
    AGENT_SCHEMA,
    {
      message,
      locale: typeof navigator !== "undefined" && navigator.language ? navigator.language : "en-US",
      notificationUrl: NOTIFICATION_PLACEHOLDER,
    },
    conversationId ?? undefined,
    AGENT_ENVIRONMENT_ID,
  );
  if (!result.success) {
    console.error("agent call failed", result.error);
    throw result.error;
  }
  return readReply(result.data as unknown);
}

/**
 * A user-safe explanation for a failed agent call. Setup problems (agent not
 * found, not callable, no access) get a specific next step; anything else
 * stays generic. The upstream message is never shown.
 */
export function agentErrorMessage(error: unknown): string {
  const status =
    error && typeof error === "object" && typeof (error as { status?: unknown }).status === "number"
      ? (error as { status: number }).status
      : undefined;
  if (status === 401)
    return `Your sign-in to Copilot Studio has expired. Reconnect the Copilot Studio connection with your work account, then try again.`;
  if (status === 403)
    return `You don't have access to ${AGENT_NAME}. Ask its owner to share it with you.`;
  if (error instanceof AgentUnreachableError || status === 400 || status === 404 || status === 422)
    return `${AGENT_NAME} can't be called from this app: apps reach agents built on the standard harness, and this agent runs on the GitHub Copilot harness (or in another environment). Open it in Microsoft 365 Copilot instead. Adding profiles, recording pairings and removing people also work right here in the app.`;
  return `Couldn't reach ${AGENT_NAME}. Try again in a moment.`;
}

/** True when the error means the agent can't be called from the app at all (not a passing failure). */
export function isAgentUnreachable(error: unknown): boolean {
  if (error instanceof AgentUnreachableError) return true;
  const status =
    error && typeof error === "object" && typeof (error as { status?: unknown }).status === "number"
      ? (error as { status: number }).status
      : undefined;
  return status === 400 || status === 404 || status === 422;
}
