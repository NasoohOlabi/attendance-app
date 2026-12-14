import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fullRun = process.argv.length === 2;
const env = { ...process.env };
delete env.ATTENDANCE_E2E_FULL;
if (fullRun) env.ATTENDANCE_E2E_FULL = "1";

function run(command, args, environment = env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: project, env: environment, stdio: "inherit", windowsHide: true });
    child.on("error", reject);
    child.on("exit", (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${args.join(" ")} exited with ${signal ?? code}.`));
    });
  });
}

await Promise.all([
  run("bun", ["run", "build"]),
  run(process.execPath, ["scripts/test-scanner-build.mjs"]),
]);
// Keep Playwright and its visible Electron windows off the user's input desktop.
// The scanner fixture build includes the same desktop launcher used by the app.
await run(path.join(project, "node_modules/.cache/attendance-test-scanner/zk4500-host.exe"), [
  "node_modules/@playwright/test/cli.js",
  "test",
  "--config",
  "test/e2e/playwright.config.mjs",
  ...process.argv.slice(2),
], { ...env, MASJID_SCANNER_TARGET: process.execPath });
