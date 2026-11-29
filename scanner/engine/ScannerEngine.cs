using System;
using System.IO;
using System.Text;
using System.Threading;
using System.Windows.Forms;

internal static class ScannerEngine
{
    [STAThread]
    private static int Main(string[] args)
    {
        Console.OutputEncoding = new UTF8Encoding(false);
        try
        {
            var options = ScannerOptions.Parse(args);
            if (options.ShowHelp)
            {
                ScannerOptions.PrintHelp();
                return options.BadArgs ? 1 : 0;
            }
            ScannerDesktop.RequirePrivateDesktop();
            using var owner = new Mutex(false, @"Local\MasjidAttendance.ZK4500");
            try
            {
                if (!owner.WaitOne(0))
                {
                    Console.WriteLine("error=scanner_in_use");
                    return 1;
                }
            }
            catch (AbandonedMutexException) { /* Windows transferred ownership. */ }
            try { return Run(options); }
            finally { owner.ReleaseMutex(); }
        }
        catch (Exception error)
        {
            Console.WriteLine("error=" + error.Message);
            return 1;
        }
    }

    private static int Run(ScannerOptions options)
    {
        Directory.CreateDirectory(options.OutDir);
        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.ThrowException);
        using var session = new ScannerSession(options);
        return session.Run();
    }
}
