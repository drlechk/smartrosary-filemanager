import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
test("offline File Manager uses a PIN, session header and separate media tokens", async ({
  page,
}) => {
  const html = gunzipSync(readFileSync("dist-device/index.html.gz")).toString();
  const origin = "http://192.168.4.1";
  const actions: string[] = [];
  await page.route("**/*", (route) => {
    const req = route.request();
    expect(req.url().startsWith(origin + "/")).toBeTruthy();
    if (req.method() === "GET")
      return route.fulfill({ contentType: "text/html", body: html });
    const cmd = req.postData() || "";
    expect(req.headers().origin).toBe(origin);
    if (req.url() === origin + "/login") {
      expect(req.headers()["x-rosary"]).toBe("login");
      if (cmd !== "0123") return route.fulfill({ status: 401, body: "{}" });
      return route.fulfill({ json: { ok: true, session: "test-session" } });
    }
    expect(req.headers()["x-rosary"]).toBe("test-session");
    actions.push(cmd);
    const data: Record<string, object> = {
      status: {
        fwVersion: "1.89",
        width: 368,
        flashToken: 31,
        card: 42,
        free: 1048576,
        pictures: 1,
        tones: 4,
        voices: 1,
      },
      "pictures 0": { ids: ["test"] },
      "voices 0": { ids: ["pl"] },
      "31 flash list": { files: [{ key: "fatima", handle: "00" }] },
      "31 flash audio": { files: [{ name: "010.mp3", size: 500 }] },
      "42 data 0 AQID": { offset: 3 },
    };
    return route.fulfill({ json: { ok: true, ...data[cmd] } });
  });
  await page.setViewportSize({ width: 375, height: 810 });
  await page.goto(origin);
  await expect(page.locator("select option")).toHaveCount(6);
  for (const pin of ["1111", "0123"]) {
    await page.locator("input").fill(pin);
    await page.locator("form button").click();
    if (pin === "1111")
      await expect(page.getByRole("status")).toContainText("PIN");
  }
  await expect(page.locator("nav")).toContainText("1.89");
  await expect(page.locator("section")).toContainText("fatima.srp");
  await page
    .locator("article")
    .filter({ hasText: "test.srp" })
    .locator("button")
    .first()
    .click();
  await expect
    .poll(() => actions.includes("42 choose picture test"))
    .toBeTruthy();
  await expect(page.locator("select")).toBeEnabled();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "de.srv",
      mimeType: "application/octet-stream",
      buffer: Buffer.from([1, 2, 3]),
    });
  await page.getByText("Übertragen", { exact: true }).first().click();
  await expect.poll(() => actions.includes("42 save")).toBeTruthy();
  expect(actions).toContain("42 begin voice de 3");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await page.getByText("Trennen").click();
  await expect(page.locator("input[type=password]")).toBeVisible();
  expect(actions.at(-1)).toBe("logout");
  expect(page.url()).toBe(origin + "/");
});

test("welcome page is local and gives a selectable browser address without asking for the PIN", async ({
  browser,
}) => {
  const html = gunzipSync(
    readFileSync("dist-device/portal.html.gz"),
  ).toString();
  for (const lang of ["de", "pl", "en", "pt", "es", "fr"]) {
    const p = await browser.newPage({
      locale: lang,
      viewport: { width: 360, height: 720 },
    });
    const requests: string[] = [];
    p.on("request", (r) => requests.push(r.url()));
    await p.setContent(html);
    await expect(p.locator("html")).toHaveAttribute("lang", lang);
    await expect(p.locator(".hills")).toBeVisible();
    await expect(p.locator("img")).toBeVisible();
    await expect(p.locator("address")).toHaveText("http://192.168.4.1/");
    await expect(p.locator("a")).toHaveAttribute("href", "http://192.168.4.1/");
    await expect(p.locator("input")).toHaveCount(0);
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
    expect(requests).toEqual([]);
    await p.close();
  }
});
