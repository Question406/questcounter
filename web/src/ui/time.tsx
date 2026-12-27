import { useEffect, useRef, useState } from "react";
import { Clock3, Check } from "lucide-react";

import { t, type MessageKey } from "@/locales/strings";

import { Picker, Property } from "./property";

const pad = (v: number) => String(v).padStart(2, "0");

function Wheel({
  name,
  max,
  value,
  set,
}: {
  name: "hour" | "minute";
  max: number;
  value: string;
  set: (v: string) => void;
}) {
  const column = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = column.current;
    const current = box?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (box && current)
      box.scrollTop =
        current.offsetTop - (box.clientHeight - current.offsetHeight) / 2;
  }, [value]);
  return (
    <div className="wheel">
      <small>{t(name)}</small>
      <div
        ref={column}
        role="listbox"
        aria-label={t(name)}
        onKeyDown={(e) => {
          const n = Number(value);
          const next: Record<string, number> = {
            ArrowDown: (n + 1) % max,
            ArrowUp: (n + max - 1) % max,
            Home: 0,
            End: max - 1,
          };
          const index = next[e.key];
          if (typeof index !== "number") return;
          e.preventDefault();
          set(pad(index));
          column.current
            ?.querySelectorAll("button")
            [index]?.focus({ preventScroll: true });
        }}
      >
        {Array.from({ length: max }, (_, n) => (
          <button
            key={n}
            type="button"
            role="option"
            aria-selected={value === pad(n)}
            tabIndex={value === pad(n) ? 0 : -1}
            onClick={() => set(pad(n))}
          >
            {pad(n)}
          </button>
        ))}
      </div>
    </div>
  );
}

// The typed value and both columns share a draft. Escape discards it.
function TimeMenu({ name, value, onChange }: TimeProps) {
  const [draft, write] = useState(value);
  const [text, edit] = useState<string>();
  const [hour = "00", minute = "00"] = draft.split(":");
  const valid = (v: string) => /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(v);
  const invalid = text !== undefined && !valid(text);
  function choose(v: string) {
    edit(undefined);
    write(v);
  }
  return (
    <>
      <div className="pickerEntry">
        <Clock3 />
        <input
          aria-label={t(name)}
          inputMode="numeric"
          maxLength={5}
          autoComplete="off"
          value={text ?? draft}
          aria-invalid={invalid}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            let raw = e.target.value;
            if (/^\d{4}$/.test(raw)) raw = raw.slice(0, 2) + ":" + raw.slice(2);
            edit(raw);
            if (valid(raw)) write(raw);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              const minutes =
                (Number(hour) * 60 +
                  Number(minute) +
                  (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 60 : 1) +
                  1440) %
                1440;
              choose(pad(Math.floor(minutes / 60)) + ":" + pad(minutes % 60));
            } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (!invalid) onChange(draft);
            }
          }}
        />
        <button
          type="button"
          aria-label={t("applyTime") + " · " + draft}
          disabled={invalid}
          onClick={() => onChange(draft)}
        >
          <Check />
        </button>
      </div>
      {invalid && <small role="alert">{t("invalidTime")}</small>}
      <div className="wheels">
        <Wheel
          name="hour"
          max={24}
          value={hour}
          set={(v) => choose(v + ":" + minute)}
        />
        <Wheel
          name="minute"
          max={60}
          value={minute}
          set={(v) => choose(hour + ":" + v)}
        />
      </div>
      <div className="timePresets">
        {["09:00", "12:00", "15:00", "18:00"].map((time) => (
          <button key={time} type="button" onClick={() => onChange(time)}>
            {time}
          </button>
        ))}
      </div>
    </>
  );
}
type TimeProps = {
  name: MessageKey;
  value: string;
  onChange: (time: string) => void;
};
export function TimeField({ name, value, onChange }: TimeProps) {
  return (
    <Picker
      label={name}
      description={value}
      tall
      panel="clockPanel"
      focus={
        window.matchMedia("(pointer: coarse)").matches
          ? '.wheel [aria-selected="true"]'
          : ".pickerEntry input"
      }
      trigger={
        <Property icon={<Clock3 />} name={name}>
          {value}
        </Property>
      }
    >
      {(close) => (
        <TimeMenu
          name={name}
          value={value}
          onChange={(time) => {
            onChange(time);
            close();
          }}
        />
      )}
    </Picker>
  );
}
