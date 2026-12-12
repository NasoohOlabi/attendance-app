import { test, expect } from "./fixtures/app.mjs";
import { deviceAshbalStudent, enrollmentTeacher, outsideCourseStudent } from "./fixtures/ashbal.mjs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const id1 = "00 00 000 005";
const id2 = "00 00 000 006";
const studentId = "bouty:9";

async function captureUnknown(app, template = "new-print") {
  app.enqueue({ template });
  await expect(app.page.locator("#pending")).toBeVisible();
}

async function chooseStudent(app) {
  await app.page.locator("#search").fill("Website");
  const choice = app.page.locator("#list li button").filter({ hasText: "Website Student" });
  await expect(choice).toHaveCount(1);
  await expect(choice).not.toContainText(studentId);
  await choice.click();
  await expect(app.page.locator("#ready")).toBeVisible();
}

async function addScans(app, templates) {
  await app.page.locator("#more-scans").click();
  for (const template of templates) app.enqueue({ template });
  await expect(app.page.locator("#enroll-done")).toHaveText(`Done · ${templates.length + 1} scans`);
}

test("enrollment and inventory agree on counts for legacy primaries with nested names", async ({ app }) => {
  await app.seedPrint("bouty:9", "Website Student", "s-legacy.txt");
  await app.seedPrint("bouty:10", "Another Student", "s-legacy--team.txt");
  await writeFile(path.join(app.prints, "templates/s-legacy--team--2.txt"), "synthetic-sample");
  await writeFile(path.join(app.prints, "templates/s-00-00-000-009.txt"), "synthetic-sample");
  await app.restart();
  await app.ready();

  await app.page.locator("#prints-nav").click();
  const inventory = app.page.locator("#prints-list li");
  await expect(inventory.filter({ hasText: "Website Student" })).toContainText("3 prints");
  await expect(inventory.filter({ hasText: "Another Student" })).toContainText("2 prints");
  await expect(app.page.locator("#prints-list")).not.toContainText(/bouty:|s-00-00-000-009/);
  await inventory.filter({ hasText: "Unlinked fingerprint" }).getByRole("button").click();
  await expect(app.page.locator("#confirm-name")).toHaveText("Unlinked fingerprint");
  await app.page.locator("#confirm-cancel").click();
  await app.page.locator("#attendance").click();

  await captureUnknown(app);
  const choices = app.page.locator("#list li");
  await expect(choices.filter({ hasText: "Website Student" })).toContainText("3 prints");
  await expect(choices.filter({ hasText: "Another Student" })).toContainText("2 prints");
});

test("assigning an unknown print links the local student and matches it later", async ({ app }) => {
  await app.ready();
  await captureUnknown(app, "first-capture");
  await chooseStudent(app);

  const index = await app.index();
  expect(index.students[studentId]).toMatchObject({ studentId, templateFile: "s-bouty-9.txt" });
  expect(await readFile(path.join(app.prints, "templates", index.students[studentId].templateFile), "utf8")).toBe("first-capture");

  app.enqueue({ template: "recognized-second-capture", matchSid: "s-bouty-9", score: 18 });
  await expect(app.page.locator("#last-name")).toHaveText("Website Student");
  await expect(app.page.locator("#today-count")).toHaveText("1");
});

function refreshRoster(app, rows) {
  return app.electron.evaluate(({ BrowserWindow }, students) => {
    globalThis.ashbalTestRosters = { dawn: students };
    BrowserWindow.getAllWindows()[0].emit("focus");
  }, rows);
}

test("background roster refreshes keep matching rows mounted in all three student searches", async ({ app }) => {
  const { page } = app;
  await app.seedPrint("bouty:9");
  const student = { ...deviceAshbalStudent, enrolled: true };
  const other = { ...outsideCourseStudent, enrolled: false };
  await refreshRoster(app, [student]);
  await expect.poll(async () => (await app.state()).ashbal.rosterRevision).toBeGreaterThan(0);

  async function checkRefresh(field) {
    await field.fill("Ashbal");
    const rows = page.locator("button.student-row");
    await expect(rows).toHaveText([/Ashbal Student Example/]);
    // A locator alone would silently find a replacement after a one-frame loading flash.
    const original = await rows.elementHandle();
    await refreshRoster(app, [student, other]);
    await expect(rows).toHaveCount(2);
    await refreshRoster(app, [student]);
    await expect(rows).toHaveCount(1);
    expect(await original.evaluate(row => row.isConnected)).toBe(true);
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("Ashbal");
  }

  await checkRefresh(page.locator("#manual-search"));
  await page.locator("#prints-nav").click();
  await page.getByRole("button", { name: "Link to Ashbal" }).click();
  await checkRefresh(page.locator("#print-link-search"));
  await page.locator("#attendance").click();
  await captureUnknown(app);
  await checkRefresh(page.locator("#search"));
});

