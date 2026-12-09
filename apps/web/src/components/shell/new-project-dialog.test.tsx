import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { setup } from "../../../tests/hooks-harness";
import { NewProjectDialog } from "./new-project-dialog";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

function open() {
  const { api, wrapper: Wrapper } = setup(0);
  const onOpenChange = vi.fn();
  render(
    <Wrapper>
      <NewProjectDialog
        workspaceId="w_oss"
        workspaceSlug="oss-house"
        open
        onOpenChange={onOpenChange}
      />
    </Wrapper>,
  );
  return { api, onOpenChange };
}

describe("NewProjectDialog", () => {
  it("suggests a key, creates the project and opens its board", async () => {
    const { api, onOpenChange } = open();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Name"), "Mobile app");
    expect(screen.getByLabelText<HTMLInputElement>("Key").value).toBe("MOB");
    await user.click(screen.getByRole("button", { name: "Create project" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/oss-house/mob"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect((await api.listProjects("w_oss")).map((p) => p.key)).toContain(
      "MOB",
    );
  });

  it("shows a taken key on the key field", async () => {
    open();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Name"), "Another");
    const key = screen.getByLabelText("Key");
    await user.clear(key);
    await user.type(key, "oss");
    await user.click(screen.getByRole("button", { name: "Create project" }));
    expect(await screen.findByText("That key is taken.")).toBeTruthy();
    expect(key.getAttribute("aria-invalid")).toBe("true");
  });
});
