import { useProject } from "@/state/project";
import { lazy, Suspense, useState } from "react";
import { Button } from "@/ui/button";

import { t, dueDate } from "@/locales/strings";
import { type Task } from "@/domain/tasks";
import { call, alreadyReported } from "@/state/mutations";
import { useApp } from "@/state/store";
import { go } from "@/state/navigation";
import { plus } from "@/lib/dates";

const Handoff = lazy(() => import("./Handoff"));
const RuleForm = lazy(() =>
  import("@/features/reminders/RuleForm").then((m) => ({
    default: m.RuleForm,
  })),
);
export function TaskActions({
  task,
  valid,
  stage,
  edit,
}: {
  task: Task;
  valid?: boolean;
  stage: () => void;
  edit: () => void;
}) {
  const [modal, open] = useState("");
  const view = useApp((s) => s.view);
  const data = useProject();
  const board = data.board;
  const linked = data.reminders.rules.filter(
    (r) => r.spec.taskId === task.id && !r.archived,
  );
  const params = { taskId: task.id, expectedVersion: task.version };
  const locked = task.status === "BLOCKED" || task.status === "IN_PROGRESS";
  const shared = data?.detail?.sharedDetails;
  return (
    <>
      {locked && valid === false && (
        <div className={shared ? "muted" : "notice"}>
          <p>{t(shared ? "sharedDetails" : "claimElsewhere")}</p>
          <Button
            size="sm"
            variant={shared ? "link" : "default"}
            onClick={() => open("handoff")}
          >
            {t("handoff")}
          </Button>
        </div>
      )}
      {locked && valid && <small>{t("claimHere")}</small>}
      <div className="row wrap">
        {task.status === "IN_PROGRESS" && valid && (
          <Button size="sm" variant="outline" onClick={stage}>
            {t("recordStage")}
          </Button>
        )}
        {task.status !== "DONE" && (task.due || !locked || valid || shared) && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => (task.due ? open("rule") : edit())}
          >
            {t(task.due ? "addRule" : "noDueAction")}
          </Button>
        )}
        {task.status === "TODO" && (
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                void call("prioritize_task", params).catch(alreadyReported)
              }
            >
              {t("prioritize_task")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                if (confirm(t("confirmCancel")))
                  void call("cancel_task", params)
                    .then(() =>
                      go({ projectId: board.id, view, replace: true }),
                    )
                    .catch(alreadyReported);
              }}
            >
              {t("cancel_task")}
            </Button>
          </>
        )}
      </div>
      {linked.map((r) => (
        <button
          key={r.id}
          className="link"
          onClick={() =>
            go({ projectId: board.id, view: "reminders", ruleId: r.id })
          }
        >
          {r.spec.title} ·{" "}
          {r.enabled
            ? t("linked", { id: task.id, days: r.spec.beforeDays ?? 0 })
            : t("off")}
        </button>
      ))}
      <Suspense fallback={null}>
        {modal === "handoff" && <Handoff task={task} close={() => open("")} />}
        {modal === "rule" && <RuleForm task={task} close={() => open("")} />}
      </Suspense>
    </>
  );
}
export function DueChanges({ task, due }: { task: Task; due: string }) {
  const rules = useProject().reminders.rules;
  const linked = rules.filter((r) => r.spec.taskId === task.id && !r.archived);
  if (!linked.length || task.due === due) return null;
  return (
    <div className="notice">
      {t("linkedChanges")}
      {linked.map((r) => (
        <div key={r.id}>
          {r.spec.title} ·{" "}
          {due
            ? dueDate(plus(due, -(r.spec.beforeDays || 0))) +
              " " +
              r.spec.localTime +
              " " +
              r.spec.timezone
            : t("off")}
        </div>
      ))}
    </div>
  );
}
