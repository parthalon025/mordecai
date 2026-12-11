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
rem Settings are UTF-8: a folder name with accents comes through.
chcp 65001 >nul
rem The installer's settings, so every way of updating finds the same copy.
if defined MORDECAI_SETUP_DIR (set "TOOLS=%MORDECAI_SETUP_DIR%") else (set "TOOLS=%LOCALAPPDATA%\MordecaiSetup")
set "REPO=%MORDECAI_REPO%"
if not defined REPO if exist "%TOOLS%\repo" set /p REPO=<"%TOOLS%\repo"
if not defined REPO set "REPO=parthalon025/mordecai"
set "BRANCH=%MORDECAI_BRANCH%"
if not defined BRANCH if exist "%TOOLS%\branch" set /p BRANCH=<"%TOOLS%\branch"
if not defined BRANCH set "BRANCH=main"
set "DEST=%MORDECAI_DIR%"
if not defined DEST if exist "%TOOLS%\app-dir" set /p DEST=<"%TOOLS%\app-dir"
if defined DEST if not exist "%DEST%\" if exist "%TOOLS%\app-dir" if not exist "%USERPROFILE%\Mordecai\" goto folder_gone
if defined DEST if not exist "%DEST%\" set "DEST="
rem Not Documents: often kept in OneDrive, which would sync thousands of build files.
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

set "GET_FIRST_INSTALL="
if exist "%DEST%\" goto update_copy
echo Putting Mordecai in "%DEST%"
set "GET_FIRST_INSTALL=1"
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

rem How this run started, for the stops that tell the Manager to run setup again (MORDECAI_ENTRY; the setup Module's table names the words). Kept when set already.
rem A first install until a finished one wrote installed-version in the setup folder (the test the installers use for an update), so a first install that
rem stopped and is run again still names no Update Mordecai icon: it isn't made until an install finishes.
if not exist "%TOOLS%\installed-version" set "GET_FIRST_INSTALL=1"
set "MORDECAI_REPO=%REPO%"
set "MORDECAI_BRANCH=%BRANCH%"
if not defined MORDECAI_ENTRY if defined GET_FIRST_INSTALL (set "MORDECAI_ENTRY=get-mordecai") else (set "MORDECAI_ENTRY=get-mordecai-update")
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
set "PROXY_KIND=none"
set "PROXY_DIFFERS="
rem One more try, once a run, only for a download (no MORDECAI_ARCHIVE): one that ended with curl's certificate exit codes, 35 or 60,
rem or one that couldn't connect (curl's connection codes, 5 6 7 28 56: CURL_NETWORK_CODES in scripts/install/setup-check.mjs) on
rem a computer set to use a proxy the failed try didn't use. Either reads that proxy first (:proxy_reader), so the one retry turns on
rem all it can. The two lines that go to the retry are the one rule that sends the getter there (tests/lint/installer-network.mjs
rem holds it). Every other way in (a missing zip, tar failing, no source folder) keeps today's stop.
if defined MORDECAI_ARCHIVE goto download_stop
if defined GETTER_RETRY goto download_stop
for %%c in (35 60) do if "%DOWNLOAD_CODE%"=="%%c" call :proxy_reader
for %%c in (5 6 7 28 56) do if "%DOWNLOAD_CODE%"=="%%c" call :proxy_reader
if "%PROXY_KIND%"=="proxy" call :proxy_differs
for %%c in (35 60) do if "%DOWNLOAD_CODE%"=="%%c" goto download_retry
if defined PROXY_DIFFERS for %%c in (5 6 7 28 56) do if "%DOWNLOAD_CODE%"=="%%c" goto download_retry
:download_stop
set "STOP_CODE=%DOWNLOAD_CODE%"
:download_stop_code
rd /s /q "%WORK%" 2>nul
echo.
echo Setup stopped: couldn't download Mordecai.
rem The stops in the setup Module's order (stopChoice): a download that couldn't connect is the proxy stop when the run had a proxy
rem of its own and no retry went through the computer's, the script stop when the computer finds its proxy through a script, and the
rem connection stop otherwise. Every other code keeps today's two lines. The run's proxy is only asked about with "if defined".
set "STOP_NETWORK="
for %%c in (5 6 7 28 56) do if "%STOP_CODE%"=="%%c" set "STOP_NETWORK=1"
if not defined STOP_NETWORK goto today_stop
if not defined GETTER_RETRY if defined HTTPS_PROXY goto proxy_stop_code
if not defined GETTER_RETRY if defined ALL_PROXY goto proxy_stop_code
if "%PROXY_KIND%"=="script" goto script_stop
echo Check your internet connection and try again.
echo If websites open in your browser but this still stops, a company proxy or filter may be in the way. This is for your IT admin: tell them curl ended with code %STOP_CODE%.
goto done
:today_stop
echo Check your internet connection and try again.
goto done
:proxy_stop_code
echo This computer is set to use a proxy, and the connection through it failed. This is for your IT admin: the proxy may ask for a sign-in, which setup can't give, or it may block GitHub.
echo Tell them curl ended with code %STOP_CODE%.
goto done
:script_stop
echo This computer finds its proxy through a proxy script, which setup can't read. This is for your IT admin: ask them to put the proxy's address in the HTTPS_PROXY setting for your Windows account.
echo Tell them curl ended with code %STOP_CODE%.
goto done

