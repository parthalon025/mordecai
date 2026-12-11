// node.exe for the installer harness (tests/installer, harness.psm1 New-OldNodeStandIn): a Node.js too old for Mordecai. It answers
// --version as Node.js 22 does and runs nothing else, so a run that reaches it for anything but its version stops there. Built the
// way the stand-in winget is. It is put first on PATH for an older-Node.js phase, or in the setup folder's node folder as a stale
// copy of setup's own Node.js.
using System;

static class OldNodeStandIn
{
    static int Main(string[] args)
    {
        if (args.Length == 1 && (args[0] == "--version" || args[0] == "-v"))
        {
            Console.WriteLine("v22.21.1");
            return 0;
        }
        Console.Error.WriteLine("The stand-in Node.js 22 (tests/installer) answers --version only.");
        return 9;
    }
}
