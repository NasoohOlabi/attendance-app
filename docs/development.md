# Development

Start with the Windows setup in the [README](../README.md#set-up-development). `bun dev` shares the installed profile and scanner. Choose **Dev** in **Settings → Local environment** for a persistent separate sign-in, roster, fingerprint store and attendance history. Use Test mode for practice with your connected reader. The Electron tests use an isolated profile, a simulated scanner and mock Ashbal OAuth and Sheets services.

## Parallel worktrees

Run these commands from each worktree. The Electron suite requires the .NET 9 SDK to build the simulated scanner.

```powershell
bun install --frozen-lockfile
node node_modules/electron/install.js
bun run test:e2e
```

Each run builds its own worktree and starts Electron with a temporary profile, synthetic records, and mock services on an OS-assigned loopback port. Run one E2E job per worktree because build and report directories are reused within that checkout.

For bilingual screenshots, run `bun run test:e2e ui-evidence.spec.mjs`. Playwright captures the rendered page directly, so another window can cover Electron without appearing in the PNG. By default, screenshots go to `test-results` in the current worktree. If exporting via `ATTENDANCE_UI_EVIDENCE`, assign a different directory to each run because screenshot filenames repeat.

Use one live `bun dev` session at a time. It binds port `5173`, shares the installed app's profile, and can access the physical scanner. Wait for the active capture to finish before switching worktrees or running scanner diagnostics.

## Where to make a change

- **Screens and shared controls.** [App.jsx](../src/renderer/App.jsx) mounts React. [screens/](../src/renderer/screens) contains Attendance, Dashboard, Enrollment, Fingerprints and Settings. Use the shadcn/ui components in [ui.jsx](../src/renderer/ui.jsx). They use Radix primitives and shared CSS tokens in [style.css](../src/renderer/style.css). Confirmations go through [ConfirmationDialog.jsx](../src/renderer/ConfirmationDialog.jsx), which manages focus and dismissal.
- **Renderer state.** [state.js](../src/renderer/state.js) subscribes to preload snapshots and holds renderer preferences and confirmations. Screens own their forms and call the preload bridge through `runAction`. [controller.js](../src/renderer/controller.js) provides shared search, keyboard shortcuts, and scan discard behavior.
- **IPC and persistence.** [The preload](../src/preload/index.js) exposes explicit methods under `window.attendance`. [The main process](../src/main/index.js) handles those calls, owns the scanner loop and opens the shared Windows profile. [Ashbal OAuth](../src/ashbal-oauth.mjs) handles the browser flow. [Attendance storage](../src/attendance-storage.mjs) owns local identity and marks. Update the main handler and preload together when adding a command.
- **Copy and direction.** Add English source strings and their Arabic translations in [i18n.js](../src/renderer/i18n.js). Use `Text` for static labels and `useTranslation` for dynamic messages and accessible names. Use logical CSS properties such as `margin-inline-start` for RTL support. Use `dir="auto"` for names and `dir="ltr"` for paths and IDs.

## UI design

- Reuse the neutral surfaces, green action and focus colors, and danger color in [style.css](../src/renderer/style.css). Keep the caption and page backgrounds aligned. Group related settings and give each action a clear label.
- The window starts at 1120×800 with a minimum width of 900. Keep scrolling inside the panel that owns the content. The Today list, enrollment list, and Settings scroll independently. Keep Settings Save and Cancel visible at the bottom.
- Keep the finger cue, scan log, and today's marks together on Attendance. Show the student name, ID, and time when a scan matches. The log stacks under the cue at narrow widths. Center the enrollment, Fingerprints, and Settings columns at up to 760px, with Browse next to its path field.
- Keep the current navigation item selected. Selecting Attendance returns to the finger screen. Preserve visible keyboard focus and check English and Arabic layouts at the default and minimum window widths. Verify the target control is in view before taking a screenshot.

## Verify

Use the [Windows benchmark](benchmarks.md) to measure resource use, latency and offline workflows.

Use the isolated Electron suite for routine UI verification. In a live dev session, press F12 to inspect the renderer and restart `bun dev` after a main or preload change. When a live scan or IPC call fails, check `~/Masjid/logs/attendance-YYYY-MM-DD.log` and the dev terminal.

Use Tab and Shift+Tab to move through controls. Ctrl+F focuses the current search, Enter runs attendance search, and Ctrl+, opens Settings. Escape dismisses confirmations and backs out of Settings, Dashboard, Fingerprints, or the attendance search.

```powershell
bun run lint
bun run test
bun run test:e2e
```

Use the normal dev command with the connected ZK4500 to verify hardware-specific behavior.
