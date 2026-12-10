// Test-only typed calls (docs/specs/local-route.md, section 20) for the suites that exercise the typed call table while
// the program's own table (CALLS in local/src/ops/index.ts) is empty: local-calls at the dispatch Interface, local-http
// through the operation endpoint and local-transport through the page transport (both by startTestServer's `calls`).
// Each reads or writes the fake Graph the way an area's handler will. They go once CALLS holds the real calls.
// Never imported by anything in local/ (tests/lint/local-route.mjs).
import { BadParameter, callTable, ok, type CallSpec } from "../../local/src/ops/handler.ts";
import { drivePath } from "../../local/src/ops/onedrive.ts";

export type ProbeCalls = {
  /** A OneDrive file's text, by path. */
  "probe.read": CallSpec<{ path: string }, { text: string }>;
  /** Replaces a OneDrive file's text, by path. */
  "probe.save": CallSpec<{ path: string; text: string }, { saved: true }>;
  /** The display names of people whose name starts with a term, at most `top` (10 when left out). */
  "probe.find": CallSpec<{ term: string; top?: number }, { names: string[] }>;
  /** No arguments and no request. */
  "probe.ping": CallSpec<Record<never, never>, { ok: true }>;
};

export const PROBE_CALLS = callTable<ProbeCalls>({
  "probe.read": {
    fields: { path: "required" },
    args: (raw) => ({ path: drivePath(raw.path).encoded }),
    run: async (args, ctx) => {
      const res = ok(await ctx.graph.request({ method: "GET", path: `/me/drive/root:/${args.path}:/content`, expect: "bytes", safeToRepeat: true }));
      return { text: new TextDecoder().decode(res.bytes) };
    },
  },
  "probe.save": {
    fields: { path: "required", text: "required" },
    args: (raw) => {
      if (typeof raw.text !== "string") throw new BadParameter("text");
      return { path: drivePath(raw.path).encoded, text: raw.text };
    },
    run: async (args, ctx) => {
      // An unconditional PUT: safe to repeat (local/src/graph.ts, GraphRequest.safeToRepeat).
      ok(await ctx.graph.request({ method: "PUT", path: `/me/drive/root:/${args.path}:/content`, body: new TextEncoder().encode(args.text), expect: "json", safeToRepeat: true }));
      return { saved: true };
    },
  },
  "probe.find": {
    fields: { term: "required", top: "optional" },
    args: (raw) => {
      if (typeof raw.term !== "string" || raw.term === "" || raw.term.length > 100) throw new BadParameter("term");
      if (raw.top !== undefined && (typeof raw.top !== "number" || !Number.isInteger(raw.top) || raw.top < 1)) throw new BadParameter("top");
      return { term: raw.term, top: raw.top };
    },
    run: async (args, ctx) => {
      const res = ok(await ctx.graph.request({ method: "GET", path: "/users", query: { $filter: `startswith(displayName,'${args.term.replaceAll("'", "''")}')`, $top: String(args.top ?? 10) }, expect: "json", safeToRepeat: true }));
      return { names: ((res.json as { value?: { displayName: string }[] }).value ?? []).map((u) => u.displayName) };
    },
  },
  "probe.ping": { fields: {}, args: () => ({}), run: async () => ({ ok: true }) },
});
