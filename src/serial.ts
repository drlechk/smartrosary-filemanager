import { Problem, type Messages } from "./i18n";
import { readArchive } from "./archive";
import { z } from "zod";
export type Packet = Record<string, unknown>;
export const errors: Record<string, keyof Messages> = {
  last_wallpaper: "last",
  full: "full",
  device_busy: "busy",
  card_changed: "changed",
  invalid_media: "invalid",
  exists: "exists",
  save_failed: "failedSave",
  expired: "expired",
  io: "io",
  memory: "memory",
  missing: "missing",
  limit: "limit",
  invalid_command: "unsupported",
};
export class Wire {
  private reader: ReadableStreamDefaultReader<Uint8Array>;
  private writer: WritableStreamDefaultWriter<Uint8Array>;
  private pending?: {
    match: (p: Packet) => boolean;
    finish: (p?: Packet, e?: Error) => void;
  };
  private closed = false;
  private counter = 0;
  private constructor(
    private port: SerialPort,
    private lost: () => void,
  ) {
    this.reader = port.readable!.getReader();
    this.writer = port.writable!.getWriter();
    void this.pump();
  }
  static async open(lost: () => void) {
    if (!navigator.serial) throw new Problem("browser");
    const port = await navigator.serial.requestPort();
    try {
      await port.open({ baudRate: 115200, bufferSize: 16384 });
    } catch {
      throw new Problem("portBusy");
    }
    return new Wire(port, lost);
  }
  private async pump() {
    const decoder = new TextDecoder();
    let rest = "";
    try {
      while (!this.closed) {
        const { done, value } = await this.reader.read();
        if (done) break;
        const lines = (rest + decoder.decode(value, { stream: true })).split(
          "\n",
        );
        rest = lines.pop()!.slice(-8192);
        for (const line of lines) {
          if (!line.startsWith("{")) continue;
          let packet: Packet;
          try {
            packet = JSON.parse(line);
          } catch {
            continue;
          }
          if (packet && this.pending?.match(packet))
            this.pending.finish(packet);
        }
      }
    } catch {
      /* Port removal also ends the loop. */
    } finally {
      this.reader.releaseLock();
      if (!this.closed) {
        this.lost();
        void this.close();
      }
    }
  }
  async close() {
    if (this.closed) return;
    this.closed = true;
    this.pending?.finish(undefined, new Problem("lost"));
    await Promise.allSettled([this.reader.cancel(), this.writer.abort()]);
    this.writer.releaseLock();
    await this.port.close().catch(() => {});
  }
  async releaseForFlash() {
    if (this.closed) throw new Problem("lost");
    await this.close();
    return this.port;
  }
  private queue = Promise.resolve();
  private request(line: string, match: (p: Packet) => boolean, timeout = 5000) {
    const next = this.queue.then(() => this.send(line, match, timeout));
    this.queue = next.then(
      () => {},
      () => {},
    );
    return next;
  }
  private send(
    line: string,
    match: (p: Packet) => boolean,
    timeout = 5000,
  ): Promise<Packet> {
    if (this.closed || this.pending) throw new Problem("portBusy");
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => finish(undefined, new Problem("timeout")),
        timeout,
      );
      const finish = (p?: Packet, error?: Error) => {
        if (this.pending?.finish !== finish) return;
        clearTimeout(timer);
        this.pending = undefined;
        if (p?.ok === true) resolve(p);
        else
          reject(
            error ?? new Problem(errors[String(p?.error)] ?? "rosaryError"),
          );
      };
      this.pending = { match, finish };
      this.writer
        .write(new TextEncoder().encode(line + "\n"))
        .catch(() => finish(undefined, new Problem("writeError")));
    });
  }
  json(cmd: string, params: Packet = {}) {
    return this.request(
      JSON.stringify({ cmd, ...params }),
      (p) =>
        p.cmd === cmd &&
        (params.page === undefined || p.page === params.page || p.ok === false),
    );
  }
  async file(token: number, args: string) {
    const seq = ++this.counter;
    return this.request(
      "@SR " + seq + " " + token + " " + args,
      (p) => p.usb === seq,
      args.endsWith("save") ? 20000 : 6000,
    );
  }
}

