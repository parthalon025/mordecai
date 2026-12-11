---
status: accepted for the no-bundle decision (owner, 2026-12-10, "Agree" to "1. no bundle, 2. add this spec"; issue #274, spec #385, ticket #386). The skip paragraph is unverified until the hand run.
---

# Mordecai.zip carries source only; Microsoft builds the uploaded commit

Mordecai.zip stays the release's source, with no packages in it. Setup fetches what it needs from each publisher. Setup registers the app as a Git-backed app, uploads its source with Git, and Microsoft builds the uploaded commit when setup publishes. The app's install and build on the Manager's computer stay the normal path, and they are a check: nothing they make is published. When that check's download fails on npm's public package source, setup skips it and goes on (spec #385).

## Context

- Setup runs `npm install` for the app (623 locked downloads) and `npm run build` on the Manager's computer. When the download fails, setup stops today.
- The build folder and the downloaded parts are git-ignored, so they never leave the computer. Setup's upload is a `git push` of the source. Microsoft's pinned setup tool (cmr-cli 1.1.0) says in its own help for `ms app deploy`: "git-backed apps (native/github) deploy a commit". The installers register with `app init --repo native`.
- The download fails for reasons that are not the Manager's: antivirus holding a file while npm renames it, application control refusing `esbuild.exe` (which the app's install starts from the app folder), a flaky network, or a network that drops the connection to npm's public source.
- The owner asked whether all packages should just be included in the zip. That question is answered here, with its numbers, so it isn't reopened without new facts.

## Decision

- **No bundle.** Mordecai.zip stays `git archive` of the release's tag. The getters and the Update icons download GitHub's tag archive and never the zip, so a bundle in the zip would reach no one who runs setup.
- **Setup fetches from publishers.** Node.js, Git Credential Manager and npm's packages come from their publishers, each under its own rules (ADR 0021 for a pinned program).
- **Microsoft builds the uploaded commit.** Setup's local install and build stay the normal path and are a check. Mordecai.zip carries no build.
- **The skip** (unverified until the hand run). When the app's install still fails after every retry setup makes, setup puts the app's lock back from its last commit and asks the setup Module (`appSkip` in `scripts/install/setup-check.mjs`). The Module says skip only when npm uses npm's public package source, npm's failure is not a refused sign-in, a refusal, a proxy sign-in, a certificate failure or a changed download (`APP_SKIP_STOPS`), and the lock names npm's public source and a sha512 checksum for every part it downloads (`lockFromRelease`; the gate holds the repository's own lock to it). On a skip, setup says so in one line, skips `npm run build`, and goes on to save, upload and publish. A company package source's refusal still stops setup, with the stop for the app's parts.

## Alternatives

- **Bundle every package in Mordecai.zip.** A bundle costs 164 to 208 MB per chip, against 13.3 MB today. Nothing that runs setup downloads the zip. A zip downloaded with Safari and unpacked by Archive Utility quarantines every file (Apple developer forum thread). Whether Gatekeeper then refuses npm's native files is unverified until the Mac hand run (#188). Microsoft's sign-in runtime, which the setup tool needs, ships with no licence text, so it can't be passed on in a bundle. Not chosen.
- **Publish a build made ahead** (`app init --repo none` with `ms app deploy --artifact`). It needs an administrator's environment setting and changes the route. Not chosen.
- **Fetch the app's parts from another source when npm's own fails.** It would route around an organization's package rules. Not chosen.

## Consequences

- When the app's install works, every step, window and word is as before.
- On npm's public source, a failed download of the app's parts no longer stops a Manager whose app would publish: Microsoft's build installs the release's locked parts, each with its public address and checksum.
- A company package source, a refused sign-in, a refusal, a proxy sign-in, a certificate failure and a changed download still stop setup on any source.
- When publishing fails after a skip, Microsoft's build was the first build of that version. Setup asks Microsoft for its report on that build (`ms app build-status --show-log --non-interactive`) and stops with words that say whose move it is.
- The stand-in setup tool deploys a Git-backed app without a build folder, as the pinned tool does. Both installer harnesses hold every phase to the guard by its last app install instead.
- Making the skip the default for everyone (no local install or build at all) is a later owner decision, after a real tenant has published from a skip.

## Unverified until the hand run

This record rests on ADR 0014's line, itself unverified until the first install: "`ms app deploy` publishes the pushed commit". It was read from Microsoft's pinned tool and its help, not seen.

- Microsoft does not document its build's install command, package manager, Node.js version or package source.
- The uploaded commit carries two lock files, `package-lock.json` and `bun.lock`. Which one Microsoft's build installs from is unknown. The uploaded parts are the release's only when it installs from `package-lock.json`.
- No real tenant has published from a skip. The hand run (its own ticket, before the installer tickets merge): an update on npm's public source with npm unable to reach it publishes and opens the new version, and `ms app build-status --show-log` shows what Microsoft's build used, recorded with ids removed.
- If Microsoft's build does not build the uploaded commit, the skip does not ship.

## Rollback

- The no-bundle decision needs no rollback: nothing was added.
- The skip: remove the skip branch from the three installers and the skip's functions from the setup Module. The app's failed install then stops with the stop for the app's parts, as before.