rem The one more try. Windows' curl refuses a certificate whose list of withdrawn certificates it can't reach, as an inspecting
rem device's often is on a company network; and curl never reads the proxy in Windows' internet settings. The second try turns on
rem both: curl's best-effort revocation check, which accepts such a certificate, as the browser does, and still refuses a withdrawn
rem one (--ssl-revoke-best-effort, only here; never --ssl-no-revoke, -k or a proxy sign-in), and, when the computer is set to use a
rem proxy the first try didn't, that proxy (-x with the reader's address). The lookup is tried again too when it found no tag. Each
rem call waits RETRY_CONNECT_WAIT seconds at most to connect.
:download_retry
set "GETTER_RETRY=%DOWNLOAD_CODE%"
set "RETRY_CONNECT_WAIT=30"
set "RETRY_CERTIFICATE="
for %%c in (35 60) do if "%DOWNLOAD_CODE%"=="%%c" set "RETRY_CERTIFICATE=1"
if defined RETRY_CERTIFICATE echo Windows didn't accept the certificate for this download. Trying once more the way your browser does: a certificate whose list of withdrawn certificates can't be reached is accepted, and a withdrawn one is still refused.
if defined RETRY_CERTIFICATE if defined PROXY_DIFFERS echo It also goes through the proxy this computer is set to use, as your browser does.
if not defined RETRY_CERTIFICATE echo Windows couldn't connect to GitHub directly. This computer is set to use a proxy, as your browser does, so setup tries once more through it.
if defined TAG goto download_retry_download
if defined MORDECAI_BRANCH goto download_retry_download
set "LATEST="
if defined PROXY_DIFFERS goto download_retry_lookup_proxy
for /f "delims=" %%u in ('%SystemRoot%\System32\curl.exe -fsSLI --ssl-revoke-best-effort --connect-timeout %RETRY_CONNECT_WAIT% -m 30 -o nul -w "%%{url_effective}" "https://github.com/%REPO%/releases/latest" 2^>nul') do set "LATEST=%%u"
goto download_retry_tag
rem Through the computer's proxy the address curl lands on goes to a file, so its exit code can be read: curl older than 7.70 refuses
rem --ssl-revoke-best-effort (2) before it connects, and then the same lookup runs without it.
:download_retry_lookup_proxy
"%SystemRoot%\System32\curl.exe" -fsSLI -x "http://%PROXY_ADDRESS%" --ssl-revoke-best-effort --connect-timeout %RETRY_CONNECT_WAIT% -m 30 -o nul -w "%%{url_effective}" "https://github.com/%REPO%/releases/latest" >"%WORK%\latest.txt" 2>nul
if errorlevel 2 if not errorlevel 3 "%SystemRoot%\System32\curl.exe" -fsSLI -x "http://%PROXY_ADDRESS%" --connect-timeout %RETRY_CONNECT_WAIT% -m 30 -o nul -w "%%{url_effective}" "https://github.com/%REPO%/releases/latest" >"%WORK%\latest.txt" 2>nul
if exist "%WORK%\latest.txt" set /p LATEST=<"%WORK%\latest.txt"
:download_retry_tag
if defined LATEST set "TAG=%LATEST:*/releases/tag/=%"
if defined TAG echo("%TAG%"| findstr /r /x /c:"\"v[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*\"" >nul || set "TAG="
if defined TAG (set "URL=https://github.com/%REPO%/archive/refs/tags/%TAG%.zip") else (set "URL=https://github.com/%REPO%/archive/refs/heads/%BRANCH%.zip")
:download_retry_download
rem curl names its error (-S) into a file in the work folder, shown below.
if defined PROXY_DIFFERS goto download_retry_through_proxy
"%SystemRoot%\System32\curl.exe" -fsSL --ssl-revoke-best-effort --connect-timeout %RETRY_CONNECT_WAIT% -o "%WORK%\mordecai.zip" "%URL%" 2>"%WORK%\curl-error.txt"
set "RETRY_CODE=%errorlevel%"
goto download_retry_said
:download_retry_through_proxy
"%SystemRoot%\System32\curl.exe" -fsSL -x "http://%PROXY_ADDRESS%" --ssl-revoke-best-effort --connect-timeout %RETRY_CONNECT_WAIT% -o "%WORK%\mordecai.zip" "%URL%" 2>"%WORK%\curl-error.txt"
set "RETRY_CODE=%errorlevel%"
rem curl older than 7.70 refuses --ssl-revoke-best-effort (2) before it connects: through the proxy, the same call runs without it.
if not "%RETRY_CODE%"=="2" goto download_retry_said
"%SystemRoot%\System32\curl.exe" -fsSL -x "http://%PROXY_ADDRESS%" --connect-timeout %RETRY_CONNECT_WAIT% -o "%WORK%\mordecai.zip" "%URL%" 2>"%WORK%\curl-error.txt"
set "RETRY_CODE=%errorlevel%"
:download_retry_said
if exist "%WORK%\curl-error.txt" type "%WORK%\curl-error.txt"
if "%RETRY_CODE%"=="0" if defined PROXY_DIFFERS goto proxy_hand_on
if "%RETRY_CODE%"=="0" goto downloaded
rem The certificate stop: the retry ended with 60; or with 35 and curl's line names a certificate; or curl is older than 7.70
rem and refused the option (2) after a first try that ended with 60. Then the proxy stop, when the retry went through the computer's
rem proxy and still couldn't get through: the proxy refused or asked for a sign-in (curl 8 with --fail ends that with 22, "The
rem requested URL returned error: 403" or 407; older curl with 56), or couldn't be reached. Anything else (a 35 that names no
rem certificate: a firewall or proxy that resets the handshake) is a stop below, chosen by the retry's code.
rem The installer lint holds these codes and names to CERTIFICATE_STOP_CODES and CERTIFICATE_STOP_NAMES
rem (tests/lint/installer-network.mjs), the same in every shell, and the proxy stop's codes to CURL_PROXY_STOP_CODES (setup-check.mjs).
set "CERTIFICATE_STOP="
if "%RETRY_CODE%"=="60" set "CERTIFICATE_STOP=1"
if "%RETRY_CODE%"=="2" if "%GETTER_RETRY%"=="60" set "CERTIFICATE_STOP=1"
if "%RETRY_CODE%"=="35" findstr /i /c:"CRYPT_E_" /c:"SEC_E_UNTRUSTED_ROOT" /c:"SEC_E_CERT" /c:"CERT_E_" /c:"certificate" "%WORK%\curl-error.txt" >nul 2>&1 && set "CERTIFICATE_STOP=1"
if defined CERTIFICATE_STOP goto certificate_stop
set "STOP_CODE=%RETRY_CODE%"
if not defined PROXY_DIFFERS goto download_stop_code
for %%c in (5 6 7 22 28 35 52 56) do if "%RETRY_CODE%"=="%%c" goto proxy_stop_retried
goto download_stop_code
:proxy_stop_retried
rd /s /q "%WORK%" 2>nul
echo.
echo Setup stopped: couldn't download Mordecai.
echo This computer is set to use a proxy, and the connection through it failed. This is for your IT admin: the proxy may ask for a sign-in, which setup can't give, or it may block GitHub.
echo Show them the curl line above.
goto done
:certificate_stop
rd /s /q "%WORK%" 2>nul
echo.
echo Setup stopped: couldn't download Mordecai.
echo Windows didn't accept the certificate this network showed for the download. On a company network, this is for your IT admin: show them the curl line above. On any other network, don't download Mordecai over it.
echo Until then, you can download https://github.com/%REPO%/releases/latest/download/Mordecai.zip in your browser and do what INSTALL.md says for this message (under If something goes wrong). If your browser warns that the connection isn't private, stop there and don't go past the warning.
goto done

