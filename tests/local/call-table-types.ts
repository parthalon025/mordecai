// The typed call table's compile-time cases (docs/specs/local-route.md, section 20). Nothing here runs: the gate's
// `tsc -p local/tsconfig.json` is the test, and a "// @ts-expect-error" line that stops erroring is itself an error.
// The list of calls below is test-only; the program's own table (CALLS) binds to the wire Module's list (FilesCalls) with
// the first local Files ticket (#121).
import type { CallSpec, CallTable } from "../../local/src/ops/handler.ts";

type TestCalls = {
  "probe.read": CallSpec<{ path: string; version?: string }, { text: string } | null>;
  "probe.remove": CallSpec<{ path: string }, { removed: boolean }>;
  "probe.ping": CallSpec<Record<never, never>, { ok: true }>;
};

const read: CallTable<TestCalls>["probe.read"] = {
  fields: { path: "required", version: "optional" },
  args: (raw) => ({ path: String(raw.path), version: raw.version === undefined ? undefined : String(raw.version) }),
  run: async (args) => ({ text: args.path }),
};
const remove: CallTable<TestCalls>["probe.remove"] = { fields: { path: "required" }, args: (raw) => ({ path: String(raw.path) }), run: async () => ({ removed: true }) };
const ping: CallTable<TestCalls>["probe.ping"] = { fields: {}, args: () => ({}), run: async () => ({ ok: true }) };

// Every call in the list has a handler: compiles.
export const complete: CallTable<TestCalls> = { "probe.read": read, "probe.remove": remove, "probe.ping": ping };

// A call in the list with no handler does not compile.
// @ts-expect-error "probe.ping" has no handler
export const missing: CallTable<TestCalls> = { "probe.read": read, "probe.remove": remove };

// A handler for a call that is not in the list does not compile.
// @ts-expect-error "probe.write" is not a call
export const extra: CallTable<TestCalls> = { "probe.read": read, "probe.remove": remove, "probe.ping": ping, "probe.write": ping };

// A handler that answers another call's shape does not compile.
// @ts-expect-error the result of "probe.remove" is { removed: boolean }
export const wrongResult: CallTable<TestCalls> = { "probe.read": read, "probe.remove": { ...remove, run: async () => ({ text: "x" }) }, "probe.ping": ping };

// Every argument the list names is declared, required or optional as the list has it.
// @ts-expect-error "version" is an argument of "probe.read" and is not declared
export const undeclared: CallTable<TestCalls>["probe.read"] = { ...read, fields: { path: "required" } };
// @ts-expect-error "version" is optional in the list, so it cannot be declared required
export const wrongKind: CallTable<TestCalls>["probe.read"] = { ...read, fields: { path: "required", version: "required" } };
// @ts-expect-error "extra" is not an argument of "probe.read"
export const unlisted: CallTable<TestCalls>["probe.read"] = { ...read, fields: { path: "required", version: "optional", extra: "optional" } };

// The arguments the handler's run receives are the list's, not a loose record.
// @ts-expect-error "path" is a string in the list
export const wrongArgs: CallTable<TestCalls>["probe.remove"] = { ...remove, run: async (args: { path: number }) => ({ removed: args.path > 0 }) };
