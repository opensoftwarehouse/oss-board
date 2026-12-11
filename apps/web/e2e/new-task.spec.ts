import { expect, type Page, test } from "@playwright/test";
import { column, openBoard } from "./helpers";

const composer = (page: Page, status: string) =>
  column(page, status).getByTestId("composer");
const title = (page: Page) => page.getByRole("textbox", { name: "Task title" });

test("C forms the task in its column, with every slot from the keyboard", async ({
  page,
}) => {
  await openBoard(page);
  await page.keyboard.press("c");
  await expect(composer(page, "backlog")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(title(page)).toBeFocused();
  await expect(composer(page, "backlog")).toContainText("OSS-13");

  await page.keyboard.type("Agent cursor vanishes when the lane scrolls");
  // priority 2 (High), then the first person whose name starts with M, then
  // the first label
  await page.keyboard.press("Tab");
  await expect(page.getByRole("listbox", { name: "Priority" })).toBeVisible();
  await page.keyboard.press("2");
  await page.keyboard.press("Tab");
  await page.keyboard.press("m");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");

  const card = column(page, "backlog").locator("[data-task-card]", {
    hasText: "Agent cursor vanishes when the lane scrolls",
  });
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute("data-identifier", "OSS-13");
  await expect(card.getByRole("img", { name: "High" })).toBeVisible();
  await expect(card).toContainText("Bug");
  await expect(card.getByText("MC")).toBeVisible();

  // the mold empties and waits for the next one, its id one ahead
  await expect(title(page)).toHaveValue("");
  await expect(composer(page, "backlog")).toContainText("OSS-14");
});

test("the column + composes there, and Enter keeps it open for a run", async ({
  page,
}) => {
  await openBoard(page);
  await page.getByRole("button", { name: "New task in Review" }).click();
  await expect(composer(page, "review")).toBeVisible();
  await title(page).fill("First");
  await title(page).press("Enter");
  await expect(title(page)).toHaveValue("");
  await expect(title(page)).toBeFocused();
  await title(page).fill("Second");
  await title(page).press("Enter");

  const review = column(page, "review").locator("[data-task-card]");
  await expect(review.filter({ hasText: "First" })).toBeVisible();
  await expect(review.filter({ hasText: "Second" })).toBeVisible();
  await expect(page.getByTestId("count-review")).toHaveText("4");
});

test("Escape puts it away keeping the draft; C brings it back", async ({
  page,
}) => {
  await openBoard(page);
  await page.keyboard.press("c");
  await title(page).fill("Half written");
  await page.keyboard.press("Escape");
  await expect(composer(page, "backlog")).toBeHidden();
  await expect(page.getByTestId("count-backlog")).toHaveText("4");

  await page.keyboard.press("c");
  await expect(title(page)).toHaveValue("Half written");
});

test("Shift+Enter creates the task and opens its panel", async ({ page }) => {
  await openBoard(page);
  await page.keyboard.press("c");
  await title(page).fill("Write the release notes");
  await page.keyboard.press("Shift+Enter");

  const panel = page.getByTestId("task-panel");
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("textbox", { name: "Title" })).toHaveValue(
    "Write the release notes",
  );
  await expect(composer(page, "backlog")).toBeHidden();
});

test("a folded column opens to show the task forming", async ({ page }) => {
  await openBoard(page);
  await page.getByRole("button", { name: "Fold Backlog" }).click();
  await expect(column(page, "backlog")).toHaveAttribute("data-collapsed");

  await page.keyboard.press("c");
  await expect(composer(page, "backlog")).toBeVisible();
  await expect(title(page)).toBeFocused();
});
