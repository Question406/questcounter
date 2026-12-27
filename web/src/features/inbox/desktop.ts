import { toast } from "sonner";
import { create } from "zustand";

import type { InboxItem } from "@/domain/reminders";
import { t } from "@/locales/strings";
import { useApp } from "@/state/store";

type InstallRequest = Event & { prompt: () => Promise<unknown> };
export const useInstall = create<{
  request?: InstallRequest;
  standalone: boolean;
}>(() => ({ standalone: matchMedia("(display-mode: standalone)").matches }));
export const supported =
  isSecureContext && "Notification" in window && "serviceWorker" in navigator;
function registerWorker() {
  return "serviceWorker" in navigator && isSecureContext
    ? navigator.serviceWorker
        .register("/sw.js")
        .then(() => navigator.serviceWorker.ready)
        .catch(() => undefined)
    : undefined;
}
let registration: ReturnType<typeof registerWorker>;
const key = "desktop-alerts";
export const enabled = () =>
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

export async function setAlerts(value: boolean) {
  if (value) {
    if (!supported) throw Error("desktopUnavailable");
    if (
      (await Notification.requestPermission()) !== "granted" ||
      !(await registration)
    )
      throw Error("desktopDenied");
  }
  localStorage.setItem(key, value ? "on" : "off");
}

export function watchDesktop(signal: AbortSignal) {
  registration = registerWorker();
  window.addEventListener(
    "beforeinstallprompt",
    (event) => {
      event.preventDefault();
      useInstall.setState({ request: event as InstallRequest });
    },
    { signal },
  );
  window.addEventListener(
    "appinstalled",
    () => useInstall.setState({ request: undefined, standalone: true }),
    { signal },
  );
  // Ignore the initial backlog. The live stream also refreshes in background
  // windows. A snoozed item can reappear after leaving the unread set.
  const unsubscribe = useApp.subscribe((next, prior) => {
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

  signal.addEventListener("abort", unsubscribe, { once: true });
}
