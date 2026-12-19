import { test, expect } from "@playwright/test";
test("standalone splash, then the shared masthead", async ({ page }) => {
  await page.route(/^https:\/\//, (r) => r.abort());
  await page.goto("/?lang=pl");
  for (const connected of [false, true]) {
    if (connected) {
      await page.locator(".demo").click();
      await page.locator(".tile").first().waitFor();
    }
    if (!connected) {
      await expect(page.locator("header")).toHaveCount(0);
      await expect(page.locator("#splashTools #sr-mode")).toBeVisible();
      await expect(page.locator("#splashTools select")).toHaveValue("pl");
      await page.locator("#sr-mode").click();
      await expect(page.locator("html")).toHaveAttribute(
        "data-sr-theme",
        "dark",
      );
      continue;
    }
    await expect(page.locator("header .sr-home")).toHaveAttribute(
      "href",
      /smartrosary\/pl.html$/,
    );
    await expect(page.locator("header select option:checked")).toHaveText("PL");
    for (const width of [1440, 740, 390, 320]) {
      await page.setViewportSize({ width, height: 700 });
      await expect(page.locator(".sr-mast")).toHaveCSS(
        "height",
        width > 740 ? "67px" : "59px",
      );
      await expect(page.locator(".sr-home img")).toHaveCSS(
        "width",
        width > 740 ? "39px" : "32px",
      );
      await expect(page.locator(".sr-home")).toHaveCSS("font-weight", "800");
      await expect(page.locator("#sr-mode")).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
    }
    await page.locator("#sr-mode").click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-sr-theme",
      connected ? "light" : "dark",
    );
  }
});
