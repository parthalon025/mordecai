---
status: accepted (owner, 2026-12-09: build the route, ask only for the basic permissions); amended 2026-12-10 (owner, 2026-12-09: the Seam moves above the generated clients)
---

# On this computer: a small program on the Manager's computer answers the app's typed calls (amended 2026-12-10: the Seam moved above the generated clients)

Mordecai runs only inside Microsoft's Copilot Managed Runtime (CMR) today. The owner asked for a second way to run it, On this computer, where the same app reads the same OneDrive files with the Manager's own sign-in. CMR stays as it is. The full design is `docs/specs/local-route.md`.

## Decision

- **A per-user Node program** serves the built app at `http://127.0.0.1:<port>/mordecai/` and holds the Manager's work sign-in. The page never sees a token.
- **The page asks for operations, not Graph requests.** _Amended: the Seam moved, see "Amendment" below._ As first committed, the seam was the generated client's `executeAsync({ connectorOperation: { tableName, operationName, parameters } })`. A browser shim replaced the SDK at build time (`vite.config.local.ts`) and posted each operation to `POST /mordecai/api/op`; the program looked it up in a table of the 27 operations the app calls, and only those, and called Microsoft Graph with the Manager's delegated token. Forms votes (Graph has no Forms responses) and Ask Gestalt (Copilot Studio answers only inside the agent's own tenant) fail with a sentence that says they work only in Microsoft 365.
- **The page's credential is a per-session secret in `sessionStorage`, sent as a header.** A one-time launch code, handed to the window by the launcher, is exchanged for it. No cookie.
- **Sign-in uses the system browser** through msal-node's interactive flow (PKCE, state, loopback redirect). Permissions are delegated and basic by default (owner decision 2026-12-09); IT can add `User.Read.All` through a setting to show other people's job title, department and office.
- **The program runs only from a staged copy** in the user-only data folder, whose permissions it checks on every start.
- **The token cache is encrypted at rest**: on Windows with Microsoft's prebuilt `dpapi.node` loaded by file path (current-user scope), on macOS with a key kept in the login Keychain. When neither works, the cache stays in memory and the Manager signs in on each start.
- **Proxies** go through Node's built-in environment proxy (`NODE_USE_ENV_PROXY=1`, `HTTPS_PROXY`), which the launcher sets.
- **The CMR build is untouched.** The stylesheet keeps Tailwind's automatic scan and excludes each of the local route's paths with `@source not` (the test lint holds the list), so its files never change what CMR ships. Measured: main's build and main's build with these files plus probe files in the excluded paths give byte-identical `index.html`, stylesheet and script.

## Considered options

- **A Graph proxy for the page.** Rejected: any script in the page could send any Graph request with the Manager's token. The operation table limits the kinds of call to what the app already makes.
- **A session cookie.** Rejected: browsers do not keep cookies apart by port, so a server another local user runs on another loopback port could receive it. `sessionStorage` is kept per origin, and so per port.
- **PowerShell's ProtectedData for the cache.** Rejected: a PowerShell process per cache read and write. `dpapi.node` round-trips in process; the package's own entry is not used because it fails to load without keytar.
- **An undici proxy agent.** Rejected: a new dependency for what Node 24 already does for `fetch` through its environment proxy (measured with a fake proxy).
- **The Windows sign-in broker (WAM).** Later: it removes the residual below but needs a native broker module.

## Consequences

- Residual: msal-node listens on IPv4 only and gives the browser `localhost`. Another local user who binds `[::1]` on that port can receive the sign-in code (useless without the PKCE verifier) and stall the sign-in; a new attempt after five minutes recovers. WAM is the fix.
- Malware running as the same OS user is out of scope: it can call DPAPI as that user.
- _Superseded by the amendment:_ IT does not register an app or hand out a client id. One Mordecai registration serves every organization, and each organization's IT approves it once. A computer with no settings file says Mordecai isn't set up on this computer yet.
- _Restated by the amendment:_ every new Interface method needs a typed handler and a local Adapter (see "Consequences, restated").

## Amendment (2026-12-10): the Seam moves above the generated clients

The owner decided on 2026-12-09, on the design review's recommendation, to move the Seam. This is spec #94's "Seam placement". It replaces the second bullet of the Decision and the two last Consequences. Everything else above stands: the header secret, the system-browser sign-in, the staged runtime, the encrypted cache, the proxy rule and the residuals.

### What changes

The routes part above the generated clients, at four area Interfaces: **Files, Directory, Votes, and Calendar and mail**.

- Each Interface has a **CMR Adapter**. It holds the generated-client calls and the decoding of connector shapes, moved out of today's wrapper Modules, and it makes the same connector calls, in the same order, with the same arguments. It is the default Adapter in the CMR build.
- Each Interface has a **local Adapter**. It sends typed calls to the program through one page transport, and the program calls Microsoft Graph. The local build swaps each CMR Adapter Module for its local Adapter by build-time alias. The CMR build never names a path from the local route.
- The program answers a **closed table of typed calls**, not connector names: 20 calls (Files 7, Directory 5, Votes 5 of its 7 methods, Calendar and mail 3), or 21 when release 1.14.0's person lookup by directory id is on main. The table is typed over the list of calls.
- **Ask Gestalt stays at the SDK Seam, with no Agent Interface.** On the local build a small SDK stand-in refuses every connector operation without calling the program, and answers the one Copilot Studio operation with the Microsoft-365-only failure. The two Forms methods of the Votes Interface never leave the page for the same reason.

### Why the Seam moves

At the SDK Seam the program has to rebuild each connector's answer shape so the app can take it apart again. That costs five things:

- **Connector dialect.** The program reads filter text, addresses joined with semicolons, a fixed time-zone name, and file ids that carry a drive.
- **Untyped parameters.** They arrive as a loose record, so a renamed parameter reads as empty instead of failing to compile.
- **No version on the connector's file write.** The write has no version parameter, so a save cannot carry a version check and cannot stop one window overwriting a newer copy.
- **A second retry rule.** The Party walk is joined into Graph batches by a timer with its own retry rule, beside the Graph Adapter's.
- **A completeness suite that counts patterns.** It scans call sites with a pattern, and release 1.13.3 already breaks its count (26, where it expects 27).

Seven operations are built that way. Twenty more connector imitations would follow.

### Rejected alternatives

- **Keep the SDK Seam and build connector imitations for the 20 remaining operations.** It repeats the seven that already cost the five things above, twenty more times.
- **A hybrid:** the SDK Seam for Files and Directory, area Interfaces for Votes and for Calendar and mail. Files and Directory are the two areas whose problems come from the connector dialect (the unversioned write, the timer-joined walk), so the hybrid would keep exactly those, and leave two Seams and two completeness rules.

### What still holds

What this ADR was written to protect is unchanged:

- the page asks for calls from a closed list and never for a Graph request;
- no token or Graph address reaches the page;
- the CMR build is untouched (its `index.html`, stylesheet and entry script stay byte-identical to main's while route work is on its branch).

### Consequences, restated

- **Every new Interface method needs a typed handler and a local Adapter.** The typed handler is enforced by the compiler: the handler table is typed over the list of calls, so a call with no handler does not compile. The local Adapter is enforced by the built-output check: after the local build, a gate step and a CI step fail when the output still holds a moved area's connector data-source name or operation name.
- During the move, the completeness suite checks the typed call table plus the connector names that remain, with Copilot Studio counted as answered in the page. It shrinks as each area moves and is deleted with the last connector name.
- Each area's move lands on main as its own pull request, proven to change nothing on the Microsoft 365 route by a literal table of connector calls written from main beforehand.
- **IT approves one registration once.** The route has one Mordecai app registration, created only by the owner. Each organization's IT approves it once, with an approval link the program shows, before Managers sign in. This amends ADR 0001 for this route only.
