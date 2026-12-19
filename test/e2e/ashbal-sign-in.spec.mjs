import { createHash } from "node:crypto";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { test, expect } from "./fixtures/app.mjs";
import { deviceAshbalStudent, outsideCourseStudent, syntheticStudentPhone } from "./fixtures/ashbal.mjs";

test.use({ fixtureOptions: { signedIn: false } });

const legacyIssuer = "https://ashbal.up.railway.app/api/auth";

async function expectSettled(app, status = "synced", count = 1) {
  await expect.poll(async () => (await app.state()).present.map(person => person.ashbalSync))
    .toEqual(Array(count).fill(status));
  await expect(app.page.locator("#today-list li")).toHaveCount(count);
  await expect(app.page.locator(".today-sync")).toHaveCount(0);
}

test("course dashboards show Ashbal totals and open the selected course reports", async ({ app }, testInfo) => {
  const { page } = app;
  const dawn = "acedf504-8b5a-4546-b683-9e2955a4decd";
  const evening = "0c266293-4760-40b2-ab80-95679eb54c92";
  await app.electron.evaluate((_electron, { dawn, evening }) => {
    globalThis.ashbalTestCourses = [{ id: dawn, name: "Dawn" }, { id: evening, name: "Evening" }];
    globalThis.ashbalTestDashboardDays = {
      [dawn]: [{ date: "2026-10-10", count: 8 }, { date: "2026-10-12", count: 17 }],
      [evening]: [{ date: "2026-10-11", count: 4 }],
    };
  }, { dawn, evening });
  await page.locator("#settings").click();
  await page.locator("#sign-in-ashbal").click();
  await expect(page.locator("#ashbal-name")).toHaveText("Ashbal Example");
  await expect.poll(async () => (await app.state()).ashbal.courseId).toBe(dawn);
  await page.locator("#cancel").click();

  await page.locator("#mark-manual").click();
  await page.locator("#manual-list").getByRole("button", { name: "Website Student", exact: true }).click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#today-count")).toHaveText("1");
  await expect(page.locator("#ashbal-today-count")).toHaveText("17");
  await page.locator("#dashboard").click();
  const values = page.locator("#trend .trend-value strong");
  await expect(values).toHaveText(["8", "17"]);
  await expect(page.locator("#dashboard-view .page-heading")).toContainText("Attendance from Ashbal");
  await page.screenshot({ path: testInfo.outputPath("ashbal-dashboard-en.png") });
  await page.locator("#open-ashbal-reports").click();
  await expect.poll(() => app.electron.evaluate(() => globalThis.ashbalTestBrowserLinks)).toEqual([
    `https://youth.masjid-albouti.net/?page=app&tab=summary&course=${dawn}`,
  ]);
  await app.electron.evaluate((_electron, id) => { globalThis.ashbalTestUnavailableCourse = id; }, dawn);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("Showing the last Ashbal totals.")).toBeVisible();
  await expect(values).toHaveText(["8", "17"]);
  await app.electron.evaluate((_electron, id) => { globalThis.ashbalTestUnavailableCourse = id; }, evening);
  await page.locator("#ashbal-course").selectOption(evening);
  await expect(page.locator("#trend-empty")).toHaveText("Could not load attendance from Ashbal.");
  await expect(values).toHaveCount(0);
  await app.electron.evaluate(() => { globalThis.ashbalTestUnavailableCourse = undefined; });
  await page.locator("#reload-ashbal-dashboard").click();
  await expect(values).toHaveText(["4"]);

  await page.locator("#settings").click();
  await page.locator("#settings-language").selectOption("ar");
  await page.locator("#dashboard").click();
  await expect(page.locator("#dashboard-view .page-heading")).toContainText("الحضور من أشبال");
  await expect(values).toHaveText(["4"]);
  await page.screenshot({ path: testInfo.outputPath("ashbal-dashboard-ar.png") });
  await page.locator("#ashbal-course").selectOption("");
  await expect(page.locator("#dashboard-view .page-heading")).toContainText("مسجّل على هذا الجهاز");
  await expect(page.locator("#open-ashbal-reports")).toHaveCount(0);
  await expect(values).toHaveCount(0);
  await page.locator("#dashboard-close").click();
  await expect(page.locator("#ashbal-course")).toHaveValue(evening);
  await expect(page.locator("#ashbal-today-count")).toHaveText("0");
  await expect(page.locator('#ashbal-course option[value=""]')).toHaveCount(0);
  expect((await page.evaluate(() => window.attendance.selectAshbalCourse(""))).ok).toBe(false);
});

