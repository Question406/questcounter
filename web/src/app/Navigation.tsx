import {
  Undo2,
  CalendarRange,
  Activity,
  CalendarCheck2,
  MessagesSquare,
  LayoutGrid,
  Plus,
} from "lucide-react";

import { ProjectMark } from "@/features/projects/ProjectMark";
import { t } from "@/locales/strings";
import { undo } from "@/state/mutations";
import { go } from "@/state/navigation";
import { useApp } from "@/state/store";
import { useUndo } from "@/state/undoTickets";
import { AboutQuestCounter } from "@/ui/brand";
import { Button } from "@/ui/button";

export const personalPages = [
  ["today", "dayPlan", CalendarCheck2],
  ["waiting", "waitingList", MessagesSquare],
  ["calendar", "calendar", CalendarRange],
  ["health", "healthView", Activity],
  ["weekly", "reportView", CalendarRange],
] as const;

export function Navigation({
  create,
  hide,
}: {
  create: () => void;
  hide: () => void;
}) {
  const data = useApp((s) => s.data);
  const projectId = useApp((s) => s.projectId);
  const view = useApp((s) => s.view);
  const pending = useApp((s) => s.pending);
  const online = useApp((s) => s.online);
  const canUndo = useUndo((s) => s.length > 0);
  function open(id = 0) {
    go({ projectId: id });
    hide();
  }
  return (
    <nav aria-label={t("menu")}>
      <AboutQuestCounter />
      {personalPages.map(([key, label, Icon]) => (
        <button
          key={key}
          className="navlink"
          aria-current={!projectId && view === key ? "page" : undefined}
          onClick={() => {
            go({ view: key });
            hide();
          }}
        >
          <Icon />
          {t(label)}
        </button>
      ))}
      <button
        className="navlink"
        aria-current={!projectId && view === "board" ? "page" : undefined}
        onClick={() => open()}
      >
        <LayoutGrid />
        {t("overview")}
      </button>
      <div className="navTitle row">
        {t("projects")}
        <span className="grow" />
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t("newProject")}
          onClick={() => {
            hide();
            create();
          }}
        >
          <Plus />
        </Button>
      </div>
      <div className="navList">
        {data?.projects
          .filter((p) => p.status === "ACTIVE" || p.id === projectId)
          .map((p) => (
            <button
              className="navlink"
              aria-current={projectId === p.id ? "page" : undefined}
              key={p.id}
              onClick={() => open(p.id)}
            >
              <ProjectMark project={p} />
              <span className="truncate">{p.name}</span>
            </button>
          ))}
      </div>
      <div className="guild-scene" aria-hidden="true" />
      <div className="connection row">
        <span className={online ? "on" : ""} />
        {t(pending ? "saving" : online ? "synced" : "connecting")}
        {canUndo && (
          <button
            type="button"
            className="undoAction"
            aria-label={t("undo")}
            title={t("undo") + " · ⌘Z / Ctrl+Z"}
            disabled={pending}
            onClick={() => {
              hide();
              void undo();
            }}
          >
            <Undo2 />
            {t("undo")}
          </button>
        )}
      </div>
    </nav>
  );
}
