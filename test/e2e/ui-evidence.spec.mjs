import { test, expect } from "./fixtures/app.mjs";
import { mkdir } from "node:fs/promises";
import path from "node:path";

test("screens use the selected language and direction", async ({ app }, testInfo) => {
  const page = app.page;
  const folder = process.env.ATTENDANCE_UI_EVIDENCE || testInfo.outputPath("screenshots");
  const resize = (size) => app.electron.evaluate(({ BrowserWindow }, [width, height]) => {
    BrowserWindow.getAllWindows()[0].setSize(width, height);
  }, size);
  await mkdir(folder, { recursive: true });
  for (const [lang, direction, dashboard] of [["en", "ltr", "Dashboard"], ["ar", "rtl", "لوحة المعلومات"]]) {
    async function capture(name) {
      if (lang === "ar") {
        const untranslated = await page.locator("[data-i18n]:visible").evaluateAll((elements) => elements
          .map((element) => ({ displayed: element.textContent.trim(), source: element.dataset.i18n }))
          .filter(({ displayed, source }) => displayed === source)
          .map(({ source }) => source));
        expect(untranslated).toEqual([]);
      }
      await page.screenshot({ path: path.join(folder, `${lang}-${name}.png`), animations: "disabled" });
    }

    await page.locator("#settings").click();
    await page.locator("#settings-language").selectOption(lang);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page.locator("html")).toHaveAttribute("dir", direction);
    await expect(page.locator("#config")).toBeVisible();
    await capture("settings");
    await resize([900, 680]);
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(900);
    await expect(page.locator("#settings-language")).toBeInViewport({ ratio: 1 });
    await expect(page.locator("#settings-font")).toBeInViewport({ ratio: 1 });
    await capture("settings-minimum-width");
    await resize([1120, 800]);
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(1120);
    const scannerPath = page.locator("#cfg-exe");
    await scannerPath.scrollIntoViewIfNeeded();
    await scannerPath.focus();
    const bounds = await scannerPath.evaluate((field) => {
      const input = field.getBoundingClientRect();
      const browse = field.nextElementSibling.getBoundingClientRect();
      const scroll = field.closest(".settings-page").getBoundingClientRect();
      return {
        width: input.width,
        sameRow: Math.abs(input.top - browse.top) < 4,
        insidePanel: input.left >= scroll.left && input.right <= scroll.right &&
          browse.left >= scroll.left && browse.right <= scroll.right &&
          input.top >= scroll.top && input.bottom <= scroll.bottom,
        direction: getComputedStyle(field).direction,
      };
    });
    expect(bounds).toEqual({ width: expect.any(Number), sameRow: true, insidePanel: true, direction: "ltr" });
    expect(bounds.width).toBeGreaterThan(240);
    const save = page.locator("#save");
    await save.scrollIntoViewIfNeeded();
    await expect(save).toBeInViewport({ ratio: 1 });
    await capture("settings-scanner-path");
    await page.locator("#clear-prints").scrollIntoViewIfNeeded();
    await capture("settings-scanner");
    await page.locator("#clear-prints").click();
    await expect(page.locator("#confirm")).toBeVisible();
    await expect(page.locator("#confirm-cancel")).toBeFocused();
    await capture("confirmation");
    await page.keyboard.press("Escape");
    await expect(page.locator("#confirm")).toBeHidden();
    await page.locator("#cancel").click();
    await expect(page.locator("#ready")).toBeVisible();
    await capture("attendance");
    await resize([900, 680]);
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(900);
    await expect(page.locator("#manual-search")).toBeInViewport({ ratio: 1 });
    await expect(page.locator("#today-count")).toBeInViewport({ ratio: 1 });
    await capture("attendance-minimum-width");
    await resize([1120, 800]);
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(1120);
    await page.locator("#manual-search").fill("Website");
    await expect(page.locator("#manual-list")).toContainText("Website Student");
    await capture("attendance-search");
    await page.keyboard.press("Escape");
    if (lang === "ar") {
      await page.locator("#attendance").dispatchEvent("keydown", { key: "ب", code: "KeyF", ctrlKey: true });
      await expect(page.locator("#manual-search")).toBeFocused();
    }
    await expect(page.locator("#dashboard")).toHaveAccessibleName(dashboard);
    await page.locator("#dashboard").click();
    await expect(page.locator("#dashboard-view")).toBeVisible();
    await capture("dashboard");
    await page.locator("#dashboard-close").click();
    await page.locator("#prints-nav").click();
    await expect(page.locator("#prints")).toBeVisible();
    await capture("fingerprints");
    await page.locator("#attendance").click();
    app.enqueue({ template: `example-${lang}` });
    await expect(page.locator("#pending")).toBeVisible();
    await capture("enrollment");
    await page.locator("#new-student summary").click();
    const form = page.locator("#new-student-form");
    await form.locator("button[type=submit]").scrollIntoViewIfNeeded();
    await capture("enrollment-ashbal-student");
    await resize([900, 680]);
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(900);
    await form.locator("button[type=submit]").scrollIntoViewIfNeeded();
    await expect(form.locator("button[type=submit]")).toBeInViewport({ ratio: 1 });
    expect(await form.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await capture("enrollment-ashbal-student-minimum-width");
    await resize([1120, 800]);
    await page.locator("#discard-scans").click();
    await page.locator("#confirm-ok").click();
    await expect(page.locator("#ready")).toBeVisible();
  }
});

