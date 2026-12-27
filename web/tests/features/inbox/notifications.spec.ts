import { expect, test } from "../../support/fixtures";
import { button } from "../../support/controls";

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