test("the open dashboard refreshes when an offline check-in reaches Ashbal", async ({ app }) => {
  const { page, electron } = app;
  const courseId = "acedf504-8b5a-4546-b683-9e2955a4decd";
  await app.seedPrint(deviceAshbalStudent.id, deviceAshbalStudent.name);
  await electron.evaluate((_electron, id) => {
    globalThis.ashbalTestCourses = [{ id, name: "Dawn" }];
    globalThis.ashbalTestAttendance = {};
    globalThis.ashbalTestCheckInsOffline = true;
  }, courseId);
  await page.locator("#settings").click();
  await page.locator("#sign-in-ashbal").click();
  await expect(page.locator("#ashbal-sync-enabled")).toBeVisible();
  await page.locator("#cancel").click();
  await page.locator("#manual-search").fill(deviceAshbalStudent.name);
  await page.locator("#manual-list button").filter({ hasText: deviceAshbalStudent.name }).click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#today-count")).toHaveText("1");
  await page.locator("#dashboard").click();
  await expect(page.locator("#trend-empty")).toHaveText("No attendance history yet.");
  await electron.evaluate(({ BrowserWindow }) => {
    globalThis.ashbalTestCheckInsOffline = false;
    BrowserWindow.getAllWindows()[0].emit("focus");
  });
  await expect(page.locator("#trend .trend-value strong")).toHaveText("1");
  expect((await app.state()).pendingAshbalChanges).toBe(0);
});

test("today separates local marks from Ashbal and replays a rejected mark after enrollment", async ({ app }, testInfo) => {
  const { page, electron } = app;
  const course = "acedf504-8b5a-4546-b683-9e2955a4decd";
  await electron.evaluate((_electron, { course, student }) => {
    globalThis.ashbalTestCourses = [{ id: course, name: "Dawn" }];
    globalThis.ashbalTestRosters = { [course]: [{ ...student, enrolled: false }] };
    globalThis.ashbalTestIneligible = student.id;
    globalThis.ashbalTestDashboardDays = { [course]: [{ date: "2026-10-12", count: 40 }] };
  }, { course, student: deviceAshbalStudent });
  await page.locator("#settings").click();
  await page.locator("#sign-in-ashbal").click();
  await expect.poll(async () => (await app.state()).ashbal.rosterRevision).toBeGreaterThan(0);
  await page.locator("#cancel").click();
  await page.locator("#manual-search").fill(deviceAshbalStudent.name);
  await page.locator("#manual-list button").click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator(".today-sync")).toHaveText("Check course enrollment in Ashbal");
  await expect(page.locator("#today-count")).toHaveText("1");
  await expect(page.locator("#ashbal-today-count")).toHaveText("40");
  await expect(page.locator(".today-outstanding strong")).toHaveText("1");
  await page.screenshot({ path: testInfo.outputPath("today-en.png") });
  await page.locator("#settings").click();
  await page.locator("#settings-language").selectOption("ar");
  await page.locator("#cancel").click();
  await expect(page.locator(".today-sync")).toHaveText("تحقق من التسجيل في الدورة في أشبال");
  await expect(page.locator("#ashbal-today-count")).toHaveText("40");
  await page.screenshot({ path: testInfo.outputPath("today-ar.png") });
  await electron.evaluate(({ BrowserWindow }, course) => {
    globalThis.ashbalTestRosters[course][0].enrolled = true;
    globalThis.ashbalTestIneligible = undefined;
    globalThis.ashbalTestExistingMark = globalThis.ashbalTestRosters[course][0].id;
    globalThis.ashbalTestDashboardDays[course][0].count = 41;
    BrowserWindow.getAllWindows()[0].emit("focus");
  }, course);
  await expectSettled(app, "unchanged");
  await expect(page.locator("#ashbal-today-count")).toHaveText("41");
  await expect(page.locator(".today-outstanding")).toHaveCount(0);
  const requests = await electron.evaluate(() => globalThis.ashbalTestCheckIns);
  expect(requests).toEqual([requests[0], requests[0]]);
  await electron.evaluate((_electron, id) => { globalThis.ashbalTestUnavailableCourse = id; }, course);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator("#ashbal-today-count")).toHaveText("–");
  await expect(page.locator("#today-count")).toHaveText("1");
});

