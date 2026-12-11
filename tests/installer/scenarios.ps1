# The installer harness's scenarios (run.ps1 -Scenario <name>; -List prints them). Each is one or more phases run one
# after another in the same sandbox. A phase:
#   Entry       package       Install-Mordecai.cmd in the release unzipped to Documents (unzipped on first use)
#               get-mordecai  Get-Mordecai.cmd from Downloads, with MORDECAI_ARCHIVE = a zip of this working tree
#               update-icon   the Update Mordecai.cmd the installer left in the setup folder (MORDECAI_ARCHIVE as above)
#               app-getter    the Get-Mordecai.cmd in the app folder the setup folder records, double-clicked there, so its
#                             copy step rewrites the file it runs (MORDECAI_ARCHIVE as above)
#               uninstall     the Uninstall Mordecai.cmd the installer left in the setup folder
#               zip-view      Install-Mordecai.cmd double-clicked inside Mordecai.zip without extracting it: that one file
#                             alone in a temporary folder (Temp1_Mordecai.zip), as Windows runs it
#   PowerShell  ok (default); blocked: a powershell.exe first on PATH that runs nothing, records every start's command
#               line and makes the run red for any start but the .cmd files' route check (recording-powershell.cs,
#               harness.psm1: Test-PowerShellStarts); blocked-file: one Windows can't start (fresh-node only, so the
#               real refusal the route check handles stays proven); policy-allsigned or
#               policy-remotesigned: scripts run under that execution policy, as when Group Policy sets it (it outranks
#               the installers' -ExecutionPolicy Bypass; policy-powershell.cs)
#   Route       ps | node | none: the route the run must take (install-windows.ps1 and its pop-ups, or install-windows.cmd and
#               .mjs in the black window), or none for a run that must stop before setup starts. Defaults from PowerShell:
#               blocked means node, anything else ps. It picks the icon checks, the last-message reading and the route's own
#               setup checks; a run that takes another route is red.
#   Motw        $true: the unzipped release is marked as downloaded from the internet, as Explorer's Extract All marks it
#   Release     a release tag (v1.13.2): this phase installs that release as published, from the repository's history: its own
#               Get-Mordecai.cmd or Install-Mordecai.cmd and installers, with the fake ms package as MORDECAI_CLI_PACKAGE, as every
#               install ran before the setup tool's lock existed. The later phases update it with this working tree's release.
#               Check = 'released' skips the checks (the release itself isn't under test).
#   LeaveOut    repository paths the release zip this phase installs from leaves out (get-mordecai-no-probe: a release cut
#               before scripts/install/probe-windows.ps1 existed). On the package entry it counts where the phase unzips first.
#   ToolReplaced  $true: an update from such a release, whose setup folder isn't the lock's, replaces the tool, once, with npm ci.
#   Bare        a list of package ids (@() for a run that must ask winget for nothing): this phase runs on a bare computer, with no Git and no Node.js on PATH, a Program Files
#               folder of the run's own and a stand-in winget (tests/installer/winget-standin.cs) that records the request and
#               installs nothing. The run must have asked winget for exactly those ids, one `install --id <id>` request each, and
#               the Program Files folder must be as it was. The harness refuses a console answer of yes to "Install it now?" in a
#               run where the first winget on PATH isn't the stand-in (Get-UnsafeWingetAnswer).
#   Folder      package, get-mordecai: the app folder, relative to the sandbox (not to the user folder), unzipped there only when
#               it is missing; for get-mordecai MORDECAI_DIR is that folder. The user folder, the setup folder and the temporary
#               folder stay clean, so a scenario puts the app folder under any parent name (an organization's OneDrive folder
#               with an &, ^, ;, % or [ ] in it). harness.psm1: Resolve-AppFolder, Get-PackageEntry, Get-GetterEntry.
#   NoMordecaiDir  $true: get-mordecai (without Folder) runs with no MORDECAI_DIR, so the getter reads the setup folder's app-dir itself, as
#               on a Manager's computer; the app folder the checks read is Mordecai in the user folder, where the getter goes when the
#               recorded folder is gone (#345)
#   Network     $true: the installer runs from the app folder's network form, \\<this computer>\<drive>$\..., for the file it starts and
#               for MORDECAI_DIR. A computer that can't open that share, or an elevated run, ends the run with exit code 2 and says
#               why (never green or red); the run also fails if any of ms.config.json, node_modules, dist or .git appears in the
#               Windows folder, where cmd falls back to from a network folder (harness.psm1: Get-NetworkRunProblem,
#               Test-WindowsFolderClean).
#   WindowsFolder $true: the installer is expected to lose its working folder and stay in a Windows folder (PowerShell's own, when its
#               Set-Location fails), so the run is refused when elevated (exit code 2) and fails if a stand-in file appears there,
#               as for Network (harness.psm1: Get-ElevatedRunProblem, Get-FallbackFolders).
#   NoNpmCalls  $true: this run must never have called npm (a stop before the app is installed; harness.psm1: Test-NoNpmCalls)
#   AppLacks    names the app folder must not hold afterwards, on a run that stops too ('.git': a stop before setup prepared the folder, #347)
#   Winget      a bare computer's stand-in winget answers per package id: @{ 'Git.Git' = @{ Code = '0x8A15003A'; Says = '<line>' } }
#               (the code it exits with and the line it prints; an id without one exits 0), or @{ UserGit = $true }: Git installed
#               for one user, a stub git.exe in the sandbox's per-user Git folder (harness.psm1: Get-UserGitDir) and exit 0. On the
#               PowerShell route every id the installers can ask for must answer a code that didn't go in (Get-PathRebuildRisk).
#   KeepGit     $true: the bare computer keeps Git on PATH, so only Node.js is missing.
#   NoWinget    $true: a bare computer with no winget at all (Bare = @()); the run is refused if its PATH still finds one.
#   OldNode     $true: a Node.js 22 first on PATH (old-node-standin.cs), older than the floor (a bare computer's).
#   NodeDownload  the stand-in for nodejs.org (harness.psm1 New-NodeDownload): ok, missing, mismatch, no-chip, short-hash or
#               wont-run. It sets MORDECAI_DOWNLOADS and MORDECAI_DOWNLOAD_DIR (the sandbox's download folder); a yes to
#               "Download it now?" is refused before the run, and where it is typed, unless that folder is the sandbox's.
#   Proxy       cert | reset: the stand-in Git host's inspecting proxy (fake-git.mjs) answers every curl call of the run: HTTPS_PROXY
#               (and https_proxy) is its 127.0.0.1 address, and a getter entry runs with no MORDECAI_ARCHIVE. The run is refused unless
#               NO_PROXY, ALL_PROXY and CURL_HOME are absent (harness.psm1 Get-ProxyGuardRisk, Get-GetterArchiveRisk); a yes to
#               "Download it now?" with no MORDECAI_DOWNLOAD_DIR, or Download, is allowed only under that guard (#343)
#   Connects    how many CONNECT requests the stand-in proxy answered in this run
#   ConnectTo   the host:port every CONNECT of the run names (#380: github.com:443)
#   ProxyAnswer refuse (403) | sign-in (407, Negotiate and NTLM): how the stand-in proxy answers each CONNECT; not with Proxy (#380)
#   FirstTry    held (#380, getter entries): no MORDECAI_ARCHIVE, and the first try goes to a closed port the phase holds, through
#               the sandbox home's .curlrc (proxy = that port) so the run has no HTTPS_PROXY, or through HTTPS_PROXY with RunProxy canary.
#               The run is refused unless NO_PROXY, ALL_PROXY, CURL_HOME and XDG_CONFIG_HOME are absent and curl is shown to read the
#               .curlrc (harness.psm1 Get-HeldPortGuardRisk, Test-CurlSettingsRead)
#               On an installer entry (#384) it is the Node.js download's first try, with no MORDECAI_DOWNLOAD_DIR: that curl reads no
#               curl settings (-q), so the run's own HTTPS_PROXY is the held port; not with RunProxy, NodeDownload or Proxy. A yes
#               to the download is allowed only under that guard or the stand-in proxy's (harness.psm1 Test-DownloadProxyGuard)
#   Archive     broken: the getter's MORDECAI_ARCHIVE is a file that isn't a zip (tar fails)
#   ShareLater  yes | absent: the setup folder's 'share-later' setting after the phase (first line, trimmed, any letter case; yes asks the sharing question at the next update)
#   SetupHas/SetupLacks  names in the setup folder that must (not) be there afterwards ('node\node.exe', 'node-download.zip')
#   NoLocalPath  $true: the black window and the dialogs never show the sandbox's local app-data path
#   Git         a stand-in git first on PATH (fake-git.mjs path-git, harness.psm1 New-Shims -Git): old = Git 2.20.1, which refuses
#               `git init -b`. Every call its mode doesn't answer runs this computer's Git. Not with Bare (no Git there at all).
#   Env         more environment for the installer (FAKE_MS_FAIL, FAKE_MS_AUTH_STYLE, FAKE_NPM_FAIL, FAKE_NPM_BUILD=shim, ...; a name set to $null is removed)
#   Window      wow64: the installer starts in a 32-bit window on 64-bit Windows (SysWOW64's cmd), where Windows itself sets
#               PROCESSOR_ARCHITECTURE=x86 and PROCESSOR_ARCHITEW6432=AMD64. Env can't show that: Windows gives a 64-bit program
#               AMD64 and drops PROCESSOR_ARCHITEW6432 whenever its environment holds it. Env = $X86 alone is 32-bit Windows.
#   Check       fresh | update | resume | uninstalled: what must be true afterwards (harness.psm1: Test-Install,
#               Test-Uninstalled). resume: a first install run again after it stopped, which registers and connects nothing
#               again (Test-Install -Update's checks). resume-connect: the same for a run that stopped while connecting, so
#               it registers nothing again but may add the connectors that were left.
#   Gestalt     none (default) | added | failed | kept | remembered: what the run must have done about the optional Copilot Studio
#               connector (Test-Install -Gestalt). The six other connectors are always required.
#   ExpectStop  a regex: this run must stop there ("Setup stopped" dialog, or the black window on the node path); the stop
#               isn't a symptom, and the next phase runs. Check is skipped.
#   Saw/NotSaw  regexes the dialogs and the black window of this run must (not) show
#   LastSaw/LastNotSaw  regexes the installer's last message must (not) show: its last dialog (Setup stopped, or the closing
#               one), or on the Node.js path the black window from its last "Setup stopped:" or "==== Done" line on
#               (harness.psm1: Get-LastMessage). What Microsoft's setup tool printed in the black window above it doesn't count.
#   Dialogs/Console  this phase's own dialog and console answers, tried before the ones below (an environment ID, a choice)
#   MsCalls     regexes for ms calls this run must have made, matched against each call's arguments joined by spaces
#   MsCallCounts  @{ <regex> = <count> }: the exact number of ms calls of each kind this run must make, matched as MsCalls
#               ('^app deploy$' = 1: an Update icon that misreads its own rewritten text runs a second update and publishes twice)
#   MsOrder     regexes, matched as MsCalls, whose first calls this run made in that order (#356: '^auth logout$' before '^auth login$')
#   LockKept    $true: the uploaded commit (the last app deploy that found its commit pushed) carries the release's package-lock.json
#               (#386: a lock an earlier run changed never reaches Microsoft's build). Every phase is also held to the guard by its last
#               app install: one npm run build after it when it worked, and no git push or app deploy after it when it failed and a
#               stop ended the phase (harness.psm1 Test-AppBuild)
#   Before      { param($Sandbox, $AppDir) ... }: what an earlier run left behind, made just before this phase (Set-FakeMsAccounts $Sandbox
#               <accounts> <active> seeds the accounts the stand-in setup tool holds, #356)
#   FirstApp    $true: a new computer's run (#349) updates the app the scenario's first registration made: each deploy is of that app, the
#               app folder's ms.config.json carries its id, the deploy's commit is on top of its first publish, and the upload reached the
#               stand-in Git host for it (harness.psm1 Test-FirstApp)
#   TempLacks   names (wildcards) the sandbox's temporary folder must not hold afterwards ('mordecai-download-*': the download, #349)
#   A dialog rule's ChooseMatch is a regex for the choice to pick ('^Mordecai \(last published ...': an app's label carries a date, #349).
#   The stand-in ms's new-computer modes (#349): FAKE_MS_APPS adds made-up apps to 'app list' (JSON [{ name, published, environmentId }]),
#   and FAKE_MS_FAIL=list | list-hang | clone fails the list, answers it past its time limit, or fails the download.
#   AppFilesKept    files in the app folder this phase must leave as they were (gestalt.config.json on an update)
#   AppFilesPresent files that must be in the app folder afterwards (gestalt.config.json, which a copy set up with 1.13.2
#               or earlier lacks: the update brings in the release's empty one)
#   AppFilesAs  @{ '<file in the app folder>' = '<file in the sandbox's harness folder>' }: the app file must equal, byte for byte, the
#               copy a Before saved there (#348: ms.config.json as the first install left it)
#   AppFileCounts  @{ '<file in the app folder>' = @{ '<regex>' = <count> } }: how many times each regex must match the file's text after the
#               phase (the connector code holds a method once, or not at all; ms.config.json holds one reference per connector)
#   NoMsCalls   ms verbs this run must never have reached (['app deploy']: a stop before publishing), as the log names them
#   SawInWindow regexes the black window itself (not a dialog) must show; [\s\S]* between two parts holds them to that order
#   GcmWindows  how many times the stand-in Git Credential Manager (fake-git.mjs) opened its sign-in window in this run
#   NoPrivateText  $true: the last message shows no address of the Git host, no GUID-shaped id and no user folder
#   Upstream    the remote the copy's branch must track afterwards ('origin')
#   NoIcons     the icon folders ('Desktop', 'Programs') the install check expects to hold no icons (a refused folder); the other
#               folder is still required, and an unknown name is refused (harness.psm1: Assert-IconFolders)
#   A Before that calls Set-IconFolderDenied $Sandbox @('Desktop') denies the current user the right to create files in that sandbox
#               icon folder (harness.psm1; it refuses any other folder, and Remove-Sandbox resets the rule before it deletes)
#   NpmLogs     sandbox: npm's debug logs go to a folder of the run's own (npm_config_logs_dir), as a certificate scenario needs
#   NpmInstalls 'plain' or 'trust' for each npm install and npm ci of the run, in order (trust: NODE_OPTIONS held --use-system-ca)
#   TrustStays  $true: every npm and ms call from the first one with the trust option on carries it too (the rest of the run)
#   NodeOptionsKept  text every call with the trust option still has in NODE_OPTIONS (the Manager's own options)
#   NoTrust     $true: no npm or ms call carries the trust option
#   MsTrust     @{ <regex> = 'plain'/'trust' for each ms call of that kind, in order }, matched as MsCalls (trust: NODE_OPTIONS held
#               --use-system-ca): '^auth login$' = @('plain', 'trust') signs in once without the option and once with it
#   GlobalUnchanged  $true: the run changed no setting outside itself (NODE_OPTIONS for the user or the computer, read only; the
#               sandbox home's .npmrc and .gitconfig), and (#377) a SHA-256 of each current-user internet settings value and of each
#               User and Machine proxy variable
#   ProxySettings  none (default) | manual | manual-source | script | stand-in | stand-in-scheme | stand-in-http-only (the last three
#               name the stand-in Git host, #380): the settings fixture every installer of the phase reads as this
#               computer's proxy (MORDECAI_PROXY_SETTINGS; tests/installer/proxy-samples.mjs), its proxy a closed port on 127.0.0.1 the
#               harness holds for the phase. A phase whose fixture or HTTPS_PROXY/HTTP_PROXY names anything but 127.0.0.1 is refused.
#   RunProxy    fixture: the run's own HTTPS_PROXY and HTTP_PROXY are the fixture's proxy (the held port, with any ProxySettings);
#               credential (#381): the same behind a made-up user:secret@; canary (with FirstTry held): the run's HTTPS_PROXY is the
#               held port with a user name holding & and echo (it must never run as a command or show); held (#382): they are the closed port the phase holds; stand-in (#382): they are the stand-in Git host's proxy (ProxyAnswer)
#   GitProxy    held (#382): Git's own proxy setting for the run (GIT_CONFIG_COUNT, no settings file) is the held closed port, and the
#               run has no proxy variable
#   PushProxied 'direct'/'held'/'stand-in'/'stand-in+loopback' for each git push of the run, in order, from Git's event trace
#               (GIT_TRACE2_EVENT with the proxy variables, fake-git.mjs pushes): no HTTPS_PROXY, the held port, the stand-in proxy, or
#               the stand-in proxy with localhost, 127.0.0.1 and ::1 in NO_PROXY (as setup's retry sets it)
#   HandOn      $true: the run starts with the getter's hand-on (HTTPS_PROXY, HTTP_PROXY, NO_PROXY with loopback, NODE_USE_ENV_PROXY=1)
#   NpmProxied  'direct'/'proxy' for each npm install and npm ci of the run, in order (proxy: through the fixture's proxy, loopback
#               left out, NODE_USE_ENV_PROXY=1)
#   ProxyStays  $true: every npm and ms call from the first one through the proxy on goes through it too
#   NoProxyHas  a host every npm install after the first holds in NO_PROXY
#   MsProxied   @{ <regex> = 'direct'/'proxy' for each ms call of that kind, in order }, matched as MsCalls (#381; proxy as NpmProxied)
#   ChildrenEnded  $true (#355): right after the stop, before the harness's own clean-up, no process the stand-in setup tool recorded in
#               this phase (its login-hang mode: itself and the child it started) still runs (harness.psm1 Test-ChildrenEnded)
#   NotLogged   text no harness log of the run holds, in any letter case: the stand-ins' logs, Git's trace, the run's log (#381)
#   Gcm         this computer's Git Credential Manager in the phase (harness.psm1 Set-GcmPhase): set-up (default) the stand-in's
#               launcher (gcm-standin.cs) on PATH and the sandbox's own Git settings set to use it; not-set-up the launcher on PATH
#               and no helper setting; wont-run a git-credential-manager.exe and a -core.exe on PATH, ahead of Git's own folder,
#               that aren't programs, so the real Git for Windows' copy is never reached
# Every run uploads to the stand-in platform Git host (fake-git.mjs host) through the stand-in Git Credential Manager, with Git cut off
# from this computer's own Git settings; a run in which Git reached any other credential helper is red (Test-CredentialHelpers).
# Every phase is also held to Test-MsConsole: signing in, registering and adding a connector ran with standard output on the
# black window, where the real tool draws its prompts.
#   SetupFilesKept  files in the setup folder this phase must leave as they were, on a run that stops too (#347: app-dir after Stop here)
#   NpmCache    empty: a cache of the run's own, so every package comes from the registry
# A scenario with RealBuild = $true always runs the real npm install and vite build (as with -RealBuild).
# A scenario with Pristine = $true sets FAKE_MS_PRISTINE, for every phase, to the working tree's generated folder: the stand-in setup tool then
# puts back a connector file it trimmed (FAKE_MS_SKIP) when a later add comes without the policy; a file it never trimmed is never touched.
# Expect is what the scenario says today: green, or red with the symptom a person sees; ExpectSymptom, a regex, holds a red one to
# that symptom (red with another is UNEXPECTED, exit 3).

# Dialog answers (install-windows.ps1, window title "Mordecai setup"): the first rule whose Match fits the dialog's text.
# Never "Open Mordecai", "Open download page", "Install" or "Check weekly": harness.psm1 refuses them.
$SetupDialogs = @(
  @{ Match = '^Setup stopped\.'; Click = 'OK'; Symptom = $true }
  @{ Match = '^This sets up your own copy of Mordecai'; Click = 'Start' }
  @{ Match = '^Publish Mordecai'; Click = 'Update' }
  @{ Match = '^Mordecai needs '; Click = 'Cancel'; Symptom = $true }
  # The Node.js download's question (#327): a phase that means to download clicks Download in its own rules (Get-ClickRisk allows it
  # only with the sandbox's download folder); any other run that reaches it cancels, and that is its symptom.
  @{ Match = 'Setup can download Node\.js'; Click = 'Cancel'; Symptom = $true }
  @{ Match = '^Next, a browser opens'; Click = 'OK' }
  # The question before registering (#356): the first option, as a Manager whose account is right answers it.
  @{ Match = "^Microsoft's setup tool on this computer is (signed in as|already signed in)"; Click = 'OK' }
  @{ Match = "^More than one account is signed in to Microsoft's setup tool"; Click = 'Sign in again' }
  @{ Match = '^What should the app be called'; Fill = 'Mordecai'; Click = 'OK' }
  @{ Match = '^Did your IT admin give you an environment ID'; Fill = ''; Click = 'OK' }
  # The new computer's question (#349): the default, as a Manager whose list holds only other apps answers it; a phase picks an app itself.
  @{ Match = '^Your account can already update these apps'; Choose = 'Make a new app, with a new link'; Click = 'OK' }
  @{ Match = '^Next, setup downloads '; Click = 'OK' }
  @{ Match = '^Next, Mordecai connects to'; Click = 'OK' }
  @{ Match = '^Next, setup uploads your copy to Microsoft'; Click = 'OK' }
  @{ Match = '^Mordecai is published, but'; Click = 'OK'; Symptom = $true }
  @{ Match = '^Check for new versions of Mordecai each week'; Click = 'Cancel' }
  @{ Match = '^Mordecai is published\. Who else'; Choose = 'Just me for now'; Click = 'OK' }
  @{ Match = '^Mordecai( \d+\.\d+\.\d+)? is published\.'; Click = 'Cancel'; Done = $true }
)

# Uninstall-Mordecai.cmd's pop-ups (window title "Uninstall Mordecai").
$UninstallDialogs = @(
  @{ Match = '^Uninstall Mordecai from this computer\?'; Click = 'Yes' }
  @{ Match = 'except for these'; Click = 'OK'; Symptom = $true; Done = $true }
  @{ Match = '^Mordecai is uninstalled from this computer\.'; Click = 'OK'; Done = $true }
  @{ Match = '^Mordecai isn''t installed on this computer'; Click = 'OK'; Symptom = $true }
)

# Console answers: install-windows.cmd's choice prompts, install-windows.mjs's questions, Uninstall's fallback and the
# final "pause". A rule matches the end of what the window printed since the last answer.
$ConsoleAnswers = @(
  @{ Prompt = 'Start now\? Press Y to start or N to cancel: '; Send = 'Y' }
  @{ Prompt = 'Press Y to update or N to cancel: '; Send = 'Y' }
  @{ Prompt = 'Install it now\? Press Y to install or N to cancel: '; Send = 'N'; Symptom = $true }
  @{ Prompt = 'Download it now\? Press Y to download or N to cancel: '; Send = 'N'; Symptom = $true }
  @{ Prompt = 'Next, a browser opens\.[\s\S]*Press Enter to go on\. '; Send = "`r`n" }
  @{ Prompt = 'Type 1 or 2 \[1\]: '; Send = "1`r`n" }
  @{ Prompt = "Sign them out and sign in again\? Press Y and Enter for yes, or just Enter for no: "; Send = "Y`r`n" }
  @{ Prompt = 'What should the app be called\?[^\n]*: '; Send = "`r`n" }
  @{ Prompt = 'developer environment: '; Send = "`r`n" }
  @{ Prompt = 'Next, Mordecai connects to[\s\S]*Press Enter to go on\. '; Send = "`r`n" }
  @{ Prompt = 'Next, setup uploads your copy to Microsoft\.[\s\S]*Press Enter to go on\. '; Send = "`r`n" }
  @{ Prompt = 'Type 1, 2 or 3 \[1\]: '; Send = "1`r`n" }
  @{ Prompt = 'Open Mordecai now\? Press Y and Enter for yes, or just Enter for no: '; Send = "`r`n"; Done = $true }
  @{ Prompt = 'Press Y to uninstall or N to cancel: '; Send = 'Y' }
  @{ Prompt = 'Press any key to continue \. \. \. '; Close = $true }
)

# What a Mordecai from before Microsoft's rename left in the setup folder: the setup tool under its earlier name,
# @microsoft/managed-apps-cli 0.32.2. Its ms only answers --version, so a run that keeps it stops.
$SeedEarlierTool = {
  param($Sandbox, $AppDir)
  $put = { param($rel, $text) $p = Join-Path $Sandbox.Setup $rel; New-Item -ItemType Directory -Force -Path (Split-Path $p) | Out-Null; [IO.File]::WriteAllText($p, $text) }
  & $put 'package.json' '{ "dependencies": { "@microsoft/managed-apps-cli": "^0.32.2" } }'
  & $put 'package-lock.json' '{ "name": "MordecaiSetup", "lockfileVersion": 3, "packages": {} }'
  & $put 'node_modules\@microsoft\managed-apps-cli\package.json' '{ "name": "@microsoft/managed-apps-cli", "version": "0.32.2", "bin": { "ms": "dist/Bin.js" } }'
  & $put 'node_modules\.bin\ms.cmd' ((@('@echo off', 'if "%~1"=="--version" (echo 0.32.2& exit /b 0)',
    'echo The setup tool an earlier Mordecai installed (a stand-in, tests/installer). 1>&2', 'exit /b 1', '') -join "`r`n"))
  & $put 'check-updates' 'no'
  & $put 'logs\earlier-run.log' "A log an earlier run left (tests/installer).`r`n"
}

# Rewrites every import of "@microsoft/<sdk>/data" in the app's generated/ to $To. An update keeps generated/.
function Set-GeneratedSdk([string]$AppDir, [string]$To) {
  Get-ChildItem -LiteralPath (Join-Path $AppDir 'generated') -Recurse -File -Filter '*.ts' | ForEach-Object {
    $text = [IO.File]::ReadAllText($_.FullName)
    $next = [regex]::Replace($text, '([''"])@microsoft/[^''"/]+/data\1', { param($m) "$($m.Groups[1].Value)$To/data$($m.Groups[1].Value)" })
    if ($next -ne $text) { [IO.File]::WriteAllText($_.FullName, $next) }
  }
}
# The connector code of a copy an earlier Mordecai connected: written for the SDK under its earlier name.
$GeneratedForEarlierSdk = { param($Sandbox, $AppDir) Set-GeneratedSdk $AppDir '@microsoft/managed-apps' }
# The same, with one file read-only (Windows won't let a rename replace it, as when another program has it open).
$GeneratedForEarlierSdkOneLocked = {
  param($Sandbox, $AppDir)
  Set-GeneratedSdk $AppDir '@microsoft/managed-apps'
  (Get-Item -LiteralPath (Join-Path $AppDir 'generated\services\SharePointService.ts')).IsReadOnly = $true
}
# Connector code for a Microsoft package no rename covers.
$GeneratedForUnknownSdk = { param($Sandbox, $AppDir) Set-GeneratedSdk $AppDir '@microsoft/other-sdk' }

# The setup folder as npm leaves it after installing the tool from the registry: package.json asks for "^<version>"
# (the harness installed it from a package file, which npm records as "file:...").
$SetupAsFromRegistry = {
  param($Sandbox, $AppDir)
  $p = Join-Path $Sandbox.Setup 'package.json'
  $manifest = Get-Content -LiteralPath $p -Raw | ConvertFrom-Json -AsHashtable
  $deps = [ordered]@{}
  foreach ($name in $manifest['dependencies'].Keys) {
    $installed = Get-Content -LiteralPath (Join-Path $Sandbox.Setup "node_modules\$($name -replace '/', '\')\package.json") -Raw | ConvertFrom-Json
    $deps[$name] = "^$($installed.version)"
  }
  $manifest['dependencies'] = $deps
  [IO.File]::WriteAllText($p, ($manifest | ConvertTo-Json -Depth 5))
}

