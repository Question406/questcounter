import { useEffect, useState } from "react";

import { post } from "@/api/http";
import type { Spec } from "@/domain/reminders";
import { t, errorText } from "@/locales/strings";

import { timingFields } from "./recurrence";

export function usePreview(spec: Spec, update: (valid: boolean) => void) {
  const [runs, set] = useState<number[]>([]),
    [error, fail] = useState("");
  const { timezone, localTime, interval, frequency, weekdays, firstAt, align } =
    timingFields(spec);
  useEffect(() => {
    const abort = new AbortController();
    update(false);
    set([]);
    fail("");
    const timer = setTimeout(async () => {
      try {
        const out = await post<{ runs: number[] }>(
          "preview_rule",
          {
            rule: {
              timezone,
              localTime,
              interval,
              frequency,
              weekdays,
              firstAt,
              align,
            },
          },
          { signal: abort.signal },
        );
        if (abort.signal.aborted) return;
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
  }, [
    timezone,
    localTime,
    interval,
    frequency,
    weekdays,
    firstAt,
    align,
    update,
  ]);
  return { runs, error };
}
