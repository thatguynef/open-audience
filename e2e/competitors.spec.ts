import { expect, test } from "@playwright/test";
import {
  addAccounts,
  count,
  createProject,
  fakeFollowers,
  handle,
  visit,
} from "./app";

test("adds, edits and removes a competitor", async ({ page }) => {
  const own = handle("x");
  const theirs = handle("rival");
  const theirInstagram = handle("rivalig");
  await visit(page, "/");
  await createProject(page, "Rivals");
  await addAccounts(page, { X: own });
  await expect(page.getByText(count(fakeFollowers(own))).first()).toBeVisible({
    timeout: 45_000,
  });
  await page.getByRole("link", { name: /^Competition/ }).click();
  await expect(page).toHaveURL(/\/competition/);
  await page.waitForLoadState("networkidle");

  await page.getByRole("button", { name: "Add competitor" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("Stridemap").fill("Rival");
  await dialog.getByLabel("X handle").fill(theirs);
  await dialog.getByLabel("X handle").press("Enter");
  await expect(dialog).toBeHidden();

  const row = page.getByRole("button", { name: "Rival", exact: true });
  await expect(row.first()).toBeVisible();
  await expect(
    page.getByText(count(fakeFollowers(theirs))).first(),
  ).toBeVisible({ timeout: 45_000 });
  // Both brands are on X: their replies get a column.
  await expect(
    page.getByRole("columnheader", { name: "Sort by Replies" }),
  ).toBeVisible();

  await row.last().click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("Stridemap").fill("Rival Co");
  await dialog.getByLabel("Instagram handle").fill(theirInstagram);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByText(
      count(fakeFollowers(theirs) + fakeFollowers(theirInstagram)),
    ),
  ).toBeVisible({ timeout: 45_000 });

  await page
    .getByRole("button", { name: "Rival Co", exact: true })
    .last()
    .click();
  await page.getByRole("menuitem", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("Rival Co")).toHaveCount(0);
});