test("the matched student card shows the authorized WhatsApp number and roster details", async ({ app }, testInfo) => {
  const { id, name } = deviceAshbalStudent;
  const courseId = "acedf504-8b5a-4546-b683-9e2955a4decd";
  await app.seedPrint(id, name);
  await app.seedPrint(outsideCourseStudent.id, "Example Without Phone");
  await app.electron.evaluate((_electron, id) => { globalThis.ashbalTestCourses = [{ id, name: "Dawn" }]; }, courseId);
  let { page } = app;
  await page.locator("#settings").click();
  await page.locator("#sign-in-ashbal").click();
  await expect(page.locator("#ashbal-name")).toHaveText("Ashbal Example");
  await expect(page.locator("#ashbal-sync-enabled")).toBeVisible();
  expect(await app.electron.evaluate(() => globalThis.ashbalTestLaunches)).toBe(1);
  await app.restart();
  page = app.page;

  app.enqueue({ matchSid: `s-${id}` });
  await expect(page.locator("#last-name")).toHaveText(name);
  await expect(page.locator("#matched-student-phone")).toHaveText(syntheticStudentPhone);
  await expect(page.locator("#matched-student-profile")).toContainText("Morning");
  await expect(page.locator("#matched-student-profile")).toContainText("Example Teacher");
  await expectSettled(app);
  await expect(page.locator("#ready")).not.toContainText(id);
  expect(await app.electron.evaluate(() => globalThis.ashbalTestProfileRequests)).toEqual([id]);
  await page.locator("#last-name").getByRole("button", { name }).click();
  await page.getByRole("button", { name: "Open course attendance in Ashbal" }).click();
  await expect.poll(() => app.electron.evaluate(() => globalThis.ashbalTestBrowserLinks)).toEqual([
    `https://youth.masjid-albouti.net/?page=app&tab=attendance&view=student&student=${id}&course=${courseId}`,
    `https://youth.masjid-albouti.net/?page=app&tab=attendance&course=${courseId}`,
  ]);
  const rejected = await page.evaluate(async (id) => {
    const state = await window.attendance.getState();
    return window.attendance.openAshbalStudent(id, state.ashbal.attendanceContext);
  }, outsideCourseStudent.id);
  expect(rejected.ok).toBe(false);
  await page.screenshot({ path: testInfo.outputPath("student-details-en.png") });

  await page.locator("#settings").click();
  await page.locator("#settings-language").selectOption("ar");
  await page.locator("#attendance").click();
  await expect(page.locator("#matched-student-profile")).toContainText("رقم واتساب");
  await expect(page.locator("#matched-student-phone bdi")).toHaveAttribute("dir", "ltr");
  await page.screenshot({ path: testInfo.outputPath("student-details-ar.png") });

  await page.locator("#mark-manual").click();
  await page.locator("#manual-list").getByRole("button", { name: "Example Without Phone", exact: true }).click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#matched-student-phone")).toHaveText("لا يوجد رقم هاتف في أشبال");
  await expect(page.locator("#last")).not.toContainText(syntheticStudentPhone);
  await page.locator("#settings").click();
  await page.locator("#sign-out-ashbal").click();
  await expect(page.locator("#ashbal-name")).toBeHidden();
  await page.locator("#attendance").click();
  await expect(page.locator("#matched-student-profile")).toHaveCount(0);
});

test("legacy course attendance reconnects once and syncs today's missed marks automatically", async ({ app }, testInfo) => {
  const saved = {
    issuer: "https://youth.masjid-albouti.net/api/auth", sub: "test-account", name: "Ashbal Example",
    courseId: "evening", courses: [{ id: "evening", name: "Evening" }],
    courseRefreshToken: "synthetic-course-grant:identity attendance:courses attendance:profiles",
    studentProfiles: true,
  };
  await app.seedPrint("bouty:9", "Legacy Student");
  const configDir = path.join(app.home, "Masjid/v1/config");
  await mkdir(configDir, { recursive: true });
  const encrypted = await app.electron.evaluate(
    async ({ safeStorage }, account) => [...await safeStorage.encryptStringAsync(JSON.stringify(account))], saved,
  );
  await writeFile(path.join(configDir, "ashbal-account.enc"), Buffer.from(encrypted));
  const mark = {
    owner: createHash("sha256").update(JSON.stringify([legacyIssuer, saved.sub])).digest("hex"),
    courseId: "evening", studentId: "bouty:9", studentName: "Legacy Student",
    kind: "present", at: "2026-10-12T05:30:01.000Z",
  };
  const backlog = Array.from({ length: 22 }, (_, i) => ({
    ...mark, studentName: `Example ${i}`, studentId: `dc1ea214-f4b3-4ad0-9388-${String(i).padStart(12, "0")}`,
  }));
  await writeFile(path.join(configDir, "local-attendance.json"), JSON.stringify([...backlog, mark]));
  await app.restart();
  await expectSettled(app, "synced", 23);
  expect(await app.electron.evaluate(() => globalThis.ashbalTestLaunches)).toBe(1);
  expect(await app.electron.evaluate(() => globalThis.ashbalTestResolutions)).toEqual([
    { courseId: "evening", name: "Legacy Student" },
  ]);
  const requests = await app.electron.evaluate(() => globalThis.ashbalTestCheckIns);
  expect(new Set(requests.map(request => request.id)).size).toBe(23);
  expect(requests).toHaveLength(23);
  const legacy = requests.find(request => request.studentId === deviceAshbalStudent.id);
  expect(legacy).toEqual({ id: expect.any(String), courseId: "evening", studentId: deviceAshbalStudent.id, date: "2026-10-12", at: mark.at });
  await app.page.screenshot({ path: testInfo.outputPath("automatic-sync-en.png") });
  await app.page.locator("#settings").click();
  await app.page.locator("#settings-language").selectOption("ar");
  await app.page.locator("#cancel").click();
  await app.page.screenshot({ path: testInfo.outputPath("automatic-sync-ar.png") });
  await app.restart();
  await expectSettled(app, "synced", 23);
  await app.page.locator("#today-list li").filter({ hasText: "Legacy Student" }).locator(".today-undo").click();
  await app.page.locator("#confirm-ok").click();
  await expect.poll(() => app.electron.evaluate(() => globalThis.ashbalTestCheckIns.length)).toBe(1);
  expect(await app.electron.evaluate(() => globalThis.ashbalTestCheckIns[0].undoOf)).toBe(legacy.id);
  expect(await app.electron.evaluate(() => globalThis.ashbalTestLaunches)).toBe(0);
});