const slug = z.string().regex(/^[a-z0-9_-]{1,32}$/);
const count = z.number().int().nonnegative();
const status = z.object({
  version: count,
  width: z.union([z.literal(368), z.literal(448)]),
  ready: count,
  bytes: count,
  voice: z.string(),
  picture: z.string(),
  tones: count,
  soundTheme: z.number(),
  voices: count.max(64),
  pictures: count.max(640),
  limited: count,
  error: count,
  card: count.optional(),
  total: count.optional(),
  free: count.optional(),
  usbFiles: count.optional(),
  bak: count.optional(),
  archive: count.optional(),
  pack: count.max(2).optional(),
  packIntro: z.literal(1).optional(),
  fwVersion: z.string().optional(),
  flashToken: count.optional(),
});
export function firmwareVersion(x: unknown) {
  return typeof x === "string" &&
    /^v?\d+(?:\.\d+){1,3}(?:[-+][\w.-]{1,22})?$/.test(x)
    ? x.replace(/^v/, "")
    : undefined;
}
export async function inspect(
  wire: Pick<Wire, "json"> & Partial<Pick<Wire, "file">>,
  progress: (n: number) => void,
) {
  const read = async () => status.parse(await wire.json("sd.get"));
  const s = await read();
  if (!s.ready && s.flashToken === undefined) throw new Problem("noCard");
  progress(10);
  let left = 0;
  async function list(type: "voices" | "pictures") {
    const ids: string[] = [];
    for (let page = 0; ids.length < s[type]; page++) {
      const part = z
        .array(slug)
        .max(10)
        .parse((await wire.json("sd." + type, { page })).ids);
      if (part.length !== Math.min(10, s[type] - ids.length))
        throw new Problem("incomplete");
      ids.push(...part);
      left += part.length;
      progress(Math.round(10 + (80 * left) / (s.voices + s.pictures)));
    }
    if (new Set(ids).size !== ids.length) throw new Problem("format");
    return ids;
  }
  const voice = await list("voices"),
    picture = await list("pictures");
  const tone = Array.from({ length: 32 }, (_, i) => i)
    .filter((i) => s.tones & (1 << i))
    .map((n) => String(n).padStart(2, "0"));
  const archive =
    s.archive === 1 &&
    s.ready &&
    s.usbFiles === 1 &&
    s.card !== undefined &&
    wire.file
      ? await readArchive((cmd) => wire.file!(s.card!, cmd), s.width, {
          voice,
          picture,
          tone,
        })
      : undefined;
  const final = await read();
  if (
    final.version !== s.version ||
    final.card !== s.card ||
    final.ready !== s.ready ||
    s.flashToken !== final.flashToken
  )
    throw new Problem("rereadChanged");
  progress(100);
  return {
    width: s.width,
    firmware: firmwareVersion(s.fwVersion),
    ready: !!s.ready,
    ...(s.ready && s.bak===1 && final.bak===1 && s.card!==undefined ? {backupCard:s.card} : {}),
    flashToken: s.flashToken,
    bytes: s.total ?? s.bytes,
    free: s.free,
    token: s.usbFiles === 1 ? s.card : undefined,
    archive,
    ...(final.pack !== undefined && s.pack === final.pack
      ? { pack: final.pack, packIntro: s.packIntro === 1 && final.packIntro === 1 }
      : {}),
    ids: { voice, picture, tone },
    active: {
      voice: final.voice,
      picture: final.picture,
      tone: String(final.soundTheme).padStart(2, "0"),
    },
    warning: s.limited
      ? ("limited" as const)
      : s.error
        ? ("unreadable" as const)
        : ("" as const),
  };
}
export type Inventory = Awaited<ReturnType<typeof inspect>>;
