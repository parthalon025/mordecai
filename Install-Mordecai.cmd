@echo off
rem Windows: double-click to set up your own copy of Mordecai in your organization's Microsoft 365. See INSTALL.md.
rem On a computer where PowerShell is blocked, the same setup runs on Node.js instead.
rem PowerShell must answer: when Windows refuses to start it ("Access is denied"), cmd may leave the
rem error code unset, so a check of the code alone takes the PowerShell path anyway.
set "PS_OK="
for /f %%r in ('powershell.exe -NoProfile -NonInteractive -Command "if ($ExecutionContext.SessionState.LanguageMode -eq 'FullLanguage') { 'ok' }" 2^>nul') do set "PS_OK=%%r"
if not "%PS_OK%"=="ok" (
  call "%~dp0scripts\install\install-windows.cmd"
) else (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install\install-windows.ps1"
)
echo.
pause
