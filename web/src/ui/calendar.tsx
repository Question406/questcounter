import { useId, useRef, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Pencil,
  X,
} from "lucide-react";
import { Popover } from "radix-ui";
import { t, dueDate, useLocale, weekdays, type MessageKey } from "../strings";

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
function shift(date: string, offset: number) {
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

  function jump(date: string, focus = false) {
    if (!date) return;
    set(date);
    if (focus)
      requestAnimationFrame(() =>
        root.current
          ?.querySelector<HTMLButtonElement>('[tabindex="0"]')
          ?.focus({ preventScroll: true }),
      );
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
  inline?: boolean;
};
export function DateField({
  name,
  value,
  onChange,
  required,
  today,
  marks,
  inline,
}: DateProps) {
  const now = new Date();
  const base = today ?? iso(new Date(+now - now.getTimezoneOffset() * 60000));
  const id = useId();
  const [open, show] = useState(false);
  const [editing, edit] = useState(false);
  const [raw, write] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const invalid = raw !== undefined && raw !== "" && !valid(raw);
  function change(d: string) {
    write(undefined);
    input.current?.setCustomValidity("");
    onChange(d);
    show(false);
  }
  const calendar = (
    <Calendar
      key={value}
      value={value}
      today={base}
      onChange={change}
      marks={marks}
    />
  );
  return (
    <div className={inline ? "inlineDate" : "field dateField"}>
      {inline && calendar}
      <label htmlFor={id}>{t(name)}</label>
      <Popover.Root open={open} onOpenChange={show}>
        <Popover.Anchor asChild>
          <div
            className={"controlFace dateFace" + (!value ? " unset" : "")}
            data-open={open}
          >
            {!inline && <CalendarDays />}
            <input
              id={id}
              ref={input}
              required={required}
              autoComplete="off"
              aria-invalid={invalid}
              placeholder={editing ? "YYYY-MM-DD" : t("chooseDate")}
              value={raw ?? (editing || !value ? value : dueDate(value))}
              onFocus={(e) => {
                edit(true);
                const el = e.currentTarget;
                requestAnimationFrame(() => {
                  if (el === document.activeElement) el.select();
                });
              }}
              onClick={(e) => {
                if (!inline) {
                  e.currentTarget.blur();
                  show(true);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" && !inline) {
                  e.preventDefault();
                  show(true);
                }
                if (e.key === "Escape" && raw !== undefined) {
                  e.preventDefault();
                  e.stopPropagation();
                  write(undefined);
                  e.currentTarget.setCustomValidity("");
                }
              }}
              onBlur={() => {
                edit(false);
                if (!invalid) write(undefined);
              }}
              onChange={(e) => {
                const text = e.target.value;
                write(text);
                const ok = !text || valid(text);
                e.target.setCustomValidity(ok ? "" : t("invalidDate"));
                if (ok) onChange(text);
              }}
            />
            {inline ? (
              <button
                type="button"
                aria-label={t("edit")}
                onClick={() => {
                  input.current?.focus();
                  input.current?.select();
                }}
              >
                <Pencil />
              </button>
            ) : (
              <>
                {!required && (value || invalid) && (
                  <button
                    type="button"
                    aria-label={t("clearDate")}
                    onClick={() => change("")}
                  >
                    <X />
                  </button>
                )}
                <Popover.Trigger type="button" aria-label={t("calendar")}>
                  <ChevronRight className="disclose" />
                </Popover.Trigger>
              </>
            )}
          </div>
        </Popover.Anchor>
        {!inline && (
          <Popover.Portal>
            <Popover.Content
              className="pickPanel datePanel"
              aria-label={t("calendar")}
              align="start"
              sideOffset={6}
              collisionPadding={8}
              onOpenAutoFocus={(e) => {
                e.preventDefault();
                document
                  .getElementById(id + "-cal")
                  ?.querySelector<HTMLButtonElement>('[tabindex="0"]')
                  ?.focus({ preventScroll: true });
              }}
            >
              <div id={id + "-cal"}>{calendar}</div>
              <div className="calendarShortcuts">
                <button type="button" onClick={() => change(plus(base, 1))}>
                  {t("nextDay")}
                </button>
                <button type="button" onClick={() => change(plus(base, 7))}>
                  {t("inWeek")}
                </button>
              </div>
            </Popover.Content>
          </Popover.Portal>
        )}
      </Popover.Root>
      {invalid && <small role="alert">{t("invalidDate")}</small>}
    </div>
  );
}
