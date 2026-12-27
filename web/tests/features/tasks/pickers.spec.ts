import { expect, test } from "../../support/fixtures";
import { button, card, enterValue } from "../../support/controls";
import { shot } from "../../support/screenshots";

test.describe("Selection controls", () => {
  test.use({
    locale: "en-US",
    colorScheme: "light",
    timezoneId: "America/Los_Angeles",
  });
  test("task and progress forms respect a server default and explicit assignees", async ({
    page,
    board: { open, call },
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
    board: { open, call },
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
    await shot(page.locator(".taskPanel"), "task-menu");
    await page.keyboard.press("Escape");
    await expect(button(page, "Prerequisites")).toContainText(
      "Check field notes",
    );
    await expect(button(page, "Prerequisites")).toBeFocused();
    await button(page, "Prerequisites").blur();
    await page.mouse.move(1, 1);
    await shot(page.locator(".modal"), "task-editor");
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
    await shot(page.locator(".menuForm"), "filters");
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
});
