# The second question of the Windows route check: will PowerShell run Mordecai's setup script on this computer?
# Install-Mordecai.cmd and Get-Mordecai.cmd run this file the way they run install-windows.ps1 (plus -NonInteractive), and
# only when PowerShell has already said it runs commands in full language mode. It sits beside install-windows.ps1, so it
# carries the same downloaded mark, the same lack of a signature and the same location, and PowerShell treats the two alike:
# where an execution policy that Group Policy sets refuses this file (AllSigned, or RemoteSigned on a release unzipped with
# Explorer), it refuses install-windows.ps1 too, and the shells set Mordecai up on the Node.js route instead.
# It prints ok only when it runs in full language mode; no answer means the Node.js route. See INSTALL.md.
# Keep this file plain ASCII, like every installer script.
if ($ExecutionContext.SessionState.LanguageMode -eq 'FullLanguage') { 'ok' }
