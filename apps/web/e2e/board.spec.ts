import { expect, type Page, test } from "@playwright/test";
import { card, column, drag, openBoard } from "./helpers";

test("board loads with five columns and seeded counts", async ({ page }) => {
  await openBoard(page);
  for (const [status, count] of Object.entries({
    backlog: 4,
    todo: 3,
    in_progress: 2,
    review: 2,
    done: 1,
  })) {
    await expect(page.getByTestId(`count-${status}`)).toHaveText(String(count));
  }
  await expect(card(page, "OSS-9")).toContainText("Undo toast for deletes");
});

test("dragging a card to another column persists after reload", async ({
  page,
}) => {
  await openBoard(page);
  await drag(page, card(page, "OSS-9"), column(page, "done"));

  await expect(
    column(page, "done").locator("[data-identifier='OSS-9']"),
  ).toBeVisible();
  await expect(page.getByTestId("count-done")).toHaveText("2");
  await expect(page.getByTestId("count-backlog")).toHaveText("3");

  await page.reload();
  await page.getByTestId("board").waitFor();
  await expect(
    column(page, "done").locator("[data-identifier='OSS-9']"),
  ).toBeVisible();
  await expect(page.getByTestId("count-done")).toHaveText("2");
});

/** Records whether a check pop ever ran, since it only lasts a moment. */
async function watchCheckPop(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { popped: boolean };
    w.popped = false;
    new MutationObserver(() => {
      if (document.querySelector(".check-pop")) w.popped = true;
    }).observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
    });
  });
  return () =>
    page.evaluate(() => (window as unknown as { popped: boolean }).popped);
}

test("a card dropped into Done by pointer pops its check", async ({ page }) => {
  await openBoard(page);
  const popped = await watchCheckPop(page);
  await drag(page, card(page, "OSS-9"), column(page, "done"));
  await expect(
    column(page, "done").locator("[data-identifier='OSS-9']"),
  ).toBeVisible();
  expect(await popped()).toBe(true);
});

test("moving a card to Done from the keyboard does not pop", async ({
  page,
}) => {
  await openBoard(page);
  const popped = await watchCheckPop(page);
  await page.keyboard.press("j");
  await expect(card(page, "OSS-9")).toBeFocused();
  await page.keyboard.press("5");
  await expect(
    column(page, "done").locator("[data-identifier='OSS-9']"),
  ).toBeVisible();
  await page.waitForTimeout(100);
  expect(await popped()).toBe(false);
});

test("dragging into an empty column works", async ({ page }) => {
  await openBoard(page, "/personal/nts");
  await expect(page.getByTestId("count-in_progress")).toHaveText("0");
  await drag(page, card(page, "NTS-1"), column(page, "in_progress"));
  await expect(
    column(page, "in_progress").locator("[data-identifier='NTS-1']"),
  ).toBeVisible();
  await page.reload();
  await expect(
    column(page, "in_progress").locator("[data-identifier='NTS-1']"),
  ).toBeVisible();
});

test("C creates a task in the first column and keeps it after reload", async ({
  page,
}) => {
  await openBoard(page);
  await page.keyboard.press("c");
  const input = page.getByPlaceholder("Task title");
  await expect(input).toBeFocused();
  await input.fill("Ship the demo");
  await input.press("Enter");

  const created = column(page, "backlog").locator("[data-task-card]", {
    hasText: "Ship the demo",
  });
  await expect(created).toBeVisible();
  await expect(page.getByTestId("count-backlog")).toHaveText("5");
  // Without "Create more" the dialog closes once the task exists
  await expect(page.getByTestId("new-task")).toBeHidden();

  await page.reload();
  await expect(
    column(page, "backlog").locator("[data-task-card]", {
      hasText: "Ship the demo",
    }),
  ).toBeVisible();
});

test("shortcuts are ignored while typing", async ({ page }) => {
  await openBoard(page);
  await page.keyboard.press("c");
  const input = page.getByPlaceholder("Task title");
  await input.pressSequentially("c1 2 ?");
  await expect(input).toHaveValue("c1 2 ?");
  // only the new task dialog itself: "?" did not open the help on top
  await expect(page.getByRole("dialog")).toHaveCount(1);
});

test("Cmd/Ctrl+K opens the palette and navigates", async ({ page }) => {
  await openBoard(page);
  await page.keyboard.press("ControlOrMeta+k");
  const input = page.getByPlaceholder("Search projects, tasks, actions");
  await expect(input).toBeFocused();
  await input.fill("Echo");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/oss-house\/ech$/);
  await expect(page.locator("[data-testid=board]:visible")).toContainText(
    "Echo",
  );
});

test("palette opens a task by its id", async ({ page }) => {
  await openBoard(page);
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByPlaceholder("Search projects, tasks, actions").fill("OSS-12");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/task=OSS-12/);
  await expect(page.getByTestId("task-panel")).toContainText(
    "Tauri desktop shell",
  );
});