# What a first install that stopped at the build, then ran again, must show: the first-install words and the sharing
# question (PowerShell dialogs, or the black window when PowerShell is blocked), never the update's.
$FirstInstallWordsPs = @('dialog: This sets up your own copy of Mordecai', 'dialog: Mordecai is published\. Who else should be able to open it\?')
$FirstInstallWordsNode = @('Start now\? Press Y to start', 'Mordecai is published\. Who else should be able to open it\?')
$NoUpdateWords = @('dialog: Publish Mordecai', 'Press Y to update', 'Everyone who uses it gets this version')
# What an update must show instead (install-windows.ps1's dialogs, install-windows.cmd's question), and what it must never
# show: the first install's welcome and its sharing question. Each of the three installers decides this from the same
# files; without these an update that is taken for a first install would still end green.
$UpdateWordsPs = @('dialog: Publish Mordecai', 'Everyone who uses it gets this version')
$UpdateWordsNode = @('Press Y to update', 'Everyone who uses it gets this version')
$NoFirstInstallWords = @('Who else should be able to open it', 'This sets up your own copy', 'Start now\? Press Y to start')
$ConvertedWords = 'written for @microsoft/managed-apps, which Microsoft renamed @microsoft/cmr-apps\. Converted \d+ files? to the new name'
$BuildStop = "The app didn't build"
# The Mordecai folder the black-window stops show after the way in (spec #305, ticket #312), and the last sentence of a stop for each entry.
$InMordecaiFolder = 'Install-Mordecai in your Mordecai folder \("[^"]+"\)'
$GetterFirstStopWords = "Fix the problem and double-click Get-Mordecai again, or $InMordecaiFolder`: it picks up where it stopped\."
$GetterUpdateStopWords = "Fix the problem and double-click Get-Mordecai \(or Update Mordecai\) again, or $InMordecaiFolder`: it picks up where it stopped\."
# The PowerShell route's pop-up ends the same way (spec #305, ticket #313): "You can fix the problem and ..." where the black window says "Fix the problem and ...".
$GetterFirstPopupWords = $GetterFirstStopWords -replace "^Fix", "You can fix"
$GetterUpdatePopupWords = $GetterUpdateStopWords -replace "^Fix", "You can fix"
# What a person must be told when Copilot Studio was asked for (MORDECAI_GESTALT=1) and Microsoft refused it: Ask Gestalt is off,
# everything else works, and setup went on. A default install never mentions Copilot Studio at all.
$GestaltOffWords = @('Ask Gestalt is off')
# What a person is told about gestalt.config.json: with no agent named in it, Ask Gestalt stays off however the connector went,
# and the words say what is still missing. With an agent named there is nothing to add.
$GestaltFileEmptyConnectedWords = @('Microsoft Copilot Studio is connected\. To turn on Ask Gestalt, put your agent in gestalt\.config\.json')
$GestaltFileEmptyOffWords = @('allow that connector, and put your agent in gestalt\.config\.json')
$GestaltFileNamedNotSaw = @('put your agent in gestalt\.config\.json')
$NoCopilotStudioWords = @('Copilot Studio', 'Gestalt')
# A run that blocks nothing says nothing of a data policy (#336): the check of the connector code prints nothing when every action is there.
$NoDataPolicyWords = @('data policy blocks')
# A computer whose Git already uses Git Credential Manager (the default) never shows a line or question about it on fresh and update
# (spec #369, #374), and reads no downloads list. The upload's "small window named Git Credential Manager" words are the upload's, not here.
$NoGcmWords = @("Microsoft's setup tool needs Git Credential Manager", 'Git Credential Manager is on this', 'Using Git Credential Manager', '==== Downloading Git Credential Manager', 'Setup is using the downloads list named by MORDECAI_DOWNLOADS')
# An organization's own Gestalt, named in the copy's gestalt.config.json (the release's own file names none).
$OwnGestaltSettings = {
  param($Sandbox, $AppDir)
  [IO.File]::WriteAllText((Join-Path $AppDir 'gestalt.config.json'), "{`n  `"schema`": `"Default_Gestalt_harness`",`n  `"environmentId`": `"`",`n  `"copilotUrl`": `"`"`n}`n")
}
# Sets up what an install from before 1.13.3 looks like: Copilot Studio connected, no remembered answer about Gestalt.
$ForgetGestaltAnswer = {
  param($Sandbox, $AppDir)
  Remove-Item -LiteralPath (Join-Path $Sandbox.Setup 'gestalt') -Force
}
# A folder Git already started, with the lock file a crashed or still-running Git leaves: the next `git add` fails,
# naming .git/index.lock. (The installer then skips its own `git init`.)
$GitIndexLocked = {
  param($Sandbox, $AppDir)
  & git -C $AppDir init -q -b main
  if ($LASTEXITCODE -ne 0) { throw "git init failed in $AppDir" }
  [IO.File]::WriteAllText((Join-Path $AppDir '.git\index.lock'), '')
}
# What a person must be told when Git can't save their copy: that, and the file Git names; never the upload's words.
$CouldntSaveWords = @("Couldn't save your copy[^\n]*index\.lock")
$NotTheUploadWords = @("Couldn't upload your copy")
# Nothing is registered, connected or published after a failed save.
$NothingAfterAFailedSave = @('app init', 'app add data-source', 'app deploy')
# A Git older than 2.28 (the stand-in Git's old mode, 2.20.1) refuses `git init -b main`: the stop names the version found, the one
# Mordecai needs, and the Manager's or IT's move, not Git's usage text alone. It comes before anything is registered.
$GitTooOldStop = "Couldn't prepare this folder with Git\. Mordecai needs Git 2\.28 or newer, and this computer has Git 2\.20\.1\."
$GitTooOldMove = @('Update Git \(git-scm\.com has the newest\), or ask your IT admin to update it')
# The sentence a stop adds when running again would get further. A stop that says to start over must not carry it.
$PicksUpWhereItStopped = @('picks up where it stopped')
# The line setup shows before it runs a failed npm call once more to read what npm says (setup-check.mjs NPM_RERUN_LINE, #331), any run of
# spaces between words. A successful install never shows it, and never leaves npm-error.txt in the setup folder.
$NpmRerunLine = ([regex]::Escape("npm stopped. Setup is running it once more to read what it says.")) -replace '\\ ', '\s+'
# A copy whose setup tool lock (scripts\install\cli\package-lock.json) is gone, or no longer pins the tool the installers
# need. Setup must stop before installing anything: without the lock npm would pick the newest parts of the day, which a
# company package feed may not have yet.
$NoToolLock = {
  param($Sandbox, $AppDir)
  Remove-Item -LiteralPath (Join-Path $AppDir 'scripts\install\cli\package-lock.json') -Force
}
$ToolLockChanged = {
  param($Sandbox, $AppDir)
  $p = Join-Path $AppDir 'scripts\install\cli\package-lock.json'
  $lock = Get-Content -LiteralPath $p -Raw | ConvertFrom-Json -AsHashtable
  $lock['packages']['node_modules/@microsoft/cmr-cli']['version'] = '1.0.1'
  [IO.File]::WriteAllText($p, ($lock | ConvertTo-Json -Depth 50))
}
$ToolLockStop = "the list of the tool's parts in scripts.install.cli is missing or was changed"
# What the fake setup tool says when it is told to fail (FAKE_MS_FAIL), which a stop or the closing message must pass on after
# "Microsoft said:". The session ID it prints after that stays in the black window.
$SaidDeploy = 'Microsoft said: Deployment failed: the service returned 500 Internal Server Error \(fake, FAKE_MS_FAIL=deploy\)\. Details: The app package was refused by the service \(fake\)\.'
$SaidBlocked = "Microsoft said: The API 'shared_office365' is blocked by your organization's data loss prevention \(DLP\) policy \(fake, FAKE_MS_FAIL=data-source\)\."
$SaidCopilotStudioBlocked = "Microsoft said: The API 'shared_microsoftcopilotstudio' is blocked by your organization's data loss prevention \(DLP\) policy"
$SaidInit = 'Microsoft said: The environment is not enabled for Copilot Managed Runtime \(fake, FAKE_MS_FAIL=init\)\.'
$SaidSignIn = 'Microsoft said: AADSTS50020: User account from identity provider does not exist in tenant \(fake, FAKE_MS_FAIL=login\)\.'
# The sign-in stops (spec #281, ticket #294), as the Module words them: an AADSTS code (the stand-in's login), and a failure with no cause in it
# (login-plain), which keeps today's sentence.
$StopSignInRefused = "Sign-in didn't finish: Microsoft refused it\. Check that you signed in with your Microsoft 365 work or school account\. If you did, this is for your IT admin: give them the line below, because its AADSTS code is what they look up in the sign-in logs\."
$StopSignInPlain = "Sign-in didn't finish\. If your account was refused, ask your IT admin whether Copilot Managed Runtime is turned on for you\."
$SaidSignInPlain = 'Microsoft said: Sign-in failed \(fake, FAKE_MS_FAIL=login-plain\)\.'
# A sign-in whose browser never comes back (#355; FAKE_MS_FAIL=login-hang, the limit at 20 seconds through MORDECAI_SIGN_IN_SECONDS): the
# time-limit stop, as the Module words it, with no "Microsoft said:"; the words before the browser opens; the stand-in's own line in the black
# window, its em dash matched as [char]0x2014 (this file stays plain ASCII).
$StopSignInHang = "Sign-in didn't finish: the browser didn't come back to setup within 20 seconds\. If you closed the browser tab, it is your move: run setup again and leave the tab open until it says `"You can close this window now`"\."
$SignInWords = 'Next, a browser opens\. Sign in with your Microsoft 365 work or school account, and leave the browser tab open until it says "You can close this window now"\. Then come back here\.'
$HangLine = "Opening your browser to sign in $([char]0x2014) complete the sign-in there to continue\.\.\."
$SignInHang = @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'login-hang'; MORDECAI_SIGN_IN_SECONDS = '20' }; ExpectStop = $StopSignInHang; LastNotSaw = @('Microsoft said:') + $NoAccountWords; Saw = @($SignInWords); SawInWindow = @($HangLine)
  NoMsCalls = @('app init', 'app add data-source', 'app deploy'); MsCallCounts = @{ '^auth login$' = 1 }; MsTrust = @{ '^auth login$' = @('plain') }; MsProxied = @{ '^auth login$' = @('direct') }; ChildrenEnded = $true }
# Microsoft's tool, asked for a developer environment with no environment ID typed (FAKE_MS_FAIL=init-no-environment, #284): the stop's line holds the
# status, the service's words and the way past it, and no session ID or GUID-shaped id.
$SaidNoEnvironment = 'Microsoft said: Failed to resolve a developer environment\. Could not provision a Developer environment for your tenant \(status 403\): Routing is off \(fake, FAKE_MS_FAIL=init-no-environment\)\. To retry, run the same command again\. Alternatively, pass --environment-id <id> to use a known environment\.'
# The registration stops of the path with no environment ID (spec #281, ticket #291), as the Module words them: each one's distinguishing
# clause, and the sentence's other halves.
$StopNothingPlacedNoId = @('Ask your IT admin whether Copilot Managed Runtime is turned on for you\. If it is, ask them for an environment ID for Mordecai', 'This is for your IT admin:')
$StopNoEnvironment = "Microsoft didn't register the app: it couldn't give you a developer environment\. This is for your IT admin: ask them for an environment ID for Mordecai, then run setup again and paste it when it asks\."
$StopTimeout = "Microsoft didn't register the app: it took too long to set up your developer environment\. It is your move: wait a few minutes, then run setup again\. If it stops here again, this is for your IT admin: ask them for an environment ID for Mordecai"
$StopRefusedCode = "Microsoft didn't register the app: Microsoft refused the request\. This is for your IT admin: give them the line below, because its AADSTS code is what they look up in the sign-in logs\."
$StopAccounts = "Microsoft didn't register the app: more than one account is signed in to Microsoft's setup tool on this computer, and none is chosen\. It is your move: run setup again\. It offers to sign those accounts out, and then you sign in with your Microsoft 365 work or school account\."
$SaidTimeout = 'Microsoft said: Failed to resolve a developer environment\. Timed out waiting for a Developer environment to provision\. Try again\. To retry, run the same command again\. Alternatively, pass --environment-id <id> to use a known environment\.'
$SaidRefusedCode = 'Microsoft said: AADSTS53003: Access has been blocked by Conditional Access policies\. The access policy does not allow token issuance\. Timestamp: 2026-12-10 09:41:07Z \(fake, FAKE_MS_FAIL=init-aadsts\)'
# With an environment ID typed (#293): the nothing-placed words that name the setting and the organization, and the creation-refused stop, whose
# line is the stand-in's assumed wording (FAKE_MS_FAIL=init-creation-off, which only an --environment-id call hits).
$CreationSetting = 'Allow app creation with the Copilot Managed Runtime command line interface \(CLI\)'
$StopNothingPlacedId = @("Microsoft didn't register the app\. Check the environment ID first", $CreationSetting, 'is available to your organization')
$NoOldIdAdvice = @('turned on for that environment')
$StopCreationOff = "Microsoft didn't register the app: that environment doesn't let people create apps with the setup tool\. This is for your IT admin: ask them to turn on `"$CreationSetting`" for that environment \(in the admin center, under Copilot > Settings > Managed apps\), or to make you an admin of that environment\."
$SaidCreationOff = 'Microsoft said: App creation with the command line interface is not allowed in the environment \(assumed wording, fake, FAKE_MS_FAIL=init-creation-off\)\.'
$SaidAccounts = 'Microsoft said: Multiple accounts are cached and no active account is selected\. <email> <email> Run `ms auth switch` to choose the account to use \(fake, FAKE_MS_FAIL=init-accounts\)\.'
$NoGuid = @('[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}')
$NoSessionId = @('Session ID', 'Operation ID')
$WindowShowsSessionId = @('Session ID: [0-9a-f-]{36}')
# The question before registering when Microsoft's setup tool already holds an account this run didn't sign in (spec #354, ticket #356):
# its words (setup-check.mjs accountWords), a made-up account of another organization and two made-up accounts with none active, each
# seeded in the stand-in tool's state before a phase (harness.psm1 Set-FakeMsAccounts), and the answers that use a different account.
$OtherAccount = 'other.person@fabrikam.example'
$SeedOtherAccount = { param($Sandbox, $AppDir) Set-FakeMsAccounts $Sandbox @('other.person@fabrikam.example') 'other.person@fabrikam.example' }
$SeedNoneActive = { param($Sandbox, $AppDir) Set-FakeMsAccounts $Sandbox @('ana@contoso.example', 'ben@fabrikam.example') '' }
$AskedOtherAccount = "Microsoft's setup tool on this computer is signed in as other\.person@fabrikam\.example\. Setup registers Mordecai with this account\."
$AskedSeveral = "More than one account is signed in to Microsoft's setup tool on this computer, and none is chosen\."
$AccountQuestionNotSaw = @("Microsoft's setup tool on this computer is (signed in as|already signed in)", "More than one account is signed in to Microsoft's setup tool", 'Type 1 or 2')
$SigningOutStep = "==== Signing every account out of Microsoft's setup tool"
$LogoutFailedLine = "Microsoft's setup tool couldn't sign out\. The account you sign in with next is the one setup uses\."
$UseOtherDialogs = @(@{ Match = "^Microsoft's setup tool on this computer is signed in as"; Choose = 'Use a different account'; Click = 'OK' })
$UseOtherConsole = @(@{ Prompt = 'Type 1 or 2 \[1\]: '; Send = "2`r`n" })
$SeveralQuestion = "Sign them out and sign in again\? Press Y and Enter for yes, or just Enter for no: "
$SignOutFirst = @('^auth logout$', '^auth login$')
$OneSignOutOneSignIn = @{ '^auth logout$' = 1; '^auth login$' = 1 }
# The account sentences (spec #354, ticket #359), as the Module words them (setup-check.mjs accountTail): a register stop and the connector stop
# name the account setup used (the stand-in's harness account, or the made-up other one) and the way to change it; a sign-in stop says the
# browser asks which account to use next time. The several-accounts stop names none, and its own sentence now says setup offers the sign-out.
$RegisterAccountWords = { param($Account) "Setup used $([regex]::Escape($Account))\. If that isn't your Microsoft 365 work or school account, it is your move: run setup again and choose `"Use a different account`"\." }
$HarnessRegisterAccount = & $RegisterAccountWords 'harness@contoso.example'
$OtherRegisterAccount = & $RegisterAccountWords $OtherAccount
$HarnessConnectAccount = "Setup used harness@contoso\.example\. If that isn't your Microsoft 365 work or school account, tell whoever supports Mordecai before you run setup again: the app was registered with that account\."
$SignInAccount = 'When you run setup again, the browser asks which account to use: choose your Microsoft 365 work or school account\.'
$NoAccountWords = @('Setup used ', 'When you run setup again, the browser asks which account')
# The made-up second email and the tenant id in the stand-in's init-other-account line: Microsoft's line hides them, the stop names only the account.
$OtherAccountSaidNotSaw = @('guest\.person@northwind\.example', '7d3c2b1a-0f9e-4d8c-b7a6-5e4f3d2c1b0a')

# A made-up environment ID, and made-up people to share with.
$MadeUpEnvId = '11111111-2222-4333-8444-555555555555'
$EnvIdDialogs = @(@{ Match = '^Did your IT admin give you an environment ID'; Fill = $MadeUpEnvId; Click = 'OK' })
$EnvIdConsole = @(@{ Prompt = 'developer environment: '; Send = "$MadeUpEnvId`r`n" })
$EnvIdCall = "^app init --display-name Mordecai --repo native --environment-id $MadeUpEnvId`$"
$SharePeopleDialogs = @(@{ Match = '^Mordecai is published\. Who else'; Choose = "Specific people (I'll type their work emails)"; Click = 'OK' },
  @{ Match = '^Type their work emails'; Fill = 'ana@example.com, ben@example.com'; Click = 'OK' })
$SharePeopleConsole = @(@{ Prompt = 'Type 1, 2 or 3 \[1\]: '; Send = "2`r`n" },
  @{ Prompt = 'Type their work emails, separated by commas: '; Send = "ana@example.com, ben@example.com`r`n" })
$SharePeopleCall = '^app share ana@example\.com,ben@example\.com$'
$ShareLinkDialogs = @(@{ Match = '^Mordecai is published\. Who else'; Choose = 'Anyone in my organization who has the link'; Click = 'OK' })
$ShareLinkConsole = @(@{ Prompt = 'Type 1, 2 or 3 \[1\]: '; Send = "3`r`n" })
# What the closing message says about who can open the link, by the state of the run (spec #295; the words are setup-check.mjs
# shareClosing's): a first install that chose "Just me", one that shared with the two example people, an update that asked nothing,
# and an update that asked and added the two example people. The paste sentence belongs to a made share link alone.
$PasteWords = 'so you can paste it into an email or chat'
$ClosingJustMe = @('Its link is copied\. Only you can open it for now:', 'see "Share it later" in INSTALL\.md')
$ClosingPeople = 'Its link is copied\. Only you and the people you shared it with \(ana@example\.com,ben@example\.com\) can open it:'
$ClosingUpdate = 'Its link is copied\. It opens for you and for anyone who already has access:'
$ClosingUpdatePeople = 'Its link is copied\. It opens for you, for ana@example\.com,ben@example\.com and for anyone who already has access:'
$NoPasteWords = @('paste it into an email')
# The line the black window shows on each way into the Node.js route: where PowerShell is blocked outright (Get-Mordecai.cmd
# says it before downloading; Install-Mordecai.cmd says nothing), and where PowerShell starts but won't run Mordecai's setup
# script (a Group Policy execution policy; both shells say it after their second question). The PowerShell route shows neither.
$BlockedLine = 'PowerShell is blocked on this computer, so Mordecai installs without it\.'
$FallbackLine = "PowerShell on this computer won't run Mordecai's setup script, so Mordecai installs without it\."
$NoRouteLines = @($BlockedLine, $FallbackLine)
# The Node.js route's closing words about the weekly check, which fit a blocked PowerShell and one that won't run scripts alike.
$NoWeeklyCheckWords = 'The weekly check for new versions needs PowerShell scripts, so it isn''t set up on this computer\.'
# What Install-Mordecai.cmd says when nothing of Mordecai is beside it (double-clicked inside the zip), and what it must not
# show instead: a route line that blames PowerShell, cmd's or PowerShell's own words about a missing file, a setup step.
$NotUnzippedLine = "Mordecai isn't unzipped yet\. Right-click Mordecai\.zip, choose Extract All, then double-click Install-Mordecai in the new folder\."
$MissingFileWords = @('cannot find the path specified', 'to the -File parameter does not exist', 'is not recognized as an internal or external command', '(?m)^==== ')
# What a person sees when cmd reads on in a Get-Mordecai.cmd its own copy step replaced, from the wrong place: part of a line
# run as a command, a false stop after a copy that worked, or the file gone from under it.
$GetterMisreadWords = @('is not recognized as an internal or external command', "Setup stopped: couldn't copy the new version", 'The batch file cannot be found')
# What a person sees when an Update icon reads on in its own file after the update it started wrote the icon again (cmd keeps its
# place in a running batch file as a byte count): the getter misread words, a false "isn't in" stop after a copy that worked, or
# the getter's download line twice (a second update, whatever its question was answered). Every phase that runs the Update icon
# holds them, with one publish: on the pop-up route a second update publishes again; on the Node.js route its question reads the
# closed input and cancels, so only the lines show it.
$UpdateIconNotShown = $GetterMisreadWords + @("isn't in .* any more", 'Downloading (the latest )?Mordecai[\s\S]*Downloading (the latest )?Mordecai')
$OneDeploy = @{ '^app deploy$' = 1 }
# An Update icon an earlier release wrote, put over the setup folder's: 1.13.1's, rebuilt from its tag by the installer lint's
# command-line mode (no copy of an old text is kept in the repository).
$InstallerLint = Join-Path $PSScriptRoot '..\lint\installer.mjs'
function New-ReleasedUpdateIcon([string]$Tag, [string]$Route) {
  $lint = $InstallerLint
  return {
    param($Sandbox, $AppDir)
    & node $lint --update-icon $Tag $Route (Join-Path $Sandbox.Setup 'Update Mordecai.cmd')
    if ($LASTEXITCODE -ne 0) { throw "Couldn't write release $Tag's Update icon ($Route)." }
  }.GetNewClosure()
}
# A stand-in for the pop-up route's icon from 1.8.0 to 1.13.0, which reads on at byte 404 once its update returns: its first two
# lines as released, a remark sized so the next line ends at byte 404, a call of the app folder's getter (where the released one
# started PowerShell with a download-and-run line, which no file here holds) that sets none of TOOLS, APPDIR or RUN, and its end.
$UpdateIconFrom180 = {
  param($Sandbox, $AppDir)
  $head = @('@echo off', 'rem Downloads the newest Mordecai and publishes it. Made by the Mordecai installer.')
  $call = "call `"$AppDir\Get-Mordecai.cmd`""
  $bytes = { param($lines) [Text.Encoding]::UTF8.GetByteCount((@($lines) | ForEach-Object { "$_`r`n" }) -join '') }
  $pad = 404 - (& $bytes ($head + @('rem ', $call)))
  if ($pad -lt 0) { throw "The app folder's path is too long for the 1.8.0 stand-in to end its call line at byte 404: $AppDir" }
  $lines = $head + @("rem $('x' * $pad)", $call, 'echo.', 'pause')
  [IO.File]::WriteAllText((Join-Path $Sandbox.Setup 'Update Mordecai.cmd'), (($lines | ForEach-Object { "$_`r`n" }) -join ''), [Text.UTF8Encoding]::new($false))
}
# The icon the install wrote, with one 40-byte remark line (CRLF included) after its second line: the update then writes the icon
# with a text that differs from the running one, as the first release that changes it will.
$UpdateIconRewritten = {
  param($Sandbox, $AppDir)
  $p = Join-Path $Sandbox.Setup 'Update Mordecai.cmd'
  $lines = [Collections.Generic.List[string]]([IO.File]::ReadAllText($p) -split "`r`n")
  $remark = "rem A remark this release's icon lacks"
  if ($remark.Length -ne 38) { throw "The remark must be 38 characters and CRLF: $remark" }
  $lines.Insert(2, $remark)
  [IO.File]::WriteAllText($p, ($lines -join "`r`n"), [Text.ASCIIEncoding]::new())
}
# Every ms verb an installer can reach: a run that must start nothing reaches none.
$EveryMsVerb = @('--version', 'auth status', 'auth login', 'app list', 'app clone', 'app init', 'app add data-source', 'app deploy', 'app play', 'app share', 'app share link create')

# winget's result (#321): the stand-in winget's answers (Winget = @{ <package id> = ... }), each the code real winget ends with
# and the line it prints, and the stops both Windows routes show when the code means the install didn't happen.
$WingetBlocked = @{ Code = '0x8A15003A'; Says = 'Operation is blocked by Group Policy' }
$WingetCancelled = @{ Code = '0x8A15010C'; Says = 'You cancelled the installation' }
# The black window wraps a sentence over two echo lines: a node-route ExpectStop reads any space as any run of white space.
$GitStop0x8A15003A = "Windows couldn't install Git \(winget ended with code 0x8A15003A\)\. Install Git for Windows yourself from git-scm\.com, or ask your IT admin to install it, then double-click Install-Mordecai again\."
# The codes that mean the program is there, with the line real winget prints for each: today's path, today's restart words.
$WingetWentInAnswers = [ordered]@{
  '0x8A15002B' = 'No applicable update found.'
  '0x8A150061' = 'Package is already installed.'
  '0x8A150109' = 'Restart your PC to finish installation.'
  '0x8A15010D' = 'Another version of this application is already installed.'
}
# 32-bit Windows (#325): the chip the installer reads is the processor architecture (x86), unless Windows names a 64-bit one for a
# 32-bit window (PROCESSOR_ARCHITEW6432, which Windows sets in a Window = 'wow64' phase). Node.js comes only for 64-bit Windows, so
# setup stops there before any winget request.
# The Node.js floor the stops name, read from install-windows.cmd (Get-NodePin), so a bump of NODE_FLOOR moves these words with it.
$NodeFloor = (Get-NodePin).Floor
$X86 = @{ PROCESSOR_ARCHITECTURE = 'x86'; PROCESSOR_ARCHITEW6432 = $null }
$Stop32Bit = "Mordecai can't be set up on this computer: it runs 32-bit Windows, and Node\.js $NodeFloor, which Mordecai needs, comes only for 64-bit Windows\. Set Mordecai up on a 64-bit Windows computer or a Mac\."

$Scenarios = @{
  'fresh-ps' = @{
    Description = 'First install from the unzipped release (Install-Mordecai.cmd), PowerShell dialogs, fake build.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; NotSaw = $NoCopilotStudioWords + $NoRouteLines + @($NpmRerunLine) + $AccountQuestionNotSaw; SetupLacks = @('npm-error.txt'); LastSaw = $ClosingJustMe; LastNotSaw = $NoPasteWords; Check = 'fresh' })
  }
  'fault-deploy' = @{
    Description = 'fresh-ps where publishing fails (FAKE_MS_FAIL=deploy): setup stops in plain words, adds what Microsoft said with its details on one line and never the session ID, and goes no further.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'deploy' }; ExpectStop = "Publishing didn't finish\."; LastSaw = @($SaidDeploy); LastNotSaw = $NoSessionId; Saw = $WindowShowsSessionId; NoMsCalls = @('app play', 'app share', 'app share link create') })
  }
  'fault-deploy-node' = @{
    Description = 'fault-deploy where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Env = @{ FAKE_MS_FAIL = 'deploy' }; ExpectStop = "Publishing didn't finish\."; LastSaw = @($SaidDeploy); LastNotSaw = $NoSessionId; Saw = $WindowShowsSessionId; NoMsCalls = @('app play', 'app share', 'app share link create') })
  }
  'fault-connector' = @{
    Description = 'fresh-ps where a required connector is blocked by policy (FAKE_MS_FAIL=data-source:office365): setup stops naming it, names the account the app was registered with (tell whoever supports Mordecai before running setup again), adds what Microsoft said, and publishes nothing.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'data-source:office365' }; ExpectStop = "Couldn't connect office365\."; LastSaw = @($SaidBlocked, $HarnessConnectAccount); LastNotSaw = $NoSessionId + $OtherAccountSaidNotSaw; NoPrivateText = $true; Saw = $WindowShowsSessionId; NoMsCalls = @('app deploy', 'app play') })
  }
  'fault-connector-node' = @{
    Description = 'fault-connector where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Env = @{ FAKE_MS_FAIL = 'data-source:office365' }; ExpectStop = "Couldn't connect office365\."; LastSaw = @($SaidBlocked, $HarnessConnectAccount); LastNotSaw = $NoSessionId + $OtherAccountSaidNotSaw; NoPrivateText = $true; Saw = $WindowShowsSessionId; NoMsCalls = @('app deploy', 'app play') })
  }
  'fault-register' = @{
    Description = 'fresh-ps where Microsoft refuses to register the app (FAKE_MS_FAIL=init): setup stops in plain words, adds what Microsoft said, and connects nothing.'
    Expect = 'green'
    Phases = @(
      @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'init' }; ExpectStop = "Microsoft didn't register the app\. Ask your IT admin"; LastSaw = @($SaidInit, $HarnessRegisterAccount) + $StopNothingPlacedNoId; LastNotSaw = $NoSessionId; NoPrivateText = $true; Saw = $WindowShowsSessionId; NoMsCalls = @('app add data-source', 'app deploy') },
      @{ Entry = 'package'; Check = 'fresh' })
  }
  'fault-register-node' = @{
    Description = 'fault-register where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(
      @{ Entry = 'package'; PowerShell = 'blocked'; Env = @{ FAKE_MS_FAIL = 'init' }; ExpectStop = "Microsoft didn't register the app\. Ask your IT admin"; LastSaw = @($SaidInit, $HarnessRegisterAccount) + $StopNothingPlacedNoId; LastNotSaw = $NoSessionId; NoPrivateText = $true; Saw = $WindowShowsSessionId; NoMsCalls = @('app add data-source', 'app deploy') },
      @{ Entry = 'package'; PowerShell = 'blocked'; Check = 'fresh' })
  }
  'fault-register-env-id' = @{
    Description = 'fault-register with a made-up environment ID typed in: the call carries it, and the stop says to check it, names the setting IT checks and that Copilot Managed Runtime is available to the organization (never "turned on for that environment"), and adds what Microsoft said. Run again with the fault gone: one registration, with the ID.'
    Expect = 'green'
    Phases = @(
      @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'init' }; Dialogs = $EnvIdDialogs; Console = $EnvIdConsole; MsCalls = @($EnvIdCall); ExpectStop = "Microsoft didn't register the app\. Check the environment ID"; LastSaw = @($SaidInit, $HarnessRegisterAccount) + $StopNothingPlacedId; LastNotSaw = $NoSessionId + $NoOldIdAdvice; Saw = $WindowShowsSessionId; NoMsCalls = @('app add data-source', 'app deploy') },
      @{ Entry = 'package'; Dialogs = $EnvIdDialogs; Console = $EnvIdConsole; MsCalls = @($EnvIdCall); MsCallCounts = @{ '^app init' = 1 }; Check = 'fresh' })
  }
  'fault-register-env-id-node' = @{
    Description = 'fault-register-env-id where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(
      @{ Entry = 'package'; PowerShell = 'blocked'; Env = @{ FAKE_MS_FAIL = 'init' }; Dialogs = $EnvIdDialogs; Console = $EnvIdConsole; MsCalls = @($EnvIdCall); ExpectStop = "Microsoft didn't register the app\. Check the environment ID"; LastSaw = @($SaidInit, $HarnessRegisterAccount) + $StopNothingPlacedId; LastNotSaw = $NoSessionId + $NoOldIdAdvice; Saw = $WindowShowsSessionId; NoMsCalls = @('app add data-source', 'app deploy') },
      @{ Entry = 'package'; PowerShell = 'blocked'; Dialogs = $EnvIdDialogs; Console = $EnvIdConsole; MsCalls = @($EnvIdCall); MsCallCounts = @{ '^app init' = 1 }; Check = 'fresh' })
  }
  'fault-signin' = @{
    Description = 'fresh-ps where Microsoft refuses the sign-in with a Microsoft error code (FAKE_MS_FAIL=login): setup stops with the AADSTS sentence (check the account, then the IT admin), adds what Microsoft said (the code), and registers nothing. Run again with the fault gone: one registration.'
    Expect = 'green'
    Phases = @(
      @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'login' }; ExpectStop = $StopSignInRefused; LastSaw = @($SaidSignIn, $SignInAccount); LastNotSaw = $NoSessionId; Saw = $WindowShowsSessionId; NoMsCalls = @('app init', 'app add data-source', 'app deploy') },
      @{ Entry = 'package'; Check = 'fresh' })
  }
  'fault-signin-node' = @{
    Description = 'fault-signin where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(
      @{ Entry = 'package'; PowerShell = 'blocked'; Env = @{ FAKE_MS_FAIL = 'login' }; ExpectStop = $StopSignInRefused; LastSaw = @($SaidSignIn, $SignInAccount); LastNotSaw = $NoSessionId; Saw = $WindowShowsSessionId; NoMsCalls = @('app init', 'app add data-source', 'app deploy') },
      @{ Entry = 'package'; PowerShell = 'blocked'; Check = 'fresh' })
  }
  'fault-signin-hang' = @{
    Description = 'fresh-ps where the browser never comes back to the sign-in (FAKE_MS_FAIL=login-hang: the stand-in starts a child and waits for ever), with the limit at 20 seconds: setup ends the sign-in and every program it started, stops with the time-limit sentence and no "Microsoft said:", signs in once with no certificate or proxy retry, and registers nothing. Run again with the fault gone: one registration.'
    Expect = 'green'
    Phases = @($SignInHang, @{ Entry = 'package'; Check = 'fresh' })
  }
  'fault-signin-hang-node' = @{
    Description = 'fault-signin-hang where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(($SignInHang + @{ PowerShell = 'blocked' }), @{ Entry = 'package'; PowerShell = 'blocked'; Check = 'fresh' })
  }
  'env-id-share-ps' = @{
    Description = 'fresh-ps registering in a made-up environment ID, then sharing with two made-up example.com addresses: both calls carry what was typed.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Dialogs = $EnvIdDialogs + $SharePeopleDialogs; MsCalls = @($EnvIdCall, $SharePeopleCall); LastSaw = @($ClosingPeople); LastNotSaw = $NoPasteWords; Check = 'fresh' })
  }
  'env-id-share-node' = @{
    Description = 'env-id-share-ps where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Console = $EnvIdConsole + $SharePeopleConsole; MsCalls = @($EnvIdCall, $SharePeopleCall); LastSaw = @($ClosingPeople); LastNotSaw = $NoPasteWords; Check = 'fresh' })
  }
  'share-link-ps' = @{
    Description = 'fresh-ps sharing with anyone in the organization who has the link: a link is created, and the closing message gives it.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Dialogs = $ShareLinkDialogs; MsCalls = @('^app share link create$'); LastSaw = @('https://apps\.fake-ms\.invalid/share/', "Its link is copied, $PasteWords"); Check = 'fresh' })
  }
  'share-link-node' = @{
    Description = 'share-link-ps where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Console = $ShareLinkConsole; MsCalls = @('^app share link create$'); LastSaw = @('https://apps\.fake-ms\.invalid/share/', "Its link is copied, $PasteWords"); Check = 'fresh' })
  }
  'fault-build' = @{
    Description = 'fresh-ps where the app does not build (FAKE_NPM_FAIL=build).'
    Expect = "red: Setup stopped: The app didn't build."
    Phases = @(@{ Entry = 'package'; Env = @{ FAKE_NPM_FAIL = 'build' }; Check = 'fresh' })
  }
  'update-ps' = @{
    Description = 'fresh-ps, then Install-Mordecai.cmd again in the same folder: an update that keeps the registered app.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Check = 'fresh' }, @{ Entry = 'package'; Saw = $UpdateWordsPs; NotSaw = $NoFirstInstallWords; LastSaw = @($ClosingUpdate); LastNotSaw = $NoPasteWords; Check = 'update' })
  }
  'get-mordecai-local' = @{
    Description = 'First install through Get-Mordecai.cmd, a local zip of this working tree standing in for the GitHub download.'
    Expect = 'green'
    Phases = @(@{ Entry = 'get-mordecai'; NotSaw = $NoRouteLines; Check = 'fresh' })
  }
  'update-icon' = @{
    Description = 'fresh-ps, then the Update Mordecai icon (Update Mordecai.cmd -> a copy of Get-Mordecai.cmd), local zip.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; NotSaw = $AccountQuestionNotSaw; Check = 'fresh' }, @{ Entry = 'update-icon'; Saw = $UpdateWordsPs; NotSaw = $NoFirstInstallWords + $UpdateIconNotShown + $AccountQuestionNotSaw; MsCallCounts = $OneDeploy; Check = 'update' })
  }
  'update-icon-from-1.13.1' = @{
    Description = 'fresh-ps, then release 1.13.1''s Update icon (rebuilt from its tag) over the setup folder''s, then that icon: the update writes this release''s icon over the running one, and cmd reads on in it at byte 486, where 1.13.1''s call line ended.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Check = 'fresh' },
      @{ Entry = 'update-icon'; Before = (New-ReleasedUpdateIcon 'v1.13.1' 'ps'); Saw = $UpdateWordsPs; NotSaw = $NoFirstInstallWords + $UpdateIconNotShown; MsCallCounts = $OneDeploy; Check = 'update' })
  }
  'update-icon-from-1.13.1-node' = @{
    Description = 'update-icon-from-1.13.1 where PowerShell is blocked (1.13.1''s icon as install-windows.mjs wrote it, the same text).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Check = 'fresh' },
      @{ Entry = 'update-icon'; PowerShell = 'blocked'; Before = (New-ReleasedUpdateIcon 'v1.13.1' 'node'); Saw = $UpdateWordsNode; NotSaw = $NoFirstInstallWords + $UpdateIconNotShown; MsCallCounts = $OneDeploy; Check = 'update' })
  }
  'update-icon-from-1.8.0' = @{
    Description = 'fresh-ps, then a stand-in for the pop-up route''s Update icon from 1.8.0 to 1.13.0 (its update returns at byte 404 and it sets no folder variables), then that icon.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Check = 'fresh' },
      @{ Entry = 'update-icon'; Before = $UpdateIconFrom180; Saw = $UpdateWordsPs; NotSaw = $NoFirstInstallWords + $UpdateIconNotShown; MsCallCounts = $OneDeploy; Check = 'update' })
  }
  'update-icon-rewritten' = @{
    Description = 'fresh-ps, then the Update icon the install wrote with one 40-byte remark line more, so the update writes a different text over the running icon, as the first release that changes the icon will.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Check = 'fresh' },
      @{ Entry = 'update-icon'; Before = $UpdateIconRewritten; Saw = $UpdateWordsPs; NotSaw = $NoFirstInstallWords + $UpdateIconNotShown; MsCallCounts = $OneDeploy; Check = 'update' })
  }
  'update-icon-rewritten-node' = @{
    Description = 'update-icon-rewritten where PowerShell is blocked (the icon install-windows.mjs wrote).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Check = 'fresh' },
      @{ Entry = 'update-icon'; PowerShell = 'blocked'; Before = $UpdateIconRewritten; Saw = $UpdateWordsNode; NotSaw = $NoFirstInstallWords + $UpdateIconNotShown; MsCallCounts = $OneDeploy; Check = 'update' })
  }
  'fresh-node' = @{
    Description = 'First install where PowerShell is blocked by a file Windows refuses to start (the others record every start instead): Install-Mordecai.cmd takes install-windows.cmd + .mjs.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked-file'; NotSaw = $NoCopilotStudioWords + $NoRouteLines + @($NpmRerunLine) + $AccountQuestionNotSaw; SetupLacks = @('npm-error.txt'); LastSaw = $ClosingJustMe; LastNotSaw = $NoPasteWords; Check = 'fresh' })
  }
  'update-node' = @{
    Description = 'A first install where PowerShell is blocked, then Install-Mordecai.cmd again with PowerShell still blocked.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Check = 'fresh' },
      @{ Entry = 'package'; PowerShell = 'blocked'; Saw = $UpdateWordsNode; NotSaw = $NoFirstInstallWords; LastSaw = @($ClosingUpdate); LastNotSaw = $NoPasteWords; Check = 'update' })
  }
  'get-mordecai-node' = @{
    Description = 'Get-Mordecai.cmd (local zip) where PowerShell is blocked.'
    Expect = 'green'
    Phases = @(@{ Entry = 'get-mordecai'; PowerShell = 'blocked'; Saw = @($BlockedLine); NotSaw = @($FallbackLine); Check = 'fresh' })
  }
  # The black-window route's stops name the way the Manager came in (spec #305, ticket #312): Get-Mordecai.cmd sets MORDECAI_ENTRY
  # (get-mordecai for a first install, get-mordecai-update otherwise), which the batch file and install-windows.mjs read.
  # Install-Mordecai sets nothing, so its stops keep today's words.
  'getter-stop-build-node' = @{
    Description = 'Get-Mordecai.cmd (local zip), a first install where PowerShell is blocked and the build fails (FAKE_NPM_FAIL=build): the last message tells the Manager to double-click Get-Mordecai again, or Install-Mordecai in the Mordecai folder, and never names the Update Mordecai icon (a first install has none).'
    Expect = 'green'
    Phases = @(@{ Entry = 'get-mordecai'; PowerShell = 'blocked'; Env = @{ FAKE_NPM_FAIL = 'build' }; ExpectStop = $BuildStop; LastSaw = @($GetterFirstStopWords); LastNotSaw = @('Update Mordecai') })
  }
  'update-icon-stop-node' = @{
    Description = 'A green first install through Get-Mordecai.cmd where PowerShell is blocked, then the Update Mordecai icon with the build failing: the last message adds (or Update Mordecai) to the Get-Mordecai words.'
    Expect = 'green'
    Phases = @(@{ Entry = 'get-mordecai'; PowerShell = 'blocked'; Check = 'fresh' },
      @{ Entry = 'update-icon'; PowerShell = 'blocked'; Env = @{ FAKE_NPM_FAIL = 'build' }; ExpectStop = $BuildStop; LastSaw = @($GetterUpdateStopWords) })
  }
  'getter-update-stop-node' = @{
    Description = 'A green first install through Get-Mordecai.cmd where PowerShell is blocked, then Get-Mordecai.cmd again with the build failing: the same (or Update Mordecai) words.'
    Expect = 'green'
    Phases = @(@{ Entry = 'get-mordecai'; PowerShell = 'blocked'; Check = 'fresh' },
      @{ Entry = 'get-mordecai'; PowerShell = 'blocked'; Env = @{ FAKE_NPM_FAIL = 'build' }; ExpectStop = $BuildStop; LastSaw = @($GetterUpdateStopWords) })
  }
  'getter-first-stop-twice-node' = @{
    Description = 'Get-Mordecai.cmd (local zip), a first install where PowerShell is blocked and the build fails, then Get-Mordecai.cmd again with the same fault: nothing was ever installed (no installed-version in the setup folder), so this is still a first install and the last message never names the Update Mordecai icon (the Manager has none yet).'
    Expect = 'green'
    Phases = @(@{ Entry = 'get-mordecai'; PowerShell = 'blocked'; Env = @{ FAKE_NPM_FAIL = 'build' }; ExpectStop = $BuildStop; LastSaw = @($GetterFirstStopWords); LastNotSaw = @('Update Mordecai') },
      @{ Entry = 'get-mordecai'; PowerShell = 'blocked'; Env = @{ FAKE_NPM_FAIL = 'build' }; ExpectStop = $BuildStop; LastSaw = @($GetterFirstStopWords); LastNotSaw = @('Update Mordecai') })
  }
  'package-stop-keeps-words-node' = @{
    Description = 'The guard of the three above: Install-Mordecai.cmd where PowerShell is blocked, the same fault. It sets no entry, so the words stay today''s: double-click Install-Mordecai again, never Get-Mordecai.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Env = @{ FAKE_NPM_FAIL = 'build' }; ExpectStop = $BuildStop; LastSaw = @('Fix the problem and double-click Install-Mordecai again: it picks up where it stopped\.'); LastNotSaw = @('Get-Mordecai', 'Mordecai folder') })
  }
  'getter-git-too-old-node' = @{
    Description = 'git-too-old-node through Get-Mordecai.cmd: the Git floor''s stop, which ends in the Module''s "then run setup again", ends in the entry''s words instead (the Module''s own words stay when Install-Mordecai starts it: git-too-old-node).'
    Expect = 'green'
    Phases = @(@{ Entry = 'get-mordecai'; PowerShell = 'blocked'; Git = 'old'; ExpectStop = $GitTooOldStop; LastSaw = $GitTooOldMove + @("then double-click Get-Mordecai again, or $InMordecaiFolder\."); LastNotSaw = @('run setup again'); NoMsCalls = $NothingAfterAFailedSave })
  }
  'getter-stop-bare-node' = @{
    Description = 'Get-Mordecai.cmd where PowerShell is blocked, on a bare computer with a stand-in winget that installs nothing; the Manager answers yes to Install it now: the batch file''s can''t-find-it-yet stop tells the Manager to double-click Get-Mordecai again, or Install-Mordecai in the Mordecai folder.'
    Expect = 'green'
    Phases = @(@{
        Entry = 'get-mordecai'; PowerShell = 'blocked'; Bare = @('Git.Git')
        Console = @(@{ Prompt = 'Install it now\? Press Y to install or N to cancel: '; Send = 'Y' })
        ExpectStop = "Setup stopped: the new program was installed, but this window can't find it yet\."
        LastSaw = @('Close this window and double-click Get-Mordecai again, or Install-Mordecai in your Mordecai folder \("[^"]*"\)\.')
        LastNotSaw = @('double-click Install-Mordecai again')
        NoMsCalls = $EveryMsVerb
      })
  }
  # The PowerShell route's pop-ups name the way the Manager came in (spec #305, ticket #313): the same entries as the black-window
  # route above (Get-Mordecai.cmd sets MORDECAI_ENTRY), read by install-windows.ps1. The Git, Node.js and no-winget stops that run
  # before setup can call its Module open a real browser or need a click on Install, which the harness never gives: the gate's lint
  # (tests/lint/installer-rerun.mjs) holds those.
  'getter-stop-build-ps' = @{
    Description = 'Get-Mordecai.cmd (local zip), a first install on the PowerShell route with the build failing (FAKE_NPM_FAIL=build): the "Setup stopped" pop-up tells the Manager to double-click Get-Mordecai again, or Install-Mordecai in the Mordecai folder, and never names the Update Mordecai icon (a first install has none).'
    Expect = 'green'
    Phases = @(@{ Entry = 'get-mordecai'; Env = @{ FAKE_NPM_FAIL = 'build' }; ExpectStop = $BuildStop; LastSaw = @($GetterFirstPopupWords); LastNotSaw = @('Update Mordecai') })
  }
  'update-icon-stop-ps' = @{
    Description = 'A green first install through Get-Mordecai.cmd on the PowerShell route, then the Update Mordecai icon with the build failing: the pop-up adds (or Update Mordecai) to the Get-Mordecai words.'
    Expect = 'green'
    Phases = @(@{ Entry = 'get-mordecai'; Check = 'fresh' },
      @{ Entry = 'update-icon'; Env = @{ FAKE_NPM_FAIL = 'build' }; ExpectStop = $BuildStop; LastSaw = @($GetterUpdatePopupWords) })
  }
  'package-stop-keeps-words-ps' = @{
    Description = 'The guard of the two above: Install-Mordecai.cmd on the PowerShell route, the same fault. It sets no entry, so the pop-up keeps today''s words: double-click Install-Mordecai again, never Get-Mordecai.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Env = @{ FAKE_NPM_FAIL = 'build' }; ExpectStop = $BuildStop; LastSaw = @('You can fix the problem and double-click Install-Mordecai again: it picks up where it stopped\.'); LastNotSaw = @('Get-Mordecai', 'Mordecai folder') })
  }
  'getter-git-too-old-ps' = @{
    Description = 'git-too-old through Get-Mordecai.cmd on the PowerShell route: the Git floor''s stop, which ends in the Module''s "then run setup again", ends in the entry''s words instead (git-too-old keeps the Module''s own words under Install-Mordecai).'
    Expect = 'green'
    Phases = @(@{ Entry = 'get-mordecai'; Git = 'old'; ExpectStop = $GitTooOldStop; LastSaw = $GitTooOldMove + @("then double-click Get-Mordecai again, or $InMordecaiFolder\."); LastNotSaw = @('run setup again'); NoMsCalls = $NothingAfterAFailedSave })
  }
  'signin-cli-1.1' = @{
    Description = 'Signed out, with "ms auth status" answering the way cmr-cli 1.1.0 does (exit 0, a warning; --json says signedIn false): the sign-in step must run.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Env = @{ FAKE_MS_AUTH_STYLE = 'cmr-1.1.0' }; Saw = @('dialog: Next, a browser opens'); Check = 'fresh' })
  }
  'signin-cli-1.1-node' = @{
    Description = 'signin-cli-1.1 where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Env = @{ FAKE_MS_AUTH_STYLE = 'cmr-1.1.0' }; Saw = @('Next, a browser opens\.'); Check = 'fresh' })
  }
  'signin-exit-code' = @{
    Description = 'Signed out, with "ms auth status" exiting 1 as an earlier tool did (FAKE_MS_AUTH_STYLE=exit-code): the sign-in step still runs.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Env = @{ FAKE_MS_AUTH_STYLE = 'exit-code' }; Saw = @('dialog: Next, a browser opens'); Check = 'fresh' })
  }
  'ci-true' = @{
    Description = 'fresh-ps on a computer with CI=true (a deployment pipeline, a developer tool): the setup tool would sign in as a service principal and refuse every call but --version (the fake does as cmr-cli 1.1.0), so the installer must leave CI out of its environment on every call (run.ps1 reports any call the fake refused for CI), the install finish and the closing message carry the app''s link.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Env = @{ CI = 'true' }; LastSaw = @('apps\.fake-ms\.invalid'); LastNotSaw = @('Service principal'); Check = 'fresh' })
  }
  'ci-true-node' = @{
    Description = 'ci-true where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Env = @{ CI = 'true' }; LastSaw = @('apps\.fake-ms\.invalid'); LastNotSaw = @('Service principal'); Check = 'fresh' })
  }
  'gestalt-added-ps' = @{
    Description = 'fresh-ps for an organization with its own Gestalt (MORDECAI_GESTALT=1): Copilot Studio is connected as the seventh connector, and the answer is remembered in the setup folder.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Env = @{ MORDECAI_GESTALT = '1' }; Saw = $GestaltFileEmptyConnectedWords; Gestalt = 'added'; Check = 'fresh' })
  }
  'gestalt-added-node' = @{
    Description = 'gestalt-added-ps where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Env = @{ MORDECAI_GESTALT = '1' }; Saw = $GestaltFileEmptyConnectedWords; Gestalt = 'added'; Check = 'fresh' })
  }
  'gestalt-added-named-ps' = @{
    Description = 'gestalt-added-ps where the organization has already named its agent in gestalt.config.json: nothing is said about the file.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Env = @{ MORDECAI_GESTALT = '1' }; Before = $OwnGestaltSettings; NotSaw = $GestaltFileNamedNotSaw + @('To turn on Ask Gestalt'); Gestalt = 'added'; Check = 'fresh' })
  }
  'gestalt-failed-ps' = @{
    Description = 'fresh-ps with MORDECAI_GESTALT=1 where Microsoft refuses the Copilot Studio connector (FAKE_MS_FAIL=data-source:microsoftcopilotstudio): setup carries on to a finished install and says Ask Gestalt is off, with what Microsoft said.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Env = @{ MORDECAI_GESTALT = '1'; FAKE_MS_FAIL = 'data-source:microsoftcopilotstudio' }; Saw = $GestaltOffWords + $GestaltFileEmptyOffWords; NotSaw = @("Couldn't connect microsoftcopilotstudio"); LastSaw = @($SaidCopilotStudioBlocked); LastNotSaw = $NoSessionId; Gestalt = 'failed'; Check = 'fresh' })
  }
  'gestalt-failed-node' = @{
    Description = 'gestalt-failed-ps where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Env = @{ MORDECAI_GESTALT = '1'; FAKE_MS_FAIL = 'data-source:microsoftcopilotstudio' }; Saw = $GestaltOffWords + $GestaltFileEmptyOffWords; NotSaw = @("Couldn't connect microsoftcopilotstudio"); LastSaw = @($SaidCopilotStudioBlocked); LastNotSaw = $NoSessionId; Gestalt = 'failed'; Check = 'fresh' })
  }
  'gestalt-failed-named-node' = @{
    Description = 'gestalt-failed-node where the organization has already named its agent in gestalt.config.json: only the connector is still missing, and the words say only that.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Env = @{ MORDECAI_GESTALT = '1'; FAKE_MS_FAIL = 'data-source:microsoftcopilotstudio' }; Before = $OwnGestaltSettings; Saw = @('Ask your IT admin to allow that connector, then update Mordecai'); NotSaw = $GestaltFileNamedNotSaw; LastSaw = @($SaidCopilotStudioBlocked); LastNotSaw = $NoSessionId; Gestalt = 'failed'; Check = 'fresh' })
  }
  'gestalt-resume-ps' = @{
    Description = 'A first install with MORDECAI_GESTALT=1 that stops at a blocked required connector (FAKE_MS_FAIL=data-source:office365), run again with no MORDECAI_GESTALT: the answer was remembered when it was decided, so Copilot Studio is still connected.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Env = @{ MORDECAI_GESTALT = '1'; FAKE_MS_FAIL = 'data-source:office365' }; ExpectStop = "Couldn't connect office365" },
      @{ Entry = 'package'; Saw = $FirstInstallWordsPs; NotSaw = $NoUpdateWords; Gestalt = 'added'; Check = 'resume-connect' })
  }
  'gestalt-resume-node' = @{
    Description = 'gestalt-resume-ps where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Env = @{ MORDECAI_GESTALT = '1'; FAKE_MS_FAIL = 'data-source:office365' }; ExpectStop = "Couldn't connect office365" },
      @{ Entry = 'package'; PowerShell = 'blocked'; Saw = $FirstInstallWordsNode; NotSaw = $NoUpdateWords; Gestalt = 'added'; Check = 'resume-connect' })
  }
  'gestalt-remembered-ps' = @{
    Description = 'gestalt-failed-ps, then the update with no MORDECAI_GESTALT: the remembered answer asks for Copilot Studio again, and now that Microsoft allows it, it connects.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Env = @{ MORDECAI_GESTALT = '1'; FAKE_MS_FAIL = 'data-source:microsoftcopilotstudio' }; Saw = $GestaltOffWords; LastSaw = @($SaidCopilotStudioBlocked); LastNotSaw = $NoSessionId; Gestalt = 'failed'; Check = 'fresh' },
      @{ Entry = 'package'; Saw = $UpdateWordsPs + @('Next, Mordecai connects to Microsoft Copilot Studio\.'); NotSaw = @('connects to 1 Microsoft services') + $NoFirstInstallWords + $GestaltOffWords; Gestalt = 'added'; Check = 'update' })
  }
  'gestalt-remembered-node' = @{
    Description = 'gestalt-remembered-ps where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Env = @{ MORDECAI_GESTALT = '1'; FAKE_MS_FAIL = 'data-source:microsoftcopilotstudio' }; Saw = $GestaltOffWords; LastSaw = @($SaidCopilotStudioBlocked); LastNotSaw = $NoSessionId; Gestalt = 'failed'; Check = 'fresh' },
      @{ Entry = 'package'; PowerShell = 'blocked'; Saw = $UpdateWordsNode + @('Next, Mordecai connects to Microsoft Copilot Studio\.'); NotSaw = @('connects to 1 Microsoft services') + $NoFirstInstallWords + $GestaltOffWords; Gestalt = 'added'; Check = 'update' })
  }
  'update-keeps-gestalt-ps' = @{
    Description = 'A copy that already has the Copilot Studio connection (set up with 1.13.2 or earlier, so no remembered answer), updated with no MORDECAI_GESTALT: the connection stays, nothing is added or removed.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Env = @{ MORDECAI_GESTALT = '1' }; Gestalt = 'added'; Check = 'fresh' },
      @{ Entry = 'package'; Before = $ForgetGestaltAnswer; Saw = $UpdateWordsPs; NotSaw = $NoFirstInstallWords; Gestalt = 'kept'; Check = 'update' })
  }
  'update-keeps-gestalt-node' = @{
    Description = 'update-keeps-gestalt-ps where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Env = @{ MORDECAI_GESTALT = '1' }; Gestalt = 'added'; Check = 'fresh' },
      @{ Entry = 'package'; PowerShell = 'blocked'; Before = $ForgetGestaltAnswer; Saw = $UpdateWordsNode; NotSaw = $NoFirstInstallWords; Gestalt = 'kept'; Check = 'update' })
  }
  'update-keeps-gestalt-settings' = @{
    Description = 'fresh-ps, the organization writes its Gestalt into gestalt.config.json, then the Update Mordecai icon (a newer release whose own file names no agent): the copy keeps its settings.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Env = @{ MORDECAI_GESTALT = '1' }; Gestalt = 'added'; Check = 'fresh' },
      @{ Entry = 'update-icon'; Before = $OwnGestaltSettings; AppFilesKept = @('gestalt.config.json'); Saw = $UpdateWordsPs; NotSaw = $NoFirstInstallWords + $GestaltFileNamedNotSaw + $UpdateIconNotShown; MsCallCounts = $OneDeploy; Gestalt = 'remembered'; Check = 'update' })
  }
  'update-keeps-gestalt-settings-node' = @{
    Description = 'update-keeps-gestalt-settings where PowerShell is blocked (Get-Mordecai.cmd).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Env = @{ MORDECAI_GESTALT = '1' }; Gestalt = 'added'; Check = 'fresh' },
      @{ Entry = 'update-icon'; PowerShell = 'blocked'; Before = $OwnGestaltSettings; AppFilesKept = @('gestalt.config.json'); Saw = $UpdateWordsNode; NotSaw = $NoFirstInstallWords + $GestaltFileNamedNotSaw + $UpdateIconNotShown; MsCallCounts = $OneDeploy; Gestalt = 'remembered'; Check = 'update' })
  }
  'update-from-1.13.2' = @{
    Description = 'Release 1.13.2 as published (its installers, its Get-Mordecai.cmd, the setup tool installed unlocked, Copilot Studio connected, no gestalt.config.json), then the Update icon it left, which runs 1.13.2''s own Get-Mordecai.cmd against this working tree''s release: the setup tool is replaced once, from the lock, the release''s empty gestalt.config.json comes in, the connection stays, and the real build works without it.'
    Expect = 'green'
    RealBuild = $true
    Phases = @(@{ Entry = 'get-mordecai'; Release = 'v1.13.2'; Check = 'released' },
      @{ Entry = 'update-icon'; ToolReplaced = $true; AppFilesPresent = @('gestalt.config.json'); Saw = $UpdateWordsPs; NotSaw = $NoFirstInstallWords + $UpdateIconNotShown; MsCallCounts = $OneDeploy; Gestalt = 'kept'; Check = 'update' })
  }
  'update-from-1.13.2-node' = @{
    Description = 'update-from-1.13.2 where PowerShell is blocked (1.13.2''s install-windows.mjs, then this release''s).'
    Expect = 'green'
    RealBuild = $true
    Phases = @(@{ Entry = 'get-mordecai'; PowerShell = 'blocked'; Release = 'v1.13.2'; Check = 'released' },
      @{ Entry = 'update-icon'; PowerShell = 'blocked'; ToolReplaced = $true; AppFilesPresent = @('gestalt.config.json'); Saw = $UpdateWordsNode; NotSaw = $NoFirstInstallWords + $UpdateIconNotShown; MsCallCounts = $OneDeploy; Gestalt = 'kept'; Check = 'update' })
  }
  'update-from-1.13.2-get' = @{
    Description = 'update-from-1.13.2 through a newly downloaded Get-Mordecai.cmd (this working tree''s) instead of the Update icon.'
    Expect = 'green'
    RealBuild = $true
    Phases = @(@{ Entry = 'get-mordecai'; Release = 'v1.13.2'; Check = 'released' },
      @{ Entry = 'get-mordecai'; ToolReplaced = $true; AppFilesPresent = @('gestalt.config.json'); Saw = $UpdateWordsPs; NotSaw = $NoFirstInstallWords; Gestalt = 'kept'; Check = 'update' })
  }
  'fault-tool-unlocked' = @{
    Description = 'fresh-ps where the installer takes the unlocked path for the setup tool (MORDECAI_CLI_PACKAGE names the tool by its registry name, so setup-check hands no lock): npm asked for the tool from the registry, which would run Microsoft''s real CLI in the sandbox. The harness refuses the call and the run is red. Proves the guard behind the cli-lock-* scenarios.'
    Expect = "red: Setup stopped: Couldn't download Microsoft's setup tool ..."
    Phases = @(@{ Entry = 'package'; Env = @{ MORDECAI_CLI_PACKAGE = '@microsoft/cmr-cli@1.1.0' }; Check = 'fresh' })
  }
  'fault-tool-unlocked-node' = @{
    Description = 'fault-tool-unlocked where PowerShell is blocked (install-windows.mjs).'
    Expect = "red: Setup stopped: Couldn't download Microsoft's setup tool ..."
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Env = @{ MORDECAI_CLI_PACKAGE = '@microsoft/cmr-cli@1.1.0' }; Check = 'fresh' })
  }
  'uninstall-gestalt' = @{
    Description = 'gestalt-added-ps, then the Uninstall Mordecai icon: the remembered Gestalt answer goes with the rest of the setup folder.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Env = @{ MORDECAI_GESTALT = '1' }; Gestalt = 'added'; Check = 'fresh' }, @{ Entry = 'uninstall'; Check = 'uninstalled' })
  }
  'uninstall' = @{
    Description = 'fresh-ps, then the Uninstall Mordecai icon: icons, app folder and setup folder go.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Check = 'fresh' }, @{ Entry = 'uninstall'; Check = 'uninstalled' })
  }
  'uninstall-node' = @{
    Description = 'A first install where PowerShell is blocked, then the Uninstall Mordecai icon where it is still blocked: the question is asked in the black window and PowerShell is started for nothing but the route check.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Check = 'fresh' },
      @{ Entry = 'uninstall'; PowerShell = 'blocked'; Console = @(@{ Prompt = 'Press Y to uninstall or N to cancel: '; Send = 'Y' }, @{ Prompt = 'Press any key to continue \. \. \. '; Close = $true; Done = $true }); Saw = @('Mordecai is uninstalled'); Check = 'uninstalled' })
  }
  'fresh-ps-accents' = @{
    Description = 'update-icon for a person whose user folder has a space and accents (C:\Users\Zoë Núñez): the icon reads the app folder back right.'
    Expect = 'green'
    Home = 'Zoë Núñez'
    Phases = @(@{ Entry = 'package'; Check = 'fresh' }, @{ Entry = 'update-icon'; Saw = $UpdateWordsPs; NotSaw = $NoFirstInstallWords + $UpdateIconNotShown; MsCallCounts = $OneDeploy; Check = 'update' })
  }
  'fresh-node-accents' = @{
    Description = 'fresh-ps-accents where PowerShell is blocked (the Update icon install-windows.mjs wrote).'
    Expect = 'green'
    Home = 'Zoë Núñez'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Check = 'fresh' },
      @{ Entry = 'update-icon'; PowerShell = 'blocked'; Saw = $UpdateWordsNode; NotSaw = $NoFirstInstallWords + $UpdateIconNotShown; MsCallCounts = $OneDeploy; Check = 'update' })
  }
  'policy-allsigned' = @{
    Description = 'fresh-ps where Group Policy allows only signed scripts (AllSigned): PowerShell starts but won''t run Mordecai''s setup script, so Install-Mordecai.cmd says so in one line and sets Mordecai up on the Node.js route.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'policy-allsigned'; Route = 'node'; Saw = @($FallbackLine, $NoWeeklyCheckWords); NotSaw = @($BlockedLine); Check = 'fresh' })
  }
  'policy-remotesigned' = @{
    Description = 'policy-allsigned where Group Policy sets RemoteSigned and the release was unzipped with Explorer (files marked as downloaded).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'policy-remotesigned'; Motw = $true; Route = 'node'; Saw = @($FallbackLine); NotSaw = @($BlockedLine); Check = 'fresh' })
  }
  'company-feed' = @{
    Description = 'fresh-ps, real build, npm pointed at the company package feed (packagefeedproxy) with an empty cache, as on a company PC.'
    Expect = 'green'
    RealBuild = $true
    Phases = @(@{ Entry = 'package'; NpmCache = 'empty'; Env = @{ npm_config_registry = 'https://packagefeedproxy.microsoft.io/npm/' }; Check = 'fresh' })
  }
  'cli-mismatch' = @{
    Description = 'fresh-ps where the setup folder holds the tool under its earlier name (managed-apps-cli 0.32.2): it is replaced by the pinned one, the setup files beside it stay.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Before = $SeedEarlierTool; SetupFilesKept = @('check-updates', 'logs\earlier-run.log'); Check = 'fresh' })
  }
  'sdk-convert' = @{
    Description = 'fresh-ps, then an update whose generated/ imports the SDK under its earlier name (@microsoft/managed-apps/data): converted, said, built.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Check = 'fresh' },
      @{ Entry = 'package'; Before = $GeneratedForEarlierSdk; Saw = @($ConvertedWords) + $UpdateWordsPs; NotSaw = $NoFirstInstallWords; Check = 'update' })
  }
  'sdk-convert-node' = @{
    Description = 'sdk-convert where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Check = 'fresh' },
      @{ Entry = 'package'; PowerShell = 'blocked'; Before = $GeneratedForEarlierSdk; Saw = @($ConvertedWords) + $UpdateWordsNode; NotSaw = $NoFirstInstallWords; Check = 'update' })
  }
  'sdk-mismatch' = @{
    Description = 'fresh-ps, then an update whose generated/ imports a Microsoft package no rename covers (@microsoft/other-sdk/data): stops with plain words that say to start over, and not that running again picks up where it stopped.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Check = 'fresh' },
      @{ Entry = 'package'; Before = $GeneratedForUnknownSdk; ExpectStop = "different version of Microsoft's setup tool"; Saw = @('Delete this folder'); NotSaw = $PicksUpWhereItStopped })
  }
  'sdk-mismatch-node' = @{
    Description = 'sdk-mismatch where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Check = 'fresh' },
      @{ Entry = 'package'; PowerShell = 'blocked'; Before = $GeneratedForUnknownSdk; ExpectStop = "different version of Microsoft's setup tool"; Saw = @('Delete this folder'); NotSaw = $PicksUpWhereItStopped })
  }
  'sdk-locked' = @{
    Description = 'fresh-ps, then an update whose connector code needs converting but one file is read-only: stops saying to close what has the folder open and run again, not to delete everything.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Check = 'fresh' },
      @{ Entry = 'package'; Before = $GeneratedForEarlierSdkOneLocked; ExpectStop = "Couldn't change the connector code"; Saw = @('Close any program'); NotSaw = @('Delete this folder', 'different version of Microsoft') })
  }
  'sdk-locked-node' = @{
    Description = 'sdk-locked where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Check = 'fresh' },
      @{ Entry = 'package'; PowerShell = 'blocked'; Before = $GeneratedForEarlierSdkOneLocked; ExpectStop = "Couldn't change the connector code"; Saw = @('Close any program'); NotSaw = @('Delete this folder', 'different version of Microsoft') })
  }
  'resume-after-build-stop' = @{
    Description = 'A first install that stops at the build, run again: it finishes as a first install (first-install words, the sharing question), registering nothing again.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Env = @{ FAKE_NPM_FAIL = 'build' }; ExpectStop = $BuildStop },
      @{ Entry = 'package'; Saw = $FirstInstallWordsPs; NotSaw = $NoUpdateWords; Check = 'resume' })
  }
  'resume-after-build-stop-node' = @{
    Description = 'resume-after-build-stop where PowerShell is blocked (install-windows.cmd + .mjs).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Env = @{ FAKE_NPM_FAIL = 'build' }; ExpectStop = $BuildStop },
      @{ Entry = 'package'; PowerShell = 'blocked'; Saw = $FirstInstallWordsNode; NotSaw = $NoUpdateWords; Check = 'resume' })
  }
  'resume-field-case' = @{
    Description = 'Get-Mordecai.cmd install that stopped at the build, its setup folder as npm left it ("^1.1.0"), then the newest Get-Mordecai: the tool is kept, no conversion, first-install words.'
    Expect = 'green'
    Phases = @(@{ Entry = 'get-mordecai'; Env = @{ FAKE_NPM_FAIL = 'build' }; ExpectStop = $BuildStop },
      @{ Entry = 'get-mordecai'; Before = $SetupAsFromRegistry; Saw = $FirstInstallWordsPs; NotSaw = @($NoUpdateWords) + @('Converted \d+ files?'); Check = 'resume' })
  }
  'git-add-fails' = @{
    Description = 'fresh-ps where Git can''t write its index (a leftover .git/index.lock): stops saying it couldn''t save the copy and which file, not that the upload failed, and never registers, connects or publishes.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Before = $GitIndexLocked; ExpectStop = "Couldn't save your copy"; Saw = $CouldntSaveWords; NotSaw = $NotTheUploadWords; NoMsCalls = $NothingAfterAFailedSave })
  }
  'git-add-fails-node' = @{
    Description = 'git-add-fails where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Before = $GitIndexLocked; ExpectStop = "Couldn't save your copy"; Saw = $CouldntSaveWords; NotSaw = $NotTheUploadWords; NoMsCalls = $NothingAfterAFailedSave })
  }
  'git-too-old' = @{
    Description = 'fresh-ps on a computer whose Git is 2.20.1 (the stand-in Git, old): git init -b main fails, and setup stops naming the Git found and the 2.28 Mordecai needs, and says to update Git or ask IT. Git is on PATH, so winget is never asked. Nothing is registered, connected or published.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Git = 'old'; ExpectStop = $GitTooOldStop; LastSaw = $GitTooOldMove; NotSaw = $PicksUpWhereItStopped; NoMsCalls = $NothingAfterAFailedSave })
  }
  'git-too-old-node' = @{
    Description = 'git-too-old where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Git = 'old'; ExpectStop = $GitTooOldStop; LastSaw = $GitTooOldMove; NotSaw = $PicksUpWhereItStopped; NoMsCalls = $NothingAfterAFailedSave })
  }
  'cli-lock-missing' = @{
    Description = 'fresh-ps where the release''s setup tool lock (scripts\install\cli\package-lock.json) is missing: setup stops before installing anything, says which file, and says to get Mordecai again, not that running again picks up.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Before = $NoToolLock; ExpectStop = $ToolLockStop; Saw = @('package-lock\.json is missing'); NotSaw = $PicksUpWhereItStopped; NoMsCalls = @('--version') })
  }
  'cli-lock-missing-node' = @{
    Description = 'cli-lock-missing where PowerShell is blocked (install-windows.mjs).'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Before = $NoToolLock; ExpectStop = $ToolLockStop; Saw = @('package-lock\.json is missing'); NotSaw = $PicksUpWhereItStopped; NoMsCalls = @('--version') })
  }
  'cli-lock-tampered' = @{
    Description = 'fresh-ps where the release''s setup tool lock was changed to pin another version of the tool (1.0.1): setup stops before installing anything and names the mismatch.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Before = $ToolLockChanged; ExpectStop = $ToolLockStop; Saw = @('locks @microsoft/cmr-cli 1\.0\.1, not @microsoft/cmr-cli 1\.1\.0'); NotSaw = $PicksUpWhereItStopped; NoMsCalls = @('--version') })
  }
  'policy-remotesigned-get' = @{
    Description = 'Get-Mordecai.cmd where Group Policy sets RemoteSigned: its own download carries no internet mark, so the probe answers, no route line shows and setup stays on the PowerShell route.'
    Expect = 'green'
    Phases = @(@{ Entry = 'get-mordecai'; PowerShell = 'policy-remotesigned'; Route = 'ps'; NotSaw = $NoRouteLines; Check = 'fresh' })
  }
  'policy-allsigned-get' = @{
    Description = 'Get-Mordecai.cmd where Group Policy allows only signed scripts (AllSigned), then the Update Mordecai icon: both say in one line that PowerShell won''t run the setup script and set Mordecai up, then update it, on the Node.js route.'
    Expect = 'green'
    Phases = @(@{ Entry = 'get-mordecai'; PowerShell = 'policy-allsigned'; Route = 'node'; Saw = @($FallbackLine); NotSaw = @($BlockedLine); Check = 'fresh' },
      @{ Entry = 'update-icon'; PowerShell = 'policy-allsigned'; Route = 'node'; Saw = @($FallbackLine) + $UpdateWordsNode; NotSaw = @($BlockedLine) + $NoFirstInstallWords + $UpdateIconNotShown; MsCallCounts = $OneDeploy; Check = 'update' })
  }
  'get-mordecai-no-probe' = @{
    Description = 'Get-Mordecai.cmd where PowerShell runs scripts, against a release cut before the probe existed (no scripts\install\probe-windows.ps1; the getter on the installer release is republished from main ahead of the next release): the first answer stands, so it takes the PowerShell route as before, with no fallback line.'
    Expect = 'green'
    Phases = @(@{ Entry = 'get-mordecai'; LeaveOut = @('scripts/install/probe-windows.ps1'); Route = 'ps'; NotSaw = $NoRouteLines; Check = 'fresh' })
  }
  'bare-computer' = @{
    Description = 'First install on a bare computer where PowerShell is blocked: no Git or Node.js, a stand-in winget. The Manager sees the welcome, then the Git prompt, says yes, winget is asked for Git (nothing is installed), and setup stops telling them to close the window and double-click again. That stop is the scenario''s expected stop.'
    Expect = 'green'
    Phases = @(@{
        Entry = 'package'; PowerShell = 'blocked'; Bare = @('Git.Git')
        Console = @(@{ Prompt = 'Install it now\? Press Y to install or N to cancel: '; Send = 'Y' })
        ExpectStop = "Setup stopped: the new program was installed, but this window can't find it yet\."
        Saw = @("Start now\? Press Y to start[\s\S]*==== Checking for Git[\s\S]*Mordecai needs Git\.[\s\S]*Install it now\? Press Y to install[\s\S]*==== Installing Git[\s\S]*this window can't find it yet")
        NotSaw = @('download page opens now', '==== Checking for Node', 'Mordecai needs Node')
        LastSaw = @('Close this window and double-click Install-Mordecai again')
        NoMsCalls = $EveryMsVerb
      })
  }
  'winget-git-blocked-node' = @{
    Description = 'bare-computer where winget is turned off by Group Policy: winget ends Git''s install with 0x8A15003A. Setup stops with the Git stop, which names the code and says to install Git from git-scm.com or ask IT, and never reaches the Node.js step.'
    Expect = 'green'
    Phases = @(@{
        Entry = 'package'; PowerShell = 'blocked'; Bare = @('Git.Git'); Winget = @{ 'Git.Git' = $WingetBlocked }
        Console = @(@{ Prompt = 'Install it now\? Press Y to install or N to cancel: '; Send = 'Y' })
        ExpectStop = ("Setup stopped: $GitStop0x8A15003A" -replace ' ', '\s+')
        Saw = @('==== Installing Git[\s\S]*Operation is blocked by Group Policy')
        NotSaw = @('==== Checking for Node', "can't find it yet")
        NoMsCalls = $EveryMsVerb
      })
  }
  'winget-git-blocked' = @{
    Description = 'winget-git-blocked-node on the PowerShell route, every package id answering a code that didn''t go in: the same Git stop in the stop dialog.'
    Expect = 'green'
    Phases = @(@{
        Entry = 'package'; Bare = @('Git.Git'); Winget = @{ 'Git.Git' = $WingetBlocked; 'OpenJS.NodeJS.LTS' = $WingetBlocked }
        Dialogs = @(@{ Match = '^Mordecai needs Git\. Install it now\?'; Click = 'Install' })
        ExpectStop = ("Setup stopped: $GitStop0x8A15003A" -replace ' ', '\s+')
        LastSaw = @($GitStop0x8A15003A)
        NotSaw = @('==== Checking for Node', 'cannot find it yet')
        NoMsCalls = $EveryMsVerb
      })
  }
  'winget-node-refused' = @{
    Description = 'A computer with Git but no Node.js, on the PowerShell route, every package id answering a code that didn''t go in: the Manager clicks No in the administrator box, so winget ends Node.js''s install with 0x8A15010C, and setup offers to download Node.js (#327); the Manager clicks Cancel there: "Setup cancelled. Nothing more was changed.", nothing downloaded or marked (node-fallback-cancel-node on the route without PowerShell).'
    Expect = 'green'
    Phases = @(@{
        Entry = 'package'; Bare = @('OpenJS.NodeJS.LTS'); KeepGit = $true; Winget = @{ 'Git.Git' = $WingetBlocked; 'OpenJS.NodeJS.LTS' = $WingetCancelled }
        Dialogs = @(@{ Match = '^Mordecai needs Node\.js[^\n]*Install it now\?'; Click = 'Install' }, @{ Match = 'Setup can download Node\.js'; Click = 'Cancel' })
        ExpectStop = 'Setup cancelled\. Nothing more was changed\.'
        Saw = @("Windows couldn't install Node\.js \(winget ended with code 0x8A15010C\)\.[\s\S]*Setup can download Node\.js")
        NotSaw = @('was not found', 'Setup stopped', '==== Downloading')
        SetupLacks = @('node', 'node-version', 'node-download.zip', 'node-unpack')
        NoMsCalls = $EveryMsVerb
      })
  }
  'windows-32bit-node' = @{
    Description = 'A bare computer running 32-bit Windows (x86), PowerShell blocked: Node.js has no build for it, so after the welcome setup stops with the 32-bit stop before the Git step, asks winget for nothing and installs nothing.'
    Expect = 'green'
    Phases = @(@{
        Entry = 'package'; PowerShell = 'blocked'; Bare = @(); Env = $X86
        # Today's code would ask for Git: the yes lets that run reach its stop instead of waiting.
        Console = @(@{ Prompt = 'Install it now\? Press Y to install or N to cancel: '; Send = 'Y' })
        ExpectStop = ("Setup stopped: $Stop32Bit" -replace ' ', '\s+')
        NotSaw = @('==== Checking for Git', 'Mordecai needs Git', "can't find it yet")
        NoMsCalls = $EveryMsVerb
      })
  }
  'windows-32bit' = @{
    Description = 'windows-32bit-node on the PowerShell route, every package id answering a code that didn''t go in: the same 32-bit stop in the stop dialog, and no winget request.'
    Expect = 'green'
    Phases = @(@{
        Entry = 'package'; Bare = @(); Env = $X86; Winget = @{ 'Git.Git' = $WingetBlocked; 'OpenJS.NodeJS.LTS' = $WingetBlocked }
        ExpectStop = ("Setup stopped: $Stop32Bit" -replace ' ', '\s+')
        LastSaw = @($Stop32Bit)
        LastNotSaw = @('picks up where it stopped')
        NotSaw = @('==== Checking for Git', 'Mordecai needs Git')
        NoMsCalls = $EveryMsVerb
      })
  }
  'zip-not-extracted' = @{
    Description = 'Install-Mordecai.cmd double-clicked inside Mordecai.zip without extracting it: Windows runs that one file alone from a temporary folder. It says in one line to extract the zip first and starts nothing: no route line that blames PowerShell, no error about a missing file.'
    Expect = 'green'
    Phases = @(@{ Entry = 'zip-view'; Route = 'none'; ExpectStop = $NotUnzippedLine; Saw = @($NotUnzippedLine); NotSaw = $NoRouteLines + $MissingFileWords; NoMsCalls = $EveryMsVerb })
  }
  'app-getter-from-1.15.2' = @{
    Description = 'Release 1.15.2 as published, through its own Get-Mordecai.cmd, then the Get-Mordecai.cmd it left in the app folder, double-clicked there, against this working tree''s release: its copy step puts this release''s Get-Mordecai.cmd over the file it runs, and cmd reads on in the new text from where its own copy step ended. That must be a place that carries the update on: no part of a line run as a command, no false "couldn''t copy" stop.'
    Expect = 'green'
    Phases = @(@{ Entry = 'get-mordecai'; Release = 'v1.15.2'; Check = 'released' },
      @{ Entry = 'app-getter'; ToolReplaced = $true; Saw = $UpdateWordsPs; NotSaw = $NoFirstInstallWords + $GetterMisreadWords; Check = 'update' })
  }
  'app-getter-to-1.15.2' = @{
    Description = 'Get-Mordecai.cmd, then the Get-Mordecai.cmd it left in the app folder, double-clicked there, against release 1.15.2 as published, whose Get-Mordecai.cmd is another length: this release''s getter runs from a temporary copy of itself, so its copy step never rewrites the file it runs, and the update finishes with nothing misread.'
    Expect = 'green'
    Phases = @(@{ Entry = 'get-mordecai'; Check = 'fresh' },
      @{ Entry = 'app-getter'; Release = 'v1.15.2'; NotSaw = $GetterMisreadWords; Check = 'released' })
  }
}
# A run that blocks nothing says nothing of a data policy (#336): the plain installs, their updates and every Gestalt scenario never show the warning.
foreach ($name in @('fresh-ps', 'fresh-node', 'update-ps', 'update-node') + @($Scenarios.Keys | Where-Object { $_ -like 'gestalt-*' -or $_ -like 'update-keeps-gestalt-*' })) {
  foreach ($ph in $Scenarios[$name].Phases) { $ph.NotSaw = @($ph.NotSaw | Where-Object { $_ }) + $NoDataPolicyWords }
}
# fresh and update on each route show no Git Credential Manager line (spec #369, #374's criterion).
foreach ($name in @('fresh-ps', 'fresh-node', 'update-ps', 'update-node', 'update-icon')) {
  foreach ($ph in $Scenarios[$name].Phases) { $ph.NotSaw = @($ph.NotSaw | Where-Object { $_ }) + $NoGcmWords }
}

# ---- Setup's upload (#214): the stand-in Git host and Git Credential Manager (fake-git.mjs) fail it the ways the platform does ----
# Each scenario runs on the PowerShell route (-ps) and the Node.js route (-node); mac-scenarios.mjs has the Mac's. FAKE_MS_FAIL words:
# gcm-* for the stand-in Git Credential Manager's window, upload-* for the stand-in host (fake-git.mjs lists them).

# The words before the upload, in the black window, and the line Credential Manager prints when its window opens: told first means
# the one comes before the other. A first install shows them in a dialog too (the PowerShell route) or waits for Enter (Node.js).
$UploadWarning = 'Git may ask you to sign in once more, in a small window named Git Credential Manager'
$UploadToldFirst = "$UploadWarning[\s\S]*info: opening browser to complete authentication"
$UploadAdvice = 'choose "Sign in with your browser" and sign in as harness@contoso\.example[\s\S]*Don''t close the small window'
$UploadUpdateLine = 'Git may ask you to sign in again, in a small window named Git Credential Manager'
$NoUploadWarningOnUpdate = @('Next, setup uploads your copy to Microsoft', 'sign in once more')
$UploadStopped = "Couldn't upload your copy to Microsoft\."
$StopWindowClosed = "$UploadStopped The Git Credential Manager sign-in window was closed before the sign-in finished\."
$StopBlocked = "$UploadStopped Your organization blocked this sign-in\."
$StopBrowserRefused = "$UploadStopped The browser sign-in didn't finish: the browser page shows the reason\."
$StopRefused = "$UploadStopped You signed in, but the sign-in was refused"
$StopRejected = "$UploadStopped Microsoft's checks rejected the upload"
$StopBehind = "$UploadStopped Microsoft's copy of this app already has changes this computer doesn't have"
$StopCutOff = "$UploadStopped The upload started but couldn't finish sending"
# Every upload stop says running setup again rebuilds before it uploads, and picks up where it stopped; it publishes nothing.
$UploadStopWords = @('it builds the app again, then uploads', 'picks up where it stopped')
$NothingAfterUpload = @('app deploy', 'app play', 'app share', 'app share link create')
$SaidWindowClosed = 'Git said: info: user cancelled the credential request\.'
# The stand-in Git Credential Manager's state (fake-gcm.json): a stored sign-in that expired since the last run, which it can renew
# silently, as Credential Manager keeps a way to; or none at all, so the next sign-in opens its window.
$ExpiredStoredSignIn = { param($Sandbox, $AppDir) [IO.File]::WriteAllText((Join-Path $Sandbox.Harness 'fake-gcm.json'), '{"token":"expired-1","renewable":true,"next":1}') }
$NoStoredSignIn = { param($Sandbox, $AppDir) Remove-Item -LiteralPath (Join-Path $Sandbox.Harness 'fake-gcm.json') -Force -ErrorAction SilentlyContinue }
# A file of the app changed since the last upload, as a newer release changes some (so an update has something to upload).
$ChangedSinceLastUpload = { param($Sandbox, $AppDir) [IO.File]::AppendAllText((Join-Path $AppDir 'README.md'), "`nChanged since the last upload (tests/installer).`n") }
$ExpiredAndChanged = { param($Sandbox, $AppDir) & $ExpiredStoredSignIn $Sandbox $AppDir; & $ChangedSinceLastUpload $Sandbox $AppDir }
# A second remote the Manager added, whose name sorts before origin, on the same host; an expired stored sign-in; a changed file.
$SecondRemoteSortsFirst = {
  param($Sandbox, $AppDir)
  & $ExpiredAndChanged $Sandbox $AppDir
  & git init -q --bare (Join-Path $Sandbox.Harness 'remotes\aaa-backup.git')
  & git -C $AppDir remote add aaa-backup "$($Sandbox.GitHost)/aaa-backup.git"
  if ($LASTEXITCODE -ne 0) { throw "git remote add failed in $AppDir" }
}
# Run again with the fault gone: it publishes, registering and connecting nothing again (one registration across both runs).
$ResumeAfterUploadStop = @{ Entry = 'package'; Check = 'resume' }

# One scenario on both Windows routes: <name>-ps and <name>-node, the phases the same but for the route and its words (a key
# ending in -ps or -node adds to that key on that route only: Saw, NotSaw, SawInWindow, LastSaw and Console). $Expect and $ExpectSymptom as a scenario's. With -BarePs the
# PowerShell route's is just <name>.
function Add-RouteScenario([hashtable]$To, [string]$Name, [string]$Description, [hashtable[]]$Phases, [string]$Expect = 'green', [string]$ExpectSymptom = '', [switch]$BarePs) {
  foreach ($route in 'ps', 'node') {
    # Not $phases: PowerShell names are case-blind, so that would overwrite $Phases for the next route.
    $expanded = foreach ($ph in $Phases) {
      $copy = @{}
      foreach ($k in $ph.Keys) { $copy[$k] = $ph[$k] }
      if ($route -eq 'node') { $copy['PowerShell'] = 'blocked' }
      foreach ($k in 'Saw', 'NotSaw', 'SawInWindow', 'LastSaw', 'Console') {
        if ($copy.ContainsKey("$k-$route")) { $copy[$k] = @($copy[$k] | Where-Object { $_ }) + @($copy["$k-$route"]) }
      }
      foreach ($k in @($copy.Keys | Where-Object { $_ -match '-(ps|node)$' })) { $copy.Remove($k) }
      $copy
    }
    $To[$(if ($BarePs -and $route -eq 'ps') { $Name } else { "$Name-$route" })] = @{
      Description = "$Description$(if ($route -eq 'node') { ' PowerShell blocked (install-windows.mjs).' } else { ' PowerShell dialogs.' })"
      Expect = $Expect
      Phases = @($expanded)
    }
    if ($ExpectSymptom) { $To[$(if ($BarePs -and $route -eq 'ps') { $Name } else { "$Name-$route" })].ExpectSymptom = $ExpectSymptom }
  }
}

# One upload scenario on both routes (mac-scenarios.mjs has each one's Mac twin, under the same name).
function Add-UploadScenario([hashtable]$To, [string]$Name, [string]$Description, [hashtable[]]$Phases) { Add-RouteScenario $To $Name $Description $Phases }

$Upload = @{}
Add-UploadScenario $Upload 'upload-told-first' 'A first install: before the upload, setup says Git may ask for a sign-in in a window named Git Credential Manager (which button, which account, not to close it), in the black window before the window opens.' @(
  @{ Entry = 'package'; SawInWindow = @($UploadToldFirst, $UploadAdvice); 'Saw-ps' = @("dialog: Next, setup uploads your copy to Microsoft\.[ |]*$UploadWarning"); 'SawInWindow-node' = @("$UploadWarning[\s\S]*Press Enter to go on\. [\s\S]*info: opening browser"); GcmWindows = 1; Check = 'fresh' })
Add-UploadScenario $Upload 'upload-window-closed' 'The Git Credential Manager window is closed (Credential Manager 3: an info: line, then the helper tells Git to quit): the stop says so, quotes Git, asks for the sign-in once, publishes nothing; run again, it publishes with one registration.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'gcm-cancel' }; ExpectStop = $StopWindowClosed; LastSaw = @($SaidWindowClosed) + $UploadStopWords; SawInWindow = @("Setup stopped: $StopWindowClosed"); NoPrivateText = $true; GcmWindows = 1; NoMsCalls = $NothingAfterUpload },
  @{ Entry = 'package'; GcmWindows = 1; Check = 'resume' })
Add-UploadScenario $Upload 'upload-window-closed-2.9' 'The Git Credential Manager dialog is closed (Credential Manager 2.9, after which Git asks on its own console): the console question is off, so setup stops with the reason instead of waiting.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'gcm-cancel-2.9' }; ExpectStop = $StopWindowClosed; LastSaw = @('Git said: fatal: User cancelled dialog\.') + $UploadStopWords; SawInWindow = @('terminal prompts disabled'); NoPrivateText = $true; GcmWindows = 1; NoMsCalls = $NothingAfterUpload },
  $ResumeAfterUploadStop)
Add-UploadScenario $Upload 'upload-code-window-closed' 'The code window is closed: the stop says the sign-in window was closed and quotes Git.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'gcm-cancel-code' }; ExpectStop = $StopWindowClosed; LastSaw = @('Git said: fatal: User canceled device code authentication') + $UploadStopWords; NoPrivateText = $true; GcmWindows = 1; NoMsCalls = $NothingAfterUpload },
  $ResumeAfterUploadStop)
$SaidBlocked = 'Git said: fatal: invalid_grant: AADSTS53003: Access has been blocked by Conditional Access policies\. The access policy does not allow token issuance\.'
Add-UploadScenario $Upload 'upload-blocked' 'The organization blocks the sign-in (a Microsoft error line with trace and correlation ids, wrapped at 80 columns as Credential Manager 3 writes it): the stop names the organization and the IT admin, keeps the AADSTS code and its words whole, and drops the ids. Run again and blocked again (Credential Manager 2.9''s line, unwrapped): the same stop. Run again unblocked: it publishes.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'gcm-blocked-wrapped' }; ExpectStop = $StopBlocked; LastSaw = @('IT admin', $SaidBlocked) + $UploadStopWords; LastNotSaw = @('Trace ID', 'Correlation ID', 'login\.fake-ms\.invalid'); NoPrivateText = $true; GcmWindows = 1; NoMsCalls = $NothingAfterUpload },
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'gcm-blocked' }; ExpectStop = $StopBlocked; LastSaw = @('IT admin', $SaidBlocked) + $UploadStopWords; LastNotSaw = @('Trace ID', 'Correlation ID', 'login\.fake-ms\.invalid'); NoPrivateText = $true; GcmWindows = 1; NoMsCalls = $NothingAfterUpload },
  $ResumeAfterUploadStop)
Add-UploadScenario $Upload 'upload-browser-refused' 'The browser comes back without a sign-in code: the stop says the browser sign-in didn''t finish and that the browser page says why.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'gcm-browser-refused' }; ExpectStop = $StopBrowserRefused; LastSaw = @("Git said: fatal: Missing 'code' in response\.") + $UploadStopWords; NoPrivateText = $true; GcmWindows = 1; NoMsCalls = $NothingAfterUpload },
  $ResumeAfterUploadStop)
Add-UploadScenario $Upload 'upload-refused' 'Signed in, and the host refuses the sign-in twice (upload-401): setup tries once more, silently, then stops naming the account setup signed in with.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'upload-401' }; ExpectStop = $StopRefused; LastSaw = @('different account than harness@contoso\.example', "Git said: fatal: Authentication failed for '<address>'") + $UploadStopWords; NoPrivateText = $true; GcmWindows = 1; NoMsCalls = $NothingAfterUpload },
  $ResumeAfterUploadStop)
Add-UploadScenario $Upload 'upload-forbidden' 'Signed in, and the host forbids the upload (403): no second try (Git never said the sign-in was refused), and the stop names the account setup signed in with and quotes Git.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'upload-403' }; ExpectStop = $StopRefused; LastSaw = @('different account than harness@contoso\.example', "Git said: fatal: unable to access '<address>': The requested URL returned error: 403") + $UploadStopWords; NotSaw = @('tries the upload once more'); NoPrivateText = $true; GcmWindows = 1; NoMsCalls = $NothingAfterUpload },
  $ResumeAfterUploadStop)
Add-UploadScenario $Upload 'upload-refused-once' 'A fresh sign-in refused on first use (upload-401-once): setup tries once more, silently, and publishes in one run.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'upload-401-once' }; GcmWindows = 1; Check = 'fresh' })
Add-UploadScenario $Upload 'upload-rejected' 'A check on the platform''s side rejects the upload: the stop says Microsoft''s checks rejected it and quotes their reason.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'upload-check' }; ExpectStop = $StopRejected; LastSaw = @('Git said: ! \[remote rejected\] HEAD -> main \(The app package was refused by a check \(fake, FAKE_MS_FAIL=upload-check\)\)') + $UploadStopWords; NoPrivateText = $true; NoMsCalls = $NothingAfterUpload },
  $ResumeAfterUploadStop)
Add-UploadScenario $Upload 'upload-check-timeout' 'A check on the platform''s side times out once: setup waits, uploads once more and publishes.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'upload-check-timeout-once' }; SawInWindow = @('timed out[\s\S]*remote: Your upload reached the stand-in Git host'); Check = 'fresh' })
Add-UploadScenario $Upload 'upload-behind' 'Microsoft''s copy already has a commit this computer doesn''t: the stop says so and never says to force anything.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'upload-behind' }; ExpectStop = $StopBehind; LastSaw = @('Git said: ! \[rejected\] HEAD -> main \(fetch first\)') + $UploadStopWords; LastNotSaw = @('(?i)\bforc(e|ing)\b'); NoPrivateText = $true; NoMsCalls = $NothingAfterUpload })
Add-UploadScenario $Upload 'upload-cut-off' 'The connection is cut while the upload is sent: the stop says it couldn''t finish sending and names the IT admin.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'upload-drop' }; ExpectStop = $StopCutOff; LastSaw = @('IT admin', 'Git said: error: RPC failed; curl') + $UploadStopWords; NoPrivateText = $true; NoMsCalls = $NothingAfterUpload },
  $ResumeAfterUploadStop)
Add-UploadScenario $Upload 'upload-update-expired' 'An update weeks later: the stored Git sign-in has expired (Credential Manager hands it over unchecked, the host refuses it): setup tries once more, the sign-in is renewed silently, and it publishes with no window.' @(
  @{ Entry = 'package'; Check = 'fresh' },
  @{ Entry = 'package'; Before = $ExpiredAndChanged; SawInWindow = @($UploadUpdateLine); NotSaw = $NoUploadWarningOnUpdate; GcmWindows = 0; Check = 'update' })
Add-UploadScenario $Upload 'upload-update-closed' 'An update with no stored Git sign-in where the window is closed: one window only (no hidden attempt asks first), Git''s lines in the black window, and the stop says the window was closed.' @(
  @{ Entry = 'package'; Check = 'fresh' },
  @{ Entry = 'package'; Before = $NoStoredSignIn; Env = @{ FAKE_MS_FAIL = 'gcm-cancel' }; ExpectStop = $StopWindowClosed; SawInWindow = @('info: user cancelled the credential request\.'); LastSaw = @($SaidWindowClosed); GcmWindows = 1; NoMsCalls = $NothingAfterUpload })
Add-UploadScenario $Upload 'upload-update-shows-git' 'An update: every line Git prints during the upload is in the black window (the host''s remote: line and the branch it updated).' @(
  @{ Entry = 'package'; Check = 'fresh' },
  @{ Entry = 'package'; Before = $ChangedSinceLastUpload; SawInWindow = @('remote: Your upload reached the stand-in Git host \(fake\)', '[0-9a-f]+\.\.[0-9a-f]+ +HEAD -> main'); NotSaw = $NoUploadWarningOnUpdate; GcmWindows = 0; Check = 'update' })
Add-UploadScenario $Upload 'upload-tracked-remote' 'An update where the copy also has a remote the Manager added, whose name sorts before origin, and the stored sign-in has expired: the upload goes to origin, which the branch still tracks.' @(
  @{ Entry = 'package'; Check = 'fresh' },
  @{ Entry = 'package'; Before = $SecondRemoteSortsFirst; Upstream = 'origin'; Check = 'update' })
foreach ($k in $Upload.Keys) { $Scenarios[$k] = $Upload[$k] }

# ---- Registering: what Microsoft refused and whose move it is (spec #281) ----
# Each on both routes (fault-register-<kind> and fault-register-<kind>-node; mac-scenarios.mjs FAULT_SCENARIOS has each one's Mac twin under the
# same name). The second phase removes the fault: the fresh check, and exactly one registration.
$Register = @{}
Add-RouteScenario $Register 'fault-register-no-environment' 'Microsoft gives the Manager no developer environment (FAKE_MS_FAIL=init-no-environment, no ID typed): setup stops with the no-developer-environment sentence (ask your IT admin for an environment ID, and the routing group), and the line after "Microsoft said:" holds the status, the service''s words and the way past it (never the session ID); nothing is connected. Run again with the fault gone: one registration.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'init-no-environment' }; ExpectStop = $StopNoEnvironment; LastSaw = @($SaidNoEnvironment, 'If your organization uses environment routing, they can also add you to a group that a routing rule covers', $HarnessRegisterAccount); LastNotSaw = $NoSessionId + $NoGuid; NoPrivateText = $true; Saw = $WindowShowsSessionId; NoMsCalls = @('app add data-source', 'app deploy') },
  @{ Entry = 'package'; Check = 'fresh' }) -BarePs
Add-RouteScenario $Register 'fault-register-timeout' 'The developer environment took too long (FAKE_MS_FAIL=init-timeout, no ID typed): setup stops with the too-slow sentence (wait, run again, then ask IT for an environment ID), the line after "Microsoft said:" keeps the tool''s timeout sentence, and nothing is connected. Run again with the fault gone: one registration.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'init-timeout' }; ExpectStop = $StopTimeout; LastSaw = @($SaidTimeout, $HarnessRegisterAccount); LastNotSaw = $NoSessionId + $NoGuid; NoPrivateText = $true; Saw = $WindowShowsSessionId; NoMsCalls = @('app add data-source', 'app deploy') },
  @{ Entry = 'package'; Check = 'fresh' }) -BarePs
Add-RouteScenario $Register 'fault-register-refused-code' 'Microsoft refuses registering with a Microsoft error code (FAKE_MS_FAIL=init-aadsts): setup stops with the AADSTS sentence, the code whole in the line after "Microsoft said:" (no trace or correlation id, no session id), and nothing is connected. Run again with the fault gone: one registration.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'init-aadsts' }; ExpectStop = $StopRefusedCode; LastSaw = @($SaidRefusedCode, $HarnessRegisterAccount); LastNotSaw = $NoSessionId + $NoGuid + @('Trace ID', 'Correlation ID'); NoPrivateText = $true; Saw = $WindowShowsSessionId; NoMsCalls = @('app add data-source', 'app deploy') },
  @{ Entry = 'package'; Check = 'fresh' }) -BarePs
Add-RouteScenario $Register 'fault-register-accounts' 'Microsoft''s setup tool holds several accounts and none is chosen (FAKE_MS_FAIL=init-accounts): setup stops with the several-accounts sentence (the Manager''s move), the line after "Microsoft said:" shows both addresses as <email> and never in full, and nothing is connected. Run again with the fault gone: one registration.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'init-accounts' }; ExpectStop = $StopAccounts; LastSaw = @($SaidAccounts); LastNotSaw = $NoSessionId + $NoGuid + $NoAccountWords + @('ana@contoso\.example', 'ben@fabrikam\.example', 'send the line below'); NoPrivateText = $true; Saw = $WindowShowsSessionId; NoMsCalls = @('app add data-source', 'app deploy') },
  @{ Entry = 'package'; Check = 'fresh' }) -BarePs
# The sign-in stop that has no cause in it (ticket #294): today's sentence exactly, and the line after "Microsoft said:" (fault-signin-plain and
# fault-signin-plain-node; the Mac twin has the first's name). Nothing is registered; run again with the fault gone: one registration.
Add-RouteScenario $Register 'fault-signin-plain' 'Microsoft refuses the sign-in with no cause in it (FAKE_MS_FAIL=login-plain): setup stops with today''s sentence exactly (ask your IT admin whether Copilot Managed Runtime is turned on for you), adds what Microsoft said, and registers nothing. Run again with the fault gone: one registration.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'login-plain' }; ExpectStop = $StopSignInPlain; LastSaw = @($SaidSignInPlain, $SignInAccount); LastNotSaw = $NoSessionId; Saw = $WindowShowsSessionId; NoMsCalls = @('app init', 'app add data-source', 'app deploy') },
  @{ Entry = 'package'; Check = 'fresh' }) -BarePs
Add-RouteScenario $Register 'fault-register-id-creation-off' 'An environment ID typed in for an environment where app creation with the command line is off (FAKE_MS_FAIL=init-creation-off): the call carries the ID, setup stops with the creation-refused sentence that names the setting and is for the IT admin (never "turned on for that environment"), the line after "Microsoft said:" is the tool''s, and nothing is connected. Run again with the fault gone: one registration, with the ID.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'init-creation-off' }; Dialogs = $EnvIdDialogs; Console = $EnvIdConsole; MsCalls = @($EnvIdCall); ExpectStop = $StopCreationOff; LastSaw = @($SaidCreationOff, $HarnessRegisterAccount); LastNotSaw = $NoSessionId + $NoGuid + $NoOldIdAdvice; Saw = $WindowShowsSessionId; NoMsCalls = @('app add data-source', 'app deploy') },
  @{ Entry = 'package'; Dialogs = $EnvIdDialogs; Console = $EnvIdConsole; MsCalls = @($EnvIdCall); MsCallCounts = @{ '^app init' = 1 }; Check = 'fresh' }) -BarePs
foreach ($k in $Register.Keys) { $Scenarios[$k] = $Register[$k] }

# ---- Before registering: "Continue as <account>?" and a way to use a different account (spec #354, ticket #356) ----
# Asked only when the setup tool already holds an account, this run didn't sign in, and this copy isn't registered as the Manager's own.
# "Use a different account" (and yes to several accounts) signs every account out before the new sign-in. Each on both routes
# (<name> and <name>-node), but the cancel and the stray answer, which only the numbered question has.
$Accounts = @{}
Add-RouteScenario $Accounts 'signin-other-account' 'Microsoft''s setup tool holds another organization''s account, active, and registering refuses it (FAKE_MS_FAIL=init-other-account): setup asks "Continue as <that account>?", the first option goes on and stops at registering, with no sign-out and no sign-in. Run again and choose "Use a different account": the tool is signed out before the new sign-in, and the run finishes with one registration.' @(
  @{ Entry = 'package'; Before = $SeedOtherAccount; Env = @{ FAKE_MS_FAIL = 'init-other-account' }; Saw = @($AskedOtherAccount); ExpectStop = "Microsoft didn't register the app"; LastSaw = @($OtherRegisterAccount); LastNotSaw = $OtherAccountSaidNotSaw; NoPrivateText = $true; NoMsCalls = @('auth logout', 'auth login', 'app add data-source', 'app deploy') },
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'init-other-account' }; Dialogs = $UseOtherDialogs; Console = $UseOtherConsole; Saw = @($AskedOtherAccount, $SigningOutStep); MsOrder = $SignOutFirst; MsCallCounts = $OneSignOutOneSignIn; Check = 'fresh' }) -BarePs
Add-RouteScenario $Accounts 'signin-accounts-none-active' 'Microsoft''s setup tool holds two accounts and none is chosen (registering then fails, FAKE_MS_FAIL=init-other-account): setup says so, signs them out, signs in and finishes with one registration.' @(
  @{ Entry = 'package'; Before = $SeedNoneActive; Env = @{ FAKE_MS_FAIL = 'init-other-account' }; Saw = @($AskedSeveral, $SigningOutStep); LastNotSaw = $OtherAccountSaidNotSaw + @('ana@contoso\.example', 'ben@fabrikam\.example'); NoPrivateText = $true; MsOrder = $SignOutFirst; MsCallCounts = $OneSignOutOneSignIn; Check = 'fresh' }) -BarePs
Add-RouteScenario $Accounts 'signin-logout-fails' 'signin-other-account''s second run where the sign-out fails (FAKE_MS_FAIL=logout): the window says the tool couldn''t sign out and the next sign-in is the one setup uses, and the run finishes with one registration.' @(
  @{ Entry = 'package'; Before = $SeedOtherAccount; Env = @{ FAKE_MS_FAIL = 'init-other-account,logout' }; Dialogs = $UseOtherDialogs; Console = $UseOtherConsole; Saw = @($AskedOtherAccount, $LogoutFailedLine); MsOrder = $SignOutFirst; MsCallCounts = $OneSignOutOneSignIn; Check = 'fresh' }) -BarePs
$Accounts['signin-accounts-cancel-node'] = @{
  Description = 'signin-accounts-none-active where PowerShell is blocked, answered with an empty line: setup cancels with nothing more changed, and never signs anything out.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Before = $SeedNoneActive; Env = @{ FAKE_MS_FAIL = 'init-other-account' }; Console = @(@{ Prompt = $SeveralQuestion; Send = "`r`n" }); Saw = @($AskedSeveral); ExpectStop = 'Setup cancelled\. Nothing more was changed\.'; NoMsCalls = @('auth logout', 'auth login', 'app init') })
}
$Accounts['signin-other-account-stray-node'] = @{
  Description = 'signin-other-account where PowerShell is blocked, the numbered question answered with "x": setup goes on with the account it holds, signs nothing out and finishes.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Before = $SeedOtherAccount; Console = @(@{ Prompt = 'Type 1 or 2 \[1\]: '; Send = "x`r`n" }); Saw = @($AskedOtherAccount); NoMsCalls = @('auth logout', 'auth login'); Check = 'fresh' })
}
foreach ($k in $Accounts.Keys) { $Scenarios[$k] = $Accounts[$k] }

# ---- Sharing (spec #295): who can open the link, and the question an update asks only when sharing is open ----
# Each scenario runs on the PowerShell route (-ps) and the Node.js route (-node), declared through one helper so a Mac self-test can
# scan them (mac-scenarios.mjs has each one's Mac twin, under the same name). ShareLater (yes | absent) reads the setup folder's
# 'share-later' setting after the phase.

# One sharing scenario on both routes: <name>-ps and <name>-node.
function Add-ShareScenario([hashtable]$To, [string]$Name, [string]$Description, [hashtable[]]$Phases) { Add-RouteScenario $To $Name $Description $Phases }

# What the INSTALL.md line writes into the setup folder (echo yes>share-later: the word and a line break), made before a phase.
$WriteShareLater = { param($Sandbox, $AppDir) [IO.File]::WriteAllText((Join-Path $Sandbox.Setup 'share-later'), "yes`r`n", [Text.ASCIIEncoding]::new()) }
$AskedWhoElse = 'Who else should be able to open it'
$NothingShared = @('app share', 'app share link create')
$UninstallNodeConsole = @(@{ Prompt = 'Press Y to uninstall or N to cancel: '; Send = 'Y' }, @{ Prompt = 'Press any key to continue \. \. \. '; Close = $true; Done = $true })

$Share = @{}
Add-ShareScenario $Share 'share-later' 'A first install that chose "Just me" says only the Manager can open the link and where to read how to share later. The INSTALL.md line then writes yes into share-later: the update asks who else should open it, shares with two people, ends with the people it added and anyone who already has access, and the setting is gone. A third run asks nothing. A fourth is the uninstall, with the setting written again: no setup folder is left.' @(
  @{ Entry = 'package'; LastSaw = $ClosingJustMe; LastNotSaw = $NoPasteWords; ShareLater = 'absent'; Check = 'fresh' },
  @{ Entry = 'package'; Before = $WriteShareLater; Dialogs = $SharePeopleDialogs; Console = $SharePeopleConsole; Saw = @($AskedWhoElse); MsCallCounts = @{ $SharePeopleCall = 1 }; LastSaw = @($ClosingUpdatePeople); LastNotSaw = $NoPasteWords; ShareLater = 'absent'; Check = 'update' },
  @{ Entry = 'package'; NotSaw = @($AskedWhoElse); NoMsCalls = $NothingShared; LastSaw = @($ClosingUpdate); LastNotSaw = $NoPasteWords; ShareLater = 'absent'; Check = 'update' },
  @{ Entry = 'uninstall'; Before = $WriteShareLater; 'Console-node' = $UninstallNodeConsole; Check = 'uninstalled' })
# The stop for a refused share with named people (spec #295, shareStop kind people): the addresses setup sent, Microsoft's line, and, on the
# PowerShell route alone, where the details are. No bare setup-tool command, and no advice to type one. The dialog rule clicks OK, so a
# failure shows as the asserted words and not as "unexpected dialog".
$StopPeople = "Sharing with ana@example\.com,ben@example\.com didn't work, so these people were not added\."
$SaidShare = 'Microsoft said: The fake ms CLI was told to fail \(FAKE_MS_FAIL=share\)\.'
$BlackWindowDetails = 'The black window shows the details\.'
$NoShareAdvice = @('you can share later with', 'ms app ')
$PeopleStopDialog = @{ Match = '^Sharing with ana@example\.com,ben@example\.com didn''t work'; Click = 'OK' }
$ClosingFailed = @('Its link is copied\. Only you can open it for now, because sharing didn''t work:', 'Setup asks about sharing again the next time you update Mordecai\.')
$ClosingUpdateFailed = @($ClosingUpdate, 'Sharing didn''t work this time\. Setup asks about sharing again the next time you update Mordecai\.')
# "Specific people" with nothing typed: an update's answer that adds nobody and refuses nothing.
$ShareNobodyDialogs = @(@{ Match = '^Mordecai is published\. Who else'; Choose = "Specific people (I'll type their work emails)"; Click = 'OK' }, @{ Match = '^Type their work emails'; Fill = ''; Click = 'OK' })
$ShareNobodyConsole = @(@{ Prompt = 'Type 1, 2 or 3 \[1\]: '; Send = "2`r`n" }, @{ Prompt = 'Type their work emails, separated by commas: '; Send = "`r`n" })
Add-ShareScenario $Share 'share-people-fail' 'Sharing with two people is refused (FAKE_MS_FAIL=share): the stop names the addresses setup sent and repeats Microsoft''s line (on the PowerShell route it says where the details are), gives no command to type, and the closing words say only the Manager can open the link because sharing didn''t work, with the setting left on. An update with no fault asks the sharing question again: "Specific people" with nothing typed makes no share call, ends with the update words, and the setting is gone. An update where the share is refused again ends with the update-failed words, never "Only you", and the setting stays.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'share' }; Dialogs = $SharePeopleDialogs + @($PeopleStopDialog); Console = $SharePeopleConsole; MsCalls = @($SharePeopleCall)
    Saw = @($StopPeople, $SaidShare); NotSaw = $NoShareAdvice; 'Saw-ps' = @($BlackWindowDetails); 'NotSaw-node' = @($BlackWindowDetails)
    LastSaw = $ClosingFailed; LastNotSaw = $NoPasteWords; ShareLater = 'yes'; Check = 'fresh' },
  @{ Entry = 'package'; Dialogs = $ShareNobodyDialogs; Console = $ShareNobodyConsole; Saw = @($AskedWhoElse); NoMsCalls = @('app share', 'app share link create'); NotSaw = $NoShareAdvice
    LastSaw = @($ClosingUpdate); LastNotSaw = $NoPasteWords; ShareLater = 'absent'; Check = 'update' },
  @{ Entry = 'package'; Before = $WriteShareLater; Env = @{ FAKE_MS_FAIL = 'share' }; Dialogs = $SharePeopleDialogs + @($PeopleStopDialog); Console = $SharePeopleConsole; MsCalls = @($SharePeopleCall)
    Saw = @($StopPeople, $SaidShare); NotSaw = $NoShareAdvice; LastSaw = $ClosingUpdateFailed; LastNotSaw = @('Only you'); ShareLater = 'yes'; Check = 'update' })

# The link for the whole organization counts as made only when the call exited 0 and printed an address that is not the app's own (spec #295,
# shareLink). When it was not made, setup shows the link stop (Microsoft's line only when the call failed) and the offer in the same window:
# one dialog on the PowerShell route (buttons Cancel and "Share with people"), the stop printed and a yes/no question on the Node.js route.
# The dialog rules click OK or the named button, so a failure shows as the asserted words and not as "unexpected dialog".
$StopLink = "Microsoft didn't make a link for your whole organization\."
$OfferWords = 'Share it with specific people instead\?'
$SaidLink = 'Microsoft said: The fake ms CLI was told to fail \(FAKE_MS_FAIL=link\)\.'
$SaidLinkUrlFail = 'Microsoft said: The fake ms CLI was told to fail \(FAKE_MS_FAIL=link-url-fail\)\.'
$ShareAddress = 'apps\.fake-ms\.invalid/share/'
$LinkStopDialog = @{ Match = "^Microsoft didn't make a link for your whole organization"; Click = 'Share with people' }
$LinkStopDecline = @{ Match = "^Microsoft didn't make a link for your whole organization"; Click = 'Cancel' }
$OfferConsole = @{ Prompt = 'Share it with specific people instead\? Press Y and Enter for yes, or just Enter for no: ' }
$OfferYes = $OfferConsole + @{ Send = "y`r`n" }
$OfferNo = $OfferConsole + @{ Send = "`r`n" }
Add-ShareScenario $Share 'share-link-fail' 'The link for the whole organization is refused (FAKE_MS_FAIL=link) and the offer is declined: the dialog says Microsoft made no link, repeats Microsoft''s line and ends with the offer; the last message says only the Manager can open the link because sharing didn''t work, with no paste sentence; no share call is made; the setting is left on.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'link' }; Dialogs = $ShareLinkDialogs + @($LinkStopDecline); Console = $ShareLinkConsole + @($OfferNo); MsCalls = @('^app share link create$'); NoMsCalls = @('app share')
    Saw = @($StopLink, $SaidLink, $OfferWords); LastSaw = $ClosingFailed; LastNotSaw = $NoPasteWords; ShareLater = 'yes'; Check = 'fresh' })
Add-ShareScenario $Share 'share-link-url-fail' 'The link call prints a share address and exits 1 (FAKE_MS_FAIL=link-url-fail), the offer is declined: the exit code is read, so the address is not taken as a share link. The same words as share-link-fail, and the last message does not hold the address.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'link-url-fail' }; Dialogs = $ShareLinkDialogs + @($LinkStopDecline); Console = $ShareLinkConsole + @($OfferNo); MsCalls = @('^app share link create$'); NoMsCalls = @('app share')
    Saw = @($StopLink, $SaidLinkUrlFail, $OfferWords); LastSaw = $ClosingFailed; LastNotSaw = $NoPasteWords + @($ShareAddress); ShareLater = 'yes'; Check = 'fresh' })
Add-ShareScenario $Share 'share-link-no-url' 'The link call exits 0, prints no address and writes one warning line to its error stream (FAKE_MS_FAIL=link-no-url), and the offer is accepted with two addresses: the dialog has the same first sentence and no "Microsoft said:" (the call did not fail, so its warning is not a refusal from Microsoft), the one share call carries the cleaned addresses, the last message is the people words, and the setting is gone.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'link-no-url' }; Dialogs = $ShareLinkDialogs + @($LinkStopDialog) + @($SharePeopleDialogs[1]); Console = $ShareLinkConsole + @($OfferYes) + @($SharePeopleConsole[1]); MsCalls = @('^app share link create$', $SharePeopleCall); MsCallCounts = @{ $SharePeopleCall = 1 }
    Saw = @($StopLink, $OfferWords, "Share link created for"); NotSaw = @('Microsoft said:'); LastSaw = @($ClosingPeople); LastNotSaw = $NoPasteWords; ShareLater = 'absent'; Check = 'fresh' })
Add-ShareScenario $Share 'share-link-and-people-fail' 'Both shares are refused (FAKE_MS_FAIL=link,share) and the offer is accepted: the link stop and then the people stop, in that order; the last message is the failed words and the setting is left on.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'link,share' }; Dialogs = $ShareLinkDialogs + @($LinkStopDialog) + @($SharePeopleDialogs[1], $PeopleStopDialog); Console = $ShareLinkConsole + @($OfferYes) + @($SharePeopleConsole[1]); MsCalls = @('^app share link create$', $SharePeopleCall)
    Saw = @("$StopLink[\s\S]*$StopPeople", $SaidLink, $SaidShare); LastSaw = $ClosingFailed; LastNotSaw = $NoPasteWords; ShareLater = 'yes'; Check = 'fresh' })

foreach ($k in $Share.Keys) { $Scenarios[$k] = $Share[$k] }

# ---- The app folder (#307, spec #304): names the build or the hand-over can't read, a network share, a user folder with an & ----
# The app folder sits under an organization-style OneDrive name (Folder, relative to the sandbox), the user folder staying clean.
# FAKE_NPM_BUILD=shim makes the build the real one's: the stand-in npm lays a stub vite with the launcher npm itself writes, and
# `npm run build` goes to the real npm, which runs it through cmd.exe, where an & cuts the launcher's path.
$Shim = @{ FAKE_NPM_BUILD = 'shim' }
$AppFolder = { param($parent) "$parent\Documents\Mordecai" }
$Amp = & $AppFolder 'OneDrive - Smith & Jones'
$Caret = & $AppFolder 'OneDrive - Smith ^ Jones'
$Semicolon = & $AppFolder 'OneDrive - Smith; Jones'
$Percent = & $AppFolder 'OneDrive - Smith%Jones'
$Bracket = & $AppFolder 'OneDrive - Smith [Jones]'
$OddName = & $AppFolder "OneDrive - Zoë Núñez (Org), Inc! a=b O'Brien"
# The stops of the folder check (#308, setup-check.mjs folderStop): the sentence's opening, as the spec words it, any run of spaces
# between words (a window may wrap them). The destination is the user folder here (the sandbox's own, which passes the check). An & is
# optional in them: the harness reads a pop-up through UI Automation, whose name for a label leaves out an & even where the screen shows it
# (UseMnemonic off), so the gate's text rule holds that setting (tests/lint/installer.mjs dialogMnemonicProblems), not a scenario.
$FolderWordsOf = { param($t) (([regex]::Escape($t)) -replace '\\ ', '\s+') -replace '&', '&?' }
$StopCharacters = & $FolderWordsOf "Mordecai can't be set up in this folder: its path has an &, a ^ or a ;"
$StopShare = & $FolderWordsOf "Mordecai can't be set up in this folder: it is on a network share ("
$StopSetupFolder = & $FolderWordsOf "Mordecai can't be set up on this computer yet: the setup folder ("
$ToUserFolder = 'such\s+as\s+your\s+user\s+folder\s+\(.+\),\s+then\s+double-click\s+Install-Mordecai\s+in\s+the\s+moved\s+folder'
$NotTheBuild = @("The app didn't build", 'is not recognized as an internal or external command', 'cannot find the path specified')
# One phase that stops at the folder check: the route it must take, the stop, the destination, none of today's symptoms, and no call of
# Microsoft's setup tool or npm (a stop before the app is installed).
function New-FolderStopPhase([string]$Route, [string]$Stop, [string[]]$Said, [hashtable]$More) {
  $phase = @{ Entry = 'package'; Route = $Route; ExpectStop = $Stop; LastSaw = $Said; NotSaw = $NotTheBuild; NoMsCalls = $EveryMsVerb; NoNpmCalls = $true }
  if ($Route -eq 'node') { $phase.PowerShell = 'blocked' }
  foreach ($k in $More.Keys) { $phase[$k] = $More[$k] }
  return $phase
}
$Scenarios['amp-ps'] = @{
  Description = 'First install from a folder whose parent has an & (OneDrive - Smith & Jones), PowerShell route: setup stops before the setup tool and npm and says the path has an &, a ^ or a ; and where to move the Mordecai folder. (Before #308: cmd cut npm''s launcher for the build tool at the &, and the build failed.)'
  Expect = 'green'
  Phases = @((New-FolderStopPhase 'ps' $StopCharacters @($StopCharacters, $ToUserFolder, 'Smith\s+&?\s*Jones') @{ Folder = $Amp; Env = $Shim }))
}
$Scenarios['amp-node'] = @{
  Description = 'amp-ps where PowerShell is blocked (install-windows.cmd and .mjs).'
  Expect = 'green'
  Phases = @((New-FolderStopPhase 'node' $StopCharacters @($StopCharacters, $ToUserFolder, 'Smith\s+&?\s*Jones') @{ Folder = $Amp; Env = $Shim }))
}
$Scenarios['caret-ps'] = @{
  Description = 'amp-ps with a ^ in the parent: the same stop (before #308 cmd mangled the launcher''s path).'
  Expect = 'green'
  Phases = @((New-FolderStopPhase 'ps' $StopCharacters @($StopCharacters, $ToUserFolder) @{ Folder = $Caret; Env = $Shim }))
}
$Scenarios['caret-node'] = @{
  Description = 'caret-ps where PowerShell is blocked: Install-Mordecai.cmd enters a folder whose path has a ^ and starts install-windows.cmd by a relative name (call "<full path>" reads the path a second time and eats the ^), so setup reaches the same stop as caret-ps. (Before #310 the hand-over printed "The system cannot find the path specified.")'
  Expect = 'green'
  Phases = @((New-FolderStopPhase 'node' $StopCharacters @($StopCharacters, $ToUserFolder) @{ Folder = $Caret; Env = $Shim }))
}
$Scenarios['semicolon-ps'] = @{
  Description = 'amp-ps with a ; in the parent: the same stop (before #308 npm put <folder>\node_modules\.bin on the search path and the ; split it, so the build tool was never found).'
  Expect = 'green'
  Phases = @((New-FolderStopPhase 'ps' $StopCharacters @($StopCharacters, $ToUserFolder) @{ Folder = $Semicolon; Env = $Shim }))
}
$Scenarios['percent-ps'] = @{
  Description = 'Control: a % in the parent, PowerShell route. The PowerShell route installs from it today.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; Folder = $Percent; Env = $Shim; Check = 'fresh' })
}
$Scenarios['percent-node'] = @{
  Description = 'percent-ps where PowerShell is blocked: Install-Mordecai.cmd enters a folder whose path has a % and starts install-windows.cmd by a relative name, so the hand-over no longer reads the path a second time and eats the %. (Before #310 it printed "The system cannot find the path specified.")'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Folder = $Percent; Env = $Shim; Check = 'fresh' })
}
$Scenarios['percent-get-node'] = @{
  Description = 'Get-Mordecai.cmd where PowerShell is blocked, copying the app into a folder with a % in its path (MORDECAI_DIR), then handing over to install-windows.cmd by a relative name from inside that folder (#310).'
  Expect = 'green'
  Phases = @(@{ Entry = 'get-mordecai'; PowerShell = 'blocked'; Folder = $Percent; Env = $Shim; Check = 'fresh' })
}
$Scenarios['bracket-ps'] = @{
  Description = 'A [ and ] in the parent, PowerShell route: the first two lines of install-windows.ps1 read and enter the app folder by literal path (before #309 Resolve-Path and Set-Location read it as a wildcard pattern, found nothing, and Git ran in the Windows PowerShell folder: Setup stopped at "Couldn''t prepare this folder with Git."). The Windows-folder guard stays: a red run would have run Git there.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; Folder = $Bracket; WindowsFolder = $true; Env = $Shim; Check = 'fresh' })
}
$Scenarios['bracket-node'] = @{
  Description = 'Control: bracket-ps where PowerShell is blocked; cmd and Node.js read the path as it is.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Folder = $Bracket; Env = $Shim; Check = 'fresh' })
}
$Scenarios['unc-ps'] = @{
  Description = 'The app folder reached through its network form (\\<this computer>\<drive>$\...), PowerShell route: setup stops before the setup tool and npm and says the folder is on a network share and where to move it. Nothing of the stand-ins may appear in the Windows folder (before #308 cmd fell back to the Windows folder and setup went on to the build).'
  Expect = 'green'
  Phases = @((New-FolderStopPhase 'ps' $StopShare @($StopShare, $ToUserFolder) @{ Folder = (& $AppFolder 'OneDrive - Contoso'); Network = $true; Env = $Shim }))
}
$Scenarios['unc-node'] = @{
  Description = 'unc-ps where PowerShell is blocked: install-windows.mjs reads its own folder as a network path and stops with the same words (before #308 the launcher could not enter the network folder, ran on in the Windows folder, and Git had no repository to prepare there).'
  Expect = 'green'
  Phases = @((New-FolderStopPhase 'node' $StopShare @($StopShare, $ToUserFolder) @{ Folder = (& $AppFolder 'OneDrive - Contoso'); Network = $true; Env = $Shim }))
}
$Scenarios['home-amp-get'] = @{
  Description = 'Get-Mordecai.cmd, PowerShell route, for a person whose Windows user folder has an & (C:\Users\Smith & Jones): the setup folder and the default app folder both hold it. Setup stops before the setup tool (whose launcher is cut at the &) with the setup folder''s words, for IT, and never the characters sentence.'
  Expect = 'green'
  Home = 'Smith & Jones'
  Phases = @((New-FolderStopPhase 'ps' $StopSetupFolder @($StopSetupFolder, 'for\s+your\s+IT\s+admin') @{ Entry = 'get-mordecai'; Env = $Shim; NotSaw = $NotTheBuild + @('its path has an &') }))
}
$Scenarios['odd-name-ps'] = @{
  Description = 'Control: a parent with spaces, accents, parentheses, a comma, an exclamation mark, an equals sign and an apostrophe, PowerShell route. Nothing stops a name that builds.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; Folder = $OddName; Env = $Shim; Check = 'fresh' })
}
$Scenarios['odd-name-node'] = @{
  Description = 'odd-name-ps where PowerShell is blocked.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Folder = $OddName; Env = $Shim; Check = 'fresh' })
}

# A refused icon folder (spec #280): the Desktop, the Start menu (Programs) or both are denied the right to create files, as Defender's
# Controlled folder access or an offline redirected Desktop does. The folders are the sandbox's own (MORDECAI_SHORTCUT_DIR); the rule is reset
# when the sandbox is removed. The install check expects no icons in a refused folder and both icons in the other. Each part of the last
# step runs on its own: the other folder's icons are made, the weekly question is asked (PowerShell route), and the warning, the question's
# last sentence and the closing words name only the places that were made. The warning is answered OK, as its own phase rule says: it is not
# a symptom here, as it is anywhere else.
$DenyDesktop = { param($Sandbox, $AppDir) Set-IconFolderDenied $Sandbox @('Desktop') }
$DenyPrograms = { param($Sandbox, $AppDir) Set-IconFolderDenied $Sandbox @('Programs') }
$DenyBoth = { param($Sandbox, $AppDir) Set-IconFolderDenied $Sandbox @('Desktop', 'Programs') }
$ClosingUpdateLine = 'To update later, double-click Update Mordecai'
$WeeklyQuestion = 'Check for new versions of Mordecai each week'
$IconsWarningDialogs = @(@{ Match = "^Mordecai is published, but setup couldn't put the Update Mordecai and Uninstall Mordecai icons"; Click = 'OK' })
# The words as setup-check.mjs updates-words says them (spec #280), any run of spaces between words (a window may wrap them).
function Get-IconWords([string]$Text) { return ([regex]::Escape($Text)) -replace '\\ ', '\s+' }
$IconsLead = "Mordecai is published, but setup couldn't put the Update Mordecai and Uninstall Mordecai icons"
$DesktopRefused = { param($Program) "Windows refused to change your desktop folder. If your company turned on Controlled folder access, ask your IT admin to allow $Program to change it, then run setup again." }
$ProgramsRefused = { param($Program) "Windows refused to change your Start menu folder. Ask your IT admin to allow $Program to change it, then run setup again." }
foreach ($case in @(
    @{ Name = 'icons-desktop-denied'; What = 'the Desktop'; Before = $DenyDesktop; NoIcons = @('Desktop')
       Lead = "$IconsLead on your desktop."; Reasons = @($DesktopRefused); Update = 'You can update any time with the Update Mordecai icon in the Start menu.'
       Where = 'in the Start menu'; Never = @('on your desktop'); NeverWhere = 'Update Mordecai (icon )?on your desktop' },
    @{ Name = 'icons-programs-denied'; What = 'the Start menu (Programs)'; Before = $DenyPrograms; NoIcons = @('Programs')
       Lead = "$IconsLead in the Start menu."; Reasons = @($ProgramsRefused); Update = 'You can update any time with the Update Mordecai icon on your desktop.'
       Where = 'on your desktop'; Never = @('in the Start menu'); NeverWhere = 'Update Mordecai (icon )?(on your desktop or )?in the Start menu' },
    @{ Name = 'icons-both-denied'; What = 'the Desktop and the Start menu (Programs)'; Before = $DenyBoth; NoIcons = @('Desktop', 'Programs')
       Lead = "$IconsLead on your desktop or in the Start menu."; Reasons = @($DesktopRefused, $ProgramsRefused); Update = 'You can update any time with Update Mordecai in this folder:'
       Where = 'in this folder:'; Path = '[\s|]+\S*\\MordecaiSetup(?![\w\\])'; Never = @('on your desktop', 'in the Start menu'); NeverWhere = 'Update Mordecai (icon )?(on your desktop|in the Start menu)' })) {
  foreach ($route in 'ps', 'node') {
    $program = if ($route -eq 'ps') { 'powershell.exe' } else { 'node.exe' }
    # With neither icon the place is the setup folder, so its path must follow the colon (the sandbox's MordecaiSetup), in every sentence.
    $where = (Get-IconWords $case.Where) + $case.Path
    $warning = (Get-IconWords ((@($case.Lead) + @($case.Reasons | ForEach-Object { & $_ $program }) + @($case.Update)) -join ' ')) + $case.Path
    $phase = @{ Entry = 'package'; Before = $case.Before; NoIcons = $case.NoIcons; Saw = @($warning); NotSaw = @($case.NeverWhere); Check = 'fresh' }
    if ($route -eq 'ps') {
      # The question is asked whatever happened to the icons (answered Cancel, as every run does), with the Module's last sentence;
      # the closing dialog names only a place that was made, and the warning dialog is the Module's.
      $phase.Dialogs = $IconsWarningDialogs
      $phase.Saw += @($WeeklyQuestion, ((Get-IconWords "You can also update any time with $(if ($case.Where -eq 'in this folder:') { 'Update Mordecai ' } else { 'the Update Mordecai icon ' })") + $where))
      $phase.LastSaw = @(((Get-IconWords "$ClosingUpdateLine ") + $where))
      $phase.LastNotSaw = $case.Never
      $description = "fresh-ps where Windows refuses new files in $($case.What): the other icons are still made, the weekly question is still asked, and the warning, the question and the closing dialog name only what was made (spec #280, #285)."
    } else {
      # The route without PowerShell prints its closing lines in the "Setting up updates" step, above the last message's "==== Done".
      $phase.PowerShell = 'blocked'
      $phase.SawInWindow = @("$(Get-IconWords $ClosingUpdateLine)\s+$where[\s\S]*Uninstall\s+Mordecai,\s+next\s+to\s+it,\s+removes\s+Mordecai\s+from\s+this\s+computer\.")
      $description = "$($case.Name)-ps where PowerShell is blocked (install-windows.mjs): the black window's warning is the Module's, naming node.exe, and its closing lines name only what was made (spec #280, #285)."
    }
    $Scenarios["$($case.Name)-$route"] = @{ Description = $description; Expect = 'green'; Phases = @($phase) }
  }
}

# Each code that means the program is there, as winget answers Git.Git: today's path and today's restart words, on today's code
# and after (#321). The route without PowerShell only: on the PowerShell route a code that went in rebuilds PATH from this
# computer's saved PATH, which the PATH rebuild guard refuses.
foreach ($code in $WingetWentInAnswers.Keys) {
  $Scenarios["winget-went-in-$code-node"] = @{
    Description = "bare-computer where winget ends Git's install with $code ($($WingetWentInAnswers[$code])): a code that means the program is there, so setup stops with today's restart words."
    Expect = 'green'
    Phases = @(@{
        Entry = 'package'; PowerShell = 'blocked'; Bare = @('Git.Git'); Winget = @{ 'Git.Git' = @{ Code = $code; Says = $WingetWentInAnswers[$code] } }
        Console = @(@{ Prompt = 'Install it now\? Press Y to install or N to cancel: '; Send = 'Y' })
        ExpectStop = "Setup stopped: the new program was installed, but this window can't find it yet\."
        Saw = @("==== Installing Git[\s\S]*$([regex]::Escape($WingetWentInAnswers[$code]))")
        NotSaw = @('==== Checking for Node', "Windows couldn't install Git")
        LastSaw = @('Close this window and double-click Install-Mordecai again')
        NoMsCalls = $EveryMsVerb
      })
  }
}
# ---- Git Credential Manager (spec #369): the stand-in setup tool refuses registration without it, as the real one does ----
# "app init --repo native" runs the tool's own check (fake-ms/bin/gcm-check.mjs); FAKE_MS_FAIL init-gcm-missing and init-gcm-start make it
# refuse with the not-found and the could-not-be-started sentence whatever the computer holds. Each was recorded red on #370's code with
# the symptom then: the registration stop that sent the person to IT about Copilot Managed Runtime, after the sign-in and both questions.
# Since #372 the registration stop names Git Credential Manager and whose move it is (setup-check.mjs gcm-said), "Microsoft said:" quotes
# the tool's sentence, and nothing after registration runs. The check before the sign-in (#374) moved gcm-not-set-up and gcm-wont-run
# on. mac-scenarios.mjs has the Mac twins, under the same names, and gcm-none, the Mac's own. The sentences are written out as the spec
# has them, any run of spaces between words (a window may wrap them): the harness never imports the installers' Module.
function Get-WordsPattern([string]$Text) { return ([regex]::Escape($Text)) -replace '\\ ', '\s+' }
$GcmNeeds = "Microsoft's setup tool needs Git Credential Manager, the program Git signs in to Microsoft with, and"
$GcmStopMissing = Get-WordsPattern "$GcmNeeds the Git on this computer doesn't use it. Install Git for Windows from git-scm.com and keep its default choices, which include Git Credential Manager, or ask your IT admin to."
$GcmStopWontStart = Get-WordsPattern "$GcmNeeds Windows wouldn't start the one on this computer. Ask your IT admin whether security software blocks it."
$NothingAfterRegister = @('app add data-source', 'app deploy', 'app play', 'app share', 'app share link create')
# One phase that stops at registration with a Git Credential Manager stop: the stop, what Microsoft said, no Copilot Managed Runtime.
function New-GcmStopPhase([string]$Stop, [hashtable]$More, [string[]]$Said = @()) {
  $phase = @{ Entry = 'package'; ExpectStop = $Stop; LastSaw = @($Said); LastNotSaw = @('Copilot Managed Runtime'); NoMsCalls = $NothingAfterRegister }
  foreach ($k in $More.Keys) { $phase[$k] = $More[$k] }
  return $phase
}
function Add-GcmScenario([hashtable]$To, [string]$Name, [string]$Description, [hashtable[]]$Phases) { Add-RouteScenario $To $Name $Description $Phases }

$Gcm = @{}
# The check before the sign-in (#374): a computer whose Git doesn't use Git Credential Manager, or where it won't start, stops before
# any setup-tool call, with the Windows sentence and no "Microsoft said:" line (the tool was never asked).
function New-GcmCheckPhase([string]$Stop, [string]$Mode) {
  return @{ Entry = 'package'; Gcm = $Mode; ExpectStop = $Stop; LastNotSaw = @('Copilot Managed Runtime', 'Microsoft said:'); NotSaw = @("==== Getting Microsoft's setup tool"); NoMsCalls = $EveryMsVerb }
}
Add-GcmScenario $Gcm 'gcm-not-set-up' 'Git Credential Manager on PATH but Git isn''t set to use it (Gcm not-set-up): setup stops before the setup tool, saying to install Git for Windows with its default choices or ask IT.' @(
  (New-GcmCheckPhase $GcmStopMissing 'not-set-up'))
Add-GcmScenario $Gcm 'gcm-wont-run' 'A Git Credential Manager on PATH that Windows won''t start, ahead of Git''s own (Gcm wont-run): setup stops before the setup tool and sends the person to IT.' @(
  (New-GcmCheckPhase $GcmStopWontStart 'wont-run'))
Add-GcmScenario $Gcm 'gcm-said-missing' 'The default computer, where the tool still refuses registration with its not-found sentence (FAKE_MS_FAIL=init-gcm-missing): the stop names Git Credential Manager, not Copilot Managed Runtime, and quotes the tool.' @(
  (New-GcmStopPhase $GcmStopMissing @{ Env = @{ FAKE_MS_FAIL = 'init-gcm-missing' } } @(Get-WordsPattern 'Microsoft said: Git Credential Manager is required for the native app flow but was not found.')))
Add-GcmScenario $Gcm 'gcm-said-start' 'The default computer, where the tool still refuses registration with its could-not-be-started sentence (FAKE_MS_FAIL=init-gcm-start): the stop names Git Credential Manager, not Copilot Managed Runtime, and quotes the tool.' @(
  (New-GcmStopPhase $GcmStopWontStart @{ Env = @{ FAKE_MS_FAIL = 'init-gcm-start' } } @(Get-WordsPattern 'Microsoft said: Git Credential Manager was found but could not be started.')))
foreach ($k in $Gcm.Keys) { $Scenarios[$k] = $Gcm[$k] }

# ---- Windows blocks Microsoft's setup tool (#278) ----
# AppLocker refuses to start the tool: Windows' own "This program is blocked by group policy" as plain text on the error stream, exit 1
# (FAKE_MS_FAIL=version-blocked). Both routes stop with the same words (setup-check.mjs blockedToolStop): Windows blocked it, the rules
# don't allow programs from the setup folder, this is for the IT admin and which paragraph of the guide to give them, then "Windows said:"
# and the refusal line, never "Microsoft said:". Each shell's own closing sentence stays as it was. The setup folder the stop shows is the
# sandbox's (MORDECAI_SETUP_DIR is set, so it is shown as set). The words as the spec has them (Get-WordsPattern, above).
$BlockedStop = (Get-WordsPattern "Microsoft's setup tool didn't start: Windows blocked it. Your organization's rules don't let programs run from the setup folder (") + '[^)]+' + (Get-WordsPattern "). This is for your IT admin: ask them to allow the places listed in INSTALL.md under ""For your IT admin: where AppLocker blocks scripts and programs"".")
$BlockedSaid = Get-WordsPattern 'Windows said: This program is blocked by group policy. For more information, contact your system administrator.'
$NothingAfterTheStartCheck = @('auth status', 'auth login', 'app init', 'app add data-source', 'app deploy', 'app play', 'app share', 'app share link create')
$Blocked = @{}
Add-RouteScenario $Blocked 'fault-tool-blocked' 'fresh-ps where Windows refuses to start the setup tool (FAKE_MS_FAIL=version-blocked, "This program is blocked by group policy"): setup stops saying Windows blocked it, that it is for the IT admin and which paragraph of the guide to give them, quotes Windows as "Windows said:", never "Microsoft said:", and registers, builds and publishes nothing.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'version-blocked' }; ExpectStop = $BlockedStop; LastSaw = @($BlockedSaid) + $PicksUpWhereItStopped; LastNotSaw = @('Microsoft said:') + $NoSessionId; NoMsCalls = $NothingAfterTheStartCheck })
foreach ($k in $Blocked.Keys) { $Scenarios[$k] = $Blocked[$k] }

# ---- A network that checks secure connections (#339) ----
# The stand-in npm fails every install with npm 11's certificate failure (FAKE_NPM_FAIL=cert) until Node.js trusts the computer's
# certificates (the trust option in NODE_OPTIONS), or even then (cert-always). Setup tries once more with that option, keeps it
# for the rest of the run, and changes nothing outside the run. Each runs with npm's logs in the sandbox (NpmLogs) and npm's
# normal cache. The words as the spec says them, any run of spaces between words (Get-WordsPattern, above).
$CertRetryLine = Get-WordsPattern "The network showed a certificate that Node.js doesn't trust. Company networks that check secure connections do this. Setup tries once more, and for the rest of this run it trusts the certificates this computer already trusts, as your browser does."
$CertNpmWords = Get-WordsPattern "Node.js doesn't trust the certificate the network showed, even with the certificates this computer trusts. On a company network, this is for your IT admin: show them the line below. They can give Node.js your company's root certificate (the NODE_EXTRA_CA_CERTS setting). On any other network, stop: don't set up Mordecai over it."
$CertNpmSaid = [regex]::Escape('npm said: self-signed certificate in certificate chain (SELF_SIGNED_CERT_IN_CHAIN)')
$CertToolStop = "Couldn't download Microsoft's setup tool \(@microsoft/cmr-cli@1\.1\.0\)\. $CertNpmWords"
# The whole stop, npm's line after an empty line. The PowerShell route's dialog breaks the paragraph with CRLF CRLF, which the
# harness reads as two line breaks (Read-Dialog folds CRLF); the bytes themselves are proven on npm-stop by tests/lint/installer-network.mjs.
$CertToolStopWhole = @{ LastSaw = @("$CertToolStop\r?\n\r?\n$CertNpmSaid") }
$NpmNetworkWords = 'Check your internet connection, or ask your IT admin whether a proxy is in the way\.'
$CertRetried = "$CertRetryLine[\s\S]*added \d+ packages?"
$Cert = @{}
Add-RouteScenario $Cert 'cert-tool' 'A network that checks secure connections (FAKE_NPM_FAIL=cert): the setup tool''s npm ci fails on the certificate, setup says it tries once more with the certificates this computer trusts, and from then on every npm and ms call carries the trust option; it publishes, and no setting outside the run changed.' @(
  @{ Entry = 'package'; Env = @{ FAKE_NPM_FAIL = 'cert' }; NpmLogs = 'sandbox'; NpmInstalls = @('plain', 'trust', 'trust'); TrustStays = $true; GlobalUnchanged = $true
    SawInWindow = @($CertRetried); NotSaw = @($NpmNetworkWords); Check = 'fresh' }) -BarePs
Add-RouteScenario $Cert 'cert-every-run' 'The trust option lasts one run: a first install on such a network retries the setup tool''s install; the update after it starts without the option again, retries the app''s install with it, and publishes. No setting outside either run changed.' @(
  @{ Entry = 'package'; Env = @{ FAKE_NPM_FAIL = 'cert' }; NpmLogs = 'sandbox'; NpmInstalls = @('plain', 'trust', 'trust'); TrustStays = $true; GlobalUnchanged = $true; SawInWindow = @($CertRetried); Check = 'fresh' },
  @{ Entry = 'package'; Env = @{ FAKE_NPM_FAIL = 'cert' }; NpmLogs = 'sandbox'; NpmInstalls = @('plain', 'trust'); TrustStays = $true; GlobalUnchanged = $true; SawInWindow = @($CertRetried); Check = 'update' }) -BarePs
Add-RouteScenario $Cert 'cert-always' 'A certificate this computer doesn''t trust either (cert-always), with a made-up company package source as npm''s registry: one retry, then the certificate stop with npm''s line, never the package source''s words, and no call to the setup tool.' @(
  (@{ Entry = 'package'; Env = @{ FAKE_NPM_FAIL = 'cert-always'; npm_config_registry = 'https://packages.contoso.invalid/npm/' }; NpmLogs = 'sandbox'; ExpectStop = $CertToolStop
    LastNotSaw = @("didn't have a part", 'contoso\.invalid', '--use-system-ca'); NpmInstalls = @('plain', 'trust'); SawInWindow = @($CertRetryLine); NoMsCalls = $EveryMsVerb; GlobalUnchanged = $true } + $CertToolStopWhole)) -BarePs
Add-RouteScenario $Cert 'cert-keeps-node-options' 'The Manager''s own NODE_OPTIONS (--max-old-space-size=4096) on such a network: the retry adds the trust option after it, and every later call carries both.' @(
  @{ Entry = 'package'; Env = @{ FAKE_NPM_FAIL = 'cert'; NODE_OPTIONS = '--max-old-space-size=4096' }; NpmLogs = 'sandbox'; NpmInstalls = @('plain', 'trust', 'trust'); TrustStays = $true
    NodeOptionsKept = '--max-old-space-size=4096'; SawInWindow = @($CertRetried); Check = 'fresh' }) -BarePs
Add-RouteScenario $Cert 'cert-already-trusted' 'A computer whose NODE_OPTIONS already trusts its certificates (--use-system-ca), on a network whose certificate it doesn''t trust (cert-always): no retry and no retry line, but the rerun line (#331) and the setup tool''s install once more (two installs, both with the option), then the certificate stop with npm''s line.' @(
  (@{ Entry = 'package'; Env = @{ FAKE_NPM_FAIL = 'cert-always'; NODE_OPTIONS = '--use-system-ca' }; NpmLogs = 'sandbox'; ExpectStop = $CertToolStop; NotSaw = @($CertRetryLine)
    NpmInstalls = @('trust', 'trust'); SawInWindow = @("$NpmRerunLine[\s\S]*Setup stopped"); NoMsCalls = $EveryMsVerb } + $CertToolStopWhole)) -BarePs
# Only its purpose (the #340 cross-spec check), as the Mac twin: the stop's wording and the npm calls are other tickets' (#331, #378).
Add-RouteScenario $Cert 'npm-network-unchanged' 'A dropped connection while npm installs the app''s parts (FAKE_NPM_FAIL=install, ECONNRESET): no retry line, no certificate words, and no call with the trust option.' @(
  @{ Entry = 'package'; Env = @{ FAKE_NPM_FAIL = 'install' }; ExpectStop = "Couldn't download the parts the app is built from\."; NotSaw = @($CertRetryLine, $CertNpmWords, 'NODE_EXTRA_CA_CERTS')
    NoTrust = $true }) -BarePs
# Microsoft's setup tool on such a network (#342), with the pinned tool's own sentences (FAKE_MS_FAIL cert-login, cert-init-always,
# cert-init-presented, offline-init): sign-in recovers with the trust option; registering that still fails names certificates or the
# network, never Copilot Managed Runtime, and keeps "Microsoft said:". Exact counts of the tool's calls (MsCallCounts) and which ran with
# the trust option (MsTrust).
$ToolCertLead = Get-WordsPattern "Microsoft's setup tool doesn't trust the certificate the network showed, even with the certificates this computer trusts. On a company network, this is for your IT admin: show them the line below. They can give Node.js your company's root certificate (the NODE_EXTRA_CA_CERTS setting). On any other network, stop: don't set up Mordecai over it."
$ToolOfflineLead = Get-WordsPattern "This computer couldn't reach Microsoft's setup service. Check your internet connection. If it stops here again, this is for your IT admin: a firewall or proxy on your company network may be in the way. Show them the line below."
$SignInAgain = Get-WordsPattern 'A browser opens again: sign in the same way.'
$RegisterNot = "Setup stopped[.:]\s+Microsoft didn't register the app\. "
$SaidTlsTrust = 'Microsoft said: TLS certificate trust failed\. Configure your operating system'
$SaidTlsPresented = 'Microsoft said: The service presented a TLS certificate that could not be validated\. Try again later\.'
$SaidOffline = 'Microsoft said: Network request failed for POST https://api\.fake-ms\.invalid/apps\. DNS lookup failed - unable to resolve hostname\.'
# Never the session ID line, which the black window shows; the tool's "presented" sentence names a session ID in words of its own.
$NoCmr = @('Copilot Managed Runtime', 'Session ID: ', 'Operation ID')
# One phase that stops at registration with the setup tool's certificate stop: one retry with the trust option, the whole stop (the
# lead, an empty line, what Microsoft said), two app init calls and nothing after them.
function New-ToolCertStopPhase([string]$Fail, [string]$Said, [hashtable]$More = @{}) {
  $phase = @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = $Fail }; ExpectStop = "Microsoft didn't register the app\. $ToolCertLead"; LastSaw = @("$RegisterNot$ToolCertLead\r?\n\r?\n$Said")
    LastNotSaw = $NoCmr; SawInWindow = @($CertRetryLine); MsCallCounts = @{ '^app init' = 2; '^app add data-source' = 0 }; MsTrust = @{ '^app init' = @('plain', 'trust') }
    NoMsCalls = $NothingAfterRegister; GlobalUnchanged = $true }
  foreach ($k in $More.Keys) { $phase[$k] = $More[$k] }
  return $phase
}
Add-RouteScenario $Cert 'cert-signin' 'Microsoft''s setup tool can''t trust the network''s certificate at sign-in (FAKE_MS_FAIL=cert-login, the tool''s "TLS certificate trust failed."): setup says it tries once more with the certificates this computer trusts and that a browser opens again, signs in once more with the trust option, keeps it for every later call, and publishes.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'cert-login' }; SawInWindow = @("$CertRetryLine[\s\S]*$SignInAgain[\s\S]*\(fake ms: window check"); NotSaw = @("Sign-in didn't finish")
    MsTrust = @{ '^auth login$' = @('plain', 'trust') }; MsCallCounts = @{ '^auth login$' = 2 }; TrustStays = $true; GlobalUnchanged = $true; Check = 'fresh' }) -BarePs
Add-RouteScenario $Cert 'cert-register-always' 'Registering fails on the certificate even with the computer''s certificates (FAKE_MS_FAIL=cert-init-always): one retry, then the stop names certificates and IT, not Copilot Managed Runtime, and keeps what Microsoft said; nothing is connected. The same with an environment ID typed in.' @(
  (New-ToolCertStopPhase 'cert-init-always' $SaidTlsTrust),
  (New-ToolCertStopPhase 'cert-init-always' $SaidTlsTrust @{ Dialogs = $EnvIdDialogs; Console = $EnvIdConsole; MsCalls = @($EnvIdCall); MsCallCounts = @{ $EnvIdCall = 2; '^app add data-source' = 0 } })) -BarePs
Add-RouteScenario $Cert 'cert-register-presented' 'Registering fails with the tool''s "The service presented a TLS certificate that could not be validated." on both tries (FAKE_MS_FAIL=cert-init-presented): one retry, then the same certificate stop with what Microsoft said.' @(
  (New-ToolCertStopPhase 'cert-init-presented' $SaidTlsPresented)) -BarePs
Add-RouteScenario $Cert 'offline-register' 'Microsoft''s setup tool can''t reach the service when registering (FAKE_MS_FAIL=offline-init, "Network request failed for ... DNS lookup failed"): no retry, and the stop says to check the connection, then IT, never Copilot Managed Runtime, and keeps what Microsoft said.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'offline-init' }; ExpectStop = "Microsoft didn't register the app\. $ToolOfflineLead"; LastSaw = @("$RegisterNot$ToolOfflineLead\r?\n\r?\n$SaidOffline")
    LastNotSaw = $NoCmr; NotSaw = @($CertRetryLine); MsCallCounts = @{ '^app init' = 1; '^app add data-source' = 0 }; NoTrust = $true; NoMsCalls = $NothingAfterRegister }) -BarePs
foreach ($k in $Cert.Keys) { $Scenarios[$k] = $Cert[$k] }

# ---- A network that needs a proxy: npm (#377, #378) ----
# Every phase reads the computer's proxy from a settings fixture (ProxySettings: none by default, manual, manual-source or script),
# whose proxy is a closed port on 127.0.0.1 the harness holds for the phase. The stand-in npm fails every install the way npm does
# when it can't connect (FAKE_NPM_FAIL=offline) until the call goes through that proxy with loopback left out of it, or always
# (offline-always), or until the company source is left out (offline-source), or with a proxy's 407 (proxy-407). Setup tries once
# more through the computer's proxy, keeps it for the rest of the run, and changes nothing outside the run (GlobalUnchanged also
# compares this computer's internet settings and proxy variables). NpmProxied, ProxyStays and NoProxyHas read the stand-ins' logs.
$ProxyRetryLine = Get-WordsPattern "Setup couldn't connect directly. This computer is set to use a proxy, as your browser does, so setup tries once more through it, and uses it for the rest of this run."
$TrustAddOn = Get-WordsPattern "For the rest of this run it also trusts the certificates this computer already trusts, as your browser does."
$LeaveOutLine = Get-WordsPattern "Setup tries once more and leaves out of the proxy the addresses this computer leaves out, as your browser does."
$ProxyAddOn = Get-WordsPattern "It also goes through the proxy this computer is set to use, as your browser does."
$NpmProxyWords = Get-WordsPattern "This computer is set to use a proxy, and the connection through it failed. This is for your IT admin: the proxy may ask for a sign-in, which setup can't give, or it may block npm's package source. Show them the lines starting with ""npm error"" in"
$NpmScriptWords = Get-WordsPattern "This computer finds its proxy through a proxy script, which setup can't read. This is for your IT admin: ask them to put the proxy's address in the HTTPS_PROXY setting for your account. Show them the lines starting with ""npm error"" in"
$ToolCouldnt = "Couldn't download Microsoft's setup tool \(@microsoft/cmr-cli@1\.1\.0\)\."
# The route's own window word after the sentence (ROUTE_WORDS).
$NpmWindowWords = @{ 'LastSaw-ps' = @('in\s+the\s+black\s+window\.'); 'LastSaw-node' = @('in\s+this\s+window\.') }
# The same, then npm's own paragraph after an empty line (#331): what a connection that couldn't find its package source reads like.
$NpmSaidNotFound = 'npm said: getaddrinfo ENOTFOUND <address> \(ENOTFOUND\)'
$NpmSaid407 = 'npm said: E407'
# Today's connection words end "... in <window> say what went wrong."; then npm's paragraph.
$NpmNetworkWindowSaid = @{ 'LastSaw-ps' = @("in\s+the\s+black\s+window\s+say\s+what\s+went\s+wrong\.\r?\n\r?\n$NpmSaidNotFound"); 'LastSaw-node' = @("in\s+this\s+window\s+say\s+what\s+went\s+wrong\.\r?\n\r?\n$NpmSaidNotFound") }
$NpmWindowWordsSaid407 = @{ 'LastSaw-ps' = @("in\s+the\s+black\s+window\.\r?\n\r?\n$NpmSaid407"); 'LastSaw-node' = @("in\s+this\s+window\.\r?\n\r?\n$NpmSaid407") }
$NpmWindowWordsSaid = @{ 'LastSaw-ps' = @("in\s+the\s+black\s+window\.\r?\n\r?\n$NpmSaidNotFound"); 'LastSaw-node' = @("in\s+this\s+window\.\r?\n\r?\n$NpmSaidNotFound") }
$ProxyRetried = "$ProxyRetryLine\s*$TrustAddOn"
$ProxyRecovers = @{ Entry = 'package'; ProxySettings = 'manual'; Env = @{ FAKE_NPM_FAIL = 'offline' }; NpmLogs = 'sandbox'; NpmInstalls = @('plain', 'trust', 'trust'); NpmProxied = @('direct', 'proxy', 'proxy')
  ProxyStays = $true; TrustStays = $true; GlobalUnchanged = $true; SawInWindow = @($ProxyRetried); MsCallCounts = @{ '^app init' = 1; '^app deploy$' = 1 }; Check = 'fresh' }
$ProxyNet = @{}
Add-RouteScenario $ProxyNet 'proxy-npm' 'A network that only works through the proxy this computer is set to use (FAKE_NPM_FAIL=offline, a manual proxy in its settings): the setup tool''s npm ci fails once, setup says it tries once more through that proxy and trusts the computer''s certificates, and every later npm and ms call goes through it with loopback left out; the upload to the loopback Git host works; one registration, one publish; nothing outside the run changed.' @(
  $ProxyRecovers) -BarePs
Add-RouteScenario $ProxyNet 'proxy-npm-again' 'Nothing is remembered: a first install on such a network retries the setup tool''s install through the proxy; the update after it starts direct again, retries the app''s install through the proxy, and publishes.' @(
  $ProxyRecovers,
  @{ Entry = 'package'; ProxySettings = 'manual'; Env = @{ FAKE_NPM_FAIL = 'offline' }; NpmLogs = 'sandbox'; NpmInstalls = @('plain', 'trust'); NpmProxied = @('direct', 'proxy'); ProxyStays = $true; GlobalUnchanged = $true
    SawInWindow = @($ProxyRetried); Check = 'update' }) -BarePs
Add-RouteScenario $ProxyNet 'proxy-npm-fails' 'The proxy this computer is set to use doesn''t get through either (offline-always): one retry through it, then "Couldn''t download Microsoft''s setup tool (...)." and the proxy sentence with npm''s package source and the route''s window; exactly two npm calls and nothing after.' @(
  (@{ Entry = 'package'; ProxySettings = 'manual'; Env = @{ FAKE_NPM_FAIL = 'offline-always' }; NpmLogs = 'sandbox'; ExpectStop = "$ToolCouldnt $NpmProxyWords"; SawInWindow = @($ProxyRetried)
    NpmInstalls = @('plain', 'trust'); NpmProxied = @('direct', 'proxy'); NoMsCalls = $EveryMsVerb; NotSaw = @($NpmRerunLine); GlobalUnchanged = $true } + $NpmWindowWordsSaid)) -BarePs
Add-RouteScenario $ProxyNet 'proxy-npm-407' 'The run already goes through the computer''s proxy (its HTTPS_PROXY is the settings'' proxy), which asks for a sign-in (proxy-407): no retry, and the proxy sentence.' @(
  (@{ Entry = 'package'; ProxySettings = 'manual'; RunProxy = 'fixture'; Env = @{ FAKE_NPM_FAIL = 'proxy-407' }; NpmLogs = 'sandbox'; ExpectStop = "$ToolCouldnt $NpmProxyWords"
    NotSaw = @($ProxyRetryLine, $LeaveOutLine); NpmInstalls = @('plain', 'plain'); SawInWindow = @($NpmRerunLine); NoMsCalls = $EveryMsVerb; GlobalUnchanged = $true } + $NpmWindowWordsSaid407)) -BarePs
Add-RouteScenario $ProxyNet 'proxy-npm-script' 'The computer finds its proxy through a proxy script (ProxySettings script), and npm can''t connect directly: no retry line, and the script sentence; two npm calls (the second reads npm''s words, #331), the rerun line, then the script sentence and npm''s own paragraph.' @(
  (@{ Entry = 'package'; ProxySettings = 'script'; Env = @{ FAKE_NPM_FAIL = 'offline-always' }; NpmLogs = 'sandbox'; ExpectStop = "$ToolCouldnt $NpmScriptWords"
    NotSaw = @($ProxyRetryLine, $LeaveOutLine); NpmInstalls = @('plain', 'plain'); SawInWindow = @($NpmRerunLine); NoMsCalls = $EveryMsVerb; GlobalUnchanged = $true } + $NpmWindowWordsSaid)) -BarePs
Add-RouteScenario $ProxyNet 'proxy-npm-none' 'No proxy setting at all (the default fixture), and npm can''t connect (offline-always): no retry, today''s words byte for byte, then npm''s own paragraph (#331), and two npm calls (the rerun line, then the second run that reads npm''s words).' @(
  (@{ Entry = 'package'; Env = @{ FAKE_NPM_FAIL = 'offline-always' }; NpmLogs = 'sandbox'; ExpectStop = "$ToolCouldnt $NpmNetworkWords"
    NotSaw = @($ProxyRetryLine, $NpmProxyWords, $NpmScriptWords); NpmInstalls = @('plain', 'plain'); SawInWindow = @($NpmRerunLine); NoMsCalls = $EveryMsVerb; GlobalUnchanged = $true } + $NpmNetworkWindowSaid)) -BarePs
Add-RouteScenario $ProxyNet 'proxy-handoff' 'The run starts with what the getter hands on after its retry through the proxy (HTTPS_PROXY, HTTP_PROXY, NO_PROXY with loopback, NODE_USE_ENV_PROXY=1) on a network that only works through it (offline): no retry line, every call passes the first time through the proxy, and it publishes. It holds the hand-on.' @(
  @{ Entry = 'package'; ProxySettings = 'manual'; HandOn = $true; Env = @{ FAKE_NPM_FAIL = 'offline' }; NpmLogs = 'sandbox'; NpmInstalls = @('plain', 'plain'); NpmProxied = @('proxy', 'proxy'); ProxyStays = $true
    NotSaw = @($ProxyRetryLine, $LeaveOutLine); GlobalUnchanged = $true; Check = 'fresh' }) -BarePs
Add-RouteScenario $ProxyNet 'proxy-handoff-source' 'As proxy-handoff, where the computer leaves a made-up company package source out of the proxy and npm reaches it only direct (offline-source): one failed npm call, the leave-out retry line, and the second call''s NO_PROXY holds the source; it publishes.' @(
  @{ Entry = 'package'; ProxySettings = 'manual-source'; HandOn = $true; Env = @{ FAKE_NPM_FAIL = 'offline-source' }; NpmLogs = 'sandbox'; NpmInstalls = @('plain', 'trust', 'trust'); NpmProxied = @('proxy', 'proxy', 'proxy')
    NoProxyHas = 'packages.contoso.invalid'; SawInWindow = @("$LeaveOutLine\s*$TrustAddOn"); NotSaw = @($ProxyRetryLine); GlobalUnchanged = $true; Check = 'fresh' }) -BarePs
Add-RouteScenario $ProxyNet 'proxy-cert' 'A network that checks secure connections (FAKE_NPM_FAIL=cert) on a computer set to use a proxy (manual): the certificate retry line plus the proxy add-on, and the one retry carries both the trust option and the proxy; it publishes.' @(
  @{ Entry = 'package'; ProxySettings = 'manual'; Env = @{ FAKE_NPM_FAIL = 'cert' }; NpmLogs = 'sandbox'; NpmInstalls = @('plain', 'trust', 'trust'); NpmProxied = @('direct', 'proxy', 'proxy'); ProxyStays = $true; TrustStays = $true
    SawInWindow = @("$CertRetryLine\s*$ProxyAddOn"); GlobalUnchanged = $true; Check = 'fresh' }) -BarePs
# Microsoft's setup tool on such a network (#381): the stand-in tool fails the way the pinned tool does when it can't reach the service
# ("Network request failed for ...") until the call runs with NODE_USE_ENV_PROXY=1 and an HTTPS_PROXY (offline-login, offline-init), or
# always, with a line naming a made-up proxy address and user:secret@ (offline-init-always). Setup tries once more through the computer's
# proxy, or tells the tool to use the run's own HTTPS_PROXY when it carries no user name; a stop names the proxy and quotes the tool's line
# cleaned. MsProxied reads the stand-in tool's log; NotLogged holds every harness log to the made-up password. Recorded red on the code
# before #381: proxy-login stopped at "Sign-in didn't finish." with one auth login, proxy-tool-env at "Microsoft didn't register the app."
# with one app init, proxy-tool-env-credential with the unreachable lead ("Check your internet connection"), and proxy-init-fails with
# one app init and the proxy's address in the dialog.
$ToolProxyWords = Get-WordsPattern "This computer is set to use a proxy, and the connection through it failed. This is for your IT admin: the proxy may ask for a sign-in, which setup can't give, or it may block Microsoft's setup service. Show them the line below."
$ToolEnvLine = Get-WordsPattern "Microsoft's setup tool doesn't use the proxy in the HTTPS_PROXY setting by itself, so setup tries once more and tells it to, for the rest of this run."
$SaidOfflineProxy = 'Microsoft said: Network request failed for POST https://api\.fake-ms\.invalid/apps\. Proxy <address> refused the tunnel - connect ECONNREFUSED <address>\.'
Add-RouteScenario $ProxyNet 'proxy-login' 'Microsoft''s setup tool can''t reach the service at sign-in until it goes through the proxy this computer is set to use (FAKE_MS_FAIL=offline-login, a manual proxy): setup says it tries once more through that proxy, that a browser opens again, signs in once more through it, keeps it for every later call, and publishes; nothing outside the run changed.' @(
  @{ Entry = 'package'; ProxySettings = 'manual'; Env = @{ FAKE_MS_FAIL = 'offline-login' }; SawInWindow = @("$ProxyRetried\s*$SignInAgain[\s\S]*\(fake ms: window check"); NotSaw = @("Sign-in didn't finish")
    MsCallCounts = @{ '^auth login$' = 2; '^app deploy$' = 1 }; MsProxied = @{ '^auth login$' = @('direct', 'proxy') }; ProxyStays = $true; TrustStays = $true; GlobalUnchanged = $true; Check = 'fresh' }) -BarePs
Add-RouteScenario $ProxyNet 'proxy-tool-env' 'The run''s own HTTPS_PROXY (a held closed port on 127.0.0.1) with no proxy in this computer''s settings, and Microsoft''s setup tool can''t reach the service while it ignores that setting (offline-init): setup says the tool doesn''t use HTTPS_PROXY by itself and tries once more telling it to; registering recovers, and the install publishes.' @(
  @{ Entry = 'package'; RunProxy = 'fixture'; Env = @{ FAKE_MS_FAIL = 'offline-init' }; SawInWindow = @("$ToolEnvLine\s*$TrustAddOn"); NotSaw = @($ProxyRetryLine, "Microsoft didn't register the app")
    MsCallCounts = @{ '^app init' = 2; '^app deploy$' = 1 }; MsProxied = @{ '^app init' = @('direct', 'proxy') }; ProxyStays = $true; GlobalUnchanged = $true; Check = 'fresh' }) -BarePs
Add-RouteScenario $ProxyNet 'proxy-tool-env-credential' 'The run''s own HTTPS_PROXY carries a made-up user name and password (before a held 127.0.0.1 port), and the setup tool can''t reach the service (offline-init): no retry, so setup never makes the tool send a password; the stop names the proxy, and neither the user name nor the password shows in the window, the dialog or any harness log.' @(
  @{ Entry = 'package'; RunProxy = 'credential'; Env = @{ FAKE_MS_FAIL = 'offline-init' }; ExpectStop = "Microsoft didn't register the app\. $ToolProxyWords"; LastSaw = @("$RegisterNot$ToolProxyWords\r?\n\r?\n$SaidOffline")
    LastNotSaw = $NoCmr; NotSaw = @($ToolEnvLine, $ProxyRetryLine, 'secret', 'user:'); NotLogged = @('secret'); MsCallCounts = @{ '^app init' = 1; '^app add data-source' = 0 }; NoTrust = $true
    NoMsCalls = $NothingAfterRegister; GlobalUnchanged = $true }) -BarePs
Add-RouteScenario $ProxyNet 'proxy-init-fails' 'Registering fails even through the proxy this computer is set to use (offline-init-always, a manual proxy), with a line that names a made-up proxy address and user:secret@: one retry through the proxy, then "Microsoft didn''t register the app." with the proxy sentence and "Microsoft said:" with the line cleaned, never the address, the user name or the password; nothing is connected.' @(
  @{ Entry = 'package'; ProxySettings = 'manual'; Env = @{ FAKE_MS_FAIL = 'offline-init-always' }; ExpectStop = "Microsoft didn't register the app\. $ToolProxyWords"; LastSaw = @("$RegisterNot$ToolProxyWords\r?\n\r?\n$SaidOfflineProxy")
    LastNotSaw = $NoCmr + @('secret', 'proxy\.fake-ms\.invalid', '10\.0\.0\.5'); SawInWindow = @($ProxyRetried); MsCallCounts = @{ '^app init' = 2; '^app add data-source' = 0 }
    MsProxied = @{ '^app init' = @('direct', 'proxy') }; NoMsCalls = $NothingAfterRegister; GlobalUnchanged = $true }) -BarePs
foreach ($k in $ProxyNet.Keys) { $Scenarios[$k] = $ProxyNet[$k] }

# ---- What npm said (#329, #331): one stop for what npm reported, and one more run that reads it ----
# The stand-in npm fails the app's install (install:<sample>) or the setup tool's npm ci from its lock (tool:<sample>) with the npm 11
# error a sample of tests/installer/npm-samples.mjs holds, and writes npm's debug log too (:once fails the first call only; the
# harness gives each phase its own FAKE_NPM_STATE). Each run shows the failed call, the rerun line (#331) and the second run, which
# keeps npm's text for the stop: the Module's words, then npm's own paragraph. Each scenario names one step and one cause; the
# causes are proven in the gate (tests/lint/installer-npm.mjs). The company-source ones set npm_config_registry as company-feed
# does, to a made-up source; none is RealBuild (the stand-in fakes the app's install only when it is off). #387 turns npm-network,
# npm-files and npm-app-control (the app's step on the public source) into skip scenarios later.
$CompanyFeed = 'https://packages.contoso.invalid/npm/'
$FeedHost = 'packages\.contoso\.invalid'
$AppParts = 'the parts the app is built from'
$NoWeek = @('(?i)\bweek\b')
$NoInternetWords = @('Check your internet connection', 'ask your IT admin whether a proxy')
$NoForce = @('(?i)\bforc(e|ing)\b')
$HeldBackFirst = Get-WordsPattern "Couldn't download $AppParts. Your organization's package source (packages.contoso.invalid) didn't have a part this version needs. Such sources often hold new versions back for about a week."
$NetworkFirst = Get-WordsPattern "Couldn't download $AppParts. Check your internet connection, or ask your IT admin whether a proxy is in the way. The lines starting with ""npm error"" in"
$SignInFirst = Get-WordsPattern "Couldn't download Microsoft's setup tool (@microsoft/cmr-cli@1.1.0). Your organization's package source (packages.contoso.invalid) refused this computer's sign-in, so waiting won't help."
$SignInSecond = Get-WordsPattern "This is for your IT admin: ask them to refresh your npm sign-in for packages.contoso.invalid. They can read the lines starting with ""npm error"" in"
$FilesFirst = Get-WordsPattern "Couldn't install $AppParts`: a program on this computer is holding a file npm needs to change. Antivirus or other security software is the usual cause."
$FilesSecond = Get-WordsPattern "Wait a minute and close any program that has files in"
$FilesThird = Get-WordsPattern "open. If it stops here again, ask your IT admin to let your antivirus skip that folder."
$BlockedFirst = Get-WordsPattern "Couldn't install $AppParts. Your organization's app control, or its security software, stopped a program the build needs from starting (esbuild.exe)."
$BlockedSecond = Get-WordsPattern "This is for your IT admin: ask them to allow programs to run from"
$NpmStops = @{}
# Held back by a company source: today's two sentences with each route's own join, then npm's code.
Add-RouteScenario $NpmStops 'npm-held-back' 'The company package source has no such version yet (install:E404, a made-up company source), at the app''s step: today''s held-back words word for word, each route''s own join (a blank line in the dialog, the next line in the black window), then "npm said: E404", the rerun line first, npm''s own line in the window, no npm-error.txt left.' @(
  @{ Entry = 'package'; Env = @{ FAKE_NPM_FAIL = 'install:E404'; npm_config_registry = $CompanyFeed }; NpmLogs = 'sandbox'; ExpectStop = "Couldn't download $AppParts\."
    LastSaw = @($HeldBackFirst, 'npm said: E404'); 'LastSaw-ps' = @('about\s+a\s+week\.\r?\n\r?\nDownload\s+the\s+newest\s+Get-Mordecai\.cmd\s+and\s+run\s+it\s+again,\s+or\s+show\s+your\s+IT\s+admin\s+the\s+lines\s+starting\s+with\s+"npm\s+error"\s+in\s+the\s+black\s+window\.\r?\n\r?\nnpm said: E404')
    'LastSaw-node' = @('about\s+a\s+week\.\r?\nDownload\s+the\s+newest\s+Get-Mordecai\.cmd\s+and\s+run\s+it\s+again,\s+or\s+show\s+your\s+IT\s+admin\s+the\s+lines\s+starting\s+with\s+"npm\s+error"\s+in\s+this\s+window\.\r?\n\r?\nnpm said: E404')
    LastNotSaw = $NoInternetWords; SawInWindow = @($NpmRerunLine, 'npm error code E404'); NpmInstalls = @('plain', 'plain', 'plain'); SetupLacks = @('npm-error.txt'); NoMsCalls = $NothingAfterUpload })
# A connection that dropped on the public source: today's words, then npm's own line, cleaned.
Add-RouteScenario $NpmStops 'npm-network' 'The connection drops while npm gets the app''s parts (FAKE_NPM_FAIL=install, ECONNRESET, the public source): today''s connection words word for word, each route''s window, then "npm said: read ECONNRESET (ECONNRESET)".' @(
  @{ Entry = 'package'; Env = @{ FAKE_NPM_FAIL = 'install' }; NpmLogs = 'sandbox'; ExpectStop = "Couldn't download $AppParts\."
    LastSaw = @($NetworkFirst, 'say\s+what\s+went\s+wrong\.\r?\n\r?\nnpm said: read ECONNRESET \(ECONNRESET\)'); LastNotSaw = $NoWeek
    SawInWindow = @($NpmRerunLine, 'npm error code ECONNRESET'); NpmInstalls = @('plain', 'plain', 'plain'); SetupLacks = @('npm-error.txt'); NoMsCalls = $NothingAfterUpload })
# A sign-in the company source refused, at the setup tool's own step (the lock's npm ci).
Add-RouteScenario $NpmStops 'npm-sign-in-tool' 'The company package source refuses the sign-in at the setup tool''s npm ci (tool:E401, a made-up company source): the sign-in sentence (waiting won''t help, the IT admin refreshes it) and "npm said: Unable to authenticate, ... (E401)", never "Check your internet" or "a week".' @(
  @{ Entry = 'package'; Env = @{ FAKE_NPM_FAIL = 'tool:E401'; npm_config_registry = $CompanyFeed }; NpmLogs = 'sandbox'; ExpectStop = "Couldn't download Microsoft's setup tool"
    LastSaw = @($SignInFirst, $SignInSecond, 'npm said: Unable to authenticate, your authentication token seems to be invalid\. \(E401\)'); LastNotSaw = $NoInternetWords + $NoWeek + $NoForce
    SawInWindow = @($NpmRerunLine, 'npm error code E401'); NpmInstalls = @('plain', 'plain'); SetupLacks = @('npm-error.txt'); NoMsCalls = $EveryMsVerb })
# A file another program holds: the folder is named; with the fault gone the second run of setup finishes with one registration.
Add-RouteScenario $NpmStops 'npm-files' 'Antivirus holds a file while npm installs the app''s parts (install:EBUSY, the public source): the stop says a program is holding a file, names the app folder and what to do, then npm''s own line; run again with the fault gone, setup finishes and registers once.' @(
  @{ Entry = 'package'; Env = @{ FAKE_NPM_FAIL = 'install:EBUSY' }; NpmLogs = 'sandbox'; ExpectStop = "Couldn't install $AppParts`:"
    LastSaw = @($FilesFirst, "$FilesSecond\s+[A-Za-z]:\\[^\r\n]+?\s+$FilesThird", 'npm said: EBUSY: resource busy or locked, rename ''<path>'' -> ''<path>'' \(EBUSY\)'); LastNotSaw = $NoInternetWords + $NoWeek + $NoForce + @('(?i)run setup again')
    SawInWindow = @($NpmRerunLine, 'npm error code EBUSY'); NpmInstalls = @('plain', 'plain', 'plain'); SetupLacks = @('npm-error.txt'); NoMsCalls = $NothingAfterUpload },
  $ResumeAfterUploadStop)
# A program application control stopped: esbuild.exe is named, and the app folder, and it is IT's move.
Add-RouteScenario $NpmStops 'npm-app-control' 'Application control stops the build''s program (install:ESBUILD_UNKNOWN: a nested spawn of esbuild.exe that failed with UNKNOWN, the public source): the stop names esbuild.exe and the app folder (the Mordecai folder, never the setup folder) and says it is the IT admin''s move, then npm''s own line.' @(
  @{ Entry = 'package'; Env = @{ FAKE_NPM_FAIL = 'install:ESBUILD_UNKNOWN' }; NpmLogs = 'sandbox'; ExpectStop = "Couldn't install $AppParts\."
    LastSaw = @($BlockedFirst, "$BlockedSecond\s+[A-Za-z]:\\[^\r\n]+?\\Mordecai-\d[\d.]*\.", 'npm said: spawnSync <path> UNKNOWN'); LastNotSaw = $NoInternetWords + $NoWeek + $NoForce + @('MordecaiSetup')
    SawInWindow = @($NpmRerunLine, 'npm error code 1'); NpmInstalls = @('plain', 'plain', 'plain'); SetupLacks = @('npm-error.txt'); NoMsCalls = $NothingAfterUpload })
# A lock that clears: the first run fails, the second passes, setup finishes, no stop.
Add-RouteScenario $NpmStops 'npm-transient' 'The first install of the app''s parts fails and the second run passes (install:EBUSY:once): the window shows the rerun line, setup finishes, no stop, and no npm-error.txt is left.' @(
  @{ Entry = 'package'; Env = @{ FAKE_NPM_FAIL = 'install:EBUSY:once' }; NpmLogs = 'sandbox'; SawInWindow = @($NpmRerunLine, 'npm error code EBUSY'); NotSaw = @("Setup stopped"); NpmInstalls = @('plain', 'plain', 'plain')
    SetupLacks = @('npm-error.txt'); Check = 'fresh' })
foreach ($k in $NpmStops.Keys) { $Scenarios[$k] = $NpmStops[$k] }

# ---- A network that needs a proxy: setup's upload (#377, #382) ----
# The stand-in setup tool links the copy to an https:// address on a .invalid host (FAKE_MS_FAIL=init-remote-proxy), so the push goes
# to the run's proxy and nowhere else: the closed port the phase holds (RunProxy held: "Failed to connect", at once), or the stand-in Git
# host's proxy, which refuses (403) or asks for a sign-in (407) and counts each CONNECT (ProxySettings stand-in, ProxyAnswer). Setup asks
# the network retry first (retry-env git), tries once more through the computer's proxy, and stops with the upload's proxy sentence;
# PushProxied reads each push's proxy variables from Git's event trace. Each was recorded red on today's code first; proxy-upload-none
# was green there (it holds today's path: Git's own proxy setting, GitProxy held, which setup never reads, and no proxy variable).
$UploadProxyStop = Get-WordsPattern "Couldn't upload your copy to Microsoft. This computer is set to use a proxy, and the connection through it failed. This is for your IT admin: the proxy may ask for a sign-in, which setup can't give, or it may block Git's upload to Microsoft. Show them the line below. Running setup again asks no question it already asked: it builds the app again, then uploads. Git said:"
$UploadTodayStop = Get-WordsPattern "Couldn't upload your copy to Microsoft. This computer couldn't reach Microsoft to upload. Check the network, or ask your IT admin whether it lets Git upload to Microsoft. Running setup again asks no question it already asked: it builds the app again, then uploads. Git said: fatal: unable to access '<address>': Failed to connect to <address> port"
$PushFailedHeld = 'Failed to connect to 127\.0\.0\.1 port \d+'
$ProxyUpload = @{}
# The first push to the held port fails at once; the retry goes through the stand-in proxy, which answers $Answer ($Code), once.
function New-UploadThroughProxy([string]$Answer, [string]$Code) {
  @{ Entry = 'package'; ProxySettings = 'stand-in'; ProxyAnswer = $Answer; RunProxy = 'held'; Env = @{ FAKE_MS_FAIL = 'init-remote-proxy' }; ExpectStop = $UploadProxyStop
    SawInWindow = @("$PushFailedHeld[\s\S]*$ProxyRetried"); LastSaw = @("Git said: fatal: unable to access '<address>': CONNECT tunnel failed, response $Code") + $UploadStopWords
    LastNotSaw = @('127\.0\.0\.1', 'fake-ms\.invalid'); NoPrivateText = $true; PushProxied = @('held', 'stand-in+loopback'); Connects = 1; ConnectTo = 'git.fake-ms.invalid:443'
    NoMsCalls = $NothingAfterUpload; GlobalUnchanged = $true }
}
Add-RouteScenario $ProxyUpload 'proxy-upload-sign-in' 'The run''s own HTTPS_PROXY is a closed port and the computer is set to use the stand-in proxy, which asks for a sign-in (407): the first push fails with "Failed to connect", setup says it tries once more through the computer''s proxy, the second push goes through it with loopback left out (one CONNECT to the .invalid host), and the stop is the upload''s proxy sentence with "Git said:" and no address. Nothing is published.' @(
  (New-UploadThroughProxy 'sign-in' '407')) -BarePs
Add-RouteScenario $ProxyUpload 'proxy-upload-refuse' 'As proxy-upload-sign-in, where the stand-in proxy refuses (403): one retry through the computer''s proxy, then the upload''s proxy sentence.' @(
  (New-UploadThroughProxy 'refuse' '403')) -BarePs
Add-RouteScenario $ProxyUpload 'proxy-upload-direct' 'The run''s own HTTPS_PROXY is the stand-in proxy, which asks for a sign-in (407), and the computer is set to use the same one: one push, no retry, and the upload''s proxy sentence (today it said the cause was unknown).' @(
  @{ Entry = 'package'; ProxySettings = 'stand-in'; ProxyAnswer = 'sign-in'; RunProxy = 'stand-in'; Env = @{ FAKE_MS_FAIL = 'init-remote-proxy' }; ExpectStop = $UploadProxyStop
    NotSaw = @($ProxyRetryLine, $LeaveOutLine); LastSaw = @("Git said: fatal: unable to access '<address>': CONNECT tunnel failed, response 407") + $UploadStopWords
    LastNotSaw = @('127\.0\.0\.1'); NoPrivateText = $true; PushProxied = @('stand-in'); Connects = 1; ConnectTo = 'git.fake-ms.invalid:443'; NoMsCalls = $NothingAfterUpload; GlobalUnchanged = $true }) -BarePs
Add-RouteScenario $ProxyUpload 'proxy-upload-none' 'No proxy setting (the default fixture) and no proxy variable; Git''s own proxy setting is a closed port, so the push can''t connect: one push, no retry, today''s unreachable words byte for byte. It holds today''s path.' @(
  @{ Entry = 'package'; GitProxy = 'held'; Env = @{ FAKE_MS_FAIL = 'init-remote-proxy' }; ExpectStop = $UploadTodayStop
    NotSaw = @($ProxyRetryLine, $LeaveOutLine, (Get-WordsPattern 'This computer is set to use a proxy')); LastSaw = $UploadStopWords; NoPrivateText = $true
    PushProxied = @('direct'); Connects = 0; NoMsCalls = $NothingAfterUpload; GlobalUnchanged = $true }) -BarePs
foreach ($k in $ProxyUpload.Keys) { $Scenarios[$k] = $ProxyUpload[$k] }

# ---- A data policy that leaves one action out of a connector (spec #317) ----
# The stand-in setup tool (FAKE_MS_SKIP, tests/installer/fake-ms/bin/ms.mjs) does what a data policy does: an add for office365 leaves the
# listed method out of the connector's client file, prints "Skipped <n> of <m> actions ...", and exits 0. Setup's connector-code check
# (setup-check.mjs actions, #336) names the action in the window and the closing message. The first two are first installs; the four #334
# scenarios add an update phase (Pristine lets the stand-in put a trimmed file back). The Mac twins are mac-scenarios.mjs CONNECTOR_ACTION_SCENARIOS, under the same names.
$SkippedLine = Get-WordsPattern 'Skipped 1 of'
$BlocksOutlookSend = Get-WordsPattern "Your organization's data policy blocks Send an email (V2) on Office 365 Outlook, so sending email won't work."
$AskItAllow = Get-WordsPattern 'Ask your IT admin to allow it, then update Mordecai.'
function Add-ConnectorActionScenario([hashtable]$To, [string]$Name, [string]$Description, [hashtable[]]$Phases, [string]$Expect = 'green', [string]$ExpectSymptom = '') {
  Add-RouteScenario $To $Name $Description $Phases $Expect $ExpectSymptom
  foreach ($route in 'ps', 'node') { $To["$Name-$route"].Pristine = $true }
}

$ConnectorAction = @{}
# The window shows the tool's Skipped line, then the warning before the "Building the app" step line (#336); the closing message holds the
# warning too: before the link line on the PowerShell route, after the link line (and the Gestalt block) and before "The first time you open it"
# on the Node.js route.
Add-ConnectorActionScenario $ConnectorAction 'connector-action-skipped' 'A first install where the data policy leaves Send an email (V2) out of the Office 365 Outlook code (FAKE_MS_SKIP=office365:SendEmailV2): setup finishes and publishes, the window shows the tool''s Skipped line and then the warning before the Building step line, and the window and the last message name the blocked action, the connector, the feature and whose move it is, in the closing message''s place (before the link line on the PowerShell route; after it, before the first-time paragraph, on the Node.js route).' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_SKIP = 'office365:SendEmailV2' }; NotSaw = @('Setup stopped'); MsCallCounts = @{ '^app deploy$' = 1 }
    SawInWindow = @("$SkippedLine[\s\S]*$BlocksOutlookSend[\s\S]*$AskItAllow[\s\S]*==== Building the app"); LastSaw = @($BlocksOutlookSend, $AskItAllow)
    'LastSaw-ps' = @("$BlocksOutlookSend[\s\S]*$AskItAllow[\s\S]*Its link is copied"); 'LastSaw-node' = @("Its link is copied[\s\S]*$BlocksOutlookSend[\s\S]*$AskItAllow[\s\S]*The first time you open it"); Check = 'fresh' })
