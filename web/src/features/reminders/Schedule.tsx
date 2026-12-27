import { useState, type ReactNode } from "react";
import {
  Check,
  Zap,
  Repeat2,
  Sunrise,
  Timer,
  BriefcaseBusiness,
  CalendarRange,
  Minus,
  Plus,
  CalendarDays,
} from "lucide-react";
import {
  t,
  dueDate,
  weekdays,
  useLocale,
  type MessageKey,
} from "@/locales/strings";
import { type Spec } from "@/domain/reminders";
import { DateField } from "@/ui/calendar";
import { plus } from "@/lib/dates";
import { TimeField } from "@/ui/time";
import { Picker, Property } from "@/ui/property";
import { Toggle } from "@/ui/choices";
import { ZonePicker } from "./ZonePicker";
import { wallTime } from "./timeZones";
import { Preview, usePreview } from "./Preview";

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
  const [draft, write] = useState<string>();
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
          value={draft ?? value}
          onFocus={(e) => e.target.select()}
          onBlur={() => write(undefined)}
          onChange={(e) => {
            write(e.target.value);
            if (e.target.validity.valid) set(e.target.valueAsNumber);
          }}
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
    const now = new Date(),
      today = wallTime(now, s.timezone).slice(0, 10);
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
  const days = s.beforeDays ?? 0;
  const offset =
    days === 0
      ? t("onDeadline")
      : days === 1
        ? t("dayEarly")
        : t("daysEarly", { count: days });
  const problem =
    s.frequency === "weekly" && !selected.length ? t("noRecurrence") : error;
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
                    shortcut(k);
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
        {!relative && (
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
                  <div
                    className="weekGrid"
                    role="group"
                    aria-label={t("weekly")}
                  >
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
        )}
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
