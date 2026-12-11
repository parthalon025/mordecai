@echo off
rem Windows: removes Mordecai from this computer. Double-click this file, or the Uninstall Mordecai icon
rem the installer puts on the desktop and in the Start menu. See INSTALL.md.
rem It asks once, then removes the weekly update check, the Update and Uninstall Mordecai icons, the app
rem folder and the setup folder. It never touches your data (the Team Strengths Tracker folder in your
rem OneDrive), and the app stays published in Microsoft 365. It asks in pop-up windows, or in this
rem window where PowerShell is blocked. It removes only folders it can tell are Mordecai's.
rem Keep this file plain ASCII.

rem Runs from a copy in the temporary folder, so removing the folder this file is in never cuts it off
rem mid-run. Starting the copy without "call" hands this window over to it for good.
if "%~1"=="/from-temp" goto start
set "MORDECAI_UNINSTALL_COPY=%TEMP%\mordecai-uninstall-%RANDOM%%RANDOM%.cmd"
copy /y "%~f0" "%MORDECAI_UNINSTALL_COPY%" >nul 2>&1 && "%MORDECAI_UNINSTALL_COPY%" /from-temp
rem The copy couldn't be made: carry on from here.

:start
setlocal
rem Out of every folder this may remove: Windows can't remove the folder a window is working in.
cd /d "%TEMP%"
rem Reads the settings as UTF-8, so folder names with accents come through.
chcp 65001 >nul
title Uninstall Mordecai

rem PowerShell must answer, as in Get-Mordecai.cmd: a blocked PowerShell may leave the error code unset.
set "PS_OK="
for /f %%r in ('powershell.exe -NoProfile -NonInteractive -Command "if ($ExecutionContext.SessionState.LanguageMode -eq 'FullLanguage') { 'ok' }" 2^>nul') do set "PS_OK=%%r"

rem ---- What is on this computer: the same places the installers use ----

set "TASK=Mordecai update check"
rem MORDECAI_TASK_NAME stands in for the task's name (the installer harness, tests/installer, so a test never asks about the real one).
if defined MORDECAI_TASK_NAME set "TASK=%MORDECAI_TASK_NAME%"
if defined MORDECAI_SETUP_DIR (set "TOOLS=%MORDECAI_SETUP_DIR%") else (set "TOOLS=%LOCALAPPDATA%\MordecaiSetup")
set "APPDIR=%MORDECAI_DIR%"
if not defined APPDIR if exist "%TOOLS%\app-dir" set /p APPDIR=<"%TOOLS%\app-dir"
if defined APPDIR if not exist "%APPDIR%\" set "APPDIR="
if not defined APPDIR set "APPDIR=%USERPROFILE%\Mordecai"
for %%i in ("%APPDIR%\.") do set "APPDIR=%%~fi"
for %%i in ("%TOOLS%\.") do set "TOOLS=%%~fi"

rem The desktop, wherever Windows keeps it (often inside OneDrive), and the Start menu. reg.exe by its full path: a bare name would
rem find a reg.exe in the current folder or earlier on PATH first.
set "DESKTOP2="
for /f "tokens=2,*" %%a in ('%SystemRoot%\System32\reg.exe query "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders" /v Desktop 2^>nul ^| find "REG_"') do set "DESKTOP2=%%b"
if defined DESKTOP2 call set "DESKTOP2=%DESKTOP2%"
set "DESKTOP3="
if defined OneDrive set "DESKTOP3=%OneDrive%\Desktop"
set "PROGRAMS=%APPDATA%\Microsoft\Windows\Start Menu\Programs"
rem MORDECAI_SHORTCUT_DIR stands in for the desktop and the Start menu (the installer harness, tests/installer).
if defined MORDECAI_SHORTCUT_DIR set "DESKTOP2=%MORDECAI_SHORTCUT_DIR%\Desktop"
if defined MORDECAI_SHORTCUT_DIR set "DESKTOP3="
if defined MORDECAI_SHORTCUT_DIR set "PROGRAMS=%MORDECAI_SHORTCUT_DIR%\Programs"
set ICON_NAMES="Update Mordecai.lnk" "Update Mordecai.cmd" "Uninstall Mordecai.lnk" "Uninstall Mordecai.cmd"

