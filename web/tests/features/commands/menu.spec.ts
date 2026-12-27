import { expect, test } from "../../support/fixtures";
import { button } from "../../support/controls";
import { shot } from "../../support/screenshots";

test("quick capture previews Chinese time, supports corrections and attaches one local reminder", async ({
  page,
  board: { open, cli, call },
}) => {
  const projectId = call("create_project", { name: "Paper notes" }).id;
  const other = call("create_project", { name: "Review group" }).id;
  await open(page, projectId);
  await button(page, "快速录入").click();
  const raw = page.getByLabel("任务、时间和项目");
  await raw.fill("明天下午三点跟 Alex 确认实验结果 #Review group");
  await expect(page.getByLabel("任务标题", { exact: true })).toHaveValue(
    "跟 Alex 确认实验结果",
  );
  await expect(button(page, "所属项目")).toContainText("Review group");
  await expect(button(page, "提醒时间")).toContainText("15:00");
  await page.getByLabel("任务标题", { exact: true }).fill("核对结论");
  await button(page, "创建任务").click();
  await expect(raw).toHaveCount(0);
  const snap = JSON.parse(cli("get", "/api/snapshot?project=" + other));
  const task = snap.board.columns.TODO[0];
  expect(task.title).toBe("核对结论");
  expect(task.due).toBe("");
  expect(snap.reminders.rules).toHaveLength(1);
  expect(snap.reminders.rules[0].spec.firstAt).toBe(task.planDate + "T15:00");
  expect(snap.reminders.rules[0].spec.board).toBe(true);
  expect(snap.reminders.rules[0].spec.channelIds).toEqual([]);
});

test.describe("Command menu", () => {
  test.use({
    locale: "en-US",
    colorScheme: "dark",
    viewport: { width: 1220, height: 810 },
    timezoneId: "America/Los_Angeles",
  });
  test("keyboard navigation, cross-project search, capture and reminders", async ({
    page,
    board: { url, call },
  }) => {
    const projectId = call("create_project", { name: "Field study" }).id;
    const [id] = call("create_tasks", {
      projectId,
      tasks: [{ title: "Review annotations" }],
    }).ids;
    const notesProjectId = call("create_project", {
      name: "Survey planning",
    }).id;
    call("submit_knowledge_draft", {
      projectId: notesProjectId,
      kind: "DECISION",
      title: "Survey checklist",
      content: "Use the verified transcripts",
    });
    await page.goto(url);
    await expect(
      page.getByRole("heading", { name: "Project overview", exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Meta+k");
    const input = page.getByRole("combobox", { name: "Command menu" });
    await expect(input).toBeFocused();
    await input.press("ArrowDown");
    await expect(page.getByRole("option", { selected: true })).toContainText(
      "New reminder",
    );
    await shot(page, "command-menu");
    await input.press("Escape");
    await expect(input).toHaveCount(0);
    await page.keyboard.press("Control+k");
    await input.fill("verified transcripts");
    await page.getByRole("option", { name: /Survey checklist/ }).click();
    await expect(
      page.locator(".record").filter({ hasText: "Survey checklist" }),
    ).toBeVisible();
    await expect(page).toHaveURL(
      (location) =>
        location.searchParams.get("project") === String(notesProjectId),
    );
    await button(page, "Command menu").click();
    await input.fill("#" + id);
    await expect(page.getByRole("option", { selected: true })).toContainText(
      "Review annotations",
    );
    await input.press("Enter");
    await expect(page.getByRole("dialog")).toContainText("Review annotations");
    await expect(page).toHaveURL(
      (location) => location.searchParams.get("project") === String(projectId),
    );
    await button(page, "Close").click();
    await button(page, "Command menu").click();
    await page.getByRole("option", { name: "New reminder" }).click();
    await expect(page.getByRole("dialog")).toContainText("New reminder");
    await button(page, "Cancel").click();
    await page.keyboard.press("Control+k");
    await input.fill("Review new findings tomorrow at 3 pm");
    await page.getByRole("option", { name: /Add “Review new/ }).click();
    await expect(page.getByLabel("Task title", { exact: true })).toHaveValue(
      "Review new findings",
    );
    await expect(button(page, "Remind at")).toContainText("15:00");
    await shot(page, "quick-add");
    await page.setViewportSize({ width: 360, height: 720 });
    expect(
      await page
        .getByRole("dialog")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBeTruthy();
    await button(page, "Create task").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await button(page, "Command menu").click();
    await expect(input).toBeFocused();
    const box = await page.getByRole("dialog").boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(361);
  });
});

test.describe("Research workspace", () => {
  test.use({
    locale: "en-US",
    colorScheme: "dark",
    viewport: { width: 360, height: 810 },
    timezoneId: "America/Los_Angeles",
  });
  test("command search opens research records and selects a project on mobile", async ({
    page,
    board: { url, call },
  }) => {
    const projectId = call("create_project", { name: "Energy study" }).id;
    call("create_project", { name: "Weather study" });
    call("save_experiment", {
      projectId,
      title: "Peak power",
      experiment: {
        day: "2027-01-01",
        hypothesis: "Measure load",
        results: "Unique watts result",
      },
    });
    call("save_resource", {
      projectId,
      kind: "paper",
      name: "Measurement handbook",
      url: "https://example.org/guide",
    });
    await page.goto(url);
    await expect(page.locator(".overview")).toBeVisible();
    const input = page.getByRole("combobox", { name: "Command menu" });
    await page.keyboard.press("Meta+k");
    await input.fill("experiments");
    await page
      .getByRole("option", { name: "Experiments", exact: true })
      .click();
    await expect(
      page.getByRole("option", { name: "Weather study", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("option", { name: "Energy study", exact: true })
      .click();
    await expect(page.locator(".expRow")).toContainText("Peak power");
    await page.keyboard.press("Control+k");
    await input.fill("Measurement handbook");
    await page
      .getByRole("option", { name: /Measurement handbook.*Energy study/ })
      .first()
      .click();
    await expect(page.locator(".labRow.focused")).toContainText(
      "Measurement handbook",
    );
    await page.keyboard.press("Meta+k");
    await input.fill("Unique watts");
    await page
      .getByRole("option", { name: /Peak power/ })
      .first()
      .click();
    await expect(page.locator(".observation")).toContainText(
      "Unique watts result",
    );
    expect(
      await page
        .locator(".labScroll")
        .evaluate((x) => x.scrollWidth <= x.clientWidth + 1),
    ).toBeTruthy();
  });
});
