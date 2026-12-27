import { useEffect } from "react";

import { watchDesktop } from "@/features/inbox/desktop";
import { syncLanguage } from "@/locales/strings";
import { protectEdits } from "@/shared/editing/changes";
import { watchConnection } from "@/state/connection";
import { navigate } from "@/state/navigation";
import { syncLayout } from "@/state/store";

// Every browser subscription lives for one mounted application.
export function useBrowser() {
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    window.addEventListener("popstate", navigate, { signal });
    window.addEventListener("beforeunload", protectEdits, { signal });
    window.addEventListener("storage", syncLayout, { signal });
    window.addEventListener("storage", syncLanguage, { signal });
    watchDesktop(signal);
    watchConnection(signal);
    return () => controller.abort();
  }, []);
}
