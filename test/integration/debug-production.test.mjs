import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { formatReport, productionReport } from "../../scripts/debug-production.mjs";
import { appLogFile } from "../../src/log.mjs";

const now = new Date("2026-03-01T21:15:00Z");
const mark = {
  owner: "private-owner", courseId: "private-course", studentId: "private-student",
  studentName: "private-name", kind: "present", at: now.toISOString(), ashbalSync: "synced",
  ashbalCheckIn: { studentId: "private-target" },
};

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), "attendance-diagnostics-"));
  t.after(() => rmSync(home, { force: true, recursive: true }));
  const profile = join(home, "attendance-service");
  const config = join(home, "Masjid", "v1", "config");
  for (const dir of [profile, config, join(home, "Masjid", "logs")]) mkdirSync(dir, { recursive: true });
  return {
    settings: join(profile, "attendance.config.json"),
    account: join(config, "ashbal-account.enc"),
    attendance: join(config, "local-attendance.json"),
    log: appLogFile(now, home),
    report: date => productionReport({ home, appData: home, localAppData: home, now, date }),
    cli: (...args) => spawnSync(process.execPath, ["scripts/debug-production.mjs", ...args], {
      env: { ...process.env, HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home },
      encoding: "utf8",
    }),
  };
}

function checkRedaction(report) {
  assert.doesNotMatch(JSON.stringify(report), /private-/);
  assert.doesNotMatch(formatReport(report), /private-/);
}

test("summarizes production by Damascus day and account/course, including undos and older queues", t => {
  const f = fixture(t);
  const rows = [
    { ...mark, at: "2026-03-01T20:59:59Z", ashbalSync: "pending", ashbalQueue: [{ id: "private-id" }] },
    mark,
    { ...mark, studentId: "private-alias", ashbalSync: "unchanged" },
    { ...mark, courseId: "private-other", ashbalSync: "problem", reason: "private-text" },
    { ...mark, owner: "private-other", ashbalSync: "review", ashbalCheckIn: undefined },
    { ...mark, studentId: "private-undo" },
    { ...mark, studentId: "private-undo", kind: "absent", ashbalSync: "pending",
      ashbalQueue: [{ id: "private-op" }, { undoOf: "private-op" }] },
    { ...mark, studentId: "private-extra", ashbalSync: "private-unknown", ashbalCheckIn: undefined },
  ];
  writeFileSync(f.attendance, JSON.stringify(rows));
  writeFileSync(f.account, "private-encrypted");
  writeFileSync(f.settings, JSON.stringify({
    localEnvironment: "dev", logSpreadsheetId: "private-id", fingerprintSheetGid: 0,
    serviceAccountJson: "private-credentials", zk4500Cli: "private-path",
  }));
  const report = f.report();
  assert.equal(report.date, "2026-03-02");
  assert.deepEqual(report.settings, { state: "ok", environment: "dev", backupDestinationConfigured: true });
  assert.equal(report.productionAccountFile, "ok");
  const { present, checkIns, undos, duplicateTargets, queuedAllDates, accountCoursePairs } = report.production;
  assert.equal(present, 5);
  assert.equal(accountCoursePairs, 3);
  assert.equal(duplicateTargets, 1);
  assert.deepEqual(checkIns, {
    synced: 1, unchanged: 1, pending: 0, resolving: 0, review: 1, unlinked: 0, problem: 1,
    ineligible: 0, rejected: 0, unset: 0, unknown: 1,
  });
  assert.equal(undos.pending, 1);
  assert.deepEqual(queuedAllDates, { checkIns: 2, undos: 1 });
  assert.match(formatReport(report), /Specific reason unavailable/);
  checkRedaction(report);
  assert.equal(readFileSync(f.attendance, "utf8"), JSON.stringify(rows));
  assert.equal(readFileSync(f.account, "utf8"), "private-encrypted");
  writeFileSync(f.attendance, JSON.stringify([
    ...rows, { ...mark, ashbalSync: "ineligible" },
    { ...mark, studentId: "private-undo", kind: "absent", ashbalSync: "rejected" },
  ]));
  const updated = f.report();
  assert.equal(updated.production.checkIns.ineligible, 1);
  assert.equal(updated.production.undos.rejected, 1);
  assert.match(formatReport(updated), /check course enrollment/);
  checkRedaction(updated);
  const result = f.cli("--json", "--date", "2026-03-01");
  assert.equal(result.status, 1); // No installed executable in the isolated profile.
  assert.equal(result.stderr, "");
  assert.equal(JSON.parse(result.stdout).production.checkIns.pending, 1);
  assert.doesNotMatch(result.stdout, /private-/);
});

test("distinguishes missing and damaged files without echoing parser errors or log lines", t => {
  const f = fixture(t);
  const missing = f.report();
  assert.equal(missing.settings.environment, "prod");
  assert.equal(missing.production.state, "missing");
  assert.equal(missing.logToday.state, "missing");
  writeFileSync(f.settings, "private-invalid");
  writeFileSync(f.attendance, "private-invalid");
  const stamp = "2026-03-01 21:15:00 ";
  writeFileSync(f.log, [
    stamp + "error private-" + "x".repeat(262144),
    stamp + "warn private-warning",
    stamp + "error Could not save Ashbal sync progress. private-error",
    stamp + "error Fingerprint backup is waiting to sync. private-message",
    stamp + "error renderer private-url",
  ].join("\n"));
  const report = f.report();
  assert.equal(report.settings.state, "invalid");
  assert.equal(report.production.state, "invalid");
  assert.deepEqual(report.logToday, {
    state: "ok", truncated: true, warnings: 1, errors: 3, syncSaveErrors: 1, backupErrors: 1, rendererErrors: 1,
  });
  checkRedaction(report);
  for (const bad of [{}, [null], [{ ...mark, at: "private-invalid" }], [{ ...mark, ashbalQueue: {} }]]) {
    writeFileSync(f.attendance, JSON.stringify(bad));
    assert.equal(f.report().production.state, "invalid");
  }
});

test("rejects invalid dates and unknown switches without reflecting the arguments", t => {
  const f = fixture(t);
  for (const args of [["--date", "2026-02-29"], ["--private-argument"], ["--date"]]) {
    const result = f.cli(...args);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /^Usage:/);
    assert.doesNotMatch(result.stderr, /private-/);
  }
  assert.equal(f.cli("--help").status, 0);
});
