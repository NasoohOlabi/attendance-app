using System;
using System.ComponentModel;
using System.Runtime.InteropServices;

internal static class ScannerMessages
{
    internal static void Wait(TimeSpan remaining)
    {
        uint milliseconds = (uint)Math.Clamp(Math.Ceiling(remaining.TotalMilliseconds), 0, int.MaxValue);
        const uint allInput = 0x04ff, inputAvailable = 4, remove = 1;
        if (MsgWaitForMultipleObjectsEx(0, IntPtr.Zero, milliseconds, allInput, inputAvailable) == uint.MaxValue)
            throw new Win32Exception(Marshal.GetLastWin32Error());
        for (int i = 0; i < 32 && PeekMessageW(out var message, IntPtr.Zero, 0, 0, remove); i++)
        {
            TranslateMessage(ref message);
            DispatchMessageW(ref message);
        }
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Message
    {
        public IntPtr Window;
        public uint Id;
        public UIntPtr WParam;
        public IntPtr LParam;
        public uint Time;
        public int X, Y;
        public uint Private;
    }

    [DllImport("user32.dll", SetLastError = true)]
    private static extern uint MsgWaitForMultipleObjectsEx(uint count, IntPtr handles, uint timeout, uint mask, uint flags);
    [DllImport("user32.dll", ExactSpelling = true)]
    private static extern bool PeekMessageW(out Message message, IntPtr window, uint min, uint max, uint flags);
    [DllImport("user32.dll")]
    private static extern bool TranslateMessage(ref Message message);
    [DllImport("user32.dll", ExactSpelling = true)]
    private static extern IntPtr DispatchMessageW(ref Message message);
}
