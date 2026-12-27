import {
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { ChevronDown, X } from "lucide-react";
import { Dialog, Popover } from "radix-ui";

import { t, type MessageKey } from "@/locales/strings";

const wide = window.matchMedia("(min-width: 1200px)");
function subscribe(refresh: () => void) {
  wide.addEventListener("change", refresh);
  return () => wide.removeEventListener("change", refresh);
}

const small = window.matchMedia(
  "(max-width: 1199px) and (max-height: 840px), (max-height: 520px)",
);
function subscribeSmall(refresh: () => void) {
  small.addEventListener("change", refresh);
  return () => small.removeEventListener("change", refresh);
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

// Focus can move into a new portal before Radix switches the document's
// Escape handler away from its parent dialog. Only the focused picker owns it.
export function usePickerContent(open: boolean, setOpen: (v: boolean) => void) {
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    function escape(e: KeyboardEvent) {
      if (
        e.key !== "Escape" ||
        e.defaultPrevented ||
        e.isComposing ||
        e.keyCode === 229
      )
        return;
      if (
        !content.current ||
        !(e.target instanceof Element) ||
        e.target.closest('[role="dialog"]') !== content.current
      )
        return;
      e.preventDefault();
      setOpen(false);
    }
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [open, setOpen]);
  return content;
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
  tall = false,
  focus,
  description,
}: {
  label: MessageKey;
  trigger: ReactNode;
  panel: string;
  children: (close: () => void) => ReactNode;
  plain?: boolean;
  tall?: boolean;
  focus?: string;
  description?: string;
}) {
  const [open, show] = useState(false);
  const content = usePickerContent(open, show);
  const placement = usePlacement(!plain);
  const compact = useSyncExternalStore(subscribeSmall, () => small.matches);
  const useDialog = tall && compact;
  const surface = {
    ref: content,
    className: "pickPanel " + panel + (useDialog ? " mobilePicker" : ""),
    onCloseAutoFocus(e: Event) {
      // A quick reopen can mount the next panel before Radix restores focus.
      if (content.current?.isConnected && content.current !== e.target)
        e.preventDefault();
    },
    onOpenAutoFocus(e: Event) {
      if (!focus) return;
      const el = content.current?.querySelector<HTMLElement>(focus);
      if (el) {
        e.preventDefault();
        el.focus({ preventScroll: true });
      }
    },
  };
  const button = (
    <button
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
    </button>
  );
  const items = open && children(() => show(false));
  if (useDialog)
    return (
      <Dialog.Root open={open} onOpenChange={show}>
        <Dialog.Trigger asChild>{button}</Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="pickerShade" />
          <Dialog.Content {...surface} aria-describedby={undefined}>
            <div className="mobilePickerHeader">
              <Dialog.Title>{t(label)}</Dialog.Title>
              <Dialog.Close type="button" aria-label={t("close")}>
                <X />
              </Dialog.Close>
            </div>
            {items}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  return (
    <Popover.Root open={open} onOpenChange={show}>
      <Popover.Trigger asChild>{button}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          {...surface}
          {...placement}
          collisionPadding={10}
          aria-label={t(label)}
        >
          {items}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
