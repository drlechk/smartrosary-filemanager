import { expect, test } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\//, (r) => r.abort());
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/?lang=de");
  await page.locator(".demo").click();
});
for (const [category, count] of [
  ["Hintergründe", 10],
  ["Sprachpakete", 3],
  ["Hinweistöne", 3],
] as const) {
  test("Archive and reactivate " + category, async ({ page }) => {
    const button = (name: string | RegExp) =>
      page.getByRole("button", { name, exact: typeof name === "string" });
    await page
      .locator("nav button")
      .filter({ hasText: category })
      .first()
      .click();
    await expect(page.locator(".tile")).toHaveCount(count);
    await page.locator(".tile").first().click();
    await button("Archivieren").click();
    await expect(page.locator(".tile")).toHaveCount(count - 1);
    await button("Archiv (1)").click();
    await page.locator(".tile").click();
    await expect(button("Jetzt verwenden")).toHaveCount(0);
    await expect(button("Als Hintergrund verwenden")).toHaveCount(0);
    await button("Aktivieren").click();
    await expect(button("Archiv (0)")).toBeVisible();
    await button(/Auf der Karte/).click();
    await expect(page.locator(".tile")).toHaveCount(count);
    await button("Interner Speicher").click();
    await expect(button(/Archiv/)).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(375);
  });
}

test("direct archive uploads are opt-in and never show up in the active list", async ({
  page,
}) => {
  await page.unrouteAll();
  await page.route(/^https:\/\//, (r) => {
    const url = r.request().url();
    if (url.endsWith("tone01.bin"))
      return r.fulfill({ body: Buffer.alloc(5000, 15) });
    if (url.includes("smartrosary-wallpaper") || url.includes("audio-data"))
      return r.abort();
    return r.fulfill({
      json: {
        themes: [
          {
            id: 1,
            names: { de: "Testton" },
            path: "audio/themes/tone01.bin",
            preview: "audio/themes/tone01.wav",
            sha256:
              "1ec7874c85d4409f2f32cced01476af88effca8f196c412b2a83c446dd4c4da7",
          },
        ],
      },
    });
  });
  await page.reload();
  await page.locator(".demo").click();
  await page.getByRole("button", { name: /Hinweistöne/ }).click();
  await page.getByRole("button", { name: /Mediathek/ }).click();
  const box = page.getByLabel("Direkt ins Archiv übertragen");
  await expect(box).not.toBeChecked();
  await box.check();
  await page.locator(".pick").click();
  await page.getByRole("button", { name: "Archivieren", exact: true }).click();
  await expect(page.getByRole("button", { name: "Archiv (1)" })).toBeVisible();
  await page.getByRole("button", { name: /Auf der Karte/ }).click();
  await expect(page.locator(".tile")).toHaveCount(3);
  await page.getByRole("button", { name: "Archiv (1)" }).click();
  await expect(page.locator(".tile")).toContainText("01.srt");
});
