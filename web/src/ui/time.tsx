import { useEffect, useRef, useState } from "react";
import { Popover } from "radix-ui";
import { Clock3, ChevronDown } from "lucide-react";
import { t, type MessageKey } from "../strings";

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
          if (!Object.hasOwn(next, e.key)) return;
          e.preventDefault();
          set(pad(next[e.key]));
          column.current
            ?.querySelectorAll("button")
            [next[e.key]]?.focus({ preventScroll: true });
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

// Keep changes to the two columns local until the user confirms both values.
export function TimeField({
  name,
  value,
  onChange,
}: {
  name: MessageKey;
  value: string;
  onChange: (time: string) => void;
}) {
  const [open, show] = useState(false);
  const [draft, write] = useState(value);
  const [text, edit] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const [hour, minute] = draft.split(":");
  useEffect(() => {
    edit(undefined);
    input.current?.setCustomValidity("");
  }, [value]);
  const valid = (s: string) => /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(s);
  function change(next: string) {
    edit(undefined);
    input.current?.setCustomValidity("");
    onChange(next);
  }
  return (
    <Popover.Root
      open={open}
      onOpenChange={(v) => {
        write(value);
        show(v);
      }}
    >
      <Popover.Anchor asChild>
        <div className="controlFace clockFace" data-open={open}>
          <input
            ref={input}
            required
            type="text"
            inputMode="numeric"
            maxLength={5}
            aria-label={t(name)}
            value={text ?? value}
            aria-invalid={text !== undefined && !valid(text)}
            onFocus={(e) => e.target.select()}
            onClick={(e) => e.currentTarget.select()}
            onChange={(e) => {
              let raw = e.target.value;
              if (/^\d{4}$/.test(raw))
                raw = raw.slice(0, 2) + ":" + raw.slice(2);
              edit(raw);
              e.target.setCustomValidity(valid(raw) ? "" : t("invalidTime"));
              if (valid(raw)) onChange(raw);
            }}
            onBlur={() => {
              if (text && valid(text)) edit(undefined);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape" && text !== undefined) {
                e.preventDefault();
                e.stopPropagation();
                change(value);
              }
              if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                e.preventDefault();
                const [h, m] = value.split(":").map(Number);
                const minutes =
                  (h * 60 +
                    m +
                    (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 60 : 1) +
                    1440) %
                  1440;
                change(pad(Math.floor(minutes / 60)) + ":" + pad(minutes % 60));
              }
            }}
          />
          <Popover.Trigger type="button" aria-label={t("clock")}>
            <Clock3 />
            <ChevronDown className="disclose" />
          </Popover.Trigger>
        </div>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          align="center"
          className="pickPanel clockPanel"
          aria-label={t(name)}
          sideOffset={6}
          collisionPadding={10}
        >
          <div className="wheels">
            <Wheel
              name="hour"
              max={24}
              value={hour}
              set={(v) => write(v + ":" + minute)}
            />
            <Wheel
              name="minute"
              max={60}
              value={minute}
              set={(v) => write(hour + ":" + v)}
            />
          </div>
          <button
            className="applyTime"
            type="button"
            onClick={() => {
              change(draft);
              show(false);
            }}
          >
            {t("applyTime")} · {draft}
          </button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