rem What the installers put in the setup folder. Only these are removed from it.
set SETUP_FILES="app-dir" "installed-version" "repo" "branch" "gestalt" "check-updates" "share-later" "Update Mordecai.cmd" "Uninstall Mordecai.cmd" "check-update.ps1" "package.json" "package-lock.json" "ms-error.txt" "npm-error.txt" "git-error.txt" "node-version" "node-download.zip"
set SETUP_FOLDERS="node_modules" "node" "node-unpack"
set SETUP_MARKS="app-dir" "installed-version" "Update Mordecai.cmd" "Uninstall Mordecai.cmd" "check-update.ps1" "node_modules\@microsoft\cmr-cli" "node_modules\@microsoft\managed-apps-cli" "node-version" "node\node.exe"

set "HAS_TASK="
schtasks /Query /TN "%TASK%" >nul 2>&1 && set "HAS_TASK=1"

set "HAS_ICONS="
for %%d in ("%USERPROFILE%\Desktop" "%DESKTOP2%" "%DESKTOP3%" "%PROGRAMS%") do if not "%%~d"=="" for %%n in (%ICON_NAMES%) do if exist "%%~d\%%~n" set "HAS_ICONS=1"

rem The app folder counts as Mordecai's only when it holds Mordecai's own installer files.
set "APP_OK="
set "NOT_APP="
set "P=%APPDIR%"
call :safe_to_remove
if defined SAFE if exist "%APPDIR%\Install-Mordecai.cmd" if exist "%APPDIR%\scripts\install\install-windows.ps1" if exist "%APPDIR%\package.json" set "APP_OK=1"
if not defined APP_OK if exist "%APPDIR%\" set "NOT_APP=%APPDIR%"

set "SETUP_OK="
set "P=%TOOLS%"
call :safe_to_remove
if defined SAFE for %%n in (%SETUP_MARKS%) do if exist "%TOOLS%\%%~n" set "SETUP_OK=1"

if not defined HAS_TASK if not defined HAS_ICONS if not defined APP_OK if not defined SETUP_OK goto nothing

rem ---- Ask once ----

set "MSG="
set "L=Uninstall Mordecai from this computer?" & call :say
set "L=" & call :say
set "L=This removes:" & call :say
if defined HAS_TASK (set "L=  - the weekly check for new versions (Mordecai update check, in Task Scheduler)" & call :say)
if defined HAS_ICONS (set "L=  - the Mordecai icons on your desktop and in the Start menu (Update Mordecai, Uninstall Mordecai)" & call :say)
if defined APP_OK (set "L=  - the app folder: %APPDIR%" & call :say)
if defined SETUP_OK (set "L=  - the setup folder: %TOOLS%" & call :say)
set "L=" & call :say
set "L=It never touches your data: the Team Strengths Tracker folder in your OneDrive stays." & call :say
set "L=Mordecai also stays published in Microsoft 365, so the people you shared it with can still open it. But this computer can't update it any more: installing Mordecai again later publishes a new copy instead." & call :say

set "ANSWER="
if "%PS_OK%"=="ok" call :popup YesNo Warning Button2
if /i "%ANSWER%"=="Yes" goto remove
if /i "%ANSWER%"=="No" goto cancelled
echo.
choice /c YN /n /m "Press Y to uninstall or N to cancel: "
if errorlevel 2 goto cancelled

rem ---- Remove ----

:remove
echo.
echo Removing Mordecai...
set "LEFT="

if defined HAS_TASK schtasks /Delete /TN "%TASK%" /F >nul 2>&1
if defined HAS_TASK schtasks /Query /TN "%TASK%" >nul 2>&1 && set "LEFT=  - the weekly check (Mordecai update check, in Task Scheduler)"

for %%d in ("%USERPROFILE%\Desktop" "%DESKTOP2%" "%DESKTOP3%" "%PROGRAMS%") do if not "%%~d"=="" for %%n in (%ICON_NAMES%) do if exist "%%~d\%%~n" (set "F=%%~d\%%~n" & call :remove_file)

if defined APP_OK rd /s /q "%APPDIR%" >nul 2>&1
if defined APP_OK if exist "%APPDIR%\" (set "F=%APPDIR%" & call :left)

rem The setup folder goes only once it's empty: anything else in it stays.
set "KEPT="
if not defined SETUP_OK goto setup_done
for %%n in (%SETUP_FILES%) do if exist "%TOOLS%\%%~n" del /f /q "%TOOLS%\%%~n" >nul 2>&1
rem The folders setup fills: its packages, and the Node.js it downloaded when Windows couldn't install one (#326).
for %%n in (%SETUP_FOLDERS%) do if exist "%TOOLS%\%%~n\" rd /s /q "%TOOLS%\%%~n" >nul 2>&1
rd "%TOOLS%" >nul 2>&1
if not exist "%TOOLS%\" goto setup_done
set "BUSY="
for %%n in (%SETUP_FILES% %SETUP_FOLDERS%) do if exist "%TOOLS%\%%~n" set "BUSY=1"
if defined BUSY (set "F=%TOOLS%" & call :left) else (set "KEPT=%TOOLS%")
:setup_done

