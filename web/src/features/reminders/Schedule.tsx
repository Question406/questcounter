import type { ReactNode } from "react";
import {
  Zap,
  Sunrise,
  Timer,
  BriefcaseBusiness,
  CalendarRange,
  CalendarDays,
} from "lucide-react";

import type { Spec } from "@/domain/reminders";
import { t, dueDate, useLocale } from "@/locales/strings";
import { DateField } from "@/ui/calendar";
import { Picker, Property } from "@/ui/property";
import { TimeField } from "@/ui/time";

import { Preview } from "./Preview";
import { preset, updateSchedule } from "./recurrence";
import { RepeatPicker } from "./RepeatPicker";
import { Stepper } from "./Stepper";
import { wallTime } from "./timeZones";
import { usePreview } from "./usePreview";
import { ZonePicker } from "./ZonePicker";

export function Schedule({
  spec: s,
  change,
  valid: validate,
  relative,
  children,
}: {
  spec: Spec;
  change: (p: Partial<Spec>) => void;
  valid: (ok: boolean) => void;
  relative?: string;
  children: ReactNode;
}) {
  useLocale();
  const now = new Date(),
    today = wallTime(now, s.timezone).slice(0, 10);
  const once = s.frequency === "once";
  const exception = !once && !s.align;
  const date = s.firstAt.slice(0, 10);
  const { runs, error } = usePreview(s, validate);
  const marks = runs.map((at) =>
    wallTime(new Date(at * 1000), s.timezone).slice(0, 10),
  );
  function pick(patch: Partial<Spec>) {
    change(updateSchedule(s, patch));
  }
  const days = s.beforeDays ?? 0;
  const offset =
    days === 0
      ? t("onDeadline")
      : days === 1
        ? t("dayEarly")
        : t("daysEarly", { count: days });
  const problem =
    s.frequency === "weekly" && !s.weekdays.length ? t("noRecurrence") : error;
  return (
    <>
      {!relative && (
        <div className="presets">
          <Picker
            plain
            label="quickSchedules"
            panel="shortcutPanel"
            trigger={
              <>
                <Zap />
                {t("quickSchedules")}
              </>
            }
          >
            {(close) =>
              (
                [
                  ["soon", Timer],
                  ["tomorrow", Sunrise],
                  ["workdays", BriefcaseBusiness],
                  ["eachMon", CalendarRange],
                ] as const
              ).map(([k, Icon]) => (
                <button
                  className="pickItem"
                  type="button"
                  key={k}
                  onClick={() => {
                    pick(preset(k, s.timezone));
                    close();
                  }}
                >
                  <Icon />
                  <span>{t(k)}</span>
                  {(k === "workdays" || k === "eachMon") && (
                    <small>09:00</small>
                  )}
                </button>
              ))
            }
          </Picker>
        </div>
      )}
      <div className="properties">
        {relative ? (
          <Picker
            label="beforeDays"
            description={offset + " · " + dueDate(relative)}
            panel="offsetPanel"
            trigger={
              <Property
                name="due"
                icon={<CalendarDays />}
                detail={dueDate(relative)}
              >
                {offset}
              </Property>
            }
          >
            {() => (
              <Stepper
                label="beforeDays"
                value={days}
                min={0}
                set={(beforeDays) => pick({ beforeDays })}
              />
            )}
          </Picker>
        ) : (
          <DateField
            property
            name={exception ? "firstRunDate" : "startDay"}
            value={date}
            required
            today={today}
            marks={marks}
            onChange={(d) => pick({ firstAt: d + "T" + s.firstAt.slice(11) })}
          />
        )}
        {exception && (
          <TimeField
            name="firstTime"
            value={s.firstAt.slice(11)}
            onChange={(time) => change({ firstAt: date + "T" + time })}
          />
        )}
        <TimeField
          name={exception ? "local" : "pickTime"}
          value={s.localTime}
          onChange={(localTime) => pick({ localTime })}
        />
        {!relative && <RepeatPicker spec={s} pick={pick} />}
        <ZonePicker
          value={s.timezone}
          at={runs[0] ?? Math.floor(+now / 1000)}
          onChange={(timezone) => change({ timezone })}
        />
        {children}
      </div>
      <Preview runs={runs} error={problem} timezone={s.timezone} />
    </>
  );
}
