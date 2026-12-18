import { Wire, inspect, type Inventory } from "./serial";
import { encode, key, type Item } from "./media";
import { checked, slug } from "./packing";

type Progress = (n: number) => void;
const pause = () => new Promise((r) => setTimeout(r, 90));
export class Device {
  private demoFiles = new Map<string, Uint8Array<ArrayBuffer>>();
  private snapshot?: Inventory;
  constructor(readonly wire?: Wire) {}
  async load(progress: Progress) {
    if (this.wire) this.snapshot = await inspect(this.wire, progress);
    else {
      for (const n of [10, 40, 75, 100]) {
        progress(n);
        await pause();
      }
      this.snapshot ??= {
        width:
          new URLSearchParams(location.search).get("demo") === "landscape"
            ? 448
            : 368,
        token: 1,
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
    return structuredClone(this.snapshot);
  }
  async close() {
    await this.wire?.close();
  }
  private file(args: string) {
    if (this.snapshot?.token === undefined || !this.wire)
      throw Error("USB-Dateitransfer benötigt die neue SD-Firmware.");
    return this.wire.file(this.snapshot.token, args);
  }
  async select(item: Item, reset = false) {
    const id = reset ? "" : slug(item.id);
    if (!this.wire) this.snapshot!.active[item.kind] = id;
    else if (item.kind === "tone") await this.file("tone tone " + id);
    else await this.wire.json("sd.select", { kind: item.kind, id });
  }
  async remove(item: Item) {
    if (this.wire) await this.file("delete " + item.kind + " " + slug(item.id));
    else {
      const s = this.snapshot!;
      s.ids[item.kind] = s.ids[item.kind].filter((id) => id !== item.id);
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
  async put(item: Item, signal: AbortSignal, progress: Progress) {
    const s = this.snapshot!;
    if (s.ids[item.kind].includes(item.id)) throw Error("Schon auf der Karte.");
    const bytes = await encode(item, s.width, signal, (n) =>
      progress(n * 0.25),
    );
    signal.throwIfAborted();
    if (!this.wire) {
      s.free = (s.free ?? 0) - bytes.length;
      this.demoFiles.set(key(item), bytes);
      s.ids[item.kind].push(item.id);
      progress(1);
      return;
    }
    const res = await this.file(
      "begin " + item.kind + " " + slug(item.id) + " " + bytes.length,
    );
    if (res.size !== bytes.length) throw Error("Dateigröße stimmt nicht.");
    try {
      for (let offset = 0; offset < bytes.length;) {
        signal.throwIfAborted();
        const part = bytes.subarray(offset, offset + 2304);
        const reply = await this.file(
          "data " + offset + " " + btoa(String.fromCharCode(...part)),
        );
        offset += part.length;
        if (reply.offset !== offset) throw Error("Datenblock nicht bestätigt.");
        progress(0.25 + (0.73 * offset) / bytes.length);
      }
      signal.throwIfAborted();
      await this.file("save");
      progress(1);
    } catch (e) {
      await this.file("abort").catch(() => {});
      throw e;
    }
  }
  async get(item: Item, signal: AbortSignal, progress: Progress) {
    if (!this.wire)
      return (
        this.demoFiles.get(key(item)) ??
        encode(item, this.snapshot!.width, signal, progress)
      );
    const { size } = await this.file("read " + item.kind + " " + slug(item.id));
    if (
      typeof size !== "number" ||
      !Number.isInteger(size) ||
      size <= 4 ||
      size > 1572868
    )
      throw Error("Ungültige Dateigröße.");
    const bytes = new Uint8Array(size);
    try {
      for (let offset = 0; offset < size;) {
        signal.throwIfAborted();
        const { data } = await this.file("get " + offset);
        if (typeof data !== "string") throw Error("Leere Antwort.");
        const part = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        if (part.length !== Math.min(768, size - offset))
          throw Error("Unvollständige Datei.");
        bytes.set(part, offset);
        offset += part.length;
        progress(offset / size);
      }
      const check = checked(bytes.subarray(0, -4));
      if (!bytes.slice(-4).every((b, i) => b === check[size - 4 + i]))
        throw Error("Prüfsumme falsch.");
      return bytes;
    } catch (e) {
      await this.file("abort").catch(() => {});
      throw e;
    }
  }
}
