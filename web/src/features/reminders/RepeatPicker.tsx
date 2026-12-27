import { Check, Repeat2 } from "lucide-react";

import type { Spec } from "@/domain/reminders";
import { t, weekdays } from "@/locales/strings";
import { Picker, Property } from "@/ui/property";
import { Toggle } from "@/ui/toggle";

import { Stepper } from "./Stepper";

export function RepeatPicker({
  spec: s,
  pick,
}: {
  spec: Spec;
  pick: (patch: Partial<Spec>) => void;
}) {
  const labels = weekdays();
  const once = s.frequency === "once";
  const exception = !once && !s.align;
  const week = [1, 2, 3, 4, 5, 6, 0];
  const selected = week.filter((d) => s.weekdays.includes(d));
  const repeat = once
    ? t("once")
    : s.frequency === "days"
      ? s.interval === 1
        ? t("everyDay")
        : t("everyDays", { count: s.interval })
      : selected.length === 7
        ? t("everyDay")
        : selected.join() === "1,2,3,4,5"
          ? t("workdays")
          : selected.map((i) => labels[i]).join(", ") || t("noSelection");
  return (
    <Picker
      label="frequency"
      description={repeat}
      panel="repeatPanel"
      focus='[aria-pressed="true"]'
      trigger={
        <Property icon={<Repeat2 />} name="frequency">
          {repeat}
        </Property>
      }
    >
      {(close) => (
        <>
          <div role="group" aria-label={t("frequency")}>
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
                className="pickItem"
                aria-pressed={s.frequency === freq}
                onClick={() => {
                  if (s.frequency !== freq)
                    pick({
                      frequency: freq,
                      align: true,
                      interval: s.interval || 1,
                      weekdays: s.weekdays.length ? s.weekdays : [1],
                    });
                  if (freq === "once") close();
                }}
              >
                <span>{t(label)}</span>
                {s.frequency === freq && <Check className="pickCheck" />}
              </button>
            ))}
          </div>
          {s.frequency === "weekly" && (
            <div className="weekGrid" role="group" aria-label={t("weekly")}>
              {week.map((i) => (
                <button
                  key={i}
                  type="button"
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
          {!once && (
            <Toggle
              label="firstOnly"
              checked={exception}
              onChange={(checked) => pick({ align: !checked })}
            />
          )}
        </>
      )}
    </Picker>
  );
}
