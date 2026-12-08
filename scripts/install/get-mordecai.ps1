# Windows: downloads the latest Mordecai and starts its installer. Get-Mordecai.cmd runs this, or paste
# this line into PowerShell:
#   irm https://raw.githubusercontent.com/parthalon025/mordecai/main/scripts/install/get-mordecai.ps1 | iex
# First run: puts Mordecai in a Mordecai folder in your user folder. Later runs: update that folder,
# keeping what makes the app yours (ms.config.json, generated, the Git history), then publish.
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

$work = Join-Path ([IO.Path]::GetTempPath()) ('mordecai-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work | Out-Null
try {
  Write-Host 'Downloading the latest Mordecai...'
  $zip = Join-Path $work 'mordecai.zip'
  Invoke-WebRequest -Uri "https://github.com/$Repo/archive/refs/heads/$Branch.zip" -OutFile $zip -UseBasicParsing
  Expand-Archive -Path $zip -DestinationPath (Join-Path $work 'x')
  $src = (Get-ChildItem -Path (Join-Path $work 'x') -Directory | Select-Object -First 1).FullName

  if (-not (Test-Path $Dest)) {
    Write-Host "Putting Mordecai in $Dest"
    Move-Item -Path $src -Destination $Dest
  } else {
    Write-Host "Updating your Mordecai in $Dest"
    & robocopy $src $Dest /E /NFL /NDL /NJH /NJS /NP /XD .git generated node_modules dist /XF ms.config.json | Out-Null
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
