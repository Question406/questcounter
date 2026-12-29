import { useState } from "react";
import {
  CalendarClock,
  CalendarDays,
  CornerDownRight,
  Flag,
  GitBranch,
} from "lucide-react";
import type { AgendaSnapshot } from "@/api/snapshot";
import type { Params } from "@/api/commands";
import type { AgendaTask } from "@/domain/tasks";
import { ProjectMark } from "@/features/projects/ProjectMark";
import { day } from "@/lib/dates";
import { t, useLocale } from "@/locales/strings";
import { useApp } from "@/state/store";
import { DateMenu } from "@/ui/calendar";
import { Picker } from "@/ui/property";
import { Button } from "@/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/ui/dialog";
import { propose, unfinished } from "./carry";
import { moveRange } from "./calendarLayout";

function revision(data: AgendaSnapshot) {
  return JSON.stringify(
    data.agenda.map((x) => [x.id, x.version, x.waitingFor, x.dayOrder]),
  );
}

export function CarryReview({
  snapshot,
  latest,
  spread,
  today,
  save,
  close,
}: {
  snapshot: AgendaSnapshot;
  latest: AgendaSnapshot;
  spread: boolean;
  today: string;
  save: (plans: Params<"move_plans">["plans"]) => void;
  close: () => void;
}) {
  const locale = useLocale();
  const busy = useApp((s) => s.pending);
  const stale = revision(snapshot) !== revision(latest);
  const { agenda, projects } = snapshot;
  const tasks = unfinished(agenda, today);
  const [selected, select] = useState(
    () => new Set(spread ? tasks.map((x) => x.id) : []),
  );
  const [dates, edit] = useState(new Map<number, string>());
  const review = spread
    ? propose(agenda, today, { selected, dates })
    : undefined;
  const linked = Array.from(review?.moves.values() ?? []).filter(
    (x) => x.linked,
  );
  const invalid = Array.from(review?.moves.values() ?? []).some(
    ({ task, date }) => dates.has(task.id) && dates.get(task.id) !== date,
  );
  const plans = review
    ? Array.from(review.moves.values(), ({ task, date }) => ({
        taskId: task.id,
        expectedVersion: task.version,
        planDate: date,
      }))
    : tasks
        .filter((x) => selected.has(x.id))
        .map((task) => ({
          taskId: task.id,
          expectedVersion: task.version,
          planDate: today,
        }));
  const fmt = (date: string) =>
    day(date).toLocaleDateString(locale, {
      timeZone: "UTC",
      month: "short",
      day: "numeric",
      year: date.slice(0, 4) !== today.slice(0, 4) ? "numeric" : undefined,
    });
  const range = (start: string, end?: string) =>
    fmt(start) + (end && end !== start ? " – " + fmt(end) : "");
  function row(task: AgendaTask) {
    const id = task.id,
      project = projects.find((p) => p.id === task.projectId);
    const next = review?.moves.get(id);
    const checked = selected.has(id);
    const start = dates.get(id) ?? next?.date;
    const dateLabel = start
      ? fmt(start) +
        " · " +
        day(start).toLocaleDateString(locale, {
          weekday: "short",
          timeZone: "UTC",
        })
      : "";
    const end = spread
      ? next?.end
      : checked
        ? moveRange(task, today).planEnd || today
        : undefined;
    const parents = task.waitingFor?.map((n) => "#" + n).join(", ");
    return (
      <div className="carryRow" key={id}>
        <label>
          {next?.linked ? (
            <CornerDownRight />
          ) : (
            <input
              type="checkbox"
              aria-label={task.title}
              checked={checked}
              onChange={() => {
                const changed = new Set(selected);
                if (checked) changed.delete(id);
                else changed.add(id);
                select(changed);
              }}
            />
          )}
          <ProjectMark project={project} />
          <span className="carryItem">
            <strong>{task.title}</strong>
            <small>
              {project?.name} · #{id} · {t(task.status)}
            </small>
            <small>
              {range(task.planDate, task.planEnd)}
              {task.due && (
                <span className={task.due < (end || today) ? "carryWarn" : ""}>
                  {" "}
                  <Flag />
                  {t("due")} {fmt(task.due)}
                </span>
              )}
            </small>
            {parents && (
              <small>
                <GitBranch />
                {t("carryParents", { parents })}
              </small>
            )}
            {review?.unresolved.has(id) && (
              <small className="carryWarn">{t("carryMissing")}</small>
            )}
          </span>
        </label>
        {next && start && (
          <div className="carryDate">
            <Picker
              label="calStart"
              description={task.title + " · " + dateLabel}
              panel="datePanel"
              plain
              tall
              focus='.dayGrid [tabindex="0"]'
              trigger={
                <>
                  <CalendarDays />
                  {dateLabel}
                </>
              }
            >
              {(dismiss) => (
                <DateMenu
                  value={start}
                  today={today}
                  name="calStart"
                  required
                  onChange={(value) => {
                    edit(new Map(dates).set(id, value));
                    dismiss();
                  }}
                />
              )}
            </Picker>
            {dates.has(id) && dates.get(id) !== next.date ? (
              <small className="carryWarn">
                {t("carryMin", { date: fmt(next.earliest) })}
              </small>
            ) : (
              next.end !== next.date && (
                <small>
                  {t("calEnd")} {fmt(next.end)}
                </small>
              )
            )}
          </div>
        )}
      </div>
    );
  }
  return (
    <Dialog
      open
      onOpenChange={(value) => {
        if (!value) close();
      }}
    >
      <DialogContent className="carryDialog">
        <div>
          <DialogTitle>
            <CalendarClock />
            {t(spread ? "carrySpread" : "carryPick")}
          </DialogTitle>
          <DialogDescription>
            {t(spread ? "carryExplain" : "carrySelectHint")}
          </DialogDescription>
        </div>
        {review && (
          <div className="carryLoad" aria-label={t("carryLoad")}>
            {Array.from(review.load, ([date, count]) => (
              <span key={date} data-today={date === today}>
                <small>
                  {date === today
                    ? t("today")
                    : day(date).toLocaleDateString(locale, {
                        weekday: "short",
                        timeZone: "UTC",
                      })}
                </small>
                <strong>{count}</strong>
              </span>
            ))}
          </div>
        )}
        <div className="carryList">
          {tasks.map(row)}
          {linked.length > 0 && (
            <>
              <h3>{t("carryLinked", { count: linked.length })}</h3>
              {linked.map((x) => row(x.task))}
            </>
          )}
        </div>
        <div className="carryBottom">
          {stale || plans.length > 200 || !!review?.unresolved.size ? (
            <small role="alert" className="carryWarn">
              {t(
                stale
                  ? "conflict"
                  : plans.length > 200
                    ? "batchLimit"
                    : "carrySkip",
                { count: review?.unresolved.size ?? 0 },
              )}
            </small>
          ) : (
            <small>{t("carryKeep")}</small>
          )}
          <div>
            <Button variant="outline" onClick={close} disabled={busy}>
              {t("cancel")}
            </Button>
            <Button
              disabled={
                busy || invalid || stale || !plans.length || plans.length > 200
              }
              onClick={() => save(plans)}
            >
              {t(spread ? "carryApply" : "carryConfirm", {
                count: plans.length,
              })}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
