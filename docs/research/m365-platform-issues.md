# Potential issues for Mordecai from Microsoft 365 and Copilot Managed Runtime documentation

Date: 2026-12-09

## Scope

What in Microsoft's own documentation could break, block or mislead a Mordecai install, update or run. Mordecai is a React 19 and Vite app that runs as a hosted app on Copilot Managed Runtime (CMR) and calls seven Microsoft 365 connectors through generated clients: Excel Online (Business), Microsoft Copilot Studio, Microsoft Forms, Office 365 Outlook, Office 365 Users, OneDrive for Business and SharePoint. People install it with the scripts in `scripts/install/` (`Get-Mordecai.cmd` downloads a release) that drive Microsoft's `ms` command line tool, often on managed company PCs with a proxy and a company npm feed. Release 1.13.2 (branch `feed-hotfix`) moves from `@microsoft/managed-apps` 0.5.11 and `@microsoft/managed-apps-cli` 0.32.2 to `@microsoft/cmr-apps` 1.1.0 and `@microsoft/cmr-cli` 1.1.0.

Sources are primary only: Microsoft Learn, Microsoft's own GitHub repositories, and the packages' own README, type definitions and code on npm. A blog or forum post is never evidence. The pages were read on 2026-12-09 by research agents and the findings passed a separate verification pass that re-fetched the cited pages; two candidate findings were dropped there (see "Checked and fine"). This note quotes what those passes captured and did not fetch the pages again. Package code (npm tarballs) is labelled "package code" and is not a Microsoft statement. Where a point is an inference and not a quote, its section says so. A double quote inside a quoted sentence is shown as a single quote. The word for a person using Mordecai is "manager", as in `GLOSSARY.md`. Ranking is by severity (what happens to Mordecai if it occurs) and then likelihood (how probable on a managed company tenant). The local research corpus (`F:\data`) holds no Microsoft 365 material, which is a coverage gap, not a finding.

## BLUF

56 issues: 6 high, 21 medium, 28 low, 1 informational. Most urgent first:

