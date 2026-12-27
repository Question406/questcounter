import { useState } from "react";
import { Tag, Plus, ListPlus } from "lucide-react";
import { toast } from "sonner";

import { type Board, allTasks } from "@/domain/board";
import type { Task } from "@/domain/tasks";
import { t, categories, categoryLabel } from "@/locales/strings";
import { same } from "@/shared/editing/changes";
import { DraftBanner } from "@/shared/editing/DraftBanner";
import { Modal, Field, Actions } from "@/shared/editing/fields";
import { Merge } from "@/shared/editing/Merge";
import { useDraft } from "@/shared/editing/useDraft";
import { MarkdownInput } from "@/shared/markdown/markdown";
import { alreadyReported } from "@/state/mutations";
import { go } from "@/state/navigation";
import { useProject } from "@/state/project";
import { useDefaultAssignee } from "@/state/store";
import { useFormCommand } from "@/state/useFormCommand";
import { DateField } from "@/ui/calendar";
import { Choice } from "@/ui/choice";
import { Input } from "@/ui/input";
import { PersonInput } from "@/ui/person-input";

import { owners } from "./owners";
import { DueChanges } from "./TaskActions";
import { TaskPicker } from "./TaskPicker";

function draft(task?: Task, defaultAssignee = "") {
  return {
    title: task?.title || "",
    description: task?.description || "",
    assignee: task?.assignee ?? defaultAssignee,
    category: task?.category || "OTHER",
    due: task?.due || "",
    prerequisiteTaskIds: task?.prerequisites || [],
  };
}
export function TaskForm({
  board,
  task,
  limited = false,
  close,
}: {
  board: Board;
  task?: Task;
  limited?: boolean;
  close: () => void;
}) {
  const submit = useFormCommand();
  const defaultAssignee = useDefaultAssignee();
  const [original, remember] = useState(() => draft(task, defaultAssignee));
  const [base, setBase] = useState(task?.version),
    [values, change] = useState(original);
  const stale = task?.version !== base;
  const cloud = useDraft(
    "task:" + board.id + ":" + (task?.id ?? 0),
    original,
    values,
    change,
    base,
  );
  const field = (k: keyof Omit<typeof values, "prerequisiteTaskIds">) => ({
    value: values[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      change({ ...values, [k]: e.target.value }),
  });
  const tasks = allTasks(board).filter((i) => i.id !== task?.id);
  const detailsOnly = limited || task?.status === "IN_PROGRESS";
  const rules = useProject().reminders.rules;
  const [custom, useCustom] = useState(false);
  async function save() {
    const { prerequisiteTaskIds, ...input } = values;
    let created: number | undefined;
    if (!task)
      created = (
        await submit("create_tasks", {
          projectId: board.id,
          tasks: [{ ...input, dependsOnTaskIds: prerequisiteTaskIds }],
        })
      ).ids[0];
    else
      await submit("update_task_details", {
        projectId: board.id,
        taskId: task.id,
        expectedVersion: base ?? task.version,
        restoreRules:
          !!values.due &&
          !task.due &&
          rules.some((r) => r.spec.taskId === task.id && r.suspended) &&
          confirm(t("confirmRestore")),
        ...(detailsOnly
          ? { description: values.description, due: values.due }
          : values),
      });
    cloud.done();
    close();
    toast.success(t("saved"), {
      id: "saved",
      duration: created ? 4000 : 1400,
      action: created
        ? {
            label: t("viewTask"),
            onClick: () => go({ projectId: board.id, taskId: created }),
          }
        : undefined,
    });
  }
  const form = (
    <form
      className="taskForm"
      data-unsaved={!cloud.synced && !same(original, values)}
      onSubmit={(e) => {
        e.preventDefault();
        void save().catch(alreadyReported);
      }}
    >
      <Input
        className="editorTitle"
        autoFocus={!task}
        placeholder={t("title")}
        aria-label={t("title")}
        disabled={detailsOnly}
        required
        maxLength={300}
        {...field("title")}
      />
      <MarkdownInput
        className="taskDescription"
        aria-label={t("description")}
        placeholder={t("description")}
        rows={2}
        {...field("description")}
      />
      <DraftBanner {...cloud} />
      <div className="properties">
        {!detailsOnly && (
          <>
            <div>
              {custom ? (
                <Field label="category">
                  <Input
                    autoFocus
                    maxLength={30}
                    required
                    {...field("category")}
                  />
                </Field>
              ) : (
                <Choice
                  name="category"
                  property
                  icon={<Tag />}
                  value={values.category}
                  options={[
                    ...Array.from(
                      new Set([
                        ...categories,
                        values.category,
                        ...tasks.map((i) => i.category),
                      ]),
                    ).map((c) => ({ value: c, label: categoryLabel(c) })),
                    { value: "", label: t("otherCategory"), icon: <Plus /> },
                  ]}
                  onChange={(category) => {
                    if (!category) useCustom(true);
                    change({ ...values, category });
                  }}
                />
              )}
              {custom && (
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    useCustom(false);
                    change({ ...values, category: "OTHER" });
                  }}
                >
                  {t("reset")}
                </button>
              )}
            </div>
            <PersonInput
              property
              value={values.assignee}
              onChange={(assignee) => change({ ...values, assignee })}
              disabled={task?.status === "BLOCKED"}
              people={owners(tasks, defaultAssignee)}
            />
          </>
        )}
        <DateField
          property
          name="due"
          value={values.due}
          onChange={(due) => change({ ...values, due })}
        />
        {task && <DueChanges task={task} due={values.due} />}
        {!detailsOnly && tasks.length > 0 && (
          <TaskPicker
            tasks={tasks}
            exclude={task?.id}
            ids={values.prerequisiteTaskIds}
            set={(ids) => change({ ...values, prerequisiteTaskIds: ids })}
          />
        )}
      </div>
      {stale && task && (
        <Merge
          key={task.version}
          base={original}
          mine={values}
          latest={draft(task)}
          labels={{ assignee: "owner", prerequisiteTaskIds: "deps" }}
          apply={(v) => {
            remember(draft(task));
            setBase(task.version);
            change(v);
          }}
        />
      )}
      <Actions
        close={close}
        disabled={stale || !values.title.trim()}
        submit={task ? "save" : "create"}
      />
    </form>
  );
  return task ? (
    form
  ) : (
    <Modal icon={<ListPlus />} title={t("newTask")} close={close}>
      {form}
    </Modal>
  );
}