test("fingerprint rows scroll at the minimum desktop width", async ({ app }, testInfo) => {
  const page = app.page;
  const folder = process.env.ATTENDANCE_UI_EVIDENCE || testInfo.outputPath("screenshots");
  await mkdir(folder, { recursive: true });
  // Keep Electron's minimum width and exercise a short window.
  await app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(900, 680));
  for (let index = 0; index < 22; index++) {
    await app.seedPrint(`audit-${index}`, `Example Student ${String(index + 1).padStart(2, "0")}`);
  }
  await page.locator("#prints-nav").click();
  const rows = page.locator("#prints-list li");
  await expect(rows).toHaveCount(22);
  await page.screenshot({ path: path.join(folder, "en-fingerprints-overflow-start.png"), animations: "disabled" });
  await rows.last().scrollIntoViewIfNeeded();
  await expect(rows.last()).toBeInViewport({ ratio: 1 });
  await expect(rows.first()).not.toBeInViewport();
  await expect(page.locator("#prints-search")).toBeInViewport({ ratio: 1 });
  await expect(page.locator("#settings")).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: path.join(folder, "en-fingerprints-overflow-end.png"), animations: "disabled" });
});

test.describe("keyboard navigation", () => {
  test.use({ fixtureOptions: { signedIn: false } });

  test("holding Ctrl reveals available shortcuts and protects editing and confirmations", async ({ app }, testInfo) => {
    const { page } = app;
    const search = page.locator("#manual-search");
    const badge = (locator) => locator.evaluate(el => getComputedStyle(el, "::after").content);
    const field = page.locator('[data-hint="F"]');
    await page.keyboard.press("Control+4");
    await expect(page.locator("#config")).toBeVisible();
    await page.keyboard.press("Control+l");
    await expect(page.locator("#ashbal-name")).toHaveText("Ashbal Example");
    await page.keyboard.press("Control+1");
    await expect(page.locator("#ashbal-course")).toHaveValue("dawn");
    await page.keyboard.press("Control+k");
    await expect(page.locator("#ashbal-course")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page.locator("#ashbal-course")).toHaveValue("evening");
    for (const name of ["Website Student", "Another Student"]) {
      await page.keyboard.press("Control+f");
      await search.fill(name);
      const choice = page.locator("#manual-list").getByRole("button", { name });
      await expect(choice).toBeVisible();
      await page.keyboard.press("ArrowDown");
      await expect(choice).toBeFocused();
      await page.keyboard.press("Enter");
      await page.locator("#confirm-ok").click();
      await expect(page.locator("#today-list")).toContainText(name);
    }
    const undo = page.locator(".today-undo");
    await expect(undo).toHaveCount(2);
    for (const language of ["en", "ar"]) {
      await page.keyboard.press("Control+4");
      await page.locator("#settings-language").selectOption(language);
      await page.keyboard.press("Control+1");
      await expect(search).toBeVisible();
      if (language === "ar") {
        await app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(900, 680));
        await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(900);
      }
      const bounds = await search.boundingBox();
      await expect.poll(() => badge(field)).toBe("none");
      await page.keyboard.down("Control");
      await expect.poll(() => badge(field)).toContain('"F"');
      expect(await badge(undo.first())).toBe("none");
      expect(await badge(undo.last())).toContain('"Z"');
      expect(await search.boundingBox()).toEqual(bounds);
      await page.screenshot({ path: testInfo.outputPath(`shortcuts-${language}.png`), animations: "disabled" });
      await page.keyboard.up("Control");
      await expect.poll(() => badge(field)).toBe("none");
    }
    await page.keyboard.press("Control+f");
    await page.keyboard.type("abc");
    await page.keyboard.press("Control+z");
    await expect(search).toHaveValue("");
    await expect(page.locator("#confirm")).toBeHidden();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+t");
    await expect(undo.first()).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(undo.last()).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await expect(page.locator("#confirm-name")).toHaveText("Website Student");
    await page.keyboard.press("Escape");
    await expect(page.locator("#confirm")).toBeHidden();
    await page.keyboard.press("Control+z");
    await expect(page.locator("#confirm-name")).toHaveText("Another Student");
    await page.keyboard.press("Control+2");
    await expect(page.locator("#confirm")).toBeVisible();
    await page.locator("#confirm-ok").click();
    await expect(undo).toHaveCount(1);
    await expect(page.locator("#today-list")).toContainText("Website Student");
    await page.keyboard.press("Control+2");
    await expect(page.locator("#dashboard-view")).toBeVisible();
    await page.keyboard.press("Control+3");
    await expect(page.locator("#prints-search")).toBeVisible();
    await page.keyboard.down("Control");
    await expect.poll(() => badge(field)).toContain('"F"');
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await expect.poll(() => badge(field)).toBe("none");
    await page.keyboard.up("Control");
  });

  test("keyboard shortcuts open settings and focus the current search", async ({ app }, testInfo) => {
    const page = app.page;
    await page.locator("#attendance").focus();
    await page.keyboard.press("Tab");
    await expect(page.locator("#dashboard")).toBeFocused();
    await page.keyboard.press("Control+f");
    await expect(page.locator("#manual-search")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#manual-pick")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#manual-pick")).toBeHidden();
    await page.keyboard.press("Control+,");
    await expect(page.locator("#config")).toBeVisible();
    await page.locator("#sign-in-ashbal").focus();
    await page.keyboard.press("Tab");
    await expect(page.locator("#settings-language")).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(page.locator("#sign-in-ashbal")).toBeFocused();
    const folder = process.env.ATTENDANCE_UI_EVIDENCE || testInfo.outputPath("screenshots");
    await mkdir(folder, { recursive: true });
    await page.screenshot({ path: path.join(folder, "en-sign-in-keyboard.png"), animations: "disabled" });
    await page.keyboard.press("Escape");
    await expect(page.locator("#ready")).toBeVisible();
    await page.locator("#prints-nav").click();
    await page.keyboard.press("Control+f");
    await expect(page.locator("#prints-search")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator("#ready")).toBeVisible();
  });
});

