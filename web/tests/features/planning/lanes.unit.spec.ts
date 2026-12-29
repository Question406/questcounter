import { expect, test } from "@playwright/test";
import { pack, moveRange, type Item } from "@/features/planning/calendarLayout";
import { calendarRange } from "@/features/planning/calendarRange";
import type { AgendaTask } from "@/domain/tasks";
test("clipping and assigning non-overlapping lanes for cross-week plans", () => {
  const dates = calendarRange("2032-02-29", "calWeek").dates;
  const range = (start: string, end: string) =>
    ({ start, end, kind: "planDate" }) as Item;
  const slots = pack(
    [
      range("2032-02-20", "2032-02-24"),
      range("2032-02-24", "2032-02-27"),
      range("2032-02-25", "2032-03-08"),
      range("2032-03-01", "2032-03-05"),
    ],
    dates,
  );
  expect(slots.map((x) => [x.column, x.width, x.row])).toEqual([
    [0, 2, 0],
    [1, 4, 1],
    [2, 5, 0],
  ]);
  const task = { planDate: "2032-02-28", planEnd: "2032-03-01" } as AgendaTask;
  expect(moveRange(task, "2032-03-14", 1)).toEqual({
    planDate: "2032-03-13",
    planEnd: "2032-03-15",
  });
  expect(moveRange(task, "2032-02-25", 0, true)).toEqual({
    planDate: "2032-02-28",
    planEnd: "",
  });
});
