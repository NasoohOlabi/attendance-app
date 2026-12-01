---
name: benchmark-attendance
description: Run the Windows attendance benchmark and compare it with a saved baseline.
disable-model-invocation: true
---

# Benchmark attendance

1. Read the [benchmark runbook](../../../docs/benchmarks.md). Check the requested checkout, installed tooling and run budget. Choose a unique label and keep previous results.
2. Run `bun run benchmark --label <label>` in PowerShell. Add `--baseline <label>` for a comparison.
3. Read the manifest, summary and raw samples. Link the results and report the run count, strongest measured change, correctness status and coverage limits. For a failed run, inspect its first failed stage and preserve its diagnostics.
