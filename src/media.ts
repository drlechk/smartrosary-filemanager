import { z } from "zod";
import { packTheme, packVoice, pixels, slug } from "./packing";
const audio = "https://drlechk.github.io/smartrosary-audio/";
const installer = "https://drlechk.github.io/smartrosary-web-installer/";
const gallery =
  "https://raw.githubusercontent.com/drlechk/smartrosary-wallpaper/main/";
const ident = z.string().regex(/^[a-z0-9_-]{1,32}$/);
const names = z.object({
  de: z.string().optional(),
  en: z.string().optional(),
});
const voice = z.object({
  id: ident,
  voice: z.string(),
  backend: z.string(),
  clips: z.array(
    z.object({ id: z.string(), file: z.string(), bytes: z.number() }),
  ),
});
const tone = z.object({
  id: z.number().int().min(0).max(31),
  names,
  path: z.string(),
  preview: z.string(),
  sha256: z.string(),
});
const picture = z.object({
  id: ident,
  label: z.string(),
  url: z.string(),
  category: ident,
  names: names.optional(),
});
export type Voice = z.infer<typeof voice>;
export type Tone = z.infer<typeof tone>;
export type Kind = "picture" | "voice" | "tone";
export type Width = 368 | 448;
export type Item = {
  kind: Kind;
  id: string;
  title: string;
  group: string;
  subtitle: string;
  image?: string;
  preview?: string;
  voice?: Voice;
  tone?: Tone;
};
export const key = (a: Pick<Item, "kind" | "id">) => a.kind + "/" + a.id;
export const fileName = (a: Item, w: Width) =>
  slug(a.id) +
  { picture: w === 368 ? ".srp" : ".srl", voice: ".srv", tone: ".srt" }[a.kind];
export const titleFor: Record<Kind, string> = {
  picture: "Hintergründe",
  voice: "Sprachpakete",
  tone: "Hinweistöne",
};
export const categories = Object.keys(titleFor) as Kind[];
export const norm = (s: string) =>
  s
    .toLowerCase()
    .replaceAll("ł", "l")
    .replaceAll("đ", "d")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
export const dimensions = (w: Width) => w + "x" + (816 - w);
async function request(url: string, signal: AbortSignal) {
  const r = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!r.ok) throw Error("Download fehlgeschlagen (" + r.status + ").");
  return r;
}
const labels: Record<string, string> = {
  fatima: "Unsere Liebe Frau von Fátima",
  jezus: "Barmherziger Jesus",
  guadalupe: "Unsere Liebe Frau von Guadalupe",
  czestochowa: "Unsere Liebe Frau von Częstochowa",
  medjugorje: "Maria, Königin des Friedens",
  joyful: "Freudenreiche Geheimnisse",
  luminous: "Lichtreiche Geheimnisse",
  sorrowful: "Schmerzhafte Geheimnisse",
  glorious: "Glorreiche Geheimnisse",
  lourdes: "Unsere Liebe Frau von Lourdes",
  neviges: "Maria, Königin des Friedens · Neviges",
};
export async function catalog(
  kind: Kind,
  w: Width,
  signal: AbortSignal,
): Promise<Item[]> {
  const json = async (url: string) => (await request(url, signal)).json();
  if (kind === "voice") {
    const languages = z
      .array(
        z.object({
          code: z.string(),
          name: z.string(),
          variants: z.array(voice),
        }),
      )
      .parse((await json(audio + "audio-data.json")).languages);
    return languages.flatMap((l) =>
      l.variants.map((v) => {
        const group =
          new Intl.DisplayNames("de", { type: "language" }).of(l.code) ??
          l.name;
        const clip = v.clips.find((c) => c.id === "010");
        return {
          kind,
          id: v.id,
          group,
          title: v.voice.replace(" Multilingual", ""),
          subtitle:
            group +
            " · " +
            (v.backend === "omnivoice" ? "OmniVoice" : "Chatterbox"),
          voice: v,
          preview:
            clip &&
            /^(omnivoice|chatterbox)\/[a-z-]+\/010\.mp3$/.test(clip.file)
              ? audio + clip.file
              : undefined,
        };
      }),
    );
  }
  if (kind === "tone") {
    return z
      .array(tone)
      .parse((await json(installer + "audio/manifest.json")).themes)
      .map((t) => ({
        kind,
        id: String(t.id).padStart(2, "0"),
        group: "Klangthemen",
        title: t.names.de ?? t.names.en ?? String(t.id),
        subtitle: "Start · kleine und große Perle",
        tone: t,
        preview: /^audio\/themes\/tone\d\d\.wav$/.test(t.preview)
          ? installer + t.preview
          : undefined,
      }));
  }
  const [manifest, cats] = await Promise.all([
    json(gallery + "manifest.json"),
    json(gallery + "categories.json"),
  ]);
  const groups = new Map(
    z
      .array(z.object({ id: ident, names }))
      .parse(cats.categories)
      .map((g) => [g.id, g.names.de ?? g.names.en ?? g.id]),
  );
  const shape = dimensions(w);
  return z
    .array(picture)
    .parse(manifest[shape])
    .filter(
      (x) =>
        x.url.startsWith("img-" + shape + "-png/") &&
        /^img-\d+x\d+-png\/(graphic\/)?[a-zA-Z0-9_-]+\.png(\?v=[a-f0-9]+)?$/.test(
          x.url,
        ),
    )
    .map((x) => {
      const group = groups.get(x.category) ?? x.category;
      return {
        kind,
        id: x.id,
        title:
          x.names?.de ??
          labels[x.id.replace(/-graphic$/, "")] ??
          x.label.split(" · ")[0],
        group,
        subtitle:
          group +
          " · " +
          (x.url.includes("/graphic/") ? "Grafisch" : "Malerisch"),
        image: gallery + x.url,
      };
    });
}
export async function encode(
  item: Item,
  w: Width,
  signal: AbortSignal,
  progress: (value: number) => void,
) {
  const read = async (url: string) =>
    new Uint8Array(await (await request(url, signal)).arrayBuffer());
  if (item.voice)
    return packVoice(item.voice, read, (n, total) => progress(n / total));
  if (item.tone) return packTheme(item.tone, read);
  if (!item.image) throw Error("Datei ist nicht im Katalog.");
  const bitmap = await createImageBitmap(new Blob([await read(item.image)]));
  try {
    const h = 816 - w;
    if (bitmap.width !== w || bitmap.height !== h)
      throw Error("Bild passt nicht zum Display.");
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0);
    return pixels(ctx.getImageData(0, 0, w, h).data, w, h);
  } finally {
    bitmap.close();
  }
}
