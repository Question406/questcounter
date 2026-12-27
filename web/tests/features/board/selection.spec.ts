import { expect, test } from "../../support/fixtures";
import { button } from "../../support/controls";
import { shot } from "../../support/screenshots";

test.describe("Batch edits", () => {
  test.use({ locale: "en-US" });
  test("change two cards, schedule their alerts and undo them together", async ({
    page,
    board: { url, open, call },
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
    board: { open, call },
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
