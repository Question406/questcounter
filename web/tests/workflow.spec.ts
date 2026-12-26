import { expect, test, type Page } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { createServer } from "node:net";
const dir = mkdtempSync(join(tmpdir(), "tracker-browser-"));
let url = "",
  addr = "";
function cli(...args: string[]) {
  return execFileSync("../board", args, {
    encoding: "utf8",
    env: {
      ...process.env,
      TRACKER_TOKEN: "",
      TRACKER_DEFAULT_ASSIGNEE: "",
      TRACKER_SHARED_DETAILS_OWNER: "Kai",
      TRACKER_URL: url,
      TRACKER_DATA: dir,
      TRACKER_ADDR: addr,
    },
  });
}
function call(op: string, obj: object) {
  return JSON.parse(cli("call", op, JSON.stringify(obj)));
}
async function port() {
  const srv = createServer();
  await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
  const info = srv.address() as { port: number };
  await new Promise<void>((resolve) => srv.close(() => resolve()));
  return info.port;
}
test.beforeAll(async () => {
  addr = "127.0.0.1:" + (await port());
  url = "http://" + addr;
  cli("start", "-local-hooks");
});
test.afterAll(() => {
  if (addr) cli("stop");
});
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (err) => console.error("pageerror", err));
  page.on("console", (msg) => {
    if (msg.type() === "error") console.log("browser", msg.text());
  });
});
const shot = async (page: Page, name: string) => {
  if (process.env.TRACKER_SHOTS)
    await page.screenshot({
      animations: "disabled",
      path: join(process.env.TRACKER_SHOTS, name + ".png"),
    });
};
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).last();
async function enterValue(page: Page, name: string, value: string) {
  await button(page, name).click();
  const entry = page.getByRole("textbox", { name, exact: true });
  await entry.fill(value);
  await entry.press("Enter");
  await expect(entry).toHaveCount(0);
  await expect(button(page, name)).toBeFocused();
}
const card = (page: Page, id: number) =>
  page.locator('[data-task="' + id + '"]');
const lane = (page: Page, name: string) =>
  page.locator('[data-lane="' + name + '"]');
