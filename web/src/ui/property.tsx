import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Popover } from "radix-ui";
import { ChevronDown } from "lucide-react";
import { t, type MessageKey } from "../strings";

const wide = window.matchMedia("(min-width: 1200px)");
function subscribe(refresh: () => void) {
  wide.addEventListener("change", refresh);
  return () => wide.removeEventListener("change", refresh);
}

// Keep the other properties visible beside the menu when there is room.
export function usePlacement(property = true) {
  const beside =
    useSyncExternalStore(subscribe, () => wide.matches) && property;
  return beside
    ? { side: "right" as const, align: "center" as const, sideOffset: 20 }
    : {
        side: "bottom" as const,
        align: property ? ("end" as const) : ("start" as const),
        sideOffset: 5,
      };
}

export function Property({
  icon,
  name,
  children,
  detail,
}: {
  icon: ReactNode;
  name: MessageKey;
  children: ReactNode;
  detail?: ReactNode;
}) {
  return (
    <>
      <span className="propertyName">
        {icon}
        {t(name)}
      </span>
      <span className="propertyValue">{children}</span>
      {detail && <small>{detail}</small>}
      <ChevronDown className="disclose" />
    </>
  );
}

export function Picker({
  label,
  trigger,
  panel,
  children,
  plain = false,
  focus,
  description,
}: {
  label: MessageKey;
  trigger: ReactNode;
  panel: string;
  children: (close: () => void) => ReactNode;
  plain?: boolean;
  focus?: string;
  description?: string;
}) {
  const content = useRef<HTMLDivElement>(null);
  const [open, show] = useState(false);
  const placement = usePlacement(!plain);
  return (
    <Popover.Root open={open} onOpenChange={show}>
      <Popover.Trigger
        type="button"
        className={plain ? "plainTrigger" : "propertyRow"}
        aria-label={t(label)}
        aria-description={description}
        onKeyDown={(e) => {
          if (!open && ["ArrowUp", "ArrowDown"].includes(e.key)) {
            e.preventDefault();
            show(true);
          }
        }}
      >
        {trigger}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          ref={content}
          {...placement}
          collisionPadding={10}
          className={"pickPanel " + panel}
          aria-label={t(label)}
          onCloseAutoFocus={(e) => {
            // A quick reopen can mount the next panel before Radix restores focus.
            if (content.current?.isConnected && content.current !== e.target)
              e.preventDefault();
          }}
          onOpenAutoFocus={(e) => {
            if (!focus) return;
            const el = content.current?.querySelector<HTMLElement>(focus);
            if (el) {
              e.preventDefault();
              el.focus({ preventScroll: true });
            }
          }}
        >
          {open && children(() => show(false))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
