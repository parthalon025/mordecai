# Coding standards (read at review)

Mechanical rules are checks, not standards: wording (`tests/wording`), types, lint and the suites in `tests/`. This file holds the judgement calls a reviewer must check in every diff.

## Tests
- A test that pins known-wrong behaviour is marked `KNOWN BUG:` with the to-do it waits on.
- Reject speed changes without before/after measurements.

## Wording
- Game word first, original in brackets on first use in a view: "Duel (1:1)", "Battle (meeting)". Terms come from `GLOSSARY.md`; a new concept gets a glossary entry in the same change.
- Plain words outside the app: emails to other people, PDFs meant for others and the handoff guide use everyday wording unless Justin says otherwise.
- Guidance is unsourced: no citations, author names or "research shows" in tips and playbook text.
- Boss Rooms and Raids describe how people think. No right/wrong, winner/loser or score-the-answer language.

## Build for everyone
- Never tailor features, logic, content or tests to the people currently loaded (Justin's or test data). Handle all 34 themes, any domain mix, Top 5 or All 34, any Party size and any names, including one person and none.
- Thresholds and ranges come from one named constant (for example natural = Top 5, growth zone = ranks 6–17), never repeated literals.

## Privacy
- Private data (Boss Rooms crawler records, why text, Stretch notes) never goes into emails, PDFs for others, the handoff guide, the shared Bestiary or Gestalt's files. Check `DATA_FILES` in `src/lib/features.ts` when a new file is added: who can read it and whether Gestalt may.

## Releases
- A user-visible change updates `RELEASES` in `src/lib/versions.ts` (semantic versions; MINOR = new features), and through it the rulebook Gestalt reads. What a release needs (its entry, a content block in `tests/gen/boss-copy.ts`, the wording rules) is in the header comment of `src/lib/versions.ts`. A new page or tab updates `FEATURES`.
- A hard-to-reverse decision gets an ADR in `docs/adr/`.
- A release that changes Microsoft's SDK or setup tool (package name or version) is accepted by its first real install, not by the harness's fake `ms`: `ms app deploy` publishes the pushed commit, and on freshly generated code a OneDrive and a SharePoint file write, each followed by a read, work (ADR 0014).

## Installers
- `install-windows.ps1` and `install-windows.mjs` leave the same app behind, so a change to one lands in both: its steps, and the icons and settings files it writes. `install-mac.sh` follows where the step exists on Mac. (The 1.13.1 Defender bug was half this drift: the `.mjs` wrote a working Update icon, the `.ps1` a blocked one.)
- The installers' default setup tool is pinned to an exact version, is the code-generating partner of the SDK in `package.json`, and is the version `package.json`'s devDependencies list (the installer lint checks all three). A rename of Microsoft's SDK goes in `SDK_RENAMES` in `scripts/install/setup-check.mjs`, so copies connected under the earlier name convert on update.
- Every call to Microsoft's setup tool goes through the installer's helper (`Invoke-Ms` (with -Read or -List), `ms(...)`, `ms.read(...)` and `ms.list(...)`, and on the Mac `ms_with_retry` and `ms_read`, which alone call `ms_call`; the list read goes through `setup-check.mjs app-list`) with each argument written out, and fits `scripts/install/cli/contract.json`, the snapshot `scripts/ms-contract.mjs` makes from the pinned tool (the installer lint's ninth rule). A pin change remakes it with the lock: run the maker, or commit the CI contract job's artifact.
- The names installed copies, getters and uninstallers call by are frozen: the entry and getter files, the files an uninstaller recognises an app folder by, and the `MORDECAI_*` variables the shells read. Each is listed once in `tests/lint/installer.mjs` (`FROZEN_FILES`, `FROZEN_ENV`), and a ticket that adds one adds it there. A native shell starts PowerShell only as the bare `powershell.exe`, and the route-check line is the same byte for byte in every Windows shell (the installer lint's tenth to thirteenth rules). `Get-Mordecai.cmd` runs from a copy of itself in the temporary folder, so its update never rewrites the file it runs, and it keeps one block of lines made only of colons where the getters of 1.8.0 to 1.15.2, which ran where they were double-clicked, read on after their copy step: when the lines above the colons grow or shrink, the installer lint's fifteenth rule says how to move them.
- The Mac installer writes each Update icon (the setup folder's and the Desktop's) to a hidden file beside it and moves it over the icon, never in place: an update runs from that icon while setup writes it, and bash reads on in a running script at its old byte count (the installer lint's nineteenth rule; the Mac harness's `update-icon-older`).
- An update rewrites the Windows Update icon while it runs, so its hand-off to the getter copy is one parenthesised line that ends the run, and older icons land in its one block of colons (the installer lint's twenty-second rule, which says how many colons to add or bytes to cut; the harness's `update-icon-*` scenarios).
- Company computers install from a feed that serves a version only once it is 7 days old. CI's "Company npm feed has every locked package" job is red while `package-lock.json` locks a younger one; it clears itself once they age, so re-run it after the date it prints rather than wave it through (1.13.2 was that lock).

## Design vocabulary
Words for talking about the code's design in plans, reviews, reports, commit messages and docs. Domain words (Party, Crawler, Raid…) live in `GLOSSARY.md`. Reviewers flag any "Don't say" word.

Use these terms exactly. Never use the words in "Don't say". A file or folder name (for example `src/components/`) may be quoted as a path, not used as a term.

| Term | What it means | Don't say |
|---|---|---|
| **Module** | Anything with an interface and an implementation. Deliberately scale-agnostic: a function, a class, a package, a slice spanning tiers. | unit, component, service |
| **Interface** | Everything a caller must know to use it correctly: the type signature, plus invariants, ordering constraints, error modes, required config, performance characteristics. | API, signature |
| **Depth** | Leverage at the interface: how much behaviour a caller or a test can exercise per unit of interface they have to learn. **Deep**: a lot of behaviour behind a small interface. **Shallow**: the interface is nearly as complex as the implementation. | — |
| **Seam** | Michael Feathers' term: a place you can alter behaviour without editing in that place. It is the *location* of an interface, and where to put it is its own decision, separate from what goes behind it. | boundary |
| **Adapter** | A concrete thing satisfying an interface at a seam. It names a role, not a kind of thing: an in-memory fake and a Postgres repo are both adapters. | — |
| **Leverage** | What callers get from depth: more capability per unit of interface learned. | — |
| **Locality** | What maintainers get from depth: changes, bugs and verification stay in one place, so one fix covers every caller. | — |

### In this repo
- The Drive module (`src/lib/drive.ts`) sits above the Files seam (spec #94): it holds a Files Adapter (the Interface in `src/lib/wire-shapes.ts`) and runs the read-modify-write loop. The Microsoft 365 route's Adapter (`src/lib/files-cmr.ts`) takes its connector calls as a record: the generated clients in the app, the memory drive in tests.
- The directory module (`src/lib/directory.ts`) sits above the Directory seam the same way: it holds a Directory Adapter (the Interface in `src/lib/wire-shapes.ts`) and keeps the org walk and name matching. The Microsoft 365 route's Adapter (`src/lib/directory-cmr.ts`) takes the Office 365 Users calls as a record and keeps the waves of 5, the 200-person request and the decoding of the connector's shapes; the logic suites also run an in-memory Adapter (`tests/gen/lib/directory-contract.ts`).
- Prefer deep modules tested at their interface (`tests/gen`) over checks through the browser (`tests/e2e`).
- When a report from a sub-agent uses a "Don't say" word, translate it before passing it on.

## Deepening shallow modules
How to deepen a cluster of shallow modules safely, given its dependencies. Adapted from mattpocock/skills, `codebase-design/DEEPENING.md` (MIT), with its wording translated into the design vocabulary above. A **port** is an interface defined at a seam so a dependency can be injected.

### Dependency categories
Classify the candidate's dependencies first. The category decides how the deepened module is tested across its seam.

1. **In-process.** Pure computation, in-memory state, no I/O. Always deepenable: merge the modules and test through the new interface directly. No adapter needed. *Here:* `raid-tree`, `party-stats`, `boss-session-view`, `thinking-map`.
2. **Local-substitutable.** The dependency has a local test stand-in (an in-memory filesystem, an embedded database). Deepenable if the stand-in exists. Test the deepened module with the stand-in running in the suite. The seam is internal; no port at the module's external interface.
3. **Remote but owned.** Your own modules on the far side of a network (other deployed modules you own). Define a port at the seam. The deep module owns the logic; the transport is injected as an adapter. Tests use an in-memory adapter; production uses an HTTP, gRPC or queue adapter. Recommendation shape: *"Define a port at the seam, implement a production adapter and an in-memory adapter, so the logic sits in one deep module even though it's deployed across a network."*
4. **True external.** Third-party modules you don't control. The deepened module takes the dependency as an injected port; tests provide a fake adapter. *Here:* the Microsoft 365 connectors. OneDrive and SharePoint files sit behind the Files Interface (`src/lib/wire-shapes.ts`): the CMR Files Adapter (`src/lib/files-cmr.ts`) takes the connector calls as an injected record (the generated clients in the app, the memory drive in `tests/gen`), and the Files contract (`tests/gen/lib/files-contract.ts`) runs the same cases on every Adapter. Directory lookups follow it: the Directory Interface, the CMR Directory Adapter (`src/lib/directory-cmr.ts`) over an injected record, and the Directory contract (`tests/gen/lib/directory-contract.ts`). The vote source (`src/lib/vote-source.ts`) follows the same shape: one interface over Forms, Excel and a SharePoint list, with the connector calls as a port (`VoteConnectors`) and a fake adapter in `tests/gen`.

### Seam discipline
- **One adapter means a hypothetical seam; two adapters means a real one.** Don't introduce a port unless at least two adapters are justified (usually production + test). A single-adapter seam is just indirection.
- **Internal seams vs external seams.** A deep module can have internal seams (private to its implementation, used by its own tests) as well as the external seam at its interface. Don't expose internal seams through the interface just because tests use them.

### Testing strategy: replace, don't layer
- Old tests on the shallow modules become waste once tests at the deepened module's interface exist; delete them. Likewise, delete browser checks (`tests/e2e`) that only verify logic now covered at the interface; keep journeys, wiring, layout, accessibility and privacy checks.
- Write new tests at the deepened module's interface. **The interface is the test surface.**
- Assert on observable outcomes through the interface, not internal state.
- Tests should survive internal refactors, because they describe behaviour, not implementation. If a test has to change when the implementation changes, it's testing past the interface.