test("enrollment ranks additional Ashbal matches last and marks the selected course", async ({ app }) => {
  const { page } = app;
  await app.ready();
  await app.seedPrint(deviceAshbalStudent.id, deviceAshbalStudent.name);
  await expect(page.getByRole("combobox", { name: "Course" })).toHaveValue("dawn");
  await captureUnknown(app, "ashbal-walk-in-fingerprint");
  await expect(page.getByRole("checkbox", { name: "Save fingerprint only" })).toHaveCount(0);
  await page.locator("#search").fill(outsideCourseStudent.name);
  const choices = page.locator("#list").getByRole("button");
  await expect(choices).toHaveText([/Ashbal Student Example/]);
  await expect(page.getByRole("button", { name: "Search Ashbal" })).toHaveCount(0);
  const roster = [{ ...deviceAshbalStudent, enrolled: true }, { ...outsideCourseStudent, enrolled: false }];
  await refreshRoster(app, roster);
  await expect(choices).toHaveText([/Ashbal Student Example/, /Ashbal Parent name Student/]);
  const student = page.locator("#list").getByRole("button", { name: /Ashbal Parent name Student/ });
  await expect(student).toBeVisible();
  await expect(student).not.toContainText(outsideCourseStudent.id);
  // A background sync must update results in place, even while choosing a student.
  const extra = Array.from({ length: 25 }, (_, i) => ({
    id: crypto.randomUUID(), name: `Ashbal Student Test ${i}`, enrolled: true,
  }));
  await refreshRoster(app, [...roster, ...extra]);
  await expect(choices).toHaveCount(roster.length + extra.length);
  const card = page.locator("#pending .results-card");
  await student.focus();
  expect(await card.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await refreshRoster(app, [...roster, ...extra.slice(1)]);
  await expect(choices).toHaveCount(roster.length + extra.length - 1);
  await expect(student).toBeFocused();
  expect(await card.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await student.click();
  await expect(page.locator("#today-list")).toContainText(outsideCourseStudent.name);
  await expect(page.locator("#today-count")).toHaveText("1");
  await expect(page.getByRole("combobox", { name: "Course" })).toHaveValue("dawn");
  const record = (await app.index()).students[outsideCourseStudent.id];
  expect(record).toMatchObject({ studentId: outsideCourseStudent.id, studentName: outsideCourseStudent.name });
  expect(await readFile(path.join(app.prints, "templates", record.templateFile), "utf8")).toBe("ashbal-walk-in-fingerprint");
  const attendance = JSON.parse(await readFile(path.join(app.home, "Masjid/v1/config/local-attendance.json"), "utf8"));
  expect(attendance).toEqual([expect.objectContaining({ studentId: outsideCourseStudent.id, courseId: "dawn", kind: "present" })]);
});

test("offline fingerprint search groups saved samples and supports Arabic keyboard fallback", async ({ app }, testInfo) => {
  test.slow(); // Eight additional captures include the real retry pauses.
  await app.seedPrint("bouty:9", "مروان كيوان");
  const index = await app.index();
  index.students["bouty:10"].studentName = "ليلى كيوان";
  index.students["bouty:11"] = { studentId: "bouty:11", studentName: "كمال ياسين محمود" };
  await writeFile(path.join(app.prints, "index.json"), JSON.stringify(index));
  await app.restart({ ashbalOffline: true });
  const { page } = app;
  await captureUnknown(app);
  const field = page.locator("#search");
  const sections = page.locator("#list .enrollment-section");
  const rows = page.locator("#list button");
  await field.fill("كيو");
  await expect(rows).toHaveText([/مروان كيوان/, /ليلى كيوان/]);
  await expect(sections.first().locator("h2")).toContainText("With fingerprints");
  await expect(sections.last().locator("h2")).toContainText("Without fingerprints");
  await page.screenshot({ path: testInfo.outputPath("offline-picker-en.png") });
  await page.locator("#settings").click();
  await page.locator("#settings-language").selectOption("ar");
  await page.locator("#cancel").click();
  await page.locator("#more-scans").click();
  for (let i = 2; i <= 9; i++) app.enqueue({ template: `offline-sample-${i}` });
  await expect(page.locator("#prints-ready img")).toHaveCount(9, { timeout: 60_000 });
  await page.keyboard.press("Control+Enter");
  await expect(page.locator(".sample-images img")).toHaveCount(9);
  await app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(900, 680));
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(900);
  const strip = page.locator(".sample-images");
  expect(await strip.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await field.fill(";d,hk");
  await expect(rows).toHaveText([/مروان كيوان/, /ليلى كيوان/]);
  await field.fill("كِيوَان");
  await expect(rows).toHaveCount(2);
  await expect(sections.last().locator("h2")).toContainText("طلاب بلا بصمات");
  await expect(rows.last()).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: testInfo.outputPath("offline-picker-ar.png") });
  await field.press("ArrowDown");
  await expect(rows.first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(rows.last()).toBeFocused();
  await page.keyboard.press("Control+f");
  await expect(field).toBeFocused();
  await field.fill("كيوا لي");
  await expect(rows).toHaveText([/ليلى كيوان/]);
  await expect(sections).toHaveCount(1);
  await field.press("Enter");
  await expect(page.locator("#last-name")).toHaveText("ليلى كيوان");
});

test("a second assignment adds a print and keeps the first", async ({ app }) => {
  await app.ready();
  await app.seedPrint(studentId, "Website Student", "s-00-00-000-005.txt");
  await app.restart();
  await app.ready();
  await captureUnknown(app, "second-capture");
  await app.page.locator("#search").fill("Website");
  const choice = app.page.locator("#list li button").filter({ hasText: "Website Student" });
  await expect(choice).toContainText("1 print");
  await expect(choice).not.toContainText("replace");
  await choice.click();
  await expect(app.page.locator("#ready")).toBeVisible();

  expect(await readFile(path.join(app.prints, "templates", "s-00-00-000-005.txt"), "utf8")).toBe("synthetic-print");
  expect(await readFile(path.join(app.prints, "templates", "s-00-00-000-005--2.txt"), "utf8")).toBe("second-capture");
  expect((await app.index()).students[studentId].templateFile).toBe("s-00-00-000-005.txt");
});

test("the reader keeps five checked samples in one row in both languages", async ({ app }, testInfo) => {
  const { page } = app;
  await captureUnknown(app);
  await addScans(app, ["second", "third", "fourth", "fifth"]);
  await expect(page.locator("#place")).toHaveAttribute("data-cue", "now");
  for (const language of ["en", "ar"]) {
    if (language === "ar") {
      await page.locator("#settings").click();
      await page.locator("#settings-language").selectOption(language);
      await page.locator("#cancel").click();
      await app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(900, 680));
      await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(900);
    }
    const samples = page.locator("#prints-ready .scan-sample");
    await expect(samples.locator("svg")).toHaveCount(5);
    const tops = await samples.evaluateAll((items) => items.map((item) => item.offsetTop));
    expect(new Set(tops).size).toBe(1);
    await expect(page.locator("#enroll-done")).toBeInViewport({ ratio: 1 });
    await page.locator(".scanner-card").screenshot({ path: testInfo.outputPath(`reader-five-${language}.png`) });
  }
});

