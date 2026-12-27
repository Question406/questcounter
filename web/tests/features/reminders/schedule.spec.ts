import { expect, test } from "../../support/fixtures";
import { button, enterValue } from "../../support/controls";
import { capturePicker, shot } from "../../support/screenshots";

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
          expect(positions).toHaveLength(2);
          const [hour = NaN, minute = NaN] = positions;
          expect(Math.abs(minute - hour)).toBeLessThan(2);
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
