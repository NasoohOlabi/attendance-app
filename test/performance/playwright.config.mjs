import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "attendance.spec.mjs",
  timeout: 120_000,
  expect: { timeout: 12_000 },
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  outputDir: process.env.ATTENDANCE_BENCHMARK_DIR + "/diagnostics",
});
