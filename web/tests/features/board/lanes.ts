import { expect, type Page } from "@playwright/test";
import { card } from "../../support/controls";

export const lane = (page: Page, name: string) =>
  page.locator('[data-lane="' + name + '"]');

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
