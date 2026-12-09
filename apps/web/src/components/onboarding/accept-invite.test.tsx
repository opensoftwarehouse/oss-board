import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { MockApi } from "@/lib/api/mock";
import { setup } from "../../../tests/hooks-harness";
import { AcceptInvite } from "./accept-invite";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

async function open(token: (api: MockApi) => Promise<string>) {
  const { api, wrapper: Wrapper } = setup(0);
  const value = await token(api);
  render(
    <Wrapper>
      <AcceptInvite token={value} />
    </Wrapper>,
  );
}

const join = () => screen.findByRole("button", { name: "Join workspace" });

describe("AcceptInvite", () => {
  it("joins on click, not on load, and opens the workspace", async () => {
    await open(
      async (api) =>
        (await api.createInvite("w_oss", { kind: "link", role: "member" }))
          .token,
    );
    const button = await join();
    expect(push).not.toHaveBeenCalled();
    await userEvent.setup().click(button);
    await waitFor(() => expect(push).toHaveBeenCalledWith("/oss-house"));
  });

  it("explains a revoked or used invite and offers a way out", async () => {
    await open(async () => "no-such-token");
    await userEvent.setup().click(await join());
    expect(
      await screen.findByText("This invite was revoked or already used."),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Go to my workspaces" }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Join workspace" })).toBeNull();
  });
});
