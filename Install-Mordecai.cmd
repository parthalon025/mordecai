@echo off
rem Windows: double-click to set up your own copy of Mordecai in your organization's Microsoft 365. See INSTALL.md.
rem On a computer where PowerShell is blocked, or won't run Mordecai's scripts (Group Policy allows only signed
rem ones), the same setup runs on Node.js instead.
rem Double-clicked inside Mordecai.zip, Windows runs this file alone from a temporary folder, with nothing of Mordecai beside
rem it: say to extract the zip first, before anything else runs. Both routes need install-windows.cmd, so it is the file to look for.
if exist "%~dp0scripts\install\install-windows.cmd" goto unzipped
echo Mordecai isn't unzipped yet. Right-click Mordecai.zip, choose Extract All, then double-click Install-Mordecai in the new folder.
goto finished
:unzipped
rem PowerShell must answer: when Windows refuses to start it ("Access is denied"), cmd may leave the
rem error code unset, so a check of the code alone takes the PowerShell path anyway.
set "PS_OK="
for /f %%r in ('powershell.exe -NoProfile -NonInteractive -Command "if ($ExecutionContext.SessionState.LanguageMode -eq 'FullLanguage') { 'ok' }" 2^>nul') do set "PS_OK=%%r"
if not "%PS_OK%"=="ok" goto install_without_powershell
rem The second question, asked with the real thing: execution policy doesn't govern a command, so PowerShell can answer the
rem first and then refuse the script file. PowerShell runs probe-windows.ps1, beside install-windows.ps1, the way it would
rem run install-windows.ps1; no answer means it won't run the setup script either. Asked only after the first said yes, so
rem a blocked PowerShell is never started twice.
set "PS_RUNS="
for /f %%r in ('powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "%~dp0scripts\install\probe-windows.ps1" 2^>nul') do set "PS_RUNS=%%r"
if not "%PS_RUNS%"=="ok" (
  echo PowerShell on this computer won't run Mordecai's setup script, so Mordecai installs without it.
  goto install_without_powershell
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install\install-windows.ps1"
goto finished
:install_without_powershell
call "%~dp0scripts\install\install-windows.cmd"
:finished
echo.
pause
