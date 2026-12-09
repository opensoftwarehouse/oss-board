import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { setup } from "../../../tests/hooks-harness";
import { NewWorkspaceForm } from "./new-workspace-form";

// jsdom has no matchMedia; a narrow window keeps the preview's field unmounted
vi.stubGlobal("matchMedia", () => ({
  matches: false,
  addEventListener() {},
  removeEventListener() {},
}));

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

function open() {
  const { api, wrapper: Wrapper } = setup(0);
  render(
    <Wrapper>
      <NewWorkspaceForm />
    </Wrapper>,
  );
  return { api };
}

describe("NewWorkspaceForm", () => {
  it("fills the URL from the name and opens the new workspace", async () => {
    const { api } = open();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Name"), "Side Café");
    expect(screen.getByLabelText<HTMLInputElement>("URL").value).toBe(
      "side-cafe",
    );
    await user.click(screen.getByRole("button", { name: "Create workspace" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/side-cafe"));
    expect((await api.listWorkspaces()).map((w) => w.slug)).toContain(
      "side-cafe",
    );
  });

  it("shows a taken URL on the URL field", async () => {
    open();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Name"), "x");
    const url = screen.getByLabelText("URL");
    await user.clear(url);
    await user.type(url, "oss-house");
    await user.click(screen.getByRole("button", { name: "Create workspace" }));
    expect(await screen.findByText("That URL is taken.")).toBeTruthy();
    expect(url.getAttribute("aria-invalid")).toBe("true");
  });
});
