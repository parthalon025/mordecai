# Mordecai setup for Windows. Double-click Install-Mordecai.cmd in the app folder, which runs this.
# Questions come up in small windows; the black window shows progress and the connector questions.
# Safe to run again: steps that are already done are skipped. See INSTALL.md.
# Keep this file plain ASCII: Windows PowerShell 5.1 misreads other characters in a file without a BOM.

$ErrorActionPreference = 'Continue'   # native tools write to stderr; check $LASTEXITCODE instead

$AppDir = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
Set-Location -LiteralPath $AppDir

$Tools = if ($env:MORDECAI_SETUP_DIR) { $env:MORDECAI_SETUP_DIR } else { Join-Path $env:LOCALAPPDATA 'MordecaiSetup' }
# Microsoft's setup tool, pinned: the one whose code generator writes for the SDK in package.json
# (tests/lint/installer.mjs checks all three installers name the same one, and that it is the version
# package.json lists, so the tool's own package.json edit during registering changes nothing).
$CliPackage = if ($env:MORDECAI_CLI_PACKAGE) { $env:MORDECAI_CLI_PACKAGE } else { '@microsoft/cmr-cli@1.1.0' }
$SetupCheck = Join-Path $PSScriptRoot 'setup-check.mjs'
$Ms = Join-Path $Tools 'node_modules\.bin\ms.cmd'
# Setup's commits are never signed: a computer whose Git signs every commit, with no signer that works here, would stop setup
# at "Couldn't save your copy", and the setup tool's own commit (ms app init) with it. Every Git run from here inherits this.
$GitSettings = 0
if ("$($env:GIT_CONFIG_COUNT)" -match '^\d+$') { $GitSettings = [int]$env:GIT_CONFIG_COUNT }
Set-Item -Path "Env:GIT_CONFIG_KEY_$GitSettings" -Value 'commit.gpgsign'
Set-Item -Path "Env:GIT_CONFIG_VALUE_$GitSettings" -Value 'false'
$env:GIT_CONFIG_COUNT = "$($GitSettings + 1)"
# The original author's app: a copy still carrying this id hasn't been registered as the user's own yet.
$OriginalAppId = 'ae965b09-e8d9-4df7-838a-94b9628c18d7'
# The six connectors every copy needs. Microsoft Copilot Studio is optional: only an organization with its own Gestalt adds it
# (docs/adr/0002), because it is the one connector Microsoft's default allowed list leaves out, so on most organizations adding
# it fails and would stop a default install at its last connector.
$Connectors = @('onedriveforbusiness', 'excelonlinebusiness', 'microsoftforms', 'office365', 'sharepointonline', 'office365users')
$GestaltConnector = 'microsoftcopilotstudio'
# winget's codes that mean the program is there: no applicable update, a version is already installed, restart to finish, another
# version is already installed. Exit 0 and these run today's path; any other code means the install didn't happen.
# install-windows.cmd lists the same codes (WINGET_WENT_IN); the installer lint holds the two lists equal.
$WingetWentIn = @(0x8A15002B, 0x8A150061, 0x8A150109, 0x8A15010D)
# The Node.js download when winget can't install it (docs/adr/0021): curl gives up when it can't connect within this many seconds,
# or when the transfer stays below $DownloadLowSpeed bytes a second for $DownloadLowSpeedTime seconds. install-windows.cmd names
# the same three (DOWNLOAD_CONNECT_WAIT, DOWNLOAD_LOW_SPEED, DOWNLOAD_LOW_SPEED_TIME); the installer lint holds them equal.
$DownloadConnectWait = 30
$DownloadLowSpeed = 1000
$DownloadLowSpeedTime = 60
# The pinned downloads (program, version, platform-chip, SHA-256, file name), or the list MORDECAI_DOWNLOADS names.
# MORDECAI_DOWNLOAD_DIR (the installer harness, tests/installer) stands in for nodejs.org: the listed file is copied from that folder
# instead of downloaded. The pin, checksum, unpack and run checks run either way. install-windows.cmd reads them the same way.
$Downloads = if ($env:MORDECAI_DOWNLOADS) { $env:MORDECAI_DOWNLOADS } else { Join-Path $PSScriptRoot 'downloads.txt' }
$Title = 'Mordecai setup'
# The oldest Node.js major Mordecai runs on: every Node.js check and sentence here uses this name, and install-windows.cmd
# names the same floor (the gate's installer lint holds them equal).
$NodeFloor = 24
# The computer's chip, read once: the 64-bit architecture Windows names for a 32-bit window (PROCESSOR_ARCHITEW6432) when it is
# set, else the processor architecture. x86 here is 32-bit Windows; AMD64 is win-x64 and ARM64 is win-arm64. install-windows.cmd
# reads it the same way (CHIP).
$Chip = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
# The chip's name in the downloads list, or '' where nodejs.org has no Node.js for it.
$NodeChip = switch ($Chip) { 'AMD64' { 'win-x64' } 'ARM64' { 'win-arm64' } default { '' } }
$Repo = if ($env:MORDECAI_REPO) { $env:MORDECAI_REPO } else { 'parthalon025/mordecai' }   # where updates come from
# Updates download the newest release; this branch is where the updater script comes from, and what
# they download before the first release exists.
$Branch = if ($env:MORDECAI_BRANCH) { $env:MORDECAI_BRANCH } else { 'main' }
$AppVersion = ''
if (Test-Path 'src\lib\versions.ts') {
  $vm = [regex]::Match((Get-Content 'src\lib\versions.ts' -Raw), 'version: "(\d+\.\d+\.\d+)"')
  if ($vm.Success) { $AppVersion = $vm.Groups[1].Value }
}
# Already registered as this person's own app and published once (installed-version is written after the
# first publish): this run is an update. A first install that stopped after registering runs again as a
# first install: registering is still skipped, and the sharing question still comes. Read again after put-back (#348).
function Test-Update {
  return (Test-Path 'ms.config.json') -and -not (Select-String -Path 'ms.config.json' -SimpleMatch $OriginalAppId -Quiet) -and
    (Test-Path (Join-Path $Tools 'installed-version'))
}
$Update = Test-Update

# Does this organization have its own Gestalt, so Copilot Studio gets connected? An explicit answer: MORDECAI_GESTALT (1, yes, true
# or on asks for it; anything else, such as 0 or no, doesn't), else the answer remembered in the setup folder ('gestalt': yes or
# no). Nothing is asked: a default install never connects it. install-windows.mjs and install-mac.sh decide it the same way.
function Get-GestaltAsked {
  $answer = "$($env:MORDECAI_GESTALT)".Trim().ToLower()
  if (-not $answer) {
    $remembered = Join-Path $Tools 'gestalt'
    if (Test-Path -LiteralPath $remembered) { $answer = ([IO.File]::ReadAllText($remembered)).Trim().ToLower() }
  }
  return ($answer -in @('1', 'yes', 'true', 'on'))
}
$WantGestalt = Get-GestaltAsked

# Is sharing still open? The setup folder's 'share-later' setting, read the way 'gestalt' is: first line, trimmed, any letter case;
# 'yes' only (the 'yes' and line break that INSTALL.md's echo writes work). An update asks the sharing question only then; a first
# install always asks. install-windows.mjs and install-mac.sh read it the same way.
$ShareLaterFile = Join-Path $Tools 'share-later'
function Get-ShareLaterAsked {
  if (-not (Test-Path -LiteralPath $ShareLaterFile)) { return $false }
  $first = @(([IO.File]::ReadAllText($ShareLaterFile)) -split '\r?\n')[0]
  return ($first.Trim().ToLower() -eq 'yes')
}

# ---- Dialogs ----

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

function New-Dialog([string]$prompt) {
  $form = New-Object System.Windows.Forms.Form
  $form.Text = $Title
  $form.TopMost = $true
  $form.StartPosition = 'CenterScreen'
  $form.FormBorderStyle = 'FixedDialog'
  $form.MaximizeBox = $false
  $form.MinimizeBox = $false
  $form.AutoSize = $true
  $form.AutoSizeMode = 'GrowAndShrink'
  $form.Padding = New-Object System.Windows.Forms.Padding(12)
  $form.Font = New-Object System.Drawing.Font('Segoe UI', 10)

  $panel = New-Object System.Windows.Forms.FlowLayoutPanel
  $panel.FlowDirection = 'TopDown'
  $panel.AutoSize = $true
  $panel.WrapContents = $false
  $form.Controls.Add($panel)

  $label = New-Object System.Windows.Forms.Label
  $label.Text = $prompt
  $label.AutoSize = $true
  $label.UseMnemonic = $false   # an & in a stop (a folder named Smith & Jones) shows; the label would read it as a shortcut mark
  $label.MaximumSize = New-Object System.Drawing.Size(520, 0)
  $label.Margin = New-Object System.Windows.Forms.Padding(0, 0, 0, 10)
  $panel.Controls.Add($label)
  return @{ Form = $form; Panel = $panel }
}

# Adds the buttons and shows the dialog. Returns $true when the person clicks the main button.
function Show-Dialog($d, [string]$okText, [bool]$withCancel) {
  $row = New-Object System.Windows.Forms.FlowLayoutPanel
  $row.AutoSize = $true
  $row.Margin = New-Object System.Windows.Forms.Padding(0, 10, 0, 0)
  $ok = New-Object System.Windows.Forms.Button
  $ok.Text = $okText
  $ok.AutoSize = $true
  $ok.DialogResult = 'OK'
  $row.Controls.Add($ok)
  $d.Form.AcceptButton = $ok
  if ($withCancel) {
    $cancel = New-Object System.Windows.Forms.Button
    $cancel.Text = 'Cancel'
    $cancel.AutoSize = $true
    $cancel.DialogResult = 'Cancel'
    $row.Controls.Add($cancel)
    $d.Form.CancelButton = $cancel
  }
  $d.Panel.Controls.Add($row)
  return ($d.Form.ShowDialog() -eq 'OK')
}

function Show-Info([string]$text) { [void](Show-Dialog (New-Dialog $text) 'OK' $false) }

function Confirm-Step([string]$text, [string]$button) { return (Show-Dialog (New-Dialog $text) $button $true) }

# Returns the typed answer, or $null on Cancel.
function Read-Answer([string]$prompt, [string]$default) {
  $d = New-Dialog $prompt
  $box = New-Object System.Windows.Forms.TextBox
  $box.Text = $default
  $box.Width = 420
  $d.Panel.Controls.Add($box)
  if (Show-Dialog $d 'OK' $true) { return $box.Text.Trim() }
  return $null
}

# Returns the chosen option, or $null on Cancel.
function Read-Choice([string]$prompt, [string[]]$options) {
  $d = New-Dialog $prompt
  $buttons = @()
  foreach ($o in $options) {
    $r = New-Object System.Windows.Forms.RadioButton
    $r.Text = $o
    $r.AutoSize = $true
    $d.Panel.Controls.Add($r)
    $buttons += $r
  }
  $buttons[0].Checked = $true
  if (Show-Dialog $d 'OK' $true) { return ($buttons | Where-Object { $_.Checked } | Select-Object -First 1).Text }
  return $null
}

function Write-Step([string]$text) { Write-Host ''; Write-Host "==== $text" -ForegroundColor Cyan }

function Write-Setting([string]$name, [string]$value) {
  [IO.File]::WriteAllText((Join-Path $Tools $name), $value, (New-Object Text.UTF8Encoding $false))
}

# A refused share leaves sharing open: the 'share-later' setting reads yes (the bare word, no line break), so the next update asks again.
function Set-ShareLater { Write-Setting 'share-later' 'yes' }

# How to run setup again, in the way the Manager came in (MORDECAI_ENTRY, which Get-Mordecai.cmd sets: get-mordecai for a first install,
# get-mordecai-update for an update; Install-Mordecai sets nothing, so its words stay "double-click Install-Mordecai again"; spec #305).
# The one table is setup-check.mjs RERUN_TABLE: once Node.js is known to work ($NodeReady, set after the Node.js check) the words come
# from it (rerun-words). The stops before that (the download page, Git and Node.js, and any stop when node gives nothing) use the
# copy below, which the installer lint holds equal to the table's phrases. Every sentence in this file that says how to run setup again
# takes the words from here; -Capital starts a sentence with them.
$NodeReady = $false
function Get-AgainWords([switch]$Capital) {
  $entry = "$($env:MORDECAI_ENTRY)".Trim().ToLower()
  # rerun-words-begin
  $words = 'double-click Install-Mordecai again'
  if ($entry -eq 'get-mordecai') { $words = "double-click Get-Mordecai again, or Install-Mordecai in your Mordecai folder (""$AppDir"")" }
  if ($entry -eq 'get-mordecai-update') { $words = "double-click Get-Mordecai (or Update Mordecai) again, or Install-Mordecai in your Mordecai folder (""$AppDir"")" }
  # rerun-words-end
  if ($NodeReady) {
    $said = Read-SetupCheck rerun-words windows "$($env:MORDECAI_ENTRY)" $AppDir
    if ($LASTEXITCODE -eq 0 -and $said) { $words = $said }
  }
  if ($Capital) { $words = $words.Substring(0, 1).ToUpper() + $words.Substring(1) }
  return $words
}

# -FreshStart: the text itself says what to do next (start over, or a fix and then running again), so the dialog doesn't add
# that running again picks up where it stopped. -Said: what Microsoft's setup tool said when the call before the stop failed ($MsSaid), added
# after the plain words. Nothing is added when it said nothing a person can use.
function Stop-Setup([string]$text, [switch]$FreshStart, [string]$Said = '') {
  # The one failure exit: npm's error text an npm call kept for its stop (Invoke-Npm) goes now, the stop's words being made.
  if ($NpmErrors) { Remove-Item -LiteralPath $NpmErrors -Force -ErrorAction SilentlyContinue }
  if ($Said) { $text += "`r`n`r`nMicrosoft said: $Said" }
  Write-Host ''
  Write-Host "Setup stopped: $text" -ForegroundColor Yellow
  $again = if ($FreshStart) { '' } else { " You can fix the problem and $(Get-AgainWords): it picks up where it stopped." }
  Show-Info "Setup stopped.`r`n`r`n$text`r`n`r`nThe black window shows the details.$again"
  exit 1
}

