using System;
using System.Text;
using System.Threading;

internal static class ScannerEngine
{
    [STAThread]
    private static int Main(string[] args)
    {
        Console.OutputEncoding = new UTF8Encoding(false);
        Console.InputEncoding = new UTF8Encoding(false);
        try
        {
            ScannerDesktop.RequirePrivateDesktop();
            if (args is ["serve"]) return ScannerServer.Serve(Run);
            return Run(args, CancellationToken.None);
        }
        catch (Exception error)
        {
            Console.WriteLine("error=" + error.Message);
            return 1;
        }
    }

    private static int Run(string[] args, CancellationToken cancellation)
    {
        var options = ScannerOptions.Parse(args);
        if (options.ShowHelp)
        {
            ScannerOptions.PrintHelp();
            return options.BadArgs ? 1 : 0;
        }
        if (options.Command != "compare" && !ScannerPresence.IsConnected())
        {
            Console.WriteLine("init=2");
            Console.WriteLine("sensor_count=0");
            Console.WriteLine("error=scanner_not_ready");
            return 1;
        }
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
        try
        {
            using var session = new ScannerSession(options);
            return session.Run(cancellation);
        }
        finally { owner.ReleaseMutex(); }
    }
}