Add-ConnectorActionScenario $ConnectorAction 'connector-action-unused-skipped' 'A first install where the data policy leaves out an action Mordecai does not call (FAKE_MS_SKIP=office365:SharedMailboxSendEmailV2): the window shows the tool''s Skipped line and nothing about a data policy; setup finishes as it always did.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_SKIP = 'office365:SharedMailboxSendEmailV2' }; NotSaw = @('Setup stopped', 'data policy blocks')
    SawInWindow = @($SkippedLine); LastNotSaw = @('data policy blocks'); Check = 'fresh' })

# An update connects a connector once more when a data policy left an action out of it (#334): "ask your IT admin, then update Mordecai" is true.
# Phase one is a first install with the action dropped (it finishes and publishes: one add for office365, no second connection); phase two is
# the update (resume-connect: Test-Install -Update -AddsAllowed). The calls are counted per connector (MsCallCounts), and the files are read
# back (AppFileCounts: the method, one registration reference) or held byte for byte (AppFilesKept).
$AddOffice365 = '^app add data-source --connector shared_office365 '
$OutlookFile = 'generated/services/Office365OutlookService.ts'
$SendEmailMethod = 'public static async SendEmailV2\('
$Office365Reference = 'apis/shared_office365"'
$ConnectingAgain = Get-WordsPattern 'Connecting office365 again'
$ConnectAgainSentence = Get-WordsPattern 'Setup connects office365 again, in case your IT admin has allowed the blocked action since. If it asks which connection to use, choose the one you chose before.'
$ConnectAgainFailed = Get-WordsPattern "Setup couldn't connect office365 again, so that part stays as it was."
$FirstSkipped = @{ Entry = 'package'; Env = @{ FAKE_MS_SKIP = 'office365:SendEmailV2' }; NotSaw = @('Setup stopped', 'Connecting office365 again'); MsCallCounts = @{ $AddOffice365 = 1 }
  AppFileCounts = @{ $OutlookFile = @{ $SendEmailMethod = 0 } }; Check = 'fresh' }