function Stop-Cancelled { Write-Host ''; Write-Host 'Setup cancelled. Nothing more was changed.'; exit 0 }

function Remove-Ansi([string]$text) { return ($text -replace '\x1b\[[0-9;?]*[ -/]*[@-~]', '' -replace '\x1b\][^\x07\x1b]*(\x07|\x1b\\)?', '') }

# Every call to Microsoft's setup tool goes through Invoke-Ms, each argument written out at the call site (a variable in double
# quotes, so it is always one argument; tests/lint/installer.mjs checks every call against the contract). Standard input and
# output stay on the black window, where the tool asks its questions and signs in, so call it as a statement of its own:
# its output caught in a variable would take them away (only -Read does that, below). Only its error stream is kept, in
# ms-error.txt in the setup folder (PowerShell 5.1 can't send one stream of a program to a file): setup-check.mjs tee-errors
# runs the tool and shows that stream on the black window as it comes, so a sign-in link printed while the call waits is seen
# (-Read has cmd write it to the file, and shows it after the call). When the call failed, $MsSaid is the line a stop adds after
# "Microsoft said:" (setup-check.mjs error-line), or '' when the tool said nothing a person can use. FORCE_COLOR=1 keeps
# the tool's errors red in the file, which is how that line is found. -Read also returns what the tool printed, without
# colour codes (auth status, the app's link, a share link). $LASTEXITCODE is the tool's. $MsErrorText keeps what a failed call
# printed on its error stream, colour codes and all, for the registration and sign-in stops and the blocked-tool stop (Get-RegisterStop,
# Get-SignInStop, Get-BlockedStop).
# -List is the new computer's list read (spec #344, #349): the call goes to setup-check.mjs app-list, which runs it under the list's time
# limit (LIST_WAIT_SECONDS) with its standard output captured and its error stream kept in ms-error.txt, and returns what app-list printed
# (the question, or the list-failed line with "Microsoft said:"); $LASTEXITCODE is app-list's (0 a question, 1 no app, 3 the read failed).
# A call (not -Read) that failed on a certificate Node.js doesn't trust, or couldn't reach the service (setup-check.mjs tool-cause reads
# $MsSaid: certificate or unreachable, asked as the cause network), gets one more try, as Invoke-Npm's does: retry-env tool <cause> says
# what to set for the rest of this run (NODE_OPTIONS with the trust option; the proxy this computer is set to use, or the run's own
# HTTPS_PROXY for the tool, with NO_PROXY and NODE_USE_ENV_PROXY) and the lines to show, the sign-in line too before a repeated auth
# login. Registering is tried again only while this copy has no ms.config.json. No retry applies to any other line, or when retry-env
# finds nothing the run doesn't have yet.
# A retry sets only the names in $RetryNames (setup-check.mjs RETRY_NAMES; tests/lint/installer-network.mjs holds the two lists equal),
# in this process for the rest of the run: the npm and tool calls, Git and Node.js after it inherit them. Nothing is saved.
$RetryNames = @('HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY', 'NODE_USE_ENV_PROXY', 'NODE_OPTIONS')
$MsErrors = Join-Path $Tools 'ms-error.txt'
$MsSaid = ''
$MsErrorText = ''
# What retry-env printed ($Retry), for the rest of this run: each NAME=value line sets that variable in this process, and every
# other line is shown on the black window. The one reader of retry-env's output (Invoke-Ms, Invoke-Npm and Use-UploadProxy call it).
function Set-RunVariables([string]$Retry) {
  foreach ($line in ($Retry -split "`r?`n")) {
    if ($line -match '^([A-Za-z_][A-Za-z0-9_]*)=(.*)$') { if ($RetryNames -ccontains $Matches[1]) { Set-Item -LiteralPath "Env:$($Matches[1])" -Value $Matches[2] } }
    elseif ($line) { Write-Host $line }
  }
}
function Invoke-Ms {
  param([switch]$Read, [switch]$List)
  $callArgs = @($args)
  $words = @($Ms) + $callArgs | ForEach-Object { '"' + ("$_" -replace '"', '') + '"' }
  for ($try = 1; ; $try++) {
    # Handed to cmd in a variable, so PowerShell's own quoting never touches the arguments; cmd expands % only once.
    if ($List) { $listFile = [IO.Path]::GetTempFileName(); $env:MORDECAI_MS_CALL = 'node "' + $SetupCheck + '" app-list ps "' + $MsErrors + '" ' + ($words -join ' ') + ' >"' + $listFile + '"' }
    elseif ($Read) { $env:MORDECAI_MS_CALL = ($words -join ' ') + ' 2>"' + $MsErrors + '"' }
    else { $env:MORDECAI_MS_CALL = 'node "' + $SetupCheck + '" tee-errors "' + $MsErrors + '" ' + ($words -join ' ') }
    $color = $env:FORCE_COLOR
    $env:FORCE_COLOR = '1'
    # CI is left out because the tool reads CI=true (which GitHub Actions and deployment pipelines set) as "sign in as a
    # service principal", and then refuses every call but --version with a service-principal error. Windows reads CI in any
    # letter case, and a parent such as Git Bash can pass two (CI and ci), where the Env: drive fails and finds neither. So
    # .NET removes one at a time, up to the four spellings of CI. It comes back after the call, so Git, npm and Node.js see it.
    $ci = [Environment]::GetEnvironmentVariable('CI')
    foreach ($spelling in 1..4) { if ($null -ne [Environment]::GetEnvironmentVariable('CI')) { [Environment]::SetEnvironmentVariable('CI', $null) } }
    try {
      if ($Read) { $out = (& cmd.exe /d /c '%MORDECAI_MS_CALL%') | Out-String } else { & cmd.exe /d /c '%MORDECAI_MS_CALL%' }
      $code = $LASTEXITCODE
    } finally {
      $env:FORCE_COLOR = $color
      if ($null -ne $ci) { [Environment]::SetEnvironmentVariable('CI', $ci) }
    }
    $script:MsSaid = ''
    $errors = if (Test-Path -LiteralPath $MsErrors) { [IO.File]::ReadAllText($MsErrors) } else { '' }
    $script:MsErrorText = if ($code -ne 0) { $errors } else { '' }
    if ($Read -and $errors.Trim()) { Write-Host (Remove-Ansi $errors).TrimEnd() }
    if ($List) {
      $out = [IO.File]::ReadAllText($listFile)
      Remove-Item -LiteralPath $listFile -Force -ErrorAction SilentlyContinue
    } elseif ($code -ne 0 -and $errors.Trim()) {
      # Through files, so the line keeps every character (PowerShell 5.1 pipes text to a program in ASCII).
      $saidFile = [IO.Path]::GetTempFileName()
      $env:MORDECAI_MS_CALL = 'node "' + $SetupCheck + '" error-line <"' + $MsErrors + '" >"' + $saidFile + '"'
      & cmd.exe /d /c '%MORDECAI_MS_CALL%'
      if ($LASTEXITCODE -eq 0) { $script:MsSaid = ([IO.File]::ReadAllText($saidFile)).Trim() }
      Remove-Item -LiteralPath $saidFile -Force -ErrorAction SilentlyContinue
    }
    Remove-Item Env:MORDECAI_MS_CALL -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $MsErrors -Force -ErrorAction SilentlyContinue
    if ($code -eq 0 -or $Read -or $List -or $try -gt 1 -or -not $script:MsSaid) { break }
    $verb = "$($callArgs[0]) $($callArgs[1])"
    if ($verb -eq 'app init' -and (Test-Path 'ms.config.json')) { break }
    $cause = switch (Read-ToolLine tool-cause $script:MsSaid) { 'certificate' { 'certificate' } 'unreachable' { 'network' } default { '' } }
    if (-not $cause) { break }
    $retry = if ($verb -eq 'auth login') { Read-SetupCheck retry-env tool $cause sign-in } else { Read-SetupCheck retry-env tool $cause }
    if ($LASTEXITCODE -ne 0) { break }
    Set-RunVariables $retry
  }
  $global:LASTEXITCODE = $code
  if ($List) { return $out.TrimEnd("`r", "`n") }
  if ($Read) { return (Remove-Ansi $out) }
}

# What setup-check.mjs prints for a command that reads the setup tool's line ($MsSaid) on standard input (tool-cause, tool-lead),
# without the last line break, or '' when it prints nothing. Through files, so the line keeps every character, as for error-line.
function Read-ToolLine([string]$Command, [string]$Line) {
  if (-not $Line) { return '' }
  $inFile = [IO.Path]::GetTempFileName()
  $outFile = [IO.Path]::GetTempFileName()
  [IO.File]::WriteAllText($inFile, $Line, (New-Object Text.UTF8Encoding $false))
  $env:MORDECAI_SETUP_CALL = 'node "' + $SetupCheck + '" ' + $Command + ' <"' + $inFile + '" >"' + $outFile + '"'
  & cmd.exe /d /c '%MORDECAI_SETUP_CALL%'
  $said = if ($LASTEXITCODE -eq 0) { ([IO.File]::ReadAllText($outFile)).Trim() } else { '' }
  Remove-Item Env:MORDECAI_SETUP_CALL -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $inFile, $outFile -Force -ErrorAction SilentlyContinue
  return $said
}

# The words of a stop after a failed setup tool call, without "Microsoft said:" (Stop-Setup -Said adds it): -First, what didn't happen,
# then the lead for the tool's line (setup-check.mjs tool-lead: a certificate the network showed, or a service it couldn't reach) in
# place of -Advice; any other line keeps -Advice as it always was. A stop with no advice passes ''.
function Get-MsStop([string]$First, [string]$Advice) {
  $lead = Read-ToolLine tool-lead $MsSaid
  if ($lead) { return "$First $lead" }
  if ($Advice) { return "$First $Advice" }
  return $First
}

# The stop after a failed register or sign-in call: setup-check.mjs ms-stop <-Words> reads the failed call's error text ($MsErrorText, which
# may be empty) and gives the whole stop, the sentence and its "Microsoft said:" paragraph, with the line breaks the dialog shows (it holds
# the Git Credential Manager stop and the certificate and connection leads too, as the first of its readings; spec #281). The shell holds
# only the fallback clause, used when the Module cannot run ('' is returned and the caller stops with the clause and $MsSaid). Through
# files, so the text keeps every character, as for error-line. -Account: the account setup-check.mjs account read (#359), which the
# register stop's account sentence names ('' gives its unnamed form); it is a plain account name or empty, so it needs no quoting care.
function Get-ModuleStop([string]$Words, [string]$Fallback, [string]$Account = '') {
  $inFile = [IO.Path]::GetTempFileName()
  $outFile = [IO.Path]::GetTempFileName()
  [IO.File]::WriteAllText($inFile, $MsErrorText, (New-Object Text.UTF8Encoding $false))
  $env:MORDECAI_SETUP_CALL = 'node "' + $SetupCheck + '" ms-stop ' + $Words + ' "' + $Fallback + '" --account "' + ($Account -replace '"', '') + '" <"' + $inFile + '" >"' + $outFile + '"'
  & cmd.exe /d /c '%MORDECAI_SETUP_CALL%'
  $stop = if ($LASTEXITCODE -eq 0) { ([IO.File]::ReadAllText($outFile)).Trim() -replace "`r?`n", "`r`n" } else { '' }
  Remove-Item Env:MORDECAI_SETUP_CALL -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $inFile, $outFile -Force -ErrorAction SilentlyContinue
  return $stop
}

# The registration stop after a failed app init, for the path with an environment ID or without one (-Path with-id | no-id; spec #281).
function Get-RegisterStop([string]$Path, [string]$Fallback) { return Get-ModuleStop "register $Path windows" $Fallback $Account }

# The sign-in stop (spec #281, ticket #294): the step sign-in has no path word.
function Get-SignInStop([string]$Fallback) { return Get-ModuleStop 'sign-in windows' $Fallback }

# The stop for a tool Windows refused to start (an AppLocker rule on the setup folder): setup-check.mjs blocked-tool on the failed call's
# error text, or '' when the tool's error isn't that refusal. Through files, as Get-ModuleStop's. blocked-tool reads MORDECAI_SETUP_DIR
# from this run's environment for the setup folder it shows (else the default, as $Tools is). Its line breaks are the Module's.
function Get-BlockedStop {
  if (-not $MsErrorText.Trim()) { return '' }
  $inFile = [IO.Path]::GetTempFileName()
  $outFile = [IO.Path]::GetTempFileName()
  [IO.File]::WriteAllText($inFile, $MsErrorText, (New-Object Text.UTF8Encoding $false))
  $env:MORDECAI_SETUP_CALL = 'node "' + $SetupCheck + '" blocked-tool <"' + $inFile + '" >"' + $outFile + '"'
  & cmd.exe /d /c '%MORDECAI_SETUP_CALL%'
  $stop = if ($LASTEXITCODE -eq 0) { ([IO.File]::ReadAllText($outFile)).Trim() } else { '' }
  Remove-Item Env:MORDECAI_SETUP_CALL -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $inFile, $outFile -Force -ErrorAction SilentlyContinue
  return $stop
}

# What setup-check.mjs gcm-state says, read the way every route reads it (gcmReading): ready, missing, wont-start or not-set-up, only on
# exit 0 with a known word; '' for anything else (the check couldn't run), which means go on as today.
function Read-GcmState {
  $answer = Read-SetupCheck gcm-state
  if ($LASTEXITCODE -ne 0) { return '' }
  if ($answer -cmatch '\A(ready|missing|wont-start)\z') { return $answer }
  if ($answer -cmatch "\Anot-set-up !'.+\z") { return 'not-set-up' }
  return ''
}

function Get-FirstUrl([string]$text) {
  $m = [regex]::Match($text, 'https://[^\s"''<>]+')
  if ($m.Success) { return $m.Value }
  return $null
}

function Update-Path {
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}

function Test-Command([string]$name) { return [bool](Get-Command $name -ErrorAction SilentlyContinue) }

