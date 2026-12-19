import { expect, test, vi } from "vitest";
import { readArchive } from "../src/archive";
import { inspect } from "../src/serial";
import { Device } from "../src/device";
import type { Wire } from "../src/serial";
import type { Item } from "../src/media";

test("pages are scoped to this card and stay outside active inventory", async () => {
  const json = async () => ({
    version: 1,
    width: 368,
    ready: 1,
    bytes: 8000000,
    voice: "",
    picture: "",
    tones: 1,
    soundTheme: 0,
    voices: 0,
    pictures: 0,
    limited: 0,
    error: 0,
    usbFiles: 1,
    archive: 1,
    card: 83,
    fwVersion: "1.89",
  });
  const file = vi.fn(
    async (_: number, cmd: string): Promise<Record<string, unknown>> => {
      if (cmd === "archive-list 0")
        return { files: ["de.srv", "home.srp"], next: 48 };
      if (cmd === "archive-list 48") return { files: ["07.srt"], next: 0 };
      return {};
    },
  );
  const state = await inspect({ json, file }, () => {});
  expect(state.archive).toEqual({
    picture: ["home"],
    voice: ["de"],
    tone: ["07"],
  });
  expect(state.ids).toEqual({ picture: [], voice: [], tone: ["00"] });
  const device = new Device({ json, file } as unknown as Wire);
  await device.load(() => {});
  const item = { kind: "picture", id: "home" } as Item;
  await expect(device.select(item)).rejects.toThrow();
  await device.setArchived(item, false);
  expect(file).toHaveBeenLastCalledWith(83, "restore picture home");
  await device.setArchived({ kind: "tone", id: "00" } as Item, true);
  expect(file).toHaveBeenLastCalledWith(83, "archive tone 00");
  await device.remove({ kind: "voice", id: "de" } as Item);
  expect(file).toHaveBeenLastCalledWith(83, "archive-delete voice de");
});
test("reject malformed archive responses and loops", async () => {
  for (const files of [
    ["../a.srv"],
    ["a.srl"],
    ["00.srt", "00.srt"],
    ["x.srt"],
  ])
    await expect(
      readArchive(async () => ({ files, next: 0 }), 368),
    ).rejects.toThrow();
  await expect(
    readArchive(async () => ({ files: [], next: 48 }), 448),
  ).rejects.toThrow();
});
