@echo off
rem Mordecai setup for Windows computers where PowerShell is blocked. Install-Mordecai.cmd and
rem Get-Mordecai.cmd run this when PowerShell won't start, or won't run Mordecai's setup script (an
rem execution policy Group Policy sets, such as AllSigned). It gets Git and Node.js ready, then
rem install-windows.mjs does the rest of what install-windows.ps1 does, asking in this window.
rem Safe to run again: steps that are already done are skipped. See INSTALL.md.
setlocal
cd /d "%~dp0..\.."
rem Lets names and messages with accents show and be typed correctly.
chcp 65001 >nul
rem The oldest Node.js major Mordecai runs on: every Node.js check and sentence here uses this name, and
rem install-windows.ps1 names the same floor (the gate's installer lint holds them equal).
set "NODE_FLOOR=24"
rem The computer's chip, read once: the 64-bit architecture Windows names for a 32-bit window (PROCESSOR_ARCHITEW6432)
rem when it is set, else the processor architecture. x86 here is 32-bit Windows; AMD64 is win-x64 and ARM64 is
rem win-arm64. install-windows.ps1 reads it the same way ($Chip).
set "CHIP=%PROCESSOR_ARCHITECTURE%"
if defined PROCESSOR_ARCHITEW6432 set "CHIP=%PROCESSOR_ARCHITEW6432%"

rem The Mordecai folder, as the stops name it (install-windows.mjs shows the same folder), and how this run started: MORDECAI_ENTRY,
rem which Get-Mordecai.cmd sets (get-mordecai for a first install, get-mordecai-update for an update) and Install-Mordecai.cmd doesn't.
rem Trimmed at both ends and read without regard to case, as the setup Module reads it (setup-check.mjs rerunWords). Batch trims
rem trailing spaces only, not a trailing tab: the value is set by Get-Mordecai.cmd and the Update icon, never typed, so none comes.
for %%f in ("%~dp0..\..") do set "APP_FOLDER=%%~ff"
set "ENTRY_ANSWER=%MORDECAI_ENTRY%"
if defined ENTRY_ANSWER for /f "tokens=*" %%a in ("%ENTRY_ANSWER%") do set "ENTRY_ANSWER=%%a"
:entry_trim
if not defined ENTRY_ANSWER goto entry_trimmed
if not "%ENTRY_ANSWER:~-1%"==" " goto entry_trimmed
set "ENTRY_ANSWER=%ENTRY_ANSWER:~0,-1%"
goto entry_trim
:entry_trimmed
rem The words that tell the Manager how to run setup again, by entry: a copy of the setup Module's table (setup-check.mjs RERUN_TABLE),
rem which this file can't call before Node.js works. The installer lint holds each phrase equal to the table's (the folder's variable
rem is its {folder}). The folder sits in double quotes, and a stop that shows a phrase is outside any parenthesized block, so a folder
rem name with ( ) or & can't end the line early. AGAIN_CAPITAL starts a sentence.
rem rerun-words-begin
set AGAIN=double-click Install-Mordecai again
if /i "%ENTRY_ANSWER%"=="get-mordecai" set AGAIN=double-click Get-Mordecai again, or Install-Mordecai in your Mordecai folder ("%APP_FOLDER%")
if /i "%ENTRY_ANSWER%"=="get-mordecai-update" set AGAIN=double-click Get-Mordecai (or Update Mordecai) again, or Install-Mordecai in your Mordecai folder ("%APP_FOLDER%")
set AGAIN_CAPITAL=D%AGAIN:~1%
rem rerun-words-end

rem An update: registered as this person's own app and published once (installed-version, in the
rem setup folder, is written after the first publish). Decided the same way as install-windows.mjs.
set "TOOLS=%LOCALAPPDATA%\MordecaiSetup"
if defined MORDECAI_SETUP_DIR set "TOOLS=%MORDECAI_SETUP_DIR%"
set "UPDATE="
if exist ms.config.json findstr /c:"ae965b09-e8d9-4df7-838a-94b9628c18d7" ms.config.json >nul || set "UPDATE=1"
if not exist ms.config.json set "UPDATE="
if not exist "%TOOLS%\installed-version" set "UPDATE="

