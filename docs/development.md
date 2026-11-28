# Development

Start with the Windows setup in the [README](../README.md#set-up-development). `bun dev` uses your installed profile, credentials, scanner and queue. Use Test mode for practice with your connected reader. The Electron tests use an isolated profile, a simulated scanner and mock Ashbal OAuth and Sheets services.

## Where to make a change

- **Screens and shared controls.** [App.jsx](../src/renderer/App.jsx) mounts the Solid application. [screens/](../src/renderer/screens) contains Attendance, Dashboard, Enrollment, Fingerprints and Settings. Use the Kobalte [Button](../src/renderer/ui.jsx) with the primary, secondary or danger style. Confirmations go through [ConfirmationDialog.jsx](../src/renderer/ConfirmationDialog.jsx), which manages focus and dismissal. Shared colors, spacing and control styles live in [style.css](../src/renderer/style.css).
- **Renderer state.** [controller.js](../src/renderer/controller.js) receives snapshots from the preload bridge and coordinates existing form and scanner workflows. Solid panels subscribe to [state.js](../src/renderer/state.js). Implement new rendering in the owning screen. Keep IPC calls in the controller or the screen's workflow and keep derived display data in Solid.
- **IPC and persistence.** [The preload](../src/preload/index.js) exposes explicit methods under `window.attendance`. [The main process](../src/main/index.js) handles those calls, owns the scanner loop and opens the shared Windows profile. [Ashbal OAuth](../src/ashbal-oauth.mjs) handles the browser flow. [Attendance storage](../src/attendance-storage.mjs) owns local identity and marks. Update the main handler and preload together when adding a command.
- **Copy and direction.** Add English source strings and their Arabic translations in [i18n.js](../src/renderer/i18n.js). Solid panels use `t(message)` from state.js. Existing static labels use `data-i18n` and its placeholder, aria and alt variants. Use logical CSS properties such as `margin-inline-start` for RTL support. Keep roster names and free-text values as supplied and use `dir="auto"` for mixed-direction text.

## Verify

For a UI change, edit the owning screen or shared control and watch the Electron window reload. Press F12 to inspect the renderer. Restart `bun dev` after a main or preload change. When a scan or IPC call fails, check `~/Masjid/logs/attendance-YYYY-MM-DD.log` and the dev terminal.

Use Tab and Shift+Tab to move through controls. Ctrl+F focuses the current search, Enter runs attendance search, and Ctrl+, opens Settings. Escape dismisses confirmations and backs out of Settings, Dashboard, Fingerprints, or the attendance search.

```powershell
bun run lint
bun run test
bun run test:e2e
```

To run only the bilingual screen checks and capture screenshots:

```powershell
$env:ATTENDANCE_UI_EVIDENCE = Join-Path $env:TEMP 'attendance-ui'
bun run test:e2e ui-evidence.spec.mjs
```

Verify both languages when touching the layout. The Electron suite uses synthetic data and works without the physical scanner. Use the normal dev command with the connected ZK4500 to verify hardware-specific behavior.
