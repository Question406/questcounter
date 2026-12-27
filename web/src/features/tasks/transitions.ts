import type { MoveDetails } from "@/api/taskCommands";
import { type Move } from "@/domain/board";
import { type Status } from "@/domain/tasks";
import { call } from "@/state/mutations";
import { type MessageKey } from "@/locales/strings";

export const transitions: Record<
  Status,
  Partial<Record<Status, MessageKey>>
> = {
  TODO: { IN_PROGRESS: "claimAction" },
  IN_PROGRESS: { DONE: "finish", BLOCKED: "block", TODO: "release" },
  BLOCKED: { IN_PROGRESS: "resume", TODO: "release" },
  DONE: { IN_PROGRESS: "reopen" },
};
export async function moveTask(move: Move, extra: MoveDetails = {}) {
  const { task, ...destination } = move;
  await call(
    "move_task",
    {
      taskId: task.id,
      projectId: task.projectId,
      version: task.version,
      ...destination,
      ...extra,
    },
    move,
  );
}
