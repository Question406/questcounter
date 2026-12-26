import { type Task } from "@/state/model";

export function owners(tasks: Task[], defaultAssignee: string) {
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
