import { expect, test } from "../../support/fixtures";
import { button, card } from "../../support/controls";
import { shot } from "../../support/screenshots";

test.describe("Personal workspace", () => {
  test.use({
    locale: "en-US",
    timezoneId: "America/Los_Angeles",
    colorScheme: "light",
    viewport: { width: 1240, height: 820 },
  });
  test("day planning across projects, checklist, and scheduled feedback", async ({
    page,
    board: { open, cli, call },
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
