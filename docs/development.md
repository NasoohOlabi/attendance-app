# Development

Start with the [Windows setup](../README.md#set-up-development). Use the latest installed build from `master` for live verification. Switch the backend in **Settings → Data environment**. Use **Local dev** with the [Ashbal Compose stack](https://github.com/NasoohOlabi/Ashbal#run-it-locally). Electron tests use a temporary profile, simulated scanner, and mock services.

## Parallel worktrees

Run these commands from each worktree. The Electron suite requires the .NET 9 SDK to build the simulated scanner.

```powershell
bun install --frozen-lockfile
node node_modules/electron/install.js
bun run test:e2e
```

Each run builds its own worktree and starts Electron with a temporary profile, synthetic records, and mock services on an OS-assigned loopback port. Run one E2E job per worktree because build and report directories are reused within that checkout.

For bilingual screenshots, run `bun run test:e2e ui-evidence.spec.mjs`. Playwright captures the rendered page directly, so another window can cover Electron without appearing in the PNG. By default, screenshots go to `test-results` in the current worktree. If exporting via `ATTENDANCE_UI_EVIDENCE`, assign a different directory to each run because screenshot filenames repeat.

Use one live `bun dev` session at a time. It binds port `5174`, shares the installed app's profile, and can access the physical scanner. Close the dev window to cancel capture and let the worker exit before switching worktrees or running scanner diagnostics.

## Where to make a change

Renderer TypeScript uses strict checking. JavaScript and JSX can still import the typed modules during the migration.

- **Screens and shared controls.** [App.jsx](../src/renderer/App.jsx) mounts React. [screens/](../src/renderer/screens) contains Attendance, Dashboard, Enrollment, Fingerprints and Settings. Use the shadcn/ui components in [ui.tsx](../src/renderer/ui.tsx). They use Radix primitives and shared CSS tokens in [style.css](../src/renderer/style.css). Confirmations go through [ConfirmationDialog.jsx](../src/renderer/ConfirmationDialog.jsx), which manages focus and dismissal.
- **Renderer state.** [state.js](../src/renderer/state.js) subscribes to preload snapshots and holds renderer preferences and confirmations. Screens own their forms and call the preload bridge through `runAction`. [controller.js](../src/renderer/controller.js) provides shared search, keyboard shortcuts, and scan discard behavior.
- **IPC and persistence.** [The preload](../src/preload/index.js) exposes explicit methods under `window.attendance`. [The main process](../src/main/index.js) handles those calls, owns the scanner loop and opens the shared Windows profile. [Ashbal OAuth](../src/ashbal-oauth.mjs) handles the browser flow. [Attendance storage](../src/attendance-storage.mjs) owns local identity and marks. Update the main handler and preload together when adding a command.
- **Copy and direction.** Add English source strings and their Arabic translations in [i18n.ts](../src/renderer/i18n.ts). Use `Text` for static labels and `useTranslation` for dynamic messages and accessible names. Use logical CSS properties such as `margin-inline-start` for RTL support. Use `dir="auto"` for names and `dir="ltr"` for paths and IDs.

## UI design

- Reuse the neutral surfaces, green action and focus colors, and danger color in [style.css](../src/renderer/style.css). Keep the caption and page backgrounds aligned. Group related settings and give each action a clear label.
- The window starts at 1120×800 with a minimum width of 900. Keep scrolling inside the panel that owns the content. The Today list, enrollment list, and Settings scroll independently. Put Save and Cancel in the Settings card with the editable text field.
- Keep the finger cue, scan activity, and today's marks together on Attendance. Show the student's name and time when a scan matches. Use a generic student label when a name is missing. Keep student identifiers internal across screens and dialogs. The log stacks under the cue at narrow widths. Center the enrollment, Fingerprints, and Settings columns at up to 760px, with Browse next to its path field.
- Keep the current navigation item selected. Selecting Attendance returns to the finger screen. Preserve visible keyboard focus and check English and Arabic layouts at the default and minimum window widths. Verify the target control is in view before taking a screenshot.

## Offline roster

Bun install verifies and compiles the pinned Ashbal website sources in `scripts/prepare-ashbal.mjs`. Update the Git revision and SHA-256 digest of the listed files together. Keep the generated modules out of Git. Use the same search, name formatting, local learning, and workspace refresh code in the three student pickers. Desktop OAuth and the encrypted course snapshots stay in the main process. Do not send search text to the network.

## Keyboard shortcuts

Hold Ctrl briefly to reveal available keys. Release Ctrl to hide them. A quick chord works immediately. Use the same physical keys with Arabic and English keyboards.

| With Ctrl | Action |
| --- | --- |
| 1, 2, 3, 4 | Attendance, Dashboard, Fingerprints, Settings. Ctrl+, also opens Settings. |
| F | Focus and select the current name search, including fingerprint linking. |
| K | Open the course picker. Use arrows and Enter to choose, or Escape to cancel. |
| O | Open course attendance from Attendance or open reports from Dashboard. |
| T | When several students are present, focus the first Undo button. Use ↑ or ↓ to pick a student and Enter to review the removal. |
| Z | Ask to undo the latest check-in for this course. In a text field this keeps its normal text undo behavior. |
| M, Enter | Add more scans or finish collecting samples. |
| D | Open the confirmation to discard pending scans, including while collecting more samples. |
| R | Retry an unavailable dashboard or retry queued Ashbal changes in Settings. |
| L, B, S | Sign in or reconnect, browse for the scanner program, or save settings. |

Use Tab and Shift+Tab to move through controls. Enter runs a name search on Attendance. Use ↓ and ↑ to move between the search field and student choices, then Enter to choose. Escape dismisses confirmations and backs out of Settings, Dashboard, Fingerprints, or the attendance search.

Use `<Button shortcut="S">` for an action. For a field, put `aria-keyshortcuts="Control+F"` on the focusable control and `data-hint="F"` on its wrapper. The shared handler uses the enabled control on the current screen. Prefer native keys for routine form actions. Keep a single hint for repeated actions and preserve confirmation for sensitive changes.

## Verify

Use the [Windows benchmark](benchmarks.md) to measure resource use, latency and offline workflows.

Use the isolated Electron suite for routine UI verification. In a live dev session, press F12 to inspect the renderer and restart `bun dev` after a main or preload change. When a live scan or IPC call fails, check `~/Masjid/logs/attendance-YYYY-MM-DD.log` and the dev terminal.

```powershell
bun run lint
bun run typecheck
bun run test
bun run test:e2e
```

Use the normal dev command with the connected ZK4500 to verify hardware-specific behavior.
