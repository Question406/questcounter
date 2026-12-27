import { useEffect, useState } from "react";

import { read as readPage } from "@/api/http";
import { useApp } from "@/state/store";

// Fetch these larger views only while visible. A new SSE snapshot invalidates
// the view, but an already open editor keeps its original optimistic version.
export function usePageQuery<T>(path: string, refreshEveryMinute = false) {
  const snapshot = useApp((s) => s.data);
  const [read, set] = useState<{ path: string; value?: T; failed?: boolean }>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!path) return;
    const ctrl = new AbortController();
    readPage<T>(path, ctrl.signal)
      .then((value) => {
        if (!ctrl.signal.aborted) set({ path, value });
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          set((s) => ({
            path,
            value: s?.path === path ? s.value : undefined,
            failed: true,
          }));
      });
    return () => ctrl.abort();
  }, [path, snapshot, attempt]);
  useEffect(() => {
    if (!refreshEveryMinute || !path) return;
    const id = window.setInterval(() => {
      if (!document.hidden) retry((x) => x + 1);
    }, 60000);
    return () => window.clearInterval(id);
  }, [path, refreshEveryMinute]);
  const current = read?.path === path ? read : undefined;
  return {
    value: current?.value,
    failed: current?.failed,
    loading: !!path && !current,
    retry: () => retry((n) => n + 1),
  };
}
