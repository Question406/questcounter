import type { Board, Filters, Columns, Move } from "@/domain/board";
import { statuses, type Task } from "@/domain/tasks";

type BoardOrder = Pick<Board, "id" | "boardVersion" | "columns">;

function projectMove(b: BoardOrder, m?: Move) {
  if (!m || m.task.projectId !== b.id || m.boardVersion !== b.boardVersion)
    return b.columns;
  const out = { ...b.columns },
    from = m.task.status;
  out[from] = out[from].filter((i) => i.id !== m.task.id);
  const target = out[m.status].slice();
  const i = target.findIndex((i) => i.id === (m.beforeId || m.afterId));
  target.splice(i < 0 ? target.length : i + (m.afterId ? 1 : 0), 0, {
    ...m.task,
    status: m.status,
  });
  out[m.status] = target;
  return out;
}
function sortCards(list: Task[], sort: string) {
  list.sort((a, b) => {
    if (sort === "priority") return a.sortOrder - b.sortOrder;
    if (sort === "recent") return b.id - a.id;
    if (sort === "title")
      return a.title.localeCompare(b.title, undefined, { numeric: true });
    const key = sort === "due" ? "due" : "planDate";
    return (a[key] || "~") < (b[key] || "~")
      ? -1
      : (a[key] || "~") > (b[key] || "~")
        ? 1
        : 0;
  });
}
export function viewName(board: Board, f: Filters) {
  return board.views.find((v) =>
    Object.entries(JSON.parse(v.filter)).every(
      ([key, value]) => (value || "") === (f[key as keyof Filters] || ""),
    ),
  )?.name;
}

// Build a projection for display while keeping the server's order intact.
export function visibleColumns(
  board: BoardOrder,
  f: Filters,
  optimistic?: Move,
): Columns {
  const all = projectMove(board, optimistic),
    term = f.search.trim().toLowerCase();
  const result = {} as Columns;
  for (const lane of statuses)
    result[lane] = all[lane].filter(
      (i) =>
        (!f.status || i.status === f.status) &&
        (!f.category || i.category === f.category) &&
        (!f.owner || (i.assignee || "~") === f.owner) &&
        (!term ||
          i.title.toLowerCase().includes(term) ||
          (f.body && i.description?.toLowerCase().includes(term)) ||
          ("#" + i.id).includes(term)),
    );
  if (f.sort) for (const lane of statuses) sortCards(result[lane], f.sort);
  return result;
}
