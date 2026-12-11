#Requires -Version 7
<#
.SYNOPSIS
  Checks the installer harness's guards on the real computer and the clipboard, and how it reads an installer's last
  message, the verdict of a stop, where the setup tool's standard output went, which route a run took, the blocked PowerShell's
  record of every start, the bare computer's PATH, the refusal of a yes to "Install it now?" where the real winget would start,
  the stand-in winget and the bare computer's checks, without running an installer and without touching anything real:
  pwsh -File tests/installer/selftest.ps1. Windows only (the harness loads UI Automation).
#>
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'harness.psm1') -Force -DisableNameChecking
$failures = [Collections.Generic.List[string]]::new()
function Expect([string]$what, $ok) { if (-not $ok) { $failures.Add($what) } }

# ---- The guard on the real computer: what a run added, changed or removed ----

$file = 'C:\Users\someone\Desktop\Update Mordecai.lnk'
$same = [pscustomobject]@{ Files = @{ $file = [datetime]'2026-01-01' }; Task = $true; Setup = 'a|1'; AppDir = $false }
$copy = { param($o, $changes) $c = [pscustomobject]@{ Files = @{} + $o.Files; Task = $o.Task; Setup = $o.Setup; AppDir = $o.AppDir }; & $changes $c; $c }
Expect 'nothing changed: no problem' (@(Compare-RealFootprint $same (& $copy $same {})).Count -eq 0)
$noTask = & $copy $same { param($c) $c.Task = $false }
$lost = @(Compare-RealFootprint $same $noTask)
Expect "a real task that was there and is gone is reported (got: $lost)" ($lost.Count -eq 1 -and $lost[0] -match 'removed the real scheduled task')
$noFile = & $copy $same { param($c) $c.Files.Remove($file) }
$lost = @(Compare-RealFootprint $same $noFile)
Expect "a real icon that was there and is gone is reported (got: $lost)" ($lost.Count -eq 1 -and $lost[0] -match [regex]::Escape($file))
$changed = & $copy $same { param($c) $c.Files[$file] = [datetime]'2026-02-02' }
Expect 'a real icon that changed is reported' (@(Compare-RealFootprint $same $changed).Count -eq 1)
$setup = & $copy $same { param($c) $c.Setup = 'b|2' }
Expect 'a changed real setup folder is reported' (@(Compare-RealFootprint $same $setup).Count -eq 1)
$git = 'Git\cmd\git.exe|100|1;nodejs\node.exe|'
$withGit = [pscustomobject]@{ Files = @{}; Task = $false; Setup = ''; AppDir = $false; ProgramFiles = $git }
$sameGit = [pscustomobject]@{ Files = @{}; Task = $false; Setup = ''; AppDir = $false; ProgramFiles = $git }
Expect 'Git and Node.js in the real Program Files folder as they were: no problem' (@(Compare-RealFootprint $withGit $sameGit).Count -eq 0)
$upgraded = [pscustomobject]@{ Files = @{}; Task = $false; Setup = ''; AppDir = $false; ProgramFiles = 'Git\cmd\git.exe|100|2;nodejs\node.exe|' }
$found = @(Compare-RealFootprint $withGit $upgraded)
Expect "a git.exe in the real Program Files folder with a new stamp is reported (got: $found)" ($found.Count -eq 1 -and $found[0] -match 'real Program Files')
$installed = [pscustomobject]@{ Files = @{}; Task = $false; Setup = ''; AppDir = $false; ProgramFiles = 'Git\cmd\git.exe|100|1;nodejs\node.exe|5|9' }
Expect 'a node.exe that appeared in the real Program Files folder is reported' (@(Compare-RealFootprint $withGit $installed).Count -eq 1)
# The real per-user Git folder, where the stand-in winget's user-Git answer would land if a run's local app-data folder were the real one.
$userGitBefore = [pscustomobject]@{ Files = @{}; Task = $false; Setup = ''; AppDir = $false; ProgramFiles = $git; UserGit = '' }
$userGitAfter = [pscustomobject]@{ Files = @{}; Task = $false; Setup = ''; AppDir = $false; ProgramFiles = $git; UserGit = 'git.exe|4096|7' }
$found = @(Compare-RealFootprint $userGitBefore $userGitAfter)
Expect "a git.exe that appeared in the real per-user Git folder is reported (got: $found)" ($found.Count -eq 1 -and $found[0] -match 'per-user Git folder')
Expect 'the real per-user Git folder as it was: no problem' (@(Compare-RealFootprint $userGitAfter $userGitAfter).Count -eq 0)
$live = Get-RealFootprint
Expect 'the real footprint reads the real Program Files folder (two entries)' (@("$($live.ProgramFiles)" -split ';').Count -eq 2)

# ---- The clipboard after an installer phase ----

$link = 'https://apps.fake-ms.invalid/play/0000'
$ClipboardTests = @(
  @{ Original = 'my text'; Current = $link; Want = 'restore' }   # the installer copied its link over the person's text
  @{ Original = $null; Current = $link; Want = 'clear' }          # empty before (or a picture, or files): no link left behind
  @{ Original = ''; Current = $link; Want = 'clear' }
  @{ Original = $link; Current = $link; Want = 'clear' }          # a link an earlier crashed run left is not the person's
  @{ Original = 'my text'; Current = 'my text'; Want = 'leave' }  # the installer copied nothing
  @{ Original = 'my text'; Current = 'copied since'; Want = 'leave' }  # the person copied after the installer: theirs stays
  @{ Original = $null; Current = $null; Want = 'leave' }
)
foreach ($t in $ClipboardTests) {
  $got = Get-ClipboardAction $t.Original $t.Current
  Expect "clipboard: original '$($t.Original)', now '$($t.Current)': want $($t.Want), got $got" ($got -eq $t.Want)
}

# ---- The installer's last message, and where the setup tool's standard output went ----

$window = "==== Publishing`nDeployment failed (fake).`nSession ID: 0000`n`nSetup stopped: Publishing didn't finish.`n`nMicrosoft said: Deployment failed (fake).`nFix the problem and double-click Install-Mordecai again: it picks up where it stopped.`n"
$last = Get-LastMessage ([pscustomobject]@{ Transcript = $window; LastDialog = $null }) -Node
Expect "node path: the last message starts at 'Setup stopped:' (got: $last)" ($last.StartsWith('Setup stopped:') -and $last -match 'Microsoft said:' -and $last -notmatch 'Session ID')
$done = "Setup stopped: an earlier phase`n==== Done`nMordecai is published.`n"
Expect 'node path: a closing message after an earlier stop is the last message' ((Get-LastMessage ([pscustomobject]@{ Transcript = $done }) -Node).StartsWith('==== Done'))
Expect 'node path: no stop and no Done gives no last message' ((Get-LastMessage ([pscustomobject]@{ Transcript = "==== Publishing`n" }) -Node) -eq '')
Expect 'PowerShell path: the last message is the last dialog' ((Get-LastMessage ([pscustomobject]@{ Transcript = $window; LastDialog = 'Setup stopped.' })) -eq 'Setup stopped.')

$call = { param($argv, $stdout) [pscustomobject]@{ argv = $argv; stdout = $stdout } }
$onWindow = @((& $call @('auth', 'login') 'window'), (& $call @('app', 'init', '--display-name', 'Mordecai') 'console'),
  (& $call @('app', 'play', '--no-browser') $null))
Expect 'standard output on the window or a console: no problem' (@(Test-MsConsole $onWindow | ForEach-Object { $_ }).Count -eq 0)
$taken = @(Test-MsConsole @((& $call @('app', 'add', 'data-source', '--connector', 'shared_x', '--as', 'action') 'redirected')) | ForEach-Object { $_ })
Expect "a connector added with standard output taken away is reported (got: $taken)" ($taken.Count -eq 1 -and $taken[0] -match 'taken away')
$unknown = @(Test-MsConsole @((& $call @('auth', 'login') $null)) | ForEach-Object { $_ })
Expect "a sign-in with no record of standard output is reported (got: $unknown)" ($unknown.Count -eq 1)

# MsCallCounts: the exact number of ms calls of each kind (a regex over the arguments joined by spaces) a phase must make.
$deploy = & $call @('app', 'deploy') $null
$play = & $call @('app', 'play', '--no-browser') $null
Expect 'one deploy where one is wanted: no problem' (@(Test-MsCallCounts @($deploy, $play) @{ '^app deploy$' = 1 }).Count -eq 0)
$twice = @(Test-MsCallCounts @($deploy, $play, $deploy) @{ '^app deploy$' = 1 })
Expect "two deploys where one is wanted are reported, naming the count (got: $twice)" ($twice.Count -eq 1 -and $twice[0] -match '2 time' -and $twice[0] -match [regex]::Escape('^app deploy$'))
$none = @(Test-MsCallCounts @($play) @{ '^app deploy$' = 1 })
Expect "no deploy where one is wanted is reported (got: $none)" ($none.Count -eq 1 -and $none[0] -match '0 time')
Expect 'no counts asked for: no problem' (@(Test-MsCallCounts @($deploy, $deploy) $null).Count -eq 0)
# Every phase that runs the Update icon to the end publishes once and holds the shared not-shown lines (spec #330, story 17), as the
# Mac self-test holds its update-icon phases: a scenario added without them would let an icon that ran the update twice pass.
$Scenarios = . (Join-Path $PSScriptRoot 'scenarios.ps1')
foreach ($name in $Scenarios.Keys) {
  foreach ($ph in @($Scenarios[$name].Phases | Where-Object { $_.Entry -eq 'update-icon' -and -not $_.ExpectStop })) {
    $missing = @($UpdateIconNotShown | Where-Object { $_ -notin @($ph.NotSaw) })
    Expect "$name holds one app deploy and the shared not-shown lines (`$OneDeploy, `$UpdateIconNotShown) in its update-icon phase" ($ph.MsCallCounts -and $ph.MsCallCounts['^app deploy$'] -eq 1 -and -not $missing.Count)
  }
}

# ---- The verdict of a run that didn't finish ----

$npmStop = "npm error code ENOTFOUND`nnpm error network request failed`n`nSetup stopped: Couldn't download Microsoft's setup tool (@microsoft/cmr-cli@1.1.0). Check your internet connection, or ask your IT admin whether a proxy is in the way. The lines starting with `"npm error`" in this window say what went wrong.`nFix the problem and double-click Install-Mordecai again: it picks up where it stopped.`n"
$stop = Get-StopSymptom ([pscustomobject]@{ Transcript = $npmStop; Symptom = $null }) -Node
Expect "node path: a stop is the verdict, its first line only (got: $stop)" ($stop -like "Setup stopped: Couldn't download Microsoft's setup tool (*)*in this window say what went wrong." -and $stop -notmatch 'double-click' -and $stop -notmatch "`n")
$batchStop = "==== Installing`nSetup stopped: the new program was installed, but this window can't find it yet.`nFix the problem and double-click Install-Mordecai again: it picks up where it stopped.`n"
Expect 'node path: the batch file''s own stop is the verdict too' ((Get-StopSymptom ([pscustomobject]@{ Transcript = $batchStop }) -Node) -eq "Setup stopped: the new program was installed, but this window can't find it yet.")
Expect 'node path: the last stop is the verdict, as the last message reads it' ((Get-StopSymptom ([pscustomobject]@{ Transcript = "Setup stopped: an earlier phase`r`n$batchStop" }) -Node) -like '*the new program was installed*')
$noStop = "==== Registering`nSomething crashed.`nPress any key to continue . . .`n"
$crash = Get-StopSymptom ([pscustomobject]@{ Transcript = $noStop }) -Node
Expect "node path: no stop message keeps 'ended without finishing' (got: $crash)" ($crash -eq 'the installer ended without finishing; its last line: Something crashed.')
Expect 'a symptom a dialog or console rule set wins on the node path' ((Get-StopSymptom ([pscustomobject]@{ Transcript = $npmStop; Symptom = 'Setup stopped. (a dialog)' }) -Node) -eq 'Setup stopped. (a dialog)')
$ps = Get-StopSymptom ([pscustomobject]@{ Transcript = $npmStop; LastDialog = 'This sets up your own copy of Mordecai' })
Expect "PowerShell path: a stop line in the window after the route's dialogs is not read as the verdict (got: $ps)" ($ps -like 'the installer ended without finishing; its last line:*')
# Get-Mordecai.cmd's own stop, on the PowerShell path (#204): no dialog showed, so its lines are the verdict, up to the blank line.
$getterStop = "Downloading the latest Mordecai...`r`ncurl: (35) Recv failure: Connection was reset`r`n`r`nSetup stopped: couldn't download Mordecai.`r`nCheck your internet connection and try again.`r`n`r`nPress any key to continue . . . "
$ps = Get-StopSymptom ([pscustomobject]@{ Transcript = $getterStop })
Expect "PowerShell path: the getter's own stop is the verdict, read as that stop (got: $ps)" ($ps -eq "Setup stopped: couldn't download Mordecai. Check your internet connection and try again.")

# ---- The route a setup run took, against the one its phase declares ----

# Both routes print the same step lines in the black window (install-windows.ps1 writes them too), so they say nothing about
# the route. Only the Node.js route asks its first question there; the PowerShell route asks in pop-ups.
$steps = "`r`n==== Checking for Git`r`n`r`n==== Checking for Node.js`r`n"
$popUps = [pscustomobject]@{ LastDialog = 'This sets up your own copy of Mordecai'; Transcript = $steps }
$blackWindow = [pscustomobject]@{ LastDialog = $null; Transcript = "This sets up your own copy of Mordecai in your organization's Microsoft 365.`r`n`r`nStart now? Press Y to start or N to cancel: Y`r`n$steps" }
$blackWindowUpdate = [pscustomobject]@{ LastDialog = $null; Transcript = "Publish the newest Mordecai?`r`n`r`nPress Y to update or N to cancel: Y`r`n$steps" }
$route = { param($run, $declared) , @(Test-Route $run $declared | ForEach-Object { $_ }) }
Expect 'pop-ups on the PowerShell route, with the same step lines as the Node.js route: no problem' ((& $route $popUps 'ps').Count -eq 0)
Expect 'the black window on the Node.js route: no problem' ((& $route $blackWindow 'node').Count -eq 0)
Expect 'the black window on the Node.js route, updating: no problem' ((& $route $blackWindowUpdate 'node').Count -eq 0)
$fell = & $route $blackWindow 'ps'
Expect "a run that fell back to the black window without cause is reported (got: $fell)" ($fell.Count -eq 1 -and $fell[0] -match 'took the Node\.js route')
$stayed = & $route $popUps 'node'
Expect "a run that showed pop-ups where it must fall back is reported (got: $stayed)" ($stayed.Count -eq 1 -and $stayed[0] -match 'took the PowerShell route')
# A shell that failed to fall back where PowerShell won't run the setup script: PowerShell refuses install-windows.ps1 before
# its first pop-up, so the person sees no pop-up, only the refusal, wrapped at the window's width mid-word as PowerShell prints it.
$refusal = "File C:\Users\someone\AppData\Local\Temp\mordecai-harness\policy-allsigned-1\home\Documents\Mordecai-1.15.2\scripts\insta`r`n" +
  "ll\install-windows.ps1 cannot be loaded. The file C:\Users\someone\AppData\Local\Temp\mordecai-harness\policy-allsigned-1`r`n" +
  "\home\Documents\Mordecai-1.15.2\scripts\install\install-windows.ps1 is not digitally signed. You cannot run this `r`n" +
  "script on the current system.`r`n    + CategoryInfo          : SecurityError: (:) [], ParentContainsErrorRecordException`r`n" +
  "    + FullyQualifiedErrorId : UnauthorizedAccess`r`n`r`nPress any key to continue . . . `r`n"
