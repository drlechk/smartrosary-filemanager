import { Backups, backupBadge, parseBackupReply } from "./Backups";
import { plan, styles } from "./mysteries";
import { embedded } from "./environment";
import { Wire } from "./serial";
import {
  extensions,
  localFiles,
  preparedItem,
  type Prepared,
} from "../embedded/files";
import { Preview } from "../embedded/Preview";
import { useLanguage, fileCount, errorText, Problem, type Lang } from "./i18n";
import { useMemo, useEffect, useRef, useState, useCallback } from "react";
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
  drawPixels,
  encode,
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
    async function render() {
      const bytes = embedded
        ? Uint8Array.from(
            atob(document.getElementById("frame-" + width)!.textContent!),
            (c) => c.charCodeAt(0),
          ).buffer
        : await fetch("./design/" + dimensions(width) + ".rgb565", {
            signal: stop.signal,
          }).then((r) => r.arrayBuffer());
      if (canvas.current) drawPixels(canvas.current, new DataView(bytes));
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
  const fallback = (
    <span className="symbol">
      <Icon />
      {item.kind !== "picture" && <AudioLines />}
    </span>
  );
  if (embedded && item.kind === "picture" && !item.image)
    return <Preview item={item} fallback={fallback} />;
  return item.image && !failed ? (
    <img
      src={item.image}
      crossOrigin="anonymous"
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => fail(true)}
    />
  ) : (
    fallback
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
            <audio
              controls
              crossOrigin="anonymous"
              preload="none"
              src={item.preview}
            />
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
                <>
                  {embedded && !item.file && (
                    <button onClick={() => action("prepare")}>
                      <Download />
                      {t.prepare}
                    </button>
                  )}
                  <button className="primary" onClick={() => action("put")}>
                    <Upload />
                    {internal ? t.store : direct ? t.archiveUpload : t.toCard}
                  </button>
                </>
              )
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}

