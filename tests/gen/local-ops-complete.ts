// The program answers every operation the app calls (docs/specs/local-route.md, section 20, "The completeness suite over
// time"). What the app calls is counted from typed calls, never from a pattern over call sites: every call in src/ that
// the TypeScript checker resolves to an operation of a generated client (generated/services), named as the client sends
// it, "<dataSourceName>.<operation>". A call made on a local variable, an alias or a client found with a glob counts too.
// What answers them: the program's typed call table (CALLS), its remaining connector names (OPS, and PENDING for the ones
// it does not answer yet), and the SDK stand-in, which answers Copilot Studio in the page (ANSWERED_IN_PAGE). A new call
// in the app fails here until one of them takes it. It shrinks as each area moves and is deleted with the last connector name.
import { createRequire } from "node:module";
import path from "node:path";
import type * as TS from "typescript";
import { ANSWERED_IN_PAGE } from "@/lib/local-route/data-client";
import { CALLS, dispatch, OPS, PENDING } from "../../local/src/ops/index.ts";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const REPO = path.resolve(process.cwd(), "../..");
const ts = createRequire(path.join(REPO, "package.json"))("typescript") as typeof TS;

/** The generated clients that a Module types by its own description instead of the class (the client is found with a glob, which tsc can't follow). tests/lint/copilot-client.types.ts proves each generated client fits its description. */
const DESCRIBED_BY: Record<string, { file: string; client: string }> = {
  CopilotStudioService: { file: "src/lib/agent.ts", client: "MicrosoftCopilotStudioService" },
};

