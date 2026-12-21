import { expect, test } from "@playwright/test";
import {
  addAccounts,
  count,
  createProject,
  fakeFollowers,
  handle,
  visit,
} from "./app";

test("reads new accounts and shows their numbers", async ({ page }) => {
  const x = handle("x");
  const instagram = handle("ig");
  await visit(page, "/");
  await createProject(page, "Reads");
  await addAccounts(page, { X: x, Instagram: instagram });

  const total = fakeFollowers(x) + fakeFollowers(instagram);
  await expect(page.getByText(count(total)).first()).toBeVisible({
    timeout: 45_000,
  });
  await expect(page.getByText(count(fakeFollowers(x))).first()).toBeVisible();

  const channels = page.getByRole("list", { name: "Channels" });
  await channels.getByRole("link", { name: "X" }).click();
  await expect(page.getByText(`@${x}`)).toBeVisible();
  await expect(page.getByText(count(fakeFollowers(x))).first()).toBeVisible();
  await expect(page.getByText(`Post 0 from ${x}`)).toBeVisible();
  await expect(page.getByText("Replies", { exact: true })).toBeVisible();
});

test("edits and removes an account", async ({ page }) => {
  const first = handle("x");
  const second = handle("xx");
  await visit(page, "/");
  await createProject(page, "Edits");
  await addAccounts(page, { X: first });
  await expect(page.getByText(count(fakeFollowers(first))).first()).toBeVisible(
    { timeout: 45_000 },
  );

  await page
    .getByRole("list", { name: "Channels" })
    .getByRole("link", { name: "X" })
    .click();
  await page.getByRole("button", { name: "X account menu" }).click();
  await page.getByRole("menuitem", { name: "Edit handle" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("X handle").fill(second);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(`@${second}`)).toBeVisible();

  await page.getByRole("button", { name: "X account menu" }).click();
  await page.getByRole("menuitem", { name: "Remove account" }).click();
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("Your accounts show up here")).toBeVisible();
});

test("pauses an account the platform doesn't know", async ({ page }) => {
  await visit(page, "/");
  await createProject(page, "Missing");
  await addAccounts(page, { X: handle("missing") });
  await page
    .getByRole("list", { name: "Channels" })
    .getByRole("link", { name: "X" })
    .click();
  await expect(page.getByText(/^(Posts not read|Not read)$/)).toBeVisible({
    timeout: 45_000,
  });
});
