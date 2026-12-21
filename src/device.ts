import { WifiWire } from "../embedded/wifi";
import { Problem } from "./i18n";
import { firmwareVersion, Wire, inspect, type Inventory } from "./serial";
import { drawPixels, encode, key, type Item } from "./media";
import { checked, slug } from "./packing";

import { demoFlash, inspectFlash, pictureId, type Flash } from "./internal";
type Progress = (n: number) => void;
const pause = () => new Promise((r) => setTimeout(r, 90));
export class Device {
  private demoFiles = new Map<string, Uint8Array<ArrayBuffer>>();
  flash?: Flash;
  private stored = new Map<string, Uint8Array<ArrayBuffer>>();
  private snapshot?: Inventory;
  constructor(readonly wire?: Pick<Wire, "json" | "file" | "close"> | WifiWire) {}
  async load(progress: Progress) {
    if (this.wire) {
      this.snapshot = await inspect(this.wire, (n) =>
        progress(Math.round(n * 0.82)),
      );
      if (!this.snapshot.firmware && this.wire instanceof Wire) {
        const { settings } = await this.wire
          .json("settings.snapshot")
          .catch(() => ({ settings: undefined }));
        this.snapshot.firmware = firmwareVersion(
          (settings as { fwVersion?: unknown })?.fwVersion,
        );
      }
      const token = this.snapshot.flashToken;
      if (token !== undefined)
        this.flash = await inspectFlash(this.wire, token);
      progress(100);
    } else {
      for (const n of [10, 40, 75, 100]) {
        progress(n);
        await pause();
      }
      this.snapshot ??= {
        width:
          new URLSearchParams(location.search).get("demo") === "landscape"
            ? 448
            : 368,
        firmware: "1.84",
        ready: true,
        flashToken: 2,
        token: 1,
        archive: { picture: [], voice: [], tone: [] },
        bytes: 15931539456,
        free: 15924824064,
        ids: {
          voice: [
            "de-florian-omnivoice",
            "pl-seraphina-omnivoice",
            "en-florian",
          ],
          picture: [
            "fatima",
            "jezus",
            "guadalupe",
            "czestochowa",
            "medjugorje",
            "lourdes",
            "joyful",
            "luminous",
            "sorrowful",
            "glorious",
          ],
          tone: ["00", "02", "05"],
        },
        active: {
          picture: "fatima",
          voice: "de-florian-omnivoice",
          tone: "00",
        },
        warning: "",
      };
    }
    if (!this.wire) this.flash ??= demoFlash();
    return structuredClone(this.snapshot);
  }
  async close() {
    await this.wire?.close();
  }
  private file(args: string, internal = false) {
    if (internal && this.wire && this.snapshot?.flashToken !== undefined)
      return this.wire.file(this.snapshot.flashToken, "flash " + args);
    if (internal) throw new Problem("needFlash");
    if (this.snapshot?.token === undefined || !this.wire)
      throw new Problem("old");
    return this.wire.file(this.snapshot.token, args);
  }
  find(id: string) {
    const row = this.flash?.pictures.files.find((f) => pictureId(f) === id);
    if (!row) throw new Problem("missing");
    return row;
  }
  private previews = new Map<string, string>();
  async thumbnail(id: string, internal: boolean) {
    const key = (internal ? "flash:" : "sd:") + id;
    const cached = this.previews.get(key);
    if (cached) return cached;
    const ref = internal ? this.find(id).handle : "picture " + slug(id);
    const { data } = await this.file(
      (!internal && this.archived({ kind: "picture", id })
        ? "archive-thumb "
        : "thumb ") + ref,
      internal,
    );
    const width = this.snapshot!.width / 8;
    const height = 816 / 8 - width;
    if (typeof data !== "string") throw new Problem("invalid");
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    if (bytes.length !== width * height * 2) throw new Problem("invalid");
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    drawPixels(canvas, new DataView(bytes.buffer));
    const url = canvas.toDataURL();
    this.previews.set(key, url);
    return url;
  }
  private archived(item: Pick<Item, "kind" | "id">) {
    return this.snapshot?.archive?.[item.kind].includes(item.id) ?? false;
  }
  async enablePack(style: string) {
    if (
      this.snapshot?.pack === undefined ||
      !["off", "painted", "graphic"].includes(style)
    )
      throw new Problem("old");
    await this.file("pack picture " + style);
  }
  async setArchived(item: Item, archive: boolean) {
    const s = this.snapshot!;
    if (!s.archive || s.token === undefined) throw new Problem("old");
    const from = (archive ? s.ids : s.archive)[item.kind];
    if (!from.includes(item.id)) throw new Problem("missing");
    if (this.wire) {
      await this.file(
        (archive ? "archive " : "restore ") + item.kind + " " + slug(item.id),
      );
      return;
    }
    const to = (archive ? s.archive : s.ids)[item.kind];
    if (
      !archive &&
      to.length >=
        (item.kind === "voice" ? 64 : item.kind === "picture" ? 640 : 32)
    )
      throw new Problem("limit");
    from.splice(from.indexOf(item.id), 1);
    to.push(item.id);
    if (archive && s.active[item.kind] === item.id) s.active[item.kind] = "";
  }
  async select(item: Item, reset = false, internal = false) {
    if (internal) {
      const row = this.find(item.id);
      if (this.wire) await this.file("select " + row.handle, true);
      else {
        this.snapshot!.active.picture = "";
        this.flash!.pictures.files.forEach((f) => (f.selected = f === row));
      }
      return;
    }
    if (!reset && this.archived(item)) throw new Problem("missing");
    const id = reset ? "" : slug(item.id);
    if (!this.wire) this.snapshot!.active[item.kind] = id;
    else if (item.kind === "tone") await this.file("tone tone " + id);
    else if (this.wire instanceof WifiWire)
      await this.file("choose " + item.kind + " " + (id || "."));
    else await this.wire.json("sd.select", { kind: item.kind, id });
  }
  async remove(item: Item, internal = false) {
    this.previews.delete((internal ? "flash:" : "sd:") + item.id);
    if (internal) {
      const row = this.find(item.id);
      const pics = this.flash!.pictures;
      if (pics.files.length <= 1) throw new Problem("last");
      if (this.wire) await this.file("delete " + row.handle, true);
      else {
        pics.files = pics.files.filter((f) => f !== row);
        pics.used -= row.size;
        this.stored.delete(item.id);
        if (row.selected) pics.files[0].selected = true;
      }
      return;
    }
    if (this.wire)
      await this.file(
        (this.archived(item) ? "archive-delete " : "delete ") +
          item.kind +
          " " +
          slug(item.id),
      );
    else {
      const s = this.snapshot!;
      const ids = this.archived(item) ? s.archive! : s.ids;
      ids[item.kind] = ids[item.kind].filter((id) => id !== item.id);
      if (s.active[item.kind] === item.id) s.active[item.kind] = "";
      s.free = Math.min(
        s.bytes,
        (s.free ?? 0) +
          (this.demoFiles.get(key(item))?.length ??
            (item.kind === "picture"
              ? 329736
              : item.kind === "voice"
                ? 1071236
                : 30000)),
      );
      this.demoFiles.delete(key(item));
    }
  }
  async put(
    item: Item,
    signal: AbortSignal,
    progress: Progress,
    internal = false,
    archive = false,
  ) {
    const s = this.snapshot!;
    if (archive && (internal || !s.archive)) throw new Problem("old");
    if (internal && item.kind !== "picture") throw new Problem("incompatible");
    if (
      internal
        ? this.flash!.pictures.files.some((f) => pictureId(f) === item.id)
        : s.ids[item.kind].includes(item.id) || this.archived(item)
    )
      throw new Problem("exists");
    const bytes = await encode(item, s.width, signal, (n) =>
      progress(n * 0.25),
    );
    signal.throwIfAborted();
    if (!this.wire) {
      if (internal) {
        const p = this.flash!.pictures;
        p.files.push({
          key: item.id,
          name: "/" + item.id + ".bin",
          size: bytes.length - 4,
          handle: item.id,
          selected: false,
        });
        p.used += bytes.length - 4;
        this.stored.set(item.id, bytes);
        progress(1);
        return;
      }
      s.free = (s.free ?? 0) - bytes.length;
      this.demoFiles.set(key(item), bytes);
      (archive ? s.archive! : s.ids)[item.kind].push(item.id);
      progress(1);
      return;
    }
    const file = (cmd: string) => this.file(cmd, internal);
    const res = await file(
      (archive ? "archive-begin " : "begin ") +
        (internal ? "" : item.kind + " ") +
        slug(item.id) +
        " " +
        bytes.length,
    );
    if (res.size !== bytes.length) throw new Problem("invalid");
    try {
      for (let offset = 0; offset < bytes.length;) {
        signal.throwIfAborted();
        const part = bytes.subarray(offset, offset + 2304);
        const reply = await file(
          "data " + offset + " " + btoa(String.fromCharCode(...part)),
        );
        offset += part.length;
        if (reply.offset !== offset) throw new Problem("block");
        progress(0.25 + (0.73 * offset) / bytes.length);
      }
      signal.throwIfAborted();
      await file("save");
      progress(1);
    } catch (e) {
      await file("abort").catch(() => {});
      throw e;
    }
  }
  async get(
    item: Item,
    signal: AbortSignal,
    progress: Progress,
    internal = false,
  ) {
    const file = (cmd: string) => this.file(cmd, internal);
    if (!this.wire)
      return (
        (internal ? this.stored.get(item.id) : this.demoFiles.get(key(item))) ??
        encode(item, this.snapshot!.width, signal, progress)
      );
    const { size } = await file(
      (!internal && this.archived(item) ? "archive-read " : "read ") +
        (internal
          ? this.find(item.id).handle
          : item.kind + " " + slug(item.id)),
    );
    if (
      typeof size !== "number" ||
      !Number.isInteger(size) ||
      size <= 4 ||
      size > 1572868
    )
      throw new Problem("invalid");
    const bytes = new Uint8Array(size);
    try {
      for (let offset = 0; offset < size;) {
        signal.throwIfAborted();
        const { data } = await file("get " + offset);
        if (typeof data !== "string") throw new Problem("timeout");
        const part = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        if (part.length !== Math.min(768, size - offset))
          throw new Problem("invalid");
        bytes.set(part, offset);
        offset += part.length;
        progress(offset / size);
      }
      const check = checked(bytes.subarray(0, -4));
      if (!bytes.slice(-4).every((b, i) => b === check[size - 4 + i]))
        throw new Problem("checksum");
      return bytes;
    } catch (e) {
      await file("abort").catch(() => {});
      throw e;
    }
  }
}
