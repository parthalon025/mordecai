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
call :install_program "Node.js (version %NODE_FLOOR% or newer)" "OpenJS.NodeJS.LTS" "https://nodejs.org/en/download"
if errorlevel 1 goto finished
if defined WINGET_HEX goto node_failed
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
call :node_major
if %NODE_MAJOR% LSS %NODE_FLOOR% goto restart_needed
:have_node

node "%~dp0install-windows.mjs"
goto finished

:restart_needed
echo.
echo Setup stopped: the new program was installed, but this window can't find it yet.
echo Close this window and double-click Install-Mordecai again. If it stops here again, install
echo it with its normal installer from its download page.
goto finished

:git_failed
echo.
echo Setup stopped: Windows couldn't install Git (winget ended with code 0x%WINGET_HEX%). Install Git for
echo Windows yourself from git-scm.com, or ask your IT admin to install it, then double-click Install-Mordecai again.
goto finished

:node_failed
echo.
echo Setup stopped: Windows couldn't install Node.js (winget ended with code 0x%WINGET_HEX%). Ask your IT admin to
echo install Node.js %NODE_FLOOR% or newer (an LTS version) on this computer, then double-click Install-Mordecai again.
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

rem Installs a program with winget, or opens its download page when winget isn't there.
rem Returns 1 when setup should stop here. WINGET_HEX is winget's code as 8 hex digits when the install didn't happen.
:install_program
set "WINGET_HEX="
where winget >nul 2>&1
if errorlevel 1 goto install_by_hand
echo.
echo Mordecai needs %~1. Windows may ask for permission; click Yes.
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
echo then double-click Install-Mordecai again.
start "" "%~3"
exit /b 1
