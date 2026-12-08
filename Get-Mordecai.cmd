@echo off
rem Windows: download this one file and double-click it to install or update Mordecai. See INSTALL.md.
rem It fetches the latest installer from GitHub and runs it.
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072; iex ((New-Object Net.WebClient).DownloadString('https://raw.githubusercontent.com/parthalon025/mordecai/main/scripts/install/get-mordecai.ps1'))"
echo.
pause