test("Done saves three kept scans as separate files locally", async ({ app }) => {
  await app.ready();
  await captureUnknown(app, "primary");
  await app.page.keyboard.press("Control+m");
  app.enqueue({ template: "extra-one" });
  app.enqueue({ template: "extra-two" });
  await expect(app.page.locator("#enroll-done")).toHaveText("Done · 3 scans");
  await expect(app.page.locator("#prints-ready .scan-sample svg")).toHaveCount(3);
  await expect(app.page.locator("#place")).toHaveAttribute("data-complete", "kept");
  await app.page.keyboard.press("Control+Enter");
  await expect(app.page.locator("#pending")).toBeVisible();
  await chooseStudent(app);

  const names = (await app.files()).sort();
  expect(names).toEqual(["s-bouty-9--2.txt", "s-bouty-9--3.txt", "s-bouty-9.txt"]);
  expect(await readFile(path.join(app.prints, "templates", "s-bouty-9.txt"), "utf8")).toBe("primary");
  expect(await readFile(path.join(app.prints, "templates", "s-bouty-9--2.txt"), "utf8")).toBe("extra-one");
  expect(await readFile(path.join(app.prints, "templates", "s-bouty-9--3.txt"), "utf8")).toBe("extra-two");
});

test("fingerprint photos survive restart, align with kept captures, and delete with the student", async ({ app }, testInfo) => {
  await app.seedPrint("bouty:10", "Another Student", "s-legacy.txt");
  await app.restart();
  await app.ready();

  await captureUnknown(app, "primary-with-photo");
  await app.page.locator("#more-scans").click();
  app.enqueue({ template: "sample-without-photo", noImage: true });
  app.enqueue({ template: "sample-with-photo" });
  await expect(app.page.locator("#enroll-done")).toHaveText("Done · 3 scans");
  await app.page.locator("#enroll-done").click();
  await chooseStudent(app);

  const directory = path.join(app.prints, "photos");
  expect((await readdir(directory)).sort()).toEqual(["s-bouty-9--3.txt.jpg", "s-bouty-9.txt.jpg"]);
  await app.restart();

  const { page } = app;
  await expect(page.locator("#ready")).toBeVisible();
  let photo;
  for (const language of ["en", "ar"]) {
    await page.locator("#settings").click();
    await page.locator("#settings-language").selectOption(language);
    await page.locator("#cancel").click();
    await page.locator("#prints-nav").click();
    const inventory = page.locator("#prints-list");
    const thumb = inventory.locator("button.print-preview");
    await expect(thumb).toHaveCount(1);
    await expect.poll(() => thumb.locator("img").evaluate((image) => image.naturalWidth)).toBe(1);
    await expect(inventory.getByText("Another Student")).toBeVisible();
    await expect(inventory.locator("span.print-preview")).toHaveCount(1);
    await expect(inventory).not.toContainText(/bouty:|s-legacy/);
    photo = await thumb.locator("img").getAttribute("src");
    expect(photo).toMatch(/^print:\/\/gallery\/[a-f0-9]{64}\.jpg$/);
    await page.screenshot({ path: testInfo.outputPath(`fingerprints-${language}.png`) });

    await thumb.click();
    const dialog = page.getByRole("dialog", { name: "Website Student" });
    await expect(dialog.locator("img")).toHaveCount(2);
    await expect.poll(() => dialog.locator("img").evaluateAll((images) => images.map((image) => image.naturalWidth))).toEqual([1, 1]);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(thumb).toBeFocused();
    if (language === "en") await page.locator("#attendance").click();
  }

  const row = page.locator("#prints-list li").filter({ hasText: "Website Student" });
  await row.locator("button.danger").click();
  await page.locator("#confirm-ok").click();
  await expect(row).toHaveCount(0);
  expect(await readdir(directory)).toEqual([]);
  expect(await app.electron.evaluate(async ({ net }, url) => (await net.fetch(url)).status, photo)).toBe(404);
  await expect(page.locator("#prints-list")).toContainText("Another Student");
});

