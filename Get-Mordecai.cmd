@echo off
rem Windows: download this one file and double-click it to install or update Mordecai. See INSTALL.md.
rem It downloads the newest Mordecai release with Windows' own curl and tar, then runs the installer
rem in the downloaded copy: install-windows.ps1, or install-windows.cmd (Node.js) where PowerShell is
rem blocked or won't run Mordecai's scripts (Group Policy allows only signed ones).
rem It runs from a copy of itself in the temporary folder, so its copy step never rewrites the file it runs (as in
rem Uninstall-Mordecai.cmd; see "Older getters" below). Started without "call", the copy has this window for good.
if "%~1"=="/from-temp" goto start
set "MORDECAI_GET_COPY=%TEMP%\mordecai-get-%RANDOM%%RANDOM%.cmd"
copy /y "%~f0" "%MORDECAI_GET_COPY%" >nul 2>&1 && "%MORDECAI_GET_COPY%" /from-temp
rem The copy couldn't be made: carry on from here.
:start
setlocal
rem PowerShell must answer: when Windows refuses to start it ("Access is denied"), cmd may leave the
rem error code unset, so a check of the code alone takes the PowerShell path anyway.
set "PS_OK="
for /f %%r in ('powershell.exe -NoProfile -NonInteractive -Command "if ($ExecutionContext.SessionState.LanguageMode -eq 'FullLanguage') { 'ok' }" 2^>nul') do set "PS_OK=%%r"
if not "%PS_OK%"=="ok" echo PowerShell is blocked on this computer, so Mordecai installs without it.
rem Reads the settings as UTF-8, so a folder name with accents comes through.
chcp 65001 >nul
rem The settings the installer records, so every way of updating finds the same copy.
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

