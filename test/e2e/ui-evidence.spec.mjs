import { test, expect } from "./fixtures/app.mjs";
import { mkdir } from "node:fs/promises";
import path from "node:path";

test("screens use the selected language and direction", async ({ app }, testInfo) => {
  const page = app.page;
  const folder = process.env.ATTENDANCE_UI_EVIDENCE || testInfo.outputPath("screenshots");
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
    await page.locator("#lang-" + lang).click();
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page.locator("html")).toHaveAttribute("dir", direction);
    await expect(page.locator("#config")).toBeVisible();
    await capture("settings");
    await page.locator("#clear-prints").click();
    await expect(page.locator("#confirm")).toBeVisible();
    await expect(page.locator("#confirm-cancel")).toBeFocused();
    await capture("confirmation");
    await page.keyboard.press("Escape");
    await expect(page.locator("#confirm")).toBeHidden();
    await page.locator("#cancel").click();
    await expect(page.locator("#ready")).toBeVisible();
    await capture("attendance");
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
    await page.locator("#discard-scans").click();
    await page.locator("#confirm-ok").click();
    await expect(page.locator("#ready")).toBeVisible();
  }
});
