import { useDraft } from "./drafts";
import {
  useClaim,
  TaskTools,
  TaskPicker,
  DueChanges,
  Checks,
  emptyCheck,
} from "./taskTools";
import { Choice, PersonInput } from "@/ui/choices";
import { DateField } from "@/ui/calendar";
import { Merge, same, canClose, useCreate, Links, Reference } from "./editor";
import { lazy, Suspense, useRef, useState, type ReactNode } from "react";
import {
  Check,
  Tag,
  Plus,
  ListPlus,
  Link2,
  Pencil,
  ArrowRight,
  CalendarDays,
  UserRound,
  GitBranch,
  History,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/ui/dialog";
import { Sheet, SheetContent, SheetTitle } from "@/ui/sheet";
import { Input } from "@/ui/input";
import { MarkdownInput, Markdown } from "./markdown";
import { Label } from "@/ui/label";
import { Badge } from "@/ui/badge";
import {
  type Board,
  type Log,
  type Project,
  type Task,
  type Move,
  type Status,
  allTasks,
} from "@/state/model";
import { call } from "@/state/mutations";
import { useApp, useDefaultAssignee } from "@/state/store";
import { go } from "@/state/navigation";
import {
  t,
  stamp,
  categories,
  categoryLabel,
  dueDate,
  errorText,
  historyNote,
  type MessageKey,
} from "@/locales/strings";
import { QuestMark } from "./brand";
const TaskPlan = lazy(() => import("./taskPlan"));
export const ignore = () => {};
export function Modal({
  icon,
  title,
  close,
  children,
}: {
  icon?: ReactNode;
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && canClose(ref.current)) close();
      }}
    >
      <DialogContent ref={ref} aria-describedby={undefined} className="modal">
        <DialogTitle>
          {icon && <span className="modalIcon">{icon}</span>}
          {title}
        </DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}
