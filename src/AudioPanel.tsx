import { embedded } from "./environment";
import { useEffect, useState } from "react";
import type { Flash } from "./internal";
import { audioCatalog, audioSize, type Manifest } from "./audio";
import { useLanguage, errorText, fileCount } from "./i18n";
import type { Item } from "./media";
export function AudioPanel({
  audio,
  install,
  demo,
  voices,
  tones,
  active,
}: {
  audio: Flash["audio"];
  install: (catalog: Manifest, id: string, tones: number[]) => void;
  demo: boolean;
  voices: Item[];
  tones: Item[];
  active: string;
}) {
  const { lang, t } = useLanguage();
  const label = (v: Manifest["items"][number]) =>
    new Intl.DisplayNames(lang, { type: "language" }).of(v.language) +
    " · " +
    v.voice.replace(" Multilingual", "") +
    " · " +
    (v.backend === "omnivoice" ? "OmniVoice" : "Chatterbox");
  const [catalog, set] = useState<Manifest>(),
    [id, voice] = useState(""),
    [selected, select] = useState<number[]>([]),
    [error, warn] = useState<unknown>(null),
    [confirm, ask] = useState(false);
  useEffect(() => {
    if (embedded) return;
    let mounted = true;
    audioCatalog()
      .then((c) => {
        if (mounted) {
          set(c);
          voice(
            c.items.find((v) => v.id === "de-florian-omnivoice")?.id ??
              c.items[0].id,
          );
          select(c.preselected);
        }
      })
      .catch((e) => warn(e));
    return () => {
      mounted = false;
    };
  }, []);
  const item = catalog?.items.find((i) => i.id === id);
  const preview = voices.find((v) => v.id === id)?.preview;
  const chosen = catalog?.themes.filter((t) => selected.includes(t.id)) ?? [];
  const fits =
    chosen.length > 0 &&
    chosen.length <= 3 &&
    chosen.reduce((n, t) => n + t.blocks, 0) <= (item?.themeBlocks ?? 0);
  const kb = (size: number) =>
    new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(
      size / 1024,
    ) + " KiB";
  return (
    <div className="audioPanel">
      <div className="hint">
        audio-rosary · {kb(audioSize)} · {fileCount(audio.files.length, lang)}
        {active && <p>{t.priority.replace("{name}", active)}</p>}
      </div>
      <details open>
        <summary>{t.audioFiles}</summary>
        {!audio.mounted && <p>{t.unmounted}</p>}
        <ul>
          {audio.files
            .toSorted((a, b) => a.name.localeCompare(b.name))
            .map((f) => (
              <li key={f.name}>
                <code>{f.name}</code>
                <span>{kb(f.size)}</span>
              </li>
            ))}
        </ul>
      </details>
      {embedded ? (
        <p>{t.replace} · USB</p>
      ) : (
        <>
          <h2>{t.replace}</h2>
          <p>{t.selectPack}</p>
          {error != null && <p role="alert">{errorText(error, t)}</p>}
          {catalog && item && (
            <>
              <fieldset disabled={confirm}>
                <label>
                  {t.voicePack}
                  <select value={id} onChange={(e) => voice(e.target.value)}>
                    {catalog.items.map((v) => (
                      <option key={v.id} value={v.id}>
                        {label(v)}
                      </option>
                    ))}
                  </select>
                </label>
                {preview && <audio controls preload="none" src={preview} />}
                <h3>
                  {t.tone} · {selected.length} / 3
                </h3>
                <div className="toneChoice">
                  {catalog.themes.map((t) => {
                    const checked = selected.includes(t.id);
                    const sample = tones.find(
                      (x) => x.tone?.id === t.id,
                    )?.preview;
                    return (
                      <div key={t.id}>
                        <label>
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={!checked && selected.length >= 3}
                            onChange={() =>
                              select(
                                checked
                                  ? selected.filter((i) => i !== t.id)
                                  : [...selected, t.id],
                              )
                            }
                          />
                          {t.names[lang] ?? t.names.en ?? t.names.de}
                        </label>
                        {sample && (
                          <audio controls preload="none" src={sample} />
                        )}
                      </div>
                    );
                  })}
                </div>
              </fieldset>
              {!fits && <p role="alert">{t.fits}</p>}
              {confirm ? (
                <div className="hint" role="alert">
                  <strong>{label(item)}</strong>
                  <p>
                    {chosen
                      .map((t) => t.names[lang] ?? t.names.en ?? t.names.de)
                      .join(" · ")}
                  </p>
                  <p>{t.warning}</p>
                  <div className="actions">
                    <button onClick={() => ask(false)}>{t.cancel}</button>
                    <button
                      className="danger"
                      onClick={() => {
                        ask(false);
                        install(catalog, id, selected);
                      }}
                    >
                      {demo ? t.simulate : t.overwrite}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  className="primary"
                  disabled={!fits}
                  onClick={() => ask(true)}
                >
                  {t.review}
                </button>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
