import { expect, test } from "@playwright/test";
import { createProject, openManage, projectLink, visit } from "./app";

test("creates, renames and deletes a project", async ({ page }) => {
  await visit(page, "/");
  await createProject(page, "Lifecycle");
  await expect(page.getByText("Your accounts show up here")).toBeVisible();
  await expect(projectLink(page, "Lifecycle")).toBeVisible();

  await openManage(page, "Rename project");
  const rename = page.getByRole("dialog");
  await rename.getByLabel("Name").fill("Lifecycle renamed");
  await rename.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByRole("heading", { name: "Lifecycle renamed", level: 1 }),
  ).toBeVisible();
  await expect(page).toHaveTitle(/^Lifecycle renamed/);
  await expect(projectLink(page, "Lifecycle renamed")).toBeVisible();

  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByRole("heading", { name: "Lifecycle renamed", level: 1 }),
  ).toBeVisible();

  await openManage(page, "Delete project");
  await page.getByRole("button", { name: "Delete project" }).click();
  await expect(projectLink(page, "Lifecycle renamed")).toBeHidden();
});
