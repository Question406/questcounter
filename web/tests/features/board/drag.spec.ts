import { expect, test } from "../../support/fixtures";
import { button, card } from "../../support/controls";
import { drag, lane, order } from "./lanes";

test("keyboard crosses empty lanes and Escape cancels; filters and layout persist", async ({
  page,
  board: { open, call },
}) => {
  const pid = call("create_project", { name: "Keyboard" }).id;
  const [one, two, three] = call("create_tasks", {
    projectId: pid,
    tasks: [
      { title: "read", assignee: "A", category: "DOC" },
      { title: "build", assignee: "B", category: "TEST" },
      { title: "review", assignee: "A", category: "DOC" },
    ],
  }).ids;
  await open(page, pid);
  await order(page, [one, two, three]);
  await button(page, "筛选").click();
  await button(page, "类别").click();
  await page.getByRole("option", { name: "文档", exact: true }).click();
  await button(page, "负责人").click();
  await page.getByRole("option", { name: "A", exact: true }).click();
  await page.keyboard.press("Escape");
  await order(page, [one, three]);
  await drag(page, one, three);
  await order(page, [three, one]);
  await button(page, "清除筛选").click();
  await order(page, [two, three, one]);
  await button(page, "显示").click();
  await page.getByText("紧凑模式", { exact: true }).click();
  await page.getByText("负责人", { exact: true }).click();
  await page.getByRole("slider").press("ArrowRight");
  await page.keyboard.press("Escape");
  await page.reload();
  await order(page, [two, three, one]);
  await expect(page.locator(".lanes")).toHaveClass(/compact/);
  await expect(card(page, one).locator(".avatar")).toHaveCount(0);
  await expect(page.locator(".lanes")).toHaveCSS("--lane", "270px");
  async function keyMove(end: string) {
    await card(page, two).focus();
    await page.keyboard.press("Space");
    await expect(page.locator(".lifted")).toBeVisible();
    await expect(lane(page, "TODO")).toHaveClass(/hovering/);
    await page.waitForTimeout(100);
    await page.keyboard.press("ArrowRight");
    await expect(lane(page, "IN_PROGRESS")).toHaveClass(/hovering/);
    await page.keyboard.press(end);
    await expect(page.locator(".lifted")).toHaveCount(0);
  }
  await keyMove("Escape");
  await order(page, [two, three, one]);
  await keyMove("Space");
  await button(page, "认领任务").click();
  await order(page, [two], "IN_PROGRESS");
  await drag(page, three, "IN_PROGRESS");
  await button(page, "认领任务").click();
  await expect(lane(page, "IN_PROGRESS").locator("[data-task]")).toHaveCount(2);
  await page.reload();
  await expect(lane(page, "IN_PROGRESS").locator("[data-task]")).toHaveCount(2);
});

test("stale drag is rolled back after a concurrent CLI edit", async ({
  page,
  board: { open, call },
}) => {
  const pid = call("create_project", { name: "Conflict" }).id;
  const [one, two] = call("create_tasks", {
    projectId: pid,
    tasks: [{ title: "A" }, { title: "B" }],
  }).ids;
  await open(page, pid);
  await order(page, [one, two]);
  await page.route("**/api/call/move_task", async (route) => {
    call("update_task_details", {
      taskId: one,
      expectedVersion: 1,
      title: "new server title",
    });
    await route.continue();
  });
  const saved = page.waitForResponse((r) =>
    r.url().endsWith("/api/call/move_task"),
  );
  await drag(page, one, two);
  expect((await saved).status()).toBe(409);
  await expect(page.getByText(/版本冲突/)).toBeVisible();
  await expect(card(page, one)).toContainText("new server title");
  await order(page, [one, two]);
});
