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
  test("timeline combines milestones, observations and published decisions with source links", async ({
    page,
    board: { open, call },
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