rem Does this organization have its own Gestalt, so Copilot Studio gets connected? MORDECAI_GESTALT (1, yes, true or on asks for
rem it; anything else doesn't), else the answer remembered in the setup folder. install-windows.mjs decides it the same way.
set "GESTALT_ANSWER=%MORDECAI_GESTALT%"
if not defined GESTALT_ANSWER if exist "%TOOLS%\gestalt" set /p GESTALT_ANSWER=<"%TOOLS%\gestalt"
rem Trimmed at both ends, as the installers trim it: `set MORDECAI_GESTALT=1 && Get-Mordecai.cmd` stores "1 " with a trailing space.
if defined GESTALT_ANSWER for /f "tokens=*" %%a in ("%GESTALT_ANSWER%") do set "GESTALT_ANSWER=%%a"
:gestalt_trim
if not defined GESTALT_ANSWER goto gestalt_trimmed
if not "%GESTALT_ANSWER:~-1%"==" " goto gestalt_trimmed
set "GESTALT_ANSWER=%GESTALT_ANSWER:~0,-1%"
goto gestalt_trim
:gestalt_trimmed
set "GESTALT="
for %%v in (1 yes true on) do if /i "%GESTALT_ANSWER%"=="%%v" set "GESTALT=1"

echo.
if defined UPDATE goto welcome_update
echo This sets up your own copy of Mordecai in your organization's Microsoft 365.
echo It takes about 15 minutes.
echo.
echo Before you start, your IT admin needs to have:
echo   - turned on Copilot Managed Runtime for your organization
echo   - allowed the Microsoft connectors Mordecai uses: OneDrive for Business, Excel Online (Business),
echo     Microsoft Forms, Office 365 Outlook, SharePoint and Office 365 Users
if defined GESTALT echo   - allowed Microsoft Copilot Studio too, for your organization's own Gestalt (if Microsoft refuses it,
if defined GESTALT echo     setup goes on and Ask Gestalt stays off)
echo.
echo You need your Microsoft 365 work or school account. A browser opens when it's time to sign in.
echo.
choice /c YN /n /m "Start now? Press Y to start or N to cancel: "
goto welcome_answer
:welcome_update
echo Publish the newest Mordecai? Everyone in your organization who uses Mordecai gets this
echo version the next time they open it. It takes a few minutes.
echo.
choice /c YN /n /m "Press Y to update or N to cancel: "
:welcome_answer
if errorlevel 2 goto cancelled

rem winget's codes that mean the program is there: no applicable update, a version is already installed, restart to finish,
rem another version is already installed. Exit 0 and these run today's path; any other code means the install didn't happen.
rem install-windows.ps1 lists the same codes ($WingetWentIn); the installer lint holds the two lists equal.
set "WINGET_WENT_IN=0x8A15002B 0x8A150061 0x8A150109 0x8A15010D"

rem The Node.js download when winget can't install it (docs/adr/0021): curl gives up when it can't connect within
rem DOWNLOAD_CONNECT_WAIT seconds, or when the transfer stays below DOWNLOAD_LOW_SPEED bytes a second for DOWNLOAD_LOW_SPEED_TIME
rem seconds (a stalled download). install-windows.ps1 names the same three; the installer lint holds them equal.
set "DOWNLOAD_CONNECT_WAIT=30"
set "DOWNLOAD_LOW_SPEED=1000"
set "DOWNLOAD_LOW_SPEED_TIME=60"
rem The pinned downloads (program, version, platform-chip, SHA-256, file name), or the list MORDECAI_DOWNLOADS names; and the
rem chip's name in it. MORDECAI_DOWNLOAD_DIR (the installer harness, tests/installer) stands in for nodejs.org: the listed file is
rem copied from that folder instead of downloaded. The pin, checksum, unpack and run checks run either way.
set "DOWNLOADS=%~dp0downloads.txt"
if defined MORDECAI_DOWNLOADS set "DOWNLOADS=%MORDECAI_DOWNLOADS%"
set "NODE_CHIP="
if /i "%CHIP%"=="AMD64" set "NODE_CHIP=win-x64"
if /i "%CHIP%"=="ARM64" set "NODE_CHIP=win-arm64"

rem Where winget puts Git and Node.js, for a window opened before they were installed.
if exist "%ProgramFiles%\Git\cmd\git.exe" set "PATH=%PATH%;%ProgramFiles%\Git\cmd"
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%PATH%;%ProgramFiles%\nodejs"

rem 32-bit Windows: Node.js comes only for 64-bit Windows, so with no Node.js at or above the floor on PATH setup stops
rem here, before any winget request. The installer lint holds this check before the Git step.
call :node_major
if %NODE_MAJOR% LSS %NODE_FLOOR% if /i "%CHIP%"=="x86" goto windows_32bit

