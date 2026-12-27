import { expect, test } from "../../support/fixtures";
import { button, enterValue } from "../../support/controls";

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
