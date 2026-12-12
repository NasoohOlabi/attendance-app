import { readFile } from "node:fs/promises";
import path from "node:path";
import { loadIndex, putStudent, saveIndex } from "../../src/store.mjs";
import { test, expect } from "./fixtures/app.mjs";

async function pickEnvironment(app, mode) {
  const { page } = app;
  await page.locator("#settings").click();
  await page.locator("#local-" + mode).click();
  await expect(page.locator("#ready")).toBeVisible();
  expect((await app.state()).localEnvironment).toBe(mode);
}

test("Dev keeps a separate roster and attendance across switches and restarts", async ({ app }) => {
  const prodBefore = await app.index();
  const devRoot = path.join(app.home, "Masjid", "dev");
  const devPrints = path.join(devRoot, "fingerprints");
  const devStudent = { studentId: "123", studentName: "Dev Student" };
  const { page, electron } = app;
  await electron.evaluate(() => { globalThis.ashbalTestLocalOffline = true; });
  await expect(page.locator("#place")).toHaveAttribute("data-cue", "now");
  await pickEnvironment(app, "dev");
  expect(app.captures[1]).toMatchObject({ type: "exited", pid: app.captures[0].pid });
  const connection = page.getByRole("status").filter({ hasText: "Local Ashbal" });
  await expect(connection).toContainText("Local Ashbal is offline");
  await expect(connection).toContainText("127.0.0.1:5173");
  expect((await app.state()).ashbal.name).toBe("");
  expect((await app.state()).fingerprintDir).toBe(devPrints);
  const launches = await electron.evaluate(() => {
    globalThis.ashbalExpectedIssuer = "http://127.0.0.1:5173/api/auth";
    globalThis.ashbalTestSubject = "local-account";
    globalThis.ashbalTestHold = true;
    return globalThis.ashbalTestLaunches;
  });
  await page.locator("#settings").click();
  await expect(connection).toContainText("Local Ashbal is offline");
  await electron.evaluate(() => { globalThis.ashbalTestLocalOffline = false; });
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(connection).toContainText("Local Ashbal is online");
  await expect(connection).toContainText("Sign in to Ashbal in Settings to load courses.");
  await page.locator("#sign-in-ashbal").click();
  await expect.poll(() => electron.evaluate(() => globalThis.ashbalTestLaunches)).toBe(launches + 1);
  expect(await electron.evaluate(() => globalThis.ashbalComplete({
    iss: "https://albouti.up.railway.app/api/auth",
  }))).toBe(400);
  expect(await electron.evaluate(() => globalThis.ashbalComplete())).toBe(200);
  await expect(page.locator("#ashbal-name")).toHaveText("Other Account");
  await expect(connection).toContainText("Select Load Ashbal courses in Settings to show the course picker.");
  await page.locator("#cancel").click();

  const devIndex = await loadIndex(devPrints);
  expect(devIndex.students).toEqual({});
  putStudent(devIndex, devStudent);
  await saveIndex(devPrints, devIndex);
  await app.restart();
  expect((await app.state()).localEnvironment).toBe("dev");

  const { page: restartedPage } = app;
  expect((await app.state()).ashbal.name).toBe("Other Account");
  await app.electron.evaluate(() => {
    globalThis.ashbalExpectedIssuer = "http://127.0.0.1:5173/api/auth";
    globalThis.ashbalTestSubject = "local-account";
  });
  await restartedPage.locator("#mark-manual").click();
  await expect(restartedPage.locator("#manual-list button")).toHaveCount(1);
  await restartedPage.locator("#manual-list").getByRole("button", { name: "Dev Student", exact: true }).click();
  await restartedPage.locator("#confirm-ok").click();
  await expect(restartedPage.locator("#today-list")).toContainText("Dev Student");
  await expect(restartedPage.locator("#last")).toContainText("Link this fingerprint in Fingerprints");
  const marks = JSON.parse(await readFile(path.join(devRoot, "config", "local-attendance.json"), "utf8"));
  expect(marks).toEqual([expect.objectContaining({ studentId: devStudent.studentId, kind: "present" })]);

  app.enqueue({ score: 0 });
  await expect(restartedPage.locator("#pending")).toBeVisible();
  await restartedPage.getByText("Add a student in Ashbal", { exact: true }).click();
  await restartedPage.getByLabel("First name").fill("Dev");
  await restartedPage.getByLabel("Last name").fill("Enrollment");
  await restartedPage.getByLabel("Location").fill("Example District");
  await restartedPage.getByRole("button", { name: "Save student and fingerprint" }).click();
  await expect(restartedPage.locator("#last-name")).toHaveText("Dev Enrollment");
  const students = await app.electron.evaluate(() => globalThis.ashbalTestStudentRequests);
  expect(students).toEqual([
    expect.objectContaining({ firstName: "Dev", lastName: "Enrollment", location: "Example District" }),
  ]);
  await restartedPage.locator("#last-name").getByRole("button", { name: "Dev Enrollment" }).click();
  await expect.poll(() => app.electron.evaluate(() => globalThis.ashbalTestBrowserLinks)).toEqual([
    `http://127.0.0.1:5173/?page=app&tab=attendance&view=student&student=${students[0].studentId}`,
  ]);

  await pickEnvironment(app, "prod");
  expect((await app.state()).ashbal.name).toBe("Ashbal Example");
  await expect(restartedPage.locator("#today-count")).toHaveText("0");
  expect(await app.index()).toEqual(prodBefore);
  await pickEnvironment(app, "dev");
  await expect(restartedPage.locator("#today-list")).toContainText("Dev Student");
  await restartedPage.locator("#settings").click();
  await restartedPage.locator("#load-ashbal-courses").click();
  await expect(restartedPage.locator("#ashbal-status")).toHaveText("Signed in to Ashbal");
  await restartedPage.locator("#cancel").click();
  await expect(restartedPage.getByRole("combobox", { name: "Course" })).toHaveValue("dawn");
});

test("an unfinished enrollment prevents switching to Local dev", async ({ app }) => {
  await app.ready();
  app.enqueue({ template: "production-pending" });
  const { page } = app;
  await expect(page.locator("#pending")).toBeVisible();
  const originalIndex = await app.index();

  await page.locator("#settings").click();
  await page.locator("#local-dev").click();
  await expect(page.locator("#error")).toHaveText("Finish or discard the current enrollment before changing environments.");
  await expect(page.locator("#local-prod")).toHaveAttribute("aria-pressed", "true");
  await page.locator("#cancel").click();
  await expect(page.locator("#pending")).toBeVisible();
  expect(await app.index()).toEqual(originalIndex);
  expect(await readFile(path.join(app.prints, "pending.txt"), "utf8")).toBe("production-pending");
});
