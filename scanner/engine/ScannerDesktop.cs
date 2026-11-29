using System;
using System.Runtime.InteropServices;
using System.Text;

internal static class ScannerDesktop
{
    internal static void RequirePrivateDesktop()
    {
        var name = new StringBuilder(128);
        IntPtr desktop = GetThreadDesktop(GetCurrentThreadId());
        if (!GetUserObjectInformationW(desktop, 2 /* UOI_NAME */, name, name.Capacity * sizeof(char), out _) ||
            !name.ToString().StartsWith("MasjidScanner-", StringComparison.Ordinal))
            throw new InvalidOperationException("Start the scanner through zk4500.exe to isolate the SDK windows.");
    }

    [DllImport("kernel32.dll")]
    private static extern uint GetCurrentThreadId();

    [DllImport("user32.dll")]
    private static extern IntPtr GetThreadDesktop(uint threadId);

    [DllImport("user32.dll", ExactSpelling = true, CharSet = CharSet.Unicode)]
    private static extern bool GetUserObjectInformationW(IntPtr handle, int index, StringBuilder value, int bytes, out int needed);
}