echo.
echo ==== Checking for Git
where git >nul 2>&1
if not errorlevel 1 goto have_git
call :install_program "Git" "Git.Git" "https://git-scm.com/download/win"
if errorlevel 1 goto finished
if defined WINGET_HEX goto git_failed
if exist "%ProgramFiles%\Git\cmd\git.exe" set "PATH=%PATH%;%ProgramFiles%\Git\cmd"
where git >nul 2>&1
if not errorlevel 1 goto have_git
rem Git for Windows installs for one user into this folder when a standard user installs it. Looked at only here, after
rem winget's code went in and Git still isn't found; rebuilding PATH from the registry was rejected (#320, decision 2).
if exist "%LOCALAPPDATA%\Programs\Git\cmd\git.exe" set "PATH=%PATH%;%LOCALAPPDATA%\Programs\Git\cmd"
where git >nul 2>&1
if errorlevel 1 goto restart_needed
:have_git

echo.
echo ==== Checking for Node.js
call :node_major
if %NODE_MAJOR% GEQ %NODE_FLOOR% goto have_node
rem Setup's own Node.js, from an earlier run's download: used when it runs and reports the floor or newer.
call :own_node
if defined OWN_NODE goto have_own_node
rem No winget: the download question, in place of Node.js's download page (its installer needs an administrator).
set "NO_WINGET="
where winget >nul 2>&1
if errorlevel 1 set "NO_WINGET=1"
if defined NO_WINGET goto node_fallback
call :install_program "Node.js (version %NODE_FLOOR% or newer)" "OpenJS.NodeJS.LTS" "https://nodejs.org/en/download"
if errorlevel 1 goto finished
if defined WINGET_HEX goto node_fallback
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
call :node_major
if %NODE_MAJOR% LSS %NODE_FLOOR% goto restart_needed
goto have_node

:have_own_node
set "PATH=%TOOLS%\node;%PATH%"
echo Using Node.js %OWN_NODE% from the setup folder, where setup put it earlier.
goto have_node

rem ---- Setup's own Node.js: asked for, pinned, downloaded, checked, unpacked and tried (docs/adr/0021) ----
:node_fallback
echo.
if defined MORDECAI_DOWNLOADS echo Setup is using the downloads list named by MORDECAI_DOWNLOADS, not its own.
if %NODE_MAJOR% GTR 0 echo This computer has Node.js %NODE_MAJOR%, and Mordecai needs %NODE_FLOOR% or newer.
if defined WINGET_HEX echo Windows couldn't install Node.js (winget ended with code 0x%WINGET_HEX%).
if defined NO_WINGET echo Windows can't install Node.js here: winget, the program Windows installs it with, isn't on this computer.
rem The pin is read, and its version, checksum and file name checked, before anything is fetched.
call :read_pin
if not defined PIN_OK goto node_unchecked
echo Setup can download Node.js %PIN_VERSION% from nodejs.org into the setup folder and use it for Mordecai only. That
echo needs no administrator and changes nothing else on this computer.
choice /c YN /n /m "Download it now? Press Y to download or N to cancel: "
if errorlevel 2 goto cancelled
rem Windows' own curl and tar, by full path: Windows 10 before version 1803 has neither.
if not exist "%SystemRoot%\System32\curl.exe" goto node_no_tools
if not exist "%SystemRoot%\System32\tar.exe" goto node_no_tools
if not exist "%TOOLS%\" mkdir "%TOOLS%" >nul 2>&1
rem The mark: the uninstaller counts the setup folder as Mordecai's from here on, even if this run stops.
> "%TOOLS%\node-version" echo %PIN_VERSION%
rem Every step works in the setup folder and names its files bare, so nothing on screen shows the user folder's path.
pushd "%TOOLS%" || goto node_unpack_failed
set "IN_TOOLS=1"
call :node_leftovers
echo.
echo ==== Downloading Node.js %PIN_VERSION% from nodejs.org
if defined MORDECAI_DOWNLOAD_DIR (copy /y "%MORDECAI_DOWNLOAD_DIR%\%PIN_FILE%" node-download.zip >nul 2>&1) else (call :node_curl)
if errorlevel 1 goto node_download_failed
:node_downloaded
if not exist node-download.zip goto node_download_failed
echo.
echo ==== Checking the download against the checksum nodejs.org published
rem certutil's output is read here and never shown. Its hash line, spaces removed and lowercased, must itself be 64 hex
rem characters before the two are compared: two empty values never pass.
set "GOT_HASH="
for /f "skip=1 delims=" %%h in ('"%SystemRoot%\System32\certutil.exe" -hashfile node-download.zip SHA256 2^>nul') do if not defined GOT_HASH set "GOT_HASH=%%h"
if defined GOT_HASH set "GOT_HASH=%GOT_HASH: =%"
if defined GOT_HASH for %%c in (a b c d e f) do call set "GOT_HASH=%%GOT_HASH:%%c=%%c%%"
call :is_hash "%GOT_HASH%"
if not defined IS_HASH goto node_unchecked
if not "%GOT_HASH%"=="%PIN_HASH%" goto node_mismatch
echo.
echo ==== Unpacking Node.js into the setup folder
mkdir node-unpack >nul 2>&1
"%SystemRoot%\System32\tar.exe" -xf node-download.zip -C node-unpack --strip-components=1 >nul 2>&1
if errorlevel 1 goto node_unpack_failed
rem The unpacked Node.js must run and report exactly the pinned version before setup uses it.
set "GOT_VERSION="
for /f "delims=" %%v in ('node-unpack\node.exe --version 2^>nul') do if not defined GOT_VERSION set "GOT_VERSION=%%v"
if not "%GOT_VERSION%"=="v%PIN_VERSION%" goto node_wont_run
if exist node\ rd /s /q node >nul 2>&1
if exist node\ goto node_unpack_failed
ren node-unpack node >nul 2>&1
if not exist node\node.exe goto node_unpack_failed
del /f /q node-download.zip >nul 2>&1
popd
set "IN_TOOLS="
rem First on PATH for this run only: the rest of setup, npm and Microsoft's setup tool use it. Nothing is saved.
set "PATH=%TOOLS%\node;%PATH%"
echo.
echo Node.js %PIN_VERSION% is ready in the setup folder. Setup uses it for Mordecai only.
:have_node

node "%~dp0install-windows.mjs"
goto finished

:restart_needed
echo.
echo Setup stopped: the new program was installed, but this window can't find it yet.
echo Close this window and %AGAIN%. If it stops here again, install
echo it with its normal installer from its download page.
goto finished

:git_failed
echo.
echo Setup stopped: Windows couldn't install Git (winget ended with code 0x%WINGET_HEX%). Install Git for
echo Windows yourself from git-scm.com, or ask your IT admin to install it, then %AGAIN%.
goto finished

rem ---- The Node.js download's stops: each removes what this run left (the download and the unpack folder) ----
:node_download_failed
rem The step's exit code, kept first: in a .cmd file set resets it, but the value is read before that.
set "NODE_DOWNLOAD_CODE=%errorlevel%"
set "PROXY_KIND=none"
set "PROXY_DIFFERS="
rem One more try, once a run, only for a download from nodejs.org (no MORDECAI_DOWNLOAD_DIR): one that ended with curl's
rem certificate exit codes, 35 or 60, or one that couldn't connect (curl's connection codes, 5 6 7 28 56: CURL_NETWORK_CODES in
rem scripts/install/setup-check.mjs) on a computer set to use a proxy the failed try didn't use (Get-Mordecai.cmd's rule;
rem tests/lint/installer-network.mjs holds it). Either reads that proxy first (:node_proxy_reader), so the one retry turns on all it can.
if defined MORDECAI_DOWNLOAD_DIR goto node_download_stop
if defined NODE_RETRY goto node_download_stop
for %%c in (35 60) do if "%NODE_DOWNLOAD_CODE%"=="%%c" call :node_proxy_reader
for %%c in (5 6 7 28 56) do if "%NODE_DOWNLOAD_CODE%"=="%%c" call :node_proxy_reader
if "%PROXY_KIND%"=="proxy" call :node_proxy_differs
for %%c in (35 60) do if "%NODE_DOWNLOAD_CODE%"=="%%c" goto node_download_retry
if defined PROXY_DIFFERS for %%c in (5 6 7 28 56) do if "%NODE_DOWNLOAD_CODE%"=="%%c" goto node_download_retry
:node_download_stop
set "NODE_STOP_CODE=%NODE_DOWNLOAD_CODE%"
:node_download_stop_code
rem The stops in the setup Module's order (stopChoice): a download that couldn't connect is the proxy stop when the run had a proxy of
rem its own (only asked about with "if defined"), and the script stop when the computer finds its proxy through a script. Every
rem other code, and a download with no proxy, keeps #320's words.
set "NODE_STOP_NETWORK="
for %%c in (5 6 7 28 56) do if "%NODE_STOP_CODE%"=="%%c" set "NODE_STOP_NETWORK=1"
call :node_stop
if not defined NODE_STOP_NETWORK goto node_download_stop_today
if defined HTTPS_PROXY goto node_proxy_stop
if defined ALL_PROXY goto node_proxy_stop
if "%PROXY_KIND%"=="script" goto node_script_stop
:node_download_stop_today
echo Setup stopped: Couldn't download Node.js from nodejs.org. Check your internet connection and %AGAIN%.
echo If it stops here again, ask your IT admin whether nodejs.org is blocked, or ask them to install
echo Node.js %NODE_FLOOR% or newer (an LTS version) on this computer.
goto finished
:node_proxy_stop
echo Setup stopped: Couldn't download Node.js from nodejs.org. This computer is set to use a proxy, and the connection through it failed. This is for your IT admin: the proxy may ask for a sign-in, which setup can't give, or it may block nodejs.org. Show them the curl line above. They can also install Node.js %NODE_FLOOR% or newer (an LTS version) on this computer.
goto finished
:node_script_stop
echo Setup stopped: Couldn't download Node.js from nodejs.org. This computer finds its proxy through a proxy script, which setup can't read. This is for your IT admin: ask them to put the proxy's address in the HTTPS_PROXY setting for your account. Show them the curl line above. They can also install Node.js %NODE_FLOOR% or newer (an LTS version) on this computer.
goto finished

