import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { expect } from "../e2e/fixtures/app.mjs";

export const round = (value) => Number(value.toFixed(2));

export async function resources(app) {
  return app.electron.evaluate(({ app }) => app.getAppMetrics().map(({ pid, type, creationTime, cpu, memory }) => ({
    pid, type, creationTime, cpuSeconds: cpu.cumulativeCPUUsage,
    workingSetKiB: memory.workingSetSize, privateKiB: memory.privateBytes,
  })));
}

export function cpuMs(before, after, type) {
  const key = ({ pid, creationTime }) => pid + ":" + creationTime;
  const first = new Map(before.filter((entry) => !type || type === entry.type).map((entry) => [key(entry), entry]));
  const last = after.filter((entry) => !type || type === entry.type);
  expect(last).toHaveLength(first.size);
  expect(last.length).toBeGreaterThan(0);
  return round(last.reduce((sum, entry) => {
    const prior = first.get(key(entry));
    expect(prior).toBeDefined();
    expect(entry.cpuSeconds).toBeGreaterThanOrEqual(prior.cpuSeconds);
    return sum + (entry.cpuSeconds - prior.cpuSeconds) * 1000;
  }, 0));
}

export async function processIo(processes) {
  const filter = processes.map(({ pid }) => `IDProcess = ${Number(pid)}`).join(" OR ");
  const { stdout } = await promisify(execFile)("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
    `ConvertTo-Json -Compress -InputObject @(Get-CimInstance Win32_PerfRawData_PerfProc_Process -Filter '${filter}' | Select-Object IDProcess,IOReadBytesPersec,IOWriteBytesPersec)`,
  ], { windowsHide: true, timeout: 15_000 });
  const counters = JSON.parse(stdout);
  expect(counters.map(row => row.IDProcess).sort()).toEqual(processes.map(({ pid }) => pid).sort());
  return counters;
}

export function ioKiB(counters, direction) {
  const field = direction === "read" ? "IOReadBytesPersec" : "IOWriteBytesPersec";
  return counters.reduce((total, item) => total + Number(item[field]), 0) / 1024;
}