$UpdateAgain = @{ Entry = 'package'; 'Saw-ps' = $UpdateWordsPs; 'Saw-node' = $UpdateWordsNode; NotSaw = $NoFirstInstallWords + @('Setup stopped'); Check = 'resume-connect' }
# The warning (#336): in the window and in the closing message while the action is still blocked, in neither once IT has allowed it.
$StillBlockedWords = @{ SawInWindow = @($BlocksOutlookSend, $AskItAllow); LastSaw = @($BlocksOutlookSend, $AskItAllow) }
$UpdateAllowed = $UpdateAgain.Clone()
$UpdateAllowed.NotSaw = $UpdateAgain.NotSaw + $NoDataPolicyWords
$UpdateAllowed.LastNotSaw = $NoDataPolicyWords
Add-ConnectorActionScenario $ConnectorAction 'connector-action-allowed-again' 'A first install where the data policy leaves Send an email (V2) out (FAKE_MS_SKIP), then IT allows it and the update runs (no skip): office365 is connected exactly once more, the step line and the sentence show in the window, setup does not stop, the client file holds SendEmailV2 again, and the registration holds one office365 reference.' @(
  $FirstSkipped,
  ($UpdateAllowed + @{ SawInWindow = @($ConnectingAgain, $ConnectAgainSentence); MsCallCounts = @{ $AddOffice365 = 1 }
    AppFileCounts = @{ $OutlookFile = @{ $SendEmailMethod = 1 }; 'ms.config.json' = @{ $Office365Reference = 1 } } }))
