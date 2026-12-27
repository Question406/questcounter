import { expect, test } from "./support/fixtures";
import { button } from "./support/controls";
import { shot } from "./support/screenshots";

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
    ])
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
});

test.describe("Research workspace", () => {
  test.use({
    locale: "en-US",
    colorScheme: "light",
    viewport: { width: 1240, height: 810 },
    timezoneId: "America/Los_Angeles",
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
