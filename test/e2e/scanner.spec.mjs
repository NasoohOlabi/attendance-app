import { test, expect } from "./fixtures/app.mjs";

test("a stalled finger prompts a lift and a second touch completes the same scan", async ({ app }, testInfo) => {
  await app.ready();
  const prompt = app.page.locator("#place-label");
  app.enqueue({ events: [
    { line: "finger=detected" },
    { line: "finger=removed", delayMs: 5_000 },
    { line: "finger=detected", delayMs: 1_000 },
  ], hangMs: 1_000 });
  await expect(prompt).toHaveText("Hold still");
  await expect(prompt).toHaveText("Lift and place your finger again", { timeout: 4_000 });
  await expect(prompt).toBeInViewport({ ratio: 1 });
  await app.page.screenshot({ path: testInfo.outputPath("en-retry.png"), animations: "disabled" });
  await expect(prompt).toHaveText("Place your finger");
  await expect(prompt).toHaveText("Hold still");
  await expect(app.page.locator("#pending")).toBeVisible();
  expect(app.captures.filter(event => event.type === "started")).toHaveLength(1);
});

test("a late capture still succeeds after the Arabic retry prompt", async ({ app }, testInfo) => {
  const { page } = app;
  await page.locator("#settings").click();
  await page.locator("#settings-language").selectOption("ar");
  await page.locator("#cancel").click();
  await app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(900, 680));
  await page.emulateMedia({ reducedMotion: "reduce" });
  app.enqueue({ hangMs: 4_000 });
  const prompt = page.locator("#place-label");
  await expect(prompt).toHaveText("ثبّت إصبعك");
  await expect(prompt).toHaveText("ارفع إصبعك ثم ضعه مجددًا");
  await expect(prompt).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: testInfo.outputPath("ar-retry.png"), animations: "disabled" });
  await expect(page.locator("#pending")).toBeVisible();
});

test.describe("downloaded update", () => {
  test.use({ fixtureOptions: { update: true } });
  test("background updates retry silently and release the idle scanner only on Install & Restart", async ({ app }) => {
    await expect(app.page.locator("#place")).toHaveAttribute("data-cue", "now");
    const restart = app.page.locator("#update");
    await expect(restart).toHaveText("Downloading update… 42%");
    await expect(restart).toBeDisabled();
    await expect(app.page.getByRole("dialog")).toHaveCount(0);
    await expect(app.page.locator("#error")).toBeHidden();
    await app.page.evaluate(() => window.attendance.installUpdate());
    await app.page.keyboard.press("Control+f");
    await expect(app.page.locator("#manual-search")).toBeFocused();
    await app.electron.evaluate(() => globalThis.finishUpdateDownload());
    await expect(restart).toHaveText("Install & Restart");
    await expect(app.page.locator("#manual-search")).toBeFocused();
    await app.page.evaluate(() => window.attendance.checkForUpdates());
    expect(await app.electron.evaluate(() => [globalThis.downloadAttempts, globalThis.installCalls, globalThis.installsOnQuit()]))
      .toEqual([2, 0, false]);
    expect(app.captures).toHaveLength(1);
    await restart.click();
    await expect.poll(() => app.electron.evaluate(() => globalThis.installCalls), { timeout: 5_000 }).toBe(1);
    expect(await app.electron.evaluate(() => globalThis.installArgs)).toEqual([true, true]);
    expect(app.captures[1]).toMatchObject({ type: "exited", pid: app.captures[0].pid });
    await restart.click();
    await expect(app.page.locator("#error")).toBeHidden();
    expect(await app.electron.evaluate(() => globalThis.installCalls)).toBe(1);
  });

  test("Install & Restart works in both layouts and protects pending scans", async ({ app }, testInfo) => {
    const { page } = app;
    const update = page.locator("#update");
    await expect(update).toContainText("42%");
    await app.electron.evaluate(() => globalThis.finishUpdateDownload());
    for (const [lang, label] of [["en", "Install & Restart"], ["ar", "تثبيت وإعادة التشغيل"]]) {
      await page.keyboard.press("Control+4");
      await page.locator("#settings-language").selectOption(lang);
      await page.locator("#cancel").click();
      await expect(update).toHaveText(label);
      for (const width of [1120, 900]) {
        await app.electron.evaluate(({ BrowserWindow }, width) => {
          BrowserWindow.getAllWindows()[0].setSize(width, width === 900 ? 680 : 800);
        }, width);
        await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width);
        await expect(update).toBeInViewport({ ratio: 1 });
        await page.screenshot({ path: testInfo.outputPath(`${lang}-install-${width}.png`), animations: "disabled" });
      }
    }
    app.enqueue();
    await expect(page.locator("#pending")).toBeVisible();
    await update.click();
    await expect(page.locator("#error")).toHaveText("أكمل المسح الحالي قبل تثبيت التحديث.");
    await expect(page.locator("#pending")).toBeVisible();
    expect(await app.electron.evaluate(() => globalThis.installCalls)).toBe(0);
  });
});

test("quitting interrupts a finger-down capture and releases the reader for restart", async ({ app }) => {
  app.enqueue({ hangMs: 30_000 });
  await expect(app.page.locator("#place")).toHaveAttribute("data-cue", "hold");
  const started = Date.now();
  await app.restart();
  const release = app.captures.find((event) => event.type === "exited");
  expect(release.pid).toBe(app.captures[0].pid);
  expect(release.at - started).toBeLessThan(5_000);
  await app.ready();
  app.enqueue();
  await expect(app.page.locator("#pending")).toBeVisible();
});

