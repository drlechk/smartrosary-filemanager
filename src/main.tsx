import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Unplug, Usb } from "lucide-react";
import scenery from "./splash.html?raw";
import halo from "./halo.svg?raw";
import { Wire, type Inventory } from "./serial";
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
  const [session, start] = useState<{ device: Device; info: Inventory }>();
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState("");
  const generation = useRef(0);
  const current = useRef<Device | undefined>(undefined);
  function disconnect(message = "") {
    generation.current++;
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
  async function connect(demo = false) {
    const id = ++generation.current;
    setError("");
    setProgress(0);
    try {
      const wire = demo
        ? undefined
        : await Wire.open(() => {
            if (generation.current === id) disconnect("lost");
          });
      if (id !== generation.current) {
        await wire?.close();
        return;
      }
      const device = new Device(wire);
      current.current = device;
      const info = await device.load((n) => {
        if (id === generation.current) setProgress(n);
      });
      if (id === generation.current) start({ device, info });
    } catch (e) {
      if (id === generation.current) disconnect(errorText(e, t));
    }
  }
  if (!session)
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
              <>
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
            ) : (
              <>
                <progress max={100} value={progress} />
                <div role="status">
                  {progress > 0 ? t.reading : t.waiting} · {progress} %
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
        {!session.device.wire && <b className="demoTag">Demo</b>}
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
      <Library {...session} disconnect={disconnect} />
      <Footer />
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