# What setup-check.mjs prints for a command (each word one argument), without the last line break; $LASTEXITCODE is its exit
# code. Through a file, so the text keeps every character (PowerShell 5.1 reads a program's output in the console's code page).
# -InFile is a file the command reads on its standard input.
function Read-SetupCheck {
  $words = @($args)
  $in = ''
  if ($words.Count -ge 2 -and $words[0] -eq '-InFile') { $in = ' <"' + $words[1] + '"'; $words = @($words | Select-Object -Skip 2) }
  $outFile = [IO.Path]::GetTempFileName()
  $quoted = @($words | ForEach-Object { '"' + ("$_" -replace '"', '') + '"' }) -join ' '
  $env:MORDECAI_SETUP_CALL = 'node "' + $SetupCheck + '" ' + $quoted + $in + ' >"' + $outFile + '"'
  & cmd.exe /d /c '%MORDECAI_SETUP_CALL%'
  $code = $LASTEXITCODE
  $out = [IO.File]::ReadAllText($outFile)
  Remove-Item Env:MORDECAI_SETUP_CALL -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $outFile -Force -ErrorAction SilentlyContinue
  $global:LASTEXITCODE = $code
  return $out.TrimEnd("`r", "`n")
}

# The state of this run's sharing (the Module's shareState, one of its states), from what the run did: setup-check.mjs share-state. Returns
# $null when the Module can't answer, and Get-ShareClosing then says only words that are true without it.
function Get-ShareState([bool]$LinkMade, [string]$SharedWith, [bool]$Failed, [bool]$IsUpdate) {
  try {
    $state = Read-SetupCheck share-state $(if ($LinkMade) { 'made' } else { 'none' }) $(if ($SharedWith) { 'people' } else { 'none' }) $(if ($Failed) { 'failed' } else { 'ok' }) $(if ($IsUpdate) { 'update' } else { 'first' })
    if ($LASTEXITCODE -eq 0 -and $state) { return $state }
    return $null
  } catch {
    return $null
  }
}

# What the closing words say about who can open the link: setup-check.mjs share-closing, one part at a time (the sentence before the
# link, or the paragraph after it). The typed addresses go on its standard input, in a file, because they may hold characters the
# command interpreter reads. Returns '' when there is nothing to say, and $null when the Module can't answer.
function Get-ShareClosing([string]$State, [string]$Emails, [bool]$HasLink, [string]$Part) {
  $inFile = [IO.Path]::GetTempFileName()
  try {
    [IO.File]::WriteAllText($inFile, $Emails + "`n", (New-Object Text.UTF8Encoding $false))
    $words = Read-SetupCheck -InFile $inFile share-closing $State $(if ($HasLink) { '1' } else { '0' }) $Part
    if ($LASTEXITCODE -eq 0) { return $words }
    return $null
  } catch {
    return $null
  } finally {
    Remove-Item -LiteralPath $inFile -Force -ErrorAction SilentlyContinue
  }
}

# The link the setup tool's link call made, or '' when none was: setup-check.mjs share-link <exit code>, with the app's own link and what the
# call printed on its standard input (in a file, as for Get-ShareClosing). The Module decides (exit 0, and an address that is not the app's
# own); when it can't answer, no link counts as made, so a link is never claimed that was not made.
function Get-ShareLink([string]$Output, [int]$ExitCode, [string]$OwnLink) {
  $inFile = [IO.Path]::GetTempFileName()
  try {
    [IO.File]::WriteAllText($inFile, $OwnLink + "`n" + $Output, (New-Object Text.UTF8Encoding $false))
    $link = Read-SetupCheck -InFile $inFile share-link "$ExitCode"
    if ($LASTEXITCODE -eq 0 -and $link) { return $link.Trim() }
  } catch { }
  finally { Remove-Item -LiteralPath $inFile -Force -ErrorAction SilentlyContinue }
  return ''
}

# The offer made after the link for the whole organization was refused: setup-check.mjs share-offer prints the question and then the button's
# label. Returns @(question, button); without the Module, the same two words.
function Get-ShareOffer {
  $lines = @((Read-SetupCheck share-offer) -split '\r?\n')
  if ($LASTEXITCODE -eq 0 -and $lines.Count -ge 2 -and $lines[0] -and $lines[1]) { return @($lines[0], $lines[1]) }
  return @('Share it with specific people instead?', 'Share with people')
}

# The stop for a refused share: setup-check.mjs share-stop <kind> ps, with the typed addresses and Microsoft's line on its standard
# input (in a file, as for Get-ShareClosing). $Said is passed only when the call failed ($MsSaid is empty otherwise). Returns the words
# in the dialog's line breaks; when the Module can't answer, words that need none, so a refusal is never silent.
function Get-ShareStop([string]$Kind, [string]$Emails, [string]$Said) {
  $inFile = [IO.Path]::GetTempFileName()
  try {
    [IO.File]::WriteAllText($inFile, $Emails + "`n" + ($Said -replace '\r?\n', ' ') + "`n", (New-Object Text.UTF8Encoding $false))
    $words = Read-SetupCheck -InFile $inFile share-stop $Kind ps
    if ($LASTEXITCODE -eq 0 -and $words) { return ($words -replace '\r?\n', "`r`n") }
  } catch { }
  finally { Remove-Item -LiteralPath $inFile -Force -ErrorAction SilentlyContinue }
  $text = if ($Kind -eq 'link') { "Microsoft didn't make a link for your whole organization. Mordecai is published and works for you." } else { "Sharing with $Emails didn't work, so these people were not added." }
  if ($Said) { $text += "`r`n`r`nMicrosoft said: $Said" }
  return "$text`r`n`r`nThe black window shows the details."
}

# Every npm install and npm ci goes through Invoke-Npm (tests/lint/installer.mjs holds the installer to it): -Kind tool (Microsoft's
# setup tool, $CliPackage) or app (the parts the app is built from), then npm's arguments. Call it as a statement of its own, so
# npm's output stays on the black window. Each call runs first exactly as it always did. When it fails, setup-check.mjs npm-log reads
# npm's debug log of the call for the cause. A certificate Node.js doesn't trust (a company network that checks secure connections), a
# connection that failed, or a proxy that refused gets one more try when retry-env npm <cause> says one applies: it says what to set
# for the rest of this run (the proxy this computer is set to use, the addresses to leave out of it, NODE_USE_ENV_PROXY, NODE_OPTIONS
# with the trust option; only names in $RetryNames are set) and the lines to show, and the call runs again through the relay, which
# keeps npm's error text in npm-error.txt. When no such retry ran for the failure, setup says so (npm-rerun-line) and runs the same call
# once more through the relay, to read what npm says (#331). Never a third run. Nothing is set outside this run. When the call still
# fails, $NpmStop is the stop's whole words (npm-stop: what npm reported, in the dialog's line breaks); the stop's exit (Stop-Setup, at
# the call) deletes npm-error.txt, so neither this helper nor the relay does on a failure.
$NpmErrors = Join-Path $Tools 'npm-error.txt'
$NpmStop = ''
function Invoke-Npm([string]$Kind) {
  $npmArgs = @($args)
  $script:NpmStop = ''
  Remove-Item -LiteralPath $NpmErrors -Force -ErrorAction SilentlyContinue
  $since = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  & npm @npmArgs
  $code = $LASTEXITCODE
  if ($code -ne 0) {
    $cause = Read-SetupCheck npm-log "$since" $npmArgs[0] $Tools
    $retry = $null
    if ($cause -cin 'certificate', 'network', 'proxy-refused') {
      $retry = Read-SetupCheck retry-env npm $cause
      if ($LASTEXITCODE -ne 0) { $retry = $null }
    }
    if ($retry) { Set-RunVariables $retry } else { Write-Host (Read-SetupCheck npm-rerun-line) }
    & node $SetupCheck tee-errors $NpmErrors npm @npmArgs
    $code = $LASTEXITCODE
  }
  if ($code -eq 0) {
    Remove-Item -LiteralPath $NpmErrors -Force -ErrorAction SilentlyContinue
  } else {
    $folder = if ($Kind -eq 'tool') { $Tools } else { $AppDir }
    $said = Read-SetupCheck npm-stop ps $Kind $Tools $CliPackage $folder "$($env:MORDECAI_ENTRY)"
    $what = if ($Kind -eq 'tool') { "Microsoft's setup tool ($CliPackage)" } else { 'the parts the app is built from' }
    $script:NpmStop = if ($LASTEXITCODE -eq 0 -and $said) { $said -replace '\r?\n', "`r`n" } else { "Couldn't install $what. The lines starting with ""npm error"" in the black window say what went wrong." }
  }
  $global:LASTEXITCODE = $code
}

# Runs git add -A and, when something changed, git commit, and stops with plain words when either fails (git's own
# first line says which file it couldn't write, as with a leftover .git/index.lock). Nothing may go on to the upload or
# the publish after a failed save.
function Save-ToGit([string]$Message) {
  # "$_" keeps only the message of a line git wrote to stderr (Windows PowerShell 5.1 would wrap it in an error record).
  $out = (& git add -A 2>&1 | ForEach-Object { "$_" }) -join "`n"
  $exit = $LASTEXITCODE
  if ($exit -eq 0) {
    if ($out.Trim()) { Write-Host $out.TrimEnd() }   # git's warnings, as before
    & git diff --cached --quiet 2>$null
    if ($LASTEXITCODE -ne 0) {
      $out = (& git commit -q --no-verify -m $Message 2>&1 | ForEach-Object { "$_" }) -join "`n"
      $exit = $LASTEXITCODE
    }
  }
  if ($exit -ne 0) {
    Write-Host $out
    # The line Git names the cause on starts with error: or fatal:; a warning (CRLF, say) can come before it.
    $lines = @($out -split '\r?\n' | Where-Object { $_.Trim() })
    $said = @($lines | Where-Object { $_ -match '^(error|fatal):' })[0]
    if (-not $said) { $said = $lines[0] }
    $detail = if ($said) { " Git said: $($said.Trim())" } else { '' }
    Stop-Setup "Couldn't save your copy. Close any other program that has the Mordecai folder open.$detail"
  }
}

# The remote setup uploads to: the one this copy's branch tracks, else origin (the name Microsoft's setup tool gives the remote
# it links), else none. Never the first in Git's list, which Git sorts by name: a remote the person added could come first.
function Get-UploadRemote {
  $remotes = @(& git remote 2>$null | ForEach-Object { "$_".Trim() })
  $branch = "$(& git symbolic-ref --quiet --short HEAD 2>$null)".Trim()
  $tracked = if ($branch) { "$(& git config --get "branch.$branch.remote" 2>$null)".Trim() } else { '' }
  if ($tracked -and $remotes -ccontains $tracked) { return $tracked }
  if ($remotes -ccontains 'origin') { return 'origin' }
  return ''
}

# Setup's upload, one visible git push that sets the upstream. What Git prints on its error stream (Git Credential Manager's lines
# too) shows on the black window as it comes and is kept in git-error.txt in the setup folder (setup-check.mjs tee-errors, as for
# the setup tool), so a stop can say why it failed. Git's own console question for a user name is off (GIT_TERMINAL_PROMPT=0): no
# one can answer it for Microsoft's host, so a sign-in that didn't finish ends in a stop instead of a wait. Credential Manager's
# sign-in window is not affected. $LASTEXITCODE is Git's.
$GitErrors = Join-Path $Tools 'git-error.txt'
function Invoke-Upload([string]$Remote) {
  $prompt = $env:GIT_TERMINAL_PROMPT
  $env:GIT_TERMINAL_PROMPT = '0'
  try {
    & node $SetupCheck tee-errors $GitErrors git push -u $Remote HEAD
    $code = $LASTEXITCODE
  } finally {
    if ($null -eq $prompt) { Remove-Item Env:GIT_TERMINAL_PROMPT -ErrorAction SilentlyContinue } else { $env:GIT_TERMINAL_PROMPT = $prompt }
  }
  $global:LASTEXITCODE = $code
}

# What setup-check.mjs prints for what Git said in git-error.txt, given its command and words: git-retry and the kinds of retry
# already made (whether to upload once more), retry-env git (the network retry), or upload-stop and the account (the stop's words).
# Through files, so the text keeps every character (PowerShell 5.1 pipes text to a program in ASCII).
function Read-GitSaid([string[]]$Words) {
  $outFile = [IO.Path]::GetTempFileName()
  $quoted = @($Words | Where-Object { $_ } | ForEach-Object { '"' + ($_ -replace '"', '') + '"' }) -join ' '
  $env:MORDECAI_GIT_SAID = 'node "' + $SetupCheck + '" ' + $quoted + ' <"' + $GitErrors + '" >"' + $outFile + '"'
  & cmd.exe /d /c '%MORDECAI_GIT_SAID%'
  $said = ([IO.File]::ReadAllText($outFile)).Trim()
  Remove-Item Env:MORDECAI_GIT_SAID -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $outFile -Force -ErrorAction SilentlyContinue
  return $said
}

# The upload's network step (#377, #382), asked after a failed push until it applied once: when Git couldn't connect or a proxy refused, retry-env git
# says whether the upload can go a different way (the proxy this computer is set to use, the addresses it leaves out, with the trust
# option) and prints what to set for the rest of this run and the lines to show (Set-RunVariables). $true when it did, so the loop
# uploads once more; $false when nothing applies (any other cause, or nothing left to change).
function Use-UploadProxy {
  $answer = Read-GitSaid @('retry-env', 'git')
  if (-not $answer) { return $false }
  Set-RunVariables $answer
  return $true
}

function Get-NodeMajor {
  if (-not (Test-Command 'node')) { return 0 }
  $v = (& node --version) 2>$null
  if ($v -match '^v(\d+)') { return [int]$Matches[1] }
  return 0
}

# Installs a program with winget, or sends the person to its download page when winget isn't there. $WingetHex is winget's code
# as 8 hex digits when the install didn't happen, else empty. The code is read on the line right after winget, and PATH is rebuilt
# from the computer's saved PATH only after a code that went in (the installer lint holds that shape). $note: more words for the
# question, after the permission sentence.
function Install-Program([string]$name, [string]$wingetId, [string]$page, [string]$note = '') {
  $script:WingetHex = ''
  if (Test-Command 'winget') {
    if (-not (Confirm-Step "Mordecai needs $name. Install it now?`r`n`r`nWindows may ask for permission; click Yes.$note" 'Install')) { Stop-Cancelled }
    Write-Step "Installing $name"
    & winget install --id $wingetId -e --silent --accept-package-agreements --accept-source-agreements
    $code = $LASTEXITCODE
    if ($code -eq 0 -or $WingetWentIn -contains $code) { Update-Path } else { $script:WingetHex = '{0:X8}' -f $code }
  } else {
    if (Confirm-Step "Mordecai needs $name.`r`n`r`nClick Open download page, install it with the normal installer, then $(Get-AgainWords)." 'Open download page') {
      Start-Process $page
    }
    exit 0
  }
}

