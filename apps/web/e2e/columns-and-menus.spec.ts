import { expect, test } from "@playwright/test";
import { card, column, openBoard } from "./helpers";

test("a folded column stays folded after a reload, on this device", async ({
  page,
}) => {
  await openBoard(page);
  const done = column(page, "done");
  await done.hover();
  await page.getByRole("button", { name: "Fold Done" }).click();
  await expect(done).toHaveAttribute("data-collapsed");
  await expect(done.locator("[data-task-card]")).toHaveCount(0);

  await page.reload();
  await page.getByTestId("board").waitFor();
  await expect(column(page, "done")).toHaveAttribute("data-collapsed");
  await page.getByRole("button", { name: "Open Done" }).click();
  await expect(
    column(page, "done").locator("[data-task-card]"),
  ).not.toHaveCount(0);
});

test("right-click on a card changes its status", async ({ page }) => {
  await openBoard(page);
  const target = card(page, "OSS-1");
  await target.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Status" }).hover();
  await page.getByRole("menuitemradio", { name: /^Done/ }).click();
  await expect(
    column(page, "done").locator('[data-identifier="OSS-1"]'),
  ).toBeVisible();
});
