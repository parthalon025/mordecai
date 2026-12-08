# Windows: the weekly check for a new Mordecai. The installer copies this into its setup folder and
# asks Task Scheduler to run it each Monday. When the newest Mordecai on GitHub has a different version
# number from the one this computer published, it asks whether to update; it never updates without
# that click.
# Keep this file plain ASCII: Windows PowerShell 5.1 misreads other characters in a file without a BOM.

$Tools = if ($env:MORDECAI_SETUP_DIR) { $env:MORDECAI_SETUP_DIR } else { Join-Path $env:LOCALAPPDATA 'MordecaiSetup' }

function Read-Setting([string]$name) {
  $p = Join-Path $Tools $name
  if (Test-Path $p) { return ([IO.File]::ReadAllText($p)).Trim() }
  return ''
}

$repo = Read-Setting 'repo'; if (-not $repo) { $repo = 'parthalon025/mordecai' }
$branch = Read-Setting 'branch'; if (-not $branch) { $branch = 'main' }
$installed = Read-Setting 'installed-version'
$updater = Join-Path $Tools 'Update Mordecai.cmd'
if (-not (Test-Path $updater)) { exit 0 }

[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
try {
  $text = (New-Object Net.WebClient).DownloadString("https://raw.githubusercontent.com/$repo/$branch/src/lib/versions.ts")
} catch {
  exit 0   # offline, or GitHub didn't answer: try again next week
}
$m = [regex]::Match($text, 'version: "(\d+\.\d+\.\d+)"')
if (-not $m.Success) { exit 0 }
$latest = $m.Groups[1].Value
if ($latest -eq $installed) { exit 0 }   # already up to date

$have = if ($installed) { " You have $installed." } else { '' }
Add-Type -AssemblyName System.Windows.Forms
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$answer = [System.Windows.Forms.MessageBox]::Show($owner,
  "Mordecai $latest is available.$have`r`n`r`nUpdate now? It downloads the new version and publishes it for everyone in your organization who uses Mordecai. It takes a few minutes.`r`n`r`nClick No to be asked again next week.",
  'Mordecai', 'YesNo', 'Information')
$owner.Dispose()
if ($answer -eq 'Yes') { Start-Process -FilePath $updater }
exit 0