rem The Node.js download's one more try, as Get-Mordecai.cmd's. Windows' curl refuses a certificate whose list of withdrawn
rem certificates it can't reach, as an inspecting device's often is on a company network; and curl never reads the proxy in Windows'
rem internet settings. The retry turns on both: the best-effort revocation check, which accepts such a certificate, as the browser does,
rem and still refuses a withdrawn one (--ssl-revoke-best-effort, only in a retry label; never --ssl-no-revoke, -k or a proxy sign-in),
rem and, when the computer is set to use a proxy the first try didn't, that proxy (-x with the reader's address).
:node_download_retry
set "NODE_RETRY=%NODE_DOWNLOAD_CODE%"
set "NODE_RETRY_CERTIFICATE="
for %%c in (35 60) do if "%NODE_DOWNLOAD_CODE%"=="%%c" set "NODE_RETRY_CERTIFICATE=1"
if defined NODE_RETRY_CERTIFICATE echo Windows didn't accept the certificate for this download. Trying once more the way your browser does: a certificate whose list of withdrawn certificates can't be reached is accepted, and a withdrawn one is still refused.
if defined NODE_RETRY_CERTIFICATE if defined PROXY_DIFFERS echo It also goes through the proxy this computer is set to use, as your browser does.
if not defined NODE_RETRY_CERTIFICATE echo Windows couldn't connect to nodejs.org directly. This computer is set to use a proxy, as your browser does, so setup tries once more through it, and uses it for the rest of this run.
if defined PROXY_DIFFERS goto node_download_retry_proxy
call :node_curl_retry
set "NODE_RETRY_CODE=%errorlevel%"
goto node_download_retry_said
:node_download_retry_proxy
call :node_curl_retry_proxy
set "NODE_RETRY_CODE=%errorlevel%"
rem curl older than 7.70 refuses --ssl-revoke-best-effort (2) before it connects: through the proxy, the same call runs without it.
if not "%NODE_RETRY_CODE%"=="2" goto node_download_retry_said
call :node_curl_retry_proxy_older
set "NODE_RETRY_CODE=%errorlevel%"
:node_download_retry_said
if exist node-download-error.txt type node-download-error.txt
if "%NODE_RETRY_CODE%"=="0" del /f /q node-download-error.txt >nul 2>&1
if "%NODE_RETRY_CODE%"=="0" if defined PROXY_DIFFERS goto node_proxy_hand_on
if "%NODE_RETRY_CODE%"=="0" goto node_downloaded
rem The certificate stop: the retry ended with 60; or with 35 and curl's line names a certificate; or curl is older than 7.70
rem and refused the option (2) after a first try that ended with 60. Then the proxy stop, when the retry went through the computer's
rem proxy and still couldn't get through: the proxy refused or asked for a sign-in (curl 8 with --fail ends that with 22; older curl
rem with 56), or couldn't be reached. Anything else is a stop above, chosen by the retry's code. The installer lint holds these codes
rem and names to CERTIFICATE_STOP_CODES and CERTIFICATE_STOP_NAMES (tests/lint/installer-network.mjs), and the proxy stop's codes to
rem CURL_PROXY_STOP_CODES (setup-check.mjs).
set "NODE_CERTIFICATE_STOP="
if "%NODE_RETRY_CODE%"=="60" set "NODE_CERTIFICATE_STOP=1"
if "%NODE_RETRY_CODE%"=="2" if "%NODE_RETRY%"=="60" set "NODE_CERTIFICATE_STOP=1"
if "%NODE_RETRY_CODE%"=="35" findstr /i /c:"CRYPT_E_" /c:"SEC_E_UNTRUSTED_ROOT" /c:"SEC_E_CERT" /c:"CERT_E_" /c:"certificate" node-download-error.txt >nul 2>&1 && set "NODE_CERTIFICATE_STOP=1"
if defined NODE_CERTIFICATE_STOP goto node_certificate_stop
set "NODE_STOP_CODE=%NODE_RETRY_CODE%"
if not defined PROXY_DIFFERS goto node_download_stop_code
for %%c in (5 6 7 22 28 35 52 56) do if "%NODE_RETRY_CODE%"=="%%c" goto node_proxy_stop_retried
goto node_download_stop_code
:node_proxy_stop_retried
call :node_stop
goto node_proxy_stop
:node_certificate_stop
call :node_stop
echo Setup stopped: Couldn't download Node.js from nodejs.org. Windows didn't accept the certificate this network showed
echo for the download. On a company network, this is for your IT admin: show them the curl line above. On any other
echo network, don't download Node.js over it. They can also install Node.js %NODE_FLOOR% or newer (an LTS version) on this
echo computer.
goto finished

