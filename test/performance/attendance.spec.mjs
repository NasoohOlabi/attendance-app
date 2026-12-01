import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { test, expect } from "../e2e/fixtures/app.mjs";

const clock = "2026-10-12T13:55:03.000Z";
const owner = createHash("sha256").update(JSON.stringify([
  "https://ashbal.up.railway.app/api/auth", "test-account",
])).digest("hex");
const roster = Array.from({ length: 240 }, (_, index) => {
  const number = String(index + 1).padStart(3, "0");
  return {
    studentId: "bouty:" + (index + 1),
    studentName: (index % 2 ? "طالب تجريبي " : "Sample Student ") + number,
    ...(index === 0 ? { templateFile: "s-legacy-sample.txt", capturedAt: clock } : {}),
  };
});
const attendance = Array.from({ length: 30 }, (_, day) =>
  roster.slice(0, 60).map(({ studentId, studentName }) => ({
    owner, studentId, studentName, kind: "present",
    at: new Date(Date.parse(clock) - (30 - day) * 86_400_000).toISOString(),
  }))).flat();

test.use({
  fixtureOptions: {
    clock, trace: false, sheetsOffline: true,
    config: { fingerprintSheetGid: 3, syncIntervalSeconds: 60 },
    seed: {
      students: Object.fromEntries(roster.map((student) => [student.studentId, student])),
      attendance,
      templates: { "s-legacy-sample.txt": "synthetic-benchmark-primary" },
    },
  },
});

const round = (value) => Number(value.toFixed(2));
const metrics = {};
const checks = [];
const snapshots = {};
const accessibility = {};

async function measure(name, action) {
  const start = performance.now();
  await action();
  const elapsed = round(performance.now() - start);
  (metrics[name] ??= []).push(elapsed);
}

async function check(name, action) {
  await test.step(name, action);
  checks.push(name);
}

async function resources(app) {
  return app.electron.evaluate(({ app }) => app.getAppMetrics().map(({ pid, type, creationTime, cpu, memory }) => ({
    pid, type, creationTime, cpuSeconds: cpu.cumulativeCPUUsage,
    workingSetKiB: memory.workingSetSize, privateKiB: memory.privateBytes,
  })));
}

