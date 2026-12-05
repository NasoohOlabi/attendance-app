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
  await app.electron.evaluate(() => {
    globalThis.ashbalExpectedIssuer = "http://127.0.0.1:5173/api/auth";
    globalThis.ashbalTestSubject = "local-account";
  });
  await app.page.locator("#settings").click();
  await app.page.locator("#sign-in-ashbal").click();
  await expect(app.page.locator("#ashbal-name")).toHaveText("Other Account");
  await app.page.locator("#cancel").click();

  const devIndex = await loadIndex(devPrints);
  expect(devIndex.students).toEqual({});
  putStudent(devIndex, devStudent);
  await saveIndex(devPrints, devIndex);
  await app.restart();
  expect((await app.state()).localEnvironment).toBe("dev");

  const { page } = app;
  await page.locator("#mark-manual").click();
  await expect(page.locator("#manual-list button")).toHaveCount(1);
  await page.locator("#manual-list").getByRole("button", { name: "Dev Student 123" }).click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#today-list")).toContainText("Dev Student");
  const marks = JSON.parse(await readFile(path.join(devRoot, "config", "local-attendance.json"), "utf8"));
  expect(marks).toEqual([expect.objectContaining({ studentId: devStudent.studentId, kind: "present" })]);

  await pickEnvironment(app, "prod");
  expect((await app.state()).ashbal.name).toBe("Ashbal Example");
  await expect(page.locator("#today-count")).toHaveText("0");
  expect(await app.index()).toEqual(prodBefore);
  await pickEnvironment(app, "dev");
  await expect(page.locator("#today-list")).toContainText("Dev Student");
});
