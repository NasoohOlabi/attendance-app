import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { checkInIdentity, createAttendanceStore, summarizeAttendance } from "../../src/attendance-storage.mjs";

test("legacy lookup needs a unique unchanged full name or an explicit link", () => {
  const mark = { studentId: "bouty:1", studentName: "حسن  علي" };
  const same = { ...mark, studentName: "حسن علي" };
  const duplicate = { ...same, studentId: "00 00 001" };
  assert.deepEqual(checkInIdentity(mark, [same]), { name: same.studentName });
  assert.deepEqual(checkInIdentity(mark, [same, duplicate]), {});
  assert.deepEqual(checkInIdentity(mark, [duplicate]), {});
  assert.deepEqual(checkInIdentity(mark, [{ ...mark, studentName: "حسن عليان" }]), {});
  assert.deepEqual(checkInIdentity({ ...mark, studentName: "حسن" }, [{ ...mark, studentName: "حسن" }]), {});
  const id = "259bf2c9-250f-4f2c-9e45-c7799af56bc8";
  assert.deepEqual(checkInIdentity(mark, [{ ...same, ashbalStudentId: id }, duplicate]), { id });
  assert.deepEqual(checkInIdentity({ ...mark, studentId: id }, []), { id });
});

test("recovery respects course, account, Damascus day, pending retries and an undo during lookup", async t => {
  const dir = await mkdtemp(path.join(tmpdir(), "attendance-recovery-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const store = createAttendanceStore(path.join(dir, "attendance.json"));
  const row = { owner: "owner", studentId: "bouty:9", courseId: "one", kind: "present", at: "2026-10-12T21:00:00Z" };
  const prior = { ...row, at: "2026-10-12T20:59:59Z" };
  const eligible = () => store.unresolvedCheckIns("owner", [{ id: "one" }], new Date(row.at));
  await store.mark({ ...row, owner: "other" });
  await store.mark({ ...row, courseId: undefined });
  await store.mark({ ...row, courseId: "two" });
  await store.mark(prior);
  await store.mark(row);
  assert.deepEqual(await eligible(), [row]);
  await store.mark({ ...row, kind: "absent" }, { undoCheckIn: true });
  assert.equal(await store.resolveCheckIn(row, "remote"), false);
  assert.deepEqual(await store.pendingCheckIns("owner"), []);
  await store.mark(prior, { needsAshbalLink: true });
  const [delayed] = await eligible();
  assert.equal(delayed.at, prior.at);
  assert.equal(await store.resolveCheckIn(delayed, "remote"), true);
  assert.equal(await store.resolveCheckIn(delayed, "remote"), false);
  assert.deepEqual(await eligible(), []);
  const [op] = await store.pendingCheckIns("owner");
  assert.equal(op.date, "2026-10-12");
  assert.equal(op.at, prior.at);
  await store.settleCheckIns("owner", new Map([[op.id, "unchanged"]]));
  assert.deepEqual(await eligible(), []);
});

test("enrollment recovery replays the original request once and only for today's eligible rejected marks", async t => {
  const dir = await mkdtemp(path.join(tmpdir(), "attendance-enrollment-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, "attendance.json");
  const store = createAttendanceStore(file);
  const at = "2026-10-12T21:00:00.000Z";
  const mark = { owner: "owner", courseId: "course", kind: "present", at, studentId: "bouty:1" };
  const roster = [{ studentId: "remote", enrolled: true }];
  const retry = () => store.retryEnrolledCheckIns("owner", "course", roster, new Date(at));
  for (const [changes, status] of [
    [{}, "problem"],
    [{ owner: "other" }, "problem"],
    [{ courseId: "other" }, "ineligible"],
    [{ at: "2026-10-12T20:59:59Z" }, "ineligible"],
    [{ studentId: "other" }, "rejected"],
    [{ studentId: "undo", kind: "absent" }, "problem"],
  ]) {
    await store.mark({ ...mark, ...changes }, { checkInStudentId: "remote" });
    const owner = changes.owner ?? mark.owner;
    const [operation] = await store.pendingCheckIns(owner);
    await store.settleCheckIns(owner, new Map([[operation.id, status]]));
  }
  const [original, ...unrelated] = await store.read();
  await store.retryEnrolledCheckIns("owner", "course", [{ studentId: "remote", enrolled: false }], new Date(at));
  assert.deepEqual(await store.pendingCheckIns("owner"), []);
  await retry();
  await retry();
  const id = original.ashbalCheckIn.id;
  assert.deepEqual(await createAttendanceStore(file).pendingCheckIns("owner"), [
    { id, courseId: "course", studentId: "remote", at, date: "2026-10-13" },
  ]);
  await store.settleCheckIns("owner", new Map([[id, "ineligible"]]));
  await retry();
  assert.deepEqual(await store.pendingCheckIns("owner"), []);
  assert.deepEqual((await store.read()).slice(1), unrelated);
});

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
    const other = { ...student, owner: "other" };
    await store.mark({ ...other, at, kind: "present" }, { checkInStudentId: "ashbal-student" });
    const [foreign] = await store.pendingCheckIns("other");
    const second = { ...student, studentId: "bouty:2" };
    await store.mark({ ...second, at, kind: "present" }, { checkInStudentId: "second-ashbal-student" });
    const [, , secondCheckIn] = await store.pendingCheckIns("current");
    await store.settleCheckIns("current", new Map([
      [checkIn.id, "synced"], [secondCheckIn.id, "synced"], [foreign.id, "problem"],
    ]));
    assert.deepEqual(await store.pendingCheckIns("current"), [undo]);
    assert.deepEqual(await store.pendingCheckIns("other"), [foreign]);
    assert.equal((await store.read())[1].ashbalSync, "pending");
    await store.settleCheckIns("current", new Map([[undo.id, "unchanged"]]));
    assert.deepEqual(await store.pendingCheckIns("current"), []);
    assert.equal((await store.read())[1].ashbalSync, "unchanged");
    assert.deepEqual((await store.read())[0], legacy);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("serialized settlement preserves offline undo and re-mark across restarts and owners", async t => {
  const dir = await mkdtemp(path.join(tmpdir(), "attendance-restart-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, "attendance.json");
  const open = () => createAttendanceStore(file);
  const mark = { owner: "one", courseId: "course", studentId: "local", kind: "present", at: "2026-12-10T10:00:00Z" };
  await open().mark(mark, { checkInStudentId: "remote" });
  await open().mark({ ...mark, owner: "two" }, { checkInStudentId: "remote" });
  const [first] = await open().pendingCheckIns("one");
  const [foreign] = await open().pendingCheckIns("two");
  await open().mark({ ...mark, kind: "absent", at: "2026-12-10T10:01:00Z" }, { undoCheckIn: true });
  const [, undo] = await open().pendingCheckIns("one");
  assert.equal(undo.undoOf, first.id);
  await open().settleCheckIns("one", new Map([[first.id, "synced"], [foreign.id, "synced"]]));
  assert.deepEqual(await open().pendingCheckIns("one"), [undo]);
  assert.deepEqual(await open().pendingCheckIns("two"), [foreign]);
  await open().mark({ ...mark, at: "2026-12-10T10:02:00Z" }, { checkInStudentId: "remote" });
  const [queuedUndo, again] = await open().pendingCheckIns("one");
  assert.deepEqual(queuedUndo, undo);
  assert.notEqual(again.id, first.id);
  await open().settleCheckIns("one", new Map([[undo.id, "synced"]]));
  assert.deepEqual(await open().pendingCheckIns("one"), [again]);
  assert.deepEqual(await open().pendingCheckIns("two"), [foreign]);
  await open().settleCheckIns("one", new Map([[again.id, "synced"]]));
  assert.deepEqual(await open().pendingCheckIns("one"), []);
  assert.deepEqual(await open().pendingCheckIns("two"), [foreign]);
  assert.equal((await open().read()).find(row => row.owner === "one").kind, "present");
});

test("an acknowledged check-in survives a transient Windows sharing lock", {
  skip: process.platform !== "win32", timeout: 10_000,
}, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "attendance-settlement-lock-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, "attendance.json");
  const store = createAttendanceStore(file);
  await store.mark({ owner: "staff", studentId: "bouty:1", courseId: "course", kind: "present", at: "2026-10-12T13:55:03Z" },
    { checkInStudentId: "ashbal-student" });
  const [operation] = await store.pendingCheckIns("staff");
  const reader = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
    '$file = [IO.File]::Open($env:ATTENDANCE_TEST_LEDGER, "Open", "Read", "Read"); ' +
    'try { [Console]::WriteLine("locked"); [Console]::ReadLine() | Out-Null } finally { $file.Dispose() }',
  ], { env: { ...process.env, ATTENDANCE_TEST_LEDGER: file }, windowsHide: true, stdio: ["pipe", "pipe", "inherit"] });
  const exit = once(reader, "close");
  try {
    const [message] = await Promise.race([once(reader.stdout, "data"), exit]);
    assert.equal(String(message).trim(), "locked");
    const settlement = store.settleCheckIns("staff", new Map([[operation.id, "synced"]])).catch(error => error);
    await delay(120);
    assert.deepEqual(await store.pendingCheckIns("staff"), [operation]);
    reader.stdin.end();
    const records = await settlement;
    if (records instanceof Error) throw records;
    assert.equal(records[0].ashbalSync, "synced");
    assert.deepEqual(await store.pendingCheckIns("staff"), []);
  } finally {
    reader.stdin.end();
    await exit;
  }
});
