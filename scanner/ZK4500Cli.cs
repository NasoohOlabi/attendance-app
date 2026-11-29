using System;
using System.Diagnostics;
using System.IO;
using System.Threading.Tasks;

// Interactive CLI entry point. Electron starts zk4500-host directly.
internal static class ZK4500Cli
{
    private static async Task<int> Main(string[] args)
    {
        try
        {
            var start = new ProcessStartInfo(Path.Combine(AppContext.BaseDirectory, "zk4500-host.exe"))
            {
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            };
            start.Environment.Remove("MASJID_SCANNER_TARGET");
            foreach (string arg in args) start.ArgumentList.Add(arg);
            using var host = Process.Start(start);
            await Task.WhenAll(
                host.StandardOutput.BaseStream.CopyToAsync(Console.OpenStandardOutput()),
                host.StandardError.BaseStream.CopyToAsync(Console.OpenStandardError()),
                host.WaitForExitAsync());
            return host.ExitCode;
        }
        catch (Exception error)
        {
            Console.WriteLine("error=" + error.Message);
            return 1;
        }
    }
}
