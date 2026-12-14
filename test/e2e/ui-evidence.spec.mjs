import { test, expect } from "./fixtures/app.mjs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { attendanceOwner } from "../../src/attendance-storage.mjs";
import { ASHBAL_ISSUER } from "../../src/ashbal-oauth.mjs";

test.describe("long attendance lists", () => {
  const owner = attendanceOwner({ issuer: ASHBAL_ISSUER, sub: "test-account" });
  const courseId = "acedf504-8b5a-4546-b683-9e2955a4decd";
  const roster = Array.from({ length: 25 }, (_, i) => ({
    studentId: `bouty:${i + 1}`, studentName: i === 24 ? "أحمد عبد الرحمن مثال" : `Student ${i + 1}`,
  }));
  test.use({ fixtureOptions: { courses: [{ id: courseId, name: "Dawn" }], seed: {
    students: Object.fromEntries(roster.map(student => [student.studentId, student])),
    attendance: roster.map((student, i) => ({
      ...student, owner, courseId, kind: "present", ashbalSync: "synced",
      at: `2026-10-12T12:${String(i).padStart(2, "0")}:00.000Z`,
    })),
    templates: {},
  } } });

  test("search results scroll independently of the scanner and today's list", async ({ app }, testInfo) => {
    const { page } = app;
    for (const lang of ["en", "ar"]) {
      await page.locator("#settings").click();
      await page.locator("#settings-language").selectOption(lang);
      await page.locator("#cancel").click();
      await page.locator("#mark-manual").click();
      await expect(page.locator("#roster-next")).toBeEnabled();
      for (const width of [1120, 900]) {
        await app.electron.evaluate(({ BrowserWindow }, width) => {
          BrowserWindow.getAllWindows()[0].setSize(width, width === 900 ? 680 : 800);
        }, width);
        await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width);
        const title = await page.locator("#ready h1").boundingBox();
        const picker = await page.locator("#ashbal-course").boundingBox();
        expect(Math.abs(title.y + title.height / 2 - (picker.y + picker.height / 2))).toBeLessThan(2);
        await expect(page.locator("#ashbal-course")).toBeInViewport({ ratio: 1 });
        const [grid, scanner, activity, search, todayCard] = await Promise.all(
          [".attendance-grid", ".scanner-card", ".trace-card", ".manual-search", "#today"]
            .map(selector => page.locator(selector).boundingBox()),
        );
        await expect(page.locator("#trace")).toHaveCSS("scrollbar-width", "none");
        await expect(page.locator("#trace .log-now")).toBeInViewport();
        expect(scanner.x).toBeCloseTo(activity.x, 0);
        expect(scanner.width).toBeCloseTo(activity.width, 0);
        expect(scanner.y + scanner.height).toBeLessThan(activity.y);
        expect(search.width).toBeGreaterThan(Math.max(scanner.width, todayCard.width));
        expect(search.y).toBeCloseTo(scanner.y, 0);
        expect(search.y).toBeCloseTo(todayCard.y, 0);
        expect(search.height).toBeCloseTo(todayCard.height, 0);
        expect(search.y + search.height).toBeCloseTo(grid.y + grid.height, 0);
        const [first, middle, last] = lang === "ar" ? [todayCard, search, scanner] : [scanner, search, todayCard];
        expect(first.x + first.width).toBeLessThan(middle.x);
        expect(middle.x + middle.width).toBeLessThan(last.x);
        for (const selector of ["#place", "#manual-search", "#mark-manual", "#roster-next", "#today-count"]) {
          await expect(page.locator(selector)).toBeInViewport({ ratio: 1 });
        }
        await page.screenshot({ path: testInfo.outputPath(`${lang}-scrollbars-${width}.png`), animations: "disabled" });
        const results = page.locator("#manual-list");
        await expect(page.locator("#roster-actions bdi")).toHaveText("1–15 / 25");
        const today = page.locator("#today-list");
        const latest = today.locator("li").first();
        await expect(latest.locator(".today-name")).toHaveText("أحمد عبد الرحمن مثال");
        await expect(latest.locator(".today-time")).toHaveText("15:24");
        const layout = await latest.evaluate(row => {
          const time = row.querySelector(".today-time");
          const text = document.createRange();
          text.selectNodeContents(time);
          const clock = time.getBoundingClientRect();
          const name = row.querySelector(".today-name").getBoundingClientRect();
          const undo = row.querySelector(".today-undo").getBoundingClientRect();
          return {
            timeFits: Math.abs(clock.width - text.getBoundingClientRect().width) < 1,
            timeRight: clock.left > name.right,
            sameRow: Math.abs(clock.y + clock.height / 2 - (name.y + name.height / 2)) < 1,
            undoLeft: undo.right < name.left,
          };
        });
        expect(layout).toEqual({ timeFits: true, timeRight: true, sameRow: true, undoLeft: lang === "ar" });
        for (const list of [results, today]) {
          expect(await list.evaluate(el => el.scrollHeight > el.clientHeight && el.clientHeight >= 80)).toBe(true);
        }
        await results.locator("button").last().focus();
        await expect(results.locator("button").last()).toBeInViewport({ ratio: 0.98 });
        const resultsOffset = await results.evaluate(el => el.scrollTop);
        expect(resultsOffset).toBeGreaterThan(0);
        expect(await today.evaluate(el => el.scrollTop)).toBe(0);
        await today.evaluate(el => { el.scrollTop = el.scrollHeight; });
        expect(await today.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
        expect(await results.evaluate(el => el.scrollTop)).toBe(resultsOffset);
        await today.evaluate(el => { el.scrollTop = 0; });
        await expect(page.locator("#place")).toBeInViewport({ ratio: 1 });
        await expect(page.locator("#manual-search")).toBeInViewport({ ratio: 1 });
        await expect(page.locator("#today-count")).toBeInViewport({ ratio: 1 });
        await expect(page.locator("#roster-next")).toBeInViewport({ ratio: 1 });
        await results.locator("button").first().focus();
      }
    }

    const today = page.locator("#today-list");
    await today.evaluate(list => { list.scrollTop = list.scrollHeight; });
    expect(await today.evaluate(list => list.scrollTop)).toBeGreaterThan(0);
    await app.seedPrint("bouty:26", "New Arrival");
    app.enqueue({ matchSid: "s-bouty-26", score: 18 });
    await expect(today.locator(".today-name").first()).toHaveText("New Arrival");
    await expect(today.locator(".today-undo").first()).toHaveAttribute("aria-keyshortcuts", "Control+Z");
    expect(await today.evaluate(list => list.scrollTop)).toBe(0);
  });
});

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
    await expect(page.locator(".today-name")).toHaveText(["Another Student", "Website Student"]);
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
      expect(await badge(undo.first())).toContain('"Z"');
      expect(await badge(undo.last())).toBe("none");
      expect(await search.boundingBox()).toEqual(bounds);
      await page.screenshot({ path: testInfo.outputPath(`shortcuts-${language}.png`), animations: "disabled" });
      await page.keyboard.up("Control");
      await expect.poll(() => badge(field)).toBe("none");
    }
    await page.keyboard.press("Control+f");
    // Chromium can split individual keystrokes into different undo groups.
    await page.keyboard.insertText("abc");
    await expect(search).toHaveValue("abc");
    await page.keyboard.press("Control+z");
    await expect(search).toHaveValue("");
    await expect(page.locator("#confirm")).toBeHidden();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+t");
    await expect(undo.first()).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(undo.last()).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(undo.first()).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#confirm-name")).toHaveText("Another Student");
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
    await expect(page.locator("#manual-empty")).toHaveText("Sign in with Ashbal to look up students.");
    await page.keyboard.type("abc");
    await expect(page.locator("#manual-search")).toHaveValue("abc");
    await expect(page.locator("#manual-empty")).toHaveText("Sign in with Ashbal to look up students.");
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
  await page.locator("#ashbal-course").selectOption("");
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
