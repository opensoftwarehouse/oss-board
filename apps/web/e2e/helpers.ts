import type { Locator, Page } from "@playwright/test";

/** Opens a board with no artificial latency so assertions do not wait on it. */
export async function openBoard(
  page: Page,
  path = "/oss-house/oss",
  ready = "board",
) {
  await page.addInitScript(() => {
    window.localStorage.setItem("oss.latency", "0");
  });
  await page.goto(path);
  await page.getByTestId(ready).waitFor();
}

export const card = (page: Page, identifier: string) =>
  page.locator(`[data-task-card][data-identifier="${identifier}"]`);

export const column = (page: Page, status: string) =>
  page.locator(`[data-column="${status}"]`);

/** Pointer drag in small steps, the way a hand moves (dnd-kit needs real moves). */
export async function drag(page: Page, from: Locator, to: Locator) {
  const a = await from.boundingBox();
  const b = await to.boundingBox();
  if (!a || !b) throw new Error("drag: element not visible");
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 8, a.y + a.height / 2 + 8, {
    steps: 4,
  });
  await page.mouse.move(b.x + b.width / 2, b.y + Math.min(b.height / 2, 80), {
    steps: 20,
  });
  await page.mouse.up();
  // let the drop animation finish: until then the card exists twice
  await page.waitForFunction(
    () => !document.querySelector("[data-dnd-dropping], [data-dnd-dragging]"),
  );
}
