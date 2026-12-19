import { execFileSync } from "node:child_process";
import { closeSync, fstatSync, openSync, readFileSync, readSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { legacyUserDataPath, loadConfig } from "../src/config.mjs";
import { appLogFile } from "../src/log.mjs";

const usage = "Usage: node scripts/debug-production.mjs [--date YYYY-MM-DD] [--json]";
const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Damascus", year: "numeric", month: "2-digit", day: "2-digit" });
const statuses = ["synced", "unchanged", "pending", "resolving", "review", "unlinked", "problem", "ineligible", "rejected"];

function inspect(read) {
  try {
    return { state: "ok", ...read() };
  } catch (error) {
    // Parser exceptions, file names and subprocess diagnostics can contain personal data.
    return { state: error.code === "ENOENT" ? "missing" : error.code ? "unreadable" : "invalid" };
  }
}

function fileState(file) {
  return inspect(() => {
    const stat = statSync(file);
    if (!stat.isFile() || !stat.size) throw new Error();
  }).state;
}

function installation(localAppData) {
  const exe = join(localAppData, "Programs", "attendance-app", "Masjid Attendance.exe");
  const state = fileState(exe);
  if (state !== "ok") return { state };
  return inspect(() => {
    const version = execFileSync(join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"), [
      "-NoProfile", "-NonInteractive", "-Command",
      "(Get-Item -LiteralPath $env:MASJID_EXE -ErrorAction Stop).VersionInfo.ProductVersion",
    ], {
      env: { ...process.env, MASJID_EXE: exe }, encoding: "utf8", windowsHide: true,
      stdio: ["ignore", "pipe", "ignore"], timeout: 5000,
    }).trim();
    if (!/^\d{1,5}\.\d{1,5}\.\d{1,5}(?:\.\d{1,5})?$/.test(version)) throw new Error();
    return { version: version.replace(/^(\d+\.\d+\.\d+)\.0$/, "$1") };
  });
}

function settings(appData) {
  const cwd = legacyUserDataPath(appData);
  const state = fileState(join(cwd, "attendance.config.json"));
  if (state !== "ok") return state === "missing" ? { state, environment: "prod" } : { state };
  return inspect(() => {
    // Ignore shell overrides and never probe user-configured scanner paths.
    const config = loadConfig({ cwd, env: {}, exists: () => false });
    return {
      environment: config.localEnvironment,
      backupDestinationConfigured: Boolean(config.logSpreadsheetId && config.fingerprintSheetGid != null),
    };
  });
}

function statusCounts() {
  return { ...Object.fromEntries(statuses.map(key => [key, 0])), unset: 0, unknown: 0 };
}

function attendance(file, date) {
  const records = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(records)) throw new Error();
  const queuedAllDates = { checkIns: 0, undos: 0 };
  const latest = new Map();
  for (const row of records) {
    if (!["present", "absent"].includes(row?.kind) || typeof row.at !== "string" ||
        typeof row.studentId !== "string" || !row.studentId || !Array.isArray(row.ashbalQueue ?? [])) throw new Error();
    for (const operation of row.ashbalQueue ?? []) {
      if (operation.undoOf) queuedAllDates.undos++;
      else queuedAllDates.checkIns++;
    }
    if (day.format(new Date(row.at)) !== date) continue;
    const key = JSON.stringify([row.owner, row.courseId, row.studentId]);
    if (!latest.has(key) || latest.get(key).at <= row.at) latest.set(key, row);
  }

  const checkIns = statusCounts();
  const undos = statusCounts();
  const scopes = new Set();
  const targets = new Set();
  let present = 0;
  let duplicateTargets = 0;
  for (const row of latest.values()) {
    scopes.add(JSON.stringify([row.owner, row.courseId]));
    const counts = row.kind === "present" ? checkIns : undos;
    const status = row.ashbalSync;
    counts[statuses.includes(status) ? status : status == null ? "unset" : "unknown"]++;
    if (row.kind !== "present") continue;
    present++;
    const target = row.ashbalCheckIn?.studentId;
    if (!target || !row.courseId) continue;
    const key = JSON.stringify([row.courseId, target]);
    if (targets.has(key)) duplicateTargets++;
    targets.add(key);
  }
  return { accountCoursePairs: scopes.size, present, checkIns, undos, duplicateTargets, queuedAllDates };
}

