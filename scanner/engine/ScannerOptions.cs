using System;
using System.IO;

internal sealed class ScannerOptions
{
    public string Command = "help";
    public int TimeoutSeconds = 20;
    public string OutDir = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "captures");
    public string Prefix = "capture";
    public string MatchDir = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "captures");
    public string TemplateFile = "";
    public int Threshold = 8;
    public bool SaveTemplate = true;
    public bool SaveImageEvent = false;
    public bool ShowHelp;
    public bool BadArgs;

    public static ScannerOptions Parse(string[] args)
    {
        var o = new ScannerOptions();
        if (args.Length == 0 || args[0] == "-h" || args[0] == "--help" || args[0] == "help")
        {
            o.ShowHelp = true;
            return o;
        }
        o.Command = args[0].ToLowerInvariant();
        if (o.Command != "info" && o.Command != "scan" && o.Command != "identify" && o.Command != "compare")
        {
            o.ShowHelp = true;
            o.BadArgs = true;
            return o;
        }

        for (int i = 1; i < args.Length; i++)
        {
            string a = args[i];
            if (a == "--timeout" && i + 1 < args.Length) o.TimeoutSeconds = Math.Max(1, int.Parse(args[++i]));
            else if (a == "--out" && i + 1 < args.Length) o.OutDir = Path.GetFullPath(args[++i]);
            else if (a == "--prefix" && i + 1 < args.Length) o.Prefix = args[++i];
            else if (a == "--match-dir" && i + 1 < args.Length) o.MatchDir = Path.GetFullPath(args[++i]);
            else if (a == "--template" && i + 1 < args.Length) o.TemplateFile = Path.GetFullPath(args[++i]);
            else if (a == "--threshold" && i + 1 < args.Length) o.Threshold = Math.Min(100, Math.Max(1, int.Parse(args[++i])));
            else if (a == "--no-template") o.SaveTemplate = false;
            else if (a == "--save-image-event") o.SaveImageEvent = true;
            else
            {
                o.ShowHelp = true;
                o.BadArgs = true;
                break;
            }
        }
        return o;
    }

    internal static void PrintHelp()
    {
        Console.WriteLine("ZK4500 CLI");
        Console.WriteLine();
        Console.WriteLine("Usage:");
        Console.WriteLine("  zk4500.exe info");
        Console.WriteLine("  zk4500.exe scan [--timeout 20] [--out PATH] [--prefix capture] [--no-template]");
        Console.WriteLine("  zk4500.exe identify [--timeout 20] [--out PATH] [--prefix capture] [--match-dir PATH] [--threshold 8]");
        Console.WriteLine("  zk4500.exe compare --template FILE --match-dir PATH [--threshold 8]");
        Console.WriteLine();
        Console.WriteLine("Exit codes:");
        Console.WriteLine("  0 success, 1 error, 2 timeout/no capture");
    }
}
