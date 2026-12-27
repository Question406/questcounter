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
  test("experiment editor preserves prior plans and archives results independently", async ({
    page,
    board: { open, cli, call },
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
    ] as const)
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
