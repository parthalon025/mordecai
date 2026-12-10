// The typed call table beside today's connector dispatch (docs/specs/local-route.md, section 20): a typed call and a
// connector name both pass the endpoint's one name check and reach their handler; an unknown name is refused before any
// request; an argument that fails validation sends nothing to Graph; Graph failures keep their status. The compile-time
// half (a call with no handler does not compile) is tests/local/call-table-types.ts, run by the gate's tsc.
// The list of calls here is test-only: the wire Module's real list (FilesCalls) came with the Files move, and #121 binds the table to it.
import path from "node:path";
import { createGraph } from "../../local/src/graph.ts";
import { BadParameter, callTable, ok as okGraph, type CallSpec, type OpContext } from "../../local/src/ops/handler.ts";
import { CALLS, dispatch, OPS, PENDING } from "../../local/src/ops/index.ts";
import { drivePath } from "../../local/src/ops/onedrive.ts";
import { NetworkUnreachable, SignInRequired } from "../../local/src/tokens.ts";
import { createFakeGraph, ELENA, PRIYA, type FakeGraph } from "../local/fake-graph.ts";
import { createFakeTokens } from "../local/fake-tokens.ts";
import { op, openWindow } from "../local/session.ts";
import { sampleDist, startTestServer } from "../local/start-test-server.ts";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const REPO = path.resolve(process.cwd(), "../..");
process.env.MORDECAI_LOCAL_TEST = "1";

/* ---------- A test-only list of calls, and a handler for each ---------- */
type TestCalls = {
  "probe.read": CallSpec<{ path: string }, { text: string }>;
  "probe.find": CallSpec<{ term: string; top?: number }, { names: string[] }>;
  "probe.ping": CallSpec<Record<never, never>, { ok: true }>;
};
const probes = callTable<TestCalls>({
  "probe.read": {
    fields: { path: "required" },
    args: (raw) => ({ path: drivePath(raw.path).encoded }),
    run: async (args, ctx) => {
      const res = okGraph(await ctx.graph.request({ method: "GET", path: `/me/drive/root:/${args.path}:/content`, expect: "bytes", safeToRepeat: true }));
      return { text: new TextDecoder().decode(res.bytes) };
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
      const res = okGraph(await ctx.graph.request({ method: "GET", path: "/users", query: { $filter: `startswith(displayName,'${args.term.replaceAll("'", "''")}')`, $top: String(args.top ?? 10) }, expect: "json", safeToRepeat: true }));
      return { names: ((res.json as { value?: { displayName: string }[] }).value ?? []).map((u) => u.displayName) };
    },
  },
  "probe.ping": { fields: {}, args: () => ({}), run: async () => ({ ok: true }) },
});

const calling = (name: string, parameters?: unknown) => {
  const [tableName, operationName] = name.split(".");
  return { tableName, operationName, ...(parameters === undefined ? {} : { parameters }) };
};
const logged: Record<string, unknown>[] = [];
/** The real Graph Adapter over a fresh fake Graph; `graph.log` is the request log. */
function setup(over: { signedOut?: boolean } = {}): { graph: FakeGraph; ctx: OpContext } {
  const graph = createFakeGraph({ files: { "/a/b.json": '{"hello":"world"}' } });
  const tokens = createFakeTokens({ signedIn: !over.signedOut });
  const adapter = createGraph({ cloud: "global", tokens, fetch: graph.fetch, sleep: async () => {} });
  return { graph, ctx: { graph: adapter, meId: async () => ELENA.id, fullProfiles: false, log: { write: (e: Record<string, unknown>) => void logged.push(e) } } };
}

