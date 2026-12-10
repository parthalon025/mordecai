#Requires -Version 7
<#
.SYNOPSIS
  Checks the installer harness's guards on the real computer and the clipboard, and how it reads an installer's last
  message, the verdict of a stop, where the setup tool's standard output went and which route a run took, without
  running an installer and without touching anything real: pwsh -File tests/installer/selftest.ps1. Windows only (the
  harness loads UI Automation).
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
$ps = Get-StopSymptom ([pscustomobject]@{ Transcript = $npmStop })
Expect "PowerShell path: a stop line in the window is not read as the verdict (got: $ps)" ($ps -like 'the installer ended without finishing; its last line:*')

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

if ($failures.Count) { $failures | ForEach-Object { Write-Host "FAIL $_" }; exit 1 }
Write-Host 'Harness self-test: ok'
