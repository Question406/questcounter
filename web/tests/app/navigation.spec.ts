import { expect, test } from "../support/fixtures";
import { button } from "../support/controls";

test("sidebar artwork, project search and automatic column width", async ({
  page,
  board: { url, call },
}) => {
  call("create_project", { name: "采集样本" });
  const pid = call("create_project", { name: "界面核对" }).id;
  await page.setViewportSize({ width: 1280, height: 768 });
  await page.goto(url);
  await expect(page.locator("aside .guild-scene")).toBeVisible();
  const search = page.getByRole("textbox", { name: "搜索项目" });
  await expect(page.locator(".projectRow")).toHaveCount(2);
  await search.fill("missing");
  await expect(page.getByText("没有匹配的项目")).toBeVisible();
  await search.fill("界面核对");
  await page.locator(".projectRow").click();
  await expect(page).toHaveURL(url + "/?project=" + pid);
  const overflow = () =>
    page.locator(".lanes").evaluate((el) => el.scrollWidth - el.clientWidth);
  await expect.poll(overflow).toBe(0);
  await button(page, "显示").click();
  await page.getByRole("slider").press("End");
  await expect.poll(overflow).toBeGreaterThan(0);
  await button(page, "恢复自动列宽").click();
  await expect.poll(overflow).toBe(0);
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await button(page, "项目导航").click();
  await expect(page.locator(".phoneNav .guild-scene")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.locator("header .compact-brand").click();
  await expect(page.locator(".metric").first()).toContainText("活跃项目");
  await expect(page.locator(".metric").first()).toBeVisible();
});

test.describe("Research workspace", () => {
  test.use({
    locale: "zh-CN",
    colorScheme: "dark",
    viewport: { width: 320, height: 810 },
    timezoneId: "America/Los_Angeles",
  });
  test("mobile project switcher exposes all six views and preserves Chinese experiment results", async ({
    page,
    board: { open, call },
  }) => {
    const projectId = call("create_project", { name: "移动端试验组" }).id;
    await open(page, projectId);
    const jump = async (name: string) => {
      await button(page, "项目视图").click();
      await expect(page.getByRole("menuitem")).toHaveCount(6);
      await page.getByRole("menuitem", { name, exact: true }).click();
    };
    await jump("实验记录");
    await button(page, "新建实验").click();
    await page.getByLabel("实验名称").fill("对照实验");
    await page.getByLabel("研究假设").fill("调整顺序能减少等待时间");
    await page.getByText("结果与结论", { exact: true }).click();
    await page.getByLabel("实际结果").fill("平均等待减少 2 秒");
    expect(
      await page
        .getByRole("dialog")
        .evaluate((x) => x.scrollWidth <= x.clientWidth + 1),
    ).toBeTruthy();
    await button(page, "保存").click();
    await expect(page.locator(".observation")).toContainText("平均等待");
    await jump("资源与链接");
    await expect(
      page.getByRole("heading", { name: "资源与链接" }),
    ).toBeVisible();
    await jump("时间线");
    await expect(page.locator(".lineEvent")).toContainText("平均等待");
    expect(
      await page
        .locator(".labScroll")
        .evaluate((x) => x.scrollWidth <= x.clientWidth + 1),
    ).toBeTruthy();
  });
});

test.describe("Workspace undo", () => {
  test.use({ locale: "en-US" });
  test("the undo shortcut follows navigation and leaves text editing alone", async ({
    page,
    board: { url, open, call },
  }) => {
    const id = call("create_project", { name: "Reversible changes" }).id;
    await open(page, id);
    await button(page, "New task").click();
    await page.getByLabel("Title", { exact: true }).fill("Undo this change");
    await button(page, "Create").click();
    await expect(page.locator(".ticket")).toHaveCount(1);
    const search = page.locator(".toolbar input").first();
    await search.fill("Undo");
    await search.press("Control+z");
    await expect(page.locator(".ticket")).toHaveCount(1);
    await page.goto(url + "/?view=today");
    await expect(button(page, "Undo")).toBeVisible();
    await page.keyboard.press("Meta+z");
    await expect(page.getByText("Change undone")).toBeVisible();
    await open(page, id);
    await expect(page.locator(".ticket")).toHaveCount(0);
  });
});