test("an unavailable name lookup does not block later known students", async ({ app }) => {
  await app.seedPrint("bouty:9", "Legacy Student");
  const configDir = path.join(app.home, "Masjid/v1/config");
  await mkdir(configDir, { recursive: true });
  const mark = {
    owner: createHash("sha256").update(JSON.stringify([legacyIssuer, "test-account"])).digest("hex"),
    courseId: "dawn", kind: "present", at: "2026-10-12T05:30:01.000Z",
  };
  await writeFile(path.join(configDir, "local-attendance.json"), JSON.stringify([
    { ...mark, studentId: "bouty:9", studentName: "Legacy Student", ashbalSync: "resolving" },
    { ...mark, studentId: outsideCourseStudent.id, studentName: "Known Student" },
  ]));
  await app.electron.evaluate(() => { globalThis.ashbalTestResolveOffline = true; });
  await app.page.locator("#settings").click();
  await app.page.locator("#sign-in-ashbal").click();
  await expect(app.page.locator("#ashbal-sync-enabled")).toBeVisible();
  await app.page.locator("#cancel").click();
  await expect.poll(async () => (await app.state()).present.map(person => person.ashbalSync))
    .toEqual(["resolving", "synced"]);
  await expect(app.page.locator(".today-sync")).toHaveText("Waiting to sync with Ashbal");
  expect(await app.electron.evaluate(() => globalThis.ashbalTestCheckIns.map(x => x.studentId)))
    .toEqual([outsideCourseStudent.id]);
});

test("an offline legacy scan resolves on restart without a second scan or manual link", async ({ app }) => {
  await app.seedPrint("bouty:9", "Legacy Student");
  await app.page.locator("#settings").click();
  await app.page.locator("#sign-in-ashbal").click();
  await expect(app.page.locator("#ashbal-sync-enabled")).toBeVisible();
  await app.page.locator("#cancel").click();
  await app.electron.evaluate(() => { globalThis.ashbalTestResolveOffline = true; });
  app.enqueue({ matchSid: "s-bouty-9" });
  await expect.poll(() => app.electron.evaluate(() => globalThis.ashbalTestResolutions.length)).toBeGreaterThan(0);
  await expect(app.page.locator(".today-sync")).toHaveText("Waiting to sync with Ashbal");
  await app.restart();
  await expectSettled(app);
  expect(await app.electron.evaluate(() => globalThis.ashbalTestLaunches)).toBe(0);
  expect(await app.electron.evaluate(() => globalThis.ashbalTestCheckIns)).toHaveLength(1);
});

