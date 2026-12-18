import { z } from "zod";
import type { Wire } from "./serial";
import type { ESPLoader } from "esptool-js";
const base = "https://drlechk.github.io/smartrosary-web-installer/";
export const audioSize = 0x134000;
const address = 0xd3f000;
// Both 16 MiB rectangle builds produce this exact 3072-byte ESP-IDF table.
const tableHash =
  "374c277bec3970ae1d30e6ab69d38901c2afbaf58adadb72dea0f3d5d32a34ee";
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
const id = z.number().int().min(0).max(30);
const manifest = z.object({
  partition: z.literal("audio-rosary"),
  hardwareId: z.literal("esp32-s3-touch-amoled-1-75"),
  items: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        size: z.literal(audioSize),
        themeBlocks: z.number().int().positive(),
        path: z
          .string()
          .regex(/^audio\/[a-z0-9_-]+\/[a-z0-9_-]+\/audio-rosary\.bin$/),
        sha256,
      }),
    )
    .min(1),
  preselected: z.array(id).min(1).max(3),
  themes: z.array(
    z.object({
      id,
      blocks: z.number().int().positive(),
      names: z.object({ de: z.string() }),
      path: z.string().regex(/^audio\/themes\/tone\d\d\.bin$/),
      sha256,
    }),
  ),
});
export type Manifest = z.infer<typeof manifest>;
async function request(path: string) {
  const response = await fetch(path, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) throw Error("Audiopaket nicht verfügbar.");
  return response;
}
export async function audioCatalog() {
  return manifest.parse(
    await (await request(base + "audio/manifest.json")).json(),
  );
}
async function hash(data: Uint8Array) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(data))),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
async function checked(entry: { path: string; sha256: string }) {
  const data = new Uint8Array(
    await (await request(base + entry.path)).arrayBuffer(),
  );
  if ((await hash(data)) !== entry.sha256)
    throw Error("Prüfsumme des Audiopakets stimmt nicht.");
  return data;
}
export async function prepareAudio(
  c: Manifest,
  voiceId: string,
  selection: number[],
) {
  const voice = c.items.find((v) => v.id === voiceId);
  const chosen = c.themes.filter((t) => selection.includes(t.id));
  if (
    !voice ||
    !chosen.length ||
    chosen.length > 3 ||
    chosen.length !== selection.length ||
    chosen.reduce((n, t) => n + t.blocks, 0) > voice.themeBlocks
  )
    throw Error("Wähle ein bis drei passende Klangthemen.");
  const data = await checked(voice);
  if (data.length !== audioSize)
    throw Error("Falsche Größe der Audiopartition.");
  if (
    c.preselected.length === chosen.length &&
    c.preselected.every((i) => selection.includes(i))
  )
    return data;
  const wasm = await (await request("./littlefs/wallpaper.wasm")).arrayBuffer();
  const { instance } = await WebAssembly.instantiate(wasm);
  const api = instance.exports as unknown as Record<
    string,
    (n?: number) => number
  > & { memory: WebAssembly.Memory };
  api._initialize();
  const mem = new Uint8Array(api.memory.buffer);
  mem.set(data, api.audio_image());
  const invalid = () =>
    Error("Klangthemen konnten nicht in das Paket geschrieben werden.");
  if (api.mount_audio()) throw invalid();
  const filename = (i: number) =>
    mem.set(
      new TextEncoder().encode("tone" + String(i).padStart(2, "0") + ".bin\0"),
      api.filename(),
    );
  for (const i of c.preselected)
    if (!selection.includes(i)) {
      filename(i);
      if (api.remove_file()) throw invalid();
    }
  for (const t of chosen)
    if (!c.preselected.includes(t.id)) {
      const bytes = await checked(t);
      if (bytes.length > 434316) throw invalid();
      filename(t.id);
      mem.set(bytes, api.buffer());
      if (api.append(bytes.length)) throw invalid();
    }
  if (api.remaining() < 2) throw invalid();
  const start = api.finish();
  if (!start || start + audioSize > mem.length) throw invalid();
  return mem.slice(start, start + audioSize);
}
type Progress = (title: string, n: number) => void;
export async function replaceAudio(
  loader: Pick<ESPLoader, "readFlash" | "writeFlash" | "chip">,
  data: Uint8Array,
  progress: Progress,
) {
  if (loader.chip.CHIP_NAME !== "ESP32-S3" || data.length !== audioSize)
    throw Error("Gerät oder Paket nicht kompatibel.");
  const table = await loader.readFlash(0x8000, 4096);
  if ((await hash(table.slice(0, 3072))) !== tableHash)
    throw Error("Unbekannte Partitionstabelle. Es wurde nichts geschrieben.");
  const expected = await hash(data);
  progress("Audiopartition schreiben", 15);
  await loader.writeFlash({
    fileArray: [{ address, data }],
    flashMode: "keep",
    flashFreq: "keep",
    flashSize: "keep",
    eraseAll: false,
    compress: true,
    reportProgress: (_, done, total) =>
      progress(
        "Audiopartition schreiben",
        15 + Math.round((60 * done) / total),
      ),
  });
  const saved = await loader.readFlash(address, audioSize, (_, done, total) =>
    progress("Audiopartition prüfen", 75 + Math.round((25 * done) / total)),
  );
  if ((await hash(saved)) !== expected)
    throw Error("Prüfung fehlgeschlagen. Audiopaket erneut installieren.");
}
export async function flashAudio(
  wire: Wire,
  data: Uint8Array,
  progress: Progress,
) {
  const { ESPLoader, Transport } = await import("esptool-js");
  const port = await wire.releaseForFlash();
  const transport = new Transport(port);
  const loader = new ESPLoader({
    transport,
    baudrate: 115200,
    romBaudrate: 115200,
  });
  try {
    progress("USB-Bootloader verbinden", 10);
    await loader.main();
    await replaceAudio(loader, data, progress);
  } finally {
    await loader.after("hard_reset").catch(() => {});
    await transport.disconnect().catch(() => {});
  }
}
