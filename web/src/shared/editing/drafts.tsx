import { useEffect, useRef, useState } from "react";
import { CloudCheck, CloudOff, Trash2, Cloud } from "lucide-react";
import { toast } from "sonner";
import { stamp, t } from "@/locales/strings";
import "./drafts.css";
type Entry = { version: number; content: string; updatedAt?: string };
const empty: Entry = { version: 0, content: "" };
async function sync(key: string, version: number, content: string) {
  const response = await fetch("/api/call/sync_draft", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Tracker": "1" },
    body: JSON.stringify({ draftKey: key, expectedVersion: version, content }),
  });
  if (!response.ok)
    throw Error(response.status === 409 ? "conflict" : "server");
  return (await response.json()) as Entry;
}

// Editors opt in with just their editable fields. Credentials, transport
// headers and channel settings never enter the draft payload.
export function useDraft<T extends object>(
  key: string,
  initial: T,
  values: T,
  apply: (data: T) => void,
  base = 0,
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
  const path = "/api/draft?key=" + encodeURIComponent(key);
  const [epoch, retry] = useState(0);
  const loaded = useRef(false);
  useEffect(() => {
    let active = true;
    async function load() {
      if (saving.current || finished.current) return;
      try {
        const res = await fetch(path);
        if (!res.ok) throw Error();
        const next: Entry = await res.json();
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
  const banner = failure ? (
    <div className="cloudLine">
      <CloudOff />
      {t("draftError")}
      <button
        type="button"
        onClick={() => {
          fail(false);
          retry((n) => n + 1);
        }}
      >
        {t("retryNow")}
      </button>
    </div>
  ) : locked && (remote.content || body) ? (
    <div className="cloudLine" role="status">
      <Cloud />
      <span>
        {t(
          !remote.content
            ? "draftGone"
            : body
              ? "draftRemote"
              : "draftAvailable",
        )}{" "}
        {remote.updatedAt && stamp(remote.updatedAt)}
      </span>
      {remote.content && (
        <button type="button" onClick={resume}>
          {t("draftResume")}
        </button>
      )}
      {body ? (
        <button
          type="button"
          onClick={() => {
            if (confirm(t("draftReplace"))) put(body, remote.version);
          }}
        >
          {t("draftMine")}
        </button>
      ) : (
        <button
          type="button"
          aria-label={t("draftRemove")}
          onClick={() => {
            if (confirm(t("draftDeleting"))) put("", remote.version);
          }}
        >
          <Trash2 />
        </button>
      )}
    </div>
  ) : synced ? (
    <div className="cloudLine synced" role="status">
      <CloudCheck />
      <span>{t(stale ? "draftNewer" : "draftCloud")}</span>
      <button
        type="button"
        aria-label={t("draftRemove")}
        onClick={() => {
          if (confirm(t("draftDeleting"))) {
            apply(initial);
            put("", remote.version);
          }
        }}
      >
        <Trash2 />
      </button>
    </div>
  ) : null;
  return { banner, done, synced };
}
