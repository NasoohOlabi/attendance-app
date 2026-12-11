import { execFileSync } from "node:child_process";
import { test, expect } from "./fixtures/app.mjs";

test("the blank title bar is a Windows drag target in both languages", async ({ app }) => {
  const handle = await app.electron.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].getNativeWindowHandle().readBigUInt64LE().toString());
  const script = `
$ProgressPreference = 'SilentlyContinue'
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class CaptionHitTest {
  [StructLayout(LayoutKind.Sequential)] struct Point { public int X, Y; }
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr window, ref Point point);
  [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);
  public static long Hit(long handle) {
    var window = new IntPtr(handle);
    var point = new Point { X = 320, Y = 24 };
    if (!ClientToScreen(window, ref point)) throw new InvalidOperationException("Window handle is invalid.");
    var screenPoint = new IntPtr((point.X & 0xffff) | ((point.Y & 0xffff) << 16));
    return SendMessage(window, 0x84, IntPtr.Zero, screenPoint).ToInt64();
  }
}
'@
[CaptionHitTest]::Hit(${handle})
`;
  const encoded = Buffer.from(script, "utf16le").toString("base64");
  for (const language of ["en", "ar"]) {
    await app.page.locator("#settings").click();
    await app.page.locator("#settings-language").selectOption(language);
    await expect(app.page.locator("html")).toHaveAttribute("lang", language);
    await expect.poll(() => execFileSync("powershell.exe", ["-NoProfile", "-EncodedCommand", encoded], {
      encoding: "utf8", windowsHide: true, timeout: 5000,
    }).trim()).toBe("2"); // HTCAPTION
    await app.page.locator("#cancel").click();
  }
});

test("reduced motion parks the ready finger cue", async ({ app }) => {
  await expect(app.page.locator("#place")).toHaveAttribute("data-cue", "now");
  await app.page.emulateMedia({ reducedMotion: "reduce" });
  const cue = await app.page.locator("#place .digit").evaluate((digit) => ({
    animation: getComputedStyle(digit).animationName,
    transform: getComputedStyle(digit).transform,
  }));
  expect(cue.animation).toBe("none");
  expect(cue.transform).not.toBe("none");
});
