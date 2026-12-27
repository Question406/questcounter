import { useClaim } from "./claims";
import { TaskActions } from "./TaskActions";
import { canClose, Links, Reference } from "@/shared/editing/editor";
import { lazy, Suspense, useRef, useState } from "react";
import {
  Check,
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
import { Sheet, SheetContent, SheetTitle } from "@/ui/sheet";
import { Markdown } from "@/shared/markdown/markdown";
import { Badge } from "@/ui/badge";
import { type Board, type Move, allTasks } from "@/domain/board";
import { type Log, type Task, type Status } from "@/domain/tasks";
import { useApp } from "@/state/store";
import { go } from "@/state/navigation";
import {
  t,
  stamp,
  categoryLabel,
  dueDate,
  historyNote,
} from "@/locales/strings";
import { TaskForm } from "./TaskForm";
import { MoveForm, transitions } from "./MoveForm";

const TaskPlan = lazy(() => import("@/features/planning/TaskPlan"));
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
              <TaskActions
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
