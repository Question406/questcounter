import { expect, test } from "../../support/fixtures";
import { button } from "../../support/controls";
import { shot } from "../../support/screenshots";

test.describe("Research workspace", () => {
  test.use({
    locale: "en-US",
    colorScheme: "dark",
    viewport: { width: 1240, height: 810 },
    timezoneId: "America/Los_Angeles",
  });
  test("health explains deadlines and missing actions on a narrow screen", async ({
    page,
    board: { url, call },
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