test("a new fingerprint check-in syncs to Ashbal after restart and undo targets the same mark", async ({ app }, testInfo) => {
  await app.seedPrint("bouty:9");
  let { page } = app;
  await page.locator("#settings").click();
  await page.locator("#sign-in-ashbal").click();
  await expect(page.locator("#ashbal-name")).toHaveText("Ashbal Example");
  await expect.poll(async () => (await app.state()).ashbal.courseId).toBe("dawn");
  await page.locator("#cancel").click();
  await page.locator("#mark-manual").click();
  await page.locator("#manual-list").getByRole("button", { name: /Website Student/ }).click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#today-count")).toHaveText("1");

  await expect(page.locator(".today-sync")).toHaveText("Link this fingerprint in Fingerprints");
  await app.electron.evaluate(() => { globalThis.ashbalTestCheckInsOffline = true; });
  await page.locator("#prints-nav").click();
  await page.getByRole("button", { name: "Link to Ashbal" }).click();
  await page.locator("#print-link-search").fill(deviceAshbalStudent.name);
  await expect(page.getByRole("button", { name: "Search Ashbal" })).toHaveCount(0);
  await app.electron.evaluate(({ BrowserWindow }, student) => {
    globalThis.ashbalTestRosters = { dawn: [{ ...student, enrolled: true }] };
    BrowserWindow.getAllWindows()[0].emit("focus");
  }, deviceAshbalStudent);
  await page.getByRole("button", { name: deviceAshbalStudent.name }).click();
  await page.locator("#confirm-ok").click();
  await expect(page.getByRole("button", { name: "Change Ashbal link" })).toBeVisible();
  const linked = (await app.index()).students["bouty:9"];
  expect(linked).toMatchObject({ studentId: "bouty:9", ashbalStudentId: deviceAshbalStudent.id, templateFile: "s-bouty-9.txt" });
  await page.locator("#attendance").click();
  await expect(page.locator(".today-sync")).toHaveText("Waiting to sync with Ashbal");
  const requests = () => app.electron.evaluate(() => globalThis.ashbalTestCheckIns);
  await expect.poll(async () => (await requests()).length).toBeGreaterThan(0);
  const [submitted] = await requests();
  expect(submitted).toMatchObject({ courseId: "dawn", studentId: deviceAshbalStudent.id, date: "2026-10-12" });
  await page.locator("#last-name").getByRole("button", { name: "Website Student" }).click();
  await expect.poll(() => app.electron.evaluate(() => globalThis.ashbalTestBrowserLinks)).toEqual([
    `https://youth.masjid-albouti.net/?page=app&tab=attendance&view=student&student=${deviceAshbalStudent.id}`,
  ]);

  await app.restart();
  page = app.page;
  await expectSettled(app);
  expect(await requests()).toEqual([submitted]);
  await page.screenshot({ path: testInfo.outputPath("check-in-synced-en.png") });
  await page.locator("#settings").click();
  await page.locator("#settings-language").selectOption("ar");
  await page.locator("#attendance").click();
  await expectSettled(app);
  await page.screenshot({ path: testInfo.outputPath("check-in-synced-ar.png") });

  await page.locator(".today-undo").click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#today-count")).toHaveText("0");
  await expect.poll(async () => (await requests()).at(-1)?.undoOf).toBe(submitted.id);
});

test("Settings retries an offline check-in and undo from another course after restart", async ({ app }, testInfo) => {
  const { id, name } = deviceAshbalStudent;
  await app.seedPrint(id, name);
  await app.electron.evaluate(() => { globalThis.ashbalTestCheckInsOffline = true; });
  let page = app.page;
  await page.locator("#settings").click();
  await page.locator("#sign-in-ashbal").click();
  await expect(page.locator("#ashbal-sync-enabled")).toBeVisible();
  await page.locator("#cancel").click();
  await page.locator("#manual-search").fill(name);
  await page.locator("#manual-list button").filter({ hasText: name }).click();
  await page.locator("#confirm-ok").click();
  await page.locator(".today-undo").click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#today-count")).toHaveText("0");
  await page.locator("#ashbal-course").selectOption("evening");
  await expect.poll(async () => (await app.state()).ashbal.courseId).toBe("evening");
  await app.restart({ ashbalOffline: true });
  page = app.page;
  const disk = async () => JSON.parse(await readFile(path.join(app.home, "Masjid/v1/config/local-attendance.json"), "utf8"));
  const [record] = await disk();
  expect(record).toMatchObject({ kind: "absent", courseId: "dawn", studentId: id });
  const [mark, undo] = record.ashbalQueue;
  expect(undo.undoOf).toBe(mark.id);
  await expect(page.locator("#ashbal-course")).toHaveValue("evening");
  await page.locator("#settings").click();
  await app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(900, 680));
  const retry = page.locator("#retry-ashbal-sync");
  for (const lang of ["en", "ar"]) {
    await page.locator("#settings-language").selectOption(lang);
    await expect(retry).toHaveAccessibleName(lang === "ar" ? "إعادة محاولة المزامنة" : "Retry sync");
    await expect(page.locator("#ashbal-queued")).toHaveText("2");
    await retry.focus();
    await expect(retry).toBeInViewport({ ratio: 1 });
    await page.locator("#ashbal-fields").screenshot({ path: testInfo.outputPath(`offline-queue-${lang}.png`), animations: "disabled" });
  }
  const stale = await page.evaluate(() => window.attendance.retryAshbalSync(-1));
  expect(stale.ok).toBe(false);
  await retry.click();
  await expect(page.getByText("طُلبت إعادة المزامنة. سيواصل التطبيق المحاولة تلقائيًا.")).toBeVisible();
  await expect(page.locator("#ashbal-queued")).toHaveText("2");
  expect((await disk())[0].ashbalQueue).toEqual([mark, undo]);
  await app.electron.evaluate(() => { globalThis.ashbalTestOffline = false; });
  await page.keyboard.press("Control+r");
  await expect(page.locator("#ashbal-queued")).toHaveText("0");
  await expect(retry).toBeDisabled();
  await expect(page.getByText("طُلبت إعادة المزامنة. سيواصل التطبيق المحاولة تلقائيًا.")).toHaveCount(0);
  expect(await app.electron.evaluate(() => globalThis.ashbalTestCheckIns)).toEqual([mark, undo]);
  expect((await disk())[0]).toMatchObject({ kind: "absent", ashbalSync: "synced" });
  expect((await disk())[0].ashbalQueue).toBeUndefined();
});

