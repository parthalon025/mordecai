# The installer harness's scenarios (run.ps1 -Scenario <name>; -List prints them). Each is one or more phases run one
# after another in the same sandbox. A phase:
#   Entry       package       Install-Mordecai.cmd in the release unzipped to Documents (unzipped on first use)
#               get-mordecai  Get-Mordecai.cmd from Downloads, with MORDECAI_ARCHIVE = a zip of this working tree
#               update-icon   the Update Mordecai.cmd the installer left in the setup folder (MORDECAI_ARCHIVE as above)
#               uninstall     the Uninstall Mordecai.cmd the installer left in the setup folder
#   PowerShell  ok (default); blocked: a powershell.exe Windows can't start comes first on PATH; policy-allsigned or
#               policy-remotesigned: scripts run under that execution policy, as when Group Policy sets it (it outranks
#               the installers' -ExecutionPolicy Bypass; policy-powershell.cs)
#   Motw        $true: the unzipped release is marked as downloaded from the internet, as Explorer's Extract All marks it
#   Env         more environment for the installer (FAKE_MS_FAIL, FAKE_MS_AUTH_STYLE, FAKE_NPM_FAIL, ...)
#   Check       fresh | update | uninstalled: what must be true afterwards (harness.psm1: Test-Install, Test-Uninstalled)
#   Before      { param($Sandbox, $AppDir) ... }: what an earlier run left behind, made just before this phase
#   SetupFilesKept  files in the setup folder this phase must leave as they were
#   NpmCache    empty: a cache of the run's own, so every package comes from the registry
# A scenario with RealBuild = $true always runs the real npm install and vite build (as with -RealBuild).
# Expect is what the scenario says today: green, or red with the symptom a person sees.

# Dialog answers (install-windows.ps1, window title "Mordecai setup"): the first rule whose Match fits the dialog's text.
# Never "Open Mordecai", "Open download page", "Install" or "Check weekly": harness.psm1 refuses them.
$SetupDialogs = @(
  @{ Match = '^Setup stopped\.'; Click = 'OK'; Symptom = $true }
  @{ Match = '^This sets up your own copy of Mordecai'; Click = 'Start' }
  @{ Match = '^Publish Mordecai'; Click = 'Update' }
  @{ Match = '^Mordecai needs '; Click = 'Cancel'; Symptom = $true }
  @{ Match = '^Next, a browser opens'; Click = 'OK' }
  @{ Match = '^What should the app be called'; Fill = 'Mordecai'; Click = 'OK' }
  @{ Match = '^Did your IT admin give you an environment ID'; Fill = ''; Click = 'OK' }
  @{ Match = '^Next, Mordecai connects to'; Click = 'OK' }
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
  @{ Prompt = 'Next, a browser opens\.[\s\S]*Press Enter to go on\. '; Send = "`r`n" }
  @{ Prompt = 'What should the app be called\?[^\n]*: '; Send = "`r`n" }
  @{ Prompt = 'developer environment: '; Send = "`r`n" }
  @{ Prompt = 'Next, Mordecai connects to[\s\S]*Press Enter to go on\. '; Send = "`r`n" }
  @{ Prompt = 'Type 1, 2 or 3 \[1\]: '; Send = "1`r`n" }
  @{ Prompt = 'Open Mordecai now\? Press Y and Enter for yes, or just Enter for no: '; Send = "`r`n"; Done = $true }
  @{ Prompt = 'Press Y to uninstall or N to cancel: '; Send = 'Y' }
  @{ Prompt = 'Press any key to continue \. \. \. '; Close = $true }
)