test("Rescan replaces only the latest kept capture", async ({ app }) => {
  await app.ready();
  await captureUnknown(app, "keep-first");
  await addScans(app, ["discard-latest"]);
  await app.page.locator("#enroll-done").click();
  await expect(app.page.locator("#pending")).toBeVisible();
  await app.page.locator("#rescan").click();
  await expect(app.page.locator("#enroll-done")).toHaveText("Done · 1 scan");

  app.enqueue({ template: "keep-replacement" });
  await expect(app.page.locator("#enroll-done")).toHaveText("Done · 2 scans");
  await app.page.locator("#enroll-done").click();
  await expect(app.page.locator("#pending")).toBeVisible();
  await chooseStudent(app);

  expect(await app.files()).toEqual(expect.arrayContaining(["s-bouty-9.txt", "s-bouty-9--2.txt"]));
  expect(await app.files()).toHaveLength(2);
  expect(await readFile(path.join(app.prints, "templates", "s-bouty-9--2.txt"), "utf8")).toBe("keep-replacement");
  expect(await app.files()).not.toContain("s-bouty-9--3.txt");
});

test("unassigned scans collected after More are dropped when the app restarts", async ({ app }) => {
  await app.ready();
  await captureUnknown(app, "first-kept-scan");
  await app.page.locator("#more-scans").click();
  app.enqueue({ template: "second-kept-scan" });
  await expect(app.page.locator("#enroll-done")).toHaveText("Done · 2 scans");
  expect(await app.files()).toEqual([]);

  await app.restart();
  await app.ready();
  await expect(app.page.locator("#pending")).toBeHidden();
  expect(await app.files()).toEqual([]);
  expect((await app.index()).pending).toBeNull();
});

