import { expect, test } from "../support/fixtures";
import { button, card } from "../support/controls";

test.describe("English and Chinese preferences", () => {
  test.use({
    locale: "en-US",
    colorScheme: "dark",
    timezoneId: "America/Los_Angeles",
  });

  test("English progress, task details, reminders, date-only deadlines and mobile themes", async ({
    page,
    board: { open, cli, call },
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
    board: { url },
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
    board: { url },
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