/* ---------- A typed call and a connector name reach their handlers through one dispatch ---------- */
{
  const { graph, ctx } = setup();
  const typed = await dispatch(calling("probe.read", { path: "/a/b.json" }), ctx, probes);
  ok(typed.success && (typed.data as { text: string }).text === '{"hello":"world"}', `a typed call reaches its handler (${JSON.stringify(typed).slice(0, 80)})`);
  const api = graph.log.filter((e) => e.path.startsWith("/v1.0/"));
  ok(api.length === 1 && api[0]!.method === "GET" && api[0]!.path === "/v1.0/me/drive/root:/a/b.json:/content", `it made the one Graph request its handler makes (${api.map((e) => e.path)})`);

  graph.log.length = 0;
  const connector = await dispatch(calling("office365users.MyProfile_V2", {}), ctx, probes);
  ok(connector.success && (connector.data as { id: string }).id === ELENA.id, "a connector name reaches its handler through the same dispatch");
  ok(graph.log.length === 1 && graph.log[0]!.path === "/v1.0/me", `with its own request (${graph.log.map((e) => e.path)})`);

  const none = await dispatch(calling("probe.ping"), ctx, probes);
  ok(none.success && (none.data as { ok: boolean }).ok === true, "a typed call with no arguments needs no parameters");
  const pending = await dispatch(calling(PENDING[0]!), ctx, probes);
  ok(pending.error?.status === 501 && pending.error.code === "notOnThisComputerYet", "a pending connector name still answers 501 beside a typed table");
  ok(graph.log.length === 1, "and neither of those two made a request");
}

/* ---------- An unknown name is refused before any request ---------- */
{
  const { graph, ctx } = setup();
  const unknown = ["probe.nothing", "nothing.read", "office365users.Nothing", "probe.READ"];
  for (const name of unknown) {
    const r = await dispatch(calling(name, { path: "/a/b.json" }), ctx, probes);
    ok(r.success === false && r.error?.status === 400 && r.error.code === "unknownOperation", `${name}: 400 unknownOperation (${r.error?.status})`);
  }
  for (const body of [{}, null, [], "probe.read", { tableName: "probe" }, { operationName: "read" }, { tableName: "../x", operationName: "read" }, { tableName: "probe.read", operationName: "more" }, { tableName: "probe", operationName: "a".repeat(65) }, { tableName: "constructor", operationName: "prototype" }, { tableName: "__proto__", operationName: "read" }, { tableName: "probe", operationName: "toString" }]) {
    const r = await dispatch(body, ctx, probes);
    ok(r.error?.status === 400 && r.error.code === "unknownOperation", `a malformed request ${JSON.stringify(body)?.slice(0, 40)}: 400 unknownOperation`);
  }
  ok(graph.log.length === 0, `none of those sent a request (${graph.log.length})`);
}

/* ---------- An argument that fails validation sends zero requests ---------- */
{
  const { graph, ctx } = setup();
  const refused = async (name: string, parameters: unknown, why: string) => {
    const r = await dispatch(calling(name, parameters), ctx, probes);
    ok(r.success === false && r.error?.status === 400 && r.error.code === "badParameter", `${why}: 400 badParameter (${r.error?.status} ${r.error?.code})`);
  };
  await refused("probe.read", undefined, "no parameters for a call that needs one");
  await refused("probe.read", {}, "an empty record");
  await refused("probe.read", { file: "/a/b.json" }, "a renamed parameter (file for path)");
  await refused("probe.read", { path: "/a/b.json", extra: 1 }, "a stray parameter");
  await refused("probe.read", { path: undefined }, "a parameter that is undefined");
  await refused("probe.read", { path: 7 }, "a value of the wrong type");
  await refused("probe.read", { path: "/a/../b.json" }, "a value the handler refuses (..)");
  await refused("probe.read", { path: "/a/b.json", constructor: 1 }, "a parameter named like an object's own member");
  await refused("probe.read", [], "parameters that are a list");
  await refused("probe.read", null, "parameters that are null");
  await refused("probe.find", { searchTerm: "Pri" }, "a renamed search term: never an empty answer");
  await refused("probe.find", { term: "" }, "a term the handler refuses");
  await refused("probe.find", { term: "Pri", top: "5" }, "an optional parameter of the wrong type");
  await refused("probe.ping", { anything: true }, "a parameter for a call that takes none");
  ok(graph.log.length === 0, `no request reached Graph for any of them (${graph.log.length})`);

  const found = await dispatch(calling("probe.find", { term: "Priya" }), ctx, probes);
  ok(found.success && (found.data as { names: string[] }).names.join() === PRIYA.displayName, `a valid search answers (${JSON.stringify(found.data)})`);
  ok(graph.log.length === 1, "and sends exactly one request");
}

