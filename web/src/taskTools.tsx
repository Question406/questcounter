import { lazy, Suspense, useEffect, useState } from "react";
import { Search, Check, X, Minus, CircleDashed, GitBranch } from "lucide-react";
import { Picker, Property } from "./ui/property";
import { Choice } from "./ui/choices";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Actions, Field, ignore, Modal } from "./forms";
import { t, dueDate } from "./strings";
import { type Task, type Board, call, useApp, allTasks, go } from "./store";
const RuleForm = lazy(() =>
  import("./reminders").then((m) => ({ default: m.RuleForm })),
);
import { plus } from "./ui/calendar";

export async function checkClaim(task: Task) {
  if (!["IN_PROGRESS", "BLOCKED"].includes(task.status)) return true;
  const claimToken = localStorage.getItem("claim-" + task.id);
  if (!claimToken) return false;
  const res = await fetch("/api/call/check_claim", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Tracker": "1" },
    body: JSON.stringify({ taskId: task.id, claimToken }),
  });
  if (!res.ok) throw Error("server");
  return !!(await res.json()).valid;
}
export function useClaim(task: Task) {
  const [state, set] = useState<{ version: number; valid: boolean }>();
  useEffect(() => {
    let live = true;
    const refresh = () =>
      void checkClaim(task)
        .then((valid) => {
          if (live) set({ version: task.version, valid });
        })
        .catch(() => {
          if (live) set(undefined);
        });
    refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      live = false;
      window.removeEventListener("online", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [task.version, task.id, task.status]);
  return state?.version === task.version ? state.valid : undefined;
}
function Handoff({ task, close }: { task: Task; close: () => void }) {
  const [base] = useState(task);
  const [assignee, set] = useState(task.assignee),
    [note, write] = useState(""),
    [confirmed, confirm] = useState(false);
  const stale = base.version !== task.version;
  return (
    <Modal title={t("handoff")} close={close}>
      <form
        data-unsaved={!!note || assignee !== base.assignee}
        onSubmit={(e) => {
          e.preventDefault();
          if (!confirmed || stale) return;
          void call("handoff_task", {
            taskId: task.id,
            expectedVersion: base.version,
            assignee,
            note,
          })
            .then(close)
            .catch(ignore);
        }}
      >
        <p>
          #{base.id} · {base.title} · {base.assignee}
        </p>
        <Field label="owner">
          <Input
            required
            value={assignee}
            onChange={(e) => set(e.target.value)}
          />
        </Field>
        <Field label="handReason">
          <Textarea
            required
            value={note}
            onChange={(e) => write(e.target.value)}
          />
        </Field>
        <label className="row">
          <input
            required
            type="checkbox"
            checked={confirmed}
            onChange={(e) => confirm(e.target.checked)}
          />
          {t("confirmTransfer")}
        </label>
        {stale && <div role="alert">{t("conflict")}</div>}
        <Actions
          close={close}
          submit="handoff"
          disabled={stale || !confirmed || !note.trim()}
        />
      </form>
    </Modal>
  );
}
export function TaskTools({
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
  const { data, view } = useApp();
  const board = data!.board!;
  const linked = data!.reminders.rules.filter(
    (r) => r.spec.taskId === task.id && !r.archived,
  );
  const params = { taskId: task.id, expectedVersion: task.version };
  const locked = task.status === "BLOCKED" || task.status === "IN_PROGRESS";
  return (
    <>
      {locked && valid === false && (
        <div className="notice">
          <p>{t("claimElsewhere")}</p>
          <Button size="sm" onClick={() => open("handoff")}>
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
        {task.status !== "DONE" && (task.due || !locked || valid) && (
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
              onClick={() => void call("prioritize_task", params).catch(ignore)}
            >
              {t("prioritize_task")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                if (confirm(t("confirmCancel")))
                  void call("cancel_task", params)
                    .then(() => go(board.id, 0, view, true))
                    .catch(ignore);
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
          onClick={() => go(board.id, 0, "reminders", false, r.id)}
        >
          {r.spec.title} ·{" "}
          {r.enabled
            ? t("linked", { id: task.id, days: r.spec.beforeDays ?? 0 })
            : t("off")}
        </button>
      ))}
      {modal === "handoff" && <Handoff task={task} close={() => open("")} />}
      {modal === "rule" && (
        <Suspense fallback={null}>
          <RuleForm task={task} close={() => open("")} />
        </Suspense>
      )}
    </>
  );
}
export function DueChanges({ task, due }: { task: Task; due: string }) {
  const rules = useApp((s) => s.data!.reminders.rules);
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
export function Cancelled({ board }: { board: Board }) {
  const [open, show] = useState(false);
  const rules = useApp((s) => s.data!.reminders.rules);
  return board.cancelled.length ? (
    <>
      <Button size="sm" variant="ghost" onClick={() => show(true)}>
        {t("cancelledTasks")} · {board.cancelled.length}
      </Button>
      {open && (
        <Modal title={t("cancelledTasks")} close={() => show(false)}>
          {board.cancelled.map((item) => (
            <div key={item.id} className="row wrap">
              <span className="grow">
                #{item.id} · {item.title}
              </span>
              <Button
                size="sm"
                onClick={() =>
                  void call("restore_task", {
                    taskId: item.id,
                    expectedVersion: item.version,
                    restoreRules:
                      rules.some(
                        (r) => r.spec.taskId === item.id && r.suspended,
                      ) && confirm(t("confirmRestore")),
                  })
                    .then(() => show(false))
                    .catch(ignore)
                }
              >
                {t("restore_task")}
              </Button>
            </div>
          ))}
        </Modal>
      )}
    </>
  ) : null;
}
type TaskSelection = {
  tasks: Task[];
  ids: number[];
  set: (ids: number[]) => void;
  exclude?: number;
};

export function TaskPicker(props: TaskSelection) {
  const { tasks, ids } = props;
  const titles = new Map(tasks.map((t) => [t.id, t.title]));
  const selected = ids.map((id) => "#" + id + " " + (titles.get(id) ?? ""));
  return (
    <Picker
      label="deps"
      panel="taskPanel"
      description={selected.join(", ") || t("noSelection")}
      trigger={
        <Property
          name="deps"
          icon={<GitBranch />}
          detail={ids.length > 1 ? "+" + (ids.length - 1) : undefined}
        >
          {selected[0] ?? t("noSelection")}
        </Property>
      }
    >
      {() => <TaskOptions {...props} />}
    </Picker>
  );
}

function TaskOptions({ tasks, ids, set, exclude }: TaskSelection) {
  const [search, find] = useState(""),
    [status, filter] = useState("");
  const loops = new Set([exclude]);
  if (exclude)
    for (let previous = -1; previous !== loops.size;) {
      previous = loops.size;
      for (const task of tasks)
        if (task.prerequisites.some((id) => loops.has(id))) loops.add(task.id);
    }
  const matches = tasks.filter(
    (task) =>
      (!status || task.status === status) &&
      ("#" + task.id + " " + task.title)
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <fieldset className="taskOptions">
      <legend className="sr-only">
        {t("deps")} <span>{ids.length}</span>
      </legend>
      <div className="row taskSearch">
        <div className="search">
          <Search />
          <Input
            autoComplete="off"
            placeholder={t("taskLookup")}
            aria-label={t("taskLookup")}
            value={search}
            onChange={(e) => find(e.target.value)}
          />
        </div>
        <Choice
          name="status"
          compact
          labeled={false}
          value={status}
          onChange={filter}
          icon={<CircleDashed />}
          options={[
            { value: "", label: t("all") },
            ...Array.from(new Set(tasks.map((i) => i.status))).map((s) => ({
              value: s,
              label: t(s),
              icon: <i className={"stateDot " + s} />,
            })),
          ]}
        />
      </div>
      <div className="choices">
        {matches.map((i) => (
          <label key={i.id}>
            <input
              type="checkbox"
              disabled={loops.has(i.id)}
              checked={ids.includes(i.id)}
              onChange={(e) =>
                set(
                  e.target.checked
                    ? [...ids, i.id]
                    : ids.filter((id) => id !== i.id),
                )
              }
            />
            <span className="taskSummary">
              <span>
                <small>#{i.id}</small> {i.title}
              </span>
              {i.waitingFor.length > 0 && (
                <small>
                  {t("wait")} #{i.waitingFor.join(", #")}
                </small>
              )}
            </span>
            {loops.has(i.id) ? (
              <small>{t("cycle")}</small>
            ) : (
              <small className={"taskStatus " + i.status}>
                <i className={"stateDot " + i.status} />
                {t(i.status)}
              </small>
            )}
          </label>
        ))}
        {!matches.length && <small>{t("noMatches")}</small>}
      </div>
    </fieldset>
  );
}

export const emptyCheck = { name: "", result: "PASSED", detail: "" };
export type CheckRow = typeof emptyCheck;
export function Checks({
  items,
  set,
  stage,
}: {
  items: CheckRow[];
  set: (a: CheckRow[]) => void;
  stage: boolean;
}) {
  return (
    <>
      {items.map((v, i) => {
        const update = (patch: Partial<CheckRow>) =>
          set(items.map((item, j) => (i === j ? { ...v, ...patch } : item)));
        return (
          <div className="checkRow" key={i}>
            <Field
              label={
                !stage && i === 0 && v.result === "PASSED"
                  ? "verification"
                  : "verifyItem"
              }
            >
              <Input
                value={v.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            </Field>
            <div
              className="segments resultsChoice"
              role="group"
              aria-label={t("outcome")}
            >
              {(
                [
                  ["PASSED", Check],
                  ["FAILED", X],
                  ["NOT_RUN", Minus],
                ] as const
              )
                .filter(([k]) => stage || k !== "FAILED")
                .map(([k, Icon]) => (
                  <button
                    type="button"
                    key={k}
                    data-result={k}
                    aria-pressed={v.result === k}
                    onClick={() => update({ result: k })}
                  >
                    <Icon />
                    {t(k)}
                  </button>
                ))}
            </div>
            <div className="row">
              <Input
                aria-label={t("verifyReason")}
                placeholder={t("verifyReason")}
                value={v.detail}
                onChange={(e) => update({ detail: e.target.value })}
              />
              {items.length > 1 && (
                <button
                  type="button"
                  className="link"
                  onClick={() => set(items.filter((_, j) => i !== j))}
                >
                  {t("remove")}
                </button>
              )}
            </div>
          </div>
        );
      })}
      <button
        className="link"
        type="button"
        onClick={() => set([...items, { ...emptyCheck }])}
      >
        ＋ {t("addCheck")}
      </button>
    </>
  );
}
