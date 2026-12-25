import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  CalendarClock,
  Sunrise,
  Timer,
  BriefcaseBusiness,
  CalendarRange,
  Globe2,
  Minus,
  Plus,
  CalendarDays,
} from "lucide-react";
import {
  t,
  errorText,
  dueDate,
  weekdays,
  useLocale,
  type MessageKey,
} from "./strings";
import { type Spec } from "./store";
import { DateField, plus } from "./ui/calendar";
import { TimeField } from "./ui/time";
import { Choice, Toggle, type Option } from "./ui/choices";
export { plus } from "./ui/calendar";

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
function usePreview(spec: Spec, update: (valid: boolean) => void) {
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
  return { runs, error };
}

function Preview({
  runs,
  error,
  timezone,
}: {
  runs: number[];
  error: string;
  timezone: string;
}) {
  const locale = useLocale();
  function when(at: number, tz: string) {
    const date = new Date(at * 1000);
    return (
      <>
        <span>
          {date.toLocaleDateString(locale, {
            timeZone: tz,
            weekday: "short",
            month: "short",
            day: "numeric",
            year: "numeric",
          })}
        </span>
        <b>
          {date.toLocaleTimeString(locale, {
            timeZone: tz,
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
          })}
        </b>
      </>
    );
  }
  return (
    <section
      className="runPreview"
      aria-live="polite"
      aria-busy={!runs.length && !error}
    >
      <div className="previewTitle">
        <CalendarClock />
        <b>{t("preview")}</b>
      </div>
      {error ? (
        <span role="alert">{error}</span>
      ) : runs.length ? (
        <div className="previewDates">
          {runs.map((at) => (
            <div key={at}>
              <time dateTime={new Date(at * 1000).toISOString()}>
                {when(at, timezone)}
              </time>
              {timezone !== zone && (
                <small>
                  {t("inBrowser")} · {when(at, zone)}
                </small>
              )}
            </div>
          ))}
        </div>
      ) : (
        <span className="previewPending">…</span>
      )}
    </section>
  );
}

const cityNames: Record<string, MessageKey> = {
  "Asia/Shanghai": "zoneShanghai",
  "Asia/Taipei": "zoneTaipei",
  "Asia/Hong_Kong": "zoneHongKong",
  "Asia/Singapore": "zoneSingapore",
  "Asia/Tokyo": "zoneTokyo",
  "Australia/Sydney": "zoneSydney",
  "Pacific/Honolulu": "zoneHonolulu",
  "America/Los_Angeles": "zoneLosAngeles",
  "America/New_York": "zoneNewYork",
  "America/Chicago": "zoneChicago",
  "America/Vancouver": "zoneVancouver",
  "America/Toronto": "zoneToronto",
  "Europe/London": "zoneLondon",
  "Europe/Berlin": "zoneBerlin",
  "Europe/Paris": "zoneParis",
};
function ZonePicker({
  value,
  at,
  onChange,
}: {
  value: string;
  at: number;
  onChange: (z: string) => void;
}) {
  const locale = useLocale();
  const options = useMemo(
    () =>
      Array.from(new Set([...zones, value])).map((z) => ({
        value: z,
        label: cityNames[z]
          ? t(cityNames[z])
          : z.split("/").at(-1)!.replaceAll("_", " "),
        keywords:
          z === "Asia/Shanghai"
            ? t("zoneBeijing")
            : z === "Pacific/Honolulu"
              ? t("zoneHawaii")
              : "",
      })),
    [locale, value],
  );
  // Evaluate offsets at the actual next instant, including a DST change on the same day.
  const describe = useCallback(
    (option: Option) => {
      const offset =
        new Intl.DateTimeFormat("en", {
          timeZone: option.value,
          timeZoneName: "longOffset",
        })
          .formatToParts(at * 1000)
          .find((f) => f.type === "timeZoneName")
          ?.value.replace("GMT", "UTC") ?? "";
      const short = offset.replace(/([+-])0/, "$1").replace(/:00$/, "");
      return {
        ...option,
        detail: offset,
        keywords: [
          option.keywords,
          short,
          offset.replace("UTC", "GMT"),
          short.replace("UTC", "GMT"),
        ].join(" "),
      };
    },
    [at],
  );
  return (
    <Choice
      name="timezone"
      options={options}
      describe={describe}
      value={value}
      search="findZone"
      icon={<Globe2 />}
      onChange={onChange}
    />
  );
}

const narrow = window.matchMedia("(max-width: 730px)");
function subscribe(refresh: () => void) {
  narrow.addEventListener("change", refresh);
  return () => narrow.removeEventListener("change", refresh);
}

