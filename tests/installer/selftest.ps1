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

$popUps = [pscustomobject]@{ LastDialog = 'This sets up your own copy of Mordecai' }
$blackWindow = [pscustomobject]@{ LastDialog = $null }
Expect 'pop-ups on the PowerShell route: no problem' (@(Test-Route $popUps 'ps' | ForEach-Object { $_ }).Count -eq 0)
Expect 'the black window on the Node.js route: no problem' (@(Test-Route $blackWindow 'node' | ForEach-Object { $_ }).Count -eq 0)
$fell = @(Test-Route $blackWindow 'ps' | ForEach-Object { $_ })
Expect "a run that fell back to the black window without cause is reported (got: $fell)" ($fell.Count -eq 1 -and $fell[0] -match 'took the Node\.js route')
$stayed = @(Test-Route $popUps 'node' | ForEach-Object { $_ })
Expect "a run that showed pop-ups where it must fall back is reported (got: $stayed)" ($stayed.Count -eq 1 -and $stayed[0] -match 'took the PowerShell route')

if ($failures.Count) { $failures | ForEach-Object { Write-Host "FAIL $_" }; exit 1 }
Write-Host 'Harness self-test: ok'
