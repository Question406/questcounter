import type { ReactNode } from "react";

import { t, type MessageKey } from "@/locales/strings";

export function Toggle({
  label,
  checked,
  onChange,
  icon,
}: {
  label: MessageKey;
  checked: boolean;
  onChange: (checked: boolean) => void;
  icon?: ReactNode;
}) {
  return (
    <label className="toggleRow">
      {icon}
      <span>{t(label)}</span>
      <input
        className="toggleTrack"
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}
