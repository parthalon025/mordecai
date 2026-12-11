// winget.exe for the installer harness's bare-computer scenarios (tests/installer, Bare = @('<package id>', ...)).
// The harness compiles it into the sandbox and puts it first on the installer's PATH, so the real winget never starts.
// It records the arguments it was given, one JSON line per call, in the file HARNESS_WINGET_LOG names, and installs
// nothing: no file is written anywhere but that log. A real exe, not a .cmd file: a batch file that runs another batch
// file without "call" never gets control back, so only a program lets install-windows.cmd go on after "winget install".
// Its answer per package id (scenarios.ps1, Winget): HARNESS_WINGET_ANSWERS names a file of lines "<id> 0x<8 hex digits> <line>",
// and a request for that id prints the line, as real winget prints its error, and exits with that code (winget's codes are
// negative 32-bit numbers). An id with no line, or no file, gets today's answer: exit 0, install nothing.
// A line "<id> user-git" is the user-Git answer: Git for Windows installed for a standard user. It writes a stub git.exe into
// the per-user Git folder HARNESS_WINGET_USER_GIT names (the sandbox's Programs\Git\cmd under its local app-data folder) and
// exits 0. It refuses without that folder, and never writes over a git.exe already there.
// The stub is this program under the name git.exe: so named, it answers --version as a Windows Git and runs nothing else.
using System;
using System.Globalization;
using System.IO;
using System.Reflection;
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

    // The stub Git the user-Git answer writes: this program, named git.exe.
    static int StubGit(string[] args)
    {
        if (args.Length == 1 && args[0] == "--version")
        {
            Console.WriteLine("git version 2.47.1.windows.1");
            return 0;
        }
        Console.Error.WriteLine("The stub Git (tests/installer) answers only --version: it ran nothing.");
        return 1;
    }

    // The user-Git answer: a stub git.exe in the per-user Git folder the harness names, exit 0.
    static int InstallUserGit()
    {
        string dir = Environment.GetEnvironmentVariable("HARNESS_WINGET_USER_GIT");
        if (string.IsNullOrEmpty(dir))
        {
            Console.Error.WriteLine("The stand-in winget (tests/installer) needs HARNESS_WINGET_USER_GIT for its user-Git answer: it refuses to guess a folder.");
            return 2;
        }
        string exe = Path.Combine(dir, "git.exe");
        if (File.Exists(exe))
        {
            Console.Error.WriteLine("The stand-in winget (tests/installer) won't write over the git.exe already in " + dir + ".");
            return 2;
        }
        Directory.CreateDirectory(dir);
        File.Copy(Assembly.GetEntryAssembly().Location, exe);
        Console.WriteLine("Successfully installed");
        return 0;
    }

    static int Main(string[] args)
    {
        if (string.Equals(Path.GetFileName(Assembly.GetEntryAssembly().Location), "git.exe", StringComparison.OrdinalIgnoreCase)) return StubGit(args);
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
                if (parts[1] == "user-git") return InstallUserGit();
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
