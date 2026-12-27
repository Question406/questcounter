import type { View } from "@/state/routes";
import { read } from "@/api/http";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  Activity,
  CalendarRange,
  FlaskConical,
  Library,
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  CornerDownLeft,
  Search,
  Folder,
  FolderPlus,
  Circle,
  History,
  CalendarCheck2,
  Bell,
  Plus,
  LayoutGrid,
  BookOpen,
  MessagesSquare,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/ui/dialog";
import { t, historyNote } from "@/locales/strings";
import { Undo2 } from "lucide-react";
import { undo } from "@/state/mutations";
import { useUndo } from "@/state/undoTickets";
import { go } from "@/state/navigation";
import { useApp } from "@/state/store";
import { capture, commands, startReminder } from "@/state/launcher";
import "./commands.css";

type Hit = {
  kind:
    | "project"
    | "task"
    | "note"
    | "rule"
    | "history"
    | "experiment"
    | "resource";
  projectId: number;
  id: number;
  title: string;
  context: string;
};
type Item = {
  title: string;
  group: string;
  icon: ReactNode;
  detail?: string;
  run: () => void;
  keywords?: string;
};
const icons = {
  project: Folder,
  task: Circle,
  note: BookOpen,
  history: History,
  rule: Bell,
  experiment: FlaskConical,
  resource: Library,
};

