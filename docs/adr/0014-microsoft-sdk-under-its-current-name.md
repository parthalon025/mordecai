---
status: accepted (owner, 2026-12-09)
---

# Mordecai moves to Microsoft's SDK and setup tool under their current names

In November 2026 Microsoft renamed the SDK Mordecai is built on, `@microsoft/managed-apps`, to `@microsoft/cmr-apps`, and its setup tool, `@microsoft/managed-apps-cli`, to `@microsoft/cmr-cli`. Mordecai now depends on `@microsoft/cmr-apps` 1.1.0, and all three installers install `@microsoft/cmr-cli` 1.1.0. Each is pinned to that exact version.

## Context

- The first fix for failing first installs (1.13.2, before this move) pinned the setup tool under its earlier name (`@microsoft/managed-apps-cli` 0.32.2). The unpinned tool had fetched the renamed CLI, whose code generator writes `@microsoft/cmr-apps/data`, a package the app didn't list.
- The earlier names get no new releases. A user's setup folder already holds `@microsoft/cmr-cli` 1.1.0 from a first install that stopped at the build.
- The compatibility analysis for this move compared the two packages export by export. `./data` is the same module under the new name. The one runtime difference Mordecai reaches is that binary results (a profile photo, a file read) can arrive as a `Uint8Array`. The analysis also checked `ms.config.json`: cmr-cli 1.1.0 reads a `"version": "0.0"` config and keeps it, so that file needs no conversion.

## Decision

- `package.json` depends on `@microsoft/cmr-apps` 1.1.0 (exact). It lists `@microsoft/cmr-cli` 1.1.0 as a devDependency, because `ms app init` writes the CLI there; with the same version already listed, that edit changes nothing. It also declares `esbuild` within the range vite accepts. Without that declaration, bun hoisted cmr-cli's own esbuild over vite's.
- Both lockfiles change only in these entries. Every locked package is served by the company feed (`scripts/check-npm-feed.mjs`).
- The import specifiers in `generated/`, `src/lib/connector-policy-monitor.ts` and `vite.config.ts`'s pre-bundled entry read `@microsoft/cmr-apps/`. These are files the template marks as its own (docs/app-builder-template.md); this ADR is the owner's leave to edit them.
- The installers keep one Module for the package checks, `scripts/install/setup-check.mjs`:
  - **Conversion.** Before the build, it rewrites imports in `generated/` from the old SDK name to the new one, using one rename table (`SDK_RENAMES`) and nothing else. It does this only when package.json lists the new name and not the old one, and says so in the black window.
  - **Unknown packages.** An import of any other unlisted Microsoft package still stops setup with plain words.
  - **Setup tool.** A setup tool under any other name or version is replaced, and the installer's own files beside it stay.
  - **A file that can't be written.** The conversion reads every file before it writes one, writes each through a staged copy renamed over the original, and when a write fails stops with its own words (exit code 2: close what has the folder open and run again; the conversion finishes the rest). It does not tell the person to start over.
  - **Sign-in.** cmr-cli 1.1.0 exits 0 from `ms auth status` whether or not anyone is signed in, so the installers read `ms auth status --json` (`signedIn`) through this Module (`auth`, `signedOut`). The exit code alone skipped the sign-in step, and the browser sign-in came unannounced inside `ms app init`. The harness's fake `ms` answers this way by default.
- An install counts as an update only once the setup folder holds `installed-version`, which is written after the first publish. A first install that stopped after registering runs again as a first install: it shows the first-install words and the sharing question, and it doesn't register again. (Before this, an install that stopped at the build came back as an "update", and nobody was asked whom to share with.)
- The installer lint (`tests/lint/installer.mjs`) checks all of this. The three installers' pin must be the code-generating partner of the SDK in `dependencies` and equal to the devDependency's version. The conversion and the setup-folder check are proven on fixtures every run.

## Considered options

- **Stay on the earlier names (managed-apps 0.5.11 with managed-apps-cli 0.32.2).** Rejected by the owner. Those packages are frozen, and a user who already has cmr-cli 1.1.0 would have it replaced.
- **Put package.json back after `ms app init` rewrites it.** Rejected. The installer would carry an extra step, the lockfile wouldn't cover the CLI's own dependencies for the feed check, and a copy already registered by an earlier run would keep the edit.
- **Ask users with an earlier copy to start over.** Rejected. The conversion is a rename of import specifiers only, and the table holds one entry.

## Consequences