export function Field({
  label,
  children,
}: {
  label: MessageKey;
  children: ReactNode;
}) {
  return (
    <Label className="field">
      {t(label)}
      {children}
    </Label>
  );
}
export function Actions({
  close,
  submit = "save",
  disabled = false,
}: {
  close: () => void;
  submit?: MessageKey;
  disabled?: boolean;
}) {
  const busy = useApp((s) => s.pending);
  return (
    <div className="actions">
      <Button
        type="button"
        variant="outline"
        onClick={(e) => {
          if (canClose(e.currentTarget.closest('[role="dialog"]'))) close();
        }}
      >
        {t("cancel")}
      </Button>
      <Button disabled={busy || disabled} type="submit">
        {t(submit)}
      </Button>
    </div>
  );
}
export function ProjectForm({
  project,
  close,
}: {
  project?: Project;
  close: () => void;
}) {
  const create = useCreate();
  const [original, remember] = useState(project);
  const [base, setBase] = useState(project?.version),
    [name, setName] = useState(project?.name || ""),
    [desc, setDesc] = useState(project?.description || "");
  const stale = base !== project?.version;
  const cloud = useDraft(
    "project:" + (project?.id ?? 0),
    { name: original?.name ?? "", desc: original?.description ?? "" },
    { name, desc },
    (v) => {
      setName(v.name);
      setDesc(v.desc);
    },
    base,
  );
  async function save() {
    const p = await (project ? call : create)(
      project ? "update_project" : "create_project",
      {
        projectId: project?.id,
        version: base,
        name,
        description: desc,
      },
    );
    cloud.done();
    close();
    if (!project) go(p.id);
    toast.success(t("saved"), { id: "saved", duration: 1400 });
  }
  return (
    <Modal title={t(project ? "editProject" : "newProject")} close={close}>
      <form
        data-unsaved={
          !cloud.synced &&
          (name !== (original?.name ?? "") ||
            desc !== (original?.description ?? ""))
        }
        onSubmit={(e) => {
          e.preventDefault();
          void save().catch(ignore);
        }}
      >
        {cloud.banner}
        <Field label="name">
          <Input
            required
            maxLength={200}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label="goal">
          <MarkdownInput
            rows={5}
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
          />
        </Field>
        {stale && project && (
          <Merge
            key={project.version}
            base={{
              name: original?.name || "",
              description: original?.description || "",
            }}
            mine={{ name, description: desc }}
            latest={{
              name: project.name,
              description: project.description || "",
            }}
            apply={(v) => {
              setBase(project.version);
              remember(project);
              setName(v.name);
              setDesc(v.description);
            }}
          />
        )}
        {project && (
          <button
            type="button"
            className="link archiveAction"
            disabled={
              stale ||
              name !== project.name ||
              desc !== (project.description || "")
            }
            onClick={() => {
              if (confirm(t("archiveWarn")))
                void call("project_state", {
                  projectId: project.id,
                  version: project.version,
                  status: "ARCHIVED",
                })
                  .then(close)
                  .catch(ignore);
            }}
          >
            {t("archiveProject")}
          </button>
        )}
        <Actions
          close={close}
          disabled={stale || !name.trim()}
          submit={project ? "save" : "create"}
        />
      </form>
    </Modal>
  );
}
function owners(tasks: Task[], defaultAssignee: string) {
  return [
    ...new Set(
      [...tasks]
        .sort((a, b) => b.id - a.id)
        .flatMap((task) => [task.assignee, task.plannedOwner])
        .concat(defaultAssignee)
        .filter(Boolean),
    ),
  ];
}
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
  const create = useCreate();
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
  const rules = useApp((s) => s.data!.reminders.rules);
  const [custom, useCustom] = useState(false);
  async function save() {
    const { prerequisiteTaskIds, ...input } = values;
    let created = 0;
    if (!task)
      created = (
        await create("create_tasks", {
          projectId: board.id,
          tasks: [{ ...input, dependsOnTaskIds: prerequisiteTaskIds }],
        })
      ).ids[0];
    else
      await call("update_task_details", {
        projectId: board.id,
        taskId: task.id,
        expectedVersion: base,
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
        ? { label: t("viewTask"), onClick: () => go(board.id, created) }
        : undefined,
    });
  }
  const form = (
    <form
      className="taskForm"
      data-unsaved={!cloud.synced && !same(original, values)}
      onSubmit={(e) => {
        e.preventDefault();
        void save().catch(ignore);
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
      {cloud.banner}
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
export const transitions: Record<
  Status,
  Partial<Record<Status, MessageKey>>
> = {
  TODO: { IN_PROGRESS: "claimAction" },
  IN_PROGRESS: { DONE: "finish", BLOCKED: "block", TODO: "release" },
  BLOCKED: { IN_PROGRESS: "resume", TODO: "release" },
  DONE: { IN_PROGRESS: "reopen" },
};
export async function moveTask(
  move: Move,
  extra: Record<string, unknown> = {},
) {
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
  const rules = useApp((s) => s.data!.reminders.rules);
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
export function QuestDetail({
  board,
  task,
  request,
}: {
  board: Board;
  task: Task;
  request: (m: Move) => void;
}) {
  const valid = useClaim(task),
    [stage, report] = useState(false);
  const active = board.status === "ACTIVE";
  const sheet = useRef<HTMLDivElement>(null);
  const [editing, edit] = useState(false);
  const { data, view } = useApp();
  const detail = data?.detail;
  const shared = detail?.sharedDetails && !valid;
  const tasks = allTasks(board);
  const downstream = tasks.filter((i) => i.prerequisites.includes(task.id));
  function close() {
    const from = new URLSearchParams(location.search).get("from");
    if (
      from === "today" ||
      from === "waiting" ||
      from === "health" ||
      from === "calendar" ||
      from === "weekly"
    )
      go(0, 0, from, true);
    else
      go(
        board.id,
        0,
        view,
        true,
        0,
        view === "experiments"
          ? Number(new URLSearchParams(location.search).get("entry"))
          : 0,
      );
  }
  return (
    <Sheet
      open
      onOpenChange={(v) => {
        if (!v && canClose(sheet.current)) close();
      }}
    >
      <SheetContent
        ref={sheet}
        aria-describedby={undefined}
        className="details"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          document
            .querySelector<HTMLElement>('[data-task="' + task.id + '"]')
            ?.focus({ preventScroll: true });
        }}
      >
        <div className="row">
          <SheetTitle>
            {t("task")} <span className="mono">#{task.id}</span>
          </SheetTitle>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("copy")}
            onClick={() => {
              void navigator.clipboard
                .writeText(location.href)
                .then(() => toast.success(t("copied")))
                .catch(() => toast.error(t("server")));
            }}
          >
            <Link2 />
          </Button>
        </div>
        <div className="row wrap">
          <Badge variant="secondary">{t(task.status)}</Badge>
          <span className="mono" title={task.category}>
            {categoryLabel(task.category)}
          </span>
          <span className="muted">
            {t("priority")}{" "}
            {tasks.filter(
              (i) =>
                i.category === task.category && i.sortOrder < task.sortOrder,
            ).length + 1}
          </span>
        </div>
        {editing ? (
          <TaskForm
            task={task}
            board={board}
            limited={shared}
            close={() => edit(false)}
          />
        ) : (
          <>
            <div className="row start">
              <h2 className="grow">{task.title}</h2>
              {active && task.status !== "DONE" && (valid || shared) && (
                <Button size="sm" variant="outline" onClick={() => edit(true)}>
                  <Pencil />
                  {t("editTask")}
                </Button>
              )}
            </div>
            <Markdown value={task.description} />
            <div className="row wrap muted">
              <UserRound />
              {task.assignee || t("unassigned")}
              <CalendarDays />
              {task.due ? (
                <time dateTime={task.due}>{dueDate(task.due)}</time>
              ) : (
                "—"
              )}
            </div>
            <div className="row wrap">
              {active &&
                valid &&
                Object.entries(transitions[task.status]).map(
                  ([status, label], i) => (
                    <Button
                      key={status}
                      size="sm"
                      variant={i ? "outline" : "default"}
                      onClick={() =>
                        request({
                          task,
                          status: status as Status,
                          boardVersion: board.boardVersion,
                        })
                      }
                    >
                      {t(label)}
                      <ArrowRight />
                    </Button>
                  ),
                )}
            </div>
            {task.plannedOwner && (
              <small>
                {t("planned")} · {task.plannedOwner}
              </small>
            )}
            {task.status === "TODO" && <small>{t("orderHint")}</small>}
            {active && (
              <TaskTools
                task={task}
                valid={valid}
                stage={() => report(true)}
                edit={() => edit(true)}
              />
            )}
            {stage && (
              <MoveForm
                stage
                move={{
                  task,
                  status: task.status,
                  boardVersion: board.boardVersion,
                }}
                close={() => report(false)}
              />
            )}
          </>
        )}
        {!editing && (
          <Suspense fallback={null}>
            <TaskPlan task={task} active={active} />
          </Suspense>
        )}
        <h3>
          <GitBranch />
          {t("deps")}
        </h3>
        {task.prerequisites.length ? (
          task.prerequisites.map((id) => (
            <button
              className="row link"
              key={id}
              onClick={() => go(board.id, id, view)}
            >
              #{id} {tasks.find((i) => i.id === id)?.title}
              {!task.waitingFor.includes(id) && <Check />}
            </button>
          ))
        ) : (
          <p className="muted">—</p>
        )}
        {downstream.length > 0 && (
          <>
            <h3>
              <GitBranch />
              {t("downstream")}
            </h3>
            {downstream.map((i) => (
              <button
                className="row link"
                key={i.id}
                onClick={() => go(board.id, i.id, view)}
              >
                #{i.id} {i.title} · {t(i.status)}
              </button>
            ))}
          </>
        )}
        {!!detail?.blocks.length && (
          <>
            <h3>
              <TriangleAlert />
              {t("blockLog")}
            </h3>
            {detail.blocks.map((b) => (
              <article key={b.id}>
                <small>{stamp(b.blockedAt)}</small>
                <Markdown value={b.detail} />
                {b.reviewDate && (
                  <div>
                    {t("reviewDate")} · {dueDate(b.reviewDate)}
                  </div>
                )}
                {b.blocking.map((x) => " #" + x.blockingTaskId)}
              </article>
            ))}
          </>
        )}
        <h3>
          <ShieldCheck />
          {t("proof")}
        </h3>
        {detail?.evidence.length ? (
          detail.evidence.map((e) => (
            <article key={e.id}>
              <small>
                {t(e.stage === "implementation" ? "checkpoint" : "finish")} ·{" "}
                {stamp(e.completedAt)}
              </small>
              <Markdown value={e.summary} />
              {e.verificationResults.map((v, i) => (
                <p key={i}>
                  {t(v.result)} · {v.name} {v.detail}
                </p>
              ))}
              <pre>
                <Links value={e.changedFiles} />
              </pre>
              <Reference value={e.commitRef} />
            </article>
          ))
        ) : (
          <p className="muted">—</p>
        )}
        {detail?.acceptance.map((e) => (
          <pre key={e.id}>{e.payload}</pre>
        ))}
        <QuestLog entries={detail?.history ?? []} />
      </SheetContent>
    </Sheet>
  );
}

function QuestLog({ entries }: { entries: Log[] }) {
  return (
    <>
      <h3>
        <History />
        {t("history")}
      </h3>
      <div>
        {entries
          .slice()
          .reverse()
          .map((h) => (
            <div className="history" key={h.id}>
              <div className="row wrap">
                <b>
                  {h.fromStatus && h.fromStatus !== h.toStatus
                    ? t(h.fromStatus) + " → "
                    : ""}
                  {t(h.toStatus)}
                </b>
                <small>{stamp(h.createdAt)}</small>
              </div>
              <pre>{historyNote(h.note)}</pre>
            </div>
          ))}
      </div>
    </>
  );
}
