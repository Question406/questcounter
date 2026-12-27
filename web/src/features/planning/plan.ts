import type { PlanOrder } from "@/api/taskCommands";
import { type AgendaTask } from "@/domain/tasks";
import { call } from "@/state/mutations";
import { ignore } from "@/shared/editing/fields";

export function plan(
  task: Pick<AgendaTask, "id" | "version">,
  planDate: string,
  order: PlanOrder = {},
) {
  return call("plan_task", {
    taskId: task.id,
    expectedVersion: task.version,
    planDate,
    ...order,
  }).catch(ignore);
}
