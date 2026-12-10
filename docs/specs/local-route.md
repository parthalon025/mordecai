# Mordecai "On this computer": design

Every relative path is from the repo root. Vocabulary follows CODING_STANDARDS.md "Design vocabulary" (Module, Interface, Seam, Adapter, Depth, Locality, Leverage). Words people see follow GLOSSARY.md: a Manager, their Party, a Crawler; no text says "team".

## 0. Sources and status

- Draft design, two reviews (security: S-1..S-8; repo fit: F1..F13), a second review round (SEC-0..5, C1..C8, F1..F6), the verified Party answer (`minimalDesign`), and the owner decision of 2026-12-09 on permissions. Section 15 lists how every finding was applied.
- Measured, no sign-in and no Microsoft call: the local build with base `/mordecai/` (1m29s; SDK channel code absent from the bundle); `dpapi.node` loaded by file path round-trips on Node 26.13 win32 x64; the `@azure/msal-node-extensions` package entry fails to import without keytar; msal-node 7.2.4 source (PKCE S256, forced `form_post`, loopback listener on `127.0.0.1` that gives the browser `http://localhost:<port>`, `redirectUri` refused without a broker, network through Node's native `fetch`); `NODE_USE_ENV_PROXY=1` routes Node `fetch` through `HTTPS_PROXY` (a fake proxy received `CONNECT graph.example.invalid:443`); esbuild accepts a subpath alias key (`--alias:@microsoft/managed-apps/data=<file>`).
- Built (S2, over the fake Graph and fake tokens only): the program core, the Graph Adapter, the shim, the local build and the seven Office 365 Users and OneDrive read operations; the other 20 answer 501 from `PENDING`. Where the build differs from this design, the section says so and names S2.
- **Amended 2026-12-10 (spec #94; ADR 0017's amendment).** The Seam moves above the generated clients, to four area Interfaces: Files, Directory, Votes, and Calendar and mail. Sections 17 to 21 give the design that replaces the connector-shaped Seam of sections 1 to 3, 6, 11, 12 and 16; each of those sections carries a note where it is superseded. What survives of the committed thin path is the Graph Adapter, the program core, the HTTP guards, sessions, the shell, settings, the log, the token port, the file-id parser, the path and user-id helpers, every Graph request in the directory and OneDrive handlers, the sign-in episode and POST logic of the shim (which becomes the page transport) and the wire constants. What goes is the 10 ms timing coalescer, the builders of connector answer shapes, the string lists of handled and pending operations, the direct generated-client cases in the local suites (deleted as each area moves) and, in the end, the connector-client types on the wire.
- Read from docs, never called: every Graph behaviour in the operation map. Delegated admin consent (Graph permissions reference): User.Read.All Yes; User.ReadBasic.All, User.Read, Sites.ReadWrite.All, Sites.Read.All, Calendars.ReadWrite No.

## 1. What it is

A second route beside Copilot Managed Runtime (CMR). A per-user Node program on the Manager's computer:
1. serves the built app at `http://127.0.0.1:<port>/mordecai/`;
2. holds the Manager's work sign-in (msal-node public client, system browser);
3. answers the app's connector operations by calling Microsoft Graph with the Manager's own delegated token.

The page never sees a token. _Amended (section 17): the Seam moved. As first built, every Microsoft 365 call went through `generated/services/*.ts`, which call `getClient(dataSources).executeAsync({connectorOperation:{tableName, operationName, parameters}})` (the client is created once, at class init: `private static readonly client = getClient(dataSources)`), and that call was the Seam, with CMR's SDK as one Adapter and the local shim as the second. The routes now part above the generated clients, at four area Interfaces, each with a CMR Adapter and a local Adapter; the generated clients are not changed._

### Choices

| Choice | Decision | Why |
|---|---|---|
| Page-to-program Interface | Typed calls from a closed list, sent to the one operation endpoint `POST /mordecai/api/op` through the page transport (section 18). Not a Graph proxy. | The typed call table is an allowlist of 20 calls (21 with release 1.14.0's person lookup); a proxy would let any page script send any Graph request with the Manager's token. _Amended: first built as the 27 connector operations._ |
| Where the Seam is | Above the generated clients, at four area Interfaces (section 17). | Connector dialect, untyped parameters, no version on the connector's file write, a second retry rule and a pattern-counting completeness suite (ADR 0017's amendment). |
| Where decoding lives | In each CMR Adapter, which decodes connector shapes; the local Adapter and the program never see them. | A quirk of one route lives in one Adapter and is checked in one place. |
| Where Graph conversion lives | In the program, one handler per typed call, behind `GraphPort`. | Microsoft 365 is a true external dependency: injected port plus fake Adapter. Handlers are tested with a fake Graph and no browser. |
| Language | TypeScript run directly by Node (type stripping), erasable syntax only, `.ts` import extensions. | Installers require Node major >= 24; type stripping is on by default there. No build step for the program. |
| Sign-in | `@azure/msal-node` 7.2.4 `acquireTokenInteractive`, system browser, loopback redirect. | PKCE S256, state check, `form_post`, listener bound to 127.0.0.1 (read in source). |
| Page credential | Per-session secret in `sessionStorage`, sent as a header. No cookie. | Cookies are not isolated by port (RFC 6265 section 8.5); `sessionStorage` is per origin, so per port. |
| Code location | The program runs only from `<dataDir>/app`, a staged copy in the user-only data folder. | An app folder under `C:\` inherits Modify for Authenticated Users; code there could be replaced by another user. |
| Token cache, Windows | Microsoft's prebuilt `dpapi.node` from `@azure/msal-node-extensions` 5.6.4 loaded by file path, CurrentUser scope. | Package entry fails without keytar; the binary works. |
| Proxy | Node's built-in env proxy (`NODE_USE_ENV_PROXY=1`, `HTTPS_PROXY`, `NO_PROXY`) set by the launcher. | msal-node 7.2.4 uses native `fetch` and has no proxy handling; Node >= 24.0 honours the env proxy for `fetch`. No new dependency. |
| Build | `vite.config.local.ts` merges the LOCKED `vite.config.ts`, adds SDK aliases and `outDir`. | Proven in scratch; CMR build untouched. |
| Mount path | `/mordecai/` | `src/App.tsx` (LOCKED) trusts `BASE_URL` when the pathname starts with it; a root mount broke deep links in an earlier spike. |

## 2. Modules and files

### Package `local/` (own `package.json`; dependencies arrive in slice S7)

| File | Responsibility |
|---|---|
| `local/package.json` | `"type":"module"`, `"private":true`, `engines.node ">=24"`. Exact pins from S7: `@azure/msal-node` 7.2.4, `@azure/msal-node-extensions` 5.6.4. Scripts: `build`, `stage` (S8), `start` (S8), `smoke`, `test:e2e`. |
| `local/package-lock.json` | From S7. Installed only with `npm ci --prefix local --ignore-scripts`. |
| `local/tsconfig.json` | `noEmit`, `strict`, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `allowImportingTsExtensions`, `skipLibCheck`, `module`/`moduleResolution` `nodenext`, `target` and `lib` ES2024 (no DOM: the program is Node only), `types ["node"]` (resolves the root `@types/node`). Includes `main.ts`, `launch.ts`, `stage.ts`, `src`, `../tests/local`. |
| `local/tsconfig.vite.json` | `module esnext`, `moduleResolution bundler`, `allowImportingTsExtensions`, `noEmit`, `types ["node"]`, includes only `../vite.config.local.ts` (its import of the LOCKED `./vite.config` and that file's `./vite-dev-reload` have no extension, which `nodenext` rejects with TS2835). |
| `local/main.ts` (S7; the folder, settings and Adapter wiring built in #128) | Release entry: picks the real folder, settings file, log, token port and Graph Adapter and hands them to `runRelease`. Imports nothing from `tests/`. The only runtime importer of `@azure/msal-node` once real sign-in arrives. The check that it runs from `<dataDir>/app` comes with staging (S8). |
| `local/src/release.ts` (#128) | `runRelease(deps)`: the release entry's logic over injected ports (folder guard, settings text, log, token port, Graph Adapter, clock, exit), so a logic suite starts it with fakes. A failed folder check says its sentence and exits 4; a refused setting is logged by name (`settingRefused` with the key as its code, `settingsFileRefused` for the file); the program's idle exit (`IDLE_EXIT_MS`) stops it and exits 0; a program that cannot listen says one sentence and exits 1. Once listening it writes the running program's record through its `writeRecord` port (#131); a failed write stops the program, says the start-failed sentence and exits 1; a proven control stop exits 0. |
| `local/launch.ts` (S8) | Launcher: finds or starts the program, gets a launch code, opens the window, sets the proxy environment. Thin; logic in `local/src/launcher.ts`. |
| `local/stage.ts` (S8) | Copies the runtime into `<dataDir>/app`. |
| `local/src/program.ts` | `startProgram(deps)`: the one Interface the release entry and the test entry share. |
| `local/src/http.ts` | Request guards and routing as a pure function over a normalized request, plus `node:http` glue and server limits. No framework. |
| `local/src/session.ts` | Launch codes and sessions (secrets); `endAll()` ends every session and unredeemed code for the control sign-out (#131). |
| `local/src/control.ts` (#131) | The launcher's control of a running program, both sides: the four control routes; the request and answer proofs (threat 5), `createControlGate` for the program (admits a request, proves its answer) and `controlRequestHeaders` and `answerIsProven` for the launcher; the record `program.json` (`recordText`, `readRecord`). Its own Module, not part of `session.ts` as first drawn: the program and the launcher (S8) both use it, so the format and the record live in one place. |
| `local/src/shell.ts` | Reads `local/dist/index.html` once, rewrites it into the shell (section 4.4), serves static files. |
| `local/src/wire.ts` | Wire contract shared by the page (the page transport, the shim and boot.js) and the program (types and constants only). |
| `local/src/graph.ts` | `GraphPort` type and the real Adapter: pinned host, bearer header, nextLink check, manual redirects, the batch call, the one retry rule, timeouts, error reduction, network-failure mapping. The only file naming a Graph host. |
| `local/src/tokens.ts` | `TokenProvider` port type, `SignInRequired` and `NetworkUnreachable` errors. |
| `local/src/msal-tokens.ts` (S7) | `TokenProvider` over a structural msal client (`import type` only). |
| `local/src/token-cache.ts`, `protect-dpapi.ts`, `protect-keychain.ts` (S7) | msal `ICachePlugin` over a `Protector`; the two Protector Adapters. |
| `local/src/data-dir.ts` (#128) | Data folder location, creation and protection check (Windows SDDL parse, macOS mode, owner and symlink rule), the pure rules plus `prepareDataDir` over injected ports. |
| `local/src/data-dir-node.ts` (#128) | The ports' real Adapter: the disk, and `whoami` and `icacls` started by their `System32` path (`windowsToolPath`). Also `writeRecordFile`, the one writer of `program.json` (a temp file, then a rename), which the release entry and the test entry share. A second file because the pure rules and a fake disk run in a logic suite and the tools test uses the real Adapter on a temp folder (two Adapters, two callers). |
| `local/src/config.ts`, `local/src/log.ts` | Config loading and validation; allowlisted-field log with rotation. |
| `local/src/launcher.ts` (S8) | Launcher decisions over injected spawn, fetch, files, registry reader. |
| `local/src/ops/index.ts` | Op table `"<tableName>.<operationName>" -> Handler`, `PENDING` list, `dispatch`. |
| `local/src/ops/handler.ts` | The `Handler` and `OpContext` types, the `BadParameter` and `GraphFailure` errors, the fixed sentence per failed status, and the small helpers every connector file shares (`ok`, `withoutAnnotations`, `base64`). Its own file (added in S2) because `index.ts` imports every connector file and each of them needs these: keeping them in `index.ts` makes an import cycle. |
| `local/src/ops/file-id.ts` | One parser: plain item id, or `<driveId>.<itemId>` with drive matching `^b![A-Za-z0-9_-]{20,}$`. |
| `local/src/ops/users.ts`, `onedrive.ts`, `sharepoint-files.ts`, `sharepoint-lists.ts`, `excel.ts`, `outlook.ts`, `m365-only.ts` | One file per connector: parameter validation, Graph requests, conversion to the connector's result shape. |
| `local/pages/boot.js`, `local/pages/status.css` | Page boot (session, state screens, app import, heartbeat) and its styles (app tokens only). |

### Browser side

| File | Responsibility |
|---|---|
| `src/lib/local-route/transport.ts` | The page transport (section 18, #118): the one page-side Module that carries every call to the program. Exports `createTransport(deps)`, `pageTransport` (the window's one transport, which every local Adapter and the shim share) and `failure(status, code)`. |
| `src/lib/local-route/data-client.ts` | Shim (the SDK stand-in). Exports `getClient(_dataSources: unknown): ConnectorClient`, `createClient(transport)`, and `type IOperationResult<T> = OpResult<T>`. Since #118 it hands each connector operation to the page transport and only reshapes the answer. Since #119 it answers Ask Gestalt's one Copilot Studio operation itself (`ANSWERED_IN_PAGE`: 501 `microsoft365Only`) and sends nothing for it. No import from any SDK package (types come from `local/src/wire.ts`), so it compiles unchanged on main and after the SDK rename to `@microsoft/cmr-apps`. |
| `src/lib/local-route/telemetry.ts` | `initializeLogger` no-op and the `Metric` type that `src/lib/connector-policy-monitor.ts` (LOCKED) imports. |
| `vite.config.local.ts` | Local build config (section 9). |
| `src/index.css` | Keeps Tailwind's automatic scan and adds one `@source not` line per local-route path (slice S1): `./lib/local-route`, `../local`, `../tests/local`, `../vite.config.local.ts`, `../docs/specs/local-route.md`, `../docs/adr/0017-on-this-computer-route.md`. `tests/lint/check.mjs` (rule 9, `LOCAL_ROUTE_PATHS`) fails the gate when a line is missing or the import narrows the scan with `source()`. A `source("../src")` narrowing was tried first and rejected: it dropped 12 utilities that only docs name (`docs/app-builder-template.md` tells app code to use `max-w-[250px]` and `w-20`), which changed the CMR stylesheet, its file name and the script's file name. Measured in S1: a default `vite build` of main and of main plus the S1 files, with probe files naming unused utilities in all four excluded code paths, gives byte-identical `index.html`, stylesheet and entry script; the same probe in a scanned path (`tests/`) changes the stylesheet. A new local-route path joins `LOCAL_ROUTE_PATHS` and `src/index.css` in the same change. S2 added two glob lines, `../tests/gen/local-*.ts` and `../tests/lint/local-route*.mjs` (the local-route logic suites and lint live where the gate runs suites and lint, which Tailwind scans). Measured in S2: with probe utilities in a `local-*` suite and in the local-route lint self-test the stylesheet stayed byte-identical; the same probe in `tests/e2e/browser.mjs` (scanned, since the harness uses it too) changed it. |

None of the files in `src/lib/local-route/`, nor `local/src/wire.ts`, is imported by the CMR build.

### Tests

`tests/local/fake-graph.ts` (in-process fake Graph as a `fetch` function, seeded data, request log; each file has a version that goes up on every write and comes back as its eTag, an upload whose If-Match names another version answers 412 and changes nothing, and each behaviour that rests on an assumption carries an `// ASSUMPTION <tag>: ...` line that `tests/gen/local-fake-graph.ts` matches to the first-live-check list in section 21), `tests/local/fake-tokens.ts`, `tests/local/session.ts` (opens a session over HTTP the way a browser does; `asPage(port, secret)` gives a logic suite the window's `sessionStorage` and same-origin `fetch` for the shim; `controlAsLauncher` sends a control request the way the launcher does), `tests/local/call-table-types.ts` and `tests/local/graph-types.ts` (compile-time cases only: `@ts-expect-error` lines the gate's `tsc -p local/tsconfig.json` checks), `tests/local/probe-calls.ts` (test-only typed calls for the suites that drive the call table while `CALLS` is empty), `tests/local/start-test-server.ts` (test entry; also `appFiles()`, the Manager's OneDrive files before any screen renders, and `sampleDist()`, a stand-in for `local/dist` so the logic suites need no local build), `tests/local/smoke.ts` (browserless, CI), `tests/local/e2e.mjs` (browser, by hand), `tests/e2e/browser.mjs` (side-effect-free Playwright and Chromium lookup, moved out of `tests/e2e/harness.mjs`: its `resolvePlaywright()` and `chromePath()` move there taking the `capture` module as an argument, the harness imports them, and the originals are deleted in the same change, as is any copy of the harness's clock-pinning init script the e2e reuses; the output folder comes from the existing `tests/tools/default-out.mjs`. As built in S2 it also holds the test clock, `TEST_TZ` and `TEST_NOW`, which the harness re-exports, and `pinClock(ctx, now)`, the clock-pinning init script both use; `findCapture`/`loadCapture` find the App Builder capture helpers without importing them at load; `tests/e2e/run.mjs` counts it among the files that select every spec), `tests/lint/local-route.mjs` + `tests/lint/local-route.test.mjs`, `tests/gen/local-*.ts`, `tests/tools/local-dpapi.test.mjs`, `tests/tools/local-acl.test.mjs`, `tests/tools/local-proxy.test.mjs`.

## 3. Interfaces

_Amended: this section describes the thin path as committed, which is connector-shaped. Sections 17 to 21 replace its wire contract, shim and dispatch from the Seam up: typed calls instead of `{tableName, operationName, parameters}`, one retry rule in the Graph Adapter, the shim's sign-in episode and POST logic carried into the page transport, and a new wire code `notApproved`. The Graph Adapter, the guards and the ports below it stand._

### Wire contract (`local/src/wire.ts`)

```ts
export const BASE = "/mordecai/";
export const OP_PATH = "/mordecai/api/op";
export const SESSION_PATH = "/mordecai/api/session";
export const SIGN_IN_PATH = "/mordecai/api/sign-in";
export const SESSION_HEADER = "X-Mordecai-Session";
export const SESSION_STORAGE_KEY = "mordecai.localSession";
// Thresholds shared by the shim, the program and boot.js; each lives here once (CODING_STANDARDS.md "Build for everyone").
export const SIGN_IN_WINDOW_MS = 5 * 60_000;   // the shim's sign-in poll and msal-tokens.ts's supersede age
export const SIGN_IN_POLL_MS = 1_000;
export const HEARTBEAT_MS = 60_000;            // boot.js reads it from GET SESSION_PATH (plain JS cannot import TS)
export const IDLE_EXIT_MS = 15 * 60_000;       // a logic suite asserts HEARTBEAT_MS < IDLE_EXIT_MS
export const MAX_OP_BODY_BYTES = 8 * 1024 * 1024;
export const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024;
export const SECRET_BYTES = 32;                // launch codes and session secrets, base64url
export type WireCode = "signInRequired" | "sessionEnded" | "programStopped" | "networkUnreachable"
  | "microsoft365Only" | "notOnThisComputerYet" | "unknownOperation" | "unsupportedQuery"
  | "badParameter" | "nameAlreadyExists" | "attachmentTooLarge" | "graphError" | "notApproved";
export interface WireError { status: number; code?: WireCode; message: string }
export interface OpRequest { tableName: string; operationName: string; parameters?: Record<string, unknown> }
export interface OpResult<T> { success: boolean; data: T; error?: WireError; fileName?: string }
export interface OpResponse { success: boolean; data?: unknown; bytes?: string /* base64 */; fileName?: string; error?: WireError }
export interface ConnectorClient {
  executeAsync<P, R>(op: { connectorOperation?: { tableName: string; operationName: string; parameters?: P } }): Promise<OpResult<R>>;
}
export interface SessionState { configured: boolean; signedIn: boolean; pending: boolean; failed: boolean; network: boolean; heartbeatMs: number }
```

`WireError` matches what the app reads (`status`, `message`; `src/lib/drive.ts` `isNotFound`/`isConflict`, `src/lib/directory.ts` `isNotFound`).

### Shim (`src/lib/local-route/data-client.ts`)

_As built in #118: the POST logic and the sign-in episode below moved, unchanged, into the page transport (`src/lib/local-route/transport.ts`, section 18), which also sends the account counter and holds the account fence. The shim is now `createClient(transport)`: it hands each `connectorOperation` to the window's one transport and turns a `bytes` answer into `data: Uint8Array`, so the shim and every local Adapter share one sign-in episode and one fence. The list below describes the transport's behaviour._

```ts
export function createClient(deps: {
  fetch: typeof fetch;
  secret: () => string | null;          // reads sessionStorage[SESSION_STORAGE_KEY]
  sleep: (ms: number) => Promise<void>;
  now: () => number;
}): ConnectorClient;
export function getClient(_dataSources: unknown): ConnectorClient; // deps resolved at call time from globalThis
```

- `getClient` resolves `globalThis.fetch`, `globalThis.sessionStorage` and timers at each call (the client is created at module init, before boot finishes). A logic suite in Node supplies those globals; the shim has no test hook.
- `executeAsync`: no secret -> `{success:false, error:{status:401, code:"sessionEnded"}}`. Otherwise `POST OP_PATH`, `Content-Type: application/json`, `SESSION_HEADER: <secret>`, `credentials: "same-origin"`.
- HTTP 200 -> the body is the result; a `bytes` field becomes `data: Uint8Array` (`src/lib/payload.ts` accepts bytes).
- HTTP 401 (unknown session) -> `{success:false, error:{status:401, code:"sessionEnded", message}}`. No navigation.
- Network failure -> `{success:false, error:{status:503, code:"programStopped", message}}`. No navigation, no reload. An answer that is not JSON is treated the same.
- Any other HTTP status (a guard's 403, 404, 413 or 415, which the page never provokes) -> `{success:false, error:{status, code:"badParameter", message}}`, the "doesn't work on this computer yet" sentence.
- The shim writes no sentence of its own: `message` is `routeFailureMessage(routeFailure(error))` from `src/lib/connector-error.ts` (section 11), the one owner of the route's sentences, so the shim's text passes `tests/wording` (the product name is a Skin word there).
- Result with `error.code === "signInRequired"` -> one sign-in episode shared by every concurrent call: `POST SIGN_IN_PATH` once, poll `GET SESSION_PATH` every `SIGN_IN_POLL_MS` up to `SIGN_IN_WINDOW_MS` until `signedIn`, then retry the operation once. On timeout or `failed`, return the original failed result. Never navigates.

### Program ports

```ts
type Handler = (params: Record<string, unknown>, ctx: OpContext) => Promise<OpResponse>;
interface OpContext { graph: GraphPort; meId(): Promise<string>; fullProfiles: boolean; log: Log }   // log: S2, for the fullProfilesRefused event

interface GraphPort { request(req: GraphRequest): Promise<GraphResponse> }
interface GraphRequest {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path?: string;          // begins with "/", relative to /v1.0; built only from validated parts through seg()
  nextLink?: string;      // absolute; must start with "<pinned host>/v1.0/"
  query?: Record<string, string>; headers?: Record<string, string>;
  body?: unknown | Uint8Array; expect: "json" | "bytes" | "none";
}
interface GraphResponse { status: number; headers: Record<string, string>; json?: unknown; bytes?: Uint8Array }

interface TokenProvider {
  state(): Promise<SessionState>;
  token(opts?: { forceRefresh?: boolean }): Promise<string>;   // throws SignInRequired or NetworkUnreachable; value goes only to graph.ts
  beginSignIn(): Promise<void>;
  signOut(): Promise<void>;
  onAccountChange(listener: () => void): void;   // sign-out or a different account signing in; clears ctx.meId's cache
}
interface Protector { readonly name: string; protect(p: Uint8Array): Promise<Uint8Array>; unprotect(c: Uint8Array): Promise<Uint8Array> }

interface ProgramDeps {
  config: Config; tokens: TokenProvider; graph: GraphPort; log: Log;
  distDir: string; pagesDir: string;
  now(): number; randomBytes(n: number): Uint8Array;   // n is SECRET_BYTES for codes and secrets, 32 for the control key, 16 for nonces
  control: { key: Uint8Array; pid: number; onStopped(): void };   // #131: the key, the pid every proven answer names, and the call once a proven stop is answered and the server has closed
  idle?: { ms: number; onIdle(): void };  // S7
}
function startProgram(deps: ProgramDeps): Promise<{ port: number; issueLaunchCode(): string; stop(): Promise<void> }>;
```

`dispatch` validates `tableName` and `operationName` against `^[A-Za-z0-9_]{1,64}$`, looks up the handler, and maps thrown errors: `SignInRequired` -> `{status:401, code:"signInRequired"}`; `NetworkUnreachable` -> `{status:503, code:"networkUnreachable"}`; `BadParameter` -> `{status:400, code:"badParameter"}`; `GraphFailure` (below) -> its own status; anything else (a bug in the program) -> `{status:500, code:"graphError"}` (logged by error name only). An operation in `PENDING` -> `{status:501, code:"notOnThisComputerYet"}`; an unknown name -> `{status:400, code:"unknownOperation"}` (from S2: with `PENDING` and `tests/gen/local-ops-complete.ts` holding every operation the app calls, any other name is one the app never sends). Parameters that are not an object -> `{status:400, code:"badParameter"}`; a body that is not JSON answers the same.

Graph failures keep their status (owned by the handler layer, one helper in `local/src/ops/index.ts`). The app branches on the status: `readJson` returns its fallback, `writeByPath` and `mutateFile` create the file, and `deleteFile` counts it done only when `isNotFound` sees 404 (`src/lib/drive.ts`), so a missing file on first run must stay 404, never 500.
- A Graph 4xx or 5xx that a handler does not map in its own row throws `GraphFailure`, which answers `{success:false, error:{status:<Graph's status>, code:"graphError", message:<fixed sentence per status class, never Graph's text>}}`. 404, 409, 403 and 429 keep their numbers; per-row mappings (Manager 403 -> 404, CreateFile 409 -> `nameAlreadyExists`) apply first. The fixed sentence for a status other than 404 never contains "not found" or "404" (`isNotFound` also matches the message).
- 429 or 503 still failing after the Adapter's retries, or carrying `Retry-After` over 30 s (no wait), answers status 429 or 503 with code `graphError`.
- A Graph 401 is retried once after `TokenProvider.token({forceRefresh: true})`; a second 401 throws `SignInRequired`, so the shim starts its sign-in episode.

Real Graph Adapter `createGraph({cloud, tokens, fetch, sleep})`:
- Host from a three-value enum: `global` https://graph.microsoft.com, `usgov` https://graph.microsoft.us, `usgov-dod` https://dod-graph.microsoft.us. Never from env or parameters.
- URL = host + `/v1.0` + path + encoded query. `path` must start with `/` and contain no `..`, `?`, `#`, `//`, `\`. `seg(s)` percent-encodes one segment; path-addressed items encode each segment.
- `nextLink` accepted only when it starts with `<host>/v1.0/`.
- `Authorization: Bearer` only on the pinned host. `redirect: "manual"`; a 302/303/307 with an `https:` Location is followed once with GET and no `Authorization`; anything else is an error.
- Every call states whether repeating it is safe (`safeToRepeat`, required, so a call that states nothing does not compile). 429 with `Retry-After` <= 30 s: wait and retry, at most 2 times, for any call; 503 the same, but only for a call that is safe to repeat (a write that adds something each time, such as sending mail, may have gone through, so it is never sent twice). After that, or with a longer or missing `Retry-After`, the response is returned as it is (the handler layer's rule above turns it into status 429 or 503). Timeout 30 s per request (`AbortSignal.timeout`); a timed-out request answers status 504, which the handler layer's rule passes on as 504 `graphError`.
- 401: one retry with `tokens.token({forceRefresh: true})`; a second 401 throws `SignInRequired`.
- `batch(reqs)`: up to 20 sub-requests (`MAX_BATCH_REQUESTS`) in one `POST /$batch`, each checked like a direct request's path before anything is sent, each stating whether repeating it is safe; more than 20 is refused with no request, and an empty batch sends nothing. Answers come back in the order asked. Throttling inside a batch goes through the same rule: the sub-requests the rule sends again go together in the next batch after the longest wait asked for them, and a whole batch answered 429 or 503 counts as that answer for each sub-request in it.
- A `fetch` rejection (DNS, refused, reset, proxy failure) throws `NetworkUnreachable`.
- Graph error bodies reduce to `{status, code, message}`; the message is never logged and never reaches the page.

Depth: a handler hides validation, path building, paging, error mapping and shape conversion behind `Handler`. Locality: one connector's mapping changes one file and one suite.

## 4. The program's HTTP Interface

### 4.1 Server

Binds `127.0.0.1` only. `headersTimeout` 10 s, `requestTimeout` 30 s, `keepAliveTimeout` 5 s, `maxConnections` 64.

### 4.2 Order of checks on every request (no body is read before step 5)

1. `Host` exactly `127.0.0.1:<port>`, else 403. `localhost` is not accepted (the launcher never uses it; another user can bind `[::1]:<port>`).
2. Path under `/mordecai/`, else 404.
3. Route match (table below), else 404.
4. Route guards:
   - `/api/*`: `Sec-Fetch-Site`, when present, is `same-origin`; `Origin` required on POST and, when present on any method, exactly `http://127.0.0.1:<port>`; `SESSION_HEADER` names a live session (constant-time compare over the secret's SHA-256), else 401; POST needs `Content-Type: application/json`, else 415; `Content-Length` <= `MAX_OP_BODY_BYTES`, else 413.
   - `/control/*` (#131): the exact path and method of one of the four routes, else 404 (step 3); 403 when `Origin` or `Sec-Fetch-Site` is present (a browser sends one with every request it makes on its own, the launcher neither); the proof of threat 5, else 401; `Content-Length` <= 4 KB, else 413. Only a proven request uses up its nonce, and only a proven request counts as activity (threat 14).
5. Body read with the route's cap; over the cap -> 413 and the connection closes.

No response ever carries a CORS header.

### 4.3 Routes

| Route | Caller | Behaviour |
|---|---|---|
| `GET /mordecai/launch?code=` | the window, from the launcher | Valid code (`SECRET_BYTES` random bytes, base64url, as is the session secret it unlocks; single use, 60 s; a failed redemption never touches another code): a document with `<meta name="mordecai-session" content="<secret>">` and `<script type="module" src="/mordecai/boot.js">`; boot stores the secret in `sessionStorage` and calls `location.replace("/mordecai/")`. Used, expired or unknown code: 401 with the static "Open Mordecai from its icon" document: a `<meta name="mordecai-screen" content="noSession">` plus `boot.js`, which shows that screen (so its sentence lives in `boot.js` only). Both documents also link the app's stylesheets, which the shell rewrite collects, so the status screen wears the app's colours. `Cache-Control: no-store`. |
| `GET /mordecai/boot.js`, `/mordecai/status.css` | browser | From `local/pages/`. |
| `GET /mordecai/assets/*` | browser | Exact files from `local/dist/assets/`; 404 when missing (no fallback to the shell). |
| `GET` any other path under `/mordecai/` | browser navigation | The shell (4.4). Never contains a secret. |
| `GET /mordecai/api/session` | boot, page transport | `SessionState`, including `heartbeatMs` (`HEARTBEAT_MS`) and `account`, the account counter (section 18). With a live session it counts as activity (heartbeat). |
| `POST /mordecai/api/sign-in` | boot, page transport | Starts the interactive sign-in or re-opens the pending one. Body `{}`. |
| `POST /mordecai/api/op` | page transport | The account fence, then dispatch: a body whose `account` is not the program's counter answers `{success:false, error:{status:401, code:"accountChanged"}}` before any handler runs (#118). HTTP 200 for every operation result, success or failure; 4xx only when a guard fails. |
| `POST /mordecai/**/__dev/console` | LOCKED `src/lib/console-capture.ts` (`./__dev/console`) | 204; reads and discards at most 64 KB, larger -> 413 and close; never logged. No session needed (the LOCKED caller cannot send the header). |
| `GET /mordecai/control/health`, `POST /mordecai/control/launch`, `POST /mordecai/control/sign-out`, `POST /mordecai/control/stop` (#131) | launcher only | Section 7, threat 5. Each answers 200 JSON with `Cache-Control: no-store`, `X-Mordecai-Pid` and the answer proof. `health` -> `{}`. `launch` -> `{code}`. `sign-out` ends every window session and unredeemed launch code, then calls `TokenProvider.signOut()`, -> `{}`. `stop` -> `{}`; once the answer is sent the server closes and `onStopped` runs (the release entry exits 0). |

Headers on every response: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `X-Frame-Options: DENY`, `Cache-Control: no-store` on documents and `/api/*`.

CSP on every document: `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://api.github.com; worker-src 'self' blob:; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'`. `https://api.github.com` lets the existing update check (`src/lib/update-check.ts`) work, so the first load raises no CSP violation; nothing else outside the origin is allowed. The bundle contains `new Function(` and `WebAssembly.` (3 each); CMR's policy also omits `'unsafe-eval'`, so no journey depends on them.

### 4.4 Shell and boot

At start `shell.ts` reads `local/dist/index.html` and rewrites it: the one `<script type="module" src="/mordecai/assets/index-*.js">` becomes `<meta name="mordecai-entry" content="/mordecai/assets/index-*.js">` plus `<script type="module" src="/mordecai/boot.js">` plus `<link rel="stylesheet" href="/mordecai/status.css">`. Stylesheet and modulepreload links stay. Zero or two entry scripts -> the program refuses to start (log line "built app not found or not recognised").

`boot.js` (plain JS, DOM through `createElement`/`textContent` only):
1. A `mordecai-session` meta present: store its content in `sessionStorage[SESSION_STORAGE_KEY]`, remove the meta, `location.replace("/mordecai/")`, stop.
2. No stored secret: show "Open Mordecai from its icon".
3. `GET /api/session` with the header. 401: drop the secret, show "Open Mordecai from its icon". `configured` false: "not set up". `notApproved` true (section 11): the not-approved screen with the approval link (`approvalLink` in the answer), which ends the window through `endWindow`; the sign-in poll shows it too when a later answer has `notApproved`. `network` true: "can't reach Microsoft 365". Not `signedIn`: sign-in screen; "Sign in" posts `/api/sign-in`, then polls `/api/session` each second; `failed` shows the failure line with the button again.
4. `signedIn`: keep the state's `account` in `sessionStorage[ACCOUNT_STORAGE_KEY]` (the counter every call then carries; nothing later rewrites it), remove the status container, start a heartbeat every `heartbeatMs` from the session answer (`GET /api/session`), `import(entry)`.
5. (#131) At each heartbeat and each window `focus`, the same `GET /api/session`: no answer -> "Mordecai stopped on this computer"; 401 (a control sign-out ended the session) -> "Open Mordecai from its icon". Either way boot stops the heartbeat and the focus check, drops the secret and the account counter, shows the screen and sets `hidden` on every other child of `body` (the app). It never navigates or reloads (threat 18).

Status screens render in a container appended to `body` (not `#root`), styled by `local/pages/status.css` with tokens only. Colours and radius are the app's own custom properties (`--background`, `--foreground`, `--primary`, `--primary-foreground`, `--muted-foreground`, `--radius`), which `src/index.css` defines itself. Spacing and type sizes are not taken from the app: Tailwind emits `--spacing` and `--text-*` only while some utility uses them, so `status.css` defines its own once, in a `:root` block at its top (`--status-space-1..4`, `--status-text-sm`, `--status-text-lg`, `--status-measure`), never in `src/index.css`, so CMR is untouched. `tests/lint/local-route.mjs` fails a colour literal (`#`, `rgb(`, `hsl(`, `oklch(`) or a bare length (`px`, `rem`, `em`) in `local/pages/*.css` outside that `:root` block, with a self-test.

### 4.5 Text people see (Skin-neutral; checked by `tests/gen/local-pages.ts`)

The program is named as its icon names it, "Mordecai". No word from any Skin's words table, no "team".
- No session: "Open Mordecai from its icon" / "This window only works when Mordecai opens it. Close it and start Mordecai from its icon."
- Not set up (a computer with no client id in its settings): "Mordecai isn't set up on this computer yet. Reinstall it from the Mordecai download, or ask IT for Mordecai's settings." It names the two ways to fix it. It no longer says that IT registers Mordecai and hands out a client id: Mordecai has one registration, which each organization's IT approves once (section 8). The boot page and the pages suite say it as a title ("Mordecai isn't set up on this computer yet") and a line ("Reinstall it from the Mordecai download, or ask IT for Mordecai's settings."), built with the release entry (#128).
- Not approved (the organization's IT has not approved Mordecai yet, section 11; #120): "Your organization hasn't approved Mordecai yet" / "Send IT the approval link below. When IT has approved it, close this window and start Mordecai again from its icon." / the link's label "Approval link for IT", then the link as selectable text (it is not an anchor: following it would take the window away). The link is built by the program at runtime from the settings file's client id and the cloud's sign-in host, and reaches the page as `approvalLink` in the session state, only while `notApproved` is true. The screen is Skin-neutral (it says "Mordecai" as the icon does, no Skin word, never "team") and ends the window the way the stopped and no-session screens do (`endWindow`): the heartbeat and focus check stop, the secret and account counter are dropped, and the app is set aside, so the approval link is the only thing on the page. A reload therefore shows the no-session screen, which is why the line says to start Mordecai again from its icon once IT has approved. It is shown from the first session answer, or from the sign-in poll when the answer changes during sign-in. The page's own sentence for the same kind (main's `routeFailureMessage("notApproved")`, which the app shows inside its screens and which carries the Skin's product name) and this screen's sentences are two sentences with one meaning: both ask for IT's approval.
- Sign-in: "Sign in with your work account" / "Mordecai reads your directory, files and calendar from Microsoft 365 with your own account. Your browser opens so you can sign in." / button "Sign in" / pending "Finish signing in in your browser, then come back here." / failed "Sign-in didn't finish. Try again."
- Stopped (#131; an open window finds the program gone): "Mordecai stopped on this computer" / "Start it again with the Mordecai icon. You can close this window."
- Network: "Mordecai can't reach Microsoft 365 from this computer" / "Check your internet connection. If your company uses a proxy, ask IT for its address and add it to Mordecai's settings file. The Mordecai guide shows where."
- Loopback success template: "You're signed in. Go back to the Mordecai window. You can close this tab." Error template: "Sign-in didn't finish. Go back to the Mordecai window and try again."

## 5. Sign-in, scopes, token cache

### 5.1 Scopes (owner decision 2026-12-09)

`User.Read`, `User.ReadBasic.All`, `Files.ReadWrite`, `Sites.ReadWrite.All`, `Calendars.ReadWrite`, `Mail.Send`; msal adds `openid profile offline_access`. With config `fullProfiles: true`, also `User.Read.All` (admin consent always). Each is written as `<graph host>/<name>` so national clouds get the right resource. One list in `local/src/msal-tokens.ts`; a Graph token carries every consented scope, so per-handler lists add no protection.

Without `User.Read.All`, other people's `jobTitle`, `department` and `officeLocation` are not requested; the screens that show them already guard for blanks (`home.tsx`, `crawler-sheet.ts`). With it, they are requested; a 403 on the extended `$select` retries once with the basic set and logs one line `fullProfilesRefused`.

### 5.2 Flow (S7)

1. Boot's "Sign in" or the shim's episode -> `POST /api/sign-in` -> `TokenProvider.beginSignIn()`.
2. `msal-tokens.ts` calls `client.acquireTokenInteractive({scopes, openBrowser, successTemplate, errorTemplate})`. msal starts its listener on 127.0.0.1 at a random port, redirect `http://localhost:<port>`, PKCE S256, state, `form_post`.
3. `openBrowser(url)` checks the URL starts with `https://<login host>/` (`login.microsoftonline.com` for `global`, `login.microsoftonline.us` for the two US clouds), then starts the system browser without a shell: Windows `rundll32 url.dll,FileProtocolHandler <url>`, macOS `/usr/bin/open <url>`. It stores the URL for re-opening.
4. One attempt at a time; a repeat click re-opens the stored URL; an attempt older than `SIGN_IN_WINDOW_MS` (the same constant the shim polls for) is superseded, at most 3 times per program run (msal 7.2.4 has no cancel and its loopback client cannot be injected).
5. Later calls: `acquireTokenSilent` with the cached account. An interaction-required error -> `SignInRequired`. A consent-required error (the consent-required code, or the sign-in errors AADSTS65001 and AADSTS90094), from the interactive or the silent call -> not approved (section 11). A network error -> `NetworkUnreachable`, `state().network` true until the next success.

`msal-tokens.ts` takes `{client: MsalClientLike, isInteractionRequired(e): boolean, isNetworkError(e): boolean, openBrowser, scopes, loginHost, now}`; `MsalClientLike` is a structural interface built with `import type` from `@azure/msal-node` (`acquireTokenInteractive`, `acquireTokenSilent`, `getTokenCache(): {getAllAccounts(), removeAccount()}`). Only `local/main.ts` imports `@azure/msal-node` at runtime (bundling msal-node into a logic suite fails: `Dynamic require of "node:crypto"`). msal config: authority `https://<login host>/<tenant>`, `system.loggerOptions = { piiLoggingEnabled: false, logLevel: Warning, loggerCallback }` where the callback logs only `msalWarning`/`msalError` with no message text.

### 5.3 Token cache (S7)

- `token-cache.ts` implements `ICachePlugin` (`beforeCacheAccess`/`afterCacheAccess`) over a `Protector`. File `<dataDir>/token-cache.bin`, written to a temp file in the same folder then renamed.
- Windows: `protect-dpapi.ts` loads `<app dir>/node_modules/@azure/msal-node-extensions/bin/<process.arch>/dpapi.node` with `createRequire`, CurrentUser scope, fixed entropy `mordecai-on-this-computer-v1`. Never imports the package entry.
- macOS: `protect-keychain.ts` encrypts with AES-256-GCM (`node:crypto`); the 32-byte key lives in the login Keychain (service `mordecai-on-this-computer`, account `token-cache-key`) through `/usr/bin/security -i` with commands on stdin, never argv.
- Protector unavailable (binary blocked, Keychain locked) or cache corrupt: memory-only cache, sign-in on each program start, one log line naming the reason. Plaintext never reaches disk.
- The file is protected by the data folder's permissions (section 8); Node's `mode` is not relied on for Windows.

Refresh tokens for a public client last 90 days; Conditional Access applies to every silent call.

## 6. Party calls (verified Party answer, owner decision)

_Amended: these are the Graph requests behind the Directory Interface's local Adapter (section 17), no longer behind the connector operations of the same names. The walk's batching and the manager refusal change as item 3 and item 4 say._

Same results `src/lib/directory.ts` expects today. Basic fields: `id,displayName,givenName,surname,mail,userPrincipalName`; extended (only with `fullProfiles`): `+jobTitle,department,officeLocation`.
1. `MyProfile_V2` -> `GET /me?$select=<the app's PROFILE_FIELDS>` (all eight readable for oneself under User.Read).
2. `DirectReports_V2(id)` -> `/me/directReports` when `id` is the signed-in Manager's id, else `/users/{id}/directReports`; `$select` = requested fields limited to the allowed set; follows every `@odata.nextLink` (the app's `$top` 200 is ignored: no silent cap); drops `#microsoft.graph.orgContact` entries and entries with no `displayName`; 404 stays 404.
3. Walk: the Directory Interface's reports call takes a whole level of people. The local Adapter sends one call per level, and the program sends one `POST /$batch` per 20 ids, follows every next-page link and returns everyone. The 10 ms timing coalescer and its second retry rule are deleted: a sub-request answered 429 inside a batch goes through the Graph Adapter's one retry rule (section 17). _As built in S2: concurrent calls within 10 ms coalesce into one batch. Since #116 that batch goes through the Graph Adapter's batch call, so its retry of its own is gone; the timer goes with the Directory move._ The Microsoft 365 route's walk keeps its waves of 5 and gets no batching.
4. `Manager_V2(id)` -> `/me/manager` when `id` is the Manager's own id, else `/users/{id}/manager`; A person's manager is `null` when it is missing (404) or when the lookup is refused (403), because Microsoft's pages disagree on which permission covers it. The app calls it only when there are no reports.
5. `SearchUserV2(term, top)` -> `GET /users?$filter=startswith(displayName,'<t>') or startswith(givenName,'<t>') or startswith(surname,'<t>') or startswith(mail,'<t>') or startswith(mailNickname,'<t>') or startswith(userPrincipalName,'<t>')&$select=<basic or extended>&$top=<min(top,999)>`, the fields the connector searches (Microsoft Learn, Office 365 Users connector, "Search for users (V2)"), so a surname or an email prefix finds the same people as under CMR; single quotes doubled in each; empty term with `isSearchTermRequired` -> `{value:[]}` with no request. Result in the connector's PascalCase shape.
6. `UserPhoto_V2(id)` -> `GET /users/{id}/photo/$value`; `id` must be a GUID or a UPN; 404 -> failure 404 (the app shows initials). `ProfilePhoto.Read.All` is not requested.

`ctx.meId()` reads `GET /me?$select=id` once per signed-in account and caches it; `TokenProvider.onAccountChange` (sign-out, or a different account signing in during the same run) clears the cache, so a second Manager's own lookups go to `/me/...`.

## 7. Security model

Assets: the Manager's Graph tokens and the data they reach. Out of scope: malware running as the same OS user (it can call DPAPI as that user).

| # | Threat | Guard |
|---|---|---|
| 1 | A website sends requests to the loopback port (CSRF) | Exact `Origin`; `Sec-Fetch-Site: same-origin`; JSON content type forces a preflight that gets no CORS answer; the session secret is a header a cross-origin page cannot read or send. |
| 2 | DNS rebinding | Exact `Host` on every request before routing. |
| 3 | A server on another loopback port, run by another local user, gets the Manager's browser to visit it | Nothing it can read: no cookie exists; the secret sits in `sessionStorage` of `127.0.0.1:<port>` only; no served document carries it except the single-use launch redemption. |
| 4 | Another OS user connects to the port with a raw client | Every `/api/*` call needs a live session secret; a session needs a launch code; a code needs the control key from the user-only data folder. Codes are single use, 60 s. On macOS the code travels in a 0600 hand-off file, never argv. |
| 5 | Another process squats the port and imitates Mordecai; control requests replayed or forged | The launcher never sends the control key. Each control request carries `X-Mordecai-Nonce` (16 random bytes), `X-Mordecai-Time` (ms) and `X-Mordecai-Proof = HMAC-SHA256(key, "mordecai-control-v1\nrequest\n" + method + "\n" + path + "\n" + port + "\n" + nonce + "\n" + time)`, where `port` is the port the launcher dialled; the program verifies with its own listening port. The program rejects a time more than 30 s off and any nonce seen in the last 60 s. Responses carry `X-Mordecai-Pid` and `X-Mordecai-Proof = HMAC(key, "mordecai-control-v1\nresponse\n" + method + "\n" + path + "\n" + port + "\n" + nonce + "\n" + time + "\n" + pid)`, computed with the program's own port and `process.pid`. The launcher checks the proof with the port it dialled and requires the pid to equal `child.pid` after a spawn, or `program.json`'s pid on reuse. Binding the port defeats a relay: a squatter on a stale port that forwards the launcher's request to the real program, Host rewritten, gets 401 (the request proof names the squatter's port), and could not forge the response proof anyway (measured with a two-server model: without the port, health and launch both verify through the relay and the squatter reads the launch code; with it, health answers 401 and the launcher refuses). The launcher sets `program.json` aside before it spawns, and `main.ts` writes it (temp file, then rename) only after `listen` succeeds. As built in #131 the program side is `local/src/control.ts`: `runRelease` writes the record through its `writeRecord` port after `listen` (`main.ts` is that port: a temp file, mode 0600, then rename), and a failed write stops the program and ends the start with exit 1. |
| 6 | Script injected into the page (connector data is untrusted) | The guard is preventing injection: CSP `script-src 'self'`, React text rendering, and a lint rule (`tests/lint/check.mjs`) that allows `dangerouslySetInnerHTML` only in `src/components/ui/chart.tsx` and bans `innerHTML`, `outerHTML`, `insertAdjacentHTML` and `document.write` in `src` and `local/pages`. The op table limits the kinds of call but does not contain an injected script: it includes reading any reachable file and sending mail, as under CMR. |
| 7 | A handler bug sends the token elsewhere (SSRF) | Pinned host enum; `nextLink` prefix check; redirects followed without `Authorization`; SharePoint site addresses parsed into host and name, used only inside a Graph path, never fetched. |
| 8 | Tokens or data leak through logs | `log.ts` accepts only allowlisted fields: time, event, operation key, status, code, duration. Never a URL, query, header, parameter, body, token, cache content, proxy credential or launch code. Access lines name the route (`launch`, `op`, `shell`), never the path. msal PII logging off. `__dev/console` bodies discarded. |
| 9 | Auth code interception | PKCE S256 plus state; `form_post`. Residual: msal listens on IPv4 only and gives the browser `localhost`; another local user who binds `[::1]:<port>` can receive the code (useless without the verifier) and stall the sign-in; the 5-minute supersede recovers. The fix is the Windows broker (WAM), a later design. |
| 10 | Test path reaches a release | No fake in `local/`; `tests/local/start-test-server.ts` exits 2 unless `MORDECAI_LOCAL_TEST=1`; `tests/lint/local-route.mjs` fails on `MORDECAI_LOCAL_TEST`, `MORDECAI_LOCAL_DATA_DIR`, an import from `tests/`, a Graph host outside `local/src/graph.ts`, a login host outside `local/src/msal-tokens.ts` and `local/src/config.ts`, a runtime import of `@azure/msal-node` outside `local/main.ts`, any import of `@azure/msal-node-extensions`, a non-exact version in `local/package.json`, a missing lockfile when dependencies exist, `MORDECAI_LOCAL_TEST` inside `local/dist` when it exists, a package in `local/package-lock.json` with `hasInstallScript` outside a named allowlist (threat 13), a `.node` or `.dll` file in the staged `node_modules` other than `@azure/msal-node-extensions/bin/<arch>/dpapi.node`, a Windows tool spawned by bare name (section 8), and a colour literal or bare length in `local/pages/*.css` outside its `:root` token block (4.4). Each rule has a self-test. |
| 11 | Clickjacking | `frame-ancestors 'none'`, `X-Frame-Options: DENY`. |
| 12 | Browser extensions in the everyday profile | Reduced, not removed: the window uses a dedicated profile (`--user-data-dir=<dataDir>/window`); machine-wide Edge policies (ExtensionInstallForcelist, UserDataDir) still apply, and the default-browser fallback uses the everyday profile. |
| 13 | Supply chain | Exact pins, committed lockfile, `npm ci --ignore-scripts`, tarballs at least 7 days old, threat 10's checks. `@azure/msal-node-extensions` is used only for its `bin/<arch>/dpapi.node`, yet it pulls in 54 packages, among them `keytar` 7.9.0 (archived upstream, with an install script) and `@azure/msal-node-runtime` (26 MB of WAM broker binaries). `local/package.json` `overrides` points both at an empty stub package (`local/stubs/empty`, its own `package.json`), so neither lands in `node_modules`; the package entry is never imported (threat 10), so nothing loads them. S7 acceptance: the lockfile resolves both to the stub, and the DPAPI round trip (`tests/tools/local-dpapi.test.mjs`) still passes. |
| 14 | Stale listener | The program exits after `IDLE_EXIT_MS` without activity. Only a request that passed the session check, or a verified control proof, counts as activity: a shell GET, a `__dev/console` POST or any request from another website (an `<img>` aimed at the port passes the Host check) does not, so an open tab elsewhere cannot keep the program and its tokens alive. Boot's heartbeat (`HEARTBEAT_MS`, below `IDLE_EXIT_MS`) keeps it alive while a window is open; sessions live in memory. |
| 15 | Program files writable by another user (an app folder under `C:\` inherits Modify for Authenticated Users) | `stage.ts` copies the runtime into `<dataDir>/app`; `main.ts` and `launch.ts` exit 3 unless `realpath(import.meta.dirname)` equals `realpath(<dataDir>/app)` and the data folder passes its protection check. |
| 16 | Data folder readable by others (Node's file `mode` does nothing on Windows) | Section 8: explicit protected ACL on Windows, checked on every start; 0700 plus owner check on macOS; no data-folder override in the release entry. |
| 17 | Body floods and slow clients | Checks before body reads; `MAX_OP_BODY_BYTES` cap on `/api/op`, 64 KB on `__dev/console`, 4 KB elsewhere; server timeouts and connection cap (4.1). |
| 18 | After the program stops, another user's server takes the port and the Manager reloads the window | Residual: that server can show a fake page in the window. It gains no token: the stale session secret is worthless once the program is gone, and the shim never reloads on its own. As built in #131 an open window that finds the program gone says "Mordecai stopped on this computer", drops the secret and sets the app aside, without navigating. |

## 8. Configuration and data folder

Data folder (fixed per user, no override in the release entry):
- Windows: `%LOCALAPPDATA%/Mordecai/OnThisComputer/`.
- macOS: `~/Library/Application Support/Mordecai/OnThisComputer/`.

Protection (`local/src/data-dir.ts`, S7):
- Windows, on creation: `mkdir`, then `icacls <dir> /inheritance:r /grant:r *<user SID>:(OI)(CI)F *S-1-5-18:(OI)(CI)F /q` before any file is written. The user SID comes from `whoami /user /fo csv /nh` and must be a person's SID, `S-1-5-21-…` (a domain or local account) or `S-1-12-1-…` (an Entra-only account, which `S-1-5-21-…` alone would lock out). A link (junction or symlink) where the folder should be fails the check on every system, and the SDDL check also requires full control for the person. Windows tools (`whoami`, `icacls`, `reg`, `rundll32`) are spawned by full path, `windowsToolPath` in `data-dir-node.ts`: `<SystemRoot, else windir, else C:\Windows>\System32\<tool>.exe`, with the data folder as working folder, never by bare name: from a Git Bash environment a bare `whoami` ran GNU coreutils' `whoami`, not Windows'. Every failure stops the program: an unparseable SID, a non-zero exit or unreadable output from `icacls` exits 4 with the sentence below. On every start: `icacls <dir> /save <dir>/acl-check.txt`, read the file as UTF-16LE, parse the SDDL; every allow ACE must name the user SID, `SY`/`S-1-5-18` or `BA`/`S-1-5-32-544`, and the DACL must be protected (`D:P`). Otherwise the program exits 4 with "Mordecai couldn't confirm that only you can open its settings folder on this computer. Ask IT to reinstall Mordecai for your account." (one sentence for every failure above, so it says only what is true of all of them). The SDDL parser is a pure function with its own suite.
- macOS: `mkdir` with 0700; on every start `lstat` must show a directory, not a symlink, owner `process.getuid()`, `(mode & 0o077) === 0`.

Files: `config.json`, `program.json` (pid, port, control key as base64), `token-cache.bin`, `program.log` (rotates at 1 MB, one old file kept), `window/` (browser profile), `launch.html` (macOS, deleted when redeemed), `app/` (staged runtime).

| Setting | `config.json` key | Env override | Validation | Default |
|---|---|---|---|---|
| Client id | `clientId` | `MORDECAI_CLIENT_ID` | GUID | none: "not set up" screen |
| Tenant | `tenant` | `MORDECAI_TENANT` | GUID, a domain name, or `organizations`; `common` and `consumers` rejected | `organizations` (a single-tenant registration needs its tenant id here) |
| Cloud | `cloud` | `MORDECAI_CLOUD` | `global`, `usgov`, `usgov-dod` | `global` |
| Port | `port` | `MORDECAI_PORT` | 1024-65535 (0 only through `startProgram` in tests) | 47821 |
| Full profiles | `fullProfiles` | `MORDECAI_FULL_PROFILES` (`1`) | boolean | false |
| Proxy | `proxy` | `HTTPS_PROXY` | `http://host:port` or `https://host:port`; user info allowed, never logged | none, then the system proxy (section 10) |

**The registration and the approval link.**
- One shared registration, created only by the owner (no agent creates or changes one): a public client without a secret, multi-tenant (accounts in any organizational directory), platform "Mobile and desktop applications", redirect address `http://localhost` with no port and no path. It is not publisher-verified for now. Microsoft's risk-based step-up sends an unverified multi-tenant app to IT approval in every organization, so each organization's IT approves it once, before the first sign-in.
- US Government and DoD each need their own registration, made in that cloud's portal, so the client id differs per cloud.
- The program builds the approval link at runtime from the settings file's client id and the cloud's sign-in host. The not-approved screen shows it, and so does the sign-in screen once the Manager reaches it. The install guide names only the permission list and where the link appears, because a link would carry the client id.
- The client id reaches the program through the settings file or its environment override. The installer's route step writes it from a value supplied at release time (owner decision 2026-12-09), so the public repo never holds it. With none, the window shows the not-set-up sentence (section 4.5). ADR 0001 is amended for this route: IT approves Mordecai's registration once; the Microsoft 365 route still needs no admin setup.

No client id, tenant, email or personal path appears in the repo. The port is stable so `localStorage` (UI preferences in `src/lib/disclosure.ts`, `fun.ts`, `update-check.ts`) keeps one origin.

## 9. Build, gate, CI

`vite.config.local.ts`:

```ts
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig, type UserConfig, type ConfigEnv } from "vite";
import base from "./vite.config";
const HERE = path.dirname(fileURLToPath(import.meta.url));
process.env.VITE_BASE = "/mordecai/";
export default defineConfig(async (env: ConfigEnv) => {
  const inherited: UserConfig = await (typeof base === "function" ? base(env) : base);
  return mergeConfig(inherited, {
    resolve: { alias: [
      { find: /^@microsoft\/(managed|cmr)-apps\/data$/, replacement: path.join(HERE, "src/lib/local-route/data-client.ts") },
      { find: /^@microsoft\/(managed|cmr)-apps\/telemetry$/, replacement: path.join(HERE, "src/lib/local-route/telemetry.ts") },
    ] },
    build: { outDir: path.join(HERE, "local/dist"), emptyOutDir: true },
  });
});
```

`local/dist/` is already ignored (`dist/` in `.gitignore`). Root `package.json`, `tsconfig*.json`, `vite.config.ts`, `eslint.config.js` and `index.html` are protected and stay untouched; scripts live in `local/package.json`:
- `"build": "cd .. && node node_modules/vite/bin/vite.js build --config vite.config.local.ts"`
- `"smoke": "cd .. && node tests/local/smoke.ts"`, `"test:e2e": "cd .. && node tests/local/e2e.mjs"`
- S8: `"stage": "node stage.ts"`, `"start": "node launch.ts"`

Logic-suite pass (`tests/gen/run.sh`, S2): a suite with the line `// Runs on the local route.` is bundled in a fourth pass into `$OUT/local`: no `--external:../../generated`, no `sed` rewrite on that folder, and `--alias:@microsoft/managed-apps/data=$APP/src/lib/local-route/data-client.ts`, `--alias:@microsoft/cmr-apps/data=...` (same file), and the two `/telemetry` aliases to `telemetry.ts`. The app's own modules (`drive.ts`, `directory.ts`, `boss-sources.ts`, `calendar.ts`, `duels.ts`) then reach the shim -> a program started in process on port 0 -> `tests/local/fake-graph.ts`. The suite supplies `globalThis.sessionStorage` and a `globalThis.fetch` that resolves relative URLs against the program's base. Documented in `tests/README.md` next to the other passes.

`scripts/verify.sh` (not LOCKED):
- S2: `node node_modules/typescript/bin/tsc -p local/tsconfig.json --noEmit`; `... -p local/tsconfig.vite.json --noEmit`; `--ignore-pattern 'local/dist/**'` on the ESLint line; `node tests/lint/local-route.mjs`; `node tests/lint/local-route.test.mjs`.
- S7: a guard before the tsc lines that fails with "run: npm ci --prefix local --ignore-scripts" when `local/package-lock.json` exists and `local/node_modules` does not; `node tests/tools/local-dpapi.test.mjs` and `node tests/tools/local-acl.test.mjs` (each prints a skip line off Windows).
- S8: `node tests/tools/local-proxy.test.mjs`.

`.github/workflows/ci.yml` (verify job): S2 adds, after "Production build", `node node_modules/vite/bin/vite.js build --config vite.config.local.ts` and `node tests/local/smoke.ts` (Node 24, no browser). S7 adds `npm ci --prefix local --ignore-scripts` before the gate. CI runs no browser (no Playwright there); the browser e2e runs by hand and its result goes in the commit message, the repo's existing convention.

Never run an install at the worktree root (its `node_modules` is a junction to the main checkout).

## 10. Staging and starting (S8)

Staging: `npm --prefix local run stage` (after `npm ci --prefix local --ignore-scripts` and `npm --prefix local run build`) protects the data folder, deletes `<dataDir>/app`, copies `local/package.json`, `main.ts`, `launch.ts`, `src/`, `pages/`, `dist/`, `node_modules/` into it, and writes `app/stamp.json` (version from `src/lib/versions.ts`). The icon target (installer follow-up) is `node "<dataDir>/app/launch.ts"`.

`launch.ts` (logic in `local/src/launcher.ts`):
1. Location and data-folder checks (threats 15, 16).
2. Read `program.json`. When it names a port, `GET control/health` with a fresh nonce and verify the response proof.
3. Proof good: reuse. Otherwise create a control key (32 random bytes) if none, resolve the proxy, and spawn `process.execPath --disable-warning=ExperimentalWarning <app>/main.ts` detached (`stdio: "ignore"`, `windowsHide: true`) with env `NODE_USE_ENV_PROXY=1`, `HTTPS_PROXY`/`HTTP_PROXY` (when a proxy is known), `NO_PROXY=127.0.0.1,localhost,::1`. Before spawning, the launcher renames the old `program.json` aside and never reads a port or pid from it again (its control key stays in use). Poll for the new `program.json` (written by `main.ts` only after `listen` succeeds) plus `health` until the proof verifies with the dialled port and `pid === child.pid` (30 s, then "Mordecai didn't start. Try again from its icon.").
4. `POST control/launch` -> `{code}`.
5. Window: Windows `msedge.exe --user-data-dir=<dataDir>/window --no-first-run --app=http://127.0.0.1:<port>/mordecai/launch?code=<code>` (Edge looked up in both Program Files folders; missing -> `rundll32 url.dll,FileProtocolHandler <url>`). macOS: write `launch.html` (0600, meta refresh to the launch URL), then `open -na "Microsoft Edge" --args --user-data-dir=... --no-first-run --app=file://<launch.html>`; Chrome with the same arguments when Edge is absent; else `open <launch.html>`.

Proxy resolution order: `config.proxy`; `HTTPS_PROXY` already in the environment; Windows WinINET (`reg query "HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings" /v ProxyEnable` and `/v ProxyServer`; forms `host:port` and `http=..;https=..`); macOS `scutil --proxy` (`HTTPSEnable`, `HTTPSProxy`, `HTTPSPort`). A PAC script (`AutoConfigURL`) is not supported: the network screen tells the Manager to set `proxy`. Proxy values are never logged.

`main.ts`: a port already held by a live instance (proof verifies) -> exit 0; a busy port held by something else -> listen on port 0. In both listening cases it writes `program.json` ({pid, port, control key}) to a temp file in the data folder and renames it into place only after `listen` succeeds. Windows tools in this section (`reg`, `rundll32`) are spawned by full path (section 8). `--sign-out` and `--stop` on `launch.ts` call the matching control routes. As built in #131: the record is `{"pid","port","controlKey"}` and nothing else (`recordText`); `readRecord` takes only a pid, a port number and a 32-byte key. A clean exit leaves the record in place: the launcher's health check finds no proven answer on its port.

## 11. Route failures the app explains (S6)

_Amended: the kinds below gain **not approved**, and the failure reading moves with the Seam (section 17): the page transport writes no sentence of its own, and every sentence and every reading of a thrown error stays in `src/lib/connector-error.ts`. Under CMR none of the new codes occurs, so behaviour there is unchanged._

S2 brought forward the part the shim needs: `RouteFailure`, `routeFailure(error)` (reading the error's `code`) and `routeFailureMessage(kind)` with the six sentences, in `src/lib/connector-error.ts`. The rest of this section (`connectorStatus`, `connectorErrorMessage`, `agentErrorMessage` and the Forms path returning these sentences, and the `isNotFound` fold) stays in S6.

Graph has no Forms responses resource, and a Copilot Studio client must be registered in the agent's own tenant. _As built in S2:_ handlers for `microsoftforms.GetFormDetailsById`, `microsoftforms.GetFormResponseById` and `microsoftcopilotstudio.ExecuteCopilotAsyncV2` return `{success:false, error:{status:501, code:"microsoft365Only"}}` and send no request. _Under the amendment:_ the local Votes Adapter answers its two Forms methods with the Microsoft-365-only failure on the page and makes no call, and the SDK stand-in (section 19) answers the Copilot Studio operation the same way. None of the three reaches the program.

The app learns the route's failure kinds once, at the owning Module `src/lib/connector-error.ts`: `routeFailure(error): "microsoft365Only" | "stopped" | "signIn" | "network" | "tooLarge" | "notHere" | "notApproved" | "accountChanged" | null` (reads `error.code`) and `routeFailureMessage(kind)`:
- microsoft365Only: "This works only in <productName()> for Microsoft 365, not on this computer."
- stopped (`programStopped`, `sessionEnded`): "<productName()> stopped on this computer. Start it again with the Mordecai icon." The icon's name is the same in every Skin, so that one word carries `// wording-ok: the name of the icon the installer creates, the same in every Skin`, the waiver `whats-new.tsx` already uses for the Update icon. The rest is Skin words (the wording check rejects a bare "Mordecai" anywhere else in `src/`).
- signIn: "Your Microsoft 365 sign-in has ended. Sign in again in the window that opened."
- network: "Can't reach Microsoft 365 from this computer. Check your connection or proxy."
- tooLarge (`attachmentTooLarge`): "The PDF is too big to email from this computer. Download it and send it yourself." Trying again never helps, so the sentence does not say to.
- notHere (`notOnThisComputerYet`, `unknownOperation`, `unsupportedQuery`, `badParameter`): "This doesn't work on this computer yet. It works in <productName()> for Microsoft 365." No retry advice.
- notApproved (`notApproved`): the sentence that names the approval IT must give. The page's sentence is main's (`routeFailureMessage("notApproved")`, which says "Your organization hasn't approved <productName()> to read your Microsoft 365 data. Ask an administrator for the approval, then sign in again."); the not-approved screen outside the app has its own Skin-neutral sentences, recorded in section 4.5. Where it comes from on this route: the interactive or silent sign-in answers that an admin's consent is required (the consent-required error, or AADSTS65001 or AADSTS90094). The program then sets a `notApproved` field in the session state, which the sign-in screen shows together with the approval link, and answers app calls with the wire code `notApproved`, which the page transport passes through as its own kind. On the Microsoft 365 route nothing new is added: not approved is read from a refusal (403) or a policy block (442), through the existing policy-block reading and the forbidden sentence from release 1.13.3.
- accountChanged (`accountChanged`, the account fence of section 18; added by #118): "<productName()> was signed out, or another work account signed in, since this window opened. Open it again from the Mordecai icon." The icon's name carries the same waiver as the stopped sentence. Spec #94 lists the seven kinds above it; this eighth one is the fence's, so the window can say what happened and the one way back in.
- `graphError` stays with the generic connector sentence ("Couldn't load data from X. Try again."), since it can be retried.

A Graph error no handler maps keeps its status, and each status class gets a fixed sentence, never Graph's own text; a sentence for any status other than 404 never says "not found".

_As built in #120:_ the token port's `TokenProvider.state()` carries `notApproved`, and `token()` throws `ConsentRequired` (`local/src/tokens.ts`) once a sign-in has answered that an admin's consent is required. The operation endpoint answers it `{status: 403, code: "notApproved"}` with no Graph request. `GET session` carries `notApproved` and, only then, `approvalLink`, which `config.ts`'s `approvalLink()` builds: `https://<cloud's sign-in host>/<tenant>/adminconsent?client_id=<client id>`, with the tenant setting "organizations" written as "common" (the consent page takes no "organizations"; this and the page's acceptance of the Manager's own tenant are assumptions for the owner's first live check, section 21). The page transport's sign-in episode stops at the first check that reports `notApproved` and retries the call once, so the program's own answer reaches the app as the `notApproved` kind instead of a five-minute wait. A Graph status no handler maps reaches the page as `graphError` with its status, and the app reads its class's sentence. Tests: `local-config` (the link per cloud), `local-http` (the state and the wire code over the endpoint), `local-transport` (the kind on a fake clock, the episode, and the class sentences over the program), `local-pages` (the screen's sentences and its end-of-window behaviour).

The same Module holds the one reader of an error's status and code (`connectorStatus(error): {status?: number; code?: string}`); `routeFailure` and `classify` in `src/lib/boss-forms.ts` read through it. In the S6 change, the status readers fold into it: `drive.ts`'s `isNotFound` (status 404, or a message naming 404 or "not found") and `isStatus404` (status only) move there unchanged, and `directory.ts`'s private `isNotFound`, which is the status-only rule, is replaced by `isStatus404`, so no caller's behaviour changes.
`connectorErrorMessage`, `agentErrorMessage` (`src/lib/agent.ts`) and the Forms error path (`classify` in `src/lib/boss-forms.ts`) return these sentences first; under CMR none of these codes occurs, so CMR behaviour is unchanged. Boss Rooms keep their Excel and SharePoint list sources on this route. The telemetry shim is a no-op, so the connector policy banner never rises here.

## 12. Test plan (tests/README.md conventions)

_Amended: section 20 gives the test plan of the area Interfaces (contract suites, the CMR pass, the local pass, the page transport and the completeness suite over time). The suites below are the thin path's, and the direct generated-client cases in them are deleted as each area moves._

Logic suites (`tests/gen/*.ts`, each in its own node process; `// Runs on the local route.` marks suites that drive app modules through the shim):

| Suite | Slice | Proves |
|---|---|---|
| `local-http.ts` | S2 | Every check in 4.2 with a passing and a failing request (wrong Host 403, `localhost` Host 403, missing or wrong Origin on POST 403, `Sec-Fetch-Site: cross-site` 403, no or unknown session header 401, wrong content type 415, oversize 413 before any body read, path outside `/mordecai/` 404, missing asset 404 not shell, `__dev/console` 204 and 413 over 64 KB); launch code single use and 60 s expiry; the shell never contains a session secret; launch redemption document carries one; server timeout values; launch codes and session secrets decode to `SECRET_BYTES` bytes, and 1,000 wrong codes all get 401 while a valid code still redeems; idle exit on a fake clock: after `IDLE_EXIT_MS` of shell GETs, `__dev/console` POSTs and sessionless `/api` calls only, `onIdle` fires, while authenticated heartbeats keep it from firing; `HEARTBEAT_MS < IDLE_EXIT_MS`. S8 adds control proofs: good proof, stale time, reused nonce, a health proof replayed as a launch proof (401), Origin present (403), a proof made for another port (401), and a relaying server that forwards to the program with Host rewritten gets 401. As built in #131: the pure order of the control checks (Host, route and method 404, `Origin` or `Sec-Fetch-Site` 403 before the proof is asked, proof 401, then 413 over 4 KB); proofs made from this section's literal text; a time 30 s off either way passes and 30.001 s fails; a reused nonce 401, also 29 s later; a proof under another key 401 without using up its nonce; launch returns a code that redeems; replay across endpoints both ways 401; the answer proof holds only for the dialled port and the pid; the relay gets 401 with Host rewritten and 403 without; a forged sign-out or stop changes nothing; a proven sign-out ends the sessions and the pending code and signs the fake tokens out; a proven stop answers, then nothing listens and `onStopped` runs once; proven health checks each minute keep the program from idling out, refused ones (another key, a stale time, another port, an `Origin`) do not. The operation endpoint (moved here from `local-calls` in the #117 review): a typed call and a connector name are both answered, an unknown name answers 400 `unknownOperation`, a renamed parameter 400 `badParameter`, a pending connector name 501 and a body that is not JSON 400 `badParameter`, none of them with a Graph request, and a typed call keeps Graph's 409. |
| `local-pages.ts` | S2 | Shell rewrite (one entry, refuses zero or two), CSP header exact, every sentence in 4.5, no Skin word and no "team". #131 adds `boot.js` in a happy-dom window once the app runs: after a proven stop the next heartbeat shows the stopped screen, hides the app, stops the heartbeat and drops the secret; after a proven sign-out a focus check shows "Open Mordecai from its icon"; after another work account signs in (the account counter moves on) the next heartbeat shows the same screen, while the same account signing in again changes nothing; none of them navigates. |
| `local-graph.ts` | S2 | Real Adapter with a fake `fetch`: host per cloud, bearer only on the pinned host, `nextLink` outside the host rejected, redirect followed without `Authorization`, non-https redirect refused, 429 `Retry-After` (30 s waited, over 30 s not), a final 429 or 503 (retries used up, or `Retry-After` over 30 s) answering its status, a write not safe to repeat retried on 429 and never on 503 (a conditional write with `If-Match` among them), a call that states nothing about repeating failing to compile (`tests/local/graph-types.ts`, typechecked with the program), the batch call (20 sub-requests in one POST, answers in the order asked, 21 refused with no request) and throttling inside it under the same rule (also for the program's own batched report lookups), 401 retried once with a forced refresh then `SignInRequired`, an unmapped 404 or 500 keeping its status with code `graphError` and a fixed message, timeout, error reduction, `fetch` rejection -> `NetworkUnreachable`; `program.log` contains neither `test-token`, a launch code, nor any parameter value. |
| `local-transport.ts` | #118 | The page transport on a scripted fetch and a fake clock: the request and its envelope (the call plus the account counter); no secret or counter, an unknown session (401) -> `sessionEnded` with no request; a failed connection or an answer that is not JSON -> `programStopped`; each `message` equals `routeFailureMessage` for its kind; the sign-in episode: one `POST /api/sign-in` for concurrent `signInRequired` results, a session check every second for exactly the 5-minute window, one retry, the original failure on timeout or a failed sign-in; the fence: the program's `accountChanged` latches the window, which refuses every later call with no request; nothing ever navigates. Then over the program, the fake Graph and fake tokens: after a second account signs in (or a sign-out), the first window's call is refused before any request reaches the fake Graph and says to open the app again from its icon, and a window opened again carries the new counter; a sign-in that ends mid-change, signed in again in place as the same account, finishes the write in flight. |
| `local-shim.ts` | S2 (local route), #118 | The shim over the page transport: a connector operation is the call the transport carries; bytes decoding; a failed result kept as it came; then `getClient` against a real program: one client for every connector, no window -> `sessionEnded`, an unknown session -> `sessionEnded`, a stopped program -> `programStopped`, and the shim and the page transport sharing one sign-in episode. |
| `local-users.ts` | S2 (local route) | Section 6 calls against the fake: exact requests, basic vs extended `$select`, nextLink followed past 200, orgContact and nameless entries dropped, `/me/manager` 403 -> 404, search filter over all six fields and quote doubling (a surname search and an email-prefix search each return the seeded person), photo 404, sign out then sign in as a second fake account: the first account's window is refused by the account fence with no request, and in a window opened again the first `DirectReports_V2` for the new Manager's own id goes to `/me/directReports`, `$batch` coalescing (5 concurrent calls -> one batch), and the app's `fetchMe`, `fetchDirectReports`, `fetchManager`, `fetchOrgTree`, `searchPeople`, `fetchPhoto` returning the seeded people. |
| `local-onedrive.ts` | S2, S3 | Read by path (302 followed), a missing path answering `error.status` 404 and the app's `readJson` returning its fallback, metadata shape with `FileLocator` from which `/b![A-Za-z0-9_-]{20,}/` extracts the drive; S3 adds create, update, delete, read by id, 409 on create, both id forms, rejected ids and paths, and the app's `mutateFile` (create when the file is missing, update, one retry after 409). |
| `local-sharepoint.ts` | S3, S4 | Site parsing, library match by `webUrl` (the fake's default library has `webUrl` ending `/Shared%20Documents`: reading `/Shared Documents/company.json` succeeds; an unknown library answers 404; a missing file answers 404 and the app's `writeByPath` creates it), file read/metadata/create/update, foreign drive id 400, non-SharePoint address 400 with zero requests; S4 adds list items, and a list with more pages than `$top` needs stops following `nextLink` once enough matching items are in hand (request log). |
| `local-excel.ts` | S4 | Tables, header-keyed rows, paging from the app's `$skip` (620 seeded rows: `$skip` 500 returns 120, and `vote-source`'s `startCursor` ends at 620), both file-id forms, serial dates through `iso()`, unsupported query 400 with zero requests. |
| `local-outlook.ts` | S5 | Calendars, calendarView (stops following `nextLink` at `$top`, request log), event creation, the exact `/me/sendMail` body built from the app's `sendEmail` call (`;`-joined `To`/`Cc` split, empty entries dropped, importance lower case, `Attachments` to `fileAttachment`), attachment limit. |
| `local-m365-only.ts` | S6 | Three handlers, `routeFailure` mapping for every `WireCode`, sentences (`tooLarge` and `notHere` give no retry advice), `connectorStatus` and the folded `isNotFound`/`isStatus404` answering as before. |
| `local-ops-complete.ts` | S2 | _Amended (section 20), as built in #119:_ the connector operations the app calls are counted from typed calls (the TypeScript checker over `src`, 28 with release 1.14.0), and the typed call table, the op table, `PENDING` and the stand-in's `ANSWERED_IN_PAGE` answer each of them once. Before #119: op table keys plus `PENDING` equal the operations scanned from `src` with a pattern (27). |
| `local-calls.ts` | #117 | The typed call table beside the connector names, on a test-only list of calls: a typed call and a connector name both reach their handler through the one dispatch; an unknown or malformed name is refused with no request; an argument that fails validation (missing, renamed, stray, wrong type, a value the handler refuses) answers 400 `badParameter` with the fake Graph's request log empty; Graph failures (404, 403, 409, 429, 500, 503) keep their status with a fixed sentence; the log holds the call's name and status and no argument; no typed call shares a name with a connector operation. All at the dispatch Interface; the same calls through `POST /api/op` are `local-http`'s. The test-only calls live in `tests/local/probe-calls.ts`, shared with `local-http` and `local-transport`. The compile-time half (a call in the list with no handler does not compile, nor an undeclared or mistyped argument) is `tests/local/call-table-types.ts`, which the gate's `tsc -p local/tsconfig.json` checks. |
| `local-config.ts` | S2, S7 | Validation per setting; `MORDECAI_LOCAL_DATA_DIR` has no effect. |
| `local-msal.ts` | S7 | Fake msal client: non-login host never opened, repeat click re-opens the same URL, supersede limit, interaction-required -> `SignInRequired`, network -> `NetworkUnreachable`, scopes per cloud and with `fullProfiles`. |
| `local-token-cache.ts` | S7 | Ciphertext on disk, never plaintext; temp-and-rename; unavailable Protector -> memory only, no file; corrupt file -> signed out, no crash. |
| `local-data-dir.ts` | #128 | SDDL parser: protected user-only DACL passes; inherited, `AU`/`BU`/`WD`, another person's and Creator Owner entries fail; unparseable `whoami` output and `icacls` output, a failing tool and a tool that cannot start each end the start with the one sentence (exit 4); the first-start sequence of tool calls as literals; macOS mode, owner and symlink rules with fake `lstat`. The tools are spawned by their System32 path: `windowsToolPath` in `data-dir-node.ts`, and the lint. |
| `local-release.ts` | #128 | The release entry over a fake folder, fake settings and a fake clock: a loosened folder exits 4 with the reinstall sentence and reads nothing; no client id serves the not-set-up state; with one, an app call answers `signInRequired` and nothing reaches the network; the idle exit is 15 minutes on a fake clock and ends the process; a refused setting is logged by its name, never its value, and nothing is printed; a held port exits 1. #131 adds the record: one `program.json`, written once the program answers a proven health check, holding exactly `pid`, `port` and a 32-byte `controlKey` and no session secret or setting, the key never in the log; a proven stop made with its key exits 0 and nothing listens after; no record when the folder check fails or the port is held; a failed write exits 1 with a `recordFailed` log line and nothing listening. |
| `local-launch.ts` | S8 | Fake spawn, fetch, files, registry: starts when no instance proves the key, reuses one that does, never sends the key, refuses a squatter, refuses a relaying squatter on the stale port (the reviewer's two-server model as a test), sets `program.json` aside before spawning and accepts only `pid === child.pid`, Windows argv, macOS hand-off file 0600 with the code absent from argv, proxy resolution and spawn env, location check exit 3. |

Tools tests: `tests/tools/local-dpapi.test.mjs` (real round trip of dummy bytes through `dpapi.node` by path), `tests/tools/local-acl.test.mjs` (real `icacls` on a temp folder: protect, then the check passes; `writeRecordFile` writes `program.json` there, a second write replacing the first and no temp file left, and the record carries the folder's protection; add a `BU` read ACE, the check fails), `tests/tools/local-proxy.test.mjs` (a fake CONNECT proxy on 127.0.0.1 sees `CONNECT graph.example.invalid:443` from a child started with the launcher's env; no real host contacted).

`tests/local/smoke.ts` (CI and by hand; no browser): starts `start-test-server.ts` logic in process with `MORDECAI_LOCAL_TEST=1` and a built `local/dist`; redeems a launch code; `GET /mordecai/` returns the shell with the CSP header and no secret; `POST /api/op office365users.MyProfile_V2` with the secret returns the seeded profile; forged Origin -> 403; no secret -> 401.

`tests/local/e2e.mjs` (by hand, Playwright from `tests/e2e/browser.mjs`; outputs under `E2E_OUT`; page clock pinned like the harness; no fixed sleeps):
1. Start `node tests/local/start-test-server.ts` with `MORDECAI_LOCAL_TEST=1`, a temp data folder, port 0. It calls `startProgram` with `fake-tokens.ts` and the real `graph.ts` over `fake-graph.ts`'s `fetch`, writes every fake Graph request to `<tmp>/graph-log.jsonl`, and prints one JSON line `{port, launchUrl, dir}` (`--dir <folder>` picks the data folder; the server stops when its stdin closes). As the release entry does, it writes `<dir>/program.json` once listening, and a proven stop ends it (#131).
2. Journey: `/mordecai/` with no session shows "Open Mordecai from its icon" -> launch URL -> sign-in screen -> "Sign in" -> heading "<Party word> overview" -> Coverage lists the three seeded reports -> reload of a deep link renders -> (#131) a proven stop made from the record, as the launcher makes it, is answered with a proven answer; a `focus` on the window then shows "Mordecai stopped on this computer" with `#root` hidden, no navigation and no secret left.
3. Asserts: graph log has `GET /v1.0/me` and a directReports request; every page request went to `127.0.0.1:<port>` or `https://api.github.com` (blocked in the test by route interception); zero `securitypolicyviolation` events collected by an init script; zero console lines matching `Refused to`.

Fixtures are invented people only (Avery Brooks, Priya Shah, Marcus Lee, Elena Ruiz). Dummy token: the literal `test-token`.

Memory rule: before any install, build or e2e, check `(Get-Counter '\Memory\Available MBytes')`; under 8000 MB run only the targeted logic suites and report the skip.

## 13. Records

- `docs/specs/local-route.md`: this design and the operation map (S1).
- `docs/adr/0017-on-this-computer-route.md` (main holds 0014 and 0015; 0016 is the setup Module's, #96): header secret instead of cookie, system-browser sign-in and its IPv6 residual, staged runtime, DPAPI choice, rejected alternatives (Graph proxy, cookie session, PowerShell ProtectedData, undici proxy agent). Its 2026-12-10 amendment records the moved Seam (four area Interfaces, typed calls), why it moved, the rejected alternatives (connector imitations for the 20 remaining operations, the hybrid), what still holds, and the restated consequences.
- `docs/adr/0001-onedrive-json-files-shared-with-gestalt.md`: amended for this route only: IT approves Mordecai's registration once.
- `GLOSSARY.md`: **On this computer**: Mordecai running from a small program on the Manager's own computer, reading Microsoft 365 with the Manager's own sign-in. Avoid: local mode, desktop app, offline.
- `src/lib/versions.ts`: a `RELEASES` entry above the current one when the route becomes launchable (S8).
- `tests/README.md`: the local-route pass, the `local/` install line, smoke and e2e (S2, S7).
- Follow-up issues (CODING_STANDARDS.md drift rule): installers run `npm ci --prefix local --ignore-scripts`, build, stage, and create the icon; `fetchOrgTree` shows the part already fetched when one branch fails; photo lookups by held directory id instead of by name. _Carrying the version through `mutateFile` is no longer a follow-up: the Files Interface's version and the shared 3-attempt loop do it (section 17)._

## 14. Slice order

_Amended: after S2 the order of delivery is the one in spec #94. Release 1.13.3 merges to main; then, on main, one pull request per area, each proven to change nothing on the Microsoft 365 route (Files, Directory, the three directory messages of issue #90, Votes, Calendar and mail); on the route's branch, the work that needs nothing from main (the Graph batch call, the per-call retry rule, the account counter, the typed call table beside today's dispatch, the completeness suite's change at the 1.13.3 merge, and this amendment); after each area's pull request, merge main, re-measure the byte-identity baseline, and build or retarget that area's local Adapter and handlers; then failure reading (not approved included), sign-in and the cache, the launcher, staging, the proxy and the install guide. The owner's first live check (section 21) is the route's acceptance._

S1 records and scopes the stylesheet; S2 is the tracer bullet over fakes with no dependencies; S3-S6 add connectors and route failures; S7 brings real sign-in and the protected cache; S8 the launcher, staging, proxy and guide. Each slice leaves the gate green.

Acceptance every slice repeats:
- The CMR build is byte-identical to main's: `index.html`, the stylesheet and the entry script hash the same (the S1 measurement in section 2, re-run when a slice adds a path); `tests/lint/check.mjs` holds the stylesheet exclusions.
- Text in `src/` passes `tests/wording` (from S2: the shim and `connector-error.ts` add sentences).
- A slice is done only when it is committed: the review stages that follow a slice run on `git diff main...local-route`, which must not be empty.

## 15. Review dispositions

| Finding | Disposition |
|---|---|
| S-1 cookie unlocks the page key | Applied: no cookie; per-origin `sessionStorage` secret in a header; shell carries no secret; boot asks `/api/session`. |
| S-2 program files writable by others | Applied as staging into `<dataDir>/app` plus a location check (threat 15). Per-file ACL scan of the app folder not adopted: it costs seconds per start over `node_modules` and staging removes the need. |
| S-3 file mode ineffective on Windows; data-dir override in release | Applied: protected ACL via `icacls`, checked each start; override removed and linted. |
| S-4 Host only on `/api`; replayable proofs | Applied: Host first on every request; domain-separated HMAC with time and nonce set. |
| S-5 `localhost` and `::1` | Applied: Host and Origin allow `127.0.0.1:<port>` only; IPv6 squat recorded as residual (threat 9). |
| S-6 op table overstated | Applied: threat 6 reworded; lint rule added to `tests/lint/check.mjs`. Optional attachment limit not adopted: the mail body can carry the same data. |
| S-7 URLs in logs, PII, threat 12 wording, reload after stop | Applied: allowlisted log fields, `piiLoggingEnabled: false`, threat 12 "reduces", no automatic reload. |
| S-8 body limits and timeouts | Applied (4.1, 4.2). |
| F1 nodenext vs vite config | Applied: `local/tsconfig.vite.json`. |
| F2 generated stub in suites | Applied: fourth pass with subpath aliases (measured). |
| F3 msal in suites; untested adapter | Applied: structural client, `local-msal.ts`, msal dependency and gate guard move to S7. |
| F4 Tailwind scans the whole repo | Applied as `@source not` for each local-route path, checked by `tests/lint/check.mjs`. The first form, `source("../src")`, changed the CMR stylesheet and was replaced (second review, F1). |
| F5 no Playwright in CI | Applied: browserless smoke in CI; browser e2e by hand. |
| F6 update check vs CSP | Applied option (a): `connect-src 'self' https://api.github.com`. |
| F7 reload on sign-in loss | Applied: in-place sign-in episode in the shim. |
| F8 proxy | Applied with Node's built-in env proxy (measured), not an undici dependency. |
| F9 SDK type import in shim | Applied: structural types in `wire.ts`. |
| F10 Skin words in pages | Applied: Skin-neutral text, tested. |
| F11 fakes not type-checked | Applied: `../tests/local` in `local/tsconfig.json`. |
| F12 file-id forms | Applied: `ops/file-id.ts`. |
| F13 harness side effects | Applied: `tests/e2e/browser.mjs`, extracted from the harness (second review, F3). |

Second review (security SEC-0..5, correctness C1..C8, standards F1..F6), all applied:

| Finding | Disposition |
|---|---|
| SEC-0, C1 nothing committed to review | S1 committed; each slice's acceptance now requires a commit (section 14). S2-S8 are build stages still to run. |
| SEC-1 control proofs not bound to the port | Port in both MACs, pid in the response; `program.json` set aside before spawn and written after `listen` (threat 5, section 10). |
| SEC-2 any request resets the idle timer | Only authenticated activity counts (threat 14). |
| SEC-3 Windows tools by bare name | Full System32 paths; every failure exits 4 (section 8). |
| SEC-4 code and secret sizes unstated | `SECRET_BYTES` (32) in `wire.ts` (4.3). |
| SEC-5 54 packages for one binary | `overrides` to an empty stub for `keytar` and `@azure/msal-node-runtime`; install-script and native-file lint (threats 10, 13). |
| C2 no general Graph error rule | Graph status kept (section 3); 401 refresh, final 429/503. |
| C3 library match on encoded `webUrl` | Decoded, case-insensitive, `name` fallback, 404 when unmatched (section 16). |
| C4 Excel paging ignores the app's `$skip` | Paging starts at `$skip` (section 16). |
| C5 search on display name only | Six fields, as the connector (section 6). |
| C6 SendEmailV2 input shape | Spelled out (section 16). |
| C7 nextLink followed past `$top` | Stops at `$top` (section 16). |
| C8 `meId` cached across accounts | Cleared on account change (section 6). |
| F1 CMR stylesheet changed | Automatic scan kept, exclusions only; measured byte-identical (section 2). |
| F2 "Mordecai" in a `src/` string | Sentences only in `connector-error.ts`, product name from the Skin (sections 3, 11). |
| F3 duplicate browser lookup | Extracted, originals deleted (section 2). |
| F4 thresholds as repeated literals | Named constants in `wire.ts` (section 3). |
| F5 status page tokens | Own `:root` tokens in `status.css`, lint (4.4). |
| F6 failure kinds spread out | `tooLarge`, `notHere`, one status reader, `isNotFound` folded in S6 (section 11). |

Seam placement (owner decision 2026-12-09, the design review's recommendation of spec #94):

| Finding | Disposition |
|---|---|
| The connector-shaped Seam rebuilds each connector's answer shape (dialect, untyped parameters, no version on the file write, a second retry rule, a pattern-counting completeness suite that release 1.13.3 breaks) | Applied: the Seam moves above the generated clients, to four area Interfaces (sections 17 to 20; ADR 0017's amendment). Rejected: connector imitations for the 20 remaining operations, and a hybrid with the SDK Seam for Files and Directory. |

## 16. Operation map

_Amended: this map lists the 27 connector operations the app calls today, each with the area Interface it moves under (the Area column) and the Graph request or requests the local Adapter's typed call makes for it. It no longer has a column that converts Graph answers into connector shapes: each CMR Adapter decodes connector shapes, and the program returns the typed shapes of the area Interface (section 17). Where a Notes cell still names a connector shape (a PascalCase answer, `BlobMetadata`, a drive-qualified id, `nameAlreadyExists`), it describes the thin path as committed, and the CMR Adapter owns that decoding once the area moves. The typed call names are fixed by the typed call table (section 20), not by this map._

Graph paths are relative to `<pinned host>/v1.0`. Call sites are under `src/` (31 total from `grep -rhoE "[A-Za-z_]+Service\.[A-Za-z_0-9]+\(" src`, re-run for this design). Table names are the generated `dataSourceName` values. Parameter names are exactly those the generated client passes. Permissions are delegated. "Admin" marks a permission that always needs admin consent (only User.Read.All); tenant consent policy can still route any of them to IT. Basic user fields: `id,displayName,givenName,surname,mail,userPrincipalName`; extended adds `jobTitle,department,officeLocation` only with config `fullProfiles`.

| Connector operation (`tableName.operationName`) | Area | Call sites | Graph request(s) | Permission | Notes | Slice |
| --- | --- | --- | --- | --- | --- | --- |
| `office365users.MyProfile_V2` | Directory | `lib/directory.ts:84` | `GET /me?$select=<requested, limited to the eight PROFILE_FIELDS>` | User.Read | All eight fields readable for oneself. | S2 |
| `office365users.DirectReports_V2` | Directory | `lib/directory.ts:111` (walk via `fetchOrgTree`) | `GET /me/directReports` when `id` is the Manager's own id, else `GET /users/{id}/directReports`; `$select` basic or extended; every `@odata.nextLink` followed. Concurrent calls within 10 ms coalesce into one batch through the Graph Adapter's batch call (max 20 sub-requests), under its one retry rule. | User.Read + User.ReadBasic.All (extended fields: User.Read.All, Admin) | 404 stays 404 (app returns `[]`). Extended `$select` answered 403 -> retried once with basic fields. | S2 |
| `office365users.Manager_V2` | Directory | `lib/directory.ts:99` | `GET /me/manager` when `id` is the Manager's own id, else `GET /users/{id}/manager`; `$select` basic or extended | User.Read (own manager) / User.ReadBasic.All | 403 and 404 both answer `{status:404}`; the app returns `null` ("no manager"). Called by the app only when there are no reports. | S2 |
| `office365users.SearchUserV2` | Directory | `lib/directory.ts:66`, `:196` | `GET /users?$filter=startswith(displayName,'<term>')&$select=<basic or extended>&$top=<min(top,999)>` | User.ReadBasic.All | Filter over `displayName`, `givenName`, `surname`, `mail`, `mailNickname`, `userPrincipalName` (`or` of `startswith`, section 6). Single quotes doubled; term over 100 chars -> 400 `badParameter`. Empty term with `isSearchTermRequired` -> `{ value: [] }`, no request. Guest Managers get 403. | S2 |
| `office365users.UserPhoto_V2` | Directory | `lib/directory.ts:177` | `GET /users/{id}/photo/$value` | User.ReadBasic.All (ProfilePhoto.Read.All not needed) | `id` must be a GUID or a UPN. 404 -> failure 404; the app shows initials. | S2 |
| `onedriveforbusiness.GetFileContentByPath` | Files | `lib/drive.ts:32` | `GET /me/drive/root:/{path}:/content`; the 302 is followed without `Authorization` | Files.ReadWrite | Each segment percent-encoded; `..` rejected. `inferContentType` ignored. A missing path answers `{status:404}` (section 3), which `readJson` reads as "no file yet". Needed before any screen renders (company file, roster). | S2 |
| `onedriveforbusiness.GetFileMetadataByPath` | Files | `lib/drive.ts:33` | `GET /me/drive/root:/{path}?$select=id,name,size,eTag,lastModifiedDateTime,file,folder,parentReference` | Files.ReadWrite | `boss-sources.ts:58` extracts the drive from `FileLocator` with `/b![A-Za-z0-9_-]{20,}/`. A missing path answers `{status:404}`, which `mutateFile` reads as "create it". | S2 |
| `onedriveforbusiness.GetFileContent` | Files | `lib/drive.ts:34` | `GET /me/drive/items/{itemId}/content`, or `GET /drives/{driveId}/items/{itemId}/content` for the `<driveId>.<itemId>` form | Files.ReadWrite | Id parsed by `ops/file-id.ts`. | S3 |
| `onedriveforbusiness.CreateFile` | Files | `lib/drive.ts:35` | `PUT /me/drive/root:/{folder}/{name}:/content?@microsoft.graph.conflictBehavior=fail`, body = text as UTF-8 | Files.ReadWrite | 409 -> `{ status: 409, code: "nameAlreadyExists" }`, which `isConflict` reads. | S3 |
| `onedriveforbusiness.UpdateFile` | Files | `lib/drive.ts:36` | `PUT /me/drive/items/{itemId}/content` (or `/drives/{driveId}/items/{itemId}/content`) | Files.ReadWrite | No `If-Match`: the operation has no ETag parameter; last writer wins, as under CMR. | S3 |
| `onedriveforbusiness.DeleteFile` | Files | `lib/drive.ts:37` | `DELETE /me/drive/items/{itemId}` (or `/drives/{driveId}/items/{itemId}`) | Files.ReadWrite | 404 stays 404 (`deleteFile` treats it as done). | S3 |
| `sharepointonline.GetFileContentByPath` | Files | `lib/drive.ts:124` | (a) `GET /sites/{host}:/{sites or teams}/{name}?$select=id`; (b) `GET /sites/{siteId}/drives?$select=id,name,webUrl`; (c) `GET /drives/{driveId}/root:/{rest}:/content`, 302 followed without `Authorization` | Sites.ReadWrite.All (no admin consent per the permissions reference) | Site address must match `https://<name>.sharepoint.com` only (national-cloud SharePoint is out of scope, owner decision 2026-12-09; section 17) + `/sites/<name>` or `/teams/<name>`, else 400 with no request. First path segment names the library: it matches a drive when `decodeURIComponent` of the last segment of the drive's `webUrl` (Graph percent-encodes it: the default library ends `Shared%20Documents`) equals the decoded first segment, case-insensitively, else when the drive's `name` does. No library matches, or the file is missing -> `{status:404}` (the app's `writeByPath` then creates the file). (a) and (b) cached per program run. | S3 |
| `sharepointonline.GetFileMetadataByPath` | Files | `lib/drive.ts:126` | (a), (b), then `GET /drives/{driveId}/root:/{rest}?$select=id,name,size,eTag,lastModifiedDateTime,file,folder,sharepointIds` | Sites.ReadWrite.All | `Id` carries the drive because `UpdateFile` receives only site and id. | S3 |
| `sharepointonline.CreateFile` | Files | `lib/drive.ts:131` | (a), (b), then `PUT /drives/{driveId}/root:/{folderRest}/{name}:/content?@microsoft.graph.conflictBehavior=fail` | Sites.ReadWrite.All | Only the Company admin's editor writes here. | S3 |
| `sharepointonline.UpdateFile` | Files | `lib/drive.ts:128` | `PUT /drives/{driveId}/items/{itemId}/content` (both from `Id` via `ops/file-id.ts`) | Sites.ReadWrite.All | The drive must be one of the resolved site's drives, else 400. | S3 |
| `sharepointonline.GetItems` | Votes | `lib/boss-sources.ts:150`, `:159`, `:232` | (a), then `GET /sites/{siteId}/lists/{list}/items?$expand=fields&$top=<page>`, `@odata.nextLink` followed only until `$top` matching items are in hand (with the `Created` filter, counted after the program's own filter); with a `Created ge` filter also `$filter=fields/Created ge '<iso>'` and `Prefer: HonorNonIndexedQueriesWarningMayFailRandomly` | Sites.ReadWrite.All | Accepted: no filter or `Created ge '<iso>'`; no order or `ID asc`. Anything else -> 400 `unsupportedQuery`, no request. Choice columns arrive as strings, which `choice()` accepts. | S4 |
| `sharepointonline.PostItem` | Votes | `lib/boss-sources.ts:242` | (a), then `POST /sites/{siteId}/lists/{list}/items` with `{ fields: item }` | Sites.ReadWrite.All |  | S4 |
| `sharepointonline.DeleteItem` | Votes | `lib/boss-sources.ts:169` | (a), then `DELETE /sites/{siteId}/lists/{list}/items/{id}` | Sites.ReadWrite.All | `id` must be a positive integer. | S4 |
| `excelonlinebusiness.GetTables` | Votes | `lib/boss-sources.ts:64` | `GET /drives/{drive}/items/{itemId}/workbook/tables?$select=id,name` | Files.ReadWrite (Excel needs a write permission even to read) | `source` must be `"me"`; `file` parsed by `ops/file-id.ts` (plain or `<driveId>.<itemId>`); `drive` must match `^b![A-Za-z0-9_-]{20,}$`. | S4 |
| `excelonlinebusiness.GetItems` | Votes | `lib/boss-sources.ts:94`, `:102` | `GET .../workbook/tables/{table}/headerRowRange?$select=values`; `GET .../workbook/tables/{table}/rows?$top=250&$skip=<appSkip + fetched>`, starting at the app's `$skip` (default 0), until `$top` rows are collected or a page comes back short; at most `$top` returned | Files.ReadWrite | Date cells stay Excel serial numbers (`iso()` converts). `$filter`, `$orderby` or `$select` given -> 400 `unsupportedQuery`. `dateTimeFormat` is accepted and ignored; `idColumn` is not rejected. The app pages itself (`excelRows(book, skip)`, 500 at a time; `vote-source`'s `startCursor` loops until a short page), so starting at 0 would repeat the first page forever. | S4 |
| `office365.CalendarGetTables` | Calendar and mail | `lib/calendar.ts:9` | `GET /me/calendars?$select=id,name,isDefaultCalendar&$top=100` | Calendars.ReadWrite |  | S5 |
| `office365.GetEventsCalendarViewV3` | Calendar and mail | `lib/duels.ts:46` | `GET /me/calendars/{id}/calendarView?startDateTime=&endDateTime=&$orderby=start/dateTime&$top=<n>&$select=id,subject,start,end,organizer,attendees,isAllDay,webLink,showAs,importance` with `Prefer: outlook.timezone="UTC"`, `@odata.nextLink` followed only until `$top` events are in hand | Calendars.ReadWrite |  | S5 |
| `office365.V4CalendarPostItem` | Calendar and mail | `lib/calendar.ts:40` | `POST /me/calendars/{id}/events` with `subject`, `body {contentType:"html"}`, `start`/`end {dateTime, timeZone:"UTC"}`, `attendees` (from `requiredAttendees` split on ";"), `importance`, `showAs`, `isReminderOn`, `reminderMinutesBeforeStart`, `responseRequested` | Calendars.ReadWrite | `timeZone` must be the value the app sends, "(UTC) Coordinated Universal Time"; any other -> 400 `badParameter`. | S5 |
| `office365.SendEmailV2` | Calendar and mail | `lib/email.ts:66` | Input: `parameters.emailMessage` (`ClientSendHtmlMessage`, PascalCase): `To`, `Cc`, `Bcc` as `;`-joined strings, split into `{emailAddress:{address}}` with empty entries dropped; `Subject`; `Body` (HTML); `Importance` (`"Normal"`) lower-cased; `Attachments [{Name, ContentBytes}]` mapped to `fileAttachment {name, contentBytes}`. `POST /me/sendMail` with `message { subject, body {contentType:"HTML"}, toRecipients, ccRecipients, bccRecipients, importance, attachments [{ "@odata.type": "#microsoft.graph.fileAttachment", name, contentBytes }] }`, `saveToSentItems: true` | Mail.Send | Attachments over `MAX_ATTACHMENT_BYTES` in total -> 413 `attachmentTooLarge`, no request. The one attachment is the export PDF. | S5 |
| `microsoftforms.GetFormDetailsById` | Votes (Forms, on the page) | `lib/boss-forms.ts:57` | none | none | Graph has no Forms responses resource. | S6 |
| `microsoftforms.GetFormResponseById` | Votes (Forms, on the page) | `lib/boss-forms.ts:75` | none | none | same | S6 |
| `microsoftcopilotstudio.ExecuteCopilotAsyncV2` | SDK Seam (stand-in) | `lib/agent.ts:62` | none | none | A Copilot Studio client must be registered in the agent's tenant. | S6 |
| (telemetry) `initializeLogger`, `Metric` | SDK stand-in (no-op) | `lib/connector-policy-monitor.ts` (LOCKED) | none | none | The policy banner never rises on this route. | S2 |

Totals: 27 operations, 31 call sites. 24 map to Graph, 3 are Microsoft 365 only. Under the amended design, 20 typed calls reach the program (21 with release 1.14.0's person lookup by directory id): Files 7, Directory 5, Votes 5 of its 7 methods, Calendar and mail 3 (section 20). The two Forms operations never leave the page, and the Copilot Studio operation is answered by the SDK stand-in. _As built in S2:_ before S6 an operation not yet handled answers `{ status: 501, code: "notOnThisComputerYet" }` and sits on the `PENDING` list; from S6 an unknown name answers 400 `unknownOperation`.

## 17. Area Interfaces and capabilities (amends ADR 0017)

The routes part above the generated clients, at four area Interfaces: **Files, Directory, Votes, and Calendar and mail**. What ADR 0017 was written to protect still holds: the page asks for calls from a closed list and never for a Graph request, no token or Graph address reaches the page, and the CMR build is untouched.

### Adapters

- **CMR Adapter.** It holds the generated-client calls and the decoding of connector shapes, moved out of today's wrapper Modules. It makes the same connector calls, in the same order, with the same arguments, and it is the default Adapter in the CMR build. Each CMR Adapter takes its connector calls as an injected record whose default is the generated clients, so a suite can script and log them. For Files, that record is today's connector-shaped drive port.
- **Local Adapter.** It sends typed calls to the program through the page transport (section 18), and the program calls Microsoft Graph. The local build swaps each CMR Adapter Module for its local Adapter by build-time alias (section 19). The CMR build never names a path from the local route.
- **In-memory Adapters.** Directory and Votes have one each, for the logic suites; the fakes in the vote-source and Boss Rooms writes suites become the Votes one, and no second fake is added. Files keeps today's memory drive under its CMR Adapter, so the eleven logic suites that use it keep proving the route that ships; it gains a log of its connector calls. Calendar and mail has none, because no logic suite would use it.
- **Dependency direction.** A CMR Adapter imports runtime helpers only from the connector-error Module or the types-only wire Module, never from its own area's Module, which keeps the repo's no-import-cycle rule.
- **Expected absence is a value, not a failure.** A missing file, no manager, no photo and a Forms response number that does not exist yet come back as `null`, and an unknown person's reports come back as an empty list. Every other failure is thrown once, and the connector-error Module reads it. Each Interface states its error modes: not found, conflict or changed, throttled, sign-in, policy block, and the route's own kinds (section 11).
- **Who decides "missing".** Each Adapter. The CMR Adapters own all three connector "missing" rules: Files has the general rule and the roster files' status-only rule, and Directory has its own status-only rule. The local Adapter has Graph's own 404. The Drive Module keeps its exported result reader, which the company store, development plans and the rulebook sync use on their own results.

### Capabilities each Adapter declares

| Capability | CMR | Local |
|---|---|---|
| Versioned writes | false (the last writer wins) | true |
| Reports cap | 200 per person | none |
| Forms readable | true | false |
| Largest attachment total | none | 3 MB |
| Vote-source kinds offered | all | the SharePoint list for new setups; a saved Excel workbook source keeps reading; a saved Forms source shows the Microsoft-365-only sentence |

Contract cases branch on these values, and app Modules read them where behaviour differs (Boss Rooms setup reads which vote-source kinds are offered).

### Files (7 methods)

Read a file's text, or nothing; open a file for its text and an opaque version, or nothing; write text with an expectation ("any", "absent", or a given version) answering done, exists or changed; remove a file (a missing file counts as done); locate a file's drive and file id (the workbook lookup needs it); read a file by SharePoint site and path; overwrite a file by SharePoint site and path, creating it when missing. They replace the eight connector-shaped methods of today's two Drive ports.

- Files are text. Every caller of a raw read today reads JSON or markdown; badge photos are JSON holding a data URL.
- The version is mandatory and opaque, and only the read-modify-write loop sees it. Under CMR it is the file's item id and the last writer wins, as today. On this route it is the file's version tag (eTag), sent as a version check (If-Match), and a stale version answers "changed".
- **The loop** lives in the Drive Module above the Interface and both routes share it: open the file, apply the change, write with the version (or "absent" for a new file), and on "exists" or "changed" open the file again and repeat, at most 3 attempts, then throw.
- The CMR Files Adapter keeps today's sequence and its create-race retry (look up, read by id, update or create, and a conflict on create answers "exists"). The roster files keep their status-only rule for "missing", as an option on read and open that applies only inside the CMR Adapter.
- Exported Drive functions keep their contracts: read JSON, mutate JSON, mutate a file, write text, delete, raw read, and the SharePoint read and write.
- **Program side, OneDrive:** reads go by path, with the download redirect followed once without the token; a write expecting "absent" fails on conflict, one with a version sends the version check, and one expecting "any" replaces the file; a versioned write and one expecting "absent" pass `safeToRepeat: false`, so they retry on 429 only (after a 503 either may have gone through, and its repeat would answer 412 or 409, which the loop reads as someone else's change and applies the edit twice); missing parent folders are created by the upload itself; each path segment is percent-encoded and `..` is refused.
- **Program side, SharePoint:** a site address must be an https address on the commercial SharePoint host with a sites or teams path, or the call is refused with no request (the app's own site check); the library is matched against the first path segment, case-insensitively, first against the decoded last segment of the drive's web address and then against the drive's name; a missing library or file reads as a missing file; site and drive lookups are cached for the program's run.
- Saved workbook ids in both forms (plain, and qualified with a drive) still parse in the one file-id parser.

### Directory (5 methods)

The signed-in Manager's profile; the reports of a whole level of people; a person's manager; a search by term with a result limit; a person's photo. The directory Module keeps the walk (breadth first, 5 levels, 500 people, the truncation note), name matching and the person shape.

- **CMR Adapter, as today:** reports paced in waves of 5; each request asks the connector for at most 200 reports per person; a missing manager is `null` and any other manager failure, a refusal included, is thrown; a photo is `null` on any failure.
- **Local Adapter:** one call per level (section 6, item 3); the program drops contacts and nameless entries; a manager is `null` when missing or refused (403); a photo is `null` on 404 and other failures are thrown. A photo needs a directory id or principal name, so the program reads the signed-in Manager's own id once per account, and an account change clears it.
- **Fields:** basic always (id, display name, given name, surname, mail, user principal name); extended (job title, department, office) only when the full-profiles setting is on, and a refused request for them is retried once with the basic fields and logs one line. The Manager's own profile asks for all eight.
- **Search:** it matches the start of the display name, given name, surname, mail, mail nickname and user principal name; single quotes are doubled; an empty term answers an empty list with no request; a term that is too long is a bad parameter.
- **The three directory messages (issue #90)** land on main as their own pull request after the Directory move: "your organization hasn't approved Mordecai's directory access", "nobody reports to you in the directory", and "the directory didn't answer: try again", each keeping "Add someone else". Their sentences live in the connector-error Module.

### Votes (7 methods)

A form's details; one Forms response by number, or nothing; a workbook's tables; workbook rows from a skip, up to a take; list items, optionally since a time, up to a take; add a list item, answering its new id; delete list items, answering how many went. It merges and extends the vote source's connector port and the Boss Rooms shared-list port.

- On this route the two Forms methods never leave the page: the local Adapter answers them with the Microsoft-365-only failure and makes no call. So 5 Votes calls reach the program.
- Votes take dates and numbers, never filter text. Connector filter text (OData), ordering and the drive pattern stay inside the CMR Adapter, so no "unsupported query" case can be asked for.
- Five calls that have no Seam today come behind this Interface, which gives Boss Rooms setup a test path: form details, workbook tables, the workbook column check, the list column check, and reading the shared list (the CMR Adapter reads at most 5000 items, oldest first, as today).
- **Program side:** workbook rows come back keyed by the header row, paging from the app's skip and stopping at the take or a short page, with date cells left as serial numbers; list items come back with their fields, numeric id, created and modified times and author; the since filter and the oldest-first order are applied in the program, and next-page links are followed only until enough matching items are in hand; a list item id must be a positive integer.

### Calendar and mail (3 methods)

Events between two times, up to a take; create an event, answering its id and web link; send an email. The CMR Adapter holds the calendar-id cache; the local Adapter uses the Manager's default calendar and holds no id.

- **Program side:** events are read in UTC and next-page links are followed only up to the take; new events go to the default calendar with the attendees, reminder and response settings the app sets today; mail goes from the Manager's own mailbox and is saved to Sent Items; attachments totalling more than 3 MB answer "too large" and send no request.

### The Graph Adapter's one retry rule

Each call declares whether repeating it is safe. Reads retry on 429 and 503, waiting as long as the server asks up to 30 s, at most twice. A write that is not safe to repeat (send mail, create an event, add a list item, or a conditional write: a version check or "fail on conflict") retries on 429 only, so it is never sent twice. This fixes a defect of the committed Graph Adapter, which retries every method on 503. The Graph Adapter gains a batch call for up to 20 sub-requests, and throttling inside a batch goes through this same rule.

## 18. Page transport and the account fence

One page-side Module carries every local Adapter's typed call to the program, and nothing else. It is the successor to the shim's POST logic and sign-in episode (section 3). It sends the session secret as a header and never navigates.

- No secret, or an unknown session, answers "session ended". A failed connection answers "program stopped".
- "Sign-in required" starts one shared sign-in episode: it posts the sign-in request once, checks the session every second for up to 5 minutes (`SIGN_IN_POLL_MS`, `SIGN_IN_WINDOW_MS`), then retries the call once. If time runs out it returns the original failure.
- "Not approved" from the program passes through as its own kind (section 11).
- It writes no sentence of its own. Messages come from the connector-error Module.

**The account fence.** The program keeps an account counter and bumps it wherever it already clears the cached Manager id (sign-out, or a different account signing in). Every call carries the counter the page last saw, and a stale value is refused before any Graph request. The window then refuses further calls and says to open Mordecai again from its icon. It does not reload by itself: that keeps the design's rule that the page never navigates on its own, because a program that took over a stopped program's port number could otherwise serve a page into the window (threat 18 of the design review).

_As built in #118:_ `src/lib/local-route/transport.ts` holds `createTransport(deps)` and `pageTransport`, the window's one transport, which reads the page's globals at each call; the shim (`data-client.ts`) hands it every connector operation it still sends, so the shim and every local Adapter share one sign-in episode and one fence. The counter is `SessionState.account`: `program.ts` bumps it in the same `onAccountChange` listener that forgets the Manager's id, so signing in again as the same account leaves it as it was. `boot.js` keeps the counter of the state it starts the app with in `sessionStorage[ACCOUNT_STORAGE_KEY]`, and the transport sends it as `account` in every envelope (`OpRequest`); with no secret or no counter stored it answers `sessionEnded` and sends nothing. The operation endpoint compares it before dispatch and answers a stale or missing one with `{status: 401, code: "accountChanged"}`, so no handler runs and no Graph request starts. On that answer the transport fences the window as boot opened it (its secret and counter) and answers every later call itself, with no request. A window that makes no call learns of the change too: at each heartbeat and focus check `boot.js` compares the counter `GET session` reports with the one it started the app with, and on a difference ends the window with "Open Mordecai from its icon", the app set aside and no navigation (#118 review). The refusal's sentence is the connector-error Module's `accountChanged` kind: "<product> was signed out, or another work account signed in, since this window opened. Open it again from the Mordecai icon." Since #119 brought main's failure reading (#104) to this branch, the app's screens read this kind first, as they read every other route kind.

## 19. The SDK stand-in and the local build

On the local build the SDK's data entry is aliased to a small stand-in Module, separate from the page transport. It refuses every connector operation without calling the program: Copilot Studio gets the Microsoft-365-only failure, and anything else gets "doesn't work on this computer yet" (section 11). The SDK's telemetry entry, which the locked policy monitor imports, is aliased to a no-op, so the connector policy banner never rises here.

Ask Gestalt stays at the SDK Seam, with no Agent Interface. Release 1.13.3 makes Gestalt's Copilot Studio client optional: the agent Module finds the client with a glob, a lint pins it to that one Module, and the release's build-time Gestalt flag gates it. This route leaves all of that as the release has it. With the flag off, the app's existing "isn't set up" sentence shows, which is true on both routes. _As built in #119:_ `data-client.ts` answers `microsoftcopilotstudio.ExecuteCopilotAsyncV2` itself with `{status: 501, code: "microsoft365Only"}` (`ANSWERED_IN_PAGE`), which the agent Module reads as "This works only in <productName()> for Microsoft 365, not on this computer."; every other connector operation still goes to the program until #127. The program's `PENDING` dropped the name, so the program would answer it 400 `unknownOperation`. (The owner's decision of 2026-12-10 on how Ask Gestalt will work, by request, is on hold and will arrive as its own spec and tickets.)

`vite.config.local.ts` (section 9) keeps the SDK and telemetry aliases and adds one alias per CMR Adapter Module, to its local Adapter. **The built-output check** runs after the local build as a gate step and a CI step. It fails when the output holds any moved area's connector data-source name or operation name, so the local build never falls back to connector code; the list grows with each area. It also proves, on every build, that the local aliases win over the inherited path alias (Vite applies the local config's aliases first when configs merge).

**Which Modules may reach the generated clients.** The test lint extends release 1.13.3's syntax-tree rule from the Copilot Studio client to every generated client, with an allowlist for each Module that shrinks with each area. A glob string that names the generated folder counts as an import everywhere except the agent Module. The check does not go in the ESLint config, which is a protected scaffold file.

## 20. Typed calls, and the completeness suite over time

**One definition for both sides.** One types-only Module on main, with no imports, defines the shapes that cross the wire, and the area Modules re-export them. The program takes them with a type-only import; Node strips types, which erases that import, so staging still copies only the program's folder.

**The typed call table.** The program's handler table is typed over the list of calls, so a call with no handler does not compile. Every argument is typed and checked before any Graph request, so a renamed parameter can never read as empty and an empty search can never be answered as success.

**The count.** The app uses 27 connector operations today. Under this design 20 typed calls reach the program: Files 7, Directory 5, Votes 5 of its 7 methods, Calendar and mail 3. Release 1.14.0's person lookup by directory id makes it 21 once that release is on main. They all go to the program's one existing operation endpoint. During the move, typed call names and the remaining connector names share that endpoint's name check and dispatch.

_As built in #117:_ `local/src/ops/handler.ts` holds `CallSpec`, `CallTable<L>`, `TypedHandler` and `callTable<L>()`; each handler declares `fields` (every argument, required or optional, as the list has it, so the compiler ties the two), `args` (checks the values and throws `BadParameter`) and `run`. `dispatch` takes a typed call by the same `"<area>.<method>"` form a connector name has, in the same request shape, so the name check is the one check. It refuses a name that is in neither table (400 `unknownOperation`), then a parameter set that is not exactly the declared fields (400 `badParameter`), then a value `args` refuses, and only then calls `run`, so a refusal has made no Graph request. The production table (`CALLS` in `ops/index.ts`) is empty until the first local Files ticket (#121) binds it to the wire Module's list (`FilesCalls` in `src/lib/wire-shapes.ts`, which came with the Files move in #119's merge of main). Until then the test entry hands the program a test-only table (`ProgramDeps.calls`, `tests/local/probe-calls.ts`; the release entry leaves it out), so `local-http` and `local-transport` drive typed calls through the endpoint and the page transport. That ticket moves those cases onto real calls and removes the option.

**The completeness suite over time.** When the route's branch merges release 1.13.3, the pattern-counting completeness suite (`local-ops-complete.ts`) changes so that it checks the typed call table plus the remaining connector names, with Copilot Studio counted as answered in the page. It shrinks as each area moves and is deleted with the last connector name.

_As built in #119:_ the suite counts the app's connector operations with the TypeScript checker: every call in `src` that resolves to an operation of a generated client, named `<dataSourceName>.<operation>`. Ask Gestalt's call, made on a local variable on the client the agent Module finds with a glob, resolves to the agent Module's own description of that client (`CopilotStudioService`, which the test lint proves fits the generated class) and counts as Copilot Studio's. It counts 28 (the 27 of section 16 and release 1.14.0's `office365users.UserProfile_V2`, pending until #124), and the typed call table (empty until #121 binds it to the wire Module's Files calls), the op table, `PENDING` and the stand-in's `ANSWERED_IN_PAGE` must answer each exactly once. The ticket that moves an area takes the Modules the local build aliases to their local Adapters out of the count, in the same change.

### Test plan under the amended design

- **Contract suites.** Each area's contract cases live in one shared helper Module in the suites' library folder, written as a function of an Adapter factory and that Adapter's capabilities. A base-pass suite calls it with the in-memory Adapter (where the area has one) and with the CMR Adapter over its scripted record; a separate local-route suite, marked for the runner's local pass, calls it with the local Adapter. (Two files, because the runner takes a local-route suite out of the base passes and runs only top-level suites.) Files' base caller is today's Drive suite on the memory drive.
- **The CMR pass.** For each Interface method, a literal table of connector calls (connector, operation, arguments) in order, written from main before each area's pull request, which that pull request does not change. It proves the 200-report request limit, the waves of 5, the item id as version, the create race, the roster files' status-only rule, a manager refusal being thrown, a photo being `null` on any failure, and the calendar-id cache.
- **The local pass over the fake Graph.** Suites enter at the local Adapter (or the app Module above it) and assert on the fake Graph's request log. For every call, an argument that fails validation sends zero requests, and the account fence refuses a stale counter before any Graph request. Only the program HTTP suite posts to the operation endpoint directly.
- **Page transport, on a fake clock:** one sign-in post, checks every second, the 5-minute window, one retry and the original failure on timeout; "session ended" and "program stopped"; "not approved" passing through; the fence's refusal; the page never navigating.
- **Graph Adapter, with a fake fetch:** the host for each cloud, the token sent only to the pinned host, next-page links outside the host refused, redirects without the token, non-https redirects refused, the limits on the server's wait time, a final 429 or 503, a 401 refreshed once, the timeout, a rejected fetch reading as network unreachable, throttling inside a batch under the same rule, and a write that is not safe to repeat retried on 429 and never on 503.
- **End to end.** The e2e host mock stays the one check that goes through the real SDK. Before each area's pull request, every journey's count of connector operations is captured from main, and after the change the counts must match. Order is checked in the CMR pass, not there.
- **Fake-Graph assumptions.** Each fake-Graph behaviour that rests on an assumption is tagged with its source in the fake, and each tag has one line in the first-live-check list (section 21).

## 21. First live check

The route's acceptance, run only by the owner and never by an agent: no agent signs in, calls real Graph or the sign-in host, or uses Microsoft 365 tools.

In order:
1. the Party appears;
2. a Party edit saves and survives a reload;
3. the company file loads from SharePoint;
4. a calendar read works;
5. Boss Rooms reads its Excel source;
6. the approval link (#120), opened by an administrator of a test organization, shows the consent page for Mordecai. It names tenant "common" for the default setting and the Manager's own tenant when one is set; if the page refuses either, `approvalLink()` is corrected.

Then **one line for each tagged fake-Graph assumption**. Each line confirms the fake or names its correction. The tickets that add a tagged fake-Graph behaviour add its line here, in the same change.

| Tag | Assumption the fake rests on | Source | Confirmed, or the correction |
|---|---|---|---|
| `stale-version-412` | A content replace whose version check (If-Match) names a stale version answers 412 and changes nothing. | Microsoft Learn, driveItem upload (https://learn.microsoft.com/en-us/graph/api/driveitem-put-content) | Not yet checked. |
| `upload-creates-parent-folders` | An upload by path creates the missing parent folders, to any depth (story 41 depends on it). | Microsoft Learn, driveItem upload by path (https://learn.microsoft.com/en-us/graph/api/driveitem-put-content) | Not yet checked. |
| `if-match-missing-file` | A version check on an upload by path to a file that is not there answers 412 and creates nothing. | HTTP semantics, RFC 9110 section 13.1.1 (https://www.rfc-editor.org/rfc/rfc9110#section-13.1.1) | Not yet checked. |

Spec #94 (Further Notes) names the assumptions to tag: a stale version check gets 412; uploads create parent folders; Excel row pages are big enough (up to 500 rows); who covers the Manager's own manager is unclear; extended-field refusals are undocumented; a missing photo gets 404; the alias order of merged Vite configs; and unverified apps need IT approval.

