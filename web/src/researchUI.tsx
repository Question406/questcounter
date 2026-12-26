import { useEffect, useState, type ReactNode } from "react";
import { Search, X, Ellipsis } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/ui/dropdown-menu";
import { Button } from "@/ui/button";
import { toast } from "sonner";
import { useApp } from "@/state/store";
import { t, type MessageKey } from "@/locales/strings";
import "./research.css";

// Fetch these larger views only while visible. A new SSE snapshot invalidates
// the view, but an already open editor keeps its original optimistic version.
export function useResearch<T>(path: string) {
  const snapshot = useApp((s) => s.data);
  const [read, set] = useState<{ path: string; value?: T; failed?: boolean }>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!path) return;
    const ctrl = new AbortController();
    fetch("/api/" + path, { signal: ctrl.signal })
      .then((res) => {
        if (!res.ok) throw Error();
        return res.json();
      })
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
    if (
      !path.startsWith("calendar?") &&
      !path.startsWith("weekly?") &&
      !path.startsWith("project-health?")
    )
      return;
    const id = window.setInterval(() => {
      if (!document.hidden) retry((x) => x + 1);
    }, 60000);
    return () => window.clearInterval(id);
  }, [path]);
  const current = read?.path === path ? read : undefined;
  return {
    value: current?.value,
    status: current?.failed ? (
      <p className="labBlank" role="alert">
        {t("server")}{" "}
        <button className="link" onClick={() => retry((x) => x + 1)}>
          {t("retryNow")}
        </button>
      </p>
    ) : !current ? (
      <div className="labBlank" role="status">
        …
      </div>
    ) : null,
  };
}
export const zoneQuery = () =>
  "timezone=" +
  encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
export const entryId = () =>
  Number(new URLSearchParams(location.search).get("entry"));
export async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(t("labCopied"));
  } catch {
    toast.error(t("labCopyFailed"));
  }
}

export function ResearchPage({
  title,
  icon,
  actions,
  children,
  global = false,
}: {
  title: MessageKey;
  icon: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  global?: boolean;
}) {
  return (
    <div className="labScroll">
      <section className={"labPage" + (global ? " globalPage" : "")}>
        <div className="labBar">
          {global ? (
            <h1>
              {icon}
              {t(title)}
            </h1>
          ) : (
            <h2>
              {icon}
              {t(title)}
            </h2>
          )}
          <span className="grow" />
          {actions}
        </div>
        {children}
      </section>
    </div>
  );
}
export function IconAction({
  label,
  click,
  children,
  selected,
}: {
  label: MessageKey;
  click: () => void;
  children: ReactNode;
  selected?: boolean;
}) {
  return (
    <button
      type="button"
      className={"labIcon" + (selected ? " marked" : "")}
      title={t(label)}
      aria-label={t(label)}
      disabled={useApp((s) => s.pending)}
      onClick={click}
    >
      {children}
    </button>
  );
}
export function Options({ children }: { children: ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon-sm" variant="ghost" aria-label={t("labOptions")}>
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="labMenu">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
export function ListSearch({
  value,
  change,
}: {
  value: string;
  change: (s: string) => void;
}) {
  const [open, show] = useState(false);
  function close() {
    change("");
    show(false);
  }
  return open ? (
    <div className="labSearch">
      <Search />
      <input
        aria-label={t("labSearch")}
        autoFocus
        placeholder={t("labSearch")}
        value={value}
        onKeyDown={(e) => {
          if (e.key === "Escape") close();
        }}
        onChange={(e) => change(e.target.value)}
      />
      <IconAction label="close" click={close}>
        <X />
      </IconAction>
    </div>
  ) : (
    <IconAction label="labSearch" click={() => show(true)}>
      <Search />
    </IconAction>
  );
}