# What a Mordecai before 1.13.2 left in the setup folder: Microsoft's renamed setup tool, @microsoft/cmr-cli 1.1.0, whose
# code generator writes for an SDK this app doesn't use. Its ms only answers --version, so a run that keeps it stops.
$SeedRenamedTool = {
  param($Sandbox, $AppDir)
  $put = { param($rel, $text) $p = Join-Path $Sandbox.Setup $rel; New-Item -ItemType Directory -Force -Path (Split-Path $p) | Out-Null; [IO.File]::WriteAllText($p, $text) }
  & $put 'package.json' '{ "dependencies": { "@microsoft/cmr-cli": "^1.1.0" } }'
  & $put 'package-lock.json' '{ "name": "MordecaiSetup", "lockfileVersion": 3, "packages": {} }'
  & $put 'node_modules\@microsoft\cmr-cli\package.json' '{ "name": "@microsoft/cmr-cli", "version": "1.1.0", "bin": { "ms": "dist/Bin.js" } }'
  & $put 'node_modules\.bin\ms.cmd' ((@('@echo off', 'if "%~1"=="--version" (echo 1.1.0& exit /b 0)',
    'echo The setup tool an earlier Mordecai installed (a stand-in, tests/installer). 1>&2', 'exit /b 1', '') -join "`r`n"))
  & $put 'check-updates' 'no'
  & $put 'logs\earlier-run.log' "A log an earlier run left (tests/installer).`r`n"
}

# What the renamed setup tool does to the connector code when it connects a data source: every import of the SDK becomes
# one of @microsoft/cmr-apps, which package.json doesn't list.
$RegenerateForRenamedSdk = {
  param($Sandbox, $AppDir)
  Get-ChildItem -LiteralPath (Join-Path $AppDir 'generated') -Recurse -File | ForEach-Object {
    $text = [IO.File]::ReadAllText($_.FullName)
    if ($text.Contains('@microsoft/managed-apps/data')) { [IO.File]::WriteAllText($_.FullName, $text.Replace('@microsoft/managed-apps/data', '@microsoft/cmr-apps/data')) }
  }
}

