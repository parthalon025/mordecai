# The installer harness's moving parts: the sandbox, the release zip, the environment the installer runs in, the driver
# that answers its dialogs (UI Automation) and console questions, the guard on the real computer, and the checks.
# run.ps1 strings them together per scenario (scenarios.ps1). See tests/README.md, "Installer harness".

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type -Namespace MordecaiHarness -Name Win32 -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool IsWindow(System.IntPtr hWnd);
[DllImport("user32.dll")] public static extern bool PostMessage(System.IntPtr hWnd, uint msg, System.IntPtr wParam, System.IntPtr lParam);
'@

$script:RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$script:OriginalAppId = 'ae965b09-e8d9-4df7-838a-94b9628c18d7'
# The six connectors every install needs. Microsoft Copilot Studio is the seventh and optional: only an organization with
# its own Gestalt adds it (MORDECAI_GESTALT=1, or the 'gestalt' setting in the setup folder; docs/adr/0002).
$script:Connectors = @('onedriveforbusiness', 'excelonlinebusiness', 'microsoftforms', 'office365', 'sharepointonline', 'office365users')
$script:GestaltConnector = 'microsoftcopilotstudio'
# Buttons the harness never presses: they open a browser, run winget, or register a scheduled task.
# Install is not among them: Get-ClickRisk allows it only where the stand-in winget answers, and only once a run.
$script:NeverClick = @('Open Mordecai', 'Open download page', 'Check weekly')
$script:TaskName = 'Mordecai update check'
# What the installer writes to the clipboard: the app's link, on the fake host.
$script:FakeLink = '^https://apps\.fake-ms\.invalid/'
# The stand-ins for the platform's Git host and Git Credential Manager.
$script:FakeGit = Join-Path $PSScriptRoot 'fake-git.mjs'

# ---- Sandbox ----

function Get-HarnessRoot { Join-Path ([IO.Path]::GetTempPath()) 'mordecai-harness' }

# Logs and kept sandboxes of runs older than $Days days, so %TEMP%\mordecai-harness doesn't grow for ever. A run
# that is still going is never that old.
function Remove-OldHarnessFiles([int]$Days = 14) {
  $root = Get-HarnessRoot
  if (-not (Test-Path -LiteralPath $root)) { return }
  $cutoff = (Get-Date).AddDays(-$Days)
  Get-ChildItem -LiteralPath $root -Force -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -lt $cutoff } |
    ForEach-Object { Remove-Item -LiteralPath $_.FullName -Recurse -Force -ErrorAction SilentlyContinue }
}

# The version a release tag (v1.13.2) carries in src/lib/versions.ts.
function Get-TagVersion([string]$Tag) {
  $m = [regex]::Match(((& git -C $script:RepoRoot show "${Tag}:src/lib/versions.ts") -join "`n"), 'version: "(\d+\.\d+\.\d+)"')
  if (-not $m.Success) { throw "No version in src/lib/versions.ts at $Tag." }
  return $m.Groups[1].Value
}

function Get-AppVersion {
  $m = [regex]::Match((Get-Content (Join-Path $script:RepoRoot 'src\lib\versions.ts') -Raw), 'version: "(\d+\.\d+\.\d+)"')
  if (-not $m.Success) { throw 'No version in src/lib/versions.ts.' }
  return $m.Groups[1].Value
}

# A new, numbered sandbox: %TEMP%\mordecai-harness\<scenario>-<n>, with a fresh user profile inside named $HomeName.
function New-Sandbox([string]$Scenario, [string]$HomeName = 'home') {
  $root = Get-HarnessRoot
  New-Item -ItemType Directory -Force -Path $root | Out-Null
  for ($n = 1; ; $n++) {
    $dir = Join-Path $root "$Scenario-$n"
    if (Test-Path -LiteralPath "$dir.log") { continue }
    try { New-Item -ItemType Directory -Path $dir -ErrorAction Stop | Out-Null; break } catch { continue }
  }
  $home_ = Join-Path $dir $HomeName
  $sb = [pscustomobject]@{
    Dir = $dir
    Log = "$dir.log"
    Home = $home_
    Local = Join-Path $home_ 'AppData\Local'
    Roaming = Join-Path $home_ 'AppData\Roaming'
    Temp = Join-Path $home_ 'AppData\Local\Temp'
    Setup = Join-Path $home_ 'AppData\Local\MordecaiSetup'
    OneDrive = Join-Path $home_ 'OneDrive - Contoso'
    Icons = Join-Path $dir 'icons'
    Harness = Join-Path $dir 'harness'
    MsLog = Join-Path $dir 'harness\fake-ms.jsonl'
    NpmLog = Join-Path $dir 'harness\fake-npm.jsonl'
    Window = Join-Path $dir 'harness\window-checks'
    # The stand-ins for the platform's Git host and Git Credential Manager (fake-git.mjs), and Git's trace of every run.
    GitHostLog = Join-Path $dir 'harness\fake-git-host.jsonl'
    GcmLog = Join-Path $dir 'harness\fake-gcm.jsonl'
    GitTrace = Join-Path $dir 'harness\git-trace.txt'
    # Git's event trace (GIT_TRACE2_EVENT): which proxy variables each push ran with (#382, Get-PushRoutes).
    GitTrace2 = Join-Path $dir 'harness\git-trace2.jsonl'
    GitHost = ''
    # The icon folders a phase denied file creation in (Set-IconFolderDenied); Remove-Sandbox resets each before it deletes.
    Denied = [Collections.Generic.List[string]]::new()
  }
  foreach ($d in @($sb.Temp, $sb.Roaming, (Join-Path $sb.Roaming 'Microsoft\Windows\Start Menu\Programs'), (Join-Path $home_ 'Desktop'),
      (Join-Path $home_ 'Documents'), (Join-Path $home_ 'Downloads'), (Join-Path $sb.OneDrive 'Desktop'),
      (Join-Path $sb.Icons 'Desktop'), (Join-Path $sb.Icons 'Programs'), $sb.Harness)) {
    New-Item -ItemType Directory -Force -Path $d | Out-Null
  }
  return $sb
}

# The icon folders a Before hook may deny and a phase may expect empty: the two under the sandbox's shortcut folder
# (MORDECAI_SHORTCUT_DIR). A name outside this list is refused.
$IconFolderNames = @('Desktop', 'Programs')

# The names of the icon folders a phase key lists (NoIcons), checked: an unknown name is refused, so a typo never reads as "no icons expected".
# Returns the names as they came (callers wrap the result in @()).
function Assert-IconFolders([string[]]$Names) {
  foreach ($n in @($Names)) {
    if ($n -cnotin $script:IconFolderNames) { throw "Unknown icon folder '$n' ($($script:IconFolderNames -join ' or '))." }
  }
  return @($Names)
}

function Get-CurrentUserSid { [Security.Principal.WindowsIdentity]::GetCurrent().User }

# The deny rule: the current user may not create files in the folder itself (a shortcut or a .cmd copy is refused; what is there
# stays readable and deletable).
function Get-IconFolderDenyRule {
  [Security.AccessControl.FileSystemAccessRule]::new((Get-CurrentUserSid), [Security.AccessControl.FileSystemRights]::CreateFiles,
    [Security.AccessControl.InheritanceFlags]::None, [Security.AccessControl.PropagationFlags]::None, [Security.AccessControl.AccessControlType]::Deny)
}

