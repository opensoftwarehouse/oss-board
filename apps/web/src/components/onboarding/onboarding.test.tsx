import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setup } from "../../../tests/hooks-harness";
import { Onboarding } from "./onboarding";

// jsdom has no matchMedia; a narrow window keeps the preview's field unmounted
vi.stubGlobal("matchMedia", () => ({
  matches: false,
  addEventListener() {},
  removeEventListener() {},
}));

const push = vi.fn();
const replace = vi.fn();
let query = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
  useSearchParams: () => new URLSearchParams(query),
}));

beforeEach(() => {
  push.mockClear();
  replace.mockClear();
  query = "";
});

function open(at = "") {
  query = at;
  const { api, wrapper: Wrapper } = setup(0);
  render(
    <Wrapper>
      <Onboarding />
    </Wrapper>,
  );
  return { api };
}

describe("Onboarding", () => {
  it("creates the workspace on step 1 and moves to the project step", async () => {
    const { api } = open();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Name"), "Side Café");
    expect(screen.getByLabelText<HTMLInputElement>("URL").value).toBe(
      "side-cafe",
    );
    await user.click(screen.getByRole("button", { name: "Create workspace" }));
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/new?step=project&ws=side-cafe"),
    );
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

  it("resumes on the project step from the URL", async () => {
    open("step=project&ws=oss-house");
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Name"), "Mobile app");
    expect(
      screen.getByRole("listitem", { current: "step" }).textContent,
    ).toMatch(/Project/);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith(
        "/new?step=people&ws=oss-house&project=mob",
      ),
    );
  });

  it("invites by GitHub handle, then opens the board", async () => {
    open("step=people&ws=oss-house&project=oss");
    const user = userEvent.setup();
    expect(
      await screen.findByRole("button", { name: "Skip for now" }),
    ).toBeTruthy();
    await user.type(screen.getByLabelText("GitHub username"), "@octocat");
    await user.click(screen.getByRole("button", { name: "Invite" }));
    expect((await screen.findByRole("status")).textContent).toMatch(/@octocat/);
    await user.click(screen.getByRole("button", { name: "Open the board" }));
    expect(push).toHaveBeenCalledWith("/oss-house/oss");
  });

  it("starts over when a later step names no workspace", () => {
    open("step=people");
    expect(
      screen.getByRole("button", { name: "Create workspace" }),
    ).toBeTruthy();
  });
});
