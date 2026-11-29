using System;
using System.ComponentModel;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

internal static class ScannerHost
{
    private static int Main()
    {
        try
        {
            return RunEngine();
        }
        catch (Exception error)
        {
            Console.WriteLine("error=" + error.Message);
            return 1;
        }
    }

    private static int RunEngine()
    {
        // Create a desktop in the user's window station, but never switch the
        // input desktop. All SDK threads inherit this desktop at process start.
        string desktopName = "MasjidScanner-" + Guid.NewGuid().ToString("N");
        IntPtr desktop = CreateDesktopW(desktopName, IntPtr.Zero, IntPtr.Zero, 0, 0x02000000, IntPtr.Zero);
        if (desktop == IntPtr.Zero) throw Failure("CreateDesktop");
        try
        {
            var startup = new StartupInfo
            {
                Size = Marshal.SizeOf<StartupInfo>(),
                Desktop = desktopName,
                Flags = 0x100, // STARTF_USESTDHANDLES: preserve the CLI protocol.
                Input = GetStdHandle(-10),
                Output = GetStdHandle(-11),
                Error = GetStdHandle(-12)
            };
            string exe = Environment.GetEnvironmentVariable("MASJID_SCANNER_TARGET")
                ?? Path.Combine(AppContext.BaseDirectory, "zk4500-worker.exe");
            // A configured CLI can itself be a launcher. Only this process
            // consumes the override, so that launcher starts its own engine.
            Environment.SetEnvironmentVariable("MASJID_SCANNER_TARGET", null);
            // lpApplicationName selects the engine. Forward Windows' original
            // command line verbatim so quoted paths and Unicode IDs survive.
            var command = new StringBuilder(Marshal.PtrToStringUni(GetCommandLineW()));
            if (!CreateProcessW(exe, command, IntPtr.Zero, IntPtr.Zero, true, 0x08000000,
                                IntPtr.Zero, null, ref startup, out var process))
                throw Failure("CreateProcess");
            CloseHandle(process.Thread);
            try
            {
                if (WaitForSingleObject(process.Process, uint.MaxValue) != 0) throw Failure("WaitForSingleObject");
                if (!GetExitCodeProcess(process.Process, out int code)) throw Failure("GetExitCodeProcess");
                return code;
            }
            finally { CloseHandle(process.Process); }
        }
        finally { CloseDesktop(desktop); }
    }

    private static Exception Failure(string operation)
    {
        int code = Marshal.GetLastWin32Error();
        return new Win32Exception(code, operation + " failed (" + code + "): " + new Win32Exception(code).Message);
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct StartupInfo
    {
        public int Size;
        public string Reserved, Desktop, Title;
        public uint X, Y, Width, Height, Columns, Rows, Attribute, Flags;
        public ushort ShowWindow, ReservedSize;
        public IntPtr ReservedData, Input, Output, Error;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct ProcessInfo
    {
        public IntPtr Process, Thread;
        public uint ProcessId, ThreadId;
    }

    [DllImport("user32.dll", ExactSpelling = true, CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr CreateDesktopW(string name, IntPtr device, IntPtr mode, uint flags, uint access, IntPtr security);

    [DllImport("user32.dll")]
    private static extern bool CloseDesktop(IntPtr desktop);

    [DllImport("kernel32.dll", ExactSpelling = true, CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool CreateProcessW(string application, StringBuilder command, IntPtr processAttributes,
        IntPtr threadAttributes, bool inheritHandles, uint flags, IntPtr environment, string directory,
        ref StartupInfo startup, out ProcessInfo process);

    [DllImport("kernel32.dll", ExactSpelling = true)]
    private static extern IntPtr GetCommandLineW();

    [DllImport("kernel32.dll")]
    private static extern IntPtr GetStdHandle(int stream);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern uint WaitForSingleObject(IntPtr handle, uint milliseconds);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GetExitCodeProcess(IntPtr process, out int code);

    [DllImport("kernel32.dll")]
    private static extern bool CloseHandle(IntPtr handle);
}
