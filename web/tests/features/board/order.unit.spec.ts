import { test, expect } from "@playwright/test";
import type { Columns, Filters } from "@/domain/board";
import type { Task } from "@/domain/tasks";
import { visibleColumns } from "@/features/board/columns";
import { dropMove } from "@/features/board/drop";

function card(id: number, name: string): Task {
  return {
    id,
    projectId: 1,
    title: name,
    description: "",
    category: "DOC",
    assignee: "",
    status: "TODO",
    plannedOwner: "",
    planDate: "",
    due: "",
    dayPinned: 0,
    dayOrder: 0,
    itemCount: 0,
    itemDone: 0,
    blockedReason: "",
    version: 1,
    sortOrder: id,
    waitingFor: [],
    prerequisites: [],
  };
}
const task = card(1, "Report 10");
const columns: Columns = {
  TODO: [task, card(2, "Notes"), card(3, "Report 2")],
  BLOCKED: [],
  IN_PROGRESS: [{ ...card(4, "Report 1"), status: "IN_PROGRESS" }],
  DONE: [],
};
const board = { id: 1, boardVersion: 2, columns };
const filter: Filters = {
  search: "report",
  category: "",
  owner: "",
  status: "",
};

test("sorting and optimistic moves leave the full board untouched", () => {
  const sorted = visibleColumns(board, { ...filter, sort: "title" });
  expect(sorted.TODO.map((i) => i.id)).toEqual([3, 1]);
  const move = {
    task,
    boardVersion: 2,
    status: "IN_PROGRESS" as const,
    beforeId: 4,
  };
  expect(
    visibleColumns(board, filter, move).IN_PROGRESS.map((i) => i.id),
  ).toEqual([1, 4]);
  expect(
    visibleColumns({ ...board, boardVersion: 3 }, filter, move).IN_PROGRESS.map(
      (i) => i.id,
    ),
  ).toEqual([4]);
  expect(columns.TODO.map((i) => i.id)).toEqual([1, 2, 3]);
  expect(task.status).toBe("TODO");
});
test("filtered drops anchor to visible cards and reject stale or sorted reorders", () => {
  const pickup = { task, columns: visibleColumns(board, filter), version: 2 };
  expect(dropMove(pickup, 2, 3, false, false)).toMatchObject({
    afterId: 3,
    status: "TODO",
  });
  expect(dropMove(pickup, 2, 4, false, false)).toMatchObject({
    beforeId: 4,
    status: "IN_PROGRESS",
  });
  expect(dropMove(pickup, 2, 4, true, true)).toMatchObject({ afterId: 4 });
  expect(dropMove(pickup, 2, "BLOCKED", true, false)).toEqual({
    task,
    boardVersion: 2,
    status: "BLOCKED",
  });
  expect(dropMove(pickup, 2, 3, true, true)).toBe("viewSorted");
  expect(dropMove(pickup, 3, 3, true, false)).toBe("conflict");
  expect(dropMove(pickup, 2, 2, false, false)).toBeUndefined();
});
