// winget.exe for the installer harness's bare-computer scenarios (tests/installer, Bare = @('<package id>', ...)).
// The harness compiles it into the sandbox and puts it first on the installer's PATH, so the real winget never starts.
// It records the arguments it was given, one JSON line per call, in the file HARNESS_WINGET_LOG names, and installs
// nothing: no file is written anywhere but that log. A real exe, not a .cmd file: a batch file that runs another batch
// file without "call" never gets control back, so only a program lets install-windows.cmd go on after "winget install".
// Its answer per package id (scenarios.ps1, Winget): HARNESS_WINGET_ANSWERS names a file of lines "<id> 0x<8 hex digits> <line>",
// and a request for that id prints the line, as real winget prints its error, and exits with that code (winget's codes are
// negative 32-bit numbers). An id with no line, or no file, gets today's answer: exit 0, install nothing.
using System;
using System.Globalization;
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

    // The package id the request names (the word after --id), or "".
    static string RequestedId(string[] args)
    {
        for (int i = 0; i + 1 < args.Length; i++) if (args[i] == "--id") return args[i + 1];
        return "";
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
        string answers = Environment.GetEnvironmentVariable("HARNESS_WINGET_ANSWERS");
        string id = RequestedId(args);
        if (!string.IsNullOrEmpty(answers) && id != "")
        {
            foreach (string line in File.ReadAllLines(answers, new UTF8Encoding(false)))
            {
                string[] parts = line.Split(new[] { ' ' }, 3);
                if (parts.Length < 2 || parts[0] != id) continue;
                if (!parts[1].StartsWith("0x") || parts[1].Length != 10)
                {
                    Console.Error.WriteLine("The stand-in winget (tests/installer) can't read its answer for " + id + ": " + line);
                    return 2;
                }
                uint code = uint.Parse(parts[1].Substring(2), NumberStyles.HexNumber, CultureInfo.InvariantCulture);
                Console.WriteLine(parts.Length > 2 ? parts[2] : "");
                return unchecked((int)code);
            }
        }
        Console.WriteLine("The stand-in winget (tests/installer) recorded this request and installed nothing.");
        return 0;
    }
}
