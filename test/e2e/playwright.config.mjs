import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.spec.mjs",
  timeout: 40_000,
  expect: { timeout: 10_000 },
  workers: 1,
  // CI splits individual cases across runners. Keep one worker per private desktop.
  fullyParallel: Boolean(process.env.CI),
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: [["list"], ["html", { open: "never", outputFolder: "../../playwright-report" }], ["./reporter.mjs"]],
  outputDir: "../../test-results",
});
