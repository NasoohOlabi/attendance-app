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
  await pickEnvironment(app, "dev");
  expect((await app.state()).ashbal.name).toBe("");
  expect((await app.state()).fingerprintDir).toBe(devPrints);

  const devIndex = await loadIndex(devPrints);
  expect(devIndex.students).toEqual({});
  putStudent(devIndex, devStudent);
  await saveIndex(devPrints, devIndex);
  {
    const { page, electron } = app;
    const launches = await electron.evaluate(() => {
      globalThis.ashbalTestHold = true;
      return globalThis.ashbalTestLaunches;
    });
    await page.locator("#settings").click();
    await page.locator("#sign-in-ashbal").click();
    await expect.poll(() => electron.evaluate(() => globalThis.ashbalTestLaunches)).toBe(launches + 1);
    expect(await electron.evaluate(() => globalThis.ashbalComplete({
      iss: "https://albouti.up.railway.app/api/auth",
    }))).toBe(400);
    expect(await electron.evaluate(() => globalThis.ashbalComplete({
      iss: "http://127.0.0.1:5173/api/auth",
    }))).toBe(200);
    await expect(page.locator("#ashbal-name")).toHaveText("Ashbal Dev Example");
  }
  await app.restart();
  expect((await app.state()).localEnvironment).toBe("dev");
  expect((await app.state()).ashbal.name).toBe("Ashbal Dev Example");

  const { page } = app;
  await page.locator("#mark-manual").click();
  await expect(page.locator("#manual-list button")).toHaveCount(1);
  await page.locator("#manual-list").getByRole("button", { name: "Dev Student 123" }).click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#today-list")).toContainText("Dev Student");
  const marks = JSON.parse(await readFile(path.join(devRoot, "config", "local-attendance.json"), "utf8"));
  expect(marks).toEqual([expect.objectContaining({ studentId: devStudent.studentId, kind: "present" })]);

  app.enqueue({ score: 0 });
  await expect(page.locator("#pending")).toBeVisible();
  await page.getByText("Add a student in Ashbal", { exact: true }).click();
  await page.getByLabel("Student name").fill("Dev Enrollment");
  await page.getByRole("button", { name: "Save student and fingerprint" }).click();
  await expect(page.locator("#last-name")).toHaveText("Dev Enrollment");
  expect(await app.electron.evaluate(() => globalThis.ashbalTestStudentIssuer)).toBe("http://127.0.0.1:5173/api/auth");

  await pickEnvironment(app, "prod");
  expect((await app.state()).ashbal.name).toBe("Ashbal Example");
  await expect(page.locator("#today-count")).toHaveText("0");
  expect(await app.index()).toEqual(prodBefore);
  await pickEnvironment(app, "dev");
  await expect(page.locator("#today-list")).toContainText("Dev Student");
});
