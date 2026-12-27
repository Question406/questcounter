import { lazy, Suspense, useState } from "react";

import { allTasks } from "@/domain/board";
import { ProjectForm } from "@/features/projects/ProjectForm";
import { MoveForm } from "@/features/tasks/MoveForm";
import { QuestDetail } from "@/features/tasks/QuestDetail";
import { TaskForm } from "@/features/tasks/TaskForm";
import { useTaskMove } from "@/features/tasks/useTaskMove";
import { useProject } from "@/state/project";
import { useApp } from "@/state/store";

import { ProjectHeader } from "./ProjectHeader";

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

export function Workspace() {
  const { board, detail } = useProject();
  const taskId = useApp((s) => s.taskId);
  const view = useApp((s) => s.view);
  const entryId = useApp((s) => s.entryId);
  const ruleId = useApp((s) => s.ruleId);
  const [dialog, show] = useState<"edit" | "task" | "">("");
  const { move, request, dismiss } = useTaskMove(board);
  const task = allTasks(board).find((task) => task.id === taskId);
  function page() {
    switch (view) {
      case "timeline":
        return <Timeline board={board} />;
      case "experiments":
        return <Experiments key={entryId} board={board} />;
      case "resources":
        return <Resources key={entryId} board={board} />;
      case "notes":
        return <Notes key={entryId} board={board} />;
      case "reminders":
        return <Reminders key={ruleId} />;
      default:
        return (
          <QuestBoard
            board={board}
            create={() => show("task")}
            request={request}
          />
        );
    }
  }
  return (
    <>
      <ProjectHeader edit={() => show("edit")} />
      <Suspense
        fallback={
          view === "board" || view === "notes" || view === "reminders" ? (
            <div className="welcome">…</div>
          ) : null
        }
      >
        {page()}
      </Suspense>
      {dialog === "edit" && (
        <ProjectForm project={board} close={() => show("")} />
      )}
      {dialog === "task" && <TaskForm board={board} close={() => show("")} />}
      {task && detail?.id === task.id && (
        <QuestDetail
          key={task.id}
          board={board}
          task={task}
          request={request}
        />
      )}
      {move && <MoveForm move={move} close={dismiss} />}
    </>
  );
}