test("score seven opens enrollment, while score eight matches even when the scanner exits one", async ({ app }) => {
  await app.ready();
  await app.seedPrint("00 00 000 005", "Ahmed Student");
  await app.restart();
  await app.ready();

  app.enqueue({ matchSid: "s-00-00-000-005", score: 7 });
  await expect(app.page.locator("#pending")).toBeVisible();
  await app.page.locator("#discard-scans").click();
  await app.page.locator("#confirm-ok").click();
  await expect(app.page.locator("#ready")).toBeVisible();

  app.enqueue({ matchSid: "s-00-00-000-005", score: 8, exitCode: 1 });
  await expect(app.page.locator("#last-name")).toHaveText("Ahmed Student");
  await expect(app.page.locator("#today-count")).toHaveText("1");
  await expect(app.page.locator("#pending")).toBeHidden();
});

test("fragmented UTF-8 scanner output still identifies an Arabic roster name", async ({ app }) => {
  await app.ready();
  const name = "\u0633\u0644\u0645\u0649 \u0637\u0627\u0644\u0628\u0629";
  await app.seedPrint("00 00 000 005", name);
  await app.restart();
  await app.ready();

  app.enqueue({ matchSid: "s-00-00-000-005", score: 24, fragmentUtf8: true });
  await expect(app.page.locator("#last-name")).toHaveText(name);
  await expect(app.page.locator("#last-name")).toHaveAttribute("dir", "auto");
  await expect(app.page.locator("#today-list .today-name")).toHaveText(name);
});

test("a legacy ID stored as a name displays a generic student label", async ({ app }) => {
  const legacyId = "00 00 000 005";
  await app.seedPrint(legacyId, legacyId);
  app.enqueue({ matchSid: "s-00-00-000-005" });
  await expect(app.page.locator("#last-name")).toHaveText("Student");
  await expect(app.page.locator("#trace .log-match")).toHaveText("Matched");
  await expect(app.page.locator("#today-list .today-name")).toHaveText("Student");
  await expect(app.page.locator("#ready")).not.toContainText(legacyId);
  await app.page.locator(".today-undo").click();
  await expect(app.page.locator("#confirm")).not.toContainText(legacyId);
  await app.page.locator("#confirm-ok").click();
  await expect(app.page.locator("#today-count")).toHaveText("0");
});

test("a timed-out capture neither marks attendance nor opens enrollment, and the next capture works", async ({ app }) => {
  await app.ready();
  await app.seedPrint("00 00 000 005", "Ahmed Student");
  await app.restart();
  await app.ready();

  const before = app.captures.length;
  const completed = () => app.captures.slice(before).filter((capture) => capture.type === "exited");
  app.enqueue({ error: "timeout", exitCode: 2 });
  await expect.poll(completed).toHaveLength(1);
  expect(completed()[0].exitCode).toBe(2);
  await expect(app.page.locator("#trace")).toContainText("Scan timed out");
  await expect(app.page.locator("#pending")).toBeHidden();
  await expect(app.page.locator("#today-count")).toHaveText("0");

  app.enqueue({ matchSid: "s-00-00-000-005", score: 20 });
  await expect(app.page.locator("#last-name")).toHaveText("Ahmed Student");
  await expect(app.page.locator("#today-count")).toHaveText("1");
  expect(completed()).toHaveLength(2);
  expect(completed()[1].pid).toBe(completed()[0].pid);
  const starts = app.captures.filter((capture) => capture.type === "started");
  expect(starts.at(-1).at - completed()[0].at).toBeGreaterThanOrEqual(1_900);
});

test("the print protocol serves the current capture and rejects an unknown slot", async ({ app }) => {
  await app.ready();
  app.enqueue({ template: "protocol-image-check" });
  await expect(app.page.locator("#pending")).toBeVisible();

  await expect.poll(() => app.page.locator("#prints-pending img").evaluate((image) => image.naturalWidth)).toBe(1);
  const missing = await app.electron.evaluate(async ({ net }) => {
    const response = await net.fetch("print://scan/999.jpg");
    return { status: response.status, body: await response.text() };
  });
  expect(missing).toEqual({ status: 404, body: "Not found" });
});

test.describe("scanner watchdog", () => {
  test.use({ fixtureOptions: { config: { scanTimeoutSeconds: 1 } } });
  test("a hung fake capture respects both timeout windows before the host stops it", async ({ app }) => {
    await app.ready();
    app.enqueue({ hangMs: 10_000 });
    await expect(app.page.locator("#trace")).toContainText("Took too long");
    // The host starts its watchdog before the worker can report its PID to the fixture.
    await expect.poll(() => {
      const stopped = app.transcript.join("").match(/Stopped a capture that ran too long · (\d+)s/);
      return Number(stopped?.[1]);
    }).toBeGreaterThanOrEqual(7);
    await expect(app.page.locator("#pending")).toBeHidden();
    await expect(app.page.locator("#today-count")).toHaveText("0");
    app.enqueue({ template: "capture-after-watchdog" });
    await expect(app.page.locator("#pending")).toBeVisible();
    const attempts = app.captures.filter((capture) => capture.type === "started");
    expect(attempts[1].pid).not.toBe(attempts[0].pid);
  });
});
