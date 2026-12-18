import { z } from "zod";
type Packet = Record<string, unknown>;
const errors: Record<string, string> = {
  last_wallpaper: "Das letzte interne Bild bleibt als Reserve erhalten.",
  full: "Zu wenig freier Speicher.",
  device_busy: "Schließe den SD-Dialog auf dem Gerät.",
  card_changed: "Karte gewechselt. Bitte neu verbinden.",
  invalid_media: "Datei beschädigt oder nicht passend.",
  exists: "Diese Datei ist bereits vorhanden.",
  save_failed:
    "Speichern fehlgeschlagen. Prüfe den freien Speicher und die Karte.",
  expired: "Die Übertragung ist abgelaufen.",
  io: "Speicherzugriff fehlgeschlagen.",
  memory: "Arbeitsspeicher reicht nicht aus.",
  missing: "Die Datei ist nicht mehr vorhanden.",
  limit: "Das Medienlimit ist erreicht.",
  invalid_command: "Diese Firmware unterstützt keine SD-Verwaltung.",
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
    if (!navigator.serial)
      throw Error("Bitte nutze Chrome oder Edge auf einem Computer.");
    const port = await navigator.serial.requestPort();
    try {
      await port.open({ baudRate: 115200, bufferSize: 16384 });
    } catch {
      throw Error(
        "USB-Port belegt oder nicht erreichbar. Schließe Rosary Lab und den seriellen Monitor.",
      );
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
    this.pending?.finish(undefined, Error("USB-Verbindung getrennt."));
    await Promise.allSettled([this.reader.cancel(), this.writer.abort()]);
    this.writer.releaseLock();
    await this.port.close().catch(() => {});
  }
  async releaseForFlash() {
    if (this.closed) throw Error("USB-Verbindung getrennt.");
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
    if (this.closed || this.pending)
      throw Error("USB-Verbindung unterbrochen oder belegt.");
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () =>
          finish(
            undefined,
            Error("Keine Antwort. Prüfe USB-Port und SD-Firmware."),
          ),
        timeout,
      );
      const finish = (p?: Packet, error?: Error) => {
        if (this.pending?.finish !== finish) return;
        clearTimeout(timer);
        this.pending = undefined;
        if (p?.ok === true) resolve(p);
        else
          reject(
            error ??
              Error(
                errors[String(p?.error)] ??
                  "Rosary meldet einen Fehler (" + String(p?.error) + ").",
              ),
          );
      };
      this.pending = { match, finish };
      this.writer
        .write(new TextEncoder().encode(line + "\n"))
        .catch(() => finish(undefined, Error("USB-Schreibfehler.")));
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
  flashToken: count.optional(),
});
export async function inspect(
  wire: Pick<Wire, "json">,
  progress: (n: number) => void,
) {
  const read = async () => status.parse(await wire.json("sd.get"));
  const s = await read();
  if (!s.ready && s.flashToken === undefined)
    throw Error(
      "SD-Karte nicht bereit. Lege sie ein und richte sie am Rosary ein. Danach erneut verbinden.",
    );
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
        throw Error("Dateiliste unvollständig. Bitte erneut einlesen.");
      ids.push(...part);
      left += part.length;
      progress(Math.round(10 + (80 * left) / (s.voices + s.pictures)));
    }
    if (new Set(ids).size !== ids.length)
      throw Error("Doppelte Datei in der Liste.");
    return ids;
  }
  const voice = await list("voices"),
    picture = await list("pictures");
  const tone = Array.from({ length: 32 }, (_, i) => i)
    .filter((i) => s.tones & (1 << i))
    .map((n) => String(n).padStart(2, "0"));
  const final = await read();
  if (
    final.version !== s.version ||
    final.card !== s.card ||
    final.ready !== s.ready ||
    s.flashToken !== final.flashToken
  )
    throw Error("Karte wurde beim Einlesen verändert. Bitte erneut verbinden.");
  progress(100);
  return {
    width: s.width,
    ready: !!s.ready,
    flashToken: s.flashToken,
    bytes: s.total ?? s.bytes,
    free: s.free,
    token: s.usbFiles === 1 ? s.card : undefined,
    ids: { voice, picture, tone },
    active: {
      voice: final.voice,
      picture: final.picture,
      tone: String(final.soundTheme).padStart(2, "0"),
    },
    warning: s.limited
      ? "Dateiliste am Gerät begrenzt."
      : s.error
        ? "Einige Dateien sind nicht lesbar."
        : "",
  };
}
export type Inventory = Awaited<ReturnType<typeof inspect>>;

export function errorText(error: unknown) {
  if (error instanceof DOMException && error.name === "NotFoundError")
    return "Kein USB-Port ausgewählt.";
  if (error instanceof Error && error.name === "ZodError")
    return "Unerwartetes Datenformat. Bitte prüfe die Firmware und lies die Karte erneut ein.";
  return error instanceof Error ? error.message : "Bitte versuche es erneut.";
}
