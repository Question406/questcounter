import { expect, test } from "../../support/fixtures";
import { button, enterValue } from "../../support/controls";
import { shot } from "../../support/screenshots";

test("publish a snapshot and deliver a reminder from the UI", async ({
  page,
  board: { open, cli, call },
}) => {
  const pid = call("create_project", { name: "评测工具开发" }).id;
  await open(page, pid);
  await button(page, "进展与决定").click();
  await button(page, "添加记录").click();
  await page.getByRole("textbox", { name: "内容" }).fill("里程碑 M1 评估完成");
  await button(page, "保存草稿").click();
  await button(page, "发布").click();
  await expect(page.getByText("已发布")).toBeVisible();
  expect(cli("overview")).toContain("里程碑 M1 评估完成");
  await button(page, "提醒").click();
  await button(page, "添加提醒").click();
  await page.getByLabel("标题", { exact: true }).fill("跟进评估");
  await enterValue(page, "起始日期", "2025-01-01");
  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "保存").click();
  await expect(page.getByText(/已送达/)).toBeVisible();
  await button(page, "站内提醒").click();
  await button(page, "标为已读").click();
  await expect(page.getByRole("dialog")).toContainText("暂无记录");
  await page.keyboard.press("Escape");
  await button(page, "项目总览").click();
  await shot(page, "overview");
});

test("draft editing, custom titles, agenda navigation, corrections and archive", async ({
  page,
  board: { open, call },
}) => {
  const projectId = call("create_project", { name: "Milestone planning" }).id;
  call("create_tasks", {
    projectId,
    tasks: [
      { title: "Pilot check", due: "2020-06-01" },
      { title: "Follow-up", dependsOnIndexes: [1] },
    ],
  });
  await open(page, projectId);
  await button(page, "进展与决定").click();
  await button(page, "添加记录").click();
  await button(page, "保存草稿").click();
  await expect(page.getByRole("alert")).toContainText("实际内容");
  await page.getByLabel("标题", { exact: true }).fill("Milestone review");
  await page.getByRole("textbox", { name: "内容" }).fill("Pending");
  await enterValue(page, "复查日", "2099-04-10");
  await button(page, "保存草稿").click();
  await button(page, "编辑").click();
  await page
    .getByRole("textbox", { name: "内容" })
    .fill("Verified https://example.invalid/results");
  await button(page, "保存草稿").click();
  await button(page, "发布").click();
  await expect(
    page.getByRole("link", { name: "https://example.invalid/results" }),
  ).toHaveAttribute("href", "https://example.invalid/results");
  await expect(page.getByText("已发布", { exact: true })).toBeVisible();
  await button(page, "项目总览").click();
  await expect(
    page.locator(".projectRow").filter({ hasText: "Milestone planning" }),
  ).toContainText("Milestone review");
  await page.getByRole("button", { name: /待复查/ }).click();
  await page
    .locator(".agendaRow")
    .filter({ hasText: "Milestone review" })
    .click();
  await expect(page.locator(".record.highlighted")).toContainText(
    "Milestone review",
  );
  await button(page, "新建更正").click();
  await page.getByRole("textbox", { name: "内容" }).fill("Amended");
  await button(page, "保存草稿").click();
  await button(page, "发布").click();
  await expect(page.locator(".record")).toHaveCount(1);
  await expect(page.locator(".record")).toContainText("Amended");
  await button(page, "编辑项目").click();
  page.once("dialog", (d) => d.accept());
  await button(page, "归档项目").click();
  await expect(button(page, "添加记录")).toHaveCount(0);
  page.once("dialog", (d) => d.accept());
  await button(page, "恢复项目").click();
  await expect(button(page, "添加记录")).toBeVisible();
});
