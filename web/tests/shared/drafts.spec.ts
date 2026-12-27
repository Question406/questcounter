import { expect, test } from "../support/fixtures";
import { button } from "../support/controls";

test.describe("Cross-device drafts", () => {
  test.use({ locale: "en-US" });
  test("resume in another session without clobbering a concurrent draft", async ({
    page,
    browser,
    board: { open, call },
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
