import { useState, useEffect } from "react";

import { read } from "@/api/http";

import type { Hit } from "./search";

export function useSearch(q: string) {
  const [results, set] = useState<{
    query: string;
    hits: Hit[];
    failed?: boolean;
  }>({ query: "", hits: [] });
  useEffect(() => {
    if (!q) return;
    const cancel = new AbortController();
    const timer = setTimeout(() => {
      read<Hit[]>("search?q=" + encodeURIComponent(q), cancel.signal)
        .then((hits) => {
          if (!cancel.signal.aborted) set({ query: q, hits });
        })
        .catch(() => {
          if (!cancel.signal.aborted) set({ query: q, hits: [], failed: true });
        });
    }, 100);
    return () => {
      clearTimeout(timer);
      cancel.abort();
    };
  }, [q]);
  return results;
}
