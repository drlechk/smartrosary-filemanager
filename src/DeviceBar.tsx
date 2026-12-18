import { useState, useEffect, useRef } from "react";
import {
  BatteryCharging,
  BatteryMedium,
  CalendarDays,
  Clock3,
  Volume2,
  VolumeX,
  BellRing,
  RefreshCw,
} from "lucide-react";
import { z } from "zod";
import type { Device } from "./device";
import { errorText } from "./serial";
const percent = z.number().int().min(0).max(100);
const schema = z.object({
  soc: z.number().int(),
  rtc: z.number().int(),
  charging: z.boolean(),
  powered: z.boolean().optional(),
  muted: z.boolean(),
  volume: percent.optional(),
  feedbackVolume: percent.optional(),
});
const timeFormat = new Intl.DateTimeFormat("de-DE", {
  timeStyle: "medium",
  timeZone: "Europe/Berlin",
});
const dateFormat = new Intl.DateTimeFormat("de-DE", {
  dateStyle: "medium",
  timeZone: "Europe/Berlin",
});
const now = () => Math.floor(Date.now() / 1000);
export function DeviceBar({
  device,
  paused,
}: {
  device: Device;
  paused: boolean;
}) {
  const [data, set] = useState<z.infer<typeof schema> & { sampled: number }>();
  const [error, warn] = useState(""),
    [tick, advance] = useState(now),
    [sync, inc] = useState(0),
    [saving, save] = useState(false);
  const initialized = useRef(false);
  useEffect(() => {
    const t = setInterval(() => advance(now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (paused) return;
    let stopped = false,
      timer: number | undefined;
    const read = async () =>
      schema.parse(
        device.wire
          ? await device.wire.json("device.status.get")
          : {
              rtc: now(),
              soc: 82,
              charging: true,
              powered: true,
              muted: false,
              volume: 60,
              feedbackVolume: 25,
            },
      );
    async function poll() {
      try {
        let status = await read();
        if (stopped) return;
        if (!initialized.current) {
          initialized.current = true;
          if (device.wire && (sync > 0 || Math.abs(status.rtc - now()) > 2)) {
            save(true);
            await device.wire.json("device.time.set", { epoch: now() });
            status = await read();
            if (Math.abs(status.rtc - now()) > 3)
              throw Error("Gerätezeit konnte nicht bestätigt werden.");
          }
        }
        if (!stopped) {
          set({ ...status, sampled: now() });
          warn("");
        }
      } catch (e) {
        if (!stopped)
          warn("Gerätestatus oder Uhrzeit nicht bestätigt. " + errorText(e));
      } finally {
        if (!stopped) {
          save(false);
          timer = window.setTimeout(poll, 5000);
        }
      }
    }
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [device, paused, sync]);
  const dt =
    data && data.rtc > 1000000000
      ? new Date((data.rtc + tick - data.sampled) * 1000)
      : null;
  return (
    <div className="deviceBar" aria-label="Gerätestatus">
      {data && (
        <>
          <span>
            {data.charging ? <BatteryCharging /> : <BatteryMedium />}
            {data.soc >= 0 && data.soc <= 100 ? data.soc + " %" : "–"} ·{" "}
            {data.charging
              ? "Wird geladen"
              : data.powered
                ? "USB-Strom"
                : "Akkubetrieb"}
          </span>
          <span>
            <CalendarDays />
            {dt ? dateFormat.format(dt) : "Datum fehlt"}
          </span>
          <span title="Gerätezeit · MEZ/MESZ">
            <Clock3 />
            {dt ? timeFormat.format(dt) : "–"}
          </span>
          <span>
            {data.muted ? <VolumeX /> : <Volume2 />}
            {data.muted ? "Stumm" : "Ton an"}
            {data.volume !== undefined
              ? " · Sprache " + data.volume + " %"
              : ""}
          </span>
          {data.feedbackVolume !== undefined && (
            <span>
              <BellRing />
              Hinweise {data.feedbackVolume} %
            </span>
          )}
        </>
      )}
      {error && <small role="alert">{error}</small>}
      <button
        disabled={paused || saving}
        onClick={() => {
          initialized.current = false;
          inc((x) => x + 1);
        }}
      >
        <RefreshCw />
        {saving ? "Synchronisiere …" : "Uhr stellen"}
      </button>
    </div>
  );
}
