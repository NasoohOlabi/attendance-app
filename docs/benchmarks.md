# Windows desktop benchmark

Run from a PowerShell worktree with the locked Bun dependencies, Electron binary, Node and .NET 9 SDK installed. Use one job per worktree. Keep power mode, display, Windows appearance and background load stable across comparisons.

```powershell
bun install --frozen-lockfile
node node_modules/electron/install.js
bun run benchmark --label 01-baseline
bun run benchmark --label 02-candidate --baseline 01-baseline
```

Each run builds the current checkout and uses the real Electron main process, preload and renderer on a private Windows desktop. A fresh profile contains 960 synthetic students, 1,905 primary and numbered templates, and 1,800 historical marks. This is a large-roster stress workload. The scanner, Ashbal sign-in and Sheets use the E2E fixtures. Renderer requests outside the fixture are blocked. The first launch obtains a synthetic identity. Subsequent launches block Ashbal sign-in and initially fail Sheets requests. This exercises the service-outage path with loopback available. The final launches restore Sheets to check backup and deduplication.

A separate profile runs 120 queued Ashbal check-ins plus one manual check-in during the outage. The fixture commits one check-in and loses its response. Electron then restarts with all Ashbal requests blocked. Settings must show 121 queued changes and the disk queue must retain every original operation in order. The controller restores the synthetic server, including its record of the committed operation, before retry. Recovery must replay the queue exactly once, preserve the other course, settle every queued mark, and propagate an undo. The case checks both courses' dashboard totals and submits every desktop student form field. It then verifies the saved fingerprint and the student details returned by the profile endpoint.

## Results

Open `benchmark-results/<label>/manifest.json` for the status, checkout, build hash, protocol fingerprint and environment. `measurements.json` contains raw samples, passed checks, Windows settings and per-process snapshots. `summary.json` contains medians and, when requested, percentage reductions against the baseline. A failed run can leave partial diagnostics. Compare only passing runs. A protocol, dependency, machine, display or workload change requires a fresh baseline.

- **Launch and recovery.** Time to the fresh window, signed-in offline readiness, next scanner attempt after a timeout, and successful backup after relaunch. Relaunch timings start at launch and exclude shutdown.
- **Offline actions.** Time to search, mark attendance, handle a recognized scan, link an unknown fingerprint and open the dashboard. Search and manual marking have five samples each. The suite also checks disk persistence, dashboard counts and retained templates after an offline restart.
- **RAM and CPU.** Electron reports working set and private memory at idle and after five manual marks. Working sets can count shared pages more than once. Idle CPU reports the percentage of one core over four seconds and can exceed 100% across processes. The manual mark journey also reports Electron main-process CPU time. These process counters exclude the simulated scanner, its launcher and the Playwright runner.
- **Windows integration and accessibility.** The suite checks window geometry against the current display work area, records DPI and native theme settings, and exercises keyboard shortcuts, the confirmation dialog, reduced motion, forced colors and Arabic RTL persistence. It records whether the confirmation has an accessible name.

## Benchmark inventory

- **Startup and recovery.** `freshWindow_ms`, `offlineReady_ms`, `scannerRecovery_ms`, `backupAfterRelaunch_ms`, and `backupRelaunchMainCpu_ms`. The two backup metrics include relaunch and reading the local templates.
- **Attendance.** `offlineSearch_ms`, `offlineManualMark_ms`, `offlineScanMark_ms`, `offlineUndo_ms`, and `dashboard_ms`. Five manual searches and marks exercise the bilingual roster. Undo writes a correction and the restart verifies it on disk.
- **Fingerprint management.** `enrollmentPickerReady_ms`, `offlineEnroll_ms`, `fingerprintInventoryOpen_ms`, `fingerprintInventorySearch_ms`, and `fingerprintDelete_ms`. Enrollment waits for the full initial chooser and verifies sample counts. Inventory search has three samples. Delete verifies the two selected files disappear and another student's sample remains.
- **Process resources.** `idleElectronCpu_corePercent`, `idleElectron_workingSetKiB`, `idleElectron_privateKiB`, `offlineMarkJourneyMainCpu_ms`, `afterMarksElectron_workingSetKiB`, and `afterMarksElectron_privateKiB`.
- **Window and tabs.** `closeWindowAndExit_ms` includes releasing the active scanner. The four `clickTo…Commit_ms` metrics use three samples each and time the renderer from click dispatch to the selected screen's DOM commit.
- **Ashbal.** `offlineQueueOpen_ms` measures opening Settings through the visible queue count after offline relaunch. `checkInBacklogRecovery_ms` measures Ctrl+R through the visible zero count. Relaunch, fixture restoration, disk reads by the controller and final server checks are outside these intervals. `checkInBacklogMainCpu_ms`, `onlineUndo_ms`, `onlineDashboard_ms`, and `onlineStudentCreateAndEnroll_ms` use synthetic service responses. The raw counters are in `ashbal.json`. Use a fresh baseline for this restart and retry protocol.
- **Storage and I/O.** `builtApp_KiB` sizes the compiled app output. `profileFootprint_KiB` sizes the synthetic user and Electron profile directories after normal close. The Windows raw process counters cover cumulative read and write transfers on the final offline launch and transfers during backlog recovery, including cached transfers and other process I/O.

Wall times include Playwright control and observation overhead. Read the raw samples and corroborate a large timing change with CPU, disk receipts or a repeat if the readings are noisy. Passing checks prove the exercised behavior on this Windows setup. For release compatibility, make a manual pass on the supported Windows versions with the packaged installer, a physical ZK4500, network disconnected, and native display scaling, contrast themes and Narrator enabled. First-time Ashbal sign-in and creating a new student in Ashbal require that service.

## Optimization campaign

Reserve sequential labels and count each suite attempt, including the baseline and failures, against the agreed limit. Keep the fixtures, thresholds and instrumentation fixed during the experiment. Record the hypothesis and commit or working tree change for each candidate. A reduction is `(baseline - candidate) / baseline`; zero baselines have no percentage. Check the correctness gates and raw samples before crediting a result. Stop once a credible target is reached or the budget is spent.

The app uses software compositing on Windows. The December 2026 runs showed lower private memory and profile size with software compositing. Accelerated compositing used less idle CPU in the same workload.

Use [benchmark-attendance](../.agents/skills/benchmark-attendance/SKILL.md) to run the suite and [maintain-attendance-benchmark](../.agents/skills/maintain-attendance-benchmark/SKILL.md) to update it.
