import { readFile } from "node:fs/promises";
import path from "node:path";
import { loadIndex, putStudent, saveIndex } from "../../src/store.mjs";
import { test, expect } from "./fixtures/app.mjs";

async function pickEnvironment(app, mode) {
  const { page } = app;
  await page.locator("#settings").click();
  await page.locator("#local-" + mode).click();
  app.enqueue({ exitCode: 2, error: "timeout", events: [] });
  await expect(page.locator("#ready")).toBeVisible();
  expect((await app.state()).localEnvironment).toBe(mode);
}

test("Dev keeps a separate roster and attendance across switches and restarts", async ({ app }) => {
  const prodBefore = await app.index();
  const devRoot = path.join(app.home, "Masjid", "dev");
  const devPrints = path.join(devRoot, "fingerprints");
  const devStudent = { studentId: "123", studentName: "Dev Student" };
  const { page, electron } = app;
  await pickEnvironment(app, "dev");
  expect((await app.state()).ashbal.name).toBe("");
  expect((await app.state()).fingerprintDir).toBe(devPrints);
  const launches = await electron.evaluate(() => {
    globalThis.ashbalExpectedIssuer = "http://127.0.0.1:5173/api/auth";
    globalThis.ashbalTestSubject = "local-account";
    globalThis.ashbalTestHold = true;
    return globalThis.ashbalTestLaunches;
  });
  await page.locator("#settings").click();
  await page.locator("#sign-in-ashbal").click();
  await expect.poll(() => electron.evaluate(() => globalThis.ashbalTestLaunches)).toBe(launches + 1);
  expect(await electron.evaluate(() => globalThis.ashbalComplete({
    iss: "https://albouti.up.railway.app/api/auth",
  }))).toBe(400);
  expect(await electron.evaluate(() => globalThis.ashbalComplete())).toBe(200);
  await expect(page.locator("#ashbal-name")).toHaveText("Other Account");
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
  await restartedPage.locator("#manual-list").getByRole("button", { name: "Dev Student 123" }).click();
  await restartedPage.locator("#confirm-ok").click();
  await expect(restartedPage.locator("#today-list")).toContainText("Dev Student");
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
  expect(await app.electron.evaluate(() => globalThis.ashbalTestStudentRequests)).toEqual([
    expect.objectContaining({ firstName: "Dev", lastName: "Enrollment", location: "Example District" }),
  ]);

  await pickEnvironment(app, "prod");
  expect((await app.state()).ashbal.name).toBe("Ashbal Example");
  await expect(restartedPage.locator("#today-count")).toHaveText("0");
  expect(await app.index()).toEqual(prodBefore);
  await pickEnvironment(app, "dev");
  await expect(restartedPage.locator("#today-list")).toContainText("Dev Student");
});