test("Ashbal sign-in shows restart guidance when the main process lacks the handler", async ({ app }) => {
  await app.electron.evaluate(({ ipcMain }) => ipcMain.removeHandler("signInAshbal"));
  await app.page.locator("#settings").click();
  const signIn = app.page.locator("#sign-in-ashbal");
  await signIn.click();
  await expect(app.page.locator("#error")).toHaveText("Restart Masjid Attendance and try Ashbal sign-in again.");
  await expect(signIn).toBeEnabled();
});

test("one Ashbal sign-in validates the callback and encrypts the combined sync grant", async ({ app }) => {
  const { page } = app;
  await app.electron.evaluate(() => { globalThis.ashbalTestHold = true; });
  await page.locator("#settings").click();
  await expect(page.locator("#config input[type=password]")).toHaveCount(0);
  await page.locator("#sign-in-ashbal").click();
  await expect(page.locator("#ashbal-status")).toHaveText("Complete sign-in in your browser.");
  await expect.poll(() => app.electron.evaluate(() => globalThis.ashbalTestLaunches)).toBe(1);
  expect(await app.electron.evaluate(() => globalThis.ashbalComplete({ state: "wrong-state" }))).toBe(400);
  expect(await app.electron.evaluate(() => globalThis.ashbalComplete({ iss: "https://invalid.example/api/auth" }))).toBe(400);
  expect(await app.electron.evaluate((iss) => globalThis.ashbalComplete({ iss }), legacyIssuer)).toBe(400);
  expect(await app.electron.evaluate(() => globalThis.ashbalTestExchanges)).toBe(0);
  expect(await app.electron.evaluate(() => globalThis.ashbalComplete())).toBe(200);
  await expect(page.locator("#ashbal-name")).toHaveText("Ashbal Example");
  const { ashbal } = await app.state();
  expect(ashbal).toMatchObject({ name: "Ashbal Example", signingIn: false, message: "", syncEnabled: true, courseId: "dawn" });
  expect(JSON.stringify(ashbal)).not.toContain("synthetic-course-grant");
  await expect(page.locator("#ashbal-fields button:visible")).toHaveText(["Sign out", "Retry sync"]);
  await expect(page.locator("#ashbal-queued")).toHaveText("0");
  await expect(page.locator("#retry-ashbal-sync")).toBeDisabled();

  const file = path.join(app.home, "Masjid/v1/config/ashbal-account.enc");
  const encrypted = await readFile(file);
  expect(encrypted.includes("test-account")).toBe(false);
  expect(await app.electron.evaluate(async ({ safeStorage }, bytes) => {
    const decrypted = await safeStorage.decryptStringAsync(Buffer.from(bytes));
    return JSON.parse(decrypted.result);
  }, [...encrypted])).toEqual({
    issuer: "https://youth.masjid-albouti.net/api/auth",
    name: "Ashbal Example",
    sub: "test-account",
    courseId: "dawn",
    courses: [{ id: "dawn", name: "Dawn" }, { id: "evening", name: "Evening" }],
    courseRefreshToken: "synthetic-course-grant:identity attendance:courses attendance:checkins attendance:profiles",
    courseRetryKey: expect.stringMatching(/^[a-zA-Z0-9_-]{43}$/),
    attendanceSync: true,
    studentProfiles: true,
  });

  await app.restart();
  await app.page.locator("#settings").click();
  await expect(app.page.locator("#ashbal-name")).toHaveText("Ashbal Example");
  await expect(app.page.locator("#ashbal-sync-enabled")).toBeVisible();
  expect(await app.electron.evaluate(() => globalThis.ashbalTestLaunches)).toBe(0);
  await expect.poll(() => app.electron.evaluate(() => globalThis.ashbalHasRetryKey)).toBe(true);
  await app.page.locator("#sign-out-ashbal").click();
  await expect.poll(() => app.electron.evaluate(() => globalThis.ashbalRevoked)).toBe(true);
  await expect(app.page.locator("#ashbal-status")).toHaveText("Signed out of Ashbal");
  await expect(app.page.locator("#ashbal-queued")).toHaveCount(0);
  await expect(access(file)).rejects.toMatchObject({ code: "ENOENT" });
});

