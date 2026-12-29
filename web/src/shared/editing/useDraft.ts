import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { read as readDraft, post } from "@/api/http";
import { t } from "@/locales/strings";

type Entry = { version: number; content: string; updatedAt?: string };
const empty: Entry = { version: 0, content: "" };
async function sync(key: string, version: number, content: string) {
  return post<Entry>("sync_draft", {
    draftKey: key,
    expectedVersion: version,
    content,
  });
}

// Editors opt in with just their editable fields. Credentials, transport
// headers and channel settings never enter the draft payload.
export function useDraft<T extends object>(
  key: string,
  initial: T,
  values: T,
  apply: (data: T) => void,
  base = 0,
  legacyDefaults?: Partial<T>,
) {
  const source = JSON.stringify(initial),
    local = JSON.stringify(values);
  const body = source === local ? "" : JSON.stringify({ base, values });
  const [remote, read] = useState<Entry>(),
    [own, take] = useState(-1),
    [busy, pending] = useState(false),
    [failure, fail] = useState(false),
    [stale, warn] = useState(false);
  const current = useRef(empty),
    saving = useRef<Promise<void> | undefined>(undefined),
    finished = useRef(false);
  const path = "draft?key=" + encodeURIComponent(key);
  const [epoch, retry] = useState(0);
  const loaded = useRef(false);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    async function load() {
      if (saving.current || finished.current) return;
      try {
        const next = await readDraft<Entry>(path, controller.signal);
        if (
          !active ||
          finished.current ||
          saving.current ||
          next.version < current.current.version
        )
          return;
        if (!next.content && !loaded.current) take(next.version);
        loaded.current = true;
        read((before) => (before?.version === next.version ? before : next));
        current.current = next;
      } catch {
        if (active) fail(true);
      }
    }
    void load();
    const refresh = () => {
      if (!document.hidden) void load();
    };
    const timer = setInterval(refresh, 6000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [path, epoch]);
  function put(content: string, version: number) {
    if (saving.current || finished.current) return;
    pending(true);
    saving.current = sync(key, version, content)
      .then((r) => {
        current.current = r;
        take(r.version);
        read(r);
        fail(false);
      })
      .catch((e) => {
        if (e.message === "conflict") {
          retry((n) => n + 1);
          take(-1);
        } else fail(true);
      })
      .finally(() => {
        saving.current = undefined;
        pending(false);
      });
  }
  const locked =
    remote && own !== remote.version && (!!remote.content || !!body);
  const waiting = !!remote && own === remote.version && remote.content !== body;
  useEffect(() => {
    if (remote && !remote.content && !body && own !== remote.version)
      take(remote.version);
  }, [remote, body, own]);
  useEffect(() => {
    if (!waiting || failure || busy || !remote) return;
    const timer = setTimeout(() => put(body, remote.version), 650);
    return () => clearTimeout(timer);
  }, [body, remote, busy, waiting, failure]);
  function done() {
    finished.current = true;
    const sent = saving.current;
    // Use the revision we actually saved. A newer copy belongs to another
    // device and must survive a late response from this editor.
    void Promise.resolve(sent)
      .then(() => {
        const entry = current.current;
        if (entry.content && (sent || entry.version === own) && !locked) {
          return sync(key, entry.version, "");
        }
        return undefined;
      })
      .catch((e) => {
        if (e.message !== "conflict") toast.error(t("draftError"));
      });
  }
  function resume() {
    if (!remote?.content || (body && !confirm(t("draftConfirm")))) return;
    try {
      const saved = JSON.parse(remote.content);
      if (!saved.values || typeof saved.values !== "object") throw Error();
      // Older drafts may predate fields added to this editor.
      if (legacyDefaults) saved.values = { ...legacyDefaults, ...saved.values };
      for (const [k, field] of Object.entries(initial)) {
        const value = saved.values[k];
        if (
          field != null &&
          (Array.isArray(field)
            ? !Array.isArray(value)
            : typeof value !== typeof field)
        )
          throw Error();
      }
      warn(saved.base !== base);
      apply(saved.values);
      take(remote.version);
    } catch {
      toast.error(t("draftError"));
    }
  }
  const synced = !!body && !failure && !locked && !!remote && !busy && !waiting;
  return {
    done,
    synced,
    remote,
    stale,
    locked,
    body,
    failure,
    put,
    resume,
    retry() {
      fail(false);
      retry((n) => n + 1);
    },
    reset() {
      apply(initial);
    },
  };
}

export type DraftControls = ReturnType<typeof useDraft>;