rem The hand-on: the retry through the computer's proxy worked, so the rest of this run (npm, Microsoft's setup tool and Git) uses
rem that proxy from its first try, as after Get-Mordecai.cmd's: HTTPS_PROXY and HTTP_PROXY, NO_PROXY (the run's own value, read
rem through for /f and never expanded, with loopback added; loopback alone when the run has none) and NODE_USE_ENV_PROXY. Only this
rem window has them, until setup ends; nothing is saved. A narrower NO_PROXY rule than the setup Module's retry (retryEnv) on purpose:
rem no computer's leave-out list and no de-duplication, since cmd can't check those entries safely before Node.js exists; a later npm,
rem setup tool or Git failure gets the Module's leave-out retry (LEAVE_OUT_LINE) when the computer leaves addresses out.
:node_proxy_hand_on
set "HTTPS_PROXY=http://%PROXY_ADDRESS%"
set "HTTP_PROXY=http://%PROXY_ADDRESS%"
set "HAND_ON_KEPT="
for /f "tokens=1* delims==" %%a in ('set NO_PROXY 2^>nul') do if /i "%%a"=="NO_PROXY" (set "NO_PROXY=%%b,localhost,127.0.0.1,::1" & set "HAND_ON_KEPT=1")
if not defined HAND_ON_KEPT set "NO_PROXY=localhost,127.0.0.1,::1"
set "NODE_USE_ENV_PROXY=1"
goto node_downloaded

