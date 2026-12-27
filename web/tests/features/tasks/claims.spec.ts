import { expect, test } from "../../support/fixtures";
import { button, card, enterValue } from "../../support/controls";

test("a second device edits details without acquiring the CLI claim", async ({
  page,
  board: { open, cli, call },
}) => {
  const projectId = call("create_project", { name: "Shared task details" }).id;
  const [id, other] = call("create_tasks", {
    projectId,
    tasks: [{ title: "Review notes" }, { title: "Separate owner" }],
  }).ids;
  call("claim_task", { taskId: id, assignee: "Kai", expectedVersion: 1 });
  call("claim_task", { taskId: other, assignee: "Lin", expectedVersion: 1 });
  await open(page, projectId);
  await card(page, id).click();
  await expect(page.getByText(/可在这里修改说明/)).toBeVisible();
  await expect(button(page, "完成任务")).toHaveCount(0);
  await expect(button(page, "记录进展")).toHaveCount(0);
  await button(page, "编辑任务").click();
  await expect(page.getByLabel("标题", { exact: true })).toBeDisabled();
  await expect(page.getByLabel("负责人", { exact: true })).toHaveCount(0);
  await page.getByLabel("说明", { exact: true }).fill("Ready for review");
  await enterValue(page, "截止日", "2099-06-18");
  await button(page, "保存").click();
  await expect(page.getByRole("dialog")).toContainText("Ready for review");
  const read = () =>
    JSON.parse(cli("get", "/api/projects/" + projectId + "/tasks/" + id));
  expect(read()).toMatchObject({
    assignee: "Kai",
    status: "IN_PROGRESS",
    due: "2099-06-18",
    version: 3,
  });
  expect(call("check_claim", { taskId: id }).valid).toBe(true);
  call("block_task", {
    taskId: id,
    expectedVersion: 3,
    detail: "Review request",
  });
  await expect(page.getByRole("dialog")).toContainText("Review request");
  await button(page, "编辑任务").click();
  await expect(page.getByLabel("标题", { exact: true })).toBeDisabled();
  await page.getByLabel("说明", { exact: true }).fill("Review scheduled");
  await button(page, "保存").click();
  await expect(page.getByRole("dialog")).toContainText("Review scheduled");
  expect(read()).toMatchObject({
    assignee: "Kai",
    status: "BLOCKED",
    version: 5,
  });
  expect(call("check_claim", { taskId: id }).valid).toBe(true);
  await button(page, "关闭").click();
  await card(page, other).click();
  await expect(button(page, "交接到本机")).toBeVisible();
  await expect(button(page, "编辑任务")).toHaveCount(0);
});

test("cross-device handoff, checks, deadline updates and reversible cancellation", async ({
  page,
  board: { open, cli, call },
}) => {
  const projectId = call("create_project", { name: "Device switch" }).id;
  const [id, other] = call("create_tasks", {
    projectId,
    tasks: [{ title: "Draft", due: "2099-06-11" }, { title: "Extra" }],
  }).ids;
  call("claim_task", { taskId: id, assignee: "Lin", expectedVersion: 1 });
  await open(page, projectId);
  await card(page, id).click();
  await expect(button(page, "完成任务")).toHaveCount(0);
  await button(page, "交接到本机").click();
  await page.getByLabel("交接原因").fill("Changing computer");
  await page.getByRole("checkbox", { name: /确认交接/ }).check();
  await button(page, "交接到本机").click();
  await button(page, "记录进展").click();
  await page.getByLabel("交付摘要").fill("Investigating");
  await page.getByLabel("检查项目").fill("Baseline");
  await button(page, "未通过").click();
  await button(page, "记录进展").click();
  const details = page.getByRole("dialog");
  const evidence = details.getByRole("article").filter({ hasText: "阶段证据" });
  await expect(
    evidence.getByText("Investigating", { exact: true }),
  ).toBeVisible();
  await expect(
    evidence.getByText("未通过 · Baseline", { exact: true }),
  ).toBeVisible();
  await expect(
    details.locator(".history").getByText("Investigating", { exact: true }),
  ).toBeVisible();
  await button(page, "添加提醒").click();
  await button(page, "保存").click();
  await button(page, "编辑任务").click();
  await enterValue(page, "截止日", "2099-06-15");
  await button(page, "保存").click();
  await expect(page.getByRole("dialog").last()).toContainText("2099");
  await expect
    .poll(
      () =>
        JSON.parse(cli("get", "/api/projects/" + projectId + "/reminders"))
          .rules[0].spec.firstAt,
    )
    .toBe("2099-06-14T09:00");
  await expect(button(page, "编辑任务")).toBeVisible();
  await button(page, "关闭").click();
  await card(page, other).click();
  page.once("dialog", (d) => d.accept());
  await button(page, "取消任务").click();
  await expect(card(page, other)).toHaveCount(0);
  await page.getByRole("button", { name: /已取消任务/ }).click();
  await button(page, "恢复任务").click();
  await expect(card(page, other)).toHaveCount(1);
});
