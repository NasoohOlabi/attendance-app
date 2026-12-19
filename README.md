# Masjid Attendance

Windows app for recording mosque attendance with a ZK4500 fingerprint reader. Sign in with Ashbal in your browser, then record and review attendance in English or Arabic. The app saves attendance locally and automatically syncs course check-ins to Ashbal. Linked fingerprint templates can be backed up to Google Sheets.

<a href="https://zkteco.systems/en/product/zk4500/"><img src="https://zkteco.systems/wp-content/uploads/2018/12/7761b71e68ccfb5eadf7a0559b7a80b0.png" alt="ZKTeco ZK4500 USB fingerprint reader" width="280"></a>

See [Contributing](CONTRIBUTING.md) for the pull request workflow and [Development](docs/development.md) for UI design and parallel testing.

## Set up development

On the Windows machine where you use Masjid Attendance, install Node.js 22.12 or later and Bun 1.4. From the repository, run:

```powershell
bun install --frozen-lockfile
bun run setup:hooks
bun dev
```

Use the latest installed Masjid Attendance build from `master` for live work. Use `bun dev` for source debugging. It closes the installed app and waits for the scanner to release the device. Close the dev window when done and reopen Masjid Attendance from Start.

Install dependencies in each checkout and use [isolated Electron tests](docs/development.md#parallel-worktrees) when working in parallel. Use one live dev session for hardware testing.

The installed app and source-run app share the Windows profile, including language and font preferences and `%APPDATA%\attendance-service\attendance.config.json`. Under **Settings → Data environment**, choose **Local dev** to test with a separate Ashbal sign-in, roster, fingerprints, and attendance under `~/Masjid/dev/`. Local dev skips Google Sheets fingerprint backup. The selected environment persists across restarts.

The bundled scanner runs as a background worker and receives requests over a private pipe. The app creates no scanner UI. Development runs it through the same private-desktop launcher as the installed app. Keep the launcher, engine and runtime together when copying a scanner build. Otherwise it looks in `staging/scanner/` and then in the installed app's resources. To develop without an installed scanner or to test scanner source edits, install the .NET 9 SDK, the compatible ZK4500 driver and the registered x86 Biokey ActiveX SDK. Supply the authorized `Interop.ZKFPEngXControl.dll` in `scanner/`, then run `node scripts/scanner-release.mjs` with both apps closed. To select that build for a dev session, set `$env:ZK4500_CLI = (Resolve-Path staging/scanner/zk4500.exe).Path` before running `bun dev`.

Never commit credentials, real roster data, fingerprint templates, or local configuration.

## Debug the installed app

From this checkout, use Node.js 22.12 or later under the Windows account that runs Masjid Attendance. The app can stay open. No dependency install is needed for these commands.

```powershell
node scripts/debug-production.mjs
node scripts/debug-production.mjs --date 2026-03-02 --json
```

The report always reads production data, even when Settings shows Local dev. It checks the installed executable version and saved settings, ignoring shell overrides. Account file presence does not confirm a valid sync grant. The tool never opens encrypted accounts, credentials or fingerprint files, starts the app or scanner, contacts Ashbal, or writes to the profile. Output excludes names, IDs, paths and raw errors.

- **Local present** counts the latest mark per account, course and local student for the selected Damascus date (today by default). If multiple account/course pairs contributed, the total can differ from a single course screen. Duplicate targets count extra present marks linked to the same Ashbal student in one course.
- **Check-ins and undos** show saved outcomes separately. `synced` and `unchanged` are server acknowledgments. For `ineligible`, check the student's course enrollment in Ashbal. `rejected` indicates a failed request without automatic replay. Older versions used `problem` for all three HTTP rejection codes. `resolving` awaits lookup, while `review` and `unlinked` may need a fingerprint link. These counts cannot establish the current server total.
- **Queued** counts operations across all dates. A mark can have multiple operations. **Today's log** counts warnings and errors in the last 256 KiB of the current machine-local day's app log, independent of `--date`.

Exit code 1 means the installation or attendance could not be read, or saved settings are damaged. Missing settings use production defaults. Invalid arguments return 2. A successful report returns 0 even if marks need attention.

## Use the app

Under **Settings → Data environment**, choose **Production** to connect to [Ashbal](https://youth.masjid-albouti.net) or **Local dev** to connect to the Ashbal Compose stack at `http://127.0.0.1:5173`. Production is the default. Upgrading from either Railway hostname keeps your profile, courses and pending attendance. Reconnect in the browser to resume sync with the new issuer. Local dev has its own sign-in, roster, fingerprints, and attendance.

Open **Settings → Sign in with Ashbal** and approve course access, attendance sync and student details together in your browser. This requires an Ashbal account with desktop attendance write access. If an earlier sign-in lacks permissions, select **Reconnect Ashbal** once using the same account. New approvals stay connected on this PC across restarts, browser sign-out and long offline periods. Windows encryption protects the saved account, rotating grant and recovery key. **Sign out** clears them locally and requests revocation when online. An older browser-bound approval, a password reset or withdrawn access can require approval again. See the [Ashbal desktop OAuth guide](https://github.com/NasoohOlabi/Ashbal/blob/main/docs/attendance-app-oauth.md).

**Attendance → Search students** searches this device's roster. Select a student to mark them present, or scan a linked finger. On an unknown scan, select the student to link the fingerprint and mark attendance on this device.

Attendance, fingerprint enrollment and linking search the same local Ashbal roster as you type. Sign in once online to cache the selected course. The encrypted snapshot refreshes on workspace changes, reconnect and focus, and remains available offline. Enrolled matches come first. Other active students appear below when you type. Ashbal inserts the father's name and, when needed, birth year to distinguish namesakes. Use ↑ and ↓ to move between matches and Enter to choose. Before the first download the local fingerprint list is available, with ambiguous names disabled.

Recording attendance requires an Ashbal course. The app keeps the selected course when available and otherwise selects the first course. Check the course picker before scanning. Check-ins are saved locally and sync automatically, including after a restart or lost connection. If an older sign-in needs attendance permission, the app opens Ashbal for approval when there are marks to send. It recovers today's missed course marks with their original times.

**Today** shows Ashbal's present total for the selected course and the local list for this device. The totals can differ when another station records attendance, staff correct marks or a local check-in needs attention. A dash means the server total is unavailable or still loading. **Not synced** counts local check-ins awaiting upload, review or correction.

Open **Settings → Ashbal account** to see queued changes for your account across all courses and dates. A check-in followed by an offline undo counts as two changes, even when Today is empty. Select **Retry sync** or press **Ctrl+R** in Settings to try again immediately. Automatic retries continue while the app is open. An empty queue can still leave rejected marks or unlinked fingerprints to review in Today. See the queue in [English](docs/attendance/offline-queue-en.png) or [Arabic](docs/attendance/offline-queue-ar.png).

If a row says **Check course enrollment in Ashbal**, open course attendance in Ashbal with Ctrl+O and check the student's membership. Use **Enroll and mark Present** only if appropriate. When the refreshed roster confirms enrollment, the desktop retries today's rejected check-in once with its original ID and time. The desktop cannot undo a mark created on the website.

See the Today panel with sample data in [English](docs/attendance/today-en.png) or [Arabic](docs/attendance/today-ar.png).

Existing Ashbal IDs and confirmed links take priority. For a legacy fingerprint, the app asks Ashbal to check the full name for that course. Automatic matching requires a unique exact name on both sides, allowing whitespace differences. If a match needs review, use **Fingerprints → Link to Ashbal**. Confirming the link retries today's mark without another scan. **Undo** reverses only this app's corresponding check-in if still active. Ashbal preserves existing marks and newer corrections.

Matched students show their WhatsApp number and available roster details from Ashbal. In **Fingerprints**, use **Link to Ashbal** for older fingerprints, then check in again to display the profile. Adding students still requires separate administrator approval.

Select the matched student's name to open their Ashbal information in your default browser. The button next to the course selector opens that course's attendance.

The Dashboard reads attendance totals from Ashbal for the selected course. It refreshes when queued changes reach Ashbal, when the connection resumes, and when Ashbal reports a workspace change. **Reports in Ashbal** opens that course's Summary with the website's exports. **Local attendance** shows the selected course's records on this device. **Before course sync** shows older records without a course when available. Neither history view changes where scans are recorded.

**Fingerprints** shows scanner photos from new enrollments. Click a thumbnail to view the saved photos. Earlier templates without a photo show an illustrated tile. Photos stay in the local fingerprint folder. Deleting a student's fingerprints or clearing all fingerprints removes the corresponding photos. Existing Sheets backup rows are retained.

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

Merge changes and the release version into `master` by pull request. Create an annotated `v<version>` tag on that merged commit, then push the explicit tag from the filtered publication clone. The [installer workflow](.github/workflows/release.yml) builds the installer and publishes the draft once the GitHub asset digests match the verified files.

Protect `v*` tags and require reviewer approval for the `release` environment. The workflow reads `ZK4500_INTEROP_BUNDLE_B64`, a base64 ZIP with the licensed scanner automation assembly (`Interop.ZKFPEngXControl.dll`), and publishes using GitHub's built-in `GITHUB_TOKEN`. Keep the vendor files out of Git.

The installed app checks shortly after launch, every 15 minutes, and on focus or wake when a check is due. You can also select **Check for updates**. Updates download in the background and interrupted downloads retry automatically. When the download is ready, select **Install & Restart** in the sidebar. The app closes the scanner, installs the update silently and relaunches. Closing the app normally skips installation. Both data environments use the same update feed.

The Windows updater downloads changed byte ranges and reuses the rest from the cached installer. Releases store the app archive in a form that lets small source changes reuse more blocks. The first update across the packaging change can download more data. Keep earlier release blockmaps available. If the cache or blockmap is missing or the reconstructed installer fails verification, the updater downloads the full installer.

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
