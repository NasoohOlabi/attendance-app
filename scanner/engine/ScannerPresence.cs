using System;
using System.Runtime.InteropServices;

internal static class ScannerPresence
{
    private const uint PresentUsbDevices = 0x100 | 0x1; // PRESENT | FILTER_ENUMERATOR
    private const uint BufferSmall = 0x1a;

    internal static bool IsConnected()
    {
        while (true)
        {
            uint result = CM_Get_Device_ID_List_SizeW(out uint size, "USB", PresentUsbDevices);
            if (result != 0) throw new InvalidOperationException("USB enumeration failed (" + result + ")");
            var ids = new char[size];
            result = CM_Get_Device_ID_ListW("USB", ids, size, PresentUsbDevices);
            if (result == BufferSmall) continue; // A device arrived between calls.
            if (result != 0) throw new InvalidOperationException("USB enumeration failed (" + result + ")");
            foreach (string id in new string(ids).Split('\0', StringSplitOptions.RemoveEmptyEntries))
            {
                if (id.StartsWith(@"USB\VID_1B55&PID_0840\", StringComparison.OrdinalIgnoreCase) ||
                    id.StartsWith(@"USB\VID_1B55&PID_0840&", StringComparison.OrdinalIgnoreCase)) return true;
            }
            return false;
        }
    }

    [DllImport("cfgmgr32.dll", ExactSpelling = true, CharSet = CharSet.Unicode)]
    private static extern uint CM_Get_Device_ID_List_SizeW(out uint count, string filter, uint flags);
    [DllImport("cfgmgr32.dll", ExactSpelling = true, CharSet = CharSet.Unicode)]
    private static extern uint CM_Get_Device_ID_ListW(string filter, [Out] char[] list, uint count, uint flags);
}
