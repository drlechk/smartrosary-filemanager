import { useEffect, useState } from "react";
import type { Flash } from "./internal";
import { audioCatalog, audioSize, type Manifest } from "./audio";
import { errorText } from "./serial";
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
  const [catalog, set] = useState<Manifest>(),
    [id, voice] = useState(""),
    [selected, select] = useState<number[]>([]),
    [error, warn] = useState(""),
    [confirm, ask] = useState(false);
  useEffect(() => {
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
      .catch((e) => warn(errorText(e)));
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
    new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 }).format(
      size / 1024,
    ) + " KiB";
  return (
    <div className="audioPanel">
      <div className="hint">
        audio-rosary · {kb(audioSize)} · {audio.files.length} Dateien
        {active && (
          <p>
            Die SD-Stimme „{active}“ hat Vorrang. Wähle auf der SD-Karte
            „Interne Stimme verwenden“, um die neue Stimme zu hören.
          </p>
        )}
      </div>
      <details open>
        <summary>Installierte Audiodateien</summary>
        {!audio.mounted && <p>Die Audiopartition ist nicht eingehängt.</p>}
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
      <h2>Audiopartition ersetzen</h2>
      <p>
        Wähle eine Stimme und bis zu drei Hinweistöne. Die Dateien werden als
        gemeinsames Paket installiert.
      </p>
      {error && <p role="alert">{error}</p>}
      {catalog && item && (
        <>
          <fieldset disabled={confirm}>
            <label>
              Sprachpaket
              <select value={id} onChange={(e) => voice(e.target.value)}>
                {catalog.items.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
            {preview && <audio controls preload="none" src={preview} />}
            <h3>Hinweistöne · {selected.length} von 3</h3>
            <div className="toneChoice">
              {catalog.themes.map((t) => {
                const checked = selected.includes(t.id);
                const sample = tones.find((x) => x.tone?.id === t.id)?.preview;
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
                      {t.names.de}
                    </label>
                    {sample && <audio controls preload="none" src={sample} />}
                  </div>
                );
              })}
            </div>
          </fieldset>
          {!fits && (
            <p role="alert">
              Wähle ein bis drei Klangthemen, die in das Paket passen.
            </p>
          )}
          {confirm ? (
            <div className="hint" role="alert">
              <strong>{item.label}</strong>
              <p>{chosen.map((t) => t.names.de).join(" · ")}</p>
              <p>
                Die bisherige interne Stimme und alle internen Hinweistöne
                werden überschrieben. Bilder, Einstellungen und SD-Karte bleiben
                erhalten. USB bis zum Abschluss angeschlossen lassen. Bei einer
                Unterbrechung kann eine erneute Audioinstallation erforderlich
                sein. Anschließend den Rosary neu verbinden.
              </p>
              <div className="actions">
                <button onClick={() => ask(false)}>Abbrechen</button>
                <button
                  className="danger"
                  onClick={() => {
                    ask(false);
                    install(catalog, id, selected);
                  }}
                >
                  {demo
                    ? "Austausch simulieren"
                    : "Jetzt Audiopartition überschreiben"}
                </button>
              </div>
            </div>
          ) : (
            <button
              className="primary"
              disabled={!fits}
              onClick={() => ask(true)}
            >
              Paket überprüfen
            </button>
          )}
        </>
      )}
    </div>
  );
}
