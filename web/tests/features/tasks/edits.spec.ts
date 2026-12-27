import { expect, test } from "../../support/fixtures";
import { button, card } from "../../support/controls";
import { shot } from "../../support/screenshots";

test("two pages retain drafts, reconcile on reconnect, navigate deep links, mobile and theme", async ({
  page,
  context,
  board: { open, call },
}) => {
  const pid = call("create_project", { name: "论文修订" }).id;
  const [id] = call("create_tasks", {
    projectId: pid,
    tasks: [{ title: "待校对", description: "草案" }],
  }).ids;
  const other = await context.newPage();
  await open(page, pid);
  await open(other, pid);
  await card(page, id).click();
  await button(page, "编辑任务").click();
  const input = page.getByLabel("标题", { exact: true });
  await input.fill("保留这个草稿");
  await card(other, id).click();
  await button(other, "编辑任务").click();
  await other.getByLabel("标题", { exact: true }).fill("第二页保存");
  await button(other, "保存").click();
  await expect(page.getByRole("alert")).toContainText("第二页保存");
  await expect(input).toHaveValue("保留这个草稿");
  await shot(page, "conflict");
  await button(page, "按当前版本继续编辑").click();
  await button(page, "保存").click();
  await expect(card(other, id)).toContainText("保留这个草稿");
  await page.reload();
  await expect(page.getByRole("dialog")).toContainText("保留这个草稿");
  await context.setOffline(true);
  await page.waitForTimeout(250);
  call("update_task_details", {
    taskId: id,
    expectedVersion: 3,
    title: "离线时修改",
  });
  await context.setOffline(false);
  await expect(card(page, id)).toContainText("离线时修改", { timeout: 10000 });
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByPlaceholder("搜索标题或编号").fill("#" + id);
  await button(page, "深色主题").click();
  await page.locator(".lanes").evaluate((el) => (el.scrollLeft = 65));
  const rect = (await card(page, id).boundingBox())!;
  await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByPlaceholder("搜索标题或编号")).toHaveValue("#" + id);
  expect(await page.locator(".lanes").evaluate((el) => el.scrollLeft)).toBe(65);
  await page.locator(".lanes").evaluate((el) => (el.scrollLeft = 0));
  await page.waitForTimeout(400);
  await expect(page.locator("header .logo img")).toBeVisible();
  await shot(page, "phone");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await button(page, "语言").click();
  await page.getByRole("menuitem", { name: "English" }).click();
  await expect(page.getByPlaceholder("Search title or #ID")).toBeVisible();
  await button(page, "Language").click();
  await page.getByRole("menuitem", { name: "繁體中文" }).click();
  await expect(page.getByPlaceholder("搜尋標題或編號")).toBeVisible();
});

test("lost creation responses are retried once and a title edit preserves a concurrent deadline", async ({
  page,
  board: { open, cli, call },
}) => {
  const projectId = call("create_project", { name: "Concurrent editing" }).id;
  await open(page, projectId);
  await button(page, "新建任务").click();
  await page.getByLabel("标题", { exact: true }).fill("Receipt");
  await page.route(
    "**/api/call/create_tasks",
    async (route) => {
      expect((await route.fetch()).ok()).toBe(true);
      await route.abort("failed");
    },
    { times: 1 },
  );
  await button(page, "创建").click();
  await expect(page.locator("[data-task]")).toHaveCount(1);
  const taskId = Number(
    await page.locator("[data-task]").getAttribute("data-task"),
  );
  await card(page, taskId).click();
  await button(page, "编辑任务").click();
  await page.getByLabel("标题", { exact: true }).fill("Local");
  call("update_task_details", {
    taskId,
    expectedVersion: 1,
    due: "2099-03-18",
    description: "Remote",
  });
  await button(page, "合并修改").click();
  await button(page, "保存").click();
  await expect(card(page, taskId)).toContainText("Local");
  const task = JSON.parse(
    cli("get", "/api/projects/" + projectId + "/tasks/" + taskId),
  );
  expect([task.description, task.due]).toEqual(["Remote", "2099-03-18"]);
});