test("populated screens show a matched student and local attendance", async ({ app }, testInfo) => {
  const page = app.page;
  const folder = process.env.ATTENDANCE_UI_EVIDENCE || testInfo.outputPath("screenshots");
  await mkdir(folder, { recursive: true });
  const capture = (name) => page.screenshot({ path: path.join(folder, `en-${name}.png`), animations: "disabled" });

  await app.ready();
  await page.locator("#ashbal-course").selectOption("");
  // Finish the capture that started with the previously selected course.
  app.enqueue({ exitCode: 2, events: [] });
  app.enqueue({ template: "example-student" });
  await expect(page.locator("#pending")).toBeVisible();
  await page.keyboard.press("Control+f");
  await expect(page.locator("#search")).toBeFocused();
  await page.keyboard.type("Website");
  const choice = page.locator("#list button").filter({ hasText: "Website Student" });
  await expect(choice).toHaveCount(1);
  await expect(page.locator("#list")).not.toContainText("bouty:9");
  await capture("enrollment-results");
  await choice.click();
  await expect(page.locator("#ready")).toBeVisible();
  app.enqueue({ matchSid: "s-bouty-9", score: 18 });
  await expect(page.locator("#trace .log-match")).toBeVisible();
  await expect(page.locator("#last-name")).toHaveText("Website Student");
  await expect(page.locator("#today-count")).toHaveText("1");
  await expect(page.locator("#ready")).not.toContainText("bouty:9");
  await expect(page.locator("#last-meta")).toHaveText(/^\d{1,2}:\d{2} [AP]M$/);
  await capture("attendance-matched");
  await page.locator("#mark-manual").click();
  await expect(page.locator("#manual-list")).not.toContainText("bouty:9");
  await page.locator("#manual-list").getByRole("button", { name: /Website Student/ }).click();
  await expect(page.locator("#confirm-name")).toHaveText("Website Student");
  await expect(page.locator("#confirm")).not.toContainText("bouty:9");
  await page.locator("#confirm-cancel").click();
  await page.locator("#dashboard").click();
  await expect(page.locator("#trend .trend-day").filter({ hasText: "1" }).first()).toBeVisible();
  await capture("dashboard-populated");
  await page.keyboard.press("Escape");
  await expect(page.locator("#ready")).toBeVisible();
  await page.locator("#prints-nav").click();
  await expect(page.locator("#prints-list")).toContainText("Website Student");
  await capture("fingerprints-populated");
  await page.locator("#settings").click();
  await page.locator("#settings-language").selectOption("ar");
  await page.locator("#attendance").click();
  await expect(page.locator("#ready h1")).toHaveText("الحضور");
  await expect(page.locator("#ready")).not.toContainText("bouty:9");
  await page.screenshot({ path: path.join(folder, "ar-attendance-matched.png"), animations: "disabled" });
});