:folder_gone
rem The folder setup recorded is gone (moved, renamed or deleted) and there is none in the default place: stop before downloading
rem anything, instead of making a second app (#345). The three lines are the Update icon's too (tests/lint/installer.mjs holds them).
echo.
echo Setup stopped: Mordecai isn't in "%DEST%" any more.
echo If you moved that folder, double-click Install-Mordecai in the folder you moved it to: it updates the app you already published and remembers the new place, so Update Mordecai works again.
echo If you deleted it, double-click Uninstall Mordecai, then install Mordecai the way you did the first time. If setup then lists an app you published before, choose it to keep its link; otherwise it makes a new app, with a new link.
goto done
rem The hand-on: the retry through the computer's proxy worked, so the installer this getter starts (and npm, Microsoft's setup tool
rem and Git under it) uses that proxy from its first try: HTTPS_PROXY and HTTP_PROXY, NO_PROXY (the run's own value, read through
rem for /f and never expanded, with loopback added; loopback alone when the run has none) and NODE_USE_ENV_PROXY. Only this window
rem has them (setlocal above), and only after a retry through the proxy worked; nothing is saved. The trust option is never handed on.
:proxy_hand_on
set "HTTPS_PROXY=http://%PROXY_ADDRESS%"
set "HTTP_PROXY=http://%PROXY_ADDRESS%"
set "HAND_ON_KEPT="
for /f "tokens=1* delims==" %%a in ('set NO_PROXY 2^>nul') do if /i "%%a"=="NO_PROXY" (set "NO_PROXY=%%b,localhost,127.0.0.1,::1" & set "HAND_ON_KEPT=1")
if not defined HAND_ON_KEPT set "NO_PROXY=localhost,127.0.0.1,::1"
set "NODE_USE_ENV_PROXY=1"
goto downloaded

