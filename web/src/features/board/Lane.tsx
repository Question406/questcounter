import { useProject } from "@/state/project";
import { useSelectCard } from "./Selection";
import {
  Plus,
  CalendarDays,
  Link2,
  GripVertical,
  UserRound,
  ListChecks,
} from "lucide-react";
import { KanbanColumn, KanbanItem } from "@/ui/kanban";
import { Button } from "@/ui/button";
import { type Status, type Task } from "@/domain/tasks";
import { useApp } from "@/state/store";
import { go } from "@/state/navigation";
import { t, categoryLabel, dueDate } from "@/locales/strings";
import { statusIcons } from "@/ui/statusIcons";

export function Face({ task }: { task: Task }) {
  const next = useApp(
    (s) =>
      task.status === "TODO" &&
      !task.waitingFor.length &&
      !s.data?.board?.columns.TODO.some(
        (other) =>
          other.category === task.category &&
          !other.waitingFor.length &&
          other.sortOrder < task.sortOrder &&
          (!other.plannedOwner || other.plannedOwner === task.plannedOwner),
      ),
  );
  const prefs = useApp((s) => s.prefs);
  return (
    <>
      <div className="row">
        <GripVertical className="grip" />
        <span className="mono">#{task.id}</span>
        <span className="grow" />
        <span className="tag" title={task.category}>
          {categoryLabel(task.category)}
        </span>
      </div>
      {next && (
        <small className="claimFlag" title={t("orderHint")}>
          {t("nextClaim")} {task.plannedOwner}
        </small>
      )}
      <div className="card-title">{task.title}</div>
      {(task.itemCount > 0 || task.planDate) && (
        <div className="row muted">
          {task.itemCount > 0 && (
            <span className="row" title={t("sublist")}>
              <ListChecks /> {task.itemDone}/{task.itemCount}
            </span>
          )}
          {task.planDate && (
            <small>
              {t("planOn")} · {dueDate(task.planDate)}
            </small>
          )}
        </div>
      )}
      {task.waitingFor.length > 0 && (
        <div className="row wait">
          <Link2 />
          {t("wait")} {task.waitingFor.map((id) => "#" + id).join(", ")}
        </div>
      )}
      {prefs.reasonLabel && task.blockedReason && (
        <div className="blocked">{task.blockedReason}</div>
      )}
      {(prefs.owner || (prefs.due && task.due)) && (
        <div className="meta row">
          {prefs.owner && (
            <>
              {task.assignee ? (
                <span className="avatar">{Array.from(task.assignee)[0]}</span>
              ) : (
                <UserRound />
              )}
              <span className="truncate">
                {task.assignee || t("unassigned")}
              </span>
            </>
          )}
          <span className="grow" />
          {prefs.due && task.due && (
            <>
              <CalendarDays />
              <time dateTime={task.due}>{dueDate(task.due)}</time>
            </>
          )}
        </div>
      )}
    </>
  );
}
function QuestCard({ task }: { task: Task }) {
  const { selecting, toggle, mark, checked } = useSelectCard(task);
  if (selecting)
    return (
      <button
        type="button"
        className="ticket picking"
        data-task={task.id}
        role="checkbox"
        aria-label={"#" + task.id + " " + task.title}
        aria-checked={checked}
        aria-disabled={task.status === "DONE"}
        onClick={toggle}
      >
        {mark}
        <Face task={task} />
      </button>
    );
  return (
    <KanbanItem
      value={task.id}
      asHandle
      data-task={task.id}
      aria-label={t("drag") + " #" + task.id}
      title={t("keys")}
      className="ticket"
      onClick={() => go({ projectId: task.projectId, taskId: task.id })}
    >
      <Face task={task} />
      <button
        className="sr-only focus:not-sr-only"
        onKeyDown={(e) => e.stopPropagation()}
        aria-label={t("task") + " #" + task.id}
      >
        {t("task")}
      </button>
    </KanbanItem>
  );
}
export function Lane({
  lane,
  items,
  hover,
  create,
}: {
  lane: Status;
  items: Task[];
  hover: boolean;
  create: () => void;
}) {
  const Icon = statusIcons[lane];
  const board = useProject().board;
  const hidden = board.columns[lane].length - items.length;
  return (
    <KanbanColumn
      data-lane={lane}
      value={lane}
      className={"lane " + (hover ? "hovering" : "")}
    >
      <div className="laneHeader row">
        <Icon className={lane} />
        <b>{t(lane)}</b>
        <span className="count">{items.length}</span>
        <span className="grow" />
        {hidden > 0 && <small>{t("hiddenCount", { count: hidden })}</small>}
        {board.status === "ACTIVE" && lane === "TODO" && (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={t("newTask")}
            onClick={create}
          >
            <Plus />
          </Button>
        )}
      </div>
      <div className="pile">
        {items.map((task) => (
          <QuestCard key={task.id} task={task} />
        ))}
        {!items.length && (
          <div className="emptyLane">
            {t(hover ? "drop" : hidden ? "noMatches" : "emptyLane")}
          </div>
        )}
      </div>
    </KanbanColumn>
  );
}
