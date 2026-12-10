// winget.exe for the installer harness's bare-computer scenarios (tests/installer, Bare = @('<package id>', ...)).
// The harness compiles it into the sandbox and puts it first on the installer's PATH, so the real winget never starts.
// It records the arguments it was given, one JSON line per call, in the file HARNESS_WINGET_LOG names, and installs
// nothing: no file is written anywhere but that log. A real exe, not a .cmd file: a batch file that runs another batch
// file without "call" never gets control back, so only a program lets install-windows.cmd go on after "winget install".
using System;
using System.IO;
using System.Text;

static class WingetStandIn
{
    static string Quote(string s)
    {
        var b = new StringBuilder("\"");
        foreach (char c in s)
        {
            if (c == '"') b.Append("\\\"");
            else if (c == '\\') b.Append("\\\\");
            else if (c < ' ') b.AppendFormat("\\u{0:x4}", (int)c);
            else b.Append(c);
        }
        return b.Append('"').ToString();
    }

    static int Main(string[] args)
    {
        string log = Environment.GetEnvironmentVariable("HARNESS_WINGET_LOG");
        if (string.IsNullOrEmpty(log))
        {
            Console.Error.WriteLine("The stand-in winget (tests/installer) needs HARNESS_WINGET_LOG: it refuses to run without a log.");
            return 2;
        }
        var quoted = new string[args.Length];
        for (int i = 0; i < args.Length; i++) quoted[i] = Quote(args[i]);
        File.AppendAllText(log, "{\"argv\":[" + string.Join(",", quoted) + "]}\r\n", new UTF8Encoding(false));
        Console.WriteLine("The stand-in winget (tests/installer) recorded this request and installed nothing.");
        return 0;
    }
}