function logHealth(file) {
  const fd = openSync(file, "r");
  try {
    const { size } = fstatSync(fd);
    const start = Math.max(0, size - 256 * 1024);
    const buffer = Buffer.alloc(size - start);
    const bytes = readSync(fd, buffer, 0, buffer.length, start);
    const lines = buffer.toString("utf8", 0, bytes).split("\n");
    if (start) lines.shift();
    const counts = { truncated: start > 0, warnings: 0, errors: 0, syncSaveErrors: 0, backupErrors: 0, rendererErrors: 0 };
    for (const line of lines) {
      const match = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d (warn|error) (.*)/.exec(line);
      if (!match) continue;
      if (match[1] === "warn") counts.warnings++;
      else {
        counts.errors++;
        if (match[2].startsWith("renderer ") || match[2].startsWith("window failed to load ")) counts.rendererErrors++;
        if (match[2].startsWith("Could not save Ashbal sync progress.")) counts.syncSaveErrors++;
        if (match[2].startsWith("Fingerprint backup is waiting to sync.")) counts.backupErrors++;
      }
    }
    return counts;
  } finally {
    closeSync(fd);
  }
}

export function productionReport({ home, appData, localAppData, now, date = day.format(now) }) {
  const dir = join(home, "Masjid", "v1", "config");
  return {
    installation: installation(localAppData),
    settings: settings(appData),
    productionAccountFile: fileState(join(dir, "ashbal-account.enc")),
    date,
    production: inspect(() => attendance(join(dir, "local-attendance.json"), date)),
    logToday: inspect(() => logHealth(appLogFile(now, home))),
  };
}

function formatCounts(counts) {
  return Object.entries(counts).filter(([, n]) => n).map(([key, n]) => `${key}=${n}`).join(" ") || "none";
}

export function formatReport(report) {
  const { installation, settings, productionAccountFile, date, production, logToday } = report;
  const lines = [
    `Installed version: ${installation.version ?? installation.state}`,
    `Settings: ${settings.state}  selected=${settings.environment ?? "unknown"}  backup destination=${settings.backupDestinationConfigured ?? "unknown"}`,
    `Production account file: ${productionAccountFile}`,
    `Production ${date} (Damascus, all accounts and courses): ${production.state}`,
  ];
  if (production.state === "ok") {
    const { present, accountCoursePairs, checkIns, undos, duplicateTargets, queuedAllDates } = production;
    lines.push(
      `  Local present=${present}  account/course pairs=${accountCoursePairs}  duplicate Ashbal targets=${duplicateTargets}`,
      `  Check-ins: ${formatCounts(checkIns)}`,
      `  Undos: ${formatCounts(undos)}`,
      `  Queued across all dates: ${formatCounts(queuedAllDates)}`,
    );
    if (checkIns.problem || undos.problem) lines.push("  problem = rejected by Ashbal. Specific reason unavailable.");
    if (checkIns.ineligible) lines.push("  ineligible = check course enrollment and student eligibility in Ashbal.");
    if (checkIns.rejected || undos.rejected) lines.push("  rejected = Ashbal rejected the request. No automatic replay.");
  }
  const { state, truncated, ...counts } = logToday;
  lines.push(`Today's log${truncated ? " (tail)" : ""}: ${state === "ok" ? `ok  ${formatCounts(counts)}` : state}`);
  return lines.join("\n");
}

function main(args) {
  if (args.length === 1 && args[0] === "--help") return console.log(usage);
  const json = args.includes("--json");
  if (json) args.splice(args.indexOf("--json"), 1);
  const date = args[1];
  if (args.length && (args.length !== 2 || args[0] !== "--date" || !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) {
    console.error(usage);
    process.exitCode = 2;
    return;
  }
  const { APPDATA, LOCALAPPDATA } = process.env;
  if (!APPDATA || !LOCALAPPDATA) {
    console.error("Run from the installed app's Windows user profile.");
    process.exitCode = 1;
    return;
  }
  const report = productionReport({ home: homedir(), appData: APPDATA, localAppData: LOCALAPPDATA, now: new Date(), date });
  console.log(json ? JSON.stringify(report) : formatReport(report));
  if (report.installation.state !== "ok" || report.production.state !== "ok" ||
      ["invalid", "unreadable"].includes(report.settings.state)) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
