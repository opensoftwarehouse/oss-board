import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApiProviders } from "@/lib/api/context";
import { createIsolatedDemoServices } from "@/lib/api/services-demo";
import { EmbeddedBoard } from "./board-page";

// jsdom has no canvas, worker or scrolling
vi.mock("@/components/scene/dither-scene", () => ({ DitherScene: () => null }));
vi.mock("./composer-dither", () => ({ ComposerDither: () => null }));
vi.mock("./card-dither", () => ({ CardDither: () => null }));
Element.prototype.scrollIntoView = vi.fn();
window.matchMedia = vi.fn().mockImplementation((query: string) => ({
  matches: false,
  media: query,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(),
  onchange: null,
}));

function setup(agents?: boolean) {
  render(
    <>
      <button type="button">outside</button>
      <ApiProviders services={createIsolatedDemoServices()}>
        <EmbeddedBoard
          workspaceSlug="oss-house"
          projectSlug="oss"
          agents={agents}
        />
      </ApiProviders>
    </>,
  );
}

describe("EmbeddedBoard", () => {
  it("opens the composer on C pressed inside the board", async () => {
    setup();
    const board = await screen.findByTestId("board");
    // a card is the focus target a person would click or tab to
    const card = await screen.findByText("Undo toast for deletes");
    (card.closest("[data-task-card]") as HTMLElement).focus();

    await userEvent.keyboard("c");

    expect(board.querySelector("[data-board-composer]")).not.toBeNull();
  });

  it("leaves the page's keys alone when focus is outside the board", async () => {
    setup();
    const board = await screen.findByTestId("board");
    await screen.findByText("Undo toast for deletes");
    screen.getByRole("button", { name: "outside" }).focus();

    await userEvent.keyboard("c");
    await userEvent.keyboard("{ArrowDown}");

    expect(board.querySelector("[data-board-composer]")).toBeNull();
  });

  it("keeps the open task out of the address bar", async () => {
    setup();
    const card = await screen.findByText("Undo toast for deletes");
    await userEvent.click(card);

    expect(window.location.search).toBe("");
  });

  it("has no agents when told so, whatever the visitor saved", async () => {
    window.localStorage.setItem("oss.demo.agents", "on");
    setup(false);
    const board = await screen.findByTestId("board");
    await screen.findByText("Undo toast for deletes");

    expect(board.querySelector("[data-agents-toggle]")).toBeNull();
    window.localStorage.removeItem("oss.demo.agents");
  });
});
