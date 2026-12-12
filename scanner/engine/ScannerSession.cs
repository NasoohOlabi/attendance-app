using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Threading;
using Interop.ZKFPEngXControl;

// The engine is an automation object on this STA. Its connection point delivers
// capture events when the thread dispatches messages. No visual host is needed.
[ComVisible(true), ClassInterface(ClassInterfaceType.None), ComDefaultInterface(typeof(IZKFPEngXEvents))]
public sealed class ScannerSession : IZKFPEngXEvents, IDisposable
{
    private readonly ZKFPEngXClass fp = new();
    private readonly ScannerOptions options;
    private IConnectionPoint events;
    private int cookie;
    private readonly Stopwatch clock = new();
    private TimeSpan deadline;
    private bool extended, capturing, complete;
    private Exception captureError;

    internal ScannerSession(ScannerOptions options) { this.options = options; }

    internal int Run(CancellationToken cancellation)
    {
        cancellation.ThrowIfCancellationRequested();
        if (options.Command is "identify" or "scan")
        {
            // Biokey accepts exactly one event sink. The generated .NET event
            // accessors would Advise a separate sink for each callback.
            var iid = typeof(IZKFPEngXEvents).GUID;
            ((IConnectionPointContainer)fp).FindConnectionPoint(ref iid, out events);
            events.Advise(this, out cookie);
        }
        int init = Open();
        if (init != 0 && options.Command != "compare")
        {
            try { fp.EndEngine(); }
            catch (COMException) { /* The first initialization failed. */ }
            if (cancellation.WaitHandle.WaitOne(500)) cancellation.ThrowIfCancellationRequested();
            init = Open();
        }
        Console.WriteLine("init=" + init);
        // The comparison cache works after initialization even without a reader.
        if (options.Command == "compare")
        {
            new FingerprintMatcher(fp, options).IdentifyTemplate(FingerprintMatcher.ReadTemplateText(options.TemplateFile));
            return 0;
        }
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
            return 1;
        }
        if (options.Command == "info") return 0;
        cancellation.ThrowIfCancellationRequested();
        Directory.CreateDirectory(options.OutDir);
        try
        {
            deadline = TimeSpan.FromSeconds(options.TimeoutSeconds);
            clock.Start();
            capturing = true;
            Console.WriteLine("waiting_seconds=" + options.TimeoutSeconds);
            fp.BeginCapture();
            while (!complete && clock.Elapsed < deadline)
                ScannerMessages.Wait(deadline - clock.Elapsed, cancellation);
            if (captureError != null) throw captureError;
            if (complete) return 0;
            Console.WriteLine("capture_success=False");
            Console.WriteLine("error=timeout");
            return 2;
        }
        finally
        {
            bool cancel = capturing;
            capturing = false;
            if (cancel) fp.CancelCapture();
        }
    }

    private int Open()
    {
        try { fp.SensorIndex = 0; return fp.InitEngine(); }
        catch (COMException) { return 1; }
    }

    public void OnFingerTouching()
    {
        if (!capturing) return;
        Console.WriteLine("finger=detected");
        if (extended) return;
        extended = true;
        deadline = clock.Elapsed + TimeSpan.FromSeconds(options.TimeoutSeconds);
    }

    public void OnFingerLeaving() { if (capturing) Console.WriteLine("finger=removed"); }
    public void OnFeatureInfo(int quality) { if (capturing) Console.WriteLine("quality=" + quality); }

    public void OnImageReceived(ref bool valid)
    {
        if (!capturing || complete) return;
        Console.WriteLine("image_valid=" + valid);
        if (!valid || !options.SaveImageEvent) return;
        try { SaveImage("image-event"); }
        catch (Exception error) { captureError = error; complete = true; }
    }

    public void OnCapture(bool success, object templateVariant)
    {
        if (!capturing || complete) return;
        Console.WriteLine("capture_success=" + success);
        if (!success) return;
        capturing = false;
        complete = true;
        try
        {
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
                try { new FingerprintMatcher(fp, options).IdentifyTemplate(template); }
                catch (Exception error)
                {
                    Console.WriteLine("match_found=False");
                    Console.WriteLine("match_error=" + error.Message);
                    Console.WriteLine("match_score=0");
                }
            }
        }
        catch (Exception error) { captureError = error; }
    }

    private string CaptureFile(string prefix, string extension) =>
        Path.Combine(options.OutDir, prefix + "-" + DateTime.Now.ToString("yyyyMMdd-HHmmss") + extension);

    private void SaveImage(string prefix)
    {
        string file = CaptureFile(prefix, ".jpg");
        fp.SaveJPG(file);
        Console.WriteLine("image=" + file);
    }

    // Unused members of the vendor's single dispatch interface.
    public void OnEnroll(bool success, object templateVariant) { }
    public void OnCaptureToFile(bool success) { }
    public void OnEnrollToFile(bool success) { }
    public void OnCaptureEx(int result) { }
    public void OnEnrollEx(int result) { }

    public void Dispose()
    {
        try { fp.EndEngine(); }
        finally
        {
            try { if (cookie != 0) events.Unadvise(cookie); }
            finally
            {
                if (events != null) Marshal.ReleaseComObject(events);
                Marshal.FinalReleaseComObject(fp);
            }
        }
    }
}
