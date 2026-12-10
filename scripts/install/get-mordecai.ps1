# Windows: downloads the newest Mordecai release and starts its installer, like Get-Mordecai.cmd.
# Nothing new runs this: Update Mordecai icons made before 1.13.1 do, and running the installer then
# replaces such an icon with one that runs Get-Mordecai.cmd. Get-Mordecai.cmd never starts this script,
# because Defender blocks the PowerShell command line that downloads and runs it (tests/lint/installer.mjs).
# First run: puts Mordecai in a Mordecai folder in your user folder. Later runs: update that folder,
# keeping what makes the app yours (ms.config.json, gestalt.config.json, generated, the Git history), then publish.
# Which Mordecai: the newest release, tagged v<version> (such as v1.8.0). Before the first release
# exists, or when GitHub doesn't answer, the branch the installer recorded (main). MORDECAI_BRANCH set
# by hand (for testing) always downloads that branch.
# Keep this file plain ASCII: Windows PowerShell 5.1 misreads other characters in a file without a BOM.

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # Windows PowerShell 5.1 downloads far faster without the progress bar
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

# The installer records where it put the app and where updates come from, so every way of
# updating finds the same copy instead of making a second app.
$Tools = if ($env:MORDECAI_SETUP_DIR) { $env:MORDECAI_SETUP_DIR } else { Join-Path $env:LOCALAPPDATA 'MordecaiSetup' }
function Read-Setting([string]$name) {
  $p = Join-Path $Tools $name
  if (Test-Path $p) { return ([IO.File]::ReadAllText($p)).Trim() }
  return ''
}
$Repo = $env:MORDECAI_REPO; if (-not $Repo) { $Repo = Read-Setting 'repo' }; if (-not $Repo) { $Repo = 'parthalon025/mordecai' }
$Branch = $env:MORDECAI_BRANCH; if (-not $Branch) { $Branch = Read-Setting 'branch' }; if (-not $Branch) { $Branch = 'main' }
$Dest = $env:MORDECAI_DIR; if (-not $Dest) { $Dest = Read-Setting 'app-dir' }
# Not Documents: that is often kept in OneDrive, which would sync thousands of build files.
if (-not $Dest -or -not (Test-Path $Dest)) { $Dest = Join-Path $env:USERPROFILE 'Mordecai' }

# The newest release's tag, such as v1.8.0, or '' when there is none or GitHub didn't answer. GitHub's
# releases/latest page sends you on to the newest release, so its tag is read from where that lands,
# with none of the hourly limit GitHub puts on lookups. check-update-windows.ps1 and Get-Mordecai.cmd
# follow the same rule.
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
$Tag = if ($env:MORDECAI_BRANCH) { '' } else { Get-LatestRelease $Repo }

$work = Join-Path ([IO.Path]::GetTempPath()) ('mordecai-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work | Out-Null
try {
  if ($Tag) {
    Write-Host "Downloading Mordecai $($Tag.Substring(1))..."
    $url = "https://github.com/$Repo/archive/refs/tags/$Tag.zip"
  } else {
    Write-Host 'Downloading the latest Mordecai...'
    $url = "https://github.com/$Repo/archive/refs/heads/$Branch.zip"
  }
  $zip = Join-Path $work 'mordecai.zip'
  Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing
  Expand-Archive -Path $zip -DestinationPath (Join-Path $work 'x')
  $src = (Get-ChildItem -Path (Join-Path $work 'x') -Directory | Select-Object -First 1).FullName

  if (-not (Test-Path $Dest)) {
    Write-Host "Putting Mordecai in $Dest"
    Move-Item -Path $src -Destination $Dest
  } else {
    Write-Host "Updating your Mordecai in $Dest"
    & robocopy $src $Dest /E /NFL /NDL /NJH /NJS /NP /XD .git generated node_modules dist /XF ms.config.json gestalt.config.json | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "Couldn't copy the new version into $Dest." }
    # A copy set up with 1.13.2 or earlier has no gestalt.config.json: the release's empty one goes in, only when the app folder has none.
    & robocopy $src $Dest gestalt.config.json /XC /XN /XO /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "Couldn't copy the new version into $Dest." }
  }
} catch {
  Write-Host ''
  Write-Host "Setup stopped: $($_.Exception.Message)" -ForegroundColor Yellow
  Write-Host 'Check your internet connection and try again.'
  exit 1
} finally {
  Remove-Item -Recurse -Force -Path $work -ErrorAction SilentlyContinue
}

$env:MORDECAI_REPO = $Repo
$env:MORDECAI_BRANCH = $Branch
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Dest 'scripts\install\install-windows.ps1')
