import { expect, test } from "../../support/fixtures";
import { button } from "../../support/controls";
import { shot } from "../../support/screenshots";

test.describe("Research workspace", () => {
  test.use({
    locale: "en-US",
    colorScheme: "light",
    viewport: { width: 1240, height: 810 },
    timezoneId: "America/Los_Angeles",
  });
  test("project resources infer type and keep directory paths inert", async ({
    page,
    board: { open, call },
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
