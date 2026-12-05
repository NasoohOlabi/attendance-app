# Masjid Attendance

Windows app for recording mosque attendance with a ZK4500 fingerprint reader. Sign in with Ashbal in your browser, then record and review attendance in English or Arabic. Attendance is stored locally, with optional backup of linked fingerprint templates to Google Sheets.

<a href="https://zkteco.systems/en/product/zk4500/"><img src="https://zkteco.systems/wp-content/uploads/2018/12/7761b71e68ccfb5eadf7a0559b7a80b0.png" alt="ZKTeco ZK4500 USB fingerprint reader" width="280"></a>

See [Contributing](CONTRIBUTING.md) for the pull request workflow and [Development](docs/development.md) for UI design and parallel testing.

## Set up development

On the Windows machine where you use Masjid Attendance, install Node.js 22.12 or later and Bun 1.4. From the repository, run:

```powershell
bun install --frozen-lockfile
bun run setup:hooks
bun dev
```

Use `bun dev` (or `bun start`) for subsequent launches. It closes the installed window normally and waits for it to exit. Opening the installed shortcut switches back. Closing either window ends its practice session. Renderer edits reload live. For main or preload edits, close the dev window and run `bun dev` again.

Install dependencies in each checkout and use [isolated Electron tests](docs/development.md#parallel-worktrees) when working in parallel. Use one live dev session for hardware testing.

Both apps use the same Windows profile, including language and font preferences, and read and save `%APPDATA%\attendance-service\attendance.config.json`. In the dev app, **Settings → Ashbal environment** selects **Prod** or **Dev**. Prod connects to hosted Ashbal and uses the installed app's data under `~/Masjid/v1/`. Dev connects to the [local Ashbal stack](https://github.com/NasoohOlabi/Ashbal#run-it-locally) at `http://127.0.0.1:5173`, with its own sign-in, roster, fingerprints, and attendance under `~/Masjid/dev/`. The choice persists across restarts. Google Sheets fingerprint backup is disabled in Dev. Use **Settings → Test mode** for practice that ends when the app closes.

The bundled scanner runs as a background worker and receives requests over a private pipe. The app creates no scanner UI. Development runs it through the same private-desktop launcher as the installed app. Keep the launcher, engine and runtime together when copying a scanner build. Otherwise it looks in `staging/scanner/` and then in the installed app's resources. To develop without an installed scanner or to test scanner source edits, install the .NET 9 SDK, the compatible ZK4500 driver and the registered x86 Biokey ActiveX SDK. Supply the authorized `Interop.ZKFPEngXControl.dll` in `scanner/`, then run `node scripts/scanner-release.mjs` with both apps closed. To select that build for a dev session, set `$env:ZK4500_CLI = (Resolve-Path staging/scanner/zk4500.exe).Path` before running `bun dev`.

Never commit credentials, real roster data, fingerprint templates, or local configuration.

## Use the app

Open **Settings → Sign in with Ashbal** and approve access in your default browser. The app saves your verified account ID and display name with Windows encryption. **Sign out** clears the local sign-in. See the [Ashbal desktop OAuth guide](https://github.com/NasoohOlabi/Ashbal/blob/main/docs/attendance-app-oauth.md).

**Attendance → Search students** searches this device's roster. Select a student to mark them present, or scan a linked finger. On an unknown scan, choose a student from the list or use **Add a local student** with a name and numeric ID.

Today and Dashboard reflect this device's attendance for the signed-in account. **Undo** removes the selected student from today's attendance. Ashbal's desktop grant provides account identity only. The local roster and marks stay on the device, and the old Bouty queue is left on disk for recovery.

Turn on **Test mode** in Settings to practice. Turning it off or closing the app discards practice marks and fingerprint changes.

Templates live in the Masjid fingerprint folder. **Fingerprints** deletes a student's local templates, and **Settings** can delete all local templates while keeping the roster. Existing Sheets backup rows are retained.

### Fingerprint backup

Set `logSpreadsheetId` and `fingerprintSheetGid` in the local `attendance.config.json` to use the existing fingerprint tab. Installed builds read that file from `%APPDATA%\attendance-service`. Give the backup service account edit access to the sheet. The app reuses the imported Windows-encrypted account if present, or reads the key from the private `serviceAccountJson` path. A new backup tab can start empty. The app adds the `student_id`, `fingerprint`, and `created_at` headers.

The backup copies linked local samples on startup and after enrollment. The app retries after a network failure and preserves previous rows. Backup rows use the ID in the local fingerprint index. Restrict access to the backup sheet because it contains fingerprint templates.

## Verify and build

```powershell
bun run test
bun run build
bun audit
```

`bun run dist` publishes a self-contained x86 scanner and builds a Windows installer. The installed scanner does not need a separate .NET installation. The installer still requires the ZK4500 driver and Biokey ActiveX SDK to have been installed separately. It is not yet a complete driver-installing setup.

Keep installer artifacts private until you have verified redistribution rights for every supplied SDK/interop component. Update the scanner to a supported framework before its current runtime reaches end of support.

## Publish releases and update the installed app

Merging a pull request into `nightly` triggers the [nightly installer workflow](.github/workflows/nightly.yml). It publishes a GitHub prerelease with the installer, update metadata, and blockmap. See the [agent workflow](AGENTS.md#git) for local installation and release verification.

While the app is under development, promote every change from `nightly` to `master` by pull request with the user's explicit approval. See the [branch policy](AGENTS.md#git).

Promote changes from `nightly` to `stable` by pull request. On `stable`, `bun run release` creates the version commit and an annotated `v<version>` tag and builds from that commit. Pushing that explicit tag from the filtered publication clone starts the [stable installer workflow](.github/workflows/release.yml).

Protect `v*` tags and require reviewer approval for a `release` environment. That environment needs `ZK4500_INTEROP_BUNDLE_B64`, `WINDOWS_CODE_SIGNING_CERTIFICATE`, and `WINDOWS_CODE_SIGNING_PASSWORD` secrets. The first is a base64 ZIP with the licensed scanner automation assembly (`Interop.ZKFPEngXControl.dll`); the certificate secret is the Authenticode certificate accepted by electron-builder. Keep those vendor files and signing material out of Git. The workflow uses the built-in `GITHUB_TOKEN` to publish the release.

Installed builds use the update track selected in Settings. Select **Check for updates** in the navigation, then **Download update** and **Restart to update** when an update is available. Restarting keeps the existing app identity, `%APPDATA%\attendance-service` profile, and fingerprint folder. Development builds hide the update control.

Only one app and one scanner process may own the device. Close capture normally before scanner diagnostics or prerequisite changes. Force-killing `zk4500.exe` can lock the USB driver. See [AGENTS.md](AGENTS.md) and [scanner/AGENTS.md](scanner/AGENTS.md) for the capture contract.

## Prepare a public source copy

Install `git-filter-repo` with `python -m pip install --user git-filter-repo==2.47.0`, then run:

```powershell
.\scripts\prepare-publication.ps1 -Destination 'D:\publication\attendance-app'
```

The script creates a separate, branch-only clone and removes the unverified interop DLLs throughout its history. It excludes internal checkpoint refs and checks for common secret signatures. The destination must not already exist. It does not rewrite this working repository or push anything. Publish that verified copy using ordinary branch pushes, not a mirror push. A pattern scan cannot guarantee that every possible secret is absent.

## License

The app's own source is under the [MIT license](LICENSE). Font licenses are in `src/renderer/fonts/OFL-*.txt`. Third-party dependencies, SDK components, and locally supplied scanner wrappers retain their own terms. MIT does not grant permission to redistribute vendor software.

## Previous installer security issue

A packaging check found a service-account key in the previous local release app. The old installer and unpacked app were moved to `release/quarantine/`. Do not distribute those artifacts. New packaging uses an allowlist and an `afterPack` check that rejects unexpected root files and credential-shaped JSON.

If an old installer was shared, or sharing is uncertain, create a replacement key in Google Cloud, update the private local key configuration, verify access, and revoke the old key. Removing the key from a new build does not invalidate old copies. See [Google's service-account key guidance](https://cloud.google.com/iam/docs/best-practices-for-managing-service-account-keys).
