// The On this computer stand-in for the data SDK's getClient (docs/specs/local-route.md, sections 3 and 19). The local
// build (vite.config.local.ts) aliases the SDK's data module here. It answers Ask Gestalt's one Copilot Studio operation
// itself (ANSWERED_IN_PAGE): a Copilot Studio client must be registered in the agent's own tenant (section 11), so the
// program is never asked. Until the areas move, it hands every other connector operation the generated client still sends to the
// window's page transport (transport.ts), which carries it to the program with the session secret and the account
// counter, runs the one sign-in episode and holds the account fence. This Module only reshapes the program's answer for
// the generated client. It imports no SDK package: its types come from the program's wire contract.
import { failure, pageTransport, type Transport } from "./transport";
import type { ConnectorClient, OpResponse, OpResult, WireCode } from "../../../local/src/wire.ts";

/**
 * The connector operations answered here, in the page, with the failure each gets, keyed "<tableName>.<operationName>"
 * as the generated client sends them. The program's names never include them (tests/gen/local-ops-complete.ts).
 */
export const ANSWERED_IN_PAGE: Readonly<Record<string, { status: number; code: WireCode }>> = {
  "microsoftcopilotstudio.ExecuteCopilotAsyncV2": { status: 501, code: "microsoft365Only" },
};

export type IOperationResult<T> = OpResult<T>;

function bytesOf(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** The program's answer as the generated client reads it: `bytes` (base64) becomes `data: Uint8Array`. */
function asResult<R>(answer: OpResponse): OpResult<R> {
  const data = typeof answer.bytes === "string" ? bytesOf(answer.bytes) : answer.data;
  return { success: answer.success === true, data: data as R, ...(answer.error ? { error: answer.error } : {}), ...(answer.fileName ? { fileName: answer.fileName } : {}) };
}

export function createClient(transport: Transport): ConnectorClient {
  return {
    async executeAsync<P, R>(op: { connectorOperation?: { tableName: string; operationName: string; parameters?: P } }): Promise<OpResult<R>> {
      const c = op.connectorOperation;
      if (!c) return asResult<R>(failure(400, "badParameter"));
      const key = `${c.tableName}.${c.operationName}`;
      const here = Object.hasOwn(ANSWERED_IN_PAGE, key) ? ANSWERED_IN_PAGE[key] : undefined;
      if (here) return asResult<R>(failure(here.status, here.code));
      return asResult<R>(await transport.send({ tableName: c.tableName, operationName: c.operationName, parameters: c.parameters as Record<string, unknown> | undefined }));
    },
  };
}

const shared = createClient(pageTransport);

/** The generated client's getClient(dataSources): one client for every connector, over the window's one transport. */
export function getClient(dataSources: unknown): ConnectorClient {
  void dataSources; // every connector goes to the same program, which knows each by its table name
  return shared;
}
