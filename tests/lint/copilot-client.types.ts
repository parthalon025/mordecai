// Compiled by tests/lint/check.mjs, not by tsc -p tsconfig.app.json (which covers src only). src/lib/agent.ts reaches the generated
// Copilot Studio client through import.meta.glob, so tsc never compares the call it makes with the generated client's interface. This does:
// it fails to compile when a regenerated client takes different parameters or answers with another shape.
import type { MicrosoftCopilotStudioService as Generated } from "../../generated/services/MicrosoftCopilotStudioService";
import type { CopilotStudioService } from "../../src/lib/agent";

export const generatedClientFitsTheCall: CopilotStudioService = null as unknown as typeof Generated;