/** Every connector operation the app calls, "<dataSourceName>.<operation>", with the files that call it. */
function typedConnectorCalls(): Map<string, Set<string>> {
  const rel = (f: string) => path.relative(REPO, f).replaceAll("\\", "/");
  const config = ts.readConfigFile(path.join(REPO, "tsconfig.app.json"), (f) => ts.sys.readFile(f));
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, REPO);
  const program = ts.createProgram({ rootNames: parsed.fileNames, options: { ...parsed.options, noEmit: true, incremental: false, tsBuildInfoFile: undefined } });
  const checker = program.getTypeChecker();

  // Each generated client: its class name, the data source it sends as tableName, and its operations' names.
  const tableOf = new Map<string, string>();
  const operations = new Set<string>();
  for (const sf of program.getSourceFiles()) {
    if (!rel(sf.fileName).startsWith("generated/services/")) continue;
    for (const cls of sf.statements.filter(ts.isClassDeclaration)) {
      const source = cls.members.find((m): m is TS.PropertyDeclaration => ts.isPropertyDeclaration(m) && m.name.getText(sf) === "dataSourceName");
      if (cls.name && source?.initializer && ts.isStringLiteral(source.initializer)) tableOf.set(cls.name.text, source.initializer.text);
      for (const m of cls.members) if (ts.isMethodDeclaration(m)) operations.add(m.name.getText(sf));
    }
  }
  ok(tableOf.size >= 7, `the generated clients are read: ${[...tableOf.keys()].join(", ")}`);

  /** The generated client a resolved declaration belongs to, or null. */
  const clientOf = (decl: TS.Declaration): string | null => {
    const owner = decl.parent;
    const file = rel(decl.getSourceFile().fileName);
    if (ts.isClassDeclaration(owner) && owner.name && file.startsWith("generated/services/")) return owner.name.text;
    if (ts.isInterfaceDeclaration(owner) && DESCRIBED_BY[owner.name.text]?.file === file) return DESCRIBED_BY[owner.name.text]!.client;
    return null;
  };
  /** The name a call's callee goes by (x.Op, x["Op"], or a bare Op taken out of a client), when it is one of a client's operations: only those are resolved. */
  const calleeName = (e: TS.Expression): string | null => {
    const name = ts.isPropertyAccessExpression(e) ? e.name.text : ts.isElementAccessExpression(e) && ts.isStringLiteralLike(e.argumentExpression) ? e.argumentExpression.text : ts.isIdentifier(e) ? e.text : null;
    return name && operations.has(name) ? name : null;
  };

  const called = new Map<string, Set<string>>();
  for (const sf of program.getSourceFiles()) {
    if (!rel(sf.fileName).startsWith("src/")) continue;
    const visit = (n: TS.Node) => {
      if (ts.isCallExpression(n) && calleeName(n.expression)) {
        const decl = checker.getResolvedSignature(n)?.declaration;
        const client = decl && !ts.isJSDocSignature(decl) ? clientOf(decl) : null;
        const table = client ? tableOf.get(client) : undefined;
        if (client) ok(!!table, `${client} is a generated client with a data source (${rel(sf.fileName)})`);
        if (table) {
          const key = `${table}.${calleeName(n.expression)}`;
          called.set(key, (called.get(key) ?? new Set()).add(rel(sf.fileName)));
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return called;
}

/* ---------- What the app calls, counted from typed calls ---------- */
const called = typedConnectorCalls();
// 27 operations in the design's table (section 16), and release 1.14.0's person lookup by directory id.
ok(called.size === 28, `the app calls 28 connector operations (${called.size}: ${[...called.keys()].sort().join(", ")})`);
ok(called.get("microsoftcopilotstudio.ExecuteCopilotAsyncV2")?.has("src/lib/agent.ts") === true, "Ask Gestalt's call is counted, made on a local variable on the client the agent Module finds with a glob");
ok(called.has("office365users.UserProfile_V2"), "release 1.14.0's person lookup by directory id is counted");

/* ---------- What answers them: the typed call table, the remaining connector names, and the page ---------- */
const typed = Object.keys(CALLS);
const inPage = Object.keys(ANSWERED_IN_PAGE);
const names: [string, readonly string[]][] = [
  ["the typed call table", typed], ["the program's connector names", Object.keys(OPS)], ["the program's pending names", PENDING], ["the page", inPage],
];
const answered = new Map<string, string>();
for (const [where, list] of names) for (const key of list) {
  ok(!answered.has(key), `${key} is answered once (${answered.get(key)} and ${where})`);
  answered.set(key, where);
}
for (const key of called.keys()) ok(answered.has(key), `${key} is answered by the program, pending, or answered in the page`);
for (const [key, where] of answered) if (where !== "the typed call table") ok(called.has(key), `${key} (${where}) is an operation the app calls`);
ok(inPage.join() === "microsoftcopilotstudio.ExecuteCopilotAsyncV2", `Copilot Studio counts as answered in the page, and only it (${inPage.join(", ")})`);
ok(ANSWERED_IN_PAGE["microsoftcopilotstudio.ExecuteCopilotAsyncV2"]?.code === "microsoft365Only", "with the Microsoft-365-only failure");
ok(typed.length === 0, `the typed call table is empty until the wire Module's list reaches this branch with the Files move (${typed.join(", ")})`);
ok(Object.keys(OPS).sort().join() === [
  "office365users.DirectReports_V2", "office365users.Manager_V2", "office365users.MyProfile_V2", "office365users.SearchUserV2", "office365users.UserPhoto_V2",
  "onedriveforbusiness.GetFileContentByPath", "onedriveforbusiness.GetFileMetadataByPath",
].join(), "S2 answers the five Office 365 Users calls and the two OneDrive reads by path");

/* ---------- What the app hears for each kind of name ---------- */
const ctx = { graph: { request: async () => { throw new Error("no request expected"); } }, meId: async () => "", fullProfiles: false, log: { write() {} } };
for (const key of PENDING) {
  const [tableName, operationName] = key.split(".");
  const r = await dispatch({ tableName, operationName, parameters: {} }, ctx);
  ok(r.success === false && r.error?.status === 501 && r.error.code === "notOnThisComputerYet", `${key}: 501 notOnThisComputerYet`);
}
for (const key of inPage) {
  const [tableName, operationName] = key.split(".");
  const r = await dispatch({ tableName, operationName, parameters: {} }, ctx);
  ok(r.error?.status === 400 && r.error.code === "unknownOperation", `${key}, answered in the page, is a name the program does not know (${r.error?.status} ${r.error?.code})`);
}
const unknown = await dispatch({ tableName: "office365users", operationName: "UpdateMyProfile", parameters: {} }, ctx);
ok(unknown.error?.status === 400 && unknown.error.code === "unknownOperation", "an operation the app never calls: 400 unknownOperation");
for (const body of [{}, null, [], { tableName: "office365users" }, { tableName: "../x", operationName: "MyProfile_V2" }, { tableName: "a".repeat(65), operationName: "b" }, { tableName: "constructor", operationName: "prototype" }]) {
  const r = await dispatch(body, ctx);
  ok(r.error?.status === 400 && r.error.code === "unknownOperation", `a malformed request ${JSON.stringify(body)?.slice(0, 30)}: 400`);
}
const odd = await dispatch({ tableName: "office365users", operationName: "MyProfile_V2", parameters: [1] }, ctx);
ok(odd.error?.status === 400 && odd.error.code === "badParameter", "parameters that are not an object: 400 badParameter");

console.log(`local-ops-complete: ${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