rem Which Mordecai to download: the newest release, tagged
rem v<version> (such as v1.8.0). GitHub's releases/latest page sends you on to it, so curl reads
rem its tag from where it lands, with no hourly limit. Before the first release exists, or when
rem GitHub doesn't answer, the branch the installer recorded (main). MORDECAI_BRANCH set by hand
rem (for testing) always downloads that branch.
set "TAG="
rem MORDECAI_ARCHIVE names a Mordecai zip on this computer to use instead of a download (the installer
rem harness, tests/installer).
if defined MORDECAI_ARCHIVE goto tag_known
if defined MORDECAI_BRANCH goto tag_known
set "LATEST="
for /f "delims=" %%u in ('%SystemRoot%\System32\curl.exe -fsSLI -m 30 -o nul -w "%%{url_effective}" "https://github.com/%REPO%/releases/latest" 2^>nul') do set "LATEST=%%u"
if defined LATEST set "TAG=%LATEST:*/releases/tag/=%"
if defined TAG echo("%TAG%"| findstr /r /x /c:"\"v[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*\"" >nul || set "TAG="
:tag_known
if defined TAG (set "URL=https://github.com/%REPO%/archive/refs/tags/%TAG%.zip") else (set "URL=https://github.com/%REPO%/archive/refs/heads/%BRANCH%.zip")

set "WORK=%TEMP%\mordecai-%RANDOM%%RANDOM%"
mkdir "%WORK%\x"
if defined TAG (echo Downloading Mordecai %TAG:~1%...) else (echo Downloading the latest Mordecai...)
rem Windows' own curl and tar, by full path: a Git or other Unix tar earlier on PATH reads "C:\..." as
rem a remote host and fails.
rem Each step is checked by what it leaves behind: a program Windows refuses to start may leave
rem the error code unset.
if defined MORDECAI_ARCHIVE goto copy_archive
"%SystemRoot%\System32\curl.exe" -fsSL -o "%WORK%\mordecai.zip" "%URL%"
if errorlevel 1 goto download_failed
goto downloaded
::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::
::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::
::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::
::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::
::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::
::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::
rem Older getters. Release 1.15.2 and every one before it ran where it was double-clicked, and cmd reads a running batch
rem file by its place in the file. Double-clicked in the app folder, such a getter copies this file over its own at its
rem copy step, then reads on in this one from the byte its own copy step ended at: a byte in the lines of colons above (a
rem line that starts with a colon is a label, so they do nothing wherever it lands in them). Only such a getter gets here,
rem and it goes on from its own copy step. tests/lint/installer.mjs (the fifteenth rule) holds the byte each released
rem getter lands on, and says how many colons to add or remove when the lines above them grow or shrink.
goto copied_by_older_getter
:copy_archive
copy /y "%MORDECAI_ARCHIVE%" "%WORK%\mordecai.zip" >nul
:downloaded
if not exist "%WORK%\mordecai.zip" goto download_failed
"%SystemRoot%\System32\tar.exe" -xf "%WORK%\mordecai.zip" -C "%WORK%\x"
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
rem Keeps what makes the app yours: ms.config.json, gestalt.config.json (the organization's own Gestalt), generated and the Git history.
robocopy "%SRC%" "%DEST%" /E /NFL /NDL /NJH /NJS /NP /XD .git generated node_modules dist /XF ms.config.json gestalt.config.json >nul
:copied_by_older_getter
if errorlevel 8 goto copy_failed
rem A copy set up with 1.13.2 or earlier has no gestalt.config.json: the release's empty one goes in, only when the app folder has none.
robocopy "%SRC%" "%DEST%" gestalt.config.json /XC /XN /XO /NFL /NDL /NJH /NJS /NP >nul
:copied
if errorlevel 8 goto copy_failed
if not exist "%DEST%\scripts\install\install-windows.cmd" goto copy_failed
rd /s /q "%WORK%" 2>nul

set "MORDECAI_REPO=%REPO%"
set "MORDECAI_BRANCH=%BRANCH%"
if not "%PS_OK%"=="ok" goto install_without_powershell
rem The second question, asked with the real thing: execution policy doesn't govern a command, so PowerShell can answer the
rem first and then refuse the script file. PowerShell runs probe-windows.ps1, beside install-windows.ps1 in the copy it is
rem about to run, the way it would run install-windows.ps1; no answer means it won't run the setup script either. Asked
rem only after the first said yes, so a blocked PowerShell is never started twice. A release cut before the probe existed
rem has none (this file is republished from main ahead of the next release): then the first answer stands, as before.
if not exist "%DEST%\scripts\install\probe-windows.ps1" goto install_with_powershell
set "PS_RUNS="
for /f %%r in ('powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "%DEST%\scripts\install\probe-windows.ps1" 2^>nul') do set "PS_RUNS=%%r"
if "%PS_RUNS%"=="ok" goto install_with_powershell
echo PowerShell on this computer won't run Mordecai's setup script, so Mordecai installs without it.
goto install_without_powershell
rem Never give PowerShell a command line that downloads a script and runs it: Microsoft Defender
rem blocks that as Trojan:PowerShell/Sacepos, and the window only says "Access is denied".
rem tests/lint/installer.mjs checks for it.
:install_with_powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%DEST%\scripts\install\install-windows.ps1"
goto done
:install_without_powershell
rem call reads its argument a second time, so a caret or a percent sign in the folder's path ends in "The system cannot find
rem the path specified." Only for those two characters, the folder is entered and the launcher called by a relative name; every
rem other path keeps the full-path call below. The path is copied before delayed expansion is on, then tested for each of them.
rem The "or goto" follows the cd only: the launcher ends with a bare exit /b that passes a non-zero code on after "Setup stopped",
rem so one after its call would start the installer a second time (tests/lint/installer.mjs, the thirtieth rule).
set "HANDOVER_DIR=%DEST%"
setlocal enabledelayedexpansion
if not "!HANDOVER_DIR:^=!"=="!HANDOVER_DIR!" goto handover_relative
if not "!HANDOVER_DIR:%%=!"=="!HANDOVER_DIR!" goto handover_relative
endlocal
goto handover_full_path
:handover_relative
endlocal
cd /d "%HANDOVER_DIR%" 2>nul || goto handover_full_path
set "HANDOVER_DIR="
call scripts\install\install-windows.cmd
goto done
:handover_full_path
set "HANDOVER_DIR="
call "%DEST%\scripts\install\install-windows.cmd"
goto done

:download_failed
rem The step's exit code, kept first: in a .cmd file set resets it, but the value is read before that.
set "DOWNLOAD_CODE=%errorlevel%"
rem One more try, once a run, only for a download (no MORDECAI_ARCHIVE) that ended with curl's certificate exit codes, 35 or
rem 60. This line is the one rule that sends the getter there (tests/lint/installer-network.mjs holds it). Every other way in
rem (a missing zip, tar failing, no source folder) keeps the stop below.
if not defined MORDECAI_ARCHIVE if not defined GETTER_CERTIFICATE_RETRY for %%c in (35 60) do if "%DOWNLOAD_CODE%"=="%%c" goto certificate_retry
rd /s /q "%WORK%" 2>nul
echo.
echo Setup stopped: couldn't download Mordecai.
echo Check your internet connection and try again.
goto done

rem Windows' curl refuses a certificate whose list of withdrawn certificates it can't reach, as an inspecting device's often is
rem on a company network. The second try accepts that, as the browser does, and still refuses a withdrawn certificate
rem (--ssl-revoke-best-effort, only here; never --ssl-no-revoke or -k). The lookup is tried again too when it found no tag.
:certificate_retry
set "GETTER_CERTIFICATE_RETRY=%DOWNLOAD_CODE%"
echo Windows didn't accept the certificate for this download. Trying once more the way your browser does: a certificate whose list of withdrawn certificates can't be reached is accepted, and a withdrawn one is still refused.
if defined TAG goto certificate_retry_download
if defined MORDECAI_BRANCH goto certificate_retry_download
set "LATEST="
for /f "delims=" %%u in ('%SystemRoot%\System32\curl.exe -fsSLI --ssl-revoke-best-effort -m 30 -o nul -w "%%{url_effective}" "https://github.com/%REPO%/releases/latest" 2^>nul') do set "LATEST=%%u"
if defined LATEST set "TAG=%LATEST:*/releases/tag/=%"
if defined TAG echo("%TAG%"| findstr /r /x /c:"\"v[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*\"" >nul || set "TAG="
if defined TAG (set "URL=https://github.com/%REPO%/archive/refs/tags/%TAG%.zip") else (set "URL=https://github.com/%REPO%/archive/refs/heads/%BRANCH%.zip")
:certificate_retry_download
rem curl names its error (-S) into a file in the work folder, shown below.
"%SystemRoot%\System32\curl.exe" -fsSL --ssl-revoke-best-effort -o "%WORK%\mordecai.zip" "%URL%" 2>"%WORK%\curl-error.txt"
set "RETRY_CODE=%errorlevel%"
if exist "%WORK%\curl-error.txt" type "%WORK%\curl-error.txt"
if "%RETRY_CODE%"=="0" goto downloaded
rem The certificate stop: the retry ended with 60; or with 35 and curl's line names a certificate; or curl is older than 7.70
rem and refused the option (2) after a first try that ended with 60. Anything else (a 35 that names no certificate: a firewall
rem or proxy that resets the handshake) is today's stop. The installer lint holds these codes and names to CERTIFICATE_STOP_CODES
rem and CERTIFICATE_STOP_NAMES (tests/lint/installer-network.mjs), the same in every shell.
set "CERTIFICATE_STOP="
if "%RETRY_CODE%"=="60" set "CERTIFICATE_STOP=1"
if "%RETRY_CODE%"=="2" if "%GETTER_CERTIFICATE_RETRY%"=="60" set "CERTIFICATE_STOP=1"
if "%RETRY_CODE%"=="35" findstr /i /c:"CRYPT_E_" /c:"SEC_E_UNTRUSTED_ROOT" /c:"SEC_E_CERT" /c:"CERT_E_" /c:"certificate" "%WORK%\curl-error.txt" >nul 2>&1 && set "CERTIFICATE_STOP=1"
if not defined CERTIFICATE_STOP goto download_failed
rd /s /q "%WORK%" 2>nul
echo.
echo Setup stopped: couldn't download Mordecai.
echo Windows didn't accept the certificate this network showed for the download. On a company network, this is for your IT admin: show them the curl line above. On any other network, don't download Mordecai over it.
echo Until then, you can download https://github.com/%REPO%/releases/latest/download/Mordecai.zip in your browser and do what INSTALL.md says for this message (under If something goes wrong). If your browser warns that the connection isn't private, stop there and don't go past the warning.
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
rem The temporary copy removes itself last.
if "%~1"=="/from-temp" (goto) 2>nul & del "%~f0"
