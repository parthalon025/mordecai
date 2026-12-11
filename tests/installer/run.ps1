#Requires -Version 7
<#
.SYNOPSIS
  Runs the real Windows installers end to end, unattended, in a throwaway sandbox, and says green or red.

.DESCRIPTION
  One scenario per run (scenarios.ps1; -List prints them). The installer files of this working tree run as a person's
  double-click runs them, with every per-user folder moved into %TEMP%\mordecai-harness\<scenario>-<n>, Microsoft's ms
  CLI swapped for tests/installer/fake-ms, the dialogs answered through UI Automation and the console questions typed.
  Prints a "VERDICT: green" or "VERDICT: red: <what the person would see>" line, whether that is what the scenario
  expects ("EXPECTED: ..." or "UNEXPECTED: ...", scenarios.ps1's Expect) and the log's path.
  Exit code: 0 green, 1 red, 2 the harness itself failed (a missing or unknown scenario too), 3 the verdict is not
  what the scenario expects (green where it expects red, or red where it expects green). At most two runs execute at
  once on this computer (MORDECAI_HARNESS_SLOTS sets 1 to 8), and their installer phases take turns at the clipboard.

.EXAMPLE
  pwsh -File tests/installer/run.ps1 -Scenario fresh-ps
.EXAMPLE
  pwsh -File tests/installer/run.ps1 -Scenario fresh-ps -RealBuild -Keep
#>
[CmdletBinding()]
param(
  [string]$Scenario,
  [switch]$Keep,        # keep the sandbox folder (the log is always kept)
  [switch]$RealBuild,   # the real npm install and vite build instead of the fake ones
  [switch]$List
)

$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'harness.psm1') -Force -DisableNameChecking
$Scenarios = . (Join-Path $PSScriptRoot 'scenarios.ps1')

if ($List) {
  foreach ($k in ($Scenarios.Keys | Sort-Object)) { '{0,-20} {1}  [expect {2}]' -f $k, $Scenarios[$k].Description, $Scenarios[$k].Expect }
  exit 0
}
if (-not $Scenario) { Write-Host 'VERDICT: error: no scenario given (-List shows them; run one with -Scenario <name>)'; exit 2 }
if (-not $Scenarios.ContainsKey($Scenario)) { Write-Host "VERDICT: error: no scenario '$Scenario' (-List shows them)"; exit 2 }
$def = $Scenarios[$Scenario]
# A scenario about the real npm install (company-feed) always builds for real.
if ($def.RealBuild) { $RealBuild = [switch]$true }

# At most two runs at once on this computer (each one builds, runs git and node, and shows dialogs), or the whole number from 1 to 8
# in MORDECAI_HARNESS_SLOTS. The runs share one named semaphore whose count the first run sets, so a sweep that wants more starts
# when no other run is going (tests/README.md). Read once, before any slot is taken: a typo stops the run, it never means no limit.
$slots = 2
$slotsAsked = $env:MORDECAI_HARNESS_SLOTS
if ($slotsAsked) {
  if ($slotsAsked -notmatch '^\d{1,3}$' -or [int]$slotsAsked -lt 1 -or [int]$slotsAsked -gt 8) {
    Write-Host "VERDICT: error: MORDECAI_HARNESS_SLOTS must be a whole number from 1 to 8 (it is '$slotsAsked'); unset it for two runs at a time"
    exit 2
  }
  $slots = [int]$slotsAsked
}
$slot = $null
foreach ($name in 'Global\mordecai-installer-harness', 'Local\mordecai-installer-harness') {
  try { $slot = [Threading.Semaphore]::new($slots, $slots, $name); break } catch { }
}
$haveSlot = $false
$sandbox = $null
$gitHost = $null
$logWriter = $null
$verdict = 'error'
$symptom = $null
$where = $null
$started = Get-Date

function Log([string]$text) { if ($logWriter) { $logWriter.WriteLine($text) } }

