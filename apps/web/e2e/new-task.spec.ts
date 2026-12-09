import { expect, test } from "@playwright/test";
import { column, openBoard } from "./helpers";

// a 1×1 PNG, enough for the API and the mock to take it as an image
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

test("the column + opens the dialog in that column, with fields", async ({
  page,
}) => {
  await openBoard(page);
  await page.getByRole("button", { name: "New task in Review" }).click();
  const dialog = page.getByTestId("new-task");
  await expect(
    dialog.getByRole("button", { name: "Status: Review" }),
  ).toBeVisible();

  await page.getByPlaceholder("Task title").fill("Cursor stops mid-way");
  await dialog.getByRole("button", { name: /^Priority/ }).click();
  await page.getByRole("menuitemradio", { name: "High" }).click();
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "print.png",
    mimeType: "image/png",
    buffer: png,
  });
  await expect(dialog.getByRole("img", { name: "print.png" })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+Enter");

  const card = column(page, "review").locator("[data-task-card]", {
    hasText: "Cursor stops mid-way",
  });
  await expect(card).toBeVisible();
  await expect(card.getByRole("img", { name: "High" })).toBeVisible();

  // the image uploaded once the task existed, and the panel shows it
  await card.click();
  await expect(
    page.getByTestId("task-panel").getByRole("img", { name: "print.png" }),
  ).toBeVisible();
});

test("closing keeps the draft; a file that is not an image is refused", async ({
  page,
}) => {
  await openBoard(page);
  await page.keyboard.press("c");
  await page.getByPlaceholder("Task title").fill("Half written");
  await page
    .getByTestId("new-task")
    .locator('input[type="file"]')
    .setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("hi"),
    });
  await expect(
    page.getByRole("alert").filter({ hasText: "notes.txt" }),
  ).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByTestId("new-task")).toBeHidden();
  await page.keyboard.press("c");
  await expect(page.getByPlaceholder("Task title")).toHaveValue("Half written");
});

test("Create more keeps the dialog open for the next task", async ({
  page,
}) => {
  await openBoard(page);
  await page.keyboard.press("c");
  await page.getByRole("switch", { name: "Create more" }).check();
  const title = page.getByPlaceholder("Task title");
  await title.fill("First");
  await title.press("Enter");
  await expect(title).toHaveValue("");
  await expect(title).toBeFocused();
  await title.fill("Second");
  await title.press("Enter");
  await expect(
    column(page, "backlog").locator("[data-task-card]", { hasText: "Second" }),
  ).toBeVisible();
});
