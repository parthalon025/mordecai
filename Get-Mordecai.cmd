@echo off
rem Windows: download this one file and double-click it to install or update Mordecai. See INSTALL.md.
rem It fetches the newest Mordecai release from GitHub and runs its installer. On a computer where
rem PowerShell is blocked, it downloads with Windows' own curl and tar instead, and the setup runs on
rem Node.js.
setlocal
rem PowerShell must answer: when Windows refuses to start it ("Access is denied"), cmd may leave the
rem error code unset, so a check of the code alone takes the PowerShell path anyway.
set "PS_OK="
for /f %%r in ('powershell.exe -NoProfile -NonInteractive -Command "if ($ExecutionContext.SessionState.LanguageMode -eq 'FullLanguage') { 'ok' }" 2^>nul') do set "PS_OK=%%r"
if not "%PS_OK%"=="ok" goto without_powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072; iex ((New-Object Net.WebClient).DownloadString('https://raw.githubusercontent.com/parthalon025/mordecai/main/scripts/install/get-mordecai.ps1'))"
goto done

:without_powershell
echo PowerShell is blocked on this computer, so Mordecai installs without it.
rem Reads the settings as UTF-8, so a folder name with accents comes through.
chcp 65001 >nul
rem The same settings get-mordecai.ps1 reads, so every way of updating finds the same copy.
if defined MORDECAI_SETUP_DIR (set "TOOLS=%MORDECAI_SETUP_DIR%") else (set "TOOLS=%LOCALAPPDATA%\MordecaiSetup")
set "REPO=%MORDECAI_REPO%"
if not defined REPO if exist "%TOOLS%\repo" set /p REPO=<"%TOOLS%\repo"
if not defined REPO set "REPO=parthalon025/mordecai"
set "BRANCH=%MORDECAI_BRANCH%"
if not defined BRANCH if exist "%TOOLS%\branch" set /p BRANCH=<"%TOOLS%\branch"
if not defined BRANCH set "BRANCH=main"
set "DEST=%MORDECAI_DIR%"
if not defined DEST if exist "%TOOLS%\app-dir" set /p DEST=<"%TOOLS%\app-dir"
if defined DEST if not exist "%DEST%\" set "DEST="
rem Not Documents: that is often kept in OneDrive, which would sync thousands of build files.
if not defined DEST set "DEST=%USERPROFILE%\Mordecai"

rem Which Mordecai to download, by the same rule as get-mordecai.ps1: the newest release, tagged
rem v<version> (such as v1.8.0). GitHub's releases/latest page sends you on to it, so curl reads
rem its tag from where it lands, with no hourly limit. Before the first release exists, or when
rem GitHub doesn't answer, the branch the installer recorded (main). MORDECAI_BRANCH set by hand
rem (for testing) always downloads that branch.
set "TAG="
if defined MORDECAI_BRANCH goto tag_known
set "LATEST="
for /f "delims=" %%u in ('curl.exe -fsSLI -m 30 -o nul -w "%%{url_effective}" "https://github.com/%REPO%/releases/latest" 2^>nul') do set "LATEST=%%u"
if defined LATEST set "TAG=%LATEST:*/releases/tag/=%"
if defined TAG echo("%TAG%"| findstr /r /x /c:"\"v[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*\"" >nul || set "TAG="
:tag_known
if defined TAG (set "URL=https://github.com/%REPO%/archive/refs/tags/%TAG%.zip") else (set "URL=https://github.com/%REPO%/archive/refs/heads/%BRANCH%.zip")

set "WORK=%TEMP%\mordecai-%RANDOM%%RANDOM%"
mkdir "%WORK%\x"
if defined TAG (echo Downloading Mordecai %TAG:~1%...) else (echo Downloading the latest Mordecai...)
rem Each step is checked by what it leaves behind: a program Windows refuses to start may leave
rem the error code unset.
curl.exe -fsSL -o "%WORK%\mordecai.zip" "%URL%"
if errorlevel 1 goto download_failed
if not exist "%WORK%\mordecai.zip" goto download_failed
tar.exe -xf "%WORK%\mordecai.zip" -C "%WORK%\x"
if errorlevel 1 goto download_failed
set "SRC="
for /d %%d in ("%WORK%\x\*") do if not defined SRC set "SRC=%%d"
if not defined SRC goto download_failed

if exist "%DEST%\" goto update_copy
echo Putting Mordecai in "%DEST%"
robocopy "%SRC%" "%DEST%" /E /NFL /NDL /NJH /NJS /NP >nul
goto copied
:update_copy
echo Updating your Mordecai in "%DEST%"
rem Keeps what makes the app yours: ms.config.json, generated and the Git history.
robocopy "%SRC%" "%DEST%" /E /NFL /NDL /NJH /NJS /NP /XD .git generated node_modules dist /XF ms.config.json >nul
:copied
if errorlevel 8 goto copy_failed
if not exist "%DEST%\scripts\install\install-windows.cmd" goto copy_failed
rd /s /q "%WORK%" 2>nul

set "MORDECAI_REPO=%REPO%"
set "MORDECAI_BRANCH=%BRANCH%"
call "%DEST%\scripts\install\install-windows.cmd"
goto done

:download_failed
rd /s /q "%WORK%" 2>nul
echo.
echo Setup stopped: couldn't download Mordecai.
echo Check your internet connection and try again.
goto done

:copy_failed
rd /s /q "%WORK%" 2>nul
echo.
echo Setup stopped: couldn't copy the new version into "%DEST%".
goto done

:done
endlocal
echo.
pause
