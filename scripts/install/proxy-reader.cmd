@echo off
rem The proxy reader for the Node.js download (#377, #384): the proxy this computer is set to use, read only after the download
rem from nodejs.org failed, before Node.js exists. Its subroutine below is Get-Mordecai.cmd's :proxy_reader byte for byte: the
rem installer lint holds the two the same, and the installer harness's self-test holds this file to the setup Module's reader
rem (parseWindowsProxy in setup-check.mjs) on every sample. It sets PROXY_KIND (proxy, script or none) and PROXY_ADDRESS
rem (<host>:<port>, with proxy only), and leaves nothing else.
rem Each caller enters this folder and names the file .\proxy-reader.cmd (call reads a full path a second time, so a caret or a
rem percent sign in it would break the call; and cmd may be set not to look in the working folder for a bare name):
rem   call .\proxy-reader.cmd                  install-windows.cmd: sets the two in the caller
rem   cmd /d /c ".\proxy-reader.cmd /print"   install-windows.ps1, through cmd: prints "<kind> <address>", the address checked
call :proxy_reader
if "%~1"=="/print" echo %PROXY_KIND% %PROXY_ADDRESS%
exit /b 0

rem ---- The proxy reader (#377): the getter's, byte for byte ----
:proxy_reader
set "PROXY_KIND=none"
set "PROXY_ADDRESS="
for %%v in (ENABLE SERVER SCRIPT PER_USER TARGET) do set "PROXY_READ_%%v="
if defined MORDECAI_PROXY_SETTINGS goto proxy_reader_file
for /f "tokens=1,2,*" %%a in ('%SystemRoot%\System32\reg.exe query "HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings" 2^>nul ^& %SystemRoot%\System32\reg.exe query "HKLM\SOFTWARE\Policies\Microsoft\Windows\CurrentVersion\Internet Settings" /v ProxySettingsPerUser 2^>nul') do (
  if /i "%%a"=="ProxyEnable" if not defined PROXY_READ_ENABLE set "PROXY_READ_ENABLE=%%c"
  if /i "%%a"=="ProxyServer" if not defined PROXY_READ_SERVER set "PROXY_READ_SERVER=%%c"
  if /i "%%a"=="AutoConfigURL" if not defined PROXY_READ_SCRIPT set "PROXY_READ_SCRIPT=%%c"
  if /i "%%a"=="ProxySettingsPerUser" if not defined PROXY_READ_PER_USER set "PROXY_READ_PER_USER=%%c"
)
goto proxy_reader_values
:proxy_reader_file
for /f "usebackq tokens=1,2,*" %%a in ("%MORDECAI_PROXY_SETTINGS%") do (
  if /i "%%a"=="ProxyEnable" if not defined PROXY_READ_ENABLE set "PROXY_READ_ENABLE=%%c"
  if /i "%%a"=="ProxyServer" if not defined PROXY_READ_SERVER set "PROXY_READ_SERVER=%%c"
  if /i "%%a"=="AutoConfigURL" if not defined PROXY_READ_SCRIPT set "PROXY_READ_SCRIPT=%%c"
  if /i "%%a"=="ProxySettingsPerUser" if not defined PROXY_READ_PER_USER set "PROXY_READ_PER_USER=%%c"
)
:proxy_reader_values
set PROXY_READ_PER_USER 2>nul| findstr /r /x /c:"PROXY_READ_PER_USER=0x00*" >nul && goto proxy_reader_done
set PROXY_READ_ENABLE 2>nul| findstr /r /x /c:"PROXY_READ_ENABLE=0x0*1" >nul || goto proxy_reader_script
if not defined PROXY_READ_SERVER goto proxy_reader_script
set PROXY_READ_SERVER 2>nul| findstr /r /x /c:"PROXY_READ_SERVER=[-abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.:;=/ ]*" >nul || goto proxy_reader_done
set "PROXY_READ_TARGET=%PROXY_READ_SERVER%"
set PROXY_READ_SERVER 2>nul| findstr /r /x /c:"PROXY_READ_SERVER=.*=.*" >nul || goto proxy_reader_target
set "PROXY_READ_TARGET="
for %%p in ("%PROXY_READ_SERVER:;=" "%") do for /f "tokens=1* delims== " %%s in ("%%~p") do if /i "%%s"=="https" if not defined PROXY_READ_TARGET set "PROXY_READ_TARGET=%%t"
if not defined PROXY_READ_TARGET goto proxy_reader_script
:proxy_reader_target
set PROXY_READ_TARGET 2>nul| findstr /r /x /i /c:"PROXY_READ_TARGET=[-abcdefghijklmnopqrstuvwxyz0123456789.][-abcdefghijklmnopqrstuvwxyz0123456789.]*:[0123456789][0123456789]*" /c:"PROXY_READ_TARGET=[-abcdefghijklmnopqrstuvwxyz0123456789.][-abcdefghijklmnopqrstuvwxyz0123456789.]*:[0123456789][0123456789]*/" /c:"PROXY_READ_TARGET=http://[-abcdefghijklmnopqrstuvwxyz0123456789.][-abcdefghijklmnopqrstuvwxyz0123456789.]*:[0123456789][0123456789]*" /c:"PROXY_READ_TARGET=http://[-abcdefghijklmnopqrstuvwxyz0123456789.][-abcdefghijklmnopqrstuvwxyz0123456789.]*:[0123456789][0123456789]*/" >nul || goto proxy_reader_done
set PROXY_READ_TARGET 2>nul| findstr /r /c:":[0123456789][0123456789][0123456789][0123456789][0123456789][0123456789]" >nul && goto proxy_reader_done
set "PROXY_ADDRESS=%PROXY_READ_TARGET:http://=%"
if "%PROXY_ADDRESS:~-1%"=="/" set "PROXY_ADDRESS=%PROXY_ADDRESS:~0,-1%"
set "PROXY_KIND=proxy"
goto proxy_reader_done
:proxy_reader_script
if defined PROXY_READ_SCRIPT set "PROXY_KIND=script"
:proxy_reader_done
for %%v in (ENABLE SERVER SCRIPT PER_USER TARGET) do set "PROXY_READ_%%v="
exit /b
rem ---- The proxy reader ends ----
