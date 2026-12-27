import { expect, type Page } from "@playwright/test";
import { card } from "../../support/controls";

export const lane = (page: Page, name: string) =>
  page.locator('[data-lane="' + name + '"]');

export async function pickUpTodo(page: Page, id: number) {
  await card(page, id).press("Space");
  const overlay = page.locator(".lifted");
  await expect(overlay).toBeVisible();
  await expect(lane(page, "TODO")).toHaveClass(/hovering/);
  // Wait for stable overlay geometry before dnd-kit computes the next target.
  await overlay.scrollIntoViewIfNeeded();
}

export async function reorder(page: Page, drop: () => Promise<void>) {
  const [saved] = await Promise.all([
    page.waitForResponse("**/api/call/move_task"),
    drop(),
  ]);
  expect(saved.status()).toBe(200);
  // The visible order is optimistic. Dragging stays disabled through the
  // snapshot refresh that follows the write.
  await expect(page.locator("aside .connection")).toContainText("已连接");
}

export async function drag(
  page: Page,
  id: number,
  to: number | string,
  cancel = false,
) {
  await page.locator(".ticket").evaluateAll(async (els) => {
    await Promise.allSettled(
      els.flatMap((el) => el.getAnimations().map((a) => a.finished)),
    );
  });
  const source = card(page, id);
  await source.hover();
  const dest = typeof to === "number" ? card(page, to) : lane(page, to);
  const a = (await source.boundingBox())!,
    b = (await dest.boundingBox())!;
  await page.mouse.move(a.x + 35, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + 45, a.y + a.height / 2, { steps: 4 });
  await page.mouse.move(
    b.x + b.width / 2,
    b.y + (typeof to === "number" ? b.height / 2 : 90),
    { steps: 22 },
  );
  if (cancel) await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.locator(".lifted")).toHaveCount(0);
  // dnd-kit suppresses the synthetic click immediately following mouseup.
  await page.waitForTimeout(90);
}

export async function order(page: Page, ids: number[], name = "TODO") {
  await expect
    .poll(() =>
      lane(page, name)
        .locator("[data-task]")
        .evaluateAll((nodes) =>
          nodes.map((n) => Number((n as HTMLElement).dataset.task)),
        ),
    )
    .toEqual(ids);
}
