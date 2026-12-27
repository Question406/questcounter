import { expect, type Page } from "@playwright/test";

export const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).last();

export async function enterValue(page: Page, name: string, value: string) {
  await button(page, name).click();
  const entry = page.getByRole("textbox", { name, exact: true });
  await entry.fill(value);
  await entry.press("Enter");
  await expect(entry).toHaveCount(0);
  await expect(button(page, name)).toBeFocused();
}

export const card = (page: Page, id: number) =>
  page.locator('[data-task="' + id + '"]');
