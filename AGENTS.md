# Masjid attendance

> [!IMPORTANT]
> **UNDER DEVELOPMENT. The app is not public and neither branch has users yet.**
> `master` is this repository's main branch. Every change merged into `nightly` must also reach `master` through a GitHub pull request. The user must explicitly approve the promotion before merging. Keep this policy until the user declares the app public and gives new branch instructions.

Windows app for recording mosque attendance with a ZK4500. Ashbal browser OAuth verifies an approved account. Roster, attendance and templates are stored locally, with optional fingerprint backup to Google Sheets.

Scanner source lives in `scanner/`. `node scripts/scanner-release.mjs` publishes the self-contained exe into `staging/scanner/`, and dev launches the path in `zk4500Cli`. `scanner/AGENTS.md` is the capture and match contract. This file is the host app and the bugs that showed up while wiring the two together. The installer copies that staged folder to `resources/scanner/`. The packaged app runs that copy.

## Git

See [Contributing](CONTRIBUTING.md) for contributor setup and pull request evidence.

1. For every feature or fix, start a dedicated branch from up-to-date `origin/nightly` before editing. Use one branch and one GitHub pull request per feature or fix.
2. Commit the work at the end of each prompt. Keep independent changes in small, atomic commits. Run the checks below, push the feature or fix branch, and open its pull request against `nightly`. A feature or fix request authorizes this push, pull request, and the default merge and nightly release. Other pushes still require an explicit request.
3. Merge through GitHub once required checks and reviews pass. If the user asks to hold the merge, open the pull request and leave it open until the user explicitly asks to merge it. If checks or permissions block the merge, report the blocker and the pull request link.
4. After a merge into `nightly`, open or update a GitHub pull request to promote all pending `nightly` changes to `master`. State what it includes. Merge only within the scope the user explicitly approved. If approval is pending, leave the PR open and ask for approval. Use the PR for every promotion to `master`.
5. After confirming the `nightly` merge, ask whether to build and install the merged nightly locally unless the user already gave that direction. When requested, use a clean checkout of the merged `nightly` commit, apply a nightly prerelease version locally, and run `bun run dist:package`. Close the app normally, install the verified Windows package, and confirm the installed version. Keep the local version override out of Git.
6. When no local installation is requested or it cannot be completed, use the [Nightly Windows installer workflow](.github/workflows/nightly.yml) to publish a GitHub prerelease for the merged commit. Reuse the run triggered by the merge. Dispatch the workflow on `nightly` only if the merged commit is still its tip and no run was triggered. Verify the release tag points to that commit and report the release link.

Promote to `stable` only through a pull request containing changes already on `nightly`. For stable builds, `bun run release` bumps the version, commits it on the code being shipped, then builds the installer from that commit.

## Security before committing or pushing

Run `bun run setup:hooks` in each working or publication clone. It installs the tracked pre-push hook locally and refuses to replace another hooks directory. Never bypass it with `--no-verify`, disable it, or push with `--mirror`. Publish only explicit branches or tags covered by the authorization above.

Before committing, run `bun run lint` and review the staged diff privately. The lint checks staged and working copies of tracked files. Keep credentials, encrypted accounts, local configuration, fingerprint templates, installers, and vendor SDK binaries out of Git. Do not print secret values into terminals, reports, commit messages, or CI logs. The signature scan is a guard, not proof that arbitrary passwords or personal data are absent; review new files too.

Before pushing, scan the entire ancestry of each outgoing ref with `node scripts/security-lint.mjs --history <ref>`, run `bun audit`, and run the tests appropriate to the change. The hook scans the exact outgoing commit histories and messages, including deleted files. CI runs the same history check. Do not weaken a failing rule to make a push pass.

The original working history contains vendor DLLs. Publish from a new filtered clone made by `scripts/prepare-publication.ps1`, install its hook, and inspect its refs and remote before pushing. Do not add a remote to the original repository to bypass this process. Preserve the installer allowlist and `scripts/verify-package.cjs`; run the package verification before distributing an installer. Never upload quarantined installers. If a real credential was exposed, revoke or rotate it with its owner; deleting it from Git or encrypting the replacement does not revoke it.

