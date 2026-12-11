---
status: accepted (owner, 2026-12-10; issue #274, spec #377, tickets #378 to #384)
---

# Setup tries once more through the computer's proxy, and never signs in to one

On a network where the internet is reached only through a proxy, setup's first try of every step still runs exactly as it does today. Only when a step fails because it couldn't connect (or a proxy refused it) does setup read the proxy the computer is set to use, try that step once more through it, and keep using it for the rest of that run. The owner's answer of 2026-12-10 (#274, Owner decisions): "Retry on failure only": setup reads the computer's proxy only after a connection failure, uses it for the retry and the rest of that run, stores nothing and sends no credentials. Company certificates and proxies come into play only on a retry after a failure.

## Context

- A Manager's company PC often reaches the internet only through a proxy that the browser finds from Windows' internet settings (or the Mac's network settings). curl, npm, Node.js and Git don't read those settings, so every download and upload fails although websites open.
- A first try that changes nothing keeps every working network exactly as it was: the owner's rule that existing routes stay the same.
- Some proxies ask for a sign-in or block GitHub, nodejs.org, npm's package source or Microsoft. Setup can't answer a sign-in safely, so those cases are for the Manager's IT admin.
- The Windows getter and the Node.js download run before Node.js exists, so they read the proxy with cmd (reg.exe by its full path), and the setup Module (`scripts/install/setup-check.mjs`) holds every rule their copies are held to by the installer lint.

## Decision

- **When.** The computer's proxy is read only after a step failed with a connection cause (curl's connection codes, `CURL_NETWORK_CODES`; npm's, the setup tool's or Git's unreachable line) or a proxy that refused. Never before a first try, never in a step that worked.
- **What is read.** The current user's Windows internet settings (and the policy value that says whether they are per-user), or `scutil --proxy` on a Mac, each by full path. A proxy script or automatic detection is never fetched or run: setup says so and names `HTTPS_PROXY` as what IT sets. A proxy address that isn't a plain host and port is never used.
- **The retry.** One more try of that step through the proxy, with the computer's leave-out list where setup can check it (the setup Module's `retryEnv`). The getter's and the Node.js download's hand-on, which run before Node.js exists, add only loopback to the run's `NO_PROXY`; a later failure gets the Module's leave-out retry.
- **For the rest of the run.** `HTTPS_PROXY`, `HTTP_PROXY`, `NO_PROXY`, `NODE_USE_ENV_PROXY` (and the trust option the certificate retry uses) are set in setup's own process and passed to the programs it starts. Nothing is saved: no setting file, no registry value, no global Git or npm setting.
- **No sign-in.** Setup never sends a user name or password to a proxy, and never passes one it finds in a variable to a program that would send it. A proxy that asks for a sign-in, or still fails after the retry, gives the proxy stop: a sentence for the Manager's IT admin naming what the proxy may block and what to show them. After a retry through the proxy, the codes that give it are `CURL_PROXY_STOP_CODES` (curl 8 with `--fail` ends a proxy's refusal of the tunnel with 22).
- **The test lever.** `MORDECAI_PROXY_SETTINGS` names a file holding what reg.exe or scutil prints; the readers read it and never ask the computer. It is a frozen environment name (`FROZEN_ENV` in `tests/lint/installer.mjs`) with its three readers: the setup Module, the getter, and the shared reader `scripts/install/proxy-reader.cmd`. Every harness phase sets it, so no run reads the real computer's proxy.

## Consequences

- On a proxy-only network every run spends one failed try before the retry, because nothing is saved between runs.
- Networks that need a proxy script, a sign-in, a machine-wide policy proxy or the WinHTTP proxy still stop, with a stop that names IT's move.
- Reversing this (saving the proxy, reading it before a first try, or signing in) changes what the guide tells IT admins setup does, and needs a new record.
