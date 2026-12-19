import { useLanguage, fileCount, errorText, Problem, type Lang } from "./i18n";
import { useMemo, useEffect, useRef, useState } from "react";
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
  localize,
  type Item,
  type Kind,
} from "./media";
import { type Device } from "./device";
import { type Inventory } from "./serial";

import { DeviceBar } from "./DeviceBar";
import { pictureId } from "./internal";
import { AudioPanel } from "./AudioPanel";
import { flashAudio, prepareAudio, type Manifest } from "./audio";
const icons = { picture: Gallery, voice: Mic, tone: BellRing };
const empty = { picture: [], voice: [], tone: [] };
function Rosary({
  width,
  version,
}: {
  width: Inventory["width"];
  version?: string;
}) {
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
      role="img"
      aria-label={version ? "Smart Rosary · v" + version : "Smart Rosary"}
      title={version ? "Firmware v" + version : undefined}
      data-version={version}
      data-shape={width === 368 ? "portrait" : "landscape"}
    >
      <div className="rosary-case">
        <div className="rosary-glass">
          <canvas ref={canvas} width={width} height={816 - width} />
          {version && <span className="rosary-version">v{version}</span>}
        </div>
      </div>
    </div>
  );
}
function bytes(n: number, lang: Lang) {
  return (
    (n >= 1e9 ? n / 1e9 : n / 1e6).toLocaleString(lang, {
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
  canArchive,
  archived,
  direct,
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
  canArchive: boolean;
  archived: boolean;
  direct: boolean;
  active: boolean;
  writable: boolean;
  close: () => void;
  action: (what: string) => void;
}) {
  const { t } = useLanguage();
  const ref = useRef<HTMLDialogElement>(null);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    ref.current!.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="detail-title" onCancel={close}>
      <button className="icon close" aria-label={t.close} onClick={close}>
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
            <small>{t.preview}</small>
          </>
        )}
        {canArchive && installed && <p>{t.archiveNote}</p>}
        {confirm ? (
          <>
            <p>
              {internal ? t.deleteInternal : t.deleteCard}{" "}
              {active && !internal ? t.revert : ""}
            </p>
            <div className="actions">
              <button onClick={() => setConfirm(false)}>{t.cancel}</button>
              <button className="danger" onClick={() => action("remove")}>
                {t.erase}
              </button>
            </div>
          </>
        ) : (
          <div className="actions">
            {installed ? (
              <>
                {canArchive && (
                  <button
                    className={archived ? "primary" : ""}
                    onClick={() => action(archived ? "restore" : "archive")}
                  >
                    {archived ? t.enableAsset : t.archiveAction}
                  </button>
                )}
                {!archived &&
                  (!active || (!internal && item.kind !== "tone")) &&
                  (item.kind !== "tone" || writable) && (
                    <button
                      className="primary"
                      onClick={() => action("select")}
                    >
                      {active
                        ? item.kind === "voice"
                          ? t.internalVoice
                          : t.internalImage
                        : item.kind === "picture"
                          ? t.useImage
                          : canArchive
                            ? t.useNow
                            : t.activate}
                    </button>
                  )}
                {writable && (
                  <>
                    <button onClick={() => action("export")}>
                      <Download />
                      {t.backup}
                    </button>
                    {last && <small>{t.last}</small>}
                    <button
                      disabled={last}
                      className="danger"
                      onClick={() => setConfirm(true)}
                    >
                      <Trash2 />
                      {t.remove}
                    </button>
                  </>
                )}
              </>
            ) : (
              writable && (
                <button className="primary" onClick={() => action("put")}>
                  <Upload />
                  {internal ? t.store : direct ? t.archiveUpload : t.toCard}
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
  const { lang, t } = useLanguage();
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
          archive: undefined,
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
      progress(t.checkAudio, 1);
      const data = await prepareAudio(c, id, tones);
      if (device.wire) {
        handedOff = true;
        await flashAudio(device.wire, data, progress, t);
        disconnect(t.audioDone);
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
        notify(t.demoDone);
      }
    } catch (e) {
      if (handedOff)
        disconnect(t.failedAudio + " " + errorText(e, t) + " " + t.reconnect);
      else notify(errorText(e, t));
    } finally {
      setBusy(undefined);
    }
  }
  const [kind, change] = useState<Kind>("picture");
  const [browse, show] = useState(false);
  const [raw, setItems] = useState<Record<Kind, Item[]>>(empty);
  const items = useMemo(
    () => ({
      picture: raw.picture.map((i) => localize(i, lang)),
      tone: raw.tone.map((i) => localize(i, lang)),
      voice: raw.voice.map((i) => localize(i, lang)),
    }),
    [raw, lang],
  );
  const [loading, setLoading] = useState(true),
    [attempt, retry] = useState(0);
  const [term, search] = useState(""),
    [group, filter] = useState(""),
    [style, variant] = useState("");
  const [detail, open] = useState<Item>(),
    [selection, pick] = useState<Item[]>([]);
  const [message, notify] = useState("");
  useEffect(() => {
    notify("");
  }, [lang]);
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
  const [archiveTab, setArchiveTab] = useState(false);
  const [archiveUpload, setArchiveUpload] = useState(false);
  const canArchive = !!inv.archive && writable;
  const direct = canArchive && browse && archiveUpload;
  const archived = (item: Item) =>
    inv.archive?.[item.kind].includes(item.id) ?? false;
  const room =
    kind === "voice"
      ? 64 - inv.ids.voice.length
      : kind === "picture"
        ? (internal ? 10 : 640) - inv.ids.picture.length
        : Infinity;
  const installed = (item: Item) =>
    archived(item) || inv.ids[item.kind].includes(item.id);
  const active = (item: Item) =>
    !archived(item) && inv.active[item.kind] === item.id;
  const catalogItems = items[kind],
    index = new Map(catalogItems.map((i) => [i.id, i]));
  const source: Item[] = browse
    ? catalogItems
    : (archiveTab && inv.archive ? inv.archive : inv.ids)[kind].map(
        (id) =>
          index.get(id) ?? {
            id,
            kind,
            title: id,
            group: t.localFiles,
            subtitle: internal ? t.localFile : t.cardFile,
          },
      );
  const groups = new Map<string, { name: string; n: number }>();
  for (const i of source) {
    const id = i.groupId ?? "local";
    groups.set(id, { name: i.group, n: (groups.get(id)?.n ?? 0) + 1 });
  }
  const visible = source.filter(
    (i) =>
      (!group || (i.groupId ?? "local") === group) &&
      (!style || i.style === style) &&
      norm([i.title, i.subtitle, i.id, filename(i)].join(" ")).includes(
        norm(term.trim()),
      ),
  );
  function navigate(k: Kind, b = false, inArchive = false) {
    setArchiveTab(inArchive);
    setArchiveUpload(false);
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
      prev.some((x) => key(x) === key(i))
        ? prev.filter((x) => key(x) !== key(i))
        : [...prev, i],
    );
  }
  async function run(what: string, list: Item[] = []) {
    if (task.current) return;
    if (
      ((what === "put" && !direct) || what === "restore") &&
      list.length > room
    ) {
      open(undefined);
      notify(t.room.replace("{n}", String(room)));
      return;
    }
    open(undefined);
    notify("");
    const controller = new AbortController();
    task.current = controller;
    const signal = controller.signal;
    const refresh = async () => {
      setBusy({ title: t.reread, n: 0 });
      const state = await device.load((n) => setBusy({ title: t.reread, n }));
      if (
        state.token !== info.token ||
        state.flashToken !== info.flashToken ||
        state.width !== info.width
      )
        throw new Problem("changed");
      setInv(state);
      pick([]);
      if (
        completed &&
        (what === "archive" || what === "restore" || (what === "put" && direct))
      ) {
        const destination = what === "restore" ? state.ids : state.archive;
        if (
          !list
            .slice(0, completed)
            .every((i) => destination?.[i.kind].includes(i.id))
        )
          notify(t.notConfirmed);
      }
      if (what === "select" && list.length === 1 && completed === 1) {
        const item = list[0];
        const chosen = internal
          ? !state.active.picture && device.find(item.id).selected
          : state.active[item.kind] === (active(item) ? "" : item.id);
        if (!chosen) notify(t.notConfirmed);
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
        if (what === "put")
          await device.put(item, signal, update, internal, direct);
        if (what === "archive" || what === "restore")
          await device.setArchived(item, what === "archive");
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
        what === "archive" || (what === "put" && direct)
          ? t.archivedDone
          : what === "restore"
            ? t.enabledDone
            : what === "put"
              ? t.done.replace("{files}", fileCount(completed, lang))
              : what === "select"
                ? t.saved
                : what === "remove"
                  ? t.deleted
                  : what === "export"
                    ? t.backed
                    : t.updated,
      );
    } catch (e) {
      notify(
        (completed ? t.partial.replace("{n}", String(completed)) + " " : "") +
          (signal.aborted ? t.aborted : errorText(e, t)),
      );
    } finally {
      try {
        await refresh();
      } catch (e) {
        disconnect(errorText(e, t));
      }
      setBusy(undefined);
      task.current = undefined;
    }
  }
  return (
    <>
      <DeviceBar device={device} firmware={inv.firmware} paused={!!busy} />
      <main inert={!!busy}>
        <aside>
          <div className="device">
            <div className="online">
              <i />
              {device.wire ? t.connected : t.simulated}
            </div>
            <Rosary width={inv.width} version={inv.firmware} />
            <div className="model">
              <h2>Waveshare</h2>
              <p>ESP32-S3-Touch-AMOLED 1.8 V2</p>
              <p>
                {inv.width === 368 ? t.portrait : t.landscape} · {inv.width} ×{" "}
                {816 - inv.width}
              </p>
            </div>
            <div className="capacity">
              <HardDrive />
              {internal ? t.imageStore : t.card} · {bytes(inv.bytes, lang)}
            </div>
            {inv.free !== undefined && (
              <div className="usage">
                <progress
                  aria-label={t.usedLabel}
                  value={inv.bytes - inv.free}
                  max={inv.bytes}
                />
                <p>
                  {bytes(inv.bytes - inv.free, lang)} {t.used} ·{" "}
                  {bytes(inv.free, lang)} {t.free}
                </p>
              </div>
            )}
          </div>
          <nav aria-label={t.storage}>
            <button
              disabled={!sd.ready}
              aria-current={!internal ? "page" : undefined}
              onClick={() => {
                switchStorage(false);
                navigate("picture");
              }}
            >
              <HardDrive />
              {t.card}
              {!sd.ready ? " · " + t.notReady : ""}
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
              {t.internal}
            </button>
          </nav>
          <nav aria-label={t.media}>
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
                      {internal && k === "voice" ? t.partition : t[k]}
                    </span>
                    <b>{inv.ids[k].length}</b>
                  </button>
                );
              })}
          </nav>
          <div className="meta">
            {internal ? (
              <>
                {inv.ids.picture.length} / 10 {t.images} · {t.inside}
              </>
            ) : (
              <>
                {t.onSD}
                <p>
                  {inv.ids.picture.length} / 640 {t.images}
                  <br />
                  {inv.ids.voice.length} / 64 {t.voices}
                  <br />
                  {inv.ids.tone.length} {t.themes}
                </p>
              </>
            )}
          </div>
        </aside>
        <section className="content">
          <div className="row">
            <div>
              <small>
                {t.manage} · {internal ? t.internal : t.card}
              </small>
              <h1>{internal && kind === "voice" ? t.partition : t[kind]}</h1>
            </div>
            <button
              className="icon"
              aria-label={t.reload}
              title={t.reload}
              onClick={() => {
                retry(attempt + 1);
                void run("refresh");
              }}
            >
              <RefreshCw />
            </button>
          </div>
          {!device.wire && <p className="hint">{t.demoHint}</p>}
          {!flash && <p className="hint">{t.needFlash}</p>}
          {!writable && <p className="hint">{t.old}</p>}
          {inv.warning && <p className="hint">{t[inv.warning]}</p>}
          {message && (
            <div className="notice" role="status">
              {message}
              <button
                aria-label={t.dismiss}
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
                  {t.activePicture} · {sd.active.picture}{" "}
                  {internal ? "· " + t.back : ""}
                </p>
              )}
              <div className="tabs">
                <button
                  aria-pressed={!browse && !archiveTab}
                  onClick={() => navigate(kind)}
                >
                  {internal ? t.inside : t.onCard} ({inv.ids[kind].length})
                </button>
                {canArchive && (
                  <button
                    aria-pressed={archiveTab}
                    onClick={() => navigate(kind, false, true)}
                  >
                    {t.archive} ({inv.archive![kind].length})
                  </button>
                )}
                <button
                  aria-pressed={browse}
                  onClick={() => navigate(kind, true)}
                >
                  {t.library}{" "}
                  {catalogItems.length ? "(" + catalogItems.length + ")" : ""}
                </button>
              </div>
              {canArchive && (archiveTab || browse) && (
                <div className="hint archive-help">
                  {browse && (
                    <label>
                      <input
                        type="checkbox"
                        checked={direct}
                        onChange={(e) => setArchiveUpload(e.target.checked)}
                      />
                      {t.archiveUpload}
                    </label>
                  )}
                  {t.archiveNote}
                </div>
              )}
              <div className="filters">
                <label>
                  <Search />
                  <input
                    type="search"
                    placeholder={t.search + " …"}
                    aria-label={t.search}
                    value={term}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                {kind !== "tone" && (
                  <select
                    aria-label={t.category}
                    value={group}
                    onChange={(e) => filter(e.target.value)}
                  >
                    <option value="">
                      {kind === "voice" ? t.languages : t.categories} (
                      {source.length})
                    </option>
                    {Array.from(groups).map(([g, { name, n }]) => (
                      <option key={g} value={g}>
                        {name} ({n})
                      </option>
                    ))}
                  </select>
                )}
                {kind === "picture" && (
                  <select
                    aria-label={t.style}
                    value={style}
                    onChange={(e) => variant(e.target.value)}
                  >
                    <option value="">{t.both}</option>
                    <option value="painted">{t.painted}</option>
                    <option value="graphic">{t.graphic}</option>
                  </select>
                )}
              </div>
              {!catalogItems.length && (
                <p className="hint">
                  {loading ? t.loading : t.offline}{" "}
                  {!loading && (
                    <button onClick={() => retry(attempt + 1)}>
                      {t.retry}
                    </button>
                  )}
                </p>
              )}

              <div className="subline">
                <span>{fileCount(visible.length, lang)}</span>
                {browse && writable && visible.some((i) => !installed(i)) && (
                  <button
                    className="link"
                    onClick={() =>
                      pick([
                        ...new Map(
                          [
                            ...selection,
                            ...visible.filter((i) => !installed(i)),
                          ].map((i) => [key(i), i]),
                        ).values(),
                      ])
                    }
                  >
                    <CheckCheck />
                    {t.all}
                  </button>
                )}
                {!browse && writable && (
                  <button className="link" onClick={() => navigate(kind, true)}>
                    <Plus />
                    {t.add}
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
                  const chosen = selection.some((x) => key(x) === key(item));
                  return (
                    <article className={chosen ? "chosen" : ""} key={key(item)}>
                      <button className="tile" onClick={() => open(item)}>
                        <Media item={item} />
                        {installed(item) &&
                          (archived(item) || active(item) || browse) && (
                            <span className="badge">
                              {!archived(item) && <CircleCheck />}
                              {archived(item)
                                ? t.archive
                                : active(item)
                                  ? t.active
                                  : t.installed}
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
                          aria-label={t.pick.replace("{name}", item.title)}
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
                  {source.length ? t.noResults : t.empty}
                </div>
              )}
              {selection.length > 0 && (
                <div className="selection">
                  <button
                    aria-label={t.clear}
                    className="icon"
                    onClick={() => pick([])}
                  >
                    <X />
                  </button>
                  <strong>
                    {t.chosen.replace("{n}", String(selection.length))}
                  </strong>
                  <button
                    className="primary"
                    onClick={() =>
                      run(
                        "put",
                        selection.map((i) => index.get(i.id) ?? i),
                      )
                    }
                  >
                    <Upload />
                    {direct ? t.archiveAction : t.transfer}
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
          canArchive={canArchive}
          archived={archived(detail)}
          direct={direct}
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
            {busy.cancel && <button onClick={busy.cancel}>{t.cancel}</button>}
          </div>
        </div>
      )}
    </>
  );
}
