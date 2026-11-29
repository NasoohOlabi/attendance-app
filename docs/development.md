# Development

Start with the [Windows setup](../README.md#set-up-development). Use the Electron fixtures for development that does not need the physical ZK4500.

## Parallel worktrees

Run these commands from each worktree. The Electron suite requires the .NET 9 SDK to build the simulated scanner.

```powershell
bun install --frozen-lockfile
node node_modules/electron/install.js
bun run test:e2e
```

Each run builds its own worktree and starts Electron with a temporary profile, synthetic records, and a mock Sheets service on an OS-assigned loopback port. Run one E2E job per worktree because build and report directories are reused within that checkout.

The Electron tests save Playwright page screenshots under the worktree's `test-results` directory. Playwright captures the renderer directly, so another window can cover Electron without appearing in the PNG. See the [test guide](../test/README.md) for reports and filtered runs.

Use one live `bun dev` session at a time. It shares the installed app's profile and can access the physical scanner. Wait for the active capture to finish before switching worktrees or running scanner diagnostics.

## UI design

- Keep the window caption and page background aligned. Use the colors, spacing, responsive layout, and focus styles in [style.css](../src/renderer/style.css).
- Keep the Attendance, Settings, and scanner states usable in English and Arabic. Add translations in [i18n.js](../src/renderer/i18n.js) and verify keyboard focus and scrolling in both directions.
- Check the target control is in view before capturing evidence. Use synthetic attendance records and fingerprints in PR screenshots.