function cpuMs(before, after, type) {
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

function memory(name, processes) {
  for (const field of ["workingSetKiB", "privateKiB"]) {
    expect(processes.length).toBeGreaterThan(0);
    for (const entry of processes) expect(entry[field]).toBeGreaterThanOrEqual(0);
    metrics[name + "_" + field] = [processes.reduce((sum, entry) => sum + entry[field], 0)];
  }
}

test("attendance desktop benchmark", async ({ app }) => {
  metrics.freshWindow_ms = [round(app.windowReadyMs)];
  let page = app.page;
  await check("Fresh signed-in window and scanner ready", async () => {
    await app.ready();
    await expect(page.locator("#place")).toHaveAttribute("data-cue", "now");
    expect((await app.state()).dashboard).toHaveLength(14);
    await expect.poll(() => app.sheets.requests.length).toBeGreaterThan(0);
  });

  // Ashbal is unavailable from this launch onward. Sheets continues to fail independently.
  await app.restart({ ashbalOffline: true });
  page = app.page;
  await check("Saved sign-in and attendance load with Ashbal and Sheets unavailable", async () => {
    await app.ready();
    await expect(page.locator("#place")).toHaveAttribute("data-cue", "now");
    metrics.offlineReady_ms = [round(app.elapsedSinceLaunchMs)];
    const state = await app.state();
    expect(state.ashbal.name).toBe("Ashbal Example");
    expect(state.dashboard).toEqual(expect.arrayContaining([{ label: "11/10/2026", count: 60 }]));
  });

  const desktop = await app.electron.evaluate(({ BrowserWindow, screen, nativeTheme }) => {
    const window = BrowserWindow.getAllWindows()[0];
    const { workAreaSize, scaleFactor } = screen.getPrimaryDisplay();
    return {
      size: window.getSize(), minimum: window.getMinimumSize(), workAreaSize, scaleFactor,
      themeSource: nativeTheme.themeSource, darkColors: nativeTheme.shouldUseDarkColors,
      highContrast: nativeTheme.shouldUseHighContrastColors,
    };
  });

  await check("Windows work area, minimum size and accessibility preferences", async () => {
    expect(desktop.minimum).toEqual([900, 680]);
    expect(desktop.size[0]).toBeGreaterThanOrEqual(Math.min(1120, desktop.workAreaSize.width));
    expect(desktop.size[0]).toBeLessThanOrEqual(Math.max(900, Math.min(1120, desktop.workAreaSize.width)) + 4);
    expect(desktop.size[1]).toBeGreaterThanOrEqual(Math.min(800, desktop.workAreaSize.height));
    expect(desktop.size[1]).toBeLessThanOrEqual(Math.max(680, Math.min(800, desktop.workAreaSize.height)) + 4);
    await page.emulateMedia({ reducedMotion: "reduce", forcedColors: "active" });
    const cue = await page.locator("#place .digit").evaluate((digit) => ({
      animation: getComputedStyle(digit).animationName,
      forcedColors: matchMedia("(forced-colors: active)").matches,
    }));
    expect(cue).toEqual({ animation: "none", forcedColors: true });
    await page.keyboard.press("Control+,");
    await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#ready")).toBeVisible();
    await page.emulateMedia({ reducedMotion: null, forcedColors: null });
    await expect(page.locator("#place")).toHaveAttribute("data-cue", "now");
  });

  await delay(1000);
  snapshots.idleStart = await resources(app);
  const idleStart = performance.now();
  await delay(4000);
  snapshots.idleEnd = await resources(app);
  const idleElapsed = performance.now() - idleStart;
  metrics.idleElectronCpu_corePercent = [round(100 * cpuMs(snapshots.idleStart, snapshots.idleEnd) / idleElapsed)];
  memory("idleElectron", snapshots.idleEnd);

  await check("Offline roster search and manual marks reach the Today list", async () => {
    const markStart = await resources(app);
    for (const [index, student] of roster.slice(1, 6).entries()) {
      await page.keyboard.press("Control+f");
      const search = page.locator("#manual-search");
      await expect(search).toBeFocused();
      await measure("offlineSearch_ms", async () => {
        await search.fill(student.studentName);
        await search.press("Enter");
        await expect(page.locator("#manual-list").getByRole("button", { name: student.studentName })).toBeVisible();
      });
      await page.locator("#manual-list").getByRole("button", { name: student.studentName }).click();
      const confirmation = page.getByRole("alertdialog");
      await expect(confirmation).toBeVisible();
      await expect(confirmation.getByRole("heading", { name: "Student details" })).toBeVisible();
      accessibility.confirmationHasAccessibleName =
        await page.getByRole("alertdialog", { name: "Student details" }).count() === 1;
      await measure("offlineManualMark_ms", async () => {
        await confirmation.getByRole("button", { name: "Mark present" }).press("Enter");
        await expect(page.locator("#today-count")).toHaveText(String(index + 1));
      });
    }
    const markEnd = await resources(app);
    metrics.offlineMarkJourneyMainCpu_ms = [cpuMs(markStart, markEnd, "Browser")];
    snapshots.afterMarks = markEnd;
    memory("afterMarksElectron", markEnd);
  });

  await check("Offline scanner timeout recovers to a recognized attendance mark", async () => {
    const count = app.captures.length;
    app.enqueue({ exitCode: 2, events: [] });
    await expect.poll(() => app.captures.slice(count).some((item) => item.exitCode === 2)).toBe(true);
    const timeoutIndex = app.captures.findIndex((item, index) => index >= count && item.exitCode === 2);
    await measure("scannerRecovery_ms", async () => {
      await expect.poll(() => app.captures.slice(timeoutIndex + 1).some((item) => item.type === "started")).toBe(true);
      await expect(page.locator("#place")).toHaveAttribute("data-cue", "now");
    });
    await measure("offlineScanMark_ms", async () => {
      app.enqueue({ matchSid: "s-legacy-sample", score: 20 });
      await expect(page.locator("#last-name")).toHaveText(roster[0].studentName);
      await expect(page.locator("#today-count")).toHaveText("6");
    });
  });

  await check("Offline enrollment keeps the template and dashboard shows local history", async () => {
    app.enqueue({ template: "synthetic-benchmark-enrollment" });
    await expect(page.locator("#pending")).toBeVisible();
    const student = roster[6];
    await page.locator("#search").fill(student.studentName);
    const choice = page.locator("#list").getByRole("button", { name: student.studentName });
    await expect(choice).toBeVisible();
    await measure("offlineEnroll_ms", async () => {
      await choice.click();
      await expect(page.locator("#ready")).toBeVisible();
    });
    expect((await app.index()).students[student.studentId].templateFile).toBe("s-bouty-7.txt");
    expect(await readFile(path.join(app.prints, "templates/s-bouty-7.txt"), "utf8"))
      .toBe("synthetic-benchmark-enrollment");
    expect(app.sheets.grid("FingerPrints").rows).toHaveLength(1);
    await measure("dashboard_ms", async () => {
      await page.locator("#dashboard").click();
      await expect(page.locator(".trend-day")).toHaveCount(14);
      await expect(page.locator(".trend-day").last().locator("strong")).toHaveText("7");
    });
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+,");
    await page.locator("#lang-ar").click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  });

  await check("Offline relaunch retains Arabic layout, local marks and linked templates", async () => {
    await app.restart();
    page = app.page;
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("#today-count")).toHaveText("7");
    const records = JSON.parse(await readFile(path.join(app.home, "Masjid/v1/config/local-attendance.json"), "utf8"));
    expect(records).toHaveLength(attendance.length + 7);
    expect(records.slice(-7).map(({ studentId }) => studentId).sort())
      .toEqual(roster.slice(0, 7).map(({ studentId }) => studentId).sort());
    expect((await app.files()).sort()).toEqual(["s-bouty-7.txt", "s-legacy-sample.txt"]);
  });

  await check("Sheets backup recovers on relaunch and stays idempotent", async () => {
    app.sheets.offline = false;
    await app.restart();
    const backedUp = () => app.sheets.grid("FingerPrints").rows.slice(1).map((row) => row.slice(0, 2)).sort();
    const expected = [["bouty:1", "synthetic-benchmark-primary"], ["bouty:7", "synthetic-benchmark-enrollment"]];
    await expect.poll(backedUp).toEqual(expected);
    metrics.backupAfterRelaunch_ms = [round(app.elapsedSinceLaunchMs)];
    const before = app.sheets.requests.length;
    await app.restart();
    await expect.poll(() => app.sheets.requests.slice(before).some((request) => request.url.includes("/values/"))).toBe(true);
    expect(backedUp()).toEqual(expected);
  });

  await writeFile(path.join(process.env.ATTENDANCE_BENCHMARK_DIR, "measurements.json"), JSON.stringify({
    workload: { students: roster.length, historicalRecords: attendance.length, markIterations: 5, idleTargetMs: 4000 },
    checks, desktop, accessibility, metrics, snapshots,
  }, null, 2) + "\n");
});
