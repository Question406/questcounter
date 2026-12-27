import type { ReactNode } from "react";

import { t, type MessageKey } from "@/locales/strings";
import { useApp } from "@/state/store";

export function ActionIcon({
  label,
  children,
  click,
  disabled = false,
  active = false,
}: {
  label: MessageKey;
  children: ReactNode;
  click: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  const busy = useApp((s) => s.pending);
  return (
    <button
      type="button"
      className={"actionIcon" + (active ? " isActive" : "")}
      title={t(label)}
      aria-label={t(label)}
      onClick={click}
      disabled={busy || disabled}
    >
      {children}
    </button>
  );
}
