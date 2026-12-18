import { expect, test } from "@playwright/test";
import {
  addAccounts,
  count,
  createProject,
  fakeFollowers,
  handle,
  visit,
} from "./app";

test("keeps the week start, time zone and theme", async ({ page }) => {
  await visit(page, "/settings");
  const weekStart = page.getByRole("radiogroup", { name: "Week starts on" });
  await weekStart.getByRole("radio", { name: "Sunday" }).click();
  await expect(weekStart.getByRole("radio", { name: "Sunday" })).toBeChecked();

  await page.getByRole("combobox", { name: "Time zone" }).click();
  await page.getByRole("option", { name: "UTC", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Time zone" })).toContainText(
    "UTC",
  );

  const theme = page.getByRole("radiogroup", { name: "Theme" });
  await theme.getByRole("radio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme",
    "openseo-dark",
  );

  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(
    page
      .getByRole("radiogroup", { name: "Week starts on" })
      .getByRole("radio", { name: "Sunday" }),
  ).toBeChecked();
  await expect(page.getByRole("combobox", { name: "Time zone" })).toContainText(
    "UTC",
  );
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme",
    "openseo-dark",
  );
});

test("breaks the estimated cost down by project and account", async ({
  page,
}) => {
  const x = handle("x");
  await visit(page, "/");
  await createProject(page, "Costs");
  await addAccounts(page, { X: x });
  await expect(page.getByText(count(fakeFollowers(x))).first()).toBeVisible({
    timeout: 45_000,
  });
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: /^≈ \$[\d.]+ \/ month$/ }).hover();
  const breakdown = page.getByRole("dialog");
  await expect(breakdown.getByText("Costs", { exact: true })).toBeVisible();
  await expect(breakdown.getByText(`@${x}`)).toBeVisible();
});

test("deletes all data and offers a first project again", async ({ page }) => {
  await visit(page, "/");
  await createProject(page, "Doomed");
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Delete all data" }).click();
  await expect(page.getByText("Your projects show up here")).toBeVisible();
  await page.getByRole("button", { name: "Create your first project" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
