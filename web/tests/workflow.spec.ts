import { expect, test } from "./support/fixtures";
import { button, card, enterValue } from "./support/controls";
import { capturePicker, shot } from "./support/screenshots";

test("named defaults, weekly preview, small screens and a concurrent pause", async ({
  page,
  board: { open, cli, call },
}) => {
  const projectId = call("create_project", { name: "Reminder planning" }).id;
  await open(page, projectId);
  await button(page, "提醒").click();
  await button(page, "渠道设置").click();
  await button(page, "添加渠道").click();
  await page.getByLabel("渠道名称").fill("Field team");
  await page
    .getByLabel("Webhook 地址", { exact: true })
    .fill("http://127.0.0.1:1/example-private");
  await button(page, "保存").click();
  await page.getByLabel("Field team", { exact: true }).check();
  await button(page, "保存").click();
  await button(page, "添加提醒").click();
  await expect(page.getByLabel("Field team", { exact: true })).toHaveCount(0);
  await button(page, "通知渠道").click();
  await expect(page.getByLabel("Field team", { exact: true })).toBeChecked();
  await page.keyboard.press("Escape");
  await page.getByLabel("标题", { exact: true }).fill("Weekly");
  await button(page, "快捷预设").click();
  await page.getByRole("button", { name: "每周一 09:00" }).click();
  await enterValue(page, "起始日期", "2099-01-07");
  await button(page, "时区").click();
  await page
    .getByRole("combobox", { name: "搜索城市或 UTC 偏移" })
    .fill("北京");
  await page.getByRole("option", { name: /上海/ }).click();
  await expect(button(page, "时区")).toContainText("UTC+08:00");
  const preview = page.locator(".runPreview");
  await preview.locator("summary").click();
  await expect(preview.locator("time:visible")).toHaveCount(3);
  await expect(preview.locator("time").first()).toContainText("周一");
  await page.setViewportSize({ width: 320, height: 568 });
  const dialog = page.getByRole("dialog").last();
  expect(
    await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  ).toBeTruthy();
  await expect(button(page, "保存")).toBeInViewport();
  await shot(page, "weekly-phone");
  await page.setViewportSize({ width: 1280, height: 840 });
  await shot(page, "weekly");
  await button(page, "保存").click();
  await expect(dialog).toHaveCount(0);
  const rules = () =>
    JSON.parse(cli("get", "/api/projects/" + projectId + "/reminders")).rules;
  const rule = rules()[0];
  expect(rule.spec.channelIds).toHaveLength(1);
  expect(JSON.stringify(rule)).not.toContain("example-private");
  await button(page, "编辑").click();
  await page.getByLabel("标题", { exact: true }).fill("Weekly review");
  call("rule_state", {
    projectId,
    ruleId: rule.id,
    version: rule.version,
    enabled: false,
  });
  await button(page, "合并修改").click();
  await button(page, "保存").click();
  await expect(dialog).toHaveCount(0);
  expect(rules()[0].enabled).toBe(0);
  expect(rules()[0].title).toBe("Weekly review");
});