# ---- Setup's own Node.js, when winget can't install one (docs/adr/0021; install-windows.cmd does the same, in the same words) ----

# The version (without its v) of setup's own Node.js in the setup folder, from an earlier run's download, when it runs and reports
# the floor or newer; else ''. It runs from the setup folder by a bare name, so no error shows the user folder's path.
function Get-OwnNode {
  if (-not (Test-Path -LiteralPath (Join-Path $Tools 'node\node.exe'))) { return '' }
  $v = ''
  Push-Location -LiteralPath $Tools
  try { $v = "$(& '.\node\node.exe' --version 2>$null)".Trim() } catch { $v = '' } finally { Pop-Location }
  if ($v -match '^v(\d+)\.\d+\.\d+$' -and [int]$Matches[1] -ge $NodeFloor) { return $v.Substring(1) }
  return ''
}

# This chip's Node.js line in the downloads list, as @{ Version; Hash; File }, only when the list has exactly one such line, of five
# fields, whose version is three dot-separated numbers, whose SHA-256 is exactly 64 lowercase hex characters, and whose file name
# is nodejs.org's for that version and chip; else $null.
function Read-NodePin {
  if (-not $NodeChip -or -not (Test-Path -LiteralPath $Downloads -PathType Leaf)) { return $null }
  $found = @()
  try { $lines = [IO.File]::ReadAllLines($Downloads) } catch { return $null }
  foreach ($line in $lines) {
    if ($line -match '^\s*#') { continue }
    $f = @(-split $line)
    if ($f.Count -ge 3 -and $f[0] -ceq 'node' -and $f[2] -ceq $NodeChip) { $found += , $f }
  }
  if ($found.Count -ne 1) { return $null }
  $f = $found[0]
  if ($f.Count -ne 5 -or $f[1] -notmatch '^[0-9]+\.[0-9]+\.[0-9]+$' -or $f[3] -cnotmatch '^[0-9a-f]{64}$' -or $f[4] -cne "node-v$($f[1])-$NodeChip.zip") { return $null }
  return @{ Version = $f[1]; Hash = $f[3]; File = $f[4] }
}

# Removes an earlier run's download, its error file and unpack folder from the setup folder.
function Remove-NodeLeftovers {
  Remove-Item -LiteralPath (Join-Path $Tools 'node-download.zip') -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath (Join-Path $Tools 'node-download-error.txt') -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath (Join-Path $Tools 'node-unpack') -Recurse -Force -ErrorAction SilentlyContinue
}

# The Node.js download's stops, through the stop dialog: each removes what this run left (the download and the unpack folder)
# and leaves the setup folder first. Nothing curl, tar or Get-FileHash printed goes into the dialog.
function Stop-NodeDownload([ValidateSet('download', 'certificate', 'proxy', 'script', 'mismatch', 'unchecked', 'unpack', 'no-tools', 'wont-run')][string]$Kind) {
  Remove-NodeLeftovers
  if ($script:InTools) { Pop-Location; $script:InTools = $false }
  $text = switch ($Kind) {
    'download' { "Couldn't download Node.js from nodejs.org. Check your internet connection and $(Get-AgainWords). If it stops here again, ask your IT admin whether nodejs.org is blocked, or ask them to install Node.js $NodeFloor or newer (an LTS version) on this computer." }
    'proxy' { "Couldn't download Node.js from nodejs.org. This computer is set to use a proxy, and the connection through it failed. This is for your IT admin: the proxy may ask for a sign-in, which setup can't give, or it may block nodejs.org. Show them the curl line in the window behind this message. They can also install Node.js $NodeFloor or newer (an LTS version) on this computer." }
    'script' { "Couldn't download Node.js from nodejs.org. This computer finds its proxy through a proxy script, which setup can't read. This is for your IT admin: ask them to put the proxy's address in the HTTPS_PROXY setting for your account. Show them the curl line in the window behind this message. They can also install Node.js $NodeFloor or newer (an LTS version) on this computer." }
    'certificate' { "Couldn't download Node.js from nodejs.org. Windows didn't accept the certificate this network showed for the download. On a company network, this is for your IT admin: show them the curl line above. On any other network, don't download Node.js over it. They can also install Node.js $NodeFloor or newer (an LTS version) on this computer." }
    'mismatch' { "The Node.js download didn't match the checksum nodejs.org published, so setup deleted it without running it. $(Get-AgainWords -Capital) to download it once more. If it stops here again, something on your network changes downloads: ask your IT admin to install Node.js $NodeFloor or newer (an LTS version) on this computer." }
    'unchecked' { "Setup couldn't check the Node.js download against the checksum nodejs.org published, so it kept nothing and ran nothing. Ask your IT admin to install Node.js $NodeFloor or newer (an LTS version) on this computer, then $(Get-AgainWords)." }
    'unpack' { "Couldn't unpack Node.js into the setup folder. Close any other window that uses Mordecai setup, then $(Get-AgainWords). If it stops here again, ask your IT admin to install Node.js $NodeFloor or newer (an LTS version) on this computer." }
    'no-tools' { "This version of Windows has no built-in curl and tar, which setup downloads Node.js with. Ask your IT admin to install Node.js $NodeFloor or newer (an LTS version) on this computer, then $(Get-AgainWords)." }
    'wont-run' { "Node.js was downloaded, but Windows wouldn't run it from your user folder. Installing Node.js for everyone on this computer needs an administrator: ask your IT admin to install Node.js $NodeFloor or newer (an LTS version), then $(Get-AgainWords)." }
  }
  Stop-Setup -FreshStart $text
}

