import { useState } from "react";
import { MessagesSquare, Plus } from "lucide-react";

import type { Task } from "@/domain/tasks";
import { t, stamp } from "@/locales/strings";
import { useProject } from "@/state/project";
import { DateField } from "@/ui/calendar";

import { Checklist } from "./Checklist";
import { FollowEditor, FollowActions } from "./Followups";
import { plan } from "./plan";

import "./taskPlan.css";

export default function TaskPlan({
  task,
  active,
}: {
  task: Task;
  active: boolean;
}) {
  const { detail } = useProject();
  const [adding, add] = useState(false);
  if (!detail || detail.id !== task.id) return null;
  const editable = active && task.status !== "DONE";
  return (
    <>
      {editable && (
        <div className="planField">
          <DateField
            property
            name="planOn"
            value={task.planDate}
            onChange={(v) => void plan(task, v)}
          />
          {task.planDate && (
            <DateField
              property
              name="calEnd"
              value={task.planEnd || task.planDate}
              onChange={(planEnd) =>
                void plan(task, task.planDate, { planEnd })
              }
            />
          )}
        </div>
      )}
      <Checklist
        task={task}
        items={detail.checklist ?? []}
        editable={editable}
      />
      {(editable || detail.followups?.length > 0) && (
        <section className="taskExtras">
          <div className="row">
            <MessagesSquare />
            <strong>{t("waitingList")}</strong>
            <span className="grow" />
            {editable && (
              <button className="addDetail" onClick={() => add(true)}>
                <Plus />
                {t("followAdd")}
              </button>
            )}
          </div>
          {detail.followups?.map((f) => (
            <div className="followMini" key={f.ruleId}>
              <div>
                <strong>{f.person}</strong> · {f.subject}
                <small>{stamp(f.followAt)}</small>
              </div>
              {editable && <FollowActions item={f} />}
            </div>
          ))}
          {adding && (
            <FollowEditor
              version={task.version}
              taskId={task.id}
              close={() => add(false)}
            />
          )}
        </section>
      )}
    </>
  );
}
