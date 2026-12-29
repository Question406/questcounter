import { expect, test } from "../../support/fixtures";
import { button, enterValue } from "../../support/controls";
import { shot } from "../../support/screenshots";

test.describe("Calendar navigation", () => {
  test.use({
    locale: "en-US",
    colorScheme: "light",
    timezoneId: "America/New_York",
  });
  test("switch month, week and day and return to the task date", async ({
    page,
    board: { url, call },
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
    await expect(button(page, "Week")).toHaveAttribute("aria-pressed", "true");
    await button(page, "Month").click();
    await button(page, "Projects").click();
    await page
      .getByRole("menuitemcheckbox", { name: "Artifact review", exact: true })
      .click();
    await page.keyboard.press("Escape");
    await expect(page.locator(".calMonth .calCard")).toHaveCount(5);
    await shot(page, "calendar");
    await button(page, "Week").click();
    await expect(page.locator(".calWeek .calDate")).toHaveCount(7);
    await button(page, "Day").click();
    await expect(page.locator(".calAgenda .calBody")).toHaveCount(2);
    await page.locator(".calAgenda .calBody").first().click();
    await button(page, "View task").click();
    await expect(page.locator(".details")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".calAgenda .calBody")).toHaveCount(2);
    await page.setViewportSize({ width: 320, height: 740 });
    await button(page, "Month").click();
    await expect(page.locator(".calDots i")).toHaveCount(5);
    await enterValue(page, "Jump to date", "2034-04-12");
    await expect(page.locator(".calAgenda")).toContainText("Submit revision");
    await page.locator(".calAgenda .calSection button").click();
    await expect(page.getByRole("dialog")).toContainText("Artifact review");
    await page.keyboard.press("Escape");
    expect(
      await page
        .locator(".calScroll")
        .evaluate((n) => n.scrollWidth <= n.clientWidth + 1),
    ).toBeTruthy();
  });
});
