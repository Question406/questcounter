import { useState } from "react";
import { CalendarRange, ArrowUpRight } from "lucide-react";
import type { AgendaTask } from "@/domain/tasks";
import type { ProjectInfo } from "@/domain/projects";
import { ProjectName } from "@/features/projects/ProjectMark";
import { plus } from "@/lib/dates";
import { t, dueDate } from "@/locales/strings";
import { Modal, Actions } from "@/shared/editing/fields";
import { go } from "@/state/navigation";
import { useApp } from "@/state/store";
import { DateField } from "@/ui/calendar";
import { distance } from "./calendarLayout";
export type SaveRange = (
  task: AgendaTask,
  range: { planDate: string; planEnd: string },
) => void;
export function ScheduleTask({
  task,
  project,
  date,
  close,
  save,
}: {
  task: AgendaTask;
  project: ProjectInfo;
  date: string;
  close: () => void;
  save: SaveRange;
}) {
  const [start, setStart] = useState(task.planDate || date);
  const [end, setEnd] = useState(task.planEnd || "");
  const busy = useApp((s) => s.pending);
  const stale = useApp(
    (s) =>
      s.data?.agenda?.find((x) => x.id === task.id)?.version !== task.version,
  );
  const invalid = !!end && end < start;
  function change(next: string) {
    if (!next) return;
    if (end) setEnd(plus(next, Math.max(0, distance(start, end))));
    setStart(next);
  }
  return (
    <Modal title={t("calSchedule")} icon={<CalendarRange />} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && !invalid && !stale)
            save(task, { planDate: start, planEnd: end === start ? "" : end });
        }}
      >
        <div className="scheduleInfo">
          <small>
            <ProjectName project={project} /> · #{task.id} · {t(task.status)}
          </small>
          <strong>{task.title}</strong>
          {task.due && (
            <small>
              {t("due")} · {dueDate(task.due)}
            </small>
          )}
        </div>
        <div className="properties">
          <DateField
            property
            required
            name="calStart"
            value={start}
            onChange={change}
          />
          <DateField
            property
            name="calEnd"
            value={end || start}
            onChange={setEnd}
          />
        </div>
        {invalid || stale ? (
          <p role="alert" className="calWarning">
            {t(stale ? "conflict" : "calBadRange")}
          </p>
        ) : (
          <small className="muted">{t("calUnscheduleHint")}</small>
        )}
        <div className="row wrap">
          <button
            type="button"
            className="link"
            onClick={() => go({ projectId: task.projectId, taskId: task.id })}
          >
            {t("viewTask")} <ArrowUpRight className="inline" />
          </button>
          <span className="grow" />
          {!!task.planDate && (
            <button
              className="link"
              type="button"
              disabled={busy || stale}
              onClick={() => save(task, { planDate: "", planEnd: "" })}
            >
              {t("calRemove")}
            </button>
          )}
        </div>
        <Actions close={close} disabled={invalid || stale || !start} />
      </form>
    </Modal>
  );
}