try {
  # A run on a fixture computer (MORDECAI_HARNESS_FIXTURE, the self-test's) ends before any installer starts: it takes no slot. That holds
  # only for a scenario with a Network or WindowsFolder phase, whose check refuses the fixture; any other would run the installer outside the slots.
  if ($env:MORDECAI_HARNESS_FIXTURE -and -not @($def.Phases | Where-Object { $_.Network -or $_.WindowsFolder }).Count) { throw "MORDECAI_HARNESS_FIXTURE is only for a scenario with a Network or WindowsFolder phase; '$Scenario' has none." }
  if ($env:MORDECAI_HARNESS_FIXTURE) { } elseif (-not $slot.WaitOne(0)) {
    Write-Host "Waiting for a free slot ($slots installer runs at a time)..."
    if (-not $slot.WaitOne([TimeSpan]::FromMinutes(60))) { throw 'No free slot after 60 minutes.' }
  }
  $haveSlot = -not $env:MORDECAI_HARNESS_FIXTURE
  $started = Get-Date   # TIME is the run itself, not the wait for a slot
  Remove-OldHarnessFiles

  $version = Get-AppVersion
  $npmCache = Join-Path $env:LOCALAPPDATA 'npm-cache'
  $homeName = if ($def.Home) { $def.Home } else { 'home' }
  $sandbox = New-Sandbox $Scenario $homeName
  $logWriter = [IO.StreamWriter]::new($sandbox.Log, $false, [Text.UTF8Encoding]::new($false))
  $logWriter.AutoFlush = $true
  $build = if ($RealBuild) { 'real npm install + vite build' } else { 'fake build' }
  Write-Host "Scenario $Scenario ($build): $($def.Description)"
  Write-Host "Sandbox $($sandbox.Dir)"
  Log "# $Scenario ($build)`n$($def.Description)`nExpect: $($def.Expect)`nSandbox: $($sandbox.Dir)`nStarted: $($started.ToString('s'))`nRepository: $RepoRoot"

  $before = Get-RealFootprint
  # A scenario with a Network or WindowsFolder phase can end up working in a Windows folder (from a network folder cmd falls back to the
  # Windows folder; PowerShell stays in its own folder when its Set-Location fails): nothing of the stand-ins may appear in either
  # (Test-WindowsFolderClean, read after the run beside the real footprint).
  $windowsBefore = @{}
  if (@($def.Phases | Where-Object { $_.Network -or $_.WindowsFolder }).Count) { foreach ($f in Get-FallbackFolders) { $windowsBefore[$f] = @(Get-WindowsFolderFootprint $f) } }
  # The platform's Git host for this run (fake-git.mjs): every phase's copy uploads to it, signed in through the stand-in helper.
  $gitHost = Start-FakeGitHost $sandbox
  Log "Stand-in Git host: $($sandbox.GitHost) (process $($gitHost.Id))"
  # The fake ms reaches the setup folder the way the real tool does: through the release's lock (scripts/install/cli), which
  # the zip carries with the tool resolved to the fake's package file; npm ci installs the other parts as locked.
  $cliPackage = New-FakeMsPackage -Destination $sandbox.Harness -NpmCache $npmCache
  $toolLock = New-HarnessToolLock $sandbox $cliPackage
  $zip = New-ReleaseZip -Destination (Join-Path $sandbox.Harness 'Mordecai.zip') -Prefix "Mordecai-$version" -Scratch $sandbox.Harness -Replace @{ $ToolLockPath = $toolLock }
  Log "Release zip: $zip (version $version)`nFake ms CLI: $cliPackage`nSetup tool lock in the zip: $toolLock"
  # A phase with Release = '<tag>' installs that release as published (1.13.2's own installers, Get-Mordecai.cmd and Update icon);
  # the tool is the fake ms package through MORDECAI_CLI_PACKAGE, as every install was before the lock existed.
  $oldReleases = @{}
  # A phase with LeaveOut installs from this working tree's release without those files (a release cut before they existed).
  $releasesWithout = @{}
  # The app folder the last phase ran in, for an uninstall after a stop that came before the icons (below).
  $lastAppDir = $null

  $phases = @($def.Phases)
  # The closed port the phase holds for its settings fixture (New-HeldPort), let go when the next phase starts or the run ends.
  $heldPort = $null
  for ($i = 0; $i -lt $phases.Count; $i++) {
    $ph = $phases[$i]
    if ($heldPort) { $heldPort.Socket.Dispose(); $heldPort = $null }
    # The sandbox's curl settings (FirstTry = held, below) last one phase.
    Remove-Item -LiteralPath (Join-Path $sandbox.Home '.curlrc') -Force -ErrorAction SilentlyContinue
    # 'blocked': a powershell.exe that records every start and answers nothing; 'blocked-file': one Windows can't start.
    $blocked = $ph.PowerShell -in 'blocked', 'blocked-file'
    $shell = if ($ph.PowerShell -eq 'blocked') { 'recording' } elseif ($blocked) { 'file' } else { '' }
    $policy = if ("$($ph.PowerShell)" -like 'policy-*') { "$($ph.PowerShell)".Substring(7) } else { $null }
    # The route this run must take (scenarios.ps1, Route): it picks the icon checks, the last-message reading and the route's
    # own setup checks, and a run that takes the other one is red.
    $route = if ($ph.Route) { "$($ph.Route)" } elseif ($blocked) { 'node' } else { 'ps' }
    if ($route -notin 'ps', 'node', 'none') { throw "Unknown route '$route' (ps, node or none)." }
    # NoIcons = <icon folders>: the folders this phase's install check expects to hold no icons ('Desktop', 'Programs'); an unknown name is refused now.
    $noIcons = @(Assert-IconFolders @($ph.NoIcons | Where-Object { $_ }))
    if ($ph.Window -and $ph.Window -ne 'wow64') { throw "Unknown window '$($ph.Window)' (wow64)." }
    # Bare = <package ids>: a bare computer. The stand-in winget comes first on PATH, ahead of everything else. Bare = @() is a
    # bare computer whose run must ask winget for nothing (a stop before any winget request).
    $bare = if ($null -ne $ph.Bare) { New-BareComputer $sandbox } else { $null }
    if (($ph.Winget -or $ph.KeepGit -or $ph.NoWinget -or $ph.OldNode) -and -not $bare) { throw 'Winget, KeepGit, NoWinget and OldNode are for a bare computer (Bare = <package ids>).' }
    if ($ph.NoWinget -and (@($ph.Bare).Count -or $ph.Winget)) { throw 'A phase with NoWinget has no winget to ask: Bare = @() and no Winget answers.' }
    $pathFirst = New-Shims $sandbox -FakeBuild:(-not $RealBuild) -Blocked $shell -PolicyPowerShell:([bool]$policy) -Bare:([bool]$bare) -Git "$($ph.Git)"
    # Gcm: this phase's Git Credential Manager (harness.psm1 Set-GcmPhase), its folder ahead of the computer's own Git.
    $gcm = if ($ph.Gcm) { "$($ph.Gcm)" } else { 'set-up' }
    $pathFirst = @($pathFirst) + @(Set-GcmPhase $sandbox $gcm)
    # NoWinget: a bare computer with no winget at all, so the stand-in isn't on PATH either (the run must find none, below).
    if ($bare -and -not $ph.NoWinget) { $pathFirst = @($bare.Winget.Dir) + @($pathFirst) }
    # OldNode: a Node.js 22 first on PATH (old-node-standin.cs), older than the floor.
    if ($ph.OldNode) { $pathFirst = @(Split-Path -Parent (New-OldNodeStandIn (Join-Path $sandbox.Harness 'shim-old-node'))) + @($pathFirst) }
    $recorded = Read-Setting $sandbox 'app-dir'
    $phaseZip = $zip
    $phaseVersion = $version
    if ($ph.Release) {
      if (-not $oldReleases.ContainsKey($ph.Release)) {
        $tagVersion = Get-TagVersion $ph.Release
        $oldReleases[$ph.Release] = @{ Version = $tagVersion; Zip = New-ReleaseZip -Destination (Join-Path $sandbox.Harness "Mordecai-$($ph.Release).zip") -Prefix "Mordecai-$tagVersion" -Scratch $sandbox.Harness -Tag $ph.Release }
        Log "Release $($ph.Release) as published: $($oldReleases[$ph.Release].Zip) (version $tagVersion)"
      }
      $phaseZip = $oldReleases[$ph.Release].Zip
      $phaseVersion = $oldReleases[$ph.Release].Version
    }
    if ($ph.LeaveOut) {
      if ($ph.Release) { throw 'LeaveOut changes this working tree''s release; a phase with Release installs that release as published.' }
      $key = (@($ph.LeaveOut) | Sort-Object) -join '|'
      if (-not $releasesWithout.ContainsKey($key)) {
        $releasesWithout[$key] = New-ReleaseZip -Destination (Join-Path $sandbox.Harness "Mordecai-without-$($releasesWithout.Count + 1).zip") -Prefix "Mordecai-$version" -Scratch $sandbox.Harness -Replace @{ $ToolLockPath = $toolLock } -Leave @($ph.LeaveOut)
        Log "Release zip without $(@($ph.LeaveOut) -join ', '): $($releasesWithout[$key])"
      }
      $phaseZip = $releasesWithout[$key]
    }
    $titles = @('Mordecai setup')
    $dialogs = $SetupDialogs
    switch ($ph.Entry) {
      'package' { $entry = Get-PackageEntry $sandbox $ph $phaseZip $phaseVersion; $appDir = $entry.AppDir; $file = $entry.File }
      'zip-view' {
        # Install-Mordecai.cmd double-clicked inside Mordecai.zip without extracting it: Windows copies that one file out to a
        # temporary folder of its own and runs it there, with nothing of Mordecai beside it.
        $appDir = Join-Path $sandbox.Temp "Temp1_Mordecai.zip\Mordecai-$phaseVersion"
        New-Item -ItemType Directory -Force -Path $appDir | Out-Null
        $file = Join-Path $appDir 'Install-Mordecai.cmd'
        $archive = [IO.Compression.ZipFile]::OpenRead($phaseZip)
        try { [IO.Compression.ZipFileExtensions]::ExtractToFile($archive.GetEntry("Mordecai-$phaseVersion/Install-Mordecai.cmd"), $file, $true) } finally { $archive.Dispose() }
      }
      'get-mordecai' { $entry = Get-GetterEntry $sandbox $ph $phaseZip $phaseVersion; $appDir = $entry.AppDir; $file = $entry.File }
      'update-icon' { $appDir = $recorded; $file = Join-Path $sandbox.Setup 'Update Mordecai.cmd' }
      # The Get-Mordecai.cmd an install left in the app folder, double-clicked there: the copy step rewrites the file it runs.
      'app-getter' { $appDir = $recorded; $file = if ($recorded) { Join-Path $recorded 'Get-Mordecai.cmd' } else { '' } }
      'uninstall' {
        $appDir = $recorded; $file = Join-Path $sandbox.Setup 'Uninstall Mordecai.cmd'
        # Setup stopped before it left the icon and recorded the app folder (node-fallback-stopped-node): the Manager double-clicks
        # Uninstall-Mordecai.cmd in the folder they unzipped, the one the last phase ran in.
        if (-not $recorded -and -not (Test-Path -LiteralPath $file) -and $lastAppDir) { $appDir = $lastAppDir; $file = Join-Path $lastAppDir 'Uninstall-Mordecai.cmd' }
        $titles = @('Uninstall Mordecai'); $dialogs = $UninstallDialogs
      }
      default { throw "Unknown entry '$($ph.Entry)'." }
    }
    if (-not $appDir) { throw "No app folder for entry '$($ph.Entry)': the setup folder records none." }
    $lastAppDir = $appDir
    # Network: the installer starts from the folder's network form, \\<this computer>\<drive>$\..., and MORDECAI_DIR is it too. A computer
    # that can't open that share, or an elevated run, is a harness failure (exit code 2), never a verdict.
    if ($ph.WindowsFolder) { $problem = Get-ElevatedRunProblem -Why 'the installer is expected to lose its working folder and stay in a Windows folder'; if ($problem) { throw "WindowsFolder: $problem" } }
    if ($ph.Network) {
      if ($ph.Entry -notin 'package', 'get-mordecai') { throw "Network is for the package and get-mordecai entries, not '$($ph.Entry)'." }
      $problem = Get-NetworkRunProblem $file
      if ($problem) { throw "Network: $problem" }
      $file = Get-NetworkForm $file
      $appDir = Get-NetworkForm $appDir
    }
    # Dialogs / Console: this phase's own answers, tried before the scenario file's (an environment ID, a sharing choice).
    if ($ph.Dialogs) { $dialogs = @($ph.Dialogs) + @($dialogs) }
    $console = if ($ph.Console) { @($ph.Console) + @($ConsoleAnswers) } else { $ConsoleAnswers }
    if (-not (Test-Path -LiteralPath $file)) { throw "The installer file isn't there: $file" }
    # Before: what an earlier run left behind (a different setup tool, regenerated code), made just before this phase.
    if ($ph.Before) {
      & $ph.Before $sandbox $appDir
      Log "Before this run: $($ph.Before.ToString().Trim() -replace '\s+', ' ')"
    }
    # Files in the setup folder this phase must leave as they were, read now.
    $kept = @{}
    foreach ($k in @($ph.SetupFilesKept | Where-Object { $_ })) {
      $p = Join-Path $sandbox.Setup $k
      $kept[$k] = if (Test-Path -LiteralPath $p) { [IO.File]::ReadAllText($p) } else { $null }
    }
    # AppFilesKept: files in the app folder this phase must leave as they were (what makes a copy its own).
    $keptApp = @{}
    foreach ($k in @($ph.AppFilesKept | Where-Object { $_ })) {
      $p = Join-Path $appDir $k
      $keptApp[$k] = if (Test-Path -LiteralPath $p) { [IO.File]::ReadAllText($p) } else { $null }
    }
    # NpmCache = 'empty': a cache of the run's own, so every package comes from the registry (none from your cache).
    $phaseCache = $npmCache
    if ($ph.NpmCache -eq 'empty') {
      $phaseCache = Join-Path $sandbox.Dir 'npm-cache-empty'
      New-Item -ItemType Directory -Force -Path $phaseCache | Out-Null
    }
    $extra = @{ MORDECAI_DIR = $appDir }
    # NoMordecaiDir: the getter runs without MORDECAI_DIR, so it reads the setup folder's app-dir itself, as on a Manager's computer (#345).
    if ($ph.NoMordecaiDir) {
      if ($ph.Entry -ne 'get-mordecai' -or $ph.Folder) { throw "NoMordecaiDir is for the get-mordecai entry without Folder, not '$($ph.Entry)'." }
      $extra['MORDECAI_DIR'] = $null
    }
    if ($ph.Entry -in 'get-mordecai', 'update-icon', 'app-getter') { $extra['MORDECAI_ARCHIVE'] = $phaseZip }
    # Proxy = cert | reset: the stand-in host's inspecting proxy answers every curl call of this run (#343), and a getter runs with no
    # archive, so it downloads through it. The run is refused below unless its environment reaches nothing else (Get-ProxyGuardRisk).
    if ($ph.Proxy) {
      if ($ph.Proxy -notin 'cert', 'reset') { throw "Unknown proxy mode '$($ph.Proxy)' (cert or reset)." }
      $extra['MORDECAI_ARCHIVE'] = $null
      $extra['HTTPS_PROXY'] = $sandbox.GitHost
      $extra['https_proxy'] = $sandbox.GitHost
    }
    # Archive = broken: the getter's MORDECAI_ARCHIVE is a file that isn't a zip, so tar fails.
    if ($ph.Archive) {
      if ($ph.Archive -ne 'broken') { throw "Unknown archive '$($ph.Archive)' (broken)." }
      $broken = Join-Path $sandbox.Harness 'broken.zip'
      [IO.File]::WriteAllText($broken, "Not a zip (the installer harness, Archive = broken).`n")
      $extra['MORDECAI_ARCHIVE'] = $broken
    }
    if ($ph.Release) { $extra['MORDECAI_CLI_PACKAGE'] = $cliPackage }
    if ($bare) {
      # The Program Files folder install-windows.cmd looks in for Git and Node.js after an install is the run's own.
      foreach ($k in 'ProgramFiles', 'ProgramW6432', 'ProgramFiles(x86)') { $extra[$k] = $bare.ProgramFiles }
      $extra['HARNESS_WINGET_LOG'] = $bare.Winget.Log
      # Where a user-Git answer writes its stub git.exe: the sandbox's per-user Git folder, never the real one.
      $extra['HARNESS_WINGET_USER_GIT'] = Get-UserGitDir $sandbox
      # Winget: the stand-in's answer per package id (an id without one exits 0 and installs nothing).
      if ($ph.Winget) { $extra['HARNESS_WINGET_ANSWERS'] = Write-WingetAnswers (Join-Path $sandbox.Harness "winget-answers-$($i + 1)") $ph.Winget }
      # On the PowerShell route a code that went in rebuilds PATH from this computer's saved PATH: refused before the run.
      if ($route -eq 'ps') {
        $rebuild = Get-PathRebuildRisk $ph.Winget ([IO.File]::ReadAllText((Join-Path $RepoRoot 'scripts\install\install-windows.ps1'))) -NoWinget:([bool]$ph.NoWinget)
        if ($rebuild) { throw "Refusing to run $($ph.Entry) on the PowerShell route: $rebuild." }
      }
    }
    if ($policy) { $extra['HARNESS_PS_POLICY'] = $policy }
    # NodeDownload: the stand-in for nodejs.org (New-NodeDownload), through the two levers; a yes to "Download it now?" is typed,
    # and Download clicked, only while MORDECAI_DOWNLOAD_DIR is the sandbox's folder.
    $downloadDir = ''
    if ($ph.NodeDownload) {
      $dl = New-NodeDownload $sandbox "$($ph.NodeDownload)"
      $extra['MORDECAI_DOWNLOADS'] = $dl.List
      $extra['MORDECAI_DOWNLOAD_DIR'] = $dl.Dir
      $downloadDir = Get-DownloadDir $sandbox
      Log "Node.js download stand-in ($($ph.NodeDownload)): $($dl.File) in $($dl.Dir), list $($dl.List)"
    }
    # NpmLogs = 'sandbox': npm's debug logs (and the stand-in npm's) in a folder of the run's own, where the installers find them.
    if ($ph.NpmLogs -eq 'sandbox') {
      $extra['npm_config_logs_dir'] = Join-Path $sandbox.Dir 'npm-logs'
      New-Item -ItemType Directory -Force -Path $extra['npm_config_logs_dir'] | Out-Null
    }
    # FAKE_NPM_STATE: a folder of the phase's own (not made until used) for the stand-in npm's :once markers (FAKE_NPM_FAIL=install:EBUSY:once).
    $extra['FAKE_NPM_STATE'] = Join-Path $sandbox.Dir "npm-state-$($i + 1)"
    # Pristine (the scenario's field): the working tree's generated folder, which the stand-in setup tool puts back into a connector file it
    # trimmed for a data policy (FAKE_MS_SKIP) when a later add comes without the policy.
    if ($def.Pristine) { $extra['FAKE_MS_PRISTINE'] = Join-Path $RepoRoot 'generated' }
    # ProxySettings = none (default) | manual | manual-source | script (#377): the computer's proxy as every installer of this phase
    # reads it, a settings fixture (tests/installer/proxy-samples.mjs) naming a closed port on 127.0.0.1 the harness holds for the
    # phase, through MORDECAI_PROXY_SETTINGS; no run reads this computer's own proxy. RunProxy = fixture: the run's own HTTPS_PROXY and
    # HTTP_PROXY are that proxy too. HandOn: the run starts with what the getter hands on after its retry through the proxy
    # (HTTPS_PROXY, HTTP_PROXY, NO_PROXY with loopback, NODE_USE_ENV_PROXY=1). The stand-in npm learns the proxy from FAKE_NPM_PROXY.
    # The getter's (#380): stand-in, stand-in-scheme or stand-in-http-only name the stand-in Git host's port instead, so a retry through
    # the computer's proxy reaches it (ProxyAnswer: refuse or sign-in, how it answers each CONNECT).
    $proxySettings = if ($ph.ProxySettings) { "$($ph.ProxySettings)" } else { 'none' }
    if ($proxySettings -notin 'none', 'manual', 'manual-source', 'script', 'stand-in', 'stand-in-scheme', 'stand-in-http-only') { throw "Unknown proxy settings '$proxySettings' (none, manual, manual-source, script, stand-in, stand-in-scheme or stand-in-http-only)." }
    if ($ph.ProxyAnswer -and $ph.ProxyAnswer -notin 'refuse', 'sign-in') { throw "Unknown proxy answer '$($ph.ProxyAnswer)' (refuse or sign-in)." }
    if ($ph.ProxyAnswer -and $ph.Proxy) { throw 'Proxy and ProxyAnswer both name the stand-in proxy''s mode: use one.' }
    $heldPort = New-HeldPort
    $fixtureProxy = "http://127.0.0.1:$($heldPort.Port)"
    $settingsDir = Join-Path $sandbox.Harness "proxy-settings-$($i + 1)"
    & node (Join-Path $PSScriptRoot 'proxy-samples.mjs') write $settingsDir "$($heldPort.Port)" "$(([uri]$sandbox.GitHost).Port)"
    if ($LASTEXITCODE -ne 0) { throw "proxy-samples.mjs couldn't write the settings fixtures to $settingsDir." }
    $extra['MORDECAI_PROXY_SETTINGS'] = Join-Path $settingsDir "harness-$proxySettings.txt"
    $extra['FAKE_NPM_PROXY'] = $fixtureProxy
    if ($ph.RunProxy -and $ph.RunProxy -notin 'fixture', 'credential', 'canary', 'held', 'stand-in') { throw "Unknown run proxy '$($ph.RunProxy)' (fixture, credential, canary, held or stand-in)." }
    if ($ph.RunProxy -eq 'fixture' -or $ph.HandOn) { $extra['HTTPS_PROXY'] = $fixtureProxy; $extra['HTTP_PROXY'] = $fixtureProxy }
    # RunProxy = credential (#381): the run's own HTTPS_PROXY and HTTP_PROXY are the held port behind a made-up user name and password,
    # which setup must never send, show or write (NotLogged holds the harness's logs to it).
    if ($ph.RunProxy -eq 'credential') { $extra['HTTPS_PROXY'] = "http://user:secret@127.0.0.1:$($heldPort.Port)"; $extra['HTTP_PROXY'] = $extra['HTTPS_PROXY'] }
    # RunProxy = held | stand-in (#382): the run's own HTTPS_PROXY and HTTP_PROXY are the closed port the phase holds (the first push fails
    # at once with "Failed to connect"), or the stand-in Git host's proxy (ProxyAnswer says how it answers). GitProxy = held: Git's own
    # proxy setting for this run (GIT_CONFIG_COUNT, never a settings file) is the held port, so a push to a .invalid host reaches nothing
    # while the run has no proxy variable at all.
    if ($ph.RunProxy -eq 'held') { $extra['HTTPS_PROXY'] = $fixtureProxy; $extra['HTTP_PROXY'] = $fixtureProxy }
    if ($ph.RunProxy -eq 'stand-in') { $extra['HTTPS_PROXY'] = $sandbox.GitHost; $extra['HTTP_PROXY'] = $sandbox.GitHost }
    if ($ph.GitProxy) {
      if ($ph.GitProxy -ne 'held') { throw "Unknown Git proxy '$($ph.GitProxy)' (held)." }
      $extra['GIT_CONFIG_COUNT'] = '1'; $extra['GIT_CONFIG_KEY_0'] = 'http.proxy'; $extra['GIT_CONFIG_VALUE_0'] = $fixtureProxy
    }
    # FirstTry = held (#380): a getter runs with no MORDECAI_ARCHIVE, and its first try goes to the closed port the phase holds, so it
    # fails at once (curl exit 7) without reaching the network: through the sandbox's curl settings (proxy = the held port, in its home,
    # which curl reads), or, with RunProxy = canary, through the run's own HTTPS_PROXY, the held port behind a user name and a password
    # that would run as a command if cmd ever expanded it (http://user:secret&echo&CANARY@127.0.0.1:<port>).
    $curlSettings = ''
    # On any other entry (#384) it is the Node.js download's first try, which reads no curl settings (curl -q): through the run's own
    # HTTPS_PROXY, the held port, with no download folder (NodeDownload unset), so the Download answer is allowed only under that guard.
    if ($ph.FirstTry -and $ph.Entry -notin 'get-mordecai', 'update-icon', 'app-getter') {
      if ($ph.FirstTry -ne 'held') { throw "Unknown first try '$($ph.FirstTry)' (held)." }
      if ($ph.RunProxy -or $ph.NodeDownload -or $ph.Proxy) { throw 'FirstTry = held on an installer entry is the Node.js download''s first try: no RunProxy, NodeDownload or Proxy.' }
      $extra['HTTPS_PROXY'] = $fixtureProxy
    } elseif ($ph.FirstTry) {
      if ($ph.FirstTry -ne 'held') { throw "Unknown first try '$($ph.FirstTry)' (held)." }
      $extra['MORDECAI_ARCHIVE'] = $null
      if ($ph.RunProxy -eq 'canary') { $extra['HTTPS_PROXY'] = "http://user:secret&echo&CANARY@127.0.0.1:$($heldPort.Port)" }
      elseif ($ph.RunProxy) { throw 'FirstTry = held takes RunProxy canary or none.' }
      else {
        $curlSettings = "proxy = `"$fixtureProxy`""
        [IO.File]::WriteAllText((Join-Path $sandbox.Home '.curlrc'), "$curlSettings`n", [Text.UTF8Encoding]::new($false))
      }
    } elseif ($ph.RunProxy -eq 'canary') { throw 'RunProxy = canary is for FirstTry = held.' }
    if ($ph.HandOn) { $extra['NO_PROXY'] = 'localhost,127.0.0.1,::1'; $extra['NODE_USE_ENV_PROXY'] = '1' }
    if ($ph.Env) { foreach ($k in $ph.Env.Keys) { $extra[$k] = $ph.Env[$k] } }
    Set-FakeGitHostRun $sandbox ($i + 1) "$($extra['FAKE_MS_FAIL'])" "$(if ($ph.ProxyAnswer) { $ph.ProxyAnswer } else { $ph.Proxy })"
    $childEnv = New-ChildEnvironment $sandbox $extra $pathFirst $phaseCache -Bare:([bool]$bare) -BareKeep $(if ($ph.KeepGit) { @('git.exe') } else { @() })
    # A yes to "Install it now?" runs winget: refused here, before the installer starts, and again where Invoke-Installer types it,
    # unless the winget this run finds first is the stand-in.
    $unsafe = Get-UnsafeWingetAnswer $console $childEnv['Path'] $(if ($bare) { $bare.Winget.Dir } else { '' })
    if ($unsafe) { throw "Refusing to run $($ph.Entry): $unsafe." }
    # A yes to "Download it now?" downloads from nodejs.org unless MORDECAI_DOWNLOAD_DIR is the sandbox's folder.
    # A yes with no MORDECAI_DOWNLOAD_DIR is allowed only when the run's curl reaches nothing but the stand-in host's proxy (#343), or its
    # first try goes to the held port through the run's own HTTPS_PROXY (#384).
    $heldAddress = if ($ph.FirstTry) { $fixtureProxy } else { '' }
    $proxyGuarded = Test-DownloadProxyGuard $childEnv $sandbox.GitHost $heldAddress
    $unsafe = Get-UnsafeDownloadAnswer $console "$($childEnv['MORDECAI_DOWNLOAD_DIR'])" (Get-DownloadDir $sandbox) -ProxyGuarded:$proxyGuarded
    if ($unsafe) { throw "Refusing to run $($ph.Entry): $unsafe." }
    # A getter with no MORDECAI_ARCHIVE downloads with curl: only under the same guard.
    $unsafe = Get-GetterArchiveRisk $ph.Entry $childEnv $sandbox.GitHost $(if ($ph.FirstTry) { $fixtureProxy } else { '' }) $curlSettings
    if ($unsafe) { throw "Refusing to run $($ph.Entry): $unsafe." }
    # A first try held by the sandbox's curl settings only once curl is seen to read them (a probe to the stand-in on 127.0.0.1).
    if ($curlSettings) {
      $unsafe = Test-CurlSettingsRead $childEnv $sandbox.GitHost
      if ($unsafe) { throw "Refusing to run $($ph.Entry): $unsafe." }
    }
    # Every proxy a phase names is on 127.0.0.1: its settings fixture and its HTTPS_PROXY and HTTP_PROXY (#377).
    $unsafe = Get-LoopbackProxyRisk $childEnv ([IO.File]::ReadAllText($childEnv['MORDECAI_PROXY_SETTINGS']))
    if ($unsafe) { throw "Refusing to run $($ph.Entry): $unsafe." }
    if ($ph.NoWinget -and ($found = Resolve-OnPath 'winget' $childEnv['Path'])) { throw "Refusing to run $($ph.Entry) with no winget: the run's PATH still finds $found." }

    $label = "run $($i + 1) of $($phases.Count): $($ph.Entry)$(if ($shell -eq 'recording') { ', PowerShell blocked' } elseif ($shell -eq 'file') { ', PowerShell blocked (a file Windows refuses to start)' })$(if ($policy) { ", execution policy $policy by Group Policy" })$(if ($ph.Motw) { ', files marked as downloaded' })$(if ($gcm -ne 'set-up') { ", Git Credential Manager $gcm" })$(if ($ph.Entry -ne 'uninstall') { ", $(@{ ps = 'PowerShell route'; node = 'Node.js route'; none = 'no route' }[$route])" })"
    Write-Host ''
    Write-Host "== $label"
    Write-Host "   $file"
    # A proxy address's user name and password are logged as <credentials> (#381: NotLogged), as the stand-ins log them.
    Log "`n## $label`nFile: $file`nApp folder: $appDir`nExtra environment: $(($extra.Keys | Sort-Object | ForEach-Object { "$_=$("$($extra[$_])" -replace '^([a-z][a-z0-9+.-]*://)?[^@/]*@', '$1<credentials>@')" }) -join '; ')"
    $globalBefore = Get-GlobalSettings $sandbox
    $msBefore = (Read-JsonLines $sandbox.MsLog).Count
    $psStartsBefore = @(Get-PowerShellStarts (Get-PowerShellStartsDir $sandbox)).Count
    $npmBefore = (Read-JsonLines $sandbox.NpmLog).Count
    $gcmBefore = (Read-JsonLines $sandbox.GcmLog).Count
    $hostBefore = (Read-JsonLines $sandbox.GitHostLog).Count
    $pushesBefore = @(Get-PushRoutes $sandbox.GitTrace2 $fixtureProxy $sandbox.GitHost).Count
    $wingetBefore = if ($bare) { (Read-JsonLines $bare.Winget.Log).Count } else { 0 }
    # The uninstaller asks Task Scheduler about the weekly check by name; its copy in the setup folder must take the
    # harness's throwaway name (MORDECAI_TASK_NAME), or it would find, list and delete the real task.
    if ($ph.Entry -eq 'uninstall' -and $before.Task -and (Get-Content -LiteralPath $file -Raw) -notmatch 'MORDECAI_TASK_NAME') {
      throw "This computer has the real scheduled task 'Mordecai update check' and $file doesn't take its task name from MORDECAI_TASK_NAME: running it would delete the real task."
    }
    # ChildrenEnded (#355): what the stand-in recorded before this phase; the check runs inside Invoke-Installer, before its clean-up.
    $hangsBefore = @(Read-JsonLines (Join-Path $sandbox.Harness 'fake-ms-hang.jsonl')).Count
    $beforeCleanUp = if ($ph.ChildrenEnded) { { param($since) Test-ChildrenEnded $sandbox $hangsBefore $since } } else { $null }
    $turn = Enter-ClipboardTurn
    try {
      $r = Invoke-Installer -File $file -Environment $childEnv -Dialogs $dialogs -Console $console -Titles $titles -WindowChecks $sandbox.Window -WingetStandIn $(if ($bare) { $bare.Winget.Dir } else { '' }) -DownloadDir $downloadDir -ProxyAddress $sandbox.GitHost -HeldAddress $heldAddress `
        -IdleSeconds $(if ($RealBuild) { 900 } else { 180 }) -TimeoutSeconds $(if ($RealBuild) { 3600 } else { 900 }) `
        -Say { param($line) Write-Host "   $line" } -Wow64:($ph.Window -eq 'wow64') -BeforeCleanUp $beforeCleanUp
    } finally { Exit-ClipboardTurn $turn }
    $calls = @(Read-JsonLines $sandbox.MsLog | Select-Object -Skip $msBefore)
    $npmCalls = @(Read-JsonLines $sandbox.NpmLog | Select-Object -Skip $npmBefore)
    $gcmCalls = @(Read-JsonLines $sandbox.GcmLog | Select-Object -Skip $gcmBefore)
    $hostCalls = @(Read-JsonLines $sandbox.GitHostLog | Select-Object -Skip $hostBefore)
    # Git's event trace holds the run's own proxy variables; a user name and password in them is written <credentials> (#381, #382).
    Hide-TraceCredentials $sandbox
    # Every start of PowerShell this phase made on the blocked route, and the ones that weren't the route check.
    $ps = Get-PowerShellStartsVerdict (Get-PowerShellStartsDir $sandbox) $psStartsBefore
    $psStarts = @($ps.Starts)
    $psProblems = @($ps.Problems)

    Log "`n### What happened ($($r.Seconds) s, cmd exit code $($r.ExitCode))"
    $r.Events | ForEach-Object { Log $_ }
    if ($shell -eq 'recording') {
      Log "`n### PowerShell starts ($($psStarts.Count); the route check is the only one a run may make)"
      $psStarts | ForEach-Object { Log $_ }
    }
    Log "`n### Black window"
    Log $r.Transcript
    Log "`n### ms calls"
    $calls | ForEach-Object { Log ($_ | ConvertTo-Json -Compress -Depth 5) }
    Log "`n### npm calls"
    $npmCalls | ForEach-Object { Log ($_ | ConvertTo-Json -Compress -Depth 5) }
    Log "`n### Git Credential Manager (the stand-in)"
    $gcmCalls | ForEach-Object { Log ($_ | ConvertTo-Json -Compress -Depth 5) }
    Log "`n### Git host (the stand-in)"
    $hostCalls | ForEach-Object { Log ($_ | ConvertTo-Json -Compress -Depth 5) }
    $last = Get-LastMessage $r -Node:($route -eq 'node')
    Log "`n### Last message`n$last"

    $failures = @()
    # The route the run took must be the one this phase declares (the uninstaller isn't part of the route check). A run on
    # the other route, or on neither, is red for that before anything else, finished or not: its stop would be read, and its
    # setup checked, against the wrong route.
    $wrongRoute = @(if ($ph.Entry -ne 'uninstall') { Test-Route $r $route | ForEach-Object { $_ } })
    $routeSymptom = if ($wrongRoute.Count) { "check failed: $($wrongRoute[0])" }
    # ExpectStop: this phase must stop where the regex says (what the person reads: the "Setup stopped" dialog, or the
    # black window's last lines on the node path). A stop it expects isn't a symptom, and the next phase runs.
    $stopped = $r.Symptom -or -not $r.Done
    if ($ph.ExpectStop) {
      $said = if ($r.Symptom) { $r.Symptom } else { $r.Transcript }
      if (-not $stopped) { $failures += "it finished, but this run must stop: $($ph.ExpectStop)" }
      elseif ($said -notmatch $ph.ExpectStop) { $symptom = if ($routeSymptom) { $routeSymptom } else { Get-StopSymptom $r -Node:($route -eq 'node') } }
      else { Log "`n### Stopped as expected ($($ph.ExpectStop))"; Write-Host "   stopped as expected: $($ph.ExpectStop)" }
    }
    # Saw / NotSaw: what the person must (not) be shown in this run, matched against the dialogs and the black window.
    $shown = "$($r.Events -join "`n")`n$($r.Transcript)"
    $seen = @(@($ph.Saw | Where-Object { $_ } | Where-Object { $shown -notmatch $_ } | ForEach-Object { "the person was never shown: $_" }) +
      @($ph.NotSaw | Where-Object { $_ } | Where-Object { $shown -match $_ } | ForEach-Object { "the person was shown: $([regex]::Match($shown, $_).Value.Trim())" }))
    # SawInWindow: what the black window itself must show (not a dialog), in the order a regex with [\s\S]* names.
    $seen = @($seen) + @($ph.SawInWindow | Where-Object { $_ } | Where-Object { "$($r.Transcript)" -notmatch $_ } | ForEach-Object { "the black window never showed: $_" })
    # NoMsCalls: ms verbs this run must never have reached (a run that stops before publishing makes no deploy call).
    $seen = @($seen) + @($ph.NoMsCalls | Where-Object { $_ } | Where-Object { $verb = $_; @($calls | Where-Object { (Get-MsVerb $_) -eq $verb }).Count } |
      ForEach-Object { "ms was asked to '$_', which this run must never reach" })
    # NoNpmCalls: a run that stops before the app is installed never reaches npm.
    if ($ph.NoNpmCalls) { $seen = @($seen) + @(Test-NoNpmCalls $npmCalls) }
    # MsCalls: regexes for calls this run must have made (the arguments, joined by spaces), such as an environment ID.
    $seen = @($seen) + @($ph.MsCalls | Where-Object { $_ } | Where-Object { $re = $_; -not @($calls | Where-Object { ($_.argv -join ' ') -match $re }).Count } |
      ForEach-Object { "ms was never asked: $_ (it was asked: $(($calls | ForEach-Object { $_.argv -join ' ' }) -join ' | '))" })
    # MsCallCounts: the exact number of calls of each kind (a second update publishes twice: '^app deploy$' = 1).
    $seen = @($seen) + @(Test-MsCallCounts $calls $ph.MsCallCounts)
    # MsOrder: calls this run made in that order (the sign-out before the new sign-in, #356).
    $seen = @($seen) + @(Test-MsOrder $calls @($ph.MsOrder | Where-Object { $_ }))
    # FirstApp (#349): a new computer's run updated the app the scenario's first registration made, on top of its history, through the host.
    if ($ph.FirstApp) { $seen = @($seen) + @(Test-FirstApp -Sandbox $sandbox -AppDir $appDir -Earlier @(Read-JsonLines $sandbox.MsLog | Select-Object -First $msBefore) -Calls $calls -HostCalls $hostCalls) }
    # The guard by the phase's last app install (#386): one npm run build after a good one; no upload (git push, from Git's event
    # trace, read only for a phase that stopped) and no publish after a failed one that ended in a stop.
    $pushCount = if ($stopped) { @(Get-PushRoutes $sandbox.GitTrace2 $fixtureProxy $sandbox.GitHost -Skip $pushesBefore).Count } else { 0 }
    $seen = @($seen) + @(Test-AppBuild -NpmCalls $npmCalls -MsCalls $calls -Pushes $pushCount -Stopped:$stopped)
    # LockKept: the uploaded commit carries the release's package-lock.json.
    if ($ph.LockKept) { $seen = @($seen) + @(Test-LockKept -AppDir $appDir -MsCalls $calls -Release ([IO.File]::ReadAllText((Join-Path $RepoRoot 'package-lock.json')))) }
    # LastSaw / LastNotSaw: what the installer's last message (the stop, or the closing message) must (not) show, apart from
    # what the setup tool itself printed in the black window above it.
    $seen = @($seen) + @(@($ph.LastSaw | Where-Object { $_ } | Where-Object { $last -notmatch $_ } | ForEach-Object { "the last message never showed: $_" }) +
      @($ph.LastNotSaw | Where-Object { $_ } | Where-Object { $last -match $_ } | ForEach-Object { "the last message showed: $([regex]::Match($last, $_).Value.Trim())" }))
    # The installer asked npm for the setup tool by name, from the registry, instead of installing it from the release's lock: it
    # would have run Microsoft's real CLI (fake-npm.mjs refuses it, so the run is red whatever the installer did next).
    $seen = @($seen) + @($npmCalls | Where-Object { $_.refused } | ForEach-Object { "the installer tried to install the setup tool without its lock (npm $($_.argv -join ' '))" })
    # A call reached the setup tool with CI=true, which the fake refuses as the real one does (its log marks it "ci"). On any
    # call, read or shown in the window: a refused read can pass unseen (auth status reads as signed out, app play as no link).
    $seen = @($seen) + @($calls | Where-Object { $_.ci } | ForEach-Object { "the setup tool got CI=true and refused 'ms $($_.argv -join ' ')' as a service-principal sign-in" })
    # A bare computer: winget was asked for exactly the packages the scenario names, and nothing was installed.
    if ($bare) {
      $wingetCalls = @(Read-JsonLines $bare.Winget.Log | Select-Object -Skip $wingetBefore)
      Log "`n### winget calls (the stand-in; nothing was installed)"
      $wingetCalls | ForEach-Object { Log ($_ | ConvertTo-Json -Compress -Depth 5) }
      $seen = @($seen) + @(Test-BareComputer -WingetCalls $wingetCalls -WingetIds @($ph.Bare) -ProgramFilesBefore $bare.Before -ProgramFilesAfter (Get-FolderListing $bare.ProgramFiles))
      # A user-Git answer that was asked for left its stub in the sandbox's per-user Git folder.
      $userGitIds = @(if ($ph.Winget) { $ph.Winget.Keys | Where-Object { $ph.Winget[$_].UserGit } })
      $askedUserGit = @($userGitIds | Where-Object { $id = $_; @($wingetCalls | Where-Object { $_.argv -contains $id }).Count })
      if ($askedUserGit.Count -and -not (Test-Path -LiteralPath (Join-Path (Get-UserGitDir $sandbox) 'git.exe'))) {
        $seen = @($seen) + @("the stand-in winget's user-Git answer left no git.exe in the sandbox's per-user Git folder $(Get-UserGitDir $sandbox)")
      }
    }
    # Registering, adding a connector and signing in ran with standard output on the black window, where the prompts are.
    $notOnWindow = Test-MsConsole $calls
    $seen = @($seen) + @($notOnWindow)
    # Git reached no credential helper but the stand-in (Git's trace), in any run: a real one would sign in for real.
    $seen = @($seen) + @(Test-CredentialHelpers $sandbox)
    # GcmWindows: how many times the stand-in Git Credential Manager opened its sign-in window in this run.
    if ($null -ne $ph.GcmWindows) {
      $windows = @($gcmCalls | Where-Object { $_.window }).Count
      if ($windows -ne $ph.GcmWindows) { $seen = @($seen) + @("Git Credential Manager opened its sign-in window $windows time(s) in this run, not $($ph.GcmWindows)") }
    }
    # SetupHas / SetupLacks: what the setup folder holds afterwards; NoLocalPath: nothing shown names the local app-data path.
    $seen = @($seen) + @(Test-SetupFolder $sandbox $ph.SetupHas $ph.SetupLacks)
    # SetupFilesKept: files in the setup folder this phase must leave as they were (read before the run), on a run that stops too.
    foreach ($k in $kept.Keys) {
      $p = Join-Path $sandbox.Setup $k
      $now = if (Test-Path -LiteralPath $p) { [IO.File]::ReadAllText($p) } else { $null }
      if ($null -eq $now) { $seen = @($seen) + @("the setup folder lost '$k'") }
      elseif ($now -ne $kept[$k]) { $seen = @($seen) + @("the setup folder's '$k' changed") }
    }
    # AppLacks: names the app folder must not hold afterwards ('.git': a run that stopped before preparing the folder, #347).
    $seen = @($seen) + @($ph.AppLacks | Where-Object { $_ } | Where-Object { Test-Path -LiteralPath (Join-Path $appDir $_) } | ForEach-Object { "the app folder has '$_'" })
    # TempLacks: names (wildcards) the sandbox's temporary folder must not hold afterwards ('mordecai-download-*': the download, #349).
    $seen = @($seen) + @($ph.TempLacks | Where-Object { $_ } | Where-Object { @(Get-ChildItem -LiteralPath $sandbox.Temp -Filter $_ -Force -ErrorAction SilentlyContinue).Count } | ForEach-Object { "the temporary folder still holds '$_'" })
    if ($ph.NoLocalPath) { $seen = @($seen) + @(Test-NoLocalPath $shown $sandbox) }
    # ShareLater: the 'share-later' setting after the phase, yes or absent.
    if ($ph.ShareLater) { $seen = @($seen) + @(Test-ShareLater $sandbox $ph.ShareLater) }
    # NoPrivateText: the last message holds no address of the Git host, no id and no user folder.
    if ($ph.NoPrivateText) { $seen = @($seen) + @(Test-NoPrivateText $last $sandbox) }
    # Upstream: the remote the copy's branch tracks afterwards (the branch it is on, as the installers' own upload rule reads it).
    if ($ph.Upstream) {
      $branch = "$(& git -C $appDir symbolic-ref --quiet --short HEAD)".Trim()
      $tracks = if ($branch) { "$(& git -C $appDir config --get "branch.$branch.remote")".Trim() } else { '' }
      if (-not $branch) { $seen = @($seen) + @("the copy is on no branch, so it tracks no remote (not '$($ph.Upstream)')") }
      elseif ($tracks -ne $ph.Upstream) { $seen = @($seen) + @("the copy's branch $branch tracks '$tracks', not '$($ph.Upstream)'") }
    }
    # NpmInstalls, TrustStays, NodeOptionsKept, NoTrust, MsTrust: the certificate retry, from the stand-in npm's and ms's logs (Test-TrustRetry).
    $seen = @($seen) + @(Test-TrustRetry -NpmCalls $npmCalls -MsCalls $calls -Phase $ph)
    # NpmProxied, MsProxied, ProxyStays, NoProxyHas: the proxy retry, from the same logs (Test-NpmProxy), against the phase's fixture proxy.
    $seen = @($seen) + @(Test-NpmProxy -NpmCalls $npmCalls -MsCalls $calls -Phase $ph -Proxy $fixtureProxy)
    # ChildrenEnded (#355): right after the stop, before the harness stopped anything of the run, no process the stand-in recorded still ran.
    if ($ph.ChildrenEnded) { $seen = @($seen) + @($r.BeforeCleanUp) }
    # NotLogged (#381): text no harness log of this run holds (the stand-ins' logs, Git's trace, this run's log so far).
    if ($ph.NotLogged) { $seen = @($seen) + @(Test-NotLogged $sandbox @($ph.NotLogged)) }
    # Connects: how many CONNECT requests the stand-in host's inspecting proxy answered in this run (each curl call through it is one).
    if ($null -ne $ph.Connects) {
      $connects = @($hostCalls | Where-Object { $_.method -eq 'CONNECT' }).Count
      if ($connects -ne $ph.Connects) { $seen = @($seen) + @("the stand-in proxy answered $connects CONNECT request(s) in this run, not $($ph.Connects)") }
    }
    # ConnectTo: the host:port every CONNECT request of this run asked for (#380: github.com:443).
    if ($ph.ConnectTo) {
      foreach ($c in @($hostCalls | Where-Object { $_.method -eq 'CONNECT' -and $_.path -ne $ph.ConnectTo })) { $seen = @($seen) + @("a CONNECT request asked for $($c.path), not $($ph.ConnectTo)") }
    }
    # PushProxied (#382): how each git push of this run went, in order, from Git's event trace: 'direct' (no HTTPS_PROXY), 'held' (the
    # closed port the phase holds), 'stand-in' (the stand-in Git host's proxy), 'stand-in+loopback' (that, with loopback in NO_PROXY).
    if ($ph.PushProxied) {
      $pushes = @(Get-PushRoutes $sandbox.GitTrace2 $fixtureProxy $sandbox.GitHost -Skip $pushesBefore)
      Log "`n### Git pushes (Git's event trace)`n$($pushes -join "`n")"
      if (($pushes -join ',') -ne (@($ph.PushProxied) -join ',')) { $seen = @($seen) + @("the pushes went [$($pushes -join ', ')], not [$(@($ph.PushProxied) -join ', ')]") }
    }
    # GlobalUnchanged: the run changed no setting outside itself (NODE_OPTIONS for the user or the computer, the home's .npmrc or .gitconfig).
    if ($ph.GlobalUnchanged) { $seen = @($seen) + @(Compare-GlobalSettings $globalBefore (Get-GlobalSettings $sandbox)) }
    if (-not $ph.ExpectStop -and -not $r.Symptom -and $r.Done) {
      $gestalt = if ($ph.Gestalt) { $ph.Gestalt } else { 'none' }
      $failures = switch ($ph.Check) {
        'fresh' { Test-Install -Sandbox $sandbox -AppDir $appDir -Calls $calls -Version $version -Route $route -Gestalt $gestalt -NoIcons $noIcons }
        'update' { Test-Install -Sandbox $sandbox -AppDir $appDir -Calls $calls -Version $version -Route $route -Update -ToolReplaced:([bool]$ph.ToolReplaced) -NpmCalls $npmCalls -Gestalt $gestalt -NoIcons $noIcons }
        # An earlier release's own install (Release = '<tag>'): the setup that finished is the starting point, not a thing under test.
        'released' { @() }
        # A first install run again after it stopped: registering and connecting were done, so it does neither again.
        'resume' { Test-Install -Sandbox $sandbox -AppDir $appDir -Calls $calls -Version $version -Route $route -Update -NpmCalls $npmCalls -Gestalt $gestalt }
        # The same for a run that stopped while connecting: it registers nothing again but connects what was left.
        'resume-connect' { Test-Install -Sandbox $sandbox -AppDir $appDir -Calls $calls -Version $version -Route $route -Update -AddsAllowed -NpmCalls $npmCalls -Gestalt $gestalt }
        'uninstalled' { Test-Uninstalled -Sandbox $sandbox -AppDir $appDir }
        default { throw "Unknown check '$($ph.Check)'." }
      }
      $failures = @($wrongRoute) + @($seen) + @($failures)
      foreach ($k in $keptApp.Keys) {
        $p = Join-Path $appDir $k
        $now = if (Test-Path -LiteralPath $p) { [IO.File]::ReadAllText($p) } else { $null }
        if ($null -eq $now) { $failures += "the app folder lost '$k'" }
        elseif ($now -ne $keptApp[$k]) { $failures += "the app folder's '$k' was overwritten by the update" }
      }
      foreach ($k in @($ph.AppFilesPresent | Where-Object { $_ })) {
        if (-not (Test-Path -LiteralPath (Join-Path $appDir $k))) { $failures += "the app folder has no '$k' after the update" }
      }
      # AppFilesAs: files in the app folder that must equal, byte for byte, a copy a Before saved in the sandbox's harness folder (#348).
      foreach ($k in @($ph.AppFilesAs.Keys | Sort-Object)) {
        $p = Join-Path $appDir $k
        $saved = Join-Path $sandbox.Harness $ph.AppFilesAs[$k]
        if (-not (Test-Path -LiteralPath $saved)) { throw "AppFilesAs: no saved copy $($ph.AppFilesAs[$k]) in the harness folder." }
        if (-not (Test-Path -LiteralPath $p)) { $failures += "the app folder has no '$k'"; continue }
        if ((Get-FileHash -LiteralPath $p).Hash -ne (Get-FileHash -LiteralPath $saved).Hash) { $failures += "the app folder's '$k' isn't the one saved before the run ($($ph.AppFilesAs[$k]))" }
      }
      # AppFileCounts: how many times each regex matches the text of a file in the app folder after the phase.
      foreach ($k in @($ph.AppFileCounts.Keys | Sort-Object)) {
        $p = Join-Path $appDir $k
        $text = if (Test-Path -LiteralPath $p) { [IO.File]::ReadAllText($p) } else { $null }
        if ($null -eq $text) { $failures += "the app folder has no '$k' to count in"; continue }
        foreach ($re in @($ph.AppFileCounts[$k].Keys | Sort-Object)) {
          $n = ([regex]::Matches($text, $re)).Count
          if ($n -ne $ph.AppFileCounts[$k][$re]) { $failures += "the app folder's '$k' matches $re $n time(s), not $($ph.AppFileCounts[$k][$re])" }
        }
      }
      Log "`n### Checks ($($ph.Check))"
      if ($failures.Count) { $failures | ForEach-Object { Log "FAIL $_" } } else { Log 'all passed' }
      Write-Host "   checks ($($ph.Check)): $(if ($failures.Count) { "$($failures.Count) failed" } else { 'all passed' })"
      $failures | ForEach-Object { Write-Host "     FAIL $_" }
    }
    if ($ph.ExpectStop) {
      $failures = @($wrongRoute) + @($failures) + @($seen)
      if ($failures.Count) { $failures | ForEach-Object { Log "FAIL $_"; Write-Host "     FAIL $_" } }
      if (-not $symptom -and $failures.Count) { $symptom = "check failed: $($failures[0])$(if ($failures.Count -gt 1) { " (and $($failures.Count - 1) more, see the log)" })" }
    }
    elseif ($r.Symptom -or -not $r.Done) {
      $wrongRoute | ForEach-Object { Log "FAIL $_"; Write-Host "     FAIL $_" }
      $symptom = if ($routeSymptom) { $routeSymptom } else { Get-StopSymptom $r -Node:($route -eq 'node') }
      # A stopped run too: Git reaching a credential helper but the stand-in would have signed in for real, so it is the verdict.
      $helpers = @(Test-CredentialHelpers $sandbox)
      if ($helpers.Count) { $helpers | ForEach-Object { Log "FAIL $_"; Write-Host "     FAIL $_" }; $symptom = "check failed: $($helpers[0])" }
    }
    elseif ($failures.Count) { $symptom = "check failed: $($failures[0])$(if ($failures.Count -gt 1) { " (and $($failures.Count - 1) more, see the log)" })" }
    # PowerShell started for anything but the route check is the verdict, whatever else the run did: it is the cause.
    if ($psProblems.Count) {
      $psProblems | ForEach-Object { Log "FAIL $_"; Write-Host "     FAIL $_" }
      $symptom = Get-PowerShellStartsSymptom $psProblems $symptom
    }
    if ($symptom) { $where = $label; break }
  }

  $touched = @(Compare-RealFootprint $before)
  # A stand-in file in the Windows folder is the verdict whatever else the run did: the run wrote where it never may.
  $windowsWrites = @($windowsBefore.Keys | ForEach-Object { Test-WindowsFolderClean $windowsBefore[$_] $_ })
  if ($windowsWrites.Count) {
    Log "`n### The Windows folder`n$($windowsWrites -join "`n")"
    $symptom = "touched the Windows folder: $($windowsWrites -join '; ')"
  }
  if ($touched.Count) {
    Log "`n### The real computer`n$($touched -join "`n")"
    if (-not $symptom) { $symptom = "touched the real computer: $($touched -join '; ')" }
  }
  $verdict = if ($symptom) { 'red' } else { 'green' }
} catch {
  $verdict = 'error'
  $symptom = "harness: $($_.Exception.Message)"
  Log "`n### Harness error`n$($_ | Out-String)"
} finally {
  if ($heldPort) { $heldPort.Socket.Dispose() }
  if ($sandbox) { Remove-Item -LiteralPath (Join-Path $sandbox.Home '.curlrc') -Force -ErrorAction SilentlyContinue }
  Stop-FakeGitHost $gitHost
  $kept = $true
  if ($sandbox -and -not $Keep) { $kept = -not (Remove-Sandbox $sandbox) }
  $seconds = [int]((Get-Date) - $started).TotalSeconds
  $line = if ($verdict -eq 'green') { 'VERDICT: green' } else { "VERDICT: ${verdict}: $symptom" }
  # What the scenario says today (its Expect starts with green or red) against what happened.
  $expected = if ("$($def.Expect)" -match '^(green|red)') { $Matches[1] } else { $null }
  # ExpectSymptom: a scenario recorded red says with what symptom (a regex); red with another one is not what it expects.
  $expectLine = if ($verdict -eq 'error' -or -not $expected) { $null }
    elseif ($verdict -ne $expected) { "UNEXPECTED: $verdict, but the scenario expects $expected" }
    elseif ($verdict -eq 'red' -and $def.ExpectSymptom -and "$symptom" -notmatch $def.ExpectSymptom) { "UNEXPECTED: red, but not with the symptom the scenario expects ($($def.ExpectSymptom)): $symptom" }
    else { "EXPECTED: $expected, as the scenario says" }
  Log "`n$line$(if ($expectLine) { "`n$expectLine" })$(if ($where) { "`nWHERE: $where" })`nTIME: $seconds s"
  if ($logWriter) { $logWriter.Dispose() }
  if ($haveSlot) { [void]$slot.Release() }
  Write-Host ''
  if ($where) { Write-Host "WHERE: $where" }
  Write-Host "TIME: $seconds s"
  if ($sandbox -and $kept) { Write-Host "SANDBOX: $($sandbox.Dir)" }
  if ($sandbox) { Write-Host "LOG: $($sandbox.Log)" }
  Write-Host $line
  if ($expectLine) { Write-Host $expectLine }
}
if ($expectLine -like 'UNEXPECTED*') { exit 3 }
exit $(switch ($verdict) { 'green' { 0 } 'red' { 1 } default { 2 } })
