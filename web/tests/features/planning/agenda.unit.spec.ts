import { expect, test } from "@playwright/test";
import type { AgendaTask } from "@/domain/tasks";
import { dailyAgenda } from "@/features/planning/agenda";

const day = "2027-02-15";
const projects = [
  { id: 1, name: "Report" },
  { id: 2, name: "Slides" },
];
function task(id: number, updates: Partial<AgendaTask> = {}): AgendaTask {
  return {
    id,
    projectId: 1,
    title: "Draft",
    status: "TODO",
    assignee: "",
    due: "",
    version: 1,
    planDate: "",
    dayPinned: 0,
    dayOrder: 0,
    itemCount: 0,
    itemDone: 0,
    dependents: 0,
    ...updates,
  };
}
const ids = (list: AgendaTask[]) => list.map((x) => x.id);

test("the daily plan keeps pin order and shows due tasks only once", () => {
  const agenda = [
    task(1, { planDate: day, due: day }),
    task(2, { planDate: day, dayPinned: 1, dayOrder: 10 }),
    task(3, { planDate: "2027-02-14", due: day }),
    task(4, { planDate: "2027-02-16", due: day }),
    task(5, { planDate: "2027-02-14" }),
    task(6, { planDate: "2027-02-16" }),
    task(7, { planDate: day, status: "DONE" }),
    task(8, { planDate: day, dayPinned: 1, dayOrder: 1 }),
  ];
  const groups = dailyAgenda({ agenda, projects }, day, "");
  expect(ids(groups.planned)).toEqual([8, 2, 1]);
  expect(ids(groups.overdue)).toEqual([3, 4]);
  expect(ids(groups.earlier)).toEqual([5]);
  expect(ids(groups.forecast)).toEqual([6]);
  expect(ids(agenda)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
});

test("the chooser matches unplanned work by project or ID and prioritizes active work", () => {
  const agenda = [
    task(1),
    task(2, { projectId: 2 }),
    task(3, { status: "IN_PROGRESS" }),
    task(4, { status: "DONE" }),
    task(5, { planDate: day }),
  ];
  const matches = (query: string) =>
    ids(dailyAgenda({ agenda, projects }, day, query).visible);
  expect(matches(" rEPOrt ")).toEqual([3, 1]);
  expect(matches("#2")).toEqual([2]);
  expect(matches("draft")).toEqual([3, 1, 2]);
});

test("a plan covering today appears once and moves to the earlier group only after its end", () => {
  const agenda = [task(1, { planDate: "2027-02-10", planEnd: day })];
  const today = dailyAgenda({ projects, agenda }, day, "");
  expect(today.planned).toEqual(agenda);
  expect(today.earlier).toHaveLength(0);
  expect(today.visible).toHaveLength(0);
  expect(dailyAgenda({ projects, agenda }, "2027-02-16", "").earlier).toEqual(
    agenda,
  );
});
