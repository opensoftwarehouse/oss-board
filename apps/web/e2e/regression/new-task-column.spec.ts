// Bug: after clicking into the Backlog column, C created the task in another
// column. Trigger: focus a card in In Progress, click the empty part of the
// Backlog column, press C. The board remembered the last focused card and
// used its column, not the one the person had just clicked.
import { expect, test } from "@playwright/test";
import { column, openBoard } from "../helpers";

test("C creates the task in the column clicked last", async ({ page }) => {
  await openBoard(page);
  const inProgress = column(page, "in_progress").locator("[data-task-card]");
  await inProgress.first().focus();

  // the empty space under the last card, not a card or a button
  const backlog = column(page, "backlog");
  const box = await backlog.boundingBox();
  if (!box) throw new Error("backlog column not visible");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height - 20);

  await page.keyboard.press("c");
  await page.keyboard.type("Lands in backlog");
  await page.keyboard.press("Enter");

  await expect(
    backlog.locator("[data-task-card]", { hasText: "Lands in backlog" }),
  ).toBeVisible();
});