:node_mismatch
call :node_stop
echo Setup stopped: The Node.js download didn't match the checksum nodejs.org published, so setup deleted it without
echo running it. %AGAIN_CAPITAL% to download it once more. If it stops here again, something on your
echo network changes downloads: ask your IT admin to install Node.js %NODE_FLOOR% or newer (an LTS version) on this computer.
goto finished

:node_unchecked
call :node_stop
echo Setup stopped: Setup couldn't check the Node.js download against the checksum nodejs.org published, so it kept nothing
echo and ran nothing. Ask your IT admin to install Node.js %NODE_FLOOR% or newer (an LTS version) on this computer, then
echo %AGAIN%.
goto finished

:node_unpack_failed
call :node_stop
echo Setup stopped: Couldn't unpack Node.js into the setup folder. Close any other window that uses Mordecai setup, then
echo %AGAIN%. If it stops here again, ask your IT admin to install Node.js %NODE_FLOOR% or newer
echo (an LTS version) on this computer.
goto finished

:node_no_tools
call :node_stop
echo Setup stopped: This version of Windows has no built-in curl and tar, which setup downloads Node.js with. Ask your IT
echo admin to install Node.js %NODE_FLOOR% or newer (an LTS version) on this computer, then %AGAIN%.
goto finished

:node_wont_run
call :node_stop
echo Setup stopped: Node.js was downloaded, but Windows wouldn't run it from your user folder. Installing Node.js for
echo everyone on this computer needs an administrator: ask your IT admin to install Node.js %NODE_FLOOR% or newer (an LTS
echo version), then %AGAIN%.
goto finished

:windows_32bit
echo.
echo Setup stopped: Mordecai can't be set up on this computer: it runs 32-bit Windows, and Node.js %NODE_FLOOR%, which
echo Mordecai needs, comes only for 64-bit Windows. Set Mordecai up on a 64-bit Windows computer or a Mac.
goto finished

:cancelled
echo.
echo Setup cancelled. Nothing more was changed.
goto finished

:finished
endlocal
exit /b

rem Sets NODE_MAJOR to the installed Node.js major version, or 0 when there is none.
:node_major
set "NODE_MAJOR=0"
for /f "tokens=1 delims=.v" %%v in ('node --version 2^>nul') do set "NODE_MAJOR=%%v"
exit /b 0

rem Sets OWN_NODE to the version (without its v) of setup's own Node.js in the setup folder, when it runs and reports the floor
rem or newer; else leaves it empty. It runs from the setup folder by a bare name, so no error shows the user folder's path.
:own_node
set "OWN_NODE="
set "OWN_VERSION="
if not exist "%TOOLS%\node\node.exe" exit /b 0
pushd "%TOOLS%" || exit /b 0
for /f "delims=" %%v in ('node\node.exe --version 2^>nul') do if not defined OWN_VERSION set "OWN_VERSION=%%v"
popd
if not defined OWN_VERSION exit /b 0
echo %OWN_VERSION%| findstr /r /x "v[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*" >nul || exit /b 0
set "OWN_MAJOR=0"
for /f "tokens=1 delims=.v" %%m in ("%OWN_VERSION%") do set "OWN_MAJOR=%%m"
if %OWN_MAJOR% GEQ %NODE_FLOOR% set "OWN_NODE=%OWN_VERSION:~1%"
exit /b 0

rem Reads this chip's Node.js line from the downloads list. Sets PIN_OK, with PIN_VERSION, PIN_HASH and PIN_FILE, only when the
rem list has exactly one such line, of five fields, whose version is three dot-separated numbers, whose SHA-256 is exactly 64
rem lowercase hex characters, and whose file name is nodejs.org's for that version and chip.
:read_pin
set "PIN_OK="
set "PIN_VERSION="
set "PIN_HASH="
set "PIN_FILE="
set "PIN_LINES=0"
if not defined NODE_CHIP exit /b 0
if not exist "%DOWNLOADS%" exit /b 0
for /f "usebackq eol=# tokens=1-6" %%a in ("%DOWNLOADS%") do if "%%a"=="node" if "%%c"=="%NODE_CHIP%" call :pin_line "%%b" "%%d" "%%e" "%%f"
if not "%PIN_LINES%"=="1" exit /b 0
echo %PIN_VERSION%| findstr /r /x "[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*" >nul || exit /b 0
call :is_hash "%PIN_HASH%"
if not defined IS_HASH exit /b 0
if not "%PIN_FILE%"=="node-v%PIN_VERSION%-%NODE_CHIP%.zip" exit /b 0
set "PIN_OK=1"
exit /b 0
:pin_line
set /a "PIN_LINES+=1"
set "PIN_VERSION=%~1"
set "PIN_HASH=%~2"
set "PIN_FILE=%~3"
rem A sixth field: the line isn't the list's format.
if not "%~4"=="" set "PIN_LINES=2"
exit /b 0

