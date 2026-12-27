import { useEffect, useState } from "react";
import { BellRing, Download } from "lucide-react";
import { toast } from "sonner";

import { t } from "@/locales/strings";
import { Toggle } from "@/ui/toggle";

import { useInstall, enabled, supported, setAlerts } from "./desktop";

import "./desktop.css";

export function DesktopSettings() {
  const { request, standalone } = useInstall();
  const [on, set] = useState(enabled);
  const [info, show] = useState(false);
  useEffect(() => {
    const sync = () => set(enabled());
    window.addEventListener("storage", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);
  async function toggle(value: boolean) {
    if (value && !supported) {
      toast.error(t("desktopUnavailable"));
      return;
    }
    await setAlerts(value);
    set(value);
  }
  return (
    <section className="desktopPrefs">
      <Toggle
        icon={<BellRing />}
        label="desktopAlerts"
        checked={on}
        onChange={(v) =>
          void toggle(v).catch(() => toast.error(t("desktopDenied")))
        }
      />
      <small>
        {t(
          !supported
            ? "desktopUnavailable"
            : Notification.permission === "denied"
              ? "desktopDenied"
              : "desktopInfo",
        )}
      </small>
      {standalone ? (
        <small>{t("appStandalone")}</small>
      ) : (
        <button
          className="link"
          type="button"
          onClick={() => {
            if (request) {
              void request.prompt().catch(() => show(true));
              useInstall.setState({ request: undefined });
            } else show(!info);
          }}
        >
          <Download />
          {t("installApp")}
        </button>
      )}
      {info && <small>{t("installHelp")}</small>}
    </section>
  );
}
