import { test, expect, vi } from "vitest";
import {
  replaceAudio,
  audioSize,
  prepareAudio,
  type Manifest,
} from "../src/audio";
import type { ESPLoader } from "esptool-js";
function fake() {
  const readFlash = vi.fn(async () => new Uint8Array(4096));
  const writeFlash = vi.fn();
  return {
    chip: { CHIP_NAME: "ESP32-S3" } as ESPLoader["chip"],
    readFlash,
    writeFlash,
  };
}
test("wrong chip, wrong size and unknown partition table cannot trigger erase or write", async () => {
  const loader = fake();
  const data = new Uint8Array(audioSize);
  await expect(replaceAudio(loader, data.subarray(1), vi.fn())).rejects.toThrow(
    "kompatibel",
  );
  await expect(replaceAudio(loader, data, vi.fn())).rejects.toThrow(
    "Partitionstabelle",
  );
  expect(loader.readFlash).toHaveBeenCalledWith(0x8000, 4096);
  expect(loader.writeFlash).not.toHaveBeenCalled();
});
test("target only audio-rosary and verify the bytes read back", async () => {
  const loader = fake();
  const data = new Uint8Array(audioSize);
  const match = Uint8Array.from(
    Buffer.from(
      "374c277bec3970ae1d30e6ab69d38901c2afbaf58adadb72dea0f3d5d32a34ee",
      "hex",
    ),
  );
  const spy = vi
    .spyOn(crypto.subtle, "digest")
    .mockResolvedValueOnce(match.buffer);
  try {
    await expect(replaceAudio(loader, data, vi.fn())).rejects.toThrow(
      "Prüfung",
    );
    const options = loader.writeFlash.mock.calls[0][0];
    expect(options.eraseAll).toBe(false);
    expect(options.fileArray).toHaveLength(1);
    expect(options.fileArray[0].address).toBe(0xd3f000);
    expect(options.fileArray[0].data).toBe(data);
    expect(loader.readFlash).toHaveBeenLastCalledWith(
      0xd3f000,
      audioSize,
      expect.any(Function),
    );
  } finally {
    spy.mockRestore();
  }
});
test("reject too many tones and oversized choices before download", async () => {
  const c = {
    items: [{ id: "x", themeBlocks: 1 }],
    themes: [0, 1, 2, 3].map((id) => ({ id, blocks: 2 })),
  } as unknown as Manifest;
  for (const list of [[], [0], [0, 1, 2, 3]])
    await expect(prepareAudio(c, "x", list)).rejects.toThrow("Klangthemen");
});
