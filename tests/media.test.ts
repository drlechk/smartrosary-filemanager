import { test, expect } from "vitest";
import { pixels, checked, slug, duration } from "../src/packing";
import { inspect } from "../src/serial";
import { fileName, norm, type Item } from "../src/media";
test("standard little-endian CRC32", () => {
  expect([...checked(new TextEncoder().encode("123456789")).slice(-4)]).toEqual(
    [38, 57, 244, 203],
  );
});
test("both display formats use big endian RGB565 and the LVGL header", () => {
  for (const w of [368, 448] as const) {
    const data = new Uint8ClampedArray(368 * 448 * 4);
    data[0] = 255;
    const bytes = pixels(data, w, 816 - w);
    expect(new DataView(bytes.buffer).getUint32(0, true)).toBe(
      4 | (w << 10) | ((816 - w) << 21),
    );
    expect(bytes.length).toBe(329736);
    expect([...bytes.slice(4, 6)]).toEqual([248, 0]);
    expect(fileName({ kind: "picture", id: "mary" } as Item, w)).toBe(
      w === 368 ? "mary.srp" : "mary.srl",
    );
  }
  expect(() => pixels(new Uint8ClampedArray(4), 1, 1)).toThrow();
});
test("identifiers never become arbitrary paths", () => {
  for (const id of ["", "../x", "x/abs", "a.b", "X", "abc\n", "a".repeat(33)])
    expect(() => slug(id)).toThrow();
  expect(norm("Częstochowa")).toBe("czestochowa");
  expect(() => duration(new Uint8Array(100))).toThrow();
});
const status = {
  version: 3,
  width: 448,
  ready: 1,
  bytes: 10240000,
  voice: "",
  picture: "",
  tones: 5,
  soundTheme: 0,
  voices: 0,
  pictures: 11,
  limited: 0,
  error: 0,
};
test("legacy firmware is readable without write capability", async () => {
  const state = await inspect(
    {
      json: async (cmd, p) =>
        cmd === "sd.get"
          ? status
          : {
              ids: p?.page
                ? ["last"]
                : Array.from({ length: 10 }, (_, i) => "id" + i),
            },
    },
    () => {},
  );
  expect(state.ids.picture).toHaveLength(11);
  expect(state.ids.tone).toEqual(["00", "02"]);
  expect(state.token).toBeUndefined();
});
test("reject incomplete pages and changed cards", async () => {
  await expect(
    inspect(
      { json: async (cmd) => (cmd === "sd.get" ? status : { ids: [] }) },
      () => {},
    ),
  ).rejects.toThrow("unvollständig");
  let card = 10;
  await expect(
    inspect(
      { json: async () => ({ ...status, pictures: 0, card: card++ }) },
      () => {},
    ),
  ).rejects.toThrow("verändert");
  await expect(
    inspect({ json: async () => ({ ...status, ready: 0 }) }, () => {}),
  ).rejects.toThrow("nicht bereit");
});
