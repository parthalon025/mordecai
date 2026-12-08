@echo off
rem Windows: double-click to set up your own copy of Mordecai in your organization's Microsoft 365. See INSTALL.md.
rem On a computer where PowerShell is blocked, the same setup runs on Node.js instead.
powershell.exe -NoProfile -NonInteractive -Command "if ($ExecutionContext.SessionState.LanguageMode -ne 'FullLanguage') { exit 3 }" >nul 2>&1
if errorlevel 1 (
  call "%~dp0scripts\install\install-windows.cmd"
) else (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install\install-windows.ps1"
)
echo.
pause
