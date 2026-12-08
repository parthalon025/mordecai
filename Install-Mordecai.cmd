@echo off
rem Windows: double-click to set up your own copy of Mordecai in your organization's Microsoft 365. See INSTALL.md.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install\install-windows.ps1"
echo.
pause
