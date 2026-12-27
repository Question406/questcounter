import { useState } from "react";
import { Minus, Plus } from "lucide-react";

import { t, type MessageKey } from "@/locales/strings";

export function Stepper({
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
