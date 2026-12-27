import { t } from "@/locales/strings";

export const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
export function canClose(container: Element | null) {
  return (
    !container?.querySelector('[data-unsaved="true"]') ||
    window.confirm(t("discard"))
  );
}
export function protectEdits(e: BeforeUnloadEvent) {
  if (document.querySelector('[data-unsaved="true"]')) {
    e.preventDefault();
    e.returnValue = true;
  }
}
