import assert from "node:assert/strict";
import test from "node:test";
import { summarizeAttendance } from "../../src/attendance-storage.mjs";

test("attendance history counts corrections separately from today's clock times", () => {
  const beforeMidnight = "2026-10-12T20:59:00Z";
  const afterMidnight = "2026-10-12T21:03:00Z";
  const corrected = "2026-10-12T21:04:00Z";
  const records = [
    { owner: "current", studentId: "one", at: corrected, kind: "absent" },
    { owner: "current", studentId: "one", at: beforeMidnight, kind: "present" },
    { owner: "current", studentId: "one", at: afterMidnight, kind: "present" },
    { owner: "current", studentId: "two", at: afterMidnight, studentName: "Second", kind: "present" },
    { owner: "current", studentId: "three", at: afterMidnight, kind: "present" },
    { owner: "other", studentId: "four", at: afterMidnight, kind: "present" },
  ];

  assert.deepEqual(summarizeAttendance(records, "current", new Date(corrected)), {
    present: [
      { studentId: "two", name: "Second", time: "00:03" },
      { studentId: "three", name: "three", time: "00:03" },
    ],
    dashboard: [{ label: "12/10/2026", count: 1 }, { label: "13/10/2026", count: 2 }],
  });
});