## Stack

Node ESM, Bun, electron-vite (Vite 6), Electron 44, React and Radix. `bun dev` serves the renderer at `http://127.0.0.1:5173/` and opens the window. Run `bun run test` for unit and integration tests and `bun run test:e2e` for Electron tests.

- Main process: `src/main/index.js`
- Preload: `src/preload/`
- Renderer: React screens and shadcn/ui controls in `src/renderer/`. Read [Development](docs/development.md) for UI changes, localization, and Electron verification.
- Scan loop and zk4500 stdout: `src/scan.mjs`
- Ashbal browser sign-in: [ashbal-oauth.mjs](src/ashbal-oauth.mjs) and the [Ashbal OAuth contract](https://github.com/NasoohOlabi/Ashbal/blob/main/docs/attendance-app-oauth.md)
- Encrypted local sign-in and attendance: [attendance-storage.mjs](src/attendance-storage.mjs)
- Paths and ids: `src/config.mjs` and gitignored `attendance.config.json`

Use [isolated Electron tests](docs/development.md#parallel-worktrees) for parallel worktrees and screenshots. Reserve live `bun dev` and the real ZK4500 for one session at a time. Close the attendance window to drain the active scan and let the worker exit. If you need to stop the dev launcher, stop only this app's `electron-vite` node after the scanner host and worker have exited.

## Window

Follow the [UI design conventions](docs/development.md#ui-design) for layout, navigation, and localization.

Keep the installed profile at `%APPDATA%\attendance-service` and the NSIS upgrade ID `2febcda6-3658-5c7c-9dfa-528fe71d9a9a` for `com.masjid.attendance`. The fingertip icon source is `src/renderer/public/icon.svg`. Dev uses `build/icon.png` and the installer embeds `build/icon.ico`.

The place cue is an inline SVG of a finger and the sensor (`#place`):

- `now` — fingertip taps the sensor. Label: “Place your finger”. Only after `Scanner ready`, while the live step is still waiting.
- `hold` — fingertip stays down, green contact mark. Label: “Hold still”. This is `Finger detected`.
- `wait` — fingertip stays raised, sensor stays quiet. Label: “One moment”.

`fingerCue` in `src/renderer/view.js` decides that. Tones `again`, `listen`, `trouble`, and `idle` clear “ready”. `prefers-reduced-motion` parks `now` on the pressed pose with no loop.

## Sign-in and attendance

Use the default browser and Ashbal's registered desktop client. Keep the loopback listener, code verifier and identity token in the main process. Discard the token after identity lookup. Windows safeStorage protects the saved Ashbal identity in the Masjid config directory. Local attendance is keyed by issuer and subject. Sign-out clears the local identity.

Use the fingerprint index as the local roster. Preserve existing student IDs and primary template names, including legacy Bouty links. Match numbered copies and keep earlier samples when enrolling. The configured Google Sheets fingerprint tab is an append-only backup of linked samples. Keep Google credentials in the main process.

Look in the Masjid logs directory for scanner, backup and renderer errors.

## Common bugs

### The same finger is treated as a new person

Symptom: six scans of one finger each scored 0 and opened the new-fingerprint picker.

Cause: `VerFingerFromStr` / `GetVerScore` returns 0 for these single-capture `GetTemplateAsString` templates. Swapping the argument order does not fix it. The registered template is the first argument and the verify template is the second; that was already correct.

Fix: 1:N match through `FPCacheDB.IdentificationFromStrInFPCacheDB`. The engine `Threshold` is set to 1 so the best score is reported. `match_found` is true only when that score is at least `--threshold` (default 8). Do not set `OneToOneThreshold`; the setter throws `E_UNEXPECTED`. `compare` must not call `GetVerTemplate`, because there is no live capture. Same-finger scores that have actually come back sit around 12–36.

The host prints `match_` lines. A capture with `capture_success=True` and a template is a success even when the process exit code is 1.

### The score is real, but the picker still opens

Symptom: the log says `match_score=35` (or similar) and the UI still says no match, with the template id full of `?`.

Cause: the .NET console code page replaced Arabic filename characters with ASCII `?` before Node read stdout, so `studentByTemplateSid` missed.

Fix: `Console.OutputEncoding = new UTF8Encoding(false)` at the start of `Main` in `ZK4500Cli.cs`. Node already reads stdout as utf8. In the scan log, the matched name is its own `dir="auto"` span so “Matched اسم رابع” does not reverse.

### Scanning looks dead, and every later capture says init failed (2)

Symptom: the first capture works, then “Scanner init failed (2)” while the app still waits ~25s. `info` shows `init=2`, `sensor_count=1`, empty vendor and product, and a bogus size such as 328×356.

Cause: the USB device is locked. `sensor_count=1` means the SDK can see it and cannot open it. Force-killing `zk4500.exe` (`taskkill /F`) skips `EndEngine` and wedges the driver. A healthy open is `init=0`, vendor `ZKSoftware Inc.`, product `ZK4500 Fingerprint Reader`, 276×360. PnP can still say the device is OK while `InitEngine` returns 2.

Fix: do not force-kill a process that owns the scanner. Let the capture exit. `OpenEngine` retries `InitEngine` once (`EndEngine`, 500ms, `SensorIndex=0`). If it is still not 0, the CLI prints `error=scanner_not_ready` and exits 1 without `BeginCapture`. To unlock the device, unplug and replug it, or run `pnputil /restart-device` as admin on `USB\VID_1B55&PID_0840\…`. `Disable-PnpDevice` has failed here with `0x80041001`. From Git Bash, `&` in that instance id is eaten unless the id is single-quoted inside PowerShell.

The host kill timer is `2 * timeout + grace` (45s when timeout is 20 and grace is 5), not `timeout + 5`. The first finger-down extends the CLI deadline once by another full timeout. `SCAN_RETRY_PAUSE_MS` is 2000. Electron runs the staged or packaged `zk4500-host.exe`. It starts the configured scanner on a private desktop. The bundled `zk4500-worker.exe` accepts successive requests over stdin. With the ZK4500 unplugged it checks USB presence and returns before opening the SDK.

### The place cue says to put a finger down before the sensor is open

Symptom: the finger animates during “Listening” or “Scanner not ready”.

Cause: the cue followed the latest line, including the wait that happens before `Scanner ready`.

Fix: `fingerCue` returns `now` only when a ready step is still in the trace and the live step is wait or ready. `hold` is finger-down. Everything else is `wait` (finger raised).

### Start and the taskbar show the Electron atom

Symptom: the installed app’s Start shortcut and taskbar button show a generic or Electron-atom icon. The fingertip mark is only in the dev window.

Cause: `BrowserWindow` pointed at `../../build/icon.png`, which is not inside `app.asar`, so the window fell back to the exe icon. `signAndEditExecutable: false` also skips the resource edit, so `win.icon` is never written into the exe and the NSIS shortcut keeps the Electron atom.

Fix: leave `icon` unset when `app.isPackaged` (dev still uses `build/icon.png`). Set `signExecutable: false` so the build still embeds `build/icon.ico` and skips code signing. Reinstall the new setup exe. Windows may keep the old picture until the shortcut is unpinned and the app is opened again, or Explorer is restarted.

### A second scanner process, or a rebuild that did not ship

Symptom: `InitEngine` fails as soon as a capture starts, or the match behavior does not match the C# you just edited.

Cause: another `zk4500.exe` already holds the device, or the process is still the copy in `cli\` while the new build is only under `cli\bin\`.

Fix: one owner. `info` takes the device too. Rebuild with `node scripts/scanner-release.mjs` and point `zk4500Cli` at the staged exe. The spawn uses the exe’s folder as `cwd` and `windowsHide: true` to suppress the console.
