import { expect, test } from "../../support/fixtures";
import { button, card } from "../../support/controls";
import { shot } from "../../support/screenshots";
import { drag, order, pickUpTodo, reorder } from "./lanes";

test("web creation, editing, drag, keyboard, filters, validation and evidence", async ({
  page,
  board: { url, call },
}) => {
  await page.goto(url);
  await expect(page.getByText("还没有项目")).toBeVisible();
  await expect(page).toHaveTitle("项目总览 · QuestCounter");
  await expect(page.locator("link[rel=icon]")).toHaveAttribute(
    "href",
    "/questcounter.png",
  );
  await expect(page.locator("aside .logo img")).toHaveAttribute(
    "src",
    "/questcounter.png",
  );
  await expect
    .poll(() =>
      page
        .locator(".welcome img")
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  await shot(page, "empty");
  await button(page, "关于 QuestCounter").click();
  await expect(page.getByRole("dialog")).toContainText("任务柜台");
  await shot(page, "about");
  await page.keyboard.press("Escape");
  await button(page, "新建项目").click();
  await page.getByLabel("项目名称").fill("实验管理");
  await page
    .getByLabel("目标、验收标准与链接")
    .fill("复核实验设计和评估指标，完成技术报告。");
  await button(page, "创建").click();
  await button(page, "编辑项目").click();
  await page.getByLabel("项目名称").fill("推理延迟评估");
  await button(page, "保存").click();
  await expect(
    page.getByRole("heading", { name: "推理延迟评估" }),
  ).toBeVisible();
  await button(page, "新建任务").click();
  await page.getByLabel("标题", { exact: true }).fill("M1 · 核对基线配置");
  await page
    .getByLabel("说明", { exact: true })
    .fill("独立检查批大小和预热参数。");
  await page.getByLabel("负责人", { exact: true }).fill("JY");
  await button(page, "创建").click();
  await order(page, [1]);
  call("create_tasks", {
    projectId: 1,
    tasks: [
      { title: "整理样本", category: "TEST" },
      {
        title: "M2 · 延迟分布对比",
        category: "BACKEND",
        assignee: "Lin",
        due: "2027-01-03",
      },
      { title: "汇总日志", category: "DOC" },
      { title: "M3 · 技术报告", category: "DOC", dependsOnTaskIds: [1] },
    ],
  });
  await order(page, [1, 2, 3, 4, 5]);
  await shot(page, "board");
  await drag(page, 1, 3, true);
  await order(page, [1, 2, 3, 4, 5]);
  await reorder(page, () => drag(page, 1, 3));
  await order(page, [2, 3, 1, 4, 5]);
  await page.reload();
  await order(page, [2, 3, 1, 4, 5]);
  const search = page.getByPlaceholder("搜索标题或编号");
  await search.fill("M");
  await order(page, [3, 1, 5]);
  await reorder(page, () => drag(page, 5, 3));
  await order(page, [5, 3, 1]);
  await search.fill("");
  await order(page, [2, 5, 3, 1, 4]);
  await pickUpTodo(page, 2);
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("status")).toContainText("第 2 项");
  await reorder(page, () => page.keyboard.press("Space"));
  await order(page, [5, 2, 3, 1, 4]);
  await drag(page, 5, "IN_PROGRESS");
  await expect(page.getByText(/前置任务未完成/)).toBeVisible();
  await drag(page, 3, "DONE");
  await expect(page.getByText(/不允许这样变更/)).toBeVisible();
  await order(page, [5, 2, 3, 1, 4]);
  await drag(page, 1, "IN_PROGRESS");
  await button(page, "认领任务").click();
  await order(page, [1], "IN_PROGRESS");
  await drag(page, 1, "BLOCKED");
  await button(page, "记录阻塞").click();
  await expect(page.getByRole("alert")).toContainText("卡点");
  await page.getByLabel("阻塞原因").fill("待确认样本规模");
  await button(page, "记录阻塞").click();
  await order(page, [1], "BLOCKED");
  await drag(page, 1, "IN_PROGRESS");
  await button(page, "继续任务").click();
  await order(page, [1], "IN_PROGRESS");
  await drag(page, 1, "DONE");
  await button(page, "完成任务").click();
  await expect(page.getByRole("alert")).toContainText("交付摘要");
  await page.getByLabel("交付摘要").fill("基线通过");
  await page.getByLabel("已通过的核验与结果").fill("smoke test");
  await button(page, "完成任务").click();
  await order(page, [1], "DONE");
  await expect(page.getByText("任务 #1 已完成")).toBeVisible();
  await shot(page, "complete");
  await page.reload();
  await order(page, [1], "DONE");
  await card(page, 1).click();
  await expect(page.getByText(/smoke test/)).toBeVisible();
  await shot(page, "detail");
});