$refused = & $route ([pscustomobject]@{ LastDialog = $null; Transcript = $refusal }) 'node'
Expect "a refused PowerShell-route run where the phase must fall back is reported (got: $refused)" ($refused.Count -eq 1 -and $refused[0] -match 'refused install-windows\.ps1' -and $refused[0] -match 'must take the Node\.js route')
$splitRefusal = "File C:\Users\someone\Mordecai\scripts\install\install-windows.ps1 cannot be lo`r`naded. The file is not digitally signed.`r`n"
$split = & $route ([pscustomobject]@{ LastDialog = $null; Transcript = $splitRefusal }) 'node'
Expect "a refusal wrapped inside its own words is still read as the PowerShell route (got: $split)" ($split.Count -eq 1 -and $split[0] -match 'refused install-windows\.ps1')
# A run that fell back without cause and then stopped in the black window is a route mismatch, whatever stopped it.
$stoppedInWindow = [pscustomobject]@{ LastDialog = $null; Symptom = $null; Transcript = "$($blackWindow.Transcript)`r`n==== Installing Git`r`n`r`nSetup stopped: the new program was installed, but this window can't find it yet.`r`n" }
$stoppedFell = & $route $stoppedInWindow 'ps'
Expect "a black-window run that stopped where the phase declares the PowerShell route is reported (got: $stoppedFell)" ($stoppedFell.Count -eq 1 -and $stoppedFell[0] -match 'took the Node\.js route')
$neither = [pscustomobject]@{ LastDialog = $null; Transcript = "Downloading the latest Mordecai...`r`n`r`nSetup stopped: couldn't download Mordecai.`r`n" }
foreach ($declared in 'ps', 'node') {
  $none = & $route $neither $declared
  Expect "a run where neither route started is reported on a $declared phase (got: $none)" ($none.Count -eq 1 -and $none[0] -match 'neither route started')
}
# A hand-over cmd couldn't read (a ^ in the path): the verdict carries the black window's last line, which says why.
$cantFind = & $route ([pscustomobject]@{ LastDialog = $null; Transcript = "The system cannot find the path specified.`r`n`r`nPress any key to continue . . . `r`n" }) 'node'
Expect "a run that ended on cmd's own message names it (got: $cantFind)" ($cantFind.Count -eq 1 -and $cantFind[0] -match "the black window's last line: The system cannot find the path specified\.$")
# A phase that must stop before either route (Install-Mordecai.cmd with nothing of Mordecai beside it): neither is right, and
# either route's start is reported.
$unzipFirst = [pscustomobject]@{ LastDialog = $null; Transcript = "Mordecai isn't unzipped yet.`r`n`r`nPress any key to continue . . . `r`n" }
Expect 'a run that stopped before either route, on a phase that declares none: no problem' ((& $route $unzipFirst 'none').Count -eq 0)
foreach ($run in $popUps, $blackWindow, ([pscustomobject]@{ LastDialog = $null; Transcript = $refusal })) {
  $started = & $route $run 'none'
  Expect "a run that started a route where the phase declares none is reported (got: $started)" ($started.Count -eq 1 -and $started[0] -match 'must take neither route')
}

# ---- The blocked PowerShell: every start is recorded, and any start but the route check is red ----