Add-ConnectorActionScenario $ConnectorAction 'connector-action-still-blocked' 'The same first install, then an update where the action is still blocked (FAKE_MS_SKIP still on): one second connection of office365, no loop, no stop, and the client file is still without the method.' @(
  $FirstSkipped,
  ($UpdateAgain + @{ Env = @{ FAKE_MS_SKIP = 'office365:SendEmailV2' }; SawInWindow = @($ConnectingAgain, $ConnectAgainSentence) + $StillBlockedWords.SawInWindow; LastSaw = $StillBlockedWords.LastSaw; MsCallCounts = @{ $AddOffice365 = 1 }
    AppFileCounts = @{ $OutlookFile = @{ $SendEmailMethod = 0 }; 'ms.config.json' = @{ $Office365Reference = 1 } } }))
Add-ConnectorActionScenario $ConnectorAction 'connector-action-resume' 'A first install with the action dropped that stops at the build (FAKE_NPM_FAIL=build), then runs again as a first install: no second connection (no add of office365 at all) and none of the connect-again words, as the policy has not changed since the run before.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_SKIP = 'office365:SendEmailV2'; FAKE_NPM_FAIL = 'build' }; ExpectStop = $BuildStop; MsCallCounts = @{ $AddOffice365 = 1 } },
  @{ Entry = 'package'; 'Saw-ps' = $FirstInstallWordsPs; 'Saw-node' = $FirstInstallWordsNode; NotSaw = $NoUpdateWords + @('Setup stopped', 'Connecting office365 again', 'connects office365 again', 'connect office365 again')
    MsCallCounts = @{ $AddOffice365 = 0 }; SawInWindow = $StillBlockedWords.SawInWindow; LastSaw = $StillBlockedWords.LastSaw; Check = 'resume' })
