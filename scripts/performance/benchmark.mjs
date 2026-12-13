import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: {
  label: { type: "string" },
  baseline: { type: "string" },
  help: { type: "boolean" },
} });
if (values.help) {
  console.log("bun run benchmark --label <unique-label> [--baseline <completed-label>]");
  process.exit(0);
}
if (!values.label || [values.label, values.baseline].some((label) => label && !/^[a-z0-9][a-z0-9-]{0,62}$/.test(label))) {
  throw new Error("Provide labels with 1 to 63 lowercase letters, digits or hyphens, beginning with a letter or digit.");
}
if (process.platform !== "win32") throw new Error("The attendance benchmark requires Windows.");

const results = path.resolve("benchmark-results");
const runDir = path.join(results, values.label);
const baselineDir = values.baseline && path.join(results, values.baseline);

function writeJson(file, data) {
  writeFileSync(path.join(runDir, file), JSON.stringify(data, null, 2) + "\n");
}

function run(command, args, env = process.env) {
  const result = spawnSync(command, args, { stdio: "inherit", windowsHide: true, env });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} exited with ${result.status ?? result.signal}.`);
}

function git(...args) {
  const result = spawnSync("git", args, { encoding: "utf8", windowsHide: true });
  if (result.status !== 0) throw new Error("Could not read the Git checkout.");
  return result.stdout.trim();
}

function filesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isFile()) return [file];
    return entry.isDirectory() && !["bin", "obj"].includes(entry.name) ? filesUnder(file) : [];
  });
}

function fingerprint(files) {
  const hash = createHash("sha256");
  let bytes = 0;
  for (const file of files.sort()) {
    const body = readFileSync(file);
    hash.update(JSON.stringify([file.replaceAll(path.sep, "/"), body.length])).update(body);
    bytes += body.length;
  }
  return { sha256: hash.digest("hex"), bytes };
}

function median(samples) {
  if (!samples.length || samples.some((sample) => !Number.isFinite(sample) || sample < 0)) {
    throw new Error("Invalid benchmark samples.");
  }
  const sorted = [...samples].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}

function readResult(dir, name) {
  return JSON.parse(readFileSync(path.join(dir, name), "utf8"));
}

const manifest = {
  schema: 1,
  label: values.label,
  baseline: values.baseline,
  startedAt: new Date().toISOString(),
  status: "preparing",
  commit: git("rev-parse", "HEAD"),
  dirty: Boolean(git("status", "--porcelain")),
  environment: {
    machine: createHash("sha256").update(os.hostname()).digest("hex"),
    os: os.version(), release: os.release(), arch: os.arch(),
    cpu: os.cpus()[0].model, logicalCpus: os.cpus().length, ramBytes: os.totalmem(),
    node: process.version,
    electron: readResult("node_modules/electron", "package.json").version,
    playwright: readResult("node_modules/@playwright/test", "package.json").version,
  },
  protocol: fingerprint([
    ...filesUnder("scripts/performance").filter((file) => file.endsWith(".mjs")),
    ...filesUnder("test/performance"),
    ...filesUnder("test/e2e/fixtures"),
    "test/e2e/entry.mjs", "scripts/test-scanner-build.mjs", "scanner/host/ScannerHost.cs", "bun.lock",
  ]).sha256,
};

const baseline = baselineDir && readResult(baselineDir, "manifest.json");
if (baseline && (baseline.status !== "passed" || baseline.schema !== manifest.schema ||
    baseline.protocol !== manifest.protocol || JSON.stringify(baseline.environment) !== JSON.stringify(manifest.environment))) {
  throw new Error("Use a passing baseline with the same protocol and environment.");
}

mkdirSync(results, { recursive: true });
mkdirSync(runDir);
writeJson("manifest.json", manifest);

try {
  run("bun", ["run", "build"]);
  run(process.execPath, ["scripts/test-scanner-build.mjs"]);
  manifest.build = fingerprint(filesUnder("out"));
  manifest.status = "measuring";
  writeJson("manifest.json", manifest);
  run(path.resolve("node_modules/.cache/attendance-test-scanner/zk4500-host.exe"), [
    "node_modules/@playwright/test/cli.js", "test", "--config", "test/performance/playwright.config.mjs",
  ], { ...process.env, MASJID_SCANNER_TARGET: process.execPath, ATTENDANCE_BENCHMARK_DIR: runDir });

  const current = readResult(runDir, "measurements.json");
  const ashbal = readResult(runDir, "ashbal.json");
  Object.assign(current.metrics, ashbal.metrics, { builtApp_KiB: [manifest.build.bytes / 1024] });
  Object.assign(current.workload, { ashbalBacklog: ashbal.backlog });
  current.checks.push(...ashbal.checks);
  writeJson("measurements.json", current);
  const prior = baselineDir && readResult(baselineDir, "measurements.json");
  if (prior) {
    for (const key of ["workload", "desktop", "checks"]) {
      if (JSON.stringify(prior[key]) !== JSON.stringify(current[key])) {
        throw new Error(`The ${key} differs from the baseline.`);
      }
    }
  }
  const summary = Object.fromEntries(Object.entries(current.metrics).map(([name, samples]) => {
    const value = median(samples);
    const previous = prior ? median(prior.metrics[name]) : null;
    const reductionPercent = previous > 0 ? 100 * (1 - value / previous) : null;
    return [name, { value, previous, reductionPercent }];
  }));
  writeJson("summary.json", summary);
  for (const [name, { value, previous, reductionPercent }] of Object.entries(summary)) {
    const comparison = previous === null ? "" : ` (baseline ${previous}, reduction ${reductionPercent?.toFixed(1) ?? "n/a"}%)`;
    console.log(`${name}: ${value}${comparison}`);
  }
  manifest.status = "passed";
} catch (error) {
  manifest.error = error.message;
  manifest.failedStage = manifest.status;
  manifest.status = "failed";
  console.error(error.message);
  process.exitCode = 1;
} finally {
  manifest.finishedAt = new Date().toISOString();
  writeJson("manifest.json", manifest);
  console.log(runDir);
}
