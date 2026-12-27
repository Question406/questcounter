import { expect, test } from "../../support/fixtures";
import { button, enterValue } from "../../support/controls";
import { shot } from "../../support/screenshots";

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