function Stepper({
  label,
  value,
  min,
  set,
}: {
  label: MessageKey;
  value: number;
  min: number;
  set: (n: number) => void;
}) {
  return (
    <div className="stepper">
      <span>{t(label)}</span>
      <div>
        <button
          type="button"
          aria-label={"− " + t(label)}
          disabled={value <= min}
          onClick={() => set(value - 1)}
        >
          <Minus />
        </button>
        <input
          aria-label={t(label)}
          type="number"
          min={min}
          max={3650}
          required
          value={value || min === 0 ? value : ""}
          onChange={(e) => set(Number(e.target.value))}
        />
        <button
          type="button"
          aria-label={"+ " + t(label)}
          disabled={value >= 3650}
          onClick={() => set(value + 1)}
        >
          <Plus />
        </button>
      </div>
    </div>
  );
}

export function Schedule({
  spec: s,
  change,
  valid: validate,
  relative,
}: {
  spec: Spec;
  change: (p: Partial<Spec>) => void;
  valid: (ok: boolean) => void;
  relative?: string;
}) {
  useLocale();
  const small = useSyncExternalStore(subscribe, () => narrow.matches);
  const now = new Date(),
    today = wallTime(now, s.timezone).slice(0, 10),
    labels = weekdays();
  const once = s.frequency === "once";
  const exception = !once && !s.align;
  const date = s.firstAt.slice(0, 10);
  const { runs, error } = usePreview(s, validate);
  const marks = runs.map((at) =>
    wallTime(new Date(at * 1000), s.timezone).slice(0, 10),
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
        <div className="scheduleShortcuts">
          {(
            [
              ["soon", Timer],
              ["tomorrow", Sunrise],
              ["workdays", BriefcaseBusiness],
              ["eachMon", CalendarRange],
            ] as const
          ).map(([k, Icon]) => (
            <button type="button" key={k} onClick={() => shortcut(k)}>
              <Icon />
              {t(k)}
            </button>
          ))}
        </div>
      )}
      <div className={"scheduleBody" + (relative ? " linkedSchedule" : "")}>
        {relative ? (
          <div className="linkedDates">
            <div className="row">
              <CalendarDays />
              {t("due")}
              <b>{dueDate(relative)}</b>
            </div>
            <Stepper
              label="beforeDays"
              value={s.beforeDays ?? 0}
              min={0}
              set={(beforeDays) => pick({ beforeDays })}
            />
          </div>
        ) : (
          <DateField
            name={exception ? "firstRunDate" : "startDay"}
            value={date}
            required
            inline={!small}
            today={today}
            marks={marks}
            onChange={(d) => pick({ firstAt: d + "T" + s.firstAt.slice(11) })}
          />
        )}
        <div className="scheduleControls">
          {!relative && (
            <>
              <div
                className="segments"
                role="group"
                aria-label={t("frequency")}
              >
                {(
                  [
                    ["once", "once"],
                    ["days", "shortInterval"],
                    ["weekly", "shortWeekly"],
                  ] as const
                ).map(([freq, label]) => (
                  <button
                    type="button"
                    key={freq}
                    aria-pressed={s.frequency === freq}
                    onClick={() => {
                      if (s.frequency !== freq)
                        pick({
                          frequency: freq,
                          align: true,
                          interval: s.interval || 1,
                          weekdays: s.weekdays.length ? s.weekdays : [1],
                        });
                    }}
                  >
                    {t(label)}
                  </button>
                ))}
              </div>
              {s.frequency === "weekly" && (
                <div className="weekGrid" role="group" aria-label={t("weekly")}>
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
                <Stepper
                  label="interval"
                  value={s.interval}
                  min={1}
                  set={(interval) => pick({ interval })}
                />
              )}
            </>
          )}
          <div className="timeBlock">
            <div className="timeLine">
              <b>{t(exception ? "local" : "pickTime")}</b>
              <TimeField
                name={exception ? "local" : "pickTime"}
                value={s.localTime}
                onChange={(localTime) => pick({ localTime })}
              />
            </div>
            <div className="timePresets">
              {["09:00", "12:00", "15:00", "18:00"].map((time) => (
                <button
                  key={time}
                  type="button"
                  aria-pressed={time === s.localTime}
                  onClick={() => pick({ localTime: time })}
                >
                  {time}
                </button>
              ))}
            </div>
          </div>
          <ZonePicker
            value={s.timezone}
            at={runs[0] ?? Math.floor(+now / 1000)}
            onChange={(timezone) => change({ timezone })}
          />
          {!once && (
            <Toggle
              label="firstOnly"
              checked={exception}
              onChange={(checked) => pick({ align: !checked })}
            />
          )}
          {exception && (
            <div className="timeLine">
              <b>{t("firstTime")}</b>
              <TimeField
                name="firstTime"
                value={s.firstAt.slice(11)}
                onChange={(time) => change({ firstAt: date + "T" + time })}
              />
            </div>
          )}
        </div>
      </div>
      <Preview
        runs={runs}
        error={
          s.frequency === "weekly" && !s.weekdays.length
            ? t("noRecurrence")
            : error
        }
        timezone={s.timezone}
      />
    </>
  );
}
