import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { createAttendanceStore, summarizeAttendance } from "../../src/attendance-storage.mjs";

test("attendance history counts corrections separately from today's clock times", () => {
  const beforeMidnight = "2026-10-12T20:59:00Z";
  const afterMidnight = "2026-10-12T21:03:00Z";
  const corrected = "2026-10-12T21:04:00Z";
  const records = [
    { owner: "current", studentId: "one", at: corrected, kind: "absent" },
    { owner: "current", studentId: "one", at: beforeMidnight, kind: "present" },
    { owner: "current", studentId: "one", at: afterMidnight, kind: "present" },
    { owner: "current", studentId: "two", at: afterMidnight, studentName: "Second", kind: "present" },
    { owner: "current", studentId: "bouty:3", studentName: "BOUTY:3", at: afterMidnight, kind: "present" },
    { owner: "other", studentId: "four", at: afterMidnight, kind: "present" },
  ];

  assert.deepEqual(summarizeAttendance(records, "current", new Date(corrected)), {
    present: [
      { studentId: "two", name: "Second", time: "00:03" },
      { studentId: "bouty:3", name: "", time: "00:03" },
    ],
    dashboard: [{ label: "12/10/2026", count: 1 }, { label: "13/10/2026", count: 2 }],
  });
});

test("new course marks keep their Ashbal operation through a retry and undo", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "attendance-checkin-"));
  try {
    const file = path.join(dir, "local-attendance.json");
    const student = { owner: "current", courseId: "course", studentId: "bouty:1", studentName: "Example" };
    const legacy = { ...student, at: "2026-12-10T19:00:00Z", kind: "present" };
    const at = "2026-12-10T21:03:00Z";
    const store = createAttendanceStore(file);
    await store.mark(legacy);
    assert.deepEqual(await store.pendingCheckIns("current"), []);
    await store.mark({ ...student, at, kind: "present" }, { checkInStudentId: "ashbal-student" });
    const reopened = createAttendanceStore(file);
    const [checkIn] = await reopened.pendingCheckIns("current");
    assert.deepEqual(checkIn, {
      id: checkIn.id, courseId: "course", studentId: "ashbal-student", date: "2026-12-11", at,
    });
    assert.deepEqual(await reopened.pendingCheckIns("other"), []);
    assert.equal(summarizeAttendance(await reopened.read(), "current", new Date(at)).present[0].ashbalSync, "pending");

    const undoAt = "2026-12-10T21:04:00Z";
    await reopened.mark({ ...student, at: undoAt, kind: "absent" }, { undoCheckIn: true });
    const [retry, undo] = await store.pendingCheckIns("current");
    assert.deepEqual(retry, checkIn);
    assert.deepEqual(undo, { ...checkIn, id: undo.id, at: undoAt, undoOf: checkIn.id });
    assert.notEqual(undo.id, checkIn.id);
    await store.settleCheckIn("current", checkIn.id, "synced");
    assert.deepEqual(await store.pendingCheckIns("current"), [undo]);
    await store.settleCheckIn("current", undo.id, "unchanged");
    assert.deepEqual(await store.pendingCheckIns("current"), []);
    assert.equal((await store.read())[1].ashbalSync, "unchanged");
    assert.deepEqual((await store.read())[0], legacy);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