Add-ConnectorActionScenario $ConnectorAction 'connector-action-reconnect-failed' 'An update where the second connection fails late (FAKE_MS_FAIL=data-source-late:office365: a half-written client file and registration, then the failure): the update finishes, says the tool could not connect office365 again, and the client file and ms.config.json equal their state before the update, byte for byte.' @(
  $FirstSkipped,
  ($UpdateAgain + @{ Env = @{ FAKE_MS_FAIL = 'data-source-late:office365' }; SawInWindow = @($ConnectingAgain, $ConnectAgainSentence, $ConnectAgainFailed); MsCallCounts = @{ $AddOffice365 = 1 }
    AppFilesKept = @($OutlookFile, 'ms.config.json') }))
Add-ConnectorActionScenario $ConnectorAction 'connector-action-reconnect-keeps-added' 'The same first install, then an update that turns Ask Gestalt on (MORDECAI_GESTALT=1) and whose second connection of office365 fails late (FAKE_MS_FAIL=data-source-late:office365): the rollback puts back what the second connection changed, not the connector the update had just added, so ms.config.json still holds one Copilot Studio reference and the connector code of office365 equals its state before that call.' @(
  $FirstSkipped,
  ($UpdateAgain + @{ Env = @{ MORDECAI_GESTALT = '1'; FAKE_MS_FAIL = 'data-source-late:office365' }; SawInWindow = @($ConnectingAgain, $ConnectAgainSentence, $ConnectAgainFailed); Gestalt = 'added'
    MsCallCounts = @{ $AddOffice365 = 1; '^app add data-source --connector shared_microsoftcopilotstudio ' = 1 }
    AppFileCounts = @{ 'ms.config.json' = @{ 'apis/shared_microsoftcopilotstudio"' = 1 } } }))
