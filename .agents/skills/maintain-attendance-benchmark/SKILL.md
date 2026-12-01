---
name: maintain-attendance-benchmark
description: Update attendance benchmark scenarios, synthetic data and measurement coverage.
disable-model-invocation: true
---

# Maintain the attendance benchmark

1. Read the [benchmark runbook](../../../docs/benchmarks.md) and [development guide](../../../docs/development.md). Trace the changed workflow through the built app and its existing E2E scenarios. Identify the user action, observed result and failure mode to measure.
2. Extend the existing journey or fixture. Use deterministic synthetic inputs, assert both the visible result and relevant disk state, and keep service credentials and the physical scanner out of automated runs. Keep work performed by the benchmark controller outside the measurement interval where possible.
3. Run the affected correctness tests and one suite run within any agreed budget. Inspect the samples and gates. Record the workload and measurement scope in the runbook. Establish a new baseline when the protocol fingerprint changes.
