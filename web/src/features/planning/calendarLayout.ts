import type { ProjectInfo } from "@/domain/projects";
import type { AgendaTask } from "@/domain/tasks";
import { day, plus } from "@/lib/dates";
import type { CalendarEvent } from "./calendarEvents";

export type Item = CalendarEvent & {
  project: ProjectInfo;
  task?: AgendaTask;
  followup?: boolean;
  start: string;
  end: string;
};
export type Slot = { item: Item; column: number; width: number; row: number };
export const distance = (start: string, end: string) =>
  (+day(end) - +day(start)) / 86400000;
export function moveRange(
  task: AgendaTask,
  date: string,
  offset = 0,
  resize = false,
) {
  const first = task.planDate;
  if (!date) return { planDate: "", planEnd: "" };
  if (resize) return { planDate: first, planEnd: date > first ? date : "" };
  const planDate = plus(date, -offset);
  const planEnd = task.planEnd
    ? plus(planDate, distance(first, task.planEnd))
    : "";
  return { planDate, planEnd };
}
export function planned(task: AgendaTask, project: ProjectInfo): Item {
  return {
    day: task.planDate,
    start: task.planDate,
    end: task.planEnd || task.planDate,
    kind: "planDate",
    project,
    projectId: project.id,
    task,
    taskId: task.id,
    title: task.title,
    status: task.status,
  };
}
export function covers(item: Item, date: string) {
  return item.start <= date && item.end >= date;
}
export function overlaps(item: Item, dates: string[]) {
  return item.start <= dates[dates.length - 1]! && item.end >= dates[0]!;
}
// Clip at week boundaries, then use the first lane free for the entire span.
// Keeping a single placement per week makes overlapping bars continuous.
export function pack(
  items: Item[],
  dates: string[],
  markersFirst = false,
): Slot[] {
  const lanes: boolean[][] = [];
  const slots: Slot[] = [];
  const priority = (e: Item) =>
    markersFirst && e.kind !== "planDate" ? 0 : e.start !== e.end ? 1 : 2;
  const rows = items
    .filter((x) => overlaps(x, dates))
    .sort(
      (a, b) =>
        priority(a) - priority(b) ||
        a.start.localeCompare(b.start) ||
        b.end.localeCompare(a.end),
    );
  for (const item of rows) {
    const column = Math.max(0, distance(dates[0]!, item.start));
    const stop = Math.min(dates.length, distance(dates[0]!, item.end) + 1);
    let row = lanes.findIndex((l) => !l.slice(column, stop).some(Boolean));
    if (row < 0) {
      row = lanes.length;
      lanes.push(Array(dates.length).fill(false));
    }
    lanes[row]!.fill(true, column, stop);
    slots.push({ item, column, width: stop - column, row });
  }
  return slots;
}
