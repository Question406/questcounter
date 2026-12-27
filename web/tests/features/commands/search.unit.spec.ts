import { expect, test } from "@playwright/test";
import { searchTarget, type Hit } from "@/features/commands/search";
import { parseRoute, routeURL } from "@/state/routes";

test("each result opens the owning project with the matching task, rule or document", () => {
  const current = parseRoute("?view=today&day=2027-04-18");
  function open(kind: Hit["kind"]) {
    const target = searchTarget({
      kind,
      projectId: 2,
      id: 13,
      title: "Sample",
      context: "",
    });
    const url = new URL(routeURL(current, target), "https://example.test");
    return parseRoute(url.search);
  }
  expect(open("project")).toMatchObject({
    projectId: 2,
    taskId: 0,
    view: "board",
  });
  for (const kind of ["task", "history"] as const)
    expect(open(kind)).toMatchObject({
      projectId: 2,
      taskId: 13,
      from: "today",
      planDay: "2027-04-18",
    });
  expect(open("rule")).toMatchObject({
    projectId: 2,
    ruleId: 13,
    view: "reminders",
  });
  for (const kind of ["experiment", "note", "resource"] as const)
    expect(open(kind)).toMatchObject({
      projectId: 2,
      entryId: 13,
      view: kind + "s",
    });
});
