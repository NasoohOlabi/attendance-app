using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Threading;
using System.Windows.Forms;
using AxInterop.ZKFPEngXControl;

internal sealed class ScannerSession : IDisposable
{
    private readonly ScannerOptions options;
    private readonly ApplicationContext loop = new();
    private readonly Form host = new() { ShowInTaskbar = false };
    private readonly AxZKFPEngX fp = new();
    private readonly System.Windows.Forms.Timer timer = new() { Interval = 250 };
    private readonly Stopwatch clock = new();
    private readonly FingerprintMatcher matcher;
    private TimeSpan deadline;
    private bool extended;
    private bool engineAttempted;
    private bool capturing;
    private bool finished;
    private int exitCode = 1;

    internal ScannerSession(ScannerOptions options)
    {
        this.options = options;
        matcher = new FingerprintMatcher(fp, options);
    }

    internal int Run()
    {
        ((ISupportInitialize)fp).BeginInit();
        fp.Dock = DockStyle.Fill;
        host.Controls.Add(fp);
        ((ISupportInitialize)fp).EndInit();

        fp.OnFingerTouching += (_, _) =>
        {
            if (!capturing || finished) return;
            Console.WriteLine("finger=detected");
            if (!extended)
            {
                deadline = clock.Elapsed + TimeSpan.FromSeconds(options.TimeoutSeconds);
                extended = true;
            }
        };
        fp.OnFingerLeaving += (_, _) => Console.WriteLine("finger=removed");
        fp.OnFeatureInfo += (_, e) => Console.WriteLine("quality=" + e.aQuality);
        fp.OnImageReceived += (_, e) =>
        {
            Console.WriteLine("image_valid=" + e.aImageValid);
            if (!finished && e.aImageValid && options.SaveImageEvent)
            {
                try { SaveImage("image-event"); }
                catch (Exception error) { Fail(error); }
            }
        };
        fp.OnCapture += (_, e) =>
        {
            try { OnCapture(e.actionResult); }
            catch (Exception error) { Fail(error); }
        };
        timer.Tick += (_, _) =>
        {
            if (!capturing || finished || clock.Elapsed < deadline) return;
            Console.WriteLine("capture_success=False");
            Console.WriteLine("error=timeout");
            Finish(2);
        };

        // The OCX needs a sited, visible control and a pumping STA. This form
        // belongs to the private desktop assigned by the launcher.
        host.Show();
        host.BeginInvoke(new Action(() =>
        {
            try { Start(); }
            catch (Exception error) { Fail(error); }
        }));
        Application.Run(loop);
        return exitCode;
    }

    private void Start()
    {
        engineAttempted = true;
        int init = OpenEngine();
        if (init != 0)
        {
            try { fp.EndEngine(); }
            catch (System.Runtime.InteropServices.COMException) { /* Failed initialization. */ }
            Thread.Sleep(500);
            init = OpenEngine();
        }

        Console.WriteLine("init=" + init);
        Console.WriteLine("engine_valid=" + fp.EngineValid);
        Console.WriteLine("sensor_count=" + fp.SensorCount);
        Console.WriteLine("sensor_index=" + fp.SensorIndex);
        Console.WriteLine("vendor=" + fp.Vendor);
        Console.WriteLine("product=" + fp.ProduceName);
        Console.WriteLine("image_width=" + fp.ImageWidth);
        Console.WriteLine("image_height=" + fp.ImageHeight);
        Console.WriteLine("out_dir=" + options.OutDir);

        if (init != 0)
        {
            Console.WriteLine("error=scanner_not_ready");
            Finish(1);
        }
        else if (options.Command == "info") Finish(0);
        else if (options.Command == "compare")
        {
            matcher.IdentifyTemplate(FingerprintMatcher.ReadTemplateText(options.TemplateFile));
            Finish(0);
        }
        else
        {
            deadline = TimeSpan.FromSeconds(options.TimeoutSeconds);
            clock.Start();
            Console.WriteLine("waiting_seconds=" + options.TimeoutSeconds);
            capturing = true;
            timer.Start();
            fp.BeginCapture();
        }
    }

    private int OpenEngine()
    {
        try
        {
            fp.SensorIndex = 0;
            return fp.InitEngine();
        }
        catch (System.Runtime.InteropServices.COMException) { return 1; }
    }

    private void OnCapture(bool success)
    {
        if (finished || !capturing) return;
        Console.WriteLine("capture_success=" + success);
        if (!success) return;

        capturing = false;
        timer.Stop();
        SaveImage(options.Prefix);
        string template = null;
        if (options.SaveTemplate)
        {
            template = fp.GetTemplateAsString() ?? "";
            string file = CaptureFile("template", ".txt");
            File.WriteAllText(file, template);
            Console.WriteLine("template=" + file);
            Console.WriteLine("template_length=" + template.Length);
        }
        if (options.Command == "identify")
        {
            try { matcher.IdentifyTemplate(template); }
            catch (Exception error)
            {
                Console.WriteLine("match_found=False");
                Console.WriteLine("match_error=" + error.Message);
                Console.WriteLine("match_score=0");
            }
        }
        Finish(0);
    }

    private string CaptureFile(string prefix, string extension) =>
        Path.Combine(options.OutDir, prefix + "-" + DateTime.Now.ToString("yyyyMMdd-HHmmss") + extension);

    private void SaveImage(string prefix)
    {
        string file = CaptureFile(prefix, ".jpg");
        fp.SaveJPG(file);
        Console.WriteLine("image=" + file);
    }

    private void Finish(int code)
    {
        if (finished) return;
        finished = true;
        exitCode = code;
        timer.Stop();
        // Return from the SDK callback before tearing down the engine.
        host.BeginInvoke(new Action(() =>
        {
            try { ReleaseEngine(); }
            catch (Exception error)
            {
                Console.WriteLine("error=" + error.Message);
                exitCode = 1;
            }
            finally { loop.ExitThread(); }
        }));
    }

    private void Fail(Exception error)
    {
        Console.WriteLine("error=" + error.Message);
        Finish(1);
    }

    private void ReleaseEngine()
    {
        if (!engineAttempted) return;
        engineAttempted = false;
        try
        {
            if (capturing) fp.CancelCapture();
        }
        finally { fp.EndEngine(); }
    }

    public void Dispose()
    {
        finished = true;
        timer.Dispose();
        try { ReleaseEngine(); }
        finally
        {
            host.Dispose();
            loop.Dispose();
        }
    }
}
