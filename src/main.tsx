import type { Prepared } from "../embedded/files";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { WifiWire } from "../embedded/wifi";
import { embedded } from "./environment";
import { Unplug, Usb, Wifi } from "lucide-react";
import scenery from "./splash.html?raw";
import halo from "./halo.svg?raw";
import { Wire, type Inventory } from "./serial";
import { BluetoothFiles, BluetoothSession, radio } from "./BluetoothFiles";
import { Device } from "./device";
import { Library } from "./Library";
import "./style.css";
import "./masthead.css";

import {
  Locale,
  useLanguage,
  languageOf,
  initialLanguage,
  rememberLanguage,
  languages,
  errorText,
  type Lang,
} from "./i18n";
function LanguagePicker({ change }: { change: (lang: Lang) => void }) {
  const { lang, t } = useLanguage();
  return (
    <select
      className="languagePicker sr-language"
      aria-label={t.language}
      value={lang}
      onChange={(e) => {
        const next = languageOf(e.target.value);
        if (next) {
          rememberLanguage(next);
          change(next);
        }
      }}
    >
      {Object.entries(languages).map(([code, name]) => (
        <option
          key={code}
          value={code}
          lang={code}
          title={name}
          aria-label={name}
        >
          {code.toUpperCase()}
        </option>
      ))}
    </select>
  );
}
function Theme() {
  const { t } = useLanguage();
  const [dark, toggle] = useState(
    document.documentElement.dataset.srTheme === "dark",
  );
  return (
    <button
      aria-label={dark ? t.light : t.dark}
      className="icon"
      id="sr-mode"
      onClick={() => {
        document.documentElement.dataset.srTheme = dark ? "light" : "dark";
        toggle(!dark);
      }}
    >
      {dark ? "☀" : "☾"}
    </button>
  );
}
function Footer() {
  const { lang, t } = useLanguage();
  if (embedded) return null;
  const stamp = new Date(document.lastModified);
  return (
    <footer className="footer">
      <Links />
      <div id="deployInfo" className="deploy-info">
        {import.meta.env.DEV ? (
          t.local
        ) : (
          <>
            {t.deploy} ·{" "}
            <time dateTime={stamp.toISOString()}>
              {stamp.toLocaleString(lang, {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </time>
          </>
        )}
      </div>
    </footer>
  );
}
function Links() {
  const { lang, t } = useLanguage();
  return (
    <span className="sr-project-links">
      <a href={"https://drlechk.github.io/smartrosary/" + lang + ".html"}>
        Smart Rosary
      </a>
      <a
        href={"https://drlechk.github.io/smartrosary/privacy-" + lang + ".html"}
      >
        {t.privacy}
      </a>
      <a href={"https://drlechk.github.io/smartrosary/about-" + lang + ".html"}>
        {t.about}
      </a>
    </span>
  );
}
function App() {
  const [lang, setLang] = useState(initialLanguage);
  useLayoutEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return (
    <Locale.Provider value={lang}>
      <Manager change={setLang} />
    </Locale.Provider>
  );
}
function Manager({ change }: { change: (lang: Lang) => void }) {
  const { lang, t } = useLanguage();
  const picker = (
    <LanguagePicker
      change={(next) => {
        setError("");
        change(next);
      }}
    />
  );
  const [bt,setBT]=useState<BluetoothSession>();
  const currentBT=useRef<BluetoothSession | undefined>(undefined);
  const [connectingBT,waitBT]=useState(false);
  const [pending, keep] = useState<Prepared>();
  const [session, start] = useState<{
    device: Device;
    info: Inventory;
    prepared?: Prepared;
  }>();
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState("");
  const generation = useRef(0);
  const current = useRef<Device | undefined>(undefined);
  function reconnect(batch: Prepared) {
    // The client may now be on a different network. Do not send the old
    // session token there. Leaving the AP already invalidates it on-device.
    current.current = undefined;
    keep(batch);
    disconnect();
  }
  function disconnect(message = "") {
    generation.current++;
    currentBT.current?.close();
    currentBT.current=undefined;
    waitBT(false);setBT(undefined);
    const device = current.current;
    current.current = undefined;
    start(undefined);
    setError(message);
    setProgress(undefined);
    void device?.close();
  }
  useEffect(() => {
    const leave = () => disconnect();
    window.addEventListener("pagehide", leave);
    return () => window.removeEventListener("pagehide", leave);
  }, []);
  async function connect(demo = false, pin = "") {
    const id = ++generation.current;
    setError("");
    setProgress(0);
    try {
      const lost = () => {
        if (generation.current === id)
          disconnect(embedded ? t.pinFail : "lost");
      };
      const wire = embedded
        ? await WifiWire.open(pin, lost)
        : demo
          ? undefined
          : await Wire.open(lost);
      if (id !== generation.current) {
        await wire?.close();
        return;
      }
      const device = new Device(wire);
      current.current = device;
      const info = await device.load((n) => {
        if (id === generation.current) setProgress(n);
      });
      if (id !== generation.current) return;
      if (
        pending &&
        ((pending.kind === "picture" && pending.width !== info.width) ||
          (!pending.internal && info.token === undefined) ||
          (pending.internal && !device.flash) ||
          (pending.archive && !info.archive))
      ) {
        disconnect(t.incompatible);
        return;
      }
      start({ device, info, prepared: pending });
      keep(undefined);
    } catch (e) {
      if (id === generation.current) disconnect(errorText(e, t));
    }
  }
  async function connectBT(){
    const id=++generation.current;
    setProgress(0);setError("");waitBT(true);
    try{
      const link=await BluetoothSession.open(()=>{if(generation.current===id)disconnect(t.io)},n=>{if(generation.current===id)setProgress(n)});
      if(generation.current!==id){link.close();return;}
      currentBT.current=link;setBT(link);
    }catch(e){if(id===generation.current)disconnect(e instanceof DOMException && e.name==="NotFoundError"?"":t.btAllow+" "+t.io)}
  }
  if (!session && !bt)
    return (
      <section
        role="region"
        aria-label={t.connectTitle}
        id="dashboardSplash"
        data-phase="connect"
      >
        <div className="art" dangerouslySetInnerHTML={{ __html: scenery }} />
        <div id="splashTools">
          <Theme />
          {picker}
        </div>
        <div className="splash-center">
          <div className="splash-mark">
            <div dangerouslySetInnerHTML={{ __html: halo }} />
            <img src="./favicon.svg" width="128" height="128" alt="" />
          </div>
          <div id="splashName">Smart Rosary</div>
          <div className="splash-subtitle">File Manager</div>
          <div className="splash-action">
            {progress === undefined ? (
              embedded ? (
                <form
                  className="pinForm"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const form = event.currentTarget;
                    const pin = String(new FormData(form).get("pin"));
                    form.reset();
                    void connect(false, pin);
                  }}
                >
                  {pending && (
                    <div className="prepared">
                      {t.returnWifi}{" "}
                      <button
                        type="button"
                        className="link"
                        onClick={() => {
                          keep(undefined);
                          setError("");
                        }}
                      >
                        {t.cancel}
                      </button>
                    </div>
                  )}
                  <input
                    name="pin"
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]{4}"
                    required
                    maxLength={4}
                    autoComplete="off"
                    placeholder="PIN"
                    aria-label="PIN"
                  />
                  <button id="splashConnect">
                    <Wifi />
                    {t.unlock}
                  </button>
                  <p id="splashStatus" role="status">
                    {(error === "lost" ? t.lost : error) || t.pinHelp}
                  </p>
                </form>
              ) : (
                <>
                  {!embedded && radio()?.requestDevice && new URLSearchParams(location.search).get("transport")!=="usb" &&
                    <button id="splashBluetooth" onClick={()=>void connectBT()}>Bluetooth</button>}
                  <button id="splashConnect" onClick={() => connect()}>
                    <Usb />
                    {t.connect}
                  </button>
                  <p id="splashStatus" role="status">
                    {(error === "lost" ? t.lost : error) ||
                      ("serial" in navigator ? t.help : t.browser)}
                  </p>
                  <button className="demo" onClick={() => connect(true)}>
                    {t.demo}
                  </button>
                </>
              )
            ) : (
              <>
                <progress max={100} value={progress} />
                <div role="status">
                  {embedded || progress > 0 ? t.reading : connectingBT ? t.btAllow : t.waiting} ·{" "}
                  {progress} %
                </div>
              </>
            )}
          </div>
        </div>
        <Footer />
      </section>
    );
  return (
    <>
      <header className="sr-mast">
        <a
          className="sr-home"
          href={"https://drlechk.github.io/smartrosary/" + lang + ".html"}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Smart Rosary · File Manager"
        >
          <img src="./favicon.svg" alt="" />
          <span className="sr-wordmark">
            Smart Rosary<span>File Manager</span>
          </span>
        </a>
        {session && !session.device.wire && <b className="demoTag">Demo</b>}
        <div className="sr-tools">
          <Theme />
          {picker}
          <button
            onClick={() => disconnect()}
            aria-label={t.disconnect}
            title={t.disconnect}
          >
            <Unplug />
            <span>{t.disconnect}</span>
          </button>
        </div>
      </header>
      {!embedded && bt && <BluetoothFiles session={bt}/>}
      {session && <Library {...session} disconnect={disconnect} reconnect={reconnect} />}
      <Footer />
    </>
  );
}
const root = createRoot(document.getElementById("root")!);
if (!embedded && window.parent !== window && new URLSearchParams(location.search).get("view") === "files") {
  // The host supplies only media operations. No pairing, serial port, credentials,
  // device polling or second view of the device in the embedded library.
  document.documentElement.classList.add("dashboardFiles");
  type Host = {
    wire: Pick<Wire, "json" | "file" | "close">;
    progress: (task?: { title: string; n: number }) => void;
    failed: (message: string) => void;
    openAudio?: (voice: boolean) => void;
  };
  Object.assign(window, {
    async mountRosaryFiles(host: Host) {
      const lang = initialLanguage();
      document.documentElement.lang = lang;
      const device = new Device(host.wire);
      const info = await device.load(() => {});
      root.render(<Locale.Provider value={lang}>
        <Library device={device} info={info} disconnect={host.failed}
          dashboard={host.progress} openAudio={host.openAudio} reconnect={() => host.failed("USB")} />
      </Locale.Provider>);
    },
  });
} else root.render(<App />);
