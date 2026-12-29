import type { AgendaTask } from "@/domain/tasks";
import { plus, valid } from "@/lib/dates";
import { distance, moveRange } from "./calendarLayout";
import { calendarRange } from "./calendarRange";

export const endOf = (task: AgendaTask) => task.planEnd || task.planDate;
export function unfinished(agenda: AgendaTask[], today: string) {
  return agenda
    .filter(
      (task) => task.status !== "DONE" && task.planDate && endOf(task) < today,
    )
    .sort(
      (a, b) =>
        (a.due || "9999").localeCompare(b.due || "9999") ||
        b.dependents - a.dependents ||
        b.dayPinned - a.dayPinned ||
        Number(b.status === "IN_PROGRESS") -
          Number(a.status === "IN_PROGRESS") ||
        endOf(b).localeCompare(endOf(a)) ||
        a.dayOrder - b.dayOrder ||
        a.id - b.id,
    );
}

export type Proposal = {
  task: AgendaTask;
  date: string;
  end: string;
  earliest: string;
  linked: boolean;
};
export type Choice = { selected: Set<number>; dates: Map<number, string> };

// Count open cards per civil day. A multi-day card uses one slot on each day.
// Deadlines and downstream plans take priority over equalizing the daily counts.
export function propose(agenda: AgendaTask[], today: string, choice: Choice) {
  const open = agenda.filter((x) => x.status !== "DONE");
  const tasks = new Map(open.map((x) => [x.id, x]));
  const dates = calendarRange(today, "calWeek").dates.filter((d) => d >= today);
  const load = new Map(dates.map((d) => [d, 0]));
  const children = new Map<number, AgendaTask[]>();
  function add(from: string, to: string, n: number) {
    for (const d of dates)
      if (d >= from && d <= to) load.set(d, load.get(d)! + n);
  }
  for (const task of open) {
    if (task.planDate) add(task.planDate, endOf(task), 1);
    for (const id of task.waitingFor ?? []) {
      const list = children.get(id) ?? [];
      list.push(task);
      children.set(id, list);
    }
  }
  const moves = new Map<number, Proposal>();
  const unresolved = new Set<number>();
  const visiting = new Set<number>();
  const checked = new Set<number>();
  function place(task: AgendaTask): void {
    const id = task.id;
    if (checked.has(id)) return;
    if (visiting.has(id)) {
      unresolved.add(id);
      return;
    }
    visiting.add(id);
    const past = !!task.planDate && endOf(task) < today;
    let earliest = today,
      affected = false,
      missing = false;
    for (const pid of task.waitingFor ?? []) {
      const parent = tasks.get(pid);
      if (parent) place(parent);
      const moved = moves.get(pid);
      const end = moved?.end || (parent && endOf(parent));
      if (moved) affected = true;
      if (!end || end < today || unresolved.has(pid)) missing = true;
      else if (end >= earliest) earliest = plus(end, 1);
    }
    visiting.delete(id);
    checked.add(id);
    // A fixed future card only follows a moved prerequisite when they collide.
    // Never pull unscheduled work, ongoing ranges or unrelated plans into a review.
    if (
      past
        ? !choice.selected.has(id)
        : !affected || task.planDate < today || task.planDate >= earliest
    )
      return;
    if (missing || !earliest || unresolved.has(id)) {
      unresolved.add(id);
      return;
    }
    let date = earliest;
    const last = (start: string) => moveRange(task, start).planEnd || start;
    if (past) {
      const fixed = (children.get(id) ?? [])
        .map((x) => x.planDate)
        .filter((d) => d >= today)
        .sort()[0];
      let best = Infinity;
      for (const d of dates) {
        if (d < earliest) continue;
        const end = last(d);
        const occupied = dates
          .filter((day) => day >= d && day <= end)
          .map((day) => load.get(day)!);
        const score =
          (task.due && end > task.due ? 1000 * distance(task.due, end) : 0) +
          (fixed && end >= fixed ? 500 * distance(fixed, plus(end, 1)) : 0) +
          (end > dates.at(-1)! ? 20 * distance(dates.at(-1)!, end) : 0) +
          Math.max(...occupied) +
          0.3 * distance(today, d);
        if (score < best) {
          date = d;
          best = score;
        }
      }
    } else add(task.planDate, endOf(task), -1);
    const requested = choice.dates.get(id);
    if (requested && valid(requested) && requested >= earliest)
      date = requested;
    const end = last(date);
    moves.set(id, { task, date, end, earliest, linked: !past });
    add(date, end, 1);
  }
  for (const task of unfinished(open, today))
    if (choice.selected.has(task.id)) place(task);
  for (const task of open)
    if (task.planDate >= today && task.waitingFor?.length) place(task);
  return { moves, load, unresolved };
}