# Takes the deny rule off a folder, if it is there.
function Reset-IconFolderDenied([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { return }
  $acl = Get-Acl -LiteralPath $Path
  [void]$acl.RemoveAccessRule((Get-IconFolderDenyRule))
  Set-Acl -LiteralPath $Path -AclObject $acl
}

# A phase hook (Before = { param($Sandbox, $AppDir) Set-IconFolderDenied $Sandbox @('Desktop') }): denies the current user the right
# to create files in the named icon folders of the sandbox, as Controlled folder access or an offline redirected Desktop refuses a
# write. A name is 'Desktop' or 'Programs'; a path is taken only when it is one of the sandbox's own two icon folders, and anything
# outside the sandbox is refused. Each folder is recorded on the sandbox, and Remove-Sandbox resets it before it deletes.
function Set-IconFolderDenied($Sandbox, [string[]]$Folder) {
  $root = [IO.Path]::GetFullPath($Sandbox.Icons).TrimEnd('\')
  $targets = foreach ($f in @($Folder)) {
    $path = if ("$f" -cin $script:IconFolderNames) { Join-Path $root $f } else { [IO.Path]::GetFullPath("$f") }
    $ours = foreach ($n in $script:IconFolderNames) { Join-Path $root $n }
    if ($path.TrimEnd('\') -notin $ours) { throw "Refusing to deny '$f': it is not one of the sandbox's icon folders ($($ours -join ', '))." }
    $path.TrimEnd('\')
  }
  foreach ($path in $targets) {
    if (-not (Test-Path -LiteralPath $path -PathType Container)) { throw "The icon folder isn't there: $path" }
    $acl = Get-Acl -LiteralPath $path
    $acl.AddAccessRule((Get-IconFolderDenyRule))
    Set-Acl -LiteralPath $path -AclObject $acl
    if ($path -notin $Sandbox.Denied) { $Sandbox.Denied.Add($path) }
  }
}

function Remove-Sandbox($Sandbox) {
  foreach ($p in @($Sandbox.Denied)) {
    try { Reset-IconFolderDenied $p } catch { }
  }
  for ($i = 0; $i -lt 5; $i++) {
    if (-not (Test-Path -LiteralPath $Sandbox.Dir)) { return $true }
    Remove-Item -LiteralPath $Sandbox.Dir -Recurse -Force -ErrorAction SilentlyContinue
    if (-not (Test-Path -LiteralPath $Sandbox.Dir)) { return $true }
    Start-Sleep -Milliseconds 500   # a just-killed process may still hold a file
  }
  return $false
}

# ---- What the person downloads ----

# The working tree (tracked and untracked files, minus .gitignore) as a zip, the way release.yml makes Mordecai.zip with
# git archive. A throwaway index keeps the repository's own index and stash untouched. $Replace: repository paths whose
# content in the zip comes from another file (the setup tool's lock that resolves the tool to the fake ms package).
# $Leave: repository paths the zip leaves out (a release cut before a file existed). $Tag: a release tag (v1.13.2) instead of
# the working tree: that release as published, from the repository's own history.
function New-ReleaseZip([string]$Destination, [string]$Prefix, [string]$Scratch, [hashtable]$Replace = @{}, [string[]]$Leave = @(), [string]$Tag = '') {
  if ($Tag) {
    if ($Leave.Count) { throw 'A release as published (-Tag) is zipped whole: -Leave only changes this working tree''s release.' }
    & git -C $script:RepoRoot archive --format=zip "--prefix=$Prefix/" -o $Destination $Tag
    if ($LASTEXITCODE -ne 0) { throw "git archive of $Tag failed (is the tag fetched?)." }
    return $Destination
  }
  $index = Join-Path $Scratch 'archive-index'
  $saved = $env:GIT_INDEX_FILE
  try {
    $env:GIT_INDEX_FILE = $index
    & git -C $script:RepoRoot read-tree HEAD
    if ($LASTEXITCODE -ne 0) { throw 'git read-tree failed.' }
    & git -C $script:RepoRoot add -A -- . ':(exclude).claude' 2>$null
    if ($LASTEXITCODE -ne 0) { throw 'git add (into a throwaway index) failed.' }
    foreach ($rel in $Replace.Keys) {
      $blob = (& git -C $script:RepoRoot hash-object -w --path $rel -- $Replace[$rel]).Trim()
      if ($LASTEXITCODE -ne 0) { throw "git hash-object of $($Replace[$rel]) failed." }
      & git -C $script:RepoRoot update-index --add --cacheinfo "100644,$blob,$rel"
      if ($LASTEXITCODE -ne 0) { throw "git update-index of $rel (into a throwaway index) failed." }
    }
    foreach ($rel in $Leave) {
      # A path the release doesn't hold would leave nothing out, and the phase would test the whole release unawares.
      if (-not (& git -C $script:RepoRoot ls-files -- $rel)) { throw "The release has no $rel to leave out." }
      & git -C $script:RepoRoot update-index --force-remove -- $rel
      if ($LASTEXITCODE -ne 0) { throw "git update-index --force-remove of $rel (from a throwaway index) failed." }
    }
    $tree = (& git -C $script:RepoRoot write-tree).Trim()
    if ($LASTEXITCODE -ne 0) { throw 'git write-tree failed.' }
  } finally {
    if ($null -eq $saved) { Remove-Item Env:GIT_INDEX_FILE -ErrorAction SilentlyContinue } else { $env:GIT_INDEX_FILE = $saved }
    Remove-Item -LiteralPath $index -Force -ErrorAction SilentlyContinue
  }
  & git -C $script:RepoRoot archive --format=zip "--prefix=$Prefix/" -o $Destination $tree
  if ($LASTEXITCODE -ne 0) { throw 'git archive failed.' }
  return $Destination
}

# The ms CLI the installers install by default (install-windows.ps1's $CliPackage fallback, read as the installer lint
# reads it): @{ Name; Version }.
function Get-PinnedCli {
  $text = Get-Content -LiteralPath (Join-Path $script:RepoRoot 'scripts\install\install-windows.ps1') -Raw
  $m = [regex]::Match($text, '\$CliPackage = if \(\$env:MORDECAI_CLI_PACKAGE\) \{ \$env:MORDECAI_CLI_PACKAGE \} else \{ ''(@?[^@'']+)@(\d+\.\d+\.\d+)'' \}')
  if (-not $m.Success) { throw 'No pinned default ms CLI (name@1.2.3) in scripts/install/install-windows.ps1.' }
  return @{ Name = $m.Groups[1].Value; Version = $m.Groups[2].Value }
}

# The fake ms CLI as a package file, so the installer's "npm install --prefix" copies it like a registry download. It is
# packed under the name and version the installers pin, so their check of the setup folder (setup-check.mjs tool) sees
# the tool they ask for and replaces any other, as with the real one. The contract snapshot (scripts/install/cli/contract.json)
# goes into the package, and FAKE_MS_CONTRACT names the copy npm installs in the setup folder (Get-FakeMsContract): the fake
# refuses every call it doesn't allow, as Microsoft's tool would.
function New-FakeMsPackage([string]$Destination, [string]$NpmCache) {
  $pin = Get-PinnedCli
  $source = Join-Path $Destination 'fake-ms'
  Remove-Item -LiteralPath $source -Recurse -Force -ErrorAction SilentlyContinue
  Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'fake-ms') -Destination $source -Recurse
  $contract = Join-Path $script:RepoRoot $script:ContractPath
  if (-not (Test-Path -LiteralPath $contract)) { throw "$($script:ContractPath) is missing: make it with node scripts/ms-contract.mjs." }
  Copy-Item -LiteralPath $contract -Destination (Join-Path $source 'contract.json')
  $manifestPath = Join-Path $source 'package.json'
  $manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json -AsHashtable
  $manifest['name'] = $pin.Name
  $manifest['version'] = $pin.Version
  $manifest['files'] = @($manifest['files']) + 'contract.json'
  [IO.File]::WriteAllText($manifestPath, ($manifest | ConvertTo-Json -Depth 5), [Text.UTF8Encoding]::new($false))
  $npmCli = Join-Path (Split-Path (Get-Command node -CommandType Application | Select-Object -First 1).Source) 'node_modules\npm\bin\npm-cli.js'
  $saved = $env:npm_config_cache
  try {
    $env:npm_config_cache = $NpmCache
    $name = (& node $npmCli pack $source --pack-destination $Destination --silent 2>$null | Select-Object -Last 1)
  } finally { $env:npm_config_cache = $saved }
  $file = Join-Path $Destination "$name".Trim()
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $file)) { throw 'npm pack of tests/installer/fake-ms failed.' }
  Remove-Item -LiteralPath $source -Recurse -Force
  return $file
}

# The repository path of the setup tool's lock, which the installers hand to setup-check.mjs and install with npm ci.
$script:ToolLockPath = 'scripts/install/cli/package-lock.json'
# The contract snapshot beside it (scripts/ms-contract.mjs), which the fake ms checks every call against.
$script:ContractPath = 'scripts/install/cli/contract.json'

# Where the fake ms's copy of the contract snapshot lands: in its package, which npm ci installs in the setup folder under
# the pinned tool's name.
function Get-FakeMsContract($Sandbox) {
  $pin = Get-PinnedCli
  return Join-Path $Sandbox.Setup ("node_modules\$($pin.Name)\contract.json" -replace '/', '\')
}

# The setup tool's lock as the release zip carries it in the sandbox: scripts/install/cli/package-lock.json with the tool
# itself resolved to the fake ms package file (its checksum, and its own ms command), every other part as locked. So npm ci
# installs the real parts the lock names (from the registry, or the company feed) and the stand-in in place of the tool.
# Returns the file's path; $Sandbox.ToolLock remembers it for Test-Install.
function New-HarnessToolLock($Sandbox, [string]$FakePackage) {
  $pin = Get-PinnedCli
  $lock = Get-Content -LiteralPath (Join-Path $script:RepoRoot $script:ToolLockPath) -Raw | ConvertFrom-Json -AsHashtable
  $entry = $lock['packages']["node_modules/$($pin.Name)"]
  if (-not $entry -or $entry['version'] -ne $pin.Version) { throw "$($script:ToolLockPath) doesn't lock $($pin.Name) $($pin.Version)." }
  $fake = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'fake-ms\package.json') -Raw | ConvertFrom-Json -AsHashtable
  $entry['resolved'] = 'file:' + ((Resolve-Path -LiteralPath $FakePackage).Path -replace '\\', '/')
  $entry['integrity'] = 'sha512-' + [Convert]::ToBase64String([Security.Cryptography.SHA512]::HashData([IO.File]::ReadAllBytes($FakePackage)))
  $entry['bin'] = $fake['bin']
  $entry['engines'] = $fake['engines']
  $dir = Join-Path $Sandbox.Harness 'tool-lock'
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $file = Join-Path $dir 'package-lock.json'
  [IO.File]::WriteAllText($file, ($lock | ConvertTo-Json -Depth 50) + "`n", [Text.UTF8Encoding]::new($false))
  $Sandbox | Add-Member -NotePropertyName ToolLock -NotePropertyValue $file -Force
  return $file
}

# The parts of the setup folder's tree (npm's record, node_modules/.package-lock.json) that differ from a lock: another
# version, a locked part that isn't there (optional ones, built for other computers, aside) or a part it doesn't name.
# The same rule as treeDrift in scripts/install/setup-check.mjs. $null when npm left no record.
function Get-ToolTreeDrift([string]$Setup, [string]$LockFile) {
  $record = Join-Path $Setup 'node_modules\.package-lock.json'
  if (-not (Test-Path -LiteralPath $record)) { return $null }
  $installed = (Get-Content -LiteralPath $record -Raw | ConvertFrom-Json -AsHashtable)['packages']
  $locked = (Get-Content -LiteralPath $LockFile -Raw | ConvertFrom-Json -AsHashtable)['packages']
  $drift = [Collections.Generic.List[string]]::new()
  foreach ($k in $locked.Keys) {
    if (-not $k -or $locked[$k]['link']) { continue }
    if (-not $installed.Contains($k)) { if (-not $locked[$k]['optional']) { $drift.Add("$k missing") } }
    elseif ($installed[$k]['version'] -ne $locked[$k]['version']) { $drift.Add("$k $($installed[$k]['version']), not $($locked[$k]['version'])") }
  }
  foreach ($k in $installed.Keys) { if ($k -and -not $locked.Contains($k)) { $drift.Add("$k not in the lock") } }
  return , $drift
}

# ---- The environment the installer sees ----

# What a double-click gets from Explorer, rebuilt from the registry, with every per-user folder moved into the sandbox.
# Nothing of this shell's own environment (Git Bash, pwsh 7's PSModulePath, MORDECAI_*) leaks in.
# The names of the computer's and the user's variables a run never gets: the ones the run sets itself, and Node.js's certificate
# settings, so a run starts as Node.js does on a computer nobody has set up for a company network, and the proxy variables and
# CURL_HOME, so no curl call of a run goes through the computer's proxy or reads its curl settings (a certificate or proxy scenario
# sets what it needs in its phase's Env or Proxy; tests/installer/selftest.ps1 proves none of them reaches a run). Matched in any case.
# NODE_USE_ENV_PROXY too (#377); MORDECAI_.* covers MORDECAI_PROXY_SETTINGS, which every phase sets to its own settings fixture (run.ps1).
$script:RunEnvSkip = '^(Path|PSModulePath|TEMP|TMP|USERNAME|OneDrive.*|npm_config_.*|MORDECAI_.*|FAKE_.*|GIT_.*|GCM_.*|XDG_.*|HOME.*|NODE_OPTIONS|NODE_USE_SYSTEM_CA|NODE_EXTRA_CA_CERTS|SSL_CERT_FILE|NODE_USE_ENV_PROXY|HTTP_PROXY|HTTPS_PROXY|ALL_PROXY|NO_PROXY|CURL_HOME)$'

# The registry's variables (one scope's, as [Environment]::GetEnvironmentVariables gives them) a run keeps, expanded.
function Select-RunVariables($Vars) {
  $kept = @{}
  foreach ($k in $Vars.Keys) { if ($k -notmatch $script:RunEnvSkip) { $kept[$k] = [Environment]::ExpandEnvironmentVariables([string]$Vars[$k]) } }
  return $kept
}

function New-ChildEnvironment($Sandbox, [hashtable]$Extra, [string[]]$PathFirst, [string]$NpmCache, [switch]$Bare, [string[]]$BareKeep = @()) {
  $e = [Collections.Generic.Dictionary[string, string]]::new([StringComparer]::OrdinalIgnoreCase)
  foreach ($scope in 'Machine', 'User') {
    $vars = Select-RunVariables ([Environment]::GetEnvironmentVariables($scope))
    foreach ($k in $vars.Keys) { $e[$k] = $vars[$k] }
  }
  # The ones Windows sets for the session rather than in the registry (the registry's USERNAME is SYSTEM).
  foreach ($k in 'SystemRoot', 'SystemDrive', 'windir', 'ComSpec', 'PATHEXT', 'OS', 'PROCESSOR_ARCHITECTURE', 'PROCESSOR_IDENTIFIER',
      'PROCESSOR_LEVEL', 'PROCESSOR_REVISION', 'NUMBER_OF_PROCESSORS', 'ProgramFiles', 'ProgramFiles(x86)', 'ProgramW6432',
      'CommonProgramFiles', 'CommonProgramFiles(x86)', 'CommonProgramW6432', 'ProgramData', 'ALLUSERSPROFILE', 'PUBLIC',
      'COMPUTERNAME', 'USERNAME', 'USERDOMAIN', 'USERDOMAIN_ROAMINGPROFILE', 'LOGONSERVER', 'SESSIONNAME') {
    $v = [Environment]::GetEnvironmentVariable($k)
    if ($v) { $e[$k] = $v }
  }
  $machinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
  $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
  # A bare computer's machine and user PATH lose every folder that holds Git, Node.js, npm or winget (Get-BarePath); what the run
  # adds in front stays: the stand-in winget and the PowerShell shims (New-Shims -Bare adds no npm shim: npm needs Node.js).
  # -BareKeep: the programs a bare computer keeps (git.exe for a phase with KeepGit, so only Node.js is missing).
  if ($Bare) { $machinePath = Get-BarePath $machinePath $BareKeep; $userPath = Get-BarePath $userPath $BareKeep }
  $e['Path'] = (@($PathFirst) + @($machinePath, $userPath) | Where-Object { $_ }) -join ';'
  $e['PSModulePath'] = [Environment]::GetEnvironmentVariable('PSModulePath', 'Machine')
  $drive = Split-Path -Qualifier $Sandbox.Home
  $e['USERPROFILE'] = $Sandbox.Home
  $e['HOME'] = $Sandbox.Home
  $e['HOMEDRIVE'] = $drive
  $e['HOMEPATH'] = $Sandbox.Home.Substring($drive.Length)
  $e['LOCALAPPDATA'] = $Sandbox.Local
  $e['APPDATA'] = $Sandbox.Roaming
  $e['TEMP'] = $Sandbox.Temp
  $e['TMP'] = $Sandbox.Temp
  $e['OneDrive'] = $Sandbox.OneDrive
  $e['OneDriveCommercial'] = $Sandbox.OneDrive
  $e['MORDECAI_SETUP_DIR'] = $Sandbox.Setup
  $e['MORDECAI_SHORTCUT_DIR'] = $Sandbox.Icons
  $e['npm_config_cache'] = $NpmCache
  # A throwaway name for the weekly check's task: the uninstaller and the installer never ask Task Scheduler about the
  # real 'Mordecai update check' (tests/lint/installer.mjs holds the installers to it).
  $e['MORDECAI_TASK_NAME'] = "Mordecai update check (harness $(Split-Path -Leaf $Sandbox.Dir))"
  $e['npm_config_update_notifier'] = 'false'
  $e['FAKE_MS_LOG'] = $Sandbox.MsLog
  $e['FAKE_MS_STATE'] = $Sandbox.Harness
  $e['FAKE_MS_REMOTES'] = Join-Path $Sandbox.Harness 'remotes'
  $e['FAKE_MS_CONTRACT'] = Get-FakeMsContract $Sandbox
  # Where the harness answers the fake ms's window checks (Invoke-Installer -WindowChecks).
  $e['FAKE_MS_WINDOW'] = $Sandbox.Window
  $e['FAKE_NPM_LOG'] = $Sandbox.NpmLog
  # Git as the installer meets it, cut off from this computer's own Git settings: no system settings (the user's are the sandbox's,
  # through HOME), Git Credential Manager's prompts off as a backstop, and every program Git starts traced, so a run that reached
  # any credential helper but the stand-in is red (Test-CredentialHelpers). The stand-in setup tool links the copy to the stand-in
  # Git host and writes the stand-in helper into the copy's own settings (fake-git.mjs).
  $e['GIT_CONFIG_NOSYSTEM'] = '1'
  $e['GCM_INTERACTIVE'] = 'never'
  $e['GIT_TRACE'] = $Sandbox.GitTrace
  # Git's event trace with the proxy variables each Git run had (#377, #382): the harness reads every push's from it (Get-PushRoutes).
  if ($Sandbox.GitTrace2) { $e['GIT_TRACE2_EVENT'] = $Sandbox.GitTrace2 }
  $e['GIT_TRACE2_ENV_VARS'] = $script:GitTrace2EnvVars
  $e['FAKE_GIT'] = $script:FakeGit
  if ($Sandbox.GitHost) { $e['FAKE_GIT_HOST'] = $Sandbox.GitHost }
  foreach ($k in $Extra.Keys) { if ($null -eq $Extra[$k]) { [void]$e.Remove($k) } else { $e[$k] = [string]$Extra[$k] } }
  return $e
}

# ---- The platform's Git host and Git Credential Manager (fake-git.mjs) ----

# Starts the stand-in Git host for one scenario run, on a port of its own that every phase keeps (a copy's remote names it), and
# sets $Sandbox.GitHost to its address. Stop it with Stop-FakeGitHost, by its process ID.
function Start-FakeGitHost($Sandbox) {
  $urlFile = Join-Path $Sandbox.Harness 'fake-git-host.url'
  $node = (Get-Command node -CommandType Application | Select-Object -First 1).Source
  $p = Start-Process -FilePath $node -ArgumentList @("`"$script:FakeGit`"", 'host', "`"$($Sandbox.Harness)`"") -WindowStyle Hidden -PassThru `
    -RedirectStandardError (Join-Path $Sandbox.Harness 'fake-git-host.err.txt') -RedirectStandardOutput (Join-Path $Sandbox.Harness 'fake-git-host.out.txt')
  # Up to a minute: a GitHub-hosted Windows machine under load has been seen to take longer than fifteen seconds to start Node.js
  # (two runs in about 470 on CI, #307); a host that has already exited is not waited for.
  for ($i = 0; $i -lt 600 -and -not (Test-Path -LiteralPath $urlFile) -and -not $p.HasExited; $i++) { Start-Sleep -Milliseconds 100 }
  if (-not (Test-Path -LiteralPath $urlFile)) {
    $state = if ($p.HasExited) { "it exited with code $($p.ExitCode)" } else { 'it was still starting after a minute' }
    Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
    $said = ''
    $errFile = Join-Path $Sandbox.Harness 'fake-git-host.err.txt'
    if (Test-Path -LiteralPath $errFile) { $said = ([IO.File]::ReadAllText($errFile)).Trim(); if ($said) { $said = " It said: $said" } }
    throw "The stand-in Git host didn't start ($state; fake-git.mjs host; see $errFile).$said"
  }
  $Sandbox.GitHost = ([IO.File]::ReadAllText($urlFile)).Trim()
  return $p
}

function Stop-FakeGitHost($Process) {
  if ($Process -and -not $Process.HasExited) { Stop-Process -Id $Process.Id -Force -ErrorAction SilentlyContinue }
}

# What the stand-in Git host does in this run of the scenario: the run's FAKE_MS_FAIL words (upload-401, upload-check, ...), and
# its inspecting proxy's mode (cert, reset, or none: scenarios.ps1 Proxy).
function Set-FakeGitHostRun($Sandbox, [int]$Run, [string]$Fail, [string]$Proxy = '') {
  [IO.File]::WriteAllText((Join-Path $Sandbox.Harness 'fake-git-host.txt'), "$Run`n$Fail`n$Proxy`n", [Text.UTF8Encoding]::new($false))
}

# ---- The stand-in host's inspecting proxy (#343): the only network a run may reach ----

# Why a run's environment could reach the real network through curl, or $null: HTTPS_PROXY and https_proxy must both be the
# stand-in host's address ($ProxyAddress, http://127.0.0.1:<port>), and NO_PROXY, no_proxy, ALL_PROXY, all_proxy and CURL_HOME
# absent (any of them could send a curl call past the stand-in, or read curl settings that do). Windows reads a variable's name in
# any case, but the check names each spelling the spec does. A pure check the self-test proves.
function Get-ProxyGuardRisk($Environment, [string]$ProxyAddress) {
  if ($ProxyAddress -notmatch '^http://127\.0\.0\.1:\d+/?$') { return "the stand-in host's address '$ProxyAddress' isn't http://127.0.0.1:<port>" }
  $has = { param($k) $Environment -and $Environment.ContainsKey($k) -and "$($Environment[$k])" -ne '' }
  foreach ($k in 'HTTPS_PROXY', 'https_proxy') {
    $v = if (& $has $k) { "$($Environment[$k])" } else { '' }
    if ($v.TrimEnd('/') -ne $ProxyAddress.TrimEnd('/')) { return "$k is '$v', not the stand-in host's $ProxyAddress" }
  }
  foreach ($k in 'NO_PROXY', 'no_proxy', 'ALL_PROXY', 'all_proxy', 'CURL_HOME') { if (& $has $k) { return "$k is set ($($Environment[$k]))" } }
  return $null
}

# Why a getter phase ($Entry: get-mordecai, update-icon or app-getter) must not run, or $null: without MORDECAI_ARCHIVE the getter
# downloads with curl, which only the stand-in host's proxy may answer (Get-ProxyGuardRisk), or (#380) only the closed port the phase
# holds ($HeldAddress, Get-HeldPortGuardRisk). Every other entry, and a getter with an archive, is never refused here. A pure check
# the self-test proves; run.ps1 calls it before a run.
function Get-GetterArchiveRisk([string]$Entry, $Environment, [string]$ProxyAddress, [string]$HeldAddress = '', [string]$CurlSettings = '') {
  if ($Entry -notin 'get-mordecai', 'update-icon', 'app-getter') { return $null }
  if ($Environment -and $Environment.ContainsKey('MORDECAI_ARCHIVE') -and "$($Environment['MORDECAI_ARCHIVE'])") { return $null }
  $risk = Get-ProxyGuardRisk $Environment $ProxyAddress
  if ($risk -and $HeldAddress) {
    $held = Get-HeldPortGuardRisk $Environment $HeldAddress $CurlSettings
    if (-not $held) { return $null }
    $risk = "$risk; nor is its first try held at the closed port: $held"
  }
  if ($risk) { return "the getter runs with no MORDECAI_ARCHIVE, so it downloads for real: $risk" }
  return $null
}

# Why a getter's first try could reach past the closed port the phase holds ($HeldAddress, http://127.0.0.1:<port>), or $null (#380).
# NO_PROXY, ALL_PROXY, CURL_HOME and XDG_CONFIG_HOME (any case) are absent, so nothing sends curl elsewhere or to other curl settings.
# Then either the run's HTTPS_PROXY is the held port (a user name and password allowed: the canary scenario's) and the sandbox's curl
# settings file is absent ($CurlSettings ''), or the run has no HTTPS_PROXY and that file says only proxy = "<held port>" (curl reads
# it from the sandbox's home; run.ps1 also proves curl reads it before the run, Test-CurlSettingsRead). A pure check the self-test proves.
function Get-HeldPortGuardRisk($Environment, [string]$HeldAddress, [string]$CurlSettings = '') {
  if ($HeldAddress -notmatch '^http://127\.0\.0\.1:(\d+)$') { return "the held port's address '$HeldAddress' isn't http://127.0.0.1:<port>" }
  $port = $Matches[1]
  $has = { param($k) $Environment -and $Environment.ContainsKey($k) -and "$($Environment[$k])" -ne '' }
  foreach ($k in 'NO_PROXY', 'no_proxy', 'ALL_PROXY', 'all_proxy', 'CURL_HOME', 'XDG_CONFIG_HOME') { if (& $has $k) { return "$k is set ($($Environment[$k]))" } }
  $own = @('HTTPS_PROXY', 'https_proxy' | Where-Object { & $has $_ } | ForEach-Object { "$($Environment[$_])" })
  if ($own.Count) {
    foreach ($v in $own) { if ($v -notmatch "^http://([^@/]*@)?127\.0\.0\.1:$port/?$") { return "HTTPS_PROXY is '$v', not the held port $HeldAddress" } }
    if ($CurlSettings) { return 'the sandbox has curl settings as well as HTTPS_PROXY' }
    return $null
  }
  if ("$CurlSettings".Trim() -ne "proxy = `"$HeldAddress`"") { return "the run has no HTTPS_PROXY and the sandbox's curl settings aren't proxy = `"$HeldAddress`"" }
  return $null
}

# Whether a run may answer the Node.js download's question yes with no MORDECAI_DOWNLOAD_DIR (#343, #384): its curl can reach only the
# stand-in host's proxy ($ProxyAddress, Get-ProxyGuardRisk), or its first try goes to the closed port the phase holds ($HeldAddress)
# through the run's own HTTPS_PROXY, under the getter's held-port guard (Get-HeldPortGuardRisk with no curl settings: the download's
# curl takes -q and never reads them, so the sandbox's .curlrc holds nothing there), and the phase's settings fixture names only
# 127.0.0.1 (Get-LoopbackProxyRisk, before every run), so its one retry reaches only the stand-in. Every other run is refused the yes.
# A pure check the self-test proves; run.ps1 and Invoke-Installer pass it to Get-DownloadRisk and Get-ClickRisk as -ProxyGuarded.
function Test-DownloadProxyGuard($Environment, [string]$ProxyAddress, [string]$HeldAddress = '') {
  if (-not (Get-ProxyGuardRisk $Environment $ProxyAddress)) { return $true }
  return [bool]($HeldAddress -and -not (Get-HeldPortGuardRisk $Environment $HeldAddress ''))
}

# Proves the curl the getter runs reads the sandbox's curl settings before a getter's first try relies on them (#380): curl, with the
# run's environment, asks for $Url (the stand-in host, on 127.0.0.1) and must end with exit code 7, its proxy the closed held port.
# Any other answer (curl reached the stand-in itself, so it never read the file) refuses the run. Only loopback is ever asked.
function Test-CurlSettingsRead($Environment, [string]$Url) {
  if ($Url -notmatch '^http://127\.0\.0\.1:\d+/?$') { return "the probe address '$Url' isn't on 127.0.0.1" }
  $psi = [Diagnostics.ProcessStartInfo]::new((Join-Path $env:SystemRoot 'System32\curl.exe'), "-s -o nul -m 10 $($Url.TrimEnd('/'))/curl-settings-probe")
  $psi.UseShellExecute = $false
  $psi.Environment.Clear()
  foreach ($k in $Environment.Keys) { $psi.Environment[$k] = "$($Environment[$k])" }
  $p = [Diagnostics.Process]::Start($psi)
  if (-not $p.WaitForExit(20000)) { try { $p.Kill() } catch {}; return "the curl settings probe didn't finish" }
  if ($p.ExitCode -ne 7) { return "curl didn't read the sandbox's curl settings (the probe ended with exit code $($p.ExitCode), not 7)" }
  return $null
}

# ---- A network that needs a proxy (#377, #378): the settings fixture and the held closed port ----

# A closed port on 127.0.0.1 the harness holds for a whole phase: a socket bound to it that never listens, so a connection to it is
# refused at once and no other program can take the port meanwhile. Dispose it (.Socket.Dispose()) when the phase ends.
function New-HeldPort {
  $socket = [Net.Sockets.Socket]::new([Net.Sockets.AddressFamily]::InterNetwork, [Net.Sockets.SocketType]::Stream, [Net.Sockets.ProtocolType]::Tcp)
  $socket.Bind([Net.IPEndPoint]::new([Net.IPAddress]::Loopback, 0))
  return [pscustomobject]@{ Socket = $socket; Port = ([Net.IPEndPoint]$socket.LocalEndPoint).Port }
}

# Why a phase's proxy settings could reach past this computer, or $null: the run must name a settings fixture (MORDECAI_PROXY_SETTINGS,
# so no installer reads this computer's own proxy), the fixture's text ($SettingsText) may name no host but 127.0.0.1, and HTTPS_PROXY
# and HTTP_PROXY (any case) may only be 127.0.0.1 addresses. A pure check the self-test proves; run.ps1 calls it before a run.
function Get-LoopbackProxyRisk($Environment, [string]$SettingsText) {
  $has = { param($k) $Environment -and $Environment.ContainsKey($k) -and "$($Environment[$k])" -ne '' }
  if (-not (& $has 'MORDECAI_PROXY_SETTINGS')) { return 'the run names no proxy settings fixture (MORDECAI_PROXY_SETTINGS), so an installer would read this computer''s own proxy' }
  foreach ($m in [regex]::Matches("$SettingsText", '(?im)(?:^\s+(?:ProxyServer|ProxyOverride|AutoConfigURL)\s+REG_SZ\s+)(.*)$')) {
    foreach ($part in ($m.Groups[1].Value -split '[;=\s]+' | Where-Object { $_ -match '[:/]' })) {
      $hostName = ($part -replace '^[a-z]+://', '') -replace '[:/].*$', ''
      if ($hostName -ne '127.0.0.1') { return "the proxy settings fixture names $hostName, not 127.0.0.1" }
    }
  }
  foreach ($k in 'HTTPS_PROXY', 'HTTP_PROXY', 'https_proxy', 'http_proxy') {
    if (-not (& $has $k)) { continue }
    $v = "$($Environment[$k])"
    # A user name and password are allowed before the host (#380's canary), never another host.
    if ($v -notmatch '^http://([^@/]*@)?127\.0\.0\.1:\d+/?$') { return "$k is '$v', not a 127.0.0.1 address" }
  }
  return $null
}

# The proxy a phase's npm and ms calls ran with, from the stand-ins' logs, against the phase's keys ($Proxy: the settings fixture's
# proxy, http://127.0.0.1:<port>). Returns the problems.
#   NpmProxied  'direct'/'proxy' for each npm install and npm ci of the run, in order ('proxy': HTTPS_PROXY and HTTP_PROXY are the
#               fixture's proxy, NO_PROXY holds localhost, 127.0.0.1 and ::1, and NODE_USE_ENV_PROXY is 1; 'direct': no HTTPS_PROXY)
#   ProxyStays  every npm and ms call from the first 'proxy' one on runs the same way (the rest of the run)
#   NoProxyHas  a host every npm install after the first holds in NO_PROXY (the computer's list to leave out)
#   MsProxied   @{ <regex> = 'direct'/'proxy' for each ms call of that kind, in order } (#381): '^auth login$' = @('direct', 'proxy') signs
#               in once directly and once more through the proxy (Node.js 24 uses it only with NODE_USE_ENV_PROXY=1, which 'proxy' holds)
function Test-CallProxied($Call, [string]$Proxy) {
  $p = $Call.proxy
  if (-not $p) { return $false }
  $no = @("$($p.noProxy)" -split ',' | ForEach-Object { $_.Trim().ToLowerInvariant() })
  return ("$($p.https)".TrimEnd('/') -eq $Proxy) -and ("$($p.http)".TrimEnd('/') -eq $Proxy) -and ($no -contains 'localhost') -and ($no -contains '127.0.0.1') -and ($no -contains '::1') -and ("$($p.useEnvProxy)" -eq '1')
}
function Test-NpmProxy([object[]]$NpmCalls, [object[]]$MsCalls, $Phase, [string]$Proxy) {
  $f = [Collections.Generic.List[string]]::new()
  $installs = @($NpmCalls | Where-Object { $_.argv -and $_.argv[0] -in 'install', 'i', 'ci' })
  $way = { param($c) if (Test-CallProxied $c $Proxy) { 'proxy' } elseif ("$($c.proxy.https)") { "other ($($c.proxy.https))" } else { 'direct' } }
  if ($null -ne $Phase.NpmProxied) {
    $got = @($installs | ForEach-Object { & $way $_ }) -join ','
    $want = @($Phase.NpmProxied) -join ','
    if ($got -ne $want) { $f.Add("npm installs ran as [$got], not [$want] ('proxy': through $Proxy with loopback left out and NODE_USE_ENV_PROXY=1)") }
  }
  if ($Phase.ProxyStays) {
    $all = @(@($NpmCalls | ForEach-Object { [pscustomobject]@{ At = [datetimeoffset]$_.at; What = "npm $($_.argv -join ' ')"; Call = $_ } }) +
      @($MsCalls | ForEach-Object { [pscustomobject]@{ At = [datetimeoffset]$_.at; What = "ms $($_.argv -join ' ')"; Call = $_ } }) | Sort-Object At)
    $first = [array]::FindIndex([object[]]$all, [Predicate[object]] { param($c) Test-CallProxied $c.Call $Proxy })
    if ($first -lt 0) { $f.Add("no npm or ms call ever ran through the proxy $Proxy") }
    else {
      $lost = @($all[$first..($all.Count - 1)] | Where-Object { -not (Test-CallProxied $_.Call $Proxy) })
      if ($lost.Count) { $f.Add("after the proxy went in, these calls ran without it: $(@($lost | ForEach-Object { $_.What }) -join ' | ')") }
    }
  }
  if ($Phase.MsProxied) {
    foreach ($re in @($Phase.MsProxied.Keys | Sort-Object)) {
      $got = @($MsCalls | Where-Object { ($_.argv -join ' ') -match $re } | ForEach-Object { if (Test-CallProxied $_ $Proxy) { 'proxy' } else { 'direct' } }) -join ','
      $want = @($Phase.MsProxied[$re]) -join ','
      if ($got -ne $want) { $f.Add("ms calls matching $re ran as [$got], not [$want] ('proxy': through $Proxy with loopback left out and NODE_USE_ENV_PROXY=1)") }
    }
  }
  if ($Phase.NoProxyHas) {
    $missing = @($installs | Select-Object -Skip 1 | Where-Object { @("$($_.proxy.noProxy)" -split ',' | ForEach-Object { $_.Trim() }) -notcontains $Phase.NoProxyHas })
    if ($missing.Count) { $f.Add("npm installs after the first ran without $($Phase.NoProxyHas) in NO_PROXY: $(@($missing | ForEach-Object { "npm $($_.argv -join ' ') (NO_PROXY=$($_.proxy.noProxy))" }) -join ' | ')") }
  }
  return $f.ToArray()
}

# NotLogged (#381): each text no harness log of the run holds, in any letter case: every file in the sandbox's harness folder (the
# stand-ins' logs, Git's trace) and the run's own log so far. A hit names the text and the file, never the line around it.
function Test-NotLogged($Sandbox, [string[]]$Texts) {
  $files = @(Get-ChildItem -LiteralPath $Sandbox.Harness -File -Recurse -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName }) + @($Sandbox.Log)
  $problems = foreach ($file in $files) {
    if (-not (Test-Path -LiteralPath $file)) { continue }
    $stream = [IO.File]::Open($file, 'Open', 'Read', 'ReadWrite')
    try { $text = [IO.StreamReader]::new($stream).ReadToEnd() } finally { $stream.Dispose() }
    foreach ($t in $Texts) { if ($text.IndexOf($t, [StringComparison]::OrdinalIgnoreCase) -ge 0) { "the harness log $file holds '$t'" } }
  }
  return @($problems)
}

# The credential helpers Git ran that aren't the stand-in (fake-git.mjs other-helpers reads Git's trace): a run that reached one would
# have opened a real sign-in window or used the computer's own credential store. A launcher the harness wrote in the sandbox
# (Set-GcmPhase) is the stand-in.
function Test-CredentialHelpers($Sandbox) {
  if (-not (Test-Path -LiteralPath $Sandbox.GitTrace)) { return @() }
  $found = @(& node $script:FakeGit other-helpers $Sandbox.GitTrace $Sandbox.Dir)
  return @($found | Where-Object { $_ } | ForEach-Object { "Git ran a credential helper other than the stand-in: $_" })
}

# The proxy variables Git's event trace records for every Git run (fake-git.mjs GIT_TRACE2_ENV_VARS; the self-test holds the two equal).
$script:GitTrace2EnvVars = 'HTTPS_PROXY,HTTP_PROXY,NO_PROXY,NODE_USE_ENV_PROXY,https_proxy,http_proxy,no_proxy'

# Git's event trace with the user name and password of each proxy variable it recorded written <credentials> (fake-git.mjs
# hideTraceCredentials): the run's own variables as the harness set them (RunProxy credential), which no harness log may hold (NotLogged).
function Hide-TraceCredentials($Sandbox) {
  if ($Sandbox.GitTrace2 -and (Test-Path -LiteralPath $Sandbox.GitTrace2)) { & node $script:FakeGit hide-credentials $Sandbox.GitTrace2 }
}

# How each git push of the run went, from Git's event trace (fake-git.mjs pushes): 'direct' (no HTTPS_PROXY), 'held' (the closed port the
# phase holds, $Held), 'stand-in' (the stand-in Git host's proxy, $StandIn), 'stand-in+loopback' (that, with loopback in NO_PROXY), or
# 'other <address>'. -Skip: the pushes of earlier phases.
function Get-PushRoutes([string]$TraceFile, [string]$Held, [string]$StandIn, [int]$Skip = 0) {
  if (-not (Test-Path -LiteralPath $TraceFile)) { return @() }
  return @(@(& node $script:FakeGit pushes $TraceFile $Held $StandIn) | Where-Object { $_ } | Select-Object -Skip $Skip)
}

# ---- The certificate retry (#339) ----

# Whether one logged npm or ms call ran with Node.js trusting the computer's certificates (the trust option in its NODE_OPTIONS).
function Test-CallTrusts($Call) { return " $($Call.nodeOptions) " -match '\s--use-system-ca\s' }

# The certificate retry as the stand-in npm's and ms's logs show it, against a phase's keys. Returns the problems.
#   NpmInstalls      'plain'/'trust' for each npm install and npm ci of the run, in order (the setup tool's and the app's).
#   TrustStays       every npm and ms call from the first trusting one on trusts too (the rest of the run).
#   NodeOptionsKept  text every trusting call's NODE_OPTIONS still holds (the Manager's own options).
#   NoTrust          no call trusts (a failure that isn't a certificate one never retries).
#   MsTrust          @{ <regex> = 'plain'/'trust' for each ms call of that kind, in order }: '^auth login$' = @('plain', 'trust') is a
#                    sign-in that failed on a certificate and was tried once more with the trust option.
function Test-TrustRetry([object[]]$NpmCalls, [object[]]$MsCalls, $Phase) {
  $f = [Collections.Generic.List[string]]::new()
  $installs = @($NpmCalls | Where-Object { $_.argv -and $_.argv[0] -in 'install', 'i', 'ci' })
  if ($null -ne $Phase.NpmInstalls) {
    $got = @($installs | ForEach-Object { if (Test-CallTrusts $_) { 'trust' } else { 'plain' } }) -join ','
    $want = @($Phase.NpmInstalls) -join ','
    if ($got -ne $want) { $f.Add("npm installs ran as [$got], not [$want] ('trust': with the computer's certificates; npm $(@($installs | ForEach-Object { $_.argv -join ' ' }) -join ' | '))") }
  }
  $all = @(@($NpmCalls | ForEach-Object { [pscustomobject]@{ At = [datetimeoffset]$_.at; What = "npm $($_.argv -join ' ')"; Call = $_ } }) +
    @($MsCalls | ForEach-Object { [pscustomobject]@{ At = [datetimeoffset]$_.at; What = "ms $($_.argv -join ' ')"; Call = $_ } }) | Sort-Object At)
  if ($Phase.TrustStays) {
    $first = [array]::FindIndex([object[]]$all, [Predicate[object]] { param($c) Test-CallTrusts $c.Call })
    if ($first -lt 0) { $f.Add('no npm or ms call ever ran with the computer''s certificates') }
    else {
      $lost = @($all[$first..($all.Count - 1)] | Where-Object { -not (Test-CallTrusts $_.Call) })
      if ($lost.Count) { $f.Add("after the retry these calls ran without the computer's certificates: $(@($lost | ForEach-Object { $_.What }) -join ' | ')") }
    }
  }
  if ($Phase.NodeOptionsKept) {
    $dropped = @($all | Where-Object { (Test-CallTrusts $_.Call) -and $_.Call.nodeOptions -notmatch [regex]::Escape($Phase.NodeOptionsKept) })
    if ($dropped.Count) { $f.Add("the retry dropped NODE_OPTIONS' '$($Phase.NodeOptionsKept)' from: $(@($dropped | ForEach-Object { "$($_.What) (NODE_OPTIONS=$($_.Call.nodeOptions))" }) -join ' | ')") }
  }
  if ($Phase.MsTrust) {
    foreach ($re in @($Phase.MsTrust.Keys | Sort-Object)) {
      $kind = @($MsCalls | Where-Object { ($_.argv -join ' ') -match $re })
      $got = @($kind | ForEach-Object { if (Test-CallTrusts $_) { 'trust' } else { 'plain' } }) -join ','
      $want = @($Phase.MsTrust[$re]) -join ','
      if ($got -ne $want) { $f.Add("ms calls matching $re ran as [$got], not [$want] ('trust': with the computer's certificates)") }
    }
  }
  if ($Phase.NoTrust) {
    $trusted = @($all | Where-Object { Test-CallTrusts $_.Call })
    if ($trusted.Count) { $f.Add("a call ran with the computer's certificates, though nothing failed on a certificate: $(@($trusted | ForEach-Object { $_.What }) -join ' | ')") }
  }
  return $f.ToArray()
}

# What a run must never change outside itself (GlobalUnchanged): the user's and the computer's NODE_OPTIONS (read only), and
# npm's and Git's own settings files in the sandbox's home. And (#377) a SHA-256 of each current-user internet settings value and of
# each User and Machine proxy variable, read only: a difference names the value, never its content.
function Get-HashOf($Value) {
  if ($null -eq $Value) { return $null }
  return [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes("$Value")))
}
function Get-GlobalSettings($Sandbox) {
  $read = { param($p) if (Test-Path -LiteralPath $p) { [IO.File]::ReadAllText($p) } else { $null } }
  $proxy = [ordered]@{}
  $internet = Get-ItemProperty -LiteralPath 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings' -ErrorAction SilentlyContinue
  foreach ($name in 'ProxyEnable', 'ProxyServer', 'ProxyOverride', 'AutoConfigURL') { $proxy[$name] = Get-HashOf $(if ($internet) { $internet.$name } else { $null }) }
  foreach ($scope in 'User', 'Machine') {
    foreach ($name in 'HTTPS_PROXY', 'HTTP_PROXY', 'ALL_PROXY', 'NO_PROXY', 'NODE_USE_ENV_PROXY') { $proxy["$scope $name"] = Get-HashOf ([Environment]::GetEnvironmentVariable($name, $scope)) }
  }
  $all = [ordered]@{
    "the user's NODE_OPTIONS" = [Environment]::GetEnvironmentVariable('NODE_OPTIONS', 'User')
    "the computer's NODE_OPTIONS" = [Environment]::GetEnvironmentVariable('NODE_OPTIONS', 'Machine')
    # The saved PATH, read only: setup's own Node.js goes first on PATH for the run only (#326).
    "the user's saved PATH" = [Environment]::GetEnvironmentVariable('Path', 'User')
    "the computer's saved PATH" = [Environment]::GetEnvironmentVariable('Path', 'Machine')
    "the home's .npmrc" = & $read (Join-Path $Sandbox.Home '.npmrc')
    "the home's .gitconfig" = & $read (Join-Path $Sandbox.Home '.gitconfig')
  }
  foreach ($k in $proxy.Keys) { $all[$k] = $proxy[$k] }
  return $all
}
function Compare-GlobalSettings($Before, $After) {
  return @($Before.Keys | Where-Object { $Before[$_] -cne $After[$_] } | ForEach-Object { "the run changed $_ (a setting outside the run)" })
}

# ---- Git Credential Manager on the sandbox's computer (the phase key Gcm) ----

# What the stand-in launcher answers to --version: the real program's form, three numbers, "+", a build id.
$script:GcmStandInVersion = '2.6.1+3fe4d8c5b2e1a0f9c8d7e6b5a4f3e2d1c0b9a8f7'

# The stand-in Git Credential Manager's launcher, git-credential-manager.exe (gcm-standin.cs), built in $Dir, and the file beside it
# that names the node and fake-git.mjs it hands get, store and erase to, and the version it answers. Returns its path.
function New-GcmLauncher([string]$Dir) {
  New-Item -ItemType Directory -Force -Path $Dir | Out-Null
  $exe = Join-Path $Dir 'git-credential-manager.exe'
  if (-not (Test-Path -LiteralPath $exe)) { Build-HarnessExe (Join-Path $PSScriptRoot 'gcm-standin.cs') $exe }
  $node = (Get-Command node -CommandType Application | Select-Object -First 1).Source
  [IO.File]::WriteAllText((Join-Path $Dir 'git-credential-manager.launcher.txt'), "$node`n$script:FakeGit`n$script:GcmStandInVersion`n", [Text.UTF8Encoding]::new($false))
  return $exe
}

# The helper value that runs a program through Git's shell: '!', then its full path (forward slashes) in single quotes, each ' as '\''.
function Get-ShellHelper([string]$File) { "!'" + $File.Replace('\', '/').Replace("'", "'\''") + "'" }

# Puts the sandbox's computer in a phase's Git Credential Manager state, and returns the folder the phase puts on PATH ahead of the
# computer's own (so the real Git for Windows' copy is never reached). The sandbox's own Git settings file (its user folder's
# .gitconfig, which only the harness writes) holds an empty credential.helper entry, then the launcher's helper value, or is removed.
#   set-up      (default) the launcher, and Git set to use it
#   not-set-up  the launcher, and no helper setting
#   wont-run    a git-credential-manager.exe and a git-credential-manager-core.exe that aren't programs, Git set to use the first
# Windows has no none: the real Git for Windows carries the real program (the gate covers "missing" there).
function Set-GcmPhase($Sandbox, [string]$Mode = 'set-up') {
  if ($Mode -notin 'set-up', 'not-set-up', 'wont-run') { throw "Unknown Gcm mode '$Mode' (set-up, not-set-up or wont-run)." }
  $settings = Join-Path $Sandbox.Home '.gitconfig'
  Remove-Item -LiteralPath $settings -Force -ErrorAction SilentlyContinue
  if ($Mode -eq 'wont-run') {
    $dir = Join-Path $Sandbox.Harness 'gcm-wont-run'
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    foreach ($name in 'git-credential-manager.exe', 'git-credential-manager-core.exe') {
      [IO.File]::WriteAllText((Join-Path $dir $name), "Not a program: a Git Credential Manager Windows won't start (tests/installer).`r`n")
    }
    $launcher = Join-Path $dir 'git-credential-manager.exe'
  } else {
    $dir = Join-Path $Sandbox.Harness 'gcm'
    $launcher = New-GcmLauncher $dir
  }
  if ($Mode -ne 'not-set-up') {
    $value = (Get-ShellHelper $launcher).Replace('\', '\\').Replace('"', '\"')
    [IO.File]::WriteAllText($settings, "[credential]`n`thelper =`n`thelper = `"$value`"`n", [Text.UTF8Encoding]::new($false))
  }
  return $dir
}

# What a stop must never show (NoPrivateText): the stand-in host's address, an id shaped like a GUID (the repository's, the app's) or the
# sandbox's user folder.
function Test-NoPrivateText([string]$Last, $Sandbox) {
  $problems = @()
  foreach ($p in @('127\.0\.0\.1', '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}', [regex]::Escape($Sandbox.Home), [regex]::Escape($Sandbox.Home.Replace('\', '/')))) {
    $m = [regex]::Match($Last, $p)
    if ($m.Success) { $problems += "the last message shows private text: $($m.Value)" }
  }
  return $problems
}

# Compiles one of the harness's C# stand-ins (tests/installer/*.cs) into a console program. Windows PowerShell's Add-Type still
# writes a console program (csc of .NET Framework); pwsh's cannot.
function Build-HarnessExe([string]$Source, [string]$Exe) {
  $env:HARNESS_CS_SOURCE = $Source
  $env:HARNESS_CS_EXE = $Exe
  try {
    & (Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe') -NoProfile -NonInteractive -Command 'Add-Type -Path $env:HARNESS_CS_SOURCE -OutputAssembly $env:HARNESS_CS_EXE -OutputType ConsoleApplication'
  } finally { Remove-Item Env:HARNESS_CS_SOURCE, Env:HARNESS_CS_EXE -ErrorAction SilentlyContinue }
  if (-not (Test-Path -LiteralPath $Exe)) { throw "Could not build $Exe from $(Split-Path -Leaf $Source)." }
}

# The folder of a sandbox's recording powershell.exe, and (below it) where that program puts the command line of every
# start (recording-powershell.cs). The file-mode stand-in has a folder of its own: the two modes build their program only
# when the file isn't there, so a shared folder would give one mode the other's program.
function Get-RecordingPowerShellDir($Sandbox) { Join-Path $Sandbox.Harness 'shim-recording-powershell' }
function Get-PowerShellStartsDir($Sandbox) { Join-Path (Get-RecordingPowerShellDir $Sandbox) 'starts' }

# PATH shims, written into the sandbox: npm that fakes the app's install and build (-FakeBuild; without it the shim fakes nothing
# but still refuses to install the setup tool from the registry, fake-npm.mjs); and for PowerShell one of: -Blocked 'recording',
# a powershell.exe that records the command line of every start, answers nothing and so makes the run red for any start but
# the route check (recording-powershell.cs, Test-PowerShellStarts); -Blocked 'file', one Windows can't run, which is what
# fresh-node proves the route check against; or -PolicyPowerShell, one that runs scripts under an execution policy as Group
# Policy would (HARNESS_PS_POLICY in the installer's environment; policy-powershell.cs). -Git <mode>: a git first on PATH that
# answers as that mode's Git and runs this computer's Git for everything else (fake-git.mjs path-git; old: Git 2.20.1).
function New-Shims($Sandbox, [switch]$FakeBuild, [ValidateSet('', 'recording', 'file')][string]$Blocked = '', [switch]$PolicyPowerShell, [switch]$Bare, [string]$Git = '') {
  if ($PolicyPowerShell) {
    $dir = Join-Path $Sandbox.Harness 'shim-policy-powershell'
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $exe = Join-Path $dir 'powershell.exe'
    if (-not (Test-Path -LiteralPath $exe)) { Build-HarnessExe (Join-Path $PSScriptRoot 'policy-powershell.cs') $exe }
    $first = @($dir)
  } else { $first = @() }
  # Every run but a bare computer's has the npm shim, fake build or real: it guards the setup tool's install (fake-npm.mjs). A bare
  # computer has no Node.js, so it has no npm either, and the shim (a node script) could not run on it.
  if (-not $Bare) {
    $dir = Join-Path $Sandbox.Harness $(if ($FakeBuild) { 'shim-npm' } else { 'shim-npm-real' })
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $fake = Join-Path $PSScriptRoot 'fake-npm.mjs'
    $mode = if ($FakeBuild) { '' } else { '--real-build ' }
    [IO.File]::WriteAllText((Join-Path $dir 'npm.cmd'), "@echo off`r`nnode `"$fake`" $mode%*`r`nexit /b %ERRORLEVEL%`r`n", [Text.ASCIIEncoding]::new())
    [IO.File]::WriteAllText((Join-Path $dir 'npm.ps1'), "& node `"$fake`" $mode@args`r`nexit `$LASTEXITCODE`r`n", [Text.ASCIIEncoding]::new())
    $first += $dir
  }
  if ($Blocked) {
    $dir = if ($Blocked -eq 'recording') { Get-RecordingPowerShellDir $Sandbox } else { Join-Path $Sandbox.Harness 'shim-blocked-powershell-file' }
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $exe = Join-Path $dir 'powershell.exe'
    if ($Blocked -eq 'recording') {
      if (-not (Test-Path -LiteralPath $exe)) { Build-HarnessExe (Join-Path $PSScriptRoot 'recording-powershell.cs') $exe }
    } else {
      # Not a program: Windows refuses to start it, as it does a PowerShell that policy blocks.
      [IO.File]::WriteAllText($exe, "PowerShell is blocked on this computer (tests/installer).`r`n")
    }
    $first += $dir
  }
  if ($Git) {
    if ($Bare) { throw 'A bare computer has no Git, so it has no stand-in Git either (Git with Bare).' }
    # This computer's Git, found before the stand-in's folder is on any PATH: the one every call the mode doesn't answer runs.
    $realGit = (Get-Command git.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
    $dir = Join-Path $Sandbox.Harness "shim-git-$Git"
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    [IO.File]::WriteAllText((Join-Path $dir 'git.cmd'), "@node `"$script:FakeGit`" path-git $Git `"$realGit`" %*`r`n@exit /b %ERRORLEVEL%`r`n", [Text.ASCIIEncoding]::new())
    $first += $dir
  }
  return $first
}

# The one PowerShell start a run on the blocked route may make: the .cmd files' check of whether PowerShell answers
# (Install-Mordecai.cmd, Get-Mordecai.cmd and Uninstall-Mordecai.cmd; tests/lint/installer.mjs holds all three to it).
# The arguments only: what follows the program's name.
$script:RouteCheckArguments = '-NoProfile -NonInteractive -Command "if ($ExecutionContext.SessionState.LanguageMode -eq ''FullLanguage'') { ''ok'' }"'

# The command line of every start the recording powershell.exe saw, in start order, from index $Skip on (an earlier phase's).
function Get-PowerShellStarts([string]$StartsDir, [int]$Skip = 0) {
  if (-not (Test-Path -LiteralPath $StartsDir)) { return @() }
  return @(Get-ChildItem -LiteralPath $StartsDir -File | Sort-Object Name | Select-Object -Skip $Skip |
    ForEach-Object { ([IO.File]::ReadAllText($_.FullName)).Trim() })
}

# The command line without the program's name: the first word, or the quoted path, comes off.
function Get-StartArguments([string]$CommandLine) {
  $line = $CommandLine.Trim()
  if ($line.StartsWith('"')) {
    $end = $line.IndexOf('"', 1)
    return $(if ($end -lt 0) { '' } else { $line.Substring($end + 1).Trim() })
  }
  $space = $line.IndexOf(' ')
  return $(if ($space -lt 0) { '' } else { $line.Substring($space + 1).Trim() })
}

# What a run that must never use PowerShell did with it: one problem per start that isn't the route check, naming the
# command line it saw. Empty when the route check was the only start (or there was none).
function Test-PowerShellStarts([string[]]$Starts) {
  return @($Starts | Where-Object { $_ } | Where-Object { (Get-StartArguments $_) -ne $script:RouteCheckArguments } |
    ForEach-Object { "PowerShell was started where it is blocked, with the command line: $_" })
}

# What one phase of a blocked-route run did with PowerShell: its starts (from index $Skip on, an earlier phase's) and the
# ones that weren't the route check.
function Get-PowerShellStartsVerdict([string]$StartsDir, [int]$Skip = 0) {
  $starts = @(Get-PowerShellStarts $StartsDir $Skip)
  return [pscustomobject]@{ Starts = $starts; Problems = @(Test-PowerShellStarts $starts) }
}

# The run's symptom with the stray starts in front: a start of PowerShell where it is blocked is the cause, whatever else the
# run did, so the run's own symptom, if it had one, follows '; the run also ended:'. No stray start leaves it as it was.
function Get-PowerShellStartsSymptom([string[]]$Problems, [string]$Symptom = '') {
  $Problems = @($Problems | Where-Object { $_ })
  if (-not $Problems.Count) { return $Symptom }
  $more = if ($Problems.Count -gt 1) { " (and $($Problems.Count - 1) more start$(if ($Problems.Count -gt 2) { 's' }), see the log)" } else { '' }
  return "$($Problems[0])$more$(if ($Symptom) { "; the run also ended: $Symptom" })"
}

# ---- A bare computer: no Git, no Node.js, a stand-in winget ----

# What a computer that has never had Git or Node.js looks like to an installer: PATH without them, a Program Files folder of
# the run's own (ProgramFiles in its environment, where install-windows.cmd looks for them after an install) and a winget that
# records the request and installs nothing. The real winget never starts, the real Program Files folder is never written
# (Get-BarePath only checks which PATH folders hold the programs; Get-RealFootprint watches Git and Node.js there), and no
# download page opens (the installer only opens one when it finds no winget).
$script:BareProbes = @('git.exe', 'node.exe', 'npm.cmd', 'winget.exe')

# $Path without the folders that hold Git, Node.js, npm or winget (WindowsApps, where winget's alias lives, included).
# -Keep: programs the bare computer keeps (KeepGit: git.exe), whose folders stay unless they hold another of the four.
function Get-BarePath([string]$Path, [string[]]$Keep = @()) {
  $probes = @($script:BareProbes | Where-Object { $_ -notin $Keep })
  $keep = foreach ($entry in ($Path -split ';' | Where-Object { $_ })) {
    $expanded = [Environment]::ExpandEnvironmentVariables($entry)
    $has = $false
    foreach ($name in $probes) { if (Test-Path -LiteralPath (Join-Path $expanded $name) -ErrorAction SilentlyContinue) { $has = $true; break } }
    if (-not $has) { $entry }
  }
  return ($keep -join ';')
}

# The first file cmd would run for $Name, looking along $Path (each folder: the name as given, then with each PATHEXT).
function Resolve-OnPath([string]$Name, [string]$Path) {
  $exts = @('') + @(($env:PATHEXT -split ';' | Where-Object { $_ }))
  foreach ($entry in ($Path -split ';' | Where-Object { $_ })) {
    foreach ($ext in $exts) {
      $candidate = Join-Path ([Environment]::ExpandEnvironmentVariables($entry)) "$Name$ext"
      if (Test-Path -LiteralPath $candidate -PathType Leaf -ErrorAction SilentlyContinue) { return $candidate }
    }
  }
  return $null
}

# Why a yes to "Install it now?" must not be sent: the first winget on $Path is not the stand-in in $StandInDir, so install-windows.cmd
# would run the real winget (or, with none on PATH, this is an answer the run could never have been asked for). $null when $Send
# is not a yes or the stand-in is the winget the run finds.
function Get-WingetRisk([string]$Send, [string]$Path, [string]$StandInDir) {
  if ($Send -notmatch '^\s*[Yy]') { return $null }
  $found = Resolve-OnPath 'winget' $Path
  if ($found -and $StandInDir -and (Split-Path -Parent $found) -eq $StandInDir) { return $null }
  $where = if ($found) { "the first winget on its PATH is $found" } else { 'no winget is on its PATH' }
  return "the console answers yes to 'Install it now?', but $where, not the stand-in winget in ${StandInDir}: the real winget would start"
}

# What install-windows.cmd's window holds when it asks "Install it now?" for each program it can install: its step line and its
# "Mordecai needs ..." line, as the driver sees them (Invoke-Installer matches every rule against what was printed since the
# last answer, not the bare question). The self-test checks these against install-windows.cmd.
$script:InstallQuestion = 'Install it now? Press Y to install or N to cancel: '
# Node.js's question adds what to do in the administrator box Windows may show (#326), and when winget can't install Node.js
# install-windows.cmd asks whether to download it into the setup folder (the version comes from the downloads list).
$script:AdminNote = "If Windows asks for an administrator's name and password and you don't have them, click No: setup then offers`r`nanother way."
$script:DownloadQuestion = 'Download it now? Press Y to download or N to cancel: '
# The Node.js floor and pinned version, read where the installers read them: NODE_FLOOR in install-windows.cmd and the win-x64 node
# line of the downloads list (docs/adr/0021: one data file every shell reads). The harness's words and the self-test take both from
# here, so a bump of either never leaves them testing a prompt the installer no longer prints.
function Get-NodePin {
  $cmd = Get-Content -Raw -LiteralPath (Join-Path $script:RepoRoot 'scripts\install\install-windows.cmd')
  $line = Get-Content -LiteralPath (Join-Path $script:RepoRoot 'scripts\install\downloads.txt') | Where-Object { $_ -match '^node \S+ win-x64 ' } | Select-Object -First 1
  $pin = @{ Floor = [int]("0" + [regex]::Match($cmd, 'set "NODE_FLOOR=(\d+)"').Groups[1].Value); Version = "$(($line -split ' ')[1])" }
  if (-not $pin.Floor -or -not $pin.Version) { throw "Get-NodePin: no NODE_FLOOR in install-windows.cmd, or no win-x64 node line in downloads.txt." }
  return $pin
}

function Get-InstallPrompts {
  $pin = Get-NodePin
  $install = @(
    @{ Step = 'Git'; Name = 'Git'; Note = '' },
    @{ Step = 'Node.js'; Name = "Node.js (version $($pin.Floor) or newer)"; Note = "$script:AdminNote`r`n" }
  ) | ForEach-Object { "`r`n==== Checking for $($_.Step)`r`n`r`nMordecai needs $($_.Name). Windows may ask for permission; click Yes.`r`n$($_.Note)$script:InstallQuestion" }
  $download = "`r`nWindows couldn't install Node.js (winget ended with code 0x8A15010C).`r`nSetup can download Node.js $($pin.Version) from nodejs.org into the setup folder and use it for Mordecai only. That`r`nneeds no administrator and changes nothing else on this computer.`r`n$script:DownloadQuestion"
  return @($install) + @($download)
}

# Whether the console answers could run the real winget: for each "Install it now?" question install-windows.cmd asks
# (Get-InstallPrompts), the rule the driver would take (the first whose Prompt fits the end of the text, as Invoke-Installer picks
# it) is tested with Get-WingetRisk. The first reason found, or $null when the answers are safe. Invoke-Installer tests again where
# the answer is typed.
function Get-UnsafeWingetAnswer([object[]]$Console, [string]$Path, [string]$StandInDir) {
  foreach ($pending in (Get-InstallPrompts | Where-Object { $_.EndsWith($script:InstallQuestion) })) {
    $rule = @($Console) | Where-Object { $pending -match ($_.Prompt + '\s*$') } | Select-Object -First 1
    if (-not $rule) { continue }
    $risk = Get-WingetRisk "$($rule.Send)" $Path $StandInDir
    if ($risk) { return $risk }
  }
  return $null
}

# ---- The Node.js download (#326): a zip of the harness's own Node.js stands in for nodejs.org ----

# The folder that stands in for nodejs.org in a sandbox (MORDECAI_DOWNLOAD_DIR): the only one a yes to "Download it now?" may use.
function Get-DownloadDir($Sandbox) { Join-Path $Sandbox.Harness 'downloads' }

# Why a yes to "Download it now?" must not be sent: the run's MORDECAI_DOWNLOAD_DIR ($DownloadDir) isn't the sandbox's folder
# ($SandboxDownloadDir), so install-windows.cmd would download from nodejs.org for real. $null when $Send is not a yes, or the
# two are the same folder. -ProxyGuarded: MORDECAI_DOWNLOAD_DIR is unset and the run's curl can reach only the stand-in host's
# inspecting proxy (Get-ProxyGuardRisk found nothing, #343): the download then goes to the stand-in, never to nodejs.org.
function Get-DownloadRisk([string]$Send, [string]$DownloadDir, [string]$SandboxDownloadDir, [switch]$ProxyGuarded) {
  if ($Send -notmatch '^\s*[Yy]') { return $null }
  if ($ProxyGuarded -and -not $DownloadDir) { return $null }
  if ($DownloadDir -and $SandboxDownloadDir -and
    [IO.Path]::GetFullPath($DownloadDir).TrimEnd('\') -ieq [IO.Path]::GetFullPath($SandboxDownloadDir).TrimEnd('\')) { return $null }
  $what = if ($DownloadDir) { "MORDECAI_DOWNLOAD_DIR is $DownloadDir" } else { 'MORDECAI_DOWNLOAD_DIR is not set' }
  return "the console answers yes to 'Download it now?', but $what, not the sandbox's folder ${SandboxDownloadDir}: setup would download from nodejs.org for real"
}

# Whether the console answers could download for real: the rule the driver would take for the download question
# (Get-InstallPrompts), tested with Get-DownloadRisk. A pure check the self-test proves; run.ps1 calls it before a run, and
# Invoke-Installer tests again where the answer is typed.
function Get-UnsafeDownloadAnswer([object[]]$Console, [string]$DownloadDir, [string]$SandboxDownloadDir, [switch]$ProxyGuarded) {
  foreach ($pending in (Get-InstallPrompts | Where-Object { $_.EndsWith($script:DownloadQuestion) })) {
    $rule = @($Console) | Where-Object { $pending -match ($_.Prompt + '\s*$') } | Select-Object -First 1
    if (-not $rule) { continue }
    $risk = Get-DownloadRisk "$($rule.Send)" $DownloadDir $SandboxDownloadDir -ProxyGuarded:$ProxyGuarded
    if ($risk) { return $risk }
  }
  return $null
}

# A node.exe that answers --version as Node.js 22 and runs nothing else (old-node-standin.cs), built into $Dir. Returns its path.
function New-OldNodeStandIn([string]$Dir) {
  New-Item -ItemType Directory -Force -Path $Dir | Out-Null
  $exe = Join-Path $Dir 'node.exe'
  if (-not (Test-Path -LiteralPath $exe)) { Build-HarnessExe (Join-Path $PSScriptRoot 'old-node-standin.cs') $exe }
  return $exe
}

# A stale copy of setup's own Node.js: the setup folder's node folder holds the Node.js 22 stand-in.
function Add-StaleSetupNode($Sandbox) {
  $exe = New-OldNodeStandIn (Join-Path $Sandbox.Harness 'shim-old-node')
  $dir = Join-Path $Sandbox.Setup 'node'
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  Copy-Item -LiteralPath $exe -Destination (Join-Path $dir 'node.exe') -Force
}

# The stand-in for nodejs.org: a zip built from the harness's own node.exe, its npm and the npm shim (fake-npm.mjs, the fake build), one top
# folder named for that node's version and win-x64, as nodejs.org names it, in the sandbox's download folder; and a downloads list
# with its real SHA-256. $Variant: ok; missing (no zip in the folder); mismatch (the list's hash wrong); no-chip (no win-x64 line);
# short-hash (63 characters); wont-run (the zip's node.exe isn't a program). Returns @{ Dir; List; Version; File }: the two levers.
function New-NodeDownload($Sandbox, [ValidateSet('ok', 'missing', 'mismatch', 'no-chip', 'short-hash', 'wont-run')][string]$Variant) {
  $node = (Get-Command node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
  $version = "$(& $node --version)".Trim().TrimStart('v')
  if ($version -notmatch '^\d+\.\d+\.\d+$') { throw "The harness's Node.js reports '$version', not three numbers." }
  $name = "node-v$version-win-x64"
  $dir = Get-DownloadDir $Sandbox
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $zip = Join-Path $dir "$name.zip"
  Remove-Item -LiteralPath $zip -Force -ErrorAction SilentlyContinue
  $hash = 'f' * 64
  if ($Variant -ne 'missing') {
    $src = Join-Path $Sandbox.Harness "node-zip-$Variant"
    Remove-Item -LiteralPath $src -Recurse -Force -ErrorAction SilentlyContinue
    $top = Join-Path $src $name
    New-Item -ItemType Directory -Force -Path $top | Out-Null
    if ($Variant -eq 'wont-run') { [IO.File]::WriteAllText((Join-Path $top 'node.exe'), "Not a program (tests/installer).`r`n") }
    else { Copy-Item -LiteralPath $node -Destination (Join-Path $top 'node.exe') }
    $fake = Join-Path $PSScriptRoot 'fake-npm.mjs'
    [IO.File]::WriteAllText((Join-Path $top 'npm.cmd'), "@echo off`r`nnode `"$fake`" %*`r`nexit /b %ERRORLEVEL%`r`n", [Text.ASCIIEncoding]::new())
    # The real npm beside node.exe, as nodejs.org's zip has it: the shim hands every call it doesn't fake to the npm next to the
    # node.exe that runs it (npmCliPath). Only the variant that gets past the unpack runs npm.
    if ($Variant -eq 'ok') {
      $npm = Join-Path (Split-Path -Parent $node) 'node_modules\npm'
      if (-not (Test-Path -LiteralPath (Join-Path $npm 'bin\npm-cli.js'))) { throw "No npm beside the harness's Node.js ($npm)." }
      New-Item -ItemType Directory -Force -Path (Join-Path $top 'node_modules') | Out-Null
      Copy-Item -LiteralPath $npm -Destination (Join-Path $top 'node_modules\npm') -Recurse
    }
    [IO.Compression.ZipFile]::CreateFromDirectory($src, $zip, [IO.Compression.CompressionLevel]::Fastest, $false)
    $hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
  }
  if ($Variant -eq 'mismatch') { $hash = $(if ($hash[0] -eq '0') { '1' } else { '0' }) + $hash.Substring(1) }
  if ($Variant -eq 'short-hash') { $hash = $hash.Substring(1) }
  $arm = "node $version win-arm64 $('a' * 64) node-v$version-win-arm64.zip"
  $x64 = "node $version win-x64 $hash $name.zip"
  $lines = @('# The installer harness''s downloads list (tests/installer, New-NodeDownload).') + $(if ($Variant -eq 'no-chip') { @($arm) } else { @($x64, $arm) })
  $list = Join-Path $Sandbox.Harness "downloads-$Variant.txt"
  [IO.File]::WriteAllText($list, ($lines -join "`r`n") + "`r`n", [Text.ASCIIEncoding]::new())
  return [pscustomobject]@{ Dir = $dir; List = $list; Version = $version; File = "$name.zip" }
}

# What the setup folder must hold, and must not, after a phase (SetupHas, SetupLacks: names relative to it). Returns the failures.
function Test-SetupFolder($Sandbox, [string[]]$Has = @(), [string[]]$Lacks = @()) {
  $f = @()
  foreach ($n in @($Has | Where-Object { $_ })) { if (-not (Test-Path -LiteralPath (Join-Path $Sandbox.Setup $n))) { $f += "the setup folder has no '$n'" } }
  foreach ($n in @($Lacks | Where-Object { $_ })) { if (Test-Path -LiteralPath (Join-Path $Sandbox.Setup $n)) { $f += "the setup folder still has '$n'" } }
  return $f
}

# ShareLater: the setup folder's 'share-later' setting after a phase, read as setup reads it: first line, trimmed, any letter case.
# 'yes' (setup asks the sharing question at the next update) or 'absent' (no file). Returns the failures.
function Test-ShareLater($Sandbox, [ValidateSet('yes', 'absent')][string]$Want) {
  $p = Join-Path $Sandbox.Setup 'share-later'
  $got = if (-not (Test-Path -LiteralPath $p)) { 'absent' } else { $first = @(([IO.File]::ReadAllText($p)) -split '\r?\n')[0]; if ($first.Trim().ToLower() -eq 'yes') { 'yes' } else { "'$($first.Trim())'" } }
  if ($got -ne $Want) { return @("the setup folder's 'share-later' reads $got, not $Want") }
  return @()
}

# NoLocalPath: what the person was shown (the black window and the dialogs) holds no part of the sandbox's local app-data path.
function Test-NoLocalPath([string]$Shown, $Sandbox) {
  foreach ($p in @($Sandbox.Local, $Sandbox.Local.Replace('\', '/'))) {
    $m = [regex]::Match($Shown, [regex]::Escape($p), 'IgnoreCase')
    if ($m.Success) { return @("the window showed the user folder's local app-data path: $($m.Value)") }
  }
  return @()
}

# winget's codes that mean the program is there (no applicable update, already installed, restart to finish, another version
# installed), as both Windows installers list them (WINGET_WENT_IN, $WingetWentIn; the self-test checks install-windows.cmd's).
$script:WingetWentIn = @('0x8A15002B', '0x8A150061', '0x8A150109', '0x8A15010D')
# Every package id the Windows installers can ask winget for.
$script:InstallerWingetIds = @('Git.Git', 'OpenJS.NodeJS.LTS')

# Why the driver must not click $Button in a setup dialog, or $null. Never: the buttons in NeverClick. Install (the PowerShell
# route's "Install it now?") runs winget: allowed only while the stand-in in $StandInDir is the first winget on the run's $Path
# and has had no call yet in this run ($WingetCalls, from its log); a second Install dialog in one run is refused, so the run
# ends red. Download (the Node.js download question) only when $RunDownloadDir, the run's own MORDECAI_DOWNLOAD_DIR, is
# $SandboxDownloadDir, the sandbox's folder, or under the stand-in proxy's guard with no download folder (-ProxyGuarded, #343):
# Get-DownloadRisk decides, as where a yes is typed.
function Get-ClickRisk([string]$Button, [string]$Path, [string]$StandInDir, [int]$WingetCalls, [string]$RunDownloadDir, [string]$SandboxDownloadDir, [switch]$ProxyGuarded) {
  if ($Button -in $script:NeverClick) { return "the plan may not click '$Button'" }
  if ($Button -eq 'Install') {
    $found = Resolve-OnPath 'winget' $Path
    if (-not ($found -and $StandInDir -and (Split-Path -Parent $found) -eq $StandInDir)) {
      $where = if ($found) { "the first winget on its PATH is $found" } else { 'no winget is on its PATH' }
      return "the plan may not click 'Install': $where, not the stand-in winget in ${StandInDir}: the real winget would start"
    }
    if ($WingetCalls -gt 0) { return "the plan may not click 'Install' a second time in one run: the stand-in winget already had $WingetCalls call(s)" }
  }
  if ($Button -eq 'Download' -and (Get-DownloadRisk 'Y' $RunDownloadDir $SandboxDownloadDir -ProxyGuarded:$ProxyGuarded)) {
    $what = if ($RunDownloadDir) { "MORDECAI_DOWNLOAD_DIR is $RunDownloadDir" } else { 'MORDECAI_DOWNLOAD_DIR is not set' }
    return "the plan may not click 'Download': $what, not the sandbox's folder ${SandboxDownloadDir}, so setup would download for real"
  }
  return $null
}

# Why a PowerShell-route bare phase must not run, or $null. install-windows.ps1 rebuilds PATH from this computer's saved PATH
# (Update-Path) after a winget code that went in, which the harness can't sandbox: so every id the installer can ask for must
# answer a code that didn't go in ($Answers: id -> @{ Code; Says } or @{ UserGit }; an id with no answer exits 0), and the
# installer under test ($InstallerText) must read winget's code before it rebuilds PATH (Get-WingetCodeProblem). -NoWinget: a
# bare computer with no winget at all (#327), so there is no winget code and no rebuild after one; it carries no answers.
function Get-PathRebuildRisk([hashtable]$Answers, [string]$InstallerText, [switch]$NoWinget) {
  if ($NoWinget) {
    if ($Answers -and $Answers.Count) { return "a computer with no winget carries winget answers ($(@($Answers.Keys) -join ', ')): it can't have both" }
    return $null
  }
  foreach ($id in $script:InstallerWingetIds) {
    $a = if ($Answers) { $Answers[$id] } else { $null }
    $why = if (-not $a) { 'has no answer, so the stand-in exits 0' }
    elseif ($a.UserGit) { 'answers user-Git (exit 0)' }
    elseif ([Convert]::ToUInt32(($a.Code -replace '^0x', ''), 16) -eq 0) { 'answers exit 0' }
    elseif (@($script:WingetWentIn | Where-Object { $_ -eq $a.Code }).Count) { "answers $($a.Code), a code that went in" }
    else { $null }
    if ($why) { return "$id $why, and install-windows.ps1 would then rebuild PATH from this computer's saved PATH" }
  }
  $problem = Get-WingetCodeProblem $InstallerText
  if ($problem) { return "install-windows.ps1 $problem, which loads this computer's saved PATH" }
  return $null
}

# Why install-windows.ps1's Install-Program could rebuild PATH without reading winget's code first, or $null: the line after
# the winget call must read $LASTEXITCODE, and no Update-Path may come before it. The installer lint holds the same shape.
function Get-WingetCodeProblem([string]$Text) {
  $lines = $Text -split '\r?\n'
  $start = [Array]::FindIndex($lines, [Predicate[string]] { param($l) $l -match '^function Install-Program\b' })
  if ($start -lt 0) { return 'has no Install-Program' }
  $end = [Array]::FindIndex($lines, ($start + 1), [Predicate[string]] { param($l) $l -match '^\}' })
  if ($end -lt 0) { $end = $lines.Count }
  $body = @($lines[$start..($end - 1)])
  $winget = [Array]::FindIndex($body, [Predicate[string]] { param($l) $l -match '^\s*&\s*winget\b' })
  $update = [Array]::FindIndex($body, [Predicate[string]] { param($l) $l -match '\bUpdate-Path\b' })
  if ($winget -lt 0) { return "runs no winget in Install-Program" }
  if ($winget + 1 -ge $body.Count -or $body[$winget + 1] -notmatch '\$LASTEXITCODE') { return "doesn't read winget's code on the line after winget, and calls Update-Path" }
  if ($update -ge 0 -and $update -le $winget + 1) { return "calls Update-Path before it reads winget's code" }
  return $null
}

# Writes the stand-in winget's answers (scenarios.ps1, Winget: id -> @{ Code = '0x<8 hex digits>'; Says = '<line>' }, or
# @{ UserGit = $true }) as the file HARNESS_WINGET_ANSWERS names (winget-standin.cs reads it). Returns its path.
function Write-WingetAnswers([string]$Dir, [hashtable]$Answers) {
  New-Item -ItemType Directory -Force -Path $Dir | Out-Null
  $file = Join-Path $Dir 'winget-answers.txt'
  $lines = foreach ($id in ($Answers.Keys | Sort-Object)) {
    $a = $Answers[$id]
    if ($a.UserGit) { "$id user-git"; continue }
    if ($a.Code -notmatch '^0x[0-9A-Fa-f]{8}$') { throw "The stand-in winget's answer for $id needs Code = '0x<8 hex digits>' (got '$($a.Code)')." }
    "$id $($a.Code) $($a.Says)"
  }
  [IO.File]::WriteAllText($file, (@($lines) -join "`r`n") + "`r`n", [Text.UTF8Encoding]::new($false))
  return $file
}

# The per-user folder Git for Windows installs into for a standard user, under a sandbox's local app-data folder: where the
# stand-in winget's user-Git answer writes its stub git.exe (HARNESS_WINGET_USER_GIT), and Add-UserGitStub puts one.
function Get-UserGitDir($Sandbox) { Join-Path $Sandbox.Local 'Programs\Git\cmd' }

# A Git already installed for one user: the stub git.exe (the stand-in winget under that name, winget-standin.cs) in the
# sandbox's per-user Git folder. For a scenario's Before on a bare computer, whose stand-in winget is built.
function Add-UserGitStub($Sandbox) {
  $standIn = Join-Path $Sandbox.Harness 'shim-winget\winget.exe'
  if (-not (Test-Path -LiteralPath $standIn)) { throw "Add-UserGitStub needs the bare computer's stand-in winget ($standIn)." }
  $dir = Get-UserGitDir $Sandbox
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  Copy-Item -LiteralPath $standIn -Destination (Join-Path $dir 'git.exe')
}

# Builds the stand-in winget (winget-standin.cs) as winget.exe in $Dir. Returns its folder, program and log.
function New-StandInWinget([string]$Dir) {
  New-Item -ItemType Directory -Force -Path $Dir | Out-Null
  $exe = Join-Path $Dir 'winget.exe'
  if (-not (Test-Path -LiteralPath $exe)) { Build-HarnessExe (Join-Path $PSScriptRoot 'winget-standin.cs') $exe }
  return [pscustomobject]@{ Dir = $Dir; Exe = $exe; Log = Join-Path $Dir 'winget-calls.jsonl' }
}

# Everything under $Dir as sorted "relative path|size" lines (folders as "path\|dir"): what a folder holds, to see it unchanged.
function Get-FolderListing([string]$Dir) {
  if (-not (Test-Path -LiteralPath $Dir)) { return @() }
  $root = (Resolve-Path -LiteralPath $Dir).Path.TrimEnd('\')
  return @(Get-ChildItem -LiteralPath $Dir -Recurse -Force | Sort-Object FullName | ForEach-Object {
    $rel = $_.FullName.Substring($root.Length + 1)
    if ($_.PSIsContainer) { "$rel\|dir" } else { "$rel|$($_.Length)" }
  })
}

# The sandbox of a bare computer: a Program Files folder, the stand-in winget and its log. .Before is the folder's listing before the run.
function New-BareComputer($Sandbox) {
  $programFiles = Join-Path $Sandbox.Dir 'ProgramFiles'
  New-Item -ItemType Directory -Force -Path $programFiles | Out-Null
  $winget = New-StandInWinget (Join-Path $Sandbox.Harness 'shim-winget')
  return [pscustomobject]@{ ProgramFiles = $programFiles; Winget = $winget; Before = (Get-FolderListing $programFiles) }
}

# The checks after a run on a bare computer. $WingetCalls are the stand-in's calls of this run, $WingetIds the package ids the run
# must have asked for, in order, each by one `install --id <id>` request. Nothing may have been installed: the Program Files
# folder is as it was. Returns the failures.
function Test-BareComputer {
  param([object[]]$WingetCalls = @(), [string[]]$WingetIds = @(), [string[]]$ProgramFilesBefore = @(), [string[]]$ProgramFilesAfter = @())
  $f = [Collections.Generic.List[string]]::new()
  $calls = @($WingetCalls)
  $ids = @($WingetIds)
  if ($calls.Count -ne $ids.Count) {
    $asked = if ($calls.Count) { ($calls | ForEach-Object { "winget $($_.argv -join ' ')" }) -join ' | ' } else { 'nothing' }
    $f.Add("winget was asked $($calls.Count) time(s), but this run must ask $($ids.Count) install request(s) ($($ids -join ', ')); it asked: $asked")
  } else {
    for ($i = 0; $i -lt $ids.Count; $i++) {
      $argv = @($calls[$i].argv)
      $at = [Array]::IndexOf($argv, '--id')
      if ($argv.Count -lt 3 -or $argv[0] -ne 'install' -or $at -lt 0 -or $at + 1 -ge $argv.Count -or $argv[$at + 1] -cne $ids[$i]) {
        $f.Add("winget request $($i + 1) is not 'install --id $($ids[$i])': winget $($argv -join ' ')")
      }
    }
  }
  if (($ProgramFilesBefore -join "`n") -ne ($ProgramFilesAfter -join "`n")) {
    $f.Add("the sandbox Program Files folder changed (before: $(@($ProgramFilesBefore).Count) entries, after: $(@($ProgramFilesAfter).Count): $((@($ProgramFilesAfter) | Where-Object { $ProgramFilesBefore -notcontains $_ }) -join ', ')): nothing may be installed")
  }
  return @($f)
}

# ---- The real computer: nothing of a run may land there ----

function Get-RealFootprint {
  $dirs = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'), (Join-Path $env:USERPROFILE 'Desktop'))
  if ($env:OneDrive) { $dirs += Join-Path $env:OneDrive 'Desktop' }
  $files = @{}
  foreach ($d in ($dirs | Where-Object { $_ } | Select-Object -Unique)) {
    Get-ChildItem -LiteralPath $d -Filter '*Mordecai*' -File -ErrorAction SilentlyContinue | ForEach-Object { $files[$_.FullName] = $_.LastWriteTimeUtc }
  }
  $setup = Join-Path $env:LOCALAPPDATA 'MordecaiSetup'
  $setupState = if (Test-Path -LiteralPath $setup) {
    (Get-ChildItem -LiteralPath $setup -Force | Sort-Object Name | ForEach-Object { "$($_.Name)|$($_.LastWriteTimeUtc.Ticks)" }) -join ';'
  } else { '' }
  # Git and Node.js in the real Program Files folder, where a real winget would put (or upgrade) them: size and stamp, '' when missing.
  $programFiles = (@('Git\cmd\git.exe', 'nodejs\node.exe') | ForEach-Object {
    $item = Get-Item -LiteralPath (Join-Path $env:ProgramFiles $_) -ErrorAction SilentlyContinue
    if ($item) { "$_|$($item.Length)|$($item.LastWriteTimeUtc.Ticks)" } else { "$_|" }
  }) -join ';'
  # Git in the real per-user Git folder, where Git for Windows installs for a standard user (and the stand-in winget's user-Git
  # answer would write, given the real local app-data folder): size and stamp, '' when missing.
  $userGitExe = Get-Item -LiteralPath (Join-Path $env:LOCALAPPDATA 'Programs\Git\cmd\git.exe') -ErrorAction SilentlyContinue
  $userGit = if ($userGitExe) { "git.exe|$($userGitExe.Length)|$($userGitExe.LastWriteTimeUtc.Ticks)" } else { '' }
  & schtasks.exe /Query /TN $script:TaskName *> $null
  return [pscustomobject]@{
    ProgramFiles = $programFiles
    UserGit = $userGit
    Files = $files
    Task = ($LASTEXITCODE -eq 0)
    Setup = $setupState
    AppDir = Test-Path -LiteralPath (Join-Path $env:USERPROFILE 'Mordecai')
  }
}

# What a run changed on the real computer, undone where the run made it (what a run removed can't be put back).
# Returns the problems, empty when none. $After is for tests; a run reads the computer.
function Compare-RealFootprint($Before, $After = $null) {
  $after = if ($After) { $After } else { Get-RealFootprint }
  $problems = @()
  foreach ($f in $Before.Files.Keys) {
    if (-not $after.Files.ContainsKey($f)) { $problems += "removed $f from the real computer" }
  }
  if ($Before.Task -and -not $after.Task) { $problems += "removed the real scheduled task '$($script:TaskName)'" }
  foreach ($f in $after.Files.Keys) {
    if (-not $Before.Files.ContainsKey($f)) {
      Remove-Item -LiteralPath $f -Force -ErrorAction SilentlyContinue
      $problems += "wrote $f on the real computer (removed)"
    } elseif ($Before.Files[$f] -ne $after.Files[$f]) {
      $problems += "changed $f on the real computer"
    }
  }
  if ($after.Task -and -not $Before.Task) {
    & schtasks.exe /Delete /TN $script:TaskName /F *> $null
    $problems += "registered the real scheduled task '$($script:TaskName)' (removed)"
  }
  if ("$($after.ProgramFiles)" -ne "$($Before.ProgramFiles)") { $problems += "changed Git or Node.js in the real Program Files folder (before: $($Before.ProgramFiles); after: $($after.ProgramFiles)): a real winget ran" }
  if ("$($after.UserGit)" -ne "$($Before.UserGit)") { $problems += "changed Git in the real per-user Git folder $env:LOCALAPPDATA\Programs\Git\cmd (before: '$($Before.UserGit)'; after: '$($after.UserGit)')" }
  if ($after.Setup -ne $Before.Setup) { $problems += "changed the real setup folder $env:LOCALAPPDATA\MordecaiSetup" }
  if ($after.AppDir -and -not $Before.AppDir) { $problems += "made $env:USERPROFILE\Mordecai on the real computer" }
  return $problems
}

# ---- The clipboard: the installer copies the app's link there ----

# What to do with the clipboard when an installer phase is over, given what it held before ($Original, text or $null)
# and what it holds now ($Current): put the original back, clear it, or leave it. Only the installer's own link is ever
# replaced. Anything else there is the person's: they copied it after the installer did, so it stays.
function Get-ClipboardAction([string]$Original, [string]$Current) {
  if (-not $Current -or $Current -notmatch $script:FakeLink) { return 'leave' }
  if ($Original -and $Original -notmatch $script:FakeLink) { return 'restore' }
  return 'clear'
}

function Get-ClipboardText { try { [string](Get-Clipboard -Raw) } catch { $null } }

# One installer phase at a time may use the clipboard, so a phase never reads another's link as the person's text. Take
# the turn before the phase, give it back after (Exit-ClipboardTurn). Only plain text can be put back: a picture or a
# list of files on the clipboard is gone once the installer has copied its link, and is cleared with it.
function Enter-ClipboardTurn {
  $mutex = $null
  foreach ($name in 'Global\mordecai-installer-harness-clipboard', 'Local\mordecai-installer-harness-clipboard') {
    try { $mutex = [Threading.Mutex]::new($false, $name); break } catch { }
  }
  $held = $false
  try { $held = $mutex.WaitOne([TimeSpan]::FromMinutes(60)) } catch [Threading.AbandonedMutexException] { $held = $true }
  if (-not $held) { throw 'No turn at the clipboard after 60 minutes.' }
  return [pscustomobject]@{ Mutex = $mutex; Original = (Get-ClipboardText) }
}

function Exit-ClipboardTurn($Turn) {
  try {
    switch (Get-ClipboardAction $Turn.Original (Get-ClipboardText)) {
      'restore' { Set-Clipboard -Value $Turn.Original }
      'clear' { Set-Clipboard -Value $null }
    }
  } catch { } finally {
    try { $Turn.Mutex.ReleaseMutex() } catch { }
  }
}

# ---- Processes ----

function Get-ProcessTreeIds([int[]]$Known) {
  $children = @{}
  foreach ($p in (Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId -ErrorAction SilentlyContinue)) {
    $parent = [int]$p.ParentProcessId
    if (-not $children.ContainsKey($parent)) { $children[$parent] = [Collections.Generic.List[int]]::new() }
    $children[$parent].Add([int]$p.ProcessId)
  }
  $seen = [Collections.Generic.HashSet[int]]::new()
  $queue = [Collections.Generic.Queue[int]]::new()
  foreach ($k in $Known) { if ($seen.Add($k)) { $queue.Enqueue($k) } }
  while ($queue.Count) {
    $id = $queue.Dequeue()
    if ($children.ContainsKey($id)) { foreach ($c in $children[$id]) { if ($seen.Add($c)) { $queue.Enqueue($c) } } }
  }
  return , ([int[]]@($seen))
}

# ChildrenEnded (#355): the processes the stand-in setup tool recorded in this phase (its login-hang mode: itself and its child, a line of
# fake-ms-hang.jsonl in the state folder each; $Skip lines were there before the phase) that still run, read before the harness stops
# anything of the run. Only a process started after the run began counts, so a reused process id is never taken for one. Returns the
# problems: none recorded at all, or each one still running.
function Test-ChildrenEnded($Sandbox, [int]$Skip, [datetime]$Since) {
  $hangs = @(Read-JsonLines (Join-Path $Sandbox.Harness 'fake-ms-hang.jsonl') | Select-Object -Skip $Skip)
  if (-not $hangs.Count) { return , @('the stand-in setup tool recorded no process in this run (ChildrenEnded needs its login-hang mode)') }
  $left = foreach ($id in @($hangs | ForEach-Object { $_.pids })) {
    $p = Get-Process -Id ([int]$id) -ErrorAction SilentlyContinue
    if ($p -and $p.StartTime -ge $Since.AddSeconds(-1)) { "process $id ($($p.ProcessName))" }
  }
  return , @($left | ForEach-Object { "a program the setup tool started for the sign-in still runs after the stop: $_" })
}

# Kills what is left of a run: only processes started after it began, so a reused process id is never hit.
function Stop-RunProcesses([int[]]$Ids, [datetime]$Since) {
  foreach ($id in $Ids) {
    $p = Get-Process -Id $id -ErrorAction SilentlyContinue
    if ($p -and $p.StartTime -ge $Since.AddSeconds(-1)) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
  }
}

# ---- Dialogs (UI Automation) ----

function Find-Windows([string[]]$Titles) {
  $conds = @($Titles | ForEach-Object { [Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::NameProperty, $_) })
  $cond = if ($conds.Count -eq 1) { $conds[0] } else { [Windows.Automation.OrCondition]::new([Windows.Automation.Condition[]]$conds) }
  try { return @([Windows.Automation.AutomationElement]::RootElement.FindAll([Windows.Automation.TreeScope]::Children, $cond)) } catch { return @() }
}

function Get-WindowTitles([int[]]$Ids) {
  try {
    return @([Windows.Automation.AutomationElement]::RootElement.FindAll([Windows.Automation.TreeScope]::Children, [Windows.Automation.Condition]::TrueCondition) |
        Where-Object { $_.Current.ProcessId -in $Ids } | ForEach-Object { "'$($_.Current.Name)'" })
  } catch { return @() }
}

function Find-Descendants($Element, $ControlType) {
  $cond = [Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::ControlTypeProperty, $ControlType)
  return @($Element.FindAll([Windows.Automation.TreeScope]::Descendants, $cond))
}

# A dialog's title, text, buttons, text box and choices; $null while it is still being built or already gone.
function Read-Dialog($Window) {
  try {
    $texts = @(Find-Descendants $Window ([Windows.Automation.ControlType]::Text) | ForEach-Object { $_.Current.Name } | Where-Object { $_ })
    $buttons = @(Find-Descendants $Window ([Windows.Automation.ControlType]::Button) | Where-Object { $_.Current.Name -and $_.Current.Name -ne 'Close' })
    if (-not $texts.Count -or -not $buttons.Count) { return $null }
    return [pscustomobject]@{
      Title = $Window.Current.Name
      Handle = [IntPtr]$Window.Current.NativeWindowHandle
      ProcessId = $Window.Current.ProcessId
      Text = ($texts -join "`n") -replace "`r`n", "`n"
      Buttons = $buttons
      Edits = @(Find-Descendants $Window ([Windows.Automation.ControlType]::Edit))
      Radios = @(Find-Descendants $Window ([Windows.Automation.ControlType]::RadioButton))
    }
  } catch { return $null }
}

# Presses a button or radio button through UI Automation ($Pattern: InvokePattern or SelectionItemPattern). UI Automation
# can refuse on a busy or unshown desktop ("Operation is not valid due to the current state of the object", "Hot key is
# already registered"); the control's own click message still works then. BM_CLICK = 0xF5.
function Invoke-Control($Element, $Pattern) {
  try {
    $p = $Element.GetCurrentPattern($Pattern::Pattern)
    if ($Pattern -eq [Windows.Automation.InvokePattern]) { $p.Invoke() } else { $p.Select() }
  } catch {
    $h = [IntPtr]$Element.Current.NativeWindowHandle
    if ($h -eq [IntPtr]::Zero -or -not [MordecaiHarness.Win32]::PostMessage($h, 0xF5, [IntPtr]::Zero, [IntPtr]::Zero)) { throw }
    Start-Sleep -Milliseconds 150
  }
}

# $Guard: what Get-ClickRisk weighs for this run (@{ Path; StandInDir; WingetCalls; DownloadDir; SandboxDownloadDir; ProxyGuarded }); without
# one, Install and Download are refused like the NeverClick buttons.
function Invoke-DialogRule($Dialog, $Rule, $Guard = @{}) {
  $click = $Rule.Click
  $risk = Get-ClickRisk $click "$($Guard.Path)" "$($Guard.StandInDir)" ([int]$Guard.WingetCalls) "$($Guard.DownloadDir)" "$($Guard.SandboxDownloadDir)" -ProxyGuarded:([bool]$Guard.ProxyGuarded)
  if ($risk) { throw "Refused: $risk." }
  if ($Rule.ContainsKey('Fill')) {
    if (-not $Dialog.Edits.Count) { throw "No text box to fill in: $($Dialog.Text)" }
    $Dialog.Edits[0].GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern).SetValue([string]$Rule.Fill)
  }
  # ChooseMatch: the first choice whose text the regex matches (#349: an app's label carries the day it was last published).
  if ($Rule.Choose -or $Rule.ChooseMatch) {
    $radio = $Dialog.Radios | Where-Object { if ($Rule.ChooseMatch) { $_.Current.Name -match $Rule.ChooseMatch } else { $_.Current.Name -eq $Rule.Choose } } | Select-Object -First 1
    if (-not $radio) { throw "No choice '$($Rule.Choose)$($Rule.ChooseMatch)' in: $($Dialog.Text)" }
    Invoke-Control $radio ([Windows.Automation.SelectionItemPattern])
  }
  $button = $Dialog.Buttons | Where-Object { $_.Current.Name -eq $click } | Select-Object -First 1
  if (-not $button) { throw "No '$click' button in: $($Dialog.Text)" }
  Invoke-Control $button ([Windows.Automation.InvokePattern])
  $until = (Get-Date).AddSeconds(10)
  while ([MordecaiHarness.Win32]::IsWindow($Dialog.Handle) -and (Get-Date) -lt $until) { Start-Sleep -Milliseconds 100 }
  return -not [MordecaiHarness.Win32]::IsWindow($Dialog.Handle)
}

# ---- One run of an installer file, answered by a plan ----

# Starts the file the way a double-click does (cmd /c, in its own folder), answers every dialog of its process tree with
# the first matching dialog rule and every console question with the first matching console rule, and returns what the
# person would have seen. Rules: Dialogs @{ Match; Click; Fill; Choose (or ChooseMatch, a regex); Done; Symptom }, Console @{ Prompt; Send; Close;
# Done; Symptom }. A rule with Symptom = $true marks the run red with what the dialog or line says; Done marks the end.
# $WindowChecks: a folder (FAKE_MS_WINDOW) where each "(fake ms: window check <id>)" line the black window shows is answered
# with a file named <id>, while the fake ms that printed it waits (Test-MsConsole). LastDialog is the text of the last dialog.
# $WingetStandIn: the stand-in winget's folder. A yes to "Install it now?" is not typed while the first winget on the run's PATH
# is anything else (the run ends with that as its symptom): the real winget would start. A dialog button is clicked only when
# Get-ClickRisk allows it on the run's PATH, the stand-in's calls in this run (its log) and $DownloadDir; a refused click
# ends the run red with the refusal as its symptom (the dialog's Cancel is clicked instead, so setup stops there). $DownloadDir is
# the sandbox's download folder: a yes to "Download it now?" is typed, and Download clicked, only while the run's own
# MORDECAI_DOWNLOAD_DIR ($Environment, after a phase's Env) is that folder (Get-DownloadRisk).
function Invoke-Installer {
  param(
    [string]$File,
    $Environment,
    [object[]]$Dialogs,
    [object[]]$Console,
    [string[]]$Titles = @('Mordecai setup'),
    [int]$IdleSeconds = 180,
    [int]$TimeoutSeconds = 900,
    [scriptblock]$Say = { param($line) },
    [string]$WindowChecks = '',
    [string]$WingetStandIn = '',
    [string]$DownloadDir = '',
    [string]$ProxyAddress = '',
    [string]$HeldAddress = '',
    [switch]$Wow64,
    [scriptblock]$BeforeCleanUp = $null
  )
  $start = Get-Date
  $wingetLog = if ($WingetStandIn) { Join-Path $WingetStandIn 'winget-calls.jsonl' } else { '' }
  $wingetBefore = if ($wingetLog) { @(Read-JsonLines $wingetLog).Count } else { 0 }
  # What Get-ClickRisk weighs for a click now: the stand-in's calls are this run's, read from its log at the click.
  # $ProxyAddress: the stand-in host's, when the run's curl may reach only it (a download with no MORDECAI_DOWNLOAD_DIR, #343); or
  # $HeldAddress, the closed port the phase holds for the download's first try (#384).
  $proxyGuarded = Test-DownloadProxyGuard $Environment $ProxyAddress $HeldAddress
  $guard = { @{ Path = $Environment['Path']; StandInDir = $WingetStandIn; DownloadDir = "$($Environment['MORDECAI_DOWNLOAD_DIR'])"; SandboxDownloadDir = $DownloadDir; ProxyGuarded = $proxyGuarded
      WingetCalls = $(if ($wingetLog) { @(Read-JsonLines $wingetLog).Count - $wingetBefore } else { 0 }) } }
  # -Wow64: a 32-bit window on 64-bit Windows (SysWOW64's cmd). Windows itself gives that window and every 32-bit program it starts
  # PROCESSOR_ARCHITECTURE=x86 and PROCESSOR_ARCHITEW6432=AMD64; setting the two for a 64-bit cmd can't show it, because Windows
  # gives a 64-bit program PROCESSOR_ARCHITECTURE=AMD64 and no PROCESSOR_ARCHITEW6432 whenever its environment holds the second.
  $shell = Join-Path $env:SystemRoot $(if ($Wow64) { 'SysWOW64\cmd.exe' } else { 'System32\cmd.exe' })
  $psi = [Diagnostics.ProcessStartInfo]::new($shell, "/c `"`"$File`" 2>&1`"")
  $psi.WorkingDirectory = Split-Path -Parent $File
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.RedirectStandardInput = $true
  $psi.RedirectStandardOutput = $true
  $psi.StandardOutputEncoding = [Text.UTF8Encoding]::new($false)
  $psi.StandardInputEncoding = [Text.UTF8Encoding]::new($false)
  $psi.Environment.Clear()
  foreach ($k in $Environment.Keys) { $psi.Environment[$k] = $Environment[$k] }
  $proc = [Diagnostics.Process]::Start($psi)
  $known = @($proc.Id)
  $treeAt = [datetime]::MinValue

  $result = [pscustomobject]@{
    Done = $false; Symptom = $null; Events = [Collections.Generic.List[string]]::new(); Transcript = ''
    Seconds = 0; ExitCode = $null; Ids = @(); LastDialog = $null; BeforeCleanUp = $null
  }
  $note = {
    param($line)
    $stamp = '{0:mm\:ss}' -f ((Get-Date) - $start)
    $result.Events.Add("[$stamp] $line")
    & $Say "[$stamp] $line"
  }
  $out = [Text.StringBuilder]::new()
  $buf = [char[]]::new(8192)
  $read = $proc.StandardOutput.ReadAsync($buf, 0, $buf.Length)
  $lastOutput = Get-Date
  $lastActivity = Get-Date
  $consumed = 0
  $stdinOpen = $true
  $handled = [Collections.Generic.HashSet[string]]::new()
  $stepsShown = 0
  $checksAnswered = 0
  $exitedAt = $null

  try {
    while ($true) {
      # Console output
      while ($read.IsCompleted) {
        $n = if ($read.IsCompletedSuccessfully) { $read.Result } else { 0 }
        if ($n -le 0) { break }
        [void]$out.Append($buf, 0, $n)
        $lastOutput = Get-Date; $lastActivity = $lastOutput
        $read = $proc.StandardOutput.ReadAsync($buf, 0, $buf.Length)
      }
      $text = $out.ToString()
      $steps = [regex]::Matches($text, '(?m)^==== (.+?)\r?$')
      for (; $stepsShown -lt $steps.Count; $stepsShown++) { & $note "step: $($steps[$stepsShown].Groups[1].Value)" }
      if ($WindowChecks) {
        $checks = [regex]::Matches($text, '\(fake ms: window check ([0-9a-f]{32})\)')
        for (; $checksAnswered -lt $checks.Count; $checksAnswered++) {
          [void](New-Item -ItemType Directory -Force -Path $WindowChecks)
          [IO.File]::WriteAllText((Join-Path $WindowChecks $checks[$checksAnswered].Groups[1].Value), '')
        }
      }
      # Done once cmd has exited and its output has ended (or a leftover process holds it open for 5 s).
      if ($proc.HasExited) {
        if (-not $exitedAt) { $exitedAt = Get-Date }
        if ($read.IsCompleted -or ((Get-Date) - $exitedAt).TotalSeconds -gt 5) { break }
      }

      # Dialogs of this run's processes
      foreach ($w in (Find-Windows $Titles)) {
        try { $wpid = $w.Current.ProcessId } catch { continue }
        if ($wpid -notin $known -and ((Get-Date) - $treeAt).TotalMilliseconds -gt 300) { $known = Get-ProcessTreeIds $known; $treeAt = Get-Date }
        if ($wpid -notin $known) { continue }
        $d = $null
        for ($i = 0; $i -lt 20 -and -not $d; $i++) { $d = Read-Dialog $w; if (-not $d) { Start-Sleep -Milliseconds 100 } }
        if (-not $d) { continue }
        $key = "$($d.Handle)|$($d.Text)"
        if (-not $handled.Add($key)) { continue }
        $lastActivity = Get-Date
        $result.LastDialog = $d.Text
        $rule = $Dialogs | Where-Object { $d.Text -match $_.Match } | Select-Object -First 1
        $flat = ($d.Text -replace '\s*\n\s*', ' | ').Trim()
        if (-not $rule) {
          & $note "dialog (no rule): $flat"
          if (-not $result.Symptom) { $result.Symptom = "unexpected dialog: $flat" }
          $cancel = $d.Buttons | Where-Object { $_.Current.Name -eq 'Cancel' } | Select-Object -First 1
          if ($cancel) { [void](Invoke-DialogRule $d @{ Click = 'Cancel' }); & $note '  -> Cancel' }
          continue
        }
        $g = & $guard
        $refused = Get-ClickRisk "$($rule.Click)" $g.Path $g.StandInDir $g.WingetCalls $g.DownloadDir $g.SandboxDownloadDir -ProxyGuarded:([bool]$g.ProxyGuarded)
        if ($refused) {
          & $note "dialog: $flat"
          & $note "  -> refused ($refused)"
          if (-not $result.Symptom) { $result.Symptom = "refused to click '$($rule.Click)': $refused" }
          $cancel = $d.Buttons | Where-Object { $_.Current.Name -eq 'Cancel' } | Select-Object -First 1
          if ($cancel) { [void](Invoke-DialogRule $d @{ Click = 'Cancel' }); & $note '  -> Cancel' }
          continue
        }
        Start-Sleep -Milliseconds 150   # let the dialog finish showing before it is answered
        $what = @()
        if ($rule.ContainsKey('Fill')) { $what += "fill '$($rule.Fill)'" }
        if ($rule.Choose -or $rule.ChooseMatch) { $what += "choose '$($rule.Choose)$($rule.ChooseMatch)'" }
        $what += "click $($rule.Click)"
        & $note "dialog: $flat"
        & $note "  -> $($what -join ', ')"
        if ($rule.Symptom -and -not $result.Symptom) {
          $paras = @(($d.Text -split "\n\s*\n") | ForEach-Object { ($_ -replace '\s+', ' ').Trim() } | Where-Object { $_ })
          $result.Symptom = if ($paras[0] -eq 'Setup stopped.' -and $paras.Count -gt 1) { "Setup stopped: $($paras[1])" } else { $flat }
        }
        if ($rule.Done) { $result.Done = $true }
        if (-not (Invoke-DialogRule $d $rule $g)) { & $note "  (the dialog was still open 10 s after the click)" }
        $lastActivity = Get-Date
      }

      # Console questions: answered once the window has been quiet for a moment
      $quiet = ((Get-Date) - $lastOutput).TotalMilliseconds
      if ($stdinOpen -and $quiet -ge 400 -and $out.Length -gt $consumed) {
        $pending = $text.Substring($consumed)
        # A rule matches the question the window is waiting on: the end of what it printed since the last answer.
        $rule = $Console | Where-Object { $pending -match ($_.Prompt + '\s*$') } | Select-Object -First 1
        if ($rule) {
          $consumed = $text.Length
          $line = (($pending -split '\r?\n') | Where-Object { $_.Trim() } | Select-Object -Last 1).Trim()
          $risk = if ($pending -match 'Install it now\?[^\r\n]*$') { Get-WingetRisk "$($rule.Send)" $Environment['Path'] $WingetStandIn }
            elseif ($pending -match 'Download it now\?[^\r\n]*$') { Get-DownloadRisk "$($rule.Send)" "$($Environment['MORDECAI_DOWNLOAD_DIR'])" $DownloadDir -ProxyGuarded:$proxyGuarded }
            else { $null }
          if ($risk) {
            if (-not $result.Symptom) { $result.Symptom = "refused to answer '$line': $risk" }
            & $note "console: $line -> refused ($risk)"
            $proc.StandardInput.Close(); $stdinOpen = $false
            $lastActivity = Get-Date
            continue
          }
          if ($rule.Symptom -and -not $result.Symptom) { $result.Symptom = $line }
          if ($rule.Done) { $result.Done = $true }
          if ($rule.Close) {
            & $note "console: $line -> (end of input)"
            $proc.StandardInput.Close(); $stdinOpen = $false
          } else {
            & $note "console: $line -> '$(($rule.Send -replace "`r", '\r') -replace "`n", '\n')'"
            try { $proc.StandardInput.Write([string]$rule.Send); $proc.StandardInput.Flush() } catch { }
          }
          $lastActivity = Get-Date
        } elseif ($quiet -ge 15000 -and $pending -match '(\?|:)\s*$' -and -not $result.Symptom) {
          $line = (($pending -split '\r?\n') | Where-Object { $_.Trim() } | Select-Object -Last 1).Trim()
          $result.Symptom = "unanswered question in the black window: $line"
          & $note "console (no rule): $line"
          $consumed = $text.Length
          $proc.StandardInput.Close(); $stdinOpen = $false
        }
      }

      $idle = ((Get-Date) - $lastActivity).TotalSeconds
      if ($idle -ge $IdleSeconds -or ((Get-Date) - $start).TotalSeconds -ge $TimeoutSeconds) {
        $last = if ($steps.Count) { $steps[$steps.Count - 1].Groups[1].Value } else { 'the start' }
        $known = Get-ProcessTreeIds $known
        $open = @(Get-WindowTitles $known)
        $shown = if ($open.Count) { "; windows open: $($open -join ', ')" } else { '' }
        if (-not $result.Symptom) { $result.Symptom = "stuck: nothing happened for $([int]$idle) s after '$last'$shown" }
        & $note "timeout$shown; killing the run"
        break
      }
      Start-Sleep -Milliseconds 200
    }
  } finally {
    # BeforeCleanUp: read what is still running before anything of the run is stopped (ChildrenEnded), with the run's start.
    if ($BeforeCleanUp) { $result.BeforeCleanUp = & $BeforeCleanUp $start }
    $known = Get-ProcessTreeIds $known
    $result.Ids = $known
    if (-not $proc.HasExited) { Stop-RunProcesses $known $start }
    Stop-RunProcesses ($known | Where-Object { $_ -ne $proc.Id }) $start
    if ($proc.HasExited) { $result.ExitCode = $proc.ExitCode }
    while ($read.IsCompletedSuccessfully -and $read.Result -gt 0) {
      [void]$out.Append($buf, 0, $read.Result)
      $read = $proc.StandardOutput.ReadAsync($buf, 0, $buf.Length)
    }
    $result.Transcript = $out.ToString()
    $result.Seconds = [int]((Get-Date) - $start).TotalSeconds
  }
  return $result
}

# ---- What a run leaves behind ----

function Read-JsonLines([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { return @() }
  return @(Get-Content -LiteralPath $Path -Encoding utf8 | Where-Object { $_.Trim() } | ForEach-Object { $_ | ConvertFrom-Json })
}

function Read-Setting($Sandbox, [string]$Name) {
  $p = Join-Path $Sandbox.Setup $Name
  if (Test-Path -LiteralPath $p) { return ([IO.File]::ReadAllText($p)).Trim() }
  return $null
}

function Get-MsVerb($call) {
  $words = @($call.argv | Where-Object { $_ -notlike '--*' })
  if ($words.Count -ge 3 -and $words[0] -eq 'app' -and $words[1] -eq 'add') { return 'app add data-source' }
  if ($words.Count -ge 4 -and $words[1] -eq 'share' -and $words[2] -eq 'link') { return 'app share link create' }
  if ($words.Count -ge 2 -and $words[0] -in 'app', 'auth') { return "$($words[0]) $($words[1])" }
  if ($call.argv -contains '--version') { return '--version' }
  return ($call.argv -join ' ')
}

# The installer's last message: on the PowerShell path its last dialog (Setup stopped, or the closing one); on the Node.js
# path, where there are no dialogs, the black window from its last "Setup stopped:" or "==== Done" line on. What a stop or the
# closing message tells the person, without the setup tool's own output the window shows above it.
function Get-LastMessage($Result, [switch]$Node) {
  if (-not $Node) { return "$($Result.LastDialog)" }
  $t = "$($Result.Transcript)"
  $at = [Math]::Max($t.LastIndexOf('Setup stopped:'), $t.LastIndexOf('==== Done'))
  if ($at -lt 0) { return '' }
  return $t.Substring($at)
}

# The route a setup run took, against the route its phase declares (ps: install-windows.ps1; node: install-windows.cmd and
# .mjs), read from what each route itself shows the person. The Node.js route asks its first question in the black window
# before anything else ("Start now? Press Y to start or N to cancel", or "Press Y to update or N to cancel"). The PowerShell
# route asks in pop-ups (window title "Mordecai setup"), even to say it stopped; where PowerShell refuses install-windows.ps1
# before its first pop-up (an execution policy that Group Policy sets), the black window shows the refusal instead, wrapped
# at the window's width mid-word, so it is read with the window's lines joined. The "==== Checking for Git" step lines say
# nothing: install-windows.ps1 prints them too. Returns the failures: a run that fell back to the black window without
# cause, ran install-windows.ps1 where it must fall back, or started neither route is red for that, rather than checked
# against the wrong route's checks or stop reading. A phase that declares none (zip-not-extracted: Install-Mordecai.cmd with
# nothing of Mordecai beside it) must stop before either route starts.
function Test-Route($Result, [ValidateSet('ps', 'node', 'none')][string]$Route) {
  $t = "$($Result.Transcript)"
  $names = @{ ps = 'the PowerShell route (pop-ups)'; node = 'the Node.js route (the black window)'; none = 'neither route (it must stop before setup starts)' }
  $took, $how = if ($t -match 'Press Y to (start|update) or N to cancel:') { 'node', $names.node }
  elseif ($Result.LastDialog) { 'ps', $names.ps }
  elseif (($t -replace '\r?\n', '') -match 'install-windows\.ps1\s*cannot\s*be\s*loaded') { 'ps', 'the PowerShell route, and PowerShell refused install-windows.ps1 before its first pop-up' }
  else { 'none', $null }
  if ($took -eq $Route) { return , @() }
  if ($took -eq 'none') {
    # What the black window ended on says why (a hand-over cmd couldn't read: "The system cannot find the path specified.").
    $ended = Get-LastLine $t
    return , @("neither route started (no setup pop-up, no refusal of install-windows.ps1, no first question in the black window), but this run must take $($names[$Route])$(if ($ended) { "; the black window's last line: $ended" })")
  }
  return , @("it took $how, but this run must take $($names[$Route])")
}

# What a run that didn't finish shows the person, as the verdict's reason: the one place that reason is chosen for a run on
# the route its phase declares (a run on the wrong route is red for that instead, Test-Route; a dialog's own
# "Setup stopped: <reason>" is built by Invoke-Installer's dialog rule). In order: a symptom a dialog or console rule already
# set; on the Node.js path, where there are no dialogs, the last "Setup stopped:" line of the black window (the anchor
# Get-LastMessage uses, and only its first line: the window prints the retry line right below it); on the PowerShell path, when
# no dialog showed at all, a batch file's own stop (Get-Mordecai.cmd stops before either route starts, #204): its lines from the last
# "Setup stopped:" to the first blank line, joined with spaces; else the window's last line, for a run that ended with no stop message.
function Get-StopSymptom($Result, [switch]$Node) {
  if ($Result.Symptom) { return "$($Result.Symptom)" }
  $t = "$($Result.Transcript)"
  $at = $t.LastIndexOf('Setup stopped:')
  if ($Node -and $at -ge 0) { return @($t.Substring($at) -split '\r?\n')[0].Trim() }
  if (-not $Node -and $at -ge 0 -and -not $Result.LastDialog) {
    $said = [Collections.Generic.List[string]]::new()
    foreach ($line in ($t.Substring($at) -split '\r?\n')) { if (-not $line.Trim()) { break }; $said.Add($line.Trim()) }
    return $said -join ' '
  }
  return "the installer ended without finishing; its last line: $(Get-LastLine $t)"
}

# Registering, adding a connector and signing in must run with standard output on the black window (or a console): the real
# tool draws its prompts there, and its spinners and sign-in check look at it. The fake records where it was (stdout); a call
# whose standard output an installer took away is a prompt the person would never see. Returns the failures.
function Test-MsConsole([object[]]$Calls) {
  $f = [Collections.Generic.List[string]]::new()
  foreach ($c in @($Calls | Where-Object { (Get-MsVerb $_) -in 'auth login', 'app init', 'app add data-source', 'app clone' })) {
    $where = "$($c.stdout)"
    if ($where -eq 'redirected') { $f.Add("'ms $($c.argv -join ' ')' ran with its standard output taken away from the black window, so its prompts would never show") }
    elseif ($where -notin 'window', 'console') { $f.Add("'ms $(Get-MsVerb $c)' left no record of where its standard output went (the fake ms ran without FAKE_MS_WINDOW)") }
  }
  return , $f
}

# FirstApp (scenarios.ps1, #349): a new computer's run updates the app the scenario's first registration made. -Earlier: the ms calls of
# the phases before this one; -Calls and -HostCalls: this phase's ms calls and the stand-in Git host's log. Every deploy of this phase that
# worked is of that app's id, the app folder's ms.config.json carries it, the last one's commit has the commit that app first published in
# its history (the bare repository the stand-in host serves), and an upload of this phase reached the host for that app. Returns the failures.
function Test-FirstApp($Sandbox, [string]$AppDir, [object[]]$Earlier, [object[]]$Calls, [object[]]$HostCalls) {
  $init = @($Earlier | Where-Object { (Get-MsVerb $_) -eq 'app init' -and $_.exit -eq 0 }) | Select-Object -First 1
  if (-not $init) { return 'FirstApp: no earlier phase registered an app' }
  $published = @($Earlier | Where-Object { (Get-MsVerb $_) -eq 'app deploy' -and $_.exit -eq 0 -and $_.appId -eq $init.appId }) | Select-Object -First 1
  if (-not $published) { return "FirstApp: the first app ($($init.appId)) was never published" }
  $deploys = @($Calls | Where-Object { (Get-MsVerb $_) -eq 'app deploy' -and $_.exit -eq 0 })
  if (-not $deploys.Count) { return 'FirstApp: this run published nothing' }
  foreach ($d in $deploys) { if ($d.appId -ne $init.appId) { "this run published the app $($d.appId), not the first app $($init.appId)" } }
  $config = Join-Path $AppDir 'ms.config.json'
  if (-not (Test-Path -LiteralPath $config) -or -not ([IO.File]::ReadAllText($config)).Contains($init.appId)) { "the app folder's ms.config.json doesn't carry the first app's id ($($init.appId))" }
  $bare = Join-Path $Sandbox.Harness "remotes\$($init.appId).git"
  & git --git-dir $bare merge-base --is-ancestor $published.head $deploys[-1].head 2>$null
  if ($LASTEXITCODE -ne 0) { "the commit published ($($deploys[-1].head)) isn't on top of the first app's history (its first publish, $($published.head))" }
  # The upload reached the host: it signed in and the host answered for the first app's repository. On the same version there is no new
  # commit, so Git ends at "Everything up-to-date" without sending one (no 'accepted' outcome); a newer one is sent and accepted.
  $upload = @($HostCalls | Where-Object { $_.service -eq 'git-receive-pack' -and $_.status -eq 200 -and "$($_.path)" -like "/$($init.appId).git/*" })
  if (-not $upload.Count) { "this run's upload never reached the stand-in Git host for the first app ($($init.appId))" }
}

# MsCallCounts (scenarios.ps1): for each regex, matched against a call's arguments joined by spaces, the exact number of ms calls
# of that kind a phase must make ('^app deploy$' = 1: an Update icon that runs a second update publishes twice). Beside MsCalls,
# which only asks that a call was made. Returns the failures.
function Test-MsCallCounts([object[]]$Calls, [hashtable]$Counts) {
  if (-not $Counts) { return }
  foreach ($re in @($Counts.Keys | Sort-Object)) {
    $n = @($Calls | Where-Object { ($_.argv -join ' ') -match $re }).Count
    if ($n -ne $Counts[$re]) { "ms was asked $n time(s) for $re in this run, not $($Counts[$re]) (it was asked: $(($Calls | ForEach-Object { $_.argv -join ' ' }) -join ' | '))" }
  }
}

# MsOrder (scenarios.ps1, #356): regexes, matched as MsCalls, whose first matching calls this run made in this order ('^auth logout$'
# before '^auth login$': the sign-out comes before the new sign-in). Each must have been made. Returns the failures.
function Test-MsOrder([object[]]$Calls, [string[]]$Order) {
  if (-not $Order) { return }
  $asked = @($Calls | ForEach-Object { $_.argv -join ' ' })
  $at = @($Order | ForEach-Object { $re = $_; $i = 0; $found = -1; foreach ($a in $asked) { if ($a -match $re) { $found = $i; break }; $i++ }; $found })
  for ($i = 0; $i -lt $Order.Count; $i++) {
    if ($at[$i] -lt 0) { "ms was never asked: $($Order[$i]) (it was asked: $($asked -join ' | '))"; return }
    if ($i -gt 0 -and $at[$i] -lt $at[$i - 1]) { "ms was asked $($Order[$i]) before $($Order[$i - 1]) (it was asked: $($asked -join ' | '))"; return }
  }
}

# The accounts the stand-in setup tool holds before a phase (#356): a Before seeds them in its state folder (fake-ms.mjs, FAKE_MS_STATE)
# as fake-ms-accounts.json. $Active is one of $Accounts, or '' for none active. Made-up names only.
function Set-FakeMsAccounts($Sandbox, [string[]]$Accounts, [string]$Active = '') {
  if ($Active -and $Accounts -notcontains $Active) { throw "The active account $Active is not one of the accounts held." }
  New-Item -ItemType Directory -Force -Path $Sandbox.Harness | Out-Null
  $held = [ordered]@{ accounts = @($Accounts); active = $(if ($Active) { $Active } else { $null }) }
  [IO.File]::WriteAllText((Join-Path $Sandbox.Harness 'fake-ms-accounts.json'), (ConvertTo-Json $held -Compress), [Text.UTF8Encoding]::new($false))
}

# The guard by a phase's last app install (#386; the Mac harness's appBuildProblems), which the stand-in setup tool's local-build refusal
# was until a Git-backed deploy stopped needing a build folder: if that install (npm install, i or ci without --prefix) exited 0,
# exactly one npm run build followed it; if it failed and a stop ended the phase (-Stopped), no git push (-Pushes, this phase's count
# from Git's event trace) and no 'ms app deploy' ran after it. A phase with no app install has nothing to hold. The skip's half (a
# failed install, the skip words, no build) arrives with the installer tickets. Returns the problems.
function Test-AppBuild([object[]]$NpmCalls, [object[]]$MsCalls, [int]$Pushes, [switch]$Stopped) {
  $calls = @($NpmCalls | Where-Object { $_ })
  $at = -1
  for ($i = 0; $i -lt $calls.Count; $i++) {
    if ($calls[$i].argv -and $calls[$i].argv[0] -in 'install', 'i', 'ci' -and $calls[$i].argv -notcontains '--prefix') { $at = $i }
  }
  if ($at -lt 0) { return }
  $last = $calls[$at]
  if ($last.exit -eq 0) {
    $builds = @($calls | Select-Object -Skip ($at + 1) | Where-Object { $_.argv -and $_.argv[0] -eq 'run' -and $_.argv[1] -eq 'build' }).Count
    if ($builds -ne 1) { "the app's install worked, but $builds npm run build followed it, not one" }
    return
  }
  if (-not $Stopped) { return }
  $since = [datetimeoffset]$last.at
  if ($Pushes) { "the app's install failed and setup stopped, but it uploaded the copy anyway ($Pushes git push)" }
  if (@($MsCalls | Where-Object { $_ -and (Get-MsVerb $_) -eq 'app deploy' -and [datetimeoffset]$_.at -ge $since }).Count) {
    "the app's install failed and setup stopped, but 'ms app deploy' ran after it"
  }
}

# LockKept (#386; the Mac harness's lockKept): the uploaded commit (the last 'ms app deploy' that found its commit pushed) carries the
# release's package-lock.json (-Release, its text), line endings aside. Read from the app folder's Git, which holds the same commit.
# Returns the problems.
function Test-LockKept([string]$AppDir, [object[]]$MsCalls, [string]$Release) {
  $uploaded = @($MsCalls | Where-Object { $_ -and (Get-MsVerb $_) -eq 'app deploy' -and $_.pushed -and $_.head }) | Select-Object -Last 1
  if (-not $uploaded) { return "LockKept: no commit was uploaded and deployed, so there is no uploaded package-lock.json to compare" }
  $shown = & git -C $AppDir show "$($uploaded.head):package-lock.json" 2>$null
  if ($LASTEXITCODE -ne 0) { return "the uploaded commit $($uploaded.head.Substring(0, 7)) holds no package-lock.json" }
  # git's lines come back one an item, without their line ends: joined with LF, as the release's text is once its CRLF are LF.
  $lf = { param($t) ($t -replace "`r`n", "`n").TrimEnd("`n") }
  if ((& $lf (@($shown) -join "`n")) -cne (& $lf $Release)) { return "the uploaded commit's package-lock.json is not the release's (commit $($uploaded.head.Substring(0, 7)))" }
}

# The checks every finished install must pass. $Calls are the ms calls of this run only, $NpmCalls its npm calls. Returns the
# failures. -Route: the route the phase declares (ps or node), which decides the icons and the weekly check setting the run
# must have left. -ToolReplaced: an update from a release whose setup folder doesn't match this one's lock (1.13.2 installed
# the tool unlocked), so it installs the tool from the lock, once, with npm ci.
function Test-Install {
  param($Sandbox, [string]$AppDir, [object[]]$Calls, [string]$Version, [ValidateSet('ps', 'node')][string]$Route,
    [switch]$Update, [switch]$AddsAllowed, [switch]$ToolReplaced, [string]$ExpectName = 'Mordecai', [object[]]$NpmCalls = @(), [string[]]$NoIcons = @(),
    # What the run did about Copilot Studio: none (not asked for: never tried, not in ms.config.json), added (asked for and
    # connected), failed (asked for, the add failed, the install still finished), kept (a connection the copy already had stays
    # while this run didn't ask for it: no add, no remove), remembered (asked for by the remembered answer, and the connection is
    # already there: nothing added, the answer stays yes).
    [ValidateSet('none', 'added', 'failed', 'kept', 'remembered')][string]$Gestalt = 'none')
  $f = [Collections.Generic.List[string]]::new()
  $verbs = @($Calls | ForEach-Object { Get-MsVerb $_ })
  $status = @($Calls | Where-Object { (Get-MsVerb $_) -eq 'auth status' })
  if ($status.Count -and $status[0].signedIn -eq $false -and 'auth login' -notin $verbs) {
    $inside = @($Calls | Where-Object { $_.implicitSignIn } | ForEach-Object { Get-MsVerb $_ })
    $how = if ($inside.Count) { ", so the browser sign-in came unannounced inside 'ms $($inside[0])'" } else { '' }
    $f.Add("signed out, but the sign-in step never ran ('ms auth status' exited $($status[0].exit) when signed out$how)")
  }
  $inits = @($Calls | Where-Object { (Get-MsVerb $_) -eq 'app init' })
  $addCalls = @($Calls | Where-Object { (Get-MsVerb $_) -eq 'app add data-source' })
  $gestaltCalls = @($addCalls | Where-Object { $_.connector -eq $script:GestaltConnector })
  $adds = @($addCalls | Where-Object { $_.exit -eq 0 -and $_.connector -ne $script:GestaltConnector } | ForEach-Object { $_.connector })
  $deploys = @($Calls | Where-Object { (Get-MsVerb $_) -eq 'app deploy' })
  if ($Update) {
    # The setup folder already holds the right tool: an update that installs it again misreads the folder.
    $toolInstalls = @($NpmCalls | Where-Object { $_.argv -contains '--prefix' -and ($_.argv -contains 'install' -or $_.argv -contains 'ci') })
    if ($ToolReplaced) {
      $locked = @($toolInstalls | Where-Object { $_.argv -contains 'ci' })
      if ($locked.Count -ne 1 -or $toolInstalls.Count -ne 1) { $f.Add("the update was to replace the earlier setup tool with one npm ci from the lock, but npm installed the tool $($toolInstalls.Count) time(s) ($($locked.Count) with ci)") }
    } elseif ($toolInstalls.Count) { $f.Add("an update installed Microsoft's setup tool again") }
    if ($inits.Count) { $f.Add("an update ran 'ms app init' $($inits.Count) time(s); it must keep the app it registered") }
    if ($adds.Count -and -not $AddsAllowed) { $f.Add("an update added data sources again: $($adds -join ', ')") }
  } else {
    # Registered once: a registration that failed and was tried once more (#381's retry through a proxy) counts once.
    $registered = @($inits | Where-Object { $_.exit -eq 0 })
    if ($registered.Count -ne 1) { $f.Add("'ms app init' registered $($registered.Count) times, not once ($($inits.Count) call(s))") }
    elseif ($inits[0].argv -notcontains $ExpectName) { $f.Add("'ms app init' got the name '$(($inits[0].argv)[([array]::IndexOf($inits[0].argv, '--display-name')) + 1])', not '$ExpectName'") }
    $missing = @($script:Connectors | Where-Object { $_ -notin $adds })
    if ($missing.Count) { $f.Add("data sources not added: $($missing -join ', ')") }
  }
  if ('app remove' -in $verbs) { $f.Add("'ms app remove' ran: an install or update never removes a connection") }
  switch ($Gestalt) {
    'none' { if ($gestaltCalls.Count) { $f.Add("Microsoft Copilot Studio was added without being asked for (MORDECAI_GESTALT, or the 'gestalt' setting)") } }
    'added' { if (-not ($gestaltCalls | Where-Object { $_.exit -eq 0 })) { $f.Add('Microsoft Copilot Studio was asked for, but never connected') } }
    'failed' { if (-not ($gestaltCalls | Where-Object { $_.exit -ne 0 })) { $f.Add('Microsoft Copilot Studio was asked for, but the add never failed (the scenario needs FAKE_MS_FAIL=data-source:microsoftcopilotstudio)') } }
    { $_ -in 'kept', 'remembered' } { if ($gestaltCalls.Count) { $f.Add('a Copilot Studio connection the copy already had was added again') } }
  }
  if (-not ($deploys | Where-Object { $_.exit -eq 0 })) { $f.Add("'ms app deploy' never succeeded") }
  elseif (-not ($deploys | Where-Object { $_.exit -eq 0 -and $_.pushed })) { $f.Add("the commit deployed was never pushed to the app's git remote") }
  if ($Calls | Where-Object { $_.wouldOpenBrowser }) { $f.Add("'ms app play' ran without --no-browser (it would open a browser)") }
  if ('app play' -notin $verbs) { $f.Add("'ms app play --no-browser' never ran, so there is no link to copy") }

  # Registering writes the CLI into package.json's devDependencies; the release already lists it there, so the app's
  # package.json stays the release's (an edit would be committed into the person's copy and differ on every update).
  $appManifest = Join-Path $AppDir 'package.json'
  $norm = { param($p) ([IO.File]::ReadAllText($p)) -replace "`r`n", "`n" }
  if ((Test-Path -LiteralPath $appManifest) -and (& $norm $appManifest) -ne (& $norm (Join-Path $script:RepoRoot 'package.json'))) {
    $f.Add("the app's package.json differs from the release's (the setup tool's devDependency edit changed it)")
  }

  $config = Join-Path $AppDir 'ms.config.json'
  if (-not (Test-Path -LiteralPath $config)) { $f.Add("no ms.config.json in $AppDir") }
  else {
    $text = Get-Content -LiteralPath $config -Raw
    if ($text.Contains($script:OriginalAppId)) { $f.Add('ms.config.json still carries the original author''s app id') }
    $notIn = @($script:Connectors | Where-Object { $text -notmatch ('"(shared_)?' + $_ + '"') })
    if ($notIn.Count) { $f.Add("ms.config.json lacks connectors: $($notIn -join ', ')") }
    $hasGestalt = $text -match ('"(shared_)?' + $script:GestaltConnector + '"')
    if ($Gestalt -in 'added', 'kept', 'remembered' -and -not $hasGestalt) { $f.Add('ms.config.json lacks Microsoft Copilot Studio') }
    if ($Gestalt -in 'none', 'failed' -and $hasGestalt) { $f.Add('ms.config.json holds Microsoft Copilot Studio, which this run did not connect') }
  }

  # The remembered answer: yes only when this run asked for Gestalt (the next update asks again), else no.
  $want = [ordered]@{ 'app-dir' = $AppDir; 'repo' = 'parthalon025/mordecai'; 'branch' = 'main'; 'installed-version' = $Version; 'gestalt' = $(if ($Gestalt -in 'added', 'failed', 'remembered') { 'yes' } else { 'no' }) }
  foreach ($k in $want.Keys) {
    $v = Read-Setting $Sandbox $k
    if ($null -eq $v) { $f.Add("setup folder has no '$k'") }
    elseif ($v -ne $want[$k]) { $f.Add("setup folder '$k' is '$v', not '$($want[$k])'") }
  }
  foreach ($n in 'Update Mordecai.cmd', 'Uninstall Mordecai.cmd') {
    if (-not (Test-Path -LiteralPath (Join-Path $Sandbox.Setup $n))) { $f.Add("setup folder has no '$n'") }
  }
  # The setup folder holds the tool the installers pin, and only it (the harness's stand-in is packed under that name).
  $pin = Get-PinnedCli
  $toolDeps = @(((Get-Content -LiteralPath (Join-Path $Sandbox.Setup 'package.json') -Raw -ErrorAction SilentlyContinue | ConvertFrom-Json -AsHashtable)?['dependencies'] ?? @{}).Keys)
  $toolManifest = Join-Path $Sandbox.Setup "node_modules\$($pin.Name -replace '/', '\')\package.json"
  $toolVersion = if (Test-Path -LiteralPath $toolManifest) { (Get-Content -LiteralPath $toolManifest -Raw | ConvertFrom-Json).version } else { $null }
  if ($toolDeps.Count -ne 1 -or $toolDeps[0] -ne $pin.Name -or $toolVersion -ne $pin.Version) {
    $f.Add("the setup folder holds $(if ($toolDeps.Count) { $toolDeps -join ', ' } else { 'no tool' })$(if ($toolVersion) { " ($($pin.Name) $toolVersion)" }), not the pinned $($pin.Name) $($pin.Version)")
  }
  # Installed from the release's lock (scripts/install/cli, with the tool resolved to the stand-in): every part at its locked
  # version, nothing else. An unlocked npm install picks the newest parts of the day, which a company feed may not have yet.
  if ($Sandbox.ToolLock) {
    $drift = Get-ToolTreeDrift $Sandbox.Setup $Sandbox.ToolLock
    if ($null -eq $drift) { $f.Add("the setup folder has no record of what npm installed (node_modules\.package-lock.json), so the tool wasn't installed from the release's lock") }
    elseif ($drift.Count) { $f.Add("the setup folder's tool isn't the release's lock: $(($drift | Select-Object -First 3) -join '; ')$(if ($drift.Count -gt 3) { " (and $($drift.Count - 3) more)" })") }
  }
  if ($Route -eq 'ps' -and -not $Update -and (Read-Setting $Sandbox 'check-updates') -ne 'no') { $f.Add("setup folder 'check-updates' is '$(Read-Setting $Sandbox 'check-updates')', not 'no'") }

  foreach ($m in (Test-InstallIcons -Sandbox $Sandbox -Route $Route -NoIcons $NoIcons)) { $f.Add($m) }
  return , $f
}

# The icon folders of the sandbox's shortcut folder after a run: Update Mordecai and Uninstall Mordecai in each, except in the
# folders NoIcons names (a refused folder), which must hold none. Returns the failures.
function Test-InstallIcons($Sandbox, [ValidateSet('ps', 'node')][string]$Route, [string[]]$NoIcons = @()) {
  $f = [Collections.Generic.List[string]]::new()
  $none = Assert-IconFolders $NoIcons
  $shell = if ($Route -eq 'ps') { New-Object -ComObject WScript.Shell }
  foreach ($folder in $script:IconFolderNames) {
    foreach ($n in 'Update Mordecai', 'Uninstall Mordecai') {
      $ext = if ($Route -eq 'ps') { 'lnk' } else { 'cmd' }
      $icon = Join-Path $Sandbox.Icons "$folder\$n.$ext"
      $there = Test-Path -LiteralPath $icon
      if ($folder -in $none) {
        if ($there) { $f.Add("a '$n' icon in $folder, which this run refused") }
        continue
      }
      if (-not $there) { $f.Add("no '$n' icon in $folder"); continue }
      if ($Route -eq 'ps') {
        $target = $shell.CreateShortcut($icon).TargetPath
        if ($target -ne (Join-Path $Sandbox.Setup "$n.cmd")) { $f.Add("the '$n' icon in $folder opens '$target'") }
      }
    }
  }
  return $f.ToArray()
}

# What the uninstaller must have removed. Returns the failures.
function Test-Uninstalled($Sandbox, [string]$AppDir) {
  $f = [Collections.Generic.List[string]]::new()
  if ($AppDir -and (Test-Path -LiteralPath $AppDir)) { $f.Add("the app folder is still there: $AppDir") }
  if (Test-Path -LiteralPath $Sandbox.Setup) {
    $left = @(Get-ChildItem -LiteralPath $Sandbox.Setup -Force | ForEach-Object { $_.Name })
    $f.Add("the setup folder is still there, holding: $($left -join ', ')")
  }
  foreach ($d in (Join-Path $Sandbox.Icons 'Desktop'), (Join-Path $Sandbox.Icons 'Programs')) {
    Get-ChildItem -LiteralPath $d -Filter '*Mordecai*' -ErrorAction SilentlyContinue | ForEach-Object { $f.Add("icon left behind: $($_.FullName)") }
  }
  return , $f
}

# The last thing the black window said: a PowerShell error's message (the lines above its "+ CategoryInfo"), or the last
# line before the closing "Press any key".
function Get-LastLine([string]$Transcript) {
  $lines = @($Transcript -split '\r?\n')
  $info = -1
  for ($i = $lines.Count - 1; $i -ge 0; $i--) { if ($lines[$i] -match '^\s*\+ CategoryInfo\s*:') { $info = $i; break } }
  if ($info -gt 0) {
    $j = $info - 1
    while ($j -ge 0 -and ($lines[$j].Trim() -match '^\+' -or $lines[$j] -match '^At (line:\d|.+:\d+ char:\d)')) { $j-- }
    $end = $j
    while ($j -ge 0 -and $lines[$j].Trim() -and ($end - $j) -lt 8) { $j-- }
    if ($end -gt $j) {
      # PowerShell wraps its error at the window's width, mid-word when a word doesn't fit: a line as long as the
      # longest one, with no space at its end, goes on in the next line without a space.
      $block = @($lines[($j + 1)..$end])
      $width = ($block | Measure-Object -Property Length -Maximum).Maximum
      $text = ''
      foreach ($l in $block) {
        $text = if (-not $text) { $l.Trim() } elseif ($prev.Length -eq $width -and $prev -notmatch '\s$') { $text + $l.Trim() } else { $text.TrimEnd() + ' ' + $l.Trim() }
        $prev = $l
      }
      return "PowerShell said: $text"
    }
  }
  return ($lines | ForEach-Object { $_.Trim() } | Where-Object { $_ -and $_ -notmatch '^Press any key to continue' } | Select-Object -Last 1)
}

# Marks every file under a folder as downloaded from the internet (Zone.Identifier, ZoneId=3), as Explorer's "Extract
# All" does for a zip that came from a browser.
function Set-InternetZone([string]$Folder) {
  Get-ChildItem -LiteralPath $Folder -Recurse -File -Force | ForEach-Object {
    Set-Content -LiteralPath $_.FullName -Stream 'Zone.Identifier' -Value "[ZoneTransfer]`r`nZoneId=3`r`n" -NoNewline
  }
}

# ---- Where the app folder goes (a phase's Folder), and running from its network form (Network) ----

# A phase's Folder: the app folder, relative to the sandbox's folder (not to the user folder), so a scenario can put it under any
# parent name (an organization's OneDrive folder, with an & or a ^ in it) while the user folder, the setup folder and the
# temporary folder stay clean. A rooted path or one that climbs out of the sandbox is refused.
function Resolve-AppFolder($Sandbox, [string]$Folder) {
  if ([IO.Path]::IsPathRooted($Folder) -or (($Folder -split '[\\/]') -contains '..')) { throw "Folder '$Folder' must be a path inside the sandbox, relative to it." }
  return [IO.Path]::GetFullPath([IO.Path]::Combine($Sandbox.Dir, $Folder))
}

# The release zip's one top folder (Mordecai-<version>) moved to $Folder, only when $Folder is missing. True when it unzipped.
# Every call is by literal path: a [ or ] in the folder's name is a name here, not a pattern.
function Expand-ReleaseTo([string]$Zip, [string]$Prefix, [string]$Folder, [string]$Scratch) {
  if (Test-Path -LiteralPath $Folder) { return $false }
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $unzipped = [IO.Path]::Combine($Scratch, "unzip-$([guid]::NewGuid().ToString('N').Substring(0, 8))")
  [void][IO.Directory]::CreateDirectory($unzipped)
  try {
    [IO.Compression.ZipFile]::ExtractToDirectory($Zip, $unzipped)
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($Folder))
    [IO.Directory]::Move([IO.Path]::Combine($unzipped, $Prefix), $Folder)
  } finally { Remove-Item -LiteralPath $unzipped -Recurse -Force -ErrorAction SilentlyContinue }
  return $true
}

# The package entry (Install-Mordecai.cmd in the release unzipped): the app folder, and the file the run starts. With Folder the
# release is unzipped there (when missing); without it, to Documents\Mordecai-<version> in the user folder.
function Get-PackageEntry($Sandbox, $Phase, [string]$Zip, [string]$Version) {
  if ($Phase.Folder) {
    $appDir = Resolve-AppFolder $Sandbox $Phase.Folder
    $unzipped = Expand-ReleaseTo $Zip "Mordecai-$Version" $appDir $Sandbox.Harness
  } else {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $appDir = Join-Path $Sandbox.Home "Documents\Mordecai-$Version"
    $unzipped = -not (Test-Path -LiteralPath $appDir)
    if ($unzipped) { [IO.Compression.ZipFile]::ExtractToDirectory($Zip, (Join-Path $Sandbox.Home 'Documents')) }
  }
  if ($unzipped -and $Phase.Motw) { Set-InternetZone $appDir }
  return [pscustomobject]@{ AppDir = $appDir; File = (Join-Path $appDir 'Install-Mordecai.cmd') }
}

# The get-mordecai entry (Get-Mordecai.cmd from Downloads): the app folder MORDECAI_DIR names, and the file the run starts. With
# Folder, MORDECAI_DIR is that folder, made empty if it is missing (the getter uses MORDECAI_DIR only where that folder exists, as
# it does for a Manager who made the folder first); without it, Mordecai in the user folder, as the getter chooses it. A phase with
# Release uses that release's own getter.
function Get-GetterEntry($Sandbox, $Phase, [string]$Zip, [string]$Version) {
  if ($Phase.Folder) {
    $appDir = Resolve-AppFolder $Sandbox $Phase.Folder
    [void][IO.Directory]::CreateDirectory($appDir)
  } else { $appDir = Join-Path $Sandbox.Home 'Mordecai' }
  $file = Join-Path $Sandbox.Home 'Downloads\Get-Mordecai.cmd'
  if ($Phase.Release) {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::OpenRead($Zip)
    try { [IO.Compression.ZipFileExtensions]::ExtractToFile($archive.GetEntry("Mordecai-$Version/Get-Mordecai.cmd"), $file, $true) } finally { $archive.Dispose() }
  } else { Copy-Item -LiteralPath (Join-Path $script:RepoRoot 'Get-Mordecai.cmd') -Destination $file -Force }
  return [pscustomobject]@{ AppDir = $appDir; File = $file }
}

# A local path in its network form: \\<this computer's name>\<drive>$\<rest>, its own administrative share. Not \\localhost\...:
# Node.js reads a file URL's host "localhost" as no host, so an import from \\localhost\E$\... fails for that alone, where one from
# a file server (\\fileserver\share\...) is read as a network path. The computer's own name is a host a file server's name stands in for.
function Get-NetworkForm([string]$Path, [string]$HostName = $env:COMPUTERNAME) {
  $full = [IO.Path]::GetFullPath($Path)
  if ($full -notmatch '^([A-Za-z]):\\(.*)$') { throw "No network form for '$Path': it is not a path on a drive." }
  return "\\$HostName\$($Matches[1].ToUpperInvariant())`$\$($Matches[2])"
}

# MORDECAI_HARNESS_FIXTURE (elevated | no-share) makes this computer look elevated, or unable to open its own share, so the
# self-test can show a whole run end with exit code 2 on both; nothing else reads it.
function Test-Elevated {
  if ($env:MORDECAI_HARNESS_FIXTURE -eq 'elevated') { return $true }
  ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

# Why a run from a path's network form can't go ahead, or $null. It is a harness failure (exit code 2), never green or red: a
# computer that can't open its own administrative share has nothing to show, and an elevated run would write into the real
# Windows folder (from a network folder cmd falls back to the Windows folder, and the stand-ins write ms.config.json,
# node_modules, dist and .git into their working folder). $Elevated and $CanOpen are for tests; a run reads the computer.
function Get-NetworkRunProblem([string]$Path, [bool]$Elevated = (Test-Elevated), [scriptblock]$CanOpen = { param($share) $env:MORDECAI_HARNESS_FIXTURE -ne 'no-share' -and (Test-Path -LiteralPath $share -PathType Container) }) {
  $elevatedProblem = Get-ElevatedRunProblem $Elevated 'from a network folder cmd falls back to the Windows folder'
  if ($elevatedProblem) { return $elevatedProblem }
  $share = [regex]::Match((Get-NetworkForm $Path), '^\\\\[^\\]+\\[^\\]+').Value
  if (-not (& $CanOpen "$share\")) { return "this computer can't open the administrative share $share, which the network scenarios run the installer from." }
  return $null
}

# Why an elevated run can't go ahead where the installer ends up in a Windows folder ($why says how), or $null: the stand-ins write
# ms.config.json, node_modules, dist and .git into their working folder, so an elevated run would write into the real Windows folder.
function Get-ElevatedRunProblem([bool]$Elevated = (Test-Elevated), [string]$Why = 'the installer falls back to a Windows folder') {
  if (-not $Elevated) { return $null }
  return "this run is elevated: $Why and the stand-ins write ms.config.json, node_modules, dist and .git into their working folder, so an elevated run would write into the real Windows folder. Run the harness from a normal PowerShell, not as administrator."
}

# The Windows folders a run that lost its working folder can land in: cmd's fallback from a network folder (the Windows folder) and
# the folder Windows PowerShell starts in when its own Set-Location fails.
function Get-FallbackFolders { return @($env:SystemRoot, (Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0')) }

# What the stand-ins write into the folder they run in (ms.config.json from the stand-in setup tool, node_modules and dist from
# the stand-in npm, .git from Git). From a network folder cmd runs in the Windows folder, so none may appear there.
$script:StandInFiles = @('ms.config.json', 'node_modules', 'dist', '.git')
function Get-WindowsFolderFootprint([string]$Folder = $env:SystemRoot) {
  return @($script:StandInFiles | Where-Object { Test-Path -LiteralPath (Join-Path $Folder $_) })
}
# The problems: each stand-in file in the Windows folder that was not there before. $Folder is for tests.
function Test-WindowsFolderClean($Before, [string]$Folder = $env:SystemRoot) {
  return @(Get-WindowsFolderFootprint $Folder | Where-Object { @($Before) -notcontains $_ } | ForEach-Object { "$_ appeared in the Windows folder ($Folder)" })
}

# NoNpmCalls: a run that stops before the app is installed makes no npm call at all (the stand-in npm logs every call, the setup
# tool's own included). The problems, one per call; $NpmCalls are the run's lines of fake-npm.jsonl.
function Test-NoNpmCalls([object[]]$NpmCalls) {
  return @(@($NpmCalls) | Where-Object { $_ } | ForEach-Object { "npm was called (npm $(@($_.argv) -join ' ')), which this run must never reach" })
}

Export-ModuleMember -Function * -Variable RepoRoot, Connectors, OriginalAppId, ToolLockPath, RouteCheckArguments, WingetWentIn
