import type { MoveDetails } from "@/api/taskCommands";
import { useProject } from "@/state/project";
import { TaskPicker } from "./TaskPicker";
import { Checks, emptyCheck } from "./Checks";
import { Choice, PersonInput } from "@/ui/choices";
import { DateField } from "@/ui/calendar";
import { same } from "@/shared/editing/editor";
import { useState } from "react";
import { GitBranch } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { MarkdownInput } from "@/shared/markdown/markdown";
import { type Move, allTasks } from "@/domain/board";
import { type Status } from "@/domain/tasks";
import { call } from "@/state/mutations";
import { useApp, useDefaultAssignee } from "@/state/store";
import { t, errorText, type MessageKey } from "@/locales/strings";
import { QuestMark } from "@/ui/brand";
import { Modal, Field, Actions } from "@/shared/editing/fields";
import { owners } from "./owners";

export const transitions: Record<
  Status,
  Partial<Record<Status, MessageKey>>
> = {
  TODO: { IN_PROGRESS: "claimAction" },
  IN_PROGRESS: { DONE: "finish", BLOCKED: "block", TODO: "release" },
  BLOCKED: { IN_PROGRESS: "resume", TODO: "release" },
  DONE: { IN_PROGRESS: "reopen" },
};
export async function moveTask(move: Move, extra: MoveDetails = {}) {
  const { task, ...destination } = move;
  await call(
    "move_task",
    {
      taskId: task.id,
      projectId: task.projectId,
      version: task.version,
      ...destination,
      ...extra,
    },
    move,
  );
}
export function MoveForm({
  move,
  close,
  stage = false,
}: {
  move: Move;
  close: () => void;
  stage?: boolean;
}) {
  const defaultAssignee = useDefaultAssignee();
  const { task, status } = move,
    [reason, setReason] = useState(""),
    initialPerson = task.assignee || task.plannedOwner || defaultAssignee,
    [person, setPerson] = useState(initialPerson),
    [summary, setSummary] = useState(""),
    [checks, setChecks] = useState([{ ...emptyCheck }]),
    [reasonType, setType] = useState("OTHER"),
    [blockers, setBlockers] = useState<number[]>([]),
    [reviewDate, review] = useState(""),
    [files, changes] = useState(""),
    [link, setLink] = useState("");
  const current = useApp((s) => s.data?.board);
  const [baseline, setBaseline] = useState(move);
  const latest = current && allTasks(current).find((i) => i.id === task.id);
  const stale =
    baseline.task.version !== latest?.version ||
    baseline.boardVersion !== current?.boardVersion;
  const [error, setError] = useState("");
  const action = stage ? "recordStage" : transitions[task.status][status]!;
  const rules = useProject().reminders.rules;
  const proof = stage || status === "DONE";
  async function submit() {
    if (proof && (!summary.trim() || !checks[0].name.trim()))
      return setError("evidence");
    if (status === "BLOCKED" && !reason.trim()) return setError("reason");
    if (action === "claimAction" || action === "reopen") {
      if (!person.trim()) return setError("invalid_text");
    }
    if (
      proof &&
      checks.some(
        (c) => !c.name.trim() || (c.result === "NOT_RUN" && !c.detail.trim()),
      )
    )
      return setError("missingCheck");
    if (reasonType === "DEPENDENCY" && !blockers.length)
      return setError("dependency");
    if (
      action === "claimAction" &&
      task.plannedOwner &&
      task.plannedOwner !== person &&
      !confirm(t("differentOwner"))
    )
      return;
    if (stage) {
      await call("report_implementation", {
        taskId: task.id,
        expectedVersion: baseline.task.version,
        summary,
        changedFiles: files,
        commitRef: link,
        verificationResults: checks,
      });
      close();
      return;
    }
    await moveTask(baseline, {
      restoreRules:
        task.status === "DONE" &&
        rules.some((r) => r.spec.taskId === task.id && r.suspended) &&
        confirm(t("confirmRestore")),
      reasonType,
      blockingTaskIds: reasonType === "DEPENDENCY" ? blockers : [],
      reviewDate,
      changedFiles: files,
      assignee: person,
      detail: reason,
      summary,
      verificationResults: checks,
      commitRef: link,
    });
    if (status === "DONE") {
      toast(t("questComplete", { id: task.id }), {
        description: task.title,
        icon: <QuestMark size={32} />,
        className: "quest-complete",
        duration: 2600,
      });
    }
    close();
  }
  return (
    <Modal title={t(action)} close={close}>
      <div className="muted">
        #{task.id} · {task.title}
      </div>
      <form
        data-unsaved={
          !!(
            reason ||
            summary ||
            !same(checks, [emptyCheck]) ||
            reviewDate ||
            files ||
            blockers.length ||
            reasonType !== "OTHER" ||
            link ||
            person !== initialPerson
          )
        }
        onSubmit={(e) => {
          e.preventDefault();
          void submit().catch((e) => setError(e.message));
        }}
      >
        {(action === "claimAction" || action === "reopen") && (
          <PersonInput
            value={person}
            onChange={setPerson}
            people={owners(current ? allTasks(current) : [], defaultAssignee)}
          />
        )}
        {status === "TODO" && (
          <p className="notice">
            {t("releaseHint")}{" "}
            {task.plannedOwner || defaultAssignee || t("unassigned")}
          </p>
        )}
        {status === "BLOCKED" && (
          <>
            <div className="pair">
              <Choice
                name="blockType"
                value={reasonType}
                onChange={setType}
                icon={<GitBranch />}
                options={[
                  { value: "OTHER", label: t("OTHER") },
                  { value: "EXTERNAL", label: t("externalBlock") },
                  { value: "DEPENDENCY", label: t("taskBlock") },
                ]}
              />
              <DateField
                name="reviewDate"
                value={reviewDate}
                onChange={review}
              />
            </div>
            {reasonType === "DEPENDENCY" && current && (
              <TaskPicker
                tasks={allTasks(current).filter(
                  (i) => i.id !== task.id && i.status !== "DONE",
                )}
                ids={blockers}
                set={setBlockers}
                exclude={task.id}
              />
            )}
          </>
        )}
        {status === "BLOCKED" && (
          <Field label="reasonLabel">
            <MarkdownInput
              placeholder={t("reason")}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        )}
        {proof && (
          <>
            <Field label="summary">
              <MarkdownInput
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
              />
            </Field>
            <Checks items={checks} set={setChecks} stage={stage} />
            <Field label="changeList">
              <Input value={files} onChange={(e) => changes(e.target.value)} />
            </Field>
            <Field label="link">
              <Input value={link} onChange={(e) => setLink(e.target.value)} />
            </Field>
          </>
        )}
        {error && !stale && (
          <div className="notice" role="alert">
            {errorText(error)}
          </div>
        )}
        {stale && latest && current && (
          <div className="notice">
            {t("conflict")}
            <pre>
              {latest.title} · {t(latest.status)}
              {"\n"}
              {latest.description}
            </pre>
            {task.status === latest.status && (
              <Button
                type="button"
                onClick={() => {
                  setBaseline({
                    ...move,
                    task: latest,
                    boardVersion: current.boardVersion,
                  });
                  setError("");
                }}
              >
                {t("useDraft")}
              </Button>
            )}
          </div>
        )}
        <Actions close={close} submit={action} disabled={stale} />
      </form>
    </Modal>
  );
}
