import { expect, type Page } from "@playwright/test";
import { fakeFollowers } from "../src/server/fakeTreg";

export { fakeFollowers };

/**
 * A handle no other test used: a handle is read once a day, and every run
 * starts on an empty database, so only the tests within a run can collide.
 */
export function handle(prefix: string): string {
  return `${prefix}${Math.random().toString(36).slice(2, 8)}`;
}

export const count = (n: number) => n.toLocaleString("en-US");

/** Opens a page once it reacts to clicks: the dev server serves it before React takes over. */
export async function visit(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

export async function createProject(page: Page, name: string) {
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Name").press("Enter");
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
}

export async function addAccounts(
  page: Page,
  handles: Partial<Record<"X" | "Instagram", string>>,
) {
  await openManage(page, "Add account");
  const dialog = page.getByRole("dialog");
  for (const [platform, value] of Object.entries(handles))
    await dialog.getByLabel(`${platform} handle`).fill(value);
  await dialog.getByRole("button", { name: "Add account" }).click();
  await expect(dialog).toBeHidden();
}

export async function openManage(page: Page, item: string) {
  await page.getByRole("button", { name: "Manage" }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

/** The project's link in the sidebar's list of projects. */
export const projectLink = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Projects" }).getByRole("link", {
    name,
    exact: true,
  });
