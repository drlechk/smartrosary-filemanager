import { embedded } from "./environment";
import { useState, useEffect, useRef } from "react";
import {
  BatteryCharging,
  BatteryMedium,
  CalendarDays,
  Clock3,
  Cpu,
  Volume2,
  VolumeX,
  BellRing,
  RefreshCw,
} from "lucide-react";
import { z } from "zod";
import type { Device } from "./device";
import { useLanguage, errorText, Problem } from "./i18n";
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
const now = () => Math.floor(Date.now() / 1000);
export function DeviceBar({
  device,
  firmware,
  paused,
}: {
  device: Device;
  firmware?: string;
  paused: boolean;
}) {
  const { lang, t } = useLanguage();
  const timeFormat = new Intl.DateTimeFormat(lang, {
    timeStyle: "medium",
    timeZone: "Europe/Berlin",
  });
  const dateFormat = new Intl.DateTimeFormat(lang, {
    dateStyle: "medium",
    timeZone: "Europe/Berlin",
  });
  const [data, set] = useState<z.infer<typeof schema> & { sampled: number }>();
  const [error, warn] = useState<unknown>(null),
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
              feedbackVolume: 70,
            },
      );
    async function poll() {
      try {
        let status = await read();
        if (stopped) return;
        if (!initialized.current) {
          initialized.current = true;
          if (
            !embedded &&
            device.wire &&
            (sync > 0 || Math.abs(status.rtc - now()) > 2)
          ) {
            save(true);
            await device.wire.json("device.time.set", { epoch: now() });
            status = await read();
            if (Math.abs(status.rtc - now()) > 3)
              throw new Problem("clockError");
          }
        }
        if (!stopped) {
          set({ ...status, sampled: now() });
          warn(null);
        }
      } catch (e) {
        if (!stopped) warn(e);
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
    <div className="deviceBar" aria-label={t.deviceStatus}>
      {data && (
        <>
          <span>
            {data.charging ? <BatteryCharging /> : <BatteryMedium />}
            {data.soc >= 0 && data.soc <= 100 ? data.soc + " %" : "–"} ·{" "}
            {data.charging ? t.charging : data.powered ? t.usbPower : t.battery}
          </span>
          <span>
            <CalendarDays />
            {dt ? dateFormat.format(dt) : t.noDate}
          </span>
          <span title={t.time}>
            <Clock3 />
            {dt ? timeFormat.format(dt) : "–"}
          </span>
          <span>
            {data.muted ? <VolumeX /> : <Volume2 />}
            {data.muted ? t.muted : t.sound}
            {data.volume !== undefined
              ? " · " + t.speech + " " + data.volume + " %"
              : ""}
          </span>
          {data.feedbackVolume !== undefined && (
            <span>
              <BellRing />
              {t.cues} {data.feedbackVolume} %
            </span>
          )}
        </>
      )}
      {firmware && (
        <span>
          <Cpu />
          Firmware v{firmware}
        </span>
      )}
      {error != null && (
        <small role="alert">
          {t.statusError} {errorText(error, t)}
        </small>
      )}
      {!embedded && (
        <button
          disabled={paused || saving}
          onClick={() => {
            initialized.current = false;
            inc((x) => x + 1);
          }}
        >
          <RefreshCw />
          {saving ? t.sync : t.clock}
        </button>
      )}
    </div>
  );
}
