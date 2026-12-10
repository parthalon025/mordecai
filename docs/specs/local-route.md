# Mordecai "On this computer": design

Every relative path is from the repo root. Vocabulary follows CODING_STANDARDS.md "Design vocabulary" (Module, Interface, Seam, Adapter, Depth, Locality, Leverage). Words people see follow GLOSSARY.md: a Manager, their Party, a Crawler; no text says "team".

## 0. Sources and status

- Draft design, two reviews (security: S-1..S-8; repo fit: F1..F13), a second review round (SEC-0..5, C1..C8, F1..F6), the verified Party answer (`minimalDesign`), and the owner decision of 2026-12-09 on permissions. Section 15 lists how every finding was applied.
- Measured, no sign-in and no Microsoft call: the local build with base `/mordecai/` (1m29s; SDK channel code absent from the bundle); `dpapi.node` loaded by file path round-trips on Node 26.13 win32 x64; the `@azure/msal-node-extensions` package entry fails to import without keytar; msal-node 7.2.4 source (PKCE S256, forced `form_post`, loopback listener on `127.0.0.1` that gives the browser `http://localhost:<port>`, `redirectUri` refused without a broker, network through Node's native `fetch`); `NODE_USE_ENV_PROXY=1` routes Node `fetch` through `HTTPS_PROXY` (a fake proxy received `CONNECT graph.example.invalid:443`); esbuild accepts a subpath alias key (`--alias:@microsoft/managed-apps/data=<file>`).
- Built (S2, over the fake Graph and fake tokens only): the program core, the Graph Adapter, the shim, the local build and the seven Office 365 Users and OneDrive read operations; the other 20 answer 501 from `PENDING`. Where the build differs from this design, the section says so and names S2.
- Read from docs, never called: every Graph behaviour in the operation map. Delegated admin consent (Graph permissions reference): User.Read.All Yes; User.ReadBasic.All, User.Read, Sites.ReadWrite.All, Sites.Read.All, Calendars.ReadWrite No.

## 1. What it is

A second route beside Copilot Managed Runtime (CMR). A per-user Node program on the Manager's computer:
1. serves the built app at `http://127.0.0.1:<port>/mordecai/`;
2. holds the Manager's work sign-in (msal-node public client, system browser);
3. answers the app's connector operations by calling Microsoft Graph with the Manager's own delegated token.

The page never sees a token. App code above the generated client does not change: every Microsoft 365 call goes through `generated/services/*.ts`, which call `getClient(dataSources).executeAsync({connectorOperation:{tableName, operationName, parameters}})` (the client is created once, at class init: `private static readonly client = getClient(dataSources)`). That call is the Seam. CMR's SDK is one Adapter, the local shim the second.

### Choices

| Choice | Decision | Why |
|---|---|---|
| Page-to-program Interface | Operation-shaped `POST /mordecai/api/op {tableName, operationName, parameters}`. Not a Graph proxy. | The op table is an allowlist of the 27 operations the app calls; a proxy would let any page script send any Graph request with the Manager's token. |
| Where conversion lives | In the program, one handler file per connector, behind `GraphPort`. | Microsoft 365 is a true external dependency: injected port plus fake Adapter. Handlers are tested with a fake Graph and no browser. |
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
| `local/main.ts` (S7) | Release entry: checks it runs from `<dataDir>/app`, protects the data folder, reads config, builds the real Adapters, calls `startProgram`, idle exit. Imports nothing from `tests/`. The only runtime importer of `@azure/msal-node`. |
| `local/launch.ts` (S8) | Launcher: finds or starts the program, gets a launch code, opens the window, sets the proxy environment. Thin; logic in `local/src/launcher.ts`. |
| `local/stage.ts` (S8) | Copies the runtime into `<dataDir>/app`. |
| `local/src/program.ts` | `startProgram(deps)`: the one Interface the release entry and the test entry share. |
| `local/src/http.ts` | Request guards and routing as a pure function over a normalized request, plus `node:http` glue and server limits. No framework. |
| `local/src/session.ts` | Launch codes, sessions (secrets), control proofs (S8). |
| `local/src/shell.ts` | Reads `local/dist/index.html` once, rewrites it into the shell (section 4.4), serves static files. |
| `local/src/wire.ts` | Wire contract shared by the shim and the program (types and constants only). |
| `local/src/graph.ts` | `GraphPort` type and the real Adapter: pinned host, bearer header, nextLink check, manual redirects, throttling, timeouts, error reduction, network-failure mapping. The only file naming a Graph host. |
| `local/src/tokens.ts` | `TokenProvider` port type, `SignInRequired` and `NetworkUnreachable` errors. |
| `local/src/msal-tokens.ts` (S7) | `TokenProvider` over a structural msal client (`import type` only). |
| `local/src/token-cache.ts`, `protect-dpapi.ts`, `protect-keychain.ts` (S7) | msal `ICachePlugin` over a `Protector`; the two Protector Adapters. |
| `local/src/data-dir.ts` (S7) | Data folder location, creation and protection check (Windows SDDL parse, macOS mode/owner). |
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
| `src/lib/local-route/data-client.ts` | Shim. Exports `getClient(_dataSources: unknown): ConnectorClient`, `createClient(deps)`, and `type IOperationResult<T> = OpResult<T>`. No import from any SDK package (types come from `local/src/wire.ts`), so it compiles unchanged on main and after the SDK rename to `@microsoft/cmr-apps`. |
| `src/lib/local-route/telemetry.ts` | `initializeLogger` no-op and the `Metric` type that `src/lib/connector-policy-monitor.ts` (LOCKED) imports. |
| `vite.config.local.ts` | Local build config (section 9). |
| `src/index.css` | Keeps Tailwind's automatic scan and adds one `@source not` line per local-route path (slice S1): `./lib/local-route`, `../local`, `../tests/local`, `../vite.config.local.ts`, `../docs/specs/local-route.md`, `../docs/adr/0015-on-this-computer-route.md`. `tests/lint/check.mjs` (section 3, `LOCAL_ROUTE_PATHS`) fails the gate when a line is missing or the import narrows the scan with `source()`. A `source("../src")` narrowing was tried first and rejected: it dropped 12 utilities that only docs name (`docs/app-builder-template.md` tells app code to use `max-w-[250px]` and `w-20`), which changed the CMR stylesheet, its file name and the script's file name. Measured in S1: a default `vite build` of main and of main plus the S1 files, with probe files naming unused utilities in all four excluded code paths, gives byte-identical `index.html`, stylesheet and entry script; the same probe in a scanned path (`tests/`) changes the stylesheet. A new local-route path joins `LOCAL_ROUTE_PATHS` and `src/index.css` in the same change. S2 added two glob lines, `../tests/gen/local-*.ts` and `../tests/lint/local-route*.mjs` (the local-route logic suites and lint live where the gate runs suites and lint, which Tailwind scans). Measured in S2: with probe utilities in a `local-*` suite and in the local-route lint self-test the stylesheet stayed byte-identical; the same probe in `tests/e2e/browser.mjs` (scanned, since the harness uses it too) changed it. |

Neither shim file nor `local/src/wire.ts` is imported by the CMR build.

### Tests

`tests/local/fake-graph.ts` (in-process fake Graph as a `fetch` function, seeded data, request log), `tests/local/fake-tokens.ts`, `tests/local/session.ts` (opens a session over HTTP the way a browser does; `asPage(port, secret)` gives a logic suite the window's `sessionStorage` and same-origin `fetch` for the shim), `tests/local/start-test-server.ts` (test entry; also `appFiles()`, the Manager's OneDrive files before any screen renders, and `sampleDist()`, a stand-in for `local/dist` so the logic suites need no local build), `tests/local/smoke.ts` (browserless, CI), `tests/local/e2e.mjs` (browser, by hand), `tests/e2e/browser.mjs` (side-effect-free Playwright and Chromium lookup, moved out of `tests/e2e/harness.mjs`: its `resolvePlaywright()` and `chromePath()` move there taking the `capture` module as an argument, the harness imports them, and the originals are deleted in the same change, as is any copy of the harness's clock-pinning init script the e2e reuses; the output folder comes from the existing `tests/tools/default-out.mjs`. As built in S2 it also holds the test clock, `TEST_TZ` and `TEST_NOW`, which the harness re-exports, and `pinClock(ctx, now)`, the clock-pinning init script both use; `findCapture`/`loadCapture` find the App Builder capture helpers without importing them at load; `tests/e2e/run.mjs` counts it among the files that select every spec), `tests/lint/local-route.mjs` + `tests/lint/local-route.test.mjs`, `tests/gen/local-*.ts`, `tests/tools/local-dpapi.test.mjs`, `tests/tools/local-acl.test.mjs`, `tests/tools/local-proxy.test.mjs`.

## 3. Interfaces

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
  | "badParameter" | "nameAlreadyExists" | "attachmentTooLarge" | "graphError";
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
  control?: { key: Uint8Array };          // S8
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
- 429 or 503 with `Retry-After` <= 30 s: wait and retry, at most 2 times; after that, or with a longer `Retry-After`, the response is returned as it is (the handler layer's rule above turns it into status 429 or 503). Timeout 30 s per request (`AbortSignal.timeout`); a timed-out request answers status 504, which the handler layer's rule passes on as 504 `graphError`.
- 401: one retry with `tokens.token({forceRefresh: true})`; a second 401 throws `SignInRequired`.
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
   - `/control/*` (S8): rejected with 403 when `Origin` or `Sec-Fetch-Site` is present; proof check in section 7.
5. Body read with the route's cap; over the cap -> 413 and the connection closes.

No response ever carries a CORS header.

### 4.3 Routes

| Route | Caller | Behaviour |
|---|---|---|
| `GET /mordecai/launch?code=` | the window, from the launcher | Valid code (`SECRET_BYTES` random bytes, base64url, as is the session secret it unlocks; single use, 60 s; a failed redemption never touches another code): a document with `<meta name="mordecai-session" content="<secret>">` and `<script type="module" src="/mordecai/boot.js">`; boot stores the secret in `sessionStorage` and calls `location.replace("/mordecai/")`. Used, expired or unknown code: 401 with the static "Open Mordecai from its icon" document: a `<meta name="mordecai-screen" content="noSession">` plus `boot.js`, which shows that screen (so its sentence lives in `boot.js` only). Both documents also link the app's stylesheets, which the shell rewrite collects, so the status screen wears the app's colours. `Cache-Control: no-store`. |
| `GET /mordecai/boot.js`, `/mordecai/status.css` | browser | From `local/pages/`. |
| `GET /mordecai/assets/*` | browser | Exact files from `local/dist/assets/`; 404 when missing (no fallback to the shell). |
| `GET` any other path under `/mordecai/` | browser navigation | The shell (4.4). Never contains a secret. |
| `GET /mordecai/api/session` | boot, shim | `SessionState`, including `heartbeatMs` (`HEARTBEAT_MS`). With a live session it counts as activity (heartbeat). |
| `POST /mordecai/api/sign-in` | boot, shim | Starts the interactive sign-in or re-opens the pending one. Body `{}`. |
| `POST /mordecai/api/op` | shim | Dispatch. HTTP 200 for every operation result, success or failure; 4xx only when a guard fails. |
| `POST /mordecai/**/__dev/console` | LOCKED `src/lib/console-capture.ts` (`./__dev/console`) | 204; reads and discards at most 64 KB, larger -> 413 and close; never logged. No session needed (the LOCKED caller cannot send the header). |
| `GET /mordecai/control/health`, `POST /mordecai/control/launch`, `POST /mordecai/control/sign-out`, `POST /mordecai/control/stop` (S8) | launcher only | Section 7, threat 5. `launch` returns `{code}`. |

Headers on every response: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `X-Frame-Options: DENY`, `Cache-Control: no-store` on documents and `/api/*`.

CSP on every document: `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://api.github.com; worker-src 'self' blob:; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'`. `https://api.github.com` lets the existing update check (`src/lib/update-check.ts`) work, so the first load raises no CSP violation; nothing else outside the origin is allowed. The bundle contains `new Function(` and `WebAssembly.` (3 each); CMR's policy also omits `'unsafe-eval'`, so no journey depends on them.

### 4.4 Shell and boot

At start `shell.ts` reads `local/dist/index.html` and rewrites it: the one `<script type="module" src="/mordecai/assets/index-*.js">` becomes `<meta name="mordecai-entry" content="/mordecai/assets/index-*.js">` plus `<script type="module" src="/mordecai/boot.js">` plus `<link rel="stylesheet" href="/mordecai/status.css">`. Stylesheet and modulepreload links stay. Zero or two entry scripts -> the program refuses to start (log line "built app not found or not recognised").

`boot.js` (plain JS, DOM through `createElement`/`textContent` only):
1. A `mordecai-session` meta present: store its content in `sessionStorage[SESSION_STORAGE_KEY]`, remove the meta, `location.replace("/mordecai/")`, stop.
2. No stored secret: show "Open Mordecai from its icon".
3. `GET /api/session` with the header. 401: drop the secret, show "Open Mordecai from its icon". `configured` false: "not set up". `network` true: "can't reach Microsoft 365". Not `signedIn`: sign-in screen; "Sign in" posts `/api/sign-in`, then polls `/api/session` each second; `failed` shows the failure line with the button again.
4. `signedIn`: remove the status container, start a heartbeat every `heartbeatMs` from the session answer (`GET /api/session`), `import(entry)`.

Status screens render in a container appended to `body` (not `#root`), styled by `local/pages/status.css` with tokens only. Colours and radius are the app's own custom properties (`--background`, `--foreground`, `--primary`, `--primary-foreground`, `--muted-foreground`, `--radius`), which `src/index.css` defines itself. Spacing and type sizes are not taken from the app: Tailwind emits `--spacing` and `--text-*` only while some utility uses them, so `status.css` defines its own once, in a `:root` block at its top (`--status-space-1..4`, `--status-text-sm`, `--status-text-lg`, `--status-measure`), never in `src/index.css`, so CMR is untouched. `tests/lint/local-route.mjs` fails a colour literal (`#`, `rgb(`, `hsl(`, `oklch(`) or a bare length (`px`, `rem`, `em`) in `local/pages/*.css` outside that `:root` block, with a self-test.

### 4.5 Text people see (Skin-neutral; checked by `tests/gen/local-pages.ts`)

The program is named as its icon names it, "Mordecai". No word from any Skin's words table, no "team".
- No session: "Open Mordecai from its icon" / "This window only works when Mordecai opens it. Close it and start Mordecai from its icon."
- Not set up: "Mordecai isn't set up for your organization yet" / "Your IT department needs to register Mordecai with Microsoft and give you a client ID. The Mordecai guide lists what to send them."
- Sign-in: "Sign in with your work account" / "Mordecai reads your directory, files and calendar from Microsoft 365 with your own account. Your browser opens so you can sign in." / button "Sign in" / pending "Finish signing in in your browser, then come back here." / failed "Sign-in didn't finish. Try again."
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
5. Later calls: `acquireTokenSilent` with the cached account. An interaction-required error -> `SignInRequired`. A network error -> `NetworkUnreachable`, `state().network` true until the next success.

`msal-tokens.ts` takes `{client: MsalClientLike, isInteractionRequired(e): boolean, isNetworkError(e): boolean, openBrowser, scopes, loginHost, now}`; `MsalClientLike` is a structural interface built with `import type` from `@azure/msal-node` (`acquireTokenInteractive`, `acquireTokenSilent`, `getTokenCache(): {getAllAccounts(), removeAccount()}`). Only `local/main.ts` imports `@azure/msal-node` at runtime (bundling msal-node into a logic suite fails: `Dynamic require of "node:crypto"`). msal config: authority `https://<login host>/<tenant>`, `system.loggerOptions = { piiLoggingEnabled: false, logLevel: Warning, loggerCallback }` where the callback logs only `msalWarning`/`msalError` with no message text.

### 5.3 Token cache (S7)

- `token-cache.ts` implements `ICachePlugin` (`beforeCacheAccess`/`afterCacheAccess`) over a `Protector`. File `<dataDir>/token-cache.bin`, written to a temp file in the same folder then renamed.
- Windows: `protect-dpapi.ts` loads `<app dir>/node_modules/@azure/msal-node-extensions/bin/<process.arch>/dpapi.node` with `createRequire`, CurrentUser scope, fixed entropy `mordecai-on-this-computer-v1`. Never imports the package entry.
- macOS: `protect-keychain.ts` encrypts with AES-256-GCM (`node:crypto`); the 32-byte key lives in the login Keychain (service `mordecai-on-this-computer`, account `token-cache-key`) through `/usr/bin/security -i` with commands on stdin, never argv.
- Protector unavailable (binary blocked, Keychain locked) or cache corrupt: memory-only cache, sign-in on each program start, one log line naming the reason. Plaintext never reaches disk.
- The file is protected by the data folder's permissions (section 8); Node's `mode` is not relied on for Windows.

Refresh tokens for a public client last 90 days; Conditional Access applies to every silent call.

## 6. Party calls (verified Party answer, owner decision)

Same results `src/lib/directory.ts` expects today. Basic fields: `id,displayName,givenName,surname,mail,userPrincipalName`; extended (only with `fullProfiles`): `+jobTitle,department,officeLocation`.
1. `MyProfile_V2` -> `GET /me?$select=<the app's PROFILE_FIELDS>` (all eight readable for oneself under User.Read).
2. `DirectReports_V2(id)` -> `/me/directReports` when `id` is the signed-in Manager's id, else `/users/{id}/directReports`; `$select` = requested fields limited to the allowed set; follows every `@odata.nextLink` (the app's `$top` 200 is ignored: no silent cap); drops `#microsoft.graph.orgContact` entries and entries with no `displayName`; 404 stays 404.
3. Walk: concurrent `DirectReports_V2` calls that arrive within 10 ms coalesce into one `POST /$batch` of up to 20 sub-requests; each sub-response's `nextLink` is followed with its own GET; a sub-request answered 429 is retried alone after its `Retry-After`. The app's walk (`fetchOrgTree`) sends 5 at a time, so batches carry up to 5 today.
4. `Manager_V2(id)` -> `/me/manager` when `id` is the Manager's own id, else `/users/{id}/manager`; 403 and 404 both answer `{status:404}` (the app treats 404 as "no manager"). The app calls it only when there are no reports.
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
| 5 | Another process squats the port and imitates Mordecai; control requests replayed or forged | The launcher never sends the control key. Each control request carries `X-Mordecai-Nonce` (16 random bytes), `X-Mordecai-Time` (ms) and `X-Mordecai-Proof = HMAC-SHA256(key, "mordecai-control-v1\nrequest\n" + method + "\n" + path + "\n" + port + "\n" + nonce + "\n" + time)`, where `port` is the port the launcher dialled; the program verifies with its own listening port. The program rejects a time more than 30 s off and any nonce seen in the last 60 s. Responses carry `X-Mordecai-Pid` and `X-Mordecai-Proof = HMAC(key, "mordecai-control-v1\nresponse\n" + method + "\n" + path + "\n" + port + "\n" + nonce + "\n" + time + "\n" + pid)`, computed with the program's own port and `process.pid`. The launcher checks the proof with the port it dialled and requires the pid to equal `child.pid` after a spawn, or `program.json`'s pid on reuse. Binding the port defeats a relay: a squatter on a stale port that forwards the launcher's request to the real program, Host rewritten, gets 401 (the request proof names the squatter's port), and could not forge the response proof anyway (measured with a two-server model: without the port, health and launch both verify through the relay and the squatter reads the launch code; with it, health answers 401 and the launcher refuses). The launcher sets `program.json` aside before it spawns, and `main.ts` writes it (temp file, then rename) only after `listen` succeeds. |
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
| 18 | After the program stops, another user's server takes the port and the Manager reloads the window | Residual: that server can show a fake page in the window. It gains no token: the stale session secret is worthless once the program is gone, and the shim never reloads on its own. |

## 8. Configuration and data folder

Data folder (fixed per user, no override in the release entry):
- Windows: `%LOCALAPPDATA%/Mordecai/OnThisComputer/`.
- macOS: `~/Library/Application Support/Mordecai/OnThisComputer/`.

Protection (`local/src/data-dir.ts`, S7):
- Windows, on creation: `mkdir`, then `icacls <dir> /inheritance:r /grant:r *<user SID>:(OI)(CI)F *S-1-5-18:(OI)(CI)F /q` before any file is written. The user SID comes from `whoami /user /fo csv /nh` and must match `^S-1-5-21-[0-9-]+$`. Windows tools (`whoami`, `icacls`, `reg`, `rundll32`) are spawned by full path, `path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "<tool>.exe")`, with the data folder as working folder, never by bare name: from a Git Bash environment a bare `whoami` ran GNU coreutils' `whoami`, not Windows'. Every failure stops the program: an unparseable SID, a non-zero exit or unreadable output from `icacls` exits 4 with the sentence below. On every start: `icacls <dir> /save <dir>/acl-check.txt`, read the file as UTF-16LE, parse the SDDL; every allow ACE must name the user SID, `SY`/`S-1-5-18` or `BA`/`S-1-5-32-544`, and the DACL must be protected (`D:P`). Otherwise the program exits 4 with "Mordecai's settings folder can be opened by other people on this computer. Ask IT to reinstall Mordecai for your account." The SDDL parser is a pure function with its own suite.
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

`main.ts`: a port already held by a live instance (proof verifies) -> exit 0; a busy port held by something else -> listen on port 0. In both listening cases it writes `program.json` ({pid, port, control key}) to a temp file in the data folder and renames it into place only after `listen` succeeds. Windows tools in this section (`reg`, `rundll32`) are spawned by full path (section 8). `--sign-out` and `--stop` on `launch.ts` call the matching control routes.

## 11. Route failures the app explains (S6)

S2 brought forward the part the shim needs: `RouteFailure`, `routeFailure(error)` (reading the error's `code`) and `routeFailureMessage(kind)` with the six sentences, in `src/lib/connector-error.ts`. The rest of this section (`connectorStatus`, `connectorErrorMessage`, `agentErrorMessage` and the Forms path returning these sentences, and the `isNotFound` fold) stays in S6.

Graph has no Forms responses resource, and a Copilot Studio client must be registered in the agent's own tenant. Handlers for `microsoftforms.GetFormDetailsById`, `microsoftforms.GetFormResponseById` and `microsoftcopilotstudio.ExecuteCopilotAsyncV2` return `{success:false, error:{status:501, code:"microsoft365Only"}}` and send no request.

The app learns the route's failure kinds once, at the owning Module `src/lib/connector-error.ts`: `routeFailure(error): "microsoft365Only" | "stopped" | "signIn" | "network" | "tooLarge" | "notHere" | null` (reads `error.code`) and `routeFailureMessage(kind)`:
- microsoft365Only: "This works only in <productName()> for Microsoft 365, not on this computer."
- stopped (`programStopped`, `sessionEnded`): "<productName()> stopped on this computer. Start it again with the Mordecai icon." The icon's name is the same in every Skin, so that one word carries `// wording-ok: the name of the icon the installer creates, the same in every Skin`, the waiver `whats-new.tsx` already uses for the Update icon. The rest is Skin words (the wording check rejects a bare "Mordecai" anywhere else in `src/`).
- signIn: "Your Microsoft 365 sign-in has ended. Sign in again in the window that opened."
- network: "Can't reach Microsoft 365 from this computer. Check your connection or proxy."
- tooLarge (`attachmentTooLarge`): "The PDF is too big to email from this computer. Download it and send it yourself." Trying again never helps, so the sentence does not say to.
- notHere (`notOnThisComputerYet`, `unknownOperation`, `unsupportedQuery`, `badParameter`): "This doesn't work on this computer yet. It works in <productName()> for Microsoft 365." No retry advice.
- `graphError` stays with the generic connector sentence ("Couldn't load data from X. Try again."), since it can be retried.

The same Module holds the one reader of an error's status and code (`connectorStatus(error): {status?: number; code?: string}`); `routeFailure` and `classify` in `src/lib/boss-forms.ts` read through it. In the S6 change, the status readers fold into it: `drive.ts`'s `isNotFound` (status 404, or a message naming 404 or "not found") and `isStatus404` (status only) move there unchanged, and `directory.ts`'s private `isNotFound`, which is the status-only rule, is replaced by `isStatus404`, so no caller's behaviour changes.
`connectorErrorMessage`, `agentErrorMessage` (`src/lib/agent.ts`) and the Forms error path (`classify` in `src/lib/boss-forms.ts`) return these sentences first; under CMR none of these codes occurs, so CMR behaviour is unchanged. Boss Rooms keep their Excel and SharePoint list sources on this route. The telemetry shim is a no-op, so the connector policy banner never rises here.

## 12. Test plan (tests/README.md conventions)

Logic suites (`tests/gen/*.ts`, each in its own node process; `// Runs on the local route.` marks suites that drive app modules through the shim):

| Suite | Slice | Proves |
|---|---|---|
| `local-http.ts` | S2 | Every check in 4.2 with a passing and a failing request (wrong Host 403, `localhost` Host 403, missing or wrong Origin on POST 403, `Sec-Fetch-Site: cross-site` 403, no or unknown session header 401, wrong content type 415, oversize 413 before any body read, path outside `/mordecai/` 404, missing asset 404 not shell, `__dev/console` 204 and 413 over 64 KB); launch code single use and 60 s expiry; the shell never contains a session secret; launch redemption document carries one; server timeout values; launch codes and session secrets decode to `SECRET_BYTES` bytes, and 1,000 wrong codes all get 401 while a valid code still redeems; idle exit on a fake clock: after `IDLE_EXIT_MS` of shell GETs, `__dev/console` POSTs and sessionless `/api` calls only, `onIdle` fires, while authenticated heartbeats keep it from firing; `HEARTBEAT_MS < IDLE_EXIT_MS`. S8 adds control proofs: good proof, stale time, reused nonce, a health proof replayed as a launch proof (401), Origin present (403), a proof made for another port (401), and a relaying server that forwards to the program with Host rewritten gets 401. |
| `local-pages.ts` | S2 | Shell rewrite (one entry, refuses zero or two), CSP header exact, every sentence in 4.5, no Skin word and no "team". |
| `local-graph.ts` | S2 | Real Adapter with a fake `fetch`: host per cloud, bearer only on the pinned host, `nextLink` outside the host rejected, redirect followed without `Authorization`, non-https redirect refused, 429 `Retry-After`, a final 429 (retries used up, or `Retry-After` over 30 s) answering status 429, 401 retried once with a forced refresh then `SignInRequired`, an unmapped 404 or 500 keeping its status with code `graphError` and a fixed message, timeout, error reduction, `fetch` rejection -> `NetworkUnreachable`; `program.log` contains neither `test-token`, a launch code, nor any parameter value. |
| `local-shim.ts` | S2 (local route) | Request shape and header; bytes decoding; 401 -> `sessionEnded`, network failure -> `programStopped`, neither navigates, and each `message` equals `routeFailureMessage` for its kind; sign-in episode: one `POST /api/sign-in` for concurrent `signInRequired` results, retry after success, original failure after timeout. |
| `local-users.ts` | S2 (local route) | Section 6 calls against the fake: exact requests, basic vs extended `$select`, nextLink followed past 200, orgContact and nameless entries dropped, `/me/manager` 403 -> 404, search filter over all six fields and quote doubling (a surname search and an email-prefix search each return the seeded person), photo 404, sign out then sign in as a second fake account: the first `DirectReports_V2` for the new Manager's own id goes to `/me/directReports`, `$batch` coalescing (5 concurrent calls -> one batch), and the app's `fetchMe`, `fetchDirectReports`, `fetchManager`, `fetchOrgTree`, `searchPeople`, `fetchPhoto` returning the seeded people. |
| `local-onedrive.ts` | S2, S3 | Read by path (302 followed), a missing path answering `error.status` 404 and the app's `readJson` returning its fallback, metadata shape with `FileLocator` from which `/b![A-Za-z0-9_-]{20,}/` extracts the drive; S3 adds create, update, delete, read by id, 409 on create, both id forms, rejected ids and paths, and the app's `mutateFile` (create when the file is missing, update, one retry after 409). |
| `local-sharepoint.ts` | S3, S4 | Site parsing, library match by `webUrl` (the fake's default library has `webUrl` ending `/Shared%20Documents`: reading `/Shared Documents/company.json` succeeds; an unknown library answers 404; a missing file answers 404 and the app's `writeByPath` creates it), file read/metadata/create/update, foreign drive id 400, non-SharePoint address 400 with zero requests; S4 adds list items, and a list with more pages than `$top` needs stops following `nextLink` once enough matching items are in hand (request log). |
| `local-excel.ts` | S4 | Tables, header-keyed rows, paging from the app's `$skip` (620 seeded rows: `$skip` 500 returns 120, and `vote-source`'s `startCursor` ends at 620), both file-id forms, serial dates through `iso()`, unsupported query 400 with zero requests. |
| `local-outlook.ts` | S5 | Calendars, calendarView (stops following `nextLink` at `$top`, request log), event creation, the exact `/me/sendMail` body built from the app's `sendEmail` call (`;`-joined `To`/`Cc` split, empty entries dropped, importance lower case, `Attachments` to `fileAttachment`), attachment limit. |
| `local-m365-only.ts` | S6 | Three handlers, `routeFailure` mapping for every `WireCode`, sentences (`tooLarge` and `notHere` give no retry advice), `connectorStatus` and the folded `isNotFound`/`isStatus404` answering as before. |
| `local-ops-complete.ts` | S2 | Op table keys plus `PENDING` equal the operations scanned from `src` and `generated/services` (27); `PENDING` shrinks each slice and is empty after S6. |
| `local-config.ts` | S2, S7 | Validation per setting; `MORDECAI_LOCAL_DATA_DIR` has no effect. |
| `local-msal.ts` | S7 | Fake msal client: non-login host never opened, repeat click re-opens the same URL, supersede limit, interaction-required -> `SignInRequired`, network -> `NetworkUnreachable`, scopes per cloud and with `fullProfiles`. |
| `local-token-cache.ts` | S7 | Ciphertext on disk, never plaintext; temp-and-rename; unavailable Protector -> memory only, no file; corrupt file -> signed out, no crash. |
| `local-data-dir.ts` | S7 | SDDL parser: protected user-only DACL passes; inherited `AU`/`BU`/`WD` allow ACEs fail; unparseable `whoami` output and an `icacls` failure each exit 4; tools spawned by their System32 path; macOS mode and owner rules with fake `lstat`. |
| `local-launch.ts` | S8 | Fake spawn, fetch, files, registry: starts when no instance proves the key, reuses one that does, never sends the key, refuses a squatter, refuses a relaying squatter on the stale port (the reviewer's two-server model as a test), sets `program.json` aside before spawning and accepts only `pid === child.pid`, Windows argv, macOS hand-off file 0600 with the code absent from argv, proxy resolution and spawn env, location check exit 3. |

Tools tests: `tests/tools/local-dpapi.test.mjs` (real round trip of dummy bytes through `dpapi.node` by path), `tests/tools/local-acl.test.mjs` (real `icacls` on a temp folder: protect, then the check passes; add a `BU` read ACE, the check fails), `tests/tools/local-proxy.test.mjs` (a fake CONNECT proxy on 127.0.0.1 sees `CONNECT graph.example.invalid:443` from a child started with the launcher's env; no real host contacted).

`tests/local/smoke.ts` (CI and by hand; no browser): starts `start-test-server.ts` logic in process with `MORDECAI_LOCAL_TEST=1` and a built `local/dist`; redeems a launch code; `GET /mordecai/` returns the shell with the CSP header and no secret; `POST /api/op office365users.MyProfile_V2` with the secret returns the seeded profile; forged Origin -> 403; no secret -> 401.

`tests/local/e2e.mjs` (by hand, Playwright from `tests/e2e/browser.mjs`; outputs under `E2E_OUT`; page clock pinned like the harness; no fixed sleeps):
1. Start `node tests/local/start-test-server.ts` with `MORDECAI_LOCAL_TEST=1`, a temp data folder, port 0. It calls `startProgram` with `fake-tokens.ts` and the real `graph.ts` over `fake-graph.ts`'s `fetch`, writes every fake Graph request to `<tmp>/graph-log.jsonl`, and prints one JSON line `{port, launchUrl, dir}` (`--dir <folder>` picks the data folder; the server stops when its stdin closes).
2. Journey: `/mordecai/` with no session shows "Open Mordecai from its icon" -> launch URL -> sign-in screen -> "Sign in" -> heading "<Party word> overview" -> Coverage lists the three seeded reports -> reload of a deep link renders.
3. Asserts: graph log has `GET /v1.0/me` and a directReports request; every page request went to `127.0.0.1:<port>` or `https://api.github.com` (blocked in the test by route interception); zero `securitypolicyviolation` events collected by an init script; zero console lines matching `Refused to`.

Fixtures are invented people only (Avery Brooks, Priya Shah, Marcus Lee, Elena Ruiz). Dummy token: the literal `test-token`.

Memory rule: before any install, build or e2e, check `(Get-Counter '\Memory\Available MBytes')`; under 8000 MB run only the targeted logic suites and report the skip.

## 13. Records

- `docs/specs/local-route.md`: this design and the operation map (S1).
- `docs/adr/0015-on-this-computer-route.md` (0013 is the highest on this branch; feed-hotfix holds 0014): operation-shaped Interface, header secret instead of cookie, system-browser sign-in and its IPv6 residual, staged runtime, DPAPI choice, rejected alternatives (Graph proxy, cookie session, PowerShell ProtectedData, undici proxy agent).
- `GLOSSARY.md`: **On this computer**: Mordecai running from a small program on the Manager's own computer, reading Microsoft 365 with the Manager's own sign-in. Avoid: local mode, desktop app, offline.
- `src/lib/versions.ts`: a `RELEASES` entry above the current one when the route becomes launchable (S8).
- `tests/README.md`: the local-route pass, the `local/` install line, smoke and e2e (S2, S7).
- Follow-up issues (CODING_STANDARDS.md drift rule): installers run `npm ci --prefix local --ignore-scripts`, build, stage, and create the icon; `fetchOrgTree` shows the part already fetched when one branch fails; photo lookups by held directory id instead of by name; carry the ETag through `mutateFile` for `If-Match`.

## 14. Slice order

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

## 16. Operation map

Graph paths are relative to `<pinned host>/v1.0`. Call sites are under `src/` (31 total from `grep -rhoE "[A-Za-z_]+Service\.[A-Za-z_0-9]+\(" src`, re-run for this design). Table names are the generated `dataSourceName` values. Parameter names are exactly those the generated client passes. Permissions are delegated. "Admin" marks a permission that always needs admin consent (only User.Read.All); tenant consent policy can still route any of them to IT. Basic user fields: `id,displayName,givenName,surname,mail,userPrincipalName`; extended adds `jobTitle,department,officeLocation` only with config `fullProfiles`.

| Connector operation (`tableName.operationName`) | Call sites | Graph request(s) | Permission | Response conversion | Notes | Slice |
|---|---|---|---|---|---|---|
| `office365users.MyProfile_V2` | `lib/directory.ts:84` | `GET /me?$select=<requested, limited to the eight PROFILE_FIELDS>` | User.Read | `GraphUser_V1` passed through (camelCase, read by `fromGraph`) | All eight fields readable for oneself. | S2 |
| `office365users.DirectReports_V2` | `lib/directory.ts:111` (walk via `fetchOrgTree`) | `GET /me/directReports` when `id` is the Manager's own id, else `GET /users/{id}/directReports`; `$select` basic or extended; every `@odata.nextLink` followed. Concurrent calls within 10 ms coalesce into `POST /$batch` (max 20 sub-requests). | User.Read + User.ReadBasic.All (extended fields: User.Read.All, Admin) | `{ value: GraphUser_V1[] }` without `#microsoft.graph.orgContact` entries and without entries lacking `displayName`; app's `$top` ignored (no 200 cap) | 404 stays 404 (app returns `[]`). Extended `$select` answered 403 -> retried once with basic fields. | S2 |
| `office365users.Manager_V2` | `lib/directory.ts:99` | `GET /me/manager` when `id` is the Manager's own id, else `GET /users/{id}/manager`; `$select` basic or extended | User.Read (own manager) / User.ReadBasic.All | `GraphUser_V1` passed through | 403 and 404 both answer `{status:404}`; the app returns `null` ("no manager"). Called by the app only when there are no reports. | S2 |
| `office365users.SearchUserV2` | `lib/directory.ts:66`, `:196` | `GET /users?$filter=startswith(displayName,'<term>')&$select=<basic or extended>&$top=<min(top,999)>` | User.ReadBasic.All | `EntityListResponse_IReadOnlyList_User`: `{ value: [{ Id, DisplayName, GivenName, Surname, Mail, UserPrincipalName, JobTitle?, Department?, OfficeLocation? }] }` (PascalCase, read by `fromV1`) | Filter over `displayName`, `givenName`, `surname`, `mail`, `mailNickname`, `userPrincipalName` (`or` of `startswith`, section 6). Single quotes doubled; term over 100 chars -> 400 `badParameter`. Empty term with `isSearchTermRequired` -> `{ value: [] }`, no request. Guest Managers get 403. | S2 |
| `office365users.UserPhoto_V2` | `lib/directory.ts:177` | `GET /users/{id}/photo/$value` | User.ReadBasic.All (ProfilePhoto.Read.All not needed) | bytes -> base64 string in `data` (what the CMR SDK gives for `image/*`; the app also accepts bytes) | `id` must be a GUID or a UPN. 404 -> failure 404; the app shows initials. | S2 |
| `onedriveforbusiness.GetFileContentByPath` | `lib/drive.ts:32` | `GET /me/drive/root:/{path}:/content`; the 302 is followed without `Authorization` | Files.ReadWrite | wire `bytes` -> `Uint8Array`; `fileName` = last segment | Each segment percent-encoded; `..` rejected. `inferContentType` ignored. A missing path answers `{status:404}` (section 3), which `readJson` reads as "no file yet". Needed before any screen renders (company file, roster). | S2 |
| `onedriveforbusiness.GetFileMetadataByPath` | `lib/drive.ts:33` | `GET /me/drive/root:/{path}?$select=id,name,size,eTag,lastModifiedDateTime,file,folder,parentReference` | Files.ReadWrite | `BlobMetadata`: `Id` = item id, `Name`, `NameNoExt`, `DisplayName`, `Path`, `LastModified`, `Size`, `MediaType` = `file.mimeType`, `IsFolder`, `ETag`, `FileLocator` = `<driveId>.<itemId>` | `boss-sources.ts:58` extracts the drive from `FileLocator` with `/b![A-Za-z0-9_-]{20,}/`. A missing path answers `{status:404}`, which `mutateFile` reads as "create it". | S2 |
| `onedriveforbusiness.GetFileContent` | `lib/drive.ts:34` | `GET /me/drive/items/{itemId}/content`, or `GET /drives/{driveId}/items/{itemId}/content` for the `<driveId>.<itemId>` form | Files.ReadWrite | wire `bytes` -> `Uint8Array` | Id parsed by `ops/file-id.ts`. | S3 |
| `onedriveforbusiness.CreateFile` | `lib/drive.ts:35` | `PUT /me/drive/root:/{folder}/{name}:/content?@microsoft.graph.conflictBehavior=fail`, body = text as UTF-8 | Files.ReadWrite | `BlobMetadata` from the returned driveItem | 409 -> `{ status: 409, code: "nameAlreadyExists" }`, which `isConflict` reads. | S3 |
| `onedriveforbusiness.UpdateFile` | `lib/drive.ts:36` | `PUT /me/drive/items/{itemId}/content` (or `/drives/{driveId}/items/{itemId}/content`) | Files.ReadWrite | `BlobMetadata` | No `If-Match`: the operation has no ETag parameter; last writer wins, as under CMR. | S3 |
| `onedriveforbusiness.DeleteFile` | `lib/drive.ts:37` | `DELETE /me/drive/items/{itemId}` (or `/drives/{driveId}/items/{itemId}`) | Files.ReadWrite | `{ success: true }` | 404 stays 404 (`deleteFile` treats it as done). | S3 |
| `sharepointonline.GetFileContentByPath` | `lib/drive.ts:124` | (a) `GET /sites/{host}:/{sites or teams}/{name}?$select=id`; (b) `GET /sites/{siteId}/drives?$select=id,name,webUrl`; (c) `GET /drives/{driveId}/root:/{rest}:/content`, 302 followed without `Authorization` | Sites.ReadWrite.All (no admin consent per the permissions reference) | wire `bytes` -> `Uint8Array` | Site address must match `https://<name>.sharepoint.com` or `.sharepoint.us` + `/sites/<name>` or `/teams/<name>`, else 400 with no request. First path segment names the library: it matches a drive when `decodeURIComponent` of the last segment of the drive's `webUrl` (Graph percent-encodes it: the default library ends `Shared%20Documents`) equals the decoded first segment, case-insensitively, else when the drive's `name` does. No library matches, or the file is missing -> `{status:404}` (the app's `writeByPath` then creates the file). (a) and (b) cached per program run. | S3 |
| `sharepointonline.GetFileMetadataByPath` | `lib/drive.ts:126` | (a), (b), then `GET /drives/{driveId}/root:/{rest}?$select=id,name,size,eTag,lastModifiedDateTime,file,folder,sharepointIds` | Sites.ReadWrite.All | `SPBlobMetadataResponse`: `Id` = `<driveId>.<itemId>`, `ItemId` = `sharepointIds.listItemId`, `Name`, `DisplayName`, `Path`, `LastModified`, `Size`, `MediaType`, `IsFolder`, `ETag`, `FileLocator` | `Id` carries the drive because `UpdateFile` receives only site and id. | S3 |
| `sharepointonline.CreateFile` | `lib/drive.ts:131` | (a), (b), then `PUT /drives/{driveId}/root:/{folderRest}/{name}:/content?@microsoft.graph.conflictBehavior=fail` | Sites.ReadWrite.All | `SPBlobMetadataResponse` | Only the Company admin's editor writes here. | S3 |
| `sharepointonline.UpdateFile` | `lib/drive.ts:128` | `PUT /drives/{driveId}/items/{itemId}/content` (both from `Id` via `ops/file-id.ts`) | Sites.ReadWrite.All | `BlobMetadataResponse` | The drive must be one of the resolved site's drives, else 400. | S3 |
| `sharepointonline.GetItems` | `lib/boss-sources.ts:150`, `:159`, `:232` | (a), then `GET /sites/{siteId}/lists/{list}/items?$expand=fields&$top=<page>`, `@odata.nextLink` followed only until `$top` matching items are in hand (with the `Created` filter, counted after the program's own filter); with a `Created ge` filter also `$filter=fields/Created ge '<iso>'` and `Prefer: HonorNonIndexedQueriesWarningMayFailRandomly` | Sites.ReadWrite.All | `ItemsList`: `{ value: [fields + { ID: number, Created, Modified, Author: { Email, DisplayName } }] }`; `Author` from `createdBy.user`; filter and `ID asc` re-applied in the program, then cut to `$top` | Accepted: no filter or `Created ge '<iso>'`; no order or `ID asc`. Anything else -> 400 `unsupportedQuery`, no request. Choice columns arrive as strings, which `choice()` accepts. | S4 |
| `sharepointonline.PostItem` | `lib/boss-sources.ts:242` | (a), then `POST /sites/{siteId}/lists/{list}/items` with `{ fields: item }` | Sites.ReadWrite.All | created item converted as above; the app reads `ID` | | S4 |
| `sharepointonline.DeleteItem` | `lib/boss-sources.ts:169` | (a), then `DELETE /sites/{siteId}/lists/{list}/items/{id}` | Sites.ReadWrite.All | `{ success: true }` | `id` must be a positive integer. | S4 |
| `excelonlinebusiness.GetTables` | `lib/boss-sources.ts:64` | `GET /drives/{drive}/items/{itemId}/workbook/tables?$select=id,name` | Files.ReadWrite (Excel needs a write permission even to read) | `{ value: [{ Id, Name, DisplayName }] }`, `Name` = table name | `source` must be `"me"`; `file` parsed by `ops/file-id.ts` (plain or `<driveId>.<itemId>`); `drive` must match `^b![A-Za-z0-9_-]{20,}$`. | S4 |
| `excelonlinebusiness.GetItems` | `lib/boss-sources.ts:94`, `:102` | `GET .../workbook/tables/{table}/headerRowRange?$select=values`; `GET .../workbook/tables/{table}/rows?$top=250&$skip=<appSkip + fetched>`, starting at the app's `$skip` (default 0), until `$top` rows are collected or a page comes back short; at most `$top` returned | Files.ReadWrite | `ItemsList`: `{ value: [{ <header title>: cell, ... }] }` | Date cells stay Excel serial numbers (`iso()` converts). `$filter`, `$orderby` or `$select` given -> 400 `unsupportedQuery`. `dateTimeFormat` is accepted and ignored; `idColumn` is not rejected. The app pages itself (`excelRows(book, skip)`, 500 at a time; `vote-source`'s `startCursor` loops until a short page), so starting at 0 would repeat the first page forever. | S4 |
| `office365.CalendarGetTables` | `lib/calendar.ts:9` | `GET /me/calendars?$select=id,name,isDefaultCalendar&$top=100` | Calendars.ReadWrite | `EntityListResponse_Table`: `{ value: [{ Name: id, DisplayName: name }] }`, default calendar first | | S5 |
| `office365.GetEventsCalendarViewV3` | `lib/duels.ts:46` | `GET /me/calendars/{id}/calendarView?startDateTime=&endDateTime=&$orderby=start/dateTime&$top=<n>&$select=id,subject,start,end,organizer,attendees,isAllDay,webLink,showAs,importance` with `Prefer: outlook.timezone="UTC"`, `@odata.nextLink` followed only until `$top` events are in hand | Calendars.ReadWrite | `{ value: [{ id, subject, start, end (UTC, no zone suffix), organizer (email), requiredAttendees, optionalAttendees (emails joined with ";"), isAllDay, webLink, showAs, importance }] }` | | S5 |
| `office365.V4CalendarPostItem` | `lib/calendar.ts:40` | `POST /me/calendars/{id}/events` with `subject`, `body {contentType:"html"}`, `start`/`end {dateTime, timeZone:"UTC"}`, `attendees` (from `requiredAttendees` split on ";"), `importance`, `showAs`, `isReminderOn`, `reminderMinutesBeforeStart`, `responseRequested` | Calendars.ReadWrite | `GraphCalendarEventClientReceive`: `{ id, webLink, subject, start, end }` | `timeZone` must be the value the app sends, "(UTC) Coordinated Universal Time"; any other -> 400 `badParameter`. | S5 |
| `office365.SendEmailV2` | `lib/email.ts:66` | Input: `parameters.emailMessage` (`ClientSendHtmlMessage`, PascalCase): `To`, `Cc`, `Bcc` as `;`-joined strings, split into `{emailAddress:{address}}` with empty entries dropped; `Subject`; `Body` (HTML); `Importance` (`"Normal"`) lower-cased; `Attachments [{Name, ContentBytes}]` mapped to `fileAttachment {name, contentBytes}`. `POST /me/sendMail` with `message { subject, body {contentType:"HTML"}, toRecipients, ccRecipients, bccRecipients, importance, attachments [{ "@odata.type": "#microsoft.graph.fileAttachment", name, contentBytes }] }`, `saveToSentItems: true` | Mail.Send | 202 -> `{ success: true }` | Attachments over `MAX_ATTACHMENT_BYTES` in total -> 413 `attachmentTooLarge`, no request. The one attachment is the export PDF. | S5 |
| `microsoftforms.GetFormDetailsById` | `lib/boss-forms.ts:57` | none | none | `{ success: false, error: { status: 501, code: "microsoft365Only" } }` | Graph has no Forms responses resource. | S6 |
| `microsoftforms.GetFormResponseById` | `lib/boss-forms.ts:75` | none | none | same | same | S6 |
| `microsoftcopilotstudio.ExecuteCopilotAsyncV2` | `lib/agent.ts:62` | none | none | same | A Copilot Studio client must be registered in the agent's tenant. | S6 |
| (telemetry) `initializeLogger`, `Metric` | `lib/connector-policy-monitor.ts` (LOCKED) | none | none | no-op in `src/lib/local-route/telemetry.ts` | The policy banner never rises on this route. | S2 |

Totals: 27 operations, 31 call sites. 24 map to Graph, 3 are Microsoft 365 only. Before S6 an operation not yet handled answers `{ status: 501, code: "notOnThisComputerYet" }` and sits on the `PENDING` list; from S6 an unknown name answers 400 `unknownOperation`.
