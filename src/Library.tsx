import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  BellRing,
  Check,
  ChevronRight,
  CircleCheck,
  Download,
  Image as Gallery,
  Mic,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
  HardDrive,
  CheckCheck,
} from "lucide-react";
import {
  catalog,
  categories,
  dimensions,
  fileName,
  key,
  norm,
  titleFor,
  type Item,
  type Kind,
} from "./media";
import { type Device } from "./device";
import { type Inventory } from "./serial";
import { errorText } from "./serial";
import { DeviceBar } from "./DeviceBar";
import { pictureId } from "./internal";
import { AudioPanel } from "./AudioPanel";
import { flashAudio, prepareAudio, type Manifest } from "./audio";
const icons = { picture: Gallery, voice: Mic, tone: BellRing };
const empty = { picture: [], voice: [], tone: [] };
const label = (n: number) => (n === 1 ? "Datei" : "Dateien");
function Rosary({ width }: { width: Inventory["width"] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const stop = new AbortController();
    const h = 816 - width;
    async function render() {
      const response = await fetch(
        "./design/" + dimensions(width) + ".rgb565",
        { signal: stop.signal },
      );
      const raw = new DataView(await response.arrayBuffer());
      if (!response.ok || raw.byteLength !== width * h * 2 || !canvas.current)
        return;
      const ctx = canvas.current.getContext("2d")!;
      const frame = ctx.createImageData(width, h);
      for (let i = 0; i < raw.byteLength; i += 2) {
        const color = raw.getUint16(i);
        frame.data[2 * i] = ((color >> 11) * 255) / 31;
        frame.data[2 * i + 1] = (((color >> 5) & 63) * 255) / 63;
        frame.data[2 * i + 2] = ((color & 31) * 255) / 31;
        frame.data[2 * i + 3] = 255;
      }
      ctx.putImageData(frame, 0, 0);
    }
    void render().catch(() => {});
    return () => stop.abort();
  }, [width]);
  return (
    <div
      className="rosary-stage"
      aria-hidden="true"
      data-shape={width === 368 ? "portrait" : "landscape"}
    >
      <div className="rosary-case">
        <div className="rosary-glass">
          <canvas ref={canvas} width={width} height={816 - width} />
        </div>
      </div>
    </div>
  );
}
function bytes(n: number) {
  return (
    (n >= 1e9 ? n / 1e9 : n / 1e6).toLocaleString("de", {
      maximumFractionDigits: 2,
    }) + (n >= 1e9 ? " GB" : " MB")
  );
}
function Media({ item }: { item: Item }) {
  const Icon = icons[item.kind];
  const [failed, fail] = useState(false);
  return item.image && !failed ? (
    <img
      src={item.image}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => fail(true)}
    />
  ) : (
    <span className="symbol">
      <Icon />
      {item.kind !== "picture" && <AudioLines />}
    </span>
  );
}
function Detail({
  internal,
  name,
  last,
  item,
  installed,
  active,
  writable,
  close,
  action,
}: {
  internal: boolean;
  name: string;
  last: boolean;
  item: Item;
  installed: boolean;
  active: boolean;
  writable: boolean;
  close: () => void;
  action: (what: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    ref.current!.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="detail-title" onCancel={close}>
      <button className="icon close" aria-label="Schließen" onClick={close}>
        <X />
      </button>
      <div className="detail">
        <Media item={item} />
        <h2 id="detail-title">{item.title}</h2>
        <p>{item.subtitle}</p>
        <code>{name}</code>
        {item.preview && (
          <>
            <audio controls preload="none" src={item.preview} />
            <small>Hörprobe aus dem Katalog</small>
          </>
        )}
        {confirm ? (
          <>
            <p>
              Diese Datei{" "}
              {internal ? "aus dem internen Speicher" : "von der SD-Karte"}{" "}
              löschen?
              {active && !internal
                ? " Die aktive Auswahl wechselt zurück zum internen Medienangebot."
                : ""}
            </p>
            <div className="actions">
              <button onClick={() => setConfirm(false)}>Abbrechen</button>
              <button className="danger" onClick={() => action("remove")}>
                Endgültig löschen
              </button>
            </div>
          </>
        ) : (
          <div className="actions">
            {installed ? (
              <>
                {(!active || (!internal && item.kind !== "tone")) &&
                  (item.kind !== "tone" || writable) && (
                    <button
                      className="primary"
                      onClick={() => action("select")}
                    >
                      {active
                        ? item.kind === "voice"
                          ? "Interne Stimme verwenden"
                          : "Internen Hintergrund verwenden"
                        : item.kind === "picture"
                          ? "Als Hintergrund verwenden"
                          : "Auf dem Rosary aktivieren"}
                    </button>
                  )}
                {writable && (
                  <>
                    <button onClick={() => action("export")}>
                      <Download />
                      Sichern
                    </button>
                    {last && (
                      <small>
                        Das letzte interne Bild bleibt als Reserve erhalten.
                      </small>
                    )}
                    <button
                      disabled={last}
                      className="danger"
                      onClick={() => setConfirm(true)}
                    >
                      <Trash2 />
                      Löschen
                    </button>
                  </>
                )}
              </>
            ) : (
              writable && (
                <button className="primary" onClick={() => action("put")}>
                  <Upload />
                  {internal ? "Intern speichern" : "Auf SD-Karte übertragen"}
                </button>
              )
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}

export function Library({
  device,
  info,
  disconnect,
}: {
  device: Device;
  info: Inventory;
  disconnect: (msg: string) => void;
}) {
  const [sd, setInv] = useState(info);
  const [internal, switchStorage] = useState(!info.ready);
  const flash = device.flash;
  const p = flash?.pictures;
  const selected = p?.files.find((f) => f.selected);
  const inv: Inventory =
    internal && p && flash
      ? {
          ...sd,
          token: sd.flashToken,
          bytes: p.total,
          free: p.total - p.used,
          warning: "",
          ids: {
            picture: p.files.map(pictureId),
            voice: flash.audio.files.map((f) => f.name),
            tone: [],
          },
          active: {
            voice: "",
            tone: "",
            picture: !sd.active.picture && selected ? pictureId(selected) : "",
          },
        }
      : sd;
  const filename = (item: Item) =>
    internal
      ? (p?.files.find((f) => pictureId(f) === item.id)?.name ??
        "/" + item.id + ".bin")
      : fileName(item, sd.width);
  async function install(c: Manifest, id: string, tones: number[]) {
    let handedOff = false;
    const progress = (title: string, n: number) => setBusy({ title, n });
    try {
      progress("Audiopaket prüfen", 1);
      const data = await prepareAudio(c, id, tones);
      if (device.wire) {
        handedOff = true;
        await flashAudio(device.wire, data, progress);
        disconnect(
          "Audiopartition geprüft und installiert. Nach dem Neustart erneut verbinden.",
        );
      } else {
        const audio = flash!.audio;
        audio.files = audio.files
          .filter((f) => !f.name.startsWith("tone"))
          .concat(
            tones.map((i) => ({
              name: "tone" + String(i).padStart(2, "0") + ".bin",
              size: 24576,
            })),
          );
        notify("Demo · Audiopaket geprüft. Austausch simuliert.");
      }
    } catch (e) {
      if (handedOff)
        disconnect(
          "Audiotausch nicht bestätigt. " +
            errorText(e) +
            " Bitte neu verbinden.",
        );
      else notify(errorText(e));
    } finally {
      setBusy(undefined);
    }
  }
  const [kind, change] = useState<Kind>("picture");
  const [browse, show] = useState(false);
  const [items, setItems] = useState<Record<Kind, Item[]>>(empty);
  const [loading, setLoading] = useState(true),
    [attempt, retry] = useState(0);
  const [term, search] = useState(""),
    [group, filter] = useState(""),
    [style, variant] = useState("");
  const [detail, open] = useState<Item>(),
    [selection, pick] = useState<Item[]>([]);
  const [message, notify] = useState("");
  const [busy, setBusy] = useState<{
    title: string;
    n: number;
    cancel?: () => void;
  }>();
  const task = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => task.current?.abort(), []);
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    const header = document.querySelector("header");
    if (header) header.inert = true;
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      if (header) header.inert = false;
    };
  }, [!!busy]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    Promise.allSettled(
      categories.map(async (k) => {
        const found = await catalog(k, inv.width, controller.signal);
        if (!controller.signal.aborted)
          setItems((old) => ({ ...old, [k]: found }));
      }),
    ).then(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [attempt, inv.width]);
  const writable = inv.token !== undefined;
  const room =
    kind === "voice"
      ? 64 - inv.ids.voice.length
      : kind === "picture"
        ? (internal ? 10 : 640) - inv.ids.picture.length
        : Infinity;
  const installed = (item: Item) => inv.ids[item.kind].includes(item.id);
  const active = (item: Item) => inv.active[item.kind] === item.id;
  const catalogItems = items[kind],
    index = new Map(catalogItems.map((i) => [i.id, i]));
  const source: Item[] = browse
    ? catalogItems
    : inv.ids[kind].map(
        (id) =>
          index.get(id) ?? {
            id,
            kind,
            title: id,
            group: "Lokale Dateien",
            subtitle: internal ? "Interne Datei" : "Datei auf der Karte",
          },
      );
  const groups = new Map<string, number>();
  for (const item of source)
    groups.set(item.group, (groups.get(item.group) ?? 0) + 1);
  const visible = source.filter(
    (i) =>
      (!group || i.group === group) &&
      (!style || i.subtitle.endsWith(style)) &&
      norm([i.title, i.subtitle, i.id, filename(i)].join(" ")).includes(
        norm(term.trim()),
      ),
  );
  function navigate(k: Kind, b = false) {
    change(k);
    show(b);
    filter("");
    variant("");
    search("");
    pick([]);
    notify("");
  }
  function toggle(i: Item) {
    pick((prev) =>
      prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i],
    );
  }
  async function run(what: string, list: Item[] = []) {
    if (task.current) return;
    if (what === "put" && list.length > room) {
      open(undefined);
      notify(
        "Für diese Kategorie sind noch " +
          room +
          " Plätze frei. Bitte verkleinere die Auswahl.",
      );
      return;
    }
    open(undefined);
    notify("");
    const controller = new AbortController();
    task.current = controller;
    const signal = controller.signal;
    const refresh = async () => {
      setBusy({ title: "Speicher neu einlesen", n: 0 });
      const state = await device.load((n) =>
        setBusy({ title: "Speicher neu einlesen", n }),
      );
      if (
        state.token !== info.token ||
        state.flashToken !== info.flashToken ||
        state.width !== info.width
      )
        throw Error("Karte gewechselt. Bitte erneut verbinden.");
      setInv(state);
      pick([]);
      if (what === "select" && list.length === 1 && completed === 1) {
        const item = list[0];
        const chosen = internal
          ? !state.active.picture && device.find(item.id).selected
          : state.active[item.kind] === (active(item) ? "" : item.id);
        if (!chosen) notify("Der Rosary hat die Auswahl nicht bestätigt.");
      }
    };
    let completed = 0;
    try {
      for (const item of list) {
        signal.throwIfAborted();
        const update = (p: number) =>
          setBusy({
            title:
              (list.length > 1
                ? completed + 1 + " / " + list.length + " · "
                : "") + item.title,
            n: Math.round(((completed + p) * 100) / list.length),
            cancel:
              what === "put" || what === "export"
                ? () => controller.abort()
                : undefined,
          });
        update(0);
        if (what === "put") await device.put(item, signal, update, internal);
        if (what === "select")
          await device.select(item, active(item), internal);
        if (what === "remove") await device.remove(item, internal);
        if (what === "export") {
          const body = await device.get(item, signal, update, internal);
          const a = document.createElement("a");
          a.href = URL.createObjectURL(
            new Blob([internal ? body.slice(0, -4) : body]),
          );
          a.download = filename(item).replace(/^\//, "");
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 3000);
        }
        completed++;
      }
      notify(
        what === "put"
          ? completed + " " + label(completed) + " übertragen."
          : what === "select"
            ? "Auswahl gespeichert."
            : what === "remove"
              ? "Datei gelöscht."
              : what === "export"
                ? "Datei gesichert."
                : "Übersicht aktualisiert.",
      );
    } catch (e) {
      notify(
        (completed ? completed + " abgeschlossen. " : "") +
          (signal.aborted ? "Übertragung abgebrochen." : errorText(e)),
      );
    } finally {
      try {
        await refresh();
      } catch (e) {
        disconnect(errorText(e));
      }
      setBusy(undefined);
      task.current = undefined;
    }
  }
  return (
    <>
      <DeviceBar device={device} paused={!!busy} />
      <main inert={!!busy}>
        <aside>
          <div className="device">
            <div className="online">
              <i />
              {device.wire ? "USB verbunden" : "Demo · simuliert"}
            </div>
            <Rosary width={inv.width} />
            <div className="model">
              <h2>Waveshare</h2>
              <p>ESP32-S3-Touch-AMOLED 1.8 V2</p>
              <p>
                {inv.width === 368 ? "Hochformat" : "Querformat"} · {inv.width}{" "}
                × {816 - inv.width}
              </p>
            </div>
            <div className="capacity">
              <HardDrive />
              {internal ? "Bildspeicher" : "SD-Karte"} · {bytes(inv.bytes)}
            </div>
            {inv.free !== undefined && (
              <div className="usage">
                <progress
                  aria-label="Belegter Speicher"
                  value={inv.bytes - inv.free}
                  max={inv.bytes}
                />
                <p>
                  {bytes(inv.bytes - inv.free)} belegt · {bytes(inv.free)} frei
                </p>
              </div>
            )}
          </div>
          <nav aria-label="Speicher">
            <button
              disabled={!sd.ready}
              aria-current={!internal ? "page" : undefined}
              onClick={() => {
                switchStorage(false);
                navigate("picture");
              }}
            >
              <HardDrive />
              SD-Karte{!sd.ready ? " · nicht bereit" : ""}
            </button>
            <button
              disabled={!flash}
              aria-current={internal ? "page" : undefined}
              onClick={() => {
                switchStorage(true);
                navigate("picture");
              }}
            >
              <HardDrive />
              Interner Speicher
            </button>
          </nav>
          <nav aria-label="Medien">
            {categories
              .filter((k) => !internal || k !== "tone")
              .map((k) => {
                const Icon = icons[k];
                return (
                  <button
                    key={k}
                    aria-current={kind === k ? "page" : undefined}
                    onClick={() => navigate(k)}
                  >
                    <Icon />
                    <span>
                      {internal && k === "voice"
                        ? "Audiopartition"
                        : titleFor[k]}
                    </span>
                    <b>{inv.ids[k].length}</b>
                  </button>
                );
              })}
          </nav>
          <div className="meta">
            {internal ? (
              <>{inv.ids.picture.length} / 10 Bilder · intern</>
            ) : (
              <>
                Auf der SD-Karte
                <p>
                  {inv.ids.picture.length} / 640 Bilder
                  <br />
                  {inv.ids.voice.length} / 64 Stimmen
                  <br />
                  {inv.ids.tone.length} Klangthemen
                </p>
              </>
            )}
          </div>
        </aside>
        <section className="content">
          <div className="row">
            <div>
              <small>
                Medienverwaltung · {internal ? "Interner Speicher" : "SD-Karte"}
              </small>
              <h1>
                {internal && kind === "voice"
                  ? "Audiopartition"
                  : titleFor[kind]}
              </h1>
            </div>
            <button
              className="icon"
              aria-label="Neu einlesen"
              title="Neu einlesen"
              onClick={() => {
                retry(attempt + 1);
                void run("refresh");
              }}
            >
              <RefreshCw />
            </button>
          </div>
          {!device.wire && (
            <p className="hint">
              Demo mit Beispielbestand. Änderungen bleiben nur bis zum Trennen
              im Browser.
            </p>
          )}
          {!flash && (
            <p className="hint">
              Der interne Speicher benötigt die aktualisierte SD-Karte-Firmware.
            </p>
          )}
          {!writable && (
            <p className="hint">
              Diese Firmware unterstützt die Dateiliste und die Medienauswahl.
              Für Übertragen und Löschen bitte den aktuellen Branch SD-Karte
              flashen.
            </p>
          )}
          {inv.warning && <p className="hint">{inv.warning}</p>}
          {message && (
            <div className="notice" role="status">
              {message}
              <button
                aria-label="Hinweis schließen"
                className="icon"
                onClick={() => notify("")}
              >
                <X />
              </button>
            </div>
          )}
          {internal && kind === "voice" && flash ? (
            <AudioPanel
              demo={!device.wire}
              audio={flash.audio}
              install={install}
              active={sd.active.voice}
              voices={items.voice}
              tones={items.tone}
            />
          ) : (
            <>
              {kind === "picture" && sd.active.picture && (
                <p className="hint">
                  Aktiver SD-Hintergrund · {sd.active.picture}{" "}
                  {internal
                    ? "· Ein internes Bild aktiviert wieder den Gerätespeicher."
                    : ""}
                </p>
              )}
              <div className="tabs">
                <button aria-pressed={!browse} onClick={() => navigate(kind)}>
                  {internal ? "Intern" : "Auf der Karte"} (
                  {inv.ids[kind].length})
                </button>
                <button
                  aria-pressed={browse}
                  onClick={() => navigate(kind, true)}
                >
                  Mediathek{" "}
                  {catalogItems.length ? "(" + catalogItems.length + ")" : ""}
                </button>
              </div>
              <div className="filters">
                <label>
                  <Search />
                  <input
                    type="search"
                    placeholder="Suchen …"
                    aria-label="Suchen"
                    value={term}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                {kind !== "tone" && (
                  <select
                    aria-label="Kategorie"
                    value={group}
                    onChange={(e) => filter(e.target.value)}
                  >
                    <option value="">
                      {kind === "voice" ? "Alle Sprachen" : "Alle Kategorien"} (
                      {source.length})
                    </option>
                    {Array.from(groups).map(([g, n]) => (
                      <option key={g} value={g}>
                        {g} ({n})
                      </option>
                    ))}
                  </select>
                )}
                {kind === "picture" && (
                  <select
                    aria-label="Stil"
                    value={style}
                    onChange={(e) => variant(e.target.value)}
                  >
                    <option value="">Beide Stile</option>
                    <option>Malerisch</option>
                    <option>Grafisch</option>
                  </select>
                )}
              </div>
              {!catalogItems.length && (
                <p className="hint">
                  {loading
                    ? "Katalog wird geladen …"
                    : "Katalog nicht erreichbar. Installierte Dateien bleiben verfügbar."}{" "}
                  {!loading && (
                    <button onClick={() => retry(attempt + 1)}>
                      Erneut versuchen
                    </button>
                  )}
                </p>
              )}

              <div className="subline">
                <span>
                  {visible.length} {label(visible.length)}
                </span>
                {browse && writable && visible.some((i) => !installed(i)) && (
                  <button
                    className="link"
                    onClick={() =>
                      pick([
                        ...new Set([
                          ...selection,
                          ...visible.filter((i) => !installed(i)),
                        ]),
                      ])
                    }
                  >
                    <CheckCheck />
                    Alle sichtbaren auswählen
                  </button>
                )}
                {!browse && writable && (
                  <button className="link" onClick={() => navigate(kind, true)}>
                    <Plus />
                    Hinzufügen
                  </button>
                )}
              </div>
              <div
                className={"grid " + kind}
                style={
                  {
                    "--ratio": inv.width + " / " + (816 - inv.width),
                  } as React.CSSProperties
                }
              >
                {visible.map((item) => {
                  const chosen = selection.includes(item);
                  return (
                    <article className={chosen ? "chosen" : ""} key={key(item)}>
                      <button className="tile" onClick={() => open(item)}>
                        <Media item={item} />
                        {installed(item) && (active(item) || browse) && (
                          <span className="badge">
                            <CircleCheck />
                            {active(item) ? "Aktiv" : "Installiert"}
                          </span>
                        )}
                        <span className="caption">
                          <strong>{item.title}</strong>
                          <span>{item.subtitle}</span>
                          {!browse && <code>{filename(item)}</code>}
                        </span>
                        <ChevronRight className="chev" />
                      </button>
                      {browse && writable && !installed(item) && (
                        <button
                          className="pick"
                          aria-label={item.title + " auswählen"}
                          aria-pressed={chosen}
                          onClick={() => toggle(item)}
                        >
                          {chosen ? <Check /> : <Plus />}
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
              {!visible.length && (!loading || source.length > 0) && (
                <div className="nothing">
                  {source.length
                    ? "Keine Treffer. Ändere die Suche oder die Filter."
                    : "Keine Dateien in dieser Ansicht."}
                </div>
              )}
              {selection.length > 0 && (
                <div className="selection">
                  <button
                    aria-label="Auswahl aufheben"
                    className="icon"
                    onClick={() => pick([])}
                  >
                    <X />
                  </button>
                  <strong>{selection.length} ausgewählt</strong>
                  <button
                    className="primary"
                    onClick={() => run("put", selection)}
                  >
                    <Upload />
                    Übertragen
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </main>
      {detail && (
        <Detail
          item={detail}
          internal={internal}
          name={filename(detail)}
          last={internal && inv.ids.picture.length <= 1}
          installed={installed(detail)}
          active={active(detail)}
          writable={writable}
          close={() => open(undefined)}
          action={(what) => run(what, [detail])}
        />
      )}
      {busy && (
        <div className="overlay">
          <div role="status">
            <h2>{busy.title}</h2>
            <progress max="100" value={busy.n} />
            <p>{busy.n} %</p>
            {busy.cancel && <button onClick={busy.cancel}>Abbrechen</button>}
          </div>
        </div>
      )}
    </>
  );
}