@{
  'fresh-ps' = @{
    Description = 'First install from the unzipped release (Install-Mordecai.cmd), PowerShell dialogs, fake build.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Check = 'fresh' })
  }
  'fault-deploy' = @{
    Description = 'fresh-ps where publishing fails (FAKE_MS_FAIL=deploy): the person must be told.'
    Expect = "red: Setup stopped: Publishing didn't finish."
    Phases = @(@{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'deploy' }; Check = 'fresh' })
  }
  'fault-connector' = @{
    Description = 'fresh-ps where a connector is blocked by policy (FAKE_MS_FAIL=data-source:office365).'
    Expect = "red: Setup stopped: Couldn't connect office365. ..."
    Phases = @(@{ Entry = 'package'; Env = @{ FAKE_MS_FAIL = 'data-source:office365' }; Check = 'fresh' })
  }
  'fault-build' = @{
    Description = 'fresh-ps where the app does not build (FAKE_NPM_FAIL=build).'
    Expect = "red: Setup stopped: The app didn't build. ..."
    Phases = @(@{ Entry = 'package'; Env = @{ FAKE_NPM_FAIL = 'build' }; Check = 'fresh' })
  }
  'update-ps' = @{
    Description = 'fresh-ps, then Install-Mordecai.cmd again in the same folder: an update that keeps the registered app.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Check = 'fresh' }, @{ Entry = 'package'; Check = 'update' })
  }
  'get-mordecai-local' = @{
    Description = 'First install through Get-Mordecai.cmd, a local zip of this working tree standing in for the GitHub download.'
    Expect = 'green'
    Phases = @(@{ Entry = 'get-mordecai'; Check = 'fresh' })
  }
  'update-icon' = @{
    Description = 'fresh-ps, then the Update Mordecai icon (Update Mordecai.cmd -> a copy of Get-Mordecai.cmd), local zip.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Check = 'fresh' }, @{ Entry = 'update-icon'; Check = 'update' })
  }
  'fresh-node' = @{
    Description = 'First install where PowerShell is blocked: Install-Mordecai.cmd takes install-windows.cmd + .mjs.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Check = 'fresh' })
  }
  'update-node' = @{
    Description = 'fresh-node, then Install-Mordecai.cmd again with PowerShell still blocked.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; PowerShell = 'blocked'; Check = 'fresh' }, @{ Entry = 'package'; PowerShell = 'blocked'; Check = 'update' })
  }
  'get-mordecai-node' = @{
    Description = 'Get-Mordecai.cmd (local zip) where PowerShell is blocked.'
    Expect = 'green'
    Phases = @(@{ Entry = 'get-mordecai'; PowerShell = 'blocked'; Check = 'fresh' })
  }
  'signin-cli-1.1' = @{
    Description = 'Signed out, with "ms auth status" answering the way cmr-cli 1.1.0 does (exit 0, a warning): does the sign-in step run?'
    Expect = 'red: the sign-in step is skipped (see bugsSeen)'
    Phases = @(@{ Entry = 'package'; Env = @{ FAKE_MS_AUTH_STYLE = 'cmr-1.1.0' }; Check = 'fresh' })
  }
  'uninstall' = @{
    Description = 'fresh-ps, then the Uninstall Mordecai icon: icons, app folder and setup folder go.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Check = 'fresh' }, @{ Entry = 'uninstall'; Check = 'uninstalled' })
  }
  'fresh-ps-accents' = @{
    Description = 'update-icon for a person whose user folder has a space and accents (C:\Users\Zoë Núñez).'
    Expect = "red: the Update icon says Mordecai isn't in ...\Zoë Núñez\Documents\Mordecai-<version> any more (see bugsSeen)"
    Home = 'Zoë Núñez'
    Phases = @(@{ Entry = 'package'; Check = 'fresh' }, @{ Entry = 'update-icon'; Check = 'update' })
  }
  'policy-allsigned' = @{
    Description = 'fresh-ps where Group Policy allows only signed scripts (AllSigned): PowerShell starts, but refuses install-windows.ps1.'
    Expect = 'red: PowerShell said: File ...install-windows.ps1 cannot be loaded ... not digitally signed'
    Phases = @(@{ Entry = 'package'; PowerShell = 'policy-allsigned'; Check = 'fresh' })
  }
  'policy-remotesigned' = @{
    Description = 'fresh-ps where Group Policy sets RemoteSigned and the release was unzipped with Explorer (files marked as downloaded).'
    Expect = 'red: PowerShell said: File ...install-windows.ps1 cannot be loaded ... not digitally signed'
    Phases = @(@{ Entry = 'package'; PowerShell = 'policy-remotesigned'; Motw = $true; Check = 'fresh' })
  }
  'company-feed' = @{
    Description = 'fresh-ps, real build, npm pointed at the company package feed (packagefeedproxy) with an empty cache, as on a company PC.'
    Expect = 'green'
    RealBuild = $true
    Phases = @(@{ Entry = 'package'; NpmCache = 'empty'; Env = @{ npm_config_registry = 'https://packagefeedproxy.microsoft.io/npm/' }; Check = 'fresh' })
  }
  'cli-mismatch' = @{
    Description = 'fresh-ps where the setup folder holds a different setup tool (cmr-cli 1.1.0): it is replaced, the setup files beside it stay.'
    Expect = 'green'
    Phases = @(@{ Entry = 'package'; Before = $SeedRenamedTool; SetupFilesKept = @('check-updates', 'logs\earlier-run.log'); Check = 'fresh' })
  }
  'sdk-mismatch' = @{
    Description = 'fresh-ps, then an update whose generated/ the renamed setup tool rewrote (@microsoft/cmr-apps/data): stops with plain words.'
    Expect = "red: Setup stopped: This folder was set up by a different version of Microsoft's setup tool, so the app can't be built from it."
    Phases = @(@{ Entry = 'package'; Check = 'fresh' }, @{ Entry = 'package'; Before = $RegenerateForRenamedSdk; Check = 'update' })
  }
  'policy-remotesigned-get' = @{
    Description = 'Get-Mordecai.cmd where Group Policy sets RemoteSigned: its own download carries no internet mark, so it runs.'
    Expect = 'green'
    Phases = @(@{ Entry = 'get-mordecai'; PowerShell = 'policy-remotesigned'; Check = 'fresh' })
  }
}