rem Sets IS_HASH when %1 is exactly 64 lowercase hex characters.
:is_hash
set "IS_HASH="
set "HASH_TEXT=%~1"
if not defined HASH_TEXT exit /b 0
if "%HASH_TEXT:~63,1%"=="" exit /b 0
if not "%HASH_TEXT:~64%"=="" exit /b 0
echo %HASH_TEXT%| findstr /r /x "[0123456789abcdef]*" >nul && set "IS_HASH=1"
exit /b 0

rem The Node.js download, with Windows' own curl: -q first, so no personal curl settings file (_curlrc) is read; the
rem certificate and settings variables unset for this call only; HTTPS only, no redirect followed, no certificate or
rem revocation check weakened, a failed HTTP answer a failure, the connect wait and the low-speed limit. Run in the setup folder.
:node_curl
setlocal
set "CURL_CA_BUNDLE="
set "SSL_CERT_FILE="
set "SSL_CERT_DIR="
set "CURL_HOME="
"%SystemRoot%\System32\curl.exe" -q --proto =https --fail --show-error --progress-bar --connect-timeout %DOWNLOAD_CONNECT_WAIT% --speed-limit %DOWNLOAD_LOW_SPEED% --speed-time %DOWNLOAD_LOW_SPEED_TIME% -o node-download.zip https://nodejs.org/dist/v%PIN_VERSION%/%PIN_FILE%
endlocal & exit /b %ERRORLEVEL%

rem The download's one more try (:node_download_retry): the same call with --ssl-revoke-best-effort, silent but for curl's
rem error, which goes to node-download-error.txt for the window. Run in the setup folder.
:node_curl_retry
setlocal
set "CURL_CA_BUNDLE="
set "SSL_CERT_FILE="
set "SSL_CERT_DIR="
set "CURL_HOME="
"%SystemRoot%\System32\curl.exe" -q --proto =https --fail --silent --show-error --ssl-revoke-best-effort --connect-timeout %DOWNLOAD_CONNECT_WAIT% --speed-limit %DOWNLOAD_LOW_SPEED% --speed-time %DOWNLOAD_LOW_SPEED_TIME% -o node-download.zip https://nodejs.org/dist/v%PIN_VERSION%/%PIN_FILE% 2>node-download-error.txt
endlocal & exit /b %ERRORLEVEL%

rem The same one more try through the computer's proxy (-x with the reader's address); and, when curl is older than 7.70 and refused
rem --ssl-revoke-best-effort (2) before it connected, the same call without it. Run in the setup folder.
:node_curl_retry_proxy
setlocal
set "CURL_CA_BUNDLE="
set "SSL_CERT_FILE="
set "SSL_CERT_DIR="
set "CURL_HOME="
"%SystemRoot%\System32\curl.exe" -q --proto =https --fail --silent --show-error -x "http://%PROXY_ADDRESS%" --ssl-revoke-best-effort --connect-timeout %DOWNLOAD_CONNECT_WAIT% --speed-limit %DOWNLOAD_LOW_SPEED% --speed-time %DOWNLOAD_LOW_SPEED_TIME% -o node-download.zip https://nodejs.org/dist/v%PIN_VERSION%/%PIN_FILE% 2>node-download-error.txt
endlocal & exit /b %ERRORLEVEL%
:node_curl_retry_proxy_older
setlocal
set "CURL_CA_BUNDLE="
set "SSL_CERT_FILE="
set "SSL_CERT_DIR="
set "CURL_HOME="
"%SystemRoot%\System32\curl.exe" -q --proto =https --fail --silent --show-error -x "http://%PROXY_ADDRESS%" --connect-timeout %DOWNLOAD_CONNECT_WAIT% --speed-limit %DOWNLOAD_LOW_SPEED% --speed-time %DOWNLOAD_LOW_SPEED_TIME% -o node-download.zip https://nodejs.org/dist/v%PIN_VERSION%/%PIN_FILE% 2>node-download-error.txt
endlocal & exit /b %ERRORLEVEL%

rem The proxy this computer is set to use (PROXY_KIND, PROXY_ADDRESS), read by proxy-reader.cmd beside this file, Get-Mordecai.cmd's
rem reader byte for byte (the installer lint holds them the same). Its folder is entered and the reader called by a relative name:
rem call reads a full path a second time, so a caret or a percent sign in it would break the call. The setup folder comes back after.
:node_proxy_reader
set "PROXY_KIND=none"
set "PROXY_ADDRESS="
pushd "%~dp0" || exit /b 0
call .\proxy-reader.cmd
popd
exit /b 0