foreach ($k in $ConnectorAction.Keys) { $Scenarios[$k] = $ConnectorAction[$k] }

# Git installed for one user (#322), route without PowerShell only: Git for Windows installs into the per-user Git folder for a
# standard user. Before #323 install-windows.cmd looked only in Program Files and stopped with the restart words right after the
# Git step; it now also looks in the per-user Git folder. Each scenario holds the run to that path: on to the Node.js check,
# whose answer is the default (exit 0, nothing installed), and Node.js's restart words. No PowerShell twin: that route rebuilds PATH from this computer's saved PATH, which
# the PATH rebuild guard refuses, and the real per-user installer writes that saved PATH.
$RestartStop = "Setup stopped: the new program was installed, but this window can't find it yet\."
$UserGitPhase = @{
  Entry = 'package'; PowerShell = 'blocked'; Bare = @('Git.Git', 'OpenJS.NodeJS.LTS')
  Console = @(@{ Prompt = 'Install it now\? Press Y to install or N to cancel: '; Send = 'Y' })
  ExpectStop = "==== Checking for Node\.js[\s\S]*$RestartStop"
  Saw = @("==== Installing Git[\s\S]*==== Checking for Node\.js[\s\S]*==== Installing Node\.js[\s\S]*this window can't find it yet")
  NotSaw = @("Windows couldn't install Git")
  LastSaw = @('Close this window and double-click Install-Mordecai again')
  NoMsCalls = $EveryMsVerb
}
# Setup's own Node.js (#326), route without PowerShell: when winget can't install Node.js (or isn't there), setup asks to download
# the pinned Node.js into the setup folder. A zip of the harness's own Node.js stands in for nodejs.org (NodeDownload).
$NodeLeverLine = 'Setup is using the downloads list named by MORDECAI_DOWNLOADS, not its own\.'
$NodeStepLines = '==== Downloading Node\.js \d+\.\d+\.\d+ from nodejs\.org[\s\S]*==== Checking the download against the checksum nodejs\.org published[\s\S]*==== Unpacking Node\.js into the setup folder[\s\S]*Node\.js \d+\.\d+\.\d+ is ready in the setup folder\. Setup uses it for Mordecai only\.'
$NodeQuestion = 'Setup can download Node\.js \d+\.\d+\.\d+ from nodejs\.org into the setup folder and use it for Mordecai only\.\s+That\s+needs no administrator and changes nothing else on this computer\.'
$NodeWingetCause = "Windows couldn't install Node\.js \(winget ended with code 0x8A15010C\)\."
$NodeLeftovers = @('node-download.zip', 'node-unpack')
$NodeStops = @{
  missing = "Couldn't download Node\.js from nodejs\.org\. Check your internet connection and double-click Install-Mordecai again\. If it stops here again, ask your IT admin whether nodejs\.org is blocked, or ask them to install Node\.js $NodeFloor or newer \(an LTS version\) on this computer\."
  mismatch = "The Node\.js download didn't match the checksum nodejs\.org published, so setup deleted it without running it\. Double-click Install-Mordecai again to download it once more\. If it stops here again, something on your network changes downloads: ask your IT admin to install Node\.js $NodeFloor or newer \(an LTS version\) on this computer\."
  unchecked = "Setup couldn't check the Node\.js download against the checksum nodejs\.org published, so it kept nothing and ran nothing\. Ask your IT admin to install Node\.js $NodeFloor or newer \(an LTS version\) on this computer, then double-click Install-Mordecai again\."
  wontRun = "Node\.js was downloaded, but Windows wouldn't run it from your user folder\. Installing Node\.js for everyone on this computer needs an administrator: ask your IT admin to install Node\.js $NodeFloor or newer \(an LTS version\), then double-click Install-Mordecai again\."
}
$NodeYes = @{ Prompt = 'Mordecai needs Node\.js[\s\S]*Install it now\? Press Y to install or N to cancel: '; Send = 'Y' }
$DownloadYes = @{ Prompt = 'Download it now\? Press Y to download or N to cancel: '; Send = 'Y' }
# A copy of a phase with some keys set again.
function Join-Phase($Base, $More) { $h = @{} + $Base; foreach ($k in $More.Keys) { $h[$k] = $More[$k] }; return $h }
# Git kept, Node.js missing, the administrator box refused (0x8A15010C), a yes to the download: the fallback, from the stand-in.
$NodeFallbackPhase = @{
  Entry = 'package'; PowerShell = 'blocked'; Bare = @('OpenJS.NodeJS.LTS'); KeepGit = $true; Winget = @{ 'OpenJS.NodeJS.LTS' = $WingetCancelled }
  NodeDownload = 'ok'; Console = @($NodeYes, $DownloadYes); NoLocalPath = $true; GlobalUnchanged = $true
  Saw = @("If Windows asks for an administrator's name and password and you don't have them, click No: setup then offers\s+another way\.[\s\S]*$NodeLeverLine[\s\S]*$NodeWingetCause[\s\S]*$NodeQuestion[\s\S]*$NodeStepLines")
  NotSaw = @("can't find it yet", 'download page opens now')
  SetupHas = @('node\node.exe', 'node-version'); SetupLacks = $NodeLeftovers; Check = 'fresh'
}
# A download stop: the run's words, nothing left of the download, and no Node.js folder made.
function New-NodeStopPhase([string]$Variant, [string]$Stop, [string[]]$NotSaw = @()) {
  return Join-Phase $NodeFallbackPhase @{ NodeDownload = $Variant; ExpectStop = ("Setup stopped: $Stop" -replace ' ', '\s+'); Saw = @(); NotSaw = $NotSaw
    SetupHas = @(); SetupLacks = $NodeLeftovers + @('node'); NoMsCalls = $EveryMsVerb; Check = $null }
}
# The uninstaller where PowerShell is blocked, after a fallback install: the setup folder goes, Node.js with it.
$UninstallNodePhase = @{ Entry = 'uninstall'; PowerShell = 'blocked'; Console = @(@{ Prompt = 'Press Y to uninstall or N to cancel: '; Send = 'Y' }, @{ Prompt = 'Press any key to continue \. \. \. '; Close = $true; Done = $true }); Saw = @('Mordecai is uninstalled'); Check = 'uninstalled' }
# A setup tool that isn't the lock's in the setup folder, so the next update replaces it (and only it) once: the installed tool
# says it is an earlier version (setup-check.mjs toolState reads the tool's own package.json in node_modules, not the setup folder's).
$SeedOtherTool = {
  param($Sandbox, $AppDir)
  $installed = Join-Path $Sandbox.Setup 'node_modules\@microsoft\cmr-cli\package.json'
  if (-not (Test-Path -LiteralPath $installed)) { throw "No setup tool to make earlier: $installed" }
  $text = [IO.File]::ReadAllText($installed)
  $earlier = ([regex]'("version"\s*:\s*)"[^"]*"').Replace($text, '${1}"0.0.1"', 1)
  if ($earlier -eq $text) { throw "The setup tool's package.json has no version to change: $installed" }
  [IO.File]::WriteAllText($installed, $earlier)
}
$Scenarios['node-fallback-node'] = @{
  Description = 'A computer with Git but no Node.js, PowerShell blocked: the Manager clicks No in the administrator box (0x8A15010C), then says yes to the download. The downloads-list line, the cause line, the three step lines and the ready line, in order; a fresh install finishes on setup''s own Node.js. The setup folder holds node and node-version, the zip and node-unpack are gone, Program Files is unchanged, winget was asked once, the saved PATH is untouched, and no line shows the local app-data path.'
  Expect = 'green'
  Phases = @($NodeFallbackPhase)
}
$Scenarios['node-fallback-no-winget-node'] = @{
  Description = 'node-fallback-node on a computer with no winget at all: the no-winget cause line (not the download page), then the download, and the install finishes.'
  Expect = 'green'
  Phases = @(Join-Phase $NodeFallbackPhase @{ Bare = @(); Winget = $null; NoWinget = $true; Console = @($DownloadYes)
      Saw = @("$NodeLeverLine[\s\S]*Windows can't install Node\.js here: winget, the program Windows installs it with, isn't on this computer\.[\s\S]*$NodeQuestion[\s\S]*$NodeStepLines")
      NotSaw = @('Mordecai needs Node', 'download page opens now', "can't find it yet") })
}
$Scenarios['node-fallback-older-node'] = @{
  Description = 'node-fallback-node where Node.js 22 is on PATH: the cause lines say "This computer has Node.js 22, and Mordecai needs 24 or newer." and that winget couldn''t install it; setup''s own Node.js is used for Mordecai and the install finishes.'
  Expect = 'green'
  Phases = @(Join-Phase $NodeFallbackPhase @{ OldNode = $true
      Saw = @("This computer has Node\.js 22, and Mordecai needs $NodeFloor or newer\.[\s\S]*$NodeWingetCause[\s\S]*$NodeStepLines") })
}
$Scenarios['node-fallback-wow64-node'] = @{
  Description = 'node-fallback-node in a 32-bit window on 64-bit Windows (Window = wow64: x86, with PROCESSOR_ARCHITEW6432 = AMD64): no 32-bit stop, the win-x64 file is fetched (the list''s win-arm64 line has no file) and the install finishes.'
  Expect = 'green'
  Phases = @(Join-Phase $NodeFallbackPhase @{ Window = 'wow64'; NotSaw = @('32-bit', "can't find it yet") })
}
$Scenarios['node-fallback-update-node'] = @{
  Description = 'node-fallback-node, then the Update Mordecai icon: no winget request, no download, the "Using Node.js" line and an update; then an update that replaces the setup tool keeps setup''s own Node.js; then the uninstaller leaves no setup folder.'
  Expect = 'green'
  Phases = @($NodeFallbackPhase,
    @{ Entry = 'update-icon'; PowerShell = 'blocked'; Bare = @(); KeepGit = $true; NodeDownload = 'ok'; NoLocalPath = $true; GlobalUnchanged = $true
      Saw = @('Using Node\.js \d+\.\d+\.\d+ from the setup folder, where setup put it earlier\.') + $UpdateWordsNode
      NotSaw = @('==== Downloading', 'Download it now', 'Mordecai needs Node') + $NoFirstInstallWords + $UpdateIconNotShown
      SetupHas = @('node\node.exe', 'node-version'); MsCallCounts = $OneDeploy; Check = 'update' },
    @{ Entry = 'update-icon'; PowerShell = 'blocked'; Bare = @(); KeepGit = $true; Before = $SeedOtherTool; ToolReplaced = $true; NoLocalPath = $true
      Saw = @('Using Node\.js \d+\.\d+\.\d+ from the setup folder') + $UpdateWordsNode; NotSaw = @('==== Downloading') + $NoFirstInstallWords + $UpdateIconNotShown
      SetupHas = @('node\node.exe', 'node-version'); MsCallCounts = $OneDeploy; Check = 'update' },
    $UninstallNodePhase)
}
$Scenarios['node-fallback-stopped-node'] = @{
  Description = 'node-fallback-node where npm fails before the setup tool installs (FAKE_NPM_FAIL=cert-always): setup stops after its own Node.js is ready, then the uninstaller leaves no setup folder.'
  Expect = 'green'
  Phases = @((Join-Phase $NodeFallbackPhase @{ Env = @{ FAKE_NPM_FAIL = 'cert-always' }; ExpectStop = "Setup stopped: Couldn't download"; NoMsCalls = @('app deploy'); Check = $null }),
    $UninstallNodePhase)
}
$Scenarios['node-fallback-stale-node'] = @{
  Description = 'node-fallback-node where the setup folder already holds a node folder whose node.exe reports v22 (a stale copy): it isn''t used, and the fallback replaces it and finishes.'
  Expect = 'green'
  Phases = @(Join-Phase $NodeFallbackPhase @{ Before = { param($Sandbox, $AppDir) Add-StaleSetupNode $Sandbox }; NotSaw = @('Using Node\.js', "can't find it yet") })
}
$Scenarios['node-fallback-cancel-node'] = @{
  Description = 'node-fallback-node where the Manager answers N to the download: "Setup cancelled. Nothing more was changed." and nothing is downloaded or marked.'
  Expect = 'green'
  Phases = @(Join-Phase $NodeFallbackPhase @{ Console = @($NodeYes, @{ Prompt = 'Download it now\? Press Y to download or N to cancel: '; Send = 'N' })
      ExpectStop = 'Setup cancelled\. Nothing more was changed\.'; Saw = @("$NodeWingetCause[\s\S]*$NodeQuestion"); NotSaw = @('==== Downloading')
      SetupHas = @(); SetupLacks = $NodeLeftovers + @('node', 'node-version'); NoMsCalls = $EveryMsVerb; Check = $null })
}
$Scenarios['node-download-missing-node'] = @{
  Description = 'node-fallback-node where the download fails (the stand-in folder has no zip): the download stop, and nothing of the download is left.'
  Expect = 'green'
  Phases = @(New-NodeStopPhase 'missing' $NodeStops.missing @('==== Checking the download'))
}
$Scenarios['node-download-mismatch-node'] = @{
  Description = 'node-fallback-node where the zip doesn''t match the pinned checksum: the mismatch stop, nothing unpacked or left.'
  Expect = 'green'
  Phases = @(New-NodeStopPhase 'mismatch' $NodeStops.mismatch @('==== Unpacking'))
}
$Scenarios['node-download-unchecked-node'] = @{
  Description = 'node-fallback-node where the downloads list has no line for this chip, then where its hash has 63 characters: the couldn''t-check stop before the question, nothing copied, unpacked or left.'
  Expect = 'green'
  Phases = @((New-NodeStopPhase 'no-chip' $NodeStops.unchecked @('Download it now', '==== Downloading', '==== Unpacking')),
    (New-NodeStopPhase 'short-hash' $NodeStops.unchecked @('Download it now', '==== Downloading', '==== Unpacking')))
}
$Scenarios['node-download-wont-run-node'] = @{
  Description = 'node-fallback-node where the zip''s node.exe isn''t a program: the wouldn''t-run stop, and nothing of the download is left.'
  Expect = 'green'
  Phases = @(New-NodeStopPhase 'wont-run' $NodeStops.wontRun)
}

# Setup's own Node.js on the PowerShell route (#327): the same fallback, the same words, in dialogs. Every package id answers a code
# that didn't go in (or the computer has no winget), so the run never reaches the PATH rebuild (Get-PathRebuildRisk). The node-*
# twins above are the route without PowerShell's.
$NodeInstallClick = @{ Match = '^Mordecai needs Node\.js[^\n]*Install it now\?'; Click = 'Install' }
$NodeDownloadClick = @{ Match = 'Setup can download Node\.js'; Click = 'Download' }
$NoWingetAnswers = @{ 'Git.Git' = $WingetBlocked; 'OpenJS.NodeJS.LTS' = $WingetBlocked }
$NodeFallbackPhasePs = @{
  Entry = 'package'; Bare = @('OpenJS.NodeJS.LTS'); KeepGit = $true; Winget = @{ 'Git.Git' = $WingetBlocked; 'OpenJS.NodeJS.LTS' = $WingetCancelled }
  NodeDownload = 'ok'; Dialogs = @($NodeInstallClick, $NodeDownloadClick); NoLocalPath = $true; GlobalUnchanged = $true
  Saw = @("If Windows asks for an administrator's name and password and you don't have them, click No: setup then offers\s+another way\.[\s\S]*$NodeLeverLine[\s\S]*$NodeWingetCause[\s\S]*$NodeQuestion[\s\S]*$NodeStepLines")
  NotSaw = @('cannot find it yet', 'was not found', 'Open download page')
  SetupHas = @('node\node.exe', 'node-version'); SetupLacks = $NodeLeftovers; Check = 'fresh'
}
function New-NodeStopPhasePs([string]$Variant, [string]$Stop, [string[]]$NotSaw = @()) {
  return Join-Phase $NodeFallbackPhasePs @{ NodeDownload = $Variant; ExpectStop = ("Setup stopped: $Stop" -replace ' ', '\s+'); LastSaw = @($Stop); Saw = @(); NotSaw = $NotSaw
    SetupHas = @(); SetupLacks = $NodeLeftovers + @('node'); NoMsCalls = $EveryMsVerb; Check = $null }
}
$Scenarios['node-fallback'] = @{
  Description = 'node-fallback-node on the PowerShell route: the Manager clicks No in the administrator box (0x8A15010C), then Download in the download dialog. The downloads-list line, the cause line and the question in that dialog, the three step lines and the ready line in the black window; a fresh install finishes on setup''s own Node.js. The setup folder holds node and node-version, the zip and node-unpack are gone, Program Files is unchanged, the saved PATH is untouched, and nothing shown holds the local app-data path.'
  Expect = 'green'
  Phases = @($NodeFallbackPhasePs)
}
$Scenarios['node-fallback-no-winget'] = @{
  Description = 'node-fallback on a computer with no winget at all: the no-winget cause line (not the download page), then Download, and the install finishes.'
  Expect = 'green'
  Phases = @(Join-Phase $NodeFallbackPhasePs @{ Bare = @(); Winget = $null; NoWinget = $true; Dialogs = @($NodeDownloadClick)
      Saw = @("$NodeLeverLine[\s\S]*Windows can't install Node\.js here: winget, the program Windows installs it with, isn't on this computer\.[\s\S]*$NodeQuestion[\s\S]*$NodeStepLines")
      NotSaw = @('Mordecai needs Node', 'Open download page', 'cannot find it yet', 'was not found') })
}
$Scenarios['node-fallback-older'] = @{
  Description = 'node-fallback where Node.js 22 is on PATH: the cause lines say "This computer has Node.js 22, and Mordecai needs 24 or newer." and that winget couldn''t install it; setup''s own Node.js is used for Mordecai and the install finishes.'
  Expect = 'green'
  Phases = @(Join-Phase $NodeFallbackPhasePs @{ OldNode = $true
      Saw = @("This computer has Node\.js 22, and Mordecai needs $NodeFloor or newer\.[\s\S]*$NodeWingetCause[\s\S]*$NodeStepLines") })
}
$Scenarios['node-fallback-update'] = @{
  Description = 'node-fallback, then the Update Mordecai icon: no winget request, no download, the "Using Node.js" line and an update; then an update that replaces the setup tool keeps setup''s own Node.js; then the uninstaller leaves no setup folder.'
  Expect = 'green'
  Phases = @($NodeFallbackPhasePs,
    @{ Entry = 'update-icon'; Bare = @(); KeepGit = $true; Winget = $NoWingetAnswers; NodeDownload = 'ok'; NoLocalPath = $true; GlobalUnchanged = $true
      Saw = @('Using Node\.js \d+\.\d+\.\d+ from the setup folder, where setup put it earlier\.') + $UpdateWordsPs
      NotSaw = @('==== Downloading', 'Setup can download', 'Mordecai needs Node') + $NoFirstInstallWords + $UpdateIconNotShown
      SetupHas = @('node\node.exe', 'node-version'); MsCallCounts = $OneDeploy; Check = 'update' },
    @{ Entry = 'update-icon'; Bare = @(); KeepGit = $true; Winget = $NoWingetAnswers; Before = $SeedOtherTool; ToolReplaced = $true; NoLocalPath = $true
      Saw = @('Using Node\.js \d+\.\d+\.\d+ from the setup folder') + $UpdateWordsPs; NotSaw = @('==== Downloading') + $NoFirstInstallWords + $UpdateIconNotShown
      SetupHas = @('node\node.exe', 'node-version'); MsCallCounts = $OneDeploy; Check = 'update' },
    @{ Entry = 'uninstall'; Check = 'uninstalled' })
}
$Scenarios['node-fallback-stale'] = @{
  Description = 'node-fallback where the setup folder already holds a node folder whose node.exe reports v22 (a stale copy): it isn''t used, and the fallback replaces it and finishes.'
  Expect = 'green'
  Phases = @(Join-Phase $NodeFallbackPhasePs @{ Before = { param($Sandbox, $AppDir) Add-StaleSetupNode $Sandbox }; NotSaw = @('Using Node\.js', 'cannot find it yet', 'was not found') })
}
$Scenarios['node-download-mismatch'] = @{
  Description = 'node-fallback where the zip doesn''t match the pinned checksum: the mismatch stop in the stop dialog, nothing unpacked or left.'
  Expect = 'green'
  Phases = @(New-NodeStopPhasePs 'mismatch' $NodeStops.mismatch @('==== Unpacking'))
}
$Scenarios['node-download-unchecked'] = @{
  Description = 'node-fallback where the downloads list has no line for this chip, then where its hash has 63 characters: the couldn''t-check stop before the download dialog, nothing copied, unpacked or left.'
  Expect = 'green'
  Phases = @((New-NodeStopPhasePs 'no-chip' $NodeStops.unchecked @('Setup can download', '==== Downloading', '==== Unpacking')),
    (New-NodeStopPhasePs 'short-hash' $NodeStops.unchecked @('Setup can download', '==== Downloading', '==== Unpacking')))
}
$Scenarios['node-download-wont-run'] = @{
  Description = 'node-fallback where the zip''s node.exe isn''t a program: the wouldn''t-run stop in the stop dialog, and nothing of the download is left.'
  Expect = 'green'
  Phases = @(New-NodeStopPhasePs 'wont-run' $NodeStops.wontRun)
}

$Scenarios['git-per-user-node'] = @{
  Description = 'bare-computer where winget installs Git for one user (the user-Git answer: a stub git.exe in the per-user Git folder, exit 0), PowerShell blocked: setup finds that Git and goes on to the Node.js check, whose install leaves nothing, so it stops with the restart words after Node.js.'
  Expect = 'green'
  Phases = @($UserGitPhase + @{ Winget = @{ 'Git.Git' = @{ UserGit = $true } } })
}
$Scenarios['git-per-user-already-node'] = @{
  Description = 'git-per-user-node where Git is already in the per-user Git folder (not on this window''s PATH), so winget answers 0x8A15002B (no applicable update): setup finds that Git and goes on to the Node.js check, whose install leaves nothing, so it stops with the restart words after Node.js.'
  Expect = 'green'
  Phases = @($UserGitPhase + @{
      Before = { param($Sandbox, $AppDir) Add-UserGitStub $Sandbox }
      Winget = @{ 'Git.Git' = @{ Code = '0x8A15002B'; Says = $WingetWentInAnswers['0x8A15002B'] } }
    })
}


# Behind a network that checks secure connections (#343): the stand-in host's inspecting proxy (fake-git.mjs, Proxy) answers every
# curl call. In cert it shows a certificate Windows doesn't accept (curl exits 60); in reset it closes the connection during the
# handshake (curl exits 35, and its line names no certificate). The getter and the Node.js download each try once more with curl's
# best-effort revocation option; a certificate failure on both tries ends in the certificate stop, anything else in today's stop.
$GetterRetryLine = "Windows didn't accept the certificate for this download\. Trying once more the way your browser does: a certificate whose list of withdrawn certificates can't be reached is accepted, and a withdrawn one is still refused\."
$GetterTodayStop = "Setup stopped: couldn't download Mordecai\.\r?\nCheck your internet connection and try again\.\r?\n"
$GetterCertStop = "Setup stopped: couldn't download Mordecai\.\r?\n" +
  "Windows didn't accept the certificate this network showed for the download\. On a company network, this is for your IT admin: show them the curl line above\. On any other network, don't download Mordecai over it\.\r?\n" +
  "Until then, you can download https://github\.com/parthalon025/mordecai/releases/latest/download/Mordecai\.zip in your browser and do what INSTALL\.md says for this message \(under If something goes wrong\)\. If your browser warns that the connection isn't private, stop there and don't go past the warning\.\r?\n"
# The getter with no archive behind the proxy: it stops before either route starts, with no setup tool or npm call.
$GetterProxyPhase = @{ Entry = 'get-mordecai'; Route = 'none'; Connects = 4; NoMsCalls = $EveryMsVerb; NoNpmCalls = $true; GlobalUnchanged = $true; Check = $null }
$Scenarios['get-mordecai-cert'] = @{
  Description = 'Get-Mordecai.cmd with no archive behind the stand-in inspecting proxy in cert mode (a certificate Windows does not accept): the lookup and the download fail with curl exit 60, the getter says in one line that it tries once more the way the browser does, the lookup and the download fail again, and it stops with the certificate stop (IT''s move, the curl line, the Mordecai.zip way and never past a browser warning). Four CONNECT requests; no route starts.'
  Expect = 'green'
  Phases = @(Join-Phase $GetterProxyPhase @{ Proxy = 'cert'; ExpectStop = "Setup stopped: couldn't download Mordecai\.\r?\nWindows didn't accept the certificate"
      SawInWindow = @("$GetterRetryLine\r?\ncurl: \(60\) [^\r\n]*[\s\S]*\r?\n$GetterCertStop") })
}
$Scenarios['get-mordecai-cert-node'] = @{
  Description = 'get-mordecai-cert where PowerShell is blocked.'
  Expect = 'green'
  Phases = @(Join-Phase $GetterProxyPhase @{ Proxy = 'cert'; PowerShell = 'blocked'; ExpectStop = "Setup stopped: couldn't download Mordecai\.\r?\nWindows didn't accept the certificate"
      SawInWindow = @("$GetterRetryLine\r?\ncurl: \(60\) [^\r\n]*[\s\S]*\r?\n$GetterCertStop") })
}
$Scenarios['get-mordecai-reset'] = @{
  Description = 'Get-Mordecai.cmd with no archive behind the stand-in proxy in reset mode (it closes the connection during the handshake, curl exit 35, a line that names no certificate): one more try, then today''s stop, byte for byte. Four CONNECT requests; no route starts.'
  Expect = 'green'
  Phases = @(Join-Phase $GetterProxyPhase @{ Proxy = 'reset'; ExpectStop = $GetterTodayStop
      SawInWindow = @("$GetterRetryLine\r?\ncurl: \(35\) [^\r\n]*\r?\n\r?\n$GetterTodayStop"); NotSaw = @("Windows didn't accept the certificate this network showed") })
}
$Scenarios['get-mordecai-reset-node'] = @{
  Description = 'get-mordecai-reset where PowerShell is blocked.'
  Expect = 'green'
  Phases = @(Join-Phase $GetterProxyPhase @{ Proxy = 'reset'; PowerShell = 'blocked'; ExpectStop = $GetterTodayStop
      SawInWindow = @("$GetterRetryLine\r?\ncurl: \(35\) [^\r\n]*\r?\n\r?\n$GetterTodayStop"); NotSaw = @("Windows didn't accept the certificate this network showed") })
}
$Scenarios['get-mordecai-broken-archive'] = @{
  Description = 'Get-Mordecai.cmd whose archive is not a zip, so tar fails: no retry line, today''s stop, and no CONNECT request.'
  Expect = 'green'
  Phases = @(Join-Phase $GetterProxyPhase @{ Archive = 'broken'; Connects = 0; ExpectStop = $GetterTodayStop; SawInWindow = @("\r?\n$GetterTodayStop"); NotSaw = @($GetterRetryLine) })
}
# On a network that needs a proxy (#377, #380): the getter with no archive, its first try at a closed port the phase holds (FirstTry =
# held: through the sandbox's curl settings, so the run has no HTTPS_PROXY, or the canary's own HTTPS_PROXY), so it fails at once
# with curl exit 7 and reaches nothing. The computer's proxy comes from a settings fixture: stand-in (a plain address), stand-in-scheme
# (a per-scheme list) or stand-in-http-only (only http=, which Windows doesn't use for secure connections) name the stand-in Git host,
# which answers each CONNECT with refuse (403) or sign-in (407, Negotiate and NTLM) and counts it; script and none as for npm. When
# the computer's proxy differs from the run's, the getter says so in one line and tries the lookup and the download once more
# through it, then stops: the proxy stop after a retry, the script stop, or the connection stop with curl's code. Each scenario has a
# twin where PowerShell is blocked (-node). Nothing is copied or installed, and nothing outside the run changes.
$GetterStopHead = "Setup stopped: couldn't download Mordecai\."
$GetterProxyRetry = [regex]::Escape("Windows couldn't connect to GitHub directly. This computer is set to use a proxy, as your browser does, so setup tries once more through it.")
$GetterProxyStop = [regex]::Escape("This computer is set to use a proxy, and the connection through it failed. This is for your IT admin: the proxy may ask for a sign-in, which setup can't give, or it may block GitHub.")
$GetterScriptStop = [regex]::Escape("This computer finds its proxy through a proxy script, which setup can't read. This is for your IT admin: ask them to put the proxy's address in the HTTPS_PROXY setting for your Windows account.")
$GetterConnectionStop = [regex]::Escape("Check your internet connection and try again.") + '\r?\n' +
  [regex]::Escape("If websites open in your browser but this still stops, a company proxy or filter may be in the way. This is for your IT admin: tell them curl ended with code ")
