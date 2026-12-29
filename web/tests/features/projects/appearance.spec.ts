import { iconKeys } from "@/features/projects/appearance";
import { button } from "../../support/controls";
import { expect, test } from "../../support/fixtures";
import { capturePicker } from "../../support/screenshots";

test("project appearance previews, persists and resets independently", async ({
  page,
  board,
}) => {
  await page.goto("/");
  await button(page, "新建项目").click();
  const name = page.getByLabel("项目名称", { exact: true });
  const preview = page.locator(".projectNameField .mark");
  await name.fill("视频生成实验");
  await expect(preview).toHaveAttribute("data-icon", "clapperboard");
  await expect(preview).toHaveAttribute("style", /#9c7ad6/);
  await page
    .getByLabel("目标、验收标准与链接")
    .fill("对比不同模型的生成效果，整理评测报告。");
  await capturePicker(page, "project-appearance");
  await page
    .getByRole("group", { name: "项目图标" })
    .getByRole("button", { name: "火箭", exact: true })
    .click();
  await page.getByLabel("自定义颜色").fill("#123abc");
  await name.fill("语音合成");
  await expect(preview).toHaveAttribute("data-icon", "rocket");
  await expect(preview).toHaveAttribute("style", /#123abc/);
  await button(page, "创建").click();
  const header = page.locator(".projectHeader .mark");
  await expect(header).toHaveAttribute("data-icon", "rocket");
  await page.reload();
  await expect(header).toHaveAttribute("style", /#123abc/);
  await expect(page.locator(".navlink .mark").first()).toHaveAttribute(
    "data-icon",
    "rocket",
  );
  const project = () => JSON.parse(board.cli("get", "/api/projects/1/board"));
  expect(project()).toMatchObject({ icon: "rocket", color: "#123abc" });
  await button(page, "编辑项目").click();
  await page.getByRole("button", { name: /按名称匹配图标/ }).click();
  await expect(preview).toHaveAttribute("data-icon", "audio-lines");
  await name.fill("基因数据");
  await expect(preview).toHaveAttribute("data-icon", "dna");
  await expect(preview).toHaveAttribute("style", /#123abc/);
  await button(page, "保存").click();
  await expect(header).toHaveAttribute("data-icon", "dna");
  expect(project()).toMatchObject({ icon: "", color: "#123abc" });
  await button(page, "编辑项目").click();
  await page.getByRole("button", { name: /按名称匹配颜色/ }).click();
  await button(page, "保存").click();
  await expect(header).toHaveAttribute("style", /#45aa85/);
  expect(project()).toMatchObject({ icon: "", color: "" });
  board.call("create_tasks", {
    projectId: 1,
    tasks: [{ title: "评估", due: "2034-04-04" }],
  });
  await page.goto("/?view=calendar&day=2034-04-04");
  await expect(page.locator(".calAlerts .mark")).toHaveAttribute(
    "data-icon",
    "dna",
  );
  await button(page, "日").click();
  await expect(page.locator(".calAgenda .mark")).toHaveAttribute(
    "style",
    /#45aa85/,
  );
});

test("resuming a legacy draft on a narrow screen preserves the current mark", async ({
  page,
  board,
}) => {
  board.call("create_project", {
    name: "Code",
    icon: "star",
    color: "#abcdef",
  });
  board.call("sync_draft", {
    draftKey: "project:1",
    expectedVersion: 0,
    content: JSON.stringify({
      base: 1,
      values: { name: "Code review", desc: "" },
    }),
  });
  await page.setViewportSize({ width: 320, height: 650 });
  await board.open(page, 1);
  await button(page, "编辑项目").click();
  await button(page, "继续编辑草稿").click();
  await expect(page.getByLabel("项目名称")).toHaveValue("Code review");
  await expect(page.locator(".projectNameField .mark")).toHaveAttribute(
    "data-icon",
    "star",
  );
  expect(
    await page
      .getByRole("dialog")
      .evaluate((n) => n.scrollWidth <= n.clientWidth + 1),
  ).toBeTruthy();
  await button(page, "保存").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(JSON.parse(board.cli("get", "/api/projects/1/board"))).toMatchObject({
    icon: "star",
    color: "#abcdef",
  });
});

test("the server accepts every icon in the picker", async ({ board }) => {
  for (const icon of iconKeys)
    expect(board.call("create_project", { name: icon, icon }).icon).toBe(icon);
});
