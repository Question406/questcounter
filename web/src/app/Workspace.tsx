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
import { checkClaim } from "@/features/tasks/claims";
import { Links } from "@/shared/editing/editor";
import { Markdown } from "@/shared/markdown/markdown";
import { lazy, Suspense, useLayoutEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/ui/dropdown-menu";
import { QuestDetail } from "@/features/tasks/QuestDetail";
import { TaskForm } from "@/features/tasks/TaskForm";
import { ProjectForm } from "@/features/projects/ProjectForm";
import { MoveForm, transitions, moveTask } from "@/features/tasks/MoveForm";
import { ignore } from "@/shared/editing/fields";
import { t } from "@/locales/strings";
import { type Board, type Move, allTasks } from "@/domain/board";
import { go } from "@/state/navigation";
import { useApp } from "@/state/store";
import { ProjectMark } from "@/features/projects/ProjectMark";

const Timeline = lazy(() => import("@/features/reports/Timeline"));
const Experiments = lazy(() => import("@/features/research/Experiments"));
const Resources = lazy(() => import("@/features/research/Resources"));
const QuestBoard = lazy(() =>
  import("@/features/board/QuestBoard").then((m) => ({
    default: m.QuestBoard,
  })),
);
const Notes = lazy(() =>
  import("@/features/projects/Notes").then((m) => ({ default: m.Notes })),
);
const Reminders = lazy(() =>
  import("@/features/reminders/Reminders").then((m) => ({
    default: m.Reminders,
  })),
);

const projectViews = [
  ["board", Columns3],
  ["timeline", History],
  ["notes", BookOpen],
  ["reminders", Bell],
  ["experiments", FlaskConical],
  ["resources", Library],
] as const;
export function Workspace({ board }: { board: Board }) {
  const taskId = useApp((s) => s.taskId);
  const view = useApp((s) => s.view);
  const data = useApp((s) => s.data);
  const entryId = useApp((s) => s.entryId);
  const ruleId = useApp((s) => s.ruleId);
  const [dialog, show] = useState(""),
    [expanded, expand] = useState(false),
    [move, ask] = useState<Move>();
  const task = allTasks(board).find((task) => task.id === taskId);
  useLayoutEffect(() => {
    const active = document.querySelector<HTMLElement>(".tabs .activeTab");
    if (active && active.parentElement)
      active.parentElement.scrollLeft = Math.max(
        0,
        active.offsetLeft - active.parentElement.offsetLeft - 40,
      );
  }, [view]);
  function request(m: Move) {
    if (board.status !== "ACTIVE") return;
    if (m.status === m.task.status) {
      void moveTask(m).catch(ignore);
      return;
    }
    if (!transitions[m.task.status][m.status]) {
      toast.error(t("transition"));
      return;
    }
    if (
      (m.status === "IN_PROGRESS" || m.status === "DONE") &&
      m.task.waitingFor.length
    ) {
      toast.error(t("dependency"));
      return;
    }
    if (["IN_PROGRESS", "BLOCKED"].includes(m.task.status)) {
      void checkClaim(m.task)
        .then((ok) => {
          if (ok) ask(m);
          else go({ projectId: board.id, taskId: m.task.id });
        })
        .catch(() => toast.error(t("server")));
      return;
    }
    ask(m);
  }
  return (
    <>
      <section className="projectHeader">
        <div className="row">
          <ProjectMark id={board.id} />
          <h1>{board.name}</h1>
          {board.status === "ACTIVE" ? (
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t("editProject")}
              onClick={() => show("edit")}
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
          <div className="tabs row">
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
      {view === "board" ? (
        <Suspense fallback={<div className="welcome">…</div>}>
          <QuestBoard
            board={board}
            create={() => show("task")}
            request={request}
          />
        </Suspense>
      ) : view === "timeline" ? (
        <Suspense fallback={null}>
          <Timeline board={board} />
        </Suspense>
      ) : view === "experiments" ? (
        <Suspense fallback={null}>
          <Experiments key={entryId} board={board} />
        </Suspense>
      ) : view === "resources" ? (
        <Suspense fallback={null}>
          <Resources key={entryId} board={board} />
        </Suspense>
      ) : view === "notes" ? (
        <Suspense fallback={<p className="welcome">…</p>}>
          <Notes board={board} key={entryId} />
        </Suspense>
      ) : (
        <Suspense fallback={<p className="welcome">…</p>}>
          <Reminders key={ruleId} />
        </Suspense>
      )}
      {dialog === "edit" && (
        <ProjectForm project={board} close={() => show("")} />
      )}
      {dialog === "task" && <TaskForm board={board} close={() => show("")} />}
      {task && data?.detail?.id === task.id && (
        <QuestDetail
          key={task.id}
          board={board}
          task={task}
          request={request}
        />
      )}
      {move && <MoveForm move={move} close={() => ask(undefined)} />}
    </>
  );
}