rem ---- Say how it went ----

set "MSG="
if defined LEFT goto done_partly
set "L=Mordecai is uninstalled from this computer." & call :say
goto done_note
:done_partly
set "L=Mordecai is uninstalled from this computer, except for these, which couldn't be removed:" & call :say
call :say_left
set "L=A program may still be using them. Close it, then delete them yourself." & call :say
:done_note
call :say_left_alone
set "L=" & call :say
set "L=Your data stays in the Team Strengths Tracker folder in your OneDrive, and Mordecai stays published in Microsoft 365: the people you shared it with can still open it." & call :say
goto finish

:nothing
set "MSG="
set "L=Mordecai isn't installed on this computer, so there's nothing to remove." & call :say
call :say_left_alone
goto finish

rem ANSWER says whether the last question was a pop-up: if not, this window waits to be read.
:cancelled
echo.
echo Uninstall cancelled. Nothing was removed.
goto end

:finish
set "ANSWER="
if "%PS_OK%"=="ok" call :popup OK Information Button1

:end
echo.
if not defined ANSWER pause
endlocal
rem The temporary copy removes itself last.
if "%~1"=="/from-temp" (goto) 2>nul & del "%~f0"
exit /b

rem ---- Helpers ----

rem Adds the line in L to the message and shows it in this window.
:say
set "MSG=%MSG%|%L%"
if not defined L (echo.) else for /f "delims=" %%l in ("%L%") do echo(%%l
exit /b

rem Removes the file named in F, or notes that it couldn't.
:remove_file
del /f /q "%F%" >nul 2>&1
if exist "%F%" call :left
exit /b

rem Notes that F couldn't be removed.
:left
set "LEFT=%LEFT%|  - %F%"
exit /b

rem Adds the lines in LEFT to the message, one each.
:say_left
set "REST=%LEFT%"
:say_left_next
if not defined REST exit /b
for /f "tokens=1,* delims=|" %%a in ("%REST%") do (set "L=%%a" & set "REST=%%b")
call :say
goto say_left_next

:say_left_alone
if defined NOT_APP (set "L=" & call :say)
if defined NOT_APP (set "L=Left alone: %NOT_APP%. It doesn't look like a Mordecai app folder, so nothing in it was removed." & call :say)
if defined KEPT (set "L=" & call :say)
if defined KEPT (set "L=Left alone: %KEPT%. It also holds files Mordecai didn't put there; everything Mordecai put there is removed." & call :say)
exit /b

rem Sets SAFE when the folder in P may be removed: not empty, not a drive root or network share, not
rem your user folder, and not one of the folders Windows keeps your files in.
:safe_to_remove
set "SAFE="
if not defined P exit /b
for %%i in ("%P%\.") do set "P=%%~fi"
if "%P:~3%"=="" exit /b
for %%i in ("%P%") do if "%%~pnxi"=="\" exit /b
rem A network path (\\server\share\...) needs a folder below the share.
set "DEEP=1"
for %%i in ("%P%") do if "%%~di"=="\\" (set "DEEP=" & for /f "tokens=3 delims=\" %%t in ("%%~pnxi") do set "DEEP=1")
if not defined DEEP exit /b
for %%h in ("%USERPROFILE%" "%USERPROFILE%\Desktop" "%USERPROFILE%\Documents" "%USERPROFILE%\Downloads" "%DESKTOP2%" "%OneDrive%" "%OneDriveConsumer%" "%OneDriveCommercial%" "%LOCALAPPDATA%" "%APPDATA%" "%TEMP%") do if not "%%~h"=="" for %%k in ("%%~h\.") do if /i "%%~fk"=="%P%" exit /b
set "SAFE=1"
exit /b

rem Shows the message in a pop-up and sets ANSWER to the button clicked (Yes, No or OK), or leaves it
rem empty when the pop-up couldn't be shown. %1 buttons, %2 icon, %3 the button picked to start with.
:popup
set "ANSWER="
for /f %%r in ('powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Add-Type -AssemblyName System.Windows.Forms; $o = New-Object System.Windows.Forms.Form; $o.TopMost = $true; $r = [System.Windows.Forms.MessageBox]::Show($o, ($env:MSG.TrimStart('|') -replace '\|', [Environment]::NewLine), 'Uninstall Mordecai', '%~1', '%~2', '%~3'); $o.Dispose(); [string]$r" 2^>nul') do set "ANSWER=%%r"
exit /b