- Copies connected before the rename convert on their next update. No user action is needed.
- `src/lib/directory.ts` decodes a photo from bytes as well as from base64 text (`photoDataUrl`; since #108 it lives in the directory's Microsoft 365 Adapter, `src/lib/directory-cmr.ts`). The payload readers in loot and the company file accept a `Uint8Array`. The gen suites cover all three. cmr-apps decodes an image response from base64 only when the host marks it `bodyEncoding: "base64"`; otherwise it hands back the text's bytes. `photoDataUrl` reads either, and the e2e host mock sends the marked form.
- `.vite-cache` built against the earlier name must be cleared once on a developer's machine. Vite rebuilds it.
- The uninstallers need no change: they already remove the setup folder whichever tool it holds.

## Unverified until the first install

Mordecai's own runtime behaviour on `@microsoft/cmr-apps` 1.1.0 has not run against a tenant. The analysis, the type check, the build and the fake-CLI installer harness all pass. The first real install is the acceptance test:

- `ms app deploy` publishes the pushed commit.
- On freshly generated code, a OneDrive file write followed by a read works.
- On freshly generated code, a SharePoint file write followed by a read works.
- (Added 2026-12-09.) The Mac installer runs end to end. It is parsed under bash 3.2, linted, and its helper that calls the setup tool is run against a stand-in in CI, but nothing has run it on a Mac.
- (Added 2026-12-09.) The setup tool's install scripts run under newer npm versions. A harness run on npm 11.12 warns that npm didn't run esbuild's install script, because no allow-list covers it. The same warning showed before the tool was installed from a lock, and the fake setup tool still ran. What Microsoft's real tool needs from esbuild's install script on such an npm is untested.

## Rollback

Revert the commits that made this move.

- package.json and both lockfiles go back to `@microsoft/managed-apps` 0.5.11, and the devDependency is removed.
- The specifiers and the installers' pin go back to `@microsoft/managed-apps-cli@0.32.2`. The lint's partner rule makes those three move together.
- `SDK_RENAMES` takes the reverse entry, so that copies updated in between convert back.

## Amendment, 2026-12-09: the setup tool installs from its own lock, and a snapshot catches drift

Release 1.13.3 changes how the setup tool is installed and how a change to it is caught. The pin above stays: `@microsoft/cmr-cli` 1.1.0.

- **The lock.** `scripts/install/cli` holds a `package.json` and a `package-lock.json` that pin the setup tool and every package it uses, each from the public npm registry with a checksum, at a version at least 7 days old, which is what a company package source serves. All three installers install the tool with `npm ci` from that lock, into the setup folder, exactly as locked. Before 1.13.3 they ran `npm install` on the tool alone, which fetched the newest version of each of its packages, so any package published in the past week stopped every install on a company computer that got its packages through a source holding new versions back.
- **A tool that differs is replaced.** `setup-check.mjs tool` compares the setup folder with the shipped lock, by npm's own record of what it installed, and answers keep (every part matches), install exactly as locked, cannot replace, or lock missing or changed. A tool whose parts differ from the lock, including the right tool from the earlier unlocked install, is replaced; the installers' own files beside it stay. A missing or changed lock stops setup before anything is installed, with words that say to download Mordecai again and not that running again picks up. A tool named explicitly for development or the harness (`MORDECAI_CLI_PACKAGE`) installs as named, without the lock.
- **The contract snapshot.** `scripts/install/cli/contract.json`, made by `scripts/ms-contract.mjs` from the pinned tool, records its version, the help of every command path the installers call (and of the `app add` group), the options each command takes and whether each needs a value, and the tool's refusal of an unknown command. A CI job makes it twice from the lock on windows-latest, requires identical results, then requires the committed file, and uploads the fresh one when they differ. The installer lint requires that the installers' command paths equal the snapshot's, that none is recorded as missing, and that the snapshot's version is the installers' pin. The harness's fake setup tool takes every decision about whether a call fits from the snapshot. A dropped command or a renamed flag in a newer tool now turns CI red before a Manager meets it. The job runs only the version, help and one unknown command, never a sign-in, so what the tool does past help is still unchecked (see "Unverified").
- **Rollback.** Reverting to the earlier names also regenerates the setup tool's lock for the earlier tool (as its `package.json` says, with `--before` a date at least 7 days back) and the snapshot (take the contract job's artifact, or run the maker). The lint ties both to the installers' pin, so a pin that moves without them fails the gate.