rem Whether the computer's proxy (PROXY_ADDRESS) differs from the one the failed try used: curl uses HTTPS_PROXY, or else ALL_PROXY.
rem The run's value is compared without being read or expanded (set <name>, then findstr against the checked address); one with a
rem user name never matches, so the retry goes through the computer's proxy with no password (Get-Mordecai.cmd's :proxy_differs).
:node_proxy_differs
set "PROXY_DIFFERS=1"
if not defined HTTPS_PROXY goto node_proxy_differs_all
set HTTPS_PROXY 2>nul| findstr /i /x /c:"HTTPS_PROXY=%PROXY_ADDRESS%" /c:"HTTPS_PROXY=http://%PROXY_ADDRESS%" /c:"HTTPS_PROXY=http://%PROXY_ADDRESS%/" >nul && set "PROXY_DIFFERS="
exit /b 0
:node_proxy_differs_all
if not defined ALL_PROXY exit /b 0
set ALL_PROXY 2>nul| findstr /i /x /c:"ALL_PROXY=%PROXY_ADDRESS%" /c:"ALL_PROXY=http://%PROXY_ADDRESS%" /c:"ALL_PROXY=http://%PROXY_ADDRESS%/" >nul && set "PROXY_DIFFERS="
exit /b 0

rem Removes an earlier run's download, its error file and unpack folder from the setup folder (the working folder).
:node_leftovers
if exist node-download.zip del /f /q node-download.zip >nul 2>&1
if exist node-download-error.txt del /f /q node-download-error.txt >nul 2>&1
if exist node-unpack\ rd /s /q node-unpack >nul 2>&1
exit /b 0

rem Before a Node.js download stop: removes what this run left, and leaves the setup folder.
:node_stop
if not defined IN_TOOLS if exist "%TOOLS%\" pushd "%TOOLS%" && set "IN_TOOLS=1"
if defined IN_TOOLS call :node_leftovers
if defined IN_TOOLS popd
set "IN_TOOLS="
echo.
exit /b 0

rem Installs a program with winget, or opens its download page when winget isn't there.
rem Returns 1 when setup should stop here. WINGET_HEX is winget's code as 8 hex digits when the install didn't happen.
:install_program
set "WINGET_HEX="
where winget >nul 2>&1
if errorlevel 1 goto install_by_hand
echo.
echo Mordecai needs %~1. Windows may ask for permission; click Yes.
if "%~2"=="OpenJS.NodeJS.LTS" call :admin_note
choice /c YN /n /m "Install it now? Press Y to install or N to cancel: "
if errorlevel 2 (
  echo.
  echo Setup cancelled. Nothing more was changed.
  exit /b 1
)
echo.
echo ==== Installing %~1
winget install --id %~2 -e --silent --accept-package-agreements --accept-source-agreements
set "WINGET_CODE=%ERRORLEVEL%"
rem Read on the line right after winget, never inside a bracketed block (cmd expands the block before winget runs), and
rem compared as a number: winget's codes are negative, and "if errorlevel 1" is false for them.
if %WINGET_CODE% EQU 0 exit /b 0
set "WINGET_WENT="
for %%c in (%WINGET_WENT_IN%) do call :winget_went_in %%c
if defined WINGET_WENT exit /b 0
call :winget_hex
exit /b 0

rem Node.js's install question, which Windows may follow with an administrator box: what to do without the name and password.
:admin_note
echo If Windows asks for an administrator's name and password and you don't have them, click No: setup then offers
echo another way.
exit /b 0

rem Sets WINGET_WENT when winget's code is the listed code %1 (0x... hex, which set /a reads as the same negative number).
:winget_went_in
set /a "WENT_IN_CODE=%~1"
if %WINGET_CODE% EQU %WENT_IN_CODE% set "WINGET_WENT=1"
exit /b 0

rem Sets WINGET_HEX to winget's code as 8 hex digits, built four bits at a time from the lowest.
:winget_hex
set "WINGET_HEX="
set /a "HEX_REST=WINGET_CODE"
for %%i in (1 2 3 4 5 6 7 8) do call :winget_hex_digit
exit /b 0
:winget_hex_digit
set /a "HEX_DIGIT=HEX_REST & 15", "HEX_REST=(HEX_REST >> 4) & 0x0FFFFFFF"
set "HEX_DIGITS=0123456789ABCDEF"
call set "WINGET_HEX=%%HEX_DIGITS:~%HEX_DIGIT%,1%%%WINGET_HEX%"
exit /b 0
:install_by_hand
echo.
echo Mordecai needs %~1. Its download page opens now: install it with the normal installer,
echo then %AGAIN%.
start "" "%~3"
exit /b 1
