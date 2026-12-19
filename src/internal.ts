import { Problem } from "./i18n";
import { z } from "zod";
import type { Wire } from "./serial";
const size = z.number().int().nonnegative();
const entry = z.object({ name: z.string().min(1), size });
const pics = z.object({
  total: size,
  used: size,
  files: z
    .array(
      entry.extend({
        handle: z.string().regex(/^[0-9a-f]{2,512}$/),
        key: z.string(),
        selected: z.boolean(),
      }),
    )
    .max(64),
});
const sounds = z.object({
  mounted: z.boolean(),
  files: z.array(entry).max(128),
});
export type Flash = {
  pictures: z.infer<typeof pics>;
  audio: z.infer<typeof sounds>;
};
export const pictureId = (file: Flash["pictures"]["files"][number]) =>
  file.key.replace(/-g$/, "-graphic");
export async function inspectFlash(
  wire: Pick<Wire, "file">,
  token: number,
): Promise<Flash> {
  const pictures = pics.parse(await wire.file(token, "flash list"));
  if (
    pictures.used > pictures.total ||
    new Set(pictures.files.map(pictureId)).size !== pictures.files.length
  )
    throw new Problem("format");
  const audio = sounds.parse(await wire.file(token, "flash audio"));
  return { pictures, audio };
}
export function demoFlash(): Flash {
  const files = [
    "fatima",
    "jezus",
    "medjugorje",
    "guadalupe",
    "czestochowa",
    "joyful",
    "sorrowful",
    "glorious",
    "luminous",
  ].map((key, i) => ({
    name: "/0" + (i + 1) + "_" + key + ".bin",
    key,
    handle: "0" + i,
    selected: !i,
    size: 329732,
  }));
  return {
    pictures: { total: 5242880, used: files.length * 329732, files },
    audio: {
      mounted: true,
      files: [
        "010.mp3",
        "020.mp3",
        "021.mp3",
        "030.mp3",
        "tone00.bin",
        "tone01.bin",
        "tone02.bin",
        "audio-manifest.json",
      ].map((name, i) => ({ name, size: i === 7 ? 1884 : 24576 })),
    },
  };
}
