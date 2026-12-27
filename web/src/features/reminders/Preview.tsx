import { CalendarClock, ChevronRight } from "lucide-react";

import { t, useLocale } from "@/locales/strings";

import { zone, cityNames } from "./timeZones";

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
      : tz.slice(tz.lastIndexOf("/") + 1).replaceAll("_", " ");
  }
  const [first] = runs;
  const next = first !== undefined && (
    <>
      <CalendarClock />
      <span>{t("next")}</span>
      <time dateTime={new Date(first * 1000).toISOString()}>
        {when(first, timezone)}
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
