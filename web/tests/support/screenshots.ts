import type { Locator, Page } from "@playwright/test";
import { join } from "node:path";

export async function shot(target: Page | Locator, name: string) {
  if (!process.env.TRACKER_SHOTS) return;
  await target.screenshot({
    animations: "disabled",
    path: join(process.env.TRACKER_SHOTS, name + ".png"),
  });
}

// Capture both the dialog and its portalled menu against the real board backdrop.
export async function capturePicker(page: Page, name: string) {
  if (!process.env.TRACKER_SHOTS) return;
  const boxes = await page
    .locator(".modal, .pickPanel")
    .evaluateAll((nodes) =>
      nodes.map((n) => n.getBoundingClientRect().toJSON()),
    );
  const x = Math.max(0, Math.floor(Math.min(...boxes.map((b) => b.left))) - 30);
  const y = Math.max(0, Math.floor(Math.min(...boxes.map((b) => b.top))) - 30);
  await page.screenshot({
    animations: "disabled",
    path: join(process.env.TRACKER_SHOTS, name + ".png"),
    clip: {
      x,
      y,
      width: Math.ceil(Math.max(...boxes.map((b) => b.right))) - x + 30,
      height: Math.ceil(Math.max(...boxes.map((b) => b.bottom))) - y + 30,
    },
  });
}