1. The package rename is half done in the tree, and the build breaks if only part of it lands ([section](#i1)).
2. Nobody is asked for a licence or spending policy for the people who run Mordecai ([section](#i2)).
3. The Microsoft Copilot Studio connector is absent from the default allow list of 19 connectors ([section](#i3)).
4. Platform-managed Git needs Git Credential Manager, and the installers do not check it on Mac or explain it ([section](#i4)).
5. TLS inspection and Node's certificate store can break the CLI on managed networks ([section](#i5)).
6. The calendar read stops at 256 events ([section](#i6)).

Three points shape the order of work. (1) Issues 2 and 3 are IT decisions that the install guide never asks for (licence and connector policy), so an install can finish and then fail for other managers. (2) Issue 1 is work already in flight on 1.13.2, and the update path (issue 7) decides whether existing installs survive it. (3) Microsoft documents no support window for the old packages (issue 9), so waiting is not a safe option.

## Ranked table

| # | Severity | Likelihood | Issue | What Mordecai should do | Section |
|---|---|---|---|---|---|
| 1 | High | Certain | The package rename is half done in the tree, and the build breaks if only part of it lands | Finish the rename in one change: dependency, imports, `vite.config.ts` pin, regenerated `generated/`, lockfiles. | [1](#i1) |
| 2 | High | Likely | Nobody is asked for a licence or spending policy for the people who run Mordecai | Add a fourth IT ask: every manager who opens Mordecai, and the installer, needs Power Apps Premium or a Copilot Managed Runtime spending policy. | [2](#i2) |
| 3 | High | Likely | The Microsoft Copilot Studio connector is absent from the default allow list of 19 connectors | Make Gestalt's connector optional in all three installers and guard `agent.ts`; tell IT to add the connector to the policy. | [3](#i3) |
| 4 | High | Likely | Platform-managed Git needs Git Credential Manager, and the installers do not check it on Mac or explain it | Check Git Credential Manager before `ms app init` on Windows and Mac; stop blaming IT's runtime switch for it. | [4](#i4) |
| 5 | High | Likely | TLS inspection and Node's certificate store can break the CLI on managed networks | Set `NODE_USE_SYSTEM_CA=1` and `NODE_USE_ENV_PROXY=1` for the CLI and add a troubleshooting row. | [5](#i5) |
| 6 | High | Likely | The calendar read stops at 256 events | Page the calendar call with `$skip` and `$orderby`, or split past and future windows. | [6](#i6) |
| 7 | Medium | Certain | Updating an existing install leaves `generated/` and `ms.config.json` behind | Replace `generated/` wholesale in the update scripts and stop the in-place update when the package names differ. | [7](#i7) |
| 8 | Medium | Certain | `ms auth status` exits 0 when nobody is signed in, so the installers never run `ms auth login` | Parse `ms auth status --json` and read `signedIn` instead of the exit code. | [8](#i8) |
| 9 | Medium | Certain | Microsoft gives no migration guide and no support window for the old SDK | Plan for the old SDK to stop working at any time; record the date in the release notes of the version that moves. | [9](#i9) |
| 10 | Medium | Likely | The CLI app-creation setting is off by default, and the installers ask IT the wrong question | Ask IT for the exact setting ('Allow app creation with the Copilot Managed Runtime command line interface (CLI)') and split the failure message by cause. | [10](#i10) |
| 11 | Medium | Likely | A pinned SDK with an unpinned CLI, from a feed that holds versions back, drifts out of step | Pin `@microsoft/cmr-cli@1.1.0` in the three installers and `INSTALL.md` Step 1; bump it with the SDK. | [11](#i11) |
| 12 | Medium | Likely | The deprecated calendar lookup `CalendarGetTables` is still used | Move `primaryCalendarId` to `CalendarGetTables_V2` and update the e2e harness mock. | [12](#i12) |
| 13 | Medium | Likely | Each manager gets a connection consent dialog on first open, and `INSTALL.md` never says so | Add a 'first time you open it' note to Step 8; do not promise one prompt. | [13](#i13) |
| 14 | Medium | Likely | There is no way back after a bad release, and a failed platform build explains itself only through a command the installers never run | Print `ms app build-status --show-log` when deploy fails; document `ms app deploy --commit <sha>` and put the version in the commit message. | [14](#i14) |
| 15 | Medium | Likely | The whole app hangs on one person's personal environment, and nothing hands it over when that person leaves | Recommend a group-owned environment and add an 'if the person who published it leaves' section. | [15](#i15) |
| 16 | Medium | Likely | Ask Gestalt needs a per-manager Copilot Studio licence and an agent on the standard harness | Replace the Gestalt paragraph with a short checklist and add `AGENT_ENVIRONMENT_ID`. | [16](#i16) |
| 17 | Medium | Possible | Environment routing can leave a maker with nowhere to build | Tell IT that makers must match a routing rule (a security group or an Everyone rule); do not promise `--environment-id` bypasses routing. | [17](#i17) |
| 18 | Medium | Possible | Policy-blocked actions are silently dropped from `generated/` | Run a typecheck or a method-presence check after codegen and add one line to `INSTALL.md` that explains 'Skipped N of M actions'. | [18](#i18) |
| 19 | Medium | Possible | The installers stop when one connector cannot be added | Treat optional connectors as non-fatal and print the CLI's reason for the required ones. | [19](#i19) |
| 20 | Medium | Possible | `INSTALL.md` offers a legacy CLI fallback that Microsoft no longer documents, and the two CLIs collide on the `ms` command | Remove the `MORDECAI_CLI_PACKAGE` fallback from `INSTALL.md` or pin it to a tested pair with the old SDK. | [20](#i20) |
| 21 | Medium | Possible | A failed organization link is shown as a working link | Check the exit code of `ms app share link create` and fall back to sharing with named people. | [21](#i21) |
| 22 | Medium | Possible | Pushes to the platform-managed repository can be rejected for reasons Microsoft does not document | Block empty tracked files in release tags, show the remote's error text on failure, and keep the retry push. | [22](#i22) |
| 23 | Medium | Possible | The Excel row read assumes 500 rows per call | Make `startCursor` stop on an empty page and `read()` loop with `$skip`; test with more than 500 rows. | [23](#i23) |
| 24 | Medium | Possible | OneDrive, SharePoint and Conditional Access policies can block connector calls, and the app shows one generic message | Add one IT line and troubleshooting rows for download, device and Conditional Access policies; recognise AADSTS53003 in `connector-error.ts`. | [24](#i24) |
| 25 | Medium | Possible | No Microsoft page lists the hosts IT must allow for the CLI, the app and the platform repository | Give IT a host list marked by source: Microsoft-documented, inferred, and Mordecai's own download hosts. | [25](#i25) |
| 26 | Medium | Possible | Conditional Access can block the CLI sign-in, and no Learn page names the application to target | Tell IT the CLI client id and that a second sign-in occurs; ask Microsoft which resource the host uses. | [26](#i26) |
| 27 | Medium | Possible | A classic data policy can block Forms, and the admin center can show 'allowed' while a policy blocks | Tell IT to check both the advanced connector policy and the classic data policies, and to put all seven connectors in one group. | [27](#i27) |
| 28 | Low | Certain | Guests and external accounts cannot open Mordecai | Say in Step 8 that guests are unsupported today; share with member accounts only. | [28](#i28) |
| 29 | Low | Certain | Browser, client and data-residency facts are undocumented | Keep `INSTALL.md` free of mobile, Teams and named-browser claims; say only what is quoted about location. | [29](#i29) |
| 30 | Low | Likely | Uninstalling leaves a live published app and a live share link | Add an optional 'also remove the published app' note: revoke links, unshare, `ms app delete`. | [30](#i30) |
| 31 | Low | Likely | The release notice differs from what Microsoft shows people | Reword 'the next time they open it' to include Microsoft's refresh notice. | [31](#i31) |
| 32 | Low | Possible | Policy changes do not always arrive as an HTTP 442, and Microsoft's pages say 403 | Keep 442 (the monitor file is locked infrastructure); do not treat a bare 403 as policy; log one real blocked response. | [32](#i32) |
| 33 | Low | Possible | A policy change after install can disable a connection or stop the app from opening instead of returning an error | Add 'allow up to 24 hours' and a few troubleshooting rows for blocked, deleted and out-of-credits states. | [33](#i33) |
| 34 | Low | Possible | Mordecai's own call volume costs credits for every manager | Count launch assets and org-walk calls before sizing the spending policy. | [34](#i34) |
| 35 | Low | Possible | A security group on a shared environment gates recipients; the default personal environment has none | Split the environment guidance into personal and shared cases. | [35](#i35) |
| 36 | Low | Possible | A personal environment can be cleaned up for inactivity once Dataverse is added | Advise a group-owned environment, or keep Dataverse out of the personal one. | [36](#i36) |
| 37 | Low | Possible | Two lockfiles make `ms app dev` run `bun` | Ship only `package-lock.json` or set `packageManager`. | [37](#i37) |
| 38 | Low | Possible | Several facts about the platform build are undocumented | Keep every dependency installable from the public npm registry and `package.json` and the lockfile in step. | [38](#i38) |
| 39 | Low | Possible | The installers read human text from the CLI instead of structured output | Use `--json` where the CLI offers it and keep the text scrape as fallback. | [39](#i39) |
| 40 | Low | Possible | The CLI forces TLS 1.3 for Git, which can fail on some Git builds | Add a troubleshooting row with the `GIT_SSL_VERSION` workaround. | [40](#i40) |
| 41 | Low | Possible | CLI telemetry is on by default | Tell IT in one line; do not change the setting silently. | [41](#i41) |
| 42 | Low | Possible | The update line's request to GitHub fails quietly until IT changes the content security policy and the change propagates | Say in item 4 that the change can take several minutes and that Mordecai works without it. | [42](#i42) |
| 43 | Low | Possible | Government and China clouds are not covered, and the installers never pass `--cloud` | State 'commercial cloud only documented' in 'You need'; do not claim GCC is unsupported. | [43](#i43) |
| 44 | Low | Possible | Native add-ons in the CLI can be blocked by application control on managed PCs | Show the CLI's launch error and ask IT to allow `%LOCALAPPDATA%\MordecaiSetup`. | [44](#i44) |
| 45 | Low | Possible | Excel actions need write access to the workbook | Say the person connecting Excel needs edit access; reword the 403 message. | [45](#i45) |
| 46 | Low | Possible | A send that times out may still have been sent | On 504 or timeout, say 'This may have been sent. Check Sent Items.' | [46](#i46) |
| 47 | Low | Possible | 'No manager found' is not a 404 in the Users connector's documentation | Also treat a 'No manager found' message as null; check the real error shape first. | [47](#i47) |
| 48 | Low | Possible | The OneDrive workbook must be in the signing-in person's own OneDrive | State it in `INSTALL.md`; use SharePoint for shared or other-geo files. | [48](#i48) |
| 49 | Low | Possible | A future release that adds a connector or action needs a further IT step | List new connectors and actions in the release notes of any release that adds them. | [49](#i49) |
| 50 | Low | Unlikely | Secret scanning can reject the first push | Name `SecretsScan` in the push-failure message and the troubleshooting table; keep credential-shaped text out of fixtures. | [50](#i50) |
| 51 | Low | Unlikely | Node 24.11.0 and Git 2.27.0 are the documented floors; the installers check less | Check Node >= 24.11.0 and Git >= 2.27.0 in the installers and `INSTALL.md`. | [51](#i51) |
| 52 | Low | Unlikely | The Forms connector's contract is thin | Retry form details without `$select` on a non-access error. | [52](#i52) |
| 53 | Low | Unlikely | Per-connection throttling applies to bursts | Retry a 429 once or twice inside `mutateFile`. | [53](#i53) |
| 54 | Low | Unlikely | Managed Environment requirement and the unmanaged developer environment shutdown | Reword step 3: the environment must be a Managed Environment. | [54](#i54) |
| 55 | Low | Unlikely | The sandbox's attributes are not listed, so storage, downloads and clipboard are untested assumptions | Keep those paths failure-tolerant and test them in the real published player. | [55](#i55) |
| 56 | Info | Certain | Preview status: behaviour can change between Mordecai releases | Add one sentence to `INSTALL.md` that preview behaviour can change. | [56](#i56) |

## Issues

<a id="i1"></a>
### 1. The package rename is half done in the tree, and the build breaks if only part of it lands

Severity: High. Likelihood: Certain.

**What the documentation says**

> "The Copilot Managed Runtime SDK ([`@microsoft/cmr-apps`](https://www.npmjs.com/package/@microsoft/cmr-apps)) | A client library for calling connectors and interacting with the platform at runtime."
>
> Source: [learn/copilot/managed-runtime/developer/apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/), section: Developer tools

> "We've moved to Copilot Managed Runtime."
>
> Source: [github.com/microsoft/managed-apps](https://github.com/microsoft/managed-apps), section: README (Important notice)

> "The package has no root entry; import from one of the subpaths below."
>
> Source: [www.npmjs.com/package/@microsoft/cmr-apps](https://www.npmjs.com/package/@microsoft/cmr-apps), section: README (package code or registry data)

> "The package exposes subpath imports rather than a root import:"
>
> Source: [learn/copilot/managed-runtime/partner-integration/initialize-app](https://learn.microsoft.com/en-us/copilot/managed-runtime/partner-integration/initialize-app), section: Add the runtime SDK

> "import { setConfig } from '@microsoft/cmr-apps';"
>
> Source: [learn/copilot/managed-runtime/developer/apps/monitor-apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/monitor-apps), section: Set up Application Insights, step 4

**How it affects Mordecai**

`package.json` line 27 pins `@microsoft/managed-apps` 0.5.11; `src/lib/connector-policy-monitor.ts` line 8 imports `@microsoft/managed-apps/telemetry`; `vite.config.ts` lines 289-300 pin `@microsoft/managed-apps/data`; the seven files in `generated/services/` import `@microsoft/managed-apps/data`; both `package-lock.json` and `bun.lock` name the old package. The `cmr-apps` 1.1.0 package has subpath exports only (`./app`, `./auth`, `./data`, `./rayfin`, `./telemetry`); `initializeLogger`, `Metric` and `NetworkRequestMetric` exist under `./telemetry`, so for the monitor the move is a path swap. The `cmr-cli` 1.1.0 code generator hard-codes `@microsoft/cmr-apps/data`, so a build that regenerates `generated/` without the dependency change fails with an unresolved import. Microsoft's CLI prints "Migrate SDK dependencies, imports, generated sources, and Vite configuration together."; the plugin text says init does not rewrite SDK imports. One Learn sample imports from the package root, which `cmr-apps` does not export, so that sample must not be copied.

**What to do**

Do the rename as one change: swap the dependency, rewrite the eight import sites and the Vite pin to `@microsoft/cmr-apps/...`, regenerate `generated/` with `cmr-cli` 1.1.0, and regenerate both lockfiles. Add a build-time check that fails with a named message when `generated/` or `src/` and `package.json` disagree. Use subpath imports only.

<a id="i2"></a>
### 2. Nobody is asked for a licence or spending policy for the people who run Mordecai

Severity: High. Likelihood: Likely.

**What the documentation says**

> "Sharing an app gives users access to it, but it doesn't cover the cost of running it. Each person **running the app** also needs a Power Apps Premium license or must be included in a spending policy that includes Copilot Managed Runtime, plus permissions and connections for the app's underlying data."
>
> Source: [learn/copilot/managed-runtime/admin/apps/licensing-credits](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/licensing-credits), section: How running apps is billed (table, row 'Access to an app that was shared with them')

> "These use rights don't cover apps on Copilot Managed Runtime, regardless of connector type"
>
> Source: [learn/copilot/managed-runtime/admin/apps/licensing-credits](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/licensing-credits), section: How running apps is billed (table, row 'Power Apps use rights included with Microsoft 365 or Dynamics 365')

> "Users with Microsoft 365 E3 or E5 can't run apps | Power Apps use rights included with Microsoft 365 or Dynamics 365 don't cover Copilot Managed Runtime | Add them to a broad spending policy that covers all users and includes Copilot Managed Runtime (see Step 2)."
>
> Source: [learn/copilot/managed-runtime/admin/apps/licensing-credits](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/licensing-credits), section: Troubleshoot blocked users

> "Users who rely on Copilot Credits and don't meet the credit requirements to run an app initially receive a warning and can continue to use the app without charge. Access is then blocked when either of the following limits is reached, whichever occurs first:"
>
> Source: [learn/copilot/managed-runtime/developer/apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/), section: License end users > Insufficient credits

> "The user completes **20 app operations**. / The user uses the app for **five minutes**."
>
> Source: [learn/copilot/managed-runtime/developer/apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/), section: License end users > Insufficient credits

> "These requirements apply to every user who runs an app, regardless of the tool used to build it, and to developers who run apps locally with the CLI."
>
> Source: [learn/copilot/managed-runtime/admin/apps/licensing-faq](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/licensing-faq), section: Running apps > What do users need to run an app?

> "Users can select **Request more** inside the app to ask for credits. Administrators review these requests in **Cost management** in the Microsoft 365 admin center."
>
> Source: [learn/copilot/managed-runtime/admin/apps/licensing-faq](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/licensing-faq), section: Running apps > What happens when a user isn't covered or reaches their limit?

**How it affects Mordecai**

Microsoft separates building from running: sharing an app gives access but does not pay for running it, Microsoft 365 E3/E5 Power Apps use rights do not cover apps on this runtime, and the publisher who runs `ms app play` needs the same coverage as anyone else. A person without coverage gets a warning, then is blocked after 20 operations or 5 minutes, whichever comes first. The scope of that grace (per app, per session, per month) and its reset are not documented. `INSTALL.md` ("Before you start", lines 11-37) asks IT for three things (runtime on, connector policy, environment, plus an optional content-security-policy entry) and none of them is coverage, so IT is never asked for the one thing that decides whether other managers can use the app. Step 8 (lines 239-253) and the troubleshooting table (lines 351-362) are silent as well. The installers also never mention it.

**What to do**

Add a fourth required IT ask to `INSTALL.md`: everyone who will open Mordecai, the installer included, needs a Power Apps Premium licence or inclusion in a spending policy that includes Copilot Managed Runtime (Microsoft 365 admin center > Copilot > Cost management: turn on usage-based billing, then create a policy for all users that selects Copilot Managed Runtime; Microsoft suggests starting at 100 credits per person per month). Add a troubleshooting row for "You do not have enough credits to use this app" that points to the same ask and to the in-app "Request more" button, which IT approves in Cost management. Add the same ask to the installers' welcome texts, which list only runtime and connectors, and say in Step 8 that sharing gives access, not the right to run. Do not say E3/E5 is enough. Test the grace behaviour once on a second, uncovered account and record where it resets before promising anything.

<a id="i3"></a>
### 3. The Microsoft Copilot Studio connector is absent from the default allow list of 19 connectors

Severity: High. Likelihood: Likely.

**What the documentation says**

> "The default environment group includes 19 Microsoft first-party connectors that authenticate exclusively through Entra ID:"
>
> Source: [learn/copilot/managed-runtime/admin/apps/governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/governance), section: Review the default settings > Connectors and MCP servers

> "Data & Analytics | Microsoft Forms, Excel Online (Business), Dataverse, Power BI, Azure Data Explorer"
>
> Source: [learn/copilot/managed-runtime/admin/apps/governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/governance), section: Review the default settings > Connectors and MCP servers (table)

> "By default, Microsoft curates the connector policy for you. To switch from Microsoft-curated to full control, select **Edit this policy** in the **Connectors and MCP servers** flyout."
>
> Source: [learn/copilot/managed-runtime/admin/apps/governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/governance), section: Customize the default settings > Taking full control

> "If **Advanced connector policies only** is off, applicable classic data policies continue to govern connector access. If no data policy applies, connectors aren't restricted by either policy type."
>
> Source: [learn/copilot/managed-runtime/admin/apps/governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/governance), section: Known limitations

> "Default-deny posture: All connectors and actions are blocked unless explicitly allowed. New connectors added to the platform are automatically blocked."
>
> Source: [learn/power-platform/admin/advanced-connector-policies](https://learn.microsoft.com/en-us/power-platform/admin/advanced-connector-policies), section: Advanced connector policies (intro)

> "| **Data & Analytics** | Microsoft Forms, Excel Online (Business), Dataverse, Power BI, Azure Data Explorer |"
>
> Source: [learn/copilot/managed-runtime/admin/apps/governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/governance), section: Connectors and MCP servers (table)

> "Automatic updates from Microsoft stop for connectors, MCP servers, and action controls."
>
> Source: [learn/copilot/managed-runtime/admin/apps/governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/governance), section: Taking full control

**How it affects Mordecai**

Microsoft's default policy for new environment groups allows 19 first-party connectors and lists none for Copilot Studio; the other six Mordecai connectors (Excel Online (Business), Forms, Outlook, Users, OneDrive for Business, SharePoint) are on it. Learn does not say why Copilot Studio is missing. Two further caveats: Learn calls "Microsoft Copilot Studio" a virtual connector under classic data policies, and the pages do not settle whether it is the same thing as `shared_microsoftcopilotstudio`, the connector the installers add. On a tenant that kept the curated default, the add step for the seventh connector is blocked, and the installers treat any failure of `ms app add data-source` as fatal (see issue on installer aborts), so the install stops at connector 7 although Gestalt is optional (`INSTALL.md` lines 259-264). `src/lib/agent.ts` imports the generated Copilot Studio client statically, so a build with the connector dropped from `generated/` also fails.

**What to do**

In `install-windows.ps1`, `install-windows.mjs` and `install-mac.sh`, add the Copilot Studio connector last and treat its failure as "Gestalt not available", not as a stop. Guard `agent.ts` so the app builds and runs without the generated client (or ship a stub client). Tell IT in `INSTALL.md` to add the connector in the Microsoft 365 admin center (editing the default policy stops Microsoft's automatic updates to it) and to check the classic data policies too. Optionally preflight with `ms connector list --only-allowed` before the add step.

<a id="i4"></a>
### 4. Platform-managed Git needs Git Credential Manager, and the installers do not check it on Mac or explain it

Severity: High. Likelihood: Likely.

**What the documentation says**

> "If you install Git on Windows, you might already have GCM installed and can skip this step. Run `git credential-manager --version` to verify."
>
> Source: [learn/copilot/managed-runtime/developer/apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/), section: Prerequisites > Install the following developer tools

> "Git, with a credential manager configured."
>
> Source: [learn/copilot/managed-runtime/developer/apps/quickstart-managed-apps-cli](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/quickstart-managed-apps-cli), section: Prerequisites

> "Git Credential Manager separately authenticates clone, fetch, and push operations."
>
> Source: [learn/copilot/managed-runtime/developer/apps/github-integration](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/github-integration), section: Set up GitHub integration as a developer > Install the CLI and sign in

> "Git Credential Manager is required for the native app flow but was not found. Install Git Credential Manager, then run `git-credential-manager configure` and retry."
>
> Source: [registry.npmjs.org/@microsoft/cmr-cli/-/cmr-cli-1.1.0.tgz](https://registry.npmjs.org/@microsoft/cmr-cli/-/cmr-cli-1.1.0.tgz), section: dist/chunk-DC4RZFT7.js function B(), imported by dist/Init-LN3U6JDF.js as `n==="native"&&(q(),Y())` (package code or registry data)

> "Git Credential Manager is installed but is not permitted to run. Check its executable permissions and your endpoint security policy, then retry."
>
> Source: [registry.npmjs.org/@microsoft/cmr-cli/-/cmr-cli-1.1.0.tgz](https://registry.npmjs.org/@microsoft/cmr-cli/-/cmr-cli-1.1.0.tgz), section: dist/chunk-DC4RZFT7.js (same function, EACCES branch) (package code or registry data)

> "brew install --cask git-credential-manager"
>
> Source: [raw.githubusercontent.com/git-ecosystem/git-credential-manager/main/docs/install.md](https://raw.githubusercontent.com/git-ecosystem/git-credential-manager/main/docs/install.md), section: macOS > Install

**How it affects Mordecai**

Microsoft lists Git with a credential manager configured as a prerequisite, and the `cmr-cli` 1.1.0 package (package code, not a Learn quote) throws before registering the app when `git-credential-manager` is missing, blocked (EACCES) or not configured, for `ms app init --repo native`. `install-mac.sh` never checks it, and `INSTALL.md` mentions it only for Windows. When init fails, the installers print "ask IT whether Copilot Managed Runtime is turned on" (`install-windows.mjs` lines 136-175, `install-windows.ps1` lines 166-243), which sends the person to the wrong team. The Mac gap is an inference from the package code, not a Microsoft statement. A second browser sign-in from Git Credential Manager can also appear during the first push.

**What to do**

Add a preflight in all three installers: run `git credential-manager --version` (and `git config --get credential.helper`) and stop with a plain message naming the missing piece. Mention Mac in `INSTALL.md` "You need". Split the init failure message by cause (credential manager, blocked CLI creation, routing, cloud) instead of one line about IT. Tell people to expect a second sign-in during the first push.

<a id="i5"></a>
### 5. TLS inspection and Node's certificate store can break the CLI on managed networks

Severity: High. Likelihood: Likely.

**What the documentation says**

> "The `NODE_EXTRA_CA_CERTS` environment variable is only read when the Node.js process is first launched."
>
> Source: [nodejs.org/docs/latest-v24.x/api/cli.html](https://nodejs.org/docs/latest-v24.x/api/cli.html), section: NODE_EXTRA_CA_CERTS=file

> "Node.js uses the trusted CA certificates present in the system store along with the `--use-bundled-ca` option and the `NODE_EXTRA_CA_CERTS` environment variable."
>
> Source: [nodejs.org/docs/latest-v24.x/api/cli.html](https://nodejs.org/docs/latest-v24.x/api/cli.html), section: --use-system-ca (added v23.8.0)

> "Added in: v24.6.0"
>
> Source: [nodejs.org/docs/latest-v24.x/api/cli.html](https://nodejs.org/docs/latest-v24.x/api/cli.html), section: NODE_USE_SYSTEM_CA=1

> "TLS termination or deep packet inspection of any Microsoft 365 domains with customer proxies or other types of network devices or services."
>
> Source: [learn/microsoft-365/enterprise/microsoft-365-network-connectivity-principles](https://learn.microsoft.com/en-us/microsoft-365/enterprise/microsoft-365-network-connectivity-principles), section: Additional network considerations

> "Bypass Microsoft 365 domains from TLS decryption, traffic interception, deep packet inspection, and network packet and content filtering."
>
> Source: [learn/microsoft-365/enterprise/microsoft-365-network-connectivity-principles](https://learn.microsoft.com/en-us/microsoft-365/enterprise/microsoft-365-network-connectivity-principles), section: Optimizing connectivity to Microsoft 365 services

> "A path to a file containing one or multiple Certificate Authority signing certificates."
>
> Source: [docs.npmjs.com/cli/v11/using-npm/config](https://docs.npmjs.com/cli/v11/using-npm/config), section: cafile

**How it affects Mordecai**

Microsoft states it does not support TLS decryption of Microsoft 365 connections and recommends bypassing the Microsoft 365 domains, including `*.cloud.microsoft`. Node reads trusted certificates only from its own bundle plus `NODE_EXTRA_CA_CERTS` unless `NODE_USE_SYSTEM_CA=1` is set (Node 24.6 and later), and ignores `HTTP_PROXY`/`HTTPS_PROXY` unless `NODE_USE_ENV_PROXY=1` is set (Node documentation). The `cmr-cli` 1.1.0 package contains no proxy or CA handling (package code). On a company PC with an inspecting proxy, `ms auth login`, `ms app init` and the deploy calls can fail with certificate errors that the installers report as a generic failure. The proxy-and-CA effect on the CLI is inferred from those two facts; Microsoft does not document the CLI behind a proxy.

**What to do**

Set `NODE_USE_SYSTEM_CA=1` and `NODE_USE_ENV_PROXY=1` in the environment of every `ms` child process in the three installers. Add a troubleshooting row: certificate or "unable to verify" errors mean a proxy is inspecting traffic; ask IT to bypass `*.cloud.microsoft` or to give Node the company root certificate. Keep the claim as "inferred" in any text for IT.

<a id="i6"></a>
### 6. The calendar read stops at 256 events

Severity: High. Likelihood: Likely.

**What the documentation says**

> "The maximum number of events which can be returned is 256. To retrieve more than 256 events utilize the Skip Count and Top Count parameters to retrieve lists of events in incremental fashion."
>
> Source: [learn/connectors/office365](https://learn.microsoft.com/en-us/connectors/office365/), section: Known issues and limitations with actions (row: Maximum number of events returned limitation)

**How it affects Mordecai**

`fetchCalendarWindow` reads 60 past days plus 14 ahead (74 days) in one `GetEventsCalendarViewV3` call with `$top=500`, no `$orderby` and no `$skip` loop (`src/lib/duels.ts` lines 42-46, `src/lib/use-duels.ts`). A manager with more than 256 events in that window (about 3.5 a day) silently gets a truncated list, so Duels and meeting history are incomplete with no message. Whether the host honours a `$top` above 256 is not documented.

**What to do**

Request pages with an explicit `$top` of 256 or less, pass `$orderby=start/dateTime`, raise `$skip` until a page returns fewer than `$top`, and merge. Alternatively run separate past and future calls that each stay under the cap. Add a test with a fake of more than 256 events.

<a id="i7"></a>
### 7. Updating an existing install leaves `generated/` and `ms.config.json` behind

Severity: Medium. Likelihood: Certain.

**What the documentation says**

> "Don't edit the contents of `generated/` by hand. The CLI owns these files."
>
> Source: [learn/copilot/managed-runtime/developer/apps/connect-to-data](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/connect-to-data), section: How connectors work in apps (Note)

> "Re-fetch the schema and regenerate TypeScript for bound data sources."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: ms app refresh data-source

> "Run this command after the underlying schema changes (for example, a new column in a SharePoint list) to keep the generated TypeScript in sync."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: ms app refresh data-source

> "Don't edit `ms.config.json` directly. The CLI and SDK own this file, and manual edits can put your app's local state out of sync with the platform."
>
> Source: [learn/copilot/managed-runtime/architecture](https://learn.microsoft.com/en-us/copilot/managed-runtime/architecture), section: App development (Important callout)

> "When the underlying schema changes (for example, a new column in a SharePoint list), regenerate the TypeScript so your models match:"
>
> Source: [learn/copilot/managed-runtime/developer/apps/connect-to-data](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/connect-to-data), section: Keep generated code in sync

> "Strongly typed models and services generated by [`ms app add data-source`]. Your code imports from this folder to call data sources."
>
> Source: [learn/copilot/managed-runtime/architecture](https://learn.microsoft.com/en-us/copilot/managed-runtime/architecture), section: Project files

**How it affects Mordecai**

The update scripts (`get-mordecai.ps1` line 68, `get-mordecai.sh` line 55, `Get-Mordecai.cmd` line 68) exclude `generated/` and `ms.config.json` so the connectors stay bound. After the rename, an existing install keeps `generated/` files that import `@microsoft/managed-apps/data` while `package.json` moves to `cmr-apps`, and the build fails with "Cannot find module". In the `feed-hotfix` worktree the installer's `sdkFits()` check (`scripts/install/setup-check.mjs`) stops before the build and tells the person to reinstall, which makes a new app with a new URL. Microsoft does not say whether an in-place move to `cmr-apps` keeps the same URL; that is inferred, not tested. An npm alias (`"@microsoft/managed-apps": "npm:@microsoft/cmr-apps@1.1.0"`) would avoid touching imports, but mixed aliasing is undocumented. `ms app init` adds the CLI to `devDependencies` at its own exact version, which can show up as lockfile drift. `ms app refresh data-source --offline` needs local `.ms/schemas`, which Mordecai does not track.

**What to do**

Ship the regenerated `generated/` in the 1.13.2 release and have the update scripts replace the folder wholesale (keep `ms.config.json`). Test an in-place update on a throwaway existing install and record whether the play URL survives before telling anyone. Prefer the real rename over the alias. Allow a `@microsoft/cmr-cli` devDependency in any drift check.

<a id="i8"></a>
### 8. `ms auth status` exits 0 when nobody is signed in, so the installers never run `ms auth login`

Severity: Medium. Likelihood: Certain.

**What the documentation says**

Microsoft documents no exit codes for `ms auth status`; the reference below describes what the command lists. The exit-code behaviour is an observation from running both CLIs (cmr-cli 1.1.0 and managed-apps-cli 0.32.2), not a Microsoft statement.

> "List cached accounts. When more than one account is cached, the active account (the one used by other commands) is marked with `*`."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: ms auth status

> "The account to make active. In interactive mode with multiple cached accounts, the CLI prompts for selection if this flag is omitted. Required in non-interactive mode and when using `--json`."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: ms auth switch `account` parameter

> "Attempts to sign you in as the selected account, useful for multi-account scenarios. To pick among already-cached accounts, use `ms auth switch` instead."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: ms auth login `account` parameter

**How it affects Mordecai**

Both `cmr-cli` 1.1.0 and `managed-apps-cli` 0.32.2 return exit code 0 from `ms auth status` when signed out (verified by running both). The signed-in test in `install-windows.ps1` line 203, `install-windows.mjs` line 132 and `install-mac.sh` line 123 therefore always passes, `ms auth login` is skipped, and the next step fails on a person who is not signed in.

**What to do**

Run `ms auth status --json`, read `signedIn`, and call `ms auth login` when it is false. Keep the exit-code path only as a fallback.

<a id="i9"></a>
### 9. Microsoft gives no migration guide and no support window for the old SDK

Severity: Medium. Likelihood: Certain.

**What the documentation says**

> "Develop apps with the Copilot Managed Runtime SDK: Get started (Overview, Integrate with GitHub, Quickstart: Create an app with the CLI, Quickstart: Build an app with GitHub Copilot or Claude Code); Connect to data; Develop; Deploy & Monitor; Manage; Reference (CLI reference). No entry named what's new, release notes, migration or upgrade."
>
> Source: [learn/copilot/managed-runtime/toc.json](https://learn.microsoft.com/en-us/copilot/managed-runtime/toc.json), section: TOC

> "Replaced '${a}' with '${t.name}' because both provide 'ms'. Migrate SDK dependencies, imports, generated sources, and Vite configuration together."
>
> Source: [registry.npmjs.org/@microsoft/cmr-cli/-/cmr-cli-1.1.0.tgz](https://registry.npmjs.org/@microsoft/cmr-cli/-/cmr-cli-1.1.0.tgz), section: dist/chunk-WX7D2TCA.js (printed by ms app init / create) (package code or registry data)

> "Init does not rewrite SDK imports, configure Vite, add connectors or migrate connection references."
>
> Source: [github.com/microsoft/Copilot-Managed-Runtime/blob/main/plugins/copilot-managed-runtime/skills/init-app/SKILL.md](https://github.com/microsoft/Copilot-Managed-Runtime/blob/main/plugins/copilot-managed-runtime/skills/init-app/SKILL.md), section: Step 8: Verify Integration

> "Re-fetch the schema and regenerate TypeScript for bound data sources."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: ms app refresh data-source

> "Retired — active development has moved to microsoft/Copilot-Managed-Runtime"
>
> Source: [github.com/microsoft/managed-apps](https://github.com/microsoft/managed-apps), section: README / About

**How it affects Mordecai**

No Microsoft page describes how to move from `@microsoft/managed-apps` to `@microsoft/cmr-apps`, how long the old packages are supported, or whether the host keeps serving apps built on the old SDK. The rename is evidenced only by the npm package names, the archived GitHub repository and the Learn pages. Installs already running on 0.5.11 therefore carry an unknown end date.

**What to do**

Treat the rename as urgent for existing installs, publish 1.13.2 with the move and a clear "update now" line in `src/lib/versions.ts`, and ask Microsoft on the `microsoft/Copilot-Managed-Runtime` tracker for a support statement. Do not state a sunset date.

<a id="i10"></a>
### 10. The CLI app-creation setting is off by default, and the installers ask IT the wrong question

Severity: Medium. Likelihood: Likely.

**What the documentation says**

> "All eligible tenants in commercial cloud automatically get Copilot Managed Runtime. Tenant administrators don't need to take any action to turn on the feature, and there's no separate installation step."
>
> Source: [learn/copilot/managed-runtime/developer/apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/), section: Copilot Managed Runtime availability

> "Copilot Managed Runtime CLI and SDK | Professional developers who work in Visual Studio Code, GitHub Copilot, or other tools of their choice | Off by default."
>
> Source: [learn/copilot/managed-runtime/admin/apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/), section: App building options

> "The **Allow app creation with the Copilot Managed Runtime command line interface (CLI)** setting controls whether users in an environment can create apps using the CLI."
>
> Source: [learn/copilot/managed-runtime/admin/apps/governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/governance), section: Control whether apps can be created using the CLI

> "Go to **Copilot** > **Settings** > **Managed apps**."
>
> Source: [learn/copilot/managed-runtime/admin/apps/governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/governance), section: Control whether apps can be created using the CLI

> "Creation through Copilot Cowork, Copilot Studio, and Copilot Code is on. Creation through the CLI and SDK is off."
>
> Source: [learn/copilot/managed-runtime/guidance/admin-playbook/review-defaults](https://learn.microsoft.com/en-us/copilot/managed-runtime/guidance/admin-playbook/review-defaults), section: Safe by default: who can create apps

> "Environment admins can create apps with the CLI even when this setting is off."
>
> Source: [learn/copilot/managed-runtime/guidance/admin-playbook/review-defaults](https://learn.microsoft.com/en-us/copilot/managed-runtime/guidance/admin-playbook/review-defaults), section: Safe by default: who can create apps

> "Select **Environment groups** or **Environments**, select the applicable group or environment, and then enable the setting."
>
> Source: [learn/copilot/managed-runtime/admin/apps/governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/governance), section: Control whether apps can be created using the CLI

**How it affects Mordecai**

Eligible commercial tenants get the runtime without any action, so `INSTALL.md` item 1 and every installer failure message ("ask IT whether Copilot Managed Runtime is turned on") ask for something that needs no enabling. The setting that does matter, "Allow app creation with the Copilot Managed Runtime command line interface (CLI)" (Copilot > Settings > Managed apps, or an environment-group rule), is off by default. Environment admins are exempt, and the maker is the only admin of a personal environment, so the default path (no `--environment-id`) is likely unaffected; an IT-supplied `--environment-id` or a maker outside the environment is affected. The exact CLI error text when creation is off is not documented. The same generic message also fires for credential-manager and routing failures (see those issues).

**What to do**

In `INSTALL.md` item 1 and the failure messages of the three installers, name the setting and where it lives, and say it matters only for a shared environment IT supplies. Separate the init failure causes in the message. Do not say "turn on Copilot Managed Runtime".

**Done (#274, spec #281):** the installers' stops and `INSTALL.md` item 1 now name this setting and where it lives, say it matters for an environment ID IT supplies, and keep "ask IT whether Copilot Managed Runtime is available" only for a refusal setup can't place. One troubleshooting row per stop, checked by the gate.

<a id="i11"></a>
### 11. A pinned SDK with an unpinned CLI, from a feed that holds versions back, drifts out of step

Severity: Medium. Likelihood: Likely.

**What the documentation says**

> "there is typically a 3-6 hour delay between when a package is pushed to the public registry and when it becomes available for download."
>
> Source: [learn/azure/devops/artifacts/concepts/upstream-sources](https://learn.microsoft.com/en-us/azure/devops/artifacts/concepts/upstream-sources?view=azure-devops), section: Upstream sources health status (Note)

> "If you want to use other views such as a view for newly released package versions, you can promote your packages to the `@Release` view"
>
> Source: [learn/azure/devops/artifacts/concepts/upstream-sources](https://learn.microsoft.com/en-us/azure/devops/artifacts/concepts/upstream-sources?view=azure-devops), section: Best practices for feed owners and package publishers > Use the default view

> "If set, npm will build the npm tree such that only versions that were available more than the given number of days ago"
>
> Source: [docs.npmjs.com/cli/v11/using-npm/config](https://docs.npmjs.com/cli/v11/using-npm/config), section: min-release-age

> "If there are no versions available for the current set of dependencies, the command will error."
>
> Source: [docs.npmjs.com/cli/v11/using-npm/config](https://docs.npmjs.com/cli/v11/using-npm/config), section: min-release-age

> "Defines behavior for replacing the registry host in a lockfile with the configured registry."
>
> Source: [docs.npmjs.com/cli/v11/using-npm/config](https://docs.npmjs.com/cli/v11/using-npm/config), section: replace-registry-host

**How it affects Mordecai**

`@microsoft/cmr-cli` went 0.34.0 (2026-11-11), 1.0.0 and 1.0.1 (11-17), 1.1.0 (11-24). Known issue 40 on the Microsoft tracker: `cmr-cli` 1.0.0 wrote `ms.config.json` with version "1.0", which the build service rejected (expected "0.0"); 1.0.1 fixed it and existing configs are not modified. A company feed that holds versions back for 7 days can serve 1.0.0 while the app's SDK is pinned at 1.1.0. On `main` the installers run `npm install --prefix <tools> @microsoft/cmr-cli` unpinned (`install-windows.mjs` line 123), so the CLI and the SDK can disagree. The `feed-hotfix` branch adds a pairing check (`CODEGEN_PARTNER` in `setup-check.mjs`).

**What to do**

Pin `@microsoft/cmr-cli@1.1.0` exactly in the three installers and in `INSTALL.md` Step 1, make the skip-if-exists check compare `ms --version`, and bump the CLI and SDK in the same release. After `ms app init`, check that `ms.config.json` holds version "0.0". Microsoft's schema fixes that value, so never edit the file by script.

<a id="i12"></a>
### 12. The deprecated calendar lookup `CalendarGetTables` is still used

Severity: Medium. Likelihood: Likely.

**What the documentation says**

> "This action has been deprecated. Please use Get calendars (V2) instead."
>
> Source: [learn/connectors/office365](https://learn.microsoft.com/en-us/connectors/office365/), section: Get calendars DEPRECATED

> "Due to underlying APIs decommission process, it's highly recommended to update existing solutions to avoid usage of operations marked as [DEPRECATED]."
>
> Source: [learn/connectors/office365](https://learn.microsoft.com/en-us/connectors/office365/), section: Deprecated operations decommission

> "By adding these tags across all certified connectors, administrators can quickly decide to block specific triggers from use or turn off actions that are deprecated and no longer supported by the connector publisher."
>
> Source: [learn/power-platform/admin/advanced-connector-policies](https://learn.microsoft.com/en-us/power-platform/admin/advanced-connector-policies), section: More visibility and control

**How it affects Mordecai**

Microsoft marks "Get calendars (CalendarGetTables)" deprecated and points to Get calendars (V2); admins can switch off deprecated actions through advanced connector policies. `primaryCalendarId` (`src/lib/calendar.ts` lines 9-20) calls it and reads `Name` and `DisplayName`. The generated V2 method returns an untyped `Record<string, unknown>` with documented id, name and owner fields. The e2e harness mock (`tests/e2e/harness.mjs` line 460) also serves the old call.

**What to do**

Switch to `CalendarGetTables_V2`, add a local result type with defensive id and name mapping (keep the "Calendar" name match and the first-item fallback), regenerate `generated/`, and update the mock. Add the V2 action to any IT allow-list guidance.

<a id="i13"></a>
### 13. Each manager gets a connection consent dialog on first open, and `INSTALL.md` never says so

Severity: Medium. Likelihood: Likely.

**What the documentation says**

> "The first time a user opens an app that uses connectors, they see a **connection consent dialog**."
>
> Source: [learn/copilot/managed-runtime/developer/apps/connect-to-data](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/connect-to-data), section: End-user connection consent

> "If automatic sign-in fails, the consent dialog prompts the user to fix the connection by signing in manually."
>
> Source: [learn/copilot/managed-runtime/developer/apps/connect-to-data](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/connect-to-data), section: End-user connection consent

> "Unless an app uses a shared connection, the people who use it also need their own permissions and connections for its data sources."
>
> Source: [learn/microsoft-365/admin/manage/apps/personal-environments-lifecycle-copilot-managed-runtime](https://learn.microsoft.com/en-us/microsoft-365/admin/manage/apps/personal-environments-lifecycle-copilot-managed-runtime?view=o365-worldwide), section: Step 4: Protect the data, connections, and source code

> "Conditional Access policies can prevent the connector from running as expected. Example of an error: 'AADSTS53003: Access has been blocked by Conditional Access policies. The access policy does not allow token issuance.'."
>
> Source: [learn/connectors/office365users](https://learn.microsoft.com/en-us/connectors/office365users/), section: Known Issues and Limitations, item 8

> "This is not shareable connection. If the power app is shared with another user, another user will be prompted to create new connection explicitly."
>
> Source: [learn/connectors/office365users](https://learn.microsoft.com/en-us/connectors/office365users/), section: Creating a connection > Default

> "The platform can only attempt automatic sign-in when the data source preauthorizes single sign-on for the connection."
>
> Source: [learn/copilot/managed-runtime/developer/apps/connect-to-data](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/connect-to-data), section: End-user connection consent

**How it affects Mordecai**

By default each person uses their own connection. Microsoft documents a consent dialog on first open that tries single sign-on and falls back to a manual sign-in, and lists which connections are "Not shareable" (the Office 365 Users, Office 365 and Copilot Studio connectors are named; for OneDrive, Excel and Forms the pages checked do not confirm). Mordecai binds no shared connection (`ms.config.json` has no `sharedConnectionId`), which is right for a per-manager app. `INSTALL.md` Step 8 (lines 239-253) and lines 266-272 say nothing about the dialog, so a manager can read it as a broken app. Microsoft does not say whether a later release that adds or changes a connector prompts again.

**What to do**

Add to Step 8: the first time you open Mordecai, Microsoft shows a window asking you to allow its connections; accept it and sign in if asked. Add rows for a Conditional Access block and for a broken connection. Do not promise a single prompt and do not recommend shared connections. Before releasing 1.13.2, open the app as a second, non-owner account and record the dialog.

<a id="i14"></a>
### 14. There is no way back after a bad release, and a failed platform build explains itself only through a command the installers never run

Severity: Medium. Likelihood: Likely.

**What the documentation says**

> "Use [`ms app deploy --commit <commitSHA>`](ms-cli-command-reference#ms-app-deploy) to deploy a specific commit. Use this command to revert to a previous version of the app if there are problems with a new deployment."
>
> Source: [learn/copilot/managed-runtime/developer/apps/dev-inner-loop](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/dev-inner-loop), section: Deploy to production

> "If that build fails or is canceled, deployment stops; it doesn't fall back to an older successful build. The old deployed version remains unchanged."
>
> Source: [learn/copilot/managed-runtime/developer/apps/dev-inner-loop](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/dev-inner-loop), section: Deploy to production

> "Then use `ms app deploy --commit <commitID>` to revert to that version."
>
> Source: [learn/copilot/managed-runtime/developer/apps/dev-inner-loop](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/dev-inner-loop), section: Revert to a previous version

> "Until the deployment completes, the existing deployment remains intact and usable. After the deployment completes, end users see a notification that there's a new version available with a link to refresh the app."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: ms app deploy

> "To find out why it failed, run `ms app build-status`. The output reports the failed build and the reason it failed, so you can fix the code and push again."
>
> Source: [learn/copilot/managed-runtime/developer/apps/dev-inner-loop](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/dev-inner-loop), section: Platform build and preview

> "`--show-log` | | No | Fetch and print the build log when available."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: ms app build-status parameters

**How it affects Mordecai**

Microsoft documents rollback as redeploying an earlier pushed commit with `ms app deploy --commit <sha>`, says a failed or cancelled build leaves the existing deployment unchanged and never falls back to an older build, and says `ms app build-status --show-log` explains a failed build. When a new deployment completes, people see a "new version available" notice with a refresh link. `INSTALL.md` lines 278-321 offer no rollback, the installers commit every update with a generic message (`install-windows.ps1` lines 270-283, `install-mac.sh` lines 183-188), and when deploy fails all three stop at "Publishing didn't finish." without calling `build-status`.

**What to do**

On a non-zero `ms app deploy`, run `ms app build-status --show-log` from the app folder and print a bounded excerpt and write it to the install log. Add a "Going back to the previous version" section to `INSTALL.md` and put the Mordecai version in the installer's commit message (for example "Mordecai 1.13.2").

<a id="i15"></a>
### 15. The whole app hangs on one person's personal environment, and nothing hands it over when that person leaves

Severity: Medium. Likelihood: Likely.

**What the documentation says**

> "If the departed user didn't give anyone edit access, nobody else can change the app's source code."
>
> Source: [learn/microsoft-365/admin/manage/apps/personal-environments-lifecycle-copilot-managed-runtime](https://learn.microsoft.com/en-us/microsoft-365/admin/manage/apps/personal-environments-lifecycle-copilot-managed-runtime?view=o365-worldwide), section: What happens when the owner leaves

> "Nothing happens automatically. The environment and its apps aren't deleted or reassigned."
>
> Source: [learn/microsoft-365/admin/manage/apps/personal-environments-lifecycle-copilot-managed-runtime](https://learn.microsoft.com/en-us/microsoft-365/admin/manage/apps/personal-environments-lifecycle-copilot-managed-runtime?view=o365-worldwide), section: Lifecycle at a glance

> "Makers can also give a teammate edit access by running `ms app share <teammate's email address> --access edit` in the app's directory."
>
> Source: [learn/microsoft-365/admin/manage/apps/personal-environments-lifecycle-copilot-managed-runtime](https://learn.microsoft.com/en-us/microsoft-365/admin/manage/apps/personal-environments-lifecycle-copilot-managed-runtime?view=o365-worldwide), section: Prepare for owner departures

> "These commands require a platform-managed Git repository and Power Platform Administrator or Global Administrator permissions."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: Administration

> "changing app ownership doesn't transfer ownership of the app's connections or change their credentials."
>
> Source: [learn/copilot/managed-runtime/admin/apps/reassign-app-owners](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/reassign-app-owners), section: What changes when you update app owners

> "Updating app owners through the CLI doesn't currently update the **Owner** field on the **All apps** page."
>
> Source: [learn/copilot/managed-runtime/admin/apps/reassign-app-owners](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/reassign-app-owners), section: Known issues

**How it affects Mordecai**

Apps built with the CLI go to the maker's personal environment by default, where the maker is the only admin. Microsoft says that when the owner's account is deleted nothing happens automatically, the app keeps running, and nobody else can change it unless given edit access; an admin with the Power Platform or Global Administrator role can add an owner with `ms admin add owner`. Microsoft recommends a shared environment owned by a group for apps others rely on, chosen only with `--environment-id`. `INSTALL.md` item 3 and both installers tell the person to leave the environment blank, and line 280 says only the publisher updates Mordecai. A person who runs the installer from a ZIP gets no `ms.config.json` (it is gitignored) and registers a second app.

**What to do**

In `INSTALL.md` item 3, recommend IT designate a shared environment (with the CLI-creation setting on) when more than a few managers will use the app. Add "If the person who published Mordecai leaves": before leaving, run `ms app share <colleague> --access edit`; IT runs `ms admin add owner <email> --app <app-id>` (the app id comes from `ms app info` or the admin center).

<a id="i16"></a>
### 16. Ask Gestalt needs a per-manager Copilot Studio licence and an agent on the standard harness

Severity: Medium. Likelihood: Likely.

**What the documentation says**

> "Microsoft Copilot harness | Use the agent node in a Copilot Studio workflow. You can't call this type of agent from a Power Automate cloud flow by using the Microsoft Copilot Studio connector."
>
> Source: [learn/power-automate/call-copilot-studio-agent](https://learn.microsoft.com/en-us/power-automate/call-copilot-studio-agent), section: Call Microsoft Copilot Studio agents from Power Automate (harness table)

> "If prompted, sign in with Microsoft Entra ID to create a connection."
>
> Source: [learn/power-automate/call-copilot-studio-agent](https://learn.microsoft.com/en-us/power-automate/call-copilot-studio-agent), section: Call a standard harness agent from a cloud flow

> "In **Agent**, select the published standard harness agent that you want to call."
>
> Source: [learn/power-automate/call-copilot-studio-agent](https://learn.microsoft.com/en-us/power-automate/call-copilot-studio-agent), section: Call a standard harness agent from a cloud flow

> "This is not shareable connection. If the power app is shared with another user, another user will be prompted to create new connection explicitly."
>
> Source: [learn/connectors/microsoftcopilotstudio](https://learn.microsoft.com/en-us/connectors/microsoftcopilotstudio/), section: Creating a connection > Oauth

> "**Authenticate with Microsoft**: The agent uses Microsoft Entra ID authentication in Teams, SharePoint, Power Apps, and Microsoft Copilot. Users are already signed in, so you don't configure **Require users to sign in** separately. You can use agent sharing to control who in your organization can chat with the agent."
>
> Source: [learn/microsoft-copilot-studio/configuration-end-user-authentication](https://learn.microsoft.com/en-us/microsoft-copilot-studio/configuration-end-user-authentication), section: Control who can chat with the agent in the organization

**How it affects Mordecai**

Microsoft documents that the connector can call only standard-harness agents, that the connection is per person, and that chat access to a shared agent needs a Copilot Studio per-user licence plus the ChatBotReaders privilege. Agent use is metered in Copilot Credits against the environment where the agent is published, and at 125 percent of prepaid capacity the environment's agents are blocked. The name "GitHub Copilot harness" in Mordecai's own text may no longer match Microsoft's newer "Microsoft Copilot harness" wording. `INSTALL.md` lines 259-264 tell a builder to change `AGENT_SCHEMA` and `AGENT_COPILOT_URL` but not `AGENT_ENVIRONMENT_ID` (`src/lib/agent.ts` lines 16 and 70).

**What to do**

Replace the paragraph with a checklist: standard harness, published, in the environment the app uses (or set `AGENT_ENVIRONMENT_ID`), a Copilot Studio per-user licence for each manager, and capacity in the agent's environment. Update the harness name to match Microsoft's current text.

<a id="i17"></a>
### 17. Environment routing can leave a maker with nowhere to build

Severity: Medium. Likelihood: Possible.

**What the documentation says**

> "An unmatched maker can't get a personal environment or create an app with Copilot Managed Runtime."
>
> Source: [learn/copilot/managed-runtime/admin/apps/faq-about-apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/faq-about-apps), section: What happens if no routing rule matches a maker?

> "To resolve the issue, add the maker to a security group targeted by an existing routing rule, update a rule to include one of the maker's groups, or add an **Everyone** catch-all rule."
>
> Source: [learn/copilot/managed-runtime/admin/apps/faq-about-apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/faq-about-apps), section: What happens if no routing rule matches a maker?

> "If the tenant already has routing rules, no changes are made to them. In this case, only makers who are part of the security groups used in routing rules can build apps hosted on Copilot Managed Runtime. All other makers are blocked until admins of these tenants create a new **Everyone** routing rule or add makers to security groups used in routing rules."
>
> Source: [learn/power-platform/admin/default-environment-routing-copilot-managed-runtime](https://learn.microsoft.com/en-us/power-platform/admin/default-environment-routing-copilot-managed-runtime), section: Environment routing rules

> "`--environment-id <id>` | -e | No | Target environment. Defaults to the user's developer environment."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: ms app init parameters

**How it affects Mordecai**

The default personal environment comes from routing rules. If no rule matches a maker, Microsoft says an unmatched maker can't get a personal environment or create an app; the fixes are a security group, an updated rule or an Everyone rule. Tenants with no earlier rules get an automatic Everyone rule, so this bites only tenants that already had rules. `INSTALL.md` step 3 says to leave the environment blank "to use your own developer environment", and `install-windows.mjs` line 175 tells the person to ask whether the runtime is on.

**What to do**

Add the routing case to `INSTALL.md` "Before you start" and to the init failure message: IT adds the person to a security group named in a routing rule, or adds an Everyone rule. Do not claim an explicit `--environment-id` avoids routing; Microsoft does not say so.

**Done (#274, spec #281):** `INSTALL.md` items 1 and 3 and the no-developer-environment stop name routing and the environment ID way past; the stop offers the ID and the routing group together and never promises that an ID gets an unmatched Manager past routing. A hand run on a tenant with routing rules still has to record what Microsoft prints.

<a id="i18"></a>
### 18. Policy-blocked actions are silently dropped from `generated/`

Severity: Medium. Likelihood: Possible.

**What the documentation says**

> "| **Open-ended HTTP requests** | SharePoint, Microsoft Teams, Office 365 Outlook, Office 365 Users, Office 365 Groups, Office 365 Groups Mail, Azure DevOps | 'Send an HTTP request' actions that let makers construct arbitrary REST API calls |"
>
> Source: [learn/copilot/managed-runtime/admin/apps/governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/governance), section: Blocked connector actions

> "| **Arbitrary code execution** | Excel Online (Business) | 'Run script' (Office Scripts) |"
>
> Source: [learn/copilot/managed-runtime/admin/apps/governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/governance), section: Blocked connector actions

> "The connector remains available. Only the specific actions listed earlier are disabled."
>
> Source: [learn/copilot/managed-runtime/admin/apps/governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/governance), section: Blocked connector actions

> "The admin can enable or disable individual connector actions."
>
> Source: [learn/copilot/managed-runtime/admin/apps/governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/governance), section: Customize the default settings > Connectors and MCP servers

> "| Send an HTTP request | Construct a Microsoft Graph REST API request to invoke."
>
> Source: [learn/connectors/office365users](https://learn.microsoft.com/en-us/connectors/office365users/), section: Actions

> "DLP and ACP preflight run before the command adds any action or table. The CLI filters out blocked operations and reports the count skipped."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: ms app add data-source (Note)

**How it affects Mordecai**

At add time the CLI filters actions the organization's policy blocks and prints "Skipped N of M actions". One real install showed "Connecting office365users: Skipped 3 of 22 actions"; that is consistent with the default-blocked "Send an HTTP request" action, although the three actions are not named in the docs. The code calls only `SearchUserV2`, `MyProfile_V2`, `Manager_V2`, `DirectReports_V2` and `UserPhoto_V2` on Users, so those three skips are harmless. A skipped action Mordecai does call would make the generated method missing, and `vite build` (no `tsc`, see platform build issue) passes, so the failure appears at runtime. If the tenant ID cannot be resolved or the policy service is unavailable, the check is skipped with only a stderr warning. The committed `generated/` still holds `RunScriptProd`.

**What to do**

After codegen, run `npm run typecheck` or a script that lists the methods `src/` calls and checks each exists in `generated/`; stop with a plain message naming the missing action. Add one line to `INSTALL.md`: "Skipped N of M actions" is normal when IT blocks actions Mordecai does not use, and a problem only if the named action is one Mordecai needs.

<a id="i19"></a>
### 19. The installers stop when one connector cannot be added

Severity: Medium. Likelihood: Possible.

**What the documentation says**

> "If a policy blocks specific operations on the connector, the CLI filters them out of code generation and reports how many it skipped, for example, *'Skipped 3 of 12 actions due to ACP policy.'* If every operation is blocked, the command fails and points you to a different approach."
>
> Source: [learn/copilot/managed-runtime/developer/apps/connect-to-data](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/connect-to-data), section: What happens to blocked operations

> "DLP and ACP preflight run before the command adds any action or table. The CLI filters out blocked operations and reports the count skipped."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: ms app add data-source

> "Discovery includes connectors blocked by policy unless you pass `--only-allowed`."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: ms connector list

> "Before adding any action or table, the CLI runs a DLP/ACP check to make sure it's allowed with active policies. If a policy blocks specific operations on the connector, the CLI filters them out of code generation and reports how many it skipped, for example, 'Skipped 3 of 12 actions due to ACP policy.' If every operation is blocked, the command fails and points you to a different approach."
>
> Source: [learn/copilot/managed-runtime/developer/apps/connect-to-data](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/connect-to-data), section: What happens to blocked operations

**How it affects Mordecai**

Microsoft says the add command fails only if every operation of the connector is blocked; the exit code for a partly or fully blocked connector is not documented. The installers call `stopSetup` on any failure of `ms app add data-source` for any of the seven connectors (`install-windows.ps1` lines 256-257). Forms is the one connector a classic data policy can block outright (see the classic data policy issue), and Copilot Studio can be absent from the default allow list (see that issue), yet both are optional for the core app.

**What to do**

Mark which connectors are required (OneDrive, SharePoint, Users, Outlook) and which are optional (Forms, Excel, Copilot Studio). Continue after an optional failure and record it, and show the CLI's own reason text for a required failure.

<a id="i20"></a>
### 20. `INSTALL.md` offers a legacy CLI fallback that Microsoft no longer documents, and the two CLIs collide on the `ms` command

Severity: Medium. Likelihood: Possible.

**What the documentation says**

> "This repository was archived by the owner on Nov 5, 2026. It is now read-only."
>
> Source: [github.com/microsoft/managed-apps](https://github.com/microsoft/managed-apps), section: README / repository banner

> "The legacy tooling ships as npm packages under the @microsoft/managed-apps scope:"
>
> Source: [github.com/microsoft/managed-apps](https://github.com/microsoft/managed-apps), section: README

> "by using the Copilot Managed Runtime CLI ([`@microsoft/cmr-cli`](https://www.npmjs.com/package/@microsoft/cmr-cli)) and the Copilot Managed Runtime SDK ([`@microsoft/cmr-apps`](https://www.npmjs.com/package/@microsoft/cmr-apps))"
>
> Source: [learn/copilot/managed-runtime/developer/apps/quickstart-managed-apps-cli](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/quickstart-managed-apps-cli), section: Quickstart (intro)

> "npm install -g @microsoft/cmr-cli"
>
> Source: [learn/copilot/managed-runtime/developer/apps/quickstart-managed-apps-cli](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/quickstart-managed-apps-cli), section: Install the Copilot Managed Runtime CLI

> "'bin': { 'ms': './dist/Bin.js' },"
>
> Source: [registry.npmjs.org/@microsoft/cmr-cli/-/cmr-cli-1.1.0.tgz](https://registry.npmjs.org/@microsoft/cmr-cli/-/cmr-cli-1.1.0.tgz), section: package/package.json bin (package code or registry data)

**How it affects Mordecai**

`INSTALL.md` lets a person install `@microsoft/managed-apps-cli` through `MORDECAI_CLI_PACKAGE`. Microsoft's pages now describe only the renamed packages; the old repository is archived (2026-11-05, "legacy tooling"). The old packages carry no npm deprecation notice. Both CLIs ship the `ms` bin, so a manual global install of the second one fails with EEXIST (reproduced). The old CLI 0.32.2 calls `/appframework/...` routes while `cmr-cli` calls `/managedapps/...`; whether the service still serves the old route is unknown.

**What to do**

Drop the fallback from `INSTALL.md`, or limit it to the exact old pair (`managed-apps-cli` 0.32.2 with `managed-apps` 0.5.11) and say it is unsupported. Never tell a person to install both CLIs globally.

<a id="i21"></a>
### 21. A failed organization link is shown as a working link

Severity: Medium. Likelihood: Possible.

**What the documentation says**

> "When this setting is off, app owners can't create organization-wide links. They can share only with specific people and security groups, and recipients can't share the app with others."
>
> Source: [learn/copilot/managed-runtime/admin/apps/governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/governance), section: Review the default settings > Sharing (Manage app sharing table)

> "Guest users can't open apps built with Copilot Managed Runtime, even when **Allow sharing with guest users** is turned on. This behavior is a known issue. We're working on a fix."
>
> Source: [learn/copilot/managed-runtime/admin/apps/governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/governance), section: Review the default settings > Sharing (Note)

> "Guests and other people outside your organization can't use the link."
>
> Source: [learn/copilot/managed-runtime/developer/apps/share-app](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/share-app), section: Share an app with a link

> "Initially, only owners of the app can play the deployed app. Use [`ms app share`](ms-cli-command-reference#ms-app-share) to share with others."
>
> Source: [learn/copilot/managed-runtime/developer/apps/dev-inner-loop](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/dev-inner-loop), section: Deploy to production

> "The command returns a short link ID, the share URL, and the access it grants. Distribute the URL to your recipients."
>
> Source: [learn/copilot/managed-runtime/developer/apps/share-app](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/share-app), section: Create a link

**How it affects Mordecai**

"Allow organization-wide sharing" is an environment-group setting, on by default. When it is off, owners can only share with named people and security groups and the link command is expected to fail. All three installers ignore the exit code of `ms app share link create` and may copy the owner-only play URL, which Microsoft says only owners can open until the app is shared ("Initially, only owners of the app can play the deployed app"). The real error text is not documented.

**What to do**

Check the exit code and the presence of a URL in the output. On failure, say the organization may not allow links and offer `ms app share <emails>`. Add to `INSTALL.md` Step 8 that the link option needs that setting on.

<a id="i22"></a>
### 22. Pushes to the platform-managed repository can be rejected for reasons Microsoft does not document

Severity: Medium. Likelihood: Possible.

**What the documentation says**

> "RepositorySize: check 'RepositorySize' exceeded per-check timeout"
>
> Source: [github.com/microsoft/Copilot-Managed-Runtime/issues/50](https://github.com/microsoft/Copilot-Managed-Runtime/issues/50), section: Bug Native Git push rejected when RepositorySize and FileCount checks exceed per-check timeout

> "It is cut off at 200 characters."
>
> Source: [github.com/microsoft/Copilot-Managed-Runtime/issues/50](https://github.com/microsoft/Copilot-Managed-Runtime/issues/50), section: Comment by Ireantum, Dec 5, 2026

> "Binding a new app to a GitHub repo (ms app init --repo ) avoids it."
>
> Source: [github.com/microsoft/Copilot-Managed-Runtime/issues/50](https://github.com/microsoft/Copilot-Managed-Runtime/issues/50), section: Comment by Ireantum, Dec 5, 2026

> "Until the fix is out, the only workaround is to get the empty files out of the repo's history."
>
> Source: [github.com/microsoft/Copilot-Managed-Runtime/issues/46](https://github.com/microsoft/Copilot-Managed-Runtime/issues/46), section: Fetch failed, maintainer comment (eschavez, Dec 1, 2026)

> "Rejection messages are limited to 200 characters and list every check that failed."
>
> Source: [learn/copilot/managed-runtime/developer/apps/secret-scanning](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/secret-scanning), section: Troubleshoot secret scanning rejections

**How it affects Mordecai**

Issue 50 on the Microsoft tracker (open, no maintainer reply) reports `RepositorySize` and `FileCount` check timeouts on `--repo native` pushes of about 215 files and 1.9 MB; the reporter says a timeout is not evidence of a limit, and a community workaround is binding a GitHub repository with `--repo <url>`. Issue 46 (fix in progress) says empty files in history break fetch. Mordecai's release zip is a `git archive` of the tag, about 670 tracked files, so every install pushes that many (`.github/workflows/release.yml` lines 145-149; `install-windows.ps1` lines 225-279; `install-mac.sh` lines 142-185). No tracked file is empty today. The retry push prints stderr, so the error is visible, but the final message is generic and the documented 200-character message cap can hide the failing check.

**What to do**

Add a release-gate check that fails on empty tracked files and empty commits. Keep the second push, add one delayed retry, and put the remote's error text in the final stop message and in the troubleshooting table. Do not write any size or file-count limit into `INSTALL.md`.

<a id="i23"></a>
### 23. The Excel row read assumes 500 rows per call

Severity: Medium. Likelihood: Possible.

**What the documentation says**

> "The List rows present in a table action returns up to 256 rows by default. In order to get all rows, turn on pagination."
>
> Source: [learn/connectors/excelonlinebusiness](https://learn.microsoft.com/en-us/connectors/excelonlinebusiness/), section: Known issues and limitations with actions (Pagination row)

> "Total number of entries to retrieve (default = all)."
>
> Source: [learn/connectors/excelonlinebusiness](https://learn.microsoft.com/en-us/connectors/excelonlinebusiness/), section: Actions > List rows present in a table > Parameters (Top Count)

> "When you turn on pagination, the flow engine continues to call the service until it gets all the items or reaches the Threshold that you explicitly define in the settings"
>
> Source: [learn/connectors/common/known-issues](https://learn.microsoft.com/en-us/connectors/common/known-issues), section: Pagination support

**How it affects Mordecai**

Microsoft documents that "List rows present in a table" returns up to 256 rows by default and that more rows need paging; "Top Count" is documented as "default = all", so the effect of an explicit `$top=500` is not documented. `startCursor` stops when `rows.length < PAGE` (`src/lib/vote-source.ts` lines 183-195) and `read()` makes one call (`src/lib/boss-sources.ts` lines 101-105). If the host caps a call at 256 rows, a workbook with more than 500 new responses is read short and a Session starts from a wrong position.

**What to do**

Test with a table of more than 500 rows and record the real count. Make `startCursor` stop only on an empty page and advance by `rows.length`, and make `read()` loop on `$skip` until a page is empty.

<a id="i24"></a>
### 24. OneDrive, SharePoint and Conditional Access policies can block connector calls, and the app shows one generic message

Severity: Medium. Likelihood: Possible.

**What the documentation says**

> "Please note that certain policies can prevent users from using parts or all of the OneDrive for Business connector."
>
> Source: [learn/connectors/onedriveforbusiness](https://learn.microsoft.com/en-us/connectors/onedriveforbusiness/), section: Known Issues and Limitations (item 9)

> "The Prevent File Download policy can prevent the connector from downloading file contents, as it is an uncontrolled expatriation point for data."
>
> Source: [learn/connectors/onedriveforbusiness](https://learn.microsoft.com/en-us/connectors/onedriveforbusiness/), section: Known Issues and Limitations (item 9)

> "Some errors, like 'Access Denied' usually indicate that the file is locked (e.g. by Excel services). Also, the user, file, folder, or tenant may have a policy preventing access."
>
> Source: [learn/connectors/onedriveforbusiness](https://learn.microsoft.com/en-us/connectors/onedriveforbusiness/), section: Known Issues and Limitations (item 8)

> "Conditional access policies, such as multi-factor authentication or device compliance policies, might block access to data available through this connector."
>
> Source: [learn/connectors/sharepointonline](https://learn.microsoft.com/en-us/connectors/sharepointonline/), section: General known issues and limitations

> "Similarly, to prevent file download, OneDrive for Business connector cannot be verified as a managed device since it provides an uncontrolled expatriation point for data."
>
> Source: [learn/connectors/onedriveforbusiness](https://learn.microsoft.com/en-us/connectors/onedriveforbusiness/), section: Known Issues and Limitations (item 9)

> "Same as above, OneDrive for Business connector resides on trusted Microsoft networks but can expatriate data."
>
> Source: [learn/connectors/onedriveforbusiness](https://learn.microsoft.com/en-us/connectors/onedriveforbusiness/), section: Known Issues and Limitations (item 9)

> "SharePoint files may not be available. The Graph API doesn't pass the user's IP address to SharePoint. Therefore, if a location-based policy is enabled, SharePoint cannot determine whether the user is within the trusted boundary. For this reason, when accessing the SharePoint library, you may get an error 'Due to organizational policies, you can't access these resources from this network location'."
>
> Source: [learn/connectors/excelonlinebusiness](https://learn.microsoft.com/en-us/connectors/excelonlinebusiness/), section: General known issues and limitations

**How it affects Mordecai**

Microsoft documents that tenant policies (Prevent file download, access from unmanaged devices, network location) can prevent the OneDrive for Business connector from working because it downloads file content, that Conditional Access can block SharePoint and Office 365 Users calls (AADSTS53003), and, for Excel, that a location policy can block access to SharePoint-hosted files because the call comes from a Microsoft Graph IP. All Party data (rosters, development plans, Boss Rooms, badges) moves through the OneDrive connector, and the company file through SharePoint (`src/lib/drive.ts` line 124). `src/lib/connector-error.ts` recognises only HTTP 442 or the DLP/ACP marker, so every other block surfaces as "Couldn't load data".

**What to do**

Add to the IT list in `INSTALL.md`: the connectors must be allowed to download file content, and device-compliance, MFA and network-location policies must not block the Mordecai managers or the company-file site. Add troubleshooting rows for those cases and for AADSTS53003. Optionally map AADSTS53003 to a specific message.

<a id="i25"></a>
### 25. No Microsoft page lists the hosts IT must allow for the CLI, the app and the platform repository

Severity: Medium. Likelihood: Possible.

**What the documentation says**

> "The URL that [`ms app dev`](ms-cli-command-reference#ms-app-dev) provides starts with `https://play.managedapps.cloud.microsoft/...`"
>
> Source: [learn/copilot/managed-runtime/developer/apps/dev-inner-loop](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/dev-inner-loop), section: Edit and run locally

> "You can also manage users at https://managedapps.cloud.microsoft and generate shareable URLs."
>
> Source: [learn/copilot/managed-runtime/developer/apps/dev-inner-loop](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/dev-inner-loop), section: Deploy to production

> "To avoid connectivity issues for users, ensure that the following essential domains are included in your allowlist and that connectivity to these domains isn't blocked."
>
> Source: [learn/power-platform/admin/online-requirements](https://learn.microsoft.com/en-us/power-platform/admin/online-requirements), section: Microsoft's consolidated domain initiative

> "This list identifies all services to which Power Apps communicates and their usages. Your network must **not** block these services."
>
> Source: [learn/powerapps/maker/canvas-apps/limits-and-config](https://learn.microsoft.com/en-us/powerapps/maker/canvas-apps/limits-and-config), section: Required services

> "Microsoft doesn't publish fully qualified domain names for Power Apps scenarios."
>
> Source: [learn/powerapps/maker/canvas-apps/limits-and-config](https://learn.microsoft.com/en-us/powerapps/maker/canvas-apps/limits-and-config), section: IP addresses

> "Microsoft does not support selective allow-listing as it causes connectivity and service incidents for users."
>
> Source: [learn/microsoft-365/enterprise/microsoft-365-network-connectivity-principles](https://learn.microsoft.com/en-us/microsoft-365/enterprise/microsoft-365-network-connectivity-principles), section: Optimizing connectivity to Microsoft 365 services

**How it affects Mordecai**

Microsoft publishes no Copilot Managed Runtime endpoint list. The Learn pages name `managedapps.cloud.microsoft` and `play.managedapps.cloud.microsoft`; the Power Apps required-services list covers `*.azure-apihub.net`, `*.azure-apim.net`, `api.powerplatform.com` and `*.events.data.microsoft.com`; `apihub.azure.com` is a token audience, not a documented network host. The platform Git host is undocumented. Microsoft says Power Apps does not support running behind a proxy (a Power Apps statement, not about this runtime). Mordecai's own downloads need GitHub, the npm registry, nodejs.org and winget hosts that `INSTALL.md` never lists.

**What to do**

Add a short "What IT may need to allow" table to `INSTALL.md` with three groups: Microsoft-documented hosts, inferred hosts (platform Git, to be confirmed on a real install), and Mordecai's download hosts (`github.com`, `codeload.github.com`, `release-assets.githubusercontent.com`, `objects.githubusercontent.com`, `raw.githubusercontent.com`, the npm registry, `nodejs.org`, winget). Tell IT `*.azure-apihub.net` and `*.azure-apim.net`, not `apihub.azure.com`.

<a id="i26"></a>
### 26. Conditional Access can block the CLI sign-in, and no Learn page names the application to target

Severity: Medium. Likelihood: Possible.

**What the documentation says**

> "Apps sign users in with Microsoft Entra ID, follow your Conditional Access policies, and have your policies enforced while they run."
>
> Source: [learn/copilot/managed-runtime/admin/apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/), section: Microsoft Copilot Managed Runtime overview for admins (intro)

> "The Copilot Managed Runtime host: manages end-user authentication through Microsoft Entra, app loading, runtime governance (Conditional Access, DLP, ACP, sharing limits), and surfaces contextual messages if the app fails to load."
>
> Source: [learn/copilot/managed-runtime/architecture](https://learn.microsoft.com/en-us/copilot/managed-runtime/architecture), section: Runtime

> "If your organization applies conditional access policies, they might block token acquisition for your app registration. Common causes include device compliance requirements, location restrictions, or risk-based policies."
>
> Source: [learn/power-platform/admin/programmability-authentication-v2](https://learn.microsoft.com/en-us/power-platform/admin/programmability-authentication-v2), section: Conditional access policies blocking access

> "| **Azure API Connections** | `Runtime.All` | Use connector connections on behalf of the signed-in app maker. |"
>
> Source: [learn/copilot/managed-runtime/partner-integration/prerequisites](https://learn.microsoft.com/en-us/copilot/managed-runtime/partner-integration/prerequisites), section: Required delegated permissions

> "New-MgServicePrincipal -AppId 'fe053c5f-3692-4f14-aef2-ee34fc081cae' -DisplayName 'Azure API Connections'"
>
> Source: [learn/power-apps/maker/canvas-apps/add-manage-connections](https://learn.microsoft.com/en-us/power-apps/maker/canvas-apps/add-manage-connections), section: Step 1. Provision Microsoft's Azure API connections service principal in your Microsoft Entra tenant

> "| 9cee029c-6210-4654-90bb-17e6e9d36617 | Power Platform CLI - pac |"
>
> Source: [learn/power-platform/admin/apps-to-allow](https://learn.microsoft.com/en-us/power-platform/admin/apps-to-allow), section: Commonly used Microsoft first-party services and portal apps (table)

**How it affects Mordecai**

Microsoft names no Conditional Access target resource for the CLI or the app host. The CLI's client id, 9cee029c-6210-4654-90bb-17e6e9d36617, is listed on Learn as "Power Platform CLI - pac"; the link between that id and `ms` comes from the package code, not from Learn. Git Credential Manager can open a second browser sign-in during the first push, with its own policy exposure. Learn lists the "Azure API Connections" application (app id fe053c5f-3692-4f14-aef2-ee34fc081cae) as the service principal behind connector connections; which applications a Conditional Access policy must cover for this runtime is not stated. A tenant requiring a compliant device or MFA for those apps can stop the install at sign-in with an error the installers do not interpret.

**What to do**

Add to the IT list: if sign-in fails, check Conditional Access for the Power Platform CLI application (client id above) and the second Git sign-in. Mark the id-to-CLI link as taken from package code. Ask Microsoft on the tracker which resource the host and platform Git use.

<a id="i27"></a>
### 27. A classic data policy can block Forms, and the admin center can show 'allowed' while a policy blocks

Severity: Medium. Likelihood: Possible.

**What the documentation says**

> "Use advanced connector policies (ACP) to limit or block these connectors. ACP uses a strict allowlist model and can restrict any certified connector, including the nonblockable connectors listed in this article."
>
> Source: [learn/power-platform/admin/dlp-connector-classification](https://learn.microsoft.com/en-us/power-platform/admin/dlp-connector-classification), section: List of connectors that you can't block

> "Excel Online (Business) | Microsoft 365 Outlook | Microsoft 365 Users | OneDrive for Business | SharePoint | Microsoft Copilot Studio (listed under Core Power Platform connectors); Microsoft Forms does not appear in the table"
>
> Source: [learn/power-platform/admin/dlp-connector-classification](https://learn.microsoft.com/en-us/power-platform/admin/dlp-connector-classification), section: List of connectors that you can't block (table)

> "In this mixed mode, both the ACP and applicable classic data policies are enforced, and the most restrictive setting takes precedence. The Microsoft 365 admin center shows the ACP allow list but might not show restrictions imposed by data policies."
>
> Source: [learn/copilot/managed-runtime/admin/apps/faq-about-apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/faq-about-apps), section: Why does a connector appear allowed in the Microsoft 365 admin center but remain blocked in the app?

> "The business vs non-business classification feature of DLP isn't supported for apps."
>
> Source: [learn/copilot/managed-runtime/developer/apps/connect-to-data](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/connect-to-data), section: Why governance status appears at design time (Note)

> "The Business and Non-business data groups in data policies also continue to apply."
>
> Source: [learn/power-platform/admin/advanced-connector-policies](https://learn.microsoft.com/en-us/power-platform/admin/advanced-connector-policies), section: How ACP, data policies, and agent settings work together > How conflicts are resolved

> "ACP doesn't have data groups, so it doesn't stop makers from using Business and Non-business connectors together in the same app, flow, or agent. If you rely on data groups to keep data from moving between specific connectors, keep the scope in mixed mode so that the data policy continues to apply."
>
> Source: [learn/power-platform/admin/advanced-connector-policies](https://learn.microsoft.com/en-us/power-platform/admin/advanced-connector-policies), section: Migrate from data policies to ACP > Step 3

**How it affects Mordecai**

Classic data policies cannot block Excel Online (Business), Outlook, Users, OneDrive for Business, SharePoint or Copilot Studio, but Forms is not on that nonblockable list, so it is the one Mordecai connector a classic policy can block outright. In mixed mode the classic Business and Non-business groups still apply, and one Learn page says the classification is not supported for these apps while another says it continues to apply. For an environment group without an advanced connector policy, the Microsoft 365 admin center connector view can report that no connectors are allowed, which does not reflect classic policies. None of the seven connectors is endpoint-filterable, so IT has no such lever.

**What to do**

In `INSTALL.md` item 2, tell IT to check the advanced connector policy in the Microsoft 365 admin center and the classic data policies in the Power Platform admin center for the target environment, to confirm the group's "Advanced connector policies only" setting, and to put all seven connectors in the same data-policy group. Do not ask IT for endpoint filtering.

<a id="i28"></a>
### 28. Guests and external accounts cannot open Mordecai

Severity: Low. Likelihood: Certain.

**What the documentation says**

> "Guest users can't open apps built with Copilot Managed Runtime, even when **Allow sharing with guest users** is turned on. This behavior is a known issue. We're working on a fix."
>
> Source: [learn/copilot/managed-runtime/admin/apps/governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/governance), section: Sharing (Note under the Manage app sharing table)

> "Guests and other people outside your organization can't use the link."
>
> Source: [learn/copilot/managed-runtime/developer/apps/share-app](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/share-app), section: Share an app with a link

> "Organization-only links can include guest users when guest sharing is allowed because guests are part of the organization's directory."
>
> Source: [learn/copilot/managed-runtime/managed-runtime-security-governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/managed-runtime-security-governance), section: Control how apps are shared (Important)

> "We're tracking the issue preventing B2B guest users from opening apps even when guest sharing is enabled, and we plan to resolve it in the next couple of weeks."
>
> Source: [github.com/microsoft/Copilot-Managed-Runtime/issues/55](https://github.com/microsoft/Copilot-Managed-Runtime/issues/55), section: Issue #55, collaborator reply (Dec 7 2026)

> "Get my profile (V2) action may fail with `401 Unauthorized` error when used by guest users. To workaround this, try specifying `Select fields` parameter explicitly"
>
> Source: [learn/connectors/office365users](https://learn.microsoft.com/en-us/connectors/office365users/), section: Known Issues and Limitations, item 9

**How it affects Mordecai**

Microsoft lists "guests cannot open Copilot Managed Runtime apps" as a known issue even when guest sharing is on; issue 55 on the tracker (2026-12-07) says a fix is planned "in the next couple of weeks". The Learn pages disagree on whether organization links can include guests. A manager who shares with a contractor or partner account gets no installer message and the guest cannot open the app (`INSTALL.md` line 79 prompt, Step 8).

**What to do**

Add one line to Step 8 and the troubleshooting table: guest and external accounts cannot open the app today (Microsoft known issue); share with member accounts only. Revisit when Microsoft closes issue 55.

<a id="i29"></a>
### 29. Browser, client and data-residency facts are undocumented

Severity: Low. Likelihood: Certain.

**What the documentation says**

> "people go to one place to see the apps they have access to and open them: the **Copilot Managed Runtime portal** at [`https://managedapps.cloud.microsoft`]"
>
> Source: [learn/copilot/managed-runtime/overview](https://learn.microsoft.com/en-us/copilot/managed-runtime/overview), section: One place to find and run your apps

> "Use the complete app-specific URL. Opening only the host origin redirects to the Copilot Managed Runtime portal rather than launching an app."
>
> Source: [learn/copilot/managed-runtime/partner-integration/share-run-apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/partner-integration/share-run-apps), section: Run an app

> "App code runs inside a sandboxed iframe within the managed host."
>
> Source: [learn/copilot/managed-runtime/managed-runtime-security-governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/managed-runtime-security-governance), section: App code runs within enforced boundaries

> "`frame-ancestors` | `'self' <platform>` | Controls where the app itself can be embedded."
>
> Source: [learn/copilot/managed-runtime/admin/apps/governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/governance), section: Content security policy

> "Browsers allow only one service worker to control a page, so custom service workers that take control of the app aren't currently supported and can cause loading or connectivity failures."
>
> Source: [learn/copilot/managed-runtime/developer/apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/), section: Limitations

**How it affects Mordecai**

The pages describe opening an app through `managedapps.cloud.microsoft` or `play.managedapps.cloud.microsoft/apps/<app-id>`, in a sandboxed iframe, and nothing about supported browsers, mobile, or Teams, Outlook and Microsoft 365 Copilot hosting. A personal environment is created in the tenant's home geography and the admin inventory shows a Location column; the location of the platform repository and the connections is not published. Since December 2025 Chrome and Edge block public-to-local requests, and the quickstart says to use the same browser profile as the tenant; the installer's last step opens the default browser and profile.

**What to do**

Tell recipients in Step 8 to use a current desktop browser signed in with the work account; add the residency note that Mordecai's data stays in the person's own Microsoft 365 services and the app is hosted in its environment's region.

<a id="i30"></a>
### 30. Uninstalling leaves a live published app and a live share link

Severity: Low. Likelihood: Likely.

**What the documentation says**

> "Deletes the app from the environment. This command doesn't delete local source code or the Git repository."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: ms app delete

> "Deleting an app with `ms app delete` doesn't delete its Git repository immediately. It could take several hours before the repo is purged completely."
>
> Source: [learn/microsoft-365/admin/manage/apps/personal-environments-lifecycle-copilot-managed-runtime](https://learn.microsoft.com/en-us/microsoft-365/admin/manage/apps/personal-environments-lifecycle-copilot-managed-runtime?view=o365-worldwide), section: Step 4: Protect the data, connections, and source code > Keep the source code

> "To delete a single app instead, select it in **Apps** > **All apps** in the Microsoft 365 admin center, and then select **Delete**. Deleting an app is permanent."
>
> Source: [learn/microsoft-365/admin/manage/apps/personal-environments-lifecycle-copilot-managed-runtime](https://learn.microsoft.com/en-us/microsoft-365/admin/manage/apps/personal-environments-lifecycle-copilot-managed-runtime?view=o365-worldwide), section: Step 5: Delete the personal environment

> "An app is soft-deleted."
>
> Source: [learn/copilot/managed-runtime/admin/apps/security-compliance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/security-compliance), section: Audit app activities with Microsoft Purview > App activities

> "Revoke a share link by ID. This command removes every prior redeemer's role before it tears down the link record."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: ms app share link revoke

**How it affects Mordecai**

`INSTALL.md` lines 341-346 and `uninstall-mac.sh` line 110 already say the published app stays and shared people can still open it. Microsoft documents `ms app share link list`, `ms app share link revoke`, `ms app unshare` and `ms app delete` (permanent; the repository is purged within hours), but `INSTALL.md` lists none of them, and a mistyped address beside valid ones produces only a CLI warning.

**What to do**

Add to Uninstalling: `ms app share link list` and `ms app share link revoke --link-id <id>`, `ms app unshare <emails>`, and `ms app delete` if the app should disappear. After sharing, run `ms app share list --access play` so the owner sees who resolved.

<a id="i31"></a>
### 31. The release notice differs from what Microsoft shows people

Severity: Low. Likelihood: Likely.

**What the documentation says**

> "After the deployment completes, end users see a notification that there's a new version available with a link to refresh the app."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: ms app deploy

> "`--mode live` warns that the live build is a snapshot and doesn't auto-update. Re-run `ms app deploy` to refresh it."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: ms app play (Note)

> "This stable URL remains associated with the app across deployments and serves the latest deployed version."
>
> Source: [learn/copilot/managed-runtime/partner-integration/share-run-apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/partner-integration/share-run-apps), section: Run an app

> "Copilot Managed Runtime uses a platform-managed service worker for app loading and secure access to platform services."
>
> Source: [learn/copilot/managed-runtime/developer/apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/), section: Limitations

**How it affects Mordecai**

Until a deployment completes the old one stays usable; afterwards people see a "new version available" notice with a refresh link. Microsoft does not describe what a reopened or already open tab loads. `INSTALL.md` lines 280-281 and the "Done" messages (`install-windows.ps1` line 408, `install-windows.mjs` line 318, `install-mac.sh` line 297) say people get it "the next time they open" the app, and Mordecai's own update line may appear beside Microsoft's notice.

**What to do**

Reword to "when they reopen it or select the refresh link on the new-version notice", and test a second account with a closed and an open tab before claiming more. Keep data-file formats backward compatible so an old tab does not break a new file.

<a id="i32"></a>
### 32. Policy changes do not always arrive as an HTTP 442, and Microsoft's pages say 403

Severity: Low. Likelihood: Possible.

**What the documentation says**

> "**Connection & DLP** — the connector runs under a user connection, so **Data Loss Prevention policies apply**. If a policy blocks the Dataverse connector's write actions, create/update/delete return HTTP 442 *'Request blocked due to DLP policies'* even though reads succeed."
>
> Source: [github.com/microsoft/PowerAppsCodeApps/blob/main/samples/DataverseConnector/README.md](https://github.com/microsoft/PowerAppsCodeApps/blob/main/samples/DataverseConnector/README.md), section: Other operational notes

> "A `403` typically means a governance policy (DLP or ACP) blocked the operation; confirm the connector and operation are allowed with `ms connector list` and `ms connector list-actions`."
>
> Source: [learn/copilot/managed-runtime/developer/apps/connect-to-data](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/connect-to-data), section: Analyze data requests and responses

> "A DLP (Data Loss Prevention) policy blocks the connector or connector action in this environment"
>
> Source: [learn/power-automate/error-reference](https://learn.microsoft.com/en-us/power-automate/error-reference), section: Forbidden (403)

> "If a policy blocks specific operations on the connector, the CLI filters them out of code generation and reports how many it skipped, for example, 'Skipped 3 of 12 actions due to ACP policy.'"
>
> Source: [learn/copilot/managed-runtime/developer/apps/connect-to-data](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/connect-to-data), section: What happens to blocked operations

> "A `403` typically means a governance policy (DLP or ACP) blocked the operation; confirm the connector and operation are allowed with [`ms connector list`](ms-cli-command-reference#ms-connector-list) and [`ms connector list-actions`](ms-cli-command-reference#ms-connector-list-actions)."
>
> Source: [learn/copilot/managed-runtime/developer/apps/connect-to-data](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/connect-to-data), section: Analyze data requests and responses (step 3, run locally with ms app dev)

> "The app captures telemetry only after it loads successfully. Startup failures, such as an app blocked from loading, don't appear here. They surface in platform monitoring."
>
> Source: [learn/copilot/managed-runtime/developer/apps/monitor-apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/monitor-apps), section: App telemetry

**How it affects Mordecai**

Learn says "A `403` typically means a governance policy (DLP or ACP) blocked the operation" and never mentions 442. The only corroboration for 442 is Mordecai's own template document (`docs/app-builder-template.md` line 160) and a Dataverse sample README (writes only). `PowerDataRuntimeHttpError` carries `status` and an optional `code` ("x-ms-managed-apps-error-code") with no documented policy value. `src/lib/connector-policy-monitor.ts` line 12 sets `CONNECTOR_POLICY_STATUS = 442` and `src/lib/connector-error.ts` recognises 442 or the DLP/ACP marker. A bare 403 also means permission, guest or default-field blocks, so widening to 403 would show the banner wrongly.

**What to do**

Keep 442 (the file is locked infrastructure). Log the status and body shape once from a real blocked install and decide on evidence. Do not copy 403 into the monitor.

<a id="i33"></a>
### 33. A policy change after install can disable a connection or stop the app from opening instead of returning an error

Severity: Low. Likelihood: Possible.

**What the documentation says**

> "If a violation occurs, put the app, flow, or chatbot in to a *suspended* or *quarantine* state so that it can't operate."
>
> Source: [learn/power-platform/admin/wp-data-loss-prevention](https://learn.microsoft.com/en-us/power-platform/admin/wp-data-loss-prevention), section: Process for policy changes

> "Scan connections. If the policy blocks the whole connector, set the connection to a *disabled* state so that it can't operate."
>
> Source: [learn/power-platform/admin/wp-data-loss-prevention](https://learn.microsoft.com/en-us/power-platform/admin/wp-data-loss-prevention), section: Process for policy changes

> "Any resources that are running and attempting to use an inactive connection, action, trigger, or MCP server that is blocked, fail at runtime."
>
> Source: [learn/power-platform/admin/wp-data-loss-prevention](https://learn.microsoft.com/en-us/power-platform/admin/wp-data-loss-prevention), section: Process for policy changes

> "the app or flow provides an error message that the MSN Weather connection is broken and needs resolution."
>
> Source: [learn/power-platform/admin/wp-data-loss-prevention](https://learn.microsoft.com/en-us/power-platform/admin/wp-data-loss-prevention), section: Design-time versus runtime

> "Power Apps makers and users will see the following error when they try to open an app that uses connectors that don't belong together or have been blocked by data policies."
>
> Source: [learn/power-platform/admin/dlp-impact-policies-apps-flows](https://learn.microsoft.com/en-us/power-platform/admin/dlp-impact-policies-apps-flows), section: Runtime impact on apps and flows

> "For the most extreme cases, the latency for full enforcement is 24 hours. In most cases, it's within an hour."
>
> Source: [learn/power-platform/admin/wp-data-loss-prevention](https://learn.microsoft.com/en-us/power-platform/admin/wp-data-loss-prevention), section: Latency considerations

**How it affects Mordecai**

Power Platform data policies are enforced by a background process that can suspend or quarantine resources and set connections to a disabled state; full enforcement can take up to 24 hours (usually within an hour). Microsoft 365 admin center admins can block an app (people see a blocked status) or delete it. Startup failures such as a blocked app do not appear in app telemetry, and these states occur before Mordecai loads, so no in-app message can cover them. The monitor reacts only to `networkRequest` metrics with status 442 (`connector-policy-monitor.ts` lines 39-40). The Copilot Studio troubleshooting page documents a different error (`DataLossPreventionViolation`) for agents, not for connector calls from an app.

**What to do**

Add to `INSTALL.md`: after IT changes a data policy, allow up to an hour (worst case 24 hours) before installing or retrying. Add troubleshooting rows: "blocked" means an administrator blocked it (unblock in Apps > All apps; nothing is lost), "can't find the app" means it may have been deleted, and "You do not have enough credits" points to the licensing ask. These Learn pages describe Power Platform behaviour in general and do not say they apply to this runtime.

<a id="i34"></a>
### 34. Mordecai's own call volume costs credits for every manager

Severity: Low. Likelihood: Possible.

**What the documentation says**

> "Credits are consumed by the API calls an app makes, at 0.1 Copilot Credits per call (1 credit covers 10 API calls)."
>
> Source: [learn/copilot/managed-runtime/admin/apps/licensing-faq](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/licensing-faq), section: Which actions consume Copilot Credits?

> "Calling data through a connector, such as reading or writing records. Each call counts as one API call."
>
> Source: [learn/copilot/managed-runtime/admin/apps/licensing-faq](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/licensing-faq), section: Which actions consume Copilot Credits?

> "Start with one spending policy that covers all users, selects Copilot Managed Runtime, and sets a per-user limit such as 100 credits (US$1) a month."
>
> Source: [learn/copilot/managed-runtime/admin/apps/licensing-faq](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/licensing-faq), section: What's the recommended way to cover users?

> "Users who don't meet the credit requirements to run an app see a warning banner. Users can select Request more inside the app to ask for credits. Administrators review these requests in Cost management in the Microsoft 365 admin center. Per-user limits reset on the first of each month."
>
> Source: [learn/copilot/managed-runtime/admin/apps/licensing-faq](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/licensing-faq), section: What happens when a user isn't covered or reaches their limit?

**How it affects Mordecai**

At 0.1 credit per call, launching the app and each static asset it loads count. `fetchPhoto` and `fetchOrgTree` (`src/lib/directory.ts` lines 174-182) walk the directory with about 500 `DirectReports_V2` calls (about 50 credits) for an uncached org walk, which is half of the suggested monthly 100 credits per person. `vite.config.ts` sets `inlineDynamicImports` to keep launch assets low, but the count is unmeasured.

**What to do**

Measure launch calls and an org walk on a real tenant, cap or cache the walk, and publish the numbers in the IT section so the spending policy is sized from data.

<a id="i35"></a>
### 35. A security group on a shared environment gates recipients; the default personal environment has none

Severity: Low. Likelihood: Possible.

**What the documentation says**

> "Environment access and app sharing are separate controls. To run an app, a user must be a member of the environment's security group and have access to the app. Sharing an app doesn't bypass the environment's security group restriction. Adding a user to the security group doesn't grant access to individual apps."
>
> Source: [learn/copilot/managed-runtime/admin/apps/security-compliance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/security-compliance), section: Control access with a security group

> "Before you associate a security group with an existing environment, review the group's membership. Users who aren't members of the group lose access to managed apps in the environment."
>
> Source: [learn/copilot/managed-runtime/admin/apps/security-compliance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/security-compliance), section: Control access with a security group

> "You can't assign security groups to default and developer environment types. If you already assigned a security group to your default or developer environment, remove it."
>
> Source: [learn/power-platform/admin/control-user-access](https://learn.microsoft.com/en-us/power-platform/admin/control-user-access), section: Control user access to environments with security groups and licenses (security groups bullet list)

> "Environment type | Developer"
>
> Source: [learn/power-platform/admin/personal-environments-overview](https://learn.microsoft.com/en-us/power-platform/admin/personal-environments-overview), section: Personal environment attributes

**How it affects Mordecai**

Microsoft says a security group on an environment restricts who can run apps in it and that sharing does not bypass it, and that security groups cannot be assigned to default and developer environments. The default install (personal environment, type Developer) therefore has no group gate; a shared environment supplied with `--environment-id` can. Recipients must then be in the group.

**What to do**

Split the guidance in `INSTALL.md`: personal environment (default) has no group gate; for a shared environment, every manager must be in the environment's security group.

<a id="i36"></a>
### 36. A personal environment can be cleaned up for inactivity once Dataverse is added

Severity: Low. Likelihood: Possible.

**What the documentation says**

> "A personal environment gets Dataverse automatically when you turn on environment routing for Power Apps, Power Automate, or Copilot Studio agents, and the maker is routed to the environment from one of those products. Makers and admins can also add Dataverse in the Power Platform admin center. From then on, the environment follows the inactivity cleanup schedule for developer environments that are managed environments, and you can't turn off this cleanup. When Power Platform deletes the environment, it deletes the Copilot Managed Runtime apps in it too."
>
> Source: [learn/microsoft-365/admin/manage/apps/personal-environments-lifecycle-copilot-managed-runtime](https://learn.microsoft.com/en-us/microsoft-365/admin/manage/apps/personal-environments-lifecycle-copilot-managed-runtime?view=o365-worldwide), section: Inactivity cleanup

> "15 days after the environment is disabled | Power Platform deletes the environment. Admins can recover it for seven days."
>
> Source: [learn/microsoft-365/admin/manage/apps/personal-environments-lifecycle-copilot-managed-runtime](https://learn.microsoft.com/en-us/microsoft-365/admin/manage/apps/personal-environments-lifecycle-copilot-managed-runtime?view=o365-worldwide), section: Inactivity cleanup (timing table)

> "Automated activity, such as a scheduled flow run, counts as activity."
>
> Source: [learn/microsoft-365/admin/manage/apps/personal-environments-lifecycle-copilot-managed-runtime](https://learn.microsoft.com/en-us/microsoft-365/admin/manage/apps/personal-environments-lifecycle-copilot-managed-runtime?view=o365-worldwide), section: Inactivity cleanup

> "Dataverse is automatically added to the personal environments when the maker is routed to this environment from Power Apps, Power Automate, or Copilot Studio maker portals due to their routing configuration."
>
> Source: [learn/power-platform/admin/default-environment-routing-copilot-managed-runtime](https://learn.microsoft.com/en-us/power-platform/admin/default-environment-routing-copilot-managed-runtime), section: Environment routing rules (item 3)

**How it affects Mordecai**

Microsoft says a personal environment gets Dataverse automatically when routing sends the maker there from Power Apps, Power Automate or Copilot Studio, and that makers and admins can add it; from then on the environment follows the developer-environment inactivity cleanup, which cannot be turned off, and when Power Platform deletes the environment it deletes the apps in it. The Learn schedule disables an inactive environment after 60 days (warning emails at 53 and 57 days) and deletes it 15 days later; an admin can recover it for seven days. The pages name only automated activity, such as a scheduled flow run, as activity and do not say whether other managers opening the app counts, so a Mordecai used daily by managers may still look inactive; that point is an open question. Mordecai neither requires nor adds Dataverse.

**What to do**

Tell IT: for a Mordecai that managers depend on, use a shared environment, or keep Dataverse out of the owner's personal environment; if it is present, watch for the warning emails.

<a id="i37"></a>
### 37. Two lockfiles make `ms app dev` run `bun`

Severity: Low. Likelihood: Possible.

**What the documentation says**

> "The CLI detects npm, pnpm, yarn, or bun from package metadata or lockfiles and runs that package manager's `run dev` command."
>
> Source: [learn/copilot/managed-runtime/developer/apps/quickstart-managed-apps-cli](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/quickstart-managed-apps-cli), section: Build and run the app locally

> "var i=['bun','pnpm','yarn','npm'];function p(a,s){let t=s?.packageManager?.split('@')[0];return t&&i.includes(t)?t:n.existsSync(e.join(a,'bun.lockb'))||n.existsSync(e.join(a,'bun.lock'))?'bun':n.existsSync(e.join(a,'pnpm-lock.yaml'))?'pnpm':n.existsSync(e.join(a,'yarn.lock'))?'yarn':'npm'}"
>
> Source: [www.npmjs.com/package/@microsoft/cmr-cli%20(tarball%20@microsoft/cmr-cli@1.1.0,%20dist/chunk-ATUGCFVC.js)](https://www.npmjs.com/package/@microsoft/cmr-cli (tarball @microsoft/cmr-cli@1.1.0, dist/chunk-ATUGCFVC.js)), section: package-manager detection (package code or registry data)

> "delete r.dependencies?.[a],delete r.devDependencies?.[a],r.devDependencies=Object.fromEntries(Object.entries({...r.devDependencies,[t.name]:p}).sort(([h],[v])=>h.localeCompare(v,'en')))"
>
> Source: [www.npmjs.com/package/@microsoft/cmr-cli%20(tarball%20@microsoft/cmr-cli@1.1.0,%20dist/chunk-WX7D2TCA.js)](https://www.npmjs.com/package/@microsoft/cmr-cli (tarball @microsoft/cmr-cli@1.1.0, dist/chunk-WX7D2TCA.js)), section: project-local CLI pin (package code or registry data)

**How it affects Mordecai**

The quickstart says the CLI detects the package manager from metadata or lockfiles; `cmr-cli` 1.1.0 code checks `packageManager` first, then `bun.lock`, then others. `package.json` has no `packageManager` and the tree ships both `bun.lock` and `package-lock.json`, so `ms app dev` runs `bun run dev`, which fails on a managed PC without bun. The installers use npm only.

**What to do**

Drop `bun.lock` from the release tree or add `"packageManager": "npm@<version>"` to `package.json`; say in `INSTALL.md` that local dev uses npm.

<a id="i38"></a>
### 38. Several facts about the platform build are undocumented

Severity: Low. Likelihood: Possible.

**What the documentation says**

> "The next step is to add packages that the app depends on by using `npm install`."
>
> Source: [learn/copilot/managed-runtime/developer/apps/dev-inner-loop](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/dev-inner-loop), section: Add dependencies

> "If you didn't play this version of the app before, the platform builds the app on demand."
>
> Source: [learn/copilot/managed-runtime/developer/apps/dev-inner-loop](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/dev-inner-loop), section: Platform build and preview

> "The `npm install` step must run in your app's working directory before the pack step. `ms-app-pack` builds the app by running `npm run build`, which requires `node_modules` to be present."
>
> Source: [learn/copilot/managed-runtime/developer/apps/deploy-managed-apps-github-actions](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/deploy-managed-apps-github-actions), section: Step 3: Add the deployment workflow

> "`npm ci` (or `npm install`) was run in the working directory so that `npm run build` can resolve node_modules."
>
> Source: [github.com/microsoft/Copilot-Managed-Runtime/blob/main/github-actions/ms-app-pack/action.yml](https://github.com/microsoft/Copilot-Managed-Runtime/blob/main/github-actions/ms-app-pack/action.yml), section: CALLER PREREQUISITES

> "Node.js (LTS version) >= v24.11.0."
>
> Source: [learn/copilot/managed-runtime/developer/apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/), section: Prerequisites > Install the following developer tools

> "Node.js 24.11.0+ is required by the CMR package engine baseline."
>
> Source: [github.com/microsoft/Copilot-Managed-Runtime/blob/main/plugins/copilot-managed-runtime/shared/development-standards.md](https://github.com/microsoft/Copilot-Managed-Runtime/blob/main/plugins/copilot-managed-runtime/shared/development-standards.md), section: Node.js

**How it affects Mordecai**

Learn does not state the install command (`npm ci` or `npm install`), the Node version, the registry or the size and file-count limits of the platform build; it says builds of platform-managed repositories run in a sandbox that restricts network access. Configurable knobs are `buildCommand`, `buildPath` and `buildEntryPoint` only. Today the lockfile resolves 563 packages from `registry.npmjs.org` and there is no `.npmrc`, but an install through a company feed could rewrite `resolved` hosts before the installer commits. `ms app pack` stages output under `.ms/packed/`, which `.gitignore` does not list.

**What to do**

Add a release check that rejects any `resolved` host other than `registry.npmjs.org` and run `npm ci --dry-run` in `scripts/verify.sh`; add `.ms/packed/` to `.gitignore`. Scan the lockfile before the installer's commit and print an offending host. Do not claim a Node version for the platform build.

<a id="i39"></a>
### 39. The installers read human text from the CLI instead of structured output

Severity: Low. Likelihood: Possible.

**What the documentation says**

> "Output the result as a single JSON object (or NDJSON for streaming commands). Use this flag in scripts and CI."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: Global flags

> "It reports warnings for entries that don't resolve but proceeds with the ones that do. If no entries resolve, the command fails."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: ms app share

> "To get launch URLs without opening a browser, use `ms app play --no-browser` for live mode or `ms app play --mode preview --no-browser` for preview mode. Add `--json` for structured output."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: ms app info

**How it affects Mordecai**

Microsoft documents `--json` as the structured-output flag for scripts and documents no exit codes. The installers take the app URL from a regex over the text of `ms app play --no-browser` and `ms app share link create` (`install-windows.mjs` lines 116, 220 and 301-309; `install-mac.sh` lines 190 and 279-284), and the CLI changed 0.34 to 1.0 to 1.1 in two weeks.

**What to do**

Run `ms app play --no-browser --json` and `ms app share ... --json` once on a real install to learn the field names and read the URL and the unresolved recipients from JSON, keeping the text scrape as fallback.

<a id="i40"></a>
### 40. The CLI forces TLS 1.3 for Git, which can fail on some Git builds

Severity: Low. Likelihood: Possible.

**What the documentation says**

> "The CLI requires Git to use TLS 1.3, and the libcurl library that Git uses on macOS rejects an explicit TLS version setting."
>
> Source: [learn/copilot/managed-runtime/developer/apps/collaborate-on-app](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/collaborate-on-app), section: Troubleshooting > `ms app clone` fails on macOS because libcurl rejects the TLS 1.3 setting > Cause

> "Set the `GIT_SSL_VERSION` environment variable to an empty value. The empty value overrides the CLI's TLS 1.3 setting, so libcurl chooses a supported TLS version. Encryption and certificate validation stay on."
>
> Source: [learn/copilot/managed-runtime/developer/apps/collaborate-on-app](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/collaborate-on-app), section: Troubleshooting > Fix: Clear the TLS version setting on macOS

> "Don't remove it with `unset`, because Git uses the CLI's TLS 1.3 setting when the variable doesn't exist."
>
> Source: [learn/copilot/managed-runtime/developer/apps/collaborate-on-app](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/collaborate-on-app), section: Fix (continued)

> "TLS 1.3 is supported starting in Windows 11 and Windows Server 2022. Enabling TLS 1.3 on earlier versions of Windows is not a safe system configuration."
>
> Source: [learn/windows/win32/secauthn/protocols-in-tls-ssl--schannel-ssp-](https://learn.microsoft.com/en-us/windows/win32/secauthn/protocols-in-tls-ssl--schannel-ssp-), section: TLS protocol version support (Note)

**How it affects Mordecai**

`cmr-cli` sets `http.sslVersion=tlsv1.3` for its Git calls. Issue 18 on the Microsoft tracker documents `ms app clone` failing on macOS with the workaround of setting `GIT_SSL_VERSION` to empty; exposure of `ms app init` and the push is inferred, not documented.

**What to do**

Add a troubleshooting row for TLS errors during init or push on Mac with the workaround from issue 18, marked as taken from the tracker.

<a id="i41"></a>
### 41. CLI telemetry is on by default

Severity: Low. Likelihood: Possible.

**What the documentation says**

> "The CLI sends anonymized telemetry by default. Use these commands to control collection."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: Telemetry

> "Stop sending telemetry to the remote service. This option is the default when no flag is given."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: ms telemetry disable

**How it affects Mordecai**

Telemetry is controlled with `ms telemetry enable|disable [--remote] [--console]` and `ms telemetry status`, and remote is the default target. People on company PCs send CLI telemetry without being told; neither `INSTALL.md` nor the installers mention it.

**What to do**

Add a short `INSTALL.md` note: the CLI sends anonymized telemetry by default; `ms telemetry disable` turns it off and `ms telemetry status` shows the setting.

<a id="i42"></a>
### 42. The update line's request to GitHub fails quietly until IT changes the content security policy and the change propagates

Severity: Low. Likelihood: Possible.

**What the documentation says**

> "**`connect-src 'self'`** Your app can make network requests to its own origin, but external origins are blocked."
>
> Source: [learn/copilot/managed-runtime/developer/apps/content-security-policy](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/content-security-policy), section: The default policy

> "`form-action` | `'none'` | Prevent all form submissions, including to self. ... `img-src` | `'self' data:` | Allow images from own domain and data. ... `worker-src` | `'none'` | Disallow use of web workers or service workers."
>
> Source: [learn/copilot/managed-runtime/developer/apps/content-security-policy](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/content-security-policy), section: The default policy (table)

> "CSP changes are applied at the platform and can take several minutes to propagate. After a change, reload your app and recheck the browser console."
>
> Source: [learn/copilot/managed-runtime/developer/apps/content-security-policy](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/content-security-policy), section: How CSP applies to Copilot Managed Runtime apps

> "Allowing a connector doesn't require adding the connected service's address to the app's CSP allow list."
>
> Source: [learn/copilot/managed-runtime/managed-runtime-security-governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/managed-runtime-security-governance), section: App code runs within enforced boundaries

> "These restrictions apply to the entire app, including bundled third-party packages."
>
> Source: [learn/copilot/managed-runtime/managed-runtime-security-governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/managed-runtime-security-governance), section: Content Security Policy governs browser activity

**How it affects Mordecai**

The default policy is `connect-src 'self'`, `worker-src 'none'`, and only an administrator can change it; Microsoft says a change can take several minutes to propagate; connector calls pass through the host and need no entry. `src/lib/update-check.ts` line 108 fetches `api.github.com`, which the policy refuses until IT adds it; the check swallows every failure and caches a failed check for 24 hours (lines 134-136), so a late-propagating change can leave the update line silent for a day. `INSTALL.md` item 4 matches the CSP documentation otherwise.

**What to do**

In item 4, say the change can take several minutes and that Mordecai works without it. Optionally shorten the failed-check cache. Add a lint rule against new non-relative `fetch()`, `new Worker` and `blob:` image sources in `src/`.

<a id="i43"></a>
### 43. Government and China clouds are not covered, and the installers never pass `--cloud`

Severity: Low. Likelihood: Possible.

**What the documentation says**

> "All eligible tenants in commercial cloud automatically get Copilot Managed Runtime."
>
> Source: [learn/copilot/managed-runtime/developer/apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/), section: Copilot Managed Runtime availability

> "| Managed apps | No | No | No |"
>
> Source: [learn/power-platform/admin/power-platform-inventory](https://learn.microsoft.com/en-us/power-platform/admin/power-platform-inventory), section: Sovereign clouds > Resource type availability

> "Except for connectors, every **No** in this table means that resource type isn't available in that cloud today."
>
> Source: [learn/power-platform/admin/power-platform-inventory](https://learn.microsoft.com/en-us/power-platform/admin/power-platform-inventory), section: Sovereign clouds > Resource type availability

> "Power Platform inventory isn't currently available in 21Vianet (China) or air-gapped environments."
>
> Source: [learn/power-platform/admin/power-platform-inventory](https://learn.microsoft.com/en-us/power-platform/admin/power-platform-inventory), section: Sovereign clouds > Other sovereign clouds

> "`--cloud <cloud>` | | No | Cloud environment to target. Valid values are `public` (default), `usgov`, `usgovhigh`, `usgovdod`, and `china`."
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: Global flags

**How it affects Mordecai**

Microsoft says eligible tenants in the commercial cloud get the runtime automatically and documents `--cloud` values (`usgov`, `usgovhigh`, `usgovdod`, `china`) without saying apps work there; the Power Platform inventory table shows managed apps as "No" for GCC, GCC High and DoD. The installers authenticate against the public cloud, and a failure shows the "ask IT whether the runtime is on" message.

**What to do**

Add to "You need": a Microsoft 365 commercial-cloud tenant; support in government and China clouds is not documented. Do not add `--cloud` until Microsoft documents availability.

<a id="i44"></a>
### 44. Native add-ons in the CLI can be blocked by application control on managed PCs

Severity: Low. Likelihood: Possible.

**What the documentation says**

> "'dependencies':{'open':'11.0.0','esbuild':'0.28.1','@napi-rs/keyring':'2.1.0','@azure/msal-node-runtime':'0.20.6'}"
>
> Source: [registry.npmjs.org/@microsoft/cmr-cli/1.1.0](https://registry.npmjs.org/@microsoft/cmr-cli/1.1.0), section: dependencies (package metadata) (package code or registry data)

**How it affects Mordecai**

`cmr-cli` 1.1.0 depends on native or binary-bearing packages (esbuild, a keyring and the MSAL runtime). Microsoft does not document their behaviour under AppLocker, WDAC or `ignore-scripts`; this is an inference. The installer installs the CLI under `%LOCALAPPDATA%\MordecaiSetup` (`install-windows.mjs` lines 17 and 123).

**What to do**

Capture and show the CLI's launch and sign-in error output, and add an IT line to allow that folder if application control blocks it. Do not claim Microsoft documents this.

<a id="i45"></a>
### 45. Excel actions need write access to the workbook

Severity: Low. Likelihood: Possible.

**What the documentation says**

> "Write access to a file is required for all actions, otherwise Graph API would return `403 Forbidden` error."
>
> Source: [learn/connectors/excelonlinebusiness](https://learn.microsoft.com/en-us/connectors/excelonlinebusiness/), section: General known issues and limitations

> "An Excel file may be locked for an update or delete up to 6 minutes since the last use of the connector."
>
> Source: [learn/connectors/excelonlinebusiness](https://learn.microsoft.com/en-us/connectors/excelonlinebusiness/), section: General known issues and limitations

> "Simultaneous file modifications made by other connectors, or manual edits are not supported."
>
> Source: [learn/connectors/excelonlinebusiness](https://learn.microsoft.com/en-us/connectors/excelonlinebusiness/), section: General known issues and limitations

> "The connector doesn't support using OData parameters for tables that contain hidden columns."
>
> Source: [learn/connectors/excelonlinebusiness](https://learn.microsoft.com/en-us/connectors/excelonlinebusiness/), section: General known issues and limitations

**How it affects Mordecai**

All Excel Online (Business) actions need write access to the file; files are capped at 25 MB and can stay locked for up to 6 minutes after the last connector use. Only the optional Boss Room workbook source is affected: a manager with read-only access gets a 403 from `checkWorkbook` and `excelRows`.

**What to do**

In `INSTALL.md` line 178, say the person connecting Excel needs edit access to the Forms workbook, usually the form owner. Change the 403 message to ask for edit access.

<a id="i46"></a>
### 46. A send that times out may still have been sent

Severity: Low. Likelihood: Possible.

**What the documentation says**

> "The 504 (gateway timeout) status code returned doesn't imply the underlying action was unsuccessful. Due to default retry policy (if applied), the same action can be executed multiple times. For example, if the Send an email action results in a 504 response, and it retries the request, then duplicate emails are possible."
>
> Source: [learn/connectors/office365](https://learn.microsoft.com/en-us/connectors/office365/), section: Connector timeouts detail

> "Send an email (V2) does not return message id | Send an email (V2) | There is no way to get the messageid when sending a message."
>
> Source: [learn/connectors/office365](https://learn.microsoft.com/en-us/connectors/office365/), section: Known issues and limitations with actions

**How it affects Mordecai**

Microsoft documents that a 504 from the Outlook connector does not mean the action failed, that duplicates are possible with "Send an email", and that "Send an email (V2)" returns no message id. `sendEmail` rethrows any failure, and `share-actions.tsx` shows "Couldn't load data from Outlook. Try again.", which is also the wrong wording for a send and invites a duplicate.

**What to do**

For status 504 or a timeout, show send-specific wording that tells the manager to check Sent Items before retrying.

<a id="i47"></a>
### 47. 'No manager found' is not a 404 in the Users connector's documentation

Severity: Low. Likelihood: Possible.

**What the documentation says**

> "Get manager (V2)action returns 'No manager found for the specified user'. This happens when the user does not have a manager configured in Microsoft Entra ID."
>
> Source: [learn/connectors/office365users](https://learn.microsoft.com/en-us/connectors/office365users/), section: Known Issues and Limitations (item 4)

> "Get direct reports (V2), Get manager (V2), Get my profile (V2) and Get user profile (V2) actions may fail with `403 Forbidden` error if some of the fields that are selected by default as stated above are blocked by your tenant policies. Please contact your tenant admin to allowlist the fields or try specifying `Select fields`parameter explicitly."
>
> Source: [learn/connectors/office365users](https://learn.microsoft.com/en-us/connectors/office365users/), section: Known Issues and Limitations, item 7

**How it affects Mordecai**

The Office 365 Users page lists a known issue: "Get manager (V2)" returns "No manager found for the specified user" when the person has no manager in Entra ID; no HTTP status is given. `fetchManager` returns null only on 404 and rethrows anything else, so the manager query can error for a top-level person with no reports. The default-field 403 known issue does not apply because `PROFILE_FIELDS` is passed.

**What to do**

Make `fetchManager` also return null when the message contains "No manager found" (case-insensitive), after capturing the real result shape. Add a comment above `PROFILE_FIELDS` citing the connector's known issues.

<a id="i48"></a>
### 48. The OneDrive workbook must be in the signing-in person's own OneDrive

Severity: Low. Likelihood: Possible.

**What the documentation says**

> "Accessing shared files across tenant hostname boundaries is not supported. Example: a user in contoso-my.sharepoint.com cannot access a file in microsoft-my.sharepoint.com"
>
> Source: [learn/connectors/onedriveforbusiness](https://learn.microsoft.com/en-us/connectors/onedriveforbusiness/), section: Known Issues and Limitations

> "Cross-drive functionality is not supported in the OneDrive for Business connector. The connector can only operate on the account used to make the connection to the connector and on data owned by that account. That limitation includes files and folders added with Add to Onedrive / Add shortcut."
>
> Source: [learn/connectors/onedriveforbusiness](https://learn.microsoft.com/en-us/connectors/onedriveforbusiness/), section: Known Issues and Limitations

> "It affects Power Platform canvas apps and Power Automate flows."
>
> Source: [learn/power-platform/admin/cross-tenant-restrictions](https://learn.microsoft.com/en-us/power-platform/admin/cross-tenant-restrictions), section: Restrict cross-tenant inbound and outbound access (intro)

**How it affects Mordecai**

The OneDrive connector page lists three limits: sharing across tenant hostname boundaries, multi-geo and cross-drive functionality (own account's data only, shortcuts included) are not supported. `findWorkbook` resolves files by path in the signed-in person's own OneDrive, so a workbook in someone else's OneDrive, a shortcut or another geo is not found.

**What to do**

State in `INSTALL.md` that the vote workbook must be in the signing-in person's own OneDrive and use SharePoint for shared or other-geo data.

<a id="i49"></a>
### 49. A future release that adds a connector or action needs a further IT step

Severity: Low. Likelihood: Possible.

**What the documentation says**

> "Default-deny posture: All connectors and actions are blocked unless explicitly allowed. New connectors added to the platform are automatically blocked."
>
> Source: [learn/power-platform/admin/advanced-connector-policies](https://learn.microsoft.com/en-us/power-platform/admin/advanced-connector-policies), section: Advanced connector policies (Key principles of advanced connector policies)

> "If you configure the allowed actions on a given connector, then no new actions, triggers, or internal actions are allowed."
>
> Source: [learn/power-platform/admin/advanced-connector-policies](https://learn.microsoft.com/en-us/power-platform/admin/advanced-connector-policies), section: Easier management experience

> "When you allow only specific actions on a connector, ACP blocks every internal action that you don't allow, including internal actions that the publisher adds later."
>
> Source: [learn/power-platform/admin/advanced-connector-policies](https://learn.microsoft.com/en-us/power-platform/admin/advanced-connector-policies), section: Internal actions > Govern internal actions

**How it affects Mordecai**

Advanced connector policies are a default-deny allow list: new connectors are blocked, and when only specific actions are allowed, no new action is. Release 1.13.2 keeps the same seven connectors, so it adds no new block.

**What to do**

State in `INSTALL.md` that IT must allow connectors and specific actions, and list new connectors or actions in `src/lib/versions.ts` for any release that adds them.

<a id="i50"></a>
### 50. Secret scanning can reject the first push

Severity: Low. Likelihood: Unlikely.

**What the documentation says**

> "If the scan finds a credential, the platform rejects the update to that branch."
>
> Source: [learn/copilot/managed-runtime/developer/apps/secret-scanning](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/secret-scanning), section: Intro

> "! [remote rejected] main -> main (SecretsScan: <credential type> (<pattern ID>) detected in src/settings.json:12)"
>
> Source: [learn/copilot/managed-runtime/developer/apps/secret-scanning](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/secret-scanning), section: Understand the rejection message

> "Rejection messages are limited to 200 characters and list every check that failed."
>
> Source: [learn/copilot/managed-runtime/developer/apps/secret-scanning](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/secret-scanning), section: Troubleshoot secret scanning rejections

> "The platform rejects every push to the branch until you fix the file, even pushes with no findings."
>
> Source: [learn/copilot/managed-runtime/developer/apps/secret-scanning](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/secret-scanning), section: Troubleshoot secret scanning rejections

**How it affects Mordecai**

With platform-managed Git the platform scans files a push adds or changes and rejects a branch update on a finding (message capped at 200 characters); an invalid `.grs/secrets-allowlist.json` rejects every push; exceptions are exact pattern id plus one file path, no wildcards. The scan does not apply to an external GitHub repository. The installers push the whole release tree in one push (`install-windows.mjs` lines 207-215), including `.claude/skills/wizard/template.sh` lines 214-217, which names `STRIPE_SECRET_KEY` but holds no value.

**What to do**

Add a troubleshooting row naming `SecretsScan` and telling the person to send the printed "remote rejected" line to the maintainer. Keep credential-shaped strings out of fixtures and docs, and consider leaving `.claude/` out of the release zip.

<a id="i51"></a>
### 51. Node 24.11.0 and Git 2.27.0 are the documented floors; the installers check less

Severity: Low. Likelihood: Unlikely.

**What the documentation says**

> "[Node.js](https://nodejs.org/) (LTS version) >= v24.11.0."
>
> Source: [learn/copilot/managed-runtime/developer/apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/), section: Prerequisites > Install the following developer tools

> "[Git](https://git-scm.com/) >= v2.27.0."
>
> Source: [learn/copilot/managed-runtime/developer/apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/), section: Prerequisites > Install the following developer tools

> "{ git: '>=2.27.0', node: '>=24.11.0' }"
>
> Source: [www.npmjs.com/package/@microsoft/cmr-cli](https://www.npmjs.com/package/@microsoft/cmr-cli), section: package.json engines (read via `npm view @microsoft/cmr-cli engines`; npmjs.com itself returned 403) (package code or registry data)

> "'engines':{'git':'>=2.27.0','node':'>=24.11.0'}"
>
> Source: [registry.npmjs.org/@microsoft/cmr-cli/1.1.0](https://registry.npmjs.org/@microsoft/cmr-cli/1.1.0), section: package.json (registry metadata) (package code or registry data)

> "Node.js (LTS version)."
>
> Source: [learn/copilot/managed-runtime/developer/apps/quickstart-managed-apps-cli](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/quickstart-managed-apps-cli), section: Prerequisites

**How it affects Mordecai**

Learn lists Node.js (LTS) >= 24.11.0 and Git >= 2.27.0; `cmr-cli` 1.1.0 declares the same Node range. The installers check the Node major only and Git only for existence (`install-mac.sh`; `INSTALL.md` line 102 says "version 24 or newer"), so Node 24.0 to 24.10 is accepted.

**What to do**

Tighten the Node check to >= 24.11.0 and add a Git version check; update `INSTALL.md` line 102.

<a id="i52"></a>
### 52. The Forms connector's contract is thin

Severity: Low. Likelihood: Unlikely.

**What the documentation says**

> "Form Id | form\_id | True | string | Unique identifier of the form"
>
> Source: [learn/connectors/microsoftforms](https://learn.microsoft.com/en-us/connectors/microsoftforms/), section: Get form details > Parameters

> "Response Id | value.resourceData.responseId | integer | Unique identifier of the response. Use with 'Get response details' action to fetch the content of the form response."
>
> Source: [learn/connectors/microsoftforms](https://learn.microsoft.com/en-us/connectors/microsoftforms/), section: Definitions > WebhookPayload

> "The connector only works with organizational accounts."
>
> Source: [learn/connectors/microsoftforms](https://learn.microsoft.com/en-us/connectors/microsoftforms/), section: Known issues and limitations

**How it affects Mordecai**

The Forms connector page lists only `form_id` for "Get form details" and describes a response id only as a "Unique identifier of the response"; it documents no list-responses action and no promise that response numbers are consecutive. `scanNew` in `src/lib/vote-source.ts` already looks up to four numbers past a miss and records gaps.

**What to do**

Make `formDetails` retry without `$select` on a non-access error (only title and status are used), keep the Excel workbook source as fallback. The correct Learn page is the Microsoft Forms connector page; the `formsforbusiness` path returned 404.

<a id="i53"></a>
### 53. Per-connection throttling applies to bursts

Severity: Low. Likelihood: Unlikely.

**What the documentation says**

> "API calls per connection | 100 | 60 seconds"
>
> Source: [learn/connectors/onedriveforbusiness](https://learn.microsoft.com/en-us/connectors/onedriveforbusiness/), section: Throttling Limits

> "If throttling is occurring, it is suggested to add explicit delays around the connector action."
>
> Source: [learn/connectors/excelonlinebusiness](https://learn.microsoft.com/en-us/connectors/excelonlinebusiness/), section: Common errors > 429 Too many requests

> "API calls per connection | 300 | 60 seconds"
>
> Source: [learn/connectors/office365](https://learn.microsoft.com/en-us/connectors/office365/), section: Throttling Limits

**How it affects Mordecai**

Microsoft documents per-connection limits per 60 seconds (OneDrive 100, Excel 100, Outlook 300) and says the 429 limit varies. `src/lib/query-client.ts` retries 429 with jittered backoff for reads; badge photo reads are one OneDrive call per distinct photo and are cached for the session, so a 100-call burst needs many distinct uploads. A throttled save through `mutateFile` is not retried.

**What to do**

Reuse `isTransient` and `retryDelay` from `query-client.ts` to retry a throttled save once or twice.

<a id="i54"></a>
### 54. Managed Environment requirement and the unmanaged developer environment shutdown

Severity: Low. Likelihood: Unlikely.

**What the documentation says**

> "The environment where you deploy apps built with Copilot Managed Runtime must be a Managed Environment."
>
> Source: [learn/copilot/managed-runtime/admin/apps/security-compliance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/security-compliance), section: Prerequisites

> "Existing unmanaged developer environments are suspended starting December 15, 2026 and deleted starting January 15, 2027."
>
> Source: [learn/power-platform/important-changes-coming](https://learn.microsoft.com/en-us/power-platform/important-changes-coming), section: Deprecation of unmanaged developer environments and the Power Apps Developer Plan

> "Developer environments that are managed environments aren't affected. This exception includes the personal developer environments that environment routing creates, which are managed by default."
>
> Source: [learn/power-platform/important-changes-coming](https://learn.microsoft.com/en-us/power-platform/important-changes-coming), section: Deprecation of unmanaged developer environments and the Power Apps Developer Plan (exemptions)

**How it affects Mordecai**

Apps on this runtime must be deployed to a Managed Environment. Unmanaged developer environments are suspended from 2026-12-15 and deleted from 2027-01-15; managed developer environments, including routed personal environments, are exempt, so a deployed Mordecai is not lost. The risk is the install path: "your own developer environment" can point to an unmanaged one.

**What to do**

Reword step 3 and the installer prompt: the environment must be a Managed Environment, and IT supplies an environment id if the person's personal environment is not managed.

<a id="i55"></a>
### 55. The sandbox's attributes are not listed, so storage, downloads and clipboard are untested assumptions

Severity: Low. Likelihood: Unlikely.

**What the documentation says**

> "Copilot Managed Runtime uses a platform-managed service worker for app loading and secure access to platform services. Browsers allow only one service worker to control a page, so custom service workers that take control of the app aren't currently supported and can cause loading or connectivity failures."
>
> Source: [learn/copilot/managed-runtime/developer/apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/), section: Limitations

> "App code runs inside a sandboxed iframe within the managed host. This setup separates the app code from the surrounding host and keeps host-managed authentication tokens out of the app code's reach."
>
> Source: [learn/copilot/managed-runtime/managed-runtime-security-governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/managed-runtime-security-governance), section: App code runs within enforced boundaries

> "The app remains ordinary web code inside a sandboxed iframe. It must not assume it is the top-level window."
>
> Source: [learn/copilot/managed-runtime/partner-integration/architecture](https://learn.microsoft.com/en-us/copilot/managed-runtime/partner-integration/architecture), section: Copilot Managed Runtime app host

> "worker-src | 'none' | Disallow use of web workers or service workers."
>
> Source: [learn/copilot/managed-runtime/developer/apps/content-security-policy](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/content-security-policy), section: The default policy

**How it affects Mordecai**

Microsoft says custom service workers are unsupported and the app runs in a sandboxed iframe; no fetched page lists the sandbox attributes or the rules for storage, cookies, downloads, popups and clipboard. Mordecai registers no service worker or Worker, and already wraps storage (`update-check.ts` lines 45-50, `disclosure.ts`, `store.ts`), clipboard (`copy-text.ts`) and downloads (`save-file.ts`) in failure-tolerant code.

**What to do**

Test PDF, calendar-file and copy paths in the published player, not only locally. Do not add a service worker or a web manifest. Ask on the tracker for the sandbox attribute list.

<a id="i56"></a>
### 56. Preview status: behaviour can change between Mordecai releases

Severity: Info. Likelihood: Certain.

**What the documentation says**

> "Microsoft Copilot Managed Runtime CLI Command Reference (Preview)"
>
> Source: [learn/copilot/managed-runtime/developer/apps/ms-cli-command-reference](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference), section: Page title (H1)

> "Manage security and compliance for Microsoft Copilot Managed Runtime (preview)"
>
> Source: [learn/copilot/managed-runtime/admin/apps/security-compliance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/security-compliance), section: Page title (H1)

> "Build, Preview, and Deploy Copilot Managed Runtime Apps (Preview)"
>
> Source: [learn/copilot/managed-runtime/developer/apps/dev-inner-loop](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/dev-inner-loop), section: Page title (H1)

**How it affects Mordecai**

The CLI reference, security-compliance and dev-inner-loop pages carry preview status, and the rename in November 2026 shows how fast it moves. `INSTALL.md` line 7 mentions preview without saying what it means for a company.

**What to do**

Add one sentence: preview behaviour can change, and updating Mordecai or the CLI may be needed. Treat quotas, regions and browser support as unknown.

## Checked and fine

- INSTALL.md item 4 (add `https://api.github.com` to `connect-src`) matches the content security policy page: the default is own-domain only, and an administrator owns the policy. Source: [learn/copilot/managed-runtime/developer/apps/content-security-policy](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/content-security-policy), "Allow network requests (AJAX/fetch/WebSocket) from own domain; no external connections."
- The other six Mordecai connectors are on the default 19-connector allow list (SharePoint, OneDrive for Business, Office 365 Outlook, Office 365 Users, Microsoft Forms, Excel Online (Business)); only Copilot Studio is missing (issue 3). Source: [learn/copilot/managed-runtime/admin/apps/governance](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/governance), section "Connectors and MCP servers".
- `ms.config.json` with `"version": "0.0"` is what Microsoft's schema requires, and the `cmr-cli` 1.1.0 schema accepts it ("version": { "type": "string", "const": "0.0" } in [the public schema](https://github.com/microsoft/Copilot-Managed-Runtime/blob/main/schemas/ms.config.schema.json); package code: `version:b.enum([eg,"0.0"])` in the `cmr-cli` 1.1.0 tarball). The committed file is fine.
- The telemetry import survives the rename: `@microsoft/cmr-apps` 1.1.0 exports `initializeLogger` and the `Metric` and `NetworkRequestMetric` types from `./telemetry`, and the network metric still carries `url` and `statusCode` (package code: [cmr-apps-1.1.0.tgz](https://registry.npmjs.org/@microsoft/cmr-apps/-/cmr-apps-1.1.0.tgz), `package/dist/telemetry/index.d.ts`). The move for `connector-policy-monitor.ts` is a path swap (issue 1). The SDK has no 442 or data-policy handling of its own.
- The monitor-apps Learn page imports `setConfig` from the package root, which contradicts the package README and the 1.1.0 export map (subpaths only). Do not copy that sample; this is a documentation error, not a Mordecai issue.
- Mordecai registers no service worker, Worker or web manifest and loads no remote images, so the platform's own service worker and the default `worker-src 'none'` and `img-src 'self' data:` policy do not conflict. Source: [learn/copilot/managed-runtime/developer/apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/), section "Limitations": "Copilot Managed Runtime uses a platform-managed service worker for app loading and secure access to platform services."
- The Users connector's default-field 403 (known issues item 7) does not apply: `PROFILE_FIELDS` is passed to `MyProfile_V2`, `Manager_V2` and `DirectReports_V2`. Source: [learn/connectors/office365users](https://learn.microsoft.com/en-us/connectors/office365users/), "Known Issues and Limitations, item 7". Guest limits on `SearchUserV2` are by design (item 10).
- `npm run build` is `vite build` with no `tsc`, unlike Microsoft's template (`"build": "tsc -b && vite build"`, [templates/vite8/package.json](https://github.com/microsoft/Copilot-Managed-Runtime/blob/main/templates/vite8/package.json)). That is fine because `scripts/verify.sh` runs the typecheck as the first step of the commit gate; adding `tsc` to the installer's build would only add a failure point on managers' machines.
- The CLI's telemetry host family is covered by Microsoft's own Microsoft 365 endpoint list: the 1.1.0 package (package code) references `*.events.data.microsoft.com`, which [learn/microsoft-365/enterprise/urls-and-ip-address-ranges](https://learn.microsoft.com/en-us/microsoft-365/enterprise/urls-and-ip-address-ranges?view=o365-worldwide) lists as ID 69 (Default, Required, TCP 443).
- The old Learn URLs under `/microsoft-365/managed-apps/...` (including the command-reference link in the task's known docs) redirect to the current `/copilot/managed-runtime/...` pages, so existing links keep working.
- Optional peer dependencies of `@microsoft/cmr-apps` (the `rayfin` packages) are irrelevant to Mordecai. Source: registry metadata, [registry.npmjs.org/@microsoft/cmr-apps](https://registry.npmjs.org/@microsoft/cmr-apps) (package metadata).
- The old packages (`managed-apps`, `managed-apps-cli`, `managed-apps-common`) carry no npm `deprecated` flag on any version, and their latest releases are dated 2026-11-03. So npm itself gives no warning to a person who installs them (issues 20 and 9). Source: [registry.npmjs.org/@microsoft%2fmanaged-apps-cli](https://registry.npmjs.org/@microsoft%2fmanaged-apps-cli) (registry data).
- Unmanaged developer environments are suspended from 2026-12-15 and deleted from 2027-01-15, but a deployed Mordecai in a managed environment is not affected (issue 54).
- Dropped in verification: a licensing finding that cited the managed-runtime-security-governance page. That page has no licensing text, so the citation failed; the topic stays as issue 2 on the correct pages ([licensing-credits](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/licensing-credits) and [licensing-faq](https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/licensing-faq)).
- Dropped in verification: "the Learn Microsoft 365 endpoints page says Last updated 10/30/2026 while the web service reports version 2026113000". Both values are real, but INSTALL.md contains no host or endpoint list, so a lagging page does not affect Mordecai.

## Could not verify

**Pages that could not be fetched or were not found**

- `https://www.npmjs.com/package/@microsoft/cmr-cli` and `.../cmr-apps` returned HTTP 403. Registry JSON and the published tarballs were used instead and are labelled "package code" or "registry data".
- `learn.microsoft.com/en-us/copilot/managed-runtime/developer/architecture` returned 404 (the page at `/copilot/managed-runtime/architecture` was read). `.../developer/apps/troubleshoot` returned 404 and no CMR troubleshooting page exists; the search found only the `msagent` CLI page, a different tool.
- `learn.microsoft.com/en-us/connectors/formsforbusiness/` returned 404 (the correct `connectors/microsoftforms/` page was read).
- Git Credential Manager `docs/network.md` returned 404 (`netconfig.md` was read). The Git `git-config` page never showed its `http.sslVersion`, `http.sslBackend` and `http.sslCAInfo` entries when fetched in parts, and the Git for Windows FAQ pages moved or held no certificate or proxy entries, so nothing is quoted from them.
- The GitHub issues list for `microsoft/Copilot-Managed-Runtime` showed only issues 46 to 58 plus search hits; issues 16, 18, 19, 28, 29, 40, 46, 47, 49, 50, 55 and 56 were read in full, the rest of 1 to 45 were not. The plugin folder `plugins/copilot-managed-runtime` returned only a partial listing.
- Not read by any research pass: `developer/apps/deploy-managed-apps-github-actions`, `admin/apps/alerts`, `admin/apps/configure-lovable`, `guidance/admin-playbook/before-start`, the environment-groups and `managed-environment-data-policies` pages, `dlp-combined-effect-multiple-policies`, the Power Platform admin center page for the CLI-creation setting, and the docs link in the npm README (`go.microsoft.com/fwlink/?LinkId=2369054`).
- No primary page was found, after targeted searches, for: a migration guide from `managed-apps` to `cmr-apps`; a support or end-of-life window for the old packages; a host compatibility matrix; release notes or a what's-new page for the CLI (no changelog ships in any `@microsoft/cmr-*` or `managed-apps-*` package, so version dates come from the registry); app-count, build-size or file-count quotas; repository size limits; iframe sandbox attributes and storage, cookie, download and clipboard rules; the HTTP status of a runtime policy block (442 is not on any Microsoft page); a CMR-specific Conditional Access target resource; a CMR network allow list; proxy or CA settings for the `ms` CLI; the platform Git host; supported browsers and clients; region and data residency of CLI-built apps; and an availability statement for GCC, GCC High and DoD other than the Power Platform inventory table.

**Open questions that only a test or Microsoft can settle**

- What exit code and message `ms app add data-source` gives when a connector is partly or fully blocked, and what the CLI prints when app creation is off for the maker.
- Whether the host still serves apps built on the old SDK, whether an in-place move to `cmr-apps` keeps the same play URL (inferred, untested), and whether the old CLI's `/appframework/...` routes are still served.
- Whether the Microsoft Copilot Studio virtual connector in the governance pages is the same thing as `shared_microsoftcopilotstudio`.
- What the platform build runs (install command, lockfile choice when both exist, Node version, registry), and how it behaves with a company feed.
- Whether a `$top` above 256 is honoured for Excel rows and Outlook calendar events.
- Whether the 20-operation grace for uncovered people is per app, per session or per month, and when it resets; whether other managers' launches count as activity in a personal environment with Dataverse.
- Whether the Git Credential Manager gap on Mac also affects Apple's bundled Git, and whether Conditional Access applies to `ms auth login`.
- Whether a release that adds or changes a connector prompts for consent again.

## Sources

Every page read by the research passes, plus every address cited in a quote above. A page listed under "Could not verify" as unreachable is not listed here.

**Microsoft Learn**

- https://learn.microsoft.com/en-us/azure/devops/artifacts/concepts/upstream-sources
- https://learn.microsoft.com/en-us/azure/devops/artifacts/npm/upstream-sources
- https://learn.microsoft.com/en-us/connectors/common/known-issues
- https://learn.microsoft.com/en-us/connectors/common/outbound-ip-addresses
- https://learn.microsoft.com/en-us/connectors/connector-reference/connector-reference-standard-connectors
- https://learn.microsoft.com/en-us/connectors/excelonlinebusiness/
- https://learn.microsoft.com/en-us/connectors/microsoftcopilotstudio/
- https://learn.microsoft.com/en-us/connectors/microsoftforms/
- https://learn.microsoft.com/en-us/connectors/office365/
- https://learn.microsoft.com/en-us/connectors/office365users/
- https://learn.microsoft.com/en-us/connectors/onedriveforbusiness/
- https://learn.microsoft.com/en-us/connectors/powervirtualagents/
- https://learn.microsoft.com/en-us/connectors/sharepointonline/
- https://learn.microsoft.com/en-us/copilot/managed-runtime/
- https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/
- https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/configure-lovable
- https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/faq-about-apps
- https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/governance
- https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/inventory
- https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/licensing-credits
- https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/licensing-faq
- https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/personal-environments-lifecycle-copilot-managed-runtime
- https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/reassign-app-owners
- https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/roles-responsibilities
- https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/security-compliance
- https://learn.microsoft.com/en-us/copilot/managed-runtime/admin/apps/visibility-monitoring
- https://learn.microsoft.com/en-us/copilot/managed-runtime/architecture
- https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/agents/cli/troubleshoot
- https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/
- https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/collaborate-on-app
- https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/configure-app-settings
- https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/connect-to-data
- https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/content-security-policy
- https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/deploy-managed-apps-github-actions
- https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/dev-inner-loop
- https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/github-integration
- https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/monitor-apps
- https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/ms-cli-command-reference
- https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/quickstart-github-copilot
- https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/quickstart-managed-apps-cli
- https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/secret-scanning
- https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/share-app
- https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/shared-connections
- https://learn.microsoft.com/en-us/copilot/managed-runtime/guidance/admin-playbook/day-zero
- https://learn.microsoft.com/en-us/copilot/managed-runtime/guidance/admin-playbook/review-defaults
- https://learn.microsoft.com/en-us/copilot/managed-runtime/managed-runtime-security-governance
- https://learn.microsoft.com/en-us/copilot/managed-runtime/overview
- https://learn.microsoft.com/en-us/copilot/managed-runtime/partner-integration/architecture
- https://learn.microsoft.com/en-us/copilot/managed-runtime/partner-integration/initialize-app
- https://learn.microsoft.com/en-us/copilot/managed-runtime/partner-integration/prerequisites
- https://learn.microsoft.com/en-us/copilot/managed-runtime/partner-integration/share-run-apps
- https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-conditional-access-conditions
- https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-conditional-access-grant
- https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-all-users-device-compliance
- https://learn.microsoft.com/en-us/microsoft-365/admin/manage/apps/
- https://learn.microsoft.com/en-us/microsoft-365/admin/manage/apps/licensing-faq
- https://learn.microsoft.com/en-us/microsoft-365/admin/manage/apps/personal-environments-lifecycle-copilot-managed-runtime
- https://learn.microsoft.com/en-us/microsoft-365/copilot-managed-runtime/developer/apps/
- https://learn.microsoft.com/en-us/microsoft-365/copilot-managed-runtime/managed-runtime-security-governance
- https://learn.microsoft.com/en-us/microsoft-365/copilot-managed-runtime/overview
- https://learn.microsoft.com/en-us/microsoft-365/enterprise/cloud-microsoft-domain
- https://learn.microsoft.com/en-us/microsoft-365/enterprise/m365-dr-workload-copilot
- https://learn.microsoft.com/en-us/microsoft-365/enterprise/microsoft-365-network-connectivity-principles
- https://learn.microsoft.com/en-us/microsoft-365/enterprise/network-intermediation
- https://learn.microsoft.com/en-us/microsoft-365/enterprise/urls-and-ip-address-ranges
- https://learn.microsoft.com/en-us/microsoft-365/managed-apps/developer/ms-cli-command-reference
- https://learn.microsoft.com/en-us/microsoft-365/managed-apps/developer/share-app
- https://learn.microsoft.com/en-us/microsoft-copilot-studio/admin-data-loss-prevention
- https://learn.microsoft.com/en-us/microsoft-copilot-studio/admin-dlp-troubleshooting
- https://learn.microsoft.com/en-us/microsoft-copilot-studio/admin-share-bots
- https://learn.microsoft.com/en-us/microsoft-copilot-studio/analytics-agent-evaluation-automate-tools
- https://learn.microsoft.com/en-us/microsoft-copilot-studio/configuration-end-user-authentication
- https://learn.microsoft.com/en-us/microsoft-copilot-studio/geo-data-residency-build-apps
- https://learn.microsoft.com/en-us/microsoft-copilot-studio/publication-integrate-web-or-native-app-m365-agents-sdk
- https://learn.microsoft.com/en-us/microsoft-copilot-studio/requirements-messages-management
- https://learn.microsoft.com/en-us/power-apps/developer/code-apps/how-to/connect-to-copilot-studio
- https://learn.microsoft.com/en-us/power-apps/developer/code-apps/reference/cli
- https://learn.microsoft.com/en-us/power-apps/limits-and-config
- https://learn.microsoft.com/en-us/power-apps/maker/canvas-apps/add-manage-connections
- https://learn.microsoft.com/en-us/power-automate/call-copilot-studio-agent
- https://learn.microsoft.com/en-us/power-automate/error-reference
- https://learn.microsoft.com/en-us/power-platform/admin/advanced-connector-policies
- https://learn.microsoft.com/en-us/power-platform/admin/api-request-limits-allocations
- https://learn.microsoft.com/en-us/power-platform/admin/apps-to-allow
- https://learn.microsoft.com/en-us/power-platform/admin/connector-action-control
- https://learn.microsoft.com/en-us/power-platform/admin/connector-endpoint-filtering
- https://learn.microsoft.com/en-us/power-platform/admin/control-user-access
- https://learn.microsoft.com/en-us/power-platform/admin/cross-tenant-restrictions
- https://learn.microsoft.com/en-us/power-platform/admin/default-environment-routing-copilot-managed-runtime
- https://learn.microsoft.com/en-us/power-platform/admin/dlp-connector-classification
- https://learn.microsoft.com/en-us/power-platform/admin/dlp-impact-policies-apps-flows
- https://learn.microsoft.com/en-us/power-platform/admin/managed-environment-overview
- https://learn.microsoft.com/en-us/power-platform/admin/online-requirements
- https://learn.microsoft.com/en-us/power-platform/admin/personal-environments-overview
- https://learn.microsoft.com/en-us/power-platform/admin/power-platform-inventory
- https://learn.microsoft.com/en-us/power-platform/admin/prevent-data-loss
- https://learn.microsoft.com/en-us/power-platform/admin/programmability-authentication-v2
- https://learn.microsoft.com/en-us/power-platform/admin/security/connect-data-sources
- https://learn.microsoft.com/en-us/power-platform/admin/wp-data-loss-prevention
- https://learn.microsoft.com/en-us/power-platform/important-changes-coming
- https://learn.microsoft.com/en-us/powerapps/maker/canvas-apps/limits-and-config
- https://learn.microsoft.com/en-us/troubleshoot/entra/entra-id/governance/verify-first-party-apps-sign-in
- https://learn.microsoft.com/en-us/windows/win32/secauthn/protocols-in-tls-ssl--schannel-ssp-

**Microsoft GitHub repositories** (`microsoft/Copilot-Managed-Runtime`: README, issues 16, 18, 19, 28, 29, 40, 46, 47, 49, 50, 55, 56, `templates/vite8`, `schemas/`, plugin skill files, `SUPPORT.md`; `microsoft/managed-apps`: README and discussion 63; PowerAppsCodeApps Dataverse sample README)

- https://github.com/microsoft/Copilot-Managed-Runtime
- https://github.com/microsoft/Copilot-Managed-Runtime/blob/main/github-actions/ms-app-pack/action.yml
- https://github.com/microsoft/Copilot-Managed-Runtime/blob/main/plugins/copilot-managed-runtime/shared/development-standards.md
- https://github.com/microsoft/Copilot-Managed-Runtime/blob/main/plugins/copilot-managed-runtime/skills/init-app/SKILL.md
- https://github.com/microsoft/Copilot-Managed-Runtime/blob/main/schemas/ms.config.schema.json
- https://github.com/microsoft/Copilot-Managed-Runtime/blob/main/templates/vite8/.gitignore
- https://github.com/microsoft/Copilot-Managed-Runtime/blob/main/templates/vite8/package.json
- https://github.com/microsoft/Copilot-Managed-Runtime/issues
- https://github.com/microsoft/Copilot-Managed-Runtime/issues/18
- https://github.com/microsoft/Copilot-Managed-Runtime/issues/19
- https://github.com/microsoft/Copilot-Managed-Runtime/issues/28
- https://github.com/microsoft/Copilot-Managed-Runtime/issues/29
- https://github.com/microsoft/Copilot-Managed-Runtime/issues/40
- https://github.com/microsoft/Copilot-Managed-Runtime/issues/46
- https://github.com/microsoft/Copilot-Managed-Runtime/issues/49
- https://github.com/microsoft/Copilot-Managed-Runtime/issues/50
- https://github.com/microsoft/Copilot-Managed-Runtime/issues/55
- https://github.com/microsoft/PowerAppsCodeApps/blob/main/samples/DataverseConnector/README.md
- https://github.com/microsoft/managed-apps
- https://github.com/microsoft/managed-apps/blob/main/SUPPORT.md
- https://github.com/microsoft/managed-apps/discussions/63
- https://raw.githubusercontent.com/microsoft/Copilot-Managed-Runtime/main/schemas/ms.config.schema.json

**npm registry data and package code** (package code is not a Microsoft statement)

- https://cdn.jsdelivr.net/npm/@microsoft/cmr-apps-common@1.1.0/dist/config/V0/Schema.js
- https://docs.npmjs.com/cli/v11/using-npm/config
- https://registry.npmjs.org/@microsoft%2fcmr-apps
- https://registry.npmjs.org/@microsoft%2fmanaged-apps
- https://registry.npmjs.org/@microsoft%2fmanaged-apps-cli
- https://registry.npmjs.org/@microsoft%2fmanaged-apps-common
- https://registry.npmjs.org/@microsoft%2fmanaged-apps-vite-plugin
- https://registry.npmjs.org/@microsoft/cmr-apps
- https://registry.npmjs.org/@microsoft/cmr-apps-common/-/cmr-apps-common-1.1.0.tgz
- https://registry.npmjs.org/@microsoft/cmr-apps/-/cmr-apps-1.1.0.tgz
- https://registry.npmjs.org/@microsoft/cmr-apps/1.1.0
- https://registry.npmjs.org/@microsoft/cmr-cli
- https://registry.npmjs.org/@microsoft/cmr-cli/-/cmr-cli-1.1.0.tgz
- https://registry.npmjs.org/@microsoft/cmr-cli/1.1.0
- https://registry.npmjs.org/@microsoft/cmr-cli/latest
- https://registry.npmjs.org/@microsoft/managed-apps
- https://registry.npmjs.org/@microsoft/managed-apps-cli
- https://registry.npmjs.org/@microsoft/managed-apps-cli/-/managed-apps-cli-0.32.2.tgz
- https://registry.npmjs.org/@microsoft/managed-apps/0.5.11
- https://www.npmjs.com/package/@microsoft/cmr-apps
- https://www.npmjs.com/package/@microsoft/cmr-apps-common (dependency of @microsoft/cmr-apps 1.1.0), dist/dataClient/error/types.d.ts and dist/dataClient/types/index.d.ts
- https://www.npmjs.com/package/@microsoft/cmr-apps-common (dependency of @microsoft/cmr-apps 1.1.0), dist/metrics/types.d.ts
- https://www.npmjs.com/package/@microsoft/cmr-apps-vite-plugin
- https://www.npmjs.com/package/@microsoft/cmr-cli
- https://www.npmjs.com/package/@microsoft/cmr-cli (tarball @microsoft/cmr-cli@1.1.0, dist/
- https://www.npmjs.com/package/@microsoft/cmr-cli (tarball @microsoft/cmr-cli@1.1.0, dist/chunk-ATUGCFVC.js
- https://www.npmjs.com/package/@microsoft/cmr-cli (tarball @microsoft/cmr-cli@1.1.0, dist/chunk-WX7D2TCA.js
- https://www.npmjs.com/package/@microsoft/cmr-cli/v/1.1.0

Tarballs and metadata inspected: `@microsoft/cmr-cli` 1.1.0 (installed and run: auth status, app init) and 0.34.0, `@microsoft/cmr-apps` 1.1.0, `@microsoft/cmr-apps-common` 1.1.0, `@microsoft/cmr-apps-vite-plugin` 1.0.3, `@microsoft/managed-apps-cli` 0.32.2 (installed and run), `@microsoft/managed-apps` 0.5.11 and 0.6.3, `@microsoft/managed-apps-common` 0.19.0 and 0.32.0, and registry entries for `esbuild`, `open`, `@napi-rs/keyring` and `@azure/msal-node-runtime` (publish dates).

**Other primary documentation**

- https://devblogs.microsoft.com/devops/changes-to-azure-artifact-upstream-behavior/
- https://docs.github.com/en/actions/reference/runners/self-hosted-runners
- https://endpoints.office.com/endpoints/worldwide?clientrequestid=b10c5ed1-bad1-445f-b386-b919946339a7&format=json
- https://nodejs.org/docs/latest-v24.x/api/cli.html
- https://raw.githubusercontent.com/git-ecosystem/git-credential-manager/main/docs/enterprise-config.md
- https://raw.githubusercontent.com/git-ecosystem/git-credential-manager/main/docs/generic-oauth.md
- https://raw.githubusercontent.com/git-ecosystem/git-credential-manager/main/docs/install.md
- https://raw.githubusercontent.com/git-ecosystem/git-credential-manager/main/docs/netconfig.md

**Repo files read** (for the impact sections): `INSTALL.md`, `GLOSSARY.md`, `Get-Mordecai.cmd`, `scripts/install/*` (all three installers, the update scripts and, on `feed-hotfix`, `setup-check.mjs`), `src/lib/connector-policy-monitor.ts`, `agent.ts`, `directory.ts`, `calendar.ts`, `duels.ts`, `boss-sources.ts`, `vote-source.ts`, `drive.ts`, `connector-error.ts`, `update-check.ts`, `vite.config.ts`, `package.json`, `ms.config.json`, `generated/services/*` and `index.html`.