$routeCheck = 'powershell.exe ' + $RouteCheckArguments
Expect 'the route check alone is green' (@(Test-PowerShellStarts @($routeCheck)).Count -eq 0)
Expect 'no start at all is green' (@(Test-PowerShellStarts @()).Count -eq 0)
Expect 'the route check under a quoted full path is green' (@(Test-PowerShellStarts @("`"C:\Windows\System32\powershell.exe`" $RouteCheckArguments")).Count -eq 0)
Expect 'the route check twice (a getter, then the installer it runs) is green' (@(Test-PowerShellStarts @($routeCheck, $routeCheck)).Count -eq 0)
$extra = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "C:\Users\someone\Mordecai\scripts\install\install-windows.ps1"'
$bad = @(Test-PowerShellStarts @($routeCheck, $extra))
Expect "a planted extra start is red and names its command line (got: $bad)" ($bad.Count -eq 1 -and $bad[0].Contains($extra))
$near = 'powershell.exe -NoProfile -NonInteractive -Command "Write-Output ok"'
Expect 'another -Command line is red, not taken for the route check' (@(Test-PowerShellStarts @($near)).Count -eq 1)
Expect 'a bare start with no arguments is red' (@(Test-PowerShellStarts @('powershell.exe')).Count -eq 1)

# How a phase's starts become the run's verdict (run.ps1 reads Get-PowerShellStartsVerdict, then folds the problems into the symptom).
$extraStart = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "C:\nowhere\install-windows.ps1"'
$startsDir = Join-Path ([IO.Path]::GetTempPath()) "mordecai-selftest-starts-$([guid]::NewGuid().ToString('N').Substring(0, 8))"
try {
  New-Item -ItemType Directory -Force -Path $startsDir | Out-Null
  $n = 0
  foreach ($line in @($routeCheck, $routeCheck, $extraStart)) { [IO.File]::WriteAllText((Join-Path $startsDir ('{0:D6}.txt' -f $n++)), $line) }
  $phase1 = Get-PowerShellStartsVerdict $startsDir 0
  Expect 'phase 1 of a run is judged on every start so far, and the stray one is a problem' ($phase1.Starts.Count -eq 3 -and $phase1.Problems.Count -eq 1)
  $phase2 = Get-PowerShellStartsVerdict $startsDir 2
  Expect 'a later phase is judged only on the starts it made (an earlier phase is skipped)' ($phase2.Starts.Count -eq 1 -and $phase2.Problems.Count -eq 1)
  Expect 'a later phase that made none is green' ((Get-PowerShellStartsVerdict $startsDir 3).Problems.Count -eq 0)
  Expect 'a run that never started the recording PowerShell has no starts and no problems' ((Get-PowerShellStartsVerdict (Join-Path $startsDir 'nowhere') 0).Problems.Count -eq 0)
} finally { Remove-Item -LiteralPath $startsDir -Recurse -Force -ErrorAction SilentlyContinue }
$stray = @(Test-PowerShellStarts @($routeCheck, $extraStart))
$said = Get-PowerShellStartsSymptom $stray ''
Expect "a stray start is the verdict, naming its command line (got: $said)" ($said.StartsWith('PowerShell was started where it is blocked, with the command line:') -and $said.Contains($extraStart))
Expect 'a stray start in a phase that otherwise ended fine turns it red' ((Get-PowerShellStartsSymptom $stray $null) -like 'PowerShell was started*')
$said = Get-PowerShellStartsSymptom $stray 'check failed: the app folder has no gestalt.config.json'
Expect "a stray start keeps the run's own symptom after it (got: $said)" ($said.StartsWith('PowerShell was started') -and $said.EndsWith('; the run also ended: check failed: the app folder has no gestalt.config.json'))
$said = Get-PowerShellStartsSymptom (@($stray) + @($stray) + @($stray)) ''
Expect "more than one stray start is counted (got: $said)" ($said -like '*(and 2 more starts, see the log)')
Expect 'the route check alone leaves the symptom as it was' ((Get-PowerShellStartsSymptom @() 'Setup stopped.') -eq 'Setup stopped.' -and (Get-PowerShellStartsSymptom @() '') -eq '')

# The recording program itself, the way the .cmd files start it: the route check line from Install-Mordecai.cmd, run by cmd with
# the recorder first on PATH, leaves one record that is the route check, and the check gets no "ok" (so the .cmd takes the Node.js route).
$work = Join-Path ([IO.Path]::GetTempPath()) "mordecai-selftest-$([guid]::NewGuid().ToString('N').Substring(0, 8))"
$savedPath = $env:PATH
try {
  $sandbox = [pscustomobject]@{ Harness = $work }
  New-Item -ItemType Directory -Force -Path $work | Out-Null
  $shimDir = (New-Shims $sandbox -FakeBuild -Blocked 'recording')[-1]
  $startsDir = Get-PowerShellStartsDir $sandbox
  $routeLine = @(Get-Content -LiteralPath (Join-Path $RepoRoot 'Install-Mordecai.cmd') | Where-Object { $_ -match '^for /f .*powershell\.exe' })[0]
  Expect 'Install-Mordecai.cmd has the route check line' ([bool]$routeLine)
  $cmdFile = Join-Path $work 'route-check.cmd'
  [IO.File]::WriteAllText($cmdFile, "@echo off`r`nset `"PS_OK=`"`r`n$routeLine`r`necho [%PS_OK%]`r`n", [Text.ASCIIEncoding]::new())
  $env:PATH = "$shimDir;$env:PATH"
  # The two blocked modes each have a program of their own: the file one, built first in the same sandbox, mustn't stand in for the recorder.
  $fileShim = (New-Shims $sandbox -FakeBuild -Blocked 'file')[-1]
  Expect 'the file-mode stand-in is a text file Windows refuses to start' ((Get-Content -LiteralPath (Join-Path $fileShim 'powershell.exe') -Raw) -match 'is blocked on this computer')
  Expect 'the file-mode and recording stand-ins are in different folders' ($fileShim -ne $shimDir)
  $shimDir = (New-Shims $sandbox -FakeBuild -Blocked 'recording')[-1]
  Expect 'the recording stand-in is a program, not the file-mode text' ([IO.File]::ReadAllBytes((Join-Path $shimDir 'powershell.exe'))[0..1] -join ',' -eq '77,90')
  $said = (& cmd.exe /d /c $cmdFile) -join ''
  Expect "the route check gets no 'ok' from the recording PowerShell (got: $said)" ($said -eq '[]')
  $starts = @(Get-PowerShellStarts $startsDir)
  Expect "the route check is recorded once (got: $($starts -join ' | '))" ($starts.Count -eq 1)
  Expect "the recorded route check is green (got: $(Test-PowerShellStarts $starts))" (@(Test-PowerShellStarts $starts).Count -eq 0)
  $before = $starts.Count
  & cmd.exe /d /c 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "C:\nowhere\install-windows.ps1"' *> $null
  $starts = @(Get-PowerShellStarts $startsDir $before)
  $bad = @(Test-PowerShellStarts $starts)
  Expect "a -File start through cmd is recorded and red (got: $($starts -join ' | '))" ($starts.Count -eq 1 -and $bad.Count -eq 1 -and $bad[0] -match 'install-windows\.ps1')
} finally {
  $env:PATH = $savedPath
  Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
}

# ---- A bare computer: no Git or Node.js on PATH, a sandbox Program Files folder, a stand-in winget ----

$scratch = Join-Path ([IO.Path]::GetTempPath()) "mordecai-selftest-$PID"
New-Item -ItemType Directory -Force -Path $scratch | Out-Null
try {
  $dir = { param($name, $files) $d = Join-Path $scratch $name; New-Item -ItemType Directory -Force -Path $d | Out-Null; foreach ($f in $files) { [IO.File]::WriteAllText((Join-Path $d $f), '') }; $d }
  $system = & $dir 'system' @('cmd.exe', 'where.exe')
  $gitDir = & $dir 'git' @('git.exe')
  $nodeDir = & $dir 'node' @('node.exe', 'npm.cmd')
  $aliasDir = & $dir 'windowsapps' @('winget.exe')
  $realPath = ($system, $gitDir, $nodeDir, $aliasDir, (Join-Path $scratch 'not-there')) -join ';'
  $bare = Get-BarePath $realPath
  Expect "a bare PATH keeps the system folder (got: $bare)" ($bare -split ';' -contains $system)
  Expect "a bare PATH drops the folder with Git (got: $bare)" ($bare -split ';' -notcontains $gitDir)
  Expect "a bare PATH drops the folder with Node.js and npm (got: $bare)" ($bare -split ';' -notcontains $nodeDir)
  Expect "a bare PATH drops the folder with winget (got: $bare)" ($bare -split ';' -notcontains $aliasDir)

  # The harness refuses "yes" to "Install it now?" in a run where the real winget would start.
  $standIn = & $dir 'shim-winget' @('winget.exe')
  $yes = @(@{ Prompt = 'Install it now\? Press Y to install or N to cancel: '; Send = 'Y' })
  $no = @(@{ Prompt = 'Install it now\? Press Y to install or N to cancel: '; Send = 'N'; Symptom = $true })
  $unrelated = @(@{ Prompt = 'Start now\? Press Y to start or N to cancel: '; Send = 'Y' })
  $realFirst = ($aliasDir, $standIn, $system) -join ';'
  $standInFirst = ($standIn, $aliasDir, $system) -join ';'
  $refused = Get-UnsafeWingetAnswer $yes $realFirst $standIn
  Expect "yes, with the real winget first on PATH, is refused (got: $refused)" ($refused -match 'real winget')
  Expect 'yes, with no winget on PATH at all, is refused' ($null -ne (Get-UnsafeWingetAnswer $yes $system $standIn))
  Expect 'yes, with the stand-in winget first on PATH, is allowed' ($null -eq (Get-UnsafeWingetAnswer $yes $standInFirst $standIn))
  Expect 'no, with the real winget first on PATH, is allowed (the installer never starts it)' ($null -eq (Get-UnsafeWingetAnswer $no $realFirst $standIn))
  Expect 'a rule about another question is not an answer to "Install it now?"' ($null -eq (Get-UnsafeWingetAnswer $unrelated $realFirst $standIn))
  Expect 'the first rule that fits the question decides, as the driver picks it (no before yes)' ($null -eq (Get-UnsafeWingetAnswer ($no + $yes) $realFirst $standIn))
  Expect 'the first rule that fits the question decides, as the driver picks it (yes before no)' ($null -ne (Get-UnsafeWingetAnswer ($yes + $no) $realFirst $standIn))
  # The driver matches rules against everything printed since the last answer, not the bare question: so does the guard.
  $yesForGit = @(@{ Prompt = 'Mordecai needs Git\.[\s\S]*Install it now\? Press Y to install or N to cancel: '; Send = 'Y' })
  $yesForStep = @(@{ Prompt = '==== Checking for Git[\s\S]*Install it now\? Press Y to install or N to cancel: '; Send = 'Y' })
  $yesForNode = @(@{ Prompt = 'Mordecai needs Node\.js[\s\S]*Install it now\? Press Y to install or N to cancel: '; Send = 'Y' })
  $catchAllNo = @(@{ Prompt = '.'; Send = 'N' })
  $catchAllYes = @(@{ Prompt = '.'; Send = 'Y' })
  Expect 'a yes whose Prompt starts at "Mordecai needs Git" is refused with the real winget first' ($null -ne (Get-UnsafeWingetAnswer $yesForGit $realFirst $standIn))
  Expect 'a yes whose Prompt starts at the step line is refused with the real winget first' ($null -ne (Get-UnsafeWingetAnswer $yesForStep $realFirst $standIn))
  Expect 'a yes for Node.js only is refused with the real winget first' ($null -ne (Get-UnsafeWingetAnswer $yesForNode $realFirst $standIn))
  Expect 'a yes whose Prompt starts at "Mordecai needs Git" is allowed with the stand-in first' ($null -eq (Get-UnsafeWingetAnswer $yesForGit $standInFirst $standIn))
  Expect 'a catch-all no before a yes decides as the driver would: allowed' ($null -eq (Get-UnsafeWingetAnswer ($catchAllNo + $yes) $realFirst $standIn))
  Expect 'a catch-all yes before a no decides as the driver would: refused' ($null -ne (Get-UnsafeWingetAnswer ($catchAllYes + $no) $realFirst $standIn))
  # The text the guard tests is the text install-windows.cmd prints (a reworded installer must change the harness with it).
  $cmdText = [IO.File]::ReadAllText((Join-Path $RepoRoot 'scripts\install\install-windows.cmd'))
  Expect 'install-windows.cmd still asks "Install it now? Press Y to install or N to cancel: "' ($cmdText.Contains('choice /c YN /n /m "Install it now? Press Y to install or N to cancel: "'))
  Expect 'install-windows.cmd still says "Mordecai needs %~1. Windows may ask for permission; click Yes."' ($cmdText.Contains('echo Mordecai needs %~1. Windows may ask for permission; click Yes.'))
  Expect 'install-windows.cmd still installs Git and Node.js through :install_program with these names' ($cmdText.Contains('echo ==== Checking for Git') -and $cmdText.Contains('echo ==== Checking for Node.js') -and $cmdText.Contains('call :install_program "Git" "Git.Git"') -and $cmdText.Contains('call :install_program "Node.js (version %NODE_FLOOR% or newer)"'))
  # Node.js's question and the download question (#326): Get-InstallPrompts holds the lines install-windows.cmd prints.
  $prompts = @(Get-InstallPrompts)
  foreach ($line in @("echo If Windows asks for an administrator's name and password and you don't have them, click No: setup then offers", 'echo another way.',
      'echo Setup can download Node.js %PIN_VERSION% from nodejs.org into the setup folder and use it for Mordecai only. That',
      'echo needs no administrator and changes nothing else on this computer.', 'choice /c YN /n /m "Download it now? Press Y to download or N to cancel: "')) {
    Expect "install-windows.cmd still prints: $line" ($cmdText.Contains($line))
    $words = ($line -replace '^echo ', '' -replace '^choice /c YN /n /m "|"$', '') -replace '%PIN_VERSION%', (Get-NodePin).Version
    Expect "Get-InstallPrompts holds the line install-windows.cmd prints: $words" (@($prompts | Where-Object { $_.Contains($words) }).Count -eq 1)
  }
  Expect 'Get-InstallPrompts: Node.js''s question ends with the admin note, then "Install it now?"' (@($prompts | Where-Object { $_ -match 'Mordecai needs Node\.js[\s\S]*another way\.\r\nInstall it now\?' }).Count -eq 1)
  # The download answer guard: a yes to "Download it now?" only with the sandbox's download folder as MORDECAI_DOWNLOAD_DIR.
  $sandboxDownloads = Join-Path $scratch 'sandbox\harness\downloads'
  $downloadYes = @(@{ Prompt = 'Download it now\? Press Y to download or N to cancel: '; Send = 'Y' })
  $downloadNo = @(@{ Prompt = 'Download it now\? Press Y to download or N to cancel: '; Send = 'N' })
  $refused = Get-UnsafeDownloadAnswer $downloadYes '' $sandboxDownloads
  Expect "a yes to the download without MORDECAI_DOWNLOAD_DIR is refused (got: $refused)" ($refused -match 'for real')
  Expect 'a yes to the download with another folder is refused' ($null -ne (Get-UnsafeDownloadAnswer $downloadYes (Join-Path $scratch 'elsewhere') $sandboxDownloads))
  Expect 'a yes to the download with the sandbox''s folder is allowed' ($null -eq (Get-UnsafeDownloadAnswer $downloadYes $sandboxDownloads $sandboxDownloads))
  Expect 'a yes to the download with the sandbox''s folder, written with a trailing \, is allowed' ($null -eq (Get-UnsafeDownloadAnswer $downloadYes "$sandboxDownloads\" $sandboxDownloads))
  Expect 'a no to the download without MORDECAI_DOWNLOAD_DIR is allowed' ($null -eq (Get-UnsafeDownloadAnswer $downloadNo '' $sandboxDownloads))
  Expect 'a catch-all yes reaches the download question: refused without the folder' ($null -ne (Get-UnsafeDownloadAnswer $catchAllYes '' $sandboxDownloads))
  Expect 'a yes to "Install it now?" is not an answer to the download question' ($null -eq (Get-UnsafeDownloadAnswer $yes '' $sandboxDownloads))
  Expect 'a yes to the download is not an answer to "Install it now?"' ($null -eq (Get-UnsafeWingetAnswer $downloadYes $realFirst $standIn))
  Expect 'Get-DownloadRisk: a yes without the folder is refused where it is typed' ($null -ne (Get-DownloadRisk 'Y' '' $sandboxDownloads))
  Expect 'Get-DownloadRisk: a yes with the folder is allowed where it is typed' ($null -eq (Get-DownloadRisk 'y' $sandboxDownloads $sandboxDownloads))
  Expect 'Get-DownloadRisk: a yes in a run that passes no sandbox folder is refused' ($null -ne (Get-DownloadRisk 'Y' $sandboxDownloads ''))
  # Download in a dialog: the run's MORDECAI_DOWNLOAD_DIR against the sandbox's folder, both passed (a phase's Env can change the first).
  Expect 'Download in a dialog without MORDECAI_DOWNLOAD_DIR is refused' ($null -ne (Get-ClickRisk 'Download' $standInFirst $standIn 0 '' $sandboxDownloads))
  Expect 'Download in a dialog whose MORDECAI_DOWNLOAD_DIR is another folder is refused' ($null -ne (Get-ClickRisk 'Download' $standInFirst $standIn 0 (Join-Path $scratch 'elsewhere') $sandboxDownloads))
  Expect 'Download in a dialog in a run that passes no sandbox folder is refused' ($null -ne (Get-ClickRisk 'Download' $standInFirst $standIn 0 $sandboxDownloads ''))
  Expect 'Download in a dialog with the sandbox''s folder is allowed' ($null -eq (Get-ClickRisk 'Download' $standInFirst $standIn 0 $sandboxDownloads $sandboxDownloads))
  # Where the answer is typed, the same test runs on the run's real PATH.
  Expect 'Get-WingetRisk: a yes with the real winget first is refused' ($null -ne (Get-WingetRisk 'Y' $realFirst $standIn))
  Expect 'Get-WingetRisk: a yes with the stand-in first is allowed' ($null -eq (Get-WingetRisk 'y' $standInFirst $standIn))
  Expect 'Get-WingetRisk: a no is allowed whatever is on PATH' ($null -eq (Get-WingetRisk 'N' $realFirst $standIn))
  Expect 'Get-WingetRisk: a yes in a run with no stand-in is refused even when a winget is first' ($null -ne (Get-WingetRisk 'Y' $standInFirst ''))
  # The PowerShell route's "Install it now?" dialog: Install is clicked only while the stand-in winget is first on the run's
  # PATH and has had no call yet in this run (Get-ClickRisk, which Invoke-DialogRule calls before any click).
  Expect 'Install with the real winget first is refused' ($null -ne (Get-ClickRisk 'Install' $realFirst $standIn 0 ''))
  Expect 'Install with no winget on PATH is refused' ($null -ne (Get-ClickRisk 'Install' $system $standIn 0 ''))
  Expect 'Install in a run with no stand-in is refused' ($null -ne (Get-ClickRisk 'Install' $standInFirst '' 0 ''))
  $second = Get-ClickRisk 'Install' $standInFirst $standIn 1 ''
  Expect "Install on the stand-in's second call is refused (got: $second)" ($second -match 'second')
  Expect "Install on the stand-in's first call, with the stand-in first, is allowed" ($null -eq (Get-ClickRisk 'Install' $standInFirst $standIn 0 ''))
  Expect 'Open download page stays refused' ($null -ne (Get-ClickRisk 'Open download page' $standInFirst $standIn 0 ''))
  Expect 'OK is allowed whatever is on PATH' ($null -eq (Get-ClickRisk 'OK' $realFirst $standIn 3 ''))
  $clicked = try { Invoke-DialogRule $null @{ Click = 'Install' } @{ Path = $realFirst; StandInDir = $standIn; WingetCalls = 0 }; 'no error' } catch { $_.Exception.Message }
  Expect "a dialog rule that clicks Install with the real winget first is refused before any click (got: $clicked)" ($clicked -match "may not click 'Install'")
  $clicked = try { Invoke-DialogRule $null @{ Click = 'Install' }; 'no error' } catch { $_.Exception.Message }
  Expect "a dialog rule that clicks Install in a run with no stand-in is refused (got: $clicked)" ($clicked -match "may not click 'Install'")
  $clicked = try { Invoke-DialogRule $null @{ Click = 'Open download page' }; 'no error' } catch { $_.Exception.Message }
  Expect "a dialog rule that clicks Open download page is refused (got: $clicked)" ($clicked -match "may not click 'Open download page'")

  # The PATH rebuild guard: install-windows.ps1 rebuilds PATH from this computer's saved PATH after a winget code that went in,
  # which the harness can't sandbox. A PowerShell-route bare phase must answer every id the installer can ask for with a code
  # that didn't go in, and the installer under test must read winget's code before it rebuilds PATH.
  $failing = @{ 'Git.Git' = @{ Code = '0x8A15003A'; Says = 'Operation is blocked by Group Policy' }; 'OpenJS.NodeJS.LTS' = @{ Code = '0x8A15010C'; Says = 'You cancelled the installation' } }
  $todayInstallProgram = @'
function Install-Program([string]$name, [string]$wingetId, [string]$page) {
  if (Test-Command 'winget') {
    if (-not (Confirm-Step "Mordecai needs $name. Install it now?`r`n`r`nWindows may ask for permission; click Yes." 'Install')) { Stop-Cancelled }
    Write-Step "Installing $name"
    & winget install --id $wingetId -e --silent --accept-package-agreements --accept-source-agreements
    Update-Path
  } else {
    exit 0
  }
}
'@ -replace "`r`n", "`n"
  $fixedInstallProgram = $todayInstallProgram.Replace("    Update-Path`n", "    `$code = `$LASTEXITCODE`n    if (`$code -eq 0 -or `$WingetWentIn -contains `$code) { Update-Path; `$script:WingetHex = ''; return }`n    `$script:WingetHex = '{0:X8}' -f `$code`n")
  Expect 'the PATH rebuild guard allows every id failing with the fixed Install-Program' ($null -eq (Get-PathRebuildRisk $failing $fixedInstallProgram))
  $exitZero = @{ 'Git.Git' = $failing['Git.Git']; 'OpenJS.NodeJS.LTS' = @{ Code = '0x00000000'; Says = 'Successfully installed' } }
  Expect 'the PATH rebuild guard refuses an exit-0 answer' ($null -ne (Get-PathRebuildRisk $exitZero $fixedInstallProgram))
  Expect 'the PATH rebuild guard refuses an id with no answer (the stand-in exits 0)' ($null -ne (Get-PathRebuildRisk @{ 'Git.Git' = $failing['Git.Git'] } $fixedInstallProgram))
  $wentIn = @{ 'Git.Git' = @{ Code = '0x8a150061'; Says = 'Package is already installed' }; 'OpenJS.NodeJS.LTS' = $failing['OpenJS.NodeJS.LTS'] }
  Expect 'the PATH rebuild guard refuses a went-in code' ($null -ne (Get-PathRebuildRisk $wentIn $fixedInstallProgram))
  $userGit = @{ 'Git.Git' = @{ UserGit = $true }; 'OpenJS.NodeJS.LTS' = $failing['OpenJS.NodeJS.LTS'] }
  Expect 'the PATH rebuild guard refuses a user-Git answer' ($null -ne (Get-PathRebuildRisk $userGit $fixedInstallProgram))
  $todayRisk = Get-PathRebuildRisk $failing $todayInstallProgram
  Expect "the PATH rebuild guard refuses today's Install-Program text (got: $todayRisk)" ($todayRisk -match 'Update-Path')
  Expect 'the PATH rebuild guard refuses an installer with no Install-Program' ($null -ne (Get-PathRebuildRisk $failing 'Write-Host hi'))
  # A computer with no winget (#327) asks winget nothing, so nothing rebuilds PATH; it carries no answers.
  Expect 'the PATH rebuild guard allows a computer with no winget' ($null -eq (Get-PathRebuildRisk $null $todayInstallProgram -NoWinget))
  Expect 'the PATH rebuild guard refuses a computer with no winget that carries answers' ($null -ne (Get-PathRebuildRisk $failing $fixedInstallProgram -NoWinget))
  # The harness's went-in codes are the installers' (the installer lint holds the two shells' lists equal).
  Expect "the harness's went-in codes are install-windows.cmd's" ($cmdText.Contains("set `"WINGET_WENT_IN=$($WingetWentIn -join ' ')`""))
  # A bare computer has no npm shim (npm needs Node.js); the other runs do.
  $shimSandbox = [pscustomobject]@{ Harness = Join-Path $scratch 'shim-sandbox' }
  New-Item -ItemType Directory -Force -Path $shimSandbox.Harness | Out-Null
  $bareShims = @(New-Shims $shimSandbox -FakeBuild -Bare)
  Expect "a bare computer's shims hold no npm (got: $bareShims)" ($bareShims.Count -eq 0 -and -not (Test-Path (Join-Path $shimSandbox.Harness 'shim-npm')))
  $shims = @(New-Shims $shimSandbox -FakeBuild)
  Expect "another run's shims hold the npm shim (got: $shims)" ($shims.Count -eq 1 -and (Test-Path (Join-Path $shims[0] 'npm.cmd')))

  # The stand-in winget records what it was asked and installs nothing, whatever the arguments hold.
  $built = New-StandInWinget (Join-Path $scratch 'built')
  $programFiles = & $dir 'ProgramFiles' @()
  $listing = Get-FolderListing $programFiles
  $asked = @('install', '--id', 'Git.Git', '-e', '--silent', 'a "quoted" word', '100%', 'Zoë')
  $argLine = ($asked | ForEach-Object { if ($_ -match '[\s"]') { '"' + ($_ -replace '"', '\"') + '"' } else { $_ } }) -join ' '
  # Started as the installer starts it on a bare computer: ProgramFiles names the sandbox folder.
  $env:HARNESS_WINGET_LOG = $built.Log
  $realProgramFiles = $env:ProgramFiles
  $env:ProgramFiles = $programFiles
  try { $p = Start-Process -FilePath $built.Exe -ArgumentList $argLine -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $scratch 'winget-out.txt') } finally { Remove-Item Env:HARNESS_WINGET_LOG; $env:ProgramFiles = $realProgramFiles }
  Expect "the stand-in winget exits 0 (got: $($p.ExitCode))" ($p.ExitCode -eq 0)
  $calls = @(Read-JsonLines $built.Log)
  Expect "the stand-in winget logs one call (got: $($calls.Count))" ($calls.Count -eq 1)
  Expect "the stand-in winget logs its arguments exactly (got: $($calls[0].argv -join ' | '))" ($calls.Count -eq 1 -and ($calls[0].argv -join '|') -eq ($asked -join '|'))
  Expect 'the stand-in winget installs nothing in the sandbox Program Files folder' (((Get-FolderListing $programFiles) -join "`n") -eq ($listing -join "`n"))
  # The check above can fail: the listing of a folder that gained a file differs.
  [IO.File]::WriteAllText((Join-Path $programFiles 'installed.txt'), 'x')
  Expect 'a sandbox Program Files folder that gained a file lists differently' (((Get-FolderListing $programFiles) -join "`n") -ne ($listing -join "`n"))
  Remove-Item -LiteralPath (Join-Path $programFiles 'installed.txt')
  # Its answer per package id: the code and the line real winget prints; another id keeps today's answer.
  $answers = Write-WingetAnswers (Join-Path $scratch 'answers') @{ 'Git.Git' = @{ Code = '0x8A15003A'; Says = 'Operation is blocked by Group Policy' } }
  $env:HARNESS_WINGET_LOG = $built.Log
  $env:HARNESS_WINGET_ANSWERS = $answers
  try {
    $blocked = Start-Process -FilePath $built.Exe -ArgumentList 'install --id Git.Git -e --silent' -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $scratch 'winget-blocked.txt')
    $other = Start-Process -FilePath $built.Exe -ArgumentList 'install --id OpenJS.NodeJS.LTS -e --silent' -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $scratch 'winget-other.txt')
  } finally { Remove-Item Env:HARNESS_WINGET_LOG, Env:HARNESS_WINGET_ANSWERS }
  Expect "the stand-in winget answers Git.Git with 0x8A15003A (got: $('0x{0:X8}' -f $blocked.ExitCode))" (('{0:X8}' -f $blocked.ExitCode) -eq '8A15003A')
  Expect 'the stand-in winget prints the answer''s line' ((Get-Content -Raw (Join-Path $scratch 'winget-blocked.txt')).Trim() -eq 'Operation is blocked by Group Policy')
  Expect "the stand-in winget answers an id with no answer as today (got: $($other.ExitCode))" ($other.ExitCode -eq 0)
  # Its user-Git answer: a stub git.exe in the per-user Git folder HARNESS_WINGET_USER_GIT names (the sandbox's), exit 0, as
  # Git for Windows installs for a standard user. Nothing in Program Files; never over a git.exe already there; never without the folder.
  $userGitDir = Join-Path $scratch 'local\Programs\Git\cmd'
  $userGitAnswers = Write-WingetAnswers (Join-Path $scratch 'answers-user-git') @{ 'Git.Git' = @{ UserGit = $true } }
  $runUserGit = {
    param([string]$Dir, [string]$Out)
    $env:HARNESS_WINGET_LOG = $built.Log
    $env:HARNESS_WINGET_ANSWERS = $userGitAnswers
    if ($Dir) { $env:HARNESS_WINGET_USER_GIT = $Dir }
    $env:ProgramFiles = $programFiles
    try { Start-Process -FilePath $built.Exe -ArgumentList 'install --id Git.Git -e --silent' -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $scratch $Out) -RedirectStandardError (Join-Path $scratch "$Out.err") }
    finally { Remove-Item Env:HARNESS_WINGET_LOG, Env:HARNESS_WINGET_ANSWERS, Env:HARNESS_WINGET_USER_GIT -ErrorAction SilentlyContinue; $env:ProgramFiles = $realProgramFiles }
  }
  $noDir = & $runUserGit '' 'winget-user-git-nodir.txt'
  Expect "the stand-in winget's user-Git answer refuses to run without HARNESS_WINGET_USER_GIT (got: $($noDir.ExitCode))" ($noDir.ExitCode -eq 2)
  $userGit = & $runUserGit $userGitDir 'winget-user-git.txt'
  $stub = Join-Path $userGitDir 'git.exe'
  Expect "the stand-in winget's user-Git answer exits 0 (got: $($userGit.ExitCode))" ($userGit.ExitCode -eq 0)
  Expect 'the stand-in winget''s user-Git answer writes git.exe into the per-user Git folder it is given' (Test-Path -LiteralPath $stub)
  Expect 'the stand-in winget''s user-Git answer leaves the sandbox Program Files folder as it was' (((Get-FolderListing $programFiles) -join "`n") -eq ($listing -join "`n"))
  if (Test-Path -LiteralPath $stub) {
    $version = "$(& $stub --version)".Trim()
    Expect "the stub Git answers --version as a Windows Git (got: $version)" ($version -match '^git version 2\.\d+\.\d+\.windows\.\d+$')
    & $stub status 2>$null | Out-Null
    Expect "the stub Git runs nothing else (exit 1, got: $LASTEXITCODE)" ($LASTEXITCODE -eq 1)
    $stamp = (Get-Item -LiteralPath $stub).LastWriteTimeUtc
    $again = & $runUserGit $userGitDir 'winget-user-git-again.txt'
    Expect "the stand-in winget's user-Git answer refuses to write over a git.exe already there (got: $($again.ExitCode))" ($again.ExitCode -eq 2 -and (Get-Item -LiteralPath $stub).LastWriteTimeUtc -eq $stamp)
  }
  # The per-user Git folder of a sandbox, where the user-Git answer and a Git already there (Add-UserGitStub) both go.
  $stubSandbox = [pscustomobject]@{ Dir = Join-Path $scratch 'stub-sandbox'; Local = Join-Path $scratch 'stub-sandbox\home\AppData\Local'; Harness = Join-Path $scratch 'stub-sandbox\harness' }
  Expect "a sandbox's per-user Git folder is Programs\Git\cmd under its local app-data folder (got: $(Get-UserGitDir $stubSandbox))" ((Get-UserGitDir $stubSandbox) -eq (Join-Path $stubSandbox.Local 'Programs\Git\cmd'))
  New-StandInWinget (Join-Path $stubSandbox.Harness 'shim-winget') | Out-Null
  Add-UserGitStub $stubSandbox
  Expect 'Add-UserGitStub puts the stub Git in the sandbox''s per-user Git folder' (Test-Path -LiteralPath (Join-Path (Get-UserGitDir $stubSandbox) 'git.exe'))

  # The checks after a bare run: one install request for the ids the scenario names, and Program Files as it was.
  $install = { param($id) [pscustomobject]@{ argv = @('install', '--id', $id, '-e', '--silent', '--accept-package-agreements', '--accept-source-agreements') } }
  $okRun = @(Test-BareComputer -WingetCalls @(& $install 'Git.Git') -WingetIds @('Git.Git') -ProgramFilesBefore $listing -ProgramFilesAfter $listing)
  Expect "one request for the Git package id passes (got: $okRun)" ($okRun.Count -eq 0)
  $none = @(Test-BareComputer -WingetCalls @() -WingetIds @('Git.Git') -ProgramFilesBefore $listing -ProgramFilesAfter $listing)
  Expect "no winget request at all fails (got: $none)" ($none.Count -eq 1 -and $none[0] -match 'Git\.Git')
  $twice = @(Test-BareComputer -WingetCalls @((& $install 'Git.Git'), (& $install 'Git.Git')) -WingetIds @('Git.Git') -ProgramFilesBefore $listing -ProgramFilesAfter $listing)
  Expect "a second request fails (got: $twice)" ($twice.Count -eq 1)
  $wrongId = @(Test-BareComputer -WingetCalls @(& $install 'Git.GitHub') -WingetIds @('Git.Git') -ProgramFilesBefore $listing -ProgramFilesAfter $listing)
  Expect "another package id fails (got: $wrongId)" ($wrongId.Count -eq 1)
  $notInstall = @(Test-BareComputer -WingetCalls @([pscustomobject]@{ argv = @('upgrade', '--id', 'Git.Git') }) -WingetIds @('Git.Git') -ProgramFilesBefore $listing -ProgramFilesAfter $listing)
  Expect "a request that is not an install fails (got: $notInstall)" ($notInstall.Count -eq 1)
  $changed = @(Test-BareComputer -WingetCalls @(& $install 'Git.Git') -WingetIds @('Git.Git') -ProgramFilesBefore $listing -ProgramFilesAfter @('Git\cmd\git.exe|0'))
  Expect "a changed Program Files folder fails (got: $changed)" ($changed.Count -eq 1 -and $changed[0] -match 'Program Files')
} finally { Remove-Item -LiteralPath $scratch -Recurse -Force -ErrorAction SilentlyContinue }

# ---- Git's credential helpers: only the stand-in (fake-git.mjs) may answer, and a stop shows no private text ----

# Git's trace (GIT_TRACE) of a run: the stand-in helper alone passes; Git Credential Manager, or any helper a path names, is red.
$gitScratch = Join-Path ([IO.Path]::GetTempPath()) "mordecai-selftest-git-$PID"
New-Item -ItemType Directory -Force -Path $gitScratch | Out-Null
try {
  $traced = [pscustomobject]@{ GitTrace = (Join-Path $gitScratch 'git-trace.txt') }
  $standIn = @(
    "16:24:48.589654 git.c:476               trace: built-in: git push -u origin HEAD"
    "16:24:48.591653 run-command.c:674       trace: run_command: '`"C:/Program Files/nodejs/node.exe`" `"E:/repo/tests/installer/fake-git.mjs`" credential get'"
    "16:24:48.591653 run-command.c:935       trace: start_command: 'C:/Program Files/Git/usr/bin/sh.exe' -c '`"C:/Program Files/nodejs/node.exe`" `"E:/repo/tests/installer/fake-git.mjs`" credential get' '`"C:/Program Files/nodejs/node.exe`" `"E:/repo/tests/installer/fake-git.mjs`" credential get'"
    "16:24:48.699750 git.c:476               trace: built-in: git config --add credential.helper ''"
    "16:24:48.699750 git.c:476               trace: built-in: git credential fill"
  )
  $helperCases = @(
    @{ What = 'the stand-in alone'; Lines = $standIn; Want = 0 }
    @{ What = 'Git Credential Manager as well'; Lines = $standIn + @("16:24:48.591653 run-command.c:674       trace: run_command: 'git credential-manager get'", "16:24:48.621173 git.c:776               trace: exec: git-credential-manager get"); Want = 2 }
    @{ What = 'a helper a path names'; Lines = $standIn + @("16:24:48.591653 run-command.c:674       trace: run_command: 'C:/tools/creds.bat store'"); Want = 1 }
    @{ What = 'no trace at all'; Lines = $null; Want = 0 }
  )
  foreach ($t in $helperCases) {
    Remove-Item -LiteralPath $traced.GitTrace -Force -ErrorAction SilentlyContinue
    if ($null -ne $t.Lines) { [IO.File]::WriteAllText($traced.GitTrace, (@($t.Lines) -join "`n") + "`n") }
    $got = @(Test-CredentialHelpers $traced)
    Expect "credential helpers ($($t.What)): want $($t.Want) found, got $($got.Count): $($got -join ' | ')" ($got.Count -eq $t.Want)
  }
} finally { Remove-Item -LiteralPath $gitScratch -Recurse -Force -ErrorAction SilentlyContinue }

# What a stop must never show: the stand-in host's address, an id, the sandbox's user folder (either slash).
$privateSandbox = [pscustomobject]@{ Home = 'C:\Temp\mordecai-harness\upload-blocked-ps-1\home' }
$cleanStop = "Setup stopped.`r`n`r`nCouldn't upload your copy to Microsoft. Your organization blocked this sign-in. Git said: fatal: Authentication failed for '<address>'"
Expect 'a stop with every private detail hidden passes' (@(Test-NoPrivateText $cleanStop $privateSandbox).Count -eq 0)
foreach ($leak in @("fatal: Authentication failed for 'http://127.0.0.1:61234/a.git/'", 'the repository 5a1c7e6b-2f3d-4c8a-9b1e-0d2c3b4a5f6e',
    "could not open 'C:\Temp\mordecai-harness\upload-blocked-ps-1\home\Documents'", "could not open 'C:/Temp/mordecai-harness/upload-blocked-ps-1/home/Documents'")) {
  Expect "a stop showing '$leak' is red" (@(Test-NoPrivateText "$cleanStop $leak" $privateSandbox).Count -eq 1)
}

# ShareLater: the setup folder's 'share-later' setting must read as the scenario says, read as setup reads it (first line, trimmed, any case).
$shareScratch = Join-Path ([IO.Path]::GetTempPath()) "mordecai-selftest-sharelater-$PID"
New-Item -ItemType Directory -Force -Path $shareScratch | Out-Null
try {
  $shareBox = [pscustomobject]@{ Setup = $shareScratch }
  $shareFile = Join-Path $shareScratch 'share-later'
  Expect 'no share-later file is absent, as a scenario saying absent wants' (@(Test-ShareLater $shareBox 'absent').Count -eq 0)
  Expect 'no share-later file is red when the scenario says yes' (@(Test-ShareLater $shareBox 'yes').Count -eq 1)
  foreach ($text in @("yes`r`n", "yes`n", ' YES ', "Yes`r`nand a second line")) {
    [IO.File]::WriteAllText($shareFile, $text)
    Expect "share-later written as '$($text -replace '\r', '\r' -replace '\n', '\n')' reads yes" (@(Test-ShareLater $shareBox 'yes').Count -eq 0)
    Expect "share-later written as '$($text -replace '\r', '\r' -replace '\n', '\n')' is red when the scenario says absent" (@(Test-ShareLater $shareBox 'absent').Count -eq 1)
  }
  foreach ($text in @('no', "`r`nyes", 'yes please')) {
    [IO.File]::WriteAllText($shareFile, $text)
    Expect "share-later written as '$($text -replace '\r', '\r' -replace '\n', '\n')' is not yes: red when the scenario says yes" (@(Test-ShareLater $shareBox 'yes').Count -eq 1)
  }
} finally { Remove-Item -LiteralPath $shareScratch -Recurse -Force -ErrorAction SilentlyContinue }

# ---- Where the app folder goes (Folder), and the checks beside it: the network form, the Windows folder, npm ----

$folderScratch = Join-Path ([IO.Path]::GetTempPath()) "mordecai-selftest-folder-$PID"
New-Item -ItemType Directory -Force -Path $folderScratch | Out-Null
try {
  # A made-up release zip (Mordecai-9.9.9/ with the two files the entries start) and a made-up sandbox.
  $release = Join-Path $folderScratch 'release\Mordecai-9.9.9'
  New-Item -ItemType Directory -Force -Path $release | Out-Null
  [IO.File]::WriteAllText((Join-Path $release 'Install-Mordecai.cmd'), "@echo off`r`n")
  [IO.File]::WriteAllText((Join-Path $release 'Get-Mordecai.cmd'), "@echo off`r`n")
  $zip = Join-Path $folderScratch 'Mordecai.zip'
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [IO.Compression.ZipFile]::CreateFromDirectory((Join-Path $folderScratch 'release'), $zip, [IO.Compression.CompressionLevel]::Fastest, $false)
  $fixture = [pscustomobject]@{ Dir = Join-Path $folderScratch 'sandbox'; Home = Join-Path $folderScratch 'sandbox\home'; Harness = Join-Path $folderScratch 'sandbox\harness' }
  foreach ($d in 'home\Documents', 'home\Downloads', 'harness') { New-Item -ItemType Directory -Force -Path (Join-Path $fixture.Dir $d) | Out-Null }

  # Folder: the app folder relative to the sandbox, unzipped only when missing, the file the harness starts inside it; the user
  # folder stays as it was. A name with an &, a ^, a ; or a [ ] is a name, not a pattern.
  foreach ($name in 'OneDrive - Smith & Jones\Documents\Mordecai', 'a^b;c\Mordecai', 'Smith [Jones]\Documents\Mordecai') {
    $entry = Get-PackageEntry $fixture ([pscustomobject]@{ Folder = $name }) $zip '9.9.9'
    $want = [IO.Path]::GetFullPath((Join-Path $fixture.Dir $name))
    Expect "Folder '$name': the started file is Install-Mordecai.cmd in that folder (got: $($entry.File))" ($entry.File -eq (Join-Path $want 'Install-Mordecai.cmd') -and $entry.AppDir -eq $want -and (Test-Path -LiteralPath $entry.File))
    [IO.File]::WriteAllText((Join-Path $want 'kept.txt'), 'x')
    $again = Get-PackageEntry $fixture ([pscustomobject]@{ Folder = $name }) $zip '9.9.9'
    Expect "Folder '$name': a folder that is there is not unzipped again" ($again.AppDir -eq $want -and (Test-Path -LiteralPath (Join-Path $want 'kept.txt')))
    $getter = Get-GetterEntry $fixture ([pscustomobject]@{ Folder = $name }) $zip '9.9.9'
    Expect "Folder '$name': get-mordecai starts the getter in Downloads, with that folder as the app folder (got: $($getter.AppDir))" ($getter.AppDir -eq $want -and $getter.File -eq (Join-Path $fixture.Home 'Downloads\Get-Mordecai.cmd') -and (Test-Path -LiteralPath $getter.File))
  }
  $madeFor = Get-GetterEntry $fixture ([pscustomobject]@{ Folder = 'a & b\Fresh\Mordecai' }) $zip '9.9.9'
  Expect "Folder: get-mordecai makes the folder when it is missing, so the getter honours MORDECAI_DIR (got: $($madeFor.AppDir))" ((Test-Path -LiteralPath $madeFor.AppDir -PathType Container) -and @(Get-ChildItem -LiteralPath $madeFor.AppDir -Force).Count -eq 0)
  Expect 'Folder: the user folder, setup folder and temporary folder stay clean (Documents holds nothing)' (@(Get-ChildItem -LiteralPath (Join-Path $fixture.Home 'Documents') -Force).Count -eq 0)
  $plain = Get-PackageEntry $fixture ([pscustomobject]@{}) $zip '9.9.9'
  Expect "no Folder: the package entry is as it was, Documents\Mordecai-<version> in the user folder (got: $($plain.AppDir))" ($plain.AppDir -eq (Join-Path $fixture.Home 'Documents\Mordecai-9.9.9') -and (Test-Path -LiteralPath $plain.File))
  Expect 'no Folder: the getter entry is as it was, Mordecai in the user folder' ((Get-GetterEntry $fixture ([pscustomobject]@{}) $zip '9.9.9').AppDir -eq (Join-Path $fixture.Home 'Mordecai'))
  foreach ($bad in 'C:\Mordecai', '..\Mordecai', 'a\..\..\b') {
    $refused = try { Resolve-AppFolder $fixture $bad; 'no error' } catch { $_.Exception.Message }
    Expect "Folder '$bad' is refused (got: $refused)" ($refused -match 'inside the sandbox')
  }

  # Network: the folder's network form, and why a run from it can't go ahead (harness failure, exit code 2, never green or red).
  Expect "the network form of a path on E: is \\<this computer>\E$\... (got: $(Get-NetworkForm 'e:\a b\c'))" ((Get-NetworkForm 'e:\a b\c') -eq "\\$env:COMPUTERNAME\E`$\a b\c")
  Expect 'the host is a parameter (a file server stands in for it by name)' ((Get-NetworkForm 'e:\a' 'fileserver') -eq '\\fileserver\E$\a')
  Expect 'no problem on a computer that opens its share, not elevated' ($null -eq (Get-NetworkRunProblem 'E:\x\y' $false { param($share) $true }))
  $noShare = Get-NetworkRunProblem 'E:\x\y' $false { param($share) $false }
  Expect "a computer that can't open the share is a problem that names the share (got: $noShare)" ($noShare -match [regex]::Escape("\\$env:COMPUTERNAME\E`$") -and $noShare -match "can't open")
  $elevated = Get-NetworkRunProblem 'E:\x\y' $true { param($share) $true }
  Expect "an elevated run is a problem that says why (got: $elevated)" ($elevated -match 'elevated' -and $elevated -match 'Windows folder')
  $elevatedOnly = Get-ElevatedRunProblem $true 'x'
  Expect "an elevated run is refused for a WindowsFolder phase too, and a normal one is not (got: $elevatedOnly)" ($elevatedOnly -match 'elevated' -and $null -eq (Get-ElevatedRunProblem $false 'x'))
  Expect 'the fallback folders are the Windows folder and Windows PowerShell''s own' ((Get-FallbackFolders).Count -eq 2 -and (Get-FallbackFolders)[1] -like '*\WindowsPowerShell\v1.0')
  # A whole run on a computer that is elevated, or can't open its share, ends with exit code 2 and the reason: never green or red.
  # The elevated check comes first (harness.psm1: Get-NetworkRunProblem), so the no-share reason shows only on a computer that is not
  # elevated; on an elevated one (GitHub's hosted Windows machines) a no-share run says the run is elevated. Read before the fixture is set.
  $realElevated = Test-Elevated
  $noShareSays = if ($realElevated) { 'this run is elevated' } else { "can't open the administrative share" }
  foreach ($case in @(@{ Fixture = 'elevated'; Says = 'this run is elevated' }, @{ Fixture = 'no-share'; Says = $noShareSays })) {
    $env:MORDECAI_HARNESS_FIXTURE = $case.Fixture
    try { $ran = (& pwsh -NoProfile -File (Join-Path $PSScriptRoot 'run.ps1') -Scenario 'unc-ps' 2>&1) -join "`n"; $ranExit = $LASTEXITCODE } finally { Remove-Item Env:MORDECAI_HARNESS_FIXTURE -ErrorAction SilentlyContinue }
    $shown = if ($case.Fixture -eq 'no-share' -and $realElevated) { ' (this computer is elevated, so the elevated reason comes first and the no-share reason can''t be shown here)' } else { '' }
    Expect "a $($case.Fixture) computer ends a network scenario with exit code 2 and the reason$shown (exit $ranExit; $ran)" ($ranExit -eq 2 -and $ran -match 'VERDICT: error' -and $ran -match [regex]::Escape($case.Says))
  }
  # run.ps1 throws the problem for a Network phase, which ends the run as a harness failure (VERDICT: error, exit code 2).
  $liveProblem = Get-NetworkRunProblem (Join-Path $fixture.Dir 'x') (Test-Elevated)
  Expect "this computer's own share opens when the run is not elevated (got: $liveProblem)" ((Test-Elevated) -or $null -eq $liveProblem)

  # The Windows folder: none of the four files the stand-ins write may appear there. Red on a fixture with one in it.
  $windows = Join-Path $folderScratch 'windows'
  New-Item -ItemType Directory -Force -Path $windows | Out-Null
  $windowsBefore = @(Get-WindowsFolderFootprint $windows)
  Expect 'a Windows folder with none of the four: green' (@(Test-WindowsFolderClean $windowsBefore $windows).Count -eq 0)
  foreach ($name in 'ms.config.json', 'node_modules', 'dist', '.git') {
    $path = Join-Path $windows $name
    if ($name -in 'ms.config.json') { [IO.File]::WriteAllText($path, '{}') } else { New-Item -ItemType Directory -Force -Path $path | Out-Null }
    $found = @(Test-WindowsFolderClean $windowsBefore $windows)
    Expect "$name in the Windows folder is red (got: $found)" ($found.Count -eq 1 -and $found[0] -match [regex]::Escape($name))
    Expect "$name already there before the run is not the run's" (@(Test-WindowsFolderClean @(Get-WindowsFolderFootprint $windows) $windows).Count -eq 0)
    Remove-Item -LiteralPath $path -Recurse -Force
  }

  # The no-npm-call check: red on a fixture with an npm call, green on one without.
  $npmRed = @(Test-NoNpmCalls @([pscustomobject]@{ argv = @('install') }))
  Expect "an npm call is red and names it (got: $npmRed)" ($npmRed.Count -eq 1 -and $npmRed[0] -match 'npm install')
  Expect 'no npm call is green' (@(Test-NoNpmCalls @()).Count -eq 0)
  Expect 'no npm log at all is green' (@(Test-NoNpmCalls $null).Count -eq 0)

  # FAKE_NPM_BUILD=shim: the stand-in npm's install lays a stub vite and the launcher npm's own cmd-shim writes; `run build` goes to
  # the real npm, which runs `vite build` through cmd.exe against that launcher. In a folder named with an & it exits 1 (cmd
  # cuts the launcher's path at the &); in a clean one it exits 0 and the stub writes dist.
  $fakeNpm = Join-Path $PSScriptRoot 'fake-npm.mjs'
  $saved = @{ Build = $env:FAKE_NPM_BUILD; Update = $env:npm_config_update_notifier; Log = $env:FAKE_NPM_LOG }
  try {
    $env:FAKE_NPM_BUILD = 'shim'; $env:npm_config_update_notifier = 'false'; Remove-Item Env:FAKE_NPM_LOG -ErrorAction SilentlyContinue
    foreach ($case in @(@{ Name = 'Smith & Jones'; Exit = 1 }, @{ Name = 'clean'; Exit = 0 })) {
      $app = Join-Path $folderScratch "$($case.Name)\app"
      New-Item -ItemType Directory -Force -Path $app | Out-Null
      [IO.File]::WriteAllText((Join-Path $app 'package.json'), '{ "name": "app", "version": "1.0.0", "scripts": { "build": "vite build" } }')
      Push-Location -LiteralPath $app
      try {
        $installed = (& node $fakeNpm install 2>&1) -join "`n"
        $installExit = $LASTEXITCODE
        $built = (& node $fakeNpm run build 2>&1) -join "`n"
        $buildExit = $LASTEXITCODE
      } finally { Pop-Location }
      Expect "shim mode, folder '$($case.Name)': the install lays the stub vite and its launchers (exit $installExit; $installed)" ($installExit -eq 0 -and (Test-Path -LiteralPath (Join-Path $app 'node_modules\.bin\vite.cmd')) -and (Test-Path -LiteralPath (Join-Path $app 'node_modules\vite\package.json')))
      Expect "shim mode, folder '$($case.Name)': the build exits $($case.Exit) (got $buildExit; $built)" ($buildExit -eq $case.Exit)
      Expect "shim mode, folder '$($case.Name)': dist is $(if ($case.Exit -eq 0) { 'written' } else { 'not written' })" ((Test-Path -LiteralPath (Join-Path $app 'dist\index.html')) -eq ($case.Exit -eq 0))
      if ($case.Exit -eq 1) { Expect "shim mode in an & folder fails the way a Manager sees it: cmd says it is not recognized (got: $built)" ($built -match 'is not recognized as an internal or external command') }
    }
    # Without the mode the stand-in npm is the plain fake: no launcher, and the build passes in the same & folder.
    Remove-Item Env:FAKE_NPM_BUILD
    $app = Join-Path $folderScratch 'Smith & Jones\plain'
    New-Item -ItemType Directory -Force -Path $app | Out-Null
    [IO.File]::WriteAllText((Join-Path $app 'package.json'), '{ "name": "app", "version": "1.0.0", "scripts": { "build": "vite build" } }')
    Push-Location -LiteralPath $app
    try { & node $fakeNpm install *> $null; & node $fakeNpm run build *> $null; $plainExit = $LASTEXITCODE } finally { Pop-Location }
    Expect "without the mode the fake build passes in an & folder, as it always did (exit $plainExit)" ($plainExit -eq 0 -and -not (Test-Path -LiteralPath (Join-Path $app 'node_modules\.bin\vite.cmd')))
  } finally {
    foreach ($pair in @(@('FAKE_NPM_BUILD', $saved.Build), @('npm_config_update_notifier', $saved.Update), @('FAKE_NPM_LOG', $saved.Log))) {
      if ($null -eq $pair[1]) { Remove-Item "Env:$($pair[0])" -ErrorAction SilentlyContinue } else { Set-Item "Env:$($pair[0])" $pair[1] }
    }
  }
} finally { Remove-Item -LiteralPath $folderScratch -Recurse -Force -ErrorAction SilentlyContinue }

# ---- A refused icon folder (spec #280): the deny hook, the key that names the folders expected empty, the sandbox's removal ----

$iconScratch = Join-Path ([IO.Path]::GetTempPath()) "mordecai-selftest-icons-$PID"
$iconBox = [pscustomobject]@{ Dir = (Join-Path $iconScratch 'sandbox'); Icons = (Join-Path $iconScratch 'sandbox\icons'); Denied = [Collections.Generic.List[string]]::new() }
foreach ($d in 'Desktop', 'Programs') { New-Item -ItemType Directory -Force -Path (Join-Path $iconBox.Icons $d) | Out-Null }
try {
  # The hook denies the current user the right to create files in the named sandbox folders, and refuses any other folder.
  Set-IconFolderDenied $iconBox @('Desktop')
  $made = $true
  try { [IO.File]::WriteAllText((Join-Path $iconBox.Icons 'Desktop\a.txt'), 'x') } catch { $made = $false }
  Expect 'a denied icon folder refuses a new file' (-not $made)
  $made = $true
  try { [IO.File]::WriteAllText((Join-Path $iconBox.Icons 'Programs\a.txt'), 'x') } catch { $made = $false }
  Expect 'the other icon folder still takes a new file' $made
  $outside = Join-Path $iconScratch 'elsewhere'
  New-Item -ItemType Directory -Force -Path $outside | Out-Null
  foreach ($bad in @($outside, (Join-Path $iconBox.Icons '..\..\elsewhere'), 'C:\Windows\Temp\made-up', $iconBox.Dir)) {
    $refused = $false
    try { Set-IconFolderDenied $iconBox @($bad) } catch { $refused = $true }
    Expect "the deny hook refuses a folder outside the sandbox's icon folders ($bad)" $refused
  }
  $made = $true
  try { [IO.File]::WriteAllText((Join-Path $outside 'a.txt'), 'x') } catch { $made = $false }
  Expect 'a folder the hook refused was left alone' $made
  Set-IconFolderDenied $iconBox @('Programs')
  Expect 'the hook records each folder it denied, once' ($iconBox.Denied.Count -eq 2)
  # The sandbox's removal resets the rule first, then deletes.
  Expect 'the sandbox is removed with the rule reset first' (Remove-Sandbox $iconBox)
  Expect 'no folder is left after the removal' (-not (Test-Path -LiteralPath $iconBox.Dir))
  # The key: the icon folders the install check expects to hold no icons. An unknown name is refused.
  foreach ($bad in @('Documents', 'desktop2', '', 'Start menu', '..')) {
    $refused = $false
    try { [void](Assert-IconFolders @($bad)) } catch { $refused = $true }
    Expect "the key refuses an unknown icon folder name '$bad'" $refused
  }
  Expect 'the key takes Desktop and Programs' ((Assert-IconFolders @('Desktop', 'Programs')) -join ',' -eq 'Desktop,Programs')
  Expect 'the key hands each folder on as its own name, as the runner passes them to the check' (@(Assert-IconFolders @('Desktop', 'Programs')).Count -eq 2 -and @(Assert-IconFolders @('Desktop')).Count -eq 1 -and @(Assert-IconFolders @()).Count -eq 0)
  # The icon check: the other folder is still required; a listed folder must hold none.
  $checkBox = [pscustomobject]@{ Icons = (Join-Path $iconScratch 'check'); Setup = (Join-Path $iconScratch 'check-setup') }
  foreach ($d in 'Desktop', 'Programs') { New-Item -ItemType Directory -Force -Path (Join-Path $checkBox.Icons $d) | Out-Null }
  foreach ($n in 'Update Mordecai', 'Uninstall Mordecai') { [IO.File]::WriteAllText((Join-Path $checkBox.Icons "Programs\$n.cmd"), 'x') }
  $none = @(Test-InstallIcons -Sandbox $checkBox -Route node -NoIcons @('Desktop'))
  Expect "icons only in Programs pass when the Desktop is expected empty (got: $none)" ($none.Count -eq 0)
  $both = @(Test-InstallIcons -Sandbox $checkBox -Route node)
  Expect "icons only in Programs fail when the Desktop is required (got: $both)" ($both.Count -eq 2 -and $both[0] -match 'no .Update Mordecai. icon in Desktop')
  [IO.File]::WriteAllText((Join-Path $checkBox.Icons 'Desktop\Update Mordecai.cmd'), 'x')
  $stray = @(Test-InstallIcons -Sandbox $checkBox -Route node -NoIcons @('Desktop'))
  Expect "an icon in a folder expected empty fails (got: $stray)" ($stray.Count -eq 1 -and $stray[0] -match 'Desktop')
  $missing = @(Test-InstallIcons -Sandbox $checkBox -Route node -NoIcons @('Programs', 'Desktop'))
  Expect "icons in a folder expected empty fail for each (got: $missing)" ($missing.Count -eq 3)
} finally {
  if (Test-Path -LiteralPath $iconScratch) {
    foreach ($d in 'Desktop', 'Programs') { $p = Join-Path $iconBox.Icons $d; if (Test-Path -LiteralPath $p) { Reset-IconFolderDenied $p } }
    Remove-Item -LiteralPath $iconScratch -Recurse -Force -ErrorAction SilentlyContinue
  }
}

# ---- The weekly task's refusal: install-windows.ps1's Test-AccessDeniedNumber (spec #280, review finding) ----

# Register-ScheduledTask fails with a CimException, whose HResult is the generic 0x80131500 and whose NativeErrorCode is the CIM
# enum (AccessDenied is 2), so only that enum (or the access-denied number in its error data) can mark the task "denied".
# The installer's own function is read out of the installer (not copied), then run on exceptions built as the real one is.
$installerAst = [Management.Automation.Language.Parser]::ParseFile((Join-Path $PSScriptRoot '..\..\scripts\install\install-windows.ps1'), [ref]$null, [ref]$null)
$denyParts = @($installerAst.FindAll({ param($n)
      ($n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Test-AccessDeniedNumber') -or
      ($n -is [Management.Automation.Language.AssignmentStatementAst] -and $n.Left.Extent.Text -eq '$AccessDeniedHResult') }, $true))
Expect "the installer holds Test-AccessDeniedNumber and its HResult name (found $($denyParts.Count) parts)" ($denyParts.Count -eq 2)
foreach ($part in $denyParts) { Invoke-Expression $part.Extent.Text }
$cimCtor = [Microsoft.Management.Infrastructure.CimException].GetConstructors('NonPublic,Public,Instance') | Where-Object { $_.GetParameters().Count -eq 4 }
$miResult = $cimCtor.GetParameters()[0].ParameterType
$cimError = { param($name) $cimCtor.Invoke(@([Enum]::Parse($miResult, $name), 'x', $null, 'x')) }
if ($denyParts.Count -eq 2) {
  Expect 'a CimException for ACCESS_DENIED is access denied' (Test-AccessDeniedNumber (& $cimError 'ACCESS_DENIED'))
  Expect 'a CimException for FAILED is not' (-not (Test-AccessDeniedNumber (& $cimError 'FAILED')))
  Expect 'an access-denied CimException inside another exception is access denied' (Test-AccessDeniedNumber ([InvalidOperationException]::new('outer', (& $cimError 'ACCESS_DENIED'))))
  Expect 'an exception whose HResult is 0x80070005 is access denied' (Test-AccessDeniedNumber ([UnauthorizedAccessException]::new('Access is denied.')))
  Expect 'any other exception is not' (-not (Test-AccessDeniedNumber ([InvalidOperationException]::new('no'))))
}

# A run starts as Node.js does on a computer nobody set up for a company network: none of Node.js's certificate settings
# reaches it from the computer's or the user's variables (a certificate scenario sets what it needs in its phase's Env).
$certificateVariables = 'NODE_OPTIONS', 'NODE_USE_SYSTEM_CA', 'NODE_EXTRA_CA_CERTS', 'SSL_CERT_FILE'
$registryLike = @{ NODE_OPTIONS = '--use-system-ca'; node_use_system_ca = '1'; NODE_EXTRA_CA_CERTS = 'C:\certs\root.pem'; SSL_CERT_FILE = 'C:\certs\root.pem'; ComSpec = 'C:\Windows\system32\cmd.exe' }
$kept = Select-RunVariables $registryLike
Expect "the run's variables keep the others (got: $($kept.Keys -join ', '))" ($kept.Contains('ComSpec'))
foreach ($name in $certificateVariables) { Expect "the run's variables drop $name, in any case" (-not $kept.Contains($name)) }
$envSandbox = [pscustomobject]@{ Home = 'C:\h\home'; Local = 'C:\h\l'; Roaming = 'C:\h\r'; Temp = 'C:\h\t'; Setup = 'C:\h\s'; OneDrive = 'C:\h\o'; Icons = 'C:\h\i'
  Harness = 'C:\h\x'; MsLog = 'C:\h\m'; NpmLog = 'C:\h\n'; Window = 'C:\h\w'; GitTrace = 'C:\h\g'; GitTrace2 = 'C:\h\g2'; GitHost = ''; Dir = 'C:\h' }
$runEnv = New-ChildEnvironment $envSandbox @{} @() 'C:\h\cache'
foreach ($name in $certificateVariables) { Expect "a run's environment carries no $name (got: $($runEnv[$name]))" (-not $runEnv.ContainsKey($name)) }
$withOptions = New-ChildEnvironment $envSandbox @{ NODE_OPTIONS = '--max-old-space-size=4096' } @() 'C:\h\cache'
Expect "a phase's Env still sets NODE_OPTIONS for its run" ($withOptions['NODE_OPTIONS'] -eq '--max-old-space-size=4096')
# Git's event trace (#382): every run records each Git run's proxy variables, the list fake-git.mjs reads them by.
Expect "a run's environment sets GIT_TRACE2_EVENT to the sandbox's trace file (got: $($runEnv['GIT_TRACE2_EVENT']))" ($runEnv['GIT_TRACE2_EVENT'] -eq 'C:\h\g2')
$fakeGitVars = & node --input-type=module -e "import { GIT_TRACE2_ENV_VARS } from '$(([Uri](Join-Path $PSScriptRoot 'fake-git.mjs')).AbsoluteUri)'; console.log(GIT_TRACE2_ENV_VARS)"
Expect "a run's GIT_TRACE2_ENV_VARS is fake-git.mjs's list (got: $($runEnv['GIT_TRACE2_ENV_VARS']), fake-git.mjs: $fakeGitVars)" ($runEnv['GIT_TRACE2_ENV_VARS'] -ceq $fakeGitVars -and $fakeGitVars -match 'HTTPS_PROXY' -and $fakeGitVars -match 'NO_PROXY')
# A traced Git run records the proxy variables (#382): three pushes to a folder on this computer, run as the harness runs Git (its
# GIT_TRACE2_EVENT and GIT_TRACE2_ENV_VARS), read back as the held port, the stand-in with loopback left out, and direct. The red
# fixture: the same push with HTTPS_PROXY set but no GIT_TRACE2_ENV_VARS reads as direct, so a harness that lost the list fails PushProxied.
$traceScratch = Join-Path ([IO.Path]::GetTempPath()) "mordecai-selftest-trace2-$PID"
New-Item -ItemType Directory -Force -Path $traceScratch | Out-Null
$traceNames = 'GIT_TRACE2_EVENT', 'GIT_TRACE2_ENV_VARS', 'HTTPS_PROXY', 'HTTP_PROXY', 'ALL_PROXY', 'NO_PROXY', 'GIT_CONFIG_NOSYSTEM', 'GIT_CONFIG_GLOBAL', 'GIT_TERMINAL_PROMPT'
$traceSaved = @{}; foreach ($n in $traceNames) { $traceSaved[$n] = [Environment]::GetEnvironmentVariable($n) }
try {
  $heldAt = 'http://127.0.0.1:1'; $standInAt = 'http://127.0.0.1:2'
  $bare = Join-Path $traceScratch 'remote.git'; $work = Join-Path $traceScratch 'work'
  $emptyConfig = Join-Path $traceScratch 'gitconfig'; [IO.File]::WriteAllText($emptyConfig, '')
  foreach ($n in $traceNames) { [Environment]::SetEnvironmentVariable($n, $null) }
  $env:GIT_CONFIG_NOSYSTEM = '1'; $env:GIT_CONFIG_GLOBAL = $emptyConfig; $env:GIT_TERMINAL_PROMPT = '0'
  & git init -q --bare $bare 2>&1 | Out-Null
  & git init -q $work 2>&1 | Out-Null
  & git -C $work -c user.name=selftest -c user.email=selftest@example.invalid commit -q --allow-empty -m one 2>&1 | Out-Null
  $pushWith = {
    param([string]$Trace, [hashtable]$Vars, [string]$Branch)
    foreach ($n in 'GIT_TRACE2_EVENT', 'GIT_TRACE2_ENV_VARS', 'HTTPS_PROXY', 'NO_PROXY') { [Environment]::SetEnvironmentVariable($n, $Vars[$n]) }
    $env:GIT_TRACE2_EVENT = $Trace
    & git -C $work push -q $bare "HEAD:refs/heads/$Branch" 2>&1 | Out-Null
  }
  $trace = Join-Path $traceScratch 'git-trace2.jsonl'
  & $pushWith $trace @{ GIT_TRACE2_ENV_VARS = $runEnv['GIT_TRACE2_ENV_VARS']; HTTPS_PROXY = $heldAt } 'a'
  & $pushWith $trace @{ GIT_TRACE2_ENV_VARS = $runEnv['GIT_TRACE2_ENV_VARS']; HTTPS_PROXY = $standInAt; NO_PROXY = 'localhost,127.0.0.1,::1' } 'b'
  & $pushWith $trace @{ GIT_TRACE2_ENV_VARS = $runEnv['GIT_TRACE2_ENV_VARS'] } 'c'
  $routes = @(Get-PushRoutes $trace $heldAt $standInAt)
  Expect "a traced Git run records its proxy variables: want held, stand-in+loopback, direct; got $($routes -join ', ')" (($routes -join ',') -eq 'held,stand-in+loopback,direct')
  Expect 'reading the trace skips the pushes of earlier phases' ((@(Get-PushRoutes $trace $heldAt $standInAt -Skip 2) -join ',') -eq 'direct')
  $unlisted = Join-Path $traceScratch 'git-trace2-unlisted.jsonl'
  & $pushWith $unlisted @{ HTTPS_PROXY = $heldAt } 'd'
  $routes = @(Get-PushRoutes $unlisted $heldAt $standInAt)
  Expect "a Git run traced without GIT_TRACE2_ENV_VARS records no proxy variable (red fixture): want direct, got $($routes -join ', ')" (($routes -join ',') -eq 'direct')
  Expect 'no trace file reads as no pushes' (@(Get-PushRoutes (Join-Path $traceScratch 'none.jsonl') $heldAt $standInAt).Count -eq 0)
} finally {
  foreach ($n in $traceNames) { [Environment]::SetEnvironmentVariable($n, $traceSaved[$n]) }
  Remove-Item -LiteralPath $traceScratch -Recurse -Force -ErrorAction SilentlyContinue
}

# Nor do the computer's proxy variables or CURL_HOME, in any case (#343): no curl call of a run goes through a real proxy.
$proxyVariables = @{ HTTP_PROXY = 'http://proxy.example:8080'; https_proxy = 'http://proxy.example:8080'; All_Proxy = 'socks5://proxy.example'; no_proxy = '*'; CURL_HOME = 'C:\curl'; ComSpec = 'C:\Windows\system32\cmd.exe' }
$kept = Select-RunVariables $proxyVariables
foreach ($name in $proxyVariables.Keys | Where-Object { $_ -ne 'ComSpec' }) { Expect "the run's variables drop $name, in any case" (-not $kept.Contains($name)) }

# The stand-in proxy's guard (#343): a getter phase with no archive runs only when HTTPS_PROXY and https_proxy are the stand-in host's
# 127.0.0.1 address and NO_PROXY, no_proxy, ALL_PROXY, all_proxy and CURL_HOME are absent; the same guard lets the Node.js download be
# answered yes with no download folder.
$proxyAt = 'http://127.0.0.1:50123'
$guardEnv = { param($more) $e = [Collections.Generic.Dictionary[string, string]]::new([StringComparer]::OrdinalIgnoreCase); foreach ($k in $more.Keys) { $e[$k] = $more[$k] }; $e }
$guarded = & $guardEnv @{ HTTPS_PROXY = $proxyAt }
Expect 'a getter phase with no archive and the stand-in proxy is allowed' ($null -eq (Get-GetterArchiveRisk 'get-mordecai' $guarded $proxyAt))
$risk = Get-GetterArchiveRisk 'get-mordecai' (& $guardEnv @{}) $proxyAt
Expect "a getter phase with no archive and no stand-in proxy is refused (got: $risk)" ($risk -match 'downloads for real')
Expect 'an update-icon phase with no archive and no stand-in proxy is refused' ($null -ne (Get-GetterArchiveRisk 'update-icon' (& $guardEnv @{}) $proxyAt))
$risk = Get-GetterArchiveRisk 'get-mordecai' (& $guardEnv @{ HTTPS_PROXY = $proxyAt; NO_PROXY = '*' }) $proxyAt
Expect "a getter phase with no archive and NO_PROXY=* is refused (got: $risk)" ($risk -match 'NO_PROXY')
$risk = Get-GetterArchiveRisk 'get-mordecai' (& $guardEnv @{ HTTPS_PROXY = $proxyAt; CURL_HOME = 'C:\curl' }) $proxyAt
Expect "a getter phase with no archive and CURL_HOME set is refused (got: $risk)" ($risk -match 'CURL_HOME')
Expect 'a getter phase with no archive and ALL_PROXY set is refused' ($null -ne (Get-GetterArchiveRisk 'app-getter' (& $guardEnv @{ HTTPS_PROXY = $proxyAt; all_proxy = 'http://proxy.example' }) $proxyAt))
Expect 'a getter phase with no archive and a proxy elsewhere is refused' ($null -ne (Get-GetterArchiveRisk 'get-mordecai' (& $guardEnv @{ HTTPS_PROXY = 'http://proxy.example:8080' }) $proxyAt))
Expect 'a getter phase with no archive and a stand-in that is not on 127.0.0.1 is refused' ($null -ne (Get-GetterArchiveRisk 'get-mordecai' (& $guardEnv @{ HTTPS_PROXY = 'http://10.0.0.5:8080' }) 'http://10.0.0.5:8080'))
Expect 'a getter phase with an archive is allowed with no proxy' ($null -eq (Get-GetterArchiveRisk 'get-mordecai' (& $guardEnv @{ MORDECAI_ARCHIVE = 'C:\h\Mordecai.zip' }) ''))
Expect 'a package phase is never refused here' ($null -eq (Get-GetterArchiveRisk 'package' (& $guardEnv @{}) ''))
$downloadYes = @(@{ Prompt = 'Download it now\? Press Y to download or N to cancel: '; Send = 'Y' })
Expect 'a yes to the download with no folder is allowed under the proxy guard' ($null -eq (Get-UnsafeDownloadAnswer $downloadYes '' 'C:\h\x\downloads' -ProxyGuarded))
Expect 'a yes to the download with another folder stays refused under the proxy guard' ($null -ne (Get-DownloadRisk 'Y' 'C:\elsewhere' 'C:\h\x\downloads' -ProxyGuarded))
Expect 'Download in a dialog with no folder is allowed under the proxy guard' ($null -eq (Get-ClickRisk 'Download' '' '' 0 '' -ProxyGuarded))
# #384: the Node.js download's first try may also go to the closed port the phase holds (FirstTry = held on an installer entry). Its
# curl reads no curl settings (-q), so the hold is the run's own HTTPS_PROXY. Download with no folder is allowed under the stand-in
# proxy's guard or the held port's guard (Test-DownloadProxyGuard), and refused under every other phase.
$heldAt = 'http://127.0.0.1:50125'
$downloadGuard = @(
  @{ Name = 'the stand-in proxy'; Env = @{ HTTPS_PROXY = $proxyAt }; Held = ''; Allowed = $true }
  @{ Name = 'HTTPS_PROXY at the held port'; Env = @{ HTTPS_PROXY = $heldAt }; Held = $heldAt; Allowed = $true }
  @{ Name = 'HTTPS_PROXY at the held port with a user name (the canary)'; Env = @{ HTTPS_PROXY = 'http://a&echo@127.0.0.1:50125' }; Held = $heldAt; Allowed = $true }
  @{ Name = 'no proxy at all'; Env = @{}; Held = $heldAt; Allowed = $false }
  @{ Name = 'no proxy and no held port'; Env = @{}; Held = ''; Allowed = $false }
  @{ Name = 'HTTPS_PROXY at a port the phase does not hold'; Env = @{ HTTPS_PROXY = $heldAt }; Held = ''; Allowed = $false }
  @{ Name = 'HTTPS_PROXY at another loopback port'; Env = @{ HTTPS_PROXY = 'http://127.0.0.1:50126' }; Held = $heldAt; Allowed = $false }
  @{ Name = 'HTTPS_PROXY elsewhere'; Env = @{ HTTPS_PROXY = 'http://proxy.example:8080' }; Held = $heldAt; Allowed = $false }
  @{ Name = 'the held port with NO_PROXY'; Env = @{ HTTPS_PROXY = $heldAt; NO_PROXY = 'nodejs.org' }; Held = $heldAt; Allowed = $false }
  @{ Name = 'the held port with ALL_PROXY'; Env = @{ HTTPS_PROXY = $heldAt; ALL_PROXY = 'http://proxy.example:8080' }; Held = $heldAt; Allowed = $false }
  @{ Name = 'the held port with CURL_HOME'; Env = @{ HTTPS_PROXY = $heldAt; CURL_HOME = 'C:\curl' }; Held = $heldAt; Allowed = $false }
)
foreach ($case in $downloadGuard) {
  $g = Test-DownloadProxyGuard (& $guardEnv $case.Env) $proxyAt $case.Held
  $click = Get-ClickRisk 'Download' '' '' 0 '' -ProxyGuarded:$g
  $answer = Get-UnsafeDownloadAnswer $downloadYes '' 'C:\h\x\downloads' -ProxyGuarded:$g
  $verb = if ($case.Allowed) { 'allowed' } else { 'refused' }
  Expect "Download with no folder, $($case.Name), is $verb (guard: $g; click: $click; answer: $answer)" ($g -eq $case.Allowed -and (($null -eq $click) -eq $case.Allowed) -and (($null -eq $answer) -eq $case.Allowed))
}


# ---- A network that needs a proxy (#377, #378): the settings fixture, the held port and the reader ----

# Every phase names a settings fixture (MORDECAI_PROXY_SETTINGS) whose proxy, and the run's own HTTPS_PROXY and HTTP_PROXY, are on
# 127.0.0.1; anything else is refused before the run starts (Get-LoopbackProxyRisk).
$fixtureAt = 'http://127.0.0.1:50124'
$loopbackManual = "HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Internet Settings`r`n    ProxyEnable    REG_DWORD    0x1`r`n    ProxyServer    REG_SZ    127.0.0.1:50124`r`n    ProxyOverride    REG_SZ    <local>`r`n"
$settingsEnv = & $guardEnv @{ MORDECAI_PROXY_SETTINGS = 'C:\h\x\proxy-settings-1\harness-manual.txt' }
$risk = Get-LoopbackProxyRisk (& $guardEnv @{}) $loopbackManual
Expect "a phase with no settings fixture is refused (got: $risk)" ($risk -match 'MORDECAI_PROXY_SETTINGS')
Expect 'a phase whose fixture names a proxy on 127.0.0.1 is allowed' ($null -eq (Get-LoopbackProxyRisk $settingsEnv $loopbackManual))
Expect 'a phase whose fixture names no proxy is allowed' ($null -eq (Get-LoopbackProxyRisk $settingsEnv "    ProxyEnable    REG_DWORD    0x0`r`n"))
$risk = Get-LoopbackProxyRisk $settingsEnv ($loopbackManual -replace '127\.0\.0\.1:50124', 'proxy.fabrikam.example:8080')
Expect "a fixture naming a proxy elsewhere is refused (got: $risk)" ($risk -match 'proxy\.fabrikam\.example')
$risk = Get-LoopbackProxyRisk $settingsEnv ($loopbackManual -replace '<local>', '<local>;packages.contoso.invalid')
Expect "a fixture whose leave-out list names a host is allowed (it reaches nothing: the list is left out of the proxy, got: $risk)" ($null -eq $risk)
Expect 'a fixture naming a proxy script elsewhere is refused' ($null -ne (Get-LoopbackProxyRisk $settingsEnv "    AutoConfigURL    REG_SZ    http://wpad.fabrikam.example/proxy.pac`r`n"))
Expect 'a run whose HTTPS_PROXY is the fixture''s proxy is allowed' ($null -eq (Get-LoopbackProxyRisk (& $guardEnv @{ MORDECAI_PROXY_SETTINGS = 'C:\h\s.txt'; HTTPS_PROXY = $fixtureAt; HTTP_PROXY = $fixtureAt }) $loopbackManual))
Expect 'a run whose HTTPS_PROXY is elsewhere is refused' ($null -ne (Get-LoopbackProxyRisk (& $guardEnv @{ MORDECAI_PROXY_SETTINGS = 'C:\h\s.txt'; HTTPS_PROXY = 'http://proxy.fabrikam.example:8080' }) $loopbackManual))
Expect 'a run whose http_proxy is elsewhere is refused' ($null -ne (Get-LoopbackProxyRisk (& $guardEnv @{ MORDECAI_PROXY_SETTINGS = 'C:\h\s.txt'; http_proxy = 'http://10.0.0.5:3128' }) $loopbackManual))

# The computer's own NODE_USE_ENV_PROXY and MORDECAI_PROXY_SETTINGS never reach a run (the phase sets its own fixture).
$kept = Select-RunVariables @{ NODE_USE_ENV_PROXY = '1'; Mordecai_Proxy_Settings = 'C:\elsewhere.txt'; ComSpec = 'C:\Windows\system32\cmd.exe' }
Expect "the run's variables drop NODE_USE_ENV_PROXY and MORDECAI_PROXY_SETTINGS, in any case" (-not $kept.Contains('NODE_USE_ENV_PROXY') -and -not $kept.Contains('Mordecai_Proxy_Settings') -and $kept.Contains('ComSpec'))

# The held port refuses a connection at once, and nothing else can take it while it is held.
$held = New-HeldPort
try {
  $client = [Net.Sockets.TcpClient]::new()
  $refused = $false
  try { $client.Connect([Net.IPAddress]::Loopback, $held.Port) } catch { $refused = $true } finally { $client.Dispose() }
  Expect "the held port $($held.Port) refuses a connection" $refused
  $other = [Net.Sockets.Socket]::new([Net.Sockets.AddressFamily]::InterNetwork, [Net.Sockets.SocketType]::Stream, [Net.Sockets.ProtocolType]::Tcp)
  $taken = $false
  try { $other.Bind([Net.IPEndPoint]::new([Net.IPAddress]::Loopback, $held.Port)) } catch { $taken = $true } finally { $other.Dispose() }
  Expect "no other socket can take the held port $($held.Port)" $taken
} finally { $held.Socket.Dispose() }

# The reader on every injection sample (tests/installer/proxy-samples.mjs): the proxy-settings command prints "none" and nothing else,
# and no sample's command runs (its CANARY never shows).
$samplesDir = Join-Path ([IO.Path]::GetTempPath()) "mordecai-selftest-proxy-$PID"
$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
& node (Join-Path $PSScriptRoot 'proxy-samples.mjs') write $samplesDir | Out-Null
Expect 'proxy-samples.mjs writes the samples' ($LASTEXITCODE -eq 0)
$injections = @(& node --input-type=module -e "import { WINDOWS_PROXY_SAMPLES } from 'file:///$(($PSScriptRoot -replace '\\', '/'))/proxy-samples.mjs'; for (const [n, s] of Object.entries(WINDOWS_PROXY_SAMPLES)) if (s.injection) console.log(n);")
Expect "the samples hold injection samples (got: $($injections -join ', '))" ($injections.Count -ge 5)
try {
  foreach ($name in $injections) {
    $was = $env:MORDECAI_PROXY_SETTINGS
    $env:MORDECAI_PROXY_SETTINGS = Join-Path $samplesDir "$name.txt"
    try { $out = & node (Join-Path $repo 'scripts\install\setup-check.mjs') proxy-settings 2>&1 } finally { $env:MORDECAI_PROXY_SETTINGS = $was }
    $text = (@($out) -join "`n").Trim()
    Expect "the reader reads the injection sample $name as none, and runs nothing (got: $text)" ($text -ceq 'none' -and $text -notmatch 'CANARY')
  }
} finally { Remove-Item -LiteralPath $samplesDir -Recurse -Force -ErrorAction SilentlyContinue }

# The getter's own proxy reader (Get-Mordecai.cmd :proxy_reader, #380), which runs before Node.js exists, on every Windows sample: it
# answers what the setup Module's reader answers (kind and address; the samples hold the Module's answer, and the gate holds the Module
# to them), sets PROXY_KIND and PROXY_ADDRESS and leaves no other variable, and prints nothing on either stream: no CANARY, no fragment.
$getterText = [IO.File]::ReadAllText((Join-Path $repo 'Get-Mordecai.cmd'))
$readerAt = $getterText.IndexOf("`r`n:proxy_reader`r`n")
$readerEnd = $getterText.IndexOf("rem ---- The proxy reader ends ----")
Expect 'Get-Mordecai.cmd has its proxy reader (:proxy_reader ... "The proxy reader ends")' ($readerAt -ge 0 -and $readerEnd -gt $readerAt)
if ($readerAt -ge 0 -and $readerEnd -gt $readerAt) {
  $readerDir = Join-Path ([IO.Path]::GetTempPath()) "mordecai-selftest-reader-$PID"
  New-Item -ItemType Directory -Force -Path $readerDir | Out-Null
  try {
    & node (Join-Path $PSScriptRoot 'proxy-samples.mjs') write $readerDir | Out-Null
    $driver = Join-Path $readerDir 'reader.cmd'
    $driverText = "@echo off`r`nsetlocal`r`nset `"MORDECAI_PROXY_SETTINGS=%~1`"`r`nset >`"%~2.before`"`r`ncall :proxy_reader`r`nset >`"%~2.after`"`r`necho ANSWER %PROXY_KIND% %PROXY_ADDRESS%`r`nexit /b`r`n" + $getterText.Substring($readerAt + 2, $readerEnd - $readerAt - 2)
    [IO.File]::WriteAllText($driver, $driverText, [Text.Encoding]::ASCII)
    $samples = & node --input-type=module -e "import { WINDOWS_PROXY_SAMPLES } from 'file:///$(($PSScriptRoot -replace '\\', '/'))/proxy-samples.mjs'; console.log(JSON.stringify(Object.entries(WINDOWS_PROXY_SAMPLES).map(([name, s]) => ({ name, kind: s.want.kind, address: s.want.address }))));" | ConvertFrom-Json
    Expect "the samples are there for the getter's reader (got $(@($samples).Count))" (@($samples).Count -ge 20)
    foreach ($s in $samples) {
      $file = Join-Path $readerDir "$($s.name).txt"
      $state = Join-Path $readerDir $s.name
      $errFile = "$state.err"
      $out = @(& cmd.exe /d /c "`"$driver`" `"$file`" `"$state`" 2>`"$errFile`"")
      $err = if (Test-Path -LiteralPath $errFile) { [IO.File]::ReadAllText($errFile) } else { '' }
      $want = if ($s.kind -eq 'proxy') { "ANSWER proxy $($s.address -replace '^http://', '')" } else { "ANSWER $($s.kind) " }
      $got = ($out -join "`n")
      Expect "the getter's reader answers the sample $($s.name) as the Module does ('$want'; got '$got')" ($got.ToLowerInvariant() -ceq $want.ToLowerInvariant())
      Expect "the getter's reader prints nothing else on the sample $($s.name) (error stream: '$err')" ($err -eq '' -and $got -notmatch 'CANARY')
      $before = @(Get-Content -LiteralPath "$state.before" | Where-Object { $_ -notmatch '^(PROXY_KIND|PROXY_ADDRESS)=' })
      $after = @(Get-Content -LiteralPath "$state.after" | Where-Object { $_ -notmatch '^(PROXY_KIND|PROXY_ADDRESS)=' })
      Expect "the getter's reader leaves no variable but PROXY_KIND and PROXY_ADDRESS on the sample $($s.name)" ((Compare-Object $before $after | Measure-Object).Count -eq 0)
    }
  } finally { Remove-Item -LiteralPath $readerDir -Recurse -Force -ErrorAction SilentlyContinue }
}
# The shared reader both Windows routes call for the Node.js download (scripts/install/proxy-reader.cmd, #384), run the way each route
# runs it, from its own folder: `call .\proxy-reader.cmd` (the route without PowerShell) sets PROXY_KIND and PROXY_ADDRESS and leaves
# no other variable; `cmd /d /c ".\proxy-reader.cmd /print"` (the PowerShell route) prints "<kind> <address>". On every Windows sample
# both answer what the setup Module answers (kind and address), and print nothing else on either stream: no CANARY, no fragment. A
# difference planted in one sample's text is caught, and only there.
$sharedReader = Join-Path $repo 'scripts\install\proxy-reader.cmd'
Expect 'scripts/install/proxy-reader.cmd is there' (Test-Path -LiteralPath $sharedReader)
if (Test-Path -LiteralPath $sharedReader) {
  $sharedDir = Join-Path ([IO.Path]::GetTempPath()) "mordecai-selftest-shared-reader-$PID"
  New-Item -ItemType Directory -Force -Path $sharedDir | Out-Null
  try {
    & node (Join-Path $PSScriptRoot 'proxy-samples.mjs') write $sharedDir | Out-Null
    Copy-Item -LiteralPath $sharedReader -Destination (Join-Path $sharedDir 'proxy-reader.cmd')
    $sharedDriver = Join-Path $sharedDir 'route.cmd'
    [IO.File]::WriteAllText($sharedDriver, "@echo off`r`nsetlocal`r`npushd `"%~dp0`"`r`nset `"MORDECAI_PROXY_SETTINGS=%~1`"`r`nset >`"%~2.before`"`r`ncall .\proxy-reader.cmd`r`nset >`"%~2.after`"`r`necho ANSWER %PROXY_KIND% %PROXY_ADDRESS%`r`npopd`r`nexit /b`r`n", [Text.Encoding]::ASCII)
    $samples = & node --input-type=module -e "import { WINDOWS_PROXY_SAMPLES } from 'file:///$(($PSScriptRoot -replace '\\', '/'))/proxy-samples.mjs'; console.log(JSON.stringify(Object.entries(WINDOWS_PROXY_SAMPLES).map(([name, s]) => ({ name, kind: s.want.kind, address: s.want.address, injection: !!s.injection }))));" | ConvertFrom-Json
    Expect "the samples are there for the shared reader (got $(@($samples).Count))" (@($samples).Count -ge 20)
    Expect "the samples hold the injection set for the shared reader" (@($samples | Where-Object { $_.injection }).Count -ge 5)
    # Every difference between the shared reader and the Module on the samples in $Dir, one line each; none when they agree.
    $sharedDifferences = {
      param($Dir)
      foreach ($s in $samples) {
        $file = Join-Path $Dir "$($s.name).txt"
        $state = Join-Path $Dir $s.name
        $want = if ($s.kind -eq 'proxy') { "$($s.kind) $($s.address -replace '^http://', '')" } else { "$($s.kind)" }
        $out = @(& cmd.exe /d /c "`"$sharedDriver`" `"$file`" `"$state`" 2>`"$state.err`"")
        $err = if (Test-Path -LiteralPath "$state.err") { [IO.File]::ReadAllText("$state.err") } else { '' }
        $got = ($out -join "`n") -replace '^ANSWER ', ''
        if ($got.Trim().ToLowerInvariant() -cne $want.ToLowerInvariant()) { "$($s.name): call answers '$got', the Module '$want'" }
        if ($err -ne '' -or $got -match 'CANARY') { "$($s.name): call printed more (error stream: '$err')" }
        $before = @(Get-Content -LiteralPath "$state.before" | Where-Object { $_ -notmatch '^(PROXY_KIND|PROXY_ADDRESS)=' })
        $after = @(Get-Content -LiteralPath "$state.after" | Where-Object { $_ -notmatch '^(PROXY_KIND|PROXY_ADDRESS)=' })
        if ((Compare-Object $before $after | Measure-Object).Count) { "$($s.name): call left another variable" }
        $was = $env:MORDECAI_PROXY_SETTINGS
        $env:MORDECAI_PROXY_SETTINGS = $file
        Push-Location -LiteralPath $Dir
        try { $printed = @(& cmd.exe /d /c ".\proxy-reader.cmd /print 2>`"$state.print-err`"") } finally { Pop-Location; $env:MORDECAI_PROXY_SETTINGS = $was }
        $printErr = if (Test-Path -LiteralPath "$state.print-err") { [IO.File]::ReadAllText("$state.print-err") } else { '' }
        $line = ($printed -join "`n").Trim()
        if ($line.ToLowerInvariant() -cne $want.ToLowerInvariant()) { "$($s.name): /print prints '$line', the Module '$want'" }
        if ($printErr -ne '' -or $printed.Count -ne 1 -or $line -match 'CANARY') { "$($s.name): /print printed more ($($printed.Count) lines; error stream: '$printErr')" }
      }
    }
    $differences = @(& $sharedDifferences $sharedDir)
    Expect "the shared reader answers every sample as the Module does, by both routes, and prints and leaves nothing else (got: $($differences -join '; '))" ($differences.Count -eq 0)
    # The planted difference: the first sample with a proxy names another one in its text.
    $plant = $samples | Where-Object { $_.kind -eq 'proxy' -and -not $_.injection } | Select-Object -First 1
    $plantFile = Join-Path $sharedDir "$($plant.name).txt"
    $plantFrom = $plant.address -replace '^http://', ''
    $plantText = [IO.File]::ReadAllText($plantFile)
    Expect "the sample $($plant.name) names its proxy $plantFrom in its text" ($plantText.Contains($plantFrom))
    [IO.File]::WriteAllText($plantFile, $plantText.Replace($plantFrom, 'planted.fabrikam.example:3128'), [Text.Encoding]::ASCII)
    $planted = @(& $sharedDifferences $sharedDir)
    Expect "a difference planted in the sample $($plant.name) is caught there and only there (got: $($planted -join '; '))" ($planted.Count -eq 2 -and @($planted | Where-Object { $_ -notlike "$($plant.name):*" }).Count -eq 0)
  } finally { Remove-Item -LiteralPath $sharedDir -Recurse -Force -ErrorAction SilentlyContinue }
}

# The setup tool's proxy retry (#381): MsProxied reads each ms call of a kind as direct or through the phase's proxy; NotLogged finds a
# made-up password in any harness log, in any letter case, and passes logs that write it as <credentials>.
$viaProxy = 'http://127.0.0.1:50124'
$msLogin = { param($p) [pscustomobject]@{ argv = @('auth', 'login'); proxy = [pscustomobject]@{ https = $p; http = $p; noProxy = $(if ($p) { 'localhost,127.0.0.1,::1' } else { '' }); useEnvProxy = $(if ($p) { '1' } else { '' }) } } }
$want = @{ MsProxied = @{ '^auth login$' = @('direct', 'proxy') } }
Expect 'a sign-in tried once more through the proxy passes MsProxied' (@(Test-NpmProxy -NpmCalls @() -MsCalls @((& $msLogin ''), (& $msLogin $viaProxy)) -Phase $want -Proxy $viaProxy).Count -eq 0)
Expect 'a second sign-in off the proxy is red for MsProxied' ((@(Test-NpmProxy -NpmCalls @() -MsCalls @((& $msLogin ''), (& $msLogin '')) -Phase $want -Proxy $viaProxy) -join ' ') -match 'ran as \[direct,direct\]')
$loggedDir = Join-Path ([IO.Path]::GetTempPath()) "mordecai-notlogged-$PID"
try {
  New-Item -ItemType Directory -Force -Path (Join-Path $loggedDir 'harness') | Out-Null
  [IO.File]::WriteAllText((Join-Path $loggedDir 'harness\fake-ms.jsonl'), '{"proxy":{"https":"http://<credentials>@127.0.0.1:1"}}')
  [IO.File]::WriteAllText((Join-Path $loggedDir 'run.log'), 'Extra environment: HTTPS_PROXY=http://<credentials>@127.0.0.1:1')
  $loggedSandbox = @{ Harness = (Join-Path $loggedDir 'harness'); Log = (Join-Path $loggedDir 'run.log') }
  Expect 'logs that write the password as <credentials> pass NotLogged' (@(Test-NotLogged $loggedSandbox @('secret')).Count -eq 0)
  [IO.File]::AppendAllText((Join-Path $loggedDir 'harness\fake-ms.jsonl'), '{"proxy":{"https":"http://user:SECRET@127.0.0.1:1"}}')
  Expect 'a harness log holding the password, in any letter case, is red for NotLogged' ((@(Test-NotLogged $loggedSandbox @('secret')) -join ' ') -match "fake-ms\.jsonl holds 'secret'")
} finally { Remove-Item -LiteralPath $loggedDir -Recurse -Force -ErrorAction SilentlyContinue }

# The guard by each phase's last app install (#386): one npm run build after a good one; no upload and no publish after a failed one
# that ended in a stop. LockKept: the uploaded commit carries the release's package-lock.json.
$npmCall = { param([string[]]$argv, [int]$exit, [int]$sec) [pscustomobject]@{ argv = $argv; exit = $exit; at = "2026-12-11T10:00:$('{0:D2}' -f $sec).000Z" } }
$appInstall = @('install', '--no-fund', '--no-audit')
$toolCi = & $npmCall @('ci', '--prefix', 'C:\sb\setup') 0 1
$goodInstall = & $npmCall $appInstall 0 2
$badInstall = & $npmCall $appInstall 1 2
$buildAt = { param([int]$sec) & $npmCall @('run', 'build') 0 $sec }
$deployAt = { param([int]$exit, [int]$sec) [pscustomobject]@{ argv = @('app', 'deploy'); exit = $exit; at = "2026-12-11T10:00:$('{0:D2}' -f $sec).000Z" } }
Expect 'guard: a good install, then one build, passes' (@(Test-AppBuild -NpmCalls @($toolCi, $goodInstall, (& $buildAt 3)) -MsCalls @((& $deployAt 0 9)) -Pushes 1).Count -eq 0)
Expect 'guard: a good install with no build after it is red' ((@(Test-AppBuild -NpmCalls @($toolCi, $goodInstall) -MsCalls @() -Pushes 1) -join ' ') -match '0 npm run build')
Expect 'guard: a good install with two builds after it is red' ((@(Test-AppBuild -NpmCalls @($goodInstall, (& $buildAt 3), (& $buildAt 4)) -MsCalls @() -Pushes 0) -join ' ') -match '2 npm run build')
Expect 'guard: the one extra run that passed is the last install' (@(Test-AppBuild -NpmCalls @($badInstall, (& $npmCall $appInstall 0 3), (& $buildAt 4)) -MsCalls @() -Pushes 0 -Stopped).Count -eq 0)
Expect 'guard: a failed install that ended in a stop with no push or deploy passes' (@(Test-AppBuild -NpmCalls @($toolCi, $badInstall) -MsCalls @() -Pushes 0 -Stopped).Count -eq 0)
Expect 'guard: a failed install that ended in a stop, then a push, is red' ((@(Test-AppBuild -NpmCalls @($badInstall) -MsCalls @() -Pushes 1 -Stopped) -join ' ') -match 'upload')
Expect 'guard: a failed install that ended in a stop, then a deploy, is red' ((@(Test-AppBuild -NpmCalls @($badInstall) -MsCalls @((& $deployAt 1 5)) -Pushes 0 -Stopped) -join ' ') -match 'app deploy')
Expect 'guard: a phase with no app install has nothing to hold' (@(Test-AppBuild -NpmCalls @($toolCi) -MsCalls @() -Pushes 0 -Stopped).Count -eq 0)
# A good install never shows the skip's words and never asks for Microsoft's build report (#387): both red on any phase.
$skipLine = "Setup couldn't download the parts the app is built from, so it skips its own check of the app and goes on."
$buildStatus = [pscustomobject]@{ argv = @('app', 'build-status', '--show-log'); exit = 0; at = '2026-12-11T10:00:08.000Z' }
Expect 'guard: a good install whose window shows the skip''s words is red' ((@(Test-AppBuild -NpmCalls @($goodInstall, (& $buildAt 3)) -MsCalls @() -Pushes 1 -Window $skipLine) -join ' ') -match "skip's words")
Expect 'guard: a good install, then ms app build-status, is red' ((@(Test-AppBuild -NpmCalls @($goodInstall, (& $buildAt 3)) -MsCalls @($buildStatus, (& $deployAt 0 9)) -Pushes 1) -join ' ') -match 'build-status')
# The guard's skip pattern is the Module's own phrase (SKIP_PHRASES.skip): a change of wording there turns this red, not the guard blind.
$skipPhrase = "$(& node --input-type=module -e "import { SKIP_PHRASES } from '$(([Uri](Join-Path $RepoRoot 'scripts\install\setup-check.mjs')).AbsoluteUri)'; console.log(SKIP_PHRASES.skip)")".Trim()
Expect "guard: the skip pattern matches the Module's skip phrase ($skipPhrase)" ($skipPhrase -and $skipPhrase -match "^$SkipWordsPattern$")
$lockDir = Join-Path ([IO.Path]::GetTempPath()) "mordecai-lockkept-$PID"
try {
  New-Item -ItemType Directory -Force -Path $lockDir | Out-Null
  $release = [IO.File]::ReadAllText((Join-Path $RepoRoot 'package-lock.json'))
  [IO.File]::WriteAllText((Join-Path $lockDir 'package-lock.json'), $release)
  & git -C $lockDir init -q -b main 2>$null
  & git -C $lockDir -c user.name=Harness -c user.email=harness@example.invalid -c commit.gpgsign=false add -A 2>$null
  & git -C $lockDir -c user.name=Harness -c user.email=harness@example.invalid -c commit.gpgsign=false commit -q -m 'Set up Mordecai' 2>$null
  $head = "$(& git -C $lockDir rev-parse HEAD)".Trim()
  $uploaded = [pscustomobject]@{ argv = @('app', 'deploy'); exit = 0; pushed = $true; head = $head }
  Expect 'LockKept: the uploaded commit''s lock is the release''s' (@(Test-LockKept -AppDir $lockDir -MsCalls @($uploaded) -Release $release).Count -eq 0)
  Expect 'LockKept: a lock that differs from the release''s is red' ((@(Test-LockKept -AppDir $lockDir -MsCalls @($uploaded) -Release "$release ") -join ' ') -match 'package-lock\.json')
  Expect 'LockKept: no uploaded commit is red' ((@(Test-LockKept -AppDir $lockDir -MsCalls @() -Release $release) -join ' ') -match 'no commit')
  # The skip's half (#387): a failed install and the skip's words in the window; no build after it, and the release's lock uploaded, a
  # publish that failed after the skip included (its push and deploy are not the stop half's).
  $skipWindow = "npm said: read ECONNRESET`r`nSetup couldn't download the parts the app is built from, so it skips its own check of the app and goes on."
  $failedDeploy = [pscustomobject]@{ argv = @('app', 'deploy'); exit = 1; pushed = $true; head = $head; at = '2026-12-11T10:00:09.000Z' }
  Expect 'guard: a skip with no build and the release''s lock uploaded passes' (@(Test-AppBuild -NpmCalls @($toolCi, $badInstall) -MsCalls @($uploaded) -Pushes 0 -Window $skipWindow -AppDir $lockDir -Release $release).Count -eq 0)
  Expect 'guard: a skip that failed to publish, pushed and deployed, passes' (@(Test-AppBuild -NpmCalls @($badInstall) -MsCalls @($failedDeploy) -Pushes 1 -Stopped -Window $skipWindow -AppDir $lockDir -Release $release).Count -eq 0)
  Expect 'guard: a skip with a build after it is red' ((@(Test-AppBuild -NpmCalls @($badInstall, (& $buildAt 3)) -MsCalls @($uploaded) -Pushes 0 -Window $skipWindow -AppDir $lockDir -Release $release) -join ' ') -match 'skipped its own check, but 1 npm run build')
  Expect 'guard: a skip that uploaded another lock is red' ((@(Test-AppBuild -NpmCalls @($badInstall) -MsCalls @($uploaded) -Pushes 0 -Window $skipWindow -AppDir $lockDir -Release "$release ") -join ' ') -match 'package-lock\.json')
} finally { Remove-Item -LiteralPath $lockDir -Recurse -Force -ErrorAction SilentlyContinue }

if ($failures.Count) { $failures | ForEach-Object { Write-Host "FAIL $_" }; exit 1 }
Write-Host 'Harness self-test: ok'