export function Library({
  dashboard,
  openAudio,
  device,
  info,
  disconnect,
  prepared,
  reconnect,
}: {
  openAudio?: (voice: boolean) => void;
  dashboard?: (task?: {title:string; n:number}) => void;
  prepared?: Prepared;
  reconnect: (batch: Prepared) => void;
  device: Device;
  info: Inventory;
  disconnect: (msg: string) => void;
}) {
  const { lang, t } = useLanguage();
  const content = useRef<HTMLElement>(null);
  const [sd, setInv] = useState(info);
  const [internal, switchStorage] = useState(prepared?.internal ?? !info.ready);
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
    if (embedded) return;
    let handedOff = false;
    const progress = (title: string, n: number) => setBusy({ title, n });
    try {
      progress(t.checkAudio, 1);
      const data = await prepareAudio(c, id, tones);
      if (device.wire instanceof Wire) {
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
  const [kind, change] = useState<Kind>(prepared?.kind ?? "picture");
  type View = "backups" | "installed" | "archive" | "library" | "local";
  const [view, show] = useState<View>(prepared ? "local" : "installed");
  const archiveTab = view === "archive";
  const library = view === "library";
  const browse = library || view === "local";
  const [local, setLocal] = useState<Record<Kind, Item[]>>(
    prepared ? { ...empty, [prepared.kind]: prepared.items } : empty,
  );
  const [raw, setItems] = useState<Record<Kind, Item[]>>(empty);
  const items = useMemo(
    () => ({
      picture: raw.picture.map((i) => localize(i, lang)),
      tone: raw.tone.map((i) => localize(i, lang)),
      voice: raw.voice.map((i) => localize(i, lang)),
    }),
    [raw, lang],
  );
  const [loading, setLoading] = useState(!embedded),
    [attempt, retry] = useState(0);
  const [term, search] = useState(""),
    [group, filter] = useState(""),
    [style, variant] = useState("");
  const [detail, open] = useState<Item>();
  const [message, notify] = useState("");
  useEffect(() => {
    notify("");
  }, [lang]);
  const [busy, setBusy] = useState<{
    title: string;
    n: number;
    cancel?: () => void;
  }>();
  useEffect(() => { dashboard?.(busy); }, [busy, dashboard]);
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
  // Only contact a public server after the Wi-Fi user opens the library.
  const requested = embedded ? (library ? kind : null) : "all";
  useEffect(() => {
    if (!requested) return;
    const controller = new AbortController();
    setLoading(true);
    Promise.allSettled(
      (requested === "all" ? categories : [requested]).map(async (k) => {
        const found = await catalog(k, inv.width, controller.signal);
        if (!controller.signal.aborted)
          setItems((old) => ({ ...old, [k]: found }));
      }),
    ).then(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [attempt, inv.width, requested]);
  const writable = inv.token !== undefined;
  const [archiveUpload, setArchiveUpload] = useState(
    prepared?.archive ?? false,
  );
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
  const [selection, pick] = useState<Item[]>(
    () => prepared?.items.filter((i) => !installed(i)) ?? [],
  );
  const catalogItems = items[kind];
  const browserItems =
    view === "local" ? local[kind].map((i) => localize(i, lang)) : catalogItems;
  const index = new Map(browserItems.map((i) => [i.id, i]));
  const packs =
    !internal &&
    kind === "picture" &&
    !archiveTab &&
    !direct &&
    (!embedded || library || prepared?.kind === "picture")
      ? styles.slice(1).flatMap((style) => {
          const batch = plan(
            sd,
            prepared?.kind === "picture" && !library
              ? prepared.items
              : catalogItems,
            style,
          );
          return batch ? [{ style, ...batch }] : [];
        })
      : [];
  const picker = useRef<HTMLInputElement>(null);
  const pictures = useMemo(
    () =>
      new Map(
        (internal
          ? (p?.files.map(pictureId) ?? [])
          : [...sd.ids.picture, ...(sd.archive?.picture ?? [])]
        ).map((id) => [id, () => device.thumbnail(id, internal)]),
      ),
    [internal, p, sd, device],
  );
  const source: Item[] = browse
    ? browserItems
    : (archiveTab && inv.archive ? inv.archive : inv.ids)[kind].map((id) => {
        const online = index.get(id);
        if (!embedded && online) return online;
        const item: Item = {
          id,
          kind,
          title: id,
          group: t.localFiles,
          subtitle: internal ? t.localFile : t.cardFile,
        };
        if (embedded && kind === "picture") {
          item.thumbnail = pictures.get(id);
          item.style = id.endsWith("-graphic") ? "graphic" : "painted";
          return localize(item, lang);
        }
        return item;
      });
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
  const PackPanel = dashboard ? "details" : "section";
  const backupsAvailable = !internal && sd.backupCard !== undefined && !!device.wire;
  // The Dashboard needs the count before the backups panel is opened.
  // Never send this extra read on the standalone USB or embedded Wi-Fi paths.
  const [backupSummary, setBackupSummary] = useState<{inventory: Inventory; value: string}>();
  const backupCount = backupSummary?.inventory === sd ? backupSummary.value : undefined;
  const reportCount = useCallback((value:string) => setBackupSummary({inventory:sd,value}), [sd]);
  const showingBackups = view === "backups";
  useEffect(() => {
    const card = sd.backupCard;
    if (!dashboard || internal || !device.wire || card === undefined ||
        showingBackups || backupCount !== undefined) return;
    let active = true;
    device.wire.json("sd.backup", {op:"list",card:String(card)})
      .then(parseBackupReply)
      .then(data => { if (active) reportCount(backupBadge(data)); })
      .catch(() => { if (active) reportCount("—"); });
    return () => { active = false; };
  }, [dashboard, internal, device.wire, sd, showingBackups, backupCount, reportCount]);
  const mediaKinds = categories.filter(k =>
    !internal || (dashboard ? k === "picture" || !!openAudio : k !== "tone")
  );
  function chooseStorage(next: boolean) {
    if (internal !== next && embedded) setLocal(empty);
    switchStorage(next);
    navigate("picture");
  }
  function chooseMedia(value: string) {
    if (value === "backups" && backupsAvailable) return navigate("picture", "backups");
    const k = mediaKinds.find(kind => kind === value);
    if (!k) return;
    if (internal && openAudio && k !== "picture") return openAudio(k === "voice");
    navigate(k, embedded && library && !internal ? "library" : "installed");
  }
  const backupButton = backupsAvailable && (
    <button aria-current={showingBackups ? "page" : undefined}
      onClick={() => chooseMedia("backups")}>
      <HardDrive /><span>{t.sdBackups}</span>
      {dashboard && <b>{backupCount ?? "…"}</b>}
    </button>
  );
  function navigate(k: Kind, next: View = "installed") {
    if (embedded && (view !== next || k !== kind))
      setLoading(next === "library");
    if (dashboard && content.current) content.current.scrollTop = 0;
    setArchiveUpload(false);
    change(k);
    show(next);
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
    const pack = what.startsWith("pack:") ? what.slice(5) : "";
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
      if (
        pack &&
        activated &&
        (state.pack === undefined || styles[state.pack] !== pack)
      )
        notify(t.notConfirmed);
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
    let activated = false;
    let completed = 0;
    const batch: Item[] = [];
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
              pack || what === "put" || what === "export" || what === "prepare"
                ? () => controller.abort()
                : undefined,
          });
        update(0);
        if (what === "prepare") {
          const bytes = await encode(item, inv.width, signal, update);
          signal.throwIfAborted();
          batch.push(preparedItem(item, inv.width, bytes));
          update(1);
        }
        if (pack) {
          if (archived(item)) await device.setArchived(item, false);
          else await device.put(item, signal, update, false, false);
        }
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
      if (what === "prepare") {
        reconnect({
          kind,
          width: inv.width,
          internal,
          archive: direct,
          items: batch,
        });
        return;
      }
      if (pack) {
        signal.throwIfAborted();
        await device.enablePack(pack);
        activated = true;
        notify(t.saved);
        return;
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
        (completed && what !== "prepare"
          ? t.partial.replace("{n}", String(completed)) + " "
          : "") + (signal.aborted ? t.aborted : errorText(e, t)),
      );
    } finally {
      try {
        if (what !== "prepare") await refresh();
      } catch (e) {
        disconnect(errorText(e, t));
      }
      setBusy(undefined);
      task.current = undefined;
    }
  }
  return (
    <>
      {!dashboard && <DeviceBar
        device={device}
        firmware={inv.firmware}
        paused={!!busy || (embedded && library)}
      />}
      <main inert={!!busy}>
        <aside>
          <div className="device">
            {!dashboard && <>
            <div className="online">
              <i />
              {embedded
                ? library
                  ? "Wi-Fi"
                  : t.connected.replace("USB", "Wi-Fi")
                : device.wire
                  ? t.connected
                  : t.simulated}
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
            </>}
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
          {dashboard && (
            <div className="compactStorage">
              <select aria-label={t.storage} value={internal ? "flash" : "sd"}
                onChange={e => chooseStorage(e.target.value === "flash")}>
                <option value="sd" disabled={!sd.ready}>{t.card}{!sd.ready ? " · " + t.notReady : ""}</option>
                <option value="flash" disabled={!flash}>{t.internal}</option>
              </select>
              <select aria-label={t.media} value={view === "backups" ? view : kind}
                onChange={e => chooseMedia(e.target.value)}>
                {mediaKinds.map(k => <option key={k} value={k}>{t[k]}</option>)}
                {backupsAvailable && <option value="backups">{t.sdBackups} ({backupCount ?? "…"})</option>}
              </select>
            </div>
          )}
          <nav aria-label={t.storage}>
            <button disabled={!sd.ready} aria-current={!internal ? "page" : undefined}
              onClick={() => chooseStorage(false)}>
              <HardDrive />{t.card}{!sd.ready ? " · " + t.notReady : ""}
            </button>
            <button disabled={!flash} aria-current={internal ? "page" : undefined}
              onClick={() => chooseStorage(true)}>
              <HardDrive />{t.internal}
            </button>
          </nav>
          <nav aria-label={t.media}>
            {!dashboard && backupButton}
            {mediaKinds.map(k => {
              const Icon = icons[k];
              const dialog = internal && !!openAudio && k !== "picture";
              return (
                <button key={k} aria-haspopup={dialog ? "dialog" : undefined}
                  aria-current={view !== "backups" && kind === k ? "page" : undefined}
                  onClick={() => chooseMedia(k)}>
                  <Icon />
                  <span>{internal && !dashboard && k === "voice" ? t.partition : t[k]}</span>
                  {!dialog && <b>{inv.ids[k].length}</b>}
                </button>
              );
            })}
            {dashboard && backupButton}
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
        <section className="content" ref={content} tabIndex={dashboard ? 0 : undefined}>
          <div className="row">
            <div>
              <small>
                {t.manage} · {internal ? t.internal : t.card}
              </small>
              <h1>{view==="backups" ? t.sdBackups : internal && kind === "voice" ? t.partition : t[kind]}</h1>
            </div>
            <button
              className="icon"
              aria-label={t.reload}
              title={t.reload}
              onClick={() => {
                retry(attempt + 1);
                if (!embedded || !library) void run("refresh");
              }}
            >
              <RefreshCw />
            </button>
          </div>
          {!device.wire && <p className="hint">{t.demoHint}</p>}
          {view!=="backups" && !flash && <p className="hint">{t.needFlash}</p>}
          {view!=="backups" && !writable && <p className="hint">{t.old}</p>}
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
          {view==="backups" && !internal && device.wire && sd.backupCard!==undefined ? (
            <Backups key={sd.backupCard} card={sd.backupCard} wire={device.wire}
              onCount={dashboard ? reportCount : undefined}/>
          ) : internal && kind === "voice" && flash ? (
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
              {kind === "picture" && sd.active.picture && (!dashboard || internal || browse || archiveTab) && (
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
                    onClick={() => navigate(kind, "archive")}
                  >
                    {t.archive} ({inv.archive![kind].length})
                  </button>
                )}
                {embedded && (
                  <button
                    aria-pressed={view === "local"}
                    onClick={() => navigate(kind, "local")}
                  >
                    {t.localFiles}{" "}
                    {local[kind].length ? "(" + local[kind].length + ")" : ""}
                  </button>
                )}
                <button
                  aria-pressed={library}
                  onClick={() => navigate(kind, "library")}
                >
                  {t.library}{" "}
                  {catalogItems.length ? "(" + catalogItems.length + ")" : ""}
                </button>
              </div>
              {!internal &&
                kind === "picture" &&
                !archiveTab &&
                sd.pack !== undefined &&
                (packs.length > 0 || sd.pack > 0) && (
                  <PackPanel className="hint mystery-pack">
                    {dashboard ? <summary>{t.mysteryPack}</summary> : <strong>{t.mysteryPack}</strong>}
                    <p>{sd.packIntro ? t.packIntroHelp : t.packHelp}</p>
                    {sd.pack > 0 && (
                      <p>
                        {t.packActive} · {sd.pack === 1 ? t.painted : t.graphic}
                      </p>
                    )}
                    {packs.map(({ style, items, fits }) => (
                      <span key={style}>
                        {!fits ? (
                          t.packSpace
                        ) : (
                          <>
                            <button onClick={() => run("pack:" + style, items)}>
                              {t.packInstall} ·{" "}
                              {style === "graphic" ? t.graphic : t.painted}
                            </button>
                            {embedded && library && items.length > 0 && (
                              <button
                                onClick={() =>
                                  run(
                                    "prepare",
                                    catalogItems.filter((i) =>
                                      new RegExp(
                                        "^(joy|lum|sor|glo)" + (sd.packIntro ? "[0-5]" : "[1-5]") +
                                          (style === "graphic"
                                            ? "-graphic"
                                            : "") +
                                          "$",
                                      ).test(i.id),
                                    ),
                                  )
                                }
                              >
                                {t.prepare} ·{" "}
                                {style === "graphic" ? t.graphic : t.painted}
                              </button>
                            )}
                          </>
                        )}
                      </span>
                    ))}
                    {sd.pack > 0 && (
                      <button onClick={() => run("pack:off")}>
                        {t.packOff}
                      </button>
                    )}
                  </PackPanel>
                )}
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
                {kind !== "tone" && (!embedded || groups.size > 1) && (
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
                {kind === "picture" && view !== "local" && (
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
              {embedded && library && catalogItems.length > 0 && (
                <p className="hint">{t.clientInternet}</p>
              )}
              {(!embedded || library) && !catalogItems.length && (
                <p className="hint">
                  {loading ? t.loading : embedded ? t.switchNetwork : t.offline}{" "}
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
                {embedded && !library && writable && (
                  <>
                    <input
                      hidden
                      type="file"
                      multiple
                      ref={picker}
                      aria-label={t.add}
                      accept={extensions(kind, inv.width, internal)}
                      onChange={(e) => {
                        const input = e.currentTarget;
                        if (!input.files?.length) return;
                        try {
                          const files = localFiles(
                            input.files,
                            kind,
                            input.accept,
                          );
                          navigate(kind, "local");
                          setLocal((old) => ({ ...old, [kind]: files }));
                          pick(files.filter((i) => !installed(i)));
                        } catch (e) {
                          notify(errorText(e, t));
                        } finally {
                          input.value = "";
                        }
                      }}
                    />
                    <button
                      className="link"
                      onClick={() => picker.current?.click()}
                    >
                      <Plus />
                      {t.add}
                    </button>
                  </>
                )}
                {!embedded && !browse && writable && (
                  <button
                    className="link"
                    onClick={() => navigate(kind, "library")}
                  >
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
              {view === "local" && !source.length && (
                <p className="hint">
                  {extensions(kind, inv.width, internal).split(",").join(" · ")}
                </p>
              )}
              {!visible.length &&
                (!loading || source.length > 0 || (embedded && !library)) &&
                !(embedded && library && !source.length) && (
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
                  {embedded && library && (
                    <button onClick={() => run("prepare", selection)}>
                      <Download />
                      {t.prepare}
                    </button>
                  )}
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
