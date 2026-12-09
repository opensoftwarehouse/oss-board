import { expect, test } from "@playwright/test";
import { openBoard } from "./helpers";

const page_ = "/oss-house/settings/labels";

test("rename and recolour a label, with its usage shown", async ({ page }) => {
  await openBoard(page, page_, "label-Bug");
  await page.getByTestId("label-Bug").click();
  await expect(
    page.getByRole("heading", { name: /^On \d+ tasks?$/ }),
  ).toBeVisible();

  const name = page.getByLabel("Name", { exact: true });
  await name.fill("Defect");
  // the swatch is the radio's label; the input itself is visually hidden
  await page.getByTitle("Blue").click();
  await expect(page.getByRole("radio", { name: "Blue" })).toBeChecked();
  await page.keyboard.press("ControlOrMeta+Enter");

  await expect(page.getByTestId("label-Defect")).toBeVisible();
  await expect(page.getByTestId("label-Bug")).toHaveCount(0);
});

test("switching with unsaved changes asks first", async ({ page }) => {
  await openBoard(page, page_, "label-Bug");
  await page.getByTestId("label-Bug").click();
  await page.getByLabel("Name", { exact: true }).fill("Bugs");
  await page.getByTestId("label-Docs").click();

  await expect(page.getByText("Bug has unsaved changes.")).toBeVisible();
  await page
    .getByRole("alert")
    .getByRole("button", { name: "Discard" })
    .click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Docs");
  await expect(page.getByTestId("label-Bug")).toBeVisible();
});

test("delete a label, then undo it", async ({ page }) => {
  await openBoard(page, page_, "label-Chore");
  await page.getByTestId("label-Chore").click();
  await page.getByRole("button", { name: /^Delete/ }).click();
  await expect(page.getByTestId("label-Chore")).toHaveCount(0);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("label-Chore")).toBeVisible();
});

test("N starts a new label and / searches", async ({ page }) => {
  await openBoard(page, page_, "label-Bug");
  await page.keyboard.press("n");
  await page.getByLabel("Name", { exact: true }).fill("Research");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("label-Research")).toBeVisible();

  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("/");
  await page.keyboard.type("doc");
  await expect(page.getByTestId("label-Docs")).toBeVisible();
  await expect(page.getByTestId("label-Bug")).toHaveCount(0);
});
