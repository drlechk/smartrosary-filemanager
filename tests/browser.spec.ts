import { test, expect } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
test.beforeEach(async ({ page }) => {
  const bytes = Buffer.alloc(5000, 15);
  await page.route(/^https:\/\//, (route) => {
    const url = route.request().url();
    if (url.endsWith("tone01.bin")) return route.fulfill({ body: bytes });
    const json = url.includes("categories.json")
      ? { categories: [] }
      : url.includes("smartrosary-wallpaper")
        ? { "448x368": [], "368x448": [] }
        : url.includes("audio-data")
          ? { languages: [] }
          : {
              themes: [
                {
                  id: 1,
                  names: { de: "Olivenholz" },
                  path: "audio/themes/tone01.bin",
                  preview: "audio/themes/tone01.wav",
                  sha256: createHash("sha256").update(bytes).digest("hex"),
                },
              ],
            };
    return route.fulfill({ json });
  });
});
test("splash, demo, mobile filters, delete confirmation and disconnect", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await expect(page.locator("main")).toHaveCount(0);
  await expect(page.locator("footer a")).toHaveCount(3);
  await expect(page.locator("#deployInfo")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /noindex/,
  );
  await page.locator(".demo").click();
  await expect(page.locator("[data-shape=portrait]")).toBeVisible();
  await expect(page.locator(".tile")).toHaveCount(10);
  await page.getByLabel("Suchen").fill("fatima");
  await page.locator(".tile").click();
  await page.getByRole("button", { name: "Löschen" }).click();
  await page.getByRole("button", { name: "Abbrechen" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".tile")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
  await page.getByLabel("Trennen").click();
  await expect(page.locator("#splashConnect")).toBeVisible();
});
test("simulated landscape USB, chunked upload, readback, deletion and unplug", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let control: ReadableStreamDefaultController<Uint8Array>;
    let data = "",
      present = false;
    const fake = {
      readable: new ReadableStream({
        start(c) {
          control = c;
        },
      }),
      writable: new WritableStream({
        write(value) {
          const input = new TextDecoder().decode(value).trim();
          const result: Record<string, unknown> = { ok: true };
          if (input.startsWith("{")) {
            const request = JSON.parse(input);
            Object.assign(result, {
              cmd: request.cmd,
              version: 4,
              ready: 1,
              width: 448,
              bytes: 8000000000,
              total: 7990000000,
              free: 7000000000,
              voice: "",
              picture: "",
              voices: 0,
              pictures: 0,
              soundTheme: 0,
              tones: present ? 2 : 0,
              limited: 0,
              error: 0,
              card: 77,
              usbFiles: 1,
            });
          } else {
            const [prefix, seq, token, op, arg, b, size] = input.split(" ");
            if (prefix !== "@SR" || token !== "77")
              throw Error("wrong session");
            result.usb = Number(seq);
            if (op === "begin") {
              data = "";
              result.size = Number(size);
            } else if (op === "data") {
              if (Number(arg) !== data.length) throw Error("offset");
              data += atob(b);
              result.offset = data.length;
            } else if (op === "save") {
              if (data.length !== 5004) throw Error("size");
              present = true;
            } else if (op === "read") result.size = data.length;
            else if (op === "get")
              result.data = btoa(data.slice(Number(arg), Number(arg) + 768));
            else if (op === "delete" && arg === "tone" && b === "01")
              present = false;
            else throw Error("unexpected command");
          }
          const bytes = new TextEncoder().encode(
            "[BOOT] log\n" + JSON.stringify(result) + "\n",
          );
          control.enqueue(bytes.slice(0, 20));
          control.enqueue(bytes.slice(20));
        },
      }),
      open: async () => {},
      close: async () => {},
    };
    Object.defineProperty(navigator, "serial", {
      value: { requestPort: async () => fake },
    });
    Object.assign(window, { unplug: () => control.close() });
  });
  await page.goto("/");
  await page.locator("#splashConnect").click();
  await expect(page.locator("[data-shape=landscape]")).toBeVisible();
  await page.getByRole("button", { name: /Hinweistöne/ }).click();
  await page.getByRole("button", { name: /Mediathek/ }).click();
  await page.locator(".pick").click();
  await page.getByRole("button", { name: "Übertragen" }).click();
  await expect(page.getByText("1 Datei übertragen.")).toBeVisible();
  await page.getByRole("button", { name: /Auf der Karte/ }).click();
  await page.locator(".tile").click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Sichern" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("01.srt");
  expect((await readFile(await file.path())).length).toBe(5004);
  await page.locator(".tile").click();
  await page.getByRole("button", { name: "Löschen" }).click();
  await page.getByRole("button", { name: "Endgültig löschen" }).click();
  await expect(page.locator(".tile")).toHaveCount(0);
  await page.evaluate(() => Reflect.get(window, "unplug")());
  await expect(page.locator("#splashStatus")).toContainText("getrennt");
});

test("both themes resolve the background from the deployed site", async ({
  page,
}) => {
  await page.goto("/");
  for (const name of ["sky", "night"]) {
    const src = await page.evaluate(() =>
      getComputedStyle(document.body, "::before").backgroundImage.slice(5, -2),
    );
    expect(src).toContain("/design/" + name + ".svg");
    const response = await page.request.get(src);
    expect(response.headers()["content-type"]).toContain("image/svg+xml");
    await page.locator("#splashTools button").click();
  }
});
