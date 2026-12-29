import { expect, test } from "@playwright/test";
import type { AgendaTask } from "@/domain/tasks";
import { dailyAgenda } from "@/features/planning/agenda";

import { unfinished, propose } from "@/features/planning/carry";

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

test("carry eligibility uses the last day, not deadline, start or status alone", () => {
  const past = "2027-02-14";
  const agenda = [
    task(1, { planDate: past, planEnd: day }),
    task(2, { planDate: past, status: "DONE" }),
    task(3, { due: past }),
    task(4, { planDate: past }),
    task(5, {
      planDate: "2027-02-10",
      planEnd: past,
      status: "IN_PROGRESS",
      due: past,
    }),
    task(6, { planDate: day }),
  ];
  expect(ids(unfinished(agenda, day))).toEqual([5, 4]);
});
test("suggestions fill lighter days around deadlines and ongoing work", () => {
  const past = "2027-02-14";
  const agenda = [
    task(1, { planDate: past, planEnd: day }),
    task(2, { planDate: past, due: past }),
    task(3, { planDate: past }),
    task(4, { planDate: past }),
  ];
  const { moves, load } = propose(agenda, day, {
    selected: new Set([2, 3, 4]),
    dates: new Map(),
  });
  expect(Array.from(moves.values(), (m) => m.date)).toEqual([
    day,
    "2027-02-16",
    "2027-02-17",
  ]);
  expect(load.get(day)).toBe(2);
});
test("only linked plans slide, preserving ranges across the year and excluding unplanned work", () => {
  const past = "2026-12-30",
    today = "2026-12-31";
  const agenda = [
    task(1, { planDate: past }),
    task(2, { planDate: today, planEnd: "2027-01-02", waitingFor: [1] }),
    task(3, { planDate: "2027-01-03", waitingFor: [2] }),
    task(4, { planDate: today }),
    task(5, { waitingFor: [2] }),
    task(6, { planDate: past, waitingFor: [5] }),
  ];
  const { moves, load, unresolved } = propose(agenda, today, {
    selected: new Set([1, 6]),
    dates: new Map([[1, "2027-01-01"]]),
  });
  expect(Array.from(moves.values(), (m) => [m.task.id, m.date, m.end])).toEqual(
    [
      [1, "2027-01-01", "2027-01-01"],
      [2, "2027-01-02", "2027-01-04"],
      [3, "2027-01-05", "2027-01-05"],
    ],
  );
  expect(load.get(today)).toBe(1);
  expect([...unresolved]).toEqual([6]);
});
test("an unselected prerequisite keeps waiting work out of the batch", () => {
  const past = "2027-02-14";
  const agenda = [
    task(1, { planDate: past, waitingFor: [2] }),
    task(2, { planDate: past }),
  ];
  expect(
    propose(agenda, day, { selected: new Set([1]), dates: new Map() }).moves
      .size,
  ).toBe(0);
  const all = propose(agenda, day, {
    selected: new Set([1, 2]),
    dates: new Map(),
  });
  expect([...all.moves.keys()]).toEqual([2, 1]);
  expect(all.moves.get(1)!.date > all.moves.get(2)!.end).toBe(true);
});
