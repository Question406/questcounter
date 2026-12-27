import { useSearch } from "./useSearch";
import { searchTarget } from "./search";
import type { ProjectView } from "@/state/routes";
import { type ReactNode } from "react";
import {
  Activity,
  CalendarRange,
  FlaskConical,
  Library,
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
import { t, historyNote } from "@/locales/strings";
import { Undo2 } from "lucide-react";
import { undo } from "@/state/mutations";
import { useUndo } from "@/state/undoTickets";
import { go } from "@/state/navigation";
import { useApp } from "@/state/store";
import { capture, commands, startReminder } from "@/state/launcher";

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

export function useCommandItems(
  q: string,
  choosing: ProjectView | "",
  choose: (view: ProjectView) => void,
  create: () => void,
) {
  const results = useSearch(choosing ? "" : q);
  const projectId = useApp((s) => s.projectId);
  const data = useApp((s) => s.data);
  const projects = data?.projects.filter((p) => p.status === "ACTIVE") ?? [];
  function close() {
    commands(false);
  }
  function openReminder(id: number) {
    close();
    startReminder(id);
    go({ projectId: id, view: "reminders" });
  }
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
              go(searchTarget(h));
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
  return { items, loading, failed: !choosing && !!q && results.failed, close };
}