test("keyboard: move focus, open with Enter, set status with a number, Esc closes", async ({
  page,
}) => {
  await openBoard(page);
  await page.keyboard.press("j");
  await expect(card(page, "OSS-9")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(card(page, "OSS-10")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/task=OSS-10/);
  await expect(page.getByTestId("task-panel")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("task-panel")).toBeHidden();
  await expect(page).not.toHaveURL(/task=/);

  await expect(card(page, "OSS-10")).toBeFocused();
  await page.keyboard.press("5");
  await expect(
    column(page, "done").locator("[data-identifier='OSS-10']"),
  ).toBeVisible();
});

test("task panel edits save on blur and survive a reload", async ({ page }) => {
  await openBoard(page, "/oss-house/oss?task=OSS-9");
  const panel = page.getByTestId("task-panel");
  const title = panel.getByRole("textbox", { name: "Title" });
  await title.fill("Undo toast for every delete");
  await title.blur();
  await expect(card(page, "OSS-9")).toContainText(
    "Undo toast for every delete",
  );

  await panel.getByRole("button", { name: /Priority/ }).click();
  await page.getByRole("menuitemradio", { name: "High" }).click();
  await expect(
    panel.getByRole("button", { name: /Priority: High/ }),
  ).toBeVisible();

  await page.reload();
  await expect(card(page, "OSS-9")).toContainText(
    "Undo toast for every delete",
  );
});

test("deleting a task offers undo instead of a confirm dialog", async ({
  page,
}) => {
  await openBoard(page, "/oss-house/oss?task=OSS-9");
  await page.getByRole("button", { name: "Delete task" }).click();
  await expect(card(page, "OSS-9")).toBeHidden();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(card(page, "OSS-9")).toBeVisible();
});

test("two tabs stay in sync without a reload", async ({ context }) => {
  const a = await context.newPage();
  const b = await context.newPage();
  await openBoard(a);
  await openBoard(b);

  await a.keyboard.press("j");
  await expect(card(a, "OSS-9")).toBeFocused();
  await a.keyboard.press("3");

  await expect(
    column(a, "in_progress").locator("[data-identifier='OSS-9']"),
  ).toBeVisible();
  await expect(
    column(b, "in_progress").locator("[data-identifier='OSS-9']"),
  ).toBeVisible();
  await expect(b.getByTestId("count-in_progress")).toHaveText("3");
  await expect(b.getByTestId("count-backlog")).toHaveText("3");
});

test("members page shows roles and lets an owner change one", async ({
  page,
}) => {
  await openBoard(page, "/oss-house/settings/members", "member-luan");
  const row = page.getByTestId("member-caiom");
  await expect(row).toContainText("Viewer");
  await row.getByRole("button", { name: /Role/ }).click();
  await page.getByRole("menuitemradio", { name: "Member" }).click();
  await expect(row).toContainText("Member");
  await page.reload();
  await expect(page.getByTestId("member-caiom")).toContainText("Member");
});

test("reordering inside a column changes only the moved card's rank", async ({
  page,
}) => {
  await openBoard(page);
  const ranks = () =>
    page.evaluate(() => {
      const db = JSON.parse(localStorage.getItem("oss.demo.v1") ?? "{}");
      return Object.fromEntries(
        (db.tasks as { identifier: string; rank: string }[]).map((t) => [
          t.identifier,
          t.rank,
        ]),
      );
    });
  const before = await ranks();

  await drag(page, card(page, "OSS-12"), card(page, "OSS-9"));

  const order = () =>
    column(page, "backlog")
      .locator("[data-task-card]")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-identifier")));
  await expect.poll(order).toEqual(["OSS-12", "OSS-9", "OSS-10", "OSS-11"]);

  const after = await ranks();
  const changed = Object.keys(after).filter((id) => after[id] !== before[id]);
  expect(changed).toEqual(["OSS-12"]);

  await page.reload();
  await page.getByTestId("board").waitFor();
  await expect.poll(order).toEqual(["OSS-12", "OSS-9", "OSS-10", "OSS-11"]);
});

test("keyboard drag: Space lifts, arrows move, Space drops", async ({
  page,
}) => {
  await openBoard(page);
  await page.keyboard.press("j");
  await expect(card(page, "OSS-9")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.locator("[data-dnd-dragging]")).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await expect(
    column(page, "todo").locator("[data-identifier='OSS-9']"),
  ).not.toHaveCount(0);
  await page.keyboard.press("Space");
  await expect(page.locator("[data-dnd-dragging]")).toHaveCount(0);
  await expect(
    column(page, "todo").locator("[data-identifier='OSS-9']"),
  ).toHaveCount(1);
  await expect(page.getByTestId("count-todo")).toHaveText("4");
});

test("switching language re-renders client components in place", async ({
  page,
}) => {
  await openBoard(page);
  await expect(page.getByRole("region", { name: "Todo" })).toBeVisible();
  // language lives in the user menu, as radio items
  await page.getByTestId("user-menu").click();
  await page.getByRole("menuitemradio", { name: "Portuguese" }).click();
  await expect(page.getByRole("region", { name: "A fazer" })).toBeVisible();
  await expect(page).toHaveTitle(/OSS/);
  await page.getByRole("menuitemradio", { name: "Inglês" }).click();
  await expect(page.getByRole("region", { name: "Todo" })).toBeVisible();
});
