import { useRef } from "react";
import { useProject } from "@/state/project";
import { call } from "@/state/mutations";
import {
  History,
  ChevronDown,
  Library,
  Bell,
  BookOpen,
  Check,
  Columns3,
  Pencil,
  FlaskConical,
} from "lucide-react";
import { Links } from "@/shared/editing/editor";
import { Markdown } from "@/shared/markdown/markdown";
import { useLayoutEffect, useState } from "react";
import { Button } from "@/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/ui/dropdown-menu";
import { ignore } from "@/shared/editing/fields";
import { t } from "@/locales/strings";
import { allTasks } from "@/domain/board";
import { go } from "@/state/navigation";
import { useApp } from "@/state/store";
import { ProjectMark } from "@/features/projects/ProjectMark";

const projectViews = [
  ["board", Columns3],
  ["timeline", History],
  ["notes", BookOpen],
  ["reminders", Bell],
  ["experiments", FlaskConical],
  ["resources", Library],
] as const;

export function ProjectHeader({ edit }: { edit: () => void }) {
  const { board } = useProject();
  const view = useApp((s) => s.view);
  const [expanded, expand] = useState(false);
  const tabs = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const active = tabs.current?.querySelector<HTMLElement>(".activeTab");
    if (active && active.parentElement)
      active.parentElement.scrollLeft = Math.max(
        0,
        active.offsetLeft - active.parentElement.offsetLeft - 40,
      );
  }, [view]);
  return (
    <section className="projectHeader">
      <div className="row">
        <ProjectMark id={board.id} />
        <h1>{board.name}</h1>
        {board.status === "ACTIVE" ? (
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t("editProject")}
            onClick={edit}
          >
            <Pencil />
          </Button>
        ) : (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (confirm(t("restoreWarn")))
                void call("project_state", {
                  projectId: board.id,
                  version: board.version,
                  status: "ACTIVE",
                }).catch(ignore);
            }}
          >
            {t("restoreProject")}
          </Button>
        )}
      </div>
      {board.description && (
        <div className="desc row">
          {expanded ||
          (board.description.length <= 48 &&
            !board.description.includes("\n")) ? (
            <Markdown value={board.description} />
          ) : (
            <pre className="truncate">
              <Links value={board.description} />
            </pre>
          )}
          {(board.description.length > 48 ||
            board.description.includes("\n")) && (
            <button className="link" onClick={() => expand(!expanded)}>
              {t(expanded ? "hide" : "more")}
            </button>
          )}
        </div>
      )}
      <div className="projectViews">
        <div className="tabs row" ref={tabs}>
          {projectViews.map(([key, Icon]) => (
            <button
              key={key}
              className={key === view ? "activeTab" : ""}
              aria-current={key === view ? "page" : undefined}
              onClick={() => go({ projectId: board.id, view: key })}
            >
              <Icon />
              {t(key)}
              {key === "board" && (
                <span className="count">{allTasks(board).length}</span>
              )}
            </button>
          ))}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="moreViews"
              aria-label={t("projectViews")}
            >
              <ChevronDown />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="labMenu">
            {projectViews.map(([key, Icon]) => (
              <DropdownMenuItem
                key={key}
                onSelect={() => go({ projectId: board.id, view: key })}
              >
                <Icon />
                {t(key)}
                {key === view && <Check className="ml-auto" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </section>
  );
}