test("reconnecting a partial Ashbal account preserves its course and requires the same account", async ({ app }) => {
  const saved = {
    issuer: "https://youth.masjid-albouti.net/api/auth", sub: "test-account", name: "Ashbal Example",
    courseId: "evening", courses: [{ id: "evening", name: "Evening" }],
    courseRefreshToken: "synthetic-course-grant:identity attendance:courses attendance:profiles",
    studentProfiles: true,
  };
  const encrypted = await app.electron.evaluate(
    async ({ safeStorage }, account) => [...await safeStorage.encryptStringAsync(JSON.stringify(account))], saved,
  );
  const configDir = path.join(app.home, "Masjid/v1/config");
  await mkdir(configDir, { recursive: true });
  await writeFile(path.join(configDir, "ashbal-account.enc"), Buffer.from(encrypted));
  await app.restart();
  const { page } = app;
  await page.locator("#settings").click();
  const reconnect = page.getByRole("button", { name: "Reconnect Ashbal" });
  await app.electron.evaluate(() => { globalThis.ashbalTestSubject = "other-account"; });
  await reconnect.click();
  await expect(page.locator("#ashbal-status")).toHaveText("Choose the same Ashbal account you use in this app.");
  expect((await app.state()).ashbal).toMatchObject({ name: saved.name, syncEnabled: false, courseId: "evening" });
  await app.electron.evaluate(() => {
    globalThis.ashbalTestSubject = "test-account";
    globalThis.ashbalTestGrantedScope = "identity attendance:courses attendance:profiles";
  });
  await reconnect.click();
  await expect(page.locator("#ashbal-status")).toHaveText("Could not sign in with Ashbal. Try again.");
  await app.electron.evaluate(() => { delete globalThis.ashbalTestGrantedScope; });
  await reconnect.click();
  await expect(page.locator("#ashbal-sync-enabled")).toBeVisible();
  await expect(reconnect).toBeHidden();
  await page.locator("#cancel").click();
  await expect(page.locator("#ashbal-course")).toHaveValue("evening");
});

test("attendance requires a course and existing site marks stay quiet", async ({ app }) => {
  const { page } = app;
  const { id, name } = deviceAshbalStudent;
  await app.seedPrint(id, name);
  await app.electron.evaluate(() => { globalThis.ashbalTestCourses = []; });
  await page.locator("#settings").click();
  await page.locator("#sign-in-ashbal").click();
  await expect(page.locator("#ashbal-sync-enabled")).toBeVisible();
  await page.locator("#cancel").click();
  await expect(page.getByText("No courses are available to this Ashbal account.")).toBeVisible();
  const result = await page.evaluate(id => window.attendance.markPresent(id), id);
  expect(result).toMatchObject({ ok: false, error: "No courses are available to this Ashbal account." });
  await expect(page.locator("#today-count")).toHaveText("0");
  await page.locator("#settings").click();
  await page.locator("#sign-out-ashbal").click();
  await app.electron.evaluate((_electron, id) => {
    globalThis.ashbalTestCourses = [{ id: "dawn", name: "Dawn" }];
    globalThis.ashbalTestExistingMark = id;
  }, id);
  await page.locator("#sign-in-ashbal").click();
  await expect(page.locator("#ashbal-sync-enabled")).toBeVisible();
  await page.locator("#cancel").click();
  app.enqueue({ matchSid: `s-${id}` });
  await expectSettled(app, "unchanged");
  expect(await app.electron.evaluate(() => globalThis.ashbalTestCheckIns)).toHaveLength(1);
});

test("Ashbal courses keep attendance and selections separate", async ({ app }) => {
  const { page } = app;
  await page.locator("#settings").click();
  await page.locator("#sign-in-ashbal").click();
  await expect(page.locator("#ashbal-name")).toHaveText("Ashbal Example");
  await expect.poll(async () => (await app.state()).ashbal.courseId).toBe("dawn");
  await page.locator("#cancel").click();

  const picker = page.locator("#ashbal-course");
  await expect(picker).toHaveValue("dawn");
  await page.locator("#mark-manual").click();
  await page.locator("#manual-list").getByRole("button", { name: /Website Student/ }).click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#today-count")).toHaveText("1");
  await picker.selectOption("evening");
  await expect(page.locator("#today-count")).toHaveText("0");
  await app.restart();
  await expect(app.page.locator("#ashbal-course")).toHaveValue("evening");
  await app.page.locator("#ashbal-course").selectOption("dawn");
  await expect(app.page.locator("#today-list")).toContainText("Website Student");
});

