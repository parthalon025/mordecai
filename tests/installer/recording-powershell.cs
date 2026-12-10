// powershell.exe for the installer harness's blocked-PowerShell scenarios (tests/installer, PowerShell = 'blocked').
// The harness compiles it into the sandbox and puts it first on the installer's PATH. It runs nothing: it writes the
// full command line it was started with to a new file in the "starts" folder beside it, prints nothing and exits 1,
// as a PowerShell that policy blocks answers a route check with no "ok". The harness then reads the folder and fails
// the run for any start but the route check (harness.psm1: Test-PowerShellStarts).
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Text;

static class RecordingPowerShell
{
    static int Main()
    {
        string here = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);
        string folder = Path.Combine(here, "starts");
        Directory.CreateDirectory(folder);
        // One file per start, named by the time and the process: no two starts share a file, and the names sort in start order.
        string name = DateTime.UtcNow.Ticks.ToString("D19") + "-" + Process.GetCurrentProcess().Id + ".txt";
        File.WriteAllText(Path.Combine(folder, name), Environment.CommandLine, new UTF8Encoding(false));
        return 1;
    }
}