rem Whether the computer's proxy (PROXY_ADDRESS) differs from the one the failed try used: curl uses HTTPS_PROXY, or else ALL_PROXY.
rem The run's value is compared without being read or expanded (set <name>, then findstr against the checked address); one with a
rem user name never matches, so the retry goes through the computer's proxy with no password. No space before the pipe: cmd would
rem keep it, and "set <name> " lists nothing.
:proxy_differs
set "PROXY_DIFFERS=1"
if not defined HTTPS_PROXY goto proxy_differs_all
set HTTPS_PROXY 2>nul| findstr /i /x /c:"HTTPS_PROXY=%PROXY_ADDRESS%" /c:"HTTPS_PROXY=http://%PROXY_ADDRESS%" /c:"HTTPS_PROXY=http://%PROXY_ADDRESS%/" >nul && set "PROXY_DIFFERS="
exit /b
:proxy_differs_all
if not defined ALL_PROXY exit /b
set ALL_PROXY 2>nul| findstr /i /x /c:"ALL_PROXY=%PROXY_ADDRESS%" /c:"ALL_PROXY=http://%PROXY_ADDRESS%" /c:"ALL_PROXY=http://%PROXY_ADDRESS%/" >nul && set "PROXY_DIFFERS="
exit /b

rem ---- The proxy reader (#377): the proxy this computer is set to use, read only after a failed download ----
rem It sets PROXY_KIND (proxy, script or none) and PROXY_ADDRESS (<host>:<port>, with proxy only), and leaves nothing else, by the
rem setup Module's rules (parseWindowsProxy in scripts/install/setup-check.mjs; the harness's self-test holds it to them on the same
rem fixtures). It asks reg.exe, by its full path, for the current user's internet settings and the policy value ProxySettingsPerUser,
rem or reads the file MORDECAI_PROXY_SETTINGS names instead (the installer harness's, never a Manager's). ProxySettingsPerUser 0 is
rem none (policy sets one proxy for the whole computer, which this reader doesn't read). ProxyEnable 1 with a ProxyServer is proxy:
rem a plain address for every scheme, or a per-scheme list's https= entry (a list without one reads on). An AutoConfigURL is script.
rem A raw value lives only in a for /f variable and is copied with set "...=%%c"; it is expanded only after findstr has checked it
rem (letters, digits, dots, hyphens, colons, semicolons, equals signs, slashes and spaces), and an address is used only as
rem <host>:<port> (letters, digits, dots and hyphens; then digits). Anything else is none.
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
