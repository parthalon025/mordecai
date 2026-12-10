---
status: accepted (owner, 2026-12-09: build the route, ask only for the basic permissions)
---

# On this computer: a small program on the Manager's computer answers the app's connector operations

Mordecai runs only inside Microsoft's Copilot Managed Runtime (CMR) today. The owner asked for a second way to run it, On this computer, where the same app reads the same OneDrive files with the Manager's own sign-in. CMR stays as it is. The full design is `docs/specs/local-route.md`.

## Decision

- **A per-user Node program** serves the built app at `http://127.0.0.1:<port>/mordecai/` and holds the Manager's work sign-in. The page never sees a token.
- **The page asks for operations, not Graph requests.** The seam is the generated client's `executeAsync({ connectorOperation: { tableName, operationName, parameters } })`. A browser shim replaces the SDK at build time (`vite.config.local.ts`) and posts each operation to `POST /mordecai/api/op`; the program looks it up in a table of the 27 operations the app calls, and only those, and calls Microsoft Graph with the Manager's delegated token. Forms votes (Graph has no Forms responses) and Ask Gestalt (Copilot Studio answers only inside the agent's own tenant) fail with a sentence that says they work only in Microsoft 365.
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
- IT must register an app in Entra and give the Manager a client id; with none, the program says Mordecai isn't set up for the organization yet.
- Every connector operation the app adds later needs a handler here: a suite compares the operation table with the operations the app calls and fails the gate when they differ.
