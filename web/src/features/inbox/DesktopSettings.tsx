import { useEffect, useState } from "react";
import { BellRing, Download } from "lucide-react";
import { toast } from "sonner";
import { create } from "zustand";
import { useApp } from "@/state/store";
import { type InboxItem } from "@/domain/reminders";
import { t } from "@/locales/strings";
import { Toggle } from "@/ui/choices";
import "./desktop.css";
type InstallRequest = Event & { prompt: () => Promise<unknown> };
const useInstall = create<{ request?: InstallRequest; standalone: boolean }>(
  () => ({ standalone: matchMedia("(display-mode: standalone)").matches }),
);
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  useInstall.setState({ request: e as InstallRequest });
});
window.addEventListener("appinstalled", () =>
  useInstall.setState({ request: undefined, standalone: true }),
);
const supported =
  isSecureContext && "Notification" in window && "serviceWorker" in navigator;
const registration =
  "serviceWorker" in navigator && isSecureContext
    ? navigator.serviceWorker
        .register("/sw.js")
        .then(() => navigator.serviceWorker.ready)
        .catch(() => undefined)
    : undefined;
const key = "desktop-alerts";
const enabled = () =>
  supported &&
  Notification.permission === "granted" &&
  localStorage.getItem(key) === "on";

async function announce(item: InboxItem) {
  const service = await registration;
  if (!service || !enabled()) return;
  const tag = "qc-" + item.id;
  const show = async () => {
    if (!enabled()) return;
    const previous = Number(localStorage.getItem("last-" + tag));
    if (Date.now() - previous < 30000) return;
    const { projectId, taskId, ruleId } = item;
    await service.showNotification("QuestCounter", {
      body: item.title,
      icon: "/icon-192.png",
      tag,
      data: { projectId, taskId, ruleId },
    });
    localStorage.setItem("last-" + tag, String(Date.now()));
  };
  if (navigator.locks) await navigator.locks.request(tag, show);
  else await show();
}

// Ignore the initial backlog. The live stream also refreshes in background
// windows. A snoozed item can reappear after leaving the unread set.
useApp.subscribe((next, prior) => {
  if (
    !enabled() ||
    !prior.data ||
    !next.data ||
    next.data === prior.data ||
    prior.auth
  )
    return;
  const seen = new Set(prior.data.inbox.map((x) => x.id));
  for (const item of next.data.inbox)
    if (!seen.has(item.id))
      void announce(item).catch(() => toast.error(t("desktopDenied")));
});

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
    if (value) {
      if (!supported) {
        toast.error(t("desktopUnavailable"));
        return;
      }
      if ((await Notification.requestPermission()) !== "granted") {
        toast.error(t("desktopDenied"));
        return;
      }
      if (!(await registration)) {
        toast.error(t("desktopUnavailable"));
        return;
      }
    }
    localStorage.setItem(key, value ? "on" : "off");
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
