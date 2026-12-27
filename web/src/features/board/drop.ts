import type { Columns, Move } from "@/domain/board";
import { statuses, type Task } from "@/domain/tasks";

export type Pickup = { task: Task; columns: Columns; version: number };
export function destination(over: string | number, columns: Columns) {
  return statuses.find(
    (s) => s === over || columns[s].some((item) => item.id === over),
  );
}

// Anchors refer to the visible neighbors at pickup time. The server preserves
// hidden tasks when it applies the move to the complete column.
export function dropMove(
  { task, version, columns }: Pickup,
  current: number,
  over: string | number,
  below: boolean,
  sorted: boolean,
): Move | "conflict" | "viewSorted" | undefined {
  if (task.id === over) return;
  if (version !== current) return "conflict";
  const status = destination(over, columns);
  if (!status) return;
  if (sorted && status === task.status) return "viewSorted";
  const move: Move = { task, status, boardVersion: version };
  const list = columns[status];
  if (typeof over !== "number") return move;
  const there = list.findIndex((item) => item.id === over);
  if (there < 0) return move;
  const here = list.findIndex((item) => item.id === task.id);
  const after = here >= 0 ? here < there : below;
  return {
    ...move,
    ...(after ? { afterId: over } : { beforeId: over }),
  };
}