test.describe("Reminder editor access and cancellation", () => {
  test.use({
    locale: "en-US",
    colorScheme: "light",
    timezoneId: "America/Los_Angeles",
  });
  test("preview matches the CLI, protects a draft and supports weekly scheduling in both themes", async ({
    page,
    board: { url, cli, call },
  }) => {
    const projectId = call("create_project", { name: "Field observations" }).id;
    const schedule = {
      firstAt: "2099-01-07T15:00",
      frequency: "weekly",
      weekdays: [1],
      localTime: "09:00",
      timezone: "America/Los_Angeles",
      align: true,
    };
    const result = call("preview_rule", { rule: schedule });
    expect(result.runs.length).toBe(3);
    await page.goto(url + "/?project=" + projectId + "&view=reminders");
    await button(page, "New reminder").click();
    await page
      .getByLabel("Title", { exact: true })
      .fill("Review observation logs");
    await button(page, "Presets").click();
    await page.getByRole("button", { name: "Mondays 09:00" }).click();
    await enterValue(page, "Start date", "2099-01-07");
    await expect(page.locator(".runPreview time").first()).toContainText(
      "Jan 12, 2099",
    );
    page.once("dialog", (d) => d.dismiss());
    await page.keyboard.press("Escape");
    await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
      "Review observation logs",
    );
    await button(page, "Save").click();
    const rules = () =>
      JSON.parse(cli("get", "/api/projects/" + projectId + "/reminders")).rules;
    await expect.poll(() => rules()[0]?.nextAt).toBe(result.runs[0]);
    await button(page, "Pause").click();
    await expect(page.locator(".record")).toContainText("Disabled");
    await button(page, "Resume").click();
    await expect(page.locator(".record")).toContainText("Enabled");
    await button(page, "Duplicate").click();
    await button(page, "Presets").click();
    await page.getByRole("button", { name: "Mon–Fri 09:00" }).click();
    await expect(page.locator(".runPreview time:visible")).toHaveCount(1);
    await expect(page.locator(".previewDates time")).toHaveCount(3);
    await page
      .getByLabel("Title", { exact: true })
      .fill("Review new field notes");
    await page.getByLabel("Title", { exact: true }).blur();
    await expect(button(page, "Save")).toBeEnabled();
    await expect(page.locator(".runPreview time").first()).toBeVisible();
    await expect(page.locator(".runPreview time").first()).not.toContainText(
      "2099",
    );
    await shot(page.getByRole("dialog"), "reminder-preview");
    page.once("dialog", (d) => d.accept());
    await page.keyboard.press("Escape");
    await button(page, "Dark theme").click();
    await page.setViewportSize({ width: 375, height: 740 });
    await button(page, "New reminder").click();
    await button(page, "Presets").click();
    await button(page, "In 15 min").click();
    await expect(page.locator(".runPreview time")).toHaveCount(1);
    const form = page.getByRole("dialog");
    expect(
      await form.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBeTruthy();
    await expect(button(page, "Save")).toBeInViewport();
    page.once("dialog", (d) => d.accept());
    await page.keyboard.press("Escape");
    await expect(form).toHaveCount(0);
    expect(rules().length).toBe(1);
  });
});

test.describe("Selection controls", () => {
  test.use({
    locale: "en-US",
    colorScheme: "light",
    timezoneId: "America/Los_Angeles",
  });
  test("switch pickers without losing the title or accepting partial dates and times", async ({
    page,
    board: { url, cli, call },
  }) => {
    const projectId = call("create_project", { name: "Planning session" }).id;
    await page.goto(url + "/?project=" + projectId + "&view=reminders");
    await button(page, "New reminder").click();
    const dialog = page.locator(".modal");
    const title = page.getByLabel("Title", { exact: true });
    await title.fill("Prepare for the field visit");
    await expect(dialog.locator(".propertyRow")).toHaveCount(5);
    await expect(page.locator(".pickPanel")).toHaveCount(0);
    await enterValue(page, "Start date", "2099-04-07");
    await button(page, "Start date").click();
    const date = page.getByRole("textbox", { name: "Start date" });
    await date.fill("2099-04-31");
    await date.press("Enter");
    await expect(button(page, "Set date")).toBeDisabled();
    await button(page, "Time").click();
    await expect(page.locator(".pickPanel")).toHaveCount(1);
    await expect(page.locator(".clockPanel")).toBeVisible();
    await expect(button(page, "Start date")).toContainText("Apr 7, 2099");
    const time = page.getByRole("textbox", { name: "Time", exact: true });
    await time.fill("25:55");
    await expect(page.getByRole("button", { name: /Set time/ })).toBeDisabled();
    await button(page, "12:00").click();
    await expect(button(page, "Time")).toContainText("12:00");
    await button(page, "Time").click();
    await time.fill("1730");
    await time.press("Escape");
    await expect(button(page, "Time")).toContainText("12:00");
    await expect(page.locator(".pickPanel")).toHaveCount(0);
    await button(page, "Repeat").click();
    await button(page, "Weekly").click();
    await button(page, "Mon").click();
    await expect(button(page, "Save")).toBeDisabled();
    await expect(dialog.getByRole("alert")).toContainText("weekday");
    await button(page, "Wed").click();
    await button(page, "Notify via").click();
    await expect(page.locator(".weekGrid")).toHaveCount(0);
    await page.getByRole("checkbox", { name: "Inbox", exact: true }).uncheck();
    await expect(button(page, "Save")).toBeDisabled();
    await page.getByRole("checkbox", { name: "Inbox", exact: true }).check();
    await page.keyboard.press("Escape");
    await expect(title).toHaveValue("Prepare for the field visit");
    await button(page, "Save").click();
    await expect(dialog).toHaveCount(0);
    const spec = JSON.parse(
      cli("get", "/api/projects/" + projectId + "/reminders"),
    ).rules[0].spec;
    expect(spec.firstAt).toBe("2099-04-07T12:00");
    expect(spec.weekdays).toEqual([3]);
  });
  test("Escape on the first focused frame dismisses only the active picker", async ({
    page,
    board: { url, call },
  }) => {
    const id = call("create_project", { name: "Quick edit" }).id;
    await page.setViewportSize({ width: 375, height: 744 });
    await page.goto(url + "/?project=" + id + "&view=reminders");
    await button(page, "New reminder").click();
    await expect(page.locator(".ruleForm .runPreview time")).toBeVisible();
    for (const name of [
      "Start date",
      "Time",
      "Repeat",
      "Time zone",
      "Notify via",
    ]) {
      // Dispatch Escape as focus enters the portal, before deferred effects run.
      await page.evaluate(() => {
        const onFocus = (e: FocusEvent) => {
          if (
            !(e.target instanceof HTMLElement) ||
            !e.target.closest(".pickPanel")
          )
            return;
          window.removeEventListener("focusin", onFocus);
          e.target.dispatchEvent(
            new KeyboardEvent("keydown", {
              key: "Escape",
              bubbles: true,
              cancelable: true,
            }),
          );
        };
        window.addEventListener("focusin", onFocus);
      });
      await button(page, name).click();
      await expect(page.locator(".pickPanel")).toHaveCount(0);
      await expect(page.locator(".ruleForm")).toBeVisible();
      await expect(button(page, name)).toBeFocused();
    }
    await page.keyboard.press("Escape");
    await expect(page.locator(".modal")).toHaveCount(0);
  });
});

