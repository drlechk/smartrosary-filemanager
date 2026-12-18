import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Moon, Sun, Unplug, Usb } from "lucide-react";
import scenery from "./splash.html?raw";
import halo from "./halo.svg?raw";
import { Wire, errorText, type Inventory } from "./serial";
import { Device } from "./device";
import { Library } from "./Library";
import "./style.css";

function Theme() {
  const [dark, toggle] = useState(
    document.documentElement.dataset.srTheme === "dark",
  );
  return (
    <button
      aria-label={dark ? "Helles Design" : "Dunkles Design"}
      className="icon"
      onClick={() => {
        document.documentElement.dataset.srTheme = dark ? "light" : "dark";
        toggle(!dark);
      }}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}
function Footer() {
  const stamp = new Date(document.lastModified);
  return (
    <footer className="footer">
      <Links />
      <div id="deployInfo" className="deploy-info">
        {import.meta.env.DEV ? (
          "Lokale Vorschau"
        ) : (
          <>
            Letztes Deploy ·{" "}
            <time dateTime={stamp.toISOString()}>
              {stamp.toLocaleString("de-DE", {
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
  return (
    <span className="sr-project-links">
      <a href="https://drlechk.github.io/smartrosary/de.html">Smart Rosary</a>
      <a href="https://drlechk.github.io/smartrosary/privacy-de.html">
        Datenschutz
      </a>
      <a href="https://drlechk.github.io/smartrosary/about-de.html">Über uns</a>
    </span>
  );
}
function App() {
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
            if (generation.current === id)
              disconnect("Die USB-Verbindung wurde getrennt.");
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
      if (id === generation.current) disconnect(errorText(e));
    }
  }
  if (!session)
    return (
      <section
        role="region"
        aria-label="Smart Rosary verbinden"
        id="dashboardSplash"
        data-phase="connect"
      >
        <div className="art" dangerouslySetInnerHTML={{ __html: scenery }} />
        <div id="splashTools">
          <Theme />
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
                  Über USB verbinden
                </button>
                <p id="splashStatus" role="status">
                  {error ||
                    ("serial" in navigator
                      ? "Schließe deinen Rosary per USB-C an und wähle den USB-Port des Geräts."
                      : "Für USB öffne diese Seite in Chrome oder Edge auf einem Computer.")}
                </p>
                <button className="demo" onClick={() => connect(true)}>
                  Demo ohne Gerät öffnen
                </button>
              </>
            ) : (
              <>
                <progress max={100} value={progress} />
                <div role="status">
                  {progress > 0
                    ? "Speicher wird eingelesen"
                    : "Warte auf USB-Verbindung"}{" "}
                  · {progress} %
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
      <header>
        <div className="bar">
          <img src="./favicon.svg" alt="" width="44" />
          <div className="brand">
            Smart Rosary<small>File Manager</small>
          </div>
          {!session.device.wire && <b className="demoTag">Demo</b>}
          <div className="tools">
            <Theme />
            <button onClick={() => disconnect()} aria-label="Trennen">
              <Unplug />
              <span>Trennen</span>
            </button>
          </div>
        </div>
      </header>
      <Library {...session} disconnect={disconnect} />
      <Footer />
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
