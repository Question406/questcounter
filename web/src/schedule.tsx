import { useEffect, useMemo, useState } from "react";
import { CalendarClock } from "lucide-react";
import { t, errorText, stamp, weekdays, useLocale } from "./strings";
import { type Spec } from "./store";
import { Input } from "./ui/input";
import { Field } from "./forms";

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const zones = Array.from(
  new Set([
    zone,
    "UTC",
    "Asia/Shanghai",
    "Pacific/Honolulu",
    ...Intl.supportedValuesOf("timeZone"),
  ]),
);
export function wallTime(date: Date, tz: string) {
  const f = new Intl.DateTimeFormat("sv-SE", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return f.format(date).replace(" ", "T");
}
export function plus(date: string, days: number) {
  const value = Date.parse(date + "T12:00Z") + days * 86400000;
  return Number.isFinite(value)
    ? new Date(value).toISOString().slice(0, 10)
    : "";
}
export function initialSchedule() {
  const firstAt = wallTime(new Date(Date.now() + 3600000), zone);
  return {
    firstAt,
    timezone: zone,
    localTime: firstAt.slice(11),
    interval: 1,
    frequency: "once" as const,
    weekdays: [1],
    align: true,
  };
}
function Preview({
  spec,
  update,
}: {
  spec: Spec;
  update: (valid: boolean) => void;
}) {
  const [runs, set] = useState<number[]>([]),
    [error, fail] = useState("");
  const { timezone, localTime, interval, frequency, weekdays, firstAt, align } =
    spec;
  const body = JSON.stringify({
    rule: {
      timezone,
      localTime,
      interval,
      frequency,
      weekdays,
      firstAt,
      align,
    },
  });
  useEffect(() => {
    const abort = new AbortController();
    update(false);
    set([]);
    fail("");
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/call/preview_rule", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Tracker": "1" },
          body,
          signal: abort.signal,
        });
        const out = await response.json();
        if (abort.signal.aborted) return;
        if (!response.ok) throw new Error(out.error);
        set(out.runs);
        update(out.runs.length > 0);
        if (!out.runs.length) fail(t("past"));
      } catch (e) {
        if (!abort.signal.aborted) fail(errorText((e as Error).message));
      }
    }, 100);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [body, update]);
  return (
    <section className="runPreview" aria-live="polite">
      <div className="row">
        <CalendarClock size={16} />
        <b>{t("preview")}</b>
        <span className="grow" />
        <small>{timezone.replaceAll("_", " ")}</small>
      </div>
      {error ? (
        <span role="alert">{error}</span>
      ) : runs.length ? (
        runs.map((at) => (
          <div className="row wrap" key={at}>
            <time>
              {stamp(at, timezone)} ·{" "}
              {new Date(at * 1000).toLocaleDateString(useLocale.getState(), {
                weekday: "short",
                timeZone: timezone,
              })}
            </time>
            {timezone !== zone && (
              <small>
                {t("inBrowser")} · {stamp(at)}
              </small>
            )}
          </div>
        ))
      ) : (
        "…"
      )}
    </section>
  );
}
export function Schedule({
  spec: s,
  change,
  valid,
  relative,
}: {
  spec: Spec;
  change: (p: Partial<Spec>) => void;
  valid: (ok: boolean) => void;
  relative?: string;
}) {
  const now = new Date(),
    today = wallTime(now, s.timezone).slice(0, 10),
    labels = weekdays();
  const locale = useLocale();
  const once = s.frequency === "once";
  const date = s.firstAt.slice(0, 10);
  const tzInfo = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        timeZone: s.timezone,
        timeZoneName: "longOffset",
      })
        .formatToParts(new Date())
        .find((v) => v.type === "timeZoneName")?.value,
    [locale, s.timezone],
  );
  function pick(p: Partial<Spec>) {
    const n = { ...s, ...p };
    if (n.align || n.frequency === "once")
      n.firstAt = n.firstAt.slice(0, 10) + "T" + n.localTime;
    change(n);
  }
  function shortcut(action: string) {
    if (action === "soon" || action === "tomorrow") {
      const firstAt =
        action === "soon"
          ? wallTime(new Date(+now + 900000), s.timezone)
          : plus(today, 1) + "T09:00";
      pick({
        align: true,
        frequency: "once",
        firstAt,
        localTime: firstAt.slice(11),
      });
    } else
      pick({
        align: true,
        frequency: "weekly",
        weekdays: action === "workdays" ? [1, 2, 3, 4, 5] : [1],
        firstAt: today + "T09:00",
        localTime: "09:00",
      });
  }
  return (
    <>
      {!relative && (
        <div className="quickGrid">
          {(["soon", "tomorrow", "workdays", "eachMon"] as const).map((k) => (
            <button type="button" key={k} onClick={() => shortcut(k)}>
              {t(k)}
            </button>
          ))}
        </div>
      )}
      <div className="pair">
        {relative ? (
          <Field label="beforeDays">
            <Input
              type="number"
              value={s.beforeDays ?? 0}
              min={0}
              max={3650}
              onChange={(e) => pick({ beforeDays: +e.target.value })}
            />
          </Field>
        ) : (
          <Field label="frequency">
            <select
              aria-label={t("frequency")}
              value={s.frequency}
              onChange={(e) =>
                pick({
                  frequency: e.target.value as Spec["frequency"],
                  interval: s.interval || 1,
                  align: true,
                  weekdays: s.weekdays.length ? s.weekdays : [1],
                })
              }
            >
              {(["once", "days", "weekly"] as const).map((k) => (
                <option key={k} value={k}>
                  {t(k)}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="pickTime">
          <Input
            type="time"
            required
            value={s.localTime}
            onChange={(e) => pick({ localTime: e.target.value })}
          />
        </Field>
      </div>
      {s.frequency === "weekly" && (
        <div className="weekGrid">
          {[1, 2, 3, 4, 5, 6, 0].map((i) => (
            <button
              type="button"
              key={i}
              aria-label={labels[i]}
              aria-pressed={s.weekdays.includes(i)}
              onClick={() =>
                pick({
                  weekdays: s.weekdays.includes(i)
                    ? s.weekdays.filter((d) => d !== i)
                    : [...s.weekdays, i].sort(),
                })
              }
            >
              {labels[i]}
            </button>
          ))}
        </div>
      )}
      {s.frequency === "days" && (
        <Field label="interval">
          <Input
            value={s.interval || ""}
            type="number"
            min="1"
            max="3650"
            required
            onChange={(e) => pick({ interval: +e.target.value })}
          />
        </Field>
      )}
      <div className="quickGrid clocks">
        {["09:00", "12:00", "15:00", "18:00"].map((time) => (
          <button
            type="button"
            key={time}
            aria-pressed={time === s.localTime}
            onClick={() => pick({ localTime: time })}
          >
            {time}
          </button>
        ))}
      </div>
      {!relative && once && (
        <div className="dateStrip">
          {[0, 1, 2, 3, 4].map((n) => {
            const day = plus(today, n),
              dt = new Date(day + "T12:00Z");
            return (
              <button
                type="button"
                key={day}
                aria-pressed={date === day}
                onClick={() => pick({ firstAt: day + "T" + s.localTime })}
              >
                <span>{labels[dt.getUTCDay()]}</span>
                {dt.getUTCMonth() + 1}/{dt.getUTCDate()}
              </button>
            );
          })}
        </div>
      )}
      <div className="pair">
        {relative ? (
          <div className="field">
            {t("due")}
            <b>{relative}</b>
          </div>
        ) : !s.align && !once ? (
          <Field label="first">
            <Input
              type="datetime-local"
              required
              value={s.firstAt}
              onChange={(e) => change({ firstAt: e.target.value })}
            />
          </Field>
        ) : (
          <Field label="startDay">
            <Input
              required
              type="date"
              value={date}
              onChange={(e) =>
                pick({ firstAt: e.target.value + "T" + s.localTime })
              }
            />
          </Field>
        )}
        <Field label="timezone">
          <select
            aria-label={t("timezone")}
            value={s.timezone}
            onChange={(e) => change({ timezone: e.target.value })}
          >
            {zones.map((z) => (
              <option key={z} value={z}>
                {z === s.timezone ? tzInfo + " · " : ""}
                {(z === s.timezone ? z.split("/").at(-1)! : z).replaceAll(
                  "_",
                  " ",
                )}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {!once && (
        <label className="row">
          <input
            type="checkbox"
            checked={!s.align}
            onChange={(e) => pick({ align: !e.target.checked })}
          />
          {t("firstOnly")}
        </label>
      )}
      <Preview spec={s} update={valid} />
    </>
  );
}