test.describe("Selection controls", () => {
  test.use({
    locale: "en-US",
    colorScheme: "light",
    timezoneId: "America/Los_Angeles",
  });
  test("time columns, zone search, exception, switches and live preview", async ({
    page,
    board: { url, cli, call },
  }) => {
    const projectId = call("create_project", {
      name: "Observation reports",
    }).id;
    await page.goto(url + "/?project=" + projectId + "&view=reminders");
    await button(page, "New reminder").click();
    await page
      .getByLabel("Title", { exact: true })
      .fill("Review the weekly field notes");
    await button(page, "Presets").click();
    await page.getByRole("button", { name: "Mon–Fri 09:00" }).click();
    await enterValue(page, "Start date", "2028-03-06");
    await expect(page.locator(".runPreview time").first()).toContainText(
      "Mar 6, 2028",
    );
    await expect(
      page.locator(".pickPanel,.dayGrid,.weekGrid,.targetList"),
    ).toHaveCount(0);
    await page.mouse.move(1, 1);
    await button(page, "Start date").blur();
    await shot(page.locator(".modal"), "calendar-preview");
    await button(page, "Start date").click();
    await expect(page.locator(".dayGrid [data-mark=true]")).toHaveCount(3);
    await shot(page.locator(".datePanel"), "date-menu");
    await capturePicker(page, "open-calendar");
    await page.keyboard.press("Escape");
    await expect(button(page, "Start date")).toBeFocused();
    await button(page, "Repeat").click();
    await shot(page.locator(".repeatPanel"), "repeat-menu");
    await capturePicker(page, "open-repeat");
    await page.keyboard.press("Escape");
    await button(page, "Time").click();
    const unit = (name: string) =>
      page.getByRole("listbox", { name, exact: true });
    await unit("Hour").getByRole("option", { name: "10", exact: true }).click();
    await unit("Minute")
      .getByRole("option", { name: "30", exact: true })
      .click();
    await shot(page.locator(".clockPanel"), "clock");
    await page.getByRole("button", { name: /Set time/ }).click();
    await expect(button(page, "Time")).toContainText("10:30");
    await button(page, "Time zone").click();
    const search = page.getByRole("combobox", {
      name: "Search cities or UTC offsets",
    });
    await search.fill("Tokyo");
    await page.keyboard.press("Enter");
    await expect(button(page, "Time zone")).toContainText("Tokyo");
    await page.locator(".runPreview summary").click();
    await expect(page.locator(".previewDates small:visible")).toHaveCount(3);
    await expect(page.locator(".previewDates th")).toHaveText([
      "Tokyo",
      "Local · Los Angeles",
    ]);
    await expect(page.locator(".previewDates tbody tr").first()).toContainText(
      "Mar 5, 2028",
    );
    const exception = page.getByRole("switch", { name: /different first run/ });
    await button(page, "Repeat").click();
    await exception.check();
    await page.keyboard.press("Escape");
    await enterValue(page, "First run time", "13:15");
    await expect(page.locator(".runPreview time").first()).toContainText(
      "13:15",
    );
    await button(page, "Time zone").click();
    await search.fill("UTC+9");
    await expect(page.getByRole("option", { name: /Tokyo/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".modal")).toHaveCount(1);
    await button(page, "Save").click();
    await expect(page.locator(".modal")).toHaveCount(0);
    const saved = JSON.parse(
      cli("get", "/api/projects/" + projectId + "/reminders"),
    ).rules[0].spec;
    expect([saved.localTime, saved.firstAt, saved.timezone]).toEqual([
      "10:30",
      "2028-03-06T13:15",
      "Asia/Tokyo",
    ]);
    await button(page, "Dark theme").click();
    await button(page, "Edit").click();
    await button(page, "Repeat").click();
    await expect(exception).toBeChecked();
    await exception.uncheck();
    await page.keyboard.press("Escape");
    await page.mouse.move(1, 1);
    await expect(page.locator(".runPreview time").first()).toContainText(
      "10:30",
    );
    await button(page, "Repeat").blur();
    await page.locator(".runPreview summary").click();
    await page.locator(".runPreview summary").blur();
    await page.mouse.move(1, 1);
    await shot(page.locator(".modal"), "dark-preview");
    await page.locator(".runPreview summary").click();
    await page.setViewportSize({ width: 360, height: 680 });
    await button(page, "Start date").click();
    await expect(page.locator(".datePanel")).toBeVisible();
    await shot(page, "dark-calendar-phone");
    await button(page, "Next month").click();
    await page.keyboard.press("Escape");
    await expect(page.locator(".modal")).toHaveCount(1);
    await button(page, "Time zone").click();
    await search.fill("New York");
    await page.getByRole("option", { name: /New York/ }).click();
    await expect(button(page, "Time zone")).toContainText("New York");
    await expect(button(page, "Save")).toBeInViewport();
  });
});

test.describe("Touch selection", () => {
  test.use({
    locale: "zh-TW",
    colorScheme: "dark",
    viewport: { width: 320, height: 568 },
    hasTouch: true,
  });
  test("compact date and time pickers on a narrow touch screen", async ({
    page,
    board: { url, call },
  }) => {
    const projectId = call("create_project", { name: "Touch test" }).id;
    await page.goto(url + "/?project=" + projectId + "&view=reminders");
    await button(page, "新增提醒").tap();
    await page.getByLabel("標題", { exact: true }).fill("確認本週的實驗記錄");
    await button(page, "快速預設").tap();
    await page.getByRole("button", { name: "週一至週五 09:00" }).tap();
    await expect(button(page, "重複")).toContainText("週一至週五");
    await expect(page.locator(".pickPanel")).toHaveCount(0);
    for (const row of ["開始日期", "提醒時間", "重複", "時區", "通知管道"]) {
      await button(page, row).tap();
      const pane = page.locator(".pickPanel");
      await expect(pane).toHaveCount(1);
      await expect(pane).toBeInViewport({ ratio: 0.97 });
      expect(
        await pane.evaluate((n) => n.scrollWidth <= n.clientWidth + 1),
      ).toBeTruthy();
      if (row === "開始日期" || row === "提醒時間") {
        expect(
          await pane.evaluate((n) => n.scrollHeight <= n.clientHeight + 1),
        ).toBeTruthy();
        if (row === "提醒時間") {
          const positions = await pane
            .locator(".wheel [aria-selected=true]")
            .evaluateAll((nodes) =>
              nodes.map((n) => n.getBoundingClientRect().top),
            );
          expect(Math.abs(positions[1] - positions[0])).toBeLessThan(2);
        }
        await shot(page, row === "開始日期" ? "touch-date" : "touch-time");
        await pane.getByRole("button", { name: "關閉" }).tap();
        await expect(pane).toHaveCount(0);
        continue;
      }
      await page.keyboard.press("Escape");
      await expect(pane).toHaveCount(0);
    }
    await expect(page.locator(".modal")).toHaveCount(1);
    await expect(page.getByLabel("標題", { exact: true })).toHaveValue(
      "確認本週的實驗記錄",
    );
    await shot(page, "touch-closed");
  });
});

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
    call("submit_knowledge_draft", {
      projectId,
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
    await button(page, "Command menu").click();
    await input.fill("#" + id);
    await expect(page.getByRole("option", { selected: true })).toContainText(
      "Review annotations",
    );
    await input.press("Enter");
    await expect(page.getByRole("dialog")).toContainText("Review annotations");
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
    colorScheme: "dark",
    viewport: { width: 360, height: 810 },
    timezoneId: "America/Los_Angeles",
  });
  test("command search opens research records and selects a project on mobile", async ({
    page,
    board: { url, call },
  }) => {
    const projectId = call("create_project", { name: "Energy study" }).id;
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

test.describe("Calendar navigation", () => {
  test.use({
    locale: "en-US",
    colorScheme: "light",
    timezoneId: "America/New_York",
  });
  test("switch month, week and day and return to the task date", async ({
    page,
    board: { url, call },
  }) => {
    const projectId = call("create_project", { name: "Artifact review" }).id;
    call("quick_add", {
      projectId,
      title: "Reproduce metrics",
      planDate: "2034-04-04",
      firstAt: "2034-04-04T11:00",
      timezone: "America/New_York",
    });
    call("create_tasks", {
      projectId,
      tasks: [
        { title: "Submit revision", due: "2034-04-12" },
        { title: "Update baseline", due: "2034-04-06" },
        { title: "Archive results", due: "2034-04-24" },
      ],
    });
    await page.goto(url + "/?view=calendar&day=2034-04-04");
    await button(page, "Projects").click();
    await page
      .getByRole("option", { name: "Artifact review", exact: true })
      .click();
    await expect(page.locator(".calChip")).toHaveCount(5);
    await shot(page, "calendar");
    await button(page, "Week").click();
    await expect(page.locator(".calAgenda")).toHaveCount(7);
    await button(page, "Day").click();
    await expect(page.locator(".calAgenda>button")).toHaveCount(2);
    await page.locator(".calAgenda>button").first().click();
    await expect(page.locator(".details")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".calAgenda>button")).toHaveCount(2);
    await page.setViewportSize({ width: 320, height: 740 });
    await button(page, "Month").click();
    await expect(page.locator(".calDots i")).toHaveCount(5);
    await enterValue(page, "Jump to date", "2034-04-12");
    await expect(page.locator(".calAgenda")).toContainText("Submit revision");
    await page.locator(".calAgenda .labIcon").click();
    await expect(page.getByRole("dialog")).toContainText("Artifact review");
    await page.keyboard.press("Escape");
    expect(
      await page
        .locator(".labScroll")
        .evaluate((n) => n.scrollWidth <= n.clientWidth + 1),
    ).toBeTruthy();
  });
});

test.describe("Installed app and notifications", () => {
  test.use({ locale: "en-US" });
  test("notifications are opt-in, deduplicated and exclude old inbox items", async ({
    page,
    board: { url, open, call },
  }) => {
    const projectId = call("create_project", { name: "Offline behavior" }).id;
    const remind = (title: string) =>
      call("save_rule", {
        projectId,
        enabled: true,
        rule: {
          title,
          board: true,
          timezone: "UTC",
          frequency: "once",
          firstAt: "2020-01-01T08:00",
        },
      });
    remind("Existing delivery");
    await page.addInitScript(() => {
      Object.defineProperty(window.Notification, "permission", {
        get: () => "granted",
      });
      window.Notification.requestPermission = async () => "granted";
      ServiceWorkerRegistration.prototype.showNotification = async (
        _,
        opts,
      ) => {
        sessionStorage.setItem(
          "notified",
          (sessionStorage.getItem("notified") || "") + opts?.body,
        );
      };
    });
    await open(page, projectId);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await expect(page.locator(".dot").first()).toBeVisible();
    const manifest = await page.request.get(url + "/manifest.webmanifest");
    expect((await manifest.json()).display).toBe("standalone");
    await button(page, "Inbox").click();
    await page.getByText("Desktop notifications", { exact: true }).click();
    await expect(
      page.getByRole("switch", { name: "Desktop notifications" }),
    ).toBeChecked();
    expect(
      await page.evaluate(() => sessionStorage.getItem("notified")),
    ).toBeNull();
    remind("Fresh delivery");
    await expect
      .poll(() => page.evaluate(() => sessionStorage.getItem("notified")))
      .toBe("Fresh delivery");
    await page.getByText("Desktop notifications", { exact: true }).click();
    await expect(
      page.getByRole("switch", { name: "Desktop notifications" }),
    ).not.toBeChecked();
    await page.context().setOffline(true);
    await page.goto(url + "/");
    await expect(page.getByText("The board is offline.")).toBeVisible();
    await page.context().setOffline(false);
    await page.getByText("Reconnect").click();
    await expect(button(page, "Inbox")).toBeVisible();
  });
});
