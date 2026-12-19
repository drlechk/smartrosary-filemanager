import { Problem } from "../src/messages";
import {
  drawPixels,
  fileName,
  type Item,
  type Kind,
  type Width,
} from "../src/media";
import { slug } from "../src/packing";

export function extensions(kind: Kind, width: Width, internal: boolean) {
  if (kind === "voice") return ".srv";
  if (kind === "tone") return ".srt";
  return (
    ".png,.jpg,.jpeg," +
    (width === 368 ? ".srp" : ".srl") +
    (internal ? ",.bin" : "")
  );
}

export function localFiles(
  files: FileList,
  kind: Kind,
  accept: string,
): Item[] {
  const ids = new Set<string>();
  return Array.from(files, (file) => {
    const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    if (!accept.split(",").includes(ext)) throw new Problem("incompatible");
    if (!file.size || file.size > 16000000) throw new Problem("invalid");
    const id = slug(
      file.name
        .slice(0, -ext.length)
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "-"),
    );
    if (kind === "tone" && !/^(?:[0-2]\d|3[01])$/.test(id))
      throw new Problem("invalid");
    if (ids.has(id)) throw new Problem("exists");
    ids.add(id);
    return { file, kind, id, title: id, group: "", subtitle: file.name };
  });
}

// A batch stays in this tab while the user changes networks and authenticates
// again. Never retain a PIN, session header or storage token in the batch.
export type Prepared = {
  kind: Kind;
  width: Width;
  internal: boolean;
  archive: boolean;
  items: Item[];
};

// Keep the encoded file, never the remote URL. Generate a small preview
// locally, including when the client has switched back to the offline AP.
export function preparedItem(
  item: Item,
  width: Width,
  bytes: Uint8Array<ArrayBuffer>,
): Item {
  const name = fileName(item, width);
  const file = new File([bytes], name);
  return {
    id: item.id,
    kind: item.kind,
    title: item.title,
    subtitle: name,
    group: "",
    file,
    thumbnail:
      item.kind !== "picture"
        ? undefined
        : async () => {
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = 816 - width;
            drawPixels(
              canvas,
              new DataView(await file.slice(4, -4).arrayBuffer()),
            );
            return canvas.toDataURL("image/jpeg", 0.8);
          },
  };
}
