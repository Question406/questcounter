import { useLayoutEffect, useRef, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Check,
  ChevronDown,
  X,
} from "lucide-react";
import { Picker, Property } from "./property";
import { t, dueDate, useLocale, weekdays, type MessageKey } from "@/locales/strings";

// Operate on civil dates. UTC noon never crosses a date boundary during DST.
function day(iso: string) {
  return new Date(iso + "T12:00Z");
}
function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}
export function plus(date: string, days: number) {
  const d = day(date);
  d.setUTCDate(d.getUTCDate() + days);
  return Number.isFinite(+d) &&
    d.getUTCFullYear() >= 1 &&
    d.getUTCFullYear() <= 9999
    ? iso(d)
    : "";
}
function valid(value: string) {
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) && plus(value, 0) === value;
}
export function shift(date: string, offset: number) {
  const d = day(date),
    n = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + offset + 1, 0);
  d.setUTCDate(Math.min(n, d.getUTCDate()));
  return d.getUTCFullYear() > 0 && d.getUTCFullYear() <= 9999 ? iso(d) : date;
}
type Dates = {
  value: string;
  onChange: (d: string) => void;
  today: string;
  marks?: string[];
};

export function Calendar({ value, onChange, today, marks = [] }: Dates) {
  const locale = useLocale();
  const root = useRef<HTMLDivElement>(null);
  const [cursor, set] = useState(valid(value) ? value : today);
  const first = cursor.slice(0, 7) + "-01";
  const offset = (day(first).getUTCDay() + 6) % 7;
  const names = weekdays();

  const focusDay = useRef(false);
  useLayoutEffect(() => {
    if (valid(value)) set(value);
  }, [value]);
  useLayoutEffect(() => {
    if (!focusDay.current) return;
    focusDay.current = false;
    root.current
      ?.querySelector<HTMLButtonElement>('[tabindex="0"]')
      ?.focus({ preventScroll: true });
  }, [cursor]);

  function jump(date: string, focus = false) {
    if (!date || date === cursor) return;
    focusDay.current = focus;
    set(date);
  }
  function key(e: React.KeyboardEvent, d: string) {
    const weekday = (day(d).getUTCDay() + 6) % 7;
    const delta: Record<string, number> = {
      ArrowUp: -7,
      ArrowDown: 7,
      ArrowLeft: -1,
      ArrowRight: 1,
      Home: -weekday,
      End: 6 - weekday,
    };
    if (e.key === "PageUp" || e.key === "PageDown") {
      jump(
        shift(d, (e.key === "PageUp" ? -1 : 1) * (e.shiftKey ? 12 : 1)),
        true,
      );
    } else if (Object.hasOwn(delta, e.key)) jump(plus(d, delta[e.key]), true);
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  return (
    <div className="calendar" ref={root}>
      <div className="monthTop">
        <b aria-live="polite">
          {day(cursor).toLocaleDateString(locale, {
            year: "numeric",
            month: "long",
            timeZone: "UTC",
          })}
        </b>
        <button
          type="button"
          className="goToday"
          onClick={() => {
            jump(today);
            onChange(today);
          }}
        >
          {t("today")}
        </button>
        <button
          type="button"
          aria-label={t("prevMonth")}
          onClick={() => jump(shift(cursor, -1))}
        >
          <ChevronLeft />
        </button>
        <button
          type="button"
          aria-label={t("nextMonth")}
          onClick={() => jump(shift(cursor, 1))}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="dayGrid" role="group" aria-label={t("calendar")}>
        {[1, 2, 3, 4, 5, 6, 0].map((i) => (
          <small key={i} aria-hidden>
            {names[i]}
          </small>
        ))}
        {Array.from({ length: 42 }, (_, i) => {
          const d = plus(first, i - offset);
          if (!d) return <span key={i} />;
          return (
            <button
              key={d}
              type="button"
              tabIndex={d === cursor ? 0 : -1}
              className={d.slice(0, 7) !== first.slice(0, 7) ? "adjacent" : ""}
              data-mark={marks.includes(d)}
              aria-label={dueDate(d)}
              aria-current={d === today ? "date" : undefined}
              aria-pressed={d === value}
              onKeyDown={(e) => key(e, d)}
              onClick={() => {
                jump(d);
                onChange(d);
              }}
            >
              {Number(d.slice(-2))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

type DateProps = Omit<Dates, "today"> & {
  name: MessageKey;
  required?: boolean;
  today?: string;
  property?: boolean;
};

export function DateMenu({
  value,
  onChange,
  today,
  marks,
  name,
  required,
}: Dates & Pick<DateProps, "name" | "required">) {
  const [draft, write] = useState(value);
  const ok = valid(draft);
  const invalid = draft !== value && !ok;
  return (
    <>
      <div className="pickerEntry">
        <CalendarDays />
        <input
          type="text"
          autoComplete="off"
          placeholder="YYYY-MM-DD"
          aria-label={t(name)}
          aria-invalid={invalid}
          value={draft}
          onChange={(e) => write(e.target.value)}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (ok) onChange(draft);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              e.currentTarget
                .closest(".datePanel")
                ?.querySelector<HTMLButtonElement>('.dayGrid [tabindex="0"]')
                ?.focus();
            }
          }}
        />
        <button
          type="button"
          aria-label={t("applyDate")}
          disabled={!ok}
          onClick={() => onChange(draft)}
        >
          <Check />
        </button>
      </div>
      {invalid && <small role="alert">{t("invalidDate")}</small>}
      <Calendar
        value={ok ? draft : value}
        today={today}
        marks={marks}
        onChange={onChange}
      />
      <div className="calendarShortcuts">
        <button type="button" onClick={() => onChange(plus(today, 1))}>
          {t("nextDay")}
        </button>
        <button type="button" onClick={() => onChange(plus(today, 7))}>
          {t("inWeek")}
        </button>
        {!required && value && (
          <button type="button" onClick={() => onChange("")}>
            <X />
            {t("clearDate")}
          </button>
        )}
      </div>
    </>
  );
}

export function DateField({
  name,
  value,
  onChange,
  required,
  today,
  marks,
  property = false,
}: DateProps) {
  const now = new Date();
  const base = today ?? iso(new Date(+now - now.getTimezoneOffset() * 60000));
  const locale = useLocale();
  const text = valid(value)
    ? day(value).toLocaleDateString(locale, {
        timeZone: "UTC",
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : t("chooseDate");
  const picker = (
    <Picker
      label={name}
      description={text}
      plain={!property}
      tall
      panel="datePanel"
      focus='.dayGrid [tabindex="0"]'
      trigger={
        property ? (
          <Property icon={<CalendarDays />} name={name}>
            {text}
          </Property>
        ) : (
          <span className={"controlFace choiceFace" + (!value ? " unset" : "")}>
            <CalendarDays />
            <span className="truncate">{text}</span>
            <ChevronDown className="disclose" />
          </span>
        )
      }
    >
      {(close) => (
        <DateMenu
          name={name}
          value={value}
          required={required}
          today={base}
          marks={marks}
          onChange={(d) => {
            onChange(d);
            close();
          }}
        />
      )}
    </Picker>
  );
  return property ? (
    picker
  ) : (
    <div className="field dateField">
      <span>
        {t(name)}
        {required && " *"}
      </span>
      {picker}
    </div>
  );
}
