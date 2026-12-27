import type { Project } from "@/domain/projects";
import type { AgendaTask } from "@/domain/tasks";

type Source = {
  projects: Pick<Project, "id" | "name">[];
  agenda: AgendaTask[];
};

export function dailyAgenda(
  { projects, agenda }: Source,
  day: string,
  filter: string,
) {
  const names = new Map(projects.map(({ id, name }) => [id, name]));
  const byProject = (id: number) => names.get(id) ?? "";
  const needle = filter.trim().toLowerCase();
  const planned: AgendaTask[] = [];
  const overdue: AgendaTask[] = [];
  const earlier: AgendaTask[] = [];
  const forecast: AgendaTask[] = [];
  const visible: AgendaTask[] = [];
  for (const task of agenda) {
    if (task.status === "DONE") continue;
    if (task.planDate === day) {
      planned.push(task);
      continue;
    }
    // A due task takes precedence over its earlier or future plan.
    if (task.due && task.due <= day) overdue.push(task);
    else if (task.planDate && task.planDate < day) earlier.push(task);
    else if (task.planDate > day) forecast.push(task);
    if (
      !needle ||
      (task.title + " #" + task.id + " " + byProject(task.projectId))
        .toLowerCase()
        .includes(needle)
    )
      visible.push(task);
  }
  planned.sort(
    (a, b) =>
      b.dayPinned - a.dayPinned || a.dayOrder - b.dayOrder || a.id - b.id,
  );
  visible.sort(
    (a, b) =>
      Number(b.status === "IN_PROGRESS") - Number(a.status === "IN_PROGRESS"),
  );
  return { byProject, planned, overdue, earlier, forecast, visible };
}
