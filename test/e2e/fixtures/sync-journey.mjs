import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect } from "./app.mjs";
import { enrollmentTeacher } from "./ashbal.mjs";

const clock = "2026-10-12T13:55:03.000Z";
const date = "2026-10-12";
const courseId = "acedf504-8b5a-4546-b683-9e2955a4decd";
const otherCourseId = "31fd9654-e691-4922-aec0-a6372f5ee9f8";
const owner = createHash("sha256").update(JSON.stringify([
  "https://ashbal.up.railway.app/api/auth", "test-account",
])).digest("hex");
const uuid = (number) => `d2dc4620-142b-4bb5-9576-${String(number).padStart(12, "0")}`;

export function syncFixture(backlogSize) {
  const roster = Array.from({ length: backlogSize + 1 }, (_, index) => ({
    id: uuid(index + 1), name: `Sync Student ${index + 1}`, enrolled: true,
  }));
  const history = Array.from({ length: 30 }, (_, day) => ({
    owner, courseId, kind: "present", at: new Date(Date.parse(clock) - (day + 1) * 86_400_000).toISOString(),
  })).flatMap(record => Array.from({ length: 60 }, (_, index) => ({
    ...record, studentId: `bouty:${index + 1}`, studentName: `Historic Student ${index + 1}`,
  })));
  const attendance = [...history, ...roster.slice(0, -1).map(({ id, name }, index) => {
    const operation = { id: uuid(1000 + index), studentId: id, date, courseId, at: clock };
    return { owner, courseId, kind: "present", at: clock, studentId: id, studentName: name,
      ashbalQueue: [operation], ashbalCheckIn: { id: operation.id, studentId: id }, ashbalSync: "pending" };
  })];
  return {
    roster,
    options: { signedIn: false, clock, config: { syncIntervalSeconds: 60 }, seed: { students: {}, templates: {}, attendance } },
  };
}

