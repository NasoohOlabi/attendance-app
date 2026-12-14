import { spawn } from "node:child_process";

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit", windowsHide: true });
    child.on("error", reject);
    child.on("exit", (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${args.join(" ")} exited with ${signal ?? code}.`));
    });
  });
}

await Promise.all([
  run(process.execPath, ["scripts/scanner-release.mjs"]),
  run("bun", ["run", "build"]),
]);
await run(process.execPath, ["node_modules/electron-builder/cli.js", "--win", "nsis", "--publish", "never"]);
await run(process.execPath, ["scripts/verify-update-artifacts.mjs"]);
