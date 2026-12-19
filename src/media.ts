import { Problem, messages, type Lang } from "./i18n";
import { z } from "zod";
import { checked, packTheme, packVoice, pixels, slug } from "./packing";
const audio = "https://drlechk.github.io/smartrosary-audio/";
const installer = "https://drlechk.github.io/smartrosary-web-installer/";
const gallery =
  "https://raw.githubusercontent.com/drlechk/smartrosary-wallpaper/main/";
const ident = z.string().regex(/^[a-z0-9_-]{1,32}$/);
const names = z.record(z.string(), z.string());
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
  name: z.string().optional(),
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
  file?: File;
  thumbnail?: () => Promise<string>;
  groupId?: string;
  style?: "painted" | "graphic";
  titles?: Record<string, string>;
  groups?: Record<string, string>;
  preview?: string;
  voice?: Voice;
  tone?: Tone;
};
export const key = (a: Pick<Item, "kind" | "id">) => a.kind + "/" + a.id;
export const fileName = (a: Item, w: Width) =>
  slug(a.id) +
  { picture: w === 368 ? ".srp" : ".srl", voice: ".srv", tone: ".srt" }[a.kind];
export const categories: Kind[] = ["picture", "voice", "tone"];
export const norm = (s: string) =>
  s
    .toLowerCase()
    .replaceAll("ł", "l")
    .replaceAll("đ", "d")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
export const dimensions = (w: Width) => w + "x" + (816 - w);
async function request(url: string, signal: AbortSignal, timeout = 25000) {
  const r = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)]),
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
  });
  if (!r.ok) throw new Problem("download", " (" + r.status + ")");
  return r;
}
const places: Record<string, string> = {
  fatima: "Fátima",
  guadalupe: "Guadalupe",
  czestochowa: "Częstochowa",
  medjugorje: "Međugorje",
  neviges: "Neviges",
  gietrzwald: "Gietrzwałd",
  lasalette: "La Salette",
  lourdes: "Lourdes",
  aparecida: "Aparecida",
  lujan: "Luján",
  elcobre: "El Cobre",
  velankanni: "Velankanni",
  lavang: "La Vang",
  manaoag: "Manaoag",
  kibeho: "Kibeho",
  algiers: "Alger",
  harissa: "Harissa",
  knock: "Knock",
  montserrat: "Montserrat",
  lichen: "Licheń",
  walsingham: "Walsingham",
  sydney: "Sydney",
  zaragoza: "Zaragoza",
};
export function localize(i: Item, lang: Lang): Item {
  const t = messages[lang];
  if (i.file) return { ...i, group: t.localFiles };
  if (i.voice) {
    const group =
      new Intl.DisplayNames(lang, { type: "language" }).of(i.groupId!) ??
      i.group;
    return { ...i, group, subtitle: group + " · " + i.subtitle };
  }
  if (i.tone)
    return {
      ...i,
      group: t.themes,
      title: i.tone.names[lang] ?? i.tone.names.en ?? i.title,
      subtitle: t.sample,
    };
  const group = i.groups?.[lang] ?? i.groups?.en ?? i.group;
  const base = i.id.replace(/-graphic$/, "");
  const special: Record<string, string> = {
    jezus: t.mercy,
    joyful: t.joyful,
    luminous: t.luminous,
    sorrowful: t.sorrowful,
    glorious: t.glorious,
  };
  const title =
    i.titles?.[lang] ??
    special[base] ??
    (places[base] && lang !== "pl"
      ? t.mary.replace("{name}", places[base])
      : i.title);
  return {
    ...i,
    group,
    title,
    subtitle: group + " · " + t[i.style ?? "painted"],
  };
}
export async function catalog(
  kind: Kind,
  w: Width,
  signal: AbortSignal,
): Promise<Item[]> {
  const json = async (url: string) =>
    (await request(url, signal, 12000)).json();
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
        const group = l.name;
        const clip = v.clips.find((c) => c.id === "010");
        return {
          kind,
          id: v.id,
          group,
          groupId: l.code,
          title: v.voice.replace(" Multilingual", ""),
          subtitle: v.backend === "omnivoice" ? "OmniVoice" : "Chatterbox",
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
        group: "",
        groupId: "tone",
        title: t.names.de ?? t.names.en ?? String(t.id),
        subtitle: "",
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
      .map((g) => [g.id, g.names]),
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
      const group = groups.get(x.category);
      return {
        kind,
        id: x.id,
        title: x.name ?? x.label.split(" · ")[0],
        titles: x.names,
        group: x.category,
        groupId: x.category,
        groups: group,
        subtitle: "",
        style: x.url.includes("/graphic/") ? "graphic" : "painted",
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
  if (item.file && !/\.(png|jpe?g)$/i.test(item.file.name)) {
    const data = new Uint8Array(await item.file.arrayBuffer());
    return /\.bin$/i.test(item.file.name) ? checked(data) : data;
  }
  if (!item.file && !item.image) throw new Problem("missing");
  const bitmap = await createImageBitmap(
    item.file ?? new Blob([await read(item.image!)]),
  );
  try {
    const h = 816 - w;
    if (!item.file && (bitmap.width !== w || bitmap.height !== h))
      throw new Problem("incompatible");
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    const scale = Math.max(w / bitmap.width, h / bitmap.height);
    const dw = bitmap.width * scale,
      dh = bitmap.height * scale;
    ctx.drawImage(bitmap, (w - dw) / 2, (h - dh) / 2, dw, dh);
    return pixels(ctx.getImageData(0, 0, w, h).data, w, h);
  } finally {
    bitmap.close();
  }
}

export function drawPixels(canvas: HTMLCanvasElement, raw: DataView) {
  if (raw.byteLength !== canvas.width * canvas.height * 2)
    throw new Problem("invalid");
  const ctx = canvas.getContext("2d")!;
  const frame = ctx.createImageData(canvas.width, canvas.height);
  for (let i = 0; i < raw.byteLength; i += 2) {
    const color = raw.getUint16(i);
    frame.data[2 * i] = ((color >> 11) * 255) / 31;
    frame.data[2 * i + 1] = (((color >> 5) & 63) * 255) / 63;
    frame.data[2 * i + 2] = ((color & 31) * 255) / 31;
    frame.data[2 * i + 3] = 255;
  }
  ctx.putImageData(frame, 0, 0);
}
