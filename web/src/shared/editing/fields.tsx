import { canClose } from "./changes";
import { useRef, type ReactNode } from "react";
import { Button } from "@/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/ui/dialog";
import { Label } from "@/ui/label";
import { useApp } from "@/state/store";
import { t, type MessageKey } from "@/locales/strings";

export const ignore = () => {};
export function Modal({
  icon,
  title,
  close,
  children,
}: {
  icon?: ReactNode;
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && canClose(ref.current)) close();
      }}
    >
      <DialogContent ref={ref} aria-describedby={undefined} className="modal">
        <DialogTitle>
          {icon && <span className="modalIcon">{icon}</span>}
          {title}
        </DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}
export function Field({
  label,
  children,
}: {
  label: MessageKey;
  children: ReactNode;
}) {
  return (
    <Label className="field">
      {t(label)}
      {children}
    </Label>
  );
}
export function Actions({
  close,
  submit = "save",
  disabled = false,
}: {
  close: () => void;
  submit?: MessageKey;
  disabled?: boolean;
}) {
  const busy = useApp((s) => s.pending);
  return (
    <div className="actions">
      <Button
        type="button"
        variant="outline"
        onClick={(e) => {
          if (canClose(e.currentTarget.closest('[role="dialog"]'))) close();
        }}
      >
        {t("cancel")}
      </Button>
      <Button disabled={busy || disabled} type="submit">
        {t(submit)}
      </Button>
    </div>
  );
}
