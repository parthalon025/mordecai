// git-credential-manager.exe for the installer harness (tests/installer, harness.psm1 Set-GcmPhase): the stand-in Git Credential
// Manager's launcher, named as the real program and built the way the stand-in winget is. It answers --version in the real program's
// form (three numbers, "+", a build id) and hands get, store and erase to the stand-in helper (fake-git.mjs credential <action>), with
// standard input, output and error passed through and its exit code returned. git-credential-manager.launcher.txt beside it names, one
// per line, the node program, fake-git.mjs and the version to answer. It never signs in anywhere.
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;

static class GcmStandIn
{
    static int Main(string[] args)
    {
        string dir = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);
        string[] lines = File.ReadAllLines(Path.Combine(dir, "git-credential-manager.launcher.txt"));
        if (args.Length == 1 && args[0] == "--version")
        {
            Console.WriteLine(lines[2]);
            return 0;
        }
        if (args.Length == 1 && (args[0] == "get" || args[0] == "store" || args[0] == "erase"))
        {
            var start = new ProcessStartInfo(lines[0], "\"" + lines[1] + "\" credential " + args[0]) { UseShellExecute = false };
            using (Process p = Process.Start(start))
            {
                p.WaitForExit();
                return p.ExitCode;
            }
        }
        Console.Error.WriteLine("The stand-in Git Credential Manager (tests/installer) answers --version, get, store and erase only.");
        return 2;
    }
}
