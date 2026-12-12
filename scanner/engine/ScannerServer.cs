using System;
using System.Collections.Concurrent;
using System.Text.Json;
using System.Threading;

internal static class ScannerServer
{
    internal static int Serve(Func<string[], CancellationToken, int> run)
    {
        using var requests = new BlockingCollection<string>();
        using var disconnected = new CancellationTokenSource();
        // Only the pipe reader runs in the background. All SDK calls stay on the STA.
        var reader = new Thread(() =>
        {
            try
            {
                while (Console.ReadLine() is string line) requests.Add(line);
            }
            catch (System.IO.IOException) { /* The host closed its pipe. */ }
            finally
            {
                disconnected.Cancel();
                requests.CompleteAdding();
            }
        }) { IsBackground = true };
        reader.Start();
        foreach (string line in requests.GetConsumingEnumerable())
        {
            if (disconnected.IsCancellationRequested) break;
            int code = 1;
            try { code = run(JsonSerializer.Deserialize<string[]>(line)!, disconnected.Token); }
            catch (OperationCanceledException) when (disconnected.IsCancellationRequested) { break; }
            catch (Exception error) { Console.WriteLine("error=" + error.Message); }
            Console.WriteLine("worker_done=" + code);
        }
        reader.Join();
        return 0;
    }
}