test("declined and cancelled Ashbal sign-ins leave the app signed out", async ({ app }) => {
  const { page } = app;
  await app.electron.evaluate(() => { globalThis.ashbalTestHold = true; });
  await page.locator("#settings").click();
  await page.locator("#sign-in-ashbal").click();
  await expect.poll(() => app.electron.evaluate(() => globalThis.ashbalTestLaunches)).toBe(1);
  expect(await app.electron.evaluate(() => globalThis.ashbalComplete({ code: null, error: "access_denied" }))).toBe(400);
  await expect(page.locator("#ashbal-status")).toHaveText("Ashbal sign-in was declined.");

  await page.locator("#sign-in-ashbal").click();
  await expect.poll(() => app.electron.evaluate(() => globalThis.ashbalTestLaunches)).toBe(2);
  await page.locator("#cancel-ashbal-sign-in").click();
  await expect(page.locator("#ashbal-status")).toHaveText("Signed out of Ashbal");
  expect(await app.electron.evaluate(async () => {
    try { await globalThis.ashbalComplete(); return true; }
    catch { return false; }
  })).toBe(false);
  expect(await app.electron.evaluate(() => globalThis.ashbalTestExchanges)).toBe(0);
});

test("local attendance stays with the Ashbal account that recorded it", async ({ app }) => {
  let { page } = app;
  const openSettings = () => page.locator("#settings").click();
  const signIn = async (name) => {
    await page.locator("#sign-in-ashbal").click();
    await expect(page.locator("#ashbal-name")).toHaveText(name);
    await page.locator("#cancel").click();
  };
  const signOut = async () => {
    await openSettings();
    await page.locator("#sign-out-ashbal").click();
    await expect(page.locator("#ashbal-status")).toHaveText("Signed out of Ashbal");
  };

  await openSettings();
  await signIn("Ashbal Example");
  await page.locator("#mark-manual").click();
  await page.locator("#manual-list").getByRole("button", { name: /Website Student/ }).click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#today-count")).toHaveText("1");

  const configDir = path.join(app.home, "Masjid/v1/config");
  const legacyOwner = createHash("sha256").update(JSON.stringify([legacyIssuer, "test-account"])).digest("hex");
  const records = JSON.parse(await readFile(path.join(configDir, "local-attendance.json"), "utf8"));
  expect(records).toEqual([expect.objectContaining({ owner: legacyOwner, courseId: "dawn" })]);
  const historical = { owner: legacyOwner, studentId: "bouty:8", studentName: "Historical Student",
    kind: "present", at: "2026-10-11T04:30:01.000Z" };
  await writeFile(path.join(configDir, "local-attendance.json"), JSON.stringify([...records, historical]));
  const legacyAccount = { issuer: legacyIssuer, sub: "test-account", name: "Old Ashbal Profile",
    courses: [{ id: "dawn", name: "Dawn" }] };
  const encrypted = await app.electron.evaluate(
    async ({ safeStorage }, account) => [...await safeStorage.encryptStringAsync(JSON.stringify(account))],
    legacyAccount,
  );
  await writeFile(path.join(configDir, "ashbal-account.enc"), Buffer.from(encrypted));
  await app.restart();
  page = app.page;
  await expect(page.locator("#today-list")).toContainText("Website Student");
  await expect(page.locator("#ashbal-course")).toHaveValue("dawn");
  await expect.poll(() => app.electron.evaluate(() => globalThis.ashbalTestLaunches)).toBe(1);
  await expect.poll(async () => (await app.state()).ashbal.syncEnabled).toBe(true);
  expect((await app.state()).ashbal.name).toBe("Ashbal Example");
  await page.locator("#dashboard").click();
  await page.locator("#ashbal-course").selectOption("legacy");
  await expect(page.locator("#trend .trend-value strong")).toHaveText(["1"]);
  expect((await app.state()).ashbal.courseId).toBe("dawn");

  await signOut();
  await app.electron.evaluate(() => { globalThis.ashbalTestSubject = "other-account"; });
  await signIn("Other Account");
  await expect(page.locator("#today-count")).toHaveText("0");
  expect((await app.state()).legacyDashboard).toEqual([]);
  await signOut();
  await app.electron.evaluate(() => { globalThis.ashbalTestSubject = "test-account"; });
  await signIn("Ashbal Example");
  await expect(page.locator("#today-list")).toContainText("Website Student");
});
