import { expect, test } from "../../support/fixtures";
import { button, enterValue } from "../../support/controls";
import type { Locator } from "@playwright/test";

test("drag, stretch, move, undo and unschedule without changing deadlines", async ({
  page,
  board,
}) => {
  const projectId = board.call("create_project", {
    name: "Lab",
    icon: "star",
    color: "#1e8653",
  }).id;
  board.call("create_tasks", {
    projectId,
    tasks: [{ title: "Long task", due: "2032-01-06" }],
  });
  await page.goto("/?view=calendar&day=2031-12-30");
  const card = page.locator(".cal-pool .calBody");
  await expect(card.locator(".mark")).toHaveAttribute("data-icon", "star");
  const read = () => JSON.parse(board.cli("get", "/api/snapshot")).agenda[0];
  async function drag(from: Locator, to: Locator) {
    await from.hover();
    const rect = await to.boundingBox();
    if (!rect) throw new Error("No drop target");
    await page.mouse.down();
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2, {
      steps: 15,
    });
    await expect(page.locator(".calGhost")).toBeVisible();
    await page.mouse.up();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  const day = (date: string) =>
    page.locator('.calDates [data-drop="' + date + '"]');
  await drag(card, day("2031-12-30"));
  const daily = page.locator(".calDaily .calCard");
  await expect(daily).toHaveAttribute("style", /#1e8653/);
  await drag(daily.locator(".calResize"), day("2032-01-01"));
  await expect(page.locator(".cal-span")).toContainText("3 天");
  await expect
    .poll(read)
    .toMatchObject({ planDate: "2031-12-30", planEnd: "2032-01-01" });
  await page.reload();
  await drag(page.locator(".cal-span .calBody"), day("2032-01-02"));
  await expect
    .poll(read)
    .toMatchObject({ planDate: "2032-01-01", planEnd: "2032-01-03" });
  await page.locator(".calPoolFoot button").click();
  await expect
    .poll(read)
    .toMatchObject({ planDate: "2031-12-30", planEnd: "2032-01-01" });
  await drag(page.locator(".cal-span .calBody"), page.locator(".calPoolList"));
  await expect(card).toBeVisible();
  expect(read()).toMatchObject({
    due: "2032-01-06",
    planDate: "",
    planEnd: "",
    status: "TODO",
  });
});
test("calendar filters, search, range validation, mobile drawer and project timeline", async ({
  page,
  board,
}) => {
  for (const name of ["Audio", "Video", "Game"]) {
    const projectId = board.call("create_project", { name }).id;
    board.call("quick_add", { projectId, title: name + " clip" });
  }
  await page.goto("/?view=calendar&day=2032-02-29");
  await button(page, "项目").click();
  await page.getByRole("menuitemcheckbox", { name: "Audio" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Game" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".cal-pool")).toHaveCount(2);
  await page.locator(".calPoolHead button").click();
  await page.locator(".calPoolHead input").fill("Audio");
  await expect(page.locator(".cal-pool")).toHaveCount(1);
  await page.locator(".cal-pool .calBody").click();
  await enterValue(page, "计划结束", "2032-02-28");
  await expect(button(page, "保存")).toBeDisabled();
  await enterValue(page, "计划结束", "2032-03-02");
  await button(page, "保存").click();
  await expect(page.locator(".cal-span")).toBeVisible();
  await button(page, "时间线").click();
  await expect(page.locator(".calTrackName")).toHaveCount(2);
  await expect(page.locator(".calTrack .calCard")).toHaveCount(1);
  await page.locator(".calMove button").last().click();
  await expect(page.locator(".calTrack .calCard")).toHaveAttribute(
    "style",
    /span 2/,
  );
  await page.setViewportSize({ width: 375, height: 745 });
  await button(page, "周").click();
  await page.locator(".calDates .calDate").first().click();
  await expect(page.locator(".calAgenda")).toContainText("Audio clip");
  await button(page, "展开未排期任务").click();
  await page.locator(".calDrawer .cal-pool .calBody").click();
  await expect(button(page, "计划开始")).toBeVisible();
  await button(page, "保存").click();
  await expect(page.locator(".calAgenda")).toContainText("Game clip");
  await page.reload();
  await expect(page.locator(".calAgenda")).toContainText("Game clip");
});

test("new plan created from a date survives refresh and shows in daily plans", async ({
  page,
  board,
}) => {
  board.call("create_project", { name: "Data" });
  await page.goto("/?view=calendar&day=2032-02-27");
  await page.locator('.calDaily [data-drop="2032-02-28"] .calEmptyAdd').click();
  await page
    .getByLabel("任务、时间和项目", { exact: true })
    .fill("Compare metrics");
  await enterValue(page, "计划结束", "2032-03-02");
  await enterValue(page, "截止日", "2032-03-06");
  await button(page, "创建任务").click();
  await expect(page.locator(".cal-span")).toContainText("Compare metrics");
  await page.reload();
  await expect(page.locator(".cal-span")).toContainText("4 天");
  expect(JSON.parse(board.cli("get", "/api/snapshot")).agenda[0]).toMatchObject(
    { planDate: "2032-02-28", planEnd: "2032-03-02", due: "2032-03-06" },
  );
  await button(page, "项目导航").click();
  await expect(page.locator(".phoneNav")).toContainText("Data");
  await page.keyboard.press("Escape");
  await page.goto("/?view=today&day=2032-03-01");
  await expect(
    page.locator(".dailyItem").filter({ hasText: "Compare metrics" }),
  ).toContainText("跨天任务");
});

test("completed tasks stay on the calendar, can be hidden and cannot be dragged", async ({
  page,
  board,
}) => {
  const projectId = board.call("create_project", { name: "Robotics" }).id;
  const { id: taskId } = board.call("quick_add", {
    projectId,
    title: "Verify samples",
    planDate: "2032-02-28",
    planEnd: "2032-03-03",
  });
  board.call("claim_task", { taskId, expectedVersion: 1, assignee: "Jo" });
  board.call("complete_task", {
    taskId,
    expectedVersion: 2,
    summary: "Reviewed the full set",
    verificationResults: [{ name: "Check", result: "PASSED" }],
  });
  await page.goto("/?view=calendar&day=2032-02-29");
  const done = page.locator('.cal-span[data-status="DONE"]');
  await expect(done).toContainText("Verify samples");
  await expect(done.locator(".calResize")).toHaveCount(0);
  await expect(done.locator(".calBody")).toHaveAttribute(
    "data-movable",
    "false",
  );
  await button(page, "隐藏已完成").click();
  await expect(done).toHaveCount(0);
  await button(page, "显示已完成").click();
  await expect(done).toBeVisible();
  await done.locator(".calBody").click();
  await expect(page.locator(".details")).toBeVisible();
});