export default function CommandMenu({ create }: { create: () => void }) {
  const projectId = useApp((s) => s.projectId);
  const data = useApp((s) => s.data);
  const [query, search] = useState("");
  const [choosing, pick] = useState<View | "">("");
  const [active, select] = useState(0);
  const [results, set] = useState<{
    query: string;
    hits: Hit[];
    failed?: boolean;
  }>({ query: "", hits: [] });
  const input = useRef<HTMLInputElement>(null);
  const q = query.trim();
  const projects = data!.projects.filter((p) => p.status === "ACTIVE");
  function close() {
    commands(false);
  }
  function openReminder(id: number) {
    close();
    startReminder(id);
    go({ projectId: id, view: "reminders" });
  }
  function reset(value: string) {
    search(value);
    select(0);
  }
  function choose(show: View | "") {
    pick(show);
    reset("");
    input.current?.focus();
  }
  useEffect(() => {
    if (!q || choosing) return;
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
  }, [q, choosing]);
  const matches = (x: Item) =>
    (x.title + " " + (x.keywords || ""))
      .toLowerCase()
      .includes(q.toLowerCase());
  const actions = t("cmdActions"),
    nav = t("cmdNavigate");
  const canUndo = useUndo((s) => s.length > 0);
  const base: Item[] = [
    {
      title: t("quickAdd"),
      group: actions,
      icon: <Plus />,
      keywords: t("newTask") + " quick add task",
      run: () => {
        close();
        capture("");
      },
    },
    {
      title: t("addRule"),
      group: actions,
      icon: <Bell />,
      keywords: "reminder",
      run: () => {
        const project = projects.find((x) => x.id === projectId);
        if (project) openReminder(project.id);
        else if (projects.length) choose("reminders");
        else {
          close();
          create();
        }
      },
    },
    {
      title: t("newProject"),
      group: actions,
      icon: <FolderPlus />,
      run: () => {
        close();
        create();
      },
    },
    {
      title: t("dayPlan"),
      group: nav,
      icon: <CalendarCheck2 />,
      run: () => {
        close();
        go({ view: "today" });
      },
    },
    {
      title: t("waitingList"),
      group: nav,
      icon: <MessagesSquare />,
      run: () => {
        close();
        go({ view: "waiting" });
      },
    },
    {
      title: t("overview"),
      group: nav,
      icon: <LayoutGrid />,
      run: () => {
        close();
        go();
      },
    },
  ];
  for (const [view, label, Icon] of [
    ["health", "healthView", Activity],
    ["weekly", "reportView", CalendarRange],
    ["calendar", "calendar", CalendarRange],
    ["timeline", "timeline", History],
    ["experiments", "experiments", FlaskConical],
    ["resources", "resources", Library],
  ] as const) {
    const scoped =
      view !== "calendar" && view !== "health" && view !== "weekly";
    if (scoped && !projectId && !projects.length) continue;
    base.push({
      title: t(label),
      group: nav,
      keywords: view,
      icon: <Icon />,
      run: () => {
        if (scoped && !projectId) {
          choose(view);
          return;
        }
        close();
        go({ projectId: scoped ? projectId : 0, view });
      },
    });
  }
  if (canUndo)
    base.push({
      title: t("undo"),
      group: actions,
      detail: "⌘Z",
      keywords: "undo",
      icon: <Undo2 />,
      run: () => {
        close();
        void undo();
      },
    });
  const hits: Item[] =
    q && results.query === q
      ? results.hits.map((h) => {
          const Icon = icons[h.kind];
          return {
            title: h.title,
            group: t("cmdResults"),
            detail:
              h.kind === "history"
                ? t("history") + " · " + historyNote(h.context)
                : h.kind === "task"
                  ? "#" + h.id + " · " + h.context
                  : h.context || t("projects"),
            icon: <Icon />,
            run: () => {
              close();
              if (h.kind === "note")
                go({ projectId: h.projectId, view: "notes", entryId: h.id });
              else if (h.kind === "experiment" || h.kind === "resource")
                go({
                  projectId: h.projectId,
                  view: h.kind === "experiment" ? "experiments" : "resources",
                  entryId: h.id,
                });
              else if (h.kind === "rule")
                go({ projectId: h.projectId, view: "reminders", ruleId: h.id });
              else
                go({
                  projectId: h.projectId,
                  taskId: h.kind === "project" ? 0 : h.id,
                });
            },
          };
        })
      : [];
  const items: Item[] = choosing
    ? projects
        .map((p) => ({
          title: p.name,
          icon: <Folder />,
          group: t("cmdGoProject"),
          run: () => {
            if (choosing === "reminders") openReminder(p.id);
            else {
              close();
              go({ projectId: p.id, view: choosing });
            }
          },
        }))
        .filter(matches)
    : [...base.filter(matches), ...hits];
  const loading = !choosing && !!q && q !== results.query;
  if (q && !choosing && !loading)
    items.push({
      title: t("cmdNew", { title: q }),
      icon: <Plus />,
      group: t("quickAdd"),
      run: () => {
        close();
        capture(q);
      },
    });
  useEffect(() => {
    document
      .getElementById("qc-result-" + active)
      ?.scrollIntoView({ block: "nearest" });
  }, [active, items.length]);
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent
        className="commandPanel"
        showCloseButton={false}
        aria-describedby={undefined}
        onEscapeKeyDown={(e) => {
          if (choosing) {
            e.preventDefault();
            choose("");
          }
        }}
      >
        <DialogTitle className="sr-only">{t("commands")}</DialogTitle>
        <div className="commandSearch">
          {choosing ? (
            <button aria-label={t("cmdBack")} onClick={() => choose("")}>
              <ArrowLeft />
            </button>
          ) : (
            <Search />
          )}
          <input
            ref={input}
            autoFocus
            role="combobox"
            aria-label={t("commands")}
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls="qc-results"
            aria-activedescendant={
              items[active] ? "qc-result-" + active : undefined
            }
            value={query}
            maxLength={200}
            placeholder={t(choosing ? "searchProject" : "searchAll")}
            onChange={(e) => reset(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                if (items.length)
                  select(
                    (active + (e.key === "ArrowDown" ? 1 : -1) + items.length) %
                      items.length,
                  );
              } else if (e.key === "Enter") {
                e.preventDefault();
                items[active]?.run();
              } else if (e.key === "Backspace" && !query && choosing)
                choose("");
            }}
          />
          <button aria-label={t("close")} onClick={close}>
            <kbd>Esc</kbd>
          </button>
        </div>
        <div
          role="listbox"
          id="qc-results"
          className="commandList"
          aria-label={t("cmdResults")}
        >
          {items.map((item, i) => (
            <div key={item.group + "-" + i}>
              {items[i - 1]?.group !== item.group && (
                <div className="commandGroup">{item.group}</div>
              )}
              <button
                role="option"
                aria-selected={i === active}
                id={"qc-result-" + i}
                tabIndex={-1}
                onMouseMove={() => {
                  if (active !== i) select(i);
                }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={item.run}
              >
                {item.icon}
                <span>{item.title}</span>
                {item.detail && <small>{item.detail}</small>}
                {active === i && <CornerDownLeft />}
              </button>
            </div>
          ))}
          {loading ? (
            <div className="commandGroup">{t("cmdSearching")}</div>
          ) : !choosing && q && results.failed ? (
            <div className="commandGroup">{t("cmdSearchFail")}</div>
          ) : !items.length ? (
            <div className="commandGroup">{t("cmdNoResults")}</div>
          ) : null}
        </div>
        <div className="commandFoot">
          <kbd>
            <ArrowUp />
          </kbd>
          <kbd>
            <ArrowDown />
          </kbd>
          {t("cmdChoose")}
          <span className="grow" />
          {t("cmdOpen")}
          <kbd>
            <CornerDownLeft />
          </kbd>
        </div>
      </DialogContent>
    </Dialog>
  );
}
