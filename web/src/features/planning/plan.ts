import type { PlanOrder } from "@/api/taskCommands";
import { type AgendaTask } from "@/domain/tasks";
import { call, alreadyReported } from "@/state/mutations";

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
  }).catch(alreadyReported);
}
