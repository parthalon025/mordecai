// How a logic suite scripts the generated connector clients and reads what the app asked them.
//   connectors.answer("Office365UsersService", "MyProfile_V2", { success: true, data: { id: "me" } });
//   connectors.answer("OneDriveforBusinessService", "GetFileContentByPath", (path) => ({ success: true, data: "…" }));
//   await somethingTheAppDoes();
//   connectors.calls(); // [{ connector: "Office365UsersService", operation: "MyProfile_V2", args: [...] }, …] in call order
// `connector` is the generated client's exported name (the one src imports), `operation` its static method's name and `args`
// the arguments as the app passed them. An operation no suite scripted answers { success: false, error: { status: 404, message: "stub" } }
// (DEFAULT_ANSWER). The state lives for one suite's run (each suite is its own process); `reset()` clears it within a suite.
import { connectorScript, DEFAULT_ANSWER as DEFAULT } from "../stub/generated.mjs";

export type ConnectorCall = { connector: string; operation: string; args: unknown[] };
/** What an operation answers: a value, or a function of the call's arguments (it may return a promise, or throw to reject the call). */
export type ConnectorAnswer = unknown | ((...args: any[]) => unknown); // eslint-disable-line @typescript-eslint/no-explicit-any

export const DEFAULT_ANSWER = DEFAULT as { readonly success: false; readonly error: { readonly status: 404; readonly message: "stub" } };
export const connectors = connectorScript as {
  /** Sets what `connector`'s `operation` answers from now on, replacing an earlier answer for it. */
  answer(connector: string, operation: string, answer: ConnectorAnswer): void;
  /** Every call so far, across all connectors, in order. A copy: editing it never changes the log. */
  calls(): ConnectorCall[];
  /** Forgets every set answer and every logged call. */
  reset(): void;
};
