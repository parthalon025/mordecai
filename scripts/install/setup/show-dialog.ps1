# The winforms dialogs Adapter's helper (ADR 0016): it shows one dialog in a small window and writes what the Manager did.
# scripts/install/setup/dialogs.mjs starts it for each dialog (one PowerShell start each), with two files:
#   the dialog file (UTF-8 JSON) it reads: title, text, buttons (one or two labels, the main one first), caution (true or
#     false), field (null, or { default }) and options (null, or labels);
#   the answer file (UTF-8 JSON, no byte-order mark) it writes: { button, text, option }. button is the label of the button
#     pressed, or null when the window was closed with none (its close box). text is the field's text as it stands: it starts
#     out holding the default. option is the option chosen: the first is chosen at the start. { noWindow: true } when no
#     window can be shown here.
# It holds no flow: it shows the dialog it is given and nothing else, and the Adapter makes the answer from what it writes.
# When it can't run (an execution policy refuses it, or PowerShell won't run it in full language mode), it writes no answer
# file, and the Adapter asks that dialog and every later one in the black window instead. tests/lint/installer.mjs holds it
# to this: it starts no program, reaches no network, and writes nothing but its answer file.
# Keep this file plain ASCII: Windows PowerShell 5.1 misreads other characters in a file without a BOM.
param([string]$In, [string]$Out)
$ErrorActionPreference = 'Stop'

$utf8 = New-Object Text.UTF8Encoding $false
$d = [IO.File]::ReadAllText($In, $utf8) | ConvertFrom-Json
$labels = @($d.buttons)

function Write-Answer($answer) { [IO.File]::WriteAllText($Out, ($answer | ConvertTo-Json -Compress), $utf8) }

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

# The window, as the PowerShell-route installer has always shown its questions: its title, on top, in the middle of the screen.
$form = New-Object System.Windows.Forms.Form
$form.Text = [string]$d.title
$form.TopMost = $true
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$form.MinimizeBox = $false
$form.AutoSize = $true
$form.AutoSizeMode = 'GrowAndShrink'
$form.Padding = New-Object System.Windows.Forms.Padding(12)
$form.Font = New-Object System.Drawing.Font('Segoe UI', 10)

# The caution tone: the warning sign beside the words.
$row = New-Object System.Windows.Forms.FlowLayoutPanel
$row.AutoSize = $true
$row.WrapContents = $false
$form.Controls.Add($row)
if ($d.caution) {
  $sign = New-Object System.Windows.Forms.PictureBox
  $sign.Image = [System.Drawing.SystemIcons]::Warning.ToBitmap()
  $sign.SizeMode = 'AutoSize'
  $sign.Margin = New-Object System.Windows.Forms.Padding(0, 0, 12, 0)
  $row.Controls.Add($sign)
}

$panel = New-Object System.Windows.Forms.FlowLayoutPanel
$panel.FlowDirection = 'TopDown'
$panel.AutoSize = $true
$panel.WrapContents = $false
$row.Controls.Add($panel)

$label = New-Object System.Windows.Forms.Label
$label.Text = ([string]$d.text) -replace "`r?`n", "`r`n"
$label.AutoSize = $true
$label.MaximumSize = New-Object System.Drawing.Size(520, 0)
$label.Margin = New-Object System.Windows.Forms.Padding(0, 0, 0, 10)
$panel.Controls.Add($label)

# A text field holding its default, or options with the first chosen.
$box = $null
if ($d.field) {
  $box = New-Object System.Windows.Forms.TextBox
  $box.Text = [string]$d.field.default
  $box.Width = 420
  $panel.Controls.Add($box)
}
$choices = @()
if ($d.options) {
  foreach ($o in @($d.options)) {
    $r = New-Object System.Windows.Forms.RadioButton
    $r.Text = [string]$o
    $r.AutoSize = $true
    $panel.Controls.Add($r)
    $choices += $r
  }
  $choices[0].Checked = $true
}

# The buttons: the main one first, which Enter presses, then the second, which Esc presses.
$row2 = New-Object System.Windows.Forms.FlowLayoutPanel
$row2.AutoSize = $true
$row2.Margin = New-Object System.Windows.Forms.Padding(0, 10, 0, 0)
$panel.Controls.Add($row2)
$results = @('OK', 'No')
for ($i = 0; $i -lt $labels.Count; $i++) {
  $b = New-Object System.Windows.Forms.Button
  $b.Text = [string]$labels[$i]
  $b.AutoSize = $true
  $b.DialogResult = $results[$i]
  $row2.Controls.Add($b)
  if ($i -eq 0) { $form.AcceptButton = $b } else { $form.CancelButton = $b }
}
$form.Add_Shown({ $form.Activate() })

# No window can be shown (no desktop to show it on): say so, which is never Cancel.
try { $result = $form.ShowDialog() } catch { Write-Answer @{ noWindow = $true }; exit 0 }

$pressed = $null
if ($result -eq 'OK') { $pressed = [string]$labels[0] } elseif ($result -eq 'No') { $pressed = [string]$labels[1] }
$answer = @{ button = $pressed }
if ($box) { $answer.text = $box.Text }
if ($choices.Count) { $answer.option = ($choices | Where-Object { $_.Checked } | Select-Object -First 1).Text }
Write-Answer $answer
$form.Dispose()
exit 0
