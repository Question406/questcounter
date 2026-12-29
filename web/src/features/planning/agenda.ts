import type { Project } from "@/domain/projects";
import type { AgendaTask } from "@/domain/tasks";

type Source = {
  projects: Pick<Project, "id" | "name" | "icon" | "color">[];
  agenda: AgendaTask[];
};

export function dailyAgenda(
  { projects, agenda }: Source,
  day: string,
  filter: string,
) {
  const byId = new Map(projects.map((p) => [p.id, p]));
  const byProject = (id: number) => byId.get(id);
  const needle = filter.trim().toLowerCase();
  const planned: AgendaTask[] = [];
  const overdue: AgendaTask[] = [];
  const earlier: AgendaTask[] = [];
  const forecast: AgendaTask[] = [];
  const visible: AgendaTask[] = [];
  for (const task of agenda) {
    if (task.status === "DONE") continue;
    if (
      task.planDate &&
      task.planDate <= day &&
      (task.planEnd || task.planDate) >= day
    ) {
      planned.push(task);
      continue;
    }
    // A due task takes precedence over its earlier or future plan.
    if (task.due && task.due <= day) overdue.push(task);
    else if (task.planDate && task.planDate < day) earlier.push(task);
    else if (task.planDate > day) forecast.push(task);
    if (
      !needle ||
      (
        task.title +
        " #" +
        task.id +
        " " +
        (byProject(task.projectId)?.name ?? "")
      )
        .toLowerCase()
        .includes(needle)
    )
      visible.push(task);
  }
  planned.sort(
    (a, b) =>
      Number(a.planDate !== day) - Number(b.planDate !== day) ||
      b.dayPinned - a.dayPinned ||
      a.dayOrder - b.dayOrder ||
      a.id - b.id,
  );
  visible.sort(
    (a, b) =>
      Number(b.status === "IN_PROGRESS") - Number(a.status === "IN_PROGRESS"),
  );
  return { byProject, planned, overdue, earlier, forecast, visible };
}