async function drag(
  page: Page,
  id: number,
  to: number | string,
  cancel = false,
) {
  await page.locator(".ticket").evaluateAll(async (els) => {
    await Promise.allSettled(
      els.flatMap((el) => el.getAnimations().map((a) => a.finished)),
    );
  });
  const source = card(page, id);
  await source.hover();
  const dest = typeof to === "number" ? card(page, to) : lane(page, to);
  const a = (await source.boundingBox())!,
    b = (await dest.boundingBox())!;
  await page.mouse.move(a.x + 35, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + 45, a.y + a.height / 2, { steps: 4 });
  await page.mouse.move(
    b.x + b.width / 2,
    b.y + (typeof to === "number" ? b.height / 2 : 90),
    { steps: 22 },
  );
  if (cancel) await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.locator(".lifted")).toHaveCount(0);
  // dnd-kit suppresses the synthetic click immediately following mouseup.
  await page.waitForTimeout(90);
}
async function order(page: Page, ids: number[], name = "TODO") {
  await expect
    .poll(() =>
      lane(page, name)
        .locator("[data-task]")
        .evaluateAll((nodes) =>
          nodes.map((n) => Number((n as HTMLElement).dataset.task)),
        ),
    )
    .toEqual(ids);
}
const open = (page: Page, pid: number) => page.goto(url + "/?project=" + pid);
test("web creation, editing, drag, keyboard, filters, validation and evidence", async ({
  page,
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
  await drag(page, 1, 3);
  await order(page, [2, 3, 1, 4, 5]);
  await page.reload();
  await order(page, [2, 3, 1, 4, 5]);
  const search = page.getByPlaceholder("搜索标题或编号");
  await search.fill("M");
  await order(page, [3, 1, 5]);
  await drag(page, 5, 3);
  await order(page, [5, 3, 1]);
  await search.fill("");
  await order(page, [2, 5, 3, 1, 4]);
  await page.waitForTimeout(400);
  await card(page, 2).focus();
  await page.keyboard.press("Space");
  await page.waitForTimeout(100);
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(200);
  await page.keyboard.press("Space");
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
test("two pages retain drafts, reconcile on reconnect, navigate deep links, mobile and theme", async ({
  page,
  context,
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
test("publish a snapshot and deliver a reminder from the UI", async ({
  page,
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
test("keyboard crosses empty lanes and Escape cancels; filters and layout persist", async ({
  page,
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

test("sidebar artwork, project search and automatic column width", async ({
  page,
}) => {
  const pid = call("create_project", { name: "界面核对" }).id;
  await page.setViewportSize({ width: 1280, height: 768 });
  await page.goto(url);
  await expect(page.locator("aside .guild-scene")).toBeVisible();
  const search = page.getByRole("textbox", { name: "搜索项目" });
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

test.describe("English and Chinese preferences", () => {
  test.use({
    locale: "en-US",
    colorScheme: "dark",
    timezoneId: "America/Los_Angeles",
  });

  test("English progress, task details, reminders, date-only deadlines and mobile themes", async ({
    page,
  }) => {
    const pid = call("create_project", { name: "Localisation test" }).id;
    const [id] = call("create_tasks", {
      projectId: pid,
      tasks: [{ title: "A {label} 中文", category: "DOC", due: "2027-01-10" }],
    }).ids;
    await open(page, pid);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(button(page, "Dark theme")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(card(page, id)).toContainText("Documentation");
    await expect(card(page, id)).toContainText("Jan 10, 2027");
    await card(page, id).click();
    await expect(page.getByRole("dialog")).toContainText("Task created");
    await page.keyboard.press("Escape");
    await button(page, "Progress & decisions").click();
    await button(page, "New entry").click();
    await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
      /^Project progress · \d{4}-\d\d-\d\d$/,
    );
    await expect(page.getByLabel("Content")).toHaveValue(/Latest evidence/);
    await page.getByLabel("Content").fill("Test results approved");
    await button(page, "Save draft").click();
    await button(page, "Publish").click();
    await expect(page.getByText("Published", { exact: true })).toBeVisible();
    expect(cli("overview")).toContain("Test results approved");
    await button(page, "Reminders").click();
    await button(page, "New reminder").click();
    await button(page, "Repeat").click();
    await button(page, "Daily").click();
    await page.keyboard.press("Escape");
    await page.getByLabel("Title", { exact: true }).fill("Read test results");
    await button(page, "Save").click();
    await expect(page.getByText(/Every day/)).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await button(page, "Light theme").click();
    await page.reload();
    await expect(button(page, "Light theme")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
    await button(page, "Language").click();
    await page.getByRole("menuitem", { name: "简体中文" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
    await expect(page.getByText(/每天/)).toBeVisible();
    await page.getByRole("button", { name: /^任务看板/ }).click();
    await expect(card(page, id)).toContainText("文档");
    await expect(card(page, id)).toContainText("A {label} 中文");
    await button(page, "深色主题").click();
    await page.reload();
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
    await expect(page.getByPlaceholder("搜索标题或编号")).toBeVisible();
    await expect(page.locator("header")).toBeInViewport();
    expect(
      await page
        .locator("header")
        .evaluate((x) => x.scrollWidth <= x.clientWidth),
    ).toBe(true);
  });

  test("legacy preferences, invalid storage and switching from a second tab preserve a draft", async ({
    page,
    context,
  }) => {
    await page.goto(url);
    await page.evaluate(() => {
      localStorage.setItem("lang", "1");
      localStorage.setItem(
        "layout",
        JSON.stringify({ dark: false, compact: true }),
      );
    });
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-TW");
    await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
    await button(page, "新增專案").click();
    await page.getByLabel("專案名稱").fill("Keep this draft");
    const other = await context.newPage();
    await other.goto(url);
    await button(other, "語言").click();
    await other.getByRole("menuitem", { name: "English" }).click();
    await button(other, "Dark theme").click();
    await expect(page.getByLabel("Project name")).toHaveValue(
      "Keep this draft",
    );
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
    await page.evaluate(() => {
      localStorage.setItem("lang", "bogus");
      localStorage.setItem("layout", "{");
    });
    await page.reload();
    await expect(page).toHaveTitle("Project overview · QuestCounter");
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  });

  test("language and theme controls also work before authentication", async ({
    page,
  }) => {
    await page.route("**/api/snapshot**", (r) =>
      r.fulfill({ status: 401, json: { error: "auth" } }),
    );
    await page.goto(url);
    await expect(page.getByPlaceholder("Enter access token")).toBeVisible();
    await button(page, "Language").click();
    await page.getByRole("menuitem", { name: "简体中文" }).click();
    await button(page, "浅色主题").click();
    await expect(page.getByPlaceholder("输入访问令牌")).toBeVisible();
    await expect(button(page, "连接看板")).toBeVisible();
    await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  });
});

test("lost creation responses are retried once and a title edit preserves a concurrent deadline", async ({
  page,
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

test("named defaults, weekly preview, small screens and a concurrent pause", async ({
  page,
}) => {
  const projectId = call("create_project", { name: "Reminder planning" }).id;
  await open(page, projectId);
  await button(page, "提醒").click();
  await button(page, "渠道设置").click();
  await button(page, "添加渠道").click();
  await page.getByLabel("渠道名称").fill("Field team");
  await page
    .getByLabel("Webhook 地址", { exact: true })
    .fill("http://127.0.0.1:1/example-private");
  await button(page, "保存").click();
  await page.getByLabel("Field team", { exact: true }).check();
  await button(page, "保存").click();
  await button(page, "添加提醒").click();
  await expect(page.getByLabel("Field team", { exact: true })).toHaveCount(0);
  await button(page, "通知渠道").click();
  await expect(page.getByLabel("Field team", { exact: true })).toBeChecked();
  await page.keyboard.press("Escape");
  await page.getByLabel("标题", { exact: true }).fill("Weekly");
  await button(page, "快捷预设").click();
  await page.getByRole("button", { name: "每周一 09:00" }).click();
  await enterValue(page, "起始日期", "2099-01-07");
  await button(page, "时区").click();
  await page
    .getByRole("combobox", { name: "搜索城市或 UTC 偏移" })
    .fill("北京");
  await page.getByRole("option", { name: /上海/ }).click();
  await expect(button(page, "时区")).toContainText("UTC+08:00");
  const preview = page.locator(".runPreview");
  await preview.locator("summary").click();
  await expect(preview.locator("time:visible")).toHaveCount(3);
  await expect(preview.locator("time").first()).toContainText("周一");
  await page.setViewportSize({ width: 320, height: 568 });
  const dialog = page.getByRole("dialog").last();
  expect(
    await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  ).toBeTruthy();
  await expect(button(page, "保存")).toBeInViewport();
  await shot(page, "weekly-phone");
  await page.setViewportSize({ width: 1280, height: 840 });
  await shot(page, "weekly");
  await button(page, "保存").click();
  await expect(dialog).toHaveCount(0);
  const rules = () =>
    JSON.parse(cli("get", "/api/projects/" + projectId + "/reminders")).rules;
  const rule = rules()[0];
  expect(rule.spec.channelIds).toHaveLength(1);
  expect(JSON.stringify(rule)).not.toContain("example-private");
  await button(page, "编辑").click();
  await page.getByLabel("标题", { exact: true }).fill("Weekly review");
  call("rule_state", {
    projectId,
    ruleId: rule.id,
    version: rule.version,
    enabled: false,
  });
  await button(page, "合并修改").click();
  await button(page, "保存").click();
  await expect(dialog).toHaveCount(0);
  expect(rules()[0].enabled).toBe(0);
  expect(rules()[0].title).toBe("Weekly review");
});

test("a second device edits details without acquiring the CLI claim", async ({
  page,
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
  await expect(page.getByText("Investigating")).toBeVisible();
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

test("draft editing, custom titles, agenda navigation, corrections and archive", async ({
  page,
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

test.describe("Reminder editor access and cancellation", () => {
  test.use({
    locale: "en-US",
    colorScheme: "light",
    timezoneId: "America/Los_Angeles",
  });
  test("preview matches the CLI, protects a draft and supports weekly scheduling in both themes", async ({
    page,
  }) => {
    const projectId = call("create_project", { name: "Field observations" }).id;
    const schedule = {
      firstAt: "2099-01-07T15:00",
      frequency: "weekly",
      weekdays: [1],
      localTime: "09:00",
      timezone: "America/Los_Angeles",
      align: true,
    };
    const result = call("preview_rule", { rule: schedule });
    expect(result.runs.length).toBe(3);
    await page.goto(url + "/?project=" + projectId + "&view=reminders");
    await button(page, "New reminder").click();
    await page
      .getByLabel("Title", { exact: true })
      .fill("Review observation logs");
    await button(page, "Presets").click();
    await page.getByRole("button", { name: "Mondays 09:00" }).click();
    await enterValue(page, "Start date", "2099-01-07");
    await expect(page.locator(".runPreview time").first()).toContainText(
      "Jan 12, 2099",
    );
    page.once("dialog", (d) => d.dismiss());
    await page.keyboard.press("Escape");
    await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
      "Review observation logs",
    );
    await button(page, "Save").click();
    const rules = () =>
      JSON.parse(cli("get", "/api/projects/" + projectId + "/reminders")).rules;
    await expect.poll(() => rules()[0]?.nextAt).toBe(result.runs[0]);
    await button(page, "Pause").click();
    await expect(page.locator(".record")).toContainText("Disabled");
    await button(page, "Resume").click();
    await expect(page.locator(".record")).toContainText("Enabled");
    await button(page, "Duplicate").click();
    await button(page, "Presets").click();
    await page.getByRole("button", { name: "Mon–Fri 09:00" }).click();
    await expect(page.locator(".runPreview time:visible")).toHaveCount(1);
    await expect(page.locator(".previewDates time")).toHaveCount(3);
    await page
      .getByLabel("Title", { exact: true })
      .fill("Review new field notes");
    await page.getByLabel("Title", { exact: true }).blur();
    await expect(button(page, "Save")).toBeEnabled();
    await expect(page.locator(".runPreview time").first()).toBeVisible();
    await expect(page.locator(".runPreview time").first()).not.toContainText(
      "2099",
    );
    if (process.env.TRACKER_SHOTS)
      await page.getByRole("dialog").screenshot({
        path: join(process.env.TRACKER_SHOTS, "reminder-preview.png"),
        animations: "disabled",
      });
    page.once("dialog", (d) => d.accept());
    await page.keyboard.press("Escape");
    await button(page, "Dark theme").click();
    await page.setViewportSize({ width: 375, height: 740 });
    await button(page, "New reminder").click();
    await button(page, "Presets").click();
    await button(page, "In 15 min").click();
    await expect(page.locator(".runPreview time")).toHaveCount(1);
    const form = page.getByRole("dialog");
    expect(
      await form.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBeTruthy();
    await expect(button(page, "Save")).toBeInViewport();
    page.once("dialog", (d) => d.accept());
    await page.keyboard.press("Escape");
    await expect(form).toHaveCount(0);
    expect(rules().length).toBe(1);
  });
});

test.describe("Selection controls", () => {
  test.use({
    locale: "en-US",
    colorScheme: "light",
    timezoneId: "America/Los_Angeles",
  });
  async function capture(page: Page, selector: string, name: string) {
    if (process.env.TRACKER_SHOTS)
      await page.locator(selector).screenshot({
        path: join(process.env.TRACKER_SHOTS, name + ".png"),
        animations: "disabled",
      });
  }
  // Capture both the dialog and its portalled menu against the real board backdrop.
  async function capturePicker(page: Page, name: string) {
    if (!process.env.TRACKER_SHOTS) return;
    const boxes = await page
      .locator(".modal, .pickPanel")
      .evaluateAll((nodes) =>
        nodes.map((n) => n.getBoundingClientRect().toJSON()),
      );
    const x = Math.max(
      0,
      Math.floor(Math.min(...boxes.map((b) => b.left))) - 30,
    );
    const y = Math.max(
      0,
      Math.floor(Math.min(...boxes.map((b) => b.top))) - 30,
    );
    await page.screenshot({
      animations: "disabled",
      path: join(process.env.TRACKER_SHOTS, name + ".png"),
      clip: {
        x,
        y,
        width: Math.ceil(Math.max(...boxes.map((b) => b.right))) - x + 30,
        height: Math.ceil(Math.max(...boxes.map((b) => b.bottom))) - y + 30,
      },
    });
  }
  test("task and progress forms respect a server default and explicit assignees", async ({
    page,
  }) => {
    const projectId = call("create_project", { name: "Assignments" }).id;
    const [named, openTask] = call("create_tasks", {
      projectId,
      tasks: [
        { title: "Named", assignee: "Jo" },
        { title: "Open", assignee: "" },
      ],
    }).ids;
    await page.route("**/api/snapshot*", async (route) => {
      const response = await route.fetch();
      const snapshot = await response.json();
      await route.fulfill({
        response,
        json: { ...snapshot, defaultAssignee: "Alex" },
      });
    });
    await open(page, projectId);
    const owner = page.getByLabel("Assignee", { exact: true });
    await button(page, "New task").click();
    await expect(owner).toHaveValue("Alex");
    await page.getByLabel("Title", { exact: true }).fill("Default assignment");
    await button(page, "Create").click();
    await expect(
      page.locator(".ticket").filter({ hasText: "Default assignment" }),
    ).toContainText("Alex");

    for (const [id, name] of [
      [named, "Jo"],
      [openTask, "Alex"],
    ] as const) {
      await card(page, id).click();
      await button(page, "Claim task").click();
      await expect(owner).toHaveValue(name);
      await button(page, "Cancel").click();
      await expect(owner).toHaveCount(0);
      await button(page, "Close").click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
    await page.getByRole("button", { name: /Progress & decisions/ }).click();
    await button(page, "New entry").click();
    await expect(page.getByLabel("Content")).toHaveValue(/Owner · Alex/);
    await button(page, "Save draft").click();
    await expect(page.getByRole("alert")).toContainText("Add details");
  });

  test("keyboard calendar, recent owners, category menu and source search", async ({
    page,
  }) => {
    const projectId = call("create_project", { name: "Field survey" }).id;
    call("create_tasks", {
      projectId,
      tasks: [
        { title: "Check field notes", assignee: "Mia", category: "TEST" },
        { title: "Validate observations", assignee: "Alex", category: "DOC" },
        { title: "Confirm the survey route", assignee: "Sam" },
      ],
    });
    await open(page, projectId);
    await button(page, "New task").click();
    await page
      .getByLabel("Title", { exact: true })
      .fill("Publish the survey report");
    await page
      .getByLabel("Description", { exact: true })
      .fill("Include annotated maps and a table of verified observations.");
    await button(page, "Category").click();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(button(page, "Category")).toContainText("Testing");
    await button(page, "Category").click();
    await page.getByRole("option", { name: "Documentation" }).click();
    const owner = page.getByLabel("Assignee", { exact: true });
    await owner.click();
    await page.getByRole("option", { name: /Mia/ }).click();
    await expect(owner).toHaveValue("Mia");
    const due = button(page, "Due date");
    await enterValue(page, "Due date", "2028-02-28");
    await due.press("ArrowDown");
    await expect(page.locator(".dayGrid [aria-pressed=true]")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(due).toContainText("Feb 29, 2028");
    await due.click();
    await button(page, "Clear date").click();
    await expect(due).toContainText("Select a date");
    await due.click();
    await button(page, "Tomorrow").click();
    await expect(due).not.toContainText("Select a date");
    await enterValue(page, "Due date", "2028-03-04");
    await expect(page.locator(".taskOptions")).toHaveCount(0);
    await button(page, "Prerequisites").click();
    await expect(
      page.locator(".taskOptions").getByRole("textbox"),
    ).toBeFocused();
    await page.getByRole("checkbox", { name: /Check field notes/ }).check();
    await capture(page, ".taskPanel", "task-menu");
    await page.keyboard.press("Escape");
    await expect(button(page, "Prerequisites")).toContainText(
      "Check field notes",
    );
    await expect(button(page, "Prerequisites")).toBeFocused();
    await button(page, "Prerequisites").blur();
    await page.mouse.move(1, 1);
    await capture(page, ".modal", "task-editor");
    await button(page, "Create").click();
    await expect(page.locator(".ticket")).toHaveCount(4);
    await button(page, "Filter").click();
    await button(page, "Status").click();
    await page.getByRole("option", { name: /^To do/ }).click();
    await button(page, "Category").click();
    await page.getByRole("option", { name: "Documentation" }).click();
    await expect(page.locator(".ticket")).toHaveCount(2);
    await page.mouse.move(1, 1);
    await button(page, "Category").blur();
    await capture(page, ".menuForm", "filters");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /Progress & decisions/ }).click();
    await button(page, "New entry").click();
    await button(page, "Source task").click();
    await page.getByRole("combobox", { name: /task/i }).fill("survey route");
    await page.keyboard.press("Enter");
    await expect(button(page, "Source task")).toContainText(
      "Confirm the survey route",
    );
    await page.setViewportSize({ width: 320, height: 640 });
    await button(page, "Category").click();
    await page.keyboard.press("Escape");
    await expect(page.locator(".modal")).toHaveCount(1);
    await expect(page.locator(".pickPanel")).toHaveCount(0);
    expect(
      await page
        .locator(".modal")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBeTruthy();
  });
  test("switch pickers without losing the title or accepting partial dates and times", async ({
    page,
  }) => {
    const projectId = call("create_project", { name: "Planning session" }).id;
    await page.goto(url + "/?project=" + projectId + "&view=reminders");
    await button(page, "New reminder").click();
    const dialog = page.locator(".modal");
    const title = page.getByLabel("Title", { exact: true });
    await title.fill("Prepare for the field visit");
    await expect(dialog.locator(".propertyRow")).toHaveCount(5);
    await expect(page.locator(".pickPanel")).toHaveCount(0);
    await enterValue(page, "Start date", "2099-04-07");
    await button(page, "Start date").click();
    const date = page.getByRole("textbox", { name: "Start date" });
    await date.fill("2099-04-31");
    await date.press("Enter");
    await expect(button(page, "Set date")).toBeDisabled();
    await button(page, "Time").click();
    await expect(page.locator(".pickPanel")).toHaveCount(1);
    await expect(page.locator(".clockPanel")).toBeVisible();
    await expect(button(page, "Start date")).toContainText("Apr 7, 2099");
    const time = page.getByRole("textbox", { name: "Time", exact: true });
    await time.fill("25:55");
    await expect(page.getByRole("button", { name: /Set time/ })).toBeDisabled();
    await button(page, "12:00").click();
    await expect(button(page, "Time")).toContainText("12:00");
    await button(page, "Time").click();
    await time.fill("1730");
    await time.press("Escape");
    await expect(button(page, "Time")).toContainText("12:00");
    await expect(page.locator(".pickPanel")).toHaveCount(0);
    await button(page, "Repeat").click();
    await button(page, "Weekly").click();
    await button(page, "Mon").click();
    await expect(button(page, "Save")).toBeDisabled();
    await expect(dialog.getByRole("alert")).toContainText("weekday");
    await button(page, "Wed").click();
    await button(page, "Notify via").click();
    await expect(page.locator(".weekGrid")).toHaveCount(0);
    await page.getByRole("checkbox", { name: "Inbox", exact: true }).uncheck();
    await expect(button(page, "Save")).toBeDisabled();
    await page.getByRole("checkbox", { name: "Inbox", exact: true }).check();
    await page.keyboard.press("Escape");
    await expect(title).toHaveValue("Prepare for the field visit");
    await button(page, "Save").click();
    await expect(dialog).toHaveCount(0);
    const spec = JSON.parse(
      cli("get", "/api/projects/" + projectId + "/reminders"),
    ).rules[0].spec;
    expect(spec.firstAt).toBe("2099-04-07T12:00");
    expect(spec.weekdays).toEqual([3]);
  });
  test("Escape on the first focused frame dismisses only the active picker", async ({
    page,
  }) => {
    const id = call("create_project", { name: "Quick edit" }).id;
    await page.setViewportSize({ width: 375, height: 744 });
    await page.goto(url + "/?project=" + id + "&view=reminders");
    await button(page, "New reminder").click();
    await expect(page.locator(".ruleForm .runPreview time")).toBeVisible();
    for (const name of [
      "Start date",
      "Time",
      "Repeat",
      "Time zone",
      "Notify via",
    ]) {
      // Dispatch Escape as focus enters the portal, before deferred effects run.
      await page.evaluate(() => {
        const onFocus = (e: FocusEvent) => {
          if (
            !(e.target instanceof HTMLElement) ||
            !e.target.closest(".pickPanel")
          )
            return;
          window.removeEventListener("focusin", onFocus);
          e.target.dispatchEvent(
            new KeyboardEvent("keydown", {
              key: "Escape",
              bubbles: true,
              cancelable: true,
            }),
          );
        };
        window.addEventListener("focusin", onFocus);
      });
      await button(page, name).click();
      await expect(page.locator(".pickPanel")).toHaveCount(0);
      await expect(page.locator(".ruleForm")).toBeVisible();
      await expect(button(page, name)).toBeFocused();
    }
    await page.keyboard.press("Escape");
    await expect(page.locator(".modal")).toHaveCount(0);
  });
  test("time columns, zone search, exception, switches and live preview", async ({
    page,
  }) => {
    const projectId = call("create_project", {
      name: "Observation reports",
    }).id;
    await page.goto(url + "/?project=" + projectId + "&view=reminders");
    await button(page, "New reminder").click();
    await page
      .getByLabel("Title", { exact: true })
      .fill("Review the weekly field notes");
    await button(page, "Presets").click();
    await page.getByRole("button", { name: "Mon–Fri 09:00" }).click();
    await enterValue(page, "Start date", "2028-03-06");
    await expect(page.locator(".runPreview time").first()).toContainText(
      "Mar 6, 2028",
    );
    await expect(
      page.locator(".pickPanel,.dayGrid,.weekGrid,.targetList"),
    ).toHaveCount(0);
    await page.mouse.move(1, 1);
    await button(page, "Start date").blur();
    await capture(page, ".modal", "calendar-preview");
    await button(page, "Start date").click();
    await expect(page.locator(".dayGrid [data-mark=true]")).toHaveCount(3);
    await capture(page, ".datePanel", "date-menu");
    await capturePicker(page, "open-calendar");
    await page.keyboard.press("Escape");
    await expect(button(page, "Start date")).toBeFocused();
    await button(page, "Repeat").click();
    await capture(page, ".repeatPanel", "repeat-menu");
    await capturePicker(page, "open-repeat");
    await page.keyboard.press("Escape");
    await button(page, "Time").click();
    const unit = (name: string) =>
      page.getByRole("listbox", { name, exact: true });
    await unit("Hour").getByRole("option", { name: "10", exact: true }).click();
    await unit("Minute")
      .getByRole("option", { name: "30", exact: true })
      .click();
    await capture(page, ".clockPanel", "clock");
    await page.getByRole("button", { name: /Set time/ }).click();
    await expect(button(page, "Time")).toContainText("10:30");
    await button(page, "Time zone").click();
    const search = page.getByRole("combobox", {
      name: "Search cities or UTC offsets",
    });
    await search.fill("Tokyo");
    await page.keyboard.press("Enter");
    await expect(button(page, "Time zone")).toContainText("Tokyo");
    await page.locator(".runPreview summary").click();
    await expect(page.locator(".previewDates small:visible")).toHaveCount(3);
    await expect(page.locator(".previewDates th")).toHaveText([
      "Tokyo",
      "Local · Los Angeles",
    ]);
    await expect(page.locator(".previewDates tbody tr").first()).toContainText(
      "Mar 5, 2028",
    );
    const exception = page.getByRole("switch", { name: /different first run/ });
    await button(page, "Repeat").click();
    await exception.check();
    await page.keyboard.press("Escape");
    await enterValue(page, "First run time", "13:15");
    await expect(page.locator(".runPreview time").first()).toContainText(
      "13:15",
    );
    await button(page, "Time zone").click();
    await search.fill("UTC+9");
    await expect(page.getByRole("option", { name: /Tokyo/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".modal")).toHaveCount(1);
    await button(page, "Save").click();
    await expect(page.locator(".modal")).toHaveCount(0);
    const saved = JSON.parse(
      cli("get", "/api/projects/" + projectId + "/reminders"),
    ).rules[0].spec;
    expect([saved.localTime, saved.firstAt, saved.timezone]).toEqual([
      "10:30",
      "2028-03-06T13:15",
      "Asia/Tokyo",
    ]);
    await button(page, "Dark theme").click();
    await button(page, "Edit").click();
    await button(page, "Repeat").click();
    await expect(exception).toBeChecked();
    await exception.uncheck();
    await page.keyboard.press("Escape");
    await page.mouse.move(1, 1);
    await expect(page.locator(".runPreview time").first()).toContainText(
      "10:30",
    );
    await button(page, "Repeat").blur();
    await page.locator(".runPreview summary").click();
    await page.locator(".runPreview summary").blur();
    await page.mouse.move(1, 1);
    await capture(page, ".modal", "dark-preview");
    await page.locator(".runPreview summary").click();
    await page.setViewportSize({ width: 360, height: 680 });
    await button(page, "Start date").click();
    await expect(page.locator(".datePanel")).toBeVisible();
    await shot(page, "dark-calendar-phone");
    await button(page, "Next month").click();
    await page.keyboard.press("Escape");
    await expect(page.locator(".modal")).toHaveCount(1);
    await button(page, "Time zone").click();
    await search.fill("New York");
    await page.getByRole("option", { name: /New York/ }).click();
    await expect(button(page, "Time zone")).toContainText("New York");
    await expect(button(page, "Save")).toBeInViewport();
  });
});

test.describe("Touch selection", () => {
  test.use({
    locale: "zh-TW",
    colorScheme: "dark",
    viewport: { width: 320, height: 568 },
    hasTouch: true,
  });
  test("compact date and time pickers on a narrow touch screen", async ({
    page,
  }) => {
    const projectId = call("create_project", { name: "Touch test" }).id;
    await page.goto(url + "/?project=" + projectId + "&view=reminders");
    await button(page, "新增提醒").tap();
    await page.getByLabel("標題", { exact: true }).fill("確認本週的實驗記錄");
    await button(page, "快速預設").tap();
    await page.getByRole("button", { name: "週一至週五 09:00" }).tap();
    await expect(button(page, "重複")).toContainText("週一至週五");
    await expect(page.locator(".pickPanel")).toHaveCount(0);
    for (const row of ["開始日期", "提醒時間", "重複", "時區", "通知管道"]) {
      await button(page, row).tap();
      const pane = page.locator(".pickPanel");
      await expect(pane).toHaveCount(1);
      await expect(pane).toBeInViewport({ ratio: 0.97 });
      expect(
        await pane.evaluate((n) => n.scrollWidth <= n.clientWidth + 1),
      ).toBeTruthy();
      if (row === "開始日期" || row === "提醒時間") {
        expect(
          await pane.evaluate((n) => n.scrollHeight <= n.clientHeight + 1),
        ).toBeTruthy();
        if (row === "提醒時間") {
          const positions = await pane
            .locator(".wheel [aria-selected=true]")
            .evaluateAll((nodes) =>
              nodes.map((n) => n.getBoundingClientRect().top),
            );
          expect(Math.abs(positions[1] - positions[0])).toBeLessThan(2);
        }
        await shot(page, row === "開始日期" ? "touch-date" : "touch-time");
        await pane.getByRole("button", { name: "關閉" }).tap();
        await expect(pane).toHaveCount(0);
        continue;
      }
      await page.keyboard.press("Escape");
      await expect(pane).toHaveCount(0);
    }
    await expect(page.locator(".modal")).toHaveCount(1);
    await expect(page.getByLabel("標題", { exact: true })).toHaveValue(
      "確認本週的實驗記錄",
    );
    await shot(page, "touch-closed");
  });
});

test.describe("Personal workspace", () => {
  test.use({
    locale: "en-US",
    timezoneId: "America/Los_Angeles",
    colorScheme: "light",
    viewport: { width: 1240, height: 820 },
  });
  test("day planning across projects, checklist, and scheduled feedback", async ({
    page,
  }) => {
    const projectId = call("create_project", { name: "Field research" }).id;
    const second = call("create_project", { name: "Data analysis" }).id;
    const [id] = call("create_tasks", {
      projectId,
      tasks: [
        { title: "Review field notes", due: "2099-04-06" },
        { title: "Plan next interview" },
      ],
    }).ids;
    call("create_tasks", {
      projectId: second,
      tasks: [{ title: "Compare recent samples" }],
    });
    await open(page, projectId);
    await card(page, id).click();
    await button(page, "Add an item").click();
    await page
      .getByRole("textbox", { name: "Add an item" })
      .fill("Confirm transcript");
    await page.getByRole("textbox", { name: "Add an item" }).press("Enter");
    await page.getByRole("checkbox", { name: "Confirm transcript" }).check();
    await expect(page.locator(".taskExtras")).toContainText([
      "1/1",
      "Waiting for feedback",
    ]);
    await button(page, "Request follow-up").click();
    await page.getByLabel("Waiting for whom?").fill("Morgan");
    await page.getByLabel("What are you waiting for?").fill("Interview memo");
    await button(page, "Save").click();
    await expect(page.locator(".followMini")).toContainText("Interview memo");
    await shot(page, "task-personal");
    await button(page, "Close").click();
    await expect(card(page, id)).toContainText("1/1");
    await page
      .locator("nav")
      .getByRole("button", { name: "Today", exact: true })
      .click();
    const row = (q: string) =>
      page.locator(".dailyItem").filter({ hasText: q });
    await expect(page.locator(".dailyPage")).toBeVisible();
    if ((await page.locator(".dayFind").count()) === 0)
      await button(page, "Choose tasks").click();
    for (const title of ["Review field notes", "Compare recent samples"]) {
      await row(title).getByRole("button", { name: "Add to today" }).click();
      await expect(
        row(title).getByRole("button", { name: "Pin to top" }),
      ).toBeVisible();
    }
    await row("Compare recent")
      .getByRole("button", { name: "Plan options" })
      .click();
    await page.getByRole("menuitem", { name: "Move up" }).click();
    await expect(page.locator(".dailyItem").first()).toContainText(
      "Compare recent",
    );
    await row("Review field")
      .getByRole("button", { name: "Pin to top" })
      .click();
    await expect(page.locator(".dailyItem").first()).toContainText(
      "Review field",
    );
    await page.reload();
    await expect(
      row("Review field").getByRole("button", { name: "Unpin" }),
    ).toBeVisible();
    await shot(page, "today");
    await row("Review field")
      .getByRole("button", { name: "Move to tomorrow" })
      .click();
    await expect(
      row("Review field").getByRole("button", { name: "Add to today" }),
    ).toBeVisible();
    expect(
      JSON.parse(cli("get", "/api/projects/" + projectId + "/tasks/" + id)).due,
    ).toBe("2099-04-06");
    await button(page, "Next day").click();
    const next = new URL(page.url()).searchParams.get("day")!;
    expect(next).toBe(
      JSON.parse(cli("get", "/api/projects/" + projectId + "/tasks/" + id))
        .planDate,
    );
    await row("Review field").locator(".dayGrip + .openDaily").click();
    await expect(page.locator(".followMini")).toContainText("Interview memo");
    await button(page, "Close").click();
    await expect(
      row("Review field").getByRole("button", { name: "Pin to top" }),
    ).toBeVisible();
    expect(new URL(page.url()).searchParams.get("day")).toBe(next);
    await button(page, "Quick add").click();
    const dateLabel = await button(page, "Plan date").textContent();
    expect(dateLabel).toContain(
      new Date(next + "T12:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
    );
    await button(page, "Cancel").click();
    await button(page, "Waiting for feedback").click();
    await expect(row("Interview memo")).toBeVisible();
    await button(page, "Edit follow-up").click();
    await page
      .getByLabel("What are you waiting for?")
      .fill("Updated transcript");
    await button(page, "Save").click();
    await expect(row("Updated transcript")).toBeVisible();
    await page.setViewportSize({ width: 360, height: 740 });
    await expect(page.locator(".dailyPage")).toBeInViewport();
    expect(
      await page
        .locator(".dailyScroll")
        .evaluate((x) => x.scrollWidth <= x.clientWidth + 1),
    ).toBeTruthy();
    await button(page, "Reply received").click();
    await expect(row("Updated transcript")).toHaveCount(0);
  });
});

test("quick capture previews Chinese time, supports corrections and attaches one local reminder", async ({
  page,
}) => {
  const projectId = call("create_project", { name: "Paper notes" }).id;
  const other = call("create_project", { name: "Review group" }).id;
  await open(page, projectId);
  await button(page, "快速录入").click();
  const raw = page.getByLabel("任务、时间和项目");
  await raw.fill("明天下午三点跟 Alex 确认实验结果 #Review group");
  await expect(page.getByLabel("任务标题", { exact: true })).toHaveValue(
    "跟 Alex 确认实验结果",
  );
  await expect(button(page, "所属项目")).toContainText("Review group");
  await expect(button(page, "提醒时间")).toContainText("15:00");
  await page.getByLabel("任务标题", { exact: true }).fill("核对结论");
  await button(page, "创建任务").click();
  await expect(raw).toHaveCount(0);
  const snap = JSON.parse(cli("get", "/api/snapshot?project=" + other));
  const task = snap.board.columns.TODO[0];
  expect(task.title).toBe("核对结论");
  expect(task.due).toBe("");
  expect(snap.reminders.rules).toHaveLength(1);
  expect(snap.reminders.rules[0].spec.firstAt).toBe(task.planDate + "T15:00");
  expect(snap.reminders.rules[0].spec.board).toBe(true);
  expect(snap.reminders.rules[0].spec.channelIds).toEqual([]);
});

test.describe("Command menu", () => {
  test.use({
    locale: "en-US",
    colorScheme: "dark",
    viewport: { width: 1220, height: 810 },
    timezoneId: "America/Los_Angeles",
  });
  test("keyboard navigation, cross-project search, capture and reminders", async ({
    page,
  }) => {
    const projectId = call("create_project", { name: "Field study" }).id;
    const [id] = call("create_tasks", {
      projectId,
      tasks: [{ title: "Review annotations" }],
    }).ids;
    call("submit_knowledge_draft", {
      projectId,
      kind: "DECISION",
      title: "Survey checklist",
      content: "Use the verified transcripts",
    });
    await page.goto(url);
    await expect(
      page.getByRole("heading", { name: "Project overview", exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Meta+k");
    const input = page.getByRole("combobox", { name: "Command menu" });
    await expect(input).toBeFocused();
    await input.press("ArrowDown");
    await expect(page.getByRole("option", { selected: true })).toContainText(
      "New reminder",
    );
    await shot(page, "command-menu");
    await input.press("Escape");
    await expect(input).toHaveCount(0);
    await page.keyboard.press("Control+k");
    await input.fill("verified transcripts");
    await page.getByRole("option", { name: /Survey checklist/ }).click();
    await expect(
      page.locator(".record").filter({ hasText: "Survey checklist" }),
    ).toBeVisible();
    await button(page, "Command menu").click();
    await input.fill("#" + id);
    await expect(page.getByRole("option", { selected: true })).toContainText(
      "Review annotations",
    );
    await input.press("Enter");
    await expect(page.getByRole("dialog")).toContainText("Review annotations");
    await button(page, "Close").click();
    await button(page, "Command menu").click();
    await page.getByRole("option", { name: "New reminder" }).click();
    await expect(page.getByRole("dialog")).toContainText("New reminder");
    await button(page, "Cancel").click();
    await page.keyboard.press("Control+k");
    await input.fill("Review new findings tomorrow at 3 pm");
    await page.getByRole("option", { name: /Add “Review new/ }).click();
    await expect(page.getByLabel("Task title", { exact: true })).toHaveValue(
      "Review new findings",
    );
    await expect(button(page, "Remind at")).toContainText("15:00");
    await shot(page, "quick-add");
    await page.setViewportSize({ width: 360, height: 720 });
    expect(
      await page
        .getByRole("dialog")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBeTruthy();
    await button(page, "Create task").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await button(page, "Command menu").click();
    await expect(input).toBeFocused();
    const box = await page.getByRole("dialog").boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(361);
  });
});

test.describe("Research workspace", () => {
  test.use({
    locale: "en-US",
    colorScheme: "light",
    viewport: { width: 1240, height: 810 },
    timezoneId: "America/Los_Angeles",
  });
  test("project resources infer type and keep directory paths inert", async ({
    page,
  }) => {
    const projectId = call("create_project", { name: "Benchmark archive" }).id;
    for (const [name, kind, link] of [
      ["Evaluation code", "github", "https://github.com/example/evaluation"],
      ["Paper draft", "overleaf", "https://www.overleaf.com/project/example"],
      [
        "Reference set",
        "drive",
        "https://drive.google.com/drive/folders/example",
      ],
    ])
      call("save_resource", { projectId, name, kind, url: link });
    await open(page, projectId);
    await button(page, "Resources").click();
    await expect(
      page.getByRole("link", { name: /Evaluation code/ }),
    ).toHaveAttribute("target", "_blank");
    await button(page, "Add resource").click();
    await page.getByLabel("Resource name").fill("Checkpoints");
    await page.getByLabel("Web address").fill("cluster:~/runs/baseline");
    await expect(button(page, "Type")).toContainText("Directory");
    await page.getByRole("switch", { name: "Pin resource" }).check();
    await button(page, "Save").click();
    await expect(page.locator(".labRow").first()).toContainText("Checkpoints");
    await expect(page.getByRole("link", { name: /Checkpoints/ })).toHaveCount(
      0,
    );
    await page.getByRole("button", { name: /Checkpoints/ }).click();
    await expect(page.locator(".labPath")).toContainText("cluster:");
    await shot(page, "resources");
    await button(page, "Unpin resource").click();
    await expect(button(page, "Unpin resource")).toHaveCount(0);
    await page
      .locator(".labRow")
      .filter({ hasText: "Checkpoints" })
      .getByRole("button", { name: "More actions" })
      .click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    await page.getByLabel("Resource name").fill("Run outputs");
    await button(page, "Save").click();
    await expect(
      page.locator(".labRow").filter({ hasText: "Run outputs" }),
    ).toBeVisible();
  });
});

test.describe("Research workspace", () => {
  test.use({
    locale: "en-US",
    colorScheme: "dark",
    viewport: { width: 1240, height: 810 },
    timezoneId: "America/Los_Angeles",
  });
  test("experiment editor preserves prior plans and archives results independently", async ({
    page,
  }) => {
    const projectId = call("create_project", { name: "Inference latency" }).id;
    const [id] = call("create_tasks", {
      projectId,
      tasks: [{ title: "M1 · Measure throughput" }],
    }).ids;
    await open(page, projectId);
    await button(page, "Experiments").click();
    await button(page, "New experiment").click();
    await page.getByLabel("Experiment name").fill("Batch size sweep");
    await page
      .getByLabel("Hypothesis")
      .fill("Larger batches improve throughput at a fixed latency budget.");
    await button(page, "Source task").click();
    await page.getByRole("option", { name: /Measure throughput/ }).click();
    await page.getByText("Setup and criteria", { exact: true }).click();
    for (const [label, text] of [
      ["Configuration", "Batch size 8, 1,000 samples"],
      ["Baseline", "Batch size 1"],
      ["Metrics", "Throughput and p95 latency"],
      ["Success criteria", "p95 under 50 ms"],
    ])
      await page.getByLabel(label, { exact: true }).fill(text);
    await button(page, "Save").click();
    await expect(page.locator(".observation")).toContainText("Batch size 1");
    await button(page, "Edit experiment").click();
    await page.getByText("Results and conclusion", { exact: true }).click();
    await page
      .getByLabel("Observed results")
      .fill("124 samples/s, p95 of 42 ms");
    await page
      .getByLabel("Conclusion", { exact: true })
      .fill("Throughput increased within the latency budget.");
    await page
      .getByLabel("Next step", { exact: true })
      .fill("Test a longer sequence.");
    await page.getByText("Results and conclusion", { exact: true }).click();
    await page.getByText("Compute and tracking", { exact: true }).click();
    await page.getByLabel("GPU model and count").fill("1 × A100");
    await page.getByLabel("GPU hours", { exact: true }).fill("2.5");
    await page
      .getByLabel("W&B run URL")
      .fill("https://wandb.ai/example/latency/runs/test");
    await button(page, "Save").click();
    await expect(page.locator(".observation")).toContainText("124 samples/s");
    await expect(page.locator(".expBody")).toContainText("#" + id);
    await shot(page, "experiments");
    await button(page, "Earlier versions").click();
    await page.getByText(/Version 1 ·/).click();
    await expect(page.locator(".expSection .observation")).not.toContainText(
      "124 samples/s",
    );
    await button(page, "More actions").click();
    await page.getByRole("menuitem", { name: "Archive experiment" }).click();
    await expect(page.locator(".expRow")).toHaveCount(0);
    await button(page, "Experiment status").click();
    await page.getByRole("option", { name: "Archived" }).click();
    await button(page, "More actions").click();
    await page.getByRole("menuitem", { name: "Restore" }).click();
    await expect(page.locator(".expRow")).toHaveCount(0);
    const rows = JSON.parse(
      cli("get", "/api/projects/" + projectId + "/experiments"),
    );
    expect(rows[0].gpuHours).toBe(2.5);
    expect(rows[0].archived).toBe(0);
  });
});

test.describe("Research workspace", () => {
  test.use({
    locale: "en-US",
    colorScheme: "light",
    viewport: { width: 1240, height: 810 },
    timezoneId: "America/Los_Angeles",
  });
  test("timeline combines milestones, observations and published decisions with source links", async ({
    page,
  }) => {
    const projectId = call("create_project", { name: "Sampling windows" }).id;
    call("create_tasks", {
      projectId,
      tasks: [
        { title: "M1 · Collect pilot samples" },
        { title: "Verify sampling protocol" },
      ],
    });
    const draft = call("submit_knowledge_draft", {
      projectId,
      title: "Sampling window",
      kind: "DECISION",
      content: "Use a two-hour window for the afternoon survey.",
    });
    call("review_knowledge", {
      projectId,
      knowledgeId: draft.id,
      expectedRevision: 1,
      status: "ACTIVE",
    });
    call("submit_knowledge_draft", {
      projectId,
      title: "Pending choice",
      kind: "DECISION",
      content: "Not reviewed",
    });
    const day = new Date().toLocaleDateString("sv-SE", {
      timeZone: "America/Los_Angeles",
    });
    call("save_experiment", {
      projectId,
      title: "Coverage study",
      experiment: {
        day,
        hypothesis: "Longer walks increase coverage.",
        results: "Coverage increased by 12%.",
      },
    });
    await open(page, projectId);
    await button(page, "Timeline").click();
    await expect(page.locator(".lineEvent")).toHaveCount(4);
    await expect(page.locator(".lineEvent.milestone")).toContainText("M1");
    await expect(page.locator(".labPage")).not.toContainText("Pending choice");
    await shot(page, "timeline");
    await button(page, "Event type").click();
    await page.getByRole("option", { name: "Experiment", exact: true }).click();
    await expect(page.locator(".lineEvent")).toHaveCount(1);
    await page.locator(".lineEvent").click();
    await expect(page.locator(".observation")).toContainText("12%");
    await page.goBack();
    await page.locator(".lineEvent.decision").click();
    await expect(page.locator("#entry-" + draft.id)).toContainText("two-hour");
  });
});

test.describe("Research workspace", () => {
  test.use({
    locale: "en-US",
    colorScheme: "dark",
    viewport: { width: 1240, height: 810 },
    timezoneId: "America/Los_Angeles",
  });
  test("health explains deadlines and missing actions on a narrow screen", async ({
    page,
  }) => {
    const projectId = call("create_project", { name: "Schedule review" }).id;
    call("create_project", { name: "Pending kickoff" });
    const [id] = call("create_tasks", {
      projectId,
      tasks: [{ title: "Prepare draft", due: "2020-01-01" }],
    }).ids;
    await page.goto(url + "?view=health");
    const first = page
      .locator(".healthEntry")
      .filter({ hasText: "Schedule review" });
    await expect(first).toContainText("Overdue");
    await expect(
      page.locator(".healthEntry").filter({ hasText: "Pending kickoff" }),
    ).toContainText("No next step");
    await first.locator(".healthProject").click();
    await shot(page, "health");
    await page.setViewportSize({ width: 340, height: 720 });
    expect(
      await page
        .locator(".labScroll")
        .evaluate((x) => x.scrollWidth <= x.clientWidth + 1),
    ).toBeTruthy();
    await first.getByText("Prepare draft", { exact: false }).click();
    await expect(page.getByRole("dialog")).toContainText("Prepare draft");
    expect(page.url()).toContain("task=" + id);
    await button(page, "Close").click();
    await expect(page.locator(".healthEntry").first()).toBeVisible();
    await button(page, "Health signal").click();
    await page.getByRole("option", { name: "No next step" }).click();
    await expect(first).toHaveCount(0);
  });
});

test.describe("Research workspace", () => {
  test.use({
    locale: "en-US",
    colorScheme: "light",
    viewport: { width: 1240, height: 810 },
    timezoneId: "America/Los_Angeles",
  });
  test("weekly report assembles sourced observations and protects saved drafts", async ({
    page,
  }) => {
    const projectId = call("create_project", { name: "Pilot review" }).id;
    const other = call("create_project", { name: "Storage audit" }).id;
    const [first, second] = call("create_tasks", {
      projectId,
      tasks: [
        { title: "M1 · Verify labels" },
        { title: "Prepare next sample" },
      ],
    }).ids;
    const day = new Date().toLocaleDateString("sv-SE", {
      timeZone: "America/Los_Angeles",
    });
    const tomorrow = new Date(Date.now() + 86400000).toLocaleDateString(
      "sv-SE",
      { timeZone: "America/Los_Angeles" },
    );
    call("claim_task", { taskId: first, expectedVersion: 1, assignee: "Jo" });
    call("complete_task", {
      taskId: first,
      expectedVersion: 2,
      summary: "Validated 40 examples",
      verificationResults: [{ name: "Spot check", result: "PASSED" }],
    });
    call("plan_task", {
      taskId: second,
      expectedVersion: 1,
      planDate: tomorrow,
    });
    call("save_followup", {
      taskId: second,
      expectedVersion: 2,
      person: "Morgan",
      title: "Consent checklist",
      firstAt: tomorrow + "T16:00",
      timezone: "America/Los_Angeles",
    });
    call("save_experiment", {
      projectId,
      title: "Sampling trial",
      experiment: {
        day,
        hypothesis: "Wider coverage",
        conclusion: "Coverage improved",
        results: "8 more sites",
      },
    });
    call("save_experiment", {
      projectId: other,
      title: "Disk check",
      experiment: { day, hypothesis: "Keep space", results: "Within budget" },
    });
    const note = call("submit_knowledge_draft", {
      projectId,
      title: "Sample selection",
      kind: "DECISION",
      content: "Keep 20% for evaluation.",
    });
    call("review_knowledge", {
      projectId,
      knowledgeId: note.id,
      expectedRevision: 1,
      status: "ACTIVE",
    });
    await page.goto(url + "?view=weekly");
    await expect(page.locator(".weekRows")).toContainText("Disk check");
    await button(page, "Report scope").click();
    await page.getByRole("option", { name: "Pilot review" }).click();
    const list = page.locator(".weekRows");
    await expect(list).not.toContainText("Disk check");
    for (const s of [
      "Coverage improved",
      "Validated 40",
      "Consent checklist",
      "Sample selection",
      "Plan date",
    ])
      await expect(list).toContainText(s);
    await shot(page, "weekly-report");
    await button(page, "Edit draft").click();
    const editor = page.getByLabel("Report text");
    await expect(editor).toHaveValue(/8 more sites/);
    await editor.fill((await editor.inputValue()) + "\nReviewed by Jo");
    await button(page, "Save draft").click();
    await expect(page.locator(".weeklyText")).toContainText("Reviewed by Jo");
    await page.reload();
    await expect(page.locator(".weeklyText")).toContainText("Reviewed by Jo");
    await button(page, "Review latest records").click();
    await expect(list).toContainText("Validated 40");
    await button(page, "More actions").click();
    const download = page.waitForEvent("download");
    await page.getByRole("menuitem", { name: "Download Markdown" }).click();
    expect((await download).suggestedFilename()).toContain("weekly-");
    await page.setViewportSize({ width: 340, height: 740 });
    expect(
      await page
        .locator(".labScroll")
        .evaluate((x) => x.scrollWidth <= x.clientWidth + 1),
    ).toBeTruthy();
    await page.getByText("Sampling trial", { exact: true }).click();
    await expect(page.locator(".observation")).toContainText("8 more sites");
  });
});

test.describe("Research workspace", () => {
  test.use({
    locale: "en-US",
    colorScheme: "dark",
    viewport: { width: 360, height: 810 },
    timezoneId: "America/Los_Angeles",
  });
  test("command search opens research records and selects a project on mobile", async ({
    page,
  }) => {
    const projectId = call("create_project", { name: "Energy study" }).id;
    call("save_experiment", {
      projectId,
      title: "Peak power",
      experiment: {
        day: "2027-01-01",
        hypothesis: "Measure load",
        results: "Unique watts result",
      },
    });
    call("save_resource", {
      projectId,
      kind: "paper",
      name: "Measurement handbook",
      url: "https://example.org/guide",
    });
    await page.goto(url);
    await expect(page.locator(".overview")).toBeVisible();
    const input = page.getByRole("combobox", { name: "Command menu" });
    await page.keyboard.press("Meta+k");
    await input.fill("experiments");
    await page
      .getByRole("option", { name: "Experiments", exact: true })
      .click();
    await page
      .getByRole("option", { name: "Energy study", exact: true })
      .click();
    await expect(page.locator(".expRow")).toContainText("Peak power");
    await page.keyboard.press("Control+k");
    await input.fill("Measurement handbook");
    await page
      .getByRole("option", { name: /Measurement handbook.*Energy study/ })
      .first()
      .click();
    await expect(page.locator(".labRow.focused")).toContainText(
      "Measurement handbook",
    );
    await page.keyboard.press("Meta+k");
    await input.fill("Unique watts");
    await page
      .getByRole("option", { name: /Peak power/ })
      .first()
      .click();
    await expect(page.locator(".observation")).toContainText(
      "Unique watts result",
    );
    expect(
      await page
        .locator(".labScroll")
        .evaluate((x) => x.scrollWidth <= x.clientWidth + 1),
    ).toBeTruthy();
  });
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

test.describe("Research workspace", () => {
  test.use({
    locale: "en-US",
    colorScheme: "light",
    viewport: { width: 1240, height: 810 },
    timezoneId: "America/Los_Angeles",
  });
  test("a concurrent weekly edit retains both texts until the conflict is resolved", async ({
    page,
  }) => {
    const projectId = call("create_project", { name: "Editorial review" }).id;
    const path =
      "/api/weekly?project=" + projectId + "&timezone=America%2FLos_Angeles";
    const report = JSON.parse(cli("get", path));
    const save = (content: string, expectedVersion: number) =>
      call("save_weekly", {
        projectId,
        content,
        progressDate: report.end,
        expectedVersion,
      });
    save("First revision", 0);
    await page.goto(url + "/?view=weekly&scope=" + projectId);
    await button(page, "Edit draft").click();
    const editor = page.getByLabel("Report text");
    await editor.fill("Review my edits");
    save("Remote update", 1);
    await expect(page.getByRole("alert")).toContainText("Remote update");
    await expect(editor).toHaveValue("Review my edits");
    await expect(button(page, "Save draft")).toBeDisabled();
    await button(page, "Keep draft on latest version").click();
    await button(page, "Save draft").click();
    await expect(page.locator(".weeklyText")).toContainText("Review my edits");
    expect(JSON.parse(cli("get", path)).draft.version).toBe(3);
  });
});

test.describe("Workspace undo", () => {
  test.use({ locale: "en-US" });
  test("the undo shortcut follows navigation and leaves text editing alone", async ({
    page,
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

test.describe("Batch edits", () => {
  test.use({ locale: "en-US" });
  test("change two cards, schedule their alerts and undo them together", async ({
    page,
  }) => {
    const projectId = call("create_project", { name: "Calibration series" }).id;
    call("create_tasks", {
      projectId,
      tasks: [{ title: "Initial pass" }, { title: "Validation pass" }],
    });
    await open(page, projectId);
    await button(page, "Select tasks").click();
    await button(page, "Select visible").click();
    await button(page, "Edit selected tasks").click();
    await page.getByText("Change plan date", { exact: true }).click();
    await page.getByText("Change due date", { exact: true }).click();
    await page.getByText("Add inbox reminders", { exact: true }).click();
    await button(page, "Category").click();
    await page.getByRole("option", { name: "Testing", exact: true }).click();
    await shot(page, "batch");
    await button(page, "Apply changes").click();
    await expect(page.locator(".ticket .tag")).toHaveText([
      "Testing",
      "Testing",
    ]);
    await expect(page.locator(".ticket time")).toHaveCount(2);
    await button(page, "Select tasks").click();
    await button(page, "Select visible").click();
    await button(page, "Edit selected tasks").click();
    await button(page, "Inbox reminder").click();
    await page.getByRole("option", { name: "Clear upcoming alerts" }).click();
    await button(page, "Apply changes").click();
    await expect(page.locator(".batchForm")).toHaveCount(0);
    const active = async () =>
      (
        (
          await (
            await page.request.get(
              url + "/api/projects/" + projectId + "/reminders",
            )
          ).json()
        ).rules as { enabled: number }[]
      ).filter((x) => x.enabled).length;
    await expect.poll(active).toBe(0);
    await button(page, "Undo").click();
    await expect.poll(active).toBe(2);
    await button(page, "Undo").click();
    await expect(page.locator(".ticket time")).toHaveCount(0);
    await expect(page.locator(".ticket .tag")).toHaveText(["Other", "Other"]);
  });
});

test.describe("Saved board views", () => {
  test.use({ locale: "en-US", colorScheme: "light" });
  test("apply a named filter and deadline order after a reload", async ({
    page,
  }) => {
    const projectId = call("create_project", { name: "Verification queue" }).id;
    call("create_tasks", {
      projectId,
      tasks: [
        { title: "Review appendix", due: "2032-07-07" },
        { title: "Prototype" },
        { title: "Review draft", due: "2032-07-01" },
      ],
    });
    await open(page, projectId);
    await page.locator(".toolbar input").first().fill("Review");
    await page
      .getByRole("button", { name: /^Filter/ })
      .first()
      .click();
    await button(page, "Sort by").click();
    await page.getByRole("option", { name: "Due date" }).click();
    await button(page, "Save as view").click();
    await page.getByLabel("View name").fill("Review deadlines");
    await button(page, "Save as view").click();
    await expect(button(page, "Review deadlines")).toBeVisible();
    await shot(page, "saved-views");
    await page.reload();
    await button(page, "Filter").click();
    await button(page, "Review deadlines").click();
    await expect(page.locator(".card-title")).toHaveText([
      "Review draft",
      "Review appendix",
    ]);
  });
});

test.describe("Calendar navigation", () => {
  test.use({
    locale: "en-US",
    colorScheme: "light",
    timezoneId: "America/New_York",
  });
  test("switch month, week and day and return to the task date", async ({
    page,
  }) => {
    const projectId = call("create_project", { name: "Artifact review" }).id;
    call("quick_add", {
      projectId,
      title: "Reproduce metrics",
      planDate: "2034-04-04",
      firstAt: "2034-04-04T11:00",
      timezone: "America/New_York",
    });
    call("create_tasks", {
      projectId,
      tasks: [
        { title: "Submit revision", due: "2034-04-12" },
        { title: "Update baseline", due: "2034-04-06" },
        { title: "Archive results", due: "2034-04-24" },
      ],
    });
    await page.goto(url + "/?view=calendar&day=2034-04-04");
    await button(page, "Projects").click();
    await page
      .getByRole("option", { name: "Artifact review", exact: true })
      .click();
    await expect(page.locator(".calChip")).toHaveCount(5);
    await shot(page, "calendar");
    await button(page, "Week").click();
    await expect(page.locator(".calAgenda")).toHaveCount(7);
    await button(page, "Day").click();
    await expect(page.locator(".calAgenda>button")).toHaveCount(2);
    await page.locator(".calAgenda>button").first().click();
    await expect(page.locator(".details")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".calAgenda>button")).toHaveCount(2);
    await page.setViewportSize({ width: 320, height: 740 });
    await button(page, "Month").click();
    await expect(page.locator(".calDots i")).toHaveCount(5);
    await enterValue(page, "Jump to date", "2034-04-12");
    await expect(page.locator(".calAgenda")).toContainText("Submit revision");
    await page.locator(".calAgenda .labIcon").click();
    await expect(page.getByRole("dialog")).toContainText("Artifact review");
    await page.keyboard.press("Escape");
    expect(
      await page
        .locator(".labScroll")
        .evaluate((n) => n.scrollWidth <= n.clientWidth + 1),
    ).toBeTruthy();
  });
});

test.describe("Cross-device drafts", () => {
  test.use({ locale: "en-US" });
  test("resume in another session without clobbering a concurrent draft", async ({
    page,
    browser,
  }) => {
    const id = call("create_project", { name: "Draft exchange" }).id;
    const second = await browser.newPage({ locale: "en-US" });
    try {
      await open(page, id);
      await button(page, "New task").click();
      await page
        .getByLabel("Title", { exact: true })
        .fill("Compare the new baseline");
      await expect(
        page.getByText("Draft synced", { exact: true }),
      ).toBeVisible();
      await open(second, id);
      await button(second, "New task").click();
      await button(second, "Resume draft").click();
      await expect(second.getByLabel("Title", { exact: true })).toHaveValue(
        "Compare the new baseline",
      );
      await second
        .getByLabel("Description", { exact: true })
        .fill("Include the second control");
      await expect(
        second.getByText("Draft synced", { exact: true }),
      ).toBeVisible();
      await page
        .getByLabel("Description", { exact: true })
        .fill("A different approach");
      await expect(page.getByText(/Another device changed/)).toBeVisible();
      await expect(page.getByLabel("Description", { exact: true })).toHaveValue(
        "A different approach",
      );
      await button(second, "Create").click();
      await expect(page.locator(".ticket")).toHaveCount(1);
      await expect(page.getByLabel("Description", { exact: true })).toHaveValue(
        "A different approach",
      );
    } finally {
      await second.close();
    }
  });
});

test.describe("Installed app and notifications", () => {
  test.use({ locale: "en-US" });
  test("notifications are opt-in, deduplicated and exclude old inbox items", async ({
    page,
  }) => {
    const projectId = call("create_project", { name: "Offline behavior" }).id;
    const remind = (title: string) =>
      call("save_rule", {
        projectId,
        enabled: true,
        rule: {
          title,
          board: true,
          timezone: "UTC",
          frequency: "once",
          firstAt: "2020-01-01T08:00",
        },
      });
    remind("Existing delivery");
    await page.addInitScript(() => {
      Object.defineProperty(window.Notification, "permission", {
        get: () => "granted",
      });
      window.Notification.requestPermission = async () => "granted";
      ServiceWorkerRegistration.prototype.showNotification = async (
        _,
        opts,
      ) => {
        sessionStorage.setItem(
          "notified",
          (sessionStorage.getItem("notified") || "") + opts?.body,
        );
      };
    });
    await open(page, projectId);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await expect(page.locator(".dot").first()).toBeVisible();
    const manifest = await page.request.get(url + "/manifest.webmanifest");
    expect((await manifest.json()).display).toBe("standalone");
    await button(page, "Inbox").click();
    await page.getByText("Desktop notifications", { exact: true }).click();
    await expect(
      page.getByRole("switch", { name: "Desktop notifications" }),
    ).toBeChecked();
    expect(
      await page.evaluate(() => sessionStorage.getItem("notified")),
    ).toBeNull();
    remind("Fresh delivery");
    await expect
      .poll(() => page.evaluate(() => sessionStorage.getItem("notified")))
      .toBe("Fresh delivery");
    await page.getByText("Desktop notifications", { exact: true }).click();
    await expect(
      page.getByRole("switch", { name: "Desktop notifications" }),
    ).not.toBeChecked();
    await page.context().setOffline(true);
    await page.goto(url + "/");
    await expect(page.getByText("The board is offline.")).toBeVisible();
    await page.context().setOffline(false);
    await page.getByText("Reconnect").click();
    await expect(button(page, "Inbox")).toBeVisible();
  });
});

test.describe("Markdown and attachments", () => {
  test.use({ locale: "en-US", colorScheme: "dark" });
  test("paste a screenshot and save code, math and a downloadable attachment", async ({
    page,
  }) => {
    const id = call("create_project", { name: "Retrieval benchmarks" }).id;
    await open(page, id);
    await button(page, "New task").click();
    await page
      .getByLabel("Title", { exact: true })
      .fill("Review the scoring function");
    const description = page.getByLabel("Description", { exact: true });
    const md =
      "### Pairwise comparison\nUse the **validation** split for $s(x)=\\sum_{i=1}^n x_i^2$.\n\n```python\nscores = (vectors ** 2).sum(axis=1)\n```\n";
    await description.fill(md);
    await description.evaluate(async (node) => {
      const canvas = document.createElement("canvas");
      canvas.width = 360;
      canvas.height = 72;
      const g = canvas.getContext("2d")!;
      g.fillStyle = "#24262f";
      g.fillRect(0, 0, 360, 72);
      g.fillStyle = "#e8e8ff";
      g.font = "12px sans-serif";
      g.fillText("Retrieval score", 12, 20);
      for (let n = 0; n < 17; n++) {
        g.fillStyle = n < 9 ? "#8781ea" : "#60b9ae";
        g.fillRect(12 + n * 20, 60 - n * 1.8, 14, 4 + n * 1.8);
      }
      const image = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b!)),
      );
      const data = new DataTransfer();
      data.items.add(new File([image], "curve.png", { type: "image/png" }));
      node.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: data,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    await expect(description).toHaveValue(
      /!\[curve.png\]\(\/api\/attachments\//,
    );
    const picker = page.waitForEvent("filechooser");
    await button(page, "Attach files").click();
    await (
      await picker
    ).setFiles({
      name: "scores.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("score\n0.75\n"),
    });
    await expect(description).toHaveValue(/scores\.csv/);
    await button(page, "Preview Markdown").click();
    await expect(page.locator(".mdPreview .katex")).toHaveCount(1);
    await expect(page.locator(".mdPreview pre code")).toContainText("vectors");
    await expect(page.locator(".mdPreview img")).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    expect(
      await page.evaluate(
        () =>
          Array.from(document.fonts).filter(
            (f) => f.family.startsWith("KaTeX") && f.status === "error",
          ).length,
      ),
    ).toBe(0);
    await shot(page, "markdown");
    await button(page, "Create").click();
    await page.locator(".ticket").click();
    await expect(page.locator(".details .katex")).toHaveCount(1);
    const link = page.getByRole("link", { name: "scores.csv" });
    const response = await page.request.get(
      url + (await link.getAttribute("href")),
    );
    expect(response.headers()["content-disposition"]).toContain("attachment");
    expect(await response.text()).toContain("0.75");
  });
  test("raw markup, remote images and unsafe links never execute", async ({
    page,
  }) => {
    const projectId = call("create_project", { name: "Markdown policy" }).id;
    call("create_tasks", {
      projectId,
      tasks: [
        {
          title: "Inspect",
          description:
            '[link](javascript:alert(1)) ![Remote](https://example.com/log) <iframe src="https://example.com"></iframe>',
        },
      ],
    });
    await open(page, projectId);
    await page.locator(".ticket").click();
    await expect(page.locator(".details .markdown")).toContainText("Remote");
    await expect(
      page.locator(".details .markdown :is(a,img,iframe)"),
    ).toHaveCount(0);
  });
});