test("cancel confirmation drops pending scans and keeps prints already enrolled", async ({ app }, testInfo) => {
  await app.ready();
  await app.seedPrint(id1, "\u0623\u062d\u0645\u062f \u0637\u0627\u0644\u0628");
  await captureUnknown(app, "waiting-to-assign");
  const priorFiles = await app.files();

  const { page } = app;
  async function showCancelHint(button) {
    await expect(button).toHaveAttribute("aria-keyshortcuts", "Control+D");
    const hint = () => button.evaluate(el => getComputedStyle(el, "::after").content);
    await expect.poll(hint).toBe("none");
    await page.keyboard.down("Control");
    await expect.poll(hint).toContain('"D"');
  }

  const cancel = page.locator("#discard-scans");
  for (const language of ["en", "ar"]) {
    if (language === "ar") {
      await page.locator("#settings").click();
      await page.locator("#settings-language").selectOption(language);
      await page.locator("#cancel").click();
    }
    await expect(page.locator("#search")).toBeFocused();
    await showCancelHint(cancel);
    await page.screenshot({ path: testInfo.outputPath(`cancel-${language}.png`), animations: "disabled" });
    await page.keyboard.press("d");
    await page.keyboard.up("Control");
    await expect(page.locator("#confirm")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#confirm")).toBeHidden();
    await expect(cancel).toBeFocused();
    expect(await app.files()).toEqual(priorFiles);
  }

  await page.keyboard.press("Control+m");
  const collecting = page.locator("#enroll-cancel");
  await showCancelHint(collecting);
  await page.keyboard.press("d");
  await page.keyboard.up("Control");
  await expect(page.locator("#confirm")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(collecting).toBeFocused();
  await page.keyboard.press("Control+d");
  await page.locator("#confirm-ok").click();
  await expect(app.page.locator("#ready")).toBeVisible();
  expect(await app.files()).toEqual(priorFiles);
  expect((await app.index()).pending).toBeNull();
});

test("deleting one student's fingerprints preserves the other student's local files", async ({ app }) => {
  await app.ready();
  await app.seedPrint(id1, "Website Student");
  await app.seedPrint(id2, "Second Student");
  await app.restart();
  await app.ready();
  await app.page.locator("#prints-nav").click();
  const row = app.page.locator("#prints-list li").filter({ hasText: "Second Student" });
  await row.getByRole("button", { name: "Delete", exact: true }).click();
  await app.page.locator("#confirm-ok").click();
  await expect.poll(app.files).toEqual(["s-00-00-000-005.txt"]);
  await expect.poll(async () => (await app.index()).students[id2]).toMatchObject({ templateFile: "", capturedAt: "" });
  expect(app.sheets.requests).toEqual([]);
});

test.describe("configured Sheets backup", () => {
  test.use({ fixtureOptions: { config: { fingerprintSheetGid: 3 } } });

  test("fingerprints back up after a Sheets outage without duplicating on restart", async ({ app }) => {
    app.sheets.offline = true;
    await app.seedPrint(studentId, "Website Student", "s-00-00-000-005.txt");
    await app.restart();
    await app.ready();
    await captureUnknown(app, "backup-sample");
    await chooseStudent(app);
    await expect.poll(() => app.sheets.requests.length).toBeGreaterThan(0);

    const backedUp = () => app.sheets.grid("FingerPrints").rows.slice(1).map((row) => row.slice(0, 2)).sort();
    expect(backedUp()).toEqual([]);
    expect(await app.files()).toHaveLength(2);
    app.sheets.offline = false;
    await expect.poll(backedUp).toEqual([[studentId, "backup-sample"], [studentId, "synthetic-print"]]);

    const before = app.sheets.requests.length;
    await app.restart();
    await expect.poll(() => app.sheets.requests.slice(before).some((request) => request.url.includes("/values/"))).toBe(true);
    expect(backedUp()).toHaveLength(2);
    expect(app.sheets.requests.filter((request) => request.method === "POST")).toHaveLength(1);
  });
});

test("the full Ashbal student form saves before linking the fingerprint and keeps its ID on retry", async ({ app }) => {
  await app.ready();
  await captureUnknown(app);
  const name = "New Ashbal Student";
  const profile = {
    firstName: "New Ashbal", lastName: "Student", fatherName: "Example", birthYear: 2011,
    whatsapp: "+999123456789", location: "Example District", teacherId: enrollmentTeacher.id, active: false,
  };
  const openForm = async () => {
    await app.page.getByText("Add a student in Ashbal", { exact: true }).click();
    await app.page.getByLabel("First name").fill(profile.firstName);
    await app.page.getByLabel("Last name").fill(profile.lastName);
    await app.page.getByLabel("Father's name").fill(profile.fatherName);
    await app.page.getByLabel("Birth year").fill("٢٠١١");
    await app.page.getByLabel("WhatsApp number").fill(profile.whatsapp);
    await app.page.getByLabel("Location").fill(profile.location);
    await app.page.getByLabel("Active", { exact: true }).uncheck();
    await app.page.getByRole("button", { name: "Load teachers" }).click();
    await app.page.getByRole("combobox", { name: "Teacher" }).selectOption({ label: enrollmentTeacher.name });
  };
  const submit = () => app.page.getByRole("button", { name: "Save student and fingerprint" }).click();
  const requests = () => app.electron.evaluate(() => globalThis.ashbalTestStudentRequests);
  await openForm();
  await app.page.getByLabel("Birth year").fill("1899");
  await submit();
  await expect(app.page.locator("#error")).toHaveText("Enter a birth year between 1900 and the current year.");
  expect(await requests()).toEqual([]);
  await app.page.getByLabel("Birth year").fill("٢٠١١");

  await app.electron.evaluate(() => { globalThis.ashbalTestSubject = "other-account"; });
  await submit();
  await expect(app.page.locator("#error")).toHaveText("Choose the same Ashbal account you use in this app.");
  expect(await requests()).toEqual([]);

  await app.electron.evaluate(() => {
    globalThis.ashbalTestSubject = "test-account";
    globalThis.ashbalTestStudentError = 503;
  });
  await submit();
  await expect(app.page.locator("#error")).toHaveText("Could not confirm student creation in Ashbal. Retry with the same details.");
  const [student] = await requests();
  expect(student).toEqual({ studentId: expect.stringMatching(/^[0-9a-f-]{36}$/), ...profile });
  const index = await app.index();
  expect(index.students[student.studentId]).toBeUndefined();
  expect(index.pending.ashbalStudent).toEqual({ owner: expect.any(String), id: student.studentId });
  expect(await app.files()).not.toContain(`s-${student.studentId}.txt`);

  await app.restart();
  await openForm();
  await submit();
  await expect(app.page.locator("#last-name")).toHaveText(name);
  expect(await requests()).toEqual([student]);
  const templateFile = `s-${student.studentId}.txt`;
  expect((await app.index()).students[student.studentId]).toMatchObject({ studentId: student.studentId, studentName: name, templateFile });
  expect(await readFile(path.join(app.prints, "templates", templateFile), "utf8")).toBe("new-print");
  await app.restart();
  await expect(app.page.locator("#today-list")).toContainText(name);
  await app.page.locator("#mark-manual").click();
  await expect(app.page.locator("#manual-list")).toContainText(name);
});
