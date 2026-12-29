import { expect, test } from "../../support/fixtures";
import { button } from "../../support/controls";
import { shot } from "../../support/screenshots";

test.use({
  timezoneId: "America/Los_Angeles",
  locale: "zh-CN",
  colorScheme: "light",
  viewport: { width: 1320, height: 860 },
});
const past = "2026-12-30",
  today = "2026-12-31",
  now = new Date(today + "T09:00:00-08:00");
test("one notice per browser day, choose from a deep link and undo the remaining batch", async ({
  page,
  board,
}) => {
  const projectId = board.call("create_project", {
    name: "数据标注",
    icon: "database",
  }).id;
  const other = board.call("create_project", {
    name: "脚本开发",
    icon: "code-xml",
  }).id;
  board.call("quick_add", {
    projectId,
    title: "核对样例",
    planDate: past,
    due: "2026-12-29",
  });
  board.call("quick_add", {
    projectId: other,
    title: "整理测试",
    planDate: "2026-12-27",
    planEnd: "2026-12-29",
  });
  board.call("quick_add", {
    projectId,
    title: "对照测试",
    planDate: past,
    planEnd: today,
  });
  board.call("quick_add", { projectId, title: "新的任务" });
  const read = () => JSON.parse(board.cli("get", "/api/snapshot")).agenda;
  await page.clock.setFixedTime(now);
  await board.open(page, projectId);
  const bar = page.locator(".carryBar");
  await expect(bar).toContainText("昨天有 1 项未完成");
  await expect(bar).toContainText("更早还有 1 项");
  await button(page, "选择顺延").click();
  await expect(page.locator(".carryRow")).toHaveCount(2);
  await page.getByRole("checkbox", { name: "核对样例" }).check();
  await button(page, "取消").click();
  expect(read()[0].planDate).toBe(past);
  await button(page, "今天不再提示").click();
  await page.goto("/?view=today");
  await expect(page.locator(".carryMini")).toBeVisible();
  await page.reload();
  await page.locator(".carryMini").click();
  await button(page, "选择顺延").click();
  await page.getByRole("checkbox", { name: "核对样例" }).check();
  await button(page, "移到今天（1）").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(read()[0]).toMatchObject({ planDate: today, due: "2026-12-29" });
  expect(read()[1].planDate).toBe("2026-12-27");
  await page.locator(".carryMini").click();
  await button(page, "全部顺延").click();
  await expect(bar).toHaveCount(0);
  expect(read()[1]).toMatchObject({ planDate: today, planEnd: "2027-01-02" });
  expect(read()[2].version).toBe(1);
  expect(read()[3].planDate).toBe("");
  await page.keyboard.press("Control+z");
  await expect(page.locator(".carryMini")).toBeVisible();
  expect(read()[1].planDate).toBe("2026-12-27");
  await page.clock.setFixedTime(new Date("2027-01-01T00:00:01-08:00"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(bar).toContainText("昨天有 2 项未完成");
});
test("reviewing affected plans, editing a date and committing one cross-project batch", async ({
  page,
  board,
}) => {
  const projectId = board.call("create_project", {
    name: "校园园艺",
    icon: "flask-conical",
    color: "#008865",
  }).id;
  const other = board.call("create_project", {
    name: "周末读书会",
    icon: "book-open",
    color: "#187eae",
  }).id;
  board.call("create_tasks", {
    projectId,
    tasks: [
      { title: "清点温室种子" },
      { title: "育苗盒播种", dependsOnIndexes: [1] },
    ],
  });
  board.call("plan_task", { taskId: 1, expectedVersion: 1, planDate: past });
  board.call("plan_task", {
    taskId: 2,
    expectedVersion: 1,
    planDate: today,
    planEnd: "2027-01-02",
  });
  board.call("quick_add", {
    projectId: other,
    title: "预订活动室",
    planDate: past,
    due: past,
  });
  board.call("quick_add", {
    projectId: other,
    title: "整理推荐书目",
    planDate: past,
  });
  board.call("quick_add", {
    projectId: other,
    title: "打印活动海报",
    planDate: today,
  });
  const read = () => JSON.parse(board.cli("get", "/api/snapshot")).agenda;
  await page.clock.setFixedTime(now);
  await page.goto("/?view=calendar");
  await expect(page.locator(".calWeek")).toBeVisible();
  await expect(page.locator(".carryBar")).toContainText("昨天有 3 项未完成");
  await shot(page, "carry-week");
  await button(page, "重新排期").click();
  const dlg = page.getByRole("dialog");
  await expect(dlg).toContainText("需要一起调整的后续任务");
  await expect(dlg).toContainText("等待 #1");
  const pickDate = (title: string) =>
    page
      .locator(".carryRow")
      .filter({ hasText: title })
      .getByRole("button", { name: "计划开始" });
  await expect(pickDate("育苗盒播种")).toContainText("2027年1月1日");
  await shot(page, "carry-preview");
  await expect(dlg.locator(".carryDate button")).toHaveCount(4);
  await pickDate("温室种子").click();
  const entry = page.getByRole("textbox", { name: "计划开始" });
  await entry.fill("2026-12-30");
  await entry.press("Enter");
  await expect(button(page, "确认改期（4）")).toBeDisabled();
  await pickDate("温室种子").click();
  await entry.fill("2027-01-01");
  await entry.press("Enter");
  await expect(pickDate("育苗盒播种")).toContainText("2027年1月2日");
  await page.setViewportSize({ width: 375, height: 745 });
  await expect(dlg).toBeVisible();
  expect(await dlg.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
  await pickDate("温室种子").click();
  await expect(entry).toBeVisible();
  await entry.press("Escape");
  await expect(entry).toHaveCount(0);
  await shot(page, "carry-phone");
  expect(read()[0].planDate).toBe(past);
  await button(page, "确认改期（4）").click();
  await expect(dlg).toHaveCount(0);
  const records = read();
  expect(records[0].planDate).toBe("2027-01-01");
  expect(records[1]).toMatchObject({
    planDate: "2027-01-02",
    planEnd: "2027-01-04",
    waitingFor: [1],
    status: "TODO",
  });
  expect(records[2]).toMatchObject({ due: past, planDate: today });
  expect(records[4].version).toBe(1);
  await page
    .locator("[data-sonner-toast]")
    .getByRole("button", { name: "撤销" })
    .click();
  await expect(page.locator(".carryMini")).toBeVisible();
  expect(read()[0].planDate).toBe(past);
  expect(read()[1].planEnd).toBe("2027-01-02");
  expect(read()[2].planDate).toBe(past);
});
test("a new day, stale previews and a mobile calendar", async ({
  page,
  board,
}) => {
  const projectId = board.call("create_project", { name: "Project" }).id;
  board.call("quick_add", { projectId, title: "Task", planDate: past });
  await page.setViewportSize({ width: 320, height: 670 });
  await page.clock.setFixedTime(new Date("2026-12-30T23:59:59-08:00"));
  await page.goto("/?view=calendar");
  await expect(page.locator(".calPage")).toBeVisible();
  await expect(page.locator(".carryBar")).toHaveCount(0);
  await page.clock.setFixedTime(now);
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(page.locator(".carryBar")).toBeVisible();
  expect(
    await page
      .locator(".carryBar")
      .evaluate((n) => n.scrollWidth <= n.clientWidth),
  ).toBe(true);
  await button(page, "重新排期").click();
  board.call("plan_task", {
    taskId: 1,
    expectedVersion: 1,
    planDate: "2027-01-02",
  });
  await expect(button(page, "确认改期（1）")).toBeDisabled();
  await button(page, "取消").click();
  await expect(page.locator(".carryBar")).toHaveCount(0);
});
