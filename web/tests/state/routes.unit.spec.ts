import { expect, test } from "@playwright/test";
import { parseRoute, routeURL, afterTask } from "@/state/routes";

function parse(url: string) {
  return parseRoute(new URL(url, "https://example.test").search);
}

test("task links preserve the planning day and weekly project scope on close", () => {
  for (const source of [
    "/?view=calendar&day=2032-02-29",
    "/?view=today&day=2032-02-29",
    "/?view=weekly&scope=7",
    "/?view=waiting",
    "/?view=health",
  ]) {
    const start = parse(source);
    const task = parse(routeURL(start, { projectId: 2, taskId: 3 }));
    expect(task.from).toBe(start.view);
    expect(afterTask(task).replace).toBe(true);
    expect(parse(routeURL(task, afterTask(task)))).toEqual(start);
  }
});
test("knowledge, reminder and experiment links retain their external query names", () => {
  const home = parse("/");
  expect(routeURL(home, { projectId: 4, view: "notes", entryId: 2 })).toBe(
    "/?project=4&entry=2&view=knowledge",
  );
  expect(parse("/?project=4&view=knowledge&entry=2")).toMatchObject({
    view: "notes",
    entryId: 2,
  });
  expect(routeURL(home, { projectId: 4, ruleId: 8, view: "reminders" })).toBe(
    "/?project=4&rule=8&view=reminders",
  );
  const task = parse("/?project=4&taskId=5&entry=2&view=experiments");
  expect(task.taskId).toBe(5);
  expect(routeURL(task, afterTask(task))).toBe(
    "/?project=4&entry=2&view=experiments",
  );
});
test("malformed dates, IDs and out-of-scope pages cannot select a record", () => {
  const home = parse("/");
  expect(
    parse("/?day=2031-02-29&project=-1&task=4.5&scope=NaN&view=timeline"),
  ).toEqual(home);
  expect(parse("/?project=1&view=today&from=unknown")).toMatchObject({
    projectId: 1,
    view: "board",
    from: undefined,
  });
});
