import { test, expect } from "./fixtures/app.mjs";
import { readFile } from "node:fs/promises";
import path from "node:path";

async function openSettings(page) {
  await page.locator("#settings").click();
  await expect(page.locator("#config")).toBeVisible();
}

test("settings cancel discards edits", async ({ app }) => {
  const before = await readFile(app.configPath, "utf8");
  await openSettings(app.page);
  const scanner = app.page.getByRole("region", { name: "Scanner" });
  await scanner.getByRole("textbox", { name: "Scanner program" }).fill("unsaved-scanner");
  await scanner.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(app.page.locator("#ready")).toBeVisible();
  expect(await readFile(app.configPath, "utf8")).toBe(before);
});

test("settings save keeps Production selected without requiring Sheets", async ({ app }) => {
  await openSettings(app.page);
  await expect(app.page.locator("#local-prod")).toHaveAttribute("aria-pressed", "true");
  await expect(app.page.locator("#update-track-label")).toHaveCount(0);
  app.enqueue({ exitCode: 2, error: "timeout", events: [] });
  await app.page.getByRole("region", { name: "Scanner" }).getByRole("button", { name: "Save", exact: true }).click();
  await expect(app.page.locator("#ready")).toBeVisible();
  await app.restart();
  await openSettings(app.page);
  await expect(app.page.locator("#local-prod")).toHaveAttribute("aria-pressed", "true");
  await expect(app.page.locator("#cfg-sheet")).toHaveCount(0);
});

test("Browse places the chosen executable path in the scanner field", async ({ app }) => {
  const chosen = path.join(app.root, "chosen-scanner.exe");
  await openSettings(app.page);
  await app.electron.evaluate(({ dialog }, testPath) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [testPath] });
  }, chosen);
  await app.page.locator('[data-pick="exe"]').click();
  await expect(app.page.locator("#cfg-exe")).toHaveValue(chosen);
});

test("language direction and choice survive switching and restart", async ({ app }) => {
  await openSettings(app.page);
  await app.page.getByRole("combobox", { name: "Language" }).selectOption("ar");
  await expect(app.page.locator("html")).toHaveAttribute("dir", "rtl");
  await app.restart();
  await expect(app.page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(app.page.locator("html")).toHaveAttribute("dir", "rtl");

  await openSettings(app.page);
  await app.page.getByRole("combobox", { name: "اللغة" }).selectOption("en");
  await expect(app.page.locator("html")).toHaveAttribute("dir", "ltr");
  await app.restart();
  await expect(app.page.locator("html")).toHaveAttribute("lang", "en");
  await expect(app.page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("each Arabic font is selectable and the latest choice survives restart", async ({ app }) => {
  await openSettings(app.page);
  const selector = app.page.getByRole("combobox", { name: "Arabic font" });
  for (const font of ["cairo", "tajawal", "plex", "naskh"]) {
    await selector.selectOption(font);
    await expect(app.page.locator("html")).toHaveAttribute("data-font", font);
    await expect(selector).toHaveValue(font);
  }
  await app.restart();
  await expect(app.page.locator("html")).toHaveAttribute("data-font", "naskh");
  await openSettings(app.page);
  await expect(app.page.getByRole("combobox", { name: "Arabic font" })).toHaveValue("naskh");
});

test("fingerprint deletion confirmation can be canceled three ways", async ({ app }) => {
  await openSettings(app.page);
  await app.seedPrint();
  const before = await app.files();
  const confirm = app.page.locator("#confirm");

  await app.page.locator("#clear-prints").click();
  await expect(confirm).toBeVisible();
  await app.page.keyboard.press("Escape");
  await expect(confirm).toBeHidden();
  await expect(app.page.locator("#clear-prints")).toBeFocused();

  await app.page.locator("#clear-prints").click();
  await expect(confirm).toBeVisible();
  await app.page.locator(".confirm-overlay").click({ position: { x: 4, y: 4 } });
  await expect(confirm).toBeHidden();

  await app.page.locator("#clear-prints").click();
  await expect(confirm).toBeVisible();
  await app.page.locator("#confirm-cancel").click();
  await expect(confirm).toBeHidden();
  expect(await app.files()).toEqual(before);
});

test("ready window keeps its default size and honors its minimum size", async ({ app }) => {
  const geometry = await app.electron.evaluate(({ BrowserWindow, screen }) => {
    const window = BrowserWindow.getAllWindows()[0];
    return { bounds: window.getBounds(), minimum: window.getMinimumSize(), workArea: screen.getPrimaryDisplay().workAreaSize };
  });
  const expectedWidth = Math.min(1120, geometry.workArea.width);
  const expectedHeight = Math.min(800, geometry.workArea.height);
  expect(geometry.bounds.width).toBeGreaterThanOrEqual(expectedWidth);
  expect(geometry.bounds.width).toBeLessThanOrEqual(expectedWidth + 4);
  expect(geometry.bounds.height).toBeGreaterThanOrEqual(expectedHeight);
  expect(geometry.bounds.height).toBeLessThanOrEqual(expectedHeight + 4);
  expect(geometry.minimum).toEqual([900, 680]);
});