# Asks to download the Node.js downloads.txt pins into the setup folder, then marks the folder, downloads, checks the download against
# the pinned SHA-256, unpacks it and tries it, and puts it first on PATH for this run only. Every step works in the setup folder and
# names its files bare, so nothing on screen shows the user folder's path. $OldMajor: the older Node.js on PATH (0: none);
# $Hex: winget's code when it didn't install Node.js; -NoWinget: the computer has no winget.
function Install-OwnNode([int]$OldMajor, [string]$Hex, [switch]$NoWinget) {
  $said = @()
  if ($env:MORDECAI_DOWNLOADS) { $said += "Setup is using the downloads list named by MORDECAI_DOWNLOADS, not its own." }
  if ($OldMajor -gt 0) { $said += "This computer has Node.js $OldMajor, and Mordecai needs $NodeFloor or newer." }
  if ($Hex) { $said += "Windows couldn't install Node.js (winget ended with code 0x$Hex)." }
  if ($NoWinget) { $said += "Windows can't install Node.js here: winget, the program Windows installs it with, isn't on this computer." }
  Write-Host ''
  foreach ($line in $said) { Write-Host $line }
  # The pin is read, and its version, checksum and file name checked, before anything is fetched.
  $pin = Read-NodePin
  if (-not $pin) { Stop-NodeDownload 'unchecked' }
  $question = "Setup can download Node.js $($pin.Version) from nodejs.org into the setup folder and use it for Mordecai only. That needs no administrator and changes nothing else on this computer."
  if (-not (Confirm-Step ((@($said) + $question) -join "`r`n`r`n") 'Download')) { Stop-Cancelled }
  # Windows' own curl and tar, by full path: Windows 10 before version 1803 has neither.
  if (-not (Test-Path -LiteralPath "$env:SystemRoot\System32\curl.exe") -or -not (Test-Path -LiteralPath "$env:SystemRoot\System32\tar.exe")) { Stop-NodeDownload 'no-tools' }
  New-Item -ItemType Directory -Force -Path $Tools -ErrorAction SilentlyContinue | Out-Null
  # The mark: the uninstaller counts the setup folder as Mordecai's from here on, even if this run stops.
  Write-Setting 'node-version' $pin.Version
  Push-Location -LiteralPath $Tools
  $script:InTools = $true
  Remove-NodeLeftovers
  Write-Step "Downloading Node.js $($pin.Version) from nodejs.org"
  if ($env:MORDECAI_DOWNLOAD_DIR) {
    Copy-Item -LiteralPath (Join-Path $env:MORDECAI_DOWNLOAD_DIR $pin.File) -Destination 'node-download.zip' -Force -ErrorAction SilentlyContinue
    $fetched = $?
  } else {
    # Windows' own curl: -q first, so no personal curl settings file (_curlrc) is read; the certificate and settings variables
    # unset for this call only; HTTPS only, no redirect followed, no certificate or revocation check weakened, a failed HTTP
    # answer a failure, the connect wait and the low-speed limit.
    $kept = @{}
    foreach ($name in 'CURL_CA_BUNDLE', 'SSL_CERT_FILE', 'SSL_CERT_DIR', 'CURL_HOME') { $kept[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
    $env:CURL_CA_BUNDLE = $null
    $env:SSL_CERT_FILE = $null
    $env:SSL_CERT_DIR = $null
    $env:CURL_HOME = $null
    & "$env:SystemRoot\System32\curl.exe" -q --proto =https --fail --show-error --progress-bar --connect-timeout $DownloadConnectWait --speed-limit $DownloadLowSpeed --speed-time $DownloadLowSpeedTime -o node-download.zip "https://nodejs.org/dist/v$($pin.Version)/$($pin.File)"
    $fetched = ($LASTEXITCODE -eq 0)
    $code = $LASTEXITCODE
    foreach ($name in $kept.Keys) { [Environment]::SetEnvironmentVariable($name, $kept[$name], 'Process') }
    # One more try, once, only after curl's certificate exit codes, 35 or 60, or after its connection codes (5, 6, 7, 28, 56:
    # CURL_NETWORK_CODES in setup-check.mjs) on a computer set to use a proxy the first try didn't use (the one rule;
    # tests/lint/installer-network.mjs holds it). Either reads that proxy first (Read-ComputerProxy), so the retry turns on all it can.
    $reading = if ($code -in 35, 60, 5, 6, 7, 28, 56) { Read-ComputerProxy } else { @{ Kind = 'none'; Address = '' } }
    $differs = ($reading.Kind -eq 'proxy') -and (Test-ProxyDiffers $reading.Address)
    $through = if ($differs) { $reading.Address } else { '' }
    if ($code -in 35, 60 -or ($differs -and $code -in 5, 6, 7, 28, 56)) { $code = Invoke-NodeDownloadRetry $pin $code $through; $fetched = ($code -eq 0) }
  }
  if (-not $fetched -or -not (Test-Path -LiteralPath 'node-download.zip' -PathType Leaf)) {
    # The stops in the setup Module's order (stopChoice): a download that couldn't connect is the proxy stop when the run had a proxy of
    # its own, and the script stop when the computer finds its proxy through a script. Every other code keeps #320's words.
    if (-not $env:MORDECAI_DOWNLOAD_DIR -and $code -in 5, 6, 7, 28, 56) {
      if ($env:HTTPS_PROXY -or $env:ALL_PROXY) { Stop-NodeDownload 'proxy' }
      if ($reading.Kind -eq 'script') { Stop-NodeDownload 'script' }
    }
    Stop-NodeDownload 'download'
  }
  Write-Step "Checking the download against the checksum nodejs.org published"
  # The hash, lowercased, must itself be 64 hex characters before the two are compared: a hash that couldn't be worked out and a
  # missing pin are never two empty values that match.
  $got = "$((Get-FileHash -LiteralPath 'node-download.zip' -Algorithm SHA256 -ErrorAction SilentlyContinue).Hash)".ToLowerInvariant()
  if ($got -cnotmatch '^[0-9a-f]{64}$') { Stop-NodeDownload 'unchecked' }
  if ($got -cne $pin.Hash) { Stop-NodeDownload 'mismatch' }
  Write-Step "Unpacking Node.js into the setup folder"
  New-Item -ItemType Directory -Force -Path 'node-unpack' -ErrorAction SilentlyContinue | Out-Null
  & "$env:SystemRoot\System32\tar.exe" -xf node-download.zip -C node-unpack --strip-components=1 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0) { Stop-NodeDownload 'unpack' }
  # The unpacked Node.js must run and report exactly the pinned version before setup uses it.
  $v = ''
  try { $v = "$(& '.\node-unpack\node.exe' --version 2>$null)".Trim() } catch { $v = '' }
  if ($v -cne "v$($pin.Version)") { Stop-NodeDownload 'wont-run' }
  Remove-Item -LiteralPath 'node' -Recurse -Force -ErrorAction SilentlyContinue
  if (Test-Path -LiteralPath 'node') { Stop-NodeDownload 'unpack' }
  Rename-Item -LiteralPath 'node-unpack' -NewName 'node' -ErrorAction SilentlyContinue
  if (-not (Test-Path -LiteralPath 'node\node.exe' -PathType Leaf)) { Stop-NodeDownload 'unpack' }
  Remove-Item -LiteralPath 'node-download.zip' -Force -ErrorAction SilentlyContinue
  Pop-Location
  $script:InTools = $false
  # First on PATH for this run only: the rest of setup, npm and Microsoft's setup tool use it. Nothing is saved.
  $env:Path = (Join-Path $Tools 'node') + ';' + $env:Path
  Write-Host ''
  Write-Host "Node.js $($pin.Version) is ready in the setup folder. Setup uses it for Mordecai only."
}

# The Node.js download's one more try (#343, #384), as Get-Mordecai.cmd's: after the first call ended with curl's certificate exit
# code $FirstCode (35 or 60), or with a connection code on a computer set to use a proxy the first try didn't use ($ProxyAddress, the
# reader's <host>:<port>; '' for none), the same call with --ssl-revoke-best-effort, which accepts a certificate whose list of withdrawn
# certificates can't be reached, as the browser does, and still refuses a withdrawn one, and with -x through that proxy. When curl is
# older than 7.70 and refuses the option (2) through the proxy, the same call runs without it. Silent but for curl's error, which the
# window shows. Returns the retry's exit code (0: the download worked); stops with the certificate stop when the retry ended with 60, or
# with 35 and curl's line names a certificate, or with 2 (curl older than 7.70 refused the option) after a first try that ended with 60;
# then with the proxy stop when the retry went through the proxy and still couldn't get through (the proxy refused or asked for a
# sign-in: curl 8 with --fail ends that with 22, older curl with 56; or couldn't be reached). The installer lint holds these codes and
# names to CERTIFICATE_STOP_CODES and CERTIFICATE_STOP_NAMES (tests/lint/installer-network.mjs), and the proxy stop's codes to
# CURL_PROXY_STOP_CODES (setup-check.mjs). After a retry through the proxy worked,
# the hand-on: the rest of this run (npm, Microsoft's setup tool and Git) uses that proxy from its first try, as after Get-Mordecai.cmd's:
# HTTPS_PROXY, HTTP_PROXY, NO_PROXY (the run's own, with loopback added) and NODE_USE_ENV_PROXY, in this process only; nothing is saved.
# The same narrower NO_PROXY rule as the route without PowerShell, on purpose: no computer's leave-out list, which a later npm, setup
# tool or Git failure gets from the setup Module's leave-out retry (LEAVE_OUT_LINE).
# Runs in the setup folder, with curl's certificate and settings variables unset for the call alone. --ssl-revoke-best-effort and -x are
# written nowhere else in this file (tests/lint/installer-network.mjs).
function Invoke-NodeDownloadRetry($Pin, [int]$FirstCode, [string]$ProxyAddress) {
  if ($FirstCode -in 35, 60) {
    Write-Host "Windows didn't accept the certificate for this download. Trying once more the way your browser does: a certificate whose list of withdrawn certificates can't be reached is accepted, and a withdrawn one is still refused."
    if ($ProxyAddress) { Write-Host "It also goes through the proxy this computer is set to use, as your browser does." }
  } else {
    Write-Host "Windows couldn't connect to nodejs.org directly. This computer is set to use a proxy, as your browser does, so setup tries once more through it, and uses it for the rest of this run."
  }
  $kept = @{}
  foreach ($name in 'CURL_CA_BUNDLE', 'SSL_CERT_FILE', 'SSL_CERT_DIR', 'CURL_HOME') { $kept[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
  $env:CURL_CA_BUNDLE = $null
  $env:SSL_CERT_FILE = $null
  $env:SSL_CERT_DIR = $null
  $env:CURL_HOME = $null
  if ($ProxyAddress) {
    & "$env:SystemRoot\System32\curl.exe" -q --proto =https --fail --silent --show-error -x "http://$ProxyAddress" --ssl-revoke-best-effort --connect-timeout $DownloadConnectWait --speed-limit $DownloadLowSpeed --speed-time $DownloadLowSpeedTime --stderr node-download-error.txt -o node-download.zip "https://nodejs.org/dist/v$($Pin.Version)/$($Pin.File)"
    $code = $LASTEXITCODE
    if ($code -eq 2) {
      & "$env:SystemRoot\System32\curl.exe" -q --proto =https --fail --silent --show-error -x "http://$ProxyAddress" --connect-timeout $DownloadConnectWait --speed-limit $DownloadLowSpeed --speed-time $DownloadLowSpeedTime --stderr node-download-error.txt -o node-download.zip "https://nodejs.org/dist/v$($Pin.Version)/$($Pin.File)"
      $code = $LASTEXITCODE
    }
  } else {
    & "$env:SystemRoot\System32\curl.exe" -q --proto =https --fail --silent --show-error --ssl-revoke-best-effort --connect-timeout $DownloadConnectWait --speed-limit $DownloadLowSpeed --speed-time $DownloadLowSpeedTime --stderr node-download-error.txt -o node-download.zip "https://nodejs.org/dist/v$($Pin.Version)/$($Pin.File)"
    $code = $LASTEXITCODE
  }
  foreach ($name in $kept.Keys) { [Environment]::SetEnvironmentVariable($name, $kept[$name], 'Process') }
  # curl's own error lines, as it wrote them (--stderr: PowerShell would wrap each line it reads from the error stream).
  $said = @(Get-Content -LiteralPath 'node-download-error.txt' -ErrorAction SilentlyContinue)
  Remove-Item -LiteralPath 'node-download-error.txt' -Force -ErrorAction SilentlyContinue
  foreach ($line in $said) { Write-Host $line }
  if ($code -eq 0) {
    if ($ProxyAddress) {
      $env:HTTPS_PROXY = "http://$ProxyAddress"
      $env:HTTP_PROXY = "http://$ProxyAddress"
      $env:NO_PROXY = if ($env:NO_PROXY) { "$($env:NO_PROXY),localhost,127.0.0.1,::1" } else { 'localhost,127.0.0.1,::1' }
      $env:NODE_USE_ENV_PROXY = '1'
    }
    return 0
  }
  $named = ($said -join "`n") -match 'CRYPT_E_|SEC_E_UNTRUSTED_ROOT|SEC_E_CERT|CERT_E_|certificate'
  if ($code -eq 60 -or ($code -eq 35 -and $named) -or ($code -eq 2 -and $FirstCode -eq 60)) { Stop-NodeDownload 'certificate' }
  if ($ProxyAddress -and $code -in 5, 6, 7, 22, 28, 35, 52, 56) { Stop-NodeDownload 'proxy' }
  return $code
}

# The proxy this computer is set to use, read only after the Node.js download failed: proxy-reader.cmd beside this file (Get-Mordecai.cmd's
# reader byte for byte, which runs before Node.js exists), through cmd from its own folder. @{ Kind = proxy, script or none; Address =
# <host>:<port> with proxy }. Its answer is checked again here: anything else is none.
function Read-ComputerProxy {
  $said = ''
  Push-Location -LiteralPath $PSScriptRoot
  try { $said = "$(& cmd.exe /d /c '.\proxy-reader.cmd /print' 2>$null)".Trim() } catch { $said = '' } finally { Pop-Location }
  if ($said -match '^proxy ([A-Za-z0-9.-]+:[0-9]{1,5})$') { return @{ Kind = 'proxy'; Address = $Matches[1] } }
  if ($said -ceq 'script') { return @{ Kind = 'script'; Address = '' } }
  return @{ Kind = 'none'; Address = '' }
}

# Whether the computer's proxy ($Address, <host>:<port>) differs from the one the failed try used: curl uses HTTPS_PROXY, or else
# ALL_PROXY (as Get-Mordecai.cmd's :proxy_differs: the same address, with http:// and a closing / or without, in any case). One with
# a user name never matches, so the retry goes through the computer's proxy with no password.
function Test-ProxyDiffers([string]$Address) {
  $run = if ($env:HTTPS_PROXY) { $env:HTTPS_PROXY } else { $env:ALL_PROXY }
  if (-not $run) { return $true }
  return -not ($run -in $Address, "http://$Address", "http://$Address/")
}

# ---- 1. Welcome ----

$welcome = "This sets up your own copy of Mordecai in your organization's Microsoft 365. It takes about 15 minutes.`r`n`r`n" +
  "Before you start, your IT admin needs to have:`r`n" +
  "  - turned on Copilot Managed Runtime for your organization`r`n" +
  "  - allowed the Microsoft connectors Mordecai uses: OneDrive for Business, Excel Online (Business), Microsoft Forms, Office 365 Outlook, SharePoint and Office 365 Users`r`n" +
  $(if ($WantGestalt) { "  - allowed Microsoft Copilot Studio too, for your organization's own Gestalt (if Microsoft refuses it, setup goes on and Ask Gestalt stays off)`r`n" } else { '' }) +
  "`r`nYou need your Microsoft 365 work or school account. A browser opens when it's time to sign in."
if ($Update) {
  $v = if ($AppVersion) { " $AppVersion" } else { '' }
  $welcome = "Publish Mordecai$($v)?`r`n`r`nEveryone in your organization who uses Mordecai gets this version the next time they open it. It takes a few minutes."
  if (-not (Confirm-Step $welcome 'Update')) { Stop-Cancelled }
} else {
  if (-not (Confirm-Step $welcome 'Start')) { Stop-Cancelled }
}

# ---- 2. Tools: Git and Node.js ----

# 32-bit Windows: Node.js comes only for 64-bit Windows, so with no Node.js at or above the floor on PATH setup stops here, before
# any winget request. The installer lint holds this check before the Git step, and its sentence the same as install-windows.cmd's.
if ($Chip -eq 'x86' -and (Get-NodeMajor) -lt $NodeFloor) { Stop-Setup -FreshStart "Mordecai can't be set up on this computer: it runs 32-bit Windows, and Node.js $NodeFloor, which Mordecai needs, comes only for 64-bit Windows. Set Mordecai up on a 64-bit Windows computer or a Mac." }

Write-Step 'Checking for Git'
if (-not (Test-Command 'git')) {
  Install-Program 'Git' 'Git.Git' 'https://git-scm.com/download/win'
  if ($WingetHex) { Stop-Setup -FreshStart "Windows couldn't install Git (winget ended with code 0x$WingetHex). Install Git for Windows yourself from git-scm.com, or ask your IT admin to install it, then $(Get-AgainWords)." }
  if (-not (Test-Command 'git')) { Stop-Setup "Git was installed, but this window cannot find it yet. Close this window and $(Get-AgainWords)." }
}

Write-Step 'Checking for Node.js'
$nodeMajor = Get-NodeMajor
if ($nodeMajor -lt $NodeFloor) {
  # Setup's own Node.js, from an earlier run's download, is used first; then winget; where winget isn't there or Node.js didn't go
  # in, the download question (in place of Node.js's download page: its installer needs an administrator).
  $ownNode = Get-OwnNode
  if ($ownNode) {
    $env:Path = (Join-Path $Tools 'node') + ';' + $env:Path
    Write-Host "Using Node.js $ownNode from the setup folder, where setup put it earlier."
  } elseif (-not (Test-Command 'winget')) {
    Install-OwnNode -OldMajor $nodeMajor -NoWinget
  } else {
    Install-Program "Node.js (version $NodeFloor or newer)" 'OpenJS.NodeJS.LTS' 'https://nodejs.org/en/download' "`r`n`r`nIf Windows asks for an administrator's name and password and you don't have them, click No: setup then offers another way."
    if ($WingetHex) { Install-OwnNode -OldMajor $nodeMajor -Hex $WingetHex }
    elseif ((Get-NodeMajor) -lt $NodeFloor) { Stop-Setup "Node.js $NodeFloor or newer was not found. Close this window and $(Get-AgainWords). If it still stops here, install the LTS version from nodejs.org." }
  }
}

# Node.js works from here on: the stops after this ask the setup Module for the re-run words (Get-AgainWords).
$NodeReady = $true

# The app folder's path (setup-check.mjs folder-stop, spec #304): where the build can't work (an &, a ^ or a ; in the path, or a network
# share) or the setup tool can't start (those characters in the setup folder's path), setup stops here, before it installs anything for
# the app and before every npm call, saying whose move it is and where to move the Mordecai folder. Nothing is shown when the path is
# fine. Only exit code 3 with words in the file stops: any other result (the check couldn't run) goes on as today. The words come
# through a file, so an accent and an & survive; node gets the paths as arguments, with no cmd between.
$FolderStop = ''
try {
  $FolderWords = [IO.Path]::GetTempFileName()
  & node $SetupCheck folder-stop $FolderWords $AppDir $Tools $env:USERPROFILE $env:SystemDrive *> $null
  if ($LASTEXITCODE -eq 3) { $FolderStop = ([IO.File]::ReadAllText($FolderWords, (New-Object Text.UTF8Encoding $false))).Trim() }
} catch { $FolderStop = '' } finally { if ($FolderWords) { Remove-Item -LiteralPath $FolderWords -Force -ErrorAction SilentlyContinue } }
if ($FolderStop) { Stop-Setup -FreshStart $FolderStop }

# Git Credential Manager, checked the setup tool's way (setup-check.mjs gcm-state; spec #369): the tool won't register the app without
# it, so a computer whose Git doesn't use it, or where Windows won't start it, stops here, before the setup tool and the sign-in. Windows
# never downloads it and never sets a helper. Nothing is shown when it is ready, and a check that couldn't run goes on as today (the
# tool's own check still stands behind it).
$gcmKind = Read-GcmState
if ($gcmKind -and $gcmKind -ne 'ready') {
  $gcmStop = Read-SetupCheck gcm-stop windows $gcmKind
  if ($LASTEXITCODE -ne 0 -or -not $gcmStop) { $gcmStop = "Setup couldn't finish getting ready to sign in. Please open an issue on Mordecai's GitHub page with the text in the black window." }
  Stop-Setup $gcmStop
}

# This computer already published Mordecai (setup-check.mjs earlier-publish; spec #344, #347): a run about to register, where the setup
# folder records an earlier publish, asks first, before the setup tool is fetched, so stopping changes nothing here or in Microsoft 365.
# The Module gives each answer as "<act><tab><answer>" a line each (its earlierPublishAct: put-back, stop or go-on), a blank line, then the
# text; this dialog shows the answers and acts on the chosen line's act, so the rule stays in the Module: go-on goes on, and stop, Cancel or
# a closed dialog stops. With put-back (#348: this folder's own ms.config.json is in its Git history) that answer puts the file back
# (setup-check.mjs put-back), and the run reads the update rule again and goes on as an update. No question, or a check that couldn't run,
# goes on as today. $SecondApp: the Manager chose to make a second app, so the new computer's list below is never read (#349).
$SecondApp = $false
$earlier = Read-SetupCheck earlier-publish $Tools $AppDir $OriginalAppId ps
if ($LASTEXITCODE -eq 0 -and $earlier) {
  $earlierParts = $earlier -split '\r?\n\r?\n', 2
  $earlierLines = @($earlierParts[0] -split '\r?\n')
  $earlierActs = @($earlierLines | ForEach-Object { ($_ -split "`t", 2)[0] })
  $earlierAnswers = @($earlierLines | ForEach-Object { ($_ -split "`t", 2)[-1] })
  $chosen = Read-Choice ($earlierParts[1] -replace '\r?\n', "`r`n") $earlierAnswers
  $at = if ($null -eq $chosen) { -1 } else { [array]::IndexOf($earlierAnswers, $chosen) }
  $act = if ($at -ge 0) { $earlierActs[$at] } else { 'stop' }
  if ($act -eq 'put-back') {
    # Node.js ran the question a moment ago, so put-back prints its own stop; the fallback is only for a run that printed nothing.
    $putBack = "$(Read-SetupCheck put-back $AppDir $OriginalAppId)".Trim()
    if ($LASTEXITCODE -ne 0 -or -not $putBack) { Stop-Setup $(if ($putBack) { $putBack } else { "Setup couldn't put back this folder's own ms.config.json." }) }
    Write-Host $putBack
    $Update = Test-Update
  } elseif ($act -ne 'go-on') { Stop-Cancelled }
  else { $SecondApp = $true }
}

Write-Step "Getting Microsoft's setup tool"
# The tool already in the setup folder must be the one this version needs, with every part it uses at the versions in
# scripts\install\cli\package-lock.json (all old enough for a company package feed): a different one (an earlier Mordecai
# installed the tool under Microsoft's earlier name, or other versions of its parts) is removed, the lock is copied in and
# npm ci installs exactly that. MORDECAI_CLI_PACKAGE names another tool, installed as it is without the lock.
# (Always an array, so that the splat below passes the folder as one argument, or none.)
$CliLock = @(if (-not $env:MORDECAI_CLI_PACKAGE) { Join-Path $PSScriptRoot 'cli' })
& node $SetupCheck tool $Tools $CliPackage @CliLock
$toolCheck = $LASTEXITCODE
# With the lock handed over, a tool that asks for the unlocked install (1) is a check that failed to run: stop, never install the
# tool's newest parts without the lock.
if ($toolCheck -eq 1 -and $CliLock.Count) { $toolCheck = 4 }
if ($toolCheck -eq 2) { Stop-Setup "Couldn't replace Microsoft's setup tool in $Tools. Close any other window that uses it, then $(Get-AgainWords)." }
if ($toolCheck -eq 1) {
  New-Item -ItemType Directory -Force -Path $Tools | Out-Null
  Invoke-Npm tool install --prefix $Tools $CliPackage --no-fund --no-audit
  if ($LASTEXITCODE -ne 0) { Stop-Setup $NpmStop }
} elseif ($toolCheck -eq 3) {
  Invoke-Npm tool ci --prefix $Tools --no-fund --no-audit --ignore-scripts
  if ($LASTEXITCODE -ne 0) { Stop-Setup $NpmStop }
} elseif ($toolCheck -ne 0) {
  Stop-Setup -FreshStart ("This copy of Mordecai can't install Microsoft's setup tool: the list of the tool's parts in scripts\install\cli is missing or was changed. The black window says what is wrong.`r`n`r`n" +
    'Download the newest Get-Mordecai.cmd and double-click it.')
}
Invoke-Ms --version
if ($LASTEXITCODE -ne 0) {
  # Windows' own refusal is for the IT admin and isn't "Microsoft said:": the Module's stop, with this dialog's line breaks.
  $blocked = Get-BlockedStop
  if ($blocked) { Stop-Setup ($blocked -replace "`r?`n", "`r`n") }
  Stop-Setup (Get-MsStop "Microsoft's setup tool didn't start." '') -Said $MsSaid
}
# An explicit answer is remembered as soon as it is decided, so a run that stops later (sign-in, a blocked required connector,
# a cancel) and is run again still tries Copilot Studio. The default answer is written once the connectors are done.
if ("$($env:MORDECAI_GESTALT)".Trim()) {
  New-Item -ItemType Directory -Force -Path $Tools | Out-Null
  Write-Setting 'gestalt' $(if ($WantGestalt) { 'yes' } else { 'no' })
}

# ---- 3. Sign in ----

Write-Step 'Signing in to Microsoft 365'
# The sign-in: the words before the browser opens, then the tool's own sign-in. A failed one stops with the sign-in stop.
function Invoke-SignIn {
  Show-Info 'Next, a browser opens. Sign in with your Microsoft 365 work or school account, and leave the browser tab open until it says "You can close this window now". Then come back here.'
  Invoke-Ms auth login
  if ($LASTEXITCODE -ne 0) {
    $signInStop = Get-SignInStop "Sign-in didn't finish."
    if ($signInStop) { Stop-Setup $signInStop }
    Stop-Setup "Sign-in didn't finish." -Said $MsSaid
  }
}
# The question before registering (spec #354, ticket #356), in setup-check.mjs's words (account-words <kind> [<account>]): its
# paragraphs one a line, an empty line, then its options. Returns @{ Question = the paragraphs as a dialog shows them; Options }, or
# $null when the Module can't say them (the question is then not asked, as before).
function Get-AccountWords([string]$Kind, [string]$Name = '') {
  $text = Read-SetupCheck account-words $Kind $Name
  if ($LASTEXITCODE -ne 0 -or -not $text.Trim()) { return $null }
  $parts = @($text -split "`r?`n`r?`n", 2)
  return @{ Question = (@($parts[0] -split "`r?`n") -join "`r`n`r`n"); Options = @(if ($parts.Count -gt 1) { $parts[1] -split "`r?`n" | Where-Object { $_ } }) }
}

# Microsoft's cmr-cli 1.1.0 answers "auth status" with exit code 0 whether or not anyone is signed in, and says which
# in its --json text (setup-check.mjs auth reads it). A tool that exits 1 when signed out still counts as signed out.
$authText = Invoke-Ms -Read auth status --json
$authExit = $LASTEXITCODE
$authText | & node $SetupCheck auth
if ($authExit -ne 0 -or $LASTEXITCODE -eq 1) {
  Invoke-SignIn
  $authText = Invoke-Ms -Read auth status --json
} elseif (-not (Test-Path 'ms.config.json') -or (Select-String -Path 'ms.config.json' -SimpleMatch $OriginalAppId -Quiet)) {
  # The tool already holds an account this run didn't sign in, and this copy isn't registered as the Manager's own yet (the test
  # registering uses below): setup shows the account before registering with it, so a wrong one can be changed here. An update and
  # a rerun after registering never ask. setup-check.mjs account: 0 prints the name, 3 is several accounts with none chosen, and
  # anything else is an account setup can't name.
  $held = "$($authText | & node $SetupCheck account)".Trim()
  $kind = switch ($LASTEXITCODE) { 0 { 'named' } 3 { 'several' } default { 'unnamed' } }
  $words = Get-AccountWords $kind $held
  if ($words) {
    if ($kind -eq 'several') { $useOther = Confirm-Step $words.Question 'Sign in again' }
    else {
      $choice = Read-Choice $words.Question $words.Options
      if ($null -eq $choice) { Stop-Cancelled }
      $useOther = $choice -eq $words.Options[1]
    }
    if (-not $useOther -and $kind -eq 'several') { Stop-Cancelled }
    if ($useOther) {
      # The tool signs out every account it holds (it takes no account): then the new sign-in is the one it uses. A sign-out that
      # failed says so in the window and goes on, because the tool makes a new sign-in the active account.
      Write-Step "Signing every account out of Microsoft's setup tool"
      Invoke-Ms auth logout
      if ($LASTEXITCODE -ne 0) { $failed = Get-AccountWords 'logout-failed'; if ($failed) { Write-Host $failed.Question } }
      Invoke-SignIn
      $authText = Invoke-Ms -Read auth status --json
    }
  }
}
# The account the words before the upload name, so Git's own sign-in uses the same one: the account the tool reports as active
# (setup-check.mjs account; read once more after a sign-in). Empty when it names none, and the words say which account to use.
$Account = "$($authText | & node $SetupCheck account)".Trim()
if ($LASTEXITCODE -ne 0) { $Account = '' }

# ---- 4. Register the app as yours ----

if ((Test-Path 'ms.config.json') -and (Select-String -Path 'ms.config.json' -SimpleMatch $OriginalAppId -Quiet)) {
  Remove-Item 'ms.config.json'   # the original author's registration; registering below writes this copy's own
}

if (-not (Test-Path '.git')) {
  Write-Step 'Preparing this folder'
  & git init -q -b main
  if ($LASTEXITCODE -ne 0) {
    # A Git before 2.28 refuses -b: then the stop names the version found and the one Mordecai needs (setup-check.mjs git-floor).
    # Anything else, a failure of that check included, keeps the plain words. That stop already ends "then run setup again", so it
    # takes no second re-run line (-FreshStart); the Module ends it with the entry's way in.
    $tooOld = "$(& git --version 2>$null | & node $SetupCheck git-floor windows "$($env:MORDECAI_ENTRY)" $AppDir)".Trim()
    if ($LASTEXITCODE -eq 0 -and $tooOld) {
      Stop-Setup -FreshStart $tooOld
    }
    Stop-Setup "Couldn't prepare this folder with Git."
  }
}
# Setup's commits need a name: a folder whose Git settings have none gets setup's own (this folder's settings, never the computer's).
function Set-GitIdentity {
  if (-not (& git config user.email)) {
    & git config user.name 'Mordecai setup'
    & git config user.email 'mordecai-setup@users.noreply.localhost'
  }
}
Set-GitIdentity
Save-ToGit 'Mordecai as downloaded'

if (-not (Test-Path 'ms.config.json')) {
  $name = Read-Answer 'What should the app be called? People see this name when they open it.' 'Mordecai'
  if ($null -eq $name) { Stop-Cancelled }
  if (-not $name) { $name = 'Mordecai' }
  $envId = Read-Answer "Did your IT admin give you an environment ID for Mordecai? Paste it here.`r`n`r`nIf not, leave this empty: Mordecai goes in your own developer environment." ''
  if ($null -eq $envId) { Stop-Cancelled }
  $envId = $envId -replace '\s', ''

  # A new computer, or a second publisher (spec #344, #349): with no earlier publish recorded (and not after Make a second app), setup
  # asks Microsoft which apps this account can update in that environment, before it registers. The Module reads the list and words
  # everything (setup-check.mjs app-list, download-words, download-stop, adopt); this shell shows it and acts on the chosen answer's
  # position. A failed or slow list is one line and registering goes on; no app asks nothing; the first answer registers as today.
  # On a pick: the words before the download, the download into an empty folder in the temporary folder, then adopt, which lays this
  # release over the download and writes its ms.config.json last. The rest of the run is then an update ($Update) of that app.
  if (-not $SecondApp) {
    $listed = if ($envId) { Invoke-Ms -List app list --json --permission edit --environment-id "$envId" } else { Invoke-Ms -List app list --json --permission edit }
    $listCode = $LASTEXITCODE
    $listParts = @("$listed" -split '\r?\n\r?\n', 3)
    if ($listCode -eq 3 -and "$listed".Trim()) { Write-Host ''; Write-Host "$listed".Trim() -ForegroundColor Yellow }
    elseif ($listCode -eq 0 -and $listParts.Count -eq 3) {
      $listAnswers = @($listParts[0] -split '\r?\n')
      $listApps = @($listParts[1] -split '\r?\n')
      if ($listAnswers.Count -eq $listApps.Count + 1) {
        $chosen = Read-Choice ($listParts[2] -replace '\r?\n', "`r`n") $listAnswers
        if ($null -eq $chosen) { Stop-Cancelled }
        $at = [array]::IndexOf($listAnswers, $chosen)
        if ($at -gt 0) {
          $pickedId, $pickedName = $listApps[$at - 1] -split ' ', 2
          $wordsBefore = Read-SetupCheck download-words ps $pickedName $Account
          if ($LASTEXITCODE -eq 0 -and $wordsBefore) { Write-Host ''; Write-Host $wordsBefore; Show-Info $wordsBefore }
          Write-Step "Downloading $pickedName from Microsoft"
          $Download = Join-Path ([IO.Path]::GetTempPath()) ('mordecai-download-' + [guid]::NewGuid().ToString('N'))
          New-Item -ItemType Directory -Force -Path $Download | Out-Null
          if ($envId) { Invoke-Ms app clone --app "$pickedId" --environment-id "$envId" "$Download" } else { Invoke-Ms app clone --app "$pickedId" "$Download" }
          if ($LASTEXITCODE -ne 0) {
            # The Module's stop, with "Microsoft said:" and the tool's line; it removes the download folder. Through a file, as Get-ModuleStop's.
            $saidFile = [IO.Path]::GetTempFileName()
            [IO.File]::WriteAllText($saidFile, $MsErrorText, (New-Object Text.UTF8Encoding $false))
            $downloadStop = Read-SetupCheck -InFile $saidFile download-stop ps $pickedName $Download
            $stopCode = $LASTEXITCODE
            Remove-Item -LiteralPath $saidFile -Force -ErrorAction SilentlyContinue
            Remove-Item -LiteralPath $Download -Recurse -Force -ErrorAction SilentlyContinue
            if ($stopCode -eq 0 -and $downloadStop) { Stop-Setup -FreshStart ($downloadStop -replace '\r?\n', "`r`n") }
            # Only when Node.js printed nothing: the Module's first sentence, and this route's re-run line (the Mac's fallback ends the same way).
            Stop-Setup "Couldn't download $pickedName from Microsoft." -Said $MsSaid
          }
          # Exit 0: adopted. Exit 3: the Module's stop (not a copy of Mordecai, or a file it couldn't write). The download folder goes either way.
          $adoptStop = Read-SetupCheck adopt ps $Download $AppDir $pickedName
          $adoptCode = $LASTEXITCODE
          Remove-Item -LiteralPath $Download -Recurse -Force -ErrorAction SilentlyContinue
          if ($adoptCode -eq 3 -and $adoptStop) { Stop-Setup -FreshStart ($adoptStop -replace '\r?\n', "`r`n") }
          if ($adoptCode -ne 0) { Stop-Setup "Setup couldn't put $pickedName's files into this folder." }
          # The download's Git history came without this folder's Git settings: setup's commits still need a name.
          Set-GitIdentity
          $Update = $true
        }
      }
    }
  }

  if (-not $Update) {
    Write-Step "Registering $name in your Microsoft 365"
    if ($envId) {
      Invoke-Ms app init --display-name "$name" --repo native --environment-id "$envId"
      if ($LASTEXITCODE -ne 0) {
        $registerStop = Get-RegisterStop 'with-id' "Microsoft didn't register the app."
        if ($registerStop) { Stop-Setup $registerStop }
        Stop-Setup "Microsoft didn't register the app." -Said $MsSaid
      }
    } else {
      Invoke-Ms app init --display-name "$name" --repo native
      if ($LASTEXITCODE -ne 0) {
        $registerStop = Get-RegisterStop 'no-id' "Microsoft didn't register the app."
        if ($registerStop) { Stop-Setup $registerStop }
        Stop-Setup "Microsoft didn't register the app." -Said $MsSaid
      }
    }
  }
}

# ---- 5. Connectors ----

$config = if (Test-Path 'ms.config.json') { Get-Content 'ms.config.json' -Raw } else { '' }
# The connectors this copy already holds when the run begins, by the loop's own test and read before it adds any: an update connects one
# of them once more when an action Mordecai calls is still left out of it (below).
$held = @(foreach ($c in ($Connectors + $GestaltConnector)) { if ($config -match ('"(shared_)?' + $c + '"')) { $c } })
$toConnect = [Collections.Generic.List[string]]::new()
foreach ($c in $Connectors) { if ($held -notcontains $c) { $toConnect.Add($c) } }
# Last, so a refusal never holds back a required connector. A connection a copy already has is never removed.
if ($WantGestalt -and $held -notcontains $GestaltConnector) { $toConnect.Add($GestaltConnector) }
$GestaltOff = $false
$GestaltSaid = ''
if ($toConnect.Count -gt 0) {
  $connecting = if ($toConnect.Count -gt 1) { "$($toConnect.Count) Microsoft services, one at a time" } elseif ($toConnect[0] -eq $GestaltConnector) { 'Microsoft Copilot Studio' } else { '1 Microsoft service' }
  Show-Info ("Next, Mordecai connects to $connecting.`r`n`r`n" +
    'For each one, the black window asks which connection to use. Use the arrow keys and Enter to choose a new connection (or your existing one, if it lists one). If a browser opens, sign in there.')
  foreach ($c in $toConnect) {
    Write-Step "Connecting $c"
    Invoke-Ms app add data-source --connector "shared_$c" --as action
    if ($LASTEXITCODE -eq 0) { continue }
    if ($c -eq $GestaltConnector) {
      # Optional: Microsoft's default allowed list leaves Copilot Studio out. Everything else works without it.
      $GestaltOff = $true
      $GestaltSaid = $MsSaid
      Write-Host "Ask Gestalt is off: Microsoft didn't connect Microsoft Copilot Studio (your organization may not allow it). Mordecai works fully without it, so setup goes on." -ForegroundColor Yellow
      continue
    }
    # The connector sentence, then the account sentence that names the account the app was registered with (setup-check.mjs account-tail, #359).
    $accountTail = "$(Read-SetupCheck account-tail connect $Account)".Trim()
    if ($LASTEXITCODE -ne 0) { $accountTail = '' }
    Stop-Setup ((Get-MsStop "Couldn't connect $c." "If the message says it's blocked by policy, ask your IT admin to allow that connector.") + $(if ($accountTail) { " $accountTail" })) -Said $MsSaid
  }
}
# Remembered, so an update asks for the same: yes tries Copilot Studio again (once Microsoft allows it, it connects).
New-Item -ItemType Directory -Force -Path $Tools | Out-Null
Write-Setting 'gestalt' $(if ($WantGestalt) { 'yes' } else { 'no' })
# An update connects a held connector once more when the connector code still lacks an action Mordecai calls (a data policy left it out),
# in case IT has allowed it since (setup-check.mjs actions-connectors names the connectors, actions-again and actions-again-failed say
# the words). Once per connector per run, with the call the loop above uses; a first install, and one run again after it stopped, never
# get here ($Update is false: the policy has not changed). Before each call the registration and the connector code are copied into the
# setup folder, so a failed call puts them back as they were before that call (not as downloaded: a connector this run just added
# stays) and goes on.
if ($Update -and $held.Count -gt 0) {
  $holes = @(& node $SetupCheck actions-connectors $AppDir @held)
  if ($LASTEXITCODE -eq 1) {
    foreach ($again in $holes) {
      $again = "$again".Trim()
      if (-not $again) { continue }
      Write-Step "Connecting $again again"
      Write-Host (& node $SetupCheck actions-again $again)
      $copy = Join-Path $Tools 'before-again'
      $copied = $false
      try {
        Remove-Item -Recurse -Force $copy -ErrorAction SilentlyContinue
        New-Item -ItemType Directory -Force -Path $copy | Out-Null
        Copy-Item -LiteralPath 'ms.config.json' -Destination $copy -ErrorAction Stop
        Copy-Item -LiteralPath 'generated' -Destination $copy -Recurse -ErrorAction Stop
        $copied = $true
      } catch { }
      Invoke-Ms app add data-source --connector "shared_$again" --as action
      if ($LASTEXITCODE -ne 0) {
        if ($copied) {
          Remove-Item -Recurse -Force 'generated'
          Copy-Item -LiteralPath (Join-Path $copy 'generated') -Destination 'generated' -Recurse
          Copy-Item -LiteralPath (Join-Path $copy 'ms.config.json') -Destination 'ms.config.json' -Force
        }
        Write-Host (& node $SetupCheck actions-again-failed $again)
      }
      Remove-Item -Recurse -Force $copy -ErrorAction SilentlyContinue
    }
  }
}

# Does the connector code still hold every action Mordecai calls? A data policy can leave single actions out of it while the tool exits 0
# (setup-check.mjs actions says the words; this shell holds none of them). They show here in yellow and again in the closing message. Exit 1
# with nothing printed (a crash of Node.js) has nothing to say; exit 2 is one line for this window only; a missing action never stops setup.
$ActionsSaid = ''
$said = @(& node $SetupCheck actions $AppDir)
$actionsExit = $LASTEXITCODE
$saidLines = @(foreach ($line in $said) { if ("$line".Trim()) { "$line".Trim() } })
if ($saidLines.Count -gt 0 -and ($actionsExit -eq 1 -or $actionsExit -eq 2)) {
  foreach ($line in $saidLines) { Write-Host $line -ForegroundColor Yellow }
  if ($actionsExit -eq 1) { $ActionsSaid = $saidLines -join "`r`n" }
}

# ---- 6. Build and publish ----

Write-Step 'Building the app (a few minutes)'
# The connector code in generated must be written for the SDK in package.json. Code an earlier Mordecai
# connected imports the SDK under Microsoft's earlier name: setup-check converts it and says so here.
# Code for any other package can't be built, and running the installer again keeps that code, so the
# only way on is a fresh start.
& node $SetupCheck sdk $AppDir
$sdkCheck = $LASTEXITCODE
if ($sdkCheck -eq 2) { Stop-Setup "Couldn't change the connector code in $AppDir. Close any program that has files in the Mordecai folder open, then $(Get-AgainWords)." }
if ($sdkCheck -ne 0) {
  Stop-Setup -FreshStart ("This folder was set up by a different version of Microsoft's setup tool, so the app can't be built from it.`r`n`r`n" +
    "Delete this folder:`r`n$AppDir`r`nand the setup folder:`r`n$Tools`r`n`r`nThen download Get-Mordecai.cmd again and double-click it.")
}
Invoke-Npm app install --no-fund --no-audit
if ($LASTEXITCODE -ne 0) { Stop-Setup $NpmStop }
& npm run build
if ($LASTEXITCODE -ne 0) { Stop-Setup "The app didn't build. Please open an issue on Mordecai's GitHub page with the text in the black window." }

Write-Step 'Saving your copy'
Save-ToGit 'Set up Mordecai'
$remote = Get-UploadRemote
if (-not $remote) { Stop-Setup "Microsoft didn't link a place to keep this app's code. Please open an issue on Mordecai's GitHub page with the text in the black window." }
# Git may ask for a sign-in of its own here, in Git Credential Manager's small window, which nothing before has mentioned. Said first:
# a dialog and the black window on a first install, one line on an update (a sign-in Git saved may have expired since). The words
# are setup-check.mjs upload-words, one paragraph a line, the same on every route.
$uploadWords = @(& node $SetupCheck upload-words $(if ($Update) { 'update' } else { 'first' }) 'the black window' "$Account")
Write-Host ($uploadWords -join ' ')
if (-not $Update) { Show-Info ($uploadWords -join "`r`n`r`n") }
# One more upload when what Git said calls for it: first the network step (Use-UploadProxy: Git couldn't connect or a proxy refused,
# and the computer's proxy is a way the push didn't go; once it applied, never again), else setup-check.mjs git-retry, given the kinds
# already made (each once a run, never after the sign-in window was closed), which prints the kind, the seconds to wait first and the line to show.
$retried = @()
$throughProxy = $false
while ($true) {
  Invoke-Upload $remote
  if ($LASTEXITCODE -eq 0) { break }
  if (-not $throughProxy -and (Use-UploadProxy)) {
    $throughProxy = $true
    continue
  }
  $retry = Read-GitSaid (@('git-retry') + $retried)
  if ($retry) {
    $kind, $wait, $says = $retry -split ' ', 3
    $retried += $kind
    Write-Host $says
    Start-Sleep -Seconds ([int]$wait)
    continue
  }
  $uploadStop = Read-GitSaid @('upload-stop', $Account)
  Remove-Item -LiteralPath $GitErrors -Force -ErrorAction SilentlyContinue
  if (-not $uploadStop) { $uploadStop = "Couldn't upload your copy to Microsoft." }
  Stop-Setup $uploadStop
}
Remove-Item -LiteralPath $GitErrors -Force -ErrorAction SilentlyContinue

Write-Step 'Publishing'
Invoke-Ms app deploy
if ($LASTEXITCODE -ne 0) { Stop-Setup (Get-MsStop "Publishing didn't finish." '') -Said $MsSaid }

$url = Get-FirstUrl (Invoke-Ms -Read app play --no-browser)

# ---- 7. Updates ----

# Each part of the last step runs on its own, so a refusal in one never skips another: the setup folder's own files, the Desktop icons,
# the Start menu icons, then the weekly question and the weekly task. A problem here never undoes the publish. $Updates holds what each
# part made (State: made, denied, missing or failed; the weekly check also declined or not-offered) and the one line the platform said
# (Said). Every word a person reads about it comes from setup-check.mjs updates-words, from what was made.
$Updates = @{ State = @{ files = 'made'; programs = 'made'; desktop = 'made'; weekly = 'not-offered' }; Said = @{} }

# The first line of an exception's message, which is what a person is shown of it.
function Get-FirstLine($Exception) {
  $line = @("$($Exception.Message)" -split '\r?\n' | Where-Object { $_.Trim() } | Select-Object -First 1)
  return "$line".Trim()
}

# 0x80070005 (E_ACCESSDENIED), as Windows PowerShell holds it and as the unsigned number some exceptions carry.
$AccessDeniedHResult = -2147024891
$AccessDeniedUnsigned = $AccessDeniedHResult + 4294967296

# True when the exception, or one inside it, carries the access-denied number (0x80070005): as its HResult, as its native error code, or,
# for the CimException Register-ScheduledTask fails with (its HResult is a generic 0x80131500 and its NativeErrorCode the CIM enum, where
# AccessDenied is 2), as that enum or the error_Code of its error data. Named by type name, so the CIM assembly need not be loaded.
function Test-AccessDeniedNumber($Exception) {
  for ($e = $Exception; $e; $e = $e.InnerException) {
    if ($e.HResult -eq $AccessDeniedHResult) { return $true }
    if ($e.GetType().FullName -eq 'Microsoft.Management.Infrastructure.CimException') {
      if ("$($e.NativeErrorCode)" -eq 'AccessDenied') { return $true }
      $code = $null
      try { $code = $e.ErrorData.CimInstanceProperties['error_Code'].Value } catch { }
      if (($code -as [long]) -in @($AccessDeniedUnsigned, $AccessDeniedHResult)) { return $true }
    } else {
      $native = $e.PSObject.Properties['NativeErrorCode']
      if ($native -and (($native.Value -as [long]) -in @($AccessDeniedUnsigned, $AccessDeniedHResult))) { return $true }
    }
  }
  return $false
}

# What setup-check.mjs updates-words says (question, warning or closing) for what each part made, or $null when it can't answer.
# '' means there is nothing to say (no failure to warn about, or no question to ask). The states go in a UTF-8 file and the words
# come back in one, so a localized message or an accented setup folder keeps every character (PowerShell 5.1 pipes text in ASCII).
function Read-UpdatesWords([string]$Kind) {
  $inFile = [IO.Path]::GetTempFileName()
  try {
    $lines = @()
    foreach ($part in 'files', 'programs', 'desktop', 'weekly') {
      $lines += "$part=$($Updates.State[$part])"
      if ($Updates.Said[$part]) { $lines += "$part.said=$($Updates.Said[$part])" }
    }
    [IO.File]::WriteAllText($inFile, (($lines -join "`n") + "`n"), (New-Object Text.UTF8Encoding $false))
    $words = Read-SetupCheck -InFile $inFile updates-words $Kind windows $Tools.TrimEnd('\') powershell.exe
    if ($LASTEXITCODE -eq 0) { return $words }
    if ($LASTEXITCODE -eq 1) { return '' }
    return $null
  } catch {
    return $null
  } finally {
    Remove-Item -LiteralPath $inFile -Force -ErrorAction SilentlyContinue
  }
}

# What a failed part of the last step says when the Module can't answer: only words that are true without it, so no place is named.
function Get-UpdatesFallbackWarning {
  $failed = @($Updates.State.Values | Where-Object { $_ -in 'denied', 'missing', 'failed' })
  if ($failed.Count) { return "Mordecai is published, but the Update or Uninstall Mordecai icon or the weekly check couldn't be set up. You can update any time the way you installed." }
  return ''
}

# Makes the Update and Uninstall Mordecai icons in one folder (the desktop or the Start menu). Returns the folder's state and, for a
# failure, what Windows said. When a shortcut can't be saved, a small temporary file tells a refused folder from any other failure:
# an access-denied exception type there means the folder was refused (Controlled folder access, say).
function Save-IconFolder([string]$Folder, $Icons) {
  if (-not $Folder -or -not (Test-Path -LiteralPath $Folder -PathType Container)) { return @{ State = 'missing'; Said = '' } }
  try {
    $shell = New-Object -ComObject WScript.Shell
    foreach ($icon in $Icons) {
      $lnk = $shell.CreateShortcut((Join-Path $Folder "$($icon.Name).lnk"))
      $lnk.TargetPath = $icon.Target
      $lnk.WorkingDirectory = $Tools
      $lnk.Description = $icon.Description
      $lnk.Save()
    }
    return @{ State = 'made'; Said = '' }
  } catch {
    $said = Get-FirstLine $_.Exception
    $probe = Join-Path $Folder ('.mordecai-probe-' + [guid]::NewGuid().ToString('N'))
    try {
      [IO.File]::WriteAllText($probe, '')
      Remove-Item -LiteralPath $probe -Force -ErrorAction SilentlyContinue
    } catch [UnauthorizedAccessException] {
      return @{ State = 'denied'; Said = $said }
    } catch { }
    return @{ State = 'failed'; Said = $said }
  }
}

function Set-Updates {
  # The setup folder's own files (the settings, the updater, the uninstaller copy): without them nothing else can work.
  try {
    New-Item -ItemType Directory -Force -Path $Tools | Out-Null
    # The version in this folder's versions.ts: exactly what was downloaded (a release's tag names the
    # same version), so the weekly check compares like with like.
    Write-Setting 'installed-version' $AppVersion
    Write-Setting 'app-dir' $AppDir
    Write-Setting 'repo' $Repo
    Write-Setting 'branch' $Branch

    # Runs a copy of the app's own Get-Mordecai.cmd, the same updater install-windows.mjs writes, byte for
    # byte. It names no folder: Get-Mordecai.cmd reads app-dir from the setup folder. The update it starts
    # writes this file again while it runs, and cmd reads on in a running batch file at its old byte count:
    # older icons land in the colons and end the way their own text ended, and this one hands off in one
    # parenthesised line, which cmd reads whole before it runs (the installer lint's twenty-second rule). When the recorded folder is
    # gone it stops with Get-Mordecai.cmd's three lines; when only the copy fails, with its own one line (#345; the lint holds both).
    $updater = Join-Path $Tools 'Update Mordecai.cmd'
    $lines = @(
      '@echo off',
      'rem Downloads the newest Mordecai and publishes it. Made by the Mordecai installer.',
      'rem The update writes this file again while it runs: older icons land in the colons below.',
      'goto run',
      '::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::',
      '::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::',
      '::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::',
      '::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::',
      '::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::',
      '::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::',
      'if not defined RUN (echo. & pause & exit /b)',
      'if not "%RUN:mordecai-update-=%"=="%RUN%" del "%RUN%" 2>nul',
      'exit /b',
      ':run',
      'setlocal',
      'rem app-dir is UTF-8: without this, a folder name with accents is read wrongly and the copy fails.',
      'chcp 65001 >nul',
      'if defined MORDECAI_SETUP_DIR (set "TOOLS=%MORDECAI_SETUP_DIR%") else (set "TOOLS=%LOCALAPPDATA%\MordecaiSetup")',
      'set /p APPDIR=<"%TOOLS%\app-dir"',
      'if not exist "%APPDIR%\" goto gone',
      'set "RUN=%TEMP%\mordecai-update-%RANDOM%.cmd"',
      'copy /y "%APPDIR%\Get-Mordecai.cmd" "%RUN%" >nul',
      'if errorlevel 1 goto missing',
      '(call "%RUN%" & del "%RUN%" 2>nul & exit /b)',
      ':gone',
      'echo Setup stopped: Mordecai isn''t in "%APPDIR%" any more.',
      'echo If you moved that folder, double-click Install-Mordecai in the folder you moved it to: it updates the app you already published and remembers the new place, so Update Mordecai works again.',
      'echo If you deleted it, double-click Uninstall Mordecai, then install Mordecai the way you did the first time. If setup then lists an app you published before, choose it to keep its link; otherwise it makes a new app, with a new link.',
      'pause',
      'exit /b',
      ':missing',
      'echo Setup stopped: couldn''t start the update from "%APPDIR%". Download Get-Mordecai.cmd again: see INSTALL.md.',
      'pause')
    [IO.File]::WriteAllText($updater, (($lines -join "`r`n") + "`r`n"), (New-Object Text.ASCIIEncoding))

    # A copy of the app's own uninstaller, so it still works after the app folder is gone. It runs from
    # a temporary copy of itself, so it can remove the folder it's in.
    $uninstaller = Join-Path $Tools 'Uninstall Mordecai.cmd'
    Copy-Item -LiteralPath (Join-Path $AppDir 'Uninstall-Mordecai.cmd') -Destination $uninstaller -Force -ErrorAction Stop
  } catch {
    Write-Host $_.Exception.Message
    $Updates.State['files'] = 'failed'
    $Updates.Said['files'] = Get-FirstLine $_.Exception
    return
  }

  # The desktop, then the Start menu, each in its own try and its own state. MORDECAI_SHORTCUT_DIR stands in for both (the installer
  # harness, tests/installer).
  $icons = @(
    @{ Name = 'Update Mordecai'; Target = $updater; Description = 'Download the newest Mordecai and publish it' },
    @{ Name = 'Uninstall Mordecai'; Target = $uninstaller; Description = 'Remove Mordecai from this computer' })
  $iconFolders = [ordered]@{ desktop = [Environment]::GetFolderPath('Desktop'); programs = [Environment]::GetFolderPath('Programs') }
  if ($env:MORDECAI_SHORTCUT_DIR) { $iconFolders = [ordered]@{ desktop = (Join-Path $env:MORDECAI_SHORTCUT_DIR 'Desktop'); programs = (Join-Path $env:MORDECAI_SHORTCUT_DIR 'Programs') } }
  foreach ($part in $iconFolders.Keys) {
    $made = Save-IconFolder $iconFolders[$part] $icons
    $Updates.State[$part] = $made.State
    if ($made.Said) { $Updates.Said[$part] = $made.Said; Write-Host $made.Said }
  }

  # The weekly question, whatever happened to the icons (unless it was answered before): its last sentence says where Update Mordecai is.
  if (-not (Test-Path (Join-Path $Tools 'check-updates'))) {
    $ask = "Check for new versions of Mordecai each week?`r`n`r`nWhen there's a new version, a window asks whether to update. Nothing updates without your click."
    $where = Read-UpdatesWords 'question'
    if ($where) { $ask += ' ' + ($where -replace '\r?\n', "`r`n") }
    if (Confirm-Step $ask 'Check weekly') { Write-Setting 'check-updates' 'yes' } else { Write-Setting 'check-updates' 'no' }
  }
  if ((Read-Setting 'check-updates') -ne 'yes') { $Updates.State['weekly'] = 'declined'; return }

  # The weekly task, in its own try: denied only by the access-denied number, else failed with the message line.
  try {
    $checker = Join-Path $Tools 'check-update.ps1'
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'check-update-windows.ps1') -Destination $checker -Force -ErrorAction Stop
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $checker + '"')
    $trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday -At '10:00'
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
    Register-ScheduledTask -TaskName $(if ($env:MORDECAI_TASK_NAME) { $env:MORDECAI_TASK_NAME } else { 'Mordecai update check' }) -Action $action -Trigger $trigger -Settings $settings -Description 'Asks whether to update Mordecai when a new version is out.' -Force -ErrorAction Stop | Out-Null
    $Updates.State['weekly'] = 'made'
  } catch {
    Write-Host $_.Exception.Message
    $Updates.State['weekly'] = $(if (Test-AccessDeniedNumber $_.Exception) { 'denied' } else { 'failed' })
    $Updates.Said['weekly'] = Get-FirstLine $_.Exception
  }
}

function Read-Setting([string]$name) {
  $p = Join-Path $Tools $name
  if (Test-Path $p) { return ([IO.File]::ReadAllText($p)).Trim() }
  return ''
}

Write-Step 'Setting up updates'
try { Set-Updates } catch { Write-Host $_.Exception.Message }
# What failed, in the Module's words (nothing when nothing did). When the Module can't answer, words that need none, so a refusal is never silent.
$warning = Read-UpdatesWords 'warning'
if ($null -eq $warning) { $warning = Get-UpdatesFallbackWarning }
if ($warning) { Show-Info ($warning -replace '\r?\n', "`r`n") }

# ---- 8. Sharing ----

# A first install always asks. An update asks only when sharing is still open: the 'share-later' setting reads yes.
$AskedShare = (-not $Update) -or (Get-ShareLaterAsked)
$who = if (-not $AskedShare) { $null } else { Read-Choice ("Mordecai is published. Who else should be able to open it?`r`n`r`n" +
  'Each person who opens it gets their own private Mordecai: their data stays in their own OneDrive.') @(
  'Just me for now',
  "Specific people (I'll type their work emails)",
  'Anyone in my organization who has the link') }

$SharedWith = ''
$LinkMade = $false
$ShareFailed = $false
# Asks for the addresses and shares with them. A refused share writes the setting first, so a window closed on the stop loses nothing: the
# next update asks about sharing again. Sets $SharedWith when it worked and $ShareFailed when it was refused; an empty list does neither.
function Invoke-ShareWithPeople {
  $emails = Read-Answer 'Type their work emails, separated by commas.' ''
  if ($emails) {
    $emails = $emails -replace '\s', ''
    Write-Step "Sharing with $emails"
    Invoke-Ms app share "$emails"
    if ($LASTEXITCODE -ne 0) {
      $script:ShareFailed = $true
      Set-ShareLater
      Show-Info (Get-ShareStop 'people' $emails $MsSaid)
    }
    else { $script:ShareFailed = $false; $script:SharedWith = $emails }
  }
}
if ($who -like 'Specific*') {
  Invoke-ShareWithPeople
} elseif ($who -like 'Anyone*') {
  Write-Step 'Creating a link for your organization'
  $out = Invoke-Ms -Read app share link create
  # The exit code and Microsoft's line are read right after the call, before anything else runs.
  $linkCode = $LASTEXITCODE
  $linkSaid = $MsSaid
  Write-Host $out
  # A link counts as made only when the call exited 0 and printed an address that is not the app's own (the Module's shareLink).
  $link = Get-ShareLink $out $linkCode "$url"
  if ($link) { $url = $link; $LinkMade = $true }
  else {
    # Nobody is added yet: the setting first, then the stop and the offer in one dialog (Cancel declines).
    $ShareFailed = $true
    Set-ShareLater
    $offer = Get-ShareOffer
    if (Confirm-Step ((Get-ShareStop 'link' '' $linkSaid) + "`r`n`r`n" + $offer[0]) $offer[1]) { Invoke-ShareWithPeople }
  }
}
# The question is answered (Just me, a cancel and an empty list count): setup stops asking. A share that failed leaves it for the next update.
if ($AskedShare -and -not $ShareFailed) { Remove-Item -LiteralPath $ShareLaterFile -Force -ErrorAction SilentlyContinue }
# Who can open the link, in the Module's words: the state is what this run did.
$ShareState = Get-ShareState $LinkMade $SharedWith $ShareFailed $Update

# ---- 9. Done ----

if ($url) { Set-Clipboard -Value $url }
Write-Step 'Done'
if ($url) { Write-Host "Mordecai is published at $url" } else { Write-Host 'Mordecai is published.' }

$v = if ($AppVersion) { " $AppVersion" } else { '' }
$done = if ($Update) { "Mordecai$v is published. Everyone who uses it gets this version the next time they open it." } else { 'Mordecai is published.' }
# Ask Gestalt needs the connector and an agent named in gestalt.config.json (read when the app is built): say which is still missing.
$GestaltNamed = $false
if ($WantGestalt) { & node $SetupCheck gestalt $AppDir; $GestaltNamed = ($LASTEXITCODE -eq 0) }
if ($GestaltOff) {
  $missing = if ($GestaltNamed) { 'allow that connector' } else { "allow that connector, and put your agent in gestalt.config.json in $AppDir" }
  $done += "`r`n`r`nAsk Gestalt is off: Microsoft didn't connect Microsoft Copilot Studio. Everything else in Mordecai works. Ask your IT admin to $missing, then update Mordecai to turn Ask Gestalt on."
  if ($GestaltSaid) { $done += "`r`n`r`nMicrosoft said: $GestaltSaid" }
} elseif ($WantGestalt -and -not $GestaltNamed) {
  $done += "`r`n`r`nMicrosoft Copilot Studio is connected. To turn on Ask Gestalt, put your agent in gestalt.config.json in $AppDir, then update Mordecai."
}
if ($ActionsSaid) { $done += "`r`n`r`n$ActionsSaid" }
# The sentence before the link and the paragraph after it come from the Module; without it, only words that are true without it.
$shareBefore = Get-ShareClosing $ShareState $SharedWith ([bool]$url) 'before'
$shareAfter = Get-ShareClosing $ShareState $SharedWith ([bool]$url) 'after'
if ($null -eq $shareBefore) { $shareBefore = if ($url) { 'Its link:' } else { '' } }
$shareBefore = $shareBefore -replace '\r?\n', "`r`n"
$shareAfter = $shareAfter -replace '\r?\n', "`r`n"
if ($url) { $done += "`r`n`r`n$shareBefore`r`n$url" }
if ($shareAfter) { $done += "`r`n`r`n$shareAfter" }
# Where Update Mordecai is comes from what was made. Without the Module, only words that are true without it.
$closing = Read-UpdatesWords 'closing'
if ($closing) { $closing = $closing -replace '\r?\n', "`r`n" } else { $closing = 'To update later, update the way you installed.' }
$done += "`r`n`r`nThe first time you open it, Mordecai asks where your company file is. Ask your Company admin, or see step 7 in INSTALL.md." +
  "`r`n`r`n$closing" +
  "`r`n`r`nTip: in Microsoft Edge, choose ... > Apps > Install this site as an app, to give Mordecai its own icon."
if (Confirm-Step $done 'Open Mordecai') {
  if ($url) { Start-Process $url } else { Invoke-Ms app play }
}
exit 0
