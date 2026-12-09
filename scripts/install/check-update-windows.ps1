# Windows: the weekly check for a new Mordecai. The installer copies this into its setup folder and
# asks Task Scheduler to run it each Monday. When the newest Mordecai release on GitHub is newer than the
# version this computer published, it asks whether to update; it never updates without that click.
# Before the first release exists, it reads the version on the branch the installer recorded (main),
# the same way the Update Mordecai icon chooses what to download (Get-Mordecai.cmd).
# Keep this file plain ASCII: Windows PowerShell 5.1 misreads other characters in a file without a BOM.

$Tools = if ($env:MORDECAI_SETUP_DIR) { $env:MORDECAI_SETUP_DIR } else { Join-Path $env:LOCALAPPDATA 'MordecaiSetup' }

function Read-Setting([string]$name) {
  $p = Join-Path $Tools $name
  if (Test-Path $p) { return ([IO.File]::ReadAllText($p)).Trim() }
  return ''
}

# The newest release's tag, such as v1.8.0, or '' when there is none or GitHub didn't answer.
# The same as in get-mordecai.ps1.
function Get-LatestRelease([string]$repo) {
  try {
    $request = [Net.WebRequest]::Create("https://github.com/$repo/releases/latest")
    $request.Method = 'HEAD'
    $request.Timeout = 30000
    $response = $request.GetResponse()
    try { $url = $response.ResponseUri.AbsoluteUri } finally { $response.Close() }
    $m = [regex]::Match($url, '/releases/tag/(v[0-9]+\.[0-9]+\.[0-9]+)$')
    if ($m.Success) { return $m.Groups[1].Value }
  } catch { }
  return ''
}

$repo = Read-Setting 'repo'; if (-not $repo) { $repo = 'parthalon025/mordecai' }
$branch = $env:MORDECAI_BRANCH; if (-not $branch) { $branch = Read-Setting 'branch' }; if (-not $branch) { $branch = 'main' }
$installed = Read-Setting 'installed-version'
$updater = Join-Path $Tools 'Update Mordecai.cmd'
if (-not (Test-Path $updater)) { exit 0 }

[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$tag = if ($env:MORDECAI_BRANCH) { '' } else { Get-LatestRelease $repo }
if ($tag) {
  $latest = $tag.Substring(1)
} else {
  try {
    $text = (New-Object Net.WebClient).DownloadString("https://raw.githubusercontent.com/$repo/$branch/src/lib/versions.ts")
  } catch {
    exit 0   # offline, or GitHub didn't answer: try again next week
  }
  $m = [regex]::Match($text, 'version: "([0-9]+\.[0-9]+\.[0-9]+)"')
  if (-not $m.Success) { exit 0 }
  $latest = $m.Groups[1].Value
}
# Only a newer version: never offer to go back to an older one. An unreadable installed version
# counts as older.
if ($installed -match '^[0-9]+\.[0-9]+\.[0-9]+$' -and [version]$latest -le [version]$installed) { exit 0 }

$have = if ($installed -match '^[0-9]+\.[0-9]+\.[0-9]+$') { " You have $installed." } else { '' }
Add-Type -AssemblyName System.Windows.Forms
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$answer = [System.Windows.Forms.MessageBox]::Show($owner,
  "Mordecai $latest is available.$have`r`n`r`nUpdate now? It downloads the new version and publishes it for everyone in your organization who uses Mordecai. It takes a few minutes.`r`n`r`nClick No to be asked again next week.",
  'Mordecai', 'YesNo', 'Information')
$owner.Dispose()
if ($answer -eq 'Yes') { Start-Process -FilePath $updater }
exit 0