export async function syncJourney(app, roster, { measure = async (_name, action) => action() } = {}) {
  let { page, electron } = app;
  const freshStudent = roster.at(-1);
  const count = roster.length;
  const disk = async () => JSON.parse(await readFile(path.join(app.home, "Masjid/v1/config/local-attendance.json"), "utf8"));
  const backend = () => electron.evaluate(() => globalThis.ashbalTestAttendance);
  const requests = () => electron.evaluate(() => globalThis.ashbalTestCheckIns);
  const rowKey = (id) => JSON.stringify([courseId, date, id]);
  const otherKey = JSON.stringify([otherCourseId, date, roster[0].id]);

  await electron.evaluate((_electron, { rows, course, other, otherKey }) => {
    globalThis.ashbalTestCourses = [{ id: course, name: "Dawn" }, { id: other, name: "Evening" }];
    globalThis.ashbalTestRosters = { [course]: rows, [other]: [rows[0]] };
    globalThis.ashbalTestAttendance = { [otherKey]: "unrelated-mark" };
    globalThis.ashbalTestStudents = {};
    globalThis.ashbalTestCheckInsOffline = true;
  }, { rows: roster, course: courseId, other: otherCourseId, otherKey });
  await page.locator("#settings").click();
  await page.locator("#sign-in-ashbal").click();
  await expect(page.locator("#ashbal-sync-enabled")).toBeVisible();
  await expect.poll(async () => (await app.state()).ashbal.rosterRevision).toBeGreaterThan(0);
  await page.locator("#cancel").click();
  await page.locator("#manual-search").fill(freshStudent.name);
  await page.locator("#manual-list").getByRole("button", { name: freshStudent.name, exact: true }).click();
  await expect(page.locator("#confirm-name")).toHaveText(freshStudent.name);
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#today-count")).toHaveText(String(count));
  const queued = (await disk()).flatMap(record => record.ashbalQueue || []);
  expect(queued.map(row => row.studentId).sort()).toEqual(roster.map(row => row.id).sort());
  expect(await backend()).toEqual({ [otherKey]: "unrelated-mark" });

  await page.locator("#settings").click();
  await expect(page.locator("#ashbal-queued")).toHaveText(String(count));
  await electron.evaluate(() => {
    globalThis.ashbalTestCheckInsOffline = false;
    globalThis.ashbalTestLoseCheckInResponse = true;
  });
  await page.locator("#retry-ashbal-sync").click();
  await expect.poll(async () => Object.keys(await backend()).length).toBe(2);
  const committedId = Object.values(await backend()).find(id => id !== "unrelated-mark");
  const first = queued.find(row => row.id === committedId);
  expect(first).toBeDefined();
  expect((await disk()).find(record => record.studentId === first.studentId && record.at === clock).ashbalSync).toBe("pending");

  // The fake server lives in Electron. Preserve only its remote state across the restart.
  const server = await electron.evaluate(() => ({
    applied: [...globalThis.ashbalTestAppliedCheckIns], attendance: globalThis.ashbalTestAttendance,
    rosters: globalThis.ashbalTestRosters, students: globalThis.ashbalTestStudents,
  }));
  expect(server.applied).toEqual([[committedId, first]]);
  await app.restart({ ashbalOffline: true });
  ({ page, electron } = app);
  await expect(page.locator("#today-count")).toHaveText(String(count));
  await measure("offlineQueueOpen_ms", async () => {
    await page.locator("#settings").click();
    await expect(page.locator("#ashbal-queued")).toHaveText(String(count));
  });
  expect((await disk()).flatMap(row => row.ashbalQueue || [])).toEqual(queued);
  expect(await requests()).toEqual([]);
  await electron.evaluate((_electron, server) => {
    globalThis.ashbalTestAppliedCheckIns = new Map(server.applied);
    globalThis.ashbalTestAttendance = server.attendance;
    globalThis.ashbalTestRosters = server.rosters;
    globalThis.ashbalTestStudents = server.students;
    globalThis.ashbalTestOffline = false;
  }, server);
  await measure("checkInBacklogRecovery_ms", async () => {
    await page.keyboard.press("Control+r");
    await page.waitForFunction(() => document.getElementById("ashbal-queued")?.innerText === "0", null, { timeout: 30_000 });
  });
  await expect(page.locator("#retry-ashbal-sync")).toBeDisabled();
  expect((await app.state()).present.filter(row => ["synced", "unchanged"].includes(row.ashbalSync))).toHaveLength(count);
  expect(await requests()).toEqual(queued);
  expect(await backend()).toEqual({ [otherKey]: "unrelated-mark", ...Object.fromEntries(queued.map(row => [rowKey(row.studentId), row.id])) });
  expect((await disk()).flatMap(row => row.ashbalQueue || [])).toEqual([]);

  await page.locator("#cancel").click();
  const target = page.locator("#today-list li").filter({ has: page.getByText(freshStudent.name, { exact: true }) });
  await target.getByRole("button", { name: "Undo" }).click();
  await measure("onlineUndo_ms", async () => {
    await page.locator("#confirm-ok").click();
    await expect.poll(backend).not.toHaveProperty([rowKey(freshStudent.id)]);
  });
  const undone = queued.find(row => row.studentId === freshStudent.id);
  expect((await requests()).at(-1)).toMatchObject({ studentId: freshStudent.id, courseId, undoOf: undone.id });

  await measure("onlineDashboard_ms", async () => {
    await page.locator("#dashboard").click();
    await expect(page.locator(".trend-day strong")).toHaveText(String(count - 1));
  });
  await page.locator("#ashbal-course").selectOption(otherCourseId);
  await expect(page.locator(".trend-day strong")).toHaveText("1");
  await page.locator("#ashbal-course").selectOption(courseId);
  await expect(page.locator(".trend-day strong")).toHaveText(String(count - 1));
  await page.locator("#attendance").click();
  await expect(page.locator("#place")).toHaveAttribute("data-cue", "now");

  const student = {
    firstName: "Website", lastName: "Roundtrip", fatherName: "Example Parent", birthYear: 2011,
    whatsapp: "+1 202 555 0146", location: "Example District", teacherId: enrollmentTeacher.id, active: true,
  };
  const template = "synthetic-online-enrollment";
  app.enqueue({ template });
  await page.getByText("Add a student in Ashbal", { exact: true }).click();
  const labels = { firstName: "First name", lastName: "Last name", fatherName: "Father's name",
    birthYear: "Birth year", whatsapp: "WhatsApp number", location: "Location" };
  for (const [field, label] of Object.entries(labels)) {
    await page.getByLabel(label).fill(field === "birthYear" ? "٢٠١١" : student[field]);
  }
  await page.getByRole("button", { name: "Load teachers" }).click();
  await page.getByLabel("Teacher", { exact: true }).selectOption({ label: enrollmentTeacher.name });
  await expect(page.getByLabel("Active", { exact: true })).toBeChecked();
  await measure("onlineStudentCreateAndEnroll_ms", async () => {
    await page.getByRole("button", { name: "Save student and fingerprint" }).click();
    await expect(page.locator("#last-name")).toHaveText("Website Roundtrip");
    await expect(page.locator("#matched-student-phone")).toHaveText(student.whatsapp);
  });
  const saved = await electron.evaluate(() => Object.values(globalThis.ashbalTestStudents));
  expect(saved).toEqual([{ ...student, studentId: expect.stringMatching(/^[0-9a-f-]{36}$/) }]);
  const [{ studentId }] = saved;
  await expect(page.locator("#matched-student-profile dd")).toHaveText([
    student.whatsapp, student.fatherName, enrollmentTeacher.name, String(student.birthYear),
  ]);
  const linked = (await app.index()).students[studentId];
  expect(linked).toMatchObject({ studentId, studentName: "Website Roundtrip" });
  expect(await readFile(path.join(app.prints, "templates", linked.templateFile), "utf8")).toBe(template);
  await expect.poll(async () => (await backend())[rowKey(studentId)]).toMatch(/^[0-9a-f-]{36}$/);
  await expect.poll(async () => (await disk()).find(row => row.studentId === studentId)?.ashbalSync).toBe("synced");

  await app.restart({ ashbalOffline: false });
  await expect(app.page.locator("#today-count")).toHaveText(String(count));
  await expect.poll(() => app.electron.evaluate(() => globalThis.ashbalHasRetryKey)).toBe(true);
  expect(await app.electron.evaluate(() => globalThis.ashbalTestCheckIns)).toEqual([]);
  expect((await disk()).flatMap(row => row.ashbalQueue || [])).toEqual([]);
}