/* ---------- Graph failures keep their status, with a fixed sentence ---------- */
{
  for (const status of [404, 403, 409, 429, 500, 503]) {
    const { graph, ctx } = setup();
    graph.failures.push({ match: /./, status });
    const r = await dispatch(calling("probe.read", { path: "/a/b.json" }), ctx, probes);
    ok(r.success === false && r.error?.status === status && r.error.code === "graphError", `a typed call keeps Graph's ${status} (${r.error?.status})`);
    ok(!!r.error?.message && !r.error.message.includes("/a/b.json"), `its sentence is fixed, with no parameter in it (${status})`);
    ok(status === 404 ? /not found/i.test(r.error!.message) : !/not found/i.test(r.error!.message), `only 404 says "not found" (${status})`);
  }
  const { ctx } = setup();
  const signedOut = await dispatch(calling("probe.read", { path: "/a/b.json" }), { ...ctx, graph: { request: async () => { throw new SignInRequired(); } } }, probes);
  ok(signedOut.error?.status === 401 && signedOut.error.code === "signInRequired", "a typed call whose sign-in ended answers 401 signInRequired");
  const offline = await dispatch(calling("probe.read", { path: "/a/b.json" }), { ...ctx, graph: { request: async () => { throw new NetworkUnreachable(); } } }, probes);
  ok(offline.error?.status === 503 && offline.error.code === "networkUnreachable", "and with no network, 503 networkUnreachable");
  const bug = await dispatch(calling("probe.read", { path: "/a/b.json" }), { ...ctx, graph: { request: async () => { throw new Error("SECRET /a/b.json"); } } }, probes);
  ok(bug.error?.status === 500 && bug.error.code === "graphError" && !JSON.stringify(bug).includes("SECRET"), "a bug in a handler answers 500 with none of its text");
}

/* ---------- The log holds the call's name and outcome, never its arguments ---------- */
{
  logged.length = 0;
  const { ctx } = setup();
  await dispatch(calling("probe.read", { path: "/a/b.json" }), ctx, probes);
  await dispatch(calling("probe.find", { searchTerm: "SECRET-TERM" }), ctx, probes);
  ok(logged.some((e) => e.event === "op" && e.op === "probe.read" && e.status === 200), "the log names the typed call and its status");
  ok(logged.some((e) => e.op === "probe.find" && e.status === 400 && e.code === "badParameter"), "a refused argument is logged as badParameter");
  ok(!JSON.stringify(logged).includes("a/b.json") && !JSON.stringify(logged).includes("SECRET-TERM"), "no argument value is logged");
  ok(logged.every((e) => Object.keys(e).every((k) => ["event", "op", "status", "code", "ms"].includes(k))), "only allowlisted fields are logged");
}

/* ---------- The program's name tables never overlap ---------- */
{
  const shared = Object.keys(CALLS).filter((k) => Object.hasOwn(OPS, k) || PENDING.includes(k));
  ok(shared.length === 0, `no typed call shares a name with a connector operation (${shared})`);
  ok(Object.keys(CALLS).every((k) => /^[A-Za-z0-9_]{1,64}\.[A-Za-z0-9_]{1,64}$/.test(k)), "every typed call is named <area>.<method> in the connector's name form");
}

/* ---------- The endpoint: POST /api/op shares the check and the dispatch ---------- */
{
  const graph = createFakeGraph({ files: { "/a/b.json": '{"hello":"world"}' } });
  const server = await startTestServer({ repo: REPO, distDir: sampleDist(), graph, calls: probes });
  const port = server.program.port;
  const window = await openWindow(port, server.program.issueLaunchCode());
  const typed = await op(port, window, "probe", "read", { path: "/a/b.json" });
  ok(typed.success && (typed.data as { text: string }).text === '{"hello":"world"}', "the endpoint answers a typed call");
  const connector = await op(port, window, "office365users", "MyProfile_V2", {});
  ok(connector.success && (connector.data as { id: string }).id === ELENA.id, "and a connector name");
  const before = graph.log.length;
  const unknown = await op(port, window, "probe", "nothing", {});
  ok(unknown.error?.status === 400 && unknown.error.code === "unknownOperation", "and refuses an unknown name");
  const renamed = await op(port, window, "probe", "read", { file: "/a/b.json" });
  ok(renamed.error?.status === 400 && renamed.error.code === "badParameter", "and refuses a renamed parameter");
  ok(graph.log.length === before, "with no request to Graph for either");
  graph.failures.push({ match: /./, status: 409 });
  const conflict = await op(port, window, "probe", "read", { path: "/a/b.json" });
  ok(conflict.error?.status === 409, `and keeps a Graph failure's status (${conflict.error?.status})`);
  await server.program.stop();
}

console.log(`local-calls: ${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
