# Development

Start with the Windows setup in the [README](../README.md#set-up-development). `bun dev` uses your installed profile, credentials, scanner and queue. Use Test mode for practice with your connected reader. The Electron tests use an isolated profile, a simulated scanner and mock Ashbal OAuth and Sheets services.

## Where to make a change

- **Screens and shared controls.** [App.jsx](../src/renderer/App.jsx) mounts React. [screens/](../src/renderer/screens) contains Attendance, Dashboard, Enrollment, Fingerprints and Settings. Use the shadcn/ui components in [ui.jsx](../src/renderer/ui.jsx). They use Radix primitives and shared CSS tokens in [style.css](../src/renderer/style.css). Confirmations go through [ConfirmationDialog.jsx](../src/renderer/ConfirmationDialog.jsx), which manages focus and dismissal.
- **Renderer state.** [state.js](../src/renderer/state.js) subscribes to preload snapshots and holds renderer preferences and confirmations. Screens own their forms and call the preload bridge through `runAction`. [controller.js](../src/renderer/controller.js) provides shared search, keyboard shortcuts, and scan discard behavior.
- **IPC and persistence.** [The preload](../src/preload/index.js) exposes explicit methods under `window.attendance`. [The main process](../src/main/index.js) handles those calls, owns the scanner loop and opens the shared Windows profile. [Ashbal OAuth](../src/ashbal-oauth.mjs) handles the browser flow. [Attendance storage](../src/attendance-storage.mjs) owns local identity and marks. Update the main handler and preload together when adding a command.
- **Copy and direction.** Add English source strings and their Arabic translations in [i18n.js](../src/renderer/i18n.js). Use `Text` for static labels and `useTranslation` for dynamic messages and accessible names. Use logical CSS properties such as `margin-inline-start` for RTL support. Use `dir="auto"` for names and `dir="ltr"` for paths and IDs.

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
