import { readFile } from "node:fs/promises";
import path from "node:path";
import { test, expect } from "./fixtures/app.mjs";

test.use({ fixtureOptions: { signedIn: false } });

test("offline namesakes without a course snapshot cannot be selected by name", async ({ app }) => {
  const name = "Same Name";
  await app.seedPrint("446008a3-4f52-4306-9d06-b9ff6b7191fd", name);
  await app.seedPrint("ba484dec-0e0a-43f8-918e-d9afe2da86a9", name);
  await app.page.locator("#settings").click();
  await app.page.locator("#sign-in-ashbal").click();
  await expect(app.page.locator("#ashbal-sync-enabled")).toBeVisible();
  await app.restart({ ashbalOffline: true });
  const { page } = app;
  await page.locator("#manual-search").fill(name);
  await expect(page.locator("#manual-list button:disabled")).toHaveCount(2);
  await page.locator("#manual-search").press("Enter");
  await expect(page.locator("#confirm")).toHaveCount(0);
  app.enqueue({ template: "offline-namesake" });
  await page.locator("#search").fill(name);
  await expect(page.locator("#list button:disabled")).toHaveCount(2);
  await page.locator("#search").press("Enter");
  await expect(page.locator("#pending")).toBeVisible();
  expect((await app.index()).pending).toBeTruthy();
  expect((await app.state()).present).toEqual([]);
});

test("offline attendance and enrollment share the course roster and distinguish namesakes", async ({ app }, testInfo) => {
  const name = "شادي مثال";
  const first = "446008a3-4f52-4306-9d06-b9ff6b7191fd";
  const second = "ba484dec-0e0a-43f8-918e-d9afe2da86a9";
  const third = "6a4ef641-f8e1-4e16-a3ec-e27aae61ff3e";
  const students = [
    { id: first, name, nameQualifier: "سعيد", enrolled: true },
    { id: second, name, nameQualifier: "عمر", enrolled: true },
    { id: third, name: "شاكر مثال", enrolled: false },
  ];
  await app.seedPrint("bouty:9", name);
  await app.seedPrint("bouty:10", name);
  await app.electron.evaluate((_electron, rows) => {
    globalThis.ashbalTestRosters = { dawn: rows, evening: [rows[2]] };
  }, students);
  let page = app.page;
  await page.locator("#settings").click();
  await page.locator("#sign-in-ashbal").click();
  await expect.poll(async () => (await app.state()).ashbal.rosterRevision).toBeGreaterThan(0);
  await page.locator("#cancel").click();
  await page.locator("#manual-search").fill("ah");
  await expect(page.locator("#manual-list button")).toHaveCount(3);
  await expect(page.locator("#manual-list h2")).toHaveText([/Enrolled/, /Not enrolled/]);
  await page.screenshot({ path: testInfo.outputPath("namesakes-en.png") });
  await page.locator("#ashbal-course").selectOption("evening");
  await expect.poll(async () => (await app.state()).ashbal.rosterRevision).toBeGreaterThan(1);
  await expect(page.locator("#manual-list button")).toHaveText(["شاكر مثال"]);
  await page.locator("#ashbal-course").selectOption("dawn");
  await expect(page.locator("#manual-list button")).toHaveCount(3);
  await page.locator("#settings").click();
  await page.locator("#settings-language").selectOption("ar");
  const account = await readFile(path.join(app.home, "Masjid/v1/config/ashbal-account.enc"));
  expect(account.includes(Buffer.from(name))).toBe(false);
  await app.restart({ ashbalOffline: true });
  page = app.page;
  await page.keyboard.press("Control+f");
  await page.locator("#manual-search").fill("ah");
  await expect(page.locator("#manual-list button")).toHaveText(["شادي سعيد مثال", "شادي عمر مثال", "شاكر مثال"]);
  await page.screenshot({ path: testInfo.outputPath("namesakes-ar.png") });
  await page.locator("#manual-search").fill("عمر");
  await expect(page.locator("#manual-list button")).toHaveText(["شادي عمر مثال"]);
  await page.locator("#manual-list button").click();
  await expect(page.locator("#confirm-name")).toHaveText("شادي عمر مثال");
  await page.locator("#confirm-ok").click();
  await expect.poll(async () => (await app.state()).present.map(person => person.studentId)).toEqual([second]);
  app.enqueue({ template: "offline-roster-sample" });
  await expect(page.locator("#pending")).toBeVisible();
  await app.restart({ ashbalOffline: true });
  page = app.page;
  await page.locator("#search").fill("ah");
  expect(await app.electron.evaluate(() => globalThis.ashbalTestLaunches)).toBe(0);
  await expect(page.locator("#pending [aria-keyshortcuts='Control+G']")).toHaveCount(0);
  await expect(page.locator("#list button")).toHaveCount(3);
  await expect(page.locator("#list .enrollment-section")).toHaveCount(2);
  await page.locator("#list button").filter({ hasText: "شادي سعيد مثال" }).click();
  await expect(page.locator("#today-count")).toHaveText("2");
  expect((await app.index()).students[first].studentName).toBe(name);
  expect((await app.index()).students["bouty:9"].templateFile).toBe("s-bouty-9.txt");
});
