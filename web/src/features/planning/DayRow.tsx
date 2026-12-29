import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  ChevronRight,
  Circle,
  CircleDot,
  Ellipsis,
  GripVertical,
  ListChecks,
  Minus,
  Pin,
  Plus,
  Timer,
} from "lucide-react";

import type { ProjectLabel } from "@/features/projects/appearance";
import { ProjectName } from "@/features/projects/ProjectMark";
import type { AgendaTask } from "@/domain/tasks";
import { localDate, plus } from "@/lib/dates";
import { t, dueDate } from "@/locales/strings";
import { go } from "@/state/navigation";
import { useApp } from "@/state/store";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/dropdown-menu";

import { ActionIcon } from "./ActionIcon";
import { plan } from "./plan";

export function DayRow({
  task,
  day,
  project,
  above,
  below,
}: {
  task: AgendaTask;
  day: string;
  project?: ProjectLabel;
  above?: AgendaTask;
  below?: AgendaTask;
}) {
  const picked = task.planDate === day;
  const continuing =
    task.planDate < day && !!task.planEnd && task.planEnd >= day;
  const busy = useApp((s) => s.pending);
  const [target, hover] = useState(false);
  const pinned = !!task.dayPinned;
  const today = localDate().slice(0, 10);
  function move(up: boolean) {
    const anchor = up ? above : below;
    if (anchor?.planDate !== day) return;
    void plan(task, day, up ? { beforeId: anchor.id } : { afterId: anchor.id });
  }
  return (
    <div
      className={"dailyItem" + (target ? " dropTarget" : "")}
      onDragOver={(e) => {
        if (picked && e.dataTransfer.types.includes("application/qc-task")) {
          e.preventDefault();
          hover(true);
        }
      }}
      onDragLeave={() => hover(false)}
      onDrop={(e) => {
        e.preventDefault();
        hover(false);
        if (!picked) return;
        const id = Number(e.dataTransfer.getData("application/qc-task"));
        const other = useApp.getState().data?.agenda?.find((x) => x.id === id);
        if (other && id !== task.id && other.planDate === day) {
          const rect = e.currentTarget.getBoundingClientRect();
          void plan(other, day, {
            pinned,
            ...(e.clientY > rect.top + rect.height / 2
              ? { afterId: task.id }
              : { beforeId: task.id }),
          });
        }
      }}
    >
      {picked && (
        <span
          className="dayGrip"
          draggable
          title={t("drag")}
          onDragStart={(e) => {
            e.dataTransfer.setData("application/qc-task", String(task.id));
            e.dataTransfer.effectAllowed = "move";
          }}
        >
          <GripVertical />
        </span>
      )}
      <button
        className="openDaily"
        onClick={() => go({ projectId: task.projectId, taskId: task.id })}
        onKeyDown={(e) => {
          if (picked && e.altKey && ["ArrowUp", "ArrowDown"].includes(e.key)) {
            e.preventDefault();
            move(e.key === "ArrowUp");
          }
        }}
      >
        <span title={t(task.status)} className={"dayStatus " + task.status}>
          {task.status === "IN_PROGRESS" ? (
            <CircleDot />
          ) : task.status === "BLOCKED" ? (
            <Timer />
          ) : (
            <Circle />
          )}
        </span>
        <span className="dailyText">
          <strong>{task.title}</strong>
          <small>
            <ProjectName project={project} /> <span>·</span> #{task.id}
            {task.itemCount > 0 && (
              <>
                {" "}
                <ListChecks /> {task.itemDone}/{task.itemCount}
              </>
            )}
          </small>
        </span>
      </button>
      {task.due ? (
        <small className={task.due < today ? "late" : ""} title={t("due")}>
          <CalendarDays />
          {dueDate(task.due)}
        </small>
      ) : task.planDate && !picked ? (
        <small title={t("planOn")}>{dueDate(task.planDate)}</small>
      ) : null}
      {picked ? (
        <div className="dayActions">
          <ActionIcon
            label={pinned ? "unpinDay" : "pinDay"}
            active={pinned}
            click={() => void plan(task, day, { pinned: !pinned })}
          >
            <Pin />
          </ActionIcon>
          <ActionIcon
            label={day === today ? "planTomorrow" : "dayLater"}
            click={() => void plan(task, plus(day, 1))}
          >
            <ChevronRight />
          </ActionIcon>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="actionIcon"
                aria-label={t("dayOptions")}
                disabled={busy}
              >
                <Ellipsis />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                disabled={above?.planDate !== day}
                onSelect={() => move(true)}
              >
                <ArrowUp />
                {t("dayUp")}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={below?.planDate !== day}
                onSelect={() => move(false)}
              >
                <ArrowDown />
                {t("dayDown")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void plan(task, "")}>
                <Minus />
                {t("unplan")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : continuing ? (
        <small>
          {t("calMulti")} · {dueDate(task.planEnd!)}
        </small>
      ) : (
        <ActionIcon
          label={day === today ? "planToday" : "addPlan"}
          click={() => void plan(task, day)}
        >
          <Plus />
        </ActionIcon>
      )}
    </div>
  );
}
