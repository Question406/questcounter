import { type CSSProperties, createContext, useContext } from "react";
import {
  CheckSquare2,
  Square,
  SquareDot,
  SquarePause,
  CalendarPlus,
  GripVertical,
  Flag,
} from "lucide-react";
import type { AgendaTask } from "@/domain/tasks";
import { resolveMark } from "@/features/projects/appearance";
import { ProjectMark, ProjectName } from "@/features/projects/ProjectMark";
import { day } from "@/lib/dates";
import { t, useLocale, dueDate } from "@/locales/strings";
import { kinds, openEvent, eventTime } from "./calendarEvents";
import { distance, type Item } from "./calendarLayout";
import type { StartDrag } from "./useCalendarDrag";

export type CalendarActions = {
  today: string;
  choose?: () => void;
  drag: StartDrag;
  edit: (task: AgendaTask) => void;
  add: (date: string) => void;
  select: (date: string) => void;
  highlight: (date: string) => boolean;
};
export const CalendarContext = createContext<CalendarActions | null>(null);
export const useCalendar = () => useContext(CalendarContext)!;
export function shortDate(date: string, locale: string) {
  return day(date).toLocaleDateString(locale, {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  });
}
const statusIcons = {
  DONE: CheckSquare2,
  TODO: Square,
  IN_PROGRESS: SquareDot,
  BLOCKED: SquarePause,
};
type Style = "pool" | "daily" | "span" | "compact" | "list";
export function CalendarCard({
  item,
  form,
  style,
  resize = false,
}: {
  item: Item;
  form: Style;
  style?: CSSProperties;
  resize?: boolean;
}) {
  const { today, edit, drag } = useCalendar();
  const locale = useLocale();
  const { task, project, title, kind, start, end } = item;
  const plan = kind === "planDate";
  const editable = plan && task && task.status !== "DONE";
  const pool = form === "pool",
    compact = form === "compact";
  const [kindLabel, Marker] = kinds[kind];
  const label = item.followup ? "calFollow" : kindLabel;
  const Icon = plan && task ? statusIcons[task.status] : Marker;
  const date = pool ? task?.due : kind === "due" ? start : undefined;
  const late =
    date && date < today && item.status !== "DONE"
      ? t("calLate", { count: distance(date, today) })
      : "";
  const time = eventTime(item, locale);
  const range =
    start && end !== start
      ? shortDate(start, locale) + " – " + shortDate(end, locale)
      : "";
  const summary = [
    project.name,
    title,
    plan && task ? t(task.status) : t(label),
    range ||
      (start
        ? dueDate(start)
        : date
          ? t("due") + " " + dueDate(date)
          : t("calPool")),
    time,
    late,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div
      className={"calCard cal-" + form + (plan ? "" : " calNotice")}
      data-kind={kind}
      data-status={item.status}
      data-task={task?.id}
      style={{ ...style, "--ink": resolveMark(project).color } as CSSProperties}
    >
      <button
        type="button"
        className="calBody"
        title={summary}
        aria-label={summary}
        data-movable={!!editable}
        onPointerDown={(e) => {
          if (editable) drag(e, task);
        }}
        onClick={() => {
          if (editable) edit(task);
          else openEvent(item);
        }}
      >
        {pool && <GripVertical className="calGrip" />}
        {!plan && !compact && (
          <span className="calKind">
            <Icon />
            {t(label)}
            {time && " · " + time}
            {late && " · " + late}
          </span>
        )}
        <span className="calText">
          {compact ? (
            <>
              <ProjectMark project={project} compact />
              {!plan && <Icon />}
            </>
          ) : (
            plan && !pool && <Icon />
          )}
          <b>
            {compact && time ? time + " " : ""}
            {title}
          </b>
        </span>
        {!compact && (
          <span className="calSource">
            <ProjectName project={project} />
          </span>
        )}
        {pool && date && (
          <span className={late ? "calWarning" : "calDue"}>
            <Flag />
            {shortDate(date, locale)}
            {late && " · " + late}
          </span>
        )}
        {pool && <CalendarPlus className="calPlus" />}
        {range && !compact && (
          <small>
            {form === "span"
              ? t("calLength", { count: distance(start, end) + 1 })
              : range}
          </small>
        )}
      </button>
      {resize && editable && (
        <button
          type="button"
          className="calResize"
          aria-label={t("calResize")}
          title={t("calResize")}
          onPointerDown={(e) => drag(e, task, true)}
          onClick={() => edit(task)}
        />
      )}
    </div>
  );
}
