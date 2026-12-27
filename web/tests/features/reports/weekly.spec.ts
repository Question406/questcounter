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
  test("weekly report assembles sourced observations and protects saved drafts", async ({
    page,
    board: { url, call },
  }) => {
    const projectId = call("create_project", { name: "Pilot review" }).id;
    const other = call("create_project", { name: "Storage audit" }).id;
    const [first, second] = call("create_tasks", {
      projectId,
      tasks: [
        { title: "M1 · Verify labels" },
        { title: "Prepare next sample" },
      ],
    }).ids;
    const day = new Date().toLocaleDateString("sv-SE", {
      timeZone: "America/Los_Angeles",
    });
    const tomorrow = new Date(Date.now() + 86400000).toLocaleDateString(
      "sv-SE",
      { timeZone: "America/Los_Angeles" },
    );
    call("claim_task", { taskId: first, expectedVersion: 1, assignee: "Jo" });
    call("complete_task", {
      taskId: first,
      expectedVersion: 2,
      summary: "Validated 40 examples",
      verificationResults: [{ name: "Spot check", result: "PASSED" }],
    });
    call("plan_task", {
      taskId: second,
      expectedVersion: 1,
      planDate: tomorrow,
    });
    call("save_followup", {
      taskId: second,
      expectedVersion: 2,
      person: "Morgan",
      title: "Consent checklist",
      firstAt: tomorrow + "T16:00",
      timezone: "America/Los_Angeles",
    });
    call("save_experiment", {
      projectId,
      title: "Sampling trial",
      experiment: {
        day,
        hypothesis: "Wider coverage",
        conclusion: "Coverage improved",
        results: "8 more sites",
      },
    });
    call("save_experiment", {
      projectId: other,
      title: "Disk check",
      experiment: { day, hypothesis: "Keep space", results: "Within budget" },
    });
    const note = call("submit_knowledge_draft", {
      projectId,
      title: "Sample selection",
      kind: "DECISION",
      content: "Keep 20% for evaluation.",
    });
    call("review_knowledge", {
      projectId,
      knowledgeId: note.id,
      expectedRevision: 1,
      status: "ACTIVE",
    });
    await page.goto(url + "?view=weekly");
    await expect(page.locator(".weekRows")).toContainText("Disk check");
    await button(page, "Report scope").click();
    await page.getByRole("option", { name: "Pilot review" }).click();
    const list = page.locator(".weekRows");
    await expect(list).not.toContainText("Disk check");
    for (const s of [
      "Coverage improved",
      "Validated 40",
      "Consent checklist",
      "Sample selection",
      "Plan date",
    ])
      await expect(list).toContainText(s);
    await shot(page, "weekly-report");
    await button(page, "Edit draft").click();
    const editor = page.getByLabel("Report text");
    await expect(editor).toHaveValue(/8 more sites/);
    await editor.fill((await editor.inputValue()) + "\nReviewed by Jo");
    await button(page, "Save draft").click();
    await expect(page.locator(".weeklyText")).toContainText("Reviewed by Jo");
    await page.reload();
    await expect(page.locator(".weeklyText")).toContainText("Reviewed by Jo");
    await button(page, "Review latest records").click();
    await expect(list).toContainText("Validated 40");
    await button(page, "More actions").click();
    const download = page.waitForEvent("download");
    await page.getByRole("menuitem", { name: "Download Markdown" }).click();
    expect((await download).suggestedFilename()).toContain("weekly-");
    await page.setViewportSize({ width: 340, height: 740 });
    expect(
      await page
        .locator(".labScroll")
        .evaluate((x) => x.scrollWidth <= x.clientWidth + 1),
    ).toBeTruthy();
    await page.getByText("Sampling trial", { exact: true }).click();
    await expect(page.locator(".observation")).toContainText("8 more sites");
  });

  test("a concurrent weekly edit retains both texts until the conflict is resolved", async ({
    page,
    board: { url, cli, call },
  }) => {
    const projectId = call("create_project", { name: "Editorial review" }).id;
    const path =
      "/api/weekly?project=" + projectId + "&timezone=America%2FLos_Angeles";
    const report = JSON.parse(cli("get", path));
    const save = (content: string, expectedVersion: number) =>
      call("save_weekly", {
        projectId,
        content,
        progressDate: report.end,
        expectedVersion,
      });
    save("First revision", 0);
    await page.goto(url + "/?view=weekly&scope=" + projectId);
    await button(page, "Edit draft").click();
    const editor = page.getByLabel("Report text");
    await editor.fill("Review my edits");
    save("Remote update", 1);
    await expect(page.getByRole("alert")).toContainText("Remote update");
    await expect(editor).toHaveValue("Review my edits");
    await expect(button(page, "Save draft")).toBeDisabled();
    await button(page, "Keep draft on latest version").click();
    await button(page, "Save draft").click();
    await expect(page.locator(".weeklyText")).toContainText("Review my edits");
    expect(JSON.parse(cli("get", path)).draft.version).toBe(3);
  });
});
