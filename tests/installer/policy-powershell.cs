// powershell.exe for the installer harness's execution-policy scenarios (tests/installer, PowerShell = 'policy-*').
// The harness compiles it into the sandbox and puts it first on the installer's PATH. It runs the real Windows
// PowerShell with the same command line, except that a script run with -File gets the execution policy in
// HARNESS_PS_POLICY (AllSigned or RemoteSigned) instead of the -ExecutionPolicy Bypass it asked for: what a Group
// Policy execution policy does, since it outranks -ExecutionPolicy. So the setup scripts and the shells' probe beside them
// (scripts/install/probe-windows.ps1, their second route question) meet the policy alike. -Command lines (the shells' first
// "is PowerShell usable" question, the uninstaller's pop-ups) run unchanged, as they do under that policy. No policy is changed.
using System;
using System.Diagnostics;
using System.IO;
using System.Text.RegularExpressions;

static class PolicyPowerShell
{
    static int Main()
    {
        string policy = Environment.GetEnvironmentVariable("HARNESS_PS_POLICY") ?? "AllSigned";
        string real = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), @"WindowsPowerShell\v1.0\powershell.exe");
        string line = Environment.CommandLine;
        // The arguments exactly as given: everything after this program's own name.
        string rest = line.StartsWith("\"") ? line.Substring(line.IndexOf('"', 1) + 1) : (line.IndexOf(' ') < 0 ? "" : line.Substring(line.IndexOf(' ')));
        if (Regex.IsMatch(rest, @"(^|\s)-File\s", RegexOptions.IgnoreCase))
        {
            if (Regex.IsMatch(rest, @"-ExecutionPolicy\s+\S+", RegexOptions.IgnoreCase))
                rest = Regex.Replace(rest, @"-ExecutionPolicy\s+\S+", "-ExecutionPolicy " + policy, RegexOptions.IgnoreCase);
            else
                rest = " -ExecutionPolicy " + policy + rest;
        }
        var start = new ProcessStartInfo(real, rest.Trim()) { UseShellExecute = false };
        using (var p = Process.Start(start))
        {
            p.WaitForExit();
            return p.ExitCode;
        }
    }
}
