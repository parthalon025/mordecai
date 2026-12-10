// The Graph port's compile-time cases (docs/specs/local-route.md, section 17, the one retry rule). Nothing here runs:
// the gate's `tsc -p local/tsconfig.json` is the test, and a "// @ts-expect-error" line that stops erroring is itself
// an error. tests/gen/local-graph.ts proves the rule at run time.
import type { GraphPort } from "../../local/src/graph.ts";

type Request = Parameters<GraphPort["request"]>[0];
type Batch = Parameters<GraphPort["batch"]>[0];

// A call that states whether repeating it is safe: compiles, alone and inside a batch.
export const stated: Request = { method: "GET", path: "/me", expect: "json", safeToRepeat: true };
export const statedBatch: Batch = [{ method: "GET", path: "/me", safeToRepeat: true }];

// A call that states nothing about repeating does not compile.
// @ts-expect-error safeToRepeat is missing
export const unstated: Request = { method: "GET", path: "/me", expect: "json" };

// Nor does a sub-request of a batch.
// @ts-expect-error safeToRepeat is missing from the sub-request
export const unstatedBatch: Batch = [{ method: "GET", path: "/me" }];