# The retry line, the retry's own curl line (-S, from the download), a blank line and the proxy stop that sends IT to it.
$GetterProxyStopped = "$GetterProxyRetry\r?\ncurl: \(\d+\) [^\r\n]*\r?\n\r?\n$GetterStopHead\r?\n$GetterProxyStop\r?\nShow them the curl line above\.\r?\n"
$GetterHeldPhase = @{ Entry = 'get-mordecai'; Route = 'none'; FirstTry = 'held'; NoMsCalls = $EveryMsVerb; NoNpmCalls = $true; GlobalUnchanged = $true; Check = $null }
$GetterThroughProxy = @{ ProxySettings = 'stand-in'; ProxyAnswer = 'refuse'; Connects = 2; ConnectTo = 'github.com:443'; ExpectStop = "$GetterStopHead\r?\n$GetterProxyStop"
  SawInWindow = @($GetterProxyStopped); NotSaw = @("Windows didn't accept the certificate") }
$GetterNoRetry = @{ Connects = 0; NotSaw = @($GetterProxyRetry, "Windows didn't accept the certificate") }
$GetterProxyNet = [ordered]@{
  'get-proxy' = @('Get-Mordecai.cmd on a computer set to use a proxy in Windows'' internet settings (a plain address naming the stand-in, which refuses with 403): the first try fails, the getter says in one line that it tries once more through that proxy, the lookup and the download each send one CONNECT for github.com:443, and the proxy stop ends "Show them the curl line above." under curl''s own line. Nothing copied or installed.',
    (Join-Phase $GetterHeldPhase $GetterThroughProxy))
  'get-proxy-scheme' = @('get-proxy where the setting is a per-scheme list (http=, https= and socks= each naming the stand-in): the same retry through its https= address and the same stop.',
    (Join-Phase $GetterHeldPhase (Join-Phase $GetterThroughProxy @{ ProxySettings = 'stand-in-scheme' })))
  'get-proxy-http-only' = @('get-proxy where the setting names only an http= proxy, which Windows doesn''t use for secure connections: no retry, no CONNECT, and the connection stop with curl''s code 7.',
    (Join-Phase $GetterHeldPhase (Join-Phase $GetterNoRetry @{ ProxySettings = 'stand-in-http-only'; ProxyAnswer = 'refuse'; ExpectStop = "$GetterStopHead\r?\n$GetterConnectionStop"
        SawInWindow = @("\r?\n$GetterStopHead\r?\n${GetterConnectionStop}7\.\r?\n") })))
  'get-proxy-sign-in' = @('get-proxy where the proxy asks for a sign-in (407, Negotiate and NTLM): the retry through it, then the proxy stop; curl''s line names 407.',
    (Join-Phase $GetterHeldPhase (Join-Phase $GetterThroughProxy @{ ProxyAnswer = 'sign-in'; SawInWindow = @($GetterProxyStopped, 'curl: \(\d+\) [^\r\n]*407') })))
  'get-proxy-script' = @('Get-Mordecai.cmd on a computer that finds its proxy through a proxy script: no retry line, no CONNECT, and the script stop, "Tell them curl ended with code 7."',
    (Join-Phase $GetterHeldPhase (Join-Phase $GetterNoRetry @{ ProxySettings = 'script'; ExpectStop = "$GetterStopHead\r?\n$GetterScriptStop"
        SawInWindow = @("\r?\n$GetterStopHead\r?\n$GetterScriptStop\r?\nTell them curl ended with code 7\.\r?\n") })))
  'get-proxy-none' = @('Get-Mordecai.cmd on a computer with no proxy setting: today''s two lines, then the line for IT with curl''s code 7. No retry, no CONNECT.',
    (Join-Phase $GetterHeldPhase (Join-Phase $GetterNoRetry @{ ExpectStop = "$GetterStopHead\r?\n$GetterConnectionStop"
        SawInWindow = @("\r?\n$GetterStopHead\r?\n${GetterConnectionStop}7\.\r?\n") })))
  'get-proxy-canary' = @('get-proxy where the run''s own HTTPS_PROXY is the held closed port behind a user name and a password that would run as a command if cmd expanded it (http://user:secret&echo&CANARY@127.0.0.1:<port>): the retry goes through the computer''s proxy, and neither CANARY nor the password appears in the window.',
    (Join-Phase $GetterHeldPhase (Join-Phase $GetterThroughProxy @{ RunProxy = 'canary'; NotSaw = @('CANARY', 'secret', "Windows didn't accept the certificate") })))
  'update-icon-proxy' = @('get-proxy through the Update icon after a first install: the same retry and the same proxy stop, and nothing is published.',
    @{ Entry = 'package'; Check = 'fresh' }, (Join-Phase $GetterHeldPhase (Join-Phase $GetterThroughProxy @{ Entry = 'update-icon' })))
}
foreach ($name in $GetterProxyNet.Keys) {
  $description = $GetterProxyNet[$name][0]
  $phases = @($GetterProxyNet[$name] | Select-Object -Skip 1)
  $Scenarios[$name] = @{ Description = $description; Expect = 'green'; Phases = $phases }
  $Scenarios["$name-node"] = @{ Description = "$name where PowerShell is blocked."; Expect = 'green'
    Phases = @(@($phases | Select-Object -SkipLast 1) + @(Join-Phase $phases[-1] @{ PowerShell = 'blocked' })) }
}

# The Node.js download behind the proxy in cert mode, with no download folder (the answer guard allows the yes only under the proxy guard):
# the download fails with exit 60, the retry line, the retry fails, and the Node.js certificate stop; nothing is kept.
$NodeCertStop = "Couldn't download Node.js from nodejs.org. Windows didn't accept the certificate this network showed for the download. On a company network, this is for your IT admin: show them the curl line above. On any other network, don't download Node.js over it. They can also install Node.js 24 or newer (an LTS version) on this computer."
$NodeCertStopRe = [regex]::Escape($NodeCertStop) -replace '\\ ', '\s+'
$NodeCertMore = @{ NodeDownload = $null; Proxy = 'cert'; Connects = 2; Saw = @(); NotSaw = @('==== Checking the download', 'Check your internet connection and double-click')
  SawInWindow = @("==== Downloading Node\.js[^\r\n]*\r?\n[\s\S]*$GetterRetryLine\r?\ncurl: \(60\) [^\r\n]*")
  SetupHas = @(); SetupLacks = $NodeLeftovers + @('node', 'node-download-error.txt'); NoMsCalls = $EveryMsVerb; NoNpmCalls = $true; Check = $null }
$Scenarios['node-download-cert-node'] = @{
  Description = 'node-fallback-node behind the stand-in inspecting proxy in cert mode, with no download folder: the download fails (curl exit 60), the retry line, the retry fails, and the Node.js certificate stop. Two CONNECT requests; nothing unpacked or left.'
  Expect = 'green'
  Phases = @(Join-Phase $NodeFallbackPhase ($NodeCertMore + @{ ExpectStop = "Setup stopped: $NodeCertStopRe" }))
}
$Scenarios['node-download-cert'] = @{
  Description = 'node-download-cert-node on the PowerShell route: the Node.js certificate stop in the stop dialog.'
  Expect = 'green'
  Phases = @(Join-Phase $NodeFallbackPhasePs ($NodeCertMore + @{ ExpectStop = "Setup stopped: $NodeCertStopRe"; LastSaw = @($NodeCertStopRe) }))
}

# ---- The recorded app folder is gone (#345, spec #344): the getter and the Update icon stop instead of making a second app ----
# The Manager moved or renamed the app folder. The Update icon and Get-Mordecai (run without MORDECAI_DIR, so it reads app-dir as on a
# Manager's computer) stop before downloading anything, with the three lines that say what to do; Install-Mordecai in the moved folder
# then updates the app already published and records the new place, so the Update icon works again. The user folder and the new name
# hold a space, parentheses and accents, as fresh-ps-accents builds them.
$MovedHome = 'Zoë Núñez'
$MovedName = 'Mordecai (moved by Zoë)'
$MovedFolder = "$MovedHome\Documents\$MovedName"
# The app folder the setup folder records, renamed in place to $MovedName.
$MoveAppFolder = { param($Sandbox, $AppDir) [IO.Directory]::Move($AppDir, (Join-Path (Split-Path -Parent $AppDir) $MovedName)) }
# The three lines, for the folder the first phase unzipped to (Documents\Mordecai-<version> in the user folder), in this order.
$FolderGoneLines = "Setup stopped: Mordecai isn't in `"[^`"\r\n]*\\$([regex]::Escape($MovedHome))\\Documents\\Mordecai-\d+\.\d+\.\d+`" any more\.\r?\n" +
  "If you moved that folder, double-click Install-Mordecai in the folder you moved it to: it updates the app you already published and remembers the new place, so Update Mordecai works again\.\r?\n" +
  "If you deleted it, double-click Uninstall Mordecai, then install Mordecai the way you did the first time\. If setup then lists an app you published before, choose it to keep its link; otherwise it makes a new app, with a new link\.\r?\n"
$FolderGoneStop = "Setup stopped: Mordecai isn't in "
# A stop before either route: nothing downloaded, no setup tool and no npm call.
$FolderGonePhase = @{ Route = 'none'; ExpectStop = $FolderGoneStop; SawInWindow = @($FolderGoneLines); NotSaw = @('Downloading') + $NoFirstInstallWords; NoMsCalls = $EveryMsVerb; NoNpmCalls = $true }
$NoInitAfterInstall = @{ '^app init' = 0; '^app deploy$' = 1 }
$Scenarios['update-icon-moved-folder'] = @{
  Description = 'The app folder renamed (a space, parentheses and an accent): the Update icon, then Get-Mordecai without MORDECAI_DIR, each stop before downloading anything with the three lines naming the recorded folder; Install-Mordecai in the renamed folder updates the app and records the new place; the Update icon then updates. No second app init.'
  Expect = 'green'
  Home = $MovedHome
  Phases = @(@{ Entry = 'package'; Check = 'fresh' },
    (Join-Phase $FolderGonePhase @{ Entry = 'update-icon'; Before = $MoveAppFolder }),
    (Join-Phase $FolderGonePhase @{ Entry = 'get-mordecai'; NoMordecaiDir = $true }),
    @{ Entry = 'package'; Folder = $MovedFolder; Saw = $UpdateWordsPs; NotSaw = $NoFirstInstallWords; MsCallCounts = $NoInitAfterInstall; Check = 'update' },
    @{ Entry = 'update-icon'; Saw = $UpdateWordsPs; NotSaw = $NoFirstInstallWords + $UpdateIconNotShown; MsCallCounts = $NoInitAfterInstall; Check = 'update' })
}
$Scenarios['update-icon-moved-folder-node'] = @{
  Description = 'update-icon-moved-folder where PowerShell is blocked: the same stops in the black window, and PowerShell is started for nothing but the route check.'
  Expect = 'green'
  Home = $MovedHome
  Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Check = 'fresh' },
    (Join-Phase $FolderGonePhase @{ Entry = 'update-icon'; PowerShell = 'blocked'; Before = $MoveAppFolder }),
    (Join-Phase $FolderGonePhase @{ Entry = 'get-mordecai'; PowerShell = 'blocked'; NoMordecaiDir = $true }),
    @{ Entry = 'package'; PowerShell = 'blocked'; Folder = $MovedFolder; Saw = $UpdateWordsNode; NotSaw = $NoFirstInstallWords; MsCallCounts = $NoInitAfterInstall; Check = 'update' },
    @{ Entry = 'update-icon'; PowerShell = 'blocked'; Saw = $UpdateWordsNode; NotSaw = $NoFirstInstallWords + $UpdateIconNotShown; MsCallCounts = $NoInitAfterInstall; Check = 'update' })
}
$Scenarios['update-icon-getter-missing'] = @{
  Description = 'The app folder is there but its Get-Mordecai.cmd is gone: the Update icon says in one line that it could not start the update from that folder, and never that the folder is gone.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; Check = 'fresh' },
    @{ Entry = 'update-icon'; Route = 'none'; Before = { param($Sandbox, $AppDir) Remove-Item -LiteralPath (Join-Path $AppDir 'Get-Mordecai.cmd') -Force }
      ExpectStop = "Setup stopped: couldn't start the update from "
      SawInWindow = @("Setup stopped: couldn't start the update from `"[^`"\r\n]*\\Documents\\Mordecai-\d+\.\d+\.\d+`"\. Download Get-Mordecai\.cmd again: see INSTALL\.md\.\r?\n")
      NotSaw = @('If you deleted it', "isn't in .* any more", 'Downloading'); NoMsCalls = $EveryMsVerb; NoNpmCalls = $true })
}
$Scenarios['update-default-folder'] = @{
  Description = 'The recorded app folder moved into the default place (Mordecai in the user folder): Get-Mordecai without MORDECAI_DIR updates it there, as it always has, with no app init.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; Check = 'fresh' },
    @{ Entry = 'get-mordecai'; NoMordecaiDir = $true; Before = { param($Sandbox, $AppDir) [IO.Directory]::Move((Read-Setting $Sandbox 'app-dir'), $AppDir) }
      Saw = @('Updating your Mordecai in') + $UpdateWordsPs; NotSaw = @($FolderGoneStop) + $NoFirstInstallWords; MsCallCounts = $NoInitAfterInstall; Check = 'update' })
}

# ---- This computer already published Mordecai (#347, spec #344): a second unzipped copy asks before it registers a second app ----
# The Manager installs from the zip, then unzips the release again into a second folder (Folder, unzipped there because it is missing)
# and double-clicks Install-Mordecai there. Setup asks before it registers, names the folder it published from and says how to update
# that app; Stop here (the default) ends the run with "Setup cancelled" before Microsoft's setup tool is fetched: no ms call, no npm
# call, no Git history made in the second folder and the setup folder's app-dir as it was. Today's red: a second app init.
$SecondCopyFolder = 'Second copy\Mordecai'
$SecondCopyQuestion = "This computer already published Mordecai, from the folder [^\r\n]*\\Documents\\Mordecai-\d+\.\d+\.\d+\. Going on makes a second app, with a new link"
$SecondCopyCancelled = 'Setup cancelled\. Nothing more was changed\.'
$SecondCopyStopped = @{ Entry = 'package'; Folder = $SecondCopyFolder; ExpectStop = $SecondCopyCancelled; NoMsCalls = $EveryMsVerb; NoNpmCalls = $true
  MsCallCounts = @{ '^app init' = 0 }; AppLacks = @('.git'); SetupFilesKept = @('app-dir', 'installed-version'); NotSaw = @("==== Getting Microsoft's setup tool", 'Setup stopped') }
$SecondCopyOnPurpose = @{ Match = '^This computer already published Mordecai'; Choose = 'Make a second app, with a new link'; Click = 'OK' }
$Scenarios['zip-second-copy'] = @{
  Description = 'Install from the zip, then Install-Mordecai in a second unzipped copy: setup asks before it registers a second app, naming the folder it published from (the Update icon''s place and the ZIP route''s copy line); Stop here ends with "Setup cancelled" before the setup tool is fetched. No ms call, no .git in the second folder, the setup folder''s app-dir unchanged.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; Check = 'fresh' },
    (Join-Phase $SecondCopyStopped @{ Dialogs = @(@{ Match = '^This computer already published Mordecai'; Choose = 'Stop here'; Click = 'OK' })
      Saw = @("dialog: $SecondCopyQuestion", 'To update the Mordecai you already published, choose Stop here, then double-click the Update Mordecai icon on your desktop or in the Start menu\. Or copy everything in this folder into [^\r\n]*\\Documents\\Mordecai-\d+\.\d+\.\d+ except ms\.config\.json, the generated folder and gestalt\.config\.json, then double-click Install-Mordecai there\.') }))
}
$Scenarios['zip-second-copy-node'] = @{
  Description = 'zip-second-copy where PowerShell is blocked: the question in the black window, numbered, and 1 (Stop here) ends with "Setup cancelled" from the Node.js installer itself; nothing installed, registered or made in the second folder.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Check = 'fresh' },
    (Join-Phase $SecondCopyStopped @{ PowerShell = 'blocked'; Console = @(@{ Prompt = 'Type 1 or 2 \[1\]: '; Send = "1`r`n" })
      SawInWindow = @("$SecondCopyQuestion[\s\S]*  1  Stop here\r?\n  2  Make a second app, with a new link\r?\nType 1 or 2 \[1\]: [\s\S]*$SecondCopyCancelled") }))
}
$Scenarios['zip-second-copy-on-purpose'] = @{
  Description = 'zip-second-copy where the Manager answers Make a second app, with a new link: setup goes on exactly as today, registers exactly one more app and finishes as a first install in the second folder.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; Check = 'fresh' },
    @{ Entry = 'package'; Folder = $SecondCopyFolder; Dialogs = @($SecondCopyOnPurpose); Saw = @("dialog: $SecondCopyQuestion") + $FirstInstallWordsPs; MsCallCounts = @{ '^app init' = 1; '^app list' = 0 }; Check = 'fresh' })
}
$Scenarios['zip-second-copy-on-purpose-resume'] = @{
  Description = 'zip-second-copy-on-purpose where the publish fails (FAKE_MS_FAIL=deploy), then Install-Mordecai in the second folder again: the folder has its own ms.config.json, so the rerun is not about to register: no question and no second app init.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; Check = 'fresh' },
    @{ Entry = 'package'; Folder = $SecondCopyFolder; Dialogs = @($SecondCopyOnPurpose); Env = @{ FAKE_MS_FAIL = 'deploy' }; Saw = @("dialog: $SecondCopyQuestion"); MsCallCounts = @{ '^app init' = 1 }; ExpectStop = 'Setup stopped' },
    @{ Entry = 'package'; Folder = $SecondCopyFolder; NotSaw = @('This computer already published Mordecai'); MsCallCounts = @{ '^app init' = 0; '^app deploy$' = 1 }; Check = 'resume' })
}

# ---- A new computer, or a second publisher (#349, spec #344): setup finds the app this account already publishes and updates it ----
# Phase 1 publishes from the zip. Then everything that says "this is my app" goes, as a new computer has none of it: the setup folder,
# the app folder, the setup tool's sign-in and Git Credential Manager's, and the icons. Phase 2 runs Get-Mordecai, which makes a fresh
# copy in the user folder: after the name and environment questions setup lists the apps this account can update (app list), the
# rule picks the first app, the words before the download come before the download (app clone, whose stand-in prints "Checking Git
# Credential Manager..."), and the run goes on as an update of that app: no app init in the whole run but phase 1's, the deploy is of
# the first app on top of its Git history, and the upload reaches the stand-in host (FirstApp). The wiped setup folder makes one npm ci
# of the tool from the lock (ToolReplaced). Today's red: a second app init.
$NewComputer = {
  param($Sandbox, $AppDir)
  Remove-Item -LiteralPath $Sandbox.Setup -Recurse -Force
  Get-ChildItem -LiteralPath (Join-Path $Sandbox.Home 'Documents') -Directory -Filter 'Mordecai-*' | Remove-Item -Recurse -Force
  foreach ($n in 'fake-ms-accounts.json', 'fake-ms-signed-in', 'fake-gcm.json') { Remove-Item -LiteralPath (Join-Path $Sandbox.Harness $n) -Force -ErrorAction SilentlyContinue }
  foreach ($d in 'Desktop', 'Programs') { Get-ChildItem -LiteralPath (Join-Path $Sandbox.Icons $d) -Force | Remove-Item -Force }
}
$NewComputerQuestion = 'Your account can already update these apps\. Is one of them the Mordecai you published before, on another computer or with someone else\?'
$FirstAppLabel = '^Mordecai \(last published \d{4}-\d{2}-\d{2}\)$'
$PickFirstApp = @{ Match = '^Your account can already update these apps'; ChooseMatch = $FirstAppLabel; Click = 'OK' }
$PickFirstAppConsole = @{ Prompt = "$NewComputerQuestion[\s\S]*  1  Make a new app, with a new link\r?\n  2  Mordecai \(last published \d{4}-\d{2}-\d{2}\)\r?\nType 1 or 2 \[1\]: "; Send = "2`r`n" }
# The words before the download, then the step line, then the download itself (the stand-in's first line), in that order.
$DownloadWordsFirst = 'Next, setup downloads Mordecai from Microsoft into this folder\. Git may ask you to sign in once more, in a small window named Git Credential Manager\.[\s\S]*==== Downloading Mordecai from Microsoft[\s\S]*Checking Git Credential Manager\.\.\.'
$SecondComputer = @{ Entry = 'get-mordecai'; Before = $NewComputer; Dialogs = @($PickFirstApp); SawInWindow = @($DownloadWordsFirst); NotSaw = @('Who else should be able to open it')
  MsCallCounts = @{ '^app init' = 0; '^app list' = 1; '^app clone' = 1 }; FirstApp = $true; ToolReplaced = $true; Check = 'update' }
$Scenarios['second-computer'] = @{
  Description = 'A new computer: publish from the zip, then wipe the setup folder, the app folder and the sign-ins, and run Get-Mordecai. Setup lists the apps this account can update, the Manager picks the first app, setup downloads it (the words before the download first) and goes on as an update of that app: no second app init, the deploy is of the first app on top of its history, through the stand-in Git host, and no sharing question.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; Check = 'fresh' },
    (Join-Phase $SecondComputer @{ Saw = @('dialog: This sets up your own copy of Mordecai', "dialog: $NewComputerQuestion", 'dialog: Next, setup downloads Mordecai from Microsoft') }))
}
$Scenarios['second-computer-node'] = @{
  Description = 'second-computer where PowerShell is blocked: the question numbered in the black window, 2 picks the first app, and the run goes on as an update of it.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Check = 'fresh' },
    (Join-Phase $SecondComputer @{ PowerShell = 'blocked'; Console = @($PickFirstAppConsole); Saw = @('Start now\? Press Y to start', $NewComputerQuestion) }))
}
$Scenarios['second-computer-env-id'] = @{
  Description = 'second-computer with a made-up environment ID typed on both runs: the registration, the list and the download all carry it.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; Dialogs = $EnvIdDialogs; MsCalls = @($EnvIdCall); Check = 'fresh' },
    (Join-Phase $SecondComputer @{ Dialogs = @($PickFirstApp) + $EnvIdDialogs; Saw = @("dialog: $NewComputerQuestion")
      MsCalls = @("^app list --json --permission edit --environment-id $MadeUpEnvId`$", "^app clone --app [0-9a-f-]{36} --environment-id $MadeUpEnvId \S") }))
}
$Scenarios['second-computer-new-app'] = @{
  Description = 'second-computer where the Manager keeps the default answer, Make a new app, with a new link: setup registers a new app exactly as today and downloads nothing.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; Check = 'fresh' },
    @{ Entry = 'get-mordecai'; Before = $NewComputer; Saw = @("dialog: $NewComputerQuestion") + $FirstInstallWordsPs; NotSaw = @('Next, setup downloads', '==== Downloading')
      MsCallCounts = @{ '^app init' = 1; '^app list' = 1; '^app clone' = 0 }; Check = 'fresh' })
}
# A rerun after an adopt that stopped is a resume (spec #344): the folder's ms.config.json is the Manager's own and nothing records a
# publish, so the rerun shows the first-install welcome, lists nothing, downloads and registers nothing, and asks the sharing question.
foreach ($route in 'ps', 'node') {
  $blocked = if ($route -eq 'node') { @{ PowerShell = 'blocked'; Console = @($PickFirstAppConsole) } } else { @{} }
  $Scenarios["second-computer-resume$(if ($route -eq 'node') { '-node' })"] = @{
    Description = "second-computer$(if ($route -eq 'node') { '-node' }) where the publish fails after the download (FAKE_MS_FAIL=deploy), then Get-Mordecai again: no app list, no app clone and no app init, and the sharing question comes."
    Expect = 'green'
    Phases = @((Join-Phase @{ Entry = 'package'; Check = 'fresh' } $(if ($route -eq 'node') { @{ PowerShell = 'blocked' } } else { @{} })),
      (Join-Phase @{ Entry = 'get-mordecai'; Before = $NewComputer; Dialogs = @($PickFirstApp); Env = @{ FAKE_MS_FAIL = 'deploy' }; ExpectStop = "Publishing didn't finish\."
        MsCallCounts = @{ '^app init' = 0; '^app list' = 1; '^app clone' = 1 } } $blocked),
      (Join-Phase @{ Entry = 'get-mordecai'; Saw = @('Who else should be able to open it'); MsCallCounts = @{ '^app init' = 0; '^app list' = 0; '^app clone' = 0; '^app deploy$' = 1 }; Check = 'resume' } $(if ($route -eq 'node') { @{ PowerShell = 'blocked' } } else { @{} })))
  }
}
# The stops after a pick (#349): nothing is published, the app folder is as it was before the pick (no ms.config.json, nothing of the
# other app) and the download folder is gone. An app another person shared (FAKE_MS_APPS), on a computer that published nothing.
$OtherApp = '[{"name":"Expense tracker","published":"2026-11-02T10:00:00Z"}]'
$PickOtherApp = @{ Match = '^Your account can already update these apps'; Choose = 'Expense tracker (last published 2026-11-02)'; Click = 'OK' }
$PickOtherAppConsole = @{ Prompt = "$NewComputerQuestion[\s\S]*  2  Expense tracker \(last published 2026-11-02\)\r?\nType 1 or 2 \[1\]: "; Send = "2`r`n" }
$AfterAPickStop = @{ Entry = 'package'; Dialogs = @($PickOtherApp); 'Console-node' = @($PickOtherAppConsole); NoMsCalls = @('app init', 'app add data-source', 'app deploy')
  MsCallCounts = @{ '^app clone' = 1 }; AppLacks = @('ms.config.json', 'ANOTHER-APP.md'); TempLacks = @('mordecai-download-*') }
Add-RouteScenario $Scenarios 'second-computer-not-mordecai' 'A first install where the Manager picks an app another person shared that isn''t a copy of Mordecai (FAKE_MS_APPS): the not-a-copy stop, nothing registered or published, the app folder as it was before the pick and the download folder gone.' @(
  (Join-Phase $AfterAPickStop @{ Env = @{ FAKE_MS_APPS = $OtherApp }; ExpectStop = "Expense tracker isn't a copy of Mordecai, so setup left it as it is and published nothing\. Run setup again and choose the Mordecai you published, or Make a new app, with a new link\." })) -BarePs
Add-RouteScenario $Scenarios 'fault-clone' 'A first install where the download of the app the Manager picked fails (FAKE_MS_FAIL=clone): the download stop with "Microsoft said:" and the tool''s line, never its session ID; nothing registered or published, the app folder as it was and the download folder gone.' @(
  (Join-Phase $AfterAPickStop @{ Env = @{ FAKE_MS_APPS = $OtherApp; FAKE_MS_FAIL = 'clone' }
    ExpectStop = "Couldn't download Expense tracker from Microsoft\. Run setup again to try once more, or choose Make a new app, with a new link there\."
    LastSaw = @("Microsoft said: Failed to clone the app's repository: the service returned 404 Not Found \(fake, FAKE_MS_FAIL=clone\)\."); LastNotSaw = $NoSessionId })) -BarePs
# A list that fails, or runs past LIST_WAIT_SECONDS, never stops a first install: one line, then registering as today (#349).
$ListFailedLine = "Setup couldn't list the apps your account can update, so it registers a new app\."
Add-RouteScenario $Scenarios 'fault-list' 'fresh-ps where the list of apps fails (FAKE_MS_FAIL=list): one line with "Microsoft said:", then one registration, and the run finishes as a first install.' @(
  @{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'list' }; SawInWindow = @("$ListFailedLine\s+Microsoft said: Failed to list apps: the service returned 503[\s\S]*==== Registering Mordecai"); NotSaw = @('Session ID: [0-9a-f-]{36}\s*\r?\n\s*==== Registering', $NewComputerQuestion)
    MsCallCounts = @{ '^app list' = 1; '^app init' = 1 }; Check = 'fresh' }) -BarePs
$Scenarios['fault-list-hang'] = @{
  Description = 'fresh-ps where the list of apps never comes back (FAKE_MS_FAIL=list-hang): after LIST_WAIT_SECONDS setup says the one line (no "Microsoft said:"), registers once and finishes as a first install. About a minute longer.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'list-hang' }; SawInWindow = @("$ListFailedLine\s*\r?\n[\s\S]*==== Registering Mordecai"); NotSaw = @('Listed after the time limit', $NewComputerQuestion, "$ListFailedLine\s+Microsoft said:")
    MsCallCounts = @{ '^app list' = 1; '^app init' = 1 }; Check = 'fresh' })
}

# ---- A ZIP-route update copied the release's ms.config.json over the Manager's own (#348, spec #344) ----
# Install from the zip; then a Before keeps a copy of the app folder's own ms.config.json in the harness folder and copies the release's
# over it, as an update by hand that missed "except ms.config.json" does, and Install-Mordecai runs in the same folder. The recorded
# folder is this one and its own file is in its Git history, so the earlier-publish question offers to put it back, and its default
# answer, Put back the file and update, does: the line, then an update (no app init, no sharing question) and the folder's own
# ms.config.json, byte for byte. Today's red: a second app init (before #347), or the question with no put-back.
$OverwriteConfig = { param($Sandbox, $AppDir)
  Copy-Item -LiteralPath (Join-Path $AppDir 'ms.config.json') -Destination (Join-Path $Sandbox.Harness 'own-ms.config.json')
  Copy-Item -LiteralPath (Join-Path $RepoRoot 'ms.config.json') -Destination (Join-Path $AppDir 'ms.config.json') -Force }
$PutBackQuestion = "This computer already published Mordecai from this folder, but its ms\.config\.json, the file that says which app it is, was replaced or removed\. Setup can put back this folder's own copy of that file and update the app you already published\."
$PutBackLine = "Setup put back this folder's own ms\.config\.json\.\r?\n"
$PutBackPhase = @{ Entry = 'package'; Before = $OverwriteConfig; AppFilesAs = @{ 'ms.config.json' = 'own-ms.config.json' }
  MsCallCounts = @{ '^app init' = 0; '^app deploy$' = 1 }; NotSaw = @('Who else should be able to open it'); Check = 'update' }
$Scenarios['zip-update-overwrote-config'] = @{
  Description = 'Install from the zip, then copy the release''s ms.config.json over the app folder''s and run Install-Mordecai there: the earlier-publish question offers to put back the folder''s own file from its Git history; Put back the file and update does, says so, and the run is an update: no app init, no sharing question, ms.config.json as the first install left it.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; Check = 'fresh' },
    (Join-Phase $PutBackPhase @{ Dialogs = @(@{ Match = '^This computer already published Mordecai from this folder'; Choose = 'Put back the file and update'; Click = 'OK' })
      Saw = @("dialog: $PutBackQuestion", 'Everyone who uses it gets this version'); SawInWindow = @($PutBackLine) }))
}
$Scenarios['zip-update-overwrote-config-node'] = @{
  Description = 'zip-update-overwrote-config where PowerShell is blocked: the question in the black window, numbered 1 to 3, and 1 (Put back the file and update) puts the file back and updates.'
  Expect = 'green'
  Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Check = 'fresh' },
    (Join-Phase $PutBackPhase @{ PowerShell = 'blocked'; Console = @(@{ Prompt = 'Type 1, 2 or 3 \[1\]: '; Send = "1`r`n" })
      SawInWindow = @("$PutBackQuestion[\s\S]*  1  Put back the file and update\r?\n  2  Stop here\r?\n  3  Make a second app, with a new link\r?\nType 1, 2 or 3 \[1\]: [\s\S]*$PutBackLine"); Saw = @('Everyone who uses it gets this version') }))
}

# The Node.js download on a network that needs a proxy (#377, #384), with no download folder: its first try goes to a closed port the
# phase holds (FirstTry = held, through the run's own HTTPS_PROXY: the download's curl takes -q and reads no curl settings), so it fails
# at once with curl exit 7 and reaches nothing. The computer's proxy comes from a settings fixture: stand-in names the stand-in Git host,
# which refuses each CONNECT (403) and counts it. The retry line, one CONNECT for nodejs.org:443, curl's line, then the Node.js proxy stop
# with the route's detail. With a proxy script instead (script): no retry line and no CONNECT, and the proxy stop as well, because the
# proxy that failed is the run's own. The script sentence itself needs a first try with no proxy of the run's own, which would reach
# nodejs.org, so it is proven at the setup Module's seam (nodeDownloadProxyStop, in the installer lint's self-test), and the lint holds
# each route's copy of that choice (NODE_STOP_CHOICE) and its words. Nothing is unpacked or run, and the download and the unpack folder are gone.
$NodeProxyRetryLine = [regex]::Escape("Windows couldn't connect to nodejs.org directly. This computer is set to use a proxy, as your browser does, so setup tries once more through it, and uses it for the rest of this run.")
$NodeProxyStops = @{
  node = "Couldn't download Node.js from nodejs.org. This computer is set to use a proxy, and the connection through it failed. This is for your IT admin: the proxy may ask for a sign-in, which setup can't give, or it may block nodejs.org. Show them the curl line above. They can also install Node.js 24 or newer (an LTS version) on this computer."
  ps = "Couldn't download Node.js from nodejs.org. This computer is set to use a proxy, and the connection through it failed. This is for your IT admin: the proxy may ask for a sign-in, which setup can't give, or it may block nodejs.org. Show them the curl line in the window behind this message. They can also install Node.js 24 or newer (an LTS version) on this computer."
}
$NodeProxyHeld = @{ NodeDownload = $null; FirstTry = 'held'; Saw = @(); SetupHas = @(); SetupLacks = $NodeLeftovers + @('node', 'node-download-error.txt'); NoMsCalls = $EveryMsVerb; NoNpmCalls = $true; Check = $null }
$NodeProxyThrough = @{ ProxySettings = 'stand-in'; ProxyAnswer = 'refuse'; Connects = 1; ConnectTo = 'nodejs.org:443'; NotSaw = @('==== Checking the download', "Windows didn't accept the certificate", 'Check your internet connection')
  SawInWindow = @("==== Downloading Node\.js[^\r\n]*\r?\n[\s\S]*$NodeProxyRetryLine\r?\ncurl: \(\d+\) [^\r\n]*") }
$NodeProxyScript = @{ ProxySettings = 'script'; Connects = 0; NotSaw = @($NodeProxyRetryLine, '==== Checking the download', "Windows didn't accept the certificate", 'finds its proxy through a proxy script') }
foreach ($route in 'node', 'ps') {
  $base = if ($route -eq 'node') { $NodeFallbackPhase } else { $NodeFallbackPhasePs }
  $stop = [regex]::Escape($NodeProxyStops[$route]) -replace '\\ ', '\s+'
  $last = if ($route -eq 'ps') { @{ LastSaw = @($stop) } } else { @{} }
  $Scenarios["node-fallback-proxy-$route"] = @{
    Description = "Setup's own Node.js on the $(if ($route -eq 'node') { 'route without PowerShell' } else { 'PowerShell route' }), on a computer set to use a proxy in Windows' internet settings (the stand-in, which refuses with 403), with no download folder: the first try fails at the held port, the retry line, one CONNECT for nodejs.org:443, curl's line, and the Node.js proxy stop with this route's detail. Nothing unpacked, run or left."
    Expect = 'green'
    Phases = @(Join-Phase $base ((Join-Phase $NodeProxyHeld $NodeProxyThrough) + @{ ExpectStop = "Setup stopped: $stop" } + $last))
  }
  $Scenarios["node-fallback-script-$route"] = @{
    Description = "node-fallback-proxy-$route on a computer that finds its proxy through a proxy script: no retry line and no CONNECT (the script names no proxy to try), and the Node.js proxy stop, since the proxy that failed is the run's own (the held port). The script sentence needs a first try with no proxy of the run's own, which would reach nodejs.org, so the setup Module proves it instead (nodeDownloadProxyStop). Nothing unpacked, run or left."
    Expect = 'green'
    Phases = @(Join-Phase $base ((Join-Phase $NodeProxyHeld $NodeProxyScript) + @{ ExpectStop = "Setup stopped: $stop" } + $last))
  }
}
$Scenarios
