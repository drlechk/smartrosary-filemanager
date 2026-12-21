import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import type { Page } from "@playwright/test";
const managerPolicy =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; img-src data: blob: https://raw.githubusercontent.com/drlechk/smartrosary-wallpaper/main/; media-src https://drlechk.github.io/smartrosary-audio/ https://drlechk.github.io/smartrosary-web-installer/audio/; connect-src 'self' https://raw.githubusercontent.com/drlechk/smartrosary-wallpaper/main/ https://drlechk.github.io/smartrosary-audio/ https://drlechk.github.io/smartrosary-web-installer/audio/";
async function hotspot(page: Page, backup = false) {
  const html = gunzipSync(readFileSync("dist-device/index.html.gz")).toString();
  const origin = "http://192.168.4.1";
  const actions: string[] = [];
  let login = 0;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (/content security policy/i.test(m.text())) errors.push(m.text());
  });
  await page.route("**/*", (route) => {
    const req = route.request();
    expect(req.url().startsWith(origin + "/")).toBeTruthy();
    if (req.method() === "GET")
      return route.fulfill({
        contentType: "text/html",
        body: html,
        headers: {
          "Content-Security-Policy": managerPolicy,
          "Referrer-Policy": "no-referrer",
        },
      });
    const cmd = req.postData() || "";
    expect(req.headers().origin).toBe(origin);
    if (req.url() === origin + "/login") {
      expect(req.headers()["x-rosary"]).toBe("login");
      if (cmd !== "0123") return route.fulfill({ status: 401, body: "{}" });
      login++;
      return route.fulfill({
        json: { ok: true, session: "test-session-" + login },
      });
    }
    expect(req.headers()["x-rosary"]).toBe("test-session-" + login);
    actions.push(cmd);
    const data: Record<string, object> = {
      device: {
        soc: 73,
        rtc: 1743053031,
        charging: false,
        muted: false,
        volume: 70,
        feedbackVolume: 50,
      },
      status: {
        ready: 1,
        bak: Number(backup),
        bytes: 32000000,
        version: 1,
        usbFiles: 1,
        archive: 1,
        soundTheme: 2,
        voice: "",
        picture: actions.includes("42 choose picture test") ? "test" : "",
        limited: 0,
        error: 0,
        fwVersion: "1.89",
        width: 368,
        flashToken: 31,
        card: 41 + login,
        free: 1048576,
        pictures: 1,
        tones: 4,
        voices: 1,
      },
      [41 + login + " archive-list 0"]: {
        files: ["spare.srp", "05.srt", "de-old.srv"],
        next: 0,
      },
      "42 archive-thumb picture spare": {
        data: Buffer.alloc(46 * 56 * 2, 255).toString("base64"),
      },
      "backup 42 list": actions.includes("backup 42 create")
        ? {ids: ["20261221-140002","20261221-130002"], total: 2, state: "saved"}
        : {ids: ["20261221-130002"], state: "idle"},
      "backup 42 create": {ids: [], state: "running", progress: 67},
      "backup 42 restore 20261221-130002": {ids: ["20261221-130002"], state: "pending"},
      "pictures 0": { ids: ["test"] },
      "voices 0": { ids: ["pl"] },
      "42 thumb picture test": {
        data: Buffer.alloc(46 * 56 * 2, 255).toString("base64"),
      },
      "31 flash thumb 00": {
        data: Buffer.alloc(46 * 56 * 2, 255).toString("base64"),
      },
      "31 flash list": {
        total: 5242880,
        used: 329732,
        files: [
          {
            key: "fatima",
            name: "/fatima.bin",
            size: 329732,
            selected: true,
            handle: "00",
          },
        ],
      },
      "31 flash audio": {
        mounted: true,
        files: [{ name: "010.mp3", size: 500 }],
      },
    };
    const begin = cmd.match(/^\d+ (?:archive-)?begin \w+ [\w-]+ (\d+)$/);
    const block = cmd.match(/^\d+ data (\d+) (.+)$/);
    if (begin) data[cmd] = { size: Number(begin[1]) };
    if (block)
      data[cmd] = {
        offset: Number(block[1]) + Buffer.from(block[2], "base64").length,
      };
    return route.fulfill({ json: { ok: true, ...data[cmd] } });
  });
  await page.setViewportSize({ width: 375, height: 810 });
  await page.goto(origin);
  return { actions, errors, origin };
}
test("offline File Manager uses a PIN, session header and separate media tokens", async ({
  page,
}) => {
  const { actions, errors, origin } = await hotspot(page);
  await expect(page.locator("header")).toHaveCount(0);
  await expect(page.locator("#splashTools #sr-mode")).toBeVisible();
  await expect(page.locator("select option")).toHaveCount(6);
  for (const pin of ["1111", "0123"]) {
    await page.locator("input").fill(pin);
    await page.locator("#splashConnect").click();
    if (pin === "1111")
      await expect(page.getByRole("status")).toContainText("PIN");
  }
  await expect(page.locator(".deviceBar")).toContainText("Firmware v1.89");
  await expect(page.locator(".deviceBar")).toContainText("73 %");
  await expect(page.locator(".online")).toHaveText("Wi-Fi verbunden");
  await expect(page.locator(".rosary-version")).toHaveText("v1.89");
  await page.locator(".tile").scrollIntoViewIfNeeded();
  await expect(page.locator(".tile img")).toHaveJSProperty("naturalWidth", 46);
  await page.getByRole("searchbox").fill("missing");
  await expect(page.locator(".tile")).toHaveCount(0);
  await page.getByRole("searchbox").fill("");
  await page.locator(".tile").scrollIntoViewIfNeeded();
  await expect(page.locator(".tile img")).toHaveJSProperty("naturalWidth", 46);
  await page.locator(".tile").filter({ hasText: "test.srp" }).click();
  await page.getByText("Als Hintergrund verwenden").click();
  await expect(page.locator(".tile .badge")).toBeVisible();
  expect(actions).toContain("42 choose picture test");
  await page.getByRole("button", { name: "Archiv (1)" }).click();
  await page.locator(".tile").scrollIntoViewIfNeeded();
  await expect(page.locator(".tile img")).toHaveJSProperty("naturalWidth", 46);
  expect(actions).toContain("42 archive-thumb picture spare");
  await page.locator(".tile").click();
  await expect(
    page.getByRole("button", { name: "Aktivieren", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Interner Speicher" }).click();
  await expect(page.locator(".tile")).toContainText("fatima.bin");
  await page.locator(".tile").scrollIntoViewIfNeeded();
  await expect(page.locator(".tile img")).toHaveJSProperty("naturalWidth", 46);
  expect(actions).toContain("31 flash thumb 00");
  await page.getByRole("button", { name: "SD-Karte" }).click();
  await page.getByRole("button", { name: /Sprachpakete/ }).click();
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
  await expect(page.locator("main")).not.toHaveAttribute("inert", "");
  await page.getByRole("button", { name: "Trennen" }).click();
  await expect(page.locator("input[type=password]")).toBeVisible();
  await expect.poll(() => actions.at(-1)).toBe("logout");
  expect(errors).toEqual([]);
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

for (const staged of [false, true])
  test(
    staged
      ? "cache a selection across Wi-Fi and PIN changes"
      : "transfer from the internet to the HTTP hotspot",
    async ({ page }) => {
      const { actions, errors } = await hotspot(page);
      const bytes = Buffer.alloc(5000, 15);
      const requests: string[] = [];
      let internet = !staged;
      await page.route(/^https:\/\//, (route) => {
        const req = route.request();
        expect(req.headers()["x-rosary"]).toBeUndefined();
        expect(req.headers().referer).toBeUndefined();
        expect(req.headers().cookie).toBeUndefined();
        expect(req.url()).toMatch(
          /^https:\/\/drlechk.github.io\/smartrosary-web-installer\/audio\//,
        );
        requests.push(req.url());
        if (!internet) return route.abort();
        const headers = { "Access-Control-Allow-Origin": "*" };
        if (req.url().endsWith("tone01.bin"))
          return route.fulfill({ headers, body: bytes });
        return route.fulfill({
          headers,
          json: {
            themes: [
              {
                id: 1,
                names: { de: "Olivenholz" },
                path: "audio/themes/tone01.bin",
                preview: "audio/themes/tone01.wav",
                sha256: createHash("sha256").update(bytes).digest("hex"),
              },
            ],
          },
        });
      });
      async function login() {
        await page.getByLabel("PIN").fill("0123");
        await page.locator("#splashConnect").click();
        await expect(page.locator(".deviceBar")).toBeVisible();
      }
      await login();
      await page.getByRole("button", { name: /Hinweistöne/ }).click();
      expect(requests).toEqual([]);
      await page.getByRole("button", { name: /Mediathek/ }).click();
      if (staged) {
        await expect(page.getByText(/Kein Internet/)).toBeVisible();
        internet = true;
        await page.getByRole("button", { name: "Erneut versuchen" }).click();
      }
      await page.locator(".pick").click();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(375);
      if (staged) {
        const count = actions.length;
        await page.getByRole("button", { name: "Zwischenspeichern" }).click();
        await expect(page.locator(".prepared")).toBeVisible();
        expect(actions.length).toBe(count);
        internet = false;
        await login();
        await expect(page.locator(".tabs [aria-pressed=true]")).toContainText(
          "Lokale Dateien",
        );
      }
      await page
        .getByRole("button", { name: "Übertragen", exact: true })
        .click();
      const token = staged ? 43 : 42;
      await expect.poll(() => actions.includes(token + " save")).toBe(true);
      expect(actions).toContain(token + " begin tone 01 5004");
      const body = Buffer.concat(
        actions
          .filter((a) => a.startsWith(token + " data "))
          .map((a) => Buffer.from(a.split(" ")[3], "base64")),
      );
      expect(body.subarray(0, -4)).toEqual(bytes);
      expect(requests.filter((url) => url.endsWith(".bin"))).toHaveLength(1);
      expect(errors).toEqual([]);
    },
  );

test("SD backup progress follows the device, then refreshes the archive count", async ({page}) => {
  const {errors} = await hotspot(page, true);
  await page.locator("input").fill("0123");
  await page.locator("#splashConnect").click();
  await page.getByRole("button", {name: "SD-Sicherungen"}).click();
  await expect(page.getByText("20261221-130002.srb")).toBeVisible();
  await page.getByRole("button", {name: "Jetzt sichern"}).click();
  await expect(page.locator(".backups progress")).toHaveAttribute("value", "67");
  await expect(page.locator(".backups h3")).toHaveText("SD-Sicherungen (2)");
  await expect(page.locator(".backups progress")).toHaveCount(0);
  await expect(page.getByText("20261221-140002.srb")).toBeVisible();
  expect(errors).toEqual([]);
});

test("SD restore requires a mounted, capable card and device confirmation", async ({page}) => {
  const {actions, errors} = await hotspot(page, true);
  await page.locator("input").fill("0123");
  await page.locator("#splashConnect").click();
  await page.getByRole("button", {name: "SD-Sicherungen"}).click();
  await expect(page.getByText("20261221-130002.srb")).toBeVisible();
  expect(actions.filter(a => a.startsWith("backup "))).toEqual(["backup 42 list"]);
  await page.getByRole("button", {name: "Wiederherstellen"}).click();
  await expect(page.locator('.backups [role=status]')).toContainText('am Rosary');
  expect(actions).toContain("backup 42 restore 20261221-130002");
  await expect(page.getByRole("button", {name: "Wiederherstellen"})).toBeDisabled();
  expect(errors).toEqual([]);
});
