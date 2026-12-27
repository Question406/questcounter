import { useEffect, useState } from "react";
import { CalendarClock, ChevronRight } from "lucide-react";
import { t, errorText, useLocale } from "@/locales/strings";
import { type Spec } from "@/domain/reminders";
import { zone, cityNames } from "./timeZones";

export function usePreview(spec: Spec, update: (valid: boolean) => void) {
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

export function Preview({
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
  function city(tz: string) {
    return cityNames[tz]
      ? t(cityNames[tz])
      : tz.split("/").at(-1)!.replaceAll("_", " ");
  }
  const next = runs.length > 0 && (
    <>
      <CalendarClock />
      <span>{t("next")}</span>
      <time dateTime={new Date(runs[0] * 1000).toISOString()}>
        {when(runs[0], timezone)}
      </time>
    </>
  );
  return (
    <section
      className="runPreview"
      aria-live="polite"
      aria-busy={!runs.length && !error}
    >
      {error ? (
        <span role="alert">{error}</span>
      ) : !runs.length ? (
        <span>…</span>
      ) : runs.length === 1 && timezone === zone ? (
        <div className="singleRun">{next}</div>
      ) : (
        <details>
          <summary title={t("preview")}>
            {next}
            <span className="expandedLabel">{t("preview")}</span>
            <ChevronRight className="disclose" />
          </summary>
          <table className="previewDates" aria-label={t("preview")}>
            {timezone !== zone && (
              <thead>
                <tr>
                  <th>{city(timezone)}</th>
                  <th>
                    {t("inBrowser")} · {city(zone)}
                  </th>
                </tr>
              </thead>
            )}
            <tbody>
              {runs.map((at) => (
                <tr key={at}>
                  <td>
                    <time dateTime={new Date(at * 1000).toISOString()}>
                      {when(at, timezone)}
                    </time>
                  </td>
                  {timezone !== zone && (
                    <td>
                      <small>{when(at, zone)}</small>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}
